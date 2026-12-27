/**
 * Levi-Sensei English & STEM Platform
 * Top-to-Bottom Elementary Mathematics (算数) Procedural Question Generator
 *
 * Fully covers Grades 1 to 6 (小1〜小6) across all 4 MEXT curriculum domains:
 *   Domain A: Numbers & Calculations (数と計算)
 *   Domain B: Quantities & Measurements (量と測定)
 *   Domain C: Geometrical Figures (図形)
 *   Domain D: Mathematical Relations (数量関係)
 *
 * Features:
 * - Complete 6×4 MEXT coverage matrix (every grade × domain has >= 1 topic)
 * - 100% procedural variety with anti-repetition & mathematically distinct distractors
 * - Inline SVG diagrams (clocks, geometry, labeled area, angles, fraction bars, 3D solids)
 * - Deterministic elementary Kanji furigana (`promptRuby`, `explanationRuby`, option `ruby`)
 * - Bilingual JA / EN (CLIL) question generation mode
 */

import { QuizQuestion, QuizOption, OPTION_STYLES } from './types';
import { MathGrade, MathDomain, MathGeneratorOptions, MathLanguageMode } from './mathTypes';
import {
  createClockSvg,
  createBasicShapeSvg,
  createAreaDiagramSvg,
  createAngleDiagramSvg,
  createFractionBarSvg,
  createVolumeBoxSvg,
  createSymmetryDiagramSvg,
  BasicShapeKind,
  SymmetryShapeKind,
} from './mathDiagrams';

// ============================================================================
// Mathematical & Random Helpers
// ============================================================================

export function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function pickRandom<T>(array: readonly T[]): T {
  return array[Math.floor(Math.random() * array.length)];
}

export function shuffle<T>(array: T[]): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function lcm(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return Math.abs((a * b) / gcd(a, b));
}

export function simplifyFraction(numerator: number, denominator: number): [number, number] {
  const d = gcd(numerator, denominator);
  return [numerator / d, denominator / d];
}

export function formatFraction(numerator: number, denominator: number, lang: MathLanguageMode = 'JA'): string {
  const [num, den] = simplifyFraction(numerator, denominator);
  if (den === 1) return `${num}`;
  if (num > den) {
    const whole = Math.floor(num / den);
    const rem = num % den;
    if (rem === 0) return `${whole}`;
    return lang === 'EN' ? `${whole} ${rem}/${den}` : `${whole}と${rem}/${den}`;
  }
  return `${num}/${den}`;
}

export function formatImproperFraction(numerator: number, denominator: number): string {
  const [num, den] = simplifyFraction(numerator, denominator);
  if (den === 1) return `${num}`;
  return `${num}/${den}`;
}

/**
 * Picks a reduced proper fraction n/d with gcd(n, d) === 1.
 */
function pickReducedProperFraction(denominators: readonly number[]): [number, number] {
  const candidates: [number, number][] = [];
  for (const d of denominators) {
    for (let n = 1; n < d; n++) {
      if (gcd(n, d) === 1) candidates.push([n, d]);
    }
  }
  return pickRandom(candidates);
}

/**
 * Rounds to at most 2 decimal places and strips trailing zeros cleanly.
 */
export function formatDecimal(val: number): string {
  return Number(Math.round(val * 100) / 100).toString();
}

// ============================================================================
// Deterministic Elementary Math Furigana Tokenizer
// ============================================================================

const MATH_RUBY_ENTRIES: readonly [string, string][] = ([
  // Multi-character geometric & curriculum terms (matched longest-first)
  ['二等辺三角形', 'にとうへんさんかくけい'],
  ['直角三角形', 'ちょっかくさんかくけい'],
  ['平行四辺形', 'へいこうしへんけい'],
  ['最大公約数', 'さいだいこうやくすう'],
  ['最小公倍数', 'さいしょうこうばいすう'],
  ['正五角形', 'せいごかっけい'],
  ['正三角形', 'せいさんかくけい'],
  ['四角柱', 'しかくちゅう'],
  ['三角柱', 'さんかくちゅう'],
  ['四捨五入', 'ししゃごにゅう'],
  ['三角形', 'さんかくけい'],
  ['四角形', 'しかっけい'],
  ['正方形', 'せいほうけい'],
  ['長方形', 'ちょうほうけい'],
  ['対角線', 'たいかくせん'],
  ['線対称', 'せんたいしょう'],
  ['点対称', 'てんたいしょう'],
  ['円周率', 'えんしゅうりつ'],
  ['百分率', 'ひゃくぶんりつ'],
  ['反比例', 'はんぴれい'],
  ['直方体', 'ちょくほうたい'],
  ['立方体', 'りっぽうたい'],
  ['帯分数', 'たいぶんすう'],
  ['仮分数', 'かぶんすう'],
  ['五角形', 'ごかっけい'],
  ['六角形', 'ろっかっけい'],
  ['平均値', 'へいきんち'],
  ['中央値', 'ちゅうおうち'],
  ['最頻値', 'さいひんち'],
  ['場合の数', 'ばあいのかず'],
  ['道のり', 'みちのり'],
  ['一万の位', 'いちまんのくらい'],
  ['千の位', 'せんのくらい'],
  ['百の位', 'ひゃくのくらい'],
  ['十の位', 'じゅうのくらい'],
  ['一の位', 'いちのくらい'],
  ['切り上げ', 'きりあげ'],
  ['切り捨て', 'きりすて'],
  ['向かい合う', 'むかいあう'],
  ['等しい', 'ひとしい'],
  ['少ない', 'すくない'],
  ['大きい', 'おおきい'],
  ['小さい', 'ちいさい'],
  ['長い', 'ながい'],
  ['短い', 'みじかい'],
  ['速い', 'はやい'],
  ['同じ', 'おなじ'],
  ['全部', 'ぜんぶ'],
  ['全体', 'ぜんたい'],
  ['合計', 'ごうけい'],
  ['順番', 'じゅんばん'],
  ['順序', 'じゅんじょ'],
  ['計算', 'けいさん'],
  ['筆算', 'ひっさん'],
  ['単位', 'たんい'],
  ['時間', 'じかん'],
  ['時計', 'とけい'],
  ['何時', 'なんじ'],
  ['何分', 'なんぷん'],
  ['分間', 'ふんかん'],
  ['午前', 'ごぜん'],
  ['午後', 'ごご'],
  ['面積', 'めんせき'],
  ['体積', 'たいせき'],
  ['円周', 'えんしゅう'],
  ['半径', 'はんけい'],
  ['直径', 'ちょっけい'],
  ['底辺', 'ていへん'],
  ['高さ', 'たかさ'],
  ['上底', 'じょうてい'],
  ['下底', 'かてい'],
  ['直角', 'ちょっかく'],
  ['垂直', 'すいちょく'],
  ['平行', 'へいこう'],
  ['合同', 'ごうどう'],
  ['対称', 'たいしょう'],
  ['図形', 'ずけい'],
  ['角度', 'かくど'],
  ['内角', 'ないかく'],
  ['直線', 'ちょくせん'],
  ['頂点', 'ちょうてん'],
  ['角柱', 'かくちゅう'],
  ['円柱', 'えんちゅう'],
  ['台形', 'だいけい'],
  ['通分', 'つうぶん'],
  ['約分', 'やくぶん'],
  ['分母', 'ぶんぼ'],
  ['分子', 'ぶんし'],
  ['分数', 'ぶんすう'],
  ['小数', 'しょうすう'],
  ['整数', 'せいすう'],
  ['素数', 'そすう'],
  ['約数', 'やくすう'],
  ['倍数', 'ばいすう'],
  ['割合', 'わりあい'],
  ['歩合', 'ぶあい'],
  ['定価', 'ていか'],
  ['代金', 'だいきん'],
  ['金額', 'きんがく'],
  ['速さ', 'はやさ'],
  ['時速', 'じそく'],
  ['分速', 'ふんそく'],
  ['秒速', 'びょうそく'],
  ['比例', 'ひれい'],
  ['平均', 'へいきん'],
  ['試合', 'しあい'],
  ['正解', 'せいかい'],
  ['余り', 'あまり'],
  ['答え', 'こたえ'],
  ['無数', 'むすう'],
  ['通り', 'とおり'],
  ['長さ', 'ながさ'],
  ['重さ', 'おもさ'],
  ['品物', 'しなもの'],
  ['自動車', 'じどうしゃ'],
  ['自転車', 'じてんしゃ'],
  ['野球', 'やきゅう'],
  ['同時', 'どうじ'],
  ['文字', 'もじ'],
  ['記号', 'きごう'],
  ['中心', 'ちゅうしん'],
  ['最も', 'もっとも'],
  ['簡単', 'かんたん'],
  ['変換', 'へんかん'],
  ['注意', 'ちゅうい'],
  ['位置', 'いち'],
  ['回転', 'かいてん'],
  ['関係', 'かんけい'],
  ['性質', 'せいしつ'],
  ['一列', 'いちれつ'],
  ['並べる', 'ならべる'],
  ['分ける', 'わける'],
  ['直すと', 'なおすと'],
  ['表すと', 'あらわすと'],
  ['求めよう', 'もとめよう'],
  ['交わる', 'まじわる'],
  ['選ぶ', 'えらぶ'],
  ['振る', 'ふる'],
  ['歩く', 'あるく'],
  ['走る', 'はしる'],
  ['買った', 'かった'],
  ['買い', 'かい'],
  ['引き', 'びき'],
  ['多い', 'おおい'],
  ['次の', 'つぎの'],
  ['出方', 'でかた'],
  ['重なる', 'かさなる'],
  ['前項', 'ぜんこう'],
  ['後項', 'こうこう'],
  ['対辺', 'たいへん'],
  ['中点', 'ちゅうてん'],
  ['距離', 'きょり'],
  ['左右', 'さゆう'],
  ['値段', 'ねだん'],
  ['個数', 'こすう'],
  ['合計点', 'ごうけいてん'],
  ['得点', 'とくてん'],
  ['点数', 'てんすう'],
  ['生徒', 'せいと'],
  ['本数', 'ほんすう'],
  ['全部で', 'ぜんぶで'],
  ['一辺', 'いっぺん'],
  ['辺', 'へん'],
  ['角', 'かく'],
  ['面', 'めん'],
  ['円', 'えん'],
  ['何', 'なん'],
  ['時', 'じ'],
  ['分', 'ふん'],
  ['秒', 'びょう'],
  ['日', 'にち'],
  ['本', 'ほん'],
  ['個', 'こ'],
  ['枚', 'まい'],
  ['組', 'くみ'],
  ['倍', 'ばい'],
  ['段', 'だん'],
  ['割', 'わり'],
  ['数', 'かず'],
  ['比', 'ひ'],
  ['縦', 'たて'],
  ['横', 'よこ'],
  ['赤', 'あか'],
  ['青', 'あお'],
  ['黄', 'き'],
  ['白', 'しろ'],
  ['大', 'だい'],
  ['小', 'しょう'],
  ['水', 'みず'],
  ['形', 'かたち'],
  ['先', 'さき'],
  ['次', 'つぎ'],
  ['足', 'た'],
  ['引', 'ひ'],
  ['直', 'なお'],
  ['点', 'てん'],
  ['軸', 'じく'],
  ['桁', 'けた'],
  ['位', 'くらい'],
  ['和', 'わ'],
  ['積', 'せき'],
  ['商', 'しょう'],
  ['差', 'さ'],
  ['式', 'しき'],
  ['表', 'ひょう'],
  ['線', 'せん'],
  ['幅', 'はば'],
  ['奥', 'おく'],
  ['深', 'ふか'],
  ['重', 'おも'],
  ['高', 'たか'],
  ['低', 'ひく'],
  ['万', 'まん'],
  ['千', 'せん'],
  ['百', 'ひゃく'],
  ['十', 'じゅう'],
  ['一', 'いち'],
] as [string, string][]).sort((a, b) => b[0].length - a[0].length);

const KANJI_RE = /[\u4E00-\u9FAF]/;

/**
 * Splits a Japanese math string into RubyText segments using longest-match dictionary lookup.
 * Invariant: `tokenizeMathRuby(text).map(s => s.base).join('') === text`.
 */
export function tokenizeMathRuby(text: string): { base: string; ruby: string }[] {
  if (!text) return [];
  const segments: { base: string; ruby: string }[] = [];
  let i = 0;
  let plainBuf = '';

  const flushPlain = () => {
    if (plainBuf) {
      segments.push({ base: plainBuf, ruby: '' });
      plainBuf = '';
    }
  };

  while (i < text.length) {
    let matched = false;
    // Fast skip for non-kanji characters
    if (KANJI_RE.test(text[i])) {
      for (const [word, reading] of MATH_RUBY_ENTRIES) {
        if (text.startsWith(word, i)) {
          flushPlain();
          segments.push({ base: word, ruby: reading });
          i += word.length;
          matched = true;
          break;
        }
      }
    }
    if (!matched) {
      plainBuf += text[i];
      i++;
    }
  }
  flushPlain();
  return segments;
}

// ============================================================================
// Mathematical Value Comparison & Distractor Safety
// ============================================================================

/**
 * Parses an answer string into a normalized `{ unit, value }` so mathematically
 * equivalent fractions (e.g. `10/21` and `20/42`, `1` and `4/4`, `1/4` and `2/8`)
 * can be rejected as duplicate choices.
 */
export function parseComparableMathValue(raw: string): { unit: string; value: number } | null {
  const s = raw.trim();
  if (!s) return null;

  // Mixed fraction JA: "3と2/3" or EN: "3 2/3"
  const mixed = s.match(/^(-?\d+)\s*(?:と|\s+)\s*(\d+)\s*\/\s*(\d+)$/);
  if (mixed) {
    const den = Number(mixed[3]);
    if (den === 0) return null;
    return { unit: '', value: Number(mixed[1]) + Number(mixed[2]) / den };
  }

  // Simple fraction: "5/6"
  const frac = s.match(/^(-?\d+)\s*\/\s*(\d+)$/);
  if (frac) {
    const den = Number(frac[2]);
    if (den === 0) return null;
    return { unit: '', value: Number(frac[1]) / den };
  }

  // Speed prefix form: "時速 60km"
  const speedJa = s.match(/^(時速|分速|秒速)\s*(-?\d+(?:\.\d+)?)\s*([a-zA-Z]+)$/);
  if (speedJa) {
    return { unit: `${speedJa[1]}_${speedJa[3]}`, value: parseFloat(speedJa[2]) };
  }

  // Plain or comma-formatted integer/decimal with optional unit
  const numUnit = s.match(/^(-?\d{1,3}(?:,\d{3})+|-?\d+(?:\.\d+)?)\s*([a-zA-Z\u3000-\u303F\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF%²³°/]*)$/);
  if (numUnit) {
    const val = parseFloat(numUnit[1].replace(/,/g, ''));
    if (!Number.isFinite(val)) return null;
    return { unit: numUnit[2].trim(), value: val };
  }

  return null;
}

function isInvalidDistractorText(text: string): boolean {
  const s = text.trim();
  if (!s) return true;
  if (s.includes('NaN') || s.includes('undefined') || s.includes('Infinity')) return true;
  if (/^-\s*\d/.test(s) || /^-\s*\./.test(s)) return true; // No negative numbers in elementary math
  if (/あまり\s*0$/.test(s) || /\bR\s*0$/.test(s)) return true; // No malformed remainder 0
  return false;
}

function isMathematicallySame(a: string, b: string): boolean {
  if (a.trim() === b.trim()) return true;
  const pa = parseComparableMathValue(a);
  const pb = parseComparableMathValue(b);
  if (pa && pb && pa.unit === pb.unit && Math.abs(pa.value - pb.value) < 1e-6) {
    return true;
  }
  return false;
}

/**
 * Perturbs a math answer string to create realistic, valid elementary distractors
 * without ever generating negative numbers, zero remainders, or NaN artifacts.
 */
function generateFallbackDistractor(
  correctAnswer: string,
  seed: number,
  grade: MathGrade,
  lang: MathLanguageMode
): string {
  const minFloor = grade === 'G1' || grade === 'G2' ? 0 : 0;

  // 1. Mixed fraction: "3と2/3" or "3 2/3"
  const mixedMatch = correctAnswer.match(/^(\d+)(と|\s+)(\d+)\/(\d+)$/);
  if (mixedMatch) {
    const whole = parseInt(mixedMatch[1], 10);
    const sep = mixedMatch[2];
    const num = parseInt(mixedMatch[3], 10);
    const den = parseInt(mixedMatch[4], 10);
    const wholeOffsets = [1, -1, 2, -2, 3];
    const targetWhole = Math.max(1, whole + wholeOffsets[(seed - 1) % wholeOffsets.length]);
    if (seed % 2 === 1 && targetWhole !== whole) {
      return `${targetWhole}${sep}${num}/${den}`;
    }
    const altNum = ((num + seed - 1) % (den - 1)) + 1;
    if (altNum !== num) return `${whole}${sep}${altNum}/${den}`;
    return `${whole + seed}${sep}${num}/${den}`;
  }

  // 2. Simple fraction: "5/6"
  const fracMatch = correctAnswer.match(/^(\d+)\/(\d+)$/);
  if (fracMatch) {
    const num = parseInt(fracMatch[1], 10);
    const den = parseInt(fracMatch[2], 10);
    const offsets = [1, -1, 2, -2, 3, 4];
    const newNum = Math.max(1, num + offsets[(seed - 1) % offsets.length]);
    if (newNum !== num && newNum !== den) {
      return formatImproperFraction(newNum, den);
    }
    return formatImproperFraction(num, den + seed);
  }

  // 3. Quotient and remainder: "4 あまり 2" or "4 R 2"
  const remMatch = correctAnswer.match(/^(\d+)\s*(あまり|R)\s*(\d+)$/);
  if (remMatch) {
    const q = parseInt(remMatch[1], 10);
    const label = remMatch[2];
    const r = parseInt(remMatch[3], 10);
    if (seed % 2 === 1) {
      const qOffset = seed === 1 ? 1 : seed === 3 ? -1 : 2;
      return `${Math.max(1, q + qOffset)} ${label} ${Math.max(1, r)}`;
    }
    return `${q} ${label} ${Math.max(1, r + (seed % 4 === 0 ? 2 : 1))}`;
  }

  // 4. Ratio: "3 : 4"
  const ratioMatch = correctAnswer.match(/^(\d+)\s*:\s*(\d+)$/);
  if (ratioMatch) {
    const a = parseInt(ratioMatch[1], 10);
    const b = parseInt(ratioMatch[2], 10);
    if (seed === 1 && a !== b) return `${b} : ${a}`;
    return `${a + seed} : ${b + (seed % 2 === 0 ? 1 : 0)}`;
  }

  // 5. Speed JA prefix: "時速 60km"
  const speedJaMatch = correctAnswer.match(/^(時速|分速|秒速)\s*(\d+(?:\.\d+)?)\s*([a-zA-Z]+)$/);
  if (speedJaMatch) {
    const val = parseFloat(speedJaMatch[2]);
    const step = val >= 100 ? 50 : 10;
    const sign = seed % 2 === 1 ? 1 : -1;
    const nv = Math.max(1, val + sign * Math.ceil(seed / 2) * step);
    return `${speedJaMatch[1]} ${formatDecimal(nv)}${speedJaMatch[3]}`;
  }

  // 6. Number with units (e.g. "16cm²", "1400円", "30分間", "75%", "180°", "60 km/h")
  const unitMatch = correctAnswer.match(/^(\d+(?:\.\d+)?)\s*([a-zA-Z\u3000-\u303F\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF%²³°/]+)$/);
  if (unitMatch) {
    const val = parseFloat(unitMatch[1]);
    const unit = unitMatch[2];
    const isInteger = Number.isInteger(val);
    const sign = seed % 2 === 1 ? 1 : -1;
    const step = isInteger
      ? val >= 1000 ? 100 : val >= 100 ? 50 : val >= 20 ? 5 : 1
      : 0.1;
    const offset = Math.ceil(seed / 2) * step * sign;
    const newVal = Math.max(unit === '%' ? 1 : minFloor, val + offset);
    const formattedVal = isInteger ? Math.round(newVal).toString() : formatDecimal(newVal);
    if (formattedVal !== unitMatch[1]) {
      return `${formattedVal}${unit}`;
    }
    return `${formatDecimal(val + seed * step)}${unit}`;
  }

  // 7. Decimals without units: "1.8", "3.14"
  const decMatch = correctAnswer.match(/^(\d+)\.(\d+)$/);
  if (decMatch) {
    const val = parseFloat(correctAnswer);
    const decimals = decMatch[2].length;
    const step = decimals === 1 ? 0.1 : 0.01;
    const sign = seed % 2 === 1 ? 1 : -1;
    const offset = Math.ceil(seed / 2) * step * sign;
    const newVal = Math.max(0.1, val + offset);
    return formatDecimal(newVal);
  }

  // 8. Comma-formatted integers: "4,500", "200,000,000"
  if (/^\d{1,3}(,\d{3})+$/.test(correctAnswer)) {
    const rawNum = Number(correctAnswer.replace(/,/g, ''));
    if (!Number.isNaN(rawNum) && rawNum > 0) {
      const magnitude = Math.pow(10, Math.max(2, Math.floor(Math.log10(rawNum)) - 1));
      const sign = seed % 2 === 1 ? 1 : -1;
      const candidate = Math.max(100, rawNum + sign * Math.ceil(seed / 2) * magnitude);
      return candidate.toLocaleString('en-US');
    }
  }

  // 9. Pure integer without units: "8", "42"
  const numCorrect = Number(correctAnswer);
  if (!Number.isNaN(numCorrect) && Number.isInteger(numCorrect)) {
    const sign = seed % 2 === 1 ? 1 : -1;
    const step = numCorrect >= 50 ? 10 : 1;
    const offset = Math.ceil(seed / 2) * step * sign;
    const newVal = Math.max(minFloor, numCorrect + offset);
    if (newVal !== numCorrect) return String(newVal);
    return String(numCorrect + seed);
  }

  // 10. Geometry/Vocab fallback pool
  const vocabPool = lang === 'EN'
    ? ['Triangle', 'Square', 'Rectangle', 'Circle', 'Parallelogram', 'Trapezoid', 'Rhombus', 'Perpendicular', 'Parallel']
    : ['三角形', '四角形', '長方形', '正方形', '平行四辺形', '台形', 'ひし形', '円', '垂直', '平行', '同じ長さ', '直角'];
  return vocabPool[(seed - 1) % vocabPool.length];
}

