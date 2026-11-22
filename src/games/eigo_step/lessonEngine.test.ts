import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COLORS,
  SHAPES,
  applyCurtainShuffle,
  createMissingGame,
  formatComboPhrase,
  formatMissingReveal,
  formatShapePhrase,
  generateLayerChallenge,
  getNumberWord,
  getRecommendedGridColumns,
} from './lessonEngine';

test('includes all 12 requested colors and 8 shapes including oval', () => {
  const colorIds = COLORS.map((c) => c.id).sort();
  assert.deepEqual(colorIds, [
    'black',
    'blue',
    'brown',
    'gold',
    'green',
    'grey',
    'orange',
    'pink',
    'purple',
    'red',
    'white',
    'yellow',
  ]);

  const shapeIds = SHAPES.map((s) => s.id).sort();
  assert.deepEqual(shapeIds, [
    'circle',
    'diamond',
    'heart',
    'oval',
    'rectangle',
    'square',
    'star',
    'triangle',
  ]);
});

test('formats singular, plural, and single/double missing reveal phrases with proper articles', () => {
  assert.equal(formatShapePhrase(1, 'square'), 'one square');
  assert.equal(formatShapePhrase(2, 'star'), 'two stars');
  assert.equal(formatShapePhrase(15, 'diamond'), 'fifteen diamonds');
  assert.equal(formatComboPhrase(1, 'red', 'circle'), 'one red circle');
  assert.equal(formatComboPhrase(3, 'yellow', 'star'), 'three yellow stars');

  assert.equal(formatMissingReveal(['oval'], 'shapes'), "It's an oval!");
  assert.equal(formatMissingReveal(['star'], 'shapes'), "It's a star!");
  assert.equal(formatMissingReveal(['red'], 'colors'), "It's red!");
  assert.equal(formatMissingReveal(['oval', 'star'], 'shapes'), "It's an oval and a star!");
  assert.equal(formatMissingReveal(['red', 'gold'], 'colors'), "It's red and gold!");
});

test('clamps numbers cleanly between 1 and 20', () => {
  assert.equal(getNumberWord(0), 'one');
  assert.equal(getNumberWord(5), 'five');
  assert.equal(getNumberWord(10), 'ten');
  assert.equal(getNumberWord(20), 'twenty');
  assert.equal(getNumberWord(25), 'twenty');
});

test('createMissingGame supports Hide 1/2 and applyCurtainShuffle tracks hidden items behind the curtain', () => {
  const list = ['circle', 'oval', 'square', 'star'] as const;
  let seed = 0.42;
  const rng = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };

  const single = createMissingGame(list, rng, ['circle'], 1, 'memorize');
  assert.equal(single.phase, 'memorize');
  assert.equal(single.hiddenItems.length, 1);
  assert.notEqual(single.hiddenItems[0], 'circle');
  assert.equal(single.items[single.hiddenIndices[0]], single.hiddenItems[0]);

  const double = createMissingGame(list, rng, [], 2, 'memorize');
  assert.equal(double.hiddenItems.length, 2);
  assert.equal(double.hiddenIndices.length, 2);

  const afterCurtain = applyCurtainShuffle(double, true, rng);
  assert.equal(afterCurtain.phase, 'curtain');
  assert.equal(afterCurtain.hiddenIndices.length, 2);
  afterCurtain.hiddenIndices.forEach((idx, i) => {
    assert.equal(afterCurtain.items[idx], afterCurtain.hiddenItems[i]);
  });
});

test('generateLayerChallenge supports 1-5, 1-10, 1-20 and generates 4 unique options', () => {
  let seed = 0.17;
  const deterministicRng = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  for (const max of [5, 10, 20] as const) {
    const challenge = generateLayerChallenge('count-color-shape', max, deterministicRng);
    assert.ok(challenge.count >= 1 && challenge.count <= max);
    assert.equal(challenge.options.length, 4);
    assert.ok(challenge.options.includes(challenge.phrase));
    assert.equal(new Set(challenge.options).size, 4);
  }
});

test('grid columns adapt neatly from 1 to 20 items', () => {
  assert.equal(getRecommendedGridColumns(1), 1);
  assert.equal(getRecommendedGridColumns(2), 2);
  assert.equal(getRecommendedGridColumns(5), 5);
  assert.equal(getRecommendedGridColumns(10), 5);
  assert.equal(getRecommendedGridColumns(20), 5);
});
