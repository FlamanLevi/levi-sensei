export type ColorId =
  | 'red'
  | 'blue'
  | 'yellow'
  | 'green'
  | 'orange'
  | 'pink'
  | 'purple'
  | 'brown'
  | 'black'
  | 'white'
  | 'grey'
  | 'gold';

export type ShapeId =
  | 'circle'
  | 'oval'
  | 'square'
  | 'rectangle'
  | 'triangle'
  | 'diamond'
  | 'star'
  | 'heart';

export type EigoStepTab = 'colors' | 'shapes' | 'numbers' | 'combo';

export interface ColorMeta {
  id: ColorId;
  label: string;
  jaHiragana: string;
  fill: string;
  stroke: string;
  isLight: boolean;
}

export interface ShapeMeta {
  id: ShapeId;
  singular: string;
  plural: string;
  article: 'a' | 'an';
  jaHiragana: string;
}

export const COLORS: readonly ColorMeta[] = [
  { id: 'red', label: 'Red', jaHiragana: 'あか', fill: '#EF4444', stroke: '#B91C1C', isLight: false },
  { id: 'blue', label: 'Blue', jaHiragana: 'あお', fill: '#2563EB', stroke: '#1D4ED8', isLight: false },
  { id: 'yellow', label: 'Yellow', jaHiragana: 'きいろ', fill: '#FEF08A', stroke: '#CA8A04', isLight: true },
  { id: 'green', label: 'Green', jaHiragana: 'みどり', fill: '#16A34A', stroke: '#15803D', isLight: false },
  { id: 'orange', label: 'Orange', jaHiragana: 'オレンジ', fill: '#F97316', stroke: '#C2410C', isLight: false },
  { id: 'pink', label: 'Pink', jaHiragana: 'ピンク', fill: '#F472B6', stroke: '#BE185D', isLight: true },
  { id: 'purple', label: 'Purple', jaHiragana: 'むらさき', fill: '#9333EA', stroke: '#6B21A8', isLight: false },
  { id: 'brown', label: 'Brown', jaHiragana: 'ちゃいろ', fill: '#92400E', stroke: '#78350F', isLight: false },
  { id: 'black', label: 'Black', jaHiragana: 'くろ', fill: '#1E293B', stroke: '#0F172A', isLight: false },
  { id: 'white', label: 'White', jaHiragana: 'しろ', fill: '#FFFFFF', stroke: '#334155', isLight: true },
  { id: 'grey', label: 'Grey', jaHiragana: 'グレー', fill: '#94A3B8', stroke: '#475569', isLight: true },
  { id: 'gold', label: 'Gold', jaHiragana: 'きん', fill: '#D97706', stroke: '#78350F', isLight: false },
] as const;

export const SHAPES: readonly ShapeMeta[] = [
  { id: 'circle', singular: 'circle', plural: 'circles', article: 'a', jaHiragana: 'まる' },
  { id: 'oval', singular: 'oval', plural: 'ovals', article: 'an', jaHiragana: 'だえん' },
  { id: 'square', singular: 'square', plural: 'squares', article: 'a', jaHiragana: 'しかく' },
  { id: 'rectangle', singular: 'rectangle', plural: 'rectangles', article: 'a', jaHiragana: 'ながしかく' },
  { id: 'triangle', singular: 'triangle', plural: 'triangles', article: 'a', jaHiragana: 'さんかく' },
  { id: 'diamond', singular: 'diamond', plural: 'diamonds', article: 'a', jaHiragana: 'ひしがた' },
  { id: 'star', singular: 'star', plural: 'stars', article: 'a', jaHiragana: 'ほし' },
  { id: 'heart', singular: 'heart', plural: 'hearts', article: 'a', jaHiragana: 'ハート' },
] as const;

export const NUMBER_WORDS: Record<number, string> = {
  1: 'one',
  2: 'two',
  3: 'three',
  4: 'four',
  5: 'five',
  6: 'six',
  7: 'seven',
  8: 'eight',
  9: 'nine',
  10: 'ten',
  11: 'eleven',
  12: 'twelve',
  13: 'thirteen',
  14: 'fourteen',
  15: 'fifteen',
  16: 'sixteen',
  17: 'seventeen',
  18: 'eighteen',
  19: 'nineteen',
  20: 'twenty',
};

export const NUMBERS: readonly number[] = Array.from({ length: 20 }, (_, i) => i + 1);

