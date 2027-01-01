import type { ActiveModel } from '../buildingCatalog';
import type { BuildingPlacementSpec } from '../townGenerator';
import type {
  MayorPlayMode,
  MayorProgressSnapshot,
  MayorResidentSnapshot,
  MayorTownRank,
  TownBlueprint,
} from '../townBlueprint';
import {
  enrichSpecWithResidentialDna,
  getRoadFrontageRotations,
} from './lotValidator';
import {
  MAYOR_QUEST_CATALOG,
  QUEST_BY_ID,
  type MayorQuestTemplate,
} from './mayorQuests';

export interface MayorRankMeta {
  rank: MayorTownRank;
  titleEn: string;
  titleJa: string;
  minPop: number;
  minQuests: number;
  badgeColor: string;
}

export const MAYOR_RANK_META: Record<MayorTownRank, MayorRankMeta> = {
  1: {
    rank: 1,
    titleEn: 'Starter Hamlet',
    titleJa: 'はじまりの町',
    minPop: 0,
    minQuests: 0,
    badgeColor: 'from-emerald-500 to-teal-600',
  },
  2: {
    rank: 2,
    titleEn: 'Growing Town',
    titleJa: 'にぎやかな町',
    minPop: 20,
    minQuests: 3,
    badgeColor: 'from-sky-500 to-blue-600',
  },
  3: {
    rank: 3,
    titleEn: 'Bustling City',
    titleJa: '活気ある街',
    minPop: 36,
    minQuests: 7,
    badgeColor: 'from-indigo-500 to-violet-600',
  },
  4: {
    rank: 4,
    titleEn: 'Metropolis!',
    titleJa: 'メトロポリス',
    minPop: 56,
    minQuests: 12,
    badgeColor: 'from-amber-500 to-orange-600',
  },
};

export const RANK_1_MODELS: ActiveModel[] = [
  'HOUSE',
  'EMPTY_LOT',
  'CONVENIENCE_STORE',
  'RESTAURANT',
  'BOOKSTORE',
  'FLOWER_SHOP',
  'POST_OFFICE',
  'BUS_STOP',
  'POLICE_BOX',
];

export const RANK_2_MODELS: ActiveModel[] = [
  'APARTMENT',
  'PARK',
  'SCHOOL',
  'LIBRARY',
  'SUPERMARKET',
  'HOSPITAL',
  'FIRE_STATION',
  'POLICE_STATION',
];

export const RANK_3_MODELS_G5: ActiveModel[] = [
  'STATION',
  'CITY_HALL',
  'MUSEUM',
  'GYM',
  'TEMPLE',
  'SHRINE',
  'GARDEN',
];

export const RANK_3_MODELS_G6: ActiveModel[] = [
  'JUNIOR_HIGH_SCHOOL',
  'DEPARTMENT_STORE',
  'SWIMMING_POOL',
];

export const RANK_4_MODELS: ActiveModel[] = [
  'STADIUM',
  'ZOO',
  'AQUARIUM',
  'CASTLE',
  'AMUSEMENT_PARK',
];

const NOISY_MODELS = new Set<ActiveModel>(['STADIUM', 'AMUSEMENT_PARK']);
const GREEN_MODELS = new Set<ActiveModel>(['PARK', 'GARDEN', 'EMPTY_LOT', 'FLOWER_SHOP']);
const SHOP_MODELS = new Set<ActiveModel>([
  'CONVENIENCE_STORE',
  'RESTAURANT',
  'BOOKSTORE',
  'FLOWER_SHOP',
  'SUPERMARKET',
  'POST_OFFICE',
  'BUS_STOP',
]);

interface ResidentPersonaSeed {
  nameEn: string;
  nameJa: string;
  shirtColor: string;
  shortsColor: string;
  hairColor: string;
  capColor: string;
  headgear: 'CAP' | 'HEADBAND' | 'NONE';
}

