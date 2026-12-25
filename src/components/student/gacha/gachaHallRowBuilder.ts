/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Batched Multi-Aisle 3D Gachapon Hall Row Builder.
 * - Renders the continuous counter, backwall, overhead wing marquee sign, and ALL
 *   non-active neighbor cabinets in <= 9 draw calls total (so Hero + Hall stays << 60 draw calls).
 * - Uses zero-draw-call Box3 bounds (`neighborHitBoxes`) for direct tap-to-glide raycasting.
 */

import * as THREE from 'three';
import { disposeObject3D } from '@/utils/classroom3d';
import {
  CAPSULE_RADIUS,
  GACHA_CAPSULE_PALETTES,
  type GachaCapsuleCategory,
  type GachaMachineStyle,
} from './gachaMachineBuilder';

export const HALL_MACHINE_SPACING = 0.42; // meters center-to-center along X

export interface GachaHallMachineSlot {
  id: string;
  style: GachaMachineStyle;
  titleEn: string;
  titleJa: string;
  costGold: number;
  accentHex: number;
  isComplete?: boolean;
}

export interface GachaHallNeighborHit {
  machineId: string;
  box: THREE.Box3;
}

export interface GachaHallRowRig {
  group: THREE.Group;
  activeIndex: number;
  activeX: number;
  spacing: number;
  neighborHitBoxes: GachaHallNeighborHit[];
  dispose: () => void;
}

const NEIGHBOR_CAPSULES_PER_MACHINE = 12;
const CAPSULE_CATEGORIES: GachaCapsuleCategory[] = ['aura', 'avatar', 'kart', 'title', 'master'];

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function hexToCss(hex: number, fallback = '#e11d48'): string {
  if (!Number.isFinite(hex)) return fallback;
  return `#${Math.max(0, Math.min(0xffffff, Math.round(hex))).toString(16).padStart(6, '0')}`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.rect(x, y, w, h);
  }
}

interface ColoredPart {
  geo: THREE.BufferGeometry;
  pos: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
  colorHex: number;
}

