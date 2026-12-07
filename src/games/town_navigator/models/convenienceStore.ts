import * as THREE from 'three';
import {
  getHorizontalSidingTexture,
  addWrapAroundWindows,
  buildPerimeterRailing,
  getClearShowcaseGlassMaterial,
  buildOutdoorAcUnit,
} from './wallTextures';
import { createAspectMatchedSignTexture, drawFittedText, SIGN_FONT_STACK } from './signCanvasHelper';
import {
  buildCornerPilastersAndWainscot,
  buildProjectingBladeBracket,
} from './heroFacadeKit';
import {
  buildAshlarQuoinStack,
  buildCarvedBuildingShell,
  buildInteriorDioramaBox,
} from './heroDetailKit';

export interface ConvenienceStorePalette {
  id: string;
  label: string;
  /** Primary top fascia & side stripe */
  topStripe: string;
  /** Optional middle stripe (e.g. 7-Eleven tri-stripe) */
  midStripe?: string;
  /** Bottom fascia & side stripe */
  bottomStripe: string;
  /** Background of fascia header */
  fasciaBg: string;
  /** Main text & 24-hour badge color */
  badgeBg: string;
  badgeText: string;
  titleColor: string;
  subtitleColor: string;
  /** Building wall tint */
  wallHex: number;
  /** Pylon accent & nobori colors */
  pylonTop: string;
  pylonMid: string;
  noboriOuter: string;
  noboriHeader: string;
  posterA: number;
  posterB: number;
}

export const CONVENIENCE_STORE_PALETTES: Record<string, ConvenienceStorePalette> = {
  familymart: {
    id: 'familymart',
    label: 'FamilyMart Style',
    topStripe: '#0284c7',
    bottomStripe: '#16a34a',
    fasciaBg: '#ffffff',
    badgeBg: '#0284c7',
    badgeText: '#ffffff',
    titleColor: '#0f172a',
    subtitleColor: '#0284c7',
    wallHex: 0xf1f5f9,
    pylonTop: '#0284c7',
    pylonMid: '#16a34a',
    noboriOuter: '#0284c7',
    noboriHeader: '#16a34a',
    posterA: 0x0284c7,
    posterB: 0x16a34a,
  },
  seven_eleven: {
    id: 'seven_eleven',
    label: '7-Eleven Style',
    topStripe: '#f97316',
    midStripe: '#15803d',
    bottomStripe: '#dc2626',
    fasciaBg: '#ffffff',
    badgeBg: '#15803d',
    badgeText: '#ffffff',
    titleColor: '#14532d',
    subtitleColor: '#ea580c',
    wallHex: 0xf8fafc,
    pylonTop: '#f97316',
    pylonMid: '#15803d',
    noboriOuter: '#f97316',
    noboriHeader: '#dc2626',
    posterA: 0xf97316,
    posterB: 0x15803d,
  },
  lawson: {
    id: 'lawson',
    label: 'Lawson Style',
    topStripe: '#0068b7',
    midStripe: '#e0f2fe',
    bottomStripe: '#e11d48',
    fasciaBg: '#0068b7',
    badgeBg: '#ffffff',
    badgeText: '#0068b7',
    titleColor: '#ffffff',
    subtitleColor: '#bae6fd',
    wallHex: 0xf1f5f9,
    pylonTop: '#0068b7',
    pylonMid: '#0284c7',
    noboriOuter: '#0068b7',
    noboriHeader: '#e11d48',
    posterA: 0x0068b7,
    posterB: 0xe11d48,
  },
  ministop: {
    id: 'ministop',
    label: 'Ministop Style',
    topStripe: '#1d4ed8',
    bottomStripe: '#facc15',
    fasciaBg: '#ffffff',
    badgeBg: '#1d4ed8',
    badgeText: '#facc15',
    titleColor: '#1e3a8a',
    subtitleColor: '#ca8a04',
    wallHex: 0xfefce8,
    pylonTop: '#1d4ed8',
    pylonMid: '#eab308',
    noboriOuter: '#facc15',
    noboriHeader: '#1d4ed8',
    posterA: 0x1d4ed8,
    posterB: 0xfacc15,
  },
  seicomart: {
    id: 'seicomart',
    label: 'Seicomart Style',
    topStripe: '#ea580c',
    bottomStripe: '#fb923c',
    fasciaBg: '#fff7ed',
    badgeBg: '#ea580c',
    badgeText: '#ffffff',
    titleColor: '#9a3412',
    subtitleColor: '#ea580c',
    wallHex: 0xfffbeb,
    pylonTop: '#ea580c',
    pylonMid: '#f97316',
    noboriOuter: '#ea580c',
    noboriHeader: '#9a3412',
    posterA: 0xea580c,
    posterB: 0xfacc15,
  },
  daily_yamazaki: {
    id: 'daily_yamazaki',
    label: 'Daily Yamazaki Style',
    topStripe: '#dc2626',
    bottomStripe: '#facc15',
    fasciaBg: '#ffffff',
    badgeBg: '#dc2626',
    badgeText: '#fef08a',
    titleColor: '#991b1b',
    subtitleColor: '#dc2626',
    wallHex: 0xfef2f2,
    pylonTop: '#dc2626',
    pylonMid: '#eab308',
    noboriOuter: '#dc2626',
    noboriHeader: '#b91c1c',
    posterA: 0xdc2626,
    posterB: 0xfacc15,
  },
  newdays: {
    id: 'newdays',
    label: 'NewDays Style',
    topStripe: '#16a34a',
    bottomStripe: '#84cc16',
    fasciaBg: '#ffffff',
    badgeBg: '#16a34a',
    badgeText: '#ffffff',
    titleColor: '#14532d',
    subtitleColor: '#15803d',
    wallHex: 0xf0fdf4,
    pylonTop: '#16a34a',
    pylonMid: '#65a30d',
    noboriOuter: '#16a34a',
    noboriHeader: '#15803d',
    posterA: 0x16a34a,
    posterB: 0x84cc16,
  },
};