const RESIDENT_PERSONA_POOL: ResidentPersonaSeed[] = [
  { nameEn: 'Kenji', nameJa: 'けんじ', shirtColor: '#3b82f6', shortsColor: '#1e293b', hairColor: '#1e1b2e', capColor: '#ef4444', headgear: 'CAP' },
  { nameEn: 'Mika', nameJa: 'みか', shirtColor: '#ec4899', shortsColor: '#312e81', hairColor: '#3b2416', capColor: '#f59e0b', headgear: 'HEADBAND' },
  { nameEn: 'Leo', nameJa: 'レオ', shirtColor: '#10b981', shortsColor: '#334155', hairColor: '#7c4a21', capColor: '#0ea5e9', headgear: 'NONE' },
  { nameEn: 'Hana', nameJa: 'はな', shirtColor: '#f59e0b', shortsColor: '#1e293b', hairColor: '#231915', capColor: '#ec4899', headgear: 'NONE' },
  { nameEn: 'Sora', nameJa: 'そら', shirtColor: '#6366f1', shortsColor: '#0f172a', hairColor: '#1f2937', capColor: '#22c55e', headgear: 'CAP' },
  { nameEn: 'Emma', nameJa: 'エマ', shirtColor: '#ef4444', shortsColor: '#1e3a8a', hairColor: '#a16207', capColor: '#fbbf24', headgear: 'HEADBAND' },
  { nameEn: 'Yuto', nameJa: 'ゆうと', shirtColor: '#14b8a6', shortsColor: '#1e293b', hairColor: '#18181b', capColor: '#3b82f6', headgear: 'CAP' },
  { nameEn: 'Aoi', nameJa: 'あおい', shirtColor: '#a855f7', shortsColor: '#334155', hairColor: '#271c19', capColor: '#f43f5e', headgear: 'NONE' },
  { nameEn: 'Noah', nameJa: 'ノア', shirtColor: '#0284c7', shortsColor: '#0f172a', hairColor: '#5c3a21', capColor: '#f97316', headgear: 'NONE' },
  { nameEn: 'Mei', nameJa: 'めい', shirtColor: '#f43f5e', shortsColor: '#1e293b', hairColor: '#1f191a', capColor: '#a855f7', headgear: 'HEADBAND' },
  { nameEn: 'Ren', nameJa: 'れん', shirtColor: '#84cc16', shortsColor: '#1e293b', hairColor: '#27272a', capColor: '#0284c7', headgear: 'CAP' },
  { nameEn: 'Chloe', nameJa: 'クロエ', shirtColor: '#f97316', shortsColor: '#312e81', hairColor: '#92400e', capColor: '#10b981', headgear: 'NONE' },
  { nameEn: 'Haru', nameJa: 'はる', shirtColor: '#06b6d4', shortsColor: '#1e293b', hairColor: '#1c1917', capColor: '#eab308', headgear: 'CAP' },
  { nameEn: 'Yui', nameJa: 'ゆい', shirtColor: '#e11d48', shortsColor: '#334155', hairColor: '#2b1d15', capColor: '#38bdf8', headgear: 'NONE' },
  { nameEn: 'Sam', nameJa: 'サム', shirtColor: '#2563eb', shortsColor: '#0f172a', hairColor: '#713f12', capColor: '#ef4444', headgear: 'HEADBAND' },
  { nameEn: 'Rina', nameJa: 'りな', shirtColor: '#d946ef', shortsColor: '#1e293b', hairColor: '#1e1b2e', capColor: '#22c55e', headgear: 'NONE' },
];

export const MAX_ACTIVE_RESIDENTS = 16;
export const MAX_CONCURRENT_QUESTS = 4;

