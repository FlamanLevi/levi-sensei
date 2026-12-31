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
import {
  resolveGrassStyleForSeed,
  pickRandomGrassStyle,
  resolveGrassTierConfig,
  createGrassPlacementMaskTexture,
  createClassroomGrassField,
} from './classroomGrassField';
import {
  getTreeBarkAlbedoMap,
  getTreeBarkNormalMap,
  getTreeFoliageAlbedoMap,
  getTreeFoliageNormalMap,
  createTreeFoliageUniforms,
  patchTreeFoliageMaterial,
  buildSculptedTrunkGeometry,
  buildScallopedPineCanopyGeometry,
  buildOrganicLobeCanopyGeometry,
  buildDesertPalmTrunkGeometry,
  buildDesertPalmCanopyGeometry,
} from './classroomTreeFoliage';
import { buildTownGrassMask } from '../games/town_navigator/environmentScenery';
import { generateRandomTown } from '../games/town_navigator/townGenerator';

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

test('resolveGrassStyleForSeed and pickRandomGrassStyle distribute MANICURED and MEADOW cleanly', () => {
  assert.equal(pickRandomGrassStyle(() => 0.1), 'MANICURED');
  assert.equal(pickRandomGrassStyle(() => 0.9), 'MEADOW');

  let manicuredCount = 0;
  let meadowCount = 0;
  for (let s = 100000; s < 100050; s++) {
    const first = resolveGrassStyleForSeed(s);
    const second = resolveGrassStyleForSeed(s);
    assert.equal(first, second, `Seed ${s} must be deterministic`);
    if (first === 'MANICURED') manicuredCount++;
    else meadowCount++;
  }
  assert.ok(manicuredCount >= 10, `Expected varied MANICURED seeds, got ${manicuredCount}`);
  assert.ok(meadowCount >= 10, `Expected varied MEADOW seeds, got ${meadowCount}`);
});

test('resolveGrassTierConfig gates software student views and scales blade counts across classroom tiers', () => {
  const sw = makeProfile({ tier: 'LOW_POWER', isLowPower: true, isSoftware: true });
  const low = makeProfile({ tier: 'LOW_POWER', isLowPower: true, isIntegratedIntel: true });
  const bal = makeProfile({ tier: 'BALANCED' });
  const high = makeProfile({ tier: 'HIGH_PERFORMANCE', enableDynamicShadows: true, shadowMapRes: 1024 });

  assert.equal(resolveGrassTierConfig(sw, true).enabled, false);
  assert.equal(resolveGrassTierConfig(sw, true).bladeCount, 0);

  const lowStudent = resolveGrassTierConfig(low, true);
  const lowHost = resolveGrassTierConfig(low, false);
  const balHost = resolveGrassTierConfig(bal, false);
  const highHost = resolveGrassTierConfig(high, false);

  assert.equal(lowStudent.enabled, true);
  assert.equal(lowHost.enabled, true);
  assert.equal(balHost.enabled, true);
  assert.equal(highHost.enabled, true);
  assert.ok(highHost.bladeCount > balHost.bladeCount);
  assert.ok(balHost.bladeCount > lowHost.bladeCount);
  assert.ok(lowHost.bladeCount > lowStudent.bladeCount);
});

test('createGrassPlacementMaskTexture clamps <= 256 and encodes density and elevation accurately', () => {
  const bounds = { minX: -50, maxX: 50, minZ: -50, maxZ: 50, yMin: -0.5, yMax: 0.5 };
  const tex = createGrassPlacementMaskTexture(512, bounds, (wx, wz) => ({
    density: wx >= 0 && wz >= 0 ? 1.0 : 0.0,
    groundY: wx >= 0 ? 0.25 : -0.25,
  }));

  assert.equal(tex.image.width, 256);
  assert.equal(tex.image.height, 256);
  assert.equal(tex.flipY, false);

  const data = tex.image.data as Uint8Array;
  // Pixel near (+25, +25) -> ix=192, iz=192
  const idxPos = (192 * 256 + 192) * 4;
  assert.equal(data[idxPos], 255);
  assert.ok(Math.abs(data[idxPos + 1] - Math.round(0.75 * 255)) <= 1);

  // Pixel near (-25, -25) -> ix=64, iz=64
  const idxNeg = (64 * 256 + 64) * 4;
  assert.equal(data[idxNeg], 0);
  assert.ok(Math.abs(data[idxNeg + 1] - Math.round(0.25 * 255)) <= 1);

  tex.dispose();
});

