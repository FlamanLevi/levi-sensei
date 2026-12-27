import {
  AVATAR_CATEGORIES,
  FLAG_REGIONS,
  calculateLevel,
  getRandomAvatarEmoji,
  type PaintFinishId,
  type StudentProfile,
} from '@/types/roster';
import { SHOP_ITEMS } from '@/services/shopCatalog';
import { KART_THEMES, type KartThemeId } from '@/games/suzuka_grand_prix/kartPresets';
import { CC0_VEHICLE_PACKS } from '@/games/asset_catalog/cc0VehicleManifest';
import { CC0_AIRCRAFT_PACKS } from '@/games/asset_catalog/cc0AircraftManifest';

export const VIP_SHOWROOM_MIN_LEVEL = 5;
export const VIP_SHOWROOM_MIN_XP = 1800;

export function isVipShowroomUnlocked(profile?: StudentProfile | null): boolean {
  if (!profile) return false;
  if (profile.attendanceNumber === 0 && !profile.isGuest) return true;
  return calculateLevel(profile.xp || 0).level >= VIP_SHOWROOM_MIN_LEVEL;
}

export type RewardRarity = 'common' | 'rare' | 'super_rare' | 'ultra_rare';
export type CapsuleVisualStyle = 'standard' | 'chrome_silver' | 'gold_foil' | 'rainbow_pearl';
export type RewardItemType =
  | 'avatar'
  | 'flag'
  | 'aura'
  | 'title'
  | 'kart_body'
  | 'aircraft_body'
  | 'kart_paint'
  | 'kart_plate'
  | 'kart_rim';
export type GachaWingId = 'flags' | 'avatars' | 'tomica' | 'garage' | 'vip' | 'showroom';

export interface RewardItem {
  id: string;
  type: RewardItemType;
  machineId: string;
  nameEn: string;
  nameJa: string;
  descriptionEn?: string;
  descriptionJa?: string;
  icon: string;
  rarity: RewardRarity;
  capsuleStyle: CapsuleVisualStyle;
  /** Primary identifier persisted into StudentInventory for this reward type. */
  payload: string;
  /** Extra metadata for rich UI previews (flagCode, paintId, finish, hex swatches, etc.). */
  flagCode?: string;
  paintId?: string;
  finish?: PaintFinishId;
  swatchHex?: string;
  accentHex?: string;
  rimHex?: string;
}

export interface GachaMachineDef {
  id: string;
  wingId: GachaWingId;
  nameEn: string;
  nameJa: string;
  shortEn: string;
  shortJa: string;
  icon: string;
  costGold: number;
  cabinetStyle: 'modern' | 'retro';
  accentHex: number;
  accentBg: string;
  badgeColor: string;
  isWildcardAllPool?: boolean;
  requiredLevel?: number;
}

export interface GachaWingDef {
  id: GachaWingId;
  nameEn: string;
  nameJa: string;
  icon: string;
  accentBg: string;
  descriptionEn: string;
  descriptionJa: string;
  requiredLevel?: number;
}

// =============================================================================
// DAY-1 STARTER KIT CONSTANTS (Always owned, even after a full Winter Break reset)
// =============================================================================
export const STARTER_KART_BODY = 'formula_kart';
export const STARTER_KART_PAINT_ID = 'RED_COMET';
export const STARTER_KART_FINISH: PaintFinishId = 'gloss';
export const STARTER_KART_PAINT_KEY = `${STARTER_KART_PAINT_ID}:${STARTER_KART_FINISH}`;
export const STARTER_KART_PLATE = 'racing_white';
export const STARTER_KART_RIM = 'classic_5spoke';

export function getStarterAvatarsForSeat(attendanceNumber?: number | null): string[] {
  if (typeof attendanceNumber !== 'number' || attendanceNumber <= 0) {
    return ['🐼', '🇯🇵'];
  }
  const seatAvatar = getRandomAvatarEmoji(attendanceNumber);
  return seatAvatar === '🇯🇵' ? ['🇯🇵'] : [seatAvatar, '🇯🇵'];
}

export const TOMICA_STARTER_BODY: RewardItem = {
  id: 'kart_body_formula_kart',
  type: 'kart_body',
  machineId: 'tomica_racers',
  nameEn: 'Formula Kart (Starter)',
  nameJa: 'フォーミュラカート（初期）',
  descriptionEn: 'Balanced open-wheel racer included with every seat.',
  descriptionJa: 'みんな最初から持っている王道オープンホイールカート！',
  icon: '🏎️',
  rarity: 'common',
  capsuleStyle: 'standard',
  payload: STARTER_KART_BODY,
};

export const STARTER_AIRCRAFT_ID = 'JET';

export const STARTER_AIRCRAFT_ITEMS: RewardItem[] = [
  {
    id: 'aircraft_body_JET',
    type: 'aircraft_body',
    machineId: 'vip_sky_jets',
    nameEn: 'Sports Jet (Starter)',
    nameJa: 'ジェット機（初期）',
    descriptionEn: 'Twin-tail sports jet included with every seat.',
    descriptionJa: 'みんな最初から持っているスピードジェット機！',
    icon: '✈️',
    rarity: 'common',
    capsuleStyle: 'standard',
    payload: 'JET',
  },
  {
    id: 'aircraft_body_PROP',
    type: 'aircraft_body',
    machineId: 'vip_sky_civilian',
    nameEn: 'Prop Plane (Starter)',
    nameJa: 'プロペラ機（初期）',
    descriptionEn: 'Agile aerobatic monoplane included with every seat.',
    descriptionJa: 'みんな最初から持っているアクロバットプロペラ機！',
    icon: '🛩️',
    rarity: 'common',
    capsuleStyle: 'standard',
    payload: 'PROP',
  },
  {
    id: 'aircraft_body_PAPER',
    type: 'aircraft_body',
    machineId: 'vip_sky_kenney',
    nameEn: 'Paper Plane (Starter)',
    nameJa: '紙ひこうき（初期）',
    descriptionEn: 'Crisp folded origami glider included with every seat.',
    descriptionJa: 'みんな最初から持っているおりがみ紙ひこうき！',
    icon: '📄',
    rarity: 'common',
    capsuleStyle: 'standard',
    payload: 'PAPER',
  },
];

export const STARTER_PLATE_ITEM: RewardItem = {
  id: 'kart_plate_racing_white',
  type: 'kart_plate',
  machineId: 'garage_plates',
  nameEn: 'Racing White (Starter)',
  nameJa: 'レーシングホワイト（初期）',
  descriptionEn: 'Clean white championship number plate.',
  descriptionJa: 'シンプルな白ベースの基本ナンバープレート。',
  icon: '🪪',
  rarity: 'common',
  capsuleStyle: 'standard',
  payload: STARTER_KART_PLATE,
  swatchHex: '#f8fafc',
  accentHex: '#1e293b',
};

export const STARTER_RIM_ITEM: RewardItem = {
  id: 'kart_rim_classic_5spoke',
  type: 'kart_rim',
  machineId: 'garage_rims',
  nameEn: 'Classic 5-Spoke (Starter)',
  nameJa: 'クラシック5スポーク（初期）',
  descriptionEn: 'Reliable lightweight silver alloy rims.',
  descriptionJa: 'どんな車体にも似合う定番5本スポークホイール。',
  icon: '🛞',
  rarity: 'common',
  capsuleStyle: 'standard',
  payload: STARTER_KART_RIM,
  swatchHex: '#cbd5e1',
  accentHex: '#475569',
};

