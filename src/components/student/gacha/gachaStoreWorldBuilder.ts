/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Frustum-Culled 3D Japanese Rakkyoku / Bandai Gashapon Station World Builder.
 * - Multi-aisle shop with central double-sided gondola island, white partition spine,
 *   warm light-oak wood-plank floor (256x256 RepeatWrapping tile), bright white walls,
 *   aisle-aligned flush ceiling LED panels, stabilizer feet, end-cap dividers,
 *   and a vintage walnut-and-crimson Retro Showcase Pedestal.
 * - 3-high flush-stacked Bandai cabinets: 21 active middle-row machines + 52 decorative
 *   top/bottom window-dressing units (73 total) in <= 19 draw calls via InstancedMesh
 *   and a single 6x6 DP Poster Atlas (21 active + 15 decorative themes).
 * - True per-unit & per-sign THREE.Frustum culling with 3x30-bit bitmask dirty-checking
 *   (supports up to 90 units with 0 GC/frame).
 * - Seamless LOD0 -> Hero hot-swap via `activeSwappedMachineId` (decorative slots never hide).
 */

import * as THREE from 'three';
import { disposeObject3D } from '@/utils/classroom3d';
import {
  CAPSULE_RADIUS,
  createBandaiControlPanelTexture,
  GACHA_CAPSULE_PALETTES,
  type GachaCapsuleCategory,
} from './gachaMachineBuilder';
import {
  DECORATIVE_WINDOW_THEMES,
  STORE_ROOM_HALF_D,
  STORE_ROOM_HALF_W,
  type GachaStoreLayout,
  type GachaStoreMachinePlacement,
} from './gachaStoreLayout';

const ATLAS_COLS = 6;
const ATLAS_ROWS = 6; // 36 cells: 0..20 active shop posters + 21..35 decorative themes
const CAPSULES_PER_BASIC_MACHINE = 6;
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

interface UnifiedSlot {
  isActive: boolean;
  machineId: string | null;
  style: 'modern' | 'retro';
  x: number;
  y: number;
  z: number;
  rotY: number;
  accentHex: number;
  atlasCell: number;
}

interface AtlasEntry {
  titleEn: string;
  titleJa: string;
  accentHex: number;
  priceLabel: string;
  isActive: boolean;
  isComplete: boolean;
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

/**
 * 256x256 warm light-oak staggered wood-plank tile (RepeatWrapping, GEMINI.md §5).
 */
function createWoodPlankTileTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#e5cba4';
    ctx.fillRect(0, 0, 256, 256);

    const rand = seededRandom(88421);
    const plankCount = 4;
    const plankW = 256 / plankCount;
    const plankShades = ['#e8cfa9', '#dfc296', '#ecd6b4', '#d8b88a'];

    for (let col = 0; col < plankCount; col++) {
      const x0 = col * plankW;
      const offset = (col % 2) * 128;

      for (let seg = -1; seg <= 1; seg++) {
        const y0 = seg * 256 + offset;
        ctx.fillStyle = plankShades[(col + Math.abs(seg)) % plankShades.length];
        ctx.fillRect(x0, y0, plankW, 256);

        for (let g = 0; g < 16; g++) {
          const gx = x0 + rand() * plankW;
          const gw = 1 + rand() * 2.2;
          ctx.fillStyle = rand() > 0.5 ? 'rgba(146, 100, 52, 0.08)' : 'rgba(255, 244, 224, 0.14)';
          ctx.fillRect(gx, y0, gw, 256);
        }

        ctx.fillStyle = 'rgba(120, 82, 44, 0.28)';
        ctx.fillRect(x0, y0, plankW, 2);
      }

      ctx.fillStyle = 'rgba(120, 82, 44, 0.24)';
      ctx.fillRect(x0, 0, 2, 256);
      ctx.fillStyle = 'rgba(255, 248, 232, 0.30)';
      ctx.fillRect(x0 + 2, 0, 1, 256);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7, 9);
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
    const accentCss = hexToCss(accentHex, '#dc2626');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 512, 128);

    ctx.fillStyle = accentCss;
    ctx.fillRect(0, 0, 512, 62);

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, 506, 122);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 32px sans-serif';
    ctx.fillText(nameEn.toUpperCase().slice(0, 20), 256, 33);

    ctx.fillStyle = '#0f172a';
    ctx.font = '900 30px sans-serif';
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
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 1024, 192);

    ctx.fillStyle = '#dc2626';
    ctx.fillRect(0, 0, 1024, 106);

    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 106, 1024, 10);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 54px sans-serif';
    ctx.fillText('LEVI GASHAPON STATION', 512, 56);

    ctx.fillStyle = '#0f172a';
    ctx.font = '900 36px sans-serif';
    ctx.fillText('★ ガシャポンステーション • 21 MACHINES ★', 512, 154);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 1024x1024 vibrant Bandai-style DP Display Poster Atlas (6 cols x 6 rows = 36 cells).
 * - Cells 0..20: Active middle-row shop machines (`★ PLAY ★`, bold red/gold `G` coin pill)
 * - Cells 21..35: 15 unrelated window-dressing themes (`¥300`/`¥400`, soft matte veil)
 */