/**
 * Builds a valid QuizQuestion object given a prompt, correct answer, and candidate distractors.
 * Guarantees 4 unique, mathematically distinct, valid options mapped to ▲ ◆ ● ■.
 */
export function buildMathQuestion(params: {
  id: string;
  grade: MathGrade;
  domain: MathDomain;
  promptText: string;
  promptSubtext?: string;
  promptImage?: string;
  correctAnswer: string;
  distractors: string[];
  explanationJa?: string;
  explanationEn?: string;
  language?: MathLanguageMode;
  timeLimitMs?: number;
}): QuizQuestion {
  const {
    id,
    grade,
    domain,
    promptText,
    promptSubtext,
    promptImage,
    correctAnswer,
    distractors,
    explanationJa,
    explanationEn,
    language = 'JA',
    timeLimitMs = 15000,
  } = params;

  const isEn = language === 'EN';
  const acceptedDistractors: string[] = [];

  for (const rawDist of distractors) {
    const d = rawDist.trim();
    if (isInvalidDistractorText(d)) continue;
    if (isMathematicallySame(d, correctAnswer)) continue;
    if (acceptedDistractors.some((existing) => isMathematicallySame(existing, d))) continue;
    acceptedDistractors.push(d);
    if (acceptedDistractors.length >= 6) break;
  }

  let fallbackSeed = 1;
  while (acceptedDistractors.length < 3 && fallbackSeed <= 40) {
    const candidate = generateFallbackDistractor(correctAnswer, fallbackSeed, grade, language);
    fallbackSeed++;
    if (isInvalidDistractorText(candidate)) continue;
    if (isMathematicallySame(candidate, correctAnswer)) continue;
    if (acceptedDistractors.some((existing) => isMathematicallySame(existing, candidate))) continue;
    acceptedDistractors.push(candidate);
  }

  const selectedDistractors = shuffle(acceptedDistractors).slice(0, 3);
  const rawOptions = shuffle([correctAnswer, ...selectedDistractors]);

  const options: QuizOption[] = rawOptions.map((text, idx) => {
    const style = OPTION_STYLES[idx];
    const hasKanji = !isEn && KANJI_RE.test(text);
    return {
      id: `opt_${idx}_${text}`,
      english: text,
      ja_kanji: text,
      ja_hiragana: '',
      ruby: hasKanji ? tokenizeMathRuby(text) : undefined,
      symbol: style.symbol,
      color: style.color,
    };
  });

  const correctOption = options.find((o) => o.english === correctAnswer) || options[0];
  const explanation = isEn
    ? explanationEn || `Answer: ${correctAnswer}`
    : explanationJa || `こたえ: ${correctAnswer}`;

  const gradeNum = grade.replace('G', '');

  return {
    questionIndex: 0,
    totalQuestions: 1,
    targetWordId: id,
    targetWordEnglish: correctAnswer,
    targetWordJa: explanation,
    targetWordHiragana: '', // Never put correctAnswer here (prevents legacy RubyText overlays)
    targetWordKatakana: '',
    categoryNameEn: `Grade ${gradeNum} Math`,
    categoryNameJa: `小${gradeNum} 算数 (${domain})`,
    isMath: true,
    mathGrade: grade,
    mathDomain: domain,
    mathLanguage: language,
    promptType: 'JA_MEANING',
    promptText,
    promptSubtext,
    promptImage,
    promptRuby: !isEn && KANJI_RE.test(promptText) ? tokenizeMathRuby(promptText) : undefined,
    explanationRuby: !isEn && KANJI_RE.test(explanation) ? tokenizeMathRuby(explanation) : undefined,
    options,
    correctOptionId: correctOption.id,
    distractorOptionIds: options.filter((o) => o.id !== correctOption.id).map((o) => o.id),
    startTime: 0,
    timeLimitMs,
  };
}

// ============================================================================
// Grade 1 (第1学年) Generators
// ============================================================================

export const Grade1Generators = {
  addNoCarry(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const a = randInt(1, 8);
    const b = randInt(1, 10 - a);
    const ans = a + b;
    return buildMathQuestion({
      id: `g1_add_nocarry_${seed}`,
      grade: 'G1',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText: `${a} + ${b} = ?`,
      promptSubtext: lang === 'EN' ? 'Choose the sum' : 'たしざんの こたえを えらぼう',
      correctAnswer: String(ans),
      distractors: [String(ans + 1), String(Math.max(0, ans - 1)), String(ans + 2), String(Math.max(0, ans - 2))],
      explanationJa: `${a} + ${b} = ${ans}`,
      explanationEn: `${a} + ${b} = ${ans}`,
    });
  },

  addWithCarry(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const a = randInt(2, 9);
    const b = randInt(11 - a, 9);
    const ans = a + b;
    return buildMathQuestion({
      id: `g1_add_carry_${seed}`,
      grade: 'G1',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText: `${a} + ${b} = ?`,
      promptSubtext: lang === 'EN' ? 'How many altogether?' : 'あわせると いくつ？',
      correctAnswer: String(ans),
      distractors: [String(ans - 1), String(ans + 1), String(ans - 10), String(ans + 2), String(ans - 2)],
      explanationJa: `${a} + ${b} = ${ans}`,
      explanationEn: `${a} + ${b} = ${ans}`,
    });
  },

  subNoBorrow(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const b = randInt(1, 7);
    const a = randInt(b + 1, 9);
    const ans = a - b;
    return buildMathQuestion({
      id: `g1_sub_noborrow_${seed}`,
      grade: 'G1',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText: `${a} - ${b} = ?`,
      promptSubtext: lang === 'EN' ? 'Choose the difference' : 'ひきざんの こたえを えらぼう',
      correctAnswer: String(ans),
      distractors: [String(ans + 1), String(Math.max(0, ans - 1)), String(ans + 2), String(a + b), String(ans + 3)],
      explanationJa: `${a} - ${b} = ${ans}`,
      explanationEn: `${a} - ${b} = ${ans}`,
    });
  },

  subWithBorrow(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const ans = randInt(2, 9);
    const b = randInt(11 - ans, 9);
    const a = ans + b;
    return buildMathQuestion({
      id: `g1_sub_borrow_${seed}`,
      grade: 'G1',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText: `${a} - ${b} = ?`,
      promptSubtext: lang === 'EN' ? 'How many are left?' : 'のこりは いくつ？',
      correctAnswer: String(ans),
      distractors: [String(ans - 1), String(ans + 1), String(Math.abs((a % 10) - b)), String(ans + 2), String(Math.max(0, ans - 2))],
      explanationJa: `${a} - ${b} = ${ans}`,
      explanationEn: `${a} - ${b} = ${ans}`,
    });
  },

  numberBonds10(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const a = randInt(1, 9);
    const ans = 10 - a;
    const prompt =
      lang === 'EN'
        ? Math.random() < 0.5 ? `${a} + □ = 10` : `10 is ${a} and □`
        : Math.random() < 0.5 ? `${a} と あと いくつで 10？` : `10 は ${a} と □`;
    return buildMathQuestion({
      id: `g1_bonds10_${seed}`,
      grade: 'G1',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText: prompt,
      promptSubtext: lang === 'EN' ? 'Make 10!' : '10に なる かずを えらぼう',
      correctAnswer: String(ans),
      distractors: [
        String(ans + 1),
        String(ans + 2),
        String(Math.max(0, ans - 1)),
        String(Math.max(0, ans - 2)),
        String(a),
      ],
      explanationJa: `${a} と ${ans} で 10`,
      explanationEn: `${a} + ${ans} = 10`,
    });
  },

  tensAddition(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const a = randInt(1, 5) * 10;
    const b = randInt(1, 4) * 10;
    const ans = a + b;
    return buildMathQuestion({
      id: `g1_tens_${seed}`,
      grade: 'G1',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText: `${a} + ${b} = ?`,
      promptSubtext: lang === 'EN' ? 'Adding tens' : '10の まとまりの けいさん',
      correctAnswer: String(ans),
      distractors: [String(Math.max(10, ans - 10)), String(ans + 10), String(Math.max(0, ans - 20)), String(ans + 20)],
      explanationJa: `${a} + ${b} = ${ans}`,
      explanationEn: `${a} + ${b} = ${ans}`,
    });
  },

  placeValue100(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const tens = randInt(2, 9);
    const ones = randInt(1, 9);
    const ans = tens * 10 + ones;
    const reversed = ones * 10 + tens;
    return buildMathQuestion({
      id: `g1_place100_${seed}`,
      grade: 'G1',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText:
        lang === 'EN'
          ? `${tens} tens and ${ones} ones = ?`
          : `10が ${tens}こ、1が ${ones}こ で いくつ？`,
      promptSubtext: lang === 'EN' ? 'Numbers up to 100' : '100までの かず',
      correctAnswer: String(ans),
      distractors: [String(reversed), String(tens + ones), String(ans + 10), String(ans - 10), String(ans + 1)],
      explanationJa: `${tens * 10} + ${ones} = ${ans}`,
      explanationEn: `${tens * 10} + ${ones} = ${ans}`,
    });
  },

  threeNumbers(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const isMix = Math.random() < 0.5;
    if (isMix) {
      const a = randInt(4, 9);
      const b = randInt(1, a - 1);
      const c = randInt(2, 6);
      const ans = a - b + c;
      return buildMathQuestion({
        id: `g1_three_${seed}`,
        grade: 'G1',
        domain: 'MATHEMATICAL_RELATIONS',
        language: lang,
        promptText: `${a} - ${b} + ${c} = ?`,
        promptSubtext: lang === 'EN' ? 'Calculate left to right' : '3つの かずの けいさん',
        correctAnswer: String(ans),
        distractors: [String(ans + 1), String(Math.max(0, ans - 1)), String(ans + 2), String(Math.abs(a - (b + c))), String(a + b + c)],
        explanationJa: `${a} - ${b} = ${a - b}、${a - b} + ${c} = ${ans}`,
        explanationEn: `${a} - ${b} = ${a - b}, then ${a - b} + ${c} = ${ans}`,
      });
    }
    const a = randInt(2, 7);
    const b = randInt(1, 6);
    const c = randInt(1, 6);
    const ans = a + b + c;
    return buildMathQuestion({
      id: `g1_three_${seed}`,
      grade: 'G1',
      domain: 'MATHEMATICAL_RELATIONS',
      language: lang,
      promptText: `${a} + ${b} + ${c} = ?`,
      promptSubtext: lang === 'EN' ? 'Add 3 numbers' : '3つの かずの たしざん',
      correctAnswer: String(ans),
      distractors: [String(ans + 1), String(ans - 1), String(ans + 2), String(ans - 2), String(a + b)],
      explanationJa: `${a} + ${b} = ${a + b}、${a + b} + ${c} = ${ans}`,
      explanationEn: `${a} + ${b} = ${a + b}, then ${a + b} + ${c} = ${ans}`,
    });
  },

  compareHowManyMore(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const big = randInt(6, 12);
    const small = randInt(2, big - 1);
    const diff = big - small;
    return buildMathQuestion({
      id: `g1_compare_${seed}`,
      grade: 'G1',
      domain: 'MATHEMATICAL_RELATIONS',
      language: lang,
      promptText:
        lang === 'EN'
          ? `How many more is ${big} than ${small}?`
          : `${big} は ${small} より いくつ おおい？`,
      promptSubtext: lang === 'EN' ? 'Find the difference' : 'ちがいを みつけよう',
      correctAnswer: String(diff),
      distractors: [String(diff + 1), String(Math.max(0, diff - 1)), String(diff + 2), String(big + small)],
      explanationJa: `${big} - ${small} = ${diff}`,
      explanationEn: `${big} - ${small} = ${diff}`,
    });
  },

  clockReading(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const hour = randInt(1, 12);
    const isHalf = Math.random() < 0.5;
    const minute = isHalf ? 30 : 0;
    const nextHour = hour === 12 ? 1 : hour + 1;
    const prevHour = hour === 1 ? 12 : hour - 1;
    const ans =
      lang === 'EN'
        ? isHalf ? `${hour}:30` : `${hour}:00`
        : isHalf ? `${hour}じはん` : `${hour}じ`;
    const distractors =
      lang === 'EN'
        ? isHalf
          ? [`${hour}:00`, `${nextHour}:30`, `${nextHour}:00`, `${prevHour}:30`]
          : [`${hour}:30`, `${nextHour}:00`, `${prevHour}:00`, `${nextHour}:30`]
        : isHalf
          ? [`${hour}じ`, `${nextHour}じはん`, `${nextHour}じ`, `${prevHour}じはん`]
          : [`${hour}じはん`, `${nextHour}じ`, `${prevHour}じ`, `${nextHour}じはん`];
    return buildMathQuestion({
      id: `g1_clock_${seed}`,
      grade: 'G1',
      domain: 'QUANTITIES_MEASUREMENT',
      language: lang,
      promptText: lang === 'EN' ? 'What time is it?' : 'とけいは なんじ？',
      promptSubtext: lang === 'EN' ? 'Read the clock hands' : 'ながい はりと みじかい はりを みよう',
      promptImage: createClockSvg(hour, minute),
      correctAnswer: ans,
      distractors,
      explanationJa: `こたえは ${ans} です。`,
      explanationEn: `The clock shows ${ans}.`,
    });
  },

  shapesG1(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const items: {
      shape: BasicShapeKind;
      ja: string;
      en: string;
      jaDist: string[];
      enDist: string[];
    }[] = [
      { shape: 'square', ja: 'しかく', en: 'Square', jaDist: ['まる', 'さんかく', 'ながしかく'], enDist: ['Circle', 'Triangle', 'Rectangle'] },
      { shape: 'circle', ja: 'まる', en: 'Circle', jaDist: ['しかく', 'さんかく', 'ながしかく'], enDist: ['Square', 'Triangle', 'Rectangle'] },
      { shape: 'triangle', ja: 'さんかく', en: 'Triangle', jaDist: ['まる', 'しかく', 'ながしかく'], enDist: ['Circle', 'Square', 'Rectangle'] },
      { shape: 'rectangle', ja: 'ながしかく', en: 'Rectangle', jaDist: ['まる', 'さんかく', 'しかく'], enDist: ['Circle', 'Triangle', 'Square'] },
    ];
    const s = pickRandom(items);
    const ans = lang === 'EN' ? s.en : s.ja;
    return buildMathQuestion({
      id: `g1_shape_${seed}`,
      grade: 'G1',
      domain: 'GEOMETRIC_FIGURES',
      language: lang,
      promptText: lang === 'EN' ? 'What shape is this?' : 'この かたちは どれ？',
      promptSubtext: lang === 'EN' ? 'Basic shapes' : 'かたちあそび',
      promptImage: createBasicShapeSvg(s.shape),
      correctAnswer: ans,
      distractors: lang === 'EN' ? s.enDist : s.jaDist,
      explanationJa: `こたえは ${s.ja} です。`,
      explanationEn: `This shape is a ${s.en}.`,
    });
  },
};

// ============================================================================
// Grade 2 (第2学年) Generators
// ============================================================================

