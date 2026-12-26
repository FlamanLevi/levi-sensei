import * as THREE from 'three';
import {
  buildExtrudedSideProfileGeometry,
  buildSymmetricLoftGeometry,
  type LoftStation,
} from './tomicaSculpt';

/**
 * Vertex part mask IDs consumed by `createTomicaBodyMaterial`:
 *  0.0 -> Primary body paint (supports Gloss / Metallic / Pearlescent)
 *  1.0 -> Secondary stripe / accent paint
 *  2.0 -> Tinted glossy cabin glass
 *  3.0 -> Dark matte trim (bumpers, grilles, rocker skirts, wheel arches, diffuser)
 *  4.0 -> Bright chrome / headlights / exhaust tips / ladder / roll cage / blower
 *  5.0 -> Vivid red taillights / siren lightbar beacons
 *  6.0 -> Warm amber fog lamps / taxi roof lantern
 */
export type TomicaPartMask = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface TomicaBoxPart {
  shape?: 'box' | 'cyl' | 'sphere' | 'loft' | 'extrude';
  size?: [number, number, number]; // box: w,h,d | cyl: diamX,lenY,diamZ | sphere: sx,sy,sz
  pos?: [number, number, number];
  rot?: [number, number, number]; // radians XYZ
  stations?: LoftStation[]; // for shape: 'loft'
  profileYZ?: Array<[number, number]>; // [z, y] for shape: 'extrude'
  extrudeWidth?: number; // X thickness for shape: 'extrude'
  bevel?: number; // optional bevel for shape: 'extrude'
  creaseDeg?: number; // crease-angle smoothing threshold for 'loft'
  mask: TomicaPartMask;
}

export interface TomicaWheelLayout {
  wheelRadius: number;
  rearWheelScale: number;
  frontZ: number;
  rearZ: number;
  halfTrackX: number;
  chassisLiftY: number;
}

export interface TomicaBlueprint {
  id: string;
  tomicaNo?: number;
  labelEn: string;
  labelJa: string;
  wheelLayout: TomicaWheelLayout;
  plateY?: number;
  parts: TomicaBoxPart[];
}

const STD_WHEEL: TomicaWheelLayout = {
  wheelRadius: 0.205,
  rearWheelScale: 1.0,
  frontZ: 0.72,
  rearZ: -0.72,
  halfTrackX: 0.52,
  chassisLiftY: 0,
};

const SPORT_WHEEL: TomicaWheelLayout = {
  wheelRadius: 0.20,
  rearWheelScale: 1.0,
  frontZ: 0.74,
  rearZ: -0.72,
  halfTrackX: 0.54,
  chassisLiftY: -0.02,
};

const COMPACT_WHEEL: TomicaWheelLayout = {
  wheelRadius: 0.20,
  rearWheelScale: 1.0,
  frontZ: 0.64,
  rearZ: -0.64,
  halfTrackX: 0.50,
  chassisLiftY: 0,
};

const TRUCK_WHEEL: TomicaWheelLayout = {
  wheelRadius: 0.22,
  rearWheelScale: 1.0,
  frontZ: 0.78,
  rearZ: -0.74,
  halfTrackX: 0.53,
  chassisLiftY: 0.01,
};

const MONSTER_WHEEL: TomicaWheelLayout = {
  wheelRadius: 0.31,
  rearWheelScale: 1.0,
  frontZ: 0.72,
  rearZ: -0.72,
  halfTrackX: 0.58,
  chassisLiftY: 0.16,
};

const DRAG_WHEEL: TomicaWheelLayout = {
  wheelRadius: 0.19,
  rearWheelScale: 1.24,
  frontZ: 0.78,
  rearZ: -0.68,
  halfTrackX: 0.54,
  chassisLiftY: 0,
};

function pair(
  xAbs: number,
  y: number,
  z: number,
  size: [number, number, number],
  mask: TomicaPartMask,
  shape: 'box' | 'cyl' | 'sphere' = 'box',
  rot?: [number, number, number]
): TomicaBoxPart[] {
  return [
    { shape, size, pos: [-xAbs, y, z], rot, mask },
    { shape, size, pos: [xAbs, y, z], rot, mask },
  ];
}

function pairExtrude(
  xAbs: number,
  profileYZ: Array<[number, number]>,
  widthX: number,
  mask: TomicaPartMask,
  bevel = 0
): TomicaBoxPart[] {
  return [
    { shape: 'extrude', pos: [-xAbs, 0, 0], profileYZ, extrudeWidth: widthX, bevel, mask },
    { shape: 'extrude', pos: [xAbs, 0, 0], profileYZ, extrudeWidth: widthX, bevel, mask },
  ];
}

function loft(
  stations: LoftStation[],
  mask: TomicaPartMask,
  creaseDeg = 42,
  pos: [number, number, number] = [0, 0, 0]
): TomicaBoxPart {
  return { shape: 'loft', stations, mask, creaseDeg, pos };
}

function dualExhaust(xAbs: number, y: number, rearZ: number, diam = 0.068): TomicaBoxPart[] {
  return pair(xAbs, y, rearZ, [diam, 0.10, diam], 4, 'cyl', [Math.PI / 2, 0, 0]);
}

function wheelArchTrim(
  wl: TomicaWheelLayout,
  halfBodyW = 0.52,
  archH = 0.21
): TomicaBoxPart[] {
  const fR = wl.wheelRadius;
  const rR = wl.wheelRadius * wl.rearWheelScale;
  return [
    ...pair(halfBodyW - 0.02, fR + 0.04, wl.frontZ, [0.065, archH, fR * 2.15], 3),
    ...pair(halfBodyW - 0.02, rR + 0.04, wl.rearZ, [0.065, archH * wl.rearWheelScale, rR * 2.15], 3),
  ];
}

function sideMirrors(xAbs: number, y: number, z: number, mask: TomicaPartMask = 0): TomicaBoxPart[] {
  return pair(xAbs, y, z, [0.10, 0.062, 0.072], mask);
}

/**
 * Helper to create a clean tinted-glass cabin loft paired with a sculpted painted roof cap.
 */
function sculptedCabin(
  glassStations: LoftStation[],
  roofMask: TomicaPartMask = 0,
  mirrorPos: [number, number, number] | null = [0.55, 0.56, 0.28],
  creaseDeg = 38
): TomicaBoxPart[] {
  const parts: TomicaBoxPart[] = [loft(glassStations, 2, creaseDeg)];

  // Derive a crisp painted roof cap hugging the upper flat stations of the greenhouse
  const maxY = Math.max(...glassStations.map((s) => s.yTop));
  const roofStations = glassStations.filter((s) => s.yTop >= maxY - 0.05);
  if (roofStations.length >= 2) {
    parts.push(
      loft(
        roofStations.map((s) => ({
          z: s.z,
          yBot: s.yTop - 0.015,
          wBot: s.wTop + 0.012,
          yBelt: s.yTop + 0.012,
          wBelt: s.wTop + 0.008,
          yTop: s.yTop + 0.036,
          wTop: Math.max(0.18, s.wTop - 0.03),
          crown: 0.022,
        })),
        roofMask,
        46
      )
    );
  }
  if (mirrorPos) {
    parts.push(...sideMirrors(mirrorPos[0], mirrorPos[1], mirrorPos[2], roofMask === 1 ? 1 : 3));
  }
  return parts;
}

