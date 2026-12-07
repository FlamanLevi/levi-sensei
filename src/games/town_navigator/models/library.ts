import * as THREE from 'three';
import { createStandardSignTexture } from './signCanvasHelper';
import {
  getConcretePanelTexture,
  buildPerimeterRailing,
  addWrapAroundWindows,
  getClearShowcaseGlassMaterial,
} from './wallTextures';
import {
  buildRecessedEntrance,
  buildCornerPilastersAndWainscot,
  buildProjectingBladeBracket,
} from './heroFacadeKit';
import {
  buildAshlarQuoinStack,
  buildDentilCornice,
  buildHollowWindowFrame,
  buildMoldedWindowRow,
} from './heroDetailKit';

let cachedLibrarySignTex: THREE.CanvasTexture | null = null;
let cachedBookReturnTex: THREE.CanvasTexture | null = null;

/**
 * Procedural texture for Library Header Sign
 */
function createLibrarySignTexture(): THREE.CanvasTexture {
  if (cachedLibrarySignTex) return cachedLibrarySignTex;
  cachedLibrarySignTex = createStandardSignTexture({
    meshW: 4.8,
    meshH: 0.85,
    bg: '#065f46',
    border: '#facc15',
    title: 'LIBRARY',
    titleColor: '#ffffff',
    subtitle: '市立図書館 (PUBLIC LIBRARY)',
    subtitleColor: '#a7f3d0',
    drawEmblem: (ctx, cx, cy, r) => {
      const h = Math.round(r * 0.42);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(cx - r * 0.88, cy + r * 0.25, r * 1.76, h);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(cx - r * 0.8, cy - r * 0.22, r * 1.6, h);
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(cx - r * 0.72, cy - r * 0.7, r * 1.44, h);
    },
  });
  return cachedLibrarySignTex;
}

/**
 * Procedural texture for 24h Book Return Box (Henkyaku-Posuto)
 */
function createBookReturnTexture(): THREE.CanvasTexture {
  if (cachedBookReturnTex) return cachedBookReturnTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#065f46';
  ctx.fillRect(0, 0, 256, 128);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 244, 116);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('BOOK RETURN', 128, 42);

  ctx.font = 'bold 15px "UD Digi Kyokasho NP-R", "BIZ UDPGothic", sans-serif';
  ctx.fillStyle = '#fef08a';
  ctx.fillText('返却ポスト (24時間)', 128, 82);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.isSharedResource = true;
  cachedBookReturnTex = texture;
  return texture;
}

export interface LibraryOptions {
  includeRoad?: boolean;
  includeLandscaping?: boolean;
  scale?: number;
  interiorDiorama?: boolean;
}

/**
 * Builds an authentic 3D Japanese Public Library (hwg5_u19_04)
 * Standard 12.0m × 12.0m Lot (2U × 2U) within strict 12.0m height envelope
 */
