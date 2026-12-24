import React, { useMemo } from 'react';

export type FingerZone =
  | 'l_pinky'
  | 'l_ring'
  | 'l_middle'
  | 'l_index'
  | 'thumb'
  | 'r_index'
  | 'r_middle'
  | 'r_ring'
  | 'r_pinky';

const KEY_FINGER_ZONE: Record<string, FingerZone> = {
  // Number / symbol row
  '1': 'l_pinky', '2': 'l_ring', '3': 'l_middle', '4': 'l_index', '5': 'l_index',
  '6': 'r_index', '7': 'r_index', '8': 'r_middle', '9': 'r_ring', '0': 'r_pinky', '-': 'r_pinky',
  // Top row
  q: 'l_pinky', w: 'l_ring', e: 'l_middle', r: 'l_index', t: 'l_index',
  y: 'r_index', u: 'r_index', i: 'r_middle', o: 'r_ring', p: 'r_pinky',
  // Home row
  a: 'l_pinky', s: 'l_ring', d: 'l_middle', f: 'l_index', g: 'l_index',
  h: 'r_index', j: 'r_index', k: 'r_middle', l: 'r_ring', "'": 'r_pinky',
  // Bottom row
  z: 'l_pinky', x: 'l_ring', c: 'l_middle', v: 'l_index', b: 'l_index',
  n: 'r_index', m: 'r_index',
  // Space
  ' ': 'thumb',
};

const FINGER_ZONE_CLASSES: Record<FingerZone, string> = {
  l_pinky: 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800/80 text-rose-900 dark:text-rose-100',
  l_ring: 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800/80 text-amber-900 dark:text-amber-100',
  l_middle: 'bg-yellow-50 dark:bg-yellow-950/50 border-yellow-200 dark:border-yellow-800/80 text-yellow-900 dark:text-yellow-100',
  l_index: 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/80 text-emerald-900 dark:text-emerald-100',
  thumb: 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200',
  r_index: 'bg-cyan-50 dark:bg-cyan-950/50 border-cyan-200 dark:border-cyan-800/80 text-cyan-900 dark:text-cyan-100',
  r_middle: 'bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800/80 text-sky-900 dark:text-sky-100',
  r_ring: 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200 dark:border-indigo-800/80 text-indigo-900 dark:text-indigo-100',
  r_pinky: 'bg-fuchsia-50 dark:bg-fuchsia-950/50 border-fuchsia-200 dark:border-fuchsia-800/80 text-fuchsia-900 dark:text-fuchsia-100',
};

const ROW_TOP_EXTRA = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-'];
const ROW_Q = ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'];
const ROW_A = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'];
const ROW_Z = ['z', 'x', 'c', 'v', 'b', 'n', 'm'];

export interface TypingKeyboardProps {
  activeKey: string;
  showNextKeyHint: boolean;
  showFingerColors: boolean;
  showHyphenKey?: boolean;
  showApostropheKey?: boolean;
  showNumberRow?: boolean;
  showSpaceKey?: boolean;
  lastPressedKey?: string | null;
  lastKeyMatched?: boolean | null;
  onKeyTap?: (key: string) => void;
  interactive?: boolean;
  compact?: boolean;
}

