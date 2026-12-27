import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  createClassroomRenderer,
  createRoomEnvironmentPMREM,
  disposeObject3D,
  type Classroom3DContext,
  type RoomEnvironmentHandle,
} from '@/utils/classroom3d';
import {
  buildGachaMachineRig,
  buildPrizeMedallionMesh,
  type GachaCapsuleCategory,
  type GachaMachineRig,
  type GachaCapsuleVisualStyle,
  type GachaMachineBranding,
  type GachaMachineStyle,
} from './gachaMachineBuilder';
import {
  GachaCapsulePhysicsWorld,
  loadGachaRapier,
  type RapierModule,
} from './gachaCapsulePhysics';
import {
  buildGachaHallRow,
  type GachaHallMachineSlot,
  type GachaHallRowRig,
} from './gachaHallRowBuilder';
import { createSingleSuzukaKart, type SingleSuzukaKartHandle } from '@/games/suzuka_grand_prix/engine/SuzukaInstancedKartLayer';
import { buildTomicaVehicle, type TomicaVehicleHandle } from '@/games/tomica/tomicaBuilder';
import { buildProceduralAircraft, type BuiltAircraft } from '@/games/sky_rally/engine/planeBuilder';
import type { SkyAircraftType } from '@/games/sky_rally/engine/types';
import { KART_THEMES, type KartThemeId } from '@/games/suzuka_grand_prix/kartPresets';
import { GARAGE_PAINT_SWATCHES, type RewardItem } from '@/services/rewardCatalog';
import type { ShopItem } from '@/services/shopCatalog';
import { soundEffects } from '@/services/soundEffects';

export type GachaPhase =
  | 'idle'
  | 'coin_inserting'
  | 'ready_to_crank'
  | 'dropping'
  | 'capsule_ready'
  | 'opening'
  | 'opened';

export interface ThreeGachaStageProps {
  machineStyle: GachaMachineStyle;
  machineKey?: string;
  machineBranding?: GachaMachineBranding;
  wingId?: string;
  wingTitleEn?: string;
  wingTitleJa?: string;
  wingAccentHex?: number;
  wingMachines?: GachaHallMachineSlot[];
  onSelectMachine?: (machineId: string) => void;
  phase: GachaPhase;
  wonCategory: GachaCapsuleCategory;
  wonCapsuleStyle?: GachaCapsuleVisualStyle;
  wonItem?: ShopItem;
  wonReward?: RewardItem;
  equippedBodyId?: string;
  bonusXp?: number;
  canAfford: boolean;
  autoCrankSignal: number;
  onCoinSlotTap: () => void;
  onCoinInsertComplete: () => void;
  onCrankProgress?: (progress01: number) => void;
  onCrankComplete: () => void;
  onDropComplete: () => void;
  onCapsuleTap: () => void;
  onOpenComplete: () => void;
}

const FULL_TURN = Math.PI * 2;
const RATCHET_STEP = Math.PI / 6; // 30 degrees per ratchet click (12 clicks per spin)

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

