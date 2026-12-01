import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COLORS,
  SHAPES,
  createMissingRound,
  formatComboPhrase,
  formatMissingReveal,
  formatShapePhrase,
  generateRandomCombo,
  getNumberWord,
  getRecommendedGridColumns,
} from './lessonEngine';

test('includes all 12 colors and 8 shapes including oval', () => {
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

test('formats singular, plural, and missing reveal phrases with proper articles', () => {
  assert.equal(formatShapePhrase(1, 'square'), 'one square');
  assert.equal(formatShapePhrase(2, 'star'), 'two stars');
  assert.equal(formatShapePhrase(15, 'diamond'), 'fifteen diamonds');
  assert.equal(formatComboPhrase(1, 'red', 'circle'), 'one red circle');
  assert.equal(formatComboPhrase(3, 'yellow', 'star'), 'three yellow stars');

  assert.equal(formatMissingReveal('oval', 'shapes'), "It's an oval!");
  assert.equal(formatMissingReveal('star', 'shapes'), "It's a star!");
  assert.equal(formatMissingReveal('red', 'colors'), "It's red!");
  assert.equal(formatMissingReveal('14', 'numbers'), "It's fourteen!");
});

test('clamps numbers cleanly between 1 and 20', () => {
  assert.equal(getNumberWord(0), 'one');
  assert.equal(getNumberWord(5), 'five');
  assert.equal(getNumberWord(10), 'ten');
  assert.equal(getNumberWord(20), 'twenty');
  assert.equal(getNumberWord(25), 'twenty');
});

test('createMissingRound supports shuffled and ordered pools without immediate repeat', () => {
  const list = ['circle', 'oval', 'square', 'star'] as const;
  let seed = 0.42;
  const rng = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };

  const round = createMissingRound(list, rng, 'circle');
  assert.equal(round.revealed, false);
  assert.notEqual(round.hiddenItem, 'circle');
  assert.equal(round.items[round.hiddenIndex], round.hiddenItem);
  assert.equal(round.items.length, list.length);

  const orderedNumbers = ['1', '2', '3', '4', '5'];
  const numRound = createMissingRound(orderedNumbers, rng, '2', false);
  assert.deepEqual(numRound.items, orderedNumbers);
  assert.notEqual(numRound.hiddenItem, '2');
  assert.equal(numRound.items[numRound.hiddenIndex], numRound.hiddenItem);
});

test('generateRandomCombo respects color toggle and avoids immediate phrase repeat', () => {
  let seed = 0.17;
  const rng = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };

  const noColor = generateRandomCombo(false, 10, rng);
  assert.ok(noColor.count >= 1 && noColor.count <= 10);
  assert.equal(noColor.phrase, formatShapePhrase(noColor.count, noColor.shape));

  const withColor = generateRandomCombo(true, 10, rng);
  assert.ok(withColor.count >= 1 && withColor.count <= 10);
  assert.equal(withColor.phrase, formatComboPhrase(withColor.count, withColor.color, withColor.shape));

  const nonRepeat = generateRandomCombo(true, 10, () => 0, 'one red circle');
  assert.notEqual(nonRepeat.phrase, 'one red circle');
});

test('grid columns adapt neatly from 1 to 20 items', () => {
  assert.equal(getRecommendedGridColumns(1), 1);
  assert.equal(getRecommendedGridColumns(2), 2);
  assert.equal(getRecommendedGridColumns(5), 5);
  assert.equal(getRecommendedGridColumns(10), 5);
  assert.equal(getRecommendedGridColumns(20), 5);
});
