import React from 'react';
import { TextbookPreference } from './routinePacing';

export type RoutineTab = 'FEELINGS' | 'CALENDAR' | 'WEATHER';
export type FeelingsLevel = 'LEVEL_1' | 'LEVEL_2' | 'LEVEL_3';
export type CalendarGrade = 'G3_4' | 'G5_6';

export interface FeelingItem {
  id: string;
  en: string;
  jaKanji: string;
  jaRuby: React.ReactNode;
  emoji: string;
  polarity: 'positive' | 'negative';
  isCoreLT?: boolean; // Introduced in Let's Try 1 & 2 (G3-G4)
  cardImageLT?: string | null;
  cardImageHWG?: string | null;
  cardImage?: string;
  soundFile?: string;
}

export function getFeelingCardImage(item: FeelingItem, pref: TextbookPreference): string {
  if (pref === 'LETSTRY') {
    return item.cardImageLT || item.cardImageHWG || item.cardImage || '';
  }
  return item.cardImageHWG || item.cardImageLT || item.cardImage || '';
}

export const FEELINGS_DATA: FeelingItem[] = [
  // Positive feelings
  {
    id: 'happy',
    en: 'happy',
    jaKanji: 'うれしい',
    jaRuby: <><ruby>嬉<rt>うれ</rt></ruby>しい</>,
    emoji: '😊',
    polarity: 'positive',
    isCoreLT: true,
    cardImageLT: 'dic_6_card_happy_0773_1_c.png',
    cardImageHWG: 'cards/illustration/hwg5_u01_01_happy_illust.webp',
    soundFile: 'sound_suite/hwg/word_0463/hwg_word_0463_happy_jenny.mp3',
  },
  {
    id: 'good',
    en: 'good',
    jaKanji: '元気',
    jaRuby: <><ruby>良<rt>よ</rt></ruby>い・<ruby>元気<rt>げんき</rt></ruby></>,
    emoji: '👍',
    polarity: 'positive',
    isCoreLT: true,
    cardImageLT: 'dic_6_card_good_0776_1_c.png',
    cardImageHWG: 'cards/illustration/hwg5_u01_02_good_illust.webp',
    soundFile: 'sound_suite/hwg/word_0461/hwg_word_0461_good_jenny.mp3',
  },
  {
    id: 'great',
    en: 'great',
    jaKanji: '最高',
    jaRuby: <><ruby>最高<rt>さいこう</rt></ruby></>,
    emoji: '✨',
    polarity: 'positive',
    isCoreLT: true,
    cardImageLT: 'dic_5_card_great_0329_1_c.png',
    cardImageHWG: 'cards/illustration/hwg5_u01_03_great_illust.webp',
    soundFile: 'sound_suite/hwg/word_0462/hwg_word_0462_great_jenny.mp3',
  },
  {
    id: 'fine',
    en: 'fine',
    jaKanji: '元気',
    jaRuby: <><ruby>元気<rt>げんき</rt></ruby></>,
    emoji: '🙂',
    polarity: 'positive',
    isCoreLT: true,
    cardImageLT: 'dic_wb_02state_fine_1106_1_c.webp',
    cardImageHWG: 'cards/illustration/hwg5_u01_00_fine_illust.webp',
    soundFile: 'sound_suite/hwg/word_0457/hwg_word_0457_fine_jenny.mp3',
  },
  {
    id: 'excited',
    en: 'excited',
    jaKanji: 'わくわく',
    jaRuby: <>わくわく</>,
    emoji: '🤩',
    polarity: 'positive',
    cardImageLT: null,
    cardImageHWG: 'cards/illustration/hwg5_u01_10_excited_illust.webp',
    soundFile: 'sound_suite/hwg/word_0099/hwg_word_0099_excited_jenny.mp3',
  },
  {
    id: 'cheerful',
    en: 'cheerful',
    jaKanji: '明るい',
    jaRuby: <><ruby>明<rt>あか</rt></ruby>るい</>,
    emoji: '😄',
    polarity: 'positive',
    cardImageLT: null,
    cardImageHWG: 'cards/illustration/hwg5_u18_07_cheerful_illust.webp',
    soundFile: 'sound_suite/hwg/word_0048/hwg_word_0048_cheerful_jenny.mp3',
  },
  {
    id: 'fantastic',
    en: 'fantastic',
    jaKanji: 'すばらしい',
    jaRuby: <>すばらしい</>,
    emoji: '🌟',
    polarity: 'positive',
    cardImageLT: 'dic_5_card_fantastic_0326_1_c.png',
    cardImageHWG: 'dic_5_card_fantastic_0326_1_c.png',
    soundFile: 'sound_suite/hwg/word_0456/hwg_word_0456_fantastic_jenny.mp3',
  },
  {
    id: 'wonderful',
    en: 'wonderful',
    jaKanji: '最高の気分',
    jaRuby: <><ruby>最高<rt>さいこう</rt></ruby>の<ruby>気分<rt>きぶん</rt></ruby></>,
    emoji: '🎉',
    polarity: 'positive',
    cardImageLT: 'dic_6_card_wonderful_0777_1_c.png',
    cardImageHWG: 'cards/illustration/hwg5_u24_03_wonderful_illust.webp',
    soundFile: 'sound_suite/hwg/word_0481/hwg_word_0481_wonderful_jenny.mp3',
  },
  {
    id: 'active',
    en: 'active',
    jaKanji: '元気いっぱい',
    jaRuby: <><ruby>活発<rt>かっぱつ</rt></ruby></>,
    emoji: '⚡',
    polarity: 'positive',
    cardImageLT: 'dic_5_card_active_0324_1_c.png',
    cardImageHWG: 'cards/illustration/hwg5_u18_00_active_illust.webp',
    soundFile: 'sound_suite/hwg/word_0446/hwg_word_0446_active_jenny.mp3',
  },
  {
    id: 'brave',
    en: 'brave',
    jaKanji: '勇気がある',
    jaRuby: <><ruby>勇気<rt>ゆうき</rt></ruby>がある</>,
    emoji: '🦁',
    polarity: 'positive',
    cardImageLT: 'dic_wb_02state_brave_1102_1_c.webp',
    cardImageHWG: 'cards/illustration/hwg5_u18_01_brave_illust.webp',
    soundFile: 'sound_suite/hwg/word_0450/hwg_word_0450_brave_jenny.mp3',
  },
  {
    id: 'fun',
    en: 'fun',
    jaKanji: '楽しい',
    jaRuby: <><ruby>楽<rt>たの</rt></ruby>しい</>,
    emoji: '🎈',
    polarity: 'positive',
    cardImageLT: 'dic_5_card_fun_0265_1_c.png',
    cardImageHWG: 'cards/illustration/hwg5_u24_04_fun_illust.webp',
    soundFile: 'sound_suite/hwg/word_0459/hwg_word_0459_fun_jenny.mp3',
  },

  // Negative feelings / Sensations / Needs
  {
    id: 'sleepy',
    en: 'sleepy',
    jaKanji: '眠い',
    jaRuby: <><ruby>眠<rt>ねむ</rt></ruby>い</>,
    emoji: '😴',
    polarity: 'negative',
    isCoreLT: true,
    cardImageLT: 'dic_wb_02state_sleepy_1093_1_c.webp',
    cardImageHWG: 'cards/illustration/hwg5_u01_04_sleepy_illust.webp',
    soundFile: 'sound_suite/hwg/word_0475/hwg_word_0475_sleepy_jenny.mp3',
  },
  {
    id: 'tired',
    en: 'tired',
    jaKanji: '疲れた',
    jaRuby: <><ruby>疲<rt>つか</rt></ruby>れた</>,
    emoji: '🥱',
    polarity: 'negative',
    isCoreLT: true,
    cardImageLT: 'dic_wb_02state_tired_1118_1_c.webp',
    cardImageHWG: 'cards/illustration/hwg5_u01_05_tired_illust.webp',
    soundFile: 'sound_suite/hwg/word_0480/hwg_word_0480_tired_jenny.mp3',
  },
  {
    id: 'hungry',
    en: 'hungry',
    jaKanji: 'お腹がすいた',
    jaRuby: <>お<ruby>腹<rt>なか</rt></ruby>がすいた</>,
    emoji: '🍙',
    polarity: 'negative',
    isCoreLT: true,
    cardImageLT: 'dic_wb_02state_hungry_1112_1_c.webp',
    cardImageHWG: 'cards/illustration/hwg5_u01_06_hungry_illust.webp',
    soundFile: 'sound_suite/hwg/word_0466/hwg_word_0466_hungry_jenny.mp3',
  },
  {
    id: 'thirsty',
    en: 'thirsty',
    jaKanji: 'のどが渇いた',
    jaRuby: <>のどが<ruby>渇<rt>かわ</rt></ruby>いた</>,
    emoji: '🥤',
    polarity: 'negative',
    cardImageLT: null,
    cardImageHWG: 'cards/illustration/hwg5_u01_07_thirsty_illust.webp',
    soundFile: 'sound_suite/hwg/word_0355/hwg_word_0355_thirsty_jenny.mp3',
  },
  {
    id: 'sad',
    en: 'sad',
    jaKanji: '悲しい',
    jaRuby: <><ruby>悲<rt>かな</rt></ruby>しい</>,
    emoji: '😢',
    polarity: 'negative',
    isCoreLT: true,
    cardImageLT: 'dic_wb_02state_sad_1114_1_c.webp',
    cardImageHWG: 'cards/illustration/hwg5_u01_08_sad_illust.webp',
    soundFile: 'sound_suite/hwg/word_0472/hwg_word_0472_sad_jenny.mp3',
  },
  {
    id: 'angry',
    en: 'angry',
    jaKanji: '怒っている',
    jaRuby: <><ruby>怒<rt>おこ</rt></ruby>った</>,
    emoji: '😡',
    polarity: 'negative',
    cardImageLT: null,
    cardImageHWG: 'cards/illustration/hwg5_u01_09_angry_illust.webp',
    soundFile: 'sound_suite/hwg/word_0005/hwg_word_0005_angry_jenny.mp3',
  },
  {
    id: 'nervous',
    en: 'nervous',
    jaKanji: '緊張している',
    jaRuby: <><ruby>緊張<rt>きんちょう</rt></ruby></>,
    emoji: '😰',
    polarity: 'negative',
    cardImageLT: null,
    cardImageHWG: 'cards/illustration/hwg5_u01_11_nervous_illust.webp',
    soundFile: 'sound_suite/hwg/word_0209/hwg_word_0209_nervous_jenny.mp3',
  },
  {
    id: 'cold',
    en: 'cold',
    jaKanji: '寒い',
    jaRuby: <><ruby>寒<rt>さむ</rt></ruby>い</>,
    emoji: '🥶',
    polarity: 'negative',
    isCoreLT: true,
    cardImageLT: 'dic_4_card_cold_2506_1_c.webp',
    cardImageHWG: 'cards/illustration/hwg5_u02_05_cold_illust.webp',
    soundFile: 'sound_suite/hwg/word_0452/hwg_word_0452_cold_jenny.mp3',
  },
  {
    id: 'hot',
    en: 'hot',
    jaKanji: '暑い',
    jaRuby: <><ruby>暑<rt>あつ</rt></ruby>い</>,
    emoji: '🥵',
    polarity: 'negative',
    isCoreLT: true,
    cardImageLT: 'dic_4_card_hot_2505_1_c.webp',
    cardImageHWG: 'cards/illustration/hwg5_u02_04_hot_illust.webp',
    soundFile: 'sound_suite/hwg/word_0465/hwg_word_0465_hot_jenny.mp3',
  },
  {
    id: 'busy',
    en: 'busy',
    jaKanji: '忙しい',
    jaRuby: <><ruby>忙<rt>いそが</rt></ruby>しい</>,
    emoji: '📝',
    polarity: 'negative',
    isCoreLT: true,
    cardImageLT: 'dic_wb_02state_busy_1103_1_c.webp',
    cardImageHWG: null,
    soundFile: 'sound_suite/letstry/word_0451/letstry_word_0451_busy_jenny.mp3',
  },
  {
    id: 'shy',
    en: 'shy',
    jaKanji: '恥ずかしい',
    jaRuby: <><ruby>恥<rt>は</rt></ruby>ずかしい</>,
    emoji: '🙈',
    polarity: 'negative',
    cardImageLT: null,
    cardImageHWG: 'cards/illustration/hwg5_u18_10_shy_illust.webp',
    soundFile: 'sound_suite/hwg/word_0302/hwg_word_0302_shy_jenny.mp3',
  },
];

