/**
 * Authentic MEXT Elementary Schoolbook Vector Glyph Geometry
 *
 * Pure mathematical SVG <path> definitions for all 52 English letters (A-Z, a-z)
 * and 10 digits (0-9). Zero external web fonts required, ensuring pixel-identical
 * textbook letterforms inside both inline React SVGs and <img src="data:image/svg+xml,...">
 * across iPads, Windows Dynabooks, Android tablets, and 16:9 classroom projectors.
 *
 * Enlarged Classroom MEXT 4-Line Coordinate System (Letters):
 *   - Line 1 (Cap / Ascender Line):  y = 6
 *   - Line 2 (Midline / x-height):   y = 28  (ascender band = 22)
 *   - Line 3 (Signature Baseline):   y = 70  (x-height band = 42 -> generous 66% classroom ratio!)
 *   - Line 4 (Descender Line):       y = 92  (descender band = 22)
 *
 * Stroke width = 7.0 (radius = 3.5):
 *   - Flat cap centers sit at CAP = 9.5    -> outer ink edge at 6.0 (Line 1)
 *   - Flat x-height centers at MID = 31.5  -> outer ink edge at 28.0 (Line 2)
 *   - Flat baseline centers at BASE = 66.5 -> outer ink edge flush on 70.0 (Line 3)
 *   - Descender centers at DESC = 88.5     -> outer ink edge at 92.0 (Line 4)
 *
 * Smart Mode Framing (getLetterViewBox):
 *   - In 4-line mode (or uniformScale comparison), uses full 4-line frame `2 2 96 94`
 *     so all 52 letters lock to an identical shared baseline.
 *   - In `none` / `baseline` modes (where no 4th descender line is drawn), trims unused
 *     empty descender air below the baseline on non-descenders (`2 2 96 73`) so uppercase
 *     letters fill ~87% of the card (matching numbers!) and lowercase x-height letters fill
 *     ~58% while staying unambiguously shorter than uppercase. Descenders (`g, j, p, q, y`)
 *     trim only unused upper air (`2 12 96 84`) so their bodies and tails stay bold & clear.
 */

import type { LetterGuideMode } from './glyphPreferences';

export const MEXT_LETTER_METRICS = {
  viewBoxX: 2,
  viewBoxY: 2,
  viewBoxWidth: 96,
  viewBoxHeight: 94,
  strokeWidth: 7.0,
  line1Cap: 6,
  line2Mid: 28,
  line3Base: 70,
  line4Desc: 92,
  guideX1: 5,
  guideX2: 95,
} as const;

const DESCENDER_LETTERS = new Set(['g', 'j', 'p', 'q', 'y']);

/**
 * Returns the optimal SVG viewBox for a letter + guide mode.
 * Set `uniformScale = true` (e.g., side-by-side Uppercase vs Lowercase comparison)
 * to lock every letter to the exact same vertical scale and baseline elevation.
 */
export function getLetterViewBox(
  letter: string,
  guideMode: LetterGuideMode,
  uniformScale = false
): string {
  if (uniformScale || guideMode === 'four_line') {
    return `${MEXT_LETTER_METRICS.viewBoxX} ${MEXT_LETTER_METRICS.viewBoxY} ${MEXT_LETTER_METRICS.viewBoxWidth} ${MEXT_LETTER_METRICS.viewBoxHeight}`;
  }
  if (DESCENDER_LETTERS.has(letter)) {
    // Descenders (g, j, p, q, y) have no cap-height ascender (j dot sits at y=16.5)
    return '2 11 96 85';
  }
  // Uppercase A-Z and non-descender lowercase: trim unused space below the baseline
  // so A-Z fills ~87% of card height (matching numbers) and a/z fills ~57% (clearly lowercase).
  return '2 2 96 73';
}

export interface LetterGlyphDef {
  /** Stroke paths drawn with fill="none" stroke-linecap="round" stroke-linejoin="round" */
  paths: readonly string[];
  /** Optional solid circular dots (for lowercase i and j) */
  dots?: readonly { cx: number; cy: number; r: number }[];
}

