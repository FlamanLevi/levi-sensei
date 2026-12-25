/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pure Floorplan, 3-High Flush-Stacked Column Layout & Sliding Collision Math
 * for the Authentic Japanese Rakkyoku / Bandai Gashapon Station Shop.
 * - Universal metric scale: 1 unit = 1m (eye-to-eye with ~1.12m student view)
 * - 3-high modular columns stacked flush from floor stabilizer feet (y = 0.06m):
 *     Tier 0 (Bottom): y = 0.060m
 *     Tier 1 (Middle): y = 0.746m
 *     Tier 2 (Top):    y = 1.432m  (top of tower: ~2.12m)
 * - Retro Showa Mystery Dome stands on a vintage wood showcase pedestal at y = 0.64m.
 * - Zero Three.js dependency so layout & collision tests run in milliseconds.
 */

import {
  GACHA_MACHINES,
  GACHA_WINGS,
  type GachaMachineDef,
  type GachaWingId,
} from '@/services/rewardCatalog';
import type { GachaMachineStyle } from './gachaMachineBuilder';

export const STORE_STACK_BASE_Y = 0.06;
export const STORE_STACK_STEP_Y = 0.686;
export const STORE_RETRO_PEDESTAL_Y = 0.64;
/** @deprecated Legacy alias kept for any older imports; stacked machines use `placement.y`. */
export const STORE_COUNTER_HEIGHT = 0.48;

export const STORE_ROOM_HALF_W = 1.95;
export const STORE_ROOM_HALF_D = 3.0;
export const PLAYER_RADIUS = 0.26;
export const PLAYER_EYE_HEIGHT = 1.12;
export const PLAYER_SPAWN = { x: 0, z: 2.52, yaw: Math.PI } as const;

export const STORE_INNER_MIN_X = -1.70;
export const STORE_INNER_MAX_X = 1.70;
export const STORE_INNER_MIN_Z = -2.70;
export const STORE_INNER_MAX_Z = 2.70;