// =============================================================================
// 5 GACHAPON HALL WINGS & 21 THEMED MACHINES
// =============================================================================
export const GACHA_WINGS: GachaWingDef[] = [
  {
    id: 'flags',
    nameEn: 'World Flags',
    nameJa: '世界の国旗',
    icon: '🌍',
    accentBg: 'from-sky-500 to-indigo-600',
    descriptionEn: 'Collect flags from 5 continents and learn country names!',
    descriptionJa: '5大陸の国旗を集めて英語の国名も覚えよう！',
  },
  {
    id: 'avatars',
    nameEn: 'Avatar Pop',
    nameJa: 'アバター',
    icon: '🐾',
    accentBg: 'from-pink-500 to-rose-600',
    descriptionEn: 'Animals, sports, Japanese & Western food, vehicles, and rare icons!',
    descriptionJa: 'どうぶつ・スポーツ・食べ物・のりもの・レアアイコンが大集合！',
  },
  {
    id: 'tomica',
    nameEn: 'Tomica Cars',
    nameJa: 'トミカ車',
    icon: '🚗',
    accentBg: 'from-red-500 to-orange-500',
    descriptionEn: 'Authentic diecast mini-cars across JDM legends, working trucks, supercars & classics!',
    descriptionJa: 'JDM名車・はたらくくるま・スーパーカー・クラシックのトミカが大集合！',
  },
  {
    id: 'garage',
    nameEn: 'Pit Garage',
    nameJa: 'ガレージ',
    icon: '🎨',
    accentBg: 'from-amber-500 to-yellow-500',
    descriptionEn: 'Gloss, Metallic & Pearlescent paints, license plates, and wheel rims!',
    descriptionJa: 'グロス・メタリック・パール塗装、プレート、ホイールを集めよう！',
  },
  {
    id: 'vip',
    nameEn: 'VIP & Retro',
    nameJa: 'VIP・レトロ',
    icon: '✨',
    accentBg: 'from-purple-600 to-fuchsia-600',
    descriptionEn: 'Glowing avatar auras, titles, and the Retro Showa Mystery Dome!',
    descriptionJa: '光るオーラ・称号・そして何でも当たるレトロドーム！',
  },
  {
    id: 'showroom',
    nameEn: 'VIP Showroom',
    nameJa: 'VIP名車館',
    icon: '🏁',
    accentBg: 'from-amber-500 to-yellow-600',
    descriptionEn: 'Level 5+ exclusive showroom featuring Kenney Motor, Scitizia Rally & Sky Hangar 3D aircraft!',
    descriptionJa: 'レベル5以上で解放！Kenney・Scitizia名車＆スカイ格納庫3D航空機ショールーム！',
    requiredLevel: VIP_SHOWROOM_MIN_LEVEL,
  },
];

