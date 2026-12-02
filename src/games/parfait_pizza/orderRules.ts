export type DishType = 'parfait' | 'pizza';
export type DishAllowMode = 'both' | 'parfait' | 'pizza';
export type ScriptStyle = 'intro' | 'qa';

export const MIN_PARFAIT_SCOOPS = 1;
export const MAX_PARFAIT_SCOOPS = 3;
export const MAX_PARFAIT_TOPPINGS = 9;
export const MAX_PIZZA_TOPPINGS = 20;

export function getMaxToppingsForDish(dish: DishType): number {
  return dish === 'parfait' ? MAX_PARFAIT_TOPPINGS : MAX_PIZZA_TOPPINGS;
}

export type IceCreamFlavorId =
  | 'vanilla'
  | 'chocolate'
  | 'strawberry'
  | 'matcha'
  | 'choco_mint'
  | 'mango'
  | 'blueberry'
  | 'cookies_cream'
  | 'caramel'
  | 'soda';

export interface IceCreamFlavorDefinition {
  id: IceCreamFlavorId;
  label: string;
  jaLabel: string;
  spokenName: string;
  emoji: string;
  swatch: string;
  accentSwatch: string;
  colorHex: number;
}

export const PARFAIT_ICE_CREAM_FLAVORS: readonly IceCreamFlavorDefinition[] = [
  {
    id: 'vanilla',
    label: 'Vanilla',
    jaLabel: 'バニラ',
    spokenName: 'vanilla',
    emoji: '🍦',
    swatch: '#FFF5DA',
    accentSwatch: '#D7B983',
    colorHex: 0xfff5da,
  },
  {
    id: 'chocolate',
    label: 'Chocolate',
    jaLabel: 'チョコ',
    spokenName: 'chocolate',
    emoji: '🍫',
    swatch: '#633720',
    accentSwatch: '#3A1D0E',
    colorHex: 0x6b3d24,
  },
  {
    id: 'strawberry',
    label: 'Strawberry',
    jaLabel: 'いちご',
    spokenName: 'strawberry',
    emoji: '🍓',
    swatch: '#F9A5B7',
    accentSwatch: '#DC4C6B',
    colorHex: 0xf9a5b7,
  },
  {
    id: 'matcha',
    label: 'Matcha',
    jaLabel: 'まっちゃ',
    spokenName: 'matcha',
    emoji: '🍵',
    swatch: '#75A34E',
    accentSwatch: '#476E2B',
    colorHex: 0x7aa854,
  },
  {
    id: 'choco_mint',
    label: 'Choco Mint',
    jaLabel: 'チョコミント',
    spokenName: 'chocolate mint',
    emoji: '🌿',
    swatch: '#8BE2C6',
    accentSwatch: '#3B2314',
    colorHex: 0x8be2c6,
  },
  {
    id: 'mango',
    label: 'Mango',
    jaLabel: 'マンゴー',
    spokenName: 'mango',
    emoji: '🥭',
    swatch: '#FFB836',
    accentSwatch: '#E47B1B',
    colorHex: 0xffbc42,
  },
  {
    id: 'blueberry',
    label: 'Blueberry',
    jaLabel: 'ブルーベリー',
    spokenName: 'blueberry',
    emoji: '🫐',
    swatch: '#9B80DC',
    accentSwatch: '#583A9E',
    colorHex: 0xa187e0,
  },
  {
    id: 'cookies_cream',
    label: 'Cookies & Cream',
    jaLabel: 'クッキー',
    spokenName: 'cookies and cream',
    emoji: '🍪',
    swatch: '#F4F1EA',
    accentSwatch: '#2D2622',
    colorHex: 0xf0ece3,
  },
  {
    id: 'caramel',
    label: 'Caramel',
    jaLabel: 'キャラメル',
    spokenName: 'caramel',
    emoji: '🍮',
    swatch: '#DC9142',
    accentSwatch: '#8C4B12',
    colorHex: 0xdc9347,
  },
  {
    id: 'soda',
    label: 'Soda',
    jaLabel: 'ソーダ',
    spokenName: 'soda',
    emoji: '🫧',
    swatch: '#7ED7F2',
    accentSwatch: '#2B9EC8',
    colorHex: 0x84dbf5,
  },
] as const;

