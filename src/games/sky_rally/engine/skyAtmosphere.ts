import * as THREE from 'three';
import {
  evaluateSuzukaAtmosphere,
  type EvaluatedSuzukaAtmosphere,
} from '../../suzuka_grand_prix/trackThemes';
import {
  updatePerimeterSceneryLighting,
  updatePerimeterTreeWeather,
} from '../../town_navigator/environmentScenery';
import {
  createClassroomPrecipitationSystem as createSkyRallyPrecipitation,
  type ClassroomPrecipitationSystem as SkyPrecipitationSystem,
} from '@/utils/classroomPrecipitation';
import {
  syncVolumetricFogUniforms,
  type VolumetricFogUniforms,
} from '@/utils/classroomVolumetricFog';
import type { WetPuddleUniforms } from '@/utils/classroomPbrTextures';
import {
  computeMoodFromWeather,
  type ClassroomPostFXHandle,
} from '@/utils/classroomPostFX';
import {
  applyAtmosphereToMaterials,
  type SceneMaterialBuckets,
} from '../../town_navigator/weatherAndTimeSystem';
import type {
  SkyCloudCoverId,
  SkyPrecipitationId,
  SkyTimeOfDayId,
} from './types';

export { createSkyRallyPrecipitation, type SkyPrecipitationSystem };

export interface SkyDynamicDome {
  mesh: THREE.Mesh;
  uniforms: {
    uTime: { value: number };
    uCloudTex: { value: THREE.CanvasTexture };
    uSunDir: { value: THREE.Vector3 };
    uZenithColor: { value: THREE.Color };
    uMidSkyColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uSunColor: { value: THREE.Color };
    uCloudShadowColor: { value: THREE.Color };
    uCloudLitColor: { value: THREE.Color };
    uStarIntensity: { value: number };
    uCloudCoverage: { value: number };
  };
  dispose: () => void;
}

export interface SkyAtmosphereTargets {
  scene: THREE.Scene;
  hemi: THREE.HemisphereLight;
  dir: THREE.DirectionalLight;
  groundMat: THREE.MeshLambertMaterial;
  skyDome: SkyDynamicDome;
  perimeterScenery: THREE.Group | null;
  renderer?: THREE.WebGLRenderer | null;
  volumetricFogUniforms?: VolumetricFogUniforms;
  wetPuddleUniforms?: WetPuddleUniforms;
  townMaterials?: SceneMaterialBuckets;
  postFX?: ClassroomPostFXHandle | null;
}

export interface SkyAtmosphereParams {
  timeOfDay: SkyTimeOfDayId;
  cloudCover: SkyCloudCoverId;
  precipitation: SkyPrecipitationId;
  leMansProgress?: number;
}

// Shared 256x256 seamless tileable cloud noise texture (generated once per session)
let _sharedSkyCloudNoiseTex: THREE.CanvasTexture | null = null;
function getSharedSkyCloudNoiseTexture(): THREE.CanvasTexture {
  if (_sharedSkyCloudNoiseTex) return _sharedSkyCloudNoiseTex;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const imgData = ctx.createImageData(size, size);
    const data = imgData.data;

    const hash2D = (ix: number, iy: number, period: number, seed: number): number => {
      const wx = ((ix % period) + period) % period;
      const wy = ((iy % period) + period) % period;
      const n = (wx * 374761393 + wy * 668265263 + seed * 1442695041) >>> 0;
      const m = ((n ^ (n >> 13)) * 1274126177) >>> 0;
      return ((m ^ (m >> 16)) >>> 0) / 4294967295;
    };

    const sampleSeamlessLayer = (u: number, v: number, freq: number, seed: number): number => {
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

      const nx0 = n00 + (n10 - n00) * sx;
      const nx1 = n01 + (n11 - n01) * sx;
      return nx0 + (nx1 - nx0) * sy;
    };

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const oct1 = (sampleSeamlessLayer(u, v, 3, 11) - 0.5) * 2.1;
        const oct2 = (sampleSeamlessLayer(u, v, 6, 23) - 0.5) * 2.0;
        const oct3 = (sampleSeamlessLayer(u, v, 12, 37) - 0.5) * 1.9;
        const oct4 = (sampleSeamlessLayer(u, v, 24, 53) - 0.5) * 1.8;
        const raw1 = 0.5 + oct1 * 0.52 + oct2 * 0.26 + oct3 * 0.14 + oct4 * 0.08;

        const w1 = (sampleSeamlessLayer(u, v, 4, 71) - 0.5) * 2.1;
        const w2 = (sampleSeamlessLayer(u, v, 8, 89) - 0.5) * 2.0;
        const w3 = (sampleSeamlessLayer(u, v, 16, 107) - 0.5) * 1.9;
        const w4 = (sampleSeamlessLayer(u, v, 32, 131) - 0.5) * 1.8;
        const raw2 = 0.5 + w1 * 0.50 + w2 * 0.28 + w3 * 0.14 + w4 * 0.08;

        const idx = (y * size + x) * 4;
        data[idx] = Math.min(255, Math.max(0, Math.round(raw1 * 255)));
        data[idx + 1] = Math.min(255, Math.max(0, Math.round(raw2 * 255)));
        data[idx + 2] = 255;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.userData = { isSharedResource: true };
  _sharedSkyCloudNoiseTex = tex;
  return tex;
}

