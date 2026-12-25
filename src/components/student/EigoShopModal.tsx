import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { StudentProfile } from '@/types/roster';
import {
  ALL_REWARDS,
  CHOROQ_STARTER_BODY,
  GACHA_MACHINES,
  GACHA_WINGS,
  GARAGE_PAINT_SWATCHES,
  STARTER_KART_BODY,
  STARTER_KART_FINISH,
  STARTER_KART_PAINT_ID,
  STARTER_KART_PAINT_KEY,
  STARTER_KART_PLATE,
  STARTER_KART_RIM,
  STARTER_PLATE_ITEM,
  STARTER_RIM_ITEM,
  getHallCollectionStats,
  getMachineById,
  getMachinePoolStats,
  getMachinesForWing,
  getRarityBadgeMeta,
  isRewardOwned,
  type GachaWingId,
  type RewardItem,
} from '@/services/rewardCatalog';
import {
  equipProfileItem,
  spinMachineGacha,
  type EquipProfileSlot,
} from '@/services/studentProfile';
import { soundEffects } from '@/services/soundEffects';
import { useLanguage } from '@/context/LanguageContext';
import { useAudio } from '@/context/AudioContext';
import { AvatarDisplay } from '@/components/common/AvatarDisplay';
import type { GachaPhase } from './gacha/ThreeGachaStage';
import type { GachaCapsuleCategory, GachaMachineStyle } from './gacha/gachaMachineBuilder';
import type { GachaHallMachineSlot } from './gacha/gachaHallRowBuilder';
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Gift,
  Lock,
  RotateCw,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';