export function resolveConvenienceStorePalette(
  palette?: string | ConvenienceStorePalette
): ConvenienceStorePalette {
  if (!palette) return CONVENIENCE_STORE_PALETTES.familymart;
  if (typeof palette === 'string') {
    return CONVENIENCE_STORE_PALETTES[palette] ?? CONVENIENCE_STORE_PALETTES.familymart;
  }
  return palette;
}

const cachedFasciaTexMap = new Map<string, THREE.CanvasTexture>();
let cachedShelvesTex: THREE.CanvasTexture | null = null;
const cachedBikeSignTexMap = new Map<string, THREE.CanvasTexture>();
const cachedPylonSignTexMap = new Map<string, THREE.CanvasTexture>();
const cachedNoboriTexMap = new Map<string, THREE.CanvasTexture>();

/**
 * Procedural texture for Japanese Convenience Store (Konbini) fascia header sign
 */
function createKonbiniFasciaTexture(pal: ConvenienceStorePalette): THREE.CanvasTexture {
  const existing = cachedFasciaTexMap.get(pal.id);
  if (existing) return existing;
  const texture = createAspectMatchedSignTexture(
    5.08,
    0.54,
    (ctx, W, H) => {
      ctx.fillStyle = pal.fasciaBg;
      ctx.fillRect(0, 0, W, H);

      if (pal.midStripe) {
        ctx.fillStyle = pal.topStripe;
        ctx.fillRect(0, 0, W, Math.round(H * 0.14));
        ctx.fillStyle = pal.midStripe;
        ctx.fillRect(0, Math.round(H * 0.14), W, Math.round(H * 0.08));
        ctx.fillStyle = pal.bottomStripe;
        ctx.fillRect(0, Math.round(H * 0.81), W, Math.round(H * 0.19));
      } else {
        ctx.fillStyle = pal.topStripe;
        ctx.fillRect(0, 0, W, Math.round(H * 0.20));
        ctx.fillStyle = pal.bottomStripe;
        ctx.fillRect(0, Math.round(H * 0.80), W, Math.round(H * 0.20));
      }

      const badgeX = Math.round(H * 0.25);
      const badgeW = Math.round(H * 0.62);
      const badgeH = Math.round(H * 0.48);
      const badgeY = Math.round((H - badgeH) * 0.5);
      ctx.fillStyle = pal.badgeBg;
      ctx.beginPath();
      ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 10);
      ctx.fill();

      ctx.fillStyle = pal.badgeText;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(ctx, '24', badgeX + badgeW * 0.5, H * 0.51, badgeW * 0.82, Math.round(H * 0.30), 900, SIGN_FONT_STACK);

      const textX = badgeX + badgeW + Math.round(H * 0.20);
      const badgesAreaW = Math.round(H * 2.55);
      const availTextW = W - textX - badgesAreaW - Math.round(H * 0.2);

      ctx.textAlign = 'left';
      ctx.fillStyle = pal.titleColor;
      drawFittedText(ctx, 'CONVENIENCE STORE', textX, H * 0.44, availTextW, Math.round(H * 0.30), 900, SIGN_FONT_STACK);

      ctx.fillStyle = pal.subtitleColor;
      drawFittedText(ctx, 'コンビニ • 24時間営業', textX, H * 0.69, availTextW, Math.round(H * 0.15), 700, SIGN_FONT_STACK);

      const badgeLabels = ['ATM', 'CAFE', 'Wi-Fi'];
      const pillW = Math.round(H * 0.72);
      const pillH = Math.round(H * 0.36);
      const pillGap = Math.round(H * 0.10);
      const startBx = W - Math.round(H * 0.22) - badgeLabels.length * pillW - (badgeLabels.length - 1) * pillGap;
      badgeLabels.forEach((label, idx) => {
        const px = startBx + idx * (pillW + pillGap);
        const py = Math.round((H - pillH) * 0.5);
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.roundRect(px, py, pillW, pillH, 6);
        ctx.fill();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#334155';
        ctx.textAlign = 'center';
        drawFittedText(ctx, label, px + pillW * 0.5, H * 0.51, pillW * 0.84, Math.round(H * 0.13), 700, SIGN_FONT_STACK);
      });
    },
    128
  );
  cachedFasciaTexMap.set(pal.id, texture);
  return texture;
}

