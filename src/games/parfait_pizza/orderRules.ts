export type DishType = 'parfait' | 'pizza';
export type DishAllowMode = 'both' | 'parfait' | 'pizza';
export type ScriptStyle = 'intro' | 'qa';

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
    baseLabel: 'Vanilla ice cream base',
    jaBaseLabel: 'バニラアイス入り',
    baseItems: ['Vanilla ice cream'],
    requirementHint: 'Choose 1 to 9 fruits',
    jaRequirementHint: 'くだものを 1〜9こ えらぼう',
  },
  pizza: {
    title: 'Original Pizza',
    jaTitle: 'オリジナル・ピザ',
    baseLabel: 'Tomato sauce & mozzarella base',
    jaBaseLabel: 'トマトソース＆チーズ入り',
    baseItems: ['Tomato sauce', 'Mozzarella cheese'],
    requirementHint: 'Choose 1 to 9 vegetables + optional sausage',
    jaRequirementHint: 'やさいを 1〜9こ（ソーセージもOK）えらぼう',
  },
};

export function getCatalogForDish(dish: DishType): readonly ToppingDefinition[] {
  return dish === 'parfait' ? PARFAIT_FRUITS : ALL_PIZZA_TOPPINGS;
}

export function getToppingDefinition(
  dish: DishType,
  id: ToppingId
): ToppingDefinition | undefined {
  return getCatalogForDish(dish).find((item) => item.id === id);
}

export function addTopping(
  dish: DishType,
  current: readonly ToppingId[],
  id: ToppingId
): ToppingId[] {
  const def = getToppingDefinition(dish, id);
  if (!def) return [...current];
  if (current.includes(id)) return [...current];
  return [...current, id];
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
    return removeTopping(current, id);
  }
  return addTopping(dish, current, id);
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
  const uniqueIds = new Set(selected);
  if (uniqueIds.size !== selected.length) {
    return {
      valid: false,
      reason: 'Duplicate toppings are not allowed.',
      jaReason: 'おなじトッピングは 2つ いれられません。',
      requiredCount: 0,
      maxRequiredCount: 9,
      hasOptionalExtra: false,
    };
  }

  const catalog = getCatalogForDish(dish);
  const catalogMap = new Map(catalog.map((item) => [item.id, item]));

  for (const id of selected) {
    if (!catalogMap.has(id)) {
      return {
        valid: false,
        reason: 'Selection contains an invalid topping for this dish.',
        jaReason: 'このりょうりに あわないトッピングが ふくまれています。',
        requiredCount: 0,
        maxRequiredCount: 9,
        hasOptionalExtra: false,
      };
    }
  }

  if (dish === 'parfait') {
    const fruitCount = selected.length;
    if (fruitCount < 1) {
      return {
        valid: false,
        reason: 'Choose at least 1 fruit to submit your parfait.',
        jaReason: 'くだものを 1つ いじょう えらんでね！',
        requiredCount: 0,
        maxRequiredCount: PARFAIT_FRUITS.length,
        hasOptionalExtra: false,
      };
    }
    return {
      valid: true,
      reason: null,
      jaReason: null,
      requiredCount: fruitCount,
      maxRequiredCount: PARFAIT_FRUITS.length,
      hasOptionalExtra: false,
    };
  }

  const vegCount = selected.filter(
    (id) => catalogMap.get(id)?.category === 'vegetable'
  ).length;
  const hasSausage = selected.includes('sausage');

  if (vegCount < 1) {
    return {
      valid: false,
      reason: hasSausage
        ? 'Choose at least 1 vegetable topping along with your sausage.'
        : 'Choose at least 1 vegetable topping to submit your pizza.',
      jaReason: hasSausage
        ? 'ソーセージといっしょに、やさいも 1つ いじょう えらんでね！'
        : 'やさいを 1つ いじょう えらんでね！',
      requiredCount: 0,
      maxRequiredCount: PIZZA_VEGETABLES.length,
      hasOptionalExtra: hasSausage,
    };
  }

  return {
    valid: true,
    reason: null,
    jaReason: null,
    requiredCount: vegCount,
    maxRequiredCount: PIZZA_VEGETABLES.length,
    hasOptionalExtra: hasSausage,
  };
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

/**
 * Generates a Solo Intro English classroom presentation script modeled on Let's Try! 2 Unit 7.
 */
export function buildPresentationScript(
  dish: DishType,
  selected: readonly ToppingId[],
  studentName?: string
): string {
  const catalog = getCatalogForDish(dish);
  const names = selected
    .map((id) => catalog.find((item) => item.id === id)?.spokenName)
    .filter((name): name is string => Boolean(name));

  const trimmedName = studentName?.trim();
  const greeting = trimmedName ? `Hi, I'm ${trimmedName}. ` : 'Hello! ';

  if (dish === 'parfait') {
    const allItems = [...names, 'vanilla ice cream'];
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
  studentName?: string
): ScriptSegment[] {
  const catalog = getCatalogForDish(dish);
  const names = selected
    .map((id) => catalog.find((item) => item.id === id)?.spokenName)
    .filter((name): name is string => Boolean(name));

  const trimmedName = studentName?.trim();
  const greeting = trimmedName ? `Hi, I'm ${trimmedName}.` : 'Hello!';

  if (dish === 'parfait') {
    const allItems = [...names, 'vanilla ice cream'];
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
  selected: readonly ToppingId[]
): ScriptSegment[] {
  const catalog = getCatalogForDish(dish);
  const names = selected
    .map((id) => catalog.find((item) => item.id === id)?.spokenName)
    .filter((name): name is string => Boolean(name));

  const dishWord = dish === 'parfait' ? 'parfait' : 'pizza';
  const itemPhrase =
    dish === 'parfait'
      ? formatEnglishList([...names, 'vanilla ice cream'])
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
      highlightWords: dish === 'parfait' ? [...names, 'vanilla ice cream'] : names,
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