export const Grade2Generators = {
  add2DigitCarry(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const aTens = randInt(2, 6);
    const aOnes = randInt(5, 9);
    const bTens = randInt(1, 3);
    const bOnes = randInt(11 - aOnes, 9);
    const a = aTens * 10 + aOnes;
    const b = bTens * 10 + bOnes;
    const ans = a + b;
    const noCarryTrap = (aTens + bTens) * 10 + ((aOnes + bOnes) % 10);
    return buildMathQuestion({
      id: `g2_add2d_${seed}`,
      grade: 'G2',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText: `${a} + ${b} = ?`,
      promptSubtext: lang === 'EN' ? '2-digit addition with carry' : 'たし算の筆算',
      correctAnswer: String(ans),
      distractors: [String(noCarryTrap), String(ans - 1), String(ans + 10), String(ans + 1), String(ans - 10)],
      explanationJa: `${a} + ${b} = ${ans}`,
      explanationEn: `${a} + ${b} = ${ans}`,
    });
  },

  sub2DigitBorrow(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const aTens = randInt(4, 9);
    const aOnes = randInt(1, 4);
    const bTens = randInt(1, aTens - 2);
    const bOnes = randInt(aOnes + 2, 9);
    const a = aTens * 10 + aOnes;
    const b = bTens * 10 + bOnes;
    const ans = a - b;
    const invertedSubtractTrap = (aTens - bTens) * 10 + (bOnes - aOnes);
    const forgotBorrowTrap = (aTens - bTens) * 10 + (10 + aOnes - bOnes);
    return buildMathQuestion({
      id: `g2_sub2d_${seed}`,
      grade: 'G2',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText: `${a} - ${b} = ?`,
      promptSubtext: lang === 'EN' ? '2-digit subtraction with borrow' : 'ひき算の筆算',
      correctAnswer: String(ans),
      distractors: [
        String(invertedSubtractTrap),
        String(forgotBorrowTrap),
        String(ans - 1),
        String(ans + 1),
        String(ans - 10),
        String(ans + 2),
      ],
      explanationJa: `${a} - ${b} = ${ans}`,
      explanationEn: `${a} - ${b} = ${ans}`,
    });
  },

  placeValue1000(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const hundreds = randInt(1, 9);
    const tens = randInt(0, 9);
    const ones = randInt(0, 9);
    const ans = hundreds * 100 + tens * 10 + ones;
    const trapZero = hundreds * 100 + ones;
    const trapShift = hundreds * 10 + tens + ones;
    return buildMathQuestion({
      id: `g2_place1000_${seed}`,
      grade: 'G2',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText:
        lang === 'EN'
          ? `${hundreds} hundreds, ${tens} tens, ${ones} ones = ?`
          : `100が ${hundreds}こ、10が ${tens}こ、1が ${ones}こ で？`,
      promptSubtext: lang === 'EN' ? 'Numbers up to 1,000' : '1000までの数',
      correctAnswer: String(ans),
      distractors: [String(ans + 10), String(Math.max(100, ans - 10)), String(trapZero), String(trapShift), String(ans + 100)],
      explanationJa: `${hundreds * 100} + ${tens * 10} + ${ones} = ${ans}`,
      explanationEn: `${hundreds * 100} + ${tens * 10} + ${ones} = ${ans}`,
    });
  },

  kukuTable(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const a = randInt(2, 9);
    const b = randInt(2, 9);
    const ans = a * b;
    return buildMathQuestion({
      id: `g2_kuku_${seed}`,
      grade: 'G2',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText: `${a} × ${b} = ?`,
      promptSubtext: lang === 'EN' ? `Times table: ${a}s` : `九九: ${a}の段`,
      correctAnswer: String(ans),
      distractors: [
        String(a + b),
        String(a * (b - 1)),
        String(a * (b + 1)),
        String((a - 1) * b),
        String(ans + 2),
        String(Math.max(1, ans - 2)),
        String(ans + 10),
      ],
      explanationJa: `${a} × ${b} = ${ans}`,
      explanationEn: `${a} × ${b} = ${ans}`,
    });
  },

  kukuMissingFactor(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const a = randInt(2, 9);
    const b = randInt(2, 9);
    const prod = a * b;
    const missingFirst = Math.random() < 0.5;
    const prompt = missingFirst ? `□ × ${b} = ${prod}` : `${a} × □ = ${prod}`;
    const ans = missingFirst ? a : b;
    return buildMathQuestion({
      id: `g2_kuku_rev_${seed}`,
      grade: 'G2',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText: prompt,
      promptSubtext: lang === 'EN' ? 'Find the missing factor' : '□にあてはまる 九九の数は？',
      correctAnswer: String(ans),
      distractors: [String(ans + 1), String(Math.max(1, ans - 1)), String(ans + 2), String(Math.max(1, ans - 2))],
      explanationJa: `${a} × ${b} = ${prod}`,
      explanationEn: `${a} × ${b} = ${prod}`,
    });
  },

  kukuRules(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const a = randInt(2, 9);
    const b = randInt(2, 8);
    const isPlus = Math.random() < 0.5;
    if (isPlus) {
      const prompt = `${a} × ${b + 1} = ${a} × ${b} + □`;
      return buildMathQuestion({
        id: `g2_kuku_rules_${seed}`,
        grade: 'G2',
        domain: 'MATHEMATICAL_RELATIONS',
        language: lang,
        promptText: prompt,
        promptSubtext: lang === 'EN' ? 'Multiplication pattern rule' : 'かけ算のきまり',
        correctAnswer: String(a),
        distractors: [String(b), String(b + 1), String(a + 1), String(Math.max(1, a - 1)), '1'],
        explanationJa: `${a}の段は1つ増えるごとに ${a} 増えるので □ = ${a}`,
        explanationEn: `Each step in the ${a}s table adds ${a}, so □ = ${a}.`,
      });
    }
    const prompt = `${a} × ${b} = ${b} × □`;
    return buildMathQuestion({
      id: `g2_kuku_rules_${seed}`,
      grade: 'G2',
      domain: 'MATHEMATICAL_RELATIONS',
      language: lang,
      promptText: prompt,
      promptSubtext: lang === 'EN' ? 'Commutative property' : 'かけても同じになるきまり',
      correctAnswer: String(a),
      distractors: [String(b), String(a + 1), String(Math.max(1, a - 1)), String(a + b)],
      explanationJa: `入れ替えても同じ答え: ${a} × ${b} = ${b} × ${a}`,
      explanationEn: `Order does not change the product: ${a} × ${b} = ${b} × ${a}.`,
    });
  },

  clock5Min(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const hour = randInt(1, 12);
    const minute = pickRandom([5, 10, 15, 20, 25, 35, 40, 45, 50, 55]);
    const nextHour = hour === 12 ? 1 : hour + 1;
    const mPad = minute < 10 ? `0${minute}` : String(minute);
    const alt1 = (minute + 5) % 60;
    const alt2 = (minute + 55) % 60;
    const pad = (m: number) => (m < 10 ? `0${m}` : String(m));
    const ans = lang === 'EN' ? `${hour}:${mPad}` : `${hour}時${mPad}分`;
    const distractors =
      lang === 'EN'
        ? [`${hour}:${pad(alt1)}`, `${hour}:${pad(alt2)}`, `${nextHour}:${mPad}`, `${hour}:${pad(Math.floor(minute / 5))}`]
        : [`${hour}時${pad(alt1)}分`, `${hour}時${pad(alt2)}分`, `${nextHour}時${mPad}分`, `${hour}時${pad(Math.floor(minute / 5))}分`];
    return buildMathQuestion({
      id: `g2_clock5_${seed}`,
      grade: 'G2',
      domain: 'QUANTITIES_MEASUREMENT',
      language: lang,
      promptText: lang === 'EN' ? 'What time is shown?' : 'この時計は何時何分？',
      promptSubtext: lang === 'EN' ? '5-minute intervals' : '時計の読み方（5分きざみ）',
      promptImage: createClockSvg(hour, minute),
      correctAnswer: ans,
      distractors,
      explanationJa: `長い針が ${minute / 5} を指すので ${minute}分。${ans} です。`,
      explanationEn: `The minute hand points to ${minute / 5} (${minute} min), so it is ${ans}.`,
    });
  },

  unitsLength(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const mode = pickRandom(['M_TO_CM', 'CM_TO_MM', 'MIX_TO_CM', 'CM_TO_MIX']);
    if (mode === 'M_TO_CM') {
      const m = randInt(1, 9);
      const ans = `${m * 100}cm`;
      return buildMathQuestion({
        id: `g2_unit_len_${seed}`,
        grade: 'G2',
        domain: 'QUANTITIES_MEASUREMENT',
        language: lang,
        promptText: lang === 'EN' ? `${m}m = ? cm` : `${m}m は 何cm？`,
        promptSubtext: lang === 'EN' ? 'Length units (m, cm)' : '長さの単位',
        correctAnswer: ans,
        distractors: [`${m * 10}cm`, `${m * 1000}cm`, `${m * 50}cm`, `${(m + 1) * 100}cm`],
        explanationJa: `1m = 100cm なので ${m}m = ${ans}`,
        explanationEn: `1m = 100cm, so ${m}m = ${ans}`,
      });
    }
    if (mode === 'CM_TO_MM') {
      const cm = randInt(1, 15);
      const ans = `${cm * 10}mm`;
      return buildMathQuestion({
        id: `g2_unit_len_${seed}`,
        grade: 'G2',
        domain: 'QUANTITIES_MEASUREMENT',
        language: lang,
        promptText: lang === 'EN' ? `${cm}cm = ? mm` : `${cm}cm は 何mm？`,
        promptSubtext: lang === 'EN' ? 'Length units (cm, mm)' : '長さの単位',
        correctAnswer: ans,
        distractors: [`${cm * 100}mm`, `${cm * 1000}mm`, `${(cm + 1) * 10}mm`, `${Math.max(1, cm)}mm`],
        explanationJa: `1cm = 10mm なので ${cm}cm = ${ans}`,
        explanationEn: `1cm = 10mm, so ${cm}cm = ${ans}`,
      });
    }
    const m = randInt(1, 6);
    const cm = pickRandom([5, 8, 10, 20, 35, 40, 50, 65, 80]);
    const total = m * 100 + cm;
    if (mode === 'MIX_TO_CM') {
      const ans = `${total}cm`;
      return buildMathQuestion({
        id: `g2_unit_len_${seed}`,
        grade: 'G2',
        domain: 'QUANTITIES_MEASUREMENT',
        language: lang,
        promptText: lang === 'EN' ? `${m}m ${cm}cm = ? cm` : `${m}m ${cm}cm は 何cm？`,
        promptSubtext: lang === 'EN' ? 'Length conversion' : '長さの単位',
        correctAnswer: ans,
        distractors: [`${m * 10 + cm}cm`, `${m * 1000 + cm}cm`, `${total + 100}cm`, `${m * 100 + cm * 10}cm`],
        explanationJa: `${m * 100}cm + ${cm}cm = ${ans}`,
        explanationEn: `${m * 100}cm + ${cm}cm = ${ans}`,
      });
    }
    const ans = `${m}m ${cm}cm`;
    return buildMathQuestion({
      id: `g2_unit_len_${seed}`,
      grade: 'G2',
      domain: 'QUANTITIES_MEASUREMENT',
      language: lang,
      promptText: lang === 'EN' ? `${total}cm = ? m ? cm` : `${total}cm は 何m 何cm？`,
      promptSubtext: lang === 'EN' ? 'Length conversion' : '長さの単位',
      correctAnswer: ans,
      distractors: [`${m + 1}m ${cm}cm`, `${m * 10}m ${cm}cm`, `${Math.max(0, m - 1)}m ${cm}cm`, `${m}m ${cm + 10}cm`],
      explanationJa: `100cm = 1m なので ${total}cm = ${ans}`,
      explanationEn: `100cm = 1m, so ${total}cm = ${ans}`,
    });
  },

  unitsVolume(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const mode = pickRandom(['L_TO_DL', 'DL_TO_ML', 'L_TO_ML', 'MIX_TO_DL']);
    if (mode === 'L_TO_DL') {
      const l = randInt(1, 8);
      return buildMathQuestion({
        id: `g2_unit_vol_${seed}`,
        grade: 'G2',
        domain: 'QUANTITIES_MEASUREMENT',
        language: lang,
        promptText: lang === 'EN' ? `${l}L = ? dL` : `${l}L は 何dL？`,
        promptSubtext: lang === 'EN' ? 'Liquid volume (L, dL)' : '水のかさの単位',
        correctAnswer: `${l * 10}dL`,
        distractors: [`${l * 100}dL`, `${l * 1000}dL`, `${(l + 1) * 10}dL`, `${l * 5}dL`],
        explanationJa: `1L = 10dL なので ${l}L = ${l * 10}dL`,
        explanationEn: `1L = 10dL, so ${l}L = ${l * 10}dL`,
      });
    }
    if (mode === 'DL_TO_ML') {
      const dl = randInt(1, 9);
      return buildMathQuestion({
        id: `g2_unit_vol_${seed}`,
        grade: 'G2',
        domain: 'QUANTITIES_MEASUREMENT',
        language: lang,
        promptText: lang === 'EN' ? `${dl}dL = ? mL` : `${dl}dL は 何mL？`,
        promptSubtext: lang === 'EN' ? 'Liquid volume (dL, mL)' : '水のかさの単位',
        correctAnswer: `${dl * 100}mL`,
        distractors: [`${dl * 10}mL`, `${dl * 1000}mL`, `${dl * 50}mL`, `${(dl + 1) * 100}mL`],
        explanationJa: `1dL = 100mL なので ${dl}dL = ${dl * 100}mL`,
        explanationEn: `1dL = 100mL, so ${dl}dL = ${dl * 100}mL`,
      });
    }
    if (mode === 'L_TO_ML') {
      const l = randInt(1, 5);
      return buildMathQuestion({
        id: `g2_unit_vol_${seed}`,
        grade: 'G2',
        domain: 'QUANTITIES_MEASUREMENT',
        language: lang,
        promptText: lang === 'EN' ? `${l}L = ? mL` : `${l}L は 何mL？`,
        promptSubtext: lang === 'EN' ? 'Liquid volume (L, mL)' : '水のかさの単位',
        correctAnswer: `${l * 1000}mL`,
        distractors: [`${l * 100}mL`, `${l * 10}mL`, `${l * 10000}mL`, `${l * 500}mL`],
        explanationJa: `1L = 1000mL なので ${l}L = ${l * 1000}mL`,
        explanationEn: `1L = 1000mL, so ${l}L = ${l * 1000}mL`,
      });
    }
    const l = randInt(1, 5);
    const dl = randInt(1, 9);
    const total = l * 10 + dl;
    return buildMathQuestion({
      id: `g2_unit_vol_${seed}`,
      grade: 'G2',
      domain: 'QUANTITIES_MEASUREMENT',
      language: lang,
      promptText: lang === 'EN' ? `${l}L ${dl}dL = ? dL` : `${l}L ${dl}dL は 何dL？`,
      promptSubtext: lang === 'EN' ? 'Liquid volume conversion' : '水のかさの単位',
      correctAnswer: `${total}dL`,
      distractors: [`${l * 100 + dl}dL`, `${l + dl}dL`, `${total + 10}dL`, `${dl * 10 + l}dL`],
      explanationJa: `${l * 10}dL + ${dl}dL = ${total}dL`,
      explanationEn: `${l * 10}dL + ${dl}dL = ${total}dL`,
    });
  },

  unitsTime(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const mode = pickRandom(['DAY_TO_H', 'H_TO_MIN', 'MIN_TO_SEC', 'H_MIN_TO_MIN']);
    if (mode === 'DAY_TO_H') {
      const d = randInt(1, 3);
      const ans = d * 24;
      const unit = lang === 'EN' ? ' hours' : '時間';
      return buildMathQuestion({
        id: `g2_time_${seed}`,
        grade: 'G2',
        domain: 'QUANTITIES_MEASUREMENT',
        language: lang,
        promptText: lang === 'EN' ? `${d} day${d > 1 ? 's' : ''} = ? hours` : `${d}日は 何時間？`,
        promptSubtext: lang === 'EN' ? 'Time units' : '時間の単位',
        correctAnswer: `${ans}${unit}`,
        distractors: [`${d * 12}${unit}`, `${d * 60}${unit}`, `${(d + 1) * 24}${unit}`, `${ans + 10}${unit}`],
        explanationJa: `1日 = 24時間 なので ${d}日 = ${ans}時間`,
        explanationEn: `1 day = 24 hours, so ${d} day(s) = ${ans} hours.`,
      });
    }
    if (mode === 'H_TO_MIN') {
      const h = randInt(1, 4);
      const ans = h * 60;
      const unit = lang === 'EN' ? ' min' : '分';
      return buildMathQuestion({
        id: `g2_time_${seed}`,
        grade: 'G2',
        domain: 'QUANTITIES_MEASUREMENT',
        language: lang,
        promptText: lang === 'EN' ? `${h} hour${h > 1 ? 's' : ''} = ? minutes` : `${h}時間は 何分？`,
        promptSubtext: lang === 'EN' ? 'Time units' : '時間の単位',
        correctAnswer: `${ans}${unit}`,
        distractors: [`${h * 100}${unit}`, `${h * 30}${unit}`, `${h * 24}${unit}`, `${(h + 1) * 60}${unit}`],
        explanationJa: `1時間 = 60分 なので ${h}時間 = ${ans}分`,
        explanationEn: `1 hour = 60 min, so ${h} hour(s) = ${ans} min.`,
      });
    }
    if (mode === 'MIN_TO_SEC') {
      const m = randInt(1, 4);
      const ans = m * 60;
      const unit = lang === 'EN' ? ' sec' : '秒';
      return buildMathQuestion({
        id: `g2_time_${seed}`,
        grade: 'G2',
        domain: 'QUANTITIES_MEASUREMENT',
        language: lang,
        promptText: lang === 'EN' ? `${m} minute${m > 1 ? 's' : ''} = ? seconds` : `${m}分は 何秒？`,
        promptSubtext: lang === 'EN' ? 'Time units' : '時間の単位',
        correctAnswer: `${ans}${unit}`,
        distractors: [`${m * 100}${unit}`, `${m * 30}${unit}`, `${m * 10}${unit}`, `${(m + 1) * 60}${unit}`],
        explanationJa: `1分 = 60秒 なので ${m}分 = ${ans}秒`,
        explanationEn: `1 min = 60 sec, so ${m} minute(s) = ${ans} sec.`,
      });
    }
    const h = randInt(1, 2);
    const extra = pickRandom([10, 15, 20, 25, 30, 40, 45]);
    const ans = h * 60 + extra;
    const unit = lang === 'EN' ? ' min' : '分';
    return buildMathQuestion({
      id: `g2_time_${seed}`,
      grade: 'G2',
      domain: 'QUANTITIES_MEASUREMENT',
      language: lang,
      promptText: lang === 'EN' ? `${h}h ${extra}min = ? min` : `${h}時間${extra}分は 何分？`,
      promptSubtext: lang === 'EN' ? 'Convert hours to minutes' : '時間の計算',
      correctAnswer: `${ans}${unit}`,
      distractors: [`${h * 100 + extra}${unit}`, `${ans + 10}${unit}`, `${ans - 10}${unit}`, `${ans + 20}${unit}`],
      explanationJa: `${h * 60}分 + ${extra}分 = ${ans}分`,
      explanationEn: `${h * 60} + ${extra} = ${ans} min`,
    });
  },

  geometryG2(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    // Strictly unambiguous G2 definitions with NO giveaway readings in parentheses
    const items: {
      shape: BasicShapeKind;
      showMarks: boolean;
      jaP: string;
      enP: string;
      jaA: string;
      enA: string;
      jaD: string[];
      enD: string[];
      jaE: string;
      enE: string;
    }[] = [
      {
        shape: 'square',
        showMarks: true,
        jaP: '4つの角がすべて直角で、4つの辺の長さが等しい四角形は？',
        enP: 'Which quadrilateral has 4 right angles and 4 equal sides?',
        jaA: '正方形',
        enA: 'Square',
        jaD: ['長方形', '直角三角形', '三角形'],
        enD: ['Rectangle', 'Right Triangle', 'Triangle'],
        jaE: 'すべての辺が等しく角が直角なのは正方形です。',
        enE: 'A square has 4 right angles and 4 equal sides.',
      },
      {
        shape: 'rectangle',
        showMarks: true,
        jaP: '4つの角がすべて直角で、向かい合う辺の長さが等しい（たてと横がちがう）四角形は？',
        enP: 'Which shape has 4 right angles with unequal adjacent sides?',
        jaA: '長方形',
        enA: 'Rectangle',
        jaD: ['正方形', '直角三角形', '三角形'],
        enD: ['Square', 'Right Triangle', 'Triangle'],
        jaE: '向かい合う辺の長さが等しい長四角は長方形です。',
        enE: 'A rectangle has 4 right angles and equal opposite sides.',
      },
      {
        shape: 'right_triangle',
        showMarks: true,
        jaP: '1つの角が直角になっている三角形は？',
        enP: 'Which triangle has one right angle (90°)?',
        jaA: '直角三角形',
        enA: 'Right Triangle',
        jaD: ['正方形', '長方形', '円'],
        enD: ['Square', 'Rectangle', 'Circle'],
        jaE: '直角が1つある三角形を直角三角形といいます。',
        enE: 'A triangle with a 90° angle is a right triangle.',
      },
      {
        shape: 'rectangle',
        showMarks: true,
        jaP: '長方形の 向かい合う辺の長さは どうなっている？',
        enP: 'Opposite sides of a rectangle are:',
        jaA: '同じ長さ',
        enA: 'Equal length',
        jaD: ['ちがう長さ', '半分になる', '決まっていない'],
        enD: ['Different lengths', 'Half as long', 'Always changing'],
        jaE: '長方形の向かい合う辺の長さはいつも同じです。',
        enE: 'Opposite sides of a rectangle are always the same length.',
      },
    ];
    const item = pickRandom(items);
    return buildMathQuestion({
      id: `g2_geom_${seed}`,
      grade: 'G2',
      domain: 'GEOMETRIC_FIGURES',
      language: lang,
      promptText: lang === 'EN' ? item.enP : item.jaP,
      promptSubtext: lang === 'EN' ? 'Shape properties' : '形のとくちょう',
      promptImage: createBasicShapeSvg(item.shape, { showMarks: item.showMarks }),
      correctAnswer: lang === 'EN' ? item.enA : item.jaA,
      distractors: lang === 'EN' ? item.enD : item.jaD,
      explanationJa: item.jaE,
      explanationEn: item.enE,
    });
  },
};

// ============================================================================
// Grade 3 (第3学年) Generators
// ============================================================================

