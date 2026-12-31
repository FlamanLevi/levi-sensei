/**
 * ============================================================================
 * Shared Procedural Tree Bark/Foliage PBR Maps, Wind Sway/Snow Shader
 * & Sculpted Organic 3D Tree Geometry Builders
 * ============================================================================
 * Used across BOTH Suzuka Circuit (520+ instanced trees in 4 draw calls)
 * and 3D Town (batched outer meadow, boulevard median, park & pocket-park trees).
 *
 * Performance & hygiene invariants (GEMINI.md §5):
 *   - All procedural textures strictly <= 256×256 with RepeatWrapping.
 *   - All shared textures/materials tagged `userData.isSharedResource = true`.
 *   - Headless Node-safe fallbacks when `document` is undefined.
 *   - Idempotent `onBeforeCompile` + `customProgramCacheKey` chaining so
 *     volumetric height fog composes cleanly with wind sway & snow dusting.
 *   - Zero THREE.Clock usage (caller passes elapsedSec).
 *   - Zero extra draw calls on Suzuka or Town static batching.
 * ============================================================================
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const TEX_SIZE = 256;

let cachedBarkAlbedoTex: THREE.CanvasTexture | null = null;
let cachedBarkNormalTex: THREE.CanvasTexture | null = null;
let cachedFoliageAlbedoTex: THREE.CanvasTexture | null = null;
let cachedFoliageNormalTex: THREE.CanvasTexture | null = null;
let cachedSharedTownFoliageMat: THREE.MeshStandardMaterial | null = null;

function createFallbackTexture(isColor: boolean): THREE.CanvasTexture {
  const tex = new THREE.Texture() as unknown as THREE.CanvasTexture;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.userData = { isSharedResource: true };
  return tex;
}

/** Deterministic periodic hash on torus grid so textures tile seamlessly. */
function hash2D(ix: number, iy: number, period: number, seed: number): number {
  const wx = ((ix % period) + period) % period;
  const wy = ((iy % period) + period) % period;
  const n = (Math.imul(wx, 374761393) + Math.imul(wy, 668265263) + Math.imul(seed, 1442695041)) >>> 0;
  const m = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0;
  return ((m ^ (m >>> 16)) >>> 0) / 4294967295;
}

function seamlessValueNoise(u: number, v: number, freq: number, seed: number): number {
  const fx = u * freq;
  const fy = v * freq;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const n00 = hash2D(x0, y0, freq, seed);
  const n10 = hash2D(x0 + 1, y0, freq, seed);
  const n01 = hash2D(x0, y0 + 1, freq, seed);
  const n11 = hash2D(x0 + 1, y0 + 1, freq, seed);
  return (n00 + (n10 - n00) * sx) * (1 - sy) + (n01 + (n11 - n01) * sx) * sy;
}

