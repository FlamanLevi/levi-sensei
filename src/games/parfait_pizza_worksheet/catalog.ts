import { PARFAIT_ICE_CREAM_FLAVORS } from '@/games/parfait_pizza/orderRules';
import type { WorksheetIceCreamItem, WorksheetIngredientItem } from './types';

/**
 * 9 Parfait Fruits matching PARFAIT_FRUITS in src/games/parfait_pizza/orderRules.ts
 * with official Let's Try! 2 Unit 7 full-color textbook artwork (*_1_c.webp).
 *
 * Label formatting rule:
 * - Regular plurals append "(s)" (e.g., "melon(s)", "apple(s)", "kiwi fruit(s)").
 * - Irregular / -es / -ies plurals display singular on line 1 and plural on line 2
 *   (e.g., "strawberry" / "strawberries", "peach" / "peaches", "cherry" / "cherries").
 */
export const WORKSHEET_PARFAIT_FRUITS: readonly WorksheetIngredientItem[] = [
  {
    id: 'melons',
    dish: 'parfait',
    labelLine1: 'melon(s)',
    imageUrl: '/media/images/letstry2_u7_melon_1_c.webp?v=esrgan',
    fallbackEmoji: '🍈',
    accentHex: '#65A30D',
  },
  {
    id: 'peaches',
    dish: 'parfait',
    labelLine1: 'peach',
    labelLine2: '(peaches)',
    imageUrl: '/media/images/letstry2_u7_peach_1_c.webp?v=esrgan',
    fallbackEmoji: '🍑',
    accentHex: '#F97316',
  },
  {
    id: 'bananas',
    dish: 'parfait',
    labelLine1: 'banana(s)',
    imageUrl: '/media/images/letstry2_u7_banana_1_c.webp?v=esrgan',
    fallbackEmoji: '🍌',
    accentHex: '#CA8A04',
  },
  {
    id: 'apples',
    dish: 'parfait',
    labelLine1: 'apple(s)',
    imageUrl: '/media/images/letstry2_u7_apple_1_c.webp?v=esrgan',
    fallbackEmoji: '🍎',
    accentHex: '#DC2626',
  },
  {
    id: 'pineapples',
    dish: 'parfait',
    labelLine1: 'pineapple(s)',
    imageUrl: '/media/images/letstry2_u7_pineapple_1_c.webp?v=esrgan',
    fallbackEmoji: '🍍',
    accentHex: '#D97706',
  },
  {
    id: 'cherries',
    dish: 'parfait',
    labelLine1: 'cherry',
    labelLine2: '(cherries)',
    imageUrl: '/media/images/letstry2_u7_cherry_1_c.webp?v=esrgan',
    fallbackEmoji: '🍒',
    accentHex: '#BE123C',
  },
  {
    id: 'strawberries',
    dish: 'parfait',
    labelLine1: 'strawberry',
    labelLine2: '(strawberries)',
    imageUrl: '/media/images/letstry2_u7_strawberry_1_c.webp?v=esrgan',
    fallbackEmoji: '🍓',
    accentHex: '#E11D48',
  },
  {
    id: 'oranges',
    dish: 'parfait',
    labelLine1: 'orange(s)',
    imageUrl: '/media/images/letstry2_u7_orange_1_c.webp?v=esrgan',
    fallbackEmoji: '🍊',
    accentHex: '#EA580C',
  },
  {
    id: 'kiwis',
    dish: 'parfait',
    labelLine1: 'kiwi fruit(s)',
    imageUrl: '/media/images/letstry2_u7_kiwi_fruit_1_c.webp?v=esrgan',
    fallbackEmoji: '🥝',
    accentHex: '#16A34A',
  },
] as const;

/**
 * 9 Pizza Vegetables + Sausage matching ALL_PIZZA_TOPPINGS in src/games/parfait_pizza/orderRules.ts
 * with official Let's Try! 2 Unit 7 full-color textbook artwork (*_1_c.webp).
 * Uncountable nouns ("cabbage", "corn") omit "(s)".
 */
