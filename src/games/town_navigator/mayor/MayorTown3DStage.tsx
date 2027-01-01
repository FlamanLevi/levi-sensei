import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  createClassroomRenderer,
  createRoomEnvironmentPMREM,
  disposeObject3D,
} from '@/utils/classroom3d';
import {
  createVolumetricFogUniforms,
  syncVolumetricFogUniforms,
  applyVolumetricFogToObject3D,
  type VolumetricFogUniforms,
} from '@/utils/classroomVolumetricFog';
import {
  createTreeFoliageUniforms,
  type TreeFoliageUniforms,
} from '@/utils/classroomTreeFoliage';
import {
  createClassroomPrecipitationSystem,
  type ClassroomPrecipitationSystem,
} from '@/utils/classroomPrecipitation';
import type { ActiveModel } from '../buildingCatalog';
import type { BuildingPlacementSpec } from '../townGenerator';
import type { MayorResidentSnapshot, TownBlueprint } from '../townBlueprint';
import { layoutFromBlueprint } from '../townBlueprint';
import { buildPlayerAvatar } from '../models/playerAvatar';
import { buildBicycleMesh } from '../models/bicycle';
import { clampToWalkableCorridor } from '../roadMovement';
import { createPerimeterRailwayController } from '../perimeterRailway';
import { createLivingTownController } from '../livingTownSystem';
import { updateTrafficSignals, setStreetlightLevel } from '../models/roadTiles';
import {
  buildAtmosphericSkybox,
  updateAtmosphericSkybox,
  buildTexturedGroundPlane,
  buildPerimeterScenery,
  updatePerimeterSceneryLighting,
  updatePerimeterTreeWeather,
} from '../environmentScenery';
import {
  getCompositeAtmosphere,
  collectSceneWeatherMaterials,
  applyAtmosphereToMaterials,
  type TimeOfDay,
  type WeatherMode,
} from '../weatherAndTimeSystem';
import { createSuperblockChunkManager } from './superblockChunkManager';
import { createMayorResidentLayer } from './mayorResidentLayer';
import {
  findPlacementAtCell,
  gridToWorldCoord,
  snapHoverToPlacementSpec,
  validatePlacement,
  worldToGridCoord,
} from './lotValidator';

export type MayorCameraView = 'WALK_ISO' | 'WALK_STREET' | 'BUILD_AERIAL';
export type MayorTravelMode = 'WALK' | 'BIKE';
export type MayorToolMode = 'BUILD' | 'INSPECT' | 'DEMOLISH';

export interface MayorTown3DStageProps {
  blueprint: TownBlueprint;
  cameraView: MayorCameraView;
  travelMode: MayorTravelMode;
  toolMode: MayorToolMode;
  selectedBuildModel: ActiveModel | null;
  selectedBuildPalette?: string;
  manualRotIndex: number;
  allowDuplicateLandmarks: boolean;
  selectedExistingIndex: number | null;
  /** Optional world-space focus quest zone ring { x, z, radiusMeters } shown in Build View */
  questZoneHighlight?: { x: number; z: number; radiusMeters: number } | null;
  /** Optional golden beacon pillar pointing to a resident's house in Walk View */
  beaconTargetPos?: [number, number, number] | null;
  /** Increment + ids to trigger resident celebration jumps & confetti */
  celebrationSignal?: { seq: number; residentIds: string[]; confettiPos?: [number, number, number] } | null;
  /** Increment to pan Build Camera cleanly toward a world coordinate */
  focusTargetSignal?: { seq: number; x: number; z: number } | null;
  /** Increment to orbit Build Camera by +90 deg */
  orbitQuarterTurnSignal?: number;
  /** Build zoom multiplier (0.65..1.55) */
  buildZoom?: number;
  timeOfDay: TimeOfDay;
  weather: WeatherMode;
  lowPower?: boolean;
  joystickRef: React.MutableRefObject<{ x: number; y: number }>;
  onNearbyResidentChange?: (resident: MayorResidentSnapshot | null) => void;
  onTalkResident?: (resident: MayorResidentSnapshot) => void;
  onPlaceAttempt?: (spec: BuildingPlacementSpec) => void;
  onSelectExistingBuilding?: (index: number | null) => void;
  onDemolishBuilding?: (index: number) => void;
  className?: string;
}

const WALK_SPEED = 9.5;
const BIKE_SPEED = 14.5;
const TURN_SPEED = 2.7;

