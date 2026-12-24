import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { createClassroomRenderer, disposeObject3D } from '@/utils/classroom3d';
import { buildPlayerAvatar, type PlayerAvatar } from '@/games/town_navigator/models/playerAvatar';
import { batchStaticMeshes } from '@/games/town_navigator/staticBatcher';
import {
  OVAL_HALF_STRAIGHT,
  OVAL_INNER_RADIUS,
  OVAL_LANE_COUNT,
  OVAL_LANE_WIDTH,
  OVAL_STRAIGHT_LEN,
  STRAIGHT_LANE_WIDTH,
  STRAIGHT_WORD_SPAN_M,
  createRunnerPhysicsState,
  getOvalHurdleProgresses,
  getStraightHurdlePositions,
  sampleOvalPose,
  sampleStraightPose,
  stepRunnerPhysics,
  type RunnerPhysicsState,
} from './trackMath';
import type { TypingRunnerAppearance, TypingSoloTrackMode } from './types';

export interface Typing3DRunnerInput {
  id: string;
  nickname: string;
  appearance: TypingRunnerAppearance;
  completedWords: number;
  currentCharRatio: number;
  finished: boolean;
  finishTimeMs: number | null;
  isMe: boolean;
  isGhost?: boolean;
  isCpu?: boolean;
  laneIndex: number;
}

export interface TypingRace3DStageProps {
  trackMode: TypingSoloTrackMode;
  totalWords: number;
  myId: string;
  runners: Typing3DRunnerInput[];
  lastKeystrokeAtPerf: number;
  recentKps: number;
  mistakeCounter: number;
  raceStarted: boolean;
  schoolShortName?: string;
  className?: string;
}

// ============================================================================
// Procedural <=256x256 RepeatWrapping Textures (Tier 1/2 Classroom Safe)
// ============================================================================