export function getUnlockedModelsForState(
  rank: MayorTownRank,
  mode: MayorPlayMode,
  curriculumGrade: 5 | 6
): Set<ActiveModel> {
  if (mode === 'SANDBOX') {
    const all = new Set<ActiveModel>([
      ...RANK_1_MODELS,
      ...RANK_2_MODELS,
      ...RANK_3_MODELS_G5,
      ...RANK_3_MODELS_G6,
      ...RANK_4_MODELS,
    ]);
    return all;
  }

  const unlocked = new Set<ActiveModel>(RANK_1_MODELS);
  if (rank >= 2) {
    RANK_2_MODELS.forEach((m) => unlocked.add(m));
  }
  if (rank >= 3) {
    RANK_3_MODELS_G5.forEach((m) => unlocked.add(m));
    if (curriculumGrade === 6) {
      RANK_3_MODELS_G6.forEach((m) => unlocked.add(m));
    }
  }
  if (rank >= 4) {
    RANK_4_MODELS.forEach((m) => unlocked.add(m));
  }
  return unlocked;
}

export function getMinimumRankForModel(id: ActiveModel): MayorTownRank {
  if (RANK_1_MODELS.includes(id)) return 1;
  if (RANK_2_MODELS.includes(id)) return 2;
  if (RANK_3_MODELS_G5.includes(id) || RANK_3_MODELS_G6.includes(id)) return 3;
  return 4;
}

function gridDistance(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(ax - bx, az - bz);
}

/**
 * Checks whether a single resident's active quest is satisfied by the current town placements.
 */
export function isQuestSatisfiedForResident(
  quest: MayorQuestTemplate,
  resident: MayorResidentSnapshot,
  placements: BuildingPlacementSpec[]
): boolean {
  const accepted = quest.acceptedModels ?? [quest.targetModel];
  for (const p of placements) {
    if (!accepted.includes(p.id)) continue;
    if (quest.constraint === 'ANYWHERE') {
      return true;
    }
    const maxDist = quest.maxGridDist ?? 7;
    if (gridDistance(resident.homeGx, resident.homeGz, p.centerGx, p.centerGz) <= maxDist) {
      return true;
    }
  }
  return false;
}

function hasUnresolvedNoiseComplaint(
  resident: MayorResidentSnapshot,
  placements: BuildingPlacementSpec[]
): boolean {
  const hasNearbyNoise = placements.some(
    (p) =>
      NOISY_MODELS.has(p.id) &&
      gridDistance(resident.homeGx, resident.homeGz, p.centerGx, p.centerGz) <= 5.5
  );
  if (!hasNearbyNoise) return false;
  const hasNearbyGreen = placements.some(
    (p) =>
      GREEN_MODELS.has(p.id) &&
      gridDistance(resident.homeGx, resident.homeGz, p.centerGx, p.centerGz) <= 6.0
  );
  return !hasNearbyGreen;
}

export function computeTownPopulation(
  placements: BuildingPlacementSpec[],
  fulfilledQuestCount: number
): number {
  let pop = 0;
  for (const p of placements) {
    if (p.id === 'HOUSE') pop += 4;
    else if (p.id === 'APARTMENT') pop += 12;
    else if (p.tier === 1) pop += 2;
    else if (p.tier === 2) pop += 3;
    else if (p.tier === 3) pop += 6;
  }
  pop += fulfilledQuestCount * 2;
  return pop;
}

export function computeTownRank(population: number, fulfilledQuestCount: number): MayorTownRank {
  if (population >= MAYOR_RANK_META[4].minPop || fulfilledQuestCount >= MAYOR_RANK_META[4].minQuests) {
    return 4;
  }
  if (population >= MAYOR_RANK_META[3].minPop || fulfilledQuestCount >= MAYOR_RANK_META[3].minQuests) {
    return 3;
  }
  if (population >= MAYOR_RANK_META[2].minPop || fulfilledQuestCount >= MAYOR_RANK_META[2].minQuests) {
    return 2;
  }
  return 1;
}

