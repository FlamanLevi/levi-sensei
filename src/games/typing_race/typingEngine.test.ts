import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTypingDeck,
  computeRaceMetrics,
  createPromptTypingState,
  formatRaceTime,
  getTypingDisplayParts,
  makeBucketKey,
  processKeyInput,
} from './typingEngine';
import type { TypingPrompt } from './types';

function typeString(prompt: TypingPrompt, text: string) {
  let state = createPromptTypingState(prompt);
  let allMatched = true;
  let completed = false;
  for (const ch of text) {
    const res = processKeyInput(state, ch);
    if (!res.matched) allMatched = false;
    state = res.nextState;
    completed = res.wordCompleted;
  }
  return { state, allMatched, completed };
}

test('English typing happy path, case-insensitivity, and phrase spaces', () => {
  const prompt: TypingPrompt = {
    id: 'en_1',
    displayText: 'red apple',
    canonicalTarget: 'red apple',
    isRomaji: false,
  };
  const { state, allMatched, completed } = typeString(prompt, 'Red Apple');
  assert.equal(allMatched, true);
  assert.equal(completed, true);
  assert.equal(state.completed, true);
  assert.equal(getTypingDisplayParts(state).progressRatio, 1);
});

test('mistype preserves progress and never erases typed text', () => {
  const prompt: TypingPrompt = {
    id: 'en_2',
    displayText: 'cat',
    canonicalTarget: 'cat',
    isRomaji: false,
  };
  let state = createPromptTypingState(prompt);
  state = processKeyInput(state, 'c').nextState;
  const bad = processKeyInput(state, 'z');
  assert.equal(bad.matched, false);
  assert.equal(bad.wordCompleted, false);
  assert.equal(bad.nextState.typedText, 'c');
  assert.equal(getTypingDisplayParts(bad.nextState).nextKey, 'a');

  const okA = processKeyInput(bad.nextState, 'a');
  const okT = processKeyInput(okA.nextState, 't');
  assert.equal(okT.wordCompleted, true);
});

test('Romaji accepts Hepburn (shinkansen), Kunrei-shiki (sinkansen), and double-n (shinnkannsenn)', () => {
  const shinkansen: TypingPrompt = {
    id: 'rj_shinkansen',
    displayText: 'しんかんせん',
    hiragana: 'しんかんせん',
    canonicalTarget: 'shinkansen',
    isRomaji: true,
  };

  assert.equal(typeString(shinkansen, 'shinkansen').completed, true);
  assert.equal(typeString(shinkansen, 'sinkansen').completed, true);
  assert.equal(typeString(shinkansen, 'shinnkannsenn').completed, true);
  assert.equal(typeString(shinkansen, 'shinkansen').allMatched, true);
  assert.equal(typeString(shinkansen, 'sinkansen').allMatched, true);
  assert.equal(typeString(shinkansen, 'shinnkannsen').allMatched, true);
});

test('Romaji accepts sokuon variants (matcha, maccha, mattya, kitte) and long vowel dash (ra-men)', () => {
  const matcha: TypingPrompt = {
    id: 'rj_matcha',
    displayText: 'まっちゃ',
    hiragana: 'まっちゃ',
    canonicalTarget: 'matcha',
    isRomaji: true,
  };
  assert.equal(typeString(matcha, 'matcha').completed, true);
  assert.equal(typeString(matcha, 'maccha').completed, true);
  assert.equal(typeString(matcha, 'mattya').completed, true);

  const kitte: TypingPrompt = {
    id: 'rj_kitte',
    displayText: 'きって',
    hiragana: 'きって',
    canonicalTarget: 'kitte',
    isRomaji: true,
  };
  assert.equal(typeString(kitte, 'kitte').completed, true);

  const ramen: TypingPrompt = {
    id: 'rj_ramen',
    displayText: 'らーめん',
    hiragana: 'らーめん',
    canonicalTarget: 'ra-men',
    isRomaji: true,
  };
  assert.equal(typeString(ramen, 'ra-men').completed, true);
  assert.equal(typeString(ramen, 'ra-menn').completed, true);
});

test('buildTypingDeck returns exact count for all courses & difficulties even with empty vocabItems', () => {
  const courses = ['VOCAB_UNIT', 'ALPHABET_PHONICS', 'JAPAN_ROMAJI', 'EIGO_MATH'] as const;
  const diffs = ['EASY', 'NORMAL', 'HARD'] as const;
  const counts = [5, 10] as const;

  for (const course of courses) {
    for (const difficulty of diffs) {
      for (const count of counts) {
        const deck = buildTypingDeck({ course, difficulty, count, vocabItems: [], seed: 42 });
        assert.equal(deck.length, count, `${course}/${difficulty}/${count}`);
        if (course === 'EIGO_MATH') {
          for (const item of deck) {
            assert.equal(item.isMath, true, `Expected isMath on ${item.id}`);
            assert.match(item.canonicalTarget, /^\d+$/, `Expected pure digit answer on ${item.id}`);
            assert.equal(typeString(item, item.canonicalTarget).completed, true);
          }
        }
      }
    }
  }

  // Also verify 30-prompt Bomb deck generation
  assert.equal(buildTypingDeck({ course: 'EIGO_MATH', difficulty: 'NORMAL', count: 30, seed: 7 }).length, 30);

  // Deterministic ordering with same seed
  const a = buildTypingDeck({ course: 'JAPAN_ROMAJI', difficulty: 'EASY', count: 5, seed: 123 });
  const b = buildTypingDeck({ course: 'JAPAN_ROMAJI', difficulty: 'EASY', count: 5, seed: 123 });
  assert.deepEqual(a.map((x) => x.id), b.map((x) => x.id));
});

test('computeRaceMetrics, formatRaceTime, and makeBucketKey handle edge cases', () => {
  const m0 = computeRaceMetrics(0, 0, 0);
  assert.equal(m0.accuracy, 100);
  assert.equal(m0.kps, 0);
  assert.equal(m0.wpm, 0);

  const m1 = computeRaceMetrics(10000, 50, 5);
  assert.equal(m1.kps, 5);
  assert.equal(m1.wpm, 60);
  assert.equal(m1.accuracy, Math.round((50 / 55) * 100));

  assert.equal(formatRaceTime(12345), '12.35');
  assert.equal(formatRaceTime(null), '---.--');
  assert.equal(makeBucketKey('VOCAB_UNIT', 'EASY', 5), 'VOCAB_UNIT__EASY__5');
});