function createMarqueeAtlasTexture(entries: readonly AtlasEntry[]): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const W = 1024;
  const H = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, W, H);

    const cellW = W / ATLAS_COLS;
    const cellH = H / ATLAS_ROWS;

    entries.forEach((p, idx) => {
      if (idx >= ATLAS_COLS * ATLAS_ROWS) return;
      const col = idx % ATLAS_COLS;
      const row = Math.floor(idx / ATLAS_COLS);
      const x0 = col * cellW;
      const y0 = row * cellH;
      const accentCss = hexToCss(p.accentHex, '#e11d48');

      const grad = ctx.createLinearGradient(x0, y0, x0 + cellW, y0 + cellH);
      grad.addColorStop(0, accentCss);
      grad.addColorStop(0.55, '#fef08a');
      grad.addColorStop(1, '#ffffff');
      ctx.fillStyle = grad;
      ctx.fillRect(x0 + 2, y0 + 2, cellW - 4, cellH - 4);

      // Diagonal white starburst band
      ctx.fillStyle = 'rgba(255,255,255,0.40)';
      ctx.beginPath();
      ctx.moveTo(x0 + 2, y0 + 50);
      ctx.lineTo(x0 + cellW - 2, y0 + 24);
      ctx.lineTo(x0 + cellW - 2, y0 + 84);
      ctx.lineTo(x0 + 2, y0 + 110);
      ctx.closePath();
      ctx.fill();

      // Top white brand header bar
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x0 + 2, y0 + 2, cellW - 4, 24);
      ctx.fillStyle = p.isActive ? '#dc2626' : '#64748b';
      ctx.fillRect(x0 + 6, y0 + 5, 58, 18);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 9px sans-serif';
      ctx.fillText('GASHAPON', x0 + 35, y0 + 14);

      ctx.fillStyle = p.isActive ? '#1d4ed8' : '#475569';
      ctx.font = '900 9px sans-serif';
      ctx.fillText(
        p.isActive ? (p.isComplete ? '✓ FULL' : '★ PLAY ★') : 'CAPSULE',
        x0 + cellW - 36,
        y0 + 14
      );

      // Bold headline
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 18px sans-serif';
      ctx.fillText(p.titleEn.toUpperCase().slice(0, 10), x0 + cellW * 0.5, y0 + 50);

      // Japanese subtitle pill
      ctx.fillStyle = accentCss;
      drawRoundedRect(ctx, x0 + 10, y0 + 65, cellW - 20, 26, 7);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 14px sans-serif';
      ctx.fillText(p.titleJa.slice(0, 8), x0 + cellW * 0.5, y0 + 78);

      // Cute illustrated capsule trio
      const capColors = ['#ef4444', '#3b82f6', '#22c55e'];
      for (let c = 0; c < 3; c++) {
        const cx = x0 + 44 + c * 41;
        const cy = y0 + 114 + (c === 1 ? -5 : 2);
        ctx.fillStyle = capColors[(c + idx) % capColors.length];
        ctx.beginPath();
        ctx.arc(cx, cy, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.beginPath();
        ctx.arc(cx, cy, 13, Math.PI, 0);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - 13, cy);
        ctx.lineTo(cx + 13, cy);
        ctx.stroke();
      }

      // Price pill: bold red/gold for active middle-row shop machines, muted gray-crimson for window dressing
      ctx.fillStyle = p.isActive ? (p.isComplete ? '#16a34a' : '#dc2626') : '#475569';
      drawRoundedRect(ctx, x0 + 34, y0 + 136, cellW - 68, 25, 11);
      ctx.fill();
      ctx.strokeStyle = p.isActive ? '#fef08a' : '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 14px sans-serif';
      ctx.fillText(p.isActive && p.isComplete ? 'COMPLETE' : p.priceLabel, x0 + cellW * 0.5, y0 + 148.5);

      // Soft matte veil over decorative top/bottom window dressing so the eye-level middle row pops clearly
      if (!p.isActive) {
        ctx.fillStyle = 'rgba(248, 250, 252, 0.22)';
        ctx.fillRect(x0 + 2, y0 + 2, cellW - 4, cellH - 4);
      }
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
  const {
    placements,
    decorativeSlots,
    columnFeet,
    dividerPanels,
    centralSpine,
    retroPedestal,
    wingBays,
  } = layout;

  const atlasEntries: AtlasEntry[] = [
    ...placements.map((p) => ({
      titleEn: p.titleEn,
      titleJa: p.titleJa,
      accentHex: p.accentHex,
      priceLabel: `${p.costGold}G`,
      isActive: true,
      isComplete: Boolean(completionMap?.[p.machineId]),
    })),
    ...DECORATIVE_WINDOW_THEMES.map((theme) => ({
      titleEn: theme.en,
      titleJa: theme.ja,
      accentHex: theme.accentHex,
      priceLabel: theme.yenLabel,
      isActive: false,
      isComplete: false,
    })),
  ];

  const activeAtlasBase = placements.length;
  const unifiedSlots: UnifiedSlot[] = [
    ...placements.map((p, idx) => ({
      isActive: true,
      machineId: p.machineId,
      style: p.style,
      x: p.x,
      y: p.y,
      z: p.z,
      rotY: p.rotY,
      accentHex: p.accentHex,
      atlasCell: idx,
    })),
    ...decorativeSlots.map((d) => ({
      isActive: false,
      machineId: null,
      style: 'modern' as const,
      x: d.x,
      y: d.y,
      z: d.z,
      rotY: d.rotY,
      accentHex: d.accentHex,
      atlasCell: activeAtlasBase + (d.themeIndex % DECORATIVE_WINDOW_THEMES.length),
    })),
  ];

  // Supports up to 90 units via 3 x 30-bit integer words (bits 0..29, 30..59, 60..89)
  const slotCount = Math.min(90, unifiedSlots.length);
  const maxUnits = Math.max(1, slotCount);

  const group = new THREE.Group();
  group.name = 'gacha_store_world';
  group.scale.set(1, 1, 1);

  // ---------------------------------------------------------------------------
  // 1. Warm Light-Oak Wood-Plank Floor (1 draw call, no aisle carpets!)
  // ---------------------------------------------------------------------------
  const floorTex = createWoodPlankTileTexture();
  const floorGeo = new THREE.PlaneGeometry(STORE_ROOM_HALF_W * 2 + 0.8, STORE_ROOM_HALF_D * 2 + 0.8);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: floorTex ?? undefined,
    roughness: 0.56,
    metalness: 0.02,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.name = 'store_wood_floor';
  group.add(floorMesh);

  // ---------------------------------------------------------------------------
  // 2. Clean White Walls, Ceiling LED Panels, Central Spine, Feet, Dividers & Retro Pedestal
  //    (1 merged vertex-colored draw call)
  // ---------------------------------------------------------------------------
  const hw = STORE_ROOM_HALF_W;
  const hd = STORE_ROOM_HALF_D;
  const wallH = 2.85;
  const archParts: ColoredPart[] = [
    // Crisp white perimeter retail walls
    { geo: new THREE.BoxGeometry(hw * 2 + 0.36, wallH, 0.22), pos: [0, wallH * 0.5, -hd], colorHex: 0xf8fafc },
    { geo: new THREE.BoxGeometry(hw * 2 + 0.36, wallH, 0.22), pos: [0, wallH * 0.5, hd], colorHex: 0xf8fafc },
    { geo: new THREE.BoxGeometry(0.22, wallH, hd * 2 + 0.36), pos: [-hw, wallH * 0.5, 0], colorHex: 0xf8fafc },
    { geo: new THREE.BoxGeometry(0.22, wallH, hd * 2 + 0.36), pos: [hw, wallH * 0.5, 0], colorHex: 0xf8fafc },
    // Pale-gray protective baseboard molding (y = 0..0.10m)
    { geo: new THREE.BoxGeometry(hw * 2 + 0.04, 0.10, 0.25), pos: [0, 0.05, -hd], colorHex: 0xe2e8f0 },
    { geo: new THREE.BoxGeometry(hw * 2 + 0.04, 0.10, 0.25), pos: [0, 0.05, hd], colorHex: 0xe2e8f0 },
    { geo: new THREE.BoxGeometry(0.25, 0.10, hd * 2 + 0.04), pos: [-hw, 0.05, 0], colorHex: 0xe2e8f0 },
    { geo: new THREE.BoxGeometry(0.25, 0.10, hd * 2 + 0.04), pos: [hw, 0.05, 0], colorHex: 0xe2e8f0 },
    // Bright white flat retail ceiling slab
    { geo: new THREE.BoxGeometry(hw * 2 + 0.36, 0.10, hd * 2 + 0.36), pos: [0, wallH + 0.05, 0], colorHex: 0xffffff },
    // 4 flush rectangular LED ceiling light panels aligned down West & East aisles
    ...([
      [-1.02, -0.95],
      [1.02, -0.95],
      [-1.02, 0.85],
      [1.02, 0.85],
    ] as Array<[number, number]>).flatMap(([lx, lz]) => [
      { geo: new THREE.BoxGeometry(0.64, 0.02, 1.31), pos: [lx, wallH - 0.008, lz] as [number, number, number], colorHex: 0xe2e8f0 },
      { geo: new THREE.BoxGeometry(0.58, 0.024, 1.25), pos: [lx, wallH - 0.012, lz] as [number, number, number], colorHex: 0xfffef5 },
    ]),
    // Clean white central partition spine separating the back-to-back gondola island faces
    {
      geo: new THREE.BoxGeometry(centralSpine.sizeX, 2.12, centralSpine.sizeZ),
      pos: [centralSpine.x, 1.06, centralSpine.z],
      colorHex: 0xf8fafc,
    },
    // North Grand Header backing box
    { geo: new THREE.BoxGeometry(2.60, 0.44, 0.08), pos: [0, 2.52, -hd + 0.15], colorHex: 0xdc2626 },
    // Wing sign backing boxes
    ...wingBays.map((b) => ({
      geo: new THREE.BoxGeometry(1.18, 0.28, 0.05),
      pos: [b.signX, b.signY, b.signZ] as [number, number, number],
      rot: [0, b.signRotY, 0] as [number, number, number],
      colorHex: 0xffffff,
    })),
    // White stabilizer floor feet under every 3-high Bandai column
    ...columnFeet.flatMap((cf) => {
      const fx = Math.sin(cf.rotY);
      const fz = Math.cos(cf.rotY);
      return [
        {
          geo: new THREE.BoxGeometry(0.326, 0.058, 0.30),
          pos: [cf.x + fx * 0.01, 0.029, cf.z + fz * 0.01] as [number, number, number],
          rot: [0, cf.rotY, 0] as [number, number, number],
          colorHex: 0xf1f5f9,
        },
        {
          geo: new THREE.BoxGeometry(0.326, 0.022, 0.08),
          pos: [cf.x + fx * 0.175, 0.011, cf.z + fz * 0.175] as [number, number, number],
          rot: [0, cf.rotY, 0] as [number, number, number],
          colorHex: 0xe2e8f0,
        },
      ];
    }),
    // Clean white vertical end-cap divider walls framing each bank + crimson top clip
    ...dividerPanels.flatMap((dp) => [
      {
        geo: new THREE.BoxGeometry(0.035, 2.12, 0.32),
        pos: [dp.x, 1.06, dp.z] as [number, number, number],
        rot: [0, dp.rotY, 0] as [number, number, number],
        colorHex: 0xf8fafc,
      },
      {
        geo: new THREE.BoxGeometry(0.042, 0.035, 0.33),
        pos: [dp.x, 2.135, dp.z] as [number, number, number],
        rot: [0, dp.rotY, 0] as [number, number, number],
        colorHex: 0xdc2626,
      },
    ]),
    // Vintage Walnut Wood & Crimson Showcase Pedestal for the Retro Showa Mystery Dome
    {
      geo: new THREE.BoxGeometry(retroPedestal.sizeX - 0.04, retroPedestal.height - 0.06, retroPedestal.sizeZ - 0.04),
      pos: [retroPedestal.x, (retroPedestal.height - 0.06) * 0.5, retroPedestal.z],
      colorHex: 0x5c3a21,
    },
    {
      geo: new THREE.BoxGeometry(retroPedestal.sizeX + 0.02, 0.03, retroPedestal.sizeZ + 0.02),
      pos: [retroPedestal.x, 0.015, retroPedestal.z],
      colorHex: 0x3b2314,
    },
    {
      geo: new THREE.BoxGeometry(retroPedestal.sizeX, 0.045, retroPedestal.sizeZ),
      pos: [retroPedestal.x, retroPedestal.height - 0.0225, retroPedestal.z],
      colorHex: 0xb91c1c,
    },
    {
      geo: new THREE.BoxGeometry(retroPedestal.sizeX + 0.02, 0.016, retroPedestal.sizeZ + 0.02),
      pos: [retroPedestal.x, retroPedestal.height - 0.052, retroPedestal.z],
      colorHex: 0xfbbf24,
    },
  ];
  const wallsMesh = new THREE.Mesh(
    mergeColoredParts(archParts),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.04 })
  );
  wallsMesh.name = 'store_architecture';
  group.add(wallsMesh);

  // ---------------------------------------------------------------------------
  // 3. North Grand Header Banner Face (1 draw call)
  // ---------------------------------------------------------------------------
  const archTex = createGrandArchTexture();
  const archFaceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: archTex ?? undefined,
    emissive: 0xffffff,
    emissiveMap: archTex ?? undefined,
    emissiveIntensity: 0.16,
    roughness: 0.32,
  });
  const archSign = new THREE.Mesh(new THREE.PlaneGeometry(2.56, 0.40), archFaceMat);
  archSign.position.set(0, 2.52, -hd + 0.15 + 0.044);
  archSign.name = 'store_grand_arch_sign';
  group.add(archSign);

  // ---------------------------------------------------------------------------
  // 4. 5 Individually Frustum-Culled Wing Sign Faces (1 draw call each)
  // ---------------------------------------------------------------------------
  const wingSignMeshes: Array<{ mesh: THREE.Mesh; sphere: THREE.Sphere }> = [];
  const wingSignFaceGeo = new THREE.PlaneGeometry(1.14, 0.24);
  for (const b of wingBays) {
    const tex = createWingSignTexture(b.nameEn, b.nameJa, b.accentHex);
    const faceMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex ?? undefined,
      emissive: 0xffffff,
      emissiveMap: tex ?? undefined,
      emissiveIntensity: 0.14,
      roughness: 0.30,
    });
    const signMesh = new THREE.Mesh(wingSignFaceGeo, faceMat);
    signMesh.position.set(
      b.signX + Math.sin(b.signRotY) * 0.028,
      b.signY,
      b.signZ + Math.cos(b.signRotY) * 0.028
    );
    signMesh.rotation.y = b.signRotY;
    signMesh.name = `store_wing_sign_${b.wingId}`;
    group.add(signMesh);
    wingSignMeshes.push({
      mesh: signMesh,
      sphere: new THREE.Sphere(new THREE.Vector3(b.signX, b.signY, b.signZ), 0.85),
    });
  }

  // ---------------------------------------------------------------------------
  // 5. Authentic LOD0 Bandai Gashapon Station Instanced Meshes (<= 9 draw calls!)
  // ---------------------------------------------------------------------------
  const modernBodyGeo = mergeColoredParts([
    // Lower white modular housing with recessed bottom-left pickup pocket
    { geo: new THREE.BoxGeometry(0.326, 0.226, 0.268), pos: [0, 0.263, 0], colorHex: 0xf8fafc },
    { geo: new THREE.BoxGeometry(0.167, 0.150, 0.268), pos: [0.0795, 0.075, 0], colorHex: 0xf8fafc },
    { geo: new THREE.BoxGeometry(0.031, 0.150, 0.268), pos: [-0.1475, 0.075, 0], colorHex: 0xf8fafc },
    { geo: new THREE.BoxGeometry(0.128, 0.024, 0.268), pos: [-0.068, 0.012, 0], colorHex: 0xf8fafc },
    { geo: new THREE.BoxGeometry(0.128, 0.126, 0.14), pos: [-0.068, 0.087, -0.064], colorHex: 0x0f172a },
    // Smoked-dark pickup flap door peeking inside pocket
    { geo: new THREE.BoxGeometry(0.118, 0.116, 0.006), pos: [-0.068, 0.088, 0.122], colorHex: 0x334155 },
    // Centered white crank dial disc + grip bar + gray groove
    { geo: new THREE.CylinderGeometry(0.052, 0.052, 0.015, 16), pos: [0, 0.236, 0.142], rot: [Math.PI / 2, 0, 0], colorHex: 0xf8fafc },
    { geo: new THREE.BoxGeometry(0.094, 0.022, 0.026), pos: [0, 0.236, 0.158], colorHex: 0xf8fafc },
    { geo: new THREE.BoxGeometry(0.078, 0.006, 0.005), pos: [0, 0.236, 0.171], colorHex: 0xe2e8f0 },
    // Upper-right coin slot plate + dark slit & upper-left green LED indicator
    { geo: new THREE.BoxGeometry(0.044, 0.068, 0.010), pos: [0.104, 0.292, 0.137], colorHex: 0xe2e8f0 },
    { geo: new THREE.BoxGeometry(0.009, 0.036, 0.008), pos: [0.104, 0.292, 0.141], colorHex: 0x0f172a },
    { geo: new THREE.BoxGeometry(0.020, 0.012, 0.006), pos: [-0.118, 0.332, 0.137], colorHex: 0x22c55e },
    // Upper chamber floor, white back & 4 subtle corner pillars
    { geo: new THREE.BoxGeometry(0.320, 0.012, 0.256), pos: [0, 0.382, 0], colorHex: 0xf8fafc },
    { geo: new THREE.BoxGeometry(0.318, 0.282, 0.014), pos: [0, 0.517, -0.122], colorHex: 0xf8fafc },
    { geo: new THREE.BoxGeometry(0.014, 0.282, 0.018), pos: [-0.156, 0.517, 0.120], colorHex: 0xf8fafc },
    { geo: new THREE.BoxGeometry(0.014, 0.282, 0.018), pos: [0.156, 0.517, 0.120], colorHex: 0xf8fafc },
    { geo: new THREE.BoxGeometry(0.014, 0.282, 0.018), pos: [-0.156, 0.517, -0.118], colorHex: 0xf8fafc },
    { geo: new THREE.BoxGeometry(0.014, 0.282, 0.018), pos: [0.156, 0.517, -0.118], colorHex: 0xf8fafc },
    // Flush stackable white top lid + tiny crimson header bar
    { geo: new THREE.BoxGeometry(0.328, 0.027, 0.270), pos: [0, 0.6715, 0], colorHex: 0xf8fafc },
    { geo: new THREE.BoxGeometry(0.12, 0.018, 0.004), pos: [0, 0.672, 0.136], colorHex: 0xdc2626 },
  ]);

  const modernPanelGeo = new THREE.PlaneGeometry(0.316, 0.354);
  modernPanelGeo.translate(0, 0.194, 0.1355);

  const modernGlassGeo = new THREE.BoxGeometry(0.320, 0.282, 0.252);
  modernGlassGeo.translate(0, 0.517, 0);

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

  const modernBodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.26, metalness: 0.06 });
  const panelTex = createBandaiControlPanelTexture(100);
  const modernPanelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: panelTex ?? undefined,
    alphaTest: 0.5,
    roughness: 0.28,
    metalness: 0.04,
  });
  const neutralMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.22 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22, metalness: 0.18 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    roughness: 0.06,
    metalness: 0.10,
    transparent: true,
    opacity: 0.20,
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

  const modernBodyInst = makeInst(modernBodyGeo, modernBodyMat, maxUnits, 'basic_modern_body');
  const modernPanelInst = makeInst(modernPanelGeo, modernPanelMat, maxUnits, 'basic_modern_panel');
  const modernGlassInst = makeInst(modernGlassGeo, glassMat, maxUnits, 'basic_modern_glass');
  modernGlassInst.renderOrder = 9;

  const retroNeutralInst = makeInst(retroNeutralGeo, neutralMat, maxUnits, 'basic_retro_neutral');
  const retroAccentInst = makeInst(retroAccentGeo, accentMat, maxUnits, 'basic_retro_accent', true);
  const retroGlassInst = makeInst(retroGlassGeo, glassMat, maxUnits, 'basic_retro_glass');
  retroGlassInst.renderOrder = 9;

  // Static internal capsules peeking cleanly beneath & behind the DP poster
  const totalCaps = maxUnits * CAPSULES_PER_BASIC_MACHINE;
  const capBottomGeo = new THREE.SphereGeometry(CAPSULE_RADIUS * 0.94, 8, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const capTopGeo = new THREE.SphereGeometry(CAPSULE_RADIUS * 0.95, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  const capBottomMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.24, metalness: 0.08 });
  const capTopMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.18, metalness: 0.04, transparent: true, opacity: 0.85 });
  const basicCapBottomInst = makeInst(capBottomGeo, capBottomMat, totalCaps, 'basic_capsules_bottom', true);
  const basicCapTopInst = makeInst(capTopGeo, capTopMat, totalCaps, 'basic_capsules_top', true);

  // Shared 6x6 DP Poster Atlas InstancedMesh (1 draw call for all 73 units!)
  const marqueeGeo = new THREE.PlaneGeometry(1, 1);
  const atlasRectArr = new Float32Array(maxUnits * 4);
  const atlasRectAttr = new THREE.InstancedBufferAttribute(atlasRectArr, 4);
  atlasRectAttr.setUsage(THREE.DynamicDrawUsage);
  marqueeGeo.setAttribute('aAtlasRect', atlasRectAttr);

  const atlasTex = createMarqueeAtlasTexture(atlasEntries);
  const marqueeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, map: atlasTex ?? undefined });
  marqueeMat.customProgramCacheKey = () => 'gacha-store-marquee-atlas-v3';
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
  const marqueeInst = makeInst(marqueeGeo, marqueeMat, maxUnits, 'basic_marquee_atlas');
  marqueeInst.renderOrder = 6;

  // Pre-compute per-unit bounds & local capsule matrices (0 GC during culling)
  const unitSpheres: THREE.Sphere[] = [];
  const machineBoxes: THREE.Box3[] = [];
  const localCapOffsets: Array<Array<{ mat: THREE.Matrix4; bottomHex: number; topHex: number }>> = [];
  const _tmpDummy = new THREE.Object3D();

  for (let idx = 0; idx < slotCount; idx++) {
    const u = unifiedSlots[idx];
    unitSpheres.push(new THREE.Sphere(new THREE.Vector3(u.x, u.y + 0.34, u.z), 0.48));

    const rand = seededRandom((idx + 1) * 7717);
    const list: Array<{ mat: THREE.Matrix4; bottomHex: number; topHex: number }> = [];
    for (let c = 0; c < CAPSULES_PER_BASIC_MACHINE; c++) {
      if (u.style === 'modern') {
        const layer = Math.floor(c / 3);
        const col = c % 3;
        _tmpDummy.position.set(
          -0.085 + col * 0.085 + (rand() - 0.5) * 0.02,
          0.415 + layer * 0.048 + (rand() - 0.5) * 0.012,
          -0.01 + (c % 2) * 0.06 + (rand() - 0.5) * 0.02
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
  }

  // Exact middle-row raycast AABBs strictly for interactive active machines
  for (let i = 0; i < placements.length; i++) {
    const p = placements[i];
    machineBoxes.push(
      new THREE.Box3(
        new THREE.Vector3(p.x - 0.165, p.y, p.z - 0.165),
        new THREE.Vector3(p.x + 0.165, p.y + 0.685, p.z + 0.165)
      )
    );
  }

  // ---------------------------------------------------------------------------
  // 6. Interactive Floor Markers (2 lightweight meshes)
  // ---------------------------------------------------------------------------
  const highlightGeo = new THREE.RingGeometry(0.28, 0.39, 28);
  highlightGeo.rotateX(-Math.PI / 2);
  const highlightRing = new THREE.Mesh(
    highlightGeo,
    new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.90, depthWrite: false })
  );
  highlightRing.position.y = 0.016;
  highlightRing.visible = false;
  highlightRing.name = 'store_interact_ring';
  group.add(highlightRing);

  const walkGeo = new THREE.RingGeometry(0.16, 0.25, 24);
  walkGeo.rotateX(-Math.PI / 2);
  const walkTargetRing = new THREE.Mesh(
    walkGeo,
    new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.78, depthWrite: false })
  );
  walkTargetRing.position.y = 0.018;
  walkTargetRing.visible = false;
  walkTargetRing.name = 'store_walk_target_ring';
  group.add(walkTargetRing);

  // Scratch math objects & 3x30-bit visibility bitmask cache (0 GC/frame, up to 90 units)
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

  let lastM0 = -1;
  let lastM1 = -1;
  let lastM2 = -1;
  let lastSwappedId: string | null | undefined = undefined;
  let lastVisibleActiveCount = 0;
  let lastCulledActiveCount = 0;

  const updateVisibility = (
    frustum: THREE.Frustum,
    activeSwappedMachineId: string | null
  ): { visibleBasicCount: number; culledCount: number } => {
    // 1. Frustum-cull individual overhead wing signs
    for (let i = 0; i < wingSignMeshes.length; i++) {
      const ws = wingSignMeshes[i];
      ws.mesh.visible = frustum.intersectsSphere(ws.sphere);
    }

    // 2. Compute 3x30-bit visibility bitmask for all active + decorative units
    let m0 = 0;
    let m1 = 0;
    let m2 = 0;
    for (let i = 0; i < slotCount; i++) {
      const u = unifiedSlots[i];
      if (u.isActive && u.machineId === activeSwappedMachineId) continue;
      if (frustum.intersectsSphere(unitSpheres[i])) {
        if (i < 30) m0 |= 1 << i;
        else if (i < 60) m1 |= 1 << (i - 30);
        else m2 |= 1 << (i - 60);
      }
    }

    if (m0 === lastM0 && m1 === lastM1 && m2 === lastM2 && activeSwappedMachineId === lastSwappedId) {
      return { visibleBasicCount: lastVisibleActiveCount, culledCount: lastCulledActiveCount };
    }
    lastM0 = m0;
    lastM1 = m1;
    lastM2 = m2;
    lastSwappedId = activeSwappedMachineId;

    let modIdx = 0;
    let retIdx = 0;
    let marIdx = 0;
    let capIdx = 0;
    let visActiveCount = 0;

    for (let i = 0; i < slotCount; i++) {
      const visible =
        i < 30
          ? (m0 & (1 << i)) !== 0
          : i < 60
            ? (m1 & (1 << (i - 30))) !== 0
            : (m2 & (1 << (i - 60))) !== 0;
      if (!visible) continue;

      const u = unifiedSlots[i];
      if (u.isActive) visActiveCount++;

      _pos.set(u.x, u.y, u.z);
      _euler.set(0, u.rotY, 0);
      _quat.setFromEuler(_euler);
      _scale.set(1, 1, 1);
      _mRoot.compose(_pos, _quat, _scale);

      if (u.style === 'modern') {
        modernBodyInst.setMatrixAt(modIdx, _mRoot);
        modernPanelInst.setMatrixAt(modIdx, _mRoot);
        modernGlassInst.setMatrixAt(modIdx, _mRoot);
        modIdx++;

        // Huge full-window Bandai DP poster matching buildModernCabinet (0, 0.550, 0.118), 0.278x0.205
        _pos.set(0, 0.550, 0.118);
        _quat.identity();
        _scale.set(0.278, 0.205, 1);
      } else {
        retroNeutralInst.setMatrixAt(retIdx, _mRoot);
        retroAccentInst.setMatrixAt(retIdx, _mRoot);
        retroAccentInst.setColorAt(retIdx, _color.setHex(u.accentHex));
        retroGlassInst.setMatrixAt(retIdx, _mRoot);
        retIdx++;

        // Retro plaque local offset (0, 0.686, 0.128), size 0.184x0.068
        _pos.set(0, 0.686, 0.128);
        _quat.setFromAxisAngle(_xAxis, -0.24);
        _scale.set(0.184, 0.068, 1);
      }

      _mMarquee.compose(_pos, _quat, _scale);
      _mMarquee.premultiply(_mRoot);
      marqueeInst.setMatrixAt(marIdx, _mMarquee);

      const cell = u.atlasCell;
      const col = cell % ATLAS_COLS;
      const row = Math.floor(cell / ATLAS_COLS);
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

    modernBodyInst.count = modIdx;
    modernPanelInst.count = modIdx;
    modernGlassInst.count = modIdx;
    modernBodyInst.visible = modIdx > 0;
    modernPanelInst.visible = modIdx > 0;
    modernGlassInst.visible = modIdx > 0;
    if (modIdx > 0) {
      modernBodyInst.instanceMatrix.needsUpdate = true;
      modernPanelInst.instanceMatrix.needsUpdate = true;
      modernGlassInst.instanceMatrix.needsUpdate = true;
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

    lastVisibleActiveCount = visActiveCount;
    lastCulledActiveCount = placements.length - visActiveCount;
    return { visibleBasicCount: visActiveCount, culledCount: lastCulledActiveCount };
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
