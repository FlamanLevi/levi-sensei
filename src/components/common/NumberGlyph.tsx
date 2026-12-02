import React from 'react';
import {
  composeNumberGlyphLayout,
  MEXT_DIGIT_METRICS,
} from '@/utils/mextGlyphPaths';
import { NumberColorMode } from '@/utils/glyphPreferences';
import { useGlyphPreferences } from '@/hooks/useGlyphPreferences';
import {
  generateNumberSvg,
  getNumberSvgDataUri,
  getNumberTheme,
  NumberSvgOptions,
} from '@/utils/numberBadge';

export type { NumberSvgOptions };
export const buildNumberSvg = generateNumberSvg;
export const buildNumberSvgDataUri = getNumberSvgDataUri;

export interface NumberGlyphProps {
  value: string | number;
  colorMode?: NumberColorMode;
  /** When true, adapts black ink to white on dark-mode surfaces (bg-white dark:bg-slate-900). */
  adaptiveDark?: boolean;
  className?: string;
}

export const NumberGlyph: React.FC<NumberGlyphProps> = ({
  value,
  colorMode: colorModeProp,
  adaptiveDark = false,
  className = 'w-full h-full',
}) => {
  const { numberColorMode } = useGlyphPreferences();
  const colorMode = colorModeProp ?? numberColorMode;
  const numStr = String(value);
  const layout = composeNumberGlyphLayout(numStr);

  if (layout.glyphs.length === 0) return null;

  const theme = getNumberTheme(numStr);
  const colorClass =
    colorMode === 'black'
      ? adaptiveDark
        ? 'text-slate-900 dark:text-slate-100'
        : 'text-slate-900'
      : adaptiveDark
        ? theme.text
        : theme.textLight;

  return (
    <svg
      viewBox={`0 ${layout.viewBoxY} ${layout.viewBoxWidth} ${layout.viewBoxHeight}`}
      className={`${colorClass} ${className}`.trim()}
      role="img"
      aria-label={`Number ${numStr}`}
      preserveAspectRatio="xMidYMid meet"
    >
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth={MEXT_DIGIT_METRICS.strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {layout.glyphs.map((g, idx) => (
          <g key={`${g.char}-${idx}`} transform={`translate(${g.x}, 0)`}>
            {g.def.paths.map((d, pIdx) => (
              <path key={pIdx} d={d} />
            ))}
          </g>
        ))}
      </g>
    </svg>
  );
};
