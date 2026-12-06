import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PlacedBuilding } from './townGenerator';
import { STATION_PALETTES, type StationPalette } from './models/station';
import { ROAD_COORDS } from './navigationLogic';
import { batchStaticMeshes } from './staticBatcher';

// Concentric double-track loop around the expanded town (outer road is ±63m, curb ~±69m)
export const INNER_TRACK_HALF = 72.6;
export const OUTER_TRACK_HALF = 75.8;
export const INNER_CORNER_RADIUS = 8.5;
export const OUTER_CORNER_RADIUS = 11.7; // 8.5 + (75.8 - 72.6) -> perfectly concentric!
export const CROSSING_EDGE_COORD = 69.8;

export const TRAIN_CYCLE_SEC = 40.0;
export const TRAIN_DWELL_SEC = 5.5;
const TRAIN_ACCEL_SEC = 3.0;
const TRAIN_DECEL_SEC = 3.0;
const CARS_PER_TRAIN = 4;
const CAR_LENGTH = 6.2;
const CAR_SPACING = 6.55;
const CONTACT_WIRE_Y = 4.15;

// Fumikiri gate timing: lamps + bell start at the warning radius, arms begin lowering a beat
// later (like real Japanese crossings), hold while the train passes, then raise once clear.
export const CROSSING_WARN_RADIUS = 50;
export const CROSSING_ARM_RAISED_RAD = 1.38; // ~79° upright beside the mast
export const CROSSING_ARM_LOWER_DELAY_SEC = 0.8;
export const CROSSING_ARM_LOWER_RAD_PER_SEC = 1.35; // ~1.0s to lower
export const CROSSING_ARM_RAISE_RAD_PER_SEC = 1.15; // ~1.2s to raise

/**
 * Advances a crossing arm's linear angle toward lowered (0) or raised (CROSSING_ARM_RAISED_RAD)
 * at a constant, frame-rate independent angular speed. Never overshoots.
 */
export function stepCrossingArmAngle(currentRad: number, shouldClose: boolean, dtSec: number): number {
  const target = shouldClose ? 0 : CROSSING_ARM_RAISED_RAD;
  const rate = shouldClose ? CROSSING_ARM_LOWER_RAD_PER_SEC : CROSSING_ARM_RAISE_RAD_PER_SEC;
  const maxStep = rate * Math.max(0, dtSec);
  const diff = target - currentRad;
  if (Math.abs(diff) <= maxStep) return target;
  return currentRad + Math.sign(diff) * maxStep;
}

/** Smoothstep ease applied to the displayed arm angle so gates start and stop gently. */
export function easeCrossingArmAngle(linearRad: number): number {
  const u = Math.min(1, Math.max(0, linearRad / CROSSING_ARM_RAISED_RAD));
  return CROSSING_ARM_RAISED_RAD * u * u * (3 - 2 * u);
}

export interface TrackSample {
  x: number;
  z: number;
  yaw: number;
}

export interface CrossingSite {
  x: number;
  z: number;
  rotY: number;
  isBoulevard: boolean;
}

export interface TrainMotionSample {
  distance: number;
  speedRatio: number;
  isDwelling: boolean;
}

/**
 * Computes total arc length of a rounded-square perimeter loop.
 */
export function getRoundedLoopLength(halfSize: number, cornerRadius: number): number {
  const straight = Math.max(0, 2 * (halfSize - cornerRadius));
  return 4 * straight + 2 * Math.PI * cornerRadius;
}

/**
 * Samples position (x, z) and forward heading yaw along a rounded-square perimeter loop.
 * Parameter `distanceMeters` wraps cleanly modulo loop length.
 * Clockwise (in Three.js +X East, +Z South):
 *   North (+X) -> NE arc -> East (+Z) -> SE arc -> South (-X) -> SW arc -> West (-Z) -> NW arc.
 */
export function sampleRoundedLoop(
  distanceMeters: number,
  halfSize: number,
  cornerRadius: number,
  clockwise: boolean
): TrackSample {
  return sampleRoundedLoopInto({ x: 0, z: 0, yaw: 0 }, distanceMeters, halfSize, cornerRadius, clockwise);
}

/** Allocation-free variant of {@link sampleRoundedLoop} that writes into `out` (used every frame). */
export function sampleRoundedLoopInto(
  out: TrackSample,
  distanceMeters: number,
  halfSize: number,
  cornerRadius: number,
  clockwise: boolean
): TrackSample {
  const S = Math.max(0, 2 * (halfSize - cornerRadius));
  const A = (Math.PI / 2) * cornerRadius;
  const L = 4 * S + 4 * A;
  const C = halfSize - cornerRadius; // Corner arc center magnitude (e.g. 64.1)

  let d = ((distanceMeters % L) + L) % L;
  if (!clockwise) {
    d = (L - d) % L;
  }

  let x = 0;
  let z = 0;
  let tx = 1;
  let tz = 0;

  if (d < S) {
    // North straight: (-C, -H) -> (+C, -H)
    x = -C + d;
    z = -halfSize;
    tx = 1;
    tz = 0;
  } else if (d < S + A) {
    // NE corner arc centered at (+C, -C), angle from -PI/2 -> 0
    const theta = -Math.PI / 2 + (d - S) / cornerRadius;
    x = C + Math.cos(theta) * cornerRadius;
    z = -C + Math.sin(theta) * cornerRadius;
    tx = -Math.sin(theta);
    tz = Math.cos(theta);
  } else if (d < 2 * S + A) {
    // East straight: (+H, -C) -> (+H, +C)
    const u = d - (S + A);
    x = halfSize;
    z = -C + u;
    tx = 0;
    tz = 1;
  } else if (d < 2 * S + 2 * A) {
    // SE corner arc centered at (+C, +C), angle from 0 -> +PI/2
    const theta = (d - (2 * S + A)) / cornerRadius;
    x = C + Math.cos(theta) * cornerRadius;
    z = C + Math.sin(theta) * cornerRadius;
    tx = -Math.sin(theta);
    tz = Math.cos(theta);
  } else if (d < 3 * S + 2 * A) {
    // South straight: (+C, +H) -> (-C, +H)
    const u = d - (2 * S + 2 * A);
    x = C - u;
    z = halfSize;
    tx = -1;
    tz = 0;
  } else if (d < 3 * S + 3 * A) {
    // SW corner arc centered at (-C, +C), angle from +PI/2 -> PI
    const theta = Math.PI / 2 + (d - (3 * S + 2 * A)) / cornerRadius;
    x = -C + Math.cos(theta) * cornerRadius;
    z = C + Math.sin(theta) * cornerRadius;
    tx = -Math.sin(theta);
    tz = Math.cos(theta);
  } else if (d < 4 * S + 3 * A) {
    // West straight: (-H, +C) -> (-H, -C)
    const u = d - (3 * S + 3 * A);
    x = -halfSize;
    z = C - u;
    tx = 0;
    tz = -1;
  } else {
    // NW corner arc centered at (-C, -C), angle from PI -> 3*PI/2
    const theta = Math.PI + (d - (4 * S + 3 * A)) / cornerRadius;
    x = -C + Math.cos(theta) * cornerRadius;
    z = -C + Math.sin(theta) * cornerRadius;
    tx = -Math.sin(theta);
    tz = Math.cos(theta);
  }

  if (!clockwise) {
    tx = -tx;
    tz = -tz;
  }

  out.x = x;
  out.z = z;
  out.yaw = Math.atan2(tx, tz);
  return out;
}

/**
 * Projects a Station building onto the closest straight side of the perimeter railway loop
 * and returns the exact arc distance where trains should stop.
 */
export function projectStationToTrack(
  station: PlacedBuilding | undefined,
  halfSize: number,
  cornerRadius: number,
  clockwise: boolean
): { stopDistance: number; side: 'N' | 'S' | 'E' | 'W'; worldX: number; worldZ: number } {
  const C = halfSize - cornerRadius;
  const S = Math.max(0, 2 * C);
  const A = (Math.PI / 2) * cornerRadius;
  const L = 4 * S + 4 * A;

  const sx = station ? station.worldPos[0] : -18;
  const sz = station ? station.worldPos[2] : -54;

  const distN = Math.abs(sz - -halfSize);
  const distS = Math.abs(sz - halfSize);
  const distW = Math.abs(sx - -halfSize);
  const distE = Math.abs(sx - halfSize);
  const minD = Math.min(distN, distS, distW, distE);

  let side: 'N' | 'S' | 'E' | 'W' = 'N';
  let cwDist = S * 0.5;
  let worldX = 0;
  let worldZ = -halfSize;

  const clampStraight = (v: number) => Math.max(-C + 14, Math.min(C - 14, v));

  if (minD === distN) {
    side = 'N';
    worldX = clampStraight(sx);
    worldZ = -halfSize;
    cwDist = worldX + C;
  } else if (minD === distE) {
    side = 'E';
    worldX = halfSize;
    worldZ = clampStraight(sz);
    cwDist = S + A + (worldZ + C);
  } else if (minD === distS) {
    side = 'S';
    worldX = clampStraight(sx);
    worldZ = halfSize;
    cwDist = 2 * S + 2 * A + (C - worldX);
  } else {
    side = 'W';
    worldX = -halfSize;
    worldZ = clampStraight(sz);
    cwDist = 3 * S + 3 * A + (C - worldZ);
  }

  const stopDistance = clockwise ? cwDist : (L - cwDist) % L;
  return { stopDistance, side, worldX, worldZ };
}

/**
 * Analytical, zero-drift train timetable curve with smooth station dwell,
 * cubic acceleration, steady commuter cruise, and smooth cubic braking.
 */
export function computeTrainArcPosition(
  elapsedSec: number,
  phaseFraction: number,
  loopLength: number,
  stationStopDist: number,
  cycleSec: number = TRAIN_CYCLE_SEC,
  dwellSec: number = TRAIN_DWELL_SEC
): TrainMotionSample {
  const t = (((elapsedSec / cycleSec + phaseFraction) % 1) + 1) % 1 * cycleSec;

  if (t <= dwellSec) {
    return { distance: stationStopDist, speedRatio: 0, isDwelling: true };
  }

  const moveT = t - dwellSec;
  const moveTotal = cycleSec - dwellSec;
  const ta = TRAIN_ACCEL_SEC;
  const td = TRAIN_DECEL_SEC;
  const tc = Math.max(1, moveTotal - ta - td);
  const vCruise = loopLength / (0.5 * ta + tc + 0.5 * td);

  let traveled = 0;
  let speedRatio = 1;

  if (moveT < ta) {
    const u = moveT / ta;
    // Smooth quadratic velocity ramp (integral is cubic)
    traveled = vCruise * ta * (0.5 * u * u);
    speedRatio = u;
  } else if (moveT < ta + tc) {
    const u = moveT - ta;
    traveled = 0.5 * vCruise * ta + vCruise * u;
    speedRatio = 1;
  } else {
    const rem = Math.max(0, moveTotal - moveT);
    const u = rem / td;
    traveled = loopLength - vCruise * td * (0.5 * u * u);
    speedRatio = u;
  }

  return {
    distance: (stationStopDist + traveled) % loopLength,
    speedRatio,
    isDwelling: false,
  };
}

export interface PerimeterRailwayController {
  group: THREE.Group;
  update: (nowSec: number, listenerX: number, listenerZ: number, allowAudio: boolean) => void;
  dispose: () => void;
}

