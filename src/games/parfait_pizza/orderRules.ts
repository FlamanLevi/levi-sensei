export type DishType = 'parfait' | 'pizza' | 'burger';
export type DishAllowMode = 'both' | 'parfait' | 'pizza' | 'burger';
export type ScriptStyle = 'intro' | 'qa';

export const MIN_PARFAIT_SCOOPS = 1;
export const MAX_PARFAIT_SCOOPS = 3;
export const MAX_PARFAIT_TOPPINGS = 9;
export const MAX_PIZZA_TOPPINGS = 20;
export const MAX_BURGER_PATTIES = 3;
export const MAX_BURGER_SAUCES = 2;

export function getMaxToppingsForDish(dish: DishType): number {
  if (dish === 'parfait') return MAX_PARFAIT_TOPPINGS;
  if (dish === 'pizza') return MAX_PIZZA_TOPPINGS;
  return 12;
}

export type BurgerProteinId = 'beef' | 'chicken' | 'fish' | 'veggie';
export type BurgerExtraId = 'cheese' | 'bacon' | 'egg';
export type BurgerVeggieId =
  | 'lettuce'
  | 'tomato'
  | 'onion'
  | 'pickles'
  | 'avocado'
  | 'jalapeno';
export type BurgerSauceId = 'ketchup' | 'mustard' | 'mayo' | 'teriyaki' | 'bbq';
export type BurgerSideId =
  | 'fries'
  | 'onion_rings'
  | 'nuggets'
  | 'salad'
  | 'hash_brown'
  | 'corn_soup';
export type BurgerDrinkId =
  | 'cola'
  | 'ginger_ale'
  | 'melon_soda'
  | 'ramune'
  | 'orange_juice'
  | 'iced_tea';

export interface BurgerConfig {
  protein: BurgerProteinId;
  pattyCount: 1 | 2 | 3;
  extras: BurgerExtraId[];
  veggies: BurgerVeggieId[];
  sauces: BurgerSauceId[];
  side: BurgerSideId | null;
  drink: BurgerDrinkId | null;
}

export const DEFAULT_BURGER_CONFIG: BurgerConfig = {
  protein: 'beef',
  pattyCount: 1,
  extras: [],
  veggies: [],
  sauces: [],
  side: null,
  drink: null,
};

export interface BurgerOptionDef<TId extends string = string> {
  id: TId;
  label: string;
  jaLabel: string;
  spokenName: string;
  emoji: string;
  swatch: string;
  accentSwatch: string;
  colorHex: number;
}

export const BURGER_PROTEINS: readonly BurgerOptionDef<BurgerProteinId>[] = [
  {
    id: 'beef',
    label: 'Beef',
    jaLabel: 'ビーフ',
    spokenName: 'beef',
    emoji: '🥩',
    swatch: '#6B341C',
    accentSwatch: '#3B180A',
    colorHex: 0x6b341c,
  },
  {
    id: 'chicken',
    label: 'Chicken',
    jaLabel: 'チキン',
    spokenName: 'chicken',
    emoji: '🍗',
    swatch: '#D88D38',
    accentSwatch: '#A65B18',
    colorHex: 0xd88d38,
  },
  {
    id: 'fish',
    label: 'Fish',
    jaLabel: 'フィッシュ',
    spokenName: 'fish',
    emoji: '🐟',
    swatch: '#E8A846',
    accentSwatch: '#F7E7C4',
    colorHex: 0xe8a846,
  },
  {
    id: 'veggie',
    label: 'Veggie',
    jaLabel: 'ベジタブル',
    spokenName: 'veggie',
    emoji: '🥬',
    swatch: '#5B7E3C',
    accentSwatch: '#8C6232',
    colorHex: 0x5b7e3c,
  },
] as const;