export function buildLibraryMesh(options: LibraryOptions = {}): THREE.Group {
  const { includeRoad = true, scale = 1.0, interiorDiorama = true } = options;

  const group = new THREE.Group();
  group.name = 'Library_hwg5_u19_04';

  // Materials
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    map: getConcretePanelTexture(),
    roughness: 0.68,
  });
  const woodLouverMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.58 });
  const emeraldTrimMat = new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.45 });
  const warmAtriumMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfde047,
    emissiveIntensity: 0.45,
    roughness: 0.6,
  });
  const foundationMat = new THREE.MeshStandardMaterial({ color: 0xd8dde6, roughness: 0.85 });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9 });
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 });
  const whiteLineMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.95 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.75, roughness: 0.3 });
  const exteriorGlassMat = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    roughness: 0.1,
    metalness: 0.15,
    transparent: true,
    opacity: 0.70,
  });
  const atriumGlassMat = getClearShowcaseGlassMaterial();

  const lotSize = 12.0;

  // 1. PROPERTY BASE
  const lawnGeo = new THREE.BoxGeometry(lotSize, 0.15, 9.0);
  const lawn = new THREE.Mesh(lawnGeo, grassMat);
  lawn.position.set(0, 0.075, -1.5);
  lawn.receiveShadow = true;
  group.add(lawn);

  const plazaGeo = new THREE.BoxGeometry(lotSize, 0.152, 2.2);
  const plaza = new THREE.Mesh(plazaGeo, foundationMat);
  plaza.position.set(0, 0.076, 3.4);
  plaza.receiveShadow = true;
  group.add(plaza);

  // Sidewalk slab: COMPLETELY UNOBSTRUCTED (Z in [+4.5, +6.0])
  const sidewalkGeo = new THREE.BoxGeometry(lotSize, 0.15, 1.5);
  const sidewalk = new THREE.Mesh(sidewalkGeo, foundationMat);
  sidewalk.position.set(0, 0.075, 5.25);
  sidewalk.receiveShadow = true;
  group.add(sidewalk);

  const curbGeo = new THREE.BoxGeometry(lotSize, 0.18, 0.12);
  const curb = new THREE.Mesh(curbGeo, curbMat);
  curb.position.set(0, 0.09, 6.0);
  curb.receiveShadow = true;
  group.add(curb);

  if (includeRoad) {
    const roadGeo = new THREE.BoxGeometry(lotSize, 0.02, 1.8);
    const road = new THREE.Mesh(roadGeo, asphaltMat);
    road.position.set(0, 0.01, 6.9);
    road.receiveShadow = true;
    group.add(road);

    const roadLineGeo = new THREE.BoxGeometry(lotSize, 0.022, 0.12);
    const roadLine = new THREE.Mesh(roadLineGeo, whiteLineMat);
    roadLine.position.set(0, 0.012, 6.4);
    group.add(roadLine);
  }

  // 2. MAIN 2-STORY LIBRARY BUILDING WITH SEE-THROUGH GLASS READING ATRIUM (detail1)
  const libGroup = new THREE.Group();
  libGroup.position.set(0, 0.15, -0.6);

  const bW = 9.8;
  const bD = 6.6;
  const bH = 7.6;

  if (interiorDiorama) {
    // Rear & Right Wing Solid Structure (Leaving Left/Center 5.8m × 2.2m Reading Atrium deeply recessed!)
    const rearCore = new THREE.Mesh(new THREE.BoxGeometry(bW, bH, bD - 2.2), stoneMat);
    rearCore.position.set(0, bH / 2, -1.1);
    rearCore.castShadow = true;
    rearCore.receiveShadow = true;

    const rightFrontWing = new THREE.Mesh(new THREE.BoxGeometry(3.6, bH, 2.2), stoneMat);
    rightFrontWing.position.set(bW / 2 - 1.8, bH / 2, bD / 2 - 1.1);
    rightFrontWing.castShadow = true;

    const leftFrontPier = new THREE.Mesh(new THREE.BoxGeometry(0.45, bH, 2.2), stoneMat);
    leftFrontPier.position.set(-bW / 2 + 0.225, bH / 2, bD / 2 - 1.1);

    const upperHeaderWall = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.8, 2.2), stoneMat);
    upperHeaderWall.position.set(-1.55, bH - 0.9, bD / 2 - 1.1);
    libGroup.add(rearCore, rightFrontWing, leftFrontPier, upperHeaderWall);

    // Warm Illuminated Reading Room Lining & Hardwood Floor (protected from auto-paver!)
    const atriumBackWall = new THREE.Mesh(new THREE.PlaneGeometry(5.65, 5.8), warmAtriumMat);
    atriumBackWall.position.set(-1.55, 2.9, bD / 2 - 2.18);
    const atriumSideL = new THREE.Mesh(new THREE.PlaneGeometry(2.16, 5.8), warmAtriumMat);
    atriumSideL.rotation.y = Math.PI / 2;
    atriumSideL.position.set(-4.42, 2.9, bD / 2 - 1.10);
    const atriumSideR = new THREE.Mesh(new THREE.PlaneGeometry(2.16, 5.8), warmAtriumMat);
    atriumSideR.rotation.y = -Math.PI / 2;
    atriumSideR.position.set(1.28, 2.9, bD / 2 - 1.10);
    const atriumFloor = new THREE.Mesh(new THREE.BoxGeometry(5.72, 0.12, 2.18), woodLouverMat);
    atriumFloor.userData.noAutoPaver = true;
    atriumFloor.position.set(-1.55, 0.06, bD / 2 - 1.10);
    libGroup.add(atriumBackWall, atriumSideL, atriumSideR, atriumFloor);

    // Double-Height Oak Bookshelves & Colorful Books along Deep Rear Wall
    const bookColors = [0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0x8b5cf6, 0xec4899];
    const bookMats = bookColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }));
    const shelfUnitFrameL = new THREE.Mesh(new THREE.BoxGeometry(0.10, 5.2, 0.44), woodLouverMat);
    shelfUnitFrameL.position.set(-4.12, 2.7, bD / 2 - 1.94);
    const shelfUnitFrameM = new THREE.Mesh(new THREE.BoxGeometry(0.10, 5.2, 0.44), woodLouverMat);
    shelfUnitFrameM.position.set(-1.55, 2.7, bD / 2 - 1.94);
    const shelfUnitFrameR = new THREE.Mesh(new THREE.BoxGeometry(0.10, 5.2, 0.44), woodLouverMat);
    shelfUnitFrameR.position.set(1.02, 2.7, bD / 2 - 1.94);
    libGroup.add(shelfUnitFrameL, shelfUnitFrameM, shelfUnitFrameR);

    [0.85, 1.55, 2.25, 3.65, 4.35, 5.05].forEach((sy, shelfIdx) => {
      const sMesh = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.07, 0.42), woodLouverMat);
      sMesh.position.set(-1.55, sy, bD / 2 - 1.94);
      libGroup.add(sMesh);

      for (let b = 0; b < 13; b++) {
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.40, 0.30),
          bookMats[(shelfIdx * 5 + b) % bookMats.length]
        );
        book.position.set(-3.85 + b * 0.38, sy + 0.24, bD / 2 - 1.94);
        libGroup.add(book);
      }
    });

    // 2F Mezzanine Balcony Slab (y=2.95, depth=1.25) & Front Balustrade
    const mezzDeck = new THREE.Mesh(new THREE.BoxGeometry(5.68, 0.14, 1.25), woodLouverMat);
    mezzDeck.userData.noAutoPaver = true;
    mezzDeck.position.set(-1.55, 2.95, bD / 2 - 1.55);
    const mezzRail = new THREE.Mesh(new THREE.BoxGeometry(5.64, 0.06, 0.06), woodLouverMat);
    mezzRail.position.set(-1.55, 3.66, bD / 2 - 0.94);
    libGroup.add(mezzDeck, mezzRail);
    for (let p = 0; p < 8; p++) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.68, 0.04), darkMetalMat);
      post.position.set(-4.15 + p * 0.74, 3.34, bD / 2 - 0.94);
      libGroup.add(post);
    }

    // Lighting Materials for Banker's Lamps & Warm Ring Chandeliers
    const lampShadeMat = new THREE.MeshStandardMaterial({
      color: 0x059669,
      emissive: 0x10b981,
      emissiveIntensity: 0.75,
      roughness: 0.3,
    });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.7, roughness: 0.25 });
    const ringGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfef08a,
      emissiveIntensity: 1.25,
      roughness: 0.2,
    });

    // Two 1F Study Tables + Chairs + Green Banker's Lamps + Two 2F Study Tables + Warm Ring Chandeliers
    [-2.85, -0.35].forEach((tx) => {
      // 1F Table & Chairs
      const table1F = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.07, 0.78), woodLouverMat);
      table1F.position.set(tx, 0.74, bD / 2 - 0.92);
      libGroup.add(table1F);
      [[-0.62, -0.30], [0.62, -0.30], [-0.62, 0.30], [0.62, 0.30]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.68, 0.06), darkMetalMat);
        leg.position.set(tx + lx, 0.36, bD / 2 - 0.92 + lz);
        libGroup.add(leg);
      });
      [-0.45, 0.45].forEach((cx) => {
        const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, 0.36), woodLouverMat);
        chairSeat.position.set(tx + cx, 0.44, bD / 2 - 0.48);
        const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.05), woodLouverMat);
        chairBack.position.set(tx + cx, 0.65, bD / 2 - 0.32);
        libGroup.add(chairSeat, chairBack);
      });
      const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.22, 8), brassMat);
      lampStem.position.set(tx, 0.88, bD / 2 - 0.92);
      const lampShade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.10, 0.14), lampShadeMat);
      lampShade.position.set(tx, 1.00, bD / 2 - 0.92);
      libGroup.add(lampStem, lampShade);

      // 2F Mezzanine Study Table & Banker's Lamp
      const table2F = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.06, 0.62), woodLouverMat);
      table2F.position.set(tx, 3.68, bD / 2 - 1.44);
      [[-0.54, -0.22], [0.54, -0.22], [-0.54, 0.22], [0.54, 0.22]].forEach(([lx, lz]) => {
        const leg2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.64, 0.05), darkMetalMat);
        leg2.position.set(tx + lx, 3.34, bD / 2 - 1.44 + lz);
        libGroup.add(leg2);
      });
      const lamp2F = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.09, 0.12), lampShadeMat);
      lamp2F.position.set(tx, 3.82, bD / 2 - 1.44);
      libGroup.add(table2F, lamp2F);

      // Hanging Warm Ring Chandelier
      const chanRod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.56, 6), brassMat);
      chanRod.position.set(tx, 5.52, bD / 2 - 0.68);
      const chanRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 6, 16), ringGlowMat);
      chanRing.rotation.x = Math.PI / 2;
      chanRing.position.set(tx, 5.24, bD / 2 - 0.68);
      libGroup.add(chanRod, chanRing);
    });
  } else {
    const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(bW, bH, bD), stoneMat);
    bodyMesh.position.set(0, bH / 2, 0);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    libGroup.add(bodyMesh);
  }

  // Open Rooftop Safety Railing (solar panels provided by buildPerimeterRailing)
  const roofRail = buildPerimeterRailing(bW - 0.2, bD - 0.2, 0.65, steelMat, 1.6);
  roofRail.position.set(0, bH, 0);
  libGroup.add(roofRail);

  // 360° Side & Rear Reading Room Windows
  addWrapAroundWindows({
    targetGroup: libGroup,
    bW,
    bD,
    floorHeights: [1.8, 4.8],
    winW: 1.15,
    winH: 1.4,
    sideCols: 3,
    backCols: 5,
    glassMat: exteriorGlassMat,
    frameMat: emeraldTrimMat,
  });

  // Framed 2F Windows on Right Front Wing
  [2.2, 3.8].forEach((wx) => {
    const rWin = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.25, 0.05), exteriorGlassMat);
    rWin.position.set(wx, 4.35, bD / 2 + 0.02);
    const rFrame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.33, 0.04), emeraldTrimMat);
    rFrame.position.set(wx, 4.35, bD / 2 + 0.01);
    libGroup.add(rFrame, rWin);
  });

  // Natural Cedar Architectural Louver Fins on Upper Facade
  for (let l = 0; l < 18; l++) {
    const lx = -bW / 2 + 0.4 + l * 0.52;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.2, 0.24), woodLouverMat);
    fin.position.set(lx, 6.2, bD / 2 + 0.12);
    libGroup.add(fin);
  }

  // Soaring 2-Story Clear Glass Reading Atrium Curtain Wall + Mullions & Transoms
  const glassAtriumW = 5.6;
  const glassAtriumH = 5.6;
  const curtainZ = interiorDiorama ? bD / 2 - 0.02 : bD / 2 + 0.02;
  const atriumGlass = new THREE.Mesh(
    new THREE.BoxGeometry(glassAtriumW, glassAtriumH, 0.04),
    interiorDiorama ? atriumGlassMat : exteriorGlassMat
  );
  if (interiorDiorama) {
    atriumGlass.userData.skipWindowEnhance = true;
    atriumGlass.userData.keepTransparentGlass = true;
  }
  atriumGlass.position.set(-1.55, glassAtriumH / 2 + 0.1, curtainZ);
  libGroup.add(atriumGlass);

  for (let m = 0; m <= 4; m++) {
    const mx = -1.55 - glassAtriumW / 2 + m * (glassAtriumW / 4);
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.06, glassAtriumH, 0.10), darkMetalMat);
    mullion.position.set(mx, glassAtriumH / 2 + 0.1, curtainZ + 0.02);
    libGroup.add(mullion);
  }
  const transom = new THREE.Mesh(new THREE.BoxGeometry(glassAtriumW, 0.07, 0.10), darkMetalMat);
  transom.position.set(-1.55, 2.95, curtainZ + 0.02);
  libGroup.add(transom);

  // Entrance Lobby & Supported Cedar Canopy (Right Wing: X = +2.9m)
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 1.6), woodLouverMat);
  canopy.position.set(2.9, 3.1, bD / 2 + 0.75);
  canopy.castShadow = true;
  libGroup.add(canopy);

  [1.45, 4.35].forEach((cx) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.05, 8), darkMetalMat);
    col.position.set(cx, 1.525, bD / 2 + 1.35);
    libGroup.add(col);
  });

  const libPilasters = buildCornerPilastersAndWainscot({
    width: bW,
    depth: bD,
    height: bH,
    wainscotHeight: 0.85,
    pilasterColor: 0x334155,
    wainscotColor: 0x475569,
    capColor: 0xd6d3d1,
    frontOpenWidth: bW - 0.3,
  });
  libGroup.add(libPilasters);

  libGroup.add(buildAshlarQuoinStack({
    width: bW,
    depth: bD,
    height: bH,
    quoinColor: 0x334155,
    plinthColor: 0x475569,
    frontOpenWidth: bW - 0.6,
  }));
  libGroup.add(buildDentilCornice({ width: bW + 0.12, depth: bD + 0.12, y: bH, color: 0x065f46 }));
  libGroup.add(buildMoldedWindowRow({
    xs: [2.2, 3.8],
    y: 4.8,
    z: bD / 2,
    winW: 1.15,
    winH: 1.4,
    frameColor: 0x1e293b,
    sillColor: 0xd6d3d1,
  }));

  const libSideBracket = buildProjectingBladeBracket({
    armLength: 0.56,
    signWidth: 0.42,
    signHeight: 0.72,
    bracketColor: 0x1e293b,
    signColor: 0xfef3c7,
    accentColor: 0x059669,
    side: 'RIGHT',
  });
  libSideBracket.rotation.y = -Math.PI / 2;
  libSideBracket.position.set(bW / 2, 2.85, bD * 0.25);
  libGroup.add(libSideBracket);

  const recessedDoors = buildRecessedEntrance({
    width: 2.2,
    height: 2.4,
    depth: 0.42,
    frameColor: 0x334155,
    doorColor: 0x475569,
    thresholdColor: 0x94a3b8,
    glassMat: atriumGlassMat,
    isSliding: true,
  });
  recessedDoors.position.set(2.9, 0, bD / 2);
  libGroup.add(recessedDoors);

  // Prominent Header Signboard: "LIBRARY / 図書館" (mounted cleanly below cedar louver fins)
  const signTexture = createLibrarySignTexture();
  const signMat = new THREE.MeshStandardMaterial({
    map: signTexture,
    emissive: 0xffffff,
    emissiveMap: signTexture,
    emissiveIntensity: 0.35,
    roughness: 0.4,
  });
  const signMesh = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.85, 0.12), [
    emeraldTrimMat, emeraldTrimMat, emeraldTrimMat, emeraldTrimMat, signMat, emeraldTrimMat
  ]);
  signMesh.position.set(-1.4, 4.55, bD / 2 + 0.16);
  libGroup.add(signMesh);

  group.add(libGroup);

  // 3. FORECOURT PROPS (detail2: Book Return Box, Reading Bench & Covered Bicycle Parking Rack)
  // Covered Bicycle Parking Rack (*Chūrinjō* on paved plaza at X = +4.2m, Z = +3.45m)
  const bikeRack = new THREE.Group();
  bikeRack.position.set(4.2, 0.15, 3.45);
  const rackRoof = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.06, 1.25), steelMat);
  rackRoof.position.set(0, 1.65, 0);
  rackRoof.rotation.x = 0.12;
  bikeRack.add(rackRoof);
  [-1.05, 1.05].forEach((rx) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.65, 8), darkMetalMat);
    post.position.set(rx, 0.825, -0.45);
    bikeRack.add(post);
  });
  const bikeColors = [0xef4444, 0x0ea5e9, 0x22c55e, 0xf59e0b];
  const bikeMats = bikeColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.4 }));
  for (let i = 0; i < 4; i++) {
    const bx = -0.78 + i * 0.52;
    const wheelF = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 6, 12), darkMetalMat);
    wheelF.rotation.y = Math.PI / 2;
    wheelF.position.set(bx, 0.24, 0.28);
    const wheelR = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 6, 12), darkMetalMat);
    wheelR.rotation.y = Math.PI / 2;
    wheelR.position.set(bx, 0.24, -0.28);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.56), bikeMats[i]);
    frame.position.set(bx, 0.42, 0);
    bikeRack.add(wheelF, wheelR, frame);
  }
  group.add(bikeRack);

  // 3a. Outdoor 24-Hour Book Return Drop Box (Henkyaku-Posuto at X = -3.85m, Z = 3.2m)
  const returnGroup = new THREE.Group();
  returnGroup.position.set(-3.85, 0.15, 3.2);

  const dropTexture = createBookReturnTexture();
  const dropMat = new THREE.MeshStandardMaterial({ map: dropTexture, roughness: 0.4 });
  const dropBox = new THREE.Mesh(new THREE.BoxGeometry(0.78, 1.15, 0.65), [
    emeraldTrimMat, emeraldTrimMat, emeraldTrimMat, emeraldTrimMat, dropMat, emeraldTrimMat
  ]);
  dropBox.position.y = 0.575;
  dropBox.castShadow = true;
  const slotHood = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.12), steelMat);
  slotHood.position.set(0, 0.98, 0.35);
  returnGroup.add(dropBox, slotHood);
  group.add(returnGroup);

  // 3b. Wooden Reading Bench right beside Book Return Box (X = -2.35m, Z = 3.2m)
  const benchGroup = new THREE.Group();
  benchGroup.position.set(-2.35, 0.15, 3.2);

  const bSeat = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.45), woodLouverMat);
  bSeat.position.y = 0.45;
  const bBack = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.42, 0.06), woodLouverMat);
  bBack.position.set(0, 0.68, -0.2);
  benchGroup.add(bSeat, bBack);

  [-0.65, 0.65].forEach(bx => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.45, 8), darkMetalMat);
    leg.position.set(bx, 0.225, 0);
    benchGroup.add(leg);
  });
  group.add(benchGroup);

  if (scale !== 1.0) {
    group.scale.setScalar(scale);
  }

  return group;
}
