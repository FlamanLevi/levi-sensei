import {
  ActiveModel,
  TIER1_CATALOG,
  TIER2_CATALOG,
  TIER3_CATALOG,
} from './buildingCatalog';
import {
  BuildingPlacementSpec,
  GenerateTownOptions,
  PlacedBuilding,
  TownLayout,
  TOWN_CELL_SIZE,
  TOWN_GRID_SIZE,
  buildTownIntersectionNameMap,
  computePlacedBuildingFromSpec,
} from './townGenerator';
import type { HouseDNA } from './models/house';
import type { ApartmentDNA } from './models/apartment';
import type { EmptyLotVariant } from './models/emptyLot';

export type MayorPlayMode = 'CAMPAIGN' | 'SANDBOX';
export type MayorTownRank = 1 | 2 | 3 | 4;

export interface MayorResidentSnapshot {
  id: string;
  nameEn: string;
  nameJa: string;
  homeGx: number;
  homeGz: number;
  shirtColor: string;
  shortsColor: string;
  hairColor: string;
  capColor: string;
  headgear: 'CAP' | 'HEADBAND' | 'NONE';
  hearts: number;
  fulfilledCount: number;
  activeQuestId?: string;
}

export interface MayorProgressSnapshot {
  rank: MayorTownRank;
  population: number;
  happiness: number;
  fulfilledQuestCount: number;
  completedQuestIds: string[];
  residents: MayorResidentSnapshot[];
}

export interface TownBlueprint {
  version: 1;
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  mode: MayorPlayMode;
  curriculumGrade: 5 | 6;
  /** Ambient seed for grass style, streetscape RNG, and default DNA decks */
  ambientSeed: number;
  placements: BuildingPlacementSpec[];
  /** Index into `placements` designating the player's starting Home */
  homePlacementIndex?: number;
  /** Optional MetropolisMania progression snapshot */
  mayorProgress?: MayorProgressSnapshot;
}

export const TOWN_BLUEPRINT_STORAGE_KEY = 'levi_town_blueprints_v1';
export const ACTIVE_BLUEPRINT_ID_KEY = 'levi_active_town_blueprint_id_v1';
export const MAX_BLUEPRINT_SLOTS = 6;

/** Canonical ordered list of all 32 ActiveModel IDs for compact tuple encoding. */
export const MODEL_CODEC_ORDER: ActiveModel[] = [
  // Tier 0 / 1 (10)
  'HOUSE',
  'EMPTY_LOT',
  'APARTMENT',
  'BUS_STOP',
  'POST_OFFICE',
  'CONVENIENCE_STORE',
  'POLICE_BOX',
  'BOOKSTORE',
  'FLOWER_SHOP',
  'RESTAURANT',
  // Tier 2 (17)
  'SCHOOL',
  'JUNIOR_HIGH_SCHOOL',
  'DEPARTMENT_STORE',
  'SWIMMING_POOL',
  'FIRE_STATION',
  'POLICE_STATION',
  'HOSPITAL',
  'CITY_HALL',
  'STATION',
  'LIBRARY',
  'SUPERMARKET',
  'GYM',
  'MUSEUM',
  'TEMPLE',
  'SHRINE',
  'PARK',
  'GARDEN',
  // Tier 3 (5)
  'STADIUM',
  'ZOO',
  'AQUARIUM',
  'CASTLE',
  'AMUSEMENT_PARK',
];

const MODEL_TO_INDEX = new Map<ActiveModel, number>(
  MODEL_CODEC_ORDER.map((id, idx) => [id, idx])
);

const CARDINAL_ROTATIONS = [0, Math.PI / 2, Math.PI, -Math.PI / 2] as const;

export function getTierForModel(id: ActiveModel): 0 | 1 | 2 | 3 {
  if (id === 'HOUSE' || id === 'EMPTY_LOT' || id === 'APARTMENT' || id === 'POLICE_BOX') {
    return 0;
  }
  if (id in TIER3_CATALOG) return 3;
  if (id in TIER2_CATALOG) return 2;
  if (id in TIER1_CATALOG) return 1;
  return 0;
}

