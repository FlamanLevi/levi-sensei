/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pure Floorplan, Wing Bay Geometry & Walking Collision Math for the
 * Full-Screen Walkable 3D Gachapon Department Store (ガチャポンのデパート).
 * - Universal metric scale: 1 unit = 1m (eye-to-eye with ~1.26m student avatar)
 * - Counter top at y = 0.48m -> 0.76m machines span 0.48m..1.24m
 * - Zero Three.js dependency so layout & collision tests run in milliseconds.
 */

import {
  GACHA_MACHINES,
  GACHA_WINGS,
  type GachaMachineDef,
  type GachaWingId,
} from '@/services/rewardCatalog';
import type { GachaMachineStyle } from './gachaMachineBuilder';

export const STORE_COUNTER_HEIGHT = 0.48;
export const STORE_ROOM_HALF_W = 2.9;
export const STORE_ROOM_HALF_D = 4.2;
export const PLAYER_RADIUS = 0.28;
export const PLAYER_EYE_HEIGHT = 1.12;
export const PLAYER_SPAWN = { x: 0, z: 3.35, yaw: Math.PI } as const;

export const STORE_INNER_MIN_X = -2.55;
export const STORE_INNER_MAX_X = 2.55;
export const STORE_INNER_MIN_Z = -3.85;
export const STORE_INNER_MAX_Z = 3.85;

export interface GachaStoreMachinePlacement {
  machineId: string;
  wingId: GachaWingId;
  index: number;
  x: number;
  y: number;
  z: number;
  rotY: number;
  forwardX: number;
  forwardZ: number;
  interactX: number;
  interactZ: number;
  accentHex: number;
  style: GachaMachineStyle;
  titleEn: string;
  titleJa: string;
  costGold: number;
  icon: string;
}

export interface GachaStoreWingBay {
  wingId: GachaWingId;
  nameEn: string;
  nameJa: string;
  accentHex: number;
  counterCenterX: number;
  counterCenterZ: number;
  counterSizeX: number;
  counterSizeZ: number;
  signX: number;
  signY: number;
  signZ: number;
  signRotY: number;
  walkTargetX: number;
  walkTargetZ: number;
  walkTargetYaw: number;
  carpetCenterX: number;
  carpetCenterZ: number;
  carpetSizeX: number;
  carpetSizeZ: number;
}

export interface GachaStoreObstacleAABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface GachaStoreLayout {
  placements: GachaStoreMachinePlacement[];
  wingBays: GachaStoreWingBay[];
  obstacles: GachaStoreObstacleAABB[];
}

interface WingBaySpec {
  wingId: GachaWingId;
  axis: 'z' | 'x';
  fixedCoord: number;
  positions: number[];
  rotY: number;
  walkTargetX: number;
  walkTargetZ: number;
  walkTargetYaw: number;
  carpetCenterX: number;
  carpetCenterZ: number;
  carpetSizeX: number;
  carpetSizeZ: number;
  signOffset: number;
  signRotY: number;
}