function createTiledSurfaceTexture(
  baseHex: string,
  grainLight: string,
  grainDark: string,
  repeatX: number,
  repeatY: number
): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 650; i++) {
      const x = (i * 53) % size;
      const y = (i * 97 + Math.floor(i / 7) * 19) % size;
      const w = (i % 3) + 1;
      ctx.fillStyle = i % 2 === 0 ? grainLight : grainDark;
      ctx.fillRect(x, y, w, w);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

function createCheckeredBannerTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 48;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cell = 16;
    for (let y = 0; y < h; y += cell) {
      for (let x = 0; x < w; x += cell) {
        const dark = ((x / cell) + (y / cell)) % 2 === 0;
        ctx.fillStyle = dark ? '#0f172a' : '#f8fafc';
        ctx.fillRect(x, y, cell, cell);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSchoolBannerTexture(schoolShortName: string): THREE.CanvasTexture {
  const w = 256;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#fefce8';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e11d48';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${schoolShortName} 運動会`, w / 2, h / 2 + 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSchoolFacadeTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f8f5ec';
    ctx.fillRect(0, 0, w, h);
    // Horizontal balcony bands for 3 stories
    ctx.fillStyle = '#e7e2d3';
    for (let floor = 0; floor < 3; floor++) {
      const y = 18 + floor * 38;
      ctx.fillRect(0, y + 20, w, 10);
      for (let col = 0; col < 8; col++) {
        ctx.fillStyle = '#7dd3fc';
        ctx.fillRect(10 + col * 30, y, 22, 18);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(10 + col * 30, y, 22, 18);
      }
      ctx.fillStyle = '#e7e2d3';
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

function createOvalLineGeo(radiusOffset: number, lineWidth = 0.1): THREE.BufferGeometry {
  const r = OVAL_INNER_RADIUS + radiusOffset;
  const rIn = r - lineWidth / 2;
  const rOut = r + lineWidth / 2;
  const halfS = OVAL_HALF_STRAIGHT;

  const shape = new THREE.Shape();
  shape.moveTo(-halfS, rOut);
  shape.lineTo(halfS, rOut);
  shape.absarc(halfS, 0, rOut, Math.PI / 2, -Math.PI / 2, true);
  shape.lineTo(-halfS, -rOut);
  shape.absarc(-halfS, 0, rOut, -Math.PI / 2, Math.PI / 2, true);

  const hole = new THREE.Path();
  hole.moveTo(-halfS, rIn);
  hole.lineTo(halfS, rIn);
  hole.absarc(halfS, 0, rIn, Math.PI / 2, -Math.PI / 2, true);
  hole.lineTo(-halfS, -rIn);
  hole.absarc(-halfS, 0, rIn, -Math.PI / 2, Math.PI / 2, true);
  shape.holes.push(hole);

  const geo = new THREE.ShapeGeometry(shape, 40);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function createOvalSurfaceGeo(innerR: number, outerR: number): THREE.BufferGeometry {
  const halfS = OVAL_HALF_STRAIGHT;
  const shape = new THREE.Shape();
  shape.moveTo(-halfS, outerR);
  shape.lineTo(halfS, outerR);
  shape.absarc(halfS, 0, outerR, Math.PI / 2, -Math.PI / 2, true);
  shape.lineTo(-halfS, -outerR);
  shape.absarc(-halfS, 0, outerR, -Math.PI / 2, Math.PI / 2, true);

  if (innerR > 0.1) {
    const hole = new THREE.Path();
    hole.moveTo(-halfS, innerR);
    hole.lineTo(halfS, innerR);
    hole.absarc(halfS, 0, innerR, Math.PI / 2, -Math.PI / 2, true);
    hole.lineTo(-halfS, -innerR);
    hole.absarc(-halfS, 0, innerR, -Math.PI / 2, Math.PI / 2, true);
    shape.holes.push(hole);
  }

  const geo = new THREE.ShapeGeometry(shape, 40);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/**
 * Adds InstancedMesh hurdles (only 2 draw calls total for the entire track!).
 */
function addInstancedHurdles(
  scene: THREE.Scene,
  transforms: Array<{ x: number; z: number; yaw: number }>
): void {
  if (transforms.length === 0) return;

  // Frame (posts + feet): dark slate metal
  const postL = new THREE.BoxGeometry(0.06, 0.58, 0.06);
  postL.translate(-0.46, 0.29, 0);
  const postR = new THREE.BoxGeometry(0.06, 0.58, 0.06);
  postR.translate(0.46, 0.29, 0);
  const footL = new THREE.BoxGeometry(0.07, 0.05, 0.42);
  footL.translate(-0.46, 0.025, 0.06);
  const footR = new THREE.BoxGeometry(0.07, 0.05, 0.42);
  footR.translate(0.46, 0.025, 0.06);

  const frameGroup = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.4 });
  [postL, postR, footL, footR].forEach((g) => frameGroup.add(new THREE.Mesh(g, metalMat)));
  batchStaticMeshes(frameGroup, [], { ignoreShadowFlags: true, bakeVertexColors: false });

  // Top crossbar: red/white striped canvas texture
  const barTexCanvas = document.createElement('canvas');
  barTexCanvas.width = 128;
  barTexCanvas.height = 32;
  const bCtx = barTexCanvas.getContext('2d');
  if (bCtx) {
    for (let i = 0; i < 4; i++) {
      bCtx.fillStyle = i % 2 === 0 ? '#f8fafc' : '#e11d48';
      bCtx.fillRect(i * 32, 0, 32, 32);
    }
  }
  const barTex = new THREE.CanvasTexture(barTexCanvas);
  barTex.colorSpace = THREE.SRGBColorSpace;
  const barGeo = new THREE.BoxGeometry(1.02, 0.12, 0.05);
  const barMat = new THREE.MeshStandardMaterial({ map: barTex, roughness: 0.55 });

  // Find merged frame geometry
  let frameGeo: THREE.BufferGeometry | null = null;
  frameGroup.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && !frameGeo) frameGeo = (o as THREE.Mesh).geometry;
  });

  if (frameGeo) {
    const instFrame = new THREE.InstancedMesh(
      frameGeo,
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.35 }),
      transforms.length
    );
    const dummy = new THREE.Object3D();
    transforms.forEach((tr, i) => {
      dummy.position.set(tr.x, 0, tr.z);
      dummy.rotation.set(0, tr.yaw, 0);
      dummy.updateMatrix();
      instFrame.setMatrixAt(i, dummy.matrix);
    });
    instFrame.instanceMatrix.needsUpdate = true;
    scene.add(instFrame);
  }

  const instBar = new THREE.InstancedMesh(barGeo, barMat, transforms.length);
  const dummy = new THREE.Object3D();
  transforms.forEach((tr, i) => {
    dummy.position.set(tr.x, 0.55, tr.z);
    dummy.rotation.set(0, tr.yaw, 0);
    dummy.updateMatrix();
    instBar.setMatrixAt(i, dummy.matrix);
  });
  instBar.instanceMatrix.needsUpdate = true;
  scene.add(instBar);

  // Clean up temporary frameGroup geometries we no longer need
  metalMat.dispose();
}