/**
 * Procedural texture for Freestanding Roadside Illuminated Pylon Sign (ポール看板)
 */
function createPylonSignTexture(pal: ConvenienceStorePalette): THREE.CanvasTexture {
  const existing = cachedPylonSignTexMap.get(pal.id);
  if (existing) return existing;
  const texture = createAspectMatchedSignTexture(
    0.52,
    1.15,
    (ctx, W, H) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);

      ctx.fillStyle = pal.pylonTop;
      ctx.fillRect(0, 0, W, Math.round(H * 0.33));
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(ctx, '24', W * 0.5, H * 0.16, W * 0.8, Math.round(W * 0.36), 900, SIGN_FONT_STACK);
      drawFittedText(ctx, 'OPEN', W * 0.5, H * 0.27, W * 0.7, Math.round(W * 0.13), 700, SIGN_FONT_STACK);

      ctx.fillStyle = pal.pylonMid;
      ctx.fillRect(Math.round(W * 0.06), Math.round(H * 0.37), Math.round(W * 0.88), Math.round(H * 0.19));
      ctx.fillStyle = '#ffffff';
      drawFittedText(ctx, 'ATM', W * 0.5, H * 0.44, W * 0.76, Math.round(W * 0.18), 900, SIGN_FONT_STACK);
      drawFittedText(ctx, '銀行・たばこ', W * 0.5, H * 0.52, W * 0.80, Math.round(W * 0.10), 700, SIGN_FONT_STACK);

      ctx.fillStyle = pal.bottomStripe;
      ctx.fillRect(Math.round(W * 0.06), Math.round(H * 0.60), Math.round(W * 0.88), Math.round(H * 0.17));
      ctx.fillStyle = '#ffffff';
      drawFittedText(ctx, '〒 TAX FREE', W * 0.5, H * 0.685, W * 0.80, Math.round(W * 0.13), 800, SIGN_FONT_STACK);

      ctx.fillStyle = '#0f172a';
      drawFittedText(ctx, 'コンビニ', W * 0.5, H * 0.89, W * 0.84, Math.round(W * 0.14), 700, SIGN_FONT_STACK);
    },
    280
  );
  cachedPylonSignTexMap.set(pal.id, texture);
  return texture;
}

/**
 * Procedural texture for store interior shelving & products seen through glass
 */
