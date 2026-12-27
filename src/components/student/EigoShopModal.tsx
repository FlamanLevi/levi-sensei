import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { calculateLevel, StudentProfile } from '@/types/roster';
import {
  ALL_REWARDS,
  TOMICA_STARTER_BODY,
  GACHA_MACHINES,
  GACHA_WINGS,
  GARAGE_PAINT_SWATCHES,
  STARTER_AIRCRAFT_ID,
  STARTER_AIRCRAFT_ITEMS,
  STARTER_KART_BODY,
  STARTER_KART_FINISH,
  STARTER_KART_PAINT_ID,
  STARTER_KART_PAINT_KEY,
  STARTER_KART_PLATE,
  STARTER_KART_RIM,
  STARTER_PLATE_ITEM,
  STARTER_RIM_ITEM,
  VIP_SHOWROOM_MIN_LEVEL,
  VIP_SHOWROOM_MIN_XP,
  getHallCollectionStats,
  getMachineById,
  getMachinePoolStats,
  getMachinesForWing,
  getRarityBadgeMeta,
  isRewardOwned,
  isVipShowroomUnlocked,
  type GachaWingId,
  type RewardItem,
} from '@/services/rewardCatalog';
import {
  applyEquipProfileItem,
  applySpinMachineGacha,
  equipProfileItem,
  spinMachineGacha,
  type EquipProfileSlot,
} from '@/services/studentProfile';
import { soundEffects } from '@/services/soundEffects';
import { useLanguage } from '@/context/LanguageContext';
import { useAudio } from '@/context/AudioContext';
import { AvatarDisplay } from '@/components/common/AvatarDisplay';
import type { SkyAircraftType } from '@/games/sky_rally/engine/types';
import type { GachaPhase } from './gacha/ThreeGachaStage';
import type { GachaCapsuleCategory, GachaMachineStyle } from './gacha/gachaMachineBuilder';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Coins,
  Gift,
  LayoutGrid,
  Lock,
  RotateCw,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';

const ThreeGachaHallWalkStage = React.lazy(() =>
  import('./gacha/ThreeGachaHallWalkStage').then((m) => ({ default: m.ThreeGachaHallWalkStage }))
);
const TomicaGaragePreview3D = React.lazy(() =>
  import('./gacha/TomicaGaragePreview3D').then((m) => ({ default: m.TomicaGaragePreview3D }))
);

interface GachaErrorBoundaryState {
  hasError: boolean;
}

class Gacha3DErrorBoundary extends React.Component<
  { children: React.ReactNode; onRetryLabel: string; errorLabel: string; onError?: () => void; onRetry?: () => void },
  GachaErrorBoundaryState
> {
  state: GachaErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): GachaErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error('[Gacha3DErrorBoundary]', error);
    this.props.onError?.();
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center gap-3 p-6 text-center text-slate-700 dark:text-slate-200">
          <span className="text-5xl">🎰</span>
          <p className="text-sm font-black">{this.props.errorLabel}</p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false });
              this.props.onRetry?.();
            }}
            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-black shadow-md active:scale-95 transition-all cursor-pointer"
          >
            {this.props.onRetryLabel}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

type ModalMainTab = 'hall' | 'locker';
type LockerSubTab = 'avatars' | 'garage' | 'auras' | 'titles';
type GarageFilter = 'body' | 'aircraft' | 'paint' | 'plate' | 'rim';
type BodySubFilter = 'all' | 'tomica' | 'kenney' | 'scitizia';
type AircraftSubFilter = 'all' | 'starter' | 'kenney_space' | 'civilian' | 'jets';

interface PendingGachaResult {
  wonReward?: RewardItem;
  bonusXp?: number;
  machineCompleted?: boolean;
  profile: StudentProfile;
}

interface EigoShopModalProps {
  isOpen: boolean;
  profile: StudentProfile;
  /** When true, runs all spins and equips strictly in memory with zero RTDB/localStorage I/O. */
  sandboxMode?: boolean;
  /** Optional quick demo switcher button (only rendered when sandboxMode is true). */
  onOpenDemoSwitcher?: () => void;
  onClose: () => void;
  onProfileUpdated: (updated: StudentProfile) => void;
}

function mapRewardToCapsuleCategory(reward?: RewardItem): GachaCapsuleCategory {
  if (!reward) return 'master';
  if (reward.type === 'aura') return 'aura';
  if (reward.type === 'avatar' || reward.type === 'flag') return 'avatar';
  if (reward.type === 'title') return 'title';
  return 'kart';
}