function buildSchoolyardScenery(scene: THREE.Scene, schoolShortName: string): void {
  const staticRoot = new THREE.Group();

  // Base packed dirt ground (kōtei)
  const dirtTex = createTiledSurfaceTexture('#d8c09b', 'rgba(255,248,230,0.22)', 'rgba(150,115,72,0.18)', 14, 14);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(140, 120),
    new THREE.MeshStandardMaterial({ map: dirtTex, roughness: 0.92 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  scene.add(ground);

  // Track oval reddish clay surface (slightly raised)
  const trackOuterR = OVAL_INNER_RADIUS + OVAL_LANE_COUNT * OVAL_LANE_WIDTH + 0.35;
  const trackTex = createTiledSurfaceTexture('#c95848', 'rgba(255,215,205,0.15)', 'rgba(130,35,28,0.18)', 10, 10);
  const trackSurface = new THREE.Mesh(
    createOvalSurfaceGeo(OVAL_INNER_RADIUS - 0.35, trackOuterR),
    new THREE.MeshStandardMaterial({ map: trackTex, roughness: 0.86 })
  );
  trackSurface.position.y = 0.005;
  scene.add(trackSurface);

  // Green grass infield (batched into staticRoot)
  const infield = new THREE.Mesh(
    createOvalSurfaceGeo(0, OVAL_INNER_RADIUS - 0.35),
    new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.9 })
  );
  infield.position.y = 0.006;
  staticRoot.add(infield);

  // White chalk lane lines + start/finish line (merged into one mesh)
  const lineGroup = new THREE.Group();
  const chalkMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (let lane = 0; lane <= OVAL_LANE_COUNT; lane++) {
    const m = new THREE.Mesh(createOvalLineGeo(lane * OVAL_LANE_WIDTH, lane === 0 || lane === OVAL_LANE_COUNT ? 0.14 : 0.09), chalkMat);
    m.position.y = 0.015;
    lineGroup.add(m);
  }
  // Start/Finish chalk line at x = 0, front straight
  const sfLine = new THREE.Mesh(
    new THREE.PlaneGeometry(0.28, OVAL_LANE_COUNT * OVAL_LANE_WIDTH + 0.4),
    chalkMat
  );
  sfLine.rotation.x = -Math.PI / 2;
  sfLine.position.set(0, 0.02, OVAL_INNER_RADIUS + (OVAL_LANE_COUNT * OVAL_LANE_WIDTH) / 2);
  lineGroup.add(sfLine);
  batchStaticMeshes(lineGroup, [], { ignoreShadowFlags: true, bakeVertexColors: false });
  scene.add(lineGroup);

  // Checkered Finish Gantry straddling the front straight at x = 0
  const gantryZCenter = OVAL_INNER_RADIUS + (OVAL_LANE_COUNT * OVAL_LANE_WIDTH) / 2;
  const gantryHalfSpan = (OVAL_LANE_COUNT * OVAL_LANE_WIDTH) / 2 + 0.65;
  const postMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
  const leftPost = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 4.1, 8), postMat);
  leftPost.position.set(0, 2.05, gantryZCenter - gantryHalfSpan);
  const rightPost = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 4.1, 8), postMat);
  rightPost.position.set(0, 2.05, gantryZCenter + gantryHalfSpan);
  staticRoot.add(leftPost, rightPost);

  const bannerMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.62, gantryHalfSpan * 2 + 0.3),
    new THREE.MeshBasicMaterial({ map: createCheckeredBannerTexture() })
  );
  bannerMesh.position.set(0, 3.8, gantryZCenter);
  scene.add(bannerMesh);

  // 3-Story Japanese Elementary School Building along backstretch (z = -24.5)
  const facadeTex = createSchoolFacadeTexture();
  const schoolBody = new THREE.Mesh(
    new THREE.BoxGeometry(38, 10.5, 9),
    new THREE.MeshStandardMaterial({ map: facadeTex, roughness: 0.8 })
  );
  schoolBody.position.set(0, 5.25, -26.5);
  scene.add(schoolBody);

  const roofRim = new THREE.Mesh(
    new THREE.BoxGeometry(38.6, 0.7, 9.5),
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.75 })
  );
  roofRim.position.set(0, 10.7, -26.5);
  staticRoot.add(roofRim);

  // Dynamic school banner on the building
  const schoolBanner = new THREE.Mesh(
    new THREE.PlaneGeometry(8.5, 2.1),
    new THREE.MeshBasicMaterial({ map: createSchoolBannerTexture(schoolShortName) })
  );
  schoolBanner.position.set(0, 7.6, -21.92);
  scene.add(schoolBanner);

  // Rooftop Clock Box
  const clockBox = new THREE.Mesh(
    new THREE.CylinderGeometry(1.05, 1.05, 0.3, 18),
    new THREE.MeshStandardMaterial({ color: 0xfefce8, roughness: 0.45 })
  );
  clockBox.rotation.x = Math.PI / 2;
  clockBox.position.set(0, 11.9, -21.95);
  staticRoot.add(clockBox);

  // Red & White Undokai spectator tents on infield
  const tentColors = [0xe11d48, 0xf8fafc, 0x2563eb];
  [-7.5, 0, 7.5].forEach((tx, idx) => {
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(2.3, 1.25, 4),
      new THREE.MeshStandardMaterial({ color: tentColors[idx % tentColors.length], roughness: 0.65 })
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.set(tx, 2.45, -2.5);
    staticRoot.add(roof);

    const poleMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.45 });
    [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]].forEach(([px, pz]) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.9, 6), poleMat);
      pole.position.set(tx + px, 0.95, -2.5 + pz);
      staticRoot.add(pole);
    });
  });

  // Festival bunting pennants (万国旗) across the infield
  const pennantColors = [0xef4444, 0xfacc15, 0x3b82f6, 0x10b981, 0xf8fafc];
  for (let i = 0; i < 16; i++) {
    const t = i / 15;
    const px = -14 + t * 28;
    const py = 5.4 - Math.sin(t * Math.PI) * 1.1;
    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.48, 0.04),
      new THREE.MeshStandardMaterial({ color: pennantColors[i % pennantColors.length], roughness: 0.6 })
    );
    flag.position.set(px, py, 2.5);
    staticRoot.add(flag);
  }

  // Stylized Schoolyard Trees & Sakura trees around outer perimeter
  const treeSpots: Array<[number, number, number]> = [
    [-26, -15, 0x22c55e], [-29, 0, 0xfda4af], [-26, 15, 0x16a34a],
    [26, -15, 0xfda4af], [29, 0, 0x22c55e], [26, 15, 0x16a34a],
    [-16, 22, 0x22c55e], [0, 23, 0xfda4af], [16, 22, 0x22c55e],
  ];
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
  treeSpots.forEach(([tx, tz, leafCol]) => {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 2.8, 7), trunkMat);
    trunk.position.set(tx, 1.4, tz);
    const canopy = new THREE.Mesh(
      new THREE.SphereGeometry(2.1, 10, 8),
      new THREE.MeshStandardMaterial({ color: leafCol, roughness: 0.85 })
    );
    canopy.position.set(tx, 3.8, tz);
    staticRoot.add(trunk, canopy);
  });

  // Corner red/white safety pylons around the inner curb
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 });
  for (let i = 0; i < 12; i++) {
    const p = sampleOvalPose(i / 12, 0);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.46, 6), coneMat);
    cone.position.set(p.x * 0.9, 0.23, p.z * 0.9);
    staticRoot.add(cone);
  }

  batchStaticMeshes(staticRoot, [], { ignoreShadowFlags: true, bakeVertexColors: true });
  scene.add(staticRoot);
}

