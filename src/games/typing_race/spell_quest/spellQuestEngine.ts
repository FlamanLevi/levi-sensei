import type { GradeLevel, VocabularyItem } from '@data/types';
import { ALPHABET_PHONICS_BANK } from '../romajiData';
import { isValidEnglishTarget, normalizeEnglishTarget } from '../typingEngine';
import type { SpellWordMastery, TypingPrompt, WordMasteryLevel } from '../types';

export const SPELL_STAGE_WORD_COUNT = 6;

/**
 * Sanitizes a target word into a Firebase RTDB-safe key (never contains . $ # [ ] / or spaces).
 */
export function toMasteryKey(word: string): string {
  return word
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'word';
}

/**
 * Formats a 1-based stage index into Ahisuta-style world-stage label:
 * 1 -> "STAGE 1-1", 5 -> "STAGE 1-5", 6 -> "STAGE 2-1".
 */
export function formatStageLabel(stageNumber: number): string {
  const safe = Math.max(1, Math.floor(stageNumber));
  const world = Math.floor((safe - 1) / 5) + 1;
  const sub = ((safe - 1) % 5) + 1;
  return `STAGE ${world}-${sub}`;
}

/**
 * Returns a boolean array indicating which characters of `target` should be shown
 * as hints for the given mastery tier:
 *   0 = Copy (all visible)
 *   1 = Blanks (first & last letter of each word shown; every 3rd interior letter for len >= 6)
 *   2 = First Letter (only the first letter of each word shown)
 *   3 = No Hint (all letters hidden; only spaces/punctuation shown)
 */
export function buildHintMask(
  target: string,
  level: WordMasteryLevel,
  revealAll = false
): boolean[] {
  const chars = Array.from(target);
  if (revealAll || level === 0) {
    return chars.map(() => true);
  }

  const mask: boolean[] = chars.map((ch) => !/[a-z0-9]/i.test(ch));

  if (level === 3) {
    return mask;
  }

  // Find contiguous alphanumeric word spans
  let i = 0;
  while (i < chars.length) {
    if (!/[a-z0-9]/i.test(chars[i])) {
      i++;
      continue;
    }
    const start = i;
    while (i < chars.length && /[a-z0-9]/i.test(chars[i])) {
      i++;
    }
    const end = i - 1;
    const len = end - start + 1;

    if (level === 2) {
      // First letter only
      mask[start] = true;
    } else {
      // Level 1: Blanks
      mask[start] = true;
      if (len >= 2) {
        mask[end] = true;
      }
      if (len >= 6) {
        for (let k = start + 1; k < end; k++) {
          const offset = k - start;
          if (offset % 3 === 0) {
            mask[k] = true;
          }
        }
      }
      // Guarantee at least one hidden character for words of length >= 3
      if (len >= 3) {
        let anyHidden = false;
        for (let k = start; k <= end; k++) {
          if (!mask[k]) {
            anyHidden = true;
            break;
          }
        }
        if (!anyHidden) {
          mask[start + Math.floor(len / 2)] = false;
        }
      }
    }
  }

  return mask;
}

export interface WordOutcomeInput {
  mistakes: number;
  usedPeek: boolean;
  nowMs: number;
}

export interface WordOutcomeResult {
  next: SpellWordMastery;
  leveledUp: boolean;
  newlyMasteredNoHint: boolean;
}

