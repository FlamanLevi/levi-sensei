import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  Dices,
  Edit3,
  Eye,
  Layers,
  Minus,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Wind,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useClassroom } from '@/context/ClassroomContext';
import { soundEffects } from '@/services/soundEffects';
import {
  DEFAULT_BURGER_CONFIG,
  DISH_BASE_INFO,
  MAX_PARFAIT_SCOOPS,
  PARFAIT_FRUITS,
  PARFAIT_ICE_CREAM_FLAVORS,
  PIZZA_EXTRAS,
  PIZZA_VEGETABLES,
  addIceCreamScoop,
  addTopping,
  generateDeluxePizzaToppings,
  getIceCreamCounts,
  getMaxToppingsForDish,
  getToppingCounts,
  removeOneIceCreamScoop,
  removeOneTopping,
  validateIceCreamScoops,
  validateOrder,
  type BurgerConfig,
  type DishType,
  type IceCreamFlavorDefinition,
  type IceCreamFlavorId,
  type ToppingDefinition,
  type ToppingId,
} from './orderRules';
import {
  CulinaryStage,
  type CameraPreset,
  type PizzaDropMode,
  type StageState,
} from './scene/CulinaryStage';
import {
  BurgerBuilderControls,
  type BurgerBuilderStep,
} from './BurgerBuilderControls';

interface ParfaitPizzaStreamABuilderProps {
  dish: DishType;
}

/**
 * Stream A (Front TV / Whole-Class) 3D Parfait & Pizza Builder.
 * - No scripts, no room PIN/QR — pure ingredient buttons on the left Teacher Stand
 * - Supports multiples of the same ingredient up to the dish total cap (9 parfait / 10 pizza)
 * - Tap "Submit Order" to minimize the menu bar and unveil the fancied-up Gourmet Hero dish full-screen!
 */