function heightfieldToNormalTexture(
  height: Float32Array,
  size: number,
  strength: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return createFallbackTexture(false);

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const at = (x: number, y: number) =>
    height[(((y % size) + size) % size) * size + (((x % size) + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = at(x - 1, y - 1);
      const t = at(x, y - 1);
      const tr = at(x + 1, y - 1);
      const l = at(x - 1, y);
      const r = at(x + 1, y);
      const bl = at(x - 1, y + 1);
      const b = at(x, y + 1);
      const br = at(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const invLen = 1.0 / Math.sqrt(nx * nx + ny * ny + nz * nz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 2;
  tex.userData = { isSharedResource: true };
  return tex;
}

function buildBarkHeightfield(): Float32Array {
  const h = new Float32Array(TEX_SIZE * TEX_SIZE);
  for (let y = 0; y < TEX_SIZE; y++) {
    const v = y / TEX_SIZE;
    for (let x = 0; x < TEX_SIZE; x++) {
      const u = x / TEX_SIZE;
      // Vertical fibrous bark furrows with slight organic horizontal drift
      const drift = Math.sin(v * Math.PI * 4.0) * 0.035;
      const furrows =
        seamlessValueNoise(u + drift, v * 0.5 + 0.25, 16, 17) * 0.45 +
        seamlessValueNoise(u, v, 32, 31) * 0.30 +
        Math.sin((u + drift) * Math.PI * 24.0) * 0.14 +
        hash2D(x, y, TEX_SIZE, 43) * 0.11;
      h[y * TEX_SIZE + x] = Math.max(0, Math.min(1, furrows * 0.88 + 0.06));
    }
  }
  return h;
}

/** 256×256 seamless neutral warm-wood bark albedo map (multiplies cleanly with trunk tint/vertexColors). */
export function getTreeBarkAlbedoMap(): THREE.CanvasTexture {
  if (cachedBarkAlbedoTex) return cachedBarkAlbedoTex;
  if (typeof document === 'undefined') {
    cachedBarkAlbedoTex = createFallbackTexture(true);
    return cachedBarkAlbedoTex;
  }

  const h = buildBarkHeightfield();
  const canvas = document.createElement('canvas');
  canvas.width = TEX_SIZE;
  canvas.height = TEX_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cachedBarkAlbedoTex = createFallbackTexture(true);
    return cachedBarkAlbedoTex;
  }

  const img = ctx.createImageData(TEX_SIZE, TEX_SIZE);
  const d = img.data;
  for (let i = 0; i < TEX_SIZE * TEX_SIZE; i++) {
    const v = h[i];
    // High-value neutral wood tone so multiplying by dark brown cedar or light birch works seamlessly
    const lum = Math.round(132 + v * 110);
    const o = i * 4;
    d[o] = Math.min(255, lum + 6);
    d[o + 1] = Math.min(255, lum);
    d[o + 2] = Math.max(0, lum - 10);
    d[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 2;
  tex.userData = { isSharedResource: true };
  cachedBarkAlbedoTex = tex;
  return tex;
}

/** 256×256 seamless tangent-space normal map for tree trunks & branches. */
export function getTreeBarkNormalMap(): THREE.CanvasTexture {
  if (cachedBarkNormalTex) return cachedBarkNormalTex;
  if (typeof document === 'undefined') {
    cachedBarkNormalTex = createFallbackTexture(false);
    return cachedBarkNormalTex;
  }

  cachedBarkNormalTex = heightfieldToNormalTexture(buildBarkHeightfield(), TEX_SIZE, 1.6);
  return cachedBarkNormalTex;
}

function buildFoliageHeightfield(): Float32Array {
  const h = new Float32Array(TEX_SIZE * TEX_SIZE);
  for (let y = 0; y < TEX_SIZE; y++) {
    const v = y / TEX_SIZE;
    for (let x = 0; x < TEX_SIZE; x++) {
      const u = x / TEX_SIZE;
      const macro = seamlessValueNoise(u, v, 8, 67) * 0.42;
      const cluster = seamlessValueNoise(u, v, 20, 89) * 0.36;
      const leaf = seamlessValueNoise(u, v, 44, 107) * 0.14 + hash2D(x, y, TEX_SIZE, 127) * 0.08;
      h[y * TEX_SIZE + x] = Math.max(0, Math.min(1, macro + cluster + leaf));
    }
  }
  return h;
}

/**
 * 256×256 seamless dappled leaf-cluster albedo map (bright neutral 190..252).
 * Multiplying by vertexColors / mat.color preserves vibrant Sakura pink,
 * Ginkgo gold, Momiji crimson, and Pine/Cedar greens while breaking up smooth surfaces.
 */
export function getTreeFoliageAlbedoMap(): THREE.CanvasTexture {
  if (cachedFoliageAlbedoTex) return cachedFoliageAlbedoTex;
  if (typeof document === 'undefined') {
    cachedFoliageAlbedoTex = createFallbackTexture(true);
    cachedFoliageAlbedoTex.userData.isTreeFoliageMap = true;
    return cachedFoliageAlbedoTex;
  }

  const h = buildFoliageHeightfield();
  const canvas = document.createElement('canvas');
  canvas.width = TEX_SIZE;
  canvas.height = TEX_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cachedFoliageAlbedoTex = createFallbackTexture(true);
    cachedFoliageAlbedoTex.userData.isTreeFoliageMap = true;
    return cachedFoliageAlbedoTex;
  }

  const img = ctx.createImageData(TEX_SIZE, TEX_SIZE);
  const d = img.data;
  for (let i = 0; i < TEX_SIZE * TEX_SIZE; i++) {
    const lum = Math.round(182 + h[i] * 70);
    const o = i * 4;
    d[o] = lum;
    d[o + 1] = lum;
    d[o + 2] = lum;
    d[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  // Draw subtle wrapped overlapping leaf specks for authentic close-up canopy grain
  let rng = 987654321;
  const nextRand = () => {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
    return rng / 4294967296;
  };
  for (let i = 0; i < 420; i++) {
    const cx = nextRand() * TEX_SIZE;
    const cy = nextRand() * TEX_SIZE;
    const rx = 4 + nextRand() * 7;
    const ry = 2.5 + nextRand() * 4.5;
    const rot = nextRand() * Math.PI * 2;
    const isLight = nextRand() > 0.42;
    ctx.fillStyle = isLight ? 'rgba(255,255,255,0.22)' : 'rgba(130,130,130,0.18)';
    for (const ox of [-TEX_SIZE, 0, TEX_SIZE]) {
      for (const oy of [-TEX_SIZE, 0, TEX_SIZE]) {
        const px = cx + ox;
        const py = cy + oy;
        if (px < -16 || px > TEX_SIZE + 16 || py < -16 || py > TEX_SIZE + 16) continue;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 2;
  tex.userData = { isSharedResource: true, isTreeFoliageMap: true };
  cachedFoliageAlbedoTex = tex;
  return tex;
}

/** 256×256 seamless tangent-space normal map for dappled leaf clusters. */
export function getTreeFoliageNormalMap(): THREE.CanvasTexture {
  if (cachedFoliageNormalTex) return cachedFoliageNormalTex;
  if (typeof document === 'undefined') {
    cachedFoliageNormalTex = createFallbackTexture(false);
    return cachedFoliageNormalTex;
  }

  cachedFoliageNormalTex = heightfieldToNormalTexture(buildFoliageHeightfield(), TEX_SIZE, 1.35);
  return cachedFoliageNormalTex;
}

/**
 * Single shared vertex-colored foliage material for 3D Town street/park/pocket-park trees.
 * Consolidating all tree species into ONE material prevents bucket splits inside staticBatcher.ts!
 * (Do NOT patch `onBeforeCompile` on this material before `batchStaticMeshes()`; attach wind/snow post-batch.)
 */
export function getSharedTownTreeFoliageMaterial(): THREE.MeshStandardMaterial {
  if (cachedSharedTownFoliageMat) return cachedSharedTownFoliageMat;
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: getTreeFoliageAlbedoMap(),
    vertexColors: true,
    roughness: 0.85,
    metalness: 0.0,
  });
  mat.userData = {
    isSharedResource: true,
    isTreeFoliage: true,
  };
  cachedSharedTownFoliageMat = mat;
  return mat;
}

// ============================================================================
// SHARED ZERO-DRAW-CALL WIND SWAY & SNOW DUSTING SHADER
// ============================================================================

export interface TreeFoliageUniforms {
  uTreeTime: { value: number };
  uTreeWindAmp: { value: number };
  uTreeWindFreq: { value: number };
  uTreeSnowCover: { value: number };
}

export function createTreeFoliageUniforms(overrides?: {
  windAmp?: number;
  windFreq?: number;
  snowCover?: number;
}): TreeFoliageUniforms {
  return {
    uTreeTime: { value: 0.0 },
    uTreeWindAmp: { value: overrides?.windAmp ?? 0.14 },
    uTreeWindFreq: { value: overrides?.windFreq ?? 1.35 },
    uTreeSnowCover: { value: overrides?.snowCover ?? 0.0 },
  };
}

/**
 * Patches any standard tree foliage material with world-space wind sway and
 * upward-normal snow dusting. Safe to chain with `patchMaterialVolumetricFog`
 * and supports both regular `Mesh` and `InstancedMesh`.
 */
export function patchTreeFoliageMaterial(
  mat: THREE.Material | null | undefined,
  uniforms: TreeFoliageUniforms,
  options?: { swayBaseY?: number; swayScale?: number }
): void {
  if (!mat) return;
  if (mat.userData?.__treeFoliagePatched) return;
  mat.userData = mat.userData || {};
  mat.userData.__treeFoliagePatched = true;

  const swayBaseY = options?.swayBaseY ?? 1.8;
  const swayScale = options?.swayScale ?? 1.0;

  const prevCompile = mat.onBeforeCompile;
  const prevCacheKey = mat.customProgramCacheKey?.bind(mat);

  mat.customProgramCacheKey = () => {
    const baseKey = prevCacheKey ? prevCacheKey() : '';
    return `${baseKey}|treeFoliage_${swayBaseY.toFixed(1)}_${swayScale.toFixed(2)}`;
  };

  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) {
      prevCompile.call(mat, shader, renderer);
    }

    shader.uniforms.uTreeTime = uniforms.uTreeTime;
    shader.uniforms.uTreeWindAmp = uniforms.uTreeWindAmp;
    shader.uniforms.uTreeWindFreq = uniforms.uTreeWindFreq;
    shader.uniforms.uTreeSnowCover = uniforms.uTreeSnowCover;

    if (!shader.vertexShader.includes('uniform float uTreeTime;')) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
uniform float uTreeTime;
uniform float uTreeWindAmp;
uniform float uTreeWindFreq;
varying vec3 vTreeWorldNormal;`
      );
    }

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
vec4 _tWp = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  _tWp = instanceMatrix * _tWp;
#endif
_tWp = modelMatrix * _tWp;
float _tH = clamp( ( _tWp.y - ${swayBaseY.toFixed(2)} ) / 3.5, 0.0, 1.4 );
float _tGust = sin( _tWp.x * 0.19 + _tWp.z * 0.13 + uTreeTime * uTreeWindFreq );
float _tFlutter = cos( _tWp.x * 0.65 - _tWp.z * 0.55 + uTreeTime * ( uTreeWindFreq * 2.1 ) ) * 0.28;
float _tDisp = ( _tGust + _tFlutter ) * uTreeWindAmp * ${swayScale.toFixed(3)} * _tH;
transformed.x += _tDisp;
transformed.z += _tDisp * 0.55;
vec3 _tN = objectNormal;
#ifdef USE_INSTANCING
  _tN = mat3( instanceMatrix ) * _tN;
#endif
vTreeWorldNormal = normalize( mat3( modelMatrix ) * _tN );`
    );

    if (!shader.fragmentShader.includes('uniform float uTreeSnowCover;')) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>
uniform float uTreeSnowCover;
varying vec3 vTreeWorldNormal;`
      );
    }

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
if ( uTreeSnowCover > 0.01 ) {
  float _tSnow = smoothstep( 0.32, 0.78, normalize( vTreeWorldNormal ).y ) * uTreeSnowCover;
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.93, 0.96, 1.0 ), _tSnow * 0.82 );
}`
    );
  };

  mat.needsUpdate = true;
}

/** Traverses an Object3D and patches all tree foliage materials post-batch. */
export function applyTreeFoliageFXToObject3D(
  root: THREE.Object3D,
  uniforms: TreeFoliageUniforms,
  options?: { attachNormalMap?: boolean; swayBaseY?: number; swayScale?: number }
): void {
  const foliageMap = getTreeFoliageAlbedoMap();
  const seen = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (let i = 0; i < mats.length; i++) {
      const m = mats[i] as THREE.MeshStandardMaterial;
      if (!m || seen.has(m)) continue;
      seen.add(m);
      if (m.userData?.isTreeFoliage || m.map === foliageMap) {
        if (options?.attachNormalMap !== false && m.isMeshStandardMaterial && !m.normalMap) {
          m.normalMap = getTreeFoliageNormalMap();
          m.normalScale.set(0.38, 0.38);
          m.needsUpdate = true;
        }
        patchTreeFoliageMaterial(m, uniforms, {
          swayBaseY: options?.swayBaseY,
          swayScale: options?.swayScale,
        });
      }
    }
  });
}

// ============================================================================
// SCULPTED ORGANIC 3D TREE GEOMETRY BUILDERS
// (Always return non-indexed BufferGeometry with position, normal, uv, color)
// ============================================================================

function finalizeColoredParts(
  parts: THREE.BufferGeometry[],
  options: {
    baseColorHex?: number;
    minY: number;
    maxY: number;
    bottomShade: number;
    topBoost: number;
    lobeShifts?: number[];
  }
): THREE.BufferGeometry {
  const prepared: THREE.BufferGeometry[] = [];
  const baseCol = new THREE.Color(options.baseColorHex ?? 0xffffff);
  const tmpCol = new THREE.Color();
  const spanY = Math.max(0.001, options.maxY - options.minY);

  for (let pIdx = 0; pIdx < parts.length; pIdx++) {
    const raw = parts[pIdx];
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const count = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }

    const pos = g.attributes.position;
    const colArr = new Float32Array(pos.count * 3);
    const shift = options.lobeShifts ? (options.lobeShifts[pIdx] ?? 1.0) : 1.0;

    for (let i = 0; i < pos.count; i++) {
      const vy = pos.getY(i);
      const t = Math.max(0, Math.min(1, (vy - options.minY) / spanY));
      const ao = (options.bottomShade + (options.topBoost - options.bottomShade) * t) * shift;
      tmpCol.copy(baseCol).multiplyScalar(ao);
      const o = i * 3;
      colArr[o] = Math.min(1.0, tmpCol.r);
      colArr[o + 1] = Math.min(1.0, tmpCol.g);
      colArr[o + 2] = Math.min(1.0, tmpCol.b);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
    prepared.push(g);
  }

  const merged = mergeGeometries(prepared, false);
  for (const g of prepared) g.dispose();
  if (!merged) {
    throw new Error('Failed to merge sculpted tree geometry parts');
  }
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Tapered tree trunk with organic 5-lobed root buttress flare at base
 * and optional angled upper Y-branches tucked inside the canopy.
 */
export function buildSculptedTrunkGeometry(options?: {
  height?: number;
  baseRadius?: number;
  topRadius?: number;
  radialSegments?: number;
  branchCount?: number;
  includeBranches?: boolean;
  baseColorHex?: number;
}): THREE.BufferGeometry {
  const height = options?.height ?? 3.6;
  const baseR = options?.baseRadius ?? 0.48;
  const topR = options?.topRadius ?? 0.25;
  const radSegs = options?.radialSegments ?? 8;
  const includeBranches = options?.includeBranches ?? true;
  const branchCount = options?.branchCount ?? 3;

  const trunk = new THREE.CylinderGeometry(topR, baseR, height, radSegs, 5);
  trunk.translate(0, height * 0.5, 0);
  const pos = trunk.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = Math.max(0, Math.min(1, y / height));
    if (t < 0.34) {
      // 5-lobed flared root buttresses at base
      const ang = Math.atan2(z, x);
      const flareEnv = Math.pow(1 - t / 0.34, 1.8);
      const rootWave = 1.0 + flareEnv * (0.28 + 0.16 * Math.sin(ang * 5.0));
      pos.setX(i, x * rootWave);
      pos.setZ(i, z * rootWave);
    }
  }
  trunk.computeVertexNormals();

  const parts: THREE.BufferGeometry[] = [trunk];
  if (includeBranches && branchCount > 0) {
    const limbLen = height * 0.42;
    for (let b = 0; b < branchCount; b++) {
      const ang = (b / branchCount) * Math.PI * 2 + 0.4;
      const limb = new THREE.CylinderGeometry(topR * 0.34, topR * 0.58, limbLen, 6, 1);
      limb.translate(0, limbLen * 0.5, 0);
      limb.rotateZ(0.56);
      limb.rotateY(ang);
      limb.translate(0, height * (0.68 + (b % 2) * 0.12), 0);
      limb.computeVertexNormals();
      parts.push(limb);
    }
  }

  return finalizeColoredParts(parts, {
    baseColorHex: options?.baseColorHex ?? 0xffffff,
    minY: 0,
    maxY: height * 1.1,
    bottomShade: 0.68,
    topBoost: 1.04,
  });
}

/**
 * Layered scalloped Japanese Pine / Cedar bough skirts with radial drooping
 * branch lobes and staggered twist per tier (replaces smooth stacked cones).
 */
export function buildScallopedPineCanopyGeometry(options?: {
  tiers?: number;
  baseRadius?: number;
  startY?: number;
  totalHeight?: number;
  lobeCount?: number;
  droop?: number;
  baseColorHex?: number;
}): THREE.BufferGeometry {
  const tiers = options?.tiers ?? 4;
  const baseRadius = options?.baseRadius ?? 3.45;
  const startY = options?.startY ?? 2.0;
  const totalHeight = options?.totalHeight ?? 7.4;
  const lobeCount = options?.lobeCount ?? 7;
  const droop = options?.droop ?? 0.42;

  const parts: THREE.BufferGeometry[] = [];
  const lobeShifts: number[] = [];

  for (let t = 0; t < tiers; t++) {
    const f = t / Math.max(1, tiers - 1);
    const tierR = baseRadius * (1.0 - f * 0.58);
    const tierH = (totalHeight / tiers) * (1.55 - f * 0.25);
    const tierCenterY = startY + tierH * 0.45 + f * (totalHeight - tierH * 0.92);
    const twist = t * 0.92;

    const cone = new THREE.ConeGeometry(tierR, tierH, Math.max(14, lobeCount * 2), 2);
    const pos = cone.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      if (r > 0.05) {
        const ang = Math.atan2(z, x) + twist;
        const rimFactor = Math.max(0, 1.0 - (y + tierH * 0.5) / tierH);
        const scallop = 0.86 + 0.24 * Math.abs(Math.sin(ang * (lobeCount * 0.5)));
        const micro = 1.0 + 0.07 * Math.cos(ang * (lobeCount + 2) + t);
        const scaleR = 1.0 + (scallop * micro - 1.0) * rimFactor;
        pos.setX(i, x * scaleR);
        pos.setZ(i, z * scaleR);
        pos.setY(i, y - rimFactor * rimFactor * droop * (0.55 + 0.45 * Math.sin(ang * lobeCount)));
      }
    }
    cone.translate(0, tierCenterY, 0);
    cone.computeVertexNormals();
    parts.push(cone);
    lobeShifts.push(0.92 + f * 0.16);
  }

  return finalizeColoredParts(parts, {
    baseColorHex: options?.baseColorHex ?? 0xffffff,
    minY: startY,
    maxY: startY + totalHeight,
    bottomShade: 0.56,
    topBoost: 1.12,
    lobeShifts,
  });
}

export interface CanopyLobeSpec {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  detail?: number;
  tintShift?: number;
}

/**
 * Multi-lobe billowing foliage canopy with deterministic organic vertex displacement
 * and baked vertical AO shading (replaces smooth spheres/dodecahedrons).
 */
export function buildOrganicLobeCanopyGeometry(
  lobes: CanopyLobeSpec[],
  options?: {
    baseColorHex?: number;
    minY?: number;
    maxY?: number;
    bottomShade?: number;
    topBoost?: number;
    bumpAmp?: number;
  }
): THREE.BufferGeometry {
  const bumpAmp = options?.bumpAmp ?? 0.13;
  const parts: THREE.BufferGeometry[] = [];
  const lobeShifts: number[] = [];
  let minY = options?.minY ?? Infinity;
  let maxY = options?.maxY ?? -Infinity;

  for (let lIdx = 0; lIdx < lobes.length; lIdx++) {
    const l = lobes[lIdx];
    const geo = new THREE.IcosahedronGeometry(1, l.detail ?? 1);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      // Organic billowy cluster displacement
      const n =
        Math.sin(vx * 3.1 + lIdx * 1.7) * Math.cos(vz * 3.3 - lIdx) * 0.55 +
        Math.cos(vy * 4.5 + lIdx * 0.9) * Math.sin(vx * 4.1 + vz * 2.7) * 0.45;
      const d = 1.0 + n * bumpAmp;
      const wx = vx * l.rx * d + l.x;
      const wy = vy * l.ry * d + l.y;
      const wz = vz * l.rz * d + l.z;
      pos.setXYZ(i, wx, wy, wz);
      if (options?.minY === undefined && wy < minY) minY = wy;
      if (options?.maxY === undefined && wy > maxY) maxY = wy;
    }
    geo.computeVertexNormals();
    parts.push(geo);
    lobeShifts.push(l.tintShift ?? 1.0);
  }

  return finalizeColoredParts(parts, {
    baseColorHex: options?.baseColorHex ?? 0xffffff,
    minY: Number.isFinite(minY) ? minY : 0,
    maxY: Number.isFinite(maxY) ? maxY : 5,
    bottomShade: options?.bottomShade ?? 0.60,
    topBoost: options?.topBoost ?? 1.12,
    lobeShifts,
  });
}

