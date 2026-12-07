import * as THREE from 'three';
import { createAspectMatchedSignTexture, createStandardSignTexture, drawFittedText } from './signCanvasHelper';
import { getConcretePanelTexture, getBrickTileTexture, getClearShowcaseGlassMaterial, addWrapAroundWindows } from './wallTextures';
import {
  buildCornerPilastersAndWainscot,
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

export interface StationPalette {
  id: string;
  label: string;
  lineCode: string;
  lineNameJa: string;
  lineColorHex: number;
  lineColorCss: string;
  accentHex: number;
  textOnLine: string;
  subTextOnLine: string;
}

export const STATION_PALETTES: Record<string, StationPalette> = {
  den_en_toshi: {
    id: 'den_en_toshi',
    label: 'Den-en-toshi Line (DT)',
    lineCode: 'DT',
    lineNameJa: '田園都市線',
    lineColorHex: 0x00a480,
    lineColorCss: '#00a480',
    accentHex: 0x047857,
    textOnLine: '#ffffff',
    subTextOnLine: '#d1fae5',
  },
  toyoko: {
    id: 'toyoko',
    label: 'Toyoko Line (TY)',
    lineCode: 'TY',
    lineNameJa: '東横線',
    lineColorHex: 0xda0442,
    lineColorCss: '#da0442',
    accentHex: 0x9f1239,
    textOnLine: '#ffffff',
    subTextOnLine: '#ffe4e6',
  },
  oimachi: {
    id: 'oimachi',
    label: 'Oimachi Line (OM)',
    lineCode: 'OM',
    lineNameJa: '大井町線',
    lineColorHex: 0xf18c43,
    lineColorCss: '#ea580c',
    accentHex: 0xc2410c,
    textOnLine: '#ffffff',
    subTextOnLine: '#ffedd5',
  },
  nambu: {
    id: 'nambu',
    label: 'Nambu Line (JN)',
    lineCode: 'JN',
    lineNameJa: '南武線',
    lineColorHex: 0xeab308,
    lineColorCss: '#eab308',
    accentHex: 0x854d0e,
    textOnLine: '#18181b',
    subTextOnLine: '#422006',
  },
  odakyu: {
    id: 'odakyu',
    label: 'Odakyu Line (OH)',
    lineCode: 'OH',
    lineNameJa: '小田急線',
    lineColorHex: 0x0078c8,
    lineColorCss: '#0078c8',
    accentHex: 0x0369a1,
    textOnLine: '#ffffff',
    subTextOnLine: '#e0f2fe',
  },
  keio: {
    id: 'keio',
    label: 'Keio Line (KO)',
    lineCode: 'KO',
    lineNameJa: '京王線',
    lineColorHex: 0xdd0077,
    lineColorCss: '#dd0077',
    accentHex: 0x1e3a8a,
    textOnLine: '#ffffff',
    subTextOnLine: '#fce7f3',
  },
  yamanote: {
    id: 'yamanote',
    label: 'Yamanote Line (JY)',
    lineCode: 'JY',
    lineNameJa: '山手線',
    lineColorHex: 0x80c241,
    lineColorCss: '#65a30d',
    accentHex: 0x3f6212,
    textOnLine: '#ffffff',
    subTextOnLine: '#ecfccb',
  },
  chuo: {
    id: 'chuo',
    label: 'Chuo Line (JC)',
    lineCode: 'JC',
    lineNameJa: '中央線',
    lineColorHex: 0xf15a22,
    lineColorCss: '#ea580c',
    accentHex: 0x9a3412,
    textOnLine: '#ffffff',
    subTextOnLine: '#ffedd5',
  },
  sobu: {
    id: 'sobu',
    label: 'Chuo-Sobu Line (JB)',
    lineCode: 'JB',
    lineNameJa: '総武線',
    lineColorHex: 0xfacc15,
    lineColorCss: '#eab308',
    accentHex: 0x713f12,
    textOnLine: '#18181b',
    subTextOnLine: '#422006',
  },
  ginza: {
    id: 'ginza',
    label: 'Ginza Line (G)',
    lineCode: 'G',
    lineNameJa: '銀座線',
    lineColorHex: 0xff9500,
    lineColorCss: '#f59e0b',
    accentHex: 0xb45309,
    textOnLine: '#18181b',
    subTextOnLine: '#451a03',
  },
  marunouchi: {
    id: 'marunouchi',
    label: 'Marunouchi Line (M)',
    lineCode: 'M',
    lineNameJa: '丸ノ内線',
    lineColorHex: 0xe60012,
    lineColorCss: '#dc2626',
    accentHex: 0x991b1b,
    textOnLine: '#ffffff',
    subTextOnLine: '#fee2e2',
  },
  hanzomon: {
    id: 'hanzomon',
    label: 'Hanzomon Line (Z)',
    lineCode: 'Z',
    lineNameJa: '半蔵門線',
    lineColorHex: 0x8f76d6,
    lineColorCss: '#7c3aed',
    accentHex: 0x5b21b6,
    textOnLine: '#ffffff',
    subTextOnLine: '#ede9fe',
  },
};

export function resolveStationPalette(palette?: string | StationPalette): StationPalette {
  if (!palette) return STATION_PALETTES.odakyu;
  if (typeof palette === 'string') {
    return STATION_PALETTES[palette] ?? STATION_PALETTES.odakyu;
  }
  return palette;
}

const cachedStationSignTexMap = new Map<string, THREE.CanvasTexture>();
let cachedDepartureBoardTex: THREE.CanvasTexture | null = null;
const cachedPlatformSignTexMap = new Map<string, THREE.CanvasTexture>();
let cachedTicketMachineTex: THREE.CanvasTexture | null = null;

/**
 * Procedural texture for Station Nameboard
 */
function createStationSignTexture(pal: StationPalette): THREE.CanvasTexture {
  const existing = cachedStationSignTexMap.get(pal.id);
  if (existing) return existing;
  const texture = createStandardSignTexture({
    meshW: 5.4,
    meshH: 0.88,
    bg: pal.lineColorCss,
    border: pal.textOnLine,
    title: 'TRAIN STATION',
    titleColor: pal.textOnLine,
    subtitle: `緑町駅 • ${pal.lineNameJa}`,
    subtitleColor: pal.subTextOnLine,
    drawEmblem: (ctx, cx, cy, r) => {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pal.lineColorCss;
      ctx.lineWidth = Math.max(4, Math.round(r * 0.16));
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(ctx, pal.lineCode, cx, cy + 1, r * 1.45, Math.round(r * 0.82), 900);
    },
  });
  cachedStationSignTexMap.set(pal.id, texture);
  return texture;
}

/**
 * Procedural texture for JR/Tokyu-Style Platform Hanging Station Name Sign (駅名標)
 */
function createPlatformSignTexture(pal: StationPalette): THREE.CanvasTexture {
  const existing = cachedPlatformSignTexMap.get(pal.id);
  if (existing) return existing;
  const texture = createAspectMatchedSignTexture(2.6, 0.58, (ctx, W, H) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = pal.lineColorCss;
    ctx.fillRect(0, Math.round(H * 0.64), W, Math.round(H * 0.24));

    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    drawFittedText(ctx, `みどりまち [${pal.lineCode}-07]`, W * 0.5, H * 0.34, W - 32, Math.round(H * 0.30), 900);

    ctx.fillStyle = pal.textOnLine;
    drawFittedText(ctx, `◀ SAKURA   MIDORI-MACHI   AOBA ▶`, W * 0.5, H * 0.76, W - 28, Math.round(H * 0.16), 700);
  });
  cachedPlatformSignTexMap.set(pal.id, texture);
  return texture;
}

