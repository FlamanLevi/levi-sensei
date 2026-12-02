/**
 * Authentic MEXT Elementary Schoolbook Vector Glyph Geometry
 *
 * Pure mathematical SVG <path> definitions for all 52 English letters (A-Z, a-z)
 * and 10 digits (0-9). Zero external web fonts required, ensuring pixel-identical
 * textbook letterforms inside both inline React SVGs and <img src="data:image/svg+xml,...">
 * across iPads, Windows Dynabooks, Android tablets, and 16:9 classroom projectors.
 *
 * Enlarged Classroom MEXT 4-Line Coordinate System (Letters: viewBox 0 3 100 92):
 *   - Line 1 (Cap / Ascender Line):  y = 8
 *   - Line 2 (Midline / x-height):   y = 33  (ascender band = 25)
 *   - Line 3 (Signature Baseline):   y = 68  (x-height band = 35 -> authentic 58% MEXT ratio!)
 *   - Line 4 (Descender Line):       y = 91  (descender band = 23)
 *
 * Stroke width = 6.4 (radius = 3.2):
 *   - Flat cap centers sit at CAP = 11.2   -> outer ink edge at 8.0 (Line 1)
 *   - Flat x-height centers at MID = 36.2  -> outer ink edge at 33.0 (Line 2)
 *   - Flat baseline centers at BASE = 64.8 -> outer ink edge flush on 68.0 (Line 3)
 *   - Descender centers at DESC = 87.8     -> outer ink edge at 91.0 (Line 4)
 *
 * Pedagogical Hallmarks:
 *   - Authentic circular single-story lowercase 'a' and 'g'
 *   - Clear top & bottom bars on uppercase 'I' (distinct from lowercase 'l' and digit '1')
 *   - Clean straight lowercase 'l', curved-foot 't', textbook hooked 'f', 'j', 'q', diagonal 'y'
 *   - Bold borderless schoolbook digits '0'-'9' filling 91% of vertical viewBox height
 */

export const MEXT_LETTER_METRICS = {
  viewBoxX: 0,
  viewBoxY: 3,
  viewBoxWidth: 100,
  viewBoxHeight: 92,
  strokeWidth: 6.4,
  line1Cap: 8,
  line2Mid: 33,
  line3Base: 68,
  line4Desc: 91,
  guideX1: 4,
  guideX2: 96,
} as const;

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
// Stroke = 6.4 (R = 3.2):
// CAP = 11.2, MID = 36.2, BASE = 64.8, DESC = 87.8
// Center X = 50, Uppercase center Y = 38.0 (height 53.6)
// Lowercase bowl center Y = 50.5 (height 28.6 -> ~28.6 diameter circular bowls!)