export const Grade3Generators = {
  divisionExact(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const divisor = randInt(2, 9);
    const quotient = randInt(2, 9);
    const dividend = divisor * quotient;
    return buildMathQuestion({
      id: `g3_div_exact_${seed}`,
      grade: 'G3',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText: `${dividend} ÷ ${divisor} = ?`,
      promptSubtext: lang === 'EN' ? 'Exact division' : '九九を使った わり算',
      correctAnswer: String(quotient),
      distractors: [String(quotient + 1), String(Math.max(1, quotient - 1)), String(quotient + 2), String(quotient + 3)],
      explanationJa: `${dividend} ÷ ${divisor} = ${quotient}`,
      explanationEn: `${dividend} ÷ ${divisor} = ${quotient}`,
    });
  },

  divisionWithRemainder(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const divisor = randInt(3, 9);
    const quotient = randInt(2, 8);
    const rem = randInt(1, divisor - 1);
    const dividend = divisor * quotient + rem;
    const sep = lang === 'EN' ? 'R' : 'あまり';
    const ans = `${quotient} ${sep} ${rem}`;
    const distractors = [
      `${quotient - 1} ${sep} ${rem + divisor}`,
      `${quotient} ${sep} ${rem + 1}`,
      `${quotient + 1} ${sep} ${divisor - rem}`,
      rem > 1 ? `${quotient} ${sep} ${rem - 1}` : `${quotient + 1} ${sep} ${rem}`,
    ];
    return buildMathQuestion({
      id: `g3_div_rem_${seed}`,
      grade: 'G3',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText: `${dividend} ÷ ${divisor} = ?`,
      promptSubtext: lang === 'EN' ? 'Find quotient & remainder' : '答えと 余りを もとめよう',
      correctAnswer: ans,
      distractors,
      explanationJa: `${dividend} ÷ ${divisor} = ${quotient} あまり ${rem}`,
      explanationEn: `${dividend} ÷ ${divisor} = ${quotient} R ${rem}`,
    });
  },

  mult2DigitBy1Digit(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const aOnes = randInt(2, 9);
    const b = randInt(Math.max(2, Math.ceil(10 / aOnes)), 9);
    const aTens = randInt(1, 8);
    const a = aTens * 10 + aOnes;
    const ans = a * b;
    const forgotCarry = aTens * b * 10 + ((aOnes * b) % 10);
    return buildMathQuestion({
      id: `g3_mult2d_${seed}`,
      grade: 'G3',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText: `${a} × ${b} = ?`,
      promptSubtext: lang === 'EN' ? '2-digit × 1-digit multiplication' : 'かけ算の筆算',
      correctAnswer: String(ans),
      distractors: [String(forgotCarry), String(ans - 10), String(ans + 10), String(Math.max(1, ans - b)), String(ans + b)],
      explanationJa: `${a} × ${b} = ${ans}`,
      explanationEn: `${a} × ${b} = ${ans}`,
    });
  },

  multByTens(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const a = randInt(2, 9);
    const b = randInt(2, 9) * 10;
    const ans = a * b;
    return buildMathQuestion({
      id: `g3_mult_tens_${seed}`,
      grade: 'G3',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText: `${a} × ${b} = ?`,
      promptSubtext: lang === 'EN' ? 'Multiply by tens' : '何十をかける計算',
      correctAnswer: String(ans),
      distractors: [String(ans / 10), String(ans * 10), String(ans + 10), String(Math.max(10, ans - b))],
      explanationJa: `${a} × ${b / 10} = ${ans / 10} を 10倍して ${ans}`,
      explanationEn: `${a} × ${b / 10} = ${ans / 10}, times 10 is ${ans}.`,
    });
  },

  decimalTenths(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const isAdd = Math.random() < 0.5;
    if (isAdd) {
      const a = randInt(2, 25) / 10;
      const b = randInt(3, 19) / 10;
      const ans = Math.round((a + b) * 10) / 10;
      const distractors = [
        formatDecimal(Math.max(0.1, ans - 0.1)),
        formatDecimal(ans + 0.1),
        formatDecimal(ans + 1.0),
        ...(ans > 1.05 ? [formatDecimal(ans - 1.0)] : [formatDecimal(ans + 0.2), formatDecimal(Math.max(0.1, ans - 0.2))]),
      ];
      return buildMathQuestion({
        id: `g3_dec_add_${seed}`,
        grade: 'G3',
        domain: 'NUMBERS_CALC',
        language: lang,
        promptText: `${formatDecimal(a)} + ${formatDecimal(b)} = ?`,
        promptSubtext: lang === 'EN' ? 'Decimal addition (tenths)' : '小数のたし算',
        correctAnswer: formatDecimal(ans),
        distractors,
        explanationJa: `${formatDecimal(a)} + ${formatDecimal(b)} = ${formatDecimal(ans)}`,
        explanationEn: `${formatDecimal(a)} + ${formatDecimal(b)} = ${formatDecimal(ans)}`,
      });
    }
    const ansNum = randInt(2, 20);
    const bNum = randInt(3, 15);
    const aNum = ansNum + bNum;
    const a = aNum / 10;
    const b = bNum / 10;
    const ans = ansNum / 10;
    const distractors = [
      formatDecimal(Math.max(0.1, ans - 0.1)),
      formatDecimal(ans + 0.1),
      formatDecimal(ans + 1.0),
      ...(ans > 1.05 ? [formatDecimal(ans - 1.0)] : [formatDecimal(ans + 0.2), formatDecimal(ans + 0.5)]),
    ];
    return buildMathQuestion({
      id: `g3_dec_sub_${seed}`,
      grade: 'G3',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText: `${formatDecimal(a)} - ${formatDecimal(b)} = ?`,
      promptSubtext: lang === 'EN' ? 'Decimal subtraction (tenths)' : '小数のひき算',
      correctAnswer: formatDecimal(ans),
      distractors,
      explanationJa: `${formatDecimal(a)} - ${formatDecimal(b)} = ${formatDecimal(ans)}`,
      explanationEn: `${formatDecimal(a)} - ${formatDecimal(b)} = ${formatDecimal(ans)}`,
    });
  },

  fractionCommonDenom(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const den = pickRandom([5, 6, 7, 8, 9, 10]);
    const isAdd = Math.random() < 0.6;
    if (isAdd) {
      const num1 = randInt(1, den - 2);
      const num2 = randInt(1, den - num1 - 1);
      const sumNum = num1 + num2;
      const ans = `${sumNum}/${den}`;
      // Note: do NOT use sumNum/(den+den) as trap when it reduces to the same value; buildMathQuestion also guards it
      return buildMathQuestion({
        id: `g3_frac_add_${seed}`,
        grade: 'G3',
        domain: 'NUMBERS_CALC',
        language: lang,
        promptText: `${num1}/${den} + ${num2}/${den} = ?`,
        promptSubtext: lang === 'EN' ? 'Add fractions (same denominator)' : '分母が同じ分数のたし算',
        promptImage: createFractionBarSvg(num1, den, num2),
        correctAnswer: ans,
        distractors: [`${Math.max(1, sumNum - 1)}/${den}`, `${sumNum + 1}/${den}`, `${sumNum}/${den + 1}`, `${sumNum}/${Math.max(2, den - 1)}`],
        explanationJa: `分母はそのまま、分子だけをたす: ${num1}/${den} + ${num2}/${den} = ${ans}`,
        explanationEn: `Keep the denominator, add the numerators: ${ans}`,
      });
    }
    const num1 = randInt(3, den - 1);
    const num2 = randInt(1, num1 - 1);
    const diffNum = num1 - num2;
    const ans = `${diffNum}/${den}`;
    return buildMathQuestion({
      id: `g3_frac_sub_${seed}`,
      grade: 'G3',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText: `${num1}/${den} - ${num2}/${den} = ?`,
      promptSubtext: lang === 'EN' ? 'Subtract fractions (same denominator)' : '分母が同じ分数のひき算',
      promptImage: createFractionBarSvg(num1, den),
      correctAnswer: ans,
      distractors: [`${diffNum + 1}/${den}`, `${Math.max(1, diffNum - 1)}/${den}`, `${diffNum}/${den + 1}`, `${num1 + num2}/${den}`],
      explanationJa: `分母はそのまま、分子だけをひく: ${num1}/${den} - ${num2}/${den} = ${ans}`,
      explanationEn: `Keep the denominator, subtract the numerators: ${ans}`,
    });
  },

  boxEquation(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const mode = pickRandom(['ADD', 'SUB']);
    if (mode === 'ADD') {
      const box = randInt(6, 38);
      const b = randInt(8, 35);
      const sum = box + b;
      return buildMathQuestion({
        id: `g3_box_eq_${seed}`,
        grade: 'G3',
        domain: 'MATHEMATICAL_RELATIONS',
        language: lang,
        promptText: Math.random() < 0.5 ? `□ + ${b} = ${sum}` : `${b} + □ = ${sum}`,
        promptSubtext: lang === 'EN' ? 'Find the value of □' : '□を使った式（□の数は？）',
        correctAnswer: String(box),
        distractors: [String(sum + b), String(box + 10), String(Math.max(1, box - 10)), String(box + 1), String(Math.max(1, box - 1))],
        explanationJa: `□ = ${sum} - ${b} = ${box}`,
        explanationEn: `□ = ${sum} - ${b} = ${box}`,
      });
    }
    const box = randInt(25, 75);
    const b = randInt(8, box - 6);
    const diff = box - b;
    return buildMathQuestion({
      id: `g3_box_eq_${seed}`,
      grade: 'G3',
      domain: 'MATHEMATICAL_RELATIONS',
      language: lang,
      promptText: `□ - ${b} = ${diff}`,
      promptSubtext: lang === 'EN' ? 'Find the value of □' : '□を使った式（□の数は？）',
      correctAnswer: String(box),
      distractors: [String(Math.max(1, diff - b)), String(box + 10), String(Math.max(1, box - 10)), String(box + 2), String(Math.max(1, box - 2))],
      explanationJa: `□ = ${diff} + ${b} = ${box}`,
      explanationEn: `□ = ${diff} + ${b} = ${box}`,
    });
  },

  unitsWeightAndDistance(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const mode = pickRandom(['KG_TO_G', 'T_TO_KG', 'KM_TO_M', 'MIX_KM_M', 'MIX_KG_G']);
    if (mode === 'KG_TO_G') {
      const kg = randInt(1, 9);
      return buildMathQuestion({
        id: `g3_unit_w_${seed}`,
        grade: 'G3',
        domain: 'QUANTITIES_MEASUREMENT',
        language: lang,
        promptText: lang === 'EN' ? `${kg}kg = ? g` : `${kg}kg は 何g？`,
        promptSubtext: lang === 'EN' ? 'Weight units' : '重さの単位',
        correctAnswer: `${kg * 1000}g`,
        distractors: [`${kg * 100}g`, `${kg * 10}g`, `${kg * 10000}g`, `${kg * 500}g`],
        explanationJa: `1kg = 1000g なので ${kg}kg = ${kg * 1000}g`,
        explanationEn: `1kg = 1000g, so ${kg}kg = ${kg * 1000}g`,
      });
    }
    if (mode === 'T_TO_KG') {
      const tVal = randInt(1, 6);
      return buildMathQuestion({
        id: `g3_unit_w_${seed}`,
        grade: 'G3',
        domain: 'QUANTITIES_MEASUREMENT',
        language: lang,
        promptText: lang === 'EN' ? `${tVal}t = ? kg` : `${tVal}t（トン）は 何kg？`,
        promptSubtext: lang === 'EN' ? 'Weight units (tonnes)' : '重さの単位',
        correctAnswer: `${tVal * 1000}kg`,
        distractors: [`${tVal * 100}kg`, `${tVal * 10000}kg`, `${tVal * 500}kg`, `${(tVal + 1) * 1000}kg`],
        explanationJa: `1t = 1000kg なので ${tVal}t = ${tVal * 1000}kg`,
        explanationEn: `1t = 1000kg, so ${tVal}t = ${tVal * 1000}kg`,
      });
    }
    if (mode === 'KM_TO_M') {
      const km = randInt(1, 8);
      return buildMathQuestion({
        id: `g3_unit_w_${seed}`,
        grade: 'G3',
        domain: 'QUANTITIES_MEASUREMENT',
        language: lang,
        promptText: lang === 'EN' ? `${km}km = ? m` : `${km}km は 何m？`,
        promptSubtext: lang === 'EN' ? 'Distance units' : '長さの単位',
        correctAnswer: `${km * 1000}m`,
        distractors: [`${km * 100}m`, `${km * 10}m`, `${km * 10000}m`, `${km * 500}m`],
        explanationJa: `1km = 1000m なので ${km}km = ${km * 1000}m`,
        explanationEn: `1km = 1000m, so ${km}km = ${km * 1000}m`,
      });
    }
    const big = randInt(1, 5);
    const small = pickRandom([30, 40, 50, 80, 120, 250, 450, 600]);
    const total = big * 1000 + small;
    const isKm = mode === 'MIX_KM_M';
    const bigU = isKm ? 'km' : 'kg';
    const smallU = isKm ? 'm' : 'g';
    return buildMathQuestion({
      id: `g3_unit_w_${seed}`,
      grade: 'G3',
      domain: 'QUANTITIES_MEASUREMENT',
      language: lang,
      promptText: lang === 'EN' ? `${big}${bigU} ${small}${smallU} = ? ${smallU}` : `${big}${bigU} ${small}${smallU} は 何${smallU}？`,
      promptSubtext: lang === 'EN' ? 'Metric conversion' : isKm ? '長さの単位' : '重さの単位',
      correctAnswer: `${total}${smallU}`,
      distractors: [`${big * 100 + small}${smallU}`, `${big * 1000 + small * 10}${smallU}`, `${total + 100}${smallU}`, `${big * 10000 + small}${smallU}`],
      explanationJa: `${big * 1000}${smallU} + ${small}${smallU} = ${total}${smallU}`,
      explanationEn: `${big * 1000} + ${small} = ${total}${smallU}`,
    });
  },

  elapsedTime(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const startHour = randInt(8, 10);
    const startMin = pickRandom([10, 15, 20, 25, 30, 40]);
    const durationMin = pickRandom([20, 25, 30, 35, 40, 45]);
    const totalStartMinutes = startHour * 60 + startMin;
    const totalEndMinutes = totalStartMinutes + durationMin;
    const endHour = Math.floor(totalEndMinutes / 60);
    const endMin = totalEndMinutes % 60;
    const mStr = (m: number) => (m < 10 ? `0${m}` : `${m}`);
    const unit = lang === 'EN' ? ' min' : '分間';

    return buildMathQuestion({
      id: `g3_elapsed_${seed}`,
      grade: 'G3',
      domain: 'QUANTITIES_MEASUREMENT',
      language: lang,
      promptText:
        lang === 'EN'
          ? `How many minutes from ${startHour}:${mStr(startMin)} to ${endHour}:${mStr(endMin)}?`
          : `午前${startHour}時${mStr(startMin)}分〜${endHour}時${mStr(endMin)}分は何分間？`,
      promptSubtext: lang === 'EN' ? 'Elapsed time' : '何分間 たったかな？',
      correctAnswer: `${durationMin}${unit}`,
      distractors: [`${durationMin - 10}${unit}`, `${durationMin + 10}${unit}`, `${durationMin + 15}${unit}`, `${durationMin - 5}${unit}`],
      explanationJa: `${totalEndMinutes}分 - ${totalStartMinutes}分 = ${durationMin}分間`,
      explanationEn: `${totalEndMinutes} - ${totalStartMinutes} = ${durationMin} minutes`,
    });
  },

  circlesAndTriangles(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const mode = pickRandom(['R_TO_D', 'D_TO_R', 'ISO_ANGLE', 'EQ_PERIM']);
    if (mode === 'R_TO_D') {
      const r = randInt(3, 15);
      const d = r * 2;
      return buildMathQuestion({
        id: `g3_circle_d_${seed}`,
        grade: 'G3',
        domain: 'GEOMETRIC_FIGURES',
        language: lang,
        promptText: lang === 'EN' ? `Radius is ${r}cm. What is the diameter?` : `半径が ${r}cm の円の 直径は 何cm？`,
        promptSubtext: lang === 'EN' ? 'Circle radius & diameter' : '円の 直径と 半径',
        promptImage: createAreaDiagramSvg({ kind: 'circle', radius: r }),
        correctAnswer: `${d}cm`,
        distractors: [`${r}cm`, `${r + 2}cm`, `${d + 2}cm`, `${Math.max(1, d - 2)}cm`],
        explanationJa: `直径 = 半径 × 2 = ${r} × 2 = ${d}cm`,
        explanationEn: `Diameter = 2 × radius = 2 × ${r} = ${d}cm`,
      });
    }
    if (mode === 'D_TO_R') {
      const r = randInt(3, 12);
      const d = r * 2;
      return buildMathQuestion({
        id: `g3_circle_r_${seed}`,
        grade: 'G3',
        domain: 'GEOMETRIC_FIGURES',
        language: lang,
        promptText: lang === 'EN' ? `Diameter is ${d}cm. What is the radius?` : `直径が ${d}cm の円の 半径は 何cm？`,
        promptSubtext: lang === 'EN' ? 'Circle radius & diameter' : '円の 直径と 半径',
        promptImage: createAreaDiagramSvg({ kind: 'circle', diameter: d }),
        correctAnswer: `${r}cm`,
        distractors: [`${d}cm`, `${r + 1}cm`, `${Math.max(1, r - 1)}cm`, `${d + 2}cm`],
        explanationJa: `半径 = 直径 ÷ 2 = ${d} ÷ 2 = ${r}cm`,
        explanationEn: `Radius = diameter ÷ 2 = ${d} ÷ 2 = ${r}cm`,
      });
    }
    if (mode === 'EQ_PERIM') {
      const s = randInt(3, 12);
      const ans = s * 3;
      return buildMathQuestion({
        id: `g3_tri_eq_${seed}`,
        grade: 'G3',
        domain: 'GEOMETRIC_FIGURES',
        language: lang,
        promptText:
          lang === 'EN'
            ? `Equilateral triangle with side ${s}cm. Perimeter = ?`
            : `1辺が ${s}cm の 正三角形の まわりの長さは？`,
        promptSubtext: lang === 'EN' ? 'Equilateral triangles' : '正三角形の性質',
        promptImage: createBasicShapeSvg('equilateral_triangle', { showMarks: true }),
        correctAnswer: `${ans}cm`,
        distractors: [`${s * 2}cm`, `${s * 4}cm`, `${ans + s}cm`, `${s + 3}cm`],
        explanationJa: `3つの辺が等しいので ${s} × 3 = ${ans}cm`,
        explanationEn: `All 3 sides are equal: ${s} × 3 = ${ans}cm`,
      });
    }
    return buildMathQuestion({
      id: `g3_tri_iso_${seed}`,
      grade: 'G3',
      domain: 'GEOMETRIC_FIGURES',
      language: lang,
      promptText:
        lang === 'EN'
          ? 'Which triangle has 2 equal sides?'
          : '2つの辺の長さが等しい 三角形は？',
      promptSubtext: lang === 'EN' ? 'Types of triangles' : '三角形のなかま',
      promptImage: createBasicShapeSvg('isosceles_triangle', { showMarks: true }),
      correctAnswer: lang === 'EN' ? 'Isosceles Triangle' : '二等辺三角形',
      distractors:
        lang === 'EN'
          ? ['Equilateral Triangle', 'Right Triangle', 'Square']
          : ['正三角形', '直角三角形', '正方形'],
      explanationJa: '2つの辺の長さが等しい三角形は 二等辺三角形です。',
      explanationEn: 'A triangle with 2 equal sides is an isosceles triangle.',
    });
  },
};

// ============================================================================
// Grade 4 (第4学年) Generators
// ============================================================================

