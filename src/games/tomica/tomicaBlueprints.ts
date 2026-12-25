import * as THREE from 'three';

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
  shape?: 'box' | 'cyl' | 'sphere';
  size: [number, number, number]; // box: w,h,d | cyl: rx,len,rz (diameter x/z, height y) | sphere: sx,sy,sz
  pos: [number, number, number];
  rot?: [number, number, number]; // radians XYZ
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
  parts: TomicaBoxPart[];
}

const STD_WHEEL: TomicaWheelLayout = {
  wheelRadius: 0.205,
  rearWheelScale: 1.0,
  frontZ: 0.70,
  rearZ: -0.70,
  halfTrackX: 0.52,
  chassisLiftY: 0,
};

const SPORT_WHEEL: TomicaWheelLayout = {
  wheelRadius: 0.20,
  rearWheelScale: 1.0,
  frontZ: 0.72,
  rearZ: -0.71,
  halfTrackX: 0.54,
  chassisLiftY: -0.02,
};

const COMPACT_WHEEL: TomicaWheelLayout = {
  wheelRadius: 0.20,
  rearWheelScale: 1.0,
  frontZ: 0.62,
  rearZ: -0.62,
  halfTrackX: 0.50,
  chassisLiftY: 0,
};

const TRUCK_WHEEL: TomicaWheelLayout = {
  wheelRadius: 0.22,
  rearWheelScale: 1.0,
  frontZ: 0.76,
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
  frontZ: 0.76,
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

// Common Tomica diecast coupe/sedan lower body with rocker skirts, diffuser,
// intake grille, wheel-arch cutouts, headlights, taillights, and dual exhaust tips.
function baseTomicaSedan(
  len = 2.34,
  w = 1.04,
  bodyH = 0.32,
  y = 0.36,
  wl: TomicaWheelLayout = STD_WHEEL
): TomicaBoxPart[] {
  return [
    // Main diecast lower body
    { size: [w, bodyH, len], pos: [0, y, 0], mask: 0 },
    // Dark lower rocker skirt & front/rear bumpers
    { size: [w + 0.03, 0.09, len - 0.10], pos: [0, y - bodyH * 0.44, 0], mask: 3 },
    { size: [w + 0.04, 0.12, 0.14], pos: [0, y - bodyH * 0.32, len * 0.5 - 0.02], mask: 3 },
    { size: [w + 0.04, 0.12, 0.14], pos: [0, y - bodyH * 0.32, -len * 0.5 + 0.02], mask: 3 },
    // Front intake grille
    { size: [w * 0.44, 0.10, 0.05], pos: [0, y - 0.06, len * 0.5 + 0.015], mask: 3 },
    // Rear diffuser + dual chrome exhaust tips
    { size: [w * 0.62, 0.08, 0.08], pos: [0, y - bodyH * 0.44, -len * 0.5 - 0.01], mask: 3 },
    ...pair(w * 0.24, y - bodyH * 0.42, -len * 0.5 - 0.04, [0.075, 0.10, 0.075], 4, 'cyl', [Math.PI / 2, 0, 0]),
    // Subtle dark wheel-well arches so tires tuck cleanly into body
    ...pair(w * 0.49, wl.wheelRadius + 0.05, wl.frontZ, [0.08, 0.24, wl.wheelRadius * 2.18], 3),
    ...pair(w * 0.49, wl.wheelRadius + 0.05, wl.rearZ, [0.08, 0.24, wl.wheelRadius * 2.18], 3),
    // Crisp wrap headlights & taillights
    ...pair(w * 0.35, y + 0.04, len * 0.5 + 0.01, [0.22, 0.09, 0.05], 4),
    ...pair(w * 0.35, y + 0.04, -len * 0.5 - 0.01, [0.24, 0.08, 0.05], 5),
  ];
}

// Sleek Tomica enclosed tinted-glass greenhouse with sloped windshield, rear glass, and side mirrors
function tomicaCabin(
  roofW = 0.88,
  roofLen = 0.96,
  baseY = 0.52,
  cabH = 0.28,
  zCenter = -0.10,
  mirrorX = 0.57,
  withMirrors = true
): TomicaBoxPart[] {
  const glassW = roofW + 0.02;
  const parts: TomicaBoxPart[] = [
    // Inner dark cabin core
    { size: [roofW - 0.02, cabH * 0.86, roofLen - 0.08], pos: [0, baseY + cabH * 0.43, zCenter], mask: 2 },
    // Roof cap
    { size: [roofW, 0.06, roofLen - 0.10], pos: [0, baseY + cabH - 0.02, zCenter - 0.02], mask: 0 },
    // Sloped front windshield
    {
      size: [glassW - 0.02, cabH * 0.95, 0.28],
      pos: [0, baseY + cabH * 0.44, zCenter + roofLen * 0.5 + 0.03],
      rot: [-0.52, 0, 0],
      mask: 2,
    },
    // Sloped rear window
    {
      size: [glassW - 0.02, cabH * 0.92, 0.30],
      pos: [0, baseY + cabH * 0.44, zCenter - roofLen * 0.5 - 0.04],
      rot: [0.56, 0, 0],
      mask: 2,
    },
  ];
  if (withMirrors) {
    parts.push(...pair(mirrorX, baseY + 0.06, zCenter + roofLen * 0.38, [0.10, 0.065, 0.07], 3));
  }
  return parts;
}

function stripeTop(len = 2.28, w = 0.18, y = 0.535, z = 0): TomicaBoxPart {
  return { size: [w, 0.024, len], pos: [0, y, z], mask: 1 };
}

export const TOMICA_BLUEPRINTS: Record<string, TomicaBlueprint> = {
  // 0. Starter Formula Kart (only open-cockpit racer with a visible driver helmet!)
  formula_kart: {
    id: 'formula_kart',
    labelEn: 'Formula Kart',
    labelJa: 'フォーミュラカート',
    wheelLayout: {
      wheelRadius: 0.20,
      rearWheelScale: 1.08,
      frontZ: 0.72,
      rearZ: -0.71,
      halfTrackX: 0.56,
      chassisLiftY: -0.02,
    },
    parts: [
      { size: [0.90, 0.10, 2.18], pos: [0, 0.18, 0.02], mask: 3 },
      { size: [0.58, 0.22, 1.24], pos: [0, 0.32, 0.38], rot: [0.14, 0, 0], mask: 0 },
      { size: [1.14, 0.07, 0.28], pos: [0, 0.17, 1.06], mask: 1 },
      ...pair(0.56, 0.24, 1.06, [0.05, 0.18, 0.30], 1),
      ...pair(0.28, 0.28, -0.02, [0.28, 0.26, 1.04], 0),
      ...pair(0.28, 0.42, -0.02, [0.16, 0.045, 0.90], 1),
      { size: [0.36, 0.32, 0.68], pos: [0, 0.42, -0.58], mask: 0 },
      { size: [0.07, 0.24, 0.48], pos: [0, 0.64, -0.62], mask: 1 },
      { size: [1.10, 0.07, 0.30], pos: [0, 0.78, -0.96], mask: 3 },
      ...pair(0.54, 0.76, -0.96, [0.05, 0.26, 0.32], 1),
      ...pair(0.18, 0.55, -0.92, [0.045, 0.38, 0.14], 3),
      // Driver racing helmet (exclusively on open-cockpit starter kart)
      { shape: 'sphere', size: [0.34, 0.32, 0.38], pos: [0, 0.68, -0.06], mask: 4 },
      { size: [0.30, 0.11, 0.12], pos: [0, 0.69, 0.12], mask: 2 },
    ],
  },

  // JDM STREET LEGENDS (No. 01–06)
  jdm_gtr: {
    id: 'jdm_gtr',
    tomicaNo: 1,
    labelEn: 'Skyline GT-R',
    labelJa: 'スカイラインGT-R',
    wheelLayout: SPORT_WHEEL,
    parts: [
      ...baseTomicaSedan(2.38, 1.06, 0.32, 0.36, SPORT_WHEEL),
      ...tomicaCabin(0.88, 1.02, 0.52, 0.28, -0.10, 0.58),
      stripeTop(2.34, 0.16, 0.528),
      // Iconic quad round taillights
      ...pair(0.37, 0.39, -1.20, [0.10, 0.05, 0.10], 5, 'cyl', [Math.PI / 2, 0, 0]),
      ...pair(0.23, 0.39, -1.20, [0.10, 0.05, 0.10], 5, 'cyl', [Math.PI / 2, 0, 0]),
      // Classic box GT-R rear wing
      { size: [1.02, 0.06, 0.22], pos: [0, 0.72, -1.04], mask: 1 },
      ...pair(0.40, 0.61, -1.04, [0.05, 0.20, 0.14], 0),
    ],
  },
  jdm_ae86: {
    id: 'jdm_ae86',
    tomicaNo: 2,
    labelEn: 'AE86 Trueno',
    labelJa: 'AE86 トレノ',
    wheelLayout: STD_WHEEL,
    parts: [
      ...baseTomicaSedan(2.26, 1.02, 0.31, 0.35, STD_WHEEL),
      // Two-tone panda lower body stripe
      { size: [1.04, 0.11, 2.24], pos: [0, 0.24, 0], mask: 3 },
      ...tomicaCabin(0.86, 1.06, 0.50, 0.29, -0.16, 0.55),
      // Pop-up headlight pods
      ...pair(0.34, 0.51, 0.96, [0.20, 0.08, 0.14], 1),
      ...pair(0.34, 0.51, 1.03, [0.17, 0.06, 0.04], 4),
      // Carbon hood insert
      { size: [0.80, 0.03, 0.68], pos: [0, 0.515, 0.68], mask: 3 },
    ],
  },
  jdm_supra: {
    id: 'jdm_supra',
    tomicaNo: 3,
    labelEn: 'Supra Turbo',
    labelJa: 'スープラ ターボ',
    wheelLayout: SPORT_WHEEL,
    parts: [
      ...baseTomicaSedan(2.44, 1.08, 0.31, 0.35, SPORT_WHEEL),
      ...tomicaCabin(0.86, 0.92, 0.50, 0.27, -0.18, 0.59),
      stripeTop(2.38, 0.20, 0.512),
      // Towering Supra hoop arch wing
      { size: [1.02, 0.065, 0.24], pos: [0, 0.80, -1.04], mask: 0 },
      ...pair(0.46, 0.65, -1.04, [0.065, 0.30, 0.18], 0),
    ],
  },
  jdm_nsx: {
    id: 'jdm_nsx',
    tomicaNo: 4,
    labelEn: 'NSX Mid-Engine',
    labelJa: 'NSX ミッドシップ',
    wheelLayout: SPORT_WHEEL,
    parts: [
      { size: [1.08, 0.26, 2.46], pos: [0, 0.32, 0], mask: 0 },
      { size: [1.10, 0.08, 0.18], pos: [0, 0.20, 1.15], mask: 3 },
      { size: [1.10, 0.08, 2.34], pos: [0, 0.21, 0], mask: 3 },
      ...pair(0.52, 0.24, SPORT_WHEEL.frontZ, [0.08, 0.22, 0.44], 3),
      ...pair(0.52, 0.24, SPORT_WHEEL.rearZ, [0.08, 0.22, 0.44], 3),
      // Iconic black canopy cockpit
      { size: [0.88, 0.25, 0.88], pos: [0, 0.56, 0.04], mask: 2 },
      { size: [0.84, 0.06, 0.72], pos: [0, 0.69, 0.0], mask: 3 },
      { size: [0.84, 0.24, 0.30], pos: [0, 0.55, 0.54], rot: [-0.62, 0, 0], mask: 2 },
      // Sleek integrated rear wing
      { size: [1.06, 0.065, 0.20], pos: [0, 0.58, -1.10], mask: 1 },
      ...pair(0.47, 0.50, -1.10, [0.06, 0.15, 0.18], 0),
      ...pair(0.36, 0.34, 1.24, [0.22, 0.065, 0.05], 4),
      { size: [0.92, 0.08, 0.05], pos: [0, 0.36, -1.24], mask: 5 },
      ...pair(0.24, 0.23, -1.25, [0.075, 0.10, 0.075], 4, 'cyl', [Math.PI / 2, 0, 0]),
    ],
  },
  jdm_rx7: {
    id: 'jdm_rx7',
    tomicaNo: 5,
    labelEn: 'RX-7 Rotary',
    labelJa: 'RX-7 ロータリー',
    wheelLayout: SPORT_WHEEL,
    parts: [
      ...baseTomicaSedan(2.34, 1.04, 0.29, 0.34, SPORT_WHEEL),
      ...tomicaCabin(0.84, 0.90, 0.48, 0.26, -0.14, 0.57),
      stripeTop(2.28, 0.16, 0.492),
      { size: [0.98, 0.055, 0.20], pos: [0, 0.67, -1.02], mask: 1 },
      ...pair(0.36, 0.57, -1.02, [0.05, 0.18, 0.14], 3),
    ],
  },
  jdm_civic_r: {
    id: 'jdm_civic_r',
    tomicaNo: 6,
    labelEn: 'Civic Type R',
    labelJa: 'シビック タイプR',
    wheelLayout: STD_WHEEL,
    parts: [
      ...baseTomicaSedan(2.28, 1.04, 0.33, 0.36, STD_WHEEL),
      ...tomicaCabin(0.90, 1.18, 0.52, 0.30, -0.24, 0.56),
      // Red Type-R lower lip trim & tall hatchback wing
      { size: [1.06, 0.055, 2.30], pos: [0, 0.21, 0], mask: 1 },
      { size: [0.98, 0.065, 0.22], pos: [0, 0.87, -0.98], mask: 1 },
      ...pair(0.40, 0.77, -0.98, [0.05, 0.16, 0.16], 3),
    ],
  },

  // WORKING VEHICLES — はたらくくるま (No. 07–12)
  work_kei_truck: {
    id: 'work_kei_truck',
    tomicaNo: 7,
    labelEn: 'Kei Truck',
    labelJa: '軽トラ',
    wheelLayout: COMPACT_WHEEL,
    parts: [
      { size: [0.98, 0.20, 2.02], pos: [0, 0.30, 0], mask: 0 },
      { size: [0.98, 0.08, 1.98], pos: [0, 0.21, 0], mask: 3 },
      // Flatbed floor liner
      { size: [0.88, 0.05, 1.14], pos: [0, 0.42, -0.38], mask: 3 },
      // Left, right & rear cargo bed walls
      { size: [0.07, 0.24, 1.16], pos: [-0.455, 0.53, -0.38], mask: 0 },
      { size: [0.07, 0.24, 1.16], pos: [0.455, 0.53, -0.38], mask: 0 },
      { size: [0.98, 0.24, 0.07], pos: [0, 0.53, -0.96], mask: 0 },
      // Forward cab with tinted wrap glass
      { size: [0.94, 0.62, 0.72], pos: [0, 0.70, 0.58], mask: 0 },
      { size: [0.88, 0.26, 0.75], pos: [0, 0.80, 0.58], mask: 2 },
      // Chrome headache rack behind cab
      ...pair(0.42, 0.88, 0.20, [0.045, 0.44, 0.045], 4),
      { size: [0.88, 0.045, 0.045], pos: [0, 1.07, 0.20], mask: 4 },
      ...pair(0.32, 0.36, 1.02, [0.16, 0.12, 0.05], 4),
      ...pair(0.32, 0.34, -1.02, [0.16, 0.09, 0.05], 5),
      { size: [0.14, 0.07, 0.14], pos: [0, 1.05, 0.58], mask: 6 },
    ],
  },
  work_patrol: {
    id: 'work_patrol',
    tomicaNo: 8,
    labelEn: 'Patrol Car',
    labelJa: 'パトカー',
    wheelLayout: STD_WHEEL,
    parts: [
      ...baseTomicaSedan(2.38, 1.04, 0.33, 0.36, STD_WHEEL),
      // Classic Japanese panda black lower band
      { size: [1.06, 0.14, 2.38], pos: [0, 0.27, 0], mask: 3 },
      ...tomicaCabin(0.88, 1.08, 0.52, 0.29, -0.06, 0.56),
      // Twin red roof siren lightbar
      { size: [0.64, 0.055, 0.16], pos: [0, 0.84, 0.02], mask: 4 },
      ...pair(0.20, 0.89, 0.02, [0.20, 0.10, 0.14], 5),
      // Front bumper push bars
      ...pair(0.24, 0.35, 1.22, [0.05, 0.22, 0.05], 3),
    ],
  },
  work_fire_engine: {
    id: 'work_fire_engine',
    tomicaNo: 9,
    labelEn: 'Fire Engine',
    labelJa: '消防車',
    wheelLayout: TRUCK_WHEEL,
    parts: [
      { size: [1.06, 0.72, 2.52], pos: [0, 0.56, 0], mask: 0 },
      { size: [1.08, 0.14, 2.54], pos: [0, 0.24, 0], mask: 3 },
      { size: [1.08, 0.11, 2.54], pos: [0, 0.48, 0], mask: 1 },
      { size: [0.98, 0.26, 0.76], pos: [0, 0.73, 0.82], mask: 2 },
      // Long chrome rescue ladder mounted on roof
      ...pair(0.17, 1.00, -0.08, [0.055, 0.075, 2.18], 4),
      { size: [0.34, 0.045, 0.045], pos: [0, 1.00, 0.82], mask: 4 },
      { size: [0.34, 0.045, 0.045], pos: [0, 1.00, 0.40], mask: 4 },
      { size: [0.34, 0.045, 0.045], pos: [0, 1.00, -0.02], mask: 4 },
      { size: [0.34, 0.045, 0.045], pos: [0, 1.00, -0.44], mask: 4 },
      { size: [0.34, 0.045, 0.045], pos: [0, 1.00, -0.86], mask: 4 },
      ...pair(0.30, 0.99, 0.92, [0.14, 0.12, 0.14], 5, 'cyl'),
      ...pair(0.34, 0.34, 1.27, [0.18, 0.11, 0.05], 4),
      ...pair(0.34, 0.34, -1.27, [0.18, 0.11, 0.05], 5),
    ],
  },
  work_ambulance: {
    id: 'work_ambulance',
    tomicaNo: 10,
    labelEn: 'Ambulance',
    labelJa: '救急車',
    wheelLayout: TRUCK_WHEEL,
    parts: [
      { size: [1.06, 0.80, 2.48], pos: [0, 0.60, 0], mask: 0 },
      { size: [1.08, 0.11, 2.50], pos: [0, 0.25, 0], mask: 3 },
      { size: [1.08, 0.13, 2.50], pos: [0, 0.48, 0], mask: 1 },
      { size: [0.98, 0.26, 0.68], pos: [0, 0.76, 0.86], mask: 2 },
      // Side rescue red cross emblems
      { size: [1.09, 0.24, 0.075], pos: [0, 0.74, -0.34], mask: 5 },
      { size: [1.09, 0.075, 0.24], pos: [0, 0.74, -0.34], mask: 5 },
      // Roof beacon bar
      { size: [0.72, 0.11, 0.16], pos: [0, 1.05, 0.86], mask: 5 },
      ...pair(0.34, 0.34, 1.25, [0.18, 0.11, 0.05], 4),
      ...pair(0.34, 0.34, -1.25, [0.18, 0.11, 0.05], 5),
    ],
  },
  work_tokyo_taxi: {
    id: 'work_tokyo_taxi',
    tomicaNo: 11,
    labelEn: 'Tokyo Taxi',
    labelJa: '東京タクシー',
    wheelLayout: STD_WHEEL,
    parts: [
      ...baseTomicaSedan(2.36, 1.04, 0.34, 0.36, STD_WHEEL),
      ...tomicaCabin(0.88, 1.12, 0.53, 0.30, -0.04, 0.56),
      // Iconic glowing roof lantern sign
      { size: [0.24, 0.12, 0.15], pos: [0, 0.88, 0.12], mask: 6 },
      { size: [1.06, 0.055, 2.34], pos: [0, 0.41, 0], mask: 1 },
      ...pair(0.52, 0.53, 0.78, [0.08, 0.08, 0.08], 4),
    ],
  },
  work_route_bus: {
    id: 'work_route_bus',
    tomicaNo: 12,
    labelEn: 'Route Bus',
    labelJa: '路線バス',
    wheelLayout: TRUCK_WHEEL,
    parts: [
      { size: [1.08, 0.92, 2.66], pos: [0, 0.66, 0], mask: 0 },
      { size: [1.10, 0.12, 2.68], pos: [0, 0.24, 0], mask: 3 },
      { size: [1.10, 0.14, 2.68], pos: [0, 0.42, 0], mask: 1 },
      // Wraparound panoramic windows
      { size: [1.10, 0.28, 2.40], pos: [0, 0.80, 0.06], mask: 2 },
      // Amber LED route board
      { size: [0.80, 0.09, 0.05], pos: [0, 1.02, 1.34], mask: 6 },
      // Roof AC pods
      { size: [0.60, 0.11, 0.68], pos: [0, 1.16, -0.26], mask: 4 },
      ...pair(0.36, 0.30, 1.34, [0.18, 0.11, 0.05], 4),
      ...pair(0.36, 0.30, -1.34, [0.18, 0.11, 0.05], 5),
    ],
  },

  // SUPERCARS & RACERS (No. 13–18)
  race_wedge_super: {
    id: 'race_wedge_super',
    tomicaNo: 13,
    labelEn: 'Wedge Supercar',
    labelJa: 'ウェッジスーパーカー',
    wheelLayout: SPORT_WHEEL,
    parts: [
      { size: [1.10, 0.24, 2.46], pos: [0, 0.30, 0], mask: 0 },
      { size: [1.06, 0.18, 0.84], pos: [0, 0.29, 0.86], rot: [0.22, 0, 0], mask: 0 },
      { size: [1.12, 0.08, 2.38], pos: [0, 0.20, 0], mask: 3 },
      { size: [0.86, 0.22, 0.94], pos: [0, 0.52, 0.06], mask: 2 },
      { size: [0.88, 0.07, 0.68], pos: [0, 0.64, -0.06], mask: 0 },
      // Classic boomerang rear wing
      { size: [1.10, 0.055, 0.22], pos: [0, 0.72, -1.08], mask: 1 },
      ...pair(0.40, 0.57, -1.08, [0.055, 0.26, 0.18], 0),
      ...pair(0.34, 0.32, 1.24, [0.22, 0.055, 0.05], 4),
      ...pair(0.36, 0.34, -1.24, [0.24, 0.08, 0.05], 5),
      ...pair(0.24, 0.22, -1.25, [0.075, 0.10, 0.075], 4, 'cyl', [Math.PI / 2, 0, 0]),
    ],
  },
  race_gt3: {
    id: 'race_gt3',
    tomicaNo: 14,
    labelEn: 'GT3 Wing Racer',
    labelJa: 'GT3 ウイングカー',
    wheelLayout: SPORT_WHEEL,
    parts: [
      ...baseTomicaSedan(2.44, 1.10, 0.30, 0.34, SPORT_WHEEL),
      { size: [1.14, 0.05, 0.26], pos: [0, 0.18, 1.20], mask: 3 },
      ...tomicaCabin(0.86, 0.94, 0.49, 0.27, -0.08, 0.59),
      stripeTop(2.40, 0.22, 0.502),
      // Massive GT3 swan-neck wing
      { size: [1.14, 0.065, 0.28], pos: [0, 0.87, -1.12], mask: 3 },
      ...pair(0.56, 0.85, -1.12, [0.05, 0.22, 0.30], 1),
      ...pair(0.26, 0.68, -1.04, [0.045, 0.36, 0.13], 3),
    ],
  },
  race_rally_b: {
    id: 'race_rally_b',
    tomicaNo: 15,
    labelEn: 'Rally Group B',
    labelJa: 'ラリーカー',
    wheelLayout: STD_WHEEL,
    parts: [
      ...baseTomicaSedan(2.26, 1.08, 0.34, 0.37, STD_WHEEL),
      ...tomicaCabin(0.90, 1.08, 0.54, 0.29, -0.10, 0.58),
      // Quad amber rally fog lamps on nose
      ...pair(0.31, 0.42, 1.16, [0.13, 0.07, 0.13], 6, 'cyl', [Math.PI / 2, 0, 0]),
      ...pair(0.14, 0.42, 1.16, [0.13, 0.07, 0.13], 6, 'cyl', [Math.PI / 2, 0, 0]),
      // Roof air scoop + twin-tier wing
      { size: [0.20, 0.10, 0.32], pos: [0, 0.87, 0.16], mask: 1 },
      { size: [1.02, 0.065, 0.22], pos: [0, 0.86, -0.92], mask: 1 },
    ],
  },
  race_lemans: {
    id: 'race_lemans',
    tomicaNo: 16,
    labelEn: 'Le Mans Prototype',
    labelJa: 'ル・マン耐久カー',
    wheelLayout: SPORT_WHEEL,
    parts: [
      { size: [1.10, 0.24, 2.58], pos: [0, 0.29, 0], mask: 0 },
      { size: [1.12, 0.08, 2.48], pos: [0, 0.19, 0], mask: 3 },
      // Bubble canopy cockpit
      { shape: 'sphere', size: [0.58, 0.34, 1.04], pos: [0, 0.45, 0.08], mask: 2 },
      // Long shark dorsal fin
      { size: [0.055, 0.28, 0.96], pos: [0, 0.58, -0.68], mask: 1 },
      { size: [1.10, 0.065, 0.26], pos: [0, 0.70, -1.16], mask: 1 },
      ...pair(0.54, 0.60, -1.16, [0.05, 0.28, 0.30], 3),
      ...pair(0.40, 0.34, 1.29, [0.16, 0.08, 0.05], 4),
      ...pair(0.40, 0.34, -1.29, [0.22, 0.075, 0.05], 5),
    ],
  },
  race_dragster: {
    id: 'race_dragster',
    tomicaNo: 17,
    labelEn: 'Turbo Dragster',
    labelJa: 'ドラッグスター',
    wheelLayout: DRAG_WHEEL,
    parts: [
      ...baseTomicaSedan(2.44, 1.02, 0.29, 0.36, DRAG_WHEEL),
      ...tomicaCabin(0.84, 0.86, 0.50, 0.26, -0.26, 0.55),
      // Chrome supercharger blower popping out of hood
      { size: [0.34, 0.25, 0.42], pos: [0, 0.62, 0.58], mask: 4 },
      { size: [0.38, 0.09, 0.26], pos: [0, 0.77, 0.58], mask: 5 },
      // Side chrome exhaust pipes
      ...pair(0.54, 0.30, -0.06, [0.08, 0.88, 0.08], 4, 'cyl', [Math.PI / 2, 0, 0]),
      // Wheelie bar at rear
      ...pair(0.22, 0.21, -1.32, [0.05, 0.05, 0.32], 4),
    ],
  },
  race_shinkansen: {
    id: 'race_shinkansen',
    tomicaNo: 18,
    labelEn: 'Shinkansen Bullet',
    labelJa: '新幹線スピードカー',
    wheelLayout: SPORT_WHEEL,
    parts: [
      { size: [0.98, 0.30, 1.94], pos: [0, 0.34, -0.20], mask: 0 },
      // Sleek tapered bullet nose cone
      { size: [0.88, 0.24, 0.84], pos: [0, 0.30, 0.82], rot: [0.22, 0, 0], mask: 0 },
      { shape: 'sphere', size: [0.84, 0.26, 0.90], pos: [0, 0.28, 0.98], mask: 0 },
      // Iconic bullet stripe band
      { size: [1.01, 0.085, 2.22], pos: [0, 0.34, -0.02], mask: 1 },
      { size: [0.74, 0.20, 0.88], pos: [0, 0.52, 0.14], mask: 2 },
      { size: [0.78, 0.10, 0.34], pos: [0, 0.52, -0.88], mask: 1 },
      ...pair(0.30, 0.36, 1.24, [0.15, 0.075, 0.05], 4),
      ...pair(0.30, 0.34, -1.16, [0.18, 0.08, 0.05], 5),
    ],
  },

  // RETRO & OFF-ROAD (No. 19–24)
  retro_jimny: {
    id: 'retro_jimny',
    tomicaNo: 19,
    labelEn: 'Jimny 4x4',
    labelJa: 'ジムニー4x4',
    wheelLayout: COMPACT_WHEEL,
    parts: [
      { size: [1.00, 0.38, 1.98], pos: [0, 0.41, 0], mask: 0 },
      { size: [0.94, 0.42, 1.12], pos: [0, 0.78, -0.24], mask: 0 },
      { size: [0.96, 0.28, 0.96], pos: [0, 0.78, -0.24], mask: 2 },
      { size: [1.04, 0.11, 0.14], pos: [0, 0.24, 1.00], mask: 3 },
      { size: [1.04, 0.11, 0.14], pos: [0, 0.24, -1.00], mask: 3 },
      // Signature rear spare tire
      { shape: 'cyl', size: [0.38, 0.16, 0.38], pos: [0, 0.52, -1.04], rot: [Math.PI / 2, 0, 0], mask: 3 },
      // Roof rack bars
      { size: [0.84, 0.05, 0.88], pos: [0, 1.02, -0.24], mask: 4 },
      ...pair(0.30, 0.45, 0.99, [0.15, 0.06, 0.15], 4, 'cyl', [Math.PI / 2, 0, 0]),
      ...pair(0.32, 0.38, -0.99, [0.16, 0.09, 0.05], 5),
    ],
  },
  retro_beetle: {
    id: 'retro_beetle',
    tomicaNo: 20,
    labelEn: 'Classic Beetle',
    labelJa: 'クラシックビートル',
    wheelLayout: STD_WHEEL,
    parts: [
      { size: [1.00, 0.31, 2.12], pos: [0, 0.34, 0], mask: 0 },
      // Bubbly domed turtle roofline
      { shape: 'sphere', size: [0.92, 0.66, 1.56], pos: [0, 0.58, -0.06], mask: 0 },
      { shape: 'sphere', size: [0.88, 0.38, 1.12], pos: [0, 0.67, -0.04], mask: 2 },
      // Rounded fender arches + chrome bumpers
      ...pair(0.44, 0.30, STD_WHEEL.frontZ, [0.20, 0.24, 0.56], 0),
      ...pair(0.44, 0.30, STD_WHEEL.rearZ, [0.20, 0.24, 0.56], 0),
      { size: [1.06, 0.075, 0.09], pos: [0, 0.25, 1.10], mask: 4 },
      { size: [1.06, 0.075, 0.09], pos: [0, 0.25, -1.10], mask: 4 },
      ...pair(0.36, 0.40, 1.04, [0.15, 0.07, 0.15], 4, 'cyl', [Math.PI / 2, 0, 0]),
      ...pair(0.34, 0.36, -1.04, [0.13, 0.11, 0.07], 5),
    ],
  },
  retro_mini: {
    id: 'retro_mini',
    tomicaNo: 21,
    labelEn: 'Mini Rally',
    labelJa: 'ミニクーパー',
    wheelLayout: COMPACT_WHEEL,
    parts: [
      ...baseTomicaSedan(1.98, 1.00, 0.33, 0.35, COMPACT_WHEEL),
      { size: [0.90, 0.33, 1.10], pos: [0, 0.67, -0.14], mask: 1 },
      { size: [0.92, 0.22, 0.92], pos: [0, 0.66, -0.14], mask: 2 },
      // Twin hood stripes
      ...pair(0.19, 0.52, 0.58, [0.10, 0.025, 0.66], 1),
      ...pair(0.32, 0.40, 1.00, [0.15, 0.06, 0.15], 4, 'cyl', [Math.PI / 2, 0, 0]),
    ],
  },
  retro_camper: {
    id: 'retro_camper',
    tomicaNo: 22,
    labelEn: 'VW Camper Van',
    labelJa: 'レトロキャンパー',
    wheelLayout: TRUCK_WHEEL,
    parts: [
      // Two-tone iconic surf bus
      { size: [1.06, 0.42, 2.42], pos: [0, 0.40, 0], mask: 0 },
      { size: [1.04, 0.42, 2.40], pos: [0, 0.81, 0], mask: 1 },
      { size: [1.06, 0.26, 2.18], pos: [0, 0.79, 0.06], mask: 2 },
      // Front chrome emblem + round headlights
      { shape: 'cyl', size: [0.20, 0.05, 0.20], pos: [0, 0.48, 1.22], rot: [Math.PI / 2, 0, 0], mask: 4 },
      ...pair(0.36, 0.38, 1.22, [0.15, 0.06, 0.15], 4, 'cyl', [Math.PI / 2, 0, 0]),
      ...pair(0.36, 0.34, -1.22, [0.15, 0.11, 0.05], 5),
      // Roof surfboard!
      { size: [0.30, 0.055, 1.66], pos: [0.18, 1.08, -0.08], mask: 6 },
      { size: [0.11, 0.065, 1.32], pos: [0.18, 1.08, -0.08], mask: 1 },
    ],
  },
  retro_buggy: {
    id: 'retro_buggy',
    tomicaNo: 23,
    labelEn: 'Beach Buggy',
    labelJa: 'ビーチバギー',
    wheelLayout: COMPACT_WHEEL,
    parts: [
      { size: [0.88, 0.20, 2.04], pos: [0, 0.32, 0], mask: 0 },
      { size: [0.64, 0.18, 0.68], pos: [0, 0.44, 0.62], rot: [0.16, 0, 0], mask: 0 },
      // Open chrome roll cage
      ...pair(0.34, 0.68, 0.22, [0.055, 0.50, 0.055], 4, 'cyl', [-0.30, 0, 0]),
      ...pair(0.34, 0.68, -0.62, [0.055, 0.50, 0.055], 4, 'cyl', [0.22, 0, 0]),
      { size: [0.72, 0.055, 0.80], pos: [0, 0.90, -0.20], mask: 1 },
      ...pair(0.26, 0.48, 0.96, [0.13, 0.07, 0.13], 6, 'cyl', [Math.PI / 2, 0, 0]),
      { size: [0.44, 0.22, 0.50], pos: [0, 0.48, -0.72], mask: 4 },
    ],
  },
  retro_monster4x4: {
    id: 'retro_monster4x4',
    tomicaNo: 24,
    labelEn: 'Monster 4x4',
    labelJa: 'モンスター4x4',
    wheelLayout: MONSTER_WHEEL,
    parts: [
      // Heavy lifted pickup frame
      { size: [0.90, 0.20, 2.16], pos: [0, 0.32, 0], mask: 3 },
      { size: [1.08, 0.36, 2.40], pos: [0, 0.56, 0], mask: 0 },
      { size: [0.96, 0.34, 1.06], pos: [0, 0.91, 0.12], mask: 0 },
      { size: [0.98, 0.22, 0.88], pos: [0, 0.90, 0.12], mask: 2 },
      // Chrome roll bar & quad amber roof lights
      { size: [0.86, 0.055, 0.055], pos: [0, 1.15, 0.10], mask: 4 },
      ...pair(0.28, 1.20, 0.10, [0.10, 0.10, 0.075], 6),
      ...pair(0.10, 1.20, 0.10, [0.10, 0.10, 0.075], 6),
      // Beefy chrome bumpers
      { size: [1.14, 0.13, 0.15], pos: [0, 0.42, 1.22], mask: 4 },
      { size: [1.14, 0.13, 0.15], pos: [0, 0.42, -1.22], mask: 4 },
      ...pair(0.34, 0.58, 1.22, [0.18, 0.12, 0.05], 4),
      ...pair(0.34, 0.58, -1.22, [0.18, 0.12, 0.05], 5),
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
 * with an `aPartMask` float attribute (1 draw call total for the entire body!).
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
    if (p.shape === 'cyl') {
      raw = new THREE.CylinderGeometry(p.size[0] * 0.5, p.size[2] * 0.5, p.size[1], 12);
    } else if (p.shape === 'sphere') {
      raw = new THREE.SphereGeometry(0.5, 14, 10);
      raw.scale(p.size[0], p.size[1], p.size[2]);
    } else {
      raw = new THREE.BoxGeometry(p.size[0], p.size[1], p.size[2]);
    }

    const nonIdx = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();
    if (!nonIdx.getAttribute('normal')) {
      nonIdx.computeVertexNormals();
    }

    posVec.set(p.pos[0] * scale, p.pos[1] * scale, p.pos[2] * scale);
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
