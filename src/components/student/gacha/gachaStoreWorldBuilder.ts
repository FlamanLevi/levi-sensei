/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Frustum-Culled 3D Japanese Gachapon Department Store World Builder (ガチャポンのデパート).
 * - Renders the entire 21-machine, 5-aisle department store in ~16-18 draw calls total!
 * - True per-machine & per-sign THREE.Frustum culling with bitmask dirty-checking (0 GC/frame).
 * - Seamless LOD0 -> Hero hot-swap via `activeSwappedMachineId`.
 * - Single shared 7×3 marquee atlas (1024×512) using InstancedBufferAttribute `aAtlasRect`.
 * - Terrazzo tile floor obeys GEMINI.md §5 (256×256 tile + RepeatWrapping).
 */

import * as THREE from 'three';
import { disposeObject3D } from '@/utils/classroom3d';
import {
  CAPSULE_RADIUS,
  GACHA_CAPSULE_PALETTES,
  type GachaCapsuleCategory,
} from './gachaMachineBuilder';
import {
  STORE_ROOM_HALF_D,
  STORE_ROOM_HALF_W,
  type GachaStoreLayout,
  type GachaStoreMachinePlacement,
} from './gachaStoreLayout';

const ATLAS_COLS = 7;
const ATLAS_ROWS = 3;
const CAPSULES_PER_BASIC_MACHINE = 10;
const CAPSULE_CATEGORIES: GachaCapsuleCategory[] = ['aura', 'avatar', 'kart', 'title', 'master'];

export interface GachaStoreWorldRig {
  group: THREE.Group;
  layout: GachaStoreLayout;
  highlightRing: THREE.Mesh;
  walkTargetRing: THREE.Mesh;
  updateVisibility: (
    frustum: THREE.Frustum,
    activeSwappedMachineId: string | null
  ) => { visibleBasicCount: number; culledCount: number };
  raycastMachine: (ray: THREE.Ray) => GachaStoreMachinePlacement | null;
  dispose: () => void;
}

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
    if (!nonIdx.getAttribute('normal')) nonIdx.computeVertexNormals();
    posV.set(p.pos[0], p.pos[1], p.pos[2]);
    if (p.rot) {
      euler.set(p.rot[0], p.rot[1], p.rot[2], 'XYZ');
      quat.setFromEuler(euler);
    } else {
      quat.identity();
    }
    if (p.scale) sclV.set(p.scale[0], p.scale[1], p.scale[2]);
    else sclV.set(1, 1, 1);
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