export const TOMICA_BLUEPRINTS: Record<string, TomicaBlueprint> = {
  // 0. Starter Formula Kart (only open-cockpit racer with a visible driver helmet!)
  formula_kart: {
    id: 'formula_kart',
    labelEn: 'Formula Kart',
    labelJa: 'フォーミュラカート',
    plateY: 0.30,
    wheelLayout: {
      wheelRadius: 0.20,
      rearWheelScale: 1.08,
      frontZ: 0.72,
      rearZ: -0.71,
      halfTrackX: 0.56,
      chassisLiftY: -0.02,
    },
    parts: [
      // Carbon floorplank
      { size: [0.88, 0.06, 2.08], pos: [0, 0.16, 0.0], mask: 3 },
      // Sculpted tapering F1 nose cone + monocoque tub
      loft(
        [
          { z: -0.84, yBot: 0.17, wBot: 0.22, yBelt: 0.36, wBelt: 0.24, yTop: 0.56, wTop: 0.16, crown: 0.03 },
          { z: -0.34, yBot: 0.17, wBot: 0.26, yBelt: 0.42, wBelt: 0.28, yTop: 0.54, wTop: 0.21, crown: 0.02 },
          { z: 0.18, yBot: 0.18, wBot: 0.24, yBelt: 0.36, wBelt: 0.26, yTop: 0.46, wTop: 0.20, crown: 0.02 },
          { z: 0.72, yBot: 0.21, wBot: 0.14, yBelt: 0.28, wBelt: 0.15, yTop: 0.34, wTop: 0.12, crown: 0.015 },
          { z: 1.14, yBot: 0.19, wBot: 0.08, yBelt: 0.23, wBelt: 0.09, yTop: 0.26, wTop: 0.06, crown: 0.01 },
        ],
        0,
        48
      ),
      // Front multi-element wing + endplates
      { size: [1.14, 0.045, 0.24], pos: [0, 0.165, 1.06], mask: 1 },
      { size: [1.06, 0.035, 0.11], pos: [0, 0.215, 0.99], rot: [0.22, 0, 0], mask: 3 },
      ...pairExtrude(
        0.57,
        [
          [0.92, 0.14],
          [1.18, 0.14],
          [1.16, 0.29],
          [0.96, 0.27],
        ],
        0.04,
        1
      ),
      // Sculpted hourglass sidepod lofts
      ...([-0.34, 0.34] as const).map((sx) =>
        loft(
          [
            { z: -0.68, yBot: 0.17, wBot: 0.12, yBelt: 0.27, wBelt: 0.13, yTop: 0.36, wTop: 0.10, crown: 0.02 },
            { z: -0.18, yBot: 0.17, wBot: 0.18, yBelt: 0.31, wBelt: 0.19, yTop: 0.42, wTop: 0.16, crown: 0.02 },
            { z: 0.38, yBot: 0.18, wBot: 0.17, yBelt: 0.31, wBelt: 0.18, yTop: 0.41, wTop: 0.15, crown: 0.015 },
          ],
          0,
          48,
          [sx, 0, 0]
        )
      ),
      // Dark sidepod air intakes
      ...pair(0.34, 0.30, 0.39, [0.23, 0.17, 0.05], 3),
      // Airbox intake & extruded dorsal fin
      { size: [0.18, 0.18, 0.26], pos: [0, 0.64, -0.34], mask: 1 },
      {
        shape: 'extrude',
        profileYZ: [
          [-0.90, 0.56],
          [-0.36, 0.56],
          [-0.38, 0.72],
          [-0.86, 0.66],
        ],
        extrudeWidth: 0.045,
        mask: 1,
      },
      // Dual-element rear wing + sculpted endplates + rain light
      { size: [1.08, 0.05, 0.26], pos: [0, 0.76, -0.96], mask: 3 },
      { size: [1.08, 0.04, 0.14], pos: [0, 0.84, -1.03], rot: [0.35, 0, 0], mask: 1 },
      ...pairExtrude(
        0.54,
        [
          [-1.12, 0.62],
          [-0.82, 0.62],
          [-0.84, 0.90],
          [-1.10, 0.88],
        ],
        0.04,
        1
      ),
      ...pair(0.14, 0.56, -0.90, [0.04, 0.38, 0.14], 3),
      { size: [0.08, 0.10, 0.05], pos: [0, 0.24, -0.90], mask: 5 },
      // Driver racing helmet (exclusively on open-cockpit starter kart)
      { shape: 'sphere', size: [0.32, 0.30, 0.36], pos: [0, 0.67, -0.05], mask: 4 },
      { size: [0.28, 0.10, 0.12], pos: [0, 0.68, 0.12], mask: 2 },
    ],
  },

  // =========================================================================
  // JDM STREET LEGENDS (No. 01–06)
  // =========================================================================
  jdm_gtr: {
    id: 'jdm_gtr',
    tomicaNo: 1,
    labelEn: 'Skyline GT-R',
    labelJa: 'スカイラインGT-R',
    plateY: 0.30,
    wheelLayout: SPORT_WHEEL,
    parts: [
      // Muscular 3-box R34 GT-R coupe body loft
      loft(
        [
          { z: -1.16, yBot: 0.20, wBot: 0.49, yBelt: 0.40, wBelt: 0.51, yTop: 0.54, wTop: 0.46, crown: 0.015 },
          { z: -0.78, yBot: 0.20, wBot: 0.54, yBelt: 0.42, wBelt: 0.56, yTop: 0.56, wTop: 0.49, crown: 0.015 },
          { z: -0.20, yBot: 0.19, wBot: 0.51, yBelt: 0.40, wBelt: 0.53, yTop: 0.54, wTop: 0.48, crown: 0.015 },
          { z: 0.42, yBot: 0.19, wBot: 0.52, yBelt: 0.40, wBelt: 0.54, yTop: 0.54, wTop: 0.48, crown: 0.025 },
          { z: 0.82, yBot: 0.19, wBot: 0.54, yBelt: 0.39, wBelt: 0.55, yTop: 0.51, wTop: 0.47, crown: 0.025 },
          { z: 1.18, yBot: 0.20, wBot: 0.48, yBelt: 0.34, wBelt: 0.50, yTop: 0.45, wTop: 0.43, crown: 0.015 },
        ],
        0,
        36
      ),
      // Sleek upright coupe greenhouse
      ...sculptedCabin(
        [
          { z: -0.78, yBot: 0.54, wBot: 0.45, yBelt: 0.64, wBelt: 0.42, yTop: 0.56, wTop: 0.42, crown: 0.01 },
          { z: -0.44, yBot: 0.54, wBot: 0.46, yBelt: 0.72, wBelt: 0.42, yTop: 0.83, wTop: 0.39, crown: 0.02 },
          { z: 0.16, yBot: 0.54, wBot: 0.46, yBelt: 0.72, wBelt: 0.42, yTop: 0.83, wTop: 0.39, crown: 0.02 },
          { z: 0.54, yBot: 0.52, wBot: 0.45, yBelt: 0.54, wBelt: 0.44, yTop: 0.55, wTop: 0.42, crown: 0.01 },
        ],
        0,
        [0.57, 0.57, 0.34],
        34
      ),
      // Center racing stripe & hood extractor scoop
      { size: [0.16, 0.025, 0.66], pos: [0, 0.545, 0.74], mask: 1 },
      { size: [0.34, 0.04, 0.18], pos: [0, 0.535, 0.80], mask: 3 },
      // Aggressive front bumper splitter + grille + exposed chrome intercooler
      { size: [1.02, 0.06, 0.14], pos: [0, 0.18, 1.15], mask: 3 },
      { size: [0.46, 0.11, 0.05], pos: [0, 0.28, 1.19], mask: 3 },
      { size: [0.38, 0.075, 0.05], pos: [0, 0.27, 1.20], mask: 4 },
      { size: [0.42, 0.065, 0.05], pos: [0, 0.40, 1.18], mask: 3 },
      // Angular R34 headlights
      ...pair(0.35, 0.40, 1.175, [0.22, 0.075, 0.05], 4),
      // Recessed dark rear panel + iconic QUAD ROUND crimson afterburner taillights
      { size: [0.90, 0.14, 0.05], pos: [0, 0.43, -1.16], mask: 3 },
      ...pair(0.37, 0.43, -1.18, [0.105, 0.05, 0.105], 5, 'cyl', [Math.PI / 2, 0, 0]),
      ...pair(0.24, 0.43, -1.18, [0.088, 0.05, 0.088], 5, 'cyl', [Math.PI / 2, 0, 0]),
      // High-mounted double-plane R34 rear wing
      { size: [1.00, 0.045, 0.22], pos: [0, 0.74, -1.03], mask: 1 },
      { size: [0.96, 0.035, 0.14], pos: [0, 0.79, -1.06], rot: [0.2, 0, 0], mask: 3 },
      ...pairExtrude(
        0.44,
        [
          [-1.12, 0.54],
          [-0.96, 0.54],
          [-0.94, 0.77],
          [-1.14, 0.77],
        ],
        0.045,
        0
      ),
      ...wheelArchTrim(SPORT_WHEEL, 0.55),
      ...dualExhaust(0.28, 0.21, -1.17, 0.082),
    ],
  },

  jdm_ae86: {
    id: 'jdm_ae86',
    tomicaNo: 2,
    labelEn: 'AE86 Trueno',
    labelJa: 'AE86 トレノ',
    plateY: 0.29,
    wheelLayout: STD_WHEEL,
    parts: [
      // Sharp 1980s wedge-nose 3-door liftback body loft
      loft(
        [
          { z: -1.10, yBot: 0.20, wBot: 0.47, yBelt: 0.40, wBelt: 0.49, yTop: 0.52, wTop: 0.44, crown: 0.01 },
          { z: -0.68, yBot: 0.20, wBot: 0.50, yBelt: 0.41, wBelt: 0.52, yTop: 0.53, wTop: 0.47, crown: 0.01 },
          { z: 0.34, yBot: 0.19, wBot: 0.49, yBelt: 0.40, wBelt: 0.51, yTop: 0.52, wTop: 0.46, crown: 0.015 },
          { z: 0.80, yBot: 0.19, wBot: 0.50, yBelt: 0.38, wBelt: 0.51, yTop: 0.48, wTop: 0.45, crown: 0.01 },
          { z: 1.12, yBot: 0.20, wBot: 0.46, yBelt: 0.32, wBelt: 0.47, yTop: 0.40, wTop: 0.42, crown: 0.008 },
        ],
        0,
        30
      ),
      // Classic panda two-tone lower black rocker band & bumpers
      { size: [1.03, 0.11, 2.18], pos: [0, 0.24, 0.01], mask: 3 },
      { size: [1.04, 0.11, 0.13], pos: [0, 0.27, 1.09], mask: 3 },
      { size: [1.04, 0.11, 0.13], pos: [0, 0.27, -1.08], mask: 3 },
      // Long sloped liftback hatch greenhouse (NOT a sedan trunk!)
      ...sculptedCabin(
        [
          { z: -1.02, yBot: 0.51, wBot: 0.44, yBelt: 0.54, wBelt: 0.42, yTop: 0.55, wTop: 0.40, crown: 0.01 },
          { z: -0.44, yBot: 0.52, wBot: 0.45, yBelt: 0.71, wBelt: 0.41, yTop: 0.81, wTop: 0.38, crown: 0.015 },
          { z: 0.14, yBot: 0.52, wBot: 0.45, yBelt: 0.71, wBelt: 0.41, yTop: 0.81, wTop: 0.38, crown: 0.015 },
          { z: 0.48, yBot: 0.50, wBot: 0.44, yBelt: 0.52, wBelt: 0.43, yTop: 0.53, wTop: 0.42, crown: 0.01 },
        ],
        0,
        [0.54, 0.56, 0.30],
        30
      ),
      // Carbon hood insert
      { size: [0.80, 0.025, 0.60], pos: [0, 0.485, 0.75], rot: [0.16, 0, 0], mask: 3 },
      // Signature black-trimmed popped-open headlight pods
      ...pair(0.32, 0.46, 0.99, [0.20, 0.085, 0.14], 3),
      ...pair(0.32, 0.46, 1.06, [0.17, 0.062, 0.04], 4),
      // Amber bumper turn signals + fog slit
      ...pair(0.33, 0.29, 1.15, [0.14, 0.045, 0.04], 6),
      // Black-framed horizontal taillights & ducktail lip spoiler
      { size: [0.90, 0.10, 0.05], pos: [0, 0.44, -1.10], mask: 3 },
      ...pair(0.30, 0.44, -1.115, [0.26, 0.065, 0.04], 5),
      { size: [0.90, 0.05, 0.11], pos: [0, 0.55, -1.07], mask: 3 },
      ...wheelArchTrim(STD_WHEEL, 0.52),
      ...dualExhaust(0.28, 0.20, -1.12, 0.06),
    ],
  },

  jdm_supra: {
    id: 'jdm_supra',
    tomicaNo: 3,
    labelEn: 'Supra Turbo',
    labelJa: 'スープラ ターボ',
    plateY: 0.28,
    wheelLayout: SPORT_WHEEL,
    parts: [
      // Curvy long-hood / short-deck coke-bottle MK4 Supra loft
      loft(
        [
          { z: -1.16, yBot: 0.19, wBot: 0.48, yBelt: 0.39, wBelt: 0.52, yTop: 0.52, wTop: 0.46, crown: 0.03 },
          { z: -0.74, yBot: 0.19, wBot: 0.56, yBelt: 0.43, wBelt: 0.59, yTop: 0.56, wTop: 0.50, crown: 0.03 },
          { z: -0.18, yBot: 0.18, wBot: 0.50, yBelt: 0.39, wBelt: 0.52, yTop: 0.52, wTop: 0.46, crown: 0.02 },
          { z: 0.40, yBot: 0.18, wBot: 0.53, yBelt: 0.40, wBelt: 0.55, yTop: 0.53, wTop: 0.47, crown: 0.03 },
          { z: 0.88, yBot: 0.19, wBot: 0.51, yBelt: 0.36, wBelt: 0.52, yTop: 0.47, wTop: 0.44, crown: 0.035 },
          { z: 1.22, yBot: 0.20, wBot: 0.40, yBelt: 0.30, wBelt: 0.42, yTop: 0.39, wTop: 0.34, crown: 0.025 },
        ],
        0,
        58
      ),
      // Sleek cab-backward teardrop fastback greenhouse
      ...sculptedCabin(
        [
          { z: -0.84, yBot: 0.52, wBot: 0.42, yBelt: 0.58, wBelt: 0.38, yTop: 0.59, wTop: 0.34, crown: 0.02 },
          { z: -0.34, yBot: 0.52, wBot: 0.45, yBelt: 0.69, wBelt: 0.40, yTop: 0.78, wTop: 0.35, crown: 0.035 },
          { z: 0.06, yBot: 0.52, wBot: 0.45, yBelt: 0.69, wBelt: 0.40, yTop: 0.78, wTop: 0.35, crown: 0.035 },
          { z: 0.38, yBot: 0.51, wBot: 0.44, yBelt: 0.53, wBelt: 0.42, yTop: 0.54, wTop: 0.40, crown: 0.02 },
        ],
        0,
        [0.57, 0.55, 0.26],
        58
      ),
      // Wide smiling intercooler intake mouth & swept oval headlights
      { size: [0.56, 0.12, 0.08], pos: [0, 0.25, 1.20], mask: 3 },
      { size: [0.44, 0.08, 0.08], pos: [0, 0.25, 1.21], mask: 4 },
      ...pair(0.32, 0.37, 1.15, [0.22, 0.07, 0.14], 4, 'sphere'),
      // Racing hood stripe
      { size: [0.18, 0.02, 0.80], pos: [0, 0.49, 0.76], rot: [0.14, 0, 0], mask: 1 },
      // Quad-dot smoked taillight bar
      { size: [0.88, 0.11, 0.05], pos: [0, 0.42, -1.16], mask: 3 },
      ...pair(0.34, 0.42, -1.175, [0.08, 0.05, 0.08], 5, 'cyl', [Math.PI / 2, 0, 0]),
      ...pair(0.22, 0.42, -1.175, [0.08, 0.05, 0.08], 5, 'cyl', [Math.PI / 2, 0, 0]),
      // Iconic tall arched Supra hoop rear wing
      { size: [0.98, 0.055, 0.22], pos: [0, 0.81, -1.03], mask: 0 },
      ...pairExtrude(
        0.46,
        [
          [-1.12, 0.48],
          [-0.92, 0.48],
          [-0.92, 0.82],
          [-1.12, 0.82],
        ],
        0.058,
        0,
        0.01
      ),
      ...wheelArchTrim(SPORT_WHEEL, 0.57),
      ...dualExhaust(0.26, 0.21, -1.18, 0.085),
    ],
  },

  jdm_nsx: {
    id: 'jdm_nsx',
    tomicaNo: 4,
    labelEn: 'NSX Mid-Engine',
    labelJa: 'NSX ミッドシップ',
    plateY: 0.27,
    wheelLayout: SPORT_WHEEL,
    parts: [
      // Razor-low cab-forward mid-engine wedge loft
      loft(
        [
          { z: -1.22, yBot: 0.19, wBot: 0.50, yBelt: 0.36, wBelt: 0.52, yTop: 0.47, wTop: 0.48, crown: 0.01 },
          { z: -0.70, yBot: 0.18, wBot: 0.54, yBelt: 0.37, wBelt: 0.56, yTop: 0.48, wTop: 0.49, crown: 0.012 },
          { z: -0.10, yBot: 0.18, wBot: 0.51, yBelt: 0.36, wBelt: 0.52, yTop: 0.47, wTop: 0.47, crown: 0.01 },
          { z: 0.52, yBot: 0.18, wBot: 0.53, yBelt: 0.35, wBelt: 0.54, yTop: 0.45, wTop: 0.47, crown: 0.01 },
          { z: 0.94, yBot: 0.18, wBot: 0.49, yBelt: 0.31, wBelt: 0.50, yTop: 0.39, wTop: 0.43, crown: 0.01 },
          { z: 1.24, yBot: 0.19, wBot: 0.41, yBelt: 0.26, wBelt: 0.43, yTop: 0.33, wTop: 0.36, crown: 0.01 },
        ],
        0,
        40
      ),
      // Signature ALL-BLACK fighter-jet wraparound canopy positioned cab-forward
      loft(
        [
          { z: -0.48, yBot: 0.46, wBot: 0.40, yBelt: 0.54, wBelt: 0.37, yTop: 0.55, wTop: 0.33, crown: 0.015 },
          { z: -0.12, yBot: 0.46, wBot: 0.45, yBelt: 0.63, wBelt: 0.40, yTop: 0.72, wTop: 0.36, crown: 0.025 },
          { z: 0.34, yBot: 0.45, wBot: 0.45, yBelt: 0.63, wBelt: 0.40, yTop: 0.72, wTop: 0.36, crown: 0.025 },
          { z: 0.72, yBot: 0.42, wBot: 0.43, yBelt: 0.45, wBelt: 0.41, yTop: 0.46, wTop: 0.39, crown: 0.01 },
        ],
        2,
        42
      ),
      // Glossy black canopy roof cap
      { size: [0.74, 0.045, 0.56], pos: [0, 0.735, 0.10], mask: 3 },
      ...sideMirrors(0.56, 0.49, 0.42, 3),
      // Side air-intake scoops ahead of rear wheels
      ...pair(0.525, 0.35, -0.34, [0.055, 0.17, 0.28], 3),
      // Louvered dark mid-engine rear bay glass
      { size: [0.64, 0.03, 0.48], pos: [0, 0.48, -0.68], mask: 3 },
      // Sleek integrated NSX body-colored rear wing arching flush with deck
      { size: [1.02, 0.055, 0.19], pos: [0, 0.57, -1.12], mask: 1 },
      ...pair(0.47, 0.51, -1.12, [0.055, 0.13, 0.18], 0),
      // Front chin splitter + slim headlights + full-width crimson light bar
      { size: [0.96, 0.05, 0.14], pos: [0, 0.18, 1.20], mask: 3 },
      ...pair(0.32, 0.31, 1.23, [0.22, 0.055, 0.05], 4),
      { size: [0.96, 0.075, 0.05], pos: [0, 0.37, -1.22], mask: 5 },
      ...wheelArchTrim(SPORT_WHEEL, 0.55),
      ...dualExhaust(0.24, 0.21, -1.23, 0.072),
    ],
  },

  jdm_rx7: {
    id: 'jdm_rx7',
    tomicaNo: 5,
    labelEn: 'RX-7 Rotary',
    labelJa: 'RX-7 ロータリー',
    plateY: 0.27,
    wheelLayout: SPORT_WHEEL,
    parts: [
      // Ultra-curvy organic FD3S RX-7 sports coupe loft
      loft(
        [
          { z: -1.15, yBot: 0.19, wBot: 0.46, yBelt: 0.36, wBelt: 0.50, yTop: 0.49, wTop: 0.44, crown: 0.025 },
          { z: -0.72, yBot: 0.19, wBot: 0.54, yBelt: 0.40, wBelt: 0.56, yTop: 0.52, wTop: 0.47, crown: 0.025 },
          { z: -0.14, yBot: 0.18, wBot: 0.48, yBelt: 0.37, wBelt: 0.50, yTop: 0.49, wTop: 0.44, crown: 0.02 },
          { z: 0.44, yBot: 0.18, wBot: 0.52, yBelt: 0.38, wBelt: 0.54, yTop: 0.49, wTop: 0.46, crown: 0.025 },
          { z: 0.88, yBot: 0.18, wBot: 0.49, yBelt: 0.34, wBelt: 0.50, yTop: 0.44, wTop: 0.43, crown: 0.025 },
          { z: 1.17, yBot: 0.19, wBot: 0.38, yBelt: 0.28, wBelt: 0.40, yTop: 0.36, wTop: 0.33, crown: 0.02 },
        ],
        0,
        60
      ),
      // Teardrop double-bubble fastback roof
      ...sculptedCabin(
        [
          { z: -0.78, yBot: 0.49, wBot: 0.40, yBelt: 0.54, wBelt: 0.36, yTop: 0.56, wTop: 0.32, crown: 0.02 },
          { z: -0.32, yBot: 0.49, wBot: 0.43, yBelt: 0.65, wBelt: 0.38, yTop: 0.74, wTop: 0.33, crown: 0.032 },
          { z: 0.06, yBot: 0.49, wBot: 0.43, yBelt: 0.65, wBelt: 0.38, yTop: 0.74, wTop: 0.33, crown: 0.032 },
          { z: 0.38, yBot: 0.48, wBot: 0.42, yBelt: 0.50, wBelt: 0.40, yTop: 0.51, wTop: 0.38, crown: 0.015 },
        ],
        0,
        [0.54, 0.53, 0.24],
        60
      ),
      // Front fender vents & sleek smiling intake
      ...pair(0.51, 0.35, 0.42, [0.045, 0.12, 0.20], 3),
      { size: [0.54, 0.09, 0.07], pos: [0, 0.23, 1.15], mask: 3 },
      ...pair(0.30, 0.35, 1.10, [0.18, 0.055, 0.12], 4, 'sphere'),
      // Smoked oval taillight bar + curved FD rear wing
      { size: [0.84, 0.09, 0.05], pos: [0, 0.39, -1.15], mask: 3 },
      ...pair(0.28, 0.39, -1.165, [0.22, 0.055, 0.04], 5),
      { size: [0.96, 0.048, 0.19], pos: [0, 0.66, -1.03], mask: 1 },
      ...pair(0.35, 0.57, -1.03, [0.045, 0.17, 0.14], 3),
      ...wheelArchTrim(SPORT_WHEEL, 0.55),
      ...dualExhaust(0.24, 0.20, -1.16, 0.074),
    ],
  },

  jdm_civic_r: {
    id: 'jdm_civic_r',
    tomicaNo: 6,
    labelEn: 'Civic Type R',
    labelJa: 'シビック タイプR',
    plateY: 0.30,
    wheelLayout: STD_WHEEL,
    parts: [
      // Muscular 2-box hot hatchback body loft
      loft(
        [
          { z: -1.10, yBot: 0.20, wBot: 0.49, yBelt: 0.43, wBelt: 0.51, yTop: 0.56, wTop: 0.47, crown: 0.015 },
          { z: -0.72, yBot: 0.20, wBot: 0.53, yBelt: 0.43, wBelt: 0.54, yTop: 0.56, wTop: 0.48, crown: 0.015 },
          { z: 0.36, yBot: 0.19, wBot: 0.52, yBelt: 0.42, wBelt: 0.53, yTop: 0.55, wTop: 0.47, crown: 0.018 },
          { z: 0.80, yBot: 0.19, wBot: 0.52, yBelt: 0.40, wBelt: 0.53, yTop: 0.52, wTop: 0.46, crown: 0.018 },
          { z: 1.14, yBot: 0.20, wBot: 0.46, yBelt: 0.34, wBelt: 0.48, yTop: 0.45, wTop: 0.42, crown: 0.012 },
        ],
        0,
        36
      ),
      // Long flat hatchback greenhouse dropping sharply at the rear hatch
      ...sculptedCabin(
        [
          { z: -1.04, yBot: 0.55, wBot: 0.45, yBelt: 0.72, wBelt: 0.42, yTop: 0.82, wTop: 0.38, crown: 0.015 },
          { z: -0.44, yBot: 0.55, wBot: 0.46, yBelt: 0.74, wBelt: 0.42, yTop: 0.85, wTop: 0.39, crown: 0.02 },
          { z: 0.24, yBot: 0.55, wBot: 0.46, yBelt: 0.74, wBelt: 0.42, yTop: 0.85, wTop: 0.39, crown: 0.02 },
          { z: 0.58, yBot: 0.53, wBot: 0.45, yBelt: 0.55, wBelt: 0.43, yTop: 0.56, wTop: 0.41, crown: 0.01 },
        ],
        0,
        [0.56, 0.58, 0.34],
        34
      ),
      // Bold Type-R red lower lip & rocker accent strip
      { size: [1.05, 0.045, 2.24], pos: [0, 0.21, 0.02], mask: 1 },
      // Mesh front grille + red badge hint + sharp headlights
      { size: [0.58, 0.13, 0.06], pos: [0, 0.31, 1.13], mask: 3 },
      { size: [0.08, 0.06, 0.05], pos: [0, 0.40, 1.14], mask: 5 },
      ...pair(0.35, 0.40, 1.125, [0.22, 0.065, 0.05], 4),
      // High C-pillar red hatchback taillights
      ...pair(0.39, 0.52, -1.09, [0.16, 0.18, 0.05], 5),
      // Tall hatch-mounted Type-R wing
      { size: [0.98, 0.055, 0.22], pos: [0, 0.90, -1.00], mask: 1 },
      ...pair(0.41, 0.81, -0.99, [0.048, 0.16, 0.14], 3),
      ...wheelArchTrim(STD_WHEEL, 0.53),
      ...dualExhaust(0.0, 0.21, -1.11, 0.072),
    ],
  },

  // =========================================================================
  // WORKING VEHICLES — はたらくくるま (No. 07–12)
  // =========================================================================
  work_kei_truck: {
    id: 'work_kei_truck',
    tomicaNo: 7,
    labelEn: 'Kei Truck',
    labelJa: '軽トラ',
    plateY: 0.26,
    wheelLayout: COMPACT_WHEEL,
    parts: [
      // Under-bed chassis frame rail
      { size: [0.82, 0.12, 1.98], pos: [0, 0.24, 0.0], mask: 3 },
      // Flatbed floor deck
      { size: [0.98, 0.08, 1.24], pos: [0, 0.35, -0.40], mask: 0 },
      { size: [0.88, 0.04, 1.14], pos: [0, 0.40, -0.39], mask: 3 },
      // Drop-side ribbed cargo bed walls
      { size: [0.065, 0.25, 1.24], pos: [-0.46, 0.50, -0.40], mask: 0 },
      { size: [0.065, 0.25, 1.24], pos: [0.46, 0.50, -0.40], mask: 0 },
      { size: [0.98, 0.25, 0.065], pos: [0, 0.50, -0.99], mask: 0 },
      // Side wall ribs (authentic kei truck detail)
      ...pair(0.495, 0.50, -0.40, [0.02, 0.04, 1.18], 1),
      // Upright chamfered Japanese cab-over forward cab loft
      loft(
        [
          { z: 0.22, yBot: 0.26, wBot: 0.48, yBelt: 0.64, wBelt: 0.48, yTop: 1.00, wTop: 0.43, crown: 0.02 },
          { z: 0.72, yBot: 0.26, wBot: 0.48, yBelt: 0.64, wBelt: 0.48, yTop: 0.99, wTop: 0.42, crown: 0.02 },
          { z: 0.98, yBot: 0.26, wBot: 0.46, yBelt: 0.60, wBelt: 0.47, yTop: 0.68, wTop: 0.43, crown: 0.01 },
          { z: 1.04, yBot: 0.27, wBot: 0.44, yBelt: 0.50, wBelt: 0.45, yTop: 0.58, wTop: 0.42, crown: 0.01 },
        ],
        0,
        30
      ),
      // Forward wrap tinted glass cab band + upright windshield
      { size: [0.90, 0.27, 0.48], pos: [0, 0.80, 0.52], mask: 2 },
      { size: [0.84, 0.28, 0.14], pos: [0, 0.80, 0.80], rot: [-0.42, 0, 0], mask: 2 },
      // Chrome torii-style headache rack (鳥居) behind cab
      ...pair(0.43, 0.82, 0.19, [0.045, 0.52, 0.045], 4),
      { size: [0.90, 0.045, 0.045], pos: [0, 1.07, 0.19], mask: 4 },
      { size: [0.82, 0.035, 0.035], pos: [0, 0.94, 0.19], mask: 4 },
      // Amber work beacon, grille, headlights & taillights
      { size: [0.14, 0.075, 0.14], pos: [0, 1.05, 0.52], mask: 6 },
      { size: [0.46, 0.09, 0.05], pos: [0, 0.41, 1.03], mask: 3 },
      ...pair(0.32, 0.42, 1.03, [0.16, 0.10, 0.05], 4),
      ...pair(0.32, 0.31, -1.01, [0.16, 0.08, 0.05], 5),
      ...sideMirrors(0.55, 0.72, 0.74, 3),
    ],
  },

  work_patrol: {
    id: 'work_patrol',
    tomicaNo: 8,
    labelEn: 'Patrol Car',
    labelJa: 'パトカー',
    plateY: 0.30,
    wheelLayout: STD_WHEEL,
    parts: [
      // Dignified Japanese Crown 3-box sedan loft
      loft(
        [
          { z: -1.16, yBot: 0.21, wBot: 0.48, yBelt: 0.42, wBelt: 0.50, yTop: 0.54, wTop: 0.46, crown: 0.015 },
          { z: -0.74, yBot: 0.21, wBot: 0.51, yBelt: 0.43, wBelt: 0.52, yTop: 0.55, wTop: 0.48, crown: 0.015 },
          { z: 0.42, yBot: 0.20, wBot: 0.51, yBelt: 0.43, wBelt: 0.52, yTop: 0.55, wTop: 0.48, crown: 0.018 },
          { z: 0.84, yBot: 0.20, wBot: 0.51, yBelt: 0.41, wBelt: 0.52, yTop: 0.53, wTop: 0.47, crown: 0.02 },
          { z: 1.18, yBot: 0.21, wBot: 0.47, yBelt: 0.38, wBelt: 0.48, yTop: 0.48, wTop: 0.44, crown: 0.015 },
        ],
        0,
        36
      ),
      // Classic panda black lower body & bumpers
      { size: [1.05, 0.14, 2.34], pos: [0, 0.27, 0.01], mask: 3 },
      // Upright 4-door sedan greenhouse
      ...sculptedCabin(
        [
          { z: -0.80, yBot: 0.54, wBot: 0.45, yBelt: 0.62, wBelt: 0.42, yTop: 0.56, wTop: 0.41, crown: 0.01 },
          { z: -0.44, yBot: 0.54, wBot: 0.46, yBelt: 0.74, wBelt: 0.42, yTop: 0.86, wTop: 0.39, crown: 0.02 },
          { z: 0.20, yBot: 0.54, wBot: 0.46, yBelt: 0.74, wBelt: 0.42, yTop: 0.86, wTop: 0.39, crown: 0.02 },
          { z: 0.56, yBot: 0.53, wBot: 0.45, yBelt: 0.55, wBelt: 0.43, yTop: 0.56, wTop: 0.41, crown: 0.01 },
        ],
        0,
        [0.55, 0.58, 0.36],
        34
      ),
      // Iconic Japanese V-shaped boomerang red siren lightbar on white riser
      { size: [0.34, 0.055, 0.18], pos: [0, 0.89, 0.0], mask: 0 },
      { size: [0.24, 0.05, 0.14], pos: [0, 0.94, 0.0], mask: 4 },
      { size: [0.26, 0.095, 0.13], pos: [-0.20, 0.95, -0.02], rot: [0, 0.28, 0], mask: 5 },
      { size: [0.26, 0.095, 0.13], pos: [0.20, 0.95, -0.02], rot: [0, -0.28, 0], mask: 5 },
      // Chrome upright grille + twin red grille strobes + push bars
      { size: [0.46, 0.14, 0.05], pos: [0, 0.41, 1.18], mask: 4 },
      ...pair(0.11, 0.41, 1.20, [0.06, 0.06, 0.04], 5),
      ...pair(0.24, 0.34, 1.22, [0.045, 0.20, 0.05], 3),
      ...pair(0.35, 0.42, 1.175, [0.21, 0.08, 0.05], 4),
      ...pair(0.35, 0.42, -1.165, [0.22, 0.08, 0.05], 5),
      ...wheelArchTrim(STD_WHEEL, 0.52),
      ...dualExhaust(0.26, 0.22, -1.17, 0.065),
    ],
  },

  work_fire_engine: {
    id: 'work_fire_engine',
    tomicaNo: 9,
    labelEn: 'Fire Engine',
    labelJa: '消防車',
    plateY: 0.30,
    wheelLayout: TRUCK_WHEEL,
    parts: [
      // Dark underbody skirt
      { size: [1.06, 0.12, 2.48], pos: [0, 0.24, 0], mask: 3 },
      // Sculpted forward crew cab loft
      loft(
        [
          { z: 0.26, yBot: 0.26, wBot: 0.52, yBelt: 0.68, wBelt: 0.52, yTop: 1.00, wTop: 0.47, crown: 0.02 },
          { z: 0.96, yBot: 0.26, wBot: 0.52, yBelt: 0.68, wBelt: 0.52, yTop: 0.99, wTop: 0.46, crown: 0.02 },
          { z: 1.22, yBot: 0.27, wBot: 0.50, yBelt: 0.64, wBelt: 0.51, yTop: 0.92, wTop: 0.44, crown: 0.015 },
          { z: 1.26, yBot: 0.28, wBot: 0.48, yBelt: 0.56, wBelt: 0.49, yTop: 0.72, wTop: 0.44, crown: 0.01 },
        ],
        0,
        30
      ),
      // Wraparound cab windshield & side windows
      { size: [0.98, 0.26, 0.56], pos: [0, 0.78, 0.80], mask: 2 },
      { size: [0.92, 0.27, 0.12], pos: [0, 0.78, 1.18], rot: [-0.22, 0, 0], mask: 2 },
      // Rear equipment pump body
      { size: [1.04, 0.64, 1.50], pos: [0, 0.62, -0.50], mask: 0 },
      // Metallic roll-up equipment shutter panels on both sides
      ...pair(0.525, 0.58, -0.22, [0.03, 0.44, 0.44], 4),
      ...pair(0.525, 0.58, -0.78, [0.03, 0.44, 0.44], 4),
      // Accent rescue stripe
      { size: [1.07, 0.08, 2.50], pos: [0, 0.44, 0], mask: 1 },
      // Turntable mount + detailed multi-rung chrome rescue ladder on roof
      { size: [0.46, 0.10, 0.46], pos: [0, 0.98, -0.62], mask: 3 },
      ...pair(0.16, 1.08, -0.02, [0.05, 0.065, 2.08], 4),
      ...[-0.90, -0.60, -0.30, 0.0, 0.30, 0.60, 0.90].map((rz) => ({
        size: [0.32, 0.04, 0.04] as [number, number, number],
        pos: [0, 1.08, rz] as [number, number, number],
        mask: 4 as TomicaPartMask,
      })),
      // Twin roof red revolving beacons + chrome grille + round headlights
      ...pair(0.30, 1.05, 0.92, [0.13, 0.11, 0.13], 5, 'cyl'),
      { size: [0.54, 0.16, 0.06], pos: [0, 0.46, 1.25], mask: 4 },
      ...pair(0.34, 0.36, 1.26, [0.16, 0.06, 0.16], 4, 'cyl', [Math.PI / 2, 0, 0]),
      ...pair(0.34, 0.36, -1.26, [0.18, 0.10, 0.05], 5),
      ...sideMirrors(0.58, 0.72, 1.04, 3),
    ],
  },

  work_ambulance: {
    id: 'work_ambulance',
    tomicaNo: 10,
    labelEn: 'Ambulance',
    labelJa: '救急車',
    plateY: 0.30,
    wheelLayout: TRUCK_WHEEL,
    parts: [
      // Sculpted high-roof Japanese HiMedic aero van loft
      loft(
        [
          { z: -1.24, yBot: 0.23, wBot: 0.51, yBelt: 0.66, wBelt: 0.53, yTop: 1.06, wTop: 0.47, crown: 0.03 },
          { z: 0.38, yBot: 0.23, wBot: 0.52, yBelt: 0.66, wBelt: 0.53, yTop: 1.06, wTop: 0.47, crown: 0.03 },
          { z: 0.80, yBot: 0.23, wBot: 0.52, yBelt: 0.62, wBelt: 0.53, yTop: 0.98, wTop: 0.45, crown: 0.025 },
          { z: 1.12, yBot: 0.23, wBot: 0.49, yBelt: 0.50, wBelt: 0.50, yTop: 0.59, wTop: 0.45, crown: 0.02 },
          { z: 1.24, yBot: 0.24, wBot: 0.46, yBelt: 0.40, wBelt: 0.47, yTop: 0.52, wTop: 0.43, crown: 0.015 },
        ],
        0,
        38
      ),
      // Lower bumper trim & bold red horizontal rescue stripe
      { size: [1.07, 0.11, 2.48], pos: [0, 0.25, 0], mask: 3 },
      { size: [1.07, 0.11, 2.48], pos: [0, 0.47, 0], mask: 1 },
      // Dark wraparound cab windows & angled windshield
      { size: [1.00, 0.26, 0.50], pos: [0, 0.72, 0.62], mask: 2 },
      { size: [0.92, 0.30, 0.16], pos: [0, 0.75, 0.94], rot: [-0.62, 0, 0], mask: 2 },
      // Frosted medical side windows
      ...pair(0.53, 0.76, -0.34, [0.03, 0.22, 0.96], 2),
      // Raised vivid red rescue crosses on both sides
      { size: [1.08, 0.24, 0.07], pos: [0, 0.75, -0.34], mask: 5 },
      { size: [1.08, 0.07, 0.24], pos: [0, 0.75, -0.34], mask: 5 },
      // Flush red corner aero strobe beacons (front & rear)
      { size: [0.76, 0.095, 0.15], pos: [0, 1.07, 0.68], mask: 5 },
      ...pair(0.36, 1.07, -1.14, [0.16, 0.08, 0.12], 5),
      // Grille, headlights & taillights
      { size: [0.50, 0.11, 0.05], pos: [0, 0.36, 1.24], mask: 4 },
      ...pair(0.34, 0.42, 1.23, [0.18, 0.09, 0.05], 4),
      ...pair(0.36, 0.38, -1.24, [0.16, 0.12, 0.05], 5),
      ...sideMirrors(0.57, 0.64, 0.80, 3),
    ],
  },

  work_tokyo_taxi: {
    id: 'work_tokyo_taxi',
    tomicaNo: 11,
    labelEn: 'Tokyo Taxi',
    labelJa: '東京タクシー',
    plateY: 0.30,
    wheelLayout: STD_WHEEL,
    parts: [
      // Classic boxy Toyota Crown Comfort 3-box sedan loft
      loft(
        [
          { z: -1.16, yBot: 0.22, wBot: 0.48, yBelt: 0.44, wBelt: 0.49, yTop: 0.56, wTop: 0.46, crown: 0.012 },
          { z: -0.74, yBot: 0.22, wBot: 0.50, yBelt: 0.44, wBelt: 0.51, yTop: 0.57, wTop: 0.47, crown: 0.012 },
          { z: 0.44, yBot: 0.21, wBot: 0.50, yBelt: 0.44, wBelt: 0.51, yTop: 0.57, wTop: 0.47, crown: 0.012 },
          { z: 1.16, yBot: 0.22, wBot: 0.47, yBelt: 0.40, wBelt: 0.48, yTop: 0.51, wTop: 0.45, crown: 0.01 },
        ],
        0,
        30
      ),
      // Tall roomy Crown Comfort greenhouse (no door mirrors — uses classic fender mirrors!)
      ...sculptedCabin(
        [
          { z: -0.82, yBot: 0.56, wBot: 0.45, yBelt: 0.63, wBelt: 0.43, yTop: 0.58, wTop: 0.42, crown: 0.01 },
          { z: -0.46, yBot: 0.56, wBot: 0.46, yBelt: 0.76, wBelt: 0.43, yTop: 0.88, wTop: 0.40, crown: 0.018 },
          { z: 0.22, yBot: 0.56, wBot: 0.46, yBelt: 0.76, wBelt: 0.43, yTop: 0.88, wTop: 0.40, crown: 0.018 },
          { z: 0.56, yBot: 0.55, wBot: 0.45, yBelt: 0.56, wBelt: 0.44, yTop: 0.57, wTop: 0.42, crown: 0.01 },
        ],
        0,
        null,
        30
      ),
      // Signature fender-mounted chrome mirrors perched forward on front fenders
      ...pair(0.42, 0.59, 0.90, [0.075, 0.075, 0.06], 4),
      ...pair(0.42, 0.54, 0.90, [0.025, 0.07, 0.025], 4),
      // Gleaming chrome front/rear bumpers & taxi side stripe
      { size: [1.04, 0.09, 0.12], pos: [0, 0.25, 1.17], mask: 4 },
      { size: [1.04, 0.09, 0.12], pos: [0, 0.25, -1.17], mask: 4 },
      { size: [1.04, 0.06, 2.30], pos: [0, 0.41, 0], mask: 1 },
      // Glowing amber roof taxi lantern (アンドン)
      { size: [0.24, 0.12, 0.15], pos: [0, 0.94, 0.08], mask: 6 },
      { size: [0.44, 0.13, 0.05], pos: [0, 0.41, 1.17], mask: 4 },
      ...pair(0.34, 0.42, 1.17, [0.19, 0.095, 0.05], 4),
      ...pair(0.34, 0.42, -1.17, [0.20, 0.09, 0.05], 5),
      ...wheelArchTrim(STD_WHEEL, 0.51),
    ],
  },

  work_route_bus: {
    id: 'work_route_bus',
    tomicaNo: 12,
    labelEn: 'Route Bus',
    labelJa: '路線バス',
    plateY: 0.28,
    wheelLayout: TRUCK_WHEEL,
    parts: [
      // Sleek low-floor municipal transit bus body loft
      loft(
        [
          { z: -1.32, yBot: 0.22, wBot: 0.52, yBelt: 0.68, wBelt: 0.53, yTop: 1.12, wTop: 0.49, crown: 0.02 },
          { z: -1.18, yBot: 0.21, wBot: 0.53, yBelt: 0.68, wBelt: 0.54, yTop: 1.14, wTop: 0.50, crown: 0.02 },
          { z: 1.18, yBot: 0.21, wBot: 0.53, yBelt: 0.68, wBelt: 0.54, yTop: 1.14, wTop: 0.50, crown: 0.02 },
          { z: 1.32, yBot: 0.22, wBot: 0.51, yBelt: 0.64, wBelt: 0.52, yTop: 1.04, wTop: 0.47, crown: 0.02 },
        ],
        0,
        34
      ),
      // Dark skirt & sweeping transit accent stripe
      { size: [1.09, 0.11, 2.60], pos: [0, 0.23, 0], mask: 3 },
      { size: [1.10, 0.13, 2.62], pos: [0, 0.43, 0], mask: 1 },
      // Panoramic dark wraparound windows + slender window pillars
      { size: [1.095, 0.30, 2.40], pos: [0, 0.80, 0.04], mask: 2 },
      ...[-0.80, -0.25, 0.30, 0.85].flatMap((pz) => pair(0.548, 0.80, pz, [0.025, 0.31, 0.055], 0)),
      // Front & center passenger door outlines (left side curb doors)
      { size: [0.025, 0.66, 0.30], pos: [-0.548, 0.58, 0.94], mask: 3 },
      { size: [0.025, 0.66, 0.34], pos: [-0.548, 0.58, -0.05], mask: 3 },
      // Glowing amber LED front destination board
      { size: [0.76, 0.095, 0.05], pos: [0, 1.02, 1.31], mask: 6 },
      // Sculpted roof HVAC pod
      loft(
        [
          { z: -0.68, yBot: 1.13, wBot: 0.34, yBelt: 1.20, wBelt: 0.32, yTop: 1.23, wTop: 0.28, crown: 0.01 },
          { z: 0.22, yBot: 1.13, wBot: 0.34, yBelt: 1.20, wBelt: 0.32, yTop: 1.23, wTop: 0.28, crown: 0.01 },
        ],
        4,
        40
      ),
      ...pair(0.36, 0.32, 1.32, [0.16, 0.10, 0.05], 4),
      ...pair(0.36, 0.32, -1.32, [0.18, 0.10, 0.05], 5),
      ...sideMirrors(0.59, 0.78, 1.24, 3),
    ],
  },

  // =========================================================================
  // SUPERCARS & RACERS (No. 13–18)
  // =========================================================================
  race_wedge_super: {
    id: 'race_wedge_super',
    tomicaNo: 13,
    labelEn: 'Wedge Supercar',
    labelJa: 'ウェッジスーパーカー',
    plateY: 0.26,
    wheelLayout: SPORT_WHEEL,
    parts: [
      // Extreme straight-line Italian Countach wedge loft (crisp razor folds!)
      loft(
        [
          { z: -1.20, yBot: 0.18, wBot: 0.54, yBelt: 0.36, wBelt: 0.58, yTop: 0.50, wTop: 0.50, crown: 0.005 },
          { z: -0.58, yBot: 0.18, wBot: 0.56, yBelt: 0.38, wBelt: 0.58, yTop: 0.52, wTop: 0.50, crown: 0.005 },
          { z: 0.20, yBot: 0.17, wBot: 0.52, yBelt: 0.35, wBelt: 0.54, yTop: 0.45, wTop: 0.47, crown: 0.005 },
          { z: 0.86, yBot: 0.17, wBot: 0.52, yBelt: 0.30, wBelt: 0.53, yTop: 0.37, wTop: 0.46, crown: 0.005 },
          { z: 1.24, yBot: 0.18, wBot: 0.46, yBelt: 0.23, wBelt: 0.47, yTop: 0.26, wTop: 0.42, crown: 0.002 },
        ],
        0,
        24
      ),
      // Hyper-raked wedge canopy loft
      loft(
        [
          { z: -0.46, yBot: 0.50, wBot: 0.44, yBelt: 0.59, wBelt: 0.40, yTop: 0.61, wTop: 0.36, crown: 0.005 },
          { z: 0.14, yBot: 0.46, wBot: 0.44, yBelt: 0.60, wBelt: 0.40, yTop: 0.65, wTop: 0.36, crown: 0.005 },
          { z: 0.78, yBot: 0.39, wBot: 0.43, yBelt: 0.41, wBelt: 0.41, yTop: 0.42, wTop: 0.39, crown: 0.002 },
        ],
        2,
        26
      ),
      // Painted flat wedge roof panel
      { size: [0.74, 0.04, 0.52], pos: [0, 0.66, -0.06], mask: 0 },
      // Dramatic trapezoidal Countach side NACA air-intake boxes
      ...pair(0.51, 0.51, -0.42, [0.16, 0.15, 0.44], 3),
      // Louvered rear engine deck
      { size: [0.58, 0.03, 0.54], pos: [0, 0.52, -0.82], mask: 3 },
      // Iconic towering V-shaped Countach rear wing
      { size: [1.08, 0.055, 0.24], pos: [0, 0.74, -1.08], mask: 1 },
      ...pairExtrude(
        0.41,
        [
          [-1.16, 0.50],
          [-0.98, 0.50],
          [-0.96, 0.75],
          [-1.18, 0.75],
        ],
        0.045,
        0
      ),
      ...wheelArchTrim(SPORT_WHEEL, 0.57),
      ...pair(0.32, 0.26, 1.24, [0.22, 0.05, 0.05], 4),
      ...pair(0.34, 0.37, -1.21, [0.26, 0.09, 0.05], 5),
      ...dualExhaust(0.28, 0.21, -1.22, 0.06),
      ...dualExhaust(0.18, 0.21, -1.22, 0.06),
    ],
  },

  race_gt3: {
    id: 'race_gt3',
    tomicaNo: 14,
    labelEn: 'GT3 Wing Racer',
    labelJa: 'GT3 ウイングカー',
    plateY: 0.27,
    wheelLayout: SPORT_WHEEL,
    parts: [
      // Widebody aero GT3 coupe loft
      loft(
        [
          { z: -1.16, yBot: 0.18, wBot: 0.54, yBelt: 0.39, wBelt: 0.56, yTop: 0.52, wTop: 0.50, crown: 0.015 },
          { z: -0.74, yBot: 0.18, wBot: 0.58, yBelt: 0.41, wBelt: 0.60, yTop: 0.54, wTop: 0.52, crown: 0.015 },
          { z: -0.14, yBot: 0.17, wBot: 0.54, yBelt: 0.39, wBelt: 0.55, yTop: 0.52, wTop: 0.48, crown: 0.015 },
          { z: 0.46, yBot: 0.17, wBot: 0.56, yBelt: 0.39, wBelt: 0.58, yTop: 0.52, wTop: 0.50, crown: 0.02 },
          { z: 0.88, yBot: 0.17, wBot: 0.56, yBelt: 0.36, wBelt: 0.57, yTop: 0.47, wTop: 0.48, crown: 0.02 },
          { z: 1.22, yBot: 0.18, wBot: 0.50, yBelt: 0.31, wBelt: 0.51, yTop: 0.39, wTop: 0.43, crown: 0.012 },
        ],
        0,
        40
      ),
      // Low raked racing cabin + roof air scoop
      ...sculptedCabin(
        [
          { z: -0.72, yBot: 0.52, wBot: 0.42, yBelt: 0.59, wBelt: 0.38, yTop: 0.60, wTop: 0.35, crown: 0.012 },
          { z: -0.32, yBot: 0.52, wBot: 0.44, yBelt: 0.68, wBelt: 0.40, yTop: 0.78, wTop: 0.36, crown: 0.022 },
          { z: 0.18, yBot: 0.52, wBot: 0.44, yBelt: 0.68, wBelt: 0.40, yTop: 0.78, wTop: 0.36, crown: 0.022 },
          { z: 0.50, yBot: 0.51, wBot: 0.43, yBelt: 0.53, wBelt: 0.41, yTop: 0.54, wTop: 0.39, crown: 0.01 },
        ],
        0,
        [0.58, 0.55, 0.30],
        38
      ),
      { size: [0.18, 0.08, 0.30], pos: [0, 0.82, 0.08], mask: 1 },
      // Racing hood stripe & recessed hood extractor vent
      { size: [0.22, 0.022, 0.74], pos: [0, 0.495, 0.78], rot: [0.16, 0, 0], mask: 1 },
      { size: [0.36, 0.03, 0.22], pos: [0, 0.485, 0.82], mask: 3 },
      // Huge protruding carbon front splitter + dive-plane canards
      { size: [1.14, 0.045, 0.24], pos: [0, 0.16, 1.24], mask: 3 },
      ...pair(0.54, 0.25, 1.16, [0.08, 0.035, 0.16], 3, 'box', [0.22, 0, 0]),
      // Towering swan-neck carbon GT3 rear wing + oversized endplates
      { size: [1.14, 0.055, 0.28], pos: [0, 0.86, -1.14], mask: 3 },
      ...pairExtrude(
        0.57,
        [
          [-1.30, 0.72],
          [-0.98, 0.72],
          [-0.98, 0.96],
          [-1.28, 0.94],
        ],
        0.042,
        1
      ),
      ...pairExtrude(
        0.24,
        [
          [-1.08, 0.52],
          [-0.96, 0.52],
          [-1.02, 0.87],
          [-1.12, 0.87],
        ],
        0.04,
        3
      ),
      // Rear diffuser strakes + headlights + taillights
      { size: [0.76, 0.08, 0.12], pos: [0, 0.19, -1.16], mask: 3 },
      ...pair(0.35, 0.37, 1.21, [0.22, 0.065, 0.05], 4),
      ...pair(0.35, 0.40, -1.165, [0.24, 0.065, 0.05], 5),
      ...wheelArchTrim(SPORT_WHEEL, 0.58),
      ...dualExhaust(0.24, 0.21, -1.19, 0.075),
    ],
  },

  race_rally_b: {
    id: 'race_rally_b',
    tomicaNo: 15,
    labelEn: 'Rally Group B',
    labelJa: 'ラリーカー',
    plateY: 0.30,
    wheelLayout: STD_WHEEL,
    parts: [
      // Muscular 1980s box-flared Group B rally hatch/coupe loft
      loft(
        [
          { z: -1.08, yBot: 0.21, wBot: 0.53, yBelt: 0.44, wBelt: 0.55, yTop: 0.57, wTop: 0.49, crown: 0.012 },
          { z: -0.68, yBot: 0.21, wBot: 0.56, yBelt: 0.45, wBelt: 0.58, yTop: 0.57, wTop: 0.50, crown: 0.012 },
          { z: 0.34, yBot: 0.20, wBot: 0.55, yBelt: 0.44, wBelt: 0.57, yTop: 0.56, wTop: 0.49, crown: 0.012 },
          { z: 0.78, yBot: 0.20, wBot: 0.56, yBelt: 0.42, wBelt: 0.57, yTop: 0.53, wTop: 0.48, crown: 0.01 },
          { z: 1.12, yBot: 0.21, wBot: 0.49, yBelt: 0.36, wBelt: 0.50, yTop: 0.45, wTop: 0.44, crown: 0.01 },
        ],
        0,
        28
      ),
      ...sculptedCabin(
        [
          { z: -0.92, yBot: 0.56, wBot: 0.46, yBelt: 0.64, wBelt: 0.43, yTop: 0.65, wTop: 0.40, crown: 0.01 },
          { z: -0.44, yBot: 0.56, wBot: 0.46, yBelt: 0.74, wBelt: 0.43, yTop: 0.86, wTop: 0.39, crown: 0.015 },
          { z: 0.20, yBot: 0.56, wBot: 0.46, yBelt: 0.74, wBelt: 0.43, yTop: 0.86, wTop: 0.39, crown: 0.015 },
          { z: 0.54, yBot: 0.54, wBot: 0.45, yBelt: 0.56, wBelt: 0.44, yTop: 0.57, wTop: 0.42, crown: 0.01 },
        ],
        0,
        [0.57, 0.59, 0.34],
        30
      ),
      // Front skid plate & prominent QUAD amber rally fog-lamp pod
      { size: [0.68, 0.08, 0.16], pos: [0, 0.21, 1.10], rot: [0.35, 0, 0], mask: 4 },
      { size: [0.76, 0.11, 0.10], pos: [0, 0.42, 1.13], mask: 3 },
      ...pair(0.28, 0.42, 1.17, [0.135, 0.075, 0.135], 6, 'cyl', [Math.PI / 2, 0, 0]),
      ...pair(0.11, 0.42, 1.17, [0.135, 0.075, 0.135], 6, 'cyl', [Math.PI / 2, 0, 0]),
      // Roof air scoop + twin-plane rally wing
      { size: [0.22, 0.095, 0.34], pos: [0, 0.90, 0.14], mask: 1 },
      { size: [1.02, 0.055, 0.20], pos: [0, 0.86, -0.92], mask: 1 },
      { size: [0.98, 0.045, 0.16], pos: [0, 0.72, -1.00], mask: 1 },
      ...pair(0.42, 0.74, -0.95, [0.045, 0.26, 0.18], 3),
      // Signature red rally mudflaps behind all 4 wheels
      ...pair(0.51, 0.22, -0.94, [0.18, 0.20, 0.028], 5),
      ...pair(0.51, 0.21, 0.50, [0.16, 0.18, 0.028], 5),
      ...wheelArchTrim(STD_WHEEL, 0.57),
      ...pair(0.36, 0.42, -1.085, [0.20, 0.09, 0.05], 5),
      ...dualExhaust(0.26, 0.22, -1.10, 0.075),
    ],
  },

  race_lemans: {
    id: 'race_lemans',
    tomicaNo: 16,
    labelEn: 'Le Mans Prototype',
    labelJa: 'ル・マン耐久カー',
    plateY: 0.26,
    wheelLayout: SPORT_WHEEL,
    parts: [
      // Carbon floor splitter deck
      { size: [1.10, 0.06, 2.50], pos: [0, 0.17, 0.0], mask: 3 },
      // Central narrow monocoque nose cone
      loft(
        [
          { z: -1.18, yBot: 0.19, wBot: 0.24, yBelt: 0.34, wBelt: 0.24, yTop: 0.44, wTop: 0.20, crown: 0.02 },
          { z: 0.40, yBot: 0.19, wBot: 0.25, yBelt: 0.34, wBelt: 0.25, yTop: 0.43, wTop: 0.22, crown: 0.02 },
          { z: 1.24, yBot: 0.19, wBot: 0.16, yBelt: 0.26, wBelt: 0.17, yTop: 0.31, wTop: 0.14, crown: 0.015 },
        ],
        0,
        48
      ),
      // Dual sculpted left & right endurance fender pontoons flanking the center valley!
      ...([-0.39, 0.39] as const).map((sx) =>
        loft(
          [
            { z: -1.18, yBot: 0.18, wBot: 0.16, yBelt: 0.33, wBelt: 0.17, yTop: 0.43, wTop: 0.14, crown: 0.02 },
            { z: -0.72, yBot: 0.18, wBot: 0.18, yBelt: 0.38, wBelt: 0.19, yTop: 0.48, wTop: 0.16, crown: 0.03 },
            { z: 0.20, yBot: 0.18, wBot: 0.17, yBelt: 0.32, wBelt: 0.17, yTop: 0.40, wTop: 0.15, crown: 0.02 },
            { z: 0.78, yBot: 0.18, wBot: 0.18, yBelt: 0.36, wBelt: 0.19, yTop: 0.46, wTop: 0.16, crown: 0.03 },
            { z: 1.24, yBot: 0.19, wBot: 0.16, yBelt: 0.28, wBelt: 0.17, yTop: 0.35, wTop: 0.13, crown: 0.015 },
          ],
          0,
          52,
          [sx, 0, 0]
        )
      ),
      // Sleek fighter-jet bubble canopy centered between pontoons
      { shape: 'sphere', size: [0.54, 0.36, 1.06], pos: [0, 0.46, 0.12], mask: 2 },
      // Tall extruded dorsal shark fin
      {
        shape: 'extrude',
        profileYZ: [
          [-1.12, 0.44],
          [-0.26, 0.44],
          [-0.28, 0.70],
          [-1.08, 0.66],
        ],
        extrudeWidth: 0.048,
        mask: 1,
      },
      // Full-height LMP rear wing endplates + wide dual-element wing
      { size: [1.10, 0.055, 0.26], pos: [0, 0.71, -1.16], mask: 1 },
      ...pairExtrude(
        0.55,
        [
          [-1.30, 0.32],
          [-1.02, 0.32],
          [-1.02, 0.78],
          [-1.30, 0.76],
        ],
        0.042,
        3
      ),
      // Vertical LED headlamp blades & rear light strips
      ...pair(0.41, 0.34, 1.24, [0.075, 0.16, 0.05], 4),
      ...pair(0.41, 0.36, -1.19, [0.18, 0.06, 0.05], 5),
      ...wheelArchTrim(SPORT_WHEEL, 0.56),
    ],
  },

  race_dragster: {
    id: 'race_dragster',
    tomicaNo: 17,
    labelEn: 'Turbo Dragster',
    labelJa: 'ドラッグスター',
    plateY: 0.32,
    wheelLayout: DRAG_WHEEL,
    parts: [
      // Raked pro-street muscle fastback pitched nose-down on giant rear slicks
      loft(
        [
          { z: -1.12, yBot: 0.24, wBot: 0.50, yBelt: 0.48, wBelt: 0.52, yTop: 0.58, wTop: 0.46, crown: 0.015 },
          { z: -0.62, yBot: 0.23, wBot: 0.54, yBelt: 0.48, wBelt: 0.56, yTop: 0.59, wTop: 0.48, crown: 0.015 },
          { z: 0.30, yBot: 0.20, wBot: 0.50, yBelt: 0.42, wBelt: 0.52, yTop: 0.52, wTop: 0.46, crown: 0.015 },
          { z: 0.88, yBot: 0.19, wBot: 0.49, yBelt: 0.38, wBelt: 0.50, yTop: 0.47, wTop: 0.44, crown: 0.015 },
          { z: 1.24, yBot: 0.19, wBot: 0.46, yBelt: 0.34, wBelt: 0.47, yTop: 0.42, wTop: 0.42, crown: 0.01 },
        ],
        0,
        36
      ),
      // Chopped pro-street fastback greenhouse
      ...sculptedCabin(
        [
          { z: -0.92, yBot: 0.57, wBot: 0.42, yBelt: 0.62, wBelt: 0.39, yTop: 0.63, wTop: 0.36, crown: 0.01 },
          { z: -0.44, yBot: 0.57, wBot: 0.43, yBelt: 0.72, wBelt: 0.39, yTop: 0.79, wTop: 0.36, crown: 0.018 },
          { z: 0.06, yBot: 0.55, wBot: 0.43, yBelt: 0.70, wBelt: 0.39, yTop: 0.77, wTop: 0.36, crown: 0.018 },
          { z: 0.36, yBot: 0.51, wBot: 0.42, yBelt: 0.53, wBelt: 0.40, yTop: 0.54, wTop: 0.38, crown: 0.01 },
        ],
        0,
        [0.54, 0.55, 0.22],
        34
      ),
      // Huge chrome V8 supercharger blower + triple red butterfly scoop
      { size: [0.34, 0.22, 0.40], pos: [0, 0.61, 0.62], mask: 4 },
      { size: [0.38, 0.09, 0.24], pos: [0, 0.74, 0.64], mask: 5 },
      { size: [0.32, 0.045, 0.05], pos: [0, 0.74, 0.77], mask: 3 },
      // Twin full-length chrome side exhaust pipes
      ...pair(0.54, 0.26, -0.04, [0.085, 0.96, 0.085], 4, 'cyl', [Math.PI / 2, 0, 0]),
      // Chrome wheelie bar + tiny caster wheels (stays safely under 2.95m total length!)
      ...pair(0.22, 0.22, -1.27, [0.045, 0.045, 0.34], 4),
      ...pair(0.22, 0.16, -1.42, [0.09, 0.045, 0.09], 3, 'cyl', [0, 0, Math.PI / 2]),
      ...pair(0.32, 0.34, 1.24, [0.16, 0.07, 0.16], 4, 'cyl', [Math.PI / 2, 0, 0]),
      ...pair(0.32, 0.45, -1.12, [0.22, 0.08, 0.05], 5),
      ...wheelArchTrim(DRAG_WHEEL, 0.55),
    ],
  },

  race_shinkansen: {
    id: 'race_shinkansen',
    tomicaNo: 18,
    labelEn: 'Shinkansen Bullet',
    labelJa: '新幹線スピードカー',
    plateY: 0.29,
    wheelLayout: SPORT_WHEEL,
    parts: [
      // Silky aerodynamic N700S/E5 duckbill bullet-train nose loft
      loft(
        [
          { z: -1.16, yBot: 0.20, wBot: 0.48, yBelt: 0.40, wBelt: 0.50, yTop: 0.54, wTop: 0.42, crown: 0.04 },
          { z: -0.40, yBot: 0.20, wBot: 0.50, yBelt: 0.42, wBelt: 0.52, yTop: 0.56, wTop: 0.44, crown: 0.045 },
          { z: 0.32, yBot: 0.20, wBot: 0.49, yBelt: 0.40, wBelt: 0.50, yTop: 0.51, wTop: 0.41, crown: 0.045 },
          { z: 0.80, yBot: 0.20, wBot: 0.43, yBelt: 0.34, wBelt: 0.43, yTop: 0.41, wTop: 0.33, crown: 0.035 },
          { z: 1.14, yBot: 0.21, wBot: 0.31, yBelt: 0.28, wBelt: 0.30, yTop: 0.32, wTop: 0.22, crown: 0.02 },
          { z: 1.32, yBot: 0.21, wBot: 0.16, yBelt: 0.24, wBelt: 0.15, yTop: 0.26, wTop: 0.10, crown: 0.01 },
        ],
        0,
        62
      ),
      // Iconic sweeping Shinkansen horizontal speed stripe
      { size: [1.04, 0.075, 2.02], pos: [0, 0.36, -0.10], mask: 1 },
      { size: [0.80, 0.06, 0.44], pos: [0, 0.32, 0.96], mask: 1 },
      // Streamlined train-driver cockpit bubble canopy
      { shape: 'sphere', size: [0.68, 0.32, 0.98], pos: [0, 0.52, 0.08], mask: 2 },
      // Rear aero stabilizer fin
      {
        shape: 'extrude',
        profileYZ: [
          [-1.14, 0.54],
          [-0.64, 0.54],
          [-0.78, 0.72],
          [-1.10, 0.70],
        ],
        extrudeWidth: 0.055,
        mask: 1,
      },
      ...pair(0.28, 0.36, 1.12, [0.16, 0.06, 0.08], 4),
      ...pair(0.30, 0.38, -1.16, [0.20, 0.075, 0.05], 5),
      ...wheelArchTrim(SPORT_WHEEL, 0.51),
    ],
  },

  // =========================================================================
  // RETRO & OFF-ROAD (No. 19–24)
  // =========================================================================
  retro_jimny: {
    id: 'retro_jimny',
    tomicaNo: 19,
    labelEn: 'Jimny 4x4',
    labelJa: 'ジムニー4x4',
    plateY: 0.34,
    wheelLayout: COMPACT_WHEEL,
    parts: [
      // Cute boxy upright Suzuki Jimny JB64 lower body loft
      loft(
        [
          { z: -0.96, yBot: 0.23, wBot: 0.49, yBelt: 0.46, wBelt: 0.50, yTop: 0.59, wTop: 0.48, crown: 0.01 },
          { z: 0.36, yBot: 0.23, wBot: 0.49, yBelt: 0.46, wBelt: 0.50, yTop: 0.59, wTop: 0.48, crown: 0.01 },
          { z: 0.96, yBot: 0.24, wBot: 0.48, yBelt: 0.46, wBelt: 0.49, yTop: 0.57, wTop: 0.46, crown: 0.01 },
        ],
        0,
        28
      ),
      // Bold black trapezoidal rugged fender flares
      ...pair(0.51, 0.31, COMPACT_WHEEL.frontZ, [0.11, 0.24, 0.50], 3),
      ...pair(0.51, 0.31, COMPACT_WHEEL.rearZ, [0.11, 0.24, 0.50], 3),
      // Chunky off-road bumpers
      { size: [1.06, 0.11, 0.13], pos: [0, 0.25, 0.98], mask: 3 },
      { size: [1.06, 0.11, 0.13], pos: [0, 0.25, -0.98], mask: 3 },
      // Upright boxy greenhouse with flat roof
      ...sculptedCabin(
        [
          { z: -0.90, yBot: 0.58, wBot: 0.46, yBelt: 0.78, wBelt: 0.45, yTop: 0.96, wTop: 0.42, crown: 0.01 },
          { z: 0.24, yBot: 0.58, wBot: 0.46, yBelt: 0.78, wBelt: 0.45, yTop: 0.96, wTop: 0.42, crown: 0.01 },
          { z: 0.40, yBot: 0.57, wBot: 0.46, yBelt: 0.59, wBelt: 0.45, yTop: 0.60, wTop: 0.43, crown: 0.01 },
        ],
        0,
        [0.56, 0.66, 0.30],
        28
      ),
      // Expedition roof rack bars
      ...pair(0.39, 1.03, -0.32, [0.04, 0.045, 0.98], 3),
      ...[-0.78, -0.48, -0.18, 0.12].map((rz) => ({
        size: [0.80, 0.035, 0.04] as [number, number, number],
        pos: [0, 1.03, rz] as [number, number, number],
        mask: 3 as TomicaPartMask,
      })),
      // Iconic 5-slot upright front grille flanked by round chrome headlights
      { size: [0.76, 0.19, 0.05], pos: [0, 0.47, 0.96], mask: 3 },
      ...[-0.18, -0.09, 0, 0.09, 0.18].map((gx) => ({
        size: [0.032, 0.13, 0.06] as [number, number, number],
        pos: [gx, 0.47, 0.975] as [number, number, number],
        mask: 0 as TomicaPartMask,
      })),
      ...pair(0.30, 0.47, 0.98, [0.145, 0.06, 0.145], 4, 'cyl', [Math.PI / 2, 0, 0]),
      // Signature tailgate-mounted full-size spare tire
      { shape: 'cyl', size: [0.40, 0.16, 0.40], pos: [0, 0.55, -1.03], rot: [Math.PI / 2, 0, 0], mask: 3 },
      { shape: 'cyl', size: [0.22, 0.175, 0.22], pos: [0, 0.55, -1.03], rot: [Math.PI / 2, 0, 0], mask: 4 },
      ...pair(0.36, 0.37, -0.97, [0.18, 0.08, 0.05], 5),
    ],
  },

  retro_beetle: {
    id: 'retro_beetle',
    tomicaNo: 20,
    labelEn: 'Classic Beetle',
    labelJa: 'クラシックビートル',
    plateY: 0.30,
    wheelLayout: STD_WHEEL,
    parts: [
      // Iconic smooth curved turtle-shell Beetle body loft (high crease smoothing!)
      loft(
        [
          { z: -1.02, yBot: 0.23, wBot: 0.36, yBelt: 0.38, wBelt: 0.40, yTop: 0.48, wTop: 0.32, crown: 0.04 },
          { z: -0.78, yBot: 0.22, wBot: 0.40, yBelt: 0.48, wBelt: 0.44, yTop: 0.68, wTop: 0.34, crown: 0.05 },
          { z: -0.34, yBot: 0.22, wBot: 0.41, yBelt: 0.56, wBelt: 0.46, yTop: 0.87, wTop: 0.34, crown: 0.065 },
          { z: 0.12, yBot: 0.22, wBot: 0.41, yBelt: 0.56, wBelt: 0.46, yTop: 0.87, wTop: 0.34, crown: 0.065 },
          { z: 0.52, yBot: 0.22, wBot: 0.40, yBelt: 0.49, wBelt: 0.43, yTop: 0.55, wTop: 0.34, crown: 0.045 },
          { z: 0.88, yBot: 0.22, wBot: 0.36, yBelt: 0.39, wBelt: 0.37, yTop: 0.45, wTop: 0.28, crown: 0.04 },
          { z: 1.06, yBot: 0.23, wBot: 0.24, yBelt: 0.30, wBelt: 0.25, yTop: 0.34, wTop: 0.18, crown: 0.025 },
        ],
        0,
        66
      ),
      // Tinted cabin windows + oval rear window hugging the dome
      { shape: 'sphere', size: [0.85, 0.38, 0.96], pos: [0, 0.69, -0.06], mask: 2 },
      // Four big separate rounded teardrop fenders + black running boards
      ...pair(0.42, 0.30, STD_WHEEL.frontZ, [0.28, 0.36, 0.62], 0, 'sphere'),
      ...pair(0.42, 0.30, STD_WHEEL.rearZ, [0.28, 0.36, 0.62], 0, 'sphere'),
      ...pair(0.46, 0.21, 0, [0.16, 0.04, 0.86], 3),
      // Bug-eye round headlights nested onto the front fenders
      ...pair(0.40, 0.41, 0.95, [0.155, 0.09, 0.155], 4, 'cyl', [Math.PI / 2, 0, 0]),
      // Gleaming chrome curved blade bumpers with overriders
      { size: [1.02, 0.065, 0.08], pos: [0, 0.25, 1.09], mask: 4 },
      { size: [1.02, 0.065, 0.08], pos: [0, 0.25, -1.07], mask: 4 },
      ...pair(0.28, 0.28, 1.11, [0.055, 0.12, 0.06], 4),
      ...pair(0.28, 0.28, -1.09, [0.055, 0.12, 0.06], 4),
      ...pair(0.38, 0.37, -1.00, [0.11, 0.12, 0.07], 5),
      ...dualExhaust(0.18, 0.19, -1.06, 0.055),
    ],
  },

  retro_mini: {
    id: 'retro_mini',
    tomicaNo: 21,
    labelEn: 'Mini Rally',
    labelJa: 'ミニクーパー',
    plateY: 0.28,
    wheelLayout: COMPACT_WHEEL,
    parts: [
      // Cheeky compact British Austin Mini hatch loft
      loft(
        [
          { z: -0.96, yBot: 0.19, wBot: 0.48, yBelt: 0.41, wBelt: 0.50, yTop: 0.52, wTop: 0.45, crown: 0.015 },
          { z: -0.58, yBot: 0.19, wBot: 0.50, yBelt: 0.42, wBelt: 0.51, yTop: 0.53, wTop: 0.46, crown: 0.015 },
          { z: 0.34, yBot: 0.19, wBot: 0.50, yBelt: 0.42, wBelt: 0.51, yTop: 0.53, wTop: 0.46, crown: 0.018 },
          { z: 0.72, yBot: 0.19, wBot: 0.49, yBelt: 0.40, wBelt: 0.50, yTop: 0.49, wTop: 0.44, crown: 0.02 },
          { z: 0.99, yBot: 0.20, wBot: 0.44, yBelt: 0.34, wBelt: 0.46, yTop: 0.43, wTop: 0.40, crown: 0.015 },
        ],
        0,
        42
      ),
      // Contrasting accent-painted flat Mini roof (`mask: 1`)
      ...sculptedCabin(
        [
          { z: -0.82, yBot: 0.51, wBot: 0.44, yBelt: 0.70, wBelt: 0.42, yTop: 0.84, wTop: 0.39, crown: 0.018 },
          { z: 0.24, yBot: 0.51, wBot: 0.44, yBelt: 0.70, wBelt: 0.42, yTop: 0.84, wTop: 0.39, crown: 0.018 },
          { z: 0.40, yBot: 0.51, wBot: 0.44, yBelt: 0.52, wBelt: 0.43, yTop: 0.53, wTop: 0.41, crown: 0.01 },
        ],
        1,
        [0.54, 0.56, 0.28],
        38
      ),
      // Twin bonnet racing stripes + chrome bumpers
      ...pair(0.18, 0.50, 0.66, [0.10, 0.025, 0.58], 1, 'box', [0.14, 0, 0]),
      { size: [0.98, 0.055, 0.08], pos: [0, 0.23, 1.00], mask: 4 },
      { size: [0.98, 0.055, 0.08], pos: [0, 0.23, -0.97], mask: 4 },
      // Chrome oval front grille + big round headlights + twin rally spotlights
      { size: [0.44, 0.13, 0.05], pos: [0, 0.36, 0.99], mask: 4 },
      ...pair(0.32, 0.41, 0.98, [0.145, 0.06, 0.145], 4, 'cyl', [Math.PI / 2, 0, 0]),
      ...pair(0.11, 0.35, 1.03, [0.11, 0.06, 0.11], 4, 'cyl', [Math.PI / 2, 0, 0]),
      ...pair(0.38, 0.39, -0.965, [0.10, 0.14, 0.05], 5),
      ...wheelArchTrim(COMPACT_WHEEL, 0.52),
      ...dualExhaust(0.0, 0.19, -0.98, 0.055),
    ],
  },

  retro_camper: {
    id: 'retro_camper',
    tomicaNo: 22,
    labelEn: 'VW Camper Van',
    labelJa: 'レトロキャンパー',
    plateY: 0.30,
    wheelLayout: TRUCK_WHEEL,
    parts: [
      // Lower body shell (primary paint `mask: 0`)
      loft(
        [
          { z: -1.20, yBot: 0.24, wBot: 0.51, yBelt: 0.46, wBelt: 0.53, yTop: 0.62, wTop: 0.52, crown: 0.01 },
          { z: 1.08, yBot: 0.24, wBot: 0.51, yBelt: 0.46, wBelt: 0.53, yTop: 0.62, wTop: 0.52, crown: 0.01 },
          { z: 1.22, yBot: 0.25, wBot: 0.47, yBelt: 0.45, wBelt: 0.49, yTop: 0.60, wTop: 0.47, crown: 0.02 },
        ],
        0,
        48
      ),
      // Upper body shell (two-tone accent paint `mask: 1`)
      loft(
        [
          { z: -1.19, yBot: 0.61, wBot: 0.51, yBelt: 0.84, wBelt: 0.50, yTop: 1.02, wTop: 0.44, crown: 0.045 },
          { z: 1.07, yBot: 0.61, wBot: 0.51, yBelt: 0.84, wBelt: 0.50, yTop: 1.02, wTop: 0.44, crown: 0.045 },
          { z: 1.20, yBot: 0.60, wBot: 0.47, yBelt: 0.78, wBelt: 0.46, yTop: 0.94, wTop: 0.40, crown: 0.035 },
        ],
        1,
        52
      ),
      // Signature VW Type 2 V-shaped front nose chevron accent
      { size: [0.10, 0.36, 0.05], pos: [-0.21, 0.48, 1.20], rot: [0, 0, 0.78], mask: 1 },
      { size: [0.10, 0.36, 0.05], pos: [0.21, 0.48, 1.20], rot: [0, 0, -0.78], mask: 1 },
      // Multi-pane side windows + classic split front windshield
      { size: [1.045, 0.24, 2.02], pos: [0, 0.79, -0.02], mask: 2 },
      ...[-0.64, -0.10, 0.44].flatMap((wz) => pair(0.525, 0.79, wz, [0.025, 0.26, 0.055], 1)),
      { size: [0.88, 0.22, 0.06], pos: [0, 0.79, 1.18], rot: [-0.18, 0, 0], mask: 2 },
      { size: [0.04, 0.24, 0.075], pos: [0, 0.79, 1.185], rot: [-0.18, 0, 0], mask: 1 },
      // Large chrome round VW front emblem + round headlights + chrome bumpers
      { shape: 'cyl', size: [0.20, 0.05, 0.20], pos: [0, 0.48, 1.225], rot: [Math.PI / 2, 0, 0], mask: 4 },
      ...pair(0.36, 0.39, 1.22, [0.15, 0.06, 0.15], 4, 'cyl', [Math.PI / 2, 0, 0]),
      { size: [1.08, 0.07, 0.09], pos: [0, 0.26, 1.24], mask: 4 },
      { size: [1.08, 0.07, 0.09], pos: [0, 0.26, -1.23], mask: 4 },
      ...pair(0.36, 0.36, -1.21, [0.13, 0.11, 0.05], 5),
      // Chrome roof rack + sculpted tapered surfboard with racing stripe!
      ...pair(0.30, 1.07, -0.12, [0.035, 0.03, 1.10], 4),
      { shape: 'sphere', size: [0.30, 0.065, 1.66], pos: [0.16, 1.10, -0.06], mask: 6 },
      { size: [0.09, 0.072, 1.32], pos: [0.16, 1.10, -0.06], mask: 1 },
    ],
  },

  retro_buggy: {
    id: 'retro_buggy',
    tomicaNo: 23,
    labelEn: 'Beach Buggy',
    labelJa: 'ビーチバギー',
    plateY: 0.32,
    wheelLayout: COMPACT_WHEEL,
    parts: [
      // Sculpted upturned boat-hull fiberglass dune buggy loft
      loft(
        [
          { z: -0.94, yBot: 0.25, wBot: 0.34, yBelt: 0.36, wBelt: 0.44, yTop: 0.43, wTop: 0.40, crown: 0.015 },
          { z: -0.32, yBot: 0.23, wBot: 0.38, yBelt: 0.34, wBelt: 0.46, yTop: 0.40, wTop: 0.42, crown: 0.01 },
          { z: 0.34, yBot: 0.24, wBot: 0.38, yBelt: 0.39, wBelt: 0.45, yTop: 0.49, wTop: 0.38, crown: 0.025 },
          { z: 0.90, yBot: 0.28, wBot: 0.26, yBelt: 0.38, wBelt: 0.31, yTop: 0.44, wTop: 0.24, crown: 0.02 },
        ],
        0,
        52
      ),
      // Flared dune buggy fenders
      ...pair(0.46, 0.36, COMPACT_WHEEL.frontZ, [0.22, 0.14, 0.50], 0, 'sphere'),
      ...pair(0.48, 0.38, COMPACT_WHEEL.rearZ, [0.24, 0.16, 0.54], 0, 'sphere'),
      // Twin dark bucket seat backs inside open tub
      ...pair(0.18, 0.50, -0.22, [0.24, 0.28, 0.12], 3, 'box', [-0.22, 0, 0]),
      // Exposed angled tubular chrome roll cage arching over cockpit
      ...pair(0.34, 0.68, 0.24, [0.055, 0.52, 0.055], 4, 'cyl', [-0.28, 0, 0]),
      ...pair(0.34, 0.68, -0.58, [0.055, 0.52, 0.055], 4, 'cyl', [0.22, 0, 0]),
      ...pair(0.34, 0.91, -0.17, [0.055, 0.72, 0.055], 4, 'cyl', [Math.PI / 2, 0, 0]),
      { size: [0.74, 0.05, 0.68], pos: [0, 0.915, -0.17], mask: 1 },
      // Exposed rear air-cooled chrome flat-4 engine + twin upturned chrome stinger exhausts
      { size: [0.46, 0.22, 0.38], pos: [0, 0.49, -0.78], mask: 4 },
      ...pair(0.16, 0.58, -0.96, [0.065, 0.38, 0.065], 4, 'cyl', [-0.72, 0, 0]),
      // Front chrome bull-bar + twin oversized amber desert spotlights
      { size: [0.72, 0.055, 0.055], pos: [0, 0.36, 0.98], mask: 4 },
      ...pair(0.22, 0.48, 0.96, [0.16, 0.08, 0.16], 6, 'cyl', [Math.PI / 2, 0, 0]),
      ...pair(0.28, 0.41, -0.95, [0.12, 0.06, 0.12], 5, 'cyl', [Math.PI / 2, 0, 0]),
    ],
  },

  retro_monster4x4: {
    id: 'retro_monster4x4',
    tomicaNo: 24,
    labelEn: 'Monster 4x4',
    labelJa: 'モンスター4x4',
    plateY: 0.44,
    wheelLayout: MONSTER_WHEEL,
    parts: [
      // Heavy dark lifted ladder chassis frame, solid axles & suspension struts
      { size: [0.76, 0.14, 2.18], pos: [0, 0.30, 0], mask: 3 },
      { shape: 'cyl', size: [0.09, 1.08, 0.09], pos: [0, 0.15, MONSTER_WHEEL.frontZ], rot: [0, 0, Math.PI / 2], mask: 3 },
      { shape: 'cyl', size: [0.09, 1.08, 0.09], pos: [0, 0.15, MONSTER_WHEEL.rearZ], rot: [0, 0, Math.PI / 2], mask: 3 },
      ...pair(0.32, 0.25, MONSTER_WHEEL.frontZ, [0.06, 0.24, 0.06], 4),
      ...pair(0.32, 0.25, MONSTER_WHEEL.rearZ, [0.06, 0.24, 0.06], 4),
      // Square-body lifted pickup lower body loft
      loft(
        [
          { z: -1.16, yBot: 0.38, wBot: 0.51, yBelt: 0.58, wBelt: 0.53, yTop: 0.72, wTop: 0.51, crown: 0.01 },
          { z: 0.44, yBot: 0.38, wBot: 0.51, yBelt: 0.58, wBelt: 0.53, yTop: 0.72, wTop: 0.51, crown: 0.01 },
          { z: 1.16, yBot: 0.39, wBot: 0.50, yBelt: 0.58, wBelt: 0.52, yTop: 0.70, wTop: 0.48, crown: 0.015 },
        ],
        0,
        28
      ),
      // Recessed dark pickup truck bed liner
      { size: [0.88, 0.05, 0.86], pos: [0, 0.725, -0.68], mask: 3 },
      // Forward pickup crew cab loft + wrap glass
      ...sculptedCabin(
        [
          { z: -0.22, yBot: 0.71, wBot: 0.48, yBelt: 0.90, wBelt: 0.46, yTop: 1.07, wTop: 0.42, crown: 0.012 },
          { z: 0.46, yBot: 0.71, wBot: 0.48, yBelt: 0.90, wBelt: 0.46, yTop: 1.07, wTop: 0.42, crown: 0.012 },
          { z: 0.66, yBot: 0.70, wBot: 0.47, yBelt: 0.72, wBelt: 0.46, yTop: 0.73, wTop: 0.44, crown: 0.01 },
        ],
        0,
        [0.58, 0.78, 0.46],
        30
      ),
      // Chrome bed roll bar + quad amber roof floodlights
      ...pair(0.40, 0.92, -0.28, [0.055, 0.42, 0.055], 4),
      { size: [0.86, 0.055, 0.055], pos: [0, 1.14, -0.28], mask: 4 },
      ...pair(0.28, 1.20, -0.28, [0.10, 0.10, 0.07], 6),
      ...pair(0.10, 1.20, -0.28, [0.10, 0.10, 0.07], 6),
      // Bold chrome slotted front grille + heavy-duty chrome bull-bar & step bumper
      { size: [0.68, 0.19, 0.05], pos: [0, 0.56, 1.16], mask: 4 },
      { size: [1.14, 0.12, 0.14], pos: [0, 0.42, 1.20], mask: 4 },
      { size: [1.14, 0.12, 0.14], pos: [0, 0.42, -1.20], mask: 4 },
      ...pair(0.28, 0.58, 1.24, [0.05, 0.24, 0.05], 4),
      { size: [0.60, 0.05, 0.05], pos: [0, 0.68, 1.24], mask: 4 },
      ...pair(0.36, 0.58, 1.175, [0.16, 0.11, 0.05], 4),
      ...pair(0.36, 0.58, -1.175, [0.16, 0.11, 0.05], 5),
    ],
  },
};