export interface GachaStoreMachinePlacement {
  machineId: string;
  wingId: GachaWingId;
  index: number;
  tier: 0 | 1 | 2;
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

export interface GachaStoreDecorativeSlot {
  x: number;
  y: number;
  z: number;
  rotY: number;
  accentHex: number;
  labelEn: string;
  labelJa: string;
  costGold: number;
}

export interface GachaStoreColumnFoot {
  x: number;
  z: number;
  rotY: number;
}

export interface GachaStoreDividerPanel {
  x: number;
  z: number;
  rotY: number;
}

export interface GachaStoreWingBay {
  wingId: GachaWingId;
  nameEn: string;
  nameJa: string;
  accentHex: number;
  signX: number;
  signY: number;
  signZ: number;
  signRotY: number;
  walkTargetX: number;
  walkTargetZ: number;
  walkTargetYaw: number;
}

export interface GachaStoreObstacleAABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface GachaStoreLayout {
  placements: GachaStoreMachinePlacement[];
  decorativeSlots: GachaStoreDecorativeSlot[];
  columnFeet: GachaStoreColumnFoot[];
  dividerPanels: GachaStoreDividerPanel[];
  retroPedestal: { x: number; z: number; sizeX: number; sizeZ: number; height: number };
  wingBays: GachaStoreWingBay[];
  obstacles: GachaStoreObstacleAABB[];
}

const WING_DEFAULT_ACCENTS: Record<GachaWingId, number> = {
  flags: 0x0284c7,
  avatars: 0xec4899,
  tomica: 0xdc2626,
  garage: 0xf59e0b,
  vip: 0x7c3aed,
};

function tierY(tier: 0 | 1 | 2): number {
  return STORE_STACK_BASE_Y + tier * STORE_STACK_STEP_Y;
}

export function buildGachaStoreLayout(
  machines: GachaMachineDef[] = GACHA_MACHINES
): GachaStoreLayout {
  const placements: GachaStoreMachinePlacement[] = [];
  const decorativeSlots: GachaStoreDecorativeSlot[] = [];
  const columnFeet: GachaStoreColumnFoot[] = [];
  const dividerPanels: GachaStoreDividerPanel[] = [];
  const wingBays: GachaStoreWingBay[] = [];
  const obstacles: GachaStoreObstacleAABB[] = [];

  const getWingMeta = (wingId: GachaWingId) => GACHA_WINGS.find((w) => w.id === wingId);
  const getWingMachines = (wingId: GachaWingId) => machines.filter((m) => m.wingId === wingId);

  const pushPlacement = (
    m: GachaMachineDef,
    x: number,
    y: number,
    z: number,
    rotY: number,
    tier: 0 | 1 | 2,
    interactDist = 0.82
  ) => {
    const forwardX = Math.sin(rotY);
    const forwardZ = Math.cos(rotY);
    placements.push({
      machineId: m.id,
      wingId: m.wingId,
      index: placements.length,
      tier,
      x,
      y,
      z,
      rotY,
      forwardX,
      forwardZ,
      interactX: x + forwardX * interactDist,
      interactZ: z + forwardZ * interactDist,
      accentHex: m.accentHex,
      style: m.cabinetStyle,
      titleEn: m.shortEn,
      titleJa: m.shortJa,
      costGold: m.costGold,
      icon: m.icon,
    });
  };

  const pushFiller = (
    x: number,
    tier: 0 | 1 | 2,
    z: number,
    rotY: number,
    accentHex: number,
    labelEn: string,
    labelJa: string,
    costGold = 25
  ) => {
    decorativeSlots.push({ x, y: tierY(tier), z, rotY, accentHex, labelEn, labelJa, costGold });
  };

  const addBankObstacle = (
    axis: 'x' | 'z',
    fixedCoord: number,
    startCoord: number,
    endCoord: number,
    depth = 0.36
  ) => {
    const minC = Math.min(startCoord, endCoord) - 0.19;
    const maxC = Math.max(startCoord, endCoord) + 0.19;
    if (axis === 'z') {
      obstacles.push({
        minX: fixedCoord - depth * 0.5,
        maxX: fixedCoord + depth * 0.5,
        minZ: minC,
        maxZ: maxC,
      });
    } else {
      obstacles.push({
        minX: minC,
        maxX: maxC,
        minZ: fixedCoord - depth * 0.5,
        maxZ: fixedCoord + depth * 0.5,
      });
    }
  };

  // =========================================================================
  // WEST WALL (x = -1.64, facing +X, rotY = +PI/2)
  // =========================================================================
  const westX = -1.64;
  const westRotY = Math.PI / 2;

  // Wing 1: World Flags (5 machines -> 2 flush 3-high columns at z = 1.42, 1.08 + 1 filler)
  const flagMachines = getWingMachines('flags');
  const flagMeta = getWingMeta('flags');
  const flagAccent = flagMachines[0]?.accentHex ?? WING_DEFAULT_ACCENTS.flags;
  const flagCols = [1.42, 1.08];
  flagCols.forEach((z) => columnFeet.push({ x: westX, z, rotY: westRotY }));
  dividerPanels.push({ x: westX, z: 1.61, rotY: westRotY }, { x: westX, z: 0.89, rotY: westRotY });
  addBankObstacle('z', westX, 1.42, 1.08);
  const flagSlots: Array<{ z: number; tier: 0 | 1 | 2 }> = [
    { z: 1.42, tier: 2 },
    { z: 1.42, tier: 1 },
    { z: 1.42, tier: 0 },
    { z: 1.08, tier: 2 },
    { z: 1.08, tier: 1 },
  ];
  flagMachines.forEach((m, i) => {
    const s = flagSlots[i] ?? { z: 1.08, tier: 0 };
    pushPlacement(m, westX, tierY(s.tier), s.z, westRotY, s.tier);
  });
  pushFiller(westX, 0, 1.08, westRotY, flagAccent, 'WORLD FLAGS', '世界の国旗', 25);
  wingBays.push({
    wingId: 'flags',
    nameEn: flagMeta?.nameEn ?? 'World Flags',
    nameJa: flagMeta?.nameJa ?? '世界の国旗',
    accentHex: flagAccent,
    signX: westX + 0.14,
    signY: 2.38,
    signZ: 1.25,
    signRotY: westRotY,
    walkTargetX: -0.78,
    walkTargetZ: 1.25,
    walkTargetYaw: -Math.PI / 2,
  });

  // Wing 2: Avatar Pop (6 machines -> 2 full 3-high columns at z = -0.18, -0.52)
  // + 1 ambient decorative 3-high column at z = -0.86 (keeps total decorative slots compact)
  const avatarMachines = getWingMachines('avatars');
  const avatarMeta = getWingMeta('avatars');
  const avatarAccent = avatarMachines[0]?.accentHex ?? WING_DEFAULT_ACCENTS.avatars;
  const avatarCols = [-0.18, -0.52, -0.86];
  avatarCols.forEach((z) => columnFeet.push({ x: westX, z, rotY: westRotY }));
  dividerPanels.push({ x: westX, z: 0.01, rotY: westRotY }, { x: westX, z: -1.05, rotY: westRotY });
  addBankObstacle('z', westX, -0.18, -0.86);
  const avatarSlots: Array<{ z: number; tier: 0 | 1 | 2 }> = [
    { z: -0.18, tier: 2 },
    { z: -0.18, tier: 1 },
    { z: -0.18, tier: 0 },
    { z: -0.52, tier: 2 },
    { z: -0.52, tier: 1 },
    { z: -0.52, tier: 0 },
  ];
  avatarMachines.forEach((m, i) => {
    const s = avatarSlots[i] ?? { z: -0.86, tier: (2 - (i % 3)) as 0 | 1 | 2 };
    pushPlacement(m, westX, tierY(s.tier), s.z, westRotY, s.tier);
  });
  pushFiller(westX, 2, -0.86, westRotY, 0x9333ea, 'NEW ARRIVAL', '新入荷', 25);
  pushFiller(westX, 1, -0.86, westRotY, 0x06b6d4, 'POP SERIES', '人気台', 25);
  pushFiller(westX, 0, -0.86, westRotY, 0x16a34a, 'CAPSULE', 'ガチャ', 25);
  wingBays.push({
    wingId: 'avatars',
    nameEn: avatarMeta?.nameEn ?? 'Avatar Pop',
    nameJa: avatarMeta?.nameJa ?? 'アバター',
    accentHex: avatarAccent,
    signX: westX + 0.14,
    signY: 2.38,
    signZ: -0.52,
    signRotY: westRotY,
    walkTargetX: -0.78,
    walkTargetZ: -0.35,
    walkTargetYaw: -Math.PI / 2,
  });

  // =========================================================================
  // EAST WALL (x = +1.64, facing -X, rotY = -PI/2)
  // =========================================================================
  const eastX = 1.64;
  const eastRotY = -Math.PI / 2;

  // Wing 3: Tomica Cars (4 machines -> Tiers 2 & 1 across 2 flush columns z = 1.42, 1.08 + 2 fillers)
  const tomicaMachines = getWingMachines('tomica');
  const tomicaMeta = getWingMeta('tomica');
  const tomicaAccent = tomicaMachines[0]?.accentHex ?? WING_DEFAULT_ACCENTS.tomica;
  const tomicaCols = [1.42, 1.08];
  tomicaCols.forEach((z) => columnFeet.push({ x: eastX, z, rotY: eastRotY }));
  dividerPanels.push({ x: eastX, z: 1.61, rotY: eastRotY }, { x: eastX, z: 0.89, rotY: eastRotY });
  addBankObstacle('z', eastX, 1.42, 1.08);
  const tomicaSlots: Array<{ z: number; tier: 0 | 1 | 2 }> = [
    { z: 1.42, tier: 2 },
    { z: 1.42, tier: 1 },
    { z: 1.08, tier: 2 },
    { z: 1.08, tier: 1 },
  ];
  tomicaMachines.forEach((m, i) => {
    const s = tomicaSlots[i] ?? { z: 1.08, tier: 0 };
    pushPlacement(m, eastX, tierY(s.tier), s.z, eastRotY, s.tier);
  });
  pushFiller(eastX, 0, 1.42, eastRotY, 0xdc2626, 'TOMICA', 'トミカ', 120);
  pushFiller(eastX, 0, 1.08, eastRotY, 0x0284c7, 'TOMICA', 'トミカ', 120);
  wingBays.push({
    wingId: 'tomica',
    nameEn: tomicaMeta?.nameEn ?? 'Tomica Cars',
    nameJa: tomicaMeta?.nameJa ?? 'トミカ車',
    accentHex: tomicaAccent,
    signX: eastX - 0.14,
    signY: 2.38,
    signZ: 1.25,
    signRotY: eastRotY,
    walkTargetX: 0.78,
    walkTargetZ: 1.25,
    walkTargetYaw: Math.PI / 2,
  });

  // Wing 4: Pit Garage (3 machines -> 1 full active column z = -0.18 + 1 decorative symmetry column z = -0.52)
  const garageMachines = getWingMachines('garage');
  const garageMeta = getWingMeta('garage');
  const garageAccent = garageMachines[0]?.accentHex ?? WING_DEFAULT_ACCENTS.garage;
  const garageCols = [-0.18, -0.52];
  garageCols.forEach((z) => columnFeet.push({ x: eastX, z, rotY: eastRotY }));
  dividerPanels.push({ x: eastX, z: 0.01, rotY: eastRotY }, { x: eastX, z: -0.71, rotY: eastRotY });
  addBankObstacle('z', eastX, -0.18, -0.52);
  garageMachines.forEach((m, i) => {
    const tier = Math.max(0, 2 - i) as 0 | 1 | 2;
    pushPlacement(m, eastX, tierY(tier), -0.18, eastRotY, tier);
  });
  pushFiller(eastX, 2, -0.52, eastRotY, 0xf59e0b, 'PIT PARTS', 'パーツ', 60);
  pushFiller(eastX, 1, -0.52, eastRotY, 0x0d9488, 'CUSTOM', 'カスタム', 50);
  wingBays.push({
    wingId: 'garage',
    nameEn: garageMeta?.nameEn ?? 'Pit Garage',
    nameJa: garageMeta?.nameJa ?? 'ガレージ',
    accentHex: garageAccent,
    signX: eastX - 0.14,
    signY: 2.38,
    signZ: -0.35,
    signRotY: eastRotY,
    walkTargetX: 0.78,
    walkTargetZ: -0.18,
    walkTargetYaw: Math.PI / 2,
  });

  // =========================================================================
  // NORTH END SHOWCASE (z = -2.48, facing +Z, rotY = 0) — VIP & Retro Wing
  // =========================================================================
  const vipMachines = getWingMachines('vip');
  const vipMeta = getWingMeta('vip');
  const vipAccent = vipMachines[0]?.accentHex ?? WING_DEFAULT_ACCENTS.vip;
  const northZ = -2.48;
  const northRotY = 0;

  // Left of center: 1 flush 3-high column holding vip_auras (Tier 1) + vip_titles (Tier 2) + 1 VIP filler (Tier 0)
  const vipColX = -0.56;
  columnFeet.push({ x: vipColX, z: northZ, rotY: northRotY });
  dividerPanels.push({ x: -0.75, z: northZ, rotY: northRotY }, { x: -0.37, z: northZ, rotY: northRotY });
  addBankObstacle('x', northZ, vipColX, vipColX);

  // Right of center: Retro Showa Mystery Dome on vintage showcase pedestal
  const retroPedestal = {
    x: 0.42,
    z: -2.45,
    sizeX: 0.56,
    sizeZ: 0.56,
    height: STORE_RETRO_PEDESTAL_Y,
  };
  obstacles.push({
    minX: retroPedestal.x - retroPedestal.sizeX * 0.5,
    maxX: retroPedestal.x + retroPedestal.sizeX * 0.5,
    minZ: retroPedestal.z - retroPedestal.sizeZ * 0.5,
    maxZ: retroPedestal.z + retroPedestal.sizeZ * 0.5,
  });

  const modernVip = vipMachines.filter((m) => m.cabinetStyle !== 'retro');
  const retroVip = vipMachines.filter((m) => m.cabinetStyle === 'retro');
  modernVip.forEach((m, i) => {
    const tier = (i === 0 ? 2 : 1) as 0 | 1 | 2;
    pushPlacement(m, vipColX, tierY(tier), northZ, northRotY, tier);
  });
  pushFiller(vipColX, 0, northZ, northRotY, 0x7c3aed, 'VIP LOUNGE', 'VIP限定', 100);
  retroVip.forEach((m) => {
    pushPlacement(m, retroPedestal.x, STORE_RETRO_PEDESTAL_Y, retroPedestal.z, northRotY, 1, 0.85);
  });

  wingBays.push({
    wingId: 'vip',
    nameEn: vipMeta?.nameEn ?? 'VIP & Retro',
    nameJa: vipMeta?.nameJa ?? 'VIP・レトロ',
    accentHex: vipAccent,
    signX: -0.07,
    signY: 2.38,
    signZ: -2.34,
    signRotY: northRotY,
    walkTargetX: -0.07,
    walkTargetZ: -1.55,
    walkTargetYaw: Math.PI,
  });

  return {
    placements,
    decorativeSlots,
    columnFeet,
    dividerPanels,
    retroPedestal,
    wingBays,
    obstacles,
  };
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
 * Resolves smooth axis-separated sliding collision against all cabinet banks & Retro pedestal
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
  const dist = Math.hypot(dx, dz);
  const maxStep = Math.max(0.05, radius * 0.4);
  const steps = dist > maxStep ? Math.min(16, Math.ceil(dist / maxStep)) : 1;
  const sdx = dx / steps;
  const sdz = dz / steps;

  let nx = curX;
  let nz = curZ;

  for (let s = 0; s < steps; s++) {
    nx = Math.max(STORE_INNER_MIN_X, Math.min(STORE_INNER_MAX_X, nx + sdx));
    nz = Math.max(STORE_INNER_MIN_Z, Math.min(STORE_INNER_MAX_Z, nz + sdz));

    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < obstacles.length; i++) {
        [nx, nz] = resolveCircleAABB(nx, nz, radius, obstacles[i]);
      }
      nx = Math.max(STORE_INNER_MIN_X, Math.min(STORE_INNER_MAX_X, nx));
      nz = Math.max(STORE_INNER_MIN_Z, Math.min(STORE_INNER_MAX_Z, nz));
    }
  }

  return { x: nx, z: nz };
}

