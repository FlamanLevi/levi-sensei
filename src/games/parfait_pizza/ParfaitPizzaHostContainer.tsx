import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Dices,
  Eye,
  Flame,
  HelpCircle,
  Layers,
  Lock,
  Moon,
  Pause,
  Play,
  QrCode,
  Radio,
  RotateCcw,
  Sparkles,
  Sun,
  Tv,
  Unlock,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useClassroom } from '@/context/ClassroomContext';
import { buildCompactRoomJoinUrl } from '@/types/roster';
import { soundEffects } from '@/services/soundEffects';
import {
  DEFAULT_PARFAIT_SCOOPS,
  buildIntroScriptLines,
  buildQaScriptLines,
  formatSpokenToppingPhrase,
  getBurgerDrinkDef,
  getBurgerExtraDef,
  getBurgerProteinDef,
  getBurgerSauceDef,
  getBurgerSideDef,
  getBurgerVeggieDef,
  getGroupedIceCreamFlavors,
  getGroupedToppings,
  normalizeBurgerConfig,
  type DishType,
  type GroupedToppingCount,
  type IceCreamFlavorDefinition,
  type ScriptStyle,
  type ToppingDefinition,
} from './orderRules';
import type { ParfaitPizzaOrder } from './types';
import type { ProjectedDishSlot } from './scene/BistroShowcaseStage';
import { IceCreamParlorStage } from './scene/IceCreamParlorStage';
import { PizzeriaDiningStage } from './scene/PizzeriaDiningStage';
import { BurgerDinerStage } from './scene/BurgerDinerStage';
import { CulinaryStage, type CameraPreset } from './scene/CulinaryStage';
import { useParfaitPizzaHostRoom } from './useParfaitPizzaRoom';
import { ParfaitPizzaInstructionsModal } from './ParfaitPizzaInstructionsModal';
import { ParfaitPizzaStreamABuilder } from './ParfaitPizzaStreamABuilder';

interface ParfaitPizzaHostContainerProps {
  onExit: () => void;
  onRegisterExit?: (fn: (() => void) | null) => void;
}

type ShelfFilter = 'ALL' | 'UNPRESENTED';

function formatSeatLabel(order: ParfaitPizzaOrder, isJa: boolean): string {
  if (typeof order.attendanceNumber === 'number' && order.attendanceNumber > 0) {
    return isJa ? `${order.attendanceNumber}番` : `#${order.attendanceNumber}`;
  }
  if (order.attendanceNumber === 0) {
    return isJa ? '00番' : '#00';
  }
  return Array.from((order.nickname || '?').trim()).slice(0, 6).join('');
}

