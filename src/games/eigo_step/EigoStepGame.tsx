import React, { useState, useEffect, useCallback } from 'react';
import confetti from 'canvas-confetti';
import { CinemaStageLayout } from '@/components/common/CinemaStageLayout';
import { useLanguage } from '@/context/LanguageContext';
import { useAudio } from '@/context/AudioContext';
import { speechService } from '@/services/speechService';
import { soundEffects } from '@/services/soundEffects';
import {
  COLORS,
  ColorId,
  ColorMeta,
  EigoStepTab,
  MissingRound,
  SHAPES,
  ShapeId,
  clampCount,
  createMissingRound,
  formatComboPhrase,
  formatMissingReveal,
  formatShapePhrase,
  generateRandomCombo,
  getColorMeta,
  getNumberWord,
  getRecommendedGridColumns,
  getShapeMeta,
} from './lessonEngine';
import { ShapeGraphic } from './ShapeGraphic';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  HelpCircle,
  Minus,
  Palette,
  Plus,
  RotateCcw,
  Shuffle,
  Star,
  Volume2,
} from 'lucide-react';

interface EigoStepGameProps {
  onExit?: () => void;
}

const GOLD_GRADIENT =
  'linear-gradient(135deg, #FDE68A 0%, #F59E0B 45%, #D97706 75%, #92400E 100%)';

const getSwatchBackground = (color: ColorMeta) =>
  color.id === 'gold' ? GOLD_GRADIENT : color.fill;

const COMBO_MAX_COUNT = 10;