export function computeTownHappiness(
  placements: BuildingPlacementSpec[],
  residents: MayorResidentSnapshot[]
): number {
  if (residents.length === 0) return 65;

  let totalScore = 0;
  for (const res of residents) {
    let score = 58 + Math.min(24, res.hearts * 8);
    // Greenery synergy within 7 cells
    if (
      placements.some(
        (p) =>
          GREEN_MODELS.has(p.id) &&
          gridDistance(res.homeGx, res.homeGz, p.centerGx, p.centerGz) <= 7.0
      )
    ) {
      score += 10;
    }
    // Shop convenience within 8 cells
    if (
      placements.some(
        (p) =>
          SHOP_MODELS.has(p.id) &&
          gridDistance(res.homeGx, res.homeGz, p.centerGx, p.centerGz) <= 8.0
      )
    ) {
      score += 8;
    }
    // Unresolved stadium/amusement park noise penalty
    if (hasUnresolvedNoiseComplaint(res, placements)) {
      score -= 18;
    }
    totalScore += Math.max(25, Math.min(100, score));
  }

  return Math.round(totalScore / residents.length);
}

/**
 * Creates a fresh Starter Town `TownBlueprint` for MetropolisMania Mayor Mode:
 * - Central Mayor's Home + 2 starter neighbor houses + 1 cozy pocket park around the central crossroads
 * - 3 pioneer residents waiting on their sidewalks with Rank 1 English requests
 */
