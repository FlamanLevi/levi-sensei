// Pure metric track math & typing-cadence physics for Eigo Typing Race 3D
// Universal 3D Metric Scale: 1 unit = 1 meter (elementary student avatar ~1.26m tall)

export const OVAL_STRAIGHT_LEN = 26;
export const OVAL_HALF_STRAIGHT = OVAL_STRAIGHT_LEN / 2;
export const OVAL_INNER_RADIUS = 11.5;
export const OVAL_LANE_WIDTH = 1.25;
export const OVAL_LANE_COUNT = 4;

export const STRAIGHT_WORD_SPAN_M = 8.0;
export const STRAIGHT_LANE_WIDTH = 1.35;

export interface TrackPose {
  x: number;
  z: number;
  /** Yaw in radians matching buildPlayerAvatar's +Z forward axis */
  yaw: number;
  tangentX: number;
  tangentZ: number;
  isCorner: boolean;
}

/**
 * Centerline arc-length parameterization of a stadium oval track with 2 straights
 * and 2 semicircles, oriented counterclockwise starting from the middle of the
 * front (+Z) straightaway heading +X.
 *
 * Every lane uses the same normalized lapProgress u ∈ [0, 1) so no lane gains an
 * unfair distance advantage in versus play.
 */
export function sampleOvalPose(lapProgress: number, laneIndex: number): TrackPose {
  const u = ((lapProgress % 1) + 1) % 1;
  const clampedLane = Math.max(0, Math.min(OVAL_LANE_COUNT - 1, laneIndex));
  const r = OVAL_INNER_RADIUS + (clampedLane + 0.5) * OVAL_LANE_WIDTH;

  const refR = OVAL_INNER_RADIUS + (OVAL_LANE_COUNT * OVAL_LANE_WIDTH) / 2;
  const straight = OVAL_STRAIGHT_LEN;
  const halfStraight = OVAL_HALF_STRAIGHT;
  const semiArc = Math.PI * refR;
  const totalLen = 2 * straight + 2 * semiArc;

  let s = u * totalLen;

  // Segment 1: Front straightaway right half (x: 0 -> +halfStraight, z: +r, tangent: +X)
  if (s < halfStraight) {
    const x = s;
    const z = r;
    return { x, z, yaw: Math.atan2(1, 0), tangentX: 1, tangentZ: 0, isCorner: false };
  }
  s -= halfStraight;

  // Segment 2: East semicircle (counterclockwise: angle +PI/2 -> -PI/2 around (+halfStraight, 0))
  if (s < semiArc) {
    const frac = s / semiArc;
    const theta = Math.PI / 2 - frac * Math.PI;
    const x = halfStraight + r * Math.cos(theta);
    const z = r * Math.sin(theta);
    const tx = Math.sin(theta);
    const tz = -Math.cos(theta);
    return { x, z, yaw: Math.atan2(tx, tz), tangentX: tx, tangentZ: tz, isCorner: true };
  }
  s -= semiArc;

  // Segment 3: Backstretch along the school building (x: +halfStraight -> -halfStraight, z: -r, tangent: -X)
  if (s < straight) {
    const x = halfStraight - s;
    const z = -r;
    return { x, z, yaw: Math.atan2(-1, 0), tangentX: -1, tangentZ: 0, isCorner: false };
  }
  s -= straight;

  // Segment 4: West semicircle (counterclockwise: angle -PI/2 -> -3*PI/2 around (-halfStraight, 0))
  if (s < semiArc) {
    const frac = s / semiArc;
    const theta = -Math.PI / 2 - frac * Math.PI;
    const x = -halfStraight + r * Math.cos(theta);
    const z = r * Math.sin(theta);
    const tx = Math.sin(theta);
    const tz = -Math.cos(theta);
    return { x, z, yaw: Math.atan2(tx, tz), tangentX: tx, tangentZ: tz, isCorner: true };
  }
  s -= semiArc;

  // Segment 5: Front straightaway left half (x: -halfStraight -> 0, z: +r, tangent: +X)
  const x = -halfStraight + Math.min(halfStraight, s);
  const z = r;
  return { x, z, yaw: Math.atan2(1, 0), tangentX: 1, tangentZ: 0, isCorner: false };
}

