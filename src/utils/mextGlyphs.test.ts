import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { VocabularyItem } from '@data/types';
import {
  MEXT_LETTER_GLYPHS,
  MEXT_DIGIT_GLYPHS,
  composeNumberGlyphLayout,
} from './mextGlyphPaths';
import {
  getLetterGuideMode,
  getNumberColorMode,
  setLetterGuideMode,
  setNumberColorMode,
  subscribeGlyphPreferences,
} from './glyphPreferences';
import { buildLetterSvg, getLetterSvgDataUri, getLetterValue } from './letterBadge';
import { generateNumberSvg, getNumberSvgDataUri, getNumberValue } from './numberBadge';
import { resolveCardImage } from './cardUtils';

const masterVocabPath = path.resolve(process.cwd(), 'master_vocabulary_data/master_vocabulary.json');
const rawMaster = JSON.parse(fs.readFileSync(masterVocabPath, 'utf8'));
const masterEntries: VocabularyItem[] = Array.isArray(rawMaster)
  ? rawMaster
  : rawMaster.vocabulary || rawMaster.words || [];

test('MEXT glyph table covers all 52 uppercase/lowercase letters and 10 digits with pure vector paths', () => {
  for (let code = 65; code <= 90; code++) {
    const ch = String.fromCharCode(code);
    assert.ok(MEXT_LETTER_GLYPHS[ch]?.paths.length > 0, `Missing uppercase glyph ${ch}`);
  }
  for (let code = 97; code <= 122; code++) {
    const ch = String.fromCharCode(code);
    assert.ok(MEXT_LETTER_GLYPHS[ch]?.paths.length > 0, `Missing lowercase glyph ${ch}`);
  }
  for (let d = 0; d <= 9; d++) {
    const ch = String(d);
    assert.ok(MEXT_DIGIT_GLYPHS[ch]?.paths.length > 0, `Missing digit glyph ${ch}`);
    assert.ok(MEXT_DIGIT_GLYPHS[ch].width > 0, `Invalid digit width ${ch}`);
  }
});

test('Letter SVGs toggle cleanly between none (0 lines), baseline (1 cyan line), and four_line (4 MEXT lines)', () => {
  const svgNone = buildLetterSvg('g', { guideMode: 'none' });
  const svgBase = buildLetterSvg('g', { guideMode: 'baseline' });
  const svgFour = buildLetterSvg('g', { guideMode: 'four_line' });

  assert.equal((svgNone.match(/<line /g) || []).length, 0);
  assert.equal((svgBase.match(/<line /g) || []).length, 1);
  assert.ok(svgBase.includes('#38BDF8'));
  assert.equal((svgFour.match(/<line /g) || []).length, 4);
  assert.ok(svgFour.includes('#F43F5E'));

  // Zero <text> elements anywhere: pure vector paths + dots
  assert.ok(!svgNone.includes('<text'));
  assert.ok(!svgBase.includes('<text'));
  assert.ok(!svgFour.includes('<text'));

  // Lowercase i and j include solid circular dots
  assert.ok(buildLetterSvg('i', { guideMode: 'none' }).includes('<circle '));
  assert.ok(buildLetterSvg('j', { guideMode: 'none' }).includes('<circle '));
});