const ThreeGachaStage = React.lazy(() =>
  import('./gacha/ThreeGachaStage').then((m) => ({ default: m.ThreeGachaStage }))
);
const ChoroQGaragePreview3D = React.lazy(() =>
  import('./gacha/ChoroQGaragePreview3D').then((m) => ({ default: m.ChoroQGaragePreview3D }))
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
type GarageFilter = 'body' | 'paint' | 'plate' | 'rim';

interface PendingGachaResult {
  wonReward?: RewardItem;
  bonusXp?: number;
  machineCompleted?: boolean;
  profile: StudentProfile;
}

interface EigoShopModalProps {
  isOpen: boolean;
  profile: StudentProfile;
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
  onClose,
  onProfileUpdated,
}) => {
  const { t, language } = useLanguage();
  const { playPop } = useAudio();

  const [mainTab, setMainTab] = useState<ModalMainTab>('hall');
  const [selectedWing, setSelectedWing] = useState<GachaWingId>('choroq');
  const [selectedMachineId, setSelectedMachineId] = useState<string>('choroq_jdm');
  const [styleOverride, setStyleOverride] = useState<GachaMachineStyle | null>(null);

  // Locker state
  const [lockerTab, setLockerTab] = useState<LockerSubTab>('garage');
  const [garageFilter, setGarageFilter] = useState<GarageFilter>('body');
  const [garagePreview, setGaragePreview] = useState<{
    bodyId?: string;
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
  }, [isOpen, flushPendingGacha]);

  useEffect(() => {
    return () => {
      if (pendingGachaRef.current) {
        const pending = pendingGachaRef.current;
        pendingGachaRef.current = null;
        onProfileUpdated(pending.profile);
      }
    };
  }, [onProfileUpdated]);

  const activeMachine = getMachineById(selectedMachineId);
  const effectiveMachineStyle: GachaMachineStyle = styleOverride ?? activeMachine.cabinetStyle;

  const wingMachines = useMemo(() => getMachinesForWing(selectedWing), [selectedWing]);
  const hallStats = useMemo(() => getHallCollectionStats(profile), [profile]);
  const activeMachineStats = useMemo(
    () => getMachinePoolStats(profile, activeMachine.id),
    [profile, activeMachine.id]
  );

  const machineBranding = useMemo(
    () => ({
      titleEn: activeMachine.nameEn,
      titleJa: activeMachine.shortJa,
      costGold: activeMachine.costGold,
      accentHex: activeMachine.accentHex,
    }),
    [activeMachine.nameEn, activeMachine.shortJa, activeMachine.costGold, activeMachine.accentHex]
  );

  const activeWingMeta = useMemo(
    () => GACHA_WINGS.find((w) => w.id === selectedWing) ?? GACHA_WINGS[0],
    [selectedWing]
  );

  const stageWingMachines = useMemo<GachaHallMachineSlot[]>(
    () =>
      wingMachines.map((m) => {
        const stats = getMachinePoolStats(profile, m.id);
        return {
          id: m.id,
          style: m.id === activeMachine.id ? effectiveMachineStyle : m.cabinetStyle,
          titleEn: m.shortEn,
          titleJa: m.shortJa,
          costGold: m.costGold,
          accentHex: m.accentHex,
          isComplete: stats.isComplete,
        };
      }),
    [wingMachines, profile, activeMachine.id, effectiveMachineStyle]
  );

  const activeWingIndex = Math.max(
    0,
    wingMachines.findIndex((m) => m.id === activeMachine.id)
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

  const lockerGarageItems = useMemo(() => {
    if (garageFilter === 'body') {
      return [CHOROQ_STARTER_BODY, ...ALL_REWARDS.filter((r) => r.type === 'kart_body')];
    }
    if (garageFilter === 'paint') {
      return [starterPaintItem, ...ALL_REWARDS.filter((r) => r.type === 'kart_paint')];
    }
    if (garageFilter === 'plate') {
      return [STARTER_PLATE_ITEM, ...ALL_REWARDS.filter((r) => r.type === 'kart_plate')];
    }
    return [STARTER_RIM_ITEM, ...ALL_REWARDS.filter((r) => r.type === 'kart_rim')];
  }, [garageFilter, starterPaintItem]);

  const lockerAuraItems = useMemo(() => ALL_REWARDS.filter((r) => r.type === 'aura'), []);
  const lockerTitleItems = useMemo(() => ALL_REWARDS.filter((r) => r.type === 'title'), []);

  if (!isOpen) return null;

  const isGachaBusy =
    gachaPhase === 'coin_inserting' ||
    gachaPhase === 'ready_to_crank' ||
    gachaPhase === 'dropping' ||
    gachaPhase === 'capsule_ready' ||
    gachaPhase === 'opening';

  const actualGold = profile.gold || 0;
  const currentGold = Math.max(0, actualGold + optimisticGoldDelta);
  const currentLevel = profile.level || 1;
  const equipped = profile.equipped || {};
  const equippedLoadout = equipped.kartLoadout || {};
  const activeBodyId = equippedLoadout.bodyId || STARTER_KART_BODY;
  const activePaintKey = `${equippedLoadout.paintId || equipped.kartTheme || STARTER_KART_PAINT_ID}:${equippedLoadout.finish || STARTER_KART_FINISH}`;
  const activePlateId = equippedLoadout.plateId || STARTER_KART_PLATE;
  const activeRimId = equippedLoadout.rimId || STARTER_KART_RIM;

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

  const handleSelectWing = (wingId: GachaWingId) => {
    if (isGachaBusy) return;
    playPop();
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
  };

  const handleSelectMachine = (machineId: string) => {
    if (isGachaBusy) return;
    playPop();
    const m = getMachineById(machineId);
    setSelectedWing(m.wingId);
    setSelectedMachineId(m.id);
    setStyleOverride(null);
    setGachaPhase('idle');
    setGachaResult(null);
    setGachaError(null);
    setCrankProgress(0);
  };

  const handleJumpToMachine = (machineId: string) => {
    if (isGachaBusy) return;
    playPop();
    const m = getMachineById(machineId);
    setSelectedWing(m.wingId);
    setSelectedMachineId(m.id);
    setStyleOverride(null);
    setMainTab('hall');
    setGaragePreview(null);
    setGachaPhase('idle');
    setGachaResult(null);
    setGachaError(null);
    setCrankProgress(0);
  };

  const handleEquip = async (slot: EquipProfileSlot, itemId: string | null) => {
    soundEffects.playTick();
    setGaragePreview(null);
    const res = await equipProfileItem(
      profile.schoolId,
      profile.classId,
      profile.attendanceNumber,
      slot,
      itemId
    );
    if (res.success && res.profile) {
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

    const res = await spinMachineGacha(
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
    [CHOROQ_STARTER_BODY, ...ALL_REWARDS.filter((r) => r.type === 'kart_body')].find(
      (r) => r.payload === activeBodyId
    ) || CHOROQ_STARTER_BODY;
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-3 bg-black/80 backdrop-blur-md animate-in fade-in duration-200 pointer-events-auto"
      onClick={handleCloseModal}
    >
      <div
        className="w-full max-w-5xl max-h-[95dvh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 border-4 border-amber-400 dark:border-amber-500 shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100"
        style={{
          fontFamily:
            "'UD Digi Kyokasho NP-R', 'UD Digi Kyokasho NK-R', 'BIZ UDPGothic', 'Zen Maru Gothic', sans-serif",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-4 py-3 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-white flex items-center justify-between gap-3 shrink-0 shadow-md">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="p-1.5 rounded-2xl bg-white/20 backdrop-blur-md shrink-0 shadow-inner">
              <AvatarDisplay
                avatar={profile.avatar || '🐼'}
                frameId={equipped.frame}
                sizeClassName="w-9 h-9 sm:w-11 sm:h-11 text-2xl sm:text-3xl"
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-nowrap overflow-x-auto no-scrollbar">
                <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-amber-950/40 text-amber-200 border border-amber-300/40 whitespace-nowrap shrink-0">
                  {profile.classId} #{profile.attendanceNumber}
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-yellow-300 text-slate-950 shadow-xs flex items-center gap-1 whitespace-nowrap shrink-0">
                  <Coins size={12} className="text-amber-800" />
                  <span>{currentGold.toLocaleString()} Gold</span>
                </span>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-white/20 text-white border border-white/30 whitespace-nowrap shrink-0">
                  ⭐️ Lv.{currentLevel}
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-black bg-purple-950/50 text-purple-100 border border-white/25 whitespace-nowrap shrink-0">
                  <Trophy size={11} />
                  <span>
                    {hallStats.owned}/{hallStats.total} ({hallStats.pct}%)
                  </span>
                </span>
              </div>

              <div className="flex items-center gap-2 mt-0.5 min-w-0">
                <h2 className="text-lg sm:text-xl font-black tracking-tight truncate">
                  {profile.nickname}
                </h2>
                {equipped.title && (
                  <span className="px-2 py-0.5 rounded-lg bg-white/25 text-white font-black text-[11px] shrink-0 whitespace-nowrap border border-white/20">
                    {equipped.title}
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCloseModal}
            className="w-9 h-9 rounded-2xl bg-white/20 hover:bg-white/30 text-white flex items-center justify-center transition-colors active:scale-95 cursor-pointer shrink-0"
            title={t('Close', 'とじる')}
          >
            <X size={20} />
          </button>
        </div>

        {/* Feedback Toast */}
        {feedbackNotice && (
          <div className="bg-emerald-600 text-white px-4 py-1.5 text-center text-xs font-black animate-in fade-in slide-in-from-top-1 shrink-0">
            {feedbackNotice}
          </div>
        )}

        {/* Zero-Shift Primary Mode Tabs: Gachapon Hall vs My Locker & Garage */}
        <div className="grid grid-cols-2 gap-1.5 px-3 pt-2 pb-1.5 bg-slate-100 dark:bg-slate-950/80 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => {
              playPop();
              setMainTab('hall');
            }}
            className={`h-10 rounded-xl font-black text-xs sm:text-sm flex items-center justify-center gap-2 whitespace-nowrap transition-all cursor-pointer ${
              mainTab === 'hall'
                ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-md'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <span>🎰</span>
            <span>{t('Gachapon Hall (21 Machines)', 'ガチャポン横丁 (21台)')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playPop();
              flushPendingGacha();
              setGachaPhase('idle');
              setMainTab('locker');
            }}
            className={`h-10 rounded-xl font-black text-xs sm:text-sm flex items-center justify-center gap-2 whitespace-nowrap transition-all cursor-pointer ${
              mainTab === 'locker'
                ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <span>🎒</span>
            <span>{t('My Locker & Garage', 'マイロッカー・ガレージ')}</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-2.5 sm:p-3.5 space-y-2.5 min-h-0">
          {/* ============================================================== */}
          {/* TAB 1: GACHAPON HALL (5 Wings × 21 Themed 3D Machines)         */}
          {/* ============================================================== */}
          {mainTab === 'hall' && (
            <div className="space-y-2.5">
              {/* Wing Selector Bar (5 Equal Columns, Zero-Shift) */}
              <div className="grid grid-cols-5 gap-1.5">
                {GACHA_WINGS.map((wing) => {
                  const isActive = selectedWing === wing.id;
                  return (
                    <button
                      key={wing.id}
                      type="button"
                      disabled={isGachaBusy}
                      onClick={() => handleSelectWing(wing.id)}
                      className={`h-9 px-1.5 rounded-xl font-black text-[11px] sm:text-xs flex items-center justify-center gap-1 whitespace-nowrap truncate transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                        isActive
                          ? `bg-gradient-to-r ${wing.accentBg} text-white shadow-sm ring-2 ring-white/40`
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      <span className="shrink-0">{wing.icon}</span>
                      <span className="truncate">{language === 'ja' ? wing.nameJa : wing.nameEn}</span>
                    </button>
                  );
                })}
              </div>

              {/* Machine Selector Pills for Selected Wing */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {wingMachines.map((m) => {
                  const stats = getMachinePoolStats(profile, m.id);
                  const isSelected = m.id === activeMachine.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      disabled={isGachaBusy}
                      onClick={() => handleSelectMachine(m.id)}
                      className={`px-3 py-1.5 rounded-xl border-2 text-xs font-black flex items-center gap-2 whitespace-nowrap shrink-0 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                        isSelected
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 border-amber-400 shadow-md scale-[1.02]'
                          : 'bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-purple-400'
                      }`}
                    >
                      <span>{m.icon}</span>
                      <span>{language === 'ja' ? m.shortJa : m.shortEn}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${
                          stats.isComplete
                            ? 'bg-emerald-500 text-white'
                            : isSelected
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {stats.isComplete ? '✓ FULL' : `${m.costGold}G`}
                      </span>
                      <span className="text-[10px] opacity-75">
                        {stats.owned}/{stats.total}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* 2-Column Landscape 3D Machine Studio */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
                {/* Left Column: Dynamic Branded 3D Stage */}
                <div className="md:col-span-7 relative h-[300px] sm:h-[340px] md:h-[378px] rounded-3xl overflow-hidden border-3 border-purple-300 dark:border-purple-700 bg-[radial-gradient(circle_at_50%_40%,#fef3c7_0%,#e0e7ff_48%,#c7d2fe_100%)] dark:bg-[radial-gradient(circle_at_50%_38%,#312e81_0%,#1e1b4b_52%,#0f172a_100%)] shadow-inner">
                  {/* Top-Left Modern / Retro Override Toggle */}
                  <div className="absolute top-2.5 left-2.5 z-20 grid grid-cols-2 rounded-2xl p-1 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border border-slate-200 dark:border-slate-700 shadow-md">
                    <button
                      type="button"
                      disabled={isGachaBusy}
                      onClick={() => {
                        playPop();
                        setStyleOverride('modern');
                      }}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-black whitespace-nowrap transition-all cursor-pointer disabled:opacity-60 ${
                        effectiveMachineStyle === 'modern'
                          ? 'bg-rose-500 text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {t('Modern', 'モダン')}
                    </button>
                    <button
                      type="button"
                      disabled={isGachaBusy}
                      onClick={() => {
                        playPop();
                        setStyleOverride('retro');
                      }}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-black whitespace-nowrap transition-all cursor-pointer disabled:opacity-60 ${
                        effectiveMachineStyle === 'retro'
                          ? 'bg-red-800 text-amber-100 shadow-sm'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {t('Retro', 'レトロ')}
                    </button>
                  </div>

                  {/* Top-Right Price / Stock Pill */}
                  <div className="absolute top-2.5 right-2.5 z-20 pointer-events-none px-2.5 py-1 rounded-full bg-slate-900/80 text-yellow-300 backdrop-blur-md text-[11px] font-black whitespace-nowrap shadow">
                    {activeMachine.icon} {activeMachine.costGold}G • {activeMachineStats.owned}/{activeMachineStats.total}
                  </div>

                  <Gacha3DErrorBoundary
                    errorLabel={t(
                      '3D Gacha failed to load. You can still spin below!',
                      '3Dガチャの読み込みに失敗しました。下のボタンで回せるよ！'
                    )}
                    onRetryLabel={t('Reload 3D Stage', 'もういちど読み込む')}
                    onError={() => {
                      setIs3DFailed(true);
                      if (pendingGachaRef.current) {
                        const pending = pendingGachaRef.current;
                        pendingGachaRef.current = null;
                        setOptimisticGoldDelta(0);
                        setGachaResult({
                          wonReward: pending.wonReward,
                          bonusXp: pending.bonusXp,
                          machineCompleted: pending.machineCompleted,
                        });
                        setGachaPhase('opened');
                        onProfileUpdated(pending.profile);
                      } else if (gachaPhase === 'coin_inserting') {
                        setGachaPhase('idle');
                      }
                    }}
                    onRetry={() => setIs3DFailed(false)}
                  >
                    <Suspense
                      fallback={
                        <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-purple-900 dark:text-purple-200">
                          <RotateCw className="animate-spin" size={28} />
                          <span className="text-xs font-black">
                            {t('Loading 3D Gacha...', '3Dガチャを準備中...')}
                          </span>
                        </div>
                      }
                    >
                      <ThreeGachaStage
                        machineStyle={effectiveMachineStyle}
                        machineKey={activeMachine.id}
                        machineBranding={machineBranding}
                        wingId={selectedWing}
                        wingTitleEn={activeWingMeta.nameEn}
                        wingTitleJa={activeWingMeta.nameJa}
                        wingAccentHex={activeMachine.accentHex}
                        wingMachines={stageWingMachines}
                        onSelectMachine={handleSelectMachine}
                        phase={gachaPhase}
                        wonCategory={wonCategory}
                        wonCapsuleStyle={wonCapsuleStyle}
                        wonReward={activeRewardForStage}
                        equippedBodyId={activeBodyId}
                        bonusXp={gachaResult?.bonusXp ?? pendingGachaRef.current?.bonusXp}
                        canAfford={canAffordActive}
                        autoCrankSignal={autoCrankSignal}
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

                  {/* Left / Right Aisle Rail Glide Buttons */}
                  {wingMachines.length > 1 && gachaPhase === 'idle' && (
                    <>
                      <button
                        type="button"
                        disabled={isGachaBusy || activeWingIndex <= 0}
                        onClick={() => {
                          if (activeWingIndex > 0) {
                            handleSelectMachine(wingMachines[activeWingIndex - 1].id);
                          }
                        }}
                        aria-label={t('Previous machine', 'まえの台へ')}
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white/85 dark:bg-slate-900/85 border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-white shadow-lg backdrop-blur-md flex items-center justify-center transition-all hover:scale-105 active:scale-95 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                      >
                        <ChevronLeft size={20} />
                      </button>
                      <button
                        type="button"
                        disabled={isGachaBusy || activeWingIndex >= wingMachines.length - 1}
                        onClick={() => {
                          if (activeWingIndex < wingMachines.length - 1) {
                            handleSelectMachine(wingMachines[activeWingIndex + 1].id);
                          }
                        }}
                        aria-label={t('Next machine', 'つぎの台へ')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-white/85 dark:bg-slate-900/85 border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-white shadow-lg backdrop-blur-md flex items-center justify-center transition-all hover:scale-105 active:scale-95 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                      >
                        <ChevronRight size={20} />
                      </button>
                    </>
                  )}

                  {/* Bottom Hint Pill */}
                  <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-3.5 py-1 rounded-full bg-slate-900/80 text-white backdrop-blur-md text-[11px] font-black whitespace-nowrap shadow-lg">
                    {gachaPhase === 'idle' &&
                      t(
                        'Tap ◀▶ or neighbor • Tap dome • Spin below',
                        '◀▶で移動 • ドームをタップ • ボタンで回そう'
                      )}
                    {gachaPhase === 'coin_inserting' &&
                      t(`Inserting ${activeMachine.costGold} Gold...`, `${activeMachine.costGold} Gold 投入中...`)}
                    {gachaPhase === 'ready_to_crank' &&
                      t(`↻ Drag crank clockwise (${Math.round(crankProgress * 100)}%)`, `↻ ハンドルを時計回りに回そう (${Math.round(crankProgress * 100)}%)`)}
                    {gachaPhase === 'dropping' &&
                      t('Here comes your capsule!', 'カプセルが出てくるよ！')}
                    {gachaPhase === 'capsule_ready' &&
                      t('👆 Tap the capsule to open!', '👆 カプセルをタップして開けよう！')}
                    {gachaPhase === 'opening' &&
                      t('Opening...', 'オープン！')}
                    {gachaPhase === 'opened' &&
                      t('✨ Unlocked! Spin again or pick another machine.', '✨ ゲット！もう1回 or べつの台をえらぼう。')}
                  </div>
                </div>

                {/* Right Column: Machine Info, 3-Step / Reveal Card, Action Button */}
                <div className="md:col-span-5 flex flex-col justify-between gap-2.5">
                  {/* Active Machine Summary Card */}
                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border-2 border-slate-200 dark:border-slate-700 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-base font-black text-slate-900 dark:text-white truncate">
                          {activeMachine.icon}{' '}
                          {language === 'ja' ? activeMachine.nameJa : activeMachine.nameEn}
                        </h3>
                        <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">
                          {activeMachineStats.isComplete
                            ? t('100% Complete! Spinning awards +300 Master XP.', 'コンプリート！回すと +300 XP')
                            : t('Zero duplicates — always unlocks a new item!', 'ダブりなし！未所持アイテムが必ず当たる！')}
                        </p>
                      </div>
                      <span className="shrink-0 px-2.5 py-1 rounded-xl bg-purple-600 text-white text-xs font-black whitespace-nowrap">
                        {activeMachineStats.owned}/{activeMachineStats.total}
                      </span>
                    </div>

                    <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-900 overflow-hidden">
                      <div
                        className={`h-full bg-gradient-to-r ${activeMachine.accentBg} transition-all duration-500`}
                        style={{
                          width: `${
                            activeMachineStats.total > 0
                              ? Math.round((activeMachineStats.owned / activeMachineStats.total) * 100)
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                  </div>

                  {gachaError && (
                    <div className="px-3 py-2 rounded-xl bg-rose-100 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200 text-xs font-black">
                      {gachaError}
                    </div>
                  )}

                  {/* Center Card: Reveal OR 3-Step Guide */}
                  <div className="flex-1 flex flex-col justify-center">
                    {gachaPhase === 'opened' && gachaResult ? (
                      <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800 border-3 border-purple-400 dark:border-purple-500 shadow-lg text-center space-y-1.5 animate-in zoom-in-95 duration-200">
                        {gachaResult.wonReward ? (
                          (() => {
                            const r = gachaResult.wonReward;
                            const rarity = getRarityBadgeMeta(r.rarity);
                            return (
                              <>
                                <div className="flex items-center justify-center gap-1.5 flex-wrap">
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 text-[10px] font-black uppercase">
                                    <Gift size={12} />
                                    <span>{t('NEW UNLOCK!', '新アイテム獲得！')}</span>
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${rarity.className}`}
                                  >
                                    {language === 'ja' ? rarity.labelJa : rarity.labelEn}
                                  </span>
                                </div>

                                {gachaResult.machineCompleted && (
                                  <div className="px-2.5 py-0.5 rounded-full bg-amber-300 text-amber-950 text-[11px] font-black inline-block">
                                    🏆 {t('MACHINE COMPLETE!', 'この台をコンプリート！')}
                                  </div>
                                )}

                                <div className="text-4xl leading-none py-1">{r.icon}</div>

                                <strong className="text-base sm:text-lg font-black text-slate-900 dark:text-white block leading-tight">
                                  {language === 'ja' ? r.nameJa : r.nameEn}
                                </strong>

                                {r.type === 'flag' && (
                                  <span className="text-xs font-black text-indigo-600 dark:text-indigo-300 block">
                                    {r.nameEn} • {r.nameJa}
                                  </span>
                                )}

                                {r.type === 'kart_paint' && r.finish && (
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
                                    {language === 'ja' ? r.descriptionJa : r.descriptionEn}
                                  </p>
                                )}

                                <div className="pt-1 flex items-center justify-center">
                                  {r.type === 'avatar' || r.type === 'flag' ? (
                                    profile.avatar === r.payload ? (
                                      <span className="px-3 py-1 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-xs font-black inline-flex items-center gap-1">
                                        <Check size={13} />
                                        <span>{t('Using Icon!', '使用中！')}</span>
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => handleEquip('avatar', r.payload)}
                                        className="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-white text-xs font-black shadow-md active:scale-95 transition-all cursor-pointer"
                                      >
                                        {t('Use Icon!', 'このアイコンにする！')}
                                      </button>
                                    )
                                  ) : (
                                    <span className="px-3 py-1 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-xs font-black inline-flex items-center gap-1">
                                      <Check size={13} />
                                      <span>{t('Auto-Equipped!', '自動そうび完了！')}</span>
                                    </span>
                                  )}
                                </div>
                              </>
                            );
                          })()
                        ) : (
                          <>
                            <span className="text-xs font-black text-amber-600 dark:text-amber-400 uppercase tracking-widest block">
                              {t('MACHINE MASTER!', 'コンプリートボーナス！')}
                            </span>
                            <div className="text-4xl py-1">⭐️</div>
                            <strong className="text-xl font-black text-slate-900 dark:text-white block">
                              +{gachaResult.bonusXp ?? 300} Master XP!
                            </strong>
                          </>
                        )}
                      </div>
                    ) : (
                      <div className="p-3.5 rounded-2xl bg-purple-50/70 dark:bg-slate-800/70 border-2 border-dashed border-purple-300 dark:border-purple-700 space-y-2.5">
                        <div className="grid grid-cols-3 gap-1.5 text-center">
                          {[
                            {
                              step: 1,
                              label: t('Coin', 'コイン'),
                              active: gachaPhase === 'idle' || gachaPhase === 'coin_inserting',
                              done:
                                gachaPhase === 'ready_to_crank' ||
                                gachaPhase === 'dropping' ||
                                gachaPhase === 'capsule_ready' ||
                                gachaPhase === 'opening',
                            },
                            {
                              step: 2,
                              label: t('Crank', 'まわす'),
                              active: gachaPhase === 'ready_to_crank' || gachaPhase === 'dropping',
                              done: gachaPhase === 'capsule_ready' || gachaPhase === 'opening',
                            },
                            {
                              step: 3,
                              label: t('Open', 'あける'),
                              active: gachaPhase === 'capsule_ready' || gachaPhase === 'opening',
                              done: false,
                            },
                          ].map((s) => (
                            <div
                              key={s.step}
                              className={`py-1.5 px-1 rounded-xl border text-[11px] font-black transition-all ${
                                s.done
                                  ? 'bg-emerald-100 dark:bg-emerald-950 border-emerald-400 text-emerald-700 dark:text-emerald-300'
                                  : s.active
                                  ? 'bg-purple-600 border-purple-500 text-white shadow-sm'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-400'
                              }`}
                            >
                              {s.done ? '✓' : s.step}. {s.label}
                            </div>
                          ))}
                        </div>

                        {gachaPhase === 'ready_to_crank' && (
                          <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-900 overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-amber-400 to-rose-500 transition-all duration-100"
                              style={{ width: `${Math.round(crankProgress * 100)}%` }}
                            />
                          </div>
                        )}

                        <p className="text-xs font-black text-center text-slate-700 dark:text-slate-200 leading-relaxed">
                          {gachaPhase === 'idle' && (
                            <>
                              {activeMachine.id === 'garage_paints'
                                ? t(
                                    'Silver = Metallic • Rainbow = Pearlescent! Pull a new livery finish!',
                                    '銀カプセル=メタリック・虹カプセル=パール塗装が当たるよ！'
                                  )
                                : activeMachine.isWildcardAllPool
                                ? t(
                                    `Retro Dome pulls ANY unowned item from the entire Hall for ${activeMachine.costGold}G!`,
                                    `レトロドームは全アイテムからランダムで1つ当たる特別台！`
                                  )
                                : t(
                                    `Insert ${activeMachine.costGold} Gold to pull from ${activeMachine.nameEn}!`,
                                    `${activeMachine.costGold} Gold を入れて「${activeMachine.nameJa}」を回そう！`
                                  )}
                            </>
                          )}
                          {gachaPhase === 'coin_inserting' &&
                            t('Clink! Gold coin going in...', 'チャリン！コインが入っています...')}
                          {gachaPhase === 'ready_to_crank' &&
                            t(
                              'Grab and turn the 3D crank clockwise — or press the button below!',
                              '3Dハンドルを時計回りに回すか、下のボタンを押してね！'
                            )}
                          {gachaPhase === 'dropping' &&
                            t('Thump! Capsule tumbling down the chute!', 'ゴトン！カプセルが落ちてきたよ！')}
                          {gachaPhase === 'capsule_ready' &&
                            t(
                              'Tap the capsule in the tray (or the button) to pop it open!',
                              'トレイのカプセルか下のボタンをタップして開けよう！'
                            )}
                          {gachaPhase === 'opening' &&
                            t('Pop! Revealing your treasure...', 'パカッ！中身は何かな？')}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Big Fixed-Height Primary Action Button */}
                  <button
                    type="button"
                    disabled={
                      gachaPhase === 'coin_inserting' ||
                      gachaPhase === 'dropping' ||
                      gachaPhase === 'opening' ||
                      ((gachaPhase === 'idle' || gachaPhase === 'opened') && !canAffordActive)
                    }
                    onClick={() => {
                      if (gachaPhase === 'idle' || gachaPhase === 'opened') {
                        handleStartGachaCoin();
                      } else if (gachaPhase === 'ready_to_crank') {
                        setAutoCrankSignal((prev) => prev + 1);
                      } else if (gachaPhase === 'capsule_ready') {
                        handleCapsuleTap();
                      }
                    }}
                    className={`w-full h-13 rounded-2xl font-black text-base shadow-xl active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap disabled:active:scale-100 disabled:cursor-not-allowed ${
                      gachaPhase === 'ready_to_crank'
                        ? 'bg-gradient-to-r from-rose-500 via-orange-500 to-amber-500 hover:brightness-105 text-white shadow-rose-500/30'
                        : gachaPhase === 'capsule_ready'
                        ? 'bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 hover:brightness-105 text-white shadow-emerald-500/30 animate-pulse'
                        : (gachaPhase === 'idle' || gachaPhase === 'opened') && canAffordActive
                        ? 'bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-700 hover:from-purple-500 hover:to-indigo-500 text-white shadow-purple-500/25'
                        : 'bg-slate-300 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {gachaPhase === 'idle' &&
                      (canAffordActive ? (
                        <span>
                          {activeMachineStats.isComplete
                            ? t(`Master XP (${activeMachine.costGold}G 🪙)`, `ボーナスXP (${activeMachine.costGold}G 🪙)`)
                            : t(`Insert ${activeMachine.costGold} Gold 🪙`, `${activeMachine.costGold} Gold を入れる 🪙`)}
                        </span>
                      ) : (
                        <span>
                          {t(
                            `Need ${activeMachine.costGold - actualGold} More Gold`,
                            `あと ${activeMachine.costGold - actualGold} Gold 必要`
                          )}
                        </span>
                      ))}
                    {gachaPhase === 'opened' &&
                      (canAffordActive ? (
                        <span>
                          {t(
                            `Spin Again (${activeMachine.costGold}G 🪙)`,
                            `もう1回 (${activeMachine.costGold}G 🪙)`
                          )}
                        </span>
                      ) : (
                        <span>{t('Not Enough Gold', 'Gold不足')}</span>
                      ))}
                    {gachaPhase === 'coin_inserting' && (
                      <span>{t('Inserting Coin...', 'コイン投入中...')}</span>
                    )}
                    {gachaPhase === 'ready_to_crank' && (
                      <>
                        <RotateCw size={18} />
                        <span>{t('Turn Crank!', 'ハンドルを回す！')}</span>
                      </>
                    )}
                    {gachaPhase === 'dropping' && (
                      <span>{t('Dropping Capsule...', 'カプセル落下中...')}</span>
                    )}
                    {gachaPhase === 'capsule_ready' && (
                      <>
                        <Sparkles size={18} />
                        <span>{t('Open Capsule!', 'カプセルを開ける！')}</span>
                      </>
                    )}
                    {gachaPhase === 'opening' && (
                      <span>{t('Opening...', 'オープン中...')}</span>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 2: MY LOCKER & GARAGE (Pokédex-Style Collection & Equip)   */}
          {/* ============================================================== */}
          {mainTab === 'locker' && (
            <div className="space-y-3">
              {/* Sub-tab Switcher */}
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { id: 'garage' as const, icon: '🚗', en: 'Choro-Q Garage', ja: 'チョロQガレージ' },
                  { id: 'avatars' as const, icon: '🎭', en: 'Avatars & Flags', ja: 'アイコン・国旗' },
                  { id: 'auras' as const, icon: '✨', en: 'Auras', ja: 'オーラ' },
                  { id: 'titles' as const, icon: '🏷️', en: 'Titles', ja: '称号' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      playPop();
                      setLockerTab(tab.id);
                      if (tab.id !== 'garage') setGaragePreview(null);
                    }}
                    className={`h-9 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
                      lockerTab === tab.id
                        ? 'bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 shadow-sm'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <span>{tab.icon}</span>
                    <span className="truncate">{language === 'ja' ? tab.ja : tab.en}</span>
                  </button>
                ))}
              </div>

              {/* CHORO-Q GARAGE (2-Column Landscape Studio) */}
              {lockerTab === 'garage' && (() => {
                const previewBodyId = garagePreview?.bodyId || activeBodyId;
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
                    {/* Left Wing: Live 3D Turntable + 4-Slot Loadout Pills */}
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
                            <ChoroQGaragePreview3D
                              bodyId={previewBodyId}
                              paintId={previewPaintId || 'RED_COMET'}
                              finish={previewFinish}
                              plateId={previewPlateId}
                              rimId={previewRimId}
                              number={profile.attendanceNumber > 0 ? profile.attendanceNumber : 1}
                              classLabel={classLabel}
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

                      {/* Equipped 4-Slot Loadout Summary Bar */}
                      <div className="grid grid-cols-2 gap-1.5 p-2 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white border border-amber-400/40">
                        {[
                          { slot: 'body' as const, label: t('Body', 'ボディ'), item: activeBodyItem },
                          { slot: 'paint' as const, label: t('Paint', 'ペイント'), item: activePaintItem },
                          { slot: 'plate' as const, label: t('Plate', 'プレート'), item: activePlateItem },
                          { slot: 'rim' as const, label: t('Rims', 'ホイール'), item: activeRimItem },
                        ].map((s) => (
                          <button
                            key={s.slot}
                            type="button"
                            onClick={() => setGarageFilter(s.slot)}
                            className={`p-1.5 rounded-xl text-left border transition-all cursor-pointer flex items-center gap-1.5 min-w-0 ${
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
                      <div className="grid grid-cols-4 gap-1.5">
                        {[
                          { slot: 'body' as const, label: t('Bodies', 'ボディ') },
                          { slot: 'paint' as const, label: t('Paints', 'ペイント') },
                          { slot: 'plate' as const, label: t('Plates', 'プレート') },
                          { slot: 'rim' as const, label: t('Rims', 'ホイール') },
                        ].map((f) => (
                          <button
                            key={f.slot}
                            type="button"
                            onClick={() => {
                              playPop();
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

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[340px] overflow-y-auto pr-0.5">
                        {lockerGarageItems.map((item) => {
                          const owned =
                            item.payload === STARTER_KART_BODY ||
                            item.payload === STARTER_KART_PAINT_KEY ||
                            item.payload === STARTER_KART_PLATE ||
                            item.payload === STARTER_KART_RIM ||
                            isRewardOwned(profile, item);
                          const isEquipped =
                            (item.type === 'kart_body' && activeBodyId === item.payload) ||
                            (item.type === 'kart_paint' && activePaintKey === item.payload) ||
                            (item.type === 'kart_plate' && activePlateId === item.payload) ||
                            (item.type === 'kart_rim' && activeRimId === item.payload);
                          const isPreviewed =
                            Boolean(garagePreview) &&
                            ((item.type === 'kart_body' && garagePreview?.bodyId === item.payload) ||
                              (item.type === 'kart_paint' && garagePreview?.paintKey === item.payload) ||
                              (item.type === 'kart_plate' && garagePreview?.plateId === item.payload) ||
                              (item.type === 'kart_rim' && garagePreview?.rimId === item.payload));
                          const equipSlot: EquipProfileSlot =
                            item.type === 'kart_body'
                              ? 'kartBody'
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
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950/70 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold hidden sm:inline">
            {t(
              `Collection: ${hallStats.owned}/${hallStats.total} unlocked across ${GACHA_MACHINES.length} Gachapon machines!`,
              `コレクション: 全${GACHA_MACHINES.length}台のうち ${hallStats.owned}/${hallStats.total} 個ゲット！`
            )}
          </span>
          <button
            type="button"
            onClick={handleCloseModal}
            className="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-black text-xs sm:text-sm shadow-md transition-all active:scale-95 cursor-pointer ml-auto"
          >
            {t('Close', 'とじる')}
          </button>
        </div>
      </div>
    </div>
  );
};