/**
 * Straight hurdles track pose along +X for Solo side-view mode.
 */
export function sampleStraightPose(
  progress01: number,
  totalWords: number,
  laneIndex: number
): TrackPose {
  const clamped = Math.max(0, Math.min(1.06, progress01));
  const totalDist = Math.max(1, totalWords) * STRAIGHT_WORD_SPAN_M;
  const x = clamped * totalDist;
  const z = (laneIndex - 0.5) * STRAIGHT_LANE_WIDTH;
  return { x, z, yaw: Math.PI / 2, tangentX: 1, tangentZ: 0, isCorner: false };
}

export function getStraightHurdlePositions(totalWords: number): number[] {
  const count = Math.max(1, totalWords);
  const positions: number[] = [];
  for (let i = 1; i <= count; i++) {
    positions.push(i * STRAIGHT_WORD_SPAN_M - 0.55);
  }
  return positions;
}

export function getOvalHurdleProgresses(totalWords: number): { laps: number; hurdleUs: number[] } {
  const laps = totalWords >= 10 ? 2 : 1;
  return {
    laps,
    hurdleUs: [0.18, 0.38, 0.58, 0.78, 0.94],
  };
}

// ============================================================================
// Typing-Cadence Runner Physics State Machine
// ============================================================================

export interface RunnerPhysicsState {
  visualProgress: number;     // 0..1 smooth displayed track progress
  cadenceSpeed: number;       // 0..1.7 animation speedRatio driven by typing cadence
  jumpProgress: number;       // 0 = grounded, (0..1) = parabolic hurdle leap
  stumbleTimer: number;       // 0 = none, (0..1) = brief mistype wobble
  lastCompletedWords: number; // Tracks completed word transitions to trigger hurdle jump
}

export interface RunnerPhysicsInput {
  targetProgress: number;     // 0..1 logical race progress
  completedWords: number;
  dt: number;                 // Frame delta in seconds
  lastKeystrokeAgeMs: number; // ms since runner's last valid keystroke
  recentKps: number;          // Rolling keystrokes per second
  mistakeTriggered?: boolean;
  isMovingByRemoteDelta?: boolean;
}

const JUMP_DURATION_SEC = 0.48;
const STUMBLE_DURATION_SEC = 0.18;

export function createRunnerPhysicsState(initialProgress = 0): RunnerPhysicsState {
  return {
    visualProgress: initialProgress,
    cadenceSpeed: 0,
    jumpProgress: 0,
    stumbleTimer: 0,
    lastCompletedWords: 0,
  };
}