function buildStraightScenery(scene: THREE.Scene, totalWords: number): void {
  const totalDist = Math.max(1, totalWords) * STRAIGHT_WORD_SPAN_M;
  const trackLen = totalDist + 24;

  // Grass surroundings
  const grassTex = createTiledSurfaceTexture('#4ade80', 'rgba(187,247,208,0.22)', 'rgba(22,163,74,0.18)', 18, 8);
  const grass = new THREE.Mesh(
    new THREE.PlaneGeometry(trackLen + 60, 56),
    new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.92 })
  );
  grass.rotation.x = -Math.PI / 2;
  grass.position.set(totalDist / 2, -0.02, -6);
  scene.add(grass);

  // Red athletics track strip
  const trackTex = createTiledSurfaceTexture('#d14f43', 'rgba(255,215,205,0.14)', 'rgba(130,35,28,0.20)', 14, 2);
  const track = new THREE.Mesh(
    new THREE.PlaneGeometry(trackLen, STRAIGHT_LANE_WIDTH * 4 + 0.8),
    new THREE.MeshStandardMaterial({ map: trackTex, roughness: 0.86 })
  );
  track.rotation.x = -Math.PI / 2;
  track.position.set(totalDist / 2, 0.004, 0);
  scene.add(track);

  // Chalk lane lines + start/finish stripes
  const lineGroup = new THREE.Group();
  const chalkMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (let i = -2; i <= 2; i++) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(trackLen, 0.09), chalkMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(totalDist / 2, 0.014, i * STRAIGHT_LANE_WIDTH);
    lineGroup.add(line);
  }
  [0, totalDist].forEach((xPos) => {
    const cross = new THREE.Mesh(new THREE.PlaneGeometry(0.26, STRAIGHT_LANE_WIDTH * 4 + 0.4), chalkMat);
    cross.rotation.x = -Math.PI / 2;
    cross.position.set(xPos, 0.018, 0);
    lineGroup.add(cross);
  });
  batchStaticMeshes(lineGroup, [], { ignoreShadowFlags: true, bakeVertexColors: false });
  scene.add(lineGroup);

  // Checkered Finish Gantry
  const gantryStatic = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
  [-3.1, 3.1].forEach((zOff) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.6, 8), postMat);
    post.position.set(totalDist, 1.8, zOff);
    gantryStatic.add(post);
  });

  // Distant trees along the background (-Z)
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
  for (let x = -10; x <= totalDist + 20; x += 7.5) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 2.2, 6), trunkMat);
    trunk.position.set(x, 1.1, -7.2);
    const leafCol = (Math.round(x) % 3 === 0) ? 0xfda4af : 0x22c55e;
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(1.75, 9, 7),
      new THREE.MeshStandardMaterial({ color: leafCol, roughness: 0.85 })
    );
    crown.position.set(x, 3.1, -7.2);
    gantryStatic.add(trunk, crown);
  }
  batchStaticMeshes(gantryStatic, [], { ignoreShadowFlags: true, bakeVertexColors: true });
  scene.add(gantryStatic);

  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.55, 6.4),
    new THREE.MeshBasicMaterial({ map: createCheckeredBannerTexture() })
  );
  banner.position.set(totalDist, 3.3, 0);
  scene.add(banner);
}

