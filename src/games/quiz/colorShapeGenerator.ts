import { VocabularyItem } from '@data/types';
import {
  normalizeShapeColorKey,
  normalizeShapeTypeKey,
  ShapeColorName,
  ShapeType,
} from '@/components/common/Shape';
import {
  COLOR_JA_MODIFIERS,
  formatColorShapeDetails,
  parseColorShapePhrase,
  SHAPE_JA_NOUNS,
} from '@/utils/colorShapeDeck';
import { arrangeOptions } from './optionOrder';
import {
  OPTION_STYLES,
  PromptType,
  QuizHostSettings,
  QuizOption,
  QuizQuestion,
} from './types';

export type ColorShapeBlueprint =
  | 'SYMMETRIC_2X2'
  | 'ASYMMETRIC_2X2'
  | 'COLOR_LOCK'
  | 'SHAPE_LOCK';

export interface ColorEntry {
  key: ShapeColorName;
  word: VocabularyItem;
}

export interface ShapeEntry {
  key: ShapeType;
  word: VocabularyItem;
}

export interface ColorShapePair {
  color: ColorEntry;
  shape: ShapeEntry;
}

export interface ColorShapePoolAnalysis {
  colors: ColorEntry[];
  shapes: ShapeEntry[];
  colorWordIds: Set<string>;
  shapeWordIds: Set<string>;
  /** Maps already-synthesized combo item IDs (e.g. `cs_gold_star`) to their exact pair. */
  preSynthesizedPairs: Map<string, ColorShapePair>;
  /** True when the pool contains pre-synthesized Color+Shape combo cards from VocabularyContext. */
  hasPreSynthesizedCombos: boolean;
  /** True when the deck is predominantly Colors & Shapes and contains ≥2 of each. */
  shouldAutoCombine: boolean;
  /** True when every word in the pool belongs to Colors & Shapes (e.g., 09_color_shape or Colors + Shapes units). */
  isPureColorShapePool: boolean;
}

const BLUEPRINT_WEIGHTS: { blueprint: ColorShapeBlueprint; weight: number }[] = [
  { blueprint: 'SYMMETRIC_2X2', weight: 0.35 },
  { blueprint: 'ASYMMETRIC_2X2', weight: 0.30 },
  { blueprint: 'COLOR_LOCK', weight: 0.20 },
  { blueprint: 'SHAPE_LOCK', weight: 0.15 },
];

const COMPATIBLE_PROMPT_TYPES: PromptType[] = [
  'IMAGE_ONLY',
  'AUDIO_ONLY',
  'JA_MEANING',
  'EN_TO_JA',
  'EN_WORD',
  'SHORT_CLOZE',
  'THREE_HINTS',
];