export function getColorMeta(id: ColorId): ColorMeta {
  return COLORS.find((c) => c.id === id) ?? COLORS[0];
}

export function getShapeMeta(id: ShapeId): ShapeMeta {
  return SHAPES.find((s) => s.id === id) ?? SHAPES[0];
}

export function clampCount(count: number, maxCount = 20): number {
  const safeMax = Math.max(1, Math.min(20, Math.floor(maxCount)));
  return Math.max(1, Math.min(safeMax, Math.floor(count)));
}

export function getNumberWord(count: number): string {
  const clamped = clampCount(count, 20);
  return NUMBER_WORDS[clamped] ?? String(clamped);
}

export function formatShapePhrase(count: number, shape: ShapeId): string {
  const clamped = clampCount(count, 20);
  const shapeMeta = getShapeMeta(shape);
  const noun = clamped === 1 ? shapeMeta.singular : shapeMeta.plural;
  return `${getNumberWord(clamped)} ${noun}`;
}

export function formatComboPhrase(count: number, color: ColorId, shape: ShapeId): string {
  const clamped = clampCount(count, 20);
  const shapeMeta = getShapeMeta(shape);
  const noun = clamped === 1 ? shapeMeta.singular : shapeMeta.plural;
  return `${getNumberWord(clamped)} ${color} ${noun}`;
}

export function formatMissingReveal(
  item: string,
  pool: 'colors' | 'shapes' | 'numbers'
): string {
  if (pool === 'shapes') {
    const meta = getShapeMeta(item as ShapeId);
    return `It's ${meta.article} ${meta.singular}!`;
  }
  if (pool === 'numbers') {
    return `It's ${getNumberWord(Number(item))}!`;
  }
  return `It's ${item}!`;
}

export interface MissingRound<T extends string> {
  items: T[];
  hiddenIndex: number;
  hiddenItem: T;
  revealed: boolean;
}

export function shuffleList<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const temp = copy[i];
    copy[i] = copy[j];
    copy[j] = temp;
  }
  return copy;
}

export function createMissingRound<T extends string>(
  items: readonly T[],
  rng: () => number = Math.random,
  previousHidden?: T,
  shuffle = true
): MissingRound<T> {
  if (items.length === 0) {
    throw new Error('Cannot create missing round with zero items');
  }
  const boardItems = shuffle ? shuffleList(items, rng) : [...items];
  const candidateIndices = boardItems
    .map((it, idx) => (it !== previousHidden || boardItems.length === 1 ? idx : -1))
    .filter((idx) => idx >= 0);

  const hiddenIndex =
    candidateIndices[Math.min(candidateIndices.length - 1, Math.floor(rng() * candidateIndices.length))] ?? 0;

  return {
    items: boardItems,
    hiddenIndex,
    hiddenItem: boardItems[hiddenIndex],
    revealed: false,
  };
}

export interface ComboCard {
  count: number;
  color: ColorId;
  shape: ShapeId;
  phrase: string;
}

export function generateRandomCombo(
  includeColor: boolean,
  maxCount = 10,
  rng: () => number = Math.random,
  previousPhrase?: string
): ComboCard {
  const safeMax = clampCount(maxCount, 20);
  const pick = <T,>(arr: readonly T[]): T =>
    arr[Math.min(arr.length - 1, Math.floor(rng() * arr.length))];

  // Weight singular (1) slightly higher (~18%) so students practice dropping plural -s
  const pickCount = (): number => {
    if (safeMax > 1 && rng() < 0.18) return 1;
    return Math.max(1, Math.min(safeMax, Math.floor(rng() * safeMax) + 1));
  };

  let count = pickCount();
  const shape = pick(SHAPES).id;
  const color = pick(COLORS).id;

  const buildPhrase = (c: number) =>
    includeColor ? formatComboPhrase(c, color, shape) : formatShapePhrase(c, shape);

  let phrase = buildPhrase(count);
  if (previousPhrase && phrase === previousPhrase) {
    count = count < safeMax ? count + 1 : 1;
    phrase = buildPhrase(count);
  }

  return { count, color, shape, phrase };
}

export function getRecommendedGridColumns(count: number): number {
  const safe = clampCount(count, 20);
  if (safe === 1) return 1;
  if (safe === 2) return 2;
  if (safe <= 4) return safe;
  if (safe === 5) return 5;
  if (safe <= 6) return 3;
  if (safe <= 8) return 4;
  return 5;
}