/**
 * Builds the full perimeter double-track Japanese railway loop, 20 fumikiri crossings,
 * station trackside platform shelter, 4 articulated 4-car line-matched commuter trains
 * (2 clockwise inner + 2 counter-clockwise outer, 90° phase offset), and gentle spatial
 * kan-kan-kan crossing bell audio.
 *
 * Total runtime WebGL footprint: ~16 draw calls total (static infrastructure batched +
 * 2 InstancedMeshes for all 40 flashing red lamps + 1 InstancedMesh for all 24 animated boom
 * arms + 7 InstancedMeshes for 16 detailed cars: lead/mid/tail bodies sharing one atlas,
 * roof HVAC, bogies, pantographs and gangway bellows).
 */
export function createPerimeterRailwayController(
  buildingsList: PlacedBuilding[],
  options?: { lowPower?: boolean }
): PerimeterRailwayController {
  const lowPower = Boolean(options?.lowPower);
  const root = new THREE.Group();
  root.name = 'PerimeterRailwaySystem';

  // Resolve the town's exact Station line palette so trains & platform match the Station!
  const stationBuilding = buildingsList.find((b) => b.id === 'STATION');
  const stationPalette: StationPalette =
    (stationBuilding?.palette && STATION_PALETTES[stationBuilding.palette]) ||
    STATION_PALETTES.den_en_toshi;

  const staticGroup = new THREE.Group();
  staticGroup.name = 'PerimeterRailwayStatic';

  // Shared PBR Materials
  const ballastMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.95, metalness: 0.02 });
  const tieMat = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.9, metalness: 0.05 });
  const steelRailMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.78 });
  const deckWoodMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.88 });
  const catenaryMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.55, metalness: 0.45 });
  const hazardYellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });
  const hazardBlackMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.5 });
  const crossWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
  const platformConcreteMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.8 });
  const lineAccentMat = new THREE.MeshStandardMaterial({
    color: stationPalette.lineColorHex,
    roughness: 0.35,
    metalness: 0.15,
  });

  // =========================================================================
  // 1. GRAVEL BALLAST BED, SLEEPERS, DOUBLE STEEL RAILS & CATENARY PORTALS
  // =========================================================================
  const midTrackHalf = (INNER_TRACK_HALF + OUTER_TRACK_HALF) * 0.5; // 74.2
  const ballastWidth = 6.8;
  const cornerCenter = INNER_TRACK_HALF - INNER_CORNER_RADIUS; // 64.1
  const straightSpan = cornerCenter * 2; // 128.2

  // 4 Straight Ballast Beds
  const ballastNSGeo = new THREE.BoxGeometry(straightSpan + 4.0, 0.14, ballastWidth);
  const ballastEWGeo = new THREE.BoxGeometry(ballastWidth, 0.14, straightSpan + 4.0);
  [-midTrackHalf, midTrackHalf].forEach((z) => {
    const m = new THREE.Mesh(ballastNSGeo, ballastMat);
    m.position.set(0, 0.05, z);
    staticGroup.add(m);
  });
  [-midTrackHalf, midTrackHalf].forEach((x) => {
    const m = new THREE.Mesh(ballastEWGeo, ballastMat);
    m.position.set(x, 0.05, 0);
    staticGroup.add(m);
  });

  // 4 Corner Ballast Quarter-Rings
  const midCornerR = (INNER_CORNER_RADIUS + OUTER_CORNER_RADIUS) * 0.5;
  const cornerArcGeo = new THREE.RingGeometry(
    midCornerR - ballastWidth * 0.5,
    midCornerR + ballastWidth * 0.5,
    10,
    1,
    0,
    Math.PI / 2
  );
  const cornerSpecs: Array<{ cx: number; cz: number; rotZ: number }> = [
    { cx: cornerCenter, cz: -cornerCenter, rotZ: 0 },
    { cx: cornerCenter, cz: cornerCenter, rotZ: -Math.PI / 2 },
    { cx: -cornerCenter, cz: cornerCenter, rotZ: Math.PI },
    { cx: -cornerCenter, cz: -cornerCenter, rotZ: Math.PI / 2 },
  ];
  for (const cs of cornerSpecs) {
    const patch = new THREE.Mesh(cornerArcGeo, ballastMat);
    patch.rotation.x = -Math.PI / 2;
    patch.rotation.z = cs.rotZ;
    patch.position.set(cs.cx, 0.125, cs.cz);
    staticGroup.add(patch);
  }

  // Rails & Sleepers along both Inner & Outer loops
  const tracks = [
    { half: INNER_TRACK_HALF, r: INNER_CORNER_RADIUS },
    { half: OUTER_TRACK_HALF, r: OUTER_CORNER_RADIUS },
  ];
  const gaugeHalf = 0.56;
  const railH = 0.13;
  const railW = 0.09;
  const tieStep = lowPower ? 3.2 : 2.1;
  const tieGeo = new THREE.BoxGeometry(1.95, 0.07, 0.24);
  const railCornerSegs = lowPower ? 6 : 10;

  for (const tr of tracks) {
    const L = getRoundedLoopLength(tr.half, tr.r);

    // Sleepers around the entire loop
    for (let d = 0; d < L; d += tieStep) {
      const s = sampleRoundedLoop(d, tr.half, tr.r, true);
      const tie = new THREE.Mesh(tieGeo, tieMat);
      tie.position.set(s.x, 0.13, s.z);
      tie.rotation.y = s.yaw;
      staticGroup.add(tie);
    }

    // Straight rails (2 rails per track x 4 sides)
    for (const gOff of [-gaugeHalf, gaugeHalf]) {
      const h = tr.half + gOff;
      const straightNS = new THREE.BoxGeometry(straightSpan, railH, railW);
      const straightEW = new THREE.BoxGeometry(railW, railH, straightSpan);
      [-h, h].forEach((z) => {
        const m = new THREE.Mesh(straightNS, steelRailMat);
        m.position.set(0, 0.21, z);
        staticGroup.add(m);
      });
      [-h, h].forEach((x) => {
        const m = new THREE.Mesh(straightEW, steelRailMat);
        m.position.set(x, 0.21, 0);
        staticGroup.add(m);
      });

      // Curved corner rails (segmented tangents)
      const rRail = tr.r + gOff;
      const segAngle = (Math.PI / 2) / railCornerSegs;
      const segLen = 2 * rRail * Math.sin(segAngle / 2) + 0.05;
      const segGeo = new THREE.BoxGeometry(railW, railH, segLen);
      const cornerCenters: Array<{ cx: number; cz: number; a0: number }> = [
        { cx: cornerCenter, cz: -cornerCenter, a0: -Math.PI / 2 },
        { cx: cornerCenter, cz: cornerCenter, a0: 0 },
        { cx: -cornerCenter, cz: cornerCenter, a0: Math.PI / 2 },
        { cx: -cornerCenter, cz: -cornerCenter, a0: Math.PI },
      ];
      for (const cc of cornerCenters) {
        for (let k = 0; k < railCornerSegs; k++) {
          const aMid = cc.a0 + (k + 0.5) * segAngle;
          const rx = cc.cx + Math.cos(aMid) * rRail;
          const rz = cc.cz + Math.sin(aMid) * rRail;
          const seg = new THREE.Mesh(segGeo, steelRailMat);
          seg.position.set(rx, 0.21, rz);
          seg.rotation.y = Math.atan2(-Math.sin(aMid), Math.cos(aMid));
          staticGroup.add(seg);
        }
      }
    }
  }

  // Overhead contact wire above each track centreline (pantograph bows kiss this at 4.28m)
  const wireT = 0.04;
  const wireNS = new THREE.BoxGeometry(straightSpan, wireT, wireT);
  const wireEW = new THREE.BoxGeometry(wireT, wireT, straightSpan);
  for (const tr of tracks) {
    [-tr.half, tr.half].forEach((v) => {
      const mNS = new THREE.Mesh(wireNS, catenaryMat);
      mNS.position.set(0, CONTACT_WIRE_Y, v);
      const mEW = new THREE.Mesh(wireEW, catenaryMat);
      mEW.position.set(v, CONTACT_WIRE_Y, 0);
      staticGroup.add(mNS, mEW);
    });
    const wireSegs = 6;
    const wSegAngle = (Math.PI / 2) / wireSegs;
    const wSegGeo = new THREE.BoxGeometry(wireT, wireT, 2 * tr.r * Math.sin(wSegAngle / 2) + 0.05);
    for (const cs of [
      { cx: cornerCenter, cz: -cornerCenter, a0: -Math.PI / 2 },
      { cx: cornerCenter, cz: cornerCenter, a0: 0 },
      { cx: -cornerCenter, cz: cornerCenter, a0: Math.PI / 2 },
      { cx: -cornerCenter, cz: -cornerCenter, a0: Math.PI },
    ]) {
      for (let k = 0; k < wireSegs; k++) {
        const aMid = cs.a0 + (k + 0.5) * wSegAngle;
        const seg = new THREE.Mesh(wSegGeo, catenaryMat);
        seg.position.set(cs.cx + Math.cos(aMid) * tr.r, CONTACT_WIRE_Y, cs.cz + Math.sin(aMid) * tr.r);
        seg.rotation.y = Math.atan2(-Math.sin(aMid), Math.cos(aMid));
        staticGroup.add(seg);
      }
    }
  }

  // Overhead Steel Catenary Portals spanning both tracks every ~26m
  const midLoopLen = getRoundedLoopLength(midTrackHalf, midCornerR);
  const portalStep = lowPower ? 34 : 26;
  const portalPostGeo = new THREE.BoxGeometry(0.18, 5.2, 0.18);
  const portalBeamGeo = new THREE.BoxGeometry(6.8, 0.18, 0.18);
  for (let d = 14; d < midLoopLen; d += portalStep) {
    const s = sampleRoundedLoop(d, midTrackHalf, midCornerR, true);
    // Avoid blocking the 20 road exits
    const nearCrossing =
      ROAD_COORDS.some((rc) => Math.abs(s.x - rc) < 6.8 || Math.abs(s.z - rc) < 6.8);
    if (nearCrossing) continue;

    const g = new THREE.Group();
    g.position.set(s.x, 0, s.z);
    g.rotation.y = s.yaw;
    const postL = new THREE.Mesh(portalPostGeo, catenaryMat);
    postL.position.set(-3.3, 2.6, 0);
    const postR = new THREE.Mesh(portalPostGeo, catenaryMat);
    postR.position.set(3.3, 2.6, 0);
    const beam = new THREE.Mesh(portalBeamGeo, catenaryMat);
    beam.position.set(0, 5.1, 0);
    g.add(postL, postR, beam);
    staticGroup.add(g);
  }

  // =========================================================================
  // 2. STATION TRACKSIDE PLATFORM SHELTER (Paired with Station Palette!)
  // =========================================================================
  const innerLoopLen = getRoundedLoopLength(INNER_TRACK_HALF, INNER_CORNER_RADIUS);
  const outerLoopLen = getRoundedLoopLength(OUTER_TRACK_HALF, OUTER_CORNER_RADIUS);
  const innerStop = projectStationToTrack(stationBuilding, INNER_TRACK_HALF, INNER_CORNER_RADIUS, true);
  const outerStop = projectStationToTrack(stationBuilding, OUTER_TRACK_HALF, OUTER_CORNER_RADIUS, false);

  const platformGroup = new THREE.Group();
  const platLen = 26.0;
  const platW = 2.4;
  // Place commuter platform right along the outer edge of the outer track opposite the Station
  const platOutOffset = OUTER_TRACK_HALF + 2.4;
  if (innerStop.side === 'N') {
    platformGroup.position.set(innerStop.worldX, 0, -platOutOffset);
    platformGroup.rotation.y = 0;
  } else if (innerStop.side === 'S') {
    platformGroup.position.set(innerStop.worldX, 0, platOutOffset);
    platformGroup.rotation.y = Math.PI;
  } else if (innerStop.side === 'E') {
    platformGroup.position.set(platOutOffset, 0, innerStop.worldZ);
    platformGroup.rotation.y = -Math.PI / 2;
  } else {
    platformGroup.position.set(-platOutOffset, 0, innerStop.worldZ);
    platformGroup.rotation.y = Math.PI / 2;
  }

  const platDeck = new THREE.Mesh(new THREE.BoxGeometry(platLen, 0.85, platW), platformConcreteMat);
  platDeck.position.set(0, 0.425, 0);
  const yellowTactile = new THREE.Mesh(new THREE.BoxGeometry(platLen - 0.6, 0.04, 0.24), hazardYellowMat);
  yellowTactile.position.set(0, 0.87, platW * 0.5 - 0.32);
  const canopyRoof = new THREE.Mesh(new THREE.BoxGeometry(platLen - 1.0, 0.18, platW + 0.3), platformConcreteMat);
  canopyRoof.position.set(0, 3.65, 0);
  const canopyStripe = new THREE.Mesh(new THREE.BoxGeometry(platLen - 0.9, 0.26, 0.14), lineAccentMat);
  canopyStripe.position.set(0, 3.58, platW * 0.5 + 0.12);
  platformGroup.add(platDeck, yellowTactile, canopyRoof, canopyStripe);
  for (let px = -10.0; px <= 10.0; px += 5.0) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.8, 0.18), catenaryMat);
    col.position.set(px, 2.25, -0.35);
    platformGroup.add(col);
  }
  // Covered Pedestrian Overpass Footbridge spanning both tracks (clear above 4.15m contact wire)
  const bridgeSpanZ = 7.4;
  const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.26, bridgeSpanZ), platformConcreteMat);
  bridgeDeck.position.set(0, 5.45, bridgeSpanZ * 0.5 - 0.2);
  const bridgeRoof = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.16, bridgeSpanZ + 0.2), platformConcreteMat);
  bridgeRoof.position.set(0, 7.25, bridgeSpanZ * 0.5 - 0.2);
  const bridgeTrim = new THREE.Mesh(new THREE.BoxGeometry(2.84, 0.22, bridgeSpanZ + 0.22), lineAccentMat);
  bridgeTrim.position.set(0, 7.12, bridgeSpanZ * 0.5 - 0.2);
  const towerOuter = new THREE.Mesh(new THREE.BoxGeometry(2.6, 5.5, 1.8), platformConcreteMat);
  towerOuter.position.set(0, 2.75, -0.2);
  const towerInner = new THREE.Mesh(new THREE.BoxGeometry(2.6, 5.5, 1.4), platformConcreteMat);
  towerInner.position.set(0, 2.75, bridgeSpanZ - 0.5);
  platformGroup.add(bridgeDeck, bridgeRoof, bridgeTrim, towerOuter, towerInner);
  staticGroup.add(platformGroup);

  // =========================================================================
  // 3. 20 JAPANESE FUMIKIRI LEVEL CROSSINGS (Replacing Old Road Barricades!)
  // =========================================================================
  const crossings: CrossingSite[] = [];
  for (const coord of ROAD_COORDS) {
    const isBlvd = coord === 0;
    // North edge (facing South into town, rotY = 0)
    crossings.push({ x: coord, z: -CROSSING_EDGE_COORD, rotY: 0, isBoulevard: isBlvd });
    // South edge (facing North into town, rotY = PI)
    crossings.push({ x: coord, z: CROSSING_EDGE_COORD, rotY: Math.PI, isBoulevard: isBlvd });
    // West edge (facing East into town, rotY = +PI/2)
    crossings.push({ x: -CROSSING_EDGE_COORD, z: coord, rotY: Math.PI / 2, isBoulevard: isBlvd });
    // East edge (facing West into town, rotY = -PI/2)
    crossings.push({ x: CROSSING_EDGE_COORD, z: coord, rotY: -Math.PI / 2, isBoulevard: isBlvd });
  }

  // Dynamic flashing red lamp instances (2 draw calls total for all 40 lamps!)
  const lampGeo = new THREE.SphereGeometry(0.14, 8, 6);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const flashLampsL = new THREE.InstancedMesh(lampGeo, lampMat, crossings.length);
  const flashLampsR = new THREE.InstancedMesh(lampGeo, lampMat, crossings.length);
  flashLampsL.frustumCulled = false;
  flashLampsR.frustumCulled = false;

  const lampOffColor = new THREE.Color(0x3a0a0a);
  const lampOnColor = new THREE.Color(0xff1f1f);
  const lampDummy = new THREE.Object3D();

  // Hinged boom-arm descriptors (all 24 arms animate through ONE InstancedMesh)
  const ARM_PIVOT_Y = 0.98;
  const ARM_PIVOT_Z = 0.32; // just in front of the motor housing face -> zero clipping when raised
  const armCrossingIdx: number[] = [];
  const armPivotX: number[] = [];
  const armPivotY: number[] = [];
  const armPivotZ: number[] = [];
  const armYaw: number[] = [];
  const armLength: number[] = [];

  const hubGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.1, 10);
  hubGeo.rotateX(Math.PI / 2);

  crossings.forEach((c, idx) => {
    const cg = new THREE.Group();
    cg.position.set(c.x, 0, c.z);
    cg.rotation.y = c.rotY;

    const roadW = c.isBoulevard ? 11.4 : 5.8;
    const mastX = -roadW * 0.5 - 0.45;

    // Crossing planking deck across both tracks behind the gate
    const deck = new THREE.Mesh(new THREE.BoxGeometry(roadW + 0.8, 0.14, 7.6), deckWoodMat);
    deck.position.set(0, 0.12, -4.4);
    cg.add(deck);

    // Striped yellow-black main crossing mast (left side of road exit)
    for (let s = 0; s < 7; s++) {
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.085, 0.46, 8),
        s % 2 === 0 ? hazardYellowMat : hazardBlackMat
      );
      band.position.set(mastX, 0.23 + s * 0.46, 0);
      cg.add(band);
    }

    // Iconic Japanese X Crossbuck (踏切警標)
    const xb1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.15, 0.05), hazardYellowMat);
    xb1.position.set(mastX, 3.0, 0.10);
    xb1.rotation.z = Math.PI / 4;
    const xb2 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.15, 0.05), hazardYellowMat);
    xb2.position.set(mastX, 3.0, 0.11);
    xb2.rotation.z = -Math.PI / 4;
    const xbTrim1 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.155, 0.058), hazardBlackMat);
    xbTrim1.position.set(mastX, 3.0, 0.105);
    xbTrim1.rotation.z = Math.PI / 4;
    const xbTrim2 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.155, 0.058), hazardBlackMat);
    xbTrim2.position.set(mastX, 3.0, 0.115);
    xbTrim2.rotation.z = -Math.PI / 4;
    cg.add(xb1, xb2, xbTrim1, xbTrim2);

    // Twin lamp backing plate
    const lampBack = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.34, 0.08), hazardBlackMat);
    lampBack.position.set(mastX, 2.28, 0.09);
    cg.add(lampBack);

    // Gate motor housing + black pivot hub (the striped boom itself is animated below)
    const motorBox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.78, 0.42), hazardYellowMat);
    motorBox.position.set(mastX + 0.18, 0.65, 0.08);
    const hub = new THREE.Mesh(hubGeo, hazardBlackMat);
    hub.position.set(mastX + 0.22, ARM_PIVOT_Y, ARM_PIVOT_Z - 0.04);
    cg.add(motorBox, hub);

    // Local -> world helper (matches Group rotation.y = rotY)
    const cosY = Math.cos(c.rotY);
    const sinY = Math.sin(c.rotY);
    const toWorld = (lx: number, ly: number, lz: number) => ({
      wx: c.x + lx * cosY + lz * sinY,
      wy: ly,
      wz: c.z - lx * sinY + lz * cosY,
    });

    const registerArm = (lx: number, length: number, flipped: boolean) => {
      const p = toWorld(lx, ARM_PIVOT_Y, ARM_PIVOT_Z);
      armCrossingIdx.push(idx);
      armPivotX.push(p.wx);
      armPivotY.push(p.wy);
      armPivotZ.push(p.wz);
      // Flipped (right-hand) arms point back across the road; Ry(yaw)·Rz(+θ) still lifts them skyward.
      armYaw.push(c.rotY + (flipped ? Math.PI : 0));
      armLength.push(length);
    };

    if (c.isBoulevard) {
      // Twin meeting arms spanning the 11.4m Grand Boulevard!
      const oppMastX = roadW * 0.5 + 0.45;
      const motorBoxR = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.78, 0.42), hazardYellowMat);
      motorBoxR.position.set(oppMastX - 0.18, 0.65, 0.08);
      const hubR = new THREE.Mesh(hubGeo, hazardBlackMat);
      hubR.position.set(oppMastX - 0.22, ARM_PIVOT_Y, ARM_PIVOT_Z - 0.04);
      cg.add(motorBoxR, hubR);
      registerArm(mastX + 0.22, roadW * 0.5 + 0.2, false);
      registerArm(oppMastX - 0.22, roadW * 0.5 + 0.2, true);
    } else {
      registerArm(mastX + 0.22, roadW + 0.4, false);
      // Opposite forked catch post that the lowered arm rests on
      const catchPost = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.92, 0.14), crossWhiteMat);
      catchPost.position.set(roadW * 0.5 + 0.35, 0.46, ARM_PIVOT_Z);
      cg.add(catchPost);
    }

    staticGroup.add(cg);

    const pL = toWorld(mastX - 0.22, 2.28, 0.18);
    lampDummy.position.set(pL.wx, pL.wy, pL.wz);
    lampDummy.rotation.set(0, 0, 0);
    lampDummy.scale.set(1, 1, 1);
    lampDummy.updateMatrix();
    flashLampsL.setMatrixAt(idx, lampDummy.matrix);
    flashLampsL.setColorAt(idx, lampOffColor);

    const pR = toWorld(mastX + 0.22, 2.28, 0.18);
    lampDummy.position.set(pR.wx, pR.wy, pR.wz);
    lampDummy.updateMatrix();
    flashLampsR.setMatrixAt(idx, lampDummy.matrix);
    flashLampsR.setColorAt(idx, lampOffColor);
  });

  if (flashLampsL.instanceColor) flashLampsL.instanceColor.needsUpdate = true;
  if (flashLampsR.instanceColor) flashLampsR.instanceColor.needsUpdate = true;

  // Batch all static railway geometry into ~6 draw calls!
  batchStaticMeshes(staticGroup, [], {
    ignoreShadowFlags: true,
    bakeVertexColors: true,
  });
  root.add(staticGroup, flashLampsL, flashLampsR);

  // Animated striped boom arms: 24 arms -> 1 InstancedMesh -> 1 draw call.
  // Geometry is pivot-shifted (+0.5 X) so scale.x = arm length and rotation.z = lift angle.
  const boomStripeTex = createBoomStripeTexture();
  const boomGeo = new THREE.BoxGeometry(1, 0.12, 0.09);
  boomGeo.translate(0.5, 0, 0);
  const boomMat = new THREE.MeshStandardMaterial({ map: boomStripeTex, roughness: 0.45, metalness: 0.05 });
  const instBoomArms = new THREE.InstancedMesh(boomGeo, boomMat, armCrossingIdx.length);
  instBoomArms.name = 'FumikiriBoomArms';
  instBoomArms.frustumCulled = false;
  instBoomArms.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(instBoomArms);

  const armDummy = new THREE.Object3D();
  const crossingArmAngle = new Float32Array(crossings.length).fill(CROSSING_ARM_RAISED_RAD);
  const crossingWarnSec = new Float32Array(crossings.length);
  const crossingNear = new Uint8Array(crossings.length);

  const writeBoomMatrices = () => {
    for (let j = 0; j < armCrossingIdx.length; j++) {
      const shown = easeCrossingArmAngle(crossingArmAngle[armCrossingIdx[j]]);
      armDummy.position.set(armPivotX[j], armPivotY[j], armPivotZ[j]);
      armDummy.rotation.set(0, armYaw[j], shown);
      armDummy.scale.set(armLength[j], 1, 1);
      armDummy.updateMatrix();
      instBoomArms.setMatrixAt(j, armDummy.matrix);
    }
    instBoomArms.instanceMatrix.needsUpdate = true;
  };

  // =========================================================================
  // 4. 4 DETAILED 4-CAR TOKYO COMMUTER TRAINS (7 InstancedMeshes = 7 Draw Calls!)
  // =========================================================================
  interface TrainConfig {
    trackHalf: number;
    cornerR: number;
    loopLen: number;
    clockwise: boolean;
    stopDist: number;
    phase: number;
  }

  const trains: TrainConfig[] = [
    // Inner track (clockwise): 2 trains 180° apart (20s headway)
    {
      trackHalf: INNER_TRACK_HALF,
      cornerR: INNER_CORNER_RADIUS,
      loopLen: innerLoopLen,
      clockwise: true,
      stopDist: innerStop.stopDistance,
      phase: 0.0,
    },
    {
      trackHalf: INNER_TRACK_HALF,
      cornerR: INNER_CORNER_RADIUS,
      loopLen: innerLoopLen,
      clockwise: true,
      stopDist: innerStop.stopDistance,
      phase: 0.5,
    },
    // Outer track (counter-clockwise): 2 trains 180° apart, 90° offset from inner (10s station cadence)
    {
      trackHalf: OUTER_TRACK_HALF,
      cornerR: OUTER_CORNER_RADIUS,
      loopLen: outerLoopLen,
      clockwise: false,
      stopDist: outerStop.stopDistance,
      phase: 0.25,
    },
    {
      trackHalf: OUTER_TRACK_HALF,
      cornerR: OUTER_CORNER_RADIUS,
      loopLen: outerLoopLen,
      clockwise: false,
      stopDist: outerStop.stopDistance,
      phase: 0.75,
    },
  ];

  const totalCars = trains.length * CARS_PER_TRAIN; // 16 cars
  const totalMotorCars = trains.length * 2; // cars 1 & 2 carry pantographs
  const totalGangways = trains.length * (CARS_PER_TRAIN - 1); // 12 bellows

  // One shared albedo + emissive atlas (stainless sides, LED headsign cabs, gangway ends, roof)
  const carAtlas = createCommuterCarAtlas(stationPalette);
  const carBodyMat = new THREE.MeshStandardMaterial({
    map: carAtlas.map,
    emissiveMap: carAtlas.emissiveMap,
    emissive: 0xffffff,
    emissiveIntensity: 1.0,
    roughness: 0.42,
    metalness: 0.28,
  });
  const R = CAR_ATLAS_RECTS;
  const leadCarGeo = makeCarBodyGeometry([R.side, R.side, R.roof, R.under, R.frontCab, R.gangway], { rakeFront: true });
  const midCarGeo = makeCarBodyGeometry([R.side, R.side, R.roof, R.under, R.gangway, R.gangway]);
  const tailCarGeo = makeCarBodyGeometry([R.side, R.side, R.roof, R.under, R.gangway, R.rearCab], { rakeRear: true });

  const roofDetailGeo = makeRoofDetailGeometry();
  const roofDetailMat = new THREE.MeshStandardMaterial({ color: 0xc4cad3, roughness: 0.55, metalness: 0.3 });
  const underframeGeo = makeUnderframeGeometry(lowPower ? 7 : 12);
  const underframeMat = new THREE.MeshStandardMaterial({ color: 0x27303b, roughness: 0.75, metalness: 0.35 });
  const cabHardwareGeo = makeCabHardwareGeometry();
  const pantographGeo = makePantographGeometry();
  const pantographMat = new THREE.MeshStandardMaterial({ color: 0x3f4855, roughness: 0.5, metalness: 0.55 });
  const bellowsGeo = new THREE.BoxGeometry(1.7, 1.85, 0.52);
  bellowsGeo.translate(0, CAR_BODY_BOTTOM_Y + 0.98, 0);
  const bellowsMat = new THREE.MeshStandardMaterial({ color: 0x1f1f23, roughness: 0.92, metalness: 0.0 });

  const makeInst = (geo: THREE.BufferGeometry, mat: THREE.Material, count: number, name: string) => {
    const m = new THREE.InstancedMesh(geo, mat, count);
    m.name = name;
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(m);
    return m;
  };
  const instLeadCars = makeInst(leadCarGeo, carBodyMat, trains.length, 'TrainLeadCars');
  const instMidCars = makeInst(midCarGeo, carBodyMat, trains.length * 2, 'TrainMidCars');
  const instTailCars = makeInst(tailCarGeo, carBodyMat, trains.length, 'TrainTailCars');
  const instRoofDetails = makeInst(roofDetailGeo, roofDetailMat, totalCars, 'TrainRoofHVAC');
  const instUnderframes = makeInst(underframeGeo, underframeMat, totalCars, 'TrainBogies');
  const instCabHardware = makeInst(cabHardwareGeo, underframeMat, trains.length * 2, 'TrainCabHardware');
  const instPantographs = makeInst(pantographGeo, pantographMat, totalMotorCars, 'TrainPantographs');
  const instBellows = makeInst(bellowsGeo, bellowsMat, totalGangways, 'TrainGangways');

  // Scratch buffers (zero per-frame allocations)
  const carDummy = new THREE.Object3D();
  const trackScratch: TrackSample = { x: 0, z: 0, yaw: 0 };
  const trainCentersX = new Float32Array(trains.length);
  const trainCentersZ = new Float32Array(trains.length);

  // Lazy spatial Web Audio synthesizer for iconic Japanese fumikiri "kan-kan-kan" bell
  let bellAudioCtx: AudioContext | null = null;
  let lastBellBeat = -1;
  let lastFlashPhase = -1;
  let lastUpdateSec = -1;

  const ringFumikiriBell = (volume: number) => {
    if (volume <= 0.005 || typeof window === 'undefined') return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!bellAudioCtx) bellAudioCtx = new AudioCtx();
      if (bellAudioCtx.state === 'suspended') {
        bellAudioCtx.resume().catch(() => {});
        return;
      }
      const t0 = bellAudioCtx.currentTime;
      const gain = bellAudioCtx.createGain();
      gain.gain.setValueAtTime(Math.min(0.075, volume), t0);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.26);
      gain.connect(bellAudioCtx.destination);

      // Authentic Japanese electronic fumikiri dual-tone (approx 710 Hz + 765 Hz)
      const osc1 = bellAudioCtx.createOscillator();
      const osc2 = bellAudioCtx.createOscillator();
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(710, t0);
      osc2.frequency.setValueAtTime(765, t0);
      osc1.connect(gain);
      osc2.connect(gain);
      osc1.start(t0);
      osc2.start(t0);
      osc1.stop(t0 + 0.27);
      osc2.stop(t0 + 0.27);
    } catch {
      // Ignore browser autoplay restrictions silently
    }
  };

  const update = (nowSec: number, listenerX: number, listenerZ: number, allowAudio: boolean) => {
    // Frame-rate independent dt derived from absolute time. Large gaps (first frame,
    // background tab) snap gates straight to their correct pose instead of animating.
    const rawDt = lastUpdateSec < 0 ? 0 : nowSec - lastUpdateSec;
    const snap = lastUpdateSec < 0 || rawDt < 0 || rawDt > 1.0;
    const dt = snap ? 0 : Math.min(0.1, rawDt);
    lastUpdateSec = nowSec;

    let leadIdx = 0;
    let midIdx = 0;
    let tailIdx = 0;
    let cabHwIdx = 0;
    let carIdx = 0;
    let pantoIdx = 0;
    let gangIdx = 0;
    for (let ti = 0; ti < trains.length; ti++) {
      const tr = trains[ti];
      const motion = computeTrainArcPosition(
        nowSec,
        tr.phase,
        tr.loopLen,
        tr.stopDist,
        TRAIN_CYCLE_SEC,
        TRAIN_DWELL_SEC
      );

      sampleRoundedLoopInto(trackScratch, motion.distance, tr.trackHalf, tr.cornerR, tr.clockwise);
      trainCentersX[ti] = trackScratch.x;
      trainCentersZ[ti] = trackScratch.z;

      for (let ci = 0; ci < CARS_PER_TRAIN; ci++) {
        // Offset each car along the track spline so the 4 cars curve smoothly around corners!
        sampleRoundedLoopInto(
          trackScratch,
          motion.distance + (1.5 - ci) * CAR_SPACING,
          tr.trackHalf,
          tr.cornerR,
          tr.clockwise
        );
        carDummy.position.set(trackScratch.x, 0, trackScratch.z);
        carDummy.rotation.set(0, trackScratch.yaw, 0);
        carDummy.scale.set(1, 1, 1);
        carDummy.updateMatrix();

        if (ci === 0) {
          instLeadCars.setMatrixAt(leadIdx++, carDummy.matrix);
          instCabHardware.setMatrixAt(cabHwIdx++, carDummy.matrix);
        } else if (ci === CARS_PER_TRAIN - 1) {
          instTailCars.setMatrixAt(tailIdx++, carDummy.matrix);
        } else {
          instMidCars.setMatrixAt(midIdx++, carDummy.matrix);
          instPantographs.setMatrixAt(pantoIdx++, carDummy.matrix);
        }
        instRoofDetails.setMatrixAt(carIdx, carDummy.matrix);
        instUnderframes.setMatrixAt(carIdx, carDummy.matrix);
        carIdx++;

        if (ci === CARS_PER_TRAIN - 1) {
          carDummy.rotation.set(0, trackScratch.yaw + Math.PI, 0);
          carDummy.updateMatrix();
          instCabHardware.setMatrixAt(cabHwIdx++, carDummy.matrix);
        }

        // Rubber gangway bellows bridging car ci -> ci+1 (sampled at the exact spline midpoint)
        if (ci < CARS_PER_TRAIN - 1) {
          sampleRoundedLoopInto(
            trackScratch,
            motion.distance + (1.0 - ci) * CAR_SPACING,
            tr.trackHalf,
            tr.cornerR,
            tr.clockwise
          );
          carDummy.position.set(trackScratch.x, 0, trackScratch.z);
          carDummy.rotation.set(0, trackScratch.yaw, 0);
          carDummy.updateMatrix();
          instBellows.setMatrixAt(gangIdx++, carDummy.matrix);
        }
      }
    }

    instLeadCars.instanceMatrix.needsUpdate = true;
    instMidCars.instanceMatrix.needsUpdate = true;
    instTailCars.instanceMatrix.needsUpdate = true;
    instRoofDetails.instanceMatrix.needsUpdate = true;
    instUnderframes.instanceMatrix.needsUpdate = true;
    instCabHardware.instanceMatrix.needsUpdate = true;
    instPantographs.instanceMatrix.needsUpdate = true;
    instBellows.instanceMatrix.needsUpdate = true;

    // Per-crossing train proximity -> warning lamps/bell first, then arms lower after a short delay
    let armsMoved = snap;
    const warnR2 = CROSSING_WARN_RADIUS * CROSSING_WARN_RADIUS;
    for (let i = 0; i < crossings.length; i++) {
      const c = crossings[i];
      let near = 0;
      for (let ti = 0; ti < trains.length; ti++) {
        const dx = trainCentersX[ti] - c.x;
        const dz = trainCentersZ[ti] - c.z;
        if (dx * dx + dz * dz <= warnR2) {
          near = 1;
          break;
        }
      }
      crossingNear[i] = near;
      crossingWarnSec[i] = near ? (snap ? CROSSING_ARM_LOWER_DELAY_SEC : crossingWarnSec[i] + dt) : 0;
      const shouldClose = near === 1 && crossingWarnSec[i] >= CROSSING_ARM_LOWER_DELAY_SEC;

      const prev = crossingArmAngle[i];
      const next = snap
        ? shouldClose
          ? 0
          : CROSSING_ARM_RAISED_RAD
        : stepCrossingArmAngle(prev, shouldClose, dt);
      if (next !== prev) {
        crossingArmAngle[i] = next;
        armsMoved = true;
      }
    }
    // Only re-upload the 24 boom matrices while at least one gate is actually moving
    if (armsMoved) writeBoomMatrices();

    // Update flashing crossing signals at ~2.1 Hz (only push color buffers when phase flips!)
    const flashBeat = Math.floor(nowSec * 2.15);
    const flashPhase = flashBeat & 1;

    if (flashPhase !== lastFlashPhase) {
      lastFlashPhase = flashPhase;
      let nearestActiveDist = Infinity;

      for (let i = 0; i < crossings.length; i++) {
        const c = crossings[i];
        if (crossingNear[i]) {
          flashLampsL.setColorAt(i, flashPhase === 0 ? lampOnColor : lampOffColor);
          flashLampsR.setColorAt(i, flashPhase === 1 ? lampOnColor : lampOffColor);
          const lDist = Math.hypot(listenerX - c.x, listenerZ - c.z);
          if (lDist < nearestActiveDist) nearestActiveDist = lDist;
        } else {
          flashLampsL.setColorAt(i, lampOffColor);
          flashLampsR.setColorAt(i, lampOffColor);
        }
      }

      if (flashLampsL.instanceColor) flashLampsL.instanceColor.needsUpdate = true;
      if (flashLampsR.instanceColor) flashLampsR.instanceColor.needsUpdate = true;

      // Gentle spatial "kan-kan-kan" crossing chime when listener is close to an active crossing
      if (allowAudio && flashBeat !== lastBellBeat && nearestActiveDist < 34) {
        lastBellBeat = flashBeat;
        const atten = Math.max(0, 1 - nearestActiveDist / 34);
        ringFumikiriBell(0.075 * atten * atten);
      }
    }
  };

  // Place trains & gates cleanly at t=0 before first render
  update(0, 0, 0, false);

  const dispose = () => {
    if (bellAudioCtx) {
      bellAudioCtx.close().catch(() => {});
      bellAudioCtx = null;
    }
    carAtlas.map.dispose();
    carAtlas.emissiveMap.dispose();
    boomStripeTex.dispose();
    hubGeo.dispose();
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });
  };

  return { group: root, update, dispose };
}

