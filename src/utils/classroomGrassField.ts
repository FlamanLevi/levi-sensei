/**
 * ============================================================================
 * Shared 1-Draw-Call GPU Instanced Wind-Swaying Grass Field
 * ============================================================================
 * Supports two distinct visual styles for automatic variety:
 *   - 'MANICURED': Short, tidy 12-19cm turf tufts preserving mowed checkerboard
 *                  stripe modulation underneath with a crisp gentle breeze.
 *   - 'MEADOW'   : Taller 26-44cm stylized meadow grass with organic clump
 *                  undulation, rolling wind waves, and sunlit golden tips.
 *
 * Performance invariants (GEMINI.md §5):
 *   - 1 draw call total (single InstancedBufferGeometry mesh).
 *   - Opaque tapered 3D V-tuft geometry (6 triangles/tuft, ZERO alphaTest /
 *     transparent overdraw — critical for Apple iPad TBDR & Intel Dynabooks).
 *   - CPU placement masks clamped to <= 256×256 RGBA DataTextures.
 *   - Automatic hardware tiering via ClassroomGpuProfile.
 *   - Zero THREE.Clock usage (accepts caller elapsedSec).
 *   - Zero per-frame allocations inside update().
 * ============================================================================
 */

import * as THREE from 'three';
import type { ClassroomGpuProfile } from './classroom3d';
import type { VolumetricFogUniforms } from './classroomVolumetricFog';

export type GrassStyleId = 'MANICURED' | 'MEADOW';
export type GrassBiomeId = 'TEMPERATE' | 'DESERT' | 'SNOW';

export interface GrassStylePreset {
  id: GrassStyleId;
  minHeight: number;
  maxHeight: number;
  bladeWidth: number;
  windAmp: number;
  windFreq: number;
  checkerStrength: number;
  clumpStrength: number;
  tipWarmth: number;
}

export const GRASS_STYLE_PRESETS: Record<GrassStyleId, GrassStylePreset> = {
  MANICURED: {
    id: 'MANICURED',
    minHeight: 0.22,
    maxHeight: 0.34,
    bladeWidth: 0.11,
    windAmp: 0.08,
    windFreq: 1.55,
    checkerStrength: 0.18,
    clumpStrength: 0.14,
    tipWarmth: 0.10,
  },
  MEADOW: {
    id: 'MEADOW',
    minHeight: 0.42,
    maxHeight: 0.78,
    bladeWidth: 0.145,
    windAmp: 0.26,
    windFreq: 1.20,
    checkerStrength: 0.05,
    clumpStrength: 0.42,
    tipWarmth: 0.36,
  },
};

export interface GrassTierConfig {
  enabled: boolean;
  bladeCount: number;
  ringSpan: number;
  fadeStartRatio: number;
}

export interface GrassMaskBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  yMin: number;
  yMax: number;
}

export interface GrassMaskSample {
  density: number;
  groundY: number;
}

export interface ClassroomGrassFieldOptions {
  style: GrassStyleId;
  biome?: GrassBiomeId;
  gpuProfile: ClassroomGpuProfile;
  isStudentView?: boolean;
  maskTexture: THREE.DataTexture;
  maskBounds: GrassMaskBounds;
  ownsMaskTexture?: boolean;
  outsideMaskDensity?: number;
  outsideMaskY?: number;
  checkerCellMeters?: number;
  volumetricFogUniforms?: VolumetricFogUniforms | null;
  baseColorHex?: number;
  tipColorHex?: number;
  name?: string;
}

export interface ClassroomGrassAtmosphereParams {
  groundTintHex?: number;
  hemiSkyHex?: number;
  sunColorHex?: number;
  sunIntensity?: number;
  nightLightFactor?: number;
  windMultiplier?: number;
  snowCover?: number;
}

