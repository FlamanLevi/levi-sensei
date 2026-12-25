/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pure Floorplan, Multi-Aisle Central Gondola Layout & Sliding Collision Math
 * for the Authentic Japanese Rakkyoku / Bandai Gashapon Station Shop.
 * - Universal metric scale: 1 unit = 1m (eye-level camera aligned to middle row, y = 1.16m)
 * - 3-high modular columns stacked flush from floor stabilizer feet (y = 0.06m):
 *     Tier 0 (Bottom): y = 0.060m  (random decorative window dressing)
 *     Tier 1 (Middle): y = 0.746m  (ALL interactive shop machines! y = 0.746..1.431m)
 *     Tier 2 (Top):    y = 1.432m  (random decorative window dressing)
 * - Central double-sided gondola splits the room into proper West & East shopping aisles.
 * - Retro Showa Mystery Dome stands on a vintage wood showcase pedestal at y = 0.72m.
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
export const STORE_RETRO_PEDESTAL_Y = 0.72;
/** @deprecated Legacy alias kept for any older imports; stacked machines use `placement.y`. */
export const STORE_COUNTER_HEIGHT = 0.48;

export const STORE_ROOM_HALF_W = 2.20;
export const STORE_ROOM_HALF_D = 2.65;
export const PLAYER_RADIUS = 0.26;
export const PLAYER_EYE_HEIGHT = 1.16;
export const PLAYER_SPAWN = { x: 0, z: 2.15, yaw: Math.PI } as const;

export const STORE_INNER_MIN_X = -1.82;
export const STORE_INNER_MAX_X = 1.82;
export const STORE_INNER_MIN_Z = -2.26;
export const STORE_INNER_MAX_Z = 2.26;

export interface DecorativeWindowTheme {
  en: string;
  ja: string;
  accentHex: number;
  yenLabel: string;
}

export const DECORATIVE_WINDOW_THEMES: readonly DecorativeWindowTheme[] = [
  { en: 'SHIBA INU', ja: '柴犬', accentHex: 0xd97706, yenLabel: '¥300' },
  { en: 'MINI SUSHI', ja: 'ミニ寿司', accentHex: 0xe11d48, yenLabel: '¥300' },
  { en: 'DINO EGG', ja: '恐竜タマゴ', accentHex: 0x16a34a, yenLabel: '¥400' },
  { en: 'CAT CAFE', ja: 'ねこカフェ', accentHex: 0xec4899, yenLabel: '¥300' },
  { en: 'RAMEN', ja: 'ラーメン', accentHex: 0xdc2626, yenLabel: '¥400' },
  { en: 'MATCHA', ja: '抹茶スイーツ', accentHex: 0x65a30d, yenLabel: '¥300' },
  { en: 'SPACE BOT', ja: '宇宙ロボ', accentHex: 0x4f46e5, yenLabel: '¥400' },
  { en: 'DEEP SEA', ja: '深海魚', accentHex: 0x0284c7, yenLabel: '¥300' },
  { en: 'BENTO', ja: 'お弁当', accentHex: 0xea580c, yenLabel: '¥300' },
  { en: 'SHINKANSEN', ja: '新幹線', accentHex: 0x2563eb, yenLabel: '¥400' },
  { en: 'SAKURA', ja: 'さくら', accentHex: 0xf472b6, yenLabel: '¥300' },
  { en: 'ONIGIRI', ja: 'おにぎり', accentHex: 0x0d9488, yenLabel: '¥300' },
  { en: 'BEETLE', ja: 'カブトムシ', accentHex: 0x7c3aed, yenLabel: '¥400' },
  { en: 'RETRO TV', ja: '昭和レトロ', accentHex: 0xb45309, yenLabel: '¥400' },
  { en: 'PANDA', ja: 'パンダ', accentHex: 0x475569, yenLabel: '¥300' },
];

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
  tier: 0 | 1 | 2;
  themeIndex: number;
  accentHex: number;
  labelEn: string;
  labelJa: string;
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

export interface GachaStoreCentralSpine {
  x: number;
  z: number;
  sizeX: number;
  sizeZ: number;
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
  centralSpine: GachaStoreCentralSpine;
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

  let decorSeq = 0;

