import type { GradeLevel, VocabularyItem } from '@data/types';
import {
  buildShapeSvgDataUri,
  normalizeShapeColorKey,
  normalizeShapeTypeKey,
  ShapeColorName,
  ShapeType,
} from '@/components/common/Shape';

export interface JapaneseColorModifier {
  kanji: string;
  hiragana: string;
  ruby: { base: string; ruby?: string }[];
  katakana: string;
  nounKanji: string;
  nounHiragana: string;
}

export interface JapaneseShapeNoun {
  kanji: string;
  hiragana: string;
  ruby: { base: string; ruby?: string }[];
  katakana: string;
}

export const COLOR_JA_MODIFIERS: Record<ShapeColorName, JapaneseColorModifier> = {
  red: {
    kanji: '赤い',
    hiragana: 'あかい',
    ruby: [{ base: '赤', ruby: 'あか' }, { base: 'い' }],
    katakana: 'レッド',
    nounKanji: '赤',
    nounHiragana: 'あか',
  },
  blue: {
    kanji: '青い',
    hiragana: 'あおい',
    ruby: [{ base: '青', ruby: 'あお' }, { base: 'い' }],
    katakana: 'ブルー',
    nounKanji: '青',
    nounHiragana: 'あお',
  },
  yellow: {
    kanji: '黄色い',
    hiragana: 'きいろい',
    ruby: [{ base: '黄色', ruby: 'きいろ' }, { base: 'い' }],
    katakana: 'イエロー',
    nounKanji: '黄色',
    nounHiragana: 'きいろ',
  },
  green: {
    kanji: '緑の',
    hiragana: 'みどりの',
    ruby: [{ base: '緑', ruby: 'みどり' }, { base: 'の' }],
    katakana: 'グリーン',
    nounKanji: '緑',
    nounHiragana: 'みどり',
  },
  orange: {
    kanji: 'オレンジの',
    hiragana: 'オレンジの',
    ruby: [{ base: 'オレンジの' }],
    katakana: 'オレンジ',
    nounKanji: 'オレンジ色',
    nounHiragana: 'オレンジいろ',
  },
  purple: {
    kanji: '紫の',
    hiragana: 'むらさきの',
    ruby: [{ base: '紫', ruby: 'むらさき' }, { base: 'の' }],
    katakana: 'パープル',
    nounKanji: '紫',
    nounHiragana: 'むらさき',
  },
  pink: {
    kanji: 'ピンクの',
    hiragana: 'ピンクの',
    ruby: [{ base: 'ピンクの' }],
    katakana: 'ピンク',
    nounKanji: 'ピンク',
    nounHiragana: 'ピンク',
  },
  brown: {
    kanji: '茶色い',
    hiragana: 'ちゃいろい',
    ruby: [{ base: '茶色', ruby: 'ちゃいろ' }, { base: 'い' }],
    katakana: 'ブラウン',
    nounKanji: '茶色',
    nounHiragana: 'ちゃいろ',
  },
  black: {
    kanji: '黒い',
    hiragana: 'くろい',
    ruby: [{ base: '黒', ruby: 'くろ' }, { base: 'い' }],
    katakana: 'ブラック',
    nounKanji: '黒',
    nounHiragana: 'くろ',
  },
  white: {
    kanji: '白い',
    hiragana: 'しろい',
    ruby: [{ base: '白', ruby: 'しろ' }, { base: 'い' }],
    katakana: 'ホワイト',
    nounKanji: '白',
    nounHiragana: 'しろ',
  },
  gray: {
    kanji: '灰色の',
    hiragana: 'はいいろの',
    ruby: [{ base: '灰色', ruby: 'はいいろ' }, { base: 'の' }],
    katakana: 'グレー',
    nounKanji: '灰色',
    nounHiragana: 'はいいろ',
  },
  grey: {
    kanji: '灰色の',
    hiragana: 'はいいろの',
    ruby: [{ base: '灰色', ruby: 'はいいろ' }, { base: 'の' }],
    katakana: 'グレー',
    nounKanji: '灰色',
    nounHiragana: 'はいいろ',
  },
  gold: {
    kanji: '金色の',
    hiragana: 'きんいろの',
    ruby: [{ base: '金色', ruby: 'きんいろ' }, { base: 'の' }],
    katakana: 'ゴールド',
    nounKanji: '金色',
    nounHiragana: 'きんいろ',
  },
};

