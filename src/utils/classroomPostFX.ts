/**
 * ============================================================================
 * Automatic Hardware-Tiered Post-FX Pipeline (HDR Bloom + Rain Color Grading)
 * ============================================================================
 * - HIGH_PERFORMANCE (non-student desktop): HalfFloat MSAA EffectComposer ->
 *   half-res UnrealBloomPass (threshold >= 1.08 so text/cards never bloom!) ->
 *   OutputPass (exact Three.js toneMapping/SRGB) -> ColorGrade ShaderPass.
 * - BALANCED (non-student mid-tier / modern iPad host): same without MSAA,
 *   protected by an automatic DRS watchdog (>21.5ms for 2.5s degrades cleanly
 *   to direct `renderer.render()` with zero pop).
 * - LOW_POWER / Software GL / Student views: zero-overhead pass-through.
 * ============================================================================
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import type { ClassroomGpuProfile } from './classroom3d';

export interface ClassroomPostFXMood {
  rainGrade: number;      // 0..1 (cool teal-slate storm shadows + wet contrast)
  warmth: number;         // -1 (cool night) .. 0 (neutral day) .. +1 (golden sunset/sunrise)
  saturation: number;     // ~0.92..1.14
  contrast: number;       // ~1.00..1.10
  vignette: number;       // ~0.08..0.22
  lightningFlash: number; // 0..0.42
  bloomStrength: number;  // base 0.24..0.52
}

export interface PostFXTierConfig {
  enableComposer: boolean;
  enableBloom: boolean;
  bloomScale: number;
  msaaSamples: number;
}

export function resolvePostFXTierConfig(
  gpuProfile: ClassroomGpuProfile,
  isStudentView: boolean
): PostFXTierConfig {
  if (gpuProfile.isLowPower || gpuProfile.isSoftware || isStudentView) {
    return {
      enableComposer: false,
      enableBloom: false,
      bloomScale: 0.5,
      msaaSamples: 0,
    };
  }
  if (gpuProfile.tier === 'HIGH_PERFORMANCE') {
    return {
      enableComposer: true,
      enableBloom: true,
      bloomScale: 0.5,
      msaaSamples: 4,
    };
  }
  // BALANCED non-student host view
  return {
    enableComposer: true,
    enableBloom: true,
    bloomScale: 0.5,
    msaaSamples: 0,
  };
}

export function computeMoodFromWeather(params: {
  timeKind: 'MORNING' | 'DAY' | 'SUNSET' | 'NIGHT';
  precipitation: 'NONE' | 'CLEAR' | 'LIGHT_RAIN' | 'HEAVY_RAIN' | 'LIGHT_SNOW' | 'HEAVY_SNOW' | 'SAKURA';
  nightLightFactor?: number;
  lightningFlash?: number;
}): ClassroomPostFXMood {
  const isHeavyRain = params.precipitation === 'HEAVY_RAIN';
  const isLightRain = params.precipitation === 'LIGHT_RAIN';
  const isRain = isHeavyRain || isLightRain;
  const isHeavySnow = params.precipitation === 'HEAVY_SNOW';
  const isSakura = params.precipitation === 'SAKURA';
  const nightF = Math.max(
    0,
    Math.min(1, params.nightLightFactor ?? (params.timeKind === 'NIGHT' ? 1.0 : params.timeKind === 'SUNSET' ? 0.55 : params.timeKind === 'MORNING' ? 0.15 : 0.0))
  );

  let rainGrade = isHeavyRain ? 0.92 : isLightRain ? 0.52 : 0.0;
  let warmth =
    params.timeKind === 'SUNSET'
      ? 0.58
      : params.timeKind === 'MORNING'
      ? 0.34
      : params.timeKind === 'NIGHT'
      ? -0.45
      : 0.0;
  if (isRain) {
    warmth *= 1.0 - rainGrade * 0.55;
  } else if (isHeavySnow) {
    warmth -= 0.18;
  } else if (isSakura) {
    warmth += 0.14;
  }

  let saturation = 1.04;
  if (isHeavyRain) saturation = 0.92;
  else if (isLightRain) saturation = 0.97;
  else if (params.timeKind === 'SUNSET') saturation = 1.10;
  else if (isHeavySnow) saturation = 0.94;
  else if (isSakura) saturation = 1.08;

  const contrast = isHeavyRain ? 1.07 : isLightRain ? 1.05 : params.timeKind === 'NIGHT' ? 1.05 : 1.03;
  const vignette = isHeavyRain ? 0.19 : isLightRain ? 0.14 : nightF > 0.4 ? 0.16 : 0.09;
  const lightningFlash = Math.max(0, Math.min(0.42, params.lightningFlash ?? 0));
  const bloomStrength = Math.max(
    0.24,
    Math.min(0.52, 0.26 + nightF * 0.16 + (isHeavyRain ? 0.08 : isLightRain ? 0.04 : 0))
  );

  return {
    rainGrade,
    warmth: Math.max(-1, Math.min(1, warmth)),
    saturation,
    contrast,
    vignette,
    lightningFlash,
    bloomStrength,
  };
}

const ClassroomColorGradeShader = {
  name: 'ClassroomColorGradeShader',
  uniforms: {
    tDiffuse: { value: null },
    uRainGrade: { value: 0.0 },
    uWarmth: { value: 0.0 },
    uSaturation: { value: 1.04 },
    uContrast: { value: 1.03 },
    uVignette: { value: 0.09 },
    uLightningFlash: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uRainGrade;
    uniform float uWarmth;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uVignette;
    uniform float uLightningFlash;
    varying vec2 vUv;

    void main() {
      vec4 texel = texture2D( tDiffuse, vUv );
      vec3 col = texel.rgb;

      // 1. Subtle S-curve contrast around display mid-grey
      col = ( col - 0.5 ) * uContrast + 0.5;

      // 2. Luminance-preserving saturation
      float luma = dot( col, vec3( 0.2126, 0.7152, 0.0722 ) );
      col = mix( vec3( luma ), col, uSaturation );

      // 3. Rain atmosphere split-toning (cool teal-slate shadows, crisp cyan sheen)
      if ( uRainGrade > 0.005 ) {
        float shadowMask = 1.0 - smoothstep( 0.05, 0.65, luma );
        vec3 rainShadow = vec3( 0.88, 0.96, 1.09 );
        vec3 rainHigh = vec3( 0.95, 0.99, 1.05 );
        col *= mix( vec3( 1.0 ), mix( rainHigh, rainShadow, shadowMask ), uRainGrade * 0.58 );
      }

      // 4. Time-of-day split warmth (golden sunset/sunrise vs cool midnight)
      if ( abs( uWarmth ) > 0.005 ) {
        float highMask = smoothstep( 0.25, 0.85, luma );
        if ( uWarmth > 0.0 ) {
          col *= mix( vec3( 1.0 ), mix( vec3( 0.98, 0.94, 1.02 ), vec3( 1.08, 1.01, 0.90 ), highMask ), uWarmth * 0.55 );
        } else {
          col *= mix( vec3( 1.0 ), vec3( 0.88, 0.94, 1.08 ), ( -uWarmth ) * 0.45 * ( 1.0 - highMask * 0.55 ) );
        }
      }

      // 5. Gentle distant thunderstorm ambient lift
      if ( uLightningFlash > 0.002 ) {
        col += vec3( 0.82, 0.90, 1.0 ) * ( uLightningFlash * 0.14 );
      }

      // 6. Subtle radial edge vignette (preserves center 8m classroom readability)
      if ( uVignette > 0.002 ) {
        vec2 centered = vUv - vec2( 0.5 );
        float distSq = dot( centered, centered );
        float vig = 1.0 - smoothstep( 0.18, 0.72, distSq ) * uVignette;
        col *= vig;
      }

      gl_FragColor = vec4( clamp( col, 0.0, 1.0 ), texel.a );
    }
  `,
};

export interface ClassroomPostFXOptions {
  isStudentView?: boolean;
  bloomThreshold?: number;
  bloomRadius?: number;
  bloomStrength?: number;
  onDegrade?: () => void;
}

export interface ClassroomPostFXHandle {
  isActive: boolean;
  isDegraded: () => boolean;
  setMood: (mood: Partial<ClassroomPostFXMood>) => void;
  setSize: (width: number, height: number, pixelRatio?: number) => void;
  trackFrame: (rawDeltaSeconds: number) => void;
  render: (overrideCamera?: THREE.Camera) => void;
  dispose: () => void;
}

export function createClassroomPostFX(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  gpuProfile: ClassroomGpuProfile,
  options?: ClassroomPostFXOptions
): ClassroomPostFXHandle {
  const tier = resolvePostFXTierConfig(gpuProfile, !!options?.isStudentView);

  if (!tier.enableComposer) {
    return {
      isActive: false,
      isDegraded: () => false,
      setMood: () => {},
      setSize: () => {},
      trackFrame: () => {},
      render: (overrideCamera?: THREE.Camera) => {
        renderer.render(scene, overrideCamera ?? camera);
      },
      dispose: () => {},
    };
  }

  const sizeVec = new THREE.Vector2();
  renderer.getSize(sizeVec);
  const initW = Math.max(1, Math.floor(sizeVec.x || 960));
  const initH = Math.max(1, Math.floor(sizeVec.y || 540));
  const initPr = renderer.getPixelRatio() || 1;
  const isWebGL2 = renderer.capabilities?.isWebGL2 === true;

  const renderTarget = new THREE.WebGLRenderTarget(initW, initH, {
    type: THREE.HalfFloatType,
    samples: isWebGL2 ? tier.msaaSamples : 0,
  });

  const composer = new EffectComposer(renderer, renderTarget);
  composer.setPixelRatio(initPr);
  composer.setSize(initW, initH);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomThreshold = options?.bloomThreshold ?? 1.08;
  const bloomRadius = options?.bloomRadius ?? 0.44;
  const bloomStrength = options?.bloomStrength ?? 0.34;
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(
      Math.max(1, Math.floor(initW * tier.bloomScale)),
      Math.max(1, Math.floor(initH * tier.bloomScale))
    ),
    bloomStrength,
    bloomRadius,
    bloomThreshold
  );
  composer.addPass(bloomPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  const gradePass = new ShaderPass(ClassroomColorGradeShader);
  composer.addPass(gradePass);

  let degraded = false;
  let rollingFrameMs = 16.6;
  let slowAccumSec = 0;

  return {
    isActive: true,
    isDegraded: () => degraded,
    setMood: (mood: Partial<ClassroomPostFXMood>) => {
      if (mood.rainGrade !== undefined) {
        gradePass.uniforms.uRainGrade.value = mood.rainGrade;
      }
      if (mood.warmth !== undefined) {
        gradePass.uniforms.uWarmth.value = mood.warmth;
      }
      if (mood.saturation !== undefined) {
        gradePass.uniforms.uSaturation.value = mood.saturation;
      }
      if (mood.contrast !== undefined) {
        gradePass.uniforms.uContrast.value = mood.contrast;
      }
      if (mood.vignette !== undefined) {
        gradePass.uniforms.uVignette.value = mood.vignette;
      }
      if (mood.lightningFlash !== undefined) {
        gradePass.uniforms.uLightningFlash.value = mood.lightningFlash;
      }
      if (mood.bloomStrength !== undefined) {
        bloomPass.strength = mood.bloomStrength;
      }
    },
    setSize: (width: number, height: number, pixelRatio?: number) => {
      if (width <= 0 || height <= 0) return;
      const pr = pixelRatio ?? renderer.getPixelRatio() ?? 1;
      composer.setPixelRatio(pr);
      composer.setSize(width, height);
      bloomPass.resolution.set(
        Math.max(1, Math.floor(width * tier.bloomScale)),
        Math.max(1, Math.floor(height * tier.bloomScale))
      );
    },
    trackFrame: (rawDeltaSeconds: number) => {
      if (degraded || gpuProfile.isSoftware) return;
      const frameMs = rawDeltaSeconds * 1000;
      if (frameMs <= 0 || frameMs >= 250) return;
      rollingFrameMs = rollingFrameMs * 0.92 + frameMs * 0.08;
      if (rollingFrameMs > 21.5) {
        slowAccumSec += rawDeltaSeconds;
        if (slowAccumSec >= 2.5) {
          degraded = true;
          options?.onDegrade?.();
        }
      } else {
        slowAccumSec = Math.max(0, slowAccumSec - rawDeltaSeconds * 0.5);
      }
    },
    render: (overrideCamera?: THREE.Camera) => {
      if (overrideCamera || degraded) {
        renderer.render(scene, overrideCamera ?? camera);
        return;
      }
      composer.render();
    },
    dispose: () => {
      bloomPass.dispose();
      outputPass.dispose();
      gradePass.dispose();
      renderTarget.dispose();
      composer.dispose();
    },
  };
}
