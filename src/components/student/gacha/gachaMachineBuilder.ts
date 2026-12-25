import * as THREE from 'three';
import { createContactShadowMesh, disposeObject3D } from '@/utils/classroom3d';

export type GachaMachineStyle = 'modern' | 'retro';
export type GachaCapsuleCategory = 'aura' | 'avatar' | 'kart' | 'title' | 'master';

export interface GachaCapsulePalette {
  id: GachaCapsuleCategory;
  bottomHex: number;
  topHex: number;
  seamHex: number;
  glowHex: string;
  labelEn: string;
  labelJa: string;
}

export const GACHA_CAPSULE_PALETTES: Record<GachaCapsuleCategory, GachaCapsulePalette> = {
  aura: {
    id: 'aura',
    bottomHex: 0xf59e0b, // Warm Gold
    topHex: 0xfef3c7,    // Pale Amber translucent cap
    seamHex: 0xfbbf24,
    glowHex: '#fbbf24',
    labelEn: 'Aura',
    labelJa: 'オーラ',
  },
  avatar: {
    id: 'avatar',
    bottomHex: 0xec4899, // Sakura Pink
    topHex: 0xfce7f3,    // Frosted Blossom cap
    seamHex: 0xf472b6,
    glowHex: '#f472b6',
    labelEn: 'Avatar',
    labelJa: 'アバター',
  },
  kart: {
    id: 'kart',
    bottomHex: 0xef4444, // Racing Crimson
    topHex: 0xbae6fd,    // Aerodynamic Cyan cap
    seamHex: 0x38bdf8,
    glowHex: '#38bdf8',
    labelEn: 'Kart',
    labelJa: 'カート',
  },
  title: {
    id: 'title',
    bottomHex: 0x7c3aed, // Royal Violet
    topHex: 0xede9fe,    // Soft Lavender cap
    seamHex: 0xa78bfa,
    glowHex: '#a78bfa',
    labelEn: 'Title',
    labelJa: '称号',
  },
  master: {
    id: 'master',
    bottomHex: 0x10b981, // Emerald Champion
    topHex: 0xfde68a,    // Radiant Gold cap
    seamHex: 0xfbbf24,
    glowHex: '#34d399',
    labelEn: 'Master XP',
    labelJa: 'マスターXP',
  },
};

export interface GachaChuteAnchors {
  coinStart: THREE.Vector3;
  coinEnd: THREE.Vector3;
  crankCenter: THREE.Vector3;
  dropStart: THREE.Vector3;
  chuteBend: THREE.Vector3;
  flapExit: THREE.Vector3;
  trayRest: THREE.Vector3;
  revealCenter: THREE.Vector3;
}

export type GachaCapsuleVisualStyle = 'standard' | 'chrome_silver' | 'gold_foil' | 'rainbow_pearl';

export interface GachaMachineBranding {
  titleEn?: string;
  titleJa?: string;
  costGold?: number;
  accentHex?: number;
}

export interface GachaDispensedCapsule {
  root: THREE.Group;
  topHalf: THREE.Group;
  bottomHalf: THREE.Group;
  innerGlow: THREE.Mesh;
  hitMesh: THREE.Mesh;
  setCategory: (category: GachaCapsuleCategory, capsuleStyle?: GachaCapsuleVisualStyle) => void;
  updateVisualPulse: (elapsedSec: number) => void;
}

export interface GachaSparkleBurst {
  instancedMesh: THREE.InstancedMesh;
  update: (progress01: number) => void;
}

export interface GachaMachineRig {
  group: THREE.Group;
  style: GachaMachineStyle;
  crankPivot: THREE.Group;
  crankHitMesh: THREE.Mesh;
  coinSlotHitMesh: THREE.Mesh;
  chamberHitMesh: THREE.Mesh;
  coinMesh: THREE.Group;
  flapPivot: THREE.Group;
  dispensedCapsule: GachaDispensedCapsule;
  sparkleBurst: GachaSparkleBurst;
  chuteAnchors: GachaChuteAnchors;
  updateCapsules: (elapsedSec: number, tumbleIntensity: number, crankAngleRad: number) => void;
  applyPhysicsCapsules: (
    positions: Float32Array,
    quaternions: Float32Array,
    count: number,
    hiddenIndex?: number
  ) => void;
  setLedState: (mode: 'idle' | 'ready' | 'spinning' | 'win', elapsedSec: number) => void;
  setAgitatorAngle: (angleRad: number) => void;
  dispose: () => void;
}

interface InternalCapsuleSeed {
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  phase: number;
  speed: number;
  axis: THREE.Vector3;
  paletteKey: GachaCapsuleCategory;
}

export const CAPSULE_RADIUS = 0.036;
const DISPENSED_CAPSULE_RADIUS = 0.042;
export const INTERNAL_CAPSULE_COUNT = 26;
const SPARKLE_COUNT = 24;

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    draw(ctx, width, height);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function hexToCss(hex?: number, fallback = '#e11d48'): string {
  if (typeof hex !== 'number') return fallback;
  return `#${hex.toString(16).padStart(6, '0')}`;
}

function createModernMarqueeTexture(branding?: GachaMachineBranding): THREE.CanvasTexture | null {
  const titleEn = (branding?.titleEn || 'LEVI-SENSEI GACHA').toUpperCase().slice(0, 18);
  const cost = branding?.costGold ?? 100;
  const subLabel = branding?.titleJa
    ? `${branding.titleJa.slice(0, 9)} • ${cost}G`
    : `ガチャポン • ${cost}G`;
  const accentCss = hexToCss(branding?.accentHex, '#e11d48');

  return makeCanvasTexture(512, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.55, '#fef9c3');
    grad.addColorStop(1, '#e0f2fe');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Bold themed header banner
    ctx.fillStyle = accentCss;
    ctx.fillRect(10, 10, w - 20, 88);

    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 7;
    ctx.strokeRect(10, 10, w - 20, 88);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = titleEn.length > 14 ? '900 34px sans-serif' : '900 42px sans-serif';
    ctx.fillText(titleEn, w / 2, 55);

    // Solid deep-navy pill behind Japanese subtitle for razor-sharp readability
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(38, 112, w - 76, 56, 28);
    } else {
      ctx.rect(38, 112, w - 76, 56);
    }
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.font = '900 30px sans-serif';
    ctx.fillText(subLabel, w / 2, 141);

    // Colorful miniature capsule dots
    const dotColors = ['#f59e0b', '#ec4899', '#ef4444', '#7c3aed', '#10b981'];
    const startX = w / 2 - 120;
    dotColors.forEach((col, i) => {
      const cx = startX + i * 60;
      const cy = 208;
      ctx.beginPath();
      ctx.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, 21, Math.PI, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.fill();
    });
  });
}

function createModernCrestTexture(branding?: GachaMachineBranding): THREE.CanvasTexture | null {
  const cost = branding?.costGold ?? 100;
  const accentCss = hexToCss(branding?.accentHex, '#e11d48');
  return makeCanvasTexture(512, 96, (ctx, w, h) => {
    ctx.fillStyle = accentCss;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    ctx.fillStyle = '#fef9c3';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 42px sans-serif';
    ctx.fillText(`★ GACHAPON • ${cost}G ★`, w / 2, h / 2 + 2);
  });
}

