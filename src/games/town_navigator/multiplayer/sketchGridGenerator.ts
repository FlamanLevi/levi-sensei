import { TIER1_CATALOG, TIER2_CATALOG, TIER3_CATALOG, type ActiveModel } from '../buildingCatalog';
import type { Point2D } from '../navigationLogic';
import {
  encodeStrokePoints,
  type StrokeBounds,
} from './sketchUtils';
import type {
  HostSecretRoundPlan,
  SketchBlockSize,
  TownCurriculumGrade,
  TownDifficulty,
  TownSketchStroke,
} from './types';

export type SketchBuildingCategory = 'CIVIC' | 'SHOP' | 'CULTURE' | 'LANDMARK';

export interface SketchBuildingCatalogItem {
  id: ActiveModel;
  nameEn: string;
  nameJa: string;
  category: SketchBuildingCategory;
  grade?: TownCurriculumGrade;
}

export interface SketchBlockPreset {
  id: SketchBlockSize;
  labelEn: string;
  labelJa: string;
  subtitleEn: string;
  subtitleJa: string;
  blockCols: number;
  blockRows: number;
  slotsX: number;
  slotsZ: number;
  totalBuildings: number;
  cellW: number;
  cellH: number;
  cardGapX: number;
  cardGapZ: number;
  blockPad: number;
  streetW: number;
  marginX: number;
  marginY: number;
  cardLayout: 'VERTICAL' | 'HORIZONTAL';
  accessAxis: 'NS' | 'EW';
}

export const SKETCH_BLOCK_PRESETS: Record<SketchBlockSize, SketchBlockPreset> = {
  '2x2': {
    id: '2x2',
    labelEn: '2×2 Classic',
    labelJa: '2×2 標準',
    subtitleEn: '24 • 2–3 blks grid',
    subtitleJa: '24棟・2–3ブロック',
    blockCols: 3,
    blockRows: 2,
    slotsX: 2,
    slotsZ: 2,
    totalBuildings: 24,
    cellW: 35,
    cellH: 26,
    cardGapX: 2.2,
    cardGapZ: 2.2,
    blockPad: 2.2,
    streetW: 10.5,
    marginX: 7,
    marginY: 6.5,
    cardLayout: 'VERTICAL',
    accessAxis: 'NS',
  },
  '2x2_COMPACT': {
    id: '2x2_COMPACT',
    labelEn: '2×2 Compact',
    labelJa: '2×2 ゆったり',
    subtitleEn: '16 large buildings',
    subtitleJa: '16棟・大きめ',
    blockCols: 2,
    blockRows: 2,
    slotsX: 2,
    slotsZ: 2,
    totalBuildings: 16,
    cellW: 42,
    cellH: 25,
    cardGapX: 2.4,
    cardGapZ: 2.4,
    blockPad: 2.4,
    streetW: 11,
    marginX: 7,
    marginY: 6.5,
    cardLayout: 'VERTICAL',
    accessAxis: 'NS',
  },
  '3x2': {
    id: '3x2',
    labelEn: '3×2 Wide',
    labelJa: '3×2 横長',
    subtitleEn: '24 • 1-way middle',
    subtitleJa: '24棟・片側通行',
    blockCols: 2,
    blockRows: 2,
    slotsX: 3,
    slotsZ: 2,
    totalBuildings: 24,
    cellW: 35,
    cellH: 26,
    cardGapX: 2.2,
    cardGapZ: 2.2,
    blockPad: 2.2,
    streetW: 10.5,
    marginX: 7,
    marginY: 6.5,
    cardLayout: 'VERTICAL',
    accessAxis: 'NS',
  },
  '2x3': {
    id: '2x3',
    labelEn: '2×3 Tall',
    labelJa: '2×3 縦長',
    subtitleEn: '24 • E/W middle',
    subtitleJa: '24棟・東西1方向',
    blockCols: 2,
    blockRows: 2,
    slotsX: 2,
    slotsZ: 3,
    totalBuildings: 24,
    cellW: 52,
    cellH: 21,
    cardGapX: 2.4,
    cardGapZ: 2.0,
    blockPad: 2.2,
    streetW: 10.5,
    marginX: 7,
    marginY: 6.5,
    cardLayout: 'HORIZONTAL',
    accessAxis: 'EW',
  },
};

const CATEGORY_MAP: Partial<Record<ActiveModel, SketchBuildingCategory>> = {
  CITY_HALL: 'CIVIC',
  SCHOOL: 'CIVIC',
  JUNIOR_HIGH_SCHOOL: 'CIVIC',
  FIRE_STATION: 'CIVIC',
  POLICE_STATION: 'CIVIC',
  POLICE_BOX: 'CIVIC',
  HOSPITAL: 'CIVIC',
  POST_OFFICE: 'CIVIC',
  STATION: 'CIVIC',
  BUS_STOP: 'CIVIC',

  BOOKSTORE: 'SHOP',
  FLOWER_SHOP: 'SHOP',
  RESTAURANT: 'SHOP',
  CONVENIENCE_STORE: 'SHOP',
  SUPERMARKET: 'SHOP',
  DEPARTMENT_STORE: 'SHOP',

  LIBRARY: 'CULTURE',
  MUSEUM: 'CULTURE',
  GYM: 'CULTURE',
  SWIMMING_POOL: 'CULTURE',
  TEMPLE: 'CULTURE',
  SHRINE: 'CULTURE',
  PARK: 'CULTURE',
  GARDEN: 'CULTURE',

  STADIUM: 'LANDMARK',
  ZOO: 'LANDMARK',
  AQUARIUM: 'LANDMARK',
  CASTLE: 'LANDMARK',
  AMUSEMENT_PARK: 'LANDMARK',
};