export const ParfaitPizzaStreamABuilder: React.FC<ParfaitPizzaStreamABuilderProps> = ({
  dish,
}) => {
  const { language } = useLanguage();
  const { theme } = useClassroom();
  const isJa = language === 'ja';
  const isDark = theme === 'dark';

  const [parfaitScoops, setParfaitScoops] = useState<IceCreamFlavorId[]>([]);
  const [parfaitStep, setParfaitStep] = useState<'ice_cream' | 'fruits'>('ice_cream');
  const [parfaitToppings, setParfaitToppings] = useState<ToppingId[]>([]);
  const [pizzaToppings, setPizzaToppings] = useState<ToppingId[]>([]);
  const [burgerConfig, setBurgerConfig] = useState<BurgerConfig>(() => ({
    ...DEFAULT_BURGER_CONFIG,
  }));
  const [burgerStep, setBurgerStep] = useState<BurgerBuilderStep>('protein');
  const [burgerExploded, setBurgerExploded] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isRotating, setIsRotating] = useState(true);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('hero');
  const [pizzaDropMode, setPizzaDropMode] = useState<PizzaDropMode>('toss');
  const [isTossCoolingDown, setIsTossCoolingDown] = useState(false);
  const [cheeseOpacityPct, setCheeseOpacityPct] = useState<number>(100);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Reset submitted state cleanly if teacher switches Parlor <-> Pizzeria <-> Diner
  const prevDishRef = useRef<DishType>(dish);
  useEffect(() => {
    if (prevDishRef.current !== dish) {
      prevDishRef.current = dish;
      setIsSubmitted(false);
      setCameraPreset('hero');
      setValidationError(null);
      setIsTossCoolingDown(false);
      setCheeseOpacityPct(100);
      setBurgerExploded(false);
      if (dish === 'parfait' && parfaitScoops.length === 0) {
        setParfaitStep('ice_cream');
      }
    }
  }, [dish, parfaitScoops.length]);

  const isParfaitIceCreamStep = dish === 'parfait' && parfaitStep === 'ice_cream';
  const scoopCounts = useMemo(() => getIceCreamCounts(parfaitScoops), [parfaitScoops]);
  const scoopValidation = useMemo(() => validateIceCreamScoops(parfaitScoops), [parfaitScoops]);
  const isAtMaxScoops = parfaitScoops.length >= MAX_PARFAIT_SCOOPS;

  const selectedToppings = dish === 'parfait' ? parfaitToppings : pizzaToppings;
  const maxToppings = getMaxToppingsForDish(dish);
  const isAtMax = selectedToppings.length >= maxToppings;
  const toppingCounts = useMemo(
    () => getToppingCounts(selectedToppings),
    [selectedToppings]
  );
  const validation = useMemo(
    () => validateOrder(dish, selectedToppings),
    [dish, selectedToppings]
  );

  const stageState: StageState = useMemo(
    () => ({
      stageMode: isSubmitted ? 'finalized' : 'customize',
      dish,
      selectedToppings,
      selectedIceCream: dish === 'parfait' ? parfaitScoops : undefined,
      burgerConfig: dish === 'burger' ? burgerConfig : undefined,
      burgerShowTopBun: dish === 'burger' ? burgerStep === 'combo' || isSubmitted : undefined,
      burgerShowTray: dish === 'burger' ? burgerStep === 'combo' || isSubmitted : undefined,
      burgerExploded: isSubmitted && dish === 'burger' && burgerExploded,
      isRotating,
      cameraPreset,
      hoverDish: null,
      pizzaDropMode,
      bakedCheeseOpacity: isSubmitted && dish === 'pizza' ? cheeseOpacityPct / 100 : 1,
    }),
    [
      isSubmitted,
      dish,
      selectedToppings,
      parfaitScoops,
      burgerConfig,
      burgerStep,
      burgerExploded,
      isRotating,
      cameraPreset,
      pizzaDropMode,
      cheeseOpacityPct,
    ]
  );

  // Mount clean Builder stage while customizing, and full Gourmet Hero stage (Parlor Counter / Brick-Oven Kitchen / Retro Diner) when submitted!
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<CulinaryStage | null>(null);

  useEffect(() => {
    const el = canvasHostRef.current;
    if (!el) return;

    setIsTossCoolingDown(false);
    const stage = new CulinaryStage(el, stageState, {
      isStudentView: false,
      heroMode: isSubmitted,
      isDarkTheme: isDark,
      hidePennantFlag: true,
      onPizzaJostled: isSubmitted ? undefined : () => soundEffects.playPopcornPop(),
      onPizzaTossStateChange: isSubmitted ? undefined : (cooling) => setIsTossCoolingDown(cooling),
      onParfaitJiggled: isSubmitted ? undefined : () => soundEffects.playPopcornPop(),
      onBurgerSquished: isSubmitted ? undefined : () => soundEffects.playPopcornPop(),
    });
    stageRef.current = stage;

    let confettiTimer: ReturnType<typeof setTimeout> | null = null;
    if (isSubmitted) {
      confettiTimer = setTimeout(() => {
        stage.triggerConfettiBurst();
      }, 240);
    }

    return () => {
      if (confettiTimer) clearTimeout(confettiTimer);
      stage.dispose();
      stageRef.current = null;
    };
    // Recreate stage only when switching between Customize builder and Gourmet Hero reveal
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSubmitted]);

  useEffect(() => {
    stageRef.current?.updateState(stageState);
  }, [stageState]);

  useEffect(() => {
    stageRef.current?.setTheme(isDark);
  }, [isDark]);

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
  }, [dish, cancelDeluxeCascade]);

  useEffect(() => {
    return () => cancelDeluxeCascade();
  }, [cancelDeluxeCascade]);

  const handleDeluxePizza = useCallback(() => {
    if (dish !== 'pizza') return;
    cancelDeluxeCascade();
    setValidationError(null);
    const queue = generateDeluxePizzaToppings();
    deluxeRemainingRef.current = [...queue];
    setPizzaToppings([]);

    // Throw the first volley immediately, then cascade the remaining 19 every 80ms!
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
  }, [dish, cancelDeluxeCascade]);

  const handleAddTopping = useCallback(
    (id: ToppingId) => {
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
    [dish, maxToppings, cancelDeluxeCascade]
  );

  const handleRemoveOneTopping = useCallback(
    (id: ToppingId) => {
      cancelDeluxeCascade();
      setValidationError(null);
      soundEffects.playTick();
      if (dish === 'parfait') {
        setParfaitToppings((prev) => removeOneTopping(prev, id));
      } else {
        setPizzaToppings((prev) => removeOneTopping(prev, id));
      }
    },
    [dish, cancelDeluxeCascade]
  );

  const handleAddScoop = useCallback((flavor: IceCreamFlavorId) => {
    setValidationError(null);
    setParfaitScoops((prev) => {
      if (prev.length >= MAX_PARFAIT_SCOOPS) {
        soundEffects.playTick();
        return prev;
      }
      soundEffects.playPopcornPop();
      return addIceCreamScoop(prev, flavor);
    });
  }, []);

  const handleRemoveOneScoop = useCallback((flavor: IceCreamFlavorId) => {
    setValidationError(null);
    soundEffects.playTick();
    setParfaitScoops((prev) => removeOneIceCreamScoop(prev, flavor));
  }, []);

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

  const handleClear = useCallback(() => {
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

  const handleSubmit = useCallback(() => {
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
    setCameraPreset('hero');
    setIsRotating(true);
    setCheeseOpacityPct(100);
    setBurgerExploded(false);
    setIsSubmitted(true);
    soundEffects.playFanfare();
  }, [dish, parfaitScoops, selectedToppings, maxToppings, isJa, cancelDeluxeCascade]);

  const handleEdit = useCallback(() => {
    soundEffects.playTick();
    setCameraPreset('hero');
    setIsSubmitted(false);
  }, []);

  const handleNewOrder = useCallback(() => {
    cancelDeluxeCascade();
    soundEffects.playTick();
    if (dish === 'parfait') {
      setParfaitScoops([]);
      setParfaitToppings([]);
      setParfaitStep('ice_cream');
    } else if (dish === 'burger') {
      setBurgerConfig({ ...DEFAULT_BURGER_CONFIG });
      setBurgerStep('protein');
    } else {
      setPizzaToppings([]);
    }
    setValidationError(null);
    setCameraPreset('hero');
    setCheeseOpacityPct(100);
    setBurgerExploded(false);
    setIsSubmitted(false);
  }, [dish, cancelDeluxeCascade]);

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

  const renderToppingTile = (item: ToppingDefinition) => {
    const count = toppingCounts[item.id] || 0;
    const active = count > 0;
    const canAdd = !isAtMax;

    return (
      <div
        key={item.id}
        className={`flex min-h-[44px] items-stretch rounded-xl border-2 overflow-hidden transition-all ${
          active
            ? `${accentBorder} ${
                dish === 'parfait' ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white'
              } shadow-md`
            : canAdd
            ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:border-slate-400 dark:hover:border-slate-500'
            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-400 dark:text-slate-500 opacity-60'
        }`}
      >
        <button
          type="button"
          disabled={!canAdd}
          onClick={() => handleAddTopping(item.id)}
          className="flex-1 min-w-0 flex items-center justify-between gap-1 px-2 py-1 text-left active:scale-[0.98] disabled:cursor-not-allowed"
          title={
            canAdd
              ? isJa
                ? `${item.jaLabel}を＋1追加`
                : `Add 1 ${item.label}`
              : isJa
              ? `最大 ${maxToppings} こまでです`
              : `Max ${maxToppings} toppings reached`
          }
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
              <span className="block text-xs font-black leading-tight truncate">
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
            className="w-7 shrink-0 flex items-center justify-center border-l border-white/25 bg-black/15 hover:bg-black/25 active:bg-black/35 text-white transition-colors"
            title={isJa ? '1つへらす' : 'Remove 1'}
          >
            <Minus size={13} />
          </button>
        )}
      </div>
    );
  };

  const renderIceCreamTile = (flavor: IceCreamFlavorDefinition) => {
    const count = scoopCounts[flavor.id] || 0;
    const active = count > 0;
    const canAdd = !isAtMaxScoops;

    return (
      <div
        key={flavor.id}
        className={`flex min-h-[44px] items-stretch rounded-xl border-2 overflow-hidden transition-all ${
          active
            ? 'border-rose-500 bg-rose-600 text-white shadow-md'
            : canAdd
            ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:border-slate-400 dark:hover:border-slate-500'
            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-400 dark:text-slate-500 opacity-60'
        }`}
      >
        <button
          type="button"
          disabled={!canAdd}
          onClick={() => handleAddScoop(flavor.id)}
          className="flex-1 min-w-0 flex items-center justify-between gap-1 px-2 py-1 text-left active:scale-[0.98] disabled:cursor-not-allowed"
          title={
            canAdd
              ? isJa
                ? `${flavor.jaLabel}アイスを＋1追加`
                : `Drop 1 scoop of ${flavor.label}`
              : isJa
              ? `アイスは最大 ${MAX_PARFAIT_SCOOPS} こまでです`
              : `Max ${MAX_PARFAIT_SCOOPS} scoops reached`
          }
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
              <span className="block text-xs font-black leading-tight truncate">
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

        {active && (
          <button
            type="button"
            onClick={() => handleRemoveOneScoop(flavor.id)}
            aria-label={isJa ? `${flavor.jaLabel}を1つへらす` : `Remove one ${flavor.label} scoop`}
            className="w-7 shrink-0 flex items-center justify-center border-l border-white/25 bg-black/15 hover:bg-black/25 active:bg-black/35 text-white transition-colors"
            title={isJa ? '1つへらす' : 'Remove 1'}
          >
            <Minus size={13} />
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="w-full h-full flex flex-col-reverse md:flex-row overflow-hidden bg-[#E8E2D8] dark:bg-slate-950 relative">
      {/* LEFT INGREDIENT MENU SIDEBAR — Minimizes completely on Submit Order to showcase the fancied-up dish! */}
      {!isSubmitted && (
        <aside className="h-[52%] md:h-full md:w-[395px] lg:w-[435px] bg-white/97 dark:bg-slate-900/97 border-t md:border-t-0 md:border-r border-slate-200 dark:border-slate-800 p-3 flex flex-col justify-between gap-2 overflow-hidden shrink-0 z-10 shadow-xl">
          {/* Header Row */}
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
            <div className="min-w-0">
              <div className="text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
                {dish === 'parfait'
                  ? isParfaitIceCreamStep
                    ? isJa
                      ? 'ステップ 1 / 2 · アイスをえらぶ'
                      : 'STEP 1 / 2 · CHOOSE ICE CREAM'
                    : isJa
                    ? 'ステップ 2 / 2 · フルーツをえらぶ'
                    : 'STEP 2 / 2 · CHOOSE FRUITS'
                  : dish === 'burger'
                  ? burgerStep === 'protein'
                    ? isJa
                      ? 'ステップ 1 / 3 · パティ＆トッピング'
                      : 'STEP 1 / 3 · PROTEIN & EXTRAS'
                    : burgerStep === 'veggies_sauce'
                    ? isJa
                      ? 'ステップ 2 / 3 · やさい＆ソース'
                      : 'STEP 2 / 3 · VEGGIES & SAUCE'
                    : isJa
                    ? 'ステップ 3 / 3 · サイド＆ドリンク（自由）'
                    : 'STEP 3 / 3 · SIDE & DRINK (OPTIONAL)'
                  : isJa
                  ? 'テレビ操作モード (STREAM A)'
                  : 'FRONT TV BUILDER (STREAM A)'}
              </div>
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
                {isParfaitIceCreamStep
                  ? isJa
                    ? 'アイスを1〜3こ選ぼう'
                    : 'Pick Ice Cream Scoops'
                  : dish === 'burger'
                  ? burgerStep === 'protein'
                    ? isJa
                      ? 'パティ＆トッピングを選ぼう'
                      : 'Pick Patty & Extras'
                    : burgerStep === 'veggies_sauce'
                    ? isJa
                      ? 'やさい＆ソースを選ぼう'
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
                        ? 'タップで＋1（同じ味OK）'
                        : 'Tap to drop (+1, multiples OK)'
                      : isJa
                      ? 'タップで＋1（同じ具材OK）'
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
                  title={isJa ? 'アイスを変更する' : 'Change ice cream scoops'}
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
                  onClick={handleDeluxePizza}
                  className="h-9 px-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-xs font-black flex items-center gap-1 shadow-sm active:scale-95 transition-transform whitespace-nowrap"
                  title={
                    isJa
                      ? 'ランダム20トッピングのデラックスピザ！'
                      : 'Random 20-topping Deluxe Pizza!'
                  }
                >
                  <Dices size={14} />
                  <span>{isJa ? 'デラックス' : 'Deluxe'}</span>
                </button>
              )}
              <button
                type="button"
                disabled={
                  dish === 'burger'
                    ? false
                    : isParfaitIceCreamStep
                    ? parfaitScoops.length === 0
                    : selectedToppings.length === 0
                }
                onClick={handleClear}
                className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-black text-slate-700 dark:text-slate-200 disabled:opacity-40 flex items-center gap-1 shrink-0"
              >
                <RotateCcw size={14} />
                <span>{isJa ? 'クリア' : 'Clear'}</span>
              </button>
            </div>
          </div>

          {/* Ingredient Buttons Grid (Parfait / Pizza / 3-Step Burger Builder) */}
          <div className="flex-1 min-h-0 overflow-y-auto pr-0.5">
            {dish === 'burger' ? (
              <BurgerBuilderControls
                step={burgerStep}
                config={burgerConfig}
                isJa={isJa}
                onChange={setBurgerConfig}
              />
            ) : (
              <div className="grid grid-cols-2 gap-1.5">
                {isParfaitIceCreamStep
                  ? PARFAIT_ICE_CREAM_FLAVORS.map((flavor) => renderIceCreamTile(flavor))
                  : dish === 'parfait'
                  ? PARFAIT_FRUITS.map((f) => renderToppingTile(f))
                  : [
                      ...PIZZA_VEGETABLES.map((v) => renderToppingTile(v)),
                      ...PIZZA_EXTRAS.map((e) => renderToppingTile(e)),
                    ]}
              </div>
            )}
          </div>

          {/* Primary CTA (Step Next OR Submit Order!) + Compact Camera Controls */}
          <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 shrink-0 space-y-2">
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
                <span>{isJa ? 'つぎへ：フルーツを選ぶ' : 'Next: Fruit Toppings'}</span>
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
                onClick={handleSubmit}
                className={`h-13 w-full rounded-2xl text-white font-black text-base sm:text-lg shadow-lg active:scale-98 transition-all flex items-center justify-center gap-2 ${accentBg}`}
              >
                <Sparkles size={20} />
                <span>{isJa ? 'ちゅうもんをだす！' : 'Submit Order!'}</span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsRotating((r) => !r)}
                className="h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-black text-xs flex items-center justify-center gap-1.5"
              >
                {isRotating ? <Pause size={14} /> : <Play size={14} />}
                <span>
                  {isRotating
                    ? isJa
                      ? '回転を止める'
                      : 'Pause Spin'
                    : isJa
                    ? '回転する'
                    : 'Resume Spin'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setCameraPreset((p) => (p === 'hero' ? 'top' : 'hero'))}
                className="h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-black text-xs flex items-center justify-center gap-1.5"
              >
                <Eye size={14} />
                <span>
                  {cameraPreset === 'top'
                    ? isJa
                      ? 'よこから見る'
                      : 'Angle View'
                    : isJa
                    ? 'うえから見る'
                    : 'Top View'}
                </span>
              </button>
            </div>

            {dish === 'burger' && burgerStep !== 'combo' && (
              <button
                type="button"
                onClick={() => stageRef.current?.squishBurger()}
                className="h-9 w-full rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-900 dark:text-amber-200 font-black text-xs flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-95 transition-transform"
                title={
                  isJa
                    ? 'バーガーをギュッと弾ませる！（バーガーをタップしてもOK）'
                    : 'Give the burger stack a bouncy squish! (Or tap the burger)'
                }
              >
                <span>🍔</span>
                <span>{isJa ? 'ギュッと！' : 'Squish!'}</span>
              </button>
            )}

            {dish === 'parfait' && !isParfaitIceCreamStep && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundEffects.playTick();
                    setPizzaDropMode((m) => (m === 'toss' ? 'sprinkle' : 'toss'));
                  }}
                  className="h-9 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 font-black text-xs flex items-center justify-center gap-1.5 whitespace-nowrap"
                  title={
                    isJa
                      ? 'フルーツの投げ方を切りかえる'
                      : 'Switch between Side Toss and Overhead Drop'
                  }
                >
                  {pizzaDropMode === 'toss' ? <Wind size={14} /> : <ArrowDownToLine size={14} />}
                  <span>
                    {pizzaDropMode === 'toss'
                      ? isJa
                        ? '横から投げる'
                        : 'Side Toss'
                      : isJa
                      ? '上からパラパラ'
                      : 'Overhead Drop'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={selectedToppings.length === 0}
                  onClick={() => stageRef.current?.jiggleParfait()}
                  className="h-9 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/50 disabled:opacity-45 disabled:cursor-not-allowed text-amber-900 dark:text-amber-200 font-black text-xs flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-95 transition-transform"
                  title={
                    isJa
                      ? 'パフェをプルプル揺らす！（グラスをタップしてもOK）'
                      : 'Give the parfait a whipped-cream jiggle! (Or tap the glass)'
                  }
                >
                  <span>🍨</span>
                  <span>{isJa ? 'プルプル！' : 'Jiggle!'}</span>
                </button>
              </div>
            )}

            {dish === 'pizza' && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundEffects.playTick();
                    setPizzaDropMode((m) => (m === 'toss' ? 'sprinkle' : 'toss'));
                  }}
                  className="h-9 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 font-black text-xs flex items-center justify-center gap-1.5 whitespace-nowrap"
                  title={
                    isJa
                      ? 'トッピングの投げ方を切りかえる'
                      : 'Switch between Side Toss and Overhead Sprinkle'
                  }
                >
                  {pizzaDropMode === 'toss' ? <Wind size={14} /> : <ArrowDownToLine size={14} />}
                  <span>
                    {pizzaDropMode === 'toss'
                      ? isJa
                        ? '横から投げる'
                        : 'Side Toss'
                      : isJa
                      ? '上からパラパラ'
                      : 'Overhead Drop'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={selectedToppings.length === 0 || isTossCoolingDown}
                  onClick={() => stageRef.current?.jostlePizza()}
                  className="h-9 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/50 disabled:opacity-45 disabled:cursor-not-allowed text-amber-900 dark:text-amber-200 font-black text-xs flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-95 transition-transform"
                  title={
                    isTossCoolingDown
                      ? isJa
                        ? 'トッピングが落ち着くまで待ってね！'
                        : 'Wait for toppings to settle before tossing again'
                      : isJa
                      ? 'ピザを力強くトス！（ピザをタップしてもOK）'
                      : 'Give the pizza a big chef toss! (Or tap the pizza)'
                  }
                >
                  <span>🍕</span>
                  <span>
                    {isTossCoolingDown
                      ? isJa
                        ? 'まってね...'
                        : 'Settling...'
                      : isJa
                      ? 'シェイク！'
                      : 'Toss Pie!'}
                  </span>
                </button>
              </div>
            )}

            {isParfaitIceCreamStep
              ? !scoopValidation.valid && (
                  <p className="text-center text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    {isJa
                      ? 'アイスを 1〜3こ えらぼう（おなじ味もOK！）'
                      : 'Choose 1 to 3 scoops (multiples allowed!)'}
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

      {/* 3D STAGE — Expands to 100% Full-Screen when Submitted to showcase the fancied-up Gourmet Hero dish! */}
      <div className="relative flex-1 min-h-0">
        <div ref={canvasHostRef} className="w-full h-full" />

        {/* Minimized Floating Control Pill when Submitted (leaves ~98% of the TV screen purely on the dish!) */}
        {isSubmitted && (
          <div className="absolute bottom-4 left-4 z-20 flex items-center gap-1.5 rounded-2xl bg-slate-950/85 border border-white/20 p-1.5 shadow-2xl backdrop-blur-sm">
            <button
              type="button"
              onClick={handleEdit}
              className="h-10 px-3.5 rounded-xl bg-white hover:bg-slate-100 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-1.5 shadow-sm"
            >
              <Edit3 size={15} />
              <span>{isJa ? 'トッピングを変える' : 'Edit Order'}</span>
            </button>
            <button
              type="button"
              onClick={handleNewOrder}
              className={`h-10 px-3.5 rounded-xl text-white font-black text-xs sm:text-sm flex items-center gap-1.5 shadow-sm ${accentBg}`}
            >
              <RefreshCw size={15} />
              <span>{isJa ? '新しく作る' : 'New Order'}</span>
            </button>
            <button
              type="button"
              onClick={() => setIsRotating((r) => !r)}
              className="h-10 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-black text-xs flex items-center gap-1.5"
            >
              {isRotating ? <Pause size={14} /> : <Play size={14} />}
              <span className="hidden sm:inline">
                {isRotating ? (isJa ? '停止' : 'Pause') : isJa ? '回転' : 'Spin'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setCameraPreset((p) => (p === 'hero' ? 'top' : 'hero'))}
              className="h-10 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-black text-xs flex items-center gap-1.5"
            >
              <Eye size={14} />
              <span className="hidden sm:inline">
                {cameraPreset === 'top'
                  ? isJa
                    ? '横から'
                    : 'Angle'
                  : isJa
                  ? '上から'
                  : 'Top View'}
              </span>
            </button>
            {dish === 'pizza' && (
              <button
                type="button"
                onClick={() => {
                  soundEffects.playTick();
                  setCheeseOpacityPct((p) => (p <= 0 ? 100 : p - 25));
                }}
                className={`h-10 px-3 rounded-xl font-black text-xs flex items-center gap-1.5 tabular-nums transition-colors ${
                  cheeseOpacityPct === 0
                    ? 'bg-slate-800/80 hover:bg-slate-700 text-slate-400 border border-slate-700'
                    : 'bg-amber-400/20 hover:bg-amber-400/30 text-amber-200 border border-amber-400/40'
                }`}
                title={
                  isJa
                    ? 'チーズの透明度を切り替え (100% → 75% → 50% → 25% → 0%)'
                    : 'Cycle melted cheese opacity (100% → 75% → 50% → 25% → 0%)'
                }
              >
                <span aria-hidden="true">🧀</span>
                <span className="min-w-[34px] text-center">{cheeseOpacityPct}%</span>
              </button>
            )}
            {dish === 'burger' && (
              <button
                type="button"
                onClick={() => {
                  soundEffects.playTick();
                  setBurgerExploded((e) => !e);
                }}
                className={`h-10 px-3 rounded-xl font-black text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  burgerExploded
                    ? 'bg-amber-400 text-slate-950 border border-amber-300 shadow-md'
                    : 'bg-slate-800 hover:bg-slate-700 text-amber-200 border border-amber-400/40'
                }`}
                title={
                  isJa
                    ? 'バーガーの具材を上下に開いて中を見る！'
                    : 'Expand burger layers vertically to inspect inside!'
                }
              >
                <Layers size={14} />
                <span>{isJa ? (burgerExploded ? 'とじる' : '中を見る') : burgerExploded ? 'Stacked' : 'Exploded View'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                stageRef.current?.triggerConfettiBurst();
                soundEffects.playFanfare();
              }}
              className="h-10 w-10 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-base flex items-center justify-center"
              title={isJa ? '紙ふぶき！' : 'Celebrate!'}
            >
              🎉
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
