import type { ActiveModel } from '../buildingCatalog';
import {
  BuildingPlacementSpec,
  TOWN_CELL_SIZE,
  TOWN_GRID_SIZE,
  TOWN_HALF_GRID,
  TOWN_ROAD_INDICES_X,
  TOWN_ROAD_INDICES_Z,
  pickSeededBuildingPalette,
} from '../townGenerator';
import { getTierForModel } from '../townBlueprint';
import { generateTownHouseDeck } from '../models/house';
import { generateTownEmptyLotDeck } from '../models/emptyLot';
import { generateTownApartmentDeck } from '../models/apartment';

export type PlacementRejectionReason =
  | 'OUT_OF_BOUNDS'
  | 'ROAD_OVERLAP'
  | 'CORNER_RAIL'
  | 'BUILDING_OVERLAP'
  | 'NO_ROAD_FRONTAGE'
  | 'STATION_NOT_TRACKSIDE'
  | 'DUPLICATE_LANDMARK';

export interface PlacementValidationResult {
  valid: boolean;
  reason?: PlacementRejectionReason;
  candidateRotations: number[];
  autoRotationY: number;
  occupiedCells: Array<[number, number]>;
}

export type SuperblockChunkKey =
  | `SB_${0 | 1 | 2 | 3}_${0 | 1 | 2 | 3}`
  | 'EDGE_N'
  | 'EDGE_S'
  | 'EDGE_W'
  | 'EDGE_E';

export const ALL_SUPERBLOCK_CHUNK_KEYS: SuperblockChunkKey[] = [
  'SB_0_0', 'SB_0_1', 'SB_0_2', 'SB_0_3',
  'SB_1_0', 'SB_1_1', 'SB_1_2', 'SB_1_3',
  'SB_2_0', 'SB_2_1', 'SB_2_2', 'SB_2_3',
  'SB_3_0', 'SB_3_1', 'SB_3_2', 'SB_3_3',
  'EDGE_N', 'EDGE_S', 'EDGE_W', 'EDGE_E',
];

const CARDINAL_ROTATIONS = [0, Math.PI / 2, Math.PI, -Math.PI / 2] as const;

export const REPEATABLE_MODELS = new Set<ActiveModel>([
  'HOUSE',
  'EMPTY_LOT',
  'APARTMENT',
  'POLICE_BOX',
]);

export const PERIMETER_STATION_BAYS: Array<{
  centerGx: number;
  centerGz: number;
  wCells: number;
  dCells: number;
  rotationY: number;
}> = [
  ...[3.5, 8.5, 14.5, 19.5].map((c) => ({ centerGx: c, centerGz: 0, wCells: 4, dCells: 1, rotationY: 0 })),
  ...[3.5, 8.5, 14.5, 19.5].map((c) => ({ centerGx: c, centerGz: 23, wCells: 4, dCells: 1, rotationY: Math.PI })),
  ...[3.5, 8.5, 14.5, 19.5].map((c) => ({ centerGx: 0, centerGz: c, wCells: 1, dCells: 4, rotationY: Math.PI / 2 })),
  ...[3.5, 8.5, 14.5, 19.5].map((c) => ({ centerGx: 23, centerGz: c, wCells: 1, dCells: 4, rotationY: -Math.PI / 2 })),
];

/**
 * Returns default canonical grid footprint `[wCells, dCells]` for any building model
 * given a cardinal rotation step (`0..3`).
 */
export function getModelFootprint(
  id: ActiveModel,
  rotIndex = 0
): { wCells: number; dCells: number } {
  if (id === 'STATION') {
    const isEW = ((rotIndex % 2) + 2) % 2 === 1;
    return isEW ? { wCells: 1, dCells: 4 } : { wCells: 4, dCells: 1 };
  }
  if (id === 'APARTMENT') {
    const isEW = ((rotIndex % 2) + 2) % 2 === 1;
    return isEW ? { wCells: 2, dCells: 1 } : { wCells: 1, dCells: 2 };
  }
  const tier = getTierForModel(id);
  if (tier === 3) return { wCells: 3, dCells: 3 };
  if (tier === 2) return { wCells: 2, dCells: 2 };
  return { wCells: 1, dCells: 1 };
}

export function getFootprintLabel(id: ActiveModel): string {
  if (id === 'STATION') return '4×1';
  if (id === 'APARTMENT') return '1×2';
  const tier = getTierForModel(id);
  if (tier === 3) return '3×3';
  if (tier === 2) return '2×2';
  return '1×1';
}

export function isExtremeRailCorner(gx: number, gz: number): boolean {
  return (
    (gx === 0 || gx === TOWN_GRID_SIZE - 1) &&
    (gz === 0 || gz === TOWN_GRID_SIZE - 1)
  );
}

