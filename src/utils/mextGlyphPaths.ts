/**
 * Authentic MEXT Elementary Schoolbook Vector Glyph Geometry
 *
 * Pure mathematical SVG <path> definitions for all 52 English letters (A-Z, a-z)
 * and 10 digits (0-9). Zero external web fonts required, ensuring pixel-identical
 * textbook letterforms inside both inline React SVGs and <img src="data:image/svg+xml,...">
 * across iPads, Windows Dynabooks, Android tablets, and 16:9 classroom projectors.
 *
 * MEXT 4-Line Coordinate System (Letters: viewBox 0 0 100 100):
 *   - Line 1 (Cap / Ascender Line):  y = 14
 *   - Line 2 (Midline / x-height):   y = 40  (band = 26)
 *   - Line 3 (Signature Baseline):   y = 66  (band = 26)
 *   - Line 4 (Descender Line):       y = 92  (band = 26)
 *
 * Stroke width = 5.4 (radius = 2.7):
 *   - Flat cap centers sit at CAP = 16.7   -> outer ink edge at 14.0 (Line 1)
 *   - Flat x-height centers at MID = 42.7  -> outer ink edge at 40.0 (Line 2)
 *   - Flat baseline centers at BASE = 63.3 -> outer ink edge flush on 66.0 (Line 3)
 *   - Descender centers at DESC = 89.3     -> outer ink edge at 92.0 (Line 4)
 *
 * Pedagogical Hallmarks:
 *   - Authentic circular-tall single-story lowercase 'a' and 'g'
 *   - Clear top & bottom bars on uppercase 'I' (distinct from lowercase 'l' and digit '1')
 *   - Clean straight lowercase 'l', curved-foot 't', textbook hooked 'f', 'j', 'q', diagonal 'y'
 *   - Bold borderless schoolbook digits '0'-'9' with clear angled flag on '1', triangle '4', Japanese '7'
 */

export const MEXT_LETTER_METRICS = {
  viewBoxWidth: 100,
  viewBoxHeight: 100,
  strokeWidth: 5.4,
  line1Cap: 14,
  line2Mid: 40,
  line3Base: 66,
  line4Desc: 92,
  guideX1: 8,
  guideX2: 92,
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
  /** Stroke paths drawn in [0..width] x [0..100] with strokeWidth = 9.4 */
  paths: readonly string[];
}

export const MEXT_DIGIT_METRICS = {
  height: 100,
  strokeWidth: 9.4,
  gap: 5,
  padX: 12,
} as const;

// Helper coordinates (documented for maintainability):
// Stroke = 5.4 (R = 2.7):
// CAP = 16.7, MID = 42.7, BASE = 63.3, DESC = 89.3
// Center X = 50, Lowercase bowl center Y = 53.0 (radius ~10.6 -> ~21.2 diameter)

