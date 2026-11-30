import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Dices,
  Eye,
  HelpCircle,
  Lock,
  Moon,
  Pause,
  Play,
  QrCode,
  RotateCcw,
  Sparkles,
  Sun,
  Unlock,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useClassroom } from '@/context/ClassroomContext';
import { soundEffects } from '@/services/soundEffects';
import {
  DISH_BASE_INFO,
  buildIntroScriptLines,
  buildQaScriptLines,
  getCatalogForDish,
  type DishAllowMode,
  type ScriptStyle,
  type ToppingDefinition,
} from './orderRules';
import type { ParfaitPizzaOrder } from './types';
import {
  BistroShowcaseStage,
  type ProjectedDishSlot,
} from './scene/BistroShowcaseStage';
import { CulinaryStage, type CameraPreset } from './scene/CulinaryStage';
import { useParfaitPizzaHostRoom } from './useParfaitPizzaRoom';
import { ParfaitPizzaInstructionsModal } from './ParfaitPizzaInstructionsModal';

interface ParfaitPizzaHostContainerProps {
  onExit: () => void;
  onRegisterExit?: (fn: (() => void) | null) => void;
}

type ShelfFilter = 'ALL' | 'UNPRESENTED' | 'PARFAIT' | 'PIZZA';

export const ParfaitPizzaHostContainer: React.FC<ParfaitPizzaHostContainerProps> = ({
  onExit,
  onRegisterExit,
}) => {
  const { language, setLanguage } = useLanguage();
  const { theme, toggleTheme, activeSchool, activeClassId } = useClassroom();
  const isJa = language === 'ja';
  const isDark = theme === 'dark';

  const {
    roomCode,
    studioState,
    orders,
    connectedCount,
    hasDemoOrders,
    loading,
    error,
    createRoom,
    updateStudioState,
    setSpotlight,
    markPresented,
    resetPresented,
    pulseTopping,
    addDemoOrders,
    clearDemoOrders,
    closeRoom,
  } = useParfaitPizzaHostRoom();

  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isMiniQrDismissed, setIsMiniQrDismissed] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(() => soundEffects.isMuted());
  const [shelfFilter, setShelfFilter] = useState<ShelfFilter>('ALL');

  // Showcase projected 2D name placards
  const [projectedSlots, setProjectedSlots] = useState<ProjectedDishSlot[]>([]);

  // Fair Random Roulette state
  const [isSpinningRoulette, setIsSpinningRoulette] = useState(false);
  const [rouletteHighlightId, setRouletteHighlightId] = useState<string | null>(null);
  const rouletteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Hero Spotlight local camera/spin controls
  const [heroRotating, setHeroRotating] = useState(true);
  const [heroCameraPreset, setHeroCameraPreset] = useState<CameraPreset>('hero');

  // Auto-create room immediately on mount (zero waiting lobby!)
  const hasCreatedRef = useRef(false);
  useEffect(() => {
    if (hasCreatedRef.current) return;
    hasCreatedRef.current = true;
    createRoom(activeSchool, activeClassId);
  }, [activeSchool, activeClassId, createRoom]);

  // Register clean exit handler with parent App shell
  const handleExit = useCallback(async () => {
    await closeRoom();
    onExit();
  }, [closeRoom, onExit]);

  useEffect(() => {
    onRegisterExit?.(() => {
      void handleExit();
    });
    return () => {
      onRegisterExit?.(null);
    };
  }, [onRegisterExit, handleExit]);

  // Close room cleanly on unmount
  const closeRoomRef = useRef(closeRoom);
  closeRoomRef.current = closeRoom;
  useEffect(() => {
    return () => {
      if (rouletteTimerRef.current) clearTimeout(rouletteTimerRef.current);
      void closeRoomRef.current();
    };
  }, []);

  // Generate QR Code matching Eigo Arena / QuizHostLobby format
  useEffect(() => {
    if (!roomCode) {
      setQrDataUrl(null);
      return;
    }
    const origin = window.location.origin;
    const schoolShort =
      activeSchool === 'toyogaoka' ? 't' : activeSchool === 'futakotamagawa' ? 'f' : '';
    const hasClass = Boolean(activeClassId && activeClassId !== 'TEST');
    const directJoinUrl = hasClass
      ? `${origin}/?pin=${roomCode}${schoolShort ? `&s=${schoolShort}` : ''}&c=${activeClassId}`
      : `${origin}/?pin=${roomCode}`;

    QRCode.toDataURL(directJoinUrl, {
      width: 560,
      margin: 3,
      errorCorrectionLevel: 'L',
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => {});
  }, [roomCode, activeSchool, activeClassId]);

  // Play gentle cheerful chime whenever a new student order lands on the shelf
  const prevOrderCountRef = useRef(0);
  useEffect(() => {
    if (orders.length > prevOrderCountRef.current && prevOrderCountRef.current >= 0) {
      if (orders.length - prevOrderCountRef.current === 1) {
        soundEffects.playPopcornPop();
      } else if (orders.length > 0) {
        soundEffects.playChime();
      }
    }
    prevOrderCountRef.current = orders.length;
  }, [orders.length]);

  // Filtered shelf orders
  const visibleOrders = useMemo(() => {
    return orders.filter((o) => {
      if (shelfFilter === 'UNPRESENTED') return !studioState.presentedIds[o.playerId];
      if (shelfFilter === 'PARFAIT') return o.dish === 'parfait';
      if (shelfFilter === 'PIZZA') return o.dish === 'pizza';
      return true;
    });
  }, [orders, shelfFilter, studioState.presentedIds]);

  const presentedCount = useMemo(
    () => orders.filter((o) => studioState.presentedIds[o.playerId]).length,
    [orders, studioState.presentedIds]
  );

  const spotlightOrder: ParfaitPizzaOrder | null = useMemo(() => {
    if (!studioState.spotlightPlayerId) return null;
    return orders.find((o) => o.playerId === studioState.spotlightPlayerId) || null;
  }, [orders, studioState.spotlightPlayerId]);

  const isSpotlightMode = Boolean(spotlightOrder);

  // =========================================================================
  // TIER 1: LIVE 3D BISTRO COUNTER & SHELVES STAGE
  // =========================================================================
  const showcaseHostRef = useRef<HTMLDivElement | null>(null);
  const showcaseStageRef = useRef<BistroShowcaseStage | null>(null);

  const handleSelectOrder = useCallback(
    (playerId: string) => {
      if (isSpinningRoulette) return;
      soundEffects.playReveal();
      setHeroCameraPreset('hero');
      setHeroRotating(true);
      void setSpotlight(playerId);
    },
    [isSpinningRoulette, setSpotlight]
  );

  const handleSelectOrderRef = useRef(handleSelectOrder);
  handleSelectOrderRef.current = handleSelectOrder;

  useEffect(() => {
    const el = showcaseHostRef.current;
    if (!el || isSpotlightMode) return;

    const stage = new BistroShowcaseStage(
      el,
      {
        onSelectOrder: (pid) => handleSelectOrderRef.current(pid),
        onProjectedSlots: (slots) => setProjectedSlots(slots),
      },
      isDark
    );
    showcaseStageRef.current = stage;
    stage.updateOrders(visibleOrders, studioState.presentedIds, rouletteHighlightId);

    return () => {
      stage.dispose();
      showcaseStageRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSpotlightMode]);

  useEffect(() => {
    showcaseStageRef.current?.updateOrders(
      visibleOrders,
      studioState.presentedIds,
      rouletteHighlightId
    );
  }, [visibleOrders, studioState.presentedIds, rouletteHighlightId]);

  useEffect(() => {
    showcaseStageRef.current?.setTheme(isDark);
  }, [isDark]);

  // =========================================================================
  // TIER 2: GOURMET HERO SPOTLIGHT STAGE (Elevated Detail + Effects!)
  // =========================================================================
  const heroHostRef = useRef<HTMLDivElement | null>(null);
  const heroStageRef = useRef<CulinaryStage | null>(null);

  useEffect(() => {
    const el = heroHostRef.current;
    if (!el || !spotlightOrder) return;

    const stage = new CulinaryStage(
      el,
      {
        stageMode: 'finalized',
        dish: spotlightOrder.dish,
        selectedToppings: spotlightOrder.toppings,
        isRotating: heroRotating,
        cameraPreset: heroCameraPreset,
        hoverDish: null,
        studentName: spotlightOrder.nickname,
      },
      {
        isStudentView: false,
        heroMode: true,
        isDarkTheme: isDark,
      }
    );
    heroStageRef.current = stage;

    // Trigger celebratory confetti burst on reveal!
    const t = setTimeout(() => {
      stage.triggerConfettiBurst();
    }, 180);

    return () => {
      clearTimeout(t);
      stage.dispose();
      heroStageRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spotlightOrder?.playerId]);

  useEffect(() => {
    if (!spotlightOrder || !heroStageRef.current) return;
    heroStageRef.current.updateState({
      stageMode: 'finalized',
      dish: spotlightOrder.dish,
      selectedToppings: spotlightOrder.toppings,
      isRotating: heroRotating,
      cameraPreset: heroCameraPreset,
      hoverDish: null,
      studentName: spotlightOrder.nickname,
    });
  }, [spotlightOrder, heroRotating, heroCameraPreset]);

  // =========================================================================
  // FAIR RANDOM PICKER ROULETTE (Skips already-presented students!)
  // =========================================================================
  const handleRandomPick = useCallback(() => {
    if (orders.length === 0 || isSpinningRoulette) return;

    const unpresented = orders.filter((o) => !studioState.presentedIds[o.playerId]);
    const pool = unpresented.length > 0 ? unpresented : orders;
    const winner = pool[Math.floor(Math.random() * pool.length)];

    // If currently in spotlight mode, switch directly to the next winner cleanly
    if (isSpotlightMode) {
      if (spotlightOrder) {
        void markPresented(spotlightOrder.playerId, true);
      }
      soundEffects.playFanfare();
      setHeroCameraPreset('hero');
      setHeroRotating(true);
      void setSpotlight(winner.playerId);
      return;
    }

    // Animate a dramatic roulette highlight sweep right across the 3D shelves!
    setIsSpinningRoulette(true);
    setShelfFilter('ALL');
    const totalSteps = Math.min(16, Math.max(8, pool.length * 2 + 4));
    let step = 0;

    const runStep = () => {
      step++;
      if (step >= totalSteps) {
        setRouletteHighlightId(winner.playerId);
        soundEffects.playFanfare();
        rouletteTimerRef.current = setTimeout(() => {
          setIsSpinningRoulette(false);
          setRouletteHighlightId(null);
          setHeroCameraPreset('hero');
          setHeroRotating(true);
          void setSpotlight(winner.playerId);
        }, 520);
        return;
      }

      const pick = pool[Math.floor(Math.random() * pool.length)];
      setRouletteHighlightId(pick.playerId);
      soundEffects.playWheelClick(650 + step * 35);
      const delay = 65 + Math.pow(step / totalSteps, 2) * 190;
      rouletteTimerRef.current = setTimeout(runStep, delay);
    };

    runStep();
  }, [
    orders,
    isSpinningRoulette,
    studioState.presentedIds,
    isSpotlightMode,
    spotlightOrder,
    markPresented,
    setSpotlight,
  ]);

  const handleCloseSpotlight = useCallback(
    (alsoMarkDone: boolean) => {
      if (alsoMarkDone && spotlightOrder) {
        void markPresented(spotlightOrder.playerId, true);
      }
      soundEffects.playTick();
      void setSpotlight(null);
    },
    [spotlightOrder, markPresented, setSpotlight]
  );

  const handleStepSpotlight = useCallback(
    (delta: number) => {
      if (!spotlightOrder || orders.length <= 1) return;
      const idx = orders.findIndex((o) => o.playerId === spotlightOrder.playerId);
      if (idx < 0) return;
      const next = orders[(idx + delta + orders.length) % orders.length];
      soundEffects.playReveal();
      setHeroCameraPreset('hero');
      void setSpotlight(next.playerId);
    },
    [spotlightOrder, orders, setSpotlight]
  );

  const handlePulseTopping = useCallback(
    (item: ToppingDefinition) => {
      heroStageRef.current?.pulseTopping(item.id);
      void pulseTopping(item.id);
      soundEffects.playPopcornPop();

      // Speak the single English topping word cleanly on Front TV (unless muted)
      if (!isMuted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(item.spokenName);
          u.lang = 'en-US';
          u.rate = 0.92;
          window.speechSynthesis.speak(u);
        } catch {}
      }
    },
    [pulseTopping, isMuted]
  );

  const handleToggleMute = () => {
    const next = !isMuted;
    soundEffects.setMuted(next);
    setIsMuted(next);
  };

  const spotlightToppings: ToppingDefinition[] = useMemo(() => {
    if (!spotlightOrder) return [];
    const cat = getCatalogForDish(spotlightOrder.dish);
    return spotlightOrder.toppings
      .map((id) => cat.find((item) => item.id === id))
      .filter((item): item is ToppingDefinition => Boolean(item));
  }, [spotlightOrder]);

  const spotlightScriptLines = useMemo(() => {
    if (!spotlightOrder) return [];
    return studioState.scriptStyle === 'qa'
      ? buildQaScriptLines(spotlightOrder.dish, spotlightOrder.toppings)
      : buildIntroScriptLines(
          spotlightOrder.dish,
          spotlightOrder.toppings,
          spotlightOrder.nickname
        );
  }, [spotlightOrder, studioState.scriptStyle]);

  return (
    <div className="fixed inset-0 z-40 h-dvh w-screen overflow-hidden bg-[#F4ECE0] dark:bg-slate-950 flex flex-col select-none">
      {/* =================================================================== */}
      {/* ZERO-SHIFT BILINGUAL FRONT TV HEADER                                */}
      {/* =================================================================== */}
      <header className="h-14 px-3 sm:px-4 bg-white/95 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 z-30 shadow-xs">
        {/* Left: Exit + Title + Room PIN */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => void handleExit()}
            className="h-9 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-1 text-xs font-black shrink-0"
          >
            <ArrowLeft size={16} />
            <span className="hidden lg:inline">{isJa ? 'もどる' : 'Hub'}</span>
          </button>

          <span className="text-xl shrink-0">🍨🍕</span>
          <h1 className="font-black text-sm sm:text-base text-slate-900 dark:text-white truncate">
            {isJa ? (
              <>
                3Dパフェ＆ピザ<ruby>工房<rt>こうぼう</rt></ruby>
              </>
            ) : (
              '3D Parfait & Pizza Studio'
            )}
          </h1>

          {roomCode && (
            <button
              type="button"
              onClick={() => setIsQrModalOpen(true)}
              className="h-8 px-2.5 rounded-xl bg-amber-100 dark:bg-amber-900/50 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 font-black text-xs flex items-center gap-1.5 shrink-0 hover:bg-amber-200 transition-colors"
            >
              <QrCode size={14} />
              <span>PIN: {roomCode}</span>
            </button>
          )}

          <span className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-xs font-black shrink-0 tabular-nums">
            <Users size={13} />
            <span>
              {orders.length} / {Math.max(connectedCount, orders.length)}{' '}
              {isJa ? '提出ずみ' : 'Orders'}
            </span>
          </span>
        </div>

        {/* Center: Compact Teacher Controls (Dish Allow Mode + Script Toggle + Kitchen Lock) */}
        <div className="hidden md:flex items-center gap-1.5 shrink-0 flex-nowrap">
          {/* Dish Lock Toggle */}
          <div className="flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700">
            {(
              [
                { id: 'both', en: 'Both', ja: '両方' },
                { id: 'parfait', en: '🍨', ja: '🍨' },
                { id: 'pizza', en: '🍕', ja: '🍕' },
              ] as { id: DishAllowMode; en: string; ja: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => void updateStudioState({ dishAllowMode: opt.id })}
                className={`h-7 px-2.5 rounded-lg text-xs font-black transition-all whitespace-nowrap ${
                  studioState.dishAllowMode === opt.id
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {isJa ? opt.ja : opt.en}
              </button>
            ))}
          </div>

          {/* Script Style Toggle (Solo Intro vs Unit 7 Q&A) */}
          <div className="flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700">
            {(
              [
                { id: 'intro', en: 'Intro Script', ja: '自己紹介' },
                { id: 'qa', en: 'Q&A Script', ja: 'Q&A会話' },
              ] as { id: ScriptStyle; en: string; ja: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => void updateStudioState({ scriptStyle: opt.id })}
                className={`h-7 px-2.5 rounded-lg text-xs font-black transition-all whitespace-nowrap ${
                  studioState.scriptStyle === opt.id
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {isJa ? opt.ja : opt.en}
              </button>
            ))}
          </div>

          {/* Kitchen Open/Lock Toggle */}
          <button
            type="button"
            onClick={() =>
              void updateStudioState({ kitchenLocked: !studioState.kitchenLocked })
            }
            className={`h-8 px-2.5 rounded-xl text-xs font-black flex items-center gap-1 border transition-colors whitespace-nowrap ${
              studioState.kitchenLocked
                ? 'bg-rose-100 dark:bg-rose-950/60 border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            {studioState.kitchenLocked ? <Lock size={13} /> : <Unlock size={13} />}
            <span className="hidden lg:inline">
              {studioState.kitchenLocked
                ? isJa
                  ? '受付終了'
                  : 'Locked'
                : isJa
                ? '受付中'
                : 'Open'}
            </span>
          </button>
        </div>

        {/* Right: Random Pick CTA + Utility Cluster */}
        <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
          <button
            type="button"
            disabled={orders.length === 0 || isSpinningRoulette}
            onClick={handleRandomPick}
            className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 hover:from-amber-400 hover:to-rose-400 text-white font-black text-xs sm:text-sm shadow-md active:scale-95 transition-all disabled:opacity-45 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Dices size={16} className={isSpinningRoulette ? 'animate-spin' : ''} />
            <span>
              {isSpinningRoulette
                ? isJa
                  ? 'ルーレット中...'
                  : 'Picking...'
                : isJa
                ? 'ランダムに選ぶ'
                : 'Random Pick'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsHelpOpen(true)}
            title={isJa ? 'あそびかた' : 'How to Play'}
            className="h-9 w-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center"
          >
            <HelpCircle size={16} />
          </button>
          <button
            type="button"
            onClick={handleToggleMute}
            className="h-9 w-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center"
          >
            {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          <button
            type="button"
            onClick={() => setLanguage(isJa ? 'en' : 'ja')}
            className="h-9 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-black text-slate-800 dark:text-slate-100"
          >
            {isJa ? 'EN' : '日'}
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="h-9 w-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-amber-300 flex items-center justify-center"
          >
            {isDark ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>
      </header>

      {/* =================================================================== */}
      {/* STAGE AREA: TIER 1 (3D BISTRO SHELVES) vs TIER 2 (HERO SPOTLIGHT)   */}
      {/* =================================================================== */}
      <div className="relative flex-1 min-h-0 overflow-hidden">
        {/* -------- TIER 1: LIVE 3D BISTRO COUNTER & SHELVES -------- */}
        {!isSpotlightMode && (
          <>
            <div ref={showcaseHostRef} className="w-full h-full" />

            {/* Projected 2D Student Name Placards positioned under each 3D dish */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
              {projectedSlots.map((slot) => {
                if (
                  slot.screenX < -5 ||
                  slot.screenX > 105 ||
                  slot.screenY < 0 ||
                  slot.screenY > 100
                ) {
                  return null;
                }
                return (
                  <button
                    key={slot.playerId}
                    type="button"
                    onClick={() => handleSelectOrder(slot.playerId)}
                    style={{
                      left: `${slot.screenX}%`,
                      top: `${slot.screenY}%`,
                    }}
                    className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-1 rounded-xl border-2 font-black text-xs shadow-md transition-all flex items-center gap-1 whitespace-nowrap ${
                      slot.isHighlighted
                        ? 'bg-amber-400 text-slate-950 border-white scale-125 shadow-xl z-20 ring-4 ring-amber-300/60'
                        : slot.isHovered
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white border-amber-400 scale-110 z-20'
                        : slot.isPresented
                        ? 'bg-emerald-50/95 dark:bg-emerald-950/90 text-emerald-900 dark:text-emerald-200 border-emerald-400/80'
                        : 'bg-white/92 dark:bg-slate-900/92 text-slate-900 dark:text-white border-amber-700/25 dark:border-slate-700'
                    }`}
                  >
                    <span>{slot.order.dish === 'parfait' ? '🍨' : '🍕'}</span>
                    {slot.order.attendanceNumber ? (
                      <span className="opacity-65">#{slot.order.attendanceNumber}</span>
                    ) : null}
                    <span className="max-w-[92px] truncate">{slot.order.nickname}</span>
                    {slot.isPresented && (
                      <Check size={13} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Compact Floating Join Card (Top-Left) when orders are already arriving */}
            {orders.length > 0 && !isMiniQrDismissed && qrDataUrl && roomCode && (
              <div className="absolute top-3 left-3 z-20 rounded-2xl bg-white/95 dark:bg-slate-900/95 border-2 border-amber-300 dark:border-amber-700 p-2.5 shadow-xl flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsQrModalOpen(true)}
                  className="shrink-0 rounded-xl overflow-hidden border border-slate-200 hover:scale-105 transition-transform"
                  title={isJa ? 'QRを大きく表示' : 'Enlarge QR Code'}
                >
                  <img src={qrDataUrl} alt="Join QR" className="w-16 h-16 block" />
                </button>
                <div className="pr-1">
                  <div className="text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    {isJa ? 'iPadで参加' : 'Join on iPad'}
                  </div>
                  <div className="text-xl font-black tracking-widest text-slate-900 dark:text-white leading-tight">
                    {roomCode}
                  </div>
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    {connectedCount} {isJa ? '人接続中' : 'joined'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMiniQrDismissed(true)}
                  className="self-start p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  <X size={14} />
                </button>
              </div>
            )}

            {/* Empty Counter Welcome Join Overlay (2-Column Landscape Card) */}
            {orders.length === 0 && (
              <div className="absolute inset-0 z-20 flex items-center justify-center p-4 pointer-events-none">
                <div className="pointer-events-auto w-full max-w-3xl rounded-3xl bg-white/95 dark:bg-slate-900/95 border-4 border-amber-400 dark:border-amber-500 shadow-2xl p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                  {/* Left: QR Code */}
                  <div className="md:col-span-5 flex flex-col items-center justify-center">
                    {qrDataUrl ? (
                      <div className="p-2.5 rounded-2xl bg-white border-2 border-slate-200 shadow-md">
                        <img src={qrDataUrl} alt="Room QR Code" className="w-44 h-44 sm:w-52 sm:h-52" />
                      </div>
                    ) : (
                      <div className="w-48 h-48 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
                    )}
                    <div className="mt-2 text-xs font-black text-slate-500 dark:text-slate-400">
                      {isJa ? 'カメラでスキャンして参加！' : 'Scan QR with iPad Camera'}
                    </div>
                  </div>

                  {/* Right: Room PIN + Status + Demo Preview */}
                  <div className="md:col-span-7 space-y-4 text-center md:text-left">
                    <div>
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-xs font-black">
                        <Sparkles size={13} />
                        {isJa ? 'キッチンオープン！' : 'KITCHEN IS OPEN!'}
                      </span>
                      <h2 className="mt-2 text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
                        {isJa ? (
                          <>
                            みんなの<ruby>注文<rt>ちゅうもん</rt></ruby>をまっています！
                          </>
                        ) : (
                          'Waiting for Student Orders!'
                        )}
                      </h2>
                      <p className="mt-1 text-sm font-bold text-slate-600 dark:text-slate-300">
                        {isJa
                          ? 'iPadでつながると、すぐパフェ＆ピザづくりが始まります。提出された料理はこの3Dカウンターにどんどん並びます！'
                          : 'Students jump straight into building a 3D Parfait or Pizza. Submitted creations pop live onto these 3D shelves!'}
                      </p>
                    </div>

                    <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/50 border-2 border-amber-300 dark:border-amber-700 px-5 py-3 flex items-center justify-between gap-4">
                      <div>
                        <div className="text-xs font-black uppercase tracking-wider text-amber-700 dark:text-amber-400">
                          {isJa ? 'ルームPIN' : 'ROOM PIN'}
                        </div>
                        <div className="text-4xl font-black tracking-[0.18em] text-slate-950 dark:text-white tabular-nums">
                          {loading ? '----' : roomCode || '----'}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs font-black text-slate-500 dark:text-slate-400">
                          {isJa ? '接続中のiPad' : 'iPads Connected'}
                        </div>
                        <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                          {connectedCount}
                        </div>
                      </div>
                    </div>

                    {error && (
                      <div className="text-xs font-black text-rose-600">{error}</div>
                    )}

                    <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
                      <button
                        type="button"
                        onClick={() => void addDemoOrders()}
                        className="h-10 px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-black text-xs sm:text-sm flex items-center gap-1.5 shadow-sm hover:opacity-90"
                      >
                        <Sparkles size={15} />
                        <span>
                          {isJa ? 'サンプル料理で試す (8品)' : 'Preview with 8 Demo Orders'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Bottom Shelf Toolbar */}
            <div className="absolute bottom-3 inset-x-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
              <div className="pointer-events-auto flex items-center gap-1.5 rounded-2xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 shadow-lg">
                {(
                  [
                    { id: 'ALL', en: `All (${orders.length})`, ja: `すべて (${orders.length})` },
                    {
                      id: 'UNPRESENTED',
                      en: `Not Yet (${orders.length - presentedCount})`,
                      ja: `未発表 (${orders.length - presentedCount})`,
                    },
                    { id: 'PARFAIT', en: '🍨 Parfaits', ja: '🍨 パフェ' },
                    { id: 'PIZZA', en: '🍕 Pizzas', ja: '🍕 ピザ' },
                  ] as { id: ShelfFilter; en: string; ja: string }[]
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setShelfFilter(f.id)}
                    className={`h-8 px-3 rounded-xl text-xs font-black transition-all whitespace-nowrap ${
                      shelfFilter === f.id
                        ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {isJa ? f.ja : f.en}
                  </button>
                ))}
              </div>

              <div className="pointer-events-auto flex items-center gap-1.5 rounded-2xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 shadow-lg">
                <span className="px-2 text-xs font-black text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                  ✓ {presentedCount} / {orders.length} {isJa ? '発表ずみ' : 'Presented'}
                </span>
                {presentedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void resetPresented()}
                    className="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-black text-slate-700 dark:text-slate-200 flex items-center gap-1"
                  >
                    <RotateCcw size={13} />
                    <span className="hidden sm:inline">{isJa ? 'リセット' : 'Reset'}</span>
                  </button>
                )}
                {hasDemoOrders ? (
                  <button
                    type="button"
                    onClick={() => void clearDemoOrders()}
                    className="h-8 px-2.5 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-xs font-black text-rose-700 dark:text-rose-300 whitespace-nowrap"
                  >
                    {isJa ? 'サンプル削除' : 'Clear Demos'}
                  </button>
                ) : (
                  orders.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void addDemoOrders()}
                      className="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-black text-slate-700 dark:text-slate-200 whitespace-nowrap"
                    >
                      {isJa ? '+ サンプル追加' : '+ Demo Orders'}
                    </button>
                  )
                )}
              </div>
            </div>
          </>
        )}

        {/* -------- TIER 2: GOURMET HERO SPOTLIGHT STAGE -------- */}
        {isSpotlightMode && spotlightOrder && (
          <div className="w-full h-full flex flex-col md:flex-row overflow-hidden bg-[#261C16]">
            {/* Left / Center: Giant Interactive Gourmet Hero 3D Turntable */}
            <div className="relative flex-1 min-h-0">
              <div ref={heroHostRef} className="w-full h-full" />

              {/* Top-Left Giant Student Banner readable from 8m away */}
              <div className="pointer-events-none absolute top-4 left-4 z-10 flex items-center gap-3 rounded-2xl bg-slate-950/75 border-2 border-amber-400/70 px-4 py-2.5 text-white shadow-2xl">
                <span className="text-3xl sm:text-4xl">
                  {spotlightOrder.avatar || (spotlightOrder.dish === 'parfait' ? '🍨' : '🍕')}
                </span>
                <div>
                  <div className="text-xs font-black uppercase tracking-widest text-amber-300">
                    {spotlightOrder.attendanceNumber
                      ? `#${spotlightOrder.attendanceNumber} · `
                      : ''}
                    {isJa
                      ? DISH_BASE_INFO[spotlightOrder.dish].jaTitle
                      : DISH_BASE_INFO[spotlightOrder.dish].title}
                  </div>
                  <div className="text-2xl sm:text-3xl font-black leading-tight">
                    {spotlightOrder.nickname}
                  </div>
                </div>
                {studioState.presentedIds[spotlightOrder.playerId] && (
                  <span className="ml-2 px-2.5 py-1 rounded-xl bg-emerald-500 text-slate-950 text-xs font-black flex items-center gap-1">
                    <CheckCircle2 size={14} />
                    {isJa ? '発表ずみ' : 'Presented'}
                  </span>
                )}
              </div>

              {/* Bottom-Left Hero Stage Controls */}
              <div className="absolute bottom-4 left-4 z-10 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCloseSpotlight(false)}
                  className="h-10 px-4 rounded-xl bg-white/90 hover:bg-white text-slate-950 font-black text-xs sm:text-sm shadow-lg flex items-center gap-1.5"
                >
                  <ArrowLeft size={16} />
                  <span>{isJa ? 'カウンターにもどる' : 'Back to Counter'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHeroRotating((r) => !r)}
                  className="h-10 px-3 rounded-xl bg-slate-950/75 hover:bg-slate-900 border border-white/20 text-white font-black text-xs flex items-center gap-1.5"
                >
                  {heroRotating ? <Pause size={15} /> : <Play size={15} />}
                  <span className="hidden sm:inline">
                    {heroRotating ? (isJa ? '停止' : 'Pause') : isJa ? '回転' : 'Spin'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setHeroCameraPreset((p) => (p === 'hero' ? 'top' : 'hero'))
                  }
                  className="h-10 px-3 rounded-xl bg-slate-950/75 hover:bg-slate-900 border border-white/20 text-white font-black text-xs flex items-center gap-1.5"
                >
                  <Eye size={15} />
                  <span className="hidden sm:inline">
                    {heroCameraPreset === 'top'
                      ? isJa
                        ? '横から'
                        : 'Angle'
                      : isJa
                      ? '上から'
                      : 'Top View'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    heroStageRef.current?.triggerConfettiBurst();
                    soundEffects.playFanfare();
                  }}
                  className="h-10 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1"
                  title={isJa ? '紙ふぶき！' : 'Celebrate!'}
                >
                  <span>🎉</span>
                </button>
              </div>
            </div>

            {/* Right: Gourmet Presentation Panel (Toppings + Unit 7 Cues + Navigation) */}
            <aside className="h-[44%] md:h-full md:w-[370px] lg:w-[410px] bg-slate-950/92 border-t md:border-t-0 md:border-l border-amber-500/30 p-4 flex flex-col justify-between gap-3 text-white overflow-hidden shrink-0">
              <div className="space-y-4 overflow-y-auto pr-1 flex-1 min-h-0">
                {/* Interactive Toppings (Click to Pulse in 3D + Speak!) */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-black uppercase tracking-wider text-amber-300">
                      {isJa
                        ? 'トッピング（タップで3D強調＆発音）'
                        : 'Toppings (Tap to Pulse & Speak)'}
                    </span>
                    <span className="text-xs font-bold text-slate-400">
                      {spotlightToppings.length}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {spotlightToppings.map((item) => {
                      const active = studioState.highlightedToppingId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handlePulseTopping(item)}
                          className={`px-3 py-2 rounded-xl border-2 text-xs sm:text-sm font-black transition-all active:scale-95 flex items-center gap-1.5 ${
                            active
                              ? 'bg-amber-400 text-slate-950 border-white scale-105 shadow-lg'
                              : 'bg-slate-900 border-slate-700 hover:border-amber-400 text-white'
                          }`}
                        >
                          <span>{item.emoji}</span>
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Unit 7 Class Prompt & Script Reference */}
                <div className="rounded-2xl bg-slate-900 border border-amber-500/30 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-amber-400">
                      {studioState.scriptStyle === 'qa'
                        ? isJa
                          ? 'みんなのセリフ (Q&A)'
                          : 'Class Q&A Prompts'
                        : isJa
                        ? '児童の発表台本 (iPad表示中)'
                        : 'Student Script (Live on iPad)'}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {spotlightScriptLines.map((seg, idx) => (
                      <div
                        key={idx}
                        className={`rounded-xl px-3 py-2 text-sm font-bold leading-snug ${
                          seg.speaker === 'CLASS'
                            ? 'bg-amber-500/20 border border-amber-400/50 text-amber-100'
                            : 'bg-slate-800/90 text-slate-200'
                        }`}
                      >
                        <span className="text-[10px] font-black uppercase tracking-wider text-amber-300 mr-1.5">
                          [{isJa ? seg.speakerLabelJa : seg.speakerLabelEn}]
                        </span>
                        &ldquo;{seg.text}&rdquo;
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Spotlight Action Footer */}
              <div className="pt-3 border-t border-slate-800 shrink-0 space-y-2">
                <button
                  type="button"
                  onClick={() => handleCloseSpotlight(true)}
                  className="h-12 w-full rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm sm:text-base shadow-lg flex items-center justify-center gap-2"
                >
                  <CheckCircle2 size={20} />
                  <span>
                    {isJa
                      ? '発表完了！カウンターにもどる'
                      : 'Done! Mark Presented & Return'}
                  </span>
                </button>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={orders.length <= 1}
                    onClick={() => handleStepSpotlight(-1)}
                    className="h-10 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white font-black text-xs flex items-center justify-center gap-1"
                  >
                    <ChevronLeft size={16} />
                    <span>{isJa ? '前へ' : 'Prev'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={orders.length <= 1}
                    onClick={handleRandomPick}
                    className="h-10 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-black text-xs flex items-center justify-center gap-1"
                  >
                    <Dices size={15} />
                    <span>{isJa ? '次ランダム' : 'Next Random'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={orders.length <= 1}
                    onClick={() => handleStepSpotlight(1)}
                    className="h-10 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white font-black text-xs flex items-center justify-center gap-1"
                  >
                    <span>{isJa ? '次へ' : 'Next'}</span>
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </aside>
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* ENLARGED QR CODE & JOIN INFO MODAL                                  */}
      {/* =================================================================== */}
      {isQrModalOpen && roomCode && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setIsQrModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl rounded-3xl bg-white dark:bg-slate-900 border-4 border-amber-400 p-6 shadow-2xl grid grid-cols-1 sm:grid-cols-2 gap-6 items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col items-center">
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt="Join QR Code"
                  className="w-60 h-60 rounded-2xl border-2 border-slate-200 bg-white p-2"
                />
              )}
            </div>
            <div className="space-y-4 text-center sm:text-left">
              <div>
                <div className="text-xs font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  {isJa ? '3Dパフェ＆ピザ工房 ルームPIN' : '3D Studio Room PIN'}
                </div>
                <div className="text-5xl font-black tracking-[0.2em] text-slate-900 dark:text-white mt-1 tabular-nums">
                  {roomCode}
                </div>
              </div>
              <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
                {isJa
                  ? 'iPadのカメラでQRコードを読み取るか、ポータルの「ゲームに参加」ボタンをタップしてね！'
                  : 'Scan with iPad Camera, enter this 4-digit PIN, or tap the Live Room banner in the Student Portal.'}
              </p>
              <button
                type="button"
                onClick={() => setIsQrModalOpen(false)}
                className="h-11 w-full rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-black text-sm"
              >
                {isJa ? 'とじる' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Instructions Modal */}
      <ParfaitPizzaInstructionsModal
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
      />
    </div>
  );
};