function createRetroPlaqueTexture(branding?: GachaMachineBranding): THREE.CanvasTexture | null {
  const titleEn = (branding?.titleEn || 'LUCKY GACHA').toUpperCase().slice(0, 14);
  const cost = branding?.costGold ?? 100;
  const subLabel = branding?.titleJa
    ? `${branding.titleJa.slice(0, 9)} • ${cost}G`
    : `レトロガチャ • ${cost}G`;
  const accentCss = hexToCss(branding?.accentHex, '#991b1b');

  return makeCanvasTexture(512, 192, (ctx, w, h) => {
    // Rich warm cream vintage enamel base
    ctx.fillStyle = '#fffbeb';
    ctx.fillRect(0, 0, w, h);

    // Bold cherry-red outer border & gold inner trim
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, w - 18, h - 18);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 6;
    ctx.strokeRect(24, 24, w - 48, h - 48);

    ctx.fillStyle = '#7f1d1d';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = titleEn.length > 11 ? '900 40px sans-serif' : '900 54px sans-serif';
    ctx.fillText(titleEn, w / 2, 74);

    // Deep-crimson ribbon for crisp Japanese subtitle
    ctx.fillStyle = accentCss;
    ctx.fillRect(58, 108, w - 116, 48);
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 28px sans-serif';
    ctx.fillText(subLabel, w / 2, 133);
  });
}

function createDialDecalTexture(): THREE.CanvasTexture | null {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(cx, cy, 126, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#e11d48';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(cx, cy, 108, 0, Math.PI * 2);
    ctx.stroke();

    // Clockwise curved arrow ticks
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, 78, -Math.PI * 0.65, Math.PI * 0.12);
    ctx.stroke();

    // Arrowhead
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(cx + 76, cy + 38);
    ctx.lineTo(cx + 96, cy + 10);
    ctx.lineTo(cx + 58, cy + 16);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#e11d48';
    ctx.font = '900 38px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('↻', cx, cy + 78);
  });
}

function createFlapTexture(isRetro: boolean): THREE.CanvasTexture | null {
  return makeCanvasTexture(256, 192, (ctx, w, h) => {
    ctx.fillStyle = isRetro ? 'rgba(203, 213, 225, 0.9)' : 'rgba(226, 232, 240, 0.55)';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = isRetro ? '#475569' : 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    ctx.fillStyle = isRetro ? '#1e293b' : '#334155';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 44px sans-serif';
    ctx.fillText('PUSH', w / 2, h / 2 - 14);
    ctx.font = '900 28px sans-serif';
    ctx.fillText('おす', w / 2, h / 2 + 34);
  });
}

function createCoinFaceTexture(): THREE.CanvasTexture | null {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const grad = ctx.createRadialGradient(cx - 24, cy - 28, 12, cx, cy, 126);
    grad.addColorStop(0, '#fef08a');
    grad.addColorStop(0.55, '#f59e0b');
    grad.addColorStop(1, '#b45309');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 126, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, 102, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#78350f';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 84px sans-serif';
    ctx.fillText('100', cx, cy + 4);
  });
}

function createPriceBadgeTexture(costGold = 100): THREE.CanvasTexture | null {
  return makeCanvasTexture(128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#78350f';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = costGold >= 100 ? '900 30px sans-serif' : '900 34px sans-serif';
    ctx.fillText(`${costGold}G`, w / 2, h / 2 + 2);
  });
}

function buildCoinMesh(): THREE.Group {
  const coin = new THREE.Group();
  const faceTex = createCoinFaceTexture();
  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    metalness: 0.9,
    roughness: 0.22,
  });
  const faceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: faceTex ?? undefined,
    metalness: 0.85,
    roughness: 0.2,
    emissive: 0x78350f,
    emissiveIntensity: 0.15,
  });
  const geo = new THREE.CylinderGeometry(0.024, 0.024, 0.005, 24);
  const mesh = new THREE.Mesh(geo, [edgeMat, faceMat, faceMat]);
  // Orient coin vertically facing sideways into the vertical slot
  mesh.rotation.z = Math.PI / 2;
  coin.add(mesh);
  coin.visible = false;
  return coin;
}