export function isRoadCell(gx: number, gz: number): boolean {
  return TOWN_ROAD_INDICES_X.has(gx) || TOWN_ROAD_INDICES_Z.has(gz);
}

export function worldToGridCoord(wx: number, wz: number): { gx: number; gz: number } {
  return {
    gx: Math.round(wx / TOWN_CELL_SIZE + TOWN_HALF_GRID),
    gz: Math.round(wz / TOWN_CELL_SIZE + TOWN_HALF_GRID),
  };
}

export function gridToWorldCoord(centerGx: number, centerGz: number): [number, number] {
  return [
    (centerGx - TOWN_HALF_GRID) * TOWN_CELL_SIZE,
    (centerGz - TOWN_HALF_GRID) * TOWN_CELL_SIZE,
  ];
}

export function getCellsForSpec(spec: Pick<BuildingPlacementSpec, 'centerGx' | 'centerGz' | 'wCells' | 'dCells'>): Array<[number, number]> {
  const startX = Math.round(spec.centerGx - (spec.wCells - 1) / 2);
  const startZ = Math.round(spec.centerGz - (spec.dCells - 1) / 2);
  const cells: Array<[number, number]> = [];
  for (let x = startX; x < startX + spec.wCells; x++) {
    for (let z = startZ; z < startZ + spec.dCells; z++) {
      cells.push([x, z]);
    }
  }
  return cells;
}

export function getRoadFrontageRotations(
  centerGx: number,
  centerGz: number,
  wCells: number,
  dCells: number
): number[] {
  const startX = Math.round(centerGx - (wCells - 1) / 2);
  const startZ = Math.round(centerGz - (dCells - 1) / 2);
  const bordersSouth = startZ + dCells < TOWN_GRID_SIZE && TOWN_ROAD_INDICES_Z.has(startZ + dCells);
  const bordersNorth = startZ - 1 >= 0 && TOWN_ROAD_INDICES_Z.has(startZ - 1);
  const bordersEast = startX + wCells < TOWN_GRID_SIZE && TOWN_ROAD_INDICES_X.has(startX + wCells);
  const bordersWest = startX - 1 >= 0 && TOWN_ROAD_INDICES_X.has(startX - 1);

  const rotations: number[] = [];
  if (bordersSouth) rotations.push(0);
  if (bordersNorth) rotations.push(Math.PI);
  if (bordersEast) rotations.push(Math.PI / 2);
  if (bordersWest) rotations.push(-Math.PI / 2);
  return rotations;
}

/**
 * Maps any lot center coordinate to its owning Superblock chunk (16 inner superblocks + 4 perimeter edges).
 */
export function getSuperblockChunkKey(centerGx: number, centerGz: number): SuperblockChunkKey {
  if (centerGz < 1) return 'EDGE_N';
  if (centerGz > 22) return 'EDGE_S';
  if (centerGx < 1) return 'EDGE_W';
  if (centerGx > 22) return 'EDGE_E';

  const col: 0 | 1 | 2 | 3 =
    centerGx < 6 ? 0 : centerGx < 11 ? 1 : centerGx < 17 ? 2 : 3;
  const row: 0 | 1 | 2 | 3 =
    centerGz < 6 ? 0 : centerGz < 11 ? 1 : centerGz < 17 ? 2 : 3;
  return `SB_${col}_${row}`;
}

/**
 * Snaps a raw hovered grid cell `(hoverGx, hoverGz)` into a clean `BuildingPlacementSpec`
 * aligned to superblock boundaries or perimeter station bays for effortless iPad placement.
 */