export const DEFAULT_PARFAIT_SCOOPS: readonly IceCreamFlavorId[] = ['vanilla'];

export function getIceCreamFlavorDefinition(
  id: IceCreamFlavorId
): IceCreamFlavorDefinition {
  return (
    PARFAIT_ICE_CREAM_FLAVORS.find((f) => f.id === id) ||
    PARFAIT_ICE_CREAM_FLAVORS[0]
  );
}

export function addIceCreamScoop(
  current: readonly IceCreamFlavorId[],
  flavor: IceCreamFlavorId
): IceCreamFlavorId[] {
  if (current.length >= MAX_PARFAIT_SCOOPS) return [...current];
  return [...current, flavor];
}

export function removeOneIceCreamScoop(
  current: readonly IceCreamFlavorId[],
  flavor: IceCreamFlavorId
): IceCreamFlavorId[] {
  const idx = current.lastIndexOf(flavor);
  if (idx === -1) return [...current];
  return [...current.slice(0, idx), ...current.slice(idx + 1)];
}

export function getIceCreamCounts(
  selected: readonly IceCreamFlavorId[]
): Partial<Record<IceCreamFlavorId, number>> {
  const counts: Partial<Record<IceCreamFlavorId, number>> = {};
  for (const id of selected) {
    counts[id] = (counts[id] || 0) + 1;
  }
  return counts;
}

export function getGroupedIceCreamFlavors(
  selected: readonly IceCreamFlavorId[]
): Array<{ definition: IceCreamFlavorDefinition; count: number }> {
  const counts = getIceCreamCounts(selected);
  const out: Array<{ definition: IceCreamFlavorDefinition; count: number }> = [];
  for (const def of PARFAIT_ICE_CREAM_FLAVORS) {
    const c = counts[def.id] || 0;
    if (c > 0) out.push({ definition: def, count: c });
  }
  return out;
}

export function validateIceCreamScoops(selected: readonly IceCreamFlavorId[]): {
  valid: boolean;
  reason?: string;
  jaReason?: string;
} {
  if (selected.length < MIN_PARFAIT_SCOOPS) {
    return {
      valid: false,
      reason: 'Choose 1 to 3 ice cream scoops first!',
      jaReason: 'まずアイスを 1〜3こ えらんでね！',
    };
  }
  if (selected.length > MAX_PARFAIT_SCOOPS) {
    return {
      valid: false,
      reason: `You can choose up to ${MAX_PARFAIT_SCOOPS} scoops!`,
      jaReason: `アイスは ${MAX_PARFAIT_SCOOPS}こ までだよ！`,
    };
  }
  return { valid: true };
}

export type ParfaitFruitId =
  | 'melons'
  | 'peaches'
  | 'bananas'
  | 'apples'
  | 'pineapples'
  | 'cherries'
  | 'strawberries'
  | 'oranges'
  | 'kiwis';

export type PizzaVegetableId =
  | 'onions'
  | 'mushrooms'
  | 'green_peppers'
  | 'tomatoes'
  | 'cabbage'
  | 'corn'
  | 'carrots'
  | 'cucumbers'
  | 'potatoes';

export type PizzaExtraId = 'sausage';
export type PizzaToppingId = PizzaVegetableId | PizzaExtraId;
export type ToppingId = ParfaitFruitId | PizzaToppingId;

export interface ToppingDefinition {
  id: ToppingId;
  dish: DishType;
  category: 'fruit' | 'vegetable' | 'meat';
  label: string;
  jaLabel: string;
  spokenName: string;
  spokenPluralMultiple?: string;
  emoji: string;
  swatch: string;
  accentSwatch: string;
}

