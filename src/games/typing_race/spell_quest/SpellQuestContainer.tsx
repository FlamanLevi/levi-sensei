import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  Keyboard,
  Star,
  Trophy,
  Volume2,
} from 'lucide-react';
import type { GradeLevel, VocabularyItem } from '@data/types';
import { useLanguage } from '@/context/LanguageContext';
import { useAudio } from '@/context/AudioContext';
import { soundEffects } from '@/services/soundEffects';
import { getServerTime } from '@/services/rtdbSafe';
import { Classroom3DErrorBoundary } from '@/components/common/Classroom3DErrorBoundary';
import type { StudentProfile } from '@/types/roster';
import { TypingKeyboard } from '../TypingKeyboard';
import {
  createPromptTypingState,
  getTypingDisplayParts,
  processKeyInput,
  type PromptTypingState,
} from '../typingEngine';
import {
  saveSpellQuestStageResult,
  type SaveSpellQuestResultResponse,
} from '../typingStorage';
import type {
  SpellWordMastery,
  TypingPrompt,
  TypingRunnerAppearance,
  TypingSettings,
  TypingStudentStats,
  WordMasteryLevel,
} from '../types';
import {
  SPELL_STAGE_WORD_COUNT,
  buildHintMask,
  buildSpellQuestStage,
  formatStageLabel,
  toMasteryKey,
  updateWordMastery,
} from './spellQuestEngine';
import { SpellQuest3DStrip } from './SpellQuest3DStrip';

export interface SpellQuestContainerProps {
  vocabItems: VocabularyItem[];
  activeGrade?: GradeLevel;
  resolveImage: (w: VocabularyItem) => string | null;
  appearance: TypingRunnerAppearance;
  settings: TypingSettings;
  stats: TypingStudentStats;
  profile: StudentProfile | null;
  onStatsUpdated: (stats: TypingStudentStats) => void;
  onBackToHub: () => void;
}

interface StageWordRecap {
  prompt: TypingPrompt;
  prevLevel: WordMasteryLevel;
  nextLevel: WordMasteryLevel;
  leveledUp: boolean;
  newlyMasteredNoHint: boolean;
  mistakes: number;
  usedPeek: boolean;
}

const TIER_META: Record<WordMasteryLevel, { stars: number; labelEn: string; labelJa: string; cls: string }> = {
  0: {
    stars: 1,
    labelEn: 'Copy',
    labelJa: 'コピー',
    cls: 'bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-200 border-sky-300 dark:border-sky-700',
  },
  1: {
    stars: 2,
    labelEn: 'Blanks',
    labelJa: '穴うめ',
    cls: 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200 border-indigo-300 dark:border-indigo-700',
  },
  2: {
    stars: 3,
    labelEn: '1st Letter',
    labelJa: '頭文字',
    cls: 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700',
  },
  3: {
    stars: 4,
    labelEn: 'No Hint!',
    labelJa: 'ヒントなし',
    cls: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border-emerald-400 dark:border-emerald-600',
  },
};

