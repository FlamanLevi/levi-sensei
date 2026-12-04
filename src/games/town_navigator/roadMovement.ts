import type { PlacedBuilding } from './townGenerator';
import {
  ROAD_COORDS,
  Point2D,
  getBuildingRoadAccessPoint,
  snapToRoadCoord,
} from './navigationLogic';

/**
 * Normalizes any angle in radians into (-PI, PI].
 */
export function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a <= -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Snaps an arbitrary yaw angle to the nearest cardinal road heading:
 * 0 (+Z South), +PI/2 (+X East), PI (-Z North), -PI/2 (-X West).
 */
export function snapHeadingToCardinal(heading: number): number {
  const norm = normalizeAngle(heading);
  const candidates = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  let best = 0;
  let minDiff = Infinity;
  for (const c of candidates) {
    const diff = Math.abs(normalizeAngle(norm - c));
    if (diff < minDiff) {
      minDiff = diff;
      best = c;
    }
  }
  return best;
}

export function headingToUnitVector(heading: number): { dx: number; dz: number } {
  const h = snapHeadingToCardinal(heading);
  return {
    dx: Math.round(Math.sin(h)),
    dz: Math.round(Math.cos(h)),
  };
}

export function turnHeadingLeft(heading: number): number {
  return snapHeadingToCardinal(heading + Math.PI / 2);
}

export function turnHeadingRight(heading: number): number {
  return snapHeadingToCardinal(heading - Math.PI / 2);
}

export function turnHeadingAround(heading: number): number {
  return snapHeadingToCardinal(heading + Math.PI);
}

/**
 * Clamps a world coordinate to stay within the town bounds and road/sidewalk corridors
 * so both 2D and 3D players stay on roads and cannot cut diagonally through solid buildings.
 */
export function clampToWalkableCorridor(x: number, z: number): [number, number] {
  const cx = Math.max(-69, Math.min(69, x));
  const cz = Math.max(-69, Math.min(69, z));

  let nearestRx = ROAD_COORDS[0];
  let minDx = Infinity;
  for (const r of ROAD_COORDS) {
    const d = Math.abs(cx - r);
    if (d < minDx) {
      minDx = d;
      nearestRx = r;
    }
  }

  let nearestRz = ROAD_COORDS[0];
  let minDz = Infinity;
  for (const r of ROAD_COORDS) {
    const d = Math.abs(cz - r);
    if (d < minDz) {
      minDz = d;
      nearestRz = r;
    }
  }

  const corridorHalfX = nearestRx === 0 ? 7.2 : 4.2;
  const corridorHalfZ = nearestRz === 0 ? 7.2 : 4.2;

  if (minDx <= corridorHalfX || minDz <= corridorHalfZ) {
    return [cx, cz];
  }

  if (minDx < minDz) {
    const clampedX = nearestRx + Math.sign(cx - nearestRx) * corridorHalfX;
    return [clampedX, cz];
  }
  const clampedZ = nearestRz + Math.sign(cz - nearestRz) * corridorHalfZ;
  return [cx, clampedZ];
}

export type MextCommandKind =
  | 'GO_STRAIGHT'
  | 'TURN_LEFT'
  | 'TURN_RIGHT'
  | 'TURN_AROUND'
  | 'ARRIVE';

export interface MextDirectionCommand {
  kind: MextCommandKind;
  /** Number of blocks to walk (1–4 for GO_STRAIGHT; optional 0–4 for TURN_*). */
  blocks?: 0 | 1 | 2 | 3 | 4;
  /** Side of the road for ARRIVE ("You can see it on your left/right.") */
  side?: 'left' | 'right';
}

const BLOCK_WORDS_EN: Record<number, string> = {
  1: 'one block',
  2: 'two blocks',
  3: 'three blocks',
  4: 'four blocks',
};

/**
 * Formats a structured MEXT direction command into natural English & Japanese
 * matching the exact phrasing of `directionVoicePlayer.ts` so Azure Neural clips play seamlessly!
 */