// =============================================================================
// PROCEDURAL TRAIN & CROSSING ART (CanvasTexture atlases + merged instanced geometry)
// =============================================================================

interface AtlasRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const CAR_ATLAS_W = 1024;
const CAR_ATLAS_H = 768;
const CAR_ATLAS_RECTS = {
  side: { x: 0, y: 0, w: 1024, h: 476 },
  frontCab: { x: 0, y: 488, w: 252, h: 252 },
  rearCab: { x: 256, y: 488, w: 252, h: 252 },
  gangway: { x: 512, y: 488, w: 252, h: 252 },
  roof: { x: 768, y: 488, w: 252, h: 252 },
  under: { x: 8, y: 750, w: 112, h: 12 },
} satisfies Record<string, AtlasRect>;

const CAR_WIDTH = 1.92;
const CAR_BODY_HEIGHT = 1.88;
const CAR_BODY_BOTTOM_Y = 0.70;
const CAR_ROOF_Y = CAR_BODY_BOTTOM_Y + CAR_BODY_HEIGHT; // 2.58
const PANTOGRAPH_Z = 1.75;

const LED_FONT = '"BIZ UDPGothic", "Zen Maru Gothic", "Hiragino Sans", "Noto Sans JP", sans-serif';

function hexToCss(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxW: number, basePx: number, weight = 800) {
  let px = basePx;
  ctx.font = `${weight} ${px}px ${LED_FONT}`;
  while (px > 8 && ctx.measureText(text).width > maxW) {
    px -= 1;
    ctx.font = `${weight} ${px}px ${LED_FONT}`;
  }
}