export function snapHoverToPlacementSpec(
  id: ActiveModel,
  hoverGx: number,
  hoverGz: number,
  manualRotIndex: number,
  ambientSeed: number,
  paletteOverride?: string
): BuildingPlacementSpec {
  const tier = getTierForModel(id);

  if (id === 'STATION') {
    // Snap cleanly to the nearest of the 16 canonical trackside station bays
    let bestBay = PERIMETER_STATION_BAYS[0];
    let bestDist = Infinity;
    for (const bay of PERIMETER_STATION_BAYS) {
      const d = Math.hypot(hoverGx - bay.centerGx, hoverGz - bay.centerGz);
      if (d < bestDist) {
        bestDist = d;
        bestBay = bay;
      }
    }
    return {
      id,
      tier,
      centerGx: bestBay.centerGx,
      centerGz: bestBay.centerGz,
      wCells: bestBay.wCells,
      dCells: bestBay.dCells,
      rotationY: bestBay.rotationY,
      palette: paletteOverride ?? pickSeededBuildingPalette(id, ambientSeed),
    };
  }

  const normalizedRotIdx = ((manualRotIndex % 4) + 4) % 4;
  const { wCells, dCells } = getModelFootprint(id, normalizedRotIdx);

  // Clamp hovered footprint neatly inside its superblock when placing 2x2 or 3x3 landmarks
  const superblockStarts = [2, 7, 13, 18];
  const clampAxis = (val: number, span: number): number => {
    if (span === 1) {
      return Math.max(0, Math.min(TOWN_GRID_SIZE - 1, Math.round(val)));
    }
    // Find nearest superblock start for 2+ cell buildings
    let bestBlock = superblockStarts[0];
    let minD = Infinity;
    for (const start of superblockStarts) {
      const blockCenter = start + 1.5;
      const d = Math.abs(val - blockCenter);
      if (d < minD) {
        minD = d;
        bestBlock = start;
      }
    }
    const maxStart = bestBlock + 4 - span;
    const rawStart = Math.round(val - (span - 1) / 2);
    const clampedStart = Math.max(bestBlock, Math.min(maxStart, rawStart));
    return clampedStart + (span - 1) / 2;
  };

  const centerGx = clampAxis(hoverGx, wCells);
  const centerGz = clampAxis(hoverGz, dCells);

  const roadRots = getRoadFrontageRotations(centerGx, centerGz, wCells, dCells);
  const preferredRot = CARDINAL_ROTATIONS[normalizedRotIdx];
  const resolvedRot =
    id === 'APARTMENT'
      ? preferredRot
      : roadRots.length > 0 && !roadRots.some((r) => Math.abs(r - preferredRot) < 0.01)
      ? roadRots[0]
      : preferredRot;

  return {
    id,
    tier,
    centerGx,
    centerGz,
    wCells,
    dCells,
    rotationY: resolvedRot,
    palette: paletteOverride ?? pickSeededBuildingPalette(id, ambientSeed),
  };
}

/**
 * Validates whether `candidate` can be placed onto the canonical 24×24 town grid
 * without overlapping roads, corner rails, or existing buildings.
 */
export function validatePlacement(
  existingPlacements: BuildingPlacementSpec[],
  candidate: BuildingPlacementSpec,
  options?: {
    ignorePlacementIndex?: number;
    allowDuplicateLandmarks?: boolean;
  }
): PlacementValidationResult {
  const occupiedCells = getCellsForSpec(candidate);
  const roadRots = getRoadFrontageRotations(
    candidate.centerGx,
    candidate.centerGz,
    candidate.wCells,
    candidate.dCells
  );
  const autoRotationY = roadRots[0] ?? candidate.rotationY ?? 0;

  // 1. Duplicate landmark check (for non-repeatable vocabulary facilities)
  if (!options?.allowDuplicateLandmarks && !REPEATABLE_MODELS.has(candidate.id)) {
    const duplicateIdx = existingPlacements.findIndex(
      (p, idx) => idx !== options?.ignorePlacementIndex && p.id === candidate.id
    );
    if (duplicateIdx >= 0) {
      return { valid: false, reason: 'DUPLICATE_LANDMARK', candidateRotations: roadRots, autoRotationY, occupiedCells };
    }
  }

  // 2. Trackside validation for STATION
  if (candidate.id === 'STATION') {
    const matchesBay = PERIMETER_STATION_BAYS.some(
      (bay) =>
        Math.abs(bay.centerGx - candidate.centerGx) < 0.01 &&
        Math.abs(bay.centerGz - candidate.centerGz) < 0.01 &&
        bay.wCells === candidate.wCells &&
        bay.dCells === candidate.dCells
    );
    if (!matchesBay) {
      return { valid: false, reason: 'STATION_NOT_TRACKSIDE', candidateRotations: roadRots, autoRotationY, occupiedCells };
    }
  }

  // 3. Grid bounds, corner rail, and road overlap
  for (const [gx, gz] of occupiedCells) {
    if (gx < 0 || gx >= TOWN_GRID_SIZE || gz < 0 || gz >= TOWN_GRID_SIZE) {
      return { valid: false, reason: 'OUT_OF_BOUNDS', candidateRotations: roadRots, autoRotationY, occupiedCells };
    }
    if (isExtremeRailCorner(gx, gz)) {
      return { valid: false, reason: 'CORNER_RAIL', candidateRotations: roadRots, autoRotationY, occupiedCells };
    }
    if (isRoadCell(gx, gz)) {
      return { valid: false, reason: 'ROAD_OVERLAP', candidateRotations: roadRots, autoRotationY, occupiedCells };
    }
  }

  // 4. Existing building overlap
  const existingSet = new Set<string>();
  existingPlacements.forEach((p, idx) => {
    if (idx === options?.ignorePlacementIndex) return;
    for (const [x, z] of getCellsForSpec(p)) {
      existingSet.add(`${x}_${z}`);
    }
  });
  for (const [gx, gz] of occupiedCells) {
    if (existingSet.has(`${gx}_${gz}`)) {
      return { valid: false, reason: 'BUILDING_OVERLAP', candidateRotations: roadRots, autoRotationY, occupiedCells };
    }
  }

  // 5. Road frontage check (all vocabulary facilities & houses must touch a road so NPCs & directions work;
  //    EMPTY_LOT pocket parks may occupy interior cells as courtyards!)
  if (candidate.id !== 'EMPTY_LOT' && roadRots.length === 0) {
    return { valid: false, reason: 'NO_ROAD_FRONTAGE', candidateRotations: roadRots, autoRotationY, occupiedCells };
  }

  return {
    valid: true,
    candidateRotations: roadRots,
    autoRotationY,
    occupiedCells,
  };
}

