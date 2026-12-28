import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import type { ClassroomGpuProfile } from './classroom3d';
import {
  resolvePostFXTierConfig,
  computeMoodFromWeather,
} from './classroomPostFX';
import { shouldEnablePlanarReflector } from './classroomPlanarReflector';
import {
  createVolumetricFogUniforms,
  syncVolumetricFogUniforms,
  patchMaterialVolumetricFog,
} from './classroomVolumetricFog';
import {
  getAsphaltNormalMap,
  getAsphaltRoughnessMap,
  getArchitecturalNormalMap,
  getKerbNormalMap,
  getWaterRippleNormalMap,
  createWetPuddleUniforms,
  patchWetPuddleMaterial,
} from './classroomPbrTextures';

function makeProfile(overrides: Partial<ClassroomGpuProfile>): ClassroomGpuProfile {
  return {
    tier: 'BALANCED',
    rendererString: 'MockGPU',
    isSoftware: false,
    isMobileOrTablet: false,
    isIpad: false,
    isModernIpad: false,
    isIntegratedIntel: false,
    isLowPower: false,
    enableDynamicShadows: false,
    shadowMapRes: 512,
    targetPixelRatio: 1.25,
    antialias: true,
    ...overrides,
  };
}

test('resolvePostFXTierConfig and shouldEnablePlanarReflector gate hardware tiers cleanly', () => {
  const low = makeProfile({ tier: 'LOW_POWER', isLowPower: true, isIntegratedIntel: true });
  const bal = makeProfile({ tier: 'BALANCED' });
  const high = makeProfile({ tier: 'HIGH_PERFORMANCE', enableDynamicShadows: true, shadowMapRes: 1024 });
  const sw = makeProfile({ tier: 'HIGH_PERFORMANCE', isSoftware: true });
  const tablet = makeProfile({ tier: 'HIGH_PERFORMANCE', isMobileOrTablet: true, isIpad: true });

  // LOW_POWER: no composer, no planar reflector
  assert.deepEqual(resolvePostFXTierConfig(low, false), {
    enableComposer: false,
    enableBloom: false,
    bloomScale: 0.5,
    msaaSamples: 0,
  });
  assert.equal(shouldEnablePlanarReflector(low, false), false);

  // BALANCED host: composer + bloom without MSAA, no planar reflector
  assert.deepEqual(resolvePostFXTierConfig(bal, false), {
    enableComposer: true,
    enableBloom: true,
    bloomScale: 0.5,
    msaaSamples: 0,
  });
  assert.equal(shouldEnablePlanarReflector(bal, false), false);

  // HIGH_PERFORMANCE desktop host: full MSAA composer + planar reflector
  assert.deepEqual(resolvePostFXTierConfig(high, false), {
    enableComposer: true,
    enableBloom: true,
    bloomScale: 0.5,
    msaaSamples: 4,
  });
  assert.equal(shouldEnablePlanarReflector(high, false), true);

  // Student view, software GL, and mobile/tablet always disable heavy passes
  assert.equal(resolvePostFXTierConfig(high, true).enableComposer, false);
  assert.equal(shouldEnablePlanarReflector(high, true), false);
  assert.equal(resolvePostFXTierConfig(sw, false).enableComposer, false);
  assert.equal(shouldEnablePlanarReflector(sw, false), false);
  assert.equal(shouldEnablePlanarReflector(tablet, false), false);
});

test('computeMoodFromWeather returns safe bounded grading & bloom moods across weather/time presets', () => {
  const dayClear = computeMoodFromWeather({ timeKind: 'DAY', precipitation: 'CLEAR' });
  assert.equal(dayClear.rainGrade, 0);
  assert.equal(dayClear.warmth, 0);
  assert.ok(dayClear.bloomStrength >= 0.24 && dayClear.bloomStrength <= 0.52);

  const dayHeavyRain = computeMoodFromWeather({
    timeKind: 'DAY',
    precipitation: 'HEAVY_RAIN',
    lightningFlash: 0.9, // intentionally above clamp limit
  });
  assert.ok(dayHeavyRain.rainGrade > 0.85);
  assert.ok(dayHeavyRain.contrast > dayClear.contrast);
  assert.ok(dayHeavyRain.saturation < dayClear.saturation);
  assert.ok(dayHeavyRain.vignette > dayClear.vignette);
  assert.equal(dayHeavyRain.lightningFlash, 0.42);
  assert.ok(dayHeavyRain.bloomStrength > dayClear.bloomStrength);

  const sunset = computeMoodFromWeather({ timeKind: 'SUNSET', precipitation: 'NONE' });
  assert.ok(sunset.warmth > 0.4);
  assert.ok(sunset.saturation > dayClear.saturation);

  const nightRain = computeMoodFromWeather({ timeKind: 'NIGHT', precipitation: 'LIGHT_RAIN' });
  assert.ok(nightRain.warmth < 0);
  assert.ok(nightRain.rainGrade > 0.4);
  assert.ok(nightRain.bloomStrength > dayClear.bloomStrength);

  const sakura = computeMoodFromWeather({ timeKind: 'DAY', precipitation: 'SAKURA' });
  assert.ok(sakura.warmth > 0);
  assert.ok(sakura.saturation > dayClear.saturation);
});

