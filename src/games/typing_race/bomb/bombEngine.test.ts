import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_RUNNER_APPEARANCE } from '../types';
import {
  BOMB_FUSE_CONFIG,
  BOMB_STARTING_HEARTS,
  applyBombExplosion,
  applyDefusePass,
  computeCircleSeatPose,
  computeNextFuseMs,
  pickNextBombTarget,
  sampleBombArcPosition,
  startNextBombRound,
  type BombMatchState,
  type BombPlayerState,
} from './bombEngine';

function makePlayers(count: number): BombPlayerState[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx}`,
    nickname: `Player ${idx}`,
    avatar: '🐼',
    appearance: DEFAULT_RUNNER_APPEARANCE,
    hearts: BOMB_STARTING_HEARTS,
    defuses: 0,
    powerThrows: 0,
    eliminated: false,
    isMe: idx === 0,
    online: true,
  }));
}

function makeInitialState(nowMs = 1000): BombMatchState {
  const fuse = BOMB_FUSE_CONFIG.NORMAL.initialMs;
  return {
    phase: 'ACTIVE',
    holderId: 'p0',
    prevHolderId: null,
    passSeq: 0,
    promptIndex: 0,
    fuseDurationMs: fuse,
    fuseStartedAt: nowMs,
    fuseExpiresAt: nowMs + fuse,
    totalDefuses: 0,
    lastPowerThrow: false,
    lastExplodedId: null,
    explodedAt: 0,
    winnerId: null,
  };
}

test('computeNextFuseMs decays cleanly, respects floor, and rewards power throws', () => {
  const f0 = computeNextFuseMs('NORMAL', 0, false);
  const f5 = computeNextFuseMs('NORMAL', 5, false);
  const f5Power = computeNextFuseMs('NORMAL', 5, true);
  const fMax = computeNextFuseMs('NORMAL', 99, true);

  assert.equal(f0, BOMB_FUSE_CONFIG.NORMAL.initialMs);
  assert.ok(f5 < f0, 'Expected fuse to tighten as defuses climb');
  assert.ok(f5Power < f5, 'Expected power throw to shorten opponent fuse slightly');
  assert.equal(fMax, BOMB_FUSE_CONFIG.NORMAL.minMs, 'Expected fuse to clamp at minimum');
});

test('pickNextBombTarget excludes holder and eliminated players and respects preferredTargetId', () => {
  const players = makePlayers(4);
  players[2].eliminated = true;

  assert.equal(pickNextBombTarget(players, 'p0', 'p3', () => 0), 'p3');
  assert.notEqual(pickNextBombTarget(players, 'p0', 'p2', () => 0), 'p2');
  assert.notEqual(pickNextBombTarget(players, 'p0', 'p0', () => 0), 'p0');
});

test('applyDefusePass increments defuses, detects power throws, and rotates bomb', () => {
  const players = makePlayers(3);
  const state = makeInitialState(1000);

  // Fast defuse (only 1000ms elapsed out of 9500ms -> ~89% remaining -> Power Throw!)
  const { nextState, nextPlayers, isPowerThrow } = applyDefusePass(
    state,
    players,
    2000,
    'NORMAL',
    'p2',
    () => 0
  );

  assert.equal(isPowerThrow, true);
  assert.equal(nextState.holderId, 'p2');
  assert.equal(nextState.prevHolderId, 'p0');
  assert.equal(nextState.passSeq, 1);
  assert.equal(nextState.promptIndex, 1);
  assert.equal(nextPlayers[0].defuses, 1);
  assert.equal(nextPlayers[0].powerThrows, 1);
});

test('applyBombExplosion removes hearts, eliminates at 0, and ends match with last survivor', () => {
  let players = makePlayers(2);
  let state = makeInitialState(1000);

  // First blast on p0: 2 -> 1 heart, match continues
  const r1 = applyBombExplosion(state, players, 10500, 'NORMAL');
  assert.equal(r1.matchEnded, false);
  assert.equal(r1.nextPlayers[0].hearts, 1);
  assert.equal(r1.nextPlayers[0].eliminated, false);

  // Start next round
  state = startNextBombRound(r1.nextState, r1.nextPlayers, 12500, 'NORMAL', () => 0);
  players = r1.nextPlayers;
  assert.equal(state.phase, 'ACTIVE');
  assert.equal(state.holderId, 'p1');

  // Blast p1 twice -> eliminated, p0 wins!
  const r2 = applyBombExplosion(state, players, 20000, 'NORMAL');
  const s3 = startNextBombRound(r2.nextState, r2.nextPlayers, 22000, 'NORMAL', () => 0);
  const forcedP1 = { ...s3, holderId: 'p1' };
  const r3 = applyBombExplosion(forcedP1, r2.nextPlayers, 30000, 'NORMAL');
  assert.equal(r3.matchEnded, true);
  assert.equal(r3.nextPlayers[1].eliminated, true);
  assert.equal(r3.nextState.winnerId, 'p0');

  const finalState = startNextBombRound(r3.nextState, r3.nextPlayers, 32000, 'NORMAL');
  assert.equal(finalState.phase, 'GAME_OVER');
});

test('computeCircleSeatPose and sampleBombArcPosition produce valid 3D metric geometry', () => {
  const seat0 = computeCircleSeatPose(0, 4, 2.85);
  assert.ok(Math.abs(seat0.x) < 1e-6);
  assert.ok(Math.abs(seat0.z - 2.85) < 1e-6);
  assert.ok(Math.abs(Math.abs(seat0.yaw) - Math.PI) < 1e-6);

  const seat2 = computeCircleSeatPose(2, 4, 2.85);
  assert.ok(Math.abs(seat2.z + 2.85) < 1e-6);
  assert.ok(Math.abs(seat2.yaw) < 1e-6);

  const midNormal = sampleBombArcPosition(seat0, seat2, 0.5, false);
  const midPower = sampleBombArcPosition(seat0, seat2, 0.5, true);
  assert.ok(Math.abs(midNormal.y - 2.15) < 1e-4);
  assert.ok(Math.abs(midPower.y - 2.65) < 1e-4);
  assert.ok(Math.abs(midNormal.x) < 1e-4 && Math.abs(midNormal.z) < 1e-4);
});
