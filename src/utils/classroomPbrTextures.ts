/**
 * ============================================================================
 * Shared Procedural PBR Textures & World-Space Wet Puddle Shader Utility
 * ============================================================================
 * Enforces GEMINI.md §5:
 * - Strictly <=256x256 CPU texture synthesis loops with RepeatWrapping.
 * - Linear color space (THREE.NoColorSpace) for normal & roughness data maps.
 * - All cached singletons tagged `userData.isSharedResource = true`.
 * - Headless Node-safe fallback when `document` is undefined.
 * - Chained `onBeforeCompile` + `customProgramCacheKey` so existing shader
 *   hooks (baked emissives, swaying flags, volumetric fog) compose cleanly.
 * ============================================================================
 */

import * as THREE from 'three';

const TEX_SIZE = 256;

let cachedAsphaltNormalTex: THREE.CanvasTexture | null = null;
let cachedAsphaltRoughnessTex: THREE.CanvasTexture | null = null;
let cachedArchNormalTex: THREE.CanvasTexture | null = null;
let cachedKerbNormalTex: THREE.CanvasTexture | null = null;
let cachedWaterNormalTex: THREE.CanvasTexture | null = null;

function createFallbackDataTexture(): THREE.CanvasTexture {
  const tex = new THREE.Texture() as unknown as THREE.CanvasTexture;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.userData = { isSharedResource: true };
  return tex;
}

