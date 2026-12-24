import type { GradeLevel, VocabularyItem } from '@data/types';
import { ALPHABET_PHONICS_BANK, JAPAN_ROMAJI_PROMPTS } from './romajiData';
import type {
  TypingCourse,
  TypingDifficulty,
  TypingPrompt,
  TypingQuestionCount,
} from './types';

// ============================================================================
// Multi-variant Hiragana -> Romaji Map (Hepburn first, Kunrei/Passport alts)
// ============================================================================

const DIGRAPH_ROMAJI: Record<string, string[]> = {
  きゃ: ['kya'], きゅ: ['kyu'], きょ: ['kyo'],
  しゃ: ['sha', 'sya'], しゅ: ['shu', 'syu'], しょ: ['sho', 'syo'], しぇ: ['she', 'sye'],
  ちゃ: ['cha', 'tya', 'cya'], ちゅ: ['chu', 'tyu', 'cyu'], ちょ: ['cho', 'tyo', 'cyo'], ちぇ: ['che', 'tye'],
  にゃ: ['nya'], にゅ: ['nyu'], にょ: ['nyo'],
  ひゃ: ['hya'], ひゅ: ['hyu'], ひょ: ['hyo'],
  みゃ: ['mya'], みゅ: ['myu'], みょ: ['myo'],
  りゃ: ['rya'], りゅ: ['ryu'], りょ: ['ryo'],
  ぎゃ: ['gya'], ぎゅ: ['gyu'], ぎょ: ['gyo'],
  じゃ: ['ja', 'zya', 'jya'], じゅ: ['ju', 'zyu', 'jyu'], じょ: ['jo', 'zyo', 'jyo'], じぇ: ['je', 'zye', 'jye'],
  ぢゃ: ['dya'], ぢゅ: ['dyu'], ぢょ: ['dyo'],
  びゃ: ['bya'], びゅ: ['byu'], びょ: ['byo'],
  ぴゃ: ['pya'], ぴゅ: ['pyu'], ぴょ: ['pyo'],
  ふぁ: ['fa'], ふぃ: ['fi'], ふぇ: ['fe'], ふぉ: ['fo'],
  てぃ: ['ti', 'thi'], でぃ: ['di', 'dhi'],
  ゔぁ: ['va'], ゔぃ: ['vi'], ゔぇ: ['ve'], ゔぉ: ['vo'],
  うぃ: ['wi'], うぇ: ['we'],
};

const MONOGRAPH_ROMAJI: Record<string, string[]> = {
  あ: ['a'], い: ['i'], う: ['u'], え: ['e'], お: ['o'],
  か: ['ka'], き: ['ki'], く: ['ku'], け: ['ke'], こ: ['ko'],
  さ: ['sa'], し: ['shi', 'si'], す: ['su'], せ: ['se'], そ: ['so'],
  た: ['ta'], ち: ['chi', 'ti'], つ: ['tsu', 'tu'], て: ['te'], と: ['to'],
  な: ['na'], に: ['ni'], ぬ: ['nu'], ね: ['ne'], の: ['no'],
  は: ['ha'], ひ: ['hi'], ふ: ['fu', 'hu'], へ: ['he'], ほ: ['ho'],
  ま: ['ma'], み: ['mi'], む: ['mu'], め: ['me'], も: ['mo'],
  や: ['ya'], ゆ: ['yu'], よ: ['yo'],
  ら: ['ra'], り: ['ri'], る: ['ru'], れ: ['re'], ろ: ['ro'],
  わ: ['wa'], を: ['wo'],
  が: ['ga'], ぎ: ['gi'], ぐ: ['gu'], げ: ['ge'], ご: ['go'],
  ざ: ['za'], じ: ['ji', 'zi'], ず: ['zu'], ぜ: ['ze'], ぞ: ['zo'],
  だ: ['da'], ぢ: ['di'], づ: ['du', 'zu'], で: ['de'], ど: ['do'],
  ば: ['ba'], び: ['bi'], ぶ: ['bu'], べ: ['be'], ぼ: ['bo'],
  ぱ: ['pa'], ぴ: ['pi'], ぷ: ['pu'], ぺ: ['pe'], ぽ: ['po'],
  ぁ: ['la', 'xa'], ぃ: ['li', 'xi'], ぅ: ['lu', 'xu'], ぇ: ['le', 'xe'], ぉ: ['lo', 'xo'],
  ゃ: ['lya', 'xya'], ゅ: ['lyu', 'xyu'], ょ: ['lyo', 'xyo'],
  っ: ['ltu', 'xtu', 'ltsu'],
  ん: ['n', 'nn', 'xn'],
  ー: ['-'],
  ゔ: ['vu'],
};

