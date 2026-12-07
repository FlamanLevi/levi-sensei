import * as THREE from 'three';
import { createAspectMatchedSignTexture, drawFittedText } from './signCanvasHelper';
import {
  getConcretePanelTexture,
  getArchitecturalBumpMap,
  getLawnGrassTexture,
  getClearShowcaseGlassMaterial,
} from './wallTextures';
import {
  buildAshlarQuoinStack,
  buildFlutedColumn,
  buildWroughtIronWallLamp,
} from './heroDetailKit';

export interface StadiumPalette {
  id: string;
  label: string;
  /** Primary team accent (rim, ribs, entrance arch, dugouts, banner bg) */
  primaryHex: number;
  primaryCss: string;
  /** Secondary team accent (alternate bleachers, trim, flags) */
  secondaryHex: number;
  secondaryCss: string;
  /** Banner text / border highlight */
  highlightCss: string;
  /** LED perimeter glow */
  ledHex: number;
  ledEmissiveHex: number;
  /** Classic rival palette id for scoreboard & pitch opponent kits */
  rivalId: string;
}

export const STADIUM_PALETTES: Record<string, StadiumPalette> = {
  baystars: {
    id: 'baystars',
    label: 'Yokohama Blue (BayStars)',
    primaryHex: 0x004b9c,
    primaryCss: '#004b9c',
    secondaryHex: 0x0284c7,
    secondaryCss: '#0284c7',
    highlightCss: '#facc15',
    ledHex: 0x38bdf8,
    ledEmissiveHex: 0x0284c7,
    rivalId: 'swallows',
  },
  giants: {
    id: 'giants',
    label: 'Tokyo Orange (Giants)',
    primaryHex: 0xf97316,
    primaryCss: '#ea580c',
    secondaryHex: 0x18181b,
    secondaryCss: '#18181b',
    highlightCss: '#ffffff',
    ledHex: 0xfb923c,
    ledEmissiveHex: 0xea580c,
    rivalId: 'tigers',
  },
  tigers: {
    id: 'tigers',
    label: 'Kansai Gold (Tigers)',
    primaryHex: 0xeab308,
    primaryCss: '#ca8a04',
    secondaryHex: 0x18181b,
    secondaryCss: '#18181b',
    highlightCss: '#fef08a',
    ledHex: 0xfde047,
    ledEmissiveHex: 0xca8a04,
    rivalId: 'giants',
  },
  swallows: {
    id: 'swallows',
    label: 'Meiji Navy & Lime (Swallows)',
    primaryHex: 0x0c2340,
    primaryCss: '#0c2340',
    secondaryHex: 0x65a30d,
    secondaryCss: '#65a30d',
    highlightCss: '#a3e635',
    ledHex: 0x84cc16,
    ledEmissiveHex: 0x4d7c0f,
    rivalId: 'baystars',
  },
  carp: {
    id: 'carp',
    label: 'Hiroshima Crimson (Carp)',
    primaryHex: 0xdc2626,
    primaryCss: '#dc2626',
    secondaryHex: 0x1e3a8a,
    secondaryCss: '#1e3a8a',
    highlightCss: '#ffffff',
    ledHex: 0xf87171,
    ledEmissiveHex: 0xdc2626,
    rivalId: 'dragons',
  },
  dragons: {
    id: 'dragons',
    label: 'Nagoya Royal (Dragons)',
    primaryHex: 0x003399,
    primaryCss: '#003399',
    secondaryHex: 0x2563eb,
    secondaryCss: '#2563eb',
    highlightCss: '#e0f2fe',
    ledHex: 0x60a5fa,
    ledEmissiveHex: 0x1d4ed8,
    rivalId: 'carp',
  },
  hawks: {
    id: 'hawks',
    label: 'Fukuoka Yellow (Hawks)',
    primaryHex: 0xfacc15,
    primaryCss: '#eab308',
    secondaryHex: 0x111827,
    secondaryCss: '#111827',
    highlightCss: '#111827',
    ledHex: 0xfef08a,
    ledEmissiveHex: 0xeab308,
    rivalId: 'buffaloes',
  },
  fighters: {
    id: 'fighters',
    label: 'Hokkaido Sky & Gold (Fighters)',
    primaryHex: 0x0066b3,
    primaryCss: '#0066b3',
    secondaryHex: 0xd4a017,
    secondaryCss: '#d4a017',
    highlightCss: '#fef08a',
    ledHex: 0x38bdf8,
    ledEmissiveHex: 0x0284c7,
    rivalId: 'eagles',
  },
  marines: {
    id: 'marines',
    label: 'Chiba Black & White (Marines)',
    primaryHex: 0x18181b,
    primaryCss: '#18181b',
    secondaryHex: 0xe2e8f0,
    secondaryCss: '#94a3b8',
    highlightCss: '#ef4444',
    ledHex: 0xf8fafc,
    ledEmissiveHex: 0x94a3b8,
    rivalId: 'lions',
  },
  buffaloes: {
    id: 'buffaloes',
    label: 'Osaka Navy & Gold (Buffaloes)',
    primaryHex: 0x0b1f3a,
    primaryCss: '#0b1f3a',
    secondaryHex: 0xc59b27,
    secondaryCss: '#c59b27',
    highlightCss: '#fde047',
    ledHex: 0xfacc15,
    ledEmissiveHex: 0xa16207,
    rivalId: 'hawks',
  },
  eagles: {
    id: 'eagles',
    label: 'Sendai Claret & Gold (Eagles)',
    primaryHex: 0x880d1e,
    primaryCss: '#880d1e',
    secondaryHex: 0xd97706,
    secondaryCss: '#d97706',
    highlightCss: '#fde047',
    ledHex: 0xf43f5e,
    ledEmissiveHex: 0x880d1e,
    rivalId: 'fighters',
  },
  lions: {
    id: 'lions',
    label: 'Saitama Legend Blue (Lions)',
    primaryHex: 0x102961,
    primaryCss: '#102961',
    secondaryHex: 0x38bdf8,
    secondaryCss: '#0284c7',
    highlightCss: '#7dd3fc',
    ledHex: 0x38bdf8,
    ledEmissiveHex: 0x1d4ed8,
    rivalId: 'marines',
  },
};