const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _hitPoint = new THREE.Vector3();
const _camGoalPos = new THREE.Vector3();
const _camGoalLook = new THREE.Vector3();
const _camCurrLook = new THREE.Vector3();

function wrapAngleRad(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function buildEntranceArrowMesh(): THREE.Group {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.14, 1.8),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 })
  );
  shaft.position.set(0, 0.25, 0.6);
  const head = new THREE.Mesh(
    new THREE.ConeGeometry(0.75, 1.2, 4),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 })
  );
  head.rotation.x = Math.PI / 2;
  head.rotation.y = Math.PI / 4;
  head.position.set(0, 0.25, 1.9);
  g.add(shaft, head);
  return g;
}

export const MayorTown3DStage: React.FC<MayorTown3DStageProps> = ({
  blueprint,
  cameraView,
  travelMode,
  toolMode,
  selectedBuildModel,
  selectedBuildPalette,
  manualRotIndex,
  allowDuplicateLandmarks,
  selectedExistingIndex,
  questZoneHighlight,
  beaconTargetPos,
  celebrationSignal,
  focusTargetSignal,
  orbitQuarterTurnSignal = 0,
  buildZoom = 1.0,
  timeOfDay,
  weather,
  lowPower = false,
  joystickRef,
  onNearbyResidentChange,
  onTalkResident,
  onPlaceAttempt,
  onSelectExistingBuilding,
  onDemolishBuilding,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  // Sync reactive props into refs so WebGL context stays alive across all edits & camera switches
  const blueprintRef = useRef(blueprint);
  const cameraViewRef = useRef(cameraView);
  const travelModeRef = useRef(travelMode);
  const toolModeRef = useRef(toolMode);
  const selectedModelRef = useRef(selectedBuildModel);
  const selectedPaletteRef = useRef(selectedBuildPalette);
  const manualRotRef = useRef(manualRotIndex);
  const allowDupRef = useRef(allowDuplicateLandmarks);
  const selectedExistingRef = useRef(selectedExistingIndex);
  const questZoneRef = useRef(questZoneHighlight);
  const beaconRef = useRef(beaconTargetPos);
  const buildZoomRef = useRef(buildZoom);
  const timeOfDayRef = useRef(timeOfDay);
  const weatherRef = useRef(weather);

  const onNearbyRef = useRef(onNearbyResidentChange);
  const onTalkRef = useRef(onTalkResident);
  const onPlaceRef = useRef(onPlaceAttempt);
  const onSelectExistingRef = useRef(onSelectExistingBuilding);
  const onDemolishRef = useRef(onDemolishBuilding);

  blueprintRef.current = blueprint;
  cameraViewRef.current = cameraView;
  travelModeRef.current = travelMode;
  toolModeRef.current = toolMode;
  selectedModelRef.current = selectedBuildModel;
  selectedPaletteRef.current = selectedBuildPalette;
  manualRotRef.current = manualRotIndex;
  allowDupRef.current = allowDuplicateLandmarks;
  selectedExistingRef.current = selectedExistingIndex;
  questZoneRef.current = questZoneHighlight;
  beaconRef.current = beaconTargetPos;
  buildZoomRef.current = buildZoom;
  timeOfDayRef.current = timeOfDay;
  weatherRef.current = weather;

  onNearbyRef.current = onNearbyResidentChange;
  onTalkRef.current = onTalkResident;
  onPlaceRef.current = onPlaceAttempt;
  onSelectExistingRef.current = onSelectExistingBuilding;
  onDemolishRef.current = onDemolishBuilding;

  // Imperative sync bridges into the WebGL closure
  const syncTownRef = useRef<((bp: TownBlueprint, celebrateIds?: string[], confettiPos?: [number, number, number]) => void) | null>(null);
  const syncAtmoRef = useRef<((tod: TimeOfDay, w: WeatherMode) => void) | null>(null);
  const panTargetRef = useRef<{ x: number; z: number }>({ x: 0, z: 0 });
  const buildOrbitAngleRef = useRef<number>(Math.PI / 4);
  const lastNearbyIdRef = useRef<string | null>(null);

  // Sync blueprint edits into chunked 3D world & resident NPCs without tearing down WebGL
  useEffect(() => {
    syncTownRef.current?.(blueprint);
  }, [blueprint]);

  // Sync celebrations & confetti bursts
  useEffect(() => {
    if (!celebrationSignal || celebrationSignal.seq === 0) return;
    syncTownRef.current?.(
      blueprintRef.current,
      celebrationSignal.residentIds,
      celebrationSignal.confettiPos
    );
  }, [celebrationSignal]);

  // Sync atmosphere changes live
  useEffect(() => {
    syncAtmoRef.current?.(timeOfDay, weather);
  }, [timeOfDay, weather]);

  // Sync pan-to-target requests
  useEffect(() => {
    if (!focusTargetSignal || focusTargetSignal.seq === 0) return;
    panTargetRef.current = {
      x: Math.max(-68, Math.min(68, focusTargetSignal.x)),
      z: Math.max(-68, Math.min(68, focusTargetSignal.z)),
    };
  }, [focusTargetSignal]);

  // Sync 90-deg orbit clicks
  useEffect(() => {
    if (orbitQuarterTurnSignal === 0) return;
    buildOrbitAngleRef.current += Math.PI / 2;
  }, [orbitQuarterTurnSignal]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const initBp = blueprintRef.current;
    const initLayout = layoutFromBlueprint(initBp);
    const initAtmos = getCompositeAtmosphere(timeOfDayRef.current, weatherRef.current);

    let viewW = container.clientWidth || 800;
    let viewH = container.clientHeight || 500;

    const { renderer, trackFrameRate, cleanup } = createClassroomRenderer(container, {
      isStudentView: lowPower,
      alpha: false,
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposure: initAtmos.toneMappingExposure,
    });
    renderer.shadowMap.enabled = false; // Classroom budget invariant
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.0 : 1.25));
    renderer.setSize(viewW, viewH);
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(initAtmos.skyColor);
    scene.fog = new THREE.FogExp2(initAtmos.fogColor, initAtmos.fogDensity);

    const skybox = buildAtmosphericSkybox(timeOfDayRef.current, 270);
    updateAtmosphericSkybox(skybox, timeOfDayRef.current, initAtmos.skyboxTintHex);
    scene.add(skybox);

    const envHandle = createRoomEnvironmentPMREM(renderer);
    scene.environment = envHandle.texture;
    scene.environmentIntensity = initAtmos.environmentIntensity;

    const camera = new THREE.PerspectiveCamera(42, viewW / Math.max(1, viewH), 0.5, 420);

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

    const volumetricFogUniforms: VolumetricFogUniforms = createVolumetricFogUniforms({
      fogColor: initAtmos.fogColor,
      sunColor: initAtmos.sunColor,
      density: initAtmos.fogDensity,
      baseHeight: 0,
      heightFalloff: 0.03,
      scatterStrength: 0.38,
      maxFactor: 0.85,
    });
    syncVolumetricFogUniforms(volumetricFogUniforms, {
      fogHex: initAtmos.fogColor,
      sunColorHex: initAtmos.sunColor,
      sunDir: initAtmos.sunPosition,
      density: initAtmos.fogDensity,
    });

    const treeFoliageUniforms: TreeFoliageUniforms = createTreeFoliageUniforms({
      windAmp: 0.14,
      snowCover: 0.0,
    });

    // Ground plane + scenic hills/forest perimeter
    const { mesh: ground, material: groundMat } = buildTexturedGroundPlane(
      340,
      56,
      initAtmos.groundColor
    );
    ground.position.y = -0.08;
    scene.add(ground);

    const perimeterScenery = buildPerimeterScenery({
      lowPower,
    });
    scene.add(perimeterScenery);

    // Chunked live-editable 3D town manager
    const chunkManager = createSuperblockChunkManager(initBp, {
      lowPower,
      enableDynamicShadows: false,
      treeFoliageUniforms,
      volumetricFogUniforms,
      onChunkRebuilt: (chunkGroup) => {
        const buckets = collectSceneWeatherMaterials(chunkGroup);
        applyAtmosphereToMaterials(
          buckets,
          getCompositeAtmosphere(timeOfDayRef.current, weatherRef.current)
        );
      },
    });
    scene.add(chunkManager.rootGroup);

    // Perimeter double-track railway & trains
    const perimeterRailway = createPerimeterRailwayController(initLayout.buildingsList, {
      lowPower,
    });
    scene.add(perimeterRailway.group);

    // Living town traffic, ambient pedestrians, confetti bursts & quest beacon
    const livingTown = createLivingTownController(initBp.ambientSeed, {
      lowPower,
    });
    scene.add(livingTown.group);

    // Interactive street-level residents
    const residentLayer = createMayorResidentLayer();
    residentLayer.syncResidents(
      initBp.mayorProgress?.residents ?? [],
      initBp.placements
    );
    scene.add(residentLayer.group);

    // Mayor player avatar + toggleable bicycle
    const mayorAvatar = buildPlayerAvatar({
      shirtColor: '#2563eb',
      shortsColor: '#1e293b',
      capColor: '#f59e0b',
      headgear: 'CAP',
      showRandoseru: false,
    });
    const mayorBike = buildBicycleMesh();
    mayorBike.group.visible = false;
    const mayorRoot = new THREE.Group();
    mayorRoot.name = 'Mayor_PlayerRoot';
    mayorRoot.add(mayorAvatar.group, mayorBike.group);
    const playerPos = new THREE.Vector3(
      initLayout.spawnPoint[0],
      0.15,
      initLayout.spawnPoint[2]
    );
    let playerYaw = initLayout.spawnHeading ?? 0;
    let isoCamYaw = playerYaw;
    mayorRoot.position.copy(playerPos);
    mayorRoot.rotation.y = playerYaw;
    scene.add(mayorRoot);

    panTargetRef.current = { x: playerPos.x, z: playerPos.z };
    _camCurrLook.set(playerPos.x, 1.4, playerPos.z);

    // Build Mode Ghost Footprint Preview + Entrance Direction Arrow
    const ghostGroup = new THREE.Group();
    ghostGroup.visible = false;
    const ghostBoxMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const ghostBox = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), ghostBoxMat);
    ghostBox.position.y = 0.5;
    const ghostEdgeMat = new THREE.LineBasicMaterial({ color: 0x34d399 });
    const ghostWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
      ghostEdgeMat
    );
    ghostWire.position.y = 0.5;
    const ghostArrow = buildEntranceArrowMesh();
    ghostGroup.add(ghostBox, ghostWire, ghostArrow);
    scene.add(ghostGroup);

    // Existing Building Selection Highlight Box
    const selectGroup = new THREE.Group();
    selectGroup.visible = false;
    const selectMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    const selectBox = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), selectMat);
    const selectWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
      new THREE.LineBasicMaterial({ color: 0xf59e0b })
    );
    selectGroup.add(selectBox, selectWire);
    scene.add(selectGroup);

    // Quest Proximity Radius Ring (shown in Build View when a NEAR_HOME quest is highlighted)
    const questRingGeo = new THREE.RingGeometry(0.95, 1.0, 48);
    questRingGeo.rotateX(-Math.PI / 2);
    const questRingMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const questZoneRing = new THREE.Mesh(questRingGeo, questRingMat);
    questZoneRing.position.y = 0.22;
    questZoneRing.visible = false;
    scene.add(questZoneRing);

    // Precipitation controller
    let precipSystem: ClassroomPrecipitationSystem | null = null;
    let activePrecip: WeatherMode = 'CLEAR';

    const syncAtmosphere = (tod: TimeOfDay, w: WeatherMode) => {
      const a = getCompositeAtmosphere(tod, w);
      scene.background = new THREE.Color(a.skyColor);
      scene.fog = new THREE.FogExp2(a.fogColor, a.fogDensity);
      updateAtmosphericSkybox(skybox, tod, a.skyboxTintHex);
      renderer.toneMappingExposure = a.toneMappingExposure;
      scene.environmentIntensity = a.environmentIntensity;
      hemi.color.setHex(a.hemiSkyColor);
      hemi.groundColor.setHex(a.hemiGroundColor);
      hemi.intensity = a.hemiIntensity + 0.35;
      dir.color.setHex(a.sunColor);
      dir.intensity = a.sunIntensity;
      dir.position.set(a.sunPosition[0], a.sunPosition[1], a.sunPosition[2]);
      groundMat.color.setHex(a.groundColor);

      syncVolumetricFogUniforms(volumetricFogUniforms, {
        fogHex: a.fogColor,
        sunColorHex: a.sunColor,
        sunDir: a.sunPosition,
        density: a.fogDensity,
      });

      const buckets = collectSceneWeatherMaterials(chunkManager.rootGroup);
      applyAtmosphereToMaterials(buckets, a);
      updatePerimeterSceneryLighting(perimeterScenery, a.streetlightLevel, a.groundColor);
      const windAmp =
        w === 'HEAVY_RAIN' || w === 'HEAVY_SNOW' ? 0.28 : w === 'LIGHT_RAIN' || w === 'LIGHT_SNOW' ? 0.2 : 0.13;
      const snowCover =
        w === 'HEAVY_SNOW' ? 0.78 : w === 'LIGHT_SNOW' ? 0.35 : 0.0;
      updatePerimeterTreeWeather(perimeterScenery, undefined, windAmp, snowCover);
      setStreetlightLevel(a.streetlightLevel);

      treeFoliageUniforms.uTreeWindAmp.value = windAmp;
      treeFoliageUniforms.uTreeSnowCover.value = snowCover;

      if (w !== activePrecip) {
        activePrecip = w;
        if (precipSystem) {
          scene.remove(precipSystem.mesh);
          precipSystem.dispose();
          precipSystem = null;
        }
        if (w === 'LIGHT_RAIN' || w === 'HEAVY_RAIN' || w === 'LIGHT_SNOW' || w === 'HEAVY_SNOW') {
          precipSystem = createClassroomPrecipitationSystem(w, lowPower);
          if (precipSystem) {
            scene.add(precipSystem.mesh);
          }
        }
      }
    };
    syncAtmosphere(timeOfDayRef.current, weatherRef.current);
    syncAtmoRef.current = syncAtmosphere;

    syncTownRef.current = (bp, celebrateIds, confettiPos) => {
      chunkManager.syncBlueprint(bp, true);
      residentLayer.syncResidents(
        bp.mayorProgress?.residents ?? [],
        bp.placements,
        celebrateIds
      );
      if (confettiPos) {
        livingTown.triggerConfettiBurst(confettiPos[0], confettiPos[1], confettiPos[2]);
      }
    };

    // Keyboard controls
    const keys = new Set<string>();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      keys.add(e.code);
      if (
        (e.code === 'Space' || e.code === 'KeyE') &&
        cameraViewRef.current !== 'BUILD_AERIAL' &&
        lastNearbyIdRef.current
      ) {
        const res = blueprintRef.current.mayorProgress?.residents.find(
          (r) => r.id === lastNearbyIdRef.current
        );
        if (res) {
          e.preventDefault();
          onTalkRef.current?.(res);
        }
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    // Pointer interaction for Build Mode pan / hover / tap-to-place & Walk Mode tap-to-talk
    let hoverSpec: BuildingPlacementSpec | null = null;
    let hoverValid = false;
    let isDragging = false;
    let pointerDownPos = { x: 0, y: 0 };
    let lastDragPos = { x: 0, y: 0 };
    let dragDistance = 0;

    const raycastGround = (clientX: number, clientY: number): THREE.Vector3 | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_ndc, camera);
      const hit = _raycaster.ray.intersectPlane(_groundPlane, _hitPoint);
      return hit ? _hitPoint : null;
    };

    const updateHoverGhost = (clientX: number, clientY: number) => {
      if (
        cameraViewRef.current !== 'BUILD_AERIAL' ||
        toolModeRef.current !== 'BUILD' ||
        !selectedModelRef.current
      ) {
        ghostGroup.visible = false;
        hoverSpec = null;
        return;
      }

      const pt = raycastGround(clientX, clientY);
      if (!pt) {
        ghostGroup.visible = false;
        hoverSpec = null;
        return;
      }

      const { gx, gz } = worldToGridCoord(pt.x, pt.z);
      const bp = blueprintRef.current;
      const spec = snapHoverToPlacementSpec(
        selectedModelRef.current,
        gx,
        gz,
        manualRotRef.current,
        bp.ambientSeed,
        selectedPaletteRef.current
      );
      const validation = validatePlacement(bp.placements, spec, {
        allowDuplicateLandmarks: allowDupRef.current,
      });

      hoverSpec = spec;
      hoverValid = validation.valid;

      const [wx, wz] = gridToWorldCoord(spec.centerGx, spec.centerGz);
      const wM = spec.wCells * 6.0 - 0.35;
      const dM = spec.dCells * 6.0 - 0.35;
      const hM = spec.tier === 3 ? 8.5 : spec.tier === 2 ? 6.2 : 4.2;

      ghostGroup.visible = true;
      ghostGroup.position.set(wx, 0.08, wz);
      ghostBox.scale.set(wM, hM, dM);
      ghostBox.position.y = hM / 2;
      ghostWire.scale.set(wM, hM, dM);
      ghostWire.position.y = hM / 2;

      ghostArrow.rotation.y = spec.rotationY;
      ghostArrow.position.set(
        Math.sin(spec.rotationY) * (Math.min(wM, dM) / 2),
        0.15,
        Math.cos(spec.rotationY) * (Math.min(wM, dM) / 2)
      );

      ghostBoxMat.color.setHex(hoverValid ? 0x10b981 : 0xf43f5e);
      ghostEdgeMat.color.setHex(hoverValid ? 0x34d399 : 0xfb7185);
    };

    const handlePointerDown = (e: PointerEvent) => {
      isDragging = true;
      dragDistance = 0;
      pointerDownPos = { x: e.clientX, y: e.clientY };
      lastDragPos = { x: e.clientX, y: e.clientY };
      if (cameraViewRef.current === 'BUILD_AERIAL') {
        updateHoverGhost(e.clientX, e.clientY);
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (cameraViewRef.current === 'BUILD_AERIAL') {
        if (isDragging) {
          const dx = e.clientX - lastDragPos.x;
          const dy = e.clientY - lastDragPos.y;
          dragDistance += Math.hypot(dx, dy);
          lastDragPos = { x: e.clientX, y: e.clientY };

          if (dragDistance > 8) {
            // Pan camera smoothly along ground plane aligned to buildOrbitAngle
            const panSpeed = 0.12 * buildZoomRef.current;
            const ang = buildOrbitAngleRef.current;
            const rightX = Math.cos(ang);
            const rightZ = -Math.sin(ang);
            const fwdX = -Math.sin(ang);
            const fwdZ = -Math.cos(ang);

            panTargetRef.current.x = Math.max(
              -70,
              Math.min(70, panTargetRef.current.x - dx * panSpeed * rightX + dy * panSpeed * fwdX)
            );
            panTargetRef.current.z = Math.max(
              -70,
              Math.min(70, panTargetRef.current.z - dx * panSpeed * rightZ + dy * panSpeed * fwdZ)
            );
          }
        }
        updateHoverGhost(e.clientX, e.clientY);
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      const wasClick = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) < 10;
      isDragging = false;

      if (!wasClick) return;

      if (cameraViewRef.current !== 'BUILD_AERIAL') {
        // Allow tapping directly on a visible resident in Walk Mode
        const rect = renderer.domElement.getBoundingClientRect();
        _ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        _ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        _raycaster.setFromCamera(_ndc, camera);
        const tappedRes = residentLayer.pickResidentFromRay(_raycaster);
        if (tappedRes) {
          onTalkRef.current?.(tappedRes);
        }
        return;
      }

      // Build Mode tap action
      const pt = raycastGround(e.clientX, e.clientY);
      if (!pt) return;
      const { gx, gz } = worldToGridCoord(pt.x, pt.z);
      const bp = blueprintRef.current;

      if (toolModeRef.current === 'BUILD' && selectedModelRef.current) {
        updateHoverGhost(e.clientX, e.clientY);
        if (hoverSpec) {
          onPlaceRef.current?.(hoverSpec);
        }
      } else if (toolModeRef.current === 'INSPECT') {
        const hitIdx = findPlacementAtCell(bp.placements, gx, gz);
        onSelectExistingRef.current?.(hitIdx >= 0 ? hitIdx : null);
      } else if (toolModeRef.current === 'DEMOLISH') {
        const hitIdx = findPlacementAtCell(bp.placements, gx, gz);
        if (hitIdx >= 0) {
          onDemolishRef.current?.(hitIdx);
        }
      }
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);

    // ResizeObserver for crisp responsive landscape sizing
    const resizeObs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(1, Math.floor(entry.contentRect.width));
        const h = Math.max(1, Math.floor(entry.contentRect.height));
        if (w !== viewW || h !== viewH) {
          viewW = w;
          viewH = h;
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        }
      }
    });
    resizeObs.observe(container);

    // Main animation loop (strictly performance.now(), zero THREE.Clock)
    let animId = 0;
    let lastNow = performance.now();
    const startNow = lastNow;

    const animate = (now: number) => {
      animId = requestAnimationFrame(animate);
      const delta = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      const elapsed = (now - startNow) / 1000;
      trackFrameRate(now);

      const view = cameraViewRef.current;
      const isBuildView = view === 'BUILD_AERIAL';

      // Toggle build grid guides
      chunkManager.setBuildGuidesVisible(
        isBuildView && toolModeRef.current === 'BUILD',
        selectedModelRef.current === 'STATION'
      );

      if (!isBuildView) {
        ghostGroup.visible = false;
      }

      // Highlight selected existing building in Inspect Mode
      const selIdx = selectedExistingRef.current;
      const selSpec =
        isBuildView && selIdx !== null && selIdx >= 0
          ? blueprintRef.current.placements[selIdx]
          : undefined;
      if (selSpec) {
        const [wx, wz] = gridToWorldCoord(selSpec.centerGx, selSpec.centerGz);
        const wM = selSpec.wCells * 6.0;
        const dM = selSpec.dCells * 6.0;
        const hM = selSpec.tier === 3 ? 12 : selSpec.tier === 2 ? 9 : 6;
        selectGroup.visible = true;
        selectGroup.position.set(wx, hM / 2, wz);
        selectBox.scale.set(wM, hM, dM);
        selectWire.scale.set(wM, hM, dM);
      } else {
        selectGroup.visible = false;
      }

      // Quest proximity ring highlight in Build Mode
      const qZone = questZoneRef.current;
      if (isBuildView && qZone) {
        questZoneRing.visible = true;
        questZoneRing.position.set(qZone.x, 0.22, qZone.z);
        const pulse = qZone.radiusMeters * (1 + Math.sin(elapsed * 3.0) * 0.02);
        questZoneRing.scale.set(pulse, pulse, 1);
      } else {
        questZoneRing.visible = false;
      }

      // Target beacon in Walk Mode
      const beacon = beaconRef.current;
      livingTown.setTargetBeacon(beacon ?? null, Boolean(beacon) && !isBuildView);

      // Walk / Bike movement in street views
      let isMoving = false;
      if (!isBuildView) {
        let forwardInput = 0;
        let turnInput = 0;
        if (keys.has('KeyW') || keys.has('ArrowUp')) forwardInput += 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) forwardInput -= 1;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) turnInput += 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) turnInput -= 1;

        const joy = joystickRef.current;
        if (Math.abs(joy.x) > 0.08 || Math.abs(joy.y) > 0.08) {
          if (view === 'WALK_ISO') {
            // World-relative joystick aligned to isoCamYaw
            const desiredAngle = Math.atan2(joy.x, joy.y) + isoCamYaw;
            const mag = Math.min(1, Math.hypot(joy.x, joy.y));
            playerYaw = wrapAngleRad(
              playerYaw + wrapAngleRad(desiredAngle - playerYaw) * Math.min(1, delta * 10)
            );
            forwardInput = mag;
          } else {
            forwardInput = Math.max(-1, Math.min(1, -joy.y));
            turnInput = Math.max(-1, Math.min(1, -joy.x));
          }
        }

        if (Math.abs(turnInput) > 0.02) {
          playerYaw = wrapAngleRad(playerYaw + turnInput * TURN_SPEED * delta);
        }

        const speed = travelModeRef.current === 'BIKE' ? BIKE_SPEED : WALK_SPEED;
        if (Math.abs(forwardInput) > 0.04) {
          isMoving = true;
          const nextX = playerPos.x + Math.sin(playerYaw) * forwardInput * speed * delta;
          const nextZ = playerPos.z + Math.cos(playerYaw) * forwardInput * speed * delta;
          const [cx, cz] = clampToWalkableCorridor(nextX, nextZ);
          playerPos.x = cx;
          playerPos.z = cz;
          panTargetRef.current = { x: cx, z: cz };
        }

        const isBike = travelModeRef.current === 'BIKE';
        mayorBike.group.visible = isBike;
        if (isBike) {
          mayorBike.updateAnimation(isMoving, delta, isMoving ? speed : 0);
        }
        mayorAvatar.group.position.y = isBike ? 0.24 : 0;
        mayorAvatar.updateAnimation(isMoving, delta, isMoving ? 1.0 : 0, isBike ? 'BIKE' : 'WALK');
        mayorRoot.position.set(playerPos.x, 0.15, playerPos.z);
        mayorRoot.rotation.y = playerYaw;
      } else {
        // Keyboard pan support in Build Mode
        const panStep = 42 * delta * buildZoomRef.current;
        const ang = buildOrbitAngleRef.current;
        const rightX = Math.cos(ang);
        const rightZ = -Math.sin(ang);
        const fwdX = -Math.sin(ang);
        const fwdZ = -Math.cos(ang);

        let px = 0;
        let pz = 0;
        if (keys.has('KeyW') || keys.has('ArrowUp')) pz += 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) pz -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) px += 1;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) px -= 1;
        if (px !== 0 || pz !== 0) {
          panTargetRef.current.x = Math.max(
            -70,
            Math.min(70, panTargetRef.current.x + (px * rightX + pz * fwdX) * panStep)
          );
          panTargetRef.current.z = Math.max(
            -70,
            Math.min(70, panTargetRef.current.z + (px * rightZ + pz * fwdZ) * panStep)
          );
        }
        mayorAvatar.updateAnimation(false, delta, 0, 'WALK');
      }

      // Camera positioning with smooth lerp
      if (isBuildView) {
        const dist = 54 * buildZoomRef.current;
        const height = 46 * buildZoomRef.current;
        const ang = buildOrbitAngleRef.current;
        _camGoalPos.set(
          panTargetRef.current.x + Math.sin(ang) * dist,
          height,
          panTargetRef.current.z + Math.cos(ang) * dist
        );
        _camGoalLook.set(panTargetRef.current.x, 0.5, panTargetRef.current.z);
      } else if (view === 'WALK_STREET') {
        const back = 7.8;
        const up = 3.8;
        _camGoalPos.set(
          playerPos.x - Math.sin(playerYaw) * back,
          up,
          playerPos.z - Math.cos(playerYaw) * back
        );
        _camGoalLook.set(
          playerPos.x + Math.sin(playerYaw) * 5.0,
          1.6,
          playerPos.z + Math.cos(playerYaw) * 5.0
        );
      } else {
        // WALK_ISO telephoto elevated chase camera
        isoCamYaw = wrapAngleRad(
          isoCamYaw + wrapAngleRad(playerYaw - isoCamYaw) * Math.min(1, delta * 2.2)
        );
        _camGoalPos.set(
          playerPos.x - Math.sin(isoCamYaw) * 24.0,
          26.0,
          playerPos.z - Math.cos(isoCamYaw) * 24.0
        );
        _camGoalLook.set(
          playerPos.x + Math.sin(isoCamYaw) * 5.5,
          1.2,
          playerPos.z + Math.cos(isoCamYaw) * 5.5
        );
      }

      const camLerp = Math.min(1, delta * 6.5);
      if (elapsed < 0.05) {
        camera.position.copy(_camGoalPos);
        _camCurrLook.copy(_camGoalLook);
      } else {
        camera.position.lerp(_camGoalPos, camLerp);
        _camCurrLook.lerp(_camGoalLook, camLerp);
      }
      camera.lookAt(_camCurrLook);

      // Update live world systems
      updateTrafficSignals(elapsed);
      treeFoliageUniforms.uTreeTime.value = elapsed;
      updatePerimeterTreeWeather(perimeterScenery, elapsed);
      chunkManager.update(delta, elapsed);
      perimeterRailway.update(elapsed, playerPos.x, playerPos.z, false);
      const atmos = getCompositeAtmosphere(timeOfDayRef.current, weatherRef.current);
      livingTown.update(delta, elapsed, playerPos, atmos.streetlightLevel);
      if (precipSystem) {
        precipSystem.update(elapsed, camera.position);
      }

      const nearby = isBuildView ? null : residentLayer.update(delta, elapsed, playerPos);
      const nearbyId = nearby?.id ?? null;
      if (nearbyId !== lastNearbyIdRef.current) {
        lastNearbyIdRef.current = nearbyId;
        onNearbyRef.current?.(nearby);
      }

      renderer.render(scene, camera);
    };

    animId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animId);
      resizeObs.disconnect();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      domEl.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      syncTownRef.current = null;
      syncAtmoRef.current = null;

      if (precipSystem) {
        scene.remove(precipSystem.mesh);
        precipSystem.dispose();
      }
      residentLayer.dispose();
      chunkManager.dispose();
      livingTown.dispose();
      perimeterRailway.dispose();
      disposeObject3D(perimeterScenery);
      disposeObject3D(skybox);
      disposeObject3D(mayorRoot);
      disposeObject3D(ghostGroup);
      disposeObject3D(selectGroup);
      disposeObject3D(questZoneRing);
      ground.geometry.dispose();
      groundMat.dispose();
      envHandle.dispose();
      cleanup();
    };
  }, [lowPower, joystickRef]);

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden touch-none select-none ${className}`}
    />
  );
};
