import test from 'node:test';
import assert from 'node:assert/strict';
import type { CategoryKey, PartOfSpeech, VocabularyItem } from '@data/types';
import type { QuizHostSettings } from './types';
import {
  analyzeColorShapePool,
  formatColorShapePair,
  pickColorShapeDistractors,
} from './colorShapeGenerator';
import { generateQuizQuestions } from './questionGenerator';

const makeVocab = (
  id: string,
  english: string,
  category: CategoryKey = '09_color_shape',
  pos: PartOfSpeech = 'noun'
): VocabularyItem => ({
  id,
  english,
  canonical_key: english.toLowerCase(),
  normalized_english: english.toLowerCase(),
  part_of_speech: pos,
  category,
  category_name: category === '09_color_shape' ? 'Colors & Shapes' : 'Other',
  ja_kanji: english,
  ja_hiragana: english,
  en_katakana: english,
  ruby: [{ base: english, ruby: '' }],
  ruby_html: english,
  ruby_text: english,
  sound_file: `/media/audio/${english}.mp3`,
  card_image: `/cards/illustration/${english}_illust.png`,
  card_image_kana: '',
  card_image_en: '',
  card_image_bilingual: '',
  card_variants: [],
  token: english,
  lemma: english.toLowerCase(),
  is_plural: false,
  grades: ['ES_G3'],
  themes: [],
  tags: [],
  primary_image: `/cards/illustration/${english}_illust.png`,
  primary_audio: `/media/audio/${english}.mp3`,
  letter_count: english.length,
  syllable_count: 1,
  first_letter: english[0],
  is_compound: false,
  phonics_initial: english[0],
  difficulty_tier: 1,
  target_sentences: [],
  target_dialogues: [],
  three_hints: { category_hint: '', feature_hint: '', letter_hint: english[0].toUpperCase() },
});

const COLOR_WORDS = [
  makeVocab('c_red', 'red'),
  makeVocab('c_blue', 'blue'),
  makeVocab('c_yellow', 'yellow'),
  makeVocab('c_green', 'green'),
  makeVocab('c_pink', 'pink'),
];

const SHAPE_WORDS = [
  makeVocab('s_circle', 'circle'),
  makeVocab('s_triangle', 'triangle'),
  makeVocab('s_star', 'star'),
  makeVocab('s_heart', 'heart'),
];

const BASE_SETTINGS: QuizHostSettings = {
  subject: 'ENGLISH',
  questionCount: 8,
  timeLimitSeconds: 15,
  gameMode: 'INDIVIDUAL',
  deliveryStream: 'STREAM_B_MULTIPLAYER',
  ipadDisplayMode: 'MIRRORED',
  promptTypes: ['IMAGE_ONLY'],
  choiceImageMode: 'AUTO_CLEVER',
  englishReadingAid: 'SPELLING_ONLY',
  awardToggles: { effortGrowth: true, skillChallenge: true, funSurprise: true },
};

test('analyzeColorShapePool auto-activates for Colors & Shapes decks and stays off for single-dimension or grade-wide decks', () => {
  // Pure Colors & Shapes deck
  const pure = analyzeColorShapePool([...COLOR_WORDS, ...SHAPE_WORDS]);
  assert.equal(pure.shouldAutoCombine, true);
  assert.equal(pure.isPureColorShapePool, true);
  assert.equal(pure.colors.length, 5);
  assert.equal(pure.shapes.length, 4);

  // Colors only (no shapes) -> off
  const colorsOnly = analyzeColorShapePool(COLOR_WORDS);
  assert.equal(colorsOnly.shouldAutoCombine, false);

  // Shapes only (no colors) -> off
  const shapesOnly = analyzeColorShapePool(SHAPE_WORDS);
  assert.equal(shapesOnly.shouldAutoCombine, false);

  // Mixed 2-unit deck (e.g. G3 "I like blue." + "This is for you.") -> ~45% color/shape -> auto-activates (mixed)
  const otherWords = Array.from({ length: 11 }, (_, i) =>
    makeVocab(`o_${i}`, `word${i}`, '03_fooddrink')
  );
  const mixedTwoUnits = analyzeColorShapePool([...COLOR_WORDS, ...SHAPE_WORDS, ...otherWords]);
  assert.equal(mixedTwoUnits.shouldAutoCombine, true);
  assert.equal(mixedTwoUnits.isPureColorShapePool, false);

  // Grade-wide deck (~12% color/shape) -> off
  const gradeWideOthers = Array.from({ length: 70 }, (_, i) =>
    makeVocab(`g_${i}`, `vocab${i}`, '03_fooddrink')
  );
  const gradeWide = analyzeColorShapePool([...COLOR_WORDS, ...SHAPE_WORDS, ...gradeWideOthers]);
  assert.equal(gradeWide.shouldAutoCombine, false);
});