function buildInternalCapsules(style: GachaMachineStyle): {
  group: THREE.Group;
  update: (elapsedSec: number, tumbleIntensity: number, crankAngleRad: number) => void;
  applyPhysicsTransforms: (
    positions: Float32Array,
    quaternions: Float32Array,
    count: number,
    hiddenIndex?: number
  ) => void;
} {
  const group = new THREE.Group();
  group.renderOrder = 2;

  const rand = seededRandom(style === 'modern' ? 202612 : 197804);
  const categories: GachaCapsuleCategory[] = ['aura', 'avatar', 'kart', 'title', 'master'];

  // Bottom solid glossy hemisphere
  const bottomGeo = new THREE.SphereGeometry(CAPSULE_RADIUS, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const bottomMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.22,
    metalness: 0.08,
  });
  const bottomInst = new THREE.InstancedMesh(bottomGeo, bottomMat, INTERNAL_CAPSULE_COUNT);
  bottomInst.renderOrder = 2;

  // Top translucent/frosted hemisphere
  const topGeo = new THREE.SphereGeometry(CAPSULE_RADIUS * 1.005, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  const topMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.18,
    metalness: 0.04,
    transparent: true,
    opacity: 0.88,
  });
  const topInst = new THREE.InstancedMesh(topGeo, topMat, INTERNAL_CAPSULE_COUNT);
  topInst.renderOrder = 3;

  const seeds: InternalCapsuleSeed[] = [];
  const tempColor = new THREE.Color();

  for (let i = 0; i < INTERNAL_CAPSULE_COUNT; i++) {
    const paletteKey = categories[i % categories.length];
    const palette = GACHA_CAPSULE_PALETTES[paletteKey];
    let basePos: THREE.Vector3;

    if (style === 'modern') {
      // Layered pile inside rectangular acrylic chamber (y: 0.372..0.655)
      const layer = Math.floor(i / 9);
      const col = i % 3;
      const row = Math.floor((i % 9) / 3);
      basePos = new THREE.Vector3(
        -0.088 + col * 0.088 + (rand() - 0.5) * 0.036,
        0.412 + layer * 0.064 + (rand() - 0.5) * 0.016,
        -0.062 + row * 0.056 + (rand() - 0.5) * 0.024
      );
    } else {
      // Packed spherical pile inside retro glass globe (center 0, 0.518, 0, radius 0.172)
      const u = rand();
      const v = rand();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(1 - 2 * v * 0.68); // bias slightly toward lower bowl
      const r = 0.055 + Math.pow(rand(), 0.55) * 0.068;
      basePos = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta) * r,
        0.495 - Math.abs(Math.cos(phi)) * 0.038 + (i / INTERNAL_CAPSULE_COUNT) * 0.065,
        Math.sin(phi) * Math.sin(theta) * r
      );
      // Clamp cleanly inside glass inner wall (r <= 0.125 around 0, 0.518, 0)
      const dx = basePos.x;
      const dy = basePos.y - 0.518;
      const dz = basePos.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dist > 0.122) {
        const s = 0.122 / dist;
        basePos.set(dx * s, 0.518 + dy * s, dz * s);
      }
    }

    const baseRot = new THREE.Euler(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
    const axis = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize();

    seeds.push({
      basePos,
      baseRot,
      phase: rand() * Math.PI * 2,
      speed: 2.2 + rand() * 3.4,
      axis,
      paletteKey,
    });

    tempColor.setHex(palette.bottomHex);
    bottomInst.setColorAt(i, tempColor);
    tempColor.setHex(palette.topHex);
    topInst.setColorAt(i, tempColor);
  }

  if (bottomInst.instanceColor) bottomInst.instanceColor.needsUpdate = true;
  if (topInst.instanceColor) topInst.instanceColor.needsUpdate = true;

  const dummy = new THREE.Object3D();
  const quatBase = new THREE.Quaternion();
  const quatSpin = new THREE.Quaternion();

  const update = (elapsedSec: number, tumbleIntensity: number, crankAngleRad: number) => {
    const tAmp = Math.max(0, Math.min(1, tumbleIntensity));
    for (let i = 0; i < INTERNAL_CAPSULE_COUNT; i++) {
      const seed = seeds[i];
      const wobble = Math.sin(elapsedSec * seed.speed + seed.phase) * tAmp;
      const swirl = crankAngleRad * 0.45 + elapsedSec * tAmp * 2.4;

      let px = seed.basePos.x;
      let py = seed.basePos.y;
      let pz = seed.basePos.z;

      if (tAmp > 0.002) {
        const r = Math.hypot(px, pz);
        const a = Math.atan2(pz, px) + Math.sin(swirl + seed.phase) * 0.38 * tAmp;
        px = Math.cos(a) * r + wobble * 0.014;
        pz = Math.sin(a) * r + Math.cos(elapsedSec * seed.speed * 0.9 + seed.phase) * 0.012 * tAmp;
        py = seed.basePos.y + Math.abs(wobble) * 0.028;

        // Re-clamp inside chamber bounds so capsules never poke through walls
        if (style === 'modern') {
          px = Math.max(-0.118, Math.min(0.118, px));
          py = Math.max(0.405, Math.min(0.615, py));
          pz = Math.max(-0.082, Math.min(0.082, pz));
        } else {
          const dy = py - 0.518;
          const dist = Math.sqrt(px * px + dy * dy + pz * pz);
          if (dist > 0.125) {
            const s = 0.125 / dist;
            px *= s;
            py = 0.518 + dy * s;
            pz *= s;
          }
        }
      }

      quatBase.setFromEuler(seed.baseRot);
      if (tAmp > 0.002) {
        quatSpin.setFromAxisAngle(seed.axis, swirl * 0.8 + wobble * 1.4);
        quatBase.multiply(quatSpin);
      }

      dummy.position.set(px, py, pz);
      dummy.quaternion.copy(quatBase);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      bottomInst.setMatrixAt(i, dummy.matrix);
      topInst.setMatrixAt(i, dummy.matrix);
    }
    bottomInst.instanceMatrix.needsUpdate = true;
    topInst.instanceMatrix.needsUpdate = true;
  };

  const applyPhysicsTransforms = (
    positions: Float32Array,
    quaternions: Float32Array,
    count: number,
    hiddenIndex = -1
  ) => {
    const n = Math.min(INTERNAL_CAPSULE_COUNT, count);
    for (let i = 0; i < INTERNAL_CAPSULE_COUNT; i++) {
      if (i < n) {
        dummy.position.set(
          positions[i * 3 + 0],
          positions[i * 3 + 1],
          positions[i * 3 + 2]
        );
        dummy.quaternion.set(
          quaternions[i * 4 + 0],
          quaternions[i * 4 + 1],
          quaternions[i * 4 + 2],
          quaternions[i * 4 + 3]
        );
        dummy.scale.setScalar(i === hiddenIndex ? 0.0001 : 1);
      } else {
        dummy.scale.setScalar(0.0001);
      }
      dummy.updateMatrix();
      bottomInst.setMatrixAt(i, dummy.matrix);
      topInst.setMatrixAt(i, dummy.matrix);
    }
    bottomInst.instanceMatrix.needsUpdate = true;
    topInst.instanceMatrix.needsUpdate = true;
  };

  // Seed initial matrices immediately
  update(0, 0, 0);

  group.add(bottomInst, topInst);
  return { group, update, applyPhysicsTransforms };
}