export interface DigitGlyphDef {
  /** Optical advance width for crisp multi-digit spacing */
  width: number;
  /** Stroke paths drawn in [0..width] x [6..94] with strokeWidth = 9.8 */
  paths: readonly string[];
}

export const MEXT_DIGIT_METRICS = {
  viewBoxY: 6,
  height: 88,
  strokeWidth: 9.8,
  gap: 4.5,
  padX: 6,
  singleMinWidth: 78,
} as const;

// Helper coordinates (documented for maintainability):
// Stroke = 7.0 (R = 3.5):
// CAP = 9.5, MID = 31.5, BASE = 66.5, DESC = 88.5
// Center X = 50, Uppercase center Y = 38.0 (height 57.0)
// Lowercase bowl center Y = 49.0 (height 35.0 -> ~34.5 diameter circular bowls!)

export const MEXT_LETTER_GLYPHS: Record<string, LetterGlyphDef> = {
  // =========================================================================
  // UPPERCASE A - Z (Cap Line 6 -> Baseline 70, bold full-card presence)
  // =========================================================================
  A: {
    paths: [
      'M 23.5 66.5 L 50 9.5 L 76.5 66.5',
      'M 32 49.5 L 68 49.5',
    ],
  },
  B: {
    paths: [
      'M 28.5 9.5 L 28.5 66.5',
      'M 28.5 9.5 L 52.5 9.5 C 64.5 9.5 69.8 15 69.8 22.8 C 69.8 30.6 64 36.2 52 36.2 L 28.5 36.2',
      'M 28.5 36.2 L 55.5 36.2 C 68 36.2 74 42.2 74 51.4 C 74 60.6 67.5 66.5 55 66.5 L 28.5 66.5',
    ],
  },
  C: {
    paths: [
      'M 73.5 19 C 68.8 12 60.8 8.8 51.2 8.8 C 33.8 8.8 23.5 20.8 23.5 38 C 23.5 55.2 33.8 67.2 51.2 67.2 C 61 67.2 69 63.6 73.8 56.5',
    ],
  },
  D: {
    paths: [
      'M 27.5 9.5 L 27.5 66.5',
      'M 27.5 9.5 L 47 9.5 C 65.2 9.5 75 20.4 75 38 C 75 55.6 65.2 66.5 47 66.5 L 27.5 66.5',
    ],
  },
  E: {
    paths: [
      'M 71 9.5 L 29.5 9.5 L 29.5 66.5 L 72 66.5',
      'M 29.5 37 L 65 37',
    ],
  },
  F: {
    paths: [
      'M 71.5 9.5 L 30.5 9.5 L 30.5 66.5',
      'M 30.5 37.5 L 65 37.5',
    ],
  },
  G: {
    paths: [
      'M 73.5 18.5 C 68.8 11.8 61 8.8 51.2 8.8 C 33.8 8.8 23.5 20.8 23.5 38 C 23.5 55.2 33.8 67.2 51.8 67.2 C 63.5 67.2 71.8 62 75.5 54 L 75.5 40 L 54.5 40',
    ],
  },
  H: {
    paths: [
      'M 27 9.5 L 27 66.5',
      'M 73 9.5 L 73 66.5',
      'M 27 37.5 L 73 37.5',
    ],
  },
  // Classic MEXT serif-barred uppercase I (unmistakable from l and 1)
  I: {
    paths: [
      'M 35 9.5 L 65 9.5',
      'M 50 9.5 L 50 66.5',
      'M 35 66.5 L 65 66.5',
    ],
  },
  J: {
    paths: [
      'M 64 9.5 L 64 48.5 C 64 60.2 56.8 67.2 46 67.2 C 37.2 67.2 31.5 62.5 28.8 55.5',
    ],
  },
  K: {
    paths: [
      'M 29 9.5 L 29 66.5',
      'M 71.5 9.5 L 30.8 42',
      'M 42.5 33.5 L 73 66.5',
    ],
  },
  L: {
    paths: [
      'M 30.5 9.5 L 30.5 66.5 L 71.5 66.5',
    ],
  },
  M: {
    paths: [
      'M 19.5 66.5 L 19.5 9.5 L 50 57.5 L 80.5 9.5 L 80.5 66.5',
    ],
  },
  N: {
    paths: [
      'M 26.5 66.5 L 26.5 9.5 L 73.5 66.5 L 73.5 9.5',
    ],
  },
  O: {
    paths: [
      'M 50 8.8 C 66.5 8.8 76.5 20.6 76.5 38 C 76.5 55.4 66.5 67.2 50 67.2 C 33.5 67.2 23.5 55.4 23.5 38 C 23.5 20.6 33.5 8.8 50 8.8 Z',
    ],
  },
  P: {
    paths: [
      'M 30 66.5 L 30 9.5 L 54.5 9.5 C 66.8 9.5 73.5 16 73.5 25.5 C 73.5 35 66.8 41.2 54.5 41.2 L 30 41.2',
    ],
  },
  Q: {
    paths: [
      'M 50 8.8 C 66.2 8.8 76 20.6 76 38 C 76 55.4 66.2 67.2 50 67.2 C 33.8 67.2 24 55.4 24 38 C 24 20.6 33.8 8.8 50 8.8 Z',
      'M 57 52.5 L 76.5 68.5',
    ],
  },
  R: {
    paths: [
      'M 29.5 66.5 L 29.5 9.5 L 54 9.5 C 66.2 9.5 72.5 15.8 72.5 25 C 72.5 34.2 66.2 40.2 54 40.2 L 29.5 40.2',
      'M 51.5 40.2 L 73.5 66.5',
    ],
  },
  S: {
    paths: [
      'M 70.5 18 C 66.2 11.5 59 8.8 50 8.8 C 36.8 8.8 29 14.8 29 23.5 C 29 32 36 35.6 49.5 38.2 C 64.5 41 72.8 45.2 72.8 54.4 C 72.8 62.8 64.2 67.2 50.5 67.2 C 39.2 67.2 31.2 63.6 27 56.2',
    ],
  },
  T: {
    paths: [
      'M 23 9.5 L 77 9.5',
      'M 50 9.5 L 50 66.5',
    ],
  },
  U: {
    paths: [
      'M 27.5 9.5 L 27.5 46.2 C 27.5 59.8 36.8 67.2 50 67.2 C 63.2 67.2 72.5 59.8 72.5 46.2 L 72.5 9.5',
    ],
  },
  V: {
    paths: [
      'M 24 9.5 L 50 66.5 L 76 9.5',
    ],
  },
  W: {
    paths: [
      'M 16 9.5 L 31.5 66.5 L 50 18 L 68.5 66.5 L 84 9.5',
    ],
  },
  X: {
    paths: [
      'M 26.5 9.5 L 73.5 66.5',
      'M 73.5 9.5 L 26.5 66.5',
    ],
  },
  Y: {
    paths: [
      'M 24.5 9.5 L 50 40 L 75.5 9.5',
      'M 50 40 L 50 66.5',
    ],
  },
  Z: {
    paths: [
      'M 26.5 9.5 L 73.5 9.5 L 26.5 66.5 L 73.5 66.5',
    ],
  },

  // =========================================================================
  // LOWERCASE a - z (Authentic MEXT Single-Story Manuscript — Bold 66% x-height!)
  // Circular bowls: width ~35 vs height ~35.8 (center Y = 49.0, MID = 31.5, BASE = 66.5)
  // Ascenders -> Line 1 = 6 (CAP 9.5), Descenders -> Line 4 = 92 (DESC 88.5)
  // =========================================================================
  a: {
    paths: [
      'M 67.5 49 C 67.5 60 60.2 67.1 49.8 67.1 C 39.4 67.1 32.5 59.8 32.5 49 C 32.5 38.2 39.4 30.9 49.8 30.9 C 60.2 30.9 67.5 38 67.5 49 Z',
      'M 67.5 31.5 L 67.5 66.5',
    ],
  },
  b: {
    paths: [
      'M 32.5 9.5 L 32.5 66.5',
      'M 32.5 49 C 32.5 38 39.8 30.9 50.2 30.9 C 60.6 30.9 67.5 38.2 67.5 49 C 67.5 59.8 60.6 67.1 50.2 67.1 C 39.8 67.1 32.5 60 32.5 49',
    ],
  },
  c: {
    paths: [
      'M 66.5 38.2 C 63 33.2 57.2 30.9 50.8 30.9 C 39.8 30.9 32.8 38.2 32.8 49 C 32.8 59.8 39.8 67.1 50.8 67.1 C 57.5 67.1 63.2 64.8 67 59.5',
    ],
  },
  d: {
    paths: [
      'M 67.5 9.5 L 67.5 66.5',
      'M 67.5 49 C 67.5 60 60.2 67.1 49.8 67.1 C 39.4 67.1 32.5 59.8 32.5 49 C 32.5 38.2 39.4 30.9 49.8 30.9 C 60.2 30.9 67.5 38 67.5 49',
    ],
  },
  e: {
    paths: [
      'M 33.2 47.8 L 67.2 47.8 C 67.2 37.8 60.2 30.9 50.2 30.9 C 39.8 30.9 32.8 38.2 32.8 49 C 32.8 59.8 39.8 67.1 51 67.1 C 57.8 67.1 62.8 64.8 66.2 60.8',
    ],
  },
  f: {
    paths: [
      'M 64 11.2 C 61.2 9.2 57.8 8.8 54.5 9.8 C 49.4 11.4 47 16.2 47 23 L 47 66.5',
      'M 35 31.5 L 62.5 31.5',
    ],
  },
  g: {
    paths: [
      'M 67.5 49 C 67.5 60 60.2 67.1 49.8 67.1 C 39.4 67.1 32.5 59.8 32.5 49 C 32.5 38.2 39.4 30.9 49.8 30.9 C 60.2 30.9 67.5 38 67.5 49 Z',
      'M 67.5 31.5 L 67.5 76.2 C 67.5 84.8 60.5 88.8 50.5 88.8 C 42.5 88.8 37.2 86.2 34.5 82.2',
    ],
  },
  h: {
    paths: [
      'M 33.5 9.5 L 33.5 66.5',
      'M 33.5 45.2 C 34.5 36 41.2 30.9 50.2 30.9 C 60.5 30.9 66.5 37.2 66.5 47.2 L 66.5 66.5',
    ],
  },
  i: {
    paths: [
      'M 50 31.5 L 50 66.5',
    ],
    dots: [{ cx: 50, cy: 17, r: 4.4 }],
  },
  j: {
    paths: [
      'M 56.5 31.5 L 56.5 76.5 C 56.5 85 51.2 88.8 42.8 88.8 C 38.5 88.8 35.5 87.6 33.5 85.8',
    ],
    dots: [{ cx: 56.5, cy: 17, r: 4.4 }],
  },
  k: {
    paths: [
      'M 34 9.5 L 34 66.5',
      'M 66 31.5 L 35.5 51.8',
      'M 45.5 45.5 L 67.5 66.5',
    ],
  },
  l: {
    paths: [
      'M 50 9.5 L 50 66.5',
    ],
  },
  m: {
    paths: [
      'M 20.5 31.5 L 20.5 66.5',
      'M 20.5 44.5 C 21.2 35.8 27 30.9 35.5 30.9 C 44.5 30.9 50 36.8 50 46.5 L 50 66.5',
      'M 50 44.5 C 50.7 35.8 56.5 30.9 65 30.9 C 74 30.9 79.5 36.8 79.5 46.5 L 79.5 66.5',
    ],
  },
  n: {
    paths: [
      'M 33.5 31.5 L 33.5 66.5',
      'M 33.5 45.2 C 34.5 36 41.2 30.9 50.2 30.9 C 60.5 30.9 66.5 37.2 66.5 47.2 L 66.5 66.5',
    ],
  },
  o: {
    paths: [
      'M 50 30.9 C 60.5 30.9 67.5 38.2 67.5 49 C 67.5 59.8 60.5 67.1 50 67.1 C 39.5 67.1 32.5 59.8 32.5 49 C 32.5 38.2 39.5 30.9 50 30.9 Z',
    ],
  },
  p: {
    paths: [
      'M 32.5 31.5 L 32.5 88.5',
      'M 32.5 49 C 32.5 38 39.8 30.9 50.2 30.9 C 60.6 30.9 67.5 38.2 67.5 49 C 67.5 59.8 60.6 67.1 50.2 67.1 C 39.8 67.1 32.5 60 32.5 49',
    ],
  },
  q: {
    paths: [
      'M 67.5 49 C 67.5 60 60.2 67.1 49.8 67.1 C 39.4 67.1 32.5 59.8 32.5 49 C 32.5 38.2 39.4 30.9 49.8 30.9 C 60.2 30.9 67.5 38 67.5 49 Z',
      'M 67.5 31.5 L 67.5 88.5 L 75.5 81.2',
    ],
  },
  r: {
    paths: [
      'M 38.5 31.5 L 38.5 66.5',
      'M 38.5 45.8 C 40 36 46.5 30.9 55.5 30.9 C 59.5 30.9 62.5 32.2 64.5 34.4',
    ],
  },
  s: {
    paths: [
      'M 64.5 36.8 C 61.5 32.8 56.2 30.9 50 30.9 C 40.8 30.9 35 35.2 35 41 C 35 46.6 40.5 48.2 50.2 49.8 C 60.5 51.4 66 53.8 66 59.8 C 66 64.8 59.5 67.1 50.2 67.1 C 42.5 67.1 36.8 64.8 33.5 60.2',
    ],
  },
  t: {
    paths: [
      'M 47.5 16.5 L 47.5 56 C 47.5 63.2 51.5 67 57.8 67 C 60.8 67 63.2 66.2 65 65',
      'M 36 31.5 L 62.5 31.5',
    ],
  },
  u: {
    paths: [
      'M 33.5 31.5 L 33.5 51.8 C 33.5 62 39.8 67.1 49.8 67.1 C 59 67.1 65.5 61.8 66.5 52.2',
      'M 66.5 31.5 L 66.5 66.5',
    ],
  },
  v: {
    paths: [
      'M 32.5 31.5 L 50 66.5 L 67.5 31.5',
    ],
  },
  w: {
    paths: [
      'M 20.5 31.5 L 35 66.5 L 50 35.5 L 65 66.5 L 79.5 31.5',
    ],
  },
  x: {
    paths: [
      'M 34 31.5 L 66 66.5',
      'M 66 31.5 L 34 66.5',
    ],
  },
  y: {
    paths: [
      'M 32.5 31.5 L 50 66.5',
      'M 67.5 31.5 L 39.5 88.5',
    ],
  },
  z: {
    paths: [
      'M 34 31.5 L 66 31.5 L 34 66.5 L 66 66.5',
    ],
  },
};