export const BURGER_EXTRAS: readonly BurgerOptionDef<BurgerExtraId>[] = [
  {
    id: 'cheese',
    label: 'Cheddar Cheese',
    jaLabel: 'チェダーチーズ',
    spokenName: 'cheddar cheese',
    emoji: '🧀',
    swatch: '#F7B728',
    accentSwatch: '#DC860E',
    colorHex: 0xf7b728,
  },
  {
    id: 'bacon',
    label: 'Bacon',
    jaLabel: 'ベーコン',
    spokenName: 'bacon',
    emoji: '🥓',
    swatch: '#A43222',
    accentSwatch: '#F2C1A4',
    colorHex: 0xa43222,
  },
  {
    id: 'egg',
    label: 'Fried Egg',
    jaLabel: '目玉焼き',
    spokenName: 'a fried egg',
    emoji: '🍳',
    swatch: '#FFF9EC',
    accentSwatch: '#F7A918',
    colorHex: 0xf7a918,
  },
] as const;

export const BURGER_VEGGIES: readonly BurgerOptionDef<BurgerVeggieId>[] = [
  {
    id: 'lettuce',
    label: 'Lettuce',
    jaLabel: 'レタス',
    spokenName: 'lettuce',
    emoji: '🥬',
    swatch: '#6BBF45',
    accentSwatch: '#C6E99C',
    colorHex: 0x6bbf45,
  },
  {
    id: 'tomato',
    label: 'Tomato',
    jaLabel: 'トマト',
    spokenName: 'tomato',
    emoji: '🍅',
    swatch: '#DC3424',
    accentSwatch: '#F6A078',
    colorHex: 0xdc3424,
  },
  {
    id: 'onion',
    label: 'Onion',
    jaLabel: 'オニオン',
    spokenName: 'onions',
    emoji: '🧅',
    swatch: '#A3488A',
    accentSwatch: '#F4E5F0',
    colorHex: 0xa3488a,
  },
  {
    id: 'pickles',
    label: 'Pickles',
    jaLabel: 'ピクルス',
    spokenName: 'pickles',
    emoji: '🥒',
    swatch: '#4C8E38',
    accentSwatch: '#A6D678',
    colorHex: 0x4c8e38,
  },
  {
    id: 'avocado',
    label: 'Avocado',
    jaLabel: 'アボカド',
    spokenName: 'avocado',
    emoji: '🥑',
    swatch: '#8EC449',
    accentSwatch: '#3A6321',
    colorHex: 0x8ec449,
  },
  {
    id: 'jalapeno',
    label: 'Jalapeño',
    jaLabel: 'ハラペーニョ',
    spokenName: 'jalapenos',
    emoji: '🌶️',
    swatch: '#2D8A38',
    accentSwatch: '#D4E47C',
    colorHex: 0x2d8a38,
  },
] as const;

export const BURGER_SAUCES: readonly BurgerOptionDef<BurgerSauceId>[] = [
  {
    id: 'ketchup',
    label: 'Ketchup',
    jaLabel: 'ケチャップ',
    spokenName: 'ketchup',
    emoji: '🍅',
    swatch: '#C9241B',
    accentSwatch: '#8C120B',
    colorHex: 0xc9241b,
  },
  {
    id: 'mustard',
    label: 'Mustard',
    jaLabel: 'マスタード',
    spokenName: 'mustard',
    emoji: '🟡',
    swatch: '#EAB81C',
    accentSwatch: '#B8860B',
    colorHex: 0xeab81c,
  },
  {
    id: 'mayo',
    label: 'Mayo',
    jaLabel: 'マヨネーズ',
    spokenName: 'mayonnaise',
    emoji: '🤍',
    swatch: '#FFF6D8',
    accentSwatch: '#E6D6A6',
    colorHex: 0xfff6d8,
  },
  {
    id: 'teriyaki',
    label: 'Teriyaki',
    jaLabel: 'てりやき',
    spokenName: 'teriyaki sauce',
    emoji: '🍯',
    swatch: '#4A200C',
    accentSwatch: '#8B4513',
    colorHex: 0x4a200c,
  },
  {
    id: 'bbq',
    label: 'BBQ',
    jaLabel: 'バーベキュー',
    spokenName: 'barbecue sauce',
    emoji: '🔥',
    swatch: '#6E2614',
    accentSwatch: '#A8421E',
    colorHex: 0x6e2614,
  },
] as const;