const WING_BAY_SPECS: WingBaySpec[] = [
  // West-Front: World Flags (5 machines, facing +X)
  {
    wingId: 'flags',
    axis: 'z',
    fixedCoord: -2.42,
    positions: [2.52, 1.98, 1.44, 0.90, 0.36],
    rotY: Math.PI / 2,
    walkTargetX: -0.95,
    walkTargetZ: 1.44,
    walkTargetYaw: -Math.PI / 2,
    carpetCenterX: -1.32,
    carpetCenterZ: 1.44,
    carpetSizeX: 1.5,
    carpetSizeZ: 2.65,
    signOffset: 0.38,
    signRotY: Math.PI / 2,
  },
  // West-Back: Avatar Pop (6 machines, facing +X)
  {
    wingId: 'avatars',
    axis: 'z',
    fixedCoord: -2.42,
    positions: [-0.45, -0.99, -1.53, -2.07, -2.61, -3.15],
    rotY: Math.PI / 2,
    walkTargetX: -0.95,
    walkTargetZ: -1.80,
    walkTargetYaw: -Math.PI / 2,
    carpetCenterX: -1.32,
    carpetCenterZ: -1.80,
    carpetSizeX: 1.5,
    carpetSizeZ: 3.2,
    signOffset: 0.38,
    signRotY: Math.PI / 2,
  },
  // North-Center Showcase: VIP & Retro (3 machines, facing +Z)
  {
    wingId: 'vip',
    axis: 'x',
    fixedCoord: -3.65,
    positions: [-0.66, 0, 0.66],
    rotY: 0,
    walkTargetX: 0,
    walkTargetZ: -2.05,
    walkTargetYaw: Math.PI,
    carpetCenterX: 0,
    carpetCenterZ: 0.25,
    carpetSizeX: 1.35,
    carpetSizeZ: 6.9,
    signOffset: 0.38,
    signRotY: 0,
  },
  // East-Front: Choro-Q Motor Show (4 machines, facing -X)
  {
    wingId: 'choroq',
    axis: 'z',
    fixedCoord: 2.42,
    positions: [2.35, 1.77, 1.19, 0.61],
    rotY: -Math.PI / 2,
    walkTargetX: 0.95,
    walkTargetZ: 1.48,
    walkTargetYaw: Math.PI / 2,
    carpetCenterX: 1.32,
    carpetCenterZ: 1.48,
    carpetSizeX: 1.5,
    carpetSizeZ: 2.25,
    signOffset: -0.38,
    signRotY: -Math.PI / 2,
  },
  // East-Back: Suzuka Pit Garage (3 machines, facing -X)
  {
    wingId: 'garage',
    axis: 'z',
    fixedCoord: 2.42,
    positions: [-0.70, -1.35, -2.00],
    rotY: -Math.PI / 2,
    walkTargetX: 0.95,
    walkTargetZ: -1.35,
    walkTargetYaw: Math.PI / 2,
    carpetCenterX: 1.32,
    carpetCenterZ: -1.35,
    carpetSizeX: 1.5,
    carpetSizeZ: 1.85,
    signOffset: -0.38,
    signRotY: -Math.PI / 2,
  },
];

const WING_DEFAULT_ACCENTS: Record<GachaWingId, number> = {
  flags: 0x0284c7,
  avatars: 0xec4899,
  choroq: 0xdc2626,
  garage: 0xf59e0b,
  vip: 0x7c3aed,
};

export function buildGachaStoreLayout(
  machines: GachaMachineDef[] = GACHA_MACHINES
): GachaStoreLayout {
  const placements: GachaStoreMachinePlacement[] = [];
  const wingBays: GachaStoreWingBay[] = [];
  const obstacles: GachaStoreObstacleAABB[] = [];

  for (const spec of WING_BAY_SPECS) {
    const wingMeta = GACHA_WINGS.find((w) => w.id === spec.wingId);
    const wingMachines = machines.filter((m) => m.wingId === spec.wingId);
    const accentHex =
      wingMachines[0]?.accentHex ?? WING_DEFAULT_ACCENTS[spec.wingId] ?? 0x7c3aed;

    const minCoord = Math.min(...spec.positions);
    const maxCoord = Math.max(...spec.positions);
    const span = maxCoord - minCoord + 0.62; // cozy counter padding on both ends
    const midCoord = (minCoord + maxCoord) * 0.5;

    const counterCenterX = spec.axis === 'x' ? midCoord : spec.fixedCoord;
    const counterCenterZ = spec.axis === 'z' ? midCoord : spec.fixedCoord;
    const counterSizeX = spec.axis === 'x' ? span : 0.56;
    const counterSizeZ = spec.axis === 'z' ? span : 0.56;

    const signX = spec.axis === 'x' ? midCoord : spec.fixedCoord + spec.signOffset;
    const signZ = spec.axis === 'z' ? midCoord : spec.fixedCoord + spec.signOffset;

    wingBays.push({
      wingId: spec.wingId,
      nameEn: wingMeta?.nameEn ?? spec.wingId,
      nameJa: wingMeta?.nameJa ?? spec.wingId,
      accentHex,
      counterCenterX,
      counterCenterZ,
      counterSizeX,
      counterSizeZ,
      signX,
      signY: 1.88,
      signZ,
      signRotY: spec.signRotY,
      walkTargetX: spec.walkTargetX,
      walkTargetZ: spec.walkTargetZ,
      walkTargetYaw: spec.walkTargetYaw,
      carpetCenterX: spec.carpetCenterX,
      carpetCenterZ: spec.carpetCenterZ,
      carpetSizeX: spec.carpetSizeX,
      carpetSizeZ: spec.carpetSizeZ,
    });

    obstacles.push({
      minX: counterCenterX - counterSizeX * 0.5,
      maxX: counterCenterX + counterSizeX * 0.5,
      minZ: counterCenterZ - counterSizeZ * 0.5,
      maxZ: counterCenterZ + counterSizeZ * 0.5,
    });

    wingMachines.forEach((m, i) => {
      const slotCoord =
        i < spec.positions.length
          ? spec.positions[i]
          : minCoord - (i - spec.positions.length + 1) * 0.58;
      const x = spec.axis === 'x' ? slotCoord : spec.fixedCoord;
      const z = spec.axis === 'z' ? slotCoord : spec.fixedCoord;
      const forwardX = Math.sin(spec.rotY);
      const forwardZ = Math.cos(spec.rotY);
      const interactX = x + forwardX * 0.90;
      const interactZ = z + forwardZ * 0.90;

      placements.push({
        machineId: m.id,
        wingId: m.wingId,
        index: placements.length,
        x,
        y: STORE_COUNTER_HEIGHT,
        z,
        rotY: spec.rotY,
        forwardX,
        forwardZ,
        interactX,
        interactZ,
        accentHex: m.accentHex,
        style: m.cabinetStyle,
        titleEn: m.shortEn,
        titleJa: m.shortJa,
        costGold: m.costGold,
        icon: m.icon,
      });
    });
  }

  return { placements, wingBays, obstacles };
}

