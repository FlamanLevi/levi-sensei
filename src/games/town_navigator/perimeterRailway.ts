import * as THREE from 'three';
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
const CAR_LENGTH = 4.6;
const CAR_SPACING = 4.95;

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

  return { x, z, yaw: Math.atan2(tx, tz) };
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

  const clampStraight = (v: number) => Math.max(-C + 10, Math.min(C - 10, v));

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
 * Total runtime WebGL footprint: ~10-12 draw calls total (static infrastructure batched +
 * 2 InstancedMeshes for all 40 flashing red lamps + 3 InstancedMeshes for all 16 train cars).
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
  const platLen = 22.0;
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
  for (let px = -8.0; px <= 8.0; px += 4.0) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.8, 0.18), catenaryMat);
    col.position.set(px, 2.25, -0.35);
    platformGroup.add(col);
  }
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

  const buildStripedBoom = (length: number): THREE.Group => {
    const boom = new THREE.Group();
    const segCount = Math.max(4, Math.round(length / 0.72));
    const segLen = length / segCount;
    for (let i = 0; i < segCount; i++) {
      const seg = new THREE.Mesh(
        new THREE.BoxGeometry(segLen, 0.11, 0.08),
        i % 2 === 0 ? hazardYellowMat : hazardBlackMat
      );
      seg.position.set((i + 0.5) * segLen, 0, 0);
      boom.add(seg);
    }
    return boom;
  };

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

    // Gate motor housing + permanently-down crossing boom arm(s)
    const motorBox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.78, 0.42), hazardYellowMat);
    motorBox.position.set(mastX + 0.18, 0.65, 0.08);
    cg.add(motorBox);

    if (c.isBoulevard) {
      // Twin meeting arms spanning 11.4m Grand Boulevard!
      const armL = buildStripedBoom(roadW * 0.5 + 0.2);
      armL.position.set(mastX + 0.22, 0.92, 0.16);
      cg.add(armL);

      const oppMastX = roadW * 0.5 + 0.45;
      const motorBoxR = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.78, 0.42), hazardYellowMat);
      motorBoxR.position.set(oppMastX - 0.18, 0.65, 0.08);
      const armR = buildStripedBoom(roadW * 0.5 + 0.2);
      armR.position.set(oppMastX - 0.22, 0.92, 0.16);
      armR.rotation.y = Math.PI;
      cg.add(motorBoxR, armR);
    } else {
      const arm = buildStripedBoom(roadW + 0.4);
      arm.position.set(mastX + 0.22, 0.92, 0.16);
      cg.add(arm);

      // Opposite catch post
      const catchPost = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, 0.14), crossWhiteMat);
      catchPost.position.set(roadW * 0.5 + 0.35, 0.525, 0.16);
      cg.add(catchPost);
    }

    staticGroup.add(cg);

    // Compute world positions for the two flashing red lamps on this crossing's mast
    const cosY = Math.cos(c.rotY);
    const sinY = Math.sin(c.rotY);
    const toWorld = (lx: number, ly: number, lz: number) => ({
      wx: c.x + lx * cosY + lz * sinY,
      wy: ly,
      wz: c.z - lx * sinY + lz * cosY,
    });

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

  // =========================================================================
  // 4. 4 ARTICULATED 4-CAR COMMUTER TRAINS (3 InstancedMeshes = 3 Draw Calls!)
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
  const carBodyGeo = new THREE.BoxGeometry(2.15, 2.35, CAR_LENGTH);
  const carBodyMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.35,
    metalness: 0.55,
  });
  const carStripeGeo = new THREE.BoxGeometry(2.21, 0.36, CAR_LENGTH + 0.02);
  const carStripeMat = new THREE.MeshStandardMaterial({
    color: stationPalette.lineColorHex,
    roughness: 0.32,
    metalness: 0.15,
  });
  const carWindowGeo = new THREE.BoxGeometry(2.19, 0.72, CAR_LENGTH - 0.35);
  const carWindowMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.2,
    metalness: 0.65,
  });

  const instCarBodies = new THREE.InstancedMesh(carBodyGeo, carBodyMat, totalCars);
  const instCarStripes = new THREE.InstancedMesh(carStripeGeo, carStripeMat, totalCars);
  const instCarWindows = new THREE.InstancedMesh(carWindowGeo, carWindowMat, totalCars);
  instCarBodies.frustumCulled = false;
  instCarStripes.frustumCulled = false;
  instCarWindows.frustumCulled = false;
  root.add(instCarBodies, instCarStripes, instCarWindows);

  // Scratch buffers (zero per-frame allocations)
  const carDummy = new THREE.Object3D();
  const trainCentersX = new Float32Array(trains.length);
  const trainCentersZ = new Float32Array(trains.length);

  // Lazy spatial Web Audio synthesizer for iconic Japanese fumikiri "kan-kan-kan" bell
  let bellAudioCtx: AudioContext | null = null;
  let lastBellBeat = -1;
  let lastFlashPhase = -1;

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

  // Initial pose placement at t=0
  const update = (nowSec: number, listenerX: number, listenerZ: number, allowAudio: boolean) => {
    let carIdx = 0;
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

      const centerSample = sampleRoundedLoop(motion.distance, tr.trackHalf, tr.cornerR, tr.clockwise);
      trainCentersX[ti] = centerSample.x;
      trainCentersZ[ti] = centerSample.z;

      for (let ci = 0; ci < CARS_PER_TRAIN; ci++) {
        // Offset each car along the track spline so the 4 cars curve smoothly around corners!
        const offsetFromCenter = (1.5 - ci) * CAR_SPACING;
        const carSample = sampleRoundedLoop(
          motion.distance + offsetFromCenter,
          tr.trackHalf,
          tr.cornerR,
          tr.clockwise
        );

        // Main stainless car body
        carDummy.position.set(carSample.x, 1.52, carSample.z);
        carDummy.rotation.set(0, carSample.yaw, 0);
        carDummy.scale.set(1, 1, 1);
        carDummy.updateMatrix();
        instCarBodies.setMatrixAt(carIdx, carDummy.matrix);

        // Line-color livery stripe
        carDummy.position.set(carSample.x, 1.24, carSample.z);
        carDummy.updateMatrix();
        instCarStripes.setMatrixAt(carIdx, carDummy.matrix);

        // Tinted passenger window band
        carDummy.position.set(carSample.x, 1.88, carSample.z);
        carDummy.updateMatrix();
        instCarWindows.setMatrixAt(carIdx, carDummy.matrix);

        carIdx++;
      }
    }

    instCarBodies.instanceMatrix.needsUpdate = true;
    instCarStripes.instanceMatrix.needsUpdate = true;
    instCarWindows.instanceMatrix.needsUpdate = true;

    // Update flashing crossing signals at ~2.1 Hz (only push color buffers when phase flips!)
    const flashBeat = Math.floor(nowSec * 2.15);
    const flashPhase = flashBeat & 1;

    if (flashPhase !== lastFlashPhase) {
      lastFlashPhase = flashPhase;
      let nearestActiveDist = Infinity;

      for (let i = 0; i < crossings.length; i++) {
        const c = crossings[i];
        let trainNear = false;
        for (let ti = 0; ti < trains.length; ti++) {
          const dx = trainCentersX[ti] - c.x;
          const dz = trainCentersZ[ti] - c.z;
          if (dx * dx + dz * dz <= 42 * 42) {
            trainNear = true;
            break;
          }
        }

        if (trainNear) {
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

  // Place trains cleanly at t=0 before first render
  update(0, 0, 0, false);

  const dispose = () => {
    if (bellAudioCtx) {
      bellAudioCtx.close().catch(() => {});
      bellAudioCtx = null;
    }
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