/** Gently curved, segmented/ringed oasis palm trunk for Suzuka's Desert biome. */
export function buildDesertPalmTrunkGeometry(height = 5.6): THREE.BufferGeometry {
  const segs = 8;
  const segH = height / segs;
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < segs; i++) {
    const f0 = i / segs;
    const f1 = (i + 1) / segs;
    const rBot = (0.44 - f0 * 0.20) * (i === 0 ? 1.25 : 1.06);
    const rTop = 0.44 - f1 * 0.20;
    const seg = new THREE.CylinderGeometry(rTop, rBot, segH * 1.08, 7, 1);
    const curveX = Math.sin(f0 * Math.PI * 0.5) * 0.65;
    const tiltZ = -Math.cos(f0 * Math.PI * 0.5) * 0.14;
    seg.rotateZ(tiltZ);
    seg.translate(curveX, i * segH + segH * 0.5, 0);
    seg.computeVertexNormals();
    parts.push(seg);
  }
  return finalizeColoredParts(parts, {
    baseColorHex: 0xffffff,
    minY: 0,
    maxY: height,
    bottomShade: 0.68,
    topBoost: 1.06,
  });
}

/** Radiating arched 3D oasis palm fronds (V-folded curved blades + date cluster). */
export function buildDesertPalmCanopyGeometry(crownY = 5.55, frondCount = 9): THREE.BufferGeometry {
  const crownOffsetX = 0.62;
  const parts: THREE.BufferGeometry[] = [];
  const lobeShifts: number[] = [];

  for (let f = 0; f < frondCount; f++) {
    const ang = (f / frondCount) * Math.PI * 2 + (f % 2) * 0.15;
    const len = 2.95 + (f % 3) * 0.38;
    const archH = 1.05 + (f % 2) * 0.28;
    const droop = 1.45 + (f % 3) * 0.22;
    const steps = 4;

    const verts: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const dist = t * len;
      const y = Math.sin(t * Math.PI * 0.65) * archH - t * t * droop;
      const halfW = Math.sin(t * Math.PI * 0.92) * 0.56 * (1 - t * 0.35) + (s === 0 ? 0.08 : 0);
      const foldDrop = halfW * 0.38;

      // Left, center spine, right (V-folded frond silhouette)
      verts.push(dist, y - foldDrop, -halfW);
      verts.push(dist, y, 0);
      verts.push(dist, y - foldDrop, halfW);
      uvs.push(0, t, 0.5, t, 1, t);

      if (s < steps) {
        const b = s * 3;
        const n = (s + 1) * 3;
        indices.push(b, b + 1, n + 1, b, n + 1, n);
        indices.push(b + 1, b + 2, n + 2, b + 1, n + 2, n + 1);
      }
    }

    const frondGeo = new THREE.BufferGeometry();
    frondGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    frondGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    frondGeo.setIndex(indices);
    frondGeo.rotateY(ang);
    frondGeo.translate(crownOffsetX, crownY, 0);
    frondGeo.computeVertexNormals();
    parts.push(frondGeo);
    lobeShifts.push(0.92 + (f % 3) * 0.08);
  }

  return finalizeColoredParts(parts, {
    baseColorHex: 0xffffff,
    minY: crownY - 1.4,
    maxY: crownY + 1.3,
    bottomShade: 0.64,
    topBoost: 1.14,
    lobeShifts,
  });
}