function createInteriorShelvesTexture(): THREE.CanvasTexture {
  if (cachedShelvesTex) return cachedShelvesTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#fefce8';
  ctx.fillRect(0, 0, 256, 256);

  const shelfY = [35, 95, 155, 215];
  const shelfCols = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4'];

  shelfY.forEach((sy, rIdx) => {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(8, sy + 28, 240, 6);

    const ry = sy + 4;
    for (let c = 0; c < 7; c++) {
      const cx = 18 + c * 32;
      ctx.fillStyle = shelfCols[(c + rIdx) % shelfCols.length];
      ctx.fillRect(cx, ry, 22, 24);

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx + 4, ry + 4, 14, 6);
    }
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.isSharedResource = true;
  cachedShelvesTex = texture;
  return texture;
}

function createBikeParkingSignTexture(pal: ConvenienceStorePalette): THREE.CanvasTexture {
  const existing = cachedBikeSignTexMap.get(pal.id);
  if (existing) return existing;
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 256;
  signCanvas.height = 64;
  const sCtx = signCanvas.getContext('2d')!;
  sCtx.fillStyle = pal.topStripe;
  sCtx.fillRect(0, 0, 256, 64);
  sCtx.strokeStyle = '#ffffff';
  sCtx.lineWidth = 3;
  sCtx.strokeRect(4, 4, 248, 56);
  sCtx.fillStyle = '#ffffff';
  sCtx.textAlign = 'center';
  sCtx.textBaseline = 'middle';
  sCtx.font = 'bold 15px sans-serif';
  sCtx.fillText('BICYCLE PARKING', 128, 22);
  sCtx.font = 'bold 12px "UD Digi Kyokasho NP-R", "BIZ UDPGothic", sans-serif';
  sCtx.fillText('駐輪場', 128, 44);
  const signTexture = new THREE.CanvasTexture(signCanvas);
  signTexture.colorSpace = THREE.SRGBColorSpace;
  signTexture.userData.isSharedResource = true;
  cachedBikeSignTexMap.set(pal.id, signTexture);
  return signTexture;
}

function createNoboriBannerTexture(pal: ConvenienceStorePalette): THREE.CanvasTexture {
  const existing = cachedNoboriTexMap.get(pal.id);
  if (existing) return existing;
  const tex = createAspectMatchedSignTexture(
    0.34,
    1.15,
    (ctx, W, H) => {
      ctx.fillStyle = pal.noboriOuter;
      ctx.fillRect(0, 0, W, H);
      const pad = Math.round(W * 0.09);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(pad, pad, W - pad * 2, H - pad * 2);
      ctx.fillStyle = pal.noboriHeader;
      ctx.fillRect(pad, pad, W - pad * 2, Math.round(H * 0.18));
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(ctx, 'CAFE', W * 0.5, pad + H * 0.09, W * 0.72, Math.round(W * 0.22), 800, SIGN_FONT_STACK);
      ctx.fillStyle = '#0f172a';
      ['お', '弁', '当'].forEach((ch, idx) => {
        drawFittedText(ctx, ch, W * 0.5, H * (0.38 + idx * 0.17), W * 0.7, Math.round(W * 0.34), 800, SIGN_FONT_STACK);
      });
      ctx.fillStyle = pal.bottomStripe;
      drawFittedText(ctx, '24H', W * 0.5, H * 0.88, W * 0.7, Math.round(W * 0.20), 800, SIGN_FONT_STACK);
    },
    220
  );
  cachedNoboriTexMap.set(pal.id, tex);
  return tex;
}

/**
 * Builds a Japanese convenience store bicycle parking rack (駐輪場) with 2 parked bicycles
 */
function buildBikeRack(pal: ConvenienceStorePalette): THREE.Group {
  const rack = new THREE.Group();
  rack.name = 'BikeRack_Churinjo';

  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.8,
    roughness: 0.3,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.5,
    roughness: 0.5,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.9,
  });

  const baseRail = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.04, 0.12), darkMetalMat);
  baseRail.position.y = 0.02;
  rack.add(baseRail);

  const hoopGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.35, 8);
  [-0.45, 0, 0.45].forEach((hx) => {
    const postL = new THREE.Mesh(hoopGeo, metalMat);
    postL.position.set(hx - 0.05, 0.18, 0);
    const postR = new THREE.Mesh(hoopGeo, metalMat);
    postR.position.set(hx + 0.05, 0.18, 0);
    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.10, 8), metalMat);
    topBar.rotation.z = Math.PI / 2;
    topBar.position.set(hx, 0.35, 0);
    rack.add(postL, postR, topBar);
  });

  const wheelGeo = new THREE.TorusGeometry(0.22, 0.02, 8, 20);

  // Build 2 parked commuter bicycles (Blue in center stall, Red in right stall)
  [
    { x: 0, color: 0x0284c7 },
    { x: 0.45, color: 0xef4444 },
  ].forEach(({ x, color }) => {
    const bike = new THREE.Group();
    bike.position.set(x, 0, 0.05);
    const frameColorMat = new THREE.MeshStandardMaterial({ color, roughness: 0.4 });

    const frontWheel = new THREE.Mesh(wheelGeo, tireMat);
    frontWheel.position.set(0, 0.22, 0.36);
    const rearWheel = new THREE.Mesh(wheelGeo, tireMat);
    rearWheel.position.set(0, 0.22, -0.36);
    bike.add(frontWheel, rearWheel);

    const frameGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.45, 8);
    const frameBar1 = new THREE.Mesh(frameGeo, frameColorMat);
    frameBar1.rotation.x = 0.6;
    frameBar1.position.set(0, 0.32, 0.16);
    const frameBar2 = new THREE.Mesh(frameGeo, frameColorMat);
    frameBar2.rotation.x = -0.55;
    frameBar2.position.set(0, 0.34, -0.16);
    const topTube = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 8), frameColorMat);
    topTube.rotation.x = Math.PI / 2;
    topTube.position.set(0, 0.46, 0);
    bike.add(frameBar1, frameBar2, topTube);

    const seatPost = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 8), metalMat);
    seatPost.position.set(0, 0.46, -0.16);
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.035, 0.18), darkMetalMat);
    saddle.position.set(0, 0.58, -0.16);
    bike.add(seatPost, saddle);

    const handleStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 8), metalMat);
    handleStem.position.set(0, 0.54, 0.32);
    const hBar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 8), metalMat);
    hBar.rotation.z = Math.PI / 2;
    hBar.position.set(0, 0.66, 0.32);
    const basket = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.18), metalMat);
    basket.position.set(0, 0.52, 0.44);
    bike.add(handleStem, hBar, basket);

    rack.add(bike);
  });

  const signGeo = new THREE.BoxGeometry(0.55, 0.14, 0.02);
  const signMat = new THREE.MeshStandardMaterial({
    map: createBikeParkingSignTexture(pal),
    roughness: 0.4,
  });
  const signMesh = new THREE.Mesh(signGeo, signMat);
  signMesh.position.set(0, 0.52, 0);
  rack.add(signMesh);

  return rack;
}