/** Deterministic periodic hash on torus grid so textures tile seamlessly. */
function hash2D(ix: number, iy: number, period: number, seed: number): number {
  const wx = ((ix % period) + period) % period;
  const wy = ((iy % period) + period) % period;
  const n = (wx * 374761393 + wy * 668265263 + seed * 1442695041) >>> 0;
  const m = ((n ^ (n >> 13)) * 1274126177) >>> 0;
  return ((m ^ (m >> 16)) >>> 0) / 4294967295;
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

/**
 * Converts a tileable [0..1] heightfield (size x size) into a tangent-space normal
 * CanvasTexture using wrapped Sobel finite differences.
 */
function heightfieldToNormalTexture(
  height: Float32Array,
  size: number,
  strength: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return createFallbackDataTexture();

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
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 2;
  tex.userData = { isSharedResource: true };
  return tex;
}

/** 256x256 seamless asphalt normal map (coarse aggregate, tire-wear lanes, subtle tar crack). */
export function getAsphaltNormalMap(): THREE.CanvasTexture {
  if (cachedAsphaltNormalTex) return cachedAsphaltNormalTex;
  if (typeof document === 'undefined') {
    cachedAsphaltNormalTex = createFallbackDataTexture();
    return cachedAsphaltNormalTex;
  }

  const h = new Float32Array(TEX_SIZE * TEX_SIZE);
  for (let y = 0; y < TEX_SIZE; y++) {
    const v = y / TEX_SIZE;
    for (let x = 0; x < TEX_SIZE; x++) {
      const u = x / TEX_SIZE;
      const agg =
        seamlessValueNoise(u, v, 32, 11) * 0.45 +
        seamlessValueNoise(u, v, 64, 29) * 0.35 +
        hash2D(x, y, TEX_SIZE, 7) * 0.2;
      // Subtle longitudinal compacted tire grooves
      const laneGroove = -Math.pow(Math.sin(u * Math.PI * 2.0), 4.0) * 0.14;
      // Faint winding tar-crack seam
      const crackWave = Math.sin(v * Math.PI * 4.0 + Math.cos(u * Math.PI * 2.0) * 1.4) * 0.04;
      const crackDist = Math.abs(u - (0.5 + crackWave));
      const crack = crackDist < 0.008 ? -0.22 * (1.0 - crackDist / 0.008) : 0;
      h[y * TEX_SIZE + x] = agg + laneGroove + crack;
    }
  }

  cachedAsphaltNormalTex = heightfieldToNormalTexture(h, TEX_SIZE, 2.2);
  return cachedAsphaltNormalTex;
}

/** 256x256 seamless asphalt roughness map (smooth tire lanes/basins 0.25-0.42 vs porous aggregate 0.72-0.92). */
export function getAsphaltRoughnessMap(): THREE.CanvasTexture {
  if (cachedAsphaltRoughnessTex) return cachedAsphaltRoughnessTex;
  if (typeof document === 'undefined') {
    cachedAsphaltRoughnessTex = createFallbackDataTexture();
    return cachedAsphaltRoughnessTex;
  }

  const canvas = document.createElement('canvas');
  canvas.width = TEX_SIZE;
  canvas.height = TEX_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cachedAsphaltRoughnessTex = createFallbackDataTexture();
    return cachedAsphaltRoughnessTex;
  }

  const img = ctx.createImageData(TEX_SIZE, TEX_SIZE);
  const data = img.data;
  for (let y = 0; y < TEX_SIZE; y++) {
    const v = y / TEX_SIZE;
    for (let x = 0; x < TEX_SIZE; x++) {
      const u = x / TEX_SIZE;
      const macro = seamlessValueNoise(u, v, 4, 41) * 0.6 + seamlessValueNoise(u, v, 8, 59) * 0.4;
      const micro = seamlessValueNoise(u, v, 32, 73) * 0.6 + hash2D(x, y, TEX_SIZE, 19) * 0.4;
      const laneSmooth = Math.pow(Math.sin(u * Math.PI * 2.0), 2.0);
      // Lower roughness in compacted wheel tracks & micro-basins
      const roughBase = 0.76 + micro * 0.16 - laneSmooth * 0.24 - Math.max(0, 0.46 - macro) * 0.68;
      const rVal = Math.max(0.25, Math.min(0.94, roughBase));
      const byte = Math.round(rVal * 255);
      const idx = (y * TEX_SIZE + x) * 4;
      data[idx] = byte;
      data[idx + 1] = byte;
      data[idx + 2] = byte;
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
  cachedAsphaltRoughnessTex = tex;
  return tex;
}

/** 256x256 seamless masonry/concrete micro-relief tangent normal map for walls, slabs, and roofs. */
export function getArchitecturalNormalMap(): THREE.CanvasTexture {
  if (cachedArchNormalTex) return cachedArchNormalTex;
  if (typeof document === 'undefined') {
    cachedArchNormalTex = createFallbackDataTexture();
    return cachedArchNormalTex;
  }

  const h = new Float32Array(TEX_SIZE * TEX_SIZE);
  for (let y = 0; y < TEX_SIZE; y++) {
    const v = y / TEX_SIZE;
    for (let x = 0; x < TEX_SIZE; x++) {
      const u = x / TEX_SIZE;
      const plaster =
        seamlessValueNoise(u, v, 8, 101) * 0.42 +
        seamlessValueNoise(u, v, 24, 113) * 0.36 +
        hash2D(x, y, TEX_SIZE, 131) * 0.22;
      // Subtle panel/course seam lines
      const seamY = (y % 64) < 2 ? -0.18 : 0;
      const seamX = (x % 128) < 2 ? -0.12 : 0;
      h[y * TEX_SIZE + x] = plaster + seamY + seamX;
    }
  }

  cachedArchNormalTex = heightfieldToNormalTexture(h, TEX_SIZE, 1.5);
  return cachedArchNormalTex;
}

/** 256x256 seamless FIA kerb rumble-rib + concrete grain tangent normal map for Suzuka kerbs. */
export function getKerbNormalMap(): THREE.CanvasTexture {
  if (cachedKerbNormalTex) return cachedKerbNormalTex;
  if (typeof document === 'undefined') {
    cachedKerbNormalTex = createFallbackDataTexture();
    return cachedKerbNormalTex;
  }

  const h = new Float32Array(TEX_SIZE * TEX_SIZE);
  for (let y = 0; y < TEX_SIZE; y++) {
    const v = y / TEX_SIZE;
    const rib = Math.sin(v * Math.PI * 6.0) * 0.36;
    const blockJoint = y < 10 || y > 246 ? -0.45 : 0;
    for (let x = 0; x < TEX_SIZE; x++) {
      const u = x / TEX_SIZE;
      const grain = seamlessValueNoise(u, v, 32, 151) * 0.22 + hash2D(x, y, TEX_SIZE, 173) * 0.1;
      const lip = u > 0.1 && u < 0.18 ? 0.14 : 0;
      h[y * TEX_SIZE + x] = 0.5 + rib + blockJoint + grain + lip;
    }
  }

  cachedKerbNormalTex = heightfieldToNormalTexture(h, TEX_SIZE, 2.8);
  return cachedKerbNormalTex;
}

/** 256x256 seamless multi-frequency water ripple normal map for lakes & ponds. */
export function getWaterRippleNormalMap(): THREE.CanvasTexture {
  if (cachedWaterNormalTex) return cachedWaterNormalTex;
  if (typeof document === 'undefined') {
    cachedWaterNormalTex = createFallbackDataTexture();
    return cachedWaterNormalTex;
  }

  const h = new Float32Array(TEX_SIZE * TEX_SIZE);
  for (let y = 0; y < TEX_SIZE; y++) {
    const v = y / TEX_SIZE;
    for (let x = 0; x < TEX_SIZE; x++) {
      const u = x / TEX_SIZE;
      const w1 = Math.sin((u * 4.0 + v * 2.0) * Math.PI * 2.0) * 0.22;
      const w2 = Math.cos((u * 3.0 - v * 5.0) * Math.PI * 2.0) * 0.18;
      const w3 = seamlessValueNoise(u, v, 16, 211) * 0.4 + seamlessValueNoise(u, v, 32, 227) * 0.2;
      h[y * TEX_SIZE + x] = 0.5 + w1 + w2 + w3;
    }
  }

  cachedWaterNormalTex = heightfieldToNormalTexture(h, TEX_SIZE, 1.9, 3, 3);
  return cachedWaterNormalTex;
}

// ============================================================================
// ALL-TIER WORLD-SPACE WET PUDDLE + ANIMATED RAINDROP RIPPLE SHADER
// ============================================================================

export interface WetPuddleUniforms {
  uWetness: { value: number };
  uRainIntensity: { value: number };
  uTime: { value: number };
  uSkyTint: { value: THREE.Color };
}

export interface WetPuddleOptions {
  puddleScale?: number;
  maxPuddleCoverage?: number;
  fresnelStrength?: number;
}

export function createWetPuddleUniforms(): WetPuddleUniforms {
  return {
    uWetness: { value: 0.0 },
    uRainIntensity: { value: 0.0 },
    uTime: { value: 0.0 },
    uSkyTint: { value: new THREE.Color(0x94a3b8) },
  };
}

/**
 * Patches a `MeshStandardMaterial` with organic world-space wet puddle darkening,
 * roughness drop, grazing-angle Fresnel sky reflection, and animated raindrop ripples.
 * Always chains existing `onBeforeCompile` and `customProgramCacheKey` safely.
 */
export function patchWetPuddleMaterial(
  mat: THREE.MeshStandardMaterial,
  uniforms: WetPuddleUniforms,
  options?: WetPuddleOptions
): void {
  if (!mat || !mat.isMeshStandardMaterial) return;
  if (mat.userData?.__wetPuddlePatched) return;
  mat.userData = mat.userData || {};
  mat.userData.__wetPuddlePatched = true;

  const puddleScale = options?.puddleScale ?? 0.14;
  const maxCoverage = Math.max(0.1, Math.min(0.95, options?.maxPuddleCoverage ?? 0.72));
  const fresnelStrength = options?.fresnelStrength ?? 0.55;
  const lowThresh = (1.0 - maxCoverage) * 0.65;
  const highThresh = lowThresh + 0.24;

  const prevCompile = mat.onBeforeCompile;
  const prevCacheKey = mat.customProgramCacheKey?.bind(mat);

  mat.customProgramCacheKey = () => {
    const baseKey = prevCacheKey ? prevCacheKey() : '';
    return `${baseKey}|wetPuddle_${puddleScale.toFixed(2)}_${maxCoverage.toFixed(2)}_${fresnelStrength.toFixed(2)}`;
  };

  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) {
      prevCompile.call(mat, shader, renderer);
    }

    shader.uniforms.uWetness = uniforms.uWetness;
    shader.uniforms.uRainIntensity = uniforms.uRainIntensity;
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uSkyTint = uniforms.uSkyTint;

    // Vertex: pass world position safely (supports InstancedMesh and regular Mesh)
    if (!shader.vertexShader.includes('varying vec3 vPuddleWorldPos;')) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
varying vec3 vPuddleWorldPos;`
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vec4 wpPuddle = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  wpPuddle = instanceMatrix * wpPuddle;
#endif
wpPuddle = modelMatrix * wpPuddle;
vPuddleWorldPos = wpPuddle.xyz;`
      );
    }

    // Fragment: helper functions + uniforms
    if (!shader.fragmentShader.includes('uniform float uWetness;')) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>