export const Grade4Generators = {
  division2DigitDivisor(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const divisor = pickRandom([12, 15, 16, 20, 21, 24, 25, 30, 40]);
    const quotient = randInt(2, 7);
    const dividend = divisor * quotient;
    return buildMathQuestion({
      id: `g4_div2d_${seed}`,
      grade: 'G4',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText: `${dividend} ÷ ${divisor} = ?`,
      promptSubtext: lang === 'EN' ? 'Division by 2-digit numbers' : '2けたの わり算',
      correctAnswer: String(quotient),
      distractors: [String(quotient + 1), String(Math.max(1, quotient - 1)), String(quotient + 2), String(quotient + 3)],
      explanationJa: `${dividend} ÷ ${divisor} = ${quotient}`,
      explanationEn: `${dividend} ÷ ${divisor} = ${quotient}`,
    });
  },

  orderOfOperations(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const mode = pickRandom(['ADD_MULT', 'PARENTHESES', 'SUB_DIV']);
    if (mode === 'PARENTHESES') {
      const a = randInt(3, 12);
      const b = randInt(2, 8);
      const c = randInt(3, 7);
      const ans = (a + b) * c;
      return buildMathQuestion({
        id: `g4_order_paren_${seed}`,
        grade: 'G4',
        domain: 'MATHEMATICAL_RELATIONS',
        language: lang,
        promptText: `(${a} + ${b}) × ${c} = ?`,
        promptSubtext: lang === 'EN' ? 'Order of operations' : '計算の順序に気をつけよう',
        correctAnswer: String(ans),
        distractors: [String(a + b * c), String(ans - c), String(ans + c), String(a + b + c)],
        explanationJa: `（ ）を先に計算: (${a} + ${b}) = ${a + b}。次に ${a + b} × ${c} = ${ans}`,
        explanationEn: `Parentheses first: ${a + b} × ${c} = ${ans}`,
      });
    }
    if (mode === 'SUB_DIV') {
      const b = randInt(2, 6);
      const c = randInt(2, 6);
      const dividend = b * c;
      const k = randInt(1, 4);
      const a = dividend + k * c;
      const ans = a - b;
      return buildMathQuestion({
        id: `g4_order_div_${seed}`,
        grade: 'G4',
        domain: 'MATHEMATICAL_RELATIONS',
        language: lang,
        promptText: `${a} - ${dividend} ÷ ${c} = ?`,
        promptSubtext: lang === 'EN' ? 'Divide before subtracting' : '計算の順序に気をつけよう',
        correctAnswer: String(ans),
        distractors: [String(k), String(Math.max(1, ans - 2)), String(ans + 2), String(a + b)],
        explanationJa: `わり算を先に計算: ${dividend} ÷ ${c} = ${b}。次に ${a} - ${b} = ${ans}`,
        explanationEn: `Divide first: ${a} - ${b} = ${ans}`,
      });
    }
    const a = randInt(10, 40);
    const b = randInt(2, 6);
    const c = randInt(3, 7);
    const ans = a + b * c;
    return buildMathQuestion({
      id: `g4_order_mult_${seed}`,
      grade: 'G4',
      domain: 'MATHEMATICAL_RELATIONS',
      language: lang,
      promptText: `${a} + ${b} × ${c} = ?`,
      promptSubtext: lang === 'EN' ? 'Multiply before adding' : '計算の順序に気をつけよう',
      correctAnswer: String(ans),
      distractors: [String((a + b) * c), String(ans - 2), String(ans + 2), String(ans + 10)],
      explanationJa: `かけ算を先に計算: ${b} × ${c} = ${b * c}。次に ${a} + ${b * c} = ${ans}`,
      explanationEn: `Multiply first: ${a} + ${b * c} = ${ans}`,
    });
  },

  roundingShishagonyu(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const place = pickRandom([
      { base: 100, ja: '百の位', en: 'hundreds', prevJa: '十の位', prevEn: 'tens' },
      { base: 1000, ja: '千の位', en: 'thousands', prevJa: '百の位', prevEn: 'hundreds' },
      { base: 10000, ja: '一万の位', en: 'ten-thousands', prevJa: '千の位', prevEn: 'thousands' },
    ]);
    const head = randInt(12, 78);
    const nextDigit = randInt(1, 9);
    const tail = randInt(1, place.base / 10 - 1);
    const fullNum = head * place.base + nextDigit * (place.base / 10) + tail;
    const isRoundUp = nextDigit >= 5;
    const rounded = (isRoundUp ? head + 1 : head) * place.base;
    const wrongRound = (isRoundUp ? head : head + 1) * place.base;

    return buildMathQuestion({
      id: `g4_round_${seed}`,
      grade: 'G4',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText:
        lang === 'EN'
          ? `Round ${fullNum.toLocaleString('en-US')} to the nearest ${place.en}`
          : `${fullNum.toLocaleString('en-US')} を四捨五入して${place.ja}までにすると？`,
      promptSubtext: lang === 'EN' ? 'Rounding (Shishagonyu)' : '四捨五入して がい数にしよう',
      correctAnswer: rounded.toLocaleString('en-US'),
      distractors: [
        wrongRound.toLocaleString('en-US'),
        ((head + 2) * place.base).toLocaleString('en-US'),
        (head * place.base + place.base / 2).toLocaleString('en-US'),
        (Math.max(1, head - 1) * place.base).toLocaleString('en-US'),
      ],
      explanationJa: `${place.prevJa}が ${nextDigit} なので ${isRoundUp ? '切り上げ' : '切り捨て'} で ${rounded.toLocaleString('en-US')}`,
      explanationEn: `The ${place.prevEn} digit is ${nextDigit}, so round ${isRoundUp ? 'up' : 'down'} to ${rounded.toLocaleString('en-US')}.`,
    });
  },

  decimalsHundredths(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const isAdd = Math.random() < 0.55;
    if (isAdd) {
      const a = randInt(150, 480) / 100;
      const b = randInt(120, 390) / 100;
      const ans = Math.round((a + b) * 100) / 100;
      return buildMathQuestion({
        id: `g4_dec_hundredths_${seed}`,
        grade: 'G4',
        domain: 'NUMBERS_CALC',
        language: lang,
        promptText: `${formatDecimal(a)} + ${formatDecimal(b)} = ?`,
        promptSubtext: lang === 'EN' ? 'Decimal addition (hundredths)' : '小数第2位のたし算',
        correctAnswer: formatDecimal(ans),
        distractors: [formatDecimal(ans - 0.1), formatDecimal(ans + 0.01), formatDecimal(ans - 0.01), formatDecimal(ans + 0.1)],
        explanationJa: `${formatDecimal(a)} + ${formatDecimal(b)} = ${formatDecimal(ans)}`,
        explanationEn: `${formatDecimal(a)} + ${formatDecimal(b)} = ${formatDecimal(ans)}`,
      });
    }
    const ansCents = randInt(55, 350);
    const bCents = randInt(40, 220);
    const a = (ansCents + bCents) / 100;
    const b = bCents / 100;
    const ans = ansCents / 100;
    return buildMathQuestion({
      id: `g4_dec_hundredths_${seed}`,
      grade: 'G4',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText: `${formatDecimal(a)} - ${formatDecimal(b)} = ?`,
      promptSubtext: lang === 'EN' ? 'Decimal subtraction (hundredths)' : '小数第2位のひき算',
      correctAnswer: formatDecimal(ans),
      distractors: [formatDecimal(ans + 0.1), formatDecimal(Math.max(0.01, ans - 0.1)), formatDecimal(ans + 0.01), formatDecimal(Math.max(0.01, ans - 0.01))],
      explanationJa: `${formatDecimal(a)} - ${formatDecimal(b)} = ${formatDecimal(ans)}`,
      explanationEn: `${formatDecimal(a)} - ${formatDecimal(b)} = ${formatDecimal(ans)}`,
    });
  },

  improperToMixed(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const den = pickRandom([3, 4, 5, 6, 7]);
    const whole = randInt(2, 5);
    const rem = randInt(1, den - 1);
    const num = whole * den + rem;
    const sep = lang === 'EN' ? ' ' : 'と';
    const ans = `${whole}${sep}${rem}/${den}`;
    const altRem = rem === den - 1 ? rem - 1 : rem + 1;
    return buildMathQuestion({
      id: `g4_frac_mixed_${seed}`,
      grade: 'G4',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText: lang === 'EN' ? `Convert ${num}/${den} to a mixed number` : `${num}/${den} を 帯分数に直すと？`,
      promptSubtext: lang === 'EN' ? 'Improper to mixed fractions' : '仮分数を 帯分数に変換',
      correctAnswer: ans,
      distractors: [
        `${whole - 1}${sep}${rem}/${den}`,
        `${whole + 1}${sep}${rem}/${den}`,
        `${whole}${sep}${altRem}/${den}`,
        `${whole + 2}${sep}${rem}/${den}`,
      ],
      explanationJa: `${num} ÷ ${den} = ${whole} あまり ${rem} なので ${ans}`,
      explanationEn: `${num} ÷ ${den} = ${whole} R ${rem}, so ${ans}`,
    });
  },

  areaRectangle(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const isSquare = Math.random() < 0.35;
    if (isSquare) {
      let side = randInt(3, 14);
      if (side === 4) side = 5; // Avoid Area === Perimeter (16)
      const ans = side * side;
      const perimTrap = side * 4;
      return buildMathQuestion({
        id: `g4_area_sq_${seed}`,
        grade: 'G4',
        domain: 'QUANTITIES_MEASUREMENT',
        language: lang,
        promptText: lang === 'EN' ? `Area of a ${side}cm square?` : `1辺 ${side}cm の 正方形の面積は？`,
        promptSubtext: lang === 'EN' ? 'Square area' : '正方形の面積',
        promptImage: createAreaDiagramSvg({ kind: 'rectangle', height: side, width: side }),
        correctAnswer: `${ans}cm²`,
        distractors: [`${perimTrap}cm²`, `${ans + side}cm²`, `${Math.max(1, ans - side)}cm²`, `${ans * 2}cm²`],
        explanationJa: `${side} × ${side} = ${ans}cm²`,
        explanationEn: `${side} × ${side} = ${ans}cm²`,
      });
    }
    let length = randInt(5, 15);
    let width = randInt(3, length - 1);
    if ((length - 2) * (width - 2) === 4) length += 1;
    const ans = length * width;
    const perimeterTrap = (length + width) * 2;
    return buildMathQuestion({
      id: `g4_area_rect_${seed}`,
      grade: 'G4',
      domain: 'QUANTITIES_MEASUREMENT',
      language: lang,
      promptText:
        lang === 'EN'
          ? `Area of a ${length}cm × ${width}cm rectangle?`
          : `たて ${length}cm、横 ${width}cm の長方形の面積は？`,
      promptSubtext: lang === 'EN' ? 'Rectangle area' : '長方形の面積',
      promptImage: createAreaDiagramSvg({ kind: 'rectangle', height: length, width }),
      correctAnswer: `${ans}cm²`,
      distractors: [`${perimeterTrap}cm²`, `${ans - 4}cm²`, `${ans + length}cm²`, `${perimeterTrap + 2}cm²`],
      explanationJa: `${length} × ${width} = ${ans}cm²`,
      explanationEn: `${length} × ${width} = ${ans}cm²`,
    });
  },

  areaUnits(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const k = randInt(1, 5);
    const items = [
      {
        jaP: `${k}a（アール）は 何m²？`,
        enP: `${k}a (are) = ? m²`,
        ans: `${k * 100}m²`,
        dist: [`${k * 10}m²`, `${k * 1000}m²`, `${k * 10000}m²`, `${k * 50}m²`],
        jaE: `1a = 100m² なので ${k}a = ${k * 100}m²`,
        enE: `1a = 100m², so ${k}a = ${k * 100}m²`,
      },
      {
        jaP: `${k}ha（ヘクタール）は 何a？`,
        enP: `${k}ha (hectare) = ? a`,
        ans: `${k * 100}a`,
        dist: [`${k * 10}a`, `${k * 1000}a`, `${k * 10000}a`, `${k * 50}a`],
        jaE: `1ha = 100a なので ${k}ha = ${k * 100}a`,
        enE: `1ha = 100a, so ${k}ha = ${k * 100}a`,
      },
      {
        jaP: `${k}ha は 何m²？`,
        enP: `${k}ha = ? m²`,
        ans: `${k * 10000}m²`,
        dist: [`${k * 1000}m²`, `${k * 100}m²`, `${k * 100000}m²`, `${k * 5000}m²`],
        jaE: `1ha = 10000m² なので ${k}ha = ${k * 10000}m²`,
        enE: `1ha = 10000m², so ${k}ha = ${k * 10000}m²`,
      },
      {
        jaP: `${k}km² は 何ha？`,
        enP: `${k}km² = ? ha`,
        ans: `${k * 100}ha`,
        dist: [`${k * 10}ha`, `${k * 1000}ha`, `${k * 10000}ha`, `${k * 50}ha`],
        jaE: `1km² = 100ha なので ${k}km² = ${k * 100}ha`,
        enE: `1km² = 100ha, so ${k}km² = ${k * 100}ha`,
      },
    ];
    const item = pickRandom(items);
    return buildMathQuestion({
      id: `g4_area_unit_${seed}`,
      grade: 'G4',
      domain: 'QUANTITIES_MEASUREMENT',
      language: lang,
      promptText: lang === 'EN' ? item.enP : item.jaP,
      promptSubtext: lang === 'EN' ? 'Area units (a, ha, km²)' : '大きな面積の単位',
      correctAnswer: item.ans,
      distractors: item.dist,
      explanationJa: item.jaE,
      explanationEn: item.enE,
    });
  },

  anglesG4(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const angleA = randInt(3, 14) * 10;
    const ans = 180 - angleA;
    return buildMathQuestion({
      id: `g4_angle_${seed}`,
      grade: 'G4',
      domain: 'GEOMETRIC_FIGURES',
      language: lang,
      promptText: lang === 'EN' ? 'Find the missing angle on a straight line' : '一直線（180°）の ?° は いくつ？',
      promptSubtext: lang === 'EN' ? 'Straight angle = 180°' : '角度の計算',
      promptImage: createAngleDiagramSvg({ kind: 'straight_line', angleA }),
      correctAnswer: `${ans}°`,
      distractors: [`${Math.abs(90 - angleA) || 10}°`, `${ans + 10}°`, `${Math.max(10, ans - 10)}°`, `${angleA}°`],
      explanationJa: `180° - ${angleA}° = ${ans}°`,
      explanationEn: `180° - ${angleA}° = ${ans}°`,
    });
  },

  solidsG4(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const isCube = Math.random() < 0.45;
    const nameJa = isCube ? '立方体' : '直方体';
    const nameEn = isCube ? 'cube' : 'rectangular prism';
    const side = isCube ? randInt(4, 9) : 0;
    const img = isCube
      ? createVolumeBoxSvg(side, side, side)
      : createVolumeBoxSvg(randInt(5, 10), randInt(3, 6), randInt(3, 7));
    const items = [
      {
        jaP: `${nameJa}の「面」は 全部で いくつ？`,
        enP: `How many faces does a ${nameEn} have?`,
        ans: lang === 'EN' ? '6' : '6こ',
        dist: lang === 'EN' ? ['4', '8', '12'] : ['4こ', '8こ', '12こ'],
        jaE: `${nameJa}の面は 6こ です。`,
        enE: `A ${nameEn} has 6 faces.`,
      },
      {
        jaP: `${nameJa}の「辺」は 全部で 何本？`,
        enP: `How many edges does a ${nameEn} have?`,
        ans: lang === 'EN' ? '12' : '12本',
        dist: lang === 'EN' ? ['6', '8', '10'] : ['6本', '8本', '10本'],
        jaE: `${nameJa}の辺は 12本 です。`,
        enE: `A ${nameEn} has 12 edges.`,
      },
      {
        jaP: `${nameJa}の「頂点」は 全部で いくつ？`,
        enP: `How many vertices does a ${nameEn} have?`,
        ans: lang === 'EN' ? '8' : '8こ',
        dist: lang === 'EN' ? ['6', '10', '12'] : ['6こ', '10こ', '12こ'],
        jaE: `${nameJa}の頂点は 8こ です。`,
        enE: `A ${nameEn} has 8 vertices.`,
      },
    ];
    const q = pickRandom(items);
    return buildMathQuestion({
      id: `g4_solids_${seed}`,
      grade: 'G4',
      domain: 'GEOMETRIC_FIGURES',
      language: lang,
      promptText: lang === 'EN' ? q.enP : q.jaP,
      promptSubtext: lang === 'EN' ? '3D solid properties' : '直方体と立方体',
      promptImage: img,
      correctAnswer: q.ans,
      distractors: q.dist,
      explanationJa: q.jaE,
      explanationEn: q.enE,
    });
  },

  geometryG4(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    // Unambiguous definitions with NO giveaway parenthetical readings
    const items: {
      shape: BasicShapeKind;
      showMarks?: boolean;
      showDiagonals?: boolean;
      jaP: string;
      enP: string;
      jaA: string;
      enA: string;
      jaD: string[];
      enD: string[];
      jaE: string;
      enE: string;
    }[] = [
      {
        shape: 'trapezoid',
        showMarks: true,
        jaP: '向かい合う 1組の辺だけが 平行な四角形は？',
        enP: 'Which quadrilateral has exactly ONE pair of parallel sides?',
        jaA: '台形',
        enA: 'Trapezoid',
        jaD: ['平行四辺形', '長方形', 'ひし形'],
        enD: ['Parallelogram', 'Rectangle', 'Rhombus'],
        jaE: '平行な辺が1組だけの四角形は台形です。',
        enE: 'A trapezoid has exactly one pair of parallel sides.',
      },
      {
        shape: 'parallelogram',
        showMarks: true,
        jaP: '向かい合う 2組の辺が平行で、角が直角ではない四角形は？',
        enP: 'Two pairs of parallel sides, no right angles — what shape?',
        jaA: '平行四辺形',
        enA: 'Parallelogram',
        jaD: ['台形', '長方形', '正方形'],
        enD: ['Trapezoid', 'Rectangle', 'Square'],
        jaE: '向かい合う2組の辺が平行な四角形は平行四辺形です。',
        enE: 'A parallelogram has 2 pairs of parallel opposite sides.',
      },
      {
        shape: 'rhombus',
        showDiagonals: true,
        jaP: '4つの辺が等しく、対角線が垂直に交わる（角が直角でない）四角形は？',
        enP: '4 equal sides with perpendicular diagonals (no right angles)?',
        jaA: 'ひし形',
        enA: 'Rhombus',
        jaD: ['長方形', '台形', '直角三角形'],
        enD: ['Rectangle', 'Trapezoid', 'Right Triangle'],
        jaE: '4つの辺が等しく対角線が90°に交わる四角形はひし形です。',
        enE: 'A rhombus has 4 equal sides and perpendicular diagonals.',
      },
      {
        shape: 'rectangle',
        showDiagonals: true,
        jaP: '2本の直線が 直角（90°）に交わる関係を 何という？',
        enP: 'Two lines crossing at 90° are called:',
        jaA: '垂直',
        enA: 'Perpendicular',
        jaD: ['平行', '合同', '対称'],
        enD: ['Parallel', 'Congruent', 'Symmetric'],
        jaE: '90°に交わる関係は「垂直」です。',
        enE: 'Lines that meet at a 90° angle are perpendicular.',
      },
      {
        shape: 'parallelogram',
        showMarks: true,
        jaP: 'どこまで伸ばしても 交わらない2本の直線の関係は？',
        enP: 'Two lines that never intersect are called:',
        jaA: '平行',
        enA: 'Parallel',
        jaD: ['垂直', '合同', '対称'],
        enD: ['Perpendicular', 'Congruent', 'Symmetric'],
        jaE: 'ずっと交わらない2本の直線の関係は「平行」です。',
        enE: 'Two lines that never meet are parallel.',
      },
    ];
    const item = pickRandom(items);
    return buildMathQuestion({
      id: `g4_geom_${seed}`,
      grade: 'G4',
      domain: 'GEOMETRIC_FIGURES',
      language: lang,
      promptText: lang === 'EN' ? item.enP : item.jaP,
      promptSubtext: lang === 'EN' ? 'Quadrilaterals & lines' : '四角形の性質',
      promptImage: createBasicShapeSvg(item.shape, {
        showMarks: item.showMarks,
        showDiagonals: item.showDiagonals,
      }),
      correctAnswer: lang === 'EN' ? item.enA : item.jaA,
      distractors: lang === 'EN' ? item.enD : item.jaD,
      explanationJa: item.jaE,
      explanationEn: item.enE,
    });
  },
};

// ============================================================================
// Grade 5 (第5学年) Generators
// ============================================================================

