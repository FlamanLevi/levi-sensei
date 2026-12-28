import * as THREE from 'three';
import { RING_SHAPE_SYMBOLS, type SkyPromptMode, type SkyRingTarget } from './types';

export interface RingVisualNode {
  id: string;
  group: THREE.Group;
  torus: THREE.Mesh;
  torusMat: THREE.MeshBasicMaterial;
  pillar?: THREE.Mesh;
  pillarMat?: THREE.MeshBasicMaterial;
  cardSprite: THREE.Sprite;
  cardTexture: THREE.CanvasTexture;
  baseY: number;
  isLandmark: boolean;
  dispose: () => void;
}

// Shared ring geometries to keep GPU memory and creation overhead near-zero
let sharedTorusGeo: THREE.TorusGeometry | null = null;
let sharedInnerTorusGeo: THREE.TorusGeometry | null = null;
let sharedPillarGeo: THREE.CylinderGeometry | null = null;

function getSharedGeometries() {
  if (!sharedTorusGeo) {
    sharedTorusGeo = new THREE.TorusGeometry(1.0, 0.095, 10, 28);
  }
  if (!sharedInnerTorusGeo) {
    sharedInnerTorusGeo = new THREE.TorusGeometry(0.86, 0.035, 6, 24);
  }
  if (!sharedPillarGeo) {
    sharedPillarGeo = new THREE.CylinderGeometry(0.45, 0.72, 1.0, 12, 1, true);
  }
  return { sharedTorusGeo, sharedInnerTorusGeo, sharedPillarGeo };
}