test('createClassroomGrassField builds headless-safe non-NaN geometry and handles lifecycle methods', () => {
  const sw = makeProfile({ tier: 'LOW_POWER', isLowPower: true, isSoftware: true });
  const bal = makeProfile({ tier: 'BALANCED' });
  const bounds = { minX: -20, maxX: 20, minZ: -20, maxZ: 20, yMin: -0.2, yMax: 0.2 };
  const maskTex = createGrassPlacementMaskTexture(32, bounds, () => ({ density: 1.0, groundY: 0.0 }));

  assert.equal(
    createClassroomGrassField({
      style: 'MANICURED',
      gpuProfile: sw,
      isStudentView: true,
      maskTexture: maskTex,
      maskBounds: bounds,
    }),
    null
  );

  const fogU = createVolumetricFogUniforms();
  const field = createClassroomGrassField({
    style: 'MANICURED',
    biome: 'TEMPERATE',
    gpuProfile: bal,
    isStudentView: false,
    maskTexture: maskTex,
    maskBounds: bounds,
    volumetricFogUniforms: fogU,
  });

  assert.ok(field);
  assert.equal(field.style, 'MANICURED');
  assert.ok(field.bladeCount > 0);
  assert.equal(field.mesh.frustumCulled, false);

  for (const attrName of ['position', 'aHeight', 'aOffset', 'aScaleRot']) {
    const attr = field.mesh.geometry.getAttribute(attrName);
    assert.ok(attr, `Missing attribute ${attrName}`);
    const arr = attr.array as Float32Array;
    for (let i = 0; i < arr.length; i++) {
      assert.ok(Number.isFinite(arr[i]), `Non-finite value in ${attrName}[${i}]`);
    }
  }

  field.setStyle('MEADOW');
  assert.equal(field.style, 'MEADOW');
  field.setAtmosphere({
    groundTintHex: 0x86efac,
    hemiSkyHex: 0xcceeff,
    sunColorHex: 0xfff7ed,
    sunIntensity: 1.2,
    nightLightFactor: 0.3,
    windMultiplier: 1.8,
    snowCover: 0.25,
  });
  field.update(12.34, new THREE.Vector3(2, 5, -3), new THREE.Vector3(1, 0, -1));
  field.dispose();
  maskTex.dispose();
});