export function formatMextCommand(cmd: MextDirectionCommand): {
  textEn: string;
  textJa: string;
  voiceStepsEn: string[];
} {
  if (cmd.kind === 'ARRIVE') {
    const side = cmd.side === 'left' ? 'left' : 'right';
    const sideJa = side === 'left' ? '左' : '右';
    const textEn = `You can see it on your ${side}.`;
    return {
      textEn,
      textJa: `${sideJa}側に見えてくるよ。`,
      voiceStepsEn: [textEn],
    };
  }

  const blocks = cmd.blocks ?? (cmd.kind === 'GO_STRAIGHT' ? 1 : 0);
  const bEn = BLOCK_WORDS_EN[blocks] ?? `${blocks} blocks`;
  const bJa = `${blocks}ブロック`;

  if (cmd.kind === 'GO_STRAIGHT') {
    const clamped = Math.max(1, Math.min(4, blocks || 1));
    const textEn = `Go straight for ${BLOCK_WORDS_EN[clamped]}.`;
    return {
      textEn,
      textJa: `${clamped}ブロックまっすぐ進もう。`,
      voiceStepsEn: [textEn],
    };
  }

  if (cmd.kind === 'TURN_LEFT') {
    if (blocks > 0) {
      const textEn = `Turn left and go straight for ${bEn}.`;
      return {
        textEn,
        textJa: `左に曲がって、${bJa}まっすぐ進もう。`,
        voiceStepsEn: [textEn],
      };
    }
    return {
      textEn: 'Turn left at the corner.',
      textJa: '角を左に曲がろう。',
      voiceStepsEn: ['Turn left at the corner.'],
    };
  }

  if (cmd.kind === 'TURN_RIGHT') {
    if (blocks > 0) {
      const textEn = `Turn right and go straight for ${bEn}.`;
      return {
        textEn,
        textJa: `右に曲がって、${bJa}まっすぐ進もう。`,
        voiceStepsEn: [textEn],
      };
    }
    return {
      textEn: 'Turn right at the corner.',
      textJa: '角を右に曲がろう。',
      voiceStepsEn: ['Turn right at the corner.'],
    };
  }

  // TURN_AROUND
  if (blocks > 0) {
    const textEn = `Turn around and go straight for ${bEn}.`;
    return {
      textEn,
      textJa: `後ろを向いて、${bJa}まっすぐ進もう。`,
      voiceStepsEn: [textEn],
    };
  }
  return {
    textEn: 'Turn around.',
    textJa: '後ろを向こう。',
    voiceStepsEn: [],
  };
}

export interface TravelerPose {
  x: number;
  z: number;
  heading: number;
}

export interface CommandExecutionResult {
  /** Waypoints the traveler should smoothly walk through (starts at current pos). */
  waypoints: Point2D[];
  /** Final pose after executing the command. */
  endPose: TravelerPose;
  /** True if the traveler hit the outer perimeter road before completing all blocks. */
  hitEdge: boolean;
  /** For ARRIVE commands: whether the target building was successfully found! */
  arrivedSuccess?: boolean;
  /** For ARRIVE commands: the building the traveler spotted on the requested side (if any). */
  spottedBuilding?: PlacedBuilding | null;
  /** True if target was actually right next to the traveler on the OPPOSITE side. */
  targetOnOppositeSide?: boolean;
}