export const GACHA_MACHINES: GachaMachineDef[] = [
  // Wing 1: World Flags (5 machines, 25G each)
  {
    id: 'flags_asia',
    wingId: 'flags',
    nameEn: 'Asia Flags',
    nameJa: 'アジアの国旗',
    shortEn: 'Asia',
    shortJa: 'アジア',
    icon: '🌏',
    costGold: 25,
    cabinetStyle: 'modern',
    accentHex: 0xe11d48,
    accentBg: 'from-rose-500 to-red-600',
    badgeColor: '#e11d48',
  },
  {
    id: 'flags_americas',
    wingId: 'flags',
    nameEn: 'Americas Flags',
    nameJa: 'アメリカの国旗',
    shortEn: 'Americas',
    shortJa: 'アメリカ',
    icon: '🌎',
    costGold: 25,
    cabinetStyle: 'modern',
    accentHex: 0x2563eb,
    accentBg: 'from-blue-500 to-indigo-600',
    badgeColor: '#2563eb',
  },
  {
    id: 'flags_europe',
    wingId: 'flags',
    nameEn: 'Europe Flags',
    nameJa: 'ヨーロッパの国旗',
    shortEn: 'Europe',
    shortJa: 'ヨーロッパ',
    icon: '🌍',
    costGold: 25,
    cabinetStyle: 'modern',
    accentHex: 0x059669,
    accentBg: 'from-emerald-500 to-teal-600',
    badgeColor: '#059669',
  },
  {
    id: 'flags_africa_me',
    wingId: 'flags',
    nameEn: 'Africa & ME Flags',
    nameJa: 'アフリカ・中東',
    shortEn: 'Africa/ME',
    shortJa: 'アフリカ',
    icon: '🏜️',
    costGold: 25,
    cabinetStyle: 'modern',
    accentHex: 0xd97706,
    accentBg: 'from-amber-500 to-orange-600',
    badgeColor: '#d97706',
  },
  {
    id: 'flags_oceania',
    wingId: 'flags',
    nameEn: 'Oceania Flags',
    nameJa: 'オセアニアの国旗',
    shortEn: 'Oceania',
    shortJa: 'オセアニア',
    icon: '🏝️',
    costGold: 25,
    cabinetStyle: 'modern',
    accentHex: 0x0891b2,
    accentBg: 'from-cyan-500 to-sky-600',
    badgeColor: '#0891b2',
  },

  // Wing 2: Avatar Pop (6 machines, 25G each)
  {
    id: 'avatars_animals',
    wingId: 'avatars',
    nameEn: 'Animals',
    nameJa: 'どうぶつ',
    shortEn: 'Animals',
    shortJa: 'どうぶつ',
    icon: '🐾',
    costGold: 25,
    cabinetStyle: 'modern',
    accentHex: 0x16a34a,
    accentBg: 'from-green-500 to-emerald-600',
    badgeColor: '#16a34a',
  },
  {
    id: 'avatars_sports',
    wingId: 'avatars',
    nameEn: 'Sports',
    nameJa: 'スポーツ',
    shortEn: 'Sports',
    shortJa: 'スポーツ',
    icon: '⚽',
    costGold: 25,
    cabinetStyle: 'modern',
    accentHex: 0xea580c,
    accentBg: 'from-orange-500 to-amber-600',
    badgeColor: '#ea580c',
  },
  {
    id: 'avatars_jp_food',
    wingId: 'avatars',
    nameEn: 'Japanese Food',
    nameJa: '和食コレクション',
    shortEn: 'JP Food',
    shortJa: '和食',
    icon: '🍱',
    costGold: 25,
    cabinetStyle: 'modern',
    accentHex: 0xdc2626,
    accentBg: 'from-red-500 to-rose-600',
    badgeColor: '#dc2626',
  },
  {
    id: 'avatars_western_food',
    wingId: 'avatars',
    nameEn: 'Western Food',
    nameJa: '洋食・スイーツ',
    shortEn: 'Western',
    shortJa: '洋食',
    icon: '🍕',
    costGold: 25,
    cabinetStyle: 'modern',
    accentHex: 0xec4899,
    accentBg: 'from-pink-500 to-rose-500',
    badgeColor: '#ec4899',
  },
  {
    id: 'avatars_vehicles',
    wingId: 'avatars',
    nameEn: 'Vehicles',
    nameJa: 'のりもの',
    shortEn: 'Vehicles',
    shortJa: 'のりもの',
    icon: '🚄',
    costGold: 25,
    cabinetStyle: 'modern',
    accentHex: 0x0284c7,
    accentBg: 'from-sky-500 to-blue-600',
    badgeColor: '#0284c7',
  },
  {
    id: 'avatars_magic_misc',
    wingId: 'avatars',
    nameEn: 'Magic & Misc',
    nameJa: 'まほう・レア',
    shortEn: 'Magic/Rare',
    shortJa: 'まほう',
    icon: '✨',
    costGold: 25,
    cabinetStyle: 'modern',
    accentHex: 0x9333ea,
    accentBg: 'from-purple-500 to-violet-600',
    badgeColor: '#9333ea',
  },

  // Wing 3: Tomica Motor Show (4 machines, 120G each)
  {
    id: 'tomica_jdm',
    wingId: 'tomica',
    nameEn: 'JDM Street Legends',
    nameJa: 'JDM名車シリーズ',
    shortEn: 'JDM',
    shortJa: 'JDM',
    icon: '🔰',
    costGold: 120,
    cabinetStyle: 'modern',
    accentHex: 0xdc2626,
    accentBg: 'from-red-600 to-rose-700',
    badgeColor: '#dc2626',
  },
  {
    id: 'tomica_working',
    wingId: 'tomica',
    nameEn: 'Working Vehicles',
    nameJa: 'はたらくくるま',
    shortEn: 'Working',
    shortJa: 'はたらく車',
    icon: '🚒',
    costGold: 120,
    cabinetStyle: 'modern',
    accentHex: 0xf59e0b,
    accentBg: 'from-amber-500 to-orange-600',
    badgeColor: '#f59e0b',
  },
  {
    id: 'tomica_racers',
    wingId: 'tomica',
    nameEn: 'Supercars & Racers',
    nameJa: 'スーパーカー',
    shortEn: 'Racers',
    shortJa: 'レーサー',
    icon: '🏎️',
    costGold: 120,
    cabinetStyle: 'modern',
    accentHex: 0x06b6d4,
    accentBg: 'from-cyan-500 to-blue-700',
    badgeColor: '#06b6d4',
  },
  {
    id: 'tomica_retro',
    wingId: 'tomica',
    nameEn: 'Retro & Off-Road',
    nameJa: 'レトロ＆オフロード',
    shortEn: 'Off-Road',
    shortJa: 'オフロード',
    icon: '🚙',
    costGold: 120,
    cabinetStyle: 'modern',
    accentHex: 0x059669,
    accentBg: 'from-emerald-600 to-green-700',
    badgeColor: '#059669',
  },

  // Wing 4: Suzuka Pit Garage (3 machines)
  {
    id: 'garage_paints',
    wingId: 'garage',
    nameEn: 'Paints & Finishes',
    nameJa: 'ペイント・質感',
    shortEn: 'Paints',
    shortJa: 'ペイント',
    icon: '🎨',
    costGold: 80,
    cabinetStyle: 'modern',
    accentHex: 0xf59e0b,
    accentBg: 'from-amber-400 to-pink-500',
    badgeColor: '#f59e0b',
  },
  {
    id: 'garage_plates',
    wingId: 'garage',
    nameEn: 'License Plates',
    nameJa: 'ナンバープレート',
    shortEn: 'Plates',
    shortJa: 'プレート',
    icon: '🪪',
    costGold: 50,
    cabinetStyle: 'modern',
    accentHex: 0x0d9488,
    accentBg: 'from-teal-500 to-cyan-600',
    badgeColor: '#0d9488',
  },
  {
    id: 'garage_rims',
    wingId: 'garage',
    nameEn: 'Wheel Rims',
    nameJa: 'ホイールリム',
    shortEn: 'Rims',
    shortJa: 'ホイール',
    icon: '🛞',
    costGold: 60,
    cabinetStyle: 'modern',
    accentHex: 0x475569,
    accentBg: 'from-slate-600 to-zinc-700',
    badgeColor: '#475569',
  },

  // Wing 5: VIP & Retro (3 machines)
  {
    id: 'vip_auras',
    wingId: 'vip',
    nameEn: 'Avatar Auras',
    nameJa: 'オーラ・フレーム',
    shortEn: 'Auras',
    shortJa: 'オーラ',
    icon: '🌟',
    costGold: 100,
    cabinetStyle: 'modern',
    accentHex: 0xd97706,
    accentBg: 'from-amber-500 to-yellow-600',
    badgeColor: '#d97706',
  },
  {
    id: 'vip_titles',
    wingId: 'vip',
    nameEn: 'Class Titles',
    nameJa: 'クラス称号',
    shortEn: 'Titles',
    shortJa: '称号',
    icon: '🏷️',
    costGold: 60,
    cabinetStyle: 'modern',
    accentHex: 0x7c3aed,
    accentBg: 'from-violet-600 to-purple-700',
    badgeColor: '#7c3aed',
  },
  {
    id: 'vip_retro_mystery',
    wingId: 'vip',
    nameEn: 'Retro Mystery Dome',
    nameJa: 'レトロなんでもガチャ',
    shortEn: 'Mystery',
    shortJa: 'レトロ謎',
    icon: '🕰️',
    costGold: 75,
    cabinetStyle: 'retro',
    accentHex: 0xb91c1c,
    accentBg: 'from-red-700 to-rose-900',
    badgeColor: '#b91c1c',
    isWildcardAllPool: true,
  },

  // Wing 6: VIP Motor Showroom (Lv.5+ gated, Kenney 200G · Scitizia 300G)
  {
    id: 'vip_kenney_city',
    wingId: 'showroom',
    nameEn: 'Kenney City & Working',
    nameJa: 'Kenney 街のくるま',
    shortEn: 'Kenney City',
    shortJa: 'Kenney街',
    icon: '🚓',
    costGold: 200,
    cabinetStyle: 'modern',
    accentHex: 0x0284c7,
    accentBg: 'from-sky-500 to-blue-700',
    badgeColor: '#0284c7',
    requiredLevel: VIP_SHOWROOM_MIN_LEVEL,
  },
  {
    id: 'vip_kenney_toy',
    wingId: 'showroom',
    nameEn: 'Kenney Toy Racers',
    nameJa: 'Kenney トイレーサー',
    shortEn: 'Toy Racers',
    shortJa: 'トイカー',
    icon: '🏁',
    costGold: 200,
    cabinetStyle: 'modern',
    accentHex: 0xf97316,
    accentBg: 'from-orange-500 to-amber-600',
    badgeColor: '#f97316',
    requiredLevel: VIP_SHOWROOM_MIN_LEVEL,
  },
  {
    id: 'vip_scitizia_c1',
    wingId: 'showroom',
    nameEn: 'Scitizia C1 Rookie',
    nameJa: 'Scitizia C1 ルーキー',
    shortEn: 'C1 Rookie',
    shortJa: 'C1ルーキー',
    icon: '🚗',
    costGold: 300,
    cabinetStyle: 'modern',
    accentHex: 0x16a34a,
    accentBg: 'from-green-600 to-emerald-700',
    badgeColor: '#16a34a',
    requiredLevel: VIP_SHOWROOM_MIN_LEVEL,
  },
  {
    id: 'vip_scitizia_c2',
    wingId: 'showroom',
    nameEn: 'Scitizia C2 Kit Car',
    nameJa: 'Scitizia C2 キットカー',
    shortEn: 'C2 Kit Car',
    shortJa: 'C2キット',
    icon: '🚙',
    costGold: 300,
    cabinetStyle: 'modern',
    accentHex: 0x0ea5e9,
    accentBg: 'from-sky-500 to-cyan-700',
    badgeColor: '#0ea5e9',
    requiredLevel: VIP_SHOWROOM_MIN_LEVEL,
  },
  {
    id: 'vip_scitizia_c3',
    wingId: 'showroom',
    nameEn: 'Scitizia C3 Classic',
    nameJa: 'Scitizia C3 クラシック',
    shortEn: 'C3 Classic',
    shortJa: 'C3クラシック',
    icon: '🚘',
    costGold: 300,
    cabinetStyle: 'modern',
    accentHex: 0xd97706,
    accentBg: 'from-amber-500 to-orange-700',
    badgeColor: '#d97706',
    requiredLevel: VIP_SHOWROOM_MIN_LEVEL,
  },
  {
    id: 'vip_scitizia_c4',
    wingId: 'showroom',
    nameEn: 'Scitizia C4 Production',
    nameJa: 'Scitizia C4 プロダクション',
    shortEn: 'C4 Prod.',
    shortJa: 'C4量産',
    icon: '🏎️',
    costGold: 300,
    cabinetStyle: 'modern',
    accentHex: 0x7c3aed,
    accentBg: 'from-violet-600 to-purple-800',
    badgeColor: '#7c3aed',
    requiredLevel: VIP_SHOWROOM_MIN_LEVEL,
  },
  {
    id: 'vip_scitizia_c5',
    wingId: 'showroom',
    nameEn: 'Scitizia C5 Elite',
    nameJa: 'Scitizia C5 エリート',
    shortEn: 'C5 Elite',
    shortJa: 'C5エリート',
    icon: '⚡',
    costGold: 300,
    cabinetStyle: 'modern',
    accentHex: 0xe11d48,
    accentBg: 'from-rose-600 to-pink-700',
    badgeColor: '#e11d48',
    requiredLevel: VIP_SHOWROOM_MIN_LEVEL,
  },
  {
    id: 'vip_scitizia_c6',
    wingId: 'showroom',
    nameEn: 'Scitizia C6 Open Group',
    nameJa: 'Scitizia C6 オープン',
    shortEn: 'C6 Open',
    shortJa: 'C6オープン',
    icon: '🔥',
    costGold: 300,
    cabinetStyle: 'modern',
    accentHex: 0xdc2626,
    accentBg: 'from-red-600 to-rose-800',
    badgeColor: '#dc2626',
    requiredLevel: VIP_SHOWROOM_MIN_LEVEL,
  },
  {
    id: 'vip_scitizia_c7',
    wingId: 'showroom',
    nameEn: 'Scitizia C7 Off-Road',
    nameJa: 'Scitizia C7 オフロード',
    shortEn: 'C7 Off-Road',
    shortJa: 'C7オフロード',
    icon: '🏔️',
    costGold: 300,
    cabinetStyle: 'modern',
    accentHex: 0xb45309,
    accentBg: 'from-amber-700 to-yellow-800',
    badgeColor: '#b45309',
    requiredLevel: VIP_SHOWROOM_MIN_LEVEL,
  },

  // VIP Sky Hangar (Lv.5+ gated, Kenney Space 200G · Airliners & Classics 250G · Supersonic Jets 300G)
  {
    id: 'vip_sky_kenney',
    wingId: 'showroom',
    nameEn: 'Kenney Starfighters',
    nameJa: 'Kenney スペース機',
    shortEn: 'Starfighters',
    shortJa: '宇宙機',
    icon: '🛸',
    costGold: 200,
    cabinetStyle: 'modern',
    accentHex: 0x0ea5e9,
    accentBg: 'from-sky-500 to-cyan-600',
    badgeColor: '#0ea5e9',
    requiredLevel: VIP_SHOWROOM_MIN_LEVEL,
  },
  {
    id: 'vip_sky_civilian',
    wingId: 'showroom',
    nameEn: 'Airliners & Classics',
    nameJa: '旅客機＆クラシックス',
    shortEn: 'Airliners',
    shortJa: '旅客機',
    icon: '✈️',
    costGold: 250,
    cabinetStyle: 'modern',
    accentHex: 0x0284c7,
    accentBg: 'from-blue-500 to-indigo-600',
    badgeColor: '#0284c7',
    requiredLevel: VIP_SHOWROOM_MIN_LEVEL,
  },
  {
    id: 'vip_sky_jets',
    wingId: 'showroom',
    nameEn: 'Supersonic Jets',
    nameJa: '超音速ジェット',
    shortEn: 'Super Jets',
    shortJa: 'ジェット',
    icon: '🛩️',
    costGold: 300,
    cabinetStyle: 'modern',
    accentHex: 0x6366f1,
    accentBg: 'from-indigo-500 to-violet-700',
    badgeColor: '#6366f1',
    requiredLevel: VIP_SHOWROOM_MIN_LEVEL,
  },
];