/** Tinted passenger glass with warm cabin glow, seat backs, hanging straps & a sky reflection. */
function paintPassengerWindow(
  ctx: CanvasRenderingContext2D,
  emi: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  roundRectPath(ctx, x, y, w, h, 7);
  const glass = ctx.createLinearGradient(0, y, 0, y + h);
  glass.addColorStop(0, '#13233a');
  glass.addColorStop(0.55, '#22374f');
  glass.addColorStop(1, '#3a3a33');
  ctx.fillStyle = glass;
  ctx.fill();

  ctx.save();
  roundRectPath(ctx, x, y, w, h, 7);
  ctx.clip();
  // Warm interior ceiling light strip
  ctx.fillStyle = 'rgba(254, 240, 190, 0.32)';
  ctx.fillRect(x, y + 4, w, 6);
  // Hanging straps
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
  ctx.lineWidth = 2;
  for (let sx = x + 12; sx < x + w - 6; sx += 22) {
    ctx.beginPath();
    ctx.moveTo(sx, y + 10);
    ctx.lineTo(sx, y + 26);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sx, y + 31, 5, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Seat backs (line-colour moquette hint is handled by the warm tone)
  ctx.fillStyle = 'rgba(15, 23, 42, 0.6)';
  ctx.fillRect(x, y + h * 0.74, w, h * 0.26);
  // Diagonal sky reflection
  ctx.fillStyle = 'rgba(255, 255, 255, 0.13)';
  ctx.beginPath();
  ctx.moveTo(x + w * 0.15, y);
  ctx.lineTo(x + w * 0.45, y);
  ctx.lineTo(x + w * 0.2, y + h);
  ctx.lineTo(x - w * 0.1, y + h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  roundRectPath(ctx, x, y, w, h, 7);
  ctx.strokeStyle = '#5b6675';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Emissive: soft warm cabin glow so trains read as "lit" even at dusk
  roundRectPath(emi, x + 2, y + 2, w - 4, h - 4, 6);
  emi.fillStyle = '#3d2f18';
  emi.fill();
  emi.fillStyle = '#7a6338';
  emi.fillRect(x + 2, y + 4, w - 4, 6);
}

function paintCarSide(
  ctx: CanvasRenderingContext2D,
  emi: CanvasRenderingContext2D,
  r: AtlasRect,
  palette: StationPalette
): void {
  const W = r.w;
  const H = r.h;
  const accentCss = hexToCss(palette.accentHex);
  ctx.save();
  emi.save();
  ctx.translate(r.x, r.y);
  emi.translate(r.x, r.y);

  // Hitachi A-train smooth brushed aluminum-alloy carbody (no corrugated ribs)
  const alu = ctx.createLinearGradient(0, 0, 0, H);
  alu.addColorStop(0, '#f4f6f9');
  alu.addColorStop(0.38, '#e3e7ed');
  alu.addColorStop(0.54, '#eef1f5');
  alu.addColorStop(1, '#cfd5de');
  ctx.fillStyle = alu;
  ctx.fillRect(0, 0, W, H);

  // Subtle horizontal brushed-aluminum seam lines (clean A-train double-skin extrusion)
  ctx.fillStyle = 'rgba(148,163,184,0.16)';
  ctx.fillRect(0, 40, W, 2);
  ctx.fillRect(0, 224, W, 2);
  ctx.fillRect(0, 444, W, 2);

  // Roof gutter + upper roofline livery stripe
  ctx.fillStyle = '#9aa4b1';
  ctx.fillRect(0, 0, W, 8);
  ctx.fillStyle = '#6b7684';
  ctx.fillRect(0, 8, W, 2);
  ctx.fillStyle = palette.lineColorCss;
  ctx.fillRect(0, 15, W, 15);

  const winTop = 62;
  const winBot = 208;
  // Authentic Tokyo Metro 10000 spec: 4 double sliding doors per side, inset cleanly past the 0.52m cab nose zone
  const doorCenters = [164, 396, 628, 860];
  const doorHalf = 44;
  const doorTop = 44;
  const doorBot = 444;

  // Flush dark window-band backing behind passenger windows (signature modern Tokyo commuter look)
  ctx.fillStyle = '#293548';
  ctx.fillRect(10, winTop - 4, W - 20, winBot - winTop + 8);

  // Passenger windows between the 4 doors (3 wide main bays + 2 end/cab bays)
  const bays: Array<[number, number, boolean]> = [
    [14, 108, false],
    [220, 340, true],
    [452, 572, true],
    [684, 804, true],
    [916, 1010, false],
  ];
  for (const [x0, x1, split] of bays) {
    if (split) {
      const mid = (x0 + x1) * 0.5;
      paintPassengerWindow(ctx, emi, x0, winTop, mid - x0 - 3, winBot - winTop);
      paintPassengerWindow(ctx, emi, mid + 3, winTop, x1 - mid - 3, winBot - winTop);
    } else {
      paintPassengerWindow(ctx, emi, x0, winTop, x1 - x0, winBot - winTop);
    }
  }
  // Priority-seat (優先席) stickers on the end windows
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(18, winBot - 28, 18, 18);
  ctx.fillRect(988, winBot - 28, 18, 18);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(24, winBot - 24, 6, 10);
  ctx.fillRect(994, winBot - 24, 6, 10);

  // 4 Double sliding doors per side
  for (const cx of doorCenters) {
    const doorGrad = ctx.createLinearGradient(cx - doorHalf, 0, cx + doorHalf, 0);
    doorGrad.addColorStop(0, '#d3d9e2');
    doorGrad.addColorStop(0.5, '#e8ecf1');
    doorGrad.addColorStop(1, '#d3d9e2');
    ctx.fillStyle = doorGrad;
    ctx.fillRect(cx - doorHalf, doorTop, doorHalf * 2, doorBot - doorTop);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3;
    ctx.strokeRect(cx - doorHalf, doorTop, doorHalf * 2, doorBot - doorTop);
    // Tall door windows (one per leaf)
    paintPassengerWindow(ctx, emi, cx - doorHalf + 9, 68, doorHalf - 16, 136);
    paintPassengerWindow(ctx, emi, cx + 7, 68, doorHalf - 16, 136);
    // Orange door-open indicator lamp above each doorway
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(cx - 8, doorTop - 10, 16, 6);
    emi.fillStyle = '#6b3d00';
    emi.fillRect(cx - 8, doorTop - 10, 16, 6);
  }

  // Waist livery stripe + accent pinstripe (continuous A-train band)
  ctx.fillStyle = palette.lineColorCss;
  ctx.fillRect(0, 236, W, 42);
  ctx.fillStyle = accentCss;
  ctx.fillRect(0, 278, W, 8);

  // Door seams & leaf edges drawn over the stripe
  for (const cx of doorCenters) {
    ctx.fillStyle = '#334155';
    ctx.fillRect(cx - 1.5, doorTop, 3, doorBot - doorTop);
    ctx.strokeStyle = 'rgba(71,85,105,0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - doorHalf + 2, doorTop + 2, doorHalf * 2 - 4, doorBot - doorTop - 4);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(cx - doorHalf, doorBot - 6, doorHalf * 2, 6);
  }

  // Line-code roundel badge + Japanese line name in center & side panels
  for (const bx of [256, 512, 768]) {
    roundRectPath(ctx, bx - 40, 318, 80, 42, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = palette.lineColorCss;
    ctx.stroke();
    ctx.fillStyle = palette.lineColorCss;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    fitText(ctx, palette.lineCode, 66, 26, 900);
    ctx.fillText(palette.lineCode, bx, 339);
    if (bx === 512) {
      ctx.fillStyle = '#475569';
      fitText(ctx, palette.lineNameJa, 140, 20, 700);
      ctx.fillText(palette.lineNameJa, bx, 388);
    }
  }

  // Dark underfloor skirt
  ctx.fillStyle = '#475569';
  ctx.fillRect(0, 452, W, H - 452);
  ctx.fillStyle = '#9ca3af';
  ctx.fillRect(0, 450, W, 2);

  ctx.restore();
  emi.restore();
}

function paintCabFace(
  ctx: CanvasRenderingContext2D,
  emi: CanvasRenderingContext2D,
  r: AtlasRect,
  palette: StationPalette,
  isFront: boolean
): void {
  const W = r.w;
  const H = r.h;
  const accentCss = hexToCss(palette.accentHex);
  ctx.save();
  emi.save();
  ctx.translate(r.x, r.y);
  emi.translate(r.x, r.y);

  // Smooth Tokyo Metro 10000 aluminum nose shell
  const alu = ctx.createLinearGradient(0, 0, 0, H);
  alu.addColorStop(0, '#eef1f6');
  alu.addColorStop(0.5, '#dde2ea');
  alu.addColorStop(1, '#c3cad4');
  ctx.fillStyle = alu;
  ctx.fillRect(0, 0, W, H);

  // Sweeping curved black wraparound cab mask (10000-series signature rounded brow)
  const mask = ctx.createLinearGradient(0, 0, 0, 168);
  mask.addColorStop(0, '#1e293b');
  mask.addColorStop(1, '#050b16');
  ctx.fillStyle = mask;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(W, 0);
  ctx.lineTo(W, 138);
  ctx.quadraticCurveTo(W * 0.5, 174, 0, 138);
  ctx.closePath();
  ctx.fill();

  // Full-colour LED destination headsign: [lineCode] 田園都市線
  ctx.fillStyle = '#050505';
  ctx.fillRect(42, 10, W - 84, 28);
  emi.fillStyle = '#000000';
  emi.fillRect(42, 10, W - 84, 28);
  for (const target of [ctx, emi]) {
    target.fillStyle = palette.lineColorCss;
    target.fillRect(45, 13, 36, 22);
    target.fillStyle = '#ffffff';
    target.textAlign = 'center';
    target.textBaseline = 'middle';
    fitText(target, palette.lineCode, 32, 17, 900);
    target.fillText(palette.lineCode, 63, 25);
    target.fillStyle = '#ffb02e';
    fitText(target, palette.lineNameJa, W - 134, 18, 800);
    target.fillText(palette.lineNameJa, (86 + W - 45) * 0.5, 25);
  }

  // Wraparound panoramic windshield + offset Tokyo Metro emergency escape door on right
  roundRectPath(ctx, 14, 44, W - 28, 92, 18);
  const glass = ctx.createLinearGradient(0, 44, 0, 136);
  glass.addColorStop(0, '#1c314d');
  glass.addColorStop(1, '#09111e');
  ctx.fillStyle = glass;
  ctx.fill();

  ctx.save();
  roundRectPath(ctx, 14, 44, W - 28, 92, 18);
  ctx.clip();
  // Diagonal glass reflection
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.moveTo(34, 44);
  ctx.lineTo(104, 44);
  ctx.lineTo(54, 136);
  ctx.lineTo(-16, 136);
  ctx.closePath();
  ctx.fill();
  // Driver console silhouette
  ctx.fillStyle = 'rgba(2,6,23,0.75)';
  ctx.fillRect(14, 116, W - 28, 22);
  ctx.restore();

  // Signature Tokyo Metro 10000 offset front emergency exit door outline + center pillar
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  roundRectPath(ctx, W * 0.58, 44, 62, 168, 6);
  ctx.stroke();

  // Wipers
  ctx.strokeStyle = '#0b0f17';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(64, 132);
  ctx.lineTo(44, 92);
  ctx.moveTo(W - 64, 132);
  ctx.lineTo(W - 84, 92);
  ctx.stroke();
  emi.fillStyle = '#0a1018';
  roundRectPath(emi, 14, 44, W - 28, 70, 14);
  emi.fill();

  // Curved 10000-series "smile" livery band wrapping beneath the windshield
  ctx.strokeStyle = palette.lineColorCss;
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-4, 152);
  ctx.quadraticCurveTo(W * 0.5, 190, W + 4, 152);
  ctx.stroke();

  ctx.strokeStyle = accentCss;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-4, 162);
  ctx.quadraticCurveTo(W * 0.5, 200, W + 4, 162);
  ctx.stroke();

  // Round 10000-series recessed twin headlights / taillights in curved cheek housings
  const clusters = [38, W - 38];
  for (const cx of clusters) {
    const cy = 204;
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 24, 15, cx < W * 0.5 ? -0.15 : 0.15, 0, Math.PI * 2);
    ctx.fill();

    // Outer round headlamp + inner round tail lamp
    const headX = cx < W * 0.5 ? cx - 7 : cx + 7;
    const tailX = cx < W * 0.5 ? cx + 10 : cx - 10;

    ctx.fillStyle = isFront ? '#fffbeb' : '#4b5563';
    ctx.beginPath();
    ctx.arc(headX, cy, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isFront ? '#451212' : '#ff3b30';
    ctx.beginPath();
    ctx.arc(tailX, cy, 6.5, 0, Math.PI * 2);
    ctx.fill();

    if (isFront) {
      emi.fillStyle = '#fff5d4';
      emi.beginPath();
      emi.arc(headX, cy, 10.5, 0, Math.PI * 2);
      emi.fill();
    } else {
      emi.fillStyle = '#ff2a1a';
      emi.beginPath();
      emi.arc(tailX, cy, 8, 0, Math.PI * 2);
      emi.fill();
    }
  }

  // Front lower skirt / anti-climber + coupler
  ctx.fillStyle = '#374151';
  ctx.fillRect(0, 232, W, H - 232);
  ctx.fillStyle = '#9ca3af';
  ctx.fillRect(0, 230, W, 2);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(W * 0.5 - 20, 228, 40, 22);

  ctx.restore();
  emi.restore();
}

function paintGangwayEnd(ctx: CanvasRenderingContext2D, r: AtlasRect, palette: StationPalette): void {
  const W = r.w;
  const H = r.h;
  ctx.save();
  ctx.translate(r.x, r.y);
  const steel = ctx.createLinearGradient(0, 0, W, 0);
  steel.addColorStop(0, '#c9cfd6');
  steel.addColorStop(0.5, '#e5e8ec');
  steel.addColorStop(1, '#c9cfd6');
  ctx.fillStyle = steel;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = palette.lineColorCss;
  ctx.fillRect(0, 8, W, 8);
  ctx.fillRect(0, 126, W, 23);
  // End door with window
  ctx.fillStyle = '#b8c0ca';
  ctx.fillRect(86, 28, 80, 210);
  ctx.strokeStyle = '#6b7280';
  ctx.lineWidth = 3;
  ctx.strokeRect(86, 28, 80, 210);
  ctx.fillStyle = '#1b2a3e';
  ctx.fillRect(98, 46, 56, 70);
  ctx.fillStyle = '#4b5563';
  ctx.fillRect(0, 232, W, H - 232);
  ctx.restore();
}

function paintRoofAndUnder(ctx: CanvasRenderingContext2D, roof: AtlasRect, under: AtlasRect): void {
  ctx.fillStyle = '#a3abb5';
  ctx.fillRect(roof.x, roof.y, roof.w, roof.h);
  // Longitudinal roof ribs (v axis runs along the car length on the +Y face)
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.18)' : 'rgba(71,85,105,0.18)';
    ctx.fillRect(roof.x + 10 + i * 20, roof.y, 6, roof.h);
  }
  // Anti-slip walkway
  ctx.fillStyle = '#6b7280';
  ctx.fillRect(roof.x + roof.w * 0.5 - 14, roof.y, 28, roof.h);
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(under.x, under.y, under.w, under.h);
}