function mergeSimpleParts(
  parts: Array<{ geo: THREE.BufferGeometry; pos: [number, number, number]; scale?: [number, number, number] }>
): THREE.BufferGeometry {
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

function createTerrazzoTileTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Bright warm ivory Japanese mall terrazzo tile
    ctx.fillStyle = '#f8f6f0';
    ctx.fillRect(0, 0, 256, 256);

    // Subtle tile grout lines (2×2 grid per 256px tile)
    ctx.strokeStyle = '#e2dfd5';
    ctx.lineWidth = 4;
    ctx.strokeRect(0, 0, 128, 128);
    ctx.strokeRect(128, 0, 128, 128);
    ctx.strokeRect(0, 128, 128, 128);
    ctx.strokeRect(128, 128, 128, 128);

    // Cheerful subtle terrazzo chips
    const rand = seededRandom(55102);
    const chipCols = ['#cbd5e1', '#fde68a', '#fbcfe8', '#bae6fd', '#d6d3d1'];
    for (let i = 0; i < 95; i++) {
      ctx.fillStyle = chipCols[i % chipCols.length];
      ctx.beginPath();
      ctx.arc(rand() * 256, rand() * 256, 1.5 + rand() * 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 11);
  tex.needsUpdate = true;
  return tex;
}

function createWingSignTexture(
  nameEn: string,
  nameJa: string,
  accentHex: number
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const accentCss = hexToCss(accentHex, '#7c3aed');
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 512, 128);

    ctx.strokeStyle = accentCss;
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 502, 118);

    ctx.fillStyle = accentCss;
    ctx.fillRect(14, 14, 484, 52);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 32px sans-serif';
    ctx.fillText(nameEn.toUpperCase().slice(0, 20), 256, 40);

    ctx.fillStyle = '#fef08a';
    ctx.font = '900 28px sans-serif';
    ctx.fillText(nameJa.slice(0, 16), 256, 94);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createGrandArchTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 1024, 0);
    grad.addColorStop(0, '#4f46e5');
    grad.addColorStop(0.5, '#7c3aed');
    grad.addColorStop(1, '#ec4899');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 192);

    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 1008, 176);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 54px sans-serif';
    ctx.fillText('LEVI-SENSEI GACHAPON HALL', 512, 72);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 36px sans-serif';
    ctx.fillText('★ ガチャポン横丁 • 21 MACHINES ★', 512, 136);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createMarqueeAtlasTexture(
  placements: readonly GachaStoreMachinePlacement[],
  completionMap?: Record<string, boolean>
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const W = 1024;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    const cellW = W / ATLAS_COLS;
    const cellH = H / ATLAS_ROWS;

    placements.forEach((p, idx) => {
      if (idx >= ATLAS_COLS * ATLAS_ROWS) return;
      const col = idx % ATLAS_COLS;
      const row = Math.floor(idx / ATLAS_COLS);
      const x0 = col * cellW;
      const y0 = row * cellH;
      const accentCss = hexToCss(p.accentHex, '#e11d48');
      const isDone = Boolean(completionMap?.[p.machineId]);

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x0 + 2, y0 + 2, cellW - 4, cellH - 4);

      ctx.fillStyle = accentCss;
      ctx.fillRect(x0 + 4, y0 + 4, cellW - 8, 56);

      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.strokeRect(x0 + 5, y0 + 5, cellW - 10, 54);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 18px sans-serif';
      ctx.fillText(p.titleEn.toUpperCase().slice(0, 10), x0 + cellW * 0.5, y0 + 32);

      ctx.fillStyle = '#0f172a';
      drawRoundedRect(ctx, x0 + 10, y0 + 68, cellW - 20, 38, 12);
      ctx.fill();

      ctx.fillStyle = isDone ? '#4ade80' : '#fef08a';
      ctx.font = '900 20px sans-serif';
      ctx.fillText(isDone ? '✓ FULL' : `${p.costGold}G`, x0 + cellW * 0.5, y0 + 88);

      ctx.fillStyle = '#334155';
      ctx.font = '900 18px sans-serif';
      ctx.fillText(p.titleJa.slice(0, 7), x0 + cellW * 0.5, y0 + 136);
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function buildGachaStoreWorld(options: {
  layout: GachaStoreLayout;
  completionMap?: Record<string, boolean>;
}): GachaStoreWorldRig {
  const { layout, completionMap } = options;
  const { placements, wingBays } = layout;
  const maxMachines = Math.max(1, placements.length);

  const group = new THREE.Group();
  group.name = 'gacha_store_world';
  group.scale.set(1, 1, 1);

  // ---------------------------------------------------------------------------
  // 1. Terrazzo Tile Floor (1 draw call)
  // ---------------------------------------------------------------------------
  const floorTex = createTerrazzoTileTexture();
  const floorGeo = new THREE.PlaneGeometry(STORE_ROOM_HALF_W * 2 + 1.2, STORE_ROOM_HALF_D * 2 + 1.2);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: floorTex ?? undefined,
    roughness: 0.45,
    metalness: 0.04,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.name = 'store_terrazzo_floor';
  group.add(floorMesh);

  // ---------------------------------------------------------------------------
  // 2. Wing Aisle Carpet Runners (1 merged vertex-colored draw call)
  // ---------------------------------------------------------------------------
  const carpetParts: ColoredPart[] = wingBays.map((b) => ({
    geo: new THREE.BoxGeometry(b.carpetSizeX, 0.012, b.carpetSizeZ),
    pos: [b.carpetCenterX, 0.006, b.carpetCenterZ],
    colorHex: new THREE.Color(b.accentHex).lerp(new THREE.Color(0xffffff), 0.74).getHex(),
  }));
  const carpetMesh = new THREE.Mesh(
    mergeColoredParts(carpetParts),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.0 })
  );
  carpetMesh.name = 'store_carpet_runners';
  group.add(carpetMesh);

  // ---------------------------------------------------------------------------
  // 3. Perimeter Arcade Walls & Wainscoting (1 merged vertex-colored draw call)
  // ---------------------------------------------------------------------------
  const hw = STORE_ROOM_HALF_W;
  const hd = STORE_ROOM_HALF_D;
  const wallH = 2.95;
  const wallParts: ColoredPart[] = [
    // North, South, West, East upper walls
    { geo: new THREE.BoxGeometry(hw * 2 + 0.4, wallH, 0.25), pos: [0, wallH * 0.5, -hd], colorHex: 0xf1f5f9 },
    { geo: new THREE.BoxGeometry(hw * 2 + 0.4, wallH, 0.25), pos: [0, wallH * 0.5, hd], colorHex: 0xf1f5f9 },
    { geo: new THREE.BoxGeometry(0.25, wallH, hd * 2 + 0.4), pos: [-hw, wallH * 0.5, 0], colorHex: 0xf8fafc },
    { geo: new THREE.BoxGeometry(0.25, wallH, hd * 2 + 0.4), pos: [hw, wallH * 0.5, 0], colorHex: 0xf8fafc },
    // Cozy bright ceiling slab & 2 recessed light diffuser bars (0 extra draw calls)
    { geo: new THREE.BoxGeometry(hw * 2 + 0.4, 0.12, hd * 2 + 0.4), pos: [0, wallH + 0.06, 0], colorHex: 0xf8fafc },
    { geo: new THREE.BoxGeometry(0.42, 0.04, hd * 1.45), pos: [-1.1, wallH - 0.02, 0], colorHex: 0xfffbeb },
    { geo: new THREE.BoxGeometry(0.42, 0.04, hd * 1.45), pos: [1.1, wallH - 0.02, 0], colorHex: 0xfffbeb },
    // Warm honey-oak wainscoting band (y = 0..0.95m)
    { geo: new THREE.BoxGeometry(hw * 2 + 0.1, 0.95, 0.30), pos: [0, 0.475, -hd], colorHex: 0xfde68a },
    { geo: new THREE.BoxGeometry(hw * 2 + 0.1, 0.95, 0.30), pos: [0, 0.475, hd], colorHex: 0xfde68a },
    { geo: new THREE.BoxGeometry(0.30, 0.95, hd * 2 + 0.1), pos: [-hw, 0.475, 0], colorHex: 0xfde68a },
    { geo: new THREE.BoxGeometry(0.30, 0.95, hd * 2 + 0.1), pos: [hw, 0.475, 0], colorHex: 0xfde68a },
    // Colorful upper cornice band
    { geo: new THREE.BoxGeometry(hw * 2 + 0.1, 0.16, 0.34), pos: [0, 2.62, -hd], colorHex: 0x7c3aed },
    { geo: new THREE.BoxGeometry(hw * 2 + 0.1, 0.16, 0.34), pos: [0, 2.62, hd], colorHex: 0x7c3aed },
    { geo: new THREE.BoxGeometry(0.34, 0.16, hd * 2 + 0.1), pos: [-hw, 2.62, 0], colorHex: 0xec4899 },
    { geo: new THREE.BoxGeometry(0.34, 0.16, hd * 2 + 0.1), pos: [hw, 2.62, 0], colorHex: 0xf59e0b },
    // Grand Arch sign backing box (merged for 0 extra draw calls)
    { geo: new THREE.BoxGeometry(3.4, 0.66, 0.12), pos: [0, 2.24, -hd + 0.24], colorHex: 0x4f46e5 },
    // Wing sign backing boxes (merged for 0 extra draw calls)
    ...wingBays.map((b) => ({
      geo: new THREE.BoxGeometry(1.52, 0.38, 0.07),
      pos: [b.signX, b.signY, b.signZ] as [number, number, number],
      rot: [0, b.signRotY, 0] as [number, number, number],
      colorHex: 0x0f172a,
    })),
  ];
  const wallsMesh = new THREE.Mesh(
    mergeColoredParts(wallParts),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.04 })
  );
  wallsMesh.name = 'store_perimeter_walls';
  group.add(wallsMesh);

  // ---------------------------------------------------------------------------
  // 4. All 5 Waist-High Gachapon Counter Islands (1 merged vertex-colored draw call)
  // ---------------------------------------------------------------------------
  const counterParts: ColoredPart[] = [];
  for (const b of wingBays) {
    // Dark recessed plinth skirt (y = 0..0.41m)
    counterParts.push({
      geo: new THREE.BoxGeometry(b.counterSizeX - 0.06, 0.41, b.counterSizeZ - 0.06),
      pos: [b.counterCenterX, 0.205, b.counterCenterZ],
      colorHex: 0x334155,
    });
    // Maple countertop (y = 0.41..0.48m)
    counterParts.push({
      geo: new THREE.BoxGeometry(b.counterSizeX, 0.07, b.counterSizeZ),
      pos: [b.counterCenterX, 0.445, b.counterCenterZ],
      colorHex: 0xfef3c7,
    });
    // Wing accent edge trim
    counterParts.push({
      geo: new THREE.BoxGeometry(b.counterSizeX + 0.025, 0.032, b.counterSizeZ + 0.025),
      pos: [b.counterCenterX, 0.455, b.counterCenterZ],
      colorHex: b.accentHex,
    });
  }
  const countersMesh = new THREE.Mesh(
    mergeColoredParts(counterParts),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.08 })
  );
  countersMesh.name = 'store_counters';
  group.add(countersMesh);

  // ---------------------------------------------------------------------------
  // 5. North Grand Archway Sign Face (1 draw call)
  // ---------------------------------------------------------------------------
  const archTex = createGrandArchTexture();
  const archFaceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: archTex ?? undefined,
    emissive: 0xffffff,
    emissiveMap: archTex ?? undefined,
    emissiveIntensity: 0.25,
    roughness: 0.3,
  });
  const archSign = new THREE.Mesh(new THREE.PlaneGeometry(3.36, 0.62), archFaceMat);
  archSign.position.set(0, 2.24, -hd + 0.24 + 0.065);
  archSign.name = 'store_grand_arch_sign';
  group.add(archSign);

  // ---------------------------------------------------------------------------
  // 6. 5 Individually Frustum-Culled Hanging Wing Sign Faces (1 draw call each)
  // ---------------------------------------------------------------------------
  const wingSignMeshes: Array<{ mesh: THREE.Mesh; sphere: THREE.Sphere }> = [];
  const wingSignFaceGeo = new THREE.PlaneGeometry(1.48, 0.34);
  for (const b of wingBays) {
    const tex = createWingSignTexture(b.nameEn, b.nameJa, b.accentHex);
    const faceMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex ?? undefined,
      emissive: 0xffffff,
      emissiveMap: tex ?? undefined,
      emissiveIntensity: 0.26,
      roughness: 0.28,
    });
    const signMesh = new THREE.Mesh(wingSignFaceGeo, faceMat);
    signMesh.position.set(
      b.signX + Math.sin(b.signRotY) * 0.039,
      b.signY,
      b.signZ + Math.cos(b.signRotY) * 0.039
    );
    signMesh.rotation.y = b.signRotY;
    signMesh.name = `store_wing_sign_${b.wingId}`;
    group.add(signMesh);
    wingSignMeshes.push({
      mesh: signMesh,
      sphere: new THREE.Sphere(new THREE.Vector3(b.signX, b.signY, b.signZ), 0.95),
    });
  }

  // ---------------------------------------------------------------------------
  // 7. LOD0 Frustum-Culled Instanced Basic Machines (<= 8 draw calls for all 21!)
  // ---------------------------------------------------------------------------
  const modernNeutralGeo = mergeColoredParts([
    { geo: new THREE.BoxGeometry(0.326, 0.018, 0.305), pos: [0, 0.059, 0.022], colorHex: 0xf8fafc },
    { geo: new THREE.BoxGeometry(0.076, 0.144, 0.262), pos: [-0.126, 0.14, 0], colorHex: 0xf8fafc },
    { geo: new THREE.BoxGeometry(0.076, 0.144, 0.262), pos: [0.126, 0.14, 0], colorHex: 0xf8fafc },
    { geo: new THREE.BoxGeometry(0.178, 0.144, 0.13), pos: [0, 0.14, -0.062], colorHex: 0x0f172a },
    { geo: new THREE.BoxGeometry(0.33, 0.146, 0.264), pos: [0, 0.283, 0], colorHex: 0xf8fafc },
    { geo: new THREE.BoxGeometry(0.312, 0.014, 0.244), pos: [0, 0.379, 0], colorHex: 0xf8fafc },
    { geo: new THREE.BoxGeometry(0.31, 0.288, 0.014), pos: [0, 0.52, -0.118], colorHex: 0xf1f5f9 },
    { geo: new THREE.BoxGeometry(0.312, 0.02, 0.244), pos: [0, 0.718, 0], colorHex: 0xf8fafc },
    { geo: new THREE.CylinderGeometry(0.054, 0.054, 0.02, 12), pos: [-0.042, 0.281, 0.138], rot: [Math.PI / 2, 0, 0], colorHex: 0xe2e8f0 },
    { geo: new THREE.BoxGeometry(0.092, 0.022, 0.024), pos: [-0.042, 0.281, 0.155], colorHex: 0xf8fafc },
    { geo: new THREE.BoxGeometry(0.068, 0.102, 0.014), pos: [0.095, 0.285, 0.135], colorHex: 0xcbd5e1 },
  ]);
  const modernAccentGeo = mergeSimpleParts([
    { geo: new THREE.BoxGeometry(0.34, 0.036, 0.275), pos: [0, 0.032, 0] },
    { geo: new THREE.BoxGeometry(0.20, 0.028, 0.018), pos: [0, 0.078, 0.165] },
    { geo: new THREE.BoxGeometry(0.342, 0.02, 0.278), pos: [0, 0.362, 0] },
    { geo: new THREE.BoxGeometry(0.344, 0.044, 0.278), pos: [0, 0.686, 0] },
  ]);
  const modernGlassGeo = new THREE.BoxGeometry(0.312, 0.286, 0.238);
  modernGlassGeo.translate(0, 0.52, 0);

  const retroNeutralGeo = mergeColoredParts([
    { geo: new THREE.CylinderGeometry(0.158, 0.162, 0.008, 16), pos: [0, 0.004, 0], colorHex: 0x1e293b },
    { geo: new THREE.CylinderGeometry(0.138, 0.114, 0.032, 16), pos: [0, 0.354, 0], colorHex: 0xe2e8f0 },
    { geo: new THREE.BoxGeometry(0.128, 0.116, 0.068), pos: [0, 0.126, 0.11], colorHex: 0xe2e8f0 },
    { geo: new THREE.BoxGeometry(0.146, 0.138, 0.024), pos: [0, 0.258, 0.124], colorHex: 0xe2e8f0 },
    { geo: new THREE.BoxGeometry(0.104, 0.022, 0.018), pos: [0, 0.236, 0.162], colorHex: 0xcbd5e1 },
    { geo: new THREE.CylinderGeometry(0.014, 0.018, 0.026, 10), pos: [0, 0.738, 0], colorHex: 0xe2e8f0 },
  ]);
  const retroAccentGeo = mergeSimpleParts([
    { geo: new THREE.CylinderGeometry(0.118, 0.156, 0.056, 16), pos: [0, 0.036, 0] },
    { geo: new THREE.CylinderGeometry(0.112, 0.128, 0.276, 16), pos: [0, 0.202, 0] },
    { geo: new THREE.BoxGeometry(0.132, 0.016, 0.088), pos: [0, 0.072, 0.145] },
    { geo: new THREE.SphereGeometry(0.12, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.43), pos: [0, 0.642, 0], scale: [1, 0.72, 1] },
  ]);
  const retroGlassGeo = new THREE.SphereGeometry(0.172, 16, 12);
  retroGlassGeo.translate(0, 0.518, 0);

  const neutralMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.22 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22, metalness: 0.18 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    roughness: 0.06,
    metalness: 0.12,
    transparent: true,
    opacity: 0.21,
    depthWrite: false,
  });

  const makeInst = (geo: THREE.BufferGeometry, mat: THREE.Material, cap: number, name: string, initColor = false) => {
    const inst = new THREE.InstancedMesh(geo, mat, cap);
    inst.name = name;
    inst.count = 0;
    inst.frustumCulled = false;
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (initColor) {
      const c = new THREE.Color(0xffffff);
      for (let i = 0; i < cap; i++) inst.setColorAt(i, c);
      if (inst.instanceColor) inst.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    group.add(inst);
    return inst;
  };

  const modernNeutralInst = makeInst(modernNeutralGeo, neutralMat, maxMachines, 'basic_modern_neutral');
  const modernAccentInst = makeInst(modernAccentGeo, accentMat, maxMachines, 'basic_modern_accent', true);
  const modernGlassInst = makeInst(modernGlassGeo, glassMat, maxMachines, 'basic_modern_glass');
  modernGlassInst.renderOrder = 9;

  const retroNeutralInst = makeInst(retroNeutralGeo, neutralMat, maxMachines, 'basic_retro_neutral');
  const retroAccentInst = makeInst(retroAccentGeo, accentMat, maxMachines, 'basic_retro_accent', true);
  const retroGlassInst = makeInst(retroGlassGeo, glassMat, maxMachines, 'basic_retro_glass');
  retroGlassInst.renderOrder = 9;

  // Static internal capsules (10/machine max)
  const totalCaps = maxMachines * CAPSULES_PER_BASIC_MACHINE;
  const capBottomGeo = new THREE.SphereGeometry(CAPSULE_RADIUS * 0.94, 8, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const capTopGeo = new THREE.SphereGeometry(CAPSULE_RADIUS * 0.95, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  const capBottomMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.24, metalness: 0.08 });
  const capTopMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.18, metalness: 0.04, transparent: true, opacity: 0.85 });
  const basicCapBottomInst = makeInst(capBottomGeo, capBottomMat, totalCaps, 'basic_capsules_bottom', true);
  const basicCapTopInst = makeInst(capTopGeo, capTopMat, totalCaps, 'basic_capsules_top', true);

  // Shared 7×3 Marquee Atlas InstancedMesh (1 draw call for all 21 marquees)
  const marqueeGeo = new THREE.PlaneGeometry(1, 1);
  const atlasRectArr = new Float32Array(maxMachines * 4);
  const atlasRectAttr = new THREE.InstancedBufferAttribute(atlasRectArr, 4);
  atlasRectAttr.setUsage(THREE.DynamicDrawUsage);
  marqueeGeo.setAttribute('aAtlasRect', atlasRectAttr);

  const atlasTex = createMarqueeAtlasTexture(placements, completionMap);
  const marqueeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, map: atlasTex ?? undefined });
  marqueeMat.customProgramCacheKey = () => 'gacha-store-marquee-atlas-v1';
  marqueeMat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      `attribute vec4 aAtlasRect;\n` +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        #ifdef USE_MAP
          vMapUv = aAtlasRect.xy + vMapUv * aAtlasRect.zw;
        #endif`
      );
  };
  const marqueeInst = makeInst(marqueeGeo, marqueeMat, maxMachines, 'basic_marquee_atlas');
  marqueeInst.renderOrder = 6;

  // Pre-compute per-machine bounds & local capsule matrices (0 GC during culling)
  const machineSpheres: THREE.Sphere[] = [];
  const machineBoxes: THREE.Box3[] = [];
  const localCapOffsets: Array<Array<{ mat: THREE.Matrix4; bottomHex: number; topHex: number }>> = [];
  const _tmpDummy = new THREE.Object3D();

  placements.forEach((p, idx) => {
    machineSpheres.push(new THREE.Sphere(new THREE.Vector3(p.x, 0.86, p.z), 0.65));
    machineBoxes.push(
      new THREE.Box3(
        new THREE.Vector3(p.x - 0.24, p.y, p.z - 0.24),
        new THREE.Vector3(p.x + 0.24, p.y + 0.78, p.z + 0.24)
      )
    );

    const rand = seededRandom((idx + 1) * 7717);
    const list: Array<{ mat: THREE.Matrix4; bottomHex: number; topHex: number }> = [];
    for (let c = 0; c < CAPSULES_PER_BASIC_MACHINE; c++) {
      if (p.style === 'modern') {
        const layer = Math.floor(c / 5);
        const col = c % 3;
        const row = Math.floor((c % 5) / 3);
        _tmpDummy.position.set(
          -0.08 + col * 0.08 + (rand() - 0.5) * 0.025,
          0.415 + layer * 0.068 + (rand() - 0.5) * 0.015,
          -0.045 + row * 0.08 + (rand() - 0.5) * 0.02
        );
      } else {
        const theta = rand() * Math.PI * 2;
        const r = 0.04 + rand() * 0.075;
        _tmpDummy.position.set(
          Math.cos(theta) * r,
          0.44 + (c / CAPSULES_PER_BASIC_MACHINE) * 0.12,
          Math.sin(theta) * r
        );
      }
      _tmpDummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
      _tmpDummy.scale.setScalar(1);
      _tmpDummy.updateMatrix();
      const pal = GACHA_CAPSULE_PALETTES[CAPSULE_CATEGORIES[(c + idx) % CAPSULE_CATEGORIES.length]];
      list.push({
        mat: _tmpDummy.matrix.clone(),
        bottomHex: pal.bottomHex,
        topHex: pal.topHex,
      });
    }
    localCapOffsets.push(list);
  });

  // ---------------------------------------------------------------------------
  // 8. Interactive Floor Markers (2 lightweight meshes)
  // ---------------------------------------------------------------------------
  const highlightGeo = new THREE.RingGeometry(0.32, 0.44, 28);
  highlightGeo.rotateX(-Math.PI / 2);
  const highlightRing = new THREE.Mesh(
    highlightGeo,
    new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.88, depthWrite: false })
  );
  highlightRing.position.y = 0.016;
  highlightRing.visible = false;
  highlightRing.name = 'store_interact_ring';
  group.add(highlightRing);

  const walkGeo = new THREE.RingGeometry(0.18, 0.28, 24);
  walkGeo.rotateX(-Math.PI / 2);
  const walkTargetRing = new THREE.Mesh(
    walkGeo,
    new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.78, depthWrite: false })
  );
  walkTargetRing.position.y = 0.018;
  walkTargetRing.visible = false;
  walkTargetRing.name = 'store_walk_target_ring';
  group.add(walkTargetRing);

  // Scratch math objects & visibility bitmask cache (0 GC/frame)
  const _mRoot = new THREE.Matrix4();
  const _mCap = new THREE.Matrix4();
  const _mMarquee = new THREE.Matrix4();
  const _pos = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _scale = new THREE.Vector3();
  const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const _xAxis = new THREE.Vector3(1, 0, 0);
  const _color = new THREE.Color();
  const _hitPt = new THREE.Vector3();

  let lastMask = -1;
  let lastSwappedId: string | null | undefined = undefined;
  let lastVisibleCount = 0;
  let lastCulledCount = 0;

  const updateVisibility = (
    frustum: THREE.Frustum,
    activeSwappedMachineId: string | null
  ): { visibleBasicCount: number; culledCount: number } => {
    // 1. Frustum-cull individual overhead hanging wing signs
    for (let i = 0; i < wingSignMeshes.length; i++) {
      const ws = wingSignMeshes[i];
      ws.mesh.visible = frustum.intersectsSphere(ws.sphere);
    }

    // 2. Compute visibility bitmask for all 21 machines
    let mask = 0;
    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      if (p.machineId === activeSwappedMachineId) continue;
      if (frustum.intersectsSphere(machineSpheres[i])) {
        mask |= 1 << i;
      }
    }

    if (mask === lastMask && activeSwappedMachineId === lastSwappedId) {
      return { visibleBasicCount: lastVisibleCount, culledCount: lastCulledCount };
    }
    lastMask = mask;
    lastSwappedId = activeSwappedMachineId;

    let modIdx = 0;
    let retIdx = 0;
    let marIdx = 0;
    let capIdx = 0;
    let visCount = 0;

    for (let i = 0; i < placements.length; i++) {
      if ((mask & (1 << i)) === 0) continue;
      visCount++;
      const p = placements[i];

      _pos.set(p.x, p.y, p.z);
      _euler.set(0, p.rotY, 0);
      _quat.setFromEuler(_euler);
      _scale.set(1, 1, 1);
      _mRoot.compose(_pos, _quat, _scale);

      if (p.style === 'modern') {
        modernNeutralInst.setMatrixAt(modIdx, _mRoot);
        modernAccentInst.setMatrixAt(modIdx, _mRoot);
        modernAccentInst.setColorAt(modIdx, _color.setHex(p.accentHex));
        modernGlassInst.setMatrixAt(modIdx, _mRoot);
        modIdx++;

        // Modern marquee card local offset (0, 0.598, 0.112), size 0.268×0.118
        _pos.set(0, 0.598, 0.112);
        _quat.identity();
        _scale.set(0.268, 0.118, 1);
      } else {
        retroNeutralInst.setMatrixAt(retIdx, _mRoot);
        retroAccentInst.setMatrixAt(retIdx, _mRoot);
        retroAccentInst.setColorAt(retIdx, _color.setHex(p.accentHex));
        retroGlassInst.setMatrixAt(retIdx, _mRoot);
        retIdx++;

        // Retro plaque local offset (0, 0.686, 0.128), size 0.184×0.068
        _pos.set(0, 0.686, 0.128);
        _quat.setFromAxisAngle(_xAxis, -0.24);
        _scale.set(0.184, 0.068, 1);
      }

      _mMarquee.compose(_pos, _quat, _scale);
      _mMarquee.premultiply(_mRoot);
      marqueeInst.setMatrixAt(marIdx, _mMarquee);

      const col = i % ATLAS_COLS;
      const row = Math.floor(i / ATLAS_COLS);
      const uScale = 1 / ATLAS_COLS;
      const vScale = 1 / ATLAS_ROWS;
      atlasRectArr[marIdx * 4 + 0] = col * uScale;
      atlasRectArr[marIdx * 4 + 1] = 1.0 - (row + 1) * vScale; // flipY = true
      atlasRectArr[marIdx * 4 + 2] = uScale;
      atlasRectArr[marIdx * 4 + 3] = vScale;
      marIdx++;

      // Static internal capsules
      const caps = localCapOffsets[i];
      for (let c = 0; c < caps.length; c++) {
        _mCap.multiplyMatrices(_mRoot, caps[c].mat);
        basicCapBottomInst.setMatrixAt(capIdx, _mCap);
        basicCapTopInst.setMatrixAt(capIdx, _mCap);
        basicCapBottomInst.setColorAt(capIdx, _color.setHex(caps[c].bottomHex));
        basicCapTopInst.setColorAt(capIdx, _color.setHex(caps[c].topHex));
        capIdx++;
      }
    }

    modernNeutralInst.count = modIdx;
    modernAccentInst.count = modIdx;
    modernGlassInst.count = modIdx;
    modernNeutralInst.visible = modIdx > 0;
    modernAccentInst.visible = modIdx > 0;
    modernGlassInst.visible = modIdx > 0;
    if (modIdx > 0) {
      modernNeutralInst.instanceMatrix.needsUpdate = true;
      modernAccentInst.instanceMatrix.needsUpdate = true;
      modernGlassInst.instanceMatrix.needsUpdate = true;
      if (modernAccentInst.instanceColor) modernAccentInst.instanceColor.needsUpdate = true;
    }

    retroNeutralInst.count = retIdx;
    retroAccentInst.count = retIdx;
    retroGlassInst.count = retIdx;
    retroNeutralInst.visible = retIdx > 0;
    retroAccentInst.visible = retIdx > 0;
    retroGlassInst.visible = retIdx > 0;
    if (retIdx > 0) {
      retroNeutralInst.instanceMatrix.needsUpdate = true;
      retroAccentInst.instanceMatrix.needsUpdate = true;
      retroGlassInst.instanceMatrix.needsUpdate = true;
      if (retroAccentInst.instanceColor) retroAccentInst.instanceColor.needsUpdate = true;
    }

    marqueeInst.count = marIdx;
    marqueeInst.visible = marIdx > 0;
    if (marIdx > 0) {
      marqueeInst.instanceMatrix.needsUpdate = true;
      atlasRectAttr.needsUpdate = true;
    }

    basicCapBottomInst.count = capIdx;
    basicCapTopInst.count = capIdx;
    basicCapBottomInst.visible = capIdx > 0;
    basicCapTopInst.visible = capIdx > 0;
    if (capIdx > 0) {
      basicCapBottomInst.instanceMatrix.needsUpdate = true;
      basicCapTopInst.instanceMatrix.needsUpdate = true;
      if (basicCapBottomInst.instanceColor) basicCapBottomInst.instanceColor.needsUpdate = true;
      if (basicCapTopInst.instanceColor) basicCapTopInst.instanceColor.needsUpdate = true;
    }

    lastVisibleCount = visCount;
    lastCulledCount = placements.length - visCount;
    return { visibleBasicCount: visCount, culledCount: lastCulledCount };
  };

  const raycastMachine = (ray: THREE.Ray): GachaStoreMachinePlacement | null => {
    let best: GachaStoreMachinePlacement | null = null;
    let bestDistSq = Infinity;
    for (let i = 0; i < placements.length; i++) {
      if (ray.intersectBox(machineBoxes[i], _hitPt)) {
        const dSq = ray.origin.distanceToSquared(_hitPt);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          best = placements[i];
        }
      }
    }
    return best;
  };

  return {
    group,
    layout,
    highlightRing,
    walkTargetRing,
    updateVisibility,
    raycastMachine,
    dispose: () => disposeObject3D(group),
  };
}