function drawRingCardCanvas(
  canvas: HTMLCanvasElement,
  ring: SkyRingTarget,
  promptMode: SkyPromptMode,
  img: HTMLImageElement | null
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  // Rounded high-contrast backing card (crisp against bright sky OR night sky)
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(10, 10, W - 20, H - 20, 28);
  ctx.fill();

  ctx.lineWidth = 10;
  ctx.strokeStyle = ring.colorHex;
  ctx.stroke();
  ctx.restore();

  const showWordOnly = promptMode === 'PIC_TO_WORD' || !img;

  if (!showWordOnly && img && img.complete && img.naturalWidth > 0) {
    // Draw textbook illustration centered cleanly without distortion
    const pad = 26;
    const availW = W - pad * 2;
    const availH = H - pad * 2 - (ring.isLandmark ? 34 : 0);
    const scale = Math.min(availW / img.naturalWidth, availH / img.naturalHeight);
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;
    const dx = (W - drawW) / 2;
    const dy = pad + (availH - drawH) / 2;
    ctx.drawImage(img, dx, dy, drawW, drawH);

    if (ring.isLandmark) {
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 24px "BIZ UDPGothic", "Zen Maru Gothic", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ring.labelEn, W / 2, H - 32, W - 44);
    }
  } else {
    // High-contrast bold English word card (used in PIC_TO_WORD mode or when artwork isn't loaded)
    ctx.fillStyle = '#0f172a';
    const text = ring.labelEn;
    const fontSize = text.length > 14 ? 32 : text.length > 9 ? 40 : 52;
    ctx.font = `900 ${fontSize}px "BIZ UDPGothic", "Zen Maru Gothic", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Simple 2-line wrap for multi-word phrases
    const words = text.split(' ');
    if (words.length > 1 && text.length > 10) {
      const mid = Math.ceil(words.length / 2);
      const line1 = words.slice(0, mid).join(' ');
      const line2 = words.slice(mid).join(' ');
      ctx.fillText(line1, W / 2, H / 2 - fontSize * 0.56, W - 52);
      ctx.fillText(line2, W / 2, H / 2 + fontSize * 0.56, W - 52);
    } else {
      ctx.fillText(text, W / 2, H / 2, W - 52);
    }
  }

  // Corner shape badge (▲ ◆ ● ■) kept strictly in top-left corner so artwork stays unobstructed
  const badgeR = 30;
  ctx.fillStyle = ring.colorHex;
  ctx.beginPath();
  ctx.arc(42, 42, badgeR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(RING_SHAPE_SYMBOLS[ring.shapeIndex], 42, 44);
}

/** Builds a glowing 3D Sky-Ring + optional All-Range Sky-Light Pillar + distance-readable billboard card */
export function buildSkyRingNode(
  ring: SkyRingTarget,
  promptMode: SkyPromptMode,
  showPillar: boolean
): RingVisualNode {
  const { sharedTorusGeo, sharedInnerTorusGeo, sharedPillarGeo } = getSharedGeometries();
  const group = new THREE.Group();
  group.position.set(ring.x, ring.y, ring.z);
  group.rotation.y = ring.yaw;

  const torusMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(ring.colorHex).multiplyScalar(1.38),
    toneMapped: false,
  });
  const torus = new THREE.Mesh(sharedTorusGeo, torusMat);
  torus.scale.setScalar(ring.radius);
  group.add(torus);

  const innerMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.75,
  });
  const innerTorus = new THREE.Mesh(sharedInnerTorusGeo, innerMat);
  torus.add(innerTorus);

  let pillar: THREE.Mesh | undefined;
  let pillarMat: THREE.MeshBasicMaterial | undefined;
  if (showPillar) {
    pillarMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(ring.colorHex),
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const pillarHeight = ring.y + 38;
    pillar = new THREE.Mesh(sharedPillarGeo, pillarMat);
    pillar.scale.set(ring.radius * 0.55, pillarHeight, ring.radius * 0.55);
    pillar.position.set(0, -ring.y + pillarHeight / 2, 0);
    group.add(pillar);
  }

  // Crisp billboard card positioned above/inside the ring so it never obscures the flight opening
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  drawRingCardCanvas(canvas, ring, promptMode, null);

  const cardTexture = new THREE.CanvasTexture(canvas);
  cardTexture.colorSpace = THREE.SRGBColorSpace;
  cardTexture.minFilter = THREE.LinearFilter;

  const spriteMat = new THREE.SpriteMaterial({
    map: cardTexture,
    transparent: true,
    depthWrite: false,
  });
  const cardSprite = new THREE.Sprite(spriteMat);
  const baseCardScale = showPillar ? 9.5 : 7.2;
  cardSprite.scale.set(baseCardScale, baseCardScale, 1);
  cardSprite.position.set(0, ring.radius + baseCardScale * 0.48, 0);
  group.add(cardSprite);

  // Async load textbook image cleanly into the ring card canvas
  let disposed = false;
  if (ring.imageUrl && promptMode !== 'PIC_TO_WORD') {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (disposed) return;
      drawRingCardCanvas(canvas, ring, promptMode, img);
      cardTexture.needsUpdate = true;
    };
    img.src = ring.imageUrl;
  }

  const dispose = () => {
    disposed = true;
    torusMat.dispose();
    innerMat.dispose();
    pillarMat?.dispose();
    spriteMat.dispose();
    cardTexture.dispose();
  };

  return {
    id: ring.id,
    group,
    torus,
    torusMat,
    pillar,
    pillarMat,
    cardSprite,
    cardTexture,
    baseY: ring.y,
    isLandmark: !!ring.isLandmark,
    dispose,
  };
}

/**
 * Pooled starburst / turbulence particle system (1 InstancedMesh draw call total!).
 */
export class SkyBurstParticles {
  public readonly mesh: THREE.InstancedMesh;
  private readonly maxParticles = 96;
  private readonly positions: Float32Array;
  private readonly velocities: Float32Array;
  private readonly lifetimes: Float32Array;
  private readonly maxLifetimes: Float32Array;
  private readonly dummy = new THREE.Object3D();
  private readonly tempColor = new THREE.Color();
  private cursor = 0;

  constructor() {
    const geo = new THREE.OctahedronGeometry(0.45, 0);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.mesh = new THREE.InstancedMesh(geo, mat, this.maxParticles);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;

    this.positions = new Float32Array(this.maxParticles * 3);
    this.velocities = new Float32Array(this.maxParticles * 3);
    this.lifetimes = new Float32Array(this.maxParticles);
    this.maxLifetimes = new Float32Array(this.maxParticles);

    const zeroColor = new THREE.Color('#fde047');
    for (let i = 0; i < this.maxParticles; i++) {
      this.mesh.setColorAt(i, zeroColor);
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public spawnBurst(x: number, y: number, z: number, kind: 'CORRECT' | 'TURBULENCE'): void {
    const count = kind === 'CORRECT' ? 28 : 18;
    const palette =
      kind === 'CORRECT'
        ? ['#fde047', '#38bdf8', '#4ade80', '#f472b6', '#ffffff']
        : ['#cbd5e1', '#94a3b8', '#e2e8f0'];

    for (let i = 0; i < count; i++) {
      const idx = this.cursor;
      this.cursor = (this.cursor + 1) % this.maxParticles;

      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.5) * Math.PI;
      const speed = kind === 'CORRECT' ? 10 + Math.random() * 18 : 5 + Math.random() * 9;

      this.positions[idx * 3] = x;
      this.positions[idx * 3 + 1] = y;
      this.positions[idx * 3 + 2] = z;

      this.velocities[idx * 3] = Math.cos(theta) * Math.cos(phi) * speed;
      this.velocities[idx * 3 + 1] = Math.sin(phi) * speed + (kind === 'CORRECT' ? 4 : 1);
      this.velocities[idx * 3 + 2] = Math.sin(theta) * Math.cos(phi) * speed;

      const life = kind === 'CORRECT' ? 0.75 + Math.random() * 0.45 : 0.6 + Math.random() * 0.35;
      this.lifetimes[idx] = life;
      this.maxLifetimes[idx] = life;

      this.tempColor.set(palette[i % palette.length]);
      this.mesh.setColorAt(idx, this.tempColor);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public update(dt: number): void {
    let anyActive = false;
    for (let i = 0; i < this.maxParticles; i++) {
      if (this.lifetimes[i] <= 0) continue;
      anyActive = true;
      this.lifetimes[i] -= dt;
      if (this.lifetimes[i] <= 0) {
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      this.positions[i * 3] += this.velocities[i * 3] * dt;
      this.positions[i * 3 + 1] += this.velocities[i * 3 + 1] * dt;
      this.positions[i * 3 + 2] += this.velocities[i * 3 + 2] * dt;
      this.velocities[i * 3 + 1] -= 9.5 * dt;

      const frac = Math.max(0, this.lifetimes[i] / this.maxLifetimes[i]);
      this.dummy.position.set(
        this.positions[i * 3],
        this.positions[i * 3 + 1],
        this.positions[i * 3 + 2]
      );
      this.dummy.rotation.set(frac * 5, frac * 7, 0);
      this.dummy.scale.setScalar(frac * 1.45);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (anyActive) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
