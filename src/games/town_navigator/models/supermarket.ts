import * as THREE from 'three';
import { createAspectMatchedSignTexture, drawFittedText } from './signCanvasHelper';
import {
  getHorizontalSidingTexture,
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
  buildCarvedBuildingShell,
  buildDentilCornice,
  buildFlutedColumn,
  buildInteriorDioramaBox,
} from './heroDetailKit';

export interface SupermarketPalette {
  id: string;
  label: string;
  primaryHex: number;
  primaryCss: string;
  secondaryHex: number;
  secondaryCss: string;
  accentCss: string;
  wallHex: number;
  subtitleCss: string;
}

export const SUPERMARKET_PALETTES: Record<string, SupermarketPalette> = {
  maruetsu: {
    id: 'maruetsu',
    label: 'Maruetsu Style',
    primaryHex: 0xea580c,
    primaryCss: '#ea580c',
    secondaryHex: 0x16a34a,
    secondaryCss: '#16a34a',
    accentCss: '#facc15',
    wallHex: 0xf8fafc,
    subtitleCss: '#fed7aa',
  },
  tokyu_store: {
    id: 'tokyu_store',
    label: 'Tokyu Store Style',
    primaryHex: 0xc8102e,
    primaryCss: '#c8102e',
    secondaryHex: 0xb45309,
    secondaryCss: '#b45309',
    accentCss: '#fde047',
    wallHex: 0xfefce8,
    subtitleCss: '#fecdd3',
  },
  life: {
    id: 'life',
    label: 'Life Style',
    primaryHex: 0x15803d,
    primaryCss: '#15803d',
    secondaryHex: 0xf97316,
    secondaryCss: '#f97316',
    accentCss: '#bef264',
    wallHex: 0xf0fdf4,
    subtitleCss: '#bbf7d0',
  },
  summit: {
    id: 'summit',
    label: 'Summit Style',
    primaryHex: 0xb91c1c,
    primaryCss: '#b91c1c',
    secondaryHex: 0x1e3a8a,
    secondaryCss: '#1e3a8a',
    accentCss: '#ffffff',
    wallHex: 0xf8fafc,
    subtitleCss: '#fecaca',
  },
  seijo_ishii: {
    id: 'seijo_ishii',
    label: 'Seijo Ishii Style',
    primaryHex: 0x6b1d2f,
    primaryCss: '#6b1d2f',
    secondaryHex: 0x292524,
    secondaryCss: '#292524',
    accentCss: '#eab308',
    wallHex: 0xfef3c7,
    subtitleCss: '#fde68a',
  },
  ok_store: {
    id: 'ok_store',
    label: 'OK Store Style',
    primaryHex: 0x1d4ed8,
    primaryCss: '#1d4ed8',
    secondaryHex: 0xdc2626,
    secondaryCss: '#dc2626',
    accentCss: '#facc15',
    wallHex: 0xf1f5f9,
    subtitleCss: '#bfdbfe',
  },
  aeon: {
    id: 'aeon',
    label: 'Aeon Style',
    primaryHex: 0xa21caf,
    primaryCss: '#a21caf',
    secondaryHex: 0xe11d48,
    secondaryCss: '#e11d48',
    accentCss: '#f5d0fe',
    wallHex: 0xfdf4ff,
    subtitleCss: '#f5d0fe',
  },
  ito_yokado: {
    id: 'ito_yokado',
    label: 'Ito-Yokado Style',
    primaryHex: 0xdc2626,
    primaryCss: '#dc2626',
    secondaryHex: 0x0284c7,
    secondaryCss: '#0284c7',
    accentCss: '#ffffff',
    wallHex: 0xf8fafc,
    subtitleCss: '#bae6fd',
  },
};

export function resolveSupermarketPalette(
  palette?: string | SupermarketPalette
): SupermarketPalette {
  if (!palette) return SUPERMARKET_PALETTES.maruetsu;
  if (typeof palette === 'string') {
    return SUPERMARKET_PALETTES[palette] ?? SUPERMARKET_PALETTES.maruetsu;
  }
  return palette;
}