export const PARFAIT_FRUITS: readonly ToppingDefinition[] = [
  {
    id: 'melons',
    dish: 'parfait',
    category: 'fruit',
    label: 'Melons',
    jaLabel: 'メロン',
    spokenName: 'melons',
    emoji: '🍈',
    swatch: '#92C96B',
    accentSwatch: '#598D3B',
  },
  {
    id: 'peaches',
    dish: 'parfait',
    category: 'fruit',
    label: 'Peaches',
    jaLabel: 'もも',
    spokenName: 'peaches',
    emoji: '🍑',
    swatch: '#F6A573',
    accentSwatch: '#E06055',
  },
  {
    id: 'bananas',
    dish: 'parfait',
    category: 'fruit',
    label: 'Bananas',
    jaLabel: 'バナナ',
    spokenName: 'bananas',
    emoji: '🍌',
    swatch: '#F4DF7D',
    accentSwatch: '#C8A842',
  },
  {
    id: 'apples',
    dish: 'parfait',
    category: 'fruit',
    label: 'Apples',
    jaLabel: 'りんご',
    spokenName: 'apples',
    emoji: '🍎',
    swatch: '#D43638',
    accentSwatch: '#F7ECD4',
  },
  {
    id: 'pineapples',
    dish: 'parfait',
    category: 'fruit',
    label: 'Pineapples',
    jaLabel: 'パイナップル',
    spokenName: 'pineapples',
    emoji: '🍍',
    swatch: '#F4C531',
    accentSwatch: '#CA8E12',
  },
  {
    id: 'cherries',
    dish: 'parfait',
    category: 'fruit',
    label: 'Cherries',
    jaLabel: 'さくらんぼ',
    spokenName: 'cherries',
    emoji: '🍒',
    swatch: '#9E1428',
    accentSwatch: '#3B6E2A',
  },
  {
    id: 'strawberries',
    dish: 'parfait',
    category: 'fruit',
    label: 'Strawberries',
    jaLabel: 'いちご',
    spokenName: 'strawberries',
    emoji: '🍓',
    swatch: '#DF2938',
    accentSwatch: '#3A7A32',
  },
  {
    id: 'oranges',
    dish: 'parfait',
    category: 'fruit',
    label: 'Oranges',
    jaLabel: 'オレンジ',
    spokenName: 'oranges',
    emoji: '🍊',
    swatch: '#F48420',
    accentSwatch: '#FFF3DA',
  },
  {
    id: 'kiwis',
    dish: 'parfait',
    category: 'fruit',
    label: 'Kiwi fruits',
    jaLabel: 'キウイ',
    spokenName: 'kiwi fruits',
    emoji: '🥝',
    swatch: '#6BB832',
    accentSwatch: '#6D4C2D',
  },
] as const;