export const Grade5Generators = {
  greatestCommonDivisor(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const g = pickRandom([2, 3, 4, 5, 6, 8, 9, 10, 12]);
    const coprimePairs: [number, number][] = [
      [2, 3], [3, 4], [3, 5], [4, 5], [2, 5], [3, 7], [4, 7], [5, 6],
    ];
    const [m1, m2] = pickRandom(coprimePairs);
    const a = g * m1;
    const b = g * m2;
    return buildMathQuestion({
      id: `g5_gcd_${seed}`,
      grade: 'G5',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText: lang === 'EN' ? `GCD of ${a} and ${b}?` : `${a} と ${b} の 最大公約数は？`,
      promptSubtext: lang === 'EN' ? 'Greatest Common Divisor' : '最大公約数を求めよう',
      correctAnswer: String(g),
      distractors: [String(g * 2), String(Math.max(1, g - 1)), String(g + 1), String(m1), String(m2)],
      explanationJa: `${a} と ${b} の最大公約数は ${g}`,
      explanationEn: `GCD(${a}, ${b}) = ${g}`,
    });
  },

  leastCommonMultiple(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const pairs: [number, number][] = [
      [3, 4], [4, 6], [6, 8], [6, 9], [8, 12], [4, 10], [6, 10], [8, 10],
      [9, 12], [6, 15], [10, 15], [4, 14], [6, 14], [12, 15], [12, 18], [8, 6],
      [5, 6], [4, 8], [6, 12], [10, 12], [14, 21], [9, 6], [15, 20], [16, 24],
    ];
    const [a, b] = pickRandom(pairs);
    const trueLcm = lcm(a, b);
    return buildMathQuestion({
      id: `g5_lcm_${seed}`,
      grade: 'G5',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText: lang === 'EN' ? `LCM of ${a} and ${b}?` : `${a} と ${b} の 最小公倍数は？`,
      promptSubtext: lang === 'EN' ? 'Least Common Multiple' : '最小公倍数を求めよう',
      correctAnswer: String(trueLcm),
      distractors: [
        String(a * b),
        String(Math.max(1, Math.floor(trueLcm / 2))),
        String(trueLcm * 2),
        String(trueLcm + Math.min(a, b)),
        String(Math.max(a, b)),
      ],
      explanationJa: `${a} と ${b} の最小公倍数は ${trueLcm}`,
      explanationEn: `LCM(${a}, ${b}) = ${trueLcm}`,
    });
  },

  primeNumbers(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const primes = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43];
    const composites = [4, 6, 8, 9, 12, 14, 15, 16, 18, 21, 22, 25, 27, 33, 35, 39, 49];
    const targetPrime = pickRandom(primes);
    const chosenComposites = shuffle(composites).slice(0, 4);
    return buildMathQuestion({
      id: `g5_prime_${seed}`,
      grade: 'G5',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText: lang === 'EN' ? 'Which number is prime?' : '次のうち、素数（そすう）はどれ？',
      promptSubtext: lang === 'EN' ? 'Divisible only by 1 and itself' : '1とその数以外に約数がない数',
      correctAnswer: String(targetPrime),
      distractors: chosenComposites.map(String),
      explanationJa: `${targetPrime} は 1 と ${targetPrime} でしか割り切れない素数です。`,
      explanationEn: `${targetPrime} is only divisible by 1 and ${targetPrime}.`,
    });
  },

  fractionsUnlikeDenom(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const denPairs: [number, number][] = [
      [2, 3], [2, 5], [3, 4], [3, 5], [2, 4], [2, 6], [3, 6], [4, 8], [2, 8], [4, 6],
    ];
    const [d1, d2] = pickRandom(denPairs);
    const coprimesFor = (d: number) => Array.from({ length: d - 1 }, (_, i) => i + 1).filter((n) => gcd(n, d) === 1);
    const n1 = pickRandom(coprimesFor(d1));
    const n2 = pickRandom(coprimesFor(d2));
    const commonDen = lcm(d1, d2);
    const val1 = n1 * (commonDen / d1);
    const val2 = n2 * (commonDen / d2);
    const isAdd = Math.random() < 0.6 || val1 === val2;

    if (isAdd) {
      const sumNum = val1 + val2;
      const ans = formatImproperFraction(sumNum, commonDen);
      return buildMathQuestion({
        id: `g5_frac_unlike_${seed}`,
        grade: 'G5',
        domain: 'NUMBERS_CALC',
        language: lang,
        promptText: `${n1}/${d1} + ${n2}/${d2} = ?`,
        promptSubtext: lang === 'EN' ? 'Find a common denominator & simplify' : '通分して計算（約分しよう）',
        correctAnswer: ans,
        distractors: [
          formatImproperFraction(n1 + n2, d1 + d2),
          formatImproperFraction(n1 + n2, d1 * d2),
          formatImproperFraction(sumNum + 1, commonDen),
          formatImproperFraction(Math.max(1, sumNum - 1), commonDen),
          formatImproperFraction(Math.max(1, Math.abs(val1 - val2)), commonDen),
        ],
        explanationJa: `${val1}/${commonDen} + ${val2}/${commonDen} = ${ans}`,
        explanationEn: `${val1}/${commonDen} + ${val2}/${commonDen} = ${ans}`,
      });
    }

    const [bigN, bigD, smallN, smallD, bigV, smallV] =
      val1 > val2 ? [n1, d1, n2, d2, val1, val2] : [n2, d2, n1, d1, val2, val1];
    const diffNum = bigV - smallV;
    const ans = formatImproperFraction(diffNum, commonDen);
    return buildMathQuestion({
      id: `g5_frac_unlike_${seed}`,
      grade: 'G5',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText: `${bigN}/${bigD} - ${smallN}/${smallD} = ?`,
      promptSubtext: lang === 'EN' ? 'Subtract & simplify' : '通分してひき算（約分しよう）',
      correctAnswer: ans,
      distractors: [
        formatImproperFraction(diffNum + 1, commonDen),
        formatImproperFraction(Math.max(1, diffNum - 1), commonDen),
        formatImproperFraction(bigV + smallV, commonDen),
        formatImproperFraction(Math.max(1, Math.abs(bigN - smallN)), commonDen),
      ],
      explanationJa: `${bigV}/${commonDen} - ${smallV}/${commonDen} = ${ans}`,
      explanationEn: `${bigV}/${commonDen} - ${smallV}/${commonDen} = ${ans}`,
    });
  },

  decimalsMultDiv(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const isMult = Math.random() < 0.5;
    if (isMult) {
      const a = randInt(12, 45) / 10;
      const b = randInt(12, 25) / 10;
      const ans = Math.round(a * b * 100) / 100;
      return buildMathQuestion({
        id: `g5_dec_mult_${seed}`,
        grade: 'G5',
        domain: 'NUMBERS_CALC',
        language: lang,
        promptText: `${formatDecimal(a)} × ${formatDecimal(b)} = ?`,
        promptSubtext: lang === 'EN' ? 'Decimal multiplication' : '小数の積（小数点の位置に注意）',
        correctAnswer: formatDecimal(ans),
        distractors: [
          formatDecimal(ans * 10),
          formatDecimal(ans / 10),
          formatDecimal(ans + 0.1),
          formatDecimal(Math.max(0.01, ans - 0.1)),
        ],
        explanationJa: `${formatDecimal(a)} × ${formatDecimal(b)} = ${formatDecimal(ans)}`,
        explanationEn: `${formatDecimal(a)} × ${formatDecimal(b)} = ${formatDecimal(ans)}`,
      });
    }
    const b = randInt(12, 35) / 10;
    const q = randInt(2, 6);
    const a = Math.round(b * q * 100) / 100;
    return buildMathQuestion({
      id: `g5_dec_div_${seed}`,
      grade: 'G5',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText: `${formatDecimal(a)} ÷ ${formatDecimal(b)} = ?`,
      promptSubtext: lang === 'EN' ? 'Decimal division' : '小数でわる わり算',
      correctAnswer: String(q),
      distractors: [String(q + 1), String(Math.max(1, q - 1)), String(q * 10), String(q + 2)],
      explanationJa: `${formatDecimal(a)} ÷ ${formatDecimal(b)} = ${q}`,
      explanationEn: `${formatDecimal(a)} ÷ ${formatDecimal(b)} = ${q}`,
    });
  },

  areaTrianglesAndParallelograms(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const isTriangle = Math.random() < 0.5;
    const base = randInt(2, 7) * 2;
    const height = randInt(3, 10);
    if (isTriangle) {
      const ans = (base * height) / 2;
      return buildMathQuestion({
        id: `g5_area_tri_${seed}`,
        grade: 'G5',
        domain: 'QUANTITIES_MEASUREMENT',
        language: lang,
        promptText:
          lang === 'EN'
            ? `Area of triangle (base ${base}cm, height ${height}cm)?`
            : `底辺 ${base}cm、高さ ${height}cm の三角形の面積は？`,
        promptSubtext: lang === 'EN' ? 'Triangle area' : '三角形の面積',
        promptImage: createAreaDiagramSvg({ kind: 'triangle', base, height }),
        correctAnswer: `${ans}cm²`,
        distractors: [`${base * height}cm²`, `${ans + base}cm²`, `${ans + height}cm²`, `${(base + height) * 2 + 2}cm²`],
        explanationJa: `(${base} × ${height}) ÷ 2 = ${ans}cm²`,
        explanationEn: `(${base} × ${height}) ÷ 2 = ${ans}cm²`,
      });
    }
    const ans = base * height;
    return buildMathQuestion({
      id: `g5_area_para_${seed}`,
      grade: 'G5',
      domain: 'QUANTITIES_MEASUREMENT',
      language: lang,
      promptText:
        lang === 'EN'
          ? `Area of parallelogram (base ${base}cm, height ${height}cm)?`
          : `底辺 ${base}cm、高さ ${height}cm の平行四辺形の面積は？`,
      promptSubtext: lang === 'EN' ? 'Parallelogram area' : '平行四辺形の面積',
      promptImage: createAreaDiagramSvg({ kind: 'parallelogram', base, height }),
      correctAnswer: `${ans}cm²`,
      distractors: [`${ans / 2}cm²`, `${ans - 4}cm²`, `${(base + height) * 2}cm²`, `${ans + 10}cm²`],
      explanationJa: `${base} × ${height} = ${ans}cm²`,
      explanationEn: `${base} × ${height} = ${ans}cm²`,
    });
  },

  areaTrapezoidsAndRhombi(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const isTrapezoid = Math.random() < 0.5;
    if (isTrapezoid) {
      const top = randInt(3, 8);
      const bottom = randInt(top + 2, 14);
      const height = randInt(2, 6) * 2;
      const ans = ((top + bottom) * height) / 2;
      return buildMathQuestion({
        id: `g5_area_trap_${seed}`,
        grade: 'G5',
        domain: 'QUANTITIES_MEASUREMENT',
        language: lang,
        promptText:
          lang === 'EN'
            ? `Trapezoid area (top ${top}cm, bottom ${bottom}cm, h ${height}cm)?`
            : `上底 ${top}cm、下底 ${bottom}cm、高さ ${height}cm の台形の面積は？`,
        promptSubtext: lang === 'EN' ? 'Trapezoid area' : '台形の面積',
        promptImage: createAreaDiagramSvg({ kind: 'trapezoid', top, bottom, height }),
        correctAnswer: `${ans}cm²`,
        distractors: [`${(top + bottom) * height}cm²`, `${ans + 10}cm²`, `${top * height}cm²`, `${Math.max(2, ans - 6)}cm²`],
        explanationJa: `(${top} + ${bottom}) × ${height} ÷ 2 = ${ans}cm²`,
        explanationEn: `(${top} + ${bottom}) × ${height} ÷ 2 = ${ans}cm²`,
      });
    }
    const d1Options = [4, 6, 8, 10, 12];
    const d1 = pickRandom(d1Options);
    const d2 = pickRandom(d1Options.filter((d) => d !== d1));
    const ans = (d1 * d2) / 2;
    return buildMathQuestion({
      id: `g5_area_rhom_${seed}`,
      grade: 'G5',
      domain: 'QUANTITIES_MEASUREMENT',
      language: lang,
      promptText:
        lang === 'EN'
          ? `Rhombus area (diagonals ${d1}cm & ${d2}cm)?`
          : `対角線が ${d1}cm と ${d2}cm のひし形の面積は？`,
      promptSubtext: lang === 'EN' ? 'Rhombus area' : 'ひし形の面積',
      promptImage: createAreaDiagramSvg({ kind: 'rhombus', d1, d2 }),
      correctAnswer: `${ans}cm²`,
      distractors: [`${d1 * d2}cm²`, `${ans + 8}cm²`, `${Math.max(4, ans - 6)}cm²`, `${(d1 + d2) * 2 + 2}cm²`],
      explanationJa: `(${d1} × ${d2}) ÷ 2 = ${ans}cm²`,
      explanationEn: `(${d1} × ${d2}) ÷ 2 = ${ans}cm²`,
    });
  },

  volumeBoxes(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const isCube = Math.random() < 0.35;
    if (isCube) {
      const s = randInt(2, 7);
      const ans = s * s * s;
      return buildMathQuestion({
        id: `g5_vol_${seed}`,
        grade: 'G5',
        domain: 'QUANTITIES_MEASUREMENT',
        language: lang,
        promptText: lang === 'EN' ? `Volume of a ${s}cm cube?` : `1辺が ${s}cm の立方体の体積は？`,
        promptSubtext: lang === 'EN' ? 'Volume (cm³)' : '体積の計算',
        promptImage: createVolumeBoxSvg(s, s, s),
        correctAnswer: `${ans}cm³`,
        distractors: [`${s * s * 6}cm³`, `${s * s}cm³`, `${s * 3}cm³`, `${ans + s * s}cm³`],
        explanationJa: `${s} × ${s} × ${s} = ${ans}cm³`,
        explanationEn: `${s} × ${s} × ${s} = ${ans}cm³`,
      });
    }
    const l = randInt(3, 8);
    const w = randInt(2, 6);
    const h = randInt(2, 6);
    const ans = l * w * h;
    return buildMathQuestion({
      id: `g5_vol_${seed}`,
      grade: 'G5',
      domain: 'QUANTITIES_MEASUREMENT',
      language: lang,
      promptText:
        lang === 'EN'
          ? `Box volume (${l}cm × ${w}cm × ${h}cm)?`
          : `たて ${w}cm、横 ${l}cm、高さ ${h}cm の直方体の体積は？`,
      promptSubtext: lang === 'EN' ? 'Volume (cm³)' : '直方体の体積',
      promptImage: createVolumeBoxSvg(l, w, h),
      correctAnswer: `${ans}cm³`,
      distractors: [`${l * w}cm³`, `${(l + w + h) * 4}cm³`, `${ans + l}cm³`, `${Math.max(1, ans - w)}cm³`],
      explanationJa: `${w} × ${l} × ${h} = ${ans}cm³`,
      explanationEn: `${l} × ${w} × ${h} = ${ans}cm³`,
    });
  },

  circumferencePi(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const d = pickRandom([2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30]);
    const ansNum = Math.round(d * 3.14 * 100) / 100;
    const ans = `${formatDecimal(ansNum)}cm`;
    return buildMathQuestion({
      id: `g5_circ_pi_${seed}`,
      grade: 'G5',
      domain: 'QUANTITIES_MEASUREMENT',
      language: lang,
      promptText:
        lang === 'EN'
          ? `Circumference of circle (diameter ${d}cm, π = 3.14)?`
          : `直径 ${d}cm の円の円周は？ (円周率 3.14)`,
      promptSubtext: lang === 'EN' ? 'Circumference = d × 3.14' : '円周の長さ',
      promptImage: createAreaDiagramSvg({ kind: 'circle', diameter: d }),
      correctAnswer: ans,
      distractors: [
        `${formatDecimal(d * 2 * 3.14)}cm`,
        `${formatDecimal(d * 3)}cm`,
        `${formatDecimal((d * 3.14) / 2)}cm`,
        `${formatDecimal(d * 3.14 + 3.14)}cm`,
      ],
      explanationJa: `円周 = ${d} × 3.14 = ${ans}`,
      explanationEn: `C = ${d} × 3.14 = ${ans}`,
    });
  },

  polygonAngles(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const isQuad = Math.random() < 0.4;
    if (!isQuad) {
      const a = randInt(3, 8) * 10;
      const b = randInt(3, Math.min(8, 14 - a / 10)) * 10;
      const ans = 180 - a - b;
      return buildMathQuestion({
        id: `g5_angle_poly_${seed}`,
        grade: 'G5',
        domain: 'GEOMETRIC_FIGURES',
        language: lang,
        promptText: lang === 'EN' ? 'Find the missing angle in the triangle' : '三角形の ?° の角度はいくつ？',
        promptSubtext: lang === 'EN' ? 'Triangle angles sum to 180°' : '三角形の内角の和は 180°',
        promptImage: createAngleDiagramSvg({ kind: 'triangle_missing', angleA: a, angleB: b }),
        correctAnswer: `${ans}°`,
        distractors: [`${ans + 10}°`, `${Math.max(10, ans - 10)}°`, `${360 - a - b}°`, `${a + b}°`],
        explanationJa: `180° - (${a}° + ${b}°) = ${ans}°`,
        explanationEn: `180° - (${a}° + ${b}°) = ${ans}°`,
      });
    }
    const a = randInt(7, 11) * 10;
    const b = randInt(7, 11) * 10;
    const c = randInt(6, Math.min(10, 31 - (a + b) / 10)) * 10;
    const ans = 360 - a - b - c;
    return buildMathQuestion({
      id: `g5_angle_poly_${seed}`,
      grade: 'G5',
      domain: 'GEOMETRIC_FIGURES',
      language: lang,
      promptText: lang === 'EN' ? 'Find the missing angle in the quadrilateral' : '四角形の ?° の角度はいくつ？',
      promptSubtext: lang === 'EN' ? 'Quadrilateral angles sum to 360°' : '四角形の内角の和は 360°',
      promptImage: createAngleDiagramSvg({ kind: 'quadrilateral_missing', angleA: a, angleB: b, angleC: c }),
      correctAnswer: `${ans}°`,
      distractors: [`${ans + 10}°`, `${Math.max(10, ans - 10)}°`, `${ans + 20}°`, `${Math.max(10, ans - 20)}°`],
      explanationJa: `360° - (${a}° + ${b}° + ${c}°) = ${ans}°`,
      explanationEn: `360° - (${a}° + ${b}° + ${c}°) = ${ans}°`,
    });
  },

  prismsAndCongruence(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const items = [
      {
        jaP: '三角柱の「面」は 全部で いくつ？',
        enP: 'How many faces does a triangular prism have?',
        ans: lang === 'EN' ? '5' : '5こ',
        dist: lang === 'EN' ? ['4', '6', '8'] : ['4こ', '6こ', '8こ'],
        jaE: '底面が2こ＋側面が3こ＝合計 5こ',
        enE: '2 bases + 3 side faces = 5 faces.',
      },
      {
        jaP: '四角柱の「辺」は 全部で 何本？',
        enP: 'How many edges does a rectangular prism have?',
        ans: lang === 'EN' ? '12' : '12本',
        dist: lang === 'EN' ? ['8', '10', '6'] : ['8本', '10本', '6本'],
        jaE: '4 × 3 = 12本',
        enE: 'A rectangular prism has 12 edges.',
      },
      {
        jaP: '円柱の「底面」のかたちは どれ？',
        enP: 'What shape is the base of a cylinder?',
        ans: lang === 'EN' ? 'Circle' : '円',
        dist: lang === 'EN' ? ['Triangle', 'Square', 'Rectangle'] : ['三角形', '正方形', '長方形'],
        jaE: '円柱の底面は円です。',
        enE: 'The bases of a cylinder are circles.',
      },
      {
        jaP: '五角柱の「頂点」は 全部で いくつ？',
        enP: 'How many vertices does a pentagonal prism have?',
        ans: lang === 'EN' ? '10' : '10こ',
        dist: lang === 'EN' ? ['5', '8', '15'] : ['5こ', '8こ', '15こ'],
        jaE: '上と下に 5こずつで 5 × 2 = 10こ',
        enE: '5 on top + 5 on bottom = 10 vertices.',
      },
      {
        jaP: 'ぴったり重なる 2つの図形の関係を 何という？',
        enP: 'Two figures with the exact same shape and size are:',
        ans: lang === 'EN' ? 'Congruent' : '合同',
        dist: lang === 'EN' ? ['Parallel', 'Perpendicular', 'Similar'] : ['平行', '垂直', '対称'],
        jaE: '形も大きさも同じ図形は「合同」です。',
        enE: 'Identical shape and size means congruent.',
      },
    ];
    const q = pickRandom(items);
    return buildMathQuestion({
      id: `g5_prisms_${seed}`,
      grade: 'G5',
      domain: 'GEOMETRIC_FIGURES',
      language: lang,
      promptText: lang === 'EN' ? q.enP : q.jaP,
      promptSubtext: lang === 'EN' ? 'Prisms, cylinders & congruence' : '角柱・円柱・合同',
      correctAnswer: q.ans,
      distractors: q.dist,
      explanationJa: q.jaE,
      explanationEn: q.enE,
    });
  },

  averageCalc(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const count = pickRandom([3, 4]);
    const avg = randInt(5, 25);
    const offsets = count === 3 ? [-2, 0, 2] : [-3, -1, 1, 3];
    const scale = randInt(1, 3);
    const nums = offsets.map((o) => avg + o * scale).filter((n) => n > 0);
    if (nums.length !== count) {
      return Grade5Generators.averageCalc(seed, lang);
    }
    const sum = nums.reduce((s, n) => s + n, 0);
    const listStr = nums.join(', ');
    return buildMathQuestion({
      id: `g5_avg_${seed}`,
      grade: 'G5',
      domain: 'MATHEMATICAL_RELATIONS',
      language: lang,
      promptText: lang === 'EN' ? `Average of (${listStr})?` : `（${listStr}）の平均は？`,
      promptSubtext: lang === 'EN' ? 'Sum ÷ count' : '平均の計算',
      correctAnswer: String(avg),
      distractors: [String(avg + 1), String(Math.max(1, avg - 1)), String(avg + 2), String(sum)],
      explanationJa: `合計 ${sum} ÷ ${count} = ${avg}`,
      explanationEn: `${sum} ÷ ${count} = ${avg}`,
    });
  },

  percentagesAndBuai(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const mode = pickRandom(['DISCOUNT', 'PART_OF', 'BUAI', 'DEC_TO_PCT']);
    if (mode === 'DISCOUNT') {
      const price = pickRandom([1000, 1200, 1500, 2000, 2500, 3000, 4000]);
      const pct = pickRandom([10, 20, 30, 40, 50]);
      const off = (price * pct) / 100;
      const ans = price - off;
      const unit = lang === 'EN' ? ' yen' : '円';
      return buildMathQuestion({
        id: `g5_percent_${seed}`,
        grade: 'G5',
        domain: 'MATHEMATICAL_RELATIONS',
        language: lang,
        promptText:
          lang === 'EN'
            ? `${price} yen item, ${pct}% off. Final price?`
            : `定価 ${price}円 の ${pct}%引き は いくら？`,
        promptSubtext: lang === 'EN' ? 'Discount percentages' : '割引の計算',
        correctAnswer: `${ans}${unit}`,
        distractors: [`${off}${unit}`, `${price - pct * 10}${unit}`, `${ans + 100}${unit}`, `${Math.max(100, ans - 100)}${unit}`],
        explanationJa: `${price} × (1 - ${pct / 100}) = ${ans}円`,
        explanationEn: `${price} × ${formatDecimal(1 - pct / 100)} = ${ans} yen`,
      });
    }
    if (mode === 'PART_OF') {
      const base = pickRandom([500, 800, 1000, 1200, 1500, 2000, 3000]);
      const pct = pickRandom([10, 20, 25, 30, 40, 50, 75]);
      const ans = (base * pct) / 100;
      if (!Number.isInteger(ans)) return Grade5Generators.percentagesAndBuai(seed, lang);
      const unit = lang === 'EN' ? ' yen' : '円';
      return buildMathQuestion({
        id: `g5_percent_${seed}`,
        grade: 'G5',
        domain: 'MATHEMATICAL_RELATIONS',
        language: lang,
        promptText: lang === 'EN' ? `What is ${pct}% of ${base} yen?` : `${base}円 の ${pct}% は いくら？`,
        promptSubtext: lang === 'EN' ? 'Percentages' : '割合と百分率（%）',
        correctAnswer: `${ans}${unit}`,
        distractors: [`${base - ans}${unit}`, `${Math.max(1, Math.round(ans / 10))}${unit}`, `${ans + 50}${unit}`, `${Math.max(50, ans - 50)}${unit}`],
        explanationJa: `${base} × ${pct / 100} = ${ans}円`,
        explanationEn: `${base} × ${pct / 100} = ${ans} yen`,
      });
    }
    if (mode === 'BUAI' && lang === 'JA') {
      const wari = randInt(1, 9);
      const bu = randInt(0, 9);
      const pct = wari * 10 + bu;
      const label = bu > 0 ? `${wari}割${bu}分` : `${wari}割`;
      return buildMathQuestion({
        id: `g5_percent_${seed}`,
        grade: 'G5',
        domain: 'MATHEMATICAL_RELATIONS',
        language: lang,
        promptText: `歩合「${label}」を % で表すと？`,
        promptSubtext: '割合と歩合（割・分）',
        correctAnswer: `${pct}%`,
        distractors: [`${formatDecimal(pct / 10)}%`, `${pct * 10}%`, `${Math.max(1, pct - 10)}%`, `${pct + 5}%`],
        explanationJa: `1割 = 10%、1分 = 1% なので ${label} = ${pct}%`,
      });
    }
    const pct = pickRandom([5, 12, 15, 25, 35, 45, 60, 65, 75, 80, 85, 95]);
    const dec = formatDecimal(pct / 100);
    return buildMathQuestion({
      id: `g5_percent_${seed}`,
      grade: 'G5',
      domain: 'MATHEMATICAL_RELATIONS',
      language: lang,
      promptText: lang === 'EN' ? `Write ${dec} as a percentage` : `小数 ${dec} を % で表すと？`,
      promptSubtext: lang === 'EN' ? 'Decimals to percent' : '小数と百分率（%）',
      correctAnswer: `${pct}%`,
      distractors: [`${formatDecimal(pct / 10)}%`, `${pct * 10}%`, `${Math.max(1, pct - 5)}%`, `${pct + 10}%`],
      explanationJa: `${dec} × 100 = ${pct}%`,
      explanationEn: `${dec} × 100 = ${pct}%`,
    });
  },
};

// ============================================================================
// Grade 6 (第6学年) Generators
// ============================================================================