// =============================================================================
// PAINT LIVERY SWATCH REGISTRY (15 existing KART_THEMES + 3 new liveries)
// =============================================================================
export interface GaragePaintDef {
  id: string;
  nameEn: string;
  nameJa: string;
  emoji: string;
  bodyHex: string;
  stripeHex: string;
  rimHex: string;
}

function toHexStr(n: number): string {
  return `#${n.toString(16).padStart(6, '0')}`;
}

export const GARAGE_PAINT_DEFS: GaragePaintDef[] = [
  ...(Object.keys(KART_THEMES) as KartThemeId[]).map((id) => {
    const t = KART_THEMES[id];
    return {
      id: t.id,
      nameEn: t.nameEn,
      nameJa: t.nameJa,
      emoji: t.emoji,
      bodyHex: toHexStr(t.colorHex),
      stripeHex: toHexStr(t.stripeHex),
      rimHex: toHexStr(t.rimHex),
    };
  }),
  {
    id: 'EMERALD_DRAGON',
    nameEn: 'Emerald Dragon',
    nameJa: 'エメラルドドラゴン',
    emoji: '🐉',
    bodyHex: '#10b981',
    stripeHex: '#fde047',
    rimHex: '#facc15',
  },
  {
    id: 'TOKYO_MIDNIGHT',
    nameEn: 'Tokyo Midnight',
    nameJa: '東京ミッドナイト',
    emoji: '🌃',
    bodyHex: '#1e1b4b',
    stripeHex: '#f43f5e',
    rimHex: '#38bdf8',
  },
  {
    id: 'PEARL_WHITE',
    nameEn: 'Championship Pearl',
    nameJa: 'チャンピオンパール',
    emoji: '🤍',
    bodyHex: '#f8fafc',
    stripeHex: '#e11d48',
    rimHex: '#fbbf24',
  },
];

export const GARAGE_PAINT_SWATCHES: Record<string, GaragePaintDef> = Object.fromEntries(
  GARAGE_PAINT_DEFS.map((p) => [p.id, p])
);

// =============================================================================
// TOMICA BODY, PLATE, RIM, TITLE & RARE AVATAR DEFINITIONS
// =============================================================================
const TOMICA_BODY_DEFS: Array<{
  machineId: string;
  payload: string;
  nameEn: string;
  nameJa: string;
  descriptionEn: string;
  descriptionJa: string;
  icon: string;
  rarity: RewardRarity;
}> = [
  // JDM Street Legends
  { machineId: 'tomica_jdm', payload: 'jdm_gtr', nameEn: 'Skyline GT-R', nameJa: 'スカイラインGT-R', descriptionEn: 'No. 01 • Quad taillights and wide-body turbo stance.', descriptionJa: 'No. 01・丸目4灯テールが光る伝説のスポーツカー！', icon: '🏁', rarity: 'super_rare' },
  { machineId: 'tomica_jdm', payload: 'jdm_ae86', nameEn: 'AE86 Trueno', nameJa: 'AE86 トレノ', descriptionEn: 'No. 02 • Pop-up headlight panda drift icon.', descriptionJa: 'No. 02・リトラライトがかわいい峠のドリフト名車！', icon: '🐼', rarity: 'rare' },
  { machineId: 'tomica_jdm', payload: 'jdm_supra', nameEn: 'Supra Turbo', nameJa: 'スープラ ターボ', descriptionEn: 'No. 03 • Long hood curve with tall rear hoop wing.', descriptionJa: 'No. 03・大きなアーチウイングが自慢のハイパワーマシン！', icon: '🔥', rarity: 'super_rare' },
  { machineId: 'tomica_jdm', payload: 'jdm_nsx', nameEn: 'NSX Mid-Engine', nameJa: 'NSX ミッドシップ', descriptionEn: 'No. 04 • Sleek wedge cockpit built for Suzuka corners.', descriptionJa: 'No. 04・鈴鹿サーキットを極める低く鋭いスーパーJDM！', icon: '⚡', rarity: 'ultra_rare' },
  { machineId: 'tomica_jdm', payload: 'jdm_rx7', nameEn: 'RX-7 Rotary', nameJa: 'RX-7 ロータリー', descriptionEn: 'No. 05 • Lightweight rotary coupe with razor handling.', descriptionJa: 'No. 05・軽快なコーナリングのロータリースポーツ！', icon: '💫', rarity: 'rare' },
  { machineId: 'tomica_jdm', payload: 'jdm_civic_r', nameEn: 'Civic Type R', nameJa: 'シビック タイプR', descriptionEn: 'No. 06 • Pocket hot-hatch with bold red badges.', descriptionJa: 'No. 06・街でもサーキットでも速いホットハッチ！', icon: '🔰', rarity: 'rare' },

  // Working Vehicles (はたらくくるま)
  { machineId: 'tomica_working', payload: 'work_kei_truck', nameEn: 'Kei Truck', nameJa: '軽トラ', descriptionEn: 'No. 07 • Compact farm hero with an open cargo bed.', descriptionJa: 'No. 07・どんな細い道も走れる日本の人気ミニトラック！', icon: '🛻', rarity: 'rare' },
  { machineId: 'tomica_working', payload: 'work_patrol', nameEn: 'Patrol Car', nameJa: 'パトカー', descriptionEn: 'No. 08 • Red roof lightbar ready to chase racers.', descriptionJa: 'No. 08・赤色灯をピカピカ光らせて走る警察マシン！', icon: '🚓', rarity: 'super_rare' },
  { machineId: 'tomica_working', payload: 'work_fire_engine', nameEn: 'Fire Engine', nameJa: '消防車', descriptionEn: 'No. 09 • Chunky ladder truck with twin warning beacons.', descriptionJa: 'No. 09・はしごを積んだ力強いレスキュー消防車！', icon: '🚒', rarity: 'super_rare' },
  { machineId: 'tomica_working', payload: 'work_ambulance', nameEn: 'Ambulance', nameJa: '救急車', descriptionEn: 'No. 10 • Boxy rescue van with roof siren bar.', descriptionJa: 'No. 10・街のみんなを助ける頼もしい救急バン！', icon: '🚑', rarity: 'rare' },
  { machineId: 'tomica_working', payload: 'work_tokyo_taxi', nameEn: 'Tokyo Taxi', nameJa: '東京タクシー', descriptionEn: 'No. 11 • Retro sedan with glowing roof lantern sign.', descriptionJa: 'No. 11・屋根の行灯がトレードマークの都会派タクシー！', icon: '🚕', rarity: 'rare' },
  { machineId: 'tomica_working', payload: 'work_route_bus', nameEn: 'Route Bus', nameJa: '路線バス', descriptionEn: 'No. 12 • Tall boxy city bus painted in your custom livery.', descriptionJa: 'No. 12・好きな色に塗れるかわいいミニ路線バス！', icon: '🚌', rarity: 'rare' },

  // Supercars & Racers
  { machineId: 'tomica_racers', payload: 'race_wedge_super', nameEn: 'Wedge Supercar', nameJa: 'ウェッジスーパーカー', descriptionEn: 'No. 13 • Sharp 80s scissor-door wedge silhouette.', descriptionJa: 'No. 13・くさび型のボディが超クールなスーパーカー！', icon: '🚀', rarity: 'ultra_rare' },
  { machineId: 'tomica_racers', payload: 'race_gt3', nameEn: 'GT3 Wing Racer', nameJa: 'GT3 ウイングカー', descriptionEn: 'No. 14 • Wide fenders and massive downforce wing.', descriptionJa: 'No. 14・巨大ウイング＆ワイドボディの本格レース仕様！', icon: '🏆', rarity: 'super_rare' },
  { machineId: 'tomica_racers', payload: 'race_rally_b', nameEn: 'Rally Group B', nameJa: 'ラリーカー', descriptionEn: 'No. 15 • Quad fog lamps and aggressive roof scoop.', descriptionJa: 'No. 15・4連フォグランプ装備のダート王者マシン！', icon: '💨', rarity: 'rare' },
  { machineId: 'tomica_racers', payload: 'race_lemans', nameEn: 'Le Mans Prototype', nameJa: 'ル・マン耐久カー', descriptionEn: 'No. 16 • Bubble canopy endurance missile with center fin.', descriptionJa: 'No. 16・長いテールフィンが特徴の24時間耐久マシン！', icon: '⏱️', rarity: 'ultra_rare' },
  { machineId: 'tomica_racers', payload: 'race_dragster', nameEn: 'Turbo Dragster', nameJa: 'ドラッグスター', descriptionEn: 'No. 17 • Giant rear slicks and towering chrome blower.', descriptionJa: 'No. 17・巨大エンジンがはみ出す超加速マシン！', icon: '⚡', rarity: 'super_rare' },
  { machineId: 'tomica_racers', payload: 'race_shinkansen', nameEn: 'Shinkansen Bullet', nameJa: '新幹線スピードカー', descriptionEn: 'No. 18 • Aerodynamic bullet-train nose cone concept.', descriptionJa: 'No. 18・新幹線ノーズで風を切る夢のコンセプトカー！', icon: '🚄', rarity: 'ultra_rare' },

  // Retro & Off-Road
  { machineId: 'tomica_retro', payload: 'retro_jimny', nameEn: 'Jimny 4x4', nameJa: 'ジムニー4x4', descriptionEn: 'No. 19 • Boxy mountain climber with rear spare wheel.', descriptionJa: 'No. 19・背面タイヤがカッコいい山道最強ミニ四駆！', icon: '⛰️', rarity: 'rare' },
  { machineId: 'tomica_retro', payload: 'retro_beetle', nameEn: 'Classic Beetle', nameJa: 'クラシックビートル', descriptionEn: 'No. 20 • Bubbly timeless curves and round headlights.', descriptionJa: 'No. 20・まるいフォルムが世界中で愛される名車！', icon: '🐞', rarity: 'rare' },
  { machineId: 'tomica_retro', payload: 'retro_mini', nameEn: 'Mini Rally', nameJa: 'ミニクーパー', descriptionEn: 'No. 21 • Compact British legend with wide wheel arches.', descriptionJa: 'No. 21・小さくてもキビキビ走るおしゃれコンパクト！', icon: '🇬🇧', rarity: 'rare' },
  { machineId: 'tomica_retro', payload: 'retro_camper', nameEn: 'VW Camper Van', nameJa: 'レトロキャンパー', descriptionEn: 'No. 22 • Two-tone surf van ready for road trips.', descriptionJa: 'No. 22・旅に出たくなるおしゃれなレトロワゴン！', icon: '🏕️', rarity: 'super_rare' },
  { machineId: 'tomica_retro', payload: 'retro_buggy', nameEn: 'Beach Buggy', nameJa: 'ビーチバギー', descriptionEn: 'No. 23 • Open roll-cage dune hopper for sunny coasts.', descriptionJa: 'No. 23・ロールケージむき出しの陽気な砂浜バギー！', icon: '🏖️', rarity: 'rare' },
  { machineId: 'tomica_retro', payload: 'retro_monster4x4', nameEn: 'Monster 4x4', nameJa: 'モンスター4x4', descriptionEn: 'No. 24 • Lifted pickup towering above the circuit.', descriptionJa: 'No. 24・大迫力リフトアップボディの最強トラック！', icon: '🦖', rarity: 'ultra_rare' },
];