function buildDispensedCapsule(): GachaDispensedCapsule {
  const root = new THREE.Group();
  root.visible = false;

  const r = DISPENSED_CAPSULE_RADIUS;

  const bottomMat = new THREE.MeshStandardMaterial({
    color: GACHA_CAPSULE_PALETTES.aura.bottomHex,
    roughness: 0.18,
    metalness: 0.08,
  });
  const topMat = new THREE.MeshStandardMaterial({
    color: GACHA_CAPSULE_PALETTES.aura.topHex,
    roughness: 0.12,
    metalness: 0.05,
    transparent: true,
    opacity: 0.82,
  });
  const seamMat = new THREE.MeshStandardMaterial({
    color: GACHA_CAPSULE_PALETTES.aura.seamHex,
    roughness: 0.25,
    metalness: 0.25,
  });

  // Bottom half group
  const bottomHalf = new THREE.Group();
  const bottomShell = new THREE.Mesh(
    new THREE.SphereGeometry(r, 24, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    bottomMat
  );
  const bottomRim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.99, 0.0032, 10, 28), seamMat);
  bottomRim.rotation.x = Math.PI / 2;
  bottomHalf.add(bottomShell, bottomRim);

  // Top half group with subtle vent dimples
  const topHalf = new THREE.Group();
  const topShell = new THREE.Mesh(
    new THREE.SphereGeometry(r * 1.01, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2),
    topMat
  );
  topHalf.add(topShell);

  const ventMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.4,
    transparent: true,
    opacity: 0.55,
  });
  const ventGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.004, 10);
  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI * 2) / 3;
    const vent = new THREE.Mesh(ventGeo, ventMat);
    vent.position.set(Math.cos(angle) * 0.016, r * 0.94, Math.sin(angle) * 0.016);
    topHalf.add(vent);
  }

  // Soft emissive inner glow core shown during opening
  const innerGlowMat = new THREE.MeshBasicMaterial({
    color: GACHA_CAPSULE_PALETTES.aura.bottomHex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const innerGlow = new THREE.Mesh(new THREE.SphereGeometry(r * 0.72, 16, 12), innerGlowMat);
  innerGlow.renderOrder = 4;

  // Oversized invisible hit sphere for easy iPad tapping
  const hitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(r * 1.65, 12, 10),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hitMesh.name = 'gacha_capsule_hit';

  root.add(bottomHalf, topHalf, innerGlow, hitMesh);

  let activeStyle: GachaCapsuleVisualStyle = 'standard';

  const setCategory = (category: GachaCapsuleCategory, capsuleStyle: GachaCapsuleVisualStyle = 'standard') => {
    activeStyle = capsuleStyle;
    const palette = GACHA_CAPSULE_PALETTES[category] ?? GACHA_CAPSULE_PALETTES.aura;
    if (capsuleStyle === 'chrome_silver') {
      bottomMat.color.setHex(0xcbd5e1);
      bottomMat.metalness = 0.92;
      bottomMat.roughness = 0.14;
      topMat.color.setHex(0xf1f5f9);
      topMat.metalness = 0.78;
      topMat.roughness = 0.1;
      topMat.opacity = 0.88;
      seamMat.color.setHex(0x94a3b8);
      innerGlowMat.color.setHex(0xe2e8f0);
    } else if (capsuleStyle === 'gold_foil') {
      bottomMat.color.setHex(0xf59e0b);
      bottomMat.metalness = 0.94;
      bottomMat.roughness = 0.13;
      topMat.color.setHex(0xfef08a);
      topMat.metalness = 0.82;
      topMat.roughness = 0.1;
      topMat.opacity = 0.9;
      seamMat.color.setHex(0xfde047);
      innerGlowMat.color.setHex(0xfbbf24);
    } else if (capsuleStyle === 'rainbow_pearl') {
      bottomMat.color.setHex(0xec4899);
      bottomMat.metalness = 0.65;
      bottomMat.roughness = 0.12;
      topMat.color.setHex(0xe0f2fe);
      topMat.metalness = 0.55;
      topMat.roughness = 0.08;
      topMat.opacity = 0.9;
      seamMat.color.setHex(0xfbbf24);
      innerGlowMat.color.setHex(0xc084fc);
    } else {
      bottomMat.color.setHex(palette.bottomHex);
      bottomMat.metalness = 0.08;
      bottomMat.roughness = 0.18;
      topMat.color.setHex(palette.topHex);
      topMat.metalness = 0.05;
      topMat.roughness = 0.12;
      topMat.opacity = 0.82;
      seamMat.color.setHex(palette.seamHex);
      innerGlowMat.color.setHex(palette.bottomHex);
    }
  };

  const updateVisualPulse = (elapsedSec: number) => {
    if (activeStyle === 'rainbow_pearl') {
      const h1 = (elapsedSec * 0.28) % 1;
      const h2 = (h1 + 0.35) % 1;
      bottomMat.color.setHSL(h1, 0.78, 0.58);
      topMat.color.setHSL(h2, 0.65, 0.84);
      seamMat.color.setHSL((h1 + 0.18) % 1, 0.85, 0.65);
    }
  };

  return { root, topHalf, bottomHalf, innerGlow, hitMesh, setCategory, updateVisualPulse };
}

function buildSparkleBurst(): GachaSparkleBurst {
  const geo = new THREE.OctahedronGeometry(0.011, 0);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  const instancedMesh = new THREE.InstancedMesh(geo, mat, SPARKLE_COUNT);
  instancedMesh.visible = false;
  instancedMesh.renderOrder = 14;

  const rand = seededRandom(88421);
  const dirs: THREE.Vector3[] = [];
  const speeds: number[] = [];
  const colors = [0xfef08a, 0xf472b6, 0x38bdf8, 0xc084fc, 0x34d399, 0xffffff];
  const tmpColor = new THREE.Color();

  for (let i = 0; i < SPARKLE_COUNT; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(1 - 1.65 * rand());
    dirs.push(new THREE.Vector3(Math.sin(phi) * Math.cos(theta), Math.cos(phi) + 0.35, Math.sin(phi) * Math.sin(theta)).normalize());
    speeds.push(0.11 + rand() * 0.16);
    tmpColor.setHex(colors[i % colors.length]);
    instancedMesh.setColorAt(i, tmpColor);
  }
  if (instancedMesh.instanceColor) instancedMesh.instanceColor.needsUpdate = true;

  const dummy = new THREE.Object3D();

  const update = (progress01: number) => {
    const p = Math.max(0, Math.min(1, progress01));
    if (p <= 0.001 || p >= 0.999) {
      instancedMesh.visible = false;
      return;
    }
    instancedMesh.visible = true;
    const easeOut = 1 - Math.pow(1 - p, 2.5);
    const scale = Math.sin(p * Math.PI) * 1.15;
    mat.opacity = Math.max(0, 1 - Math.pow(p, 1.8));

    for (let i = 0; i < SPARKLE_COUNT; i++) {
      const dist = easeOut * speeds[i];
      dummy.position.set(
        dirs[i].x * dist,
        dirs[i].y * dist - p * p * 0.04,
        dirs[i].z * dist
      );
      dummy.rotation.set(p * 5 + i, p * 4, p * 3);
      dummy.scale.setScalar(Math.max(0.01, scale * (0.7 + (i % 3) * 0.25)));
      dummy.updateMatrix();
      instancedMesh.setMatrixAt(i, dummy.matrix);
    }
    instancedMesh.instanceMatrix.needsUpdate = true;
  };

  return { instancedMesh, update };
}

function buildAgitatorPaddle(y: number, bladeColorHex: number): THREE.Group {
  const pivot = new THREE.Group();
  pivot.name = 'gacha_agitator_paddle';
  pivot.position.set(0, y, 0);

  const hubMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.2,
    metalness: 0.85,
  });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: bladeColorHex,
    roughness: 0.28,
    metalness: 0.45,
  });

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.026, 14), hubMat);
  pivot.add(hub);

  const bladeGeo = new THREE.BoxGeometry(0.088, 0.022, 0.008);
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.y = (i * Math.PI) / 2;
    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    blade.position.set(0.044, 0, 0);
    blade.rotation.x = 0.28; // slight scoop angle
    arm.add(blade);
    pivot.add(arm);
  }

  return pivot;
}

