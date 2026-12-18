import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  Flag,
  Headphones,
  Layers,
  Map as MapIcon,
  MessageSquare,
  Pencil,
  Sparkles,
  Users,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { getBuildingSpriteUrl } from './buildingSprites';
import { SoloGetDirections } from './SoloGetDirections';
import { SoloGiveDirections } from './SoloGiveDirections';
import { PairCoopDirections } from './PairCoopDirections';
import { TownNavigator } from './TownNavigator';
import { TownNavigatorHostContainer } from './TownNavigatorHostContainer';
import { TownMapSketchHost } from './TownMapSketchHost';
import type { TownViewMode } from './Town3DStage';

type ActiveTownMode =
  | 'HUB'
  | 'SOLO_GET'
  | 'SOLO_GIVE'
  | 'PAIR_COOP'
  | 'CLASS_RACE'
  | 'MAP_SKETCH'
  | 'FREE_EXPLORE';

interface TownNavigatorHubProps {
  onExit: () => void;
}

const VIEW_LABELS: Record<TownViewMode, string> = {
  '2D': '2D Map',
  '3D_ISO': '3D Iso',
  '3D_STREET': '3D Street',
};

export const TownNavigatorHub: React.FC<TownNavigatorHubProps> = ({
  onExit,
}) => {
  const { language: lang } = useLanguage();
  const [activeMode, setActiveMode] = useState<ActiveTownMode>('HUB');
  const [preferredView, setPreferredView] = useState<TownViewMode>('3D_ISO');

  if (activeMode === 'SOLO_GET') {
    return (
      <SoloGetDirections
        initialViewMode={preferredView}
        onBackToHub={() => setActiveMode('HUB')}
      />
    );
  }

  if (activeMode === 'SOLO_GIVE') {
    return (
      <SoloGiveDirections
        initialViewMode={preferredView}
        onBackToHub={() => setActiveMode('HUB')}
      />
    );
  }

  if (activeMode === 'PAIR_COOP') {
    return (
      <PairCoopDirections
        initialViewMode={preferredView}
        onBackToHub={() => setActiveMode('HUB')}
      />
    );
  }

  if (activeMode === 'CLASS_RACE') {
    return <TownNavigatorHostContainer onExit={() => setActiveMode('HUB')} />;
  }

  if (activeMode === 'MAP_SKETCH') {
    return <TownMapSketchHost onExit={() => setActiveMode('HUB')} />;
  }

  if (activeMode === 'FREE_EXPLORE') {
    return <TownNavigator onExit={() => setActiveMode('HUB')} />;
  }

  return (
    <div className="h-[100dvh] w-full bg-gradient-to-br from-slate-100 via-sky-50/50 to-emerald-50/40 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900 text-slate-900 dark:text-white flex flex-col overflow-hidden select-none">
      {/* Zero-Shift Bilingual Top Bar */}
      <header className="px-4 sm:px-6 py-3 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            onClick={onExit}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition shrink-0"
            aria-label="Back to Portal"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white flex items-center justify-center shadow shrink-0">
            <Compass className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="font-black text-base sm:text-xl truncate">
              {lang === 'ja' ? (
                <>
                  <ruby>街<rt>まち</rt></ruby>マップ<ruby>道案内<rt>みちあんない</rt></ruby>スタジオ
                </>
              ) : (
                'Town Map Directions Studio'
              )}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-bold truncate">
              {lang === 'ja'
                ? 'Here We Go! 5年 — “Where is the ...?” / Go straight & Turn left/right'
                : 'Grade 5 Directions — Giving, Getting, Co-Op & Class Race in 2D or 3D'}
            </p>
          </div>
        </div>

        {/* Default 2D / 3D Iso / 3D Street Mode Switcher */}
        <div className="flex items-center gap-2 shrink-0 flex-nowrap">
          <div className="grid grid-cols-3 rounded-2xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700">
            <button
              onClick={() => setPreferredView('2D')}
              className={`px-2.5 py-1.5 rounded-xl font-black text-xs flex items-center justify-center gap-1 transition whitespace-nowrap ${
                preferredView === '2D'
                  ? 'bg-sky-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>2D Map</span>
            </button>
            <button
              onClick={() => setPreferredView('3D_ISO')}
              className={`px-2.5 py-1.5 rounded-xl font-black text-xs flex items-center justify-center gap-1 transition whitespace-nowrap ${
                preferredView === '3D_ISO'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>3D Iso</span>
            </button>
            <button
              onClick={() => setPreferredView('3D_STREET')}
              className={`px-2.5 py-1.5 rounded-xl font-black text-xs flex items-center justify-center gap-1 transition whitespace-nowrap ${
                preferredView === '3D_STREET'
                  ? 'bg-violet-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>3D Street</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Landscape 3×2 Mode Grid (zero scrolling on landscape iPads & TVs) */}
      <main className="flex-1 min-h-0 p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 overflow-y-auto lg:overflow-hidden">
        {/* 1. SOLO: GET DIRECTIONS */}
        <button
          onClick={() => setActiveMode('SOLO_GET')}
          className="group relative text-left rounded-3xl bg-white dark:bg-slate-900 border-2 border-sky-200 dark:border-sky-900 hover:border-sky-500 dark:hover:border-sky-400 p-5 shadow-md hover:shadow-xl transition-all flex flex-col justify-between overflow-hidden"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 font-black text-[11px]">
                <Headphones className="w-3.5 h-3.5" />
                {lang === 'ja' ? 'ひとりプレイ • きく' : 'SOLO • LISTENING & READING'}
              </span>
              <h2 className="text-xl sm:text-2xl font-black">
                {lang === 'ja' ? (
                  <>
                    <ruby>道案内<rt>みちあんない</rt></ruby>を<ruby>聞<rt>き</rt></ruby>く
                    <span className="block text-sm font-bold text-sky-600 dark:text-sky-400">
                      Get Directions
                    </span>
                  </>
                ) : (
                  'Get Directions'
                )}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-semibold leading-snug">
                {lang === 'ja'
                  ? '英語の道案内を聞いて、目的地まで歩いていこう！ガイド・標準・音声のみの3レベル。'
                  : 'Ask where a place is, listen to the directions, and navigate there in 2D or 3D.'}
              </p>
            </div>
            <div className="flex items-center -space-x-5 shrink-0 pt-1">
              <img
                src={getBuildingSpriteUrl('LIBRARY')}
                alt="Library"
                className="w-20 h-20 sm:w-24 sm:h-24 object-contain drop-shadow-md group-hover:scale-105 transition-transform"
              />
              <img
                src={getBuildingSpriteUrl('POST_OFFICE')}
                alt="Post Office"
                className="w-16 h-16 sm:w-20 sm:h-20 object-contain drop-shadow-md translate-y-3 group-hover:scale-105 transition-transform"
              />
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs font-black text-slate-500 dark:text-slate-400">
              Start in <span className="text-sky-600 dark:text-sky-400">{VIEW_LABELS[preferredView]}</span> (switch anytime)
            </span>
            <span className="px-3.5 py-1.5 rounded-xl bg-sky-600 group-hover:bg-sky-500 text-white font-black text-xs flex items-center gap-1 shadow">
              {lang === 'ja' ? 'プレイ' : 'Play'}
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </button>

        {/* 2. SOLO: GIVE DIRECTIONS */}
        <button
          onClick={() => setActiveMode('SOLO_GIVE')}
          className="group relative text-left rounded-3xl bg-white dark:bg-slate-900 border-2 border-emerald-200 dark:border-emerald-900 hover:border-emerald-500 dark:hover:border-emerald-400 p-5 shadow-md hover:shadow-xl transition-all flex flex-col justify-between overflow-hidden"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-black text-[11px]">
                <MessageSquare className="w-3.5 h-3.5" />
                {lang === 'ja' ? 'ひとりプレイ • つたえる' : 'SOLO • SPEAKING & GUIDING'}
              </span>
              <h2 className="text-xl sm:text-2xl font-black">
                {lang === 'ja' ? (
                  <>
                    <ruby>道案内<rt>みちあんない</rt></ruby>をする
                    <span className="block text-sm font-bold text-emerald-600 dark:text-emerald-400">
                      Give Directions
                    </span>
                  </>
                ) : (
                  'Give Directions'
                )}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-semibold leading-snug">
                {lang === 'ja'
                  ? '道に迷った人に英語で指示を出して案内しよう！あなたの英語のとおりに歩いてくれるよ。'
                  : 'Guide a lost tourist step-by-step! Watch them obey your exact English directions live.'}
              </p>
            </div>
            <div className="flex items-center -space-x-5 shrink-0 pt-1">
              <img
                src={getBuildingSpriteUrl('STATION')}
                alt="Station"
                className="w-20 h-20 sm:w-24 sm:h-24 object-contain drop-shadow-md group-hover:scale-105 transition-transform"
              />
              <img
                src={getBuildingSpriteUrl('CONVENIENCE_STORE')}
                alt="Convenience Store"
                className="w-16 h-16 sm:w-20 sm:h-20 object-contain drop-shadow-md translate-y-3 group-hover:scale-105 transition-transform"
              />
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs font-black text-slate-500 dark:text-slate-400">
              Start in <span className="text-emerald-600 dark:text-emerald-400">{VIEW_LABELS[preferredView]}</span> (switch anytime)
            </span>
            <span className="px-3.5 py-1.5 rounded-xl bg-emerald-600 group-hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-1 shadow">
              {lang === 'ja' ? 'プレイ' : 'Play'}
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </button>

        {/* 3. 2-PLAYER CO-OP */}
        <button
          onClick={() => setActiveMode('PAIR_COOP')}
          className="group relative text-left rounded-3xl bg-white dark:bg-slate-900 border-2 border-purple-200 dark:border-purple-900 hover:border-purple-500 dark:hover:border-purple-400 p-5 shadow-md hover:shadow-xl transition-all flex flex-col justify-between overflow-hidden"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 font-black text-[11px]">
                <Users className="w-3.5 h-3.5" />
                {lang === 'ja' ? '2人ペアモード • 協力プレイ' : '2-PLAYER CO-OP • LIVE'}
              </span>
              <h2 className="text-xl sm:text-2xl font-black">
                {lang === 'ja' ? (
                  <>
                    ペア<ruby>道案内<rt>みちあんない</rt></ruby>
                    <span className="block text-sm font-bold text-purple-600 dark:text-purple-400">
                      Pair Guide &amp; Traveler
                    </span>
                  </>
                ) : (
                  '2-Player Guide & Traveler'
                )}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-semibold leading-snug">
                {lang === 'ja'
                  ? '2台のiPadでペアになって、案内役と旅行者役を交代しながらチャレンジ！(ラジオ送信 / 声で話す)'
                  : 'Team up with a 4-digit Pair Code — one guides, one drives, then swap roles!'}
              </p>
            </div>
            <div className="flex items-center -space-x-5 shrink-0 pt-1">
              <img
                src={getBuildingSpriteUrl('HOSPITAL')}
                alt="Hospital"
                className="w-20 h-20 sm:w-24 sm:h-24 object-contain drop-shadow-md group-hover:scale-105 transition-transform"
              />
              <img
                src={getBuildingSpriteUrl('SCHOOL')}
                alt="School"
                className="w-16 h-16 sm:w-20 sm:h-20 object-contain drop-shadow-md translate-y-3 group-hover:scale-105 transition-transform"
              />
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs font-black text-slate-500 dark:text-slate-400">
              Start in <span className="text-purple-600 dark:text-purple-400">{VIEW_LABELS[preferredView]}</span> • Radio or Speak
            </span>
            <span className="px-3.5 py-1.5 rounded-xl bg-purple-600 group-hover:bg-purple-500 text-white font-black text-xs flex items-center gap-1 shadow">
              {lang === 'ja' ? 'プレイ' : 'Play'}
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </button>

        {/* 4. WHOLE-CLASS RACE */}
        <button
          onClick={() => setActiveMode('CLASS_RACE')}
          className="group relative text-left rounded-3xl bg-white dark:bg-slate-900 border-2 border-amber-200 dark:border-amber-900 hover:border-amber-500 dark:hover:border-amber-400 p-5 shadow-md hover:shadow-xl transition-all flex flex-col justify-between overflow-hidden"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 font-black text-[11px]">
                <Flag className="w-3.5 h-3.5" />
                {lang === 'ja' ? 'クラス全員 • TV＋iPad' : 'WHOLE CLASS • TV + IPADS'}
              </span>
              <h2 className="text-xl sm:text-2xl font-black">
                {lang === 'ja' ? (
                  <>
                    クラス<ruby>対抗<rt>たいこう</rt></ruby>レース
                    <span className="block text-sm font-bold text-amber-600 dark:text-amber-400">
                      Directions Class Race
                    </span>
                  </>
                ) : (
                  'Class Directions Race'
                )}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-semibold leading-snug">
                {lang === 'ja'
                  ? 'テレビの英語道案内を聞いて、クラス全員でゴールを競うマルチプレイレース＆全員リプレイ！'
                  : 'Host a live multiplayer directions race for up to 35 students with instant replay!'}
              </p>
            </div>
            <div className="flex items-center -space-x-5 shrink-0 pt-1">
              <img
                src={getBuildingSpriteUrl('STADIUM')}
                alt="Stadium"
                className="w-20 h-20 sm:w-24 sm:h-24 object-contain drop-shadow-md group-hover:scale-105 transition-transform"
              />
              <img
                src={getBuildingSpriteUrl('AMUSEMENT_PARK')}
                alt="Amusement Park"
                className="w-16 h-16 sm:w-20 sm:h-20 object-contain drop-shadow-md translate-y-3 group-hover:scale-105 transition-transform"
              />
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs font-black text-slate-500 dark:text-slate-400">
              3-2-1-GO • Listening &amp; Sensei Live • Instant Replay
            </span>
            <span className="px-3.5 py-1.5 rounded-xl bg-amber-500 group-hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1 shadow">
              {lang === 'ja' ? 'ホスト開始' : 'Host Race'}
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </button>

        {/* 5. WHOLE-CLASS MAP SKETCH & TRACE */}
        <button
          onClick={() => setActiveMode('MAP_SKETCH')}
          className="group relative text-left rounded-3xl bg-white dark:bg-slate-900 border-2 border-teal-200 dark:border-teal-900 hover:border-teal-500 dark:hover:border-teal-400 p-5 shadow-md hover:shadow-xl transition-all flex flex-col justify-between overflow-hidden"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300 font-black text-[11px]">
                <Pencil className="w-3.5 h-3.5" />
                {lang === 'ja' ? 'クラス全員 • お絵かき道案内' : 'WHOLE CLASS • SKETCH & OVERLAY'}
              </span>
              <h2 className="text-xl sm:text-2xl font-black">
                {lang === 'ja' ? (
                  <>
                    <ruby>地図<rt>ちず</rt></ruby>お<ruby>絵<rt>え</rt></ruby>かき<ruby>道案内<rt>みちあんない</rt></ruby>
                    <span className="block text-sm font-bold text-teal-600 dark:text-teal-400">
                      Map Sketch &amp; Trace
                    </span>
                  </>
                ) : (
                  'Map Sketch & Trace'
                )}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-semibold leading-snug">
                {lang === 'ja'
                  ? '緑の旗からiPadでルートを描いてゴールをタップ！全員の描いた線をテレビに重ねて比較・フィルター表示。'
                  : 'Students trace directions from the green flag on iPads & tap the goal—overlay, filter & spotlight all drawings on TV!'}
              </p>
            </div>
            <div className="flex items-center -space-x-5 shrink-0 pt-1">
              <img
                src={getBuildingSpriteUrl('BOOKSTORE')}
                alt="Bookstore"
                className="w-18 h-18 sm:w-20 sm:h-20 object-contain drop-shadow-md group-hover:scale-105 transition-transform"
              />
              <img
                src={getBuildingSpriteUrl('FLOWER_SHOP')}
                alt="Flower Shop"
                className="w-14 h-14 sm:w-16 sm:h-16 object-contain drop-shadow-md translate-y-3 group-hover:scale-105 transition-transform"
              />
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs font-black text-slate-500 dark:text-slate-400">
              Auto &amp; Sensei Live • Stacked TV Overlays
            </span>
            <span className="px-3.5 py-1.5 rounded-xl bg-teal-600 group-hover:bg-teal-500 text-white font-black text-xs flex items-center gap-1 shadow">
              {lang === 'ja' ? 'ホスト開始' : 'Host Sketch'}
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </button>

        {/* 6. 3D FREE EXPLORE SANDBOX */}
        <button
          onClick={() => setActiveMode('FREE_EXPLORE')}
          className="group relative text-left rounded-3xl bg-white dark:bg-slate-900 border-2 border-indigo-200 dark:border-indigo-900 hover:border-indigo-500 dark:hover:border-indigo-400 p-5 shadow-md hover:shadow-xl transition-all flex flex-col justify-between overflow-hidden"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300 font-black text-[11px]">
                <Compass className="w-3.5 h-3.5" />
                {lang === 'ja' ? '自由探検 • サンドボックス' : 'FREE ROAM • 3D SANDBOX'}
              </span>
              <h2 className="text-xl sm:text-2xl font-black">
                {lang === 'ja' ? (
                  <>
                    3D <ruby>自由探検<rt>じゆうたんけん</rt></ruby>モード
                    <span className="block text-sm font-bold text-indigo-600 dark:text-indigo-400">
                      3D Free Explore Sandbox
                    </span>
                  </>
                ) : (
                  '3D Free Explore Sandbox'
                )}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-semibold leading-snug">
                {lang === 'ja'
                  ? '日本の3Dタウンを自由に歩いたり運転したりして、建物や道案内の英語表現を観察しよう！'
                  : 'Walk or cruise freely through the 3D Japanese town to explore buildings, signs, and weather.'}
              </p>
            </div>
            <div className="flex items-center -space-x-5 shrink-0 pt-1">
              <img
                src={getBuildingSpriteUrl('CASTLE')}
                alt="Castle"
                className="w-18 h-18 sm:w-20 sm:h-20 object-contain drop-shadow-md group-hover:scale-105 transition-transform"
              />
              <img
                src={getBuildingSpriteUrl('SHRINE')}
                alt="Shrine"
                className="w-14 h-14 sm:w-16 sm:h-16 object-contain drop-shadow-md translate-y-3 group-hover:scale-105 transition-transform"
              />
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs font-black text-slate-500 dark:text-slate-400">
              71 Japanese 3D Building Themes
            </span>
            <span className="px-3.5 py-1.5 rounded-xl bg-indigo-600 group-hover:bg-indigo-500 text-white font-black text-xs flex items-center gap-1 shadow">
              {lang === 'ja' ? '探検する' : 'Explore'}
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </button>
      </main>

      {/* Compact Footer */}
      <footer className="px-4 sm:px-6 py-2 bg-white/80 dark:bg-slate-900/80 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400 min-w-0">
          <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
          <span className="truncate">
            {lang === 'ja'
              ? 'イラスト2Dマップ＆71種類の日本タウン3Dバリエーション対応'
              : 'Illustrated 2D Map + 71 Japanese 3D Building Themes'}
          </span>
        </div>
      </footer>
    </div>
  );
};