test('pickColorShapeDistractors implements all 4 blueprints with distinct pairs and farthest-first elimination order', () => {
  const analysis = analyzeColorShapePool([...COLOR_WORDS, ...SHAPE_WORDS]);
  const target = { color: analysis.colors[0], shape: analysis.shapes[2] }; // red star

  // 1. SYMMETRIC_2X2: exact 2-2 color counts and 2-2 shape counts
  const sym = pickColorShapeDistractors(target, analysis.colors, analysis.shapes, {
    blueprint: 'SYMMETRIC_2X2',
  });
  assert.equal(sym.blueprint, 'SYMMETRIC_2X2');
  const symAll = [target, ...sym.distractors];
  const symColors = new Set(symAll.map((p) => p.color.key));
  const symShapes = new Set(symAll.map((p) => p.shape.key));
  assert.equal(symColors.size, 2);
  assert.equal(symShapes.size, 2);
  // First distractor (eliminated first) is both-wrong
  assert.notEqual(sym.distractors[0].color.key, target.color.key);
  assert.notEqual(sym.distractors[0].shape.key, target.shape.key);

  // 2. ASYMMETRIC_2X2: 1 both-wrong (first), 1 same-color, 1 same-shape
  const asym = pickColorShapeDistractors(target, analysis.colors, analysis.shapes, {
    blueprint: 'ASYMMETRIC_2X2',
  });
  assert.equal(asym.blueprint, 'ASYMMETRIC_2X2');
  assert.notEqual(asym.distractors[0].color.key, target.color.key);
  assert.notEqual(asym.distractors[0].shape.key, target.shape.key);
  const asymPartials = asym.distractors.slice(1);
  assert.equal(
    asymPartials.some((p) => p.color.key === target.color.key && p.shape.key !== target.shape.key),
    true
  );
  assert.equal(
    asymPartials.some((p) => p.color.key !== target.color.key && p.shape.key === target.shape.key),
    true
  );

  // 3. COLOR_LOCK: 3 options share target color (breaks duplicate-count exploit)
  const colorLock = pickColorShapeDistractors(target, analysis.colors, analysis.shapes, {
    blueprint: 'COLOR_LOCK',
  });
  assert.equal(colorLock.blueprint, 'COLOR_LOCK');
  const sameColorCount = [target, ...colorLock.distractors].filter(
    (p) => p.color.key === target.color.key
  ).length;
  assert.equal(sameColorCount, 3);

  // 4. SHAPE_LOCK: 3 options share target shape
  const shapeLock = pickColorShapeDistractors(target, analysis.colors, analysis.shapes, {
    blueprint: 'SHAPE_LOCK',
  });
  assert.equal(shapeLock.blueprint, 'SHAPE_LOCK');
  const sameShapeCount = [target, ...shapeLock.distractors].filter(
    (p) => p.shape.key === target.shape.key
  ).length;
  assert.equal(sameShapeCount, 3);

  // 5. Tiny 2x2 pool gracefully downgrades to SYMMETRIC_2X2 with 4 unique options
  const tiny = pickColorShapeDistractors(
    { color: analysis.colors[0], shape: analysis.shapes[0] },
    analysis.colors.slice(0, 2),
    analysis.shapes.slice(0, 2),
    { blueprint: 'ASYMMETRIC_2X2' }
  );
  assert.equal(tiny.blueprint, 'SYMMETRIC_2X2');
  const tinyKeys = new Set([
    `${analysis.colors[0].key}_${analysis.shapes[0].key}`,
    ...tiny.distractors.map((d) => `${d.color.key}_${d.shape.key}`),
  ]);
  assert.equal(tinyKeys.size, 4);
});

test('formatColorShapePair generates natural Japanese modifiers, ruby furigana, and SVG data URI', () => {
  const analysis = analyzeColorShapePool([...COLOR_WORDS, ...SHAPE_WORDS]);
  const redStar = formatColorShapePair({
    color: analysis.colors.find((c) => c.key === 'red')!,
    shape: analysis.shapes.find((s) => s.key === 'star')!,
  });
  assert.equal(redStar.english, 'red star');
  assert.equal(redStar.ja_kanji, '赤い星');
  assert.equal(redStar.ja_hiragana, 'あかいほし');
  assert.equal(redStar.image.startsWith('data:image/svg+xml;charset=utf-8,'), true);

  const greenTriangle = formatColorShapePair({
    color: analysis.colors.find((c) => c.key === 'green')!,
    shape: analysis.shapes.find((s) => s.key === 'triangle')!,
  });
  assert.equal(greenTriangle.ja_kanji, '緑の三角');
  assert.equal(greenTriangle.ja_hiragana, 'みどりのさんかく');
});