const PLATE_DEFS: Array<{ payload: string; nameEn: string; nameJa: string; icon: string; rarity: RewardRarity; swatchHex: string; accentHex: string }> = [
  { payload: 'kei_yellow', nameEn: 'Kei Yellow', nameJa: '軽自動車イエロー', icon: '🟨', rarity: 'common', swatchHex: '#facc15', accentHex: '#18181b' },
  { payload: 'diplomatic_blue', nameEn: 'Diplomatic Blue', nameJa: '外交官ブルー', icon: '🟦', rarity: 'rare', swatchHex: '#2563eb', accentHex: '#ffffff' },
  { payload: 'tokyo_sakura', nameEn: 'Tokyo Sakura', nameJa: '東京さくら', icon: '🌸', rarity: 'rare', swatchHex: '#fbcfe8', accentHex: '#be185d' },
  { payload: 'gold_champion', nameEn: 'Gold Champion', nameJa: 'ゴールド王者', icon: '👑', rarity: 'ultra_rare', swatchHex: '#f59e0b', accentHex: '#451a03' },
  { payload: 'carbon_fiber', nameEn: 'Carbon Fiber', nameJa: 'カーボンファイバー', icon: '⬛', rarity: 'rare', swatchHex: '#1e293b', accentHex: '#38bdf8' },
  { payload: 'checkerboard', nameEn: 'Checkered Flag', nameJa: 'チェッカーフラッグ', icon: '🏁', rarity: 'common', swatchHex: '#f8fafc', accentHex: '#0f172a' },
  { payload: 'showa_green', nameEn: 'Showa Green', nameJa: '昭和グリーン', icon: '🟩', rarity: 'common', swatchHex: '#15803d', accentHex: '#fef08a' },
  { payload: 'cyber_neon', nameEn: 'Cyber Neon', nameJa: 'サイバーネオン', icon: '⚡', rarity: 'super_rare', swatchHex: '#0f172a', accentHex: '#22d3ee' },
  { payload: 'crimson_stripe', nameEn: 'Crimson Stripe', nameJa: 'クリムゾンライン', icon: '🟥', rarity: 'common', swatchHex: '#dc2626', accentHex: '#ffffff' },
  { payload: 'mt_fuji', nameEn: 'Mt. Fuji', nameJa: '富士山プレート', icon: '🗻', rarity: 'super_rare', swatchHex: '#bae6fd', accentHex: '#1e3a8a' },
  { payload: 'rainbow_prism', nameEn: 'Rainbow Prism', nameJa: '虹色プリズム', icon: '🌈', rarity: 'ultra_rare', swatchHex: '#c084fc', accentHex: '#fef08a' },
  { payload: 'vintage_brass', nameEn: 'Vintage Brass', nameJa: 'ヴィンテージブラス', icon: '🕰️', rarity: 'rare', swatchHex: '#d97706', accentHex: '#fef3c7' },
];

const RIM_DEFS: Array<{ payload: string; nameEn: string; nameJa: string; icon: string; rarity: RewardRarity; swatchHex: string; accentHex: string }> = [
  { payload: 'deep_dish_gold', nameEn: 'Deep Dish Gold', nameJa: '深リムゴールド', icon: '🥇', rarity: 'super_rare', swatchHex: '#fbbf24', accentHex: '#78350f' },
  { payload: 'turbofan_aero', nameEn: 'Turbofan Aero', nameJa: 'ターボファン', icon: '🌀', rarity: 'rare', swatchHex: '#e2e8f0', accentHex: '#e11d48' },
  { payload: 'star_alloy', nameEn: 'Star Alloy', nameJa: 'スターホイール', icon: '⭐', rarity: 'common', swatchHex: '#f8fafc', accentHex: '#334155' },
  { payload: 'multi_mesh', nameEn: 'Multi-Spoke Mesh', nameJa: 'マルチメッシュ', icon: '🕸️', rarity: 'rare', swatchHex: '#94a3b8', accentHex: '#0f172a' },
  { payload: 'neon_cyan_ring', nameEn: 'Neon Cyan Ring', nameJa: 'ネオンシアンリング', icon: '💠', rarity: 'super_rare', swatchHex: '#22d3ee', accentHex: '#0f172a' },
  { payload: 'crimson_blade', nameEn: 'Crimson Blade', nameJa: 'クリムゾンブレード', icon: '🔺', rarity: 'rare', swatchHex: '#ef4444', accentHex: '#18181b' },
  { payload: 'carbon_disc', nameEn: 'Carbon Aero Disc', nameJa: 'カーボンディスク', icon: '⚫', rarity: 'super_rare', swatchHex: '#27272a', accentHex: '#facc15' },
  { payload: 'white_rally', nameEn: 'White Rally', nameJa: 'ホワイトラリー', icon: '⚪', rarity: 'common', swatchHex: '#ffffff', accentHex: '#dc2626' },
  { payload: 'chrome_wire', nameEn: 'Classic Chrome Wire', nameJa: 'クラシックワイヤー', icon: '✨', rarity: 'rare', swatchHex: '#e2e8f0', accentHex: '#64748b' },
  { payload: 'sakura_petal', nameEn: 'Sakura Petal', nameJa: '桜ペタル', icon: '🌸', rarity: 'ultra_rare', swatchHex: '#f472b6', accentHex: '#fff1f2' },
];