test('Number SVGs are pure borderless vector paths (zero <rect>, zero <text>) and support decade vs black modes', () => {
  const svgDecade5 = generateNumberSvg('5', { colorMode: 'decade' });
  const svgDecade14 = generateNumberSvg('14', { colorMode: 'decade' });
  const svgDecade24 = generateNumberSvg('24', { colorMode: 'decade' });
  const svgDecade70 = generateNumberSvg('70', { colorMode: 'decade' });
  const svgDecade100 = generateNumberSvg('100', { colorMode: 'decade' });
  const svgBlack14 = generateNumberSvg('14', { colorMode: 'black' });

  for (const svg of [svgDecade5, svgDecade14, svgDecade24, svgDecade70, svgDecade100, svgBlack14]) {
    assert.ok(!svg.includes('<rect'), 'Number SVG must not render a tinted card frame');
    assert.ok(!svg.includes('<text'), 'Number SVG must use pure vector paths, not <text>');
    assert.ok(svg.includes('<path '), 'Number SVG must include vector paths');
  }

  assert.ok(svgDecade5.includes('#2563eb'));
  assert.ok(svgDecade14.includes('#db2777'));
  assert.ok(svgDecade24.includes('#059669'));
  assert.ok(svgDecade70.includes('#9333ea'));
  assert.ok(svgDecade100.includes('#d97706'));
  assert.ok(svgBlack14.includes('#111827'));

  // Multi-digit layout expands cleanly without overlap
  const layout200 = composeNumberGlyphLayout('200');
  assert.equal(layout200.glyphs.length, 3);
  assert.ok(layout200.glyphs[1].x > layout200.glyphs[0].x);
  assert.ok(layout200.glyphs[2].x > layout200.glyphs[1].x);
});

test('All 52 alphabet entries and all 40 number entries in master_vocabulary.json resolve to vector SVG data URIs', () => {
  const prevGuide = getLetterGuideMode();
  const prevColor = getNumberColorMode();

  try {
    setLetterGuideMode('four_line');
    setNumberColorMode('black');

    const alphabetEntries = masterEntries.filter((w) => w.category === '16_alphabet');
    assert.equal(alphabetEntries.length, 52, 'Expected 52 alphabet vocabulary entries');

    for (const item of alphabetEntries) {
      assert.ok(getLetterValue(item.english), `Expected valid letter for ${item.english}`);
      const uri = resolveCardImage(item, 'picture_only', 'ES_G4');
      assert.ok(uri && uri.startsWith('data:image/svg+xml;charset=utf-8,'), `Expected SVG URI for ${item.english}`);
      const decoded = decodeURIComponent(uri.slice('data:image/svg+xml;charset=utf-8,'.length));
      assert.equal((decoded.match(/<line /g) || []).length, 4, `Expected 4-line guide on ${item.english}`);
    }

    const numberEntries = masterEntries.filter((w) => w.category === '04_number');
    assert.equal(numberEntries.length, 40, 'Expected 40 number vocabulary entries');

    for (const item of numberEntries) {
      assert.ok(getNumberValue(item.english), `Expected valid number for ${item.english}`);
      const uri = resolveCardImage(item, 'picture_only', 'ES_G5');
      assert.ok(uri && uri.startsWith('data:image/svg+xml;charset=utf-8,'), `Expected SVG URI for ${item.english}`);
      const decoded = decodeURIComponent(uri.slice('data:image/svg+xml;charset=utf-8,'.length));
      assert.ok(!decoded.includes('<rect'), `No card frame allowed for ${item.english}`);
      assert.ok(decoded.includes('#111827'), `Expected black color mode for ${item.english}`);
    }

    // Non-letter, non-number vocabulary items keep their normal textbook asset paths
    const apple = masterEntries.find((w) => w.english === 'apple');
    assert.ok(apple, 'Expected apple entry in master vocabulary');
    const appleImg = resolveCardImage(apple, 'picture_only', 'ES_G5');
    assert.ok(appleImg && !appleImg.startsWith('data:image/svg+xml'), 'Standard word should not become glyph SVG');
  } finally {
    setLetterGuideMode(prevGuide);
    setNumberColorMode(prevColor);
  }
});

test('Glyph preference subscribers fire on mode transitions', () => {
  const prevGuide = getLetterGuideMode();
  const prevColor = getNumberColorMode();
  let notifications = 0;
  const unsub = subscribeGlyphPreferences(() => {
    notifications += 1;
  });

  try {
    setLetterGuideMode('none');
    setLetterGuideMode('baseline');
    setNumberColorMode('black');
    setNumberColorMode('decade');
    assert.ok(notifications >= 2);
    assert.ok(getLetterSvgDataUri('A')?.startsWith('data:image/svg+xml'));
    assert.ok(getNumberSvgDataUri('42').startsWith('data:image/svg+xml'));
  } finally {
    unsub();
    setLetterGuideMode(prevGuide);
    setNumberColorMode(prevColor);
  }
});
