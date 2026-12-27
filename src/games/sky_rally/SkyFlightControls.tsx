import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw, Volume2, Zap, ArrowUpDown } from 'lucide-react';
import type { SkyFlightInput, SkyFlightMode } from './engine/types';

export interface SkyFlightControlsProps {
  inputRef: React.MutableRefObject<SkyFlightInput>;
  flightMode: SkyFlightMode;
  boostCharge: number; // 0..1
  boosting: boolean;
  stalled: boolean;
  onReplayAudio: () => void;
  language: 'en' | 'ja';
}

const STICK_SIZE = 128;
const MAX_RADIUS = 44;
const DEADZONE = 0.12;

export const SkyFlightControls: React.FC<SkyFlightControlsProps> = ({
  inputRef,
  flightMode,
  boostCharge,
  boosting,
  stalled,
  onReplayAudio,
  language,
}) => {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const [puckOffset, setPuckOffset] = useState({ x: 0, y: 0 });
  const [stickActive, setStickActive] = useState(false);
  const [invertPitch, setInvertPitch] = useState(false);

  const stickVecRef = useRef({ x: 0, y: 0 });

  const syncCombinedInput = useCallback(() => {
    const keys = keysRef.current;
    let kx = 0;
    let ky = 0;
    if (keys.has('arrowleft') || keys.has('a')) kx -= 1;
    if (keys.has('arrowright') || keys.has('d')) kx += 1;
    if (keys.has('arrowup') || keys.has('w')) ky += 1;
    if (keys.has('arrowdown') || keys.has('s')) ky -= 1;

    const sx = stickVecRef.current.x;
    const sy = stickVecRef.current.y;

    inputRef.current.steerX = Math.abs(sx) > 0.01 ? sx : kx;
    inputRef.current.steerY = Math.abs(sy) > 0.01 ? sy : ky;
    inputRef.current.invertPitch = invertPitch;
  }, [inputRef, invertPitch]);

  useEffect(() => {
    inputRef.current.invertPitch = invertPitch;
  }, [invertPitch, inputRef]);

  // Keyboard support for Dynabooks / Laptops (Arrows / WASD / Space boost / Shift or U for U-turn / R replay)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        e.preventDefault();
      }
      keysRef.current.add(k);
      if (k === ' ') {
        inputRef.current.boost = true;
      } else if ((k === 'u' || k === 'shift') && flightMode === 'ALL_RANGE') {
        inputRef.current.uTurn = true;
      } else if (k === 'r') {
        onReplayAudio();
      }
      syncCombinedInput();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keysRef.current.delete(k);
      if (k === ' ') {
        inputRef.current.boost = false;
      }
      syncCombinedInput();
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [flightMode, inputRef, onReplayAudio, syncCombinedInput]);

  const updateStickFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const el = baseRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;

      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > MAX_RADIUS) {
        const scale = MAX_RADIUS / dist;
        dx *= scale;
        dy *= scale;
      }
      setPuckOffset({ x: dx, y: dy });

      const normX = dx / MAX_RADIUS;
      const normY = -dy / MAX_RADIUS; // up on screen = +1 climb

      const applyDeadzone = (v: number) =>
        Math.abs(v) < DEADZONE ? 0 : Math.sign(v) * ((Math.abs(v) - DEADZONE) / (1 - DEADZONE));

      stickVecRef.current = {
        x: applyDeadzone(normX),
        y: applyDeadzone(normY),
      };
      syncCombinedInput();
    },
    [syncCombinedInput]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== null) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerIdRef.current = e.pointerId;
    setStickActive(true);
    updateStickFromPointer(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateStickFromPointer(e.clientX, e.clientY);
  };

  const releasePointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    activePointerIdRef.current = null;
    setStickActive(false);
    setPuckOffset({ x: 0, y: 0 });
    stickVecRef.current = { x: 0, y: 0 };
    syncCombinedInput();
  };

  const boostReady = boostCharge >= 0.99 && !stalled;

  return (
    <>
      {/* BOTTOM-LEFT: Analog Flight Stick + Compact Pro Invert Toggle */}
      <div className="absolute bottom-3 left-3 sm:bottom-5 sm:left-5 z-20 flex items-end gap-2.5 select-none">
        <div
          ref={baseRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={releasePointer}
          onPointerCancel={releasePointer}
          style={{ width: STICK_SIZE, height: STICK_SIZE, touchAction: 'none' }}
          className={`relative rounded-full border-2 backdrop-blur-md transition-colors cursor-pointer ${
            stickActive
              ? 'bg-sky-950/65 border-sky-300 shadow-[0_0_24px_rgba(56,189,248,0.55)]'
              : 'bg-slate-950/50 border-white/35 shadow-xl'
          }`}
          aria-label="Flight Joystick"
        >
          {/* Directional axis hints */}
          <span className="absolute top-1.5 left-1/2 -translate-x-1/2 text-[10px] font-black text-white/60 pointer-events-none">
            {invertPitch ? '▼' : '▲'}
          </span>
          <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 text-[10px] font-black text-white/60 pointer-events-none">
            {invertPitch ? '▲' : '▼'}
          </span>
          <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-black text-white/60 pointer-events-none">
            ◀
          </span>
          <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-black text-white/60 pointer-events-none">
            ▶
          </span>

          {/* Thumb Puck */}
          <div
            style={{
              transform: `translate3d(${puckOffset.x}px, ${puckOffset.y}px, 0)`,
            }}
            className={`absolute left-1/2 top-1/2 -ml-7 -mt-7 w-14 h-14 rounded-full border-2 flex items-center justify-center shadow-lg pointer-events-none transition-transform duration-75 ${
              stickActive
                ? 'bg-gradient-to-br from-sky-400 to-indigo-500 border-white scale-105'
                : 'bg-gradient-to-br from-slate-700 to-slate-800 border-sky-300/70'
            }`}
          >
            <div className="w-4 h-4 rounded-full bg-white/80" />
          </div>
        </div>

        {/* Compact Pro Invert-Pitch Toggle */}
        <button
          type="button"
          onClick={() => setInvertPitch((v) => !v)}
          className={`px-2.5 py-2 rounded-xl border text-[11px] font-black flex items-center gap-1 backdrop-blur-md transition shadow-lg ${
            invertPitch
              ? 'bg-amber-500 text-slate-950 border-amber-200'
              : 'bg-slate-950/55 text-white/85 border-white/25 hover:bg-slate-900/75'
          }`}
          title={language === 'ja' ? '上下反転（プロ操作）' : 'Invert Pitch (Pro Flight)'}
        >
          <ArrowUpDown className="w-3.5 h-3.5" />
          <span>{invertPitch ? (language === 'ja' ? '反転' : 'INV') : (language === 'ja' ? '標準' : 'STD')}</span>
        </button>
      </div>

      {/* BOTTOM-RIGHT: Ergonomic iPad Action Cluster (Listen + U-Turn + Boost) */}
      <div className="absolute bottom-3 right-3 sm:bottom-5 sm:right-5 z-20 flex items-end gap-2.5 select-none">
        {/* Replay Audio Button */}
        <button
          type="button"
          onClick={onReplayAudio}
          className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-indigo-600/90 hover:bg-indigo-500 active:scale-95 text-white border-2 border-indigo-200/80 shadow-xl backdrop-blur-md flex flex-col items-center justify-center gap-0.5 transition"
          aria-label="Replay English Prompt"
        >
          <Volume2 className="w-6 h-6" />
          <span className="text-[10px] font-black leading-none">
            {language === 'ja' ? 'きく' : 'AUDIO'}
          </span>
        </button>

        {/* Star Fox 180° Immelmann U-Turn (All-Range Mode Only) */}
        {flightMode === 'ALL_RANGE' && (
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              inputRef.current.uTurn = true;
            }}
            className="w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-2xl bg-emerald-500/90 hover:bg-emerald-400 active:scale-95 text-slate-950 border-2 border-emerald-200 shadow-xl backdrop-blur-md flex flex-col items-center justify-center gap-0.5 transition"
            aria-label="180 Degree U-Turn"
          >
            <RotateCcw className="w-6 h-6 stroke-[2.6]" />
            <span className="text-[10px] font-black leading-none">
              {language === 'ja' ? 'Uターン' : 'U-TURN'}
            </span>
          </button>
        )}

        {/* Afterburner Boost Button */}
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            inputRef.current.boost = true;
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            inputRef.current.boost = false;
          }}
          onPointerLeave={() => {
            inputRef.current.boost = false;
          }}
          onPointerCancel={() => {
            inputRef.current.boost = false;
          }}
          className={`relative w-16 h-16 sm:w-[74px] sm:h-[74px] rounded-full border-3 shadow-2xl backdrop-blur-md flex flex-col items-center justify-center gap-0.5 transition active:scale-95 ${
            boosting
              ? 'bg-gradient-to-br from-amber-300 via-orange-400 to-rose-500 border-white text-slate-950 animate-pulse'
              : boostReady
              ? 'bg-gradient-to-br from-sky-400 to-cyan-500 border-white text-slate-950'
              : 'bg-slate-900/70 border-slate-500/60 text-slate-400'
          }`}
          aria-label="Boost Afterburner"
        >
          <Zap className="w-6 h-6 fill-current" />
          <span className="text-[10px] font-black leading-none">
            {boosting
              ? 'MAX!'
              : boostReady
              ? language === 'ja'
                ? 'ブースト'
                : 'BOOST'
              : `${Math.round(boostCharge * 100)}%`}
          </span>
        </button>
      </div>
    </>
  );
};