/** Shared albedo + emissive atlas for every commuter car (1 material, 3 instanced geometries). */
function createCommuterCarAtlas(palette: StationPalette): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = CAR_ATLAS_W;
  albedoCanvas.height = CAR_ATLAS_H;
  const emiCanvas = document.createElement('canvas');
  emiCanvas.width = CAR_ATLAS_W;
  emiCanvas.height = CAR_ATLAS_H;
  const ctx = albedoCanvas.getContext('2d');
  const emi = emiCanvas.getContext('2d');

  if (ctx && emi) {
    ctx.fillStyle = '#c8ced6';
    ctx.fillRect(0, 0, CAR_ATLAS_W, CAR_ATLAS_H);
    emi.fillStyle = '#000000';
    emi.fillRect(0, 0, CAR_ATLAS_W, CAR_ATLAS_H);
    const R = CAR_ATLAS_RECTS;
    paintCarSide(ctx, emi, R.side, palette);
    paintCabFace(ctx, emi, R.frontCab, palette, true);
    paintCabFace(ctx, emi, R.rearCab, palette, false);
    paintGangwayEnd(ctx, R.gangway, palette);
    paintRoofAndUnder(ctx, R.roof, R.under);
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const emissiveMap = new THREE.CanvasTexture(emiCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
}

/**
 * Contoured Japanese commuter car body (subdivided BoxGeometry with wide-body side curve,
 * tapered roof cantrails, lower skirt tuck-in, and aerodynamic raked cab nose on lead/tail ends).
 * All 6 faces are UV-remapped into the shared car atlas; groups cleared -> 1 draw call per InstancedMesh.
 */
function makeCarBodyGeometry(
  faces: AtlasRect[],
  options?: { rakeFront?: boolean; rakeRear?: boolean }
): THREE.BoxGeometry {
  const rakeFront = Boolean(options?.rakeFront);
  const rakeRear = Boolean(options?.rakeRear);
  const geo = new THREE.BoxGeometry(CAR_WIDTH, CAR_BODY_HEIGHT, CAR_LENGTH, 4, 5, 12);
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const index = geo.getIndex();

  if (index) {
    const remapped = new Uint8Array(pos.count);
    for (const grp of geo.groups) {
      const f = grp.materialIndex ?? 0;
      const r = faces[f];
      const u0 = r.x / CAR_ATLAS_W;
      const u1 = (r.x + r.w) / CAR_ATLAS_W;
      const vTop = 1 - r.y / CAR_ATLAS_H;
      const vBot = 1 - (r.y + r.h) / CAR_ATLAS_H;
      for (let k = grp.start; k < grp.start + grp.count; k++) {
        const vi = index.getX(k);
        if (remapped[vi]) continue;
        remapped[vi] = 1;
        uv.setXY(vi, u0 + uv.getX(vi) * (u1 - u0), vBot + uv.getY(vi) * (vTop - vBot));
      }
    }
  }
  uv.needsUpdate = true;

  // Sculpt Hitachi A-train wide-body cross-section + rounded 10000-series bullet cab nose
  const halfH = CAR_BODY_HEIGHT * 0.5;
  const halfL = CAR_LENGTH * 0.5;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);
    const ny = y / halfH; // -1 (bottom) .. +1 (roof)

    let widthScale = 1.0;
    if (ny > 0.22) {
      const u = (ny - 0.22) / 0.78;
      widthScale -= 0.10 * u * u;
    } else if (ny < -0.35) {
      const u = (-0.35 - ny) / 0.65;
      widthScale -= 0.06 * u * u;
    }
    x *= widthScale;

    const atFront = rakeFront && z > halfL - 0.05;
    const atRear = rakeRear && z < -halfL + 0.05;
    if (atFront || atRear) {
      const zSign = atFront ? 1 : -1;
      // Smoothly rounded bullet nose: forward-curved prow at waist, raked panoramic windshield above
      let dz = 0;
      if (ny > -0.18) {
        const u = (ny + 0.18) / 1.18;
        dz = 0.22 * (1 - u) - 0.34 * u * u;
      } else {
        const u = (-0.18 - ny) / 0.82;
        dz = 0.22 * (1 - 0.55 * u);
      }
      // Generous horizontal bullet curvature across the 4-segment front face
      const nx = Math.abs(x) / (CAR_WIDTH * 0.5);
      dz -= 0.20 * nx * nx;
      z += zSign * dz;
      x *= 1 - 0.065 * Math.max(0, ny);
    }

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.clearGroups();
  geo.translate(0, CAR_BODY_BOTTOM_Y + halfH, 0);
  geo.computeVertexNormals();
  return geo;
}