function buildModernCabinet(
  root: THREE.Group,
  branding?: GachaMachineBranding
): {
  crankPivot: THREE.Group;
  crankHitMesh: THREE.Mesh;
  coinSlotHitMesh: THREE.Mesh;
  chamberHitMesh: THREE.Mesh;
  agitatorPivot: THREE.Group;
  flapPivot: THREE.Group;
  ledMaterials: THREE.MeshStandardMaterial[];
  anchors: GachaChuteAnchors;
} {
  const accentColor = branding?.accentHex ?? 0xe11d48;
  const whiteAbs = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.26, metalness: 0.05 });
  const redTrim = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.22, metalness: 0.14 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.88 });
  const darkCavity = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85, metalness: 0.1 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9, metalness: 0.05 });

  const ledReadyMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.6,
    roughness: 0.2,
  });
  const ledStripMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.45,
    roughness: 0.2,
  });

  // 4 rubber feet at y = 0..0.014
  const footGeo = new THREE.CylinderGeometry(0.018, 0.02, 0.014, 16);
  for (const fx of [-0.135, 0.135]) {
    for (const fz of [-0.105, 0.105]) {
      const foot = new THREE.Mesh(footGeo, rubberMat);
      foot.position.set(fx, 0.007, fz);
      root.add(foot);
    }
  }

  // Lower crimson plinth (y = 0.014..0.050)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.036, 0.275), redTrim);
  plinth.position.set(0, 0.032, 0);
  root.add(plinth);

  // Lower pickup tray floor extending slightly forward
  const trayFloor = new THREE.Mesh(new THREE.BoxGeometry(0.326, 0.018, 0.305), whiteAbs);
  trayFloor.position.set(0, 0.059, 0.022);
  root.add(trayFloor);

  // Front retention lip so capsule sits neatly in tray
  const trayLip = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.028, 0.018), redTrim);
  trayLip.position.set(0, 0.078, 0.165);
  root.add(trayLip);

  // Lower pickup bay side cheeks (opening x ∈ [-0.088, 0.088], y ∈ [0.068, 0.210])
  const cheekGeo = new THREE.BoxGeometry(0.076, 0.144, 0.262);
  const leftCheek = new THREE.Mesh(cheekGeo, whiteAbs);
  leftCheek.position.set(-0.126, 0.14, 0);
  const rightCheek = new THREE.Mesh(cheekGeo, whiteAbs);
  rightCheek.position.set(0.126, 0.14, 0);
  root.add(leftCheek, rightCheek);

  // Dark inner pickup bay back wall + side liners
  const bayBack = new THREE.Mesh(new THREE.BoxGeometry(0.178, 0.144, 0.13), darkCavity);
  bayBack.position.set(0, 0.14, -0.062);
  root.add(bayBack);

  // Hinged clear PUSH flap
  const flapPivot = new THREE.Group();
  flapPivot.position.set(0, 0.198, 0.072);
  const flapTex = createFlapTexture(false);
  const flapMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: flapTex ?? undefined,
    transparent: true,
    opacity: 0.72,
    roughness: 0.14,
    metalness: 0.08,
    depthWrite: false,
  });
  const flapMesh = new THREE.Mesh(new THREE.BoxGeometry(0.162, 0.114, 0.006), flapMat);
  flapMesh.position.set(0, -0.057, 0);
  flapMesh.renderOrder = 8;
  flapPivot.add(flapMesh);
  root.add(flapPivot);

  // Mid control panel housing (y = 0.210..0.354)
  const midBody = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.146, 0.264), whiteAbs);
  midBody.position.set(0, 0.283, 0);
  root.add(midBody);

  // Red collar band between control panel & chamber (y = 0.354..0.372)
  const midBand = new THREE.Mesh(new THREE.BoxGeometry(0.342, 0.02, 0.278), redTrim);
  midBand.position.set(0, 0.362, 0);
  root.add(midBand);

  // LED accent bar along upper front edge of control panel
  const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.009, 0.008), ledStripMat);
  ledStrip.position.set(0, 0.342, 0.135);
  root.add(ledStrip);

  // Recessed Crank Dial Ring (centered x = -0.042, y = 0.281, z = 0.134)
  const crankX = -0.042;
  const crankY = 0.281;
  const crankZ = 0.134;
  const bezelRing = new THREE.Mesh(new THREE.TorusGeometry(0.060, 0.009, 12, 32), chrome);
  bezelRing.position.set(crankX, crankY, crankZ);
  root.add(bezelRing);

  const crankPivot = new THREE.Group();
  crankPivot.position.set(crankX, crankY, crankZ);
  const dialTex = createDialDecalTexture();
  const dialPlateMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: dialTex ?? undefined,
    roughness: 0.25,
    metalness: 0.08,
  });
  const dialDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.016, 28), [whiteAbs, dialPlateMat, whiteAbs]);
  dialDisc.rotation.x = Math.PI / 2;
  dialDisc.position.z = 0.004;
  crankPivot.add(dialDisc);

  // Raised molded grip bar across dial
  const gripBar = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.024, 0.028), whiteAbs);
  gripBar.position.set(0, 0, 0.022);
  const gripAccent = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.01, 0.006), redTrim);
  gripAccent.position.set(0, 0, 0.036);
  crankPivot.add(gripBar, gripAccent);
  root.add(crankPivot);

  // Invisible generous hit cylinder for iPad crank dragging
  const crankHitMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.088, 0.088, 0.08, 16),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  crankHitMesh.rotation.x = Math.PI / 2;
  crankHitMesh.position.set(crankX, crankY, crankZ + 0.025);
  crankHitMesh.name = 'gacha_crank_hit';
  root.add(crankHitMesh);

  // Coin Slot Plate (right side x = 0.095, y = 0.285, z = 0.135)
  const coinX = 0.095;
  const coinY = 0.285;
  const coinZ = 0.135;
  const coinPlate = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.102, 0.014), chrome);
  coinPlate.position.set(coinX, coinY, coinZ);
  root.add(coinPlate);

  const coinSlit = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.042, 0.008), darkCavity);
  coinSlit.position.set(coinX, coinY - 0.008, coinZ + 0.006);
  root.add(coinSlit);

  const priceTex = createPriceBadgeTexture(branding?.costGold ?? 100);
  const priceBadge = new THREE.Mesh(
    new THREE.PlaneGeometry(0.046, 0.022),
    new THREE.MeshBasicMaterial({ map: priceTex ?? undefined, color: 0xffffff })
  );
  priceBadge.position.set(coinX, coinY + 0.026, coinZ + 0.009);
  root.add(priceBadge);

  const coinLed = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 12, 10), ledReadyMat);
  coinLed.position.set(coinX, coinY - 0.039, coinZ + 0.008);
  root.add(coinLed);

  const coinSlotHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.096, 0.125, 0.08),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  coinSlotHitMesh.position.set(coinX, coinY, coinZ + 0.02);
  coinSlotHitMesh.name = 'gacha_coin_hit';
  root.add(coinSlotHitMesh);

  // Upper Clear Acrylic Chamber (y = 0.372..0.664)
  const chamberBase = new THREE.Mesh(new THREE.BoxGeometry(0.312, 0.014, 0.244), whiteAbs);
  chamberBase.position.set(0, 0.379, 0);
  root.add(chamberBase);

  // Opaque light back wall inside chamber so capsules pop cleanly
  const chamberBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.31, 0.288, 0.014),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 })
  );
  chamberBack.position.set(0, 0.52, -0.118);
  root.add(chamberBack);

  // 4 chrome corner pillars
  const pillarGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.296, 12);
  for (const px of [-0.156, 0.156]) {
    for (const pz of [-0.118, 0.118]) {
      const pillar = new THREE.Mesh(pillarGeo, chrome);
      pillar.position.set(px, 0.52, pz);
      root.add(pillar);
    }
  }

  // Front Display Marquee Card (DP paper inside upper front window)
  const marqueeTex = createModernMarqueeTexture(branding);
  const marqueeCard = new THREE.Mesh(
    new THREE.PlaneGeometry(0.268, 0.118),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: marqueeTex ?? undefined,
      roughness: 0.35,
      emissive: 0xffffff,
      emissiveMap: marqueeTex ?? undefined,
      emissiveIntensity: 0.18,
    })
  );
  marqueeCard.position.set(0, 0.598, 0.109);
  marqueeCard.renderOrder = 5;
  root.add(marqueeCard);

  // Clear acrylic front & side enclosure (depthWrite: false, renderOrder: 10)
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    roughness: 0.06,
    metalness: 0.12,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  });
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(0.312, 0.286, 0.238), glassMat);
  frontGlass.position.set(0, 0.52, 0);
  frontGlass.renderOrder = 10;
  root.add(frontGlass);

  // Top crimson cap (y = 0.664..0.728)
  const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.344, 0.044, 0.278), redTrim);
  topCap.position.set(0, 0.686, 0);
  root.add(topCap);

  const topCrown = new THREE.Mesh(new THREE.BoxGeometry(0.312, 0.02, 0.244), whiteAbs);
  topCrown.position.set(0, 0.718, 0);
  root.add(topCrown);

  // Top key lock cylinder
  const keyLock = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.012, 16), chrome);
  keyLock.position.set(0.11, 0.73, 0.06);
  root.add(keyLock);

  // Front top crest plate (total height ~0.76m)
  const crestTex = createModernCrestTexture(branding);
  const crestPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.284, 0.044, 0.012),
    [
      redTrim,
      redTrim,
      redTrim,
      redTrim,
      new THREE.MeshBasicMaterial({ map: crestTex ?? undefined, color: 0xffffff }),
      redTrim,
    ]
  );
  crestPlate.position.set(0, 0.738, 0.105);
  root.add(crestPlate);

  // Visible mechanical agitator paddle synchronized with Rapier3D physics collider
  const agitatorPivot = buildAgitatorPaddle(0.408, accentColor);
  root.add(agitatorPivot);

  // Warm 5-dot chase LED accent bar along upper header (1 InstancedMesh = 1 draw call)
  const dotLedGeo = new THREE.SphereGeometry(0.008, 10, 8);
  const dotLedMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.75,
    roughness: 0.2,
  });
  const chaseDots = new THREE.InstancedMesh(dotLedGeo, dotLedMat, 5);
  const dotDummy = new THREE.Object3D();
  for (let i = 0; i < 5; i++) {
    dotDummy.position.set(-0.11 + i * 0.055, 0.686, 0.141);
    dotDummy.updateMatrix();
    chaseDots.setMatrixAt(i, dotDummy.matrix);
  }
  chaseDots.instanceMatrix.needsUpdate = true;
  root.add(chaseDots);

  const chamberHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.315, 0.29, 0.245),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  chamberHitMesh.position.set(0, 0.52, 0);
  chamberHitMesh.name = 'gacha_chamber_hit';
  root.add(chamberHitMesh);

  return {
    crankPivot,
    crankHitMesh,
    coinSlotHitMesh,
    chamberHitMesh,
    agitatorPivot,
    flapPivot,
    ledMaterials: [ledReadyMat, ledStripMat, dotLedMat],
    anchors: {
      coinStart: new THREE.Vector3(coinX, coinY + 0.065, coinZ + 0.068),
      coinEnd: new THREE.Vector3(coinX, coinY - 0.008, coinZ - 0.002),
      crankCenter: new THREE.Vector3(crankX, crankY, crankZ + 0.02),
      dropStart: new THREE.Vector3(0, 0.30, 0.02),
      chuteBend: new THREE.Vector3(0, 0.145, 0.045),
      flapExit: new THREE.Vector3(0, 0.125, 0.088),
      trayRest: new THREE.Vector3(0, 0.112, 0.128),
      revealCenter: new THREE.Vector3(0, 0.305, 0.255),
    },
  };
}

