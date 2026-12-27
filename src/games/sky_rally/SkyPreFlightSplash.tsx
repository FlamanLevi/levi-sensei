import React, { useMemo } from 'react';
import { ALL_REWARDS, STARTER_AIRCRAFT_ITEMS } from '@/services/rewardCatalog';
import type { SkyAircraftType, SkyFlightMode } from './engine/types';

export type SkyLoadStage = 'town' | 'scenery' | 'engines' | 'ready';

export interface SkyPreFlightSplashProps {
  stage: SkyLoadStage;
  flightMode: SkyFlightMode;
  aircraftType?: SkyAircraftType;
  isHost?: boolean;
  compact?: boolean;
  language: 'en' | 'ja';
}

const STAGE_PROGRESS: Record<SkyLoadStage, { pct: number; en: string; ja: string }> = {
  town: {
    pct: 28,
    en: 'Building 3D Town…',
    ja: '3Dの街をつくっています…',
  },
  scenery: {
    pct: 64,
    en: 'Placing Sky Rings & Mt. Fuji…',
    ja: 'リングと富士山を配置中…',
  },
  engines: {
    pct: 88,
    en: 'Starting Engines…',
    ja: 'エンジンを始動中…',
  },
  ready: {
    pct: 100,
    en: 'Cleared for Takeoff!',
    ja: 'テイクオフ準備OK！',
  },
};

export const SkyPreFlightSplash: React.FC<SkyPreFlightSplashProps> = ({
  stage,
  flightMode,
  aircraftType = 'JET',
  isHost = false,
  compact = false,
  language,
}) => {
  const isJa = language === 'ja';

  const aircraftMeta = useMemo(() => {
    const starter = STARTER_AIRCRAFT_ITEMS.find((item) => item.payload === aircraftType);
    if (starter) return starter;
    const reward = ALL_REWARDS.find(
      (item) => item.type === 'aircraft_body' && item.payload === aircraftType
    );
    if (reward) return reward;
    return {
      icon: '✈️',
      nameEn: 'Sports Jet',
      nameJa: 'ジェット機',
    };
  }, [aircraftType]);

  const progress = STAGE_PROGRESS[stage] || STAGE_PROGRESS.town;

  const modeBadge = isHost
    ? isJa
      ? '📺 先生ホスト TV'
      : '📺 HOST TV VIEW'
    : flightMode === 'CORRIDOR'
    ? isJa
      ? '✈️ スカイハイウェイ'
      : '✈️ CORRIDOR SKY RALLY'
    : isJa
    ? '🧭 360° オールレンジ'
    : '🧭 360° ALL-RANGE';

  const tipText = isHost
    ? isJa
      ? 'クラスみんなで楽しむ3D上空カメラを準備中！'
      : 'Connecting 3D aerial view for the classroom screen!'
    : flightMode === 'CORRIDOR'
    ? isJa
      ? 'ヒント：前にあらわれる正解リングをくぐってブーストしよう！'
      : 'Tip: Steer into the matching vocabulary ring ahead for a turbo boost!'
    : isJa
    ? 'ヒント：レーダーを見ながら、Uターンボタンですばやく向きを変えよう！'
    : 'Tip: Watch the corner radar and tap 180° U-Turn to spin around fast!';

  return (
    <div
      className={`absolute inset-0 z-40 bg-gradient-to-br from-sky-900 via-indigo-950 to-slate-950 text-white flex items-center justify-center select-none ${
        compact ? 'p-3 sm:p-4' : 'p-4 sm:p-6'
      }`}
      role="status"
      aria-live="polite"
    >
      <div
        className={`w-full rounded-3xl bg-slate-900/85 border-2 border-sky-400/50 shadow-2xl backdrop-blur-md grid grid-cols-1 md:grid-cols-12 items-center ${
          compact ? 'max-w-xl p-4 sm:p-5 gap-4' : 'max-w-2xl p-5 sm:p-6 gap-5'
        }`}
      >
        {/* Left Wing: Animated Aircraft Emblem & Mode Badge */}
        <div className="md:col-span-5 flex flex-col items-center justify-center text-center gap-2.5">
          <div
            className={`relative flex items-center justify-center rounded-full bg-gradient-to-b from-sky-400/30 to-indigo-500/20 border-2 border-sky-300/50 shadow-[0_0_32px_rgba(56,189,248,0.35)] ${
              compact ? 'w-20 h-20' : 'w-24 h-24 sm:w-28 sm:h-28'
            }`}
          >
            <span
              className={`animate-bounce leading-none drop-shadow-lg ${
                compact ? 'text-4xl' : 'text-5xl sm:text-6xl'
              }`}
            >
              {aircraftMeta.icon}
            </span>
          </div>

          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="w-2 h-2 rounded-full bg-sky-300 animate-pulse" />
            <span className="w-2 h-2 rounded-full bg-cyan-300 animate-pulse [animation-delay:150ms]" />
            <span className="w-2 h-2 rounded-full bg-amber-300 animate-pulse [animation-delay:300ms]" />
          </div>

          <div className="space-y-1">
            {!isHost && (
              <div className="inline-flex items-center px-3 py-0.5 rounded-full bg-white/10 border border-white/20 text-xs font-black text-sky-100 max-w-full truncate">
                {isJa ? aircraftMeta.nameJa : aircraftMeta.nameEn}
              </div>
            )}
            <div className="text-[10px] sm:text-[11px] font-black tracking-wide text-amber-300">
              {modeBadge}
            </div>
          </div>
        </div>

        {/* Right Wing: Bilingual Status, Progress Bar & Flight Tip */}
        <div className="md:col-span-7 space-y-3 text-center md:text-left">
          <div className="space-y-1">
            <h2
              className={`font-black tracking-tight text-white leading-tight ${
                compact ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'
              }`}
            >
              {isJa ? (
                <>
                  <ruby>
                    離陸<rt>りりく</rt>
                  </ruby>
                  <ruby>
                    準備<rt>じゅんび</rt>
                  </ruby>
                  中！
                </>
              ) : (
                'Preparing for Takeoff!'
              )}
            </h2>
            <p className="text-xs sm:text-sm font-bold text-sky-100/90">
              {isJa
                ? 'そのまま ちょっと まってね！ひこうきを じゅんびしているよ'
                : 'Please wait a moment — your plane is getting ready!'}
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="h-3 rounded-full bg-slate-800 border border-white/10 overflow-hidden shadow-inner">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 via-cyan-300 to-amber-300 transition-[width] duration-300 ease-out"
                style={{ width: `${progress.pct}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-xs font-black text-sky-200">
              <span className="truncate">{isJa ? progress.ja : progress.en}</span>
              <span className="shrink-0 tabular-nums text-amber-300">{progress.pct}%</span>
            </div>
          </div>

          <div className="rounded-2xl bg-sky-950/70 border border-sky-400/30 px-3.5 py-2 text-xs font-bold text-sky-100 leading-snug">
            {tipText}
          </div>
        </div>
      </div>
    </div>
  );
};