const NAME_OVERRIDES: Partial<Record<ActiveModel, { nameEn: string; nameJa: string }>> = {
  POLICE_BOX: { nameEn: 'Police Box', nameJa: '交番' },
  DEPARTMENT_STORE: { nameEn: 'Department Store', nameJa: 'デパート' },
};

const EXCLUDED_FILLER_MODELS = new Set<ActiveModel>(['HOUSE', 'EMPTY_LOT', 'APARTMENT']);

export const SKETCH_NAMED_BUILDINGS: SketchBuildingCatalogItem[] = [
  ...Object.values(TIER1_CATALOG),
  ...Object.values(TIER2_CATALOG),
  ...Object.values(TIER3_CATALOG),
]
  .filter((b) => !EXCLUDED_FILLER_MODELS.has(b.id))
  .map((b) => ({
    id: b.id,
    nameEn: NAME_OVERRIDES[b.id]?.nameEn ?? b.nameEn,
    nameJa: NAME_OVERRIDES[b.id]?.nameJa ?? b.nameJa,
    category: CATEGORY_MAP[b.id] ?? 'CIVIC',
    grade: b.grade,
  }));

export type AccessSide = 'N' | 'S' | 'E' | 'W';

export interface SketchGridBuilding {
  id: ActiveModel;
  nameEn: string;
  nameJa: string;
  category: SketchBuildingCategory;
  blockX: number;
  blockZ: number;
  slotX: number;
  slotZ: number;
  isCorner: boolean;
  accessSide: AccessSide;
  x: number;
  z: number;
  w: number;
  h: number;
  cx: number;
  cz: number;
  worldPos: [number, number, number];
  entrancePos: [number, number, number];
  flagPos: [number, number];
  flagHeading: number;
  primaryRoad: { axis: 'H' | 'V'; index: number; pos: number };
  cornerIntersection?: { ix: number; iz: number };
}

export interface SketchGridBlock {
  bx: number;
  bz: number;
  x: number;
  z: number;
  w: number;
  h: number;
}

export interface SketchGridLayout {
  seed: number;
  blockSize: SketchBlockSize;
  curriculumGrade: TownCurriculumGrade;
  preset: SketchBlockPreset;
  width: number;
  height: number;
  bounds: StrokeBounds;
  roadXs: number[];
  roadZs: number[];
  streetW: number;
  blocks: SketchGridBlock[];
  buildings: SketchGridBuilding[];
}

