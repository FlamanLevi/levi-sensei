import React, { useState, useEffect, useCallback, useRef } from 'react';
import confetti from 'canvas-confetti';
import { CinemaStageLayout } from '@/components/common/CinemaStageLayout';
import { useLanguage } from '@/context/LanguageContext';
import { useAudio } from '@/context/AudioContext';
import { speechService } from '@/services/speechService';
import { soundEffects } from '@/services/soundEffects';
import {
  COLORS,
  ColorId,
  CountRange,
  LayerChallenge,
  LessonStageId,
  MissingGameState,
  SHAPES,
  STAGE3_PRESETS,
  STAGE4_PRESETS,
  ShapeId,
  applyCurtainShuffle,
  clampCount,
  createMissingGame,
  formatComboPhrase,
  formatMissingReveal,
  formatShapePhrase,
  generateLayerChallenge,
  getColorMeta,
  getNumberWord,
  getRecommendedGridColumns,
  getShapeMeta,
} from './lessonEngine';
import { ShapeGraphic } from './ShapeGraphic';
import { EigoStepSettingsModal } from './EigoStepSettingsModal';
import { EigoStepInstructionsModal } from './EigoStepInstructionsModal';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Gift,
  HelpCircle,
  Minus,
  Moon,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Shuffle,
  Sparkles,
  Star,
  Volume2,
} from 'lucide-react';

interface EigoStepGameProps {
  onExit?: () => void;
}

type ReviewTab = 'colors' | 'shapes' | 'missing';
type MissingPool = 'shapes' | 'colors';
type LayerActivity = 'builder' | 'quiz' | 'listen';

