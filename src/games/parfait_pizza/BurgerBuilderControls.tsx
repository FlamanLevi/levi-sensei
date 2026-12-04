import React from 'react';
import { Check } from 'lucide-react';
import {
  BURGER_DRINKS,
  BURGER_EXTRAS,
  BURGER_PROTEINS,
  BURGER_SAUCES,
  BURGER_SIDES,
  BURGER_VEGGIES,
  MAX_BURGER_SAUCES,
  type BurgerConfig,
  type BurgerDrinkId,
  type BurgerExtraId,
  type BurgerProteinId,
  type BurgerSauceId,
  type BurgerSideId,
  type BurgerVeggieId,
} from './orderRules';
import { soundEffects } from '@/services/soundEffects';

export type BurgerBuilderStep = 'protein' | 'veggies_sauce' | 'combo';

interface BurgerBuilderControlsProps {
  step: BurgerBuilderStep;
  config: BurgerConfig;
  isJa: boolean;
  disabled?: boolean;
  onChange: (next: BurgerConfig) => void;
}

export const BurgerBuilderControls: React.FC<BurgerBuilderControlsProps> = ({
  step,
  config,
  isJa,
  disabled = false,
  onChange,
}) => {
  const selectProtein = (protein: BurgerProteinId) => {
    if (disabled) return;
    soundEffects.playPopcornPop();
    onChange({ ...config, protein });
  };

  const selectPattyCount = (pattyCount: 1 | 2 | 3) => {
    if (disabled) return;
    soundEffects.playPopcornPop();
    onChange({ ...config, pattyCount });
  };

  const toggleExtra = (id: BurgerExtraId) => {
    if (disabled) return;
    const has = config.extras.includes(id);
    if (has) {
      soundEffects.playTick();
      onChange({ ...config, extras: config.extras.filter((e) => e !== id) });
    } else {
      soundEffects.playPopcornPop();
      onChange({ ...config, extras: [...config.extras, id] });
    }
  };

  const toggleVeggie = (id: BurgerVeggieId) => {
    if (disabled) return;
    const has = config.veggies.includes(id);
    if (has) {
      soundEffects.playTick();
      onChange({ ...config, veggies: config.veggies.filter((v) => v !== id) });
    } else {
      soundEffects.playPopcornPop();
      onChange({ ...config, veggies: [...config.veggies, id] });
    }
  };

  const toggleSauce = (id: BurgerSauceId) => {
    if (disabled) return;
    const has = config.sauces.includes(id);
    if (has) {
      soundEffects.playTick();
      onChange({ ...config, sauces: config.sauces.filter((s) => s !== id) });
    } else {
      if (config.sauces.length >= MAX_BURGER_SAUCES) {
        // Replace oldest sauce smoothly so students never feel stuck
        soundEffects.playPopcornPop();
        onChange({ ...config, sauces: [...config.sauces.slice(1), id] });
      } else {
        soundEffects.playPopcornPop();
        onChange({ ...config, sauces: [...config.sauces, id] });
      }
    }
  };

  const toggleSide = (id: BurgerSideId) => {
    if (disabled) return;
    if (config.side === id) {
      soundEffects.playTick();
      onChange({ ...config, side: null });
    } else {
      soundEffects.playPopcornPop();
      onChange({ ...config, side: id });
    }
  };

  const toggleDrink = (id: BurgerDrinkId) => {
    if (disabled) return;
    if (config.drink === id) {
      soundEffects.playTick();
      onChange({ ...config, drink: null });
    } else {
      soundEffects.playPopcornPop();
      onChange({ ...config, drink: id });
    }
  };

  if (step === 'protein') {
    return (
      <div className="space-y-3">
        {/* 1. Protein Selector (Single choice: Beef / Chicken / Fish / Veggie) */}
        <div>
          <div className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
            {isJa ? '1. パティの種類（1つ選ぶ）' : '1. Choose Patty Type'}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {BURGER_PROTEINS.map((p) => {
              const active = config.protein === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => selectProtein(p.id)}
                  className={`flex min-h-[44px] items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-xl border-2 text-left transition-all active:scale-[0.98] disabled:opacity-50 ${
                    active
                      ? 'border-red-500 bg-red-600 text-white shadow-md'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:border-slate-400'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/15"
                      style={{
                        background: `linear-gradient(135deg, ${p.swatch} 55%, ${p.accentSwatch} 55%)`,
                      }}
                    />
                    <span className="min-w-0">
                      <span className="block text-xs font-black leading-tight truncate">
                        {p.label}
                      </span>
                      {isJa && (
                        <span
                          className={`block text-[10px] font-bold leading-tight truncate ${
                            active ? 'text-white/85' : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {p.jaLabel}
                        </span>
                      )}
                    </span>
                  </span>
                  {active && <Check size={14} className="shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Stack Size (Single / Double / Triple — same patty) */}
        <div>
          <div className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
            {isJa ? '2. パティの枚数（1〜3枚）' : '2. Patty Stack (1–3)'}
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {([1, 2, 3] as const).map((cnt) => {
              const active = config.pattyCount === cnt;
              const enLabel = cnt === 1 ? 'Single' : cnt === 2 ? 'Double' : 'Triple';
              const jaLabel = cnt === 1 ? 'シングル' : cnt === 2 ? 'ダブル' : 'トリプル';
              return (
                <button
                  key={cnt}
                  type="button"
                  disabled={disabled}
                  onClick={() => selectPattyCount(cnt)}
                  className={`h-11 rounded-xl border-2 font-black text-xs flex flex-col items-center justify-center leading-tight transition-all active:scale-95 disabled:opacity-50 ${
                    active
                      ? 'border-amber-400 bg-amber-500 text-slate-950 shadow-sm'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-slate-400'
                  }`}
                >
                  <span>×{cnt} {enLabel}</span>
                  {isJa && <span className="text-[10px] opacity-80">{jaLabel}</span>}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Optional Extras (None to all 3: Cheddar Cheese, Bacon, Fried Egg) */}
        <div>
          <div className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
            {isJa ? '3. トッピング追加（0〜3こ自由）' : '3. Add Extras (0 to All 3)'}
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            {BURGER_EXTRAS.map((ex) => {
              const active = config.extras.includes(ex.id);
              return (
                <button
                  key={ex.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggleExtra(ex.id)}
                  className={`flex min-h-[42px] items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border-2 text-left transition-all active:scale-[0.98] disabled:opacity-50 ${
                    active
                      ? 'border-amber-500 bg-amber-500 text-slate-950 shadow-sm'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:border-slate-400'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="text-base shrink-0">{ex.emoji}</span>
                    <span className="min-w-0">
                      <span className="block text-xs font-black leading-tight truncate">
                        {ex.label}
                      </span>
                      {isJa && (
                        <span
                          className={`block text-[10px] font-bold leading-tight truncate ${
                            active ? 'text-slate-900/75' : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {ex.jaLabel}
                        </span>
                      )}
                    </span>
                  </span>
                  {active && <Check size={15} className="shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (step === 'veggies_sauce') {
    return (
      <div className="space-y-3">
        {/* Veggies (0-6 toggles, including Jalapeño) */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {isJa ? 'やさい（自由に選ぶ）' : 'Fresh Veggies (Optional)'}
            </span>
            <span className="text-[11px] font-black text-slate-400 tabular-nums">
              {config.veggies.length} / {BURGER_VEGGIES.length}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {BURGER_VEGGIES.map((v) => {
              const active = config.veggies.includes(v.id);
              return (
                <button
                  key={v.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggleVeggie(v.id)}
                  className={`flex min-h-[42px] items-center justify-between gap-1.5 px-2 py-1 rounded-xl border-2 text-left transition-all active:scale-[0.98] disabled:opacity-50 ${
                    active
                      ? 'border-emerald-500 bg-emerald-600 text-white shadow-sm'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:border-slate-400'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/15"
                      style={{
                        background: `linear-gradient(135deg, ${v.swatch} 55%, ${v.accentSwatch} 55%)`,
                      }}
                    />
                    <span className="min-w-0">
                      <span className="block text-xs font-black leading-tight truncate">
                        {v.label}
                      </span>
                      {isJa && (
                        <span
                          className={`block text-[10px] font-bold leading-tight truncate ${
                            active ? 'text-white/85' : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {v.jaLabel}
                        </span>
                      )}
                    </span>
                  </span>
                  {active && <Check size={13} className="shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Sauces (0-2 toggles; Teriyaki glazes Beef/Chicken!) */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {isJa ? 'ソース（最大2つ）' : `Sauces (Up to ${MAX_BURGER_SAUCES})`}
            </span>
            <span className="text-[11px] font-black text-slate-400 tabular-nums">
              {config.sauces.length} / {MAX_BURGER_SAUCES}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {BURGER_SAUCES.map((s) => {
              const active = config.sauces.includes(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggleSauce(s.id)}
                  className={`flex min-h-[40px] items-center justify-between gap-1.5 px-2 py-1 rounded-xl border-2 text-left transition-all active:scale-[0.98] disabled:opacity-50 ${
                    active
                      ? 'border-red-500 bg-red-600 text-white shadow-sm'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:border-slate-400'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/15"
                      style={{
                        background: `linear-gradient(135deg, ${s.swatch} 55%, ${s.accentSwatch} 55%)`,
                      }}
                    />
                    <span className="min-w-0">
                      <span className="block text-xs font-black leading-tight truncate">
                        {s.label}
                      </span>
                      {isJa && (
                        <span
                          className={`block text-[10px] font-bold leading-tight truncate ${
                            active ? 'text-white/85' : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {s.jaLabel}
                        </span>
                      )}
                    </span>
                  </span>
                  {active && <Check size={13} className="shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // Step 3: Side & Drink (Both Optional!)
  return (
    <div className="space-y-3">
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {isJa ? 'サイドメニュー（なくてもOK）' : 'Side Dish (Optional)'}
          </span>
          {config.side && (
            <button
              type="button"
              onClick={() => onChange({ ...config, side: null })}
              className="text-[10px] font-black text-rose-600 dark:text-rose-400 hover:underline"
            >
              {isJa ? 'なしにする' : 'None'}
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {BURGER_SIDES.map((s) => {
            const active = config.side === s.id;
            return (
              <button
                key={s.id}
                type="button"
                disabled={disabled}
                onClick={() => toggleSide(s.id)}
                className={`flex min-h-[40px] items-center justify-between gap-1.5 px-2 py-1 rounded-xl border-2 text-left transition-all active:scale-[0.98] disabled:opacity-50 ${
                  active
                    ? 'border-amber-500 bg-amber-500 text-slate-950 shadow-sm'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:border-slate-400'
                }`}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="text-sm shrink-0">{s.emoji}</span>
                  <span className="min-w-0">
                    <span className="block text-xs font-black leading-tight truncate">
                      {s.label}
                    </span>
                    {isJa && (
                      <span
                        className={`block text-[10px] font-bold leading-tight truncate ${
                          active ? 'text-slate-900/75' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {s.jaLabel}
                      </span>
                    )}
                  </span>
                </span>
                {active && <Check size={13} className="shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {isJa ? 'ドリンク（なくてもOK）' : 'Drink (Optional)'}
          </span>
          {config.drink && (
            <button
              type="button"
              onClick={() => onChange({ ...config, drink: null })}
              className="text-[10px] font-black text-rose-600 dark:text-rose-400 hover:underline"
            >
              {isJa ? 'なしにする' : 'None'}
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {BURGER_DRINKS.map((d) => {
            const active = config.drink === d.id;
            return (
              <button
                key={d.id}
                type="button"
                disabled={disabled}
                onClick={() => toggleDrink(d.id)}
                className={`flex min-h-[40px] items-center justify-between gap-1.5 px-2 py-1 rounded-xl border-2 text-left transition-all active:scale-[0.98] disabled:opacity-50 ${
                  active
                    ? 'border-sky-500 bg-sky-600 text-white shadow-sm'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:border-slate-400'
                }`}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/15"
                    style={{
                      background: `linear-gradient(135deg, ${d.swatch} 55%, ${d.accentSwatch} 55%)`,
                    }}
                  />
                  <span className="min-w-0">
                    <span className="block text-xs font-black leading-tight truncate">
                      {d.label}
                    </span>
                    {isJa && (
                      <span
                        className={`block text-[10px] font-bold leading-tight truncate ${
                          active ? 'text-white/85' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {d.jaLabel}
                      </span>
                    )}
                  </span>
                </span>
                {active && <Check size={13} className="shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