const cachedSupermarketSignTexMap = new Map<string, THREE.CanvasTexture>();
let cachedProduceTex: THREE.CanvasTexture | null = null;
let cachedGroceryInteriorTex: THREE.CanvasTexture | null = null;

/**
 * Procedural texture for Supermarket Main Header Sign
 */
function createSupermarketSignTexture(pal: SupermarketPalette): THREE.CanvasTexture {
  const existing = cachedSupermarketSignTexMap.get(pal.id);
  if (existing) return existing;
  const texture = createAspectMatchedSignTexture(6.2, 0.95, (ctx, W, H) => {
    ctx.fillStyle = pal.primaryCss;
    ctx.fillRect(0, 0, W, H);
    const barH = Math.round(H * 0.14);
    ctx.fillStyle = pal.secondaryCss;
    ctx.fillRect(0, H - barH, W, barH);
    ctx.strokeStyle = pal.accentCss;
    ctx.lineWidth = Math.max(4, Math.round(H * 0.04));
    ctx.strokeRect(8, 8, W - 16, H - barH - 12);

    const r = Math.round(H * 0.28);
    const cx = Math.round(H * 0.56);
    const cy = Math.round((H - barH) * 0.52);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(cx, cy + 2, r * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.ellipse(cx + r * 0.16, cy - r * 0.52, r * 0.16, r * 0.30, Math.PI / 4, 0, Math.PI * 2);
    ctx.fill();

    const textLeft = cx + r + Math.round(H * 0.2);
    const availW = W - textLeft - 24;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    drawFittedText(ctx, 'SUPERMARKET', textLeft, H * 0.34, availW, Math.round(H * 0.34), 900);
    ctx.fillStyle = pal.subtitleCss;
    drawFittedText(ctx, 'スーパーマーケット (FRESH MARKET)', textLeft, H * 0.68, availW, Math.round(H * 0.20), 700);
  });
  cachedSupermarketSignTexMap.set(pal.id, texture);
  return texture;
}

/**
 * Procedural texture for Illuminated Supermarket Interior Aisles & SALE Banners
 */
function createGroceryInteriorTexture(): THREE.CanvasTexture {
  if (cachedGroceryInteriorTex) return cachedGroceryInteriorTex;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#fefce8';
  ctx.fillRect(0, 0, 512, 256);

  // Hanging red & yellow "SALE / 大特売" ceiling banners
  [80, 200, 320, 430].forEach((bx, idx) => {
    ctx.fillStyle = idx % 2 === 0 ? '#ef4444' : '#facc15';
    ctx.fillRect(bx - 32, 12, 64, 42);
    ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#dc2626';
    ctx.font = '900 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(idx % 2 === 0 ? 'SALE' : '大特売', bx, 38);
  });

  // Colorful Grocery Display Gondolas
  const colors = ['#22c55e', '#f97316', '#ef4444', '#eab308', '#3b82f6'];
  [125, 185, 240].forEach((sy, rIdx) => {
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(16, sy, 480, 8);
    for (let c = 0; c < 12; c++) {
      ctx.fillStyle = colors[(c + rIdx) % colors.length];
      ctx.fillRect(24 + c * 39, sy - 28, 30, 28);
    }
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.isSharedResource = true;
  cachedGroceryInteriorTex = texture;
  return texture;
}

/**
 * Procedural texture for Fresh Market Produce Crates
 */
function createProduceTexture(): THREE.CanvasTexture {
  if (cachedProduceTex) return cachedProduceTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#78350f';
  ctx.fillRect(0, 0, 256, 128);

  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('FRESH MARKET', 128, 45);

  ctx.font = 'bold 16px "UD Digi Kyokasho NP-R", "BIZ UDPGothic", sans-serif';
  ctx.fillStyle = '#86efac';
  ctx.fillText('新鮮野菜・くだもの ¥100', 128, 90);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.isSharedResource = true;
  cachedProduceTex = texture;
  return texture;
}

export interface SupermarketOptions {
  includeRoad?: boolean;
  includeLandscaping?: boolean;
  scale?: number;
  palette?: string | SupermarketPalette;
  interiorDiorama?: boolean;
}

/**
 * Builds an authentic 3D Japanese Supermarket (hwg5_u19_12)
 * Standard 12.0m × 12.0m Lot (2U × 2U) within strict 12.0m height envelope
 */
export function buildSupermarketMesh(options: SupermarketOptions = {}): THREE.Group {
  const { includeRoad = true, scale = 1.0, palette, interiorDiorama = true } = options;
  const pal = resolveSupermarketPalette(palette);

  const group = new THREE.Group();
  group.name = 'Supermarket_hwg5_u19_12';

  // Materials
  const wallMat = new THREE.MeshStandardMaterial({
    color: pal.wallHex,
    map: getHorizontalSidingTexture(),
    roughness: 0.55,
  });
  const orangeTrimMat = new THREE.MeshStandardMaterial({ color: pal.primaryHex, roughness: 0.45 });
  const greenBandMat = new THREE.MeshStandardMaterial({ color: pal.secondaryHex, roughness: 0.45 });
  const foundationMat = new THREE.MeshStandardMaterial({ color: 0xd8dde6, roughness: 0.85 });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9 });
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 });
  const whiteLineMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.95 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    roughness: 0.1,
    metalness: 0.2,
    transparent: true,
    opacity: 0.68,
  });
  const clearGlassMat = getClearShowcaseGlassMaterial();

  const lotSize = 12.0;

  // 1. PROPERTY BASE
  const lawnGeo = new THREE.BoxGeometry(lotSize, 0.15, 9.0);
  const lawn = new THREE.Mesh(lawnGeo, grassMat);
  lawn.position.set(0, 0.075, -1.5);
  lawn.receiveShadow = true;
  group.add(lawn);

  // Extended commercial apron covering z = 2.4..4.5
  const plazaGeo = new THREE.BoxGeometry(lotSize, 0.152, 2.1);
  const plaza = new THREE.Mesh(plazaGeo, foundationMat);
  plaza.position.set(0, 0.076, 3.45);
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

  // 2. MAIN STORE BUILDING (Footprint: 10.4m wide, 6.6m deep, 6.2m roof)
  const marketGroup = new THREE.Group();
  marketGroup.position.set(0, 0.15, -0.6);

  const bW = 10.4;
  const bD = 6.6;
  const bH = 6.2;

  if (interiorDiorama) {
    const carvedShell = buildCarvedBuildingShell({
      width: bW,
      height: bH,
      depth: bD,
      baseY: 0,
      recessDepth: 2.60,
      cavities: [{ centerX: 0, width: 9.6, bottomY: 0, topY: 3.20 }],
      wallMat,
    });
    marketGroup.add(carvedShell);
  } else {
    const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(bW, bH, bD), wallMat);
    bodyMesh.position.y = bH / 2;
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    marketGroup.add(bodyMesh);
  }

  // Orange & Green Parapet Fascia Header Band + Facade Trim Band
  const fasciaOrange = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.16, 0.48, bD + 0.16), orangeTrimMat);
  fasciaOrange.position.y = bH - 0.24;
  const fasciaGreen = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.16, 0.26, bD + 0.16), greenBandMat);
  fasciaGreen.position.y = bH + 0.13;
  const midTrim = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.08, 0.14, bD + 0.08), orangeTrimMat);
  midTrim.position.y = 3.85;
  marketGroup.add(fasciaOrange, fasciaGreen, midTrim);

  // Open Rooftop Safety Railing
  const roofRail = buildPerimeterRailing(bW - 0.2, bD - 0.2, 0.55, chromeMat, 1.8);
  roofRail.position.set(0, bH + 0.26, 0);
  marketGroup.add(roofRail);

  // 360° Side & Rear Clerestory Windows
  addWrapAroundWindows({
    targetGroup: marketGroup,
    bW,
    bD,
    floorHeights: [4.2],
    winW: 1.35,
    winH: 0.85,
    sideCols: 3,
    backCols: 5,
    glassMat,
    frameMat: orangeTrimMat,
  });

  // Illuminated Interior Grocery Aisles & Sale Banners behind Clear Glass
  if (interiorDiorama) {
    const marketDiorama = buildInteriorDioramaBox({
      width: 9.52,
      height: 3.16,
      depth: 2.54,
      theme: 'MARKET_AISLES',
      accentColor: pal.primaryHex,
    });
    marketDiorama.position.set(0, 0.01, bD / 2 - 0.03);
    marketGroup.add(marketDiorama);
  } else {
    const interiorTex = createGroceryInteriorTexture();
    const interiorMat = new THREE.MeshStandardMaterial({
      map: interiorTex,
      emissive: 0xffffff,
      emissiveMap: interiorTex,
      emissiveIntensity: 0.55,
      roughness: 0.5,
    });
    const interiorBackdrop = new THREE.Mesh(new THREE.PlaneGeometry(bW - 0.8, 3.0), interiorMat);
    interiorBackdrop.position.set(0, 1.6, bD / 2 + 0.015);
    marketGroup.add(interiorBackdrop);
  }

  // Full-Width Clear Glass Storefront, Supported Canopy & Framed Sliding Doors
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(bW - 0.4, 3.2, 0.04), clearGlassMat);
  frontGlass.userData.skipWindowEnhance = true;
  frontGlass.userData.keepTransparentGlass = true;
  frontGlass.position.set(0, 1.6, bD / 2 + 0.03);
  const frontCanopy = new THREE.Mesh(new THREE.BoxGeometry(bW, 0.18, 1.25), greenBandMat);
  frontCanopy.position.set(0, 3.35, bD / 2 + 0.6);
  frontCanopy.castShadow = true;
  marketGroup.add(frontGlass, frontCanopy);

  [-4.6, 4.6].forEach((cx) => {
    const col = buildFlutedColumn({
      radius: 0.075,
      height: 3.3,
      color: 0xe2e8f0,
      baseColor: 0x334155,
    });
    col.position.set(cx, 0, bD / 2 + 1.08);
    marketGroup.add(col);
  });

  // Covered Outdoor Shopping Cart Corral on right apron (open tubular rails)
  const corralGroup = new THREE.Group();
  corralGroup.position.set(4.1, 0, bD / 2 + 0.55);
  [[-0.68, -0.43], [0.68, -0.43], [-0.68, 0.43], [0.68, 0.43]].forEach(([px, pz]) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.02, 6), chromeMat);
    post.position.set(px, 0.51, pz);
    corralGroup.add(post);
  });
  [-0.68, 0.68].forEach((rx) => {
    [0.38, 0.76].forEach((ry) => {
      const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.88), chromeMat);
      sideRail.position.set(rx, ry, 0);
      corralGroup.add(sideRail);
    });
  });
  const rearRail = new THREE.Mesh(new THREE.BoxGeometry(1.40, 0.04, 0.04), chromeMat);
  rearRail.position.set(0, 0.76, -0.43);
  corralGroup.add(rearRail);
  const corralRoof = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.06, 1.05), greenBandMat);
  corralRoof.position.set(0, 1.05, 0);
  corralGroup.add(corralRoof);
  marketGroup.add(corralGroup);

  const marketPilasters = buildCornerPilastersAndWainscot({
    width: bW,
    depth: bD,
    height: bH,
    wainscotHeight: 0.85,
    pilasterColor: 0x334155,
    wainscotColor: 0x475569,
    capColor: 0xe2e8f0,
    frontOpenWidth: bW - 0.3,
  });
  marketGroup.add(marketPilasters);

  marketGroup.add(buildAshlarQuoinStack({
    width: bW,
    depth: bD,
    height: bH,
    quoinColor: 0x334155,
    plinthColor: 0x475569,
    frontOpenWidth: bW - 0.6,
  }));
  marketGroup.add(buildDentilCornice({
    width: bW + 0.24,
    depth: bD + 0.24,
    y: bH,
    color: pal.secondaryHex,
  }));

  const sideBracket = buildProjectingBladeBracket({
    armLength: 0.56,
    signWidth: 0.44,
    signHeight: 0.72,
    bracketColor: 0x1e293b,
    signColor: 0xffffff,
    accentColor: 0x16a34a,
    side: 'LEFT',
  });
  sideBracket.rotation.y = Math.PI / 2;
  sideBracket.position.set(-bW / 2, 2.85, bD * 0.25);
  marketGroup.add(sideBracket);

  const recessedDoors = buildRecessedEntrance({
    width: 2.7,
    height: 2.4,
    depth: 0.42,
    frameColor: 0x1e293b,
    doorColor: 0x334155,
    thresholdColor: 0x94a3b8,
    glassMat: clearGlassMat,
    isSliding: true,
    openBack: interiorDiorama,
  });
  recessedDoors.position.set(0, 0, bD / 2);
  marketGroup.add(recessedDoors);

  // Prominent "SUPERMARKET" Header Signboard
  const signTexture = createSupermarketSignTexture(pal);
  const signMat = new THREE.MeshStandardMaterial({
    map: signTexture,
    emissive: 0xffffff,
    emissiveMap: signTexture,
    emissiveIntensity: 0.4,
    roughness: 0.4,
  });
  const signMesh = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.95, 0.15), [
    orangeTrimMat, orangeTrimMat, orangeTrimMat, orangeTrimMat, signMat, orangeTrimMat
  ]);
  signMesh.position.set(0, 5.1, bD / 2 + 0.15);
  marketGroup.add(signMesh);

  // 3. ROOFTOP BILLBOARD PYLON TOWER WITH STEEL CROSS-BRACING (detail1 at X = 3.2m, Y = 8.5m, Z = 0.5m)
  const towerGroup = new THREE.Group();
  towerGroup.position.set(3.2, bH + 0.26, 0.5);

  const pylonLeg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.8, 8), darkMetalMat);
  pylonLeg1.position.set(-1.2, 1.9, 0);
  const pylonLeg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.8, 8), darkMetalMat);
  pylonLeg2.position.set(1.2, 1.9, 0);
  const brace1 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.9, 6), chromeMat);
  brace1.rotation.z = 0.95;
  brace1.position.set(0, 1.0, 0);
  const brace2 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.9, 6), chromeMat);
  brace2.rotation.z = -0.95;
  brace2.position.set(0, 1.0, 0);
  towerGroup.add(pylonLeg1, pylonLeg2, brace1, brace2);

  const bBoard = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2, 0.22), [
    orangeTrimMat, orangeTrimMat, orangeTrimMat, orangeTrimMat, signMat, signMat
  ]);
  bBoard.position.set(0, 2.8, 0);
  bBoard.castShadow = true;
  towerGroup.add(bBoard);
  marketGroup.add(towerGroup);

  group.add(marketGroup);

  // 4. FORECOURT PROPS (detail2: Cart Bay & Fresh Produce Crates grouped at X = -3.8m..-2.0m, Z = 3.2m)
  // 4a. Shopping Cart Corral Bay with 4 Corner Steel Posts (X = -3.9m, Z = 3.2m)
  const cartBay = new THREE.Group();
  cartBay.position.set(-3.9, 0.15, 3.2);

  const railL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.85, 1.8), chromeMat);
  railL.position.set(-0.65, 0.42, 0);
  const railR = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.85, 1.8), chromeMat);
  railR.position.set(0.65, 0.42, 0);
  const cartCanopy = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.06, 1.9), greenBandMat);
  cartCanopy.position.set(0, 1.65, 0);
  cartBay.add(railL, railR, cartCanopy);

  [-0.65, 0.65].forEach((px) => {
    [-0.85, 0.85].forEach((pz) => {
      const cPost = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.65, 6), darkMetalMat);
      cPost.position.set(px, 0.825, pz);
      cartBay.add(cPost);
    });
  });

  for (let c = 0; c < 4; c++) {
    const cart = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.65, 0.42), chromeMat);
    cart.position.set(0, 0.45, -0.5 + c * 0.35);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.05), orangeTrimMat);
    handle.position.set(0, 0.82, -0.5 + c * 0.35 + 0.2);
    cartBay.add(cart, handle);
  }
  group.add(cartBay);

  // 4b. Fresh Produce Display Crates with 3D Apples, Oranges & Cabbages (X = -2.2m, Z = 3.1m)
  const produceGroup = new THREE.Group();
  produceGroup.position.set(-2.2, 0.15, 3.1);

  const prodTexture = createProduceTexture();
  const prodMat = new THREE.MeshStandardMaterial({ map: prodTexture, roughness: 0.6 });
  const standMesh = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.72, 0.72), prodMat);
  standMesh.position.y = 0.36;
  standMesh.castShadow = true;
  produceGroup.add(standMesh);

  // 3 Wooden Produce Crates on top overflowing with 3D fruit & veggies
  const fruitColors = [0xef4444, 0xf97316, 0x22c55e]; // Red apples, oranges, green cabbages
  [-0.48, 0.0, 0.48].forEach((cx, idx) => {
    const fMat = new THREE.MeshStandardMaterial({ color: fruitColors[idx], roughness: 0.4 });
    for (let fx = -0.12; fx <= 0.12; fx += 0.12) {
      for (let fz = -0.12; fz <= 0.12; fz += 0.12) {
        const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), fMat);
        fruit.position.set(cx + fx, 0.78, fz);
        produceGroup.add(fruit);
      }
    }
  });
  group.add(produceGroup);

  // Colorful "本日特売" Nobori Sale Flags Flanking Entrance
  [-1.65, 1.65].forEach((nx) => {
    const nBase = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.26), darkMetalMat);
    nBase.position.set(nx, 0.24, 3.85);
    const nPole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.85, 6), whiteLineMat);
    nPole.position.set(nx, 1.15, 3.85);
    const nArm = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.42, 6), whiteLineMat);
    nArm.rotation.z = Math.PI / 2;
    nArm.position.set(nx + 0.2, 2.02, 3.85);
    const nFlag = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 1.2), orangeTrimMat);
    nFlag.position.set(nx + 0.2, 1.4, 3.85);
    group.add(nBase, nPole, nArm, nFlag);
  });

  // 5. RIGHT FORECOURT: GASHAPON MACHINES & SOFT-SERVE ICE CREAM STAND
  const gashaGroup = new THREE.Group();
  gashaGroup.position.set(2.4, 0.15, 3.4);

  const capMat1 = new THREE.MeshStandardMaterial({ color: 0xec4899 });
  const capMat2 = new THREE.MeshStandardMaterial({ color: 0x38bdf8 });
  const gashaColors = [0xef4444, 0x3b82f6, 0xfacc15, 0x10b981];
  gashaColors.forEach((color, idx) => {
    const unitGroup = new THREE.Group();
    unitGroup.position.set((idx - 1.5) * 0.36, 0, 0);

    const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.45, 0.32), new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
    baseMesh.position.y = 0.225;
    const globeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.35, 0.3), clearGlassMat);
    globeMesh.position.y = 0.625;
    const cap1 = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), capMat1);
    cap1.position.set(-0.06, 0.55, 0.04);
    const cap2 = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), capMat2);
    cap2.position.set(0.06, 0.58, -0.04);
    const dialMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.04, 8), darkMetalMat);
    dialMesh.rotation.x = Math.PI / 2;
    dialMesh.position.set(0, 0.32, 0.17);

    unitGroup.add(baseMesh, globeMesh, cap1, cap2, dialMesh);
    gashaGroup.add(unitGroup);
  });
  group.add(gashaGroup);

  // Swirled Soft-Serve Ice Cream Stand (X = 3.9m, Z = 3.6m)
  const iceCreamGroup = new THREE.Group();
  iceCreamGroup.position.set(3.9, 0.15, 3.6);

  const standBase = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.35, 12), darkMetalMat);
  standBase.position.y = 0.175;
  const coneGeo = new THREE.ConeGeometry(0.14, 0.32, 12);
  coneGeo.rotateX(Math.PI);
  const coneMesh = new THREE.Mesh(coneGeo, new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.8 }));
  coneMesh.position.y = 0.5;
  const creamGeo = new THREE.SphereGeometry(0.16, 12, 10);
  creamGeo.scale(1.0, 1.4, 1.0);
  const creamMesh = new THREE.Mesh(creamGeo, new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.3 }));
  creamMesh.position.y = 0.78;

  iceCreamGroup.add(standBase, coneMesh, creamMesh);
  group.add(iceCreamGroup);

  if (scale !== 1.0) {
    group.scale.setScalar(scale);
  }

  return group;
}