export const PIZZA_VEGETABLES: readonly ToppingDefinition[] = [
  {
    id: 'onions',
    dish: 'pizza',
    category: 'vegetable',
    label: 'Onions',
    jaLabel: 'たまねぎ',
    spokenName: 'onions',
    emoji: '🧅',
    swatch: '#A44684',
    accentSwatch: '#F5E7F0',
  },
  {
    id: 'mushrooms',
    dish: 'pizza',
    category: 'vegetable',
    label: 'Mushrooms',
    jaLabel: 'マッシュルーム',
    spokenName: 'mushrooms',
    emoji: '🍄',
    swatch: '#B59B82',
    accentSwatch: '#5C4636',
  },
  {
    id: 'green_peppers',
    dish: 'pizza',
    category: 'vegetable',
    label: 'Green peppers',
    jaLabel: 'ピーマン',
    spokenName: 'green peppers',
    emoji: '🫑',
    swatch: '#2C8A46',
    accentSwatch: '#1B5E2E',
  },
  {
    id: 'tomatoes',
    dish: 'pizza',
    category: 'vegetable',
    label: 'Tomatoes',
    jaLabel: 'トマト',
    spokenName: 'tomatoes',
    emoji: '🍅',
    swatch: '#D83428',
    accentSwatch: '#F7C673',
  },
  {
    id: 'cabbage',
    dish: 'pizza',
    category: 'vegetable',
    label: 'Cabbage',
    jaLabel: 'キャベツ',
    spokenName: 'cabbage',
    emoji: '🥬',
    swatch: '#9EC96A',
    accentSwatch: '#ECF4D9',
  },
  {
    id: 'corn',
    dish: 'pizza',
    category: 'vegetable',
    label: 'Corn',
    jaLabel: 'コーン',
    spokenName: 'corn',
    emoji: '🌽',
    swatch: '#F6C938',
    accentSwatch: '#D49818',
  },
  {
    id: 'carrots',
    dish: 'pizza',
    category: 'vegetable',
    label: 'Carrots',
    jaLabel: 'にんじん',
    spokenName: 'carrots',
    emoji: '🥕',
    swatch: '#ED7524',
    accentSwatch: '#F7A95A',
  },
  {
    id: 'cucumbers',
    dish: 'pizza',
    category: 'vegetable',
    label: 'Cucumbers',
    jaLabel: 'きゅうり',
    spokenName: 'cucumbers',
    emoji: '🥒',
    swatch: '#5CA952',
    accentSwatch: '#D2ECC4',
  },
  {
    id: 'potatoes',
    dish: 'pizza',
    category: 'vegetable',
    label: 'Potatoes',
    jaLabel: 'じゃがいも',
    spokenName: 'potatoes',
    emoji: '🥔',
    swatch: '#DFC487',
    accentSwatch: '#9E743C',
  },
] as const;

export const PIZZA_EXTRAS: readonly ToppingDefinition[] = [
  {
    id: 'sausage',
    dish: 'pizza',
    category: 'meat',
    label: 'Sausage',
    jaLabel: 'ソーセージ',
    spokenName: 'sausage',
    spokenPluralMultiple: 'sausages',
    emoji: '🌭',
    swatch: '#B2523C',
    accentSwatch: '#752D1E',
  },
] as const;

export const ALL_PIZZA_TOPPINGS: readonly ToppingDefinition[] = [
  ...PIZZA_VEGETABLES,
  ...PIZZA_EXTRAS,
];

export const ALL_TOPPINGS: readonly ToppingDefinition[] = [
  ...PARFAIT_FRUITS,
  ...ALL_PIZZA_TOPPINGS,
];

export const DISH_BASE_INFO: Record<
  DishType,
  {
    title: string;
    jaTitle: string;
    baseLabel: string;
    jaBaseLabel: string;
    baseItems: readonly string[];
    requirementHint: string;
    jaRequirementHint: string;
  }
> = {
  parfait: {
    title: 'Original Parfait',
    jaTitle: 'オリジナル・パフェ',
    baseLabel: '1–3 custom ice cream scoops',
    jaBaseLabel: 'えらべるアイス1〜3こ',
    baseItems: ['Custom ice cream scoops'],
    requirementHint: 'Choose 1 to 9 fruits (multiples allowed!)',
    jaRequirementHint: 'くだものを 1〜9こ えらぼう（おなじ果物もOK！）',
  },
  pizza: {
    title: 'Original Pizza',
    jaTitle: 'オリジナル・ピザ',
    baseLabel: 'Tomato sauce & mozzarella base',
    jaBaseLabel: 'トマトソース＆チーズ入り',
    baseItems: ['Tomato sauce', 'Mozzarella cheese'],
    requirementHint: 'Choose 1 to 20 toppings (multiples allowed!)',
    jaRequirementHint: 'トッピングを 1〜20こ えらぼう（おなじ具材もOK！）',
  },
};