test('generateQuizQuestions automatically produces Color+Shape combo questions and preserves anti-cheat invariants', () => {
  const pool = [...COLOR_WORDS, ...SHAPE_WORDS];

  // IMAGE_ONLY: SVG promptImage on prompt, NO images on options
  const imageQs = generateQuizQuestions(pool, {
    ...BASE_SETTINGS,
    promptTypes: ['IMAGE_ONLY'],
    questionCount: 6,
  });
  assert.equal(imageQs.length, 6);
  for (const q of imageQs) {
    assert.ok(q.promptImage?.startsWith('data:image/svg+xml;charset=utf-8,'));
    assert.equal(q.options.length, 4);
    assert.equal(new Set(q.options.map((o) => o.id)).size, 4);
    assert.equal(q.distractorOptionIds?.includes(q.correctOptionId!), false);
    for (const opt of q.options) {
      assert.equal(opt.image, undefined);
    }
  }

  // AUDIO_ONLY with AUTO_CLEVER: SVG images on options, TTS phrase on targetWordEnglish
  const audioQs = generateQuizQuestions(pool, {
    ...BASE_SETTINGS,
    promptTypes: ['AUDIO_ONLY'],
    choiceImageMode: 'AUTO_CLEVER',
    questionCount: 4,
  });
  assert.equal(audioQs.length, 4);
  for (const q of audioQs) {
    assert.equal(q.promptImage, undefined);
    assert.equal(q.promptSound, undefined);
    assert.match(q.targetWordEnglish, /^[a-z]+ [a-z]+$/);
    for (const opt of q.options) {
      assert.ok(opt.image?.startsWith('data:image/svg+xml;charset=utf-8,'));
    }
  }

  // EN_TO_JA: NO promptImage and NO option images (prevents picture cheating)
  const enToJaQs = generateQuizQuestions(pool, {
    ...BASE_SETTINGS,
    promptTypes: ['EN_TO_JA'],
    choiceImageMode: 'AUTO_CLEVER',
    questionCount: 4,
  });
  assert.equal(enToJaQs.length, 4);
  for (const q of enToJaQs) {
    assert.equal(q.promptImage, undefined);
    for (const opt of q.options) {
      assert.equal(opt.image, undefined);
    }
  }

  // Respects combineColorShapes = false (Studio toggle OFF -> separate single-word questions)
  const uncombinedQs = generateQuizQuestions(
    pool,
    {
      ...BASE_SETTINGS,
      promptTypes: ['JA_MEANING'],
      questionCount: 4,
    },
    'ES_G3',
    [],
    false
  );
  assert.equal(uncombinedQs.length, 4);
  for (const q of uncombinedQs) {
    assert.equal(q.targetWordEnglish.includes(' '), false);
  }
});

test('buildCombinedColorShapeDeck includes bonus gold & oval and powers Eigo Arena + Trouble Words Rematch', async () => {
  const { buildCombinedColorShapeDeck, getColorShapeSvgDataUri } = await import('@/utils/colorShapeDeck');
  const pool = [...COLOR_WORDS, ...SHAPE_WORDS]; // 5 colors x 4 shapes

  const combined = buildCombinedColorShapeDeck(pool, 'ES_G3', {
    includeBonusGold: true,
    includeBonusOval: true,
  });
  // (5 + 1 gold) * (4 + 1 oval) = 30 combos
  assert.equal(combined.length, 30);

  const goldOval = combined.find((w) => w.id === 'cs_gold_oval');
  assert.ok(goldOval);
  assert.equal(goldOval.english, 'gold oval');
  assert.equal(goldOval.ja_kanji, '金色のだ円');
  assert.equal(goldOval.primary_image.startsWith('data:image/svg+xml;charset=utf-8,'), true);
  assert.equal(getColorShapeSvgDataUri('gold oval')?.startsWith('data:image/svg+xml;charset=utf-8,'), true);

  // Trouble Words Rematch with just 1 missed combo + full combined fallback pool
  const rematchQs = generateQuizQuestions(
    [goldOval],
    {
      ...BASE_SETTINGS,
      promptTypes: ['IMAGE_ONLY'],
      questionCount: 3,
    },
    'ES_G3',
    combined,
    true
  );
  assert.equal(rematchQs.length, 3);
  for (const q of rematchQs) {
    assert.equal(q.targetWordEnglish, 'gold oval');
    assert.equal(q.options.length, 4);
    assert.equal(new Set(q.options.map((o) => o.id)).size, 4);
  }
});

