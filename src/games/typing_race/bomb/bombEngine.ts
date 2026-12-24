import type { TypingDifficulty, TypingRunnerAppearance } from '../types';

export const BOMB_MAX_PLAYERS = 5;
export const BOMB_STARTING_HEARTS = 2;
export const POWER_THROW_REMAINING_RATIO = 0.55;

export const BOMB_FUSE_CONFIG: Record<
  TypingDifficulty,
  { initialMs: number; stepDecayMs: number; minMs: number }
> = {
  EASY: { initialMs: 12000, stepDecayMs: 320, minMs: 4400 },
  NORMAL: { initialMs: 9500, stepDecayMs: 360, minMs: 3600 },
  HARD: { initialMs: 7800, stepDecayMs: 400, minMs: 3000 },
};

export type BombMatchPhase = 'COUNTDOWN' | 'ACTIVE' | 'EXPLODING' | 'GAME_OVER';

export interface BombPlayerState {
  id: string;
  nickname: string;
  avatar: string;
  appearance: TypingRunnerAppearance;
  hearts: number;
  defuses: number;
  powerThrows: number;
  eliminated: boolean;
  isMe: boolean;
  isCpu?: boolean;
  currentCharRatio?: number;
  online?: boolean;
  joinedAt?: number;
  score?: number;
}

export interface BombMatchState {
  phase: BombMatchPhase;
  holderId: string;
  prevHolderId: string | null;
  passSeq: number;
  promptIndex: number;
  fuseDurationMs: number;
  fuseStartedAt: number;
  fuseExpiresAt: number;
  totalDefuses: number;
  lastPowerThrow: boolean;
  lastExplodedId: string | null;
  explodedAt: number;
  winnerId: string | null;
}

export function computeNextFuseMs(
  difficulty: TypingDifficulty,
  defuseCount: number,
  isPowerThrow: boolean
): number {
  const cfg = BOMB_FUSE_CONFIG[difficulty];
  const decayed = cfg.initialMs - Math.max(0, defuseCount) * cfg.stepDecayMs;
  const adjusted = isPowerThrow ? decayed - 450 : decayed;
  return Math.max(cfg.minMs, Math.round(adjusted));
}

export function pickNextBombTarget(
  players: BombPlayerState[],
  holderId: string,
  preferredTargetId?: string | null,
  rng: () => number = Math.random
): string | null {
  const aliveOthers = players.filter((p) => !p.eliminated && p.id !== holderId && p.online !== false);
  if (aliveOthers.length === 0) {
    const anyAlive = players.find((p) => !p.eliminated && p.id !== holderId);
    return anyAlive ? anyAlive.id : null;
  }

  if (preferredTargetId) {
    const match = aliveOthers.find((p) => p.id === preferredTargetId);
    if (match) return match.id;
  }

  const idx = Math.floor(rng() * aliveOthers.length);
  return aliveOthers[Math.max(0, Math.min(aliveOthers.length - 1, idx))].id;
}

export function applyDefusePass(
  state: BombMatchState,
  players: BombPlayerState[],
  nowMs: number,
  difficulty: TypingDifficulty,
  preferredTargetId?: string | null,
  rng: () => number = Math.random
): { nextState: BombMatchState; nextPlayers: BombPlayerState[]; isPowerThrow: boolean } {
  const remainingMs = Math.max(0, state.fuseExpiresAt - nowMs);
  const remainingRatio = state.fuseDurationMs > 0 ? remainingMs / state.fuseDurationMs : 0;
  const isPowerThrow = remainingRatio >= POWER_THROW_REMAINING_RATIO;

  const targetId = pickNextBombTarget(players, state.holderId, preferredTargetId, rng) ?? state.holderId;
  const nextTotalDefuses = state.totalDefuses + 1;
  const nextFuseMs = computeNextFuseMs(difficulty, nextTotalDefuses, isPowerThrow);

  const nextPlayers = players.map((p) => {
    if (p.id !== state.holderId) return p;
    const defuses = p.defuses + 1;
    const powerThrows = p.powerThrows + (isPowerThrow ? 1 : 0);
    return {
      ...p,
      defuses,
      powerThrows,
      currentCharRatio: 0,
      score: defuses * 100 + powerThrows * 50 + p.hearts * 80,
    };
  });

  const nextState: BombMatchState = {
    ...state,
    phase: 'ACTIVE',
    prevHolderId: state.holderId,
    holderId: targetId,
    passSeq: state.passSeq + 1,
    promptIndex: state.promptIndex + 1,
    fuseDurationMs: nextFuseMs,
    fuseStartedAt: nowMs,
    fuseExpiresAt: nowMs + nextFuseMs,
    totalDefuses: nextTotalDefuses,
    lastPowerThrow: isPowerThrow,
    lastExplodedId: null,
  };

  return { nextState, nextPlayers, isPowerThrow };
}

