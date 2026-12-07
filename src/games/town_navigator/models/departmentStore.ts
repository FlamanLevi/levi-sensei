import * as THREE from 'three';
import { createStandardSignTexture } from './signCanvasHelper';
import {
  getBrickTileTexture,
  buildPerimeterRailing,
  addWrapAroundWindows,
  getClearShowcaseGlassMaterial,
} from './wallTextures';
import {
  buildSculptedAwning,
  buildProjectingBladeBracket,
} from './heroFacadeKit';
import {
  buildAshlarQuoinStack,
  buildCarvedBuildingShell,
  buildDentilCornice,
  buildFlutedColumn,
  buildHollowWindowFrame,
  buildInteriorDioramaBox,
} from './heroDetailKit';

export interface DepartmentStorePalette {
  id: string;
  label: string;
  wallHex: number;
  trimMetalHex: number;
  primaryHex: number;
  primaryCss: string;
  carpetHex: number;
  marqueeBgCss: string;
  accentCss: string;
}

export const DEPARTMENT_STORE_PALETTES: Record<string, DepartmentStorePalette> = {
  takashimaya: {
    id: 'takashimaya',
    label: 'Takashimaya Style',
    wallHex: 0xffedd5,
    trimMetalHex: 0xd97706,
    primaryHex: 0xdc2626,
    primaryCss: '#dc2626',
    carpetHex: 0x991b1b,
    marqueeBgCss: '#78350f',
    accentCss: '#facc15',
  },
  isetan: {
    id: 'isetan',
    label: 'Isetan Style',
    wallHex: 0xf5f5f4,
    trimMetalHex: 0x3f3f46,
    primaryHex: 0x15803d,
    primaryCss: '#15803d',
    carpetHex: 0x14532d,
    marqueeBgCss: '#18181b',
    accentCss: '#facc15',
  },
  mitsukoshi: {
    id: 'mitsukoshi',
    label: 'Mitsukoshi Style',
    wallHex: 0xfef3c7,
    trimMetalHex: 0xb45309,
    primaryHex: 0x881337,
    primaryCss: '#881337',
    carpetHex: 0x4c0519,
    marqueeBgCss: '#4c0519',
    accentCss: '#fde047',
  },
  tokyu: {
    id: 'tokyu',
    label: 'Tokyu Dept. Style',
    wallHex: 0xf1f5f9,
    trimMetalHex: 0x94a3b8,
    primaryHex: 0x1e3a8a,
    primaryCss: '#1e3a8a',
    carpetHex: 0x172554,
    marqueeBgCss: '#0f172a',
    accentCss: '#e2e8f0',
  },
  seibu: {
    id: 'seibu',
    label: 'Seibu Style',
    wallHex: 0xf8fafc,
    trimMetalHex: 0x0284c7,
    primaryHex: 0x0369a1,
    primaryCss: '#0369a1',
    carpetHex: 0x0c4a6e,
    marqueeBgCss: '#0c4a6e',
    accentCss: '#bae6fd',
  },
  daimaru: {
    id: 'daimaru',
    label: 'Daimaru Style',
    wallHex: 0xf0fdfa,
    trimMetalHex: 0xd97706,
    primaryHex: 0x0f766e,
    primaryCss: '#0f766e',
    carpetHex: 0x115e59,
    marqueeBgCss: '#134e4a',
    accentCss: '#fde047',
  },
};

export function resolveDepartmentStorePalette(
  palette?: string | DepartmentStorePalette
): DepartmentStorePalette {
  if (!palette) return DEPARTMENT_STORE_PALETTES.takashimaya;
  if (typeof palette === 'string') {
    return DEPARTMENT_STORE_PALETTES[palette] ?? DEPARTMENT_STORE_PALETTES.takashimaya;
  }
  return palette;
}

export interface DepartmentStoreOptions {
  includeRoad?: boolean;
  scale?: number;
  palette?: string | DepartmentStorePalette;
  interiorDiorama?: boolean;
}

const cachedDepatoBillboardTexMap = new Map<string, THREE.CanvasTexture>();
const cachedDepatoMarqueeTexMap = new Map<string, THREE.CanvasTexture>();

