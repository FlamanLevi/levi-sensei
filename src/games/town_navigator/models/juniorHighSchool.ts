import * as THREE from 'three';
import {
  getConcretePanelTexture,
  getBrickTileTexture,
  buildPerimeterRailing,
  addWrapAroundWindows,
  getClearShowcaseGlassMaterial,
} from './wallTextures';
import {
  buildRecessedEntrance,
  buildCornerPilastersAndWainscot,
} from './heroFacadeKit';
import {
  buildAshlarQuoinStack,
  buildCarvedBuildingShell,
  buildDentilCornice,
  buildHollowWindowFrame,
  buildInteriorDioramaBox,
  buildMoldedWindowRow,
} from './heroDetailKit';
import { createAspectMatchedSignTexture, createStandardSignTexture, drawFittedText, SIGN_FONT_STACK } from './signCanvasHelper';

export interface JuniorHighSchoolOptions {
  includeRoad?: boolean;
  scale?: number;
  interiorDiorama?: boolean;
}

let cachedJhsClockTex: THREE.CanvasTexture | null = null;
let cachedJhsPlaqueTex: THREE.CanvasTexture | null = null;
let cachedJhsBannerTex: THREE.CanvasTexture | null = null;

/**
 * Procedural texture for Junior High School Clock Face
 */