  const pushPlacement = (
    m: GachaMachineDef,
    x: number,
    y: number,
    z: number,
    rotY: number,
    interactDist = 0.72
  ) => {
    const forwardX = Math.sin(rotY);
    const forwardZ = Math.cos(rotY);
    placements.push({
      machineId: m.id,
      wingId: m.wingId,
      index: placements.length,
      tier: 1,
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

  const pushFiller = (x: number, tier: 0 | 1 | 2, z: number, rotY: number) => {
    const themeIndex = (decorSeq * 7 + tier * 3) % DECORATIVE_WINDOW_THEMES.length;
    decorSeq++;
    const theme = DECORATIVE_WINDOW_THEMES[themeIndex];
    decorativeSlots.push({
      x,
      y: tierY(tier),
      z,
      rotY,
      tier,
      themeIndex,
      accentHex: theme.accentHex,
      labelEn: theme.en,
      labelJa: theme.ja,
    });
  };

  // =========================================================================
  // WEST WALL — Wing `avatars` (6 columns, all active on Tier 1 + 12 decorative)
  // =========================================================================
  const westX = -1.88;
  const westRotY = Math.PI / 2;
  const wallCols = [1.05, 0.71, 0.37, 0.03, -0.31, -0.65];

  const avatarMachines = getWingMachines('avatars');
  const avatarMeta = getWingMeta('avatars');
  const avatarAccent = avatarMachines[0]?.accentHex ?? WING_DEFAULT_ACCENTS.avatars;

  wallCols.forEach((z, idx) => {
    columnFeet.push({ x: westX, z, rotY: westRotY });
    pushFiller(westX, 2, z, westRotY);
    const m = avatarMachines[idx];
    if (m) {
      pushPlacement(m, westX, tierY(1), z, westRotY, 0.72);
    } else {
      pushFiller(westX, 1, z, westRotY);
    }
    pushFiller(westX, 0, z, westRotY);
  });
  dividerPanels.push(
    { x: westX, z: 1.24, rotY: westRotY },
    { x: westX, z: -0.84, rotY: westRotY }
  );
  obstacles.push({
    minX: -2.05,
    maxX: -1.71,
    minZ: -0.84,
    maxZ: 1.24,
  });
  wingBays.push({
    wingId: 'avatars',
    nameEn: avatarMeta?.nameEn ?? 'Avatar Pop',
    nameJa: avatarMeta?.nameJa ?? 'アバター',
    accentHex: avatarAccent,
    signX: -1.74,
    signY: 2.38,
    signZ: 0.20,
    signRotY: westRotY,
    walkTargetX: -1.02,
    walkTargetZ: 0.20,
    walkTargetYaw: -Math.PI / 2,
  });

  // =========================================================================
  // CENTRAL DOUBLE-SIDED GONDOLA ISLAND (5 columns back-to-back)
  // =========================================================================
  const islandCols = [0.88, 0.54, 0.20, -0.14, -0.48];
  const centralSpine: GachaStoreCentralSpine = {
    x: 0,
    z: 0.20,
    sizeX: 0.048,
    sizeZ: 1.74,
  };
  obstacles.push({
    minX: -0.32,
    maxX: 0.32,
    minZ: -0.67,
    maxZ: 1.07,
  });

  // West Face — Wing `flags` (5 active on Tier 1 + 10 decorative)
  const flagX = -0.16;
  const flagRotY = -Math.PI / 2;
  const flagMachines = getWingMachines('flags');
  const flagMeta = getWingMeta('flags');
  const flagAccent = flagMachines[0]?.accentHex ?? WING_DEFAULT_ACCENTS.flags;

  islandCols.forEach((z, idx) => {
    columnFeet.push({ x: flagX, z, rotY: flagRotY });
    pushFiller(flagX, 2, z, flagRotY);
    const m = flagMachines[idx];
    if (m) {
      pushPlacement(m, flagX, tierY(1), z, flagRotY, 0.72);
    } else {
      pushFiller(flagX, 1, z, flagRotY);
    }
    pushFiller(flagX, 0, z, flagRotY);
  });
  dividerPanels.push(
    { x: flagX, z: 1.07, rotY: flagRotY },
    { x: flagX, z: -0.67, rotY: flagRotY }
  );
  wingBays.push({
    wingId: 'flags',
    nameEn: flagMeta?.nameEn ?? 'World Flags',
    nameJa: flagMeta?.nameJa ?? '世界の国旗',
    accentHex: flagAccent,
    signX: -0.22,
    signY: 2.38,
    signZ: 0.20,
    signRotY: flagRotY,
    walkTargetX: -1.02,
    walkTargetZ: 0.20,
    walkTargetYaw: Math.PI / 2,
  });

  // East Face — Wing `garage` (3 active on Tier 1 centered + 2 decorative endcaps -> 12 decorative)
  const garageX = 0.16;
  const garageRotY = Math.PI / 2;
  const garageMachines = getWingMachines('garage');
  const garageMeta = getWingMeta('garage');
  const garageAccent = garageMachines[0]?.accentHex ?? WING_DEFAULT_ACCENTS.garage;
  const garageActiveIndices = [1, 2, 3]; // z = 0.54, 0.20, -0.14

  islandCols.forEach((z, idx) => {
    columnFeet.push({ x: garageX, z, rotY: garageRotY });
    pushFiller(garageX, 2, z, garageRotY);
    const mIdx = garageActiveIndices.indexOf(idx);
    const m = mIdx >= 0 ? garageMachines[mIdx] : undefined;
    if (m) {
      pushPlacement(m, garageX, tierY(1), z, garageRotY, 0.72);
    } else {
      pushFiller(garageX, 1, z, garageRotY);
    }
    pushFiller(garageX, 0, z, garageRotY);
  });
  dividerPanels.push(
    { x: garageX, z: 1.07, rotY: garageRotY },
    { x: garageX, z: -0.67, rotY: garageRotY }
  );
  wingBays.push({
    wingId: 'garage',
    nameEn: garageMeta?.nameEn ?? 'Pit Garage',
    nameJa: garageMeta?.nameJa ?? 'ガレージ',
    accentHex: garageAccent,
    signX: 0.22,
    signY: 2.38,
    signZ: 0.20,
    signRotY: garageRotY,
    walkTargetX: 1.02,
    walkTargetZ: 0.20,
    walkTargetYaw: -Math.PI / 2,
  });

  // =========================================================================
  // EAST WALL — Wing `tomica` (6 columns symmetric: 4 active Tier 1 centered + 2 decorative endcaps)
  // =========================================================================
  const eastX = 1.88;
  const eastRotY = -Math.PI / 2;
  const tomicaMachines = getWingMachines('tomica');
  const tomicaMeta = getWingMeta('tomica');
  const tomicaAccent = tomicaMachines[0]?.accentHex ?? WING_DEFAULT_ACCENTS.tomica;
  const tomicaActiveIndices = [1, 2, 3, 4]; // z = 0.71, 0.37, 0.03, -0.31

  wallCols.forEach((z, idx) => {
    columnFeet.push({ x: eastX, z, rotY: eastRotY });
    pushFiller(eastX, 2, z, eastRotY);
    const mIdx = tomicaActiveIndices.indexOf(idx);
    const m = mIdx >= 0 ? tomicaMachines[mIdx] : undefined;
    if (m) {
      pushPlacement(m, eastX, tierY(1), z, eastRotY, 0.72);
    } else {
      pushFiller(eastX, 1, z, eastRotY);
    }
    pushFiller(eastX, 0, z, eastRotY);
  });
  dividerPanels.push(
    { x: eastX, z: 1.24, rotY: eastRotY },
    { x: eastX, z: -0.84, rotY: eastRotY }
  );
  obstacles.push({
    minX: 1.71,
    maxX: 2.05,
    minZ: -0.84,
    maxZ: 1.24,
  });
  wingBays.push({
    wingId: 'tomica',
    nameEn: tomicaMeta?.nameEn ?? 'Tomica Cars',
    nameJa: tomicaMeta?.nameJa ?? 'トミカ車',
    accentHex: tomicaAccent,
    signX: 1.74,
    signY: 2.38,
    signZ: 0.20,
    signRotY: eastRotY,
    walkTargetX: 1.02,
    walkTargetZ: 0.20,
    walkTargetYaw: Math.PI / 2,
  });

  // =========================================================================
  // NORTH END SHOWCASE — Wing `vip` (2 modern columns + 1 Retro Showcase Pedestal)
  // =========================================================================
  const vipMachines = getWingMachines('vip');
  const vipMeta = getWingMeta('vip');
  const vipAccent = vipMachines[0]?.accentHex ?? WING_DEFAULT_ACCENTS.vip;
  const northZ = -2.32;
  const northRotY = 0;
  const vipColsX = [-0.64, -0.30];

  const modernVip = vipMachines.filter((m) => m.cabinetStyle !== 'retro');
  const retroVip = vipMachines.filter((m) => m.cabinetStyle === 'retro');

  vipColsX.forEach((x, idx) => {
    columnFeet.push({ x, z: northZ, rotY: northRotY });
    pushFiller(x, 2, northZ, northRotY);
    const m = modernVip[idx];
    if (m) {
      pushPlacement(m, x, tierY(1), northZ, northRotY, 0.72);
    } else {
      pushFiller(x, 1, northZ, northRotY);
    }
    pushFiller(x, 0, northZ, northRotY);
  });
  dividerPanels.push(
    { x: -0.83, z: northZ, rotY: northRotY },
    { x: -0.11, z: northZ, rotY: northRotY }
  );
  obstacles.push({
    minX: -0.83,
    maxX: -0.11,
    minZ: -2.49,
    maxZ: -2.15,
  });

  const retroPedestal = {
    x: 0.44,
    z: -2.26,
    sizeX: 0.56,
    sizeZ: 0.56,
    height: STORE_RETRO_PEDESTAL_Y,
  };
  obstacles.push({
    minX: 0.16,
    maxX: 0.72,
    minZ: -2.54,
    maxZ: -1.98,
  });

  retroVip.forEach((m) => {
    pushPlacement(m, retroPedestal.x, STORE_RETRO_PEDESTAL_Y, retroPedestal.z, northRotY, 0.78);
  });

  wingBays.push({
    wingId: 'vip',
    nameEn: vipMeta?.nameEn ?? 'VIP & Retro',
    nameJa: vipMeta?.nameJa ?? 'VIP・レトロ',
    accentHex: vipAccent,
    signX: -0.06,
    signY: 2.38,
    signZ: -2.22,
    signRotY: northRotY,
    walkTargetX: -0.06,
    walkTargetZ: -1.45,
    walkTargetYaw: Math.PI,
  });

  return {
    placements,
    decorativeSlots,
    columnFeet,
    dividerPanels,
    centralSpine,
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
 * Resolves smooth sub-stepped sliding collision against all cabinet banks,
 * the central gondola island, and the Retro pedestal, clamped inside the perimeter walls.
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
 * Finds the single closest interactive middle-row machine within `maxDist` meters.
 * When `facingYaw` is provided (matching Three.js camera forward `sin(yaw), cos(yaw)`),
 * machines in front of the player are strongly preferred over machines behind their back
 * inside narrow double-sided aisles.
 */
export function findNearestInteractableMachine(
  px: number,
  pz: number,
  placements: readonly GachaStoreMachinePlacement[],
  maxDist = 0.95,
  facingYaw?: number
): { placement: GachaStoreMachinePlacement; dist: number } | null {
  let best: GachaStoreMachinePlacement | null = null;
  let bestDist = Infinity;
  let bestScore = Infinity;

  const hasFacing = facingYaw !== undefined;
  const vx = hasFacing ? Math.sin(facingYaw) : 0;
  const vz = hasFacing ? Math.cos(facingYaw) : 0;

  for (let i = 0; i < placements.length; i++) {
    const p = placements[i];
    const dInteract = Math.hypot(px - p.interactX, pz - p.interactZ);
    const dBody = Math.hypot(px - p.x, pz - p.z);
    const dist = Math.min(dInteract, dBody);
    if (dist > maxDist) continue;

    let score = dist;
    if (hasFacing) {
      const dx = p.x - px;
      const dz = p.z - pz;
      const len = Math.hypot(dx, dz) || 1;
      const dot = (dx / len) * vx + (dz / len) * vz;
      score = dist - dot * 0.42;
    }

    if (score < bestScore) {
      bestScore = score;
      bestDist = dist;
      best = p;
    }
  }

  if (!best) return null;
  return { placement: best, dist: bestDist };
}