function nearestRoadIndex(coord: number): number {
  let bestIdx = 0;
  let minD = Infinity;
  for (let i = 0; i < ROAD_COORDS.length; i++) {
    const d = Math.abs(coord - ROAD_COORDS[i]);
    if (d < minD) {
      minD = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/**
 * Evaluates which named buildings sit on the requested side ('left' | 'right') of the
 * traveler's current road corridor / recent block, returning whether the target was found.
 */
export function evaluateSideArrival(
  pose: TravelerPose,
  side: 'left' | 'right',
  buildings: PlacedBuilding[],
  targetBuilding: PlacedBuilding
): {
  arrivedSuccess: boolean;
  spottedBuilding: PlacedBuilding | null;
  targetOnOppositeSide: boolean;
} {
  const { dx: fx, dz: fz } = headingToUnitVector(pose.heading);
  // Left unit vector in Three.js (+X East, +Z South): (fz, -fx)
  const lx = fz;
  const lz = -fx;
  const sideSign = side === 'left' ? 1 : -1;

  const named = buildings.filter((b) => b.tier > 0);

  const scoreBuildingOnSide = (b: PlacedBuilding, wantSign: number): number | null => {
    const access = getBuildingRoadAccessPoint(b);
    // Check if building entrance/access lies near the traveler's current road line or adjacent corner
    const relX = b.worldPos[0] - pose.x;
    const relZ = b.worldPos[2] - pose.z;

    const along = relX * fx + relZ * fz; // positive = ahead, negative = just passed
    const lateral = relX * lx + relZ * lz; // positive = left, negative = right

    // Must be on the requested side laterally (allow slight tolerance near center)
    if (lateral * wantSign < 1.5) return null;

    // Must be close to the road the traveler is on (within building half-size + corridor)
    const maxLateral = Math.max(b.widthMeters, b.depthMeters) * 0.5 + 14.0;
    if (Math.abs(lateral) > maxLateral) return null;

    // Must be right beside the traveler, just passed along this block, or right ahead at the corner
    if (along < -22.0 || along > 22.0) return null;

    // Also check proximity to the road access point
    const accessDist = Math.hypot(access.x - pose.x, access.z - pose.z);
    if (accessDist > 26.0) return null;

    return accessDist + Math.abs(along) * 0.35;
  };

  // First check if target building itself qualifies on the requested side!
  const targetScore = scoreBuildingOnSide(targetBuilding, sideSign);
  if (targetScore !== null) {
    return {
      arrivedSuccess: true,
      spottedBuilding: targetBuilding,
      targetOnOppositeSide: false,
    };
  }

  // Check if target is actually on the OPPOSITE side right here (great pedagogical hint!)
  const oppositeScore = scoreBuildingOnSide(targetBuilding, -sideSign);
  const targetOnOppositeSide = oppositeScore !== null;

  // Otherwise find the closest named building on the side the student pointed to
  let bestB: PlacedBuilding | null = null;
  let bestScore = Infinity;
  for (const b of named) {
    if (b.id === targetBuilding.id) continue;
    const s = scoreBuildingOnSide(b, sideSign);
    if (s !== null && s < bestScore) {
      bestScore = s;
      bestB = b;
    }
  }

  return {
    arrivedSuccess: false,
    spottedBuilding: bestB,
    targetOnOppositeSide,
  };
}

/**
 * Pure obedient CPU traveler command executor!
 * Literally executes whatever MEXT direction command the student gave on the 5×5 road grid.
 */
export function executeDirectionCommand(
  currentPose: TravelerPose,
  cmd: MextDirectionCommand,
  buildings: PlacedBuilding[],
  targetBuilding: PlacedBuilding
): CommandExecutionResult {
  const startHeading = snapHeadingToCardinal(currentPose.heading);

  if (cmd.kind === 'ARRIVE') {
    const side = cmd.side === 'left' ? 'left' : 'right';
    const evalResult = evaluateSideArrival(
      { ...currentPose, heading: startHeading },
      side,
      buildings,
      targetBuilding
    );
    if (evalResult.arrivedSuccess) {
      const entPt: Point2D = {
        x: targetBuilding.entrancePos[0],
        z: targetBuilding.entrancePos[2],
      };
      const accessPt = getBuildingRoadAccessPoint(targetBuilding);
      const finalHeading = Math.atan2(entPt.x - accessPt.x, entPt.z - accessPt.z);
      return {
        waypoints: [{ x: currentPose.x, z: currentPose.z }, accessPt, entPt],
        endPose: { x: entPt.x, z: entPt.z, heading: finalHeading },
        hitEdge: false,
        ...evalResult,
      };
    }
    return {
      waypoints: [{ x: currentPose.x, z: currentPose.z }],
      endPose: { x: currentPose.x, z: currentPose.z, heading: startHeading },
      hitEdge: false,
      ...evalResult,
    };
  }

  // Compute new heading
  let nextHeading = startHeading;
  if (cmd.kind === 'TURN_LEFT') nextHeading = turnHeadingLeft(startHeading);
  else if (cmd.kind === 'TURN_RIGHT') nextHeading = turnHeadingRight(startHeading);
  else if (cmd.kind === 'TURN_AROUND') nextHeading = turnHeadingAround(startHeading);

  const blocksToWalk = cmd.blocks ?? (cmd.kind === 'GO_STRAIGHT' ? 1 : 0);

  // Snap starting road coordinates cleanly to nearest intersection for crisp block stepping
  const ix = nearestRoadIndex(snapToRoadCoord(currentPose.x));
  const iz = nearestRoadIndex(snapToRoadCoord(currentPose.z));

  if (blocksToWalk <= 0) {
    return {
      waypoints: [{ x: ROAD_COORDS[ix], z: ROAD_COORDS[iz] }],
      endPose: { x: ROAD_COORDS[ix], z: ROAD_COORDS[iz], heading: nextHeading },
      hitEdge: false,
    };
  }

  const { dx, dz } = headingToUnitVector(nextHeading);
  const waypoints: Point2D[] = [{ x: currentPose.x, z: currentPose.z }];

  let curIx = ix;
  let curIz = iz;
  let hitEdge = false;

  for (let step = 0; step < blocksToWalk; step++) {
    const nextIx = curIx + dx;
    const nextIz = curIz + dz;
    if (
      nextIx < 0 ||
      nextIx >= ROAD_COORDS.length ||
      nextIz < 0 ||
      nextIz >= ROAD_COORDS.length
    ) {
      hitEdge = true;
      break;
    }
    curIx = nextIx;
    curIz = nextIz;
    waypoints.push({ x: ROAD_COORDS[curIx], z: ROAD_COORDS[curIz] });
  }

  const finalX = ROAD_COORDS[curIx];
  const finalZ = ROAD_COORDS[curIz];

  return {
    waypoints,
    endPose: { x: finalX, z: finalZ, heading: nextHeading },
    hitEdge,
  };
}

/**
 * Compacts a list of 1-tap commands into natural MEXT English steps:
 * e.g. [TURN_LEFT (0), GO_STRAIGHT (2)] -> [TURN_LEFT (2)] ("Turn left and go straight for two blocks."),
 * and [GO_STRAIGHT (1), GO_STRAIGHT (1)] -> [GO_STRAIGHT (2)] (up to 4 blocks).
 */
export function compactDirectionQueue(
  commands: MextDirectionCommand[]
): MextDirectionCommand[] {
  const out: MextDirectionCommand[] = [];
  for (const cmd of commands) {
    const prev = out[out.length - 1];
    if (
      prev &&
      cmd.kind === 'GO_STRAIGHT' &&
      (prev.kind === 'GO_STRAIGHT' ||
        prev.kind === 'TURN_LEFT' ||
        prev.kind === 'TURN_RIGHT' ||
        prev.kind === 'TURN_AROUND')
    ) {
      const prevBlocks = prev.blocks ?? (prev.kind === 'GO_STRAIGHT' ? 1 : 0);
      const addBlocks = cmd.blocks ?? 1;
      if (prevBlocks + addBlocks <= 4) {
        out[out.length - 1] = {
          ...prev,
          blocks: (prevBlocks + addBlocks) as 0 | 1 | 2 | 3 | 4,
        };
        continue;
      }
    }
    out.push({ ...cmd });
  }
  return out;
}
