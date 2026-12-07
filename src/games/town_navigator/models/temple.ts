import * as THREE from 'three';
import { createStandardSignTexture } from './signCanvasHelper';
import {
  getKawaraTileTexture,
  getIshigakiStoneTexture,
  getStuccoWallTexture,
  getArchitecturalBumpMap,
  buildJapaneseIrimoyaRoof,
} from './wallTextures';
import {
  buildJapaneseEaveBrackets,
  buildSculptedToroLantern,
} from './heroDetailKit';

let cachedTempleSignTex: THREE.CanvasTexture | null = null;

function createTempleSignTexture(): THREE.CanvasTexture {
  if (cachedTempleSignTex) return cachedTempleSignTex;
  cachedTempleSignTex = createStandardSignTexture({
    meshW: 4.2,
    meshH: 0.85,
    bg: '#451a03',
    border: '#facc15',
    title: 'TEMPLE',
    titleColor: '#facc15',
    subtitle: '寺院 / お寺 (BUDDHIST TEMPLE)',
    subtitleColor: '#fef08a',
    drawEmblem: (ctx, cx, cy, r) => {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#451a03';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.58, 0, Math.PI * 2);
      ctx.fill();
    },
  });
  return cachedTempleSignTex;
}

export interface TempleOptions {
  includeRoad?: boolean;
  includeLandscaping?: boolean;
  scale?: number;
}

