import test from 'node:test';
import assert from 'node:assert/strict';
import type { MathDomain, MathGrade, MathLanguageMode } from './mathTypes';
import {
  TOPIC_REGISTRY,
  generateMathQuestions,
  parseComparableMathValue,
  tokenizeMathRuby,
} from './mathGenerator';
import {
  createAngleDiagramSvg,
  createAreaDiagramSvg,
  createBasicShapeSvg,
  createClockSvg,
  createFractionBarSvg,
  createSymmetryDiagramSvg,
  createVolumeBoxSvg,
} from './mathDiagrams';

const GRADES: MathGrade[] = ['G1', 'G2', 'G3', 'G4', 'G5', 'G6'];
const DOMAINS: MathDomain[] = [
  'NUMBERS_CALC',
  'QUANTITIES_MEASUREMENT',
  'GEOMETRIC_FIGURES',
  'MATHEMATICAL_RELATIONS',
];
const LANGUAGES: MathLanguageMode[] = ['JA', 'EN'];
const SVG_DATA_PREFIX = 'data:image/svg+xml;charset=utf-8,';

function assertValidSvgDataUri(uri: string, label: string): void {
  assert.ok(uri.startsWith(SVG_DATA_PREFIX), `${label}: promptImage must use UTF-8 SVG data URI prefix`);
  const decoded = decodeURIComponent(uri.slice(SVG_DATA_PREFIX.length));
  assert.ok(decoded.startsWith('<svg'), `${label}: decoded SVG must start with <svg`);
  assert.ok(decoded.endsWith('</svg>'), `${label}: decoded SVG must end with </svg>`);
}

function hasParenthetical(text: string): boolean {
  return /\([^)]+\)/.test(text) || /（[^）]+）/.test(text);
}

test('TOPIC_REGISTRY covers all 24 MEXT Grade x Domain cells', () => {
  for (const grade of GRADES) {
    for (const domain of DOMAINS) {
      const matching = TOPIC_REGISTRY.filter((t) => t.grade === grade && t.domain === domain);
      assert.ok(
        matching.length >= 1,
        `Missing topic coverage for ${grade} × ${domain}`
      );
    }
  }
});

test('Every registered topic passes 100-iteration fuzz validation in JA and EN', () => {
  for (const topic of TOPIC_REGISTRY) {
    for (const lang of LANGUAGES) {
      for (let seed = 0; seed < 100; seed++) {
        const label = `${topic.id} [${lang}] seed=${seed}`;
        const q = topic.generator(seed, lang);

        assert.equal(q.isMath, true, `${label}: isMath must be true`);
        assert.equal(q.targetWordHiragana, '', `${label}: targetWordHiragana must be empty`);
        assert.equal(q.options.length, 4, `${label}: must have exactly 4 options`);
        assert.ok(
          q.options.some((o) => o.id === q.correctOptionId),
          `${label}: correctOptionId must match one of the 4 options`
        );

        const seenStrings = new Set<string>();
        const comparableValues: { unit: string; value: number; text: string }[] = [];

        for (const opt of q.options) {
          const text = opt.english;
          assert.ok(typeof text === 'string' && text.trim().length > 0, `${label}: option text must be non-empty`);
          assert.ok(!/NaN/.test(text), `${label}: option contains NaN: "${text}"`);
          assert.ok(!/undefined/.test(text), `${label}: option contains undefined: "${text}"`);
          assert.ok(!/Infinity/.test(text), `${label}: option contains Infinity: "${text}"`);
          assert.ok(!/？/.test(text), `${label}: option contains fullwidth question mark: "${text}"`);
          assert.ok(!/^-\d/.test(text.trim()), `${label}: option starts with negative number: "${text}"`);
          assert.ok(!/あまり\s*0(?!\d)/.test(text), `${label}: option contains remainder 0 ("あまり 0"): "${text}"`);
          assert.ok(!/\bR\s*0(?!\d)/i.test(text), `${label}: option contains remainder 0 ("R 0"): "${text}"`);
          assert.ok(!/remainder\s*0(?!\d)/i.test(text), `${label}: option contains remainder 0: "${text}"`);

          assert.ok(!seenStrings.has(text), `${label}: duplicate option string "${text}"`);
          seenStrings.add(text);

          const parsed = parseComparableMathValue(text);
          if (parsed !== null) {
            for (const prev of comparableValues) {
              if (prev.unit === parsed.unit && Math.abs(prev.value - parsed.value) < 1e-9) {
                assert.fail(
                  `${label}: mathematically equivalent options "${prev.text}" and "${text}" (unit="${parsed.unit}", val=${parsed.value})`
                );
              }
            }
            comparableValues.push({ ...parsed, text });
          }
        }

        const correctOpt = q.options.find((o) => o.id === q.correctOptionId)!;
        const distractors = q.options.filter((o) => o.id !== q.correctOptionId);
        if (hasParenthetical(correctOpt.english) && distractors.every((d) => !hasParenthetical(d.english))) {
          assert.fail(
            `${label}: giveaway parenthetical only on correct answer "${correctOpt.english}" vs distractors ${JSON.stringify(distractors.map((d) => d.english))}`
          );
        }

        if (q.promptImage) {
          assertValidSvgDataUri(q.promptImage, label);
        }
      }
    }
  }
});