function resolveCircleAABB(
  px: number,
  pz: number,
  radius: number,
  box: GachaStoreObstacleAABB
): [number, number] {
  const closestX = Math.max(box.minX, Math.min(px, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(pz, box.maxZ));
  const dx = px - closestX;
  const dz = pz - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) {
    return [px, pz];
  }

  if (distSq > 1e-6) {
    const dist = Math.sqrt(distSq);
    const push = radius - dist;
    return [px + (dx / dist) * push, pz + (dz / dist) * push];
  }

  // Fallback if somehow exactly inside box center: push out nearest face
  const dLeft = Math.abs(px - box.minX);
  const dRight = Math.abs(box.maxX - px);
  const dTop = Math.abs(pz - box.minZ);
  const dBottom = Math.abs(box.maxZ - pz);
  const minD = Math.min(dLeft, dRight, dTop, dBottom);
  if (minD === dLeft) return [box.minX - radius, pz];
  if (minD === dRight) return [box.maxX + radius, pz];
  if (minD === dTop) return [px, box.minZ - radius];
  return [px, box.maxZ + radius];
}

/**
 * Resolves smooth axis-separated sliding collision against all 5 counter AABBs
 * and clamps player position inside the store perimeter walls.
 */
export function resolvePlayerWalkStep(
  curX: number,
  curZ: number,
  dx: number,
  dz: number,
  obstacles: readonly GachaStoreObstacleAABB[],
  radius = PLAYER_RADIUS
): { x: number; z: number } {
  let nx = Math.max(STORE_INNER_MIN_X, Math.min(STORE_INNER_MAX_X, curX + dx));
  let nz = Math.max(STORE_INNER_MIN_Z, Math.min(STORE_INNER_MAX_Z, curZ + dz));

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < obstacles.length; i++) {
      [nx, nz] = resolveCircleAABB(nx, nz, radius, obstacles[i]);
    }
    nx = Math.max(STORE_INNER_MIN_X, Math.min(STORE_INNER_MAX_X, nx));
    nz = Math.max(STORE_INNER_MIN_Z, Math.min(STORE_INNER_MAX_Z, nz));
  }

  return { x: nx, z: nz };
}

/**
 * Finds the closest machine whose interaction pad or body is within `maxDist` meters.
 */
export function findNearestInteractableMachine(
  px: number,
  pz: number,
  placements: readonly GachaStoreMachinePlacement[],
  maxDist = 1.35
): { placement: GachaStoreMachinePlacement; dist: number } | null {
  let best: GachaStoreMachinePlacement | null = null;
  let bestDistSq = maxDist * maxDist;

  for (let i = 0; i < placements.length; i++) {
    const p = placements[i];
    const dInteractSq = (px - p.interactX) ** 2 + (pz - p.interactZ) ** 2;
    const dBodySq = (px - p.x) ** 2 + (pz - p.z) ** 2;
    const dSq = Math.min(dInteractSq, dBodySq);
    if (dSq <= bestDistSq) {
      bestDistSq = dSq;
      best = p;
    }
  }

  return best ? { placement: best, dist: Math.sqrt(bestDistSq) } : null;
}