function seededRandom(seed: number): () => number {
  let s = Math.abs(Math.floor(seed)) % 2147483647;
  if (s <= 0) s = 12345;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function shuffleWithRng<T>(arr: readonly T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function sideToHeading(side: AccessSide): number {
  switch (side) {
    case 'S':
      return 0;
    case 'N':
      return Math.PI;
    case 'E':
      return Math.PI / 2;
    case 'W':
      return -Math.PI / 2;
  }
}

export function generateSketchGridLayout(
  seed: number,
  blockSize: SketchBlockSize = '2x2',
  curriculumGrade: TownCurriculumGrade = 6
): SketchGridLayout {
  const preset = SKETCH_BLOCK_PRESETS[blockSize] ?? SKETCH_BLOCK_PRESETS['2x2'];
  const rng = seededRandom(seed + blockSize.length * 131);
  const pool =
    curriculumGrade === 5
      ? SKETCH_NAMED_BUILDINGS.filter((b) => b.grade !== 6)
      : SKETCH_NAMED_BUILDINGS;
  const shuffled = shuffleWithRng(pool, rng);

  const blockW =
    preset.slotsX * preset.cellW +
    (preset.slotsX - 1) * preset.cardGapX +
    2 * preset.blockPad;
  const blockH =
    preset.slotsZ * preset.cellH +
    (preset.slotsZ - 1) * preset.cardGapZ +
    2 * preset.blockPad;

  const width = round1(
    preset.marginX * 2 + (preset.blockCols + 1) * preset.streetW + preset.blockCols * blockW
  );
  const height = round1(
    preset.marginY * 2 + (preset.blockRows + 1) * preset.streetW + preset.blockRows * blockH
  );

  const roadXs: number[] = [];
  for (let i = 0; i <= preset.blockCols; i++) {
    roadXs.push(round1(preset.marginX + preset.streetW / 2 + i * (blockW + preset.streetW)));
  }

  const roadZs: number[] = [];
  for (let j = 0; j <= preset.blockRows; j++) {
    roadZs.push(round1(preset.marginY + preset.streetW / 2 + j * (blockH + preset.streetW)));
  }

  const blocks: SketchGridBlock[] = [];
  const buildings: SketchGridBuilding[] = [];
  let cursor = 0;

  for (let bz = 0; bz < preset.blockRows; bz++) {
    const blockTop = round1(roadZs[bz] + preset.streetW / 2);
    for (let bx = 0; bx < preset.blockCols; bx++) {
      const blockLeft = round1(roadXs[bx] + preset.streetW / 2);
      blocks.push({
        bx,
        bz,
        x: blockLeft,
        z: blockTop,
        w: round1(blockW),
        h: round1(blockH),
      });

      for (let sz = 0; sz < preset.slotsZ; sz++) {
        for (let sx = 0; sx < preset.slotsX; sx++) {
          const item = shuffled[cursor % shuffled.length];
          cursor++;

          const x = round1(blockLeft + preset.blockPad + sx * (preset.cellW + preset.cardGapX));
          const z = round1(blockTop + preset.blockPad + sz * (preset.cellH + preset.cardGapZ));
          const cx = round1(x + preset.cellW / 2);
          const cz = round1(z + preset.cellH / 2);

          const touchesTopRoad = sz === 0;
          const touchesBottomRoad = sz === preset.slotsZ - 1;
          const touchesLeftRoad = sx === 0;
          const touchesRightRoad = sx === preset.slotsX - 1;

          const isCorner =
            (touchesTopRoad || touchesBottomRoad) && (touchesLeftRoad || touchesRightRoad);

          let accessSide: AccessSide = 'S';
          let flagX = cx;
          let flagZ = cz;
          let entX = cx;
          let entZ = cz;
          let primaryRoad: SketchGridBuilding['primaryRoad'];

          if (preset.accessAxis === 'NS') {
            if (touchesTopRoad) {
              accessSide = 'N';
              flagX = cx;
              flagZ = roadZs[bz];
              entX = cx;
              entZ = round1(z - 0.6);
              primaryRoad = { axis: 'H', index: bz, pos: cx };
            } else {
              accessSide = 'S';
              flagX = cx;
              flagZ = roadZs[bz + 1];
              entX = cx;
              entZ = round1(z + preset.cellH + 0.6);
              primaryRoad = { axis: 'H', index: bz + 1, pos: cx };
            }
          } else {
            if (touchesLeftRoad) {
              accessSide = 'W';
              flagX = roadXs[bx];
              flagZ = cz;
              entX = round1(x - 0.6);
              entZ = cz;
              primaryRoad = { axis: 'V', index: bx, pos: cz };
            } else {
              accessSide = 'E';
              flagX = roadXs[bx + 1];
              flagZ = cz;
              entX = round1(x + preset.cellW + 0.6);
              entZ = cz;
              primaryRoad = { axis: 'V', index: bx + 1, pos: cz };
            }
          }

          let cornerIntersection: { ix: number; iz: number } | undefined;
          if (isCorner) {
            cornerIntersection = {
              ix: touchesLeftRoad ? bx : bx + 1,
              iz: touchesTopRoad ? bz : bz + 1,
            };
          }

          buildings.push({
            id: item.id,
            nameEn: item.nameEn,
            nameJa: item.nameJa,
            category: item.category,
            blockX: bx,
            blockZ: bz,
            slotX: sx,
            slotZ: sz,
            isCorner,
            accessSide,
            x,
            z,
            w: preset.cellW,
            h: preset.cellH,
            cx,
            cz,
            worldPos: [cx, 0, cz],
            entrancePos: [entX, 0, entZ],
            flagPos: [flagX, flagZ],
            flagHeading: sideToHeading(accessSide),
            primaryRoad,
            cornerIntersection,
          });
        }
      }
    }
  }

  return {
    seed,
    blockSize: preset.id,
    curriculumGrade,
    preset,
    width,
    height,
    bounds: { minX: 0, maxX: width, minZ: 0, maxZ: height },
    roadXs,
    roadZs,
    streetW: preset.streetW,
    blocks,
    buildings,
  };
}

interface GridNode {
  x: number;
  z: number;
  ix?: number;
  iz?: number;
}

const BLOCK_COUNT_EN: Record<number, string> = {
  1: 'one block',
  2: 'two blocks',
  3: 'three blocks',
  4: 'four blocks',
};

interface LegAnalysis {
  axis: 'X' | 'Z';
  dirSign: 1 | -1;
  segAngle: number;
  blocks: number;
  len: number;
  hasMidStop: boolean;
}

function countIntersectionsCrossedOnLeg(
  layout: SketchGridLayout,
  a: Point2D,
  b: Point2D
): {
  axis: 'X' | 'Z';
  crossings: number;
  endsOnIntersection: boolean;
  len: number;
  firstCrossingDist: number;
} {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz);

  if (Math.abs(dx) >= Math.abs(dz)) {
    let crossings = 0;
    let endsOnIntersection = false;
    let firstCrossingDist = Infinity;
    for (const rx of layout.roadXs) {
      if (Math.abs(rx - b.x) < 0.6) endsOnIntersection = true;
      // Count cross streets strictly ahead of `a` up to & including `b` in travel direction
      const isAheadAndWithin =
        dx >= 0
          ? rx > a.x + 0.6 && rx <= b.x + 0.6
          : rx < a.x - 0.6 && rx >= b.x - 0.6;
      if (isAheadAndWithin) {
        crossings++;
        firstCrossingDist = Math.min(firstCrossingDist, Math.abs(rx - a.x));
      }
    }
    return { axis: 'X', crossings, endsOnIntersection, len, firstCrossingDist };
  }

  let crossings = 0;
  let endsOnIntersection = false;
  let firstCrossingDist = Infinity;
  for (const rz of layout.roadZs) {
    if (Math.abs(rz - b.z) < 0.6) endsOnIntersection = true;
    // Count cross streets strictly ahead of `a` up to & including `b` in travel direction
    const isAheadAndWithin =
      dz >= 0
        ? rz > a.z + 0.6 && rz <= b.z + 0.6
        : rz < a.z - 0.6 && rz >= b.z - 0.6;
    if (isAheadAndWithin) {
      crossings++;
      firstCrossingDist = Math.min(firstCrossingDist, Math.abs(rz - a.z));
    }
  }
  return { axis: 'Z', crossings, endsOnIntersection, len, firstCrossingDist };
}

function buildGridMextScript(
  layout: SketchGridLayout,
  roadPts: Point2D[],
  initialHeading: number,
  target: SketchGridBuilding
): { stepsEn: string[]; stepsJa: string[]; legs: LegAnalysis[]; turnCount: number; totalBlocks: number; maxLegBlocks: number; valid: boolean } {
  const legs: LegAnalysis[] = [];
  const stepsEn: string[] = [];
  const stepsJa: string[] = [];

  if (roadPts.length < 2) {
    return { stepsEn: [], stepsJa: [], legs: [], turnCount: 0, totalBlocks: 0, maxLegBlocks: 0, valid: false };
  }

  let curHeading = initialHeading;
  let totalBlocks = 0;
  let maxLegBlocks = 0;
  const typicalBlockW =
    layout.roadXs.length > 1 ? layout.roadXs[1] - layout.roadXs[0] : 80;
  const typicalBlockH =
    layout.roadZs.length > 1 ? layout.roadZs[1] - layout.roadZs[0] : 60;

  for (let i = 0; i < roadPts.length - 1; i++) {
    const a = roadPts[i];
    const b = roadPts[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const segLen = Math.hypot(dx, dz);
    if (segLen < 1.0) continue;

    const segAngle = Math.atan2(dx, dz);
    const diff = normalizeAngle(segAngle - curHeading);
    const info = countIntersectionsCrossedOnLeg(layout, a, b);
    const blockSpan = info.axis === 'X' ? typicalBlockW : typicalBlockH;

    // Never permit turn-around starts or tiny near-corner stubs before a turn
    if (Math.abs(diff) > 2.35) {
      return { stepsEn: [], stepsJa: [], legs: [], turnCount: 0, totalBlocks: 0, maxLegBlocks: 0, valid: false };
    }
    if (
      i === 0 &&
      (info.len < blockSpan * 0.44 || info.firstCrossingDist < blockSpan * 0.44)
    ) {
      return { stepsEn: [], stepsJa: [], legs: [], turnCount: 0, totalBlocks: 0, maxLegBlocks: 0, valid: false };
    }
    if (info.crossings > 4) {
      return { stepsEn: [], stepsJa: [], legs: [], turnCount: 0, totalBlocks: 0, maxLegBlocks: 0, valid: false };
    }

    const isLastRoadLeg = i === roadPts.length - 2;
    const blocks = info.crossings;
    totalBlocks += blocks;
    if (blocks > maxLegBlocks) maxLegBlocks = blocks;

    if (i === 0) {
      // First leg MUST cross at least 1 intersection and stop at an intersection if it is the final leg
      if (blocks < 1 || (isLastRoadLeg && !info.endsOnIntersection)) {
        return { stepsEn: [], stepsJa: [], legs: [], turnCount: 0, totalBlocks: 0, maxLegBlocks: 0, valid: false };
      }
      const blocksEn = BLOCK_COUNT_EN[blocks] ?? `${blocks} blocks`;
      const blocksJa = `${blocks}ブロック`;

      if (diff > 0.55) {
        stepsEn.push(`Turn left and go straight for ${blocksEn}.`);
        stepsJa.push(`左を向いて、${blocksJa}まっすぐ進もう。`);
      } else if (diff < -0.55) {
        stepsEn.push(`Turn right and go straight for ${blocksEn}.`);
        stepsJa.push(`右を向いて、${blocksJa}まっすぐ進もう。`);
      } else {
        stepsEn.push(`Go straight for ${blocksEn}.`);
        stepsJa.push(`${blocksJa}まっすぐ進もう。`);
      }
    } else {
      if (Math.abs(diff) < 0.55) {
        return { stepsEn: [], stepsJa: [], legs: [], turnCount: 0, totalBlocks: 0, maxLegBlocks: 0, valid: false };
      }
      const turnEn = diff > 0 ? 'left' : 'right';
      const turnJa = diff > 0 ? '左' : '右';

      if (blocks === 0) {
        if (!isLastRoadLeg || target.isCorner) {
          return { stepsEn: [], stepsJa: [], legs: [], turnCount: 0, totalBlocks: 0, maxLegBlocks: 0, valid: false };
        }
        stepsEn.push(`Turn ${turnEn} at the corner.`);
        stepsJa.push(`角を${turnJa}に曲がろう。`);
      } else {
        // If going 1+ blocks along final leg, target should cleanly sit at the corner intersection
        if (isLastRoadLeg && !info.endsOnIntersection) {
          return { stepsEn: [], stepsJa: [], legs: [], turnCount: 0, totalBlocks: 0, maxLegBlocks: 0, valid: false };
        }
        const blocksEn = BLOCK_COUNT_EN[blocks] ?? `${blocks} blocks`;
        const blocksJa = `${blocks}ブロック`;
        stepsEn.push(`Turn ${turnEn} at the corner and go straight for ${blocksEn}.`);
        stepsJa.push(`角を${turnJa}に曲がって、${blocksJa}まっすぐ進もう。`);
      }
    }

    legs.push({
      axis: info.axis,
      dirSign: info.axis === 'X' ? (dx >= 0 ? 1 : -1) : dz >= 0 ? 1 : -1,
      segAngle,
      blocks,
      len: segLen,
      hasMidStop: !info.endsOnIntersection,
    });
    curHeading = segAngle;
  }

  if (stepsEn.length === 0) {
    return { stepsEn: [], stepsJa: [], legs: [], turnCount: 0, totalBlocks: 0, maxLegBlocks: 0, valid: false };
  }

  // Final left/right side check from the final road point looking at the building center
  const endRoadPt = roadPts[roadPts.length - 1];
  const toTargetAngle = Math.atan2(target.cx - endRoadPt.x, target.cz - endRoadPt.z);
  const entDiff = normalizeAngle(toTargetAngle - curHeading);
  if (Math.abs(Math.sin(entDiff)) < 0.35) {
    // Target straight ahead/behind rather than clearly on left or right
    return { stepsEn: [], stepsJa: [], legs: [], turnCount: 0, totalBlocks: 0, maxLegBlocks: 0, valid: false };
  }

  // For corner buildings stopped at an intersection, guarantee the building is on the NEAR corner
  // (before crossing past the intersection) so the stopping block matches the distance traveled!
  if (target.isCorner) {
    const fwdDot =
      Math.sin(curHeading) * (target.cx - endRoadPt.x) +
      Math.cos(curHeading) * (target.cz - endRoadPt.z);
    if (fwdDot > 0) {
      return { stepsEn: [], stepsJa: [], legs: [], turnCount: 0, totalBlocks: 0, maxLegBlocks: 0, valid: false };
    }
  }

  const sideEn = entDiff >= 0 ? 'left' : 'right';
  const sideJa = entDiff >= 0 ? '左' : '右';

  if (target.isCorner) {
    stepsEn.push(`You can see it on the corner, on your ${sideEn}.`);
    stepsJa.push(`角の${sideJa}側に見えてくるよ。`);
  } else {
    stepsEn.push(`You can see it on your ${sideEn}.`);
    stepsJa.push(`${sideJa}側に見えてくるよ。`);
  }

  return {
    stepsEn,
    stepsJa,
    legs,
    turnCount: Math.max(0, legs.length - 1),
    totalBlocks,
    maxLegBlocks,
    valid: true,
  };
}

function computeRawSketchGridRoadPath(
  layout: SketchGridLayout,
  startFlagPos: Point2D,
  target: SketchGridBuilding
): Point2D[] {
  const S: GridNode = { x: startFlagPos.x, z: startFlagPos.z };
  const stopOnRoad: GridNode =
    target.isCorner && target.cornerIntersection
      ? {
          x: layout.roadXs[target.cornerIntersection.ix],
          z: layout.roadZs[target.cornerIntersection.iz],
          ix: target.cornerIntersection.ix,
          iz: target.cornerIntersection.iz,
        }
      : { x: target.flagPos[0], z: target.flagPos[1] };

  const nodes: GridNode[] = [];
  for (let ix = 0; ix < layout.roadXs.length; ix++) {
    for (let iz = 0; iz < layout.roadZs.length; iz++) {
      nodes.push({ x: layout.roadXs[ix], z: layout.roadZs[iz], ix, iz });
    }
  }
  const numGrid = nodes.length;
  const sIdx = nodes.length;
  nodes.push(S);
  const tIdx = nodes.length;
  nodes.push(stopOnRoad);

  const adj: Array<Array<{ to: number; cost: number }>> = Array.from(
    { length: nodes.length },
    () => []
  );
  const addEdge = (u: number, v: number) => {
    const d = Math.hypot(nodes[u].x - nodes[v].x, nodes[u].z - nodes[v].z);
    if (d < 0.1) return;
    adj[u].push({ to: v, cost: d });
    adj[v].push({ to: u, cost: d });
  };

  for (let i = 0; i < numGrid; i++) {
    for (let j = i + 1; j < numGrid; j++) {
      const a = nodes[i];
      const b = nodes[j];
      if (
        (a.ix === b.ix && Math.abs((a.iz ?? 0) - (b.iz ?? 0)) === 1) ||
        (a.iz === b.iz && Math.abs((a.ix ?? 0) - (b.ix ?? 0)) === 1)
      ) {
        addEdge(i, j);
      }
    }
  }

  const maxStepX = (layout.roadXs[1] - layout.roadXs[0]) + 1;
  const maxStepZ = (layout.roadZs[1] - layout.roadZs[0]) + 1;

  for (const ptIdx of [sIdx, tIdx]) {
    const pt = nodes[ptIdx];
    for (let i = 0; i < numGrid; i++) {
      const g = nodes[i];
      if (Math.abs(pt.z - g.z) < 0.6 && Math.abs(pt.x - g.x) <= maxStepX) {
        addEdge(ptIdx, i);
      } else if (Math.abs(pt.x - g.x) < 0.6 && Math.abs(pt.z - g.z) <= maxStepZ) {
        addEdge(ptIdx, i);
      }
    }
  }

  if (
    (Math.abs(S.z - stopOnRoad.z) < 0.6 && Math.abs(S.x - stopOnRoad.x) <= maxStepX) ||
    (Math.abs(S.x - stopOnRoad.x) < 0.6 && Math.abs(S.z - stopOnRoad.z) <= maxStepZ)
  ) {
    addEdge(sIdx, tIdx);
  }

  const dists = new Array(nodes.length).fill(Infinity);
  const prev = new Array(nodes.length).fill(-1);
  const visited = new Array(nodes.length).fill(false);
  dists[sIdx] = 0;

  for (let step = 0; step < nodes.length; step++) {
    let u = -1;
    let best = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      if (!visited[i] && dists[i] < best) {
        best = dists[i];
        u = i;
      }
    }
    if (u === -1 || u === tIdx) break;
    visited[u] = true;
    for (const e of adj[u]) {
      if (dists[u] + e.cost < dists[e.to]) {
        dists[e.to] = dists[u] + e.cost;
        prev[e.to] = u;
      }
    }
  }

  const rawRoad: Point2D[] = [];
  let cur = tIdx;
  while (cur !== -1) {
    rawRoad.unshift({ x: nodes[cur].x, z: nodes[cur].z });
    cur = prev[cur];
  }

  const simplified: Point2D[] = [];
  for (const pt of rawRoad) {
    if (simplified.length > 0) {
      const last = simplified[simplified.length - 1];
      if (Math.hypot(pt.x - last.x, pt.z - last.z) < 0.6) continue;
    }
    if (simplified.length >= 2) {
      const p1 = simplified[simplified.length - 2];
      const p2 = simplified[simplified.length - 1];
      const cross = (p2.x - p1.x) * (pt.z - p2.z) - (p2.z - p1.z) * (pt.x - p2.x);
      const dot = (p2.x - p1.x) * (pt.x - p2.x) + (p2.z - p1.z) * (pt.z - p2.z);
      if (Math.abs(cross) < 1.0 && dot >= 0) {
        simplified[simplified.length - 1] = pt;
        continue;
      }
    }
    simplified.push(pt);
  }

  return simplified;
}

/**
 * Trims the final road segment so the path stops right alongside the target building
 * (before entering the cross-street) and turns cleanly 90° into the building edge.
 */
function finalizeSketchArrivalPath(
  roadPts: Point2D[],
  target: SketchGridBuilding
): Point2D[] {
  const pts = roadPts.map((p) => ({ x: p.x, z: p.z }));
  if (pts.length >= 2) {
    const prev = pts[pts.length - 2];
    const end = pts[pts.length - 1];
    const dx = end.x - prev.x;
    const dz = end.z - prev.z;
    if (Math.abs(dz) > Math.abs(dx)) {
      const minZ = Math.min(prev.z, end.z);
      const maxZ = Math.max(prev.z, end.z);
      if (target.cz > minZ + 0.5 && target.cz < maxZ - 0.5) {
        pts[pts.length - 1] = { x: end.x, z: round1(target.cz) };
      }
    } else {
      const minX = Math.min(prev.x, end.x);
      const maxX = Math.max(prev.x, end.x);
      if (target.cx > minX + 0.5 && target.cx < maxX - 0.5) {
        pts[pts.length - 1] = { x: round1(target.cx), z: end.z };
      }
    }
  }

  const lastRoadPt = pts[pts.length - 1] ?? { x: target.flagPos[0], z: target.flagPos[1] };
  const tipX = round1(
    Math.max(target.x - 0.8, Math.min(target.x + target.w + 0.8, lastRoadPt.x))
  );
  const tipZ = round1(
    Math.max(target.z - 0.8, Math.min(target.z + target.h + 0.8, lastRoadPt.z))
  );
  pts.push({ x: tipX, z: tipZ });
  return pts;
}

/**
 * Computes shortest Manhattan road path from `startFlagPos` to `target` along the rectangular grid,
 * stopping cleanly beside the target building before turning into it.
 */
export function computeSketchGridPath(
  layout: SketchGridLayout,
  startFlagPos: Point2D,
  target: SketchGridBuilding
): Point2D[] {
  const roadPts = computeRawSketchGridRoadPath(layout, startFlagPos, target);
  return finalizeSketchArrivalPath(roadPts, target);
}

function getGridDifficultyBounds(difficulty: TownDifficulty): {
  minTurns: number;
  maxTurns: number;
  minBlocks: number;
  maxBlocks: number;
} {
  switch (difficulty) {
    case 'EASY':
      return { minTurns: 0, maxTurns: 1, minBlocks: 1, maxBlocks: 3 };
    case 'HARD':
      return { minTurns: 1, maxTurns: 3, minBlocks: 3, maxBlocks: 6 };
    case 'MEDIUM':
    default:
      return { minTurns: 1, maxTurns: 2, minBlocks: 2, maxBlocks: 5 };
  }
}

/**
 * Generates an unambiguous, MEXT-voiced route plan on a rectangular `SketchGridLayout`.
 */
export function buildSketchGridRoundPlan(
  layout: SketchGridLayout,
  roundIndex: number,
  difficulty: TownDifficulty,
  usedTargetIds: Set<string>,
  seed: number,
  forcedStartBuildingId?: string
): HostSecretRoundPlan {
  const allBuildings = layout.buildings;
  if (allBuildings.length < 2) {
    throw new Error('Sketch grid requires at least 2 buildings.');
  }

  const rng = seededRandom(seed + (roundIndex + 1) * 9973);
  const bounds = getGridDifficultyBounds(difficulty);
  const preferredTargets = allBuildings.filter((b) => !usedTargetIds.has(b.id));
  const targetPool = preferredTargets.length > 0 ? preferredTargets : allBuildings;

  const starts = forcedStartBuildingId
    ? allBuildings.filter((b) => b.id === forcedStartBuildingId)
    : shuffleWithRng(allBuildings, rng);
  const targets = shuffleWithRng(targetPool, rng);

  interface GridCandidate {
    start: SketchGridBuilding;
    target: SketchGridBuilding;
    path: Point2D[];
    stepsEn: string[];
    stepsJa: string[];
    turnCount: number;
    totalBlocks: number;
    totalMeters: number;
    score: number;
  }

  const exactMatches: GridCandidate[] = [];
  const validFallbacks: GridCandidate[] = [];

  for (const start of starts) {
    const startPt: Point2D = { x: start.flagPos[0], z: start.flagPos[1] };
    for (const target of targets) {
      if (start.id === target.id) continue;
      const roadPts = computeRawSketchGridRoadPath(layout, startPt, target);
      if (roadPts.length < 2) continue;

      const analysis = buildGridMextScript(layout, roadPts, start.flagHeading, target);
      if (!analysis.valid) continue;

      const fullPath = finalizeSketchArrivalPath(roadPts, target);
      const trimmedRoadPts = fullPath.slice(0, -1);
      let totalMeters = 0;
      for (let i = 0; i < trimmedRoadPts.length - 1; i++) {
        totalMeters += Math.hypot(
          trimmedRoadPts[i + 1].x - trimmedRoadPts[i].x,
          trimmedRoadPts[i + 1].z - trimmedRoadPts[i].z
        );
      }

      // Rank multi-block turning routes high and balance corner vs mid-block targets
      const midTargetBonus = !target.isCorner ? 1 : 0;
      const multiBlockBonus = difficulty !== 'EASY' && analysis.maxLegBlocks >= 2 ? 2.5 : 0;
      const turnQuality = Math.abs(analysis.turnCount - (bounds.minTurns + bounds.maxTurns) * 0.5);
      const blockQuality = Math.abs(
        analysis.totalBlocks - (bounds.minBlocks + bounds.maxBlocks) * 0.5
      );
      const cand: GridCandidate = {
        start,
        target,
        path: fullPath,
        stepsEn: analysis.stepsEn,
        stepsJa: analysis.stepsJa,
        turnCount: analysis.turnCount,
        totalBlocks: analysis.totalBlocks,
        totalMeters,
        score: turnQuality * 3 + blockQuality * 2 - midTargetBonus * 0.5 - multiBlockBonus,
      };

      if (
        analysis.turnCount >= bounds.minTurns &&
        analysis.turnCount <= bounds.maxTurns &&
        analysis.totalBlocks >= bounds.minBlocks &&
        analysis.totalBlocks <= bounds.maxBlocks
      ) {
        exactMatches.push(cand);
      } else {
        validFallbacks.push(cand);
      }
    }
  }

  const pickCandidate = (pool: GridCandidate[]): GridCandidate | null => {
    if (pool.length === 0) return null;
    const sorted = [...pool].sort((a, b) => a.score - b.score);
    const slice = sorted.slice(0, Math.min(8, sorted.length));
    return slice[Math.floor(rng() * slice.length)];
  };

  const chosen = pickCandidate(exactMatches) ?? pickCandidate(validFallbacks);

  if (!chosen) {
    // Guaranteed deterministic safe fallback across every grid layout
    for (const start of allBuildings) {
      const startPt: Point2D = { x: start.flagPos[0], z: start.flagPos[1] };
      for (const target of allBuildings) {
        if (start.id === target.id) continue;
        const roadPts = computeRawSketchGridRoadPath(layout, startPt, target);
        if (roadPts.length < 2) continue;
        const analysis = buildGridMextScript(layout, roadPts, start.flagHeading, target);
        if (analysis.valid) {
          const fullPath = finalizeSketchArrivalPath(roadPts, target);
          const endPt = fullPath[fullPath.length - 1] ?? {
            x: target.entrancePos[0],
            z: target.entrancePos[2],
          };
          return {
            roundIndex,
            startBuildingId: start.id,
            startNameEn: start.nameEn,
            startNameJa: start.nameJa,
            targetBuildingId: target.id,
            targetNameEn: target.nameEn,
            targetNameJa: target.nameJa,
            targetWorldPos: target.worldPos,
            targetEntrancePos: [endPt.x, 0, endPt.z],
            spawnPos: start.flagPos,
            spawnHeading: start.flagHeading,
            optimalPath: fullPath,
            stepsEn: analysis.stepsEn,
            stepsJa: analysis.stepsJa,
            turnCount: analysis.turnCount,
            totalPathMeters: Math.round(
              Math.hypot(target.cx - start.flagPos[0], target.cz - start.flagPos[1])
            ),
          };
        }
      }
    }
    throw new Error('Could not find any valid direction route on sketch grid.');
  }

  const endPt = chosen.path[chosen.path.length - 1] ?? {
    x: chosen.target.entrancePos[0],
    z: chosen.target.entrancePos[2],
  };

  return {
    roundIndex,
    startBuildingId: chosen.start.id,
    startNameEn: chosen.start.nameEn,
    startNameJa: chosen.start.nameJa,
    targetBuildingId: chosen.target.id,
    targetNameEn: chosen.target.nameEn,
    targetNameJa: chosen.target.nameJa,
    targetWorldPos: chosen.target.worldPos,
    targetEntrancePos: [endPt.x, 0, endPt.z],
    spawnPos: chosen.start.flagPos,
    spawnHeading: chosen.start.flagHeading,
    optimalPath: chosen.path,
    stepsEn: chosen.stepsEn,
    stepsJa: chosen.stepsJa,
    turnCount: chosen.turnCount,
    totalPathMeters: Math.round(chosen.totalMeters),
  };
}

/**
 * Generates realistic hand-drawn strokes and building selection for classroom bots
 * inside rectangular `SketchGridLayout` bounds.
 */
export function buildSimulatedGridBotSketch(
  plan: HostSecretRoundPlan,
  layout: SketchGridLayout,
  color: string,
  shouldBeCorrect: boolean,
  rng: () => number
): { strokes: TownSketchStroke[]; selectedBuildingId: string } {
  const candidates = layout.buildings.filter((b) => b.id !== plan.startBuildingId);
  const target =
    layout.buildings.find((b) => b.id === plan.targetBuildingId) ?? candidates[0];

  let chosen = target;
  let routePoints: Point2D[] = plan.optimalPath.map((p) => ({ x: p.x, z: p.z }));

  if (!shouldBeCorrect && candidates.length > 1) {
    const wrongPool = candidates.filter((b) => b.id !== plan.targetBuildingId);
    chosen = wrongPool[Math.floor(rng() * wrongPool.length)] ?? target;
    routePoints = computeSketchGridPath(
      layout,
      { x: plan.spawnPos[0], z: plan.spawnPos[1] },
      chosen
    );
  }

  const tracePts: Point2D[] = [];
  for (let i = 0; i < routePoints.length - 1; i++) {
    const a = routePoints[i];
    const b = routePoints[i + 1];
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(3, Math.round(dist / 8));
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      tracePts.push({
        x: a.x + (b.x - a.x) * t + (rng() - 0.5) * 2.1,
        z: a.z + (b.z - a.z) * t + (rng() - 0.5) * 2.1,
      });
    }
  }
  const lastPt = routePoints[routePoints.length - 1];
  if (lastPt) tracePts.push(lastPt);

  const circlePts: Point2D[] = [];
  if (chosen) {
    const rx = chosen.w * 0.44;
    const rz = chosen.h * 0.44;
    const segs = 14;
    const startAngle = rng() * Math.PI * 2;
    for (let i = 0; i <= segs + 1; i++) {
      const ang = startAngle + (i / segs) * Math.PI * 2;
      circlePts.push({
        x: chosen.cx + Math.cos(ang) * rx + (rng() - 0.5) * 1.2,
        z: chosen.cz + Math.sin(ang) * rz + (rng() - 0.5) * 1.2,
      });
    }
  }

  const strokes: TownSketchStroke[] = [
    { color, width: 2.2, points: encodeStrokePoints(tracePts, 120, layout.bounds) },
  ];
  if (circlePts.length > 2) {
    strokes.push({
      color,
      width: 2.0,
      points: encodeStrokePoints(circlePts, 120, layout.bounds),
    });
  }

  return {
    strokes,
    selectedBuildingId: chosen?.id ?? plan.targetBuildingId,
  };
}