function buildRetroDomeCabinet(
  root: THREE.Group,
  branding?: GachaMachineBranding
): {
  crankPivot: THREE.Group;
  crankHitMesh: THREE.Mesh;
  coinSlotHitMesh: THREE.Mesh;
  chamberHitMesh: THREE.Mesh;
  agitatorPivot: THREE.Group;
  flapPivot: THREE.Group;
  ledMaterials: THREE.MeshStandardMaterial[];
  anchors: GachaChuteAnchors;
} {
  const accentColor = branding?.accentHex ?? 0xb91c1c;
  const darkAccent = new THREE.Color(accentColor).multiplyScalar(0.66).getHex();
  const cherryRed = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.2, metalness: 0.35 });
  const darkRed = new THREE.MeshStandardMaterial({ color: darkAccent, roughness: 0.26, metalness: 0.3 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.15, metalness: 0.9 });
  const darkCavity = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85, metalness: 0.12 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.92, metalness: 0.04 });

  const ledReadyMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.6,
    roughness: 0.18,
  });

  // Grounded rubber ring at y = 0..0.008
  const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.158, 0.162, 0.008, 32), rubberMat);
  baseRing.position.set(0, 0.004, 0);
  root.add(baseRing);

  // Heavy flared cast-metal base plinth (y = 0.008..0.064)
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.156, 0.056, 32), darkRed);
  plinth.position.set(0, 0.036, 0);
  root.add(plinth);

  const lowerTrim = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.008, 12, 32), chrome);
  lowerTrim.rotation.x = Math.PI / 2;
  lowerTrim.position.set(0, 0.064, 0);
  root.add(lowerTrim);

  // Tapered cherry-red cast-metal pedestal (y = 0.064..0.340)
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.128, 0.276, 32), cherryRed);
  pedestal.position.set(0, 0.202, 0);
  root.add(pedestal);

  // Lower arched chrome dispenser chute projecting forward
  const chuteHousing = new THREE.Mesh(new THREE.BoxGeometry(0.128, 0.116, 0.068), chrome);
  chuteHousing.position.set(0, 0.126, 0.11);
  root.add(chuteHousing);

  const chuteCavity = new THREE.Mesh(new THREE.BoxGeometry(0.104, 0.092, 0.042), darkCavity);
  chuteCavity.position.set(0, 0.122, 0.126);
  root.add(chuteCavity);

  // Curved catch tray extending forward under chute
  const catchTray = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.016, 0.088), cherryRed);
  catchTray.position.set(0, 0.072, 0.145);
  const catchLip = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.026, 0.014), chrome);
  catchLip.position.set(0, 0.086, 0.184);
  root.add(catchTray, catchLip);

  // Swinging brushed-metal PUSH flap
  const flapPivot = new THREE.Group();
  flapPivot.position.set(0, 0.168, 0.142);
  const flapTex = createFlapTexture(true);
  const flapMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.098, 0.084, 0.006),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: flapTex ?? undefined,
      roughness: 0.22,
      metalness: 0.72,
    })
  );
  flapMesh.position.set(0, -0.042, 0);
  flapPivot.add(flapMesh);
  root.add(flapPivot);

  // Brushed chrome front coin & crank plate (with 4 corner rivets)
  const plateZ = 0.124;
  const plateY = 0.258;
  const facePlate = new THREE.Mesh(new THREE.BoxGeometry(0.146, 0.138, 0.024), chrome);
  facePlate.position.set(0, plateY, plateZ);
  root.add(facePlate);

  const rivetGeo = new THREE.SphereGeometry(0.0055, 8, 8);
  for (const rx of [-0.06, 0.06]) {
    for (const ry of [-0.056, 0.056]) {
      const rivet = new THREE.Mesh(rivetGeo, darkRed);
      rivet.position.set(rx, plateY + ry, plateZ + 0.013);
      root.add(rivet);
    }
  }

  // Vertical coin slot + 100G badge near top of chrome plate
  const coinX = 0;
  const coinY = 0.298;
  const coinZ = plateZ + 0.014;
  const coinSlit = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.036, 0.008), darkCavity);
  coinSlit.position.set(coinX, coinY, coinZ);
  root.add(coinSlit);

  const priceTex = createPriceBadgeTexture(branding?.costGold ?? 100);
  const priceBadge = new THREE.Mesh(
    new THREE.PlaneGeometry(0.042, 0.02),
    new THREE.MeshBasicMaterial({ map: priceTex ?? undefined, color: 0xffffff })
  );
  priceBadge.position.set(-0.04, coinY + 0.002, coinZ + 0.001);
  root.add(priceBadge);

  const coinLed = new THREE.Mesh(new THREE.SphereGeometry(0.008, 12, 10), ledReadyMat);
  coinLed.position.set(0.04, coinY + 0.002, coinZ + 0.002);
  root.add(coinLed);

  const coinSlotHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.058, 0.08),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  coinSlotHitMesh.position.set(coinX, coinY, coinZ + 0.02);
  coinSlotHitMesh.name = 'gacha_coin_hit';
  root.add(coinSlotHitMesh);

  // Classic Chrome Butterfly / T-bar Rotary Crank Handle
  const crankX = 0;
  const crankY = 0.236;
  const crankZ = plateZ + 0.014;
  const crankBossRing = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0055, 10, 24), darkRed);
  crankBossRing.position.set(crankX, crankY, crankZ);
  root.add(crankBossRing);

  const crankPivot = new THREE.Group();
  crankPivot.position.set(crankX, crankY, crankZ);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.022, 20), chrome);
  hub.rotation.x = Math.PI / 2;
  hub.position.z = 0.011;
  // Horizontal butterfly T-bar
  const tBar = new THREE.Mesh(new THREE.BoxGeometry(0.104, 0.022, 0.018), chrome);
  tBar.position.z = 0.026;
  // Glossy cherry-red wing tip knobs
  const knobGeo = new THREE.SphereGeometry(0.015, 14, 12);
  const leftKnob = new THREE.Mesh(knobGeo, cherryRed);
  leftKnob.position.set(-0.052, 0, 0.028);
  const rightKnob = new THREE.Mesh(knobGeo, cherryRed);
  rightKnob.position.set(0.052, 0, 0.028);
  crankPivot.add(hub, tBar, leftKnob, rightKnob);
  root.add(crankPivot);

  const crankHitMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.082, 0.082, 0.08, 16),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  crankHitMesh.rotation.x = Math.PI / 2;
  crankHitMesh.position.set(crankX, crankY, crankZ + 0.024);
  crankHitMesh.name = 'gacha_crank_hit';
  root.add(crankHitMesh);

  // Flared upper chrome neck collar supporting the glass globe
  const neckCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.114, 0.032, 32), chrome);
  neckCollar.position.set(0, 0.354, 0);
  root.add(neckCollar);

  // Internal white dispenser chute funnel inside globe base
  const funnel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.088, 0.048, 0.048, 24),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4 })
  );
  funnel.position.set(0, 0.388, 0);
  root.add(funnel);

  // Iconic Spherical Clear Glass Globe (center 0, 0.518, 0, radius 0.172)
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    roughness: 0.05,
    metalness: 0.14,
    transparent: true,
    opacity: 0.21,
    depthWrite: false,
  });
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.172, 32, 22), glassMat);
  globe.position.set(0, 0.518, 0);
  globe.renderOrder = 10;
  root.add(globe);

  // Glossy cherry-red domed metal lid atop globe
  const lidRim = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.0085, 12, 32), chrome);
  lidRim.rotation.x = Math.PI / 2;
  lidRim.position.set(0, 0.654, 0);
  root.add(lidRim);

  const domeLid = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.43),
    cherryRed
  );
  domeLid.position.set(0, 0.642, 0);
  domeLid.scale.y = 0.72;
  root.add(domeLid);

  // Ornamental chrome coin-lock finial knob (total height ~0.758m)
  const finialStem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.018, 16), chrome);
  finialStem.position.set(0, 0.734, 0);
  const finialTop = new THREE.Mesh(new THREE.SphereGeometry(0.016, 16, 12), chrome);
  finialTop.position.set(0, 0.746, 0);
  root.add(finialStem, finialTop);

  // Vintage enamel crown plaque mounted on front of domed lid
  const plaqueTex = createRetroPlaqueTexture(branding);
  const plaque = new THREE.Mesh(
    new THREE.BoxGeometry(0.184, 0.068, 0.009),
    [
      chrome,
      chrome,
      chrome,
      chrome,
      new THREE.MeshBasicMaterial({ map: plaqueTex ?? undefined, color: 0xffffff }),
      darkRed,
    ]
  );
  plaque.position.set(0, 0.686, 0.126);
  plaque.rotation.x = -0.24;
  root.add(plaque);

  // Visible mechanical agitator paddle synchronized with Rapier3D physics collider
  const agitatorPivot = buildAgitatorPaddle(0.416, 0xf59e0b);
  root.add(agitatorPivot);

  // Gleaming brass bezel collar crowning the retro glass globe neck
  const brassCollar = new THREE.Mesh(
    new THREE.TorusGeometry(0.139, 0.008, 10, 32),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.16, metalness: 0.92 })
  );
  brassCollar.rotation.x = Math.PI / 2;
  brassCollar.position.set(0, 0.371, 0);
  root.add(brassCollar);

  const chamberHitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.178, 12, 10),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  chamberHitMesh.position.set(0, 0.518, 0);
  chamberHitMesh.name = 'gacha_chamber_hit';
  root.add(chamberHitMesh);

  return {
    crankPivot,
    crankHitMesh,
    coinSlotHitMesh,
    chamberHitMesh,
    agitatorPivot,
    flapPivot,
    ledMaterials: [ledReadyMat],
    anchors: {
      coinStart: new THREE.Vector3(coinX, coinY + 0.068, coinZ + 0.068),
      coinEnd: new THREE.Vector3(coinX, coinY, coinZ - 0.002),
      crankCenter: new THREE.Vector3(crankX, crankY, crankZ + 0.025),
      dropStart: new THREE.Vector3(0, 0.30, 0.04),
      chuteBend: new THREE.Vector3(0, 0.145, 0.105),
      flapExit: new THREE.Vector3(0, 0.125, 0.148),
      trayRest: new THREE.Vector3(0, 0.122, 0.156),
      revealCenter: new THREE.Vector3(0, 0.305, 0.275),
    },
  };
}

