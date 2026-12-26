/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Frustum-Culled 3D Japanese Rakkyoku / Bandai Gashapon Station World Builder.
 * - Warm cozy capsule shop interior (rich honey-oak wood-plank floor, warm cream walls,
 *   cedar wood-slat accents, dark charcoal loft ceiling with cross-beams, pendant lamps,
 *   festive bunting, green coin exchange machine, capsule recycling bin, potted plants).
 * - Open front storefront with automatic double sliding glass doors, red/white striped awning,
 *   and North corner street-view windows looking out onto a sunny Levi-Sensei 3D Town!
 * - Strong LIVE vs. INACTIVE visual separation:
 *     LIVE middle-row machines: vibrant gold-framed DP posters, bright white bodies,
 *       royal-blue/yellow Bandai control panels, and per-machine colored accent bezels.
 *     INACTIVE top/bottom/endcap units: cool-gray matte bodies, muted DISPLAY / 見本
 *       control panels, and frosted pastel yen-priced posters.
 * - True per-unit & per-sign THREE.Frustum culling with 4x30-bit bitmask dirty-checking
 *   (supports up to 120 units with 0 GC/frame) in <= 35 draw calls total!
 */

import * as THREE from 'three';
import { disposeObject3D } from '@/utils/classroom3d';
import {
  CAPSULE_RADIUS,
  createBandaiControlPanelTexture,
  createInactiveControlPanelTexture,
  GACHA_CAPSULE_PALETTES,
  type GachaCapsuleCategory,
} from './gachaMachineBuilder';
import {
  DECORATIVE_WINDOW_THEMES,
  STORE_ROOM_HALF_D,
  STORE_ROOM_HALF_W,
  VIP_GATE_Z_MAX,
  VIP_GATE_Z_MIN,
  VIP_ROOM_MAX_X,
  VIP_ROOM_MAX_Z,
  VIP_ROOM_MIN_X,
  VIP_ROOM_MIN_Z,
  type GachaStoreLayout,
  type GachaStoreMachinePlacement,
} from './gachaStoreLayout';

const ATLAS_COLS = 7;
const ATLAS_ROWS = 7; // 49 cells: 0..29 active shop posters + 30..44 decorative themes
const CAPSULES_PER_BASIC_MACHINE = 6;
const CAPSULE_CATEGORIES: GachaCapsuleCategory[] = ['aura', 'avatar', 'kart', 'title', 'master'];

export interface GachaStoreWorldRig {
  group: THREE.Group;
  layout: GachaStoreLayout;
  highlightRing: THREE.Mesh;
  walkTargetRing: THREE.Mesh;
  setVipGateUnlocked: (unlocked: boolean) => void;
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
 * 256x256 rich warm honey-oak staggered wood-plank tile (RepeatWrapping, GEMINI.md §5).
 */
function createWoodPlankTileTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#cc995e';
    ctx.fillRect(0, 0, 256, 256);

    const rand = seededRandom(88421);
    const plankCount = 4;
    const plankW = 256 / plankCount;
    const plankShades = ['#d8a972', '#cc995e', '#e0b580', '#c28d52'];

    for (let col = 0; col < plankCount; col++) {
      const x0 = col * plankW;
      const offset = (col % 2) * 128;

      for (let seg = -1; seg <= 1; seg++) {
        const y0 = seg * 256 + offset;
        ctx.fillStyle = plankShades[(col + Math.abs(seg)) % plankShades.length];
        ctx.fillRect(x0, y0, plankW, 256);

        for (let g = 0; g < 18; g++) {
          const gx = x0 + rand() * plankW;
          const gw = 1 + rand() * 2.4;
          ctx.fillStyle = rand() > 0.45 ? 'rgba(92, 58, 28, 0.14)' : 'rgba(255, 236, 200, 0.14)';
          ctx.fillRect(gx, y0, gw, 256);
        }

        ctx.fillStyle = 'rgba(92, 58, 28, 0.34)';
        ctx.fillRect(x0, y0, plankW, 2.5);
      }

      ctx.fillStyle = 'rgba(92, 58, 28, 0.34)';
      ctx.fillRect(x0, 0, 2.5, 256);
      ctx.fillStyle = 'rgba(255, 240, 210, 0.24)';
      ctx.fillRect(x0 + 2.5, 0, 1, 256);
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
    ctx.fillStyle = '#fffbf5';
    ctx.fillRect(0, 0, 512, 128);

    ctx.fillStyle = accentCss;
    ctx.fillRect(0, 0, 512, 64);

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 504, 120);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 32px sans-serif';
    ctx.fillText(nameEn.toUpperCase().slice(0, 20), 256, 34);

    ctx.fillStyle = '#1e293b';
    ctx.font = '900 30px sans-serif';
    ctx.fillText(nameJa.slice(0, 16), 256, 95);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createGrandArchTexture(machineCount: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 1024, 192);

    ctx.fillStyle = '#dc2626';
    ctx.fillRect(8, 8, 1008, 104);