/**
 * Generates a balanced, shuffled random 20-topping Deluxe Pizza order
 * guaranteeing colorful variety (at least 6 distinct topping types) plus fun multiples.
 */
export function generateDeluxePizzaToppings(): ToppingId[] {
  const allIds = ALL_PIZZA_TOPPINGS.map((t) => t.id);
  const shuffledPool = [...allIds];
  for (let i = shuffledPool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffledPool[i], shuffledPool[j]] = [shuffledPool[j], shuffledPool[i]];
  }

  // Seed with 6 distinct random toppings so every Deluxe pie has vibrant variety
  const result: ToppingId[] = shuffledPool.slice(0, 6);

  // Fill remaining slots up to MAX_PIZZA_TOPPINGS (20) uniformly at random
  while (result.length < MAX_PIZZA_TOPPINGS) {
    result.push(allIds[Math.floor(Math.random() * allIds.length)]);
  }

  // Fisher-Yates shuffle the cascade throw order so toppings rain in unpredictably
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result;
}

export function getCatalogForDish(dish: DishType): readonly ToppingDefinition[] {
  return dish === 'parfait' ? PARFAIT_FRUITS : ALL_PIZZA_TOPPINGS;
}

export function getToppingDefinition(
  dish: DishType,
  id: ToppingId
): ToppingDefinition | undefined {
  return getCatalogForDish(dish).find((item) => item.id === id);
}

/**
 * Adds 1 portion of a topping (multiples allowed) up to the dish's total cap (9 parfait / 10 pizza).
 */
export function addTopping(
  dish: DishType,
  current: readonly ToppingId[],
  id: ToppingId
): ToppingId[] {
  const def = getToppingDefinition(dish, id);
  if (!def) return [...current];
  if (current.length >= getMaxToppingsForDish(dish)) {
    return [...current];
  }
  return [...current, id];
}

/**
 * Removes 1 portion (the last added occurrence) of a topping while preserving all other slots.
 */
export function removeOneTopping(
  current: readonly ToppingId[],
  id: ToppingId
): ToppingId[] {
  const idx = current.lastIndexOf(id);
  if (idx < 0) return [...current];
  return [...current.slice(0, idx), ...current.slice(idx + 1)];
}

export function removeTopping(
  current: readonly ToppingId[],
  id: ToppingId
): ToppingId[] {
  return current.filter((item) => item !== id);
}

export function toggleTopping(
  dish: DishType,
  current: readonly ToppingId[],
  id: ToppingId
): ToppingId[] {
  if (current.includes(id)) {
    return removeOneTopping(current, id);
  }
  return addTopping(dish, current, id);
}

export interface GroupedToppingCount {
  definition: ToppingDefinition;
  count: number;
}

export function getToppingCounts(selected: readonly ToppingId[]): Partial<Record<ToppingId, number>> {
  const counts: Partial<Record<ToppingId, number>> = {};
  for (const id of selected) {
    counts[id] = (counts[id] || 0) + 1;
  }
  return counts;
}

export function getGroupedToppings(
  dish: DishType,
  selected: readonly ToppingId[]
): GroupedToppingCount[] {
  const catalog = getCatalogForDish(dish);
  const counts = getToppingCounts(selected);
  const seen = new Set<ToppingId>();
  const result: GroupedToppingCount[] = [];
  for (const id of selected) {
    if (seen.has(id)) continue;
    seen.add(id);
    const def = catalog.find((c) => c.id === id);
    if (def && counts[id]) {
      result.push({ definition: def, count: counts[id]! });
    }
  }
  return result;
}

export interface OrderValidationResult {
  valid: boolean;
  reason: string | null;
  jaReason: string | null;
  requiredCount: number;
  maxRequiredCount: number;
  hasOptionalExtra: boolean;
}