export const MEXT_LETTER_GLYPHS: Record<string, LetterGlyphDef> = {
  // =========================================================================
  // UPPERCASE A - Z (Cap Line 8 -> Baseline 68, tall bold classroom scale)
  // =========================================================================
  A: {
    paths: [
      'M 25.5 64.8 L 50 11.2 L 74.5 64.8',
      'M 33.5 49 L 66.5 49',
    ],
  },
  B: {
    paths: [
      'M 30 11.2 L 30 64.8',
      'M 30 11.2 L 52.5 11.2 C 63.5 11.2 68.5 16.5 68.5 23.8 C 68.5 31 63 36.5 52 36.5 L 30 36.5',
      'M 30 36.5 L 55 36.5 C 66.8 36.5 72.5 42.2 72.5 50.8 C 72.5 59.4 66.5 64.8 54.5 64.8 L 30 64.8',
    ],
  },
  C: {
    paths: [
      'M 72 20 C 67.5 13.5 60 10.6 51 10.6 C 34.8 10.6 25 22 25 38 C 25 54 34.8 65.4 51 65.4 C 60.2 65.4 67.8 62 72.2 55.2',
    ],
  },
  D: {
    paths: [
      'M 29 11.2 L 29 64.8',
      'M 29 11.2 L 47 11.2 C 64.2 11.2 73.5 21.5 73.5 38 C 73.5 54.5 64.2 64.8 47 64.8 L 29 64.8',
    ],
  },
  E: {
    paths: [
      'M 69.5 11.2 L 31 11.2 L 31 64.8 L 70.5 64.8',
      'M 31 37 L 64 37',
    ],
  },
  F: {
    paths: [
      'M 70 11.2 L 32 11.2 L 32 64.8',
      'M 32 37.5 L 64 37.5',
    ],
  },
  G: {
    paths: [
      'M 72 19.5 C 67.5 13.2 60.2 10.6 51.2 10.6 C 34.8 10.6 25 22 25 38 C 25 54 34.8 65.4 51.5 65.4 C 62.5 65.4 70.5 60.5 74 53 L 74 40 L 54.5 40',
    ],
  },
  H: {
    paths: [
      'M 28.5 11.2 L 28.5 64.8',
      'M 71.5 11.2 L 71.5 64.8',
      'M 28.5 37.5 L 71.5 37.5',
    ],
  },
  // Classic MEXT serif-barred uppercase I (unmistakable from l and 1)
  I: {
    paths: [
      'M 36 11.2 L 64 11.2',
      'M 50 11.2 L 50 64.8',
      'M 36 64.8 L 64 64.8',
    ],
  },
  J: {
    paths: [
      'M 63 11.2 L 63 48 C 63 59 56.2 65.4 46 65.4 C 37.8 65.4 32.5 61 30 54.5',
    ],
  },
  K: {
    paths: [
      'M 30.5 11.2 L 30.5 64.8',
      'M 70 11.2 L 32 41.8',
      'M 43 33.8 L 71.5 64.8',
    ],
  },
  L: {
    paths: [
      'M 32 11.2 L 32 64.8 L 70 64.8',
    ],
  },
  M: {
    paths: [
      'M 21 64.8 L 21 11.2 L 50 56.5 L 79 11.2 L 79 64.8',
    ],
  },
  N: {
    paths: [
      'M 28 64.8 L 28 11.2 L 72 64.8 L 72 11.2',
    ],
  },
  O: {
    paths: [
      'M 50 10.6 C 65.5 10.6 75 21.8 75 38 C 75 54.2 65.5 65.4 50 65.4 C 34.5 65.4 25 54.2 25 38 C 25 21.8 34.5 10.6 50 10.6 Z',
    ],
  },
  P: {
    paths: [
      'M 31.5 64.8 L 31.5 11.2 L 54 11.2 C 65.5 11.2 71.8 17.2 71.8 26.2 C 71.8 35.2 65.5 41 54 41 L 31.5 41',
    ],
  },
  Q: {
    paths: [
      'M 50 10.6 C 65.2 10.6 74.5 21.8 74.5 38 C 74.5 54.2 65.2 65.4 50 65.4 C 34.8 65.4 25.5 54.2 25.5 38 C 25.5 21.8 34.8 10.6 50 10.6 Z',
      'M 56.5 51.5 L 75 67.5',
    ],
  },
  R: {
    paths: [
      'M 31 64.8 L 31 11.2 L 53.5 11.2 C 65 11.2 70.8 17 70.8 25.8 C 70.8 34.5 65 40 53.5 40 L 31 40',
      'M 51.5 40 L 72 64.8',
    ],
  },
  S: {
    paths: [
      'M 69 19 C 65 13 58.2 10.6 50 10.6 C 37.5 10.6 30.2 16.2 30.2 24.4 C 30.2 32.4 36.8 35.8 49.5 38.2 C 63.5 40.8 71.2 44.8 71.2 53.4 C 71.2 61.2 63.2 65.4 50.5 65.4 C 40 65.4 32.5 62 28.5 55.2',
    ],
  },
  T: {
    paths: [
      'M 24.5 11.2 L 75.5 11.2',
      'M 50 11.2 L 50 64.8',
    ],
  },
  U: {
    paths: [
      'M 29 11.2 L 29 45.8 C 29 58.5 37.5 65.4 50 65.4 C 62.5 65.4 71 58.5 71 45.8 L 71 11.2',
    ],
  },
  V: {
    paths: [
      'M 25.5 11.2 L 50 64.8 L 74.5 11.2',
    ],
  },
  W: {
    paths: [
      'M 18 11.2 L 32.5 64.8 L 50 19 L 67.5 64.8 L 82 11.2',
    ],
  },
  X: {
    paths: [
      'M 28 11.2 L 72 64.8',
      'M 72 11.2 L 28 64.8',
    ],
  },
  Y: {
    paths: [
      'M 26 11.2 L 50 40 L 74 11.2',
      'M 50 40 L 50 64.8',
    ],
  },
  Z: {
    paths: [
      'M 28 11.2 L 72 11.2 L 28 64.8 L 72 64.8',
    ],
  },

  // =========================================================================
  // LOWERCASE a - z (Authentic MEXT Single-Story Manuscript — Large 58% x-height!)
  // Circular bowls: width ~29.2 vs height ~29.4 (center Y = 50.5, MID = 36.2, BASE = 64.8)
  // Ascenders -> Line 1 = 8 (CAP 11.2), Descenders -> Line 4 = 91 (DESC 87.8)
  // =========================================================================
  a: {
    paths: [
      'M 64.5 50.5 C 64.5 59.5 58.4 65.3 49.8 65.3 C 41.2 65.3 35.3 59.3 35.3 50.5 C 35.3 41.7 41.2 35.7 49.8 35.7 C 58.4 35.7 64.5 41.5 64.5 50.5 Z',
      'M 64.5 36.2 L 64.5 64.8',
    ],
  },
  b: {
    paths: [
      'M 35.5 11.2 L 35.5 64.8',
      'M 35.5 50.5 C 35.5 41.5 41.6 35.7 50.2 35.7 C 58.8 35.7 64.7 41.7 64.7 50.5 C 64.7 59.3 58.8 65.3 50.2 65.3 C 41.6 65.3 35.5 59.5 35.5 50.5',
    ],
  },
  c: {
    paths: [
      'M 63.8 41.6 C 60.8 37.5 56 35.7 50.6 35.7 C 41.5 35.7 35.5 41.7 35.5 50.5 C 35.5 59.3 41.5 65.3 50.6 65.3 C 56.2 65.3 61 63.4 64.2 59',
    ],
  },
  d: {
    paths: [
      'M 64.5 11.2 L 64.5 64.8',
      'M 64.5 50.5 C 64.5 59.5 58.4 65.3 49.8 65.3 C 41.2 65.3 35.3 59.3 35.3 50.5 C 35.3 41.7 41.2 35.7 49.8 35.7 C 58.4 35.7 64.5 41.5 64.5 50.5',
    ],
  },
  e: {
    paths: [
      'M 35.8 49.5 L 64.5 49.5 C 64.5 41.2 58.6 35.7 50.2 35.7 C 41.5 35.7 35.5 41.7 35.5 50.5 C 35.5 59.4 41.5 65.3 50.8 65.3 C 56.5 65.3 60.8 63.4 63.6 60',
    ],
  },
  f: {
    paths: [
      'M 62.5 12.8 C 60 11 57 10.6 54.2 11.4 C 49.6 12.8 47.5 17 47.5 23 L 47.5 64.8',
      'M 37 36.2 L 61 36.2',
    ],
  },
  g: {
    paths: [
      'M 64.5 50.5 C 64.5 59.5 58.4 65.3 49.8 65.3 C 41.2 65.3 35.3 59.3 35.3 50.5 C 35.3 41.7 41.2 35.7 49.8 35.7 C 58.4 35.7 64.5 41.5 64.5 50.5 Z',
      'M 64.5 36.2 L 64.5 75.5 C 64.5 84.2 58.2 88.2 49.8 88.2 C 42.8 88.2 38.2 85.6 36 81.8',
    ],
  },
  h: {
    paths: [
      'M 36 11.2 L 36 64.8',
      'M 36 47.5 C 36.8 39.8 42.5 35.7 50.2 35.7 C 59 35.7 64 41 64 49.5 L 64 64.8',
    ],
  },
  i: {
    paths: [
      'M 50 36.2 L 50 64.8',
    ],
    dots: [{ cx: 50, cy: 21, r: 4.0 }],
  },
  j: {
    paths: [
      'M 55.5 36.2 L 55.5 76 C 55.5 84.4 50.8 88.2 43.2 88.2 C 39.5 88.2 36.8 87.2 35 85.6',
    ],
    dots: [{ cx: 55.5, cy: 21, r: 4.0 }],
  },
  k: {
    paths: [
      'M 36.5 11.2 L 36.5 64.8',
      'M 63.5 36.2 L 37.8 53',
      'M 46.2 47.8 L 65 64.8',
    ],
  },
  l: {
    paths: [
      'M 50 11.2 L 50 64.8',
    ],
  },
  m: {
    paths: [
      'M 23.5 36.2 L 23.5 64.8',
      'M 23.5 46.8 C 24.2 39.6 29.2 35.7 36.8 35.7 C 44.8 35.7 50 40.4 50 48.4 L 50 64.8',
      'M 50 46.8 C 50.7 39.6 55.7 35.7 63.2 35.7 C 71.2 35.7 76.5 40.4 76.5 48.4 L 76.5 64.8',
    ],
  },
  n: {
    paths: [
      'M 36 36.2 L 36 64.8',
      'M 36 47.5 C 36.8 39.8 42.5 35.7 50.2 35.7 C 59 35.7 64 41 64 49.5 L 64 64.8',
    ],
  },
  o: {
    paths: [
      'M 50 35.7 C 58.6 35.7 64.7 41.7 64.7 50.5 C 64.7 59.3 58.6 65.3 50 65.3 C 41.4 65.3 35.3 59.3 35.3 50.5 C 35.3 41.7 41.4 35.7 50 35.7 Z',
    ],
  },
  p: {
    paths: [
      'M 35.5 36.2 L 35.5 87.8',
      'M 35.5 50.5 C 35.5 41.5 41.6 35.7 50.2 35.7 C 58.8 35.7 64.7 41.7 64.7 50.5 C 64.7 59.3 58.8 65.3 50.2 65.3 C 41.6 65.3 35.5 59.5 35.5 50.5',
    ],
  },
  q: {
    paths: [
      'M 64.5 50.5 C 64.5 59.5 58.4 65.3 49.8 65.3 C 41.2 65.3 35.3 59.3 35.3 50.5 C 35.3 41.7 41.2 35.7 49.8 35.7 C 58.4 35.7 64.5 41.5 64.5 50.5 Z',
      'M 64.5 36.2 L 64.5 87.8 L 71.5 81.2',
    ],
  },
  r: {
    paths: [
      'M 40.5 36.2 L 40.5 64.8',
      'M 40.5 47.8 C 41.8 39.8 47.2 35.7 54.8 35.7 C 58.2 35.7 60.8 36.8 62.5 38.6',
    ],
  },
  s: {
    paths: [
      'M 62.2 40.5 C 59.6 37.2 55.2 35.7 50 35.7 C 42.2 35.7 37.2 39.2 37.2 44 C 37.2 48.6 41.8 50 50.2 51.2 C 58.8 52.4 63.5 54.4 63.5 59.2 C 63.5 63.2 58 65.3 50.2 65.3 C 43.8 65.3 39 63.4 36.2 59.6',
    ],
  },
  t: {
    paths: [
      'M 48 19.5 L 48 56 C 48 62 51.4 65.2 56.8 65.2 C 59.4 65.2 61.5 64.6 63 63.6',
      'M 38 36.2 L 61 36.2',
    ],
  },
  u: {
    paths: [
      'M 36 36.2 L 36 52.8 C 36 61.2 41.4 65.3 49.8 65.3 C 57.6 65.3 63.2 61 64 53.2',
      'M 64 36.2 L 64 64.8',
    ],
  },
  v: {
    paths: [
      'M 35.5 36.2 L 50 64.8 L 64.5 36.2',
    ],
  },
  w: {
    paths: [
      'M 24 36.2 L 36.8 64.8 L 50 39.5 L 63.2 64.8 L 76 36.2',
    ],
  },
  x: {
    paths: [
      'M 36.5 36.2 L 63.5 64.8',
      'M 63.5 36.2 L 36.5 64.8',
    ],
  },
  y: {
    paths: [
      'M 35.5 36.2 L 50 64.8',
      'M 64.5 36.2 L 40.5 87.8',
    ],
  },
  z: {
    paths: [
      'M 36.5 36.2 L 63.5 36.2 L 36.5 64.8 L 63.5 64.8',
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