export const Grade6Generators = {
  fractionMultiplication(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const [n1, d1] = pickReducedProperFraction([2, 3, 4, 5, 6, 7]);
    const [n2, d2] = pickReducedProperFraction([2, 3, 4, 5, 6, 7]);
    const rawNum = n1 * n2;
    const rawDen = d1 * d2;
    const ans = formatImproperFraction(rawNum, rawDen);
    // Do NOT include unsimplified rawNum/rawDen (mathematically equal to ans!)
    return buildMathQuestion({
      id: `g6_frac_mult_${seed}`,
      grade: 'G6',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText: `${n1}/${d1} × ${n2}/${d2} = ?`,
      promptSubtext: lang === 'EN' ? 'Multiply & simplify' : '分数のかけ算（約分しよう）',
      correctAnswer: ans,
      distractors: [
        formatImproperFraction(n1 + n2, d1 + d2),
        formatImproperFraction(n1 * d2, d1 * n2),
        formatImproperFraction(rawNum + 1, rawDen),
        formatImproperFraction(Math.max(1, rawNum - 1), rawDen),
        formatImproperFraction(rawNum + 2, rawDen),
      ],
      explanationJa: `(${n1}×${n2}) / (${d1}×${d2}) = ${ans}`,
      explanationEn: `(${n1}×${n2}) / (${d1}×${d2}) = ${ans}`,
    });
  },

  fractionDivision(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const [n1, d1] = pickReducedProperFraction([2, 3, 4, 5, 6, 7]);
    const [n2, d2] = pickReducedProperFraction([2, 3, 4, 5, 6, 7]);
    const ans = formatImproperFraction(n1 * d2, d1 * n2);
    // Do NOT include unsimplified (n1*d2)/(d1*n2) (mathematically equal to ans!)
    return buildMathQuestion({
      id: `g6_frac_div_${seed}`,
      grade: 'G6',
      domain: 'NUMBERS_CALC',
      language: lang,
      promptText: `${n1}/${d1} ÷ ${n2}/${d2} = ?`,
      promptSubtext: lang === 'EN' ? 'Flip & multiply, then simplify' : '分数のわり算（逆数をかけよう）',
      correctAnswer: ans,
      distractors: [
        formatImproperFraction(n1 * n2, d1 * d2),
        formatImproperFraction(d1 * n2, n1 * d2),
        formatImproperFraction(n1 * d2 + 1, d1 * n2),
        formatImproperFraction(Math.max(1, n1 * d2 - 1), d1 * n2),
      ],
      explanationJa: `${n1}/${d1} × ${d2}/${n2} = ${ans}`,
      explanationEn: `${n1}/${d1} × ${d2}/${n2} = ${ans}`,
    });
  },

  circleArea(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const r = pickRandom([3, 4, 5, 6, 7, 8, 9, 10, 20]); // r !== 2 prevents area === circumference
    const ansNum = Math.round(r * r * 3.14 * 100) / 100;
    const ans = `${formatDecimal(ansNum)}cm²`;
    return buildMathQuestion({
      id: `g6_circle_area_${seed}`,
      grade: 'G6',
      domain: 'QUANTITIES_MEASUREMENT',
      language: lang,
      promptText:
        lang === 'EN'
          ? `Area of circle (radius ${r}cm, π = 3.14)?`
          : `半径 ${r}cm の円の面積は？ (円周率 3.14)`,
      promptSubtext: lang === 'EN' ? 'Area = r × r × 3.14' : '円の面積',
      promptImage: createAreaDiagramSvg({ kind: 'circle', radius: r }),
      correctAnswer: ans,
      distractors: [
        `${formatDecimal(2 * r * 3.14)}cm²`,
        `${formatDecimal(r * r * 3)}cm²`,
        `${formatDecimal(ansNum * 2)}cm²`,
        `${formatDecimal(ansNum + 3.14)}cm²`,
      ],
      explanationJa: `${r} × ${r} × 3.14 = ${ans}`,
      explanationEn: `${r} × ${r} × 3.14 = ${ans}`,
    });
  },

  speedCalculations(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const mode = pickRandom(['FIND_SPEED', 'FIND_DIST', 'FIND_TIME', 'CONVERT_MIN']);
    if (mode === 'FIND_SPEED') {
      const speed = pickRandom([40, 50, 60, 70, 80, 90]);
      const hours = randInt(2, 5);
      const dist = speed * hours;
      return buildMathQuestion({
        id: `g6_speed_${seed}`,
        grade: 'G6',
        domain: 'QUANTITIES_MEASUREMENT',
        language: lang,
        promptText:
          lang === 'EN'
            ? `A car goes ${dist}km in ${hours}h. Speed?`
            : `${dist}km を ${hours}時間で走ると 時速は？`,
        promptSubtext: lang === 'EN' ? 'Speed = distance ÷ time' : '速さ・道のり・時間',
        correctAnswer: lang === 'EN' ? `${speed} km/h` : `時速 ${speed}km`,
        distractors:
          lang === 'EN'
            ? [`${dist * hours} km/h`, `${speed + 10} km/h`, `${Math.max(10, speed - 10)} km/h`, `${dist} km/h`]
            : [`時速 ${dist * hours}km`, `時速 ${speed + 10}km`, `時速 ${Math.max(10, speed - 10)}km`, `時速 ${dist}km`],
        explanationJa: `${dist} ÷ ${hours} = 時速 ${speed}km`,
        explanationEn: `${dist} ÷ ${hours} = ${speed} km/h`,
      });
    }
    if (mode === 'FIND_DIST') {
      const speed = pickRandom([30, 40, 50, 60, 80]);
      const hours = randInt(2, 6);
      const dist = speed * hours;
      return buildMathQuestion({
        id: `g6_speed_${seed}`,
        grade: 'G6',
        domain: 'QUANTITIES_MEASUREMENT',
        language: lang,
        promptText:
          lang === 'EN'
            ? `Going ${speed} km/h for ${hours}h. Distance?`
            : `時速 ${speed}km で ${hours}時間進む道のりは？`,
        promptSubtext: lang === 'EN' ? 'Distance = speed × time' : '速さ・道のり・時間',
        correctAnswer: `${dist}km`,
        distractors: [`${dist + speed}km`, `${Math.max(10, dist - speed)}km`, `${speed + hours}km`, `${Math.round(dist / 2)}km`],
        explanationJa: `${speed} × ${hours} = ${dist}km`,
        explanationEn: `${speed} × ${hours} = ${dist}km`,
      });
    }
    if (mode === 'FIND_TIME') {
      const speed = pickRandom([60, 70, 80, 100, 120, 200]);
      const mins = pickRandom([5, 10, 12, 15, 20, 25]);
      const dist = speed * mins;
      const unit = lang === 'EN' ? ' min' : '分';
      return buildMathQuestion({
        id: `g6_speed_${seed}`,
        grade: 'G6',
        domain: 'QUANTITIES_MEASUREMENT',
        language: lang,
        promptText:
          lang === 'EN'
            ? `Walking ${speed} m/min for ${dist}m. Time?`
            : `分速 ${speed}m で ${dist}m 歩くと 何分？`,
        promptSubtext: lang === 'EN' ? 'Time = distance ÷ speed' : '速さ・道のり・時間',
        correctAnswer: `${mins}${unit}`,
        distractors: [`${mins + 5}${unit}`, `${Math.max(1, mins - 5)}${unit}`, `${mins * 2}${unit}`, `${mins * 10}${unit}`],
        explanationJa: `${dist} ÷ ${speed} = ${mins}分`,
        explanationEn: `${dist} ÷ ${speed} = ${mins} min`,
      });
    }
    const kmh = pickRandom([12, 18, 24, 30, 36, 48, 60]);
    const mmin = Math.round((kmh * 1000) / 60);
    return buildMathQuestion({
      id: `g6_speed_${seed}`,
      grade: 'G6',
      domain: 'QUANTITIES_MEASUREMENT',
      language: lang,
      promptText:
        lang === 'EN'
          ? `Convert ${kmh} km/h to m/min`
          : `時速 ${kmh}km は 分速 何m？`,
      promptSubtext: lang === 'EN' ? 'Speed unit conversion' : '速さの単位換算',
      correctAnswer: lang === 'EN' ? `${mmin} m/min` : `分速 ${mmin}m`,
      distractors:
        lang === 'EN'
          ? [`${kmh * 10} m/min`, `${mmin * 2} m/min`, `${Math.round(mmin / 2)} m/min`, `${kmh * 100} m/min`]
          : [`分速 ${kmh * 10}m`, `分速 ${mmin * 2}m`, `分速 ${Math.round(mmin / 2)}m`, `分速 ${kmh * 100}m`],
      explanationJa: `${kmh * 1000}m ÷ 60分 = 分速 ${mmin}m`,
      explanationEn: `${kmh * 1000}m ÷ 60 min = ${mmin} m/min`,
    });
  },

  ratios(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const mode = pickRandom(['SIMPLIFY', 'MISSING', 'SPLIT']);
    if (mode === 'SIMPLIFY') {
      const k = pickRandom([2, 3, 4, 5, 6, 8]);
      const pairs: [number, number][] = [[1, 2], [1, 3], [2, 3], [3, 4], [2, 5], [3, 5], [4, 5], [3, 7]];
      const [a, b] = pickRandom(pairs);
      return buildMathQuestion({
        id: `g6_ratio_${seed}`,
        grade: 'G6',
        domain: 'MATHEMATICAL_RELATIONS',
        language: lang,
        promptText: lang === 'EN' ? `Simplify the ratio ${a * k} : ${b * k}` : `比「${a * k} : ${b * k}」を簡単な比にすると？`,
        promptSubtext: lang === 'EN' ? 'Simplify ratios' : '比を簡単にする',
        correctAnswer: `${a} : ${b}`,
        distractors: [`${b} : ${a}`, `${a * 2} : ${b * 2}`, `${a + 1} : ${b}`, `${a} : ${b + 1}`],
        explanationJa: `${k} で割って ${a} : ${b}`,
        explanationEn: `Divide both by ${k}: ${a} : ${b}`,
      });
    }
    if (mode === 'MISSING') {
      const pairs: [number, number][] = [[2, 3], [3, 4], [3, 5], [2, 5], [4, 5], [1, 4]];
      const [a, b] = pickRandom(pairs);
      const k = randInt(2, 6);
      const ans = b * k;
      return buildMathQuestion({
        id: `g6_ratio_${seed}`,
        grade: 'G6',
        domain: 'MATHEMATICAL_RELATIONS',
        language: lang,
        promptText: lang === 'EN' ? `${a} : ${b} = ${a * k} : □` : `「${a} : ${b} = ${a * k} : □」の □ は？`,
        promptSubtext: lang === 'EN' ? 'Equal ratios' : '比の性質',
        correctAnswer: String(ans),
        distractors: [String(a * k + b), String(ans + b), String(Math.max(1, ans - b)), String(b + k)],
        explanationJa: `${k}倍して ${b} × ${k} = ${ans}`,
        explanationEn: `Multiply by ${k}: ${b} × ${k} = ${ans}`,
      });
    }
    const pairs: [number, number][] = [[1, 2], [1, 3], [2, 3], [1, 4], [3, 5]];
    const [a, b] = pickRandom(pairs);
    const unitAmt = pickRandom([100, 200, 300, 400, 500]);
    const total = (a + b) * unitAmt;
    const ans = a * unitAmt;
    const unit = lang === 'EN' ? ' yen' : '円';
    return buildMathQuestion({
      id: `g6_ratio_${seed}`,
      grade: 'G6',
      domain: 'MATHEMATICAL_RELATIONS',
      language: lang,
      promptText:
        lang === 'EN'
          ? `Split ${total} yen in ${a}:${b}. Smaller share?`
          : `${total}円を ${a} : ${b} に分けると 少ない方は？`,
      promptSubtext: lang === 'EN' ? 'Proportional distribution' : '比の配分',
      correctAnswer: `${ans}${unit}`,
      distractors: [`${b * unitAmt}${unit}`, `${Math.round(total / 2)}${unit}`, `${Math.max(100, ans - unitAmt)}${unit}`, `${ans + unitAmt}${unit}`],
      explanationJa: `${total} × ${a}/${a + b} = ${ans}円`,
      explanationEn: `${total} × ${a}/${a + b} = ${ans} yen`,
    });
  },

  proportionAndInverse(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const isInverse = Math.random() < 0.45;
    if (!isInverse) {
      const k = randInt(2, 9);
      const x = randInt(3, 12);
      const ans = k * x;
      return buildMathQuestion({
        id: `g6_prop_${seed}`,
        grade: 'G6',
        domain: 'MATHEMATICAL_RELATIONS',
        language: lang,
        promptText:
          lang === 'EN'
            ? `y is proportional to x (y = ${k}x). If x = ${x}, y = ?`
            : `y は x に比例し y = ${k} × x です。x = ${x} のとき y は？`,
        promptSubtext: lang === 'EN' ? 'Direct proportion' : '比例の関係',
        correctAnswer: String(ans),
        distractors: [String(ans + k), String(Math.max(1, ans - k)), String(k + x), String(ans + x)],
        explanationJa: `y = ${k} × ${x} = ${ans}`,
        explanationEn: `y = ${k} × ${x} = ${ans}`,
      });
    }
    const total = pickRandom([12, 18, 24, 30, 36, 48, 60]);
    const divisors = [2, 3, 4, 6].filter((d) => total % d === 0);
    const x = pickRandom(divisors);
    const ans = total / x;
    return buildMathQuestion({
      id: `g6_prop_${seed}`,
      grade: 'G6',
      domain: 'MATHEMATICAL_RELATIONS',
      language: lang,
      promptText:
        lang === 'EN'
          ? `y is inversely proportional to x (x × y = ${total}). If x = ${x}, y = ?`
          : `反比例 x × y = ${total} で、x = ${x} のとき y は？`,
      promptSubtext: lang === 'EN' ? 'Inverse proportion' : '反比例の関係',
      correctAnswer: String(ans),
      distractors: [String(total * x), String(ans + 2), String(Math.max(1, ans - 2)), String(total - x)],
      explanationJa: `y = ${total} ÷ ${x} = ${ans}`,
      explanationEn: `y = ${total} ÷ ${x} = ${ans}`,
    });
  },

  letterExpressions(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const mode = pickRandom(['ADD', 'MULT']);
    if (mode === 'ADD') {
      const a = randInt(5, 25);
      const x = randInt(4, 30);
      const sum = a + x;
      return buildMathQuestion({
        id: `g6_letter_${seed}`,
        grade: 'G6',
        domain: 'MATHEMATICAL_RELATIONS',
        language: lang,
        promptText: lang === 'EN' ? `x + ${a} = ${sum}. What is x?` : `x + ${a} = ${sum} のとき、x は？`,
        promptSubtext: lang === 'EN' ? 'Expressions with letters (x)' : '文字を使った式（x）',
        correctAnswer: String(x),
        distractors: [String(sum + a), String(x + 1), String(Math.max(1, x - 1)), String(x + 10)],
        explanationJa: `x = ${sum} - ${a} = ${x}`,
        explanationEn: `x = ${sum} - ${a} = ${x}`,
      });
    }
    const a = randInt(3, 12);
    const x = randInt(2, 12);
    const prod = a * x;
    return buildMathQuestion({
      id: `g6_letter_${seed}`,
      grade: 'G6',
      domain: 'MATHEMATICAL_RELATIONS',
      language: lang,
      promptText: lang === 'EN' ? `${a} × x = ${prod}. What is x?` : `${a} × x = ${prod} のとき、x は？`,
      promptSubtext: lang === 'EN' ? 'Solve for x' : '文字を使った式（x）',
      correctAnswer: String(x),
      distractors: [String(x + 1), String(Math.max(1, x - 1)), String(x + 2), String(prod - a)],
      explanationJa: `x = ${prod} ÷ ${a} = ${x}`,
      explanationEn: `x = ${prod} ÷ ${a} = ${x}`,
    });
  },

  dataStatsG6(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const isMedian = Math.random() < 0.55;
    if (isMedian) {
      const a = randInt(1, 5);
      const b = a + randInt(1, 4);
      const c = b + randInt(1, 5);
      const d = c + randInt(1, 4);
      const e = d + randInt(1, 5);
      const shuffled = shuffle([a, b, c, d, e]);
      return buildMathQuestion({
        id: `g6_data_${seed}`,
        grade: 'G6',
        domain: 'MATHEMATICAL_RELATIONS',
        language: lang,
        promptText:
          lang === 'EN'
            ? `Find the median of (${shuffled.join(', ')})`
            : `（${shuffled.join(', ')}）の中央値は？`,
        promptSubtext: lang === 'EN' ? 'Order small→big, pick middle' : 'データの調べ方（中央値）',
        correctAnswer: String(c),
        distractors: [String(b), String(d), String(shuffled[2] !== c ? shuffled[2] : a), String(e)],
        explanationJa: `小さい順に並べると ${a}, ${b}, [${c}], ${d}, ${e}。中央値は ${c}`,
        explanationEn: `Sorted: ${a}, ${b}, [${c}], ${d}, ${e}. Median is ${c}.`,
      });
    }
    const modeVal = randInt(3, 12);
    const others = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter((n) => n !== modeVal)).slice(0, 3);
    const list = shuffle([modeVal, modeVal, modeVal, others[0], others[1], others[2]]);
    return buildMathQuestion({
      id: `g6_data_${seed}`,
      grade: 'G6',
      domain: 'MATHEMATICAL_RELATIONS',
      language: lang,
      promptText:
        lang === 'EN'
          ? `Find the mode of (${list.join(', ')})`
          : `（${list.join(', ')}）の最頻値は？`,
      promptSubtext: lang === 'EN' ? 'Most frequent value' : 'データの調べ方（最頻値）',
      correctAnswer: String(modeVal),
      distractors: others.map(String),
      explanationJa: `${modeVal} が 3回と最も多く出ているので最頻値は ${modeVal}`,
      explanationEn: `${modeVal} appears most often (3 times).`,
    });
  },

  symmetryG6(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const items: {
      shape: SymmetryShapeKind;
      jaP: string;
      enP: string;
      jaA: string;
      enA: string;
      jaD: string[];
      enD: string[];
      jaE: string;
      enE: string;
    }[] = [
      {
        shape: 'square',
        jaP: '正方形の 対称の軸は 何本ある？',
        enP: 'How many lines of symmetry does a square have?',
        jaA: '4本',
        enA: '4',
        jaD: ['2本', '1本', '8本', '0本'],
        enD: ['2', '1', '8', '0'],
        jaE: '縦・横・対角線2本の 合計 4本',
        enE: 'Vertical, horizontal, and 2 diagonals = 4 lines.',
      },
      {
        shape: 'equilateral_triangle',
        jaP: '正三角形の 対称の軸は 何本ある？',
        enP: 'How many lines of symmetry in an equilateral triangle?',
        jaA: '3本',
        enA: '3',
        jaD: ['1本', '2本', '6本', '0本'],
        enD: ['1', '2', '6', '0'],
        jaE: '各頂点から対辺の中点への 3本',
        enE: 'One from each vertex to the opposite midpoint = 3.',
      },
      {
        shape: 'rectangle',
        jaP: '長方形の 対称の軸は 何本ある？',
        enP: 'How many lines of symmetry does a rectangle have?',
        jaA: '2本',
        enA: '2',
        jaD: ['4本', '1本', '0本', '6本'],
        enD: ['4', '1', '0', '6'],
        jaE: '縦と横の 2本（対角線は線対称ではない）',
        enE: 'Vertical and horizontal = 2 lines.',
      },
      {
        shape: 'parallelogram',
        jaP: '一般の平行四辺形は どの対称な図形？',
        enP: 'A general parallelogram has what symmetry?',
        jaA: '点対称のみ',
        enA: 'Point symmetry only',
        jaD: ['線対称のみ', '両方ある', 'どちらもない'],
        enD: ['Line symmetry only', 'Both', 'Neither'],
        jaE: '180°回転するとぴったり重なる「点対称」です。',
        enE: 'It matches after a 180° turn (point symmetry only).',
      },
      {
        shape: 'regular_pentagon',
        jaP: '正五角形の 対称の軸は 何本ある？',
        enP: 'How many lines of symmetry in a regular pentagon?',
        jaA: '5本',
        enA: '5',
        jaD: ['2本', '3本', '10本', '0本'],
        enD: ['2', '3', '10', '0'],
        jaE: '5つの頂点から向かいの辺への 5本',
        enE: 'A regular pentagon has 5 lines of symmetry.',
      },
      {
        shape: 'circle',
        jaP: '円の 対称の軸は 何本ある？',
        enP: 'How many lines of symmetry does a circle have?',
        jaA: '無数にある',
        enA: 'Infinitely many',
        jaD: ['1本', '2本', '360本'],
        enD: ['1', '2', '360'],
        jaE: '円の中心を通る直線はすべて対称の軸になります。',
        enE: 'Every line through the center is a line of symmetry.',
      },
    ];
    const item = pickRandom(items);
    return buildMathQuestion({
      id: `g6_symm_${seed}`,
      grade: 'G6',
      domain: 'GEOMETRIC_FIGURES',
      language: lang,
      promptText: lang === 'EN' ? item.enP : item.jaP,
      promptSubtext: lang === 'EN' ? 'Line & point symmetry' : '線対称と点対称',
      promptImage: createSymmetryDiagramSvg(item.shape),
      correctAnswer: lang === 'EN' ? item.enA : item.jaA,
      distractors: lang === 'EN' ? item.enD : item.jaD,
      explanationJa: item.jaE,
      explanationEn: item.enE,
    });
  },

  possibleOutcomes(seed = 0, lang: MathLanguageMode = 'JA'): QuizQuestion {
    const mode = pickRandom(['PERMUTE', 'LEAGUE', 'COMBO', 'DICE_COINS']);
    if (mode === 'PERMUTE') {
      const n = pickRandom([3, 4]);
      const ans = n === 3 ? 6 : 24;
      const unit = lang === 'EN' ? ' ways' : '通り';
      return buildMathQuestion({
        id: `g6_outcomes_${seed}`,
        grade: 'G6',
        domain: 'MATHEMATICAL_RELATIONS',
        language: lang,
        promptText:
          lang === 'EN'
            ? `Ways to line up ${n} different cards?`
            : `${n}枚のカードを一列に並べる並べ方は？`,
        promptSubtext: lang === 'EN' ? 'Permutations' : '場合の数（並べ方）',
        correctAnswer: `${ans}${unit}`,
        distractors: [`${n * n}${unit}`, `${n * 2}${unit}`, `${ans + n}${unit}`, `${ans * 2}${unit}`],
        explanationJa: n === 3 ? '3 × 2 × 1 = 6通り' : '4 × 3 × 2 × 1 = 24通り',
        explanationEn: n === 3 ? '3 × 2 × 1 = 6 ways' : '4 × 3 × 2 × 1 = 24 ways',
      });
    }
    if (mode === 'LEAGUE') {
      const teams = randInt(4, 7);
      const ans = (teams * (teams - 1)) / 2;
      const unit = lang === 'EN' ? ' games' : '試合';
      return buildMathQuestion({
        id: `g6_outcomes_${seed}`,
        grade: 'G6',
        domain: 'MATHEMATICAL_RELATIONS',
        language: lang,
        promptText:
          lang === 'EN'
            ? `${teams} teams play round-robin. Total games?`
            : `${teams}チームが総当たり戦をすると何試合？`,
        promptSubtext: lang === 'EN' ? 'Combinations' : '場合の数（組み合わせ）',
        correctAnswer: `${ans}${unit}`,
        distractors: [`${teams * (teams - 1)}${unit}`, `${teams * 2}${unit}`, `${ans + teams}${unit}`, `${Math.max(1, ans - 2)}${unit}`],
        explanationJa: `(${teams} × ${teams - 1}) ÷ 2 = ${ans}試合`,
        explanationEn: `(${teams} × ${teams - 1}) ÷ 2 = ${ans} games`,
      });
    }
    if (mode === 'COMBO') {
      const a = randInt(2, 5);
      const b = randInt(2, 5);
      const ans = a * b;
      const unit = lang === 'EN' ? ' ways' : '通り';
      return buildMathQuestion({
        id: `g6_outcomes_${seed}`,
        grade: 'G6',
        domain: 'MATHEMATICAL_RELATIONS',
        language: lang,
        promptText:
          lang === 'EN'
            ? `${a} shirts and ${b} pants. How many outfits?`
            : `シャツ${a}枚とズボン${b}本の組み合わせは？`,
        promptSubtext: lang === 'EN' ? 'Counting principle' : '場合の数（組み合わせ）',
        correctAnswer: `${ans}${unit}`,
        distractors: [`${a + b}${unit}`, `${ans + a}${unit}`, `${ans + b}${unit}`, `${Math.max(1, ans - 2)}${unit}`],
        explanationJa: `${a} × ${b} = ${ans}通り`,
        explanationEn: `${a} × ${b} = ${ans} ways`,
      });
    }
    const isCoins = Math.random() < 0.5;
    const unit = lang === 'EN' ? ' ways' : '通り';
    if (isCoins) {
      const n = pickRandom([2, 3, 4]);
      const ans = Math.pow(2, n);
      return buildMathQuestion({
        id: `g6_outcomes_${seed}`,
        grade: 'G6',
        domain: 'MATHEMATICAL_RELATIONS',
        language: lang,
        promptText:
          lang === 'EN'
            ? `Flipping ${n} coins. How many outcomes?`
            : `${n}枚のコインを同時に投げると出方は？`,
        promptSubtext: lang === 'EN' ? 'Possible outcomes' : '場合の数',
        correctAnswer: `${ans}${unit}`,
        distractors: [`${n * 2}${unit}`, `${ans * 2}${unit}`, `${ans + 2}${unit}`, `${Math.max(2, ans - 2)}${unit}`],
        explanationJa: `2の${n}乗 = ${ans}通り`,
        explanationEn: `2^${n} = ${ans} outcomes`,
      });
    }
    return buildMathQuestion({
      id: `g6_outcomes_${seed}`,
      grade: 'G6',
      domain: 'MATHEMATICAL_RELATIONS',
      language: lang,
      promptText:
        lang === 'EN'
          ? 'Rolling 2 dice. How many outcomes?'
          : '2つのサイコロを同時に振ると目の出方は？',
      promptSubtext: lang === 'EN' ? 'Possible outcomes' : '場合の数',
      correctAnswer: `36${unit}`,
      distractors: [`12${unit}`, `24${unit}`, `18${unit}`, `48${unit}`],
      explanationJa: '6 × 6 = 36通り',
      explanationEn: '6 × 6 = 36 outcomes',
    });
  },
};