// =========================================================================
// MEXT SCHOOLBOOK DIGITS 0 - 9
// Bold, borderless classroom numerals (viewBoxY = 6, height = 88 -> 91% fill!)
// Stroke width = 9.8 (radius = 4.9), flat centers y = 15..85
// =========================================================================
export const MEXT_DIGIT_GLYPHS: Record<string, DigitGlyphDef> = {
  '0': {
    width: 60,
    paths: [
      'M 30 14.5 C 43.5 14.5 52 27.5 52 50 C 52 72.5 43.5 85.5 30 85.5 C 16.5 85.5 8 72.5 8 50 C 8 27.5 16.5 14.5 30 14.5 Z',
    ],
  },
  '1': {
    width: 40,
    paths: [
      'M 9 27.5 L 22.5 15 L 22.5 85',
      'M 9.5 85 L 34.5 85',
    ],
  },
  '2': {
    width: 58,
    paths: [
      'M 10 31.5 C 12 20 20 14.5 30.5 14.5 C 42 14.5 49.5 21.5 49.5 32 C 49.5 42.5 43 50 28 63.5 L 9.5 85 L 51 85',
    ],
  },
  '3': {
    width: 58,
    paths: [
      'M 11 25 C 14.5 18 21.5 14.5 30 14.5 C 41.5 14.5 48.5 21 48.5 30.5 C 48.5 40 41.5 46.8 29.5 47.5 L 25.5 47.5',
      'M 29.5 47.5 C 43 48 51 55.5 51 66.5 C 51 78.5 42 85.5 29 85.5 C 19.5 85.5 12.5 81.8 9 74.5',
    ],
  },
  '4': {
    width: 62,
    paths: [
      'M 42 85 L 42 15 L 8.5 62.5 L 55 62.5',
    ],
  },
  '5': {
    width: 58,
    paths: [
      'M 48 15 L 15 15 L 12 46.5 C 16.5 42.5 22.5 40.5 29.5 40.5 C 42.5 40.5 50.5 49.5 50.5 62.5 C 50.5 76.5 41 85.5 28 85.5 C 18.5 85.5 12 81.8 8.5 75',
    ],
  },
  '6': {
    width: 58,
    paths: [
      'M 45.5 20.5 C 41.5 16.2 36.2 14.5 30.5 14.5 C 16.8 14.5 9 28 9 53.5 C 9 74.5 17.2 85.5 30.5 85.5 C 43 85.5 50.5 76.5 50.5 63.5 C 50.5 51 42.5 42.5 30.5 42.5 C 19.5 42.5 11.2 49.5 9 61',
    ],
  },
  '7': {
    width: 56,
    paths: [
      'M 8.5 15 L 49 15 L 22 85',
    ],
  },
  '8': {
    width: 58,
    paths: [
      'M 29 14.5 C 39.5 14.5 46.5 20.8 46.5 30 C 46.5 39 39.5 46.5 29 46.5 C 18.5 46.5 11.5 39 11.5 30 C 11.5 20.8 18.5 14.5 29 14.5 Z',
      'M 29 46.5 C 42 46.5 50.5 54 50.5 65.8 C 50.5 77.8 41.5 85.5 29 85.5 C 16.5 85.5 7.5 77.8 7.5 65.8 C 7.5 54 16 46.5 29 46.5 Z',
    ],
  },
  '9': {
    width: 58,
    paths: [
      'M 12.5 79.5 C 16.5 83.8 21.8 85.5 27.5 85.5 C 41.2 85.5 49 72 49 46.5 C 49 25.5 40.8 14.5 27.5 14.5 C 15 14.5 7.5 23.5 7.5 36.5 C 7.5 49 15.5 57.5 27.5 57.5 C 38.5 57.5 46.8 50.5 49 39',
    ],
  },
};