export const SHAPE_JA_NOUNS: Record<ShapeType, JapaneseShapeNoun> = {
  circle: {
    kanji: '丸',
    hiragana: 'まる',
    ruby: [{ base: '丸', ruby: 'まる' }],
    katakana: 'サークル',
  },
  triangle: {
    kanji: '三角',
    hiragana: 'さんかく',
    ruby: [{ base: '三角', ruby: 'さんかく' }],
    katakana: 'トライアングル',
  },
  cross: {
    kanji: '十字',
    hiragana: 'じゅうじ',
    ruby: [{ base: '十字', ruby: 'じゅうじ' }],
    katakana: 'クロス',
  },
  heart: {
    kanji: 'ハート',
    hiragana: 'ハート',
    ruby: [{ base: 'ハート' }],
    katakana: 'ハート',
  },
  square: {
    kanji: '四角',
    hiragana: 'しかく',
    ruby: [{ base: '四角', ruby: 'しかく' }],
    katakana: 'スクエア',
  },
  rectangle: {
    kanji: '長方形',
    hiragana: 'ちょうほうけい',
    ruby: [{ base: '長方形', ruby: 'ちょうほうけい' }],
    katakana: 'レクタングル',
  },
  star: {
    kanji: '星',
    hiragana: 'ほし',
    ruby: [{ base: '星', ruby: 'ほし' }],
    katakana: 'スター',
  },
  diamond: {
    kanji: 'ひし形',
    hiragana: 'ひしがた',
    ruby: [{ base: 'ひし' }, { base: '形', ruby: 'がた' }],
    katakana: 'ダイアモンド',
  },
  oval: {
    kanji: 'だ円',
    hiragana: 'だえん',
    ruby: [{ base: 'だ' }, { base: '円', ruby: 'えん' }],
    katakana: 'オーバル',
  },
};

/**
 * Parses a composite phrase like "red star" or "gold oval" into canonical color + shape keys.
 */
export function parseColorShapePhrase(
  raw?: string
): { color: ShapeColorName; shape: ShapeType } | null {
  if (!raw) return null;
  const parts = raw.trim().toLowerCase().replace(/[.!?]/g, '').split(/\s+/);
  if (parts.length !== 2) return null;
  const color = normalizeShapeColorKey(parts[0]);
  const shape = normalizeShapeTypeKey(parts[1]);
  if (!color || !shape) return null;
  return { color, shape };
}

/**
 * Dynamic vector card resolver for composite Color + Shape vocabulary items.
 * Used by `resolveCardImage()` so every game (Speed Flash, Bingo, What's Missing,
 * Concentration, Picture Dictionary, Eigo Arena, etc.) renders crisp SVG shapes.
 */
export function getColorShapeSvgDataUri(english?: string): string | null {
  const parsed = parseColorShapePhrase(english);
  if (!parsed) return null;
  return buildShapeSvgDataUri(parsed.shape, parsed.color);
}

export function isColorVocabWord(word: Pick<VocabularyItem, 'english' | 'category' | 'part_of_speech'>): boolean {
  const key = normalizeShapeColorKey(word.english);
  if (!key) return false;
  if (key === 'orange') {
    return word.category === '09_color_shape' || word.part_of_speech === 'adjective';
  }
  return true;
}

export function isShapeVocabWord(word: Pick<VocabularyItem, 'english'>): boolean {
  return normalizeShapeTypeKey(word.english) !== null;
}

export function formatColorShapeDetails(colorKey: ShapeColorName, shapeKey: ShapeType) {
  const cMeta = COLOR_JA_MODIFIERS[colorKey];
  const sMeta = SHAPE_JA_NOUNS[shapeKey];
  const english = `${colorKey} ${shapeKey}`;
  const ja_kanji = `${cMeta.kanji}${sMeta.kanji}`;
  const ja_hiragana = `${cMeta.hiragana}${sMeta.hiragana}`;
  const en_katakana = `${cMeta.katakana} ${sMeta.katakana}`;
  const ruby = [...cMeta.ruby, ...sMeta.ruby].map((seg) => ({
    base: seg.base,
    ruby: seg.ruby ?? '',
  }));
  const image = buildShapeSvgDataUri(shapeKey, colorKey);

  return {
    id: `cs_${colorKey}_${shapeKey}`,
    english,
    ja_kanji,
    ja_hiragana,
    en_katakana,
    ruby,
    image,
    colorKey,
    shapeKey,
  };
}