/**
 * Procedural texture for Ticket Vending Machine Wall (きっぷうりば)
 */
function createTicketMachineTexture(): THREE.CanvasTexture {
  if (cachedTicketMachineTex) return cachedTicketMachineTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#16a34a';
  ctx.fillRect(8, 8, 240, 38);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TICKETS • きっぷ・IC', 128, 33);

  // 2 Touch-Screen Ticket Machines
  [24, 136].forEach((mx, idx) => {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(mx, 56, 96, 184);
    ctx.fillStyle = idx === 0 ? '#0284c7' : '#ec4899';
    ctx.fillRect(mx + 8, 66, 80, 18);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(mx + 12, 92, 72, 54);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(mx + 12, 158, 72, 28);
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.isSharedResource = true;
  cachedTicketMachineTex = texture;
  return texture;
}

/**
 * Procedural texture for Station Departure Board
 */
function createDepartureBoardTexture(): THREE.CanvasTexture {
  if (cachedDepartureBoardTex) return cachedDepartureBoardTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 128);

  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 15px monospace';
  ctx.fillText('DEPARTURES / 発車標', 12, 24);

  ctx.fillStyle = '#22c55e';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('10:15 LOCAL   TRACK 1', 12, 58);
  ctx.fillText('10:28 RAPID   TRACK 2', 12, 88);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.isSharedResource = true;
  cachedDepartureBoardTex = texture;
  return texture;
}

export interface StationOptions {
  includeRoad?: boolean;
  includeLandscaping?: boolean;
  scale?: number;
  palette?: string | StationPalette;
  interiorDiorama?: boolean;
}

/**
 * Builds an authentic 3D Japanese Trackside Commuter Train Station (hwg5_u19_03)
 * 24.0m × 6.0m Lot (4U × 1U) designed to sit on the outer perimeter strip
 * between the ±63m ring road (+Z front) and the ±72.6m inner railway track (-Z back).
 */
export function buildStationMesh(options: StationOptions = {}): THREE.Group {
  const { includeRoad = true, scale = 1.0, palette, interiorDiorama = true } = options;
  const pal = resolveStationPalette(palette);

  const group = new THREE.Group();
  group.name = 'Station_hwg5_u19_03';

  // Materials
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    map: getConcretePanelTexture(),
    roughness: 0.7,
  });
  const tileWallMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    map: getBrickTileTexture(),
    roughness: 0.6,
  });
  const railBlueMat = new THREE.MeshStandardMaterial({ color: pal.lineColorHex, roughness: 0.4 });
  const foundationMat = new THREE.MeshStandardMaterial({ color: 0xd8dde6, roughness: 0.85 });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9 });
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 });
  const whiteLineMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  const tactileYellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 });
  const gateGreenMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.7 });
  const gateFlapRedMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });
  const warmGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfde047,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    roughness: 0.1,
    metalness: 0.2,
    transparent: true,
    opacity: 0.68,
  });
  const clearGlassMat = getClearShowcaseGlassMaterial();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.75 });
  const lockerBlueMat = new THREE.MeshStandardMaterial({ color: pal.accentHex, roughness: 0.45, metalness: 0.25 });

  const lotW = 24.0;
  const lotD = 6.0;

  // 1. PROPERTY BASE (24m × 6m: z in [-3.0, +3.0])
  const baseSlab = new THREE.Mesh(new THREE.BoxGeometry(lotW, 0.15, lotD), foundationMat);
  baseSlab.position.set(0, 0.075, 0);
  baseSlab.receiveShadow = true;
  group.add(baseSlab);

  // Front curb along +Z road edge (z = +3.0)
  const curb = new THREE.Mesh(new THREE.BoxGeometry(lotW, 0.18, 0.12), curbMat);
  curb.position.set(0, 0.09, lotD / 2);
  curb.receiveShadow = true;
  group.add(curb);

  if (includeRoad) {
    const road = new THREE.Mesh(new THREE.BoxGeometry(lotW, 0.02, 1.8), asphaltMat);
    road.position.set(0, 0.01, lotD / 2 + 0.9);
    road.receiveShadow = true;
    group.add(road);

    const roadLine = new THREE.Mesh(new THREE.BoxGeometry(lotW, 0.022, 0.12), whiteLineMat);
    roadLine.position.set(0, 0.012, lotD / 2 + 0.4);
    group.add(roadLine);
  }

  // 2. MAIN TRACKSIDE CONCOURSE BUILDING (17.0m wide × 2.5m deep, z in [-0.6, +1.9])
  const stationGroup = new THREE.Group();
  stationGroup.position.set(0, 0.15, 0);
  group.add(stationGroup);

  const bW = 17.0;
  const bD = 2.5;
  const concourseH = 4.6;
  const concourseCenterZ = 0.65;

  const concourseGroup = new THREE.Group();
  concourseGroup.position.set(0, 0, concourseCenterZ);
  if (interiorDiorama) {
    const concourseShell = buildCarvedBuildingShell({
      width: bW,
      height: concourseH,
      depth: bD,
      baseY: 0,
      recessDepth: 1.85,
      cavities: [{ centerX: 0, width: 6.2, bottomY: 0, topY: 2.65 }],
      wallMat: tileWallMat,
    });
    concourseGroup.add(concourseShell);

    const concourseDiorama = buildInteriorDioramaBox({
      width: 6.12,
      height: 2.60,
      depth: 1.80,
      theme: 'STATION_HALL',
      accentColor: pal.lineColorHex,
    });
    concourseDiorama.position.set(0, 0.01, bD / 2 - 0.03);
    concourseGroup.add(concourseDiorama);

    const concourseWinFrame = buildHollowWindowFrame({
      width: 6.22,
      height: 2.66,
      frameColor: 0x1e293b,
      transomY: 0.92,
      includeGlass: false,
    });
    concourseWinFrame.position.set(0, 1.33, bD / 2);
    concourseGroup.add(concourseWinFrame);
  } else {
    const concourseBody = new THREE.Mesh(new THREE.BoxGeometry(bW, concourseH, bD), tileWallMat);
    concourseBody.position.set(0, concourseH / 2, 0);
    concourseBody.castShadow = true;
    concourseBody.receiveShadow = true;
    concourseGroup.add(concourseBody);
  }

  addWrapAroundWindows({
    targetGroup: concourseGroup,
    bW,
    bD,
    floorHeights: [1.55, 3.35],
    winW: 1.25,
    winH: 1.05,
    sideCols: 1,
    backCols: 6,
    glassMat,
    frameMat: darkMetalMat,
  });
  const stationPilasters = buildCornerPilastersAndWainscot({
    width: bW,
    depth: bD,
    height: concourseH,
    wainscotHeight: 0.90,
    pilasterColor: 0x334155,
    wainscotColor: 0x475569,
    capColor: 0xe2e8f0,
    frontOpenWidth: bW - 0.3,
  });
  concourseGroup.add(stationPilasters);

  concourseGroup.add(buildAshlarQuoinStack({
    width: bW,
    depth: bD,
    height: concourseH,
    quoinColor: 0x334155,
    plinthColor: 0x475569,
    frontOpenWidth: bW - 0.6,
  }));
  concourseGroup.add(buildDentilCornice({
    width: bW + 0.3,
    depth: bD + 0.25,
    y: concourseH,
    color: pal.lineColorHex,
  }));

  const stationSideBracket = buildProjectingBladeBracket({
    armLength: 0.62,
    signWidth: 0.48,
    signHeight: 0.78,
    bracketColor: 0x1e293b,
    signColor: 0xffffff,
    accentColor: pal.lineColorHex,
    side: 'LEFT',
  });
  stationSideBracket.rotation.y = Math.PI / 2;
  stationSideBracket.position.set(-bW / 2, 2.85, 0);
  concourseGroup.add(stationSideBracket);
  stationGroup.add(concourseGroup);

  // Sleek Roof Parapet & Line-Colored Trim Band
  const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.3, 0.28, bD + 0.25), railBlueMat);
  roofTrim.position.set(0, concourseH + 0.14, concourseCenterZ);
  roofTrim.castShadow = true;
  stationGroup.add(roofTrim);

  // Front Entrance Drop-Off Canopy (z in [+1.9, +2.85], y = 3.55m) + Warren Diagonal Steel Truss Braces
  const entranceCanopy = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.16, 1.1), railBlueMat);
  entranceCanopy.position.set(0, 3.55, 2.38);
  entranceCanopy.castShadow = true;
  stationGroup.add(entranceCanopy);

  [-4.8, -3.6, -2.4, -1.2, 1.2, 2.4, 3.6, 4.8].forEach((tx, idx) => {
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.95), chromeMat);
    brace.position.set(tx, 3.43, 2.38);
    brace.rotation.y = idx % 2 === 0 ? 0.55 : -0.55;
    stationGroup.add(brace);
  });

  [-5.4, -2.7, 2.7, 5.4].forEach((px) => {
    const pillar = buildFlutedColumn({
      radius: 0.085,
      height: 3.55,
      color: 0xe2e8f0,
      baseColor: 0x334155,
    });
    pillar.position.set(px, 0, 2.78);
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.85), chromeMat);
    strut.position.set(px, 3.25, 2.38);
    strut.rotation.x = 0.45;
    stationGroup.add(pillar, strut);
  });

  // Under-Canopy Warm Strip Lights
  [-2.6, 2.6].forEach((lx) => {
    const stripLight = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.05, 0.18), warmGlowMat);
    stripLight.position.set(lx, 3.45, 2.35);
    stationGroup.add(stripLight);
  });

  // 3. GROUND-LEVEL TICKET CONCOURSE & IC GATES (at Z = +1.9m front facade)
  const concourseTactile = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.015, 1.15), tactileYellowMat);
  concourseTactile.position.set(0, 0.01, 2.35);
  stationGroup.add(concourseTactile);

  // STATION_HALL diorama & hollow framing are seated cleanly inside the carved concourseGroup cavity above.

  // Illuminated Ticket Vending Machine Kiosk on Left (x = -4.2)
  const ticketMat = new THREE.MeshStandardMaterial({
    map: createTicketMachineTexture(),
    emissive: 0xffffff,
    emissiveMap: createTicketMachineTexture(),
    emissiveIntensity: 0.45,
    roughness: 0.4,
  });
  const ticketKiosk = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.05, 0.35), [
    darkMetalMat, darkMetalMat, darkMetalMat, darkMetalMat, ticketMat, darkMetalMat,
  ]);
  ticketKiosk.position.set(-4.2, 1.025, 1.92);
  stationGroup.add(ticketKiosk);

  // Glass Station-Master Booth (駅員室) on Right of Gates (x = +4.2)
  const boothBase = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.85, 0.9), concreteMat);
  boothBase.position.set(4.2, 0.425, 1.85);
  const boothGlass = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.2, 0.84), clearGlassMat);
  boothGlass.position.set(4.2, 1.45, 1.85);
  const boothRoof = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 1.0), railBlueMat);
  boothRoof.position.set(4.2, 2.11, 1.85);
  const boothDesk = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.16, 0.35), warmGlowMat);
  boothDesk.position.set(4.2, 0.96, 1.85);
  stationGroup.add(boothBase, boothGlass, boothRoof, boothDesk);

  // 6 Electronic IC Card Automatic Ticket Gates (自動改札機)
  [-1.75, -1.05, -0.35, 0.35, 1.05, 1.75].forEach((gx) => {
    const gateStanchion = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.92, 1.1), chromeMat);
    gateStanchion.position.set(gx, 0.46, 1.95);
    const topScanner = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.05, 1.05), darkMetalMat);
    topScanner.position.set(gx, 0.93, 1.95);
    const ledPad = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.24), gateGreenMat);
    ledPad.position.set(gx, 0.95, 2.25);
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.52, 0.03), gateFlapRedMat);
    flap.position.set(gx + 0.20, 0.46, 2.15);
    stationGroup.add(gateStanchion, topScanner, ledPad, flap);
  });

  // Digital Train Departure Screen above Concourse
  const depTexture = createDepartureBoardTexture();
  const depMat = new THREE.MeshStandardMaterial({
    map: depTexture,
    emissive: 0xffffff,
    emissiveMap: depTexture,
    emissiveIntensity: 0.6,
    roughness: 0.3,
  });
  const depMesh = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.78, 0.1), [
    darkMetalMat, darkMetalMat, darkMetalMat, darkMetalMat, depMat, darkMetalMat,
  ]);
  depMesh.position.set(0, 2.95, 1.96);
  stationGroup.add(depMesh);

  // Prominent "TRAIN STATION" Signboard on Concourse Fascia
  const signTexture = createStationSignTexture(pal);
  const signMat = new THREE.MeshStandardMaterial({
    map: signTexture,
    emissive: 0xffffff,
    emissiveMap: signTexture,
    emissiveIntensity: 0.4,
    roughness: 0.4,
  });
  const signMesh = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.88, 0.14), [
    railBlueMat, railBlueMat, railBlueMat, railBlueMat, signMat, railBlueMat,
  ]);
  signMesh.position.set(0, 4.15, 2.02);
  stationGroup.add(signMesh);

  // Station Entrance Round Clock on Left Fascia
  const stClockRim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.1, 20), darkMetalMat);
  stClockRim.rotation.x = Math.PI / 2;
  stClockRim.position.set(-3.55, 4.15, 2.0);
  const stClockFace = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.11, 20), whiteLineMat);
  stClockFace.rotation.x = Math.PI / 2;
  stClockFace.position.set(-3.55, 4.15, 2.01);
  const stHandH = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.03), darkMetalMat);
  stHandH.position.set(-3.55, 4.22, 2.07);
  const stHandM = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.025, 0.03), darkMetalMat);
  stHandM.position.set(-3.48, 4.15, 2.07);
  stationGroup.add(stClockRim, stClockFace, stHandH, stHandM);

  // 4. INTEGRATED 24m TRACKSIDE BOARDING PLATFORM (-Z edge, z in [-2.55, -0.6])
  // Leaves 9cm clearance to the ±71.64m inner commuter train body edge!
  const platH = 0.72; // Top at y = 0.87m (0.15 + 0.72), matching commuter train floor
  const platDeck = new THREE.Mesh(new THREE.BoxGeometry(lotW - 0.4, platH, 1.95), concreteMat);
  platDeck.position.set(0, platH / 2, -1.575);
  platDeck.receiveShadow = true;
  platDeck.castShadow = true;
  stationGroup.add(platDeck);

  // Yellow Tactile Warning Strip along track edge
  const platTactile = new THREE.Mesh(new THREE.BoxGeometry(lotW - 0.6, 0.02, 0.22), tactileYellowMat);
  platTactile.position.set(0, platH + 0.01, -2.35);
  stationGroup.add(platTactile);

  // Platform Safety Screen Posts & Glass Barriers (ホームドア)
  for (let d = 0; d < 10; d++) {
    const dx = -9.9 + d * 2.2;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 0.12), chromeMat);
    post.position.set(dx, platH + 0.5, -2.46);
    const screenGlass = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.88, 0.04), clearGlassMat);
    screenGlass.position.set(dx + 1.0, platH + 0.46, -2.46);
    const screenBand = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.11, 0.05), railBlueMat);
    screenBand.position.set(dx + 1.0, platH + 0.34, -2.46);
    stationGroup.add(post, screenGlass, screenBand);
  }

  // Platform Overhead Canopy & Hanging Ekimeihyo Signs
  const platCanopy = new THREE.Mesh(new THREE.BoxGeometry(lotW - 0.8, 0.14, 1.9), railBlueMat);
  platCanopy.position.set(0, 4.1, -1.55);
  platCanopy.castShadow = true;
  stationGroup.add(platCanopy);

  [-9.5, -4.5, 4.5, 9.5].forEach((cx) => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.4, 0.22), darkMetalMat);
    col.position.set(cx, platH + 1.7, -1.25);
    stationGroup.add(col);
  });

  const platSignTex = createPlatformSignTexture(pal);
  const platSignMat = new THREE.MeshStandardMaterial({
    map: platSignTex,
    emissive: 0xffffff,
    emissiveMap: platSignTex,
    emissiveIntensity: 0.45,
    roughness: 0.35,
  });
  [-5.5, 5.5].forEach((sx) => {
    const platSign = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.58, 0.12), [
      darkMetalMat, darkMetalMat, darkMetalMat, darkMetalMat, platSignMat, platSignMat,
    ]);
    platSign.position.set(sx, 3.35, -1.55);
    stationGroup.add(platSign);
  });

  // 5. STATION FORECOURT WINGS (Left: NewDays Kiosk & Lockers | Right: Taxi Bay & Bench)
  // Blue Coin Lockers tucked beside left concourse wall
  const coinLockers = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.45, 1.1), lockerBlueMat);
  coinLockers.position.set(-8.75, 0.725, 1.15);
  stationGroup.add(coinLockers);

  // Station Kiosk Stall (NewDays style: X = -10.3m, Z = +1.35m)
  const kioskGroup = new THREE.Group();
  kioskGroup.position.set(-10.3, 0, 1.35);

  const kioskBox = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 1.7, 1.1),
    new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.4 })
  );
  kioskBox.position.set(0, 0.85, 0);
  kioskBox.castShadow = true;

  const kioskAwning = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 1.3), tactileYellowMat);
  kioskAwning.position.set(0, 1.75, 0.08);
  const drinksWin = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.72, 0.05), warmGlowMat);
  drinksWin.position.set(0, 1.05, 0.56);
  const kioskCounter = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.06, 0.25), chromeMat);
  kioskCounter.position.set(0, 0.65, 0.62);

  kioskGroup.add(kioskBox, kioskAwning, drinksWin, kioskCounter);
  stationGroup.add(kioskGroup);

  // Ekimae Plaza Bench (X = +8.8m, Z = +2.15m)
  const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.42), woodMat);
  benchSeat.position.set(8.8, 0.44, 2.15);
  [-0.54, 0.54].forEach((bx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.38), darkMetalMat);
    leg.position.set(8.8 + bx, 0.21, 2.15);
    stationGroup.add(leg);
  });
  stationGroup.add(benchSeat);

  // Crown Taxi Stand & Compact Japanese Taxi (X = +10.4m, Z = +1.45m)
  const taxiGroup = new THREE.Group();
  taxiGroup.position.set(10.35, 0, 1.45);

  const taxiPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.8, 8), tactileYellowMat);
  taxiPole.position.set(1.15, 0.9, 0.75);
  const taxiSign = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 16), tactileYellowMat);
  taxiSign.rotation.x = Math.PI / 2;
  taxiSign.position.set(1.15, 1.7, 0.75);
  const taxiSignInner = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 16), railBlueMat);
  taxiSignInner.rotation.x = Math.PI / 2;
  taxiSignInner.position.set(1.15, 1.7, 0.75);
  taxiGroup.add(taxiPole, taxiSign, taxiSignInner);

  const taxiBlackMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.28, metalness: 0.2 });
  const taxiBody = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.52, 0.92), taxiBlackMat);
  taxiBody.position.set(0, 0.38, 0);
  taxiBody.castShadow = true;

  const taxiCabin = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.44, 0.84), taxiBlackMat);
  taxiCabin.position.set(-0.05, 0.82, 0);
  const taxiGlass = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.34, 0.86), clearGlassMat);
  taxiGlass.position.set(-0.05, 0.82, 0);
  const taxiLantern = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.16), warmGlowMat);
  taxiLantern.position.set(-0.05, 1.11, 0);

  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
  [
    [-0.52, 0.18, -0.46],
    [+0.52, 0.18, -0.46],
    [-0.52, 0.18, +0.46],
    [+0.52, 0.18, +0.46],
  ].forEach(([wx, wy, wz]) => {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.09, 12), wheelMat);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(wx, wy, wz);
    taxiGroup.add(wheel);
  });

  taxiGroup.add(taxiBody, taxiCabin, taxiGlass, taxiLantern);
  stationGroup.add(taxiGroup);

  if (scale !== 1.0) {
    group.scale.setScalar(scale);
  }

  return group;
}
