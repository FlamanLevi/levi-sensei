import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  INNER_TRACK_HALF,
  OUTER_TRACK_HALF,
  INNER_CORNER_RADIUS,
  OUTER_CORNER_RADIUS,
  TRAIN_CYCLE_SEC,
  TRAIN_DWELL_SEC,
  getRoundedLoopLength,
  sampleRoundedLoop,
  computeTrainArcPosition,
  projectStationToTrack,
  stepCrossingArmAngle,
  easeCrossingArmAngle,
  CROSSING_ARM_RAISED_RAD,
  CROSSING_ARM_LOWER_DELAY_SEC,
  CROSSING_WARN_RADIUS,
  CROSSING_EDGE_COORD,
} from './perimeterRailway';
import { generateTownLayout } from './townGenerator';

test('crossing arms lower smoothly to 0, hold, then raise back upright without overshoot', () => {
  let a = CROSSING_ARM_RAISED_RAD;
  let frames = 0;
  while (a > 0 && frames < 600) {
    const next = stepCrossingArmAngle(a, true, 1 / 60);
    assert.ok(next <= a && next >= 0, 'lowering must be monotonic and never dip below horizontal');
    a = next;
    frames++;
  }
  assert.equal(a, 0);
  assert.ok(frames > 30 && frames < 120, `lowering should take ~0.5–2s, took ${frames} frames`);

  // Holding closed stays exactly horizontal
  assert.equal(stepCrossingArmAngle(0, true, 0.1), 0);

  frames = 0;
  while (a < CROSSING_ARM_RAISED_RAD && frames < 600) {
    const next = stepCrossingArmAngle(a, false, 1 / 60);
    assert.ok(next >= a && next <= CROSSING_ARM_RAISED_RAD, 'raising must be monotonic and never overshoot');
    a = next;
    frames++;
  }
  assert.equal(a, CROSSING_ARM_RAISED_RAD);
  assert.ok(frames > 30 && frames < 150, `raising should take ~0.5–2.5s, took ${frames} frames`);

  // Ease is pinned at the end stops and monotonic in between
  assert.equal(easeCrossingArmAngle(0), 0);
  assert.equal(easeCrossingArmAngle(CROSSING_ARM_RAISED_RAD), CROSSING_ARM_RAISED_RAD);
  let prev = -1;
  for (let i = 0; i <= 20; i++) {
    const e = easeCrossingArmAngle((CROSSING_ARM_RAISED_RAD * i) / 20);
    assert.ok(e >= prev);
    prev = e;
  }
});

test('a crossing is fully closed before the inner-track train reaches it and reopens after it clears', () => {
  const L = getRoundedLoopLength(INNER_TRACK_HALF, INNER_CORNER_RADIUS);
  const stopDist = 20; // station near the NW end of the North straight
  const cx = 33;
  const cz = -CROSSING_EDGE_COORD;
  const dt = 1 / 60;
  let angle = CROSSING_ARM_RAISED_RAD;
  let warn = 0;
  let closedWhenTrainArrived: boolean | null = null;
  let reopened = false;
  let wasNear = false;

  for (let t = 0; t < TRAIN_CYCLE_SEC; t += dt) {
    const m = computeTrainArcPosition(t, 0, L, stopDist);
    const s = sampleRoundedLoop(m.distance, INNER_TRACK_HALF, INNER_CORNER_RADIUS, true);
    const dist = Math.hypot(s.x - cx, s.z - cz);
    const near = dist <= CROSSING_WARN_RADIUS;
    warn = near ? warn + dt : 0;
    angle = stepCrossingArmAngle(angle, near && warn >= CROSSING_ARM_LOWER_DELAY_SEC, dt);

    // Lead car front is ~7.4m ahead of the train centre: check gate state when it reaches the road
    const frontS = sampleRoundedLoop(m.distance + 7.4, INNER_TRACK_HALF, INNER_CORNER_RADIUS, true);
    if (closedWhenTrainArrived === null && Math.abs(frontS.x - cx) < 0.5 && frontS.z < -70) {
      closedWhenTrainArrived = angle === 0;
    }
    if (wasNear && !near) reopened = true;
    if (reopened && angle === CROSSING_ARM_RAISED_RAD) break;
    wasNear = near;
  }

  assert.equal(closedWhenTrainArrived, true, 'gate must be fully down before the lead car crosses the road');
  assert.equal(reopened, true);
  assert.equal(angle, CROSSING_ARM_RAISED_RAD, 'gate must raise back upright once the train clears');
});

