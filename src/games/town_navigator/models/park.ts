import * as THREE from 'three';
import {
  getSharedTownTreeFoliageMaterial,
  buildSculptedTrunkGeometry,
  buildOrganicLobeCanopyGeometry,
} from '../../../utils/classroomTreeFoliage';
import { createStandardSignTexture } from './signCanvasHelper';
import {
  buildJapaneseEaveBrackets,
  buildWroughtIronWallLamp,
} from './heroDetailKit';

let cachedParkSignTex: THREE.CanvasTexture | null = null;
let cachedParkClockTex: THREE.CanvasTexture | null = null;

function createParkClockTexture(): THREE.CanvasTexture {
  if (cachedParkClockTex) return cachedParkClockTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fefce8';
  ctx.beginPath();
  ctx.arc(64, 64, 60, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 6;
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44);
    ctx.lineTo(64 + Math.cos(a) * 52, 64 + Math.sin(a) * 52);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = i % 3 === 0 ? 4 : 2;
    ctx.stroke();
  }
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(64, 32);
  ctx.stroke();
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(90, 64);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.isSharedResource = true;
  cachedParkClockTex = tex;
  return tex;
}

/**
 * Procedural texture for Park Entrance Sign
 */
function createParkSignTexture(): THREE.CanvasTexture {
  if (cachedParkSignTex) return cachedParkSignTex;
  cachedParkSignTex = createStandardSignTexture({
    meshW: 3.6,
    meshH: 0.85,
    bg: '#15803d',
    border: '#facc15',
    title: 'PARK',
    titleColor: '#ffffff',
    subtitle: 'みどり公園 (CENTRAL PARK)',
    subtitleColor: '#bbf7d0',
    drawEmblem: (ctx, cx, cy, r) => {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.22, r * 0.82, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#78350f';
      ctx.fillRect(cx - r * 0.15, cy + r * 0.42, r * 0.3, r * 0.6);
    },
  });
  return cachedParkSignTex;
}

export interface ParkOptions {
  includeRoad?: boolean;
  includeLandscaping?: boolean;
  scale?: number;
}

/**
 * Builds an authentic 3D Japanese Community Playground Park (hwg5_u19_14)
 * Standard 12.0m × 12.0m Lot (2U × 2U) within strict 12.0m height envelope
 */
