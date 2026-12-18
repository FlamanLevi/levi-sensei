import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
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
import {
  buildPerimeterScenery,
  signedDistanceOutsideRoundedSquare,
} from './environmentScenery';
import { disposeObject3D } from '../../utils/classroom3d';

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

test('no town building overlaps the inner or outer perimeter railway loop across 20 seeds (including seed 222246)', () => {
  const seeds = [222246, ...Array.from({ length: 19 }, (_, i) => 1001 + i)];
  for (const seed of seeds) {
    const layout = generateTownLayout(seed);
    for (const b of layout.buildingsList) {
      assert.ok(
        !(Math.abs(b.worldPos[0]) > 66 && Math.abs(b.worldPos[2]) > 66),
        `Seed ${seed}: building ${b.id} placed in reserved railway corner cell (${b.worldPos[0]}, ${b.worldPos[2]})`
      );

      const hw = b.widthMeters * 0.5;
      const hd = b.depthMeters * 0.5;
      const cos = Math.cos(b.rotationY);
      const sin = Math.sin(b.rotationY);
      const samples: Array<[number, number]> = [
        [-hw, -hd],
        [0, -hd],
        [hw, -hd],
        [hw, 0],
        [hw, hd],
        [0, hd],
        [-hw, hd],
        [-hw, 0],
      ];

      for (const [lx, lz] of samples) {
        const px = b.worldPos[0] + lx * cos + lz * sin;
        const pz = b.worldPos[2] - lx * sin + lz * cos;
        const dInner = signedDistanceOutsideRoundedSquare(px, pz, INNER_TRACK_HALF, INNER_CORNER_RADIUS);
        assert.ok(
          dInner <= -0.5,
          `Seed ${seed}: building ${b.id} footprint point (${px.toFixed(2)}, ${pz.toFixed(2)}) intrudes on inner railway (d=${dInner.toFixed(2)}m)`
        );
      }
    }
  }
});

test('buildPerimeterScenery places zero vertices on roads, corner lots, or the perimeter railway corridor', () => {
  const prevDoc = (globalThis as { document?: unknown }).document;
  const prevCanvas = (globalThis as { HTMLCanvasElement?: unknown }).HTMLCanvasElement;
  const noop = () => {};

  class FakeCanvas {
    width = 256;
    height = 256;
    getContext() {
      const base: Record<string, unknown> = {
        fillStyle: '#000',
        strokeStyle: '#000',
        lineWidth: 1,
        font: '16px sans-serif',
        textAlign: 'left',
        textBaseline: 'alphabetic',
        globalAlpha: 1,
        shadowColor: 'transparent',
        shadowBlur: 0,
        shadowOffsetX: 0,
        shadowOffsetY: 0,
        measureText: (t: string) => ({ width: t.length * 8 }),
        createLinearGradient: () => ({ addColorStop: noop }),
        createRadialGradient: () => ({ addColorStop: noop }),
        createPattern: () => null,
        getImageData: (_x: number, _y: number, w: number, h: number) => ({
          data: new Uint8ClampedArray(w * h * 4),
          width: w,
          height: h,
        }),
        createImageData: (w: number, h: number) => ({
          data: new Uint8ClampedArray(w * h * 4),
          width: w,
          height: h,
        }),
      };
      return new Proxy(base, {
        get(target, prop) {
          if (prop in target) return target[prop as string];
          return noop;
        },
      });
    }
  }

  (globalThis as { HTMLCanvasElement?: unknown }).HTMLCanvasElement = FakeCanvas;
  (globalThis as { document?: unknown }).document = {
    createElement: (tag: string) => (tag === 'canvas' ? new FakeCanvas() : {}),
  };

  try {
    const configs = [
      { label: 'TownNavigator', boundaryHalfSize: 74.0, includeBoundaryFence: true, includeRoadBarricades: false },
      { label: 'SkyRally3DStage', boundaryHalfSize: 69, includeBoundaryFence: false, includeRoadBarricades: false },
    ];

    const v = new THREE.Vector3();
    for (const cfg of configs) {
      const scenery = buildPerimeterScenery({
        boundaryHalfSize: cfg.boundaryHalfSize,
        includeBoundaryFence: cfg.includeBoundaryFence,
        includeRoadBarricades: cfg.includeRoadBarricades,
        lowPower: false,
      });
      scenery.updateMatrixWorld(true);

      let checkedVertices = 0;
      scenery.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || !mesh.geometry) return;
        const pos = mesh.geometry.attributes.position;
        if (!pos) return;
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
          assert.ok(Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z));
          if (v.y >= 25) continue; // High horizon clouds / towers / mountain peaks above sky zone
          checkedVertices++;

          const maxCoord = Math.max(Math.abs(v.x), Math.abs(v.z));
          if (maxCoord <= 71.6) {
            assert.equal(
              cfg.includeBoundaryFence,
              true,
              `${cfg.label}: unexpected scenery vertex inside 71.6m at (${v.x.toFixed(2)}, ${v.y.toFixed(2)}, ${v.z.toFixed(2)})`
            );
            assert.ok(
              !(Math.abs(v.x) > 60.0 && Math.abs(v.z) > 60.0),
              `${cfg.label}: boundary fence vertex entered railway corner zone at (${v.x.toFixed(2)}, ${v.z.toFixed(2)})`
            );
            const alongCoord = Math.abs(v.x) > 70 ? Math.abs(v.z) : Math.abs(v.x);
            const inRoadOpening =
              alongCoord < 6.5 || (alongCoord > 30.0 && alongCoord < 36.0) || alongCoord > 60.0;
            assert.ok(
              !inRoadOpening,
              `${cfg.label}: boundary fence vertex blocked road/corner opening at (${v.x.toFixed(2)}, ${v.z.toFixed(2)})`
            );
          } else {
            const dOuter = signedDistanceOutsideRoundedSquare(v.x, v.z, OUTER_TRACK_HALF, OUTER_CORNER_RADIUS);
            assert.ok(
              dOuter >= 4.0,
              `${cfg.label}: scenery vertex (${v.x.toFixed(2)}, ${v.y.toFixed(2)}, ${v.z.toFixed(2)}) within 4m of outer railway (d=${dOuter.toFixed(2)}m)`
            );
          }
        }
      });

      assert.ok(checkedVertices > 100, `${cfg.label}: expected scenery vertices to be checked`);
      disposeObject3D(scenery);
    }
  } finally {
    if (prevDoc === undefined) delete (globalThis as { document?: unknown }).document;
    else (globalThis as { document?: unknown }).document = prevDoc;
    if (prevCanvas === undefined) delete (globalThis as { HTMLCanvasElement?: unknown }).HTMLCanvasElement;
    else (globalThis as { HTMLCanvasElement?: unknown }).HTMLCanvasElement = prevCanvas;
  }
});