function makeGhostTransparent(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const applyGhost = (m: THREE.Material) => {
      const cloned = m.clone() as THREE.MeshStandardMaterial;
      cloned.transparent = true;
      cloned.opacity = 0.44;
      if (cloned.color) {
        cloned.color.lerp(new THREE.Color(0x38bdf8), 0.48);
      }
      cloned.depthWrite = false;
      return cloned;
    };
    mesh.material = Array.isArray(mesh.material)
      ? mesh.material.map(applyGhost)
      : applyGhost(mesh.material);
  });
}

// ============================================================================
// Component
// ============================================================================

export const TypingRace3DStage: React.FC<TypingRace3DStageProps> = ({
  trackMode,
  totalWords,
  myId,
  runners,
  lastKeystrokeAtPerf,
  recentKps,
  mistakeCounter,
  raceStarted,
  schoolShortName = '二子玉川小',
  className = 'h-[155px] sm:h-[185px] md:h-[210px]',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const runnersRef = useRef<Typing3DRunnerInput[]>(runners);
  const telemetryRef = useRef({ lastKeystrokeAtPerf, recentKps, mistakeCounter, raceStarted });
  const prevMistakeRef = useRef<number>(mistakeCounter);

  // Direct DOM refs for zero-re-render RAF HUD updates
  const placeBadgeRef = useRef<HTMLSpanElement | null>(null);
  const lapBadgeRef = useRef<HTMLSpanElement | null>(null);
  const speedBadgeRef = useRef<HTMLSpanElement | null>(null);
  const minimapDotRefs = useRef<Record<string, SVGCircleElement | null>>({});
  const nametagRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    runnersRef.current = runners;
  }, [runners]);

  useEffect(() => {
    telemetryRef.current = { lastKeystrokeAtPerf, recentKps, mistakeCounter, raceStarted };
  }, [lastKeystrokeAtPerf, recentKps, mistakeCounter, raceStarted]);

  const appearanceSignature = useMemo(
    () =>
      runners
        .map((r) => `${r.id}:${r.laneIndex}:${r.isGhost ? 1 : 0}:${JSON.stringify(r.appearance)}`)
        .join('|'),
    [runners]
  );

  // Build SVG minimap oval track path (Oval mode only)
  const minimapRunners = useMemo(
    () =>
      runners.map((r) => ({
        id: r.id,
        nickname: r.nickname,
        color: r.isGhost ? '#38bdf8' : r.appearance.shirtColor,
        isMe: r.isMe,
      })),
    [runners]
  );

  const ovalMeta = useMemo(() => getOvalHurdleProgresses(totalWords), [totalWords]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const ctx3d = createClassroomRenderer(container, {
      isStudentView: true,
      fov: trackMode === 'SCHOOLYARD_OVAL' ? 46 : 42,
      clearColor: 0x7dd3fc,
      cameraPosition: trackMode === 'SCHOOLYARD_OVAL' ? [-4.2, 2.5, 13.5] : [3, 2.2, 7.6],
      cameraLookAt: [0, 0.8, 0],
    });
    const { renderer, camera, trackFrameRate, cleanup } = ctx3d;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x93c5fd);
    scene.fog = new THREE.Fog(0xbae6fd, 38, 110);

    // Bright daylight lighting (Tier 1/2 contact shadows only, Tier 3 safe)
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0xd6b98c, 1.35);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfffbeb, 1.75);
    sun.position.set(18, 28, 22);
    scene.add(sun);

    if (trackMode === 'SCHOOLYARD_OVAL') {
      buildSchoolyardScenery(scene, schoolShortName);
      const hurdleTransforms: Array<{ x: number; z: number; yaw: number }> = [];
      for (const hu of ovalMeta.hurdleUs) {
        for (let lane = 0; lane < OVAL_LANE_COUNT; lane++) {
          const pose = sampleOvalPose(hu, lane);
          hurdleTransforms.push({ x: pose.x, z: pose.z, yaw: pose.yaw });
        }
      }
      addInstancedHurdles(scene, hurdleTransforms);
    } else {
      buildStraightScenery(scene, totalWords);
      const hurdleXs = getStraightHurdlePositions(totalWords);
      const hurdleTransforms: Array<{ x: number; z: number; yaw: number }> = [];
      for (const hx of hurdleXs) {
        hurdleTransforms.push({ x: hx, z: -0.5 * STRAIGHT_LANE_WIDTH, yaw: Math.PI / 2 });
        hurdleTransforms.push({ x: hx, z: 0.5 * STRAIGHT_LANE_WIDTH, yaw: Math.PI / 2 });
      }
      addInstancedHurdles(scene, hurdleTransforms);
    }

    // Build avatars for each runner
    const avatarHandles = new Map<string, PlayerAvatar>();
    const physicsStates = new Map<string, RunnerPhysicsState>();
    const prevRemoteProgress = new Map<string, number>();

    for (const r of runnersRef.current) {
      const av = buildPlayerAvatar({
        hairColor: r.appearance.hairColor,
        shirtColor: r.appearance.shirtColor,
        shortsColor: r.appearance.shortsColor,
        shoeColor: r.appearance.shoeColor,
        capColor: r.appearance.capColor,
        randoColor: r.appearance.randoColor,
        headgear: r.appearance.headgear,
        outfit: r.appearance.outfit,
        showRandoseru: r.appearance.outfit === 'SCHOOL',
      });
      if (r.isGhost) {
        makeGhostTransparent(av.group);
      }
      scene.add(av.group);
      avatarHandles.set(r.id, av);
      physicsStates.set(r.id, createRunnerPhysicsState(0));
      prevRemoteProgress.set(r.id, 0);
    }

    const camPosTarget = new THREE.Vector3();
    const camLookTarget = new THREE.Vector3();
    const smoothCamPos = camera.position.clone();
    const smoothCamLook = new THREE.Vector3(2, 0.8, 0);
    const projVec = new THREE.Vector3();

    let rafId = 0;
    let lastPerf = performance.now();
    let camInitialized = false;

    const animate = () => {
      rafId = window.requestAnimationFrame(animate);
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastPerf) / 1000));
      lastPerf = now;
      trackFrameRate(dt);

      const list = runnersRef.current;
      const tel = telemetryRef.current;
      const mistakeJustHappened = tel.mistakeCounter > prevMistakeRef.current;
      if (mistakeJustHappened) prevMistakeRef.current = tel.mistakeCounter;

      const safeTotal = Math.max(1, totalWords);
      let myVisualProg = 0;
      let myCadenceSpeed = 0;
      let myPose = sampleOvalPose(0, 0);

      // Update each runner
      for (const r of list) {
        const av = avatarHandles.get(r.id);
        let pState = physicsStates.get(r.id);
        if (!av || !pState) continue;

        const targetProg = r.finished
          ? 1.0
          : Math.min(1, (r.completedWords + r.currentCharRatio) / safeTotal);

        const prevRemote = prevRemoteProgress.get(r.id) ?? 0;
        const remoteMoved = Math.abs(targetProg - prevRemote) > 0.001;
        prevRemoteProgress.set(r.id, targetProg);

        const isMe = r.id === myId;
        const keyAgeMs = isMe
          ? tel.raceStarted && tel.lastKeystrokeAtPerf > 0
            ? now - tel.lastKeystrokeAtPerf
            : 9999
          : remoteMoved
            ? 120
            : 1200;

        pState = stepRunnerPhysics(pState, {
          targetProgress: targetProg,
          completedWords: r.completedWords,
          dt,
          lastKeystrokeAgeMs: keyAgeMs,
          recentKps: isMe ? tel.recentKps : remoteMoved ? 4.5 : 0,
          mistakeTriggered: isMe && mistakeJustHappened,
          isMovingByRemoteDelta: !isMe && remoteMoved,
        });
        physicsStates.set(r.id, pState);

        const pose =
          trackMode === 'SCHOOLYARD_OVAL'
            ? sampleOvalPose(pState.visualProgress * ovalMeta.laps, r.laneIndex)
            : sampleStraightPose(pState.visualProgress, safeTotal, r.laneIndex);

        av.group.position.set(pose.x, 0, pose.z);
        av.group.rotation.y = pose.yaw;

        const isMoving = pState.cadenceSpeed > 0.05 && !r.finished;
        av.updateAnimation(
          isMoving,
          dt,
          pState.cadenceSpeed,
          pState.jumpProgress > 0 ? 'HURDLE_JUMP' : 'RUN',
          { jumpProgress: pState.jumpProgress, stumble: pState.stumbleTimer }
        );

        if (isMe) {
          myVisualProg = pState.visualProgress;
          myCadenceSpeed = pState.cadenceSpeed;
          myPose = pose;
        }

        // Update SVG oval minimap dot
        if (trackMode === 'SCHOOLYARD_OVAL') {
          const dot = minimapDotRefs.current[r.id];
          if (dot) {
            const cx = 60 + (pose.x / 27) * 44;
            const cy = 26 + (pose.z / 18) * 18;
            dot.setAttribute('cx', cx.toFixed(1));
            dot.setAttribute('cy', cy.toFixed(1));
          }
        }
      }

      // Camera positioning
      if (trackMode === 'SCHOOLYARD_OVAL') {
        const backDist = 4.2 + myCadenceSpeed * 0.35;
        camPosTarget.set(
          myPose.x - myPose.tangentX * backDist,
          2.15,
          myPose.z - myPose.tangentZ * backDist
        );
        camLookTarget.set(
          myPose.x + myPose.tangentX * 5.2,
          0.78,
          myPose.z + myPose.tangentZ * 5.2
        );
        const targetFov = 46 + Math.min(8, myCadenceSpeed * 5.0);
        if (Math.abs(camera.fov - targetFov) > 0.1) {
          camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-5 * dt));
          camera.updateProjectionMatrix();
        }
      } else {
        // Side-3/4 follow camera so jump arc over hurdles is unmistakably clear!
        camPosTarget.set(myPose.x + 2.2, 2.30, 7.8);
        camLookTarget.set(myPose.x + 2.6, 0.85, 0.15);
      }

      if (!camInitialized) {
        smoothCamPos.copy(camPosTarget);
        smoothCamLook.copy(camLookTarget);
        camInitialized = true;
      } else {
        const camAlpha = 1 - Math.exp(-7.5 * dt);
        smoothCamPos.lerp(camPosTarget, camAlpha);
        smoothCamLook.lerp(camLookTarget, camAlpha);
      }

      camera.position.copy(smoothCamPos);
      camera.lookAt(smoothCamLook);

      renderer.render(scene, camera);

      // Update floating opponent nametags via projected screen coordinates
      const cw = container.clientWidth;
      const ch = container.clientHeight;
      for (const r of list) {
        if (r.isMe) continue;
        const el = nametagRefs.current[r.id];
        const av = avatarHandles.get(r.id);
        if (!el || !av) continue;
        projVec.set(av.group.position.x, 1.55, av.group.position.z);
        projVec.project(camera);
        if (projVec.z < -1 || projVec.z > 1) {
          el.style.opacity = '0';
          continue;
        }
        const sx = (projVec.x * 0.5 + 0.5) * cw;
        const sy = (-projVec.y * 0.5 + 0.5) * ch;
        if (sx < -40 || sx > cw + 40 || sy < -30 || sy > ch + 20) {
          el.style.opacity = '0';
        } else {
          el.style.opacity = '0.95';
          el.style.transform = `translate(${sx.toFixed(0)}px, ${sy.toFixed(0)}px) translate(-50%, -100%)`;
        }
      }

      // Direct DOM updates for Place, Lap, and Speed pills
      if (placeBadgeRef.current) {
        const sorted = [...list].sort((a, b) => {
          if (a.finished && !b.finished) return -1;
          if (!a.finished && b.finished) return 1;
          if (a.finished && b.finished) return (a.finishTimeMs ?? 9e9) - (b.finishTimeMs ?? 9e9);
          return (
            (b.completedWords + b.currentCharRatio) -
            (a.completedWords + a.currentCharRatio)
          );
        });
        const myRank = Math.max(1, sorted.findIndex((r) => r.id === myId) + 1);
        const suffix = myRank === 1 ? 'st' : myRank === 2 ? 'nd' : myRank === 3 ? 'rd' : 'th';
        placeBadgeRef.current.textContent = `${myRank}${suffix} / ${list.length}`;
      }

      if (lapBadgeRef.current && trackMode === 'SCHOOLYARD_OVAL') {
        const currentLap = Math.min(ovalMeta.laps, Math.floor(myVisualProg * ovalMeta.laps) + 1);
        lapBadgeRef.current.textContent = `LAP ${currentLap}/${ovalMeta.laps}`;
      }

      if (speedBadgeRef.current) {
        if (myCadenceSpeed >= 1.15) {
          speedBadgeRef.current.textContent = '🔥 SPRINT';
        } else if (myCadenceSpeed >= 0.45) {
          speedBadgeRef.current.textContent = '🏃 RUN';
        } else {
          speedBadgeRef.current.textContent = '⏸️ WAIT';
        }
      }
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      avatarHandles.forEach((av) => disposeObject3D(av.group));
      avatarHandles.clear();
      disposeObject3D(scene);
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackMode, totalWords, myId, schoolShortName, appearanceSignature]);

  return (
    <div
      ref={containerRef}
      className={`relative w-full ${className} rounded-2xl overflow-hidden border-2 border-slate-300 dark:border-slate-700 shadow-lg bg-sky-300 select-none`}
    >
      {/* Projected floating opponent nametags */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-10">
        {runners
          .filter((r) => !r.isMe)
          .map((r) => (
            <div
              key={r.id}
              ref={(el) => {
                nametagRefs.current[r.id] = el;
              }}
              style={{ opacity: 0 }}
              className="absolute top-0 left-0 px-2 py-0.5 rounded-full bg-slate-900/80 text-white text-[10px] font-black whitespace-nowrap shadow border border-white/30"
            >
              {r.isGhost ? '👻 ' : r.isCpu ? '🤖 ' : ''}
              {r.nickname}
            </div>
          ))}
      </div>

      {/* Top-left live Place / Lap / Cadence HUD */}
      <div className="absolute top-2 left-2 z-20 flex items-center gap-1.5 pointer-events-none">
        <span
          ref={placeBadgeRef}
          className="px-2.5 py-0.5 rounded-full bg-slate-900/80 text-amber-300 font-mono font-black text-[11px] shadow border border-white/20"
        >
          1st / {runners.length}
        </span>
        {trackMode === 'SCHOOLYARD_OVAL' && (
          <span
            ref={lapBadgeRef}
            className="px-2 py-0.5 rounded-full bg-white/85 text-slate-900 font-mono font-black text-[10px] shadow"
          >
            LAP 1/{ovalMeta.laps}
          </span>
        )}
        <span
          ref={speedBadgeRef}
          className="px-2 py-0.5 rounded-full bg-indigo-950/75 text-white font-black text-[10px] shadow border border-white/15"
        >
          ⏸️ WAIT
        </span>
      </div>

      {/* Top-right compact SVG Oval Minimap (Schoolyard Oval mode) */}
      {trackMode === 'SCHOOLYARD_OVAL' && (
        <div className="absolute top-2 right-2 z-20 rounded-xl bg-slate-950/65 backdrop-blur-xs border border-white/25 p-1 shadow pointer-events-none">
          <svg width="120" height="52" viewBox="0 0 120 52">
            <rect
              x="16"
              y="8"
              width="88"
              height="36"
              rx="18"
              fill="rgba(74,222,128,0.28)"
              stroke="#e11d48"
              strokeWidth="6"
            />
            <rect
              x="16"
              y="8"
              width="88"
              height="36"
              rx="18"
              fill="none"
              stroke="#ffffff"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            {/* Finish line tick */}
            <line x1="60" y1="40" x2="60" y2="48" stroke="#facc15" strokeWidth="2.5" />
            {minimapRunners.map((mr) => (
              <circle
                key={mr.id}
                ref={(el) => {
                  minimapDotRefs.current[mr.id] = el;
                }}
                cx="60"
                cy="44"
                r={mr.isMe ? 4.5 : 3.2}
                fill={mr.color}
                stroke="#ffffff"
                strokeWidth={mr.isMe ? 1.8 : 1}
              />
            ))}
          </svg>
        </div>
      )}
    </div>
  );
};