/**
 * Finds the placement index occupying grid cell `(gx, gz)`, or `-1` if vacant.
 */
export function findPlacementAtCell(
  placements: BuildingPlacementSpec[],
  gx: number,
  gz: number
): number {
  for (let i = 0; i < placements.length; i++) {
    const cells = getCellsForSpec(placements[i]);
    if (cells.some(([cx, cz]) => cx === gx && cz === gz)) {
      return i;
    }
  }
  return -1;
}

function createSeededRng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Assigns fresh, non-repeating procedural DNA to newly placed Houses, Apartments, or Pocket Parks.
 */
export function enrichSpecWithResidentialDna(
  spec: BuildingPlacementSpec,
  seed: number,
  countIndex: number
): BuildingPlacementSpec {
  const rng = createSeededRng(seed + countIndex * 7919);
  if (spec.id === 'HOUSE' && !spec.custom?.houseDna) {
    const deck = generateTownHouseDeck(rng, 24);
    const dna = deck[countIndex % deck.length];
    const palette = spec.palette || dna.palette;
    return {
      ...spec,
      palette,
      custom: { ...spec.custom, houseDna: { ...dna, palette } },
    };
  }
  if (spec.id === 'APARTMENT' && !spec.custom?.apartmentDna) {
    const deck = generateTownApartmentDeck(rng);
    const dna = deck[countIndex % deck.length];
    const palette = spec.palette || dna.palette;
    return {
      ...spec,
      palette,
      custom: { ...spec.custom, apartmentDna: { ...dna, palette } },
    };
  }
  if (spec.id === 'EMPTY_LOT' && !spec.custom?.parkVariant) {
    const deck = generateTownEmptyLotDeck(rng, 16);
    const parkVariant = deck[countIndex % deck.length];
    return {
      ...spec,
      custom: { ...spec.custom, parkVariant },
    };
  }
  return spec;
}

/**
 * Sandbox / finishing helper: fills remaining empty buildable lots inside the 16 superblocks
 * with unique Houses and Pocket Parks while leaving all existing placements untouched.
 */
export function autoFillRemainingLots(
  existingPlacements: BuildingPlacementSpec[],
  seed: number
): BuildingPlacementSpec[] {
  const rng = createSeededRng(seed ^ 0x3a5b7c);
  const houseDeck = generateTownHouseDeck(rng, 48);
  const parkDeck = generateTownEmptyLotDeck(rng, 24);
  let houseIdx = 0;
  let parkIdx = 0;

  const occupied = new Set<string>();
  for (const p of existingPlacements) {
    for (const [x, z] of getCellsForSpec(p)) {
      occupied.add(`${x}_${z}`);
    }
  }

  const next = [...existingPlacements];

  for (let gx = 2; gx <= 21; gx++) {
    for (let gz = 2; gz <= 21; gz++) {
      if (isRoadCell(gx, gz) || occupied.has(`${gx}_${gz}`)) continue;
      const roadRots = getRoadFrontageRotations(gx, gz, 1, 1);
      if (roadRots.length > 0 && rng() > 0.25) {
        const rot = roadRots[Math.floor(rng() * roadRots.length)];
        const dna = houseDeck[houseIdx++ % houseDeck.length];
        next.push({
          id: 'HOUSE',
          tier: 0,
          centerGx: gx,
          centerGz: gz,
          wCells: 1,
          dCells: 1,
          rotationY: rot,
          palette: dna.palette,
          custom: { houseDna: dna },
        });
      } else {
        const rot = roadRots[0] ?? (gz < 11.5 ? 0 : Math.PI);
        const parkVariant = parkDeck[parkIdx++ % parkDeck.length];
        next.push({
          id: 'EMPTY_LOT',
          tier: 0,
          centerGx: gx,
          centerGz: gz,
          wCells: 1,
          dCells: 1,
          rotationY: rot,
          custom: { parkVariant },
        });
      }
      occupied.add(`${gx}_${gz}`);
    }
  }

  return next;
}
