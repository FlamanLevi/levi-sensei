import * as THREE from 'three';
import { createStandardSignTexture } from './signCanvasHelper';
import {
  getHorizontalSidingTexture,
  addWrapAroundWindows,
  getClearShowcaseGlassMaterial,
  buildPerimeterRailing,
} from './wallTextures';
import {
  buildRecessedEntrance,
  buildSculptedAwning,
  buildCornerPilastersAndWainscot,
  buildDisplayWindowBay,
  buildProjectingBladeBracket,
} from './heroFacadeKit';
import {
  buildAshlarQuoinStack,
  buildCarvedBuildingShell,
  buildMoldedWindowRow,
  buildInteriorDioramaBox,
  buildWroughtIronWallLamp,
} from './heroDetailKit';

export interface FlowerShopPalette {
  id: string;
  label: string;
  signBg: string;
  signBorder: string;
  petalCss: string;
  signSub: string;
  wallHex: number;
  woodHex: number;
  awningPrimaryHex: number;
  awningStripeHex: number;
}

export const FLOWER_SHOP_PALETTES: Record<string, FlowerShopPalette> = {
  sakura_pink: {
    id: 'sakura_pink',
    label: 'Sakura Pink Boutique',
    signBg: '#166534',
    signBorder: '#fef08a',
    petalCss: '#f472b6',
    signSub: '#bbf7d0',
    wallHex: 0xfdf4ff,
    woodHex: 0x854d0e,
    awningPrimaryHex: 0xec4899,
    awningStripeHex: 0xffffff,
  },
  parisian_sage: {
    id: 'parisian_sage',
    label: 'Parisian Sage Florist',
    signBg: '#0f766e',
    signBorder: '#fde68a',
    petalCss: '#fb7185',
    signSub: '#ccfbf1',
    wallHex: 0xf0fdfa,
    woodHex: 0x44403c,
    awningPrimaryHex: 0x15803d,
    awningStripeHex: 0xfefce8,
  },
  sunflower_terracotta: {
    id: 'sunflower_terracotta',
    label: 'Sunflower Terracotta',
    signBg: '#9a3412',
    signBorder: '#facc15',
    petalCss: '#facc15',
    signSub: '#fed7aa',
    wallHex: 0xfffbeb,
    woodHex: 0x7c2d12,
    awningPrimaryHex: 0xea580c,
    awningStripeHex: 0xfef08a,
  },
  lavender_ivory: {
    id: 'lavender_ivory',
    label: 'Lavender & Ivory',
    signBg: '#5b21b6',
    signBorder: '#f5d0fe',
    petalCss: '#c084fc',
    signSub: '#ede9fe',
    wallHex: 0xfaf5ff,
    woodHex: 0x4c1d95,
    awningPrimaryHex: 0x7c3aed,
    awningStripeHex: 0xffffff,
  },
  crimson_garden: {
    id: 'crimson_garden',
    label: 'Rose Garden Crimson',
    signBg: '#881337',
    signBorder: '#fde047',
    petalCss: '#f43f5e',
    signSub: '#ffe4e6',
    wallHex: 0xfff1f2,
    woodHex: 0x57534e,
    awningPrimaryHex: 0xbe123c,
    awningStripeHex: 0xfef3c7,
  },
};

export function resolveFlowerShopPalette(
  palette?: string | FlowerShopPalette
): FlowerShopPalette {
  if (!palette) return FLOWER_SHOP_PALETTES.sakura_pink;
  if (typeof palette === 'string') {
    return FLOWER_SHOP_PALETTES[palette] ?? FLOWER_SHOP_PALETTES.sakura_pink;
  }
  return palette;
}

const cachedFlowerShopSignTexMap = new Map<string, THREE.CanvasTexture>();
let cachedFloralInteriorTex: THREE.CanvasTexture | null = null;

/**
 * Procedural texture for Flower Shop storefront sign (花屋 / FLOWER SHOP)
 */
