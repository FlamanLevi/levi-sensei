import test from 'node:test';
import assert from 'node:assert/strict';
import {
  simplifyStrokePoints,
  encodeStrokePoints,
  decodeStrokePoints,
  buildSmoothSvgPath,
  getSubmissionEndpoint,
} from './sketchUtils';
import { buildSketchRoundPlan } from './roundBuilder';
import type { PlacedBuilding } from '../townGenerator';

function mockBuilding(overrides: Partial<PlacedBuilding>): PlacedBuilding {
  return {
    id: 'STATION',
    nameEn: 'Station',
    nameJa: '駅',
    rubyName: '駅',
    tier: 2,
    worldPos: [-48, 0, 18],
    entrancePos: [-42, 0.18, 18],
    rotationY: Math.PI / 2,
    widthMeters: 12,
    depthMeters: 12,
    audioPath: '',
    features: [],
    ...overrides,
  };
}

test('simplifyStrokePoints compresses collinear segments while preserving corners', () => {
  const pts = [
    { x: 0, z: 0 },
    { x: 5, z: 0.05 },
    { x: 10, z: 0 },
    { x: 15, z: -0.05 },
    { x: 20, z: 0 },
    { x: 20, z: 10 },
    { x: 20, z: 20 },
  ];
  const simplified = simplifyStrokePoints(pts, 0.5);
  assert.equal(simplified.length, 3);
  assert.deepEqual(simplified[0], { x: 0, z: 0 });
  assert.deepEqual(simplified[1], { x: 20, z: 0 });
  assert.deepEqual(simplified[2], { x: 20, z: 20 });
});

test('encodeStrokePoints and decodeStrokePoints clamp to world bounds and round to 0.1m', () => {
  const flat = encodeStrokePoints([
    { x: -120, z: 12.345 },
    { x: 99.9, z: -45.678 },
  ]);
  assert.deepEqual(flat, [-78, 12.3, 78, -45.7]);
  const decoded = decodeStrokePoints(flat);
  assert.deepEqual(decoded, [
    { x: -78, z: 12.3 },
    { x: 78, z: -45.7 },
  ]);
});

test('buildSmoothSvgPath builds valid SVG M/Q/L path strings and getSubmissionEndpoint finds last point', () => {
  assert.equal(buildSmoothSvgPath([]), '');
  const path = buildSmoothSvgPath([0, 0, 10, 0, 10, 10]);
  assert.ok(path.startsWith('M 0.0 0.0'));
  assert.ok(path.includes('Q 10.0 0.0'));
  assert.ok(path.endsWith('L 10.0 10.0'));

  const end = getSubmissionEndpoint([
    { color: '#ef4444', width: 1.5, points: [0, 0, 5, 5] },
    { color: '#ef4444', width: 1.5, points: [5, 5, 33, -33] },
  ]);
  assert.deepEqual(end, { x: 33, z: -33 });
});

test('buildSketchRoundPlan places flag in front of start building and generates non-empty MEXT steps', () => {
  const station = mockBuilding({
    id: 'STATION',
    nameEn: 'Station',
    nameJa: '駅',
    worldPos: [-48, 0, 18],
    entrancePos: [-42, 0.18, 18],
    rotationY: Math.PI / 2, // Facing East toward x=-33 road
  });
  const library = mockBuilding({
    id: 'LIBRARY',
    nameEn: 'Library',
    nameJa: '図書館',
    worldPos: [18, 0, -48],
    entrancePos: [18, 0.18, -42],
    rotationY: 0, // Facing South toward z=-33 road
  });
  const hospital = mockBuilding({
    id: 'HOSPITAL',
    nameEn: 'Hospital',
    nameJa: '病院',
    worldPos: [48, 0, 48],
    entrancePos: [42, 0.18, 48],
    rotationY: -Math.PI / 2,
  });

  const plan = buildSketchRoundPlan(
    [station, library, hospital],
    0,
    'MEDIUM',
    new Set(),
    424242,
    'STATION'
  );

  assert.equal(plan.startBuildingId, 'STATION');
  assert.notEqual(plan.targetBuildingId, 'STATION');
  assert.equal(plan.spawnHeading, Math.PI / 2);
  assert.ok(plan.stepsEn.length >= 2);
  assert.ok(plan.stepsJa.length === plan.stepsEn.length);
  assert.ok(plan.optimalPath.length >= 3);
});
