/**
 * vocabTypography.ts
 * Shared zero-reflow Canvas text-fitting engine and percentile-calibrated
 * classroom typography helpers grounded in the verified MEXT vocabulary dataset:
 *
 * Core curriculum percentiles (870 textbook entries):
 *   - English length:   P50=6, P75=9, P90=13, P95=15, MAX=31 (44 w/ expanded flags)
 *   - English max word: P50=6, P75=7, P90=9,  P95=10, MAX=13
 *   - Japanese length:  P50=3, P75=4, P90=6,  P95=7,  MAX=12 (26 w/ expanded flags)
 *   - Furigana length:  P50=4, P75=6, P90=8,  P95=9,  MAX=16 (26 w/ expanded flags)
 */

export type VocabSlotPreset = 'hero' | 'stage' | 'card' | 'choice' | 'compact';

const NB_HYPHEN = '\u2011';
const NB_SPACE = '\u00A0';

let sharedMeasureCanvas: HTMLCanvasElement | null = null;
let sharedMeasureCtx: CanvasRenderingContext2D | null = null;

function getMeasureContext(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!sharedMeasureCtx) {
    sharedMeasureCanvas = document.createElement('canvas');
    sharedMeasureCtx = sharedMeasureCanvas.getContext('2d');
  }
  return sharedMeasureCtx;
}

/**
 * Formats English vocabulary display strings so CSS never creates awkward splits:
 * - Short hyphenated tokens (e.g. "T-shirt", "wake-up", "e-mail") use a non-breaking
 *   hyphen so "T-" never orphans onto its own line, while longer compounds
 *   ("shichi-go-san", "twenty-seven", "Guinea-Bissau") still allow clean hyphen wraps
 *   only when necessary.
 * - Short parenthesized alternate names (e.g. "(Ivory Coast)", "(Holy See)") bind inner
 *   spaces with non-breaking spaces so the parenthetical stays together as a clean unit.
 */
export function formatVocabDisplayText(text: string): string {
  const clean = (text || '').trim();
  if (!clean) return '';

  // Keep short parenthetical groups like "(Ivory Coast)" or "(Holy See)" intact
  let formatted = clean.replace(/\(([^()]{1,16})\)/g, (_m, inner: string) => {
    return `(${inner.replace(/ /g, NB_SPACE)})`;
  });

  // Glue short hyphenated tokens (<= 9 chars total or 1-2 char prefix like "T-shirt")
  formatted = formatted
    .split(' ')
    .map(tok => {
      if (!tok.includes('-')) return tok;
      const parts = tok.split('-');
      const hasTinyPart = parts.some(p => p.length > 0 && p.length <= 2);
      if (tok.length <= 9 || hasTinyPart) {
        return tok.replace(/-/g, NB_HYPHEN);
      }
      return tok;
    })
    .join(' ');

  return formatted;
}

export interface FitFontSizeOptions {
  text: string;
  containerWidthPx: number;
  maxPx: number;
  minPx: number;
  /** 'auto' enforces 1 line for single words and allows 2 balanced lines for multi-word phrases when needed */
  maxLines?: number | 'auto';
  /** Optional vertical height cap (e.g., fixed-height quiz choice buttons) */
  maxHeightPx?: number;
  /** Threshold for preferring 1 line before wrapping multi-word phrases in 'auto' mode (default 0.68) */
  singleLineRatio?: number;
  fontWeight?: string | number;
  fontFamily?: string;
  letterSpacingPx?: number;
  lineHeightRatio?: number;
}

const DEFAULT_FONT_FAMILY =
  "'UD Digi Kyokasho NP-R', 'UD Digi Kyokasho NK-R', 'BIZ UDPGothic', 'Zen Maru Gothic', sans-serif";

function measureTokenWidth(
  ctx: CanvasRenderingContext2D,
  token: string,
  letterSpacingPx: number
): number {
  const base = ctx.measureText(token).width;
  if (!letterSpacingPx || token.length <= 1) return base;
  return base + letterSpacingPx * (token.length - 1);
}

/**
 * Simulates greedy word-boundary wrapping (never breaks inside a word)
 * and returns the number of lines required, or Infinity if any unbroken token
 * exceeds availWidthPx.
 */
function countWrappedLines(
  ctx: CanvasRenderingContext2D,
  tokens: string[],
  availWidthPx: number,
  letterSpacingPx: number
): number {
  if (tokens.length === 0) return 1;
  const spaceW = ctx.measureText(' ').width + letterSpacingPx;
  let lines = 1;
  let lineW = 0;

  for (let i = 0; i < tokens.length; i++) {
    const tokW = measureTokenWidth(ctx, tokens[i], letterSpacingPx);
    // Any single unbroken word wider than the container fails this font size
    if (tokW > availWidthPx) {
      return Infinity;
    }
    if (lineW === 0) {
      lineW = tokW;
    } else if (lineW + spaceW + tokW <= availWidthPx) {
      lineW += spaceW + tokW;
    } else {
      lines += 1;
      lineW = tokW;
    }
  }
  return lines;
}