export function resolveStadiumPalette(palette?: string | StadiumPalette): StadiumPalette {
  if (!palette) return STADIUM_PALETTES.baystars;
  if (typeof palette === 'string') {
    return STADIUM_PALETTES[palette] ?? STADIUM_PALETTES.baystars;
  }
  return palette;
}

export interface StadiumOptions {
  includeRoad?: boolean;
  includeLandscaping?: boolean;
  scale?: number;
  palette?: string | StadiumPalette;
}

const cachedScoreboardTexMap = new Map<string, THREE.CanvasTexture>();
const cachedEntranceBannerTexMap = new Map<string, THREE.CanvasTexture>();

function createScoreboardTexture(pal: StadiumPalette, rival: StadiumPalette): THREE.CanvasTexture {
  const key = `${pal.id}_vs_${rival.id}`;
  const existing = cachedScoreboardTexMap.get(key);
  if (existing) return existing;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = pal.primaryCss;
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, 500, 244);

    ctx.fillStyle = pal.highlightCss === '#111827' ? '#fde047' : pal.highlightCss;
    ctx.font = 'bold 34px "UD Digi Kyokasho NP-R", "BIZ UDPGothic", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MIDORI ARENA STADIUM', 256, 48);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 20px "UD Digi Kyokasho NP-R", "BIZ UDPGothic", sans-serif';
    ctx.fillText('市立スタジアム・競技場', 256, 76);

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(40, 96, 432, 100);

    // Home team badge bar
    ctx.fillStyle = pal.primaryCss;
    ctx.fillRect(48, 114, 14, 64);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 28px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('HOME', 74, 154);

    ctx.fillStyle = '#22c55e';
    ctx.font = '900 46px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('3 - 2', 256, 158);

    // Away team badge bar
    ctx.fillStyle = rival.primaryCss;
    ctx.fillRect(450, 114, 14, 64);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '900 28px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('AWAY', 438, 154);

    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 22px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('MATCH TIME: 84:20  [LIVE]', 256, 230);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.userData.isSharedResource = true;
  cachedScoreboardTexMap.set(key, texture);
  return texture;
}

