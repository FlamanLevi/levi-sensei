import * as THREE from 'three';
import { createStandardSignTexture } from './signCanvasHelper';
import { getConcretePanelTexture, addWrapAroundWindows, getClearShowcaseGlassMaterial } from './wallTextures';
import {
  buildRecessedEntrance,
  buildCornerPilastersAndWainscot,
  buildProjectingBladeBracket,
} from './heroFacadeKit';
import {
  buildAshlarQuoinStack,
  buildDentilCornice,
  buildFlutedColumn,
  buildHollowWindowFrame,
} from './heroDetailKit';

let cachedGymSignTex: THREE.CanvasTexture | null = null;
let cachedBasketballCourtTex: THREE.CanvasTexture | null = null;

/**
 * Procedural texture for Gymnasium Header Sign
 */
function createGymSignTexture(): THREE.CanvasTexture {
  if (cachedGymSignTex) return cachedGymSignTex;
  cachedGymSignTex = createStandardSignTexture({
    meshW: 4.8,
    meshH: 0.85,
    bg: '#1e3a8a',
    border: '#f59e0b',
    title: 'GYMNASIUM',
    titleColor: '#ffffff',
    subtitle: '体育館 (GYM)',
    subtitleColor: '#fed7aa',
    drawEmblem: (ctx, cx, cy, r) => {
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = Math.max(3, Math.round(r * 0.12));
      ctx.stroke();
    },
  });
  return cachedGymSignTex;
}

/**
 * Procedural texture for Polished Maple Basketball Court Floor with Regulation Lines
 */
function createBasketballCourtTexture(): THREE.CanvasTexture {
  if (cachedBasketballCourtTex) return cachedBasketballCourtTex;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Maple hardwood planks
  ctx.fillStyle = '#d97706';
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = 'rgba(180, 83, 9, 0.35)';
  for (let r = 0; r < 32; r++) {
    ctx.fillRect(0, r * 8, 512, 3);
  }

  // Painted orange keys (Left & Right)
  ctx.fillStyle = '#ea580c';
  ctx.fillRect(16, 82, 86, 92);
  ctx.fillRect(410, 82, 86, 92);

  // White court lines
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.strokeRect(16, 16, 480, 224);

  // Half-court line & Center circle
  ctx.beginPath();
  ctx.moveTo(256, 16);
  ctx.lineTo(256, 240);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(256, 128, 36, 0, Math.PI * 2);
  ctx.stroke();

  // 3-Point Arcs
  ctx.beginPath();
  ctx.arc(40, 128, 88, -Math.PI / 2.2, Math.PI / 2.2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(472, 128, 88, Math.PI - Math.PI / 2.2, Math.PI + Math.PI / 2.2);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.isSharedResource = true;
  cachedBasketballCourtTex = texture;
  return texture;
}

/**
 * Builds a regulation Basketball Hoop (Backboard, Orange Rim & Net)
 */
function buildBasketballHoop(): THREE.Group {
  const hoop = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
  const boardMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
  const rimOrangeMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.3 });
  const netMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });

  const stanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 2.85, 8), postMat);
  stanchion.position.set(0, 1.425, -0.45);
  const boom = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 0.55), postMat);
  boom.position.set(0, 2.75, -0.2);

  const backboard = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.92, 0.05), boardMat);
  backboard.position.set(0, 2.85, 0.08);
  const targetBox = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.36, 0.06), rimOrangeMat);
  targetBox.position.set(0, 2.72, 0.08);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.02, 8, 16), rimOrangeMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, 2.55, 0.32);

  const netBottom = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.012, 6, 12), netMat);
  netBottom.rotation.x = Math.PI / 2;
  netBottom.position.set(0, 2.23, 0.32);

  hoop.add(stanchion, boom, backboard, targetBox, rim, netBottom);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    const cord = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.33, 0.015), netMat);
    cord.position.set(Math.cos(a) * 0.18, 2.39, 0.32 + Math.sin(a) * 0.18);
    cord.rotation.z = Math.cos(a) * 0.22;
    cord.rotation.x = -Math.sin(a) * 0.22;
    hoop.add(cord);
  }
  return hoop;
}

export interface GymOptions {
  includeRoad?: boolean;
  includeLandscaping?: boolean;
  scale?: number;
  interiorDiorama?: boolean;
}

