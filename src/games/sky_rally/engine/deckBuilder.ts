import type { VocabularyItem, GradeLevel } from '@data/types';
import { resolveCardImage } from '@/utils/cardUtils';
import type { PlacedBuilding } from '../../town_navigator/townGenerator';
import { getBuildingSpriteUrl } from '../../town_navigator/buildingSprites';
import {
  RING_PALETTE,
  type SkyContentSource,
  type SkyPromptCard,
  type SkyRingTarget,
} from './types';

function seededRng(seed: number): () => number {
  let s = seed | 0 || 12345;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleWithSeed<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  const rng = seededRng(seed);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const FALLBACK_VOCAB_DECK: SkyPromptCard[] = [
  { id: 'fb_apple', english: 'apple', japanese: 'りんご', imageUrl: null },
  { id: 'fb_banana', english: 'banana', japanese: 'バナナ', imageUrl: null },
  { id: 'fb_dog', english: 'dog', japanese: 'いぬ', imageUrl: null },
  { id: 'fb_cat', english: 'cat', japanese: 'ねこ', imageUrl: null },
  { id: 'fb_soccer', english: 'soccer', japanese: 'サッカー', imageUrl: null },
  { id: 'fb_sunny', english: 'sunny', japanese: 'はれ', imageUrl: null },
  { id: 'fb_pencil', english: 'pencil', japanese: 'えんぴつ', imageUrl: null },
  { id: 'fb_school', english: 'school', japanese: 'がっこう', imageUrl: null },
  { id: 'fb_station', english: 'station', japanese: 'えき', imageUrl: null },
  { id: 'fb_park', english: 'park', japanese: 'こうえん', imageUrl: null },
];

/** Builds a clean prompt deck from either active textbook vocabulary or the 3D Town's real buildings */
export function buildSkyPromptDeck(options: {
  source: SkyContentSource;
  vocabWords: VocabularyItem[];
  activeGrade?: GradeLevel;
  buildingsList?: PlacedBuilding[];
  seed?: number;
  maxCards?: number;
}): SkyPromptCard[] {
  const {
    source,
    vocabWords,
    activeGrade,
    buildingsList = [],
    seed = 42,
    maxCards = 24,
  } = options;

  if (source === 'TOWN_LANDMARKS' && buildingsList.length >= 4) {
    // Filter to unique named civic/commercial landmarks (skip generic houses/empty lots)
    const seen = new Set<string>();
    const landmarkCards: SkyPromptCard[] = [];
    for (const b of buildingsList) {
      if (b.tier <= 0) continue;
      if (seen.has(b.id)) continue;
      seen.add(b.id);
      landmarkCards.push({
        id: `lm_${b.id}`,
        english: b.nameEn,
        japanese: b.nameJa,
        imageUrl: getBuildingSpriteUrl(b.id),
        buildingId: b.id,
        anchorX: b.worldPos[0],
        anchorZ: b.worldPos[2],
      });
    }
    if (landmarkCards.length >= 4) {
      return shuffleWithSeed(landmarkCards, seed).slice(0, maxCards);
    }
  }

  // Default: Active Unit / Grade vocabulary from master_vocabulary.json
  const seenEn = new Set<string>();
  const cards: SkyPromptCard[] = [];
  for (const w of vocabWords) {
    const en = (w.english || '').trim();
    if (!en || seenEn.has(en.toLowerCase())) continue;
    seenEn.add(en.toLowerCase());
    const imgUrl = resolveCardImage(w, 'picture_only', activeGrade);
    cards.push({
      id: w.id || `w_${cards.length}`,
      english: en,
      japanese: w.ja_hiragana || w.ja_kanji || en,
      imageUrl: imgUrl,
    });
  }

  if (cards.length < 4) {
    return shuffleWithSeed([...cards, ...FALLBACK_VOCAB_DECK], seed).slice(0, Math.max(8, cards.length));
  }

  return shuffleWithSeed(cards, seed).slice(0, maxCards);
}

/**
 * Generates well-spaced All-Range Mode sky beacons across the 3D Town arena.
 * - When cards have building anchors (TOWN_LANDMARKS), beacons rise straight above their real roofs!
 * - Otherwise, beacons are distributed cleanly around the town intersections & outer valley so no two overlap.
 */
export function buildAllRangeArenaBeacons(
  cards: SkyPromptCard[],
  targetCardId: string,
  seed: number,
  maxBeacons: number = 8
): SkyRingTarget[] {
  if (cards.length === 0) return [];

  const target = cards.find((c) => c.id === targetCardId) || cards[0];
  const distractors = shuffleWithSeed(
    cards.filter((c) => c.id !== target.id),
    seed
  ).slice(0, Math.max(3, maxBeacons - 1));

  const chosen = shuffleWithSeed([target, ...distractors], seed ^ 0x9e3779b9);

  // Predefined scenic hover coordinates above the 3D Town parks, boulevards & railway perimeter
  const defaultSlots: Array<[number, number, number]> = [
    [0, 32, -48],     // North Boulevard
    [48, 30, -48],    // Northeast Quarter
    [76, 36, 0],      // East Railway Plaza
    [48, 28, 48],     // Southeast Quarter
    [0, 34, 54],      // South Boulevard
    [-48, 28, 48],    // Southwest Quarter
    [-76, 36, 0],     // West Railway Plaza
    [-48, 30, -48],   // Northwest Quarter
    [0, 44, 0],       // High Town Center Spire
    [92, 32, -64],    // Far Northeast Foothills
  ];
  const shuffledSlots = shuffleWithSeed(defaultSlots, seed + 17);

  return chosen.map((card, idx) => {
    const isLandmark = card.anchorX != null && card.anchorZ != null;
    const slot = shuffledSlots[idx % shuffledSlots.length];
    const x = isLandmark ? card.anchorX! : slot[0];
    const z = isLandmark ? card.anchorZ! : slot[2];
    const y = isLandmark ? 27 + (idx % 2) * 5 : slot[1];
    const yaw = Math.atan2(x, z);

    return {
      id: `beacon_${card.id}_${idx}`,
      cardId: card.id,
      labelEn: card.english,
      labelJa: card.japanese,
      imageUrl: card.imageUrl,
      shapeIndex: (idx % 4) as 0 | 1 | 2 | 3,
      colorHex: RING_PALETTE[idx % RING_PALETTE.length],
      x,
      y,
      z,
      yaw,
      radius: 7.4,
      isCorrect: card.id === target.id,
      isLandmark,
      buildingId: card.buildingId,
      state: 'ACTIVE',
    };
  });
}

/** Picks 3 distractors + 1 correct card for a Corridor gate */
export function buildCorridorGateOptions(
  deck: SkyPromptCard[],
  targetCard: SkyPromptCard,
  gateIndex: number,
  optionCount: 3 | 4 = 4,
  options?: { sessionSeed?: number; recentCorrectSlots?: number[] }
): Array<{
  cardId: string;
  labelEn: string;
  labelJa: string;
  imageUrl?: string | null;
  isCorrect: boolean;
}> {
  const sessionEntropy =
    options?.sessionSeed !== undefined
      ? options.sessionSeed | 0
      : Math.floor(Math.random() * 0x7fffffff);
  const baseSeed = (sessionEntropy ^ Math.imul(gateIndex + 1, 0x9e3779b1)) | 0;

  const others = shuffleWithSeed(
    deck.filter((c) => c.id !== targetCard.id),
    baseSeed ^ 0x517cc1b7
  ).slice(0, Math.max(2, optionCount - 1));

  const combined = shuffleWithSeed([targetCard, ...others], baseSeed ^ 0x85ebca6b);

  // Anti-streak guard: avoid placing the correct answer in the exact same lane 3 gates in a row
  const recent = options?.recentCorrectSlots;
  if (recent && recent.length >= 2 && combined.length > 1) {
    const last = recent[recent.length - 1];
    const prev = recent[recent.length - 2];
    if (last === prev) {
      const correctIdx = combined.findIndex((c) => c.id === targetCard.id);
      if (correctIdx === last) {
        const candidates = combined
          .map((_, idx) => idx)
          .filter((idx) => idx !== last);
        const rng = seededRng(baseSeed ^ 0xc2b2ae35);
        const swapIdx = candidates[Math.floor(rng() * candidates.length)];
        [combined[correctIdx], combined[swapIdx]] = [combined[swapIdx], combined[correctIdx]];
      }
    }
  }

  return combined.map((c) => ({
    cardId: c.id,
    labelEn: c.english,
    labelJa: c.japanese,
    imageUrl: c.imageUrl,
    isCorrect: c.id === targetCard.id,
  }));
}
