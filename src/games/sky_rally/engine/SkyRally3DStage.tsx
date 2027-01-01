import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  createClassroomRenderer,
  createRoomEnvironmentPMREM,
} from '@/utils/classroom3d';
import {
  createWetPuddleUniforms,
  patchWetPuddleMaterial,
} from '@/utils/classroomPbrTextures';
import {
  createVolumetricFogUniforms,
  applyVolumetricFogToObject3D,
} from '@/utils/classroomVolumetricFog';
import {
  createClassroomPostFX,
  type ClassroomPostFXHandle,
} from '@/utils/classroomPostFX';
import { buildTownFromLayout, generateRandomTown, type TownLayout, type TownMap } from '../../town_navigator/townGenerator';
import { buildPerimeterScenery } from '../../town_navigator/environmentScenery';
import { createPerimeterRailwayController } from '../../town_navigator/perimeterRailway';
import { collectSceneWeatherMaterials } from '../../town_navigator/weatherAndTimeSystem';
import type { KartThemeId } from '../../suzuka_grand_prix/kartPresets';
import {
  ARENA_HALF_EXTENT,
  BASE_CRUISE_SPEED,
  buildCorridorSpline,
  createInitialPlanePose,
  findTriggeredRing,
  sampleCorridorFrame,
  stepFlightPhysics,
  triggerCorrectRingBoost,
  triggerTurbulencePenalty,
  wrapAngleRad,
} from './flightPhysics';
import {
  applyAircraftTheme,
  buildPilotNameplateSprite,
  buildProceduralAircraft,
  type BuiltAircraft,
} from './planeBuilder';
import {
  buildSkyRingNode,
  SkyBurstParticles,
  type RingVisualNode,
} from './skyRingBuilder';
import {
  applySkyRallyAtmosphere,
  createSkyRallyPrecipitation,
  createSkyRallySkyDome,
  type SkyAtmosphereTargets,
  type SkyPrecipitationSystem,
} from './skyAtmosphere';
import {
  RING_SHAPE_SYMBOLS,
  resolveSkyAtmosphereSettings,
  type SkyAircraftPaintMode,
  type SkyAircraftType,
  type SkyCameraMode,
  type SkyCloudCoverId,
  type SkyFlightInput,
  type SkyFlightMode,
  type SkyPlanePose,
  type SkyPrecipitationId,
  type SkyPromptMode,
  type SkyRemotePlane,
  type SkyRingTarget,
  type SkyTimeOfDayId,
  type SkyWeatherPreset,
} from './types';
import type { SkyLoadStage } from '../SkyPreFlightSplash';

export interface SkyHudTelemetrySnapshot {
  speed: number;
  altitude: number;
  boostCharge: number;
  boosting: boolean;
  stalled: boolean;
  returningToZone: boolean;
  uTurning: boolean;
  x: number;
  z: number;
  heading: number;
}

export interface SkyRally3DStageProps {
  townSeed: number;
  /** Optional custom Mayor Mode TownLayout to fly over (SimCity 2000 -> SimCopter!) */
  customLayout?: TownLayout | null;
  schoolId?: string;
  flightMode: SkyFlightMode;
  promptMode: SkyPromptMode;
  weather: SkyWeatherPreset;
  timeOfDay?: SkyTimeOfDayId;
  cloudCover?: SkyCloudCoverId;
  precipitation?: SkyPrecipitationId;
  /** Normalized 0..1 progression for LE_MANS_CYCLE (0 = Sunrise, 1 = Midnight) */
  leMansProgress?: number;
  cameraMode: SkyCameraMode;
  /** Local pilot controls (ignored in Host spectator modes) */
  inputRef?: React.MutableRefObject<SkyFlightInput>;
  /** Local aircraft look */
  aircraftType?: SkyAircraftType;
  aircraftPaintMode?: SkyAircraftPaintMode;
  themeId?: KartThemeId;
  /** Active rings rendered in the sky */
  rings: SkyRingTarget[];
  /** Remote classmates (from Firebase RTDB or AI wingmen) */
  remotePlanes?: SkyRemotePlane[];
  /** Whether flight simulation is actively moving */
  isFlying: boolean;
  /** Student / low-power optimization */
  lowPower?: boolean;
  /** Show helper radar pulse on correct target (easy mode) */
  showRadarHint?: boolean;
  /** Spawn angle radians for All-Range variety */
  spawnAngleRad?: number;
  /** Callback when local pilot flies through an active ring */
  onRingTriggered?: (ring: SkyRingTarget) => void;
  /** Callback when local corridor plane passes a gate index (for spawning next wave) */
  onCorridorProgress?: (splineT: number, pose: SkyPlanePose) => void;
  /** Throttled 5 Hz pose callback for Firebase RTDB telemetry */
  onTelemetrySample?: (pose: SkyPlanePose) => void;
  /** Lightweight HUD metrics update (~10 Hz) */
  onHudMetrics?: (metrics: SkyHudTelemetrySnapshot) => void;
  /** External trigger counter to apply boost or turbulence visual/physics effect */
  effectSignal?: { seq: number; kind: 'CORRECT' | 'TURBULENCE'; x?: number; y?: number; z?: number };
  /** Show corner 2D All-Range radar overlay */
  showRadar?: boolean;
  /** Increment or change (e.g., round startedAt timestamp) to reset plane pose & ring cooldowns */
  resetSignal?: number;
  /** Progress callback for the Pre-Flight loading splash screen */
  onLoadProgress?: (stage: SkyLoadStage) => void;
  /** Fires after the first real 3D frame has rendered (shaders compiled) */
  onSceneReady?: () => void;
}

const MAX_REMOTE_RENDERED_STUDENT = 8;
const MAX_REMOTE_RENDERED_HOST = 18;

