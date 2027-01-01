import React, { Suspense, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Compass,
  Flag,
  Headphones,
  MessageSquare,
  Monitor,
  Pencil,
  Sparkles,
  Tablet,
  Users,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useClassroom } from '@/context/ClassroomContext';
import { getBuildingSpriteUrl } from './buildingSprites';
import type { TownCurriculumGrade } from './multiplayer/types';
import { listTownBlueprints, type TownBlueprint } from './townBlueprint';

const SoloGetDirections = React.lazy(() =>
  import('./SoloGetDirections').then((m) => ({ default: m.SoloGetDirections }))
);
const SoloGiveDirections = React.lazy(() =>
  import('./SoloGiveDirections').then((m) => ({ default: m.SoloGiveDirections }))
);
const PairCoopDirections = React.lazy(() =>
  import('./PairCoopDirections').then((m) => ({ default: m.PairCoopDirections }))
);
const TownNavigator = React.lazy(() =>
  import('./TownNavigator').then((m) => ({ default: m.TownNavigator }))
);
const TownNavigatorHostContainer = React.lazy(() =>
  import('./TownNavigatorHostContainer').then((m) => ({ default: m.TownNavigatorHostContainer }))
);
const TownMapSketchHost = React.lazy(() =>
  import('./TownMapSketchHost').then((m) => ({ default: m.TownMapSketchHost }))
);
const TownMapTVQuiz = React.lazy(() =>
  import('./TownMapTVQuiz').then((m) => ({ default: m.TownMapTVQuiz }))
);
const MayorTownContainer = React.lazy(() =>
  import('./mayor/MayorTownContainer').then((m) => ({ default: m.MayorTownContainer }))
);

export type ActiveTownMode =
  | 'HUB'
  | 'TV_CLASS_QUIZ'
  | 'MAP_SKETCH'
  | 'CLASS_RACE'
  | 'SOLO_GET'
  | 'SOLO_GIVE'
  | 'PAIR_COOP'
  | 'FREE_EXPLORE'
  | 'MAYOR_MODE';

interface TownNavigatorHubProps {
  onExit: () => void;
  initialMode?: ActiveTownMode;
  initialBlueprint?: TownBlueprint | null;
  onLaunchSkyRally?: (blueprint: TownBlueprint) => void;
}

const ModeLoadingFallback: React.FC<{ lang: 'en' | 'ja' }> = ({ lang }) => (
  <div className="h-[100dvh] w-full flex flex-col items-center justify-center bg-slate-950 text-white gap-3">
    <Compass className="w-10 h-10 text-sky-400 animate-spin" />
    <p className="text-sm sm:text-base font-black text-slate-200">
      {lang === 'ja' ? 'モードを読み込み中…' : 'Loading Town Mode…'}
    </p>
  </div>
);