export const WORKSHEET_PIZZA_TOPPINGS: readonly WorksheetIngredientItem[] = [
  {
    id: 'onions',
    dish: 'pizza',
    labelLine1: 'onion(s)',
    imageUrl: '/media/images/letstry2_u7_onion_1_c.webp?v=esrgan',
    fallbackEmoji: '🧅',
    accentHex: '#9333EA',
  },
  {
    id: 'mushrooms',
    dish: 'pizza',
    labelLine1: 'mushroom(s)',
    imageUrl: '/media/images/letstry2_u7_mushroom_1_c.webp?v=esrgan',
    fallbackEmoji: '🍄',
    accentHex: '#92400E',
  },
  {
    id: 'green_peppers',
    dish: 'pizza',
    labelLine1: 'green pepper(s)',
    imageUrl: '/media/images/letstry2_u7_green_pepper_1_c.webp?v=esrgan',
    fallbackEmoji: '🫑',
    accentHex: '#15803D',
  },
  {
    id: 'tomatoes',
    dish: 'pizza',
    labelLine1: 'tomato',
    labelLine2: '(tomatoes)',
    imageUrl: '/media/images/letstry2_u7_tomato_1_c.webp?v=esrgan',
    fallbackEmoji: '🍅',
    accentHex: '#DC2626',
  },
  {
    id: 'cabbage',
    dish: 'pizza',
    labelLine1: 'cabbage',
    imageUrl: '/media/images/letstry2_u7_cabbage_1_c.webp?v=esrgan',
    fallbackEmoji: '🥬',
    accentHex: '#65A30D',
  },
  {
    id: 'corn',
    dish: 'pizza',
    labelLine1: 'corn',
    imageUrl: '/media/images/letstry2_u7_corn_1_c.webp?v=esrgan',
    fallbackEmoji: '🌽',
    accentHex: '#CA8A04',
  },
  {
    id: 'carrots',
    dish: 'pizza',
    labelLine1: 'carrot(s)',
    imageUrl: '/media/images/letstry2_u7_carrot_1_c.webp?v=esrgan',
    fallbackEmoji: '🥕',
    accentHex: '#EA580C',
  },
  {
    id: 'cucumbers',
    dish: 'pizza',
    labelLine1: 'cucumber(s)',
    imageUrl: '/media/images/letstry2_u7_cucumber_1_c.webp?v=esrgan',
    fallbackEmoji: '🥒',
    accentHex: '#16A34A',
  },
  {
    id: 'potatoes',
    dish: 'pizza',
    labelLine1: 'potato',
    labelLine2: '(potatoes)',
    imageUrl: '/media/images/letstry2_u7_potato_1_c.webp?v=esrgan',
    fallbackEmoji: '🥔',
    accentHex: '#B45309',
  },
  {
    id: 'sausage',
    dish: 'pizza',
    labelLine1: 'sausage(s)',
    imageUrl: '/media/images/letstry2_u7_sausage_1_c.webp?v=esrgan',
    fallbackEmoji: '🌭',
    accentHex: '#B91C1C',
  },
] as const;

/**
 * 10 Ice Cream Scoop Flavors matching PARFAIT_ICE_CREAM_FLAVORS in orderRules.ts.
 * Ordered so the 10 pills balance evenly across 2 crisp horizontal rows on A4 landscape.
 */
const BALANCED_FLAVOR_ORDER = [
  'vanilla',
  'chocolate',
  'mango',
  'soda',
  'cookies_cream',
  'strawberry',
  'matcha',
  'choco_mint',
  'blueberry',
  'caramel',
] as const;

export const WORKSHEET_ICE_CREAM_FLAVORS: readonly WorksheetIceCreamItem[] =
  BALANCED_FLAVOR_ORDER.map((id) => {
    const f = PARFAIT_ICE_CREAM_FLAVORS.find((item) => item.id === id) || PARFAIT_ICE_CREAM_FLAVORS[0];
    return {
      id: f.id,
      label: f.id === 'cookies_cream' ? 'cookies & cream' : f.label.toLowerCase(),
      swatch: f.swatch,
      accentSwatch: f.accentSwatch,
    };
  });
