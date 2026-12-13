import React from 'react';
import { X, Type, PenTool, Languages, Volume2, RotateCcw, Check } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useAudio } from '../../context/AudioContext';
import { FourLineNotebookGuide } from '../common/FourLineNotebookGuide';
import { RubyText, JapaneseDisplayMode } from '../common/RubyText';
import { AutoFitVocabText } from '../common/AutoFitVocabText';
import { VocabularyItem } from '@data/types';

export type EnglishTextStyle = 'plain' | 'fourLine';

export interface PictureDictionaryDisplaySettings {
  englishStyle: EnglishTextStyle;
  handwritingMode: 'solid' | 'trace';
  showKatakana: boolean;
  japaneseMode: JapaneseDisplayMode;
}

export const DEFAULT_DICTIONARY_SETTINGS: PictureDictionaryDisplaySettings = {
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

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150 select-none"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-3xl max-h-[92dvh] shadow-2xl border-2 border-slate-200 dark:border-slate-700 flex flex-col overflow-hidden text-slate-900 dark:text-slate-100 animate-in zoom-in-95 duration-150"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 flex-1">
            <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight truncate">
              {t(
                'Dictionary Display Settings',
                <>ディクショナリー<ruby>表示設定<rt>ひょうじせってい</rt></ruby></>
              )}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate">
              {t(
                'Customize how English, phonics guides, and Japanese appear on flashcards.',
                <>カードの<ruby>英語<rt>えいご</rt></ruby>・カタカナ・<ruby>日本語<rt>にほんご</rt></ruby>の<ruby>表示<rt>ひょうじ</rt></ruby>を<ruby>切<rt>き</rt></ruby>り<ruby>替<rt>か</rt></ruby>えます。</>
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
          {/* Left Column: English & Phonics Controls */}
          <div className="flex flex-col gap-4">
            {/* 1. English Text Style */}
            <div className="bg-slate-50 dark:bg-slate-800/70 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-700/80">
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2.5">
                <Type size={14} className="text-blue-600 dark:text-blue-400 shrink-0" />
                <span>
                  {t('English Text Style', <><ruby>英語<rt>えいご</rt></ruby>の<ruby>表示形式<rt>ひょうじけいしき</rt></ruby></>)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => update({ englishStyle: 'plain' })}
                  className={`p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer flex flex-col gap-1 ${
                    settings.englishStyle === 'plain'
                      ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-700 dark:text-blue-300 shadow-xs'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-black">
                      {t('Plain Text', <>テキスト</>)}
                    </span>
                    <Type size={14} className="shrink-0" />
                  </div>
                  <span className="text-[11px] font-medium opacity-80">
                    {t('Large classroom print', <><ruby>大<rt>おお</rt></ruby>きな<ruby>標準文字<rt>ひょうじゅんもじ</rt></ruby></>)}
                  </span>
                </button>

                <button
                  onClick={() => update({ englishStyle: 'fourLine' })}
                  className={`p-2.5 rounded-xl border-2 text-left transition-all cursor-pointer flex flex-col gap-1 ${
                    settings.englishStyle === 'fourLine'
                      ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-500 text-purple-700 dark:text-purple-300 shadow-xs'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-black">
                      {t('4-Line Guide', <>4<ruby>線<rt>せん</rt></ruby>ノート</>)}
                    </span>
                    <PenTool size={14} className="shrink-0" />
                  </div>
                  <span className="text-[11px] font-medium opacity-80">
                    {t('Handwriting lines', <><ruby>書<rt>か</rt></ruby>き<ruby>方<rt>かた</rt></ruby>ガイド<ruby>付<rt>つ</rt></ruby>き</>)}
                  </span>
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

            {/* 2. Katakana Pronunciation Guide Toggle */}
            <div className="bg-slate-50 dark:bg-slate-800/70 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-700/80">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1">
                    <Volume2 size={14} className="text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>
                      {t('Katakana Pronunciation', <>カタカナ<ruby>発音<rt>はつおん</rt></ruby>ガイド</>)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium leading-snug">
                    {t(
                      'Show katakana reading in [brackets] below the English word. Keep OFF for phonics practice.',
                      <><ruby>英語<rt>えいご</rt></ruby>の<ruby>下<rt>した</rt></ruby>に［カタカナ］<ruby>読<rt>よ</rt></ruby>みを<ruby>表示<rt>ひょうじ</rt></ruby>します。フォニックス<ruby>練習<rt>れんしゅう</rt></ruby>ではOFFがおすすめです。</>
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.showKatakana}
                  onClick={() => update({ showKatakana: !settings.showKatakana })}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer mt-0.5 ${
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
          </div>

          {/* Right Column: Japanese Display & Live Preview */}
          <div className="flex flex-col gap-4">
            {/* 3. Japanese Mode Selector */}
            <div className="bg-slate-50 dark:bg-slate-800/70 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-700/80">
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2.5">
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
                      className={`p-2 rounded-xl border-2 transition-all cursor-pointer flex flex-col items-center justify-center text-center gap-1 min-h-[72px] ${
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

            {/* Live Preview Card */}
            <div className="bg-white dark:bg-slate-800/90 rounded-2xl p-4 border-2 border-dashed border-slate-200 dark:border-slate-700 flex-1 flex flex-col justify-center">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2">
                {t('Live Card Preview', <>カード<ruby>表示<rt>ひょうじ</rt></ruby>プレビュー</>)}
              </div>

              <div className="w-full">
                {settings.englishStyle === 'fourLine' ? (
                  <FourLineNotebookGuide
                    word={sampleEnglish}
                    mode={settings.handwritingMode}
                    className="w-full h-auto max-h-[68px]"
                  />
                ) : (
                  <AutoFitVocabText
                    text={sampleEnglish}
                    maxPx={32}
                    minPx={18}
                    maxLines={2}
                    className="font-black text-slate-900 dark:text-white tracking-tight"
                  />
                )}

                {settings.showKatakana && sampleKatakana && (
                  <div className="text-xs font-bold text-slate-400 dark:text-slate-400 mt-1 font-mono">
                    [{sampleKatakana}]
                  </div>
                )}

                <div className="pt-2 mt-2 border-t border-slate-100 dark:border-slate-700/80">
                  <RubyText
                    ruby={sampleRuby}
                    kanji={sampleKanji}
                    hiragana={sampleHiragana}
                    mode={settings.japaneseMode}
                    className="text-lg font-black text-slate-800 dark:text-slate-100"
                    rtClassName="font-bold text-sky-600 dark:text-sky-400"
                  />
                </div>
              </div>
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
