import React from 'react';
import { useLanguage } from '@/context/LanguageContext';
import { useAudio } from '@/context/AudioContext';
import {
  LetterGuideMode,
  NumberColorMode,
  useGlyphPreferences,
} from '@/hooks/useGlyphPreferences';

interface LetterGuideModeToggleProps {
  compact?: boolean;
  className?: string;
}

/**
 * Zero-shift bilingual 3-way segmented toggle for alphabet handwriting guides:
 * None | 1-Line (single baseline) | 4-Line (MEXT 4-line notebook)
 */
export const LetterGuideModeToggle: React.FC<LetterGuideModeToggleProps> = ({
  compact = false,
  className = '',
}) => {
  const { t } = useLanguage();
  const { playPop } = useAudio();
  const { letterGuideMode, setLetterGuideMode } = useGlyphPreferences();

  const options: {
    mode: LetterGuideMode;
    labelEn: string;
    labelJa: React.ReactNode;
    titleEn: string;
    titleJa: string;
  }[] = [
    {
      mode: 'none',
      labelEn: 'None',
      labelJa: 'なし',
      titleEn: 'No guide lines',
      titleJa: 'ガイド線なし',
    },
    {
      mode: 'baseline',
      labelEn: '1-Line',
      labelJa: (
        <>
          1<ruby>本線<rt>ほんせん</rt></ruby>
        </>
      ),
      titleEn: 'Single baseline guide',
      titleJa: 'ベースライン（1本線）',
    },
    {
      mode: 'four_line',
      labelEn: '4-Line',
      labelJa: (
        <>
          4<ruby>線<rt>せん</rt></ruby>
        </>
      ),
      titleEn: 'MEXT 4-line handwriting guide',
      titleJa: '4線ノートガイド',
    },
  ];

  return (
    <div
      className={`inline-flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0 flex-nowrap ${className}`.trim()}
      role="group"
      aria-label={t('Letter guide lines', '文字のガイド線')}
    >
      {options.map((opt) => {
        const active = letterGuideMode === opt.mode;
        return (
          <button
            key={opt.mode}
            type="button"
            onClick={() => {
              playPop();
              setLetterGuideMode(opt.mode);
            }}
            className={`${compact ? 'h-7 px-2 text-[11px]' : 'h-7 px-2.5 text-xs'} rounded-lg font-black transition-all flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
              active
                ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
            title={t(opt.titleEn, opt.titleJa)}
            aria-pressed={active}
          >
            {opt.mode === 'baseline' && (
              <span className="w-2.5 h-0.5 rounded-full bg-sky-400 shrink-0" />
            )}
            {opt.mode === 'four_line' && (
              <span className="flex flex-col gap-[1.5px] w-2.5 shrink-0" aria-hidden="true">
                <span className="w-full h-[1px] bg-slate-400" />
                <span className="w-full h-[1px] bg-slate-400 opacity-70" />
                <span className="w-full h-[1.5px] bg-rose-500" />
                <span className="w-full h-[1px] bg-slate-400" />
              </span>
            )}
            <span>{t(opt.labelEn, opt.labelJa)}</span>
          </button>
        );
      })}
    </div>
  );
};

interface NumberColorModeToggleProps {
  compact?: boolean;
  className?: string;
}

/**
 * Zero-shift bilingual 2-way segmented toggle for borderless number cards:
 * Decade Color Coding vs Simple Black
 */
export const NumberColorModeToggle: React.FC<NumberColorModeToggleProps> = ({
  compact = false,
  className = '',
}) => {
  const { t } = useLanguage();
  const { playPop } = useAudio();
  const { numberColorMode, setNumberColorMode } = useGlyphPreferences();

  const options: {
    mode: NumberColorMode;
    labelEn: string;
    labelJa: React.ReactNode;
    titleEn: string;
    titleJa: string;
  }[] = [
    {
      mode: 'decade',
      labelEn: 'Color',
      labelJa: (
        <>
          <ruby>色分<rt>いろわ</rt></ruby>け
        </>
      ),
      titleEn: 'Decade color-coded numbers (0-9, 10-19, 20-29, 30+, 100+)',
      titleJa: '位ごとに色分け表示',
    },
    {
      mode: 'black',
      labelEn: 'Black',
      labelJa: (
        <>
          <ruby>黒<rt>くろ</rt></ruby>
        </>
      ),
      titleEn: 'Simple black numbers',
      titleJa: 'シンプルな黒表示',
    },
  ];

  return (
    <div
      className={`inline-flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0 flex-nowrap ${className}`.trim()}
      role="group"
      aria-label={t('Number color style', '数字の色スタイル')}
    >
      {options.map((opt) => {
        const active = numberColorMode === opt.mode;
        return (
          <button
            key={opt.mode}
            type="button"
            onClick={() => {
              playPop();
              setNumberColorMode(opt.mode);
            }}
            className={`${compact ? 'h-7 px-2 text-[11px]' : 'h-7 px-2.5 text-xs'} rounded-lg font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              active
                ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-300 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
            title={t(opt.titleEn, opt.titleJa)}
            aria-pressed={active}
          >
            {opt.mode === 'decade' ? (
              <span className="inline-flex items-center gap-0.5 shrink-0" aria-hidden="true">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                <span className="w-1.5 h-1.5 rounded-full bg-pink-500" />
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              </span>
            ) : (
              <span
                className="w-2.5 h-2.5 rounded-full bg-slate-900 dark:bg-slate-100 border border-slate-400/50 shrink-0"
                aria-hidden="true"
              />
            )}
            <span>{t(opt.labelEn, opt.labelJa)}</span>
          </button>
        );
      })}
    </div>
  );
};