export interface ComposedNumberLayout {
  viewBoxY: number;
  viewBoxWidth: number;
  viewBoxHeight: number;
  glyphs: { char: string; x: number; def: DigitGlyphDef }[];
}

/**
 * Computes tight, optically balanced horizontal layout for any digit string ("0".."200"+).
 */
export function composeNumberGlyphLayout(numStr: string): ComposedNumberLayout {
  const digits = numStr.replace(/[^0-9]/g, '').split('');
  if (digits.length === 0) {
    return {
      viewBoxY: MEXT_DIGIT_METRICS.viewBoxY,
      viewBoxWidth: MEXT_DIGIT_METRICS.singleMinWidth,
      viewBoxHeight: MEXT_DIGIT_METRICS.height,
      glyphs: [],
    };
  }

  let totalAdvance = 0;
  const placed: { char: string; x: number; def: DigitGlyphDef }[] = [];

  for (let i = 0; i < digits.length; i++) {
    const ch = digits[i];
    const def = MEXT_DIGIT_GLYPHS[ch];
    if (!def) continue;
    if (placed.length > 0) {
      totalAdvance += MEXT_DIGIT_METRICS.gap;
    }
    placed.push({ char: ch, x: totalAdvance, def });
    totalAdvance += def.width;
  }

  // Tight framing so both single digits and multi-digit numbers fill flashcards generously
  const minWidth =
    digits.length === 1
      ? MEXT_DIGIT_METRICS.singleMinWidth
      : totalAdvance + MEXT_DIGIT_METRICS.padX * 2;
  const viewBoxWidth = Math.max(minWidth, totalAdvance + MEXT_DIGIT_METRICS.padX * 2);
  const offsetX = (viewBoxWidth - totalAdvance) / 2;

  return {
    viewBoxY: MEXT_DIGIT_METRICS.viewBoxY,
    viewBoxWidth,
    viewBoxHeight: MEXT_DIGIT_METRICS.height,
    glyphs: placed.map((item) => ({
      ...item,
      x: Number((item.x + offsetX).toFixed(2)),
    })),
  };
}