export const TOMICA_BODY_IDS: readonly string[] = Object.keys(TOMICA_BLUEPRINTS);

export function getTomicaWheelLayout(bodyId?: string): TomicaWheelLayout {
  if (bodyId && TOMICA_BLUEPRINTS[bodyId]) {
    return TOMICA_BLUEPRINTS[bodyId].wheelLayout;
  }
  return STD_WHEEL;
}

/**
 * Compiles any Tomica blueprint into a single non-indexed BufferGeometry
 * with `position`, `normal`, and `aPartMask` attributes (1 draw call total for the entire body!).
 */
export function compileTomicaBodyGeometry(bodyId: string, scale = 1.0): THREE.BufferGeometry {
  const bp = TOMICA_BLUEPRINTS[bodyId] || TOMICA_BLUEPRINTS.jdm_gtr;
  const parts = bp.parts;

  const tempGeos: THREE.BufferGeometry[] = [];
  const mat4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const posVec = new THREE.Vector3();
  const sclVec = new THREE.Vector3(scale, scale, scale);

  let totalVerts = 0;

  for (const p of parts) {
    let raw: THREE.BufferGeometry;
    if (p.shape === 'loft' && p.stations && p.stations.length >= 2) {
      raw = buildSymmetricLoftGeometry(p.stations, p.creaseDeg ?? 42);
    } else if (p.shape === 'extrude' && p.profileYZ && p.profileYZ.length >= 3) {
      raw = buildExtrudedSideProfileGeometry(p.profileYZ, p.extrudeWidth ?? 0.06, p.bevel ?? 0);
    } else if (p.shape === 'cyl') {
      const sz = p.size ?? [0.1, 0.1, 0.1];
      raw = new THREE.CylinderGeometry(sz[0] * 0.5, sz[2] * 0.5, sz[1], 10);
    } else if (p.shape === 'sphere') {
      const sz = p.size ?? [0.2, 0.2, 0.2];
      raw = new THREE.SphereGeometry(0.5, 10, 7);
      raw.scale(sz[0], sz[1], sz[2]);
    } else {
      const sz = p.size ?? [0.2, 0.2, 0.2];
      raw = new THREE.BoxGeometry(sz[0], sz[1], sz[2]);
    }

    const nonIdx = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();
    if (!nonIdx.getAttribute('normal')) {
      nonIdx.computeVertexNormals();
    }

    const pPos = p.pos ?? [0, 0, 0];
    posVec.set(pPos[0] * scale, pPos[1] * scale, pPos[2] * scale);
    if (p.rot) {
      euler.set(p.rot[0], p.rot[1], p.rot[2], 'XYZ');
      quat.setFromEuler(euler);
    } else {
      quat.identity();
    }
    mat4.compose(posVec, quat, sclVec);
    nonIdx.applyMatrix4(mat4);

    const count = nonIdx.getAttribute('position').count;
    totalVerts += count;
    nonIdx.userData.partMask = p.mask;
    tempGeos.push(nonIdx);
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const partMasks = new Float32Array(totalVerts);

  let offset = 0;
  for (const g of tempGeos) {
    const posAttr = g.getAttribute('position') as THREE.BufferAttribute;
    const normAttr = g.getAttribute('normal') as THREE.BufferAttribute;
    const count = posAttr.count;
    const maskVal = g.userData.partMask as number;

    positions.set(posAttr.array as Float32Array, offset * 3);
    normals.set(normAttr.array as Float32Array, offset * 3);
    partMasks.fill(maskVal, offset, offset + count);

    offset += count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('aPartMask', new THREE.BufferAttribute(partMasks, 1));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}
