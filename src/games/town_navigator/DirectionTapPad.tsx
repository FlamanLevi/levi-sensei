import React from 'react';
import {
  ArrowUp,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  RotateCcw,
} from 'lucide-react';
import type { MextDirectionCommand } from './roadMovement';

interface DirectionTapPadProps {
  onTapCommand: (cmd: MextDirectionCommand) => void;
  disabled?: boolean;
  lang: 'en' | 'ja';
  showJapanese?: boolean;
  /** Compact mode slightly tightens vertical padding when paired with a route queue */
  compact?: boolean;
}

export const DirectionTapPad: React.FC<DirectionTapPadProps> = ({
  onTapCommand,
  disabled = false,
  lang,
  showJapanese = true,
  compact = false,
}) => {
  const rowPad = compact ? 'py-2' : 'py-2.5';

  return (
    <div className="space-y-2 shrink-0">
      {/* Row 1: Go Straight 1–4 Blocks (1-Tap Instant!) */}
      <div className="space-y-1">
        <div className="flex items-center justify-between px-0.5">
          <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            Go straight…
          </span>
          {showJapanese && (
            <span className="text-[10px] font-bold text-slate-400">
              {lang === 'ja' ? 'まっすぐ進む (1タップ)' : '1-tap blocks'}
            </span>
          )}
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {([1, 2, 3, 4] as const).map((blocks) => (
            <button
              key={blocks}
              type="button"
              disabled={disabled}
              onClick={() => onTapCommand({ kind: 'GO_STRAIGHT', blocks })}
              className={`${rowPad} px-1.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-500 hover:text-white dark:hover:bg-emerald-600 text-emerald-900 dark:text-emerald-100 border-2 border-emerald-300 dark:border-emerald-700 hover:border-emerald-500 font-black transition active:scale-95 disabled:opacity-45 flex flex-col items-center justify-center leading-tight shadow-xs cursor-pointer`}
            >
              <span className="flex items-center gap-0.5 text-base leading-none">
                <ArrowUp className="w-4 h-4" />
                {blocks}
              </span>
              <span className="text-[10px] font-bold opacity-80 mt-0.5">
                {blocks === 1 ? '1 block' : `${blocks} blocks`}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Row 2: Instant Turns */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onTapCommand({ kind: 'TURN_LEFT', blocks: 0 })}
          className={`${rowPad} px-2 rounded-2xl bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-600 hover:text-white dark:hover:bg-sky-600 text-sky-900 dark:text-sky-100 border-2 border-sky-300 dark:border-sky-700 hover:border-sky-500 font-black text-xs transition active:scale-95 disabled:opacity-45 flex flex-col items-center justify-center gap-0.5 shadow-xs cursor-pointer`}
        >
          <span className="flex items-center gap-1 text-sm">
            <CornerUpLeft className="w-4 h-4" />
            <span>Turn Left</span>
          </span>
          {showJapanese && <span className="text-[10px] font-bold opacity-75">左に曲がる</span>}
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => onTapCommand({ kind: 'TURN_AROUND', blocks: 0 })}
          className={`${rowPad} px-2 rounded-2xl bg-purple-50 dark:bg-purple-950/60 hover:bg-purple-600 hover:text-white dark:hover:bg-purple-600 text-purple-900 dark:text-purple-100 border-2 border-purple-300 dark:border-purple-700 hover:border-purple-500 font-black text-xs transition active:scale-95 disabled:opacity-45 flex flex-col items-center justify-center gap-0.5 shadow-xs cursor-pointer`}
        >
          <span className="flex items-center gap-1 text-sm">
            <RotateCcw className="w-4 h-4" />
            <span>U-Turn</span>
          </span>
          {showJapanese && <span className="text-[10px] font-bold opacity-75">後ろを向く</span>}
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => onTapCommand({ kind: 'TURN_RIGHT', blocks: 0 })}
          className={`${rowPad} px-2 rounded-2xl bg-orange-50 dark:bg-orange-950/60 hover:bg-orange-500 hover:text-white dark:hover:bg-orange-600 text-orange-900 dark:text-orange-100 border-2 border-orange-300 dark:border-orange-700 hover:border-orange-500 font-black text-xs transition active:scale-95 disabled:opacity-45 flex flex-col items-center justify-center gap-0.5 shadow-xs cursor-pointer`}
        >
          <span className="flex items-center gap-1 text-sm">
            <span>Turn Right</span>
            <CornerUpRight className="w-4 h-4" />
          </span>
          {showJapanese && <span className="text-[10px] font-bold opacity-75">右に曲がる</span>}
        </button>
      </div>

      {/* Row 3: Finish / Destination Arrival (1-Tap!) */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onTapCommand({ kind: 'ARRIVE', side: 'left' })}
          className={`${rowPad} px-2.5 rounded-2xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:brightness-110 text-white border-2 border-sky-400/60 font-black text-xs transition active:scale-95 disabled:opacity-45 flex flex-col items-center justify-center leading-tight shadow cursor-pointer`}
        >
          <span className="flex items-center gap-1 text-xs sm:text-sm">
            <Flag className="w-3.5 h-3.5 shrink-0" />
            <span>On your LEFT!</span>
          </span>
          {showJapanese && <span className="text-[10px] font-bold text-sky-100 mt-0.5">左側に見えるよ！</span>}
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => onTapCommand({ kind: 'ARRIVE', side: 'right' })}
          className={`${rowPad} px-2.5 rounded-2xl bg-gradient-to-r from-orange-500 to-rose-600 hover:brightness-110 text-white border-2 border-orange-300/60 font-black text-xs transition active:scale-95 disabled:opacity-45 flex flex-col items-center justify-center leading-tight shadow cursor-pointer`}
        >
          <span className="flex items-center gap-1 text-xs sm:text-sm">
            <span>On your RIGHT!</span>
            <Flag className="w-3.5 h-3.5 shrink-0" />
          </span>
          {showJapanese && <span className="text-[10px] font-bold text-orange-100 mt-0.5">右側に見えるよ！</span>}
        </button>
      </div>
    </div>
  );
};
