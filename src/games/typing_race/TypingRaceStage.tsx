import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Box,
  Flag,
  Keyboard,
  Palette,
  Volume2,
  Zap,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useAudio } from '@/context/AudioContext';
import { soundEffects } from '@/services/soundEffects';
import { getServerTime } from '@/services/rtdbSafe';
import { Classroom3DErrorBoundary } from '@/components/common/Classroom3DErrorBoundary';
import { TypingKeyboard } from './TypingKeyboard';
import { TypingRace3DStage, type Typing3DRunnerInput } from './TypingRace3DStage';
import { computeGhostProgress } from './trackMath';
import {
  computeRaceMetrics,
  createPromptTypingState,
  formatRaceTime,
  getTypingDisplayParts,
  processKeyInput,
  type PromptTypingState,
} from './typingEngine';
import {
  DEFAULT_RUNNER_APPEARANCE,
  getVehicleById,
  type TypingCourse,
  type TypingDifficulty,
  type TypingPrompt,
  type TypingQuestionCount,
  type TypingRacePlayer,
  type TypingRaceRunResult,
  type TypingRacerVehicleId,
  type TypingRunnerAppearance,
  type TypingSettings,
} from './types';
import type { TypingProgressPayload } from './useTypingRaceRoom';

const CPU_OPPONENTS: Array<{ id: string; nickname: string; speedFactor: number; appearance: TypingRunnerAppearance }> = [
  {
    id: 'cpu_hana',
    nickname: 'Hana',
    speedFactor: 0.86,
    appearance: {
      hairColor: '#4a3121',
      shirtColor: '#ec4899',
      shortsColor: '#1e293b',
      shoeColor: '#f59e0b',
      capColor: '#f8fafc',
      randoColor: '#ec4899',
      headgear: 'HEADBAND',
      outfit: 'TRACK',
    },
  },
  {
    id: 'cpu_ren',
    nickname: 'Ren',
    speedFactor: 1.0,
    appearance: {
      hairColor: '#1e1b2e',
      shirtColor: '#10b981',
      shortsColor: '#1e293b',
      shoeColor: '#2563eb',
      capColor: '#facc15',
      randoColor: '#10b981',
      headgear: 'CAP',
      outfit: 'TRACK',
    },
  },
  {
    id: 'cpu_sora',
    nickname: 'Sora',
    speedFactor: 1.14,
    appearance: {
      hairColor: '#7c4d25',
      shirtColor: '#f59e0b',
      shortsColor: '#1d4ed8',
      shoeColor: '#e11d48',
      capColor: '#e11d48',
      randoColor: '#2563eb',
      headgear: 'HEADBAND',
      outfit: 'TRACK',
    },
  },
];

export interface TypingRaceStageProps {
  mode: 'SOLO' | 'MULTIPLAYER';
  course: TypingCourse;
  difficulty: TypingDifficulty;
  count: TypingQuestionCount;
  prompts: TypingPrompt[];
  settings: TypingSettings;
  myNickname: string;
  myAvatar: string;
  myVehicle: TypingRacerVehicleId;
  myAppearance?: TypingRunnerAppearance;
  schoolShortName?: string;
  myUid?: string | null;
  players?: Record<string, TypingRacePlayer>;
  raceStartTime?: number; // Server timestamp when GO fires (0 -> start local 3s countdown)
  pbBestTimeMs?: number | null;
  pbWordSplitsMs?: number[] | null;
  onProgress?: (payload: TypingProgressPayload, forceFlush?: boolean) => void;
  onFinish: (result: TypingRaceRunResult) => void;
  onExit: () => void;
}