export function buildTempleMesh(options: TempleOptions = {}): THREE.Group {
  const { includeRoad = true, includeLandscaping = true, scale = 1.0 } = options;

  const group = new THREE.Group();
  group.name = 'Temple_hwg5_u19_20';

  const bumpTex = getArchitecturalBumpMap();

  // Materials
  const timberMat = new THREE.MeshStandardMaterial({ color: 0x582f14, roughness: 0.68 });
  const darkTimberMat = new THREE.MeshStandardMaterial({ color: 0x3f220e, roughness: 0.72 });
  const plasterWallMat = new THREE.MeshStandardMaterial({
    color: 0xfafaf9,
    map: getStuccoWallTexture(),
    bumpMap: bumpTex,
    bumpScale: 0.015,
    roughness: 0.58,
  });
  const roofTileMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    map: getKawaraTileTexture(),
    bumpMap: bumpTex,
    bumpScale: 0.025,
    roughness: 0.45,
  });
  const stonePlinthMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    map: getIshigakiStoneTexture(),
    bumpMap: bumpTex,
    bumpScale: 0.03,
    roughness: 0.85,
  });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.82, roughness: 0.25 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x78350f, metalness: 0.72, roughness: 0.35 });
  const pineNeedleMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 });
  const smokeMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.45 });
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfde047,
    emissiveIntensity: 1.25,
    roughness: 0.2,
  });
  const foundationMat = new THREE.MeshStandardMaterial({ color: 0xd8dde6, roughness: 0.85 });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9 });
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 });
  const whiteLineMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.95 });
  const sandMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.8 });

  const lotSize = 12.0;

  // 1. PROPERTY BASE
  const lawnGeo = new THREE.BoxGeometry(lotSize, 0.15, 9.0);
  const lawn = new THREE.Mesh(lawnGeo, grassMat);
  lawn.position.set(0, 0.075, -1.5);
  lawn.receiveShadow = true;
  group.add(lawn);

  const plazaGeo = new THREE.BoxGeometry(lotSize, 0.152, 1.5);
  const plaza = new THREE.Mesh(plazaGeo, sandMat);
  plaza.position.set(0, 0.076, 3.75);
  plaza.receiveShadow = true;
  group.add(plaza);

  // Flagstone Sandō Walkway from Plaza to Hondō Steps
  const sando = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.025, 2.8), stonePlinthMat);
  sando.position.set(0, 0.16, 2.8);
  sando.receiveShadow = true;
  group.add(sando);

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

  // 2. MAIN TEMPLE SANCTUARY (Hondō / 本堂)
  const hondoGroup = new THREE.Group();
  hondoGroup.position.set(0, 0.15, -1.1);

  const bW = 8.4;
  const bD = 5.8;
  const bH = 4.0;

  const stonePlat = new THREE.Mesh(new THREE.BoxGeometry(bW + 1.0, 0.55, bD + 1.2), stonePlinthMat);
  stonePlat.position.y = 0.275;
  stonePlat.receiveShadow = true;
  hondoGroup.add(stonePlat);

  for (let s = 0; s < 3; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 0.35), foundationMat);
    step.position.set(0, 0.08 + s * 0.16, (bD + 1.2) / 2 + (2 - s) * 0.25);
    hondoGroup.add(step);
  }

  const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(bW, bH, bD), plasterWallMat);
  bodyMesh.position.y = bH / 2 + 0.55;
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  hondoGroup.add(bodyMesh);

  // Buddhist Arched Bell-Shaped Windows (*Katōmado* / 花頭窓) flanking the Sanctuary Doors
  [-2.5, 2.5].forEach((wx) => {
    const kFrame = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.35, 0.10), timberMat);
    kFrame.position.set(wx, 2.45, bD / 2 + 0.02);
    const kArch = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 0.12, 12), lanternGlowMat);
    kArch.rotation.x = Math.PI / 2;
    kArch.position.set(wx, 2.55, bD / 2 + 0.03);
    hondoGroup.add(kFrame, kArch);
  });

  // Side & Rear Timber Columns + Shōji/Kōshi Glowing Lattice Windows
  [-1, 1].forEach((side) => {
    [-bD / 2 + 0.25, 0, bD / 2 - 0.25].forEach((sz) => {
      const sCol = new THREE.Mesh(new THREE.BoxGeometry(0.16, bH, 0.16), timberMat);
      sCol.position.set(side * (bW / 2 + 0.01), bH / 2 + 0.55, sz);
      hondoGroup.add(sCol);
    });
    [-1.4, 1.4].forEach((wz) => {
      const sFrame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.4, 1.25), timberMat);
      sFrame.position.set(side * (bW / 2 + 0.01), 2.55, wz);
      const sWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.28, 1.12), lanternGlowMat);
      sWin.position.set(side * (bW / 2 + 0.02), 2.55, wz);
      hondoGroup.add(sFrame, sWin);
    });
  });
  [-2.4, 0, 2.4].forEach((bx) => {
    const bFrame = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.4, 0.08), timberMat);
    bFrame.position.set(bx, 2.55, -bD / 2 - 0.01);
    const bWin = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.28, 0.06), lanternGlowMat);
    bWin.position.set(bx, 2.55, -bD / 2 - 0.02);
    hondoGroup.add(bFrame, bWin);
  });

  const lowerTimber = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.06, 1.1, bD + 0.06), timberMat);
  lowerTimber.position.y = 0.55 + 0.55;
  const upperBeam = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.1, 0.22, bD + 0.1), timberMat);
  upperBeam.position.y = 0.55 + bH - 0.15;
  hondoGroup.add(lowerTimber, upperBeam);

  // Kumimono Under-Eave Brackets
  [-3.6, -1.4, 1.4, 3.6].forEach((kx) => {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.42), timberMat);
    bracket.position.set(kx, 0.55 + bH - 0.12, bD / 2 + 0.28);
    hondoGroup.add(bracket);
  });

  const engawa = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.8, 0.14, bD + 1.0), timberMat);
  engawa.position.set(0, 0.55 + 0.07, 0.1);
  hondoGroup.add(engawa);

  // Traditional Timber Kōran Balustrade with Centered Entry Gap (Replaces modern buildPerimeterRailing)
  const railY = 0.98;
  [-2.85, 2.85].forEach((rx) => {
    const fRail = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.07, 0.07), timberMat);
    fRail.position.set(rx, railY, (bD + 0.9) / 2 + 0.08);
    hondoGroup.add(fRail);
    [-1.4, 0, 1.4].forEach((px) => {
      const rPost = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.08), timberMat);
      rPost.position.set(rx + px, 0.8, (bD + 0.9) / 2 + 0.08);
      hondoGroup.add(rPost);
    });
  });
  [-1, 1].forEach((side) => {
    const sRail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, bD + 0.9), timberMat);
    sRail.position.set(side * (bW + 0.7) / 2, railY, 0.1);
    hondoGroup.add(sRail);
    [-bD / 2, 0, bD / 2].forEach((pz) => {
      const rPost = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.08), timberMat);
      rPost.position.set(side * (bW + 0.7) / 2, 0.8, pz + 0.1);
      hondoGroup.add(rPost);
    });
  });
  const backRail = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.7, 0.07, 0.07), timberMat);
  backRail.position.set(0, railY, -(bD + 0.9) / 2 + 0.1);
  hondoGroup.add(backRail);

  const hondoRoof = buildJapaneseIrimoyaRoof({
    width: bW + 2.0,
    depth: bD + 2.0,
    height: 3.1,
    roofMat: roofTileMat,
    gableWallMat: plasterWallMat,
    trimMat: timberMat,
    goldMat,
  });
  hondoRoof.position.set(0, 0.55 + bH, 0);
  hondoGroup.add(hondoRoof);

  hondoGroup.add(buildJapaneseEaveBrackets({
    width: bW + 0.8,
    depth: bD + 0.8,
    y: 0.55 + bH - 0.15,
    woodColor: 0x78350f,
    capColor: 0xfacc15,
  }));

  [-3.6, -1.4, 1.4, 3.6].forEach((px) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, bH, 12), timberMat);
    post.position.set(px, bH / 2 + 0.55, bD / 2 + 0.42);
    post.castShadow = true;
    hondoGroup.add(post);
  });

  // Recessed Dark-Wood Paneled Doors + Gold Trim + Saisenbako Offering Box
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.35, 2.8, 0.12), darkTimberMat);
  doorFrame.position.set(0, 1.95, bD / 2 + 0.02);
  const doors = new THREE.Mesh(new THREE.BoxGeometry(2.05, 2.6, 0.08), goldMat);
  doors.position.set(0, 1.9, bD / 2 + 0.05);
  const saisenbako = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.55, 0.65), timberMat);
  saisenbako.position.set(0, 0.92, bD / 2 + 0.35);
  hondoGroup.add(doorFrame, doors, saisenbako);

  const hangingLantern = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.38, 6), lanternGlowMat);
  hangingLantern.position.set(0, 3.65, bD / 2 + 0.42);
  hondoGroup.add(hangingLantern);

  const signTexture = createTempleSignTexture();
  const signMat = new THREE.MeshStandardMaterial({
    map: signTexture,
    emissive: 0xffffff,
    emissiveMap: signTexture,
    emissiveIntensity: 0.35,
    roughness: 0.4,
  });
  const signMesh = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.85, 0.12), [
    timberMat, timberMat, timberMat, timberMat, signMat, timberMat,
  ]);
  signMesh.position.set(0, 4.15, bD / 2 + 0.65);
  hondoGroup.add(signMesh);

  group.add(hondoGroup);

  // 2b. Paired Sculpted Stone Tōrō Lanterns & Hexagonal Bronze Incense Burner (Jōkōro)
  [-1.8, 1.8].forEach((tx) => {
    const toro = buildSculptedToroLantern({ stoneColor: 0x94a3b8, glowColor: 0xfef08a, scale: 1.05 });
    toro.position.set(tx, 0.15, 3.2);
    group.add(toro);
  });

  const jokoroPed = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.42, 6), stonePlinthMat);
  jokoroPed.position.set(0, 0.36, 2.55);
  const jokoroBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.28, 0.32, 6), darkTimberMat);
  jokoroBowl.position.set(0, 0.72, 2.55);
  const jokoroRoof = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.28, 6), darkTimberMat);
  jokoroRoof.position.set(0, 1.08, 2.55);
  group.add(jokoroPed, jokoroBowl, jokoroRoof);

  // 2c. Wooden Ema Wish-Plaque Stand (Shifted clear of left tōrō: X = -2.55m, Z = 2.45m)
  const emaGroup = new THREE.Group();
  emaGroup.position.set(-2.55, 0.15, 2.45);
  [-0.45, 0.45].forEach((ex) => {
    const ePost = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.25, 0.06), timberMat);
    ePost.position.set(ex, 0.625, 0);
    emaGroup.add(ePost);
  });
  const emaRoof = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.36), roofTileMat);
  emaRoof.position.y = 1.28;
  emaGroup.add(emaRoof);
  const emaPlaqueMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.7 });
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.02), emaPlaqueMat);
      plaque.position.set(-0.3 + col * 0.2, 0.72 + row * 0.22, 0);
      emaGroup.add(plaque);
    }
  }
  group.add(emaGroup);

  // 3. BELL TOWER (Shōrō / 鐘楼) on Left Plaza: X = -3.8m, Z = 3.5m
  const bellTower = new THREE.Group();
  bellTower.position.set(-3.8, 0.15, 3.5);

  const bellBase = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.4, 1.7), stonePlinthMat);
  bellBase.position.y = 0.2;
  bellTower.add(bellBase);

  [[-0.65, -0.65], [0.65, -0.65], [-0.65, 0.65], [0.65, 0.65]].forEach(([px, pz]) => {
    const bPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.8, 8), timberMat);
    bPost.position.set(px, 1.8, pz);
    bellTower.add(bPost);
  });

  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 0.75, 16), bronzeMat);
  bell.position.set(0, 1.95, 0);
  bellTower.add(bell);

  const shumoku = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.1, 8), timberMat);
  shumoku.rotation.z = Math.PI / 2;
  shumoku.position.set(0.45, 1.85, 0);
  bellTower.add(shumoku);

  const bRoof = buildJapaneseIrimoyaRoof({
    width: 2.3,
    depth: 2.3,
    height: 1.1,
    roofMat: roofTileMat,
    gableWallMat: plasterWallMat,
    trimMat: timberMat,
    goldMat,
  });
  bRoof.position.set(0, 3.1, 0);
  bellTower.add(bRoof);
  group.add(bellTower);

  // 4. STONE INCENSE BURNER (Jōkōro) with Rising Incense Smoke Wisps on Center-Right Plaza
  const incenseGroup = new THREE.Group();
  incenseGroup.position.set(1.4, 0.15, 3.8);

  const burnerBase = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.28, 0.65, 12), bronzeMat);
  burnerBase.position.y = 0.325;
  incenseGroup.add(burnerBase);

  const burnerCap = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.35, 8), bronzeMat);
  burnerCap.position.y = 0.9;
  incenseGroup.add(burnerCap);

  // Rising aromatic incense smoke puffs
  [
    [0.0, 1.22, 0.0, 0.11],
    [0.05, 1.45, -0.04, 0.14],
    [-0.04, 1.70, 0.03, 0.17],
  ].forEach(([sx, sy, sz, sr]) => {
    const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(sr, 0), smokeMat);
    puff.position.set(sx, sy, sz);
    incenseGroup.add(puff);
  });
  group.add(incenseGroup);

  // 5. STONE JIZŌ STATUES (O-jizō-sama with Red Bibs & Wooden Sotoba Stupa Tablets)
  const jizoGroup = new THREE.Group();
  jizoGroup.position.set(3.8, 0.15, 3.8);

  const jizoStoneMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9 });
  const redBibMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.6 });
  const sotobaMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.75 });

  [-0.45, 0, 0.45].forEach((jx) => {
    const singleJizo = new THREE.Group();
    singleJizo.position.set(jx, 0, 0);

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.15, 0.3), jizoStoneMat);
    base.position.y = 0.075;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.42, 8), jizoStoneMat);
    body.position.y = 0.36;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), jizoStoneMat);
    head.position.set(0, 0.65, 0);

    const bib = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.2, 8, 1, false, 0, Math.PI), redBibMat);
    bib.rotation.x = Math.PI;
    bib.position.set(0, 0.52, 0.06);

    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), redBibMat);
    cap.position.set(0, 0.68, 0);

    // Wooden Sotoba Memorial Slat behind Jizō
    const sotoba = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.85, 0.02), sotobaMat);
    sotoba.position.set(0, 0.45, -0.2);

    singleJizo.add(base, body, head, bib, cap, sotoba);
    jizoGroup.add(singleJizo);
  });
  group.add(jizoGroup);

  // 6. TSUIJIBEI PLASTER-AND-TILE PERIMETER WALL & KUROMATSU BLACK PINE
  [-5.85, 5.85].forEach((wx) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.35, 8.2), plasterWallMat);
    wall.position.set(wx, 0.82, -1.75);
    const coping = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 8.3), roofTileMat);
    coping.position.set(wx, 1.54, -1.75);
    group.add(wall, coping);
  });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(11.7, 1.35, 0.22), plasterWallMat);
  backWall.position.set(0, 0.82, -5.85);
  const backCoping = new THREE.Mesh(new THREE.BoxGeometry(11.9, 0.14, 0.34), roofTileMat);
  backCoping.position.set(0, 1.54, -5.85);
  group.add(backWall, backCoping);

  if (includeLandscaping) {
    const pine = new THREE.Group();
    pine.position.set(4.7, 0.15, -4.4);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 1.8, 8), darkTimberMat);
    trunk.position.y = 0.9;
    trunk.rotation.z = 0.12;
    const pad1 = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 8), pineNeedleMat);
    pad1.scale.set(1.3, 0.55, 1.1);
    pad1.position.set(-0.25, 1.85, 0.1);
    const pad2 = new THREE.Mesh(new THREE.SphereGeometry(0.65, 10, 8), pineNeedleMat);
    pad2.scale.set(1.25, 0.5, 1.1);
    pad2.position.set(0.35, 2.25, -0.1);
    pine.add(trunk, pad1, pad2);
    group.add(pine);
  }

  if (scale !== 1.0) {
    group.scale.setScalar(scale);
  }

  return group;
}
