/**
 * ============================================================================
 * Shared Zero-Draw-Call Volumetric Height Fog & Mie Sun-Scattering Utility
 * ============================================================================
 * Works on ALL classroom hardware tiers (Intel Dynabooks, iPads, Desktops)
 * with 0 extra draw calls by chaining onto `#include <fog_fragment>`.
 * Always chains existing `onBeforeCompile` and `customProgramCacheKey` safely.
 * ============================================================================
 */

import * as THREE from 'three';

export interface VolumetricFogUniforms {
  uVFogColor: { value: THREE.Color };
  uVFogSunColor: { value: THREE.Color };
  uVFogSunDir: { value: THREE.Vector3 };
  uVFogDensity: { value: number };
  uVFogHeightFalloff: { value: number };
  uVFogBaseHeight: { value: number };
  uVFogScatterStrength: { value: number };
  uVFogMaxFactor: { value: number };
  uVFogTime: { value: number };
  uVFogEnabled: { value: number };
}

export interface VolumetricFogOverrides {
  fogColor?: THREE.ColorRepresentation;
  sunColor?: THREE.ColorRepresentation;
  sunDir?: THREE.Vector3;
  density?: number;
  heightFalloff?: number;
  baseHeight?: number;
  scatterStrength?: number;
  maxFactor?: number;
  enabled?: boolean;
}

export function createVolumetricFogUniforms(
  overrides?: VolumetricFogOverrides
): VolumetricFogUniforms {
  return {
    uVFogColor: { value: new THREE.Color(overrides?.fogColor ?? 0xbae6fd) },
    uVFogSunColor: { value: new THREE.Color(overrides?.sunColor ?? 0xfff7ed) },
    uVFogSunDir: {
      value: (overrides?.sunDir ? overrides.sunDir.clone() : new THREE.Vector3(0.4, 0.7, 0.3)).normalize(),
    },
    uVFogDensity: { value: overrides?.density ?? 0.0022 },
    uVFogHeightFalloff: { value: overrides?.heightFalloff ?? 0.028 },
    uVFogBaseHeight: { value: overrides?.baseHeight ?? 0.0 },
    uVFogScatterStrength: { value: overrides?.scatterStrength ?? 0.42 },
    uVFogMaxFactor: { value: overrides?.maxFactor ?? 0.88 },
    uVFogTime: { value: 0.0 },
    uVFogEnabled: { value: overrides?.enabled === false ? 0.0 : 1.0 },
  };
}

export interface SyncVolumetricFogParams {
  fogHex: number;
  sunColorHex: number;
  sunDir: readonly [number, number, number] | THREE.Vector3;
  density: number;
  baseHeight?: number;
  heightFalloff?: number;
  scatterStrength?: number;
  maxFactor?: number;
}

/** Pure helper updating shared volumetric fog uniforms without per-frame allocations. */
export function syncVolumetricFogUniforms(
  uniforms: VolumetricFogUniforms,
  params: SyncVolumetricFogParams
): void {
  uniforms.uVFogColor.value.setHex(params.fogHex);
  uniforms.uVFogSunColor.value.setHex(params.sunColorHex);
  if (params.sunDir instanceof THREE.Vector3) {
    uniforms.uVFogSunDir.value.copy(params.sunDir);
  } else {
    uniforms.uVFogSunDir.value.set(params.sunDir[0], params.sunDir[1], params.sunDir[2]);
  }
  if (uniforms.uVFogSunDir.value.lengthSq() > 1e-6) {
    uniforms.uVFogSunDir.value.normalize();
  } else {
    uniforms.uVFogSunDir.value.set(0, 1, 0);
  }
  uniforms.uVFogDensity.value = Math.max(0, params.density);
  if (params.baseHeight !== undefined) {
    uniforms.uVFogBaseHeight.value = params.baseHeight;
  }
  if (params.heightFalloff !== undefined) {
    uniforms.uVFogHeightFalloff.value = Math.max(0, params.heightFalloff);
  }
  if (params.scatterStrength !== undefined) {
    uniforms.uVFogScatterStrength.value = Math.max(0, Math.min(1.5, params.scatterStrength));
  }
  if (params.maxFactor !== undefined) {
    uniforms.uVFogMaxFactor.value = Math.max(0, Math.min(1.0, params.maxFactor));
  }
}

/**
 * Patches a standard/lambert/phong/basic/physical material with exponential
 * height-layered mist & Mie sun-inscattering. Idempotent and chains cleanly
 * onto any existing `onBeforeCompile` / `customProgramCacheKey`.
 */