export const BURGER_SIDES: readonly BurgerOptionDef<BurgerSideId>[] = [
  {
    id: 'fries',
    label: 'French Fries',
    jaLabel: 'ポテト',
    spokenName: 'french fries',
    emoji: '🍟',
    swatch: '#F4C132',
    accentSwatch: '#D12626',
    colorHex: 0xf4c132,
  },
  {
    id: 'onion_rings',
    label: 'Onion Rings',
    jaLabel: 'オニオンリング',
    spokenName: 'onion rings',
    emoji: '🧅',
    swatch: '#D98C2B',
    accentSwatch: '#8F4D10',
    colorHex: 0xd98c2b,
  },
  {
    id: 'nuggets',
    label: 'Nuggets',
    jaLabel: 'ナゲット',
    spokenName: 'chicken nuggets',
    emoji: '🍗',
    swatch: '#DA9236',
    accentSwatch: '#9E5B16',
    colorHex: 0xda9236,
  },
  {
    id: 'salad',
    label: 'Salad',
    jaLabel: 'サラダ',
    spokenName: 'a salad',
    emoji: '🥗',
    swatch: '#69B846',
    accentSwatch: '#DF3C2B',
    colorHex: 0x69b846,
  },
  {
    id: 'hash_brown',
    label: 'Hash Brown',
    jaLabel: 'ハッシュポテト',
    spokenName: 'a hash brown',
    emoji: '🥔',
    swatch: '#D89634',
    accentSwatch: '#F2CA78',
    colorHex: 0xd89634,
  },
  {
    id: 'corn_soup',
    label: 'Corn Soup',
    jaLabel: 'コーンスープ',
    spokenName: 'corn soup',
    emoji: '🥣',
    swatch: '#F7D45E',
    accentSwatch: '#E8A81E',
    colorHex: 0xf7d45e,
  },
] as const;

export const BURGER_DRINKS: readonly BurgerOptionDef<BurgerDrinkId>[] = [
  {
    id: 'cola',
    label: 'Cola',
    jaLabel: 'コーラ',
    spokenName: 'cola',
    emoji: '🥤',
    swatch: '#3B1A0D',
    accentSwatch: '#D12626',
    colorHex: 0x3b1a0d,
  },
  {
    id: 'ginger_ale',
    label: 'Ginger Ale',
    jaLabel: 'ジンジャーエール',
    spokenName: 'ginger ale',
    emoji: '🥂',
    swatch: '#E8B84B',
    accentSwatch: '#FFF3C4',
    colorHex: 0xe8b84b,
  },
  {
    id: 'melon_soda',
    label: 'Melon Soda',
    jaLabel: 'メロンソーダ',
    spokenName: 'melon soda',
    emoji: '🍈',
    swatch: '#2ED159',
    accentSwatch: '#A7F5BA',
    colorHex: 0x2ed159,
  },
  {
    id: 'ramune',
    label: 'Ramune',
    jaLabel: 'ラムネ',
    spokenName: 'ramune',
    emoji: '🫧',
    swatch: '#7AD7F2',
    accentSwatch: '#2B8FC2',
    colorHex: 0x7ad7f2,
  },
  {
    id: 'orange_juice',
    label: 'Orange Juice',
    jaLabel: 'オレンジジュース',
    spokenName: 'orange juice',
    emoji: '🍊',
    swatch: '#F78A1E',
    accentSwatch: '#FFD068',
    colorHex: 0xf78a1e,
  },
  {
    id: 'iced_tea',
    label: 'Iced Tea',
    jaLabel: 'アイスティー',
    spokenName: 'iced tea',
    emoji: '🧋',
    swatch: '#A8521E',
    accentSwatch: '#F2C66D',
    colorHex: 0xa8521e,
  },
] as const;