/**
 * Procedural texture for Department Store Rooftop Billboard: "DEPARTMENT STORE / デパート"
 */
function createBillboardTexture(pal: DepartmentStorePalette): THREE.CanvasTexture {
  const existing = cachedDepatoBillboardTexMap.get(pal.id);
  if (existing) return existing;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = pal.primaryCss;
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 240);

  ctx.fillStyle = pal.accentCss;
  ctx.beginPath();
  ctx.moveTo(256, 32);
  ctx.lineTo(290, 75);
  ctx.lineTo(256, 118);
  ctx.lineTo(222, 75);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DEPARTMENT STORE', 256, 155);

  ctx.font = 'bold 36px "UD Digi Kyokasho NP-R", "BIZ UDPGothic", sans-serif';
  ctx.fillStyle = pal.accentCss;
  ctx.fillText('デパート (百貨店)', 256, 208);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.isSharedResource = true;
  cachedDepatoBillboardTexMap.set(pal.id, texture);
  return texture;
}

/**
 * Procedural texture for the Grand Entrance Canopy Marquee
 */
function createCanopyMarqueeTexture(pal: DepartmentStorePalette): THREE.CanvasTexture {
  const existing = cachedDepatoMarqueeTexMap.get(pal.id);
  if (existing) return existing;
  const texture = createStandardSignTexture({
    meshW: 3.8,
    meshH: 0.42,
    bg: pal.marqueeBgCss,
    border: pal.accentCss,
    title: '✦ DEPARTMENT STORE • 百貨店 ✦',
    titleColor: pal.accentCss,
    align: 'center',
    heightPx: 96,
  });
  cachedDepatoMarqueeTexMap.set(pal.id, texture);
  return texture;
}

/**
 * Builds an authentic 12.0m × 12.0m (2U × 2U) Japanese Department Store (デパート - Depāto).
 * Matching MEXT Here We Go 6 Unit 11 p.9 card hwg6_u09_21.
 */