function shuffleWithRng<T>(items: T[], rng: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Inspects a vocabulary pool (plus optional fallbackPool for Trouble Words Rematch)
 * to determine whether Eigo Arena should build composite Color + Shape questions
 * using our 4 weighted distractor blueprints.
 *
 * Recognizes BOTH:
 * - Pre-synthesized combo decks from Lesson Deck Studio (`cs_red_star`, `cs_gold_oval`, ...)
 * - Raw Color + Shape ingredient pools (`red`, `blue`, `star`, `circle`, ...) when ≥35% of the pool
 */
export function analyzeColorShapePool(
  pool: VocabularyItem[],
  fallbackPool: VocabularyItem[] = []
): ColorShapePoolAnalysis {
  const colorsByKey = new Map<ShapeColorName, ColorEntry>();
  const shapesByKey = new Map<ShapeType, ShapeEntry>();
  const colorWordIds = new Set<string>();
  const shapeWordIds = new Set<string>();
  const preSynthesizedPairs = new Map<string, ColorShapePair>();
  let colorShapeCategoryCount = 0;
  let preSynthesizedCount = 0;

  const registerComboFromWord = (w: VocabularyItem, trackAsTarget: boolean): boolean => {
    const combo = parseColorShapePhrase(w.english);
    if (!combo) return false;
    if (!colorsByKey.has(combo.color)) {
      colorsByKey.set(combo.color, { key: combo.color, word: w });
    }
    if (!shapesByKey.has(combo.shape)) {
      shapesByKey.set(combo.shape, { key: combo.shape, word: w });
    }
    if (trackAsTarget) {
      preSynthesizedPairs.set(w.id, {
        color: colorsByKey.get(combo.color)!,
        shape: shapesByKey.get(combo.shape)!,
      });
      preSynthesizedCount++;
      colorShapeCategoryCount++;
    }
    return true;
  };

  for (const w of pool) {
    if (registerComboFromWord(w, true)) continue;

    const isColorShapeCat = w.category === '09_color_shape';
    const colorKey = normalizeShapeColorKey(w.english);
    const shapeKey = normalizeShapeTypeKey(w.english);

    // Avoid treating fruit "orange" (03_fooddrink) as a color unless it's in 09_color_shape
    const allowAsColor = Boolean(
      colorKey && (colorKey !== 'orange' || isColorShapeCat || w.part_of_speech === 'adjective')
    );

    if (allowAsColor && colorKey) {
      colorWordIds.add(w.id);
      if (!colorsByKey.has(colorKey)) {
        colorsByKey.set(colorKey, { key: colorKey, word: w });
      }
      colorShapeCategoryCount++;
    } else if (shapeKey) {
      shapeWordIds.add(w.id);
      if (!shapesByKey.has(shapeKey)) {
        shapesByKey.set(shapeKey, { key: shapeKey, word: w });
      }
      colorShapeCategoryCount++;
    } else if (isColorShapeCat) {
      colorShapeCategoryCount++;
    }
  }

  // If the primary pool has pre-synthesized combo cards (e.g., Trouble Words Rematch with 1-2 missed combos),
  // enrich color/shape distractor pools from fallbackPool so blueprints always have ≥2 colors & ≥2 shapes.
  if (preSynthesizedCount > 0 && (colorsByKey.size < 3 || shapesByKey.size < 3)) {
    for (const fw of fallbackPool) {
      if (registerComboFromWord(fw, false)) continue;
      const isColorShapeCat = fw.category === '09_color_shape';
      const colorKey = normalizeShapeColorKey(fw.english);
      const shapeKey = normalizeShapeTypeKey(fw.english);
      if (colorKey && (colorKey !== 'orange' || isColorShapeCat) && !colorsByKey.has(colorKey)) {
        colorsByKey.set(colorKey, { key: colorKey, word: fw });
      } else if (shapeKey && !shapesByKey.has(shapeKey)) {
        shapesByKey.set(shapeKey, { key: shapeKey, word: fw });
      }
    }
  }

  const colors = Array.from(colorsByKey.values());
  const shapes = Array.from(shapesByKey.values());
  const ratio = pool.length > 0 ? colorShapeCategoryCount / pool.length : 0;
  const hasPreSynthesizedCombos = preSynthesizedCount > 0;
  const shouldAutoCombine =
    colors.length >= 2 &&
    shapes.length >= 2 &&
    (hasPreSynthesizedCombos || ratio >= 0.35);
  const isPureColorShapePool = shouldAutoCombine && colorShapeCategoryCount === pool.length;

  return {
    colors,
    shapes,
    colorWordIds,
    shapeWordIds,
    preSynthesizedPairs,
    hasPreSynthesizedCombos,
    shouldAutoCombine,
    isPureColorShapePool,
  };
}

export function formatColorShapePair(pair: ColorShapePair): {
  id: string;
  english: string;
  ja_kanji: string;
  ja_hiragana: string;
  en_katakana: string;
  ruby: { base: string; ruby: string }[];
  image: string;
} {
  const details = formatColorShapeDetails(pair.color.key, pair.shape.key);
  return {
    id: details.id,
    english: details.english,
    ja_kanji: details.ja_kanji,
    ja_hiragana: details.ja_hiragana,
    en_katakana: details.en_katakana,
    ruby: details.ruby,
    image: details.image,
  };
}

export function selectDistractorBlueprint(
  colorCount: number,
  shapeCount: number,
  rng: () => number = Math.random
): ColorShapeBlueprint {
  const eligible = BLUEPRINT_WEIGHTS.filter(({ blueprint }) => {
    if (blueprint === 'SYMMETRIC_2X2') return colorCount >= 2 && shapeCount >= 2;
    if (blueprint === 'ASYMMETRIC_2X2') return colorCount >= 3 && shapeCount >= 3;
    if (blueprint === 'COLOR_LOCK') return colorCount >= 2 && shapeCount >= 3;
    if (blueprint === 'SHAPE_LOCK') return colorCount >= 3 && shapeCount >= 2;
    return false;
  });

  if (eligible.length === 0) return 'SYMMETRIC_2X2';

  const totalWeight = eligible.reduce((sum, item) => sum + item.weight, 0);
  let roll = rng() * totalWeight;
  for (const item of eligible) {
    roll -= item.weight;
    if (roll <= 0) return item.blueprint;
  }
  return eligible[eligible.length - 1].blueprint;
}

/**
 * Generates 3 pedagogically structured distractors for a target `(color, shape)` pair
 * using a weighted mix of 4 blueprints so students must decode BOTH words while
 * preventing "duplicate-count" test-taking exploits.
 *
 * Returns `distractors` ordered from **farthest -> closest** so Eigo Arena's
 * `HALFWAY` and `GRADUAL` elimination modes remove the easiest distractor first
 * and preserve a meaningful 50/50 contrast at the end.
 */
export function pickColorShapeDistractors(
  target: ColorShapePair,
  colors: ColorEntry[],
  shapes: ShapeEntry[],
  options?: {
    blueprint?: ColorShapeBlueprint;
    rng?: () => number;
  }
): {
  blueprint: ColorShapeBlueprint;
  distractors: [ColorShapePair, ColorShapePair, ColorShapePair];
} {
  const rng = options?.rng ?? Math.random;
  const otherColors = shuffleWithRng(
    colors.filter((c) => c.key !== target.color.key),
    rng
  );
  const otherShapes = shuffleWithRng(
    shapes.filter((s) => s.key !== target.shape.key),
    rng
  );

  let blueprint =
    options?.blueprint ?? selectDistractorBlueprint(colors.length, shapes.length, rng);

  // Gracefully downgrade requested blueprint if the active pool has <3 colors or <3 shapes
  if (blueprint === 'ASYMMETRIC_2X2' && (otherColors.length < 2 || otherShapes.length < 2)) {
    blueprint = 'SYMMETRIC_2X2';
  } else if (blueprint === 'COLOR_LOCK' && otherShapes.length < 2) {
    blueprint = 'SYMMETRIC_2X2';
  } else if (blueprint === 'SHAPE_LOCK' && otherColors.length < 2) {
    blueprint = 'SYMMETRIC_2X2';
  }

  const c1 = target.color;
  const s1 = target.shape;
  const c2 = otherColors[0];
  const s2 = otherShapes[0];
  const c3 = otherColors[1] ?? c2;
  const s3 = otherShapes[1] ?? s2;

  switch (blueprint) {
    case 'ASYMMETRIC_2X2': {
      const partials: [ColorShapePair, ColorShapePair] =
        rng() < 0.5
          ? [{ color: c1, shape: s2 }, { color: c2, shape: s1 }]
          : [{ color: c2, shape: s1 }, { color: c1, shape: s2 }];
      return {
        blueprint,
        distractors: [{ color: c3, shape: s3 }, partials[0], partials[1]],
      };
    }
    case 'COLOR_LOCK':
      return {
        blueprint,
        distractors: [
          { color: c1, shape: s3 },
          { color: c2, shape: s1 },
          { color: c1, shape: s2 },
        ],
      };
    case 'SHAPE_LOCK':
      return {
        blueprint,
        distractors: [
          { color: c3, shape: s1 },
          { color: c1, shape: s2 },
          { color: c2, shape: s1 },
        ],
      };
    case 'SYMMETRIC_2X2':
    default: {
      const partials: [ColorShapePair, ColorShapePair] =
        rng() < 0.5
          ? [{ color: c1, shape: s2 }, { color: c2, shape: s1 }]
          : [{ color: c2, shape: s1 }, { color: c1, shape: s2 }];
      return {
        blueprint: 'SYMMETRIC_2X2',
        distractors: [{ color: c2, shape: s2 }, partials[0], partials[1]],
      };
    }
  }
}

/**
 * Generates an ordered list of unique `(color, shape)` targets, reshuffling fresh
 * cycles cleanly if `count` exceeds available pairs.
 */
export function buildColorShapeTargetPairs(
  colors: ColorEntry[],
  shapes: ShapeEntry[],
  count: number,
  rng: () => number = Math.random,
  explicitPairs?: ColorShapePair[]
): ColorShapePair[] {
  const allPairs: ColorShapePair[] =
    explicitPairs && explicitPairs.length > 0
      ? explicitPairs
      : (() => {
          const pairs: ColorShapePair[] = [];
          for (const color of colors) {
            for (const shape of shapes) {
              pairs.push({ color, shape });
            }
          }
          return pairs;
        })();

  if (allPairs.length === 0) return [];

  const targetCount =
    count === -1
      ? Math.min(allPairs.length, Math.max(colors.length, shapes.length) * 2)
      : count;
  const result: ColorShapePair[] = [];
  while (result.length < targetCount) {
    const remaining = targetCount - result.length;
    result.push(...shuffleWithRng(allPairs, rng).slice(0, remaining));
  }
  return result;
}

export function buildColorShapeComboQuestion(params: {
  target: ColorShapePair;
  colors: ColorEntry[];
  shapes: ShapeEntry[];
  settings: QuizHostSettings;
  questionIndex: number;
  totalQuestions: number;
  hostLayoutSeed: string;
  rng?: () => number;
}): QuizQuestion {
  const {
    target,
    colors,
    shapes,
    settings,
    questionIndex,
    totalQuestions,
    hostLayoutSeed,
    rng = Math.random,
  } = params;

  const compatibleTypes = settings.promptTypes.filter((p) =>
    COMPATIBLE_PROMPT_TYPES.includes(p)
  );
  const chosenPromptType: PromptType =
    compatibleTypes.length > 0
      ? compatibleTypes[Math.floor(rng() * compatibleTypes.length)]
      : 'IMAGE_ONLY';

  const { distractors } = pickColorShapeDistractors(target, colors, shapes, { rng });
  const formattedTarget = formatColorShapePair(target);
  const formattedDistractors = distractors.map(formatColorShapePair);

  const allowChoiceImages =
    settings.choiceImageMode !== 'TEXT_ONLY' &&
    chosenPromptType !== 'EN_TO_JA' &&
    chosenPromptType !== 'EN_WORD' &&
    chosenPromptType !== 'IMAGE_ONLY' &&
    chosenPromptType !== 'SHORT_CLOZE';

  const distractorOptionIds = formattedDistractors.slice(0, 2).map((d) => d.id);

  const rawOptions: QuizOption[] = shuffleWithRng(
    [formattedTarget, ...formattedDistractors],
    rng
  ).map((entry, idx) => {
    const style = OPTION_STYLES[idx % OPTION_STYLES.length];
    return {
      id: entry.id,
      english: entry.english,
      ja_kanji: entry.ja_kanji,
      ja_hiragana: entry.ja_hiragana,
      en_katakana: entry.en_katakana,
      ruby: entry.ruby,
      image: allowChoiceImages ? entry.image : undefined,
      sound: undefined,
      symbol: style.symbol,
      color: style.color,
    };
  });

  const options = arrangeOptions(
    rawOptions,
    formattedTarget.id,
    hostLayoutSeed,
    questionIndex,
    false
  );

  let promptText = '';
  let promptSubtext = '';
  let promptImage: string | undefined = undefined;
  let threeHints: { en: string; ja: string }[] | undefined = undefined;

  switch (chosenPromptType) {
    case 'IMAGE_ONLY':
      promptText = 'What is this?';
      promptSubtext = '色と形に合う英語をえらぼう！';
      promptImage = formattedTarget.image;
      break;
    case 'AUDIO_ONLY':
      promptText = 'Listen carefully! (よく聞いてね)';
      promptSubtext = '聞こえた色と形をえらぼう！';
      break;
    case 'JA_MEANING':
      promptText = formattedTarget.ja_kanji;
      promptSubtext =
        formattedTarget.ja_kanji !== formattedTarget.ja_hiragana
          ? formattedTarget.ja_hiragana
          : 'What is it in English?';
      break;
    case 'EN_TO_JA':
    case 'EN_WORD':
      promptText = formattedTarget.english;
      promptSubtext = `[ ${formattedTarget.en_katakana} ] 正しい日本語の意味は？`;
      break;
    case 'SHORT_CLOZE': {
      const article = /^[aeiou]/i.test(formattedTarget.english) ? 'an' : 'a';
      promptText = `"I see ${article} [ ? ]." （${formattedTarget.ja_kanji}）`;
      promptSubtext = '[ ? ] に入る正しい英語をえらぼう！';
      break;
    }
    case 'THREE_HINTS': {
      const colorJa = COLOR_JA_MODIFIERS[target.color.key].nounKanji;
      const shapeJa = SHAPE_JA_NOUNS[target.shape.key].kanji;
      threeHints = [
        {
          en: `It is a ${target.shape.key}.`,
          ja: `形（かたち）は「${shapeJa}」です。`,
        },
        {
          en: `Its color is ${target.color.key}.`,
          ja: `色（いろ）は「${colorJa}」です。`,
        },
        {
          en: `Big Hint: In Japanese, this is "${formattedTarget.ja_kanji}"!`,
          ja: `【大ヒント！】 日本語で「${formattedTarget.ja_kanji}」です！`,
        },
      ];
      promptText = `🔍 It is ${target.color.key} and shaped like a ${target.shape.key}.`;
      promptSubtext = `ヒント: 色は「${colorJa}」、形は「${shapeJa}」`;
      break;
    }
  }

  return {
    questionIndex,
    totalQuestions,
    targetWordId: formattedTarget.id,
    targetWordEnglish: formattedTarget.english,
    targetWordJa: formattedTarget.ja_kanji,
    targetWordHiragana: formattedTarget.ja_hiragana,
    targetWordKatakana: formattedTarget.en_katakana,
    targetWordRuby: formattedTarget.ruby,
    promptType: chosenPromptType,
    promptText,
    promptSubtext,
    promptImage,
    promptSound: undefined,
    threeHints,
    options,
    correctOptionId: formattedTarget.id,
    distractorOptionIds,
    englishReadingAid: settings.englishReadingAid || 'SPELLING_ONLY',
    startTime: 0,
    timeLimitMs: settings.timeLimitSeconds * 1000,
  };
}