/**
 * Finds all active stacked machines sharing the closest column within `maxDist` meters,
 * sorted from Top tier (2) down to Bottom tier (0).
 */
export function findNearbyColumnMachines(
  px: number,
  pz: number,
  placements: readonly GachaStoreMachinePlacement[],
  maxDist = 1.25
): GachaStoreMachinePlacement[] {
  let bestCol: GachaStoreMachinePlacement | null = null;
  let bestDistSq = maxDist * maxDist;

  for (let i = 0; i < placements.length; i++) {
    const p = placements[i];
    const dInteractSq = (px - p.interactX) ** 2 + (pz - p.interactZ) ** 2;
    const dBodySq = (px - p.x) ** 2 + (pz - p.z) ** 2;
    const dSq = Math.min(dInteractSq, dBodySq);
    if (dSq <= bestDistSq) {
      bestDistSq = dSq;
      bestCol = p;
    }
  }

  if (!bestCol) return [];

  const col: GachaStoreMachinePlacement[] = [];
  for (let i = 0; i < placements.length; i++) {
    const p = placements[i];
    if (Math.abs(p.x - bestCol.x) < 0.05 && Math.abs(p.z - bestCol.z) < 0.05) {
      col.push(p);
    }
  }
  col.sort((a, b) => b.tier - a.tier);
  return col;
}

/**
 * Finds the representative machine (prefers eye-level Middle tier, else Top/first)
 * of the closest column within `maxDist` meters.
 */
export function findNearestInteractableMachine(
  px: number,
  pz: number,
  placements: readonly GachaStoreMachinePlacement[],
  maxDist = 1.25
): { placement: GachaStoreMachinePlacement; dist: number } | null {
  const col = findNearbyColumnMachines(px, pz, placements, maxDist);
  if (col.length === 0) return null;
  const preferred = col.find((p) => p.tier === 1) ?? col[0];
  const dInteract = Math.hypot(px - preferred.interactX, pz - preferred.interactZ);
  const dBody = Math.hypot(px - preferred.x, pz - preferred.z);
  return { placement: preferred, dist: Math.min(dInteract, dBody) };
}
