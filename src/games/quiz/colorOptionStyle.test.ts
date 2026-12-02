import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isColorQuestion,
  isColorShapeComboQuestion,
  resolveColorQuestionStyle,
} from './colorOptionStyle';

const colorOptions = [
  { id: '1', english: 'red' },
  { id: '2', english: 'blue' },
  { id: '3', english: 'yellow' },
  { id: '4', english: 'purple' },
];

const colorShapeComboOptions = [
  { id: 'cs_red_star', english: 'red star' },
  { id: 'cs_blue_star', english: 'blue star' },
  { id: 'cs_red_circle', english: 'red circle' },
  { id: 'cs_blue_circle', english: 'blue circle' },
];

test('isColorQuestion detects color units without false-positiving on a single fruit overlap', () => {
  assert.equal(isColorQuestion({ options: colorOptions as any }), true);
  assert.equal(
    isColorQuestion({
      options: [
        { id: '1', english: 'apple' },
        { id: '2', english: 'orange' },
        { id: '3', english: 'banana' },
        { id: '4', english: 'grape' },
      ] as any,
    }),
    false
  );
});

test('resolveColorQuestionStyle neutralizes visual/text prompts and color-matches AUDIO_ONLY', () => {
  const imagePrompt = { promptType: 'IMAGE_ONLY' as const, options: colorOptions as any };
  const audioPrompt = { promptType: 'AUDIO_ONLY' as const, options: colorOptions as any };

  const imgStyle = resolveColorQuestionStyle(imagePrompt, { english: 'red' });
  assert.ok(imgStyle);
  assert.equal(imgStyle.bg.includes('slate-100'), true);
  assert.equal(imgStyle.textClass.includes('text-slate-950'), true);

  const audioRed = resolveColorQuestionStyle(audioPrompt, { english: 'red' });
  assert.ok(audioRed);
  assert.equal(audioRed.bg, 'bg-red-600');
  assert.equal(audioRed.textClass, 'text-white');

  const audioWhite = resolveColorQuestionStyle(audioPrompt, { english: 'white' });
  assert.ok(audioWhite);
  assert.equal(audioWhite.bg, 'bg-white');
  assert.equal(audioWhite.textClass, 'text-slate-950');
});

test('isColorShapeComboQuestion detects composite options and forces neutral cards on every prompt type', () => {
  assert.equal(isColorShapeComboQuestion({ options: colorShapeComboOptions as any }), true);
  assert.equal(isColorShapeComboQuestion({ options: colorOptions as any }), false);

  for (const promptType of ['IMAGE_ONLY', 'AUDIO_ONLY', 'JA_MEANING', 'EN_TO_JA'] as const) {
    const resolved = resolveColorQuestionStyle(
      { promptType, options: colorShapeComboOptions as any },
      { english: 'red star' }
    );
    assert.ok(resolved, `Expected neutral override for ${promptType}`);
    assert.equal(resolved.bg.includes('slate-100'), true);
    assert.equal(resolved.textClass.includes('text-slate-950'), true);
  }
});