function createClockTexture(): THREE.CanvasTexture {
  if (cachedJhsClockTex) return cachedJhsClockTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(128, 128, 120, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 10;
  ctx.stroke();

  ctx.fillStyle = '#1e293b';
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6;
    const x = 128 + Math.sin(angle) * 98;
    const y = 128 - Math.cos(angle) * 98;
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hands showing 8:30 (Morning Homeroom time)
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(84, 150);
  ctx.stroke();

  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(128, 225);
  ctx.stroke();

  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(128, 128, 8, 0, Math.PI * 2);
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData.isSharedResource = true;
  cachedJhsClockTex = texture;
  return texture;
}

/**
 * Procedural texture for Gatepost Gold Plaque: "中学校 / JUNIOR HIGH SCHOOL"
 */
function createGatePlaqueTexture(): THREE.CanvasTexture {
  if (cachedJhsPlaqueTex) return cachedJhsPlaqueTex;
  const texture = createStandardSignTexture({
    meshW: 0.52,
    meshH: 0.22,
    bg: '#d97706',
    border: '#78350f',
    title: '緑町中学校',
    titleColor: '#451a03',
    subtitle: 'JUNIOR HIGH SCHOOL',
    subtitleColor: '#451a03',
    heightPx: 140,
  });
  cachedJhsPlaqueTex = texture;
  return texture;
}

/**
 * Procedural texture for Vertical School Club Congratulatory Banner (懸垂幕)
 */
function createClubBannerTexture(): THREE.CanvasTexture {
  if (cachedJhsBannerTex) return cachedJhsBannerTex;
  const texture = createAspectMatchedSignTexture(
    0.95,
    3.8,
    (ctx, W, H) => {
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = Math.max(6, Math.round(W * 0.06));
      ctx.strokeRect(4, 4, W - 8, H - 8);

      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(W * 0.5, H * 0.115, W * 0.27, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawFittedText(ctx, '祝', W * 0.5, H * 0.115, W * 0.45, Math.round(W * 0.30), 900, SIGN_FONT_STACK);

      ctx.fillStyle = '#0f172a';
      const chars = ['全', '国', '大', '会', '出', '場'];
      chars.forEach((ch, idx) => {
        drawFittedText(ctx, ch, W * 0.5, H * (0.265 + idx * 0.113), W * 0.65, Math.round(W * 0.28), 900, SIGN_FONT_STACK);
      });
    },
    512
  );
  cachedJhsBannerTex = texture;
  return texture;
}

/**
 * Builds an authentic 12.0m × 12.0m (2U × 2U) Japanese Junior High School (中学校 - Chūgakkō).
 * Matching MEXT Here We Go 6 Unit 11 p.9 card hwg6_u09_20.
 */
export function buildJuniorHighSchoolMesh(options: JuniorHighSchoolOptions = {}): THREE.Group {
  const { scale = 1.0, interiorDiorama = true } = options;
  const group = new THREE.Group();
  group.name = 'JuniorHighSchool_hwg6_u09_20';

  // Materials
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    map: getConcretePanelTexture(),
    roughness: 0.7,
  });

  const tileAccentMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a8a,
    map: getBrickTileTexture(),
    roughness: 0.5,
  });

  const foundationMat = new THREE.MeshStandardMaterial({ color: 0xd8dde6, roughness: 0.85 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xcfd6e0, roughness: 0.85 });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.75, roughness: 0.3 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    roughness: 0.1,
    metalness: 0.1,
    transparent: true,
    opacity: 0.7,
  });

  const lotSize = 12.0;

  // 1. PROPERTY BASE (12m × 12m)
  const courtGeo = new THREE.BoxGeometry(lotSize, 0.15, 10.5);
  const court = new THREE.Mesh(courtGeo, foundationMat);
  court.position.set(0, 0.075, -0.75);
  court.receiveShadow = true;
  group.add(court);

  // Sidewalk slab in front: 12.0m wide, 1.5m deep (Z in [+4.5, +6.0])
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

  // 2. MAIN 3-STORY SCHOOL BUILDING
  const schoolGroup = new THREE.Group();
  const bW = 10.8;
  const bD = 6.4;
  const bH = 9.0;
  const buildingZ = -2.4;
  schoolGroup.position.set(0, 0.15, buildingZ);

  const baseBand = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.12, 0.3, bD + 0.12), foundationMat);
  baseBand.position.set(0, 0.15, 0);
  baseBand.receiveShadow = true;
  schoolGroup.add(baseBand);

  if (interiorDiorama) {
    const carvedShell = buildCarvedBuildingShell({
      width: bW,
      height: bH - 0.30,
      depth: bD,
      baseY: 0.30,
      recessDepth: 2.10,
      cavities: [
        { centerX: -3.2, width: 2.8, bottomY: 0.92, topY: 2.65 },
        { centerX: 3.2, width: 2.8, bottomY: 0.92, topY: 2.65 },
      ],
      wallMat,
    });
    schoolGroup.add(carvedShell);
  } else {
    const bodyGeo = new THREE.BoxGeometry(bW, bH - 0.3, bD);
    const body = new THREE.Mesh(bodyGeo, wallMat);
    body.position.set(0, (bH + 0.3) / 2, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    schoolGroup.add(body);
  }

  const fasciaGeo = new THREE.BoxGeometry(bW + 0.25, 0.42, bD + 0.25);
  const fascia = new THREE.Mesh(fasciaGeo, tileAccentMat);
  fascia.position.set(0, bH + 0.21, 0);
  fascia.castShadow = true;
  schoolGroup.add(fascia);

  // Open Rooftop Safety Railing (solar panels provided by buildPerimeterRailing)
  const roofRail = buildPerimeterRailing(bW - 0.2, bD - 0.2, 0.72, steelMat, 1.8);
  roofRail.position.set(0, bH + 0.42, 0);
  schoolGroup.add(roofRail);

  // 360° Side & Rear Classroom Windows
  addWrapAroundWindows({
    targetGroup: schoolGroup,
    bW,
    bD,
    floorHeights: [1.65, 4.75, 7.85],
    winW: 1.15,
    winH: 1.35,
    sideCols: 3,
    backCols: 5,
    glassMat,
    frameMat: darkMetalMat,
  });

  [3.2, 6.3].forEach((yFloor) => {
    const fBand = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.08, 0.18, bD + 0.08), tileAccentMat);
    fBand.position.set(0, yFloor, 0);
    schoolGroup.add(fBand);
  });

  // Ribbon Windows on 3 Floors (Front Face: +Z, skip 1F bays when open interior dioramas are active)
  [1.65, 4.75, 7.85].forEach((yWin) => {
    [-4.0, -2.4, -0.8, 0.8, 2.4, 4.0].forEach((wx) => {
      if (yWin < 2.2 && (interiorDiorama || Math.abs(wx) < 1.5)) return;
      const winGeo = new THREE.BoxGeometry(1.3, 1.4, 0.05);
      const win = new THREE.Mesh(winGeo, glassMat);
      win.position.set(wx, yWin, bD / 2 + 0.02);
      const frameGeo = new THREE.BoxGeometry(1.38, 1.48, 0.04);
      const frame = new THREE.Mesh(frameGeo, darkMetalMat);
      frame.position.set(wx, yWin, bD / 2 + 0.01);
      schoolGroup.add(frame, win);
    });
  });

  // Vertical Congratulatory School Club Banner (懸垂幕: "祝 全国大会出場") with Roller Brackets
  const clubBannerMat = new THREE.MeshStandardMaterial({ map: createClubBannerTexture(), roughness: 0.4 });
  const clubBanner = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 3.8), clubBannerMat);
  clubBanner.position.set(4.8, 5.4, bD / 2 + 0.09);
  schoolGroup.add(clubBanner);
  [7.32, 3.48].forEach((by) => {
    const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.08, 8), steelMat);
    roller.rotation.z = Math.PI / 2;
    roller.position.set(4.8, by, bD / 2 + 0.09);
    schoolGroup.add(roller);
  });

  // 3. CENTRAL ROOFTOP CLOCK TOWER (detail1: Reaches 11.6m <= 12.0m)
  const towerW = 2.4;
  const towerH = 2.1;
  const towerY = bH + 0.42 + towerH / 2;
  const towerGeo = new THREE.BoxGeometry(towerW, towerH, 1.8);
  const tower = new THREE.Mesh(towerGeo, wallMat);
  tower.position.set(0, towerY, bD / 2 - 0.9);
  tower.castShadow = true;
  schoolGroup.add(tower);

  const towerCoping = new THREE.Mesh(new THREE.BoxGeometry(towerW + 0.16, 0.12, 1.96), tileAccentMat);
  towerCoping.position.set(0, bH + 0.42 + towerH + 0.06, bD / 2 - 0.9);
  schoolGroup.add(towerCoping);

  const clockTex = createClockTexture();
  const clockMat = new THREE.MeshStandardMaterial({
    map: clockTex,
    emissive: 0xffffff,
    emissiveMap: clockTex,
    emissiveIntensity: 0.35,
    roughness: 0.3,
  });
  const clockMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), clockMat);
  clockMesh.position.set(0, towerY, bD / 2 + 0.02);
  const clockBezel = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.045, 8, 24), steelMat);
  clockBezel.position.set(0, towerY, bD / 2 + 0.03);
  schoolGroup.add(clockMesh, clockBezel);

  // Twin Rooftop PA Speaker Horns atop Clock Tower
  const paPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.48, 8), steelMat);
  paPole.position.set(0, bH + 0.42 + towerH + 0.36, bD / 2 - 0.9);
  schoolGroup.add(paPole);
  [-1, 1].forEach((dir) => {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 8), foundationMat);
    horn.rotation.z = dir * -Math.PI / 2;
    horn.position.set(dir * 0.12, bH + 0.42 + towerH + 0.54, bD / 2 - 0.9);
    schoolGroup.add(horn);
  });

  // 4. GROUND FLOOR ENTRANCE & CANOPY (昇降口 - Shōkōguchi)
  const canopyW = 3.6;
  const canopyD = 1.4;
  const canopyGeo = new THREE.BoxGeometry(canopyW, 0.18, canopyD);
  const canopy = new THREE.Mesh(canopyGeo, tileAccentMat);
  canopy.position.set(0, 3.05, bD / 2 + canopyD / 2);
  canopy.castShadow = true;
  schoolGroup.add(canopy);

  const canopySign = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.28, 0.06), darkMetalMat);
  canopySign.position.set(0, 3.24, bD / 2 + canopyD - 0.03);
  schoolGroup.add(canopySign);

  [-canopyW / 2 + 0.2, canopyW / 2 - 0.2].forEach((px) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.9, 12), darkMetalMat);
    post.position.set(px, 1.45, bD / 2 + canopyD - 0.2);
    post.castShadow = true;
    schoolGroup.add(post);
  });

  const jhsPilasters = buildCornerPilastersAndWainscot({
    width: bW,
    depth: bD,
    height: bH,
    wainscotHeight: interiorDiorama ? 0.82 : 0.90,
    pilasterColor: 0x334155,
    wainscotColor: 0x475569,
    capColor: 0xe2e8f0,
    frontOpenWidth: canopyW,
  });
  schoolGroup.add(jhsPilasters);

  schoolGroup.add(buildAshlarQuoinStack({
    width: bW,
    depth: bD,
    height: bH,
    quoinColor: 0x334155,
    plinthColor: 0x475569,
    frontOpenWidth: canopyW + 0.4,
  }));
  schoolGroup.add(buildDentilCornice({ width: bW + 0.12, depth: bD + 0.12, y: bH, color: 0x334155 }));
  [4.75, 7.85].forEach((wy) => {
    schoolGroup.add(buildMoldedWindowRow({
      xs: [-4.0, -2.4, -0.8, 0.8, 2.4, 4.0],
      y: wy,
      z: bD / 2,
      winW: 1.3,
      winH: 1.4,
      frameColor: 0x1e293b,
      sillColor: 0xcbd5e1,
    }));
  });

  if (interiorDiorama) {
    [
      { dx: -3.2, theme: 'JHS_SCIENCE_LAB' as const },
      { dx: 3.2, theme: 'JHS_TROPHY_HALL' as const },
    ].forEach(({ dx, theme }) => {
      const lobbyDiorama = buildInteriorDioramaBox({
        width: 2.72,
        height: 1.70,
        depth: 2.04,
        theme,
        accentColor: 0x2563eb,
      });
      lobbyDiorama.position.set(dx, 0.93, bD / 2 - 0.03);
      schoolGroup.add(lobbyDiorama);

      const bayFrame = buildHollowWindowFrame({
        width: 2.84,
        height: 1.76,
        frameColor: 0x1e293b,
        sillColor: 0xcbd5e1,
        mullionsX: 1,
        transomY: 0.44,
        includeGlass: true,
      });
      bayFrame.position.set(dx, 1.79, bD / 2);
      schoolGroup.add(bayFrame);
    });
  }

  const jhsDoors = buildRecessedEntrance({
    width: canopyW - 0.6,
    height: 2.3,
    depth: 0.42,
    frameColor: 0x1e293b,
    doorColor: 0x334155,
    thresholdColor: 0x94a3b8,
    isSliding: true,
  });
  jhsDoors.position.set(0, 0, bD / 2);
  schoolGroup.add(jhsDoors);

  group.add(schoolGroup);

  // Paved Entrance Walkway Strip from Gate to Shōkōguchi
  const walkway = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.156, 3.6), concreteMat);
  walkway.position.set(0, 0.078, 2.45);
  group.add(walkway);

  // 5. FRONT GATEPOSTS, OPEN CRISS-CROSS ACCORDION GATE & PERIMETER FENCE (detail2 at X = -2.4m, Z = 4.2m)
  const gateX = 2.4;
  const gateZ = 4.2;

  [-gateX, gateX].forEach((gx, idx) => {
    const postGeo = new THREE.BoxGeometry(0.7, 2.2, 0.7);
    const post = new THREE.Mesh(postGeo, concreteMat);
    post.position.set(gx, 0.15 + 1.1, gateZ);
    post.castShadow = true;
    group.add(post);

    const capGeo = new THREE.ConeGeometry(0.55, 0.35, 4);
    capGeo.rotateY(Math.PI / 4);
    const cap = new THREE.Mesh(capGeo, concreteMat);
    cap.position.set(gx, 0.15 + 2.2 + 0.175, gateZ);
    group.add(cap);

    if (idx === 0) {
      const plaqueTex = createGatePlaqueTexture();
      const plaqueMat = new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.3 });
      const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.22), plaqueMat);
      plaque.position.set(gx, 0.15 + 1.45, gateZ + 0.36);
      group.add(plaque);
    }
  });

  // Flanking Perimeter Fence (X = ±2.75..±6.0)
  [-1, 1].forEach((dir) => {
    const fWall = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.55, 0.16), concreteMat);
    fWall.position.set(dir * 4.37, 0.425, gateZ);
    const fTop = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.04, 0.04), steelMat);
    fTop.position.set(dir * 4.37, 1.25, gateZ);
    group.add(fWall, fTop);
    for (let i = 0; i < 6; i++) {
      const fBar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.70, 6), steelMat);
      fBar.position.set(dir * (2.95 + i * 0.56), 0.90, gateZ);
      group.add(fBar);
    }
  });

  // Open Retractable Steel Accordion Gate (伸縮門扉)
  const gateTopRail = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 0.06), steelMat);
  gateTopRail.position.set(1.25, 1.28, gateZ);
  const gateBotRail = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 0.06), steelMat);
  gateBotRail.position.set(1.25, 0.22, gateZ);
  group.add(gateTopRail, gateBotRail);
  for (let g = 0; g < 5; g++) {
    const gx = 0.65 + g * 0.30;
    const vBar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.04, 6), steelMat);
    vBar.position.set(gx, 0.75, gateZ);
    group.add(vBar);
  }

  // Courtyard Kadan Planter Beds & Shrubs
  const kadanWallMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.8 });
  const shrubMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 });
  [-3.4, 3.4].forEach((kx) => {
    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.24, 0.55), kadanWallMat);
    bed.position.set(kx, 0.27, 3.55);
    const shrub = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.22, 0.40), shrubMat);
    shrub.position.set(kx, 0.45, 3.55);
    group.add(bed, shrub);
  });

  // 6. COURTYARD AMENITIES (Sculpted Student Bicycle Shelters & Club Banner)
  const bikeShelter = new THREE.Group();
  bikeShelter.position.set(-4.2, 0.15, 2.2);

  const bRoof = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.05, 1.8), darkMetalMat);
  bRoof.position.set(0, 1.9, 0);
  bikeShelter.add(bRoof);

  [-1.0, 1.0].forEach((bx) => {
    const bPost = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.85, 8), darkMetalMat);
    bPost.position.set(bx, 0.925, -0.7);
    bikeShelter.add(bPost);
  });

  const wheelGeo = new THREE.TorusGeometry(0.20, 0.02, 8, 14);
  wheelGeo.rotateY(Math.PI / 2);
  [-0.65, 0.0, 0.65].forEach((bx) => {
    const wf = new THREE.Mesh(wheelGeo, darkMetalMat);
    wf.position.set(bx, 0.22, 0.35);
    const wr = new THREE.Mesh(wheelGeo, darkMetalMat);
    wr.position.set(bx, 0.22, -0.35);
    const downTube = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.52, 6), steelMat);
    downTube.rotation.x = 0.65;
    downTube.position.set(bx, 0.36, 0.08);
    const seatTube = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.46, 6), steelMat);
    seatTube.position.set(bx, 0.44, -0.14);
    const hBar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 6), darkMetalMat);
    hBar.rotation.z = Math.PI / 2;
    hBar.position.set(bx, 0.62, 0.26);
    bikeShelter.add(wf, wr, downTube, seatTube, hBar);
  });
  group.add(bikeShelter);

  // Vertical Club Activity Flagpole on East Courtyard
  const bannerGroup = new THREE.Group();
  bannerGroup.position.set(4.2, 0.15, 2.2);

  const bannerPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 4.2, 8), steelMat);
  bannerPole.position.set(0, 2.1, 0);
  bannerGroup.add(bannerPole);

  const bannerFabricMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.6 });
  const bannerFabric = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.6, 0.02), bannerFabricMat);
  bannerFabric.position.set(0.4, 2.5, 0);
  bannerGroup.add(bannerFabric);

  group.add(bannerGroup);

  if (scale !== 1.0) {
    group.scale.setScalar(scale);
  }

  return group;
}
