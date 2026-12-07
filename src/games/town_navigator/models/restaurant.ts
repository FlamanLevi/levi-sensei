import * as THREE from 'three';
import { createStandardSignTexture } from './signCanvasHelper';
import {
  getStuccoWallTexture,
  getBrickTileTexture,
  addWrapAroundWindows,
  getTerracottaRoofTexture,
  getClearShowcaseGlassMaterial,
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

export interface RestaurantPalette {
  id: string;
  label: string;
  signBg: string;
  signBorder: string;
  signTitle: string;
  signSub: string;
  wallHex: number;
  brickHex: number;
  roofTintHex: number;
  trimHex: number;
  awningPrimaryHex: number;
  awningStripeHex: number;
}

export const RESTAURANT_PALETTES: Record<string, RestaurantPalette> = {
  royal_host: {
    id: 'royal_host',
    label: 'Royal Host Style',
    signBg: '#7c2d12',
    signBorder: '#f59e0b',
    signTitle: '#fde047',
    signSub: '#fed7aa',
    wallHex: 0xffedd5,
    brickHex: 0x9a3412,
    roofTintHex: 0xffffff,
    trimHex: 0x451a03,
    awningPrimaryHex: 0xea580c,
    awningStripeHex: 0xfef08a,
  },
  gusto: {
    id: 'gusto',
    label: 'Gusto Style',
    signBg: '#dc2626',
    signBorder: '#facc15',
    signTitle: '#ffffff',
    signSub: '#fef08a',
    wallHex: 0xfff7ed,
    brickHex: 0xb91c1c,
    roofTintHex: 0xfef3c7,
    trimHex: 0x7f1d1d,
    awningPrimaryHex: 0xdc2626,
    awningStripeHex: 0xfacc15,
  },
  jonathans: {
    id: 'jonathans',
    label: "Jonathan's Style",
    signBg: '#0284c7',
    signBorder: '#bae6fd',
    signTitle: '#ffffff',
    signSub: '#e0f2fe',
    wallHex: 0xf8fafc,
    brickHex: 0x0369a1,
    roofTintHex: 0xcbd5e1,
    trimHex: 0x0c4a6e,
    awningPrimaryHex: 0x0284c7,
    awningStripeHex: 0xffffff,
  },
  bamiyan: {
    id: 'bamiyan',
    label: 'Bamiyan Style',
    signBg: '#991b1b',
    signBorder: '#f59e0b',
    signTitle: '#fef08a',
    signSub: '#fda4af',
    wallHex: 0xfef2f2,
    brickHex: 0x7f1d1d,
    roofTintHex: 0xfecaca,
    trimHex: 0x450a0a,
    awningPrimaryHex: 0xb91c1c,
    awningStripeHex: 0xfde047,
  },
  saizeriya: {
    id: 'saizeriya',
    label: 'Saizeriya Style',
    signBg: '#15803d',
    signBorder: '#ef4444',
    signTitle: '#ffffff',
    signSub: '#bbf7d0',
    wallHex: 0xfefce8,
    brickHex: 0xb45309,
    roofTintHex: 0xfde68a,
    trimHex: 0x14532d,
    awningPrimaryHex: 0x16a34a,
    awningStripeHex: 0xef4444,
  },
  dennys: {
    id: 'dennys',
    label: "Denny's Style",
    signBg: '#eab308',
    signBorder: '#dc2626',
    signTitle: '#991b1b',
    signSub: '#7c2d12',
    wallHex: 0xfffbeb,
    brickHex: 0x92400e,
    roofTintHex: 0xfed7aa,
    trimHex: 0x78350f,
    awningPrimaryHex: 0xfacc15,
    awningStripeHex: 0xdc2626,
  },
  cocos: {
    id: 'cocos',
    label: "Coco's Style",
    signBg: '#b45309',
    signBorder: '#fef08a',
    signTitle: '#fef08a',
    signSub: '#fde68a',
    wallHex: 0xfef3c7,
    brickHex: 0x78350f,
    roofTintHex: 0xfde68a,
    trimHex: 0x451a03,
    awningPrimaryHex: 0xd97706,
    awningStripeHex: 0xfffbeb,
  },
  joyfull: {
    id: 'joyfull',
    label: 'Joyfull Style',
    signBg: '#1d4ed8',
    signBorder: '#facc15',
    signTitle: '#facc15',
    signSub: '#dbeafe',
    wallHex: 0xf1f5f9,
    brickHex: 0x1e40af,
    roofTintHex: 0xbfdbfe,
    trimHex: 0x1e3a8a,
    awningPrimaryHex: 0x2563eb,
    awningStripeHex: 0xfacc15,
  },
};

export function resolveRestaurantPalette(
  palette?: string | RestaurantPalette
): RestaurantPalette {
  if (!palette) return RESTAURANT_PALETTES.royal_host;
  if (typeof palette === 'string') {
    return RESTAURANT_PALETTES[palette] ?? RESTAURANT_PALETTES.royal_host;
  }
  return palette;
}

const cachedRestaurantSignTexMap = new Map<string, THREE.CanvasTexture>();
let cachedMenuBoardTex: THREE.CanvasTexture | null = null;
let cachedBistroInteriorTex: THREE.CanvasTexture | null = null;

/**
 * Procedural texture for Restaurant storefront sign (レストラン / RESTAURANT)
 */
function createRestaurantSignTexture(pal: RestaurantPalette): THREE.CanvasTexture {
  const existing = cachedRestaurantSignTexMap.get(pal.id);
  if (existing) return existing;
  const texture = createStandardSignTexture({
    meshW: 2.2,
    meshH: 0.6,
    bg: pal.signBg,
    border: pal.signBorder,
    title: 'RESTAURANT',
    titleColor: pal.signTitle,
    subtitle: 'ファミリーレストラン・カフェ',
    subtitleColor: pal.signSub,
    drawEmblem: (ctx, cx, cy, r) => {
      const s = r / 28;
      ctx.strokeStyle = pal.signTitle;
      ctx.lineWidth = Math.max(3, 4 * s);
      ctx.beginPath();
      ctx.moveTo(cx - 22 * s, cy - 22 * s);
      ctx.lineTo(cx + 22 * s, cy + 22 * s);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + 22 * s, cy - 22 * s);
      ctx.lineTo(cx - 22 * s, cy + 22 * s);
      ctx.stroke();
      ctx.fillStyle = pal.signTitle;
      ctx.beginPath();
      ctx.ellipse(cx + 20 * s, cy - 20 * s, 9 * s, 13 * s, Math.PI / 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(cx - 24 * s, cy - 24 * s, 8 * s, 8 * s);
    },
  });
  cachedRestaurantSignTexMap.set(pal.id, texture);
  return texture;
}

/**
 * Procedural texture for warm illuminated bistro dining room seen through window
 */
function createBistroInteriorTexture(): THREE.CanvasTexture {
  if (cachedBistroInteriorTex) return cachedBistroInteriorTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#451a03';
  ctx.fillRect(0, 0, 256, 256);

  // Warm pendant lamps hanging from ceiling
  [64, 192].forEach((lx) => {
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(lx, 0);
    ctx.lineTo(lx, 58);
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(lx, 68, 22, Math.PI, 0);
    ctx.fill();

    // Table with white tablecloth below
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(lx - 38, 175, 76, 18);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(lx - 6, 152, 12, 23);
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.isSharedResource = true;
  cachedBistroInteriorTex = texture;
  return texture;
}

/**
 * Procedural texture for Blackboard Easel Menu Stand (A-frame sign)
 */
function createMenuBoardTexture(): THREE.CanvasTexture {
  if (cachedMenuBoardTex) return cachedMenuBoardTex;
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 192, 256);

  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 184, 248);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText("TODAY'S LUNCH", 96, 36);

  ctx.font = 'bold 13px "UD Digi Kyokasho NP-R", "BIZ UDPGothic", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('本日のおすすめ', 96, 58);

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(24, 76);
  ctx.lineTo(168, 76);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = 'bold 14px "UD Digi Kyokasho NP-R", "BIZ UDPGothic", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('・パスタランチ', 24, 105);
  ctx.fillText('・カレーライス', 24, 140);
  ctx.fillText('・ハンバーグ', 24, 175);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#f97316';
  ctx.fillText('¥950', 168, 105);
  ctx.fillText('¥850', 168, 140);
  ctx.fillText('¥1,100', 168, 175);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '11px sans-serif';
  ctx.fillText('☕ Drink Set +¥200', 96, 218);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.isSharedResource = true;
  cachedMenuBoardTex = texture;
  return texture;
}

export interface RestaurantOptions {
  includeRoad?: boolean;
  includeLandscaping?: boolean;
  scale?: number;
  palette?: string | RestaurantPalette;
  interiorDiorama?: boolean;
}

/**
 * Builds an authentic, low-poly 3D Family Restaurant / Cafe matching hwg5_u19_10
 * Standard 6.0m × 6.0m Lot (1U) within strict 6.0m height envelope
 */
export function buildRestaurantMesh(options: RestaurantOptions = {}): THREE.Group {
  const { includeRoad = true, includeLandscaping = true, scale = 1.0, palette } = options;
  const pal = resolveRestaurantPalette(palette);

  const group = new THREE.Group();
  group.name = 'Restaurant_hwg5_u19_10';

  // Materials
  const wallMat = new THREE.MeshStandardMaterial({
    color: pal.wallHex,
    map: getStuccoWallTexture(),
    roughness: 0.75,
  });

  const brickMat = new THREE.MeshStandardMaterial({
    color: pal.brickHex,
    map: getBrickTileTexture(),
    roughness: 0.8,
  });

  const clearGlassMat = getClearShowcaseGlassMaterial();

  const roofTerracottaMat = new THREE.MeshStandardMaterial({
    color: pal.roofTintHex,
    map: getTerracottaRoofTexture(),
    roughness: 0.65,
  });

  const woodTrimMat = new THREE.MeshStandardMaterial({
    color: pal.trimHex,
    roughness: 0.6,
  });

  const awningOrangeMat = new THREE.MeshStandardMaterial({
    color: pal.awningPrimaryHex,
    roughness: 0.65,
  });

  const awningCreamMat = new THREE.MeshStandardMaterial({
    color: pal.awningStripeHex,
    roughness: 0.65,
  });

  const foundationMat = new THREE.MeshStandardMaterial({
    color: 0xd8dde6,
    roughness: 0.85,
  });

  const warmLampMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfde047,
    emissiveIntensity: 1.15,
    roughness: 0.25,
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

  // 2. MAIN 2-STORY RESTAURANT BUILDING
  const bGroup = new THREE.Group();
  bGroup.position.set(0.1, 0.15, -0.6);

  const bW = 4.6;
  const bD = 3.2;
  const bEavesH = 3.6;
  const bPeakH = 1.2;

  const bBase = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.06, 0.18, bD + 0.06), foundationMat);
  bBase.position.y = 0.09;
  bBase.receiveShadow = true;
  bGroup.add(bBase);

  const interiorEnabled = options.interiorDiorama ?? true;
  if (interiorEnabled) {
    const carvedShell = buildCarvedBuildingShell({
      width: bW,
      height: bEavesH - 0.18,
      depth: bD,
      baseY: 0.18,
      recessDepth: 1.85,
      cavities: [{ centerX: -0.05, width: 3.9, bottomY: 0.18, topY: 2.15 }],
      wallMat,
    });
    bGroup.add(carvedShell);

    // Brick wainscoting along rear, side walls & under left display window (leaving interior & door unobstructed!)
    const brickRear = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.04, 0.55, 0.08), brickMat);
    brickRear.position.set(0, 0.42, -bD / 2);
    const brickL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.55, bD + 0.04), brickMat);
    brickL.position.set(-bW / 2, 0.42, 0);
    const brickR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.55, bD + 0.04), brickMat);
    brickR.position.set(bW / 2, 0.42, 0);
    const brickFrontApron = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.22, 0.08), brickMat);
    brickFrontApron.position.set(-1.0, 0.26, bD / 2);
    bGroup.add(brickRear, brickL, brickR, brickFrontApron);
  } else {
    const bBody = new THREE.Mesh(new THREE.BoxGeometry(bW, bEavesH - 0.18, bD), wallMat);
    bBody.position.y = (bEavesH + 0.18) / 2;
    bBody.castShadow = true;
    bBody.receiveShadow = true;
    bGroup.add(bBody);

    // Brick Wainscoting Base Course along front & sides
    const brickBase = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.04, 0.55, bD + 0.04), brickMat);
    brickBase.position.y = 0.42;
    bGroup.add(brickBase);
  }

  // 360° Side & Rear Framed Bistro Windows
  addWrapAroundWindows({
    targetGroup: bGroup,
    bW,
    bD,
    floorHeights: [1.35, 2.85],
    winW: 0.85,
    winH: 0.85,
    sideCols: 2,
    backCols: 3,
    glassMat,
    frameMat: woodTrimMat,
  });

  // Triangular Front Gable Roof Peak
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-bW / 2, 0);
  gableShape.lineTo(0, bPeakH);
  gableShape.lineTo(bW / 2, 0);
  gableShape.closePath();

  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: bD, bevelEnabled: false });
  gableGeo.translate(0, bEavesH, -bD / 2);
  const gableWall = new THREE.Mesh(gableGeo, wallMat);
  gableWall.castShadow = true;
  bGroup.add(gableWall);

  const roofOverhang = 0.25;
  const slopeHyp = Math.sqrt(Math.pow(bW / 2 + roofOverhang, 2) + Math.pow(bPeakH + 0.05, 2));
  const roofAngle = Math.atan2(bPeakH, bW / 2);
  const roofPlaneGeo = new THREE.BoxGeometry(slopeHyp, 0.1, bD + roofOverhang * 2);

  const leftSlope = new THREE.Mesh(roofPlaneGeo, roofTerracottaMat);
  leftSlope.position.set(-(bW / 4 + roofOverhang / 2), bEavesH + bPeakH / 2 + 0.02, 0);
  leftSlope.rotation.z = roofAngle;
  leftSlope.castShadow = true;
  bGroup.add(leftSlope);

  const rightSlope = new THREE.Mesh(roofPlaneGeo, roofTerracottaMat);
  rightSlope.position.set(bW / 4 + roofOverhang / 2, bEavesH + bPeakH / 2 + 0.02, 0);
  rightSlope.rotation.z = -roofAngle;
  rightSlope.castShadow = true;
  bGroup.add(rightSlope);

  const ridgeBeam = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.1, bD + roofOverhang * 2 + 0.04),
    woodTrimMat
  );
  ridgeBeam.position.set(0, bEavesH + bPeakH + 0.06, 0);
  bGroup.add(ridgeBeam);

  // Timber Gable Bargeboards along Front Eaves
  const bargeGeo = new THREE.BoxGeometry(slopeHyp, 0.12, 0.05);
  const leftBarge = new THREE.Mesh(bargeGeo, woodTrimMat);
  leftBarge.position.set(-(bW / 4 + roofOverhang / 2), bEavesH + bPeakH / 2 - 0.02, bD / 2 + roofOverhang + 0.01);
  leftBarge.rotation.z = roofAngle;
  const rightBarge = new THREE.Mesh(bargeGeo, woodTrimMat);
  rightBarge.position.set(bW / 4 + roofOverhang / 2, bEavesH + bPeakH / 2 - 0.02, bD / 2 + roofOverhang + 0.01);
  rightBarge.rotation.z = -roofAngle;
  bGroup.add(leftBarge, rightBarge);

  // Brick Chimney Stack with Stone Cap & Flue Cowl on Left Roof Slope (<= 5.45m)
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.48, 1.35, 0.48), brickMat);
  chimney.position.set(-1.35, bEavesH + 0.85, -0.65);
  chimney.castShadow = true;
  const chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 0.58), foundationMat);
  chimneyCap.position.set(-1.35, bEavesH + 1.56, -0.65);
  const chimneyFlue = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.20, 10), woodTrimMat);
  chimneyFlue.position.set(-1.35, bEavesH + 1.68, -0.65);
  bGroup.add(chimney, chimneyCap, chimneyFlue);

  // 3. WARM BISTRO SCALLOPED AWNING + CORNER PILASTERS + SIDE BLADE BRACKET
  const facadePilasters = buildCornerPilastersAndWainscot({
    width: bW,
    depth: bD,
    height: bEavesH,
    wainscotHeight: 0.90,
    pilasterColor: pal.trimHex,
    wainscotColor: pal.brickHex,
    capColor: 0xfef3c7,
    frontOpenWidth: 3.6,
  });
  bGroup.add(facadePilasters);

  const sideBracket = buildProjectingBladeBracket({
    armLength: 0.54,
    signWidth: 0.42,
    signHeight: 0.68,
    bracketColor: pal.trimHex,
    signColor: 0xfef3c7,
    accentColor: pal.awningPrimaryHex,
    side: 'LEFT',
  });
  sideBracket.rotation.y = Math.PI / 2;
  sideBracket.position.set(-bW / 2, 2.75, bD * 0.25);
  bGroup.add(sideBracket);

  const awningGroup = buildSculptedAwning({
    width: 3.3,
    depth: 1.0,
    height: 0.44,
    color: pal.awningPrimaryHex,
    stripeColor: pal.awningStripeHex,
    bracketColor: pal.trimHex,
    scalloped: true,
  });
  awningGroup.position.set(-0.5, 2.24, bD / 2 + 0.02);
  bGroup.add(awningGroup);

  // Official Restaurant Signboard on facade
  const signTexture = createRestaurantSignTexture(pal);
  const signMat = new THREE.MeshStandardMaterial({
    map: signTexture,
    emissive: 0xffffff,
    emissiveMap: signTexture,
    emissiveIntensity: 0.35,
    roughness: 0.4,
  });
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.6, 0.05), [
    woodTrimMat, woodTrimMat, woodTrimMat, woodTrimMat, signMat, woodTrimMat
  ]);
  signBoard.position.set(-0.5, 3.1, bD / 2 + 0.04);
  signBoard.castShadow = true;
  bGroup.add(signBoard);

  // Shuttered 2F Bistro Window + Wrought-Iron Flower Box on Upper-Right Stucco Facade
  const rWinX = 1.42;
  const rWinY = 2.85;
  const rWinFrame = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.84, 0.04), woodTrimMat);
  rWinFrame.position.set(rWinX, rWinY, bD / 2 + 0.02);
  const rWinGlass = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.76, 0.02), glassMat);
  rWinGlass.position.set(rWinX, rWinY, bD / 2 + 0.036);
  bGroup.add(rWinFrame, rWinGlass);
  [-0.54, 0.54].forEach((sx) => {
    const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.84, 0.03), awningOrangeMat);
    shutter.position.set(rWinX + sx, rWinY, bD / 2 + 0.025);
    bGroup.add(shutter);
  });
  const ironBoxMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
  const rPlanter = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.13, 0.15), ironBoxMat);
  rPlanter.position.set(rWinX, rWinY - 0.46, bD / 2 + 0.08);
  const rFlowers = new THREE.Mesh(
    new THREE.BoxGeometry(0.72, 0.09, 0.11),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 })
  );
  rFlowers.position.set(rWinX, rWinY - 0.37, bD / 2 + 0.08);
  bGroup.add(rPlanter, rFlowers);

  // 4. ILLUMINATED DINING WINDOW, 3D FOOD BAY & RECESSED ENTRANCE DOOR
  const interiorTex = createBistroInteriorTexture();
  const interiorMat = new THREE.MeshStandardMaterial({
    map: interiorTex,
    emissive: 0xffffff,
    emissiveMap: interiorTex,
    emissiveIntensity: 0.5,
    roughness: 0.6,
  });

  const winW = 2.0;
  const winH = 1.65;
  if (interiorEnabled) {
    const diorama = buildInteriorDioramaBox({
      width: 3.84,
      height: 1.94,
      depth: 1.80,
      theme: 'CAFE_BISTRO',
      accentColor: pal.awningPrimaryHex,
      woodColor: pal.trimHex,
    });
    diorama.position.set(-0.05, 0.19, bD / 2 - 0.03);
    bGroup.add(diorama);
  } else {
    const interiorPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.55), interiorMat);
    interiorPlane.position.set(-1.0, winH / 2 + 0.35, bD / 2 + 0.043);
    bGroup.add(interiorPlane);
  }

  const foodBay = buildDisplayWindowBay({
    width: winW,
    height: winH,
    depth: 0.24,
    frameColor: pal.trimHex,
    sillColor: 0xe2e8f0,
    accentColor: pal.awningPrimaryHex,
    theme: 'FOOD',
    openBack: interiorEnabled,
    includeProps: !interiorEnabled,
  });
  foodBay.position.set(-1.0, winH / 2 + 0.35, bD / 2 + 0.04);
  bGroup.add(foodBay);

  const recessedDoor = buildRecessedEntrance({
    width: 1.05,
    height: 2.15,
    depth: 0.34,
    frameColor: pal.trimHex,
    doorColor: pal.trimHex,
    thresholdColor: 0xcbd5e1,
    glassMat: clearGlassMat,
    openBack: interiorEnabled,
  });
  recessedDoor.position.set(1.25, 0, bD / 2);
  bGroup.add(recessedDoor);

  // Traditional 3D *noren* curtain flaps above doorway + ashlar quoins + wall lamps
  [-0.32, 0, 0.32].forEach((nx) => {
    const noren = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.38, 0.03), awningOrangeMat);
    noren.position.set(1.25 + nx, 2.02, bD / 2 + 0.14);
    bGroup.add(noren);
  });
  bGroup.add(
    buildAshlarQuoinStack({
      width: bW,
      depth: bD,
      height: bEavesH,
      quoinColor: pal.brickHex,
      plinthColor: 0x57534e,
      frontOpenWidth: 3.8,
    })
  );
  bGroup.add(
    buildMoldedWindowRow({
      xs: [rWinX],
      y: rWinY,
      z: bD / 2,
      winW: 0.84,
      winH: 0.84,
      frameColor: pal.trimHex,
      sillColor: 0xfef3c7,
    })
  );
  const restLamp = buildWroughtIronWallLamp({ glowColor: 0xfef08a });
  restLamp.position.set(-1.75, 2.95, bD / 2 + 0.02);
  bGroup.add(restLamp);

  [0.62, 1.88].forEach((lx) => {
    const lBracket = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.10), ironBoxMat);
    lBracket.position.set(lx, 1.82, bD / 2 + 0.05);
    const coachLamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.20, 0.12), warmLampMat);
    coachLamp.position.set(lx, 1.75, bD / 2 + 0.10);
    const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.08, 4), ironBoxMat);
    lCap.rotation.y = Math.PI / 4;
    lCap.position.set(lx, 1.88, bD / 2 + 0.10);
    bGroup.add(lBracket, coachLamp, lCap);
  });

  // Upper Gable Window (Round attic arch window - fixed z-fighting)
  const atticFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.04, 24), woodTrimMat);
  atticFrame.rotateX(Math.PI / 2);
  atticFrame.position.set(0, 4.05, bD / 2 + 0.015);
  bGroup.add(atticFrame);

  const atticWin = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.025, 24), clearGlassMat);
  atticWin.rotateX(Math.PI / 2);
  atticWin.position.set(0, 4.05, bD / 2 + 0.032);
  bGroup.add(atticWin);

  group.add(bGroup);

  // 5. STOREFRONT APRON DETAILS: FOOD SAMPLE VITRINE (detail1), MENU EASEL (detail2) & PATIO TABLE
  // 5a. Blackboard A-Frame Menu Stand (detail2 at X = 0.45m, Z = 1.25m)
  const menuGroup = new THREE.Group();
  menuGroup.position.set(0.45, 0.15, 1.25);

  const menuTexture = createMenuBoardTexture();
  const menuMat = new THREE.MeshStandardMaterial({
    map: menuTexture,
    roughness: 0.6,
  });

  const boardW = 0.44;
  const boardH = 0.62;
  const boardGeo = new THREE.BoxGeometry(boardW, boardH, 0.03);

  const frontBoard = new THREE.Mesh(boardGeo, [
    woodTrimMat, woodTrimMat, woodTrimMat, woodTrimMat, menuMat, woodTrimMat
  ]);
  frontBoard.position.set(0, boardH / 2 + 0.08, 0.06);
  frontBoard.rotation.x = -0.25;
  frontBoard.castShadow = true;
  menuGroup.add(frontBoard);

  const backLeg = new THREE.Mesh(new THREE.BoxGeometry(boardW - 0.04, boardH, 0.02), woodTrimMat);
  backLeg.position.set(0, boardH / 2 + 0.08, -0.06);
  backLeg.rotation.x = 0.25;
  menuGroup.add(backLeg);

  group.add(menuGroup);

  // 5b. Japanese Food Sample Showcase Cabinet (detail1 at X = -1.6m, Z = 1.25m)
  const sampleGroup = new THREE.Group();
  sampleGroup.position.set(-1.6, 0.15, 1.25);

  const sTableGeo = new THREE.BoxGeometry(0.76, 0.62, 0.48);
  const sTable = new THREE.Mesh(sTableGeo, woodTrimMat);
  sTable.position.y = 0.31;
  sTable.castShadow = true;
  sampleGroup.add(sTable);

  const caseGeo = new THREE.BoxGeometry(0.72, 0.48, 0.44);
  const caseGlass = new THREE.Mesh(caseGeo, clearGlassMat);
  caseGlass.position.y = 0.62 + 0.24;
  sampleGroup.add(caseGlass);

  // Corner mullions on food vitrine
  [-0.35, 0.35].forEach((mx) => {
    [-0.21, 0.21].forEach((mz) => {
      const mull = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.48, 0.025), woodTrimMat);
      mull.position.set(mx, 0.86, mz);
      sampleGroup.add(mull);
    });
  });

  const caseCap = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.05, 0.48), woodTrimMat);
  caseCap.position.y = 1.12;
  sampleGroup.add(caseCap);

  const plateMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
  const foodPastaMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.6 });
  const foodCurryMat = new THREE.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.6 });
  const melonSodaMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.2 });
  const cherryMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3 });

  // Dish 1: Spaghetti Napolitan
  const plate1 = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.02, 12), plateMat);
  plate1.position.set(-0.20, 0.64, 0);
  const food1 = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), foodPastaMat);
  food1.position.set(-0.20, 0.68, 0);
  sampleGroup.add(plate1, food1);

  // Dish 2: Japanese Curry Rice
  const plate2 = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.02, 12), plateMat);
  plate2.position.set(0.04, 0.64, 0);
  const riceMound = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), plateMat);
  riceMound.position.set(0.015, 0.675, 0);
  const food2 = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), foodCurryMat);
  food2.position.set(0.055, 0.675, 0);
  sampleGroup.add(plate2, riceMound, food2);

  // Dish 3: Melon Cream Soda with Vanilla Scoop & Cherry
  const sodaGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.025, 0.14, 10), melonSodaMat);
  sodaGlass.position.set(0.24, 0.70, 0);
  const iceCream = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), plateMat);
  iceCream.position.set(0.24, 0.78, 0);
  const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), cherryMat);
  cherry.position.set(0.24, 0.815, 0);
  sampleGroup.add(sodaGlass, iceCream, cherry);

  group.add(sampleGroup);

  // 5c. Sidewalk Café Bistro Table & 2 Chairs (X = +2.15m, Z = 1.25m)
  const bistroGroup = new THREE.Group();
  bistroGroup.position.set(2.15, 0.15, 1.25);

  const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.035, 16), plateMat);
  tableTop.position.y = 0.68;
  tableTop.castShadow = true;
  const tableLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.66, 8), ironBoxMat);
  tableLeg.position.y = 0.33;
  const tableBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 0.03, 12), ironBoxMat);
  tableBase.position.y = 0.015;
  bistroGroup.add(tableTop, tableLeg, tableBase);

  [-0.10, 0.10].forEach((cx) => {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.022, 0.05, 8), plateMat);
    cup.position.set(cx, 0.72, 0);
    bistroGroup.add(cup);
  });

  [-0.44, 0.44].forEach((cx) => {
    const cSeat = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.03, 12), awningOrangeMat);
    cSeat.position.set(cx, 0.42, 0);
    const cLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.42, 6), ironBoxMat);
    cLeg.position.set(cx, 0.21, 0);
    const cBack = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.32, 0.24), ironBoxMat);
    cBack.position.set(cx + (cx < 0 ? -0.13 : 0.13), 0.58, 0);
    bistroGroup.add(cSeat, cLeg, cBack);
  });

  group.add(bistroGroup);

  // 6. BACKYARD PERIMETER & LANDSCAPING
  if (includeLandscaping) {
    const wallH = 1.2;
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(lotWidth, wallH, 0.08), woodTrimMat);
    backWall.position.set(0, 0.15 + wallH / 2, -2.85);
    backWall.receiveShadow = true;
    group.add(backWall);

    const treeGroup = new THREE.Group();
    treeGroup.position.set(2.0, 0.15, -2.0);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 1.4, 8), woodTrimMat);
    trunk.position.y = 0.7;
    trunk.castShadow = true;
    treeGroup.add(trunk);

    const foliageMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.85 });
    for (let i = 0; i < 4; i++) {
      const r = 0.75 * (1 - i * 0.18);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, 1.2, 8), foliageMat);
      cone.position.y = 1.2 + i * 0.75;
      cone.castShadow = true;
      treeGroup.add(cone);
    }
    group.add(treeGroup);
  }

  if (scale !== 1.0) {
    group.scale.setScalar(scale);
  }

  return group;
}