export function validateOrder(
  dish: DishType,
  selected: readonly ToppingId[]
): OrderValidationResult {
  const maxAllowed = getMaxToppingsForDish(dish);
  const catalog = getCatalogForDish(dish);
  const catalogMap = new Map(catalog.map((item) => [item.id, item]));

  for (const id of selected) {
    if (!catalogMap.has(id)) {
      return {
        valid: false,
        reason: 'Selection contains an invalid topping for this dish.',
        jaReason: 'このりょうりに あわないトッピングが ふくまれています。',
        requiredCount: 0,
        maxRequiredCount: maxAllowed,
        hasOptionalExtra: false,
      };
    }
  }

  if (selected.length > maxAllowed) {
    return {
      valid: false,
      reason: `You can choose up to ${maxAllowed} toppings total.`,
      jaReason: `トッピングは ぜんぶで ${maxAllowed}こ までえらべます。`,
      requiredCount: selected.length,
      maxRequiredCount: maxAllowed,
      hasOptionalExtra: selected.includes('sausage'),
    };
  }

  if (selected.length < 1) {
    return {
      valid: false,
      reason:
        dish === 'parfait'
          ? 'Choose at least 1 fruit to submit your parfait.'
          : 'Choose at least 1 topping to submit your pizza.',
      jaReason:
        dish === 'parfait'
          ? 'くだものを 1つ いじょう えらんでね！'
          : 'トッピングを 1つ いじょう えらんでね！',
      requiredCount: 0,
      maxRequiredCount: maxAllowed,
      hasOptionalExtra: false,
    };
  }

  return {
    valid: true,
    reason: null,
    jaReason: null,
    requiredCount: selected.length,
    maxRequiredCount: maxAllowed,
    hasOptionalExtra: selected.includes('sausage'),
  };
}