function formatSeatFlagLabel(order: ParfaitPizzaOrder): string {
  if (typeof order.attendanceNumber === 'number' && order.attendanceNumber >= 0) {
    return `#${order.attendanceNumber}`;
  }
  return Array.from((order.nickname || 'Chef').trim()).slice(0, 8).join('');
}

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

  // Delivery mode: STREAM_B (Multi-iPad Room) vs STREAM_A (Front TV Whole-Class Builder)
  const [deliveryMode, setDeliveryMode] = useState<'STREAM_B' | 'STREAM_A'>('STREAM_B');

  // Venue Chooser state: null = Venue Chooser screen; 'parfait' = Ice Cream Parlor; 'pizza' = Trattoria Pizzeria
  const [selectedVenue, setSelectedVenue] = useState<DishType | null>(null);

  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isMiniQrDismissed, setIsMiniQrDismissed] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(() => soundEffects.isMuted());
  const [shelfFilter, setShelfFilter] = useState<ShelfFilter>('ALL');

  const [projectedSlots, setProjectedSlots] = useState<ProjectedDishSlot[]>([]);

  // Fair Random Roulette state
  const [isSpinningRoulette, setIsSpinningRoulette] = useState(false);
  const [rouletteHighlightId, setRouletteHighlightId] = useState<string | null>(null);
  const rouletteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Hero Spotlight camera/spin/cheese/exploded controls
  const [heroRotating, setHeroRotating] = useState(true);
  const [heroCameraPreset, setHeroCameraPreset] = useState<CameraPreset>('hero');
  const [heroCheeseOpacityPct, setHeroCheeseOpacityPct] = useState<number>(100);
  const [heroBurgerExploded, setHeroBurgerExploded] = useState(false);

  // Launch chosen venue in either Stream A (Front TV Builder) or Stream B (Live Multi-iPad Room)
  const handleOpenVenue = useCallback(
    async (venue: DishType) => {
      soundEffects.playChime();
      setSelectedVenue(venue);
      setShelfFilter('ALL');
      setIsMiniQrDismissed(false);
      if (deliveryMode === 'STREAM_B') {
        await createRoom(activeSchool, activeClassId, {
          dishAllowMode: venue,
        });
      }
    },
    [deliveryMode, activeSchool, activeClassId, createRoom]
  );

  // Toggle Stream A (Front TV) <-> Stream B (Multi-iPad) live from the header
  const handleSwitchDeliveryMode = useCallback(
    async (nextMode: 'STREAM_A' | 'STREAM_B') => {
      if (nextMode === deliveryMode) return;
      soundEffects.playTick();
      setDeliveryMode(nextMode);
      if (nextMode === 'STREAM_B' && selectedVenue && !roomCode) {
        await createRoom(activeSchool, activeClassId, {
          dishAllowMode: selectedVenue,
        });
      }
    },
    [deliveryMode, selectedVenue, roomCode, createRoom, activeSchool, activeClassId]
  );

  // Switch venue cleanly mid-session (e.g. Parfait Shop -> Trattoria Pizzeria for Round 2)
  const handleSwitchVenue = useCallback(
    async (nextVenue: DishType) => {
      if (nextVenue === selectedVenue) return;
      soundEffects.playReveal();
      setSelectedVenue(nextVenue);
      setShelfFilter('ALL');
      setProjectedSlots([]);
      if (roomCode) {
        await setSpotlight(null);
        await updateStudioState({ dishAllowMode: nextVenue });
      }
    },
    [selectedVenue, roomCode, setSpotlight, updateStudioState]
  );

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

  // Generate compact QR Alphanumeric Mode v2 (25×25) @ Medium (15%) ECC matching QuizHostLobby
  useEffect(() => {
    if (!roomCode) {
      setQrDataUrl(null);
      return;
    }
    const directJoinUrl = buildCompactRoomJoinUrl(
      window.location.origin,
      roomCode,
      activeSchool,
      activeClassId
    );

    QRCode.toDataURL(directJoinUrl, {
      width: 560,
      margin: 4,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => {});
  }, [roomCode, activeSchool, activeClassId]);

  // Filter orders to the active venue's dish (keeps Parfaits in the Parlor & Pizzas in the Pizzeria!)
  const venueOrders = useMemo(() => {
    if (!selectedVenue) return [];
    return orders
      .filter((o) => o.dish === selectedVenue)
      .sort((a, b) => {
        const sa = a.attendanceNumber ?? 999;
        const sb = b.attendanceNumber ?? 999;
        if (sa !== sb) return sa - sb;
        return (a.submittedAt || 0) - (b.submittedAt || 0);
      });
  }, [orders, selectedVenue]);

  // Play gentle pop whenever a new student order lands in the active venue
  const prevOrderCountRef = useRef(0);
  useEffect(() => {
    if (venueOrders.length > prevOrderCountRef.current && prevOrderCountRef.current >= 0) {
      if (venueOrders.length - prevOrderCountRef.current === 1) {
        soundEffects.playPopcornPop();
      } else if (venueOrders.length > 0) {
        soundEffects.playChime();
      }
    }
    prevOrderCountRef.current = venueOrders.length;
  }, [venueOrders.length]);

  const visibleOrders = useMemo(() => {
    if (shelfFilter === 'UNPRESENTED') {
      return venueOrders.filter((o) => !studioState.presentedIds[o.playerId]);
    }
    return venueOrders;
  }, [venueOrders, shelfFilter, studioState.presentedIds]);

  const presentedCount = useMemo(
    () => venueOrders.filter((o) => studioState.presentedIds[o.playerId]).length,
    [venueOrders, studioState.presentedIds]
  );

  const spotlightOrder: ParfaitPizzaOrder | null = useMemo(() => {
    if (!studioState.spotlightPlayerId) return null;
    return venueOrders.find((o) => o.playerId === studioState.spotlightPlayerId) || null;
  }, [venueOrders, studioState.spotlightPlayerId]);

  const isSpotlightMode = Boolean(spotlightOrder);

  // =========================================================================
  // TIER 1: DEDICATED FULL-3D VENUE STAGE (Parlor / Pizzeria / Retro Diner)
  // =========================================================================
  const showcaseHostRef = useRef<HTMLDivElement | null>(null);
  const showcaseStageRef = useRef<
    IceCreamParlorStage | PizzeriaDiningStage | BurgerDinerStage | null
  >(null);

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
    if (!el || !selectedVenue || isSpotlightMode || deliveryMode === 'STREAM_A') return;

    const callbacks = {
      onSelectOrder: (pid: string) => handleSelectOrderRef.current(pid),
      onProjectedSlots: (slots: ProjectedDishSlot[]) => setProjectedSlots(slots),
    };

    const stage =
      selectedVenue === 'parfait'
        ? new IceCreamParlorStage(el, callbacks)
        : selectedVenue === 'burger'
        ? new BurgerDinerStage(el, callbacks)
        : new PizzeriaDiningStage(el, callbacks);

    showcaseStageRef.current = stage;
    stage.updateOrders(visibleOrders, studioState.presentedIds, rouletteHighlightId);

    return () => {
      stage.dispose();
      showcaseStageRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedVenue, isSpotlightMode, deliveryMode]);

  useEffect(() => {
    showcaseStageRef.current?.updateOrders(
      visibleOrders,
      studioState.presentedIds,
      rouletteHighlightId
    );
  }, [visibleOrders, studioState.presentedIds, rouletteHighlightId]);

  // =========================================================================
  // TIER 2: GOURMET HERO SPOTLIGHT STAGE (Parlor Counter / Brick-Oven / Retro Diner!)
  // =========================================================================
  const heroHostRef = useRef<HTMLDivElement | null>(null);
  const heroStageRef = useRef<CulinaryStage | null>(null);

  useEffect(() => {
    const el = heroHostRef.current;
    if (!el || !spotlightOrder || deliveryMode === 'STREAM_A') return;

    setHeroCheeseOpacityPct(100);
    setHeroBurgerExploded(false);
    const flagLabel = formatSeatFlagLabel(spotlightOrder);
    const stage = new CulinaryStage(
      el,
      {
        stageMode: 'finalized',
        dish: spotlightOrder.dish,
        selectedToppings: spotlightOrder.toppings,
        selectedIceCream:
          spotlightOrder.dish === 'parfait'
            ? spotlightOrder.iceCreamFlavors || DEFAULT_PARFAIT_SCOOPS
            : undefined,
        burgerConfig:
          spotlightOrder.dish === 'burger'
            ? normalizeBurgerConfig(spotlightOrder.burgerConfig)
            : undefined,
        burgerShowTopBun: spotlightOrder.dish === 'burger' ? true : undefined,
        burgerShowTray: spotlightOrder.dish === 'burger' ? true : undefined,
        burgerExploded: false,
        isRotating: heroRotating,
        cameraPreset: heroCameraPreset,
        hoverDish: null,
        studentName: flagLabel,
        bakedCheeseOpacity: 1,
      },
      {
        isStudentView: false,
        heroMode: true,
        isDarkTheme: isDark,
      }
    );
    heroStageRef.current = stage;

    const t = setTimeout(() => {
      stage.triggerConfettiBurst();
    }, 260);

    return () => {
      clearTimeout(t);
      stage.dispose();
      heroStageRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spotlightOrder?.playerId, deliveryMode]);

  useEffect(() => {
    if (!spotlightOrder || !heroStageRef.current) return;
    heroStageRef.current.updateState({
      stageMode: 'finalized',
      dish: spotlightOrder.dish,
      selectedToppings: spotlightOrder.toppings,
      selectedIceCream:
        spotlightOrder.dish === 'parfait'
          ? spotlightOrder.iceCreamFlavors || DEFAULT_PARFAIT_SCOOPS
          : undefined,
      burgerConfig:
        spotlightOrder.dish === 'burger'
          ? normalizeBurgerConfig(spotlightOrder.burgerConfig)
          : undefined,
      burgerShowTopBun: spotlightOrder.dish === 'burger' ? true : undefined,
      burgerShowTray: spotlightOrder.dish === 'burger' ? true : undefined,
      burgerExploded: spotlightOrder.dish === 'burger' && heroBurgerExploded,
      isRotating: heroRotating,
      cameraPreset: heroCameraPreset,
      hoverDish: null,
      studentName: formatSeatFlagLabel(spotlightOrder),
      bakedCheeseOpacity: spotlightOrder.dish === 'pizza' ? heroCheeseOpacityPct / 100 : 1,
    });
  }, [spotlightOrder, heroRotating, heroCameraPreset, heroCheeseOpacityPct, heroBurgerExploded]);

  // =========================================================================
  // FAIR RANDOM PICKER ROULETTE (Skips already-presented students!)
  // =========================================================================
  const handleRandomPick = useCallback(() => {
    if (venueOrders.length === 0 || isSpinningRoulette) return;

    const unpresented = venueOrders.filter((o) => !studioState.presentedIds[o.playerId]);
    const pool = unpresented.length > 0 ? unpresented : venueOrders;
    const winner = pool[Math.floor(Math.random() * pool.length)];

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

    setIsSpinningRoulette(true);
    setShelfFilter('ALL');
    const totalSteps = Math.min(18, Math.max(10, pool.length + 6));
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
      const delay = 60 + Math.pow(step / totalSteps, 2) * 185;
      rouletteTimerRef.current = setTimeout(runStep, delay);
    };

    runStep();
  }, [
    venueOrders,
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
      if (!spotlightOrder || venueOrders.length <= 1) return;
      const idx = venueOrders.findIndex((o) => o.playerId === spotlightOrder.playerId);
      if (idx < 0) return;
      const next = venueOrders[(idx + delta + venueOrders.length) % venueOrders.length];
      soundEffects.playReveal();
      setHeroCameraPreset('hero');
      void setSpotlight(next.playerId);
    },
    [spotlightOrder, venueOrders, setSpotlight]
  );

  const handlePulseTopping = useCallback(
    (item: ToppingDefinition, count = 1) => {
      heroStageRef.current?.pulseTopping(item.id);
      void pulseTopping(item.id);
      soundEffects.playPopcornPop();

      if (!isMuted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(formatSpokenToppingPhrase(item, count));
          u.lang = 'en-US';
          u.rate = 0.92;
          window.speechSynthesis.speak(u);
        } catch {}
      }
    },
    [pulseTopping, isMuted]
  );

  const handleSpeakIceCreamFlavor = useCallback(
    (flavor: IceCreamFlavorDefinition, count: number) => {
      soundEffects.playTick();
      if (!isMuted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const phrase =
            count > 1
              ? `${count} scoops of ${flavor.spokenName} ice cream`
              : `${flavor.spokenName} ice cream`;
          const u = new SpeechSynthesisUtterance(phrase);
          u.lang = 'en-US';
          u.rate = 0.92;
          window.speechSynthesis.speak(u);
        } catch {}
      }
    },
    [isMuted]
  );

  const handleSpeakBurgerItem = useCallback(
    (spokenText: string, layerKey?: string) => {
      if (layerKey) {
        heroStageRef.current?.pulseBurgerLayer(layerKey);
      }
      soundEffects.playPopcornPop();
      if (!isMuted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(spokenText);
          u.lang = 'en-US';
          u.rate = 0.92;
          window.speechSynthesis.speak(u);
        } catch {}
      }
    },
    [isMuted]
  );

  const handleToggleMute = () => {
    const next = !isMuted;
    soundEffects.setMuted(next);
    setIsMuted(next);
  };

  const spotlightToppings: GroupedToppingCount[] = useMemo(() => {
    if (!spotlightOrder) return [];
    return getGroupedToppings(spotlightOrder.dish, spotlightOrder.toppings);
  }, [spotlightOrder]);

  const spotlightIceCream = useMemo(() => {
    if (!spotlightOrder || spotlightOrder.dish !== 'parfait') return [];
    const flavors =
      spotlightOrder.iceCreamFlavors && spotlightOrder.iceCreamFlavors.length > 0
        ? spotlightOrder.iceCreamFlavors
        : DEFAULT_PARFAIT_SCOOPS;
    return getGroupedIceCreamFlavors(flavors);
  }, [spotlightOrder]);

  const spotlightBurgerChips = useMemo(() => {
    if (!spotlightOrder || spotlightOrder.dish !== 'burger') return [];
    const cfg = normalizeBurgerConfig(spotlightOrder.burgerConfig);
    const chips: Array<{
      key: string;
      emoji: string;
      label: string;
      badge?: string;
      spokenText: string;
      layerKey?: string;
    }> = [];
    const protein = getBurgerProteinDef(cfg.protein);
    const sizePrefix = cfg.pattyCount === 3 ? 'triple ' : cfg.pattyCount === 2 ? 'double ' : '';
    chips.push({
      key: `protein_${protein.id}`,
      emoji: protein.emoji,
      label: protein.label,
      badge: cfg.pattyCount > 1 ? `×${cfg.pattyCount}` : undefined,
      spokenText: `${sizePrefix}${protein.spokenName} patty`,
      layerKey: 'patty_0',
    });
    for (const exId of cfg.extras) {
      const def = getBurgerExtraDef(exId);
      if (def) {
        chips.push({
          key: `extra_${def.id}`,
          emoji: def.emoji,
          label: def.label,
          spokenText: def.spokenName,
          layerKey: `extra_${def.id}`,
        });
      }
    }
    for (const vId of cfg.veggies) {
      const def = getBurgerVeggieDef(vId);
      if (def) {
        chips.push({
          key: `veggie_${def.id}`,
          emoji: def.emoji,
          label: def.label,
          spokenText: def.spokenName,
          layerKey: `veggie_${def.id}`,
        });
      }
    }
    for (const sId of cfg.sauces) {
      const def = getBurgerSauceDef(sId);
      if (def) {
        chips.push({
          key: `sauce_${def.id}`,
          emoji: def.emoji,
          label: def.label,
          spokenText: def.spokenName,
          layerKey: `sauce_${def.id}`,
        });
      }
    }
    if (cfg.side) {
      const def = getBurgerSideDef(cfg.side);
      if (def) {
        chips.push({
          key: `side_${def.id}`,
          emoji: def.emoji,
          label: def.label,
          spokenText: def.spokenName,
        });
      }
    }
    if (cfg.drink) {
      const def = getBurgerDrinkDef(cfg.drink);
      if (def) {
        chips.push({
          key: `drink_${def.id}`,
          emoji: def.emoji,
          label: def.label,
          spokenText: def.spokenName,
        });
      }
    }
    return chips;
  }, [spotlightOrder]);

  const spotlightScriptLines = useMemo(() => {
    if (!spotlightOrder) return [];
    return studioState.scriptStyle === 'qa'
      ? buildQaScriptLines(
          spotlightOrder.dish,
          spotlightOrder.toppings,
          spotlightOrder.iceCreamFlavors,
          spotlightOrder.burgerConfig
        )
      : buildIntroScriptLines(
          spotlightOrder.dish,
          spotlightOrder.toppings,
          undefined,
          spotlightOrder.iceCreamFlavors,
          spotlightOrder.burgerConfig
        );
  }, [spotlightOrder, studioState.scriptStyle]);

  // =========================================================================
  // VENUE CHOOSER SCREEN (3-Column Landscape Setup — Parlor / Pizzeria / Diner)
  // =========================================================================
  if (!selectedVenue) {
    return (
      <div className="fixed inset-0 z-40 h-dvh w-screen overflow-hidden bg-gradient-to-br from-rose-50 via-amber-50/70 to-emerald-50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 flex flex-col select-none">
        {/* Compact Zero-Shift Header */}
        <header className="h-14 px-4 bg-white/95 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => void handleExit()}
              className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-1.5 text-xs font-black shrink-0"
            >
              <ArrowLeft size={16} />
              <span>{isJa ? 'もどる' : 'Hub'}</span>
            </button>
            <span className="text-xl shrink-0">🍨🍕🍔</span>
            <h1 className="font-black text-base sm:text-lg text-slate-900 dark:text-white truncate">
              {isJa ? (
                <>
                  3Dパフェ・ピザ＆バーガー<ruby>工房<rt>こうぼう</rt></ruby> — お<ruby>店<rt>みせ</rt></ruby>をえらぼう
                </>
              ) : (
                '3D Parfait, Pizza & Burger Studio — Choose Today’s Shop'
              )}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
            <button
              type="button"
              onClick={() => setIsHelpOpen(true)}
              className="h-9 w-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center"
            >
              <HelpCircle size={16} />
            </button>
            <button
              type="button"
              onClick={() => setLanguage(isJa ? 'en' : 'ja')}
              className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-black text-slate-800 dark:text-slate-100"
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

        {/* Main 3-Column Landscape Venue Chooser */}
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-4 sm:p-6 overflow-y-auto">
          <div className="w-full max-w-6xl space-y-4">
            <div className="text-center space-y-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-xs font-black uppercase tracking-wider">
                Let&apos;s Try! 2 · Here We Go! 5 · What do you want? / What would you like?
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
                {isJa ? (
                  <>
                    <ruby>今日<rt>きょう</rt></ruby>はどのお<ruby>店<rt>みせ</rt></ruby>をオープンする？
                  </>
                ) : (
                  'Which 3D Shop Are We Opening Today?'
                )}
              </h2>

              {/* Stream A (Front TV Solo Builder) vs Stream B (Multi-iPad Classroom Room) Toggle */}
              <div className="inline-flex items-center gap-1 rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 p-1 shadow-sm">
                <button
                  type="button"
                  onClick={() => {
                    soundEffects.playTick();
                    setDeliveryMode('STREAM_B');
                  }}
                  className={`h-10 px-4 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center gap-1.5 whitespace-nowrap ${
                    deliveryMode === 'STREAM_B'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Radio size={15} />
                  <span>
                    {isJa ? 'Stream B · みんなのiPadで参加' : 'Stream B · Multi-iPad Room'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEffects.playTick();
                    setDeliveryMode('STREAM_A');
                  }}
                  className={`h-10 px-4 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center gap-1.5 whitespace-nowrap ${
                    deliveryMode === 'STREAM_A'
                      ? 'bg-amber-500 text-slate-950 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Tv size={15} />
                  <span>
                    {isJa ? 'Stream A · テレビだけで操作' : 'Stream A · Front TV Only'}
                  </span>
                </button>
              </div>

              <p className="text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-400">
                {deliveryMode === 'STREAM_A'
                  ? isJa
                    ? 'テレビ画面でトッピングをえらんで「ちゅうもんをだす」を押すと、豪華な3D料理が大きく映ります！'
                    : 'Build directly on the Front TV with ingredient buttons—tap Submit Order to minimize controls and showcase the fancied-up 3D dish!'
                  : isJa
                  ? '1クラス最大40人までゆったり表示！途中でテレビ操作や別のお店に切りかえることもできます。'
                  : 'Purpose-built 3D stages sized cleanly for up to 40 students. Switch shops or modes anytime.'}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
              {/* Venue 1: Ice Cream Parlor */}
              <button
                type="button"
                onClick={() => void handleOpenVenue('parfait')}
                className="group relative rounded-3xl border-4 border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 p-5 text-left shadow-xl hover:-translate-y-1.5 hover:border-rose-500 hover:shadow-2xl transition-all flex flex-col justify-between overflow-hidden"
              >
                <div className="absolute inset-x-0 top-0 h-3 bg-gradient-to-r from-rose-400 via-pink-300 to-emerald-300" />
                <div className="space-y-2.5 pt-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="w-14 h-14 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border-2 border-rose-200 dark:border-rose-800 flex items-center justify-center text-3xl shadow-sm">
                      🍨
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 text-[11px] font-black">
                      {isJa ? 'アイス10種＋くだもの9種' : '10 Scoops · 9 Fruits'}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                      {isJa ? 'アイスクリーム・パーラー' : 'Ice Cream Parlor'}
                    </h3>
                    <p className="mt-1 text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300 leading-relaxed">
                      {isJa
                        ? '10種類のアイスから1〜3こ選び、くだものを載せて完成！後ろの4段ショーケースに全員の3Dパフェが並びます。'
                        : 'Pick 1–3 custom ice cream scoops and bouncy fruit toppings. Up to 40 3D parfaits light up the 4-tier parlor display wall!'}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {['🍨 10 Flavors', '🍓 Strawberries', '🍌 Bananas', '🥝 Kiwis', '🍑 Peaches'].map(
                      (tag) => (
                        <span
                          key={tag}
                          className="px-2 py-0.5 rounded-lg bg-rose-50 dark:bg-slate-800 text-rose-800 dark:text-rose-200 text-[11px] font-black"
                        >
                          {tag}
                        </span>
                      )
                    )}
                  </div>
                </div>

                <div className="mt-5 h-12 w-full rounded-2xl bg-rose-600 group-hover:bg-rose-500 text-white font-black text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg transition-colors">
                  <span>{isJa ? 'パーラーをオープン！' : 'Open Ice Cream Parlor'}</span>
                  <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
                </div>
              </button>

              {/* Venue 2: Old-World Trattoria Pizzeria */}
              <button
                type="button"
                onClick={() => void handleOpenVenue('pizza')}
                className="group relative rounded-3xl border-4 border-emerald-400 dark:border-emerald-700 bg-white dark:bg-slate-900 p-5 text-left shadow-xl hover:-translate-y-1.5 hover:border-emerald-600 hover:shadow-2xl transition-all flex flex-col justify-between overflow-hidden"
              >
                <div className="absolute inset-x-0 top-0 h-3 bg-gradient-to-r from-red-600 via-white to-emerald-600" />
                <div className="space-y-2.5 pt-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border-2 border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-3xl shadow-sm">
                      🍕
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[11px] font-black">
                      {isJa ? 'やさい＋ソーセージ' : '9 Veggies + Sausage'}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                      {isJa ? '石窯ピッツェリア' : 'Trattoria Pizzeria'}
                    </h3>
                    <p className="mt-1 text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300 leading-relaxed">
                      {isJa
                        ? '厨房の窓に並んだ出席番号チケットを選ぶと、石窯キッチンに切りかわってトロトロチーズの焼き立てピザが登場！'
                        : 'Pick mystery seat-number tickets off the pass-through wire to pull sizzling melted-cheese pizzas straight out of the stone oven!'}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {['🍅 Tomatoes', '🫑 Peppers', '🍄 Mushrooms', '🌽 Corn', '🌭 Sausage'].map(
                      (tag) => (
                        <span
                          key={tag}
                          className="px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-slate-800 text-emerald-800 dark:text-emerald-200 text-[11px] font-black"
                        >
                          {tag}
                        </span>
                      )
                    )}
                  </div>
                </div>

                <div className="mt-5 h-12 w-full rounded-2xl bg-emerald-600 group-hover:bg-emerald-500 text-white font-black text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg transition-colors">
                  <Flame size={18} />
                  <span>{isJa ? 'ピッツェリアをオープン！' : 'Open Trattoria Pizzeria'}</span>
                  <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
                </div>
              </button>

              {/* Venue 3: Retro Burger Diner */}
              <button
                type="button"
                onClick={() => void handleOpenVenue('burger')}
                className="group relative rounded-3xl border-4 border-red-400 dark:border-red-700 bg-white dark:bg-slate-900 p-5 text-left shadow-xl hover:-translate-y-1.5 hover:border-red-600 hover:shadow-2xl transition-all flex flex-col justify-between overflow-hidden"
              >
                <div className="absolute inset-x-0 top-0 h-3 bg-gradient-to-r from-red-600 via-amber-400 to-red-600" />
                <div className="space-y-2.5 pt-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="w-14 h-14 rounded-2xl bg-red-50 dark:bg-red-950/60 border-2 border-red-200 dark:border-red-800 flex items-center justify-center text-3xl shadow-sm">
                      🍔
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300 text-[11px] font-black">
                      {isJa ? '3ステップ＋コンボ自由' : '3-Step Stack + Combo'}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                      {isJa ? 'レトロ・バーガーダイナー' : 'Retro Burger Diner'}
                    </h3>
                    <p className="mt-1 text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300 leading-relaxed">
                      {isJa
                        ? 'パティ1〜3枚・チーズ・やさい・ソースを積み上げ、お好みでサイド＆ドリンク付き！発表時は中身を開いて見られます。'
                        : 'Stack 1–3 bouncy patties, extras, veggies & sauces plus optional fries & drinks—with Hero Exploded View to peek inside!'}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {['🥩 Beef', '🍗 Chicken', '🐟 Fish', '🌶️ Jalapeño', '🍟 Fries', '🫧 Ramune'].map(
                      (tag) => (
                        <span
                          key={tag}
                          className="px-2 py-0.5 rounded-lg bg-red-50 dark:bg-slate-800 text-red-800 dark:text-red-200 text-[11px] font-black"
                        >
                          {tag}
                        </span>
                      )
                    )}
                  </div>
                </div>

                <div className="mt-5 h-12 w-full rounded-2xl bg-red-600 group-hover:bg-red-500 text-white font-black text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg transition-colors">
                  <span>{isJa ? 'バーガーダイナーをオープン！' : 'Open Retro Burger Diner'}</span>
                  <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
                </div>
              </button>
            </div>
          </div>
        </div>

        <ParfaitPizzaInstructionsModal
          isOpen={isHelpOpen}
          onClose={() => setIsHelpOpen(false)}
        />
      </div>
    );
  }

  const isParlor = selectedVenue === 'parfait';
  const isDiner = selectedVenue === 'burger';
  const isStreamA = deliveryMode === 'STREAM_A';

  return (
    <div className="fixed inset-0 z-40 h-dvh w-screen overflow-hidden bg-slate-950 flex flex-col select-none">
      {/* =================================================================== */}
      {/* ZERO-SHIFT BILINGUAL FRONT TV HEADER                                */}
      {/* =================================================================== */}
      <header className="h-14 px-3 sm:px-4 bg-white/95 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 z-30 shadow-xs">
        {/* Left: Exit + Venue Title + Stream B Room PIN & Order Counter */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => void handleExit()}
            className="h-9 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center gap-1 text-xs font-black shrink-0"
          >
            <ArrowLeft size={16} />
            <span className="hidden lg:inline">{isJa ? 'もどる' : 'Hub'}</span>
          </button>

          <span className="text-xl shrink-0">
            {isParlor ? '🍨' : isDiner ? '🍔' : '🍕'}
          </span>
          <h1 className="font-black text-sm sm:text-base text-slate-900 dark:text-white truncate">
            {isParlor
              ? isJa
                ? 'アイスクリーム・パーラー'
                : 'Ice Cream Parlor'
              : isDiner
              ? isJa
                ? 'バーガーダイナー'
                : 'Retro Burger Diner'
              : isJa
              ? '石窯ピッツェリア'
              : 'Trattoria Pizzeria'}
          </h1>

          {!isStreamA && roomCode && (
            <button
              type="button"
              onClick={() => setIsQrModalOpen(true)}
              className="h-8 px-2.5 rounded-xl bg-amber-100 dark:bg-amber-900/50 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 font-black text-xs flex items-center gap-1.5 shrink-0 hover:bg-amber-200 transition-colors"
            >
              <QrCode size={14} />
              <span>PIN: {roomCode}</span>
            </button>
          )}

          {!isStreamA && (
            <span className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-xs font-black shrink-0 tabular-nums">
              <Users size={13} />
              <span>
                {venueOrders.length} / {Math.max(connectedCount, venueOrders.length)}{' '}
                {isJa ? '注文' : 'Orders'}
              </span>
            </span>
          )}
        </div>

        {/* Center: Stream A / B Switcher + Venue Switcher + (Stream B Script & Lock) */}
        <div className="hidden md:flex items-center gap-1.5 shrink-0 flex-nowrap">
          {/* Stream A (Front TV Solo) vs Stream B (Multi-iPad) Toggle */}
          <div className="flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => void handleSwitchDeliveryMode('STREAM_A')}
              className={`h-7 px-2.5 rounded-lg text-xs font-black transition-all flex items-center gap-1 whitespace-nowrap ${
                isStreamA
                  ? 'bg-amber-500 text-slate-950 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
              title={isJa ? 'テレビだけで操作 (Stream A)' : 'Front TV Builder Only (Stream A)'}
            >
              <Tv size={13} />
              <span>{isJa ? 'TV' : 'Stream A'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSwitchDeliveryMode('STREAM_B')}
              className={`h-7 px-2.5 rounded-lg text-xs font-black transition-all flex items-center gap-1 whitespace-nowrap ${
                !isStreamA
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
              title={isJa ? 'みんなのiPadで参加 (Stream B)' : 'Multi-iPad Classroom Room (Stream B)'}
            >
              <Radio size={13} />
              <span>{isJa ? 'iPad' : 'Stream B'}</span>
            </button>
          </div>

          {/* Quick Venue Switcher (Parlor / Pizzeria / Diner) */}
          <div className="flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => void handleSwitchVenue('parfait')}
              className={`h-7 px-2 rounded-lg text-xs font-black transition-all whitespace-nowrap ${
                isParlor
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              🍨 {isJa ? 'パーラー' : 'Parlor'}
            </button>
            <button
              type="button"
              onClick={() => void handleSwitchVenue('pizza')}
              className={`h-7 px-2 rounded-lg text-xs font-black transition-all whitespace-nowrap ${
                selectedVenue === 'pizza'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              🍕 {isJa ? 'ピザ屋' : 'Pizzeria'}
            </button>
            <button
              type="button"
              onClick={() => void handleSwitchVenue('burger')}
              className={`h-7 px-2 rounded-lg text-xs font-black transition-all whitespace-nowrap ${
                isDiner
                  ? 'bg-red-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              🍔 {isJa ? 'ダイナー' : 'Diner'}
            </button>
          </div>

          {!isStreamA && (
            <>
              {/* Script Style Toggle */}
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

              {/* Kitchen Open/Lock */}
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
            </>
          )}
        </div>

        {/* Right: (Stream B Random Pick) + Utility Cluster */}
        <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
          {!isStreamA && (
            <button
              type="button"
              disabled={venueOrders.length === 0 || isSpinningRoulette}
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
          )}

          <button
            type="button"
            onClick={() => setIsHelpOpen(true)}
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
      {/* STAGE AREA: STREAM A (TV BUILDER) OR STREAM B (PARLOR / PIZZERIA / DINER) */}
      {/* =================================================================== */}
      <div className="relative flex-1 min-h-0 overflow-hidden">
        {/* -------- STREAM A: FRONT TV WHOLE-CLASS BUILDER -------- */}
        {isStreamA && <ParfaitPizzaStreamABuilder dish={selectedVenue} />}

        {/* -------- STREAM B TIER 1: FULL 3D VENUE STAGE -------- */}
        {!isStreamA && !isSpotlightMode && (
          <>
            <div ref={showcaseHostRef} className="w-full h-full" />

            {/* Projected 2D Seat-Number-Only Labels (Parfait Shelves / Diner Trays / Pizzeria Tickets!) */}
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
                const seatText = formatSeatLabel(slot.order, isJa);

                // Pizzeria: crisp Mystery Order Ticket styling directly over the 3D hanging ticket!
                if (selectedVenue === 'pizza') {
                  return (
                    <button
                      key={slot.playerId}
                      type="button"
                      onClick={() => handleSelectOrder(slot.playerId)}
                      style={{ left: `${slot.screenX}%`, top: `${slot.screenY}%` }}
                      className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 min-w-[48px] px-2 py-1 rounded-lg border-2 font-black text-xs sm:text-sm shadow-md transition-all flex flex-col items-center leading-tight ${
                        slot.isHighlighted
                          ? 'bg-amber-400 text-slate-950 border-white scale-125 shadow-2xl z-20 ring-4 ring-amber-300/70'
                          : slot.isHovered
                          ? 'bg-amber-50 text-slate-950 border-amber-500 scale-115 z-20'
                          : slot.isPresented
                          ? 'bg-emerald-100/95 text-emerald-900 border-emerald-500'
                          : 'bg-[#FEF9EB]/95 text-slate-900 border-amber-800/35'
                      }`}
                    >
                      <span className="text-[9px] uppercase tracking-wider opacity-60 font-extrabold">
                        {slot.isPresented ? '✓ DONE' : 'ORDER'}
                      </span>
                      <span className="tabular-nums">{seatText}</span>
                    </button>
                  );
                }

                // Retro Burger Diner: sleek diner-red seat placard under each 3D meal tray!
                if (isDiner) {
                  return (
                    <button
                      key={slot.playerId}
                      type="button"
                      onClick={() => handleSelectOrder(slot.playerId)}
                      style={{ left: `${slot.screenX}%`, top: `${slot.screenY}%` }}
                      className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-0.5 rounded-full border-2 font-black text-xs shadow-md transition-all flex items-center gap-1 whitespace-nowrap tabular-nums ${
                        slot.isHighlighted
                          ? 'bg-amber-400 text-slate-950 border-white scale-125 shadow-xl z-20 ring-4 ring-amber-300/70'
                          : slot.isHovered
                          ? 'bg-white text-red-700 border-red-500 scale-115 z-20'
                          : slot.isPresented
                          ? 'bg-emerald-100/95 text-emerald-900 border-emerald-400'
                          : 'bg-white/95 text-slate-900 border-red-300'
                      }`}
                    >
                      <span>{seatText}</span>
                      {slot.isPresented && (
                        <Check size={12} className="text-emerald-600 shrink-0" />
                      )}
                    </button>
                  );
                }

                // Ice Cream Parlor: sleek compact Seat-Number placard under each parfait!
                return (
                  <button
                    key={slot.playerId}
                    type="button"
                    onClick={() => handleSelectOrder(slot.playerId)}
                    style={{ left: `${slot.screenX}%`, top: `${slot.screenY}%` }}
                    className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-0.5 rounded-full border-2 font-black text-xs shadow-md transition-all flex items-center gap-1 whitespace-nowrap tabular-nums ${
                      slot.isHighlighted
                        ? 'bg-rose-500 text-white border-white scale-125 shadow-xl z-20 ring-4 ring-rose-300/70'
                        : slot.isHovered
                        ? 'bg-white text-rose-700 border-rose-400 scale-115 z-20'
                        : slot.isPresented
                        ? 'bg-emerald-100/95 text-emerald-900 border-emerald-400'
                        : 'bg-white/95 text-slate-900 border-rose-200'
                    }`}
                  >
                    <span>{seatText}</span>
                    {slot.isPresented && (
                      <Check size={12} className="text-emerald-600 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Compact Floating Join Card (Top-Left) when orders are rolling in */}
            {venueOrders.length > 0 && !isMiniQrDismissed && qrDataUrl && roomCode && (
              <div className="absolute top-3 left-3 z-20 rounded-2xl bg-white/95 dark:bg-slate-900/95 border-2 border-amber-300 dark:border-amber-700 p-2.5 shadow-xl flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsQrModalOpen(true)}
                  className="shrink-0 rounded-xl overflow-hidden border border-slate-200 hover:scale-105 transition-transform"
                >
                  <img src={qrDataUrl} alt="Join QR" className="w-14 h-14 block" />
                </button>
                <div className="pr-1">
                  <div className="text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    {isJa ? 'iPadで参加' : 'Join on iPad'}
                  </div>
                  <div className="text-xl font-black tracking-widest text-slate-900 dark:text-white leading-tight tabular-nums">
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

            {/* Empty Venue Welcome Join Card (2-Column Landscape) */}
            {venueOrders.length === 0 && (
              <div className="absolute inset-0 z-20 flex items-center justify-center p-4 pointer-events-none">
                <div className="pointer-events-auto w-full max-w-3xl rounded-3xl bg-white/95 dark:bg-slate-900/95 border-4 border-amber-400 dark:border-amber-500 shadow-2xl p-6 sm:p-7 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                  <div className="md:col-span-5 flex flex-col items-center justify-center">
                    {qrDataUrl ? (
                      <div className="p-2.5 rounded-2xl bg-white border-2 border-slate-200 shadow-md">
                        <img
                          src={qrDataUrl}
                          alt="Room QR Code"
                          className="w-44 h-44 sm:w-52 sm:h-52"
                        />
                      </div>
                    ) : (
                      <div className="w-48 h-48 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
                    )}
                    <div className="mt-2 text-xs font-black text-slate-500 dark:text-slate-400">
                      {isJa ? 'カメラでスキャンして参加！' : 'Scan QR with iPad Camera'}
                    </div>
                  </div>

                  <div className="md:col-span-7 space-y-4 text-center md:text-left">
                    <div>
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-xs font-black">
                        <Sparkles size={13} />
                        {isParlor
                          ? isJa
                            ? 'パーラーオープン！'
                            : 'PARLOR IS OPEN!'
                          : isDiner
                          ? isJa
                            ? 'バーガーダイナーオープン！'
                            : 'BURGER DINER IS OPEN!'
                          : isJa
                          ? '石窯ピッツェリアオープン！'
                          : 'PIZZERIA KITCHEN IS OPEN!'}
                      </span>
                      <h2 className="mt-2 text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
                        {isParlor
                          ? isJa
                            ? 'みんなのパフェをまっています！'
                            : 'Waiting for Parfait Orders!'
                          : isDiner
                          ? isJa
                            ? 'みんなのバーガー注文をまっています！'
                            : 'Waiting for Burger Meals!'
                          : isJa
                          ? 'みんなのピザ注文をまっています！'
                          : 'Waiting for Pizza Tickets!'}
                      </h2>
                      <p className="mt-1 text-sm font-bold text-slate-600 dark:text-slate-300">
                        {isParlor
                          ? isJa
                            ? '提出された3Dパフェは後ろの4段ショーケースにどんどん並びます！'
                            : 'Students jump straight into building a 3D Parfait. Orders pop live onto the 4-tier display wall!'
                          : isDiner
                          ? isJa
                            ? '提出された3Dバーガーセットはダイナーの棚に赤いトレイで並びます！タップして発表しよう！'
                            : 'Submitted 3D burger combos slide live onto the chrome diner pass-through shelves on red meal trays!'
                          : isJa
                          ? '提出された注文は出席番号チケットになって厨房の窓に並びます。タップすると石窯からアツアツのピザが登場！'
                          : 'Submitted orders appear as mystery seat-number tickets on the pass-through wire. Tap any ticket to pull the hot pizza out of the stone oven!'}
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

                    {error && <div className="text-xs font-black text-rose-600">{error}</div>}

                    <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
                      <button
                        type="button"
                        onClick={() => void addDemoOrders(selectedVenue, 10)}
                        className="h-10 px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-black text-xs sm:text-sm flex items-center gap-1.5 shadow-sm hover:opacity-90"
                      >
                        <Sparkles size={15} />
                        <span>{isJa ? 'サンプル 10人' : 'Demo 10 Orders'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void addDemoOrders(selectedVenue, 32)}
                        className="h-10 px-4 rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-black text-xs sm:text-sm flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-700"
                      >
                        <Users size={15} />
                        <span>{isJa ? 'フルクラス試す (32人)' : 'Test Full Class (32)'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Bottom Venue Toolbar */}
            <div className="absolute bottom-3 inset-x-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
              <div className="pointer-events-auto flex items-center gap-1.5 rounded-2xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 shadow-lg">
                {(
                  [
                    {
                      id: 'ALL',
                      en: `All (${venueOrders.length})`,
                      ja: `すべて (${venueOrders.length})`,
                    },
                    {
                      id: 'UNPRESENTED',
                      en: `Not Yet (${venueOrders.length - presentedCount})`,
                      ja: `未発表 (${venueOrders.length - presentedCount})`,
                    },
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
                  ✓ {presentedCount} / {venueOrders.length} {isJa ? '発表ずみ' : 'Presented'}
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
                  venueOrders.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void addDemoOrders(selectedVenue, 32)}
                      className="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-black text-slate-700 dark:text-slate-200 whitespace-nowrap"
                    >
                      {isJa ? '32人テスト' : 'Demo 32'}
                    </button>
                  )
                )}
              </div>
            </div>
          </>
        )}

        {/* -------- STREAM B TIER 2: GOURMET HERO SPOTLIGHT (LEFT TEACHER SIDEBAR + UNOBSTRUCTED RIGHT 3D STAGE) -------- */}
        {!isStreamA && isSpotlightMode && spotlightOrder && (
          <div className="w-full h-full flex flex-col-reverse md:flex-row overflow-hidden bg-slate-950">
            {/* LEFT TEACHER SIDEBAR (Matches Hot Potato & Speed Flashcard stand position!) */}
            <aside className="h-[46%] md:h-full md:w-[355px] lg:w-[395px] bg-slate-950/95 border-t md:border-t-0 md:border-r border-amber-500/30 p-3.5 sm:p-4 flex flex-col justify-between gap-3 text-white overflow-hidden shrink-0 z-10">
              <div className="space-y-3 overflow-y-auto pr-1 flex-1 min-h-0">
                {/* Compact Seat Banner squeezed cleanly right above Toppings */}
                <div className="rounded-2xl bg-slate-900 border-2 border-amber-400/70 px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-md">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-2xl sm:text-3xl shrink-0">
                      {spotlightOrder.dish === 'parfait'
                        ? '🍨'
                        : spotlightOrder.dish === 'burger'
                        ? '🍔'
                        : '🔥🍕'}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[10px] font-black uppercase tracking-widest text-amber-300 truncate">
                        {spotlightOrder.dish === 'parfait'
                          ? isJa
                            ? 'パーラー特製パフェ'
                            : 'PARLOR SPECIAL PARFAIT'
                          : spotlightOrder.dish === 'burger'
                          ? isJa
                            ? 'ダイナー特製バーガー'
                            : 'RETRO DINER SPECIAL'
                          : isJa
                          ? '石窯焼きたてピザ'
                          : 'FRESH FROM STONE OVEN'}
                      </div>
                      <div className="text-xl sm:text-2xl font-black leading-tight tabular-nums truncate">
                        {isJa
                          ? `出席番号 ${formatSeatLabel(spotlightOrder, true)}`
                          : `Seat ${formatSeatLabel(spotlightOrder, false)}`}
                      </div>
                    </div>
                  </div>
                  {studioState.presentedIds[spotlightOrder.playerId] && (
                    <span className="px-2 py-0.5 rounded-lg bg-emerald-500 text-slate-950 text-[11px] font-black flex items-center gap-1 shrink-0">
                      <CheckCircle2 size={12} />
                      {isJa ? '済' : 'Done'}
                    </span>
                  )}
                </div>

                {/* Parfait Ice Cream Scoops (Click to Speak Flavor!) */}
                {spotlightOrder.dish === 'parfait' && spotlightIceCream.length > 0 && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[11px] font-black uppercase tracking-wider text-rose-300">
                        {isJa
                          ? 'アイスクリーム（タップで発音）'
                          : 'Ice Cream Scoops (Tap to Speak)'}
                      </span>
                      <span className="text-xs font-bold text-slate-400 tabular-nums">
                        {spotlightOrder.iceCreamFlavors?.length || 1}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {spotlightIceCream.map(({ definition: flavor, count }) => (
                        <button
                          key={flavor.id}
                          type="button"
                          onClick={() => handleSpeakIceCreamFlavor(flavor, count)}
                          className="px-2.5 py-1.5 rounded-xl border-2 border-rose-500/40 bg-slate-900 hover:border-rose-400 text-white text-xs sm:text-sm font-black transition-all active:scale-95 flex items-center gap-1.5"
                        >
                          <span
                            aria-hidden="true"
                            className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/25"
                            style={{
                              background: `linear-gradient(135deg, ${flavor.swatch} 58%, ${flavor.accentSwatch} 58%)`,
                            }}
                          />
                          <span>{flavor.label}</span>
                          {count > 1 && (
                            <span className="px-1.5 py-0.5 rounded-md text-[11px] font-black tabular-nums bg-rose-500/25 text-rose-200">
                              ×{count}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Burger & Combo Chips (Click to Bounce 3D Layer + Speak!) */}
                {spotlightOrder.dish === 'burger' ? (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[11px] font-black uppercase tracking-wider text-amber-300">
                        {isJa
                          ? 'バーガー＆コンボ（タップで3D強調＆発音）'
                          : 'Burger & Combo (Tap to Bounce & Speak)'}
                      </span>
                      <span className="text-xs font-bold text-slate-400 tabular-nums">
                        {spotlightBurgerChips.length}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {spotlightBurgerChips.map((chip) => (
                        <button
                          key={chip.key}
                          type="button"
                          onClick={() => handleSpeakBurgerItem(chip.spokenText, chip.layerKey)}
                          className="px-2.5 py-1.5 rounded-xl border-2 border-slate-700 hover:border-amber-400 bg-slate-900 text-white text-xs sm:text-sm font-black transition-all active:scale-95 flex items-center gap-1.5"
                        >
                          <span>{chip.emoji}</span>
                          <span>{chip.label}</span>
                          {chip.badge && (
                            <span className="px-1.5 py-0.5 rounded-md text-[11px] font-black tabular-nums bg-amber-500/25 text-amber-300">
                              {chip.badge}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  /* Interactive Toppings (Click to Pulse in 3D + Speak!) */
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[11px] font-black uppercase tracking-wider text-amber-300">
                        {isJa
                          ? 'トッピング（タップで3D強調＆発音）'
                          : 'Toppings (Tap to Pulse & Speak)'}
                      </span>
                      <span className="text-xs font-bold text-slate-400 tabular-nums">
                        {spotlightOrder.toppings.length}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {spotlightToppings.map(({ definition: item, count }) => {
                        const active = studioState.highlightedToppingId === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handlePulseTopping(item, count)}
                            className={`px-2.5 py-1.5 rounded-xl border-2 text-xs sm:text-sm font-black transition-all active:scale-95 flex items-center gap-1.5 ${
                              active
                                ? 'bg-amber-400 text-slate-950 border-white scale-105 shadow-lg'
                                : 'bg-slate-900 border-slate-700 hover:border-amber-400 text-white'
                            }`}
                          >
                            <span>{item.emoji}</span>
                            <span>{item.label}</span>
                            {count > 1 && (
                              <span
                                className={`px-1.5 py-0.5 rounded-md text-[11px] font-black tabular-nums ${
                                  active
                                    ? 'bg-slate-950/20 text-slate-950'
                                    : 'bg-amber-500/25 text-amber-300'
                                }`}
                              >
                                ×{count}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Unit 7 / Grade 5 Class Prompt & Script Reference */}
                <div className="rounded-2xl bg-slate-900 border border-amber-500/30 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wider text-amber-400">
                      {studioState.scriptStyle === 'qa'
                        ? isJa
                          ? 'みんなのセリフ (Q&A)'
                          : 'Class Q&A Prompts'
                        : isJa
                        ? '児童の発表台本 (iPad表示中)'
                        : 'Student Script (Live on iPad)'}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {spotlightScriptLines.map((seg, idx) => (
                      <div
                        key={idx}
                        className={`rounded-xl px-2.5 py-2 text-xs sm:text-sm font-bold leading-snug ${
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

              {/* Consolidated Bottom Control Stack (Done -> Prev/Random/Next -> Hero Toggle -> Back/Pause/TopView/Confetti) */}
              <div className="pt-2.5 border-t border-slate-800 shrink-0 space-y-2">
                <button
                  type="button"
                  onClick={() => handleCloseSpotlight(true)}
                  className="h-11 w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm shadow-lg flex items-center justify-center gap-2"
                >
                  <CheckCircle2 size={18} />
                  <span>
                    {isJa
                      ? '発表完了！もどる'
                      : 'Done! Mark Presented & Return'}
                  </span>
                </button>

                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    disabled={venueOrders.length <= 1}
                    onClick={() => handleStepSpotlight(-1)}
                    className="h-9 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white font-black text-xs flex items-center justify-center gap-1"
                  >
                    <ChevronLeft size={15} />
                    <span>{isJa ? '前へ' : 'Prev'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={venueOrders.length <= 1}
                    onClick={handleRandomPick}
                    className="h-9 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-black text-xs flex items-center justify-center gap-1"
                  >
                    <Dices size={14} />
                    <span>{isJa ? '次ランダム' : 'Next Random'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={venueOrders.length <= 1}
                    onClick={() => handleStepSpotlight(1)}
                    className="h-9 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white font-black text-xs flex items-center justify-center gap-1"
                  >
                    <span>{isJa ? '次へ' : 'Next'}</span>
                    <ChevronRight size={15} />
                  </button>
                </div>

                {/* Hero-only Baked Cheese Opacity Toggle (100% -> 75% -> 50% -> 25% -> 0%) for Pizzas */}
                {spotlightOrder.dish === 'pizza' && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEffects.playTick();
                      setHeroCheeseOpacityPct((p) => (p <= 0 ? 100 : p - 25));
                    }}
                    className={`h-9 w-full px-3 rounded-xl font-black text-xs flex items-center justify-between transition-colors ${
                      heroCheeseOpacityPct === 0
                        ? 'bg-slate-800/80 hover:bg-slate-700 text-slate-400 border border-slate-700'
                        : 'bg-amber-400/20 hover:bg-amber-400/30 text-amber-200 border border-amber-400/40'
                    }`}
                    title={
                      isJa
                        ? 'チーズの透明度を切り替え (100% → 75% → 50% → 25% → 0%)'
                        : 'Cycle melted cheese opacity (100% → 75% → 50% → 25% → 0%)'
                    }
                  >
                    <span className="flex items-center gap-1.5">
                      <span aria-hidden="true">🧀</span>
                      <span>{isJa ? 'チーズ透明度' : 'Cheese Layer'}</span>
                    </span>
                    <span className="flex items-center gap-1.5 tabular-nums">
                      <span className="flex items-center gap-1" aria-hidden="true">
                        {[25, 50, 75, 100].map((step) => (
                          <span
                            key={step}
                            className={`w-1.5 h-1.5 rounded-full ${
                              heroCheeseOpacityPct >= step ? 'bg-amber-300' : 'bg-slate-600'
                            }`}
                          />
                        ))}
                      </span>
                      <span className="min-w-[36px] text-right">{heroCheeseOpacityPct}%</span>
                    </span>
                  </button>
                )}

                {/* Hero-only Exploded View Toggle for Burgers (Peeks inside every layer!) */}
                {spotlightOrder.dish === 'burger' && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEffects.playTick();
                      setHeroBurgerExploded((e) => !e);
                    }}
                    className={`h-9 w-full px-3 rounded-xl font-black text-xs flex items-center justify-between transition-colors ${
                      heroBurgerExploded
                        ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 border border-amber-300 shadow-md'
                        : 'bg-amber-400/15 hover:bg-amber-400/25 text-amber-200 border border-amber-400/40'
                    }`}
                    title={
                      isJa
                        ? 'バーガーの具材を上下に開いて中を見る！'
                        : 'Expand burger layers vertically to peek inside!'
                    }
                  >
                    <span className="flex items-center gap-1.5">
                      <Layers size={14} />
                      <span>{isJa ? 'バーガーの中を見る' : 'Exploded View'}</span>
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-black/20 text-[10px] font-black uppercase tracking-wider">
                      {heroBurgerExploded
                        ? isJa
                          ? 'オープン'
                          : 'OPEN'
                        : isJa
                        ? 'とじる'
                        : 'STACKED'}
                    </span>
                  </button>
                )}

                {/* Moved Stage Controls Row cleanly underneath Prev / Next Random / Next */}
                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleCloseSpotlight(false)}
                    className="h-9 px-2 rounded-xl bg-white/95 hover:bg-white text-slate-950 font-black text-[11px] flex items-center justify-center gap-1 whitespace-nowrap"
                  >
                    <ArrowLeft size={13} />
                    <span>{isJa ? 'もどる' : 'Back'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHeroRotating((r) => !r)}
                    className="h-9 px-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-black text-[11px] flex items-center justify-center gap-1 whitespace-nowrap"
                  >
                    {heroRotating ? <Pause size={13} /> : <Play size={13} />}
                    <span>{heroRotating ? (isJa ? '停止' : 'Pause') : isJa ? '回転' : 'Spin'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setHeroCameraPreset((p) => (p === 'hero' ? 'top' : 'hero'))
                    }
                    className="h-9 px-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-black text-[11px] flex items-center justify-center gap-1 whitespace-nowrap"
                  >
                    <Eye size={13} />
                    <span>
                      {heroCameraPreset === 'top'
                        ? isJa
                          ? '横'
                          : 'Angle'
                        : isJa
                        ? '上'
                        : 'Top'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      heroStageRef.current?.triggerConfettiBurst();
                      soundEffects.playFanfare();
                    }}
                    className="h-9 rounded-xl bg-amber-500/90 hover:bg-amber-400 text-slate-950 font-black text-sm flex items-center justify-center"
                    title={isJa ? '紙ふぶき！' : 'Celebrate!'}
                  >
                    🎉
                  </button>
                </div>
              </div>
            </aside>

            {/* RIGHT 100% UNOBSTRUCTED 3D HERO STAGE */}
            <div className="relative flex-1 min-h-0">
              <div ref={heroHostRef} className="w-full h-full" />
            </div>
          </div>
        )}
      </div>

      {/* Enlarged QR Code Modal */}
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
                  {isParlor
                    ? isJa
                      ? 'アイスクリーム・パーラー PIN'
                      : 'Ice Cream Parlor PIN'
                    : isDiner
                    ? isJa
                      ? 'バーガーダイナー PIN'
                      : 'Retro Burger Diner PIN'
                    : isJa
                    ? '石窯ピッツェリア PIN'
                    : 'Trattoria Pizzeria PIN'}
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

      <ParfaitPizzaInstructionsModal
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
      />
    </div>
  );
};