export function createSyntheticBonusWord(
  kind: 'gold' | 'oval',
  grades: GradeLevel[] = ['ES_G3']
): VocabularyItem {
  if (kind === 'gold') {
    const meta = COLOR_JA_MODIFIERS.gold;
    const svg = buildShapeSvgDataUri('star', 'gold');
    return {
      id: 'bonus_color_gold',
      english: 'gold',
      canonical_key: 'gold',
      normalized_english: 'gold',
      part_of_speech: 'noun',
      category: '09_color_shape',
      category_name: 'Colors & Shapes',
      ja_kanji: meta.nounKanji,
      ja_hiragana: meta.nounHiragana,
      en_katakana: meta.katakana,
      ruby: [{ base: '金色', ruby: 'きんいろ' }],
      ruby_html: '<ruby>金色<rt>きんいろ</rt></ruby>',
      ruby_text: meta.nounHiragana,
      sound_file: '',
      card_image: svg,
      card_image_kana: '',
      card_image_en: '',
      card_image_bilingual: '',
      card_variants: [],
      token: 'gold',
      lemma: 'gold',
      is_plural: false,
      grades,
      themes: ['Colors'],
      tags: ['color', 'bonus'],
      primary_image: svg,
      primary_audio: '',
      letter_count: 4,
      syllable_count: 1,
      first_letter: 'G',
      is_compound: false,
      phonics_initial: 'g',
      difficulty_tier: 1,
      target_sentences: ['I like gold.'],
      target_dialogues: [{ question: 'What color do you like?', answer: 'I like gold.' }],
      three_hints: {
        category_hint: 'Color',
        feature_hint: 'Shiny like a medal',
        letter_hint: 'G',
      },
    };
  }

  const meta = SHAPE_JA_NOUNS.oval;
  const svg = buildShapeSvgDataUri('oval', 'black', true);
  return {
    id: 'bonus_shape_oval',
    english: 'oval',
    canonical_key: 'oval',
    normalized_english: 'oval',
    part_of_speech: 'noun',
    category: '09_color_shape',
    category_name: 'Colors & Shapes',
    ja_kanji: meta.kanji,
    ja_hiragana: meta.hiragana,
    en_katakana: meta.katakana,
    ruby: [
      { base: 'だ', ruby: '' },
      { base: '円', ruby: 'えん' },
    ],
    ruby_html: 'だ<ruby>円<rt>えん</rt></ruby>',
    ruby_text: meta.hiragana,
    sound_file: '',
    card_image: svg,
    card_image_kana: '',
    card_image_en: '',
    card_image_bilingual: '',
    card_variants: [],
    token: 'oval',
    lemma: 'oval',
    is_plural: false,
    grades,
    themes: ['Shapes'],
    tags: ['shape', 'bonus'],
    primary_image: svg,
    primary_audio: '',
    letter_count: 4,
    syllable_count: 2,
    first_letter: 'O',
    is_compound: false,
    phonics_initial: 'o',
    difficulty_tier: 1,
    target_sentences: ['It is an oval.'],
    target_dialogues: [{ question: 'What shape is this?', answer: 'It is an oval.' }],
    three_hints: {
      category_hint: 'Shape',
      feature_hint: 'Shaped like an egg',
      letter_hint: 'O',
    },
  };
}

export function synthesizeColorShapeVocabItem(
  colorKey: ShapeColorName,
  shapeKey: ShapeType,
  grades: GradeLevel[] = ['ES_G3']
): VocabularyItem {
  const details = formatColorShapeDetails(colorKey, shapeKey);
  const article = /^[aeiou]/i.test(details.english) ? 'an' : 'a';
  const rubyHtml = details.ruby
    .map((seg) => (seg.ruby ? `<ruby>${seg.base}<rt>${seg.ruby}</rt></ruby>` : seg.base))
    .join('');

  return {
    id: details.id,
    english: details.english,
    canonical_key: details.english,
    normalized_english: details.english,
    part_of_speech: 'noun',
    category: '09_color_shape',
    category_name: 'Colors & Shapes',
    ja_kanji: details.ja_kanji,
    ja_hiragana: details.ja_hiragana,
    en_katakana: details.en_katakana,
    ruby: details.ruby,
    ruby_html: rubyHtml,
    ruby_text: details.ja_hiragana,
    sound_file: '',
    card_image: details.image,
    card_image_kana: '',
    card_image_en: '',
    card_image_bilingual: '',
    card_variants: [],
    token: details.english,
    lemma: details.english,
    is_plural: false,
    grades,
    themes: ['Colors & Shapes'],
    tags: ['color_shape_combo', colorKey, shapeKey],
    primary_image: details.image,
    primary_audio: '',
    letter_count: details.english.replace(/\s+/g, '').length,
    syllable_count: 2,
    first_letter: details.english[0].toUpperCase(),
    is_compound: true,
    phonics_initial: details.english[0],
    difficulty_tier: 2,
    article,
    target_sentences: [`I see ${article} ${details.english}.`],
    target_dialogues: [
      { question: 'What is this?', answer: `It is ${article} ${details.english}.` },
    ],
    three_hints: {
      category_hint: `Shape: ${shapeKey}`,
      feature_hint: `Color: ${colorKey}`,
      letter_hint: details.english[0].toUpperCase(),
    },
  };
}

