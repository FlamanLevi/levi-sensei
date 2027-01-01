import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  createClassroomRenderer,
  createRoomEnvironmentPMREM,
  disposeObject3D,
} from '../../utils/classroom3d';
import {
  createClassroomPrecipitationSystem,
  type ClassroomPrecipitationSystem,
} from '@/utils/classroomPrecipitation';
import {
  createWetPuddleUniforms,
  patchWetPuddleMaterial,
  type WetPuddleUniforms,
} from '@/utils/classroomPbrTextures';
import {
  createVolumetricFogUniforms,
  syncVolumetricFogUniforms,
  applyVolumetricFogToObject3D,
  type VolumetricFogUniforms,
} from '@/utils/classroomVolumetricFog';
import {
  createClassroomPlanarReflector,
  type ClassroomPlanarReflectorHandle,
} from '@/utils/classroomPlanarReflector';
import {
  createClassroomPostFX,
  computeMoodFromWeather,
  type ClassroomPostFXHandle,
} from '@/utils/classroomPostFX';
import {
  createClassroomGrassField,
  resolveGrassStyleForSeed,
  type ClassroomGrassFieldHandle,
} from '@/utils/classroomGrassField';
import {
  createTreeFoliageUniforms,
  applyTreeFoliageFXToObject3D,
} from '@/utils/classroomTreeFoliage';
import { buildTownFromLayout, generateRandomTown, TownLayout, TownMap } from './townGenerator';
import { buildPlayerAvatar } from './models/playerAvatar';
import { clampToWalkableCorridor } from './roadMovement';
import { createPerimeterRailwayController } from './perimeterRailway';
import {
  buildAtmosphericSkybox,
  updateAtmosphericSkybox,
  buildTexturedGroundPlane,
  buildTownGrassMask,
} from './environmentScenery';
import {
  getCompositeAtmosphere,
  WEATHER_PRESETS,
  collectSceneWeatherMaterials,
  applyAtmosphereToMaterials,
  type TimeOfDay,
  type WeatherMode,
  type SceneMaterialBuckets,
} from './weatherAndTimeSystem';
import { soundEffects } from '@/services/soundEffects';
import type { TownCameraMode, TownReplayRecording, TownReplayFrame } from './multiplayer/types';

export type Town3DStageMode = 'STUDENT_DRIVE' | 'HOST_BROADCAST' | 'HOST_REPLAY' | 'GUIDE_FOLLOW';

export type Student3DCameraStyle = 'ISO' | 'STREET';
export type Guide3DCameraStyle = 'ISO' | 'STREET' | 'DIORAMA';
export type TownViewMode = '2D' | '3D_ISO' | '3D_STREET';

export interface GuideTravelerPose {
  x: number;
  z: number;
  yaw: number;
  isMoving: boolean;
}

export interface LiveAvatarPose {
  playerId: string;
  x: number;
  z: number;
  yaw: number;
  color: string;
  podiumPlace?: 1 | 2 | 3;
}

export interface Town3DStageProps {
  mode: Town3DStageMode;
  townSeed: number;
  /** Optional pre-built custom TownLayout (e.g. from Mayor Mode TownBlueprint) overriding townSeed */
  customLayout?: TownLayout | null;
  schoolId?: string;
  lowPower?: boolean;
  /** Spawn point & heading for STUDENT_DRIVE or MYSTERY_SKY camera */
  spawnPos?: [number, number];
  spawnHeading?: number;
  /** Lock movement during BRIEFING or lockout penalty */
  controlsLocked?: boolean;
  /** Virtual joystick input ref ({ x: -1..1, y: -1..1 }) for touch devices */
  joystickRef?: React.MutableRefObject<{ x: number; y: number }>;
  /** Callback invoked on animation frame (throttled internally by caller) with local avatar pose */
  onLocalPoseChange?: (x: number, z: number, yaw: number) => void;
  /** Live players ref for HOST_BROADCAST */
  livePlayersRef?: React.MutableRefObject<LiveAvatarPose[]>;
  /** Camera mode for HOST_BROADCAST */
  cameraMode?: TownCameraMode;
  /** Camera angle for STUDENT_DRIVE ('ISO' telephoto elevated diorama or 'STREET' over-the-shoulder) */
  studentCameraStyle?: Student3DCameraStyle;
  /** Leader playerId for FOLLOW_LEADER camera */
  leaderPlayerId?: string;
  /** Revealed target world position [x, y, z] for HOST_REPLAY / GUIDE_FOLLOW / Guided beacon */
  revealedTargetPos?: [number, number, number];
  /** Show golden destination beacon in STUDENT_DRIVE (e.g. Guided mode) or GUIDE_FOLLOW */
  showTargetBeacon?: boolean;
  /** Controlled traveler pose ref for GUIDE_FOLLOW mode (Solo Give Directions / Co-Op Guide) */
  guidePoseRef?: React.MutableRefObject<GuideTravelerPose>;
  /** Camera angle for GUIDE_FOLLOW ('ISO' telephoto diorama, 'STREET' behind traveler, or 'DIORAMA' wide overview) */
  guideCameraStyle?: Guide3DCameraStyle;
  /** All-player replay recording for HOST_REPLAY */
  replayRecording?: TownReplayRecording | null;
  /** Increment to restart HOST_REPLAY from t=0 */
  replayTrigger?: number;
  /** Increment to teleport local student back to spawnPos & spawnHeading */
  respawnTrigger?: number;
  /** Split-screen camera layout for HOST_REPLAY ('1' | '2' | '4', default '2') */
  replayLayout?: '1' | '2' | '4';
  /** Optional synchronized time-of-day atmosphere (defaults to 'DAY') */
  timeOfDay?: TimeOfDay;
  /** Optional synchronized weather atmosphere (defaults to 'CLEAR') */
  weather?: WeatherMode;
  /** Called if WebGL context is lost or student iPad FPS drops critically */
  onRequest2DFallback?: () => void;
  className?: string;
}

const MAX_INSTANCED_PLAYERS = 48;
const MOVE_SPEED = 11.5; // m/s brisk classroom run speed
const TURN_SPEED = 2.6; // rad/s

// Elevated Telephoto "Heading-Up" Isometric Chase Camera (Courier Field style, calibrated for 30m blocks)
const ISO_LANDSCAPE_FOV = 30;
const ISO_PORTRAIT_FOV = 38;
const ISO_LOOK_AHEAD = 8.5;
const ISO_BACK_DIST = 29.0;
const ISO_UP_HEIGHT = 35.0;
const ISO_SWOOP_DURATION_SEC = 0.9;

