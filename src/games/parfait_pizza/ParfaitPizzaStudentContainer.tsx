import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Dices,
  Edit3,
  Eye,
  LayoutGrid,
  Lock,
  LogOut,
  Mic,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  Wind,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useClassroom } from '@/context/ClassroomContext';
import { soundEffects } from '@/services/soundEffects';
import type { QuizPlayer, QuizRoomState } from '@/games/quiz/types';
import {
  DEFAULT_BURGER_CONFIG,
  DEFAULT_PARFAIT_SCOOPS,
  DISH_BASE_INFO,
  MAX_PARFAIT_SCOOPS,
  PARFAIT_FRUITS,
  PARFAIT_ICE_CREAM_FLAVORS,
  PIZZA_EXTRAS,
  PIZZA_VEGETABLES,
  addIceCreamScoop,
  addTopping,
  buildIntroScriptLines,
  buildPresentationScript,
  buildQaScriptLines,
  generateDeluxePizzaToppings,
  getBurgerDrinkDef,
  getBurgerExtraDef,
  getBurgerProteinDef,
  getBurgerSauceDef,
  getBurgerSideDef,
  getBurgerVeggieDef,
  getGroupedToppings,
  getIceCreamCounts,
  getMaxToppingsForDish,
  getToppingCounts,
  normalizeBurgerConfig,
  removeOneIceCreamScoop,
  removeOneTopping,
  validateIceCreamScoops,
  validateOrder,
  type BurgerConfig,
  type DishAllowMode,
  type DishType,
  type IceCreamFlavorDefinition,
  type IceCreamFlavorId,
  type ScriptStyle,
  type ToppingDefinition,
  type ToppingId,
} from './orderRules';
import {
  DEFAULT_PARFAIT_PIZZA_STATE,
  type ParfaitPizzaOrder,
  type ParfaitPizzaRoomState,
} from './types';
import {
  CulinaryStage,
  type CameraPreset,
  type PizzaDropMode,
  type StageMode,
  type StageState,
} from './scene/CulinaryStage';
import { useParfaitPizzaStudentOrder } from './useParfaitPizzaRoom';
import {
  BurgerBuilderControls,
  type BurgerBuilderStep,
} from './BurgerBuilderControls';

interface ParfaitPizzaStudentContainerProps {
  room?: QuizRoomState;
  player?: QuizPlayer;
  playerId?: string;
  demoMode?: boolean;
  onOpenDemoSwitcher?: () => void;
  onLeave: () => void;
}