export const SkyRally3DStage: React.FC<SkyRally3DStageProps> = ({
  townSeed,
  customLayout = null,
  schoolId = 'futakotamagawa',
  flightMode,
  promptMode,
  weather,
  timeOfDay,
  cloudCover,
  precipitation,
  leMansProgress = 0,
  cameraMode,
  inputRef,
  aircraftType = 'JET',
  aircraftPaintMode = 'original',
  themeId = 'RED_COMET',
  rings,
  remotePlanes = [],
  isFlying,
  lowPower = false,
  showRadarHint = false,
  spawnAngleRad = 0,
  onRingTriggered,
  onCorridorProgress,
  onTelemetrySample,
  onHudMetrics,
  effectSignal,
  showRadar = true,
  resetSignal = 0,
  onLoadProgress,
  onSceneReady,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [radarState, setRadarState] = useState<{
    x: number;
    z: number;
    heading: number;
    returning: boolean;
  }>({ x: 0, z: 72, heading: 0, returning: false });

  const resolvedAtmo = resolveSkyAtmosphereSettings({
    weather,
    timeOfDay,
    cloudCover,
    precipitation,
  });

  // Latest prop refs to avoid tearing down WebGL on every React state update
  const flightModeRef = useRef(flightMode);
  flightModeRef.current = flightMode;
  const promptModeRef = useRef(promptMode);
  promptModeRef.current = promptMode;
  const timeOfDayRef = useRef<SkyTimeOfDayId>(resolvedAtmo.timeOfDay);
  timeOfDayRef.current = resolvedAtmo.timeOfDay;
  const cloudCoverRef = useRef<SkyCloudCoverId>(resolvedAtmo.cloudCover);
  cloudCoverRef.current = resolvedAtmo.cloudCover;
  const precipitationRef = useRef<SkyPrecipitationId>(resolvedAtmo.precipitation);
  precipitationRef.current = resolvedAtmo.precipitation;
  const leMansProgressRef = useRef(leMansProgress);
  leMansProgressRef.current = Math.max(0, Math.min(1, leMansProgress));
  const displayedProgressRef = useRef(Math.max(0, Math.min(1, leMansProgress)));
  const cameraModeRef = useRef(cameraMode);
  cameraModeRef.current = cameraMode;
  const isFlyingRef = useRef(isFlying);
  isFlyingRef.current = isFlying;
  const aircraftTypeRef = useRef(aircraftType);
  aircraftTypeRef.current = aircraftType;
  const themeIdRef = useRef(themeId);
  themeIdRef.current = themeId;
  const aircraftPaintModeRef = useRef(aircraftPaintMode);
  aircraftPaintModeRef.current = aircraftPaintMode;
  const ringsRef = useRef(rings);
  ringsRef.current = rings;
  const remotePlanesRef = useRef(remotePlanes);
  remotePlanesRef.current = remotePlanes;
  const onRingTriggeredRef = useRef(onRingTriggered);
  onRingTriggeredRef.current = onRingTriggered;
  const onCorridorProgressRef = useRef(onCorridorProgress);
  onCorridorProgressRef.current = onCorridorProgress;
  const onTelemetrySampleRef = useRef(onTelemetrySample);
  onTelemetrySampleRef.current = onTelemetrySample;
  const onHudMetricsRef = useRef(onHudMetrics);
  onHudMetricsRef.current = onHudMetrics;
  const onLoadProgressRef = useRef(onLoadProgress);
  onLoadProgressRef.current = onLoadProgress;
  const onSceneReadyRef = useRef(onSceneReady);
  onSceneReadyRef.current = onSceneReady;

  const splineRef = useRef<THREE.CatmullRomCurve3>(buildCorridorSpline());
  const poseRef = useRef<SkyPlanePose>(
    createInitialPlanePose(flightMode, splineRef.current, spawnAngleRad)
  );
  const aircraftRef = useRef<BuiltAircraft | null>(null);
  const particlesRef = useRef<SkyBurstParticles | null>(null);
  const ringNodesRef = useRef<Map<string, RingVisualNode>>(new Map());
  const ringTriggerCooldownRef = useRef<Map<string, number>>(new Map());
  const lastRingVisualModeRef = useRef({ promptMode, flightMode });
  const ringsGroupRef = useRef<THREE.Group | null>(null);
  const sceneAtmosphereRef = useRef<
    (SkyAtmosphereTargets & { effectiveLowPower: boolean }) | null
  >(null);
  const precipSystemRef = useRef<SkyPrecipitationSystem | null>(null);
  const activePrecipIdRef = useRef<SkyPrecipitationId>('NONE');
  const baseHemiIntensityRef = useRef(1.05);
  const baseDirIntensityRef = useRef(1.35);
  const corridorGuideRef = useRef<THREE.Group | null>(null);
  const arenaBoundaryRef = useRef<THREE.Group | null>(null);

  // Reset plane pose & ring trigger cooldowns cleanly when switching flight mode, townSeed, or round
  useEffect(() => {
    poseRef.current = createInitialPlanePose(flightMode, splineRef.current, spawnAngleRad);
    ringTriggerCooldownRef.current.clear();
  }, [flightMode, townSeed, spawnAngleRad, resetSignal]);

  // Trigger external physics + starburst / turbulence particle effect
  const lastEffectSeqRef = useRef(0);
  useEffect(() => {
    if (!effectSignal || effectSignal.seq === lastEffectSeqRef.current) return;
    lastEffectSeqRef.current = effectSignal.seq;
    const pose = poseRef.current;
    if (effectSignal.kind === 'CORRECT') {
      triggerCorrectRingBoost(pose);
    } else {
      triggerTurbulencePenalty(pose);
    }
    particlesRef.current?.spawnBurst(
      effectSignal.x ?? pose.x,
      effectSignal.y ?? pose.y,
      effectSignal.z ?? pose.z,
      effectSignal.kind
    );
  }, [effectSignal]);

  // Sync Time-of-Day, Cloud Cover & Precipitation live without rebuilding the 3D town
  useEffect(() => {
    const targets = sceneAtmosphereRef.current;
    if (!targets) return;

    applySkyRallyAtmosphere(targets, {
      timeOfDay: resolvedAtmo.timeOfDay,
      cloudCover: resolvedAtmo.cloudCover,
      precipitation: resolvedAtmo.precipitation,
      leMansProgress: displayedProgressRef.current,
    });
    baseHemiIntensityRef.current = targets.hemi.intensity;
    baseDirIntensityRef.current = targets.dir.intensity;

    if (activePrecipIdRef.current !== resolvedAtmo.precipitation) {
      if (precipSystemRef.current) {
        targets.scene.remove(precipSystemRef.current.mesh);
        precipSystemRef.current.dispose();
        precipSystemRef.current = null;
      }
      const nextPrecip = createSkyRallyPrecipitation(
        resolvedAtmo.precipitation,
        targets.effectiveLowPower
      );
      if (nextPrecip) {
        targets.scene.add(nextPrecip.mesh);
        precipSystemRef.current = nextPrecip;
      }
      activePrecipIdRef.current = resolvedAtmo.precipitation;
    }
  }, [
    resolvedAtmo.timeOfDay,
    resolvedAtmo.cloudCover,
    resolvedAtmo.precipitation,
  ]);

  // Sync corridor vs all-range visual guides when mode toggles
  useEffect(() => {
    if (corridorGuideRef.current) {
      corridorGuideRef.current.visible = flightMode === 'CORRIDOR';
    }
    if (arenaBoundaryRef.current) {
      arenaBoundaryRef.current.visible = flightMode === 'ALL_RANGE';
    }
  }, [flightMode]);

  // Swap local aircraft model cleanly if silhouette or livery changes
  const playerMountRef = useRef<THREE.Group | null>(null);
  useEffect(() => {
    const mount = playerMountRef.current;
    if (!mount) return;
    if (aircraftRef.current) {
      mount.remove(aircraftRef.current.group);
      aircraftRef.current.dispose();
    }
    const built = buildProceduralAircraft(aircraftType, themeId, {
      hideLandingGear: true,
      paintMode: aircraftPaintModeRef.current,
    });
    mount.add(built.group);
    aircraftRef.current = built;
  }, [aircraftType]);

  useEffect(() => {
    if (aircraftRef.current) {
      applyAircraftTheme(aircraftRef.current, themeId, aircraftPaintMode);
    }
  }, [themeId, aircraftPaintMode]);

  // Sync active Sky-Rings diff efficiently against Three.js scene
  useEffect(() => {
    const group = ringsGroupRef.current;
    if (!group) return;
    const existing = ringNodesRef.current;
    const modeChanged =
      lastRingVisualModeRef.current.promptMode !== promptMode ||
      lastRingVisualModeRef.current.flightMode !== flightMode;
    lastRingVisualModeRef.current = { promptMode, flightMode };

    if (modeChanged) {
      for (const [, node] of existing.entries()) {
        group.remove(node.group);
        node.dispose();
      }
      existing.clear();
    }

    const nextIds = new Set(rings.map((r) => r.id));

    // Remove expired rings
    for (const [id, node] of existing.entries()) {
      if (!nextIds.has(id)) {
        group.remove(node.group);
        node.dispose();
        existing.delete(id);
      }
    }

    const showPillar = flightMode === 'ALL_RANGE';

    // Add new rings / update existing ring states
    for (const ring of rings) {
      let node = existing.get(ring.id);
      if (!node) {
        node = buildSkyRingNode(ring, promptMode, showPillar);
        group.add(node.group);
        existing.set(ring.id, node);
      }

      // Update visual state cleanly
      if (ring.state === 'CLAIMED') {
        node.group.visible = false;
      } else if (ring.state === 'GRACE_CLOSING') {
        node.group.visible = true;
        node.torusMat.color.set('#facc15').multiplyScalar(1.38);
        if (node.pillarMat) {
          node.pillarMat.color.set('#facc15');
          node.pillarMat.opacity = 0.28;
        }
      } else if (ring.state === 'TURBULENCE') {
        node.group.visible = true;
        node.torusMat.color.set('#94a3b8');
        if (node.pillarMat) {
          node.pillarMat.opacity = 0.05;
        }
      } else {
        node.group.visible = true;
        node.torusMat.color.set(ring.colorHex).multiplyScalar(1.38);
        if (node.pillarMat) {
          node.pillarMat.color.set(ring.colorHex);
          node.pillarMat.opacity = 0.16;
        }
      }
    }
  }, [rings, promptMode, flightMode]);

  // Main Three.js Scene + Town + Railway + Flight Loop (chunked & frame-yielded so loading splash paints immediately!)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    const cleanups: Array<() => void> = [];

    const yieldToPaint = () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          window.setTimeout(resolve, 16);
        });
      });

    const initScene = async () => {
      try {
        onLoadProgressRef.current?.('town');
        await yieldToPaint();
        if (cancelled) return;

        let postFX: ClassroomPostFXHandle | null = null;
        const {
          renderer,
          gpuProfile,
          cleanup: cleanupRenderer,
          trackFrameRate,
        } = createClassroomRenderer(container, {
          isStudentView: lowPower,
          alpha: false,
          onResize: (w, h, pr) => postFX?.setSize(w, h, pr),
          onPixelRatioChange: (pr) => {
            const w = container.clientWidth || 800;
            const h = Math.max(1, container.clientHeight || 450);
            postFX?.setSize(w, h, pr);
          },
        });
        cleanups.push(cleanupRenderer);

        const effectiveLowPower = lowPower || gpuProfile.isLowPower;
        renderer.shadowMap.enabled = false;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, effectiveLowPower ? 1.0 : 1.25));
        renderer.setSize(container.clientWidth || 800, container.clientHeight || 450);
        renderer.outputColorSpace = THREE.SRGBColorSpace;

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x9bd2fc);
        scene.fog = new THREE.Fog(0x9bd2fc, 145, 410);

        // Studio PBR Environment Reflections so aircraft, glass, and wet town roofs gleam
        const envHandle = createRoomEnvironmentPMREM(renderer, 0.04);
        scene.environment = envHandle.texture;
        scene.environmentIntensity = 0.45;
        cleanups.push(() => envHandle.dispose());

        const wetPuddleUniforms = createWetPuddleUniforms();
        const volumetricFogUniforms = createVolumetricFogUniforms({
          fogColor: 0x9bd2fc,
          sunColor: 0xfff5e0,
          density: 0.0019,
          baseHeight: 0,
          heightFalloff: 0.022,
          scatterStrength: 0.48,
          maxFactor: 0.82,
        });

        const aspect = (container.clientWidth || 800) / Math.max(1, container.clientHeight || 450);
        const camera = new THREE.PerspectiveCamera(60, aspect, 0.5, 520);

        const skyDome = createSkyRallySkyDome(440);
        scene.add(skyDome.mesh);
        cleanups.push(() => {
          scene.remove(skyDome.mesh);
          skyDome.dispose();
        });

        const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x86efac, 1.05);
        scene.add(hemi);
        const dir = new THREE.DirectionalLight(0xfff5e0, 1.35);
        dir.position.set(70, 120, 55);
        scene.add(dir);

        // Wide verdant basin floor extending smoothly toward foothills & Mt. Fuji
        const groundGeo = new THREE.PlaneGeometry(760, 760);
        const groundMat = new THREE.MeshLambertMaterial({ color: '#65a30d' });
        const ground = new THREE.Mesh(groundGeo, groundMat);
        ground.rotation.x = -Math.PI / 2;
        ground.position.y = -0.15;
        applyVolumetricFogToObject3D(ground, volumetricFogUniforms);
        scene.add(ground);
        cleanups.push(() => {
          groundGeo.dispose();
          groundMat.dispose();
        });

        // 1. Reuse existing statically-batched 3D Town (or student-built Mayor Mode town!)
        const town: TownMap = customLayout
          ? buildTownFromLayout(customLayout, {
              schoolId,
              enableDynamicShadows: false,
              lowPower: effectiveLowPower,
              aerialMode: true,
            })
          : generateRandomTown(townSeed, {
              schoolId,
              enableDynamicShadows: false,
              lowPower: effectiveLowPower,
              aerialMode: true,
            });
        const townMaterials = collectSceneWeatherMaterials(town.buildingsGroup);
        for (let i = 0; i < townMaterials.roadMaterials.length; i++) {
          patchWetPuddleMaterial(townMaterials.roadMaterials[i], wetPuddleUniforms, {
            puddleScale: 0.16,
            maxPuddleCoverage: 0.72,
            fresnelStrength: 0.56,
          });
        }
        applyVolumetricFogToObject3D(town.buildingsGroup, volumetricFogUniforms);
        scene.add(town.buildingsGroup);

        onLoadProgressRef.current?.('scenery');
        await yieldToPaint();
        if (cancelled) return;

        // 2. Reuse existing Perimeter Scenery (Mt. Fuji, Japanese Alps, Tokyo Skyline, clouds!)
        const perimeterScenery = buildPerimeterScenery({
          boundaryHalfSize: 69,
          includeBoundaryFence: false,
          includeRoadBarricades: false,
          lowPower: effectiveLowPower,
        });
        applyVolumetricFogToObject3D(perimeterScenery, volumetricFogUniforms);
        scene.add(perimeterScenery);

        // 3. Reuse existing Double-Track Animated Commuter Railway circling the town!
        const perimeterRailway = createPerimeterRailwayController(town.buildingsList, {
          lowPower: effectiveLowPower,
        });
        applyVolumetricFogToObject3D(perimeterRailway.group, volumetricFogUniforms);
        scene.add(perimeterRailway.group);
        cleanups.push(() => perimeterRailway.dispose());

        // 4. Scenic Corridor Guide Ribbons (visible in CORRIDOR mode)
        const corridorGuide = new THREE.Group();
        const spline = splineRef.current;
        const splineLength = spline.getLength();
        const ribbonPts = spline.getPoints(90);
        const ribbonGeo = new THREE.BufferGeometry().setFromPoints(ribbonPts);
        const ribbonMat = new THREE.LineBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.45,
        });
        const ribbonLine = new THREE.LineLoop(ribbonGeo, ribbonMat);
        corridorGuide.add(ribbonLine);
        corridorGuide.visible = flightModeRef.current === 'CORRIDOR';
        scene.add(corridorGuide);
        corridorGuideRef.current = corridorGuide;
        cleanups.push(() => {
          ribbonGeo.dispose();
          ribbonMat.dispose();
        });

        // 5. All-Range Square Sky-Zone Boundary Corner Beacons (visible in ALL_RANGE mode)
        const arenaBoundary = new THREE.Group();
        const bHalf = ARENA_HALF_EXTENT;
        const bPts = [
          new THREE.Vector3(-bHalf, 28, -bHalf),
          new THREE.Vector3(bHalf, 28, -bHalf),
          new THREE.Vector3(bHalf, 28, bHalf),
          new THREE.Vector3(-bHalf, 28, bHalf),
        ];
        const boundaryLineGeo = new THREE.BufferGeometry().setFromPoints(bPts);
        const boundaryLineMat = new THREE.LineBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.35,
        });
        const boundaryLoop = new THREE.LineLoop(boundaryLineGeo, boundaryLineMat);
        arenaBoundary.add(boundaryLoop);
        arenaBoundary.visible = flightModeRef.current === 'ALL_RANGE';
        scene.add(arenaBoundary);
        arenaBoundaryRef.current = arenaBoundary;
        cleanups.push(() => {
          boundaryLineGeo.dispose();
          boundaryLineMat.dispose();
        });

        // 5.5. Automatic hardware-tiered Post-FX (HDR Selective Bloom + Rain Color Grading)
        postFX = createClassroomPostFX(renderer, scene, camera, gpuProfile, {
          isStudentView: lowPower,
          bloomThreshold: 1.08,
          bloomStrength: 0.36,
          bloomRadius: 0.44,
        });
        cleanups.push(() => {
          postFX?.dispose();
          postFX = null;
        });

        // 6. Store atmosphere targets & mount 1-draw-call GPU Precipitation (Rain / Snow / Blizzard)
        const atmosphereTargets: SkyAtmosphereTargets & { effectiveLowPower: boolean } = {
          scene,
          hemi,
          dir,
          groundMat,
          skyDome,
          perimeterScenery,
          renderer,
          volumetricFogUniforms,
          wetPuddleUniforms,
          townMaterials,
          postFX,
          effectiveLowPower,
        };
        sceneAtmosphereRef.current = atmosphereTargets;

        displayedProgressRef.current = leMansProgressRef.current;
        applySkyRallyAtmosphere(atmosphereTargets, {
          timeOfDay: timeOfDayRef.current,
          cloudCover: cloudCoverRef.current,
          precipitation: precipitationRef.current,
          leMansProgress: displayedProgressRef.current,
        });
        baseHemiIntensityRef.current = hemi.intensity;
        baseDirIntensityRef.current = dir.intensity;

        const initPrecip = createSkyRallyPrecipitation(
          precipitationRef.current,
          effectiveLowPower
        );
        if (initPrecip) {
          scene.add(initPrecip.mesh);
          precipSystemRef.current = initPrecip;
        }
        activePrecipIdRef.current = precipitationRef.current;
        cleanups.push(() => {
          if (precipSystemRef.current) {
            scene.remove(precipSystemRef.current.mesh);
            precipSystemRef.current.dispose();
            precipSystemRef.current = null;
          }
          activePrecipIdRef.current = 'NONE';
          sceneAtmosphereRef.current = null;
        });

        // 7. Local Pilot Aircraft Mount
        const playerMount = new THREE.Group();
        playerMount.rotation.order = 'YXZ';
        scene.add(playerMount);
        playerMountRef.current = playerMount;

        const initialAircraft = buildProceduralAircraft(
          aircraftTypeRef.current,
          themeIdRef.current,
          {
            hideLandingGear: true,
            paintMode: aircraftPaintModeRef.current,
          }
        );
        playerMount.add(initialAircraft.group);
        aircraftRef.current = initialAircraft;
        cleanups.push(() => {
          aircraftRef.current?.dispose();
          aircraftRef.current = null;
        });

        // 8. Sky Rings Container
        const ringsGroup = new THREE.Group();
        scene.add(ringsGroup);
        ringsGroupRef.current = ringsGroup;
        ringNodesRef.current.clear();
        lastRingVisualModeRef.current = {
          promptMode: promptModeRef.current,
          flightMode: flightModeRef.current,
        };

        // Populate initial rings immediately with current visual states
        const initShowPillar = flightModeRef.current === 'ALL_RANGE';
        for (const r of ringsRef.current) {
          const node = buildSkyRingNode(r, promptModeRef.current, initShowPillar);
          if (r.state === 'CLAIMED') {
            node.group.visible = false;
          } else if (r.state === 'GRACE_CLOSING') {
            node.group.visible = true;
            node.torusMat.color.set('#facc15');
            if (node.pillarMat) {
              node.pillarMat.color.set('#facc15');
              node.pillarMat.opacity = 0.28;
            }
          } else if (r.state === 'TURBULENCE') {
            node.group.visible = true;
            node.torusMat.color.set('#94a3b8');
            if (node.pillarMat) {
              node.pillarMat.opacity = 0.05;
            }
          }
          ringsGroup.add(node.group);
          ringNodesRef.current.set(r.id, node);
        }
        cleanups.push(() => {
          for (const node of ringNodesRef.current.values()) {
            node.dispose();
          }
          ringNodesRef.current.clear();
        });

        // 9. Pooled Burst Particles (1 draw call)
        const particles = new SkyBurstParticles();
        scene.add(particles.mesh);
        particlesRef.current = particles;
        cleanups.push(() => {
          particles.dispose();
          particlesRef.current = null;
        });

        // 10. Remote Classmates / AI Wingmen Plane Pool
        interface RemoteVisual {
          root: THREE.Group;
          aircraft: BuiltAircraft;
          nameplate: THREE.Sprite;
          aircraftType: SkyAircraftType;
          themeId: KartThemeId;
          x: number;
          y: number;
          z: number;
          heading: number;
          pitch: number;
          roll: number;
        }
        const remoteVisuals = new Map<string, RemoteVisual>();
        const remotesGroup = new THREE.Group();
        scene.add(remotesGroup);
        cleanups.push(() => {
          for (const vis of remoteVisuals.values()) {
            vis.aircraft.dispose();
            (vis.nameplate.material as THREE.SpriteMaterial).dispose();
            (vis.nameplate.userData._tex as THREE.Texture | undefined)?.dispose();
          }
          remoteVisuals.clear();
        });

        // Camera smooth state
        const camPos = new THREE.Vector3(0, 42, 92);
        const camLook = new THREE.Vector3(0, 26, 40);
        const targetCamPos = new THREE.Vector3();
        const targetCamLook = new THREE.Vector3();

        // Resize observer
        const handleResize = () => {
          const w = container.clientWidth || 800;
          const h = Math.max(1, container.clientHeight || 450);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
          postFX?.setSize(w, h);
        };
        const resizeObserver = new ResizeObserver(handleResize);
        resizeObserver.observe(container);
        cleanups.push(() => resizeObserver.disconnect());

        onLoadProgressRef.current?.('engines');
        await yieldToPaint();
        if (cancelled) return;

        // Position plane & camera cleanly for the warm-up render so frame 1 looks right at the town/corridor
        const initPose = poseRef.current;
        if (cameraModeRef.current === 'PILOT_CHASE') {
          playerMount.visible = true;
          if (flightModeRef.current === 'CORRIDOR') {
            const frame = sampleCorridorFrame(spline, initPose.splineT);
            initPose.x = frame.position.x;
            initPose.y = frame.position.y;
            initPose.z = frame.position.z;
            initPose.heading = frame.heading;
          }
          playerMount.position.set(initPose.x, initPose.y, initPose.z);
          playerMount.rotation.set(initPose.pitch, initPose.heading, initPose.roll, 'YXZ');
          const fwdX = -Math.sin(initPose.heading);
          const fwdZ = -Math.cos(initPose.heading);
          camPos.set(
            initPose.x - fwdX * 9.4,
            initPose.y + (flightModeRef.current === 'CORRIDOR' ? 3.5 : 3.9),
            initPose.z - fwdZ * 9.4
          );
          camLook.set(initPose.x + fwdX * 22, initPose.y + 0.6, initPose.z + fwdZ * 22);
        } else {
          playerMount.visible = false;
          camPos.set(0, 108, 135);
          camLook.set(0, 22, -6);
        }
        camera.position.copy(camPos);
        camera.lookAt(camLook);

        // Compile WebGL shaders & upload textures while the Pre-Flight Splash is still covering the screen
        renderer.render(scene, camera);

        // Main loop using performance.now() (never THREE.Clock!)
        let rafId = 0;
        let lastNow = performance.now();
        let lastTelemetrySent = 0;
        let lastHudSent = 0;
        let orbitAngle = 0;

        const animate = (now: number) => {
          if (cancelled) return;
          rafId = requestAnimationFrame(animate);
      const rawDt = (now - lastNow) * 0.001;
      trackFrameRate(rawDt);
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      lastNow = now;
      const timeSec = now * 0.001;

      // Animate commuter trains silently (ambient town life)
      perimeterRailway.update(timeSec, poseRef.current.x, poseRef.current.z, false);

      // Animate GPU sky dome, wet puddles, volumetric mist, precipitation & smooth 60fps Le Mans cycle
      skyDome.uniforms.uTime.value = timeSec;
      skyDome.mesh.position.copy(camera.position);
      wetPuddleUniforms.uTime.value = timeSec;
      volumetricFogUniforms.uVFogTime.value = timeSec;
      if (timeOfDayRef.current === 'LE_MANS_CYCLE') {
        const targetProg = leMansProgressRef.current;
        const delta = targetProg - displayedProgressRef.current;
        if (Math.abs(delta) > 0.0005) {
          displayedProgressRef.current += delta * Math.min(1, dt * 1.8);
          applySkyRallyAtmosphere(atmosphereTargets, {
            timeOfDay: 'LE_MANS_CYCLE',
            cloudCover: cloudCoverRef.current,
            precipitation: precipitationRef.current,
            leMansProgress: displayedProgressRef.current,
          });
          baseHemiIntensityRef.current = hemi.intensity;
          baseDirIntensityRef.current = dir.intensity;
        }
      }
      const activePrecip = precipSystemRef.current;
      let lightningGlow = 0;
      if (activePrecip) {
        lightningGlow = activePrecip.update(timeSec, camera.position);
        dir.intensity = baseDirIntensityRef.current + lightningGlow * 1.1;
        hemi.intensity = baseHemiIntensityRef.current + lightningGlow * 0.55;
      }
      postFX?.setMood({ lightningFlash: lightningGlow });
      postFX?.trackFrame(rawDt);

      const mode = flightModeRef.current;
      const camMode = cameraModeRef.current;
      const isPilotView = camMode === 'PILOT_CHASE';
      playerMount.visible = isPilotView;

      // Advance local pilot flight physics
      if (isPilotView) {
        const pose = poseRef.current;
        const prevX = pose.x;
        const prevY = pose.y;
        const prevZ = pose.z;

        if (isFlyingRef.current) {
          const input: SkyFlightInput = inputRef?.current || {
            steerX: 0,
            steerY: 0,
            boost: false,
            uTurn: false,
            invertPitch: false,
          };
          stepFlightPhysics(pose, input, dt, mode, spline, splineLength);
          // Clear one-shot U-turn trigger
          if (inputRef?.current && inputRef.current.uTurn) {
            inputRef.current.uTurn = false;
          }

          // Check swept ring triggers
          const triggered = findTriggeredRing(
            prevX,
            prevY,
            prevZ,
            pose.x,
            pose.y,
            pose.z,
            ringsRef.current
          );
          if (triggered) {
            const cooldownKey = `${triggered.id}:${triggered.isCorrect ? '1' : '0'}`;
            const lastMs = ringTriggerCooldownRef.current.get(cooldownKey) ?? -Infinity;
            if (now - lastMs >= 1200) {
              ringTriggerCooldownRef.current.set(cooldownKey, now);
              onRingTriggeredRef.current?.(triggered);
            }
          }

          if (mode === 'CORRIDOR') {
            onCorridorProgressRef.current?.(pose.splineT, pose);
          }
        } else {
          // Gentle scenic hover/glide preview in lobby/countdown
          if (mode === 'CORRIDOR') {
            const frame = sampleCorridorFrame(spline, pose.splineT);
            pose.x = frame.position.x;
            pose.y = frame.position.y + Math.sin(timeSec * 2) * 0.5;
            pose.z = frame.position.z;
            pose.heading = frame.heading;
          } else {
            pose.y = 34 + Math.sin(timeSec * 2) * 0.6;
          }
        }

        // Apply pose + celebratory barrel roll to local aircraft
        const barrelRad =
          pose.barrelRollRemaining > 0
            ? ((0.65 - pose.barrelRollRemaining) / 0.65) * Math.PI * 2
            : 0;

        playerMount.position.set(pose.x, pose.y, pose.z);
        playerMount.rotation.set(pose.pitch, pose.heading, pose.roll + barrelRad, 'YXZ');

        // Animate jet flames & propeller
        const built = aircraftRef.current;
        if (built) {
          const flameScale = pose.boosting
            ? 1.75 + Math.sin(timeSec * 45) * 0.3
            : pose.stalled
            ? 0.45
            : 0.95 + Math.sin(timeSec * 28) * 0.12;
          built.flames.forEach((f) => {
            f.scale.set(
              pose.boosting ? 1.25 : 0.9,
              pose.boosting ? 1.25 : 0.9,
              flameScale
            );
          });
          if (built.propeller) {
            built.propeller.rotation.z += dt * (pose.boosting ? 42 : 26);
          }
        }

        // Smooth Star Fox–style Chase Camera behind & slightly above the plane
        const fwdX = -Math.sin(pose.heading);
        const fwdZ = -Math.cos(pose.heading);
        const camBack = pose.boosting ? 11.2 : 9.4;
        const camHeight = mode === 'CORRIDOR' ? 3.5 : 3.9;

        targetCamPos.set(
          pose.x - fwdX * camBack,
          pose.y + camHeight - Math.sin(pose.pitch) * 2.2,
          pose.z - fwdZ * camBack
        );
        targetCamLook.set(
          pose.x + fwdX * 22,
          pose.y + Math.sin(pose.pitch) * 8 + 0.6,
          pose.z + fwdZ * 22
        );

        const lerpAlpha = Math.min(1, dt * 8.5);
        camPos.lerp(targetCamPos, lerpAlpha);
        camLook.lerp(targetCamLook, lerpAlpha);
        camera.position.copy(camPos);
        camera.lookAt(camLook);

        // Dynamic FOV kick on boost
        const targetFov = pose.boosting ? 69 : pose.stalled ? 55 : 60;
        if (Math.abs(camera.fov - targetFov) > 0.15) {
          camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
          camera.updateProjectionMatrix();
        }

        // Emit 5 Hz Firebase RTDB telemetry sample
        if (now - lastTelemetrySent >= 200) {
          lastTelemetrySent = now;
          onTelemetrySampleRef.current?.(pose);
        }

        // Emit ~10 Hz HUD metrics & corner radar state
        if (now - lastHudSent >= 100) {
          lastHudSent = now;
          onHudMetricsRef.current?.({
            speed: Math.round(pose.speed * 3.6), // km/h arcade display
            altitude: Math.round(pose.y),
            boostCharge: pose.boostCharge,
            boosting: pose.boosting,
            stalled: pose.stalled,
            returningToZone: pose.returningToZone,
            uTurning: pose.uTurning,
            x: pose.x,
            z: pose.z,
            heading: pose.heading,
          });
          setRadarState({
            x: pose.x,
            z: pose.z,
            heading: pose.heading,
            returning: pose.returningToZone,
          });
        }
      } else {
        // HOST SPECTATOR CAMERAS (Stream A Teacher TV!)
        orbitAngle += dt * 0.18;
        const remotes = remotePlanesRef.current;

        if (camMode === 'HOST_LEAD' && remotes.length > 0) {
          // Track #1 leader aircraft smoothly
          const leader = [...remotes].sort((a, b) => b.score - a.score)[0];
          const vis = remoteVisuals.get(leader.playerId);
          const lx = vis ? vis.x : leader.x;
          const ly = vis ? vis.y : leader.y;
          const lz = vis ? vis.z : leader.z;
          const lh = vis ? vis.heading : leader.heading;
          const fwdX = -Math.sin(lh);
          const fwdZ = -Math.cos(lh);
          targetCamPos.set(lx - fwdX * 15, ly + 7, lz - fwdZ * 15);
          targetCamLook.set(lx + fwdX * 16, ly, lz + fwdZ * 16);
        } else if (camMode === 'HOST_ORBIT') {
          targetCamPos.set(
            Math.cos(orbitAngle) * 125,
            68 + Math.sin(orbitAngle * 1.5) * 10,
            Math.sin(orbitAngle) * 125
          );
          targetCamLook.set(0, 24, 0);
        } else {
          // HOST_BLIMP: High panoramic aerial view over the entire 3D town + all beacons
          targetCamPos.set(
            Math.sin(orbitAngle * 0.45) * 85,
            108,
            115 + Math.cos(orbitAngle * 0.45) * 20
          );
          targetCamLook.set(0, 22, -6);
        }

        const lerpAlpha = Math.min(1, dt * 3.5);
        camPos.lerp(targetCamPos, lerpAlpha);
        camLook.lerp(targetCamLook, lerpAlpha);
        camera.position.copy(camPos);
        camera.lookAt(camLook);
      }

      // Sync & Dead-Reckon Remote Multiplayer / AI Wingmen Planes (capped for draw-call budget!)
      const maxRemotes = isPilotView ? MAX_REMOTE_RENDERED_STUDENT : MAX_REMOTE_RENDERED_HOST;
      const rawRemotes = remotePlanesRef.current;
      let chosenRemotes = rawRemotes;
      if (rawRemotes.length > maxRemotes) {
        const px = poseRef.current.x;
        const pz = poseRef.current.z;
        chosenRemotes = [...rawRemotes]
          .sort((a, b) => {
            if (!isPilotView) return b.score - a.score;
            const da = (a.x - px) ** 2 + (a.z - pz) ** 2;
            const db = (b.x - px) ** 2 + (b.z - pz) ** 2;
            return da - db;
          })
          .slice(0, maxRemotes);
      }

      const activeIds = new Set(chosenRemotes.map((r) => r.playerId));
      for (const [id, vis] of remoteVisuals.entries()) {
        if (!activeIds.has(id)) {
          remotesGroup.remove(vis.root);
          vis.aircraft.dispose();
          (vis.nameplate.material as THREE.SpriteMaterial).dispose();
          (vis.nameplate.userData._tex as THREE.Texture | undefined)?.dispose();
          remoteVisuals.delete(id);
        }
      }

      for (const rp of chosenRemotes) {
        let vis = remoteVisuals.get(rp.playerId);
        if (!vis) {
          const root = new THREE.Group();
          root.rotation.order = 'YXZ';
          const built = buildProceduralAircraft(rp.aircraftType, rp.themeId, {
            simplified: true,
            hideLandingGear: true,
            paintMode: 'original',
          });
          root.add(built.group);
          const nameplate = buildPilotNameplateSprite(rp.nickname, rp.color);
          root.add(nameplate);
          remotesGroup.add(root);
          vis = {
            root,
            aircraft: built,
            nameplate,
            aircraftType: rp.aircraftType,
            themeId: rp.themeId,
            x: rp.x,
            y: rp.y,
            z: rp.z,
            heading: rp.heading,
            pitch: rp.pitch,
            roll: rp.roll,
          };
          remoteVisuals.set(rp.playerId, vis);
        } else if (vis.aircraftType !== rp.aircraftType) {
          vis.root.remove(vis.aircraft.group);
          vis.aircraft.dispose();
          const rebuilt = buildProceduralAircraft(rp.aircraftType, rp.themeId, {
            simplified: true,
            hideLandingGear: true,
            paintMode: 'original',
          });
          vis.root.add(rebuilt.group);
          vis.aircraft = rebuilt;
          vis.aircraftType = rp.aircraftType;
          vis.themeId = rp.themeId;
        } else if (vis.themeId !== rp.themeId) {
          applyAircraftTheme(vis.aircraft, rp.themeId, 'original');
          vis.themeId = rp.themeId;
        }

        // Dead reckoning forward drift + smooth catch-up to latest 5 Hz RTDB snapshot
        const spd = rp.speed || BASE_CRUISE_SPEED;
        const driftX = -Math.sin(rp.heading) * spd * dt * 0.35;
        const driftZ = -Math.cos(rp.heading) * spd * dt * 0.35;
        vis.x += driftX + (rp.x - vis.x) * Math.min(1, dt * 8.5);
        vis.y += (rp.y - vis.y) * Math.min(1, dt * 8.5);
        vis.z += driftZ + (rp.z - vis.z) * Math.min(1, dt * 8.5);
        vis.heading = wrapAngleRad(vis.heading + wrapAngleRad(rp.heading - vis.heading) * Math.min(1, dt * 8.5));
        vis.pitch += (rp.pitch - vis.pitch) * Math.min(1, dt * 8.5);
        vis.roll += (rp.roll - vis.roll) * Math.min(1, dt * 8.5);

        vis.root.position.set(vis.x, vis.y, vis.z);
        vis.root.rotation.set(vis.pitch, vis.heading, vis.roll, 'YXZ');
        if (vis.aircraft.propeller) {
          vis.aircraft.propeller.rotation.z += dt * 26;
        }
        vis.aircraft.flames.forEach((f) => {
          f.scale.set(1, 1, rp.boosting ? 1.8 : 0.9);
        });
      }

      // Animate Sky-Rings bobbing, gentle spin, and distance-adaptive billboard card scaling!
      for (const node of ringNodesRef.current.values()) {
        if (!node.group.visible) continue;
        node.group.position.y = node.baseY + Math.sin(timeSec * 2.2 + node.baseY) * 0.65;
        node.torus.rotation.z = timeSec * 0.9;

        // Distance-scaled card sprite so distant All-Range beacons remain readable across the town!
        const dist = camera.position.distanceTo(node.group.position);
        const minScale = mode === 'ALL_RANGE' ? 8.8 : 7.0;
        const maxScale = mode === 'ALL_RANGE' ? 24.0 : 12.5;
        const adaptiveScale = Math.max(minScale, Math.min(maxScale, dist * 0.115));
        node.cardSprite.scale.set(adaptiveScale, adaptiveScale, 1);
      }

      // Update pooled burst particles
      particles.update(dt);

      if (postFX) {
        postFX.render();
      } else {
        renderer.render(scene, camera);
      }
    };

        rafId = requestAnimationFrame(animate);
        cleanups.push(() => cancelAnimationFrame(rafId));
      } finally {
        if (!cancelled) {
          onLoadProgressRef.current?.('ready');
          onSceneReadyRef.current?.();
        }
      }
    };

    void initScene();

    return () => {
      cancelled = true;
      for (let i = cleanups.length - 1; i >= 0; i--) {
        try {
          cleanups[i]();
        } catch {
          // Ignore teardown errors during rapid unmount
        }
      }
      playerMountRef.current = null;
      ringsGroupRef.current = null;
      corridorGuideRef.current = null;
      arenaBoundaryRef.current = null;
      particlesRef.current = null;
      aircraftRef.current = null;
    };
  }, [townSeed, customLayout, schoolId, lowPower]);

  // Lightweight circular 2D All-Range Radar overlay (Zero extra WebGL contexts!)
  const renderRadar = showRadar && flightMode === 'ALL_RANGE' && cameraMode === 'PILOT_CHASE';
  const radarSize = 112;
  const radarHalf = radarSize / 2;
  const radarRange = 155;

  return (
    <div className="relative w-full h-full overflow-hidden bg-sky-300 dark:bg-slate-950">
      <div ref={containerRef} className="w-full h-full" />

      {/* Star Fox–style Corner 2D All-Range Radar (SVG, 0 WebGL overhead) */}
      {renderRadar && (
        <div
          className="absolute top-14 right-3 sm:top-16 sm:right-4 z-20 pointer-events-none select-none"
          aria-hidden="true"
        >
          <div className="relative rounded-full bg-slate-950/75 border-2 border-sky-400/70 shadow-xl backdrop-blur-sm p-1">
            <svg width={radarSize} height={radarSize} viewBox={`0 0 ${radarSize} ${radarSize}`}>
              {/* Concentric rings & crosshair */}
              <circle
                cx={radarHalf}
                cy={radarHalf}
                r={radarHalf - 3}
                fill="none"
                stroke="rgba(56,189,248,0.28)"
                strokeWidth="1.2"
              />
              <circle
                cx={radarHalf}
                cy={radarHalf}
                r={(radarHalf - 3) * 0.52}
                fill="none"
                stroke="rgba(56,189,248,0.22)"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              {/* 3D Town Footprint Square rotated relative to pilot heading */}
              <g
                transform={`translate(${radarHalf}, ${radarHalf}) rotate(${
                  (radarState.heading * 180) / Math.PI
                })`}
              >
                <rect
                  x={(-68 - radarState.x) * (radarHalf / radarRange)}
                  y={(-68 - radarState.z) * (radarHalf / radarRange)}
                  width={136 * (radarHalf / radarRange)}
                  height={136 * (radarHalf / radarRange)}
                  fill="rgba(16,185,129,0.12)"
                  stroke="rgba(52,211,153,0.45)"
                  strokeWidth="1"
                  rx="2"
                />
              </g>

              {/* Active Sky Beacons projected into heading-up radar space */}
              {rings.map((ring) => {
                if (ring.state === 'CLAIMED') return null;
                const dx = ring.x - radarState.x;
                const dz = ring.z - radarState.z;
                // Rotate world delta into pilot heading-up frame (forward = -Z -> radar -Y)
                const cosH = Math.cos(radarState.heading);
                const sinH = Math.sin(radarState.heading);
                const rx = dx * cosH - dz * sinH;
                const ry = dx * sinH + dz * cosH;
                let px = (rx / radarRange) * (radarHalf - 8);
                let py = (ry / radarRange) * (radarHalf - 8);
                const d = Math.hypot(px, py);
                if (d > radarHalf - 8) {
                  px = (px / d) * (radarHalf - 8);
                  py = (py / d) * (radarHalf - 8);
                }
                const highlight = showRadarHint && ring.isCorrect;
                return (
                  <g key={ring.id} transform={`translate(${radarHalf + px}, ${radarHalf + py})`}>
                    {highlight && (
                      <circle r="8" fill="none" stroke="#fde047" strokeWidth="2" opacity="0.9" />
                    )}
                    <circle
                      r={highlight ? 5.2 : 4.2}
                      fill={ring.state === 'GRACE_CLOSING' ? '#facc15' : ring.colorHex}
                      stroke="#ffffff"
                      strokeWidth="1"
                    />
                    <text
                      y="0.5"
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize="5.5"
                      fontWeight="900"
                      fill="#ffffff"
                    >
                      {RING_SHAPE_SYMBOLS[ring.shapeIndex]}
                    </text>
                  </g>
                );
              })}

              {/* Nearby classmates / wingmen blips */}
              {remotePlanes.slice(0, 12).map((rp) => {
                const dx = rp.x - radarState.x;
                const dz = rp.z - radarState.z;
                const cosH = Math.cos(radarState.heading);
                const sinH = Math.sin(radarState.heading);
                const rx = dx * cosH - dz * sinH;
                const ry = dx * sinH + dz * cosH;
                let px = (rx / radarRange) * (radarHalf - 8);
                let py = (ry / radarRange) * (radarHalf - 8);
                const d = Math.hypot(px, py);
                if (d > radarHalf - 8) {
                  px = (px / d) * (radarHalf - 8);
                  py = (py / d) * (radarHalf - 8);
                }
                return (
                  <circle
                    key={rp.playerId}
                    cx={radarHalf + px}
                    cy={radarHalf + py}
                    r="2.4"
                    fill="#38bdf8"
                    opacity="0.85"
                  />
                );
              })}

              {/* Local Pilot Center Arrow */}
              <polygon
                points={`${radarHalf},${radarHalf - 7} ${radarHalf - 5},${radarHalf + 5} ${radarHalf},${radarHalf + 2} ${radarHalf + 5},${radarHalf + 5}`}
                fill="#ffffff"
                stroke="#0284c7"
                strokeWidth="1.2"
              />
            </svg>
          </div>
        </div>
      )}
    </div>
  );
};