/**
 * Merges static opaque non-textured direct Mesh children of `root` that share the exact same
 * Material instance, keeping animated Groups, InstancedMeshes, hit meshes, and textured panels untouched.
 */
function mergeStaticSameMaterialDirectChildren(
  root: THREE.Group,
  exclude: Set<THREE.Object3D>
): void {
  const byMat = new Map<THREE.Material, THREE.Mesh[]>();

  for (const child of [...root.children]) {
    if (exclude.has(child)) continue;
    if (!child.visible) continue;
    if (!(child as THREE.Mesh).isMesh) continue;
    if ((child as THREE.InstancedMesh).isInstancedMesh) continue;
    const mesh = child as THREE.Mesh;
    if (Array.isArray(mesh.material)) continue;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    if (mat.transparent) continue;
    if (mat.map || mat.emissiveMap) continue;
    const list = byMat.get(mat);
    if (list) list.push(mesh);
    else byMat.set(mat, [mesh]);
  }

  const disposedGeos = new Set<THREE.BufferGeometry>();

  for (const [mat, meshes] of byMat.entries()) {
    if (meshes.length < 2) continue;
    const nonIdxList: THREE.BufferGeometry[] = [];
    let totalVerts = 0;

    for (const m of meshes) {
      m.updateMatrix();
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      if (!g.getAttribute('normal')) g.computeVertexNormals();
      g.applyMatrix4(m.matrix);
      totalVerts += g.getAttribute('position').count;
      nonIdxList.push(g);
    }

    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    let offset = 0;
    for (const g of nonIdxList) {
      const pAttr = g.getAttribute('position') as THREE.BufferAttribute;
      const nAttr = g.getAttribute('normal') as THREE.BufferAttribute;
      positions.set(pAttr.array as Float32Array, offset * 3);
      normals.set(nAttr.array as Float32Array, offset * 3);
      offset += pAttr.count;
      g.dispose();
    }

    const mergedGeo = new THREE.BufferGeometry();
    mergedGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    mergedGeo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    mergedGeo.computeBoundingBox();
    mergedGeo.computeBoundingSphere();

    const mergedMesh = new THREE.Mesh(mergedGeo, mat);
    mergedMesh.name = 'gacha_batched_static';
    root.add(mergedMesh);

    for (const m of meshes) {
      root.remove(m);
      if (!disposedGeos.has(m.geometry)) {
        disposedGeos.add(m.geometry);
        m.geometry.dispose();
      }
    }
  }
}