export function getBurgerProteinDef(id: BurgerProteinId): BurgerOptionDef<BurgerProteinId> {
  return BURGER_PROTEINS.find((p) => p.id === id) || BURGER_PROTEINS[0];
}
export function getBurgerExtraDef(id: BurgerExtraId): BurgerOptionDef<BurgerExtraId> | undefined {
  return BURGER_EXTRAS.find((e) => e.id === id);
}
export function getBurgerVeggieDef(
  id: BurgerVeggieId
): BurgerOptionDef<BurgerVeggieId> | undefined {
  return BURGER_VEGGIES.find((v) => v.id === id);
}
export function getBurgerSauceDef(id: BurgerSauceId): BurgerOptionDef<BurgerSauceId> | undefined {
  return BURGER_SAUCES.find((s) => s.id === id);
}
export function getBurgerSideDef(id: BurgerSideId): BurgerOptionDef<BurgerSideId> | undefined {
  return BURGER_SIDES.find((s) => s.id === id);
}
export function getBurgerDrinkDef(id: BurgerDrinkId): BurgerOptionDef<BurgerDrinkId> | undefined {
  return BURGER_DRINKS.find((d) => d.id === id);
}

export function normalizeBurgerConfig(cfg?: Partial<BurgerConfig> | null): BurgerConfig {
  const protein: BurgerProteinId =
    cfg?.protein && BURGER_PROTEINS.some((p) => p.id === cfg.protein) ? cfg.protein : 'beef';
  const rawCount = cfg?.pattyCount ?? 1;
  const pattyCount = (rawCount === 2 ? 2 : rawCount === 3 ? 3 : 1) as 1 | 2 | 3;
  const extras = Array.isArray(cfg?.extras)
    ? cfg.extras.filter((e): e is BurgerExtraId => BURGER_EXTRAS.some((d) => d.id === e))
    : [];
  const veggies = Array.isArray(cfg?.veggies)
    ? cfg.veggies.filter((v): v is BurgerVeggieId => BURGER_VEGGIES.some((d) => d.id === v))
    : [];
  const sauces = Array.isArray(cfg?.sauces)
    ? cfg.sauces
        .filter((s): s is BurgerSauceId => BURGER_SAUCES.some((d) => d.id === s))
        .slice(0, MAX_BURGER_SAUCES)
    : [];
  const side =
    cfg?.side && BURGER_SIDES.some((s) => s.id === cfg.side) ? cfg.side : null;
  const drink =
    cfg?.drink && BURGER_DRINKS.some((d) => d.id === cfg.drink) ? cfg.drink : null;

  return { protein, pattyCount, extras, veggies, sauces, side, drink };
}

export function formatBurgerHeadline(cfg: BurgerConfig): string {
  const sizeWord = cfg.pattyCount === 3 ? 'triple ' : cfg.pattyCount === 2 ? 'double ' : '';
  const proteinDef = getBurgerProteinDef(cfg.protein);
  const hasCheese = cfg.extras.includes('cheese');
  const hasTeriyaki = cfg.sauces.includes('teriyaki');
  if (hasTeriyaki && (cfg.protein === 'beef' || cfg.protein === 'chicken')) {
    return `a ${sizeWord}teriyaki ${proteinDef.spokenName} burger`;
  }
  if (hasCheese && cfg.protein === 'beef') {
    return `a ${sizeWord}cheeseburger`;
  }
  return `a ${sizeWord}${proteinDef.spokenName} burger`;
}