uniform float uWetness;
uniform float uRainIntensity;
uniform float uTime;
uniform vec3 uSkyTint;
varying vec3 vPuddleWorldPos;

float puddleHash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float puddleNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = puddleHash21(i);
  float b = puddleHash21(i + vec2(1.0, 0.0));
  float c = puddleHash21(i + vec2(0.0, 1.0));
  float d = puddleHash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float puddleRainRipples(vec2 xz, float t) {
  vec2 cell = floor(xz);
  vec2 local = fract(xz) - 0.5;
  float h = puddleHash21(cell);
  float phase = fract(t * (0.95 + h * 0.55) + h * 17.3);
  vec2 jitter = (vec2(puddleHash21(cell + 3.1), puddleHash21(cell + 7.7)) - 0.5) * 0.42;
  float d = length(local - jitter);
  float ringR = phase * 0.46;
  float ring = exp(-pow((d - ringR) * 26.0, 2.0)) * (1.0 - phase) * smoothstep(0.0, 0.08, phase);
  return ring;
}`
      );
    }

    // Fragment: darken wet road & drop roughness inside puddles
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
float _puddleMask = 0.0;
if ( uWetness > 0.005 ) {
  vec2 _pUv = vPuddleWorldPos.xz * ${puddleScale.toFixed(4)};
  float _pn = puddleNoise( _pUv ) * 0.68 + puddleNoise( _pUv * 2.15 + vec2( 4.7, -2.3 ) ) * 0.32;
  _puddleMask = smoothstep( ${lowThresh.toFixed(3)}, ${highThresh.toFixed(3)}, _pn );
  float _wetAmt = uWetness * ( 0.40 + 0.60 * _puddleMask );
  diffuseColor.rgb *= mix( 1.0, 0.72, _wetAmt );
  roughnessFactor = mix( roughnessFactor, 0.05, uWetness * ( 0.35 + 0.65 * _puddleMask ) );
}`
    );

    // Fragment: grazing-angle Fresnel sky reflection + animated raindrop ripple shimmer
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
if ( uWetness > 0.005 ) {
  float _fres = pow( 1.0 - clamp( dot( normalize( normal ), normalize( vViewPosition ) ), 0.0, 1.0 ), 3.6 );
  float _rip = uRainIntensity > 0.01 ? puddleRainRipples( vPuddleWorldPos.xz * 0.55, uTime ) * uRainIntensity : 0.0;
  reflectedLight.directSpecular += uSkyTint * ( _fres * ${fresnelStrength.toFixed(3)} * uWetness * ( 0.28 + 0.72 * _puddleMask ) + _rip * 0.18 * ( 0.35 + 0.65 * _puddleMask ) );
}`
    );
  };

  mat.needsUpdate = true;
}