function binarySearchFit(
  ctx: CanvasRenderingContext2D,
  tokens: string[],
  availWidthPx: number,
  allowedLines: number,
  minPx: number,
  maxPx: number,
  fontWeight: string | number,
  fontFamily: string,
  letterSpacingPx: number,
  lineHeightRatio: number,
  maxHeightPx?: number
): number {
  let lo = minPx;
  let hi = maxPx;
  let best = minPx;

  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    ctx.font = `${fontWeight} ${mid}px ${fontFamily}`;
    const neededLines = countWrappedLines(ctx, tokens, availWidthPx, letterSpacingPx);
    const fitsLines = neededLines <= allowedLines;
    const fitsHeight =
      !maxHeightPx || neededLines * mid * lineHeightRatio <= maxHeightPx + 1;

    if (fitsLines && fitsHeight) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  return best;
}

/**
 * Zero-reflow Canvas font-size solver.
 * Guarantees every unbroken word fits within `containerWidthPx` (preventing
 * mid-word splits like "mushroo / m" or "..." truncation) while keeping text
 * as large as possible for back-row classroom readability.
 */
export function measureFitFontSizePx({
  text,
  containerWidthPx,
  maxPx,
  minPx,
  maxLines = 'auto',
  maxHeightPx,
  singleLineRatio = 0.68,
  fontWeight = 900,
  fontFamily = DEFAULT_FONT_FAMILY,
  letterSpacingPx = 0,
  lineHeightRatio = 1.14
}: FitFontSizeOptions): number {
  const formatted = formatVocabDisplayText(text);
  if (!formatted || containerWidthPx <= 0) return maxPx;

  const ctx = getMeasureContext();
  if (!ctx) {
    return estimateFallbackPx(formatted, containerWidthPx, minPx, maxPx, maxLines);
  }

  // Slight safety margin (3%) accounts for subpixel kerning & font hinting variance
  const safeWidth = Math.max(24, containerWidthPx * 0.97);
  const tokens = formatted.split(' ').filter(Boolean);
  const isMultiWord = tokens.length > 1;

  if (maxLines === 'auto') {
    const fit1 = binarySearchFit(
      ctx,
      tokens,
      safeWidth,
      1,
      minPx,
      maxPx,
      fontWeight,
      fontFamily,
      letterSpacingPx,
      lineHeightRatio,
      maxHeightPx
    );

    // Single words stay strictly 1 line; short multi-word phrases stay 1 line if still large
    if (!isMultiWord || fit1 >= Math.round(maxPx * singleLineRatio)) {
      return fit1;
    }

    // Longer multi-word phrases ("green pepper", "school principal's office") wrap cleanly onto 2 lines
    const fit2 = binarySearchFit(
      ctx,
      tokens,
      safeWidth,
      2,
      minPx,
      maxPx,
      fontWeight,
      fontFamily,
      letterSpacingPx,
      lineHeightRatio,
      maxHeightPx
    );

    // Only wrap to 2 lines if it meaningfully increases readability over 1 line
    return fit2 > fit1 + 2 ? fit2 : fit1;
  }

  const lineBudget = isMultiWord ? Math.max(1, maxLines) : 1;
  return binarySearchFit(
    ctx,
    tokens,
    safeWidth,
    lineBudget,
    minPx,
    maxPx,
    fontWeight,
    fontFamily,
    letterSpacingPx,
    lineHeightRatio,
    maxHeightPx
  );
}

/** Visual-weight fallback used in non-DOM/SSR environments */
function estimateFallbackPx(
  text: string,
  containerWidthPx: number,
  minPx: number,
  maxPx: number,
  maxLines: number | 'auto'
): number {
  const tokens = text.split(' ').filter(Boolean);
  const visWeight = (s: string) =>
    Array.from(s).reduce(
      (sum, ch) => sum + ('mwMW@'.includes(ch) ? 1.45 : 'iltjfI!.,\' '.includes(ch) ? 0.55 : 1.0),
      0
    );
  const maxTokVis = Math.max(1, ...tokens.map(visWeight));
  const fullVis = visWeight(text);
  const targetVis = maxLines === 1 || tokens.length === 1 ? fullVis : Math.max(maxTokVis, fullVis * 0.58);
  const est = Math.floor((containerWidthPx * 0.94) / (targetVis * 0.6));
  return Math.max(minPx, Math.min(maxPx, est));
}