function wrapAngleRad(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Interpolates a player's [x, z, yaw] at `elapsedMs` from their recorded frames.
 */
function sampleTrackAt(frames: TownReplayFrame[], elapsedMs: number): [number, number, number] {
  if (frames.length === 0) return [0, 0, 0];
  if (frames.length === 1 || elapsedMs <= frames[0][3]) {
    return [frames[0][0], frames[0][1], frames[0][2]];
  }
  const last = frames[frames.length - 1];
  if (elapsedMs >= last[3]) {
    return [last[0], last[1], last[2]];
  }

  // Binary search for surrounding frames
  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (frames[mid][3] <= elapsedMs) lo = mid;
    else hi = mid;
  }

  const a = frames[lo];
  const b = frames[hi];
  const span = Math.max(1, b[3] - a[3]);
  const t = Math.max(0, Math.min(1, (elapsedMs - a[3]) / span));
  const x = a[0] + (b[0] - a[0]) * t;
  const z = a[1] + (b[1] - a[1]) * t;

  let dYaw = b[2] - a[2];
  while (dYaw > Math.PI) dYaw -= Math.PI * 2;
  while (dYaw < -Math.PI) dYaw += Math.PI * 2;
  const yaw = a[2] + dYaw * t;

  return [x, z, yaw];
}