export function formatAssetUrl(pathStr: string): string {
  if (!pathStr) return '';
  if (pathStr.startsWith('http://') || pathStr.startsWith('https://') || pathStr.startsWith('/')) {
    return pathStr;
  }
  if (pathStr.startsWith('cards/')) {
    return `/${pathStr}`;
  }
  return `/media/images/${pathStr}`;
}

export interface WeekdayItem {
  en: string;
  shortEn: string;
  ja: string;
  shortJa: string;
  jaRuby: React.ReactNode;
  cardImageLT: string;
  cardImageHWG: string;
}

export const WEEKDAYS: WeekdayItem[] = [
  {
    en: 'Sunday',
    shortEn: 'Sun',
    ja: '日曜日',
    shortJa: '日',
    jaRuby: <><ruby>日曜日<rt>にちようび</rt></ruby></>,
    cardImageLT: 'dic_5_card_sunday_0189_1_c.png',
    cardImageHWG: 'cards/illustration/hwg5_u11_12_sunday_illust.webp',
  },
  {
    en: 'Monday',
    shortEn: 'Mon',
    ja: '月曜日',
    shortJa: '月',
    jaRuby: <><ruby>月曜日<rt>げつようび</rt></ruby></>,
    cardImageLT: 'dic_5_card_monday_0190_1_c.png',
    cardImageHWG: 'cards/illustration/hwg5_u11_13_monday_illust.webp',
  },
  {
    en: 'Tuesday',
    shortEn: 'Tue',
    ja: '火曜日',
    shortJa: '火',
    jaRuby: <><ruby>火曜日<rt>かようび</rt></ruby></>,
    cardImageLT: 'dic_5_card_tuesday_0191_1_c.png',
    cardImageHWG: 'cards/illustration/hwg5_u11_14_tuesday_illust.webp',
  },
  {
    en: 'Wednesday',
    shortEn: 'Wed',
    ja: '水曜日',
    shortJa: '水',
    jaRuby: <><ruby>水曜日<rt>すいようび</rt></ruby></>,
    cardImageLT: 'dic_5_card_wednesday_0192_1_c.png',
    cardImageHWG: 'cards/illustration/hwg5_u11_15_wednesday_illust.webp',
  },
  {
    en: 'Thursday',
    shortEn: 'Thu',
    ja: '木曜日',
    shortJa: '木',
    jaRuby: <><ruby>木曜日<rt>もくようび</rt></ruby></>,
    cardImageLT: 'dic_5_card_thursday_0193_1_c.png',
    cardImageHWG: 'cards/illustration/hwg5_u11_16_thursday_illust.webp',
  },
  {
    en: 'Friday',
    shortEn: 'Fri',
    ja: '金曜日',
    shortJa: '金',
    jaRuby: <><ruby>金曜日<rt>きんようび</rt></ruby></>,
    cardImageLT: 'dic_5_card_friday_0194_1_c.png',
    cardImageHWG: 'cards/illustration/hwg5_u11_17_friday_illust.webp',
  },
  {
    en: 'Saturday',
    shortEn: 'Sat',
    ja: '土曜日',
    shortJa: '土',
    jaRuby: <><ruby>土曜日<rt>どようび</rt></ruby></>,
    cardImageLT: 'dic_5_card_saturday_0195_1_c.png',
    cardImageHWG: 'cards/illustration/hwg5_u11_18_saturday_illust.webp',
  },
];