export function patchMaterialVolumetricFog(
  mat: THREE.Material | null | undefined,
  uniforms: VolumetricFogUniforms
): void {
  if (!mat) return;
  const anyMat = mat as THREE.Material & {
    fog?: boolean;
    isShaderMaterial?: boolean;
    isRawShaderMaterial?: boolean;
    isSpriteMaterial?: boolean;
    isLineBasicMaterial?: boolean;
    isPointsMaterial?: boolean;
  };
  if (anyMat.fog === false) return;
  if (
    anyMat.isShaderMaterial ||
    anyMat.isRawShaderMaterial ||
    anyMat.isSpriteMaterial ||
    anyMat.isPointsMaterial
  ) {
    return;
  }
  if (mat.userData?.__volFogPatched) return;
  mat.userData = mat.userData || {};
  mat.userData.__volFogPatched = true;

  const prevCompile = mat.onBeforeCompile;
  const prevCacheKey = mat.customProgramCacheKey?.bind(mat);

  mat.customProgramCacheKey = () => {
    const baseKey = prevCacheKey ? prevCacheKey() : '';
    return `${baseKey}|classroomVolFog_v1`;
  };

  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) {
      prevCompile.call(mat, shader, renderer);
    }

    shader.uniforms.uVFogColor = uniforms.uVFogColor;
    shader.uniforms.uVFogSunColor = uniforms.uVFogSunColor;
    shader.uniforms.uVFogSunDir = uniforms.uVFogSunDir;
    shader.uniforms.uVFogDensity = uniforms.uVFogDensity;
    shader.uniforms.uVFogHeightFalloff = uniforms.uVFogHeightFalloff;
    shader.uniforms.uVFogBaseHeight = uniforms.uVFogBaseHeight;
    shader.uniforms.uVFogScatterStrength = uniforms.uVFogScatterStrength;
    shader.uniforms.uVFogMaxFactor = uniforms.uVFogMaxFactor;
    shader.uniforms.uVFogTime = uniforms.uVFogTime;
    shader.uniforms.uVFogEnabled = uniforms.uVFogEnabled;

    if (!shader.vertexShader.includes('varying vec3 vVFogWorldPos;')) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
varying vec3 vVFogWorldPos;`
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vec4 wpVFog = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  wpVFog = instanceMatrix * wpVFog;
#endif
wpVFog = modelMatrix * wpVFog;
vVFogWorldPos = wpVFog.xyz;`
      );
    }

    if (!shader.fragmentShader.includes('uniform vec3 uVFogColor;')) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>
uniform vec3 uVFogColor;
uniform vec3 uVFogSunColor;
uniform vec3 uVFogSunDir;
uniform float uVFogDensity;
uniform float uVFogHeightFalloff;
uniform float uVFogBaseHeight;
uniform float uVFogScatterStrength;
uniform float uVFogMaxFactor;
uniform float uVFogTime;
uniform float uVFogEnabled;
varying vec3 vVFogWorldPos;`
      );
    }

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <fog_fragment>',
      `#ifdef USE_FOG
  if ( uVFogEnabled > 0.5 ) {
    vec3 vfVec = vVFogWorldPos - cameraPosition;
    float vfDist = length( vfVec );
    vec3 vfDir = vfVec / max( vfDist, 0.0001 );
    float camH = max( 0.0, cameraPosition.y - uVFogBaseHeight );
    float fragH = max( 0.0, vVFogWorldPos.y - uVFogBaseHeight );
    float avgH = 0.5 * ( camH + fragH );
    float heightFactor = exp( -avgH * uVFogHeightFalloff );
    float mistWave = 0.92 + 0.08 * sin( vVFogWorldPos.x * 0.025 + uVFogTime * 0.22 ) * cos( vVFogWorldPos.z * 0.025 - uVFogTime * 0.17 );
    float optDepth = vfDist * uVFogDensity * mix( 0.28, 1.15, heightFactor ) * mistWave;
    float vfFactor = clamp( 1.0 - exp( -optDepth * optDepth * 0.45 - optDepth * 0.72 ), 0.0, uVFogMaxFactor );
    float sunCos = max( dot( vfDir, normalize( uVFogSunDir ) ), 0.0 );
    float mie = ( pow( sunCos, 6.0 ) * 0.65 + pow( sunCos, 2.0 ) * 0.22 ) * uVFogScatterStrength;
    vec3 scatterCol = mix( uVFogColor, uVFogSunColor, clamp( mie, 0.0, 0.85 ) );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, scatterCol, vfFactor );
  } else {
    #include <fog_fragment>
  }
#endif`
    );
  };

  mat.needsUpdate = true;
}

/** Traverses an Object3D and patches all eligible materials with volumetric height fog. */
export function applyVolumetricFogToObject3D(
  root: THREE.Object3D,
  uniforms: VolumetricFogUniforms
): void {
  const seen = new Set<THREE.Material>();
  root.traverse((obj) => {
    const anyObj = obj as unknown as { material?: THREE.Material | THREE.Material[] };
    if (!anyObj.material) return;
    const mats = Array.isArray(anyObj.material) ? anyObj.material : [anyObj.material];
    for (let i = 0; i < mats.length; i++) {
      const m = mats[i];
      if (!m || seen.has(m)) continue;
      seen.add(m);
      patchMaterialVolumetricFog(m, uniforms);
    }
  });
}