function createEntranceBannerTexture(pal: StadiumPalette): THREE.CanvasTexture {
  const existing = cachedEntranceBannerTexMap.get(pal.id);
  if (existing) return existing;
  const texture = createAspectMatchedSignTexture(6.6, 0.95, (ctx, W, H) => {
    ctx.fillStyle = pal.primaryCss;
    ctx.fillRect(0, 0, W, H);
    const band = Math.round(H * 0.12);
    ctx.fillStyle = pal.secondaryCss;
    ctx.fillRect(0, 0, W, band);
    ctx.fillRect(0, H - band, W, band);
    ctx.strokeStyle = pal.highlightCss;
    ctx.lineWidth = Math.max(4, Math.round(H * 0.035));
    ctx.strokeRect(8, band + 3, W - 16, H - band * 2 - 6);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = pal.highlightCss;
    drawFittedText(ctx, 'STADIUM', W * 0.5, H * 0.40, W - 64, Math.round(H * 0.36), 900);
    ctx.fillStyle = pal.highlightCss === '#111827' ? '#1f2937' : '#ffffff';
    drawFittedText(ctx, '競技場 (スタジアム)', W * 0.5, H * 0.72, W - 64, Math.round(H * 0.20), 700);
  });
  cachedEntranceBannerTexMap.set(pal.id, texture);
  return texture;
}

/**
 * Tier 3: Stadium (競技場・スタジアム) - `hwg5_u19_15`
 * Footprint: strictly within 18.0m x 18.0m (3U x 3U)
 * Maximum Height: 17.2m (Floodlight Towers <= 18.0m)
 */