export const EigoStepGame: React.FC<EigoStepGameProps> = ({ onExit }) => {
  const { t, language } = useLanguage();
  const { isMuted } = useAudio();

  // Global lesson controls (oral-first by default for Grade 1 & 2)
  const [activeStage, setActiveStage] = useState<LessonStageId>('review');
  const [maxCount, setMaxCount] = useState<CountRange>(10);
  const [hideWords, setHideWords] = useState<boolean>(true);
  const [speechEnabled, setSpeechEnabled] = useState<boolean>(true);
  const [neutralStage3Shapes, setNeutralStage3Shapes] = useState<boolean>(true);
  const [classStars, setClassStars] = useState<number>(0);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isInstructionsOpen, setIsInstructionsOpen] = useState<boolean>(false);

  // Stage 1: Review + What's Missing?
  const [reviewTab, setReviewTab] = useState<ReviewTab>('colors');
  const [selectedColor, setSelectedColor] = useState<ColorId | null>(null);
  const [selectedShape, setSelectedShape] = useState<ShapeId | null>(null);
  const [missingPool, setMissingPool] = useState<MissingPool>('shapes');
  const [hideCount, setHideCount] = useState<1 | 2>(1);
  const [shufflePositions, setShufflePositions] = useState<boolean>(true);
  const [missingGame, setMissingGame] = useState<MissingGameState<string>>(() =>
    createMissingGame(
      SHAPES.map((s) => s.id),
      Math.random,
      [],
      1,
      'memorize'
    )
  );

  // Stage 2: Numbers
  const [numCount, setNumCount] = useState<number>(1);
  const [autoCountActive, setAutoCountActive] = useState<boolean>(false);
  const safeNumCount = clampCount(numCount, maxCount);

  // Stage 3 & 4: Layering
  const [layerActivity, setLayerActivity] = useState<LayerActivity>('builder');
  const [builderCount, setBuilderCount] = useState<number>(2);
  const [builderShape, setBuilderShape] = useState<ShapeId>('star');
  const [builderColor, setBuilderColor] = useState<ColorId>('yellow');
  const [countedUpTo, setCountedUpTo] = useState<number>(0);

  const layerMode: 'count-shape' | 'count-color-shape' =
    activeStage === 'count-shape' ? 'count-shape' : 'count-color-shape';

  const [challenge, setChallenge] = useState<LayerChallenge>(() =>
    generateLayerChallenge('count-shape', 10)
  );
  const [quizRevealed, setQuizRevealed] = useState<boolean>(false);
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [listenRevealed, setListenRevealed] = useState<boolean>(false);

  const fireCelebration = useCallback((big = false) => {
    setClassStars((s) => s + 1);
    try {
      confetti({
        particleCount: big ? 75 : 35,
        spread: big ? 80 : 55,
        origin: { y: 0.7 },
      });
    } catch {
      // Ignore confetti errors in non-DOM/headless environments
    }
  }, []);

  const speakWord = useCallback(
    (text: string, force = false) => {
      if (isMuted) return;
      if (!force && !speechEnabled) return;
      speechService.speak(text, { lang: 'en-US', rate: 0.86, pitch: 1.02 });
    },
    [isMuted, speechEnabled]
  );

  // Regenerate challenge when switching between Stage 3 & 4 or changing maxCount
  useEffect(() => {
    if (activeStage === 'count-shape' || activeStage === 'full-combo') {
      setChallenge(generateLayerChallenge(layerMode, maxCount));
      setQuizRevealed(false);
      setSelectedChoice(null);
      setListenRevealed(false);
      setCountedUpTo(0);
    }
  }, [activeStage, layerMode, maxCount]);

  // Stop Auto-Count when leaving Stage 2
  useEffect(() => {
    if (activeStage !== 'numbers') {
      setAutoCountActive(false);
    }
  }, [activeStage]);

  // --- Stage 1 Handlers ---
  const startMissingRound = useCallback(
    (pool: MissingPool, nextHideCount: 1 | 2 = hideCount) => {
      setMissingPool(pool);
      setHideCount(nextHideCount);
      const items = pool === 'shapes' ? SHAPES.map((s) => s.id) : COLORS.map((c) => c.id);
      setMissingGame((prev) =>
        createMissingGame(items, Math.random, prev.hiddenItems, nextHideCount, 'memorize')
      );
    },
    [hideCount]
  );

  const closeEyesCurtain = useCallback(() => {
    if (!isMuted) soundEffects.playCurtainSwoosh();
    setMissingGame((prev) => applyCurtainShuffle(prev, shufflePositions, Math.random));
  }, [isMuted, shufflePositions]);

  const openEyesGuess = useCallback(() => {
    if (!isMuted) soundEffects.playCardFlip();
    setMissingGame((prev) => ({ ...prev, phase: 'guess' }));
  }, [isMuted]);

  const revealMissingAnswer = useCallback(() => {
    if (missingGame.phase === 'revealed') return;
    if (!isMuted) soundEffects.playReveal();
    fireCelebration(false);
    speakWord(formatMissingReveal(missingGame.hiddenItems, missingPool));
    setMissingGame((prev) => ({ ...prev, phase: 'revealed' }));
  }, [fireCelebration, isMuted, missingGame.hiddenItems, missingGame.phase, missingPool, speakWord]);

  const stepSpotlightColor = useCallback(
    (delta: number) => {
      if (!selectedColor) return;
      const idx = COLORS.findIndex((c) => c.id === selectedColor);
      const next = COLORS[(idx + delta + COLORS.length) % COLORS.length];
      setSelectedColor(next.id);
      speakWord(next.id);
    },
    [selectedColor, speakWord]
  );

  const stepSpotlightShape = useCallback(
    (delta: number) => {
      if (!selectedShape) return;
      const idx = SHAPES.findIndex((s) => s.id === selectedShape);
      const next = SHAPES[(idx + delta + SHAPES.length) % SHAPES.length];
      setSelectedShape(next.id);
      speakWord(next.singular);
    },
    [selectedShape, speakWord]
  );

  // --- Stage 2 Handlers ---
  const selectNumber = useCallback(
    (n: number, celebrateMilestone = true) => {
      const next = clampCount(n, maxCount);
      setNumCount(next);
      if (!isMuted) {
        if (next % 5 === 0) {
          soundEffects.playChime();
        } else {
          soundEffects.playTick();
        }
      }
      if (celebrateMilestone && next === maxCount && next >= 5) {
        fireCelebration(true);
      }
      speakWord(getNumberWord(next));
    },
    [fireCelebration, isMuted, maxCount, speakWord]
  );

  const selectRandomNumber = useCallback(() => {
    setAutoCountActive(false);
    const candidates = Array.from({ length: maxCount }, (_, i) => i + 1).filter(
      (n) => n !== safeNumCount
    );
    const next = candidates.length > 0 ? candidates[Math.floor(Math.random() * candidates.length)] : 1;
    selectNumber(next, false);
  }, [maxCount, safeNumCount, selectNumber]);

  const numCountRef = useRef(safeNumCount);
  numCountRef.current = safeNumCount;

  useEffect(() => {
    if (!autoCountActive || activeStage !== 'numbers') return;
    const timer = window.setInterval(() => {
      const current = numCountRef.current;
      if (current >= maxCount) {
        setAutoCountActive(false);
        return;
      }
      selectNumber(current + 1);
    }, 950);
    return () => window.clearInterval(timer);
  }, [autoCountActive, activeStage, maxCount, selectNumber]);

  // --- Stage 3 & 4 Handlers ---
  const activeLayerCount =
    layerActivity === 'builder' ? clampCount(builderCount, maxCount) : challenge.count;
  const activeLayerShape = layerActivity === 'builder' ? builderShape : challenge.shape;
  const activeLayerColor: ColorId =
    layerMode === 'count-shape'
      ? 'blue'
      : layerActivity === 'builder'
        ? builderColor
        : challenge.color;

  const activeLayerPhrase =
    layerMode === 'count-shape'
      ? formatShapePhrase(activeLayerCount, activeLayerShape)
      : formatComboPhrase(activeLayerCount, activeLayerColor, activeLayerShape);

  const startNextChallenge = useCallback(
    (targetActivity: LayerActivity = layerActivity) => {
      const next = generateLayerChallenge(layerMode, maxCount, Math.random, challenge.phrase);
      setChallenge(next);
      setQuizRevealed(false);
      setSelectedChoice(null);
      setListenRevealed(false);
      setCountedUpTo(0);
      if (!isMuted) soundEffects.playCardFlip();
      if (targetActivity === 'listen') {
        speakWord(next.phrase, true);
      }
    },
    [challenge.phrase, isMuted, layerActivity, layerMode, maxCount, speakWord]
  );

  const revealQuizAnswer = useCallback(() => {
    setQuizRevealed(true);
    if (!isMuted) soundEffects.playReveal();
    fireCelebration(false);
    speakWord(challenge.phrase);
  }, [challenge.phrase, fireCelebration, isMuted, speakWord]);

  const revealListenAnswer = useCallback(() => {
    setListenRevealed(true);
    if (!isMuted) soundEffects.playReveal();
    fireCelebration(false);
    speakWord(challenge.phrase);
  }, [challenge.phrase, fireCelebration, isMuted, speakWord]);

  const handleSelectBuilder = (nextCount: number, nextColor: ColorId, nextShape: ShapeId) => {
    const safe = clampCount(nextCount, maxCount);
    setBuilderCount(safe);
    setBuilderColor(nextColor);
    setBuilderShape(nextShape);
    setCountedUpTo(0);
    const phrase =
      layerMode === 'count-shape'
        ? formatShapePhrase(safe, nextShape)
        : formatComboPhrase(safe, nextColor, nextShape);
    speakWord(phrase);
  };

  const handleTapCountAlong = useCallback(() => {
    setCountedUpTo((prev) => {
      const next = prev >= activeLayerCount ? 0 : prev + 1;
      if (next > 0) {
        if (!isMuted) {
          if (next === activeLayerCount || next % 5 === 0) {
            soundEffects.playChime();
          } else {
            soundEffects.playTick();
          }
        }
        speakWord(getNumberWord(next));
      }
      return next;
    });
  }, [activeLayerCount, isMuted, speakWord]);

  // --- Global Presenter / Keyboard Shortcuts ---
  useEffect(() => {
    if (isSettingsOpen || isInstructionsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.key === 'Escape') {
        if (activeStage === 'review' && (selectedColor || selectedShape)) {
          e.preventDefault();
          setSelectedColor(null);
          setSelectedShape(null);
        }
        return;
      }

      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        setHideWords((prev) => !prev);
        return;
      }

      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (activeStage === 'review') {
          if (reviewTab === 'colors' && selectedColor) speakWord(selectedColor, true);
          else if (reviewTab === 'shapes' && selectedShape) speakWord(selectedShape, true);
          else if (reviewTab === 'missing') {
            if (missingGame.phase === 'memorize') closeEyesCurtain();
            else if (missingGame.phase === 'curtain') openEyesGuess();
            else if (missingGame.phase === 'guess') revealMissingAnswer();
            else startMissingRound(missingPool, hideCount);
          }
        } else if (activeStage === 'numbers') {
          speakWord(getNumberWord(safeNumCount), true);
        } else {
          if (layerActivity === 'builder') speakWord(activeLayerPhrase, true);
          else if (layerActivity === 'quiz') {
            if (!quizRevealed) revealQuizAnswer();
            else speakWord(challenge.phrase, true);
          } else if (layerActivity === 'listen') {
            if (!listenRevealed) revealListenAnswer();
            else speakWord(challenge.phrase, true);
          }
        }
        return;
      }

      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        if (activeStage === 'review') {
          if (reviewTab === 'colors' && selectedColor) stepSpotlightColor(1);
          else if (reviewTab === 'shapes' && selectedShape) stepSpotlightShape(1);
          else if (reviewTab === 'missing') startMissingRound(missingPool, hideCount);
        } else if (activeStage === 'numbers') {
          setAutoCountActive(false);
          if (safeNumCount < maxCount) selectNumber(safeNumCount + 1);
        } else if (activeStage === 'count-shape' || activeStage === 'full-combo') {
          if (layerActivity === 'quiz' || layerActivity === 'listen') startNextChallenge();
          else if (builderCount < maxCount) handleSelectBuilder(builderCount + 1, builderColor, builderShape);
        }
        return;
      }

      if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        if (activeStage === 'review') {
          if (reviewTab === 'colors' && selectedColor) stepSpotlightColor(-1);
          else if (reviewTab === 'shapes' && selectedShape) stepSpotlightShape(-1);
        } else if (activeStage === 'numbers' && safeNumCount > 1) {
          setAutoCountActive(false);
          selectNumber(safeNumCount - 1);
        } else if ((activeStage === 'count-shape' || activeStage === 'full-combo') && layerActivity === 'builder' && builderCount > 1) {
          handleSelectBuilder(builderCount - 1, builderColor, builderShape);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Render grammar-highlighted phrase for Stages 3 & 4
  const renderHighlightedPhrase = (
    c: number,
    col: ColorId,
    sh: ShapeId,
    includeColor: boolean,
    isSuccess = false
  ) => {
    const numWord = getNumberWord(c);
    const shapeMeta = getShapeMeta(sh);
    const isPlural = c > 1;
    const baseNoun = shapeMeta.singular;

    return (
      <span className="inline-flex flex-wrap items-baseline justify-center gap-x-3 sm:gap-x-4">
        <span className={isSuccess ? 'text-emerald-400' : 'text-sky-400'}>{numWord}</span>
        {includeColor && (
          <span className={isSuccess ? 'text-emerald-300' : 'text-amber-300'}>{col}</span>
        )}
        <span className={isSuccess ? 'text-emerald-400' : 'text-white'}>
          {baseNoun}
          {isPlural && (
            <span className="text-amber-400 underline decoration-4 underline-offset-8">s</span>
          )}
        </span>
      </span>
    );
  };

  // --- Left Sidebar (Zero-Scroll Compact Control Tower) ---
  const sidebarContent = (
    <div className="flex flex-col gap-2.5 flex-1 min-h-0 justify-between">
      <div className="space-y-2.5">
        {/* Stage 1 Controls */}
        {activeStage === 'review' && (
          <div className="space-y-2">
            <p className="text-[11px] font-black uppercase tracking-wider text-slate-400 px-1">
              {t('Review Mode', <><ruby>復習<rt>ふくしゅう</rt></ruby>モード</>)}
            </p>
            <div className="grid grid-cols-3 md:grid-cols-1 gap-1.5">
              {(
                [
                  { id: 'colors', en: 'Colors (12)', ja: <><ruby>色<rt>いろ</rt></ruby> (12)</> },
                  { id: 'shapes', en: 'Shapes (8)', ja: <><ruby>形<rt>かたち</rt></ruby> (8)</> },
                  { id: 'missing', en: "What's Missing?", ja: <><ruby>何<rt>なに</rt></ruby>が<ruby>消<rt>き</rt></ruby>えた？</> },
                ] as const
              ).map((rt) => (
                <button
                  key={rt.id}
                  type="button"
                  onClick={() => {
                    setReviewTab(rt.id);
                    setSelectedColor(null);
                    setSelectedShape(null);
                  }}
                  aria-pressed={reviewTab === rt.id}
                  className={`h-11 px-3 rounded-xl text-xs font-bold border transition cursor-pointer text-left truncate ${
                    reviewTab === rt.id
                      ? 'bg-amber-500 border-amber-400 text-slate-950 font-black shadow'
                      : 'bg-slate-800/60 border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {language === 'ja' ? rt.ja : rt.en}
                </button>
              ))}
            </div>

            {reviewTab === 'missing' && (
              <div className="pt-2 border-t border-slate-800 space-y-1.5">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => startMissingRound('shapes', hideCount)}
                    className={`h-10 rounded-xl text-xs font-bold border cursor-pointer ${
                      missingPool === 'shapes'
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                        : 'bg-slate-800 border-slate-700 text-slate-300'
                    }`}
                  >
                    {t('8 Shapes', '形 (8)')}
                  </button>
                  <button
                    type="button"
                    onClick={() => startMissingRound('colors', hideCount)}
                    className={`h-10 rounded-xl text-xs font-bold border cursor-pointer ${
                      missingPool === 'colors'
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                        : 'bg-slate-800 border-slate-700 text-slate-300'
                    }`}
                  >
                    {t('12 Colors', '色 (12)')}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => startMissingRound(missingPool, 1)}
                    className={`h-9 rounded-lg text-xs font-bold border cursor-pointer ${
                      hideCount === 1
                        ? 'bg-blue-600 border-blue-400 text-white'
                        : 'bg-slate-800 border-slate-700 text-slate-300'
                    }`}
                  >
                    {t('Hide 1', '1つ隠す')}
                  </button>
                  <button
                    type="button"
                    onClick={() => startMissingRound(missingPool, 2)}
                    className={`h-9 rounded-lg text-xs font-bold border cursor-pointer ${
                      hideCount === 2
                        ? 'bg-blue-600 border-blue-400 text-white'
                        : 'bg-slate-800 border-slate-700 text-slate-300'
                    }`}
                  >
                    {t('Hide 2', '2つ隠す')}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShufflePositions((s) => !s)}
                  className={`w-full h-10 px-3 rounded-xl text-xs font-bold border flex items-center justify-between cursor-pointer ${
                    shufflePositions
                      ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                      : 'bg-slate-800 border-slate-700 text-slate-400'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <Shuffle size={13} />
                    <span>{t('Shuffle Behind Curtain', 'カーテン裏でシャッフル')}</span>
                  </span>
                  <span>{shufflePositions ? 'ON' : 'OFF'}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Stage 2, 3, 4 Range Selector + Controls */}
        {activeStage !== 'review' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                {t('Range', <><ruby>数<rt>かず</rt></ruby>の<ruby>範囲<rt>はんい</rt></ruby></>)}
              </span>
              <div className="flex items-center gap-1">
                {([5, 10, 20] as CountRange[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setAutoCountActive(false);
                      setMaxCount(r);
                    }}
                    className={`px-2 py-1 rounded-lg text-[11px] font-black tabular-nums cursor-pointer ${
                      maxCount === r
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    1–{r}
                  </button>
                ))}
              </div>
            </div>

            {activeStage === 'numbers' && (
              <div className="space-y-2">
                <div className="grid grid-cols-5 gap-1">
                  {Array.from({ length: maxCount }, (_, i) => i + 1).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => {
                        setAutoCountActive(false);
                        selectNumber(n);
                      }}
                      className={`h-9 rounded-lg text-xs font-black tabular-nums cursor-pointer ${
                        safeNumCount === n
                          ? 'bg-blue-600 text-white shadow'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (!autoCountActive && safeNumCount >= maxCount) {
                        setNumCount(1);
                      }
                      setAutoCountActive((p) => !p);
                    }}
                    className={`h-10 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer border ${
                      autoCountActive
                        ? 'bg-amber-500 border-amber-400 text-slate-950'
                        : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {autoCountActive ? <Pause size={14} /> : <Play size={14} />}
                    <span>{autoCountActive ? t('Pause', 'ストップ') : t('Auto-Count', '自動カウント')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={selectRandomNumber}
                    className="h-10 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Shuffle size={14} className="text-sky-400" />
                    <span>{t('Random', 'ランダム')}</span>
                  </button>
                </div>
              </div>
            )}

            {(activeStage === 'count-shape' || activeStage === 'full-combo') && (
              <div className="space-y-2">
                {/* 3 Activity Modes: Builder / Speak & Reveal / Listen & Reveal */}
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-800 rounded-xl">
                  {(
                    [
                      { id: 'builder', en: 'Build', ja: '作成' },
                      { id: 'quiz', en: 'See→Say', ja: '見て言う' },
                      { id: 'listen', en: 'Hear→Box', ja: '聞いて当てる' },
                    ] as const
                  ).map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => {
                        setLayerActivity(act.id);
                        if (act.id === 'quiz' || act.id === 'listen') {
                          startNextChallenge(act.id);
                        }
                      }}
                      className={`h-9 px-1 rounded-lg text-[11px] font-black truncate cursor-pointer transition ${
                        layerActivity === act.id
                          ? act.id === 'builder'
                            ? 'bg-blue-600 text-white'
                            : act.id === 'quiz'
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-violet-500 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {language === 'ja' ? act.ja : act.en}
                    </button>
                  ))}
                </div>

                {layerActivity === 'builder' && (
                  <div className="space-y-2">
                    {/* Quick Presets */}
                    <div className="grid grid-cols-2 gap-1">
                      {layerMode === 'count-shape'
                        ? STAGE3_PRESETS.map((p) => {
                            const label = formatShapePhrase(p.count, p.shape);
                            return (
                              <button
                                key={label}
                                type="button"
                                onClick={() => handleSelectBuilder(p.count, 'blue', p.shape)}
                                className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold text-left truncate cursor-pointer"
                              >
                                {label}
                              </button>
                            );
                          })
                        : STAGE4_PRESETS.map((p) => {
                            const label = formatComboPhrase(p.count, p.color, p.shape);
                            return (
                              <button
                                key={label}
                                type="button"
                                onClick={() => handleSelectBuilder(p.count, p.color, p.shape)}
                                className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold text-left truncate cursor-pointer"
                              >
                                {label}
                              </button>
                            );
                          })}
                    </div>

                    {/* Number Grid */}
                    <div className="grid grid-cols-5 gap-1">
                      {Array.from({ length: maxCount }, (_, i) => i + 1).map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => handleSelectBuilder(n, builderColor, builderShape)}
                          className={`h-7 rounded-md text-[11px] font-black tabular-nums cursor-pointer ${
                            activeLayerCount === n
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>

                    {/* Color Swatches (Stage 4 only) */}
                    {layerMode === 'count-color-shape' && (
                      <div className="grid grid-cols-6 gap-1">
                        {COLORS.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => handleSelectBuilder(activeLayerCount, c.id, builderShape)}
                            title={c.label}
                            aria-label={c.label}
                            className={`h-7 rounded-md border-2 cursor-pointer transition ${
                              builderColor === c.id
                                ? 'border-white scale-110 shadow-md'
                                : 'border-slate-700 opacity-85 hover:opacity-100'
                            }`}
                            style={{
                              background:
                                c.id === 'gold'
                                  ? 'linear-gradient(135deg, #FDE68A 0%, #F59E0B 55%, #92400E 100%)'
                                  : c.fill,
                            }}
                          />
                        ))}
                      </div>
                    )}

                    {/* Shape Pills */}
                    <div className="grid grid-cols-2 gap-1">
                      {SHAPES.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => handleSelectBuilder(activeLayerCount, builderColor, s.id)}
                          className={`h-7 px-2 rounded-md text-[11px] font-bold capitalize text-left truncate cursor-pointer ${
                            builderShape === s.id
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          {s.singular}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Quick Toggles & Class Star Counter */}
      <div className="pt-2 border-t border-slate-800 space-y-1.5 shrink-0">
        <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-black">
          <span className="flex items-center gap-1.5">
            <Star size={14} className="fill-amber-400 text-amber-400" />
            <span>{t('Class Stars', 'クラススター')}</span>
          </span>
          <span className="tabular-nums text-sm">{classStars}</span>
        </div>

        <button
          type="button"
          onClick={() => setHideWords((prev) => !prev)}
          aria-pressed={hideWords}
          className={`w-full h-11 px-3 rounded-xl text-xs font-black border flex items-center justify-between cursor-pointer transition ${
            hideWords
              ? 'bg-amber-500/20 border-amber-400 text-amber-300'
              : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
          }`}
        >
          <span className="flex items-center gap-2">
            {hideWords ? <EyeOff size={15} /> : <Eye size={15} />}
            <span>{t('Hide Words', '文字を隠す')}</span>
          </span>
          <span>{hideWords ? 'ON' : 'OFF'}</span>
        </button>

        <button
          type="button"
          onClick={() => setIsInstructionsOpen(true)}
          className="w-full h-10 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <HelpCircle size={15} className="text-sky-400" />
          <span>{t('How to Teach (Guide)', '授業ガイド')}</span>
        </button>
      </div>
    </div>
  );

  // --- Stage Bottom Action Bar ---
  const renderStageAction = () => {
    if (activeStage === 'review') {
      if (reviewTab === 'colors' && selectedColor) {
        return (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => stepSpotlightColor(-1)}
              aria-label={t('Previous color', '前の色')}
              className="h-13 w-13 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft size={22} />
            </button>
            <button
              type="button"
              onClick={() => speakWord(selectedColor, true)}
              className="h-13 px-7 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-black text-base flex items-center gap-2 cursor-pointer shadow-lg"
            >
              <Volume2 size={20} />
              <span>{t('Speak Color', '発音する')}</span>
            </button>
            <button
              type="button"
              onClick={() => stepSpotlightColor(1)}
              aria-label={t('Next color', '次の色')}
              className="h-13 w-13 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center cursor-pointer"
            >
              <ChevronRight size={22} />
            </button>
            <button
              type="button"
              onClick={() => setSelectedColor(null)}
              className="h-13 px-5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm cursor-pointer"
            >
              {t('Show All 12', 'すべて表示')}
            </button>
          </div>
        );
      }
      if (reviewTab === 'shapes' && selectedShape) {
        return (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => stepSpotlightShape(-1)}
              aria-label={t('Previous shape', '前の形')}
              className="h-13 w-13 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft size={22} />
            </button>
            <button
              type="button"
              onClick={() => speakWord(selectedShape, true)}
              className="h-13 px-7 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-black text-base flex items-center gap-2 cursor-pointer shadow-lg"
            >
              <Volume2 size={20} />
              <span>{t('Speak Shape', '発音する')}</span>
            </button>
            <button
              type="button"
              onClick={() => stepSpotlightShape(1)}
              aria-label={t('Next shape', '次の形')}
              className="h-13 w-13 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center cursor-pointer"
            >
              <ChevronRight size={22} />
            </button>
            <button
              type="button"
              onClick={() => setSelectedShape(null)}
              className="h-13 px-5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm cursor-pointer"
            >
              {t('Show All 8', 'すべて表示')}
            </button>
          </div>
        );
      }
      if (reviewTab === 'missing') {
        if (missingGame.phase === 'memorize') {
          return (
            <button
              type="button"
              onClick={closeEyesCurtain}
              className="h-13 px-8 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-base flex items-center gap-2 cursor-pointer shadow-lg"
            >
              <Moon size={20} />
              <span>
                {t(
                  `Close Your Eyes! (Hide ${hideCount})`,
                  `目をとじて！（${hideCount}つ隠す）`
                )}
              </span>
            </button>
          );
        }
        if (missingGame.phase === 'curtain') {
          return (
            <button
              type="button"
              onClick={openEyesGuess}
              className="h-13 px-8 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-base flex items-center gap-2 cursor-pointer shadow-lg"
            >
              <Eye size={20} />
              <span>{t('Open Your Eyes!', '目をあけて！')}</span>
            </button>
          );
        }
        if (missingGame.phase === 'guess') {
          return (
            <button
              type="button"
              onClick={revealMissingAnswer}
              className="h-13 px-8 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-black text-base flex items-center gap-2 cursor-pointer shadow-lg"
            >
              <Eye size={20} />
              <span>{t('Reveal Answer', 'こたえを見る')}</span>
            </button>
          );
        }
        return (
          <button
            type="button"
            onClick={() => startMissingRound(missingPool, hideCount)}
            className="h-13 px-8 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-black text-base flex items-center gap-2 cursor-pointer shadow-lg"
          >
            <RotateCcw size={20} />
            <span>{t('Play Next Round', 'もう一回あそぶ')}</span>
          </button>
        );
      }
      return null;
    }

    if (activeStage === 'numbers') {
      return (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              setAutoCountActive(false);
              selectNumber(safeNumCount - 1);
            }}
            disabled={safeNumCount <= 1}
            aria-label={t('Count down', 'へらす')}
            className="h-13 w-13 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center disabled:opacity-40 cursor-pointer"
          >
            <Minus size={22} />
          </button>
          <button
            type="button"
            onClick={() => speakWord(getNumberWord(safeNumCount), true)}
            className="h-13 px-6 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-black text-base flex items-center gap-2 cursor-pointer border border-slate-700"
          >
            <Volume2 size={20} className="text-sky-400" />
            <span>
              {hideWords
                ? t('Speak Number', '発音する')
                : t(`Speak “${getNumberWord(safeNumCount)}”`, `「${getNumberWord(safeNumCount)}」を発音`)}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAutoCountActive(false);
              selectNumber(safeNumCount + 1);
            }}
            disabled={safeNumCount >= maxCount}
            className="h-13 px-7 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-black text-base flex items-center gap-2 disabled:opacity-40 cursor-pointer shadow-lg"
          >
            <Plus size={20} />
            <span>{t('Count Up (+1)', 'カウントアップ (+1)')}</span>
          </button>
        </div>
      );
    }

    // Stages 3 & 4
    return (
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {(layerActivity !== 'listen' || listenRevealed) && (
          <button
            type="button"
            onClick={handleTapCountAlong}
            className="h-13 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm sm:text-base flex items-center gap-2 cursor-pointer shadow-md"
          >
            <Sparkles size={18} />
            <span>
              {countedUpTo === 0
                ? t('Count Along (1, 2, 3...)', 'いっしょに数える (1, 2...)')
                : countedUpTo >= activeLayerCount
                  ? t('Reset Count', 'カウントをリセット')
                  : t(`Count: ${countedUpTo} / ${activeLayerCount} (+1)`, `カウント: ${countedUpTo} / ${activeLayerCount} (+1)`)}
            </span>
          </button>
        )}

        {layerActivity === 'quiz' && (
          <>
            {!quizRevealed ? (
              <button
                type="button"
                onClick={revealQuizAnswer}
                className="h-13 px-7 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-black text-base flex items-center gap-2 cursor-pointer shadow-lg"
              >
                <Eye size={20} />
                <span>{t('Reveal Phrase', 'こたえを見る')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => speakWord(challenge.phrase, true)}
                className="h-13 px-6 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-black text-base flex items-center gap-2 cursor-pointer shadow-lg"
              >
                <Volume2 size={20} />
                <span>{t('Speak', '発音する')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => startNextChallenge('quiz')}
              className="h-13 px-6 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-base flex items-center gap-2 cursor-pointer shadow-lg"
            >
              <Shuffle size={18} />
              <span>{t('Next Card', 'つぎのカード')}</span>
            </button>
          </>
        )}

        {layerActivity === 'listen' && (
          <>
            <button
              type="button"
              onClick={() => speakWord(challenge.phrase, true)}
              className="h-13 px-6 rounded-2xl bg-violet-600 hover:bg-violet-500 text-white font-black text-base flex items-center gap-2 cursor-pointer shadow-lg"
            >
              <Volume2 size={20} />
              <span>{t('Listen Again', 'もういちど聞く')}</span>
            </button>
            {!listenRevealed && (
              <button
                type="button"
                onClick={revealListenAnswer}
                className="h-13 px-7 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-base flex items-center gap-2 cursor-pointer shadow-lg"
              >
                <Gift size={20} />
                <span>{t('Open Mystery Box!', 'ボックスをあける！')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => startNextChallenge('listen')}
              className="h-13 px-6 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-base flex items-center gap-2 cursor-pointer shadow-lg"
            >
              <Shuffle size={18} />
              <span>{t('Next Card', 'つぎのカード')}</span>
            </button>
          </>
        )}

        {layerActivity === 'builder' && (
          <button
            type="button"
            onClick={() => speakWord(activeLayerPhrase, true)}
            className="h-13 px-7 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-black text-base flex items-center gap-2 cursor-pointer shadow-lg"
          >
            <Volume2 size={20} />
            <span>{t('Speak Phrase', 'フレーズを発音')}</span>
          </button>
        )}
      </div>
    );
  };

  // --- Helper: Split Shape Grid into 10-Frames for 11–20 ---
  const renderShapeTenFrames = (
    totalCount: number,
    sh: ShapeId,
    col: ColorId,
    useNeutral: boolean
  ) => {
    const firstTen = Math.min(totalCount, 10);
    const secondTen = Math.max(0, totalCount - 10);
    const cols = getRecommendedGridColumns(totalCount);

    const shapeSizeClass =
      totalCount === 1
        ? 'w-44 h-44 sm:w-56 sm:h-56 xl:w-64 xl:h-64'
        : totalCount <= 4
          ? 'w-20 h-20 sm:w-32 sm:h-32 xl:w-40 xl:h-40'
          : totalCount <= 10
            ? 'w-14 h-14 sm:w-22 sm:h-22 xl:w-26 xl:h-26'
            : 'w-11 h-11 sm:w-16 sm:h-16 xl:w-18 xl:h-18';

    const renderGroup = (groupLen: number, offset: number) => (
      <div
        className="w-full grid gap-3 sm:gap-4 justify-items-center items-center content-center"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: groupLen }, (_, idx) => {
          const num = offset + idx + 1;
          const isCounted = num <= countedUpTo;
          return (
            <div key={num} className="relative flex items-center justify-center">
              <ShapeGraphic
                shape={sh}
                color={col}
                neutralOutline={useNeutral}
                className={`${shapeSizeClass} transition-transform ${isCounted ? 'scale-105' : ''}`}
              />
              {isCounted && (
                <span className="absolute -top-2 -right-2 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-emerald-600 border-2 border-white text-white font-black text-sm sm:text-base flex items-center justify-center shadow-lg tabular-nums">
                  {num}
                </span>
              )}
            </div>
          );
        })}
      </div>
    );

    return (
      <div
        className="flex-1 w-full max-w-5xl rounded-3xl bg-slate-100 border-4 border-slate-300 p-4 sm:p-6 flex flex-col justify-center gap-4 min-h-[240px] shadow-inner cursor-pointer"
        onClick={handleTapCountAlong}
        title={t('Tap to count along 1, 2, 3...', 'タップして順番に数える')}
      >
        {renderGroup(firstTen, 0)}
        {secondTen > 0 && (
          <div className="pt-4 border-t-2 border-dashed border-slate-300">
            {renderGroup(secondTen, 10)}
          </div>
        )}
      </div>
    );
  };

  // --- Main Stage Content ---
  const renderStageBody = () => {
    // STAGE 1: REVIEW
    if (activeStage === 'review') {
      if (reviewTab === 'colors') {
        if (selectedColor) {
          const meta = getColorMeta(selectedColor);
          return (
            <div className="flex-1 w-full flex flex-col items-center justify-center gap-6">
              <button
                type="button"
                onClick={() => speakWord(selectedColor, true)}
                className="p-6 rounded-3xl bg-slate-100 border-4 border-slate-300 shadow-2xl cursor-pointer transition hover:scale-105"
              >
                <div
                  className="w-56 h-56 sm:w-68 sm:h-68 rounded-2xl border-4"
                  style={{
                    background:
                      selectedColor === 'gold'
                        ? 'linear-gradient(135deg, #FDE68A 0%, #F59E0B 45%, #D97706 75%, #92400E 100%)'
                        : meta.fill,
                    borderColor: meta.stroke,
                  }}
                />
              </button>
              <p className="font-black text-6xl sm:text-8xl text-white tracking-tight">
                {hideWords ? '???' : meta.label}
              </p>
            </div>
          );
        }

        return (
          <div className="flex-1 w-full flex flex-col justify-center gap-3">
            <h2 className="text-center text-xl sm:text-2xl font-black text-slate-200">
              {t(
                'Tap a color to spotlight & say it!',
                <><ruby>色<rt>いろ</rt></ruby>をタップして<ruby>発音<rt>はつおん</rt></ruby>しよう！</>
              )}
            </h2>
            <div className="flex-1 grid grid-cols-3 sm:grid-cols-4 gap-3 sm:gap-4 max-w-5xl w-full mx-auto">
              {COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setSelectedColor(c.id);
                    speakWord(c.id);
                  }}
                  className="group flex flex-col items-center justify-center gap-2 p-3 rounded-2xl bg-slate-100 border-2 border-slate-300 hover:border-blue-500 transition cursor-pointer"
                >
                  <span
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-4 transition-transform group-hover:scale-105"
                    style={{
                      background:
                        c.id === 'gold'
                          ? 'linear-gradient(135deg, #FDE68A 0%, #F59E0B 45%, #D97706 75%, #92400E 100%)'
                          : c.fill,
                      borderColor: c.stroke,
                    }}
                  />
                  <span className="text-xl sm:text-2xl font-black text-slate-900">
                    {hideWords ? '—' : c.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        );
      }

      if (reviewTab === 'shapes') {
        if (selectedShape) {
          const meta = getShapeMeta(selectedShape);
          return (
            <div className="flex-1 w-full flex flex-col items-center justify-center gap-6">
              <button
                type="button"
                onClick={() => speakWord(selectedShape, true)}
                className="p-8 rounded-3xl bg-slate-100 border-4 border-slate-300 shadow-2xl cursor-pointer transition hover:scale-105"
              >
                <ShapeGraphic shape={selectedShape} color="blue" className="w-56 h-56 sm:w-68 sm:h-68" />
              </button>
              <p className="font-black text-6xl sm:text-8xl text-white capitalize tracking-tight">
                {hideWords ? '???' : meta.singular}
              </p>
            </div>
          );
        }

        return (
          <div className="flex-1 w-full flex flex-col justify-center gap-3">
            <h2 className="text-center text-xl sm:text-2xl font-black text-slate-200">
              {t(
                'Tap a shape to spotlight & say it!',
                <><ruby>形<rt>かたち</rt></ruby>をタップして<ruby>発音<rt>はつおん</rt></ruby>しよう！</>
              )}
            </h2>
            <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 max-w-5xl w-full mx-auto">
              {SHAPES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setSelectedShape(s.id);
                    speakWord(s.singular);
                  }}
                  className="group flex flex-col items-center justify-center gap-2 p-3 rounded-2xl bg-slate-100 border-2 border-slate-300 hover:border-blue-500 transition cursor-pointer"
                >
                  <ShapeGraphic
                    shape={s.id}
                    color="blue"
                    className="w-20 h-20 sm:w-28 sm:h-28 transition-transform group-hover:scale-105"
                  />
                  <span className="text-xl sm:text-2xl font-black text-slate-900 capitalize">
                    {hideWords ? '—' : s.singular}
                  </span>
                </button>
              ))}
            </div>
          </div>
        );
      }

      // What's Missing? 3-Step Curtain Game (Hide 1 or Hide 2, shuffles behind curtain)
      const hiddenIndexSet = new Set(missingGame.hiddenIndices);
      return (
        <div className="flex-1 w-full flex flex-col justify-center gap-3 relative">
          <div className="text-center">
            <h2 className="text-2xl sm:text-3xl font-black text-white">
              {missingGame.phase === 'memorize' &&
                t('Look & Remember!', <>よく見て<ruby>覚<rt>おぼ</rt></ruby>えてね！</>)}
              {missingGame.phase === 'curtain' &&
                t('Close Your Eyes!', <>目をとじて！</>)}
              {missingGame.phase === 'guess' &&
                t(
                  hideCount === 2 ? 'Open Your Eyes! What 2 are missing?' : 'Open Your Eyes! What is missing?',
                  <>目をあけて！<ruby>何<rt>なに</rt></ruby>が<ruby>消<rt>き</rt></ruby>えた？</>
                )}
              {missingGame.phase === 'revealed' && (
                <span className="text-emerald-400">
                  {formatMissingReveal(missingGame.hiddenItems, missingPool)}
                </span>
              )}
            </h2>
          </div>

          {missingGame.phase === 'curtain' ? (
            <div
              onClick={openEyesGuess}
              className="flex-1 w-full max-w-4xl mx-auto rounded-3xl bg-gradient-to-br from-indigo-900 via-slate-900 to-purple-900 border-4 border-amber-400 flex flex-col items-center justify-center gap-4 p-8 cursor-pointer shadow-2xl"
            >
              <Moon className="w-24 h-24 sm:w-32 sm:h-32 text-amber-300 animate-pulse" />
              <p className="text-4xl sm:text-6xl font-black text-white text-center">
                {t('Close Your Eyes!', '目をとじて！')}
              </p>
              <p className="text-base sm:text-xl font-bold text-amber-200">
                {t(
                  'Tap "Open Your Eyes!" when ready',
                  <><ruby>準備<rt>じゅんび</rt></ruby>ができたら「目をあけて！」をタップ</>
                )}
              </p>
            </div>
          ) : (
            <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 max-w-5xl w-full mx-auto">
              {missingGame.items.map((item, idx) => {
                const isHiddenSlot = hiddenIndexSet.has(idx) && missingGame.phase === 'guess';
                const isJustRevealed = hiddenIndexSet.has(idx) && missingGame.phase === 'revealed';

                if (isHiddenSlot) {
                  return (
                    <button
                      key={`hidden-${idx}`}
                      type="button"
                      onClick={revealMissingAnswer}
                      className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border-4 border-dashed border-amber-400 bg-amber-500/15 hover:bg-amber-500/25 cursor-pointer transition"
                    >
                      <HelpCircle className="w-16 h-16 sm:w-20 sm:h-20 text-amber-400" />
                      <span className="text-2xl font-black text-amber-300">
                        {t('Missing!', 'どこ？')}
                      </span>
                    </button>
                  );
                }

                if (missingPool === 'shapes') {
                  const sId = item as ShapeId;
                  return (
                    <div
                      key={sId}
                      className={`flex flex-col items-center justify-center gap-2 p-3 rounded-2xl border-4 ${
                        isJustRevealed
                          ? 'border-emerald-400 bg-emerald-50 shadow-xl scale-[1.02]'
                          : 'border-slate-300 bg-slate-100'
                      }`}
                    >
                      <ShapeGraphic shape={sId} color="blue" className="w-20 h-20 sm:w-28 sm:h-28" />
                      <span className="text-xl sm:text-2xl font-black text-slate-900 capitalize">
                        {hideWords && !isJustRevealed ? '—' : sId}
                      </span>
                    </div>
                  );
                }

                const cMeta = getColorMeta(item as ColorId);
                return (
                  <div
                    key={cMeta.id}
                    className={`flex flex-col items-center justify-center gap-2 p-3 rounded-2xl border-4 ${
                      isJustRevealed
                        ? 'border-emerald-400 bg-emerald-50 shadow-xl scale-[1.02]'
                        : 'border-slate-300 bg-slate-100'
                    }`}
                  >
                    <span
                      className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-4"
                      style={{
                        background:
                          cMeta.id === 'gold'
                            ? 'linear-gradient(135deg, #FDE68A 0%, #F59E0B 45%, #D97706 75%, #92400E 100%)'
                            : cMeta.fill,
                        borderColor: cMeta.stroke,
                      }}
                    />
                    <span className="text-xl sm:text-2xl font-black text-slate-900">
                      {hideWords && !isJustRevealed ? '—' : cMeta.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    // STAGE 2: NUMBERS
    if (activeStage === 'numbers') {
      const firstTen = Math.min(safeNumCount, 10);
      const secondTen = Math.max(0, safeNumCount - 10);

      const renderDot = (num: number) => {
        const isMilestone = num % 5 === 0;
        return (
          <div
            key={num}
            className={`relative w-11 h-11 sm:w-14 sm:h-14 xl:w-16 xl:h-16 rounded-full flex items-center justify-center font-black text-xl sm:text-2xl tabular-nums transition-transform ${
              isMilestone
                ? 'bg-amber-400 border-4 border-amber-200 text-slate-950 shadow-lg scale-105'
                : 'bg-blue-600 border-4 border-blue-400 text-white'
            }`}
          >
            {num}
            {isMilestone && (
              <Star
                size={14}
                className="absolute -top-2 -right-2 text-amber-300 fill-amber-300 drop-shadow"
              />
            )}
          </div>
        );
      };

      return (
        <div className="flex-1 w-full flex flex-col items-center justify-center gap-3 sm:gap-4 min-h-0">
          <div className="flex flex-wrap items-baseline justify-center gap-5 sm:gap-8">
            <span className="text-7xl sm:text-8xl xl:text-9xl font-black text-sky-400 tabular-nums leading-none">
              {safeNumCount}
            </span>
            <span className="text-4xl sm:text-6xl xl:text-7xl font-black text-white">
              {hideWords ? '???' : getNumberWord(safeNumCount)}
            </span>
          </div>

          <div className="w-full max-w-3xl p-4 sm:p-5 rounded-3xl bg-slate-900/90 border-2 border-slate-700 space-y-3">
            <div className="grid grid-cols-5 gap-2.5 sm:gap-3.5 justify-items-center">
              {Array.from({ length: firstTen }, (_, i) => renderDot(i + 1))}
            </div>
            {secondTen > 0 && (
              <div className="pt-3 border-t border-slate-700/80 grid grid-cols-5 gap-2.5 sm:gap-3.5 justify-items-center">
                {Array.from({ length: secondTen }, (_, i) => renderDot(i + 11))}
              </div>
            )}
          </div>

          <p className="text-sm font-bold text-slate-400">
            {t(
              'Clap together on the gold stars (5, 10, 15, 20)!',
              <>ゴールドの<ruby>星<rt>ほし</rt></ruby>（5・10・15・20）でみんなで<ruby>拍手<rt>はくしゅ</rt></ruby>！</>
            )}
          </p>
        </div>
      );
    }

    // STAGE 3 & 4: LAYERING (Builder / See→Say Quiz / Hear→Box Listen & Reveal)
    const useNeutral = layerMode === 'count-shape' && neutralStage3Shapes;

    return (
      <div className="flex-1 w-full flex flex-col items-center justify-between gap-3 py-1">
        <div className="text-center">
          <h2 className="text-xl sm:text-2xl font-black text-slate-200">
            {layerActivity === 'builder' && t('Say it together!', 'みんなで言ってみよう！')}
            {layerActivity === 'quiz' &&
              (quizRevealed
                ? t('Great job!', 'よくできました！')
                : layerMode === 'count-shape'
                  ? t('How many? What shape?', <>いくつ？どんな<ruby>形<rt>かたち</rt></ruby>？</>)
                  : t(
                      'How many? What color? What shape?',
                      <>いくつ？<ruby>何色<rt>なにいろ</rt></ruby>？どんな<ruby>形<rt>かたち</rt></ruby>？</>
                    ))}
            {layerActivity === 'listen' &&
              (listenRevealed
                ? t('Did you guess right?', 'あってたかな？')
                : t(
                    'Listen carefully! What is inside the mystery box?',
                    <>よく聞いてね！ボックスの<ruby>中<rt>なか</rt></ruby>はなに？</>
                  ))}
          </h2>
        </div>

        {/* Either Mystery Box (Listen Mode hidden) OR High-Contrast 10-Frame Shape Grid */}
        {layerActivity === 'listen' && !listenRevealed ? (
          <button
            type="button"
            onClick={revealListenAnswer}
            className="flex-1 w-full max-w-4xl rounded-3xl bg-gradient-to-br from-violet-900 via-indigo-950 to-slate-900 border-4 border-violet-400 flex flex-col items-center justify-center gap-4 p-8 cursor-pointer shadow-2xl hover:border-amber-400 transition"
          >
            <Gift className="w-24 h-24 sm:w-32 sm:h-32 text-amber-300 animate-bounce" />
            <p className="text-3xl sm:text-5xl font-black text-white text-center">
              {t('Tap to Open Mystery Box!', 'タップしてボックスをあけよう！')}
            </p>
            <p className="text-base sm:text-lg font-bold text-violet-200">
              {t(
                'Hold up fingers or whisper the answer first!',
                <><ruby>指<rt>ゆび</rt></ruby>で<ruby>数<rt>かず</rt></ruby>を表してからオープンしよう！</>
              )}
            </p>
          </button>
        ) : (
          renderShapeTenFrames(activeLayerCount, activeLayerShape, activeLayerColor, useNeutral)
        )}

        {/* Giant Phrase / Quiz Choices */}
        <div className="w-full max-w-4xl text-center space-y-2.5">
          {layerActivity === 'builder' && (
            <p className="text-4xl sm:text-6xl xl:text-7xl font-black tracking-tight">
              {hideWords ? (
                <span className="text-amber-300">
                  {t('Say it out loud!', <><ruby>声<rt>こえ</rt></ruby>に出して言ってみよう！</>)}
                </span>
              ) : (
                renderHighlightedPhrase(
                  activeLayerCount,
                  activeLayerColor,
                  activeLayerShape,
                  layerMode === 'count-color-shape'
                )
              )}
            </p>
          )}

          {layerActivity === 'listen' && (
            <p className="text-4xl sm:text-6xl xl:text-7xl font-black tracking-tight">
              {listenRevealed ? (
                renderHighlightedPhrase(
                  challenge.count,
                  challenge.color,
                  challenge.shape,
                  layerMode === 'count-color-shape',
                  true
                )
              ) : (
                <span className="text-violet-300 text-3xl sm:text-4xl">
                  {t('🔊 Listen first!', '🔊 まずは音を聞いてね！')}
                </span>
              )}
            </p>
          )}

          {layerActivity === 'quiz' &&
            (quizRevealed ? (
              <p className="text-4xl sm:text-6xl xl:text-7xl font-black tracking-tight">
                {renderHighlightedPhrase(
                  challenge.count,
                  challenge.color,
                  challenge.shape,
                  layerMode === 'count-color-shape',
                  true
                )}
              </p>
            ) : (
              <div className="space-y-2.5">
                <p className="text-4xl sm:text-5xl font-black text-slate-400">? ? ?</p>
                {!hideWords && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                    {challenge.options.map((opt) => {
                      const isCorrect = opt === challenge.phrase;
                      const isSelected = selectedChoice === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            setSelectedChoice(opt);
                            if (isCorrect) {
                              revealQuizAnswer();
                            } else if (!isMuted) {
                              soundEffects.playIncorrect();
                            }
                          }}
                          className={`h-13 px-5 rounded-2xl border-2 text-lg font-black flex items-center justify-between cursor-pointer transition ${
                            isSelected && !isCorrect
                              ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                              : isSelected && isCorrect
                                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                : 'bg-slate-900 border-slate-700 text-white hover:border-blue-400'
                          }`}
                        >
                          <span>{opt}</span>
                          {isSelected && isCorrect && <Check size={20} className="text-emerald-400" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
        </div>
      </div>
    );
  };

  return (
    <>
      <CinemaStageLayout
        sidebarWidth="compact"
        onExit={onExit}
        title={t('Eigo Step', 'Eigo Step')}
        badge={
          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500 text-slate-950">
            STREAM A
          </span>
        }
        onOpenSettings={() => setIsSettingsOpen(true)}
        sidebar={sidebarContent}
        stageAction={renderStageAction()}
      >
        <div className="w-full flex-1 flex flex-col min-h-0 gap-2">
          {/* Compact Top Horizontal 4-Stage Lesson Stepper (keeps sidebar zero-scroll) */}
          <div
            role="tablist"
            aria-label={t('Lesson Steps', '授業ステップ')}
            className="w-full max-w-4xl mx-auto grid grid-cols-4 gap-1.5 p-1 rounded-2xl bg-slate-900/90 border border-slate-800 shrink-0"
          >
            {(
              [
                { id: 'review', en: '1. Review', ja: <>1. <ruby>色<rt>いろ</rt></ruby>と<ruby>形<rt>かたち</rt></ruby></> },
                { id: 'numbers', en: '2. Numbers', ja: <>2. <ruby>数<rt>かず</rt></ruby></> },
                { id: 'count-shape', en: '3. Count + Shape', ja: <>3. <ruby>数<rt>かず</rt></ruby>＋<ruby>形<rt>かたち</rt></ruby></> },
                { id: 'full-combo', en: '4. Full Combo', ja: <>4. フルコンボ</> },
              ] as const
            ).map((st) => {
              const isActive = activeStage === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveStage(st.id)}
                  className={`h-10 px-2 rounded-xl text-xs sm:text-sm font-black truncate transition cursor-pointer ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-md'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {language === 'ja' ? st.ja : st.en}
                </button>
              );
            })}
          </div>

          {renderStageBody()}
        </div>
      </CinemaStageLayout>

      <EigoStepSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        maxCount={maxCount}
        onChangeMaxCount={setMaxCount}
        hideWords={hideWords}
        onToggleHideWords={() => setHideWords((prev) => !prev)}
        speechEnabled={speechEnabled}
        onToggleSpeech={() => setSpeechEnabled((prev) => !prev)}
        neutralStage3Shapes={neutralStage3Shapes}
        onToggleNeutralStage3Shapes={() => setNeutralStage3Shapes((prev) => !prev)}
      />

      <EigoStepInstructionsModal
        isOpen={isInstructionsOpen}
        onClose={() => setIsInstructionsOpen(false)}
      />
    </>
  );
};
