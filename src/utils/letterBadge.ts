import {
  getLetterViewBox,
  MEXT_LETTER_GLYPHS,
  MEXT_LETTER_METRICS,
} from './mextGlyphPaths';
import { getLetterGuideMode, LetterGuideMode } from './glyphPreferences';

/**
 * Extracts a single English alphabet character ('A'-'Z' or 'a'-'z') if the input
 * represents a single letter vocabulary item.
 */
export function getLetterValue(text?: string | null): string | null {
  if (!text) return null;
  const trimmed = text.trim();
  if (trimmed.length === 1 && /^[a-zA-Z]$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export interface LetterSvgOptions {
  guideMode?: LetterGuideMode;
  inkColor?: string;
  uniformScale?: boolean;
}

/**
 * Builds standalone SVG markup for a MEXT elementary schoolbook letter ('A'-'Z', 'a'-'z').
 */
export function buildLetterSvg(
  letter: string,
  options: LetterSvgOptions = {}
): string {
  const glyph = MEXT_LETTER_GLYPHS[letter];
  if (!glyph) return '';

  const guideMode = options.guideMode ?? getLetterGuideMode();
  const inkColor = options.inkColor ?? '#111827';
  const viewBox = getLetterViewBox(letter, guideMode, options.uniformScale ?? false);
  const {
    strokeWidth,
    line1Cap,
    line2Mid,
    line3Base,
    line4Desc,
    guideX1,
    guideX2,
  } = MEXT_LETTER_METRICS;

  let guidesMarkup = '';
  if (guideMode === 'baseline') {
    guidesMarkup = `<line x1="${guideX1}" y1="${line3Base}" x2="${guideX2}" y2="${line3Base}" stroke="#38BDF8" stroke-width="2.4" stroke-linecap="round" />`;
  } else if (guideMode === 'four_line') {
    guidesMarkup = [
      `<line x1="${guideX1}" y1="${line1Cap}" x2="${guideX2}" y2="${line1Cap}" stroke="#94A3B8" stroke-opacity="0.72" stroke-width="1.6" stroke-linecap="round" />`,
      `<line x1="${guideX1}" y1="${line2Mid}" x2="${guideX2}" y2="${line2Mid}" stroke="#94A3B8" stroke-opacity="0.72" stroke-width="1.4" stroke-dasharray="3.5,3.5" stroke-linecap="round" />`,
      `<line x1="${guideX1}" y1="${line3Base}" x2="${guideX2}" y2="${line3Base}" stroke="#F43F5E" stroke-width="2.4" stroke-linecap="round" />`,
      `<line x1="${guideX1}" y1="${line4Desc}" x2="${guideX2}" y2="${line4Desc}" stroke="#94A3B8" stroke-opacity="0.72" stroke-width="1.6" stroke-linecap="round" />`,
    ].join('');
  }

  const pathsMarkup = glyph.paths.map((d) => `<path d="${d}" />`).join('');
  const dotsMarkup = (glyph.dots ?? [])
    .map(
      (dot) =>
        `<circle cx="${dot.cx}" cy="${dot.cy}" r="${dot.r}" fill="${inkColor}" stroke="none" />`
    )
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${guidesMarkup}<g fill="none" stroke="${inkColor}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${pathsMarkup}</g>${dotsMarkup}</svg>`;
}

/**
 * Generates a crisp SVG data URI for any <img src={...} /> surface
 * (Eigo Arena TV, iPads, Concentration, Speed Flash, Bingo, Print exports, etc.).
 */
export function getLetterSvgDataUri(
  letter: string,
  options: LetterSvgOptions = {}
): string | null {
  const valid = getLetterValue(letter);
  if (!valid) return null;
  const svg = buildLetterSvg(valid, options);
  if (!svg) return null;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