export const MONTHS = [
  { en: 'January', ja: '1月', jaRuby: <>1<ruby>月<rt>がつ</rt></ruby></> },
  { en: 'February', ja: '2月', jaRuby: <>2<ruby>月<rt>がつ</rt></ruby></> },
  { en: 'March', ja: '3月', jaRuby: <>3<ruby>月<rt>がつ</rt></ruby></> },
  { en: 'April', ja: '4月', jaRuby: <>4<ruby>月<rt>がつ</rt></ruby></> },
  { en: 'May', ja: '5月', jaRuby: <>5<ruby>月<rt>がつ</rt></ruby></> },
  { en: 'June', ja: '6月', jaRuby: <>6<ruby>月<rt>がつ</rt></ruby></> },
  { en: 'July', ja: '7月', jaRuby: <>7<ruby>月<rt>がつ</rt></ruby></> },
  { en: 'August', ja: '8月', jaRuby: <>8<ruby>月<rt>がつ</rt></ruby></> },
  { en: 'September', ja: '9月', jaRuby: <>9<ruby>月<rt>がつ</rt></ruby></> },
  { en: 'October', ja: '10月', jaRuby: <>10<ruby>月<rt>がつ</rt></ruby></> },
  { en: 'November', ja: '11月', jaRuby: <>11<ruby>月<rt>がつ</rt></ruby></> },
  { en: 'December', ja: '12月', jaRuby: <>12<ruby>月<rt>がつ</rt></ruby></> },
];