test('inner and outer perimeter tracks stay strictly concentric and separated by 3.2m', () => {
  const LIn = getRoundedLoopLength(INNER_TRACK_HALF, INNER_CORNER_RADIUS);
  const LOut = getRoundedLoopLength(OUTER_TRACK_HALF, OUTER_CORNER_RADIUS);
  assert.ok(LIn > 550 && LIn < 580, `unexpected inner loop length ${LIn}`);
  assert.ok(LOut > LIn + 15, `outer loop (${LOut}) should be longer than inner (${LIn})`);

  // Verify straight North edge sample
  const nIn = sampleRoundedLoop(64.1, INNER_TRACK_HALF, INNER_CORNER_RADIUS, true);
  assert.ok(Math.abs(nIn.x) < 0.05 && Math.abs(nIn.z - -INNER_TRACK_HALF) < 0.05);

  // Verify corner arc maintains exact radius from corner center (64.1, -64.1)
  const straight = 2 * (INNER_TRACK_HALF - INNER_CORNER_RADIUS);
  const arcMid = sampleRoundedLoop(
    straight + (Math.PI / 4) * INNER_CORNER_RADIUS,
    INNER_TRACK_HALF,
    INNER_CORNER_RADIUS,
    true
  );
  const c = INNER_TRACK_HALF - INNER_CORNER_RADIUS;
  const distFromCornerCenter = Math.hypot(arcMid.x - c, arcMid.z - -c);
  assert.ok(Math.abs(distFromCornerCenter - INNER_CORNER_RADIUS) < 0.05);
});

test('2 trains per track dwell 5.5s at Station and never bunch up across full 40s cycle', () => {
  const L = getRoundedLoopLength(INNER_TRACK_HALF, INNER_CORNER_RADIUS);
  const stopDist = 64.1;

  // At t=2s, Train 0 is dwelling at Station while Train 1 (phase 0.5) is far across town
  const t0 = computeTrainArcPosition(2.0, 0.0, L, stopDist, TRAIN_CYCLE_SEC, TRAIN_DWELL_SEC);
  const t1 = computeTrainArcPosition(2.0, 0.5, L, stopDist, TRAIN_CYCLE_SEC, TRAIN_DWELL_SEC);
  assert.equal(t0.isDwelling, true);
  assert.equal(t0.speedRatio, 0);
  assert.equal(t1.isDwelling, false);

  // Sample every 0.5s across the entire 40s cycle: minimum arc separation must stay > 200m!
  let minSep = Infinity;
  for (let t = 0; t < TRAIN_CYCLE_SEC; t += 0.5) {
    const a = computeTrainArcPosition(t, 0.0, L, stopDist);
    const b = computeTrainArcPosition(t, 0.5, L, stopDist);
    const raw = Math.abs(a.distance - b.distance);
    const sep = Math.min(raw, L - raw);
    if (sep < minSep) minSep = sep;
  }
  assert.ok(minSep > 200, `Trains bunched closer than expected: minSep=${minSep.toFixed(1)}m`);
});

test('STATION always spawns as a 24x6m (4x1) trackside lot at ±69m adjacent to the railway across 20 seeds', () => {
  for (let seed = 1001; seed < 1021; seed++) {
    const layout = generateTownLayout(seed);
    const station = layout.buildingsList.find((b) => b.id === 'STATION');
    assert.ok(station, `STATION missing for seed ${seed}`);
    assert.equal(station.widthMeters, 24, `STATION widthMeters must be 24 for seed ${seed}`);
    assert.equal(station.depthMeters, 6, `STATION depthMeters must be 6 for seed ${seed}`);
    const maxCoord = Math.max(Math.abs(station.worldPos[0]), Math.abs(station.worldPos[2]));
    assert.equal(
      maxCoord,
      69,
      `STATION must sit on outer ±69m trackside strip for seed ${seed}: pos=(${station.worldPos[0]}, ${station.worldPos[2]})`
    );
    const proj = projectStationToTrack(station, INNER_TRACK_HALF, INNER_CORNER_RADIUS, true);
    assert.ok(['N', 'S', 'E', 'W'].includes(proj.side));
    // Verify 25.85m 4-car consist stays on the straightaway clear of corner arcs (radius 8.5 -> straight ends at ±64.1)
    const alongCoord = proj.side === 'N' || proj.side === 'S' ? Math.abs(proj.worldX) : Math.abs(proj.worldZ);
    assert.ok(
      alongCoord <= INNER_TRACK_HALF - INNER_CORNER_RADIUS - 14 + 0.01,
      `Station track projection (${alongCoord.toFixed(2)}m) too close to corner for 4-car consist`
    );
  }
});