export interface ClassroomGrassFieldHandle {
  mesh: THREE.Mesh;
  style: GrassStyleId;
  bladeCount: number;
  setStyle: (style: GrassStyleId) => void;
  setAtmosphere: (params: ClassroomGrassAtmosphereParams) => void;
  update: (elapsedSec: number, cameraPos: THREE.Vector3, playerPos?: THREE.Vector3 | null) => void;
  dispose: () => void;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Deterministic well-distributed hash picking `'MANICURED'` or `'MEADOW'`
 * from a town seed so Host TV and Student iPads always match identically.
 */
export function resolveGrassStyleForSeed(seed: number): GrassStyleId {
  let h = (seed | 0) ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h = (h ^ (h >>> 16)) >>> 0;
  return (h & 1) === 0 ? 'MANICURED' : 'MEADOW';
}

/** Picks `'MANICURED'` or `'MEADOW'` randomly (e.g., at the start of each race). */
export function pickRandomGrassStyle(rng: () => number = Math.random): GrassStyleId {
  return rng() < 0.5 ? 'MANICURED' : 'MEADOW';
}

/** Maps hardware profile & role to safe blade counts and camera-anchored ring span. */
export function resolveGrassTierConfig(
  gpuProfile: ClassroomGpuProfile,
  isStudentView: boolean = false
): GrassTierConfig {
  if (gpuProfile.isSoftware && isStudentView) {
    return { enabled: false, bladeCount: 0, ringSpan: 0, fadeStartRatio: 0.72 };
  }
  if (gpuProfile.tier === 'HIGH_PERFORMANCE' && !isStudentView) {
    return { enabled: true, bladeCount: 18000, ringSpan: 92, fadeStartRatio: 0.72 };
  }
  if (gpuProfile.tier === 'BALANCED' || (gpuProfile.tier === 'HIGH_PERFORMANCE' && isStudentView)) {
    return { enabled: true, bladeCount: 10000, ringSpan: 72, fadeStartRatio: 0.70 };
  }
  if (isStudentView) {
    return { enabled: true, bladeCount: 2400, ringSpan: 40, fadeStartRatio: 0.66 };
  }
  return { enabled: true, bladeCount: 4600, ringSpan: 56, fadeStartRatio: 0.68 };
}

/**
 * Builds a headless-safe RGBA DataTexture encoding grass placement density (R)
 * and ground elevation (G) across world XZ bounds. Clamped to <= 256×256.
 */
export function createGrassPlacementMaskTexture(
  size: number,
  bounds: GrassMaskBounds,
  sampleFn: (worldX: number, worldZ: number) => GrassMaskSample
): THREE.DataTexture {
  const clampedSize = Math.max(16, Math.min(256, Math.floor(size)));
  const data = new Uint8Array(clampedSize * clampedSize * 4);
  const spanX = bounds.maxX - bounds.minX;
  const spanZ = bounds.maxZ - bounds.minZ;
  const invSpanY = 1.0 / Math.max(1e-4, bounds.yMax - bounds.yMin);

  for (let iz = 0; iz < clampedSize; iz++) {
    const v = (iz + 0.5) / clampedSize;
    const worldZ = bounds.minZ + v * spanZ;
    const rowOffset = iz * clampedSize * 4;
    for (let ix = 0; ix < clampedSize; ix++) {
      const u = (ix + 0.5) / clampedSize;
      const worldX = bounds.minX + u * spanX;
      const sample = sampleFn(worldX, worldZ);
      const densityByte = Math.round(clamp01(sample.density) * 255);
      const yByte = Math.round(clamp01((sample.groundY - bounds.yMin) * invSpanY) * 255);
      const idx = rowOffset + ix * 4;
      data[idx] = densityByte;
      data[idx + 1] = yByte;
      data[idx + 2] = 255;
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(
    data,
    clampedSize,
    clampedSize,
    THREE.RGBAFormat,
    THREE.UnsignedByteType
  );
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.flipY = false;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface BiomePalette {
  baseHex: number;
  tipHex: number;
  warmTipHex: number;
  heightMul: number;
  densityMul: number;
}

const BIOME_PALETTES: Record<GrassBiomeId, BiomePalette> = {
  TEMPERATE: {
    baseHex: 0x226828,
    tipHex: 0x9ce84c,
    warmTipHex: 0xfde047,
    heightMul: 1.0,
    densityMul: 1.0,
  },
  DESERT: {
    baseHex: 0x8c6d3f,
    tipHex: 0xd4b46a,
    warmTipHex: 0xead49a,
    heightMul: 0.78,
    densityMul: 0.55,
  },
  SNOW: {
    baseHex: 0x4b6458,
    tipHex: 0xcbd5e1,
    warmTipHex: 0xe2e8f0,
    heightMul: 0.58,
    densityMul: 0.72,
  },
};

const GRASS_VERTEX_SHADER = /* glsl */ `
attribute float aHeight;
attribute vec3 aOffset;
attribute vec4 aScaleRot;

uniform float uTime;
uniform float uRingSpan;
uniform float uFadeStart;
uniform vec3 uCameraPos;
uniform vec3 uPlayerPos;
uniform float uPlayerActive;

uniform sampler2D uMaskTex;
uniform vec2 uMaskMin;
uniform vec2 uMaskSize;
uniform vec2 uMaskYRange;
uniform float uOutsideDensity;
uniform float uOutsideY;

uniform vec2 uHeightRange;
uniform float uBladeWidth;
uniform float uBiomeHeightMul;
uniform float uBiomeDensityMul;
uniform float uWindAmp;
uniform float uWindFreq;
uniform float uWindMul;
uniform float uClumpStrength;
uniform float uCheckerCell;

varying float vHeight;
varying vec3 vWorldPos;
varying float vTintRand;
varying float vChecker;
varying float vWindGust;

void main() {
  float halfSpan = uRingSpan * 0.5;
  vec2 wrapped = mod(aOffset.xy - uCameraPos.xz + halfSpan, uRingSpan) - halfSpan + uCameraPos.xz;

  vec2 maskUv = (wrapped - uMaskMin) / uMaskSize;
  float maskDensity = uOutsideDensity;
  float groundY = uOutsideY;
  if (maskUv.x >= 0.0 && maskUv.x <= 1.0 && maskUv.y >= 0.0 && maskUv.y <= 1.0) {
    vec4 m = texture2D(uMaskTex, maskUv);
    maskDensity = m.r;
    groundY = mix(uMaskYRange.x, uMaskYRange.y, m.g);
  }

  float distToCam = length(wrapped - uCameraPos.xz);
  float edgeFade = 1.0 - smoothstep(halfSpan * uFadeStart, halfSpan * 0.98, distToCam);

  // Sparse biome culling via deterministic blade tint hash (keeps surviving tufts natural)
  float biomeKeep = step(1.0 - uBiomeDensityMul, aScaleRot.w + 0.001);
  float maskCut = smoothstep(0.45, 0.85, maskDensity);
  float finalScale = maskCut * edgeFade * biomeKeep;

  if (finalScale < 0.12) {
    vHeight = 0.0;
    vWorldPos = vec3(wrapped.x, groundY - 5.0, wrapped.y);
    vTintRand = 0.0;
    vChecker = 0.0;
    vWindGust = 0.0;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorldPos, 1.0);
    return;
  }

  float clumpWave = sin(wrapped.x * 0.23 + 1.7) * cos(wrapped.y * 0.27 - 0.9);
  float clumpFactor = 1.0 + clumpWave * uClumpStrength;
  float bladeH = mix(uHeightRange.x, uHeightRange.y, aScaleRot.x) * uBiomeHeightMul * clumpFactor * finalScale;
  float bladeW = uBladeWidth * aScaleRot.y * (0.65 + 0.35 * finalScale);

  vec3 localPos = vec3(position.x * bladeW, position.y * bladeH, position.z * bladeH);

  // Rotate tuft around Y for 360-degree silhouette diversity
  float ang = aScaleRot.z;
  float ca = cos(ang);
  float sa = sin(ang);
  vec3 rotated = vec3(
    localPos.x * ca - localPos.z * sa,
    localPos.y,
    localPos.x * sa + localPos.z * ca
  );

  // Rolling world-space wind waves (anchored at roots, bending quadratically toward tips)
  float tPhase = uTime * uWindFreq;
  float gustMain = sin(wrapped.x * 0.14 + wrapped.y * 0.09 + tPhase);
  float gustCross = cos(wrapped.x * 0.07 - wrapped.y * 0.13 + tPhase * 0.72 + aOffset.z);
  float flutter = sin(tPhase * 2.3 + aOffset.z * 2.1) * 0.22;
  float windStrength = (gustMain * 0.68 + gustCross * 0.32 + flutter) * uWindAmp * uWindMul;
  float bend = aHeight * aHeight;

  vec3 worldPos = vec3(wrapped.x + rotated.x, groundY + rotated.y, wrapped.y + rotated.z);
  worldPos.x += windStrength * bend * 1.15;
  worldPos.z += (gustCross * 0.5 + 0.35) * uWindAmp * uWindMul * bend * 0.65;
  worldPos.y -= abs(windStrength) * bend * 0.22;

  // Player / avatar parting bend inside 1.4m radius
  if (uPlayerActive > 0.5) {
    vec2 away = wrapped - uPlayerPos.xz;
    float pDist = length(away);
    float push = smoothstep(1.4, 0.18, pDist) * bend;
    if (push > 0.001) {
      vec2 pushDir = pDist > 0.001 ? away / pDist : vec2(1.0, 0.0);
      worldPos.xz += pushDir * push * 0.34;
      worldPos.y -= push * 0.14;
    }
  }

  vHeight = aHeight;
  vWorldPos = worldPos;
  vTintRand = aScaleRot.w;
  vChecker = mod(floor(wrapped.x / uCheckerCell) + floor(wrapped.y / uCheckerCell), 2.0);
  vWindGust = clamp(gustMain * 0.5 + 0.5, 0.0, 1.0);

  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

const GRASS_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uBaseColor;
uniform vec3 uTipColor;
uniform vec3 uWarmTipColor;
uniform vec3 uGroundTint;
uniform vec3 uHemiSkyColor;
uniform vec3 uSunColor;
uniform float uSunIntensity;
uniform float uNightFactor;
uniform float uCheckerStrength;
uniform float uTipWarmth;
uniform float uSnowCover;

uniform vec3 uVFogColor;
uniform vec3 uVFogSunColor;
uniform vec3 uVFogSunDir;
uniform float uVFogDensity;
uniform float uVFogHeightFalloff;
uniform float uVFogBaseHeight;
uniform float uVFogScatterStrength;
uniform float uVFogMaxFactor;
uniform float uVFogEnabled;

varying float vHeight;
varying vec3 vWorldPos;
varying float vTintRand;
varying float vChecker;
varying float vWindGust;

void main() {
  // Base-to-tip ambient occlusion gradient (richer dark roots, sunlit tips)
  float ao = mix(0.44, 1.14, smoothstep(0.0, 0.88, vHeight));
  vec3 col = mix(uBaseColor, uTipColor, pow(clamp(vHeight, 0.0, 1.0), 0.72));

  // Subtle golden/wildflower sunlit tips (concentrated in MEADOW style)
  float warmMask = smoothstep(0.76, 0.99, vTintRand) * smoothstep(0.40, 1.0, vHeight);
  float subtleVar = (vTintRand - 0.5) * 0.16;
  col = mix(col, uWarmTipColor, clamp(warmMask * uTipWarmth * 2.8 + vHeight * uTipWarmth * 0.42, 0.0, 0.82));
  col *= (1.0 + subtleVar);

  // Preserve manicured mowed checkerboard stripes through the 3D blades
  float stripe = mix(1.0 - uCheckerStrength, 1.0 + uCheckerStrength, vChecker);
  col *= stripe;

  // Frost / snow tip tinting for winter biome or snowfall weather
  if (uSnowCover > 0.01) {
    float frostMask = smoothstep(0.35, 0.98, vHeight) * uSnowCover;
    col = mix(col, vec3(0.88, 0.92, 0.97), frostMask * 0.72);
  }

  // Normalized ground tint prevents green×green flattening while preserving time-of-day warmth/night shifts
  float gtMax = max(0.25, max(uGroundTint.r, max(uGroundTint.g, uGroundTint.b)));
  vec3 gtChroma = mix(vec3(1.0), uGroundTint / gtMax, 0.35);
  float gtLuma = clamp(dot(uGroundTint, vec3(0.299, 0.587, 0.114)) * 1.18, 0.32, 1.15);
  vec3 envTint = gtChroma * gtLuma;

  float sunBoost = clamp(uSunIntensity * 0.35, 0.0, 0.55);
  vec3 lightTint = mix(uHemiSkyColor, uSunColor, 0.58) * (0.58 + sunBoost);
  vec3 litTint = mix(envTint, envTint * (0.72 + lightTint * 0.52), 0.48);
  float nightDim = mix(1.0, 0.42, clamp(uNightFactor, 0.0, 1.0));
  float windSheen = 1.0 + vWindGust * vHeight * 0.22 * (1.0 - uNightFactor * 0.75);
  col = col * ao * litTint * nightDim * windSheen;

  // Integrated zero-draw-call volumetric height fog + Mie sun inscattering
  if (uVFogEnabled > 0.5) {
    vec3 vfVec = vWorldPos - cameraPosition;
    float vfDist = length(vfVec);
    vec3 vfDir = vfVec / max(vfDist, 0.0001);
    float camH = max(0.0, cameraPosition.y - uVFogBaseHeight);
    float fragH = max(0.0, vWorldPos.y - uVFogBaseHeight);
    float avgH = 0.5 * (camH + fragH);
    float heightFactor = exp(-avgH * uVFogHeightFalloff);
    float optDepth = vfDist * uVFogDensity * mix(0.28, 1.15, heightFactor);
    float vfFactor = clamp(1.0 - exp(-optDepth * optDepth * 0.45 - optDepth * 0.72), 0.0, uVFogMaxFactor);
    float sunCos = max(dot(vfDir, normalize(uVFogSunDir)), 0.0);
    float mie = (pow(sunCos, 6.0) * 0.65 + pow(sunCos, 2.0) * 0.22) * uVFogScatterStrength;
    vec3 scatterCol = mix(uVFogColor, uVFogSunColor, clamp(mie, 0.0, 0.85));
    col = mix(col, scatterCol, vfFactor);
  }

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Builds an opaque tapered 4-blade fanned curved tuft geometry (12 triangles total)
 * for lush 360-degree silhouette coverage from chase, street, and overhead cameras.
 */
function createTuftBaseGeometry(): {
  positions: Float32Array;
  heights: Float32Array;
} {
  const pushBlade = (
    outPos: number[],
    outH: number[],
    yaw: number,
    tiltX: number,
    heightScale: number,
    curveZ: number,
    offsetDist: number
  ) => {
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const ox = -sy * offsetDist;
    const oz = cy * offsetDist;
    const xform = (lx: number, ly: number, lz: number) => {
      const tx = lx + ly * tiltX;
      const rx = tx * cy - lz * sy + ox;
      const rz = tx * sy + lz * cy + oz;
      outPos.push(rx, ly * heightScale, rz);
      outH.push(ly);
    };

    // Lower quad (2 triangles): y = 0.0 -> 0.56
    const w0 = 0.52;
    const w1 = 0.36;
    const y1 = 0.56;
    const z1 = curveZ * 0.38;

    // Triangle 1
    xform(-w0, 0.0, 0.0);
    xform(w0, 0.0, 0.0);
    xform(w1, y1, z1);
    // Triangle 2
    xform(-w0, 0.0, 0.0);
    xform(w1, y1, z1);
    xform(-w1, y1, z1);
    // Upper tapered tip triangle: y = 0.56 -> 1.0
    xform(-w1, y1, z1);
    xform(w1, y1, z1);
    xform(0.0, 1.0, curveZ);
  };

  const posArr: number[] = [];
  const hArr: number[] = [];
  // Four fanned/crossed curved blades per tuft = 12 triangles total
  pushBlade(posArr, hArr, 0.0, -0.18, 1.0, 0.22, 0.0);
  pushBlade(posArr, hArr, Math.PI * 0.36, 0.22, 0.90, 0.24, 0.55);
  pushBlade(posArr, hArr, Math.PI * 0.68, -0.14, 0.82, 0.20, -0.55);
  pushBlade(posArr, hArr, Math.PI * 0.95, 0.16, 0.74, 0.26, 0.38);

  return {
    positions: new Float32Array(posArr),
    heights: new Float32Array(hArr),
  };
}

/** Simple deterministic LCG PRNG for reproducible stratified grass scatter. */
function makeLcg(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * Creates a single-draw-call GPU instanced grass field synced to the supplied
 * placement mask and optional volumetric fog uniforms.
 */
export function createClassroomGrassField(
  options: ClassroomGrassFieldOptions
): ClassroomGrassFieldHandle | null {
  const tier = resolveGrassTierConfig(options.gpuProfile, options.isStudentView ?? false);
  if (!tier.enabled || tier.bladeCount <= 0) {
    return null;
  }

  const biome: GrassBiomeId = options.biome ?? 'TEMPERATE';
  const palette = BIOME_PALETTES[biome];
  let currentStyle: GrassStyleId = options.style;
  const preset = GRASS_STYLE_PRESETS[currentStyle];

  const baseTuft = createTuftBaseGeometry();
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(baseTuft.positions, 3));
  geometry.setAttribute('aHeight', new THREE.BufferAttribute(baseTuft.heights, 1));
  geometry.instanceCount = tier.bladeCount;

  // Stratified jittered XZ distribution across [-ringSpan/2, +ringSpan/2]
  const offsets = new Float32Array(tier.bladeCount * 3);
  const scaleRots = new Float32Array(tier.bladeCount * 4);
  const rng = makeLcg(20261229);
  const cols = Math.max(1, Math.ceil(Math.sqrt(tier.bladeCount)));
  const rows = Math.max(1, Math.ceil(tier.bladeCount / cols));
  const cellW = tier.ringSpan / cols;
  const cellH = tier.ringSpan / rows;
  const halfSpan = tier.ringSpan * 0.5;

  for (let i = 0; i < tier.bladeCount; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const ox = -halfSpan + (col + rng()) * cellW;
    const oz = -halfSpan + (row + rng()) * cellH;
    const phase = rng() * Math.PI * 2;

    const oIdx = i * 3;
    offsets[oIdx] = ox;
    offsets[oIdx + 1] = oz;
    offsets[oIdx + 2] = phase;

    const sIdx = i * 4;
    scaleRots[sIdx] = rng(); // height norm 0..1
    scaleRots[sIdx + 1] = 0.78 + rng() * 0.58; // width mul
    scaleRots[sIdx + 2] = rng() * Math.PI * 2; // yaw rad
    scaleRots[sIdx + 3] = rng(); // tint / biome cull rand
  }

  geometry.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
  geometry.setAttribute('aScaleRot', new THREE.InstancedBufferAttribute(scaleRots, 4));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 1200);

  const fogU = options.volumetricFogUniforms;
  const maskBounds = options.maskBounds;

  const uniforms: Record<string, THREE.IUniform> = {
    uTime: { value: 0.0 },
    uRingSpan: { value: tier.ringSpan },
    uFadeStart: { value: tier.fadeStartRatio },
    uCameraPos: { value: new THREE.Vector3() },
    uPlayerPos: { value: new THREE.Vector3() },
    uPlayerActive: { value: 0.0 },

    uMaskTex: { value: options.maskTexture },
    uMaskMin: { value: new THREE.Vector2(maskBounds.minX, maskBounds.minZ) },
    uMaskSize: {
      value: new THREE.Vector2(
        Math.max(1e-3, maskBounds.maxX - maskBounds.minX),
        Math.max(1e-3, maskBounds.maxZ - maskBounds.minZ)
      ),
    },
    uMaskYRange: { value: new THREE.Vector2(maskBounds.yMin, maskBounds.yMax) },
    uOutsideDensity: { value: options.outsideMaskDensity ?? 1.0 },
    uOutsideY: { value: options.outsideMaskY ?? 0.0 },

    uHeightRange: { value: new THREE.Vector2(preset.minHeight, preset.maxHeight) },
    uBladeWidth: { value: preset.bladeWidth },
    uBiomeHeightMul: { value: palette.heightMul },
    uBiomeDensityMul: { value: palette.densityMul },
    uWindAmp: { value: preset.windAmp },
    uWindFreq: { value: preset.windFreq },
    uWindMul: { value: 1.0 },
    uClumpStrength: { value: preset.clumpStrength },
    uCheckerCell: { value: options.checkerCellMeters ?? 6.0 },

    uBaseColor: { value: new THREE.Color(options.baseColorHex ?? palette.baseHex) },
    uTipColor: { value: new THREE.Color(options.tipColorHex ?? palette.tipHex) },
    uWarmTipColor: { value: new THREE.Color(palette.warmTipHex) },
    uGroundTint: { value: new THREE.Color(0xffffff) },
    uHemiSkyColor: { value: new THREE.Color(0xcceeff) },
    uSunColor: { value: new THREE.Color(0xfff7e6) },
    uSunIntensity: { value: 1.0 },
    uNightFactor: { value: 0.0 },
    uCheckerStrength: { value: preset.checkerStrength },
    uTipWarmth: { value: preset.tipWarmth },
    uSnowCover: { value: biome === 'SNOW' ? 0.8 : 0.0 },

    // Share live volumetric fog uniform objects directly when provided (zero per-frame copy)
    uVFogColor: fogU ? fogU.uVFogColor : { value: new THREE.Color(0xbae6fd) },
    uVFogSunColor: fogU ? fogU.uVFogSunColor : { value: new THREE.Color(0xfff7ed) },
    uVFogSunDir: fogU ? fogU.uVFogSunDir : { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
    uVFogDensity: fogU ? fogU.uVFogDensity : { value: 0.0 },
    uVFogHeightFalloff: fogU ? fogU.uVFogHeightFalloff : { value: 0.028 },
    uVFogBaseHeight: fogU ? fogU.uVFogBaseHeight : { value: 0.0 },
    uVFogScatterStrength: fogU ? fogU.uVFogScatterStrength : { value: 0.4 },
    uVFogMaxFactor: fogU ? fogU.uVFogMaxFactor : { value: 0.85 },
    uVFogEnabled: fogU ? fogU.uVFogEnabled : { value: 0.0 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: GRASS_VERTEX_SHADER,
    fragmentShader: GRASS_FRAGMENT_SHADER,
    side: THREE.DoubleSide,
    transparent: false,
    depthWrite: true,
    depthTest: true,
    toneMapped: true,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = options.name ?? 'ClassroomGrassField';
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 0;

  const setStyle = (nextStyle: GrassStyleId) => {
    currentStyle = nextStyle;
    const p = GRASS_STYLE_PRESETS[nextStyle];
    (uniforms.uHeightRange.value as THREE.Vector2).set(p.minHeight, p.maxHeight);
    uniforms.uBladeWidth.value = p.bladeWidth;
    uniforms.uWindAmp.value = p.windAmp;
    uniforms.uWindFreq.value = p.windFreq;
    uniforms.uCheckerStrength.value = p.checkerStrength;
    uniforms.uClumpStrength.value = p.clumpStrength;
    uniforms.uTipWarmth.value = p.tipWarmth;
    handle.style = nextStyle;
  };

  const setAtmosphere = (params: ClassroomGrassAtmosphereParams) => {
    if (params.groundTintHex !== undefined) {
      (uniforms.uGroundTint.value as THREE.Color).setHex(params.groundTintHex);
    }
    if (params.hemiSkyHex !== undefined) {
      (uniforms.uHemiSkyColor.value as THREE.Color).setHex(params.hemiSkyHex);
    }
    if (params.sunColorHex !== undefined) {
      (uniforms.uSunColor.value as THREE.Color).setHex(params.sunColorHex);
    }
    if (params.sunIntensity !== undefined) {
      uniforms.uSunIntensity.value = Math.max(0, params.sunIntensity);
    }
    if (params.nightLightFactor !== undefined) {
      uniforms.uNightFactor.value = clamp01(params.nightLightFactor);
    }
    if (params.windMultiplier !== undefined) {
      uniforms.uWindMul.value = Math.max(0.2, Math.min(3.5, params.windMultiplier));
    }
    if (params.snowCover !== undefined) {
      uniforms.uSnowCover.value = clamp01(params.snowCover);
    }
  };

  const update = (
    elapsedSec: number,
    cameraPos: THREE.Vector3,
    playerPos?: THREE.Vector3 | null
  ) => {
    uniforms.uTime.value = elapsedSec;
    (uniforms.uCameraPos.value as THREE.Vector3).copy(cameraPos);
    if (playerPos) {
      (uniforms.uPlayerPos.value as THREE.Vector3).copy(playerPos);
      uniforms.uPlayerActive.value = 1.0;
    } else {
      uniforms.uPlayerActive.value = 0.0;
    }
  };

  const dispose = () => {
    geometry.dispose();
    material.dispose();
    if (options.ownsMaskTexture) {
      options.maskTexture.dispose();
    }
  };

  const handle: ClassroomGrassFieldHandle = {
    mesh,
    style: currentStyle,
    bladeCount: tier.bladeCount,
    setStyle,
    setAtmosphere,
    update,
    dispose,
  };

  return handle;
}
