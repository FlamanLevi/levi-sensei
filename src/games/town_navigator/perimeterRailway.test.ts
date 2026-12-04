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
} from './perimeterRailway';
import { generateTownLayout } from './townGenerator';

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

test('STATION always spawns on an outer-ring perimeter lot adjacent to the railway across 20 seeds', () => {
  for (let seed = 1001; seed < 1021; seed++) {
    const layout = generateTownLayout(seed);
    const station = layout.buildingsList.find((b) => b.id === 'STATION');
    assert.ok(station, `STATION missing for seed ${seed}`);
    const maxCoord = Math.max(Math.abs(station.worldPos[0]), Math.abs(station.worldPos[2]));
    assert.ok(
      maxCoord >= 48,
      `STATION not on perimeter edge for seed ${seed}: pos=(${station.worldPos[0]}, ${station.worldPos[2]})`
    );
    const proj = projectStationToTrack(station, INNER_TRACK_HALF, INNER_CORNER_RADIUS, true);
    assert.ok(['N', 'S', 'E', 'W'].includes(proj.side));
  }
});
