import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Edit3,
  Eye,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useClassroom } from '@/context/ClassroomContext';
import { soundEffects } from '@/services/soundEffects';
import {
  DISH_BASE_INFO,
  PARFAIT_FRUITS,
  PIZZA_EXTRAS,
  PIZZA_VEGETABLES,
  toggleTopping,
  validateOrder,
  type DishType,
  type PizzaToppingId,
  type ToppingDefinition,
  type ToppingId,
} from './orderRules';
import {
  CulinaryStage,
  type CameraPreset,
  type StageState,
} from './scene/CulinaryStage';

interface ParfaitPizzaStreamABuilderProps {
  dish: DishType;
}

/**
 * Stream A (Front TV / Whole-Class) 3D Parfait & Pizza Builder.
 * - No scripts, no room PIN/QR — pure ingredient buttons on the left Teacher Stand
 * - Tap ingredients to drop fruits or launch pizza toppings in 3D
 * - Tap "Submit Order" to minimize the menu bar and unveil the fancied-up Gourmet Hero dish full-screen!
 */
export const ParfaitPizzaStreamABuilder: React.FC<ParfaitPizzaStreamABuilderProps> = ({
  dish,
}) => {
  const { language } = useLanguage();
  const { theme } = useClassroom();
  const isJa = language === 'ja';
  const isDark = theme === 'dark';

  const [parfaitToppings, setParfaitToppings] = useState<ToppingId[]>([]);
  const [pizzaToppings, setPizzaToppings] = useState<ToppingId[]>([]);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isRotating, setIsRotating] = useState(true);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('hero');
  const [validationError, setValidationError] = useState<string | null>(null);

  // Reset submitted state cleanly if teacher switches Parlor <-> Pizzeria
  const prevDishRef = useRef<DishType>(dish);
  useEffect(() => {
    if (prevDishRef.current !== dish) {
      prevDishRef.current = dish;
      setIsSubmitted(false);
      setCameraPreset('hero');
      setValidationError(null);
    }
  }, [dish]);

  const selectedToppings = dish === 'parfait' ? parfaitToppings : pizzaToppings;
  const validation = useMemo(
    () => validateOrder(dish, selectedToppings),
    [dish, selectedToppings]
  );

  const stageState: StageState = useMemo(
    () => ({
      stageMode: isSubmitted ? 'finalized' : 'customize',
      dish,
      selectedToppings,
      isRotating,
      cameraPreset,
      hoverDish: null,
    }),
    [isSubmitted, dish, selectedToppings, isRotating, cameraPreset]
  );

  // Mount clean Builder stage while customizing, and full Gourmet Hero stage (Parlor Counter / Brick-Oven Kitchen) when submitted!
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<CulinaryStage | null>(null);

  useEffect(() => {
    const el = canvasHostRef.current;
    if (!el) return;

    const stage = new CulinaryStage(el, stageState, {
      isStudentView: false,
      heroMode: isSubmitted,
      isDarkTheme: isDark,
      hidePennantFlag: true,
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
    // Recreate stage only when switching between Customize builder and Gourmet Hero reveal (or dish in Hero mode)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSubmitted]);

  useEffect(() => {
    stageRef.current?.updateState(stageState);
  }, [stageState]);

  useEffect(() => {
    stageRef.current?.setTheme(isDark);
  }, [isDark]);

  const handleToggleTopping = useCallback(
    (id: ToppingId) => {
      setValidationError(null);
      if (dish === 'parfait') {
        setParfaitToppings((prev) => {
          const added = !prev.includes(id);
          if (added) soundEffects.playPopcornPop();
          else soundEffects.playTick();
          return toggleTopping('parfait', prev, id);
        });
      } else {
        setPizzaToppings((prev) => {
          const added = !prev.includes(id);
          if (added) {
            soundEffects.playPopcornPop();
            stageRef.current?.triggerPizzaProjectile(id as PizzaToppingId);
          } else {
            soundEffects.playTick();
          }
          return toggleTopping('pizza', prev, id);
        });
      }
    },
    [dish]
  );

  const handleClear = useCallback(() => {
    setValidationError(null);
    soundEffects.playTick();
    if (dish === 'parfait') setParfaitToppings([]);
    else setPizzaToppings([]);
  }, [dish]);

  const handleSubmit = useCallback(() => {
    const check = validateOrder(dish, selectedToppings);
    if (!check.valid) {
      setValidationError(isJa ? check.jaReason : check.reason);
      soundEffects.playIncorrect();
      return;
    }
    setValidationError(null);
    setCameraPreset('hero');
    setIsRotating(true);
    setIsSubmitted(true);
    soundEffects.playFanfare();
  }, [dish, selectedToppings, isJa]);

  const handleEdit = useCallback(() => {
    soundEffects.playTick();
    setCameraPreset('hero');
    setIsSubmitted(false);
  }, []);

  const handleNewOrder = useCallback(() => {
    soundEffects.playTick();
    if (dish === 'parfait') setParfaitToppings([]);
    else setPizzaToppings([]);
    setValidationError(null);
    setCameraPreset('hero');
    setIsSubmitted(false);
  }, [dish]);

  const selectedSet = new Set(selectedToppings);
  const vegSelectedCount =
    dish === 'pizza'
      ? PIZZA_VEGETABLES.filter((v) => selectedSet.has(v.id)).length
      : selectedToppings.length;
  const hasSausage = dish === 'pizza' && selectedSet.has('sausage');

  const accentBg =
    dish === 'parfait'
      ? 'bg-rose-600 hover:bg-rose-500'
      : 'bg-emerald-600 hover:bg-emerald-500';
  const accentBorder = dish === 'parfait' ? 'border-rose-500' : 'border-emerald-500';

  const renderToppingButton = (item: ToppingDefinition) => {
    const active = selectedSet.has(item.id);
    return (
      <button
        key={item.id}
        type="button"
        aria-pressed={active}
        onClick={() => handleToggleTopping(item.id)}
        className={`flex min-h-[48px] items-center justify-between gap-2 rounded-xl border-2 px-3 py-2 text-left transition-all active:scale-95 ${
          active
            ? `${accentBorder} ${
                dish === 'parfait' ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white'
              } shadow-md`
            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:border-slate-400 dark:hover:border-slate-500'
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className="h-4 w-4 shrink-0 rounded-full border border-black/15"
            style={{
              background: `linear-gradient(135deg, ${item.swatch} 55%, ${item.accentSwatch} 55%)`,
            }}
          />
          <span className="min-w-0">
            <span className="block text-xs sm:text-sm font-black leading-tight truncate">
              {item.label}
            </span>
            {isJa && (
              <span
                className={`block text-[11px] font-bold leading-tight truncate ${
                  active ? 'text-white/85' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {item.jaLabel}
              </span>
            )}
          </span>
        </span>
        {active && <Check size={16} className="shrink-0" />}
      </button>
    );
  };

  return (
    <div className="w-full h-full flex flex-col-reverse md:flex-row overflow-hidden bg-[#E8E2D8] dark:bg-slate-950 relative">
      {/* LEFT INGREDIENT MENU SIDEBAR — Minimizes completely on Submit Order to showcase the fancied-up dish! */}
      {!isSubmitted && (
        <aside className="h-[52%] md:h-full md:w-[355px] lg:w-[395px] bg-white/97 dark:bg-slate-900/97 border-t md:border-t-0 md:border-r border-slate-200 dark:border-slate-800 p-3.5 sm:p-4 flex flex-col justify-between gap-2.5 overflow-hidden shrink-0 z-10 shadow-xl">
          {/* Header Row */}
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800 shrink-0">
            <div className="min-w-0">
              <div className="text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
                {isJa ? 'テレビ操作モード (STREAM A)' : 'FRONT TV BUILDER (STREAM A)'}
              </div>
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
                {isJa ? DISH_BASE_INFO[dish].jaTitle : DISH_BASE_INFO[dish].title}
              </h2>
              <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                {dish === 'parfait'
                  ? isJa
                    ? `くだもの ${vegSelectedCount} / 9 こ`
                    : `${vegSelectedCount} of 9 fruits selected`
                  : isJa
                  ? `やさい ${vegSelectedCount} / 9 こ${hasSausage ? ' ＋ ソーセージ' : ''}`
                  : `${vegSelectedCount} of 9 vegetables${hasSausage ? ' + Sausage' : ''}`}
              </p>
            </div>
            <button
              type="button"
              disabled={selectedToppings.length === 0}
              onClick={handleClear}
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-black text-slate-700 dark:text-slate-200 disabled:opacity-40 flex items-center gap-1.5 shrink-0"
            >
              <RotateCcw size={14} />
              <span>{isJa ? 'クリア' : 'Clear'}</span>
            </button>
          </div>

          {/* Ingredient Buttons Grid */}
          <div className="flex-1 min-h-0 overflow-y-auto pr-0.5">
            <div className="grid grid-cols-2 gap-2">
              {dish === 'parfait'
                ? PARFAIT_FRUITS.map((f) => renderToppingButton(f))
                : [
                    ...PIZZA_VEGETABLES.map((v) => renderToppingButton(v)),
                    ...PIZZA_EXTRAS.map((e) => renderToppingButton(e)),
                  ]}
            </div>
          </div>

          {/* Submit Order CTA + Compact Camera Controls */}
          <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 shrink-0 space-y-2">
            {validationError && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-700 px-3 py-2 text-xs font-black text-rose-700 dark:text-rose-200">
                {validationError}
              </div>
            )}

            <button
              type="button"
              onClick={handleSubmit}
              className={`h-13 w-full rounded-2xl text-white font-black text-base sm:text-lg shadow-lg active:scale-98 transition-all flex items-center justify-center gap-2 ${accentBg}`}
            >
              <Sparkles size={20} />
              <span>{isJa ? 'ちゅうもんをだす！' : 'Submit Order!'}</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsRotating((r) => !r)}
                className="h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-black text-xs flex items-center justify-center gap-1.5"
              >
                {isRotating ? <Pause size={14} /> : <Play size={14} />}
                <span>{isRotating ? (isJa ? '回転を止める' : 'Pause Spin') : isJa ? '回転する' : 'Resume Spin'}</span>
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
            {!validation.valid && (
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
              <span>{isJa ? 'トッピングを変える' : 'Edit Toppings'}</span>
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