export function updateWordMastery(
  prev: SpellWordMastery | undefined,
  outcome: WordOutcomeInput
): WordOutcomeResult {
  const base: SpellWordMastery = prev ?? {
    level: 0,
    streak: 0,
    attempts: 0,
    noHintClears: 0,
    lastPracticedAt: 0,
  };

  let level: WordMasteryLevel = base.level;
  let streak = base.streak;
  let noHintClears = base.noHintClears;
  let leveledUp = false;
  let newlyMasteredNoHint = false;

  if (outcome.mistakes === 0 && !outcome.usedPeek) {
    streak = base.streak + 1;
    if (base.level < 3) {
      level = (base.level + 1) as WordMasteryLevel;
      leveledUp = true;
    } else {
      noHintClears = base.noHintClears + 1;
      newlyMasteredNoHint = base.noHintClears === 0;
    }
  } else if (outcome.mistakes === 1 || (outcome.usedPeek && outcome.mistakes < 2)) {
    streak = 0;
  } else {
    level = Math.max(0, base.level - 1) as WordMasteryLevel;
    streak = 0;
  }

  return {
    next: {
      level,
      streak,
      attempts: base.attempts + 1,
      noHintClears,
      lastPracticedAt: outcome.nowMs,
    },
    leveledUp,
    newlyMasteredNoHint,
  };
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng<T>(items: T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export interface BuildSpellQuestStageOptions {
  vocabItems?: VocabularyItem[];
  grade?: GradeLevel;
  resolveImage?: (w: VocabularyItem) => string | null;
  masteryMap: Record<string, SpellWordMastery>;
  count?: number;
  seed?: number;
}

export function buildSpellQuestStage(options: BuildSpellQuestStageOptions): TypingPrompt[] {
  const {
    vocabItems = [],
    resolveImage,
    masteryMap,
    count = SPELL_STAGE_WORD_COUNT,
    seed,
  } = options;
  const rng = typeof seed === 'number' ? mulberry32(seed) : Math.random;

  const seen = new Set<string>();
  const pool: TypingPrompt[] = [];

  for (const w of vocabItems) {
    if (!w?.english || !isValidEnglishTarget(w.english)) continue;
    const target = normalizeEnglishTarget(w.english);
    if (seen.has(target)) continue;
    seen.add(target);
    pool.push({
      id: w.id || `spell_${toMasteryKey(target)}`,
      displayText: target,
      japanese: w.ja_hiragana || w.ja_kanji || '',
      canonicalTarget: target,
      imageUrl: resolveImage ? resolveImage(w) : (w.primary_image || w.card_image || null),
      audioUrl: w.primary_audio || w.sound_file || null,
      isRomaji: false,
    });
  }

  // Graceful fallback to Alphabet & Phonics bank if pool is too small
  if (pool.length < count) {
    for (const item of shuffleWithRng([...ALPHABET_PHONICS_BANK], rng)) {
      const target = normalizeEnglishTarget(item.word);
      if (seen.has(target)) continue;
      seen.add(target);
      pool.push({
        id: item.id,
        displayText: item.word,
        japanese: item.japanese,
        canonicalTarget: target,
        emoji: item.emoji,
        isRomaji: false,
      });
      if (pool.length >= Math.max(count, 16)) break;
    }
  }

  // Partition into unmastered / active learning vs mastered (noHintClears > 0)
  const unmastered: TypingPrompt[] = [];
  const mastered: TypingPrompt[] = [];

  for (const p of pool) {
    const rec = masteryMap[toMasteryKey(p.canonicalTarget)];
    if (rec && rec.noHintClears > 0) {
      mastered.push(p);
    } else {
      unmastered.push(p);
    }
  }

  // Sort unmastered by lower attempts / older lastPracticedAt so fresh & struggling words surface naturally
  const sortedUnmastered = shuffleWithRng(unmastered, rng).sort((a, b) => {
    const ra = masteryMap[toMasteryKey(a.canonicalTarget)];
    const rb = masteryMap[toMasteryKey(b.canonicalTarget)];
    const la = ra?.level ?? -1;
    const lb = rb?.level ?? -1;
    if (la !== lb) return la - lb;
    return (ra?.lastPracticedAt ?? 0) - (rb?.lastPracticedAt ?? 0);
  });

  const sortedMastered = shuffleWithRng(mastered, rng).sort((a, b) => {
    const ra = masteryMap[toMasteryKey(a.canonicalTarget)];
    const rb = masteryMap[toMasteryKey(b.canonicalTarget)];
    return (ra?.lastPracticedAt ?? 0) - (rb?.lastPracticedAt ?? 0);
  });

  const desiredMastered = sortedMastered.length > 0 && count >= 4 ? Math.min(2, sortedMastered.length) : 0;
  const targetUnmastered = Math.max(0, count - desiredMastered);

  const selected: TypingPrompt[] = sortedUnmastered.slice(0, targetUnmastered);
  if (desiredMastered > 0) {
    selected.push(...sortedMastered.slice(0, desiredMastered));
  }

  // Top up if either bucket ran short
  if (selected.length < count) {
    const usedIds = new Set(selected.map((s) => s.canonicalTarget));
    const extras = shuffleWithRng(
      [...sortedUnmastered, ...sortedMastered].filter((p) => !usedIds.has(p.canonicalTarget)),
      rng
    );
    selected.push(...extras.slice(0, count - selected.length));
  }

  return shuffleWithRng(selected.slice(0, count), rng);
}