export function getOrdinalSuffix(n: number): string {
  const j = n % 10;
  const k = n % 100;
  if (j === 1 && k !== 11) return `${n}st`;
  if (j === 2 && k !== 12) return `${n}nd`;
  if (j === 3 && k !== 13) return `${n}rd`;
  return `${n}th`;
}

// Weather Condition definitions
export type SkyCondition = 'sunny' | 'mostly_sunny' | 'partly_cloudy' | 'mostly_cloudy' | 'overcast';
export type PrecipitationCondition = 'none' | 'rainy' | 'snowy';
export type TemperatureFeel = 'hot' | 'warm' | 'cool' | 'cold';

export interface SkyOption {
  id: SkyCondition;
  en: string;
  ja: string;
  jaRuby: React.ReactNode;
  emoji: string;
  cloudPct: number;
  cardImageLT: string;
  cardImageHWG: string;
}

export interface PrecipitationOption {
  id: PrecipitationCondition;
  en: string;
  labelEn: string;
  ja: string;
  jaRuby: React.ReactNode;
  emoji: string;
  cardImageLT: string | null;
  cardImageHWG: string | null;
}

export interface TemperatureOption {
  id: TemperatureFeel;
  en: string;
  ja: string;
  jaRuby: React.ReactNode;
  icon: string;
  color: string;
  cardImageLT: string | null;
  cardImageHWG: string;
}