export const ParfaitPizzaStudentContainer: React.FC<ParfaitPizzaStudentContainerProps> = ({
  room,
  player,
  playerId,
  demoMode = false,
  onOpenDemoSwitcher,
  onLeave,
}) => {
  const { language, setLanguage } = useLanguage();
  const { theme } = useClassroom();
  const isJa = language === 'ja';
  const isDark = theme === 'dark';

  const isMultiplayer = Boolean(room?.code && playerId);
  const studioState: ParfaitPizzaRoomState = useMemo(
    () => ({
      ...DEFAULT_PARFAIT_PIZZA_STATE,
      ...(room?.parfaitPizzaState || {}),
    }),
    [room?.parfaitPizzaState]
  );

  const dishAllowMode: DishAllowMode = studioState.dishAllowMode || 'both';
  const scriptStyle: ScriptStyle = studioState.scriptStyle || 'intro';
  const kitchenLocked = Boolean(studioState.kitchenLocked);
  const isSpotlit = Boolean(
    isMultiplayer && playerId && studioState.spotlightPlayerId === playerId
  );
  const highlightedToppingId = studioState.highlightedToppingId;

  const { submittedOrder, submitting, submitOrder } = useParfaitPizzaStudentOrder(
    room?.code || null,
    playerId || null
  );

  // Local solo order fallback when launched outside a multiplayer room
  const [localSoloOrder, setLocalSoloOrder] = useState<ParfaitPizzaOrder | null>(null);
  const activeSubmittedOrder = isMultiplayer ? submittedOrder : localSoloOrder;

  const [stageMode, setStageMode] = useState<StageMode>(() =>
    dishAllowMode === 'both' ? 'select' : 'customize'
  );
  const [dish, setDish] = useState<DishType>(() =>
    dishAllowMode === 'pizza'
      ? 'pizza'
      : dishAllowMode === 'burger'
      ? 'burger'
      : 'parfait'
  );
  const [parfaitScoops, setParfaitScoops] = useState<IceCreamFlavorId[]>([]);
  const [parfaitStep, setParfaitStep] = useState<'ice_cream' | 'fruits'>('ice_cream');
  const [parfaitToppings, setParfaitToppings] = useState<ToppingId[]>([]);
  const [pizzaToppings, setPizzaToppings] = useState<ToppingId[]>([]);
  const [burgerConfig, setBurgerConfig] = useState<BurgerConfig>(() => ({
    ...DEFAULT_BURGER_CONFIG,
  }));
  const [burgerStep, setBurgerStep] = useState<BurgerBuilderStep>('protein');
  const [isRotating, setIsRotating] = useState(true);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('hero');
  const [pizzaDropMode, setPizzaDropMode] = useState<PizzaDropMode>('toss');
  const [isTossCoolingDown, setIsTossCoolingDown] = useState(false);
  const [hoverDish, setHoverDish] = useState<DishType | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const studentName = player?.nickname || (isJa ? 'シェフ' : 'Chef');
  const hydratedRef = useRef(false);

  // Restore previously submitted order on reconnect/refresh
  useEffect(() => {
    if (!hydratedRef.current && activeSubmittedOrder) {
      hydratedRef.current = true;
      setDish(activeSubmittedOrder.dish);
      if (activeSubmittedOrder.dish === 'parfait') {
        const restoredScoops =
          activeSubmittedOrder.iceCreamFlavors && activeSubmittedOrder.iceCreamFlavors.length > 0
            ? activeSubmittedOrder.iceCreamFlavors
            : [...DEFAULT_PARFAIT_SCOOPS];
        setParfaitScoops(restoredScoops);
        setParfaitToppings(activeSubmittedOrder.toppings);
        setParfaitStep('fruits');
      } else if (activeSubmittedOrder.dish === 'burger') {
        setBurgerConfig(normalizeBurgerConfig(activeSubmittedOrder.burgerConfig));
        setBurgerStep('combo');
      } else {
        setPizzaToppings(activeSubmittedOrder.toppings);
      }
      setStageMode('finalized');
    }
  }, [activeSubmittedOrder]);

  // Follow teacher's Venue / Dish Lock toggle seamlessly (even if switching shops mid-lesson!)
  useEffect(() => {
    if (dishAllowMode === 'parfait') {
      if (dish !== 'parfait') {
        setDish('parfait');
        setStageMode('customize');
        setValidationError(null);
      } else if (stageMode === 'select') {
        setStageMode('customize');
      }
    } else if (dishAllowMode === 'pizza') {
      if (dish !== 'pizza') {
        setDish('pizza');
        setStageMode('customize');
        setValidationError(null);
      } else if (stageMode === 'select') {
        setStageMode('customize');
      }
    } else if (dishAllowMode === 'burger') {
      if (dish !== 'burger') {
        setDish('burger');
        setStageMode('customize');
        setValidationError(null);
      } else if (stageMode === 'select') {
        setStageMode('customize');
      }
    }
  }, [dishAllowMode, dish, stageMode]);

  // Play soft chime when spotlight lands on this student!
  const prevSpotlitRef = useRef(false);
  useEffect(() => {
    if (isSpotlit && !prevSpotlitRef.current) {
      soundEffects.playChime();
    }
    prevSpotlitRef.current = isSpotlit;
  }, [isSpotlit]);

  const isParfaitIceCreamStep = dish === 'parfait' && parfaitStep === 'ice_cream';
  const scoopCounts = useMemo(() => getIceCreamCounts(parfaitScoops), [parfaitScoops]);
  const scoopValidation = useMemo(() => validateIceCreamScoops(parfaitScoops), [parfaitScoops]);
  const isAtMaxScoops = parfaitScoops.length >= MAX_PARFAIT_SCOOPS;

  const selectedToppings = dish === 'parfait' ? parfaitToppings : pizzaToppings;
  const validation = useMemo(
    () => validateOrder(dish, selectedToppings),
    [dish, selectedToppings]
  );

  // WebGL CulinaryStage mount & sync
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<CulinaryStage | null>(null);

  const stageState: StageState = useMemo(
    () => ({
      stageMode,
      dish,
      selectedToppings,
      selectedIceCream: dish === 'parfait' ? parfaitScoops : undefined,
      burgerConfig: dish === 'burger' ? burgerConfig : undefined,
      burgerShowTopBun: dish === 'burger' ? burgerStep === 'combo' || stageMode === 'finalized' : undefined,
      burgerShowTray: dish === 'burger' ? burgerStep === 'combo' || stageMode === 'finalized' : undefined,
      isRotating,
      cameraPreset,
      hoverDish,
      studentName,
      pizzaDropMode,
    }),
    [
      stageMode,
      dish,
      selectedToppings,
      parfaitScoops,
      burgerConfig,
      burgerStep,
      isRotating,
      cameraPreset,
      hoverDish,
      studentName,
      pizzaDropMode,
    ]
  );

  useEffect(() => {
    const el = canvasHostRef.current;
    if (!el || isSpotlit) return;

    setIsTossCoolingDown(false);
    const stage = new CulinaryStage(el, stageState, {
      isStudentView: true,
      heroMode: false,
      isDarkTheme: isDark,
      onPizzaJostled: () => soundEffects.playPopcornPop(),
      onPizzaTossStateChange: (cooling) => setIsTossCoolingDown(cooling),
      onParfaitJiggled: () => soundEffects.playPopcornPop(),
      onBurgerSquished: () => soundEffects.playPopcornPop(),
    });
    stageRef.current = stage;

    return () => {
      stage.dispose();
      stageRef.current = null;
    };
    // Only recreate when exiting/entering spotlight overlay
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSpotlit]);

  useEffect(() => {
    stageRef.current?.updateState(stageState);
  }, [stageState]);

  useEffect(() => {
    stageRef.current?.setTheme(isDark);
  }, [isDark]);

  const handleSelectDish = useCallback((nextDish: DishType) => {
    soundEffects.playTick();
    setDish(nextDish);
    setStageMode('customize');
    setCameraPreset('hero');
    setValidationError(null);
    setHoverDish(null);
  }, []);

  const maxToppings = getMaxToppingsForDish(dish);
  const deluxeTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const deluxeRemainingRef = useRef<ToppingId[]>([]);

  const cancelDeluxeCascade = useCallback(() => {
    if (deluxeTimerRef.current) {
      clearInterval(deluxeTimerRef.current);
      deluxeTimerRef.current = null;
    }
    deluxeRemainingRef.current = [];
  }, []);

  useEffect(() => {
    cancelDeluxeCascade();
  }, [dish, stageMode, cancelDeluxeCascade]);

  useEffect(() => {
    return () => cancelDeluxeCascade();
  }, [cancelDeluxeCascade]);

  const handleDeluxePizza = useCallback(() => {
    if (dish !== 'pizza' || (kitchenLocked && activeSubmittedOrder)) return;
    cancelDeluxeCascade();
    setValidationError(null);
    const queue = generateDeluxePizzaToppings();
    deluxeRemainingRef.current = [...queue];
    setPizzaToppings([]);

    const first = deluxeRemainingRef.current.shift();
    if (first) {
      soundEffects.playPopcornPop();
      setPizzaToppings([first]);
    }

    let tickCount = 1;
    deluxeTimerRef.current = setInterval(() => {
      const next = deluxeRemainingRef.current.shift();
      if (!next) {
        if (deluxeTimerRef.current) {
          clearInterval(deluxeTimerRef.current);
          deluxeTimerRef.current = null;
        }
        return;
      }
      tickCount += 1;
      if (tickCount % 2 === 1) {
        soundEffects.playPopcornPop();
      }
      setPizzaToppings((prev) => addTopping('pizza', prev, next));
    }, 80);
  }, [dish, kitchenLocked, activeSubmittedOrder, cancelDeluxeCascade]);

  const handleAddTopping = useCallback(
    (id: ToppingId) => {
      if (kitchenLocked && activeSubmittedOrder) return;
      cancelDeluxeCascade();
      setValidationError(null);
      if (dish === 'parfait') {
        setParfaitToppings((prev) => {
          if (prev.length >= maxToppings) {
            soundEffects.playTick();
            return prev;
          }
          soundEffects.playPopcornPop();
          return addTopping('parfait', prev, id);
        });
      } else {
        setPizzaToppings((prev) => {
          if (prev.length >= maxToppings) {
            soundEffects.playTick();
            return prev;
          }
          soundEffects.playPopcornPop();
          return addTopping('pizza', prev, id);
        });
      }
    },
    [dish, maxToppings, kitchenLocked, activeSubmittedOrder, cancelDeluxeCascade]
  );

  const handleRemoveOneTopping = useCallback(
    (id: ToppingId) => {
      if (kitchenLocked && activeSubmittedOrder) return;
      cancelDeluxeCascade();
      setValidationError(null);
      soundEffects.playTick();
      if (dish === 'parfait') {
        setParfaitToppings((prev) => removeOneTopping(prev, id));
      } else {
        setPizzaToppings((prev) => removeOneTopping(prev, id));
      }
    },
    [dish, kitchenLocked, activeSubmittedOrder, cancelDeluxeCascade]
  );

  const handleAddScoop = useCallback(
    (flavor: IceCreamFlavorId) => {
      if (kitchenLocked && activeSubmittedOrder) return;
      setValidationError(null);
      setParfaitScoops((prev) => {
        if (prev.length >= MAX_PARFAIT_SCOOPS) {
          soundEffects.playTick();
          return prev;
        }
        soundEffects.playPopcornPop();
        return addIceCreamScoop(prev, flavor);
      });
    },
    [kitchenLocked, activeSubmittedOrder]
  );

  const handleRemoveOneScoop = useCallback(
    (flavor: IceCreamFlavorId) => {
      if (kitchenLocked && activeSubmittedOrder) return;
      setValidationError(null);
      soundEffects.playTick();
      setParfaitScoops((prev) => removeOneIceCreamScoop(prev, flavor));
    },
    [kitchenLocked, activeSubmittedOrder]
  );

  const handleConfirmScoops = useCallback(() => {
    const check = validateIceCreamScoops(parfaitScoops);
    if (!check.valid) {
      setValidationError(isJa ? check.jaReason || null : check.reason || null);
      soundEffects.playIncorrect();
      return;
    }
    setValidationError(null);
    soundEffects.playChime();
    setParfaitStep('fruits');
  }, [parfaitScoops, isJa]);

  const handleClearToppings = useCallback(() => {
    cancelDeluxeCascade();
    setValidationError(null);
    soundEffects.playTick();
    if (dish === 'parfait') {
      if (parfaitStep === 'ice_cream') {
        setParfaitScoops([]);
      } else {
        setParfaitToppings([]);
      }
    } else if (dish === 'burger') {
      if (burgerStep === 'protein') {
        setBurgerConfig((c) => ({ ...c, protein: 'beef', pattyCount: 1, extras: [] }));
      } else if (burgerStep === 'veggies_sauce') {
        setBurgerConfig((c) => ({ ...c, veggies: [], sauces: [] }));
      } else {
        setBurgerConfig((c) => ({ ...c, side: null, drink: null }));
      }
    } else {
      setPizzaToppings([]);
    }
  }, [dish, parfaitStep, burgerStep, cancelDeluxeCascade]);

  const handleSubmitOrder = useCallback(async () => {
    if (dish === 'parfait') {
      const scoopCheck = validateIceCreamScoops(parfaitScoops);
      if (!scoopCheck.valid) {
        setParfaitStep('ice_cream');
        setValidationError(isJa ? scoopCheck.jaReason || null : scoopCheck.reason || null);
        soundEffects.playIncorrect();
        return;
      }
    }
    let finalToppings = selectedToppings;
    if (dish === 'pizza' && deluxeRemainingRef.current.length > 0) {
      finalToppings = [...selectedToppings, ...deluxeRemainingRef.current].slice(0, maxToppings);
      cancelDeluxeCascade();
      setPizzaToppings(finalToppings);
    }
    const check = validateOrder(dish, finalToppings);
    if (!check.valid) {
      setValidationError(isJa ? check.jaReason : check.reason);
      soundEffects.playIncorrect();
      return;
    }
    setValidationError(null);

    if (isMultiplayer) {
      const ok = await submitOrder(
        dish,
        finalToppings,
        {
          nickname: studentName,
          attendanceNumber: player?.attendanceNumber,
          avatar: player?.avatar,
        },
        dish === 'parfait' ? parfaitScoops : undefined,
        dish === 'burger' ? burgerConfig : undefined
      );
      if (!ok) {
        setValidationError(
          isJa
            ? 'そうしんできませんでした。もういちどおしてね！'
            : 'Could not submit order. Please tap again!'
        );
        return;
      }
    } else {
      const now = Date.now();
      setLocalSoloOrder({
        playerId: 'solo',
        nickname: studentName,
        dish,
        toppings: [...finalToppings],
        ...(dish === 'parfait' ? { iceCreamFlavors: [...parfaitScoops] } : {}),
        ...(dish === 'burger' ? { burgerConfig: { ...burgerConfig } } : {}),
        submittedAt: now,
        updatedAt: now,
      });
    }

    soundEffects.playChime();
    setCameraPreset('hero');
    setStageMode('finalized');
  }, [
    dish,
    parfaitScoops,
    burgerConfig,
    selectedToppings,
    maxToppings,
    isJa,
    isMultiplayer,
    submitOrder,
    studentName,
    player,
    cancelDeluxeCascade,
  ]);

  const handleEditOrder = useCallback(() => {
    if (kitchenLocked) return;
    soundEffects.playTick();
    setStageMode('customize');
  }, [kitchenLocked]);

  const displayDish = activeSubmittedOrder?.dish || dish;
  const displayToppings = activeSubmittedOrder?.toppings || selectedToppings;
  const displayIceCream =
    displayDish === 'parfait'
      ? activeSubmittedOrder?.iceCreamFlavors || parfaitScoops
      : undefined;
  const displayBurgerConfig = useMemo(
    () =>
      displayDish === 'burger'
        ? normalizeBurgerConfig(activeSubmittedOrder?.burgerConfig || burgerConfig)
        : undefined,
    [displayDish, activeSubmittedOrder?.burgerConfig, burgerConfig]
  );

  const introLines = useMemo(
    () =>
      buildIntroScriptLines(
        displayDish,
        displayToppings,
        undefined,
        displayIceCream,
        displayBurgerConfig
      ),
    [displayDish, displayToppings, displayIceCream, displayBurgerConfig]
  );
  const qaLines = useMemo(
    () =>
      buildQaScriptLines(
        displayDish,
        displayToppings,
        displayIceCream,
        displayBurgerConfig
      ),
    [displayDish, displayToppings, displayIceCream, displayBurgerConfig]
  );
  const activeScriptLines = scriptStyle === 'qa' ? qaLines : introLines;
  const fullSpokenScript = useMemo(
    () =>
      buildPresentationScript(
        displayDish,
        displayToppings,
        undefined,
        displayIceCream,
        displayBurgerConfig
      ),
    [displayDish, displayToppings, displayIceCream, displayBurgerConfig]
  );

  const canUseSpeech =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    (!isMultiplayer || studioState.studentSpeechEnabled) &&
    !soundEffects.isMuted();

  const handleReadAloud = useCallback(() => {
    if (!canUseSpeech) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(fullSpokenScript);
      utter.lang = 'en-US';
      utter.rate = 0.88;
      utter.onstart = () => setIsSpeaking(true);
      utter.onend = () => setIsSpeaking(false);
      utter.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utter);
    } catch {
      setIsSpeaking(false);
    }
  }, [canUseSpeech, fullSpokenScript]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {}
      }
    };
  }, []);

  const groupedDisplayToppings = useMemo(
    () => getGroupedToppings(displayDish, displayToppings),
    [displayDish, displayToppings]
  );

  const displayBurgerChips = useMemo(() => {
    if (!displayBurgerConfig) return [];
    const chips: Array<{ key: string; emoji: string; label: string; badge?: string }> = [];
    const protein = getBurgerProteinDef(displayBurgerConfig.protein);
    chips.push({
      key: `protein_${protein.id}`,
      emoji: protein.emoji,
      label: protein.label,
      badge: displayBurgerConfig.pattyCount > 1 ? `×${displayBurgerConfig.pattyCount}` : undefined,
    });
    for (const exId of displayBurgerConfig.extras) {
      const def = getBurgerExtraDef(exId);
      if (def) chips.push({ key: `extra_${def.id}`, emoji: def.emoji, label: def.label });
    }
    for (const vId of displayBurgerConfig.veggies) {
      const def = getBurgerVeggieDef(vId);
      if (def) chips.push({ key: `veggie_${def.id}`, emoji: def.emoji, label: def.label });
    }
    for (const sId of displayBurgerConfig.sauces) {
      const def = getBurgerSauceDef(sId);
      if (def) chips.push({ key: `sauce_${def.id}`, emoji: def.emoji, label: def.label });
    }
    if (displayBurgerConfig.side) {
      const def = getBurgerSideDef(displayBurgerConfig.side);
      if (def) chips.push({ key: `side_${def.id}`, emoji: def.emoji, label: def.label });
    }
    if (displayBurgerConfig.drink) {
      const def = getBurgerDrinkDef(displayBurgerConfig.drink);
      if (def) chips.push({ key: `drink_${def.id}`, emoji: def.emoji, label: def.label });
    }
    return chips;
  }, [displayBurgerConfig]);

  // =========================================================================
  // SPOTLIGHT PRESENTATION VIEW (Auto-activates when Teacher picks this student!)
  // =========================================================================
  if (isSpotlit) {
    return (
      <div className="fixed inset-0 z-50 h-dvh w-screen overflow-hidden bg-gradient-to-br from-amber-100 via-orange-50 to-rose-100 dark:from-slate-950 dark:via-slate-900 dark:to-amber-950/60 flex flex-col p-3 sm:p-5 select-none">
        {/* Top Celebratory Banner */}
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-white px-4 sm:px-6 py-3 shadow-xl border-2 border-yellow-300 shrink-0">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <span className="text-3xl sm:text-4xl animate-bounce">🌟</span>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-black tracking-wider uppercase text-yellow-100">
                {isJa ? 'テレビにうつっているよ！' : "YOU'RE ON THE BIG SCREEN!"}
              </div>
              <h1 className="text-lg sm:text-2xl font-black truncate">
                {isJa ? (
                  <>
                    <ruby>立<rt>た</rt></ruby>って<ruby>英語<rt>えいご</rt></ruby>で<ruby>発表<rt>はっぴょう</rt></ruby>しよう！
                  </>
                ) : (
                  'Stand Up & Introduce Your Creation!'
                )}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-nowrap">
            <span className="px-3 py-1.5 rounded-xl bg-white/20 font-black text-xs sm:text-sm whitespace-nowrap">
              {scriptStyle === 'qa'
                ? isJa
                  ? 'Q&Aモード'
                  : 'Q&A Mode'
                : isJa
                ? 'スピーチモード'
                : 'Intro Script'}
            </span>
            <button
              type="button"
              onClick={() => setLanguage(isJa ? 'en' : 'ja')}
              className="h-9 px-3 rounded-xl bg-white/20 hover:bg-white/30 text-xs font-black"
            >
              {isJa ? 'EN' : '日'}
            </button>
          </div>
        </div>

        {/* 2-Column Landscape Presentation Body */}
        <div className="flex-1 min-h-0 mt-3 grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4 overflow-hidden">
          {/* Left Column: Dish & Toppings Checklist */}
          <div className="md:col-span-4 rounded-3xl bg-white/95 dark:bg-slate-900/95 border-2 border-amber-300 dark:border-amber-700 p-4 flex flex-col justify-between shadow-lg overflow-y-auto">
            <div>
              <div className="flex items-center gap-2.5 mb-3">
                <span className="text-4xl">
                  {displayDish === 'parfait' ? '🍨' : displayDish === 'burger' ? '🍔' : '🍕'}
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-black text-amber-600 dark:text-amber-400">
                    {player?.attendanceNumber ? `#${player.attendanceNumber} · ` : ''}
                    {studentName}
                  </div>
                  <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white truncate">
                    {isJa
                      ? DISH_BASE_INFO[displayDish].jaTitle
                      : DISH_BASE_INFO[displayDish].title}
                  </h2>
                </div>
              </div>

              <div className="text-xs font-black text-slate-500 dark:text-slate-400 mb-2">
                {displayDish === 'burger'
                  ? isJa
                    ? 'えらんだメニュー'
                    : 'Your Meal'
                  : isJa
                  ? 'えらんだトッピング'
                  : 'Your Toppings'}{' '}
                ({displayDish === 'burger' ? displayBurgerChips.length : displayToppings.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {displayDish === 'burger'
                  ? displayBurgerChips.map((chip) => (
                      <span
                        key={chip.key}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-black border-2 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700"
                      >
                        <span>{chip.emoji}</span>
                        <span>{chip.label}</span>
                        {chip.badge && (
                          <span className="px-1.5 py-0.5 rounded-md bg-amber-500/25 text-amber-900 dark:text-amber-200 text-xs font-black tabular-nums">
                            {chip.badge}
                          </span>
                        )}
                      </span>
                    ))
                  : groupedDisplayToppings.map(({ definition: item, count }) => {
                      const isPulsed = highlightedToppingId === item.id;
                      return (
                        <span
                          key={item.id}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-black border-2 transition-all ${
                            isPulsed
                              ? 'bg-amber-400 text-slate-950 border-amber-600 scale-110 shadow-md'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <span>{item.emoji}</span>
                          <span>{item.label}</span>
                          {count > 1 && (
                            <span className="px-1.5 py-0.5 rounded-md bg-amber-500/25 text-amber-900 dark:text-amber-200 text-xs font-black tabular-nums">
                              ×{count}
                            </span>
                          )}
                        </span>
                      );
                    })}
              </div>
            </div>

            {canUseSpeech && (
              <button
                type="button"
                onClick={handleReadAloud}
                className="mt-4 h-12 w-full rounded-2xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-md"
              >
                <Volume2 size={18} />
                <span>
                  {isSpeaking
                    ? isJa
                      ? 'よみあげ中...'
                      : 'Speaking...'
                    : isJa
                    ? 'おてほんをきく'
                    : 'Listen to Model'}
                </span>
              </button>
            )}
          </div>

          {/* Right Column: Giant Scannable Presentation Script */}
          <div className="md:col-span-8 rounded-3xl bg-white dark:bg-slate-900 border-4 border-amber-400 dark:border-amber-500 p-4 sm:p-6 shadow-2xl flex flex-col justify-center gap-3 sm:gap-4 overflow-y-auto">
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-black text-xs sm:text-sm uppercase tracking-wider">
              <Mic size={18} />
              <span>
                {isJa ? (
                  <>
                    <ruby>大<rt>おお</rt></ruby>きな<ruby>声<rt>こえ</rt></ruby>でよんでみよう！
                  </>
                ) : (
                  'Read Your Lines Clearly!'
                )}
              </span>
            </div>

            <div className="space-y-3">
              {activeScriptLines.map((seg, idx) => {
                const isClass = seg.speaker === 'CLASS';
                return (
                  <div
                    key={idx}
                    className={`rounded-2xl border-2 p-3.5 sm:p-5 transition-all ${
                      isClass
                        ? 'bg-slate-100 dark:bg-slate-800/80 border-slate-300 dark:border-slate-700'
                        : 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 dark:border-amber-500 shadow-sm'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-black ${
                          isClass
                            ? 'bg-slate-300 dark:bg-slate-700 text-slate-800 dark:text-slate-200'
                            : 'bg-rose-600 text-white'
                        }`}
                      >
                        {isJa ? seg.speakerLabelJa : seg.speakerLabelEn}
                      </span>
                    </div>
                    <p
                      className={`font-black leading-snug ${
                        isClass
                          ? 'text-lg sm:text-2xl text-slate-600 dark:text-slate-300'
                          : 'text-xl sm:text-3xl lg:text-4xl text-slate-950 dark:text-white'
                      }`}
                    >
                      &ldquo;{seg.text}&rdquo;
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // MAIN BUILDER & SUBMITTED VIEW (Landscape-First 100dvh)
  // =========================================================================
  const accentBg =
    dish === 'parfait'
      ? 'bg-rose-600 hover:bg-rose-500'
      : dish === 'burger'
      ? 'bg-red-600 hover:bg-red-500'
      : 'bg-emerald-600 hover:bg-emerald-500';
  const accentBorder =
    dish === 'parfait'
      ? 'border-rose-500'
      : dish === 'burger'
      ? 'border-red-500'
      : 'border-emerald-500';
  const isAtMax = selectedToppings.length >= maxToppings;
  const toppingCounts = useMemo(
    () => getToppingCounts(selectedToppings),
    [selectedToppings]
  );

  const renderToppingButton = (item: ToppingDefinition) => {
    const count = toppingCounts[item.id] || 0;
    const active = count > 0;
    const canAdd = !isAtMax;

    return (
      <div
        key={item.id}
        className={`flex min-h-[48px] items-stretch rounded-xl border-2 overflow-hidden transition-all ${
          active
            ? `${accentBorder} ${
                dish === 'parfait' ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white'
              } shadow-md`
            : canAdd
            ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:border-slate-400'
            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-400 dark:text-slate-500 opacity-60'
        }`}
      >
        <button
          type="button"
          disabled={!canAdd}
          onClick={() => handleAddTopping(item.id)}
          className="flex-1 min-w-0 flex items-center justify-between gap-1 px-2 py-1 text-left active:scale-[0.98] disabled:cursor-not-allowed"
        >
          <span className="flex min-w-0 items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/15"
              style={{
                background: `linear-gradient(135deg, ${item.swatch} 55%, ${item.accentSwatch} 55%)`,
              }}
            />
            <span className="min-w-0">
              <span className="block text-xs sm:text-[13px] font-black leading-tight truncate">
                {item.label}
              </span>
              {isJa && (
                <span
                  className={`block text-[10px] font-bold leading-tight truncate ${
                    active ? 'text-white/85' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {item.jaLabel}
                </span>
              )}
            </span>
          </span>
          {active ? (
            <span className="shrink-0 inline-flex items-center px-1 py-0.5 rounded bg-white/25 text-white font-black text-[11px] tabular-nums">
              ×{count}
            </span>
          ) : (
            canAdd && <Plus size={13} className="shrink-0 opacity-45" />
          )}
        </button>

        {active && (
          <button
            type="button"
            onClick={() => handleRemoveOneTopping(item.id)}
            aria-label={isJa ? `${item.jaLabel}を1つへらす` : `Remove one ${item.label}`}
            className="w-8 shrink-0 flex items-center justify-center border-l border-white/25 bg-black/15 hover:bg-black/25 active:bg-black/35 text-white transition-colors"
          >
            <Minus size={14} />
          </button>
        )}
      </div>
    );
  };

  const renderIceCreamButton = (flavor: IceCreamFlavorDefinition) => {
    const count = scoopCounts[flavor.id] || 0;
    const active = count > 0;
    const locked = kitchenLocked && Boolean(activeSubmittedOrder);
    const canAdd = !isAtMaxScoops && !locked;

    return (
      <div
        key={flavor.id}
        className={`flex min-h-[48px] items-stretch rounded-xl border-2 overflow-hidden transition-all ${
          active
            ? 'border-rose-500 bg-rose-600 text-white shadow-md'
            : canAdd
            ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:border-slate-400'
            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-400 dark:text-slate-500 opacity-60'
        }`}
      >
        <button
          type="button"
          disabled={!canAdd}
          onClick={() => handleAddScoop(flavor.id)}
          className="flex-1 min-w-0 flex items-center justify-between gap-1 px-2 py-1 text-left active:scale-[0.98] disabled:cursor-not-allowed"
        >
          <span className="flex min-w-0 items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/15"
              style={{
                background: `linear-gradient(135deg, ${flavor.swatch} 58%, ${flavor.accentSwatch} 58%)`,
              }}
            />
            <span className="min-w-0">
              <span className="block text-xs sm:text-[13px] font-black leading-tight truncate">
                {flavor.label}
              </span>
              {isJa && (
                <span
                  className={`block text-[10px] font-bold leading-tight truncate ${
                    active ? 'text-white/85' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {flavor.jaLabel}
                </span>
              )}
            </span>
          </span>
          {active ? (
            <span className="shrink-0 inline-flex items-center px-1 py-0.5 rounded bg-white/25 text-white font-black text-[11px] tabular-nums">
              ×{count}
            </span>
          ) : (
            canAdd && <Plus size={13} className="shrink-0 opacity-45" />
          )}
        </button>

        {active && !locked && (
          <button
            type="button"
            onClick={() => handleRemoveOneScoop(flavor.id)}
            aria-label={isJa ? `${flavor.jaLabel}を1つへらす` : `Remove one ${flavor.label}`}
            className="w-8 shrink-0 flex items-center justify-center border-l border-white/25 bg-black/15 hover:bg-black/25 active:bg-black/35 text-white transition-colors"
          >
            <Minus size={14} />
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-40 h-dvh w-screen overflow-hidden bg-[#E8E2D8] dark:bg-slate-950 flex flex-col select-none">
      {/* Compact Zero-Shift Header */}
      <header className="min-h-12 sm:min-h-14 py-1.5 sm:px-4 demo-safe-header bg-white/95 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 z-20">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
          {demoMode && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={onLeave}
                className="h-8 sm:h-9 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-black flex items-center gap-1 whitespace-nowrap active:scale-95 cursor-pointer"
              >
                <ArrowLeft size={14} />
                <span>{isJa ? '戻る' : 'Demos'}</span>
              </button>
              {onOpenDemoSwitcher && (
                <button
                  type="button"
                  onClick={onOpenDemoSwitcher}
                  aria-label={isJa ? 'デモ切替' : 'Switch Demo'}
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-950 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 active:scale-95 cursor-pointer"
                >
                  <LayoutGrid size={15} />
                </button>
              )}
            </div>
          )}
          <span
            className={`text-base sm:text-xl shrink-0 ${
              demoMode && stageMode === 'customize' ? 'hidden sm:inline' : ''
            }`}
          >
            🍨🍕🍔
          </span>
          <span className={`font-black text-xs sm:text-base text-slate-900 dark:text-white truncate ${stageMode === 'customize' ? 'hidden sm:inline' : ''}`}>
            {isJa ? (
              <>
                3Dパフェ・ピザ＆バーガー<ruby>工房<rt>こうぼう</rt></ruby>
              </>
            ) : (
              '3D Parfait, Pizza & Burger Studio'
            )}
          </span>
          {room?.code && (
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-xs font-black shrink-0">
              PIN {room.code}
            </span>
          )}
        </div>

        {/* Dish Switcher (only when teacher allows Both/All and not finalized) */}
        {dishAllowMode === 'both' && stageMode === 'customize' && (
          <div className="flex items-center gap-0.5 sm:gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 sm:p-1 shrink-0">
            <button
              type="button"
              onClick={() => handleSelectDish('parfait')}
              className={`px-1.5 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-black transition-all whitespace-nowrap ${
                dish === 'parfait'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              🍨 <span className="hidden min-[400px]:inline">{isJa ? 'パフェ' : 'Parfait'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectDish('pizza')}
              className={`px-1.5 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-black transition-all whitespace-nowrap ${
                dish === 'pizza'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              🍕 <span className="hidden min-[400px]:inline">{isJa ? 'ピザ' : 'Pizza'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectDish('burger')}
              className={`px-1.5 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-black transition-all whitespace-nowrap ${
                dish === 'burger'
                  ? 'bg-red-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              🍔 <span className="hidden min-[400px]:inline">{isJa ? 'バーガー' : 'Burger'}</span>
            </button>
          </div>
        )}

        <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
          <span className="hidden md:inline-block px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-black text-slate-700 dark:text-slate-200 max-w-[130px] truncate">
            {player?.attendanceNumber ? `#${player.attendanceNumber} ` : ''}
            {studentName}
          </span>
          <button
            type="button"
            onClick={() => setLanguage(isJa ? 'en' : 'ja')}
            className="h-8 sm:h-9 px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-black text-slate-800 dark:text-slate-100 cursor-pointer"
          >
            {isJa ? 'EN' : '日'}
          </button>
          {!demoMode && (
            <button
              type="button"
              onClick={onLeave}
              aria-label={isJa ? 'でる' : 'Exit Studio'}
              className="h-9 px-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-rose-100 dark:hover:bg-rose-950 text-slate-700 dark:text-slate-200 flex items-center gap-1 text-xs font-black"
            >
              <LogOut size={14} />
              <span className="hidden sm:inline">{isJa ? 'でる' : 'Exit'}</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Content Area: Full-bleed for Select, 2-Column Landscape Split for Customize/Finalized */}
      <div className="relative flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
        {/* 3D Viewport */}
        <div
          className={`relative overflow-hidden ${
            stageMode === 'select'
              ? 'flex-1 w-full h-full'
              : 'h-[42%] md:h-full md:flex-1 min-h-0'
          }`}
        >
          <div ref={canvasHostRef} className="w-full h-full" />

          {/* Floating Camera & Physics Controls over 3D canvas */}
          {stageMode !== 'select' && (
            <div className="absolute bottom-3 left-3 flex items-center gap-1.5 z-10 flex-wrap">
              <button
                type="button"
                onClick={() => setIsRotating((r) => !r)}
                aria-label={isRotating ? (isJa ? 'かいてんをとめる' : 'Pause rotation') : isJa ? 'かいてんさせる' : 'Spin 3D dish'}
                className="h-9 px-3 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-black flex items-center gap-1.5 shadow-sm"
              >
                {isRotating ? <Pause size={14} /> : <Play size={14} />}
                <span className="hidden sm:inline">
                  {isRotating ? (isJa ? 'とめる' : 'Pause') : isJa ? 'まわす' : 'Spin'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setCameraPreset((p) => (p === 'hero' ? 'top' : 'hero'))}
                aria-label={cameraPreset === 'top' ? (isJa ? 'よこからみる' : 'Side angle view') : isJa ? 'うえからみる' : 'Top view'}
                className="h-9 px-3 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-black flex items-center gap-1.5 shadow-sm"
              >
                <Eye size={14} />
                <span className="hidden sm:inline">
                  {cameraPreset === 'top'
                    ? isJa
                      ? 'よこから'
                      : 'Angle'
                    : isJa
                    ? 'うえから'
                    : 'Top View'}
                </span>
              </button>
              {dish === 'burger' && stageMode === 'customize' && burgerStep !== 'combo' && (
                <button
                  type="button"
                  onClick={() => stageRef.current?.squishBurger()}
                  className="h-9 px-3 rounded-xl bg-amber-400/95 hover:bg-amber-300 border border-amber-500 text-slate-950 text-xs font-black flex items-center gap-1 shadow-sm active:scale-95 transition-transform whitespace-nowrap"
                >
                  <span>🍔</span>
                  <span>{isJa ? 'ギュッと！' : 'Squish!'}</span>
                </button>
              )}
              {dish === 'parfait' && stageMode === 'customize' && !isParfaitIceCreamStep && (
                <button
                  type="button"
                  onClick={() => {
                    soundEffects.playTick();
                    setPizzaDropMode((m) => (m === 'toss' ? 'sprinkle' : 'toss'));
                  }}
                  className="h-9 px-3 rounded-xl bg-rose-50/95 dark:bg-rose-950/90 border border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200 text-xs font-black flex items-center gap-1.5 shadow-sm whitespace-nowrap"
                >
                  {pizzaDropMode === 'toss' ? <Wind size={14} /> : <ArrowDownToLine size={14} />}
                  <span>
                    {pizzaDropMode === 'toss'
                      ? isJa
                        ? 'よこから'
                        : 'Toss'
                      : isJa
                      ? 'うえから'
                      : 'Drop'}
                  </span>
                </button>
              )}
              {dish === 'parfait' &&
                stageMode === 'customize' &&
                !isParfaitIceCreamStep &&
                selectedToppings.length > 0 && (
                  <button
                    type="button"
                    onClick={() => stageRef.current?.jiggleParfait()}
                    className="h-9 px-3 rounded-xl bg-amber-400/95 hover:bg-amber-300 border border-amber-500 text-slate-950 text-xs font-black flex items-center gap-1 shadow-sm active:scale-95 transition-transform whitespace-nowrap"
                  >
                    <span>🍨</span>
                    <span>{isJa ? 'プルプル！' : 'Jiggle!'}</span>
                  </button>
                )}
              {dish === 'pizza' && stageMode === 'customize' && (
                <button
                  type="button"
                  onClick={() => {
                    soundEffects.playTick();
                    setPizzaDropMode((m) => (m === 'toss' ? 'sprinkle' : 'toss'));
                  }}
                  className="h-9 px-3 rounded-xl bg-emerald-50/95 dark:bg-emerald-950/90 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 text-xs font-black flex items-center gap-1.5 shadow-sm whitespace-nowrap"
                >
                  {pizzaDropMode === 'toss' ? <Wind size={14} /> : <ArrowDownToLine size={14} />}
                  <span>
                    {pizzaDropMode === 'toss'
                      ? isJa
                        ? 'よこから'
                        : 'Toss'
                      : isJa
                      ? 'うえから'
                      : 'Drop'}
                  </span>
                </button>
              )}
              {dish === 'pizza' && stageMode === 'customize' && selectedToppings.length > 0 && (
                <button
                  type="button"
                  disabled={isTossCoolingDown}
                  onClick={() => stageRef.current?.jostlePizza()}
                  className="h-9 px-3 rounded-xl bg-amber-400/95 hover:bg-amber-300 disabled:opacity-45 disabled:cursor-not-allowed border border-amber-500 text-slate-950 text-xs font-black flex items-center gap-1 shadow-sm active:scale-95 transition-transform whitespace-nowrap"
                >
                  <span>🍕</span>
                  <span>
                    {isTossCoolingDown
                      ? isJa
                        ? 'まってね...'
                        : 'Settling...'
                      : isJa
                      ? 'シェイク！'
                      : 'Shake!'}
                  </span>
                </button>
              )}
            </div>
          )}

          {/* Dish Picker Overlay (Select Mode — 3-Column Landscape) */}
          {stageMode === 'select' && (
            <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-2.5 sm:p-4 md:p-6 demo-safe-bottom">
              <div className="pointer-events-auto mx-auto text-center bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 rounded-2xl px-3.5 py-2 sm:px-5 sm:py-3 shadow-md max-w-2xl">
                <p className="text-[10px] sm:text-xs font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  What do you want? / What would you like?
                </p>
                <h1 className="text-base sm:text-2xl md:text-3xl font-black text-slate-900 dark:text-white mt-0.5 leading-tight">
                  {isJa ? (
                    <>
                      すきなりょうりをえらんで<ruby>作<rt>つく</rt></ruby>ろう！
                    </>
                  ) : (
                    'Choose Your 3D Creation!'
                  )}
                </h1>
              </div>

              <div className="pointer-events-auto mx-auto grid w-full max-w-5xl grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3 md:gap-4">
                <button
                  type="button"
                  onClick={() => handleSelectDish('parfait')}
                  onMouseEnter={() => setHoverDish('parfait')}
                  onMouseLeave={() => setHoverDish(null)}
                  className="group rounded-2xl border-2 sm:border-3 border-rose-300 dark:border-rose-700 bg-white/95 dark:bg-slate-900/95 p-2.5 sm:p-3.5 md:p-4 text-left shadow-xl hover:-translate-y-1 hover:border-rose-500 transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm sm:text-lg md:text-xl font-black text-slate-900 dark:text-white">
                      🍨 {isJa ? 'パフェをつくる' : 'Make a Parfait'}
                    </span>
                    <ArrowRight
                      size={18}
                      className="text-rose-600 group-hover:translate-x-1 transition-transform shrink-0"
                    />
                  </div>
                  <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs md:text-sm font-bold text-slate-600 dark:text-slate-300 leading-snug">
                    {isJa
                      ? 'すきなアイス1〜3こ＋くだもの1〜9こ！'
                      : 'Choose 1–3 ice cream scoops + 1–9 fresh fruits!'}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectDish('pizza')}
                  onMouseEnter={() => setHoverDish('pizza')}
                  onMouseLeave={() => setHoverDish(null)}
                  className="group rounded-2xl border-2 sm:border-3 border-emerald-300 dark:border-emerald-700 bg-white/95 dark:bg-slate-900/95 p-2.5 sm:p-3.5 md:p-4 text-left shadow-xl hover:-translate-y-1 hover:border-emerald-500 transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm sm:text-lg md:text-xl font-black text-slate-900 dark:text-white">
                      🍕 {isJa ? 'ピザをつくる' : 'Make a Pizza'}
                    </span>
                    <ArrowRight
                      size={18}
                      className="text-emerald-600 group-hover:translate-x-1 transition-transform shrink-0"
                    />
                  </div>
                  <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs md:text-sm font-bold text-slate-600 dark:text-slate-300 leading-snug">
                    {isJa
                      ? 'トマト＆チーズ＋すきなトッピングを1〜20こ！'
                      : 'Tomato & mozzarella base + 1 to 20 toppings!'}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectDish('burger')}
                  onMouseEnter={() => setHoverDish('burger')}
                  onMouseLeave={() => setHoverDish(null)}
                  className="group rounded-2xl border-2 sm:border-3 border-red-300 dark:border-red-700 bg-white/95 dark:bg-slate-900/95 p-2.5 sm:p-3.5 md:p-4 text-left shadow-xl hover:-translate-y-1 hover:border-red-500 transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm sm:text-lg md:text-xl font-black text-slate-900 dark:text-white">
                      🍔 {isJa ? 'バーガーをつくる' : 'Make a Burger'}
                    </span>
                    <ArrowRight
                      size={18}
                      className="text-red-600 group-hover:translate-x-1 transition-transform shrink-0"
                    />
                  </div>
                  <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs md:text-sm font-bold text-slate-600 dark:text-slate-300 leading-snug">
                    {isJa
                      ? 'パティ1〜3枚・やさい・ソース＋自由なサイド＆ドリンク！'
                      : 'Stack 1–3 patties, extras, veggies, sauce + optional combo!'}
                  </p>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Side Panel (Customize Mode) */}
        {stageMode === 'customize' && (
          <aside className="h-[58%] md:h-full md:w-[410px] lg:w-[450px] bg-white dark:bg-slate-900 border-t md:border-t-0 md:border-l border-slate-200 dark:border-slate-800 p-3 sm:p-4 flex flex-col justify-between gap-2.5 overflow-hidden shrink-0 z-10">
            {/* Panel Title & Counter */}
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <div className="min-w-0">
                {dish === 'parfait' && (
                  <div className="text-[10px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400">
                    {isParfaitIceCreamStep
                      ? isJa
                        ? 'ステップ 1 / 2 · アイスをえらぶ'
                        : 'STEP 1 / 2 · CHOOSE ICE CREAM'
                      : isJa
                      ? 'ステップ 2 / 2 · フルーツをえらぶ'
                      : 'STEP 2 / 2 · CHOOSE FRUITS'}
                  </div>
                )}
                {dish === 'burger' && (
                  <div className="text-[10px] font-black uppercase tracking-wider text-red-600 dark:text-red-400">
                    {burgerStep === 'protein'
                      ? isJa
                        ? 'ステップ 1 / 3 · パティ＆トッピング'
                        : 'STEP 1 / 3 · PROTEIN & EXTRAS'
                      : burgerStep === 'veggies_sauce'
                      ? isJa
                        ? 'ステップ 2 / 3 · やさい＆ソース'
                        : 'STEP 2 / 3 · VEGGIES & SAUCE'
                      : isJa
                      ? 'ステップ 3 / 3 · サイド＆ドリンク（自由）'
                      : 'STEP 3 / 3 · SIDE & DRINK (OPTIONAL)'}
                  </div>
                )}
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
                  {isParfaitIceCreamStep
                    ? isJa
                      ? 'アイスを1〜3こえらぼう'
                      : 'Pick Ice Cream Scoops'
                    : dish === 'burger'
                    ? burgerStep === 'protein'
                      ? isJa
                        ? 'パティ＆トッピングをえらぼう'
                        : 'Pick Patty & Extras'
                      : burgerStep === 'veggies_sauce'
                      ? isJa
                        ? 'やさい＆ソースをえらぼう'
                        : 'Add Veggies & Sauce'
                      : isJa
                      ? 'サイド＆ドリンク（自由）'
                      : 'Add Side & Drink'
                    : isJa
                    ? DISH_BASE_INFO[dish].jaTitle
                    : DISH_BASE_INFO[dish].title}
                </h2>
                {dish !== 'burger' && (
                  <div className="mt-0.5 flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-black tabular-nums ${
                        (isParfaitIceCreamStep ? isAtMaxScoops : isAtMax)
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {isParfaitIceCreamStep
                        ? `${parfaitScoops.length} / ${MAX_PARFAIT_SCOOPS}${isAtMaxScoops ? ' MAX' : ''}`
                        : `${selectedToppings.length} / ${maxToppings}${isAtMax ? ' MAX' : ''}`}
                    </span>
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">
                      {isParfaitIceCreamStep
                        ? isJa
                          ? 'タップで＋1（おなじ味もOK）'
                          : 'Tap to drop (+1, multiples OK)'
                        : isJa
                        ? 'タップで＋1（おなじ具材もOK）'
                        : 'Tap to add (+1, multiples OK)'}
                    </span>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {dish === 'parfait' && !isParfaitIceCreamStep && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEffects.playTick();
                      setValidationError(null);
                      setParfaitStep('ice_cream');
                    }}
                    className="h-9 px-2.5 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-200 text-xs font-black flex items-center gap-1 shrink-0 whitespace-nowrap"
                  >
                    <ArrowLeft size={13} />
                    <span>{isJa ? 'アイス' : 'Scoops'}</span>
                  </button>
                )}
                {dish === 'burger' && burgerStep !== 'protein' && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEffects.playTick();
                      setValidationError(null);
                      setBurgerStep(burgerStep === 'combo' ? 'veggies_sauce' : 'protein');
                    }}
                    className="h-9 px-2.5 rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-200 text-xs font-black flex items-center gap-1 shrink-0 whitespace-nowrap"
                  >
                    <ArrowLeft size={13} />
                    <span>
                      {burgerStep === 'combo'
                        ? isJa
                          ? 'やさい'
                          : 'Toppings'
                        : isJa
                        ? 'パティ'
                        : 'Patty'}
                    </span>
                  </button>
                )}
                {dish === 'pizza' && (
                  <button
                    type="button"
                    disabled={kitchenLocked && Boolean(activeSubmittedOrder)}
                    onClick={handleDeluxePizza}
                    className="h-9 px-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-xs font-black disabled:opacity-40 flex items-center gap-1 shadow-sm active:scale-95 transition-transform whitespace-nowrap"
                  >
                    <Dices size={14} />
                    <span>{isJa ? 'デラックス' : 'Deluxe'}</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={
                    dish === 'burger'
                      ? kitchenLocked && Boolean(activeSubmittedOrder)
                      : isParfaitIceCreamStep
                      ? parfaitScoops.length === 0
                      : selectedToppings.length === 0
                  }
                  onClick={handleClearToppings}
                  className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-black text-slate-700 dark:text-slate-200 disabled:opacity-40 flex items-center gap-1 shrink-0"
                >
                  <RotateCcw size={14} />
                  <span>{isJa ? 'リセット' : 'Clear'}</span>
                </button>
              </div>
            </div>

            {/* Buttons Grid (Parfait / Pizza / 3-Step Burger Builder) */}
            <div className="flex-1 min-h-0 overflow-y-auto pr-0.5">
              {dish === 'burger' ? (
                <BurgerBuilderControls
                  step={burgerStep}
                  config={burgerConfig}
                  isJa={isJa}
                  disabled={kitchenLocked && Boolean(activeSubmittedOrder)}
                  onChange={setBurgerConfig}
                />
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {isParfaitIceCreamStep
                    ? PARFAIT_ICE_CREAM_FLAVORS.map((flavor) => renderIceCreamButton(flavor))
                    : dish === 'parfait'
                    ? PARFAIT_FRUITS.map((f) => renderToppingButton(f))
                    : [
                        ...PIZZA_VEGETABLES.map((v) => renderToppingButton(v)),
                        ...PIZZA_EXTRAS.map((e) => renderToppingButton(e)),
                      ]}
                </div>
              )}
            </div>

            {/* Validation + Step CTA */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 shrink-0 space-y-2 demo-safe-bottom">
              {validationError && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-700 px-3 py-2 text-xs font-black text-rose-700 dark:text-rose-200">
                  {validationError}
                </div>
              )}
              {isParfaitIceCreamStep ? (
                <button
                  type="button"
                  onClick={handleConfirmScoops}
                  className={`h-13 w-full rounded-2xl text-white font-black text-base sm:text-lg shadow-lg active:scale-98 transition-all flex items-center justify-center gap-2 ${accentBg}`}
                >
                  <span>{isJa ? 'つぎへ：フルーツをえらぶ' : 'Next: Fruit Toppings'}</span>
                  <ArrowRight size={20} />
                </button>
              ) : dish === 'burger' && burgerStep === 'protein' ? (
                <button
                  type="button"
                  onClick={() => {
                    soundEffects.playChime();
                    setBurgerStep('veggies_sauce');
                  }}
                  className={`h-13 w-full rounded-2xl text-white font-black text-base sm:text-lg shadow-lg active:scale-98 transition-all flex items-center justify-center gap-2 ${accentBg}`}
                >
                  <span>{isJa ? 'つぎへ：やさい＆ソース' : 'Next: Veggies & Sauce'}</span>
                  <ArrowRight size={20} />
                </button>
              ) : dish === 'burger' && burgerStep === 'veggies_sauce' ? (
                <button
                  type="button"
                  onClick={() => {
                    soundEffects.playChime();
                    setBurgerStep('combo');
                  }}
                  className={`h-13 w-full rounded-2xl text-white font-black text-base sm:text-lg shadow-lg active:scale-98 transition-all flex items-center justify-center gap-2 ${accentBg}`}
                >
                  <span>{isJa ? 'つぎへ：サイド＆ドリンク' : 'Next: Side & Drink'}</span>
                  <ArrowRight size={20} />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting || (kitchenLocked && Boolean(activeSubmittedOrder))}
                  onClick={handleSubmitOrder}
                  className={`h-13 w-full rounded-2xl text-white font-black text-base sm:text-lg shadow-lg active:scale-98 transition-all flex items-center justify-center gap-2 disabled:opacity-50 ${accentBg}`}
                >
                  <Send size={20} />
                  <span>
                    {submitting
                      ? isJa
                        ? 'そうしん中...'
                        : 'Submitting...'
                      : activeSubmittedOrder
                      ? isJa
                        ? 'ちゅうもんをこうしん！'
                        : 'Update My Order!'
                      : isJa
                      ? 'ちゅうもんをだす！'
                      : 'Submit Order!'}
                  </span>
                </button>
              )}
              {isParfaitIceCreamStep
                ? !scoopValidation.valid && (
                    <p className="text-center text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      {isJa
                        ? 'アイスを 1〜3こ えらぼう（おなじ味もOK！）'
                        : 'Choose 1 to 3 ice cream scoops (multiples allowed!)'}
                    </p>
                  )
                : dish !== 'burger' &&
                  !validation.valid && (
                    <p className="text-center text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      {isJa
                        ? DISH_BASE_INFO[dish].jaRequirementHint
                        : DISH_BASE_INFO[dish].requirementHint}
                    </p>
                  )}
            </div>
          </aside>
        )}

        {/* Right Side Panel (Finalized / Submitted Mode) */}
        {stageMode === 'finalized' && (
          <aside className="h-[58%] md:h-full md:w-[440px] lg:w-[480px] bg-white dark:bg-slate-900 border-t md:border-t-0 md:border-l border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3 overflow-hidden shrink-0 z-10">
            <div className="space-y-3 overflow-y-auto pr-0.5 flex-1 min-h-0">
              {/* Success Pill */}
              <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border-2 border-emerald-300 dark:border-emerald-700 p-3 flex items-center gap-3">
                <CheckCircle2 size={28} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div>
                  <div className="text-sm sm:text-base font-black text-emerald-900 dark:text-emerald-200">
                    {isMultiplayer
                      ? isJa
                        ? 'テレビのカウンターに並んだよ！'
                        : 'Sent to the Front TV Counter!'
                      : isJa
                      ? 'オリジナルりょうりが完成！'
                      : 'Your Creation is Ready!'}
                  </div>
                  <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    {isJa
                      ? 'よばれるまで、下の英語スピーチをれんしゅうして待とう！'
                      : 'Practice your English script below while waiting for your turn!'}
                  </p>
                </div>
              </div>

              {/* Practice Script Card */}
              <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/35 border-2 border-amber-300 dark:border-amber-700 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <Sparkles size={14} />
                    {isJa ? 'はっぴょうの台本' : 'Your Presentation Script'}
                  </span>
                  {canUseSpeech && (
                    <button
                      type="button"
                      onClick={handleReadAloud}
                      className="h-8 px-2.5 rounded-lg bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-xs font-black text-slate-800 dark:text-slate-100 flex items-center gap-1"
                    >
                      <Volume2 size={14} />
                      <span>{isSpeaking ? '...' : isJa ? 'きく' : 'Listen'}</span>
                    </button>
                  )}
                </div>

                <div className="space-y-2">
                  {activeScriptLines.map((seg, i) => (
                    <div
                      key={i}
                      className={`rounded-xl px-3 py-2 text-sm font-bold leading-snug ${
                        seg.speaker === 'CLASS'
                          ? 'bg-white/70 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300'
                          : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-amber-200 dark:border-amber-800'
                      }`}
                    >
                      <span className="text-[11px] font-black uppercase tracking-wide text-amber-700 dark:text-amber-400 mr-1.5">
                        [{isJa ? seg.speakerLabelJa : seg.speakerLabelEn}]
                      </span>
                      &ldquo;{seg.text}&rdquo;
                    </div>
                  ))}
                </div>
              </div>

              {/* Selected Items Chips */}
              <div className="flex flex-wrap gap-1.5">
                {displayDish === 'burger'
                  ? displayBurgerChips.map((chip) => (
                      <span
                        key={chip.key}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-black text-slate-800 dark:text-slate-100"
                      >
                        <span>{chip.emoji}</span>
                        <span>{chip.label}</span>
                        {chip.badge && (
                          <span className="px-1 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[11px] font-black tabular-nums">
                            {chip.badge}
                          </span>
                        )}
                      </span>
                    ))
                  : groupedDisplayToppings.map(({ definition: item, count }) => (
                      <span
                        key={item.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-black text-slate-800 dark:text-slate-100"
                      >
                        <span>{item.emoji}</span>
                        <span>{item.label}</span>
                        {count > 1 && (
                          <span className="px-1 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[11px] font-black tabular-nums">
                            ×{count}
                          </span>
                        )}
                      </span>
                    ))}
              </div>
            </div>

            {/* Edit / Locked Footer */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 shrink-0 flex items-center gap-2 demo-safe-bottom">
              {kitchenLocked ? (
                <div className="h-12 w-full rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-black text-xs sm:text-sm flex items-center justify-center gap-2">
                  <Lock size={16} />
                  <span>
                    {isJa
                      ? '先生がキッチンをしめました（発表タイム！）'
                      : 'Kitchen closed — Presentation Time!'}
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleEditOrder}
                  className="h-12 w-full rounded-2xl border-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-black text-sm flex items-center justify-center gap-2"
                >
                  <Edit3 size={16} />
                  <span>{isJa ? 'ちゅうもんをかえる' : 'Edit My Creation'}</span>
                </button>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