// ============================================================================
// Master Generator Registry & Dispatcher
// ============================================================================

export type TopicGeneratorFn = (seed: number, lang?: MathLanguageMode) => QuizQuestion;

export interface RegisteredTopic {
  id: string;
  grade: MathGrade;
  domain: MathDomain;
  titleJa: string;
  titleEn: string;
  generator: TopicGeneratorFn;
}

export const TOPIC_REGISTRY: RegisteredTopic[] = [
  // Grade 1 (All 4 MEXT domains covered)
  { id: 'g1_add_nocarry', grade: 'G1', domain: 'NUMBERS_CALC', titleJa: 'くり上がりのないたし算', titleEn: '1-Digit Addition (No carry)', generator: Grade1Generators.addNoCarry },
  { id: 'g1_add_carry', grade: 'G1', domain: 'NUMBERS_CALC', titleJa: 'くり上がりのあるたし算', titleEn: '1-Digit Addition (With carry)', generator: Grade1Generators.addWithCarry },
  { id: 'g1_sub_noborrow', grade: 'G1', domain: 'NUMBERS_CALC', titleJa: 'くり下がりのないひき算', titleEn: '1-Digit Subtraction (No borrow)', generator: Grade1Generators.subNoBorrow },
  { id: 'g1_sub_borrow', grade: 'G1', domain: 'NUMBERS_CALC', titleJa: 'くり下がりのあるひき算', titleEn: 'Subtraction with Borrowing', generator: Grade1Generators.subWithBorrow },
  { id: 'g1_bonds10', grade: 'G1', domain: 'NUMBERS_CALC', titleJa: '10の合成と分解', titleEn: 'Number Bonds of 10', generator: Grade1Generators.numberBonds10 },
  { id: 'g1_tens', grade: 'G1', domain: 'NUMBERS_CALC', titleJa: '何十のたし算', titleEn: 'Tens Addition (30 + 40)', generator: Grade1Generators.tensAddition },
  { id: 'g1_place100', grade: 'G1', domain: 'NUMBERS_CALC', titleJa: '100までのかず', titleEn: 'Numbers up to 100', generator: Grade1Generators.placeValue100 },
  { id: 'g1_three_nums', grade: 'G1', domain: 'MATHEMATICAL_RELATIONS', titleJa: '3つのかずのけいさん', titleEn: '3-Number Expressions', generator: Grade1Generators.threeNumbers },
  { id: 'g1_compare', grade: 'G1', domain: 'MATHEMATICAL_RELATIONS', titleJa: 'いくつ おおい？', titleEn: 'How Many More?', generator: Grade1Generators.compareHowManyMore },
  { id: 'g1_clock', grade: 'G1', domain: 'QUANTITIES_MEASUREMENT', titleJa: '時計の読み方（時・半）', titleEn: 'Clock Reading (Hour & Half)', generator: Grade1Generators.clockReading },
  { id: 'g1_shapes', grade: 'G1', domain: 'GEOMETRIC_FIGURES', titleJa: 'かたち（三角・四角・丸）', titleEn: 'Basic Shapes', generator: Grade1Generators.shapesG1 },

  // Grade 2 (All 4 MEXT domains covered)
  { id: 'g2_add2d', grade: 'G2', domain: 'NUMBERS_CALC', titleJa: '2けたのたし算の筆算', titleEn: '2-Digit Addition (Carry)', generator: Grade2Generators.add2DigitCarry },
  { id: 'g2_sub2d', grade: 'G2', domain: 'NUMBERS_CALC', titleJa: '2けたのひき算の筆算', titleEn: '2-Digit Subtraction (Borrow)', generator: Grade2Generators.sub2DigitBorrow },
  { id: 'g2_place1000', grade: 'G2', domain: 'NUMBERS_CALC', titleJa: '1000までの数', titleEn: 'Numbers up to 1,000', generator: Grade2Generators.placeValue1000 },
  { id: 'g2_kuku', grade: 'G2', domain: 'NUMBERS_CALC', titleJa: 'かけ算九九 (9×9)', titleEn: 'Multiplication Tables (Ku-Ku)', generator: Grade2Generators.kukuTable },
  { id: 'g2_kuku_rev', grade: 'G2', domain: 'NUMBERS_CALC', titleJa: '虫食い九九 (□ × 7 = 42)', titleEn: 'Missing Factor Ku-Ku', generator: Grade2Generators.kukuMissingFactor },
  { id: 'g2_kuku_rules', grade: 'G2', domain: 'MATHEMATICAL_RELATIONS', titleJa: 'かけ算のきまり', titleEn: 'Multiplication Rules', generator: Grade2Generators.kukuRules },
  { id: 'g2_clock5', grade: 'G2', domain: 'QUANTITIES_MEASUREMENT', titleJa: '時計の読み方（5分きざみ）', titleEn: 'Clock Reading (5-Min)', generator: Grade2Generators.clock5Min },
  { id: 'g2_unit_len', grade: 'G2', domain: 'QUANTITIES_MEASUREMENT', titleJa: '長さの単位 (m, cm, mm)', titleEn: 'Length Units (m, cm, mm)', generator: Grade2Generators.unitsLength },
  { id: 'g2_unit_vol', grade: 'G2', domain: 'QUANTITIES_MEASUREMENT', titleJa: '水のかさ (L, dL, mL)', titleEn: 'Volume Units (L, dL, mL)', generator: Grade2Generators.unitsVolume },
  { id: 'g2_time', grade: 'G2', domain: 'QUANTITIES_MEASUREMENT', titleJa: '時間と日・分・秒', titleEn: 'Time Units (Days/H/Min/Sec)', generator: Grade2Generators.unitsTime },
  { id: 'g2_geom', grade: 'G2', domain: 'GEOMETRIC_FIGURES', titleJa: '正方形・長方形・直角三角形', titleEn: '2D Geometry & Right Triangles', generator: Grade2Generators.geometryG2 },

  // Grade 3 (All 4 MEXT domains covered)
  { id: 'g3_div_exact', grade: 'G3', domain: 'NUMBERS_CALC', titleJa: 'わり算の基本 (割り切れる)', titleEn: 'Exact Division', generator: Grade3Generators.divisionExact },
  { id: 'g3_div_rem', grade: 'G3', domain: 'NUMBERS_CALC', titleJa: 'あまりのあるわり算', titleEn: 'Division with Remainders', generator: Grade3Generators.divisionWithRemainder },
  { id: 'g3_mult2d', grade: 'G3', domain: 'NUMBERS_CALC', titleJa: '2けた×1けたのかけ算', titleEn: '2-Digit × 1-Digit Multiplication', generator: Grade3Generators.mult2DigitBy1Digit },
  { id: 'g3_mult_tens', grade: 'G3', domain: 'NUMBERS_CALC', titleJa: '何十をかけるかけ算', titleEn: 'Multiplying by Tens', generator: Grade3Generators.multByTens },
  { id: 'g3_dec_add', grade: 'G3', domain: 'NUMBERS_CALC', titleJa: '小数第1位のたし算・ひき算', titleEn: 'Decimals in Tenths (+/-)', generator: Grade3Generators.decimalTenths },
  { id: 'g3_frac_add', grade: 'G3', domain: 'NUMBERS_CALC', titleJa: '分母が同じ分数のたし算・ひき算', titleEn: 'Like-Denominator Fractions (+/-)', generator: Grade3Generators.fractionCommonDenom },
  { id: 'g3_box_eq', grade: 'G3', domain: 'MATHEMATICAL_RELATIONS', titleJa: '□を使った式', titleEn: 'Missing Number Equations (□)', generator: Grade3Generators.boxEquation },
  { id: 'g3_unit_w', grade: 'G3', domain: 'QUANTITIES_MEASUREMENT', titleJa: '重さ(g, kg, t)と長さ(km, m)', titleEn: 'Weight & Distance Units', generator: Grade3Generators.unitsWeightAndDistance },
  { id: 'g3_elapsed', grade: 'G3', domain: 'QUANTITIES_MEASUREMENT', titleJa: '経過時間の計算', titleEn: 'Elapsed Time Calculations', generator: Grade3Generators.elapsedTime },
  { id: 'g3_circle', grade: 'G3', domain: 'GEOMETRIC_FIGURES', titleJa: '円・二等辺三角形・正三角形', titleEn: 'Circles & Triangle Types', generator: Grade3Generators.circlesAndTriangles },

  // Grade 4 (All 4 MEXT domains covered)
  { id: 'g4_div2d', grade: 'G4', domain: 'NUMBERS_CALC', titleJa: '2けたでわるわり算', titleEn: 'Division by 2-Digit Numbers', generator: Grade4Generators.division2DigitDivisor },
  { id: 'g4_order_ops', grade: 'G4', domain: 'MATHEMATICAL_RELATIONS', titleJa: '四則混合の計算の順序', titleEn: 'Order of Operations', generator: Grade4Generators.orderOfOperations },
  { id: 'g4_round', grade: 'G4', domain: 'NUMBERS_CALC', titleJa: '四捨五入・がい数', titleEn: 'Rounding (Shishagonyu)', generator: Grade4Generators.roundingShishagonyu },
  { id: 'g4_dec_hundredths', grade: 'G4', domain: 'NUMBERS_CALC', titleJa: '小数第2位のたし算・ひき算', titleEn: 'Decimals to Hundredths (+/-)', generator: Grade4Generators.decimalsHundredths },
  { id: 'g4_frac_mixed', grade: 'G4', domain: 'NUMBERS_CALC', titleJa: '仮分数と帯分数の変換', titleEn: 'Improper & Mixed Fractions', generator: Grade4Generators.improperToMixed },
  { id: 'g4_area_rect', grade: 'G4', domain: 'QUANTITIES_MEASUREMENT', titleJa: '長方形と正方形の面積', titleEn: 'Rectangle & Square Area', generator: Grade4Generators.areaRectangle },
  { id: 'g4_area_unit', grade: 'G4', domain: 'QUANTITIES_MEASUREMENT', titleJa: '面積の単位 (a, ha, km²)', titleEn: 'Area Units (a, ha, km²)', generator: Grade4Generators.areaUnits },
  { id: 'g4_angles', grade: 'G4', domain: 'GEOMETRIC_FIGURES', titleJa: '角度の計算 (180°)', titleEn: 'Straight-Line Angles (180°)', generator: Grade4Generators.anglesG4 },
  { id: 'g4_solids', grade: 'G4', domain: 'GEOMETRIC_FIGURES', titleJa: '直方体と立方体（面・辺・頂点）', titleEn: '3D Boxes (Faces/Edges/Vertices)', generator: Grade4Generators.solidsG4 },
  { id: 'g4_geom', grade: 'G4', domain: 'GEOMETRIC_FIGURES', titleJa: '平行四辺形・台形・ひし形', titleEn: 'Quadrilateral Properties', generator: Grade4Generators.geometryG4 },

  // Grade 5 (All 4 MEXT domains covered)
  { id: 'g5_gcd', grade: 'G5', domain: 'NUMBERS_CALC', titleJa: '最大公約数 (GCD)', titleEn: 'Greatest Common Divisor', generator: Grade5Generators.greatestCommonDivisor },
  { id: 'g5_lcm', grade: 'G5', domain: 'NUMBERS_CALC', titleJa: '最小公倍数 (LCM)', titleEn: 'Least Common Multiple', generator: Grade5Generators.leastCommonMultiple },
  { id: 'g5_prime', grade: 'G5', domain: 'NUMBERS_CALC', titleJa: '素数の見分け方', titleEn: 'Prime Number Identification', generator: Grade5Generators.primeNumbers },
  { id: 'g5_frac_unlike', grade: 'G5', domain: 'NUMBERS_CALC', titleJa: '異分母の分数 (+/-・通分)', titleEn: 'Unlike-Denominator Fractions (+/-)', generator: Grade5Generators.fractionsUnlikeDenom },
  { id: 'g5_dec_mult', grade: 'G5', domain: 'NUMBERS_CALC', titleJa: '小数の乗法・除法', titleEn: 'Decimal Multiplication & Division', generator: Grade5Generators.decimalsMultDiv },
  { id: 'g5_area_tri', grade: 'G5', domain: 'QUANTITIES_MEASUREMENT', titleJa: '三角形・平行四辺形の面積', titleEn: 'Triangle & Parallelogram Area', generator: Grade5Generators.areaTrianglesAndParallelograms },
  { id: 'g5_area_trap', grade: 'G5', domain: 'QUANTITIES_MEASUREMENT', titleJa: '台形・ひし形の面積', titleEn: 'Trapezoid & Rhombus Area', generator: Grade5Generators.areaTrapezoidsAndRhombi },
  { id: 'g5_vol', grade: 'G5', domain: 'QUANTITIES_MEASUREMENT', titleJa: '直方体・立方体の体積', titleEn: 'Volume of Rectangular Prisms', generator: Grade5Generators.volumeBoxes },
  { id: 'g5_circ_pi', grade: 'G5', domain: 'QUANTITIES_MEASUREMENT', titleJa: '円周と円周率 (3.14)', titleEn: 'Circumference & Pi (3.14)', generator: Grade5Generators.circumferencePi },
  { id: 'g5_angle_poly', grade: 'G5', domain: 'GEOMETRIC_FIGURES', titleJa: '三角形・四角形の内角の和', titleEn: 'Polygon Angles (180° / 360°)', generator: Grade5Generators.polygonAngles },
  { id: 'g5_prisms', grade: 'G5', domain: 'GEOMETRIC_FIGURES', titleJa: '角柱・円柱と合同', titleEn: 'Prisms, Cylinders & Congruence', generator: Grade5Generators.prismsAndCongruence },
  { id: 'g5_avg', grade: 'G5', domain: 'MATHEMATICAL_RELATIONS', titleJa: '平均の計算', titleEn: 'Average (Mean)', generator: Grade5Generators.averageCalc },
  { id: 'g5_percent', grade: 'G5', domain: 'MATHEMATICAL_RELATIONS', titleJa: '割合(%)と歩合（割・分）', titleEn: 'Percentages & Discounts', generator: Grade5Generators.percentagesAndBuai },

  // Grade 6 (All 4 MEXT domains covered)
  { id: 'g6_frac_mult', grade: 'G6', domain: 'NUMBERS_CALC', titleJa: '分数のかけ算', titleEn: 'Fraction Multiplication', generator: Grade6Generators.fractionMultiplication },
  { id: 'g6_frac_div', grade: 'G6', domain: 'NUMBERS_CALC', titleJa: '分数のわり算と逆数', titleEn: 'Fraction Division & Reciprocals', generator: Grade6Generators.fractionDivision },
  { id: 'g6_circle_area', grade: 'G6', domain: 'QUANTITIES_MEASUREMENT', titleJa: '円の面積 (r × r × 3.14)', titleEn: 'Circle Area (r × r × 3.14)', generator: Grade6Generators.circleArea },
  { id: 'g6_speed', grade: 'G6', domain: 'QUANTITIES_MEASUREMENT', titleJa: '速さ・時間・道のりと単位換算', titleEn: 'Speed, Distance & Time', generator: Grade6Generators.speedCalculations },
  { id: 'g6_ratio', grade: 'G6', domain: 'MATHEMATICAL_RELATIONS', titleJa: '比と比の値・比例配分', titleEn: 'Ratios & Distribution', generator: Grade6Generators.ratios },
  { id: 'g6_prop', grade: 'G6', domain: 'MATHEMATICAL_RELATIONS', titleJa: '比例と反比例', titleEn: 'Proportion & Inverse Proportion', generator: Grade6Generators.proportionAndInverse },
  { id: 'g6_letter', grade: 'G6', domain: 'MATHEMATICAL_RELATIONS', titleJa: '文字を使った式 (x)', titleEn: 'Equations with x', generator: Grade6Generators.letterExpressions },
  { id: 'g6_data', grade: 'G6', domain: 'MATHEMATICAL_RELATIONS', titleJa: 'データの調べ方（中央値・最頻値）', titleEn: 'Median & Mode', generator: Grade6Generators.dataStatsG6 },
  { id: 'g6_symm', grade: 'G6', domain: 'GEOMETRIC_FIGURES', titleJa: '線対称と点対称', titleEn: 'Line & Point Symmetry', generator: Grade6Generators.symmetryG6 },
  { id: 'g6_outcomes', grade: 'G6', domain: 'MATHEMATICAL_RELATIONS', titleJa: '場合の数（並べ方・組み合わせ）', titleEn: 'Permutations & Combinations', generator: Grade6Generators.possibleOutcomes },
];

export function getTopicsForGrade(grade: MathGrade, domain?: MathDomain): RegisteredTopic[] {
  return TOPIC_REGISTRY.filter((t) => t.grade === grade && (!domain || domain === 'ALL' || t.domain === domain));
}

/**
 * Main procedural entry point for Keisan Arena.
 * Generates an arbitrary number of grade-appropriate, de-duplicated, MEXT-calibrated questions.
 */
export function generateMathQuestions(options: MathGeneratorOptions): QuizQuestion[] {
  const {
    grade,
    domain = 'ALL',
    topicId,
    questionCount,
    timeLimitMs = 15000,
    language = 'JA',
  } = options;

  let eligibleTopics = TOPIC_REGISTRY.filter((t) => t.grade === grade);

  if (topicId) {
    const specific = eligibleTopics.filter((t) => t.id === topicId);
    if (specific.length > 0) eligibleTopics = specific;
  } else if (domain !== 'ALL') {
    const domainSpecific = eligibleTopics.filter((t) => t.domain === domain);
    if (domainSpecific.length > 0) eligibleTopics = domainSpecific;
  }

  if (eligibleTopics.length === 0) {
    eligibleTopics = TOPIC_REGISTRY.filter((t) => t.grade === grade);
  }

  const count = questionCount === -1 ? 40 : (questionCount ?? 20);
  const questions: QuizQuestion[] = [];
  const usedPrompts = new Set<string>();
  let lastPrompt = '';

  for (let i = 0; i < count; i++) {
    const topic = eligibleTopics[i % eligibleTopics.length];
    let q: QuizQuestion | null = null;
    for (let attempt = 0; attempt < 12; attempt++) {
      const candidate = topic.generator(i + 1 + attempt * 1000, language);
      const isUnique = !usedPrompts.has(candidate.promptText);
      const notImmediateRepeat = candidate.promptText !== lastPrompt;
      if (isUnique || (attempt >= 8 && notImmediateRepeat) || attempt === 11) {
        q = candidate;
        break;
      }
    }
    if (!q) q = topic.generator(i + 1, language);
    usedPrompts.add(q.promptText);
    lastPrompt = q.promptText;
    q.targetWordId = `${topic.id}_${i}`;
    q.questionIndex = i;
    q.totalQuestions = count;
    q.timeLimitMs = timeLimitMs;
    q.isMath = true;
    q.mathGrade = grade;
    q.mathDomain = topic.domain;
    q.mathTopicId = topic.id;
    q.mathLanguage = language;
    questions.push(q);
  }

  return shuffle(questions).map((q, idx) => ({
    ...q,
    targetWordId: `${q.mathTopicId || 'math'}_${idx}`,
    questionIndex: idx,
    totalQuestions: count,
  }));
}