export const SKY_CONDITIONS: SkyOption[] = [
  {
    id: 'sunny',
    en: 'sunny',
    ja: '快晴',
    jaRuby: <><ruby>快晴<rt>かいせい</rt></ruby></>,
    emoji: '☀️',
    cloudPct: 5,
    cardImageLT: 'dic_wb_12nature_sunny_1523_1_c.webp',
    cardImageHWG: 'cards/illustration/hwg5_u02_00_sunny_illust.webp',
  },
  {
    id: 'mostly_sunny',
    en: 'mostly sunny',
    ja: '晴れ',
    jaRuby: <><ruby>晴<rt>は</rt></ruby>れ</>,
    emoji: '🌤️',
    cloudPct: 20,
    cardImageLT: 'dic_wb_12nature_sunny_1523_1_c.webp',
    cardImageHWG: 'cards/illustration/hwg5_u02_00_sunny_illust.webp',
  },
  {
    id: 'partly_cloudy',
    en: 'partly cloudy',
    ja: '晴れ・曇り',
    jaRuby: <><ruby>晴<rt>は</rt></ruby>れ・<ruby>曇<rt>くも</rt></ruby>り</>,
    emoji: '⛅',
    cloudPct: 45,
    cardImageLT: 'dic_wb_12nature_cloudy_1520_1_c.webp',
    cardImageHWG: 'cards/illustration/hwg5_u02_02_cloudy_illust.webp',
  },
  {
    id: 'mostly_cloudy',
    en: 'mostly cloudy',
    ja: '曇りがち',
    jaRuby: <><ruby>曇<rt>くも</rt></ruby>りがち</>,
    emoji: '🌥️',
    cloudPct: 72,
    cardImageLT: 'dic_wb_12nature_cloudy_1520_1_c.webp',
    cardImageHWG: 'cards/illustration/hwg5_u02_02_cloudy_illust.webp',
  },
  {
    id: 'overcast',
    en: 'overcast',
    ja: '曇り',
    jaRuby: <><ruby>曇<rt>くも</rt></ruby>り</>,
    emoji: '☁️',
    cloudPct: 92,
    cardImageLT: 'dic_wb_12nature_cloudy_1520_1_c.webp',
    cardImageHWG: 'cards/illustration/hwg5_u02_02_cloudy_illust.webp',
  },
];