/**
 * Builds an authentic 3D Japanese Community/School Gymnasium (hwg5_u19_16)
 * Standard 12.0m × 12.0m Lot (2U × 2U) within strict 12.0m height envelope
 */
export function buildGymMesh(options: GymOptions = {}): THREE.Group {
  const { includeRoad = true, scale = 1.0, interiorDiorama = true } = options;

  const group = new THREE.Group();
  group.name = 'Gym_hwg5_u19_16';

  // Materials
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    map: getConcretePanelTexture(),
    roughness: 0.7,
  });
  const barrelRoofMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.25 });
  const courtFloorMat = new THREE.MeshStandardMaterial({
    map: createBasketballCourtTexture(),
    roughness: 0.28,
  });
  const interiorWallMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfef08a,
    emissiveIntensity: 0.3,
    roughness: 0.7,
  });
  const foundationMat = new THREE.MeshStandardMaterial({ color: 0xd8dde6, roughness: 0.85 });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9 });
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 });
  const whiteLineMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.95 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 });
  const sportsBlueMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.5 });
  const clerestoryGlassMat = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    roughness: 0.1,
    metalness: 0.15,
    transparent: true,
    opacity: 0.70,
  });
  const foyerGlassMat = getClearShowcaseGlassMaterial();

  const lotSize = 12.0;

  // 1. PROPERTY BASE
  const lawnGeo = new THREE.BoxGeometry(lotSize, 0.15, 9.0);
  const lawn = new THREE.Mesh(lawnGeo, grassMat);
  lawn.position.set(0, 0.075, -1.5);
  lawn.receiveShadow = true;
  group.add(lawn);

  // Extended forecourt apron covering z = 2.4..4.5 (eliminates z = 2.9..3.0 grass gap)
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

  // 2. MAIN GYMNASIUM ARENA WITH OPEN SEE-THROUGH FOYER & BASKETBALL COURT (detail1)
  const gymGroup = new THREE.Group();
  gymGroup.position.set(0, 0.15, -0.6);

  const bW = 10.4;
  const bD = 7.0;
  const bH = 6.2;

  // Rear & Side Structural Walls
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(bW, bH, 0.35), concreteMat);
  backWall.position.set(0, bH / 2, -bD / 2 + 0.175);
  backWall.castShadow = true;
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.35, bH, bD), concreteMat);
  leftWall.position.set(-bW / 2 + 0.175, bH / 2, 0);
  leftWall.castShadow = true;
  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.35, bH, bD), concreteMat);
  rightWall.position.set(bW / 2 - 0.175, bH / 2, 0);
  rightWall.castShadow = true;

  // Exterior Concrete Wall Buttress Pilasters
  [-2.2, 0, 2.2].forEach((pz) => {
    [-bW / 2 - 0.06, bW / 2 + 0.06].forEach((px) => {
      const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.18, bH, 0.36), concreteMat);
      pilaster.position.set(px, bH / 2, pz);
      gymGroup.add(pilaster);
    });
  });

  // Front Left & Right Corner Piers + Upper Clerestory Fascia Wall (and solid center when Exterior Only)
  const pierL = new THREE.Mesh(new THREE.BoxGeometry(2.0, 3.8, 0.35), concreteMat);
  pierL.position.set(-bW / 2 + 1.0, 1.9, bD / 2 - 0.175);
  const pierR = new THREE.Mesh(new THREE.BoxGeometry(2.0, 3.8, 0.35), concreteMat);
  pierR.position.set(bW / 2 - 1.0, 1.9, bD / 2 - 0.175);
  const frontUpperWall = new THREE.Mesh(new THREE.BoxGeometry(bW, 2.4, 0.35), concreteMat);
  frontUpperWall.position.set(0, 5.0, bD / 2 - 0.175);
  gymGroup.add(backWall, leftWall, rightWall, pierL, pierR, frontUpperWall);

  if (!interiorDiorama) {
    const frontCenterWall = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.8, 0.35), concreteMat);
    frontCenterWall.position.set(0, 1.9, bD / 2 - 0.175);
    frontCenterWall.castShadow = true;
    frontCenterWall.receiveShadow = true;
    gymGroup.add(frontCenterWall);

    [-2.4, -1.6, 1.6, 2.4].forEach((wx) => {
      const extWin = buildHollowWindowFrame({
        width: 0.72,
        height: 1.55,
        frameColor: 0x1e293b,
        sillColor: 0xcbd5e1,
        includeGlass: true,
      });
      extWin.position.set(wx, 2.05, bD / 2 + 0.01);
      gymGroup.add(extWin);
    });
  } else {
    // Interior Warm Back Backdrop + Raised Stage (舞台) & LED Scoreboard (Visible through clear foyer!)
    const interiorBack = new THREE.Mesh(new THREE.PlaneGeometry(bW - 0.8, bH - 0.4), interiorWallMat);
    interiorBack.position.set(0, bH / 2, -bD / 2 + 0.38);
    gymGroup.add(interiorBack);

    const stageWoodMat = new THREE.MeshStandardMaterial({ color: 0x9a6432, roughness: 0.45 });
    const stageDeck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.72, 1.15), stageWoodMat);
    stageDeck.position.set(0, 0.36, -bD / 2 + 0.95);
    const curtainMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.65 });
    const stageCurtain = new THREE.Mesh(new THREE.BoxGeometry(5.4, 1.35, 0.16), curtainMat);
    stageCurtain.position.set(0, 2.55, -bD / 2 + 0.55);
    const scoreboardBody = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 0.12), darkMetalMat);
    scoreboardBody.position.set(0, 4.15, -bD / 2 + 0.52);
    const scoreGlowMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xf97316, emissiveIntensity: 0.9 });
    const scoreDots = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 0.45), scoreGlowMat);
    scoreDots.position.set(0, 4.15, -bD / 2 + 0.59);
    gymGroup.add(stageDeck, stageCurtain, scoreboardBody, scoreDots);

    // Polished Hardwood Basketball Court Floor & Twin Regulation Hoops (protected from auto-paver!)
    const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(bW - 0.7, 0.08, bD - 0.7), courtFloorMat);
    floorMesh.userData.noAutoPaver = true;
    floorMesh.position.set(0, 0.04, 0);
    floorMesh.receiveShadow = true;
    gymGroup.add(floorMesh);

    const hoopWest = buildBasketballHoop();
    hoopWest.position.set(-3.9, 0.08, -0.2);
    hoopWest.rotation.y = Math.PI / 2;
    const hoopEast = buildBasketballHoop();
    hoopEast.position.set(3.9, 0.08, -0.2);
    hoopEast.rotation.y = -Math.PI / 2;
    gymGroup.add(hoopWest, hoopEast);

    // 3 Ceiling Steel Trusses (y=5.65) & 6 High-Bay LED Fixtures (emissiveIntensity: 1.1)
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfef9c3,
      emissiveIntensity: 1.1,
      roughness: 0.2,
    });
    [-1.6, 0, 1.6].forEach((tz) => {
      const trussBeam = new THREE.Mesh(new THREE.BoxGeometry(bW - 0.8, 0.14, 0.14), darkMetalMat);
      trussBeam.position.set(0, 5.65, tz);
      gymGroup.add(trussBeam);
      [-2.6, 2.6].forEach((lx) => {
        const housing = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.08, 0.35), darkMetalMat);
        housing.position.set(lx, 5.52, tz);
        const ledPanel = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.28), ledMat);
        ledPanel.rotation.x = Math.PI / 2;
        ledPanel.position.set(lx, 5.47, tz);
        gymGroup.add(housing, ledPanel);
      });
    });

    // Sideline Bleachers flanking stage
    [-3.75, 3.75].forEach((bx) => {
      [0, 1, 2].forEach((tier) => {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.10, 0.32), stageWoodMat);
        plank.position.set(bx, 0.28 + tier * 0.30, -2.55 + tier * 0.34);
        gymGroup.add(plank);
      });
    });

    // Open Ball Cage Rack + Orange Basketballs (right front court)
    const bballMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45 });
    const cageBase = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.05, 0.55), chromeMat);
    cageBase.position.set(2.35, 0.10, bD / 2 - 1.35);
    const cageTop = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.04, 0.55), chromeMat);
    cageTop.position.set(2.35, 0.78, bD / 2 - 1.35);
    gymGroup.add(cageBase, cageTop);
    [[-0.44, -0.24], [0.44, -0.24], [-0.44, 0.24], [0.44, 0.24]].forEach(([px, pz]) => {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.68, 6), chromeMat);
      bar.position.set(2.35 + px, 0.44, bD / 2 - 1.35 + pz);
      gymGroup.add(bar);
    });
    for (let bi = 0; bi < 6; bi++) {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), bballMat);
      ball.position.set(2.08 + (bi % 3) * 0.26, 0.24 + Math.floor(bi / 3) * 0.25, bD / 2 - 1.35);
      gymGroup.add(ball);
    }

    // Stacked Blue & Red Tumbling Mats (left front court)
    const matBlue = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 0.65), sportsBlueMat);
    matBlue.position.set(-2.35, 0.14, bD / 2 - 1.35);
    const matRed = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 0.65), curtainMat);
    matRed.position.set(-2.35, 0.26, bD / 2 - 1.35);
    gymGroup.add(matBlue, matRed);

    // Foyer Trophy Case (tucked along inner left pier)
    const trophyBase = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.88, 0.36), stageWoodMat);
    trophyBase.position.set(-2.82, 0.52, bD / 2 - 0.52);
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.75, roughness: 0.2 });
    gymGroup.add(trophyBase);
    [-0.20, 0, 0.20].forEach((tx) => {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.03, 0.22, 8), goldMat);
      cup.position.set(-2.82 + tx, 1.07, bD / 2 - 0.52);
      gymGroup.add(cup);
    });
  }

  // Curved Barrel Vault Roof + Structural Standing-Seam Ribs, Eaves Gutters & Exhaust Cowls
  const archRadius = bW / 2;
  const barrelGeo = new THREE.CylinderGeometry(archRadius, archRadius, bD + 0.3, 32, 1, false, 0, Math.PI);
  barrelGeo.rotateZ(Math.PI / 2);
  barrelGeo.rotateY(Math.PI / 2);
  const barrelRoof = new THREE.Mesh(barrelGeo, barrelRoofMat);
  barrelRoof.scale.set(1.0, 0.62, 1.0);
  barrelRoof.position.set(0, bH, 0);
  barrelRoof.castShadow = true;
  gymGroup.add(barrelRoof);

  [-3.45, -1.72, 0, 1.72, 3.45].forEach((rz) => {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(archRadius + 0.03, 0.055, 6, 24, Math.PI), darkMetalMat);
    rib.scale.set(1.0, 0.62, 1.0);
    rib.position.set(0, bH, rz);
    gymGroup.add(rib);
  });

  [-bW / 2 - 0.05, bW / 2 + 0.05].forEach((gx) => {
    const gutter = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, bD + 0.3), darkMetalMat);
    gutter.position.set(gx, bH, 0);
    gymGroup.add(gutter);
  });

  [-1.8, 1.8].forEach((cz) => {
    const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.42, 10), chromeMat);
    cowl.position.set(0, bH + archRadius * 0.62 + 0.16, cz);
    gymGroup.add(cowl);
  });

  // 360° Side & Rear Clerestory Windows
  addWrapAroundWindows({
    targetGroup: gymGroup,
    bW,
    bD,
    floorHeights: [4.8],
    winW: 1.25,
    winH: 0.95,
    sideCols: 3,
    backCols: 5,
    glassMat: clerestoryGlassMat,
    frameMat: darkMetalMat,
  });

  // High Sports Clerestory Windows Along Upper Front Facade
  for (let w = 0; w < 6; w++) {
    const wx = -4.0 + w * 1.6;
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 0.05), clerestoryGlassMat);
    win.position.set(wx, 4.8, bD / 2 + 0.02);
    gymGroup.add(win);
  }

  // Wide Clear Glass Foyer Curtain Wall, Aluminum Mullions & Supported Canopy
  if (interiorDiorama) {
    const foyerGlass = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.6, 0.04), foyerGlassMat);
    foyerGlass.userData.skipWindowEnhance = true;
    foyerGlass.userData.keepTransparentGlass = true;
    foyerGlass.position.set(0, 1.8, bD / 2 - 0.05);
    gymGroup.add(foyerGlass);

    [-2.1, -0.7, 0.7, 2.1].forEach((mx) => {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.06, 3.6, 0.08), darkMetalMat);
      mullion.position.set(mx, 1.8, bD / 2 - 0.05);
      gymGroup.add(mullion);
    });
    const doorTransom = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.07, 0.09), darkMetalMat);
    doorTransom.position.set(0, 2.35, bD / 2 - 0.05);
    gymGroup.add(doorTransom);
  }
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.18, 1.5), sportsBlueMat);
  canopy.position.set(0, 3.7, bD / 2 + 0.65);
  canopy.castShadow = true;
  [-3.15, 3.15].forEach((cx) => {
    const col = buildFlutedColumn({
      radius: 0.095,
      height: 3.65,
      color: 0xe2e8f0,
      baseColor: 0x334155,
    });
    col.position.set(cx, 0, bD / 2 + 1.25);
    gymGroup.add(col);
  });
  const gymPilasters = buildCornerPilastersAndWainscot({
    width: bW,
    depth: bD,
    height: bH,
    wainscotHeight: 0.90,
    pilasterColor: 0x334155,
    wainscotColor: 0x475569,
    capColor: 0xe2e8f0,
    frontOpenWidth: 6.4,
  });
  gymGroup.add(gymPilasters);
  gymGroup.add(buildAshlarQuoinStack({
    width: bW,
    depth: bD,
    height: bH,
    quoinColor: 0x334155,
    plinthColor: 0x475569,
    frontOpenWidth: 6.6,
  }));
  gymGroup.add(buildDentilCornice({ width: bW + 0.14, depth: bD + 0.14, y: bH, color: 0x1e3a8a }));

  const gymSideBracket = buildProjectingBladeBracket({
    armLength: 0.56,
    signWidth: 0.44,
    signHeight: 0.72,
    bracketColor: 0x1e293b,
    signColor: 0xffffff,
    accentColor: 0x2563eb,
    side: 'LEFT',
  });
  gymSideBracket.rotation.y = Math.PI / 2;
  gymSideBracket.position.set(-bW / 2, 2.85, bD * 0.25);
  gymGroup.add(gymSideBracket);

  const gymDoors = buildRecessedEntrance({
    width: 2.6,
    height: 2.35,
    depth: 0.38,
    frameColor: 0x1e293b,
    doorColor: 0x334155,
    thresholdColor: 0x94a3b8,
    glassMat: foyerGlassMat,
    isSliding: true,
    openBack: interiorDiorama,
  });
  gymDoors.position.set(0, 0, interiorDiorama ? bD / 2 - 0.04 : bD / 2 + 0.01);
  gymGroup.add(canopy, gymDoors);

  // Prominent Header Signboard: "GYMNASIUM / 体育館"
  const signTexture = createGymSignTexture();
  const signMat = new THREE.MeshStandardMaterial({
    map: signTexture,
    emissive: 0xffffff,
    emissiveMap: signTexture,
    emissiveIntensity: 0.35,
    roughness: 0.4,
  });
  const signMesh = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.85, 0.12), [
    sportsBlueMat, sportsBlueMat, sportsBlueMat, sportsBlueMat, signMat, sportsBlueMat
  ]);
  signMesh.position.set(0, bH + 0.5, bD / 2 + 0.12);
  gymGroup.add(signMesh);

  group.add(gymGroup);

  // 3. FORECOURT PROPS: MULTI-SPOUT DRINKING FOUNTAIN (detail2 at X = -3.0m, Z = 3.2m) & BALL CAGE / BIKE RACK
  const fountainGroup = new THREE.Group();
  fountainGroup.position.set(-3.0, 0.15, 3.2);

  const fBase = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.68, 0.52), concreteMat);
  fBase.position.y = 0.34;
  fBase.castShadow = true;
  const fBack = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.45, 0.10), sportsBlueMat);
  fBack.position.set(0, 0.88, -0.21);
  fountainGroup.add(fBase, fBack);

  [-0.42, 0.0, 0.42].forEach((fx) => {
    const fFaucet = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.24, 8), chromeMat);
    fFaucet.position.set(fx, 0.82, -0.05);
    const spout = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), chromeMat);
    spout.position.set(fx, 0.94, 0.02);
    fountainGroup.add(fFaucet, spout);
  });

  group.add(fountainGroup);

  // Outdoor Bike Rack & Basketball Storage Cage on East Forecourt
  const rackGroup = new THREE.Group();
  rackGroup.position.set(3.4, 0.15, 3.35);
  const rackBase = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.05, 0.55), darkMetalMat);
  rackBase.position.y = 0.025;
  rackGroup.add(rackBase);
  [-0.75, -0.25, 0.25, 0.75].forEach((rx) => {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.02, 6, 12, Math.PI), chromeMat);
    loop.rotation.y = Math.PI / 2;
    loop.position.set(rx, 0.05, 0);
    rackGroup.add(loop);
  });
  group.add(rackGroup);

  if (scale !== 1.0) {
    group.scale.setScalar(scale);
  }

  return group;
}
