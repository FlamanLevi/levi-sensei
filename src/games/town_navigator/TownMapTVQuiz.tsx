import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Headphones,
  LayoutGrid,
  Map as MapIcon,
  Mic,
  Monitor,
  Play,
  RotateCcw,
  Settings,
  Shuffle,
  Sparkles,
  StepForward,
  Trophy,
  Type,
  Volume2,
  X,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useAudio } from '@/context/AudioContext';
import { soundEffects } from '@/services/soundEffects';
import { SketchTownMap } from './SketchTownMap';
import { MiniBlockDiagram } from './TownMapSketchSettingsModal';
import { getBuildingSpriteUrl } from './buildingSprites';
import {
  speakDirectionStep,
  speakDirectionSuite,
  stopDirectionVoice,
} from './directionVoicePlayer';
import {
  SKETCH_BLOCK_PRESETS,
  buildSketchGridRoundPlan,
  generateSketchGridLayout,
  type SketchGridBuilding,
} from './multiplayer/sketchGridGenerator';
import type {
  SketchBlockSize,
  SketchMapTheme,
  TownCurriculumGrade,
  TownDifficulty,
} from './multiplayer/types';
import {
  pickSmartDistractors,
  samplePolylineByRatio,
  slicePathByStep,
} from './tvQuizHelpers';

interface TownMapTVQuizProps {
  initialGrade?: TownCurriculumGrade;
  onExit: () => void;
}

const BLOCK_ORDER: SketchBlockSize[] = ['2x2', '2x2_COMPACT', '3x2', '2x3'];
const TEAM_COLORS = [
  'bg-rose-600 hover:bg-rose-500 border-rose-500 text-white',
  'bg-blue-600 hover:bg-blue-500 border-blue-500 text-white',
  'bg-emerald-600 hover:bg-emerald-500 border-emerald-500 text-white',
  'bg-amber-500 hover:bg-amber-400 border-amber-400 text-slate-950',
];
const WALK_DURATION_MS = 1800;

function randomSeed(): number {
  return Math.floor(Math.random() * 900000) + 100000;
}

