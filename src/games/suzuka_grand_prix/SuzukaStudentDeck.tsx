import React, { useState, useEffect, useRef } from 'react';
import { QuizQuestion, QuizOption, OPTION_STYLES } from '@/games/quiz/types';
import { resolveColorQuestionStyle } from '@/games/quiz/colorOptionStyle';
import {
  DEFAULT_LOCKOUT_SECONDS,
  isEnglishPromptType,
  resolveLockoutPenaltySeconds,
  shouldShowSuzukaPromptHero,
  shouldAutoPlaySuzukaAudioPrompt,
  resolveNewQuestionReadGuardMs,
  computePitStopMashPenalty,
  computePitStopHeatVeil,
} from '@/games/quiz/core/quizEngine';
import { soundEffects } from '@/services/soundEffects';
import { suzukaAudio } from './services/suzukaAudio';
import { useLanguage } from '@/context/LanguageContext';
import { useAudio } from '@/context/AudioContext';
import { RubyText } from '@/components/common/RubyText';
import { AutoFitVocabText } from '@/components/common/AutoFitVocabText';
import { getJapaneseVocabSizeClass, getKatakanaVocabSizeClass } from '@/utils/vocabTypography';
import {
  Flame,
  Flag,
  Volume2,
  VolumeX,
  Sparkles,
  AlertTriangle,
  Zap,
  CheckCircle2,
} from 'lucide-react';

export interface SuzukaStudentDeckProps {
  question: QuizQuestion;
  questionNumber: number;
  totalQuestions: number;
  currentStreak: number;
  speedKmh: number;
  cornerSpeedLimit?: number;
  isPassingLane?: boolean;
  wrongLockoutSeconds?: number;
  wrongSpeedLossRatio?: number;
  scaffoldingLevel?: 'FULL' | 'PHONICS' | 'CHALLENGE';
  onChangeScaffoldingLevel?: (level: 'FULL' | 'PHONICS' | 'CHALLENGE') => void;
  autoSpeak?: boolean;
  nextQuestionPromptType?: QuizQuestion['promptType'];
  onAnswer: (isCorrect: boolean, optionId: string) => void;
  onExtendPitStop?: (addMs: number) => void;
  disabled?: boolean;
  hideTelemetryHeader?: boolean;
}

export type DeskStudentDeckProps = SuzukaStudentDeckProps;

