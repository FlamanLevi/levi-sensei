import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { StudentProfile } from '@/types/roster';
import { 
  SHOP_ITEMS, 
  ShopItem, 
  ShopItemCategory, 
  STARTER_KART_THEMES,
} from '@/services/shopCatalog';
import { KART_THEMES, KartThemeId } from '@/games/suzuka_grand_prix/kartPresets';
import { 
  purchaseShopItem, 
  equipProfileItem, 
  spinLuckyGacha 
} from '@/services/studentProfile';
import { soundEffects } from '@/services/soundEffects';
import { useLanguage } from '@/context/LanguageContext';
import { useAudio } from '@/context/AudioContext';
import { AvatarDisplay } from '@/components/common/AvatarDisplay';
import type { GachaPhase } from './gacha/ThreeGachaStage';
import type { GachaCapsuleCategory, GachaMachineStyle } from './gacha/gachaMachineBuilder';
import { GACHA_CAPSULE_PALETTES } from './gacha/gachaMachineBuilder';
import { 
  Sparkles, 
  Check, 
  Coins, 
  X, 
  RotateCw,
  Gift,
} from 'lucide-react';

const ThreeGachaStage = React.lazy(() =>
  import('./gacha/ThreeGachaStage').then((m) => ({ default: m.ThreeGachaStage }))
);

interface GachaErrorBoundaryState {
  hasError: boolean;
}

class Gacha3DErrorBoundary extends React.Component<
  { children: React.ReactNode; onRetryLabel: string; errorLabel: string },
  GachaErrorBoundaryState