export const SpellQuestContainer: React.FC<SpellQuestContainerProps> = ({
  vocabItems,
  activeGrade,
  resolveImage,
  appearance,
  settings,
  stats,
  profile,
  onStatsUpdated,
  onBackToHub,
}) => {
  const { language } = useLanguage();
  const isJa = language === 'ja';
  const { playWordAudio, isMuted } = useAudio();

  const [stageNum, setStageNum] = useState<number>(stats.spellStage ?? 1);
  const [masteryMap, setMasteryMap] = useState<Record<string, SpellWordMastery>>(
    () => ({ ...(stats.spellWordMastery || {}) })
  );
  const [queue, setQueue] = useState<TypingPrompt[]>(() =>
    buildSpellQuestStage({
      vocabItems,
      grade: activeGrade,
      resolveImage,
      masteryMap: stats.spellWordMastery || {},
      count: SPELL_STAGE_WORD_COUNT,
    })
  );
  const [idx, setIdx] = useState(0);
  const [typingState, setTypingState] = useState<PromptTypingState>(() =>
    createPromptTypingState(
      queue[0] || { id: 'fallback', displayText: 'cat', canonicalTarget: 'cat' }
    )
  );
  const [wordMistakes, setWordMistakes] = useState(0);
  const [usedPeek, setUsedPeek] = useState(false);
  const [isPeeking, setIsPeeking] = useState(false);
  const [retriesUsed, setRetriesUsed] = useState(0);

  const [totalCorrect, setTotalCorrect] = useState(0);
  const [totalMistakes, setTotalMistakes] = useState(0);
  const [noHintSolves, setNoHintSolves] = useState(0);
  const [celebrateCounter, setCelebrateCounter] = useState(0);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [stageUpdates, setStageUpdates] = useState<Record<string, SpellWordMastery>>({});
  const [recap, setRecap] = useState<StageWordRecap[]>([]);
  const [stageCleared, setStageCleared] = useState(false);
  const [savedMeta, setSavedMeta] = useState<SaveSpellQuestResultResponse | null>(null);

  const [use3D, setUse3D] = useState(true);
  const [showKeyboard, setShowKeyboard] = useState(settings.showTouchKeyboard);
  const [lastPressedKey, setLastPressedKey] = useState<string | null>(null);
  const [lastKeyMatched, setLastKeyMatched] = useState<boolean | null>(null);

  const peekTimerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const saveSentRef = useRef(false);

  const currentPrompt = queue[idx] || null;
  const currentKey = currentPrompt ? toMasteryKey(currentPrompt.canonicalTarget) : '';
  const currentMastery = currentKey ? masteryMap[currentKey] : undefined;
  const currentLevel: WordMasteryLevel = currentMastery?.level ?? 0;

  const displayParts = useMemo(() => getTypingDisplayParts(typingState), [typingState]);
  const hintMask = useMemo(
    () =>
      currentPrompt
        ? buildHintMask(currentPrompt.canonicalTarget, currentLevel, isPeeking)
        : [],
    [currentPrompt, currentLevel, isPeeking]
  );

  const needsSpace = useMemo(() => queue.some((p) => p.canonicalTarget.includes(' ')), [queue]);
  const needsHyphen = useMemo(() => queue.some((p) => p.canonicalTarget.includes('-')), [queue]);
  const needsApostrophe = useMemo(() => queue.some((p) => p.canonicalTarget.includes("'")), [queue]);

  const showBanner = useCallback((msg: string) => {
    setFeedbackBanner(msg);
    if (bannerTimerRef.current !== null) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => setFeedbackBanner(null), 1300);
  }, []);

  useEffect(() => {
    return () => {
      if (peekTimerRef.current !== null) window.clearTimeout(peekTimerRef.current);
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
      if (bannerTimerRef.current !== null) window.clearTimeout(bannerTimerRef.current);
    };
  }, []);

  const playCurrentAudio = useCallback(() => {
    if (!currentPrompt || isMuted) return;
    playWordAudio(currentPrompt.audioUrl || undefined, currentPrompt.canonicalTarget).catch(() => {});
  }, [currentPrompt, isMuted, playWordAudio]);

  // Auto-play audio when moving to a new word
  useEffect(() => {
    if (stageCleared || !currentPrompt || !settings.autoPlayAudio || isMuted) return;
    const t = window.setTimeout(() => {
      playCurrentAudio();
    }, 80);
    return () => window.clearTimeout(t);
  }, [idx, stageCleared, currentPrompt, settings.autoPlayAudio, isMuted, playCurrentAudio]);

  const handlePeek = useCallback(() => {
    if (isPeeking || currentLevel === 0) return;
    setUsedPeek(true);
    setIsPeeking(true);
    if (peekTimerRef.current !== null) window.clearTimeout(peekTimerRef.current);
    peekTimerRef.current = window.setTimeout(() => {
      setIsPeeking(false);
    }, 1600);
  }, [isPeeking, currentLevel]);

  const handleStartNextStage = useCallback(() => {
    const nextStageNum = savedMeta ? savedMeta.newStage : stageNum + 1;
    const latestMap = savedMeta?.updatedStats.spellWordMastery || masteryMap;
    const freshQueue = buildSpellQuestStage({
      vocabItems,
      grade: activeGrade,
      resolveImage,
      masteryMap: latestMap,
      count: SPELL_STAGE_WORD_COUNT,
    });
    setStageNum(nextStageNum);
    setMasteryMap(latestMap);
    setQueue(freshQueue);
    setIdx(0);
    setTypingState(createPromptTypingState(freshQueue[0]));
    setWordMistakes(0);
    setUsedPeek(false);
    setIsPeeking(false);
    setRetriesUsed(0);
    setTotalCorrect(0);
    setTotalMistakes(0);
    setNoHintSolves(0);
    setStageUpdates({});
    setRecap([]);
    setStageCleared(false);
    setSavedMeta(null);
    saveSentRef.current = false;
  }, [savedMeta, stageNum, masteryMap, vocabItems, activeGrade, resolveImage]);

  const triggerKeyFeedback = useCallback((key: string, matched: boolean) => {
    setLastPressedKey(key);
    setLastKeyMatched(matched);
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => {
      setLastPressedKey(null);
      setLastKeyMatched(null);
    }, 120);
  }, []);

  const handleKeyInput = useCallback(
    (rawKey: string) => {
      if (stageCleared || !currentPrompt) return;
      if (!rawKey || rawKey.length !== 1) return;
      const lower = rawKey.toLowerCase();
      if (!/^[a-z0-9 '-]$/.test(lower)) return;

      const res = processKeyInput(typingState, lower);
      triggerKeyFeedback(lower, res.matched);

      if (!res.matched) {
        setWordMistakes((m) => m + 1);
        setTotalMistakes((m) => m + 1);
        if (!isMuted) soundEffects.playTick();
        return;
      }

      const nextCorrect = totalCorrect + 1;
      setTotalCorrect(nextCorrect);

      if (res.wordCompleted) {
        const key = toMasteryKey(currentPrompt.canonicalTarget);
        const prevRec = masteryMap[key];
        const prevLevel: WordMasteryLevel = prevRec?.level ?? 0;
        const outcome = updateWordMastery(prevRec, {
          mistakes: wordMistakes,
          usedPeek,
          nowMs: getServerTime(),
        });

        const nextMap = { ...masteryMap, [key]: outcome.next };
        const nextUpdates = { ...stageUpdates, [key]: outcome.next };
        setMasteryMap(nextMap);
        setStageUpdates(nextUpdates);

        const wasNoHintClear = prevLevel === 3 && wordMistakes === 0 && !usedPeek;
        const nextNoHintCount = noHintSolves + (wasNoHintClear ? 1 : 0);
        if (wasNoHintClear) setNoHintSolves(nextNoHintCount);

        setRecap((prev) => [
          ...prev,
          {
            prompt: currentPrompt,
            prevLevel,
            nextLevel: outcome.next.level,
            leveledUp: outcome.leveledUp,
            newlyMasteredNoHint: outcome.newlyMasteredNoHint,
            mistakes: wordMistakes,
            usedPeek,
          },
        ]);

        // Spaced repetition retry: push struggling word once onto end of queue (max 2 retries per stage)
        let nextQueue = queue;
        const shouldRetry =
          (wordMistakes >= 2 || usedPeek) &&
          retriesUsed < 2 &&
          !queue.slice(idx + 1).some((p) => p.canonicalTarget === currentPrompt.canonicalTarget);
        if (shouldRetry) {
          nextQueue = [...queue, currentPrompt];
          setQueue(nextQueue);
          setRetriesUsed((r) => r + 1);
          showBanner(isJa ? '🔁 あとでもう一度チャレンジ！' : "🔁 We'll practice this one again!");
        } else if (outcome.newlyMasteredNoHint) {
          setCelebrateCounter((c) => c + 1);
          showBanner(isJa ? '🏆 ヒントなしで覚えた！' : '🏆 MASTERED WITHOUT HINTS!');
        } else if (outcome.leveledUp) {
          setCelebrateCounter((c) => c + 1);
          showBanner(isJa ? '✨ レベルアップ！' : '✨ LEVEL UP!');
        }

        if (!isMuted) soundEffects.playCorrect();
        setIsPeeking(false);
        setUsedPeek(false);
        setWordMistakes(0);

        const nextIdx = idx + 1;
        if (nextIdx >= nextQueue.length) {
          setStageCleared(true);
          setCelebrateCounter((c) => c + 1);
          if (!isMuted) soundEffects.playCheckeredFlag();
          confetti({ particleCount: 70, spread: 65, origin: { y: 0.6 } });

          if (!saveSentRef.current) {
            saveSentRef.current = true;
            const totalAttempts = Math.max(0, nextCorrect + totalMistakes);
            const accuracy = totalAttempts === 0 ? 100 : Math.round((nextCorrect / totalAttempts) * 100);
            saveSpellQuestStageResult(
              {
                masteryUpdates: nextUpdates,
                stageCleared: true,
                wordsCompleted: nextQueue.length,
                noHintSolves: nextNoHintCount,
                accuracy,
              },
              profile
            ).then((saved) => {
              setSavedMeta(saved);
              onStatsUpdated(saved.updatedStats);
            });
          }
        } else {
          setIdx(nextIdx);
          setTypingState(createPromptTypingState(nextQueue[nextIdx]));
        }
      } else {
        setTypingState(res.nextState);
        if (!isMuted) soundEffects.playWheelClick(840);
      }
    },
    [
      stageCleared,
      currentPrompt,
      typingState,
      triggerKeyFeedback,
      isMuted,
      totalCorrect,
      totalMistakes,
      masteryMap,
      wordMistakes,
      usedPeek,
      stageUpdates,
      noHintSolves,
      queue,
      retriesUsed,
      idx,
      showBanner,
      isJa,
      profile,
      onStatsUpdated,
    ]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stageCleared) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === ' ') e.preventDefault();
      if (e.key.length === 1) handleKeyInput(e.key);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stageCleared, handleKeyInput]);

  const masteredTotal = useMemo(
    () => Object.values(masteryMap).filter((r) => r.noHintClears > 0).length,
    [masteryMap]
  );

  const stageLabel = formatStageLabel(stageNum);
  const tier = TIER_META[currentLevel];

  const header = (
    <header className="px-3 sm:px-5 py-2 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 flex-nowrap">
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <button
          type="button"
          onClick={onBackToHub}
          className="h-9 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-black text-xs flex items-center gap-1 cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="hidden sm:inline">{isJa ? 'スタジオへ' : 'Studio'}</span>
        </button>
        <span className="px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 font-black text-xs whitespace-nowrap shrink-0">
          🎓 {stageLabel}
        </span>
        <span className="hidden md:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 font-black text-[11px] whitespace-nowrap shrink-0">
          <Trophy className="w-3.5 h-3.5" />
          {masteredTotal} {isJa ? '語マスター' : 'Mastered'}
        </span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
        {!stageCleared && (
          <button
            type="button"
            onClick={playCurrentAudio}
            className="h-9 w-9 rounded-xl bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 flex items-center justify-center cursor-pointer hover:brightness-95"
            title={isJa ? '発音をきく' : 'Play audio'}
          >
            <Volume2 className="w-4 h-4" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setUse3D((v) => !v)}
          className={`h-9 px-2.5 rounded-xl text-xs font-black border cursor-pointer ${
            use3D
              ? 'bg-emerald-100 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
              : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
          }`}
        >
          {use3D ? '3D' : '2D'}
        </button>
        <button
          type="button"
          onClick={() => setShowKeyboard((v) => !v)}
          className={`h-9 px-2.5 rounded-xl text-xs font-black border cursor-pointer ${
            showKeyboard
              ? 'bg-emerald-600 text-white border-emerald-700'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700'
          }`}
        >
          <Keyboard className="w-4 h-4" />
        </button>
      </div>
    </header>
  );

  // =========================================================================
  // STAGE CLEAR PODIUM (2-Column Landscape)
  // =========================================================================
  if (stageCleared) {
    const newMasteredThisStage = recap.filter((r) => r.newlyMasteredNoHint).length;
    const totalAttempts = Math.max(0, totalCorrect + totalMistakes);
    const accuracy = totalAttempts === 0 ? 100 : Math.round((totalCorrect / totalAttempts) * 100);

    return (
      <div className="h-[100dvh] w-full bg-gradient-to-br from-emerald-50 via-teal-50/50 to-amber-50/40 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900 text-slate-900 dark:text-white flex flex-col overflow-hidden">
        {header}
        <main className="flex-1 min-h-0 p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-2 gap-4 max-w-5xl w-full mx-auto items-stretch">
          <section className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-emerald-300 dark:border-emerald-700 p-5 shadow-xl flex flex-col justify-between gap-4">
            <div className="text-center space-y-2">
              <div className="text-6xl">🎉</div>
              <h2 className="text-2xl sm:text-3xl font-black text-emerald-700 dark:text-emerald-400">
                {isJa ? `${stageLabel} クリア！` : `${stageLabel} CLEAR!`}
              </h2>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800 p-3 text-center">
                <div className="text-[11px] font-black text-slate-500">{isJa ? '新マスター' : 'New ★4'}</div>
                <div className="font-mono font-black text-2xl text-emerald-600 dark:text-emerald-400">
                  +{newMasteredThisStage}
                </div>
              </div>
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800 p-3 text-center">
                <div className="text-[11px] font-black text-slate-500">{isJa ? 'せいかくさ' : 'Accuracy'}</div>
                <div className="font-mono font-black text-2xl text-sky-600 dark:text-sky-400">
                  {accuracy}%
                </div>
              </div>
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800 p-3 text-center">
                <div className="text-[11px] font-black text-slate-500">{isJa ? '合計暗記' : 'Mastered'}</div>
                <div className="font-mono font-black text-2xl text-amber-500">
                  {masteredTotal}
                </div>
              </div>
            </div>

            {savedMeta && (
              <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300/80 dark:border-amber-700 p-3 flex items-center justify-around font-black text-sm">
                <span className="text-indigo-700 dark:text-indigo-300">✨ +{savedMeta.xpEarned} XP</span>
                <span className="text-amber-700 dark:text-amber-300">💰 +{savedMeta.goldEarned} Gold</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleStartNextStage}
                className="h-12 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-black text-sm shadow-lg cursor-pointer flex items-center justify-center gap-1.5 hover:brightness-105"
              >
                <span>{isJa ? 'つぎのステージ' : 'Next Stage'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onBackToHub}
                className="h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-black text-sm cursor-pointer"
              >
                {isJa ? 'スタジオへ' : 'Back to Studio'}
              </button>
            </div>
          </section>

          <section className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 p-5 shadow-xl flex flex-col gap-3 min-h-0 overflow-hidden">
            <h3 className="font-black text-base flex items-center gap-2 shrink-0">
              <Star className="w-5 h-5 text-amber-500 fill-amber-400" />
              <span>{isJa ? 'ワード達成リスト（タップで発音）' : 'Word Mastery Recap'}</span>
            </h3>
            <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
              {recap.map((item, i) => (
                <button
                  key={`${item.prompt.id}-${i}`}
                  type="button"
                  onClick={() => {
                    if (!isMuted) {
                      playWordAudio(item.prompt.audioUrl || undefined, item.prompt.canonicalTarget).catch(() => {});
                    }
                  }}
                  className="w-full p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center gap-3 text-left cursor-pointer hover:border-emerald-400"
                >
                  <Volume2 className="w-4 h-4 text-sky-500 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="font-mono font-black text-sm truncate">
                      {item.prompt.canonicalTarget}
                    </div>
                    <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">
                      {item.prompt.japanese}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black border shrink-0 ${
                      item.newlyMasteredNoHint
                        ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-400'
                        : item.leveledUp
                          ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-300'
                          : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-600'
                    }`}
                  >
                    {item.newlyMasteredNoHint
                      ? '🏆 MASTERED!'
                      : `★${item.prevLevel + 1} → ★${item.nextLevel + 1}`}
                  </span>
                </button>
              ))}
            </div>
          </section>
        </main>
      </div>
    );
  }

  // =========================================================================
  // ACTIVE SPELL QUEST STAGE
  // =========================================================================
  const fallback2D = (
    <div className="rounded-2xl bg-emerald-50 dark:bg-slate-900 border-2 border-emerald-200 dark:border-slate-700 px-4 py-3 flex items-center gap-3">
      <span className="font-black text-xs text-emerald-800 dark:text-emerald-300 shrink-0">
        🎓 {stageLabel}
      </span>
      <div className="flex-1 h-3 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-300"
          style={{ width: `${Math.min(100, (idx / Math.max(1, queue.length)) * 100)}%` }}
        />
      </div>
      <span className="font-mono font-black text-xs shrink-0">
        {idx} / {queue.length}
      </span>
    </div>
  );

  const targetChars = Array.from(currentPrompt?.canonicalTarget || '');
  const typedLen = displayParts.typed.length;

  return (
    <div className="h-[100dvh] w-full bg-gradient-to-br from-emerald-50 via-teal-50/40 to-amber-50/40 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900 text-slate-900 dark:text-white flex flex-col overflow-hidden select-none">
      {header}

      <main className="flex-1 min-h-0 flex flex-col justify-between gap-2 p-2.5 sm:p-3 max-w-6xl w-full mx-auto overflow-hidden">
        {/* Compact 3D Path Strip */}
        <div className="shrink-0">
          {use3D ? (
            <Classroom3DErrorBoundary fallback={fallback2D}>
              <SpellQuest3DStrip
                appearance={appearance}
                progress01={idx / Math.max(1, queue.length)}
                completedSteps={idx}
                totalSteps={queue.length}
                celebrateCounter={celebrateCounter}
                stageLabel={stageLabel}
              />
            </Classroom3DErrorBoundary>
          ) : (
            fallback2D
          )}
        </div>

        {/* Center 2-Column Fading-Hint Prompt Card */}
        <section className="flex-1 min-h-0 rounded-3xl bg-white dark:bg-slate-900 border-4 border-emerald-200 dark:border-slate-700 shadow-xl px-4 sm:px-7 py-3 flex items-center justify-center relative overflow-hidden">
          {feedbackBanner && (
            <div className="absolute top-2.5 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-emerald-600 text-white font-black text-xs shadow-lg z-20 whitespace-nowrap">
              {feedbackBanner}
            </div>
          )}

          {currentPrompt && (
            <div className="w-full h-full grid grid-cols-1 md:grid-cols-[auto_1fr] items-center justify-center gap-3 sm:gap-6">
              {/* Left: Textbook Art / Audio / Meaning / Tier Badge */}
              <div className="flex md:flex-col items-center justify-center gap-2 shrink-0">
                {currentPrompt.imageUrl ? (
                  <button
                    type="button"
                    onClick={playCurrentAudio}
                    className={`rounded-2xl bg-slate-50 dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 p-2 flex items-center justify-center cursor-pointer hover:border-emerald-400 transition ${
                      showKeyboard ? 'w-20 h-20 sm:w-28 sm:h-28 md:w-32 md:h-32' : 'w-28 h-28 sm:w-40 sm:h-40 md:w-44 md:h-44'
                    }`}
                  >
                    <img
                      src={currentPrompt.imageUrl}
                      alt={currentPrompt.japanese || 'word'}
                      className="w-full h-full object-contain"
                      draggable={false}
                    />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={playCurrentAudio}
                    className={`rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-slate-800 dark:to-slate-800 border-2 border-emerald-200 dark:border-slate-700 flex items-center justify-center cursor-pointer ${
                      showKeyboard ? 'w-16 h-16 sm:w-24 sm:h-24 text-4xl sm:text-5xl' : 'w-24 h-24 sm:w-36 sm:h-36 text-5xl sm:text-7xl'
                    }`}
                  >
                    {currentPrompt.emoji || '🎓'}
                  </button>
                )}

                {currentPrompt.japanese && (
                  <span className="px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-black text-xs sm:text-sm max-w-[200px] truncate">
                    {currentPrompt.japanese}
                  </span>
                )}

                <span className={`px-2.5 py-0.5 rounded-full border font-black text-[11px] flex items-center gap-1 ${tier.cls}`}>
                  <span>{'★'.repeat(tier.stars)}{'☆'.repeat(4 - tier.stars)}</span>
                  <span>{isJa ? tier.labelJa : tier.labelEn}</span>
                </span>
              </div>

              {/* Right: Fading-Hint Monospace Slots + Peek Button */}
              <div className="flex flex-col items-center md:items-start justify-center min-w-0 gap-3 text-center md:text-left">
                <div className="flex flex-wrap items-center justify-center md:justify-start gap-1 sm:gap-1.5 font-mono font-black">
                  {targetChars.map((ch, i) => {
                    const isSpace = ch === ' ';
                    const isTyped = i < typedLen;
                    const isCurrent = i === typedLen;
                    const showHint = hintMask[i] ?? false;

                    if (isSpace) {
                      return (
                        <span
                          key={i}
                          className={`w-4 sm:w-6 h-10 sm:h-14 flex items-center justify-center rounded-lg text-lg ${
                            isCurrent
                              ? 'bg-amber-300 text-slate-950 border-b-4 border-amber-600'
                              : 'text-slate-300 dark:text-slate-600'
                          }`}
                        >
                          ␣
                        </span>
                      );
                    }

                    const displayChar = isTyped
                      ? ch
                      : showHint
                        ? ch
                        : '_';

                    return (
                      <span
                        key={i}
                        className={`min-w-[28px] sm:min-w-[38px] md:min-w-[44px] h-11 sm:h-14 md:h-16 px-1 rounded-xl border-b-4 flex items-center justify-center text-2xl sm:text-4xl transition ${
                          isTyped
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-600 dark:text-emerald-300'
                            : isCurrent
                              ? 'bg-amber-300 dark:bg-amber-400 border-amber-600 text-slate-950 scale-105 shadow'
                              : showHint
                                ? 'bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-300'
                                : 'bg-slate-100 dark:bg-slate-800/70 border-slate-300 dark:border-slate-700 text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {displayChar}
                      </span>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 flex-wrap justify-center md:justify-start">
                  {currentLevel >= 1 && (
                    <button
                      type="button"
                      onClick={handlePeek}
                      className="h-9 px-3 rounded-xl bg-amber-100 dark:bg-amber-950/60 hover:bg-amber-200 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 font-black text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{isJa ? 'ヒントを見る' : 'Peek (1.6s)'}</span>
                    </button>
                  )}
                  <span className="text-[11px] font-bold text-slate-400">
                    {isJa
                      ? currentLevel === 3
                        ? 'ノーミスでマスター！'
                        : 'ノーミスでヒントが減るよ！'
                      : currentLevel === 3
                        ? 'Clean solve earns Mastery!'
                        : 'Zero mistakes fades hints!'}
                  </span>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Built-in Touch Keyboard (auto-guides at Level 0 or Peek, fades at Levels 1..3!) */}
        {showKeyboard && (
          <section className="shrink-0">
            <TypingKeyboard
              activeKey={displayParts.nextKey}
              showNextKeyHint={settings.showNextKeyHint && (currentLevel === 0 || isPeeking)}
              showFingerColors={settings.showFingerColors}
              showHyphenKey={needsHyphen}
              showApostropheKey={needsApostrophe}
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
