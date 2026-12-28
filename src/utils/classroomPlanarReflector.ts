/**
 * ============================================================================
 * Tier-3 Planar Reflector Utility (Wet Streets & Lakes)
 * ============================================================================
 * Strictly gated to HIGH_PERFORMANCE non-student desktops (never runs on
 * Intel Dynabooks, mobile/iPads, or software GL). Automatically hides itself
 * when dry (`wetness <= 0.03`) so it costs 0 extra render passes in clear weather.
 * ============================================================================
 */

import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import type { ClassroomGpuProfile } from './classroom3d';

export function shouldEnablePlanarReflector(
  gpuProfile: ClassroomGpuProfile,
  isStudentView: boolean
): boolean {
  return (
    gpuProfile.tier === 'HIGH_PERFORMANCE' &&
    !isStudentView &&
    !gpuProfile.isSoftware &&
    !gpuProfile.isMobileOrTablet
  );
}

export interface ClassroomPlanarReflectorOptions {
  geometry: THREE.BufferGeometry;
  gpuProfile: ClassroomGpuProfile;
  isStudentView?: boolean;
  textureSize?: number;
  color?: number;
  maxOpacity?: number;
  puddleMasked?: boolean;
  puddleScale?: number;
  name?: string;
}

export interface ClassroomPlanarReflectorHandle {
  mesh: THREE.Object3D;
  setWetness: (wetness01: number, timeSec?: number) => void;
  setEnabled: (enabled: boolean) => void;
  dispose: () => void;
}

function createClassroomReflectorShader(puddleScale: number) {
  return {
    name: 'ClassroomPlanarReflectorShader',
    uniforms: {
      color: { value: null },
      tDiffuse: { value: null },
      textureMatrix: { value: null },
      uReflOpacity: { value: 0.0 },
      uTime: { value: 0.0 },
      uPuddleMasked: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      uniform mat4 textureMatrix;
      varying vec4 vUv;
      varying vec3 vReflWorldPos;

      #include <common>
      #include <logdepthbuf_pars_vertex>

      void main() {
        vUv = textureMatrix * vec4( position, 1.0 );
        vec4 wp = modelMatrix * vec4( position, 1.0 );
        vReflWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      uniform sampler2D tDiffuse;
      uniform float uReflOpacity;
      uniform float uTime;
      uniform float uPuddleMasked;
      varying vec4 vUv;
      varying vec3 vReflWorldPos;

      #include <logdepthbuf_pars_fragment>

      float reflHash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float reflNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(reflHash21(i), reflHash21(i + vec2(1.0, 0.0)), u.x),
          mix(reflHash21(i + vec2(0.0, 1.0)), reflHash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        #include <logdepthbuf_fragment>

        vec4 projUv = vUv;
        float alpha = uReflOpacity;

        if ( uPuddleMasked > 0.5 ) {
          // Organic world-space puddles on flat streets so lane markings stay crisp
          vec2 pUv = vReflWorldPos.xz * ${puddleScale.toFixed(4)};
          float n = reflNoise( pUv ) * 0.68 + reflNoise( pUv * 2.15 + vec2( 4.7, -2.3 ) ) * 0.32;
          float puddleMask = smoothstep( 0.36, 0.62, n );
          vec3 viewDir = normalize( cameraPosition - vReflWorldPos );
          float fresnel = mix( 0.38, 1.0, pow( 1.0 - clamp( viewDir.y, 0.0, 1.0 ), 2.6 ) );
          float ripple = sin( vReflWorldPos.x * 1.9 + uTime * 3.1 ) * cos( vReflWorldPos.z * 2.2 - uTime * 2.7 ) * 0.004;
          projUv.x += ripple * projUv.w;
          projUv.y += ripple * projUv.w;
          alpha *= puddleMask * fresnel;
          if ( alpha < 0.015 ) discard;
        } else {
          // Gentle water-ripple UV distortion for lakes/ponds
          float rx = sin( vReflWorldPos.x * 0.55 + uTime * 1.35 ) * cos( vReflWorldPos.z * 0.48 - uTime * 1.1 );
          float ry = cos( vReflWorldPos.x * 0.42 - uTime * 1.2 ) * sin( vReflWorldPos.z * 0.62 + uTime * 1.45 );
          projUv.x += rx * 0.018 * projUv.w;
          projUv.y += ry * 0.018 * projUv.w;
          vec3 viewDir = normalize( cameraPosition - vReflWorldPos );
          float fresnel = mix( 0.52, 1.0, pow( 1.0 - clamp( viewDir.y, 0.0, 1.0 ), 2.2 ) );
          alpha *= fresnel;
        }

        vec4 base = texture2DProj( tDiffuse, projUv );
        vec3 tinted = base.rgb * color;
        gl_FragColor = vec4( tinted, clamp( alpha, 0.0, 0.85 ) );

        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  };
}

export function createClassroomPlanarReflector(
  options: ClassroomPlanarReflectorOptions
): ClassroomPlanarReflectorHandle | null {
  if (!shouldEnablePlanarReflector(options.gpuProfile, !!options.isStudentView)) {
    options.geometry.dispose();
    return null;
  }

  const texSize = Math.min(512, Math.max(128, options.textureSize ?? 512));
  const maxOpacity = options.maxOpacity ?? (options.puddleMasked ? 0.34 : 0.48);
  const puddleScale = options.puddleScale ?? 0.16;

  const reflector = new Reflector(options.geometry, {
    clipBias: 0.004,
    textureWidth: texSize,
    textureHeight: texSize,
    color: options.color ?? 0x9fb4cc,
    multisample: 0,
    shader: createClassroomReflectorShader(puddleScale),
  });

  if (options.name) {
    reflector.name = options.name;
  }

  const mat = reflector.material as THREE.ShaderMaterial;
  mat.transparent = true;
  mat.depthWrite = false;
  mat.polygonOffset = true;
  mat.polygonOffsetFactor = -1;
  mat.polygonOffsetUnits = -1;
  mat.uniforms.uPuddleMasked.value = options.puddleMasked ? 1.0 : 0.0;
  mat.uniforms.uReflOpacity.value = 0.0;
  mat.uniforms.uTime.value = 0.0;
  reflector.visible = false;

  let userEnabled = true;
  let lastWetness = 0;

  return {
    mesh: reflector,
    setWetness: (wetness01: number, timeSec?: number) => {
      lastWetness = Math.max(0, Math.min(1, wetness01));
      mat.uniforms.uReflOpacity.value = lastWetness * maxOpacity;
      if (timeSec !== undefined) {
        mat.uniforms.uTime.value = timeSec;
      }
      reflector.visible = userEnabled && lastWetness > 0.03;
    },
    setEnabled: (enabled: boolean) => {
      userEnabled = enabled;
      reflector.visible = userEnabled && lastWetness > 0.03;
    },
    dispose: () => {
      reflector.dispose();
      options.geometry.dispose();
    },
  };
}
