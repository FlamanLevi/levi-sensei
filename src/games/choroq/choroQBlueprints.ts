import * as THREE from 'three';

/**
 * Vertex part mask IDs consumed by `createChoroQBodyMaterial`:
 *  0.0 -> Primary body paint (supports Gloss / Metallic / Pearlescent)
 *  1.0 -> Secondary stripe / accent paint
 *  2.0 -> Tinted glossy cabin glass
 *  3.0 -> Dark matte trim (bumpers, grilles, fenders, cargo bed liner)
 *  4.0 -> Bright chrome / headlights / ladder / roll cage / blower
 *  5.0 -> Vivid red taillights / siren lightbar beacons
 *  6.0 -> Warm amber fog lamps / taxi roof lantern
 */
export type ChoroQPartMask = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface ChoroQBoxPart {
  shape?: 'box' | 'cyl' | 'sphere';
  size: [number, number, number]; // box: w,h,d | cyl: rx,len,rz (diameter x/z, height y) | sphere: sx,sy,sz
  pos: [number, number, number];
  rot?: [number, number, number]; // radians XYZ
  mask: ChoroQPartMask;
}

export interface ChoroQWheelLayout {
  wheelRadius: number;
  rearWheelScale: number;
  frontZ: number;
  rearZ: number;
  halfTrackX: number;
  chassisLiftY: number;
}

export interface ChoroQBlueprint {
  id: string;
  labelEn: string;
  labelJa: string;
  wheelLayout: ChoroQWheelLayout;
  parts: ChoroQBoxPart[];
}

const STD_WHEEL: ChoroQWheelLayout = {
  wheelRadius: 0.24,
  rearWheelScale: 1.06,
  frontZ: 0.54,
  rearZ: -0.54,
  halfTrackX: 0.56,
  chassisLiftY: 0,
};

const SPORT_WHEEL: ChoroQWheelLayout = {
  wheelRadius: 0.23,
  rearWheelScale: 1.12,
  frontZ: 0.56,
  rearZ: -0.55,
  halfTrackX: 0.58,
  chassisLiftY: -0.02,
};

const TRUCK_WHEEL: ChoroQWheelLayout = {
  wheelRadius: 0.25,
  rearWheelScale: 1.05,
  frontZ: 0.58,
  rearZ: -0.56,
  halfTrackX: 0.56,
  chassisLiftY: 0.02,
};

const MONSTER_WHEEL: ChoroQWheelLayout = {
  wheelRadius: 0.34,
  rearWheelScale: 1.0,
  frontZ: 0.58,
  rearZ: -0.58,
  halfTrackX: 0.62,
  chassisLiftY: 0.20,
};

const DRAG_WHEEL: ChoroQWheelLayout = {
  wheelRadius: 0.21,
  rearWheelScale: 1.48,
  frontZ: 0.62,
  rearZ: -0.52,
  halfTrackX: 0.58,
  chassisLiftY: 0.0,
};

// Shared helper to avoid repetitive left/right headlight/taillight entries
function pair(
  xAbs: number,
  y: number,
  z: number,
  size: [number, number, number],
  mask: ChoroQPartMask,
  shape: 'box' | 'cyl' | 'sphere' = 'box',
  rot?: [number, number, number]
): ChoroQBoxPart[] {
  return [
    { shape, size, pos: [-xAbs, y, z], rot, mask },
    { shape, size, pos: [xAbs, y, z], rot, mask },
  ];
}

// Common coupe lower chassis + bumpers + headlights + taillights
function baseSedan(len = 1.72, w = 1.08, bodyH = 0.36, y = 0.38): ChoroQBoxPart[] {
  return [
    { size: [w, bodyH, len], pos: [0, y, 0], mask: 0 },
    { size: [w + 0.05, 0.14, 0.14], pos: [0, y - bodyH * 0.36, len * 0.5 - 0.02], mask: 3 },
    { size: [w + 0.05, 0.14, 0.14], pos: [0, y - bodyH * 0.36, -len * 0.5 + 0.02], mask: 3 },
    ...pair(w * 0.34, y + 0.04, len * 0.5 + 0.01, [0.22, 0.11, 0.06], 4),
    ...pair(w * 0.34, y + 0.04, -len * 0.5 - 0.01, [0.24, 0.10, 0.06], 5),
  ];
}