export const MEXT_LETTER_GLYPHS: Record<string, LetterGlyphDef> = {
  // =========================================================================
  // UPPERCASE A - Z (Cap Line 14 -> Baseline 66)
  // =========================================================================
  A: {
    paths: [
      'M 28.5 63.3 L 50 16.7 L 71.5 63.3',
      'M 35.5 49.5 L 64.5 49.5',
    ],
  },
  B: {
    paths: [
      'M 32.5 16.7 L 32.5 63.3',
      'M 32.5 16.7 L 52 16.7 C 62 16.7 66 21.5 66 27.8 C 66 34.2 61 38.8 51.5 38.8 L 32.5 38.8',
      'M 32.5 38.8 L 54 38.8 C 64.5 38.8 69.5 43.8 69.5 51.2 C 69.5 58.6 64 63.3 53.5 63.3 L 32.5 63.3',
    ],
  },
  C: {
    paths: [
      'M 69 24.5 C 65 18.8 58.5 16.2 50.8 16.2 C 36.8 16.2 28 26 28 40 C 28 54 36.8 63.8 50.8 63.8 C 58.8 63.8 65.2 60.8 69.2 54.8',
    ],
  },
  D: {
    paths: [
      'M 31.5 16.7 L 31.5 63.3',
      'M 31.5 16.7 L 47.5 16.7 C 62.5 16.7 70.5 25.6 70.5 40 C 70.5 54.4 62.5 63.3 47.5 63.3 L 31.5 63.3',
    ],
  },
  E: {
    paths: [
      'M 67 16.7 L 33.5 16.7 L 33.5 63.3 L 68 63.3',
      'M 33.5 39.2 L 62 39.2',
    ],
  },
  F: {
    paths: [
      'M 67.5 16.7 L 34.5 16.7 L 34.5 63.3',
      'M 34.5 39.5 L 62 39.5',
    ],
  },
  G: {
    paths: [
      'M 69 24 C 65 18.6 58.8 16.2 51 16.2 C 36.8 16.2 28 26 28 40 C 28 54 36.8 63.8 51.2 63.8 C 61 63.8 67.8 59.5 70.8 53 L 70.8 41.5 L 54 41.5',
    ],
  },
  H: {
    paths: [
      'M 31.5 16.7 L 31.5 63.3',
      'M 68.5 16.7 L 68.5 63.3',
      'M 31.5 39.5 L 68.5 39.5',
    ],
  },
  // Classic MEXT serif-barred uppercase I (unmistakable from l and 1)
  I: {
    paths: [
      'M 38 16.7 L 62 16.7',
      'M 50 16.7 L 50 63.3',
      'M 38 63.3 L 62 63.3',
    ],
  },
  J: {
    paths: [
      'M 61 16.7 L 61 48.8 C 61 58.2 55.2 63.8 46.5 63.8 C 39.2 63.8 34.8 60 32.8 54.2',
    ],
  },
  K: {
    paths: [
      'M 33 16.7 L 33 63.3',
      'M 67 16.7 L 34.2 43.2',
      'M 44 36.2 L 68.5 63.3',
    ],
  },
  L: {
    paths: [
      'M 34.5 16.7 L 34.5 63.3 L 67.5 63.3',
    ],
  },
  M: {
    paths: [
      'M 24.5 63.3 L 24.5 16.7 L 50 56.5 L 75.5 16.7 L 75.5 63.3',
    ],
  },
  N: {
    paths: [
      'M 30.5 63.3 L 30.5 16.7 L 69.5 63.3 L 69.5 16.7',
    ],
  },
  O: {
    paths: [
      'M 50 16.2 C 63.5 16.2 72 25.8 72 40 C 72 54.2 63.5 63.8 50 63.8 C 36.5 63.8 28 54.2 28 40 C 28 25.8 36.5 16.2 50 16.2 Z',
    ],
  },
  P: {
    paths: [
      'M 34 63.3 L 34 16.7 L 53.5 16.7 C 63.5 16.7 69 22 69 29.8 C 69 37.6 63.5 42.6 53.5 42.6 L 34 42.6',
    ],
  },
  Q: {
    paths: [
      'M 50 16.2 C 63.5 16.2 71.5 25.8 71.5 40 C 71.5 54.2 63.5 63.8 50 63.8 C 36.5 63.8 28.5 54.2 28.5 40 C 28.5 25.8 36.5 16.2 50 16.2 Z',
      'M 55.5 51.5 L 72 65.5',
    ],
  },
  R: {
    paths: [
      'M 33.5 63.3 L 33.5 16.7 L 53 16.7 C 63 16.7 68 21.8 68 29.5 C 68 37 63 41.8 53 41.8 L 33.5 41.8',
      'M 51.5 41.8 L 69 63.3',
    ],
  },
  S: {
    paths: [
      'M 66.5 23.6 C 63 18.4 57.2 16.2 50 16.2 C 39.2 16.2 32.8 21.2 32.8 28.2 C 32.8 35.2 38.4 38 49.5 40.1 C 61.8 42.4 68.5 45.8 68.5 53.3 C 68.5 60.2 61.5 63.8 50.5 63.8 C 41.2 63.8 34.8 60.8 31.2 55',
    ],
  },
  T: {
    paths: [
      'M 27.5 16.7 L 72.5 16.7',
      'M 50 16.7 L 50 63.3',
    ],
  },
  U: {
    paths: [
      'M 31.5 16.7 L 31.5 46.8 C 31.5 57.8 39 63.8 50 63.8 C 61 63.8 68.5 57.8 68.5 46.8 L 68.5 16.7',
    ],
  },
  V: {
    paths: [
      'M 28.5 16.7 L 50 63.3 L 71.5 16.7',
    ],
  },
  W: {
    paths: [
      'M 21.5 16.7 L 34.5 63.3 L 50 23.5 L 65.5 63.3 L 78.5 16.7',
    ],
  },
  X: {
    paths: [
      'M 30.5 16.7 L 69.5 63.3',
      'M 69.5 16.7 L 30.5 63.3',
    ],
  },
  Y: {
    paths: [
      'M 29 16.7 L 50 41.8 L 71 16.7',
      'M 50 41.8 L 50 63.3',
    ],
  },
  Z: {
    paths: [
      'M 31 16.7 L 69 16.7 L 31 63.3 L 69 63.3',
    ],
  },

  // =========================================================================
  // LOWERCASE a - z (Authentic MEXT Single-Story Manuscript)
  // Balanced circular-tall bowls (width ~22 vs height ~21.2) matching UD Digi Kyokasho
  // x-height Line 2 = 40 (MID 42.7) -> Baseline Line 3 = 66 (BASE 63.3)
  // Ascenders -> Line 1 = 14 (CAP 16.7), Descenders -> Line 4 = 92 (DESC 89.3)
  // =========================================================================
  // Single-story MEXT 'a': round circular bowl + straight vertical right stem
  a: {
    paths: [
      'M 61 53 C 61 59.6 56.2 63.7 49.8 63.7 C 43.2 63.7 38.8 59.4 38.8 53 C 38.8 46.6 43.2 42.3 49.8 42.3 C 56.2 42.3 61 46.4 61 53 Z',
      'M 61 42.7 L 61 63.3',
    ],
  },
  b: {
    paths: [
      'M 39 16.7 L 39 63.3',
      'M 39 53 C 39 46.4 43.8 42.3 50.2 42.3 C 56.8 42.3 61.2 46.6 61.2 53 C 61.2 59.4 56.8 63.7 50.2 63.7 C 43.8 63.7 39 59.6 39 53',
    ],
  },
  c: {
    paths: [
      'M 60.5 46.6 C 58.2 43.6 54.6 42.3 50.5 42.3 C 43.6 42.3 39 46.6 39 53 C 39 59.4 43.6 63.7 50.5 63.7 C 54.8 63.7 58.4 62.3 60.8 59.2',
    ],
  },
  d: {
    paths: [
      'M 61 16.7 L 61 63.3',
      'M 61 53 C 61 59.6 56.2 63.7 49.8 63.7 C 43.2 63.7 38.8 59.4 38.8 53 C 38.8 46.6 43.2 42.3 49.8 42.3 C 56.2 42.3 61 46.4 61 53',
    ],
  },
  e: {
    paths: [
      'M 39.2 52.2 L 61 52.2 C 61 46.2 56.6 42.3 50.2 42.3 C 43.6 42.3 39 46.6 39 53 C 39 59.5 43.6 63.7 50.6 63.7 C 55 63.7 58.2 62.3 60.4 59.8',
    ],
  },
  f: {
    paths: [
      'M 60.5 18.2 C 58.4 16.6 55.8 16.3 53.5 17 C 49.8 18.1 48 21.8 48 27 L 48 63.3',
      'M 39.5 42.7 L 59 42.7',
    ],
  },
  // Single-story MEXT 'g': circular bowl on baseline + clean descender hook to Line 4
  g: {
    paths: [
      'M 61 53 C 61 59.6 56.2 63.7 49.8 63.7 C 43.2 63.7 38.8 59.4 38.8 53 C 38.8 46.6 43.2 42.3 49.8 42.3 C 56.2 42.3 61 46.4 61 53 Z',
      'M 61 42.7 L 61 77 C 61 85.6 55.8 89.6 49.2 89.6 C 43.5 89.6 39.8 87 38 83.2',
    ],
  },
  h: {
    paths: [
      'M 39 16.7 L 39 63.3',
      'M 39 51 C 39.6 45.4 44.2 42.3 50.2 42.3 C 57 42.3 61 46.2 61 52.6 L 61 63.3',
    ],
  },
  i: {
    paths: [
      'M 50 42.7 L 50 63.3',
    ],
    dots: [{ cx: 50, cy: 29, r: 3.3 }],
  },
  j: {
    paths: [
      'M 54.5 42.7 L 54.5 77.2 C 54.5 85.4 50.5 89.6 44.2 89.6 C 41.2 89.6 39 88.6 37.5 87.2',
    ],
    dots: [{ cx: 54.5, cy: 29, r: 3.3 }],
  },
  k: {
    paths: [
      'M 39.5 16.7 L 39.5 63.3',
      'M 60.5 42.7 L 40.5 54.8',
      'M 47 51 L 61.5 63.3',
    ],
  },
  // Clean straight MEXT lowercase 'l' (contrasts clearly with barred 'I' and flagged '1')
  l: {
    paths: [
      'M 50 16.7 L 50 63.3',
    ],
  },
  m: {
    paths: [
      'M 29 42.7 L 29 63.3',
      'M 29 50.5 C 29.5 45.2 33.6 42.3 39.5 42.3 C 45.8 42.3 50 45.6 50 51.6 L 50 63.3',
      'M 50 50.5 C 50.5 45.2 54.6 42.3 60.5 42.3 C 66.8 42.3 71 45.6 71 51.6 L 71 63.3',
    ],
  },
  n: {
    paths: [
      'M 39 42.7 L 39 63.3',
      'M 39 51 C 39.6 45.4 44.2 42.3 50.2 42.3 C 57 42.3 61 46.2 61 52.6 L 61 63.3',
    ],
  },
  o: {
    paths: [
      'M 50 42.3 C 56.6 42.3 61.2 46.6 61.2 53 C 61.2 59.4 56.6 63.7 50 63.7 C 43.4 63.7 38.8 59.4 38.8 53 C 38.8 46.6 43.4 42.3 50 42.3 Z',
    ],
  },
  p: {
    paths: [
      'M 39 42.7 L 39 89.3',
      'M 39 53 C 39 46.4 43.8 42.3 50.2 42.3 C 56.8 42.3 61.2 46.6 61.2 53 C 61.2 59.4 56.8 63.7 50.2 63.7 C 43.8 63.7 39 59.6 39 53',
    ],
  },
  // Classic MEXT 'q' with clean upward-right textbook tail (distinct from 'g' and 'p')
  q: {
    paths: [
      'M 61 53 C 61 59.6 56.2 63.7 49.8 63.7 C 43.2 63.7 38.8 59.4 38.8 53 C 38.8 46.6 43.2 42.3 49.8 42.3 C 56.2 42.3 61 46.4 61 53 Z',
      'M 61 42.7 L 61 89.3 L 67 83.4',
    ],
  },
  r: {
    paths: [
      'M 42.5 42.7 L 42.5 63.3',
      'M 42.5 51.2 C 43.5 45.4 47.8 42.3 53.8 42.3 C 56.6 42.3 58.6 43.1 60 44.5',
    ],
  },
  s: {
    paths: [
      'M 59.5 45.8 C 57.5 43.4 54 42.3 50 42.3 C 44 42.3 40 44.9 40 48.3 C 40 51.6 43.6 52.5 50.2 53.4 C 56.8 54.3 60.5 55.8 60.5 59.2 C 60.5 62.2 56.2 63.7 50.2 63.7 C 45.2 63.7 41.5 62.3 39.2 59.6',
    ],
  },
  t: {
    paths: [
      'M 48.2 26.5 L 48.2 56.2 C 48.2 61.2 51 63.6 55.5 63.6 C 57.5 63.6 59.2 63.1 60.5 62.4',
      'M 40 42.7 L 59 42.7',
    ],
  },
  u: {
    paths: [
      'M 39 42.7 L 39 54.6 C 39 60.8 43.2 63.7 49.8 63.7 C 56 63.7 60.4 60.6 61 54.8',
      'M 61 42.7 L 61 63.3',
    ],
  },
  v: {
    paths: [
      'M 39 42.7 L 50 63.3 L 61 42.7',
    ],
  },
  w: {
    paths: [
      'M 29.5 42.7 L 39.5 63.3 L 50 45 L 60.5 63.3 L 70.5 42.7',
    ],
  },
  x: {
    paths: [
      'M 39.5 42.7 L 60.5 63.3',
      'M 60.5 42.7 L 39.5 63.3',
    ],
  },
  // Classic MEXT diagonal 'y' resting at baseline and dropping cleanly to Line 4
  y: {
    paths: [
      'M 39 42.7 L 50 63.3',
      'M 61 42.7 L 42 89.3',
    ],
  },
  z: {
    paths: [
      'M 39.5 42.7 L 60.5 42.7 L 39.5 63.3 L 60.5 63.3',
    ],
  },
};

// =========================================================================
// MEXT SCHOOLBOOK DIGITS 0 - 9
// Bold, borderless classroom numerals (height = 100, ink spans y = 10..90)
// Stroke width = 9.4 (radius = 4.7), flat centers y = 15..85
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
      viewBoxWidth: 100,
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

  // Keep single digits in a crisp 100x100 square; multi-digit numbers expand gracefully
  const minWidth = digits.length === 1 ? 100 : totalAdvance + MEXT_DIGIT_METRICS.padX * 2;
  const viewBoxWidth = Math.max(minWidth, totalAdvance + MEXT_DIGIT_METRICS.padX * 2);
  const offsetX = (viewBoxWidth - totalAdvance) / 2;

  return {
    viewBoxWidth,
    viewBoxHeight: MEXT_DIGIT_METRICS.height,
    glyphs: placed.map((item) => ({
      ...item,
      x: Number((item.x + offsetX).toFixed(2)),
    })),
  };
}