test('syncVolumetricFogUniforms and createWetPuddleUniforms update and normalize accurately', () => {
  const fogU = createVolumetricFogUniforms();
  syncVolumetricFogUniforms(fogU, {
    fogHex: 0x334455,
    sunColorHex: 0xffeedd,
    sunDir: [3, 4, 0],
    density: 0.0042,
    heightFalloff: 0.025,
    baseHeight: 1.5,
    scatterStrength: 0.6,
    maxFactor: 0.8,
  });
  assert.equal(fogU.uVFogColor.value.getHex(), 0x334455);
  assert.equal(fogU.uVFogSunColor.value.getHex(), 0xffeedd);
  assert.ok(Math.abs(fogU.uVFogSunDir.value.length() - 1.0) < 1e-5);
  assert.ok(Math.abs(fogU.uVFogSunDir.value.x - 0.6) < 1e-5);
  assert.ok(Math.abs(fogU.uVFogSunDir.value.y - 0.8) < 1e-5);
  assert.equal(fogU.uVFogDensity.value, 0.0042);
  assert.equal(fogU.uVFogHeightFalloff.value, 0.025);
  assert.equal(fogU.uVFogBaseHeight.value, 1.5);
  assert.equal(fogU.uVFogScatterStrength.value, 0.6);
  assert.equal(fogU.uVFogMaxFactor.value, 0.8);

  const puddleU = createWetPuddleUniforms();
  assert.equal(puddleU.uWetness.value, 0);
  assert.equal(puddleU.uRainIntensity.value, 0);
  assert.equal(puddleU.uTime.value, 0);
  assert.ok(puddleU.uSkyTint.value instanceof THREE.Color);
});

test('procedural PBR texture getters are Node-safe and tagged as shared resources', () => {
  const maps = [
    getAsphaltNormalMap(),
    getAsphaltRoughnessMap(),
    getArchitecturalNormalMap(),
    getKerbNormalMap(),
    getWaterRippleNormalMap(),
  ];
  for (const tex of maps) {
    assert.ok(tex);
    assert.equal(tex.userData?.isSharedResource, true);
    assert.equal(tex.wrapS, THREE.RepeatWrapping);
    assert.equal(tex.wrapT, THREE.RepeatWrapping);
    assert.equal(tex.colorSpace, THREE.NoColorSpace);
  }
});

test('patchWetPuddleMaterial and patchMaterialVolumetricFog chain existing onBeforeCompile hooks idempotently', () => {
  const mat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.8 });
  let existingHookCalled = 0;
  mat.customProgramCacheKey = () => 'baseCustomKey';
  mat.onBeforeCompile = (shader) => {
    existingHookCalled++;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n// customHook'
    );
  };

  const puddleU = createWetPuddleUniforms();
  const fogU = createVolumetricFogUniforms();

  patchWetPuddleMaterial(mat, puddleU, { puddleScale: 0.16 });
  patchWetPuddleMaterial(mat, puddleU, { puddleScale: 0.16 }); // idempotent repeat
  patchMaterialVolumetricFog(mat, fogU);
  patchMaterialVolumetricFog(mat, fogU); // idempotent repeat

  const cacheKey = mat.customProgramCacheKey();
  assert.ok(cacheKey.includes('baseCustomKey'));
  assert.ok(cacheKey.includes('wetPuddle_'));
  assert.ok(cacheKey.includes('classroomVolFog_v1'));

  const mockShader = {
    uniforms: {} as Record<string, { value: unknown }>,
    vertexShader: '#include <common>\n#include <project_vertex>',
    fragmentShader:
      '#include <common>\n#include <roughnessmap_fragment>\n#include <lights_fragment_end>\n#include <emissivemap_fragment>\n#include <fog_fragment>',
  };

  mat.onBeforeCompile(mockShader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);

  assert.equal(existingHookCalled, 1);
  assert.ok(mockShader.fragmentShader.includes('// customHook'));
  assert.ok(mockShader.fragmentShader.includes('puddleNoise'));
  assert.ok(mockShader.fragmentShader.includes('uVFogHeightFalloff'));
  assert.equal(mockShader.uniforms.uWetness, puddleU.uWetness);
  assert.equal(mockShader.uniforms.uVFogColor, fogU.uVFogColor);
});