const EXTRA_TITLES: Array<{ payload: string; nameEn: string; nameJa: string; icon: string; rarity: RewardRarity; descEn: string; descJa: string }> = [
  { payload: '🚗 トミカコレクター', nameEn: 'Tomica Collector', nameJa: 'トミカコレクター', icon: '🚗', rarity: 'super_rare', descEn: 'Dedicated collector of mini-car legends.', descJa: 'ミニカーを愛する熱血コレクター！' },
  { payload: '🌍 ワールドトラベラー', nameEn: 'World Traveler', nameJa: 'ワールドトラベラー', icon: '🌍', rarity: 'rare', descEn: 'Explorer of flags and cultures worldwide.', descJa: '世界中の国旗に詳しい旅人！' },
  { payload: '🥷 単語ニンジャ', nameEn: 'Vocabulary Ninja', nameJa: '単語ニンジャ', icon: '🥷', rarity: 'rare', descEn: 'Swift master of English vocabulary.', descJa: '英単語を素早く見抜く忍びの達人！' },
  { payload: '💨 ドリフトキング', nameEn: 'Drift King', nameJa: 'ドリフトキング', icon: '💨', rarity: 'super_rare', descEn: 'Slides through every Suzuka hairpin.', descJa: '鈴鹿のカーブを華麗に攻める王者！' },
  { payload: '🌅 朝活スカラー', nameEn: 'Sunrise Scholar', nameJa: '朝活スカラー', icon: '🌅', rarity: 'common', descEn: 'Always ready to practice and shine.', descJa: '毎日コツコツ英語をがんばる努力家！' },
  { payload: '🔤 フォニックスプロ', nameEn: 'Phonics Pro', nameJa: 'フォニックスプロ', icon: '🔤', rarity: 'rare', descEn: 'Reads English sounds with crystal clarity.', descJa: 'アルファベットの音と読みがバッチリ！' },
  { payload: '🤝 スーパーヘルパー', nameEn: 'Super Helper', nameJa: 'スーパーヘルパー', icon: '🤝', rarity: 'common', descEn: 'Kind teammate helping classmates succeed.', descJa: 'チームの仲間を支える頼れるリーダー！' },
];

function capsuleStyleForRarity(rarity: RewardRarity): CapsuleVisualStyle {
  if (rarity === 'ultra_rare') return 'gold_foil';
  if (rarity === 'super_rare') return 'rainbow_pearl';
  if (rarity === 'rare') return 'chrome_silver';
  return 'standard';
}