export const TypingRaceStage: React.FC<TypingRaceStageProps> = ({
  mode,
  course,
  difficulty,
  count,
  prompts,
  settings,
  myNickname,
  myAvatar,
  myVehicle,
  myAppearance = DEFAULT_RUNNER_APPEARANCE,
  schoolShortName = '二子玉川小',
  myUid,
  players,
  raceStartTime = 0,
  pbBestTimeMs = null,
  pbWordSplitsMs = null,
  onProgress,
  onFinish,
  onExit,
}) => {
  const { language } = useLanguage();
  const isJa = language === 'ja';
  const { playWordAudio, isMuted } = useAudio();

  const [showKeyboard, setShowKeyboard] = useState(settings.showTouchKeyboard);
  const [showFingerColors, setShowFingerColors] = useState(settings.showFingerColors);
  const [showNextKeyHint, setShowNextKeyHint] = useState(settings.showNextKeyHint);
  const [use3D, setUse3D] = useState(settings.use3DStage ?? true);
  const [lastKeystrokeAtPerf, setLastKeystrokeAtPerf] = useState(0);
  const [recentKps, setRecentKps] = useState(0);
  const keyTimesRef = useRef<number[]>([]);

  const [wordIndex, setWordIndex] = useState(0);
  const [typingState, setTypingState] = useState<PromptTypingState>(() =>
    prompts[0]
      ? createPromptTypingState(prompts[0])
      : createPromptTypingState({ id: 'empty', displayText: 'cat', canonicalTarget: 'cat' })
  );

  const [correctKeys, setCorrectKeys] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [shakeCount, setShakeCount] = useState(0);
  const [lastPressedKey, setLastPressedKey] = useState<string | null>(null);
  const [lastKeyMatched, setLastKeyMatched] = useState<boolean | null>(null);
  const [finished, setFinished] = useState(false);
  const [finalElapsedMs, setFinalElapsedMs] = useState<number | null>(null);

  // Synchronized countdown state
  const localTargetGoServerRef = useRef<number>(
    raceStartTime > 0 ? raceStartTime : getServerTime() + 2800
  );
  useEffect(() => {
    if (raceStartTime > 0) {
      localTargetGoServerRef.current = raceStartTime;
    }
  }, [raceStartTime]);

  const [countdownLabel, setCountdownLabel] = useState<string | null>('3');
  const [raceStarted, setRaceStarted] = useState(false);
  const [clockStarted, setClockStarted] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);

  const raceStartPerfRef = useRef<number>(0);
  const clockStartedRef = useRef(false);
  const wordSplitsRef = useRef<number[]>([]);
  const lastBeepRef = useRef<number | null>(null);
  const finishSentRef = useRef(false);
  const keyFlashTimerRef = useRef<number | null>(null);

  // Reset word state if prompts list changes completely
  useEffect(() => {
    setWordIndex(0);
    setTypingState(
      prompts[0]
        ? createPromptTypingState(prompts[0])
        : createPromptTypingState({ id: 'empty', displayText: 'cat', canonicalTarget: 'cat' })
    );
    setCorrectKeys(0);
    setMistakes(0);
    setFinished(false);
    setFinalElapsedMs(null);
    setClockStarted(false);
    setElapsedMs(0);
    clockStartedRef.current = false;
    wordSplitsRef.current = [];
    finishSentRef.current = false;
  }, [prompts]);

  const currentPrompt = prompts[wordIndex];
  const displayParts = useMemo(() => getTypingDisplayParts(typingState), [typingState]);

  const needsHyphen = useMemo(
    () => prompts.some((p) => p.canonicalTarget.includes('-') || p.hiragana?.includes('ー')),
    [prompts]
  );
  const needsApostrophe = useMemo(
    () => prompts.some((p) => p.canonicalTarget.includes("'")),
    [prompts]
  );
  const needsSpace = useMemo(
    () => prompts.some((p) => p.canonicalTarget.includes(' ')),
    [prompts]
  );
  const needsNumberRow = useMemo(
    () => prompts.some((p) => /[0-9]/.test(p.canonicalTarget)),
    [prompts]
  );

  // Countdown + Stopwatch RAF loop (uses performance.now() for smooth precision)
  useEffect(() => {
    let rafId = 0;

    const tick = () => {
      if (!raceStarted) {
        const remainingMs = localTargetGoServerRef.current - getServerTime();
        if (remainingMs <= 0) {
          setCountdownLabel('GO!');
          setRaceStarted(true);
          if (mode === 'MULTIPLAYER') {
            clockStartedRef.current = true;
            setClockStarted(true);
            raceStartPerfRef.current = performance.now();
          }
          if (!isMuted && lastBeepRef.current !== 0) {
            lastBeepRef.current = 0;
            soundEffects.playRaceCountdownBeep(true);
          }
          window.setTimeout(() => setCountdownLabel(null), 380);
          return;
        }
        const sec = Math.min(3, Math.max(1, Math.ceil(remainingMs / 1000)));
        setCountdownLabel(String(sec));
        if (!isMuted && lastBeepRef.current !== sec) {
          lastBeepRef.current = sec;
          soundEffects.playRaceCountdownBeep(false);
        }
      } else if (clockStartedRef.current && !finished) {
        setElapsedMs(Math.max(0, performance.now() - raceStartPerfRef.current));
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [raceStarted, finished, isMuted, mode]);

  const playCurrentPromptAudio = useCallback(() => {
    if (!currentPrompt || currentPrompt.isRomaji || currentPrompt.isMath) return;
    if (isMuted) return;
    playWordAudio(currentPrompt.audioUrl || undefined, currentPrompt.canonicalTarget).catch(() => {});
  }, [currentPrompt, isMuted, playWordAudio]);

  // Auto-play audio when a new English word appears after race starts
  useEffect(() => {
    if (!raceStarted || finished || !settings.autoPlayAudio) return;
    if (!currentPrompt || currentPrompt.isRomaji || currentPrompt.isMath) return;
    const t = window.setTimeout(() => {
      playCurrentPromptAudio();
    }, 60);
    return () => window.clearTimeout(t);
  }, [raceStarted, finished, wordIndex, settings.autoPlayAudio, currentPrompt, playCurrentPromptAudio]);

  const triggerKeyFeedback = useCallback((key: string, matched: boolean) => {
    setLastPressedKey(key);
    setLastKeyMatched(matched);
    if (keyFlashTimerRef.current !== null) {
      window.clearTimeout(keyFlashTimerRef.current);
    }
    keyFlashTimerRef.current = window.setTimeout(() => {
      setLastPressedKey(null);
      setLastKeyMatched(null);
    }, 120);
  }, []);

  useEffect(() => {
    return () => {
      if (keyFlashTimerRef.current !== null) {
        window.clearTimeout(keyFlashTimerRef.current);
      }
    };
  }, []);

  // Core key input handler shared by physical keyboard and touch TypingKeyboard
  const handleKeyInput = useCallback(
    (rawKey: string) => {
      if (!raceStarted || finished || !currentPrompt) return;
      if (!rawKey || rawKey.length !== 1) return;

      const lower = rawKey.toLowerCase();
      if (!/^[a-z0-9 '-]$/.test(lower)) return;

      if (!clockStartedRef.current) {
        clockStartedRef.current = true;
        setClockStarted(true);
        raceStartPerfRef.current = performance.now();
      }

      const res = processKeyInput(typingState, lower);
      triggerKeyFeedback(lower, res.matched);

      if (!res.matched) {
        const nextMistakes = mistakes + 1;
        setMistakes(nextMistakes);
        setShakeCount((c) => c + 1);
        if (!isMuted) {
          soundEffects.playTick();
        }
        const metrics = computeRaceMetrics(
          performance.now() - raceStartPerfRef.current,
          correctKeys,
          nextMistakes
        );
        onProgress?.({
          completedWords: wordIndex,
          currentCharRatio: getTypingDisplayParts(typingState).progressRatio,
          mistakes: nextMistakes,
          totalKeystrokes: correctKeys + nextMistakes,
          accuracy: metrics.accuracy,
          finished: false,
          finishTimeMs: null,
        });
        return;
      }

      const nowPerf = performance.now();
      const windowStart = nowPerf - 1500;
      const pruned = keyTimesRef.current.filter((t) => t >= windowStart);
      pruned.push(nowPerf);
      keyTimesRef.current = pruned;
      setLastKeystrokeAtPerf(nowPerf);
      setRecentKps(pruned.length / 1.5);

      const nextCorrect = correctKeys + 1;
      setCorrectKeys(nextCorrect);

      if (res.wordCompleted) {
        const nextWordIdx = wordIndex + 1;
        const nowElapsed = Math.max(200, Math.round(performance.now() - raceStartPerfRef.current));
        const metrics = computeRaceMetrics(nowElapsed, nextCorrect, mistakes);

        if (nextWordIdx >= prompts.length) {
          // FINISHED!
          if (!finishSentRef.current) {
            finishSentRef.current = true;
            wordSplitsRef.current.push(nowElapsed);
            setTypingState(res.nextState);
            setFinished(true);
            setFinalElapsedMs(nowElapsed);
            setElapsedMs(nowElapsed);
            if (!isMuted) {
              soundEffects.playCheckeredFlag();
            }
            onProgress?.(
              {
                completedWords: prompts.length,
                currentCharRatio: 0,
                mistakes,
                totalKeystrokes: nextCorrect + mistakes,
                accuracy: metrics.accuracy,
                finished: true,
                finishTimeMs: nowElapsed,
              },
              true
            );
            onFinish({
              course,
              difficulty,
              count,
              completedWords: prompts.length,
              totalQuestions: prompts.length,
              elapsedMs: nowElapsed,
              correctKeys: nextCorrect,
              mistakes,
              wpm: metrics.wpm,
              kps: metrics.kps,
              accuracy: metrics.accuracy,
              mode,
              wordSplitsMs: [...wordSplitsRef.current],
            });
          }
        } else {
          wordSplitsRef.current.push(nowElapsed);
          if (!isMuted) {
            soundEffects.playCorrect();
          }
          setWordIndex(nextWordIdx);
          setTypingState(createPromptTypingState(prompts[nextWordIdx]));
          onProgress?.(
            {
              completedWords: nextWordIdx,
              currentCharRatio: 0,
              mistakes,
              totalKeystrokes: nextCorrect + mistakes,
              accuracy: metrics.accuracy,
              finished: false,
              finishTimeMs: null,
            },
            true
          );
        }
      } else {
        setTypingState(res.nextState);
        if (!isMuted) {
          soundEffects.playWheelClick(820);
        }
        const metrics = computeRaceMetrics(
          performance.now() - raceStartPerfRef.current,
          nextCorrect,
          mistakes
        );
        onProgress?.({
          completedWords: wordIndex,
          currentCharRatio: getTypingDisplayParts(res.nextState).progressRatio,
          mistakes,
          totalKeystrokes: nextCorrect + mistakes,
          accuracy: metrics.accuracy,
          finished: false,
          finishTimeMs: null,
        });
      }
    },
    [
      raceStarted,
      finished,
      currentPrompt,
      typingState,
      mistakes,
      correctKeys,
      wordIndex,
      prompts,
      isMuted,
      course,
      difficulty,
      count,
      mode,
      onProgress,
      onFinish,
      triggerKeyFeedback,
    ]
  );

  // Global physical keyboard listener (hardware iPad folios & desktops)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onExit();
        return;
      }
      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        handleKeyInput(' ');
        return;
      }
      if (e.key.length === 1) {
        handleKeyInput(e.key);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleKeyInput, onExit]);

  // Build race lanes
  const totalQ = Math.max(1, prompts.length);
  const myProgressRatio = finished
    ? 1
    : Math.min(1, (wordIndex + displayParts.progressRatio) / totalQ);

  const raceLanes = useMemo(() => {
    if (mode === 'MULTIPLAYER' && players && Object.keys(players).length > 0) {
      return Object.values(players)
        .sort((a, b) => (a.id === myUid ? -1 : b.id === myUid ? 1 : a.joinedAt - b.joinedAt))
        .map((p) => {
          const isMe = p.id === myUid;
          const pct = isMe
            ? myProgressRatio * 100
            : p.finished
              ? 100
              : Math.min(100, ((p.completedWords + p.currentCharRatio) / totalQ) * 100);
          return {
            id: p.id,
            name: p.nickname,
            avatar: p.avatar,
            vehicle: getVehicleById(p.vehicle),
            pct,
            finished: isMe ? finished : p.finished,
            finishTimeMs: isMe ? finalElapsedMs : p.finishTimeMs,
            isMe,
            isGhost: false,
          };
        });
    }

    const lanes = [
      {
        id: 'me',
        name: myNickname || (isJa ? 'あなた' : 'You'),
        avatar: myAvatar,
        vehicle: getVehicleById(myVehicle),
        pct: myProgressRatio * 100,
        finished,
        finishTimeMs: finalElapsedMs,
        isMe: true,
        isGhost: false,
      },
    ];

    if (pbBestTimeMs && pbBestTimeMs > 0) {
      const ghostProg = clockStarted
        ? computeGhostProgress(elapsedMs, pbBestTimeMs, totalQ, pbWordSplitsMs)
        : 0;
      const ghostPct = ghostProg * 100;
      lanes.push({
        id: 'ghost_pb',
        name: isJa ? 'ベスト記録' : 'PB Ghost',
        avatar: '⭐',
        vehicle: {
          id: myVehicle,
          emoji: '👻',
          en: 'Ghost',
          ja: 'ゴースト',
          color: 'from-slate-400 to-slate-500',
        },
        pct: ghostPct,
        finished: ghostPct >= 100,
        finishTimeMs: pbBestTimeMs,
        isMe: false,
        isGhost: true,
      });
    }

    return lanes;
  }, [
    mode,
    players,
    myUid,
    myNickname,
    myAvatar,
    myVehicle,
    myProgressRatio,
    totalQ,
    finished,
    finalElapsedMs,
    pbBestTimeMs,
    pbWordSplitsMs,
    clockStarted,
    elapsedMs,
    isJa,
  ]);

  const liveMetrics = computeRaceMetrics(finalElapsedMs ?? elapsedMs, correctKeys, mistakes);
  const activeTrackMode: 'HURDLES_STRAIGHT' | 'SCHOOLYARD_OVAL' =
    mode === 'MULTIPLAYER' ? 'SCHOOLYARD_OVAL' : (settings.soloTrackMode ?? 'HURDLES_STRAIGHT');

  const runners3D: Typing3DRunnerInput[] = useMemo(() => {
    if (mode === 'MULTIPLAYER' && players && Object.keys(players).length > 0) {
      return Object.values(players)
        .sort((a, b) => a.joinedAt - b.joinedAt)
        .slice(0, 4)
        .map((p, idx) => {
          const isMe = p.id === myUid;
          return {
            id: p.id,
            nickname: p.nickname,
            appearance: isMe ? myAppearance : (p.appearance || CPU_OPPONENTS[idx % CPU_OPPONENTS.length].appearance),
            completedWords: isMe ? (finished ? totalQ : wordIndex) : p.completedWords,
            currentCharRatio: isMe ? (finished ? 0 : displayParts.progressRatio) : p.currentCharRatio,
            finished: isMe ? finished : p.finished,
            finishTimeMs: isMe ? finalElapsedMs : p.finishTimeMs,
            isMe,
            laneIndex: idx,
          };
        });
    }

    const meRunner: Typing3DRunnerInput = {
      id: 'me',
      nickname: myNickname || (isJa ? 'あなた' : 'You'),
      appearance: myAppearance,
      completedWords: finished ? totalQ : wordIndex,
      currentCharRatio: finished ? 0 : displayParts.progressRatio,
      finished,
      finishTimeMs: finalElapsedMs,
      isMe: true,
      laneIndex: activeTrackMode === 'HURDLES_STRAIGHT' ? 1 : 0,
    };

    if (activeTrackMode === 'SCHOOLYARD_OVAL') {
      const baseMs = pbBestTimeMs && pbBestTimeMs > 4000
        ? pbBestTimeMs
        : difficulty === 'EASY'
          ? totalQ * 2600
          : difficulty === 'NORMAL'
            ? totalQ * 3500
            : totalQ * 4800;
      const cpuRunners: Typing3DRunnerInput[] = CPU_OPPONENTS.map((cpu, idx) => {
        const cpuFinishMs = Math.round(baseMs / cpu.speedFactor);
        const cpuTotalProg = clockStarted ? Math.min(1, elapsedMs / cpuFinishMs) : 0;
        const scaled = cpuTotalProg * totalQ;
        const comp = Math.floor(scaled);
        return {
          id: cpu.id,
          nickname: cpu.nickname,
          appearance: cpu.appearance,
          completedWords: comp,
          currentCharRatio: comp >= totalQ ? 0 : scaled - comp,
          finished: cpuTotalProg >= 1,
          finishTimeMs: cpuTotalProg >= 1 ? cpuFinishMs : null,
          isMe: false,
          isCpu: true,
          laneIndex: idx + 1,
        };
      });
      return [meRunner, ...cpuRunners];
    }

    const out: Typing3DRunnerInput[] = [meRunner];
    if (pbBestTimeMs && pbBestTimeMs > 0) {
      const ghostProg = clockStarted
        ? computeGhostProgress(elapsedMs, pbBestTimeMs, totalQ, pbWordSplitsMs)
        : 0;
      const scaled = ghostProg * totalQ;
      const comp = Math.floor(scaled);
      out.push({
        id: 'ghost_pb',
        nickname: isJa ? 'ベスト記録' : 'PB Ghost',
        appearance: myAppearance,
        completedWords: comp,
        currentCharRatio: comp >= totalQ ? 0 : scaled - comp,
        finished: ghostProg >= 1,
        finishTimeMs: pbBestTimeMs,
        isMe: false,
        isGhost: true,
        laneIndex: 0,
      });
    }
    return out;
  }, [
    mode,
    players,
    myUid,
    myAppearance,
    myNickname,
    isJa,
    finished,
    totalQ,
    wordIndex,
    displayParts.progressRatio,
    finalElapsedMs,
    activeTrackMode,
    pbBestTimeMs,
    pbWordSplitsMs,
    difficulty,
    clockStarted,
    elapsedMs,
  ]);

  const diffLabel =
    difficulty === 'EASY'
      ? isJa ? 'やさしい' : 'Easy'
      : difficulty === 'NORMAL'
        ? isJa ? 'ふつう' : 'Normal'
        : isJa ? 'むずかしい' : 'Hard';

  const hasImage = Boolean(currentPrompt?.imageUrl);
  const isCompactTrack = raceLanes.length >= 3;

  return (
    <div className="h-[100dvh] w-full bg-gradient-to-br from-sky-50 via-indigo-50/40 to-amber-50/40 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900 text-slate-900 dark:text-white flex flex-col overflow-hidden select-none relative">
      {/* Synchronized 3-2-1-GO Overlay (non-blurring so word #1 stays crisp & readable) */}
      {countdownLabel && (
        <div
          className={`absolute inset-0 z-40 flex items-center justify-center pointer-events-none transition-colors duration-150 ${
            countdownLabel === 'GO!' ? 'bg-transparent' : 'bg-slate-950/15'
          }`}
        >
          <div className="text-center animate-in zoom-in-75 duration-150">
            <div
              className={`font-black tracking-tight drop-shadow-[0_4px_16px_rgba(15,23,42,0.65)] ${
                countdownLabel === 'GO!'
                  ? 'text-7xl sm:text-9xl text-emerald-400'
                  : 'text-8xl sm:text-[10rem] text-amber-300'
              }`}
            >
              {countdownLabel}
            </div>
            <p className="mt-2 text-sm sm:text-lg font-black text-white drop-shadow-[0_2px_8px_rgba(15,23,42,0.85)]">
              {countdownLabel === 'GO!'
                ? isJa ? 'スタート！' : 'TYPE!'
                : isJa ? 'ホームポジションに指をおこう！' : 'Hands on F & J!'}
            </p>
          </div>
        </div>
      )}

      {/* Slim Top Telemetry Bar */}
      <header className="px-3 sm:px-5 py-2 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 flex-nowrap">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={onExit}
            className="h-9 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-black text-xs flex items-center gap-1 cursor-pointer shrink-0"
            aria-label="Exit Race"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">{isJa ? 'やめる' : 'Exit'}</span>
          </button>
          <span className="px-2.5 py-1 rounded-full bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 font-black text-[11px] whitespace-nowrap shrink-0">
            {diffLabel} · {Math.min(wordIndex + 1, totalQ)}/{totalQ}
          </span>
        </div>

        {/* Center Live Stopwatch & Accuracy */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {mode === 'SOLO' && raceStarted && !clockStarted && !finished && (
            <span className="hidden md:inline-flex items-center px-2.5 py-1 rounded-xl bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-200 border border-amber-300/80 dark:border-amber-700 font-black text-[11px] whitespace-nowrap">
              {isJa ? 'キー入力で開始' : 'Type to start'}
            </span>
          )}
          <div className="px-3 py-1 rounded-xl bg-slate-900 dark:bg-slate-800 text-amber-300 font-mono font-black text-base sm:text-xl tracking-wider shadow-inner min-w-[92px] text-center">
            {formatRaceTime(finalElapsedMs ?? elapsedMs)}
            <span className="text-[11px] ml-0.5 text-amber-200/80">s</span>
          </div>
          <div className="hidden sm:flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-black text-xs whitespace-nowrap">
            <span>{liveMetrics.accuracy}%</span>
          </div>
        </div>

        {/* Right Quick Controls */}
        <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
          {!currentPrompt?.isRomaji && (
            <button
              type="button"
              onClick={playCurrentPromptAudio}
              className="h-9 w-9 rounded-xl bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 flex items-center justify-center cursor-pointer hover:brightness-95"
              title={isJa ? '発音をきく' : 'Play audio'}
            >
              <Volume2 className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowNextKeyHint((v) => !v)}
            className={`h-9 px-2 rounded-xl text-xs font-black flex items-center gap-1 cursor-pointer border transition ${
              showNextKeyHint
                ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700'
            }`}
            title={isJa ? '次のキーを光らせる' : 'Highlight next key'}
          >
            <Zap className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowFingerColors((v) => !v)}
            className={`h-9 px-2 rounded-xl text-xs font-black flex items-center gap-1 cursor-pointer border transition ${
              showFingerColors
                ? 'bg-purple-100 dark:bg-purple-950/70 text-purple-800 dark:text-purple-300 border-purple-300 dark:border-purple-700'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700'
            }`}
            title={isJa ? '指の色分け' : 'Finger colors'}
          >
            <Palette className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setUse3D((v) => !v)}
            className={`h-9 px-2 rounded-xl text-xs font-black flex items-center gap-1 cursor-pointer border transition ${
              use3D
                ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700'
            }`}
            title={isJa ? '3D / 2D 切り替え' : 'Toggle 3D / 2D track'}
          >
            <Box className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{use3D ? '3D' : '2D'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowKeyboard((v) => !v)}
            className={`h-9 px-2.5 rounded-xl text-xs font-black flex items-center gap-1 cursor-pointer border transition ${
              showKeyboard
                ? 'bg-indigo-600 text-white border-indigo-700'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            }`}
            title={isJa ? '画面キーボード表示' : 'Toggle touch keyboard'}
          >
            <Keyboard className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content Area: Track + Prompt + Keyboard fitted to 100dvh */}
      <main className="flex-1 min-h-0 flex flex-col justify-between gap-2 p-2.5 sm:p-3.5 max-w-6xl w-full mx-auto overflow-hidden">
        {/* 3D Track Stage (with seamless 2D lane fallback) */}
        {(() => {
          const fallback2DTrack = (
            <section className="rounded-2xl bg-slate-800 dark:bg-slate-900 border-2 border-slate-700 px-3 py-2 shadow-lg shrink-0 space-y-1.5">
              {raceLanes.map((lane) => (
                <div key={lane.id} className="flex items-center gap-2">
                  <div className="w-24 sm:w-32 flex items-center gap-1.5 min-w-0 shrink-0">
                    <span className="text-sm sm:text-base leading-none shrink-0">{lane.avatar}</span>
                    <span
                      className={`text-[11px] sm:text-xs font-black truncate ${
                        lane.isMe
                          ? 'text-amber-300'
                          : lane.isGhost
                            ? 'text-slate-400'
                            : 'text-white'
                      }`}
                    >
                      {lane.name}
                    </span>
                  </div>

                  <div
                    className={`relative flex-1 rounded-full overflow-hidden border border-dashed border-slate-600 ${
                      isCompactTrack ? 'h-5' : 'h-7'
                    } ${lane.isGhost ? 'bg-slate-700/40' : 'bg-slate-700/80'}`}
                  >
                    <div
                      className={`h-full transition-all duration-150 ${
                        lane.isGhost
                          ? 'bg-slate-400/40'
                          : `bg-gradient-to-r ${lane.vehicle.color} opacity-85`
                      }`}
                      style={{ width: `${Math.max(4, lane.pct)}%` }}
                    />
                    <div
                      className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 transition-all duration-150 text-base sm:text-xl leading-none drop-shadow pointer-events-none"
                      style={{
                        left: `clamp(14px, ${lane.pct}%, calc(100% - 14px))`,
                        transform: 'translate(-50%, -50%) scaleX(-1)',
                      }}
                    >
                      {lane.vehicle.emoji}
                    </div>
                  </div>

                  <div className="w-14 text-right shrink-0 flex items-center justify-end gap-1">
                    {lane.finished ? (
                      <span className="text-[10px] sm:text-[11px] font-mono font-black text-emerald-300 flex items-center gap-0.5">
                        <Flag className="w-3 h-3" />
                        {formatRaceTime(lane.finishTimeMs)}
                      </span>
                    ) : (
                      <span className="text-[10px] sm:text-[11px] font-mono font-bold text-slate-300">
                        {Math.round(lane.pct)}%
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </section>
          );

          if (!use3D) return fallback2DTrack;

          return (
            <div className="shrink-0">
              <Classroom3DErrorBoundary fallback={fallback2DTrack}>
                <TypingRace3DStage
                  trackMode={activeTrackMode}
                  totalWords={totalQ}
                  myId={mode === 'MULTIPLAYER' ? (myUid || 'me') : 'me'}
                  runners={runners3D}
                  lastKeystrokeAtPerf={lastKeystrokeAtPerf}
                  recentKps={recentKps}
                  mistakeCounter={mistakes}
                  raceStarted={raceStarted}
                  schoolShortName={schoolShortName}
                  className={
                    showKeyboard
                      ? 'h-[150px] sm:h-[180px] md:h-[205px]'
                      : 'h-[230px] sm:h-[290px]'
                  }
                />
              </Classroom3DErrorBoundary>
            </div>
          );
        })()}

        {/* Central Prompt Card (Landscape 2-Column) */}
        <section
          key={`${wordIndex}-${shakeCount}`}
          className={`flex-1 min-h-0 rounded-3xl bg-white dark:bg-slate-900 border-4 shadow-xl px-4 sm:px-7 py-3 flex items-center justify-center overflow-hidden transition-all duration-100 ${
            shakeCount > 0 && lastKeyMatched === false
              ? 'border-rose-400 dark:border-rose-500 ring-4 ring-rose-400/50 scale-[0.995]'
              : 'border-indigo-200 dark:border-slate-700'
          }`}
        >
          {finished ? (
            <div className="text-center space-y-2">
              <div className="text-5xl sm:text-6xl">🏁</div>
              <h2 className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400">
                {isJa ? 'ゴール！' : 'FINISH!'}
              </h2>
              <p className="text-sm sm:text-base font-bold text-slate-500 dark:text-slate-400">
                {mode === 'MULTIPLAYER'
                  ? isJa
                    ? '友だちのゴールを待っています...'
                    : 'Waiting for friends to finish...'
                  : `${formatRaceTime(finalElapsedMs)}s · ${liveMetrics.accuracy}%`}
              </p>
            </div>
          ) : currentPrompt ? (
            <div className="w-full h-full grid grid-cols-1 md:grid-cols-[auto_1fr] items-center justify-center gap-3 sm:gap-6">
              {/* Left Visual / Meaning Anchor */}
              <div className="flex md:flex-col items-center justify-center gap-2 sm:gap-2.5 shrink-0">
                {hasImage && currentPrompt.imageUrl ? (
                  <button
                    type="button"
                    onClick={playCurrentPromptAudio}
                    className={`rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 p-2 flex items-center justify-center cursor-pointer hover:border-sky-400 transition ${
                      showKeyboard ? 'w-20 h-20 sm:w-28 sm:h-28 md:w-32 md:h-32' : 'w-28 h-28 sm:w-40 sm:h-40 md:w-48 md:h-48'
                    }`}
                  >
                    <img
                      src={currentPrompt.imageUrl}
                      alt={currentPrompt.displayText}
                      className="w-full h-full object-contain"
                      draggable={false}
                    />
                  </button>
                ) : (
                  <div
                    className={`rounded-2xl bg-gradient-to-br from-indigo-50 to-sky-50 dark:from-slate-800 dark:to-slate-800 border-2 border-indigo-200/70 dark:border-slate-700 flex items-center justify-center ${
                      showKeyboard ? 'w-16 h-16 sm:w-24 sm:h-24 text-4xl sm:text-5xl' : 'w-24 h-24 sm:w-36 sm:h-36 text-5xl sm:text-7xl'
                    }`}
                  >
                    {currentPrompt.emoji || '⌨️'}
                  </div>
                )}

                {currentPrompt.japanese && (
                  <span className="px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-black text-xs sm:text-sm max-w-[200px] truncate">
                    {currentPrompt.japanese}
                  </span>
                )}
              </div>

              {/* Right Target Typing Display */}
              <div className="flex flex-col items-center md:items-start justify-center min-w-0 gap-2 sm:gap-3 text-center md:text-left">
                {/* Main word prompt (for Romaji show big hiragana; for Math show big equation) */}
                {currentPrompt.isRomaji && currentPrompt.hiragana && (
                  <div className="text-2xl sm:text-4xl lg:text-5xl font-black tracking-wide text-slate-900 dark:text-white leading-tight break-all">
                    {currentPrompt.hiragana}
                  </div>
                )}
                {currentPrompt.isMath && (
                  <div className="text-2xl sm:text-4xl lg:text-5xl font-black tracking-wide text-slate-900 dark:text-white leading-tight">
                    {currentPrompt.displayText}
                  </div>
                )}

                {/* Giant Character-by-Character Monospace Target */}
                <div
                  className={`font-mono font-black tracking-wider leading-tight break-all ${
                    displayParts.typed.length + displayParts.remainingAfterNext.length + 1 > 14
                      ? 'text-2xl sm:text-3xl lg:text-4xl'
                      : 'text-3xl sm:text-5xl lg:text-6xl'
                  }`}
                >
                  <span className="text-emerald-500 dark:text-emerald-400">
                    {displayParts.typed.replace(/ /g, '␣')}
                  </span>
                  {displayParts.nextKey && (
                    <span className="inline-block px-1 mx-0.5 rounded-xl bg-amber-300 dark:bg-amber-400 text-slate-950 border-b-4 border-amber-600 shadow-sm">
                      {currentPrompt.isMath ? '?' : displayParts.nextKey === ' ' ? '␣' : displayParts.nextKey}
                    </span>
                  )}
                  <span className="text-slate-300 dark:text-slate-600">
                    {currentPrompt.isMath
                      ? displayParts.remainingAfterNext.replace(/./g, '?')
                      : displayParts.remainingAfterNext.replace(/ /g, '␣')}
                  </span>
                </div>

                {/* Word Progress Dots */}
                <div className="flex items-center gap-1.5 flex-wrap justify-center md:justify-start">
                  {prompts.map((p, idx) => (
                    <span
                      key={`${p.id}-${idx}`}
                      className={`h-2 rounded-full transition-all ${
                        idx < wordIndex
                          ? 'w-5 bg-emerald-500'
                          : idx === wordIndex
                            ? 'w-7 bg-amber-400'
                            : 'w-2.5 bg-slate-200 dark:bg-slate-700'
                      }`}
                    />
                  ))}
                  <span className="ml-2 text-xs font-black text-slate-400 dark:text-slate-500">
                    {liveMetrics.wpm} WPM
                  </span>
                </div>
              </div>
            </div>
          ) : null}
        </section>

        {/* Built-in Touch QWERTY Keyboard */}
        {showKeyboard && !finished && (
          <section className="shrink-0">
            <TypingKeyboard
              activeKey={displayParts.nextKey}
              showNextKeyHint={showNextKeyHint && !currentPrompt?.isMath}
              showFingerColors={showFingerColors}
              showHyphenKey={needsHyphen}
              showApostropheKey={needsApostrophe}
              showNumberRow={needsNumberRow}
              showSpaceKey={needsSpace}
              lastPressedKey={lastPressedKey}
              lastKeyMatched={lastKeyMatched}
              onKeyTap={handleKeyInput}
              compact
            />
          </section>
        )}
      </main>
    </div>
  );
};