const VOWELS = new Set(['a', 'i', 'u', 'e', 'o']);

export interface TypingChunk {
  kana?: string;
  options: string[];          // Accepted romaji spellings or single ASCII char
  preferredIndex: number;     // Index into options for current displayed hint
  isSyllabicN?: boolean;      // True for ん chunk (supports single-n lookahead)
}

export interface PromptTypingState {
  promptId: string;
  isRomaji: boolean;
  chunks: TypingChunk[];
  chunkIndex: number;
  buffer: string;
  typedText: string;          // Characters actually typed and accepted so far
  totalExpectedChars: number; // Used for smooth progress ratio
  completed: boolean;
}

export interface ProcessKeyResult {
  nextState: PromptTypingState;
  matched: boolean;
  wordCompleted: boolean;
}

export interface TypingDisplayParts {
  typed: string;
  nextKey: string;
  remainingAfterNext: string;
  progressRatio: number;
}

/**
 * Normalize an English word or phrase into clean lowercase ASCII typable characters.
 */
export function normalizeEnglishTarget(raw: string): string {
  return raw
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2013|\u2014/g, '-')
    .replace(/[?!.,;:()[\]"]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Check if a normalized English target contains only ASCII typable chars (at least 1 letter).
 */
export function isValidEnglishTarget(raw: string): boolean {
  const cleaned = normalizeEnglishTarget(raw);
  if (cleaned.length < 1 || cleaned.length > 28) return false;
  if (!/[a-z]/.test(cleaned)) return false;
  return /^[a-z0-9 '-]+$/.test(cleaned);
}

/**
 * Convert a hiragana string into ordered chunks of accepted Romaji spellings.
 * Handles:
 *  - Digraphs (しゃ -> ['sha','sya'], ちゃ -> ['cha','tya','cya'], じゃ -> ['ja','zya','jya'])
 *  - Sokuon っ doubling next consonant (まっちゃ -> ['ma', 'tcha'|'ccha'|'ttya'|'ccya'])
 *  - Syllabic ん accepting single 'n' before non-vowel/non-y/non-n, OR 'nn'/'xn'
 *  - Long vowel mark ー as '-'
 */
export function tokenizeHiragana(hiragana: string): TypingChunk[] {
  const clean = hiragana.replace(/\s+/g, '').trim();
  const rawTokens: Array<{ kana: string; isSokuon?: boolean; isN?: boolean; options: string[] }> = [];

  let i = 0;
  while (i < clean.length) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (ch === 'っ') {
      rawTokens.push({ kana: 'っ', isSokuon: true, options: ['ltu', 'xtu', 'ltsu'] });
      i += 1;
      continue;
    }

    if (next && DIGRAPH_ROMAJI[ch + next]) {
      rawTokens.push({ kana: ch + next, options: [...DIGRAPH_ROMAJI[ch + next]] });
      i += 2;
      continue;
    }

    if (ch === 'ん') {
      rawTokens.push({ kana: 'ん', isN: true, options: ['n', 'nn', 'xn'] });
      i += 1;
      continue;
    }

    if (MONOGRAPH_ROMAJI[ch]) {
      rawTokens.push({ kana: ch, options: [...MONOGRAPH_ROMAJI[ch]] });
      i += 1;
      continue;
    }

    if (/^[a-z0-9'-]$/i.test(ch)) {
      rawTokens.push({ kana: ch, options: [ch.toLowerCase()] });
    }
    i += 1;
  }

  // Merge sokuon っ into the following consonant chunk(s)
  const chunks: TypingChunk[] = [];
  for (let idx = 0; idx < rawTokens.length; idx++) {
    const tok = rawTokens[idx];
    if (tok.isSokuon && idx + 1 < rawTokens.length) {
      const following = rawTokens[idx + 1];
      const mergedOptions: string[] = [];
      for (const opt of following.options) {
        const first = opt[0];
        if (first && /[a-z]/.test(first) && !VOWELS.has(first) && first !== 'n') {
          const doubled = first + opt;
          if (!mergedOptions.includes(doubled)) mergedOptions.push(doubled);
        }
      }
      // Special friendly variant for っちゃ/っち/っちゅ/っちょ: 'tch...' (e.g. matcha)
      if (following.kana.startsWith('ち')) {
        for (const opt of following.options) {
          if (opt.startsWith('ch')) {
            const tVariant = 't' + opt;
            if (!mergedOptions.includes(tVariant)) mergedOptions.unshift(tVariant);
          }
        }
      }
      // Also allow explicit xtu/ltu + following
      for (const opt of following.options) {
        const xtuVar = 'xtu' + opt;
        const ltuVar = 'ltu' + opt;
        if (!mergedOptions.includes(xtuVar)) mergedOptions.push(xtuVar);
        if (!mergedOptions.includes(ltuVar)) mergedOptions.push(ltuVar);
      }

      if (mergedOptions.length > 0) {
        chunks.push({
          kana: 'っ' + following.kana,
          options: mergedOptions,
          preferredIndex: 0,
        });
        idx += 1;
        continue;
      }
    }

    if (tok.isN) {
      const following = rawTokens[idx + 1];
      const canUseSingleN = (() => {
        if (!following) return false; // End of word requires nn or single-n? Wait: allow single 'n' at end of word too for kids!
        const nextFirst = following.options[0]?.[0] || '';
        if (!nextFirst) return true;
        if (VOWELS.has(nextFirst) || nextFirst === 'y' || nextFirst === 'n') return false;
        return true;
      })();

      // Allow single 'n' before safe consonants OR at end of word for kid-friendly play
      const isWordEnd = !following;
      const options = canUseSingleN
        ? ['n', 'nn', 'xn']
        : isWordEnd
          ? ['n', 'nn', 'xn']
          : ['nn', 'xn'];

      chunks.push({
        kana: 'ん',
        options,
        preferredIndex: 0,
        isSyllabicN: true,
      });
      continue;
    }

    chunks.push({
      kana: tok.kana,
      options: tok.options,
      preferredIndex: 0,
    });
  }

  return chunks;
}

/**
 * Create a fresh typing state for a single prompt.
 */
export function createPromptTypingState(prompt: TypingPrompt): PromptTypingState {
  const chunks: TypingChunk[] = prompt.isRomaji && prompt.hiragana
    ? tokenizeHiragana(prompt.hiragana)
    : Array.from(normalizeEnglishTarget(prompt.canonicalTarget)).map((ch) => ({
        options: [ch],
        preferredIndex: 0,
      }));

  const totalExpectedChars = Math.max(
    1,
    chunks.reduce((sum, c) => sum + (c.options[0]?.length || 1), 0)
  );

  return {
    promptId: prompt.id,
    isRomaji: Boolean(prompt.isRomaji),
    chunks,
    chunkIndex: 0,
    buffer: '',
    typedText: '',
    totalExpectedChars,
    completed: chunks.length === 0,
  };
}

function normalizeKeyInput(rawKey: string): string | null {
  if (!rawKey || rawKey.length !== 1) return null;
  const lower = rawKey.toLowerCase();
  if (/^[a-z0-9 '-]$/.test(lower)) return lower;
  return null;
}

function canAdvanceNWithNextChunk(nextChunk: TypingChunk | undefined, nextKey: string): boolean {
  if (!nextChunk) return false;
  if (VOWELS.has(nextKey) || nextKey === 'y' || nextKey === 'n') return false;
  return nextChunk.options.some((opt) => opt.startsWith(nextKey));
}

/**
 * Process a single character keystroke against the active PromptTypingState.
 * Never wipes progress on mistype.
 */
export function processKeyInput(state: PromptTypingState, rawKey: string): ProcessKeyResult {
  if (state.completed) {
    return { nextState: state, matched: false, wordCompleted: true };
  }

  const key = normalizeKeyInput(rawKey);
  if (!key) {
    return { nextState: state, matched: false, wordCompleted: false };
  }

  const activeChunk = state.chunks[state.chunkIndex];
  if (!activeChunk) {
    return {
      nextState: { ...state, completed: true },
      matched: false,
      wordCompleted: true,
    };
  }

  const candidate = state.buffer + key;
  const exactMatch = activeChunk.options.some((opt) => opt === candidate);
  const prefixMatchIndices: number[] = [];
  activeChunk.options.forEach((opt, i) => {
    if (opt.startsWith(candidate)) prefixMatchIndices.push(i);
  });

  // Case 1: Single 'n' followed immediately by a non-vowel/non-y/non-n consonant that starts the next chunk
  // (e.g. player typing 'shinkansen' where ん allows 'n' or 'nn', and types 'k' after 'n')
  if (
    activeChunk.isSyllabicN &&
    state.buffer === 'n' &&
    key !== 'n' &&
    canAdvanceNWithNextChunk(state.chunks[state.chunkIndex + 1], key)
  ) {
    const afterNState: PromptTypingState = {
      ...state,
      chunkIndex: state.chunkIndex + 1,
      buffer: '',
      typedText: state.typedText,
    };
    return processKeyInput(afterNState, key);
  }

  // Case 2: Exact match — ONLY finalize syllabic 'n' immediately if 'nn' isn't also a valid continuation
  // when there's a following chunk that cannot start with 'n', or if we're strictly matching a single option.
  if (exactMatch) {
    // Special rule for ん with buffer '' and key 'n': if options includes 'nn' AND next chunk exists,
    // wait as a prefix so user can type either 'nn' OR single 'n' + next consonant!
    const nextChunk = state.chunks[state.chunkIndex + 1];
    if (
      activeChunk.isSyllabicN &&
      candidate === 'n' &&
      activeChunk.options.includes('nn') &&
      nextChunk
    ) {
      return {
        nextState: {
          ...state,
          buffer: 'n',
          typedText: state.typedText + key,
        },
        matched: true,
        wordCompleted: false,
      };
    }

    const nextIndex = state.chunkIndex + 1;
    const isDone = nextIndex >= state.chunks.length;
    return {
      nextState: {
        ...state,
        chunkIndex: nextIndex,
        buffer: '',
        typedText: state.typedText + key,
        completed: isDone,
      },
      matched: true,
      wordCompleted: isDone,
    };
  }

  // Case 3: Valid prefix of at least one accepted variant
  if (prefixMatchIndices.length > 0) {
    const updatedChunks =
      prefixMatchIndices[0] === activeChunk.preferredIndex
        ? state.chunks
        : state.chunks.map((c, idx) =>
            idx === state.chunkIndex ? { ...c, preferredIndex: prefixMatchIndices[0] } : c
          );
    return {
      nextState: {
        ...state,
        chunks: updatedChunks,
        buffer: candidate,
        typedText: state.typedText + key,
      },
      matched: true,
      wordCompleted: false,
    };
  }

  // Case 4: Mistype — preserve existing progress
  return {
    nextState: state,
    matched: false,
    wordCompleted: false,
  };
}

/**
 * Derive display strings and progress ratio for UI highlight and active key glow.
 */
export function getTypingDisplayParts(state: PromptTypingState): TypingDisplayParts {
  if (state.completed || state.chunkIndex >= state.chunks.length) {
    return {
      typed: state.typedText,
      nextKey: '',
      remainingAfterNext: '',
      progressRatio: 1,
    };
  }

  const activeChunk = state.chunks[state.chunkIndex];
  const preferredOpt = activeChunk.options[activeChunk.preferredIndex] || activeChunk.options[0] || '';
  const activeRem = preferredOpt.startsWith(state.buffer)
    ? preferredOpt.slice(state.buffer.length)
    : preferredOpt;

  let futureRem = '';
  for (let i = state.chunkIndex + 1; i < state.chunks.length; i++) {
    const c = state.chunks[i];
    futureRem += c.options[c.preferredIndex] || c.options[0] || '';
  }

  const fullRemaining = activeRem + futureRem;
  const nextKey = fullRemaining.charAt(0) || '';
  const remainingAfterNext = fullRemaining.slice(1);

  const totalDynamic = Math.max(1, state.typedText.length + fullRemaining.length);
  const progressRatio = Math.min(1, Math.max(0, state.typedText.length / totalDynamic));

  return {
    typed: state.typedText,
    nextKey,
    remainingAfterNext,
    progressRatio,
  };
}

// ============================================================================
// Seeded PRNG & Shuffle
// ============================================================================

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng<T>(items: T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// ============================================================================
// Deck Builder
// ============================================================================

export function numberToEnglish(n: number): string {
  const num = Math.max(0, Math.min(100, Math.round(n)));
  if (num === 100) return 'one hundred';
  const ones = [
    'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
    'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
  ];
  if (num < 20) return ones[num];
  const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  const t = Math.floor(num / 10);
  const o = num % 10;
  return o === 0 ? tens[t] : `${tens[t]}-${ones[o]}`;
}

export function generateEigoMathPrompts(
  difficulty: TypingDifficulty,
  count: number,
  rng: () => number = Math.random
): TypingPrompt[] {
  const targetCount = Math.max(1, count);
  const prompts: TypingPrompt[] = [];
  let prevDisplay = '';

  const randInt = (min: number, max: number) => min + Math.floor(rng() * (max - min + 1));

  for (let i = 0; i < targetCount; i++) {
    let prompt: TypingPrompt | null = null;
    for (let attempt = 0; attempt < 12; attempt++) {
      let displayText = '';
      let japanese = '';
      let answer = 0;
      let emoji = '➕';

      if (difficulty === 'EASY') {
        const isAdd = rng() < 0.65;
        if (isAdd) {
          const a = randInt(1, 12);
          const b = randInt(1, Math.min(12, 20 - a));
          answer = a + b;
          displayText = `${numberToEnglish(a)} + ${numberToEnglish(b)} = ?`;
          japanese = `${a} + ${b}`;
          emoji = '➕';
        } else {
          const a = randInt(4, 20);
          const b = randInt(1, a - 2);
          answer = a - b;
          displayText = `${numberToEnglish(a)} - ${numberToEnglish(b)} = ?`;
          japanese = `${a} - ${b}`;
          emoji = '➖';
        }
      } else if (difficulty === 'NORMAL') {
        const roll = rng();
        if (roll < 0.6) {
          const a = randInt(2, 9);
          const b = randInt(2, 9);
          answer = a * b;
          displayText = `${numberToEnglish(a)} × ${numberToEnglish(b)} = ?`;
          japanese = '九九 (かけ算)';
          emoji = '✖️';
        } else if (roll < 0.8) {
          const a = randInt(10, 45);
          const b = randInt(5, 35);
          answer = a + b;
          displayText = `${numberToEnglish(a)} + ${numberToEnglish(b)} = ?`;
          japanese = '英語のたし算';
          emoji = '➕';
        } else {
          const a = randInt(20, 60);
          const b = randInt(5, Math.min(28, a - 3));
          answer = a - b;
          displayText = `${numberToEnglish(a)} - ${numberToEnglish(b)} = ?`;
          japanese = '英語のひき算';
          emoji = '➖';
        }
      } else {
        const roll = rng();
        if (roll < 0.4) {
          const a = randInt(1, 9) * 50 + randInt(0, 1) * 10;
          const b = randInt(1, 6) * 50 + randInt(0, 1) * 20;
          answer = a + b;
          displayText = `¥${a} + ¥${b} = ?`;
          japanese = 'おかいもの暗算';
          emoji = '💴';
        } else if (roll < 0.72) {
          const a = randInt(3, 9) * 100;
          const b = randInt(1, Math.floor((a - 50) / 50)) * 50 - (rng() < 0.5 ? 20 : 0);
          answer = a - b;
          displayText = `¥${a} - ¥${b} = ?`;
          japanese = 'おつり計算';
          emoji = '💴';
        } else if (roll < 0.86) {
          const qty = randInt(2, 5);
          const unit = randInt(2, 6) * 50 + (rng() < 0.4 ? 20 : 0);
          answer = qty * unit;
          displayText = `${numberToEnglish(qty)} × ¥${unit} = ?`;
          japanese = 'おかいもの暗算';
          emoji = '🛒';
        } else {
          const a = randInt(22, 68);
          const b = randInt(13, 31);
          answer = a + b;
          displayText = `${numberToEnglish(a)} + ${numberToEnglish(b)} = ?`;
          japanese = 'チャレンジ暗算';
          emoji = '🧠';
        }
      }

      if (displayText !== prevDisplay || attempt === 11) {
        prevDisplay = displayText;
        prompt = {
          id: `math_${difficulty.toLowerCase()}_${i}_${answer}`,
          displayText,
          japanese,
          canonicalTarget: String(answer),
          emoji,
          isRomaji: false,
          isMath: true,
        };
        break;
      }
    }
    if (prompt) prompts.push(prompt);
  }

  return prompts;
}

export interface BuildTypingDeckOptions {
  course: TypingCourse;
  difficulty: TypingDifficulty;
  count: TypingQuestionCount | number;
  vocabItems?: VocabularyItem[];
  grade?: GradeLevel;
  resolveImage?: (w: VocabularyItem) => string | null;
  seed?: number;
}

export function buildTypingDeck(options: BuildTypingDeckOptions): TypingPrompt[] {
  const {
    course,
    difficulty,
    count,
    vocabItems = [],
    resolveImage,
    seed,
  } = options;

  const rng = typeof seed === 'number' ? mulberry32(seed) : Math.random;

  if (course === 'EIGO_MATH') {
    return generateEigoMathPrompts(difficulty, count, rng);
  }

  if (course === 'JAPAN_ROMAJI') {
    const primary = JAPAN_ROMAJI_PROMPTS.filter((p) => p.difficulty === difficulty);
    const others = JAPAN_ROMAJI_PROMPTS.filter((p) => p.difficulty !== difficulty);
    const pool = primary.length >= count ? primary : [...primary, ...others];
    return shuffleWithRng(pool, rng)
      .slice(0, count)
      .map((item) => ({
        id: item.id,
        displayText: item.hiragana,
        japanese: item.kanji,
        hiragana: item.hiragana,
        canonicalTarget: item.romajiHint,
        emoji: item.emoji,
        isRomaji: true,
      }));
  }

  if (course === 'ALPHABET_PHONICS') {
    const primary = ALPHABET_PHONICS_BANK.filter((p) => p.difficulty === difficulty);
    const others = ALPHABET_PHONICS_BANK.filter((p) => p.difficulty !== difficulty);
    const pool = primary.length >= count ? primary : [...primary, ...others];
    return shuffleWithRng(pool, rng)
      .slice(0, count)
      .map((item) => ({
        id: item.id,
        displayText: item.word,
        japanese: item.japanese,
        canonicalTarget: normalizeEnglishTarget(item.word),
        emoji: item.emoji,
        isRomaji: false,
      }));
  }

  // VOCAB_UNIT
  const seenTargets = new Set<string>();
  const validVocab: TypingPrompt[] = [];
  for (const w of vocabItems) {
    if (!w?.english || !isValidEnglishTarget(w.english)) continue;
    const target = normalizeEnglishTarget(w.english);
    if (seenTargets.has(target)) continue;
    seenTargets.add(target);
    validVocab.push({
      id: w.id || `vocab_${target.replace(/\s+/g, '_')}`,
      displayText: target,
      japanese: w.ja_hiragana || w.ja_kanji || '',
      canonicalTarget: target,
      imageUrl: resolveImage ? resolveImage(w) : (w.primary_image || w.card_image || null),
      audioUrl: w.primary_audio || w.sound_file || null,
      isRomaji: false,
    });
  }

  const bucketFilter = (p: TypingPrompt): boolean => {
    const len = p.canonicalTarget.length;
    if (difficulty === 'EASY') return len >= 2 && len <= 5 && !p.canonicalTarget.includes(' ');
    if (difficulty === 'NORMAL') return len >= 5 && len <= 10;
    return len >= 8 || p.canonicalTarget.includes(' ');
  };

  let primary = validVocab.filter(bucketFilter);
  const rest = validVocab.filter((p) => !bucketFilter(p));
  let candidates: TypingPrompt[] = [];

  if (primary.length >= count) {
    candidates = shuffleWithRng(primary, rng).slice(0, count);
  } else {
    candidates = [
      ...shuffleWithRng(primary, rng),
      ...shuffleWithRng(rest, rng),
    ].slice(0, count);
  }

  // Graceful fallback to ALPHABET_PHONICS_BANK if unit has too few valid words
  if (candidates.length < count) {
    const existing = new Set(candidates.map((c) => c.canonicalTarget));
    const fallbackPrimary = ALPHABET_PHONICS_BANK.filter((p) => p.difficulty === difficulty);
    const fallbackAll = [...fallbackPrimary, ...ALPHABET_PHONICS_BANK.filter((p) => p.difficulty !== difficulty)];
    const fillers = shuffleWithRng(
      fallbackAll.filter((f) => !existing.has(normalizeEnglishTarget(f.word))),
      rng
    ).map((item) => ({
      id: item.id,
      displayText: item.word,
      japanese: item.japanese,
      canonicalTarget: normalizeEnglishTarget(item.word),
      emoji: item.emoji,
      isRomaji: false,
    }));
    candidates = [...candidates, ...fillers].slice(0, count);
  }

  return candidates;
}

// ============================================================================
// Metrics, Keys & Formatting
// ============================================================================

export function computeRaceMetrics(elapsedMs: number, correctKeys: number, mistakes: number) {
  const safeElapsed = Math.max(200, elapsedMs);
  const totalAttempts = Math.max(0, correctKeys + mistakes);
  const seconds = safeElapsed / 1000;
  const kps = Number((correctKeys / seconds).toFixed(2));
  const wpm = Math.round((correctKeys / 5) / (seconds / 60));
  const accuracy = totalAttempts === 0 ? 100 : Math.round((correctKeys / totalAttempts) * 100);
  return { elapsedMs: Math.round(safeElapsed), kps, wpm, accuracy };
}

export function formatRaceTime(ms: number | null | undefined): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return '---.--';
  return (ms / 1000).toFixed(2);
}

export function makeBucketKey(
  course: TypingCourse,
  difficulty: TypingDifficulty,
  count: TypingQuestionCount
): string {
  return `${course}__${difficulty}__${count}`;
}

export function computeTypingRaceScore(
  completedWords: number,
  currentCharRatio: number,
  accuracy: number,
  finished: boolean,
  finishTimeMs: number | null
): number {
  const progressPts = Math.round((completedWords + currentCharRatio) * 100);
  const accBonus = Math.round(accuracy * 0.5);
  const finishBonus = finished && finishTimeMs ? Math.max(50, Math.round(500 - finishTimeMs / 100)) : 0;
  return progressPts + accBonus + finishBonus;
}