// =============================================================================
// BUILD THE COMPLETE DEDUPLICATED UNIFIED REWARD CATALOG
// =============================================================================
function buildAllRewards(): RewardItem[] {
  const items: RewardItem[] = [];
  const usedEmojiSet = new Set<string>();

  // 1. World Flags (5 continent machines)
  const regionMachineMap: Record<string, string> = {
    asia: 'flags_asia',
    americas: 'flags_americas',
    europe: 'flags_europe',
    africa_me: 'flags_africa_me',
    oceania: 'flags_oceania',
  };
  for (const region of FLAG_REGIONS) {
    const machineId = regionMachineMap[region.id];
    if (!machineId) continue;
    for (const c of region.countries) {
      if (usedEmojiSet.has(c.emoji)) continue;
      usedEmojiSet.add(c.emoji);
      items.push({
        id: `flag_${c.code}`,
        type: 'flag',
        machineId,
        nameEn: c.name,
        nameJa: c.jaName,
        descriptionEn: `${region.name} Flag — Say "${c.name}"!`,
        descriptionJa: `${region.jaName}の国旗！英語では "${c.name}"`,
        icon: c.emoji,
        rarity: c.code === 'jp' ? 'common' : 'common',
        capsuleStyle: 'standard',
        payload: c.emoji,
        flagCode: c.code,
      });
    }
  }

  // 2. Avatars (6 emoji machines, strictly deduplicated globally)
  const avatarMachineMap: Record<string, string> = {
    animals: 'avatars_animals',
    sports: 'avatars_sports',
    jp_food: 'avatars_jp_food',
    western_food: 'avatars_western_food',
    vehicles: 'avatars_vehicles',
    misc: 'avatars_magic_misc',
  };
  for (const cat of AVATAR_CATEGORIES) {
    if (cat.id === 'flags') continue;
    const machineId = avatarMachineMap[cat.id];
    if (!machineId) continue;
    cat.emojis.forEach((emoji, idx) => {
      if (usedEmojiSet.has(emoji)) return;
      usedEmojiSet.add(emoji);
      items.push({
        id: `avatar_${cat.id}_${idx}`,
        type: 'avatar',
        machineId,
        nameEn: `${cat.name} #${idx + 1}`,
        nameJa: `${cat.jaName} ${emoji}`,
        descriptionEn: `Collectible icon from the ${cat.name} machine.`,
        descriptionJa: `${cat.jaName}ガチャでゲットしたアイコン！`,
        icon: emoji,
        rarity: 'common',
        capsuleStyle: 'standard',
        payload: emoji,
      });
    });
  }

  // Include rare shop avatars inside avatars_magic_misc (skip any emoji already registered)
  for (const shopItem of SHOP_ITEMS) {
    if (shopItem.category !== 'avatar') continue;
    const emoji = shopItem.extraPayload || shopItem.icon;
    if (usedEmojiSet.has(emoji)) continue;
    usedEmojiSet.add(emoji);
    items.push({
      id: shopItem.id,
      type: 'avatar',
      machineId: 'avatars_magic_misc',
      nameEn: shopItem.name,
      nameJa: shopItem.jaName,
      descriptionEn: shopItem.description,
      descriptionJa: shopItem.jaDescription,
      icon: emoji,
      rarity: shopItem.price >= 600 ? 'ultra_rare' : 'rare',
      capsuleStyle: shopItem.price >= 600 ? 'gold_foil' : 'chrome_silver',
      payload: emoji,
    });
  }

  // 3. Tomica Vehicle Bodies (4 series machines, 24 unlockable bodies)
  for (const def of TOMICA_BODY_DEFS) {
    items.push({
      id: `kart_body_${def.payload}`,
      type: 'kart_body',
      machineId: def.machineId,
      nameEn: def.nameEn,
      nameJa: def.nameJa,
      descriptionEn: def.descriptionEn,
      descriptionJa: def.descriptionJa,
      icon: def.icon,
      rarity: def.rarity,
      capsuleStyle: capsuleStyleForRarity(def.rarity),
      payload: def.payload,
    });
  }

  // 3B. VIP Motor Showroom GLB Vehicles (Kenney 33 + Scitizia 89 = 122 unlockable bodies)
  const SHOWROOM_PACK_MAP: Record<
    string,
    { machineId: string; prefix: string; labelJa: string; defaultIcon: string }
  > = {
    cc0_kenney_car: {
      machineId: 'vip_kenney_city',
      prefix: 'kenney_car',
      labelJa: 'Kenney プレミアムカー',
      defaultIcon: '🚗',
    },
    cc0_kenney_toy: {
      machineId: 'vip_kenney_toy',
      prefix: 'kenney_toy',
      labelJa: 'Kenney トイレーサー',
      defaultIcon: '🏎️',
    },
    cc0_scitizia_c1: { machineId: 'vip_scitizia_c1', prefix: 'scitizia', labelJa: 'Scitizia C1 ルーキー', defaultIcon: '🏁' },
    cc0_scitizia_c2: { machineId: 'vip_scitizia_c2', prefix: 'scitizia', labelJa: 'Scitizia C2 キットカー', defaultIcon: '🏁' },
    cc0_scitizia_c3: { machineId: 'vip_scitizia_c3', prefix: 'scitizia', labelJa: 'Scitizia C3 クラシック', defaultIcon: '🏁' },
    cc0_scitizia_c4: { machineId: 'vip_scitizia_c4', prefix: 'scitizia', labelJa: 'Scitizia C4 量産モデル', defaultIcon: '🏁' },
    cc0_scitizia_c5: { machineId: 'vip_scitizia_c5', prefix: 'scitizia', labelJa: 'Scitizia C5 エリート', defaultIcon: '🏁' },
    cc0_scitizia_c6: { machineId: 'vip_scitizia_c6', prefix: 'scitizia', labelJa: 'Scitizia C6 オープン', defaultIcon: '🏁' },
    cc0_scitizia_c7: { machineId: 'vip_scitizia_c7', prefix: 'scitizia', labelJa: 'Scitizia C7 オフロード', defaultIcon: '🏁' },
  };

  for (const pack of CC0_VEHICLE_PACKS) {
    const spec = SHOWROOM_PACK_MAP[pack.id];
    if (!spec) continue;
    for (const v of pack.variants) {
      const payload = `${spec.prefix}:${v.id}`;
      let rarity: RewardRarity = 'rare';
      let icon = spec.defaultIcon;

      if (pack.id === 'cc0_kenney_car') {
        if (/^(firetruck|race-future|police|ambulance|suv-luxury)$/.test(v.id)) {
          rarity = 'super_rare';
        }
        if (v.id.includes('fire')) icon = '🚒';
        else if (v.id.includes('police')) icon = '🚓';
        else if (v.id.includes('ambulance')) icon = '🚑';
        else if (v.id.includes('taxi')) icon = '🚕';
        else if (v.id.includes('race')) icon = '🏎️';
        else if (v.id.includes('truck') || v.id.includes('tractor')) icon = '🚚';
      } else if (pack.id === 'cc0_kenney_toy') {
        rarity = /^(vehicle-monster-truck|vehicle-drag-racer)$/.test(v.id)
          ? 'ultra_rare'
          : 'super_rare';
      } else if (pack.id === 'cc0_scitizia_c1' || pack.id === 'cc0_scitizia_c2') {
        rarity = 'rare';
      } else if (
        pack.id === 'cc0_scitizia_c3' ||
        pack.id === 'cc0_scitizia_c4' ||
        pack.id === 'cc0_scitizia_c5'
      ) {
        rarity = 'super_rare';
      } else {
        rarity = 'ultra_rare';
      }

      items.push({
        id: `kart_body_${payload.replace(/[^a-z0-9]+/gi, '_')}`,
        type: 'kart_body',
        machineId: spec.machineId,
        nameEn: v.label,
        nameJa: `${v.label}（${spec.labelJa}）`,
        descriptionEn:
          pack.id.startsWith('cc0_scitizia_')
            ? 'Clean-painted Scitizia 3D vehicle — supports Gloss, Metallic & Pearlescent finishes!'
            : 'Kenney 3D Showroom vehicle — supports Gloss, Metallic & Pearlescent finishes!',
        descriptionJa:
          pack.id.startsWith('cc0_scitizia_')
            ? 'デカールなしのクリーン塗装Scitizia 3D名車！グロス・メタリック・パール対応！'
            : 'Kenney 3Dプレミアム車両！グロス・メタリック・パール塗装対応！',
        icon,
        rarity,
        capsuleStyle: capsuleStyleForRarity(rarity),
        payload,
      });
    }
  }

  // 3C. VIP Sky Hangar GLB Aircraft (Kenney Space 8 + Zuujis 24 = 32 unlockable bodies)
  for (const pack of CC0_AIRCRAFT_PACKS) {
    for (const v of pack.variants) {
      const payload = `${pack.prefix}:${v.id}`;
      items.push({
        id: `aircraft_body_${payload.replace(/[^a-z0-9]+/gi, '_')}`,
        type: 'aircraft_body',
        machineId: pack.machineId,
        nameEn: v.label,
        nameJa: v.labelJa,
        descriptionEn:
          pack.prefix === 'kenney_space'
            ? 'Kenney Space Kit 3D starfighter — fly it in Sky Rally 3D with Factory or Livery paint!'
            : 'CC0 3D aircraft — fly it in Sky Rally 3D with Factory or Livery paint!',
        descriptionJa:
          pack.prefix === 'kenney_space'
            ? 'Kenney 3Dスペース機！3D大空スカイラリーでオリジナル＆カスタム塗装フライト！'
            : 'CC0 3D航空機！3D大空スカイラリーでオリジナル＆カスタム塗装フライト！',
        icon: v.icon,
        rarity: v.rarity,
        capsuleStyle: capsuleStyleForRarity(v.rarity),
        payload,
      });
    }
  }

  // 4. Garage Paints & Finishes (18 liveries × 3 finishes, minus starter RED_COMET:gloss = 53 items)
  const finishes: Array<{ id: PaintFinishId; labelEn: string; labelJa: string; rarity: RewardRarity; capsule: CapsuleVisualStyle }> = [
    { id: 'gloss', labelEn: 'Gloss', labelJa: 'グロス', rarity: 'common', capsule: 'standard' },
    { id: 'metallic', labelEn: 'Metallic', labelJa: 'メタリック', rarity: 'rare', capsule: 'chrome_silver' },
    { id: 'pearlescent', labelEn: 'Pearlescent', labelJa: 'パール', rarity: 'super_rare', capsule: 'rainbow_pearl' },
  ];
  for (const paint of GARAGE_PAINT_DEFS) {
    for (const fin of finishes) {
      const key = `${paint.id}:${fin.id}`;
      if (key === STARTER_KART_PAINT_KEY) continue;
      items.push({
        id: `paint_${paint.id}_${fin.id}`,
        type: 'kart_paint',
        machineId: 'garage_paints',
        nameEn: `${paint.nameEn} (${fin.labelEn})`,
        nameJa: `${paint.nameJa}（${fin.labelJa}）`,
        descriptionEn: `${fin.labelEn} finish works on every Tomica diecast car body!`,
        descriptionJa: `どのトミカボディにも塗れる${fin.labelJa}塗装！`,
        icon: paint.emoji,
        rarity: fin.rarity,
        capsuleStyle: fin.capsule,
        payload: key,
        paintId: paint.id,
        finish: fin.id,
        swatchHex: paint.bodyHex,
        accentHex: paint.stripeHex,
        rimHex: paint.rimHex,
      });
    }
  }

  // 5. License Plates (12 unlockable)
  for (const p of PLATE_DEFS) {
    items.push({
      id: `kart_plate_${p.payload}`,
      type: 'kart_plate',
      machineId: 'garage_plates',
      nameEn: p.nameEn,
      nameJa: p.nameJa,
      descriptionEn: 'Custom racing number plate for your vehicle.',
      descriptionJa: 'マシンに取りつけられる特別ナンバープレート！',
      icon: p.icon,
      rarity: p.rarity,
      capsuleStyle: capsuleStyleForRarity(p.rarity),
      payload: p.payload,
      swatchHex: p.swatchHex,
      accentHex: p.accentHex,
    });
  }

  // 6. Wheel Rims (10 unlockable)
  for (const r of RIM_DEFS) {
    items.push({
      id: `kart_rim_${r.payload}`,
      type: 'kart_rim',
      machineId: 'garage_rims',
      nameEn: r.nameEn,
      nameJa: r.nameJa,
      descriptionEn: 'Custom alloy rim style compatible with every car.',
      descriptionJa: 'すべてのマシンに装着できるカスタムホイール！',
      icon: r.icon,
      rarity: r.rarity,
      capsuleStyle: capsuleStyleForRarity(r.rarity),
      payload: r.payload,
      swatchHex: r.swatchHex,
      accentHex: r.accentHex,
    });
  }

  // 7. VIP Auras (10 from SHOP_ITEMS)
  for (const shopItem of SHOP_ITEMS) {
    if (shopItem.category !== 'aura') continue;
    const rarity: RewardRarity =
      shopItem.price >= 800
        ? 'ultra_rare'
        : shopItem.price >= 500
        ? 'super_rare'
        : shopItem.price >= 350
        ? 'rare'
        : 'common';
    items.push({
      id: shopItem.id,
      type: 'aura',
      machineId: 'vip_auras',
      nameEn: shopItem.name,
      nameJa: shopItem.jaName,
      descriptionEn: shopItem.description,
      descriptionJa: shopItem.jaDescription,
      icon: shopItem.icon,
      rarity,
      capsuleStyle: rarity === 'common' ? 'standard' : 'gold_foil',
      payload: shopItem.id,
    });
  }

  // 8. VIP Titles (5 from SHOP_ITEMS + 7 new = 12)
  for (const shopItem of SHOP_ITEMS) {
    if (shopItem.category !== 'title') continue;
    const payload = shopItem.extraPayload || shopItem.jaName;
    items.push({
      id: shopItem.id,
      type: 'title',
      machineId: 'vip_titles',
      nameEn: shopItem.name,
      nameJa: shopItem.jaName,
      descriptionEn: shopItem.description,
      descriptionJa: shopItem.jaDescription,
      icon: shopItem.icon,
      rarity: shopItem.price >= 300 ? 'super_rare' : shopItem.price >= 200 ? 'rare' : 'common',
      capsuleStyle: capsuleStyleForRarity(shopItem.price >= 300 ? 'super_rare' : shopItem.price >= 200 ? 'rare' : 'common'),
      payload,
    });
  }
  for (const tDef of EXTRA_TITLES) {
    items.push({
      id: `title_${tDef.nameEn.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      type: 'title',
      machineId: 'vip_titles',
      nameEn: tDef.nameEn,
      nameJa: tDef.nameJa,
      descriptionEn: tDef.descEn,
      descriptionJa: tDef.descJa,
      icon: tDef.icon,
      rarity: tDef.rarity,
      capsuleStyle: capsuleStyleForRarity(tDef.rarity),
      payload: tDef.payload,
    });
  }

  return items;
}

export const ALL_REWARDS: RewardItem[] = buildAllRewards();

const REWARD_BY_ID = new Map<string, RewardItem>(ALL_REWARDS.map((r) => [r.id, r]));
const MACHINE_BY_ID = new Map<string, GachaMachineDef>(GACHA_MACHINES.map((m) => [m.id, m]));
const REWARDS_BY_MACHINE = new Map<string, RewardItem[]>();
const MACHINE_BY_AVATAR_EMOJI = new Map<string, GachaMachineDef>();

for (const item of ALL_REWARDS) {
  const arr = REWARDS_BY_MACHINE.get(item.machineId) || [];
  arr.push(item);
  REWARDS_BY_MACHINE.set(item.machineId, arr);

  if (item.type === 'avatar' || item.type === 'flag') {
    const m = MACHINE_BY_ID.get(item.machineId);
    if (m) MACHINE_BY_AVATAR_EMOJI.set(item.payload, m);
  }
}

export function getMachineById(machineId: string): GachaMachineDef {
  return MACHINE_BY_ID.get(machineId) || GACHA_MACHINES[0];
}

export function getMachinesForWing(wingId: GachaWingId): GachaMachineDef[] {
  return GACHA_MACHINES.filter((m) => m.wingId === wingId);
}

export function getRewardById(rewardId: string): RewardItem | undefined {
  return REWARD_BY_ID.get(rewardId);
}

export function getItemsForMachine(machineId: string): RewardItem[] {
  const machine = MACHINE_BY_ID.get(machineId);
  if (machine?.isWildcardAllPool) {
    return ALL_REWARDS.filter((r) => !MACHINE_BY_ID.get(r.machineId)?.requiredLevel);
  }
  return REWARDS_BY_MACHINE.get(machineId) || [];
}

export function findMachineForAvatar(emoji: string): GachaMachineDef | undefined {
  return MACHINE_BY_AVATAR_EMOJI.get(emoji);
}

// =============================================================================
// OWNERSHIP & POOL HELPERS (Zero-Duplicate + Backward-Compatible)
// =============================================================================
export function isAvatarUnlocked(
  profile: StudentProfile | null | undefined,
  emoji: string,
  seatNumber?: number
): boolean {
  if (!emoji) return false;
  // Teacher / seat 00 always has full access
  const resolvedSeat = seatNumber ?? profile?.attendanceNumber;
  if (resolvedSeat === 0 && !profile?.isGuest) return true;
  if (profile?.avatar === emoji) return true;
  const starters = getStarterAvatarsForSeat(resolvedSeat);
  if (starters.includes(emoji)) return true;
  return (profile?.inventory?.unlockedAvatars || []).includes(emoji);
}

export function isKartPaintOwned(
  profile: StudentProfile | null | undefined,
  paintId: string,
  finish: PaintFinishId = 'gloss'
): boolean {
  if (profile?.attendanceNumber === 0 && !profile?.isGuest) return true;
  const key = `${paintId}:${finish}`;
  if (key === STARTER_KART_PAINT_KEY) return true;
  if ((profile?.inventory?.paintFinishes || []).includes(key)) return true;
  // Legacy kartThemes seamlessly grant the gloss finish
  if (finish === 'gloss' && (profile?.inventory?.kartThemes || []).includes(paintId)) return true;
  return false;
}

export function isRewardOwned(profile: StudentProfile | null | undefined, item: RewardItem): boolean {
  if (!profile) return false;
  const inv = profile.inventory || {};
  switch (item.type) {
    case 'avatar':
    case 'flag':
      return isAvatarUnlocked(profile, item.payload, profile.attendanceNumber);
    case 'aura':
      return (inv.frames || []).includes(item.payload);
    case 'title':
      return (inv.titles || []).includes(item.payload);
    case 'kart_body':
      return item.payload === STARTER_KART_BODY || (inv.kartBodies || []).includes(item.payload);
    case 'aircraft_body':
      return (
        item.payload === 'JET' ||
        item.payload === 'PROP' ||
        item.payload === 'PAPER' ||
        (inv.aircraftBodies || []).includes(item.payload)
      );
    case 'kart_paint': {
      const [paintId, finish] = item.payload.split(':') as [string, PaintFinishId];
      return isKartPaintOwned(profile, paintId, finish || 'gloss');
    }
    case 'kart_plate':
      return item.payload === STARTER_KART_PLATE || (inv.kartPlates || []).includes(item.payload);
    case 'kart_rim':
      return item.payload === STARTER_KART_RIM || (inv.kartRims || []).includes(item.payload);
    default:
      return false;
  }
}

export function getMachinePoolStats(
  profile: StudentProfile | null | undefined,
  machineId: string
): { total: number; owned: number; remaining: RewardItem[]; isComplete: boolean } {
  const pool = getItemsForMachine(machineId);
  const remaining: RewardItem[] = [];
  let owned = 0;
  for (const item of pool) {
    if (isRewardOwned(profile, item)) {
      owned++;
    } else {
      remaining.push(item);
    }
  }
  return {
    total: pool.length,
    owned,
    remaining,
    isComplete: pool.length > 0 && remaining.length === 0,
  };
}

export function getHallCollectionStats(profile: StudentProfile | null | undefined): {
  total: number;
  owned: number;
  pct: number;
} {
  const total = ALL_REWARDS.length;
  let owned = 0;
  for (const item of ALL_REWARDS) {
    if (isRewardOwned(profile, item)) owned++;
  }
  return {
    total,
    owned,
    pct: total > 0 ? Math.round((owned / total) * 100) : 0,
  };
}

const RARITY_WEIGHTS: Record<RewardRarity, number> = {
  common: 1.0,
  rare: 0.72,
  super_rare: 0.45,
  ultra_rare: 0.30,
};

/**
 * Picks a weighted random item exclusively from the unowned remaining pool.
 */
export function pickWeightedUnownedReward(remaining: RewardItem[]): RewardItem {
  if (remaining.length === 1) return remaining[0];
  let totalWeight = 0;
  for (const item of remaining) {
    totalWeight += RARITY_WEIGHTS[item.rarity] ?? 1.0;
  }
  let roll = Math.random() * totalWeight;
  for (const item of remaining) {
    roll -= RARITY_WEIGHTS[item.rarity] ?? 1.0;
    if (roll <= 0) return item;
  }
  return remaining[remaining.length - 1];
}

export function getRarityBadgeMeta(rarity: RewardRarity): { labelEn: string; labelJa: string; className: string } {
  switch (rarity) {
    case 'ultra_rare':
      return { labelEn: 'ULTRA RARE', labelJa: 'UR 超レア', className: 'bg-amber-400 text-amber-950 border-amber-200' };
    case 'super_rare':
      return { labelEn: 'SUPER RARE', labelJa: 'SR 激レア', className: 'bg-gradient-to-r from-pink-500 to-purple-600 text-white border-pink-300' };
    case 'rare':
      return { labelEn: 'RARE', labelJa: 'R レア', className: 'bg-sky-500 text-white border-sky-300' };
    default:
      return { labelEn: 'COMMON', labelJa: 'ノーマル', className: 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600' };
  }
}