function snapRotationToIndex(rotY: number): number {
  let bestIdx = 0;
  let minDiff = Infinity;
  for (let i = 0; i < CARDINAL_ROTATIONS.length; i++) {
    let diff = rotY - CARDINAL_ROTATIONS[i];
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff <= -Math.PI) diff += Math.PI * 2;
    const abs = Math.abs(diff);
    if (abs < minDiff) {
      minDiff = abs;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/**
 * Converts a saved `TownBlueprint` into a pure-data `TownLayout` consumable by
 * `buildTownFromLayout`, `Town3DStage`, `Town2DMap`, `SoloGetDirections`, `SoloGiveDirections`,
 * and `SkyRally3DStage`.
 */
export function layoutFromBlueprint(
  blueprint: TownBlueprint,
  options?: GenerateTownOptions
): TownLayout {
  const gridSize = TOWN_GRID_SIZE;
  const cellSize = TOWN_CELL_SIZE;

  const placements: BuildingPlacementSpec[] = blueprint.placements.map((p) => ({
    ...p,
    tier: getTierForModel(p.id),
  }));

  const buildingsList: PlacedBuilding[] = placements.map((spec) =>
    computePlacedBuildingFromSpec(spec, gridSize, cellSize)
  );

  const isRoadCoord = (v: number) => {
    const a = Math.round(Math.abs(v));
    return a === 0 || a === 3 || a === 33 || a === 63;
  };

  let homeBuilding: PlacedBuilding | undefined;
  if (
    typeof blueprint.homePlacementIndex === 'number' &&
    blueprint.homePlacementIndex >= 0 &&
    blueprint.homePlacementIndex < buildingsList.length
  ) {
    homeBuilding = buildingsList[blueprint.homePlacementIndex];
  } else {
    homeBuilding =
      buildingsList.find((b) => b.id === 'HOUSE') ??
      buildingsList.find((b) => b.id === 'CITY_HALL') ??
      buildingsList[0];
  }

  let spawnPoint: [number, number, number] = [0, 0.15, 33];
  let spawnHeading = 0;

  if (homeBuilding) {
    const halfD = homeBuilding.depthMeters / 2 + 3.0;
    const rx = Math.round(homeBuilding.worldPos[0] + Math.sin(homeBuilding.rotationY) * halfD);
    const rz = Math.round(homeBuilding.worldPos[2] + Math.cos(homeBuilding.rotationY) * halfD);
    const clampedX = Math.max(-63, Math.min(63, rx));
    const clampedZ = Math.max(-63, Math.min(63, rz));

    if (
      (Math.abs(Math.sin(homeBuilding.rotationY)) > 0.5 && isRoadCoord(clampedX)) ||
      (Math.abs(Math.cos(homeBuilding.rotationY)) > 0.5 && isRoadCoord(clampedZ))
    ) {
      spawnPoint = [clampedX, 0.15, clampedZ];
    } else {
      // Snap cleanly to the nearest canonical avenue coordinate
      const coords = [-63, -33, 0, 33, 63];
      const snap = (val: number) =>
        coords.reduce((best, c) => (Math.abs(c - val) < Math.abs(best - val) ? c : best), 0);
      const nx = snap(homeBuilding.worldPos[0]);
      const nz = snap(homeBuilding.worldPos[2]);
      if (Math.abs(homeBuilding.worldPos[0] - nx) <= Math.abs(homeBuilding.worldPos[2] - nz)) {
        spawnPoint = [nx, 0.15, Math.max(-63, Math.min(63, Math.round(homeBuilding.worldPos[2])))];
      } else {
        spawnPoint = [Math.max(-63, Math.min(63, Math.round(homeBuilding.worldPos[0]))), 0.15, nz];
      }
    }

    if (Math.abs(Math.sin(homeBuilding.rotationY)) > 0.5) {
      spawnHeading = spawnPoint[2] > 0 ? Math.PI : 0;
    } else {
      spawnHeading = spawnPoint[0] > 0 ? -Math.PI / 2 : Math.PI / 2;
    }
  }

  const intersectionNameMap = buildTownIntersectionNameMap(
    {
      ...options,
      townNameEn: options?.townNameEn ?? blueprint.name,
      townNameJa: options?.townNameJa ?? blueprint.name,
    },
    buildingsList
  );

  return {
    seed: blueprint.ambientSeed,
    gridSize,
    cellSize,
    buildingsList,
    placements,
    intersectionNameMap,
    spawnPoint,
    spawnHeading,
    homeBuilding,
  };
}

// ============================================================================
// COMPACT SHAREABLE BLUEPRINT CODE CODEC (TOWN1-...)
// ============================================================================

type CompactPlacementTuple = [
  modelIdx: number,
  centerGx2: number,
  centerGz2: number,
  wCells: number,
  dCells: number,
  rotIdx: number,
  palette?: string,
  extra?: { h?: HouseDNA; a?: ApartmentDNA; p?: EmptyLotVariant }
];

interface CompactWirePayload {
  v: 1;
  n: string;
  m: 0 | 1; // 0 = CAMPAIGN, 1 = SANDBOX
  g: 5 | 6;
  s: number;
  h?: number;
  p: CompactPlacementTuple[];
}

function utf8ToBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToUtf8(b64url: string): string {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/') +
    '==='.slice((b64url.length + 3) % 4);
  if (typeof atob === 'function') {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }
  return Buffer.from(padded, 'base64').toString('utf8');
}

/**
 * Encodes a `TownBlueprint` into a compact, copyable `TOWN1-...` share code.
 */
export function encodeTownBlueprintCode(bp: TownBlueprint): string {
  const tuples: CompactPlacementTuple[] = [];
  for (const spec of bp.placements) {
    const idx = MODEL_TO_INDEX.get(spec.id);
    if (idx === undefined) continue;
    const extra: { h?: HouseDNA; a?: ApartmentDNA; p?: EmptyLotVariant } = {};
    if (spec.custom?.houseDna) extra.h = spec.custom.houseDna;
    if (spec.custom?.apartmentDna) extra.a = spec.custom.apartmentDna;
    if (spec.custom?.parkVariant) extra.p = spec.custom.parkVariant;
    const hasExtra = Boolean(extra.h || extra.a || extra.p);

    const tuple: CompactPlacementTuple = [
      idx,
      Math.round(spec.centerGx * 2),
      Math.round(spec.centerGz * 2),
      spec.wCells,
      spec.dCells,
      snapRotationToIndex(spec.rotationY),
    ];
    if (spec.palette || hasExtra) {
      tuple.push(spec.palette ?? '');
    }
    if (hasExtra) {
      tuple.push(extra);
    }
    tuples.push(tuple);
  }

  const payload: CompactWirePayload = {
    v: 1,
    n: bp.name.trim().slice(0, 24) || 'My Town',
    m: bp.mode === 'SANDBOX' ? 1 : 0,
    g: bp.curriculumGrade === 6 ? 6 : 5,
    s: Math.floor(bp.ambientSeed) % 1000000,
    ...(typeof bp.homePlacementIndex === 'number' ? { h: bp.homePlacementIndex } : {}),
    p: tuples,
  };

  return `TOWN1-${utf8ToBase64Url(JSON.stringify(payload))}`;
}

/**
 * Decodes and strictly validates a `TOWN1-...` share code back into a `TownBlueprint`.
 * Returns `null` if the string is malformed, truncated, or out of grid bounds.
 */
export function decodeTownBlueprintCode(rawCode: string): TownBlueprint | null {
  try {
    const trimmed = rawCode.trim();
    if (!trimmed.startsWith('TOWN1-') || trimmed.length < 10 || trimmed.length > 32000) {
      return null;
    }
    const jsonStr = base64UrlToUtf8(trimmed.slice(6));
    const data = JSON.parse(jsonStr) as Partial<CompactWirePayload>;
    if (!data || data.v !== 1 || !Array.isArray(data.p) || data.p.length > 300) {
      return null;
    }

    const placements: BuildingPlacementSpec[] = [];
    for (const tuple of data.p) {
      if (!Array.isArray(tuple) || tuple.length < 6) return null;
      const [modelIdx, gx2, gz2, wCells, dCells, rotIdx, paletteRaw, extraRaw] = tuple;
      if (
        typeof modelIdx !== 'number' ||
        modelIdx < 0 ||
        modelIdx >= MODEL_CODEC_ORDER.length ||
        typeof gx2 !== 'number' ||
        typeof gz2 !== 'number' ||
        typeof wCells !== 'number' ||
        typeof dCells !== 'number' ||
        typeof rotIdx !== 'number'
      ) {
        return null;
      }

      const centerGx = gx2 / 2;
      const centerGz = gz2 / 2;
      if (
        centerGx < 0 ||
        centerGx > TOWN_GRID_SIZE - 1 ||
        centerGz < 0 ||
        centerGz > TOWN_GRID_SIZE - 1 ||
        wCells < 1 ||
        wCells > 4 ||
        dCells < 1 ||
        dCells > 4
      ) {
        return null;
      }

      const id = MODEL_CODEC_ORDER[modelIdx];
      const rotY = CARDINAL_ROTATIONS[((rotIdx % 4) + 4) % 4];
      const palette = typeof paletteRaw === 'string' && paletteRaw.length > 0 ? paletteRaw : undefined;
      const custom: BuildingPlacementSpec['custom'] =
        extraRaw && typeof extraRaw === 'object'
          ? {
              ...(extraRaw.h ? { houseDna: extraRaw.h } : {}),
              ...(extraRaw.a ? { apartmentDna: extraRaw.a } : {}),
              ...(extraRaw.p ? { parkVariant: extraRaw.p } : {}),
            }
          : undefined;

      placements.push({
        id,
        tier: getTierForModel(id),
        centerGx,
        centerGz,
        wCells,
        dCells,
        rotationY: rotY,
        ...(palette ? { palette } : {}),
        ...(custom && Object.keys(custom).length > 0 ? { custom } : {}),
      });
    }

    const now = Date.now();
    const homeIdx =
      typeof data.h === 'number' && data.h >= 0 && data.h < placements.length
        ? data.h
        : undefined;

    return {
      version: 1,
      id: `town_imp_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: typeof data.n === 'string' && data.n.trim() ? data.n.trim().slice(0, 24) : 'Imported Town',
      createdAt: now,
      updatedAt: now,
      mode: data.m === 1 ? 'SANDBOX' : 'CAMPAIGN',
      curriculumGrade: data.g === 6 ? 6 : 5,
      ambientSeed: typeof data.s === 'number' && Number.isFinite(data.s) ? Math.abs(Math.floor(data.s)) : 10421,
      placements,
      homePlacementIndex: homeIdx,
    };
  } catch {
    return null;
  }
}

// ============================================================================
// LOCAL STORAGE MULTI-SLOT PERSISTENCE (6 SLOTS + ACTIVE LAUNCH BRIDGE)
// ============================================================================

function hasStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function listTownBlueprints(): TownBlueprint[] {
  if (!hasStorage()) return [];
  try {
    const raw = window.localStorage.getItem(TOWN_BLUEPRINT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is TownBlueprint => Boolean(item && item.version === 1 && typeof item.id === 'string' && Array.isArray(item.placements)))
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  } catch {
    return [];
  }
}

export function loadTownBlueprint(id: string): TownBlueprint | null {
  return listTownBlueprints().find((bp) => bp.id === id) ?? null;
}

export function saveTownBlueprint(blueprint: TownBlueprint): TownBlueprint[] {
  const existing = listTownBlueprints();
  const stamped: TownBlueprint = {
    ...blueprint,
    version: 1,
    name: blueprint.name.trim().slice(0, 24) || 'My Town',
    updatedAt: Date.now(),
  };
  const idx = existing.findIndex((item) => item.id === stamped.id);
  let next: TownBlueprint[];
  if (idx >= 0) {
    next = [...existing];
    next[idx] = stamped;
  } else {
    next = [stamped, ...existing].slice(0, MAX_BLUEPRINT_SLOTS);
  }

  if (hasStorage()) {
    try {
      window.localStorage.setItem(TOWN_BLUEPRINT_STORAGE_KEY, JSON.stringify(next));
      window.localStorage.setItem(ACTIVE_BLUEPRINT_ID_KEY, stamped.id);
    } catch {
      // Ignore quota errors on restricted devices
    }
  }
  return next;
}

export function deleteTownBlueprint(id: string): TownBlueprint[] {
  const next = listTownBlueprints().filter((bp) => bp.id !== id);
  if (hasStorage()) {
    try {
      window.localStorage.setItem(TOWN_BLUEPRINT_STORAGE_KEY, JSON.stringify(next));
      if (window.localStorage.getItem(ACTIVE_BLUEPRINT_ID_KEY) === id) {
        if (next[0]) {
          window.localStorage.setItem(ACTIVE_BLUEPRINT_ID_KEY, next[0].id);
        } else {
          window.localStorage.removeItem(ACTIVE_BLUEPRINT_ID_KEY);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }
  return next;
}

export function getActiveBlueprintId(): string | null {
  if (!hasStorage()) return null;
  try {
    return window.localStorage.getItem(ACTIVE_BLUEPRINT_ID_KEY);
  } catch {
    return null;
  }
}

export function setActiveBlueprintId(id: string | null): void {
  if (!hasStorage()) return;
  try {
    if (id) {
      window.localStorage.setItem(ACTIVE_BLUEPRINT_ID_KEY, id);
    } else {
      window.localStorage.removeItem(ACTIVE_BLUEPRINT_ID_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}
