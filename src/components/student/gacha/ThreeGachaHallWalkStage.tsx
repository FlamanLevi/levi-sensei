/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Full-Screen First-Person 3D Japanese Gachapon Shop Stage.
 * - Explore all 6 wings & 30 machines in cozy first-person view
 *   (WASD/Arrows, Q/E turn, virtual touch joystick, drag to look, tap-floor, or tap-any-machine!).
 * - True THREE.Frustum culling keeps Walk Mode << 35 draw calls.
 * - Seamless LOD0 -> Hero hot-swap: interacting with a machine swoops the camera in
 *   and replaces the basic instanced cabinet with the full upgraded Hero rig +
 *   visible spinning mechanical agitator paddle + Rapier3D capsule physics!
 */

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  createClassroomRenderer,
  createRoomEnvironmentPMREM,
  disposeObject3D,
  type Classroom3DContext,
  type RoomEnvironmentHandle,
} from '@/utils/classroom3d';
import { buildTomicaVehicle, type TomicaVehicleHandle } from '@/games/tomica/tomicaBuilder';
import { buildProceduralAircraft, type BuiltAircraft } from '@/games/sky_rally/engine/planeBuilder';
import type { SkyAircraftType } from '@/games/sky_rally/engine/types';
import type {
  GachaMachineDef,
  GachaWingId,
  RewardItem,
} from '@/services/rewardCatalog';
import { soundEffects } from '@/services/soundEffects';
import {
  buildGachaMachineRig,
  buildPrizeMedallionMesh,
  type GachaCapsuleCategory,
  type GachaCapsuleVisualStyle,
  type GachaMachineBranding,
  type GachaMachineRig,
  type GachaMachineStyle,
} from './gachaMachineBuilder';
import {
  GachaCapsulePhysicsWorld,
  loadGachaRapier,
  type RapierModule,
} from './gachaCapsulePhysics';
import {
  buildGachaStoreLayout,
  findNearestInteractableMachine,
  isPlayerNearVipGate,
  PLAYER_EYE_HEIGHT,
  PLAYER_SPAWN,
  resolvePlayerWalkStep,
  type GachaStoreMachinePlacement,
} from './gachaStoreLayout';
import { buildGachaStoreWorld, type GachaStoreWorldRig } from './gachaStoreWorldBuilder';
import type { GachaPhase } from './ThreeGachaStage';

export interface ThreeGachaHallWalkStageProps {
  machines: GachaMachineDef[];
  completionMap?: Record<string, boolean>;
  isVipShowroomUnlocked: boolean;
  inspectedMachineId: string | null;
  inspectedStyle: GachaMachineStyle;
  inspectedBranding?: GachaMachineBranding;
  phase: GachaPhase;
  wonCategory: GachaCapsuleCategory;
  wonCapsuleStyle?: GachaCapsuleVisualStyle;
  wonReward?: RewardItem;
  equippedBodyId?: string;
  bonusXp?: number;
  canAfford: boolean;
  autoCrankSignal: number;
  moveInputRef: React.MutableRefObject<{ x: number; y: number }>;
  jumpToWingSignal: { wingId: GachaWingId; seq: number } | null;
  jumpToMachineSignal: { machineId: string; autoInspect?: boolean; seq: number } | null;
  onNearbyMachineChange: (machineId: string | null) => void;
  onVipGateBlocked?: () => void;
  onNearVipGateChange?: (near: boolean) => void;
  onEnterInspect: (machineId: string) => void;
  onCoinSlotTap: () => void;
  onCoinInsertComplete: () => void;
  onCrankProgress?: (progress01: number) => void;
  onCrankComplete: () => void;
  onDropComplete: () => void;
  onCapsuleTap: () => void;
  onOpenComplete: () => void;
}

const FULL_TURN = Math.PI * 2;
const RATCHET_STEP = Math.PI / 6;
const WALK_SPEED = 3.1; // natural indoor first-person pace (m/s)