export const TownMapTVQuiz: React.FC<TownMapTVQuizProps> = ({
  initialGrade = 5,
  onExit,
}) => {
  const { language: lang } = useLanguage();
  const { isMuted } = useAudio();

  // Teacher preferences & layout configuration
  const [curriculumGrade, setCurriculumGrade] = useState<TownCurriculumGrade>(initialGrade);
  const [blockSize, setBlockSize] = useState<SketchBlockSize>('2x2');
  const [difficulty, setDifficulty] = useState<TownDifficulty>('MEDIUM');
  const [mapTheme, setMapTheme] = useState<SketchMapTheme>('TEXTBOOK_BOARD');
  const [showBuildingNames, setShowBuildingNames] = useState(true);
  const [showJapanese, setShowJapanese] = useState(true);
  const [hideDirectionsText, setHideDirectionsText] = useState(false);
  const [quizMode, setQuizMode] = useState<'LISTEN_GUESS' | 'CLASS_SPEAKS'>('LISTEN_GUESS');
  const [shuffleEachRound, setShuffleEachRound] = useState(true);
  const [autoFourChoices, setAutoFourChoices] = useState(false);
  const [autoPlayOnNewRound, setAutoPlayOnNewRound] = useState(true);
  const [playbackRate, setPlaybackRate] = useState<0.85 | 1.0>(1.0);
  const [teamCount, setTeamCount] = useState<0 | 2 | 3 | 4>(0);
  const [teamScores, setTeamScores] = useState<number[]>([0, 0, 0, 0]);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);

  // Round state (100% local, zero Firebase setup)
  const [roundIndex, setRoundIndex] = useState(0);
  const [mapSeed, setMapSeed] = useState<number>(() => randomSeed());
  const [roundSeed, setRoundSeed] = useState<number>(() => randomSeed());
  const [eliminatedIds, setEliminatedIds] = useState<Set<string>>(() => new Set());
  const [softMissMessage, setSoftMissMessage] = useState<string | null>(null);
  const [showChoices, setShowChoices] = useState(false);
  const [peekText, setPeekText] = useState(false);
  const [isRevealed, setIsRevealed] = useState(false);
  const [walkRatio, setWalkRatio] = useState(0);
  const [stepPreviewIndex, setStepPreviewIndex] = useState<number | null>(null);
  const [activeSpokenStep, setActiveSpokenStep] = useState<number | null>(null);
  const [choralStepCursor, setChoralStepCursor] = useState<number>(-1);
  const [displayStepIndex, setDisplayStepIndex] = useState<number>(0);
  const [showAllSteps, setShowAllSteps] = useState<boolean>(false);

  const usedTargetsRef = useRef<Set<string>>(new Set());
  const roundVoiceRef = useRef<string | undefined>(undefined);
  const walkRafRef = useRef<number | null>(null);
  const softMissTimerRef = useRef<number | null>(null);
  const lastAutoSpokenKeyRef = useRef<string>('');

  const cancelWalkAnimation = useCallback(() => {
    if (walkRafRef.current !== null) {
      window.cancelAnimationFrame(walkRafRef.current);
      walkRafRef.current = null;
    }
  }, []);

  const clearSoftMissTimer = useCallback(() => {
    if (softMissTimerRef.current !== null) {
      window.clearTimeout(softMissTimerRef.current);
      softMissTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopDirectionVoice();
      cancelWalkAnimation();
      clearSoftMissTimer();
    };
  }, [cancelWalkAnimation, clearSoftMissTimer]);

  // Layout & round generation
  const layout = useMemo(
    () => generateSketchGridLayout(mapSeed, blockSize, curriculumGrade),
    [mapSeed, blockSize, curriculumGrade]
  );

  const plan = useMemo(() => {
    return buildSketchGridRoundPlan(
      layout,
      roundIndex,
      difficulty,
      usedTargetsRef.current,
      roundSeed
    );
  }, [layout, roundIndex, difficulty, roundSeed]);

  const choices = useMemo(
    () => pickSmartDistractors(layout, plan, roundSeed),
    [layout, plan, roundSeed]
  );

  const startBuilding = useMemo(
    () => layout.buildings.find((b) => b.id === plan.startBuildingId) ?? null,
    [layout, plan.startBuildingId]
  );
  const targetBuilding = useMemo(
    () => layout.buildings.find((b) => b.id === plan.targetBuildingId) ?? null,
    [layout, plan.targetBuildingId]
  );

  const showSuccessFx = useCallback(() => {
    if (!isMuted) {
      soundEffects.playCorrect();
    }
    confetti({ particleCount: 70, spread: 72, origin: { y: 0.65 } });
  }, [isMuted]);

  const handlePlayAll = useCallback(
    (reuseVoice = true) => {
      if (plan.stepsEn.length === 0) return;
      speakDirectionSuite({
        startBuildingId: plan.startBuildingId,
        startNameEn: plan.startNameEn,
        stepsEn: plan.stepsEn,
        isMuted,
        voiceId: reuseVoice ? roundVoiceRef.current : undefined,
        playbackRate,
        onStepChange: (idx) => {
          setActiveSpokenStep(idx);
          if (idx !== null) setDisplayStepIndex(idx);
        },
      }).then((usedVoice) => {
        if (usedVoice) roundVoiceRef.current = usedVoice;
      });
    },
    [plan, isMuted, playbackRate]
  );

  const handlePlaySingleStep = useCallback(
    (stepIdx: number) => {
      setActiveSpokenStep(stepIdx);
      setChoralStepCursor(stepIdx);
      setDisplayStepIndex(stepIdx);
      if (isRevealed) {
        cancelWalkAnimation();
        setWalkRatio(1);
        setStepPreviewIndex(stepIdx);
      }
      if (stepIdx === -1) {
        speakDirectionStep({
          startBuildingId: plan.startBuildingId,
          startNameEn: plan.startNameEn,
          isMuted,
          voiceId: roundVoiceRef.current,
          playbackRate,
        }).then((v) => {
          if (v) roundVoiceRef.current = v;
        });
      } else {
        const phrase = plan.stepsEn[stepIdx];
        if (!phrase) return;
        speakDirectionStep({
          phraseEn: phrase,
          isMuted,
          voiceId: roundVoiceRef.current,
          playbackRate,
        }).then((v) => {
          if (v) roundVoiceRef.current = v;
        });
      }
    },
    [plan, isMuted, playbackRate, isRevealed, cancelWalkAnimation]
  );

  const handleChoralStepNext = useCallback(() => {
    const nextCursor =
      choralStepCursor >= plan.stepsEn.length - 1 ? -1 : choralStepCursor + 1;
    handlePlaySingleStep(nextCursor);
  }, [choralStepCursor, plan.stepsEn.length, handlePlaySingleStep]);

  const triggerRevealWithWalk = useCallback(
    (celebrateImmediately: boolean) => {
      cancelWalkAnimation();
      setIsRevealed(true);
      setStepPreviewIndex(null);
      setSoftMissMessage(null);
      clearSoftMissTimer();

      if (celebrateImmediately) {
        showSuccessFx();
      }

      const startTime = performance.now();
      const stepCount = Math.max(1, plan.stepsEn.length);
      const tick = (now: number) => {
        const ratio = Math.min(1, (now - startTime) / WALK_DURATION_MS);
        setWalkRatio(ratio);
        const legIdx = Math.min(stepCount - 1, Math.floor(ratio * stepCount));
        setActiveSpokenStep(legIdx);
        setDisplayStepIndex(legIdx);
        if (ratio < 1) {
          walkRafRef.current = window.requestAnimationFrame(tick);
        } else {
          walkRafRef.current = null;
          setActiveSpokenStep(null);
          setDisplayStepIndex(stepCount - 1);
          if (!celebrateImmediately) {
            showSuccessFx();
          }
        }
      };
      walkRafRef.current = window.requestAnimationFrame(tick);
    },
    [cancelWalkAnimation, clearSoftMissTimer, plan.stepsEn.length, showSuccessFx]
  );

  const handleBuildingClick = useCallback(
    (b: SketchGridBuilding) => {
      if (isRevealed) {
        // After reveal, allow tapping target or start to replay their name
        if (b.id === plan.startBuildingId || b.id === plan.targetBuildingId) {
          speakDirectionStep({
            startBuildingId: b.id,
            startNameEn: b.nameEn,
            isMuted,
            voiceId: roundVoiceRef.current,
            playbackRate,
          }).catch(() => {});
        }
        return;
      }

      if (quizMode === 'CLASS_SPEAKS') {
        if (b.id === plan.targetBuildingId) {
          triggerRevealWithWalk(false);
        }
        return;
      }

      if (b.id === plan.startBuildingId) {
        handlePlaySingleStep(-1);
        return;
      }
      if (eliminatedIds.has(b.id)) return;

      if (b.id === plan.targetBuildingId) {
        triggerRevealWithWalk(true);
      } else {
        setEliminatedIds((prev) => {
          const next = new Set(prev);
          next.add(b.id);
          return next;
        });
        if (!isMuted) {
          soundEffects.playTick();
        }
        setSoftMissMessage(
          lang === 'ja'
            ? `「${b.nameJa}」じゃないよ！もう一回考えてみよう`
            : `Not ${b.nameEn} — try another guess!`
        );
        clearSoftMissTimer();
        softMissTimerRef.current = window.setTimeout(() => {
          setSoftMissMessage(null);
          softMissTimerRef.current = null;
        }, 2300);
      }
    },
    [
      isRevealed,
      quizMode,
      plan.startBuildingId,
      plan.targetBuildingId,
      eliminatedIds,
      isMuted,
      playbackRate,
      lang,
      triggerRevealWithWalk,
      handlePlaySingleStep,
      clearSoftMissTimer,
    ]
  );

  const handleNextRound = useCallback(
    (forceShuffleMap?: boolean) => {
      stopDirectionVoice();
      cancelWalkAnimation();
      clearSoftMissTimer();

      const shouldShuffle = forceShuffleMap ?? shuffleEachRound;
      if (shouldShuffle) {
        usedTargetsRef.current.clear();
        setMapSeed(randomSeed());
      } else {
        usedTargetsRef.current.add(plan.targetBuildingId);
      }

      roundVoiceRef.current = undefined;
      setRoundSeed(randomSeed());
      setRoundIndex((i) => i + 1);
      setEliminatedIds(new Set());
      setSoftMissMessage(null);
      setShowChoices(autoFourChoices);
      setPeekText(false);
      setIsRevealed(false);
      setWalkRatio(0);
      setStepPreviewIndex(null);
      setActiveSpokenStep(null);
      setChoralStepCursor(-1);
      setDisplayStepIndex(0);
      setShowAllSteps(false);
    },
    [
      cancelWalkAnimation,
      clearSoftMissTimer,
      shuffleEachRound,
      autoFourChoices,
      plan.targetBuildingId,
    ]
  );

  const resetRoundVisuals = useCallback(() => {
    stopDirectionVoice();
    cancelWalkAnimation();
    clearSoftMissTimer();
    usedTargetsRef.current.clear();
    roundVoiceRef.current = undefined;
    setRoundSeed(randomSeed());
    setEliminatedIds(new Set());
    setSoftMissMessage(null);
    setShowChoices(autoFourChoices);
    setPeekText(false);
    setIsRevealed(false);
    setWalkRatio(0);
    setStepPreviewIndex(null);
    setActiveSpokenStep(null);
    setChoralStepCursor(-1);
    setDisplayStepIndex(0);
    setShowAllSteps(false);
  }, [cancelWalkAnimation, clearSoftMissTimer, autoFourChoices]);

  // Auto-play directions once per new round in Listen & Guess mode
  useEffect(() => {
    if (quizMode !== 'LISTEN_GUESS' || !autoPlayOnNewRound) return;
    const key = `${mapSeed}-${roundSeed}-${roundIndex}`;
    if (lastAutoSpokenKeyRef.current === key) return;
    lastAutoSpokenKeyRef.current = key;
    const id = window.setTimeout(() => {
      handlePlayAll(false);
    }, 280);
    return () => window.clearTimeout(id);
  }, [mapSeed, roundSeed, roundIndex, quizMode, autoPlayOnNewRound, handlePlayAll]);

  // Presenter / wireless clicker keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showSettingsDrawer) {
        if (e.key === 'Escape') setShowSettingsDrawer(false);
        return;
      }
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      const isBtnFocused = e.target instanceof HTMLButtonElement;

      if (e.code === 'Space' && !isBtnFocused) {
        e.preventDefault();
        if (quizMode === 'LISTEN_GUESS' || isRevealed) {
          handlePlayAll(true);
        }
        return;
      }
      const lower = e.key.toLowerCase();
      if (lower === 's') {
        e.preventDefault();
        handleChoralStepNext();
      } else if (lower === 'r' || (e.key === 'Enter' && !isBtnFocused)) {
        e.preventDefault();
        triggerRevealWithWalk(false);
      } else if (lower === 'n' || e.key === 'ArrowRight') {
        e.preventDefault();
        handleNextRound();
      } else if (lower === '4' && quizMode === 'LISTEN_GUESS' && !isRevealed && !showChoices) {
        e.preventDefault();
        setShowChoices(true);
      } else if (['1', '2', '3', '4'].includes(e.key) && showChoices && !isRevealed) {
        const idx = Number(e.key) - 1;
        const opt = choices[idx];
        if (opt) {
          e.preventDefault();
          handleBuildingClick(opt.building);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    showSettingsDrawer,
    quizMode,
    isRevealed,
    showChoices,
    choices,
    handlePlayAll,
    handleChoralStepNext,
    triggerRevealWithWalk,
    handleNextRound,
    handleBuildingClick,
  ]);

  // Compute displayed route path & golden walker head
  const { displayedPath, walkerHead } = useMemo(() => {
    if (!isRevealed) {
      return { displayedPath: undefined, walkerHead: null };
    }
    if (stepPreviewIndex !== null) {
      const sliced = slicePathByStep(plan.optimalPath, stepPreviewIndex, plan.stepsEn.length);
      return {
        displayedPath: sliced.length >= 2 ? sliced : undefined,
        walkerHead: sliced.length > 0 ? sliced[sliced.length - 1] : null,
      };
    }
    if (walkRatio < 0.999) {
      const sampled = samplePolylineByRatio(plan.optimalPath, walkRatio);
      return {
        displayedPath: sampled.points.length >= 2 ? sampled.points : undefined,
        walkerHead: sampled.head,
      };
    }
    return { displayedPath: plan.optimalPath, walkerHead: null };
  }, [isRevealed, stepPreviewIndex, walkRatio, plan.optimalPath, plan.stepsEn.length]);

  const choiceBadges = useMemo(() => {
    if (!showChoices || isRevealed || quizMode !== 'LISTEN_GUESS') return undefined;
    const out: Record<
      string,
      { label: string; shape?: string; color: string; isEliminated?: boolean }
    > = {};
    for (const opt of choices) {
      out[opt.building.id] = {
        label: String(opt.index),
        shape: opt.shape,
        color: opt.color,
        isEliminated: eliminatedIds.has(opt.building.id),
      };
    }
    return out;
  }, [showChoices, isRevealed, quizMode, choices, eliminatedIds]);

  const startSprite = getBuildingSpriteUrl(plan.startBuildingId);
  const targetSprite = getBuildingSpriteUrl(plan.targetBuildingId);
  const shouldShowStepsText =
    quizMode === 'CLASS_SPEAKS'
      ? isRevealed
      : !hideDirectionsText || peekText || isRevealed;

  return (
    <div className="h-[100dvh] w-full bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col overflow-hidden select-none">
      {/* Zero-Shift Bilingual Top Bar */}
      <header className="px-3 sm:px-4 py-1.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            onClick={() => {
              stopDirectionVoice();
              onExit();
            }}
            className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition shrink-0 cursor-pointer"
            aria-label="Back to Studio"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white flex items-center justify-center shadow shrink-0">
            <Monitor className="w-4 h-4" />
          </div>
          <h1 className="font-black text-sm sm:text-base lg:text-lg truncate">
            {lang === 'ja' ? (
              <>
                テレビ<ruby>道案内<rt>みちあんない</rt></ruby>クイズ
              </>
            ) : (
              'TV Class Quiz'
            )}
          </h1>
          <span className="px-2 py-0.5 rounded-full text-xs font-black bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 shrink-0 whitespace-nowrap tabular-nums">
            Q{roundIndex + 1}
          </span>
          <span className="hidden sm:inline-flex px-2 py-0.5 rounded-full text-[11px] font-black bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0 whitespace-nowrap">
            {lang === 'ja' ? `小${curriculumGrade}` : `G${curriculumGrade}`}
          </span>
        </div>

        {/* Right Utility Cluster (Zero-wrap) */}
        <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
          {/* Listen & Guess <-> Class Speaks */}
          <div className="grid grid-cols-2 rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => {
                setQuizMode('LISTEN_GUESS');
                resetRoundVisuals();
              }}
              className={`px-2 py-1 rounded-lg text-xs font-black transition whitespace-nowrap flex items-center gap-1 cursor-pointer ${
                quizMode === 'LISTEN_GUESS'
                  ? 'bg-sky-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
              title="Listen to directions and guess the destination"
            >
              <Headphones className="w-3 h-3 shrink-0" />
              <span className="hidden sm:inline">{lang === 'ja' ? '聞く' : 'Listen'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setQuizMode('CLASS_SPEAKS');
                setShowChoices(false);
                resetRoundVisuals();
              }}
              className={`px-2 py-1 rounded-lg text-xs font-black transition whitespace-nowrap flex items-center gap-1 cursor-pointer ${
                quizMode === 'CLASS_SPEAKS'
                  ? 'bg-rose-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
              title="Show Start & Goal — students speak directions!"
            >
              <Mic className="w-3 h-3 shrink-0" />
              <span className="hidden sm:inline">{lang === 'ja' ? '話す' : 'Speak'}</span>
            </button>
          </div>

          {/* Difficulty Pills */}
          <div className="hidden xl:grid grid-cols-3 rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700">
            {(['EASY', 'MEDIUM', 'HARD'] as TownDifficulty[]).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setDifficulty(d);
                  resetRoundVisuals();
                }}
                className={`px-2 py-1 rounded-lg text-[11px] font-black transition whitespace-nowrap cursor-pointer ${
                  difficulty === d
                    ? 'bg-indigo-600 text-white shadow'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {d === 'EASY' ? 'Easy' : d === 'MEDIUM' ? 'Med' : 'Hard'}
              </button>
            ))}
          </div>

          {/* Map Theme */}
          <button
            type="button"
            onClick={() =>
              setMapTheme((t) =>
                t === 'TEXTBOOK_BOARD' ? 'ILLUSTRATED_MAP' : 'TEXTBOOK_BOARD'
              )
            }
            className={`px-2 py-1.5 rounded-xl text-xs font-black border flex items-center gap-1 transition whitespace-nowrap cursor-pointer ${
              mapTheme === 'ILLUSTRATED_MAP'
                ? 'bg-emerald-100 dark:bg-emerald-950 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
                : 'bg-sky-50 dark:bg-sky-950/60 border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-200'
            }`}
            title="Switch Textbook Board / Illustrated Map"
          >
            <MapIcon className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden lg:inline">
              {mapTheme === 'ILLUSTRATED_MAP'
                ? lang === 'ja'
                  ? 'イラスト'
                  : 'Illustrated'
                : lang === 'ja'
                ? '教科書'
                : 'Board'}
            </span>
          </button>

          {/* Building Names ON/OFF */}
          <button
            type="button"
            onClick={() => setShowBuildingNames((v) => !v)}
            className={`px-2 py-1.5 rounded-xl text-xs font-black border flex items-center gap-1 transition whitespace-nowrap cursor-pointer ${
              !showBuildingNames
                ? 'bg-violet-600 border-violet-500 text-white shadow'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
            title="Toggle building name labels (hide for larger photos)"
          >
            <Type className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden lg:inline">{lang === 'ja' ? '建物名' : 'Names'}</span>
          </button>

          {/* Text / Audio-Only */}
          {quizMode === 'LISTEN_GUESS' && (
            <button
              type="button"
              onClick={() => {
                setHideDirectionsText((v) => !v);
                setPeekText(false);
              }}
              className={`px-2 py-1.5 rounded-xl text-xs font-black border flex items-center gap-1 transition whitespace-nowrap cursor-pointer ${
                hideDirectionsText
                  ? 'bg-indigo-600 border-indigo-500 text-white shadow'
                  : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
              title="Toggle Listening-Only (hide directions text)"
            >
              {hideDirectionsText ? (
                <EyeOff className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Eye className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="hidden lg:inline">
                {hideDirectionsText
                  ? lang === 'ja'
                    ? '音声'
                    : 'Audio'
                  : lang === 'ja'
                  ? '文字'
                  : 'Text'}
              </span>
            </button>
          )}

          {/* Voice Speed */}
          <button
            type="button"
            onClick={() => setPlaybackRate((r) => (r === 1.0 ? 0.85 : 1.0))}
            className={`px-2 py-1.5 rounded-xl text-xs font-black tabular-nums border transition whitespace-nowrap cursor-pointer ${
              playbackRate < 1.0
                ? 'bg-amber-400 border-amber-500 text-slate-950 shadow'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
            title="Toggle slow (0.85×) or normal (1×) narration speed"
          >
            {playbackRate < 1.0 ? '0.85×' : '1×'}
          </button>

          {/* Settings Drawer Toggle */}
          <button
            type="button"
            onClick={() => setShowSettingsDrawer(true)}
            className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
            aria-label="Quiz Settings"
            title="Layout, Shuffle, Auto 4-Choice & Teams"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Top Horizontal Directions & Audio Strip */}
      <section className="px-3 py-1.5 bg-white/95 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 shrink-0 min-h-[54px]">
        {/* Left: Start Building + Audio Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => handlePlaySingleStep(-1)}
            className={`flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-xl border-2 transition cursor-pointer shrink-0 ${
              activeSpokenStep === -1
                ? 'bg-emerald-100 dark:bg-emerald-950 border-emerald-500 ring-2 ring-emerald-400/50'
                : 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 hover:border-emerald-500'
            }`}
            title="Click to hear starting point"
          >
            {startSprite && (
              <img src={startSprite} alt={plan.startNameEn} className="w-7 h-7 object-contain" />
            )}
            <div className="text-left leading-tight">
              <div className="text-[9px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                {lang === 'ja' ? 'スタート' : 'Start'}
              </div>
              <div className="text-xs font-black text-emerald-950 dark:text-emerald-100 whitespace-nowrap">
                {plan.startNameEn}
              </div>
            </div>
          </button>

          {(quizMode === 'LISTEN_GUESS' || isRevealed) && (
            <>
              <button
                type="button"
                onClick={() => handlePlayAll(true)}
                className="px-2.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-black flex items-center gap-1 shadow cursor-pointer whitespace-nowrap"
                title="Play all steps (Space)"
              >
                <Volume2 className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden md:inline">{lang === 'ja' ? 'ぜんぶ' : 'Play All'}</span>
              </button>
              <button
                type="button"
                onClick={handleChoralStepNext}
                className="px-2.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-1 shadow cursor-pointer whitespace-nowrap"
                title="Play one step for choral repetition (S)"
              >
                <StepForward className="w-3.5 h-3.5 shrink-0" />
                <span>{lang === 'ja' ? '1文ずつ' : 'Step'}</span>
              </button>
            </>
          )}
        </div>

        {/* Center: Step Pills / Listening Bar / Class Speaks Prompt */}
        <div className="flex-1 min-w-0">
          {quizMode === 'CLASS_SPEAKS' && !isRevealed ? (
            <div className="flex items-center justify-center gap-2 px-3 py-1 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800">
              <span className="text-xs font-black text-rose-700 dark:text-rose-300 truncate">
                {lang === 'ja' ? (
                  <>
                    <ruby>英語<rt>えいご</rt></ruby>で<ruby>道案内<rt>みちあんない</rt></ruby>しよう！
                  </>
                ) : (
                  'Guide Sensei from Start to Goal!'
                )}
              </span>
              <ArrowRight className="w-4 h-4 text-rose-500 shrink-0" />
              <div className="flex items-center gap-1.5 pl-1 pr-2.5 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-950/70 border border-amber-400 shrink-0">
                {targetSprite && (
                  <img
                    src={targetSprite}
                    alt={plan.targetNameEn}
                    className="w-6 h-6 object-contain"
                  />
                )}
                <span className="text-xs font-black text-amber-900 dark:text-amber-200 whitespace-nowrap">
                  {plan.targetNameEn}
                </span>
              </div>
            </div>
          ) : shouldShowStepsText ? (
            !showAllSteps ? (
              (() => {
                const safeIdx =
                  displayStepIndex >= plan.stepsEn.length
                    ? plan.stepsEn.length - 1
                    : displayStepIndex;
                const isStartSpotlight = safeIdx === -1;
                const spotlightEn = isStartSpotlight
                  ? `Start at the ${plan.startNameEn}.`
                  : plan.stepsEn[safeIdx] ?? '';
                const spotlightJa = isStartSpotlight
                  ? `${plan.startNameJa}からスタート！`
                  : plan.stepsJa[safeIdx] ?? '';
                const isCurrentlySpeaking =
                  activeSpokenStep === safeIdx ||
                  (isRevealed && stepPreviewIndex === safeIdx);

                return (
                  <div
                    className={`flex items-center gap-2.5 px-3 py-1.5 rounded-2xl border-2 transition ${
                      isCurrentlySpeaking
                        ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-400 shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {/* Clickable [S] [1] [2] [3] [4] pill strip */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handlePlaySingleStep(-1)}
                        className={`w-6 h-6 rounded-full text-[11px] font-black transition cursor-pointer flex items-center justify-center ${
                          safeIdx === -1
                            ? 'bg-emerald-600 text-white shadow scale-105'
                            : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-200'
                        }`}
                        title="Start building"
                      >
                        S
                      </button>
                      {plan.stepsEn.map((_, idx) => {
                        const isSelected = safeIdx === idx;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => handlePlaySingleStep(idx)}
                            className={`w-6 h-6 rounded-full text-[11px] font-black transition cursor-pointer flex items-center justify-center ${
                              isSelected
                                ? 'bg-amber-500 text-slate-950 shadow scale-105'
                                : 'bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 hover:bg-sky-200'
                            }`}
                            title={`Jump to & play step ${idx + 1}`}
                          >
                            {idx + 1}
                          </button>
                        );
                      })}
                    </div>

                    {/* Large untruncated active sentence */}
                    <button
                      type="button"
                      onClick={() => handlePlaySingleStep(safeIdx)}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                      title={
                        isRevealed
                          ? 'Replay step & preview route leg'
                          : 'Replay this sentence for choral repeat'
                      }
                    >
                      <div className="text-sm sm:text-base lg:text-lg font-black leading-snug text-slate-900 dark:text-white">
                        {spotlightEn}
                      </div>
                      {showJapanese && spotlightJa && (
                        <div className="text-xs font-bold text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                          {spotlightJa}
                        </div>
                      )}
                    </button>

                    {/* Optional All (2x2) toggle */}
                    <button
                      type="button"
                      onClick={() => setShowAllSteps(true)}
                      className="px-2 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:border-sky-400 text-[11px] font-black flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                      title="Show all steps in 2×2 view"
                    >
                      <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                      <span className="hidden sm:inline">{lang === 'ja' ? '一覧' : 'All'}</span>
                    </button>
                  </div>
                );
              })()
            ) : (
              <div className="flex items-start gap-1.5">
                <div className="flex-1 grid grid-cols-2 gap-1.5">
                  {plan.stepsEn.map((stepEn, idx) => {
                    const isActive = activeSpokenStep === idx;
                    const isPreviewed = isRevealed && stepPreviewIndex === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handlePlaySingleStep(idx)}
                        className={`px-2.5 py-1.5 rounded-xl text-left border transition cursor-pointer min-w-0 ${
                          isActive || isPreviewed
                            ? 'bg-amber-100 dark:bg-amber-950/70 border-amber-500 ring-2 ring-amber-400/50 shadow-sm'
                            : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 hover:border-sky-400'
                        }`}
                        title={
                          isRevealed
                            ? 'Replay step & preview route leg'
                            : 'Replay this sentence for choral repeat'
                        }
                      >
                        <div className="flex items-start gap-1.5">
                          <span
                            className={`w-5 h-5 rounded-full text-[11px] font-black flex items-center justify-center shrink-0 mt-0.5 ${
                              isActive || isPreviewed
                                ? 'bg-amber-500 text-slate-950'
                                : 'bg-sky-600 text-white'
                            }`}
                          >
                            {idx + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs sm:text-sm font-black leading-snug text-slate-900 dark:text-white">
                              {stepEn}
                            </div>
                            {showJapanese && plan.stepsJa[idx] && (
                              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                                {plan.stepsJa[idx]}
                              </div>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => setShowAllSteps(false)}
                  className="px-2 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-[11px] font-black cursor-pointer shrink-0 whitespace-nowrap"
                  title="Back to single-step spotlight"
                >
                  {lang === 'ja' ? '1文' : '1 Step'}
                </button>
              </div>
            )
          ) : (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800">
              <div className="flex items-center gap-2 min-w-0">
                <Headphones className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span className="text-xs font-black text-indigo-800 dark:text-indigo-200 truncate">
                  {lang === 'ja' ? 'リスニングモード（文字かくし中）' : 'Listening Mode (Text Hidden)'}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  {plan.stepsEn.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handlePlaySingleStep(idx)}
                      className={`w-5 h-5 rounded-full text-[10px] font-black transition cursor-pointer ${
                        activeSpokenStep === idx
                          ? 'bg-amber-500 text-slate-950 scale-110'
                          : 'bg-indigo-200 dark:bg-indigo-800 text-indigo-900 dark:text-indigo-100 hover:bg-indigo-300'
                      }`}
                      title={`Play step ${idx + 1}`}
                    >
                      {idx + 1}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPeekText(true)}
                className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 text-[11px] font-black flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Eye className="w-3 h-3" />
                <span>{lang === 'ja' ? '見る' : 'Peek'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Right: 4-Choices Toggle, Walk & Check, Next Question */}
        <div className="flex items-center gap-1.5 shrink-0">
          {quizMode === 'LISTEN_GUESS' && !isRevealed && (
            <button
              type="button"
              onClick={() => setShowChoices((v) => !v)}
              className={`px-2.5 py-2 rounded-xl text-xs font-black border flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
                showChoices
                  ? 'bg-violet-600 border-violet-500 text-white shadow'
                  : 'bg-violet-50 dark:bg-violet-950/60 border-violet-300 dark:border-violet-700 text-violet-800 dark:text-violet-200 hover:bg-violet-100'
              }`}
              title="Toggle 4 near-miss choices with 1-4 finger-voting badges (4)"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{lang === 'ja' ? '4択' : '4 Choices'}</span>
            </button>
          )}

          {!isRevealed ? (
            <button
              type="button"
              onClick={() => triggerRevealWithWalk(false)}
              className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center gap-1 shadow cursor-pointer whitespace-nowrap"
              title="Animate route & reveal destination (R)"
            >
              <Play className="w-3.5 h-3.5 shrink-0" />
              <span>{lang === 'ja' ? '答えを見る' : 'Walk & Check'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => triggerRevealWithWalk(false)}
              className="px-2.5 py-2 rounded-xl bg-amber-100 dark:bg-amber-950/70 hover:bg-amber-200 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700 text-xs font-black flex items-center gap-1 cursor-pointer whitespace-nowrap"
              title="Replay walk animation"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">{lang === 'ja' ? 'もう一回' : 'Replay'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleNextRound()}
            className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1 shadow cursor-pointer whitespace-nowrap"
            title="Next Question (N)"
          >
            <span>{lang === 'ja' ? '次の問題' : 'Next Q'}</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      </section>

      {/* Main 100%-Width Map Stage */}
      <main className="flex-1 min-h-0 relative px-2.5 sm:px-3 py-1.5 flex items-center justify-center">
        <SketchTownMap
          layout={layout}
          theme={mapTheme}
          startBuildingId={plan.startBuildingId}
          revealedTargetId={
            isRevealed || quizMode === 'CLASS_SPEAKS' ? plan.targetBuildingId : undefined
          }
          optimalPath={displayedPath}
          walkerPoint={walkerHead}
          startFlag={{
            x: plan.spawnPos[0],
            z: plan.spawnPos[1],
            heading: plan.spawnHeading,
            showLeftRightCues: true,
          }}
          eliminatedBuildingIds={eliminatedIds}
          choiceBadges={choiceBadges}
          showJapanese={showJapanese}
          showBuildingNames={showBuildingNames}
          onBuildingClick={handleBuildingClick}
          className="w-full h-full"
        />

        {/* Soft Encouragement Toast on Wrong Guess (non-spoiling, pointer-events-none) */}
        {softMissMessage && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-2xl bg-slate-900/90 text-white text-sm font-black shadow-xl border border-amber-400/70 flex items-center gap-2">
            <span className="text-amber-400">↺</span>
            <span>{softMissMessage}</span>
          </div>
        )}
      </main>

      {/* Non-Overlapping Bottom Action / Choices / Scoreboard Bar */}
      <footer className="px-3 py-1.5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 min-h-[48px]">
        <div className="flex-1 min-w-0 flex items-center gap-2">
          {isRevealed && targetBuilding ? (
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() =>
                  speakDirectionStep({
                    startBuildingId: targetBuilding.id,
                    startNameEn: targetBuilding.nameEn,
                    isMuted,
                    voiceId: roundVoiceRef.current,
                    playbackRate,
                  }).catch(() => {})
                }
                className="flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-xl bg-amber-100 dark:bg-amber-950/70 border-2 border-amber-500 cursor-pointer shrink-0"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                {targetSprite && (
                  <img
                    src={targetSprite}
                    alt={targetBuilding.nameEn}
                    className="w-7 h-7 object-contain shrink-0"
                  />
                )}
                <span className="font-black text-sm text-slate-900 dark:text-white whitespace-nowrap">
                  {targetBuilding.nameEn}
                </span>
                {showJapanese && (
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    ({targetBuilding.nameJa})
                  </span>
                )}
              </button>
              <span className="hidden lg:inline text-xs font-bold text-slate-500 dark:text-slate-400 truncate">
                {lang === 'ja' ? (
                  <>
                    上の<ruby>手順<rt>てじゅん</rt></ruby>を押すと<ruby>途中<rt>とちゅう</rt></ruby>のルートを<ruby>確認<rt>かくにん</rt></ruby>できます
                  </>
                ) : (
                  'Click any step above to inspect that leg • Press N for next round'
                )}
              </span>
            </div>
          ) : showChoices && quizMode === 'LISTEN_GUESS' ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-1.5 flex-1">
              {choices.map((opt) => {
                const elim = eliminatedIds.has(opt.building.id);
                return (
                  <button
                    key={opt.building.id}
                    type="button"
                    disabled={elim}
                    onClick={() => handleBuildingClick(opt.building)}
                    className={`px-2.5 py-1.5 rounded-xl border-2 flex items-center gap-2 transition text-left min-w-0 ${
                      elim
                        ? 'opacity-40 bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 cursor-not-allowed line-through'
                        : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer shadow-sm'
                    }`}
                    style={elim ? undefined : { borderColor: opt.color }}
                  >
                    <span
                      className="px-2 py-0.5 rounded-lg text-white text-xs font-black shrink-0 tabular-nums"
                      style={{ backgroundColor: elim ? '#64748b' : opt.color }}
                    >
                      {opt.index} {opt.shape}
                    </span>
                    {showBuildingNames ? (
                      <span className="font-black text-xs sm:text-sm truncate text-slate-900 dark:text-white">
                        {opt.building.nameEn}
                      </span>
                    ) : (
                      <img
                        src={getBuildingSpriteUrl(opt.building.id)}
                        alt={`Choice ${opt.index}`}
                        className="w-7 h-7 object-contain shrink-0"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300 truncate">
              {quizMode === 'CLASS_SPEAKS' ? (
                lang === 'ja' ? (
                  <>
                    <ruby>緑<rt>みどり</rt></ruby>のスタートから<ruby>星<rt>ほし</rt></ruby>のゴールまで、<ruby>英語<rt>えいご</rt></ruby>で<ruby>道案内<rt>みちあんない</rt></ruby>したら「<ruby>答<rt>こた</rt></ruby>えを<ruby>見<rt>み</rt></ruby>る」を押そう！
                  </>
                ) : (
                  'Have students guide you from Start to Goal, then press Walk & Check to verify!'
                )
              ) : lang === 'ja' ? (
                <>
                  <ruby>地図<rt>ちず</rt></ruby>の<ruby>建物<rt>たてもの</rt></ruby>をタップして<ruby>正解<rt>せいかい</rt></ruby>チェック！<ruby>難<rt>むずか</rt></ruby>しいときは「4択」で<ruby>指投票<rt>ゆびとうひょう</rt></ruby>もOK
                </>
              ) : (
                'Tap any building on the map to check a guess, or press 4 Choices for finger voting! (Space = Audio, S = Step, R = Reveal)'
              )}
            </p>
          )}
        </div>

        {/* Optional Lightweight Team Scoreboard */}
        {teamCount > 0 && (
          <div className="flex items-center gap-1 shrink-0 pl-2 border-l border-slate-200 dark:border-slate-700">
            <Trophy className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            {Array.from({ length: teamCount }).map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() =>
                  setTeamScores((prev) => prev.map((v, idx) => (idx === i ? v + 1 : v)))
                }
                className={`px-2 py-1 rounded-lg border text-xs font-black tabular-nums cursor-pointer shadow-sm transition active:scale-95 whitespace-nowrap ${TEAM_COLORS[i]}`}
                title={`+1 point for Team ${i + 1}`}
              >
                T{i + 1}: {teamScores[i]}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setTeamScores([0, 0, 0, 0])}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              title="Reset team scores"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </footer>

      {/* Settings Slide-Over Modal */}
      {showSettingsDrawer && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowSettingsDrawer(false)}
        >
          <div
            className="w-full max-w-3xl bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Settings className="w-5 h-5 text-sky-500" />
                <span>
                  {lang === 'ja' ? (
                    <>
                      テレビクイズ<ruby>設定<rt>せってい</rt></ruby>
                    </>
                  ) : (
                    'TV Class Quiz Settings'
                  )}
                </span>
              </h2>
              <button
                type="button"
                onClick={() => setShowSettingsDrawer(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5 overflow-y-auto">
              {/* Left: Grade, Block Size, Difficulty */}
              <div className="space-y-4">
                <div>
                  <div className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    {lang === 'ja' ? '学年（単語レベル）' : 'Curriculum Grade'}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {([5, 6] as TownCurriculumGrade[]).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => {
                          setCurriculumGrade(g);
                          usedTargetsRef.current.clear();
                          setMapSeed(randomSeed());
                          resetRoundVisuals();
                        }}
                        className={`py-2 rounded-xl border-2 text-xs font-black cursor-pointer transition ${
                          curriculumGrade === g
                            ? 'bg-sky-600 border-sky-600 text-white shadow'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {g === 5 ? (lang === 'ja' ? '小5 (26建物)' : 'Grade 5 (26)') : lang === 'ja' ? '小6 (29建物)' : 'Grade 6 (29)'}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    {lang === 'ja' ? 'ブロックサイズ' : 'City Block Layout'}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {BLOCK_ORDER.map((size) => {
                      const preset = SKETCH_BLOCK_PRESETS[size];
                      const active = blockSize === size;
                      return (
                        <button
                          key={size}
                          type="button"
                          onClick={() => {
                            setBlockSize(size);
                            usedTargetsRef.current.clear();
                            resetRoundVisuals();
                          }}
                          className={`p-2 rounded-2xl border-2 text-left flex flex-col gap-1 cursor-pointer transition ${
                            active
                              ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-500'
                              : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <MiniBlockDiagram size={size} active={active} />
                            <span className="text-[10px] font-black text-slate-500 dark:text-slate-400">
                              {preset.totalBuildings}
                            </span>
                          </div>
                          <div className="text-xs font-black text-slate-900 dark:text-white leading-tight">
                            {lang === 'ja' ? preset.labelJa : preset.labelEn}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    {lang === 'ja' ? '難易度' : 'Difficulty'}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(['EASY', 'MEDIUM', 'HARD'] as TownDifficulty[]).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          setDifficulty(d);
                          resetRoundVisuals();
                        }}
                        className={`py-2 rounded-xl border-2 text-xs font-black cursor-pointer transition ${
                          difficulty === d
                            ? 'bg-indigo-600 border-indigo-600 text-white shadow'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {d === 'EASY' ? 'Easy' : d === 'MEDIUM' ? 'Med' : 'Hard'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right: Class Workflow Toggles & Teams */}
              <div className="space-y-3">
                <div className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {lang === 'ja' ? '授業スタイル' : 'Classroom Behavior'}
                </div>

                <button
                  type="button"
                  onClick={() => setShuffleEachRound((v) => !v)}
                  className={`w-full px-3.5 py-2.5 rounded-2xl border-2 flex items-center justify-between cursor-pointer ${
                    shuffleEachRound
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-900 dark:text-emerald-200'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <span className="flex items-center gap-2 text-xs font-black">
                    <Shuffle className="w-4 h-4" />
                    {lang === 'ja' ? '毎問マップをシャッフル' : 'Shuffle Map Every Round'}
                  </span>
                  <span className="text-xs font-black">{shuffleEachRound ? 'ON' : 'OFF'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAutoFourChoices((v) => {
                      const next = !v;
                      if (!isRevealed) setShowChoices(next);
                      return next;
                    });
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-2xl border-2 flex items-center justify-between cursor-pointer ${
                    autoFourChoices
                      ? 'bg-violet-50 dark:bg-violet-950/50 border-violet-500 text-violet-900 dark:text-violet-200'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <span className="flex items-center gap-2 text-xs font-black">
                    <Sparkles className="w-4 h-4" />
                    {lang === 'ja' ? '最初から4択を表示' : 'Auto-Show 4 Choices'}
                  </span>
                  <span className="text-xs font-black">{autoFourChoices ? 'ON' : 'OFF'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAutoPlayOnNewRound((v) => !v)}
                  className={`w-full px-3.5 py-2.5 rounded-2xl border-2 flex items-center justify-between cursor-pointer ${
                    autoPlayOnNewRound
                      ? 'bg-sky-50 dark:bg-sky-950/50 border-sky-500 text-sky-900 dark:text-sky-200'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <span className="flex items-center gap-2 text-xs font-black">
                    <Volume2 className="w-4 h-4" />
                    {lang === 'ja' ? '新しい問題で自動再生' : 'Auto-Play Audio on New Q'}
                  </span>
                  <span className="text-xs font-black">{autoPlayOnNewRound ? 'ON' : 'OFF'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowJapanese((v) => !v)}
                  className={`w-full px-3.5 py-2.5 rounded-2xl border-2 flex items-center justify-between cursor-pointer ${
                    showJapanese
                      ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-500 text-amber-900 dark:text-amber-200'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <span className="text-xs font-black">
                    {lang === 'ja' ? '日本語ヒント表示' : 'Show Japanese Hints'}
                  </span>
                  <span className="text-xs font-black">{showJapanese ? 'ON' : 'OFF'}</span>
                </button>

                <div className="pt-1">
                  <div className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5 flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5 text-amber-500" />
                    <span>{lang === 'ja' ? 'チーム得点バー' : 'Team Scoreboard'}</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {([0, 2, 3, 4] as Array<0 | 2 | 3 | 4>).map((count) => (
                      <button
                        key={count}
                        type="button"
                        onClick={() => setTeamCount(count)}
                        className={`py-2 rounded-xl border-2 text-xs font-black cursor-pointer transition ${
                          teamCount === count
                            ? 'bg-amber-500 border-amber-500 text-slate-950 shadow'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {count === 0 ? 'Off' : `${count}`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-950/50">
              <button
                type="button"
                onClick={() => {
                  handleNextRound(true);
                  setShowSettingsDrawer(false);
                }}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 shadow cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>{lang === 'ja' ? '今すぐ地図をシャッフル' : 'Shuffle Map Now'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowSettingsDrawer(false)}
                className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-black cursor-pointer"
              >
                {lang === 'ja' ? '閉じる' : 'Done'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
