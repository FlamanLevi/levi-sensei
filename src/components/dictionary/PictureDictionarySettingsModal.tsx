import React from 'react';
import { X, Type, PenTool, Languages, Volume2, RotateCcw, Check, LayoutGrid } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useAudio } from '../../context/AudioContext';
import { FourLineNotebookGuide } from '../common/FourLineNotebookGuide';
import { RubyText, JapaneseDisplayMode } from '../common/RubyText';
import { AutoFitVocabText } from '../common/AutoFitVocabText';
import { VocabularyItem } from '@data/types';

export type EnglishTextStyle = 'plain' | 'fourLine';
export type CardLayoutStyle = 'strip' | 'floating';
export type CardTextPosition = 'top' | 'bottom';

export interface PictureDictionaryDisplaySettings {
  cardLayoutStyle: CardLayoutStyle;
  cardTextPosition: CardTextPosition;
  autoHideWordOnFlip: boolean;
  englishStyle: EnglishTextStyle;
  handwritingMode: 'solid' | 'trace';
  showKatakana: boolean;
  japaneseMode: JapaneseDisplayMode;
}

export const DEFAULT_DICTIONARY_SETTINGS: PictureDictionaryDisplaySettings = {
  cardLayoutStyle: 'strip',
  cardTextPosition: 'bottom',
  autoHideWordOnFlip: false,
  englishStyle: 'plain',
  handwritingMode: 'solid',
  showKatakana: false,
  japaneseMode: 'furigana'
};

interface PictureDictionarySettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: PictureDictionaryDisplaySettings;
  onChange: (next: PictureDictionaryDisplaySettings) => void;
  previewWord?: VocabularyItem | null;
}

/** Tiny wireframe schematic inside each 2x2 layout matrix cell */
const LayoutMiniDiagram: React.FC<{
  styleMode: CardLayoutStyle;
  position: CardTextPosition;
  active: boolean;
}> = ({ styleMode, position, active }) => {
  const accentBar = active
    ? 'bg-blue-500 dark:bg-blue-400'
    : 'bg-slate-400 dark:bg-slate-500';
  const artTint = active
    ? 'bg-blue-100/90 dark:bg-blue-900/40 border-blue-200 dark:border-blue-800'
    : 'bg-slate-100 dark:bg-slate-700/60 border-slate-200 dark:border-slate-600';

  if (styleMode === 'strip') {
    const bar = (
      <div className="h-3.5 w-full px-1.5 flex items-center justify-between bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 shrink-0">
        <span className={`h-1.5 w-7 rounded-full ${accentBar}`} />
        <span className={`h-1.5 w-3.5 rounded-full opacity-60 ${accentBar}`} />
      </div>
    );
    return (
      <div className={`w-16 h-11 rounded-lg border overflow-hidden flex flex-col shrink-0 ${artTint}`}>
        {position === 'top' && (
          <div className="border-b border-slate-200 dark:border-slate-700">{bar}</div>
        )}
        <div className="flex-1 flex items-center justify-center">
          <span className={`w-4 h-4 rounded-full opacity-45 ${accentBar}`} />
        </div>
        {position === 'bottom' && (
          <div className="border-t border-slate-200 dark:border-slate-700">{bar}</div>
        )}
      </div>
    );
  }

  // Full bleed + floating pill
  return (
    <div className={`w-16 h-11 rounded-lg border overflow-hidden relative flex items-center justify-center shrink-0 ${artTint}`}>
      <span className={`w-5 h-5 rounded-full opacity-45 ${accentBar}`} />
      <div
        className={`absolute left-1 right-1 h-3 rounded-md bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 shadow-xs px-1 flex items-center justify-between ${
          position === 'top' ? 'top-1' : 'bottom-1'
        }`}
      >
        <span className={`h-1 w-6 rounded-full ${accentBar}`} />
        <span className={`h-1 w-3 rounded-full opacity-60 ${accentBar}`} />
      </div>
    </div>
  );
};