const _partPos = new THREE.Vector3();
const _partQuat = new THREE.Quaternion();
const _partEuler = new THREE.Euler();
const _partScale = new THREE.Vector3(1, 1, 1);
const _partMat = new THREE.Matrix4();

function placePart(
  geo: THREE.BufferGeometry,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0
): THREE.BufferGeometry {
  _partPos.set(x, y, z);
  _partQuat.setFromEuler(_partEuler.set(rx, ry, rz));
  _partMat.compose(_partPos, _partQuat, _partScale);
  geo.applyMatrix4(_partMat);
  return geo;
}

function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = parts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p;
    if (g !== p) p.dispose();
    return g;
  });
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  return merged ?? new THREE.BoxGeometry(0.01, 0.01, 0.01);
}

/** Box strut between two points in the car's YZ plane (pantograph arms). */
function strutYZ(y0: number, z0: number, y1: number, z1: number, x: number, thick: number): THREE.BufferGeometry {
  const dy = y1 - y0;
  const dz = z1 - z0;
  const len = Math.hypot(dy, dz);
  const geo = new THREE.BoxGeometry(thick, thick, len);
  return placePart(geo, x, (y0 + y1) * 0.5, (z0 + z1) * 0.5, -Math.atan2(dy, dz), 0, 0);
}