export function generateDemoBurgerConfig(seat: number): BurgerConfig {
  const proteins: BurgerProteinId[] = ['beef', 'chicken', 'fish', 'veggie'];
  const protein = proteins[seat % proteins.length];
  const pattyCount = (seat % 5 === 0 ? 3 : seat % 2 === 0 ? 2 : 1) as 1 | 2 | 3;
  const extras: BurgerExtraId[] = [];
  if (seat % 2 === 0 || seat % 3 === 0) extras.push('cheese');
  if (seat % 3 === 1 && protein !== 'veggie' && protein !== 'fish') extras.push('bacon');
  if (seat % 4 === 0) extras.push('egg');

  const vegPool: BurgerVeggieId[] = ['lettuce', 'tomato', 'onion', 'pickles', 'avocado', 'jalapeno'];
  const veggies: BurgerVeggieId[] = [vegPool[seat % vegPool.length]];
  const v2 = vegPool[(seat + 1) % vegPool.length];
  if (!veggies.includes(v2)) veggies.push(v2);
  if (seat % 3 === 0) {
    const v3 = vegPool[(seat + 3) % vegPool.length];
    if (!veggies.includes(v3)) veggies.push(v3);
  }

  const saucePool: BurgerSauceId[] = ['ketchup', 'mustard', 'mayo', 'teriyaki', 'bbq'];
  const sauces: BurgerSauceId[] = [saucePool[seat % saucePool.length]];
  if (seat % 2 === 0) {
    const s2 = saucePool[(seat + 2) % saucePool.length];
    if (!sauces.includes(s2)) sauces.push(s2);
  }

  const sides: Array<BurgerSideId | null> = [
    'fries',
    'onion_rings',
    'nuggets',
    'salad',
    'hash_brown',
    'corn_soup',
    null,
  ];
  const drinks: Array<BurgerDrinkId | null> = [
    'cola',
    'melon_soda',
    'ramune',
    'orange_juice',
    'ginger_ale',
    'iced_tea',
    null,
  ];

  return {
    protein,
    pattyCount,
    extras,
    veggies,
    sauces,
    side: sides[seat % sides.length],
    drink: drinks[(seat * 2) % drinks.length],
  };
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
  burger: {
    title: 'Original Burger Meal',
    jaTitle: 'オリジナル・バーガーセット',
    baseLabel: 'Toasted sesame bun + custom patty',
    jaBaseLabel: 'ごまバンズ＋えらべるパティ',
    baseItems: ['Toasted sesame bun'],
    requirementHint: 'Choose your patty, toppings, and optional side & drink!',
    jaRequirementHint: 'パティ・トッピング・サイドとドリンクをえらぼう！',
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
  if (dish === 'burger') {
    return {
      valid: true,
      reason: null,
      jaReason: null,
      requiredCount: 1,
      maxRequiredCount: 12,
      hasOptionalExtra: false,
    };
  }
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

export function buildBurgerSpokenOrderPhrase(cfg?: BurgerConfig | null): {
  sentencePhrase: string;
  highlightWords: string[];
} {
  const norm = normalizeBurgerConfig(cfg);
  const headline = formatBurgerHeadline(norm);
  const hasTeriyakiInTitle =
    norm.sauces.includes('teriyaki') && (norm.protein === 'beef' || norm.protein === 'chicken');
  const hasCheeseInTitle = norm.extras.includes('cheese') && norm.protein === 'beef';

  const insideItems: string[] = [];
  for (const ex of norm.extras) {
    if (ex === 'cheese' && hasCheeseInTitle) continue;
    const def = getBurgerExtraDef(ex);
    if (def) insideItems.push(def.spokenName);
  }
  for (const v of norm.veggies) {
    const def = getBurgerVeggieDef(v);
    if (def) insideItems.push(def.spokenName);
  }
  for (const s of norm.sauces) {
    if (s === 'teriyaki' && hasTeriyakiInTitle) continue;
    const def = getBurgerSauceDef(s);
    if (def) insideItems.push(def.spokenName);
  }

  const burgerPhrase =
    insideItems.length > 0 ? `${headline} with ${formatEnglishList(insideItems)}` : headline;

  const comboParts: string[] = [burgerPhrase];
  const highlights: string[] = [headline, ...insideItems];

  if (norm.side) {
    const sideDef = getBurgerSideDef(norm.side);
    if (sideDef) {
      comboParts.push(sideDef.spokenName);
      highlights.push(sideDef.spokenName);
    }
  }
  if (norm.drink) {
    const drinkDef = getBurgerDrinkDef(norm.drink);
    if (drinkDef) {
      comboParts.push(drinkDef.spokenName);
      highlights.push(drinkDef.spokenName);
    }
  }

  return {
    sentencePhrase: formatEnglishList(comboParts),
    highlightWords: highlights,
  };
}

/**
 * Generates a Solo Intro English classroom presentation script modeled on Let's Try! 2 Unit 7 / Here We Go! 5.
 */
export function buildPresentationScript(
  dish: DishType,
  selected: readonly ToppingId[],
  studentName?: string,
  iceCreamFlavors?: readonly IceCreamFlavorId[],
  burgerConfig?: BurgerConfig | null
): string {
  const names = buildSpokenGroupedList(dish, selected);
  const trimmedName = studentName?.trim();
  const greeting = trimmedName ? `Hi, I'm ${trimmedName}. ` : 'Hello! ';

  if (dish === 'parfait') {
    const iceCreamPhrases = formatSpokenIceCreamList(iceCreamFlavors);
    const allItems = [...names, ...iceCreamPhrases];
    return `${greeting}Here is my original parfait! I want ${formatEnglishList(allItems)}, please. I like my parfait!`;
  }

  if (dish === 'burger') {
    const { sentencePhrase } = buildBurgerSpokenOrderPhrase(burgerConfig);
    return `${greeting}Here is my original burger meal! I want ${sentencePhrase}, please. I like my burger!`;
  }

  const pizzaList = formatEnglishList(names);
  return `${greeting}This is my original pizza! It has tomato sauce and mozzarella cheese, and I want ${pizzaList}, please. I like my pizza!`;
}

/**
 * Breaks the Solo Intro script into clean scannable presentation lines for Grade 4-5 iPads.
 */
export function buildIntroScriptLines(
  dish: DishType,
  selected: readonly ToppingId[],
  studentName?: string,
  iceCreamFlavors?: readonly IceCreamFlavorId[],
  burgerConfig?: BurgerConfig | null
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

  if (dish === 'burger') {
    const { sentencePhrase, highlightWords } = buildBurgerSpokenOrderPhrase(burgerConfig);
    return [
      {
        speaker: 'STUDENT',
        speakerLabelEn: 'Greeting',
        speakerLabelJa: 'あいさつ',
        text: `${greeting} Here is my original burger meal!`,
      },
      {
        speaker: 'STUDENT',
        speakerLabelEn: 'My Order',
        speakerLabelJa: 'ちゅうもん',
        text: `I want ${sentencePhrase}, please.`,
        highlightWords,
      },
      {
        speaker: 'STUDENT',
        speakerLabelEn: 'Closing',
        speakerLabelJa: 'しめくくり',
        text: 'I like my burger! Thank you!',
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
 * Generates Let's Try! 2 Unit 7 / Here We Go! 5 Shopkeeper Q&A dialogue lines.
 */
export function buildQaScriptLines(
  dish: DishType,
  selected: readonly ToppingId[],
  iceCreamFlavors?: readonly IceCreamFlavorId[],
  burgerConfig?: BurgerConfig | null
): ScriptSegment[] {
  const names = buildSpokenGroupedList(dish, selected);
  const dishWord =
    dish === 'parfait' ? 'parfait' : dish === 'burger' ? 'burger meal' : 'pizza';

  if (dish === 'burger') {
    const { sentencePhrase, highlightWords } = buildBurgerSpokenOrderPhrase(burgerConfig);
    return [
      {
        speaker: 'CLASS',
        speakerLabelEn: 'Teacher / Class',
        speakerLabelJa: '先生・みんな',
        text: 'What would you like?',
      },
      {
        speaker: 'STUDENT',
        speakerLabelEn: 'You',
        speakerLabelJa: 'あなた',
        text: `I'd like ${sentencePhrase}, please!`,
        highlightWords,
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