test('generateMathQuestions produces unique targetWordIds, sequential indices, and respects filters', () => {
  for (const grade of GRADES) {
    for (const lang of LANGUAGES) {
      const qs = generateMathQuestions({ grade, domain: 'ALL', questionCount: 20, language: lang });
      assert.equal(qs.length, 20, `${grade} [${lang}]: expected 20 questions`);

      const ids = new Set<string>();
      const prompts = new Set<string>();
      qs.forEach((q, idx) => {
        assert.equal(q.questionIndex, idx, `${grade} [${lang}]: expected sequential questionIndex ${idx}`);
        assert.equal(q.mathLanguage, lang, `${grade} [${lang}]: expected mathLanguage=${lang}`);
        assert.ok(q.targetWordId, `${grade} [${lang}]: missing targetWordId`);
        assert.ok(!ids.has(q.targetWordId), `${grade} [${lang}]: duplicate targetWordId "${q.targetWordId}"`);
        ids.add(q.targetWordId);
        prompts.add(q.promptText);
      });

      assert.ok(
        prompts.size >= 15,
        `${grade} [${lang}]: expected high prompt uniqueness (>=15/20), got ${prompts.size}/20`
      );
    }
  }

  // Specific domain filter
  const geoQs = generateMathQuestions({ grade: 'G5', domain: 'GEOMETRIC_FIGURES', questionCount: 10, language: 'JA' });
  assert.equal(geoQs.length, 10);
  const g5GeoIds = new Set(
    TOPIC_REGISTRY.filter((t) => t.grade === 'G5' && t.domain === 'GEOMETRIC_FIGURES').map((t) => t.id)
  );
  for (const q of geoQs) {
    assert.ok(q.mathTopicId && g5GeoIds.has(q.mathTopicId), `Expected G5 geometry topic, got ${q.mathTopicId}`);
  }

  // Specific topic filter
  const targetTopic = TOPIC_REGISTRY[0];
  const topicQs = generateMathQuestions({
    grade: targetTopic.grade,
    topicId: targetTopic.id,
    questionCount: 6,
    language: 'EN',
  });
  assert.equal(topicQs.length, 6);
  for (const q of topicQs) {
    assert.equal(q.mathTopicId, targetTopic.id);
    assert.equal(q.mathLanguage, 'EN');
  }
});

test('tokenizeMathRuby preserves exact base text and attaches furigana to elementary Kanji', () => {
  const samples = [
    'この三角形の面積を求めましょう。',
    '時計は何時何分ですか？',
    '分数のたし算と引き算をしましょう。',
    '円周の長さは直径 × 3.14 です。',
  ];

  for (const text of samples) {
    const segments = tokenizeMathRuby(text);
    const reconstructed = segments.map((s) => s.base).join('');
    assert.equal(reconstructed, text, `Reconstructed base text must equal input: "${text}"`);
  }

  const expectedReadings: [string, string][] = [
    ['面積', 'めんせき'],
    ['分数', 'ぶんすう'],
    ['三角形', 'さんかくけい'],
    ['時計', 'とけい'],
    ['円周', 'えんしゅう'],
  ];

  for (const [kanji, expected] of expectedReadings) {
    const segs = tokenizeMathRuby(kanji);
    assert.ok(
      segs.some((s) => s.base.includes(kanji) && s.ruby.length > 0),
      `Expected ruby reading for "${kanji}" (${expected}), got ${JSON.stringify(segs)}`
    );
  }
});

test('Inline SVG diagram builders output valid UTF-8 SVG data URIs', () => {
  assertValidSvgDataUri(createClockSvg(3, 15), 'createClockSvg');
  assertValidSvgDataUri(createBasicShapeSvg('triangle'), 'createBasicShapeSvg(triangle)');
  assertValidSvgDataUri(createBasicShapeSvg('rectangle', { showMarks: true }), 'createBasicShapeSvg(rectangle)');
  assertValidSvgDataUri(createAreaDiagramSvg({ kind: 'rectangle', width: 8, height: 5 }), 'createAreaDiagramSvg(rectangle)');
  assertValidSvgDataUri(createAreaDiagramSvg({ kind: 'triangle', base: 10, height: 6 }), 'createAreaDiagramSvg(triangle)');
  assertValidSvgDataUri(createAreaDiagramSvg({ kind: 'trapezoid', top: 4, bottom: 8, height: 5 }), 'createAreaDiagramSvg(trapezoid)');
  assertValidSvgDataUri(createAreaDiagramSvg({ kind: 'circle', radius: 5 }), 'createAreaDiagramSvg(circle)');
  assertValidSvgDataUri(createAngleDiagramSvg({ kind: 'straight_line', angleA: 65 }), 'createAngleDiagramSvg(straight_line)');
  assertValidSvgDataUri(createAngleDiagramSvg({ kind: 'triangle_missing', angleA: 50, angleB: 70 }), 'createAngleDiagramSvg(triangle_missing)');
  assertValidSvgDataUri(createAngleDiagramSvg({ kind: 'quadrilateral_missing', angleA: 90, angleB: 80, angleC: 110 }), 'createAngleDiagramSvg(quadrilateral_missing)');
  assertValidSvgDataUri(createFractionBarSvg(2, 5, 1), 'createFractionBarSvg');
  assertValidSvgDataUri(createVolumeBoxSvg(4, 3, 2, 'cm'), 'createVolumeBoxSvg');
  assertValidSvgDataUri(createSymmetryDiagramSvg('regular_pentagon'), 'createSymmetryDiagramSvg');
});
