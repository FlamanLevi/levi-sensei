import React from 'react';
import {
  getLetterViewBox,
  MEXT_LETTER_GLYPHS,
  MEXT_LETTER_METRICS,
} from '@/utils/mextGlyphPaths';
import { LetterGuideMode } from '@/utils/glyphPreferences';
import {
  buildLetterSvg,
  getLetterSvgDataUri,
  getLetterValue,
  LetterSvgOptions,
} from '@/utils/letterBadge';
import { useGlyphPreferences } from '@/hooks/useGlyphPreferences';

export { buildLetterSvg, getLetterSvgDataUri, getLetterValue };
export const buildLetterSvgDataUri = getLetterSvgDataUri;
export type { LetterSvgOptions };

export interface LetterProps {
  letter: string;
  guideMode?: LetterGuideMode;
  /** When true, adapts black ink to white on dark-mode surfaces (bg-white dark:bg-slate-900). */
  adaptiveDark?: boolean;
  /** When true, locks all 52 letters to the full 4-line vertical scale (ideal for side-by-side comparison). */
  uniformScale?: boolean;
  className?: string;
}

export const Letter: React.FC<LetterProps> = ({
  letter,
  guideMode: guideModeProp,
  adaptiveDark = false,
  uniformScale = false,
  className = 'w-24 h-24',
}) => {
  const { letterGuideMode } = useGlyphPreferences();
  const guideMode = guideModeProp ?? letterGuideMode;
  const valid = getLetterValue(letter);
  const glyph = valid ? MEXT_LETTER_GLYPHS[valid] : undefined;

  if (!valid || !glyph) return null;

  const viewBox = getLetterViewBox(valid, guideMode, uniformScale);
  const {
    strokeWidth,
    line1Cap,
    line2Mid,
    line3Base,
    line4Desc,
    guideX1,
    guideX2,
  } = MEXT_LETTER_METRICS;

  const inkClass = adaptiveDark
    ? 'text-slate-900 dark:text-slate-100'
    : 'text-slate-900';

  const secondaryLineClass = adaptiveDark
    ? 'stroke-slate-400/75 dark:stroke-slate-500/80'
    : 'stroke-slate-400/75';

  const singleBaselineClass = adaptiveDark
    ? 'stroke-sky-400 dark:stroke-sky-400/90'
    : 'stroke-sky-400';

  const redBaselineClass = adaptiveDark
    ? 'stroke-rose-500 dark:stroke-rose-400'
    : 'stroke-rose-500';

  return (
    <svg
      viewBox={viewBox}
      className={`${inkClass} ${className}`.trim()}
      role="img"
      aria-label={`Letter ${valid}`}
      preserveAspectRatio="xMidYMid meet"
    >
      {guideMode === 'baseline' && (
        <line
          x1={guideX1}
          y1={line3Base}
          x2={guideX2}
          y2={line3Base}
          className={singleBaselineClass}
          strokeWidth={2.4}
          strokeLinecap="round"
        />
      )}

      {guideMode === 'four_line' && (
        <>
          <line
            x1={guideX1}
            y1={line1Cap}
            x2={guideX2}
            y2={line1Cap}
            className={secondaryLineClass}
            strokeWidth={1.6}
            strokeLinecap="round"
          />
          <line
            x1={guideX1}
            y1={line2Mid}
            x2={guideX2}
            y2={line2Mid}
            className={secondaryLineClass}
            strokeWidth={1.4}
            strokeDasharray="3.5,3.5"
            strokeLinecap="round"
          />
          <line
            x1={guideX1}
            y1={line3Base}
            x2={guideX2}
            y2={line3Base}
            className={redBaselineClass}
            strokeWidth={2.4}
            strokeLinecap="round"
          />
          <line
            x1={guideX1}
            y1={line4Desc}
            x2={guideX2}
            y2={line4Desc}
            className={secondaryLineClass}
            strokeWidth={1.6}
            strokeLinecap="round"
          />
        </>
      )}

      <g
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {glyph.paths.map((d, idx) => (
          <path key={idx} d={d} />
        ))}
      </g>

      {glyph.dots?.map((dot, idx) => (
        <circle
          key={`dot-${idx}`}
          cx={dot.cx}
          cy={dot.cy}
          r={dot.r}
          fill="currentColor"
        />
      ))}
    </svg>
  );
};
