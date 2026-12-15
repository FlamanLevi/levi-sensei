import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ARENA_HALF_EXTENT,
  BASE_CRUISE_SPEED,
  BOOST_SPEED,
  CORRIDOR_MAX_LATERAL,
  MIN_FLIGHT_ALTITUDE,
  STALL_SPEED,
  buildCorridorSpline,
  createInitialPlanePose,
  findTriggeredRing,
  stepFlightPhysics,
  triggerCorrectRingBoost,
  triggerTurbulencePenalty,
  wrapAngleRad,
} from './flightPhysics';
import type { SkyFlightInput, SkyRingTarget } from './types';

const NEUTRAL_INPUT: SkyFlightInput = {
  steerX: 0,
  steerY: 0,
  boost: false,
  uTurn: false,
  invertPitch: false,
};

test('Corridor mode advances along spline and clamps lateral offset', () => {
  const spline = buildCorridorSpline();
  const splineLen = spline.getLength();
  const pose = createInitialPlanePose('CORRIDOR', spline);

  const startT = pose.splineT;
  for (let i = 0; i < 60; i++) {
    stepFlightPhysics(pose, { ...NEUTRAL_INPUT, steerX: 1 }, 1 / 60, 'CORRIDOR', spline, splineLen);
  }

  assert.ok(pose.splineT > startT);
  assert.ok(pose.lateralOffset > 0);
  assert.ok(pose.lateralOffset <= CORRIDOR_MAX_LATERAL);
  assert.ok(pose.y >= MIN_FLIGHT_ALTITUDE);
});

test('All-Range mode auto-levels pitch/roll and respects rooftop floor cushion', () => {
  const pose = createInitialPlanePose('ALL_RANGE');
  pose.y = 19;

  for (let i = 0; i < 60; i++) {
    stepFlightPhysics(pose, { ...NEUTRAL_INPUT, steerY: -1 }, 1 / 60, 'ALL_RANGE');
  }
  assert.ok(pose.y >= MIN_FLIGHT_ALTITUDE);

  pose.roll = 0.7;
  pose.pitch = 0.4;
  for (let i = 0; i < 90; i++) {
    stepFlightPhysics(pose, NEUTRAL_INPUT, 1 / 60, 'ALL_RANGE');
  }
  assert.ok(Math.abs(pose.roll) < 0.05);
  assert.ok(Math.abs(pose.pitch) < 0.05);
});

test('All-Range mode executes Star Fox 180-degree Immelmann U-Turn', () => {
  const pose = createInitialPlanePose('ALL_RANGE');
  const startHeading = pose.heading;

  stepFlightPhysics(pose, { ...NEUTRAL_INPUT, uTurn: true }, 1 / 60, 'ALL_RANGE');
  assert.equal(pose.uTurning, true);

  for (let i = 0; i < 65; i++) {
    stepFlightPhysics(pose, NEUTRAL_INPUT, 1 / 60, 'ALL_RANGE');
  }

  assert.equal(pose.uTurning, false);
  const diff = Math.abs(wrapAngleRad(pose.heading - wrapAngleRad(startHeading + Math.PI)));
  assert.ok(diff < 0.15);
});

test('All-Range mode auto-banks back inside the square arena boundary', () => {
  const pose = createInitialPlanePose('ALL_RANGE');
  pose.x = ARENA_HALF_EXTENT - 2;
  pose.z = 0;
  pose.heading = -Math.PI / 2; // facing +X outward

  stepFlightPhysics(pose, NEUTRAL_INPUT, 1 / 60, 'ALL_RANGE');
  assert.equal(pose.returningToZone, true);
  assert.ok(pose.x <= ARENA_HALF_EXTENT);
});

test('Applies boost & turbulence penalties and detects swept ring collisions', () => {
  const pose = createInitialPlanePose('ALL_RANGE');
  triggerCorrectRingBoost(pose);
  for (let i = 0; i < 30; i++) {
    stepFlightPhysics(pose, NEUTRAL_INPUT, 1 / 60, 'ALL_RANGE');
  }
  assert.ok(pose.speed > BASE_CRUISE_SPEED + 6);
  assert.ok(pose.speed <= BOOST_SPEED + 0.5);

  triggerTurbulencePenalty(pose);
  for (let i = 0; i < 30; i++) {
    stepFlightPhysics(pose, NEUTRAL_INPUT, 1 / 60, 'ALL_RANGE');
  }
  assert.equal(pose.stalled, true);
  assert.ok(pose.speed < BASE_CRUISE_SPEED);
  assert.ok(pose.speed >= STALL_SPEED - 0.5);

  const ring: SkyRingTarget = {
    id: 'r1',
    cardId: 'c1',
    labelEn: 'apple',
    labelJa: 'りんご',
    shapeIndex: 0,
    colorHex: '#ef4444',
    x: 10,
    y: 30,
    z: 0,
    yaw: 0,
    radius: 6,
    isCorrect: true,
    state: 'ACTIVE',
  };

  const hit = findTriggeredRing(10, 30, 15, 10, 30, -15, [ring]);
  assert.equal(hit?.id, 'r1');
});