export interface ConvenienceStoreOptions {
  includeRoad?: boolean;
  includeLandscaping?: boolean;
  scale?: number;
  palette?: string | ConvenienceStorePalette;
  interiorDiorama?: boolean;
}

/**
 * Builds an authentic, low-poly 3D Japanese Convenience Store (Konbini) matching hwg5_u19_24
 */
export function buildConvenienceStoreMesh(options: ConvenienceStoreOptions = {}): THREE.Group {
  const { includeRoad = true, includeLandscaping = true, scale = 1.0, palette } = options;
  const pal = resolveConvenienceStorePalette(palette);

  const group = new THREE.Group();
  group.name = 'ConvenienceStore_hwg5_u19_24';

  // Materials
  const wallMat = new THREE.MeshStandardMaterial({
    color: pal.wallHex,
    map: getHorizontalSidingTexture(),
    roughness: 0.6,
  });

  const foundationMat = new THREE.MeshStandardMaterial({
    color: 0xd8dde6,
    roughness: 0.85,
  });

  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.4,
  });

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xa5f3fc,
    roughness: 0.1,
    metalness: 0.1,
    transparent: true,
    opacity: 0.65,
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

  const grassMat = new THREE.MeshStandardMaterial({
    color: 0x65a30d,
    roughness: 0.95,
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

  // 2. MAIN STORE BUILDING
  const storeGroup = new THREE.Group();
  storeGroup.position.set(0, 0.15, -0.6);

  const sW = 5.0;
  const sD = 3.2;
  const sH = 3.5;

  const sBaseGeo = new THREE.BoxGeometry(sW + 0.06, 0.18, sD + 0.06);
  const sBase = new THREE.Mesh(sBaseGeo, foundationMat);
  sBase.position.y = 0.09;
  sBase.receiveShadow = true;
  storeGroup.add(sBase);

  const interiorEnabled = options.interiorDiorama ?? true;
  if (interiorEnabled) {
    const carvedShell = buildCarvedBuildingShell({
      width: sW,
      height: sH - 0.18,
      depth: sD,
      baseY: 0.18,
      recessDepth: 2.10,
      cavities: [{ centerX: 0, width: 4.60, bottomY: 0.18, topY: 2.52 }],
      wallMat,
    });
    storeGroup.add(carvedShell);
  } else {
    const sBodyGeo = new THREE.BoxGeometry(sW, sH - 0.18, sD);
    const sBody = new THREE.Mesh(sBodyGeo, wallMat);
    sBody.position.y = (sH + 0.18) / 2;
    sBody.castShadow = true;
    sBody.receiveShadow = true;
    storeGroup.add(sBody);
  }

  const parapetGeo = new THREE.BoxGeometry(sW + 0.16, 0.22, sD + 0.16);
  const parapet = new THREE.Mesh(parapetGeo, darkMetalMat);
  parapet.position.y = sH + 0.11;
  storeGroup.add(parapet);

  // 3. ILLUMINATED FASCIA HEADER SIGN (Self-illuminating at dusk/night!)
  const fasciaTexture = createKonbiniFasciaTexture(pal);
  const fasciaMat = new THREE.MeshStandardMaterial({
    map: fasciaTexture,
    emissive: 0xffffff,
    emissiveMap: fasciaTexture,
    emissiveIntensity: 0.55,
    roughness: 0.35,
  });

  const fasciaH = 0.58;
  const fasciaD = 0.20;
  const fasciaGeo = new THREE.BoxGeometry(sW + 0.1, fasciaH, fasciaD);
  const fasciaBox = new THREE.Mesh(fasciaGeo, darkMetalMat);
  fasciaBox.position.set(0, sH - 0.05, sD / 2 + fasciaD / 2);
  fasciaBox.castShadow = true;
  storeGroup.add(fasciaBox);

  const signPlaneGeo = new THREE.PlaneGeometry(sW + 0.08, fasciaH - 0.04);
  const signPlane = new THREE.Mesh(signPlaneGeo, fasciaMat);
  signPlane.position.set(0, sH - 0.05, sD / 2 + fasciaD + 0.005);
  storeGroup.add(signPlane);

  // Side-wall wrap-around color bands so the konbini looks authentic from street corners
  const topBandMat = new THREE.MeshStandardMaterial({ color: pal.topStripe, roughness: 0.4 });
  const botBandMat = new THREE.MeshStandardMaterial({ color: pal.bottomStripe, roughness: 0.4 });
  const midBandMat = pal.midStripe
    ? new THREE.MeshStandardMaterial({ color: pal.midStripe, roughness: 0.4 })
    : null;
  [-sW / 2 - 0.02, sW / 2 + 0.02].forEach((sx) => {
    const topBand = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, sD), topBandMat);
    topBand.position.set(sx, sH + 0.12, 0);
    const botBand = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, sD), botBandMat);
    botBand.position.set(sx, sH - 0.22, 0);
    storeGroup.add(topBand, botBand);
    if (midBandMat) {
      const midBand = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, sD), midBandMat);
      midBand.position.set(sx, sH - 0.05, 0);
      storeGroup.add(midBand);
    }
  });

  // Rooftop safety railing & solar equipment
  const roofRail = buildPerimeterRailing(sW - 0.2, sD - 0.2, 0.42, darkMetalMat, 1.5);
  roofRail.position.set(0, sH + 0.22, 0);
  storeGroup.add(roofRail);

  // Side & Rear service windows, rainwater downspouts, utility meter & AC compressors
  addWrapAroundWindows({
    targetGroup: storeGroup,
    bW: sW,
    bD: sD,
    floorHeights: [1.55],
    winW: 0.9,
    winH: 0.85,
    sideCols: 2,
    backCols: 2,
    glassMat,
    frameMat: darkMetalMat,
  });

  // 4. FLOOR-TO-CEILING CLEAR GLASS STOREFRONT & AUTOMATIC DOORS
  const clearGlassMat = getClearShowcaseGlassMaterial();
  const shelfTexture = createInteriorShelvesTexture();
  const shelfMat = new THREE.MeshStandardMaterial({
    map: shelfTexture,
    emissive: 0xffffff,
    emissiveMap: shelfTexture,
    emissiveIntensity: 0.55,
    roughness: 0.5,
  });
  if (interiorEnabled) {
    const diorama = buildInteriorDioramaBox({
      width: 4.54,
      height: 2.30,
      depth: 2.04,
      theme: 'KONBINI',
      accentColor: pal.posterA,
      woodColor: 0x334155,
    });
    diorama.position.set(0, 0.19, sD / 2 - 0.03);
    storeGroup.add(diorama);
  } else {
    const interiorPlaneGeo = new THREE.PlaneGeometry(sW - 0.36, 2.28);
    const interiorPlane = new THREE.Mesh(interiorPlaneGeo, shelfMat);
    interiorPlane.position.set(0, 1.32, sD / 2 + 0.015);
    storeGroup.add(interiorPlane);
  }

  storeGroup.add(
    buildAshlarQuoinStack({
      width: sW,
      depth: sD,
      height: sH,
      quoinColor: 0x334155,
      plinthColor: 0x475569,
      frontOpenWidth: sW - 0.1,
    })
  );

  const frontGlassW = sW - 0.2;
  const frontGlassH = 2.45;
  const numPanes = 4;
  const paneWidth = frontGlassW / numPanes;

  // Split fixed glass panes around the automatic door opening so there is zero double-layer overlap
  const leftFixedW = paneWidth * 2;
  const leftFixedGlass = new THREE.Mesh(new THREE.BoxGeometry(leftFixedW, frontGlassH, 0.02), clearGlassMat);
  leftFixedGlass.userData.skipWindowEnhance = true;
  leftFixedGlass.userData.keepTransparentGlass = true;
  leftFixedGlass.position.set(-frontGlassW / 2 + leftFixedW / 2, frontGlassH / 2 + 0.09, sD / 2 + 0.035);
  storeGroup.add(leftFixedGlass);

  const rightFixedGlass = new THREE.Mesh(new THREE.BoxGeometry(paneWidth, frontGlassH, 0.02), clearGlassMat);
  rightFixedGlass.userData.skipWindowEnhance = true;
  rightFixedGlass.userData.keepTransparentGlass = true;
  rightFixedGlass.position.set(frontGlassW / 2 - paneWidth / 2, frontGlassH / 2 + 0.09, sD / 2 + 0.035);
  storeGroup.add(rightFixedGlass);

  // Low-profile promo decals along bottom sill of left display panes (leaving upper 80% view wide open)
  const posterMatA = new THREE.MeshStandardMaterial({ color: pal.posterA, roughness: 0.45 });
  const posterMatB = new THREE.MeshStandardMaterial({ color: pal.posterB, roughness: 0.45 });
  const posterA = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.48, 0.015), posterMatA);
  posterA.position.set(-frontGlassW / 2 + paneWidth * 0.5, 0.43, sD / 2 + 0.052);
  const posterB = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.48, 0.015), posterMatB);
  posterB.position.set(-frontGlassW / 2 + paneWidth * 1.5, 0.43, sD / 2 + 0.052);
  storeGroup.add(posterA, posterB);

  for (let i = 0; i <= numPanes; i++) {
    const mullGeo = new THREE.BoxGeometry(0.06, frontGlassH, 0.06);
    const mull = new THREE.Mesh(mullGeo, darkMetalMat);
    mull.position.set(-frontGlassW / 2 + i * paneWidth, frontGlassH / 2 + 0.09, sD / 2 + 0.045);
    storeGroup.add(mull);
  }

  // Corner pilasters, street-level wainscot & side projecting blade sign
  const storePilasters = buildCornerPilastersAndWainscot({
    width: sW,
    depth: sD,
    height: sH,
    wainscotHeight: 0.72,
    pilasterColor: 0x334155,
    wainscotColor: 0x475569,
    capColor: 0xcbd5e1,
    frontOpenWidth: sW - 0.15,
  });
  storeGroup.add(storePilasters);

  const sideBracket = buildProjectingBladeBracket({
    armLength: 0.50,
    signWidth: 0.38,
    signHeight: 0.62,
    bracketColor: 0x1e293b,
    signColor: 0xffffff,
    accentColor: pal.posterA,
    side: 'RIGHT',
  });
  sideBracket.rotation.y = -Math.PI / 2;
  sideBracket.position.set(sW / 2, 2.35, sD * 0.25);
  storeGroup.add(sideBracket);

  // Sliding automatic entrance door header, recessed jambs, clear pane & welcome mat
  const doorHeader = new THREE.Mesh(new THREE.BoxGeometry(paneWidth + 0.06, 0.14, 0.22), darkMetalMat);
  doorHeader.position.set(paneWidth / 2, 2.18, sD / 2 + 0.02);
  [-paneWidth / 2, paneWidth / 2].forEach((jx) => {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.12, 0.22), darkMetalMat);
    jamb.position.set(paneWidth / 2 + jx, 1.06, sD / 2 + 0.02);
    storeGroup.add(jamb);
  });
  const doorGlassPane = new THREE.Mesh(new THREE.BoxGeometry(paneWidth - 0.06, 2.05, 0.02), clearGlassMat);
  doorGlassPane.userData.skipWindowEnhance = true;
  doorGlassPane.position.set(paneWidth / 2, 1.12, sD / 2 - 0.04);
  const safetyStripe = new THREE.Mesh(
    new THREE.BoxGeometry(paneWidth - 0.08, 0.04, 0.03),
    new THREE.MeshStandardMaterial({ color: pal.posterA, roughness: 0.3 })
  );
  safetyStripe.position.set(paneWidth / 2, 1.08, sD / 2 - 0.03);
  storeGroup.add(doorHeader, doorGlassPane, safetyStripe);

  const welcomeMat = new THREE.Mesh(
    new THREE.BoxGeometry(paneWidth - 0.08, 0.016, 0.52),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.95 })
  );
  welcomeMat.position.set(paneWidth / 2, 0.008, sD / 2 + 0.30);
  storeGroup.add(welcomeMat);

  const sensorGeo = new THREE.BoxGeometry(0.5, 0.06, 0.06);
  const sensor = new THREE.Mesh(sensorGeo, darkMetalMat);
  sensor.position.set(paneWidth / 2, 2.30, sD / 2 + 0.09);
  storeGroup.add(sensor);

  // Storefront overhang canopy with warm under-canopy strip light
  const overhang = new THREE.Mesh(new THREE.BoxGeometry(sW + 0.1, 0.08, 0.45), darkMetalMat);
  overhang.position.set(0, 2.66, sD / 2 + 0.225);
  const soffitLight = new THREE.Mesh(
    new THREE.BoxGeometry(sW - 0.3, 0.02, 0.08),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfef3c7,
      emissiveIntensity: 0.85,
      roughness: 0.3,
    })
  );
  soffitLight.position.set(0, 2.615, sD / 2 + 0.26);
  storeGroup.add(overhang, soffitLight);

  group.add(storeGroup);

  // 5. STOREFRONT APRON DETAILS (Set back on lot at Z <= 1.4m)
  // 5a. Magazine Stand (X = -1.6m, Z = 1.25m)
  const magRackGroup = new THREE.Group();
  magRackGroup.position.set(-1.6, 0.15, 1.25);

  const rackBaseGeo = new THREE.BoxGeometry(0.75, 0.08, 0.35);
  const rackBase = new THREE.Mesh(rackBaseGeo, darkMetalMat);
  rackBase.position.y = 0.04;
  magRackGroup.add(rackBase);

  const magMats = [0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0x8b5cf6].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 })
  );
  const magGeo = new THREE.BoxGeometry(0.14, 0.22, 0.02);
  const tierGeo = new THREE.BoxGeometry(0.72, 0.28, 0.06);
  for (let t = 0; t < 3; t++) {
    const tier = new THREE.Mesh(tierGeo, darkMetalMat);
    tier.position.set(0, 0.25 + t * 0.28, -0.08 + t * 0.04);
    magRackGroup.add(tier);

    for (let m = 0; m < 4; m++) {
      const mag = new THREE.Mesh(magGeo, magMats[(t * 4 + m) % magMats.length]);
      mag.position.set(-0.25 + m * 0.17, 0.27 + t * 0.28, -0.05 + t * 0.04);
      magRackGroup.add(mag);
    }
  }
  group.add(magRackGroup);

  // 5b. Storefront Stainless-Steel Dual-Slot Recycling Bins beside Magazine Stand
  const binSteelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.6, roughness: 0.35 });
  const binHeaderMats = [
    new THREE.MeshStandardMaterial({ color: pal.topStripe, roughness: 0.4 }),
    new THREE.MeshStandardMaterial({ color: pal.bottomStripe, roughness: 0.4 }),
  ];
  [-2.35, -2.12].forEach((bx, idx) => {
    const sBin = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.56, 0.26), binSteelMat);
    sBin.position.set(bx, 0.43, 1.22);
    sBin.castShadow = true;
    const binTop = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.12, 0.27), binHeaderMats[idx]);
    binTop.position.set(bx, 0.75, 1.22);
    const binSlot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.02), darkMetalMat);
    binSlot.position.set(bx, 0.75, 1.355);
    const binLabel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.015), whiteLineMat);
    binLabel.position.set(bx, 0.50, 1.352);
    group.add(sBin, binTop, binSlot, binLabel);
  });

  // 5c. Bicycle Parking Rack (駐輪場) on right side of apron: X = +1.4m, Z = 1.25m
  const bikeRack = buildBikeRack(pal);
  bikeRack.position.set(1.4, 0.15, 1.25);
  group.add(bikeRack);

  // 5d. Freestanding Illuminated Roadside Pylon Sign (ポール看板) at Left Side of Lot
  const pylonGroup = new THREE.Group();
  pylonGroup.position.set(-2.68, 0.15, 0.85);

  const pylonPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.8, 10), darkMetalMat);
  pylonPole.position.y = 2.4;
  pylonPole.castShadow = true;
  pylonGroup.add(pylonPole);

  const pylonTex = createPylonSignTexture(pal);
  const pylonSignMat = new THREE.MeshStandardMaterial({
    map: pylonTex,
    emissive: 0xffffff,
    emissiveMap: pylonTex,
    emissiveIntensity: 0.65,
    roughness: 0.3,
  });
  const pylonBox = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.15, 0.14), [
    darkMetalMat, darkMetalMat, darkMetalMat, darkMetalMat, pylonSignMat, pylonSignMat,
  ]);
  pylonBox.position.set(0.18, 4.35, 0);
  pylonBox.castShadow = true;
  pylonGroup.add(pylonBox);
  group.add(pylonGroup);

  // 5e. Sculpted Promotional Nobori Flags (のぼり旗) with yokobō arm & water-weight stand
  const noboriTex = createNoboriBannerTexture(pal);
  const noboriMat = new THREE.MeshStandardMaterial({ map: noboriTex, roughness: 0.55 });
  const standBaseMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.6 });
  [
    { x: -2.65, z: 1.35 },
    { x: 2.55, z: 1.35 },
  ].forEach(({ x, z }) => {
    const dir = x < 0 ? 1 : -1;
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.24), standBaseMat);
    stand.position.set(x, 0.22, z);
    const fPole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.85, 6), whiteLineMat);
    fPole.position.set(x, 1.07, z);
    const yokobo = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.36, 6), whiteLineMat);
    yokobo.rotation.z = Math.PI / 2;
    yokobo.position.set(x + dir * 0.18, 1.96, z);
    const fBanner = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.15, 0.015), noboriMat);
    fBanner.position.set(x + dir * 0.18, 1.38, z);
    group.add(stand, fPole, yokobo, fBanner);
  });

  // Safety bollards at storefront apron corners
  const bollardYellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });
  [-2.82, 2.82].forEach((bx) => {
    const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.55, 8), darkMetalMat);
    bollard.position.set(bx, 0.425, 1.42);
    const bBand = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.10, 8), bollardYellowMat);
    bBand.position.set(bx, 0.58, 1.42);
    group.add(bollard, bBand);
  });

  // 6. BACKYARD PERIMETER & ROOFTOP AC CHILLERS
  if (includeLandscaping) {
    const backWallMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.85 });
    const wallH = 1.2;
    const backWallGeo = new THREE.BoxGeometry(lotWidth, wallH, 0.08);
    const backWall = new THREE.Mesh(backWallGeo, backWallMat);
    backWall.position.set(0, 0.15 + wallH / 2, -2.85);
    backWall.receiveShadow = true;
    group.add(backWall);

    // Relocate rooftop AC chillers forward of buildPerimeterRailing's rear solar panel
    const ac1 = buildOutdoorAcUnit();
    ac1.scale.setScalar(1.35);
    ac1.position.set(-1.35, 0.15 + sH + 0.22, 0.25);
    const ac2 = buildOutdoorAcUnit();
    ac2.scale.setScalar(1.35);
    ac2.position.set(1.35, 0.15 + sH + 0.22, 0.25);
    group.add(ac1, ac2);
  }

  if (scale !== 1.0) {
    group.scale.setScalar(scale);
  }

  return group;
}