function normalizeAngleDelta(prev: number, next: number): number {
  let d = next - prev;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export interface GachaInspectCameraPose {
  pos: [number, number, number];
  look: [number, number, number];
}

/**
 * Computes canonical close-up camera framing for inspecting/spinning a gacha machine.
 * Landscape keeps the exact side-offset pose clear of the floating right-hand card;
 * portrait centers horizontally, pulls back proportionally, and aims lower so the
 * full cabinet & floating prize stay clearly above the mobile bottom sheet.
 */
export function computeGachaInspectCameraPose(
  phase: GachaPhase,
  aspect: number
): GachaInspectCameraPose {
  const isDrop = phase === 'dropping' || phase === 'capsule_ready';
  const isReveal = phase === 'opening' || phase === 'opened';
  const isCrank = phase === 'ready_to_crank';

  if (aspect >= 1.0) {
    if (isDrop) return { pos: [0.13, 0.27, 0.76], look: [0.08, 0.16, 0.14] };
    if (isReveal) return { pos: [0.12, 0.34, 0.74], look: [0.07, 0.30, 0.24] };
    if (isCrank) return { pos: [0.15, 0.38, 1.02], look: [0.09, 0.32, 0] };
    return { pos: [0.16, 0.39, 1.06], look: [0.09, 0.34, 0] };
  }

  const safeAspect = Math.max(0.42, aspect);
  const pull = Math.min(1.5, Math.max(1.15, 0.82 / safeAspect));

  if (isDrop) {
    return { pos: [0, 0.24, 0.76 * pull], look: [0, 0.16 - 0.11, 0.14] };
  }
  if (isReveal) {
    return { pos: [0, 0.30, 0.74 * pull], look: [0, 0.30 - 0.12, 0.24] };
  }
  if (isCrank) {
    return { pos: [0, 0.34, 1.02 * pull], look: [0, 0.32 - 0.14, 0] };
  }
  return { pos: [0, 0.36, 1.06 * pull], look: [0, 0.34 - 0.14, 0] };
}

export const ThreeGachaHallWalkStage: React.FC<ThreeGachaHallWalkStageProps> = ({
  machines,
  completionMap,
  isVipShowroomUnlocked,
  inspectedMachineId,
  inspectedStyle,
  inspectedBranding,
  phase,
  wonCategory,
  wonCapsuleStyle = 'standard',
  wonReward,
  equippedBodyId,
  bonusXp,
  canAfford,
  autoCrankSignal,
  moveInputRef,
  jumpToWingSignal,
  jumpToMachineSignal,
  onNearbyMachineChange,
  onVipGateBlocked,
  onNearVipGateChange,
  onEnterInspect,
  onCoinSlotTap,
  onCoinInsertComplete,
  onCrankProgress,
  onCrankComplete,
  onDropComplete,
  onCapsuleTap,
  onOpenComplete,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const propsRef = useRef({
    machines,
    completionMap,
    isVipShowroomUnlocked,
    inspectedMachineId,
    inspectedStyle,
    inspectedBranding,
    phase,
    wonCategory,
    wonCapsuleStyle,
    wonReward,
    equippedBodyId,
    bonusXp,
    canAfford,
    onNearbyMachineChange,
    onVipGateBlocked,
    onNearVipGateChange,
    onEnterInspect,
    onCoinSlotTap,
    onCoinInsertComplete,
    onCrankProgress,
    onCrankComplete,
    onDropComplete,
    onCapsuleTap,
    onOpenComplete,
  });
  propsRef.current = {
    machines,
    completionMap,
    isVipShowroomUnlocked,
    inspectedMachineId,
    inspectedStyle,
    inspectedBranding,
    phase,
    wonCategory,
    wonCapsuleStyle,
    wonReward,
    equippedBodyId,
    bonusXp,
    canAfford,
    onNearbyMachineChange,
    onVipGateBlocked,
    onNearVipGateChange,
    onEnterInspect,
    onCoinSlotTap,
    onCoinInsertComplete,
    onCrankProgress,
    onCrankComplete,
    onDropComplete,
    onCapsuleTap,
    onOpenComplete,
  };

  const engineRef = useRef<{
    ctx: Classroom3DContext | null;
    env: RoomEnvironmentHandle | null;
    scene: THREE.Scene | null;
    storeWorld: GachaStoreWorldRig | null;
    heroAnchor: THREE.Group | null;
    heroRig: GachaMachineRig | null;
    heroKey: string | null;
    rapier: RapierModule | null;
    physics: GachaCapsulePhysicsWorld | null;
    prizeRoot: THREE.Group | null;
    tomicaHandle: TomicaVehicleHandle | null;
    aircraftHandle: BuiltAircraft | null;
    placementMap: Map<string, GachaStoreMachinePlacement>;
  }>({
    ctx: null,
    env: null,
    scene: null,
    storeWorld: null,
    heroAnchor: null,
    heroRig: null,
    heroKey: null,
    rapier: null,
    physics: null,
    prizeRoot: null,
    tomicaHandle: null,
    aircraftHandle: null,
    placementMap: new Map(),
  });

  const stateRef = useRef({
    px: PLAYER_SPAWN.x as number,
    pz: PLAYER_SPAWN.z as number,
    camYaw: Math.PI as number, // looking toward -Z (North Showcase)
    targetCamYaw: Math.PI as number,
    camPitch: 0.0 as number,
    targetCamPitch: 0.0 as number,
    walkBobPhase: 0,
    walkBobAmp: 0,
    autoWalkTarget: null as { x: number; z: number } | null,
    autoInspectMachineId: null as string | null,
    lastNearbyId: null as string | null,
    lastNearVipGate: false,
    walkRingAge: 0,
    keys: new Set<string>(),
    // Hero machine animation state
    prevPhase: 'idle' as GachaPhase,
    phaseElapsed: 0,
    phaseCompleted: false,
    coinSoundPlayed: false,
    dropSoundPlayed: false,
    popSoundPlayed: false,
    crankAngle: 0,
    lastClickStep: 0,
    tumbleIntensity: 0,
    autoCrankActive: false,
    autoCrankStartAngle: 0,
    autoCrankElapsed: 0,
    autoCrankDuration: 1.05,
    heroYawOffset: 0,
    targetHeroYawOffset: 0,
    flapAngle: 0,
    prizeBuiltKey: '',
    // Pointer state
    activePointerId: -1,
    pointerDownX: 0,
    pointerDownY: 0,
    lastPointerX: 0,
    lastPointerY: 0,
    lastDragAngle: 0,
    isCrankDragging: false,
    isOrbitDragging: false,
    // Smooth camera state
    camPos: new THREE.Vector3(PLAYER_SPAWN.x, PLAYER_EYE_HEIGHT, PLAYER_SPAWN.z),
    camLook: new THREE.Vector3(PLAYER_SPAWN.x, PLAYER_EYE_HEIGHT, PLAYER_SPAWN.z - 2.0),
  });

  const clearPrizeObject = () => {
    const eng = engineRef.current;
    if (eng.tomicaHandle) {
      eng.tomicaHandle.dispose();
      eng.tomicaHandle = null;
    }
    if (eng.aircraftHandle) {
      eng.aircraftHandle.dispose();
      eng.aircraftHandle = null;
    }
    if (eng.prizeRoot) {
      eng.prizeRoot.parent?.remove(eng.prizeRoot);
      disposeObject3D(eng.prizeRoot);
      eng.prizeRoot = null;
    }
    stateRef.current.prizeBuiltKey = '';
  };

  const unmountHeroRig = () => {
    const eng = engineRef.current;
    clearPrizeObject();
    if (eng.physics) {
      eng.physics.dispose();
      eng.physics = null;
    }
    if (eng.heroRig && eng.heroAnchor) {
      eng.heroAnchor.remove(eng.heroRig.group);
      eng.heroRig.dispose();
      eng.heroRig = null;
    }
    if (eng.heroAnchor && eng.scene) {
      eng.scene.remove(eng.heroAnchor);
      eng.heroAnchor = null;
    }
    eng.heroKey = null;
  };

  const ensurePrizeObject = (rig: GachaMachineRig, anchor: THREE.Group) => {
    const { wonReward: reward, wonCategory: cat, bonusXp: xp, equippedBodyId: eqBody } =
      propsRef.current;
    const key = reward ? `reward:${reward.id}` : `master:${xp ?? 300}`;
    if (stateRef.current.prizeBuiltKey === key && engineRef.current.prizeRoot) return;

    clearPrizeObject();
    const eng = engineRef.current;
    const root = new THREE.Group();
    root.name = 'gacha_walk_prize_reveal_root';

    const isKartBody = reward?.type === 'kart_body';
    const isKartPaint = reward?.type === 'kart_paint';
    const isAircraftBody = reward?.type === 'aircraft_body';

    if (isKartBody) {
      const car = buildTomicaVehicle({
        bodyId: reward.payload,
        paintId: 'RED_COMET',
        finish: 'gloss',
        scale: 0.072,
      });
      eng.tomicaHandle = car;
      car.root.position.y = -0.04;
      car.root.rotation.set(0.14, -0.58, 0);
      root.add(car.root);
    } else if (isKartPaint) {
      const targetBodyId = eqBody && eqBody !== 'formula_kart' ? eqBody : 'jdm_gtr';
      const car = buildTomicaVehicle({
        bodyId: targetBodyId,
        paintId: reward.paintId || reward.payload,
        finish: reward.finish,
        scale: 0.072,
      });
      eng.tomicaHandle = car;
      car.root.position.y = -0.04;
      car.root.rotation.set(0.14, -0.58, 0);
      root.add(car.root);
    } else if (isAircraftBody) {
      const aircraft = buildProceduralAircraft(reward.payload as SkyAircraftType, 'RED_COMET', {
        scale: 0.068,
        paintMode: 'original',
        hideLandingGear: true,
      });
      eng.aircraftHandle = aircraft;
      aircraft.group.position.set(0, 0, 0);
      aircraft.group.rotation.set(0.18, -0.62, -0.14);
      root.add(aircraft.group);
    } else {
      const icon = reward?.icon ?? '⭐️';
      const label = reward ? (reward.type === 'flag' ? reward.nameEn : undefined) : `+${xp ?? 300} XP`;
      const medallion = buildPrizeMedallionMesh({ icon, category: cat, label });
      root.add(medallion);
    }

    root.position.copy(rig.chuteAnchors.revealCenter);
    root.position.y += 0.03;
    root.scale.setScalar(0.01);
    root.visible = false;
    eng.prizeRoot = root;
    anchor.add(root);
    stateRef.current.prizeBuiltKey = key;
  };

  const syncHeroRig = (
    machineId: string | null,
    style: GachaMachineStyle,
    branding?: GachaMachineBranding
  ) => {
    const eng = engineRef.current;
    if (!eng.scene) return;

    if (!machineId) {
      unmountHeroRig();
      return;
    }

    const slot = eng.placementMap.get(machineId);
    if (!slot) return;

    const nextKey = `${machineId}:${style}:${branding?.costGold ?? ''}`;
    if (eng.heroKey === nextKey && eng.heroRig && eng.heroAnchor) return;

    unmountHeroRig();

    const anchor = new THREE.Group();
    anchor.name = `hero_anchor_${machineId}`;
    anchor.position.set(slot.x, slot.y, slot.z);
    anchor.rotation.y = slot.rotY;
    eng.scene.add(anchor);

    const rig = buildGachaMachineRig(style, branding);
    rig.dispensedCapsule.setCategory(propsRef.current.wonCategory, propsRef.current.wonCapsuleStyle);
    anchor.add(rig.group);
    anchor.updateMatrixWorld(true);

    eng.heroAnchor = anchor;
    eng.heroRig = rig;
    eng.heroKey = nextKey;

    stateRef.current.heroYawOffset = 0;
    stateRef.current.targetHeroYawOffset = 0;
    stateRef.current.crankAngle = 0;
    stateRef.current.lastClickStep = 0;
    stateRef.current.autoCrankActive = false;

    if (eng.rapier) {
      eng.physics = new GachaCapsulePhysicsWorld(eng.rapier, style);
    }
  };

  // Trigger button auto-crank when autoCrankSignal increments
  const lastSignalRef = useRef(autoCrankSignal);
  useEffect(() => {
    if (autoCrankSignal === lastSignalRef.current) return;
    lastSignalRef.current = autoCrankSignal;
    if (!propsRef.current.inspectedMachineId || propsRef.current.phase !== 'ready_to_crank') return;
    const st = stateRef.current;
    if (st.phaseCompleted) return;
    st.autoCrankActive = true;
    st.autoCrankStartAngle = st.crankAngle;
    st.autoCrankElapsed = 0;
    const remainingFrac = Math.max(0.25, 1 - st.crankAngle / FULL_TURN);
    st.autoCrankDuration = 0.95 * remainingFrac + 0.15;
    st.targetHeroYawOffset = 0;
  }, [autoCrankSignal]);

  // Swap LOD0 <-> Hero rig whenever inspectedMachineId or style changes
  useEffect(() => {
    if (engineRef.current.scene) {
      syncHeroRig(inspectedMachineId, inspectedStyle, inspectedBranding);
    }
  }, [inspectedMachineId, inspectedStyle, inspectedBranding]);

  // Keep dispensed capsule palette synced
  useEffect(() => {
    engineRef.current.heroRig?.dispensedCapsule.setCategory(wonCategory, wonCapsuleStyle);
  }, [wonCategory, wonCapsuleStyle]);

  // Keep VIP Showroom velvet-rope barrier synced with student unlock state
  useEffect(() => {
    const world = engineRef.current.storeWorld;
    if (!world) return;
    world.setVipGateUnlocked(isVipShowroomUnlocked);
    if (isVipShowroomUnlocked && stateRef.current.lastNearVipGate) {
      stateRef.current.lastNearVipGate = false;
      propsRef.current.onNearVipGateChange?.(false);
    }
  }, [isVipShowroomUnlocked]);

  // Handle quick-jump wing signal
  const lastWingSeqRef = useRef(0);
  useEffect(() => {
    if (!jumpToWingSignal || jumpToWingSignal.seq === lastWingSeqRef.current) return;
    lastWingSeqRef.current = jumpToWingSignal.seq;
    const world = engineRef.current.storeWorld;
    if (!world) return;
    const st = stateRef.current;
    if (jumpToWingSignal.wingId === 'showroom' && !propsRef.current.isVipShowroomUnlocked) {
      const spot = world.layout.vipGatePreviewSpot;
      st.px = spot.x;
      st.pz = spot.z;
      st.camYaw = spot.yaw;
      st.targetCamYaw = spot.yaw;
      st.targetCamPitch = 0.0;
      st.autoWalkTarget = null;
      st.autoInspectMachineId = null;
      world.walkTargetRing.visible = false;
      propsRef.current.onVipGateBlocked?.();
      return;
    }
    const bay = world.layout.wingBays.find((b) => b.wingId === jumpToWingSignal.wingId);
    if (!bay) return;
    st.px = bay.walkTargetX;
    st.pz = bay.walkTargetZ;
    st.camYaw = bay.walkTargetYaw;
    st.targetCamYaw = bay.walkTargetYaw;
    st.targetCamPitch = 0.0;
    st.autoWalkTarget = null;
    st.autoInspectMachineId = null;
    world.walkTargetRing.visible = false;
  }, [jumpToWingSignal]);

  // Handle quick-jump machine signal (e.g. from Locker "Go to Machine →")
  const lastMachineSeqRef = useRef(0);
  useEffect(() => {
    if (!jumpToMachineSignal || jumpToMachineSignal.seq === lastMachineSeqRef.current) return;
    lastMachineSeqRef.current = jumpToMachineSignal.seq;
    const world = engineRef.current.storeWorld;
    const slot = engineRef.current.placementMap.get(jumpToMachineSignal.machineId);
    if (!slot || !world) return;
    const st = stateRef.current;
    if (slot.requiredLevel && !propsRef.current.isVipShowroomUnlocked) {
      const spot = world.layout.vipGatePreviewSpot;
      st.px = spot.x;
      st.pz = spot.z;
      st.camYaw = spot.yaw;
      st.targetCamYaw = spot.yaw;
      st.targetCamPitch = 0.0;
      st.autoWalkTarget = null;
      st.autoInspectMachineId = null;
      world.walkTargetRing.visible = false;
      propsRef.current.onVipGateBlocked?.();
      return;
    }
    st.px = slot.interactX;
    st.pz = slot.interactZ;
    const faceYaw = Math.atan2(slot.x - slot.interactX, slot.z - slot.interactZ);
    st.camYaw = faceYaw;
    st.targetCamYaw = faceYaw;
    st.targetCamPitch = 0.0;
    st.autoWalkTarget = null;
    st.autoInspectMachineId = null;
    world.walkTargetRing.visible = false;
    if (jumpToMachineSignal.autoInspect) {
      propsRef.current.onEnterInspect(slot.machineId);
    }
  }, [jumpToMachineSignal]);

  // Main Three.js scene lifecycle
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const ctx = createClassroomRenderer(container, {
      fov: 56,
      near: 0.08,
      far: 45,
      isStudentView: true,
      enableDrs: true,
      clearColor: 0x93c5fd,
      toneMappingExposure: 0.96,
      cameraPosition: [PLAYER_SPAWN.x, PLAYER_EYE_HEIGHT, PLAYER_SPAWN.z],
      cameraLookAt: [PLAYER_SPAWN.x, PLAYER_EYE_HEIGHT, PLAYER_SPAWN.z - 2.0],
      onContextLost: () => setContextLost(true),
      onContextRestored: () => setContextLost(false),
    });

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xbae6fd, 18, 44);
    const env = createRoomEnvironmentPMREM(ctx.renderer, 0.04);
    scene.environment = env.texture;

    // Warm cozy interior + sunny afternoon storefront daylight (0 dynamic shadow maps)
    const hemi = new THREE.HemisphereLight(0xfffdf7, 0xd4a373, 0.78);
    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.05);
    keyLight.position.set(3.5, 7.5, 6.5);
    const rimLight = new THREE.DirectionalLight(0xbae6fd, 0.42);
    rimLight.position.set(-4.5, 5.0, -5.0);
    scene.add(hemi, keyLight, rimLight);

    // Build store floorplan & frustum-culled world
    const layout = buildGachaStoreLayout(propsRef.current.machines);
    const storeWorld = buildGachaStoreWorld({
      layout,
      completionMap: propsRef.current.completionMap,
    });
    storeWorld.setVipGateUnlocked(propsRef.current.isVipShowroomUnlocked);
    scene.add(storeWorld.group);

    const placementMap = new Map<string, GachaStoreMachinePlacement>();
    layout.placements.forEach((p) => placementMap.set(p.machineId, p));

    engineRef.current.ctx = ctx;
    engineRef.current.env = env;
    engineRef.current.scene = scene;
    engineRef.current.storeWorld = storeWorld;
    engineRef.current.placementMap = placementMap;

    // If opened directly with an inspected machine, mount it immediately
    if (propsRef.current.inspectedMachineId) {
      syncHeroRig(
        propsRef.current.inspectedMachineId,
        propsRef.current.inspectedStyle,
        propsRef.current.inspectedBranding
      );
    }

    // Lazy-load Rapier3D WASM in the background
    let isDisposed = false;
    void loadGachaRapier().then((R) => {
      if (isDisposed || !R) return;
      const eng = engineRef.current;
      eng.rapier = R;
      if (eng.heroRig && !eng.physics) {
        eng.physics = new GachaCapsulePhysicsWorld(R, eng.heroRig.style);
      }
    });

    // Keyboard listeners for Walk Mode (WASD / Arrow keys)
    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        if (!propsRef.current.inspectedMachineId) e.preventDefault();
      }
      stateRef.current.keys.add(e.key.toLowerCase());
    };
    const onKeyUp = (e: KeyboardEvent) => {
      stateRef.current.keys.delete(e.key.toLowerCase());
    };
    const onBlur = () => {
      stateRef.current.keys.clear();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    // Raycasting & pointer helpers
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const tmpWorld = new THREE.Vector3();

    const updateNdc = (clientX: number, clientY: number) => {
      const rect = ctx.renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      return rect;
    };

    const projectCrankScreenPos = (rig: GachaMachineRig) => {
      const rect = ctx.renderer.domElement.getBoundingClientRect();
      tmpWorld.copy(rig.chuteAnchors.crankCenter);
      rig.group.localToWorld(tmpWorld);
      tmpWorld.project(ctx.camera);
      return {
        x: rect.left + (tmpWorld.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-tmpWorld.y * 0.5 + 0.5) * rect.height,
      };
    };

    const onPointerDown = (e: PointerEvent) => {
      const st = stateRef.current;
      st.activePointerId = e.pointerId;
      st.pointerDownX = e.clientX;
      st.pointerDownY = e.clientY;
      st.lastPointerX = e.clientX;
      st.lastPointerY = e.clientY;
      st.isCrankDragging = false;
      st.isOrbitDragging = false;

      const rig = engineRef.current.heroRig;
      if (propsRef.current.inspectedMachineId && rig) {
        const curPhase = propsRef.current.phase;
        const rect = updateNdc(e.clientX, e.clientY);
        raycaster.setFromCamera(pointerNdc, ctx.camera);

        if (curPhase === 'ready_to_crank' && !st.phaseCompleted) {
          const hitCrank = raycaster.intersectObject(rig.crankHitMesh, false).length > 0;
          const crankScreen = projectCrankScreenPos(rig);
          const distToCrank = Math.hypot(e.clientX - crankScreen.x, e.clientY - crankScreen.y);
          if (hitCrank || distToCrank <= 115) {
            st.isCrankDragging = true;
            st.autoCrankActive = false;
            st.lastDragAngle = Math.atan2(e.clientY - crankScreen.y, e.clientX - crankScreen.x);
            st.targetHeroYawOffset = 0;
            try { ctx.renderer.domElement.setPointerCapture(e.pointerId); } catch {}
            return;
          }
        }

        if (curPhase === 'capsule_ready') {
          const hitCap = raycaster.intersectObject(rig.dispensedCapsule.hitMesh, false).length > 0;
          const inLowerHalf = e.clientY - rect.top > rect.height * 0.42;
          if (hitCap || inLowerHalf) {
            propsRef.current.onCapsuleTap();
            return;
          }
        }
      }

      st.isOrbitDragging = true;
      try { ctx.renderer.domElement.setPointerCapture(e.pointerId); } catch {}
    };

    const onPointerMove = (e: PointerEvent) => {
      const st = stateRef.current;
      if (e.pointerId !== st.activePointerId) return;

      const rig = engineRef.current.heroRig;
      if (propsRef.current.inspectedMachineId && rig) {
        if (st.isCrankDragging && propsRef.current.phase === 'ready_to_crank' && !st.phaseCompleted) {
          const crankScreen = projectCrankScreenPos(rig);
          const curAngle = Math.atan2(e.clientY - crankScreen.y, e.clientX - crankScreen.x);
          const delta = normalizeAngleDelta(st.lastDragAngle, curAngle);
          st.lastDragAngle = curAngle;
          if (delta > 0.004) {
            st.crankAngle = Math.min(FULL_TURN, st.crankAngle + delta * 1.15);
            st.tumbleIntensity = Math.min(1, st.tumbleIntensity + delta * 2.2);
            const step = Math.floor(st.crankAngle / RATCHET_STEP);
            if (step > st.lastClickStep) {
              st.lastClickStep = step;
              const prog = Math.min(1, st.crankAngle / FULL_TURN);
              soundEffects.playGachaCrankClick(prog);
              propsRef.current.onCrankProgress?.(prog);
            }
            if (st.crankAngle >= FULL_TURN - 0.03) {
              st.crankAngle = FULL_TURN;
              st.phaseCompleted = true;
              st.isCrankDragging = false;
              propsRef.current.onCrankProgress?.(1);
              propsRef.current.onCrankComplete();
            }
          }
          return;
        }
        if (st.isOrbitDragging) {
          const dx = e.clientX - st.lastPointerX;
          st.lastPointerX = e.clientX;
          const maxYaw = (26 * Math.PI) / 180;
          st.targetHeroYawOffset = Math.max(-maxYaw, Math.min(maxYaw, st.targetHeroYawOffset + dx * 0.0075));
        }
        return;
      }

      if (st.isOrbitDragging) {
        const dx = e.clientX - st.lastPointerX;
        const dy = e.clientY - st.lastPointerY;
        st.lastPointerX = e.clientX;
        st.lastPointerY = e.clientY;
        // Street-view / panoramic first-person drag look
        st.targetCamYaw += dx * 0.0048;
        st.targetCamPitch = Math.max(-0.32, Math.min(0.26, st.targetCamPitch + dy * 0.0032));
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const st = stateRef.current;
      if (e.pointerId !== st.activePointerId) return;
      const movedDist = Math.hypot(e.clientX - st.pointerDownX, e.clientY - st.pointerDownY);
      const wasOrbit = st.isOrbitDragging;
      st.isOrbitDragging = false;
      st.isCrankDragging = false;
      st.activePointerId = -1;
      try { ctx.renderer.domElement.releasePointerCapture(e.pointerId); } catch {}

      if (!wasOrbit || movedDist >= 10) return;

      updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, ctx.camera);

      // Inspect mode short tap: coin slot OR dome tap bounce
      const rig = engineRef.current.heroRig;
      if (propsRef.current.inspectedMachineId && rig) {
        const curPhase = propsRef.current.phase;
        if (curPhase === 'idle' || curPhase === 'opened') {
          if (propsRef.current.canAfford && raycaster.intersectObject(rig.coinSlotHitMesh, false).length > 0) {
            propsRef.current.onCoinSlotTap();
            return;
          }
          if (engineRef.current.physics && raycaster.intersectObject(rig.chamberHitMesh, false).length > 0) {
            engineRef.current.physics.nudgePile();
            soundEffects.playTick();
          }
        }
        return;
      }

      // First-person short tap: machine -> inspect immediately if close, else walk & inspect
      const hitMachine = storeWorld.raycastMachine(raycaster.ray);
      if (hitMachine) {
        if (hitMachine.requiredLevel && !propsRef.current.isVipShowroomUnlocked) {
          const spot = layout.vipGatePreviewSpot;
          st.autoWalkTarget = { x: spot.x, z: spot.z };
          st.autoInspectMachineId = null;
          st.walkRingAge = 0;
          storeWorld.walkTargetRing.position.set(spot.x, 0.018, spot.z);
          storeWorld.walkTargetRing.visible = true;
          propsRef.current.onVipGateBlocked?.();
          return;
        }
        const distToMachine = Math.hypot(hitMachine.x - st.px, hitMachine.z - st.pz);
        if (distToMachine <= 1.85) {
          st.autoWalkTarget = null;
          st.autoInspectMachineId = null;
          storeWorld.walkTargetRing.visible = false;
          const faceYaw = Math.atan2(hitMachine.x - st.px, hitMachine.z - st.pz);
          st.targetCamYaw = faceYaw;
          st.targetCamPitch = 0.0;
          propsRef.current.onEnterInspect(hitMachine.machineId);
          return;
        }
        st.autoWalkTarget = { x: hitMachine.interactX, z: hitMachine.interactZ };
        st.autoInspectMachineId = hitMachine.machineId;
        st.walkRingAge = 0;
        storeWorld.walkTargetRing.position.set(hitMachine.interactX, 0.018, hitMachine.interactZ);
        storeWorld.walkTargetRing.visible = true;
        return;
      }

      if (raycaster.ray.intersectPlane(floorPlane, tmpWorld)) {
        const clamped = resolvePlayerWalkStep(
          tmpWorld.x,
          tmpWorld.z,
          0,
          0,
          layout.obstacles,
          undefined,
          {
            isVipShowroomUnlocked: propsRef.current.isVipShowroomUnlocked,
            vipGateObstacle: layout.vipGateObstacle,
          }
        );
        st.autoWalkTarget = { x: clamped.x, z: clamped.z };
        st.autoInspectMachineId = null;
        st.walkRingAge = 0;
        storeWorld.walkTargetRing.position.set(clamped.x, 0.018, clamped.z);
        storeWorld.walkTargetRing.visible = true;
      }
    };

    const dom = ctx.renderer.domElement;
    dom.style.touchAction = 'none';
    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerUp);

    // Pre-allocated scratch math objects (0 GC/frame)
    const frustum = new THREE.Frustum();
    const projScreenMat = new THREE.Matrix4();
    const goalCamPos = new THREE.Vector3();
    const goalCamLook = new THREE.Vector3();
    const localCamPos = new THREE.Vector3();
    const localCamLook = new THREE.Vector3();

    const startMs = performance.now();
    let prevMs = startMs;
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const nowMs = performance.now();
      const rawDt = (nowMs - prevMs) * 0.001;
      prevMs = nowMs;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      const elapsedSec = (nowMs - startMs) * 0.001;
      ctx.trackFrameRate(rawDt);

      const st = stateRef.current;
      const eng = engineRef.current;
      const inspectedId = propsRef.current.inspectedMachineId;

      if (!inspectedId) {
        // -------------------------------------------------------------------
        // FIRST-PERSON WALK MODE
        // -------------------------------------------------------------------
        if (st.keys.has('q')) st.targetCamYaw += dt * 1.9;
        if (st.keys.has('e')) st.targetCamYaw -= dt * 1.9;

        let inputX = moveInputRef.current.x;
        let inputY = moveInputRef.current.y; // +1 down / -1 up on joystick screen
        if (st.keys.has('w') || st.keys.has('arrowup')) inputY -= 1;
        if (st.keys.has('s') || st.keys.has('arrowdown')) inputY += 1;
        if (st.keys.has('a') || st.keys.has('arrowleft')) inputX -= 1;
        if (st.keys.has('d') || st.keys.has('arrowright')) inputX += 1;

        const inputLen = Math.hypot(inputX, inputY);
        let moveX = 0;
        let moveZ = 0;
        let isMoving = false;

        if (inputLen > 0.12) {
          // Manual input cancels any tap-to-walk target
          st.autoWalkTarget = null;
          st.autoInspectMachineId = null;
          storeWorld.walkTargetRing.visible = false;

          const mag = Math.min(1, inputLen);
          const nx = inputX / inputLen;
          const ny = inputY / inputLen;
          // Camera forward vector in XZ plane (camYaw = PI -> facing -Z)
          const fwdX = Math.sin(st.camYaw);
          const fwdZ = Math.cos(st.camYaw);
          const rightX = -fwdZ;
          const rightZ = fwdX;
          moveX = (fwdX * -ny + rightX * nx) * WALK_SPEED * mag;
          moveZ = (fwdZ * -ny + rightZ * nx) * WALK_SPEED * mag;
          isMoving = true;
        } else if (st.autoWalkTarget) {
          const dx = st.autoWalkTarget.x - st.px;
          const dz = st.autoWalkTarget.z - st.pz;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.22) {
            const autoId = st.autoInspectMachineId;
            st.autoWalkTarget = null;
            st.autoInspectMachineId = null;
            storeWorld.walkTargetRing.visible = false;
            if (autoId) {
              const slot = eng.placementMap.get(autoId);
              if (slot?.requiredLevel && !propsRef.current.isVipShowroomUnlocked) {
                propsRef.current.onVipGateBlocked?.();
              } else {
                if (slot) {
                  const faceYaw = Math.atan2(slot.x - st.px, slot.z - st.pz);
                  st.targetCamYaw = faceYaw;
                  st.targetCamPitch = 0.0;
                }
                propsRef.current.onEnterInspect(autoId);
              }
            }
          } else {
            moveX = (dx / dist) * WALK_SPEED;
            moveZ = (dz / dist) * WALK_SPEED;
            st.targetCamYaw = Math.atan2(moveX, moveZ);
            isMoving = true;
          }
        }

        if (isMoving) {
          const next = resolvePlayerWalkStep(
            st.px,
            st.pz,
            moveX * dt,
            moveZ * dt,
            layout.obstacles,
            undefined,
            {
              isVipShowroomUnlocked: propsRef.current.isVipShowroomUnlocked,
              vipGateObstacle: layout.vipGateObstacle,
            }
          );
          st.px = next.x;
          st.pz = next.z;
          st.walkBobPhase += dt * 9.5;
        }
        st.walkBobAmp += ((isMoving ? 0.02 : 0) - st.walkBobAmp) * Math.min(1, dt * 10);

        // Animate walk-target floor ring
        if (storeWorld.walkTargetRing.visible) {
          st.walkRingAge += dt;
          const pulse = 1 + Math.sin(st.walkRingAge * 8) * 0.14;
          storeWorld.walkTargetRing.scale.setScalar(pulse);
        }

        // Level 5 VIP Gate proximity detection
        const nearVipGate = !propsRef.current.isVipShowroomUnlocked && isPlayerNearVipGate(st.px, st.pz);
        if (nearVipGate !== st.lastNearVipGate) {
          st.lastNearVipGate = nearVipGate;
          propsRef.current.onNearVipGateChange?.(nearVipGate);
        }

        // Proximity detection -> facing-aware single middle-row machine highlight ring & interact card
        const nearest = findNearestInteractableMachine(st.px, st.pz, layout.placements, 0.95, st.camYaw);
        const nearbyPlacement =
          nearest && (!nearest.placement.requiredLevel || propsRef.current.isVipShowroomUnlocked)
            ? nearest.placement
            : null;
        const nearbyId = nearbyPlacement ? nearbyPlacement.machineId : null;
        if (nearbyPlacement) {
          storeWorld.highlightRing.visible = true;
          storeWorld.highlightRing.position.set(
            nearbyPlacement.interactX,
            0.016,
            nearbyPlacement.interactZ
          );
          const s = 1 + Math.sin(elapsedSec * 5.2) * 0.08;
          storeWorld.highlightRing.scale.setScalar(s);
        } else {
          storeWorld.highlightRing.visible = false;
        }
        if (nearbyId !== st.lastNearbyId) {
          st.lastNearbyId = nearbyId;
          propsRef.current.onNearbyMachineChange(nearbyId);
        }

        // Smooth first-person eye camera
        st.camYaw += normalizeAngleDelta(st.camYaw, st.targetCamYaw) * Math.min(1, dt * 12);
        st.camPitch += (st.targetCamPitch - st.camPitch) * Math.min(1, dt * 12);
        const eyeY = PLAYER_EYE_HEIGHT + Math.sin(st.walkBobPhase) * st.walkBobAmp;
        const cosP = Math.cos(st.camPitch);
        goalCamPos.set(st.px, eyeY, st.pz);
        goalCamLook.set(
          st.px + Math.sin(st.camYaw) * cosP * 2.0,
          eyeY + Math.sin(st.camPitch) * 2.0,
          st.pz + Math.cos(st.camYaw) * cosP * 2.0
        );
      } else {
        // -------------------------------------------------------------------
        // INSPECT / SPIN MODE (Hot-swapped Upgraded Hero Rig + Rapier3D)
        // -------------------------------------------------------------------
        storeWorld.highlightRing.visible = false;
        storeWorld.walkTargetRing.visible = false;
        if (st.lastNearVipGate) {
          st.lastNearVipGate = false;
          propsRef.current.onNearVipGateChange?.(false);
        }

        const rig = eng.heroRig;
        const anchor = eng.heroAnchor;
        if (rig && anchor) {
          const curPhase = propsRef.current.phase;
          if (curPhase !== st.prevPhase) {
            st.prevPhase = curPhase;
            st.phaseElapsed = 0;
            st.phaseCompleted = false;

            if (curPhase === 'idle' || curPhase === 'coin_inserting') {
              st.crankAngle = 0;
              st.lastClickStep = 0;
              st.autoCrankActive = false;
              st.coinSoundPlayed = false;
              st.dropSoundPlayed = false;
              st.popSoundPlayed = false;
              st.targetHeroYawOffset = 0;
              rig.coinMesh.visible = false;
              rig.dispensedCapsule.root.visible = false;
              rig.sparkleBurst.update(0);
              clearPrizeObject();
            } else if (curPhase === 'ready_to_crank') {
              rig.coinMesh.visible = false;
              st.targetHeroYawOffset = 0;
            } else if (curPhase === 'dropping') {
              eng.physics?.triggerDispenseCollapse();
              rig.dispensedCapsule.setCategory(
                propsRef.current.wonCategory,
                propsRef.current.wonCapsuleStyle
              );
              rig.dispensedCapsule.root.visible = true;
              rig.dispensedCapsule.topHalf.position.set(0, 0, 0);
              rig.dispensedCapsule.topHalf.rotation.set(0, 0, 0);
              rig.dispensedCapsule.bottomHalf.position.set(0, 0, 0);
              (rig.dispensedCapsule.innerGlow.material as THREE.MeshBasicMaterial).opacity = 0;
              st.dropSoundPlayed = false;
              st.targetHeroYawOffset = 0;
            } else if (curPhase === 'opening') {
              st.popSoundPlayed = false;
              st.targetHeroYawOffset = 0;
              ensurePrizeObject(rig, anchor);
            }
          }

          st.phaseElapsed += dt;
          st.tumbleIntensity = Math.max(0, st.tumbleIntensity - dt * 1.4);

          if (!st.isOrbitDragging && curPhase !== 'idle' && curPhase !== 'opened') {
            st.targetHeroYawOffset = 0;
          }
          st.heroYawOffset += (st.targetHeroYawOffset - st.heroYawOffset) * Math.min(1, dt * 8);
          rig.group.rotation.y = st.heroYawOffset;

          // LEDs
          if (curPhase === 'ready_to_crank') {
            rig.setLedState(st.crankAngle > 0.05 ? 'spinning' : 'ready', elapsedSec);
          } else if (curPhase === 'dropping' || curPhase === 'opening') {
            rig.setLedState('spinning', elapsedSec);
          } else if (curPhase === 'capsule_ready' || curPhase === 'opened') {
            rig.setLedState('win', elapsedSec);
          } else {
            rig.setLedState('idle', elapsedSec);
          }

          // Phase animations
          if (curPhase === 'coin_inserting') {
            const p = Math.min(1, st.phaseElapsed / 0.65);
            rig.coinMesh.visible = true;
            rig.coinMesh.position.lerpVectors(rig.chuteAnchors.coinStart, rig.chuteAnchors.coinEnd, p);
            rig.coinMesh.rotation.y = p * Math.PI * 3.5;
            if (p >= 0.68 && !st.coinSoundPlayed) {
              st.coinSoundPlayed = true;
              soundEffects.playCoinInsert();
            }
            if (p >= 1 && !st.phaseCompleted) {
              st.phaseCompleted = true;
              propsRef.current.onCoinInsertComplete();
            }
          } else if (curPhase === 'ready_to_crank' && st.autoCrankActive) {
            st.autoCrankElapsed += dt;
            const t = Math.min(1, st.autoCrankElapsed / st.autoCrankDuration);
            const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
            st.crankAngle = st.autoCrankStartAngle + (FULL_TURN - st.autoCrankStartAngle) * eased;
            st.tumbleIntensity = 0.95;
            const step = Math.floor(st.crankAngle / RATCHET_STEP);
            if (step > st.lastClickStep) {
              st.lastClickStep = step;
              const prog = Math.min(1, st.crankAngle / FULL_TURN);
              soundEffects.playGachaCrankClick(prog);
              propsRef.current.onCrankProgress?.(prog);
            }
            if (t >= 1 && !st.phaseCompleted) {
              st.autoCrankActive = false;
              st.crankAngle = FULL_TURN;
              st.phaseCompleted = true;
              propsRef.current.onCrankProgress?.(1);
              propsRef.current.onCrankComplete();
            }
          } else if (curPhase === 'dropping') {
            const p = Math.min(1, st.phaseElapsed / 0.72);
            const cap = rig.dispensedCapsule.root;
            cap.visible = true;
            if (p < 0.45) {
              const u = p / 0.45;
              cap.position.lerpVectors(rig.chuteAnchors.dropStart, rig.chuteAnchors.chuteBend, u * u);
            } else {
              const u = (p - 0.45) / 0.55;
              const bounce = Math.abs(Math.sin(u * Math.PI * 1.5)) * (1 - u) * 0.04;
              cap.position.lerpVectors(rig.chuteAnchors.chuteBend, rig.chuteAnchors.trayRest, u);
              cap.position.y += bounce;
              st.flapAngle = Math.sin(u * Math.PI) * 0.72;
              if (!st.dropSoundPlayed) {
                st.dropSoundPlayed = true;
                soundEffects.playCapsuleDrop();
              }
            }
            cap.rotation.set(p * Math.PI * 2.8, Math.sin(elapsedSec * 3) * 0.2, p * 0.9);
            if (p >= 1 && !st.phaseCompleted) {
              st.phaseCompleted = true;
              st.flapAngle = 0;
              propsRef.current.onDropComplete();
            }
          } else if (curPhase === 'capsule_ready') {
            const cap = rig.dispensedCapsule.root;
            cap.visible = true;
            cap.position.copy(rig.chuteAnchors.trayRest);
            cap.position.y += Math.abs(Math.sin(elapsedSec * 4.5)) * 0.012;
            cap.rotation.set(0.18 + Math.sin(elapsedSec * 7) * 0.08, elapsedSec * 1.2, Math.cos(elapsedSec * 6) * 0.07);
            st.flapAngle += (0 - st.flapAngle) * Math.min(1, dt * 10);
          } else if (curPhase === 'opening') {
            const p = Math.min(1, st.phaseElapsed / 0.85);
            const cap = rig.dispensedCapsule.root;
            const glowMat = rig.dispensedCapsule.innerGlow.material as THREE.MeshBasicMaterial;
            cap.visible = true;
            const moveT = Math.min(1, p / 0.34);
            const moveEase = 1 - Math.pow(1 - moveT, 3);
            cap.position.lerpVectors(rig.chuteAnchors.trayRest, rig.chuteAnchors.revealCenter, moveEase);
            const shake = p < 0.32 ? Math.sin(p * 65) * 0.14 * (p / 0.32) : 0;
            cap.rotation.set(0.12, shake * 0.5, shake);
            if (p >= 0.32) {
              if (!st.popSoundPlayed) {
                st.popSoundPlayed = true;
                soundEffects.playCapsulePop();
              }
              const openU = Math.min(1, (p - 0.32) / 0.68);
              const openEase = 1 - Math.pow(1 - openU, 3);
              rig.dispensedCapsule.topHalf.position.set(0, openEase * 0.135, -openEase * 0.07);
              rig.dispensedCapsule.topHalf.rotation.set(-openEase * 0.85, 0, openEase * 0.2);
              rig.dispensedCapsule.bottomHalf.position.set(0, -openEase * 0.095, -openEase * 0.015);
              glowMat.opacity = Math.sin(openU * Math.PI) * 0.65;
              rig.sparkleBurst.instancedMesh.position.copy(rig.chuteAnchors.revealCenter);
              rig.sparkleBurst.update(openU);
              if (eng.prizeRoot) {
                eng.prizeRoot.visible = true;
                eng.prizeRoot.scale.setScalar(Math.max(0.01, easeOutBack(Math.min(1, openU * 1.18))));
                eng.prizeRoot.position.copy(rig.chuteAnchors.revealCenter);
                eng.prizeRoot.position.y += 0.012 + openEase * 0.012;
                eng.prizeRoot.position.z += openEase * 0.048;
                eng.prizeRoot.rotation.y = (1 - openEase) * Math.PI * 1.6;
              }
            }
            if (p >= 1 && !st.phaseCompleted) {
              st.phaseCompleted = true;
              propsRef.current.onOpenComplete();
            }
          } else if (curPhase === 'opened') {
            const cap = rig.dispensedCapsule.root;
            cap.visible = true;
            cap.position.copy(rig.chuteAnchors.revealCenter);
            cap.rotation.set(0.08, 0, 0);
            rig.dispensedCapsule.topHalf.position.set(0, 0.135 + Math.sin(elapsedSec * 2.5) * 0.006, -0.07);
            rig.dispensedCapsule.topHalf.rotation.set(-0.85, 0, 0.2);
            rig.dispensedCapsule.bottomHalf.position.set(0, -0.095 + Math.sin(elapsedSec * 2.5 + Math.PI) * 0.005, -0.015);
            (rig.dispensedCapsule.innerGlow.material as THREE.MeshBasicMaterial).opacity = 0;
            rig.sparkleBurst.update(0);
            ensurePrizeObject(rig, anchor);
            if (eng.prizeRoot) {
              eng.prizeRoot.visible = true;
              eng.prizeRoot.scale.setScalar(1);
              eng.prizeRoot.position.copy(rig.chuteAnchors.revealCenter);
              eng.prizeRoot.position.y += 0.024 + Math.sin(elapsedSec * 2.8) * 0.01;
              eng.prizeRoot.position.z += 0.048;
              eng.prizeRoot.rotation.y += dt * 1.1;
            }
          } else {
            st.flapAngle += (0 - st.flapAngle) * Math.min(1, dt * 8);
          }

          rig.crankPivot.rotation.z = -st.crankAngle;
          rig.flapPivot.rotation.x = st.flapAngle;
          rig.setAgitatorAngle(st.crankAngle * 1.45);
          rig.dispensedCapsule.updateVisualPulse(elapsedSec);

          if (eng.physics) {
            eng.physics.step(dt, st.crankAngle);
            rig.applyPhysicsCapsules(
              eng.physics.positions,
              eng.physics.quaternions,
              eng.physics.capsuleCount,
              eng.physics.getHiddenIndex()
            );
          } else {
            rig.updateCapsules(elapsedSec, st.tumbleIntensity, st.crankAngle);
          }

          if (eng.tomicaHandle) {
            eng.tomicaHandle.update(dt, { speedMs: 1.8, elapsedSec });
          }

          // Canonical closeup framing (aspect-aware: centered & pulled back above bottom sheet on portrait)
          const pose = computeGachaInspectCameraPose(curPhase, ctx.camera.aspect);
          localCamPos.set(pose.pos[0], pose.pos[1], pose.pos[2]);
          localCamLook.set(pose.look[0], pose.look[1], pose.look[2]);
          goalCamPos.copy(localCamPos);
          goalCamLook.copy(localCamLook);
          anchor.localToWorld(goalCamPos);
          anchor.localToWorld(goalCamLook);
        }
      }

      const camLerp = Math.min(1, dt * (inspectedId ? 6.0 : 12.0));
      st.camPos.lerp(goalCamPos, camLerp);
      st.camLook.lerp(goalCamLook, camLerp);
      ctx.camera.position.copy(st.camPos);
      ctx.camera.lookAt(st.camLook);
      ctx.camera.updateMatrixWorld();

      // True per-machine & per-sign Frustum Culling + LOD0 hot-swap
      projScreenMat.multiplyMatrices(ctx.camera.projectionMatrix, ctx.camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projScreenMat);
      storeWorld.updateVisibility(frustum, inspectedId);

      ctx.renderer.render(scene, ctx.camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      isDisposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerUp);
      unmountHeroRig();
      engDispose();
      storeWorld.dispose();
      scene.remove(storeWorld.group);
      env.dispose();
      ctx.cleanup();
      engineRef.current = {
        ctx: null,
        env: null,
        scene: null,
        storeWorld: null,
        heroAnchor: null,
        heroRig: null,
        heroKey: null,
        rapier: null,
        physics: null,
        prizeRoot: null,
        tomicaHandle: null,
        aircraftHandle: null,
        placementMap: new Map(),
      };
    };

    function engDispose() {
      engineRef.current.rapier = null;
    }
  }, []);

  if (contextLost) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-indigo-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200">
        <span className="text-5xl mb-2">🏬</span>
        <p className="text-sm font-black">3D Gachapon Hall paused — reload to resume</p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`w-full h-full select-none ${
        inspectedMachineId && (phase === 'ready_to_crank' || phase === 'capsule_ready')
          ? 'cursor-pointer'
          : 'cursor-grab active:cursor-grabbing'
      }`}
    />
  );
};

export default ThreeGachaHallWalkStage;