export const EigoStepGame: React.FC<EigoStepGameProps> = ({ onExit }) => {
  const { t, language } = useLanguage();
  const { isMuted } = useAudio();

  // Flat 4-tab navigation
  const [activeTab, setActiveTab] = useState<EigoStepTab>('colors');

  // Colors & Shapes spotlight + 1-click What's Missing?
  const [selectedColor, setSelectedColor] = useState<ColorId | null>(null);
  const [selectedShape, setSelectedShape] = useState<ShapeId | null>(null);
  const [missingRound, setMissingRound] = useState<MissingRound<string> | null>(null);

  // Numbers (1-20)
  const [numCount, setNumCount] = useState<number>(1);

  // Combo (unified Number + [Color] + Shape)
  const [includeColor, setIncludeColor] = useState<boolean>(true);
  const [comboCount, setComboCount] = useState<number>(3);
  const [comboColor, setComboColor] = useState<ColorId>('yellow');
  const [comboShape, setComboShape] = useState<ShapeId>('star');
  const [comboHidden, setComboHidden] = useState<boolean>(false);

  const activeComboPhrase = includeColor
    ? formatComboPhrase(comboCount, comboColor, comboShape)
    : formatShapePhrase(comboCount, comboShape);

  const speakWord = useCallback(
    (text: string) => {
      if (isMuted) return;
      speechService.speak(text, { lang: 'en-US', rate: 0.86, pitch: 1.02 });
    },
    [isMuted]
  );

  const fireCelebration = useCallback((big = false) => {
    try {
      confetti({
        particleCount: big ? 65 : 32,
        spread: big ? 75 : 55,
        origin: { y: 0.7 },
      });
    } catch {
      // Ignore confetti errors in non-DOM environments
    }
  }, []);

  const switchTab = useCallback((nextTab: EigoStepTab) => {
    setActiveTab(nextTab);
    setSelectedColor(null);
    setSelectedShape(null);
    setMissingRound(null);
  }, []);

  // --- Colors & Shapes Handlers ---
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

  const startMissing = useCallback(
    (pool: 'colors' | 'shapes', previousHidden?: string) => {
      const items = pool === 'colors' ? COLORS.map((c) => c.id) : SHAPES.map((s) => s.id);
      setSelectedColor(null);
      setSelectedShape(null);
      if (!isMuted) soundEffects.playCardFlip();
      setMissingRound(createMissingRound(items, Math.random, previousHidden));
    },
    [isMuted]
  );

  const revealMissing = useCallback(() => {
    if (!missingRound || missingRound.revealed) return;
    const pool = activeTab === 'colors' ? 'colors' : 'shapes';
    if (!isMuted) soundEffects.playReveal();
    fireCelebration(false);
    speakWord(formatMissingReveal(missingRound.hiddenItem, pool));
    setMissingRound((prev) => (prev ? { ...prev, revealed: true } : prev));
  }, [activeTab, fireCelebration, isMuted, missingRound, speakWord]);

  // --- Numbers Handlers ---
  const selectNumber = useCallback(
    (n: number) => {
      const next = clampCount(n, 20);
      setNumCount(next);
      if (!isMuted) {
        if (next % 5 === 0) soundEffects.playChime();
        else soundEffects.playTick();
      }
      if (next === 10 || next === 20) {
        fireCelebration(true);
      }
      speakWord(getNumberWord(next));
    },
    [fireCelebration, isMuted, speakWord]
  );

  // --- Combo Handlers ---
  const updateCombo = useCallback(
    (nextCount: number, nextColor: ColorId, nextShape: ShapeId, nextIncludeColor = includeColor) => {
      const safe = clampCount(nextCount, COMBO_MAX_COUNT);
      setComboCount(safe);
      setComboColor(nextColor);
      setComboShape(nextShape);
      setComboHidden(false);
      const phrase = nextIncludeColor
        ? formatComboPhrase(safe, nextColor, nextShape)
        : formatShapePhrase(safe, nextShape);
      speakWord(phrase);
    },
    [includeColor, speakWord]
  );

  const randomizeCombo = useCallback(() => {
    const next = generateRandomCombo(includeColor, COMBO_MAX_COUNT, Math.random, activeComboPhrase);
    setComboCount(next.count);
    setComboColor(next.color);
    setComboShape(next.shape);
    setComboHidden(true);
    if (!isMuted) soundEffects.playCardFlip();
  }, [activeComboPhrase, includeColor, isMuted]);

  const revealCombo = useCallback(() => {
    setComboHidden(false);
    if (!isMuted) soundEffects.playReveal();
    fireCelebration(false);
    speakWord(activeComboPhrase);
  }, [activeComboPhrase, fireCelebration, isMuted, speakWord]);

  // --- Presenter / Keyboard Shortcuts ---
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.key === 'Escape') {
        if (selectedColor || selectedShape || missingRound) {
          e.preventDefault();
          setSelectedColor(null);
          setSelectedShape(null);
          setMissingRound(null);
        }
        return;
      }

      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (activeTab === 'colors') {
          if (missingRound) {
            if (!missingRound.revealed) revealMissing();
            else startMissing('colors', missingRound.hiddenItem);
          } else if (selectedColor) {
            speakWord(selectedColor);
          }
        } else if (activeTab === 'shapes') {
          if (missingRound) {
            if (!missingRound.revealed) revealMissing();
            else startMissing('shapes', missingRound.hiddenItem);
          } else if (selectedShape) {
            speakWord(selectedShape);
          }
        } else if (activeTab === 'numbers') {
          speakWord(getNumberWord(numCount));
        } else if (activeTab === 'combo') {
          if (comboHidden) revealCombo();
          else speakWord(activeComboPhrase);
        }
        return;
      }

      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        if (activeTab === 'colors') {
          if (missingRound) startMissing('colors', missingRound.hiddenItem);
          else if (selectedColor) stepSpotlightColor(1);
        } else if (activeTab === 'shapes') {
          if (missingRound) startMissing('shapes', missingRound.hiddenItem);
          else if (selectedShape) stepSpotlightShape(1);
        } else if (activeTab === 'numbers' && numCount < 20) {
          selectNumber(numCount + 1);
        } else if (activeTab === 'combo') {
          randomizeCombo();
        }
        return;
      }

      if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        if (activeTab === 'colors' && selectedColor) stepSpotlightColor(-1);
        else if (activeTab === 'shapes' && selectedShape) stepSpotlightShape(-1);
        else if (activeTab === 'numbers' && numCount > 1) selectNumber(numCount - 1);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeComboPhrase,
    activeTab,
    comboHidden,
    missingRound,
    numCount,
    randomizeCombo,
    revealCombo,
    revealMissing,
    selectNumber,
    selectedColor,
    selectedShape,
    speakWord,
    startMissing,
    stepSpotlightColor,
    stepSpotlightShape,
  ]);

  // --- Left Sidebar (Minimal, Context-Only) ---
  const sidebarContent = (
    <div className="flex flex-col gap-3 flex-1 min-h-0">
      {(activeTab === 'colors' || activeTab === 'shapes') && (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => {
              setMissingRound(null);
              setSelectedColor(null);
              setSelectedShape(null);
            }}
            aria-pressed={!missingRound}
            className={`w-full h-11 px-3 rounded-xl text-xs font-black border transition cursor-pointer text-left truncate ${
              !missingRound
                ? 'bg-blue-600 border-blue-500 text-white shadow'
                : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:bg-slate-800'
            }`}
          >
            {activeTab === 'colors'
              ? t('All 12 Colors', <><ruby>色<rt>いろ</rt></ruby> (12)</>)
              : t('All 8 Shapes', <><ruby>形<rt>かたち</rt></ruby> (8)</>)}
          </button>

          <button
            type="button"
            onClick={() => startMissing(activeTab, missingRound?.hiddenItem)}
            aria-pressed={Boolean(missingRound)}
            className={`w-full h-11 px-3 rounded-xl text-xs font-black border transition cursor-pointer flex items-center gap-2 ${
              missingRound
                ? 'bg-amber-500 border-amber-400 text-slate-950 shadow'
                : 'bg-slate-800/70 border-slate-700 text-slate-200 hover:bg-slate-800'
            }`}
          >
            <HelpCircle size={15} className="shrink-0" />
            <span className="truncate">
              {t("What's Missing?", <><ruby>何<rt>なに</rt></ruby>が<ruby>消<rt>き</rt></ruby>えた？</>)}
            </span>
          </button>
        </div>
      )}

      {activeTab === 'numbers' && (
        <div className="space-y-2">
          <p className="text-[11px] font-black uppercase tracking-wider text-slate-400 px-1">
            {t('Pick a Number (1–20)', <><ruby>数<rt>かず</rt></ruby>をえらぶ (1–20)</>)}
          </p>
          <div className="grid grid-cols-5 gap-1.5">
            {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => selectNumber(n)}
                className={`h-9 rounded-lg text-xs font-black tabular-nums cursor-pointer transition ${
                  numCount === n
                    ? 'bg-blue-600 text-white shadow'
                    : n % 5 === 0
                      ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'combo' && (
        <div className="space-y-3">
          {/* Color ON/OFF toggle (replaces separate Stage 3 vs Stage 4) */}
          <button
            type="button"
            onClick={() => {
              const next = !includeColor;
              setIncludeColor(next);
              if (!comboHidden) {
                const phrase = next
                  ? formatComboPhrase(comboCount, comboColor, comboShape)
                  : formatShapePhrase(comboCount, comboShape);
                speakWord(phrase);
              }
            }}
            aria-pressed={includeColor}
            className={`w-full h-11 px-3 rounded-xl text-xs font-black border flex items-center justify-between cursor-pointer transition ${
              includeColor
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <span className="flex items-center gap-2 truncate">
              <Palette size={15} className="shrink-0" />
              <span className="truncate">{t('Include Color', <><ruby>色<rt>いろ</rt></ruby>を入れる</>)}</span>
            </span>
            <span className="shrink-0">{includeColor ? 'ON' : 'OFF'}</span>
          </button>

          {/* Number Picker (1-10) */}
          <div className="space-y-1">
            <p className="text-[11px] font-black uppercase tracking-wider text-slate-400 px-1">
              {t('Number', <><ruby>数<rt>かず</rt></ruby></>)}
            </p>
            <div className="grid grid-cols-5 gap-1">
              {Array.from({ length: COMBO_MAX_COUNT }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => updateCombo(n, comboColor, comboShape)}
                  className={`h-8 rounded-lg text-xs font-black tabular-nums cursor-pointer transition ${
                    comboCount === n
                      ? 'bg-blue-600 text-white shadow'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          {/* Color Swatches (only when Include Color is ON) */}
          {includeColor && (
            <div className="space-y-1">
              <p className="text-[11px] font-black uppercase tracking-wider text-slate-400 px-1">
                {t('Color', <><ruby>色<rt>いろ</rt></ruby></>)}
              </p>
              <div className="grid grid-cols-6 gap-1.5">
                {COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => updateCombo(comboCount, c.id, comboShape)}
                    title={c.label}
                    aria-label={c.label}
                    className={`h-7 rounded-md border-2 cursor-pointer transition ${
                      comboColor === c.id
                        ? 'border-white scale-110 shadow-md'
                        : 'border-slate-700 opacity-85 hover:opacity-100'
                    }`}
                    style={{ background: getSwatchBackground(c) }}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Shape Picker */}
          <div className="space-y-1">
            <p className="text-[11px] font-black uppercase tracking-wider text-slate-400 px-1">
              {t('Shape', <><ruby>形<rt>かたち</rt></ruby></>)}
            </p>
            <div className="grid grid-cols-2 gap-1">
              {SHAPES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => updateCombo(comboCount, comboColor, s.id)}
                  className={`h-8 px-2 rounded-lg text-xs font-bold capitalize text-left truncate cursor-pointer transition ${
                    comboShape === s.id
                      ? 'bg-blue-600 text-white shadow'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {s.singular}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );

  // --- Bottom Action Bar ---
  const renderStageAction = () => {
    if ((activeTab === 'colors' || activeTab === 'shapes') && missingRound) {
      return (
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {!missingRound.revealed ? (
            <button
              type="button"
              onClick={revealMissing}
              className="h-13 px-8 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-black text-base flex items-center gap-2 cursor-pointer shadow-lg"
            >
              <Eye size={20} />
              <span>{t('Reveal Answer', 'こたえを見る')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => startMissing(activeTab, missingRound.hiddenItem)}
              className="h-13 px-8 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-base flex items-center gap-2 cursor-pointer shadow-lg"
            >
              <RotateCcw size={20} />
              <span>{t('Next Round', 'もう一回')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setMissingRound(null)}
            className="h-13 px-5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm cursor-pointer"
          >
            {t('Back', 'もどる')}
          </button>
        </div>
      );
    }

    if (activeTab === 'colors' && selectedColor) {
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
            onClick={() => speakWord(selectedColor)}
            className="h-13 px-7 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-black text-base flex items-center gap-2 cursor-pointer shadow-lg"
          >
            <Volume2 size={20} />
            <span>{t('Speak', '発音する')}</span>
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
            {t('Show All', 'すべて表示')}
          </button>
        </div>
      );
    }

    if (activeTab === 'shapes' && selectedShape) {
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
            onClick={() => speakWord(selectedShape)}
            className="h-13 px-7 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-black text-base flex items-center gap-2 cursor-pointer shadow-lg"
          >
            <Volume2 size={20} />
            <span>{t('Speak', '発音する')}</span>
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
            {t('Show All', 'すべて表示')}
          </button>
        </div>
      );
    }

    if (activeTab === 'numbers') {
      return (
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => selectNumber(numCount - 1)}
            disabled={numCount <= 1}
            aria-label={t('Count down', 'へらす')}
            className="h-13 w-13 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center disabled:opacity-40 cursor-pointer"
          >
            <Minus size={22} />
          </button>
          <button
            type="button"
            onClick={() => speakWord(getNumberWord(numCount))}
            className="h-13 px-7 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-black text-base flex items-center gap-2 cursor-pointer border border-slate-700"
          >
            <Volume2 size={20} className="text-sky-400" />
            <span>{t('Speak', '発音する')}</span>
          </button>
          <button
            type="button"
            onClick={() => selectNumber(numCount + 1)}
            disabled={numCount >= 20}
            className="h-13 px-7 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-black text-base flex items-center gap-2 disabled:opacity-40 cursor-pointer shadow-lg"
          >
            <Plus size={20} />
            <span>{t('Count Up (+1)', 'つぎ (+1)')}</span>
          </button>
        </div>
      );
    }

    if (activeTab === 'combo') {
      return (
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {comboHidden ? (
            <button
              type="button"
              onClick={revealCombo}
              className="h-13 px-7 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-black text-base flex items-center gap-2 cursor-pointer shadow-lg"
            >
              <Eye size={20} />
              <span>{t('Reveal', 'こたえを見る')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setComboHidden(true)}
              className="h-13 px-6 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-black text-base flex items-center gap-2 cursor-pointer border border-slate-700"
            >
              <EyeOff size={18} />
              <span>{t('Hide', 'かくす')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => speakWord(activeComboPhrase)}
            className="h-13 px-6 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-black text-base flex items-center gap-2 cursor-pointer border border-slate-700"
          >
            <Volume2 size={20} className="text-sky-400" />
            <span>{t('Speak', '発音する')}</span>
          </button>

          <button
            type="button"
            onClick={randomizeCombo}
            className="h-13 px-7 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-base flex items-center gap-2 cursor-pointer shadow-lg"
          >
            <Shuffle size={18} />
            <span>{t('Random', 'ランダム')}</span>
          </button>
        </div>
      );
    }

    return null;
  };

  // --- Main Stage Content ---
  const renderStageBody = () => {
    // WHAT'S MISSING? (for Colors or Shapes)
    if ((activeTab === 'colors' || activeTab === 'shapes') && missingRound) {
      return (
        <div className="flex-1 w-full flex flex-col justify-center gap-3 min-h-0">
          <h2 className="text-center text-2xl sm:text-3xl font-black text-white">
            {missingRound.revealed ? (
              <span className="text-emerald-400">
                {formatMissingReveal(missingRound.hiddenItem, activeTab)}
              </span>
            ) : (
              t("What's missing?", <><ruby>何<rt>なに</rt></ruby>が<ruby>消<rt>き</rt></ruby>えた？</>)
            )}
          </h2>

          <div
            className={`flex-1 grid gap-3 sm:gap-4 max-w-5xl w-full mx-auto ${
              activeTab === 'colors' ? 'grid-cols-3 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-4'
            }`}
          >
            {missingRound.items.map((item, idx) => {
              const isMissing = idx === missingRound.hiddenIndex;
              if (isMissing && !missingRound.revealed) {
                return (
                  <button
                    key={`hidden-${idx}`}
                    type="button"
                    onClick={revealMissing}
                    className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border-4 border-dashed border-amber-400 bg-amber-500/15 hover:bg-amber-500/25 cursor-pointer transition"
                  >
                    <HelpCircle className="w-16 h-16 sm:w-20 sm:h-20 text-amber-400" />
                    <span className="text-xl sm:text-2xl font-black text-amber-300">
                      {t('Missing!', 'どれ？')}
                    </span>
                  </button>
                );
              }

              const justRevealed = isMissing && missingRound.revealed;

              if (activeTab === 'shapes') {
                const sId = item as ShapeId;
                return (
                  <div
                    key={sId}
                    className={`flex flex-col items-center justify-center gap-2 p-3 rounded-2xl border-4 ${
                      justRevealed
                        ? 'border-emerald-400 bg-emerald-50 shadow-xl scale-[1.03]'
                        : 'border-slate-300 bg-slate-100'
                    }`}
                  >
                    <ShapeGraphic shape={sId} color="blue" className="w-20 h-20 sm:w-28 sm:h-28" />
                    <span className="text-xl sm:text-2xl font-black text-slate-900 capitalize">
                      {sId}
                    </span>
                  </div>
                );
              }

              const cMeta = getColorMeta(item as ColorId);
              return (
                <div
                  key={cMeta.id}
                  className={`flex flex-col items-center justify-center gap-2 p-3 rounded-2xl border-4 ${
                    justRevealed
                      ? 'border-emerald-400 bg-emerald-50 shadow-xl scale-[1.03]'
                      : 'border-slate-300 bg-slate-100'
                  }`}
                >
                  <span
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-4"
                    style={{
                      background: getSwatchBackground(cMeta),
                      borderColor: cMeta.stroke,
                    }}
                  />
                  <span className="text-xl sm:text-2xl font-black text-slate-900">
                    {cMeta.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    // TAB 1: COLORS
    if (activeTab === 'colors') {
      if (selectedColor) {
        const meta = getColorMeta(selectedColor);
        return (
          <div className="flex-1 w-full flex flex-col items-center justify-center gap-6">
            <button
              type="button"
              onClick={() => speakWord(selectedColor)}
              className="p-6 rounded-3xl bg-slate-100 border-4 border-slate-300 shadow-2xl cursor-pointer transition hover:scale-105"
            >
              <div
                className="w-56 h-56 sm:w-68 sm:h-68 rounded-2xl border-4"
                style={{
                  background: getSwatchBackground(meta),
                  borderColor: meta.stroke,
                }}
              />
            </button>
            <p className="font-black text-6xl sm:text-8xl text-white tracking-tight">
              {meta.label}
            </p>
          </div>
        );
      }

      return (
        <div className="flex-1 w-full grid grid-cols-3 sm:grid-cols-4 gap-3 sm:gap-4 max-w-5xl mx-auto py-1">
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
                  background: getSwatchBackground(c),
                  borderColor: c.stroke,
                }}
              />
              <span className="text-xl sm:text-2xl font-black text-slate-900">{c.label}</span>
            </button>
          ))}
        </div>
      );
    }

    // TAB 2: SHAPES
    if (activeTab === 'shapes') {
      if (selectedShape) {
        const meta = getShapeMeta(selectedShape);
        return (
          <div className="flex-1 w-full flex flex-col items-center justify-center gap-6">
            <button
              type="button"
              onClick={() => speakWord(selectedShape)}
              className="p-8 rounded-3xl bg-slate-100 border-4 border-slate-300 shadow-2xl cursor-pointer transition hover:scale-105"
            >
              <ShapeGraphic shape={selectedShape} color="blue" className="w-56 h-56 sm:w-68 sm:h-68" />
            </button>
            <p className="font-black text-6xl sm:text-8xl text-white capitalize tracking-tight">
              {meta.singular}
            </p>
          </div>
        );
      }

      return (
        <div className="flex-1 w-full grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 max-w-5xl mx-auto py-1">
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
                {s.singular}
              </span>
            </button>
          ))}
        </div>
      );
    }

    // TAB 3: NUMBERS (1-20)
    if (activeTab === 'numbers') {
      const firstTen = Math.min(numCount, 10);
      const secondTen = Math.max(0, numCount - 10);

      const renderDot = (num: number) => {
        const isMilestone = num % 5 === 0;
        return (
          <div
            key={num}
            className={`relative w-12 h-12 sm:w-15 sm:h-15 xl:w-16 xl:h-16 rounded-full flex items-center justify-center font-black text-xl sm:text-2xl tabular-nums ${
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
        <div
          className="flex-1 w-full flex flex-col items-center justify-center gap-4 min-h-0 cursor-pointer"
          onClick={() => speakWord(getNumberWord(numCount))}
        >
          <div className="flex flex-wrap items-baseline justify-center gap-5 sm:gap-8">
            <span className="text-7xl sm:text-8xl xl:text-9xl font-black text-sky-400 tabular-nums leading-none">
              {numCount}
            </span>
            <span className="text-4xl sm:text-6xl xl:text-7xl font-black text-white">
              {getNumberWord(numCount)}
            </span>
          </div>

          <div className="w-full max-w-3xl p-4 sm:p-6 rounded-3xl bg-slate-900/90 border-2 border-slate-700 space-y-3">
            <div className="grid grid-cols-5 gap-3 sm:gap-4 justify-items-center">
              {Array.from({ length: firstTen }, (_, i) => renderDot(i + 1))}
            </div>
            {secondTen > 0 && (
              <div className="pt-3 border-t border-slate-700/80 grid grid-cols-5 gap-3 sm:gap-4 justify-items-center">
                {Array.from({ length: secondTen }, (_, i) => renderDot(i + 11))}
              </div>
            )}
          </div>
        </div>
      );
    }

    // TAB 4: COMBO (Number + [Color] + Shape)
    const cols = getRecommendedGridColumns(comboCount);
    const shapeMeta = getShapeMeta(comboShape);
    const isPlural = comboCount > 1;
    const shapeSizeClass =
      comboCount === 1
        ? 'w-44 h-44 sm:w-56 sm:h-56 xl:w-64 xl:h-64'
        : comboCount <= 4
          ? 'w-24 h-24 sm:w-34 sm:h-34 xl:w-40 xl:h-40'
          : 'w-16 h-16 sm:w-24 sm:h-24 xl:w-28 xl:h-28';

    return (
      <div className="flex-1 w-full flex flex-col items-center justify-between gap-4 py-1 min-h-0">
        <div
          onClick={() => (comboHidden ? revealCombo() : speakWord(activeComboPhrase))}
          className="flex-1 w-full max-w-5xl rounded-3xl bg-slate-100 border-4 border-slate-300 p-5 sm:p-7 flex items-center justify-center min-h-[240px] shadow-inner cursor-pointer"
        >
          <div
            className="w-full grid gap-4 sm:gap-5 justify-items-center items-center content-center"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: comboCount }, (_, idx) => (
              <ShapeGraphic
                key={idx}
                shape={comboShape}
                color={comboColor}
                neutralOutline={!includeColor}
                className={shapeSizeClass}
              />
            ))}
          </div>
        </div>

        <p className="text-4xl sm:text-6xl xl:text-7xl font-black tracking-tight text-center min-h-[1.2em]">
          {comboHidden ? (
            <span className="text-slate-400">? ? ?</span>
          ) : (
            <span className="inline-flex flex-wrap items-baseline justify-center gap-x-3 sm:gap-x-4">
              <span className="text-sky-400">{getNumberWord(comboCount)}</span>
              {includeColor && <span className="text-amber-300">{comboColor}</span>}
              <span className="text-white">
                {shapeMeta.singular}
                {isPlural && (
                  <span className="text-amber-400 underline decoration-4 underline-offset-8">s</span>
                )}
              </span>
            </span>
          )}
        </p>
      </div>
    );
  };

  return (
    <CinemaStageLayout
      sidebarWidth="compact"
      onExit={onExit}
      title={t('Eigo Step', 'Eigo Step')}
      badge={
        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500 text-slate-950">
          STREAM A
        </span>
      }
      sidebar={sidebarContent}
      stageAction={renderStageAction()}
    >
      <div className="w-full flex-1 flex flex-col min-h-0 gap-3">
        {/* Flat 4-Tab Bar */}
        <div
          role="tablist"
          aria-label={t('Eigo Step Boards', 'ボード切替')}
          className="w-full max-w-4xl mx-auto grid grid-cols-4 gap-1.5 p-1 rounded-2xl bg-slate-900/90 border border-slate-800 shrink-0"
        >
          {(
            [
              { id: 'colors', en: 'Colors', ja: <ruby>色<rt>いろ</rt></ruby> },
              { id: 'shapes', en: 'Shapes', ja: <ruby>形<rt>かたち</rt></ruby> },
              { id: 'numbers', en: 'Numbers', ja: <ruby>数<rt>かず</rt></ruby> },
              { id: 'combo', en: 'Combo', ja: 'コンボ' },
            ] as const
          ).map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => switchTab(tab.id)}
                className={`h-10 px-2 rounded-xl text-xs sm:text-sm font-black truncate transition cursor-pointer ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                {language === 'ja' ? tab.ja : tab.en}
              </button>
            );
          })}
        </div>

        {renderStageBody()}
      </div>
    </CinemaStageLayout>
  );
};