/**
 * Builds a complete, true-metric-scale (1 unit = 1m, ~0.76m tall) dual-style 3D Gachapon machine rig.
 */
export function buildGachaMachineRig(
  style: GachaMachineStyle,
  branding?: GachaMachineBranding
): GachaMachineRig {
  const group = new THREE.Group();
  group.name = `gacha_machine_${style}`;
  group.scale.set(1, 1, 1);

  // Pre-baked ground contact shadow (0 dynamic shadow cost)
  const shadow = createContactShadowMesh(
    style === 'modern' ? 0.24 : 0.22,
    style === 'modern' ? 0.22 : 0.22,
    0.72
  );
  shadow.position.y = 0.002;
  group.add(shadow);

  const built =
    style === 'modern'
      ? buildModernCabinet(group, branding)
      : buildRetroDomeCabinet(group, branding);

  mergeStaticSameMaterialDirectChildren(
    group,
    new Set<THREE.Object3D>([built.crankHitMesh, built.coinSlotHitMesh, built.chamberHitMesh])
  );

  const internalCapsules = buildInternalCapsules(style);
  group.add(internalCapsules.group);

  const coinMesh = buildCoinMesh();
  group.add(coinMesh);

  const dispensedCapsule = buildDispensedCapsule();
  group.add(dispensedCapsule.root);

  const sparkleBurst = buildSparkleBurst();
  group.add(sparkleBurst.instancedMesh);

  const setLedState = (mode: 'idle' | 'ready' | 'spinning' | 'win', elapsedSec: number) => {
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * (mode === 'spinning' ? 14 : mode === 'win' ? 10 : 4));
    for (let i = 0; i < built.ledMaterials.length; i++) {
      const mat = built.ledMaterials[i];
      if (mode === 'idle') {
        mat.emissive.setHex(i === 0 ? 0xf59e0b : 0x0ea5e9);
        mat.emissiveIntensity = 0.25 + pulse * 0.25;
      } else if (mode === 'ready') {
        mat.emissive.setHex(i === 0 ? 0x22c55e : 0x38bdf8);
        mat.emissiveIntensity = 0.45 + pulse * 0.75;
      } else if (mode === 'spinning') {
        mat.emissive.setHex(i === 0 ? 0xfacc15 : 0xf472b6);
        mat.emissiveIntensity = 0.65 + pulse * 0.95;
      } else {
        mat.emissive.setHex(pulse > 0.5 ? 0xfbbf24 : 0xa855f7);
        mat.emissiveIntensity = 0.9 + pulse * 0.6;
      }
    }
  };

  return {
    group,
    style,
    crankPivot: built.crankPivot,
    crankHitMesh: built.crankHitMesh,
    coinSlotHitMesh: built.coinSlotHitMesh,
    chamberHitMesh: built.chamberHitMesh,
    coinMesh,
    flapPivot: built.flapPivot,
    dispensedCapsule,
    sparkleBurst,
    chuteAnchors: built.anchors,
    updateCapsules: internalCapsules.update,
    applyPhysicsCapsules: internalCapsules.applyPhysicsTransforms,
    setLedState,
    setAgitatorAngle: (angleRad: number) => {
      built.agitatorPivot.rotation.y = angleRad;
    },
    dispose: () => disposeObject3D(group),
  };
}

/**
 * Builds a glossy 3D metallic prize medallion with a canvas emblem face
 * for Aura, Avatar, Title, and Master XP capsule reveals.
 */
export function buildPrizeMedallionMesh(options: {
  icon: string;
  category: GachaCapsuleCategory;
  label?: string;
}): THREE.Group {
  const palette = GACHA_CAPSULE_PALETTES[options.category] ?? GACHA_CAPSULE_PALETTES.aura;
  const group = new THREE.Group();
  group.name = 'gacha_prize_medallion';

  const rimMat = new THREE.MeshStandardMaterial({
    color: palette.bottomHex,
    metalness: 0.78,
    roughness: 0.18,
    emissive: palette.bottomHex,
    emissiveIntensity: 0.18,
  });

  const faceTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const grad = ctx.createRadialGradient(cx, cy - 16, 14, cx, cy, 124);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.68, '#fef9c3');
    grad.addColorStop(1, palette.glowHex);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 124, 0, Math.PI * 2);
    ctx.fill();

    // Bold colored outer ring + crisp inner white highlight ring
    ctx.strokeStyle = palette.glowHex;
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(cx, cy, 114, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, 102, 0, Math.PI * 2);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '124px sans-serif';
    ctx.fillText(options.icon || '✨', cx, options.label ? cy - 12 : cy + 4);

    if (options.label) {
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 28px sans-serif';
      ctx.fillText(options.label.slice(0, 12), cx, cy + 74);
    }
  });

  const faceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: faceTex ?? undefined,
    roughness: 0.22,
    metalness: 0.08,
    emissive: 0xffffff,
    emissiveMap: faceTex ?? undefined,
    emissiveIntensity: 0.03,
  });

  // Medallion disc oriented vertically toward camera (+Z)
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.056, 0.056, 0.012, 32),
    [rimMat, faceMat, faceMat]
  );
  disc.rotation.x = Math.PI / 2;
  group.add(disc);

  // Outer sculpted halo ring
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.0045, 10, 32), rimMat);
  group.add(halo);

  return group;
}