export const Town3DStage: React.FC<Town3DStageProps> = ({
  mode,
  townSeed,
  customLayout = null,
  schoolId,
  lowPower = false,
  spawnPos = [0, 33],
  spawnHeading = 0,
  controlsLocked = false,
  joystickRef,
  onLocalPoseChange,
  livePlayersRef,
  cameraMode = 'OVERVIEW',
  studentCameraStyle = 'ISO',
  leaderPlayerId,
  revealedTargetPos,
  showTargetBeacon = false,
  guidePoseRef,
  guideCameraStyle = 'ISO',
  replayRecording,
  replayTrigger = 0,
  respawnTrigger = 0,
  replayLayout = '2',
  timeOfDay = 'DAY',
  weather = 'CLEAR',
  onRequest2DFallback,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  // Keep dynamic props in refs so the WebGL scene never tears down on phase/camera changes
  const modeRef = useRef(mode);
  const controlsLockedRef = useRef(controlsLocked);
  const cameraModeRef = useRef(cameraMode);
  const studentCameraStyleRef = useRef(studentCameraStyle);
  const leaderIdRef = useRef(leaderPlayerId);
  const revealedTargetRef = useRef(revealedTargetPos);
  const showTargetBeaconRef = useRef(showTargetBeacon);
  const guideCameraStyleRef = useRef(guideCameraStyle);
  const replayRecordingRef = useRef(replayRecording);
  const replayLayoutRef = useRef(replayLayout);
  const timeOfDayRef = useRef<TimeOfDay>(timeOfDay);
  const weatherRef = useRef<WeatherMode>(weather);
  const onLocalPoseRef = useRef(onLocalPoseChange);
  const onFallbackRef = useRef(onRequest2DFallback);

  modeRef.current = mode;
  controlsLockedRef.current = controlsLocked;
  cameraModeRef.current = cameraMode;
  studentCameraStyleRef.current = studentCameraStyle;
  leaderIdRef.current = leaderPlayerId;
  revealedTargetRef.current = revealedTargetPos;
  showTargetBeaconRef.current = showTargetBeacon;
  guideCameraStyleRef.current = guideCameraStyle;
  replayRecordingRef.current = replayRecording;
  replayLayoutRef.current = replayLayout;
  timeOfDayRef.current = timeOfDay;
  weatherRef.current = weather;
  onLocalPoseRef.current = onLocalPoseChange;
  onFallbackRef.current = onRequest2DFallback;

  const atmoSyncRef = useRef<((tod: TimeOfDay, w: WeatherMode) => void) | null>(null);

  // Local student avatar state + smooth Heading-Up ISO camera yaw & round-start swoop
  const localPoseRef = useRef({ x: spawnPos[0], z: spawnPos[1], yaw: spawnHeading });
  const lastEmitRef = useRef({ x: NaN, z: NaN, yaw: NaN });
  const isoCamYawRef = useRef(spawnHeading);
  const swoopElapsedRef = useRef(0);
  const replayClockMsRef = useRef(0);

  // Reset local avatar & trigger Bird's-Eye -> Iso swoop when spawn changes or student resets
  useEffect(() => {
    localPoseRef.current = { x: spawnPos[0], z: spawnPos[1], yaw: spawnHeading };
    lastEmitRef.current = { x: NaN, z: NaN, yaw: NaN };
    isoCamYawRef.current = spawnHeading;
    swoopElapsedRef.current = 0;
  }, [spawnPos[0], spawnPos[1], spawnHeading, respawnTrigger]);

  // Reset replay clock whenever replayTrigger or recording changes
  useEffect(() => {
    replayClockMsRef.current = 0;
  }, [replayTrigger, replayRecording]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let postFX: ClassroomPostFXHandle | null = null;
    let roadReflector: ClassroomPlanarReflectorHandle | null = null;
    let precipSystem: ClassroomPrecipitationSystem | null = null;
    let grassField: ClassroomGrassFieldHandle | null = null;
    let townGrassMaskTex: THREE.DataTexture | null = null;
    const _grassPlayerPos = new THREE.Vector3();
    const _grassAnchor = new THREE.Vector3();
    const _townOrigin = new THREE.Vector3(0, 0, 0);
    let activePrecipId: WeatherMode = 'CLEAR';

    const initAtmos = getCompositeAtmosphere(timeOfDayRef.current, weatherRef.current);
    const initWeatherPreset = WEATHER_PRESETS[weatherRef.current];

    const { renderer, gpuProfile, trackFrameRate, cleanup } = createClassroomRenderer(container, {
      isStudentView: lowPower,
      alpha: false,
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposure: initAtmos.toneMappingExposure,
      onResize: (w, h, pr) => postFX?.setSize(w, h, pr),
      onPixelRatioChange: (pr) => postFX?.setSize(viewW, viewH, pr),
      onContextLost: () => onFallbackRef.current?.(),
    });

    const isLowPower = lowPower;
    const isStudentMode = isLowPower || modeRef.current === 'STUDENT_DRIVE';
    let viewW = container.clientWidth || 640;
    let viewH = container.clientHeight || 360;
    renderer.shadowMap.enabled = false; // Zero dynamic shadows for smooth 60fps across 40 iPads + Intel Dynabooks
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isLowPower ? 1.0 : 1.25));
    renderer.setSize(viewW, viewH);
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    // Scene, Skybox & Volumetric Height Fog
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(initAtmos.skyColor);
    scene.fog = new THREE.FogExp2(initAtmos.fogColor, initAtmos.fogDensity);

    const skybox = buildAtmosphericSkybox(timeOfDayRef.current, 260);
    updateAtmosphericSkybox(skybox, timeOfDayRef.current, initAtmos.skyboxTintHex);
    scene.add(skybox);

    // Studio PBR Environment Reflections
    const envHandle = createRoomEnvironmentPMREM(renderer);
    scene.environment = envHandle.texture;
    scene.environmentIntensity = initAtmos.environmentIntensity;

    const initAspect = viewW / Math.max(1, viewH);
    let lastSingleAspect = initAspect;
    const camera = new THREE.PerspectiveCamera(52, initAspect, 0.5, 360);
    const birdCam = new THREE.PerspectiveCamera(50, initAspect, 1.0, 420);
    const finishCam = new THREE.PerspectiveCamera(54, initAspect, 0.5, 320);
    const actionCam = new THREE.PerspectiveCamera(58, initAspect, 0.4, 280);

    const hemi = new THREE.HemisphereLight(
      initAtmos.hemiSkyColor,
      initAtmos.hemiGroundColor,
      initAtmos.hemiIntensity + 0.35
    );
    scene.add(hemi);
    const dir = new THREE.DirectionalLight(initAtmos.sunColor, initAtmos.sunIntensity);
    dir.position.set(
      initAtmos.sunPosition[0],
      initAtmos.sunPosition[1],
      initAtmos.sunPosition[2]
    );
    scene.add(dir);

    let baseHemiIntensity = hemi.intensity;
    let baseDirIntensity = dir.intensity;

    const wetPuddleUniforms: WetPuddleUniforms = createWetPuddleUniforms();
    wetPuddleUniforms.uWetness.value = initWeatherPreset.wetness;
    wetPuddleUniforms.uRainIntensity.value =
      weatherRef.current === 'HEAVY_RAIN' ? 1.0 : weatherRef.current === 'LIGHT_RAIN' ? 0.45 : 0.0;
    wetPuddleUniforms.uSkyTint.value.setHex(initAtmos.fogColor);

    const volumetricFogUniforms: VolumetricFogUniforms = createVolumetricFogUniforms({
      fogColor: initAtmos.fogColor,
      sunColor: initAtmos.sunColor,
      density: initAtmos.fogDensity,
      baseHeight: 0,
      heightFalloff: 0.03,
      scatterStrength: 0.4,
      maxFactor: 0.85,
    });
    syncVolumetricFogUniforms(volumetricFogUniforms, {
      fogHex: initAtmos.fogColor,
      sunColorHex: initAtmos.sunColor,
      sunDir: initAtmos.sunPosition,
      density: initAtmos.fogDensity,
    });

    // Textured Botanical Grass Ground Plane (replaces flat Lambert plane)
    const { mesh: ground, material: groundMat } = buildTexturedGroundPlane(340, 56, initAtmos.groundColor);
    ground.position.y = -0.08;
    scene.add(ground);

    // Generate deterministic 3D town (or instantiate custom Mayor Mode blueprint layout)
    const town: TownMap = customLayout
      ? buildTownFromLayout(customLayout, {
          schoolId,
          enableDynamicShadows: false,
          lowPower: isLowPower,
        })
      : generateRandomTown(townSeed, {
          schoolId,
          enableDynamicShadows: false,
          lowPower: isLowPower,
        });
    scene.add(town.buildingsGroup);

    // Post-batch wind sway & snow dusting on street/park/pocket-park trees (0 extra draw calls)
    const treeFoliageUniforms = createTreeFoliageUniforms({
      windAmp:
        weatherRef.current === 'HEAVY_RAIN' || weatherRef.current === 'HEAVY_SNOW'
          ? 0.30
          : weatherRef.current === 'LIGHT_RAIN' || weatherRef.current === 'LIGHT_SNOW'
          ? 0.21
          : 0.13,
      snowCover:
        weatherRef.current === 'HEAVY_SNOW'
          ? 0.78
          : weatherRef.current === 'LIGHT_SNOW'
          ? 0.35
          : 0.0,
    });
    applyTreeFoliageFXToObject3D(town.buildingsGroup, treeFoliageUniforms, {
      attachNormalMap: !isLowPower,
      swayBaseY: 1.5,
      swayScale: 1.0,
    });

    // Full perimeter double-track railway loop + 20 fumikiri crossings + 2+2 animated commuter trains
    const perimeterRailway = createPerimeterRailwayController(town.buildingsList, {
      lowPower: isLowPower,
    });
    scene.add(perimeterRailway.group);

    // Seed-deterministic 1-draw-call GPU instanced grass field (auto-skipped on LOW_POWER student views)
    const grassStyle = resolveGrassStyleForSeed(townSeed);
    const townGrassMask = buildTownGrassMask(town.buildingsList, -0.08, town.grassObstacleRects);
    grassField = createClassroomGrassField({
      style: grassStyle,
      biome: 'TEMPERATE',
      gpuProfile,
      isStudentView: isStudentMode,
      maskTexture: townGrassMask.texture,
      maskBounds: townGrassMask.bounds,
      outsideMaskDensity: 1.0,
      outsideMaskY: -0.08,
      checkerCellMeters: 6.0,
      volumetricFogUniforms,
      name: 'Town3DStageGrassField',
    });
    if (grassField) {
      scene.add(grassField.mesh);
      townGrassMaskTex = townGrassMask.texture;
    } else {
      townGrassMask.texture.dispose();
    }

    // Collect town weather materials, patch wet puddles & chain volumetric height fog
    const weatherMaterials: SceneMaterialBuckets = collectSceneWeatherMaterials(town.buildingsGroup);
    applyAtmosphereToMaterials(weatherMaterials, initAtmos);
    for (let i = 0; i < weatherMaterials.roadMaterials.length; i++) {
      patchWetPuddleMaterial(weatherMaterials.roadMaterials[i], wetPuddleUniforms, {
        puddleScale: 0.18,
        maxPuddleCoverage: 0.75,
        fresnelStrength: 0.56,
      });
    }

    // Automatic hardware-tiered Post-FX (HDR Selective Bloom + Rain Color Grading)
    postFX = createClassroomPostFX(renderer, scene, camera, gpuProfile, {
      isStudentView: isStudentMode,
      bloomThreshold: 1.08,
      bloomStrength: 0.34,
      bloomRadius: 0.42,
      onDegrade: () => roadReflector?.setEnabled(false),
    });

    // Tier-3 Desktop Wet-Street Planar Reflector (hidden automatically when dry)
    roadReflector = createClassroomPlanarReflector({
      geometry: new THREE.PlaneGeometry(148, 148),
      gpuProfile,
      isStudentView: isStudentMode,
      textureSize: 512,
      color: 0x94a3b8,
      maxOpacity: 0.32,
      puddleMasked: true,
      puddleScale: 0.16,
      name: 'Town3DStageWetRoadReflector',
    });
    if (roadReflector) {
      roadReflector.mesh.rotation.x = -Math.PI / 2;
      roadReflector.mesh.position.set(0, 0.015, 0);
      roadReflector.setWetness(initWeatherPreset.wetness);
      scene.add(roadReflector.mesh);
    }

    const syncAtmosphere = (tod: TimeOfDay, w: WeatherMode) => {
      const a = getCompositeAtmosphere(tod, w);
      const wp = WEATHER_PRESETS[w];
      if (scene.background instanceof THREE.Color) {
        scene.background.setHex(a.skyColor);
      }
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.setHex(a.fogColor);
        scene.fog.density = a.fogDensity;
      }
      scene.environmentIntensity = a.environmentIntensity;
      renderer.toneMappingExposure = a.toneMappingExposure;

      hemi.color.setHex(a.hemiSkyColor);
      hemi.groundColor.setHex(a.hemiGroundColor);
      hemi.intensity = a.hemiIntensity + (tod === 'NIGHT' ? 0.15 : 0.35);
      baseHemiIntensity = hemi.intensity;

      dir.color.setHex(a.sunColor);
      dir.intensity = a.sunIntensity;
      dir.position.set(a.sunPosition[0], a.sunPosition[1], a.sunPosition[2]);
      baseDirIntensity = dir.intensity;

      groundMat.color.setHex(a.groundColor);
      updateAtmosphericSkybox(skybox, tod, a.skyboxTintHex);
      applyAtmosphereToMaterials(weatherMaterials, a);
      grassField?.setAtmosphere({
        groundTintHex: a.groundColor,
        hemiSkyHex: a.hemiSkyColor,
        sunColorHex: a.sunColor,
        sunIntensity: a.sunIntensity,
        nightLightFactor: a.streetlightLevel,
        windMultiplier:
          w === 'HEAVY_RAIN' || w === 'HEAVY_SNOW'
            ? 2.1
            : w === 'LIGHT_RAIN' || w === 'LIGHT_SNOW'
            ? 1.45
            : 1.0,
        snowCover: w === 'HEAVY_SNOW' ? 0.65 : w === 'LIGHT_SNOW' ? 0.28 : 0.0,
      });
      treeFoliageUniforms.uTreeWindAmp.value =
        w === 'HEAVY_RAIN' || w === 'HEAVY_SNOW'
          ? 0.30
          : w === 'LIGHT_RAIN' || w === 'LIGHT_SNOW'
          ? 0.21
          : 0.13;
      treeFoliageUniforms.uTreeSnowCover.value =
        w === 'HEAVY_SNOW' ? 0.78 : w === 'LIGHT_SNOW' ? 0.35 : 0.0;

      syncVolumetricFogUniforms(volumetricFogUniforms, {
        fogHex: a.fogColor,
        sunColorHex: a.sunColor,
        sunDir: a.sunPosition,
        density: a.fogDensity,
      });
      wetPuddleUniforms.uWetness.value = wp.wetness;
      wetPuddleUniforms.uRainIntensity.value =
        w === 'HEAVY_RAIN' ? 1.0 : w === 'LIGHT_RAIN' ? 0.45 : 0.0;
      wetPuddleUniforms.uSkyTint.value.setHex(a.fogColor);

      roadReflector?.setWetness(wp.wetness);
      postFX?.setMood(
        computeMoodFromWeather({
          timeKind: tod,
          precipitation: w,
          nightLightFactor: a.streetlightLevel,
        })
      );

      if (activePrecipId !== w) {
        if (precipSystem) {
          scene.remove(precipSystem.mesh);
          precipSystem.dispose();
          precipSystem = null;
        }
        if (w === 'LIGHT_RAIN' || w === 'HEAVY_RAIN' || w === 'LIGHT_SNOW' || w === 'HEAVY_SNOW') {
          const nextPrecip = createClassroomPrecipitationSystem(w, isLowPower);
          if (nextPrecip) {
            scene.add(nextPrecip.mesh);
            precipSystem = nextPrecip;
          }
        }
        activePrecipId = w;
      }
    };
    atmoSyncRef.current = syncAtmosphere;
    syncAtmosphere(timeOfDayRef.current, weatherRef.current);

    // Detailed articulated student avatar (used for local player in STUDENT_DRIVE & Gold winner in HOST_REPLAY)
    const detailedAvatar = buildPlayerAvatar();
    detailedAvatar.group.scale.set(1.25, 1.25, 1.25);
    scene.add(detailedAvatar.group);

    // Pooled InstancedMesh pair for all 30–40 multiplayer avatars (2 draw calls total!)
    const bodyGeo = new THREE.CylinderGeometry(0.36, 0.44, 1.15, 10);
    const headGeo = new THREE.SphereGeometry(0.38, 10, 10);
    const instBodyMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
    const instHeadMat = new THREE.MeshLambertMaterial({ color: '#ffdbac' });
    const instBodies = new THREE.InstancedMesh(bodyGeo, instBodyMat, MAX_INSTANCED_PLAYERS);
    const instHeads = new THREE.InstancedMesh(headGeo, instHeadMat, MAX_INSTANCED_PLAYERS);
    // Pre-initialize instanceColor buffer before first render so Three.js compiles USE_INSTANCING_COLOR
    const initColor = new THREE.Color('#3b82f6');
    for (let i = 0; i < MAX_INSTANCED_PLAYERS; i++) {
      instBodies.setColorAt(i, initColor);
    }
    if (instBodies.instanceColor) instBodies.instanceColor.needsUpdate = true;
    instBodies.count = 0;
    instHeads.count = 0;
    instBodies.frustumCulled = false;
    instHeads.frustumCulled = false;
    scene.add(instBodies, instHeads);

    // Gold winner highlight ring + Revealed Target golden beacon pillar
    const goldRing = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.35, 24),
      new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide })
    );
    goldRing.rotation.x = -Math.PI / 2;
    goldRing.position.y = 0.12;
    goldRing.visible = false;
    scene.add(goldRing);

    const targetBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.6, 18, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#facc15',
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
      })
    );
    targetBeacon.position.y = 9;
    targetBeacon.visible = false;
    scene.add(targetBeacon);

    // Chain volumetric height fog onto town, railway, ground, and avatars (skips skybox & reflector)
    applyVolumetricFogToObject3D(scene, volumetricFogUniforms);

    // Keyboard state for STUDENT_DRIVE (WASD/Arrows + Q/E 90° snap turns)
    const keys = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) {
        keys.add(e.code);
      } else if (
        !e.repeat &&
        !controlsLockedRef.current &&
        modeRef.current === 'STUDENT_DRIVE' &&
        (e.code === 'KeyQ' || e.code === 'KeyE')
      ) {
        localPoseRef.current.yaw = wrapAngleRad(
          localPoseRef.current.yaw + (e.code === 'KeyQ' ? Math.PI / 2 : -Math.PI / 2)
        );
      }
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // Resize observer (caches viewW/viewH to avoid 60 Hz DOM layout reads in animate loop)
    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      viewW = w;
      viewH = h;
      const aspect = viewW / Math.max(1, viewH);
      lastSingleAspect = aspect;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      renderer.setSize(viewW, viewH);
      postFX?.setSize(viewW, viewH);
    });
    ro.observe(container);

    // Scratch objects (zero GC in animation loop)
    const dummy = new THREE.Object3D();
    const colorScratch = new THREE.Color();
    const camTargetPos = new THREE.Vector3();
    const camLookTarget = new THREE.Vector3();
    const camLookDesired = new THREE.Vector3();

    let rafId = 0;
    let lastTime = performance.now();
    let lowFpsAccumMs = 0;
    let disposed = false;

    const animate = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);

      const rawDt = Math.max(0.001, (now - lastTime) / 1000);
      const dt = Math.min(0.1, rawDt);
      lastTime = now;
      const elapsedSec = now * 0.001;

      // Adaptive Dynamic Resolution Scaling (DRS) across iPads & Intel Dynabooks
      trackFrameRate(rawDt);
      wetPuddleUniforms.uTime.value = elapsedSec;
      volumetricFogUniforms.uVFogTime.value = elapsedSec;
      treeFoliageUniforms.uTreeTime.value = elapsedSec;
      if (grassField) {
        const activeMode = modeRef.current;
        if (activeMode === 'STUDENT_DRIVE') {
          _grassAnchor.set(
            localPoseRef.current.x + Math.sin(localPoseRef.current.yaw) * 8,
            0,
            localPoseRef.current.z + Math.cos(localPoseRef.current.yaw) * 8
          );
          _grassPlayerPos.set(localPoseRef.current.x, 0, localPoseRef.current.z);
          grassField.update(elapsedSec, _grassAnchor, _grassPlayerPos);
        } else if (activeMode === 'GUIDE_FOLLOW' && guidePoseRef?.current) {
          _grassAnchor.set(guidePoseRef.current.x, 0, guidePoseRef.current.z);
          grassField.update(elapsedSec, _grassAnchor, null);
        } else if (cameraModeRef.current === 'OVERVIEW') {
          grassField.update(elapsedSec, _townOrigin, null);
        } else {
          _grassAnchor.copy(camera.position).lerp(_townOrigin, 0.5);
          grassField.update(elapsedSec, _grassAnchor, null);
        }
      }
      roadReflector?.setWetness(WEATHER_PRESETS[weatherRef.current].wetness, elapsedSec);
      skybox.position.copy(camera.position);
      let lightningGlow = 0;
      if (precipSystem) {
        lightningGlow = precipSystem.update(elapsedSec, camera.position);
        dir.intensity = baseDirIntensity + lightningGlow * 1.1;
        hemi.intensity = baseHemiIntensity + lightningGlow * 0.55;
      }
      postFX?.setMood({ lightningFlash: lightningGlow });
      postFX?.trackFrame(rawDt);

      // Student iPad FPS watchdog -> auto-fallback to 2D if struggling
      if (modeRef.current === 'STUDENT_DRIVE' && onFallbackRef.current) {
        if (dt > 1 / 17) {
          lowFpsAccumMs += dt * 1000;
          if (lowFpsAccumMs > 3200) {
            onFallbackRef.current();
            return;
          }
        } else {
          lowFpsAccumMs = Math.max(0, lowFpsAccumMs - dt * 500);
        }
      }

      const activeMode = modeRef.current;

      // Advance perimeter double-track commuter trains, flashing fumikiri lamps & spatial bell
      const listenerPos =
        activeMode === 'STUDENT_DRIVE'
          ? localPoseRef.current
          : activeMode === 'GUIDE_FOLLOW' && guidePoseRef?.current
          ? guidePoseRef.current
          : camera.position;
      const allowCrossingBell =
        !soundEffects.isMuted() &&
        !soundEffects.isQuietClassroomMode() &&
        activeMode !== 'HOST_REPLAY';
      perimeterRailway.update(now * 0.001, listenerPos.x, listenerPos.z, allowCrossingBell);

      if (activeMode === 'STUDENT_DRIVE') {
        detailedAvatar.group.visible = true;
        instBodies.count = 0;
        instHeads.count = 0;
        goldRing.visible = false;
        const tPos = revealedTargetRef.current;
        if (showTargetBeaconRef.current && tPos) {
          targetBeacon.visible = true;
          targetBeacon.position.set(tPos[0], 9.5 + Math.sin(now * 0.003) * 0.8, tPos[2]);
          targetBeacon.rotation.y += dt * 1.4;
        } else {
          targetBeacon.visible = false;
        }

        const pose = localPoseRef.current;
        let isMoving = false;
        if (!controlsLockedRef.current) {
          let forward = 0;
          let turn = 0;
          if (keys.has('KeyW') || keys.has('ArrowUp')) forward += 1;
          if (keys.has('KeyS') || keys.has('ArrowDown')) forward -= 0.7;
          if (keys.has('KeyA') || keys.has('ArrowLeft')) turn += 1;
          if (keys.has('KeyD') || keys.has('ArrowRight')) turn -= 1;

          if (joystickRef?.current) {
            const jx = joystickRef.current.x;
            const jy = joystickRef.current.y;
            if (Math.abs(jx) > 0.08 || Math.abs(jy) > 0.08) {
              turn -= jx * 1.1;
              forward += jy;
            }
          }

          pose.yaw += turn * TURN_SPEED * dt;
          if (Math.abs(forward) > 0.01) {
            isMoving = true;
            const nextX = pose.x + Math.sin(pose.yaw) * forward * MOVE_SPEED * dt;
            const nextZ = pose.z + Math.cos(pose.yaw) * forward * MOVE_SPEED * dt;
            const [clampedX, clampedZ] = clampToWalkableCorridor(nextX, nextZ);
            pose.x = clampedX;
            pose.z = clampedZ;
          }
        }

        detailedAvatar.group.position.set(pose.x, 0, pose.z);
        detailedAvatar.group.rotation.y = pose.yaw;
        detailedAvatar.updateAnimation(isMoving, dt, 1.35, 'RUN');

        const lastEmit = lastEmitRef.current;
        if (
          Number.isNaN(lastEmit.x) ||
          Math.hypot(pose.x - lastEmit.x, pose.z - lastEmit.z) > 0.01 ||
          Math.abs(wrapAngleRad(pose.yaw - lastEmit.yaw)) > 0.005
        ) {
          lastEmit.x = pose.x;
          lastEmit.z = pose.z;
          lastEmit.yaw = pose.yaw;
          onLocalPoseRef.current?.(pose.x, pose.z, pose.yaw);
        }

        const isIso = studentCameraStyleRef.current === 'ISO';
        const isPortrait = camera.aspect < 0.95;
        const desiredFov = isIso ? (isPortrait ? ISO_PORTRAIT_FOV : ISO_LANDSCAPE_FOV) : 52;
        if (Math.abs(camera.fov - desiredFov) > 0.15) {
          camera.fov += (desiredFov - camera.fov) * (1 - Math.exp(-7 * dt));
          camera.updateProjectionMatrix();
        }
        if (scene.fog instanceof THREE.Fog) {
          scene.fog.near = isIso ? 120 : 95;
          scene.fog.far = isIso ? 300 : 230;
        }

        if (isIso) {
          // Smooth Courier-Field style Heading-Up Telephoto Isometric Chase + Round-Start Bird's-Eye Swoop
          swoopElapsedRef.current = Math.min(ISO_SWOOP_DURATION_SEC, swoopElapsedRef.current + dt);
          const swoopT = Math.min(1, swoopElapsedRef.current / ISO_SWOOP_DURATION_SEC);
          const swoopEase = 1 - Math.pow(1 - swoopT, 3);
          const extraBack = (1 - swoopEase) * 20;
          const extraHeight = (1 - swoopEase) * 44;

          const yawAlpha = 1 - Math.exp(-5.5 * dt);
          isoCamYawRef.current = wrapAngleRad(
            isoCamYawRef.current + wrapAngleRad(pose.yaw - isoCamYawRef.current) * yawAlpha
          );
          const camYaw = isoCamYawRef.current;

          const leadX = pose.x + Math.sin(camYaw) * ISO_LOOK_AHEAD * swoopEase;
          const leadZ = pose.z + Math.cos(camYaw) * ISO_LOOK_AHEAD * swoopEase;
          camLookDesired.set(leadX, 1.0, leadZ);
          camLookTarget.lerp(camLookDesired, 1 - Math.exp(-9 * dt));
          const backDist = (isPortrait ? ISO_BACK_DIST * 1.08 : ISO_BACK_DIST) + extraBack;
          const upHeight = (isPortrait ? ISO_UP_HEIGHT * 1.08 : ISO_UP_HEIGHT) + extraHeight;
          camTargetPos.set(
            camLookTarget.x - Math.sin(camYaw) * backDist,
            camLookTarget.y + upHeight,
            camLookTarget.z - Math.cos(camYaw) * backDist
          );
          camera.position.lerp(camTargetPos, 1 - Math.exp(-9 * dt));
          camera.lookAt(camLookTarget);
        } else {
          // Street-level over-the-shoulder chase camera
          const backDist = 7.8;
          const height = 4.6;
          camTargetPos.set(
            pose.x - Math.sin(pose.yaw) * backDist,
            height,
            pose.z - Math.cos(pose.yaw) * backDist
          );
          camera.position.lerp(camTargetPos, 1 - Math.exp(-8 * dt));
          camLookTarget.set(
            pose.x + Math.sin(pose.yaw) * 6.5,
            1.6,
            pose.z + Math.cos(pose.yaw) * 6.5
          );
          camera.lookAt(camLookTarget);
        }
      } else if (activeMode === 'GUIDE_FOLLOW') {
        detailedAvatar.group.visible = true;
        instBodies.count = 0;
        instHeads.count = 0;

        const gPose = guidePoseRef?.current ?? {
          x: spawnPos[0],
          z: spawnPos[1],
          yaw: spawnHeading,
          isMoving: false,
        };

        detailedAvatar.group.position.set(gPose.x, 0, gPose.z);
        detailedAvatar.group.rotation.y = gPose.yaw;
        detailedAvatar.updateAnimation(gPose.isMoving, dt, 1.25, 'RUN');

        goldRing.visible = true;
        goldRing.position.set(gPose.x, 0.14, gPose.z);

        const tPos = revealedTargetRef.current;
        if (tPos) {
          targetBeacon.visible = true;
          targetBeacon.position.set(tPos[0], 10.5 + Math.sin(now * 0.003) * 0.9, tPos[2]);
          targetBeacon.rotation.y += dt * 1.6;
        } else {
          targetBeacon.visible = false;
        }

        const gStyle = guideCameraStyleRef.current;
        const isPortrait = camera.aspect < 0.95;
        const desiredFov = gStyle === 'ISO' ? (isPortrait ? ISO_PORTRAIT_FOV : ISO_LANDSCAPE_FOV) : 52;
        if (Math.abs(camera.fov - desiredFov) > 0.15) {
          camera.fov += (desiredFov - camera.fov) * (1 - Math.exp(-7 * dt));
          camera.updateProjectionMatrix();
        }
        if (scene.fog instanceof THREE.Fog) {
          scene.fog.near = gStyle === 'ISO' || gStyle === 'DIORAMA' ? 130 : 95;
          scene.fog.far = gStyle === 'ISO' || gStyle === 'DIORAMA' ? 320 : 230;
        }

        if (gStyle === 'DIORAMA') {
          const midX = tPos ? (gPose.x + tPos[0]) * 0.5 : gPose.x;
          const midZ = tPos ? (gPose.z + tPos[2]) * 0.5 : gPose.z;
          const span = tPos ? Math.max(36, Math.hypot(tPos[0] - gPose.x, tPos[2] - gPose.z) * 1.15) : 52;
          camTargetPos.set(midX, Math.min(86, span * 1.05), midZ + Math.min(64, span * 0.85));
          camera.position.lerp(camTargetPos, 1 - Math.exp(-4.5 * dt));
          camLookTarget.set(midX, 1.0, midZ);
          camera.lookAt(camLookTarget);
        } else if (gStyle === 'ISO') {
          const yawAlpha = 1 - Math.exp(-5.0 * dt);
          isoCamYawRef.current = wrapAngleRad(
            isoCamYawRef.current + wrapAngleRad(gPose.yaw - isoCamYawRef.current) * yawAlpha
          );
          const camYaw = isoCamYawRef.current;
          const leadX = gPose.x + Math.sin(camYaw) * ISO_LOOK_AHEAD;
          const leadZ = gPose.z + Math.cos(camYaw) * ISO_LOOK_AHEAD;
          camLookDesired.set(leadX, 1.0, leadZ);
          camLookTarget.lerp(camLookDesired, 1 - Math.exp(-8 * dt));
          camTargetPos.set(
            camLookTarget.x - Math.sin(camYaw) * (ISO_BACK_DIST + 4),
            camLookTarget.y + (ISO_UP_HEIGHT + 5),
            camLookTarget.z - Math.cos(camYaw) * (ISO_BACK_DIST + 4)
          );
          camera.position.lerp(camTargetPos, 1 - Math.exp(-7 * dt));
          camera.lookAt(camLookTarget);
        } else {
          // Street-level guide camera directly behind the tourist so left/right buildings match their view
          const backDist = 8.8;
          const height = 5.4;
          camTargetPos.set(
            gPose.x - Math.sin(gPose.yaw) * backDist,
            height,
            gPose.z - Math.cos(gPose.yaw) * backDist
          );
          camera.position.lerp(camTargetPos, 1 - Math.exp(-6.5 * dt));
          camLookTarget.set(
            gPose.x + Math.sin(gPose.yaw) * 8.5,
            1.7,
            gPose.z + Math.cos(gPose.yaw) * 8.5
          );
          camera.lookAt(camLookTarget);
        }
      } else if (activeMode === 'HOST_BROADCAST') {
        detailedAvatar.group.visible = false;
        goldRing.visible = false;
        targetBeacon.visible = false;

        const players = livePlayersRef?.current ?? [];
        const count = Math.min(MAX_INSTANCED_PLAYERS, players.length);
        instBodies.count = count;
        instHeads.count = count;

        let leaderPose: LiveAvatarPose | null = null;
        for (let i = 0; i < count; i++) {
          const p = players[i];
          if (p.playerId === leaderIdRef.current || (!leaderPose && i === 0)) {
            leaderPose = p;
          }
          dummy.position.set(p.x, 0.72, p.z);
          dummy.rotation.set(0, p.yaw, 0);
          dummy.scale.set(1.25, 1.25, 1.25);
          dummy.updateMatrix();
          instBodies.setMatrixAt(i, dummy.matrix);
          colorScratch.set(p.color || '#3b82f6');
          instBodies.setColorAt(i, colorScratch);

          dummy.position.set(p.x, 1.95, p.z);
          dummy.scale.set(1.25, 1.25, 1.25);
          dummy.updateMatrix();
          instHeads.setMatrixAt(i, dummy.matrix);
        }
        instBodies.instanceMatrix.needsUpdate = true;
        if (instBodies.instanceColor) instBodies.instanceColor.needsUpdate = true;
        instHeads.instanceMatrix.needsUpdate = true;

        const cMode = cameraModeRef.current;
        if (cMode === 'MYSTERY_SKY') {
          const angle = now * 0.00025;
          camTargetPos.set(
            spawnPos[0] + Math.cos(angle) * 28,
            24,
            spawnPos[1] + Math.sin(angle) * 28
          );
          camera.position.lerp(camTargetPos, 1 - Math.exp(-3 * dt));
          camera.lookAt(spawnPos[0], 1.5, spawnPos[1]);
        } else if (cMode === 'FOLLOW_LEADER' && leaderPose) {
          camTargetPos.set(leaderPose.x - 14, 18, leaderPose.z + 16);
          camera.position.lerp(camTargetPos, 1 - Math.exp(-4 * dt));
          camera.lookAt(leaderPose.x, 1.5, leaderPose.z);
        } else {
          // OVERVIEW: gentle wide aerial orbit of the full town
          const angle = now * 0.00008;
          camTargetPos.set(Math.sin(angle) * 85, 78, Math.cos(angle) * 85);
          camera.position.lerp(camTargetPos, 1 - Math.exp(-2.5 * dt));
          camera.lookAt(0, 0, 0);
        }
      } else if (activeMode === 'HOST_REPLAY') {
        const rec = replayRecordingRef.current;
        const targetPos = revealedTargetRef.current;

        if (targetPos) {
          targetBeacon.visible = true;
          targetBeacon.position.set(targetPos[0], 9, targetPos[2]);
          targetBeacon.rotation.y += dt * 1.4;
        } else {
          targetBeacon.visible = false;
        }

        if (rec && rec.tracks.length > 0) {
          // Conditional 0.5x photo-finish slow-motion ONLY when Silver is within 1.5s of Gold
          const inPhotoFinishWindow =
            rec.isPhotoFinish &&
            rec.goldFinishMs != null &&
            replayClockMsRef.current >= Math.max(0, rec.goldFinishMs - 2000) &&
            replayClockMsRef.current <= rec.goldFinishMs + 600;

          const speed = inPhotoFinishWindow ? 0.5 : 2.2;
          replayClockMsRef.current += dt * 1000 * speed;
          const totalDur = Math.max(2500, rec.durationMs + 1500);
          if (replayClockMsRef.current > totalDur) {
            replayClockMsRef.current = 0; // Loop smoothly
          }

          const trackedId = rec.goldPlayerId ?? rec.tracks[0].playerId;
          let goldX = targetPos ? targetPos[0] : 0;
          let goldZ = targetPos ? targetPos[2] : 0;
          let goldYaw = 0;
          let foundGold = false;
          let instIdx = 0;

          for (let i = 0; i < rec.tracks.length && instIdx < MAX_INSTANCED_PLAYERS; i++) {
            const track = rec.tracks[i];
            const [x, z, yaw] = sampleTrackAt(track.frames, replayClockMsRef.current);
            const isGold = track.playerId === trackedId;

            if (isGold) {
              goldX = x;
              goldZ = z;
              goldYaw = yaw;
              foundGold = true;
              continue; // Render Gold winner with the detailed articulated avatar!
            }

            const scale = 1.25;
            dummy.position.set(x, 0.72 * scale, z);
            dummy.rotation.set(0, yaw, 0);
            dummy.scale.set(scale, scale, scale);
            dummy.updateMatrix();
            instBodies.setMatrixAt(instIdx, dummy.matrix);
            colorScratch.set(track.color || '#3b82f6');
            instBodies.setColorAt(instIdx, colorScratch);

            dummy.position.set(x, 1.55 * scale, z);
            dummy.scale.set(scale, scale, scale);
            dummy.updateMatrix();
            instHeads.setMatrixAt(instIdx, dummy.matrix);
            instIdx++;
          }

          instBodies.count = instIdx;
          instHeads.count = instIdx;
          instBodies.instanceMatrix.needsUpdate = true;
          if (instBodies.instanceColor) instBodies.instanceColor.needsUpdate = true;
          instHeads.instanceMatrix.needsUpdate = true;

          if (foundGold) {
            detailedAvatar.group.visible = true;
            detailedAvatar.group.position.set(goldX, 0, goldZ);
            detailedAvatar.group.rotation.y = goldYaw;
            detailedAvatar.updateAnimation(true, dt * speed, 1.4, 'RUN');
            goldRing.visible = true;
            goldRing.position.set(goldX, 0.14, goldZ);
          } else {
            detailedAvatar.group.visible = false;
            goldRing.visible = false;
          }

          // 1. CHASE DRONE (Primary camera): steep ~60° isometric follow behind Gold (never blocked by buildings!)
          camTargetPos.set(goldX - 13, 24, goldZ + 14);
          camera.position.lerp(camTargetPos, 1 - Math.exp(-5 * dt));
          camLookTarget.set(goldX, 1.4, goldZ);
          camera.lookAt(camLookTarget);

          // 2. BIRD'S-EYE DRONE: auto-framed from Start (bottom) to Destination (top)
          if (targetPos) {
            const sx = spawnPos[0];
            const sz = spawnPos[1];
            const tx = targetPos[0];
            const tz = targetPos[2];
            const midX = (sx + tx) * 0.5;
            const midZ = (sz + tz) * 0.5;
            const dx = tx - sx;
            const dz = tz - sz;
            const span = Math.max(24, Math.hypot(dx, dz));
            const ux = span > 0.1 ? dx / span : 0;
            const uz = span > 0.1 ? dz / span : -1;
            const height = Math.min(135, Math.max(48, span * 1.25));

            birdCam.up.set(ux, 0, uz);
            birdCam.position.set(
              midX - ux * (span * 0.12),
              height,
              midZ - uz * (span * 0.12)
            );
            birdCam.lookAt(midX, 0, midZ);
          } else {
            birdCam.up.set(0, 1, 0);
            birdCam.position.set(0, 125, 18);
            birdCam.lookAt(0, 0, 0);
          }

          // 3. FINISH LINE CAM: street-level hover right in front of destination waiting for finishers
          if (targetPos) {
            finishCam.position.set(targetPos[0] + 10, 7.5, targetPos[2] + 11);
            finishCam.lookAt(targetPos[0], 1.8, targetPos[2]);
          }

          // 4. ACTION CAM: tight over-the-shoulder chase behind Gold
          actionCam.position.set(
            goldX - Math.sin(goldYaw) * 6.5,
            3.8,
            goldZ - Math.cos(goldYaw) * 6.5
          );
          actionCam.lookAt(
            goldX + Math.sin(goldYaw) * 8,
            1.6,
            goldZ + Math.cos(goldYaw) * 8
          );

          const w = viewW;
          const h = viewH;
          const layout = replayLayoutRef.current;

          if (layout === '2') {
            const halfW = Math.floor(w / 2);
            renderer.setScissorTest(true);

            // Left: Chase Drone (Gold)
            camera.aspect = halfW / Math.max(1, h);
            camera.updateProjectionMatrix();
            lastSingleAspect = camera.aspect;
            renderer.setViewport(0, 0, halfW, h);
            renderer.setScissor(0, 0, halfW, h);
            renderer.render(scene, camera);

            // Right: Full-Town Bird's-Eye
            birdCam.aspect = (w - halfW) / Math.max(1, h);
            birdCam.updateProjectionMatrix();
            renderer.setViewport(halfW, 0, w - halfW, h);
            renderer.setScissor(halfW, 0, w - halfW, h);
            renderer.render(scene, birdCam);

            renderer.setScissorTest(false);
            return;
          }

          if (layout === '4') {
            const halfW = Math.floor(w / 2);
            const halfH = Math.floor(h / 2);
            const qAspect = halfW / Math.max(1, halfH);
            renderer.setScissorTest(true);

            // Top-Left: Chase Drone (Gold)
            camera.aspect = qAspect;
            camera.updateProjectionMatrix();
            lastSingleAspect = qAspect;
            renderer.setViewport(0, halfH, halfW, h - halfH);
            renderer.setScissor(0, halfH, halfW, h - halfH);
            renderer.render(scene, camera);

            // Top-Right: Full-Town Bird's-Eye
            birdCam.aspect = qAspect;
            birdCam.updateProjectionMatrix();
            renderer.setViewport(halfW, halfH, w - halfW, h - halfH);
            renderer.setScissor(halfW, halfH, w - halfW, h - halfH);
            renderer.render(scene, birdCam);

            // Bottom-Left: Finish Line Street Cam
            finishCam.aspect = qAspect;
            finishCam.updateProjectionMatrix();
            renderer.setViewport(0, 0, halfW, halfH);
            renderer.setScissor(0, 0, halfW, halfH);
            renderer.render(scene, finishCam);

            // Bottom-Right: Over-the-Shoulder Action Cam (Gold)
            actionCam.aspect = qAspect;
            actionCam.updateProjectionMatrix();
            renderer.setViewport(halfW, 0, w - halfW, halfH);
            renderer.setScissor(halfW, 0, w - halfW, halfH);
            renderer.render(scene, actionCam);

            renderer.setScissorTest(false);
            return;
          }

          // '1' Single full-screen Chase Drone
          const singleAspect = w / Math.max(1, h);
          if (Math.abs(lastSingleAspect - singleAspect) > 0.0001) {
            camera.aspect = singleAspect;
            camera.updateProjectionMatrix();
            lastSingleAspect = singleAspect;
          }
          renderer.setScissorTest(false);
          renderer.setViewport(0, 0, w, h);
          if (postFX) {
            postFX.render();
          } else {
            renderer.render(scene, camera);
          }
          return;
        } else {
          detailedAvatar.group.visible = false;
          instBodies.count = 0;
          instHeads.count = 0;
          goldRing.visible = false;
          if (targetPos) {
            camera.position.set(targetPos[0] + 18, 26, targetPos[2] + 22);
            camera.lookAt(targetPos[0], 2, targetPos[2]);
          }
        }
      }

      const singleAspect = viewW / Math.max(1, viewH);
      if (Math.abs(lastSingleAspect - singleAspect) > 0.0001) {
        camera.aspect = singleAspect;
        camera.updateProjectionMatrix();
        lastSingleAspect = singleAspect;
      }
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, viewW, viewH);
      if (postFX) {
        postFX.render();
      } else {
        renderer.render(scene, camera);
      }
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      atmoSyncRef.current = null;
      if (precipSystem) {
        scene.remove(precipSystem.mesh);
        precipSystem.dispose();
        precipSystem = null;
      }
      if (roadReflector) {
        scene.remove(roadReflector.mesh);
        roadReflector.dispose();
        roadReflector = null;
      }
      if (grassField) {
        scene.remove(grassField.mesh);
        grassField.dispose();
        grassField = null;
      }
      if (townGrassMaskTex) {
        townGrassMaskTex.dispose();
        townGrassMaskTex = null;
      }
      if (postFX) {
        postFX.dispose();
        postFX = null;
      }
      envHandle.dispose();
      perimeterRailway.dispose();
      disposeObject3D(scene);
      cleanup();
    };
  }, [townSeed, customLayout, schoolId, lowPower]);

  // Sync dynamic timeOfDay & weather without rebuilding the WebGL scene
  useEffect(() => {
    atmoSyncRef.current?.(timeOfDay, weather);
  }, [timeOfDay, weather]);

  return (
    <div className={`w-full h-full relative overflow-hidden ${className}`}>
      <div ref={containerRef} className="w-full h-full" />

      {/* Broadcast Split-Screen Dividers & Camera Labels during HOST_REPLAY */}
      {mode === 'HOST_REPLAY' && replayLayout === '2' && (
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute inset-y-0 left-1/2 w-0.5 bg-white/50 shadow" />
          <span className="absolute bottom-2.5 left-3 px-2.5 py-1 rounded-lg bg-slate-950/75 text-white text-[11px] font-black tracking-wide backdrop-blur">
            🚁 CHASE DRONE (🥇 1ST)
          </span>
          <span className="absolute bottom-2.5 left-[calc(50%+12px)] px-2.5 py-1 rounded-lg bg-slate-950/75 text-white text-[11px] font-black tracking-wide backdrop-blur">
            🦅 TOWN BIRD&apos;S-EYE
          </span>
        </div>
      )}

      {mode === 'HOST_REPLAY' && replayLayout === '4' && (
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute inset-y-0 left-1/2 w-0.5 bg-white/50 shadow" />
          <div className="absolute inset-x-0 top-1/2 h-0.5 bg-white/50 shadow" />
          <span className="absolute bottom-[calc(50%+8px)] left-3 px-2 py-0.5 rounded-lg bg-slate-950/75 text-white text-[10px] font-black backdrop-blur">
            🚁 CHASE DRONE (🥇 1ST)
          </span>
          <span className="absolute bottom-[calc(50%+8px)] left-[calc(50%+10px)] px-2 py-0.5 rounded-lg bg-slate-950/75 text-white text-[10px] font-black backdrop-blur">
            🦅 TOWN BIRD&apos;S-EYE
          </span>
          <span className="absolute bottom-2 left-3 px-2 py-0.5 rounded-lg bg-slate-950/75 text-white text-[10px] font-black backdrop-blur">
            🏁 FINISH LINE CAM
          </span>
          <span className="absolute bottom-2 left-[calc(50%+10px)] px-2 py-0.5 rounded-lg bg-slate-950/75 text-white text-[10px] font-black backdrop-blur">
            🏃 ACTION CAM (🥇 1ST)
          </span>
        </div>
      )}
    </div>
  );
};