/** Arched barrel-vault roof shell + sleek low-profile integrated Tokyo Metro 10000 HVAC cowling. */
function makeRoofDetailGeometry(): THREE.BufferGeometry {
  const y = CAR_ROOF_Y;
  const roofCrown = new THREE.CylinderGeometry(0.86, 0.86, CAR_LENGTH - 0.68, 14, 1, false, -Math.PI * 0.5, Math.PI);
  roofCrown.rotateX(Math.PI / 2);
  roofCrown.scale(1.0, 0.16, 1.0);
  placePart(roofCrown, 0, y - 0.01, 0);

  // Flush low-profile A-train integrated HVAC shroud with tapered aerodynamic end cowls
  const hvacMain = placePart(new THREE.BoxGeometry(1.12, 0.16, 2.05), 0, y + 0.17, -0.45);
  const hvacCowlF = placePart(new THREE.BoxGeometry(1.04, 0.12, 0.36), 0, y + 0.14, 0.72, 0.32, 0, 0);
  const hvacCowlR = placePart(new THREE.BoxGeometry(1.04, 0.12, 0.36), 0, y + 0.14, -1.62, -0.32, 0, 0);

  return mergeParts([
    roofCrown,
    hvacMain,
    hvacCowlF,
    hvacCowlR,
    // Twin flush condenser fan grilles
    placePart(new THREE.CylinderGeometry(0.24, 0.25, 0.035, 12), 0, y + 0.26, -0.98),
    placePart(new THREE.CylinderGeometry(0.24, 0.25, 0.035, 12), 0, y + 0.26, 0.08),
    // Longitudinal roof rain gutters
    placePart(new THREE.BoxGeometry(0.05, 0.05, CAR_LENGTH - 0.70), -0.84, y + 0.03, 0),
    placePart(new THREE.BoxGeometry(0.05, 0.05, CAR_LENGTH - 0.70), 0.84, y + 0.03, 0),
    // Roof radio / Wi-Fi fin antenna
    placePart(new THREE.BoxGeometry(0.05, 0.14, 0.22), 0, y + 0.17, 2.25),
  ]);
}

/** 3D Cab front/rear hardware: angled V-skirt (cowcatcher), Shibata coupler & dark roof brow visor. */
function makeCabHardwareGeometry(): THREE.BufferGeometry {
  const zFront = CAR_LENGTH * 0.5;
  return mergeParts([
    placePart(new THREE.BoxGeometry(0.92, 0.28, 0.12), -0.40, 0.48, zFront + 0.04, 0, -0.24, 0),
    placePart(new THREE.BoxGeometry(0.92, 0.28, 0.12), 0.40, 0.48, zFront + 0.04, 0, 0.24, 0),
    placePart(new THREE.BoxGeometry(0.22, 0.15, 0.34), 0, 0.55, zFront + 0.20),
    placePart(new THREE.BoxGeometry(0.30, 0.13, 0.12), 0, 0.55, zFront + 0.36),
    placePart(new THREE.BoxGeometry(0.16, 0.08, 0.12), 0, 0.44, zFront + 0.32),
    placePart(new THREE.BoxGeometry(1.56, 0.06, 0.18), 0, CAR_ROOF_Y + 0.01, zFront - 0.34, 0.18, 0, 0),
  ]);
}

/** Two bolsterless bogies (frames, side frames, 8 wheels) + underfloor VVVF inverter/HVAC boxes. */
function makeUnderframeGeometry(wheelSegs: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const wheelR = 0.25;
  const wheelY = 0.275 + wheelR;
  for (const bz of [-2.15, 2.15]) {
    parts.push(placePart(new THREE.BoxGeometry(1.36, 0.18, 1.32), 0, 0.58, bz));
    for (const sx of [-0.66, 0.66]) {
      parts.push(placePart(new THREE.BoxGeometry(0.11, 0.24, 1.50), sx, 0.52, bz));
    }
    for (const wz of [-0.46, 0.46]) {
      for (const wx of [-0.56, 0.56]) {
        parts.push(
          placePart(new THREE.CylinderGeometry(wheelR, wheelR, 0.1, wheelSegs), wx, wheelY, bz + wz, 0, 0, Math.PI / 2)
        );
      }
    }
  }
  parts.push(placePart(new THREE.BoxGeometry(1.56, 0.32, 2.45), 0, CAR_BODY_BOTTOM_Y - 0.16, 0));
  return mergeParts(parts);
}

/** Single-arm pantograph (insulators, base frame, twin lower arms, upper arm, collector bow + horns). */
function makePantographGeometry(): THREE.BufferGeometry {
  const y = CAR_ROOF_Y;
  const P = PANTOGRAPH_Z;
  const parts: THREE.BufferGeometry[] = [];
  for (const ix of [-0.4, 0.4]) {
    for (const iz of [-0.3, 0.3]) {
      parts.push(placePart(new THREE.CylinderGeometry(0.05, 0.06, 0.16, 6), ix, y + 0.17, P + iz));
    }
  }
  parts.push(placePart(new THREE.BoxGeometry(1.0, 0.06, 0.78), 0, y + 0.28, P));
  const hingeY = y + 0.33;
  const kneeY = y + 0.78;
  const headY = CONTACT_WIRE_Y - 0.06;
  parts.push(strutYZ(hingeY, P - 0.42, kneeY, P + 0.38, -0.16, 0.06));
  parts.push(strutYZ(hingeY, P - 0.42, kneeY, P + 0.38, 0.16, 0.06));
  parts.push(strutYZ(kneeY, P + 0.38, headY, P - 0.18, 0, 0.055));
  parts.push(placePart(new THREE.BoxGeometry(1.5, 0.05, 0.1), 0, headY + 0.03, P - 0.18));
  parts.push(placePart(new THREE.BoxGeometry(0.32, 0.04, 0.06), -0.88, headY - 0.02, P - 0.18, 0, 0, 0.5));
  parts.push(placePart(new THREE.BoxGeometry(0.32, 0.04, 0.06), 0.88, headY - 0.02, P - 0.18, 0, 0, -0.5));
  return mergeParts(parts);
}

