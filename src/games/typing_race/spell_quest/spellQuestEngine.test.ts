import test from 'node:test';
import assert from 'node:assert/strict';
import type { VocabularyItem } from '@data/types';
import {
  buildHintMask,
  buildSpellQuestStage,
  formatStageLabel,
  toMasteryKey,
  updateWordMastery,
} from './spellQuestEngine';
import type { SpellWordMastery } from '../types';

test('formatStageLabel and toMasteryKey format cleanly', () => {
  assert.equal(formatStageLabel(1), 'STAGE 1-1');
  assert.equal(formatStageLabel(5), 'STAGE 1-5');
  assert.equal(formatStageLabel(6), 'STAGE 2-1');
  assert.equal(formatStageLabel(12), 'STAGE 3-2');

  assert.equal(toMasteryKey("It's a cat!"), 'it_s_a_cat');
  assert.equal(toMasteryKey('Ice Cream'), 'ice_cream');
});

test('buildHintMask fades hints progressively across levels 0..3 and preserves spaces', () => {
  // Level 0: all visible
  assert.deepEqual(buildHintMask('apple', 0), [true, true, true, true, true]);

  // Level 1: first & last visible, interior hidden
  assert.deepEqual(buildHintMask('apple', 1), [true, false, false, false, true]);

  // Level 2: first letter only
  assert.deepEqual(buildHintMask('apple', 2), [true, false, false, false, false]);

  // Level 3: no letter hints
  assert.deepEqual(buildHintMask('apple', 3), [false, false, false, false, false]);

  // Multi-word phrase preserves space visibility
  assert.deepEqual(buildHintMask('red car', 2), [true, false, false, true, true, false, false]);
  assert.deepEqual(buildHintMask('red car', 3), [false, false, false, true, false, false, false]);

  // revealAll overrides any tier
  assert.deepEqual(buildHintMask('apple', 3, true), [true, true, true, true, true]);
});

test('updateWordMastery progresses 0->1->2->3->mastered, holds on 1 mistake/peek, demotes on 2+', () => {
  let res = updateWordMastery(undefined, { mistakes: 0, usedPeek: false, nowMs: 100 });
  assert.equal(res.next.level, 1);
  assert.equal(res.leveledUp, true);
  assert.equal(res.newlyMasteredNoHint, false);

  res = updateWordMastery(res.next, { mistakes: 0, usedPeek: false, nowMs: 200 });
  assert.equal(res.next.level, 2);

  // 1 mistake holds level and resets streak
  const held = updateWordMastery(res.next, { mistakes: 1, usedPeek: false, nowMs: 250 });
  assert.equal(held.next.level, 2);
  assert.equal(held.next.streak, 0);
  assert.equal(held.leveledUp, false);

  // Peek holds level and resets streak
  const peeked = updateWordMastery(held.next, { mistakes: 0, usedPeek: true, nowMs: 260 });
  assert.equal(peeked.next.level, 2);
  assert.equal(peeked.next.streak, 0);

  // Clean solve reaches level 3 (No Hint test ready)
  res = updateWordMastery(peeked.next, { mistakes: 0, usedPeek: false, nowMs: 300 });
  assert.equal(res.next.level, 3);
  assert.equal(res.next.noHintClears, 0);

  // Clean solve at level 3 earns No-Hint Mastery!
  res = updateWordMastery(res.next, { mistakes: 0, usedPeek: false, nowMs: 400 });
  assert.equal(res.next.level, 3);
  assert.equal(res.next.noHintClears, 1);
  assert.equal(res.newlyMasteredNoHint, true);

  // 2+ mistakes demotes one tier
  const demoted = updateWordMastery(res.next, { mistakes: 2, usedPeek: false, nowMs: 500 });
  assert.equal(demoted.next.level, 2);
  assert.equal(demoted.next.streak, 0);
});

test('buildSpellQuestStage prioritizes unmastered words, mixes review, and handles empty vocab', () => {
  const emptyStage = buildSpellQuestStage({ vocabItems: [], masteryMap: {}, count: 6, seed: 42 });
  assert.equal(emptyStage.length, 6);

  const mockVocab: VocabularyItem[] = [
    'apple', 'banana', 'cherry', 'orange', 'melon', 'grape', 'peach', 'lemon',
  ].map((word) => ({
    id: `v_${word}`,
    english: word,
    ja_hiragana: word,
    ja_kanji: word,
    grade: 'ES_G5',
    unit: 'Unit 1',
  } as unknown as VocabularyItem));

  const masteryMap: Record<string, SpellWordMastery> = {
    apple: { level: 3, streak: 4, attempts: 4, noHintClears: 1, lastPracticedAt: 100 },
    banana: { level: 3, streak: 4, attempts: 4, noHintClears: 1, lastPracticedAt: 200 },
    cherry: { level: 3, streak: 4, attempts: 4, noHintClears: 1, lastPracticedAt: 300 },
    orange: { level: 3, streak: 4, attempts: 4, noHintClears: 1, lastPracticedAt: 400 },
  };

  const stage = buildSpellQuestStage({ vocabItems: mockVocab, masteryMap, count: 6, seed: 7 });
  assert.equal(stage.length, 6);

  const unmasteredPicked = stage.filter((p) => !masteryMap[p.canonicalTarget]);
  const masteredPicked = stage.filter((p) => Boolean(masteryMap[p.canonicalTarget]));
  assert.equal(unmasteredPicked.length, 4, 'Expected all 4 unmastered words prioritized');
  assert.equal(masteredPicked.length, 2, 'Expected 2 mastered review words mixed in');
});