test('buildTownGrassMask masks outer meadow, railway corridor, roads, and green lot interiors accurately', () => {
  const prevDoc = (globalThis as { document?: unknown }).document;
  const prevCanvas = (globalThis as { HTMLCanvasElement?: unknown }).HTMLCanvasElement;
  if (typeof globalThis.document === 'undefined') {
    const noop = () => {};
    class FakeCanvas {
      width = 256;
      height = 256;
      getContext() {
        const base: Record<string, unknown> = {
          fillStyle: '#000',
          strokeStyle: '#000',
          lineWidth: 1,
          font: '16px sans-serif',
          textAlign: 'left',
          textBaseline: 'alphabetic',
          globalAlpha: 1,
          shadowColor: 'transparent',
          shadowBlur: 0,
          shadowOffsetX: 0,
          shadowOffsetY: 0,
          measureText: (t: string) => ({ width: t.length * 8 }),
          createLinearGradient: () => ({ addColorStop: noop }),
          createRadialGradient: () => ({ addColorStop: noop }),
          createPattern: () => null,
          getImageData: (_x: number, _y: number, w: number, h: number) => ({
            data: new Uint8ClampedArray(w * h * 4),
            width: w,
            height: h,
          }),
          createImageData: (w: number, h: number) => ({
            data: new Uint8ClampedArray(w * h * 4),
            width: w,
            height: h,
          }),
        };
        return new Proxy(base, {
          get(target, prop) {
            if (prop in target) return target[prop as string];
            return noop;
          },
        });
      }
    }
    (globalThis as { HTMLCanvasElement?: unknown }).HTMLCanvasElement = FakeCanvas;
    (globalThis as { document?: unknown }).document = {
      createElement: (tag: string) => (tag === 'canvas' ? new FakeCanvas() : {}),
    };
  }

  let town: ReturnType<typeof generateRandomTown>;
  try {
    town = generateRandomTown(123456);
  } finally {
    if (prevDoc === undefined) delete (globalThis as { document?: unknown }).document;
    else (globalThis as { document?: unknown }).document = prevDoc;
    if (prevCanvas === undefined) delete (globalThis as { HTMLCanvasElement?: unknown }).HTMLCanvasElement;
    else (globalThis as { HTMLCanvasElement?: unknown }).HTMLCanvasElement = prevCanvas;
  }

  const outerGroundY = -0.08;
  const obstacles = town.grassObstacleRects ?? [];
  assert.ok(obstacles.length > 50, `Expected > 50 extracted grass obstacle rects, got ${obstacles.length}`);
  const largeObstacles = obstacles.filter(([minX, maxX, minZ, maxZ]) => maxX - minX >= 2.0 || maxZ - minZ >= 2.0);
  assert.ok(largeObstacles.length > 0, 'Expected extracted obstacles to include large concrete pads, ponds, or sandboxes (>= 2m)');

  const { texture, bounds } = buildTownGrassMask(town.buildingsList, outerGroundY, obstacles);
  const size = texture.image.width;
  const data = texture.image.data as Uint8Array;

  const sampleAt = (wx: number, wz: number) => {
    const ix = Math.max(0, Math.min(size - 1, Math.floor(((wx - bounds.minX) / (bounds.maxX - bounds.minX)) * size)));
    const iz = Math.max(0, Math.min(size - 1, Math.floor(((wz - bounds.minZ) / (bounds.maxZ - bounds.minZ)) * size)));
    const o = (iz * size + ix) * 4;
    const density = data[o] / 255;
    const groundY = bounds.yMin + (data[o + 1] / 255) * (bounds.yMax - bounds.yMin);
    return { density, groundY };
  };

  // Outer meadow well outside perimeter railway
  const meadow = sampleAt(81, 0);
  assert.ok(meadow.density > 0.9, `Expected outer meadow density > 0.9, got ${meadow.density}`);
  assert.ok(Math.abs(meadow.groundY - outerGroundY) < 0.02, `Expected outer groundY ~ ${outerGroundY}, got ${meadow.groundY}`);

  // Perimeter railway corridor must be grass-free
  const rail = sampleAt(75, 0);
  assert.equal(rail.density, 0, `Expected railway corridor density 0, got ${rail.density}`);

  // Central road intersection must be grass-free
  const road = sampleAt(0, 0);
  assert.equal(road.density, 0, `Expected main road density 0, got ${road.density}`);

  // Every extracted ground obstacle center (concrete pads, ponds, sandboxes, benches, vending machines) must be grass-free
  for (let i = 0; i < obstacles.length; i++) {
    const [oMinX, oMaxX, oMinZ, oMaxZ] = obstacles[i];
    const cx = (oMinX + oMaxX) * 0.5;
    const cz = (oMinZ + oMaxZ) * 0.5;
    if (Math.abs(cx) > 70 || Math.abs(cz) > 70) continue;
    const s = sampleAt(cx, cz);
    assert.equal(
      s.density,
      0,
      `Expected grass obstacle #${i} center (${cx.toFixed(2)}, ${cz.toFixed(2)}) density 0, got ${s.density}`
    );
  }

  // Open grass areas inside PARK or EMPTY_LOT lots must still have lush grass at slab elevation 0.15m
  const greenLots = town.buildingsList.filter((b) => b.id === 'PARK' || b.id === 'EMPTY_LOT');
  assert.ok(greenLots.length > 0, 'Expected generated town to include PARK or EMPTY_LOT entries');

  let foundGreenInterior = false;
  for (const lot of greenLots) {
    const rot = lot.rotationY ?? 0;
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);
    const samplePts =
      lot.id === 'PARK'
        ? [
            [-4.5, -4.5],
            [4.0, -4.0],
            [0, -4.5],
            [4.2, 1.5],
          ]
        : [
            [-2.2, 0.8],
            [2.2, 0.8],
            [-2.2, -2.2],
            [2.2, -2.2],
          ];
    for (const [lx, lz] of samplePts) {
      const wx = lot.worldPos[0] + lx * cosR + lz * sinR;
      const wz = lot.worldPos[2] - lx * sinR + lz * cosR;
      const s = sampleAt(wx, wz);
      if (s.density > 0.8 && Math.abs(s.groundY - 0.15) < 0.02) {
        foundGreenInterior = true;
        break;
      }
    }
    if (foundGreenInterior) break;
  }
  assert.equal(foundGreenInterior, true, 'Expected at least one PARK/EMPTY_LOT open lawn sample with density > 0.8 and groundY ~ 0.15');

  texture.dispose();
});