export interface ColorShapeDeckSummary {
  hasColorsInPool: boolean;
  hasShapesInPool: boolean;
  canCombine: boolean;
  colorKeys: ShapeColorName[];
  shapeKeys: ShapeType[];
  comboCount: number;
  nonColorShapeWords: VocabularyItem[];
}

/**
 * Evaluates a base filtered deck (after Studio card exclusions) and computes the
 * active Color & Shape ingredient sets plus optional bonus `gold` & `oval`.
 */
export function inspectColorShapeDeck(
  baseWords: VocabularyItem[],
  options?: {
    includeBonusGold?: boolean;
    includeBonusOval?: boolean;
  }
): ColorShapeDeckSummary {
  const colorSet = new Set<ShapeColorName>();
  const shapeSet = new Set<ShapeType>();
  const nonColorShapeWords: VocabularyItem[] = [];
  let colorShapeCount = 0;

  for (const w of baseWords) {
    const combo = parseColorShapePhrase(w.english);
    if (combo) {
      colorSet.add(combo.color);
      shapeSet.add(combo.shape);
      colorShapeCount++;
      continue;
    }

    if (isColorVocabWord(w)) {
      const cKey = normalizeShapeColorKey(w.english);
      if (cKey) colorSet.add(cKey);
      colorShapeCount++;
    } else if (isShapeVocabWord(w)) {
      const sKey = normalizeShapeTypeKey(w.english);
      if (sKey) shapeSet.add(sKey);
      colorShapeCount++;
    } else if (w.category === '09_color_shape') {
      // Generic 09_color_shape words like "round" or "shapes"
      colorShapeCount++;
    } else {
      nonColorShapeWords.push(w);
    }
  }

  const baseColorCount = colorSet.size;
  const baseShapeCount = shapeSet.size;
  const ratio = baseWords.length > 0 ? colorShapeCount / baseWords.length : 0;
  const canCombine = baseColorCount >= 2 && baseShapeCount >= 2 && ratio >= 0.35;

  if (canCombine) {
    if (options?.includeBonusGold) colorSet.add('gold');
    if (options?.includeBonusOval) shapeSet.add('oval');
  }

  const colorKeys = Array.from(colorSet);
  const shapeKeys = Array.from(shapeSet);

  return {
    hasColorsInPool: baseColorCount > 0,
    hasShapesInPool: baseShapeCount > 0,
    canCombine,
    colorKeys,
    shapeKeys,
    comboCount: canCombine ? colorKeys.length * shapeKeys.length : 0,
    nonColorShapeWords,
  };
}

/**
 * Builds the active combined Color × Shape `VocabularyItem[]` deck for all platform games.
 * Preserves any non-color/shape words if the teacher bundled two mixed units together.
 */
export function buildCombinedColorShapeDeck(
  baseWords: VocabularyItem[],
  activeGrade: GradeLevel,
  options?: {
    includeBonusGold?: boolean;
    includeBonusOval?: boolean;
  }
): VocabularyItem[] {
  const summary = inspectColorShapeDeck(baseWords, options);
  if (!summary.canCombine) return baseWords;

  const combos: VocabularyItem[] = [];
  for (const cKey of summary.colorKeys) {
    for (const sKey of summary.shapeKeys) {
      combos.push(synthesizeColorShapeVocabItem(cKey, sKey, [activeGrade]));
    }
  }

  return [...combos, ...summary.nonColorShapeWords];
}