    ctx.fillStyle = '#facc15';
    ctx.fillRect(8, 112, 1008, 10);

    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 1016, 184);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 54px sans-serif';
    ctx.fillText('LEVI GASHAPON STATION', 512, 60);

    ctx.fillStyle = '#fef08a';
    ctx.font = '900 34px sans-serif';
    ctx.fillText(`★ ガシャポンステーション • ${machineCount} MACHINES ★`, 512, 154);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createVipBarrierPlaqueTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 496, 240);

    ctx.fillStyle = '#78350f';
    ctx.fillRect(16, 16, 480, 74);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef3c7';
    ctx.font = '900 34px sans-serif';
    ctx.fillText('🔒 LEVEL 5 REQUIRED', 256, 54);

    ctx.fillStyle = '#fde68a';
    ctx.font = '900 44px sans-serif';
    ctx.fillText('1,800 XP', 256, 134);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '900 28px sans-serif';
    ctx.fillText('レベル5以上で解放！', 256, 198);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 1024x1024 vibrant Bandai-style DP Display Poster Atlas (7 cols x 7 rows = 49 cells).
 * - Cells 0..29: Active middle-row shop machines (gold border, `★ PLAY ★`, glowing red/gold `G` pill)
 * - Cells 30..44: 15 unrelated window-dressing themes (`DISPLAY`/`見本`, `¥300`/`¥400`, cool frosted veil)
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
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 0, W, H);

    const cellW = W / ATLAS_COLS;
    const cellH = H / ATLAS_ROWS;
    const sx = cellW / 170.6667;
    const sy = cellH / 170.6667;

    entries.forEach((p, idx) => {
      if (idx >= ATLAS_COLS * ATLAS_ROWS) return;
      const col = idx % ATLAS_COLS;
      const row = Math.floor(idx / ATLAS_COLS);
      const x0 = col * cellW;
      const y0 = row * cellH;
      const accentCss = hexToCss(p.accentHex, '#e11d48');

      const grad = ctx.createLinearGradient(x0, y0, x0 + cellW, y0 + cellH);
      grad.addColorStop(0, accentCss);
      grad.addColorStop(0.55, p.isActive ? '#fde047' : '#e2e8f0');
      grad.addColorStop(1, p.isActive ? '#ffffff' : '#f1f5f9');
      ctx.fillStyle = grad;
      ctx.fillRect(x0 + 2, y0 + 2, cellW - 4, cellH - 4);

      // Diagonal white starburst band
      ctx.fillStyle = p.isActive ? 'rgba(255,255,255,0.44)' : 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.moveTo(x0 + 2, y0 + 50 * sy);
      ctx.lineTo(x0 + cellW - 2, y0 + 24 * sy);
      ctx.lineTo(x0 + cellW - 2, y0 + 84 * sy);
      ctx.lineTo(x0 + 2, y0 + 110 * sy);
      ctx.closePath();
      ctx.fill();

      // Top brand header bar
      ctx.fillStyle = p.isActive ? '#ffffff' : '#f1f5f9';
      ctx.fillRect(x0 + 2, y0 + 2, cellW - 4, 24 * sy);
      ctx.fillStyle = p.isActive ? '#dc2626' : '#64748b';
      ctx.fillRect(x0 + 6 * sx, y0 + 5 * sy, 58 * sx, 18 * sy);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.max(7, Math.round(9 * sy))}px sans-serif`;
      ctx.fillText(p.isActive ? 'GASHAPON' : 'DISPLAY', x0 + 35 * sx, y0 + 14 * sy);

      ctx.fillStyle = p.isActive ? (p.isComplete ? '#15803d' : '#1d4ed8') : '#64748b';
      ctx.font = `900 ${Math.max(7, Math.round(9 * sy))}px sans-serif`;
      ctx.fillText(
        p.isActive ? (p.isComplete ? '✓ FULL' : '★ PLAY ★') : '見本',
        x0 + cellW - 36 * sx,
        y0 + 14 * sy
      );

      // Bold headline
      ctx.fillStyle = p.isActive ? '#0f172a' : '#334155';
      ctx.font = `900 ${Math.max(11, Math.round(18 * sy))}px sans-serif`;
      ctx.fillText(p.titleEn.toUpperCase().slice(0, 10), x0 + cellW * 0.5, y0 + 50 * sy);

      // Japanese subtitle pill
      ctx.fillStyle = p.isActive ? accentCss : '#64748b';
      drawRoundedRect(ctx, x0 + 10 * sx, y0 + 65 * sy, cellW - 20 * sx, 26 * sy, 7 * sy);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.max(9, Math.round(14 * sy))}px sans-serif`;
      ctx.fillText(p.titleJa.slice(0, 8), x0 + cellW * 0.5, y0 + 78 * sy);

      // Cute illustrated capsule trio
      const capColors = p.isActive
        ? ['#ef4444', '#2563eb', '#16a34a']
        : ['#94a3b8', '#64748b', '#cbd5e1'];
      const capR = 13 * sx;
      for (let c = 0; c < 3; c++) {
        const cx = x0 + (44 + c * 41) * sx;
        const cy = y0 + (114 + (c === 1 ? -5 : 2)) * sy;
        ctx.fillStyle = capColors[(c + idx) % capColors.length];
        ctx.beginPath();
        ctx.arc(cx, cy, capR, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.beginPath();
        ctx.arc(cx, cy, capR, Math.PI, 0);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1.2, 2 * sx);
        ctx.beginPath();
        ctx.moveTo(cx - capR, cy);
        ctx.lineTo(cx + capR, cy);
        ctx.stroke();
      }

      // Price pill: glowing red/gold for live shop machines, muted gray-slate 見本 pill for inactive
      ctx.fillStyle = p.isActive ? (p.isComplete ? '#16a34a' : '#dc2626') : '#64748b';
      drawRoundedRect(ctx, x0 + 26 * sx, y0 + 136 * sy, cellW - 52 * sx, 25 * sy, 11 * sy);
      ctx.fill();
      ctx.strokeStyle = p.isActive ? '#facc15' : '#cbd5e1';
      ctx.lineWidth = p.isActive ? 2.2 : 1.3;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.max(8, Math.round((p.isActive ? 14 : 11) * sy))}px sans-serif`;
      ctx.fillText(
        p.isActive ? (p.isComplete ? 'COMPLETE' : p.priceLabel) : `見本 • ${p.priceLabel}`,
        x0 + cellW * 0.5,
        y0 + 148.5 * sy
      );

      if (p.isActive) {
        // Crisp bright-gold outer poster frame so every live middle-row machine pops immediately
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 3.5;
        ctx.strokeRect(x0 + 3, y0 + 3, cellW - 6, cellH - 6);
      } else {
        // Cool-gray frosted veil over inactive window dressing so it clearly recedes
        ctx.fillStyle = 'rgba(226, 232, 240, 0.44)';
        ctx.fillRect(x0 + 2, y0 + 2, cellW - 4, cellH - 4);
      }
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function pushTownTree(
  parts: ColoredPart[],
  x: number,
  z: number,
  isSakura: boolean,
  scale = 1.0
) {
  const trunkH = 1.9 * scale;
  parts.push({
    geo: new THREE.CylinderGeometry(0.12 * scale, 0.17 * scale, trunkH, 7),
    pos: [x, trunkH * 0.5 - 0.04, z],
    colorHex: 0x784421,
  });
  const cMain = isSakura ? 0xf9a8d4 : 0x22c55e;
  const cTop = isSakura ? 0xfbcfe8 : 0x4ade80;
  const cSide = isSakura ? 0xf472b6 : 0x16a34a;
  parts.push(
    { geo: new THREE.DodecahedronGeometry(0.95 * scale, 0), pos: [x, trunkH + 0.35 * scale, z], colorHex: cMain },
    { geo: new THREE.DodecahedronGeometry(0.68 * scale, 0), pos: [x + 0.55 * scale, trunkH + 0.1 * scale, z + 0.25 * scale], colorHex: cSide },
    { geo: new THREE.DodecahedronGeometry(0.62 * scale, 0), pos: [x - 0.48 * scale, trunkH + 0.2 * scale, z - 0.2 * scale], colorHex: cTop }
  );
}

function pushBuntingCord(
  parts: ColoredPart[],
  y: number,
  z: number,
  xStart: number,
  xEnd: number,
  flagCount: number
) {
  const len = Math.abs(xEnd - xStart);
  const cx = (xStart + xEnd) * 0.5;
  parts.push({
    geo: new THREE.BoxGeometry(len, 0.012, 0.012),
    pos: [cx, y, z],
    colorHex: 0x475569,
  });
  const colors = [0xef4444, 0xfacc15, 0x38bdf8, 0x22c55e, 0xf472b6];
  for (let i = 0; i < flagCount; i++) {
    const t = (i + 0.5) / flagCount;
    const fx = xStart + (xEnd - xStart) * t;
    parts.push({
      geo: new THREE.ConeGeometry(0.085, 0.18, 3),
      pos: [fx, y - 0.09, z],
      rot: [Math.PI, 0, 0],
      scale: [1, 1, 0.18],
      colorHex: colors[i % colors.length],
    });
  }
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
    showroomSigns,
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

  // Supports up to 120 units via 4 x 30-bit integer words (bits 0..29, 30..59, 60..89, 90..119)
  const slotCount = Math.min(120, unifiedSlots.length);
  const maxUnits = Math.max(1, slotCount);

  const group = new THREE.Group();
  group.name = 'gacha_store_world';
  group.scale.set(1, 1, 1);

  // ---------------------------------------------------------------------------
  // 1. Rich Warm Honey-Oak Wood-Plank Floor (1 draw call)
  // ---------------------------------------------------------------------------
  const floorTex = createWoodPlankTileTexture();
  const floorGeo = new THREE.PlaneGeometry(STORE_ROOM_HALF_W * 2 + 0.35, STORE_ROOM_HALF_D * 2 + 0.35);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: floorTex ?? undefined,
    roughness: 0.58,
    metalness: 0.03,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.name = 'store_wood_floor';
  group.add(floorMesh);

  // ---------------------------------------------------------------------------
  // 2. Cozy Retail Loft Architecture, VIP Showroom Annex & Shop Props
  //    (1 merged vertex-colored draw call)
  // ---------------------------------------------------------------------------
  const hw = STORE_ROOM_HALF_W;
  const hd = STORE_ROOM_HALF_D;
  const wallH = 3.20;
  const creamWall = 0xf3ece1;
  const oakTrim = 0xc68e53;
  const frameDark = 0x334155;
  const ceilingDark = 0x334155;
  const beamDark = 0x1e293b;
  const srWall = 0x1e293b;
  const srCeiling = 0x0f172a;
  const srFloor = 0x1e293b;
  const srGold = 0xf59e0b;
  const srTrim = 0xd97706;
  const eastNorthLen = VIP_GATE_Z_MIN - (-hd - 0.18);
  const eastNorthCtr = (-hd - 0.18 + VIP_GATE_Z_MIN) * 0.5;
  const eastSouthLen = hd + 0.18 - VIP_GATE_Z_MAX;
  const eastSouthCtr = (VIP_GATE_Z_MAX + hd + 0.18) * 0.5;
  const archW = VIP_GATE_Z_MAX - VIP_GATE_Z_MIN;
  const archCtrZ = (VIP_GATE_Z_MIN + VIP_GATE_Z_MAX) * 0.5;
  const archH = 2.38;
  const srW = VIP_ROOM_MAX_X - VIP_ROOM_MIN_X;
  const srD = VIP_ROOM_MAX_Z - VIP_ROOM_MIN_Z;
  const srCtrX = (VIP_ROOM_MIN_X + VIP_ROOM_MAX_X) * 0.5;
  const srCtrZ = (VIP_ROOM_MIN_Z + VIP_ROOM_MAX_Z) * 0.5;

  const archParts: ColoredPart[] = [
    // West solid warm cream wall + oak baseboard
    { geo: new THREE.BoxGeometry(0.22, wallH, hd * 2 + 0.36), pos: [-hw, wallH * 0.5, 0], colorHex: creamWall },
    { geo: new THREE.BoxGeometry(0.25, 0.11, hd * 2 + 0.04), pos: [-hw, 0.055, 0], colorHex: oakTrim },

    // East divider wall split around the VIP Showroom archway (z: -2.20..-1.00, y: 0..2.38)
    { geo: new THREE.BoxGeometry(0.22, wallH, eastNorthLen), pos: [hw, wallH * 0.5, eastNorthCtr], colorHex: creamWall },
    { geo: new THREE.BoxGeometry(0.22, wallH, eastSouthLen), pos: [hw, wallH * 0.5, eastSouthCtr], colorHex: creamWall },
    { geo: new THREE.BoxGeometry(0.22, wallH - archH, archW), pos: [hw, (wallH + archH) * 0.5, archCtrZ], colorHex: creamWall },
    // East baseboards matching split segments
    { geo: new THREE.BoxGeometry(0.25, 0.11, VIP_GATE_Z_MIN - (-hd - 0.02)), pos: [hw, 0.055, (-hd - 0.02 + VIP_GATE_Z_MIN) * 0.5], colorHex: oakTrim },
    { geo: new THREE.BoxGeometry(0.25, 0.11, hd + 0.02 - VIP_GATE_Z_MAX), pos: [hw, 0.055, (VIP_GATE_Z_MAX + hd + 0.02) * 0.5], colorHex: oakTrim },
    // Gold-trimmed VIP Archway jambs, header band & crimson-gold carpet runner
    { geo: new THREE.BoxGeometry(0.26, archH + 0.04, 0.06), pos: [hw, archH * 0.5, VIP_GATE_Z_MIN], colorHex: srTrim },
    { geo: new THREE.BoxGeometry(0.26, archH + 0.04, 0.06), pos: [hw, archH * 0.5, VIP_GATE_Z_MAX], colorHex: srTrim },
    { geo: new THREE.BoxGeometry(0.27, 0.09, archW + 0.12), pos: [hw, archH, archCtrZ], colorHex: srGold },
    { geo: new THREE.BoxGeometry(1.16, 0.004, 1.00), pos: [2.30, 0.007, archCtrZ], colorHex: srGold },
    { geo: new THREE.BoxGeometry(1.08, 0.004, 0.90), pos: [2.30, 0.009, archCtrZ], colorHex: 0x991b1b },

    // VIP Motor Showroom Annex (East side room: x 2.20..5.40, z -2.65..1.45)
    // Dark-slate floor slab + gold trim border
    { geo: new THREE.BoxGeometry(srW + 0.04, 0.010, srD + 0.04), pos: [srCtrX, 0.003, srCtrZ], colorHex: srFloor },
    { geo: new THREE.BoxGeometry(srW - 0.16, 0.003, 0.05), pos: [srCtrX, 0.009, VIP_ROOM_MIN_Z + 0.18], colorHex: srGold },
    { geo: new THREE.BoxGeometry(srW - 0.16, 0.003, 0.05), pos: [srCtrX, 0.009, VIP_ROOM_MAX_Z - 0.18], colorHex: srGold },
    { geo: new THREE.BoxGeometry(0.05, 0.003, srD - 0.36), pos: [VIP_ROOM_MAX_X - 0.18, 0.009, srCtrZ], colorHex: srGold },
    // Checkered racing-flag strip in front of Scitizia C1-C7 machines
    ...Array.from({ length: 14 }, (_, i) => ({
      geo: new THREE.BoxGeometry(0.16, 0.003, 0.16),
      pos: [4.62, 0.009, -1.68 + i * 0.165] as [number, number, number],
      colorHex: i % 2 === 0 ? 0xf8fafc : 0x0f172a,
    })),
    // Showroom North & East solid navy/charcoal walls + gold wainscot rails
    { geo: new THREE.BoxGeometry(srW + 0.11, wallH, 0.22), pos: [VIP_ROOM_MIN_X + (srW + 0.11) * 0.5, wallH * 0.5, VIP_ROOM_MIN_Z], colorHex: srWall },
    { geo: new THREE.BoxGeometry(0.22, wallH, srD + 0.22), pos: [VIP_ROOM_MAX_X, wallH * 0.5, srCtrZ], colorHex: srWall },
    { geo: new THREE.BoxGeometry(srW + 0.04, 0.045, 0.04), pos: [srCtrX, 0.96, VIP_ROOM_MIN_Z + 0.12], colorHex: srGold },
    { geo: new THREE.BoxGeometry(0.04, 0.045, srD), pos: [VIP_ROOM_MAX_X - 0.12, 0.96, srCtrZ], colorHex: srGold },
    { geo: new THREE.BoxGeometry(srW + 0.04, 0.11, 0.05), pos: [srCtrX, 0.055, VIP_ROOM_MIN_Z + 0.12], colorHex: srTrim },
    { geo: new THREE.BoxGeometry(0.05, 0.11, srD), pos: [VIP_ROOM_MAX_X - 0.12, 0.055, srCtrZ], colorHex: srTrim },
    // Showroom South exterior wall (z = 1.45) with display window (x: 2.75..4.85, y: 0.68..2.42)
    { geo: new THREE.BoxGeometry(0.55, wallH, 0.22), pos: [2.475, wallH * 0.5, VIP_ROOM_MAX_Z], colorHex: srWall },
    { geo: new THREE.BoxGeometry(0.66, wallH, 0.22), pos: [5.18, wallH * 0.5, VIP_ROOM_MAX_Z], colorHex: srWall },
    { geo: new THREE.BoxGeometry(2.10, 0.68, 0.22), pos: [3.80, 0.34, VIP_ROOM_MAX_Z], colorHex: srWall },
    { geo: new THREE.BoxGeometry(2.10, 0.78, 0.22), pos: [3.80, 2.81, VIP_ROOM_MAX_Z], colorHex: srWall },
    // South window gold mullions
    { geo: new THREE.BoxGeometry(2.14, 0.055, 0.14), pos: [3.80, 0.68, VIP_ROOM_MAX_Z], colorHex: srGold },
    { geo: new THREE.BoxGeometry(2.14, 0.055, 0.12), pos: [3.80, 2.42, VIP_ROOM_MAX_Z], colorHex: srGold },
    { geo: new THREE.BoxGeometry(0.05, 1.74, 0.10), pos: [3.45, 1.55, VIP_ROOM_MAX_Z], colorHex: srGold },
    { geo: new THREE.BoxGeometry(0.05, 1.74, 0.10), pos: [4.15, 1.55, VIP_ROOM_MAX_Z], colorHex: srGold },
    // Showroom dark ceiling deck + 2 flush LED panels + 2 gold hanging spotlights
    { geo: new THREE.BoxGeometry(srW + 0.11, 0.10, srD + 0.22), pos: [VIP_ROOM_MIN_X + (srW + 0.11) * 0.5, wallH + 0.06, srCtrZ], colorHex: srCeiling },
    ...([
      [3.40, -1.10],
      [4.35, -0.10],
    ] as Array<[number, number]>).flatMap(([lx, lz]) => [
      { geo: new THREE.BoxGeometry(0.62, 0.02, 1.18), pos: [lx, 3.17, lz] as [number, number, number], colorHex: 0x334155 },
      { geo: new THREE.BoxGeometry(0.54, 0.024, 1.10), pos: [lx, 3.155, lz] as [number, number, number], colorHex: 0xfef3c7 },
    ]),
    ...([
      [3.80, -1.45],
      [4.30, -0.55],
    ] as Array<[number, number]>).flatMap(([px, pz]) => [
      { geo: new THREE.CylinderGeometry(0.01, 0.01, 0.42, 6), pos: [px, 2.96, pz] as [number, number, number], colorHex: srGold },
      { geo: new THREE.ConeGeometry(0.14, 0.14, 12, 1, false), pos: [px, 2.72, pz] as [number, number, number], colorHex: srTrim },
      { geo: new THREE.SphereGeometry(0.055, 8, 6), pos: [px, 2.66, pz] as [number, number, number], colorHex: 0xfffbeb },
    ]),

    // North Wall (z = -hd) with solid center VIP alcove & TWO tall corner street-view windows
    { geo: new THREE.BoxGeometry(1.86, wallH, 0.22), pos: [-0.03, wallH * 0.5, -hd], colorHex: creamWall },
    { geo: new THREE.BoxGeometry(1.88, 0.11, 0.25), pos: [-0.03, 0.055, -hd], colorHex: oakTrim },
    // North-West window opening (x: -2.08..-0.96, y: 0.52..2.62)
    { geo: new THREE.BoxGeometry(1.24, 0.52, 0.22), pos: [-1.58, 0.26, -hd], colorHex: creamWall },
    { geo: new THREE.BoxGeometry(1.24, 0.11, 0.25), pos: [-1.58, 0.055, -hd], colorHex: oakTrim },
    { geo: new THREE.BoxGeometry(1.24, 0.58, 0.22), pos: [-1.58, 2.91, -hd], colorHex: creamWall },
    { geo: new THREE.BoxGeometry(0.14, wallH, 0.24), pos: [-2.13, wallH * 0.5, -hd], colorHex: creamWall },
    // NW window mullions
    { geo: new THREE.BoxGeometry(1.16, 0.05, 0.12), pos: [-1.52, 0.52, -hd], colorHex: oakTrim },
    { geo: new THREE.BoxGeometry(1.16, 0.05, 0.10), pos: [-1.52, 2.62, -hd], colorHex: frameDark },
    { geo: new THREE.BoxGeometry(0.05, 2.10, 0.10), pos: [-1.52, 1.57, -hd], colorHex: frameDark },
    { geo: new THREE.BoxGeometry(0.05, 2.10, 0.10), pos: [-2.06, 1.57, -hd], colorHex: frameDark },
    { geo: new THREE.BoxGeometry(0.05, 2.10, 0.10), pos: [-0.98, 1.57, -hd], colorHex: frameDark },
    { geo: new THREE.BoxGeometry(1.12, 0.04, 0.08), pos: [-1.52, 1.58, -hd], colorHex: frameDark },

    // North-East window opening (x: +0.90..+2.08, y: 0.52..2.62)
    { geo: new THREE.BoxGeometry(1.30, 0.52, 0.22), pos: [1.55, 0.26, -hd], colorHex: creamWall },
    { geo: new THREE.BoxGeometry(1.30, 0.11, 0.25), pos: [1.55, 0.055, -hd], colorHex: oakTrim },
    { geo: new THREE.BoxGeometry(1.30, 0.58, 0.22), pos: [1.55, 2.91, -hd], colorHex: creamWall },
    { geo: new THREE.BoxGeometry(0.14, wallH, 0.24), pos: [2.13, wallH * 0.5, -hd], colorHex: creamWall },
    // NE window mullions
    { geo: new THREE.BoxGeometry(1.22, 0.05, 0.12), pos: [1.49, 0.52, -hd], colorHex: oakTrim },
    { geo: new THREE.BoxGeometry(1.22, 0.05, 0.10), pos: [1.49, 2.62, -hd], colorHex: frameDark },
    { geo: new THREE.BoxGeometry(0.05, 2.10, 0.10), pos: [1.49, 1.57, -hd], colorHex: frameDark },
    { geo: new THREE.BoxGeometry(0.05, 2.10, 0.10), pos: [0.92, 1.57, -hd], colorHex: frameDark },
    { geo: new THREE.BoxGeometry(0.05, 2.10, 0.10), pos: [2.06, 1.57, -hd], colorHex: frameDark },
    { geo: new THREE.BoxGeometry(1.18, 0.04, 0.08), pos: [1.49, 1.58, -hd], colorHex: frameDark },

    // South Front Storefront Wall (z = +hd) with automatic sliding glass doors & display windows
    // Left & right storefront kickplates
    { geo: new THREE.BoxGeometry(1.42, 0.38, 0.20), pos: [-1.49, 0.19, hd], colorHex: 0x475569 },
    { geo: new THREE.BoxGeometry(1.44, 0.045, 0.23), pos: [-1.49, 0.40, hd], colorHex: oakTrim },
    { geo: new THREE.BoxGeometry(1.42, 0.38, 0.20), pos: [1.49, 0.19, hd], colorHex: 0x475569 },
    { geo: new THREE.BoxGeometry(1.44, 0.045, 0.23), pos: [1.49, 0.40, hd], colorHex: oakTrim },
    // Dark slate upper storefront fascia & corner posts
    { geo: new THREE.BoxGeometry(hw * 2 + 0.24, 0.28, 0.22), pos: [0, 3.06, hd], colorHex: frameDark },
    { geo: new THREE.BoxGeometry(0.14, wallH, 0.22), pos: [-2.13, wallH * 0.5, hd], colorHex: frameDark },
    { geo: new THREE.BoxGeometry(0.14, wallH, 0.22), pos: [2.13, wallH * 0.5, hd], colorHex: frameDark },
    // Automatic sliding door jambs, center stile, lintel, sensor box, horizontal bar & transoms
    { geo: new THREE.BoxGeometry(0.08, 2.92, 0.14), pos: [-0.78, 1.46, hd], colorHex: frameDark },
    { geo: new THREE.BoxGeometry(0.08, 2.92, 0.14), pos: [0.78, 1.46, hd], colorHex: frameDark },
    { geo: new THREE.BoxGeometry(0.045, 2.22, 0.08), pos: [0, 1.11, hd], colorHex: frameDark },
    { geo: new THREE.BoxGeometry(1.56, 0.04, 0.06), pos: [0, 1.04, hd - 0.03], colorHex: 0xe2e8f0 },
    { geo: new THREE.BoxGeometry(1.64, 0.12, 0.16), pos: [0, 2.28, hd], colorHex: frameDark },
    { geo: new THREE.BoxGeometry(0.42, 0.08, 0.12), pos: [0, 2.30, hd - 0.09], colorHex: beamDark },
    { geo: new THREE.BoxGeometry(1.36, 0.05, 0.10), pos: [-1.46, 2.28, hd], colorHex: frameDark },
    { geo: new THREE.BoxGeometry(1.36, 0.05, 0.10), pos: [1.46, 2.28, hd], colorHex: frameDark },
    { geo: new THREE.BoxGeometry(0.05, 2.52, 0.09), pos: [-1.46, 1.66, hd], colorHex: frameDark },
    { geo: new THREE.BoxGeometry(0.05, 2.52, 0.09), pos: [1.46, 1.66, hd], colorHex: frameDark },

    // Welcome Entrance Mat inside sliding doors
    { geo: new THREE.BoxGeometry(1.24, 0.014, 0.44), pos: [0, 0.007, 2.38], colorHex: 0x1e3a8a },
    { geo: new THREE.BoxGeometry(1.30, 0.010, 0.50), pos: [0, 0.005, 2.38], colorHex: 0xfbbf24 },

    // Vertical cedar wood-slat accent wall behind the North VIP alcove
    ...Array.from({ length: 16 }, (_, s) => ({
      geo: new THREE.BoxGeometry(0.048, 2.62, 0.032),
      pos: [-0.90 + s * 0.118, 1.31, -hd + 0.122] as [number, number, number],
      colorHex: s % 2 === 0 ? 0xb9804a : 0x8c5a30,
    })),
    // Cedar wood-slat accents flanking West & East wall ends (skip East slats inside VIP archway)
    ...([-1, 1] as const).flatMap((side) =>
      [1.42, 1.56, 1.98, 2.12, -1.04, -1.18, -1.32, -1.96, -2.10, -2.24]
        .filter((wz) => side !== 1 || wz < VIP_GATE_Z_MIN - 0.04 || wz > VIP_GATE_Z_MAX + 0.04)
        .map((wz, idx) => ({
          geo: new THREE.BoxGeometry(0.032, 2.55, 0.055),
          pos: [side * (hw - 0.122), 1.275, wz] as [number, number, number],
          colorHex: idx % 2 === 0 ? 0xb9804a : 0x8c5a30,
        }))
    ),

    // Modern Japanese Retail Loft Ceiling (dark charcoal deck + cross-beams + track rails)
    { geo: new THREE.BoxGeometry(hw * 2 + 0.36, 0.10, hd * 2 + 0.36), pos: [0, wallH + 0.06, 0], colorHex: ceilingDark },
    ...[-1.6, -0.5, 0.6, 1.7].map((bz) => ({
      geo: new THREE.BoxGeometry(hw * 2 + 0.1, 0.14, 0.16),
      pos: [0, 3.12, bz] as [number, number, number],
      colorHex: beamDark,
    })),
    { geo: new THREE.BoxGeometry(0.07, 0.08, hd * 2 - 0.3), pos: [-1.02, 3.12, 0], colorHex: beamDark },
    { geo: new THREE.BoxGeometry(0.07, 0.08, hd * 2 - 0.3), pos: [1.02, 3.12, 0], colorHex: beamDark },

    // 4 warm-white flush LED ceiling panels aligned down West & East aisles
    ...([
      [-1.02, -0.95],
      [1.02, -0.95],
      [-1.02, 0.85],
      [1.02, 0.85],
    ] as Array<[number, number]>).flatMap(([lx, lz]) => [
      { geo: new THREE.BoxGeometry(0.64, 0.02, 1.31), pos: [lx, 3.17, lz] as [number, number, number], colorHex: 0x475569 },
      { geo: new THREE.BoxGeometry(0.56, 0.024, 1.23), pos: [lx, 3.155, lz] as [number, number, number], colorHex: 0xfffbeb },
    ]),

    // 6 Warm Hanging Pendant Lamps down both aisles
    ...([
      [-1.02, -1.30, 0xf59e0b],
      [-1.02, 0.20, 0xea580c],
      [-1.02, 1.55, 0xf59e0b],
      [1.02, -1.30, 0xea580c],
      [1.02, 0.20, 0xf59e0b],
      [1.02, 1.55, 0xea580c],
    ] as Array<[number, number, number]>).flatMap(([px, pz, shadeHex]) => [
      { geo: new THREE.CylinderGeometry(0.01, 0.01, 0.44, 6), pos: [px, 2.96, pz] as [number, number, number], colorHex: beamDark },
      { geo: new THREE.ConeGeometry(0.14, 0.14, 12, 1, false), pos: [px, 2.72, pz] as [number, number, number], colorHex: shadeHex },
      { geo: new THREE.SphereGeometry(0.055, 8, 6), pos: [px, 2.66, pz] as [number, number, number], colorHex: 0xfffbeb },
    ]),

    // North Grand Header backing box (raised cleanly to y=2.84 — zero overlap with VIP sign at y=2.24!)
    { geo: new THREE.BoxGeometry(2.36, 0.38, 0.06), pos: [0, 2.84, -hd + 0.14], colorHex: 0x1e293b },

    // Wing sign & VIP showroom sign backing boxes + steel ceiling suspension rods
    ...[...wingBays.map((b) => ({ x: b.signX, y: b.signY, z: b.signZ, rotY: b.signRotY })), ...showroomSigns].flatMap((b) => {
      const signH = 0.26;
      const rodTop = 3.16;
      const rodBot = b.y + signH * 0.5;
      const rodLen = Math.max(0.1, rodTop - rodBot);
      const sideX = Math.cos(b.rotY) * 0.42;
      const sideZ = -Math.sin(b.rotY) * 0.42;
      return [
        {
          geo: new THREE.BoxGeometry(1.18, signH, 0.05),
          pos: [b.x, b.y, b.z] as [number, number, number],
          rot: [0, b.rotY, 0] as [number, number, number],
          colorHex: frameDark,
        },
        {
          geo: new THREE.CylinderGeometry(0.012, 0.012, rodLen, 6),
          pos: [b.x - sideX, rodBot + rodLen * 0.5, b.z - sideZ] as [number, number, number],
          colorHex: 0x475569,
        },
        {
          geo: new THREE.CylinderGeometry(0.012, 0.012, rodLen, 6),
          pos: [b.x + sideX, rodBot + rodLen * 0.5, b.z + sideZ] as [number, number, number],
          colorHex: 0x475569,
        },
      ];
    }),

    // Clean white central partition spine separating the back-to-back gondola island faces
    {
      geo: new THREE.BoxGeometry(centralSpine.sizeX, 2.12, centralSpine.sizeZ),
      pos: [centralSpine.x, 1.06, centralSpine.z],
      colorHex: 0xf8fafc,
    },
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
    // White vertical end-cap divider walls framing each bank + crimson top clip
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
      geo: new THREE.BoxGeometry(retroPedestal.sizeX + 0.028, 0.018, retroPedestal.sizeZ + 0.028),
      pos: [retroPedestal.x, retroPedestal.height - 0.052, retroPedestal.z],
      colorHex: 0xfacc15,
    },

    // Iconic Japanese Gacha Shop Props (slim, tucked flush against unused walls)
    // 1. Green Coin Exchange Machine (両替機) at South-West wall (front at x = -1.85)
    { geo: new THREE.BoxGeometry(0.22, 1.38, 0.42), pos: [-1.96, 0.69, 1.72], colorHex: 0x15803d },
    { geo: new THREE.BoxGeometry(0.02, 0.22, 0.36), pos: [-1.845, 1.24, 1.72], colorHex: 0xfacc15 },
    { geo: new THREE.BoxGeometry(0.02, 0.20, 0.22), pos: [-1.845, 0.96, 1.72], colorHex: 0x0f172a },
    { geo: new THREE.BoxGeometry(0.04, 0.14, 0.26), pos: [-1.84, 0.56, 1.72], colorHex: 0xcbd5e1 },

    // 2. Capsule Recycling Bin (カプセル回収BOX) at South-East wall (front at x = +1.85)
    { geo: new THREE.BoxGeometry(0.22, 0.88, 0.44), pos: [1.96, 0.44, 1.72], colorHex: 0xf8fafc },
    { geo: new THREE.BoxGeometry(0.24, 0.08, 0.46), pos: [1.96, 0.90, 1.72], colorHex: 0xdc2626 },
    { geo: new THREE.CylinderGeometry(0.09, 0.09, 0.03, 12), pos: [1.95, 0.945, 1.72], colorHex: 0x0f172a },
    { geo: new THREE.SphereGeometry(0.035, 8, 6), pos: [1.93, 0.95, 1.69], colorHex: 0xef4444 },
    { geo: new THREE.SphereGeometry(0.032, 8, 6), pos: [1.97, 0.95, 1.75], colorHex: 0x3b82f6 },
    { geo: new THREE.SphereGeometry(0.030, 8, 6), pos: [1.92, 0.95, 1.76], colorHex: 0xfacc15 },
    { geo: new THREE.SphereGeometry(0.030, 8, 6), pos: [1.98, 0.95, 1.68], colorHex: 0x22c55e },

    // 3. Two Potted Indoor Plants tucked neatly into North-West & North-East window corners
    ...([-1.86, 1.86] as const).flatMap((px) => [
      { geo: new THREE.CylinderGeometry(0.11, 0.085, 0.28, 10), pos: [px, 0.14, -2.38] as [number, number, number], colorHex: 0xb45309 },
      { geo: new THREE.CylinderGeometry(0.095, 0.095, 0.03, 10), pos: [px, 0.275, -2.38] as [number, number, number], colorHex: 0x451a03 },
      { geo: new THREE.DodecahedronGeometry(0.16, 0), pos: [px, 0.44, -2.38] as [number, number, number], colorHex: 0x16a34a },
      { geo: new THREE.DodecahedronGeometry(0.12, 0), pos: [px + 0.06, 0.56, -2.35] as [number, number, number], colorHex: 0x22c55e },
      { geo: new THREE.DodecahedronGeometry(0.11, 0), pos: [px - 0.05, 0.52, -2.41] as [number, number, number], colorHex: 0x15803d },
    ]),
  ];

  // Festive overhead pennant bunting crossing the aisles at y = 2.58
  pushBuntingCord(archParts, 2.58, 1.35, -2.06, 2.06, 13);
  pushBuntingCord(archParts, 2.58, -1.05, -2.06, 2.06, 13);

  const wallsMesh = new THREE.Mesh(
    mergeColoredParts(archParts),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.04 })
  );
  wallsMesh.name = 'store_architecture';
  group.add(wallsMesh);

  // ---------------------------------------------------------------------------
  // 3. Sunny Levi-Sensei 3D Town Exterior Streetscape (1 merged draw call!)
  // ---------------------------------------------------------------------------
  const townParts: ColoredPart[] = [
    // South Frontage: red-and-white striped Japanese shop awning outside sliding doors
    ...Array.from({ length: 12 }, (_, i) => ({
      geo: new THREE.BoxGeometry(0.36, 0.08, 0.86),
      pos: [-1.98 + i * 0.36, 2.40, 3.12] as [number, number, number],
      rot: [0.24, 0, 0] as [number, number, number],
      colorHex: i % 2 === 0 ? 0xdc2626 : 0xffffff,
    })),

    // Concrete tiled sidewalk outside front entrance + curb
    { geo: new THREE.BoxGeometry(18, 0.06, 2.0), pos: [0, -0.04, 3.65], colorHex: 0xd6d3d1 },
    { geo: new THREE.BoxGeometry(18, 0.09, 0.16), pos: [0, -0.055, 4.62], colorHex: 0x94a3b8 },
    // Asphalt street
    { geo: new THREE.BoxGeometry(20, 0.06, 5.6), pos: [0, -0.10, 7.40], colorHex: 0x475569 },
    // White zebra crosswalk stripes right outside the shop doors
    ...Array.from({ length: 6 }, (_, i) => ({
      geo: new THREE.BoxGeometry(1.8, 0.015, 0.38),
      pos: [0, -0.062, 5.25 + i * 0.82] as [number, number, number],
      colorHex: 0xffffff,
    })),
    // Dashed yellow center line left & right of crosswalk
    ...[-7.5, -5.4, -3.3, 3.3, 5.4, 7.5].map((lx) => ({
      geo: new THREE.BoxGeometry(1.15, 0.015, 0.12),
      pos: [lx, -0.062, 7.40] as [number, number, number],
      colorHex: 0xfacc15,
    })),
    // Far sidewalk
    { geo: new THREE.BoxGeometry(20, 0.06, 2.0), pos: [0, -0.04, 11.20], colorHex: 0xd6d3d1 },
    { geo: new THREE.BoxGeometry(20, 0.06, 8.0), pos: [0, -0.06, 16.0], colorHex: 0x86efac },

    // Sidewalk streetlamp & iconic red Japanese drink vending machine outside South storefront
    { geo: new THREE.CylinderGeometry(0.06, 0.09, 3.8, 8), pos: [2.35, 1.85, 4.25], colorHex: 0x334155 },
    { geo: new THREE.SphereGeometry(0.20, 10, 8), pos: [2.35, 3.78, 4.25], colorHex: 0xfef9c3 },
    { geo: new THREE.BoxGeometry(0.95, 1.85, 0.65), pos: [-2.85, 0.90, 3.15], colorHex: 0xdc2626 },
    { geo: new THREE.BoxGeometry(0.76, 0.82, 0.04), pos: [-2.85, 1.24, 3.49], colorHex: 0xe0f2fe },
    { geo: new THREE.BoxGeometry(0.74, 0.24, 0.06), pos: [-2.85, 0.36, 3.49], colorHex: 0x1e293b },

    // 4 Colorful Levi-Sensei 3D Town Buildings across the South street
    // 1. Convenience Store (x = -4.6)
    { geo: new THREE.BoxGeometry(3.3, 3.1, 2.6), pos: [-4.6, 1.52, 13.7], colorHex: 0xf8fafc },
    { geo: new THREE.BoxGeometry(3.4, 0.24, 2.7), pos: [-4.6, 2.88, 13.7], colorHex: 0x16a34a },
    { geo: new THREE.BoxGeometry(3.42, 0.14, 2.72), pos: [-4.6, 2.68, 13.7], colorHex: 0xf97316 },
    { geo: new THREE.BoxGeometry(3.42, 0.12, 2.72), pos: [-4.6, 2.54, 13.7], colorHex: 0xdc2626 },
    { geo: new THREE.BoxGeometry(2.5, 1.65, 0.08), pos: [-4.6, 0.92, 12.38], colorHex: 0x7dd3fc },

    // 2. Cozy Town Bakery / Cafe (x = -0.8)
    { geo: new THREE.BoxGeometry(3.1, 3.8, 2.8), pos: [-0.8, 1.87, 13.8], colorHex: 0xfef3c7 },
    { geo: new THREE.ConeGeometry(2.45, 1.5, 4), pos: [-0.8, 4.50, 13.8], rot: [0, Math.PI / 4, 0], colorHex: 0xc2410c },
    { geo: new THREE.BoxGeometry(2.6, 0.22, 0.72), pos: [-0.8, 2.15, 12.12], colorHex: 0xdc2626 },
    { geo: new THREE.BoxGeometry(0.95, 1.0, 0.08), pos: [-1.45, 3.0, 12.38], colorHex: 0xfde68a },
    { geo: new THREE.BoxGeometry(0.95, 1.0, 0.08), pos: [-0.15, 3.0, 12.38], colorHex: 0xfde68a },
    { geo: new THREE.BoxGeometry(2.1, 1.35, 0.08), pos: [-0.8, 0.85, 12.38], colorHex: 0xbae6fd },

    // 3. Pastel Mint Flower Shop (x = 3.0)
    { geo: new THREE.BoxGeometry(3.0, 3.4, 2.7), pos: [3.0, 1.67, 13.75], colorHex: 0xd1fae5 },
    { geo: new THREE.BoxGeometry(3.15, 0.35, 2.85), pos: [3.0, 3.50, 13.75], colorHex: 0x334155 },
    { geo: new THREE.BoxGeometry(2.2, 1.5, 0.08), pos: [3.0, 0.92, 12.38], colorHex: 0xbae6fd },
    { geo: new THREE.BoxGeometry(0.65, 0.42, 0.55), pos: [2.25, 0.20, 12.0], colorHex: 0xf472b6 },
    { geo: new THREE.BoxGeometry(0.65, 0.42, 0.55), pos: [3.0, 0.20, 12.0], colorHex: 0xfacc15 },
    { geo: new THREE.BoxGeometry(0.65, 0.42, 0.55), pos: [3.75, 0.20, 12.0], colorHex: 0xa855f7 },

    // 4. Neighborhood Bookstore (x = 6.6)
    { geo: new THREE.BoxGeometry(3.2, 4.4, 2.8), pos: [6.6, 2.17, 13.8], colorHex: 0xfef08a },
    { geo: new THREE.BoxGeometry(3.38, 0.42, 2.98), pos: [6.6, 4.55, 13.8], colorHex: 0x1d4ed8 },
    { geo: new THREE.BoxGeometry(2.1, 1.4, 0.08), pos: [6.6, 0.90, 12.38], colorHex: 0x93c5fd },
    { geo: new THREE.BoxGeometry(0.92, 1.0, 0.08), pos: [5.95, 3.25, 12.38], colorHex: 0xbae6fd },
    { geo: new THREE.BoxGeometry(0.92, 1.0, 0.08), pos: [7.25, 3.25, 12.38], colorHex: 0xbae6fd },

    // North Back-Street Pocket Park & Houses (visible through North-West & North-East corner windows!)
    { geo: new THREE.BoxGeometry(18, 0.08, 11.2), pos: [0, -0.06, -8.3], colorHex: 0x86efac },
    { geo: new THREE.BoxGeometry(16, 0.05, 1.4), pos: [0, -0.03, -4.4], colorHex: 0xe7e5e4 },
    // Pastel Japanese Town Houses behind the pocket park
    { geo: new THREE.BoxGeometry(3.2, 3.2, 2.8), pos: [-3.8, 1.56, -11.4], colorHex: 0xfef3c7 },
    { geo: new THREE.ConeGeometry(2.5, 1.45, 4), pos: [-3.8, 3.85, -11.4], rot: [0, Math.PI / 4, 0], colorHex: 0xb45309 },
    { geo: new THREE.BoxGeometry(0.85, 0.9, 0.08), pos: [-4.4, 2.1, -9.98], colorHex: 0xbae6fd },
    { geo: new THREE.BoxGeometry(0.85, 0.9, 0.08), pos: [-3.2, 2.1, -9.98], colorHex: 0xbae6fd },

    { geo: new THREE.BoxGeometry(3.4, 3.6, 2.8), pos: [0.2, 1.76, -11.6], colorHex: 0xffe4e6 },
    { geo: new THREE.BoxGeometry(3.55, 0.42, 2.95), pos: [0.2, 3.74, -11.6], colorHex: 0x475569 },
    { geo: new THREE.BoxGeometry(1.1, 0.95, 0.08), pos: [0.2, 2.3, -10.18], colorHex: 0xfde68a },

    { geo: new THREE.BoxGeometry(3.2, 3.3, 2.8), pos: [4.0, 1.61, -11.3], colorHex: 0xe0f2fe },
    { geo: new THREE.ConeGeometry(2.5, 1.45, 4), pos: [4.0, 3.95, -11.3], rot: [0, Math.PI / 4, 0], colorHex: 0x1e3a8a },
    { geo: new THREE.BoxGeometry(0.85, 0.9, 0.08), pos: [3.4, 2.15, -9.88], colorHex: 0xfef08a },
    { geo: new THREE.BoxGeometry(0.85, 0.9, 0.08), pos: [4.6, 2.15, -9.88], colorHex: 0xfef08a },

    // Puffy white clouds floating in North & South skies
    ...([
      [-3.5, 7.6, 15.0],
      [2.8, 8.2, 16.5],
      [-2.8, 7.2, -13.0],
      [3.2, 7.9, -14.0],
    ] as Array<[number, number, number]>).flatMap(([cx, cy, cz]) => [
      { geo: new THREE.SphereGeometry(1.05, 8, 6), pos: [cx, cy, cz] as [number, number, number], scale: [1.3, 0.72, 0.85] as [number, number, number], colorHex: 0xffffff },
      { geo: new THREE.SphereGeometry(0.82, 8, 6), pos: [cx + 0.95, cy - 0.15, cz] as [number, number, number], scale: [1.2, 0.65, 0.8] as [number, number, number], colorHex: 0xffffff },
      { geo: new THREE.SphereGeometry(0.75, 8, 6), pos: [cx - 0.88, cy - 0.2, cz] as [number, number, number], scale: [1.15, 0.62, 0.8] as [number, number, number], colorHex: 0xffffff },
    ]),
  ];

  // Sakura Cherry Blossom & Green Street Trees lining South & North streetscapes
  pushTownTree(townParts, -5.8, 10.6, true, 1.05);
  pushTownTree(townParts, 1.1, 10.8, true, 0.95);
  pushTownTree(townParts, 5.1, 10.7, false, 1.05);
  pushTownTree(townParts, -2.5, 10.7, false, 0.90);
  pushTownTree(townParts, -2.6, -6.2, true, 0.95);
  pushTownTree(townParts, 2.5, -6.6, true, 1.0);
  pushTownTree(townParts, -4.4, -8.4, false, 1.1);
  pushTownTree(townParts, 4.2, -8.2, false, 1.05);

  const townMesh = new THREE.Mesh(
    mergeColoredParts(townParts),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02 })
  );
  townMesh.name = 'store_town_exterior';
  group.add(townMesh);

  // ---------------------------------------------------------------------------
  // 4. Translucent Storefront & Corner Window Glass (1 merged draw call!)
  // ---------------------------------------------------------------------------
  const glassPaneParts = [
    // South sliding doors, side windows & transom
    { geo: new THREE.PlaneGeometry(4.12, 2.54), pos: [0, 1.65, hd - 0.01] as [number, number, number] },
    // North-West corner window
    { geo: new THREE.PlaneGeometry(1.12, 2.10), pos: [-1.52, 1.57, -hd + 0.01] as [number, number, number] },
    // North-East corner window
    { geo: new THREE.PlaneGeometry(1.18, 2.10), pos: [1.49, 1.57, -hd + 0.01] as [number, number, number] },
    // VIP Showroom South display window
    { geo: new THREE.PlaneGeometry(2.10, 1.74), pos: [3.80, 1.55, VIP_ROOM_MAX_Z - 0.01] as [number, number, number] },
  ];
  const storefrontGlassMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    roughness: 0.06,
    metalness: 0.14,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const storefrontGlass = new THREE.Mesh(mergeSimpleParts(glassPaneParts), storefrontGlassMat);
  storefrontGlass.name = 'store_storefront_glass';
  storefrontGlass.renderOrder = 4;
  group.add(storefrontGlass);

  // ---------------------------------------------------------------------------
  // 5. Raised North Grand Header Banner Face (y = 2.84 — clear above VIP sign at y = 2.24!)
  // ---------------------------------------------------------------------------
  const archTex = createGrandArchTexture(placements.length);
  const archFaceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: archTex ?? undefined,
    emissive: 0xffffff,
    emissiveMap: archTex ?? undefined,
    emissiveIntensity: 0.18,
    roughness: 0.30,
  });
  const archSign = new THREE.Mesh(new THREE.PlaneGeometry(2.32, 0.34), archFaceMat);
  archSign.position.set(0, 2.84, -hd + 0.14 + 0.034);
  archSign.name = 'store_grand_arch_sign';
  group.add(archSign);

  // ---------------------------------------------------------------------------
  // 6. Individually Frustum-Culled Wing & VIP Showroom Sign Faces (1 draw call each)
  // ---------------------------------------------------------------------------
  const wingSignMeshes: Array<{ mesh: THREE.Mesh; sphere: THREE.Sphere }> = [];
  const wingSignFaceGeo = new THREE.PlaneGeometry(1.14, 0.22);
  const addSignFace = (name: string, nameEn: string, nameJa: string, accentHex: number, x: number, y: number, z: number, rotY: number) => {
    const tex = createWingSignTexture(nameEn, nameJa, accentHex);
    const faceMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex ?? undefined,
      emissive: 0xffffff,
      emissiveMap: tex ?? undefined,
      emissiveIntensity: 0.16,
      roughness: 0.30,
    });
    const signMesh = new THREE.Mesh(wingSignFaceGeo, faceMat);
    signMesh.position.set(x + Math.sin(rotY) * 0.028, y, z + Math.cos(rotY) * 0.028);
    signMesh.rotation.y = rotY;
    signMesh.name = name;
    group.add(signMesh);
    wingSignMeshes.push({
      mesh: signMesh,
      sphere: new THREE.Sphere(new THREE.Vector3(x, y, z), 0.85),
    });
  };
  for (const b of wingBays) {
    addSignFace(`store_wing_sign_${b.wingId}`, b.nameEn, b.nameJa, b.accentHex, b.signX, b.signY, b.signZ, b.signRotY);
  }
  showroomSigns.forEach((s, idx) => {
    addSignFace(`store_showroom_sign_${idx}`, s.titleEn, s.titleJa, s.accentHex, s.x, s.y, s.z, s.rotY);
  });

  // ---------------------------------------------------------------------------
  // 6B. Level 5 VIP Showroom Barrier (Velvet Rope, Brass Stanchions, Amber Glass & Plaque)
  // ---------------------------------------------------------------------------
  const vipBarrierGroup = new THREE.Group();
  vipBarrierGroup.name = 'vip_showroom_barrier';
  const barrierCtrZ = (VIP_GATE_Z_MIN + VIP_GATE_Z_MAX) * 0.5;
  const ropeParts: ColoredPart[] = [
    // Two brass/gold stanchion posts inside the archway
    ...([-2.02, -1.18] as const).flatMap((pz) => [
      { geo: new THREE.CylinderGeometry(0.11, 0.13, 0.035, 14), pos: [VIP_ROOM_MIN_X, 0.0175, pz] as [number, number, number], colorHex: 0xd97706 },
      { geo: new THREE.CylinderGeometry(0.022, 0.024, 0.94, 10), pos: [VIP_ROOM_MIN_X, 0.49, pz] as [number, number, number], colorHex: 0xf59e0b },
      { geo: new THREE.SphereGeometry(0.044, 10, 8), pos: [VIP_ROOM_MIN_X, 0.98, pz] as [number, number, number], colorHex: 0xfbbf24 },
    ]),
    // Crimson velvet rope bar spanning posts with slight natural droop
    { geo: new THREE.CylinderGeometry(0.022, 0.022, 0.84, 10), pos: [VIP_ROOM_MIN_X, 0.90, barrierCtrZ] as [number, number, number], rot: [Math.PI / 2, 0, 0] as [number, number, number], colorHex: 0xb91c1c },
  ];
  const vipRopeMesh = new THREE.Mesh(
    mergeColoredParts(ropeParts),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.45 })
  );
  vipRopeMesh.name = 'vip_barrier_stanchions';
  vipBarrierGroup.add(vipRopeMesh);

  const vipGlassPane = new THREE.Mesh(
    new THREE.PlaneGeometry(VIP_GATE_Z_MAX - VIP_GATE_Z_MIN, 2.34),
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.12,
      metalness: 0.18,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  vipGlassPane.position.set(VIP_ROOM_MIN_X, 1.17, barrierCtrZ);
  vipGlassPane.rotation.y = -Math.PI / 2;
  vipGlassPane.renderOrder = 5;
  vipGlassPane.name = 'vip_barrier_glass';
  vipBarrierGroup.add(vipGlassPane);

  const vipPlaqueTex = createVipBarrierPlaqueTexture();
  const vipPlaque = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 0.46),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: vipPlaqueTex ?? undefined,
      emissive: 0xfbbf24,
      emissiveMap: vipPlaqueTex ?? undefined,
      emissiveIntensity: 0.22,
      roughness: 0.28,
    })
  );
  vipPlaque.position.set(VIP_ROOM_MIN_X - 0.06, 1.48, barrierCtrZ);
  vipPlaque.rotation.y = -Math.PI / 2;
  vipPlaque.name = 'vip_barrier_plaque';
  vipBarrierGroup.add(vipPlaque);
  group.add(vipBarrierGroup);

  // ---------------------------------------------------------------------------
  // 7. LOD0 Bandai Gashapon Station Instanced Meshes w/ LIVE vs. INACTIVE Contrast
  // ---------------------------------------------------------------------------
  const modernBodyGeo = mergeColoredParts([
    // Lower modular housing with recessed bottom-left pickup pocket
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
    // Flush stackable top lid
    { geo: new THREE.BoxGeometry(0.328, 0.027, 0.270), pos: [0, 0.6715, 0], colorHex: 0xf8fafc },
  ]);

  // Colored front accent bezel rendered ONLY on LIVE middle-row shop machines
  const liveBezelGeo = mergeSimpleParts([
    { geo: new THREE.BoxGeometry(0.336, 0.024, 0.018), pos: [0, 0.672, 0.138] }, // top colored bar
    { geo: new THREE.BoxGeometry(0.014, 0.672, 0.014), pos: [-0.163, 0.342, 0.138] }, // left accent strip
    { geo: new THREE.BoxGeometry(0.014, 0.672, 0.014), pos: [0.163, 0.342, 0.138] }, // right accent strip
    { geo: new THREE.BoxGeometry(0.336, 0.018, 0.018), pos: [0, 0.008, 0.138] }, // bottom sill bar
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

  const modernBodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.06 });
  const liveBezelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.25,
    metalness: 0.15,
  });
  const livePanelTex = createBandaiControlPanelTexture(100);
  const inactivePanelTex = createInactiveControlPanelTexture();
  const modernPanelLiveMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: livePanelTex ?? undefined,
    alphaTest: 0.5,
    roughness: 0.26,
    metalness: 0.04,
  });
  const modernPanelInactiveMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: inactivePanelTex ?? undefined,
    alphaTest: 0.5,
    roughness: 0.44,
    metalness: 0.02,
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

  const modernBodyInst = makeInst(modernBodyGeo, modernBodyMat, maxUnits, 'basic_modern_body', true);
  const liveBezelInst = makeInst(liveBezelGeo, liveBezelMat, Math.max(1, placements.length), 'basic_modern_live_bezel', true);
  const modernPanelLiveInst = makeInst(modernPanelGeo, modernPanelLiveMat, Math.max(1, placements.length), 'basic_modern_panel_live');
  const modernPanelInactiveInst = makeInst(modernPanelGeo, modernPanelInactiveMat, maxUnits, 'basic_modern_panel_inactive');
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
  marqueeMat.customProgramCacheKey = () => 'gacha-store-marquee-atlas-v4';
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
  // 8. Interactive Floor Markers (2 lightweight meshes)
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

  // Scratch math objects & 4x30-bit visibility bitmask cache (0 GC/frame, up to 120 units)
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
  let lastM3 = -1;
  let lastSwappedId: string | null | undefined = undefined;
  let lastVisibleActiveCount = 0;
  let lastCulledActiveCount = 0;

  const setVipGateUnlocked = (unlocked: boolean) => {
    vipBarrierGroup.visible = !unlocked;
  };

  const updateVisibility = (
    frustum: THREE.Frustum,
    activeSwappedMachineId: string | null
  ): { visibleBasicCount: number; culledCount: number } => {
    // 1. Frustum-cull individual overhead wing & showroom signs
    for (let i = 0; i < wingSignMeshes.length; i++) {
      const ws = wingSignMeshes[i];
      ws.mesh.visible = frustum.intersectsSphere(ws.sphere);
    }

    // 2. Compute 4x30-bit visibility bitmask for all active + decorative units
    let m0 = 0;
    let m1 = 0;
    let m2 = 0;
    let m3 = 0;
    for (let i = 0; i < slotCount; i++) {
      const u = unifiedSlots[i];
      if (u.isActive && u.machineId === activeSwappedMachineId) continue;
      if (frustum.intersectsSphere(unitSpheres[i])) {
        if (i < 30) m0 |= 1 << i;
        else if (i < 60) m1 |= 1 << (i - 30);
        else if (i < 90) m2 |= 1 << (i - 60);
        else m3 |= 1 << (i - 90);
      }
    }

    if (
      m0 === lastM0 &&
      m1 === lastM1 &&
      m2 === lastM2 &&
      m3 === lastM3 &&
      activeSwappedMachineId === lastSwappedId
    ) {
      return { visibleBasicCount: lastVisibleActiveCount, culledCount: lastCulledActiveCount };
    }
    lastM0 = m0;
    lastM1 = m1;
    lastM2 = m2;
    lastM3 = m3;
    lastSwappedId = activeSwappedMachineId;

    let modIdx = 0;
    let liveModIdx = 0;
    let inactModIdx = 0;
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
            : i < 90
              ? (m2 & (1 << (i - 60))) !== 0
              : (m3 & (1 << (i - 90))) !== 0;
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
        modernBodyInst.setColorAt(modIdx, _color.setHex(u.isActive ? 0xffffff : 0xd8e0ea));
        modernGlassInst.setMatrixAt(modIdx, _mRoot);
        modIdx++;

        if (u.isActive) {
          modernPanelLiveInst.setMatrixAt(liveModIdx, _mRoot);
          liveBezelInst.setMatrixAt(liveModIdx, _mRoot);
          liveBezelInst.setColorAt(liveModIdx, _color.setHex(u.accentHex));
          liveModIdx++;
        } else {
          modernPanelInactiveInst.setMatrixAt(inactModIdx, _mRoot);
          inactModIdx++;
        }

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
    modernGlassInst.count = modIdx;
    modernBodyInst.visible = modIdx > 0;
    modernGlassInst.visible = modIdx > 0;
    if (modIdx > 0) {
      modernBodyInst.instanceMatrix.needsUpdate = true;
      if (modernBodyInst.instanceColor) modernBodyInst.instanceColor.needsUpdate = true;
      modernGlassInst.instanceMatrix.needsUpdate = true;
    }

    modernPanelLiveInst.count = liveModIdx;
    liveBezelInst.count = liveModIdx;
    modernPanelLiveInst.visible = liveModIdx > 0;
    liveBezelInst.visible = liveModIdx > 0;
    if (liveModIdx > 0) {
      modernPanelLiveInst.instanceMatrix.needsUpdate = true;
      liveBezelInst.instanceMatrix.needsUpdate = true;
      if (liveBezelInst.instanceColor) liveBezelInst.instanceColor.needsUpdate = true;
    }

    modernPanelInactiveInst.count = inactModIdx;
    modernPanelInactiveInst.visible = inactModIdx > 0;
    if (inactModIdx > 0) {
      modernPanelInactiveInst.instanceMatrix.needsUpdate = true;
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
    setVipGateUnlocked,
    updateVisibility,
    raycastMachine,
    dispose: () => disposeObject3D(group),
  };
}