// Center racing stripe across body
function stripeTop(len = 1.70, w = 0.22, y = 0.565, z = 0): ChoroQBoxPart {
  return { size: [w, 0.03, len], pos: [0, y, z], mask: 1 };
}

export const CHOROQ_BLUEPRINTS: Record<string, ChoroQBlueprint> = {
  // 0. Starter Formula Kart
  formula_kart: {
    id: 'formula_kart',
    labelEn: 'Formula Kart',
    labelJa: 'フォーミュラカート',
    wheelLayout: SPORT_WHEEL,
    parts: [
      { size: [0.92, 0.12, 1.88], pos: [0, 0.20, 0.02], mask: 3 },
      { size: [0.64, 0.24, 1.05], pos: [0, 0.34, 0.32], rot: [0.16, 0, 0], mask: 0 },
      { size: [1.14, 0.08, 0.28], pos: [0, 0.18, 0.90], mask: 1 },
      ...pair(0.56, 0.25, 0.90, [0.06, 0.20, 0.32], 1),
      ...pair(0.28, 0.30, -0.02, [0.30, 0.28, 0.92], 0),
      ...pair(0.28, 0.45, -0.02, [0.18, 0.05, 0.80], 1),
      { size: [0.38, 0.34, 0.58], pos: [0, 0.44, -0.52], mask: 0 },
      { size: [0.08, 0.26, 0.44], pos: [0, 0.68, -0.56], mask: 1 },
      { size: [1.12, 0.08, 0.32], pos: [0, 0.82, -0.82], mask: 3 },
      ...pair(0.55, 0.80, -0.82, [0.06, 0.28, 0.34], 1),
      ...pair(0.18, 0.58, -0.78, [0.05, 0.42, 0.14], 3),
      { shape: 'sphere', size: [0.38, 0.36, 0.42], pos: [0, 0.72, -0.04], mask: 4 },
      { size: [0.34, 0.13, 0.14], pos: [0, 0.73, 0.16], mask: 2 },
    ],
  },

  // JDM STREET LEGENDS (6)
  jdm_gtr: {
    id: 'jdm_gtr',
    labelEn: 'Skyline GT-R',
    labelJa: 'スカイラインGT-R',
    wheelLayout: SPORT_WHEEL,
    parts: [
      ...baseSedan(1.82, 1.12, 0.36, 0.38),
      { size: [0.94, 0.34, 0.92], pos: [0, 0.72, -0.08], mask: 0 },
      { size: [0.96, 0.24, 0.76], pos: [0, 0.70, -0.08], mask: 2 },
      stripeTop(1.78, 0.20, 0.57),
      // Iconic quad round taillights
      ...pair(0.39, 0.42, -0.92, [0.11, 0.11, 0.06], 5, 'cyl', [Math.PI / 2, 0, 0]),
      ...pair(0.24, 0.42, -0.92, [0.11, 0.11, 0.06], 5, 'cyl', [Math.PI / 2, 0, 0]),
      // Bold box rear wing
      { size: [1.06, 0.07, 0.24], pos: [0, 0.78, -0.78], mask: 1 },
      ...pair(0.42, 0.66, -0.78, [0.06, 0.22, 0.16], 0),
    ],
  },
  jdm_ae86: {
    id: 'jdm_ae86',
    labelEn: 'AE86 Trueno',
    labelJa: 'AE86 トレノ',
    wheelLayout: STD_WHEEL,
    parts: [
      ...baseSedan(1.74, 1.06, 0.34, 0.37),
      // Two-tone panda lower skirt stripe
      { size: [1.08, 0.12, 1.72], pos: [0, 0.26, 0], mask: 3 },
      { size: [0.92, 0.34, 0.98], pos: [0, 0.70, -0.16], mask: 0 },
      { size: [0.94, 0.23, 0.80], pos: [0, 0.69, -0.16], mask: 2 },
      // Pop-up headlight pods
      ...pair(0.36, 0.56, 0.72, [0.22, 0.10, 0.16], 1),
      ...pair(0.36, 0.56, 0.80, [0.19, 0.07, 0.04], 4),
      // Carbon hood
      { size: [0.84, 0.04, 0.56], pos: [0, 0.55, 0.54], mask: 3 },
    ],
  },
  jdm_supra: {
    id: 'jdm_supra',
    labelEn: 'Supra Turbo',
    labelJa: 'スープラ ターボ',
    wheelLayout: SPORT_WHEEL,
    parts: [
      ...baseSedan(1.86, 1.14, 0.36, 0.37),
      { size: [0.92, 0.32, 0.82], pos: [0, 0.70, -0.14], mask: 0 },
      { size: [0.94, 0.22, 0.66], pos: [0, 0.68, -0.14], mask: 2 },
      stripeTop(1.80, 0.24, 0.56),
      // Towering Supra hoop arch wing
      { size: [1.06, 0.08, 0.26], pos: [0, 0.86, -0.78], mask: 0 },
      ...pair(0.49, 0.69, -0.78, [0.08, 0.34, 0.22], 0),
    ],
  },
  jdm_nsx: {
    id: 'jdm_nsx',
    labelEn: 'NSX Mid-Engine',
    labelJa: 'NSX ミッドシップ',
    wheelLayout: SPORT_WHEEL,
    parts: [
      { size: [1.14, 0.30, 1.88], pos: [0, 0.34, 0], mask: 0 },
      { size: [1.16, 0.10, 0.16], pos: [0, 0.21, 0.88], mask: 3 },
      { size: [0.92, 0.28, 0.82], pos: [0, 0.62, 0.02], mask: 2 },
      { size: [0.88, 0.07, 0.68], pos: [0, 0.77, -0.02], mask: 3 },
      { size: [1.10, 0.08, 0.22], pos: [0, 0.64, -0.82], mask: 1 },
      ...pair(0.49, 0.56, -0.82, [0.07, 0.16, 0.20], 0),
      ...pair(0.38, 0.38, 0.94, [0.24, 0.08, 0.06], 4),
      { size: [0.94, 0.10, 0.06], pos: [0, 0.40, -0.94], mask: 5 },
    ],
  },
  jdm_rx7: {
    id: 'jdm_rx7',
    labelEn: 'RX-7 Rotary',
    labelJa: 'RX-7 ロータリー',
    wheelLayout: SPORT_WHEEL,
    parts: [
      ...baseSedan(1.80, 1.10, 0.32, 0.35),
      { size: [0.88, 0.30, 0.82], pos: [0, 0.65, -0.10], mask: 0 },
      { size: [0.90, 0.20, 0.66], pos: [0, 0.64, -0.10], mask: 2 },
      stripeTop(1.74, 0.18, 0.52),
      { size: [1.02, 0.06, 0.22], pos: [0, 0.72, -0.76], mask: 1 },
      ...pair(0.36, 0.60, -0.76, [0.06, 0.20, 0.16], 3),
    ],
  },
  jdm_civic_r: {
    id: 'jdm_civic_r',
    labelEn: 'Civic Type R',
    labelJa: 'シビック タイプR',
    wheelLayout: STD_WHEEL,
    parts: [
      ...baseSedan(1.66, 1.08, 0.38, 0.38),
      // Boxy hot-hatch rear roof
      { size: [0.96, 0.36, 1.08], pos: [0, 0.74, -0.22], mask: 0 },
      { size: [0.98, 0.24, 0.88], pos: [0, 0.72, -0.22], mask: 2 },
      // Red Type-R trim lip & big hatch wing
      { size: [1.10, 0.06, 1.68], pos: [0, 0.22, 0], mask: 1 },
      { size: [1.02, 0.08, 0.24], pos: [0, 0.94, -0.72], mask: 1 },
      ...pair(0.42, 0.84, -0.72, [0.06, 0.18, 0.18], 3),
    ],
  },

  // WORKING VEHICLES — はたらくくるま (6)
  work_kei_truck: {
    id: 'work_kei_truck',
    labelEn: 'Kei Truck',
    labelJa: '軽トラ',
    wheelLayout: TRUCK_WHEEL,
    parts: [
      // Chassis bed platform
      { size: [1.06, 0.22, 1.84], pos: [0, 0.32, 0], mask: 0 },
      // Flatbed floor liner
      { size: [0.96, 0.06, 1.02], pos: [0, 0.44, -0.36], mask: 3 },
      // Left, right & rear cargo side walls
      { size: [0.08, 0.26, 1.04], pos: [-0.49, 0.56, -0.36], mask: 0 },
      { size: [0.08, 0.26, 1.04], pos: [0.49, 0.56, -0.36], mask: 0 },
      { size: [1.06, 0.26, 0.08], pos: [0, 0.56, -0.84], mask: 0 },
      // Stubby forward cab
      { size: [1.02, 0.66, 0.70], pos: [0, 0.74, 0.52], mask: 0 },
      { size: [0.94, 0.30, 0.74], pos: [0, 0.84, 0.52], mask: 2 },
      // Chrome headache rack behind cab
      ...pair(0.46, 0.92, 0.14, [0.05, 0.46, 0.05], 4),
      { size: [0.96, 0.05, 0.05], pos: [0, 1.12, 0.14], mask: 4 },
      ...pair(0.36, 0.40, 0.92, [0.18, 0.14, 0.05], 4),
      ...pair(0.36, 0.36, -0.92, [0.18, 0.10, 0.05], 5),
      { size: [0.16, 0.08, 0.16], pos: [0, 1.10, 0.52], mask: 6 },
    ],
  },
  work_patrol: {
    id: 'work_patrol',
    labelEn: 'Patrol Car',
    labelJa: 'パトカー',
    wheelLayout: STD_WHEEL,
    parts: [
      ...baseSedan(1.80, 1.10, 0.36, 0.38),
      // Classic panda black lower band
      { size: [1.12, 0.16, 1.82], pos: [0, 0.28, 0], mask: 3 },
      { size: [0.94, 0.36, 0.96], pos: [0, 0.72, -0.06], mask: 0 },
      { size: [0.96, 0.24, 0.78], pos: [0, 0.71, -0.06], mask: 2 },
      // Twin red siren lightbar on roof
      { size: [0.68, 0.06, 0.18], pos: [0, 0.93, 0.0], mask: 4 },
      ...pair(0.22, 0.98, 0.0, [0.22, 0.11, 0.16], 5),
      // Front bumper push bars
      ...pair(0.26, 0.36, 0.95, [0.06, 0.24, 0.06], 3),
    ],
  },
  work_fire_engine: {
    id: 'work_fire_engine',
    labelEn: 'Fire Engine',
    labelJa: '消防車',
    wheelLayout: TRUCK_WHEEL,
    parts: [
      { size: [1.12, 0.78, 1.92], pos: [0, 0.58, 0], mask: 0 },
      { size: [1.14, 0.16, 1.94], pos: [0, 0.24, 0], mask: 3 },
      { size: [1.14, 0.12, 1.94], pos: [0, 0.50, 0], mask: 1 },
      { size: [1.04, 0.28, 0.64], pos: [0, 0.76, 0.60], mask: 2 },
      // Long chrome rescue ladder mounted on roof
      ...pair(0.18, 1.06, -0.04, [0.06, 0.08, 1.62], 4),
      { size: [0.36, 0.05, 0.05], pos: [0, 1.06, 0.58], mask: 4 },
      { size: [0.36, 0.05, 0.05], pos: [0, 1.06, 0.26], mask: 4 },
      { size: [0.36, 0.05, 0.05], pos: [0, 1.06, -0.06], mask: 4 },
      { size: [0.36, 0.05, 0.05], pos: [0, 1.06, -0.38], mask: 4 },
      { size: [0.36, 0.05, 0.05], pos: [0, 1.06, -0.70], mask: 4 },
      ...pair(0.32, 1.04, 0.66, [0.16, 0.14, 0.16], 5, 'cyl'),
      ...pair(0.36, 0.36, 0.97, [0.20, 0.12, 0.06], 4),
      ...pair(0.36, 0.36, -0.97, [0.20, 0.12, 0.06], 5),
    ],
  },
  work_ambulance: {
    id: 'work_ambulance',
    labelEn: 'Ambulance',
    labelJa: '救急車',
    wheelLayout: TRUCK_WHEEL,
    parts: [
      { size: [1.10, 0.84, 1.90], pos: [0, 0.60, 0], mask: 0 },
      { size: [1.12, 0.14, 1.92], pos: [0, 0.50, 0], mask: 1 },
      { size: [1.02, 0.28, 0.56], pos: [0, 0.78, 0.64], mask: 2 },
      // Side rescue red cross emblems
      { size: [1.13, 0.26, 0.08], pos: [0, 0.74, -0.28], mask: 5 },
      { size: [1.13, 0.08, 0.26], pos: [0, 0.74, -0.28], mask: 5 },
      // Roof beacon bar
      { size: [0.76, 0.12, 0.18], pos: [0, 1.08, 0.64], mask: 5 },
      ...pair(0.36, 0.36, 0.96, [0.20, 0.12, 0.06], 4),
      ...pair(0.36, 0.36, -0.96, [0.20, 0.12, 0.06], 5),
    ],
  },
  work_tokyo_taxi: {
    id: 'work_tokyo_taxi',
    labelEn: 'Tokyo Taxi',
    labelJa: '東京タクシー',
    wheelLayout: STD_WHEEL,
    parts: [
      ...baseSedan(1.80, 1.08, 0.38, 0.38),
      { size: [0.94, 0.38, 1.02], pos: [0, 0.74, -0.04], mask: 0 },
      { size: [0.96, 0.26, 0.86], pos: [0, 0.73, -0.04], mask: 2 },
      // Iconic glowing roof lantern sign
      { size: [0.26, 0.14, 0.16], pos: [0, 0.99, 0.10], mask: 6 },
      { size: [1.10, 0.06, 1.78], pos: [0, 0.44, 0], mask: 1 },
      ...pair(0.56, 0.56, 0.62, [0.09, 0.09, 0.09], 4),
    ],
  },
  work_route_bus: {
    id: 'work_route_bus',
    labelEn: 'Route Bus',
    labelJa: '路線バス',
    wheelLayout: TRUCK_WHEEL,
    parts: [
      { size: [1.14, 0.96, 1.98], pos: [0, 0.66, 0], mask: 0 },
      { size: [1.16, 0.16, 2.00], pos: [0, 0.42, 0], mask: 1 },
      // Wraparound panoramic windows
      { size: [1.16, 0.30, 1.76], pos: [0, 0.82, 0.06], mask: 2 },
      { size: [0.84, 0.10, 0.06], pos: [0, 1.04, 1.00], mask: 6 },
      // Roof AC pods
      { size: [0.64, 0.12, 0.54], pos: [0, 1.20, -0.24], mask: 4 },
      ...pair(0.38, 0.32, 1.00, [0.20, 0.12, 0.06], 4),
      ...pair(0.38, 0.32, -1.00, [0.20, 0.12, 0.06], 5),
    ],
  },

  // SUPERCARS & RACERS (6)
  race_wedge_super: {
    id: 'race_wedge_super',
    labelEn: 'Wedge Supercar',
    labelJa: 'ウェッジスーパーカー',
    wheelLayout: SPORT_WHEEL,
    parts: [
      { size: [1.18, 0.28, 1.88], pos: [0, 0.32, 0], mask: 0 },
      { size: [1.12, 0.20, 0.72], pos: [0, 0.30, 0.66], rot: [0.22, 0, 0], mask: 0 },
      { size: [0.90, 0.24, 0.86], pos: [0, 0.56, 0.06], mask: 2 },
      { size: [0.92, 0.08, 0.64], pos: [0, 0.68, -0.06], mask: 0 },
      // Classic boomerang rear wing
      { size: [1.16, 0.06, 0.24], pos: [0, 0.76, -0.82], mask: 1 },
      ...pair(0.42, 0.60, -0.82, [0.06, 0.28, 0.20], 0),
      ...pair(0.36, 0.34, 0.95, [0.24, 0.06, 0.05], 4),
      ...pair(0.38, 0.36, -0.95, [0.26, 0.09, 0.05], 5),
    ],
  },
  race_gt3: {
    id: 'race_gt3',
    labelEn: 'GT3 Wing Racer',
    labelJa: 'GT3 ウイングカー',
    wheelLayout: SPORT_WHEEL,
    parts: [
      ...baseSedan(1.88, 1.18, 0.34, 0.36),
      { size: [1.22, 0.06, 0.26], pos: [0, 0.18, 0.92], mask: 3 },
      { size: [0.92, 0.32, 0.84], pos: [0, 0.68, -0.08], mask: 0 },
      { size: [0.94, 0.22, 0.68], pos: [0, 0.67, -0.08], mask: 2 },
      stripeTop(1.84, 0.26, 0.54),
      // Massive GT3 swan-neck wing
      { size: [1.22, 0.07, 0.30], pos: [0, 0.94, -0.86], mask: 3 },
      ...pair(0.60, 0.92, -0.86, [0.06, 0.24, 0.32], 1),
      ...pair(0.28, 0.74, -0.78, [0.05, 0.38, 0.14], 3),
    ],
  },
  race_rally_b: {
    id: 'race_rally_b',
    labelEn: 'Rally Group B',
    labelJa: 'ラリーカー',
    wheelLayout: STD_WHEEL,
    parts: [
      ...baseSedan(1.74, 1.14, 0.38, 0.39),
      { size: [0.94, 0.34, 0.96], pos: [0, 0.74, -0.10], mask: 0 },
      { size: [0.96, 0.23, 0.78], pos: [0, 0.73, -0.10], mask: 2 },
      // Quad amber rally fog lamps on nose
      ...pair(0.32, 0.44, 0.90, [0.14, 0.14, 0.08], 6, 'cyl', [Math.PI / 2, 0, 0]),
      ...pair(0.14, 0.44, 0.90, [0.14, 0.14, 0.08], 6, 'cyl', [Math.PI / 2, 0, 0]),
      // Roof air scoop + twin-tier wing
      { size: [0.22, 0.11, 0.32], pos: [0, 0.95, 0.12], mask: 1 },
      { size: [1.06, 0.07, 0.24], pos: [0, 0.92, -0.68], mask: 1 },
    ],
  },
  race_lemans: {
    id: 'race_lemans',
    labelEn: 'Le Mans Prototype',
    labelJa: 'ル・マン耐久カー',
    wheelLayout: SPORT_WHEEL,
    parts: [
      { size: [1.18, 0.26, 1.98], pos: [0, 0.30, 0], mask: 0 },
      // Bubble canopy cockpit
      { shape: 'sphere', size: [0.64, 0.38, 0.92], pos: [0, 0.48, 0.06], mask: 2 },
      // Long shark dorsal fin
      { size: [0.06, 0.30, 0.78], pos: [0, 0.62, -0.52], mask: 1 },
      { size: [1.16, 0.07, 0.28], pos: [0, 0.74, -0.90], mask: 1 },
      ...pair(0.56, 0.64, -0.90, [0.06, 0.30, 0.32], 3),
      ...pair(0.42, 0.36, 0.98, [0.18, 0.09, 0.06], 4),
      ...pair(0.42, 0.36, -0.98, [0.24, 0.08, 0.06], 5),
    ],
  },
  race_dragster: {
    id: 'race_dragster',
    labelEn: 'Turbo Dragster',
    labelJa: 'ドラッグスター',
    wheelLayout: DRAG_WHEEL,
    parts: [
      ...baseSedan(1.92, 1.06, 0.32, 0.38),
      { size: [0.88, 0.30, 0.74], pos: [0, 0.66, -0.22], mask: 0 },
      { size: [0.90, 0.20, 0.58], pos: [0, 0.66, -0.22], mask: 2 },
      // Giant chrome supercharger blower popping out of hood
      { size: [0.36, 0.28, 0.42], pos: [0, 0.66, 0.46], mask: 4 },
      { size: [0.40, 0.10, 0.26], pos: [0, 0.82, 0.46], mask: 5 },
      // Side chrome exhaust pipes
      ...pair(0.56, 0.32, -0.10, [0.09, 0.72, 0.09], 4, 'cyl', [Math.PI / 2, 0, 0]),
      // Wheelie bar at rear
      ...pair(0.24, 0.22, -1.04, [0.06, 0.06, 0.36], 4),
    ],
  },
  race_shinkansen: {
    id: 'race_shinkansen',
    labelEn: 'Shinkansen Bullet',
    labelJa: '新幹線スピードカー',
    wheelLayout: SPORT_WHEEL,
    parts: [
      { size: [1.04, 0.34, 1.46], pos: [0, 0.36, -0.16], mask: 0 },
      // Sleek tapered bullet nose cone
      { size: [0.92, 0.26, 0.68], pos: [0, 0.32, 0.68], rot: [0.22, 0, 0], mask: 0 },
      { shape: 'sphere', size: [0.88, 0.30, 0.76], pos: [0, 0.30, 0.82], mask: 0 },
      // Iconic bullet stripe band
      { size: [1.07, 0.09, 1.66], pos: [0, 0.36, -0.02], mask: 1 },
      { size: [0.76, 0.22, 0.78], pos: [0, 0.56, 0.12], mask: 2 },
      { size: [0.82, 0.12, 0.32], pos: [0, 0.56, -0.68], mask: 1 },
      ...pair(0.32, 0.40, 0.98, [0.16, 0.08, 0.06], 4),
      ...pair(0.32, 0.36, -0.90, [0.20, 0.09, 0.06], 5),
    ],
  },

  // RETRO & OFF-ROAD (6)
  retro_jimny: {
    id: 'retro_jimny',
    labelEn: 'Jimny 4x4',
    labelJa: 'ジムニー4x4',
    wheelLayout: TRUCK_WHEEL,
    parts: [
      { size: [1.06, 0.40, 1.64], pos: [0, 0.44, 0], mask: 0 },
      { size: [1.00, 0.46, 0.98], pos: [0, 0.84, -0.22], mask: 0 },
      { size: [1.02, 0.30, 0.84], pos: [0, 0.84, -0.22], mask: 2 },
      { size: [1.10, 0.12, 0.14], pos: [0, 0.26, 0.84], mask: 3 },
      { size: [1.10, 0.12, 0.14], pos: [0, 0.26, -0.84], mask: 3 },
      // Signature rear spare tire
      { shape: 'cyl', size: [0.42, 0.18, 0.42], pos: [0, 0.56, -0.88], rot: [Math.PI / 2, 0, 0], mask: 3 },
      // Roof rack bars
      { size: [0.88, 0.06, 0.78], pos: [0, 1.10, -0.22], mask: 4 },
      ...pair(0.32, 0.48, 0.83, [0.16, 0.16, 0.06], 4, 'cyl', [Math.PI / 2, 0, 0]),
      ...pair(0.34, 0.40, -0.83, [0.18, 0.10, 0.06], 5),
    ],
  },
  retro_beetle: {
    id: 'retro_beetle',
    labelEn: 'Classic Beetle',
    labelJa: 'クラシックビートル',
    wheelLayout: STD_WHEEL,
    parts: [
      { size: [1.06, 0.34, 1.68], pos: [0, 0.36, 0], mask: 0 },
      // Bubbly domed turtle roofline
      { shape: 'sphere', size: [0.98, 0.72, 1.32], pos: [0, 0.62, -0.06], mask: 0 },
      { shape: 'sphere', size: [0.94, 0.42, 0.96], pos: [0, 0.72, -0.04], mask: 2 },
      // Rounded fender arches + chrome bumpers
      ...pair(0.46, 0.32, 0.54, [0.22, 0.26, 0.52], 0),
      ...pair(0.46, 0.32, -0.54, [0.22, 0.26, 0.52], 0),
      { size: [1.14, 0.08, 0.10], pos: [0, 0.26, 0.88], mask: 4 },
      { size: [1.14, 0.08, 0.10], pos: [0, 0.26, -0.88], mask: 4 },
      ...pair(0.38, 0.42, 0.82, [0.16, 0.16, 0.08], 4, 'cyl', [Math.PI / 2, 0, 0]),
      ...pair(0.36, 0.38, -0.82, [0.14, 0.12, 0.08], 5),
    ],
  },
  retro_mini: {
    id: 'retro_mini',
    labelEn: 'Mini Rally',
    labelJa: 'ミニクーパー',
    wheelLayout: STD_WHEEL,
    parts: [
      ...baseSedan(1.56, 1.06, 0.36, 0.37),
      { size: [0.96, 0.36, 0.98], pos: [0, 0.72, -0.14], mask: 1 },
      { size: [0.98, 0.24, 0.82], pos: [0, 0.71, -0.14], mask: 2 },
      // Twin hood stripes
      ...pair(0.20, 0.56, 0.46, [0.11, 0.03, 0.56], 1),
      ...pair(0.34, 0.42, 0.80, [0.16, 0.16, 0.06], 4, 'cyl', [Math.PI / 2, 0, 0]),
    ],
  },
  retro_camper: {
    id: 'retro_camper',
    labelEn: 'VW Camper Van',
    labelJa: 'レトロキャンパー',
    wheelLayout: TRUCK_WHEEL,
    parts: [
      // Two-tone iconic surf bus
      { size: [1.12, 0.46, 1.88], pos: [0, 0.42, 0], mask: 0 },
      { size: [1.10, 0.46, 1.86], pos: [0, 0.86, 0], mask: 1 },
      { size: [1.12, 0.28, 1.66], pos: [0, 0.84, 0.06], mask: 2 },
      // Giant front chrome emblem + round headlights
      { shape: 'cyl', size: [0.22, 0.05, 0.22], pos: [0, 0.50, 0.95], rot: [Math.PI / 2, 0, 0], mask: 4 },
      ...pair(0.38, 0.40, 0.95, [0.16, 0.16, 0.06], 4, 'cyl', [Math.PI / 2, 0, 0]),
      ...pair(0.38, 0.36, -0.95, [0.16, 0.12, 0.06], 5),
      // Roof surfboard!
      { size: [0.34, 0.06, 1.38], pos: [0.20, 1.16, -0.06], mask: 6 },
      { size: [0.12, 0.07, 1.10], pos: [0.20, 1.16, -0.06], mask: 1 },
    ],
  },
  retro_buggy: {
    id: 'retro_buggy',
    labelEn: 'Beach Buggy',
    labelJa: 'ビーチバギー',
    wheelLayout: TRUCK_WHEEL,
    parts: [
      { size: [0.92, 0.22, 1.66], pos: [0, 0.34, 0], mask: 0 },
      { size: [0.68, 0.20, 0.54], pos: [0, 0.48, 0.48], rot: [0.18, 0, 0], mask: 0 },
      // Open chrome roll cage
      ...pair(0.36, 0.72, 0.18, [0.06, 0.52, 0.06], 4, 'cyl', [-0.30, 0, 0]),
      ...pair(0.36, 0.72, -0.52, [0.06, 0.52, 0.06], 4, 'cyl', [0.22, 0, 0]),
      { size: [0.76, 0.06, 0.68], pos: [0, 0.96, -0.18], mask: 1 },
      ...pair(0.28, 0.52, 0.78, [0.14, 0.14, 0.08], 6, 'cyl', [Math.PI / 2, 0, 0]),
      { size: [0.46, 0.24, 0.42], pos: [0, 0.52, -0.56], mask: 4 },
    ],
  },
  retro_monster4x4: {
    id: 'retro_monster4x4',
    labelEn: 'Monster 4x4',
    labelJa: 'モンスター4x4',
    wheelLayout: MONSTER_WHEEL,
    parts: [
      // Heavy lifted pickup frame
      { size: [0.94, 0.22, 1.72], pos: [0, 0.34, 0], mask: 3 },
      { size: [1.14, 0.40, 1.88], pos: [0, 0.60, 0], mask: 0 },
      { size: [1.02, 0.38, 0.92], pos: [0, 0.98, 0.12], mask: 0 },
      { size: [1.04, 0.24, 0.76], pos: [0, 0.97, 0.12], mask: 2 },
      // Chrome roll bar & quad amber roof lights
      { size: [0.90, 0.06, 0.06], pos: [0, 1.24, 0.10], mask: 4 },
      ...pair(0.30, 1.29, 0.10, [0.11, 0.11, 0.08], 6),
      ...pair(0.10, 1.29, 0.10, [0.11, 0.11, 0.08], 6),
      // Beefy chrome bumpers
      { size: [1.20, 0.14, 0.16], pos: [0, 0.44, 0.96], mask: 4 },
      { size: [1.20, 0.14, 0.16], pos: [0, 0.44, -0.96], mask: 4 },
      ...pair(0.36, 0.62, 0.96, [0.20, 0.14, 0.06], 4),
      ...pair(0.36, 0.62, -0.96, [0.20, 0.14, 0.06], 5),
    ],
  },
};

export const CHOROQ_BODY_IDS: readonly string[] = Object.keys(CHOROQ_BLUEPRINTS);

export function getChoroQWheelLayout(bodyId?: string): ChoroQWheelLayout {
  if (bodyId && CHOROQ_BLUEPRINTS[bodyId]) {
    return CHOROQ_BLUEPRINTS[bodyId].wheelLayout;
  }
  return STD_WHEEL;
}

/**
 * Compiles any Choro-Q blueprint into a single non-indexed BufferGeometry
 * with an `aPartMask` float attribute (1 draw call total for the entire body!).
 */
export function compileChoroQBodyGeometry(bodyId: string, scale = 1.0): THREE.BufferGeometry {
  const bp = CHOROQ_BLUEPRINTS[bodyId] || CHOROQ_BLUEPRINTS.jdm_gtr;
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