export function buildDepartmentStoreMesh(options: DepartmentStoreOptions = {}): THREE.Group {
  const { scale = 1.0, palette, interiorDiorama = true } = options;
  const pal = resolveDepartmentStorePalette(palette);
  const group = new THREE.Group();
  group.name = 'DepartmentStore_hwg6_u09_21';

  // Materials
  const wallMat = new THREE.MeshStandardMaterial({
    color: pal.wallHex,
    map: getBrickTileTexture(),
    roughness: 0.58,
  });

  const accentGoldMat = new THREE.MeshStandardMaterial({
    color: pal.trimMetalHex,
    metalness: 0.72,
    roughness: 0.25,
  });

  const foundationMat = new THREE.MeshStandardMaterial({
    color: 0xd8dde6,
    roughness: 0.85,
  });

  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.4,
  });

  const redMat = new THREE.MeshStandardMaterial({
    color: pal.primaryHex,
    roughness: 0.4,
  });

  const warmDisplayMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde047,
    emissiveIntensity: 0.55,
    roughness: 0.4,
  });

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    roughness: 0.1,
    metalness: 0.1,
    transparent: true,
    opacity: 0.7,
  });
  const clearGlassMat = getClearShowcaseGlassMaterial();

  const balloonMat = new THREE.MeshStandardMaterial({
    color: pal.primaryHex,
    roughness: 0.3,
  });

  const balloonWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.3,
  });

  const lotSize = 12.0;

  // 1. PROPERTY BASE (12m × 12m)
  const plazaGeo = new THREE.BoxGeometry(lotSize, 0.15, 10.5);
  const plaza = new THREE.Mesh(plazaGeo, foundationMat);
  plaza.position.set(0, 0.075, -0.75);
  plaza.receiveShadow = true;
  group.add(plaza);

  // Sidewalk slab in front: 12.0m wide, 1.5m deep (Z in [+4.5, +6.0])
  const sidewalkGeo = new THREE.BoxGeometry(lotSize, 0.15, 1.5);
  const sidewalk = new THREE.Mesh(sidewalkGeo, foundationMat);
  sidewalk.position.set(0, 0.075, 5.25);
  sidewalk.receiveShadow = true;
  group.add(sidewalk);

  const curbGeo = new THREE.BoxGeometry(lotSize, 0.18, 0.12);
  const curb = new THREE.Mesh(curbGeo, darkMetalMat);
  curb.position.set(0, 0.09, 6.0);
  curb.receiveShadow = true;
  group.add(curb);

  // 2. MAIN 4-STORY DEPARTMENT STORE TOWER
  const bW = 11.0;
  const bD = 8.2;
  const bH = 10.4;
  const buildingZ = -1.6;

  const storeTower = new THREE.Group();
  storeTower.position.set(0, 0.15, buildingZ);

  if (interiorDiorama) {
    const wingW = (bW + 0.14) / 2 - 1.8;
    const leftBase = new THREE.Mesh(new THREE.BoxGeometry(wingW, 0.32, bD + 0.14), darkMetalMat);
    leftBase.position.set(-1.8 - wingW / 2, 0.16, 0);
    leftBase.receiveShadow = true;
    const rightBase = new THREE.Mesh(new THREE.BoxGeometry(wingW, 0.32, bD + 0.14), darkMetalMat);
    rightBase.position.set(1.8 + wingW / 2, 0.16, 0);
    rightBase.receiveShadow = true;
    const rearDepth = bD + 0.07 - 2.10;
    const rearCenterBase = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.32, rearDepth), darkMetalMat);
    rearCenterBase.position.set(0, 0.16, (-bD / 2 - 0.07) + rearDepth / 2);
    rearCenterBase.receiveShadow = true;
    storeTower.add(leftBase, rightBase, rearCenterBase);
  } else {
    const baseBand = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.14, 0.32, bD + 0.14), darkMetalMat);
    baseBand.position.set(0, 0.16, 0);
    baseBand.receiveShadow = true;
    storeTower.add(baseBand);
  }

  if (interiorDiorama) {
    const carvedShell = buildCarvedBuildingShell({
      width: bW,
      height: bH - 0.30,
      depth: bD,
      baseY: 0.30,
      recessDepth: 2.10,
      cavities: [
        { centerX: -3.9, width: 2.4, bottomY: 0.30, topY: 2.38 },
        { centerX: 0, width: 3.6, bottomY: 0.30, topY: 2.65 },
        { centerX: 3.9, width: 2.4, bottomY: 0.30, topY: 2.38 },
      ],
      wallMat,
    });
    storeTower.add(carvedShell);
  } else {
    const bodyGeo = new THREE.BoxGeometry(bW, bH - 0.3, bD);
    const body = new THREE.Mesh(bodyGeo, wallMat);
    body.position.set(0, (bH + 0.3) / 2, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    storeTower.add(body);
  }

  // Horizontal Floor Spandrel Moldings
  [2.85, 5.35, 7.85].forEach((my) => {
    const molding = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.14, 0.12, bD + 0.14), accentGoldMat);
    molding.position.set(0, my, 0);
    storeTower.add(molding);
  });

  // Golden Cornices / Parapet Capping Band & Open Rooftop Balustrade
  const corniceGeo = new THREE.BoxGeometry(bW + 0.28, 0.42, bD + 0.28);
  const cornice = new THREE.Mesh(corniceGeo, accentGoldMat);
  cornice.position.set(0, bH + 0.21, 0);
  cornice.castShadow = true;
  storeTower.add(cornice);

  const roofRail = buildPerimeterRailing(bW - 0.2, bD - 0.2, 0.65, accentGoldMat, 1.8);
  roofRail.position.set(0, bH + 0.42, 0);
  storeTower.add(roofRail);

  // Rooftop Elevator Penthouse
  const pent = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.4, 2.0), wallMat);
  pent.position.set(-3.2, bH + 0.7, -1.6);
  const pentCap = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.15, 2.15), accentGoldMat);
  pentCap.position.set(-3.2, bH + 1.45, -1.6);
  storeTower.add(pent, pentCap);

  // Vertical Stone Pilasters along Front Facade
  [-5.2, -2.85, 2.85, 5.2].forEach((px) => {
    const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.26, bH, 0.14), accentGoldMat);
    pilaster.position.set(px, bH / 2, bD / 2 + 0.04);
    storeTower.add(pilaster);
  });

  // Vertical Fabric Taremaku Sale Banners flanking main upper facade
  [-4.95, 4.95].forEach((bx) => {
    const banner = new THREE.Mesh(new THREE.BoxGeometry(0.44, 4.6, 0.04), redMat);
    banner.position.set(bx, 6.2, bD / 2 + 0.10);
    const bTrim = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.12, 0.06), accentGoldMat);
    bTrim.position.set(bx, 8.5, bD / 2 + 0.10);
    storeTower.add(banner, bTrim);
  });

  // 360° Side & Rear Gold-Trimmed Windows
  addWrapAroundWindows({
    targetGroup: storeTower,
    bW,
    bD,
    floorHeights: [4.05, 6.65, 9.05],
    winW: 1.3,
    winH: 1.5,
    sideCols: 3,
    backCols: 5,
    glassMat,
    frameMat: accentGoldMat,
  });

  // Upper Floor Architectural Ribbon Windows (Floors 2, 3, 4; depth 0.05 for 3D framing)
  [4.05, 6.65, 9.05].forEach((yWin) => {
    [-3.8, -1.9, 0, 1.9, 3.8].forEach((wx) => {
      const winGeo = new THREE.BoxGeometry(1.4, 1.6, 0.05);
      const win = new THREE.Mesh(winGeo, glassMat);
      win.position.set(wx, yWin, bD / 2 + 0.03);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.7, 0.04), accentGoldMat);
      frame.position.set(wx, yWin, bD / 2 + 0.01);
      storeTower.add(frame, win);
    });
  });

  // 3. GROUND FLOOR ILLUMINATED SHOW WINDOWS & MANNEQUIN DISPLAYS (Clear glass!)
  const mannequinMats = [
    new THREE.MeshStandardMaterial({ color: 0xec4899, roughness: 0.45 }),
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.45 }),
  ];
  [-3.9, 3.9].forEach((wx) => {
    if (interiorDiorama) {
      const vitrineDiorama = buildInteriorDioramaBox({
        width: 2.34,
        height: 2.04,
        depth: 2.04,
        theme: 'LUXURY_BOUTIQUE',
        accentColor: pal.primaryHex,
      });
      vitrineDiorama.position.set(wx, 0.31, bD / 2 - 0.03);
      storeTower.add(vitrineDiorama);

      const swHollow = buildHollowWindowFrame({
        width: 2.48,
        height: 2.10,
        frameColor: pal.trimMetalHex,
        sillColor: 0x334155,
        transomY: 0.56,
        includeGlass: true,
      });
      swHollow.position.set(wx, 1.34, bD / 2);
      storeTower.add(swHollow);
    } else {
      const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.0), warmDisplayMat);
      backdrop.position.set(wx, 1.34, bD / 2 + 0.015);
      storeTower.add(backdrop);

      const swHollow = buildHollowWindowFrame({
        width: 2.48,
        height: 2.10,
        frameColor: pal.trimMetalHex,
        sillColor: 0x334155,
        transomY: 0.56,
        includeGlass: true,
      });
      swHollow.position.set(wx, 1.34, bD / 2 + 0.01);
      storeTower.add(swHollow);
    }

    const awning = buildSculptedAwning({
      width: 2.6,
      depth: 0.85,
      height: 0.36,
      color: 0xb91c1c,
      stripeColor: 0xfef3c7,
      bracketColor: 0x78350f,
      scalloped: true,
    });
    awning.position.set(wx, 2.38, bD / 2 + 0.02);
    storeTower.add(awning);
  });

  storeTower.add(buildAshlarQuoinStack({
    width: bW,
    depth: bD,
    height: bH,
    quoinColor: pal.trimMetalHex,
    plinthColor: 0x334155,
    frontOpenWidth: bW - 0.6,
  }));
  storeTower.add(buildDentilCornice({ width: bW + 0.16, depth: bD + 0.16, y: 2.85, color: pal.trimMetalHex }));
  storeTower.add(buildDentilCornice({ width: bW + 0.28, depth: bD + 0.28, y: bH, color: pal.trimMetalHex }));

  const deptSideBracket = buildProjectingBladeBracket({
    armLength: 0.62,
    signWidth: 0.46,
    signHeight: 0.82,
    bracketColor: 0x1e293b,
    signColor: 0xfef3c7,
    accentColor: 0xb91c1c,
    side: 'RIGHT',
  });
  deptSideBracket.rotation.y = -Math.PI / 2;
  deptSideBracket.position.set(bW / 2, 3.25, bD * 0.28);
  storeTower.add(deptSideBracket);

  // 4. GRAND CENTRAL ENTRANCE CANOPY, MARQUEE & REVOLVING DOORS (detail1)
  const entranceW = 4.2;
  const canopyD = 1.85;

  const canopyGeo = new THREE.BoxGeometry(entranceW, 0.24, canopyD);
  const canopy = new THREE.Mesh(canopyGeo, accentGoldMat);
  canopy.position.set(0, 3.25, bD / 2 + canopyD / 2);
  canopy.castShadow = true;
  storeTower.add(canopy);

  // Illuminated Marquee Sign on Front Lip of Canopy
  const marqueeTex = createCanopyMarqueeTexture(pal);
  const marqueeMat = new THREE.MeshStandardMaterial({
    map: marqueeTex,
    emissive: 0xffffff,
    emissiveMap: marqueeTex,
    emissiveIntensity: 0.45,
    roughness: 0.3,
  });
  const marqueeBoard = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.42, 0.08), [
    accentGoldMat, accentGoldMat, accentGoldMat, accentGoldMat, marqueeMat, accentGoldMat,
  ]);
  marqueeBoard.position.set(0, 3.45, bD / 2 + canopyD - 0.04);
  storeTower.add(marqueeBoard);

  [-entranceW / 2 + 0.2, entranceW / 2 - 0.2].forEach((px) => {
    const post = buildFlutedColumn({
      radius: 0.095,
      height: 3.1,
      color: pal.trimMetalHex,
      baseColor: 0x334155,
    });
    post.position.set(px, 0, bD / 2 + canopyD - 0.2);
    storeTower.add(post);
  });

  // Grand Clear Glass Entrance + Central Revolving Door Drum with Interior Cross-Vanes
  if (interiorDiorama) {
    const lobbyDiorama = buildInteriorDioramaBox({
      width: 3.52,
      height: 2.60,
      depth: 2.04,
      theme: 'LUXURY_LOBBY',
      accentColor: pal.primaryHex,
    });
    lobbyDiorama.position.set(0, 0.01, bD / 2 - 0.03);
    storeTower.add(lobbyDiorama);

    const centerFrame = buildHollowWindowFrame({
      width: 3.64,
      height: 2.66,
      frameColor: pal.trimMetalHex,
      mullionsX: 1,
      transomY: 0.50,
      includeGlass: false,
    });
    centerFrame.position.set(0, 1.33, bD / 2);
    storeTower.add(centerFrame);
  }

  const doorGeo = new THREE.BoxGeometry(entranceW - 0.6, 2.6, 0.05);
  const doors = new THREE.Mesh(doorGeo, clearGlassMat);
  doors.userData.skipWindowEnhance = true;
  doors.userData.keepTransparentGlass = true;
  doors.position.set(0, 1.3, bD / 2 + 0.04);
  const revolvingDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 2.35, 16), clearGlassMat);
  revolvingDrum.userData.skipWindowEnhance = true;
  revolvingDrum.userData.keepTransparentGlass = true;
  revolvingDrum.position.set(0, 1.2, bD / 2 + 0.35);
  const vane1 = new THREE.Mesh(new THREE.BoxGeometry(1.42, 2.25, 0.04), accentGoldMat);
  vane1.position.set(0, 1.2, bD / 2 + 0.35);
  const vane2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.25, 1.42), accentGoldMat);
  vane2.position.set(0, 1.2, bD / 2 + 0.35);
  const drumCap = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.12, 16), accentGoldMat);
  drumCap.position.set(0, 2.42, bD / 2 + 0.35);
  storeTower.add(doors, revolvingDrum, vane1, vane2, drumCap);

  // Welcome Carpet Runner & Brass Velvet-Rope Stanchions
  const carpetGeo = new THREE.BoxGeometry(2.4, 0.02, 2.1);
  const carpetMat = new THREE.MeshStandardMaterial({ color: pal.carpetHex, roughness: 0.8 });
  const carpet = new THREE.Mesh(carpetGeo, carpetMat);
  carpet.position.set(0, 0.01, bD / 2 + 1.15);
  carpet.receiveShadow = true;
  storeTower.add(carpet);

  [-1.25, 1.25].forEach((sx) => {
    [bD / 2 + 0.85, bD / 2 + 1.95].forEach((sz) => {
      const stanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.82, 8), accentGoldMat);
      stanchion.position.set(sx, 0.41, sz);
      storeTower.add(stanchion);
    });
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.1, 6), redMat);
    rope.rotation.x = Math.PI / 2;
    rope.position.set(sx, 0.72, bD / 2 + 1.4);
    storeTower.add(rope);
  });

  [-1.35, 1.35].forEach((sx) => {
    const topiaryPot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.42, 12), accentGoldMat);
    topiaryPot.position.set(sx, 0.21, bD / 2 + 1.85);
    const topiaryBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8 })
    );
    topiaryBall.position.set(sx, 0.62, bD / 2 + 1.85);
    storeTower.add(topiaryPot, topiaryBall);
  });

  // 5. ROOFTOP BILLBOARD STRUCTURE & REAR STEEL TRUSS (detail2)
  const billW = 5.2;
  const billH = 2.4;
  const billZ = bD / 2 - 1.2;

  [-billW / 2 + 0.4, billW / 2 - 0.4].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.4, 8), darkMetalMat);
    leg.position.set(lx, bH + 0.7, billZ);
    const rearStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 6), darkMetalMat);
    rearStrut.position.set(lx, bH + 1.1, billZ - 0.7);
    rearStrut.rotation.x = 0.55;
    storeTower.add(leg, rearStrut);
  });

  const boardGeo = new THREE.BoxGeometry(billW, billH, 0.18);
  const billboardTex = createBillboardTexture(pal);
  const boardMat = new THREE.MeshStandardMaterial({
    map: billboardTex,
    emissive: 0xffffff,
    emissiveMap: billboardTex,
    emissiveIntensity: 0.4,
    roughness: 0.35,
  });
  const board = new THREE.Mesh(boardGeo, [
    redMat, redMat, redMat, redMat, boardMat, boardMat,
  ]);
  board.position.set(0, bH + 1.4 + billH / 2, billZ);
  board.castShadow = true;
  storeTower.add(board);

  group.add(storeTower);

  // 6. FESTIVE FLOATING ADVERTISING BALLOON (detail2: アドバルーン)
  const balloonGroup = new THREE.Group();
  balloonGroup.position.set(2.2, bH + 0.15 + 5.2, buildingZ);

  const sphereGeo = new THREE.SphereGeometry(1.1, 16, 16);
  const balloonSphere = new THREE.Mesh(sphereGeo, balloonMat);
  balloonSphere.castShadow = true;
  balloonGroup.add(balloonSphere);

  const whiteStripeGeo = new THREE.CylinderGeometry(1.12, 1.12, 0.45, 16);
  const whiteStripe = new THREE.Mesh(whiteStripeGeo, balloonWhiteMat);
  balloonGroup.add(whiteStripe);

  // Vertical Hanging "大創業祭 / SALE" Pennant Banner with Gold Trim Bars
  const hangingBanner = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.9, 0.03), redMat);
  hangingBanner.position.set(0, -1.95, 0);
  const bannerStripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.5, 0.04), balloonWhiteMat);
  bannerStripe.position.set(0, -1.95, 0);
  const bannerTrim = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.04), accentGoldMat);
  bannerTrim.position.set(0, -1.0, 0);
  balloonGroup.add(hangingBanner, bannerStripe, bannerTrim);

  const tetherGeo = new THREE.CylinderGeometry(0.008, 0.008, 4.5, 6);
  const tether = new THREE.Mesh(tetherGeo, darkMetalMat);
  tether.position.set(0, -2.5, 0);
  balloonGroup.add(tether);

  group.add(balloonGroup);

  if (scale !== 1.0) {
    group.scale.setScalar(scale);
  }

  return group;
}