export const SuzukaStudentDeck: React.FC<SuzukaStudentDeckProps> = ({
  question,
  questionNumber,
  totalQuestions,
  currentStreak,
  speedKmh,
  cornerSpeedLimit = 180,
  isPassingLane = false,
  wrongLockoutSeconds = DEFAULT_LOCKOUT_SECONDS,
  wrongSpeedLossRatio = 0.33,
  scaffoldingLevel: propScaffolding,
  onChangeScaffoldingLevel: _onChangeScaffoldingLevel,
  autoSpeak = true,
  nextQuestionPromptType,
  onAnswer,
  onExtendPitStop,
  disabled = false,
  hideTelemetryHeader = false,
}) => {
  const { t, language } = useLanguage();
  const { playWordAudio, speakText, isMuted, setMuted, isPlayingWord } = useAudio();

  const defaultScaffolding: 'FULL' | 'PHONICS' =
    question.englishReadingAid === 'WITH_KATAKANA' ? 'FULL' : 'PHONICS';
  const [internalScaffolding, setInternalScaffolding] = useState<'FULL' | 'PHONICS' | 'CHALLENGE'>(
    defaultScaffolding
  );
  const scaffoldingLevel = propScaffolding ?? internalScaffolding;

  useEffect(() => {
    if (propScaffolding === undefined) {
      setInternalScaffolding(question.englishReadingAid === 'WITH_KATAKANA' ? 'FULL' : 'PHONICS');
    }
  }, [question.englishReadingAid, propScaffolding]);

  const [feedback, setFeedback] = useState<{ optionId: string; isCorrect: boolean } | null>(null);
  const [lastWrongOption, setLastWrongOption] = useState<QuizOption | null>(null);
  const [isAnswering, setIsAnswering] = useState<boolean>(false);
  const [penaltySecondsLeft, setPenaltySecondsLeft] = useState<number>(0);
  const [pitStopVeilOpacity, setPitStopVeilOpacity] = useState<number>(0.2);
  const penaltyEndTimeRef = useRef<number>(0);
  const penaltyTotalMsRef = useRef<number>(0);
  const lockedTapCountRef = useRef<number>(0);
  const addedPenaltyMsRef = useRef<number>(0);
  const heatAnchorExtraRef = useRef<number>(0);
  const heatAnchorTimeRef = useRef<number>(0);
  const heatRemainingAtAnchorRef = useRef<number>(0);
  const [overheatWarning, setOverheatWarning] = useState<{ addedSec: number; pulseId: number } | null>(null);
  const [readGuardActive, setReadGuardActive] = useState<boolean>(false);
  const readGuardEndTimeRef = useRef<number>(0);
  const prevQuestionHadMissRef = useRef<boolean>(false);
  const currentStreakRef = useRef<number>(currentStreak);
  currentStreakRef.current = currentStreak;
  const activeQuestionKeyRef = useRef<string>(`${questionNumber}:${question.targetWordId}`);
  activeQuestionKeyRef.current = `${questionNumber}:${question.targetWordId}`;
  const hasSeenFirstQuestionRef = useRef<boolean>(false);
  const disabledRef = useRef<boolean>(disabled);
  disabledRef.current = disabled;
  const [eliminatedOptionIds, setEliminatedOptionIds] = useState<Set<string>>(new Set());
  const [activeTouchId, setActiveTouchId] = useState<string | null>(null);
  const [manualReplayCount, setManualReplayCount] = useState<number>(0);
  const [hesitationNudge, setHesitationNudge] = useState<boolean>(false);
  const correctTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrongTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const readGuardTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const overheatTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const missReplayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoPlayDelayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAutoPlayedQuestionKeyRef = useRef<string>('');

  useEffect(() => {
    return () => {
      if (correctTimerRef.current) clearTimeout(correctTimerRef.current);
      if (wrongTimerRef.current) clearTimeout(wrongTimerRef.current);
      if (readGuardTimerRef.current) clearTimeout(readGuardTimerRef.current);
      if (overheatTimerRef.current) clearTimeout(overheatTimerRef.current);
      if (missReplayTimerRef.current) clearTimeout(missReplayTimerRef.current);
      if (autoPlayDelayTimerRef.current) clearTimeout(autoPlayDelayTimerRef.current);
    };
  }, []);

  // 1. Reset eliminated options, feedback, and pending timers + arm New-Question Read Guard on question change
  useEffect(() => {
    if (correctTimerRef.current) {
      clearTimeout(correctTimerRef.current);
      correctTimerRef.current = null;
    }
    if (wrongTimerRef.current) {
      clearTimeout(wrongTimerRef.current);
      wrongTimerRef.current = null;
    }
    if (readGuardTimerRef.current) {
      clearTimeout(readGuardTimerRef.current);
      readGuardTimerRef.current = null;
    }
    if (overheatTimerRef.current) {
      clearTimeout(overheatTimerRef.current);
      overheatTimerRef.current = null;
    }
    if (missReplayTimerRef.current) {
      clearTimeout(missReplayTimerRef.current);
      missReplayTimerRef.current = null;
    }
    if (autoPlayDelayTimerRef.current) {
      clearTimeout(autoPlayDelayTimerRef.current);
      autoPlayDelayTimerRef.current = null;
    }
    setFeedback(null);
    setIsAnswering(false);
    setEliminatedOptionIds(new Set());
    setLastWrongOption(null);
    setManualReplayCount(0);
    setHesitationNudge(false);
    setOverheatWarning(null);
    penaltyEndTimeRef.current = 0;
    penaltyTotalMsRef.current = 0;
    lockedTapCountRef.current = 0;
    addedPenaltyMsRef.current = 0;
    heatAnchorExtraRef.current = 0;
    heatAnchorTimeRef.current = 0;
    heatRemainingAtAnchorRef.current = 0;
    setPitStopVeilOpacity(0.2);
    setPenaltySecondsLeft(0);

    const isFirstQuestion = !hasSeenFirstQuestionRef.current || questionNumber <= 1;
    hasSeenFirstQuestionRef.current = true;
    const guardMs = resolveNewQuestionReadGuardMs({
      prevQuestionHadMiss: prevQuestionHadMissRef.current,
      currentStreak: currentStreakRef.current,
      isFirstQuestion,
    });
    prevQuestionHadMissRef.current = false;

    if (guardMs > 0 && !disabledRef.current) {
      readGuardEndTimeRef.current = Date.now() + guardMs;
      setReadGuardActive(true);
      readGuardTimerRef.current = setTimeout(() => {
        readGuardTimerRef.current = null;
        readGuardEndTimeRef.current = 0;
        setReadGuardActive(false);
      }, guardMs);
    } else {
      readGuardEndTimeRef.current = 0;
      setReadGuardActive(false);
    }
  }, [questionNumber, question.targetWordId]);

  // 2. Auto-play prompt audio on AUDIO_ONLY questions (waiting until !disabled so Q1 doesn't overlap F1 red lights,
  //    and waiting 260ms on Q2+ so the prior correct-answer chime clears cleanly before the voice begins)
  useEffect(() => {
    const questionAudioKey = `${questionNumber}:${question.targetWordId}`;
    if (
      shouldAutoPlaySuzukaAudioPrompt({
        disabled,
        promptType: question.promptType,
        isMuted,
        questionAudioKey,
        lastAutoPlayedKey: lastAutoPlayedQuestionKeyRef.current,
      })
    ) {
      lastAutoPlayedQuestionKeyRef.current = questionAudioKey;
      const delayMs = questionNumber > 1 ? 260 : 0;
      if (autoPlayDelayTimerRef.current) {
        clearTimeout(autoPlayDelayTimerRef.current);
        autoPlayDelayTimerRef.current = null;
      }
      if (delayMs > 0) {
        autoPlayDelayTimerRef.current = setTimeout(() => {
          autoPlayDelayTimerRef.current = null;
          if (activeQuestionKeyRef.current === questionAudioKey && !disabledRef.current) {
            playWordAudio(question.promptSound, question.targetWordEnglish);
          }
        }, delayMs);
      } else {
        playWordAudio(question.promptSound, question.targetWordEnglish);
      }
    }
  }, [disabled, questionNumber, question.targetWordId, question.promptType, question.promptSound, question.targetWordEnglish, playWordAudio, isMuted]);

  // 3. Smart 4.5s hesitation nudge on AUDIO_ONLY questions when a student may have muted hardware volume
  useEffect(() => {
    if (disabled || question.promptType !== 'AUDIO_ONLY' || feedback?.isCorrect) {
      setHesitationNudge(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setHesitationNudge(true);
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [disabled, questionNumber, question.targetWordId, question.promptType, feedback?.isCorrect]);

  const showAudioRescueNudge =
    question.promptType === 'AUDIO_ONLY' &&
    !disabled &&
    !feedback?.isCorrect &&
    (hesitationNudge || manualReplayCount >= 2);

  const handleTapAudioPromptBar = () => {
    if (disabled) return;
    if (isMuted) {
      setMuted(false);
    }
    playWordAudio(question.promptSound, question.targetWordEnglish);
    setManualReplayCount((c) => c + 1);
  };

  // Cap sound volume to subtle whisper while playing on student iPad deck
  useEffect(() => {
    soundEffects.setQuietClassroomMode(true);
    return () => {
      soundEffects.setQuietClassroomMode(false);
    };
  }, []);

  // Wall-clock lockout countdown interval (stable boolean dep avoids 100ms interval churn)
  const isPenaltyTimerActive = penaltySecondsLeft > 0;
  useEffect(() => {
    if (!isPenaltyTimerActive) return;
    const timer = setInterval(() => {
      const now = Date.now();
      const remainingMs = penaltyEndTimeRef.current - now;
      const remainingSec = Math.max(0, remainingMs / 1000);
      setPenaltySecondsLeft(parseFloat(remainingSec.toFixed(1)));
      const veil = computePitStopHeatVeil({
        anchorExtraOpacity: heatAnchorExtraRef.current,
        elapsedSinceAnchorMs: now - heatAnchorTimeRef.current,
        remainingAtAnchorMs: heatRemainingAtAnchorRef.current,
        addTapBump: false,
      });
      setPitStopVeilOpacity(veil.opacity);
      if (remainingMs <= 0) {
        clearInterval(timer);
        lockedTapCountRef.current = 0;
        addedPenaltyMsRef.current = 0;
        heatAnchorExtraRef.current = 0;
        setPitStopVeilOpacity(0.2);
        setOverheatWarning(null);
      }
    }, 80);
    return () => clearInterval(timer);
  }, [isPenaltyTimerActive]);

  // Catch mash-taps on the Pit Stop Heat Veil during cooldown:
  // - Progressive +10% opacity per tap (20% base -> 95% cap) that fades back to 20% as timer drains
  // - >=2 taps triggers Engine Overheat extension (+0.5s, cap +1.5s)
  const handleLockedDeckTap = () => {
    if (disabled || penaltySecondsLeft <= 0) return;
    const now = Date.now();
    lockedTapCountRef.current += 1;
    const result = computePitStopMashPenalty({
      lockedTapCount: lockedTapCountRef.current,
      addedPenaltyMsSoFar: addedPenaltyMsRef.current,
    });

    if (result.isOverheatWarning) {
      soundEffects.playTick();
      if (result.shouldExtend) {
        addedPenaltyMsRef.current = result.nextAddedPenaltyMs;
        penaltyEndTimeRef.current += result.addMs;
        penaltyTotalMsRef.current += result.addMs;
        const updatedSec = Math.max(0, (penaltyEndTimeRef.current - now) / 1000);
        setPenaltySecondsLeft(parseFloat(updatedSec.toFixed(1)));
        onExtendPitStop?.(result.addMs);
      }
      setOverheatWarning((prev) => ({
        addedSec: result.addMs / 1000,
        pulseId: (prev?.pulseId || 0) + 1,
      }));
      if (overheatTimerRef.current) clearTimeout(overheatTimerRef.current);
      overheatTimerRef.current = setTimeout(() => {
        overheatTimerRef.current = null;
        setOverheatWarning(null);
      }, 1100);
    }

    const veil = computePitStopHeatVeil({
      anchorExtraOpacity: heatAnchorExtraRef.current,
      elapsedSinceAnchorMs: now - heatAnchorTimeRef.current,
      remainingAtAnchorMs: heatRemainingAtAnchorRef.current,
      addTapBump: true,
    });
    heatAnchorExtraRef.current = veil.nextExtra;
    heatAnchorTimeRef.current = now;
    heatRemainingAtAnchorRef.current = Math.max(100, penaltyEndTimeRef.current - now);
    setPitStopVeilOpacity(veil.opacity);
  };

  const handleSelectOption = (optionId: string) => {
    if (disabled || isAnswering || eliminatedOptionIds.has(optionId)) return;
    if (penaltySecondsLeft > 0) {
      handleLockedDeckTap();
      return;
    }
    if (readGuardActive || Date.now() < readGuardEndTimeRef.current) {
      return;
    }

    setIsAnswering(true);
    const chosenOpt = question.options.find((o) => o.id === optionId) || null;
    const isCorrect =
      optionId === question.correctOptionId ||
      (!question.correctOptionId &&
        chosenOpt?.english?.trim().toLowerCase() === question.targetWordEnglish?.trim().toLowerCase());

    setFeedback({ optionId, isCorrect });

    if (isCorrect) {
      if (missReplayTimerRef.current) {
        clearTimeout(missReplayTimerRef.current);
        missReplayTimerRef.current = null;
      }
      soundEffects.playCorrect();
      suzukaAudio.playBoostSputter(nextQuestionPromptType === 'AUDIO_ONLY' ? 0.4 : 0.85);
      // Speak target English word aloud to reinforce auditory acquisition on non-AUDIO_ONLY questions,
      // EXCEPT when the immediately following question is AUDIO_ONLY (otherwise confirmation speech collides
      // with or gets clipped by the next audio prompt 340ms later).
      if (
        !question.isMath &&
        question.promptType !== 'AUDIO_ONLY' &&
        nextQuestionPromptType !== 'AUDIO_ONLY' &&
        autoSpeak &&
        !isMuted &&
        question.targetWordEnglish
      ) {
        speakText(question.targetWordEnglish);
      }
      if (correctTimerRef.current) clearTimeout(correctTimerRef.current);
      correctTimerRef.current = setTimeout(() => {
        correctTimerRef.current = null;
        onAnswer(true, optionId);
        setFeedback(null);
        setIsAnswering(false);
        setEliminatedOptionIds(new Set());
        setLastWrongOption(null);
      }, 340);
    } else {
      prevQuestionHadMissRef.current = true;
      soundEffects.playIncorrect();
      suzukaAudio.playRailImpact(0.75);
      setLastWrongOption(chosenOpt);
      const mistakeCountOnQuestion = eliminatedOptionIds.size + 1;
      const lockout = resolveLockoutPenaltySeconds({
        mode: 'GRAND_PRIX_3D',
        mistakeCountOnQuestion,
        configuredLockoutSeconds: wrongLockoutSeconds,
      });
      const resolvedLockoutSec = lockout.penaltySeconds;
      setEliminatedOptionIds((prev) => {
        const next = new Set(prev);
        next.add(optionId);
        return next;
      });
      onAnswer(false, optionId);

      // On AUDIO_ONLY questions, auto-replay the target word ~380ms after the wrong-answer thud settles
      // so students immediately hear the audio clue during the Pit Stop without needing to hunt for Replay!
      if (question.promptType === 'AUDIO_ONLY' && !isMuted) {
        const expectedKey = `${questionNumber}:${question.targetWordId}`;
        const replaySound = question.promptSound;
        const replayWord = question.targetWordEnglish;
        if (missReplayTimerRef.current) clearTimeout(missReplayTimerRef.current);
        missReplayTimerRef.current = setTimeout(() => {
          missReplayTimerRef.current = null;
          if (activeQuestionKeyRef.current === expectedKey && !disabledRef.current) {
            playWordAudio(replaySound, replayWord);
          }
        }, 380);
      }

      lockedTapCountRef.current = 0;
      addedPenaltyMsRef.current = 0;
      heatAnchorExtraRef.current = 0;
      setOverheatWarning(null);
      if (resolvedLockoutSec > 0) {
        const now = Date.now();
        const lockoutMs = Math.round(resolvedLockoutSec * 1000);
        penaltyEndTimeRef.current = now + lockoutMs;
        penaltyTotalMsRef.current = lockoutMs;
        heatAnchorTimeRef.current = now;
        heatRemainingAtAnchorRef.current = lockoutMs;
        setPitStopVeilOpacity(0.2);
        setPenaltySecondsLeft(resolvedLockoutSec);
      } else {
        penaltyEndTimeRef.current = 0;
        penaltyTotalMsRef.current = 0;
        heatAnchorTimeRef.current = 0;
        heatRemainingAtAnchorRef.current = 0;
        setPitStopVeilOpacity(0.2);
        setPenaltySecondsLeft(0);
      }
      if (wrongTimerRef.current) clearTimeout(wrongTimerRef.current);
      wrongTimerRef.current = setTimeout(() => {
        wrongTimerRef.current = null;
        setFeedback(null);
        setIsAnswering(false);
      }, resolvedLockoutSec > 0 ? Math.min(350, Math.max(180, resolvedLockoutSec * 450)) : 200);
    }
  };

  // Stable keyboard handler ref (never re-binds on every render; ignores modifiers/inputs/repeat)
  const keyStateRef = useRef({
    disabled,
    isAnswering,
    penaltySecondsLeft,
    readGuardActive,
    options: question.options,
    handleSelectOption,
    handleLockedDeckTap,
  });
  keyStateRef.current = {
    disabled,
    isAnswering,
    penaltySecondsLeft,
    readGuardActive,
    options: question.options,
    handleSelectOption,
    handleLockedDeckTap,
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
        return;
      }
      const st = keyStateRef.current;
      if (st.disabled || st.isAnswering) return;
      const idx = ['1', '2', '3', '4'].indexOf(e.key);
      if (idx === -1 || !st.options[idx]) return;
      e.preventDefault();
      if (st.penaltySecondsLeft > 0) {
        st.handleLockedDeckTap();
        return;
      }
      if (st.readGuardActive) return;
      st.handleSelectOption(st.options[idx].id);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Throttle fill percentage (0 to 180 km/h)
  const throttlePct = Math.min(100, Math.max(0, (speedKmh / 180) * 100));
  const cornerCapPct = Math.min(100, Math.max(0, (cornerSpeedLimit / 180) * 100));
  const isCornerLimited = cornerSpeedLimit < 170;

  let throttleGradient = 'from-amber-600 to-amber-400';
  if (speedKmh >= 150) {
    throttleGradient = 'from-pink-500 via-rose-500 to-amber-400 shadow-[0_0_12px_#f43f5e]';
  } else if (speedKmh >= 110) {
    throttleGradient = 'from-cyan-500 to-blue-500';
  } else if (speedKmh >= 55) {
    throttleGradient = 'from-emerald-500 to-teal-400';
  }

  const targetOnsetHint = (question.targetWordEnglish || '').slice(0, 2);
  const { isEnPromptType, hasChoiceImages, hasPromptHero } = shouldShowSuzukaPromptHero(question);

  // Docked Top Pit-Stop Bar (sits cleanly in the Prompt Bar slot so the 4 choices underneath stay unobstructed):
  // Shows countdown timer, draining progress bar, constructive hint/feedback, and Replay on AUDIO_ONLY.
  const renderDockedPitStopBanner = (compact = false) => {
    const totalMs = Math.max(100, penaltyTotalMsRef.current || 1000);
    const remainingMs = Math.max(0, penaltySecondsLeft * 1000);
    const pctRemaining = Math.min(100, Math.max(0, (remainingMs / totalMs) * 100));
    const isOverheated = overheatWarning !== null;
    const isAudioOnly = question.promptType === 'AUDIO_ONLY';

    return (
      <div
        className={`w-full shrink-0 ${
          compact ? 'min-h-10 sm:min-h-11' : 'min-h-11 sm:min-h-12 mb-1 sm:mb-1.5'
        } px-3 sm:px-4 py-1 rounded-xl border-2 flex items-center justify-between gap-2.5 shadow-lg relative overflow-hidden transition-colors ${
          isOverheated
            ? 'bg-rose-950/95 border-rose-400 animate-shake'
            : 'bg-slate-950/95 border-amber-400/90'
        }`}
      >
        {/* Bottom-edge draining progress bar */}
        <div className="absolute bottom-0 left-0 right-0 h-1 bg-slate-800/90 pointer-events-none">
          <div
            className={`h-full transition-[width] duration-75 ease-linear ${
              isOverheated
                ? 'bg-gradient-to-r from-rose-500 to-amber-400'
                : 'bg-gradient-to-r from-amber-400 to-emerald-400'
            }`}
            style={{ width: `${pctRemaining}%` }}
          />
        </div>

        {/* Left: Status + Countdown Pill */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <span
            className={`font-black text-xs sm:text-sm tracking-tight flex items-center gap-1 ${
              isOverheated ? 'text-rose-300' : 'text-amber-300'
            }`}
          >
            <span>{isOverheated ? '🔥' : '🔧'}</span>
            <span className="whitespace-nowrap">
              {isOverheated
                ? overheatWarning.addedSec > 0
                  ? t(
                      `DON'T MASH! (+${overheatWarning.addedSec.toFixed(1)}s)`,
                      `連打ストップ！ (+${overheatWarning.addedSec.toFixed(1)}s)`
                    )
                  : t("DON'T MASH!", '連打ストップ！')
                : wrongSpeedLossRatio > 0
                ? t(
                    `PIT STOP -${Math.round(wrongSpeedLossRatio * 100)}%`,
                    `ピットストップ -${Math.round(wrongSpeedLossRatio * 100)}%`
                  )
                : t('PIT STOP', 'ピットストップ')}
            </span>
          </span>
          <span
            className={`font-mono-tabular font-black text-xs px-2 py-0.5 rounded-md border shrink-0 ${
              isOverheated
                ? 'bg-rose-500/30 border-rose-300 text-white'
                : 'bg-amber-500/25 border-amber-400/70 text-white'
            }`}
          >
            {penaltySecondsLeft.toFixed(1)}s
          </span>
        </div>

        {/* Center/Right: Constructive hint OR clickable Listen Again button on AUDIO_ONLY */}
        {isAudioOnly ? (
          <button
            type="button"
            onClick={handleTapAudioPromptBar}
            className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 border border-cyan-300/80 text-white font-black text-xs shadow-sm active:scale-95 transition-all cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap"
          >
            <Volume2 size={14} />
            <span>{t('Listen Again', 'もういちど きく')}</span>
          </button>
        ) : (
          <div className="flex-1 flex items-center justify-end gap-2 min-w-0 text-right">
            {!question.isMath && lastWrongOption && (
              <span className="hidden md:inline-block text-[11px] font-bold text-rose-200 truncate">
                {t(
                  `“${lastWrongOption.english}” ≠`,
                  `「${lastWrongOption.english}」=${lastWrongOption.ja_kanji || lastWrongOption.en_katakana || '別'}`
                )}
              </span>
            )}
            {!question.isMath && !isEnPromptType && targetOnsetHint ? (
              <span className="text-[11px] sm:text-xs font-black text-cyan-300 truncate">
                {t(`Hint: “${targetOnsetHint}...”`, `ヒント: 「${targetOnsetHint}...」`)}
              </span>
            ) : (
              <span className="text-[11px] sm:text-xs font-bold text-slate-300 truncate">
                {t('Read the remaining choices!', 'のこりの こたえを よもう！')}
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  // GPU-composited Heat Veil over the 4 choices during Pit Stop cooldown:
  // Starts at 20% opacity (remaining choices stay crisp & readable) and climbs +10% per locked tap
  // up to 95%, then fades smoothly back down toward 20% as the timer drains to 0s.
  const renderPitStopHeatVeil = () => {
    if (penaltySecondsLeft <= 0) return null;
    const isOverheated = overheatWarning !== null;
    return (
      <div
        role="button"
        tabIndex={-1}
        onClick={handleLockedDeckTap}
        aria-label={t('Pit stop cooldown active — wait before tapping', 'ピットストップ中 — 終わるまで待ってね')}
        style={{ opacity: pitStopVeilOpacity }}
        className={`absolute inset-0 z-40 rounded-2xl cursor-not-allowed select-none transition-opacity duration-100 ${
          isOverheated
            ? 'bg-rose-950 ring-2 ring-inset ring-rose-400'
            : 'bg-slate-950 ring-2 ring-inset ring-amber-400/75'
        }`}
      />
    );
  };

  return (
    <div
      className={`w-full select-none text-white relative flex flex-col ${
        hideTelemetryHeader
          ? 'h-full p-0 bg-transparent flex-1 min-h-0'
          : 'shrink-0 px-2.5 py-2 sm:px-4 sm:py-2.5 md:px-5 md:py-2.5 bg-slate-950 border-t border-slate-800 shadow-2xl'
      }`}
    >
      <div className="w-full h-full flex flex-col justify-between flex-1 min-h-0">
        {/* Optional Top Telemetry & Streak Header */}
        {!hideTelemetryHeader && (
          <>
            <div className="flex items-center justify-between pb-1.5 mb-1 shrink-0 text-xs font-bold border-b border-slate-800">
              <div className="flex items-center gap-2 flex-nowrap overflow-x-auto no-scrollbar whitespace-nowrap">
                <span className="text-rose-400 font-black flex items-center gap-1 shrink-0">
                  <Flag size={11} />
                  <span>Q {questionNumber} / {totalQuestions}</span>
                </span>
                <span className="text-slate-600 shrink-0">·</span>
                <span className="text-cyan-400 font-mono-tabular font-black shrink-0">
                  ⚡ {Math.round(speedKmh)} KM/H
                </span>
                {isCornerLimited && (
                  <>
                    <span className="text-slate-600 shrink-0">·</span>
                    <span className="text-rose-300 font-mono-tabular font-black text-[11px] flex items-center gap-1 shrink-0">
                      <AlertTriangle size={11} className="text-rose-400" />
                      <span>{t(`RED ZONE MAX ${cornerSpeedLimit}`, `減速帯 ${cornerSpeedLimit}`)}</span>
                    </span>
                  </>
                )}
                {isPassingLane && (
                  <>
                    <span className="text-slate-600 shrink-0">·</span>
                    <span className="text-cyan-300 font-mono-tabular font-black text-[11px] flex items-center gap-1 shrink-0">
                      <Sparkles size={11} className="text-cyan-400" />
                      <span>{t('PASSING LANE', '追越レーン')}</span>
                    </span>
                  </>
                )}
                {currentStreak > 0 && (
                  <>
                    <span className="text-slate-600 shrink-0">·</span>
                    <span className="flex items-center gap-1 text-amber-400 font-black shrink-0">
                      <Flame size={12} />
                      <span>x{currentStreak} {t('NITRO!', 'かそく!')}</span>
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="w-full flex flex-col gap-0.5 mb-1.5 shrink-0">
              <div className="h-2.5 w-full rounded-full bg-slate-900 border border-slate-700 p-0.5 relative overflow-hidden flex items-center">
                <div
                  className={`h-full rounded-full bg-gradient-to-r ${throttleGradient} transition-all duration-100 ease-out`}
                  style={{ width: `${throttlePct}%` }}
                />
                {isCornerLimited && (
                  <div
                    className="absolute top-0 bottom-0 w-1 bg-amber-400 z-10 pointer-events-none"
                    style={{ left: `${cornerCapPct}%` }}
                  />
                )}
              </div>
            </div>
          </>
        )}

        {/* Hero Prompt Layout: Giant Square Card on Left + (Prompt Bar on top & 2x2 Grid on bottom) on Right */}
        {hasPromptHero ? (
          <div className="flex gap-2 sm:gap-3 w-full h-[clamp(190px,31dvh,290px)] shrink-0 select-none touch-manipulation">
            {/* Left: Giant Hero Image Card (Spans full console height & maintains square aspect ratio!) */}
            <div className="h-full aspect-square rounded-2xl bg-slate-900/95 border-2 border-slate-700/80 p-2 shadow-2xl flex items-center justify-center shrink-0 overflow-hidden relative">
              <div className="w-full h-full rounded-xl bg-white p-2 shadow-sm border border-black/10 flex items-center justify-center overflow-hidden">
                <img
                  src={question.promptImage}
                  alt={question.targetWordJa || 'Question Prompt'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain pointer-events-none select-none"
                />
              </div>
            </div>

            {/* Right: Question Prompt Bar (or Docked Pit-Stop Bar) on Top + 2x2 Answer Grid on Bottom */}
            <div className="flex-1 flex flex-col gap-1.5 min-w-0 h-full">
              {/* Question Prompt Bar */}
              {penaltySecondsLeft > 0 ? (
                renderDockedPitStopBanner(true)
              ) : (
                <div className="w-full min-h-10 sm:min-h-11 px-3 sm:px-4 py-1 rounded-xl bg-slate-900/90 border border-slate-700/80 flex items-center justify-between gap-2 text-center shadow-md shrink-0">
                  <div className="w-4 shrink-0" />
                  <div className="flex-1 flex items-center justify-center min-w-0">
                    {question.isMath ? (
                      <h4
                        className={`${
                          (question.promptText?.length || 0) > 26
                            ? 'text-xs sm:text-sm md:text-base'
                            : (question.promptText?.length || 0) > 16
                            ? 'text-sm sm:text-base md:text-lg'
                            : 'text-lg sm:text-xl md:text-2xl'
                        } font-black text-amber-300 tracking-tight leading-snug text-center line-clamp-2 break-words`}
                      >
                        {question.promptRuby && question.promptRuby.length > 0 ? (
                          <RubyText
                            ruby={question.promptRuby}
                            kanji={question.promptText}
                            className="font-black text-amber-300 leading-snug justify-center"
                            rtClassName="text-amber-100/90 font-semibold select-none"
                          />
                        ) : (
                          question.promptText
                        )}
                      </h4>
                    ) : question.promptType === 'JA_MEANING' ? (
                      <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 min-w-0">
                        <RubyText
                          ruby={question.targetWordRuby}
                          kanji={question.targetWordJa}
                          hiragana={question.targetWordHiragana}
                          className="text-lg sm:text-xl md:text-2xl font-black text-white text-center leading-tight break-words"
                          rtClassName="text-cyan-300 font-semibold select-none"
                        />
                        <span className="text-xs sm:text-sm md:text-base font-bold text-slate-300 whitespace-nowrap shrink-0">
                          {t('in English?', 'は英語で？')}
                        </span>
                      </div>
                    ) : (
                      <h4
                        className={`${
                          (question.promptText?.length || 0) > 36
                            ? 'text-xs sm:text-sm md:text-base'
                            : (question.promptText?.length || 0) > 22
                            ? 'text-sm sm:text-base md:text-lg'
                            : 'text-base sm:text-lg md:text-xl'
                        } font-black text-white tracking-tight leading-snug text-center line-clamp-2 break-words`}
                      >
                        {question.promptText}
                      </h4>
                    )}
                    {feedback?.isCorrect && question.exampleSentenceEn && (
                      <span className="hidden sm:inline-block ml-2 text-xs font-black text-emerald-300 truncate shrink-0">
                        ✓ {question.exampleSentenceEn}
                      </span>
                    )}
                  </div>
                  <div className="w-4 shrink-0" />
                </div>
              )}

              {/* 2x2 Choice Buttons Grid */}
              <div className={`grid grid-cols-2 gap-1.5 sm:gap-2 w-full flex-1 min-h-0 relative transition-all duration-200 ${readGuardActive ? 'opacity-85 scale-[0.99]' : 'opacity-100 scale-100'}`}>
                {/* Progressive Heat Veil (20% + 10%/tap -> fades back down) */}
                {renderPitStopHeatVeil()}

                {question.options.map((option, idx) => {
                  const style = OPTION_STYLES[idx % OPTION_STYLES.length];
                  const colorOverride = resolveColorQuestionStyle(question, option);
                  const isSelected = feedback?.optionId === option.id;
                  const isFeedbackCorrect = isSelected && feedback?.isCorrect;
                  const isFeedbackWrong = isSelected && !feedback?.isCorrect;
                  const isEliminated = eliminatedOptionIds.has(option.id);
                  const isEnToJa = isEnglishPromptType(question.promptType);
                  const isLockoutActive = penaltySecondsLeft > 0;
                  const isDarkText =
                    style.color === 'yellow' &&
                    !isFeedbackCorrect &&
                    !isFeedbackWrong &&
                    !isEliminated;
                  const textColor =
                    colorOverride && !isFeedbackCorrect && !isFeedbackWrong && !isEliminated
                      ? colorOverride.textClass
                      : isDarkText
                      ? 'text-slate-950'
                      : 'text-white';
                  const subTextColor =
                    colorOverride && !isFeedbackCorrect && !isFeedbackWrong && !isEliminated
                      ? colorOverride.subTextClass
                      : isDarkText
                      ? 'text-slate-800'
                      : 'text-white/90';

                  let btnBg = colorOverride ? `${colorOverride.bg} border-2 ${colorOverride.border}` : style.bg;
                  if (isFeedbackCorrect) btnBg = 'bg-emerald-500 border-b-4 border-emerald-700';
                  if (isFeedbackWrong) btnBg = 'bg-rose-700 animate-shake';
                  if (isEliminated && !isFeedbackWrong) btnBg = 'bg-slate-900 border border-slate-800';

                  const text = isEnToJa
                    ? option.ja_kanji || option.ja_hiragana || option.english
                    : option.english || (option as any).text || '';

                  const parenMatch = text.match(/^(.*?)\s*[(（](.*?)[)）]$/);
                  const mainText = parenMatch ? parenMatch[1] : text;
                  const subReading = parenMatch ? parenMatch[2] : null;

                  const jaSizeClass = getJapaneseVocabSizeClass(option.ja_kanji, option.ja_hiragana, 'compact');

                  const showPhonicsChunks =
                    !isEnToJa &&
                    scaffoldingLevel !== 'CHALLENGE' &&
                    option.phonicsChunks &&
                    option.phonicsChunks.length > 1;

                  const showKatakana =
                    !isEnToJa &&
                    !question.isMath &&
                    scaffoldingLevel === 'FULL' &&
                    option.en_katakana;

                  return (
                    <button
                      key={option.id}
                      type="button"
                      disabled={disabled || isAnswering || isLockoutActive || isEliminated}
                      onClick={() => handleSelectOption(option.id)}
                      className={`w-full h-full rounded-xl sm:rounded-2xl font-black ${textColor} flex items-center justify-center p-1.5 sm:p-2 shadow-md active:scale-[0.98] transition-transform cursor-pointer relative overflow-hidden border-2 touch-manipulation border-white/20 ${btnBg} ${
                        isEliminated
                          ? 'opacity-25 grayscale cursor-not-allowed scale-95 border border-dashed border-rose-500/40'
                          : isLockoutActive
                          ? 'cursor-not-allowed ring-1 ring-amber-400/40'
                          : disabled
                          ? 'opacity-40 cursor-not-allowed'
                          : 'hover:brightness-105'
                      }`}
                    >
                      <div className="w-full h-full flex items-center justify-center px-2 sm:px-3 text-center pointer-events-none z-10">
                        <div className="flex-1 min-w-0 flex flex-col items-center text-center justify-center w-full">
                          {subReading ? (
                            <div className="flex flex-col items-center text-center w-full">
                              <AutoFitVocabText
                                as="span"
                                text={mainText}
                                maxPx={20}
                                minPx={12}
                                maxLines="auto"
                                className={`font-black text-center ${textColor}`}
                              />
                              <span className={`text-[11px] sm:text-xs font-semibold ${subTextColor} mt-0.5 leading-none truncate max-w-full`}>
                                {subReading}
                              </span>
                            </div>
                          ) : isEnToJa || (question.isMath && option.ruby && option.ruby.length > 0) ? (
                            <RubyText
                              ruby={option.ruby}
                              kanji={question.isMath ? text : option.ja_kanji}
                              hiragana={option.ja_hiragana}
                              className={`${jaSizeClass} font-black ${textColor} text-center justify-center`}
                            />
                          ) : showPhonicsChunks ? (
                            <AutoFitVocabText
                              as="span"
                              text={option.phonicsChunks!.join('·')}
                              maxPx={21}
                              minPx={12}
                              maxLines="auto"
                              className={`font-black text-center ${textColor}`}
                            >
                              {option.phonicsChunks!.map((chunk, cIdx) => (
                                <React.Fragment key={cIdx}>
                                  <span
                                    className={
                                      cIdx === 0
                                        ? isDarkText
                                          ? 'text-indigo-900 underline decoration-indigo-700/60 decoration-2 underline-offset-4'
                                          : 'text-yellow-200 underline decoration-yellow-300/60 decoration-2 underline-offset-4'
                                        : textColor
                                    }
                                  >
                                    {chunk}
                                  </span>
                                  {cIdx < option.phonicsChunks!.length - 1 && (
                                    <span className={`${isDarkText ? 'text-slate-700/70' : 'text-white/55'} mx-0.5 font-normal`}>·</span>
                                  )}
                                </React.Fragment>
                              ))}
                            </AutoFitVocabText>
                          ) : (
                            <AutoFitVocabText
                              as="span"
                              text={text}
                              maxPx={21}
                              minPx={12}
                              maxLines="auto"
                              className={`font-black text-center ${textColor}`}
                            />
                          )}

                          {showKatakana && (
                            <span className={`${getKatakanaVocabSizeClass(option.en_katakana, 'compact')} ${subTextColor} mt-0.5 leading-none truncate max-w-full`}>
                              [{option.en_katakana}]
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Standard Full-Width Layout: Top Prompt Bar (or Docked Pit-Stop Bar) */}
            {penaltySecondsLeft > 0 ? (
              renderDockedPitStopBanner(false)
            ) : question.promptType === 'AUDIO_ONLY' ? (
              <button
                type="button"
                onClick={handleTapAudioPromptBar}
                disabled={disabled}
                className={`w-full shrink-0 min-h-11 sm:min-h-12 px-3 sm:px-4 py-1 mb-1 sm:mb-1.5 rounded-xl border-2 flex items-center justify-between gap-2 text-center shadow-lg transition-all active:scale-[0.99] cursor-pointer touch-manipulation relative ${
                  isMuted
                    ? 'bg-gradient-to-r from-rose-600 to-red-600 border-rose-300 text-white animate-pulse'
                    : showAudioRescueNudge
                    ? 'bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500 border-yellow-200 text-slate-950 shadow-[0_0_20px_rgba(245,158,11,0.55)] animate-pulse'
                    : 'bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-600 hover:from-blue-500 hover:to-indigo-500 border-cyan-300/75 text-white shadow-[0_0_16px_rgba(59,130,246,0.45)]'
                }`}
              >
                <div className="flex items-center gap-2 shrink-0">
                  {isMuted ? (
                    <VolumeX size={20} className="shrink-0" />
                  ) : (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Volume2 size={20} className="shrink-0" />
                      <span className="flex items-end gap-0.5 h-4" aria-hidden="true">
                        <span
                          className={`w-1 rounded-full bg-current transition-all ${
                            isPlayingWord ? 'h-4 animate-pulse' : 'h-2 opacity-80'
                          }`}
                        />
                        <span
                          className={`w-1 rounded-full bg-current transition-all ${
                            isPlayingWord ? 'h-2.5 animate-pulse' : 'h-3.5 opacity-95'
                          }`}
                        />
                        <span
                          className={`w-1 rounded-full bg-current transition-all ${
                            isPlayingWord ? 'h-4 animate-pulse' : 'h-2.5 opacity-85'
                          }`}
                        />
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex-1 flex items-center justify-center min-w-0">
                  <span className="text-sm sm:text-base md:text-lg font-black tracking-tight truncate">
                    {isMuted ? (
                      t('App Muted! Tap to Unmute & Listen', 'アプリの音がミュート中！タップして音をONにしてきく')
                    ) : showAudioRescueNudge ? (
                      t('🔊 Can’t hear? Press iPad Volume + & tap!', '🔊 きこえない？ iPadの＋ボタンで音量を上げてタップ！')
                    ) : language === 'ja' ? (
                      'タップして もういちど きく'
                    ) : (
                      'Tap to Listen Again'
                    )}
                  </span>
                </div>

                <span
                  className={`px-2 py-0.5 rounded-full font-black text-[10px] sm:text-xs whitespace-nowrap shrink-0 border ${
                    showAudioRescueNudge
                      ? 'bg-slate-950/90 text-amber-300 border-slate-800'
                      : 'bg-white/20 text-white border-white/30'
                  }`}
                >
                  {isMuted ? '🔇 → 🔊' : t('Vol +', '＋音量UP')}
                </span>
              </button>
            ) : (
              <div
                className="w-full shrink-0 min-h-11 sm:min-h-12 px-3 sm:px-4 py-1 mb-1 sm:mb-1.5 rounded-xl bg-slate-900/90 border border-slate-700/80 flex items-center justify-between gap-2 text-center shadow-md relative"
              >
                <div className="w-8 shrink-0" />
                <div className="flex-1 flex items-center justify-center min-w-0">
                  {question.isMath ? (
                    <h4
                      className={`${
                        (question.promptText?.length || 0) > 26
                          ? 'text-sm sm:text-base md:text-lg'
                          : (question.promptText?.length || 0) > 16
                          ? 'text-base sm:text-lg md:text-xl'
                          : 'text-xl sm:text-2xl md:text-3xl'
                      } font-black text-amber-300 tracking-tight leading-snug text-center drop-shadow-sm font-display line-clamp-2 break-words`}
                    >
                      {question.promptRuby && question.promptRuby.length > 0 ? (
                        <RubyText
                          ruby={question.promptRuby}
                          kanji={question.promptText}
                          className="font-black text-amber-300 leading-snug justify-center"
                          rtClassName="text-amber-100/90 font-semibold select-none"
                        />
                      ) : (
                        question.promptText
                      )}
                    </h4>
                  ) : question.promptType === 'JA_MEANING' ? (
                    <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 min-w-0">
                      <RubyText
                        ruby={question.targetWordRuby}
                        kanji={question.targetWordJa}
                        hiragana={question.targetWordHiragana}
                        className="text-xl sm:text-2xl md:text-3xl font-black text-white text-center leading-tight break-words"
                        rtClassName="text-cyan-300 font-semibold select-none"
                      />
                      <span className="text-sm sm:text-base md:text-lg font-bold text-slate-300 whitespace-nowrap shrink-0">
                        {t('in English?', 'は英語で？')}
                      </span>
                    </div>
                  ) : (
                    <h4
                      className={`${
                        (question.promptText?.length || 0) > 42
                          ? 'text-xs sm:text-sm md:text-base'
                          : (question.promptText?.length || 0) > 24
                          ? 'text-sm sm:text-base md:text-lg'
                          : 'text-base sm:text-lg md:text-xl'
                      } font-black text-white tracking-tight leading-snug text-center line-clamp-2 break-words`}
                    >
                      {question.promptText}
                    </h4>
                  )}

                  {feedback?.isCorrect && question.exampleSentenceEn && (
                    <span className="hidden sm:inline-block ml-2 text-xs font-black text-emerald-300 truncate shrink-0">
                      ✓ {question.exampleSentenceEn}
                    </span>
                  )}
                </div>

                <div className="w-8 shrink-0" />
              </div>
            )}

        {/* 4 Touch Choice Buttons: Interlocking L-Pods when options contain illustrations, or standard 2x2 grid for text */}
        {hasChoiceImages && question.options.length === 4 ? (
          <div className={`grid grid-cols-2 gap-2 sm:gap-2.5 relative w-full h-[clamp(164px,27dvh,264px)] shrink-0 select-none touch-manipulation transition-all duration-200 ${readGuardActive ? 'opacity-85 scale-[0.99]' : 'opacity-100 scale-100'}`}>
            {/* Progressive Heat Veil (20% + 10%/tap -> fades back down) */}
            {renderPitStopHeatVeil()}

            {/* Helper to format ESL text */}
            {(() => {
              const formatOpt = (opt: any) => {
                const isEnToJa = isEnglishPromptType(question.promptType);
                const raw = isEnToJa
                  ? opt.ja_kanji || opt.ja_hiragana || opt.english
                  : opt.english || opt.text || '';
                const m = raw.match(/^(.*?)\s*[(（](.*?)[)）]$/);
                const mainText = m ? m[1] : raw;
                const subReading = m ? m[2] : null;
                const jaSizeClass = getJapaneseVocabSizeClass(opt.ja_kanji, opt.ja_hiragana, 'compact');
                const showPhonicsChunks =
                  !isEnToJa &&
                  scaffoldingLevel !== 'CHALLENGE' &&
                  opt.phonicsChunks &&
                  opt.phonicsChunks.length > 1;
                const showKatakana =
                  !isEnToJa &&
                  !question.isMath &&
                  scaffoldingLevel === 'FULL' &&
                  opt.en_katakana;
                return { raw, mainText, subReading, jaSizeClass, showPhonicsChunks, showKatakana, isEnToJa };
              };

              const renderTextContent = (opt: any, isDarkText: boolean) => {
                const info = formatOpt(opt);
                const textColor = isDarkText ? 'text-slate-950' : 'text-white';
                const subColor = isDarkText ? 'text-slate-800' : 'text-white/90';

                if (info.subReading) {
                  return (
                    <div className="flex flex-col items-center text-center justify-center min-w-0 w-full px-2">
                      <AutoFitVocabText
                        as="span"
                        text={info.mainText}
                        maxPx={20}
                        minPx={12}
                        maxLines="auto"
                        className={`font-black text-center ${textColor}`}
                      />
                      <span className={`text-[10px] sm:text-xs font-semibold leading-none mt-0.5 truncate max-w-full text-center ${subColor}`}>
                        {info.subReading}
                      </span>
                    </div>
                  );
                }
                if (info.isEnToJa) {
                  return (
                    <div className="flex flex-col items-center text-center justify-center min-w-0 w-full px-2">
                      <RubyText
                        ruby={opt.ruby}
                        kanji={opt.ja_kanji}
                        hiragana={opt.ja_hiragana}
                        className={`${info.jaSizeClass} font-black ${textColor} text-center justify-center`}
                      />
                    </div>
                  );
                }
                if (info.showPhonicsChunks) {
                  return (
                    <div className="flex flex-col items-center text-center justify-center min-w-0 w-full px-2">
                      <AutoFitVocabText
                        as="span"
                        text={opt.phonicsChunks!.join('·')}
                        maxPx={20}
                        minPx={12}
                        maxLines="auto"
                        className={`font-black text-center ${textColor}`}
                      >
                        {opt.phonicsChunks!.map((chunk: string, cIdx: number) => (
                          <React.Fragment key={cIdx}>
                            <span
                              className={
                                cIdx === 0
                                  ? isDarkText
                                    ? 'text-indigo-900 underline decoration-indigo-700/60 decoration-2 underline-offset-4'
                                    : 'text-yellow-200 underline decoration-yellow-300/60 decoration-2 underline-offset-4'
                                  : ''
                              }
                            >
                              {chunk}
                            </span>
                            {cIdx < opt.phonicsChunks!.length - 1 && (
                              <span className="opacity-60 mx-0.5 font-normal">·</span>
                            )}
                          </React.Fragment>
                        ))}
                      </AutoFitVocabText>
                      {info.showKatakana && (
                        <span className={`${getKatakanaVocabSizeClass(opt.en_katakana, 'compact')} mt-0.5 leading-none truncate max-w-full text-center ${subColor}`}>
                          [{opt.en_katakana}]
                        </span>
                      )}
                    </div>
                  );
                }
                return (
                  <div className="flex flex-col items-center text-center justify-center min-w-0 w-full px-2">
                    <AutoFitVocabText
                      as="span"
                      text={info.raw}
                      maxPx={20}
                      minPx={12}
                      maxLines="auto"
                      className={`font-black text-center ${textColor}`}
                    />
                    {info.showKatakana && (
                      <span className={`${getKatakanaVocabSizeClass(opt.en_katakana, 'compact')} mt-0.5 leading-none truncate max-w-full text-center ${subColor}`}>
                        [{opt.en_katakana}]
                      </span>
                    )}
                  </div>
                );
              };

              const renderCluster = (
                pOpt: any, // Option A (Red or Blue)
                sOpt: any, // Option B (Yellow or Green)
                pStyle: any,
                sStyle: any,
                isYellowTheme: boolean
              ) => {
                const isPSelected = feedback?.optionId === pOpt.id;
                const isPCorrect = isPSelected && feedback?.isCorrect;
                const isPWrong = isPSelected && !feedback?.isCorrect;
                const isPEliminated = eliminatedOptionIds.has(pOpt.id);
                let pBg = pStyle.bg;
                if (isPCorrect) pBg = 'bg-emerald-500';
                if (isPWrong) pBg = 'bg-rose-700 animate-shake';
                if (isPEliminated && !isPWrong) pBg = 'bg-slate-900 border-slate-800 opacity-25 grayscale';

                const isSSelected = feedback?.optionId === sOpt.id;
                const isSCorrect = isSSelected && feedback?.isCorrect;
                const isSWrong = isSSelected && !feedback?.isCorrect;
                const isSEliminated = eliminatedOptionIds.has(sOpt.id);
                const isSYellowTextDark =
                  isYellowTheme && !isSCorrect && !isSWrong && !isSEliminated;
                let sBg = sStyle.bg;
                if (isSCorrect) sBg = 'bg-emerald-500';
                if (isSWrong) sBg = 'bg-rose-700 animate-shake';
                if (isSEliminated && !isSWrong) sBg = 'bg-slate-900 border-slate-800 opacity-25 grayscale';

                const isLock = penaltySecondsLeft > 0;
                const isPPressed = activeTouchId === pOpt.id;
                const isSPressed = activeTouchId === sOpt.id;

                return (
                  <div className="relative w-full h-full grid grid-cols-[29%_1fr_29%] grid-rows-2 rounded-2xl bg-slate-950/90 border border-slate-800 shadow-xl overflow-hidden p-0.5">
                    {/* Primary Tall Image Pod (Left column, rows 1 & 2) */}
                    <button
                      type="button"
                      disabled={disabled || isAnswering || isLock || isPEliminated}
                      onClick={() => handleSelectOption(pOpt.id)}
                      onTouchStart={() => setActiveTouchId(pOpt.id)}
                      onTouchEnd={() => setActiveTouchId(null)}
                      onMouseDown={() => setActiveTouchId(pOpt.id)}
                      onMouseUp={() => setActiveTouchId(null)}
                      className={`col-start-1 row-span-2 rounded-l-xl flex flex-col items-center justify-center p-1 relative border-y-2 border-l-2 border-r-0 border-white/20 active:scale-[0.98] transition-all cursor-pointer touch-manipulation overflow-hidden ${pBg} ${isPPressed ? 'scale-[0.98] brightness-110' : ''}`}
                    >
                      {pOpt.image ? (
                        <div className="w-[92%] h-[84%] rounded-xl bg-white p-1 shadow-sm border border-black/10 flex items-center justify-center overflow-hidden">
                          <img
                            src={pOpt.image}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain pointer-events-none select-none"
                          />
                        </div>
                      ) : (
                        <span className="text-3xl text-white font-black">▲</span>
                      )}
                    </button>

                    {/* Secondary Top Text Bar (Middle column, Row 1) */}
                    <button
                      type="button"
                      disabled={disabled || isAnswering || isLock || isSEliminated}
                      onClick={() => handleSelectOption(sOpt.id)}
                      onTouchStart={() => setActiveTouchId(sOpt.id)}
                      onTouchEnd={() => setActiveTouchId(null)}
                      onMouseDown={() => setActiveTouchId(sOpt.id)}
                      onMouseUp={() => setActiveTouchId(null)}
                      className={`col-start-2 row-start-1 rounded-none flex items-center justify-center px-2 py-1 relative border-t-2 border-l-2 border-b-2 border-r-0 border-t-white/20 border-l-slate-950 border-b-slate-950 active:scale-[0.98] transition-all cursor-pointer touch-manipulation overflow-hidden ${sBg} ${isSPressed ? 'scale-[0.98] brightness-110' : ''}`}
                    >
                      {renderTextContent(sOpt, isSYellowTextDark)}
                    </button>

                    {/* Primary Bottom Text Bar (Middle column, Row 2) */}
                    <button
                      type="button"
                      disabled={disabled || isAnswering || isLock || isPEliminated}
                      onClick={() => handleSelectOption(pOpt.id)}
                      onTouchStart={() => setActiveTouchId(pOpt.id)}
                      onTouchEnd={() => setActiveTouchId(null)}
                      onMouseDown={() => setActiveTouchId(pOpt.id)}
                      onMouseUp={() => setActiveTouchId(null)}
                      className={`col-start-2 row-start-2 rounded-none flex items-center justify-center px-2 py-1 relative border-b-2 border-r-2 border-t-0 border-l-0 border-b-white/20 border-r-slate-950 active:scale-[0.98] transition-all cursor-pointer touch-manipulation overflow-hidden ${pBg} ${isPPressed ? 'scale-[0.98] brightness-110' : ''}`}
                    >
                      {renderTextContent(pOpt, false)}
                    </button>

                    {/* Secondary Tall Image Pod (Right column, rows 1 & 2) */}
                    <button
                      type="button"
                      disabled={disabled || isAnswering || isLock || isSEliminated}
                      onClick={() => handleSelectOption(sOpt.id)}
                      onTouchStart={() => setActiveTouchId(sOpt.id)}
                      onTouchEnd={() => setActiveTouchId(null)}
                      onMouseDown={() => setActiveTouchId(sOpt.id)}
                      onMouseUp={() => setActiveTouchId(null)}
                      className={`col-start-3 row-span-2 rounded-r-xl flex flex-col items-center justify-center p-1 relative border-y-2 border-r-2 border-l-0 border-white/20 active:scale-[0.98] transition-all cursor-pointer touch-manipulation overflow-hidden ${sBg} ${isSPressed ? 'scale-[0.98] brightness-110' : ''}`}
                    >
                      {sOpt.image ? (
                        <div className="w-[92%] h-[84%] rounded-xl bg-white p-1 shadow-sm border border-black/10 flex items-center justify-center overflow-hidden">
                          <img
                            src={sOpt.image}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain pointer-events-none select-none"
                          />
                        </div>
                      ) : (
                        <span className={`text-3xl font-black ${isYellowTheme ? 'text-slate-950' : 'text-white'}`}>●</span>
                      )}
                    </button>
                  </div>
                );
              };

              return (
                <>
                  {/* Left Cluster: Option 1 (Red L) & Option 3 (Yellow Inverted L) */}
                  {renderCluster(
                    question.options[0],
                    question.options[2],
                    OPTION_STYLES[0],
                    OPTION_STYLES[2],
                    true
                  )}

                  {/* Right Cluster: Option 2 (Blue L) & Option 4 (Green Inverted L) */}
                  {renderCluster(
                    question.options[1],
                    question.options[3],
                    OPTION_STYLES[1],
                    OPTION_STYLES[3],
                    false
                  )}
                </>
              );
            })()}
          </div>
        ) : (
          <div className={`grid grid-cols-2 gap-1.5 sm:gap-2 relative w-full h-[clamp(156px,25dvh,252px)] shrink-0 select-none touch-manipulation transition-all duration-200 ${readGuardActive ? 'opacity-85 scale-[0.99]' : 'opacity-100 scale-100'}`}>
            {/* Progressive Heat Veil (20% + 10%/tap -> fades back down) */}
            {renderPitStopHeatVeil()}

            {question.options.map((option, idx) => {
              const style = OPTION_STYLES[idx % OPTION_STYLES.length];
              const colorOverride = resolveColorQuestionStyle(question, option);
              const isSelected = feedback?.optionId === option.id;
              const isFeedbackCorrect = isSelected && feedback?.isCorrect;
              const isFeedbackWrong = isSelected && !feedback?.isCorrect;
              const isEliminated = eliminatedOptionIds.has(option.id);
              const isEnToJa = isEnglishPromptType(question.promptType);
              const isLockoutActive = penaltySecondsLeft > 0;
              const isDarkText =
                style.color === 'yellow' &&
                !isFeedbackCorrect &&
                !isFeedbackWrong &&
                !isEliminated;
              const textColor =
                colorOverride && !isFeedbackCorrect && !isFeedbackWrong && !isEliminated
                  ? colorOverride.textClass
                  : isDarkText
                  ? 'text-slate-950'
                  : 'text-white';
              const subTextColor =
                colorOverride && !isFeedbackCorrect && !isFeedbackWrong && !isEliminated
                  ? colorOverride.subTextClass
                  : isDarkText
                  ? 'text-slate-800'
                  : 'text-white/90';

              let btnBg = colorOverride ? `${colorOverride.bg} border-2 ${colorOverride.border}` : style.bg;
              if (isFeedbackCorrect) btnBg = 'bg-emerald-500 border-b-4 border-emerald-700';
              if (isFeedbackWrong) btnBg = 'bg-rose-700 animate-shake';
              if (isEliminated && !isFeedbackWrong) btnBg = 'bg-slate-900 border border-slate-800';

              const text = isEnToJa
                ? option.ja_kanji || option.ja_hiragana || option.english
                : option.english || (option as any).text || '';

              // Check for furigana reading in parentheses, e.g. "直角三角形 (ちょっかくさんかくけい)"
              const parenMatch = text.match(/^(.*?)\s*[(（](.*?)[)）]$/);
              const mainText = parenMatch ? parenMatch[1] : text;
              const subReading = parenMatch ? parenMatch[2] : null;

              const jaSizeClass = getJapaneseVocabSizeClass(option.ja_kanji, option.ja_hiragana, 'compact');

              const showPhonicsChunks =
                !isEnToJa &&
                scaffoldingLevel !== 'CHALLENGE' &&
                option.phonicsChunks &&
                option.phonicsChunks.length > 1;

              const showKatakana =
                !isEnToJa &&
                !question.isMath &&
                scaffoldingLevel === 'FULL' &&
                option.en_katakana;

              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={disabled || isAnswering || isLockoutActive || isEliminated}
                  onClick={() => handleSelectOption(option.id)}
                  className={`w-full min-h-[54px] h-full rounded-xl sm:rounded-2xl font-black ${textColor} flex items-center justify-center p-1.5 sm:p-2 shadow-md active:scale-[0.98] transition-transform cursor-pointer relative overflow-hidden border-2 touch-manipulation border-white/20 ${btnBg} ${
                    isEliminated
                      ? 'opacity-25 grayscale cursor-not-allowed scale-95 border border-dashed border-rose-500/40'
                      : isLockoutActive
                      ? 'cursor-not-allowed ring-1 ring-amber-400/40'
                      : disabled
                      ? 'opacity-40 cursor-not-allowed'
                      : 'hover:brightness-105'
                  }`}
                >
                  {/* Subtle corner shortcut pill (doesn't push or constrain center text) */}
                  <div className="absolute top-2 left-2.5 z-10 pointer-events-none opacity-65 flex items-center gap-1">
                    <span
                      className={`text-[10px] sm:text-xs font-mono font-black px-1.5 py-0.5 rounded-md border ${
                        isDarkText
                          ? 'text-slate-950 bg-black/15 border-black/15'
                          : 'text-white/80 bg-black/35 border-white/10'
                      }`}
                    >
                      {idx + 1}
                    </span>
                  </div>

                  {/* Choice Card Content */}
                  <div className="w-full h-full flex items-center justify-center px-2 sm:px-3 text-center pointer-events-none z-10">
                    <div className="flex-1 min-w-0 flex flex-col items-center text-center justify-center w-full">
                      {subReading ? (
                        <div className="flex flex-col items-center text-center w-full">
                          <AutoFitVocabText
                            as="span"
                            text={mainText}
                            maxPx={21}
                            minPx={12}
                            maxLines="auto"
                            className={`font-black text-center ${textColor}`}
                          />
                          <span className={`text-[11px] sm:text-xs font-semibold ${subTextColor} mt-0.5 leading-none truncate max-w-full`}>
                            {subReading}
                          </span>
                        </div>
                      ) : isEnToJa || (question.isMath && option.ruby && option.ruby.length > 0) ? (
                        <RubyText
                          ruby={option.ruby}
                          kanji={question.isMath ? text : option.ja_kanji}
                          hiragana={option.ja_hiragana}
                          className={`${jaSizeClass} font-black ${textColor} text-center justify-center`}
                        />
                      ) : showPhonicsChunks ? (
                        <AutoFitVocabText
                          as="span"
                          text={option.phonicsChunks!.join('·')}
                          maxPx={21}
                          minPx={12}
                          maxLines="auto"
                          className={`font-black text-center ${textColor}`}
                        >
                          {option.phonicsChunks!.map((chunk, cIdx) => (
                            <React.Fragment key={cIdx}>
                              <span
                                className={
                                  cIdx === 0
                                    ? isDarkText
                                      ? 'text-indigo-900 underline decoration-indigo-700/60 decoration-2 underline-offset-4'
                                      : 'text-yellow-200 underline decoration-yellow-300/60 decoration-2 underline-offset-4'
                                    : textColor
                                }
                              >
                                {chunk}
                              </span>
                              {cIdx < option.phonicsChunks!.length - 1 && (
                                <span className={`${isDarkText ? 'text-slate-700/70' : 'text-white/55'} mx-0.5 font-normal`}>·</span>
                              )}
                            </React.Fragment>
                          ))}
                        </AutoFitVocabText>
                      ) : (
                        <AutoFitVocabText
                          as="span"
                          text={text}
                          maxPx={21}
                          minPx={12}
                          maxLines="auto"
                          className={`font-black text-center ${textColor}`}
                        />
                      )}

                      {showKatakana && (
                        <span className={`${getKatakanaVocabSizeClass(option.en_katakana, 'compact')} ${subTextColor} mt-0.5 leading-none truncate max-w-full`}>
                          [{option.en_katakana}]
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
          </>
        )}
      </div>
    </div>
  );
};

export const DeskStudentDeck = SuzukaStudentDeck;