export function createStarterMayorBlueprint(
  curriculumGrade: 5 | 6 = 5,
  mode: MayorPlayMode = 'CAMPAIGN',
  townName = 'My Dream Town',
  ambientSeed = Math.floor(Math.random() * 899999) + 100000
): TownBlueprint {
  const starterSpecsRaw: BuildingPlacementSpec[] = [
    // Mayor's Home (facing central north-south boulevard)
    {
      id: 'HOUSE',
      tier: 0,
      centerGx: 10,
      centerGz: 13,
      wCells: 1,
      dCells: 1,
      rotationY: Math.PI / 2,
    },
    // Pioneer Neighbor 1 (Kenji's House)
    {
      id: 'HOUSE',
      tier: 0,
      centerGx: 13,
      centerGz: 10,
      wCells: 1,
      dCells: 1,
      rotationY: 0,
    },
    // Pioneer Neighbor 2 (Mika's House)
    {
      id: 'HOUSE',
      tier: 0,
      centerGx: 13,
      centerGz: 13,
      wCells: 1,
      dCells: 1,
      rotationY: Math.PI,
    },
    // Starter Pocket Park across the boulevard
    {
      id: 'EMPTY_LOT',
      tier: 0,
      centerGx: 10,
      centerGz: 10,
      wCells: 1,
      dCells: 1,
      rotationY: 0,
    },
  ];

  const placements = starterSpecsRaw.map((spec, idx) =>
    enrichSpecWithResidentialDna(spec, ambientSeed, idx)
  );

  const now = Date.now();
  const baseBlueprint: TownBlueprint = {
    version: 1,
    id: `town_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: townName,
    createdAt: now,
    updatedAt: now,
    mode,
    curriculumGrade,
    ambientSeed,
    placements,
    homePlacementIndex: 0,
  };

  const evaluated = evaluateMayorProgress(baseBlueprint);
  return evaluated.blueprint;
}

export interface MayorEvaluationResult {
  blueprint: TownBlueprint;
  newlyFulfilled: Array<{
    resident: MayorResidentSnapshot;
    quest: MayorQuestTemplate;
  }>;
  rankedUpTo: MayorTownRank | null;
  newResidentMovedIn: MayorResidentSnapshot | null;
}

/**
 * Evaluates resident move-ins, quest completions, noise complaints, population, happiness,
 * and Rank 1 -> 4 progression after any town edit or mode toggle.
 */
export function evaluateMayorProgress(
  inputBlueprint: TownBlueprint
): MayorEvaluationResult {
  const placements = inputBlueprint.placements;
  const prev: MayorProgressSnapshot = inputBlueprint.mayorProgress ?? {
    rank: 1,
    population: 0,
    happiness: 70,
    fulfilledQuestCount: 0,
    completedQuestIds: [],
    residents: [],
  };

  const prevRank = prev.rank;
  const completedSet = new Set<string>(prev.completedQuestIds);
  let fulfilledQuestCount = prev.fulfilledQuestCount;

  // 1. Sync residents to existing residential lots (HOUSE & APARTMENT)
  const residentialLots = placements.filter(
    (p) => p.id === 'HOUSE' || p.id === 'APARTMENT'
  );
  const residentialKeySet = new Set(
    residentialLots.map((p) => `${p.centerGx}_${p.centerGz}`)
  );

  // Keep existing residents whose homes still exist
  const residents: MayorResidentSnapshot[] = prev.residents
    .filter((r) => residentialKeySet.has(`${r.homeGx}_${r.homeGz}`))
    .map((r) => ({ ...r }));

  const occupiedResidentHomes = new Set(
    residents.map((r) => `${r.homeGx}_${r.homeGz}`)
  );

  let newResidentMovedIn: MayorResidentSnapshot | null = null;
  for (const lot of residentialLots) {
    if (residents.length >= MAX_ACTIVE_RESIDENTS) break;
    const key = `${lot.centerGx}_${lot.centerGz}`;
    if (occupiedResidentHomes.has(key)) continue;

    // Pick next unused persona
    const usedNames = new Set(residents.map((r) => r.nameEn));
    const persona =
      RESIDENT_PERSONA_POOL.find((p) => !usedNames.has(p.nameEn)) ??
      RESIDENT_PERSONA_POOL[residents.length % RESIDENT_PERSONA_POOL.length];

    const newRes: MayorResidentSnapshot = {
      id: `res_${lot.centerGx}_${lot.centerGz}`,
      nameEn: persona.nameEn,
      nameJa: persona.nameJa,
      homeGx: lot.centerGx,
      homeGz: lot.centerGz,
      shirtColor: persona.shirtColor,
      shortsColor: persona.shortsColor,
      hairColor: persona.hairColor,
      capColor: persona.capColor,
      headgear: persona.headgear,
      hearts: 1,
      fulfilledCount: 0,
    };
    residents.push(newRes);
    occupiedResidentHomes.add(key);
    if (prev.residents.length > 0 && !newResidentMovedIn) {
      newResidentMovedIn = newRes;
    }
  }

  // 2. Evaluate active quests for completion
  const newlyFulfilled: Array<{
    resident: MayorResidentSnapshot;
    quest: MayorQuestTemplate;
  }> = [];

  for (const res of residents) {
    if (!res.activeQuestId) continue;
    const quest = QUEST_BY_ID.get(res.activeQuestId);
    if (!quest) {
      res.activeQuestId = undefined;
      continue;
    }
    if (isQuestSatisfiedForResident(quest, res, placements)) {
      res.activeQuestId = undefined;
      res.hearts = Math.min(3, res.hearts + 1);
      res.fulfilledCount += 1;
      fulfilledQuestCount += 1;
      if (quest.id !== 'q_noise_relief') {
        completedSet.add(quest.id);
      }
      newlyFulfilled.push({ resident: res, quest });
    }
  }

  // 3. Recompute Population, Rank, and Happiness
  const population = computeTownPopulation(placements, fulfilledQuestCount);
  const rank = computeTownRank(population, fulfilledQuestCount);
  const rankedUpTo: MayorTownRank | null =
    inputBlueprint.mode === 'CAMPAIGN' && rank > prevRank ? rank : null;

  // 4. Assign fresh quests (noise relief first, then rank-appropriate unbuilt vocabulary facilities)
  const effectiveMaxRank: MayorTownRank =
    inputBlueprint.mode === 'SANDBOX' ? 4 : rank;
  const activeQuestIds = new Set(
    residents.map((r) => r.activeQuestId).filter((id): id is string => Boolean(id))
  );

  // Noise relief priority for any resident living next to Stadium/Amusement Park without greenery
  for (const res of residents) {
    if (hasUnresolvedNoiseComplaint(res, placements)) {
      res.activeQuestId = 'q_noise_relief';
    }
  }

  // Standard facility quests up to MAX_CONCURRENT_QUESTS
  let currentActiveCount = residents.filter((r) => Boolean(r.activeQuestId)).length;
  const builtModels = new Set<ActiveModel>(placements.map((p) => p.id));

  const eligibleQuests = MAYOR_QUEST_CATALOG.filter((q) => {
    if (q.id === 'q_noise_relief') return false;
    if (q.minRank > effectiveMaxRank) return false;
    if (q.grade === 6 && inputBlueprint.curriculumGrade !== 6 && inputBlueprint.mode !== 'SANDBOX') {
      return false;
    }
    if (completedSet.has(q.id)) return false;
    if (activeQuestIds.has(q.id)) return false;
    // Skip ANYWHERE quests if the player already built that landmark!
    if (q.constraint === 'ANYWHERE' && builtModels.has(q.targetModel)) {
      return false;
    }
    return true;
  });

  // Sort eligible quests so current-rank requests appear first
  eligibleQuests.sort((a, b) => a.minRank - b.minRank);

  let questCursor = 0;
  for (const res of residents) {
    if (currentActiveCount >= MAX_CONCURRENT_QUESTS) break;
    if (res.activeQuestId) continue;

    while (questCursor < eligibleQuests.length) {
      const candidate = eligibleQuests[questCursor++];
      // Don't assign a NEAR_HOME quest if it's already satisfied right next to this resident
      if (isQuestSatisfiedForResident(candidate, res, placements)) continue;
      res.activeQuestId = candidate.id;
      activeQuestIds.add(candidate.id);
      currentActiveCount += 1;
      break;
    }
  }

  const happiness = computeTownHappiness(placements, residents);

  // Ensure homePlacementIndex stays valid
  let homeIdx = inputBlueprint.homePlacementIndex;
  if (
    homeIdx === undefined ||
    homeIdx < 0 ||
    homeIdx >= placements.length
  ) {
    const firstHouse = placements.findIndex((p) => p.id === 'HOUSE');
    homeIdx = firstHouse >= 0 ? firstHouse : placements.length > 0 ? 0 : undefined;
  }

  const updatedBlueprint: TownBlueprint = {
    ...inputBlueprint,
    updatedAt: Date.now(),
    homePlacementIndex: homeIdx,
    mayorProgress: {
      rank,
      population,
      happiness,
      fulfilledQuestCount,
      completedQuestIds: Array.from(completedSet),
      residents,
    },
  };

  return {
    blueprint: updatedBlueprint,
    newlyFulfilled,
    rankedUpTo,
    newResidentMovedIn,
  };
}

/**
 * Computes the world-space sidewalk stand position for a resident in front of their home.
 */
export function getResidentSidewalkPosition(
  resident: MayorResidentSnapshot,
  placements: BuildingPlacementSpec[]
): { x: number; z: number; facingYaw: number } {
  const home = placements.find(
    (p) =>
      Math.abs(p.centerGx - resident.homeGx) < 0.01 &&
      Math.abs(p.centerGz - resident.homeGz) < 0.01
  );
  const wx = (resident.homeGx - 11.5) * 6.0;
  const wz = (resident.homeGz - 11.5) * 6.0;
  const rotY = home
    ? home.rotationY
    : getRoadFrontageRotations(resident.homeGx, resident.homeGz, 1, 1)[0] ?? 0;
  const halfDepth = home ? (home.dCells * 6.0) / 2 : 3.0;
  const standDist = halfDepth + 0.85;
  // Slightly offset laterally from the doorway so resident stands naturally on the sidewalk apron
  const lateralOffset = 1.1;
  const tangentX = Math.cos(rotY);
  const tangentZ = -Math.sin(rotY);

  return {
    x: wx + Math.sin(rotY) * standDist + tangentX * lateralOffset,
    z: wz + Math.cos(rotY) * standDist + tangentZ * lateralOffset,
    facingYaw: rotY,
  };
}