export function stepRunnerPhysics(
  state: RunnerPhysicsState,
  input: RunnerPhysicsInput
): RunnerPhysicsState {
  const dt = Math.min(0.1, Math.max(0, input.dt));
  const target = Math.max(0, Math.min(1.02, input.targetProgress));

  // Smooth exponential follow toward logical typing progress (zero teleporting)
  const gap = target - state.visualProgress;
  const followRate = Math.abs(gap) > 0.12 ? 16 : 13.5;
  const alpha = 1 - Math.exp(-followRate * dt);
  let visualProgress = state.visualProgress + gap * alpha;
  if (Math.abs(target - visualProgress) < 0.0005) {
    visualProgress = target;
  }

  // Trigger hurdle jump arc each time a new word/sentence finishes
  let jumpProgress = state.jumpProgress;
  let lastCompletedWords = state.lastCompletedWords;
  if (input.completedWords > state.lastCompletedWords) {
    lastCompletedWords = input.completedWords;
    if (jumpProgress <= 0) {
      jumpProgress = 0.001;
    }
  } else if (input.completedWords < state.lastCompletedWords) {
    // Handle rematch reset
    lastCompletedWords = input.completedWords;
    jumpProgress = 0;
  }

  if (jumpProgress > 0) {
    jumpProgress += dt / JUMP_DURATION_SEC;
    if (jumpProgress >= 1) {
      jumpProgress = 0;
    }
  }

  // Trigger subtle stumble wobble on mistype
  let stumbleTimer = state.stumbleTimer;
  if (input.mistakeTriggered && stumbleTimer <= 0) {
    stumbleTimer = 0.001;
  }
  if (stumbleTimer > 0) {
    stumbleTimer += dt / STUMBLE_DURATION_SEC;
    if (stumbleTimer >= 1) {
      stumbleTimer = 0;
    }
  }

  // Typing-cadence velocity -> runner stride speed
  const movingTowardTarget = gap > 0.0015 || Boolean(input.isMovingByRemoteDelta);
  let desiredSpeed = 0;
  if (input.lastKeystrokeAgeMs <= 750) {
    // Map recentKps (0.5..8+ KPS) smoothly into 0.45..1.65 speedRatio
    const normalized = Math.max(0, Math.min(1, (input.recentKps - 0.5) / 7.5));
    desiredSpeed = 0.45 + normalized * 1.2;
  } else if (movingTowardTarget) {
    desiredSpeed = Math.min(1.15, Math.max(0.45, Math.abs(gap) * 18));
  } else {
    desiredSpeed = 0;
  }

  const speedLerpRate = desiredSpeed > state.cadenceSpeed ? 9 : 4.5;
  const speedAlpha = 1 - Math.exp(-speedLerpRate * dt);
  let cadenceSpeed = state.cadenceSpeed + (desiredSpeed - state.cadenceSpeed) * speedAlpha;
  if (cadenceSpeed < 0.02 && desiredSpeed === 0) {
    cadenceSpeed = 0;
  }

  return {
    visualProgress,
    cadenceSpeed: Math.min(1.7, Math.max(0, cadenceSpeed)),
    jumpProgress,
    stumbleTimer,
    lastCompletedWords,
  };
}

/**
 * Computes normalized 0..1 progress for the PB Ghost.
 * When saved per-word completion splits (`wordSplitsMs`) match `totalWords`,
 * replays the player's actual PB cadence with subtle start-of-word ease-in.
 * For legacy PBs without splits, eases smoothly off the starting line over
 * the first 18% of the race instead of jumping out at full cruise speed at t=0.
 */
export function computeGhostProgress(
  elapsedMs: number,
  pbBestTimeMs: number,
  totalWords: number,
  wordSplitsMs?: number[] | null
): number {
  if (elapsedMs <= 0 || pbBestTimeMs <= 0 || totalWords <= 0) {
    return 0;
  }

  const hasValidSplits =
    Array.isArray(wordSplitsMs) &&
    wordSplitsMs.length === totalWords &&
    wordSplitsMs[totalWords - 1] > 0 &&
    wordSplitsMs.every(
      (t, idx) =>
        typeof t === 'number' &&
        Number.isFinite(t) &&
        t > 0 &&
        (idx === 0 || t >= wordSplitsMs[idx - 1])
    );

  if (hasValidSplits && wordSplitsMs) {
    const finalSplit = wordSplitsMs[totalWords - 1];
    if (elapsedMs >= finalSplit) return 1;

    for (let i = 0; i < totalWords; i++) {
      const nextT = wordSplitsMs[i];
      if (elapsedMs <= nextT) {
        const prevT = i === 0 ? 0 : wordSplitsMs[i - 1];
        const localFrac = nextT > prevT ? Math.max(0, Math.min(1, (elapsedMs - prevT) / (nextT - prevT))) : 1;
        const eased = i === 0 ? Math.pow(localFrac, 1.25) : Math.pow(localFrac, 1.12);
        return (i + eased) / totalWords;
      }
    }
    return 1;
  }

  const u = Math.min(1, elapsedMs / pbBestTimeMs);
  return u < 0.18 ? 0.18 * Math.pow(u / 0.18, 1.45) : u;
}