> {
  state: GachaErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): GachaErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error('[Gacha3DErrorBoundary]', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center gap-3 p-6 text-center text-slate-700 dark:text-slate-200">
          <span className="text-5xl">🎰</span>
          <p className="text-sm font-black">{this.props.errorLabel}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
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

const GACHA_STYLE_STORAGE_KEY = 'levi_gacha_machine_style';
const GACHA_COST = 100;

interface PendingGachaResult {
  wonItem?: ShopItem;
  bonusXp?: number;
  profile: StudentProfile;
}

interface EigoShopModalProps {
  isOpen: boolean;
  profile: StudentProfile;
  onClose: () => void;
  onProfileUpdated: (updated: StudentProfile) => void;
}

function readInitialGachaStyle(): GachaMachineStyle {
  try {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem(GACHA_STYLE_STORAGE_KEY) : null;
    if (saved === 'retro' || saved === 'modern') return saved;
  } catch {}
  return 'modern';
}

export const EigoShopModal: React.FC<EigoShopModalProps> = ({
  isOpen,
  profile,
  onClose,
  onProfileUpdated
}) => {
  const { t, language } = useLanguage();
  const { playPop } = useAudio();
  const [activeTab, setActiveTab] = useState<ShopItemCategory | 'gacha'>('aura');
  const [purchasingId, setPurchasingId] = useState<string | null>(null);
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);

  // 3D Gachapon Machine state
  const [machineStyle, setMachineStyle] = useState<GachaMachineStyle>(readInitialGachaStyle);
  const [gachaPhase, setGachaPhase] = useState<GachaPhase>('idle');
  const [crankProgress, setCrankProgress] = useState<number>(0);
  const [autoCrankSignal, setAutoCrankSignal] = useState<number>(0);
  const [optimisticGoldDelta, setOptimisticGoldDelta] = useState<number>(0);
  const [gachaResult, setGachaResult] = useState<{ wonItem?: ShopItem; bonusXp?: number } | null>(null);
  const [gachaError, setGachaError] = useState<string | null>(null);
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

  // Flush any persisted reward if modal closes mid-animation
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

  if (!isOpen) return null;

  const isGachaBusy =
    gachaPhase === 'coin_inserting' ||
    gachaPhase === 'ready_to_crank' ||
    gachaPhase === 'dropping' ||
    gachaPhase === 'capsule_ready' ||
    gachaPhase === 'opening';

  const currentGold = Math.max(0, (profile.gold || 0) + optimisticGoldDelta);
  const actualGold = profile.gold || 0;
  const currentLevel = profile.level || 1;
  const inventory = profile.inventory || {};
  const equipped = profile.equipped || {};

  const ownedFrames = new Set(inventory.frames || []);
  const ownedAvatars = new Set(inventory.unlockedAvatars || []);
  const ownedKarts = new Set([...STARTER_KART_THEMES, ...(inventory.kartThemes || [])]);
  const ownedTitles = new Set(inventory.titles || []);

  // Total collection progress across all shop items
  const totalShopItems = SHOP_ITEMS.length;
  const unlockedShopCount = SHOP_ITEMS.filter((item) => {
    if (item.category === 'aura') return ownedFrames.has(item.id);
    if (item.category === 'avatar') return ownedAvatars.has(item.extraPayload || item.icon);
    if (item.category === 'kart') return ownedKarts.has(item.extraPayload || item.id);
    if (item.category === 'title') return ownedTitles.has(item.extraPayload || item.jaName);
    return false;
  }).length;
  const collectionPct = totalShopItems > 0 ? Math.round((unlockedShopCount / totalShopItems) * 100) : 0;

  const itemsInTab = SHOP_ITEMS.filter((i) => i.category === activeTab);

  const wonCategory: GachaCapsuleCategory =
    gachaResult?.wonItem?.category ?? (pendingGachaRef.current?.wonItem?.category ?? 'master');

  const handleCloseModal = () => {
    playPop();
    flushPendingGacha();
    setGachaPhase('idle');
    setCrankProgress(0);
    onClose();
  };

  const handleTabSwitch = (nextTab: ShopItemCategory | 'gacha') => {
    playPop();
    if (activeTab === 'gacha' && nextTab !== 'gacha') {
      flushPendingGacha();
      setGachaPhase('idle');
      setCrankProgress(0);
    }
    setActiveTab(nextTab);
  };

  const handleChangeMachineStyle = (next: GachaMachineStyle) => {
    if (isGachaBusy) return;
    playPop();
    setMachineStyle(next);
    try {
      window.localStorage.setItem(GACHA_STYLE_STORAGE_KEY, next);
    } catch {}
  };

  const handlePurchase = async (item: ShopItem) => {
    if (actualGold < item.price || currentLevel < item.requiredLevel) {
      soundEffects.playIncorrect();
      return;
    }

    setPurchasingId(item.id);
    soundEffects.playTick();

    const res = await purchaseShopItem(
      profile.schoolId,
      profile.classId,
      profile.attendanceNumber,
      item.id
    );

    setPurchasingId(null);
    if (res.success && res.profile) {
      soundEffects.playFanfare();
      confetti({ particleCount: 70, spread: 80, origin: { y: 0.6 } });
      onProfileUpdated(res.profile);
      setFeedbackNotice(
        language === 'ja'
          ? `🎉「${item.jaName}」を手に入れました！`
          : `🎉 Unlocked "${item.name}"!`
      );
      setTimeout(() => setFeedbackNotice(null), 3500);
    } else {
      soundEffects.playIncorrect();
    }
  };

  const handleEquip = async (slot: 'frame' | 'title' | 'kartTheme' | 'avatar', itemId: string | null) => {
    soundEffects.playTick();
    const res = await equipProfileItem(
      profile.schoolId,
      profile.classId,
      profile.attendanceNumber,
      slot,
      itemId
    );

    if (res.success && res.profile) {
      onProfileUpdated(res.profile);
      setFeedbackNotice(
        language === 'ja'
          ? itemId ? 'そうびを変更しました！' : 'そうびを外しました'
          : itemId ? 'Equipped!' : 'Unequipped'
      );
      setTimeout(() => setFeedbackNotice(null), 2500);
    }
  };

  const handleStartGachaCoin = async () => {
    if (actualGold < GACHA_COST || isGachaBusy) {
      soundEffects.playIncorrect();
      return;
    }

    setGachaError(null);
    setGachaResult(null);
    setCrankProgress(0);
    pendingGachaRef.current = null;
    coinAnimDoneRef.current = false;
    spinResolvedRef.current = false;
    setOptimisticGoldDelta(-GACHA_COST);
    setGachaPhase('coin_inserting');

    const res = await spinLuckyGacha(
      profile.schoolId,
      profile.classId,
      profile.attendanceNumber
    );

    if (res.success && res.profile) {
      pendingGachaRef.current = {
        wonItem: res.wonItem,
        bonusXp: res.bonusXp,
        profile: res.profile,
      };
      spinResolvedRef.current = true;
      if (coinAnimDoneRef.current) {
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
    confetti({ particleCount: 95, spread: 90, origin: { y: 0.52 } });
    if (pending) {
      setGachaResult({ wonItem: pending.wonItem, bonusXp: pending.bonusXp });
      pendingGachaRef.current = null;
      setOptimisticGoldDelta(0);
      onProfileUpdated(pending.profile);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200 pointer-events-auto"
      onClick={handleCloseModal}
    >
      <div 
        className="w-full max-w-5xl max-h-[94dvh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 border-4 border-amber-400 dark:border-amber-500 shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100"
        style={{ fontFamily: "'UD Digi Kyokasho NP-R', 'UD Digi Kyokasho NK-R', 'BIZ UDPGothic', 'Zen Maru Gothic', sans-serif" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="p-3.5 sm:p-4 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-white flex items-center justify-between gap-3 shrink-0 shadow-lg">
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            {/* Live Equipped Avatar Preview */}
            <div className="p-2 rounded-2xl bg-white/20 backdrop-blur-md shrink-0 shadow-inner">
              <AvatarDisplay 
                avatar={profile.avatar || '🐼'} 
                frameId={equipped.frame}
                sizeClassName="w-10 h-10 sm:w-12 sm:h-12 text-3xl sm:text-4xl"
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-nowrap overflow-x-auto no-scrollbar">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-950/40 text-amber-200 border border-amber-300/40 whitespace-nowrap shrink-0">
                  {profile.classId} #{profile.attendanceNumber}
                </span>
                <span className="px-3 py-0.5 rounded-full text-xs font-black bg-yellow-300 text-slate-950 shadow-xs flex items-center gap-1 whitespace-nowrap shrink-0">
                  <Coins size={13} className="text-amber-800" />
                  <span>{currentGold.toLocaleString()} Gold</span>
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-white/20 text-white border border-white/30 whitespace-nowrap shrink-0">
                  ⭐️ Lv. {currentLevel}
                </span>
              </div>

              <div className="flex items-center gap-2 mt-1 min-w-0">
                <h2 className="text-xl sm:text-2xl font-black tracking-tight truncate">
                  {profile.nickname}
                </h2>
                {equipped.title && (
                  <span className="px-2.5 py-0.5 rounded-lg bg-white/25 text-white font-black text-xs shrink-0 whitespace-nowrap border border-white/20">
                    {equipped.title}
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCloseModal}
            className="w-10 h-10 rounded-2xl bg-white/20 hover:bg-white/30 text-white flex items-center justify-center transition-colors active:scale-95 cursor-pointer shrink-0 ml-2"
          >
            <X size={22} />
          </button>
        </div>

        {/* Feedback Notice Toast */}
        {feedbackNotice && (
          <div className="bg-emerald-600 text-white px-4 py-2 text-center text-xs sm:text-sm font-black animate-in fade-in slide-in-from-top-1 shrink-0">
            {feedbackNotice}
          </div>
        )}

        {/* Tab Navigation */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3 sm:px-4 pt-2 shrink-0 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap">
            {/* Tab 1: Auras */}
            <button
              type="button"
              onClick={() => handleTabSwitch('aura')}
              className={`px-3 sm:px-4 py-2.5 font-black text-xs sm:text-sm rounded-t-2xl flex items-center gap-1.5 border-b-3 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'aura'
                  ? 'border-amber-500 text-amber-600 dark:text-amber-400 bg-white dark:bg-slate-900 shadow-xs'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Sparkles size={16} />
              <span>{t('Avatar Auras', 'オーラ・フレーム')}</span>
            </button>

            {/* Tab 2: Rare Avatars */}
            <button
              type="button"
              onClick={() => handleTabSwitch('avatar')}
              className={`px-3 sm:px-4 py-2.5 font-black text-xs sm:text-sm rounded-t-2xl flex items-center gap-1.5 border-b-3 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'avatar'
                  ? 'border-amber-500 text-amber-600 dark:text-amber-400 bg-white dark:bg-slate-900 shadow-xs'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <span>🎭</span>
              <span>{t('Rare Avatars', 'ひみつアバター')}</span>
            </button>

            {/* Tab 3: Kart Liveries */}
            <button
              type="button"
              onClick={() => handleTabSwitch('kart')}
              className={`px-3 sm:px-4 py-2.5 font-black text-xs sm:text-sm rounded-t-2xl flex items-center gap-1.5 border-b-3 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'kart'
                  ? 'border-amber-500 text-amber-600 dark:text-amber-400 bg-white dark:bg-slate-900 shadow-xs'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <span>🏎️</span>
              <span>{t('Grand Prix Karts', '鈴鹿カート')}</span>
            </button>

            {/* Tab 4: Titles */}
            <button
              type="button"
              onClick={() => handleTabSwitch('title')}
              className={`px-3 sm:px-4 py-2.5 font-black text-xs sm:text-sm rounded-t-2xl flex items-center gap-1.5 border-b-3 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'title'
                  ? 'border-amber-500 text-amber-600 dark:text-amber-400 bg-white dark:bg-slate-900 shadow-xs'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <span>🏷️</span>
              <span>{t('Titles', '称号')}</span>
            </button>

            {/* Tab 5: Lucky Gacha */}
            <button
              type="button"
              onClick={() => handleTabSwitch('gacha')}
              className={`px-3 sm:px-4 py-2.5 font-black text-xs sm:text-sm rounded-t-2xl flex items-center gap-1.5 border-b-3 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'gacha'
                  ? 'border-purple-500 text-purple-600 dark:text-purple-400 bg-white dark:bg-slate-900 shadow-xs'
                  : 'border-transparent text-purple-500 hover:text-purple-700 dark:hover:text-purple-300'
              }`}
            >
              <span>🎰</span>
              <span>{t('Lucky Gacha', 'ラッキーガチャ')}</span>
              <span className="px-1.5 py-0.2 rounded-md bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 text-[10px]">
                100🪙
              </span>
            </button>
          </div>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3">
          {/* TAB: 3D GACHA MACHINE STUDIO - 2-Column Landscape Panel */}
          {activeTab === 'gacha' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-stretch">
              {/* Left Column: Interactive 3D Gachapon Stage */}
              <div className="md:col-span-7 relative h-[330px] sm:h-[380px] md:h-[430px] rounded-3xl overflow-hidden border-3 border-purple-300 dark:border-purple-700 bg-[radial-gradient(circle_at_50%_40%,#fef3c7_0%,#e0e7ff_48%,#c7d2fe_100%)] dark:bg-[radial-gradient(circle_at_50%_38%,#312e81_0%,#1e1b4b_52%,#0f172a_100%)] shadow-inner">
                {/* Zero-Shift Top-Left Machine Style Switcher */}
                <div className="absolute top-3 left-3 z-20 grid grid-cols-2 rounded-2xl p-1 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border border-slate-200 dark:border-slate-700 shadow-md">
                  <button
                    type="button"
                    disabled={isGachaBusy}
                    onClick={() => handleChangeMachineStyle('modern')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black whitespace-nowrap transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                      machineStyle === 'modern'
                        ? 'bg-rose-500 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {t('Modern', 'モダン')}
                  </button>
                  <button
                    type="button"
                    disabled={isGachaBusy}
                    onClick={() => handleChangeMachineStyle('retro')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black whitespace-nowrap transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                      machineStyle === 'retro'
                        ? 'bg-red-800 text-amber-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {t('Retro', 'レトロ')}
                  </button>
                </div>

                {/* Top-Right Compact Style Badge */}
                <div className="absolute top-3 right-3 z-20 pointer-events-none px-2.5 py-1 rounded-full bg-white/75 dark:bg-slate-900/75 backdrop-blur-md border border-slate-200/80 dark:border-slate-700/80 text-[11px] font-black text-slate-700 dark:text-slate-200 whitespace-nowrap">
                  {machineStyle === 'modern'
                    ? t('Gachapon Cabinet', 'ガチャポン')
                    : t('Showa Dome', 'レトロドーム')}
                </div>

                {/* Live 3D WebGL Canvas */}
                <Gacha3DErrorBoundary
                  errorLabel={t(
                    '3D Gacha failed to load. Please try again.',
                    '3Dガチャの読み込みに失敗しました。もういちど試してね。'
                  )}
                  onRetryLabel={t('Reload 3D Stage', 'もういちど読み込む')}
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
                      machineStyle={machineStyle}
                      phase={gachaPhase}
                      wonCategory={wonCategory}
                      wonItem={gachaResult?.wonItem ?? pendingGachaRef.current?.wonItem}
                      bonusXp={gachaResult?.bonusXp ?? pendingGachaRef.current?.bonusXp}
                      canAfford={actualGold >= GACHA_COST}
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

                {/* Bottom Floating Interaction Hint Pill */}
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-3.5 py-1.5 rounded-full bg-slate-900/80 text-white backdrop-blur-md text-xs font-black whitespace-nowrap shadow-lg">
                  {gachaPhase === 'idle' &&
                    t('Drag to rotate • Tap coin slot or button', 'ドラッグで回転 • コイン投入口かボタンをタップ')}
                  {gachaPhase === 'coin_inserting' &&
                    t('Inserting 100 Gold...', '100 Gold 投入中...')}
                  {gachaPhase === 'ready_to_crank' &&
                    t(`↻ Drag crank clockwise (${Math.round(crankProgress * 100)}%)`, `↻ ハンドルを時計回りに回そう (${Math.round(crankProgress * 100)}%)`)}
                  {gachaPhase === 'dropping' &&
                    t('Here comes your capsule!', 'カプセルが出てくるよ！')}
                  {gachaPhase === 'capsule_ready' &&
                    t('👆 Tap the capsule to open!', '👆 カプセルをタップして開けよう！')}
                  {gachaPhase === 'opening' &&
                    t('Opening...', 'オープン！')}
                  {gachaPhase === 'opened' &&
                    t('✨ Prize Unlocked! Spin again anytime.', '✨ ゲット！もう1回まわせるよ。')}
                </div>
              </div>

              {/* Right Column: Controls, Collection Progress & Reveal Card */}
              <div className="md:col-span-5 flex flex-col justify-between gap-3">
                {/* Header & Collection Progress */}
                <div className="p-3.5 rounded-2xl bg-gradient-to-br from-purple-500/10 to-indigo-500/10 dark:from-purple-950/50 dark:to-indigo-950/50 border-2 border-purple-300 dark:border-purple-700 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-tight truncate">
                        {t('Lucky Capsule Gacha', 'ラッキーガチャ')}
                      </h3>
                      <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        {t('Zero duplicates — every pull unlocks something new!', 'ダブりなし！未所持アイテムが必ず当たる！')}
                      </p>
                    </div>
                    <span className="shrink-0 px-2.5 py-1 rounded-xl bg-purple-600 text-white text-xs font-black whitespace-nowrap">
                      {unlockedShopCount}/{totalShopItems}
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full h-2.5 rounded-full bg-white/80 dark:bg-slate-800 overflow-hidden border border-purple-200 dark:border-purple-800">
                    <div
                      className="h-full bg-gradient-to-r from-amber-400 via-pink-500 to-purple-600 transition-all duration-500"
                      style={{ width: `${collectionPct}%` }}
                    />
                  </div>

                  {/* Capsule Color Key Legend */}
                  <div className="flex items-center justify-between gap-1.5 flex-wrap text-[11px] font-black text-slate-600 dark:text-slate-300">
                    {(['aura', 'avatar', 'kart', 'title'] as GachaCapsuleCategory[]).map((cat) => {
                      const pal = GACHA_CAPSULE_PALETTES[cat];
                      return (
                        <span key={cat} className="inline-flex items-center gap-1 whitespace-nowrap">
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                            style={{ backgroundColor: pal.glowHex }}
                          />
                          <span>{language === 'ja' ? pal.labelJa : pal.labelEn}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>

                {/* Error Alert if transaction failed */}
                {gachaError && (
                  <div className="px-3.5 py-2.5 rounded-2xl bg-rose-100 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200 text-xs font-black">
                    {gachaError}
                  </div>
                )}

                {/* Dynamic Center Card: 3-Step Guide OR Revealed Prize */}
                <div className="flex-1 flex flex-col justify-center">
                  {gachaPhase === 'opened' && gachaResult ? (
                    <div className="p-4 rounded-2xl bg-white dark:bg-slate-800 border-3 border-purple-400 dark:border-purple-500 shadow-lg text-center space-y-2 animate-in zoom-in-95 duration-200">
                      {gachaResult.wonItem ? (
                        <>
                          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 text-[11px] font-black uppercase tracking-wider">
                            <Gift size={13} />
                            <span>{t('NEW UNLOCK!', '新アイテム獲得！')}</span>
                          </div>
                          <div className="text-4xl leading-none py-1">{gachaResult.wonItem.icon}</div>
                          <strong className="text-lg sm:text-xl font-black text-slate-900 dark:text-white block leading-tight">
                            {language === 'ja' ? gachaResult.wonItem.jaName : gachaResult.wonItem.name}
                          </strong>
                          <p className="text-xs font-bold text-slate-500 dark:text-slate-400 leading-snug">
                            {language === 'ja' ? gachaResult.wonItem.jaDescription : gachaResult.wonItem.description}
                          </p>
                          <div className="pt-1 flex items-center justify-center">
                            {gachaResult.wonItem.category === 'avatar' ? (
                              (() => {
                                const av = gachaResult.wonItem.extraPayload || gachaResult.wonItem.icon;
                                const isActiveAv = profile.avatar === av;
                                return isActiveAv ? (
                                  <span className="px-3 py-1 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-xs font-black inline-flex items-center gap-1">
                                    <Check size={13} />
                                    <span>{t('Using Avatar!', '使用中！')}</span>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleEquip('avatar', av)}
                                    className="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-white text-xs font-black shadow-md active:scale-95 transition-all cursor-pointer"
                                  >
                                    {t('Use Avatar!', 'このアバターにする！')}
                                  </button>
                                );
                              })()
                            ) : (
                              <span className="px-3 py-1 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-xs font-black inline-flex items-center gap-1">
                                <Check size={13} />
                                <span>{t('Auto-Equipped!', '自動そうび完了！')}</span>
                              </span>
                            )}
                          </div>
                        </>
                      ) : (
                        <>
                          <span className="text-xs font-black text-amber-600 dark:text-amber-400 uppercase tracking-widest block">
                            {t('CATALOG MASTER!', '全アイテムコンプリート！')}
                          </span>
                          <div className="text-4xl py-1">⭐️</div>
                          <strong className="text-xl font-black text-slate-900 dark:text-white block">
                            +{gachaResult.bonusXp ?? 300} Master XP!
                          </strong>
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border-2 border-dashed border-purple-300 dark:border-purple-700 space-y-3">
                      {/* 3-Step Visual Progress Tracker */}
                      <div className="grid grid-cols-3 gap-2 text-center">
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
                            className={`py-2 px-1 rounded-xl border text-xs font-black transition-all ${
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

                      {/* Crank Progress Bar when turning */}
                      {gachaPhase === 'ready_to_crank' && (
                        <div className="space-y-1">
                          <div className="w-full h-3 rounded-full bg-slate-200 dark:bg-slate-900 overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-amber-400 to-rose-500 transition-all duration-100"
                              style={{ width: `${Math.round(crankProgress * 100)}%` }}
                            />
                          </div>
                        </div>
                      )}

                      <p className="text-xs sm:text-sm font-black text-center text-slate-700 dark:text-slate-200 leading-relaxed">
                        {gachaPhase === 'idle' &&
                          t(
                            'Insert 100 Gold to unlock a random Aura, Avatar, Suzuka Kart, or Title!',
                            '100 Gold を入れて回すと、オーラ・アバター・鈴鹿カート・称号のどれかが当たるよ！'
                          )}
                        {gachaPhase === 'coin_inserting' &&
                          t('Clink! Gold coin going in...', 'チャリン！コインが入っています...')}
                        {gachaPhase === 'ready_to_crank' &&
                          t(
                            'Grab and turn the 3D crank clockwise — or tap the big button below!',
                            '3Dハンドルを時計回りにドラッグして回すか、下のボタンを押してね！'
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

                {/* Big Fixed-Height Tactile Primary Action Button */}
                <button
                  type="button"
                  disabled={
                    gachaPhase === 'coin_inserting' ||
                    gachaPhase === 'dropping' ||
                    gachaPhase === 'opening' ||
                    ((gachaPhase === 'idle' || gachaPhase === 'opened') && actualGold < GACHA_COST)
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
                  className={`w-full h-14 rounded-2xl font-black text-base sm:text-lg shadow-xl active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap disabled:active:scale-100 disabled:cursor-not-allowed ${
                    gachaPhase === 'ready_to_crank'
                      ? 'bg-gradient-to-r from-rose-500 via-orange-500 to-amber-500 hover:brightness-105 text-white shadow-rose-500/30'
                      : gachaPhase === 'capsule_ready'
                      ? 'bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 hover:brightness-105 text-white shadow-emerald-500/30 animate-pulse'
                      : (gachaPhase === 'idle' || gachaPhase === 'opened') && actualGold >= GACHA_COST
                      ? 'bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-700 hover:from-purple-500 hover:to-indigo-500 text-white shadow-purple-500/25'
                      : 'bg-slate-300 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {gachaPhase === 'idle' && (
                    actualGold >= GACHA_COST
                      ? <span>{t('Insert 100 Gold 🪙', '100 Gold を入れる 🪙')}</span>
                      : <span>{t(`Need ${GACHA_COST - actualGold} More Gold`, `あと ${GACHA_COST - actualGold} Gold 必要`)}</span>
                  )}
                  {gachaPhase === 'opened' && (
                    actualGold >= GACHA_COST
                      ? <span>{t('Spin Again (100 Gold 🪙)', 'もう1回入れる (100 Gold 🪙)')}</span>
                      : <span>{t('Not Enough Gold', 'Gold不足')}</span>
                  )}
                  {gachaPhase === 'coin_inserting' && (
                    <span>{t('Inserting Coin...', 'コイン投入中...')}</span>
                  )}
                  {gachaPhase === 'ready_to_crank' && (
                    <>
                      <RotateCw size={20} />
                      <span>{t('Turn Crank!', 'ハンドルを回す！')}</span>
                    </>
                  )}
                  {gachaPhase === 'dropping' && (
                    <span>{t('Dropping Capsule...', 'カプセル落下中...')}</span>
                  )}
                  {gachaPhase === 'capsule_ready' && (
                    <>
                      <Sparkles size={20} />
                      <span>{t('Open Capsule!', 'カプセルを開ける！')}</span>
                    </>
                  )}
                  {gachaPhase === 'opening' && (
                    <span>{t('Opening...', 'オープン中...')}</span>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* TAB: ITEMS GRID (Auras, Avatars, Karts, Titles) */}
          {activeTab !== 'gacha' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {itemsInTab.map((item) => {
                let isOwned = false;
                let isEquipped = false;

                if (item.category === 'aura') {
                  isOwned = ownedFrames.has(item.id);
                  isEquipped = equipped.frame === item.id;
                } else if (item.category === 'avatar') {
                  const av = item.extraPayload || item.icon;
                  isOwned = ownedAvatars.has(av);
                  isEquipped = profile.avatar === av;
                } else if (item.category === 'kart') {
                  const kt = item.extraPayload || item.id;
                  isOwned = ownedKarts.has(kt);
                  isEquipped = equipped.kartTheme === kt;
                } else if (item.category === 'title') {
                  const tt = item.extraPayload || item.jaName;
                  isOwned = ownedTitles.has(tt);
                  isEquipped = equipped.title === tt;
                }

                const canAfford = currentGold >= item.price;
                const meetsLevel = currentLevel >= item.requiredLevel;

                return (
                  <div
                    key={item.id}
                    className={`p-4 rounded-2xl border-2 transition-all flex flex-col justify-between ${
                      isEquipped
                        ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-400 shadow-md ring-2 ring-amber-300/40'
                        : isOwned
                        ? 'bg-white dark:bg-slate-800/90 border-slate-300 dark:border-slate-700 shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div>
                      {/* Top Row: Icon / Preview + Title + Price/Status */}
                      <div className="flex items-start justify-between gap-3 mb-2">
                        <div className="flex items-center gap-3">
                          {/* Item Icon / Aura Preview */}
                          <div className="shrink-0 p-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center min-w-[52px] min-h-[52px]">
                            {item.category === 'aura' ? (
                              <AvatarDisplay 
                                avatar={profile.avatar || '🐼'} 
                                frameId={item.id}
                                sizeClassName="w-8 h-8 text-2xl"
                              />
                            ) : item.category === 'kart' ? (
                              (() => {
                                const theme = KART_THEMES[item.extraPayload as KartThemeId];
                                return (
                                  <div className="flex flex-col items-center">
                                    <span className="text-2xl leading-none">{item.icon}</span>
                                    {theme && (
                                      <div className="flex items-center gap-0.5 mt-1">
                                        <span className="w-2 h-2 rounded-full border border-black/30" style={{ backgroundColor: `#${theme.colorHex.toString(16).padStart(6, '0')}` }} />
                                        <span className="w-2 h-2 rounded-full border border-black/30" style={{ backgroundColor: `#${theme.helmetHex.toString(16).padStart(6, '0')}` }} />
                                        <span className="w-2 h-2 rounded-full border border-black/30" style={{ backgroundColor: `#${theme.rimHex.toString(16).padStart(6, '0')}` }} />
                                      </div>
                                    )}
                                  </div>
                                );
                              })()
                            ) : (
                              <span className="text-3xl select-none">{item.icon}</span>
                            )}
                          </div>

                          {/* Title & Level requirement */}
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="font-black text-sm sm:text-base text-slate-900 dark:text-white leading-tight">
                                {language === 'ja' ? item.jaName : item.name}
                              </h3>
                            </div>
                            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
                              {item.name}
                            </span>
                            {item.requiredLevel > 1 && (
                              <span className={`inline-block px-2 py-0.2 rounded-md text-[10px] font-black mt-1 ${
                                meetsLevel
                                  ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                              }`}>
                                {meetsLevel ? `✓ Lv.${item.requiredLevel}` : `🔒 Lv.${item.requiredLevel} 必要`}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Price Tag or Owned Badge */}
                        <div className="shrink-0 text-right">
                          {isEquipped ? (
                            <span className="px-2.5 py-1 rounded-xl text-xs font-black bg-amber-400 text-amber-950 shadow-xs flex items-center gap-1">
                              <Check size={13} />
                              <span>{t('Equipped', 'そうび中')}</span>
                            </span>
                          ) : isOwned ? (
                            <span className="px-2.5 py-1 rounded-xl text-xs font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                              {t('Owned', '所持済み')}
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-xl text-xs font-black bg-yellow-300/80 text-slate-950 shadow-xs flex items-center gap-1">
                              <Coins size={13} className="text-amber-800" />
                              <span>{item.price} Gold</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Description */}
                      <p className="text-xs font-bold text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
                        {language === 'ja' ? item.jaDescription : item.description}
                      </p>
                    </div>

                    {/* Action Button Footer */}
                    <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
                      {isOwned ? (
                        isEquipped ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (item.category === 'aura') handleEquip('frame', null);
                              else if (item.category === 'kart') handleEquip('kartTheme', null);
                              else if (item.category === 'title') handleEquip('title', null);
                            }}
                            className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-700 dark:text-slate-300 font-black text-xs transition-all cursor-pointer"
                          >
                            {t('Unequip', '外す')}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (item.category === 'aura') handleEquip('frame', item.id);
                              else if (item.category === 'avatar') {
                                handleEquip('avatar', item.extraPayload || item.icon);
                              } else if (item.category === 'kart') {
                                handleEquip('kartTheme', item.extraPayload || item.id);
                              } else if (item.category === 'title') {
                                handleEquip('title', item.extraPayload || item.jaName);
                              }
                            }}
                            className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-white font-black text-xs shadow-md transition-all active:scale-95 cursor-pointer"
                          >
                            {t('Equip', 'そうびする')}
                          </button>
                        )
                      ) : (
                        <button
                          type="button"
                          disabled={!canAfford || !meetsLevel || purchasingId === item.id}
                          onClick={() => handlePurchase(item)}
                          className={`px-5 py-2 rounded-xl font-black text-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95 ${
                            canAfford && meetsLevel
                              ? 'bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-105 text-white shadow-md'
                              : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                          }`}
                        >
                          <Coins size={13} />
                          <span>
                            {purchasingId === item.id 
                              ? t('Purchasing...', '購入中...')
                              : !meetsLevel
                              ? t(`Requires Lv.${item.requiredLevel}`, `Lv.${item.requiredLevel}で解放`)
                              : !canAfford
                              ? t('Not Enough Gold', 'Gold不足')
                              : t(`Buy for ${item.price} Gold`, `${item.price} Goldで購入`)}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-3 sm:p-4 bg-slate-50 dark:bg-slate-950/70 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <span className="text-xs text-slate-500 dark:text-slate-400 font-bold hidden sm:inline">
            {t(
              'Earn Gold by taking quizzes, maintaining streaks, and leveling up badges!',
              'クイズで正解したりバッジをレベルアップするとゴールドが貯まるよ！'
            )}
          </span>

          <button
            type="button"
            onClick={handleCloseModal}
            className="px-6 py-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-black text-xs sm:text-sm shadow-md transition-all active:scale-95 cursor-pointer ml-auto"
          >
            {t('Close', 'とじる')}
          </button>
        </div>
      </div>
    </div>
  );
};