export function buildParkMesh(options: ParkOptions = {}): THREE.Group {
  const { includeRoad = true, includeLandscaping = true, scale = 1.0 } = options;

  const group = new THREE.Group();
  group.name = 'Park_hwg5_u19_14';

  // Materials
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.9 });
  const sandMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.85 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.7 });
  const metalBlueMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.4 });
  const metalYellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });
  const metalRedMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.25 });
  const warmGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfde047,
    emissiveIntensity: 1.2,
    roughness: 0.2,
  });
  const foundationMat = new THREE.MeshStandardMaterial({ color: 0xd8dde6, roughness: 0.85 });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.9 });
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 });
  const whiteLineMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });

  const lotSize = 12.0;

  // 1. PROPERTY BASE
  const yardGeo = new THREE.BoxGeometry(lotSize, 0.15, 9.0);
  const yard = new THREE.Mesh(yardGeo, grassMat);
  yard.position.set(0, 0.075, -1.5);
  yard.receiveShadow = true;
  yard.userData.isGrassSurface = true;
  group.add(yard);

  const plazaGeo = new THREE.BoxGeometry(lotSize, 0.152, 1.5);
  const plaza = new THREE.Mesh(plazaGeo, foundationMat);
  plaza.position.set(0, 0.076, 3.75);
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

  // 2. WEST PLAYGROUND ZONE: SLIDE & SWING SET (detail1 at target [-2.5, 1.4, 1.5])
  // 2a. Playground Slide (Suberidai / 滑り台 at X = -3.8m, Z = 0.8m)
  const slideGroup = new THREE.Group();
  slideGroup.position.set(-3.8, 0.15, 0.8);

  const ladderGeo = new THREE.CylinderGeometry(0.04, 0.04, 2.5, 8);
  const ladderL = new THREE.Mesh(ladderGeo, metalBlueMat);
  ladderL.position.set(-0.38, 1.25, -1.0);
  const ladderR = new THREE.Mesh(ladderGeo, metalBlueMat);
  ladderR.position.set(0.38, 1.25, -1.0);
  slideGroup.add(ladderL, ladderR);

  for (let r = 0.35; r <= 2.2; r += 0.38) {
    const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.76, 6), chromeMat);
    rung.rotation.z = Math.PI / 2;
    rung.position.set(0, r, -1.0);
    slideGroup.add(rung);
  }

  const plat = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.08, 0.88), metalRedMat);
  plat.position.set(0, 2.45, -1.0);
  slideGroup.add(plat);

  // Slide Platform Rear Support Posts & Top Safety Rails
  [-0.38, 0.38].forEach((sx) => {
    const sPost = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.5, 8), metalBlueMat);
    sPost.position.set(sx, 1.25, -1.4);
    const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.88, 8), metalRedMat);
    topRail.rotation.x = Math.PI / 2;
    topRail.position.set(sx, 2.95, -1.0);
    const rPost = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 6), metalRedMat);
    rPost.position.set(sx, 2.7, -1.4);
    const fPost = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 6), metalRedMat);
    fPost.position.set(sx, 2.7, -0.58);
    slideGroup.add(sPost, topRail, rPost, fPost);
  });

  // Slanted Yellow Slide Chute with Red Safety Side Rails
  const chute = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 3.2), metalYellowMat);
  chute.rotation.x = 0.68;
  chute.position.set(0, 1.25, 0.35);
  slideGroup.add(chute);

  [-0.36, 0.36].forEach((sx) => {
    const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 3.2), metalRedMat);
    sideRail.rotation.x = 0.68;
    sideRail.position.set(sx, 1.32, 0.35);
    slideGroup.add(sideRail);
  });
  group.add(slideGroup);

  // 2b. Dual A-Frame Swing Set (Buranko / ブランコ right beside slide at X = -1.4m, Z = 1.2m)
  const swingGroup = new THREE.Group();
  swingGroup.position.set(-1.4, 0.15, 1.2);

  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 3.2, 12), metalRedMat);
  beam.rotateZ(Math.PI / 2);
  beam.position.y = 2.65;
  swingGroup.add(beam);

  [-1.5, 1.5].forEach(ax => {
    const leg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.85, 8), metalBlueMat);
    leg1.rotation.x = -0.22;
    leg1.position.set(ax, 1.35, 0.52);
    const leg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.85, 8), metalBlueMat);
    leg2.rotation.x = 0.22;
    leg2.position.set(ax, 1.35, -0.52);
    swingGroup.add(leg1, leg2);
  });

  [-0.65, 0.65].forEach((sx, idx) => {
    const seatPivot = new THREE.Group();
    seatPivot.name = `Park_SwingSeat_${idx}`;
    seatPivot.position.set(sx, 2.65, 0);

    const chain1 = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.95, 6), chromeMat);
    chain1.position.set(-0.20, -1.0, 0);
    const chain2 = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.95, 6), chromeMat);
    chain2.position.set(0.20, -1.0, 0);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.05, 0.24), metalYellowMat);
    seat.position.set(0, -2.0, 0);
    seatPivot.add(chain1, chain2, seat);
    swingGroup.add(seatPivot);
  });
  group.add(swingGroup);

  // 2c. Japanese Steel Climbing Dome / Jungle Gym (*Janguru Jimu*) in rear-west grass
  const gymGroup = new THREE.Group();
  gymGroup.position.set(-3.4, 0.15, -1.8);
  const gymMats = [metalRedMat, metalBlueMat, metalYellowMat];
  for (let lvl = 0; lvl < 2; lvl++) {
    const y = 0.55 + lvl * 0.62;
    const r = 1.05 - lvl * 0.28;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.032, 6, 16), gymMats[lvl]);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    gymGroup.add(ring);
  }
  for (let a = 0; a < 6; a++) {
    const ang = (a / 6) * Math.PI * 2;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.45, 6), gymMats[a % 3]);
    bar.position.set(Math.cos(ang) * 0.72, 0.72, Math.sin(ang) * 0.72);
    bar.rotation.z = Math.cos(ang) * 0.26;
    bar.rotation.x = -Math.sin(ang) * 0.26;
    gymGroup.add(bar);
  }
  group.add(gymGroup);

  // 2d. Curved Sandy Walking Trail Ring & Paved Entrance Connector
  const trail = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.35, 32), sandMat);
  trail.rotation.x = -Math.PI / 2;
  trail.position.set(0, 0.156, -0.6);
  group.add(trail);

  const entryConnector = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.02, 1.5), foundationMat);
  entryConnector.position.set(0, 0.158, 2.95);
  group.add(entryConnector);

  // Seesaw (Shīsō) in Rear-Center Lawn
  const seesawGroup = new THREE.Group();
  seesawGroup.position.set(-0.2, 0.15, -2.3);
  const fulcrum = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 0.42, 8), darkMetalMat);
  fulcrum.position.y = 0.21;
  const plank = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.07, 0.26), metalBlueMat);
  plank.position.y = 0.44;
  plank.rotation.z = 0.14;
  [-0.95, 0.95].forEach((hx) => {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.24, 6), metalYellowMat);
    handle.position.set(hx, 0.56 + hx * 0.14, 0);
    seesawGroup.add(handle);
  });
  seesawGroup.add(fulcrum, plank);
  group.add(seesawGroup);

  // 3. EAST PLAYGROUND ZONE: SANDBOX & BLOOMING SAKURA TREES (detail2 at target [2.5, 1.5, 1.5])
  // 3a. Circular Sandbox (Sunaba / 砂場 at X = +2.4m, Z = 1.4m) with Mini Sandcastle & Bucket
  const sandGroup = new THREE.Group();
  sandGroup.position.set(2.4, 0.15, 1.4);

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.55, 0.24, 24), metalRedMat);
  rim.position.y = 0.12;
  const sandFill = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.42, 0.22, 24), sandMat);
  sandFill.position.y = 0.13;
  const sandCastle = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.28, 8), sandMat);
  sandCastle.position.set(-0.25, 0.32, 0.1);
  const redBucket = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.18, 10), metalRedMat);
  redBucket.position.set(0.35, 0.30, 0.25);
  sandGroup.add(rim, sandFill, sandCastle, redBucket);
  group.add(sandGroup);

  // 3b. Blooming Sculpted Sakura Cherry Blossom Trees framing the Sandbox & Backyard
  if (includeLandscaping) {
    const sharedTreeFoliageMat = getSharedTownTreeFoliageMaterial();
    const sakuraPositions = [
      { x: 3.8, z: -0.6, h: 3.8, r: 1.55 },
      { x: 1.2, z: -2.2, h: 4.1, r: 1.65 },
      { x: -3.2, z: -3.6, h: 3.9, r: 1.50 },
    ];
    sakuraPositions.forEach((sp, idx) => {
      const trunkGeo = buildSculptedTrunkGeometry({
        height: sp.h - 1.15,
        baseRadius: 0.27,
        topRadius: 0.16,
        radialSegments: 7,
        branchCount: 3,
        includeBranches: true,
      });
      const trunk = new THREE.Mesh(trunkGeo, woodMat);
      trunk.position.set(sp.x, 0.15, sp.z);
      trunk.rotation.y = idx * 1.9;
      trunk.castShadow = true;

      const canopyGeo = buildOrganicLobeCanopyGeometry(
        [
          { x: 0.0, y: sp.h - 0.6, z: 0.0, rx: sp.r * 1.05, ry: sp.r * 0.72, rz: sp.r * 1.0, detail: 1, tintShift: 0.96 },
          { x: sp.r * 0.45, y: sp.h - 0.35, z: sp.r * 0.25, rx: sp.r * 0.76, ry: sp.r * 0.56, rz: sp.r * 0.72, detail: 1, tintShift: 1.05 },
          { x: -sp.r * 0.45, y: sp.h - 0.75, z: -sp.r * 0.2, rx: sp.r * 0.72, ry: sp.r * 0.55, rz: sp.r * 0.70, detail: 1, tintShift: 0.99 },
          { x: -0.05, y: sp.h + 0.15, z: 0.1, rx: sp.r * 0.65, ry: sp.r * 0.52, rz: sp.r * 0.65, detail: 1, tintShift: 1.10 },
        ],
        { baseColorHex: 0xf9a8d4, minY: sp.h - 1.5, maxY: sp.h + 1.0, bottomShade: 0.68, topBoost: 1.14, bumpAmp: 0.14 }
      );
      const canopy = new THREE.Mesh(canopyGeo, sharedTreeFoliageMat);
      canopy.position.set(sp.x, 0, sp.z);
      canopy.rotation.y = idx * 1.9;
      canopy.castShadow = true;
      group.add(trunk, canopy);
    });
  }

  // 4. PARK AMENITIES (Benches with 4 Iron Legs, East Pergola w/ Wisteria, Closed Fence, Clock Post, Globe Lamps, Fountain & Overhead Archway Sign)
  [-3.6, 3.6].forEach(bx => {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.45), woodMat);
    bench.position.set(bx, 0.45 + 0.15, 3.6);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.45, 0.06), woodMat);
    back.position.set(bx, 0.7 + 0.15, 3.4);
    [-0.65, 0.65].forEach((lx) => {
      [-0.16, 0.16].forEach((lz) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.06), darkMetalMat);
        leg.position.set(bx + lx, 0.37, 3.6 + lz);
        group.add(leg);
      });
    });
    group.add(bench, back);
  });

  // Shaded Wooden Pergola over East Bench (X = 3.6, Z = 3.6) + Draping Wisteria Vines
  [
    [2.7, 3.1], [4.5, 3.1], [2.7, 4.1], [4.5, 4.1],
  ].forEach(([px, pz]) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.15, 0.12), woodMat);
    post.position.set(px, 1.22, pz);
    group.add(post);
  });
  const pergolaBrackets = buildJapaneseEaveBrackets({
    width: 1.85,
    depth: 1.05,
    y: 2.26,
    woodColor: 0x78350f,
    capColor: 0xfacc15,
    rafterSpacing: 0.55,
  });
  pergolaBrackets.position.set(3.6, 0, 3.6);
  group.add(pergolaBrackets);
  const wisteriaMat = new THREE.MeshStandardMaterial({ color: 0xa855f7, roughness: 0.75 });
  for (let rx = 2.65; rx <= 4.55; rx += 0.36) {
    const rafter = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.25), woodMat);
    rafter.position.set(rx, 2.34, 3.6);
    group.add(rafter);
    const vine = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.42, 6), wisteriaMat);
    vine.rotation.x = Math.PI;
    vine.position.set(rx, 2.12, 3.25 + ((Math.round(rx * 10) % 2) * 0.65));
    group.add(vine);
  }

  // Scalloped Stone Planter Border flanking front entrance path
  [-1.9, 1.9].forEach((px) => {
    for (let i = 0; i < 4; i++) {
      const curbStone = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.18, 8), foundationMat);
      curbStone.position.set(px + (i - 1.5) * 0.26, 0.24, 4.02);
      group.add(curbStone);
    }
  });

  // Closed Perimeter Wooden Park Fence (West, East, North & Front) + Entrance Bollards
  [-5.8, 5.8].forEach((fx) => {
    const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 10.2), woodMat);
    sideRail.position.set(fx, 0.62, -0.75);
    group.add(sideRail);
    for (let fz = -5.8; fz <= 4.3; fz += 2.02) {
      const fPost = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.68, 0.11), woodMat);
      fPost.position.set(fx, 0.49, fz);
      group.add(fPost);
    }
  });
  const northRail = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.08, 0.08), woodMat);
  northRail.position.set(0, 0.62, -5.85);
  group.add(northRail);
  for (let nx = -3.8; nx <= 3.8; nx += 1.9) {
    const nPost = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.68, 0.11), woodMat);
    nPost.position.set(nx, 0.49, -5.85);
    group.add(nPost);
  }
  [-3.5, 3.5].forEach((fx) => {
    const frontRail = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.08, 0.08), woodMat);
    frontRail.position.set(fx, 0.62, 4.35);
    group.add(frontRail);
  });
  [-1.2, 1.2].forEach((bx) => {
    const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.72, 10), woodMat);
    bollard.position.set(bx, 0.51, 4.35);
    group.add(bollard);
  });

  // 3 Warm Vintage Globe Park Lamps with Wrought-Iron Wall Brackets
  [
    [-2.2, 3.4],
    [2.2, 3.4],
    [0.0, -4.6],
  ].forEach(([lx, lz]) => {
    const lPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 2.35, 8), darkMetalMat);
    lPole.position.set(lx, 1.32, lz);
    const wLamp = buildWroughtIronWallLamp({ ironColor: 0x1e293b, glowColor: 0xfef08a });
    wLamp.position.set(lx, 2.35, lz);
    group.add(lPole, wLamp);
  });

  // Classic Japanese Park Clock Post with Crisp CanvasTexture Face (X = 0, Z = -0.8m)
  const clockPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 3.4, 10), darkMetalMat);
  clockPole.position.set(0, 1.85, -0.8);
  const clockRim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.09, 16), darkMetalMat);
  clockRim.rotation.x = Math.PI / 2;
  clockRim.position.set(0, 3.55, -0.8);
  const clockFaceMat = new THREE.MeshStandardMaterial({
    map: createParkClockTexture(),
    emissive: 0xffffff,
    emissiveMap: createParkClockTexture(),
    emissiveIntensity: 0.4,
    roughness: 0.3,
  });
  const clockDial = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.11, 16), [
    darkMetalMat, clockFaceMat, clockFaceMat,
  ]);
  clockDial.rotation.x = Math.PI / 2;
  clockDial.position.set(0, 3.55, -0.8);
  group.add(clockPole, clockRim, clockDial);

  // Park Drinking Fountain (Suidōba: X = -1.6m, Z = 3.6m)
  const fountain = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.68, 0.42), foundationMat);
  fountain.position.set(-1.6, 0.34 + 0.15, 3.6);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.16, 8), chromeMat);
  spout.position.set(-1.6, 0.90, 3.6);
  group.add(fountain, spout);

  // Park Overhead Timber Entrance Archway Sign (Clearance Y >= 2.65m so gate is open!)
  const signTexture = createParkSignTexture();
  const signMat = new THREE.MeshStandardMaterial({
    map: signTexture,
    emissive: 0xffffff,
    emissiveMap: signTexture,
    emissiveIntensity: 0.3,
    roughness: 0.4,
  });
  [-1.9, 1.9].forEach((ax) => {
    const archPost = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.10, 3.25, 10), woodMat);
    archPost.position.set(ax, 1.77, 4.1);
    group.add(archPost);
  });
  const signMesh = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.85, 0.12), [
    woodMat, woodMat, woodMat, woodMat, signMat, signMat,
  ]);
  signMesh.position.set(0, 3.05, 4.1);
  group.add(signMesh);

  // 5. SPRING-RIDER ANIMAL ROCKERS (Duck & Panda)
  const duckGroup = new THREE.Group();
  duckGroup.position.set(-0.45, 0.15, 2.1);
  const spring1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.35, 10), chromeMat);
  spring1.position.y = 0.175;
  const duckBody = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.32, 0.55), metalYellowMat);
  duckBody.position.y = 0.48;
  const duckHead = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), metalYellowMat);
  duckHead.position.set(0, 0.72, 0.22);
  const duckBeak = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 6), metalRedMat);
  duckBeak.rotation.x = Math.PI / 2;
  duckBeak.position.set(0, 0.7, 0.38);
  duckGroup.add(spring1, duckBody, duckHead, duckBeak);
  group.add(duckGroup);

  const pandaGroup = new THREE.Group();
  pandaGroup.position.set(0.45, 0.15, 2.1);
  const spring2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.35, 10), chromeMat);
  spring2.position.y = 0.175;
  const pBody = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, 0.52), whiteLineMat);
  pBody.position.y = 0.48;
  const pHead = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), whiteLineMat);
  pHead.position.set(0, 0.72, 0.20);
  [-0.1, 0.1].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), darkMetalMat);
    ear.position.set(ex, 0.85, 0.18);
    pandaGroup.add(ear);
  });
  pandaGroup.add(spring2, pBody, pHead);
  group.add(pandaGroup);

  if (scale !== 1.0) {
    group.scale.setScalar(scale);
  }

  return group;
}