export function buildStadiumMesh(options: StadiumOptions = {}): THREE.Group {
  const {
    includeRoad = true,
    includeLandscaping = true,
    scale = 1.0,
    palette,
  } = options;
  const pal = resolveStadiumPalette(palette);
  const rival = STADIUM_PALETTES[pal.rivalId] ?? STADIUM_PALETTES.giants;

  const stadium = new THREE.Group();
  stadium.name = 'Tier3_Stadium_hwg5_u19_15';

  const bumpTex = getArchitecturalBumpMap();

  // --- Materials ---
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.7 });
  const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.75 });
  const concourseMat = new THREE.MeshStandardMaterial({ color: 0xcfd8dc, roughness: 0.8 });
  const arenaWallMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    map: getConcretePanelTexture(),
    bumpMap: bumpTex,
    bumpScale: 0.02,
    roughness: 0.5,
  });
  const arenaAccentMat = new THREE.MeshStandardMaterial({ color: pal.primaryHex, roughness: 0.45, metalness: 0.15 });
  const grassTex = getLawnGrassTexture();
  const turfDarkMat = new THREE.MeshStandardMaterial({ color: 0x15803d, map: grassTex, roughness: 0.72 });
  const turfLightMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, map: grassTex, roughness: 0.72 });
  const pitchLineMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
  const bleacherBlueMat = new THREE.MeshStandardMaterial({ color: pal.primaryHex, roughness: 0.65 });
  const bleacherSkyMat = new THREE.MeshStandardMaterial({ color: pal.secondaryHex, roughness: 0.65 });
  const canopyWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.35,
    side: THREE.DoubleSide,
  });
  const pylonMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.38, metalness: 0.65 });
  const darkSlateMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
  const lampGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xfef08a,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const ledRibbonMat = new THREE.MeshStandardMaterial({
    color: pal.ledHex,
    emissive: pal.ledEmissiveHex,
    emissiveIntensity: 0.65,
    roughness: 0.3,
  });
  const clearGlassMat = getClearShowcaseGlassMaterial();
  const goalPostMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.25 });
  const redKitMat = new THREE.MeshStandardMaterial({ color: pal.primaryHex, roughness: 0.5 });
  const blueKitMat = new THREE.MeshStandardMaterial({ color: rival.primaryHex, roughness: 0.5 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xfed7aa, roughness: 0.6 });

  function makeEllipticalRing(
    rxOuter: number,
    rzOuter: number,
    rxInner: number,
    rzInner: number,
    height: number,
    segments = 24
  ): THREE.ExtrudeGeometry {
    const shape = new THREE.Shape();
    shape.absellipse(0, 0, rxOuter, rzOuter, 0, Math.PI * 2, false, 0);
    const hole = new THREE.Path();
    hole.absellipse(0, 0, rxInner, rzInner, 0, Math.PI * 2, true, 0);
    shape.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: false,
      curveSegments: segments,
    });
    geo.rotateX(-Math.PI / 2);
    return geo;
  }

  // 1. BASE FOOTPRINT & INFRASTRUCTURE (18m x 18m Lot)
  const foundationGeo = new THREE.BoxGeometry(18.0, 0.18, 16.5);
  const foundation = new THREE.Mesh(foundationGeo, concourseMat);
  foundation.position.set(0, 0.09, -0.75);
  foundation.receiveShadow = true;
  stadium.add(foundation);

  // Unobstructed Pedestrian Sidewalk: Z in [+7.5, +9.0]
  const sidewalkGeo = new THREE.BoxGeometry(18.0, 0.18, 1.5);
  const sidewalk = new THREE.Mesh(sidewalkGeo, sidewalkMat);
  sidewalk.position.set(0, 0.09, 8.25);
  sidewalk.receiveShadow = true;
  stadium.add(sidewalk);

  const curbGeo = new THREE.BoxGeometry(18.0, 0.20, 0.15);
  const curb = new THREE.Mesh(curbGeo, curbMat);
  curb.position.set(0, 0.10, 9.0);
  curb.receiveShadow = true;
  stadium.add(curb);

  if (includeRoad) {
    const roadGeo = new THREE.BoxGeometry(18.0, 0.02, 1.8);
    const road = new THREE.Mesh(roadGeo, asphaltMat);
    road.position.set(0, 0.01, 9.9);
    road.receiveShadow = true;
    stadium.add(road);

    for (let i = -8.0; i <= 8.0; i += 2.4) {
      const stripeGeo = new THREE.BoxGeometry(1.2, 0.025, 0.12);
      const stripe = new THREE.Mesh(stripeGeo, pitchLineMat);
      stripe.position.set(i, 0.02, 9.4);
      stadium.add(stripe);
    }
  }

  // 2. STADIUM ARENA BOWL (Solid Extruded Elliptical Wall — Zero Backface Culling)
  const arenaGroup = new THREE.Group();
  arenaGroup.position.set(0, 0.18, -1.2);

  const outerWall = new THREE.Mesh(makeEllipticalRing(8.05, 8.05 * 0.78, 7.42, 7.42 * 0.78, 6.8, 28), arenaWallMat);
  outerWall.position.set(0, 0, 0);
  outerWall.castShadow = true;
  outerWall.receiveShadow = true;
  arenaGroup.add(outerWall);

  const rim = new THREE.Mesh(makeEllipticalRing(8.22, 8.22 * 0.78, 7.35, 7.35 * 0.78, 0.58, 28), arenaAccentMat);
  rim.position.set(0, 6.65, 0);
  arenaGroup.add(rim);

  // Vertical Facade Ribs
  const ribGeo = new THREE.BoxGeometry(0.24, 6.9, 0.38);
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
    const rib = new THREE.Mesh(ribGeo, arenaAccentMat);
    const rx = Math.sin(a) * 8.08;
    const rz = Math.cos(a) * 8.08 * 0.78;
    rib.position.set(rx, 3.45, rz);
    rib.rotation.y = a;
    rib.castShadow = true;
    arenaGroup.add(rib);
  }

  // 3. GREEN SOCCER PITCH, CURVED OVAL RUNNING TRACK & GOALS (detail1)
  const trackMat = new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.8 });
  const trackBase = new THREE.Mesh(makeEllipticalRing(6.35, 4.45, 4.95, 3.15, 0.04, 28), trackMat);
  trackBase.position.set(0, 0.36, 0);
  trackBase.receiveShadow = true;
  arenaGroup.add(trackBase);

  // Concentric White Oval Lane Markings + Sprint Finish Line
  [5.4, 5.85].forEach((lrx, idx) => {
    const lrz = 3.55 + idx * 0.42;
    const laneRing = new THREE.Mesh(makeEllipticalRing(lrx + 0.04, lrz + 0.04, lrx, lrz, 0.012, 28), pitchLineMat);
    laneRing.position.set(0, 0.402, 0);
    arenaGroup.add(laneRing);
  });
  const finishLine = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.015, 1.2), pitchLineMat);
  finishLine.position.set(0, 0.405, 3.78);
  arenaGroup.add(finishLine);

  const numBands = 8;
  const bandW = 9.6 / numBands;
  for (let b = 0; b < numBands; b++) {
    const bx = -4.8 + (b + 0.5) * bandW;
    const bandMesh = new THREE.Mesh(
      new THREE.BoxGeometry(bandW, 0.05, 6.0),
      b % 2 === 0 ? turfDarkMat : turfLightMat
    );
    bandMesh.position.set(bx, 0.41, 0);
    bandMesh.receiveShadow = true;
    arenaGroup.add(bandMesh);
  }

  const touchLineN = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.01, 0.08), pitchLineMat);
  touchLineN.position.set(0, 0.44, -2.96);
  const touchLineS = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.01, 0.08), pitchLineMat);
  touchLineS.position.set(0, 0.44, 2.96);
  const goalLineW = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.01, 6.0), pitchLineMat);
  goalLineW.position.set(-4.76, 0.44, 0);
  const goalLineE = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.01, 6.0), pitchLineMat);
  goalLineE.position.set(4.76, 0.44, 0);
  arenaGroup.add(touchLineN, touchLineS, goalLineW, goalLineE);

  const centerCircleGeo = new THREE.RingGeometry(1.0, 1.08, 32);
  const centerCircle = new THREE.Mesh(centerCircleGeo, pitchLineMat);
  centerCircle.rotation.x = -Math.PI / 2;
  centerCircle.position.set(0, 0.44, 0);
  const centerLine = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.01, 5.9), pitchLineMat);
  centerLine.position.set(0, 0.44, 0);
  const soccerBall = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), pitchLineMat);
  soccerBall.position.set(0, 0.53, 0);
  arenaGroup.add(centerCircle, centerLine, soccerBall);

  // Articulated 3D Soccer Players on Pitch (Red Team vs. Blue Team)
  [
    { x: -2.2, z: -0.9, mat: redKitMat, rot: 0.4 },
    { x: -1.1, z: 0.8, mat: redKitMat, rot: 0.9 },
    { x: -4.2, z: 0.0, mat: redKitMat, rot: Math.PI / 2 },
    { x: 2.2, z: 0.9, mat: blueKitMat, rot: -2.6 },
    { x: 1.1, z: -0.8, mat: blueKitMat, rot: -2.0 },
    { x: 4.2, z: 0.0, mat: blueKitMat, rot: -Math.PI / 2 },
  ].forEach((p) => {
    const pGroup = new THREE.Group();
    pGroup.position.set(p.x, 0.435, p.z);
    pGroup.rotation.y = p.rot;
    [-0.045, 0.045].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.022, 0.18, 6), skinMat);
      leg.position.set(lx, 0.09, 0);
      pGroup.add(leg);
    });
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.22, 8), p.mat);
    torso.position.y = 0.28;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), skinMat);
    head.position.y = 0.46;
    pGroup.add(torso, head);
    arenaGroup.add(pGroup);
  });

  // Aligned Penalty Boxes & 4 Corner Flags
  [-4.76, 4.76].forEach((px) => {
    const dir = px < 0 ? 1 : -1;
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.01, 3.2), pitchLineMat);
    box.position.set(px + dir * 1.15, 0.44, 0);
    const boxTop = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.01, 0.08), pitchLineMat);
    boxTop.position.set(px + dir * 0.575, 0.44, 1.6);
    const boxBtm = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.01, 0.08), pitchLineMat);
    boxBtm.position.set(px + dir * 0.575, 0.44, -1.6);
    arenaGroup.add(box, boxTop, boxBtm);
  });

  [
    [-4.7, -2.9], [4.7, -2.9], [-4.7, 2.9], [4.7, 2.9],
  ].forEach(([cx, cz]) => {
    const cPole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.45, 6), pitchLineMat);
    cPole.position.set(cx, 0.65, cz);
    const cFlag = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.01), redKitMat);
    cFlag.position.set(cx + 0.08, 0.82, cz);
    arenaGroup.add(cPole, cFlag);
  });

  // Glowing LED Perimeter Advertising Boards along North & South Touchlines
  [-3.45, 3.45].forEach((az) => {
    const adBoard = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.32, 0.06), ledRibbonMat);
    adBoard.position.set(0, 0.56, az);
    arenaGroup.add(adBoard);
  });

  // Team Dugout Benches with Glazed Side Walls & Support Posts
  [-2.2, 2.2].forEach((dx) => {
    const dugoutGroup = new THREE.Group();
    dugoutGroup.position.set(dx, 0.42, 3.2);
    const dCanopy = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.05, 0.6), arenaAccentMat);
    dCanopy.position.set(0, 0.85, 0);
    const dBench = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.25, 0.35), darkSlateMat);
    dBench.position.set(0, 0.15, -0.05);
    [-0.76, 0.76].forEach((sx) => {
      const sWall = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.82, 0.55), clearGlassMat);
      sWall.position.set(sx, 0.42, 0);
      dugoutGroup.add(sWall);
    });
    dugoutGroup.add(dCanopy, dBench);
    arenaGroup.add(dugoutGroup);
  });

  // Solid Tubular Soccer Goals (No wireframe draw call)
  [-4.95, 4.95].forEach((gx) => {
    const goalGroup = new THREE.Group();
    goalGroup.position.set(gx, 0.43, 0);

    const postGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.95, 8);
    const leftPost = new THREE.Mesh(postGeo, goalPostMat);
    leftPost.position.set(0, 0.475, -0.95);
    const rightPost = new THREE.Mesh(postGeo, goalPostMat);
    rightPost.position.set(0, 0.475, 0.95);

    const crossbarGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.9, 8);
    const crossbar = new THREE.Mesh(crossbarGeo, goalPostMat);
    crossbar.rotation.x = Math.PI / 2;
    crossbar.position.set(0, 0.95, 0);

    const netDepth = 0.48;
    const netOffset = gx < 0 ? -netDepth : netDepth;
    [-0.95, 0.95].forEach((gz) => {
      const backPost = new THREE.Mesh(postGeo, goalPostMat);
      backPost.position.set(netOffset, 0.475, gz);
      const topSide = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, netDepth, 6), goalPostMat);
      topSide.rotation.z = Math.PI / 2;
      topSide.position.set(netOffset / 2, 0.94, gz);
      goalGroup.add(backPost, topSide);
    });
    const backBar = new THREE.Mesh(crossbarGeo, goalPostMat);
    backBar.rotation.x = Math.PI / 2;
    backBar.position.set(netOffset, 0.95, 0);

    goalGroup.add(leftPost, rightPost, crossbar, backBar);
    arenaGroup.add(goalGroup);
  });

  // 4. SOLID CAPPED STEPPED BLEACHERS, VIP PRESS BOX & CANTILEVERED NORTH ROOF CANOPY
  for (let tier = 1; tier <= 4; tier++) {
    const rIn = 5.3 + tier * 0.52;
    const rOut = rIn + 0.54;
    const bleacherGeo = makeEllipticalRing(rOut, rOut * 0.78, rIn, rIn * 0.78, 0.52, 28);
    const bleachers = new THREE.Mesh(
      bleacherGeo,
      tier % 2 === 0 ? bleacherBlueMat : bleacherSkyMat
    );
    bleachers.position.set(0, 0.42 + (tier - 1) * 0.52, 0);
    arenaGroup.add(bleachers);
  }

  const vipBox = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.15, 0.95), clearGlassMat);
  vipBox.position.set(0, 5.6, -5.4);
  const vipRoof = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.14, 1.1), arenaAccentMat);
  vipRoof.position.set(0, 6.24, -5.4);
  [-2.2, 2.2].forEach((vx) => {
    const vCol = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 0.18), pylonMat);
    vCol.position.set(vx, 4.1, -5.4);
    arenaGroup.add(vCol);
  });

  const northRoofCanopy = new THREE.Mesh(
    new THREE.CylinderGeometry(8.2, 6.2, 0.16, 24, 1, true, Math.PI * 0.65, Math.PI * 0.7),
    canopyWhiteMat
  );
  northRoofCanopy.scale.set(1.0, 1.0, 0.78);
  northRoofCanopy.position.set(0, 7.15, 0);
  // North Roof Cantilever Trusses (Keep South rim Z in [+2.0, +5.5] clear above Y=4.5m for detail1!)
  [-0.55, -0.18, 0.18, 0.55].forEach((angOffset) => {
    const ang = Math.PI + angOffset;
    const truss = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 2.2), pylonMat);
    truss.position.set(Math.sin(ang) * 7.0, 6.98, Math.cos(ang) * 7.0 * 0.78);
    truss.rotation.y = ang;
    arenaGroup.add(truss);
  });
  arenaGroup.add(vipBox, vipRoof, northRoofCanopy);

  // 5. GIANT ILLUMINATED LED JUMBOTRON SCOREBOARD WITH SUPPORT STANCHIONS (detail2: North Stand)
  const scoreboardGroup = new THREE.Group();
  scoreboardGroup.position.set(0, 8.3, -5.2);

  [-1.8, 1.8].forEach((sx) => {
    const stanchion = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.5, 0.24), pylonMat);
    stanchion.position.set(sx, -1.7, -0.05);
    scoreboardGroup.add(stanchion);
  });

  const boardFrameGeo = new THREE.BoxGeometry(4.8, 2.4, 0.32);
  const boardFrame = new THREE.Mesh(boardFrameGeo, pylonMat);
  boardFrame.castShadow = true;

  const boardScreenGeo = new THREE.PlaneGeometry(4.6, 2.2);
  const scoreTex = createScoreboardTexture(pal, rival);
  const boardMat = new THREE.MeshStandardMaterial({
    map: scoreTex,
    emissive: 0xffffff,
    emissiveMap: scoreTex,
    emissiveIntensity: 0.65,
    roughness: 0.25,
  });
  const boardScreen = new THREE.Mesh(boardScreenGeo, boardMat);
  boardScreen.position.set(0, 0, 0.17);

  scoreboardGroup.add(boardFrame, boardScreen);
  arenaGroup.add(scoreboardGroup);

  // 6. FOUR CORNER FLOODLIGHT TOWERS WITH OPEN CATWALKS & FIXED PITCH AIMING (detail2: Height 17.2m <= 18m)
  const towerPositions = [
    [-7.2, -4.8],
    [+7.2, -4.8],
    [-7.2, +3.2],
    [+7.2, +3.2],
  ];

  towerPositions.forEach(([tx, tz]) => {
    const towerGroup = new THREE.Group();
    towerGroup.position.set(tx, 0.18, tz);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.6, 1.15), curbMat);
    plinth.position.y = 0.3;
    const pylonGeo = new THREE.CylinderGeometry(0.2, 0.45, 16.0, 10);
    const pylon = new THREE.Mesh(pylonGeo, pylonMat);
    pylon.position.set(0, 8.0, 0);
    pylon.castShadow = true;
    towerGroup.add(plinth, pylon);

    for (let h = 2.0; h < 15.5; h += 2.5) {
      const ringGeo = new THREE.TorusGeometry(0.38 - h * 0.015, 0.04, 6, 12);
      ringGeo.rotateX(Math.PI / 2);
      const ring = new THREE.Mesh(ringGeo, pylonMat);
      ring.position.set(0, h, 0);
      towerGroup.add(ring);
    }

    const catwalk = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.10, 0.9), pylonMat);
    catwalk.position.set(0, 15.3, 0);
    towerGroup.add(catwalk);
    [-0.43, 0.43].forEach((cz) => {
      const railBar = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.04, 0.04), arenaAccentMat);
      railBar.position.set(0, 15.65, cz);
      towerGroup.add(railBar);
    });

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 16.2, 0);
    // Aim directly at soccer pitch center (0, 0.4, -1.2) in world coords
    headGroup.lookAt(-tx, 0.4 - 0.18, -1.2 - tz);

    const headFrameGeo = new THREE.BoxGeometry(1.75, 1.25, 0.35);
    const headFrame = new THREE.Mesh(headFrameGeo, pylonMat);
    headGroup.add(headFrame);

    for (let col = -0.55; col <= 0.55; col += 0.55) {
      for (let row = -0.35; row <= 0.35; row += 0.7) {
        const lampGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.08, 12);
        lampGeo.rotateX(Math.PI / 2);
        const lamp = new THREE.Mesh(lampGeo, lampGlowMat);
        lamp.position.set(col, row, 0.2);
        headGroup.add(lamp);
      }
    }

    towerGroup.add(headGroup);
    stadium.add(towerGroup);
  });

  stadium.add(arenaGroup);

  // 7. CIVIC FORECOURT ENTRANCE PLAZA (Z in [+6.0, +7.5])
  const plazaGroup = new THREE.Group();
  plazaGroup.position.set(0, 0.18, 6.5);

  const archGroup = new THREE.Group();
  const colGeo = new THREE.BoxGeometry(0.65, 4.2, 0.65);
  const leftCol = new THREE.Mesh(colGeo, arenaAccentMat);
  leftCol.position.set(-3.2, 2.1, 0);
  leftCol.castShadow = true;

  const rightCol = new THREE.Mesh(colGeo, arenaAccentMat);
  rightCol.position.set(3.2, 2.1, 0);
  rightCol.castShadow = true;

  const bannerGeo = new THREE.BoxGeometry(7.0, 1.1, 0.32);
  const banner = new THREE.Mesh(bannerGeo, arenaAccentMat);
  banner.position.set(0, 4.4, 0);
  banner.castShadow = true;

  const bannerSignGeo = new THREE.PlaneGeometry(6.6, 0.95);
  const bannerTex = createEntranceBannerTexture(pal);
  const bannerSignMat = new THREE.MeshStandardMaterial({
    map: bannerTex,
    emissive: 0xffffff,
    emissiveMap: bannerTex,
    emissiveIntensity: 0.45,
    roughness: 0.3,
  });
  const bannerSign = new THREE.Mesh(bannerSignGeo, bannerSignMat);
  bannerSign.position.set(0, 4.4, 0.17);

  [-3.2, 3.2].forEach((ax) => {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.36, 0.86), pylonMat);
    plinth.position.set(ax, 0.18, 0);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.22, 0.82), pylonMat);
    cap.position.set(ax, 3.85, 0);
    const col = buildFlutedColumn({
      radius: 0.14,
      height: 3.8,
      color: 0xe2e8f0,
      baseColor: 0x334155,
    });
    col.position.set(ax + (ax < 0 ? -0.55 : 0.55), 0, 0.15);
    const archLamp = buildWroughtIronWallLamp({ ironColor: 0x1e293b, glowColor: 0xfef08a });
    archLamp.position.set(ax, 2.65, 0.35);
    archGroup.add(plinth, cap, col, archLamp);
  });
  const archQuoins = buildAshlarQuoinStack({
    width: 7.0,
    depth: 0.65,
    height: 4.2,
    quoinColor: 0x334155,
    plinthColor: 0x475569,
    frontOpenWidth: 5.4,
  });
  archGroup.add(leftCol, rightCol, banner, bannerSign, archQuoins);
  plazaGroup.add(archGroup);

  [-1.6, 0, 1.6].forEach((tx) => {
    const turnstileGeo = new THREE.BoxGeometry(0.35, 0.95, 0.8);
    const turnstile = new THREE.Mesh(turnstileGeo, pylonMat);
    turnstile.position.set(tx, 0.48, -0.4);
    turnstile.castShadow = true;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.45, 6), goalPostMat);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(tx + 0.32, 0.72, -0.4);
    plazaGroup.add(turnstile, arm);
  });

  // Twin Forecourt Ticket/Merchandise Kiosks
  [-5.8, 5.8].forEach((kx) => {
    const kiosk = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.1, 1.1), arenaWallMat);
    kiosk.position.set(kx, 1.05, -0.2);
    const kRoof = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.16, 1.3), arenaAccentMat);
    kRoof.position.set(kx, 2.16, -0.2);
    const kWin = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.75, 0.05), clearGlassMat);
    kWin.position.set(kx, 1.25, 0.36);
    plazaGroup.add(kiosk, kRoof, kWin);
  });

  if (includeLandscaping) {
    const flagMats = [
      new THREE.MeshStandardMaterial({ color: pal.primaryHex, roughness: 0.6, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ color: pal.secondaryHex, roughness: 0.6, side: THREE.DoubleSide }),
    ];
    [-5.5, +5.5].forEach((fx, idx) => {
      const poleGeo = new THREE.CylinderGeometry(0.04, 0.05, 5.5, 8);
      const pole = new THREE.Mesh(poleGeo, pylonMat);
      pole.position.set(fx, 2.75, 0);
      pole.castShadow = true;

      const flagGeo = new THREE.PlaneGeometry(1.0, 0.6);
      const flag = new THREE.Mesh(flagGeo, flagMats[idx]);
      flag.position.set(fx + 0.5, 5.0, 0);
      plazaGroup.add(pole, flag);
    });
  }

  stadium.add(plazaGroup);

  if (scale !== 1.0) {
    stadium.scale.setScalar(scale);
  }

  return stadium;
}