export function applyBombExplosion(
  state: BombMatchState,
  players: BombPlayerState[],
  nowMs: number,
  _difficulty: TypingDifficulty
): { nextState: BombMatchState; nextPlayers: BombPlayerState[]; matchEnded: boolean } {
  const nextPlayers = players.map((p) => {
    if (p.id !== state.holderId) return p;
    const hearts = Math.max(0, p.hearts - 1);
    const eliminated = hearts <= 0;
    return {
      ...p,
      hearts,
      eliminated,
      currentCharRatio: 0,
      score: Math.max(0, p.defuses * 100 + p.powerThrows * 50 + hearts * 80),
    };
  });

  const alive = nextPlayers.filter((p) => !p.eliminated && p.online !== false);
  const matchEnded = alive.length <= 1;
  const winnerId = matchEnded ? (alive[0]?.id ?? state.holderId) : null;

  const nextState: BombMatchState = {
    ...state,
    phase: 'EXPLODING',
    lastExplodedId: state.holderId,
    explodedAt: nowMs,
    lastPowerThrow: false,
    winnerId,
  };

  return { nextState, nextPlayers, matchEnded };
}

export function startNextBombRound(
  state: BombMatchState,
  players: BombPlayerState[],
  nowMs: number,
  difficulty: TypingDifficulty,
  rng: () => number = Math.random
): BombMatchState {
  const alive = players.filter((p) => !p.eliminated && p.online !== false);
  if (alive.length <= 1) {
    return {
      ...state,
      phase: 'GAME_OVER',
      winnerId: alive[0]?.id ?? state.winnerId ?? state.holderId,
    };
  }

  // Pick a random alive player to start the next fuse (preferring someone other than who just got blasted)
  const preferredPool = alive.filter((p) => p.id !== state.lastExplodedId);
  const pool = preferredPool.length > 0 ? preferredPool : alive;
  const nextHolder = pool[Math.floor(rng() * pool.length)];
  const freshFuseMs = computeNextFuseMs(difficulty, Math.floor(state.totalDefuses * 0.5), false);

  return {
    ...state,
    phase: 'ACTIVE',
    prevHolderId: null,
    holderId: nextHolder.id,
    passSeq: state.passSeq + 1,
    promptIndex: state.promptIndex + 1,
    fuseDurationMs: freshFuseMs,
    fuseStartedAt: nowMs,
    fuseExpiresAt: nowMs + freshFuseMs,
    lastPowerThrow: false,
    lastExplodedId: null,
  };
}

/**
 * Computes seat position & yaw facing the center of the schoolyard bomb circle.
 * seatIndex === 0 (always the local player) stands at the near side (+Z) facing inward (-Z, yaw = PI).
 */
export function computeCircleSeatPose(
  seatIndex: number,
  totalSeats: number,
  radius = 2.85
): { x: number; z: number; yaw: number } {
  const count = Math.max(1, totalSeats);
  const angle = (seatIndex / count) * Math.PI * 2;
  const x = Math.sin(angle) * radius;
  const z = Math.cos(angle) * radius;
  // Local avatar forward axis is +Z; face toward (0, 0)
  const yaw = Math.atan2(-x, -z);
  return { x, z, yaw };
}

/**
 * Samples a smooth parabolic arc between two seats for the tossed 3D bomb.
 */
export function sampleBombArcPosition(
  from: { x: number; z: number },
  to: { x: number; z: number },
  t01: number,
  isPowerThrow: boolean
): { x: number; y: number; z: number } {
  const t = Math.max(0, Math.min(1, t01));
  const baseH = 0.98;
  const peakH = isPowerThrow ? 2.65 : 2.15;
  const x = from.x + (to.x - from.x) * t;
  const z = from.z + (to.z - from.z) * t;
  const y = baseH + 4 * (peakH - baseH) * t * (1 - t);
  return { x, y, z };
}