const NUMBER_WORDS: Record<number, string> = {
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

export function formatSpokenToppingPhrase(def: ToppingDefinition, count: number): string {
  if (count <= 1) return def.spokenName;
  const numWord = NUMBER_WORDS[count] || String(count);
  const noun = def.spokenPluralMultiple || def.spokenName;
  return `${numWord} ${noun}`;
}

export function formatEnglishList(items: readonly string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

export interface ScriptSegment {
  speaker: 'STUDENT' | 'CLASS';
  speakerLabelEn: string;
  speakerLabelJa: string;
  text: string;
  highlightWords?: string[];
}

function buildSpokenGroupedList(dish: DishType, selected: readonly ToppingId[]): string[] {
  return getGroupedToppings(dish, selected).map(({ definition, count }) =>
    formatSpokenToppingPhrase(definition, count)
  );
}

export function formatSpokenIceCreamList(
  flavors?: readonly IceCreamFlavorId[]
): string[] {
  const effective = flavors && flavors.length > 0 ? flavors : DEFAULT_PARFAIT_SCOOPS;
  const grouped = getGroupedIceCreamFlavors(effective);
  if (grouped.length === 0) return ['vanilla ice cream'];
  return grouped.map(({ definition, count }) => {
    if (count <= 1) return `${definition.spokenName} ice cream`;
    const numWord = NUMBER_WORDS[count] || String(count);
    return `${numWord} scoops of ${definition.spokenName} ice cream`;
  });
}

/**
 * Generates a Solo Intro English classroom presentation script modeled on Let's Try! 2 Unit 7.
 */
export function buildPresentationScript(
  dish: DishType,
  selected: readonly ToppingId[],
  studentName?: string,
  iceCreamFlavors?: readonly IceCreamFlavorId[]
): string {
  const names = buildSpokenGroupedList(dish, selected);
  const trimmedName = studentName?.trim();
  const greeting = trimmedName ? `Hi, I'm ${trimmedName}. ` : 'Hello! ';

  if (dish === 'parfait') {
    const iceCreamPhrases = formatSpokenIceCreamList(iceCreamFlavors);
    const allItems = [...names, ...iceCreamPhrases];
    return `${greeting}Here is my original parfait! I want ${formatEnglishList(allItems)}, please. I like my parfait!`;
  }

  const pizzaList = formatEnglishList(names);
  return `${greeting}This is my original pizza! It has tomato sauce and mozzarella cheese, and I want ${pizzaList}, please. I like my pizza!`;
}

/**
 * Breaks the Solo Intro script into clean scannable presentation lines for Grade 4 iPads.
 */
export function buildIntroScriptLines(
  dish: DishType,
  selected: readonly ToppingId[],
  studentName?: string,
  iceCreamFlavors?: readonly IceCreamFlavorId[]
): ScriptSegment[] {
  const names = buildSpokenGroupedList(dish, selected);
  const trimmedName = studentName?.trim();
  const greeting = trimmedName ? `Hi, I'm ${trimmedName}.` : 'Hello!';

  if (dish === 'parfait') {
    const iceCreamPhrases = formatSpokenIceCreamList(iceCreamFlavors);
    const allItems = [...names, ...iceCreamPhrases];
    return [
      {
        speaker: 'STUDENT',
        speakerLabelEn: 'Greeting',
        speakerLabelJa: 'あいさつ',
        text: `${greeting} Here is my original parfait!`,
      },
      {
        speaker: 'STUDENT',
        speakerLabelEn: 'My Toppings',
        speakerLabelJa: 'トッピング',
        text: `I want ${formatEnglishList(allItems)}, please.`,
        highlightWords: allItems,
      },
      {
        speaker: 'STUDENT',
        speakerLabelEn: 'Closing',
        speakerLabelJa: 'しめくくり',
        text: 'I like my parfait! Thank you!',
      },
    ];
  }

  return [
    {
      speaker: 'STUDENT',
      speakerLabelEn: 'Greeting',
      speakerLabelJa: 'あいさつ',
      text: `${greeting} This is my original pizza!`,
    },
    {
      speaker: 'STUDENT',
      speakerLabelEn: 'My Toppings',
      speakerLabelJa: 'トッピング',
      text: `It has tomato sauce and mozzarella cheese, and I want ${formatEnglishList(names)}, please.`,
      highlightWords: names,
    },
    {
      speaker: 'STUDENT',
      speakerLabelEn: 'Closing',
      speakerLabelJa: 'しめくくり',
      text: 'I like my pizza! Thank you!',
    },
  ];
}

/**
 * Generates Let's Try! 2 Unit 7 Shopkeeper Q&A dialogue lines.
 */
export function buildQaScriptLines(
  dish: DishType,
  selected: readonly ToppingId[],
  iceCreamFlavors?: readonly IceCreamFlavorId[]
): ScriptSegment[] {
  const names = buildSpokenGroupedList(dish, selected);
  const dishWord = dish === 'parfait' ? 'parfait' : 'pizza';
  const iceCreamPhrases = dish === 'parfait' ? formatSpokenIceCreamList(iceCreamFlavors) : [];
  const itemPhrase =
    dish === 'parfait'
      ? formatEnglishList([...names, ...iceCreamPhrases])
      : formatEnglishList(names);

  return [
    {
      speaker: 'CLASS',
      speakerLabelEn: 'Teacher / Class',
      speakerLabelJa: '先生・みんな',
      text: 'What do you want?',
    },
    {
      speaker: 'STUDENT',
      speakerLabelEn: 'You',
      speakerLabelJa: 'あなた',
      text: `${itemPhrase.charAt(0).toUpperCase() + itemPhrase.slice(1)}, please!`,
      highlightWords: dish === 'parfait' ? [...names, ...iceCreamPhrases] : names,
    },
    {
      speaker: 'CLASS',
      speakerLabelEn: 'Teacher / Class',
      speakerLabelJa: '先生・みんな',
      text: `Here you are! One original ${dishWord}!`,
    },
    {
      speaker: 'STUDENT',
      speakerLabelEn: 'You',
      speakerLabelJa: 'あなた',
      text: 'Thank you!',
    },
  ];
}