export const EigoShopModal: React.FC<EigoShopModalProps> = ({
  isOpen,
  profile,
  sandboxMode = false,
  onOpenDemoSwitcher,
  onClose,
  onProfileUpdated,
}) => {
  const { t, language } = useLanguage();
  const { playPop } = useAudio();

  const [mainTab, setMainTab] = useState<ModalMainTab>('hall');
  const [selectedWing, setSelectedWing] = useState<GachaWingId>('tomica');
  const [selectedMachineId, setSelectedMachineId] = useState<string>('tomica_jdm');
  const [styleOverride, setStyleOverride] = useState<GachaMachineStyle | null>(null);

  // Walkable 3D Gachapon Store state
  const [inspectedMachineId, setInspectedMachineId] = useState<string | null>(null);
  const [nearbyMachineId, setNearbyMachineId] = useState<string | null>(null);
  const [nearVipGate, setNearVipGate] = useState<boolean>(false);
  const [showVipBlockedBanner, setShowVipBlockedBanner] = useState<boolean>(false);
  const vipBlockedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [jumpToWingSignal, setJumpToWingSignal] = useState<{ wingId: GachaWingId; seq: number } | null>(null);
  const [jumpToMachineSignal, setJumpToMachineSignal] = useState<{ machineId: string; autoInspect?: boolean; seq: number } | null>(null);
  const moveInputRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const joystickBaseRef = useRef<HTMLDivElement | null>(null);
  const joystickKnobRef = useRef<HTMLDivElement | null>(null);
  const joystickPointerIdRef = useRef<number>(-1);

  // Locker state
  const [lockerTab, setLockerTab] = useState<LockerSubTab>('garage');
  const [garageFilter, setGarageFilter] = useState<GarageFilter>('body');
  const [bodySubFilter, setBodySubFilter] = useState<BodySubFilter>('all');
  const [aircraftSubFilter, setAircraftSubFilter] = useState<AircraftSubFilter>('all');
  const [garagePreview, setGaragePreview] = useState<{
    bodyId?: string;
    aircraftId?: string;
    paintKey?: string;
    plateId?: string;
    rimId?: string;
    machineId?: string;
    labelEn?: string;
    labelJa?: string;
  } | null>(null);
  const [avatarFilter, setAvatarFilter] = useState<string>('all');
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);

  // 3D Gachapon spin state machine
  const [gachaPhase, setGachaPhase] = useState<GachaPhase>('idle');
  const [crankProgress, setCrankProgress] = useState<number>(0);
  const [autoCrankSignal, setAutoCrankSignal] = useState<number>(0);
  const [optimisticGoldDelta, setOptimisticGoldDelta] = useState<number>(0);
  const [gachaResult, setGachaResult] = useState<{
    wonReward?: RewardItem;
    bonusXp?: number;
    machineCompleted?: boolean;
  } | null>(null);
  const [gachaError, setGachaError] = useState<string | null>(null);
  const [is3DFailed, setIs3DFailed] = useState<boolean>(false);
  const pendingGachaRef = useRef<PendingGachaResult | null>(null);
  const coinAnimDoneRef = useRef<boolean>(false);
  const spinResolvedRef = useRef<boolean>(false);

  const flushPendingGacha = useCallback(() => {
    const pending = pendingGachaRef.current;
    if (!pending) return;
    pendingGachaRef.current = null;
    setOptimisticGoldDelta(0);
    onProfileUpdated(pending.profile);
  }, [onProfileUpdated]);

  useEffect(() => {
    if (!isOpen && pendingGachaRef.current) {
      flushPendingGacha();
      setGachaPhase('idle');
      setCrankProgress(0);
    }
    if (!isOpen) {
      setInspectedMachineId(null);
      setNearbyMachineId(null);
      setNearVipGate(false);
      setShowVipBlockedBanner(false);
      if (vipBlockedTimerRef.current) {
        clearTimeout(vipBlockedTimerRef.current);
        vipBlockedTimerRef.current = null;
      }
      moveInputRef.current.x = 0;
      moveInputRef.current.y = 0;
    }
  }, [isOpen, flushPendingGacha]);

  useEffect(() => {
    return () => {
      if (vipBlockedTimerRef.current) {
        clearTimeout(vipBlockedTimerRef.current);
        vipBlockedTimerRef.current = null;
      }
      if (pendingGachaRef.current) {
        const pending = pendingGachaRef.current;
        pendingGachaRef.current = null;
        onProfileUpdated(pending.profile);
      }
    };
  }, [onProfileUpdated]);

  const activeMachine = getMachineById(inspectedMachineId || selectedMachineId);
  const effectiveMachineStyle: GachaMachineStyle = styleOverride ?? activeMachine.cabinetStyle;

  const hallStats = useMemo(() => getHallCollectionStats(profile), [profile]);
  const activeMachineStats = useMemo(
    () => getMachinePoolStats(profile, activeMachine.id),
    [profile, activeMachine.id]
  );

  const completionMap = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const m of GACHA_MACHINES) {
      if (getMachinePoolStats(profile, m.id).isComplete) {
        map[m.id] = true;
      }
    }
    return map;
  }, [profile]);

  const machineBranding = useMemo(
    () => ({
      titleEn: activeMachine.nameEn,
      titleJa: activeMachine.shortJa,
      costGold: activeMachine.costGold,
      accentHex: activeMachine.accentHex,
    }),
    [activeMachine.nameEn, activeMachine.shortJa, activeMachine.costGold, activeMachine.accentHex]
  );

  // Locker datasets
  const starterPaintItem = useMemo<RewardItem>(() => {
    const swatch = GARAGE_PAINT_SWATCHES[STARTER_KART_PAINT_ID];
    return {
      id: `paint_${STARTER_KART_PAINT_ID}_gloss`,
      type: 'kart_paint',
      machineId: 'garage_paints',
      nameEn: `${swatch?.nameEn || 'Red Comet'} (Gloss Starter)`,
      nameJa: `${swatch?.nameJa || 'レッドコメット'}（初期グロス）`,
      icon: swatch?.emoji || '🔴',
      rarity: 'common',
      capsuleStyle: 'standard',
      payload: STARTER_KART_PAINT_KEY,
      paintId: STARTER_KART_PAINT_ID,
      finish: STARTER_KART_FINISH,
      swatchHex: swatch?.bodyHex || '#ef4444',
      accentHex: swatch?.stripeHex || '#ffffff',
      rimHex: swatch?.rimHex || '#fbbf24',
    };
  }, []);

  const lockerAvatarItems = useMemo(() => {
    const all = ALL_REWARDS.filter((r) => r.type === 'avatar' || r.type === 'flag');
    if (avatarFilter === 'all') return all;
    if (avatarFilter === 'owned') return all.filter((r) => isRewardOwned(profile, r));
    if (avatarFilter === 'flags') return all.filter((r) => r.type === 'flag');
    return all.filter((r) => r.machineId === avatarFilter);
  }, [avatarFilter, profile]);

  const studentLevelInfo = useMemo(() => calculateLevel(profile.xp || 0), [profile.xp]);
  const vipUnlocked = useMemo(() => isVipShowroomUnlocked(profile), [profile]);
  const vipXpRemaining = Math.max(0, VIP_SHOWROOM_MIN_XP - (profile.xp || 0));

  const triggerVipBlockedBanner = useCallback(() => {
    setShowVipBlockedBanner(true);
    if (vipBlockedTimerRef.current) clearTimeout(vipBlockedTimerRef.current);
    vipBlockedTimerRef.current = setTimeout(() => {
      setShowVipBlockedBanner(false);
      vipBlockedTimerRef.current = null;
    }, 4500);
  }, []);

  const allBodyItems = useMemo(
    () => [TOMICA_STARTER_BODY, ...ALL_REWARDS.filter((r) => r.type === 'kart_body')],
    []
  );

  const bodyCounts = useMemo(() => {
    let tomica = 0;
    let kenney = 0;
    let scitizia = 0;
    for (const item of allBodyItems) {
      if (item.payload.startsWith('kenney_')) kenney++;
      else if (item.payload.startsWith('scitizia:')) scitizia++;
      else tomica++;
    }
    return { all: allBodyItems.length, tomica, kenney, scitizia };
  }, [allBodyItems]);

  const allAircraftItems = useMemo(
    () => [...STARTER_AIRCRAFT_ITEMS, ...ALL_REWARDS.filter((r) => r.type === 'aircraft_body')],
    []
  );

  const aircraftCounts = useMemo(() => {
    let starter = 0;
    let kenney_space = 0;
    let civilian = 0;
    let jets = 0;
    for (const item of allAircraftItems) {
      if (item.payload === 'JET' || item.payload === 'PROP' || item.payload === 'PAPER') starter++;
      else if (item.machineId === 'vip_sky_kenney') kenney_space++;
      else if (item.machineId === 'vip_sky_civilian') civilian++;
      else if (item.machineId === 'vip_sky_jets') jets++;
    }
    return { all: allAircraftItems.length, starter, kenney_space, civilian, jets };
  }, [allAircraftItems]);

  const lockerGarageItems = useMemo(() => {
    if (garageFilter === 'body') {
      if (bodySubFilter === 'kenney') return allBodyItems.filter((i) => i.payload.startsWith('kenney_'));
      if (bodySubFilter === 'scitizia') return allBodyItems.filter((i) => i.payload.startsWith('scitizia:'));
      if (bodySubFilter === 'tomica') {
        return allBodyItems.filter((i) => !i.payload.startsWith('kenney_') && !i.payload.startsWith('scitizia:'));
      }
      return allBodyItems;
    }
    if (garageFilter === 'aircraft') {
      if (aircraftSubFilter === 'starter') {
        return allAircraftItems.filter((i) => i.payload === 'JET' || i.payload === 'PROP' || i.payload === 'PAPER');
      }
      if (aircraftSubFilter === 'kenney_space') {
        return allAircraftItems.filter((i) => i.machineId === 'vip_sky_kenney');
      }
      if (aircraftSubFilter === 'civilian') {
        return allAircraftItems.filter((i) => i.machineId === 'vip_sky_civilian');
      }
      if (aircraftSubFilter === 'jets') {
        return allAircraftItems.filter((i) => i.machineId === 'vip_sky_jets');
      }
      return allAircraftItems;
    }
    if (garageFilter === 'paint') {
      return [starterPaintItem, ...ALL_REWARDS.filter((r) => r.type === 'kart_paint')];
    }
    if (garageFilter === 'plate') {
      return [STARTER_PLATE_ITEM, ...ALL_REWARDS.filter((r) => r.type === 'kart_plate')];
    }
    return [STARTER_RIM_ITEM, ...ALL_REWARDS.filter((r) => r.type === 'kart_rim')];
  }, [aircraftSubFilter, allAircraftItems, allBodyItems, bodySubFilter, garageFilter, starterPaintItem]);

  const lockerAuraItems = useMemo(() => ALL_REWARDS.filter((r) => r.type === 'aura'), []);
  const lockerTitleItems = useMemo(() => ALL_REWARDS.filter((r) => r.type === 'title'), []);

  useEffect(() => {
    if (!isOpen || mainTab !== 'hall') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (inspectedMachineId) {
          flushPendingGacha();
          setGachaPhase('idle');
          setGachaResult(null);
          setGachaError(null);
          setCrankProgress(0);
          setInspectedMachineId(null);
        } else {
          flushPendingGacha();
          setGachaPhase('idle');
          setCrankProgress(0);
          setGaragePreview(null);
          onClose();
        }
      } else if ((e.key === ' ' || e.key === 'Enter') && !inspectedMachineId && nearbyMachineId) {
        e.preventDefault();
        const m = getMachineById(nearbyMachineId);
        if (m.requiredLevel && !vipUnlocked) {
          triggerVipBlockedBanner();
          return;
        }
        setSelectedWing(m.wingId);
        setSelectedMachineId(m.id);
        setStyleOverride(null);
        setGachaPhase('idle');
        setGachaResult(null);
        setGachaError(null);
        setCrankProgress(0);
        setInspectedMachineId(m.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, mainTab, inspectedMachineId, nearbyMachineId, vipUnlocked, triggerVipBlockedBanner, flushPendingGacha, onClose]);

  if (!isOpen) return null;

  const isGachaBusy =
    gachaPhase === 'coin_inserting' ||
    gachaPhase === 'ready_to_crank' ||
    gachaPhase === 'dropping' ||
    gachaPhase === 'capsule_ready' ||
    gachaPhase === 'opening';

  const actualGold = profile.gold || 0;
  const currentGold = Math.max(0, actualGold + optimisticGoldDelta);
  const currentLevel = studentLevelInfo.level;
  const equipped = profile.equipped || {};
  const equippedLoadout = equipped.kartLoadout || {};
  const activeBodyId = equippedLoadout.bodyId || STARTER_KART_BODY;
  const activePaintKey = `${equippedLoadout.paintId || equipped.kartTheme || STARTER_KART_PAINT_ID}:${equippedLoadout.finish || STARTER_KART_FINISH}`;
  const activePlateId = equippedLoadout.plateId || STARTER_KART_PLATE;
  const activeRimId = equippedLoadout.rimId || STARTER_KART_RIM;
  const activeAircraftId = equipped.aircraftId || STARTER_AIRCRAFT_ID;

  const activeRewardForStage = gachaResult?.wonReward ?? pendingGachaRef.current?.wonReward;
  const wonCategory = mapRewardToCapsuleCategory(activeRewardForStage);
  const wonCapsuleStyle = activeRewardForStage?.capsuleStyle ?? 'standard';
  const canAffordActive = actualGold >= activeMachine.costGold;

  const showToast = (msg: string) => {
    setFeedbackNotice(msg);
    setTimeout(() => setFeedbackNotice((prev) => (prev === msg ? null : prev)), 2600);
  };

  const handleCloseModal = () => {
    playPop();
    flushPendingGacha();
    setGachaPhase('idle');
    setCrankProgress(0);
    setGaragePreview(null);
    onClose();
  };

  const handleEnterInspect = (machineId: string) => {
    playPop();
    const m = getMachineById(machineId);
    if (m.requiredLevel && !vipUnlocked) {
      triggerVipBlockedBanner();
      return;
    }
    setSelectedWing(m.wingId);
    setSelectedMachineId(m.id);
    setStyleOverride(null);
    setGachaPhase('idle');
    setGachaResult(null);
    setGachaError(null);
    setCrankProgress(0);
    moveInputRef.current.x = 0;
    moveInputRef.current.y = 0;
    setInspectedMachineId(m.id);
  };

  const handleExitInspect = () => {
    playPop();
    flushPendingGacha();
    setGachaPhase('idle');
    setGachaResult(null);
    setGachaError(null);
    setCrankProgress(0);
    setInspectedMachineId(null);
  };

  const handleSelectWing = (wingId: GachaWingId) => {
    if (isGachaBusy) return;
    playPop();
    flushPendingGacha();
    setInspectedMachineId(null);
    if (wingId === 'showroom' && !vipUnlocked) {
      setGachaPhase('idle');
      setGachaResult(null);
      setGachaError(null);
      setCrankProgress(0);
      setJumpToWingSignal((prev) => ({ wingId, seq: (prev?.seq ?? 0) + 1 }));
      triggerVipBlockedBanner();
      return;
    }
    setSelectedWing(wingId);
    const machines = getMachinesForWing(wingId);
    if (machines.length > 0) {
      setSelectedMachineId(machines[0].id);
      setStyleOverride(null);
    }
    setGachaPhase('idle');
    setGachaResult(null);
    setGachaError(null);
    setCrankProgress(0);
    setJumpToWingSignal((prev) => ({ wingId, seq: (prev?.seq ?? 0) + 1 }));
  };

  const handleSelectMachine = (machineId: string) => {
    if (isGachaBusy) return;
    playPop();
    const m = getMachineById(machineId);
    if (m.requiredLevel && !vipUnlocked) {
      setInspectedMachineId(null);
      setJumpToMachineSignal((prev) => ({ machineId: m.id, autoInspect: false, seq: (prev?.seq ?? 0) + 1 }));
      triggerVipBlockedBanner();
      return;
    }
    setSelectedWing(m.wingId);
    setSelectedMachineId(m.id);
    setStyleOverride(null);
    setGachaPhase('idle');
    setGachaResult(null);
    setGachaError(null);
    setCrankProgress(0);
    if (!inspectedMachineId) {
      setJumpToMachineSignal((prev) => ({ machineId: m.id, autoInspect: true, seq: (prev?.seq ?? 0) + 1 }));
    } else {
      setInspectedMachineId(m.id);
    }
  };

  const handleJumpToMachine = (machineId: string) => {
    if (isGachaBusy) return;
    playPop();
    const m = getMachineById(machineId);
    setMainTab('hall');
    setGaragePreview(null);
    setGachaPhase('idle');
    setGachaResult(null);
    setGachaError(null);
    setCrankProgress(0);
    if (m.requiredLevel && !vipUnlocked) {
      setInspectedMachineId(null);
      setJumpToMachineSignal((prev) => ({ machineId: m.id, autoInspect: false, seq: (prev?.seq ?? 0) + 1 }));
      triggerVipBlockedBanner();
      return;
    }
    setSelectedWing(m.wingId);
    setSelectedMachineId(m.id);
    setStyleOverride(null);
    setInspectedMachineId(m.id);
    setJumpToMachineSignal((prev) => ({ machineId: m.id, autoInspect: true, seq: (prev?.seq ?? 0) + 1 }));
  };

  const updateJoystickFromEvent = (e: React.PointerEvent<HTMLDivElement>) => {
    const base = joystickBaseRef.current;
    const knob = joystickKnobRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = 40;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, dist);
    const nx = dist > 0.01 ? (dx / dist) * (clamped / maxR) : 0;
    const ny = dist > 0.01 ? (dy / dist) * (clamped / maxR) : 0;
    moveInputRef.current.x = nx;
    moveInputRef.current.y = ny;
    if (knob) {
      knob.style.transform = `translate(${nx * maxR}px, ${ny * maxR}px)`;
    }
  };

  const handleJoystickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    joystickPointerIdRef.current = e.pointerId;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    updateJoystickFromEvent(e);
  };

  const handleJoystickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joystickPointerIdRef.current) return;
    e.stopPropagation();
    updateJoystickFromEvent(e);
  };

  const handleJoystickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joystickPointerIdRef.current) return;
    e.stopPropagation();
    joystickPointerIdRef.current = -1;
    moveInputRef.current.x = 0;
    moveInputRef.current.y = 0;
    if (joystickKnobRef.current) {
      joystickKnobRef.current.style.transform = 'translate(0px, 0px)';
    }
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
  };

  const handleEquip = async (slot: EquipProfileSlot, itemId: string | null) => {
    soundEffects.playTick();
    setGaragePreview(null);
    if (sandboxMode) {
      const updatedProfile = applyEquipProfileItem(profile, slot, itemId);
      onProfileUpdated(updatedProfile);
      showToast(
        language === 'ja'
          ? itemId ? 'そうびを変更しました！' : 'そうびを外しました'
          : itemId ? 'Equipped!' : 'Unequipped'
      );
      return;
    }
    const res = await equipProfileItem(
      profile.schoolId,
      profile.classId,
      profile.attendanceNumber,
      slot,
      itemId
    );
    if (res.success && res.profile) {
      if (slot === 'aircraftBody' && itemId && !sandboxMode) {
        try {
          localStorage.setItem('skyRallyAircraftType', itemId);
        } catch {}
      }
      onProfileUpdated(res.profile);
      showToast(
        language === 'ja'
          ? itemId ? 'そうびを変更しました！' : 'そうびを外しました'
          : itemId ? 'Equipped!' : 'Unequipped'
      );
    }
  };

  const handleStartGachaCoin = async () => {
    if (!canAffordActive || isGachaBusy) {
      soundEffects.playIncorrect();
      return;
    }

    setGachaError(null);
    setGachaResult(null);
    setCrankProgress(0);
    pendingGachaRef.current = null;
    coinAnimDoneRef.current = false;
    spinResolvedRef.current = false;
    setOptimisticGoldDelta(-activeMachine.costGold);
    setGachaPhase('coin_inserting');

    const res = sandboxMode
      ? applySpinMachineGacha(profile, activeMachine.id)
      : await spinMachineGacha(
          profile.schoolId,
          profile.classId,
          profile.attendanceNumber,
          activeMachine.id
        );

    if (res.success && res.profile) {
      pendingGachaRef.current = {
        wonReward: res.wonReward,
        bonusXp: res.bonusXp,
        machineCompleted: res.machineCompleted,
        profile: res.profile,
      };
      spinResolvedRef.current = true;
      if (is3DFailed) {
        soundEffects.playFanfare();
        confetti({
          particleCount: res.machineCompleted ? 150 : 95,
          spread: res.machineCompleted ? 115 : 90,
          origin: { y: 0.52 },
        });
        setGachaResult({
          wonReward: res.wonReward,
          bonusXp: res.bonusXp,
          machineCompleted: res.machineCompleted,
        });
        pendingGachaRef.current = null;
        setOptimisticGoldDelta(0);
        setGachaPhase('opened');
        onProfileUpdated(res.profile);
      } else if (coinAnimDoneRef.current) {
        setGachaPhase('ready_to_crank');
      }
    } else {
      soundEffects.playIncorrect();
      pendingGachaRef.current = null;
      coinAnimDoneRef.current = false;
      spinResolvedRef.current = false;
      setOptimisticGoldDelta(0);
      setGachaError(
        language === 'ja'
          ? 'ガチャの通信に失敗しました。もういちど試してね。'
          : res.error || 'Could not start Gacha spin. Please try again.'
      );
      setGachaPhase('idle');
    }
  };

  const handleCoinInsertComplete = () => {
    coinAnimDoneRef.current = true;
    if (spinResolvedRef.current && pendingGachaRef.current) {
      setGachaPhase('ready_to_crank');
    }
  };

  const handleCrankComplete = () => {
    setCrankProgress(1);
    setGachaPhase('dropping');
  };

  const handleDropComplete = () => {
    setGachaPhase('capsule_ready');
  };

  const handleCapsuleTap = () => {
    if (gachaPhase !== 'capsule_ready') return;
    setGachaPhase('opening');
  };

  const handleOpenComplete = () => {
    const pending = pendingGachaRef.current;
    setGachaPhase('opened');
    soundEffects.playFanfare();
    confetti({
      particleCount: pending?.machineCompleted ? 150 : 95,
      spread: pending?.machineCompleted ? 115 : 90,
      origin: { y: 0.52 },
    });
    if (pending) {
      setGachaResult({
        wonReward: pending.wonReward,
        bonusXp: pending.bonusXp,
        machineCompleted: pending.machineCompleted,
      });
      pendingGachaRef.current = null;
      setOptimisticGoldDelta(0);
      onProfileUpdated(pending.profile);
    }
  };

  const activeBodyItem =
    [TOMICA_STARTER_BODY, ...ALL_REWARDS.filter((r) => r.type === 'kart_body')].find(
      (r) => r.payload === activeBodyId
    ) || TOMICA_STARTER_BODY;
  const activePaintItem =
    [starterPaintItem, ...ALL_REWARDS.filter((r) => r.type === 'kart_paint')].find(
      (r) => r.payload === activePaintKey
    ) || starterPaintItem;
  const activePlateItem =
    [STARTER_PLATE_ITEM, ...ALL_REWARDS.filter((r) => r.type === 'kart_plate')].find(
      (r) => r.payload === activePlateId
    ) || STARTER_PLATE_ITEM;
  const activeRimItem =
    [STARTER_RIM_ITEM, ...ALL_REWARDS.filter((r) => r.type === 'kart_rim')].find(
      (r) => r.payload === activeRimId
    ) || STARTER_RIM_ITEM;
  const activeAircraftItem =
    allAircraftItems.find((r) => r.payload === activeAircraftId) || STARTER_AIRCRAFT_ITEMS[0];

  const nearbyMachine = nearbyMachineId ? getMachineById(nearbyMachineId) : null;
  const nearbyMachineStats = nearbyMachine ? getMachinePoolStats(profile, nearbyMachine.id) : null;

  return (
    <div
      className="fixed inset-0 z-50 w-screen h-dvh overflow-hidden bg-indigo-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pointer-events-auto"
      style={{
        fontFamily:
          "'UD Digi Kyokasho NP-R', 'UD Digi Kyokasho NK-R', 'BIZ UDPGothic', 'Zen Maru Gothic', sans-serif",
      }}
    >
      {/* Floating Feedback Toast */}
      {feedbackNotice && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[60] px-4 py-1.5 rounded-full bg-emerald-600 text-white text-xs font-black shadow-xl animate-in fade-in slide-in-from-top-2 duration-200 whitespace-nowrap pointer-events-none">
          {feedbackNotice}
        </div>
      )}

      {/* ================================================================== */}
      {/* TAB 1: FULL-SCREEN WALKABLE 3D GACHAPON DEPARTMENT STORE           */}
      {/* ================================================================== */}
      {mainTab === 'hall' && (
        <div className="relative w-full h-full overflow-hidden">
          {/* Full-bleed 3D Stage */}
          <div className="absolute inset-0">
            {is3DFailed ? (
              <div className="w-full h-full overflow-y-auto pt-20 pb-6 px-4 bg-gradient-to-br from-indigo-100 via-sky-50 to-amber-50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950">
                <div className="max-w-5xl mx-auto space-y-3">
                  <div className="flex items-center justify-between gap-2 bg-white/90 dark:bg-slate-900/90 px-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-700">
                    <p className="text-xs sm:text-sm font-black">
                      {t(
                        "3D view unavailable — tap any machine below to spin!",
                        "3D表示ができないため、下の台を選んで回してね！"
                      )}
                    </p>
                    <button
                      type="button"
                      onClick={() => setIs3DFailed(false)}
                      className="px-3 py-1 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black shrink-0 cursor-pointer"
                    >
                      {t("Retry 3D", "3Dを再試行")}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                    {GACHA_MACHINES.map((m) => {
                      const stats = getMachinePoolStats(profile, m.id);
                      const isActive = inspectedMachineId === m.id;
                      const isLocked = Boolean(m.requiredLevel && !vipUnlocked);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => handleEnterInspect(m.id)}
                          className={`p-3 rounded-2xl text-left border-2 transition-all cursor-pointer ${
                            isActive
                              ? "bg-purple-600 border-amber-300 text-white shadow-lg"
                              : isLocked
                                ? "bg-slate-100/90 dark:bg-slate-900/70 border-amber-400/60 opacity-85 hover:opacity-100"
                                : "bg-white/90 dark:bg-slate-900/90 border-slate-200 dark:border-slate-700 hover:border-purple-400"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <span className="text-2xl">{m.icon}</span>
                            <span className="px-2 py-0.5 rounded-full bg-amber-400/25 text-amber-700 dark:text-amber-300 text-[10px] font-black whitespace-nowrap">
                              {isLocked ? `🔒 Lv.${m.requiredLevel}` : `${m.costGold}G`}
                            </span>
                          </div>
                          <div className="text-xs font-black truncate">
                            {language === "ja" ? m.shortJa : m.nameEn}
                          </div>
                          <div className="text-[10px] font-bold opacity-75">
                            {isLocked
                              ? t(`${VIP_SHOWROOM_MIN_XP.toLocaleString()} XP`, `${VIP_SHOWROOM_MIN_XP.toLocaleString()} XP`)
                              : stats.isComplete
                                ? t("COMPLETE", "コンプ済")
                                : `${stats.owned}/${stats.total}`}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <Gacha3DErrorBoundary
                errorLabel={t(
                  "3D Gachapon Hall could not start on this device.",
                  "この端末では3Dガチャホールを開始できませんでした。"
                )}
                onRetryLabel={t("Switch to 2D Picker", "2Dメニューに切り替える")}
                onError={() => setIs3DFailed(true)}
                onRetry={() => setIs3DFailed(true)}
              >
                <Suspense
                  fallback={
                    <div className="w-full h-full flex flex-col items-center justify-center gap-3 bg-indigo-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200">
                      <span className="text-5xl animate-bounce">🏬</span>
                      <p className="text-sm font-black">
                        {t("Opening Gachapon Hall...", "ガチャポン横丁を開いています...")}
                      </p>
                    </div>
                  }
                >
                  <ThreeGachaHallWalkStage
                    machines={GACHA_MACHINES}
                    completionMap={completionMap}
                    isVipShowroomUnlocked={vipUnlocked}
                    inspectedMachineId={inspectedMachineId}
                    inspectedStyle={effectiveMachineStyle}
                    inspectedBranding={machineBranding}
                    phase={gachaPhase}
                    wonCategory={wonCategory}
                    wonCapsuleStyle={wonCapsuleStyle}
                    wonReward={activeRewardForStage}
                    equippedBodyId={activeBodyId}
                    bonusXp={gachaResult?.bonusXp}
                    canAfford={canAffordActive}
                    autoCrankSignal={autoCrankSignal}
                    moveInputRef={moveInputRef}
                    jumpToWingSignal={jumpToWingSignal}
                    jumpToMachineSignal={jumpToMachineSignal}
                    onNearbyMachineChange={setNearbyMachineId}
                    onVipGateBlocked={triggerVipBlockedBanner}
                    onNearVipGateChange={setNearVipGate}
                    onEnterInspect={handleEnterInspect}
                    onCoinSlotTap={handleStartGachaCoin}
                    onCoinInsertComplete={handleCoinInsertComplete}
                    onCrankProgress={setCrankProgress}
                    onCrankComplete={handleCrankComplete}
                    onDropComplete={handleDropComplete}
                    onCapsuleTap={handleCapsuleTap}
                    onOpenComplete={handleOpenComplete}
                  />
                </Suspense>
              </Gacha3DErrorBoundary>
            )}
          </div>

          {/* Floating Single-Row Top HUD */}
          <div
            className="absolute inset-x-0 z-30 flex items-center justify-between gap-2 pointer-events-none demo-safe-x"
            style={{ top: 'max(0.625rem, var(--demo-safe-top))' }}
          >
            {/* Left Glass Pill: Avatar + Gold + Progress + Locker */}
            <div
              className={`pointer-events-auto flex items-center gap-1.5 sm:gap-2 px-2 py-1 rounded-2xl bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border border-slate-200/80 dark:border-slate-700/80 shadow-lg min-w-0 ${
                sandboxMode && onOpenDemoSwitcher
                  ? 'max-w-[calc(100%-96px)]'
                  : 'max-w-[calc(100%-52px)]'
              }`}
            >
              <AvatarDisplay
                avatar={profile.avatar || "🐼"}
                frameId={equipped.frame}
                sizeClassName="w-8 h-8 text-xl"
              />
              {sandboxMode && (
                <span className="hidden min-[390px]:inline-flex px-1.5 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-black whitespace-nowrap shrink-0">
                  DEMO
                </span>
              )}
              <div className="px-2 py-1 rounded-xl bg-amber-100 dark:bg-amber-950/80 border border-amber-300/80 dark:border-amber-700/80 flex items-center gap-1 text-amber-800 dark:text-amber-300 font-black text-xs whitespace-nowrap shrink-0">
                <Coins size={13} className="shrink-0" />
                <span>{currentGold.toLocaleString()}G</span>
              </div>
              <span className="hidden sm:inline-flex items-center px-2 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-black whitespace-nowrap shrink-0">
                {hallStats.owned}/{hallStats.total}
              </span>
              <button
                type="button"
                disabled={isGachaBusy}
                onClick={() => {
                  playPop();
                  flushPendingGacha();
                  setInspectedMachineId(null);
                  setMainTab("locker");
                }}
                className="h-8 px-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-black flex items-center gap-1 whitespace-nowrap shadow-sm active:scale-95 transition-all cursor-pointer shrink-0"
              >
                <span>🎒</span>
                <span className="hidden sm:inline">
                  {t("Garage & Locker", "ガレージ・持ち物")}
                </span>
                <span className="sm:hidden">{t("Locker", "持ち物")}</span>
              </button>
            </div>

            {/* Center Glass Pill: 6-Wing Quick Jump (Desktop / Large Landscape iPad) */}
            <div className="hidden lg:flex pointer-events-auto items-center gap-0.5 xl:gap-1 px-1.5 py-1 rounded-2xl bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border border-slate-200/80 dark:border-slate-700/80 shadow-lg shrink-0">
              {GACHA_WINGS.map((w) => {
                const isActive = selectedWing === w.id && !inspectedMachineId;
                const isLocked = Boolean(w.requiredLevel && !vipUnlocked);
                return (
                  <button
                    key={w.id}
                    type="button"
                    disabled={isGachaBusy}
                    onClick={() => handleSelectWing(w.id)}
                    className={`h-8 px-2 xl:px-2.5 rounded-xl text-[10px] xl:text-[11px] font-black flex items-center gap-1 whitespace-nowrap transition-all cursor-pointer disabled:opacity-50 ${
                      isActive
                        ? "bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 shadow-sm"
                        : isLocked
                          ? "text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/60"
                          : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    <span>{w.icon}</span>
                    <span>{language === "ja" ? w.nameJa : w.nameEn}</span>
                    {isLocked && (
                      <span className="px-1 py-0.5 rounded-md bg-amber-500/20 text-[9px] leading-none font-black">
                        🔒 Lv.{w.requiredLevel}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Right Action Cluster: Optional Demo Switcher + Close */}
            <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
              {sandboxMode && onOpenDemoSwitcher && (
                <button
                  type="button"
                  onClick={onOpenDemoSwitcher}
                  aria-label={t("Switch Demo", "デモ切替")}
                  className="w-10 h-10 rounded-full bg-white/90 dark:bg-slate-900/90 hover:bg-indigo-600 hover:text-white text-slate-700 dark:text-slate-100 backdrop-blur-md border border-slate-200/80 dark:border-slate-700/80 shadow-lg flex items-center justify-center shrink-0 transition-all active:scale-95 cursor-pointer"
                >
                  <LayoutGrid size={18} strokeWidth={2.5} />
                </button>
              )}
              <button
                type="button"
                onClick={handleCloseModal}
                aria-label={t("Close Shop", "ショップをとじる")}
                className="w-10 h-10 rounded-full bg-white/90 dark:bg-slate-900/90 hover:bg-rose-500 hover:text-white text-slate-700 dark:text-slate-100 backdrop-blur-md border border-slate-200/80 dark:border-slate-700/80 shadow-lg flex items-center justify-center shrink-0 transition-all active:scale-95 cursor-pointer"
              >
                <X size={20} strokeWidth={2.5} />
              </button>
            </div>
          </div>

          {/* Slim < lg Wing Quick-Jump Strip (Walk Mode only) */}
          {!inspectedMachineId && !is3DFailed && (
            <div
              className="lg:hidden absolute inset-x-0 z-20 flex justify-center pointer-events-none demo-safe-x"
              style={{ top: 'calc(3.5rem + var(--demo-safe-top))' }}
            >
              <div className="pointer-events-auto flex items-center gap-1 px-1.5 py-1 rounded-2xl bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border border-slate-200/70 dark:border-slate-700/70 shadow-md overflow-x-auto no-scrollbar max-w-full">
                {GACHA_WINGS.map((w) => {
                  const isActive = selectedWing === w.id;
                  const isLocked = Boolean(w.requiredLevel && !vipUnlocked);
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => handleSelectWing(w.id)}
                      className={`h-8 px-2.5 rounded-xl text-[11px] font-black flex items-center gap-1 whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                        isActive
                          ? "bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950"
                          : isLocked
                            ? "text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/60"
                            : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      <span>{w.icon}</span>
                      <span>{language === "ja" ? w.nameJa : w.nameEn}</span>
                      {isLocked && (
                        <span className="px-1 py-0.5 rounded bg-amber-500/20 text-[9px] leading-none font-black">
                          🔒 Lv.{w.requiredLevel}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* WALK MODE OVERLAYS: Virtual Joystick + Nearby Machine / VIP Barrier Banner */}
          {!inspectedMachineId && !is3DFailed && (
            <>
              {/* Bottom-Left Virtual Touch Joystick */}
              <div className="absolute left-[max(0.75rem,var(--demo-safe-left))] bottom-[max(0.75rem,var(--demo-safe-bottom))] z-20 flex flex-col items-start gap-1.5 pointer-events-none">
                <div
                  ref={joystickBaseRef}
                  onPointerDown={handleJoystickDown}
                  onPointerMove={handleJoystickMove}
                  onPointerUp={handleJoystickUp}
                  onPointerCancel={handleJoystickUp}
                  className="pointer-events-auto relative w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-white/35 dark:bg-slate-900/45 backdrop-blur-md border-2 border-white/70 dark:border-slate-600/70 shadow-xl flex items-center justify-center touch-none select-none cursor-grab active:cursor-grabbing"
                  aria-label={t("Move Joystick", "移動スティック")}
                >
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-dashed border-slate-500/40 dark:border-slate-300/30 pointer-events-none" />
                  <div
                    ref={joystickKnobRef}
                    className="absolute w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-white/90 dark:bg-amber-400/90 border-2 border-indigo-400 dark:border-amber-200 shadow-lg pointer-events-none"
                  />
                </div>
                <div className="hidden sm:block px-2.5 py-1 rounded-full bg-slate-900/70 text-white text-[10px] font-bold backdrop-blur-sm whitespace-nowrap">
                  {t("WASD / Drag to look / Tap machine", "WASD・ドラッグで見わたす・台をタップ")}
                </div>
              </div>

              {/* Bottom-Center Level 5 VIP Barrier HUD Banner (sits cleanly above joystick on phones) */}
              {(nearVipGate || showVipBlockedBanner) && !vipUnlocked && !nearbyMachine && (
                <div className="absolute bottom-[calc(max(0.75rem,var(--demo-safe-bottom))+7rem)] sm:bottom-4 left-1/2 -translate-x-1/2 z-30 pointer-events-auto animate-in fade-in slide-in-from-bottom-3 duration-150 max-w-[92vw]">
                  <div className="flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-slate-900/92 text-white backdrop-blur-md border-2 border-amber-400 shadow-2xl">
                    <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/60 flex items-center justify-center text-xl shrink-0">
                      🔒
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-black text-amber-300 whitespace-nowrap">
                        {t(
                          `VIP Showroom · Level ${VIP_SHOWROOM_MIN_LEVEL} Required`,
                          `VIP名車館 · レベル${VIP_SHOWROOM_MIN_LEVEL}以上で解放`
                        )}
                      </div>
                      <div className="text-[11px] font-bold text-slate-200 whitespace-nowrap">
                        {t(
                          `Lv.${currentLevel} · ${vipXpRemaining.toLocaleString()} XP to go!`,
                          `現在 Lv.${currentLevel} · あと ${vipXpRemaining.toLocaleString()} XP！`
                        )}
                      </div>
                    </div>
                    <div className="hidden sm:flex items-center px-2.5 py-1 rounded-xl bg-amber-400/15 border border-amber-400/40 text-amber-200 text-[10px] font-black whitespace-nowrap">
                      {t('Kenney 200G · Scitizia 300G', 'Kenney 200G · Scitizia 300G')}
                    </div>
                  </div>
                </div>
              )}

              {/* Nearby Machine Interact Card (sits beside joystick on < sm, centered on sm+) */}
              {nearbyMachine && nearbyMachineStats && (
                <div className="absolute left-[calc(max(0.75rem,var(--demo-safe-left))+6.5rem)] right-[max(0.75rem,var(--demo-safe-right))] bottom-[max(0.75rem,var(--demo-safe-bottom))] sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:bottom-4 z-30 pointer-events-auto animate-in fade-in slide-in-from-bottom-3 duration-150">
                  <div className="flex items-center gap-2 sm:gap-3 px-2.5 sm:px-3.5 py-2 sm:py-2.5 rounded-2xl bg-white/92 dark:bg-slate-900/92 backdrop-blur-md border-2 border-amber-400 dark:border-amber-500 shadow-2xl">
                    <span className="text-2xl sm:text-3xl leading-none shrink-0">{nearbyMachine.icon}</span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate sm:max-w-[220px]">
                        {language === "ja" ? nearbyMachine.nameJa : nearbyMachine.nameEn}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] font-black">
                        <span className="text-amber-600 dark:text-amber-400">
                          {nearbyMachine.costGold}G
                        </span>
                        <span className="text-slate-400">•</span>
                        <span className="text-slate-600 dark:text-slate-300">
                          {nearbyMachineStats.isComplete
                            ? t("COMPLETE", "コンプ済")
                            : `${nearbyMachineStats.owned}/${nearbyMachineStats.total}`}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleEnterInspect(nearbyMachine.id)}
                      className="h-10 px-3 sm:px-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-105 text-white text-xs sm:text-sm font-black shadow-lg active:scale-95 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span className="sm:hidden">{t("Spin", "回す")}</span>
                      <span className="hidden sm:inline">{t("Interact (Space)", "みる・回す")}</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {/* INSPECT / SPIN MODE: Portrait Bottom Sheet (<md) / Floating Right-Side Card (md+) */}
          {inspectedMachineId && (
            <div className="absolute inset-x-2.5 bottom-2.5 max-h-[44dvh] md:inset-x-auto md:left-auto md:right-3 md:top-16 md:bottom-3 md:w-80 md:max-h-none z-30 flex flex-col rounded-2xl bg-white/92 dark:bg-slate-900/92 backdrop-blur-md border border-slate-200/80 dark:border-slate-700/80 shadow-2xl overflow-hidden pointer-events-auto animate-in fade-in slide-in-from-bottom-4 md:slide-in-from-right-4 duration-200">
              {/* Card Top Bar: Back + Modern/Retro Toggle */}
              <div className="px-2.5 md:px-3 py-2 md:py-2.5 border-b border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleExitInspect}
                  className="h-8 px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-black flex items-center gap-1 whitespace-nowrap shrink-0 active:scale-95 transition-all cursor-pointer"
                >
                  <ArrowLeft size={14} />
                  <span>{t("Back to Hall", "ホールにもどる")}</span>
                </button>
                <div className="flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 shrink-0">
                  {(["modern", "retro"] as const).map((styleId) => (
                    <button
                      key={styleId}
                      type="button"
                      disabled={isGachaBusy}
                      onClick={() => {
                        playPop();
                        setStyleOverride(styleId);
                      }}
                      className={`px-2 py-1 rounded-lg text-[10px] font-black whitespace-nowrap transition-all cursor-pointer disabled:opacity-50 ${
                        effectiveMachineStyle === styleId
                          ? "bg-purple-600 text-white shadow-sm"
                          : "text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {styleId === "modern" ? t("Modern", "最新") : t("Retro", "レトロ")}
                    </button>
                  ))}
                </div>
              </div>

              {/* Scrollable Card Body */}
              <div className="flex-1 min-h-0 overflow-y-auto p-2.5 md:p-3 flex flex-col gap-2 md:gap-3">
                {/* Machine Summary & Completion Bar */}
                <div className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70 space-y-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-2xl shrink-0">{activeMachine.icon}</span>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-black truncate text-slate-900 dark:text-white">
                        {language === "ja" ? activeMachine.nameJa : activeMachine.nameEn}
                      </h3>
                      <div className="flex items-center gap-1.5 text-[11px] font-black">
                        <span className="text-amber-600 dark:text-amber-400">
                          {activeMachine.costGold}G
                        </span>
                        <span className="text-slate-400">•</span>
                        <span className="text-slate-600 dark:text-slate-300">
                          {activeMachineStats.isComplete
                            ? t("COMPLETE", "コンプ済")
                            : `${activeMachineStats.owned}/${activeMachineStats.total}`}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 transition-all duration-300"
                      style={{
                        width: `${
                          activeMachineStats.total > 0
                            ? Math.round((activeMachineStats.owned / activeMachineStats.total) * 100)
                            : 100
                        }%`,
                      }}
                    />
                  </div>
                </div>

                {/* Error Notice */}
                {gachaError && (
                  <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-200 text-xs font-black text-center">
                    {gachaError}
                  </div>
                )}

                {/* Center Area: Reveal Card OR 3-Step Guide */}
                <div className="flex-1 flex flex-col justify-center">
                  {gachaPhase === "opened" && gachaResult ? (
                    <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800 border-2 border-purple-400 dark:border-purple-500 shadow-lg text-center space-y-1.5 animate-in zoom-in-95 duration-200">
                      {gachaResult.wonReward ? (
                        (() => {
                          const r = gachaResult.wonReward;
                          const rarity = getRarityBadgeMeta(r.rarity);
                          return (
                            <>
                              <div className="flex items-center justify-center gap-1.5 flex-wrap">
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 text-[10px] font-black uppercase">
                                  <Gift size={12} />
                                  <span>{t("NEW UNLOCK!", "新アイテム獲得！")}</span>
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${rarity.className}`}
                                >
                                  {language === "ja" ? rarity.labelJa : rarity.labelEn}
                                </span>
                              </div>

                              {gachaResult.machineCompleted && (
                                <div className="px-2.5 py-0.5 rounded-full bg-amber-300 text-amber-950 text-[11px] font-black inline-block">
                                  🏆 {t("MACHINE COMPLETE!", "この台をコンプリート！")}
                                </div>
                              )}

                              <div className="text-4xl leading-none py-1">{r.icon}</div>

                              <strong className="text-base font-black text-slate-900 dark:text-white block leading-tight">
                                {language === "ja" ? r.nameJa : r.nameEn}
                              </strong>

                              {r.type === "flag" && (
                                <span className="text-xs font-black text-indigo-600 dark:text-indigo-300 block">
                                  {r.nameEn} • {r.nameJa}
                                </span>
                              )}

                              {r.type === "kart_paint" && r.finish && (
                                <div className="flex items-center justify-center gap-1.5">
                                  <span
                                    className="w-3.5 h-3.5 rounded-full border border-black/25"
                                    style={{ backgroundColor: r.swatchHex }}
                                  />
                                  <span className="text-[11px] font-black uppercase text-slate-600 dark:text-slate-300">
                                    {r.finish}
                                  </span>
                                </div>
                              )}

                              {(r.descriptionJa || r.descriptionEn) && (
                                <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 leading-snug">
                                  {language === "ja" ? r.descriptionJa : r.descriptionEn}
                                </p>
                              )}

                              <div className="pt-1 flex items-center justify-center">
                                {r.type === "avatar" || r.type === "flag" ? (
                                  profile.avatar === r.payload ? (
                                    <span className="px-3 py-1 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-xs font-black inline-flex items-center gap-1">
                                      <Check size={13} />
                                      <span>{t("Using Icon!", "使用中！")}</span>
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleEquip("avatar", r.payload)}
                                      className="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-white text-xs font-black shadow-md active:scale-95 transition-all cursor-pointer"
                                    >
                                      {t("Equip Now!", "このアイコンにする！")}
                                    </button>
                                  )
                                ) : (
                                  <span className="px-3 py-1 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-xs font-black inline-flex items-center gap-1">
                                    <Check size={13} />
                                    <span>{t("Auto-Equipped!", "自動そうび完了！")}</span>
                                  </span>
                                )}
                              </div>
                            </>
                          );
                        })()
                      ) : (
                        <>
                          <span className="text-xs font-black text-amber-600 dark:text-amber-400 uppercase tracking-widest block">
                            {t("MACHINE MASTER!", "コンプリートボーナス！")}
                          </span>
                          <div className="text-4xl py-1">⭐️</div>
                          <strong className="text-xl font-black text-slate-900 dark:text-white block">
                            +{gachaResult.bonusXp ?? 300} Master XP!
                          </strong>
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="p-3 rounded-2xl bg-purple-50/75 dark:bg-slate-800/75 border-2 border-dashed border-purple-300 dark:border-purple-700 space-y-2.5">
                      <div className="grid grid-cols-3 gap-1 text-center">
                        {[
                          {
                            step: 1,
                            label: t("Coin", "コイン"),
                            active: gachaPhase === "idle" || gachaPhase === "coin_inserting",
                            done:
                              gachaPhase === "ready_to_crank" ||
                              gachaPhase === "dropping" ||
                              gachaPhase === "capsule_ready" ||
                              gachaPhase === "opening",
                          },
                          {
                            step: 2,
                            label: t("Crank", "まわす"),
                            active: gachaPhase === "ready_to_crank" || gachaPhase === "dropping",
                            done: gachaPhase === "capsule_ready" || gachaPhase === "opening",
                          },
                          {
                            step: 3,
                            label: t("Open", "あける"),
                            active: gachaPhase === "capsule_ready" || gachaPhase === "opening",
                            done: false,
                          },
                        ].map((s) => (
                          <div
                            key={s.step}
                            className={`py-1.5 px-1 rounded-xl border text-[10px] font-black transition-all ${
                              s.done
                                ? "bg-emerald-100 dark:bg-emerald-950 border-emerald-400 text-emerald-700 dark:text-emerald-300"
                                : s.active
                                ? "bg-purple-600 border-purple-500 text-white shadow-sm"
                                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-400"
                            }`}
                          >
                            {s.done ? "✓" : s.step}. {s.label}
                          </div>
                        ))}
                      </div>

                      {gachaPhase === "ready_to_crank" && (
                        <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-900 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-amber-400 to-rose-500 transition-all duration-100"
                            style={{ width: `${Math.round(crankProgress * 100)}%` }}
                          />
                        </div>
                      )}

                      <p className="text-xs font-black text-center text-slate-700 dark:text-slate-200 leading-relaxed">
                        {gachaPhase === "idle" && (
                          <>
                            {activeMachine.id === "garage_paints"
                              ? t(
                                  "Silver = Metallic • Rainbow = Pearlescent! Pull a new livery finish!",
                                  "銀カプセル=メタリック・虹カプセル=パール塗装が当たるよ！"
                                )
                              : activeMachine.isWildcardAllPool
                              ? t(
                                  `Retro Dome pulls ANY unowned item from the entire Hall for ${activeMachine.costGold}G!`,
                                  "レトロドームは全アイテムからランダムで1つ当たる特別台！"
                                )
                              : t(
                                  `Insert ${activeMachine.costGold} Gold to pull from ${activeMachine.nameEn}!`,
                                  `${activeMachine.costGold} Gold を入れて「${activeMachine.nameJa}」を回そう！`
                                )}
                          </>
                        )}
                        {gachaPhase === "coin_inserting" &&
                          t("Clink! Gold coin going in...", "チャリン！コインが入っています...")}
                        {gachaPhase === "ready_to_crank" &&
                          t(
                            "Grab and turn the 3D crank clockwise — or press the button below!",
                            "3Dハンドルを時計回りに回すか、下のボタンを押してね！"
                          )}
                        {gachaPhase === "dropping" &&
                          t("Thump! Capsule tumbling down the chute!", "ゴトン！カプセルが落ちてきたよ！")}
                        {gachaPhase === "capsule_ready" &&
                          t(
                            "Tap the capsule in the tray (or the button) to pop it open!",
                            "トレイのカプセルか下のボタンをタップして開けよう！"
                          )}
                        {gachaPhase === "opening" &&
                          t("Pop! Revealing your treasure...", "パカッ！中身は何かな？")}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Sticky Primary Action CTA Button */}
              <div className="p-2.5 md:p-3 border-t border-slate-200/80 dark:border-slate-700/80 shrink-0 bg-white/80 dark:bg-slate-900/80 demo-safe-bottom">
                <button
                  type="button"
                  disabled={
                    gachaPhase === "coin_inserting" ||
                    gachaPhase === "dropping" ||
                    gachaPhase === "opening" ||
                    ((gachaPhase === "idle" || gachaPhase === "opened") && !canAffordActive)
                  }
                  onClick={() => {
                    if (gachaPhase === "idle" || gachaPhase === "opened") {
                      handleStartGachaCoin();
                    } else if (gachaPhase === "ready_to_crank") {
                      setAutoCrankSignal((prev) => prev + 1);
                    } else if (gachaPhase === "capsule_ready") {
                      handleCapsuleTap();
                    }
                  }}
                  className={`w-full h-11 md:h-12 rounded-2xl font-black text-sm sm:text-base shadow-xl active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap disabled:active:scale-100 disabled:cursor-not-allowed ${
                    gachaPhase === "ready_to_crank"
                      ? "bg-gradient-to-r from-rose-500 via-orange-500 to-amber-500 hover:brightness-105 text-white shadow-rose-500/30"
                      : gachaPhase === "capsule_ready"
                      ? "bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-105 text-white shadow-emerald-500/30"
                      : (gachaPhase === "idle" || gachaPhase === "opened") && canAffordActive
                      ? "bg-gradient-to-r from-purple-600 via-fuchsia-600 to-pink-600 hover:brightness-105 text-white shadow-purple-500/30"
                      : "bg-slate-200 dark:bg-slate-800 text-slate-400"
                  }`}
                >
                  {(gachaPhase === "idle" || gachaPhase === "opened") && (
                    <>
                      <Coins size={18} />
                      <span>
                        {canAffordActive
                          ? t(
                              gachaPhase === "opened"
                                ? `Spin Again (${activeMachine.costGold}G)`
                                : `Insert ${activeMachine.costGold}G`,
                              gachaPhase === "opened"
                                ? `もう1回 (${activeMachine.costGold}G)`
                                : `${activeMachine.costGold}G 入れる`
                            )
                          : t(`Need ${activeMachine.costGold}G`, `${activeMachine.costGold}G たりないよ`)}
                      </span>
                    </>
                  )}
                  {gachaPhase === "coin_inserting" && (
                    <span>{t("Inserting Coin...", "コイン投入中...")}</span>
                  )}
                  {gachaPhase === "ready_to_crank" && (
                    <>
                      <RotateCw size={18} />
                      <span>{t("Turn Crank!", "ハンドルを回す！")}</span>
                    </>
                  )}
                  {gachaPhase === "dropping" && (
                    <span>{t("Dropping Capsule...", "カプセル落下中...")}</span>
                  )}
                  {gachaPhase === "capsule_ready" && (
                    <>
                      <Sparkles size={18} />
                      <span>{t("Open Capsule!", "カプセルを開ける！")}</span>
                    </>
                  )}
                  {gachaPhase === "opening" && (
                    <span>{t("Opening...", "オープン中...")}</span>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================== */}
      {/* FULL-SCREEN LOCKER & GARAGE OVERLAY                                */}
      {/* ================================================================== */}
      {mainTab === "locker" && (
        <div className="w-full h-full flex flex-col bg-white dark:bg-slate-900">
          {/* Slim Single-Row Locker Header */}
          <div className="demo-safe-header sm:px-4 py-2 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => {
                  playPop();
                  setGaragePreview(null);
                  setMainTab("hall");
                }}
                className="h-9 px-2.5 sm:px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-1 whitespace-nowrap shrink-0 active:scale-95 transition-all cursor-pointer"
              >
                <ArrowLeft size={15} />
                <span className="sm:hidden">{t("Hall", "ホール")}</span>
                <span className="hidden sm:inline">{t("Back to 3D Hall", "3Dホールにもどる")}</span>
              </button>
              <span className="hidden sm:inline text-sm sm:text-base font-black truncate text-slate-900 dark:text-white">
                {t("My Locker & Tomica Garage", "持ち物＆トミカガレージ")}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
              {sandboxMode && (
                <span className="hidden min-[400px]:inline-flex px-1.5 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-black whitespace-nowrap shrink-0">
                  DEMO
                </span>
              )}
              <div className="px-2 sm:px-2.5 py-1 rounded-xl bg-amber-100 dark:bg-amber-950/80 border border-amber-300 dark:border-amber-700 flex items-center gap-1 text-amber-800 dark:text-amber-300 font-black text-xs whitespace-nowrap">
                <Coins size={13} />
                <span>{currentGold.toLocaleString()}G</span>
              </div>
              <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-black whitespace-nowrap">
                {hallStats.owned}/{hallStats.total}
              </span>
              {sandboxMode && onOpenDemoSwitcher && (
                <button
                  type="button"
                  onClick={onOpenDemoSwitcher}
                  aria-label={t("Switch Demo", "デモ切替")}
                  className="w-9 h-9 rounded-full bg-slate-200/80 hover:bg-indigo-600 hover:text-white dark:bg-slate-800 dark:hover:bg-indigo-500 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-all cursor-pointer shrink-0"
                >
                  <LayoutGrid size={16} strokeWidth={2.5} />
                </button>
              )}
              <button
                type="button"
                onClick={handleCloseModal}
                aria-label={t("Close Shop", "ショップをとじる")}
                className="w-9 h-9 rounded-full bg-slate-200/80 hover:bg-rose-500 hover:text-white dark:bg-slate-800 dark:hover:bg-rose-500 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-all cursor-pointer shrink-0"
              >
                <X size={18} strokeWidth={2.5} />
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 max-w-6xl w-full mx-auto demo-safe-bottom">
            <div className="space-y-3">
              {/* Sub-tab Switcher */}
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { id: 'garage' as const, icon: '🚗', en: 'Tomica Garage', shortEn: 'Garage', ja: 'トミカガレージ', shortJa: 'ガレージ' },
                  { id: 'avatars' as const, icon: '🎭', en: 'Avatars & Flags', shortEn: 'Avatars', ja: 'アイコン・国旗', shortJa: 'アイコン' },
                  { id: 'auras' as const, icon: '✨', en: 'Auras', shortEn: 'Auras', ja: 'オーラ', shortJa: 'オーラ' },
                  { id: 'titles' as const, icon: '🏷️', en: 'Titles', shortEn: 'Titles', ja: '称号', shortJa: '称号' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      playPop();
                      setLockerTab(tab.id);
                      if (tab.id !== 'garage') setGaragePreview(null);
                    }}
                    className={`h-9 rounded-xl text-[11px] sm:text-xs font-black flex items-center justify-center gap-1 sm:gap-1.5 px-1 whitespace-nowrap transition-all cursor-pointer ${
                      lockerTab === tab.id
                        ? 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 shadow-sm'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <span className="shrink-0">{tab.icon}</span>
                    <span className="sm:hidden truncate">{language === 'ja' ? tab.shortJa : tab.shortEn}</span>
                    <span className="hidden sm:inline truncate">{language === 'ja' ? tab.ja : tab.en}</span>
                  </button>
                ))}
              </div>

              {/* TOMICA GARAGE & SKY HANGAR (2-Column Landscape Studio) */}
              {lockerTab === 'garage' && (() => {
                const previewBodyId = garagePreview?.bodyId || activeBodyId;
                const previewAircraftId = (garagePreview?.aircraftId ||
                  (garageFilter === 'aircraft' ? activeAircraftId : undefined)) as
                  | SkyAircraftType
                  | undefined;
                const previewPaintKey = garagePreview?.paintKey || activePaintKey;
                const [previewPaintId, previewFinishRaw] = previewPaintKey.split(':');
                const previewFinish =
                  previewFinishRaw === 'metallic' || previewFinishRaw === 'pearlescent'
                    ? previewFinishRaw
                    : 'gloss';
                const previewPlateId = garagePreview?.plateId || activePlateId;
                const previewRimId = garagePreview?.rimId || activeRimId;
                const previewMachine = garagePreview?.machineId
                  ? getMachineById(garagePreview.machineId)
                  : null;
                const classLabel =
                  profile.classId && profile.classId !== 'TEST' && profile.classId !== 'GUEST'
                    ? profile.classId
                    : undefined;

                return (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
                    {/* Left Wing: Live 3D Turntable + Loadout Summary Pills */}
                    <div className="lg:col-span-5 space-y-2.5">
                      <div className="relative h-56 sm:h-64 lg:h-72 rounded-2xl overflow-hidden bg-gradient-to-b from-slate-800 via-slate-900 to-slate-950 border-2 border-amber-400/50 shadow-inner">
                        <Gacha3DErrorBoundary
                          errorLabel={t(
                            '3D preview unavailable on this browser',
                            'このブラウザでは3Dプレビューを表示できません'
                          )}
                          onRetryLabel={t('Retry 3D Preview', '3Dを再表示')}
                        >
                          <Suspense
                            fallback={
                              <div className="w-full h-full flex items-center justify-center text-amber-300 text-xs font-black">
                                <RotateCw size={16} className="animate-spin mr-1.5" />
                                {t('Loading 3D Garage...', '3Dガレージを準備中...')}
                              </div>
                            }
                          >
                            <TomicaGaragePreview3D
                              bodyId={previewBodyId}
                              paintId={previewPaintId || 'RED_COMET'}
                              finish={previewFinish}
                              plateId={previewPlateId}
                              rimId={previewRimId}
                              number={profile.attendanceNumber > 0 ? profile.attendanceNumber : 1}
                              classLabel={classLabel}
                              aircraftId={previewAircraftId}
                              aircraftPaintMode="original"
                            />
                          </Suspense>
                        </Gacha3DErrorBoundary>

                        {/* Corner Badge */}
                        <div className="absolute top-2 left-2.5 pointer-events-none px-2.5 py-0.5 rounded-full bg-slate-950/75 border border-amber-400/40 text-amber-300 text-[10px] font-black backdrop-blur-sm">
                          {t('Drag to spin 360°', 'ドラッグで360°回転')}
                        </div>

                        {/* Previewing Locked Part Banner */}
                        {garagePreview && (
                          <div className="absolute inset-x-2 bottom-2 rounded-xl bg-purple-950/90 border border-purple-400/70 backdrop-blur-md px-2.5 py-1.5 flex items-center justify-between gap-2 text-white shadow-lg">
                            <div className="min-w-0 flex-1">
                              <span className="text-[9px] font-black uppercase text-purple-300 block">
                                {t('Previewing Locked Part', 'みしょじパーツ試着中')}
                              </span>
                              <span className="text-[11px] font-black truncate block">
                                {language === 'ja' ? garagePreview.labelJa : garagePreview.labelEn}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => setGaragePreview(null)}
                                className="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[10px] font-black cursor-pointer"
                              >
                                {t('Reset', 'もどす')}
                              </button>
                              {previewMachine && (
                                <button
                                  type="button"
                                  onClick={() => handleJumpToMachine(previewMachine.id)}
                                  className="px-2 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[10px] font-black flex items-center gap-0.5 cursor-pointer"
                                >
                                  <span>{t('Go to Machine', '台へ')}</span>
                                  <ArrowRight size={10} />
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Equipped Loadout Summary Bar (4 Car Slots + Sky Aircraft) */}
                      <div className="grid grid-cols-2 gap-1.5 p-2 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white border border-amber-400/40">
                        {[
                          { slot: 'body' as const, label: t('Body', 'ボディ'), item: activeBodyItem, span2: false },
                          { slot: 'paint' as const, label: t('Paint', 'ペイント'), item: activePaintItem, span2: false },
                          { slot: 'plate' as const, label: t('Plate', 'プレート'), item: activePlateItem, span2: false },
                          { slot: 'rim' as const, label: t('Rims', 'ホイール'), item: activeRimItem, span2: false },
                          { slot: 'aircraft' as const, label: t('Sky Aircraft', '飛行機'), item: activeAircraftItem, span2: true },
                        ].map((s) => (
                          <button
                            key={s.slot}
                            type="button"
                            onClick={() => {
                              if ((s.slot === 'aircraft') !== (garageFilter === 'aircraft')) {
                                setGaragePreview(null);
                              }
                              setGarageFilter(s.slot);
                            }}
                            className={`p-1.5 rounded-xl text-left border transition-all cursor-pointer flex items-center gap-1.5 min-w-0 ${
                              s.span2 ? 'col-span-2' : ''
                            } ${
                              garageFilter === s.slot
                                ? 'bg-amber-400/20 border-amber-400'
                                : 'bg-white/5 border-white/10 hover:bg-white/10'
                            }`}
                          >
                            <span className="text-lg shrink-0">{s.item.icon}</span>
                            <div className="min-w-0">
                              <span className="text-[9px] font-bold text-amber-300 block uppercase">
                                {s.label}
                              </span>
                              <span className="text-[11px] font-black truncate block">
                                {language === 'ja' ? s.item.nameJa : s.item.nameEn}
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Right Wing: Slot Filter Tabs + Part Grid */}
                    <div className="lg:col-span-7 space-y-2 min-w-0">
                      <div className="grid grid-cols-5 gap-1.5">
                        {[
                          { slot: 'body' as const, label: t('Bodies', 'ボディ') },
                          { slot: 'aircraft' as const, label: t('Aircraft', '飛行機') },
                          { slot: 'paint' as const, label: t('Paints', 'ペイント') },
                          { slot: 'plate' as const, label: t('Plates', 'プレート') },
                          { slot: 'rim' as const, label: t('Rims', 'ホイール') },
                        ].map((f) => (
                          <button
                            key={f.slot}
                            type="button"
                            onClick={() => {
                              playPop();
                              if ((f.slot === 'aircraft') !== (garageFilter === 'aircraft')) {
                                setGaragePreview(null);
                              }
                              setGarageFilter(f.slot);
                            }}
                            className={`h-8 rounded-xl text-[11px] font-black whitespace-nowrap transition-all cursor-pointer ${
                              garageFilter === f.slot
                                ? 'bg-amber-400 text-slate-950 shadow-sm'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>

                      {garageFilter === 'body' && (
                        <div className="grid grid-cols-4 gap-1">
                          {[
                            { id: 'all' as const, label: t(`All (${bodyCounts.all})`, `すべて (${bodyCounts.all})`) },
                            { id: 'tomica' as const, label: t(`Tomica (${bodyCounts.tomica})`, `トミカ (${bodyCounts.tomica})`) },
                            { id: 'kenney' as const, label: `Kenney (${bodyCounts.kenney})` },
                            { id: 'scitizia' as const, label: `Scitizia (${bodyCounts.scitizia})` },
                          ].map((bf) => (
                            <button
                              key={bf.id}
                              type="button"
                              onClick={() => {
                                playPop();
                                setBodySubFilter(bf.id);
                              }}
                              className={`h-7 rounded-lg text-[10px] font-black whitespace-nowrap transition-all cursor-pointer ${
                                bodySubFilter === bf.id
                                  ? 'bg-slate-900 dark:bg-sky-500 text-white shadow-sm'
                                  : 'bg-slate-100/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                              }`}
                            >
                              {bf.label}
                            </button>
                          ))}
                        </div>
                      )}

                      {garageFilter === 'aircraft' && (
                        <div className="grid grid-cols-5 gap-1">
                          {[
                            { id: 'all' as const, label: t(`All (${aircraftCounts.all})`, `すべて (${aircraftCounts.all})`) },
                            { id: 'starter' as const, label: t(`Starter (${aircraftCounts.starter})`, `初期 (${aircraftCounts.starter})`) },
                            { id: 'kenney_space' as const, label: t(`Space (${aircraftCounts.kenney_space})`, `宇宙 (${aircraftCounts.kenney_space})`) },
                            { id: 'civilian' as const, label: t(`Classics (${aircraftCounts.civilian})`, `民間・名機 (${aircraftCounts.civilian})`) },
                            { id: 'jets' as const, label: t(`Jets (${aircraftCounts.jets})`, `戦闘機 (${aircraftCounts.jets})`) },
                          ].map((af) => (
                            <button
                              key={af.id}
                              type="button"
                              onClick={() => {
                                playPop();
                                setAircraftSubFilter(af.id);
                              }}
                              className={`h-7 rounded-lg text-[10px] font-black whitespace-nowrap truncate px-1 transition-all cursor-pointer ${
                                aircraftSubFilter === af.id
                                  ? 'bg-slate-900 dark:bg-sky-500 text-white shadow-sm'
                                  : 'bg-slate-100/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                              }`}
                            >
                              {af.label}
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 lg:max-h-[340px] lg:overflow-y-auto pr-0.5">
                        {lockerGarageItems.map((item) => {
                          const owned =
                            item.payload === STARTER_KART_BODY ||
                            item.payload === STARTER_KART_PAINT_KEY ||
                            item.payload === STARTER_KART_PLATE ||
                            item.payload === STARTER_KART_RIM ||
                            item.payload === 'JET' ||
                            item.payload === 'PROP' ||
                            item.payload === 'PAPER' ||
                            isRewardOwned(profile, item);
                          const isEquipped =
                            (item.type === 'kart_body' && activeBodyId === item.payload) ||
                            (item.type === 'aircraft_body' && activeAircraftId === item.payload) ||
                            (item.type === 'kart_paint' && activePaintKey === item.payload) ||
                            (item.type === 'kart_plate' && activePlateId === item.payload) ||
                            (item.type === 'kart_rim' && activeRimId === item.payload);
                          const isPreviewed =
                            Boolean(garagePreview) &&
                            ((item.type === 'kart_body' && garagePreview?.bodyId === item.payload) ||
                              (item.type === 'aircraft_body' && garagePreview?.aircraftId === item.payload) ||
                              (item.type === 'kart_paint' && garagePreview?.paintKey === item.payload) ||
                              (item.type === 'kart_plate' && garagePreview?.plateId === item.payload) ||
                              (item.type === 'kart_rim' && garagePreview?.rimId === item.payload));
                          const equipSlot: EquipProfileSlot =
                            item.type === 'kart_body'
                              ? 'kartBody'
                              : item.type === 'aircraft_body'
                              ? 'aircraftBody'
                              : item.type === 'kart_paint'
                              ? 'kartPaint'
                              : item.type === 'kart_plate'
                              ? 'kartPlate'
                              : 'kartRim';
                          const machine = getMachineById(item.machineId);

                          const handlePreviewLocked = () => {
                            if (owned) return;
                            playPop();
                            setGaragePreview({
                              bodyId: item.type === 'kart_body' ? item.payload : undefined,
                              aircraftId: item.type === 'aircraft_body' ? item.payload : undefined,
                              paintKey: item.type === 'kart_paint' ? item.payload : undefined,
                              plateId: item.type === 'kart_plate' ? item.payload : undefined,
                              rimId: item.type === 'kart_rim' ? item.payload : undefined,
                              machineId: machine.id,
                              labelEn: item.nameEn,
                              labelJa: item.nameJa,
                            });
                          };

                          return (
                            <div
                              key={item.id}
                              onClick={!owned ? handlePreviewLocked : undefined}
                              className={`p-2 rounded-2xl border-2 flex flex-col justify-between gap-1.5 transition-all ${
                                isPreviewed
                                  ? 'bg-purple-50 dark:bg-purple-950/50 border-purple-500 ring-2 ring-purple-300/40 cursor-pointer'
                                  : isEquipped
                                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 ring-2 ring-amber-300/40'
                                  : owned
                                  ? 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                                  : 'bg-slate-50 dark:bg-slate-900/50 border-dashed border-slate-300 dark:border-slate-700 hover:border-purple-400 cursor-pointer'
                              }`}
                            >
                              <div className="flex items-start gap-1.5">
                                <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-900 flex items-center justify-center shrink-0 text-lg">
                                  {owned ? item.icon : <Lock size={14} className="text-slate-400" />}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="text-[11px] font-black truncate text-slate-900 dark:text-white">
                                    {language === 'ja' ? item.nameJa : item.nameEn}
                                  </div>
                                  {item.swatchHex && (
                                    <div className="flex items-center gap-1 mt-0.5">
                                      <span
                                        className="w-2.5 h-2.5 rounded-full border border-black/25"
                                        style={{ backgroundColor: item.swatchHex }}
                                      />
                                      {item.accentHex && (
                                        <span
                                          className="w-2.5 h-2.5 rounded-full border border-black/25"
                                          style={{ backgroundColor: item.accentHex }}
                                        />
                                      )}
                                      {item.finish && (
                                        <span className="text-[9px] font-black uppercase text-slate-500">
                                          {item.finish}
                                        </span>
                                      )}
                                    </div>
                                  )}
                                  {!owned && (
                                    <span className="text-[9px] font-bold text-purple-600 dark:text-purple-300 block">
                                      {t('Tap to preview', 'タップで試着')}
                                    </span>
                                  )}
                                </div>
                              </div>

                              {isEquipped ? (
                                <span className="w-full py-1 rounded-lg bg-amber-400 text-amber-950 text-[10px] font-black text-center">
                                  ✓ {t('Equipped', 'そうび中')}
                                </span>
                              ) : owned ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleEquip(equipSlot, item.payload);
                                  }}
                                  className="w-full py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-white text-[10px] font-black cursor-pointer"
                                >
                                  {t('Equip', 'そうび')}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleJumpToMachine(machine.id);
                                  }}
                                  className="w-full py-1 px-1.5 rounded-lg bg-purple-100 dark:bg-purple-950 hover:bg-purple-200 dark:hover:bg-purple-900 text-purple-700 dark:text-purple-200 text-[10px] font-black flex items-center justify-center gap-1 cursor-pointer truncate"
                                >
                                  <span className="truncate">{language === 'ja' ? machine.shortJa : machine.shortEn}</span>
                                  <ArrowRight size={10} className="shrink-0" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* AVATARS & FLAGS */}
              {lockerTab === 'avatars' && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {[
                      { id: 'all', label: t('All', 'すべて') },
                      { id: 'owned', label: t('Owned', '所持済み') },
                      { id: 'flags', label: t('Flags', '国旗') },
                      { id: 'avatars_animals', label: t('Animals', 'どうぶつ') },
                      { id: 'avatars_sports', label: t('Sports', 'スポーツ') },
                      { id: 'avatars_jp_food', label: t('JP Food', '和食') },
                      { id: 'avatars_western_food', label: t('Western', '洋食') },
                      { id: 'avatars_vehicles', label: t('Vehicles', 'のりもの') },
                      { id: 'avatars_magic_misc', label: t('Magic/Rare', 'まほう・レア') },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setAvatarFilter(f.id)}
                        className={`px-2.5 py-1 rounded-xl text-[11px] font-black whitespace-nowrap shrink-0 cursor-pointer ${
                          avatarFilter === f.id
                            ? 'bg-emerald-500 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 gap-2">
                    {lockerAvatarItems.map((item) => {
                      const owned = isRewardOwned(profile, item);
                      const isEquipped = profile.avatar === item.payload;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            if (owned) {
                              handleEquip('avatar', item.payload);
                            } else {
                              handleJumpToMachine(item.machineId);
                            }
                          }}
                          title={
                            owned
                              ? `${item.nameEn} (${item.nameJa})`
                              : `${item.nameEn} — ${t('Tap to visit machine', 'タップしてガチャ台へ')}`
                          }
                          className={`relative aspect-square rounded-2xl flex items-center justify-center text-2xl transition-all cursor-pointer ${
                            isEquipped
                              ? 'bg-amber-100 dark:bg-amber-950 ring-3 ring-amber-400 scale-105'
                              : owned
                              ? 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:scale-105'
                              : 'bg-slate-100 dark:bg-slate-900/60 border border-dashed border-slate-300 dark:border-slate-700 grayscale opacity-55 hover:opacity-85'
                          }`}
                        >
                          <span>{item.icon}</span>
                          {!owned && (
                            <span className="absolute bottom-0.5 right-0.5 p-0.5 rounded-full bg-slate-900/80 text-white">
                              <Lock size={9} />
                            </span>
                          )}
                          {isEquipped && (
                            <span className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-amber-400 text-amber-950 text-[9px] font-black flex items-center justify-center">
                              ✓
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* AURAS */}
              {lockerTab === 'auras' && (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
                  {lockerAuraItems.map((item) => {
                    const owned = isRewardOwned(profile, item);
                    const isEquipped = equipped.frame === item.payload;
                    return (
                      <div
                        key={item.id}
                        className={`p-3 rounded-2xl border-2 flex flex-col items-center text-center gap-2 ${
                          isEquipped
                            ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400'
                            : owned
                            ? 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                            : 'bg-slate-50 dark:bg-slate-900/50 border-dashed border-slate-300 dark:border-slate-700 opacity-85'
                        }`}
                      >
                        <div className={owned ? '' : 'opacity-50 grayscale'}>
                          <AvatarDisplay
                            avatar={profile.avatar || '🐼'}
                            frameId={item.payload}
                            sizeClassName="w-10 h-10 text-2xl"
                          />
                        </div>
                        <span className="text-xs font-black truncate w-full">
                          {language === 'ja' ? item.nameJa : item.nameEn}
                        </span>
                        {isEquipped ? (
                          <button
                            type="button"
                            onClick={() => handleEquip('frame', null)}
                            className="w-full py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-[11px] font-black cursor-pointer"
                          >
                            {t('Unequip', '外す')}
                          </button>
                        ) : owned ? (
                          <button
                            type="button"
                            onClick={() => handleEquip('frame', item.payload)}
                            className="w-full py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-white text-[11px] font-black cursor-pointer"
                          >
                            {t('Equip', 'そうび')}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleJumpToMachine('vip_auras')}
                            className="w-full py-1 rounded-lg bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-200 text-[10px] font-black flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Lock size={10} />
                            <span>{t('Gacha', 'ガチャへ')}</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* TITLES */}
              {lockerTab === 'titles' && (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                  {lockerTitleItems.map((item) => {
                    const owned = isRewardOwned(profile, item);
                    const isEquipped = equipped.title === item.payload;
                    return (
                      <div
                        key={item.id}
                        className={`p-3 rounded-2xl border-2 flex flex-col justify-between gap-2 ${
                          isEquipped
                            ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400'
                            : owned
                            ? 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                            : 'bg-slate-50 dark:bg-slate-900/50 border-dashed border-slate-300 dark:border-slate-700 opacity-85'
                        }`}
                      >
                        <div className="text-center">
                          <span className="text-2xl">{owned ? item.icon : '🔒'}</span>
                          <div className="text-xs font-black mt-1 truncate">
                            {language === 'ja' ? item.nameJa : item.nameEn}
                          </div>
                        </div>
                        {isEquipped ? (
                          <button
                            type="button"
                            onClick={() => handleEquip('title', null)}
                            className="w-full py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-[11px] font-black cursor-pointer"
                          >
                            {t('Unequip', '外す')}
                          </button>
                        ) : owned ? (
                          <button
                            type="button"
                            onClick={() => handleEquip('title', item.payload)}
                            className="w-full py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-white text-[11px] font-black cursor-pointer"
                          >
                            {t('Equip', 'そうび')}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleJumpToMachine('vip_titles')}
                            className="w-full py-1 rounded-lg bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-200 text-[10px] font-black cursor-pointer"
                          >
                            {t('Go to Titles →', '称号ガチャへ →')}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