/** Diagonal yellow/black hazard stripes for the animated boom arms. */
function createBoomStripeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, 512, 32);
    ctx.fillStyle = '#18181b';
    const period = 56;
    for (let x = -64; x < 512 + 64; x += period) {
      ctx.beginPath();
      ctx.moveTo(x, 32);
      ctx.lineTo(x + 28, 32);
      ctx.lineTo(x + 28 + 26, 0);
      ctx.lineTo(x + 26, 0);
      ctx.closePath();
      ctx.fill();
    }
    // Faint top highlight for a rounded-tube feel
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(0, 3, 512, 4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// =============================================================================
// STANDALONE SHOWCASE BUILDERS (Used by the 3D Asset Catalogue — 100% shared art)
// =============================================================================

export interface TrainShowcaseHandle {
  group: THREE.Group;
  dispose: () => void;
}

/**
 * Builds a centered, standalone Tokyo commuter train (1 lead car or full 4-car consist)
 * on a short ballast/rail/contact-wire plinth using the exact textures & geometry of
 * the live perimeter railway.
 */
export function buildCommuterTrainShowcase(
  paletteKey: string = 'den_en_toshi',
  options?: { cars?: 1 | 4; includeTrackAndWire?: boolean }
): TrainShowcaseHandle {
  const palette = STATION_PALETTES[paletteKey] ?? STATION_PALETTES.den_en_toshi;
  const cars = options?.cars ?? 4;
  const includeTrackAndWire = options?.includeTrackAndWire !== false;
  const root = new THREE.Group();
  root.name = `CommuterTrainShowcase_${palette.id}_${cars}car`;

  const carAtlas = createCommuterCarAtlas(palette);
  const carBodyMat = new THREE.MeshStandardMaterial({
    map: carAtlas.map,
    emissiveMap: carAtlas.emissiveMap,
    emissive: 0xffffff,
    emissiveIntensity: 1.0,
    roughness: 0.42,
    metalness: 0.28,
  });
  const roofDetailMat = new THREE.MeshStandardMaterial({ color: 0xc4cad3, roughness: 0.55, metalness: 0.3 });
  const underframeMat = new THREE.MeshStandardMaterial({ color: 0x27303b, roughness: 0.75, metalness: 0.35 });
  const pantographMat = new THREE.MeshStandardMaterial({ color: 0x3f4855, roughness: 0.5, metalness: 0.55 });
  const bellowsMat = new THREE.MeshStandardMaterial({ color: 0x1f1f23, roughness: 0.92, metalness: 0.0 });

  const R = CAR_ATLAS_RECTS;
  const leadGeo = makeCarBodyGeometry(
    [R.side, R.side, R.roof, R.under, R.frontCab, cars === 1 ? R.rearCab : R.gangway],
    { rakeFront: true, rakeRear: cars === 1 }
  );
  const midGeo = makeCarBodyGeometry([R.side, R.side, R.roof, R.under, R.gangway, R.gangway]);
  const tailGeo = makeCarBodyGeometry(
    [R.side, R.side, R.roof, R.under, R.gangway, R.rearCab],
    { rakeRear: true }
  );
  const roofGeo = makeRoofDetailGeometry();
  const underGeo = makeUnderframeGeometry(12);
  const cabHwGeo = makeCabHardwareGeometry();
  const pantoGeo = makePantographGeometry();
  const bellowsGeo = new THREE.BoxGeometry(1.7, 1.85, 0.52);
  bellowsGeo.translate(0, CAR_BODY_BOTTOM_Y + 0.98, 0);

  for (let ci = 0; ci < cars; ci++) {
    const zOff = cars === 1 ? 0 : (1.5 - ci) * CAR_SPACING;
    const carGroup = new THREE.Group();
    carGroup.position.set(0, 0, zOff);

    const bodyGeo = ci === 0 ? leadGeo : ci === cars - 1 ? tailGeo : midGeo;
    carGroup.add(new THREE.Mesh(bodyGeo, carBodyMat));
    carGroup.add(new THREE.Mesh(roofGeo, roofDetailMat));
    carGroup.add(new THREE.Mesh(underGeo, underframeMat));
    if (ci === 0) {
      carGroup.add(new THREE.Mesh(cabHwGeo, underframeMat));
    }
    if (ci === cars - 1) {
      const rearHw = new THREE.Mesh(cabHwGeo, underframeMat);
      rearHw.rotation.y = Math.PI;
      carGroup.add(rearHw);
    }
    if (cars === 1 || (ci > 0 && ci < cars - 1)) {
      carGroup.add(new THREE.Mesh(pantoGeo, pantographMat));
    }
    root.add(carGroup);

    if (ci < cars - 1) {
      const bellows = new THREE.Mesh(bellowsGeo, bellowsMat);
      bellows.position.set(0, 0, (1.0 - ci) * CAR_SPACING);
      root.add(bellows);
    }
  }

  if (includeTrackAndWire) {
    const span = cars === 1 ? 7.6 : cars * CAR_SPACING + 4.0;
    const ballastMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.95, metalness: 0.02 });
    const tieMat = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.9, metalness: 0.05 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.78 });
    const catenaryMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.55, metalness: 0.45 });

    const ballast = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, span), ballastMat);
    ballast.position.set(0, 0.05, 0);
    root.add(ballast);

    const tieGeo = new THREE.BoxGeometry(1.95, 0.07, 0.24);
    for (let z = -span * 0.46; z <= span * 0.46; z += 1.05) {
      const tie = new THREE.Mesh(tieGeo, tieMat);
      tie.position.set(0, 0.13, z);
      root.add(tie);
    }
    const railGeo = new THREE.BoxGeometry(0.09, 0.13, span);
    for (const gx of [-0.56, 0.56]) {
      const rail = new THREE.Mesh(railGeo, railMat);
      rail.position.set(gx, 0.21, 0);
      root.add(rail);
    }
    // Overhead contact wire + end portal frame
    const wire = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, span), catenaryMat);
    wire.position.set(0, CONTACT_WIRE_Y, 0);
    root.add(wire);

    const postGeo = new THREE.BoxGeometry(0.16, 5.0, 0.16);
    const beamGeo = new THREE.BoxGeometry(3.8, 0.16, 0.16);
    for (const pz of [-span * 0.45, span * 0.45]) {
      const pL = new THREE.Mesh(postGeo, catenaryMat);
      pL.position.set(-1.85, 2.5, pz);
      const pR = new THREE.Mesh(postGeo, catenaryMat);
      pR.position.set(1.85, 2.5, pz);
      const bm = new THREE.Mesh(beamGeo, catenaryMat);
      bm.position.set(0, 4.95, pz);
      root.add(pL, pR, bm);
    }
  }

  const dispose = () => {
    carAtlas.map.dispose();
    carAtlas.emissiveMap.dispose();
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        if (m.geometry) geos.add(m.geometry);
        if (Array.isArray(m.material)) m.material.forEach((mm) => mats.add(mm));
        else if (m.material) mats.add(m.material);
      }
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  };

  return { group: root, dispose };
}

export type CrossingShowcaseGateMode = 'AUTO' | 'CLOSED' | 'OPEN';

export interface FumikiriShowcaseHandle {
  group: THREE.Group;
  setMode: (mode: CrossingShowcaseGateMode) => void;
  update: (dt: number, elapsedSec: number) => void;
  dispose: () => void;
}

/**
 * Builds a standalone animated Japanese fumikiri level crossing (side street or twin-arm
 * Grand Boulevard) with flashing lamps and smooth arm raising/lowering for the 3D Asset Catalogue.
 */
export function buildFumikiriCrossingShowcase(
  options?: { isBoulevard?: boolean }
): FumikiriShowcaseHandle {
  const isBoulevard = Boolean(options?.isBoulevard);
  const root = new THREE.Group();
  root.name = isBoulevard ? 'FumikiriShowcase_Boulevard' : 'FumikiriShowcase_SideStreet';

  const roadW = isBoulevard ? 11.4 : 5.8;
  const mastX = -roadW * 0.5 - 0.45;
  const ARM_PIVOT_Y = 0.98;
  const ARM_PIVOT_Z = 0.32;

  const deckWoodMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.88 });
  const ballastMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.95 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.78 });
  const hazardYellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });
  const hazardBlackMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.5 });
  const crossWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
  const boomStripeTex = createBoomStripeTexture();
  const boomMat = new THREE.MeshStandardMaterial({ map: boomStripeTex, roughness: 0.45, metalness: 0.05 });

  // Track bed + crossing deck + double rails behind the gate
  const spanX = roadW + 5.0;
  const ballast = new THREE.Mesh(new THREE.BoxGeometry(spanX, 0.14, 6.8), ballastMat);
  ballast.position.set(0, 0.05, -4.4);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(roadW + 0.8, 0.15, 7.2), deckWoodMat);
  deck.position.set(0, 0.11, -4.4);
  root.add(ballast, deck);

  const railGeo = new THREE.BoxGeometry(spanX, 0.13, 0.09);
  for (const tz of [-2.8, -6.0]) {
    for (const gz of [-0.56, 0.56]) {
      const rail = new THREE.Mesh(railGeo, railMat);
      rail.position.set(0, 0.2, tz + gz);
      root.add(rail);
    }
  }

  // Striped yellow-black main mast
  const bandGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.46, 10);
  for (let s = 0; s < 7; s++) {
    const band = new THREE.Mesh(bandGeo, s % 2 === 0 ? hazardYellowMat : hazardBlackMat);
    band.position.set(mastX, 0.23 + s * 0.46, 0);
    root.add(band);
  }

  // X Crossbuck
  const xb1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.15, 0.05), hazardYellowMat);
  xb1.position.set(mastX, 3.0, 0.1);
  xb1.rotation.z = Math.PI / 4;
  const xb2 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.15, 0.05), hazardYellowMat);
  xb2.position.set(mastX, 3.0, 0.11);
  xb2.rotation.z = -Math.PI / 4;
  const xbTrim1 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.155, 0.058), hazardBlackMat);
  xbTrim1.position.set(mastX, 3.0, 0.105);
  xbTrim1.rotation.z = Math.PI / 4;
  const xbTrim2 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.155, 0.058), hazardBlackMat);
  xbTrim2.position.set(mastX, 3.0, 0.115);
  xbTrim2.rotation.z = -Math.PI / 4;
  const lampBack = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.34, 0.08), hazardBlackMat);
  lampBack.position.set(mastX, 2.28, 0.09);
  root.add(xb1, xb2, xbTrim1, xbTrim2, lampBack);

  // Twin red flashing lamps
  const lampGeo = new THREE.SphereGeometry(0.14, 12, 8);
  const lampMatL = new THREE.MeshBasicMaterial({ color: 0x3a0a0a });
  const lampMatR = new THREE.MeshBasicMaterial({ color: 0x3a0a0a });
  const lampL = new THREE.Mesh(lampGeo, lampMatL);
  lampL.position.set(mastX - 0.22, 2.28, 0.18);
  const lampR = new THREE.Mesh(lampGeo, lampMatR);
  lampR.position.set(mastX + 0.22, 2.28, 0.18);
  root.add(lampL, lampR);

  // Motor housing(s) + hinged boom arm(s)
  const motorGeo = new THREE.BoxGeometry(0.46, 0.78, 0.42);
  const hubGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.1, 10);
  hubGeo.rotateX(Math.PI / 2);
  const motorL = new THREE.Mesh(motorGeo, hazardYellowMat);
  motorL.position.set(mastX + 0.18, 0.65, 0.08);
  const hubL = new THREE.Mesh(hubGeo, hazardBlackMat);
  hubL.position.set(mastX + 0.22, ARM_PIVOT_Y, ARM_PIVOT_Z - 0.04);
  root.add(motorL, hubL);

  const armPivots: THREE.Group[] = [];
  const createArmPivot = (px: number, length: number, flipped: boolean) => {
    const pivot = new THREE.Group();
    pivot.position.set(px, ARM_PIVOT_Y, ARM_PIVOT_Z);
    if (flipped) pivot.rotation.y = Math.PI;
    const armGeo = new THREE.BoxGeometry(length, 0.12, 0.09);
    armGeo.translate(length * 0.5, 0, 0);
    const armMesh = new THREE.Mesh(armGeo, boomMat);
    pivot.add(armMesh);
    root.add(pivot);
    armPivots.push(pivot);
  };

  if (isBoulevard) {
    const oppMastX = roadW * 0.5 + 0.45;
    const motorR = new THREE.Mesh(motorGeo, hazardYellowMat);
    motorR.position.set(oppMastX - 0.18, 0.65, 0.08);
    const hubR = new THREE.Mesh(hubGeo, hazardBlackMat);
    hubR.position.set(oppMastX - 0.22, ARM_PIVOT_Y, ARM_PIVOT_Z - 0.04);
    root.add(motorR, hubR);
    createArmPivot(mastX + 0.22, roadW * 0.5 + 0.2, false);
    createArmPivot(oppMastX - 0.22, roadW * 0.5 + 0.2, true);
  } else {
    createArmPivot(mastX + 0.22, roadW + 0.4, false);
    const catchPost = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.92, 0.14), crossWhiteMat);
    catchPost.position.set(roadW * 0.5 + 0.35, 0.46, ARM_PIVOT_Z);
    root.add(catchPost);
  }

  // Shift whole showcase forward by +2.0 so deck & gate sit balanced around origin
  root.position.set(0, 0, 2.0);

  let mode: CrossingShowcaseGateMode = 'AUTO';
  let armAngle = CROSSING_ARM_RAISED_RAD;

  const update = (dt: number, elapsedSec: number) => {
    const autoCycle = elapsedSec % 8.0;
    const warningActive = mode === 'CLOSED' || (mode === 'AUTO' && autoCycle < 4.8);
    const shouldClose = mode === 'CLOSED' || (mode === 'AUTO' && autoCycle >= 0.8 && autoCycle < 4.8);

    armAngle = stepCrossingArmAngle(armAngle, shouldClose, dt);
    const eased = easeCrossingArmAngle(armAngle);
    for (const p of armPivots) {
      p.rotation.z = eased;
    }

    if (warningActive) {
      const phase = Math.floor(elapsedSec * 2.15) & 1;
      lampMatL.color.setHex(phase === 0 ? 0xff1f1f : 0x3a0a0a);
      lampMatR.color.setHex(phase === 1 ? 0xff1f1f : 0x3a0a0a);
    } else {
      lampMatL.color.setHex(0x3a0a0a);
      lampMatR.color.setHex(0x3a0a0a);
    }
  };

  const dispose = () => {
    boomStripeTex.dispose();
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        if (m.geometry) geos.add(m.geometry);
        if (Array.isArray(m.material)) m.material.forEach((mm) => mats.add(mm));
        else if (m.material) mats.add(m.material);
      }
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  };

  return {
    group: root,
    setMode: (next) => {
      mode = next;
    },
    update,
    dispose,
  };
}