export const TownNavigatorHub: React.FC<TownNavigatorHubProps> = ({
  onExit,
  initialMode = 'HUB',
  initialBlueprint = null,
  onLaunchSkyRally,
}) => {
  const { language: lang } = useLanguage();
  const { activeGrade, activeClassId } = useClassroom();
  const [activeMode, setActiveMode] = useState<ActiveTownMode>(initialMode);
  const [savedBlueprints, setSavedBlueprints] = useState<TownBlueprint[]>(() => listTownBlueprints());
  const [selectedBlueprint, setSelectedBlueprint] = useState<TownBlueprint | null>(
    () => initialBlueprint ?? null
  );
  const [curriculumGrade, setCurriculumGrade] = useState<TownCurriculumGrade>(() => {
    if (activeGrade === 'ES_G6' || (activeClassId && activeClassId.startsWith('6'))) {
      return 6;
    }
    return 5;
  });

  const refreshSavedAndBack = () => {
    setSavedBlueprints(listTownBlueprints());
    setActiveMode('HUB');
  };

  if (activeMode !== 'HUB') {
    let activeView: React.ReactNode = null;
    if (activeMode === 'TV_CLASS_QUIZ') {
      activeView = (
        <TownMapTVQuiz
          initialGrade={curriculumGrade}
          onExit={refreshSavedAndBack}
        />
      );
    } else if (activeMode === 'MAP_SKETCH') {
      activeView = (
        <TownMapSketchHost
          initialGrade={curriculumGrade}
          onExit={refreshSavedAndBack}
        />
      );
    } else if (activeMode === 'CLASS_RACE') {
      activeView = (
        <TownNavigatorHostContainer
          initialGrade={curriculumGrade}
          onExit={refreshSavedAndBack}
        />
      );
    } else if (activeMode === 'SOLO_GET') {
      activeView = (
        <SoloGetDirections
          initialViewMode="3D_ISO"
          initialGrade={curriculumGrade}
          customBlueprint={selectedBlueprint}
          onBackToHub={refreshSavedAndBack}
        />
      );
    } else if (activeMode === 'SOLO_GIVE') {
      activeView = (
        <SoloGiveDirections
          initialViewMode="3D_ISO"
          initialGrade={curriculumGrade}
          customBlueprint={selectedBlueprint}
          onBackToHub={refreshSavedAndBack}
        />
      );
    } else if (activeMode === 'PAIR_COOP') {
      activeView = (
        <PairCoopDirections
          initialViewMode="3D_ISO"
          initialGrade={curriculumGrade}
          onBackToHub={refreshSavedAndBack}
        />
      );
    } else if (activeMode === 'FREE_EXPLORE') {
      activeView = (
        <TownNavigator
          initialGrade={curriculumGrade}
          customBlueprint={selectedBlueprint}
          onExit={refreshSavedAndBack}
        />
      );
    } else if (activeMode === 'MAYOR_MODE') {
      activeView = (
        <MayorTownContainer
          initialGrade={curriculumGrade}
          initialBlueprint={selectedBlueprint}
          onExit={refreshSavedAndBack}
          onLaunchTownNavigator={(bp) => {
            setSelectedBlueprint(bp);
            setSavedBlueprints(listTownBlueprints());
            setActiveMode('FREE_EXPLORE');
          }}
          onLaunchSkyRally={onLaunchSkyRally}
        />
      );
    }
    return <Suspense fallback={<ModeLoadingFallback lang={lang} />}>{activeView}</Suspense>;
  }

  return (
    <div className="h-[100dvh] w-full bg-gradient-to-br from-slate-100 via-sky-50/50 to-emerald-50/40 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900 text-slate-900 dark:text-white flex flex-col overflow-hidden select-none">
      {/* Zero-Shift Bilingual Top Bar */}
      <header className="px-4 sm:px-5 py-2.5 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
          <button
            onClick={onExit}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition shrink-0 cursor-pointer"
            aria-label="Back to Portal"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white flex items-center justify-center shadow shrink-0">
            <Compass className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="font-black text-base sm:text-lg lg:text-xl leading-tight truncate">
              {lang === 'ja' ? (
                <>
                  <ruby>街<rt>まち</rt></ruby>マップ<ruby>道案内<rt>みちあんない</rt></ruby>スタジオ
                </>
              ) : (
                'Town Map Directions Studio'
              )}
            </h1>
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-bold truncate">
              {lang === 'ja'
                ? curriculumGrade === 5
                  ? 'Here We Go! 5年 — クラス全員で学ぶ・iPadで練習する道案内'
                  : 'Here We Go! 6年 — 中学校・デパート・プールを含む発展タウン'
                : curriculumGrade === 5
                ? 'Grade 5 Unit Arc — Whole-Class TV + iPads → Solo & Pair Practice'
                : 'Grade 6 Unit Arc — Full Facilities (Jr. High, Dept. Store & Pool)'}
            </p>
          </div>
        </div>

        {/* Right Utility Cluster: Saved Town Selector + G5/G6 Pill + Mayor Mode + 3D Explorer */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-nowrap">
          {savedBlueprints.length > 0 && (
            <select
              value={selectedBlueprint?.id ?? ''}
              onChange={(e) => {
                const next = savedBlueprints.find((b) => b.id === e.target.value) ?? null;
                setSelectedBlueprint(next);
              }}
              className="hidden md:block h-9 max-w-[155px] px-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200 font-black text-xs cursor-pointer focus:outline-none"
              title={lang === 'ja' ? '使用する町を選択（ランダム / マイタウン）' : 'Choose Town Map (Random or Saved Custom Town)'}
            >
              <option value="">
                {lang === 'ja' ? '🎲 ランダムな街' : '🎲 Random Town'}
              </option>
              {savedBlueprints.map((bp) => (
                <option key={bp.id} value={bp.id}>
                  🏙️ {bp.name}
                </option>
              ))}
            </select>
          )}

          <div
            className="grid grid-cols-2 rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700"
            role="group"
            aria-label="Curriculum Grade"
          >
            <button
              onClick={() => setCurriculumGrade(5)}
              className={`px-2.5 py-1.5 rounded-lg font-black text-xs transition whitespace-nowrap cursor-pointer ${
                curriculumGrade === 5
                  ? 'bg-sky-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Grade 5 vocabulary only (excludes Jr. High, Dept. Store, Pool)"
            >
              {lang === 'ja' ? '小5' : 'G5'}
            </button>
            <button
              onClick={() => setCurriculumGrade(6)}
              className={`px-2.5 py-1.5 rounded-lg font-black text-xs transition whitespace-nowrap cursor-pointer ${
                curriculumGrade === 6
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Grade 5 + Grade 6 facilities"
            >
              {lang === 'ja' ? '小6' : 'G6'}
            </button>
          </div>

          <button
            onClick={() => setActiveMode('MAYOR_MODE')}
            className="px-3 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-black text-xs flex items-center gap-1.5 shadow transition active:scale-95 whitespace-nowrap cursor-pointer"
            title={
              lang === 'ja'
                ? '3Dまちづくり市長モード — 住人の英語リクエストで自分の町をつくろう！'
                : '3D Town Mayor Mode — Build your own town by fulfilling resident requests!'
            }
          >
            <Building2 className="w-3.5 h-3.5 shrink-0" />
            <span>{lang === 'ja' ? 'まちづくり市長' : 'Town Mayor'}</span>
          </button>

          <button
            onClick={() => setActiveMode('FREE_EXPLORE')}
            className="px-3 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-black text-xs flex items-center gap-1.5 shadow transition active:scale-95 whitespace-nowrap cursor-pointer"
            title={
              lang === 'ja'
                ? '3Dの街を自由に探検・デモ表示'
                : 'Open 3D Town Explorer sandbox / vocab demo'
            }
          >
            <Compass className="w-3.5 h-3.5 shrink-0" />
            <span>{lang === 'ja' ? '3D 探検' : '3D Explorer'}</span>
          </button>
        </div>
      </header>

      {/* Main 2-Row Landscape Classroom Workflow Stage (fits 100dvh cleanly with zero clipping) */}
      <main className="flex-1 min-h-0 px-4 sm:px-5 py-3 flex flex-col gap-3 overflow-y-auto">
        {/* SECTION 1: WHOLE-CLASS TEACHING (TV ONLY & TV + iPADS) */}
        <section className="flex flex-col gap-1.5 lg:flex-[1.08] min-h-0">
          <div className="flex items-center justify-between gap-2 px-1 shrink-0">
            <h2 className="text-[11px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <Monitor className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              {lang === 'ja' ? (
                <>
                  クラス<ruby>全員<rt>ぜんいん</rt></ruby>（テレビのみ ／ テレビ＋iPad）
                </>
              ) : (
                'Whole-Class Teaching (TV Only & TV + iPads)'
              )}
            </h2>
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap">
              {lang === 'ja' ? '導入〜実践ステップ' : 'Recommended Unit Flow: Days 1–6'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 flex-1 min-h-0">
            {/* 1. TV CLASS QUIZ (NO iPADS / STREAM A) */}
            <button
              onClick={() => setActiveMode('TV_CLASS_QUIZ')}
              className="group text-left rounded-2xl bg-white dark:bg-slate-900 border-2 border-sky-300 dark:border-sky-800 hover:border-sky-500 dark:hover:border-sky-400 p-3.5 sm:p-4 shadow-sm hover:shadow-lg transition-all flex flex-col justify-between min-h-[168px] cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2.5 min-w-0">
                <div className="min-w-0 flex-1 space-y-1">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300 font-black text-[10px] whitespace-nowrap">
                    <Monitor className="w-3 h-3 shrink-0" />
                    {lang === 'ja' ? 'iPadなし・すぐ開始' : 'TV ONLY • NO iPADS'}
                  </span>
                  <h3 className="text-lg sm:text-xl font-black leading-tight truncate">
                    {lang === 'ja' ? (
                      <>
                        テレビ<ruby>道案内<rt>みちあんない</rt></ruby>クイズ
                      </>
                    ) : (
                      'TV Class Quiz'
                    )}
                  </h3>
                  <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 font-semibold leading-snug line-clamp-2">
                    {lang === 'ja'
                      ? '毎問ランダムな地図・1文ずつのコーラルリピート・4択ジェスチャー・タップ判定ですぐ授業！'
                      : 'Randomized map each round, step-by-step choral repeat, 4-choice finger voting & tap-to-check.'}
                  </p>
                </div>
                <div className="flex items-center -space-x-4 shrink-0 pt-0.5">
                  <img
                    src={getBuildingSpriteUrl('AQUARIUM')}
                    alt="Aquarium"
                    className="w-14 h-14 sm:w-16 sm:h-16 object-contain drop-shadow group-hover:scale-105 transition-transform"
                  />
                  <img
                    src={getBuildingSpriteUrl('LIBRARY')}
                    alt="Library"
                    className="w-11 h-11 sm:w-13 sm:h-13 object-contain drop-shadow translate-y-2 group-hover:scale-105 transition-transform"
                  />
                </div>
              </div>

              <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">
                  {lang === 'ja'
                    ? '聞く・話す • 準備0秒'
                    : 'Listen & Speak • Zero Setup'}
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-sky-600 group-hover:bg-sky-500 text-white font-black text-xs flex items-center gap-1 shadow shrink-0 whitespace-nowrap">
                  {lang === 'ja' ? 'すぐ開始' : 'Launch TV Quiz'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </button>

            {/* 2. MAP SKETCH & TRACE */}
            <button
              onClick={() => setActiveMode('MAP_SKETCH')}
              className="group text-left rounded-2xl bg-white dark:bg-slate-900 border-2 border-teal-200 dark:border-teal-900 hover:border-teal-500 dark:hover:border-teal-400 p-3.5 sm:p-4 shadow-sm hover:shadow-lg transition-all flex flex-col justify-between min-h-[168px] cursor-pointer"
            >
              <div className="flex items-start justify-between gap-3 min-w-0">
                <div className="min-w-0 flex-1 space-y-1">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300 font-black text-[10px] whitespace-nowrap">
                    <Pencil className="w-3 h-3 shrink-0" />
                    {lang === 'ja' ? '前半 • お絵かき道案内' : 'WHOLE CLASS • DAYS 1–3'}
                  </span>
                  <h3 className="text-lg sm:text-xl font-black leading-tight truncate">
                    {lang === 'ja' ? (
                      <>
                        <ruby>地図<rt>ちず</rt></ruby>お<ruby>絵<rt>え</rt></ruby>かき<ruby>道案内<rt>みちあんない</rt></ruby>
                      </>
                    ) : (
                      'Map Sketch & Trace'
                    )}
                  </h3>
                  <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 font-semibold leading-snug line-clamp-2">
                    {lang === 'ja'
                      ? 'シンプルな長方形グリッド地図にiPadでルートを描画。全員の線をテレビに重ねて比較できます。'
                      : 'Clean 2D textbook grids. Students trace routes from the green flag & stack drawings live on TV.'}
                  </p>
                </div>
                <div className="flex items-center -space-x-4 shrink-0 pt-0.5">
                  <img
                    src={getBuildingSpriteUrl('BOOKSTORE')}
                    alt="Bookstore"
                    className="w-16 h-16 sm:w-20 sm:h-20 object-contain drop-shadow group-hover:scale-105 transition-transform"
                  />
                  <img
                    src={getBuildingSpriteUrl('FLOWER_SHOP')}
                    alt="Flower Shop"
                    className="w-12 h-12 sm:w-16 sm:h-16 object-contain drop-shadow translate-y-2 group-hover:scale-105 transition-transform"
                  />
                </div>
              </div>

              <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">
                  {lang === 'ja'
                    ? '2D教材グリッド • 自動 / 先生ライブ'
                    : '2D Textbook Grids • Auto & Sensei Live'}
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-teal-600 group-hover:bg-teal-500 text-white font-black text-xs flex items-center gap-1 shadow shrink-0 whitespace-nowrap">
                  {lang === 'ja' ? 'ホスト開始' : 'Host Sketch'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </button>

            {/* 2. CLASS DIRECTIONS RACE */}
            <button
              onClick={() => setActiveMode('CLASS_RACE')}
              className="group text-left rounded-2xl bg-white dark:bg-slate-900 border-2 border-amber-200 dark:border-amber-900 hover:border-amber-500 dark:hover:border-amber-400 p-3.5 sm:p-4 shadow-sm hover:shadow-lg transition-all flex flex-col justify-between min-h-[168px] cursor-pointer"
            >
              <div className="flex items-start justify-between gap-3 min-w-0">
                <div className="min-w-0 flex-1 space-y-1">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 font-black text-[10px] whitespace-nowrap">
                    <Flag className="w-3 h-3 shrink-0" />
                    {lang === 'ja' ? '後半 • クラス対抗レース' : 'WHOLE CLASS • DAYS 4–6'}
                  </span>
                  <h3 className="text-lg sm:text-xl font-black leading-tight truncate">
                    {lang === 'ja' ? (
                      <>
                        クラス<ruby>対抗<rt>たいこう</rt></ruby>レース
                      </>
                    ) : (
                      'Class Directions Race'
                    )}
                  </h3>
                  <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 font-semibold leading-snug line-clamp-2">
                    {lang === 'ja'
                      ? '英語の道案内を聞いて最大35人でゴールを競うライブ対戦＆リプレイ！'
                      : 'Live multiplayer 2D/3D race for up to 35 students with 3-2-1-GO & instant replay.'}
                  </p>
                </div>
                <div className="flex items-center -space-x-4 shrink-0 pt-0.5">
                  <img
                    src={getBuildingSpriteUrl('STADIUM')}
                    alt="Stadium"
                    className="w-16 h-16 sm:w-20 sm:h-20 object-contain drop-shadow group-hover:scale-105 transition-transform"
                  />
                  <img
                    src={getBuildingSpriteUrl('AMUSEMENT_PARK')}
                    alt="Amusement Park"
                    className="w-12 h-12 sm:w-16 sm:h-16 object-contain drop-shadow translate-y-2 group-hover:scale-105 transition-transform"
                  />
                </div>
              </div>

              <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">
                  {lang === 'ja'
                    ? '3D / 2D • リスニング & 先生ライブ'
                    : '3D / 2D • Listening & Sensei Live'}
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-amber-500 group-hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1 shadow shrink-0 whitespace-nowrap">
                  {lang === 'ja' ? 'ホスト開始' : 'Host Race'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </button>
          </div>
        </section>

        {/* SECTION 2: STUDENT PRACTICE & PAIR WORK (IPADS) */}
        <section className="flex flex-col gap-1.5 lg:flex-1 min-h-0">
          <div className="flex items-center justify-between gap-2 px-1 shrink-0">
            <h2 className="text-[11px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <Tablet className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              {lang === 'ja' ? (
                <>
                  <ruby>児童<rt>じどう</rt></ruby>のiPad<ruby>練習<rt>れんしゅう</rt></ruby>・ペアワーク
                </>
              ) : (
                'Student Practice & Pair Work (iPads)'
              )}
            </h2>
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap">
              {lang === 'ja' ? 'プレイ中に 2D ↔ 3D 切替OK' : '2D ↔ 3D Iso synced mid-round'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 flex-1 min-h-0">
            {/* 3. SOLO: GET DIRECTIONS */}
            <button
              onClick={() => setActiveMode('SOLO_GET')}
              className="group text-left rounded-2xl bg-white dark:bg-slate-900 border-2 border-sky-200 dark:border-sky-900 hover:border-sky-500 dark:hover:border-sky-400 p-3.5 sm:p-4 shadow-sm hover:shadow-lg transition-all flex flex-col justify-between min-h-[164px] cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2 min-w-0">
                <div className="min-w-0 flex-1 space-y-1">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 font-black text-[10px] whitespace-nowrap">
                    <Headphones className="w-3 h-3 shrink-0" />
                    {lang === 'ja' ? 'ひとり • きく' : 'SOLO • LISTEN'}
                  </span>
                  <h3 className="text-lg font-black leading-tight truncate">
                    {lang === 'ja' ? (
                      <>
                        <ruby>道案内<rt>みちあんない</rt></ruby>を<ruby>聞<rt>き</rt></ruby>く
                      </>
                    ) : (
                      'Get Directions'
                    )}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 font-semibold leading-snug line-clamp-2">
                    {lang === 'ja'
                      ? '英語の案内を聞いて目的地まで移動。ガイド・標準・音声のみの3段階。'
                      : 'Listen to English directions and navigate to the goal in 2D or 3D Iso.'}
                  </p>
                </div>
                <img
                  src={getBuildingSpriteUrl('LIBRARY')}
                  alt="Library"
                  className="w-14 h-14 sm:w-16 sm:h-16 object-contain drop-shadow shrink-0 group-hover:scale-105 transition-transform"
                />
              </div>

              <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">
                  {lang === 'ja' ? '3つのサポート段階' : '3 Scaffolds • 2D / 3D'}
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-sky-600 group-hover:bg-sky-500 text-white font-black text-xs flex items-center gap-1 shadow shrink-0 whitespace-nowrap">
                  {lang === 'ja' ? 'プレイ' : 'Play'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </button>

            {/* 4. SOLO: GIVE DIRECTIONS */}
            <button
              onClick={() => setActiveMode('SOLO_GIVE')}
              className="group text-left rounded-2xl bg-white dark:bg-slate-900 border-2 border-emerald-200 dark:border-emerald-900 hover:border-emerald-500 dark:hover:border-emerald-400 p-3.5 sm:p-4 shadow-sm hover:shadow-lg transition-all flex flex-col justify-between min-h-[164px] cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2 min-w-0">
                <div className="min-w-0 flex-1 space-y-1">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-black text-[10px] whitespace-nowrap">
                    <MessageSquare className="w-3 h-3 shrink-0" />
                    {lang === 'ja' ? 'ひとり • つたえる' : 'SOLO • GUIDE'}
                  </span>
                  <h3 className="text-lg font-black leading-tight truncate">
                    {lang === 'ja' ? (
                      <>
                        <ruby>道案内<rt>みちあんない</rt></ruby>をする
                      </>
                    ) : (
                      'Give Directions'
                    )}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 font-semibold leading-snug line-clamp-2">
                    {lang === 'ja'
                      ? '迷子の旅行者に英語で指示を出そう！指示どおりに目の前を歩くよ。'
                      : 'Guide a lost tourist step-by-step and watch them follow your directions live.'}
                  </p>
                </div>
                <img
                  src={getBuildingSpriteUrl('STATION')}
                  alt="Station"
                  className="w-14 h-14 sm:w-16 sm:h-16 object-contain drop-shadow shrink-0 group-hover:scale-105 transition-transform"
                />
              </div>

              <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">
                  {lang === 'ja' ? '1タップ / ルート作成' : 'Live Tap / Route Chain'}
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-emerald-600 group-hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-1 shadow shrink-0 whitespace-nowrap">
                  {lang === 'ja' ? 'プレイ' : 'Play'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </button>

            {/* 5. 2-PLAYER CO-OP */}
            <button
              onClick={() => setActiveMode('PAIR_COOP')}
              className="group text-left rounded-2xl bg-white dark:bg-slate-900 border-2 border-purple-200 dark:border-purple-900 hover:border-purple-500 dark:hover:border-purple-400 p-3.5 sm:p-4 shadow-sm hover:shadow-lg transition-all flex flex-col justify-between min-h-[164px] cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2 min-w-0">
                <div className="min-w-0 flex-1 space-y-1">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 font-black text-[10px] whitespace-nowrap">
                    <Users className="w-3 h-3 shrink-0" />
                    {lang === 'ja' ? '2人ペア • 協力' : '2-PLAYER CO-OP'}
                  </span>
                  <h3 className="text-lg font-black leading-tight truncate">
                    {lang === 'ja' ? (
                      <>
                        ペア<ruby>道案内<rt>みちあんない</rt></ruby>
                      </>
                    ) : (
                      'Guide & Traveler'
                    )}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 font-semibold leading-snug line-clamp-2">
                    {lang === 'ja'
                      ? '4けたコードで2台のiPadを接続。案内役と旅行者役を交代して挑戦！'
                      : '4-digit Pair Code — one guides, one drives, then swap roles.'}
                  </p>
                </div>
                <img
                  src={getBuildingSpriteUrl('HOSPITAL')}
                  alt="Hospital"
                  className="w-14 h-14 sm:w-16 sm:h-16 object-contain drop-shadow shrink-0 group-hover:scale-105 transition-transform"
                />
              </div>

              <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">
                  {lang === 'ja' ? 'ラジオ送信 / 声で案内' : 'Speak Aloud or Radio'}
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-purple-600 group-hover:bg-purple-500 text-white font-black text-xs flex items-center gap-1 shadow shrink-0 whitespace-nowrap">
                  {lang === 'ja' ? 'プレイ' : 'Play'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </button>
          </div>
        </section>
      </main>

      {/* Compact Footer */}
      <footer className="px-4 sm:px-5 py-1.5 bg-white/85 dark:bg-slate-900/85 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 text-[11px] font-bold text-slate-500 dark:text-slate-400 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <span className="truncate">
            {lang === 'ja'
              ? curriculumGrade === 5
                ? '小5対応（Here We Go! 5）：中学校・デパート・プールを自動で除外中'
                : '小6対応（Here We Go! 6）：すべての施設を表示中'
              : curriculumGrade === 5
              ? 'Grade 5 Filter Active — Grade 6 facilities excluded from assigned routes'
              : 'Grade 6 Filter Active — All 3D & 2D facilities included'}
          </span>
        </div>
        <button
          onClick={() => setActiveMode('FREE_EXPLORE')}
          className="text-[11px] font-black text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
        >
          {lang === 'ja' ? '3Dタウンを自由に見る →' : 'Vocab Demo / Free Roam →'}
        </button>
      </footer>
    </div>
  );
};