export const ThreeGachaStage: React.FC<ThreeGachaStageProps> = ({
  machineStyle,
  machineKey = 'default',
  machineBranding,
  wingId,
  wingTitleEn,
  wingTitleJa,
  wingAccentHex,
  wingMachines,
  onSelectMachine,
  phase,
  wonCategory,
  wonCapsuleStyle = 'standard',
  wonItem,
  wonReward,
  equippedBodyId,
  bonusXp,
  canAfford,
  autoCrankSignal,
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

  // Latest props & callbacks in refs so the rAF loop stays allocation-free and uninterrupted
  const propsRef = useRef({
    machineStyle,
    machineKey,
    machineBranding,
    wingId,
    wingTitleEn,
    wingTitleJa,
    wingAccentHex,
    wingMachines,
    onSelectMachine,
    phase,
    wonCategory,
    wonCapsuleStyle,
    wonItem,
    wonReward,
    equippedBodyId,
    bonusXp,
    canAfford,
    onCoinSlotTap,
    onCoinInsertComplete,
    onCrankProgress,
    onCrankComplete,
    onDropComplete,
    onCapsuleTap,
    onOpenComplete,
  });
  propsRef.current = {
    machineStyle,
    machineKey,
    machineBranding,
    wingId,
    wingTitleEn,
    wingTitleJa,
    wingAccentHex,
    wingMachines,
    onSelectMachine,
    phase,
    wonCategory,
    wonCapsuleStyle,
    wonItem,
    wonReward,
    equippedBodyId,
    bonusXp,
    canAfford,
    onCoinSlotTap,
    onCoinInsertComplete,
    onCrankProgress,
    onCrankComplete,
    onDropComplete,
    onCapsuleTap,
    onOpenComplete,
  };

  // Persistent mutable Three.js engine refs
  const engineRef = useRef<{
    ctx: Classroom3DContext | null;
    env: RoomEnvironmentHandle | null;
    scene: THREE.Scene | null;
    rig: GachaMachineRig | null;
    hallRow: GachaHallRowRig | null;
    rapier: RapierModule | null;
    physics: GachaCapsulePhysicsWorld | null;
    activeX: number;
    lastWingId: string;
    prizeRoot: THREE.Group | null;
    kartHandle: SingleSuzukaKartHandle | null;
    tomicaHandle: TomicaVehicleHandle | null;
    aircraftHandle: BuiltAircraft | null;
    mountedKey: string | null;
  }>({
    ctx: null,
    env: null,
    scene: null,
    rig: null,
    hallRow: null,
    rapier: null,
    physics: null,
    activeX: 0,
    lastWingId: '',
    prizeRoot: null,
    kartHandle: null,
    tomicaHandle: null,
    aircraftHandle: null,
    mountedKey: null,
  });

  // Live animation & interaction state
  const animRef = useRef({
    prevPhase: 'idle' as GachaPhase,
    phaseElapsed: 0,
    phaseCompleted: false,
    dropSoundPlayed: false,
    popSoundPlayed: false,
    coinSoundPlayed: false,
    crankAngle: 0,
    lastClickStep: 0,
    tumbleIntensity: 0,
    autoCrankActive: false,
    autoCrankStartAngle: 0,
    autoCrankElapsed: 0,
    autoCrankDuration: 1.05,
    orbitYaw: 0,
    targetOrbitYaw: 0,
    isOrbitDragging: false,
    isCrankDragging: false,
    activePointerId: -1,
    pointerDownX: 0,
    pointerDownY: 0,
    lastPointerX: 0,
    lastDragAngle: 0,
    flapAngle: 0,
    railX: 0,
    targetRailX: 0,
    cameraPos: new THREE.Vector3(0.16, 0.46, 1.72),
    cameraLook: new THREE.Vector3(0, 0.35, 0),
    prizeBuiltKey: '',
  });

  const clearPrizeObject = () => {
    const eng = engineRef.current;
    if (eng.kartHandle) {
      eng.kartHandle.dispose();
      eng.kartHandle = null;
    }
    if (eng.tomicaHandle) {
      eng.tomicaHandle.dispose();
      eng.tomicaHandle = null;
    }
    if (eng.aircraftHandle) {
      eng.aircraftHandle.dispose();
      eng.aircraftHandle = null;
    }
    if (eng.prizeRoot) {
      eng.scene?.remove(eng.prizeRoot);
      disposeObject3D(eng.prizeRoot);
      eng.prizeRoot = null;
    }
    animRef.current.prizeBuiltKey = '';
  };

  const ensurePrizeObject = (rig: GachaMachineRig) => {
    const { wonItem: item, wonReward: reward, wonCategory: cat, bonusXp: xp, equippedBodyId: eqBody } =
      propsRef.current;
    const key = reward ? `reward:${reward.id}` : item ? `item:${item.id}` : `master:${xp ?? 300}`;
    if (animRef.current.prizeBuiltKey === key && engineRef.current.prizeRoot) return;

    clearPrizeObject();
    const eng = engineRef.current;
    if (!eng.scene) return;

    const root = new THREE.Group();
    root.name = 'gacha_prize_reveal_root';

    const isKartBody = reward?.type === 'kart_body';
    const isKartPaint = reward?.type === 'kart_paint';
    const isAircraftBody = reward?.type === 'aircraft_body';
    const isLegacyKart = Boolean(item && item.category === 'kart');

    if (isAircraftBody) {
      const plane = buildProceduralAircraft(reward.payload as SkyAircraftType, 'RED_COMET', {
        scale: 0.068,
        paintMode: 'original',
        hideLandingGear: true,
      });
      eng.aircraftHandle = plane;
      plane.group.position.y = 0.0;
      plane.group.rotation.set(0.18, -0.62, -0.14);
      root.add(plane.group);
    } else if (isKartBody) {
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
    } else if (isLegacyKart) {
      const themeId = (item?.extraPayload || item?.id) as KartThemeId;
      const swatch = themeId ? GARAGE_PAINT_SWATCHES[themeId] : undefined;
      const theme = KART_THEMES[themeId] ?? KART_THEMES.RED_COMET;
      const colorHex = swatch ? parseInt(swatch.bodyHex.replace('#', ''), 16) : theme.colorHex;
      const stripeHex = swatch ? parseInt(swatch.stripeHex.replace('#', ''), 16) : theme.stripeHex;
      const rimHex = swatch ? parseInt(swatch.rimHex.replace('#', ''), 16) : theme.rimHex;

      const kart = createSingleSuzukaKart({
        colorHex,
        stripeHex,
        rimHex,
        suitHex: theme.suitHex,
        helmetHex: theme.helmetHex,
        visorHex: theme.visorHex,
        scale: 0.068,
        number: 1,
      });
      eng.kartHandle = kart;
      kart.kartRoot.rotation.set(0.16, -0.55, 0);
      root.add(kart.kartRoot);
    } else {
      const icon = reward?.icon ?? item?.icon ?? '⭐️';
      const label = reward
        ? reward.type === 'flag'
          ? reward.nameEn
          : undefined
        : item
        ? undefined
        : `+${xp ?? 300} XP`;
      const medallion = buildPrizeMedallionMesh({
        icon,
        category: cat,
        label,
      });
      root.add(medallion);
    }

    root.position.set(
      eng.activeX + rig.chuteAnchors.revealCenter.x,
      rig.chuteAnchors.revealCenter.y + 0.03,
      rig.chuteAnchors.revealCenter.z
    );
    root.scale.setScalar(0.01);
    root.visible = false;
    eng.prizeRoot = root;
    eng.scene.add(root);
    animRef.current.prizeBuiltKey = key;
  };

  const mountRigForStyle = (style: GachaMachineStyle, key: string, branding?: GachaMachineBranding) => {
    const eng = engineRef.current;
    const p = propsRef.current;
    const wId = p.wingId || '';
    const wMachines = p.wingMachines;
    const rowSig = wMachines ? wMachines.map((m) => `${m.id}:${m.style}:${m.isComplete ? 1 : 0}`).join('|') : '';
    const compositeKey = `${style}:${key}:${wId}:${rowSig}`;
    if (!eng.scene || eng.mountedKey === compositeKey) return;

    // Rebuild batched Hall Row when wing machines are provided
    if (eng.hallRow) {
      eng.scene.remove(eng.hallRow.group);
      eng.hallRow.dispose();
      eng.hallRow = null;
    }

    let nextActiveX = 0;
    if (wMachines && wMachines.length > 0) {
      const row = buildGachaHallRow({
        machines: wMachines,
        activeMachineId: key,
        wingTitleEn: p.wingTitleEn || 'GACHAPON HALL',
        wingTitleJa: p.wingTitleJa || 'ガチャポンホール',
        wingAccentHex: p.wingAccentHex ?? branding?.accentHex ?? 0xe11d48,
      });
      eng.hallRow = row;
      eng.scene.add(row.group);
      nextActiveX = row.activeX;
    }

    const wingChanged = eng.lastWingId !== wId;
    eng.lastWingId = wId;
    eng.activeX = nextActiveX;

    // Rail camera smoothly glides within the same wing, or snaps cleanly across wings
    const anim = animRef.current;
    anim.targetRailX = nextActiveX;
    if (wingChanged || !eng.rig) {
      anim.railX = nextActiveX;
      anim.cameraPos.x = nextActiveX + 0.16;
      anim.cameraLook.x = nextActiveX;
    }

    const prevStyle = eng.rig?.style;
    const prevKey = eng.mountedKey?.split(':')[1] ?? '';
    if (eng.rig) {
      eng.scene.remove(eng.rig.group);
      eng.rig.dispose();
      eng.rig = null;
    }

    const rig = buildGachaMachineRig(style, branding);
    rig.group.position.x = nextActiveX;
    rig.dispensedCapsule.setCategory(p.wonCategory, p.wonCapsuleStyle);
    eng.rig = rig;
    eng.mountedKey = compositeKey;
    eng.scene.add(rig.group);

    // Rebuild Rapier physics world when machine style or active machine changes
    if (eng.rapier && (prevStyle !== style || !eng.physics || key !== prevKey)) {
      if (eng.physics) {
        eng.physics.dispose();
        eng.physics = null;
      }
      eng.physics = new GachaCapsulePhysicsWorld(eng.rapier, style);
    }
  };

  // Trigger button-driven auto-crank whenever autoCrankSignal increments
  const lastSignalRef = useRef(autoCrankSignal);
  useEffect(() => {
    if (autoCrankSignal === lastSignalRef.current) return;
    lastSignalRef.current = autoCrankSignal;
    if (propsRef.current.phase !== 'ready_to_crank') return;
    const anim = animRef.current;
    if (anim.phaseCompleted) return;
    anim.autoCrankActive = true;
    anim.autoCrankStartAngle = anim.crankAngle;
    anim.autoCrankElapsed = 0;
    const remainingFrac = Math.max(0.25, 1 - anim.crankAngle / FULL_TURN);
    anim.autoCrankDuration = 0.95 * remainingFrac + 0.15;
    anim.targetOrbitYaw = 0;
  }, [autoCrankSignal]);

  // Swap machine style/branding/hall row cleanly without recreating WebGL context
  useEffect(() => {
    if (engineRef.current.scene) {
      mountRigForStyle(machineStyle, machineKey, machineBranding);
    }
  }, [machineStyle, machineKey, machineBranding, wingId, wingTitleEn, wingTitleJa, wingAccentHex, wingMachines]);

  // Keep dispensed capsule palette & rarity finish synced
  useEffect(() => {
    engineRef.current.rig?.dispensedCapsule.setCategory(wonCategory, wonCapsuleStyle);
  }, [wonCategory, wonCapsuleStyle]);

  // Main Three.js scene lifecycle
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const ctx = createClassroomRenderer(container, {
      fov: 36,
      near: 0.05,
      far: 40,
      isStudentView: true,
      alpha: true,
      enableDrs: true,
      toneMappingExposure: 1.05,
      cameraPosition: [0.16, 0.46, 1.58],
      cameraLookAt: [0, 0.35, 0],
      onContextLost: () => setContextLost(true),
      onContextRestored: () => setContextLost(false),
    });

    const scene = new THREE.Scene();
    const env = createRoomEnvironmentPMREM(ctx.renderer, 0.04);
    scene.environment = env.texture;

    // Balanced 3-point studio lighting (zero shadow-map passes on student/iPad view)
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x334155, 0.9);
    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.45);
    keyLight.position.set(1.4, 2.2, 2.0);
    const rimLight = new THREE.DirectionalLight(0xbae6fd, 0.72);
    rimLight.position.set(-1.6, 1.4, -1.2);
    const fillLight = new THREE.DirectionalLight(0xfde68a, 0.38);
    fillLight.position.set(-1.2, 0.6, 1.4);
    scene.add(hemi, keyLight, rimLight, fillLight);

    engineRef.current.ctx = ctx;
    engineRef.current.env = env;
    engineRef.current.scene = scene;

    mountRigForStyle(propsRef.current.machineStyle, propsRef.current.machineKey, propsRef.current.machineBranding);

    let isDisposed = false;
    void loadGachaRapier().then((R) => {
      if (isDisposed || !R) return;
      const eng = engineRef.current;
      eng.rapier = R;
      if (eng.rig && !eng.physics) {
        eng.physics = new GachaCapsulePhysicsWorld(R, eng.rig.style);
      }
    });

    // Pointer helpers (raycasting & screen-space crank center projection)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const tempWorld = new THREE.Vector3();

    const updateNdc = (clientX: number, clientY: number) => {
      const rect = ctx.renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      return rect;
    };

    const projectCrankScreenPos = (rig: GachaMachineRig) => {
      const rect = ctx.renderer.domElement.getBoundingClientRect();
      tempWorld.copy(rig.chuteAnchors.crankCenter);
      rig.group.localToWorld(tempWorld);
      tempWorld.project(ctx.camera);
      return {
        x: rect.left + (tempWorld.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-tempWorld.y * 0.5 + 0.5) * rect.height,
      };
    };

    const onPointerDown = (e: PointerEvent) => {
      const rig = engineRef.current.rig;
      if (!rig) return;
      const anim = animRef.current;
      const curPhase = propsRef.current.phase;

      anim.activePointerId = e.pointerId;
      anim.pointerDownX = e.clientX;
      anim.pointerDownY = e.clientY;
      anim.lastPointerX = e.clientX;

      const rect = updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, ctx.camera);

      // Direct 3D crank grab in ready_to_crank
      if (curPhase === 'ready_to_crank' && !anim.phaseCompleted) {
        const hitCrank = raycaster.intersectObject(rig.crankHitMesh, false).length > 0;
        const crankScreen = projectCrankScreenPos(rig);
        const distToCrank = Math.hypot(e.clientX - crankScreen.x, e.clientY - crankScreen.y);

        if (hitCrank || distToCrank <= 110) {
          anim.isCrankDragging = true;
          anim.autoCrankActive = false;
          anim.lastDragAngle = Math.atan2(e.clientY - crankScreen.y, e.clientX - crankScreen.x);
          anim.targetOrbitYaw = 0;
          try {
            ctx.renderer.domElement.setPointerCapture(e.pointerId);
          } catch {}
          return;
        }
      }

      // Allow gentle orbit drag when idle or opened (and non-crank drag)
      if (curPhase === 'idle' || curPhase === 'opened') {
        anim.isOrbitDragging = true;
        try {
          ctx.renderer.domElement.setPointerCapture(e.pointerId);
        } catch {}
        return;
      }

      // In capsule_ready, any tap on the capsule or lower half pops it open
      if (curPhase === 'capsule_ready') {
        const hitCap = raycaster.intersectObject(rig.dispensedCapsule.hitMesh, false).length > 0;
        const inLowerTray = e.clientY - rect.top > rect.height * 0.42;
        if (hitCap || inLowerTray) {
          propsRef.current.onCapsuleTap();
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const rig = engineRef.current.rig;
      if (!rig) return;
      const anim = animRef.current;
      if (e.pointerId !== anim.activePointerId) return;

      if (anim.isCrankDragging && propsRef.current.phase === 'ready_to_crank' && !anim.phaseCompleted) {
        const crankScreen = projectCrankScreenPos(rig);
        const curAngle = Math.atan2(e.clientY - crankScreen.y, e.clientX - crankScreen.x);
        const delta = normalizeAngleDelta(anim.lastDragAngle, curAngle);
        anim.lastDragAngle = curAngle;

        // Clockwise drag in screen coordinates (+Y down) yields positive angle delta
        if (delta > 0.004) {
          anim.crankAngle = Math.min(FULL_TURN, anim.crankAngle + delta * 1.15);
          anim.tumbleIntensity = Math.min(1, anim.tumbleIntensity + delta * 2.2);

          const step = Math.floor(anim.crankAngle / RATCHET_STEP);
          if (step > anim.lastClickStep) {
            anim.lastClickStep = step;
            const prog = Math.min(1, anim.crankAngle / FULL_TURN);
            soundEffects.playGachaCrankClick(prog);
            propsRef.current.onCrankProgress?.(prog);
          }

          if (anim.crankAngle >= FULL_TURN - 0.03) {
            anim.crankAngle = FULL_TURN;
            anim.phaseCompleted = true;
            anim.isCrankDragging = false;
            propsRef.current.onCrankProgress?.(1);
            propsRef.current.onCrankComplete();
          }
        }
        return;
      }

      if (anim.isOrbitDragging) {
        const dx = e.clientX - anim.lastPointerX;
        anim.lastPointerX = e.clientX;
        const maxYaw = (28 * Math.PI) / 180;
        anim.targetOrbitYaw = Math.max(-maxYaw, Math.min(maxYaw, anim.targetOrbitYaw + dx * 0.0075));
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const rig = engineRef.current.rig;
      const anim = animRef.current;
      if (e.pointerId !== anim.activePointerId) return;

      const movedDist = Math.hypot(e.clientX - anim.pointerDownX, e.clientY - anim.pointerDownY);
      const wasOrbit = anim.isOrbitDragging;
      anim.isOrbitDragging = false;
      anim.isCrankDragging = false;
      anim.activePointerId = -1;

      try {
        ctx.renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {}

      // If it was a short tap (not a drag) on idle/opened, check coin slot, neighbors, then dome nudge
      if (rig && wasOrbit && movedDist < 9) {
        const curPhase = propsRef.current.phase;
        if (curPhase === 'idle' || curPhase === 'opened') {
          updateNdc(e.clientX, e.clientY);
          raycaster.setFromCamera(pointerNdc, ctx.camera);

          // 1. Coin slot tap -> insert coin
          if (propsRef.current.canAfford && raycaster.intersectObject(rig.coinSlotHitMesh, false).length > 0) {
            propsRef.current.onCoinSlotTap();
            return;
          }

          // 2. Neighbor machine tap -> glide aisle rail camera (zero-draw-call Box3 raycast)
          const row = engineRef.current.hallRow;
          if (curPhase === 'idle' && row && row.neighborHitBoxes.length > 0 && propsRef.current.onSelectMachine) {
            const hitPt = tempWorld;
            let closestDistSq = Infinity;
            let hitMachineId: string | null = null;
            for (let i = 0; i < row.neighborHitBoxes.length; i++) {
              const entry = row.neighborHitBoxes[i];
              if (raycaster.ray.intersectBox(entry.box, hitPt)) {
                const dSq = raycaster.ray.origin.distanceToSquared(hitPt);
                if (dSq < closestDistSq) {
                  closestDistSq = dSq;
                  hitMachineId = entry.machineId;
                }
              }
            }
            if (hitMachineId) {
              propsRef.current.onSelectMachine(hitMachineId);
              return;
            }
          }

          // 3. Active machine dome tap -> playful physics nudge
          if (engineRef.current.physics && raycaster.intersectObject(rig.chamberHitMesh, false).length > 0) {
            engineRef.current.physics.nudgePile();
            soundEffects.playTick();
          }
        }
      }
    };

    const dom = ctx.renderer.domElement;
    dom.style.touchAction = 'none';
    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerUp);

    // Pre-allocated vectors for zero-GC animation loop
    const goalCamPos = new THREE.Vector3();
    const goalCamLook = new THREE.Vector3();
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

      const rig = engineRef.current.rig;
      if (!rig) return;

      const anim = animRef.current;
      const curPhase = propsRef.current.phase;

      // Detect phase transitions
      if (curPhase !== anim.prevPhase) {
        anim.prevPhase = curPhase;
        anim.phaseElapsed = 0;
        anim.phaseCompleted = false;

        if (curPhase === 'idle') {
          anim.crankAngle = 0;
          anim.lastClickStep = 0;
          anim.autoCrankActive = false;
          anim.coinSoundPlayed = false;
          anim.dropSoundPlayed = false;
          anim.popSoundPlayed = false;
          rig.coinMesh.visible = false;
          rig.dispensedCapsule.root.visible = false;
          rig.sparkleBurst.update(0);
          clearPrizeObject();
        } else if (curPhase === 'coin_inserting') {
          anim.crankAngle = 0;
          anim.lastClickStep = 0;
          anim.autoCrankActive = false;
          anim.coinSoundPlayed = false;
          anim.dropSoundPlayed = false;
          anim.popSoundPlayed = false;
          anim.targetOrbitYaw = 0;
          rig.dispensedCapsule.root.visible = false;
          rig.sparkleBurst.update(0);
          clearPrizeObject();
        } else if (curPhase === 'ready_to_crank') {
          rig.coinMesh.visible = false;
          anim.targetOrbitYaw = 0;
        } else if (curPhase === 'dropping') {
          engineRef.current.physics?.triggerDispenseCollapse();
          rig.dispensedCapsule.setCategory(propsRef.current.wonCategory, propsRef.current.wonCapsuleStyle);
          rig.dispensedCapsule.root.visible = true;
          rig.dispensedCapsule.topHalf.position.set(0, 0, 0);
          rig.dispensedCapsule.topHalf.rotation.set(0, 0, 0);
          rig.dispensedCapsule.bottomHalf.position.set(0, 0, 0);
          (rig.dispensedCapsule.innerGlow.material as THREE.MeshBasicMaterial).opacity = 0;
          anim.dropSoundPlayed = false;
          anim.targetOrbitYaw = 0;
        } else if (curPhase === 'opening') {
          anim.popSoundPlayed = false;
          anim.targetOrbitYaw = 0;
          ensurePrizeObject(rig);
        }
      }

      anim.phaseElapsed += dt;
      anim.tumbleIntensity = Math.max(0, anim.tumbleIntensity - dt * 1.4);

      // Update orbit damping
      if (!anim.isOrbitDragging && curPhase !== 'idle' && curPhase !== 'opened') {
        anim.targetOrbitYaw = 0;
      }
      anim.orbitYaw += (anim.targetOrbitYaw - anim.orbitYaw) * Math.min(1, dt * 8);
      rig.group.rotation.y = anim.orbitYaw;

      // Update LEDs
      if (curPhase === 'ready_to_crank') {
        rig.setLedState(anim.crankAngle > 0.05 ? 'spinning' : 'ready', elapsedSec);
      } else if (curPhase === 'dropping' || curPhase === 'opening') {
        rig.setLedState('spinning', elapsedSec);
      } else if (curPhase === 'capsule_ready' || curPhase === 'opened') {
        rig.setLedState('win', elapsedSec);
      } else {
        rig.setLedState('idle', elapsedSec);
      }

      // Per-phase animations
      if (curPhase === 'coin_inserting') {
        const dur = 0.62;
        const p = Math.min(1, anim.phaseElapsed / dur);
        const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        rig.coinMesh.visible = true;
        rig.coinMesh.position.lerpVectors(rig.chuteAnchors.coinStart, rig.chuteAnchors.coinEnd, eased);
        rig.coinMesh.rotation.y = (1 - p) * Math.PI * 1.8;
        if (!anim.coinSoundPlayed && p >= 0.42) {
          anim.coinSoundPlayed = true;
          soundEffects.playCoinInsert();
        }
        if (p >= 1 && !anim.phaseCompleted) {
          anim.phaseCompleted = true;
          rig.coinMesh.visible = false;
          propsRef.current.onCoinInsertComplete();
        }
      } else if (curPhase === 'ready_to_crank') {
        if (anim.autoCrankActive && !anim.phaseCompleted) {
          anim.autoCrankElapsed += dt;
          const t = Math.min(1, anim.autoCrankElapsed / anim.autoCrankDuration);
          const eased = 1 - Math.pow(1 - t, 2.2);
          const nextAngle = anim.autoCrankStartAngle + (FULL_TURN - anim.autoCrankStartAngle) * eased;
          if (nextAngle > anim.crankAngle) {
            anim.tumbleIntensity = Math.min(1, anim.tumbleIntensity + dt * 5.2);
            anim.crankAngle = nextAngle;
            const step = Math.floor(anim.crankAngle / RATCHET_STEP);
            if (step > anim.lastClickStep) {
              anim.lastClickStep = step;
              const prog = Math.min(1, anim.crankAngle / FULL_TURN);
              soundEffects.playGachaCrankClick(prog);
              propsRef.current.onCrankProgress?.(prog);
            }
          }
          if (t >= 1) {
            anim.autoCrankActive = false;
            anim.crankAngle = FULL_TURN;
            anim.phaseCompleted = true;
            propsRef.current.onCrankProgress?.(1);
            propsRef.current.onCrankComplete();
          }
        }
        // Subtle gentle inviting pulse on tumble right before dragging
        if (anim.crankAngle < 0.05) {
          anim.tumbleIntensity = Math.max(anim.tumbleIntensity, 0.04 + 0.03 * Math.sin(elapsedSec * 5));
        }
      } else if (curPhase === 'dropping') {
        const dur = 0.92;
        const p = Math.min(1, anim.phaseElapsed / dur);
        const cap = rig.dispensedCapsule.root;
        cap.visible = true;
        anim.tumbleIntensity = Math.max(anim.tumbleIntensity, (1 - p) * 0.55);

        if (p < 0.35) {
          const u = p / 0.35;
          cap.position.lerpVectors(rig.chuteAnchors.dropStart, rig.chuteAnchors.chuteBend, u * u);
          anim.flapAngle = 0;
        } else if (p < 0.65) {
          const u = (p - 0.35) / 0.3;
          cap.position.lerpVectors(rig.chuteAnchors.chuteBend, rig.chuteAnchors.flapExit, u);
          anim.flapAngle = -Math.sin(u * Math.PI) * 0.98;
          if (!anim.dropSoundPlayed) {
            anim.dropSoundPlayed = true;
            soundEffects.playCapsuleDrop();
          }
        } else {
          const u = (p - 0.65) / 0.35;
          const bounce = Math.abs(Math.sin(u * Math.PI * 2.2)) * (1 - u) * 0.036;
          cap.position.lerpVectors(rig.chuteAnchors.flapExit, rig.chuteAnchors.trayRest, Math.min(1, u * 1.15));
          cap.position.y += bounce;
          anim.flapAngle = -Math.max(0, (1 - u * 2.4)) * 0.28;
        }
        cap.rotation.set(p * Math.PI * 2.8, Math.sin(elapsedSec * 3) * 0.2, p * 0.9);
        if (p >= 1 && !anim.phaseCompleted) {
          anim.phaseCompleted = true;
          anim.flapAngle = 0;
          propsRef.current.onDropComplete();
        }
      } else if (curPhase === 'capsule_ready') {
        const cap = rig.dispensedCapsule.root;
        cap.visible = true;
        const hop = Math.abs(Math.sin(elapsedSec * 4.5)) * 0.012;
        cap.position.copy(rig.chuteAnchors.trayRest);
        cap.position.y += hop;
        cap.rotation.set(0.18 + Math.sin(elapsedSec * 7) * 0.08, elapsedSec * 1.2, Math.cos(elapsedSec * 6) * 0.07);
        anim.flapAngle += (0 - anim.flapAngle) * Math.min(1, dt * 10);
      } else if (curPhase === 'opening') {
        const dur = 0.85;
        const p = Math.min(1, anim.phaseElapsed / dur);
        const cap = rig.dispensedCapsule.root;
        const glowMat = rig.dispensedCapsule.innerGlow.material as THREE.MeshBasicMaterial;
        cap.visible = true;

        // Phase 0..0.32: glide up to reveal center and shake with anticipation
        const moveT = Math.min(1, p / 0.34);
        const moveEase = 1 - Math.pow(1 - moveT, 3);
        cap.position.lerpVectors(rig.chuteAnchors.trayRest, rig.chuteAnchors.revealCenter, moveEase);
        const shake = p < 0.32 ? Math.sin(p * 65) * 0.14 * (p / 0.32) : 0;
        cap.rotation.set(0.12, shake * 0.5, shake);

        // Phase 0.32..1.0: POP halves open + sparkle burst + elastic prize scale-in
        if (p >= 0.32) {
          if (!anim.popSoundPlayed) {
            anim.popSoundPlayed = true;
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

          if (engineRef.current.prizeRoot) {
            engineRef.current.prizeRoot.visible = true;
            const popScale = Math.max(0.01, easeOutBack(Math.min(1, openU * 1.18)));
            engineRef.current.prizeRoot.scale.setScalar(popScale);
            engineRef.current.prizeRoot.position.copy(rig.chuteAnchors.revealCenter);
            engineRef.current.prizeRoot.position.x += engineRef.current.activeX;
            engineRef.current.prizeRoot.position.y += 0.012 + openEase * 0.012;
            engineRef.current.prizeRoot.position.z += openEase * 0.048;
            engineRef.current.prizeRoot.rotation.y = (1 - openEase) * Math.PI * 1.6;
          }
        }

        if (p >= 1 && !anim.phaseCompleted) {
          anim.phaseCompleted = true;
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

        ensurePrizeObject(rig);
        if (engineRef.current.prizeRoot) {
          engineRef.current.prizeRoot.visible = true;
          engineRef.current.prizeRoot.scale.setScalar(1);
          engineRef.current.prizeRoot.position.copy(rig.chuteAnchors.revealCenter);
          engineRef.current.prizeRoot.position.x += engineRef.current.activeX;
          engineRef.current.prizeRoot.position.y += 0.024 + Math.sin(elapsedSec * 2.8) * 0.01;
          engineRef.current.prizeRoot.position.z += 0.048;
          engineRef.current.prizeRoot.rotation.y += dt * 1.1;
        }
      } else {
        anim.flapAngle += (0 - anim.flapAngle) * Math.min(1, dt * 8);
      }

      // Apply crank angle (negative Z rotation = clockwise when viewed from +Z)
      rig.crankPivot.rotation.z = -anim.crankAngle;
      rig.flapPivot.rotation.x = anim.flapAngle;
      rig.setAgitatorAngle(anim.crankAngle * 1.45);
      const phys = engineRef.current.physics;
      if (phys) {
        phys.step(dt, anim.crankAngle);
        rig.applyPhysicsCapsules(
          phys.positions,
          phys.quaternions,
          phys.capsuleCount,
          phys.getHiddenIndex()
        );
      } else {
        rig.updateCapsules(elapsedSec, anim.tumbleIntensity, anim.crankAngle);
      }
      rig.dispensedCapsule.updateVisualPulse(elapsedSec);

      // Update live spinning miniature kart / Tomica wheels if present
      if (engineRef.current.kartHandle) {
        engineRef.current.kartHandle.updateKartVisuals(dt, {
          speed: 14,
          elapsedSec,
        });
      }
      if (engineRef.current.tomicaHandle) {
        engineRef.current.tomicaHandle.update(dt, {
          speedMs: 1.8,
          elapsedSec,
        });
      }

      // Smoothly glide camera rail along the aisle X axis
      anim.railX += (anim.targetRailX - anim.railX) * (1 - Math.exp(-dt * 8.5));
      const hasHallNeighbors = Boolean(
        propsRef.current.wingMachines && propsRef.current.wingMachines.length > 1
      );

      // Smoothly damp camera framing per phase (wider in idle when aisle neighbors exist)
      if (curPhase === 'dropping' || curPhase === 'capsule_ready') {
        goalCamPos.set(anim.railX + 0.08, 0.29, 0.96);
        goalCamLook.set(anim.railX, 0.16, 0.14);
      } else if (curPhase === 'opening' || curPhase === 'opened') {
        goalCamPos.set(anim.railX, 0.35, 0.90);
        goalCamLook.set(anim.railX, 0.31, 0.24);
      } else if (curPhase === 'ready_to_crank') {
        goalCamPos.set(anim.railX + 0.12, 0.42, 1.42);
        goalCamLook.set(anim.railX, 0.33, 0);
      } else {
        goalCamPos.set(anim.railX + 0.16, 0.46, hasHallNeighbors ? 1.72 : 1.58);
        goalCamLook.set(anim.railX, 0.35, 0);
      }
      const camLerp = Math.min(1, dt * 4.5);
      anim.cameraPos.lerp(goalCamPos, camLerp);
      anim.cameraLook.lerp(goalCamLook, camLerp);
      ctx.camera.position.copy(anim.cameraPos);
      ctx.camera.lookAt(anim.cameraLook);

      ctx.renderer.render(scene, ctx.camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      isDisposed = true;
      cancelAnimationFrame(rafId);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerUp);
      clearPrizeObject();
      if (engineRef.current.physics) {
        engineRef.current.physics.dispose();
        engineRef.current.physics = null;
      }
      engineRef.current.rapier = null;
      if (engineRef.current.hallRow) {
        scene.remove(engineRef.current.hallRow.group);
        engineRef.current.hallRow.dispose();
        engineRef.current.hallRow = null;
      }
      if (engineRef.current.rig) {
        scene.remove(engineRef.current.rig.group);
        engineRef.current.rig.dispose();
        engineRef.current.rig = null;
      }
      engineRef.current.mountedKey = null;
      engineRef.current.scene = null;
      engineRef.current.ctx = null;
      env.dispose();
      engineRef.current.env = null;
      ctx.cleanup();
    };
  }, []);

  if (contextLost) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-slate-600 dark:text-slate-300">
        <span className="text-5xl mb-2">🎰</span>
        <p className="text-sm font-black">3D Graphics Paused — Tap to reload Gacha view</p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`w-full h-full select-none ${
        phase === 'ready_to_crank' || phase === 'capsule_ready'
          ? 'cursor-pointer'
          : 'cursor-grab active:cursor-grabbing'
      }`}
    />
  );
};

export default ThreeGachaStage;