test('tree bark and foliage procedural textures are Node-safe shared resources', () => {
  const albedoMaps = [getTreeBarkAlbedoMap(), getTreeFoliageAlbedoMap()];
  const normalMaps = [getTreeBarkNormalMap(), getTreeFoliageNormalMap()];

  for (const tex of albedoMaps) {
    assert.equal(tex.userData?.isSharedResource, true);
    assert.equal(tex.wrapS, THREE.RepeatWrapping);
    assert.equal(tex.wrapT, THREE.RepeatWrapping);
    assert.equal(tex.colorSpace, THREE.SRGBColorSpace);
  }
  for (const tex of normalMaps) {
    assert.equal(tex.userData?.isSharedResource, true);
    assert.equal(tex.wrapS, THREE.RepeatWrapping);
    assert.equal(tex.wrapT, THREE.RepeatWrapping);
    assert.equal(tex.colorSpace, THREE.NoColorSpace);
  }
});

test('sculpted tree geometry builders emit valid non-NaN position, normal, uv, and color attributes', () => {
  const geos = [
    buildSculptedTrunkGeometry({ height: 3.6, branchCount: 3 }),
    buildScallopedPineCanopyGeometry({ tiers: 4, baseRadius: 3.2, startY: 2.0, totalHeight: 7.0 }),
    buildOrganicLobeCanopyGeometry([
      { x: 0, y: 3.2, z: 0, rx: 1.8, ry: 1.3, rz: 1.7, detail: 1 },
      { x: 0.9, y: 3.7, z: 0.3, rx: 1.2, ry: 1.0, rz: 1.2, detail: 1 },
    ]),
    buildDesertPalmTrunkGeometry(5.6),
    buildDesertPalmCanopyGeometry(5.55, 9),
  ];

  for (const g of geos) {
    assert.ok(g.attributes.position.count > 0);
    for (const attrName of ['position', 'normal', 'uv', 'color']) {
      const attr = g.getAttribute(attrName);
      assert.ok(attr, `Missing attribute ${attrName}`);
      const arr = attr.array as Float32Array;
      for (let i = 0; i < arr.length; i++) {
        assert.ok(Number.isFinite(arr[i]), `Non-finite value in ${attrName}[${i}]`);
      }
    }
    g.dispose();
  }
});

test('patchTreeFoliageMaterial chains idempotently with volumetric height fog', () => {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true });
  const treeU = createTreeFoliageUniforms({ windAmp: 0.18, snowCover: 0.5 });
  const fogU = createVolumetricFogUniforms();

  patchTreeFoliageMaterial(mat, treeU, { swayBaseY: 1.6, swayScale: 1.1 });
  patchTreeFoliageMaterial(mat, treeU, { swayBaseY: 1.6, swayScale: 1.1 }); // idempotent
  patchMaterialVolumetricFog(mat, fogU);

  const key = mat.customProgramCacheKey();
  assert.ok(key.includes('treeFoliage_'));
  assert.ok(key.includes('classroomVolFog_v1'));

  const mockShader = {
    uniforms: {} as Record<string, { value: unknown }>,
    vertexShader: '#include <common>\n#include <begin_vertex>\n#include <project_vertex>',
    fragmentShader: '#include <common>\n#include <color_fragment>\n#include <fog_fragment>',
  };

  mat.onBeforeCompile(mockShader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);

  assert.equal(mockShader.uniforms.uTreeWindAmp, treeU.uTreeWindAmp);
  assert.equal(mockShader.uniforms.uTreeSnowCover, treeU.uTreeSnowCover);
  assert.equal(mockShader.uniforms.uVFogColor, fogU.uVFogColor);
  assert.ok(mockShader.vertexShader.includes('uTreeWindAmp'));
  assert.ok(mockShader.fragmentShader.includes('uTreeSnowCover'));
  assert.ok(mockShader.fragmentShader.includes('uVFogHeightFalloff'));
  mat.dispose();
});
