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

export type LessonStageId = 'review' | 'numbers' | 'count-shape' | 'full-combo';
export type CountRange = 5 | 10 | 20;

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
  hiddenItems: readonly string[],
  pool: 'shapes' | 'colors'
): string {
  const formatOne = (item: string) => {
    if (pool === 'shapes') {
      const meta = getShapeMeta(item as ShapeId);
      return `${meta.article} ${meta.singular}`;
    }
    return item;
  };
  if (hiddenItems.length <= 1) {
    return `It's ${formatOne(hiddenItems[0] ?? '')}!`;
  }
  return `It's ${formatOne(hiddenItems[0])} and ${formatOne(hiddenItems[1])}!`;
}

export interface MissingGameState<T extends string> {
  items: T[];
  hiddenIndices: number[];
  hiddenItems: T[];
  phase: 'memorize' | 'curtain' | 'guess' | 'revealed';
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

export function createMissingGame<T extends string>(
  items: readonly T[],
  rng: () => number = Math.random,
  previousHidden: readonly T[] = [],
  hideCount: 1 | 2 = 1,
  initialPhase: MissingGameState<T>['phase'] = 'memorize'
): MissingGameState<T> {
  if (items.length === 0) {
    throw new Error('Cannot create missing game with zero items');
  }
  const ordered = [...items];
  const targetCount = Math.min(hideCount, ordered.length);

  // Pick hidden items first (avoiding exact repeat of previous single hidden item)
  const candidatePool =
    ordered.length > targetCount && previousHidden.length === 1
      ? ordered.filter((it) => it !== previousHidden[0])
      : ordered;

  const pickedItems = shuffleList(candidatePool, rng).slice(0, targetCount);
  const hiddenSet = new Set(pickedItems);
  const hiddenIndices: number[] = [];
  const hiddenItems: T[] = [];

  ordered.forEach((it, idx) => {
    if (hiddenSet.has(it)) {
      hiddenIndices.push(idx);
      hiddenItems.push(it);
    }
  });

  return {
    items: ordered,
    hiddenIndices,
    hiddenItems,
    phase: initialPhase,
  };
}

/**
 * Transitions the game behind the curtain: optionally shuffles card positions
 * AFTER students close their eyes, recomputing hiddenIndices to track hiddenItems.
 */
export function applyCurtainShuffle<T extends string>(
  state: MissingGameState<T>,
  shouldShuffle: boolean,
  rng: () => number = Math.random
): MissingGameState<T> {
  const nextItems = shouldShuffle ? shuffleList(state.items, rng) : [...state.items];
  const hiddenSet = new Set(state.hiddenItems);
  const nextIndices: number[] = [];
  const nextHiddenOrdered: T[] = [];

  nextItems.forEach((it, idx) => {
    if (hiddenSet.has(it)) {
      nextIndices.push(idx);
      nextHiddenOrdered.push(it);
    }
  });

  return {
    items: nextItems,
    hiddenIndices: nextIndices,
    hiddenItems: nextHiddenOrdered,
    phase: 'curtain',
  };
}

export interface LayerChallenge {
  mode: 'count-shape' | 'count-color-shape';
  count: number;
  color: ColorId;
  shape: ShapeId;
  phrase: string;
  options: string[];
}

export function generateLayerChallenge(
  mode: 'count-shape' | 'count-color-shape',
  maxCount: CountRange,
  rng: () => number = Math.random,
  previousPhrase?: string
): LayerChallenge {
  const pick = <T,>(arr: readonly T[]): T => {
    const idx = Math.min(arr.length - 1, Math.floor(rng() * arr.length));
    return arr[idx];
  };

  // Weight singular (1) slightly higher (~18%) so students actively practice dropping -s
  const pickCount = (): number => {
    if (maxCount > 1 && rng() < 0.18) {
      return 1;
    }
    return Math.max(1, Math.min(maxCount, Math.floor(rng() * maxCount) + 1));
  };

  let count = pickCount();
  let shape = pick(SHAPES).id;
  let color = pick(COLORS).id;

  const buildPhrase = (c: number, col: ColorId, sh: ShapeId) =>
    mode === 'count-shape' ? formatShapePhrase(c, sh) : formatComboPhrase(c, col, sh);

  let phrase = buildPhrase(count, color, shape);

  if (previousPhrase && phrase === previousPhrase) {
    count = count < maxCount ? count + 1 : 1;
    phrase = buildPhrase(count, color, shape);
  }

  // Targeted near-miss distractors: wrong number, wrong shape, wrong color
  const distractors = new Set<string>([phrase]);

  const altCount = count < maxCount ? count + 1 : Math.max(1, count - 1);
  distractors.add(buildPhrase(altCount, color, shape));

  const otherShapes = SHAPES.filter((s) => s.id !== shape);
  const altShape = pick(otherShapes).id;
  distractors.add(buildPhrase(count, color, altShape));

  if (mode === 'count-color-shape') {
    const otherColors = COLORS.filter((c) => c.id !== color);
    const altColor = pick(otherColors).id;
    distractors.add(buildPhrase(count, altColor, shape));
  } else {
    const altCount2 = count > 2 ? count - 1 : Math.min(maxCount, count + 2);
    distractors.add(buildPhrase(altCount2, color, shape));
  }

  let guard = 0;
  while (distractors.size < 4 && guard < 40) {
    guard += 1;
    const rc = Math.max(1, Math.min(maxCount, Math.floor(rng() * maxCount) + 1));
    const rs = pick(SHAPES).id;
    const rcol = pick(COLORS).id;
    distractors.add(buildPhrase(rc, rcol, rs));
  }

  const options = shuffleList(Array.from(distractors), rng);

  return {
    mode,
    count,
    color,
    shape,
    phrase,
    options,
  };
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

export const STAGE3_PRESETS: readonly { count: number; shape: ShapeId }[] = [
  { count: 1, shape: 'square' },
  { count: 2, shape: 'star' },
  { count: 3, shape: 'heart' },
  { count: 4, shape: 'triangle' },
];

export const STAGE4_PRESETS: readonly { count: number; color: ColorId; shape: ShapeId }[] = [
  { count: 1, color: 'red', shape: 'circle' },
  { count: 2, color: 'blue', shape: 'triangle' },
  { count: 3, color: 'yellow', shape: 'star' },
  { count: 4, color: 'pink', shape: 'heart' },
];