function createFlowerShopSignTexture(pal: FlowerShopPalette): THREE.CanvasTexture {
  const existing = cachedFlowerShopSignTexMap.get(pal.id);
  if (existing) return existing;
  const texture = createStandardSignTexture({
    meshW: 2.1,
    meshH: 0.38,
    bg: pal.signBg,
    border: pal.signBorder,
    title: 'FLOWER SHOP',
    titleColor: '#ffffff',
    subtitle: '花屋・フラワーショップ',
    subtitleColor: pal.signSub,
    drawEmblem: (ctx, cx, cy, r) => {
      const petalR = r * 0.44;
      const orbitR = r * 0.48;
      ctx.fillStyle = pal.petalCss;
      for (let i = 0; i < 6; i++) {
        const angle = (i * Math.PI * 2) / 6;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(angle) * orbitR, cy + Math.sin(angle) * orbitR, petalR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
    },
  });
  cachedFlowerShopSignTexMap.set(pal.id, texture);
  return texture;
}

/**
 * Procedural texture for illuminated interior floral bouquet display behind glass
 */
function createFloralInteriorTexture(): THREE.CanvasTexture {
  if (cachedFloralInteriorTex) return cachedFloralInteriorTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#fdf2f8';
  ctx.fillRect(0, 0, 256, 256);

  // Wooden display tables & pastel floral bouquets inside shop
  const colors = ['#ec4899', '#facc15', '#a855f7', '#ef4444', '#38bdf8'];
  [90, 175, 240].forEach((shelfY, rIdx) => {
    ctx.fillStyle = '#854d0e';
    ctx.fillRect(12, shelfY, 232, 10);

    for (let c = 0; c < 5; c++) {
      const bx = 36 + c * 46;
      // Greenery
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(bx, shelfY - 22, 18, 0, Math.PI * 2);
      ctx.fill();
      // Blossoms
      ctx.fillStyle = colors[(c + rIdx) % colors.length];
      ctx.beginPath();
      ctx.arc(bx - 6, shelfY - 28, 9, 0, Math.PI * 2);
      ctx.arc(bx + 7, shelfY - 25, 9, 0, Math.PI * 2);
      ctx.fill();
      // Terracotta vase
      ctx.fillStyle = '#c2410c';
      ctx.fillRect(bx - 8, shelfY - 12, 16, 12);
    }
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.isSharedResource = true;
  cachedFloralInteriorTex = texture;
  return texture;
}

export interface FlowerShopOptions {
  includeRoad?: boolean;
  includeLandscaping?: boolean;
  scale?: number;
  palette?: string | FlowerShopPalette;
  interiorDiorama?: boolean;
}

/**
 * Builds an authentic, low-poly 3D Flower Shop matching textbook card hwg5_u19_11
 * Standard 6.0m × 6.0m Lot (1U) within strict 6.0m height envelope
 */
export function buildFlowerShopMesh(options: FlowerShopOptions = {}): THREE.Group {
  const { includeRoad = true, includeLandscaping = true, scale = 1.0, palette } = options;
  const pal = resolveFlowerShopPalette(palette);

  const group = new THREE.Group();
  group.name = 'FlowerShop_hwg5_u19_11';

  // Materials
  const wallMat = new THREE.MeshStandardMaterial({
    color: pal.wallHex,
    map: getHorizontalSidingTexture(),
    roughness: 0.75,
  });

  const woodTrimMat = new THREE.MeshStandardMaterial({
    color: pal.woodHex,
    roughness: 0.6,
  });

  const awningPinkMat = new THREE.MeshStandardMaterial({
    color: pal.awningPrimaryHex,
    roughness: 0.65,
  });

  const awningWhiteMat = new THREE.MeshStandardMaterial({
    color: pal.awningStripeHex,
    roughness: 0.65,
  });

  const foundationMat = new THREE.MeshStandardMaterial({
    color: 0xd8dde6,
    roughness: 0.85,
  });

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xa5f3fc,
    roughness: 0.1,
    metalness: 0.1,
    transparent: true,
    opacity: 0.65,
  });

  const grassMat = new THREE.MeshStandardMaterial({
    color: 0x65a30d,
    roughness: 0.95,
  });

  const curbMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.9,
  });

  const asphaltMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.9,
  });

  const whiteLineMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.4,
  });

  const potTerracottaMat = new THREE.MeshStandardMaterial({
    color: 0xc2410c,
    roughness: 0.7,
  });

  const zincBucketMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.35,
    metalness: 0.6,
  });

  // Flower colors
  const petalRedMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 });
  const petalYellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });
  const petalPinkMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.5 });
  const petalPurpleMat = new THREE.MeshStandardMaterial({ color: 0xa855f7, roughness: 0.5 });
  const stemGreenMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.8 });

  // 1. PROPERTY BASE (Standard 6.0m × 6.0m Lot = 1U × 1U)
  const lotWidth = 6.0;

  const lawnGeo = new THREE.BoxGeometry(lotWidth, 0.15, 3.7);
  const lawn = new THREE.Mesh(lawnGeo, grassMat);
  lawn.position.set(0, 0.075, -1.15);
  lawn.receiveShadow = true;
  group.add(lawn);

  const apronGeo = new THREE.BoxGeometry(lotWidth, 0.152, 0.8);
  const apron = new THREE.Mesh(apronGeo, foundationMat);
  apron.position.set(0, 0.076, 1.1);
  apron.receiveShadow = true;
  group.add(apron);

  // Sidewalk slab in front: COMPLETELY CLEAR (Z in [+1.5, +3.0])
  const sidewalkGeo = new THREE.BoxGeometry(lotWidth, 0.15, 1.5);
  const sidewalk = new THREE.Mesh(sidewalkGeo, foundationMat);
  sidewalk.position.set(0, 0.075, 2.25);
  sidewalk.receiveShadow = true;
  group.add(sidewalk);

  const curbGeo = new THREE.BoxGeometry(lotWidth, 0.18, 0.12);
  const curb = new THREE.Mesh(curbGeo, curbMat);
  curb.position.set(0, 0.09, 3.0);
  curb.receiveShadow = true;
  group.add(curb);

  if (includeRoad) {
    const roadGeo = new THREE.BoxGeometry(lotWidth, 0.02, 1.8);
    const road = new THREE.Mesh(roadGeo, asphaltMat);
    road.position.set(0, 0.01, 3.9);
    road.receiveShadow = true;
    group.add(road);

    const roadLineGeo = new THREE.BoxGeometry(lotWidth, 0.022, 0.12);
    const roadLine = new THREE.Mesh(roadLineGeo, whiteLineMat);
    roadLine.position.set(0, 0.012, 3.4);
    group.add(roadLine);
  }

  // 2. MAIN STORE BUILDING
  const bGroup = new THREE.Group();
  bGroup.position.set(0.1, 0.15, -0.6);

  const bW = 4.5;
  const bD = 3.2;
  const bH = 4.2;

  const bBase = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.06, 0.18, bD + 0.06), foundationMat);
  bBase.position.y = 0.09;
  bBase.receiveShadow = true;
  bGroup.add(bBase);

  const interiorEnabled = options.interiorDiorama ?? true;
  if (interiorEnabled) {
    const carvedShell = buildCarvedBuildingShell({
      width: bW,
      height: bH - 0.18,
      depth: bD,
      baseY: 0.18,
      recessDepth: 1.85,
      cavities: [{ centerX: -0.05, width: 3.85, bottomY: 0.18, topY: 2.15 }],
      wallMat,
    });
    bGroup.add(carvedShell);
  } else {
    const bBody = new THREE.Mesh(new THREE.BoxGeometry(bW, bH - 0.18, bD), wallMat);
    bBody.position.y = (bH + 0.18) / 2;
    bBody.castShadow = true;
    bBody.receiveShadow = true;
    bGroup.add(bBody);
  }

  const parapet = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.14, 0.32, bD + 0.14), woodTrimMat);
  parapet.position.y = bH + 0.16;
  parapet.castShadow = true;
  bGroup.add(parapet);

  // Rooftop Glass Greenhouse Conservatory Skylight with Structural Mullions + Perimeter Railing
  const clearGlassMat = getClearShowcaseGlassMaterial();
  const skylightCurb = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 1.6), woodTrimMat);
  skylightCurb.position.set(-0.4, bH + 0.32 + 0.07, 0);
  bGroup.add(skylightCurb);

  const skylightGeo = new THREE.CylinderGeometry(0.18 * Math.SQRT1_2, 1.8 * Math.SQRT1_2, 0.78, 4);
  skylightGeo.rotateY(Math.PI / 4);
  const skylight = new THREE.Mesh(skylightGeo, clearGlassMat);
  skylight.scale.set(1.25, 1.0, 0.82);
  skylight.position.set(-0.4, bH + 0.46 + 0.39, 0);
  bGroup.add(skylight);

  // 4 corner hip mullions & ridge cap on greenhouse pyramid
  const mullionMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ].forEach(([sx, sz]) => {
    const hip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.32, 6), mullionMat);
    hip.position.set(-0.4 + sx * 0.56, bH + 0.46 + 0.38, sz * 0.36);
    hip.rotation.z = sx * 0.72;
    hip.rotation.x = -sz * 0.48;
    bGroup.add(hip);
  });
  const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.24), mullionMat);
  ridgeCap.position.set(-0.4, bH + 0.46 + 0.79, 0);
  bGroup.add(ridgeCap);

  const roofRail = buildPerimeterRailing(bW - 0.16, bD - 0.16, 0.36, woodTrimMat, 1.2);
  roofRail.position.set(0, bH + 0.32, 0);
  bGroup.add(roofRail);

  // 360° Side & Rear Framed Windows
  addWrapAroundWindows({
    targetGroup: bGroup,
    bW,
    bD,
    floorHeights: [1.35, 3.4],
    winW: 0.85,
    winH: 0.85,
    sideCols: 2,
    backCols: 3,
    glassMat,
    frameMat: woodTrimMat,
  });

  // 3. SCALLOPED FLORIST AWNING + CORNER PILASTERS + SIDE BLADE BRACKET
  const facadePilasters = buildCornerPilastersAndWainscot({
    width: bW,
    depth: bD,
    height: bH,
    wainscotHeight: 0.88,
    pilasterColor: pal.woodHex,
    wainscotColor: pal.woodHex,
    capColor: 0xfef3c7,
    frontOpenWidth: 3.6,
  });
  bGroup.add(facadePilasters);

  const sideBracket = buildProjectingBladeBracket({
    armLength: 0.52,
    signWidth: 0.40,
    signHeight: 0.66,
    bracketColor: 0x1e293b,
    signColor: 0xfef3c7,
    accentColor: pal.awningPrimaryHex,
    side: 'LEFT',
  });
  sideBracket.rotation.y = Math.PI / 2;
  sideBracket.position.set(-bW / 2, 2.75, bD * 0.25);
  bGroup.add(sideBracket);

  const awningGroup = buildSculptedAwning({
    width: 3.4,
    depth: 1.02,
    height: 0.44,
    color: pal.awningPrimaryHex,
    stripeColor: pal.awningStripeHex,
    bracketColor: 0x1e293b,
    scalloped: true,
  });
  awningGroup.position.set(-0.35, 2.22, bD / 2 + 0.02);
  bGroup.add(awningGroup);

  // Official Flower Shop Signboard mounted cleanly on 1F–2F cornice band above awning
  const signTexture = createFlowerShopSignTexture(pal);
  const signMat = new THREE.MeshStandardMaterial({
    map: signTexture,
    emissive: 0xffffff,
    emissiveMap: signTexture,
    emissiveIntensity: 0.35,
    roughness: 0.4,
  });
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.38, 0.05), [
    woodTrimMat, woodTrimMat, woodTrimMat, woodTrimMat, signMat, woodTrimMat
  ]);
  signBoard.position.set(-0.35, 2.71, bD / 2 + 0.04);
  signBoard.castShadow = true;
  bGroup.add(signBoard);

  // Hanging Wrought-Iron Floral Blade Sign on Right Wall
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.5 });
  const bladeBracket = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.03, 0.03), ironMat);
  bladeBracket.position.set(bW / 2 + 0.22, 3.15, bD / 2 - 0.15);
  const bladeBoard = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.55, 0.38), [
    awningPinkMat, awningPinkMat, woodTrimMat, woodTrimMat, woodTrimMat, woodTrimMat,
  ]);
  bladeBoard.position.set(bW / 2 + 0.26, 2.84, bD / 2 - 0.15);
  bGroup.add(bladeBracket, bladeBoard);

  // 4. LARGE SHOWCASE DISPLAY WINDOW, 3D FLORAL BAY & RECESSED DOORWAY
  const floralInteriorTex = createFloralInteriorTexture();
  const floralInteriorMat = new THREE.MeshStandardMaterial({
    map: floralInteriorTex,
    emissive: 0xffffff,
    emissiveMap: floralInteriorTex,
    emissiveIntensity: 0.45,
    roughness: 0.6,
  });

  const winW = 2.2;
  const winH = 1.95;
  if (interiorEnabled) {
    const diorama = buildInteriorDioramaBox({
      width: 3.80,
      height: 1.94,
      depth: 1.80,
      theme: 'FLORIST',
      accentColor: pal.awningPrimaryHex,
      woodColor: pal.woodHex,
    });
    diorama.position.set(-0.05, 0.19, bD / 2 - 0.03);
    bGroup.add(diorama);
  } else {
    const interiorPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.08, 1.82), floralInteriorMat);
    interiorPlane.position.set(-0.95, winH / 2 + 0.15, bD / 2 + 0.043);
    bGroup.add(interiorPlane);
  }

  const flowerBay = buildDisplayWindowBay({
    width: winW,
    height: winH,
    depth: 0.24,
    frameColor: pal.woodHex,
    sillColor: 0xe2e8f0,
    accentColor: pal.awningPrimaryHex,
    theme: 'FLOWERS',
    openBack: interiorEnabled,
    includeProps: !interiorEnabled,
  });
  flowerBay.position.set(-0.95, winH / 2 + 0.15, bD / 2 + 0.04);
  bGroup.add(flowerBay);

  const recessedDoor = buildRecessedEntrance({
    width: 1.05,
    height: 2.15,
    depth: 0.34,
    frameColor: pal.woodHex,
    doorColor: pal.woodHex,
    thresholdColor: 0xcbd5e1,
    glassMat: clearGlassMat,
    openBack: interiorEnabled,
  });
  recessedDoor.position.set(1.25, 0, bD / 2);
  bGroup.add(recessedDoor);

  bGroup.add(
    buildAshlarQuoinStack({
      width: bW,
      depth: bD,
      height: bH,
      quoinColor: pal.woodHex,
      plinthColor: 0x64748b,
      frontOpenWidth: 3.8,
    })
  );
  bGroup.add(
    buildMoldedWindowRow({
      xs: [-1.35, 0, 1.35],
      y: 3.4,
      z: bD / 2,
      winW: 0.95,
      winH: 0.85,
      frameColor: pal.woodHex,
      sillColor: 0xfef3c7,
      withJulietBalcony: true,
    })
  );
  [-1.65, 1.05].forEach((lx) => {
    const lamp = buildWroughtIronWallLamp({ glowColor: 0xfef08a });
    lamp.position.set(lx, 2.75, bD / 2 + 0.02);
    bGroup.add(lamp);
  });

  // Floral Garland Wooden Trellis Arch around Entrance Door (sides + top beam)
  [-0.58, 0.58].forEach((ax) => {
    const tPost = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.25, 0.06), woodTrimMat);
    tPost.position.set(1.25 + ax, 1.125, bD / 2 + 0.08);
    bGroup.add(tPost);
    for (let ay = 0.6; ay <= 2.1; ay += 0.5) {
      const vine = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), stemGreenMat);
      vine.position.set(1.25 + ax, ay, bD / 2 + 0.10);
      const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), petalPinkMat);
      bloom.position.set(1.25 + ax, ay + 0.06, bD / 2 + 0.15);
      bGroup.add(vine, bloom);
    }
  });
  const trellisTop = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.08, 0.08), woodTrimMat);
  trellisTop.position.set(1.25, 2.28, bD / 2 + 0.08);
  bGroup.add(trellisTop);
  [-0.38, 0, 0.38].forEach((tx, idx) => {
    const topVine = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), stemGreenMat);
    topVine.position.set(1.25 + tx, 2.34, bD / 2 + 0.10);
    const topBloom = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), idx === 1 ? petalRedMat : petalPinkMat);
    topBloom.position.set(1.25 + tx, 2.38, bD / 2 + 0.16);
    bGroup.add(topVine, topBloom);
  });

  // Second Floor Windows (uGlass proud of uFrame) + Sculpted Window Flower Planter Boxes
  const potColors = [petalRedMat, petalYellowMat, petalPinkMat, petalPurpleMat];
  for (let i = -1; i <= 1; i++) {
    const uWinW = 0.95;
    const uWinH = 0.85;
    const uWinX = i * 1.35;
    const uFrame = new THREE.Mesh(new THREE.BoxGeometry(uWinW + 0.06, uWinH + 0.06, 0.03), woodTrimMat);
    uFrame.position.set(uWinX, 3.4, bD / 2 + 0.015);
    const uGlass = new THREE.Mesh(new THREE.BoxGeometry(uWinW, uWinH, 0.02), glassMat);
    uGlass.position.set(uWinX, 3.4, bD / 2 + 0.034);

    const wPlanter = new THREE.Mesh(new THREE.BoxGeometry(uWinW, 0.14, 0.16), potTerracottaMat);
    wPlanter.position.set(uWinX, 2.95, bD / 2 + 0.09);
    const wFoliage = new THREE.Mesh(new THREE.BoxGeometry(uWinW - 0.12, 0.08, 0.12), stemGreenMat);
    wFoliage.position.set(uWinX, 3.04, bD / 2 + 0.09);
    bGroup.add(uFrame, uGlass, wPlanter, wFoliage);

    const bloomMat = potColors[(i + 1) % potColors.length];
    [-0.26, 0, 0.26].forEach((bx) => {
      const bCluster = new THREE.Mesh(new THREE.DodecahedronGeometry(0.065, 0), bloomMat);
      bCluster.position.set(uWinX + bx, 3.10, bD / 2 + 0.11);
      bGroup.add(bCluster);
    });
  }

  group.add(bGroup);

  // 5. SIDEWALK FLOWER STAND (detail1: 3-Tier Stepped Stand stepping UP away from street)
  const standGroup = new THREE.Group();
  standGroup.position.set(-1.6, 0.15, 1.32);

  const standW = 1.1;
  const standTiers = 3;
  const tierDepth = 0.22;
  const tierRise = 0.22;

  for (let t = 0; t < standTiers; t++) {
    const stepZ = -t * tierDepth;
    const stepPlank = new THREE.Mesh(
      new THREE.BoxGeometry(standW, 0.04, tierDepth),
      woodTrimMat
    );
    stepPlank.position.set(0, (t + 1) * tierRise, stepZ);
    stepPlank.castShadow = true;
    standGroup.add(stepPlank);

    [-standW / 2 + 0.03, standW / 2 - 0.03].forEach(sx => {
      const riser = new THREE.Mesh(new THREE.BoxGeometry(0.04, (t + 1) * tierRise, 0.04), woodTrimMat);
      riser.position.set(sx, ((t + 1) * tierRise) / 2, stepZ);
      standGroup.add(riser);
    });

    for (let p = 0; p < 3; p++) {
      const potX = -0.35 + p * 0.35;
      const potY = (t + 1) * tierRise + 0.02;

      const potMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.12, 12), potTerracottaMat);
      potMesh.position.set(potX, potY + 0.06, stepZ);
      potMesh.castShadow = true;
      standGroup.add(potMesh);

      const foliageMesh = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), stemGreenMat);
      foliageMesh.position.set(potX, potY + 0.14, stepZ);
      standGroup.add(foliageMesh);

      const flowerColor = potColors[(t * 3 + p) % potColors.length];
      for (let f = 0; f < 3; f++) {
        const blossom = new THREE.Mesh(new THREE.DodecahedronGeometry(0.035, 0), flowerColor);
        const fAngle = (f * Math.PI * 2) / 3;
        blossom.position.set(potX + Math.cos(fAngle) * 0.04, potY + 0.19, stepZ + Math.sin(fAngle) * 0.04);
        blossom.castShadow = true;
        standGroup.add(blossom);
      }
    }
  }

  // Gardener's Pink Watering Can (じょうろ) beside Plant Stand
  const canBody = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.18, 10), awningPinkMat);
  canBody.position.set(0.68, 0.09, 0.18);
  const canSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.18, 6), awningPinkMat);
  canSpout.position.set(0.76, 0.14, 0.24);
  canSpout.rotation.z = -0.6;
  standGroup.add(canBody, canSpout);

  group.add(standGroup);

  // 6. TRIO OF ZINC FLOWER BUCKETS (detail2: Sunflowers, Roses & Lavender at X = +0.45m, Z = 1.25m)
  const bucketGroup = new THREE.Group();
  bucketGroup.position.set(0.45, 0.15, 1.25);

  // Center Bucket: Tall Sunflowers
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.09, 0.28, 16), zincBucketMat);
  bucket.position.y = 0.14;
  bucket.castShadow = true;
  bucketGroup.add(bucket);

  for (let s = 0; s < 4; s++) {
    const sAngle = (s * Math.PI) / 2;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.35, 6), stemGreenMat);
    stem.position.set(Math.cos(sAngle) * 0.04, 0.35, Math.sin(sAngle) * 0.04);
    stem.rotation.z = Math.cos(sAngle) * 0.15;
    bucketGroup.add(stem);

    const flowerHead = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 12), petalYellowMat);
    flowerHead.position.set(Math.cos(sAngle) * 0.06, 0.52, Math.sin(sAngle) * 0.06);
    flowerHead.rotation.x = Math.PI / 3;
    bucketGroup.add(flowerHead);

    const centerHead = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.025, 12), woodTrimMat);
    centerHead.position.set(Math.cos(sAngle) * 0.06, 0.525, Math.sin(sAngle) * 0.06);
    centerHead.rotation.x = Math.PI / 3;
    bucketGroup.add(centerHead);
  }

  // Side Bucket 2 (Red Roses) & Side Bucket 3 (Purple Lavender)
  [
    { dx: -0.26, dz: -0.06, mat: petalRedMat },
    { dx: 0.26, dz: -0.06, mat: petalPurpleMat },
  ].forEach(({ dx, dz, mat }) => {
    const subBucket = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.08, 0.22, 12), zincBucketMat);
    subBucket.position.set(dx, 0.11, dz);
    const bouquet = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), mat);
    bouquet.position.set(dx, 0.28, dz);
    bucketGroup.add(subBucket, bouquet);
  });

  group.add(bucketGroup);

  // 7. BACKYARD PERIMETER & LANDSCAPING
  if (includeLandscaping) {
    const wallH = 1.2;
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(lotWidth, wallH, 0.08), woodTrimMat);
    backWall.position.set(0, 0.15 + wallH / 2, -2.85);
    backWall.receiveShadow = true;
    group.add(backWall);

    const bushGroup = new THREE.Group();
    bushGroup.position.set(2.0, 0.15, -2.0);

    const bushFoliage = new THREE.Mesh(new THREE.DodecahedronGeometry(0.8, 1), stemGreenMat);
    bushFoliage.position.y = 0.8;
    bushFoliage.castShadow = true;
    bushGroup.add(bushFoliage);

    for (let b = 0; b < 6; b++) {
      const blossom = new THREE.Mesh(new THREE.DodecahedronGeometry(0.08, 0), petalPinkMat);
      const bAngle = (b * Math.PI * 2) / 6;
      blossom.position.set(Math.cos(bAngle) * 0.65, 0.8 + (b % 2) * 0.25, Math.sin(bAngle) * 0.65);
      bushGroup.add(blossom);
    }
    group.add(bushGroup);
  }

  if (scale !== 1.0) {
    group.scale.setScalar(scale);
  }

  return group;
}
