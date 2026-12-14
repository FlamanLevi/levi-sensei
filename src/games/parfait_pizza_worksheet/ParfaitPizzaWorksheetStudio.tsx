import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Printer,
  FileText,
  Layers,
  IceCream,
  Pizza,
  Info,
  Sparkles,
  Check,
  Palette,
  BookOpen,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { soundEffects } from '@/services/soundEffects';
import { ParfaitPizzaWorksheetPage } from './ParfaitPizzaWorksheetPage';
import {
  DEFAULT_WORKSHEET_OPTIONS,
  type JapaneseNotation,
  type ParfaitPizzaWorksheetOptions,
  type PresentationScriptMode,
  type PrintInkTheme,
  type QuantityInputStyle,
  type WorksheetDishSide,
  type WorksheetSideMode,
} from './types';

const MM_TO_PX = 96 / 25.4;
const A4_LANDSCAPE_W_PX = 297 * MM_TO_PX;
const A4_LANDSCAPE_H_PX = 210 * MM_TO_PX;

interface ParfaitPizzaWorksheetStudioProps {
  onExit?: () => void;
}

export const ParfaitPizzaWorksheetStudio: React.FC<ParfaitPizzaWorksheetStudioProps> = () => {
  const { t } = useLanguage();

  const [sideMode, setSideMode] = useState<WorksheetSideMode>(DEFAULT_WORKSHEET_OPTIONS.sideMode);
  const [inkTheme, setInkTheme] = useState<PrintInkTheme>(DEFAULT_WORKSHEET_OPTIONS.inkTheme);
  const [japaneseNotation, setJapaneseNotation] = useState<JapaneseNotation>(
    DEFAULT_WORKSHEET_OPTIONS.japaneseNotation
  );
  const [quantityStyle, setQuantityStyle] = useState<QuantityInputStyle>(
    DEFAULT_WORKSHEET_OPTIONS.quantityStyle
  );
  const [presentationScriptMode, setPresentationScriptMode] = useState<PresentationScriptMode>(
    DEFAULT_WORKSHEET_OPTIONS.presentationScriptMode
  );
  const [includeIceCreamRow, setIncludeIceCreamRow] = useState<boolean>(
    DEFAULT_WORKSHEET_OPTIONS.includeIceCreamRow
  );
  const [showScriptJaHints, setShowScriptJaHints] = useState<boolean>(
    DEFAULT_WORKSHEET_OPTIONS.showScriptJaHints
  );
  const [classHeaderPreset, setClassHeaderPreset] = useState<string>(
    DEFAULT_WORKSHEET_OPTIONS.classHeaderPreset
  );

  const [previewSide, setPreviewSide] = useState<WorksheetDishSide>('parfait');
  const [showBothStacked, setShowBothStacked] = useState<boolean>(false);

  const previewStageRef = useRef<HTMLDivElement>(null);
  const [previewContainerWidth, setPreviewContainerWidth] = useState<number>(880);

  useEffect(() => {
    const el = previewStageRef.current;
    if (!el) return;
    const updateWidth = () => {
      if (el.clientWidth > 0) {
        setPreviewContainerWidth(el.clientWidth);
      }
    };
    updateWidth();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, [showBothStacked]);

  const pages: WorksheetDishSide[] = useMemo(() => {
    if (sideMode === 'parfait') return ['parfait'];
    if (sideMode === 'pizza') return ['pizza'];
    return ['parfait', 'pizza'];
  }, [sideMode]);

  // Keep previewSide synced if teacher switches to single-side mode
  const effectivePreviewSide: WorksheetDishSide =
    sideMode === 'parfait' ? 'parfait' : sideMode === 'pizza' ? 'pizza' : previewSide;

  const options: ParfaitPizzaWorksheetOptions = useMemo(
    () => ({
      sideMode,
      inkTheme,
      japaneseNotation,
      quantityStyle,
      presentationScriptMode,
      includeIceCreamRow,
      showScriptJaHints,
      classHeaderPreset,
    }),
    [
      sideMode,
      inkTheme,
      japaneseNotation,
      quantityStyle,
      presentationScriptMode,
      includeIceCreamRow,
      showScriptJaHints,
      classHeaderPreset,
    ]
  );

  const availableWidth = Math.max(320, previewContainerWidth - 28);
  const previewScale = Math.min(1, availableWidth / A4_LANDSCAPE_W_PX);
  const scaledW = Math.round(A4_LANDSCAPE_W_PX * previewScale);
  const scaledH = Math.round(A4_LANDSCAPE_H_PX * previewScale);

  const handlePrint = () => {
    soundEffects.playCardFlip();
    window.print();
  };

  return (
    <div className="w-full max-w-[1440px] mx-auto px-3 sm:px-5 py-3 flex flex-col gap-3 print:p-0 print:m-0 print:max-w-none">
      {/* =====================================================================
          SCREEN-ONLY STUDIO CONTROLS & LIVE PREVIEW (Landscape 2-Column)
          ===================================================================== */}
      <div className="print:hidden flex flex-col gap-3">
        {/* Top Action Bar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-2.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1 flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-500 to-amber-500 text-white flex items-center justify-center shadow-sm shrink-0 text-lg">
              🍨
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-slate-100 truncate">
                {t('Parfait & Pizza Order Worksheets', 'パフェ＆ピザ 注文ワークシート作成')}
              </h1>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                {t(
                  "Let's Try! 2 Unit 7 • Duplex A4 Landscape (Front: Parfait / Back: Pizza) for Stream A",
                  'Let’s Try! 2 Unit 7 • A4よこ両面（おもて：パフェ／うら：ピザ）TVビルダー連動'
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-nowrap">
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-sm shadow-md shadow-rose-500/20 flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Printer size={17} />
              <span>
                {sideMode === 'both'
                  ? t('Print Duplex A4 (2 Pages)', 'A4両面で印刷（2ページ）')
                  : t('Print A4 Sheet (1 Page)', 'A4で印刷（1ページ）')}
              </span>
            </button>
          </div>
        </div>

        {/* Main 2-Column Studio Body: Left Controls | Right Live A4 Stage */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT CONTROLS SIDEBAR */}
          <div className="lg:col-span-4 xl:col-span-3 flex flex-col gap-3">
            {/* 1. Sides / Scope */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 shadow-sm flex flex-col gap-2.5">
              <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Layers size={14} className="text-rose-500" />
                <span>{t('Pages to Print', '印刷するページ')}</span>
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {(
                  [
                    {
                      id: 'both',
                      icon: '🔄',
                      en: 'Double-Sided (Parfait + Pizza)',
                      ja: '両面（おもて：パフェ／うら：ピザ）',
                    },
                    {
                      id: 'parfait',
                      icon: '🍨',
                      en: 'Parfait Only (1 Page)',
                      ja: 'パフェのみ（1ページ）',
                    },
                    {
                      id: 'pizza',
                      icon: '🍕',
                      en: 'Pizza Only (1 Page)',
                      ja: 'ピザのみ（1ページ）',
                    },
                  ] as const
                ).map((opt) => {
                  const active = sideMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        soundEffects.playTick();
                        setSideMode(opt.id);
                      }}
                      className={`px-3 py-2 rounded-xl border text-left text-xs font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        active
                          ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-400 text-rose-800 dark:text-rose-200'
                          : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span>{opt.icon}</span>
                        <span className="truncate">{t(opt.en, opt.ja)}</span>
                      </span>
                      {active && <Check size={14} className="text-rose-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {sideMode === 'both' && (
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 px-2.5 py-2 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-1.5 leading-snug">
                  <Info size={14} className="shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    {t(
                      'Duplex tip: Choose "Flip on Short Edge" so the Pizza back prints right-side up!',
                      '両面印刷のコツ：A4よこなので「短辺とじ」を選ぶとうら面が逆さまになりません！'
                    )}
                  </span>
                </div>
              )}
            </div>

            {/* 2. Content & Pedagogical Options */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 shadow-sm flex flex-col gap-3">
              <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Sparkles size={14} className="text-amber-500" />
                <span>{t('Worksheet Options', 'シート設定')}</span>
              </div>

              {/* Quantity Style */}
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t('Quantity Input (Parfait 1–3 / Pizza 1–4)', 'かずの記入方法（パフェ1〜3／ピザ1〜4）')}
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      soundEffects.playTick();
                      setQuantityStyle('circle');
                    }}
                    className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                      quantityStyle === 'circle'
                        ? 'bg-sky-50 dark:bg-sky-950/50 border-sky-400 text-sky-800 dark:text-sky-200'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {t('Circle ①②③④', 'まるをつける ①②③④')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEffects.playTick();
                      setQuantityStyle('blank');
                    }}
                    className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                      quantityStyle === 'blank'
                        ? 'bg-sky-50 dark:bg-sky-950/50 border-sky-400 text-sky-800 dark:text-sky-200'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {t('Write-in [ __ ]', 'かずを書く [ __ ]')}
                  </button>
                </div>
              </div>

              {/* Presentation Script Selector */}
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  {t('TV Show-and-Tell Script', '発表セリフ（テレビ紹介用）')}
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'customer', en: 'Customer (my)', ja: 'じぶん発表（1人称）' },
                      { id: 'both', en: 'Both Roles', ja: '両方（客＋店員）' },
                      { id: 'shop_worker', en: "Shop (___'s)", ja: '店員のみ（3人称）' },
                      { id: 'off', en: 'Off', ja: 'なし' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        soundEffects.playTick();
                        setPresentationScriptMode(opt.id);
                      }}
                      className={`px-2 py-1.5 rounded-xl border text-[11px] font-bold transition-colors cursor-pointer truncate ${
                        presentationScriptMode === opt.id
                          ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-400 text-amber-900 dark:text-amber-200'
                          : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {t(opt.en, opt.ja)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Parfait Ice Cream Row Toggle */}
              <button
                type="button"
                onClick={() => {
                  soundEffects.playTick();
                  setIncludeIceCreamRow((v) => !v);
                }}
                disabled={sideMode === 'pizza'}
                className={`w-full px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  includeIceCreamRow && sideMode !== 'pizza'
                    ? 'bg-pink-50 dark:bg-pink-950/40 border-pink-300 dark:border-pink-800 text-pink-900 dark:text-pink-200'
                    : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-black flex items-center gap-1.5">
                    <IceCream size={14} className="shrink-0" />
                    <span>{t('Ice Cream Flavor Row', 'アイスえらび欄（パフェ）')}</span>
                  </div>
                  <div className="text-[11px] opacity-80">
                    {t('1–3 scoops matching Stream A Step 1', 'TVビルダー1〜3スクープ連動')}
                  </div>
                </div>
                <span
                  className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                    includeIceCreamRow && sideMode !== 'pizza'
                      ? 'bg-pink-600 border-pink-600 text-white'
                      : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600'
                  }`}
                >
                  {includeIceCreamRow && sideMode !== 'pizza' && <Check size={13} />}
                </span>
              </button>

              {/* Optional Japanese Translation Hints Under English Script */}
              <button
                type="button"
                onClick={() => {
                  soundEffects.playTick();
                  setShowScriptJaHints((v) => !v);
                }}
                className={`w-full px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                  showScriptJaHints
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                    : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-black flex items-center gap-1.5">
                    <BookOpen size={14} className="shrink-0" />
                    <span>{t('Script Japanese Hints', 'セリフに日本語ヒント')}</span>
                  </div>
                  <div className="text-[11px] opacity-80">
                    {t('Off = English-only dialogue lines', 'OFF＝英語セリフのみスッキリ表示')}
                  </div>
                </div>
                <span
                  className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                    showScriptJaHints
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600'
                  }`}
                >
                  {showScriptJaHints && <Check size={13} />}
                </span>
              </button>
            </div>

            {/* 3. Notation, Ink & Optional Class Header */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 shadow-sm flex flex-col gap-3">
              <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Palette size={14} className="text-indigo-500" />
                <span>{t('Text & Print Style', '表記・印刷スタイル')}</span>
              </div>

              {/* Japanese Notation */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    soundEffects.playTick();
                    setJapaneseNotation('hiragana');
                  }}
                  className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                    japaneseNotation === 'hiragana'
                      ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-400 text-indigo-800 dark:text-indigo-200'
                      : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t('Hiragana (G4)', 'ひらがな中心')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEffects.playTick();
                    setJapaneseNotation('ruby');
                  }}
                  className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                    japaneseNotation === 'ruby'
                      ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-400 text-indigo-800 dark:text-indigo-200'
                      : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t('Kanji + Ruby', '漢字＋ふりがな')}
                </button>
              </div>

              {/* Ink Mode */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    soundEffects.playTick();
                    setInkTheme('color');
                  }}
                  className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                    inkTheme === 'color'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400 text-emerald-800 dark:text-emerald-200'
                      : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t('Full Color', 'カラー印刷')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEffects.playTick();
                    setInkTheme('bw');
                  }}
                  className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                    inkTheme === 'bw'
                      ? 'bg-slate-800 dark:bg-slate-200 border-slate-900 dark:border-slate-100 text-white dark:text-slate-900'
                      : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t('B&W Ink-Saver', '白黒コピー用')}
                </button>
              </div>

              {/* Optional Class Prefix */}
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="culinary-class-preset"
                  className="text-xs font-bold text-slate-700 dark:text-slate-300"
                >
                  {t('Class Prefix (Optional)', '学年・組（空欄＝手書き用原紙）')}
                </label>
                <input
                  id="culinary-class-preset"
                  type="text"
                  value={classHeaderPreset}
                  onChange={(e) => setClassHeaderPreset(e.target.value)}
                  placeholder={t('Blank = ___ねん ___くみ ___ばん', '空欄 ＝ ＿＿ねん ＿＿くみ ＿＿ばん')}
                  maxLength={16}
                  className="w-full px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-400"
                />
              </div>
            </div>
          </div>

          {/* RIGHT LIVE A4 PREVIEW STAGE */}
          <div
            ref={previewStageRef}
            className="lg:col-span-8 xl:col-span-9 bg-slate-200/80 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-2xl p-3.5 shadow-inner flex flex-col gap-3"
          >
            {/* Preview Switcher Header */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {sideMode === 'both' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        soundEffects.playTick();
                        setShowBothStacked(false);
                        setPreviewSide('parfait');
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-colors cursor-pointer ${
                        !showBothStacked && effectivePreviewSide === 'parfait'
                          ? 'bg-rose-600 text-white shadow-sm'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      <IceCream size={14} />
                      <span>{t('Front: Fruit Parfait', 'おもて：パフェ')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundEffects.playTick();
                        setShowBothStacked(false);
                        setPreviewSide('pizza');
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-colors cursor-pointer ${
                        !showBothStacked && effectivePreviewSide === 'pizza'
                          ? 'bg-emerald-700 text-white shadow-sm'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      <Pizza size={14} />
                      <span>{t('Back: Veggie Pizza', 'うら：ピザ')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundEffects.playTick();
                        setShowBothStacked(true);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-colors cursor-pointer ${
                        showBothStacked
                          ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 shadow-sm'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      <FileText size={14} />
                      <span>{t('Show Both', '両面まとめて表示')}</span>
                    </button>
                  </>
                ) : (
                  <span className="px-3 py-1.5 rounded-xl text-xs font-black bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1.5">
                    {sideMode === 'parfait' ? <IceCream size={14} /> : <Pizza size={14} />}
                    <span>
                      {sideMode === 'parfait'
                        ? t('Fruit Parfait (A4 Landscape)', 'くだものパフェ（A4よこ）')
                        : t('Veggie Pizza (A4 Landscape)', 'やさいピザ（A4よこ）')}
                    </span>
                  </span>
                )}
              </div>

              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                A4 Landscape (297 × 210 mm) · {Math.round(previewScale * 100)}%
              </span>
            </div>

            {/* Scaled A4 Page Preview(s) */}
            <div className="flex flex-col items-center gap-4 overflow-x-hidden">
              {(showBothStacked && sideMode === 'both' ? pages : [effectivePreviewSide]).map(
                (dish, idx, arr) => (
                  <div
                    key={dish}
                    className="relative shrink-0"
                    style={{
                      width: `${scaledW}px`,
                      height: `${scaledH}px`,
                    }}
                  >
                    <div
                      className="origin-top-left"
                      style={{
                        width: `${A4_LANDSCAPE_W_PX}px`,
                        height: `${A4_LANDSCAPE_H_PX}px`,
                        transform: `scale(${previewScale})`,
                      }}
                    >
                      <ParfaitPizzaWorksheetPage
                        dish={dish}
                        options={options}
                        isLastPage={idx === arr.length - 1}
                      />
                    </div>
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Dynamic @page rule for exact A4 Landscape Duplex Print */}
      <style>{`
        @media print {
          @page {
            size: A4 landscape;
            margin: 6mm 8mm;
          }
        }
      `}</style>

      {/* =====================================================================
          PRINT-ONLY WORKSPACE (Rendered strictly when window.print() runs)
          ===================================================================== */}
      <div className="hidden print:block w-full">
        {pages.map((dish, idx) => (
          <ParfaitPizzaWorksheetPage
            key={`print-${dish}`}
            dish={dish}
            options={options}
            isLastPage={idx === pages.length - 1}
          />
        ))}
      </div>
    </div>
  );
};