function mergeColoredParts(parts: ColoredPart[]): THREE.BufferGeometry {
  const mat4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const posV = new THREE.Vector3();
  const sclV = new THREE.Vector3();
  const col = new THREE.Color();

  const tempGeos: Array<{ g: THREE.BufferGeometry; hex: number }> = [];
  let totalVerts = 0;

  for (const p of parts) {
    const nonIdx = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    p.geo.dispose();
    if (!nonIdx.getAttribute('normal')) {
      nonIdx.computeVertexNormals();
    }
    posV.set(p.pos[0], p.pos[1], p.pos[2]);
    if (p.rot) {
      euler.set(p.rot[0], p.rot[1], p.rot[2], 'XYZ');
      quat.setFromEuler(euler);
    } else {
      quat.identity();
    }
    if (p.scale) {
      sclV.set(p.scale[0], p.scale[1], p.scale[2]);
    } else {
      sclV.set(1, 1, 1);
    }
    mat4.compose(posV, quat, sclV);
    nonIdx.applyMatrix4(mat4);
    totalVerts += nonIdx.getAttribute('position').count;
    tempGeos.push({ g: nonIdx, hex: p.colorHex });
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const colors = new Float32Array(totalVerts * 3);

  let offset = 0;
  for (const entry of tempGeos) {
    const pAttr = entry.g.getAttribute('position') as THREE.BufferAttribute;
    const nAttr = entry.g.getAttribute('normal') as THREE.BufferAttribute;
    const count = pAttr.count;
    positions.set(pAttr.array as Float32Array, offset * 3);
    normals.set(nAttr.array as Float32Array, offset * 3);

    col.setHex(entry.hex);
    for (let i = 0; i < count; i++) {
      const idx = (offset + i) * 3;
      colors[idx] = col.r;
      colors[idx + 1] = col.g;
      colors[idx + 2] = col.b;
    }

    offset += count;
    entry.g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function mergeSimpleParts(parts: Array<{ geo: THREE.BufferGeometry; pos: [number, number, number]; scale?: [number, number, number] }>): THREE.BufferGeometry {
  const mat4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const posV = new THREE.Vector3();
  const sclV = new THREE.Vector3();
  const tempGeos: THREE.BufferGeometry[] = [];
  let totalVerts = 0;

  for (const p of parts) {
    const nonIdx = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    p.geo.dispose();
    if (!nonIdx.getAttribute('normal')) nonIdx.computeVertexNormals();
    posV.set(p.pos[0], p.pos[1], p.pos[2]);
    if (p.scale) sclV.set(p.scale[0], p.scale[1], p.scale[2]);
    else sclV.set(1, 1, 1);
    mat4.compose(posV, quat, sclV);
    nonIdx.applyMatrix4(mat4);
    totalVerts += nonIdx.getAttribute('position').count;
    tempGeos.push(nonIdx);
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (const g of tempGeos) {
    const pAttr = g.getAttribute('position') as THREE.BufferAttribute;
    const nAttr = g.getAttribute('normal') as THREE.BufferAttribute;
    positions.set(pAttr.array as Float32Array, offset * 3);
    normals.set(nAttr.array as Float32Array, offset * 3);
    offset += pAttr.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function createWingBannerTexture(
  titleEn: string,
  titleJa: string,
  accentHex: number
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const accentCss = hexToCss(accentHex, '#e11d48');
    const bgGrad = ctx.createLinearGradient(0, 0, 1024, 192);
    bgGrad.addColorStop(0, '#0f172a');
    bgGrad.addColorStop(0.5, '#1e293b');
    bgGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 1024, 192);

    ctx.strokeStyle = accentCss;
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 1008, 176);

    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 4;
    ctx.strokeRect(20, 20, 984, 152);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 58px sans-serif';
    ctx.fillText(titleEn.toUpperCase().slice(0, 24), 512, 74);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '900 36px sans-serif';
    ctx.fillText(titleJa.slice(0, 20), 512, 134);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createNeighborMarqueeStripTexture(
  neighbors: GachaHallMachineSlot[]
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined' || neighbors.length === 0) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 1024, 256);

    const cellW = 1024 / neighbors.length;
    neighbors.forEach((m, i) => {
      const x0 = i * cellW;
      const accentCss = hexToCss(m.accentHex, '#e11d48');

      // White card background
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x0 + 4, 4, cellW - 8, 248);

      // Accent top bar
      ctx.fillStyle = accentCss;
      ctx.fillRect(x0 + 6, 6, cellW - 12, 92);

      // Yellow trim line
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 4;
      ctx.strokeRect(x0 + 8, 8, cellW - 16, 88);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      const fontSz = Math.min(28, Math.max(16, Math.round(cellW * 0.14)));
      ctx.font = `900 ${fontSz}px sans-serif`;
      ctx.fillText(m.titleEn.toUpperCase().slice(0, 11), x0 + cellW * 0.5, 52);

      // Subtitle pill
      ctx.fillStyle = '#0f172a';
      drawRoundedRect(ctx, x0 + 12, 112, cellW - 24, 58, 18);
      ctx.fill();

      ctx.fillStyle = m.isComplete ? '#4ade80' : '#fde047';
      ctx.font = `900 ${Math.min(24, Math.max(14, Math.round(cellW * 0.12)))}px sans-serif`;
      const badge = m.isComplete ? '✓ FULL' : `${m.costGold}G`;
      ctx.fillText(badge, x0 + cellW * 0.5, 142);

      ctx.fillStyle = '#334155';
      ctx.font = `900 ${Math.min(22, Math.max(13, Math.round(cellW * 0.11)))}px sans-serif`;
      ctx.fillText(m.titleJa.slice(0, 8), x0 + cellW * 0.5, 206);
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds the continuous batched 3D Gachapon Hall row surrounding the active machine.
 * Total draw calls <= 9 (counter, backwall, wing banner, 2 vertex-colored cabinet batches,
 * 1 merged glass batch, 2 capsule InstancedMeshes, 1 UV-packed marquee strip).
 */
export function buildGachaHallRow(options: {
  machines: GachaHallMachineSlot[];
  activeMachineId: string;
  wingTitleEn: string;
  wingTitleJa: string;
  wingAccentHex: number;
}): GachaHallRowRig {
  const { machines, activeMachineId, wingTitleEn, wingTitleJa, wingAccentHex } = options;
  const group = new THREE.Group();
  group.name = 'gacha_hall_row';
  group.scale.set(1, 1, 1);

  const count = Math.max(1, machines.length);
  const activeIdxRaw = machines.findIndex((m) => m.id === activeMachineId);
  const activeIndex = activeIdxRaw >= 0 ? activeIdxRaw : 0;
  const activeX = activeIndex * HALL_MACHINE_SPACING;

  const minMachineX = 0;
  const maxMachineX = (count - 1) * HALL_MACHINE_SPACING;
  const rowCenterX = (minMachineX + maxMachineX) * 0.5;
  const counterWidth = Math.max(1.48, maxMachineX - minMachineX + 1.15);

  // 1. Continuous Counter & Skirt (1 draw call, vertex-colored)
  const counterParts: ColoredPart[] = [
    // Maple/wood front apron top bevel
    {
      geo: new THREE.BoxGeometry(counterWidth, 0.044, 0.50),
      pos: [rowCenterX, -0.022, 0.04],
      colorHex: 0xfef3c7,
    },
    // Dark recessed plinth skirt underneath counter
    {
      geo: new THREE.BoxGeometry(counterWidth - 0.04, 0.24, 0.42),
      pos: [rowCenterX, -0.164, 0.02],
      colorHex: 0x334155,
    },
    // Accent front trim strip along counter edge
    {
      geo: new THREE.BoxGeometry(counterWidth + 0.008, 0.016, 0.014),
      pos: [rowCenterX, -0.024, 0.292],
      colorHex: wingAccentHex,
    },
  ];
  const counterGeo = mergeColoredParts(counterParts);
  const counterMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.08,
  });
  const counterMesh = new THREE.Mesh(counterGeo, counterMat);
  counterMesh.name = 'hall_counter';
  group.add(counterMesh);

  // 2. Arcade Backwall w/ vertical aisle stripe accents (1 draw call, vertex-colored)
  const wallParts: ColoredPart[] = [
    {
      geo: new THREE.BoxGeometry(counterWidth, 1.18, 0.04),
      pos: [rowCenterX, 0.54, -0.22],
      colorHex: 0xe2e8f0,
    },
    // Warm baseboard molding
    {
      geo: new THREE.BoxGeometry(counterWidth, 0.07, 0.05),
      pos: [rowCenterX, 0.035, -0.215],
      colorHex: 0xcbd5e1,
    },
    // Upper cornice beam
    {
      geo: new THREE.BoxGeometry(counterWidth + 0.02, 0.08, 0.06),
      pos: [rowCenterX, 1.12, -0.205],
      colorHex: wingAccentHex,
    },
  ];
  for (let i = 0; i < count; i++) {
    const mx = i * HALL_MACHINE_SPACING;
    wallParts.push({
      geo: new THREE.BoxGeometry(0.028, 1.04, 0.048),
      pos: [mx - HALL_MACHINE_SPACING * 0.5, 0.56, -0.212],
      colorHex: 0xf8fafc,
    });
  }
  const wallGeo = mergeColoredParts(wallParts);
  const wallMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.68,
    metalness: 0.04,
  });
  const wallMesh = new THREE.Mesh(wallGeo, wallMat);
  wallMesh.name = 'hall_backwall';
  group.add(wallMesh);

  // 3. Overhead Wing Banner Sign (1 draw call)
  const bannerWidth = Math.min(Math.max(0.92, counterWidth * 0.68), 1.95);
  const bannerTex = createWingBannerTexture(wingTitleEn, wingTitleJa, wingAccentHex);
  const bannerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: bannerTex ?? undefined,
    emissive: 0xffffff,
    emissiveMap: bannerTex ?? undefined,
    emissiveIntensity: 0.22,
    roughness: 0.3,
    metalness: 0.08,
  });
  const bannerMesh = new THREE.Mesh(new THREE.BoxGeometry(bannerWidth, 0.19, 0.03), [
    wallMat,
    wallMat,
    wallMat,
    wallMat,
    bannerMat,
    wallMat,
  ]);
  bannerMesh.name = 'hall_wing_banner';
  bannerMesh.position.set(rowCenterX, 0.94, -0.175);
  group.add(bannerMesh);

  // 4. Batched Neighbor Cabinets (all machines except the active hero)
  const neighbors = machines
    .map((m, idx) => ({ machine: m, index: idx, x: idx * HALL_MACHINE_SPACING }))
    .filter((entry) => entry.machine.id !== activeMachineId);

  const neighborHitBoxes: GachaHallNeighborHit[] = [];

  if (neighbors.length > 0) {
    const neutralParts: ColoredPart[] = [];
    const accentParts: ColoredPart[] = [];
    const glassParts: Array<{ geo: THREE.BufferGeometry; pos: [number, number, number]; scale?: [number, number, number] }> = [];
    const marqueePositions: number[] = [];
    const marqueeNormals: number[] = [];
    const marqueeUvs: number[] = [];

    const totalCapsules = neighbors.length * NEIGHBOR_CAPSULES_PER_MACHINE;
    const capBottomGeo = new THREE.SphereGeometry(CAPSULE_RADIUS * 0.94, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    const capBottomMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.24, metalness: 0.08 });
    const capBottomInst = new THREE.InstancedMesh(capBottomGeo, capBottomMat, totalCapsules);
    capBottomInst.name = 'hall_neighbor_capsules_bottom';

    const capTopGeo = new THREE.SphereGeometry(CAPSULE_RADIUS * 0.95, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    const capTopMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.18,
      metalness: 0.04,
      transparent: true,
      opacity: 0.85,
    });
    const capTopInst = new THREE.InstancedMesh(capTopGeo, capTopMat, totalCapsules);
    capTopInst.name = 'hall_neighbor_capsules_top';

    const dummy = new THREE.Object3D();
    const tmpColor = new THREE.Color();
    let capIdx = 0;

    neighbors.forEach(({ machine: m, index, x }, nIdx) => {
      const rand = seededRandom((index + 1) * 9973);

      // Zero-draw-call hit box for tap-to-glide raycasting
      neighborHitBoxes.push({
        machineId: m.id,
        box: new THREE.Box3(
          new THREE.Vector3(x - 0.18, 0, -0.16),
          new THREE.Vector3(x + 0.18, 0.78, 0.18)
        ),
      });

      if (m.style === 'modern') {
        // Neutral body & chrome parts
        neutralParts.push(
          { geo: new THREE.BoxGeometry(0.326, 0.018, 0.305), pos: [x, 0.059, 0.022], colorHex: 0xf8fafc },
          { geo: new THREE.BoxGeometry(0.076, 0.144, 0.262), pos: [x - 0.126, 0.14, 0], colorHex: 0xf8fafc },
          { geo: new THREE.BoxGeometry(0.076, 0.144, 0.262), pos: [x + 0.126, 0.14, 0], colorHex: 0xf8fafc },
          { geo: new THREE.BoxGeometry(0.178, 0.144, 0.13), pos: [x, 0.14, -0.062], colorHex: 0x0f172a },
          { geo: new THREE.BoxGeometry(0.33, 0.146, 0.264), pos: [x, 0.283, 0], colorHex: 0xf8fafc },
          { geo: new THREE.BoxGeometry(0.312, 0.014, 0.244), pos: [x, 0.379, 0], colorHex: 0xf8fafc },
          { geo: new THREE.BoxGeometry(0.31, 0.288, 0.014), pos: [x, 0.52, -0.118], colorHex: 0xf1f5f9 },
          { geo: new THREE.BoxGeometry(0.312, 0.02, 0.244), pos: [x, 0.718, 0], colorHex: 0xf8fafc },
          // Crank dial + coin plate
          { geo: new THREE.CylinderGeometry(0.054, 0.054, 0.02, 16), pos: [x - 0.042, 0.281, 0.138], rot: [Math.PI / 2, 0, 0], colorHex: 0xe2e8f0 },
          { geo: new THREE.BoxGeometry(0.092, 0.022, 0.024), pos: [x - 0.042, 0.281, 0.155], colorHex: 0xf8fafc },
          { geo: new THREE.BoxGeometry(0.068, 0.102, 0.014), pos: [x + 0.095, 0.285, 0.135], colorHex: 0xcbd5e1 }
        );
        // Accent parts (tinted per machine)
        accentParts.push(
          { geo: new THREE.BoxGeometry(0.34, 0.036, 0.275), pos: [x, 0.032, 0], colorHex: m.accentHex },
          { geo: new THREE.BoxGeometry(0.20, 0.028, 0.018), pos: [x, 0.078, 0.165], colorHex: m.accentHex },
          { geo: new THREE.BoxGeometry(0.342, 0.02, 0.278), pos: [x, 0.362, 0], colorHex: m.accentHex },
          { geo: new THREE.BoxGeometry(0.344, 0.044, 0.278), pos: [x, 0.686, 0], colorHex: m.accentHex }
        );
        // Transparent acrylic enclosure
        glassParts.push({
          geo: new THREE.BoxGeometry(0.312, 0.286, 0.238),
          pos: [x, 0.52, 0],
        });
        // UV-packed marquee quad (front face of upper window)
        pushMarqueeQuad(x, 0.598, 0.11, 0.268, 0.118, nIdx, neighbors.length, marqueePositions, marqueeNormals, marqueeUvs);

        // 12 static internal capsules
        for (let c = 0; c < NEIGHBOR_CAPSULES_PER_MACHINE; c++) {
          const layer = Math.floor(c / 6);
          const col = c % 3;
          const row = Math.floor((c % 6) / 3);
          const px = x - 0.08 + col * 0.08 + (rand() - 0.5) * 0.026;
          const py = 0.415 + layer * 0.068 + (rand() - 0.5) * 0.014;
          const pz = -0.045 + row * 0.085 + (rand() - 0.5) * 0.02;
          dummy.position.set(px, py, pz);
          dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          capBottomInst.setMatrixAt(capIdx, dummy.matrix);
          capTopInst.setMatrixAt(capIdx, dummy.matrix);
          const pal = GACHA_CAPSULE_PALETTES[CAPSULE_CATEGORIES[(c + index) % CAPSULE_CATEGORIES.length]];
          tmpColor.setHex(pal.bottomHex);
          capBottomInst.setColorAt(capIdx, tmpColor);
          tmpColor.setHex(pal.topHex);
          capTopInst.setColorAt(capIdx, tmpColor);
          capIdx++;
        }
      } else {
        // Retro dome neutral parts
        neutralParts.push(
          { geo: new THREE.CylinderGeometry(0.158, 0.162, 0.008, 18), pos: [x, 0.004, 0], colorHex: 0x1e293b },
          { geo: new THREE.CylinderGeometry(0.138, 0.114, 0.032, 18), pos: [x, 0.354, 0], colorHex: 0xe2e8f0 },
          { geo: new THREE.BoxGeometry(0.128, 0.116, 0.068), pos: [x, 0.126, 0.11], colorHex: 0xe2e8f0 },
          { geo: new THREE.BoxGeometry(0.146, 0.138, 0.024), pos: [x, 0.258, 0.124], colorHex: 0xe2e8f0 },
          { geo: new THREE.BoxGeometry(0.104, 0.022, 0.018), pos: [x, 0.236, 0.162], colorHex: 0xcbd5e1 },
          { geo: new THREE.CylinderGeometry(0.014, 0.018, 0.026, 12), pos: [x, 0.738, 0], colorHex: 0xe2e8f0 }
        );
        // Retro accent parts
        const darkHex = new THREE.Color(m.accentHex).multiplyScalar(0.68).getHex();
        accentParts.push(
          { geo: new THREE.CylinderGeometry(0.118, 0.156, 0.056, 18), pos: [x, 0.036, 0], colorHex: darkHex },
          { geo: new THREE.CylinderGeometry(0.112, 0.128, 0.276, 18), pos: [x, 0.202, 0], colorHex: m.accentHex },
          { geo: new THREE.BoxGeometry(0.132, 0.016, 0.088), pos: [x, 0.072, 0.145], colorHex: m.accentHex },
          { geo: new THREE.SphereGeometry(0.12, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.43), pos: [x, 0.642, 0], scale: [1, 0.72, 1], colorHex: m.accentHex }
        );
        // Glass dome
        glassParts.push({
          geo: new THREE.SphereGeometry(0.172, 18, 12),
          pos: [x, 0.518, 0],
        });
        // Plaque marquee quad positioned clear of the curved dome lid (z = 0.126)
        pushMarqueeQuad(x, 0.686, 0.128, 0.184, 0.068, nIdx, neighbors.length, marqueePositions, marqueeNormals, marqueeUvs);

        // 12 static internal capsules inside retro dome
        for (let c = 0; c < NEIGHBOR_CAPSULES_PER_MACHINE; c++) {
          const theta = rand() * Math.PI * 2;
          const r = 0.04 + rand() * 0.078;
          const px = x + Math.cos(theta) * r;
          const py = 0.44 + (c / NEIGHBOR_CAPSULES_PER_MACHINE) * 0.12;
          const pz = Math.sin(theta) * r;
          dummy.position.set(px, py, pz);
          dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
          capBottomInst.setMatrixAt(capIdx, dummy.matrix);
          capTopInst.setMatrixAt(capIdx, dummy.matrix);
          const pal = GACHA_CAPSULE_PALETTES[CAPSULE_CATEGORIES[(c + index) % CAPSULE_CATEGORIES.length]];
          tmpColor.setHex(pal.bottomHex);
          capBottomInst.setColorAt(capIdx, tmpColor);
          tmpColor.setHex(pal.topHex);
          capTopInst.setColorAt(capIdx, tmpColor);
          capIdx++;
        }
      }
    });

    capBottomInst.instanceMatrix.needsUpdate = true;
    capTopInst.instanceMatrix.needsUpdate = true;
    if (capBottomInst.instanceColor) capBottomInst.instanceColor.needsUpdate = true;
    if (capTopInst.instanceColor) capTopInst.instanceColor.needsUpdate = true;
    group.add(capBottomInst, capTopInst);

    const neutralMesh = new THREE.Mesh(
      mergeColoredParts(neutralParts),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.22 })
    );
    neutralMesh.name = 'hall_neighbors_neutral';
    group.add(neutralMesh);

    const accentMesh = new THREE.Mesh(
      mergeColoredParts(accentParts),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.18 })
    );
    accentMesh.name = 'hall_neighbors_accent';
    group.add(accentMesh);

    const glassMesh = new THREE.Mesh(
      mergeSimpleParts(glassParts),
      new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        roughness: 0.06,
        metalness: 0.12,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
      })
    );
    glassMesh.name = 'hall_neighbors_glass';
    glassMesh.renderOrder = 9;
    group.add(glassMesh);

    // 1 merged marquee strip across all neighbor machines
    const marqueeGeo = new THREE.BufferGeometry();
    marqueeGeo.setAttribute('position', new THREE.Float32BufferAttribute(marqueePositions, 3));
    marqueeGeo.setAttribute('normal', new THREE.Float32BufferAttribute(marqueeNormals, 3));
    marqueeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(marqueeUvs, 2));
    const marqueeStripTex = createNeighborMarqueeStripTexture(neighbors.map((n) => n.machine));
    const marqueeMesh = new THREE.Mesh(
      marqueeGeo,
      new THREE.MeshBasicMaterial({ map: marqueeStripTex ?? undefined, color: 0xffffff })
    );
    marqueeMesh.name = 'hall_neighbors_marquees';
    marqueeMesh.renderOrder = 6;
    group.add(marqueeMesh);
  }

  return {
    group,
    activeIndex,
    activeX,
    spacing: HALL_MACHINE_SPACING,
    neighborHitBoxes,
    dispose: () => disposeObject3D(group),
  };
}

function pushMarqueeQuad(
  cx: number,
  cy: number,
  cz: number,
  w: number,
  h: number,
  slotIndex: number,
  totalSlots: number,
  positions: number[],
  normals: number[],
  uvs: number[]
) {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const u0 = slotIndex / totalSlots;
  const u1 = (slotIndex + 1) / totalSlots;

  // Two CCW triangles facing +Z
  positions.push(
    cx - hw, cy - hh, cz,
    cx + hw, cy - hh, cz,
    cx + hw, cy + hh, cz,
    cx - hw, cy - hh, cz,
    cx + hw, cy + hh, cz,
    cx - hw, cy + hh, cz
  );
  for (let i = 0; i < 6; i++) {
    normals.push(0, 0, 1);
  }
  uvs.push(
    u0, 0,
    u1, 0,
    u1, 1,
    u0, 0,
    u1, 1,
    u0, 1
  );
}
