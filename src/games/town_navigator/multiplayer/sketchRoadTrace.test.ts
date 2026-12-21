import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSketchGridLayout } from './sketchGridGenerator';
import { buildSmoothSvgPath, decodeStrokePoints } from './sketchUtils';
import {
  advanceRoadTracePath,
  computePolylineLength,
  computeStrokesTotalLength,
  encodeRoadTracePoints,
  getInkBudgetForLayout,
  snapPointToRoadGrid,
} from './sketchRoadTrace';

function isPointOnRoad(
  pt: { x: number; z: number },
  roadXs: number[],
  roadZs: number[],
  tol = 0.45
): boolean {
  const onH = roadZs.some((rz) => Math.abs(pt.z - rz) <= tol);
  const onV = roadXs.some((rx) => Math.abs(pt.x - rx) <= tol);
  return onH || onV;
}

test('snapPointToRoadGrid snaps building-interior points strictly onto roadXs or roadZs', () => {
  const layout = generateSketchGridLayout(424242, '2x2', 5);
  for (const b of layout.buildings) {
    const snapped = snapPointToRoadGrid({ x: b.cx, z: b.cz }, layout);
    assert.ok(
      isPointOnRoad(snapped, layout.roadXs, layout.roadZs, 0.05),
      `Expected snapped point (${snapped.x}, ${snapped.z}) for ${b.id} to lie on a road centerline`
    );
  }
});

test('advanceRoadTracePath traces straight, turns 90 deg at intersection, and respects maxLength', () => {
  const layout = generateSketchGridLayout(123456, '2x2', 5);
  const start = { x: layout.roadXs[0], z: layout.roadZs[1] };
  const cornerX = layout.roadXs[1];
  const cornerZ = layout.roadZs[1];
  const targetZ = layout.roadZs[2];

  // Drag east past intersection then south along the vertical street
  let res = advanceRoadTracePath([start], { x: cornerX, z: cornerZ }, layout, 1000);
  assert.equal(res.hitLimit, false);
  res = advanceRoadTracePath(res.points, { x: cornerX, z: targetZ }, layout, 1000);
  assert.equal(res.hitLimit, false);
  assert.ok(res.points.length >= 3, 'Expected start -> corner -> south endpoint');

  for (const pt of res.points) {
    assert.ok(
      isPointOnRoad(pt, layout.roadXs, layout.roadZs),
      `Expected vertex (${pt.x}, ${pt.z}) to stay strictly on the road grid`
    );
  }
  const tip = res.points[res.points.length - 1];
  assert.ok(Math.abs(tip.x - cornerX) < 0.25);
  assert.ok(Math.abs(tip.z - targetZ) < 0.25);

  // Enforce strict ink limit
  const capped = advanceRoadTracePath([start], { x: layout.roadXs[2], z: cornerZ }, layout, 25);
  assert.equal(capped.hitLimit, true);
  assert.ok(computePolylineLength(capped.points) <= 25.05);
});

test('advanceRoadTracePath rewinds automatically along straight legs and around corners', () => {
  const layout = generateSketchGridLayout(123456, '2x2', 5);
  const start = { x: layout.roadXs[0], z: layout.roadZs[1] };
  const corner = { x: layout.roadXs[1], z: layout.roadZs[1] };
  const end = { x: layout.roadXs[1], z: layout.roadZs[2] };

  // Rewind partway up the vertical leg
  const partialRewind = advanceRoadTracePath(
    [start, corner, end],
    { x: corner.x, z: (corner.z + end.z) / 2 },
    layout,
    1000
  );
  const partialTip = partialRewind.points[partialRewind.points.length - 1];
  assert.ok(Math.abs(partialTip.x - corner.x) < 0.25);
  assert.ok(partialTip.z < end.z - 5);

  // Rewind all the way back around the corner onto the horizontal street
  const cornerRewind = advanceRoadTracePath(
    [start, corner, end],
    { x: (start.x + corner.x) / 2, z: corner.z },
    layout,
    1000
  );
  assert.equal(cornerRewind.points.length, 2);
  const rewoundTip = cornerRewind.points[cornerRewind.points.length - 1];
  assert.ok(Math.abs(rewoundTip.z - start.z) < 0.25);
  assert.ok(rewoundTip.x < corner.x - 5);
});

test('encodeRoadTracePoints inserts corner guards so Bezier path stays centered in streets', () => {
  const layout = generateSketchGridLayout(123456, '2x2', 5);
  const start = { x: layout.roadXs[0], z: layout.roadZs[1] };
  const corner = { x: layout.roadXs[1], z: layout.roadZs[1] };
  const end = { x: layout.roadXs[1], z: layout.roadZs[2] };

  const encoded = encodeRoadTracePoints([start, corner, end], layout.bounds);
  const decoded = decodeStrokePoints(encoded);
  // start + pre-corner guard + corner + post-corner guard + end
  assert.equal(decoded.length, 5);
  assert.ok(Math.hypot(decoded[1].x - corner.x, decoded[1].z - corner.z) <= 3.3);
  assert.ok(Math.hypot(decoded[3].x - corner.x, decoded[3].z - corner.z) <= 3.3);

  const d = buildSmoothSvgPath(encoded);
  assert.ok(d.startsWith('M '));
  assert.ok(d.includes(' Q '));
});

test('getInkBudgetForLayout and computeStrokesTotalLength compute expected lengths', () => {
  const layout = generateSketchGridLayout(123456, '2x2', 5);
  const budget = getInkBudgetForLayout(layout);
  assert.equal(budget, Math.round((layout.width + layout.height) * 1.9));

  const total = computeStrokesTotalLength([
    { color: '#ef4444', width: 2, points: [0, 0, 10, 0, 10, 20] },
    { color: '#ef4444', width: 2, points: [0, 0, 3, 4] },
  ]);
  assert.ok(Math.abs(total - 35) < 0.01);
});
