import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OVAL_INNER_RADIUS,
  OVAL_LANE_WIDTH,
  computeGhostProgress,
  createRunnerPhysicsState,
  getOvalHurdleProgresses,
  getStraightHurdlePositions,
  sampleOvalPose,
  sampleStraightPose,
  stepRunnerPhysics,
} from './trackMath';

function dist(a: { x: number; z: number }, b: { x: number; z: number }): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

test('sampleOvalPose is continuous across the full loop with unit tangents', () => {
  const sampleUs = [0, 0.25, 0.5, 0.75, 1.0];
  for (const lane of [0, 1, 2, 3]) {
    for (const u of sampleUs) {
      const p = sampleOvalPose(u, lane);
      const tLen = Math.hypot(p.tangentX, p.tangentZ);
      assert.ok(Math.abs(tLen - 1) < 1e-6, `Expected unit tangent at u=${u}, lane=${lane}, got ${tLen}`);
    }

    const start = sampleOvalPose(0, lane);
    const almostEnd = sampleOvalPose(0.9999, lane);
    assert.ok(dist(start, almostEnd) < 0.05, `Expected wraparound continuity for lane ${lane}`);

    // Sample fine steps and verify no teleports
    let prev = sampleOvalPose(0, lane);
    for (let i = 1; i <= 200; i++) {
      const cur = sampleOvalPose(i / 200, lane);
      assert.ok(dist(prev, cur) < 1.2, `Discontinuity detected at i=${i}, lane=${lane}`);
      prev = cur;
    }
  }
});

test('sampleOvalPose orders outer lanes strictly farther from track center and runs counterclockwise', () => {
  const zInner = sampleOvalPose(0, 0).z;
  const zOuter = sampleOvalPose(0, 3).z;
  assert.ok(zOuter > zInner, 'Outer lane must have larger +Z on front straight');
  assert.ok(
    Math.abs(zOuter - zInner - 3 * OVAL_LANE_WIDTH) < 1e-6,
    'Lane spacing must match OVAL_LANE_WIDTH'
  );
  assert.ok(zInner > OVAL_INNER_RADIUS, 'Lane 0 centerline must be outside inner curb');

  // Heading counterclockwise: start moves +X, backstretch moves -X
  assert.ok(sampleOvalPose(0, 0).tangentX > 0.99);
  assert.ok(sampleOvalPose(0.5, 0).tangentX < -0.99);
});

test('straight and oval hurdle helpers return expected counts and laps', () => {
  assert.equal(getStraightHurdlePositions(5).length, 5);
  assert.equal(getStraightHurdlePositions(10).length, 10);
  assert.ok(sampleStraightPose(0.5, 5, 0).x > sampleStraightPose(0.1, 5, 0).x);

  const oval5 = getOvalHurdleProgresses(5);
  assert.equal(oval5.laps, 1);
  assert.equal(oval5.hurdleUs.length, 5);

  const oval10 = getOvalHurdleProgresses(10);
  assert.equal(oval10.laps, 2);
  assert.equal(oval10.hurdleUs.length, 5);
});

test('stepRunnerPhysics accelerates on fast typing, slows to idle when paused, jumps hurdles, and stumbles', () => {
  let state = createRunnerPhysicsState(0);

  // Fast typing raises cadenceSpeed > 1.0
  for (let i = 0; i < 20; i++) {
    state = stepRunnerPhysics(state, {
      targetProgress: 0.15,
      completedWords: 0,
      dt: 0.05,
      lastKeystrokeAgeMs: 120,
      recentKps: 6.5,
    });
  }
  assert.ok(state.cadenceSpeed > 1.0, `Expected sprint cadence > 1.0, got ${state.cadenceSpeed}`);
  assert.ok(state.visualProgress > 0.12);

  // Pausing for > 1s decays cadenceSpeed back to 0 once caught up
  for (let i = 0; i < 40; i++) {
    state = stepRunnerPhysics(state, {
      targetProgress: 0.15,
      completedWords: 0,
      dt: 0.05,
      lastKeystrokeAgeMs: 1600,
      recentKps: 0,
    });
  }
  assert.equal(state.cadenceSpeed, 0, 'Runner should slow down and idle when typing stops');

  // Completing a word triggers hurdle jump arc through (0, 1) and lands cleanly back at 0
  state = stepRunnerPhysics(state, {
    targetProgress: 0.25,
    completedWords: 1,
    dt: 0.05,
    lastKeystrokeAgeMs: 100,
    recentKps: 5,
  });
  assert.ok(state.jumpProgress > 0 && state.jumpProgress < 1, 'Expected active jump arc');
  for (let i = 0; i < 15; i++) {
    state = stepRunnerPhysics(state, {
      targetProgress: 0.25,
      completedWords: 1,
      dt: 0.05,
      lastKeystrokeAgeMs: 100,
      recentKps: 5,
    });
  }
  assert.equal(state.jumpProgress, 0, 'Expected runner to land cleanly after jump duration');

  // Mistype triggers stumbleTimer
  state = stepRunnerPhysics(state, {
    targetProgress: 0.25,
    completedWords: 1,
    dt: 0.02,
    lastKeystrokeAgeMs: 100,
    recentKps: 3,
    mistakeTriggered: true,
  });
  assert.ok(state.stumbleTimer > 0 && state.stumbleTimer < 1, 'Expected stumble wobble on mistype');
});

test('computeGhostProgress replays real PB wordSplitsMs and eases legacy PBs smoothly off the line', () => {
  const splits = [2000, 3500, 6000, 8000, 10000];

  // Zero / edge cases
  assert.equal(computeGhostProgress(0, 10000, 5, splits), 0);
  assert.equal(computeGhostProgress(-100, 10000, 5, splits), 0);
  assert.equal(computeGhostProgress(5000, 0, 5, splits), 0);

  // Exact split boundaries hit i / totalWords
  for (let i = 0; i < splits.length; i++) {
    const p = computeGhostProgress(splits[i], 10000, 5, splits);
    assert.ok(Math.abs(p - (i + 1) / 5) < 1e-6, `Expected ${(i + 1) / 5} at split ${i}, got ${p}`);
  }
  assert.equal(computeGhostProgress(12000, 10000, 5, splits), 1);

  // Mid-word ease-in keeps ghost slightly behind linear right after starting word 1
  const midFirstLinear = 1000 / 2000 / 5;
  const midFirstGhost = computeGhostProgress(1000, 10000, 5, splits);
  assert.ok(midFirstGhost > 0 && midFirstGhost < midFirstLinear);

  // Legacy PB (no splits): eases smoothly off line over first 18%, then matches linear and hits 1.0
  const earlyLinear = 900 / 10000;
  const earlyGhost = computeGhostProgress(900, 10000, 5, null);
  assert.ok(earlyGhost > 0 && earlyGhost < earlyLinear, 'Legacy PB should ease gently at race start');
  assert.ok(Math.abs(computeGhostProgress(5000, 10000, 5, null) - 0.5) < 1e-6);
  assert.equal(computeGhostProgress(10000, 10000, 5, null), 1);
  assert.equal(computeGhostProgress(15000, 10000, 5, null), 1);

  // Invalid / mismatched splits safely fall back to legacy curve
  assert.ok(Math.abs(computeGhostProgress(5000, 10000, 5, [1000, 2000]) - 0.5) < 1e-6);
});