export const PictureDictionarySettingsModal: React.FC<PictureDictionarySettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onChange,
  previewWord
}) => {
  const { t } = useLanguage();
  const { playPop } = useAudio();

  if (!isOpen) return null;

  const sampleEnglish = previewWord?.english || 'mushroom';
  const sampleKatakana = previewWord?.en_katakana || 'マッシュルーム';
  const sampleRuby = previewWord?.ruby?.length
    ? previewWord.ruby
    : [{ base: '茸', ruby: 'きのこ' }];
  const sampleKanji = previewWord?.ja_kanji || '茸';
  const sampleHiragana = previewWord?.ja_hiragana || 'きのこ';

  const update = (patch: Partial<PictureDictionaryDisplaySettings>) => {
    playPop();
    onChange({ ...settings, ...patch });
  };

  const handleReset = () => {
    playPop();
    onChange(DEFAULT_DICTIONARY_SETTINGS);
  };

  const renderPreviewWordBar = (floating: boolean) => (
    <div
      className={`w-full flex items-center justify-between gap-3 ${
        floating
          ? 'bg-white/92 dark:bg-slate-900/90 backdrop-blur-md rounded-xl px-3 py-2 border border-slate-200/90 dark:border-slate-700 shadow-md'
          : 'bg-white dark:bg-slate-900 px-3 py-2 border-slate-200 dark:border-slate-700'
      }`}
    >
      <div className="flex-1 min-w-0 flex flex-col items-center text-center">
        {settings.englishStyle === 'fourLine' ? (
          <FourLineNotebookGuide
            word={sampleEnglish}
            mode={settings.handwritingMode}
            wide
            className="w-full h-[36px]"
          />
        ) : (
          <AutoFitVocabText
            text={sampleEnglish}
            maxPx={22}
            minPx={14}
            maxLines={1}
            className="font-black text-slate-900 dark:text-white tracking-tight text-center"
          />
        )}
        {settings.showKatakana && sampleKatakana && (
          <div className="text-[10px] font-bold text-slate-400 dark:text-slate-400 font-mono truncate mt-0.5 text-center w-full">
            [{sampleKatakana}]
          </div>
        )}
      </div>

      <div className="w-px self-stretch bg-slate-200 dark:bg-slate-700 shrink-0" />

      <div className="shrink-0 text-right">
        <RubyText
          ruby={sampleRuby}
          kanji={sampleKanji}
          hiragana={sampleHiragana}
          mode={settings.japaneseMode}
          className="text-sm sm:text-base font-black text-slate-800 dark:text-slate-100"
          rtClassName="font-bold text-sky-600 dark:text-sky-400"
        />
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150 select-none"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-4xl max-h-[94dvh] shadow-2xl border-2 border-slate-200 dark:border-slate-700 flex flex-col overflow-hidden text-slate-900 dark:text-slate-100 animate-in zoom-in-95 duration-150"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 flex-1">
            <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight truncate">
              {t(
                'Dictionary Display Settings',
                <>ディクショナリー<ruby>表示設定<rt>ひょうじせってい</rt></ruby></>
              )}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate">
              {t(
                'Pick your classroom card layout, handwriting guide, katakana phonics switch, and Japanese furigana.',
                <>カードのレイアウト・4<ruby>線<rt>せん</rt></ruby>・カタカナ・ふりがなを<ruby>切<rt>き</rt></ruby>り<ruby>替<rt>か</rt></ruby>えます。</>
              )}
            </p>
          </div>
          <button
            onClick={() => { playPop(); onClose(); }}
            className="w-9 h-9 rounded-full bg-slate-200/80 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title={t('Close (Esc)', '閉じる (Esc)')}
          >
            <X size={18} />
          </button>
        </div>

        {/* Landscape 2-Column Body */}
        <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Left Column: 2x2 Layout Matrix + English Text Style */}
          <div className="flex flex-col gap-3.5">
            {/* 1. 2x2 Card Layout Matrix (Style x Position) */}
            <div className="bg-slate-50 dark:bg-slate-800/70 rounded-2xl p-3.5 border border-slate-200/80 dark:border-slate-700/80">
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2.5">
                <LayoutGrid size={14} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>
                  {t('Card Layout & Text Position', <>カードレイアウトと<ruby>文字<rt>もじ</rt></ruby>の<ruby>位置<rt>いち</rt></ruby></>)}
                </span>
              </div>

              {/* Column Axis Headers: Top Bar vs Bottom Bar */}
              <div className="grid grid-cols-[84px_1fr_1fr] gap-2 items-center mb-1.5">
                <div />
                <div className="text-center text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                  {t('Top Bar', <><ruby>上<rt>うえ</rt></ruby>に<ruby>表示<rt>ひょうじ</rt></ruby></>)}
                </div>
                <div className="text-center text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                  {t('Bottom Bar', <><ruby>下<rt>した</rt></ruby>に<ruby>表示<rt>ひょうじ</rt></ruby></>)}
                </div>
              </div>

              {/* Row 1: Typography Strip */}
              <div className="grid grid-cols-[84px_1fr_1fr] gap-2 items-center mb-2">
                <div className="text-xs font-black text-slate-700 dark:text-slate-200 leading-tight pr-1">
                  {t('Typography Strip', <>テキスト<br />バー</>)}
                </div>
                {(['top', 'bottom'] as const).map(pos => {
                  const active = settings.cardLayoutStyle === 'strip' && settings.cardTextPosition === pos;
                  return (
                    <button
                      key={`strip-${pos}`}
                      onClick={() => update({ cardLayoutStyle: 'strip', cardTextPosition: pos })}
                      className={`p-2 rounded-xl border-2 transition-all cursor-pointer flex flex-col items-center justify-center gap-1 ${
                        active
                          ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-700 dark:text-blue-300 shadow-xs'
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <LayoutMiniDiagram styleMode="strip" position={pos} active={active} />
                    </button>
                  );
                })}
              </div>

              {/* Row 2: Full Bleed + Floating Bar */}
              <div className="grid grid-cols-[84px_1fr_1fr] gap-2 items-center">
                <div className="text-xs font-black text-slate-700 dark:text-slate-200 leading-tight pr-1">
                  {t('Full Bleed + Floating', <><ruby>全面<rt>ぜんめん</rt></ruby>＋<br />フロート</>)}
                </div>
                {(['top', 'bottom'] as const).map(pos => {
                  const active = settings.cardLayoutStyle === 'floating' && settings.cardTextPosition === pos;
                  return (
                    <button
                      key={`floating-${pos}`}
                      onClick={() => update({ cardLayoutStyle: 'floating', cardTextPosition: pos })}
                      className={`p-2 rounded-xl border-2 transition-all cursor-pointer flex flex-col items-center justify-center gap-1 ${
                        active
                          ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-700 dark:text-blue-300 shadow-xs'
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <LayoutMiniDiagram styleMode="floating" position={pos} active={active} />
                    </button>
                  );
                })}
              </div>

              {/* Floating-mode sub-setting: Review Drill Auto-Hide on Next Card */}
              {settings.cardLayoutStyle === 'floating' && (
                <div className="mt-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-black text-slate-700 dark:text-slate-200 leading-tight">
                      {t(
                        'Auto-Hide Word on Next Card (Review Mode)',
                        <><ruby>次<rt>つぎ</rt></ruby>のカードで<ruby>文字<rt>もじ</rt></ruby>を<ruby>自動非表示<rt>じどうひひょうじ</rt></ruby>（<ruby>復習<rt>ふくしゅう</rt></ruby>用）</>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium leading-snug mt-0.5">
                      {t(
                        'Starts each card in Picture Only mode. Press → or Enter once to reveal the word, then again for the next card.',
                        <>各カードをイラストのみで<ruby>開始<rt>かいし</rt></ruby>。→ / Enter 1<ruby>回<rt>かい</rt></ruby><ruby>目<rt>め</rt></ruby>で<ruby>文字<rt>もじ</rt></ruby>を<ruby>表示<rt>ひょうじ</rt></ruby>、2<ruby>回<rt>かい</rt></ruby><ruby>目<rt>め</rt></ruby>で<ruby>次<rt>つぎ</rt></ruby>のカードへ<ruby>進<rt>すす</rt></ruby>みます。</>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.autoHideWordOnFlip}
                    onClick={() => update({ autoHideWordOnFlip: !settings.autoHideWordOnFlip })}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      settings.autoHideWordOnFlip
                        ? 'bg-blue-600 dark:bg-blue-500'
                        : 'bg-slate-300 dark:bg-slate-600'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                        settings.autoHideWordOnFlip ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              )}
            </div>

            {/* 2. English Text Style */}
            <div className="bg-slate-50 dark:bg-slate-800/70 rounded-2xl p-3.5 border border-slate-200/80 dark:border-slate-700/80">
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                <Type size={14} className="text-blue-600 dark:text-blue-400 shrink-0" />
                <span>
                  {t('English Text Style', <><ruby>英語<rt>えいご</rt></ruby>の<ruby>表示形式<rt>ひょうじけいしき</rt></ruby></>)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => update({ englishStyle: 'plain' })}
                  className={`p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                    settings.englishStyle === 'plain'
                      ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-700 dark:text-blue-300 shadow-xs'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <span className="text-xs font-black">{t('Plain Text', <>テキスト</>)}</span>
                  <Type size={14} className="shrink-0" />
                </button>

                <button
                  onClick={() => update({ englishStyle: 'fourLine' })}
                  className={`p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                    settings.englishStyle === 'fourLine'
                      ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-500 text-purple-700 dark:text-purple-300 shadow-xs'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <span className="text-xs font-black">{t('4-Line Guide', <>4<ruby>線<rt>せん</rt></ruby>ノート</>)}</span>
                  <PenTool size={14} className="shrink-0" />
                </button>
              </div>

              {/* Sub-toggle when 4-Line Guide is active */}
              {settings.englishStyle === 'fourLine' && (
                <div className="mt-2.5 pt-2.5 border-t border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    {t('Line Style', <><ruby>文字<rt>もじ</rt></ruby>スタイル</>)}
                  </span>
                  <div className="grid grid-cols-2 bg-slate-200/80 dark:bg-slate-900 p-0.5 rounded-lg border border-slate-300/60 dark:border-slate-700 text-xs font-black">
                    <button
                      onClick={() => update({ handwritingMode: 'solid' })}
                      className={`px-3 py-1 rounded-md transition-all cursor-pointer ${
                        settings.handwritingMode === 'solid'
                          ? 'bg-white dark:bg-slate-700 text-purple-600 dark:text-purple-300 shadow-xs'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {t('Solid', <><ruby>実線<rt>じっせん</rt></ruby></>)}
                    </button>
                    <button
                      onClick={() => update({ handwritingMode: 'trace' })}
                      className={`px-3 py-1 rounded-md transition-all cursor-pointer ${
                        settings.handwritingMode === 'trace'
                          ? 'bg-white dark:bg-slate-700 text-purple-600 dark:text-purple-300 shadow-xs'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {t('Trace', <>なぞり</>)}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Katakana Switch + Japanese Display + Live Preview */}
          <div className="flex flex-col gap-3.5">
            {/* 3. Katakana Pronunciation Guide Toggle */}
            <div className="bg-slate-50 dark:bg-slate-800/70 rounded-2xl p-3.5 border border-slate-200/80 dark:border-slate-700/80">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-0.5">
                    <Volume2 size={14} className="text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>
                      {t('Katakana Pronunciation', <>カタカナ<ruby>発音<rt>はつおん</rt></ruby>ガイド</>)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium leading-snug">
                    {t(
                      'Show [katakana] reading below English (OFF by default for phonics).',
                      <><ruby>英語<rt>えいご</rt></ruby>の<ruby>下<rt>した</rt></ruby>に［カタカナ］<ruby>読<rt>よ</rt></ruby>みを<ruby>表示<rt>ひょうじ</rt></ruby>（フォニックス<ruby>練習<rt>れんしゅう</rt></ruby>のため<ruby>初期値<rt>しょきち</rt></ruby>OFF）。</>
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.showKatakana}
                  onClick={() => update({ showKatakana: !settings.showKatakana })}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    settings.showKatakana
                      ? 'bg-blue-600 dark:bg-blue-500'
                      : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                      settings.showKatakana ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* 4. Japanese Mode Selector */}
            <div className="bg-slate-50 dark:bg-slate-800/70 rounded-2xl p-3.5 border border-slate-200/80 dark:border-slate-700/80">
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                <Languages size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  {t('Japanese Display', <><ruby>日本語<rt>にほんご</rt></ruby>の<ruby>表示<rt>ひょうじ</rt></ruby></>)}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    {
                      id: 'furigana' as const,
                      en: 'Furigana',
                      ja: <>ふりがな<ruby>付<rt>つ</rt></ruby>き</>,
                      sample: <ruby>茸<rt>きのこ</rt></ruby>
                    },
                    {
                      id: 'kanji' as const,
                      en: 'No Furigana',
                      ja: <>ふりがななし</>,
                      sample: '茸'
                    },
                    {
                      id: 'hiragana' as const,
                      en: 'Hiragana',
                      ja: <>ひらがなのみ</>,
                      sample: 'きのこ'
                    }
                  ]
                ).map(opt => {
                  const active = settings.japaneseMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      onClick={() => update({ japaneseMode: opt.id })}
                      className={`p-2 rounded-xl border-2 transition-all cursor-pointer flex flex-col items-center justify-center text-center gap-0.5 min-h-[62px] ${
                        active
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-700 dark:text-emerald-300 shadow-xs'
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <span className="text-base font-black leading-none">{opt.sample}</span>
                      <span className="text-[11px] font-black leading-tight">
                        {t(opt.en, opt.ja)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Card Layout Preview */}
            <div className="bg-slate-100 dark:bg-slate-950/80 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 overflow-hidden flex-1 min-h-[118px] flex flex-col relative">
              {settings.cardLayoutStyle === 'strip' ? (
                <>
                  {settings.cardTextPosition === 'top' && (
                    <div className="border-b border-slate-200 dark:border-slate-700">
                      {renderPreviewWordBar(false)}
                    </div>
                  )}
                  <div className="flex-1 flex items-center justify-center p-2">
                    <span className="text-[11px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      {t('Illustration Stage', <>イラスト<ruby>表示<rt>ひょうじ</rt></ruby>エリア</>)}
                    </span>
                  </div>
                  {settings.cardTextPosition === 'bottom' && (
                    <div className="border-t border-slate-200 dark:border-slate-700">
                      {renderPreviewWordBar(false)}
                    </div>
                  )}
                </>
              ) : (
                <div className="flex-1 bg-white dark:bg-slate-900 relative flex items-center justify-center p-2">
                  <span
                    className={`text-[11px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 ${
                      settings.cardTextPosition === 'top' ? 'mt-12' : 'mb-12'
                    }`}
                  >
                    {t('Full-Bleed Artwork', <><ruby>全面<rt>ぜんめん</rt></ruby>イラスト</>)}
                  </span>
                  <div
                    className={`absolute left-2.5 right-2.5 ${
                      settings.cardTextPosition === 'top' ? 'top-2' : 'bottom-2'
                    }`}
                  >
                    {renderPreviewWordBar(true)}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900 flex items-center justify-between gap-3 shrink-0">
          <button
            onClick={handleReset}
            className="px-3 py-2 rounded-xl text-xs font-black text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RotateCcw size={14} />
            <span>{t('Reset Defaults', <><ruby>初期設定<rt>しょきせってい</rt></ruby>に<ruby>戻<rt>もど</rt></ruby>す</>)}</span>
          </button>

          <button
            onClick={() => { playPop(); onClose(); }}
            className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-black flex items-center gap-1.5 shadow-sm transition-all active:scale-95 cursor-pointer"
          >
            <Check size={16} />
            <span>{t('Done', <><ruby>完了<rt>かんりょう</rt></ruby></>)}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