export const PRECIPITATION_CONDITIONS: PrecipitationOption[] = [
  {
    id: 'none',
    en: '',
    labelEn: 'Dry (None)',
    ja: 'なし',
    jaRuby: 'なし',
    emoji: '☀️',
    cardImageLT: null,
    cardImageHWG: null,
  },
  {
    id: 'rainy',
    en: 'rainy',
    labelEn: 'Rainy',
    ja: '雨',
    jaRuby: <><ruby>雨<rt>あめ</rt></ruby></>,
    emoji: '🌧️',
    cardImageLT: 'dic_wb_12nature_rainy_1521_1_c.webp',
    cardImageHWG: 'cards/illustration/hwg5_u02_01_rainy_illust.webp',
  },
  {
    id: 'snowy',
    en: 'snowy',
    labelEn: 'Snowy',
    ja: '雪',
    jaRuby: <><ruby>雪<rt>ゆき</rt></ruby></>,
    emoji: '❄️',
    cardImageLT: 'dic_wb_12nature_snowy_1522_1_c.webp',
    cardImageHWG: 'cards/illustration/hwg5_u02_03_snowy_illust.webp',
  },
];

export const TEMPERATURE_OPTIONS: TemperatureOption[] = [
  {
    id: 'hot',
    en: 'hot',
    ja: '暑い',
    jaRuby: <><ruby>暑<rt>あつ</rt></ruby>い</>,
    icon: '🔥',
    color: 'bg-rose-500',
    cardImageLT: 'dic_4_card_hot_2505_1_c.webp',
    cardImageHWG: 'cards/illustration/hwg5_u02_04_hot_illust.webp',
  },
  {
    id: 'warm',
    en: 'warm',
    ja: '暖かい',
    jaRuby: <><ruby>暖<rt>あたた</rt></ruby>かい</>,
    icon: '🌿',
    color: 'bg-amber-500',
    cardImageLT: null,
    cardImageHWG: 'cards/illustration/hwg5_u02_06_warm_illust.webp',
  },
  {
    id: 'cool',
    en: 'cool',
    ja: '涼しい',
    jaRuby: <><ruby>涼<rt>すず</rt></ruby>しい</>,
    icon: '🍃',
    color: 'bg-teal-500',
    cardImageLT: null,
    cardImageHWG: 'cards/illustration/hwg5_u02_07_cool_illust.webp',
  },
  {
    id: 'cold',
    en: 'cold',
    ja: '寒い',
    jaRuby: <><ruby>寒<rt>さむ</rt></ruby>い</>,
    icon: '❄️',
    color: 'bg-blue-600',
    cardImageLT: 'dic_4_card_cold_2506_1_c.webp',
    cardImageHWG: 'cards/illustration/hwg5_u02_05_cold_illust.webp',
  },
];

export function getWeatherCardImage(
  precipitation: PrecipitationCondition,
  skyCondition: SkyCondition,
  pref: TextbookPreference
): string {
  const precip = PRECIPITATION_CONDITIONS.find((p) => p.id === precipitation);
  if (precip && precipitation !== 'none') {
    return (pref === 'LETSTRY' ? precip.cardImageLT : precip.cardImageHWG) || precip.cardImageLT || precip.cardImageHWG || '';
  }
  const sky = SKY_CONDITIONS.find((s) => s.id === skyCondition) || SKY_CONDITIONS[2];
  return (pref === 'LETSTRY' ? sky.cardImageLT : sky.cardImageHWG) || sky.cardImageLT || sky.cardImageHWG || '';
}

export function getTempCardImage(temp: TemperatureFeel, pref: TextbookPreference): string {
  const opt = TEMPERATURE_OPTIONS.find((t) => t.id === temp);
  if (!opt) return '';
  if (pref === 'LETSTRY') {
    return opt.cardImageLT || opt.cardImageHWG || '';
  }
  return opt.cardImageHWG || opt.cardImageLT || '';
}

export function cloudCoverToSkyCondition(pct: number): SkyCondition {
  if (pct <= 10) return 'sunny';
  if (pct <= 30) return 'mostly_sunny';
  if (pct <= 60) return 'partly_cloudy';
  if (pct <= 85) return 'mostly_cloudy';
  return 'overcast';
}

export function shuffleDeck<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