export const TypingKeyboard: React.FC<TypingKeyboardProps> = ({
  activeKey,
  showNextKeyHint,
  showFingerColors,
  showHyphenKey = false,
  showApostropheKey = false,
  showNumberRow = false,
  showSpaceKey = true,
  lastPressedKey = null,
  lastKeyMatched = null,
  onKeyTap,
  interactive = true,
  compact = false,
}) => {
  const targetKey = (activeKey || '').toLowerCase();

  const rowQ = useMemo(
    () => (showHyphenKey && !showNumberRow ? [...ROW_Q, '-'] : ROW_Q),
    [showHyphenKey, showNumberRow]
  );
  const rowA = useMemo(
    () => (showApostropheKey ? [...ROW_A, "'"] : ROW_A),
    [showApostropheKey]
  );

  const renderKey = (k: string, extraWidthClass = 'flex-1') => {
    const isTarget = showNextKeyHint && targetKey === k;
    const isHomeAnchor = k === 'f' || k === 'j';
    const isJustPressed = lastPressedKey === k;
    const zone = KEY_FINGER_ZONE[k] || 'thumb';

    let colorClass = showFingerColors
      ? FINGER_ZONE_CLASSES[zone]
      : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100';

    if (isTarget) {
      colorClass =
        'bg-amber-400 dark:bg-amber-400 border-amber-600 dark:border-amber-200 text-slate-950 ring-2 sm:ring-4 ring-amber-300/80 dark:ring-amber-400/60 scale-[1.04] z-10 shadow-lg';
    } else if (isJustPressed && lastKeyMatched === false) {
      colorClass =
        'bg-rose-500 border-rose-700 text-white scale-95';
    } else if (isJustPressed && lastKeyMatched === true) {
      colorClass =
        'bg-emerald-400 border-emerald-600 text-slate-950 scale-95';
    }

    const label = k === ' ' ? 'SPACE' : k.toUpperCase();
    const heightClass = compact
      ? 'h-8 sm:h-9 text-xs sm:text-sm'
      : 'h-10 sm:h-11 md:h-12 text-sm sm:text-base md:text-lg';

    const commonClass = `${extraWidthClass} ${heightClass} relative rounded-lg sm:rounded-xl border-b-[3px] border font-mono font-black flex items-center justify-center select-none transition-transform duration-75 ${colorClass} ${
      interactive ? 'cursor-pointer active:translate-y-0.5 touch-manipulation' : 'cursor-default'
    }`;

    if (!interactive) {
      return (
        <div key={k} className={commonClass}>
          <span>{label}</span>
          {isHomeAnchor && (
            <span
              className={`absolute bottom-1 left-1/2 -translate-x-1/2 w-3 h-0.5 rounded-full ${
                isTarget ? 'bg-slate-950' : 'bg-slate-500/70 dark:bg-slate-300/70'
              }`}
            />
          )}
        </div>
      );
    }

    return (
      <button
        key={k}
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          onKeyTap?.(k);
        }}
        className={commonClass}
        tabIndex={-1}
        aria-label={k === ' ' ? 'Space' : k.toUpperCase()}
      >
        <span>{label}</span>
        {isHomeAnchor && (
          <span
            className={`absolute bottom-1 left-1/2 -translate-x-1/2 w-3.5 h-1 rounded-full ${
              isTarget ? 'bg-slate-950' : 'bg-slate-500/80 dark:bg-slate-200/80'
            }`}
          />
        )}
      </button>
    );
  };

  return (
    <div
      className={`w-full max-w-4xl mx-auto rounded-2xl bg-slate-200/90 dark:bg-slate-900/95 border-2 border-slate-300 dark:border-slate-800 shadow-inner select-none ${
        compact ? 'p-1.5 sm:p-2 space-y-1' : 'p-2 sm:p-2.5 space-y-1.5'
      }`}
    >
      {showNumberRow && (
        <div className="flex gap-1 sm:gap-1.5">
          {ROW_TOP_EXTRA.map((k) => renderKey(k))}
        </div>
      )}

      {/* Q - P Row */}
      <div className="flex gap-1 sm:gap-1.5">
        {rowQ.map((k) => renderKey(k))}
      </div>

      {/* A - L Home Row */}
      <div className="flex gap-1 sm:gap-1.5 px-3 sm:px-6">
        {rowA.map((k) => renderKey(k))}
      </div>

      {/* Z - M Row */}
      <div className="flex gap-1 sm:gap-1.5 px-7 sm:px-14">
        {ROW_Z.map((k) => renderKey(k))}
      </div>

      {/* Space Bar Row */}
      {showSpaceKey && (
        <div className="flex justify-center px-16 sm:px-32">
          {renderKey(' ', 'w-full max-w-xs')}
        </div>
      )}
    </div>
  );
};