/**
 * 1-draw-call procedural sky dome sized to sit cleanly inside Sky Rally's camera far plane (520m).
 * Renders zenith->mid->horizon gradient, moving sun/moon disc + Mie glow, 2-layer scrolling clouds,
 * and twinkling stars occluded by cloud cover.
 */
export function createSkyRallySkyDome(radius: number = 440): SkyDynamicDome {
  const skyGeo = new THREE.SphereGeometry(radius, 32, 20);
  const uniforms = {
    uTime: { value: 0.0 },
    uCloudTex: { value: getSharedSkyCloudNoiseTexture() },
    uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
    uZenithColor: { value: new THREE.Color(0x1b5ec0) },
    uMidSkyColor: { value: new THREE.Color(0x4ca6f5) },
    uHorizonColor: { value: new THREE.Color(0xc2e6ff) },
    uSunColor: { value: new THREE.Color(0xffedd6) },
    uCloudShadowColor: { value: new THREE.Color(0xbfd9f7) },
    uCloudLitColor: { value: new THREE.Color(0xffffff) },
    uStarIntensity: { value: 0.0 },
    uCloudCoverage: { value: 0.52 },
  };

  const skyMat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform sampler2D uCloudTex;
      uniform vec3 uSunDir;
      uniform vec3 uZenithColor;
      uniform vec3 uMidSkyColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform vec3 uCloudShadowColor;
      uniform vec3 uCloudLitColor;
      uniform float uStarIntensity;
      uniform float uCloudCoverage;
      varying vec3 vWorldDir;

      void main() {
        vec3 dir = normalize(vWorldDir);
        float elev = clamp(dir.y, 0.0, 1.0);

        // 1. Atmospheric Zenith -> Mid-Sky -> Horizon Gradient
        vec3 skyCol = mix(uHorizonColor, uMidSkyColor, smoothstep(0.0, 0.24, elev));
        skyCol = mix(skyCol, uZenithColor, smoothstep(0.20, 0.85, elev));

        // 2. Solar / Lunar Disc & Mie Atmospheric Glow
        float sunCos = max(dot(dir, uSunDir), 0.0);
        float sunVis = 1.0 - smoothstep(0.55, 0.92, uCloudCoverage) * 0.72;
        float sunHalo = pow(sunCos, 8.0) * 0.26 + pow(sunCos, 64.0) * 0.45;
        float sunDisc = smoothstep(0.9980, 0.9993, sunCos);
        skyCol += uSunColor * (sunHalo + sunDisc * 0.85) * sunVis;

        // 3. Lightweight 2-Layer Scrolling Clouds
        float cloudOcclusion = 0.0;
        vec3 cloudLayerColor = vec3(0.0);
        float finalCloudAlpha = 0.0;

        if (elev > 0.005 && uCloudCoverage > 0.01) {
          vec2 domeUv = dir.xz / (elev + 0.32) * 0.55;
          vec2 uvLayer1 = domeUv + vec2(uTime * 0.0065, uTime * 0.0025);
          vec2 uvLayer2 = domeUv * 1.65 + vec2(-uTime * 0.0038, uTime * 0.0042);

          float c1 = texture2D(uCloudTex, uvLayer1).r;
          float c2 = texture2D(uCloudTex, uvLayer2).g;
          float cloudDensity = c1 * 0.64 + c2 * 0.36;

          float lowThresh = mix(0.66, 0.22, uCloudCoverage);
          float highThresh = mix(0.84, 0.50, uCloudCoverage);
          float cloudMask = smoothstep(lowThresh, highThresh, cloudDensity);
          float zenithOpenness = 0.35 * (1.0 - uCloudCoverage * 0.75);
          float horizonFade = smoothstep(0.008, 0.085, elev) * (1.0 - smoothstep(0.76, 0.96, elev) * zenithOpenness);
          finalCloudAlpha = cloudMask * horizonFade * mix(0.28, 0.96, uCloudCoverage);
          cloudOcclusion = finalCloudAlpha;

          vec3 cloudLit = mix(uCloudLitColor, uSunColor, pow(sunCos, 3.0) * 0.52);
          float highlightFactor = smoothstep(0.48, 0.72, c1);
          cloudLayerColor = mix(uCloudShadowColor, cloudLit, highlightFactor);
        }

        // 4. Twinkling Stars (visible at twilight/night, occluded by clouds)
        if (uStarIntensity > 0.01 && elev > 0.015) {
          vec2 starGrid = floor((dir.xz / (elev + 0.45)) * 165.0);
          float starSeed = fract(sin(dot(starGrid, vec2(127.1, 311.7))) * 43758.5453);
          if (starSeed > 0.985) {
            vec2 starCellUv = fract((dir.xz / (elev + 0.45)) * 165.0) - 0.5;
            float distToCenter = length(starCellUv);
            float twinkle = 0.68 + 0.32 * sin(uTime * 2.4 + starSeed * 62.8);
            float starDot = smoothstep(0.32, 0.04, distToCenter) * twinkle;
            float elevFade = smoothstep(0.02, 0.16, elev);
            vec3 starTint = mix(vec3(0.85, 0.93, 1.0), vec3(1.0, 0.95, 0.82), fract(starSeed * 19.3));
            skyCol += starTint * starDot * uStarIntensity * elevFade * (1.0 - cloudOcclusion * 0.92);
          }
        }

        if (finalCloudAlpha > 0.001) {
          skyCol = mix(skyCol, cloudLayerColor, finalCloudAlpha);
        }

        gl_FragColor = vec4(skyCol, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(skyGeo, skyMat);
  mesh.name = 'SkyRallyDynamicSkyDome';
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;

  return {
    mesh,
    uniforms,
    dispose: () => {
      skyGeo.dispose();
      skyMat.dispose();
    },
  };
}

// Pre-allocated scratch helpers so 60fps Le Mans cycle interpolation allocates zero objects per frame
const _tmpMeadowColor = new THREE.Color();
const _tmpTintColor = new THREE.Color();
const _tmpSunVec = new THREE.Vector3();

/**
 * Evaluates Suzuka's proven atmosphere curve and applies it smoothly to Sky Rally's
 * sky dome, lights, fog, meadow ground, and perimeter Tokyo skyline emissive windows.
 */
export function applySkyRallyAtmosphere(
  targets: SkyAtmosphereTargets,
  params: SkyAtmosphereParams
): EvaluatedSuzukaAtmosphere {
  const atmo = evaluateSuzukaAtmosphere({
    biome: 'SUZUKA',
    timeOfDay: params.timeOfDay,
    cloudCover: params.cloudCover,
    precipitation: params.precipitation,
    leMansProgress: params.leMansProgress ?? 0,
  });

  const u = targets.skyDome.uniforms;
  _tmpSunVec.set(atmo.sunDir[0], atmo.sunDir[1], atmo.sunDir[2]).normalize();
  u.uSunDir.value.copy(_tmpSunVec);
  u.uZenithColor.value.setHex(atmo.zenithHex);
  u.uMidSkyColor.value.setHex(atmo.midSkyHex);
  u.uHorizonColor.value.setHex(atmo.horizonHex);
  u.uSunColor.value.setHex(atmo.sunColorHex);
  u.uCloudShadowColor.value.setHex(atmo.cloudShadowHex);
  u.uCloudLitColor.value.setHex(atmo.cloudLitHex);
  u.uStarIntensity.value = atmo.starIntensity;
  u.uCloudCoverage.value = atmo.cloudCoverage;

  // Background + distance fog (distinct heavy rain / blizzard storm curtain while keeping nearby rings clear)
  if (targets.scene.background instanceof THREE.Color) {
    targets.scene.background.setHex(atmo.fogHex);
  } else {
    targets.scene.background = new THREE.Color(atmo.fogHex);
  }

  const isHeavySnow = params.precipitation === 'HEAVY_SNOW';
  const isHeavyRain = params.precipitation === 'HEAVY_RAIN';
  const isLightPrecip =
    params.precipitation === 'LIGHT_RAIN' || params.precipitation === 'LIGHT_SNOW';
  const fogNear = isHeavySnow ? 52 : isHeavyRain ? 62 : isLightPrecip ? 115 : 145;
  const fogFar = isHeavySnow ? 205 : isHeavyRain ? 235 : isLightPrecip ? 355 : 410;

  if (targets.scene.fog instanceof THREE.Fog) {
    targets.scene.fog.color.setHex(atmo.fogHex);
    targets.scene.fog.near = fogNear;
    targets.scene.fog.far = fogFar;
  } else {
    targets.scene.fog = new THREE.Fog(atmo.fogHex, fogNear, fogFar);
  }

  // Slight ambient boost (+0.25) keeps town roofs & rings readable from 8m on classroom projectors
  targets.hemi.color.setHex(atmo.hemiSkyHex);
  targets.hemi.groundColor.setHex(atmo.hemiGroundHex);
  targets.hemi.intensity = atmo.hemiIntensity + 0.25;

  targets.dir.position.copy(_tmpSunVec).multiplyScalar(140);
  targets.dir.color.setHex(atmo.dirColorHex);
  targets.dir.intensity = atmo.dirIntensity;

  // Base meadow shifts frosty during snow/blizzard, tinted by time of day
  const baseGroundHex =
    params.precipitation === 'HEAVY_SNOW'
      ? 0xe2e8f0
      : params.precipitation === 'LIGHT_SNOW'
      ? 0xcbd5e1
      : 0x65a30d;
  _tmpMeadowColor.setHex(baseGroundHex);
  _tmpTintColor.setHex(atmo.groundTintHex);
  _tmpMeadowColor.multiply(_tmpTintColor);
  targets.groundMat.color.copy(_tmpMeadowColor);

  // Sync distant Tokyo skyline windows & red aviation warning beacons
  updatePerimeterSceneryLighting(
    targets.perimeterScenery,
    atmo.nightLightFactor,
    _tmpMeadowColor.getHex()
  );
  updatePerimeterTreeWeather(
    targets.perimeterScenery,
    undefined,
    isHeavyRain || isHeavySnow
      ? 0.30
      : params.precipitation === 'LIGHT_RAIN' || params.precipitation === 'LIGHT_SNOW'
      ? 0.21
      : 0.13,
    isHeavySnow ? 0.78 : params.precipitation === 'LIGHT_SNOW' ? 0.35 : 0.0
  );

  if (targets.renderer) {
    targets.renderer.toneMappingExposure = Math.max(0.88, Math.min(1.18, atmo.exposure));
  }

  targets.scene.environmentIntensity = Math.max(0.22, atmo.envIntensity);

  if (targets.volumetricFogUniforms) {
    const vDensity = isHeavySnow
      ? 0.0052
      : isHeavyRain
      ? 0.0044
      : isLightPrecip
      ? 0.0028
      : 0.0019;
    syncVolumetricFogUniforms(targets.volumetricFogUniforms, {
      fogHex: atmo.fogHex,
      sunColorHex: atmo.sunColorHex,
      sunDir: _tmpSunVec,
      density: vDensity,
      baseHeight: 0,
      heightFalloff: 0.022,
      scatterStrength: 0.48,
      maxFactor: 0.82,
    });
  }

  const wetness = isHeavyRain ? 1.0 : params.precipitation === 'LIGHT_RAIN' ? 0.6 : 0.0;
  const rainIntensity = isHeavyRain ? 1.0 : params.precipitation === 'LIGHT_RAIN' ? 0.45 : 0.0;
  if (targets.wetPuddleUniforms) {
    targets.wetPuddleUniforms.uWetness.value = wetness;
    targets.wetPuddleUniforms.uRainIntensity.value = rainIntensity;
    targets.wetPuddleUniforms.uSkyTint.value.setHex(atmo.fogHex);
  }

  if (targets.townMaterials) {
    const roadRoughness =
      wetness > 0
        ? Number(Math.max(0.14, 0.96 - wetness * 0.80).toFixed(2))
        : isHeavySnow || params.precipitation === 'LIGHT_SNOW'
        ? 0.98
        : 0.96;
    const roadMetalness = Number((wetness * 0.22).toFixed(2));
    const roadEnvMapIntensity = Number((0.26 + wetness * 0.94).toFixed(2));
    const windowGlow = Math.max(
      atmo.nightLightFactor,
      isHeavyRain ? 0.45 : params.precipitation === 'LIGHT_RAIN' ? 0.25 : 0
    );
    applyAtmosphereToMaterials(targets.townMaterials, {
      timeOfDay: params.timeOfDay === 'NIGHT' ? 'NIGHT' : params.timeOfDay === 'SUNSET' ? 'SUNSET' : params.timeOfDay === 'SUNRISE' ? 'MORNING' : 'DAY',
      weather: params.precipitation === 'NONE' ? 'CLEAR' : params.precipitation,
      skyColor: atmo.horizonHex,
      fogColor: atmo.fogHex,
      fogDensity: atmo.fogDensity,
      groundColor: _tmpMeadowColor.getHex(),
      ambientColor: atmo.hemiSkyHex,
      ambientIntensity: atmo.hemiIntensity,
      hemiSkyColor: atmo.hemiSkyHex,
      hemiGroundColor: atmo.hemiGroundHex,
      hemiIntensity: atmo.hemiIntensity,
      sunColor: atmo.dirColorHex,
      sunIntensity: atmo.dirIntensity,
      sunPosition: [atmo.sunDir[0], atmo.sunDir[1], atmo.sunDir[2]],
      toneMappingExposure: atmo.exposure,
      environmentIntensity: atmo.envIntensity,
      windowGlowColor: 0xfef08a,
      windowGlowIntensity: Math.min(1, windowGlow),
      signageGlowIntensity: Math.min(1, windowGlow * 0.9),
      streetlightLevel: atmo.nightLightFactor,
      playerLampIntensity: 0,
      playerHeadlightIntensity: 0,
      roadRoughness,
      roadMetalness,
      roadEnvMapIntensity,
      roadColorHex: wetness > 0 ? 0x242e3b : 0x626a73,
      skyboxTintHex: 0xffffff,
    });
  }

  if (targets.postFX) {
    const p = params.leMansProgress ?? 0;
    const timeKind =
      params.timeOfDay === 'SUNRISE'
        ? 'MORNING'
        : params.timeOfDay === 'SUNSET'
        ? 'SUNSET'
        : params.timeOfDay === 'NIGHT'
        ? 'NIGHT'
        : params.timeOfDay === 'LE_MANS_CYCLE'
        ? p < 0.2
          ? 'MORNING'
          : p > 0.85
          ? 'NIGHT'
          : p > 0.65
          ? 'SUNSET'
          : 'DAY'
        : 'DAY';
    targets.postFX.setMood(
      computeMoodFromWeather({
        timeKind,
        precipitation: params.precipitation === 'NONE' ? 'NONE' : params.precipitation,
        nightLightFactor: atmo.nightLightFactor,
      })
    );
  }

  return atmo;
}