/**
 * Computes effective character width for Japanese text with <rt> furigana.
 * Global <rt> renders at 0.58em (src/index.css), so words with long furigana
 * over short kanji (e.g., 鶏→にわとり, 紫→むらさき, 恐竜→きょうりゅう, 牛乳→ぎゅうにゅう)
 * are sized for their actual ruby overhang width rather than bare kanji count.
 */
export function getEffectiveJapaneseLength(kanji?: string, hiragana?: string): number {
  const kLen = (kanji || '').trim().length;
  const hLen = (hiragana || '').trim().length;
  if (kLen === 0) return hLen;
  if (hLen === 0 || kanji?.trim() === hiragana?.trim()) return kLen;
  return Math.max(kLen, Math.ceil(hLen * 0.62));
}

/**
 * Percentile-calibrated Japanese typography classes using ruby-overhang effective length
 * (P50=3, P75=4, P90=6, P95=7, MAX=12 core / 26 expanded).
 */
export function getJapaneseVocabSizeClass(
  kanji?: string,
  hiragana?: string,
  preset: VocabSlotPreset = 'card'
): string {
  const effLen = getEffectiveJapaneseLength(kanji, hiragana);

  if (preset === 'hero') {
    if (effLen >= 12) return 'text-xl sm:text-2xl md:text-3xl lg:text-4xl leading-snug';
    if (effLen >= 8) return 'text-2xl sm:text-3xl md:text-4xl lg:text-5xl leading-snug';
    if (effLen >= 5) return 'text-3xl sm:text-4xl md:text-5xl lg:text-6xl leading-tight';
    return 'text-4xl sm:text-5xl md:text-6xl lg:text-7xl leading-tight';
  }

  if (preset === 'stage') {
    if (effLen >= 10) return 'text-xl sm:text-2xl md:text-3xl leading-snug';
    if (effLen >= 7) return 'text-2xl sm:text-3xl md:text-4xl leading-snug';
    if (effLen >= 5) return 'text-3xl sm:text-4xl md:text-5xl leading-tight';
    return 'text-3xl sm:text-4xl md:text-5xl lg:text-6xl leading-tight';
  }

  if (preset === 'choice') {
    // 2x2 TV Quiz choice tiles
    if (effLen >= 12) return 'text-lg sm:text-xl md:text-2xl lg:text-3xl leading-snug';
    if (effLen >= 8) return 'text-xl sm:text-2xl md:text-3xl lg:text-4xl leading-snug';
    if (effLen >= 5) return 'text-2xl sm:text-3xl md:text-4xl lg:text-5xl leading-tight';
    return 'text-3xl sm:text-4xl md:text-5xl lg:text-6xl leading-tight';
  }

  if (preset === 'compact') {
    // Student iPad 2x2 buttons (Quiz Student, Suzuka Grand Prix)
    if (effLen >= 11) return 'text-xs sm:text-sm md:text-base leading-tight';
    if (effLen >= 7) return 'text-sm sm:text-base md:text-lg leading-tight';
    if (effLen >= 5) return 'text-base sm:text-lg md:text-xl leading-tight';
    return 'text-lg sm:text-xl md:text-2xl leading-tight';
  }

  // 'card' (Speed Flash sidebar, Keyword subtitle, etc.)
  if (effLen >= 10) return 'text-lg sm:text-xl md:text-2xl leading-snug';
  if (effLen >= 7) return 'text-xl sm:text-2xl md:text-3xl leading-snug';
  if (effLen >= 5) return 'text-2xl sm:text-3xl leading-tight';
  return 'text-2xl sm:text-3xl md:text-4xl leading-tight';
}

/**
 * Percentile-calibrated Katakana reading aid typography classes.
 */
export function getKatakanaVocabSizeClass(
  katakana?: string,
  preset: 'card' | 'choice' | 'choiceThumb' | 'compact' = 'card'
): string {
  const len = (katakana || '').trim().length;

  if (preset === 'choiceThumb') {
    if (len >= 14) return 'text-[10px] sm:text-xs font-black tracking-tighter';
    if (len >= 10) return 'text-xs sm:text-sm font-black tracking-tight';
    return 'text-xs sm:text-base font-black';
  }

  if (preset === 'choice') {
    if (len >= 14) return 'text-xs sm:text-sm md:text-base font-black tracking-tight';
    return 'text-sm sm:text-base md:text-xl font-black';
  }

  if (preset === 'compact') {
    if (len >= 12) return 'text-[10px] font-bold tracking-tight';
    return 'text-[10px] sm:text-xs font-bold';
  }

  // 'card'
  if (len >= 14) return 'text-[11px] sm:text-xs font-black tracking-tighter';
  if (len >= 10) return 'text-xs sm:text-sm font-black tracking-tight';
  if (len >= 6) return 'text-sm sm:text-base font-black';
  return 'text-base sm:text-lg font-black';
}
