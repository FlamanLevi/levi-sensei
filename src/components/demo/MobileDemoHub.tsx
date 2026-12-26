import React, { Suspense, useEffect, useState } from 'react';
import {
  Box,
  ChevronDown,
  ChevronUp,
  Compass,
  ExternalLink,
  Info,
  Moon,
  Play,
  Smartphone,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useClassroom } from '@/context/ClassroomContext';
import { useVocabulary } from '@/context/VocabularyContext';
import { useAudio } from '@/context/AudioContext';
import { useLanguage, LanguageToggle } from '@/context/LanguageContext';
import type { GradeLevel } from '@data/types';
import { DemoCaseStudyModal } from './DemoCaseStudyModal';
import { LandscapeAutoFitStage } from './LandscapeAutoFitStage';

// Lazy-loaded Native Mobile Flagship Demos (zero bundle impact on classroom iPads)
const MobileSuzukaDemo = React.lazy(() =>
  import('./MobileSuzukaDemo').then((m) => ({ default: m.MobileSuzukaDemo }))
);
const MobileTamaireDemo = React.lazy(() =>
  import('./MobileTamaireDemo').then((m) => ({ default: m.MobileTamaireDemo }))
);
const MobileTownNavigatorDemo = React.lazy(() =>
  import('./MobileTownNavigatorDemo').then((m) => ({ default: m.MobileTownNavigatorDemo }))
);
const MobileGachaShopDemo = React.lazy(() =>
  import('./MobileGachaShopDemo').then((m) => ({ default: m.MobileGachaShopDemo }))
);
const MobilePixelRevealDemo = React.lazy(() =>
  import('./Mobile2DClassroomDemos').then((m) => ({ default: m.MobilePixelRevealDemo }))
);
const MobileWhatsMissingDemo = React.lazy(() =>
  import('./Mobile2DClassroomDemos').then((m) => ({ default: m.MobileWhatsMissingDemo }))
);
const MobileConcentrationDemo = React.lazy(() =>
  import('./Mobile2DClassroomDemos').then((m) => ({ default: m.MobileConcentrationDemo }))
);
const MobileClockMasterDemo = React.lazy(() =>
  import('./Mobile2DClassroomDemos').then((m) => ({ default: m.MobileClockMasterDemo }))
);

// Lazy-loaded Standalone 3D Studios & Universal Landscape Auto-Fit Classroom Games
const ParfaitPizzaStudentContainer = React.lazy(() =>
  import('@/games/parfait_pizza').then((m) => ({ default: m.ParfaitPizzaStudentContainer }))
);
const AssetCatalog3D = React.lazy(() =>
  import('@/games/asset_catalog/AssetCatalog3D').then((m) => ({ default: m.AssetCatalog3D }))
);
const DreamTownContainer = React.lazy(() =>
  import('@/games/dream_town/DreamTownContainer').then((m) => ({ default: m.DreamTownContainer }))
);
const AnticipationSoloContainer = React.lazy(() =>
  import('@/games/anticipation').then((m) => ({ default: m.AnticipationSoloContainer }))
);
const TyphoonGame = React.lazy(() =>
  import('@/games/typhoon').then((m) => ({ default: m.TyphoonGame }))
);
const SpeedFlashGame = React.lazy(() =>
  import('@/games/speed_flash').then((m) => ({ default: m.SpeedFlashGame }))
);
const ThreeHintsGame = React.lazy(() =>
  import('@/games/three_hints').then((m) => ({ default: m.ThreeHintsGame }))
);
const MysteryPencilCaseGame = React.lazy(() =>
  import('@/games/mystery_pencil_case').then((m) => ({ default: m.MysteryPencilCaseGame }))
);
const EigoStepGame = React.lazy(() =>
  import('@/games/eigo_step').then((m) => ({ default: m.EigoStepGame }))
);
const KatakanaBreakerGame = React.lazy(() =>
  import('@/games/katakana_breaker').then((m) => ({ default: m.KatakanaBreakerGame }))
);
const TimebombGame = React.lazy(() =>
  import('@/games/timebomb').then((m) => ({ default: m.TimebombGame }))
);
const CrissCrossGame = React.lazy(() =>
  import('@/games/criss_cross').then((m) => ({ default: m.CrissCrossGame }))
);
const Challenge60sGame = React.lazy(() =>
  import('@/games/challenge_60s').then((m) => ({ default: m.Challenge60sGame }))
);
const KeywordGame = React.lazy(() =>
  import('@/games/keyword').then((m) => ({ default: m.KeywordGame }))
);
const LiveBingoGame = React.lazy(() =>
  import('@/games/bingo').then((m) => ({ default: m.LiveBingoGame }))
);
const MonsterMakerGame = React.lazy(() =>
  import('@/games/monster_maker').then((m) => ({ default: m.MonsterMakerGame }))
);
const AlphabetComparisonStudio = React.lazy(() =>
  import('@/components/alphabet/AlphabetComparisonStudio').then((m) => ({ default: m.AlphabetComparisonStudio }))
);
const PictureDictionaryBrowser = React.lazy(() =>
  import('@/components/dictionary/PictureDictionaryBrowser').then((m) => ({ default: m.PictureDictionaryBrowser }))
);

type NativeDemoId =
  | 'suzuka_demo'
  | 'tamaire_demo'
  | 'parfait_demo'
  | 'asset_catalog_demo'
  | 'town_demo'
  | 'gacha_demo'
  | 'pixel_demo'
  | 'missing_demo'
  | 'concentration_demo'
  | 'clock_demo';

type FallbackGameId =
  | 'anticipation_solo'
  | 'dream_town'
  | 'typhoon'
  | 'speed_flash'
  | 'three_hints'
  | 'mystery_pencil_case'
  | 'eigo_step'
  | 'katakana_breaker'
  | 'timebomb'
  | 'criss_cross'
  | 'challenge_60s'
  | 'keyword_game'
  | 'live_bingo'
  | 'monster_maker'
  | 'alphabet_studio'
  | 'picture_dictionary';

type ActiveDemoId = NativeDemoId | FallbackGameId | null;

const DEMO_GRADES: { id: GradeLevel; label: string }[] = [
  { id: 'ES_G3', label: 'G3' },
  { id: 'ES_G4', label: 'G4' },
  { id: 'ES_G5', label: 'G5' },
  { id: 'ES_G6', label: 'G6' },
];

const FEATURED_3D_DEMOS: {
  id: NativeDemoId;
  emoji: string;
  titleEn: string;
  titleJa: string;
  tagEn: string;
  tagJa: string;
  descEn: string;
  descJa: string;
  gradient: string;
}[] = [
  {
    id: 'suzuka_demo',
    emoji: '🏎️',
    titleEn: '3D Suzuka Grand Prix',
    titleJa: '3D 鈴鹿グランプリ',
    tagEn: '3D RACE · BOTS',
    tagJa: '3Dレース・CPU対戦',
    descEn: 'Live 3D F1 circuit with 5 CPU karts, 24h Le Mans weather & vocab turbo boosts.',
    descJa: '5台のCPUカートと対戦！天候変化や2.5秒ピットストップ付きの3D英単語レース。',
    gradient: 'from-rose-600 via-red-600 to-amber-500',
  },
  {
    id: 'parfait_demo',
    emoji: '🍨',
    titleEn: '3D Parfait, Pizza & Burger',
    titleJa: '3D パフェ＆ピザ工房',
    tagEn: '3D PHYSICS STUDIO',
    tagJa: '3D物理ビルド',
    descEn: 'Drop physics-driven toppings, squish 3D burgers, spin & inspect gourmet builds.',
    descJa: 'トッピングを落として3D料理を作成！シェイク・つぶし物理やカメラ回転を体験。',
    gradient: 'from-pink-500 via-rose-500 to-amber-500',
  },
  {
    id: 'tamaire_demo',
    emoji: '🏮',
    titleEn: '3D Undokai Tamaire',
    titleJa: '3D 運動会 玉入れ',
    tagEn: '3D TEAM BATTLE',
    tagJa: '3D紅白バトル',
    descEn: 'Japanese Sports Day bean-bag toss with 12 instanced avatars & counting ceremony.',
    descJa: '12体の3Dアバターが紅白対決！「ひとーつ、ふたーつ」の玉かぞえ演出も即体験。',
    gradient: 'from-red-600 via-indigo-600 to-amber-500',
  },
  {
    id: 'asset_catalog_demo',
    emoji: '📦',
    titleEn: '3D Procedural Asset Catalog',
    titleJa: '3D プロシージャル図鑑',
    tagEn: 'WEBGL TELEMETRY',
    tagJa: '描画負荷ライブ表示',
    descEn: 'Spin every procedural 3D building, vehicle & prop with live draw-call & tri stats.',
    descJa: '建物・カート・料理の全3Dモデルを回転観察。ドローコール数や実寸をリアルタイム表示。',
    gradient: 'from-sky-500 via-blue-600 to-indigo-600',
  },
  {
    id: 'town_demo',
    emoji: '🧭',
    titleEn: '3D Town Navigator',
    titleJa: '3D タウン道案内',
    tagEn: '3D DIRECTIONS',
    tagJa: '3D街探索',
    descEn: 'Navigate a procedural Japanese town in 3D using English turn-by-turn directions.',
    descJa: '英語の道案内を聞いて3Dの街を探索（Go straight / Turn right）。',
    gradient: 'from-emerald-500 via-teal-600 to-cyan-600',
  },
  {
    id: 'gacha_demo',
    emoji: '🎰',
    titleEn: '3D Gachapon Hall & VIP Showroom',
    titleJa: '3D ガチャ横丁＆VIP名車館',
    tagEn: '3D SHOP · 15,000G SANDBOX',
    tagJa: '3Dショップ・15,000G体験',
    descEn: 'Walk a 30-machine 3D capsule shop & unlocked Lv.5 VIP Showroom with 15,000G to spin (resets on close).',
    descJa: '30台の3Dガチャ＆解放済VIP名車館を15,000Gで体験！（閉じると残高・景品はリセット）',
    gradient: 'from-amber-500 via-orange-500 to-rose-600',
  },
];

const FEATURED_2D_DEMOS: {
  id: NativeDemoId;
  emoji: string;
  titleEn: string;
  titleJa: string;
  descEn: string;
  descJa: string;
  accent: string;
}[] = [
  {
    id: 'pixel_demo',
    emoji: '✨',
    titleEn: 'Pixel Reveal',
    titleJa: 'ピクセル・リビール',
    descEn: 'Blur, tile-peel & silhouette mystery cards',
    descJa: 'モザイク・タイル・シルエット当て',
    accent: 'from-amber-400 to-orange-500',
  },
  {
    id: 'missing_demo',
    emoji: '🎭',
    titleEn: "What's Missing?",
    titleJa: '何が消えた？',
    descEn: 'Velvet curtain drop memory game',
    descJa: 'カーテン演出つき記憶ゲーム',
    accent: 'from-teal-500 to-emerald-600',
  },
  {
    id: 'concentration_demo',
    emoji: '🃏',
    titleEn: 'Concentration 3D',
    titleJa: '神経衰弱 3D',
    descEn: '3D CSS flip card memory match',
    descJa: '3Dフリップ絵あわせカード',
    accent: 'from-indigo-500 to-purple-600',
  },
  {
    id: 'clock_demo',
    emoji: '⏰',
    titleEn: 'Clock Master',
    titleJa: '時計マスター',
    descEn: 'Draggable analog clock + voice quiz',
    descJa: '針を動かせる時計＆音声クイズ',
    accent: 'from-sky-500 to-blue-600',
  },
];

const FALLBACK_ACTIVITIES: {
  id: FallbackGameId;
  emoji: string;
  titleEn: string;
  titleJa: string;
  badge: string;
}[] = [
  { id: 'anticipation_solo', emoji: '🎨', titleEn: 'Anticipation Sketch & Spiral Board', titleJa: 'お絵かき推測ボード (CPU対戦)', badge: 'Solo + CPU' },
  { id: 'dream_town', emoji: '🏙️', titleEn: 'Dream Town Architects (3D)', titleJa: 'ドリーム・タウン設計士', badge: '3D Builder' },
  { id: 'typhoon', emoji: '🌀', titleEn: 'Typhoon Team Battle', titleJa: 'タイフーン・チームバトル', badge: 'Team Classic' },
  { id: 'speed_flash', emoji: '⚡', titleEn: 'Speed Flashcard Race', titleJa: 'スピードフラッシュ', badge: 'Choral Warmup' },
  { id: 'three_hints', emoji: '🔎', titleEn: 'Three-Hint Master', titleJa: '3ヒントクイズ', badge: 'Listening' },
  { id: 'mystery_pencil_case', emoji: '✏️', titleEn: 'Mystery Pencil Case', titleJa: '不思議な筆箱', badge: 'Q&A Chant' },
  { id: 'eigo_step', emoji: '🌈', titleEn: 'Eigo Step (Colors, Shapes & Counting)', titleJa: 'Eigo Step (色・形・かず)', badge: 'G1–G2 Board' },
  { id: 'katakana_breaker', emoji: '🍌', titleEn: 'Katakana Breaker Chant', titleJa: 'カタカナ・ブレイカー', badge: 'Phonics' },
  { id: 'timebomb', emoji: '💣', titleEn: 'Hot Potato & Pop Relay', titleJa: 'ホットポテト・リレー', badge: 'Circle Game' },
  { id: 'criss_cross', emoji: '🧍', titleEn: 'Criss-Cross Q&A', titleJa: 'クリスクロスQ&A', badge: 'Speaking' },
  { id: 'challenge_60s', emoji: '⏱️', titleEn: '60-Second Class Sprint', titleJa: '60秒チャレンジ', badge: 'Speed' },
  { id: 'keyword_game', emoji: '✋', titleEn: 'Keyword Grab Game', titleJa: 'キーワードゲーム', badge: 'Listening' },
  { id: 'live_bingo', emoji: '🎱', titleEn: 'Live Classroom Bingo', titleJa: '電子クラスビンゴ', badge: 'Bingo' },
  { id: 'monster_maker', emoji: '👾', titleEn: 'Monster Lab & Worksheets', titleJa: 'モンスター・ラボ', badge: 'Body Parts' },
  { id: 'alphabet_studio', emoji: '🔤', titleEn: 'Alphabet Comparison Studio', titleJa: 'アルファベット比較ラボ', badge: 'A–Z Studio' },
  { id: 'picture_dictionary', emoji: '📖', titleEn: 'MEXT Picture Dictionary (857 words)', titleJa: 'ピクチャー辞書 (857語)', badge: 'Dictionary' },
];

const DemoLoadingFallback: React.FC = () => (
  <div className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col items-center justify-center gap-3 p-6 text-center">
    <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-indigo-500 to-cyan-500 flex items-center justify-center shadow-lg animate-pulse">
      <Sparkles size={24} />
    </div>
    <p className="text-sm font-black tracking-tight">Loading interactive demo...</p>
  </div>
);

export const MobileDemoHub: React.FC = () => {
  const { activeGrade, setActiveGrade, theme, toggleTheme } = useClassroom();
  const { allWords, isLoading } = useVocabulary();
  const { isMuted, toggleMute, playPop } = useAudio();
  const { t, language } = useLanguage();

  const [activeDemo, setActiveDemo] = useState<ActiveDemoId>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const q = params.get('game') as ActiveDemoId | null;
      return q || null;
    } catch {
      return null;
    }
  });
  const [isCaseStudyOpen, setIsCaseStudyOpen] = useState(false);
  const [showAllClassroom, setShowAllClassroom] = useState(false);

  // Sync Android hardware back / browser Back button cleanly to return from a demo to /demo hub
  useEffect(() => {
    const onPopState = () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const q = params.get('game') as ActiveDemoId | null;
        setActiveDemo(q || null);
      } catch {
        setActiveDemo(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const openDemo = (id: ActiveDemoId) => {
    playPop();
    setActiveDemo(id);
    try {
      const url = new URL(window.location.href);
      if (id) url.searchParams.set('game', id);
      else url.searchParams.delete('game');
      window.history.pushState({ demo: id }, '', url.pathname + (url.search ? url.search : ''));
    } catch {}
  };

  const exitDemo = () => {
    playPop();
    setActiveDemo(null);
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('game')) {
        url.searchParams.delete('game');
        window.history.replaceState({}, '', url.pathname + (url.search ? url.search : ''));
      }
    } catch {}
  };

  // Render active native mobile demo or landscape auto-fit classroom game
  if (activeDemo) {
    const renderActiveDemo = () => {
      switch (activeDemo) {
        // --- Native Mobile-First Demos ---
        case 'suzuka_demo':
          return <MobileSuzukaDemo onExit={exitDemo} />;
        case 'tamaire_demo':
          return <MobileTamaireDemo onExit={exitDemo} />;
        case 'parfait_demo':
          return <ParfaitPizzaStudentContainer onLeave={exitDemo} />;
        case 'asset_catalog_demo':
          return <AssetCatalog3D onExit={exitDemo} />;
        case 'town_demo':
          return <MobileTownNavigatorDemo onExit={exitDemo} />;
        case 'gacha_demo':
          return <MobileGachaShopDemo onExit={exitDemo} />;
        case 'pixel_demo':
          return <MobilePixelRevealDemo onExit={exitDemo} />;
        case 'missing_demo':
          return <MobileWhatsMissingDemo onExit={exitDemo} />;
        case 'concentration_demo':
          return <MobileConcentrationDemo onExit={exitDemo} />;
        case 'clock_demo':
          return <MobileClockMasterDemo onExit={exitDemo} />;

        // --- Universal Landscape Auto-Fit Classroom Games ---
        case 'anticipation_solo':
          return (
            <LandscapeAutoFitStage title="Anticipation Sketch & Board" onExit={exitDemo}>
              <AnticipationSoloContainer onExit={exitDemo} />
            </LandscapeAutoFitStage>
          );
        case 'dream_town':
          return (
            <LandscapeAutoFitStage title="Dream Town Architects (3D)" onExit={exitDemo}>
              <DreamTownContainer onExit={exitDemo} />
            </LandscapeAutoFitStage>
          );
        case 'typhoon':
          return (
            <LandscapeAutoFitStage title="Typhoon Team Battle" onExit={exitDemo}>
              <div className="w-full h-full bg-slate-950 p-3 flex flex-col">
                <TyphoonGame onExit={exitDemo} />
              </div>
            </LandscapeAutoFitStage>
          );
        case 'speed_flash':
          return (
            <LandscapeAutoFitStage title="Speed Flashcard Race" onExit={exitDemo}>
              <div className="w-full h-full bg-slate-50 dark:bg-slate-950 p-3 flex flex-col">
                <SpeedFlashGame onExit={exitDemo} />
              </div>
            </LandscapeAutoFitStage>
          );
        case 'three_hints':
          return (
            <LandscapeAutoFitStage title="Three-Hint Master" onExit={exitDemo}>
              <div className="w-full h-full bg-slate-50 dark:bg-slate-950 p-3 flex flex-col">
                <ThreeHintsGame onExit={exitDemo} />
              </div>
            </LandscapeAutoFitStage>
          );
        case 'mystery_pencil_case':
          return (
            <LandscapeAutoFitStage title="Mystery Pencil Case" onExit={exitDemo}>
              <div className="w-full h-full bg-slate-50 dark:bg-slate-950 p-3 flex flex-col">
                <MysteryPencilCaseGame onExit={exitDemo} />
              </div>
            </LandscapeAutoFitStage>
          );
        case 'eigo_step':
          return (
            <LandscapeAutoFitStage title="Eigo Step" onExit={exitDemo}>
              <div className="w-full h-full bg-slate-50 dark:bg-slate-950 p-3 flex flex-col">
                <EigoStepGame onExit={exitDemo} />
              </div>
            </LandscapeAutoFitStage>
          );
        case 'katakana_breaker':
          return (
            <LandscapeAutoFitStage title="Katakana Breaker Chant" onExit={exitDemo}>
              <div className="w-full h-full bg-slate-50 dark:bg-slate-950 p-3 flex flex-col">
                <KatakanaBreakerGame onExit={exitDemo} />
              </div>
            </LandscapeAutoFitStage>
          );
        case 'timebomb':
          return (
            <LandscapeAutoFitStage title="Hot Potato & Pop Relay" onExit={exitDemo}>
              <div className="w-full h-full bg-slate-50 dark:bg-slate-950 p-3 flex flex-col">
                <TimebombGame onExit={exitDemo} />
              </div>
            </LandscapeAutoFitStage>
          );
        case 'criss_cross':
          return (
            <LandscapeAutoFitStage title="Criss-Cross Q&A" onExit={exitDemo}>
              <div className="w-full h-full bg-slate-50 dark:bg-slate-950 p-3 flex flex-col">
                <CrissCrossGame onExit={exitDemo} />
              </div>
            </LandscapeAutoFitStage>
          );
        case 'challenge_60s':
          return (
            <LandscapeAutoFitStage title="60-Second Class Sprint" onExit={exitDemo}>
              <div className="w-full h-full bg-slate-50 dark:bg-slate-950 p-3 flex flex-col">
                <Challenge60sGame onExit={exitDemo} />
              </div>
            </LandscapeAutoFitStage>
          );
        case 'keyword_game':
          return (
            <LandscapeAutoFitStage title="Keyword Grab Game" onExit={exitDemo}>
              <div className="w-full h-full bg-slate-50 dark:bg-slate-950 p-3 flex flex-col">
                <KeywordGame onExit={exitDemo} />
              </div>
            </LandscapeAutoFitStage>
          );
        case 'live_bingo':
          return (
            <LandscapeAutoFitStage title="Live Classroom Bingo" onExit={exitDemo}>
              <div className="w-full h-full bg-slate-50 dark:bg-slate-950 p-3 flex flex-col">
                <LiveBingoGame onExit={exitDemo} />
              </div>
            </LandscapeAutoFitStage>
          );
        case 'monster_maker':
          return (
            <LandscapeAutoFitStage title="Monster Lab" onExit={exitDemo}>
              <div className="w-full h-full bg-slate-50 dark:bg-slate-950 p-3 flex flex-col">
                <MonsterMakerGame onExit={exitDemo} />
              </div>
            </LandscapeAutoFitStage>
          );
        case 'alphabet_studio':
          return (
            <LandscapeAutoFitStage title="Alphabet Comparison Studio" onExit={exitDemo}>
              <AlphabetComparisonStudio onExit={exitDemo} />
            </LandscapeAutoFitStage>
          );
        case 'picture_dictionary':
          return (
            <div className="fixed inset-0 z-50 w-screen h-[100dvh] bg-slate-50 dark:bg-slate-950 flex flex-col overflow-hidden">
              <header className="h-12 px-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
                <button
                  type="button"
                  onClick={exitDemo}
                  className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-black text-slate-800 dark:text-slate-100 cursor-pointer"
                >
                  ← {t('Demos', '戻る')}
                </button>
                <span className="text-sm font-black text-slate-900 dark:text-white">
                  📖 {t('MEXT Picture Dictionary', 'ピクチャー辞書')}
                </span>
                <div className="w-12" />
              </header>
              <div className="flex-1 overflow-y-auto">
                <PictureDictionaryBrowser />
              </div>
            </div>
          );
        default:
          return null;
      }
    };

    return <Suspense fallback={<DemoLoadingFallback />}>{renderActiveDemo()}</Suspense>;
  }

  return (
    <div className="min-h-[100dvh] w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col">
      {/* Zero-Shift Sticky Mobile Header */}
      <header className="sticky top-0 z-30 h-14 px-3 sm:px-5 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-600 to-cyan-500 text-white flex items-center justify-center shrink-0 shadow-sm">
            <Smartphone size={17} />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-black tracking-tight truncate leading-tight">
              Levi-Sensei <span className="text-indigo-600 dark:text-indigo-400">Demo</span>
            </h1>
            <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 truncate leading-tight">
              {t('Mobile Showcase', 'スマホ即時デモ')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
          <LanguageToggle />
          <button
            type="button"
            onClick={() => {
              playPop();
              toggleMute();
            }}
            aria-label={t('Toggle Audio', '音声切替')}
            className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer active:scale-95"
          >
            {isMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
          <button
            type="button"
            onClick={() => {
              playPop();
              toggleTheme();
            }}
            aria-label={t('Toggle Theme', 'テーマ切替')}
            className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer active:scale-95"
          >
            {theme === 'dark' ? <Sun size={15} className="text-amber-400" /> : <Moon size={15} />}
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-3.5 sm:px-5 py-4 space-y-5 pb-10">
        {/* Hero Portfolio Banner + Interactive PM Case Study Trigger */}
        <section className="rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-4 sm:p-5 border border-indigo-500/30 shadow-xl space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-500/25 border border-indigo-400/30 text-[10px] font-black uppercase tracking-wider text-indigo-200">
                <Sparkles size={11} />
                <span>{t('Solo PM & Full-Stack Showcase', '企画・PM・開発一貫プロダクト')}</span>
              </div>
              <h2 className="text-lg sm:text-2xl font-black tracking-tight leading-snug">
                {t(
                  'Bilingual 3D Classroom Platform for Japanese Elementary Schools',
                  '日本の小学校向け 3Dバイリンガル英語授業プラットフォーム'
                )}
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                {t(
                  'Tap any card below to play live on your phone — zero login, zero classroom Wi-Fi needed.',
                  '下のカードをタップするだけですぐ体験できます（ログイン・初期設定不要）。'
                )}
              </p>
            </div>
          </div>

          {/* KPI Strip + Case Study CTA */}
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 items-stretch">
            <div className="rounded-2xl bg-white/8 border border-white/10 p-2 text-center">
              <div className="text-base font-black text-amber-300 tabular-nums">25+</div>
              <div className="text-[10px] font-bold text-slate-300">{t('Activities', 'アプリ数')}</div>
            </div>
            <div className="rounded-2xl bg-white/8 border border-white/10 p-2 text-center">
              <div className="text-base font-black text-emerald-300 tabular-nums">
                {(allWords.length > 0 ? allWords.length : 1111).toLocaleString()}
              </div>
              <div className="text-[10px] font-bold text-slate-300">{t('MEXT Cards', '教材カード')}</div>
            </div>
            <div className="rounded-2xl bg-white/8 border border-white/10 p-2 text-center">
              <div className="text-base font-black text-sky-300 tabular-nums">40</div>
              <div className="text-[10px] font-bold text-slate-300">{t('iPad Sync', 'iPad連動')}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                playPop();
                setIsCaseStudyOpen(true);
              }}
              className="col-span-3 sm:col-span-2 rounded-2xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:brightness-110 text-white px-3 py-2.5 text-xs font-black flex items-center justify-center gap-1.5 shadow-lg cursor-pointer active:scale-95 transition-all"
            >
              <Info size={15} />
              <span>{t('Architecture & PM Case Study', '技術設計 & PMケーススタディ')}</span>
            </button>
          </div>
        </section>

        {/* Compact Grade Deck Selector */}
        <section className="flex items-center justify-between gap-2 px-1">
          <span className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {t('Vocabulary Deck', '出題レベル')}
          </span>
          <div className="flex items-center gap-1 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
            {DEMO_GRADES.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  playPop();
                  setActiveGrade(g.id);
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-black transition-all cursor-pointer ${
                  activeGrade === g.id
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>
        </section>

        {/* Section 1: Flagship 3D Showpieces (Mobile-Native) */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Box size={15} className="text-indigo-500" />
              <span>{t('Flagship 3D Demos (Phone Ready)', '注目3Dデモ（スマホ最適化）')}</span>
            </h3>
            {isLoading && (
              <span className="text-[10px] font-bold text-amber-500 animate-pulse">
                {t('Loading deck...', 'カード読込中...')}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {FEATURED_3D_DEMOS.map((demo) => (
              <button
                key={demo.id}
                type="button"
                onClick={() => openDemo(demo.id)}
                className="group text-left rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm hover:shadow-xl hover:border-indigo-400/70 transition-all cursor-pointer active:scale-[0.98] flex flex-col"
              >
                <div className={`px-4 py-3 bg-gradient-to-r ${demo.gradient} text-white flex items-center justify-between gap-2`}>
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-2xl shrink-0">{demo.emoji}</span>
                    <div className="min-w-0">
                      <p className="text-[10px] font-black uppercase tracking-wider text-white/85">
                        {t(demo.tagEn, demo.tagJa)}
                      </p>
                      <h4 className="text-sm sm:text-base font-black leading-tight truncate">
                        {t(demo.titleEn, demo.titleJa)}
                      </h4>
                    </div>
                  </div>
                  <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                    <Play size={14} fill="currentColor" />
                  </div>
                </div>
                <p className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed flex-1">
                  {t(demo.descEn, demo.descJa)}
                </p>
              </button>
            ))}
          </div>
        </section>

        {/* Section 2: Fast 2D Classroom Classics (Portrait-Native) */}
        <section className="space-y-2.5">
          <h3 className="text-sm font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5 px-1">
            <Sparkles size={15} className="text-amber-500" />
            <span>{t('Fast 2D Classroom Games (Portrait Native)', '定番2D授業ゲーム（縦画面対応）')}</span>
          </h3>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
            {FEATURED_2D_DEMOS.map((demo) => (
              <button
                key={demo.id}
                type="button"
                onClick={() => openDemo(demo.id)}
                className="text-left rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 shadow-xs hover:shadow-md hover:border-indigo-400/70 transition-all cursor-pointer active:scale-95 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-1">
                  <div
                    className={`w-10 h-10 rounded-xl bg-gradient-to-br ${demo.accent} text-white text-xl flex items-center justify-center shadow-sm`}
                  >
                    {demo.emoji}
                  </div>
                  <Play size={14} className="text-slate-400" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-black leading-tight">
                    {t(demo.titleEn, demo.titleJa)}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    {t(demo.descEn, demo.descJa)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Section 3: Universal Landscape Auto-Fit Library (All Other Built Games) */}
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
          <button
            type="button"
            onClick={() => {
              playPop();
              setShowAllClassroom((s) => !s);
            }}
            className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Compass size={16} className="text-emerald-500 shrink-0" />
                <h3 className="text-sm font-black truncate">
                  {t(
                    `All Classroom Activities (${FALLBACK_ACTIVITIES.length} more)`,
                    `その他の授業アプリ（全${FALLBACK_ACTIVITIES.length}種）`
                  )}
                </h3>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {t(
                  'Auto-scales full 16:9 TV/iPad games cleanly onto your phone (best in landscape).',
                  '16:9の教室画面をスマホ幅に自動フィット表示（横画面推奨・重なりゼロ）。'
                )}
              </p>
            </div>
            <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
              {showAllClassroom ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </div>
          </button>

          {showAllClassroom && (
            <div className="p-3 pt-0 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 border-t border-slate-100 dark:border-slate-800/80">
              {FALLBACK_ACTIVITIES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openDemo(item.id)}
                  className="mt-2 p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 border border-slate-200 dark:border-slate-700/80 flex items-center justify-between gap-2 text-left cursor-pointer active:scale-[0.98] transition-all"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-lg shrink-0">{item.emoji}</span>
                    <div className="min-w-0">
                      <p className="text-xs font-black truncate">
                        {language === 'ja' ? item.titleJa : item.titleEn}
                      </p>
                      <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400">
                        {item.badge}
                      </span>
                    </div>
                  </div>
                  <Play size={13} className="text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Subtle Footer Link back to Full Classroom Portal */}
        <footer className="flex flex-wrap items-center justify-between gap-2 pt-2 px-1 text-[11px] text-slate-500 dark:text-slate-400">
          <span>
            {t('Tip: Add /demo to your Android Home Screen for 1-tap networking demos.', 'ヒント：/demoをホーム画面に追加すると1タップで起動できます。')}
          </span>
          <a
            href="/"
            className="inline-flex items-center gap-1 font-black text-indigo-600 dark:text-indigo-400 hover:underline"
          >
            <span>{t('Classroom Portal', '授業ポータルへ')}</span>
            <ExternalLink size={11} />
          </a>
        </footer>
      </main>

      <DemoCaseStudyModal
        isOpen={isCaseStudyOpen}
        onClose={() => setIsCaseStudyOpen(false)}
        wordCount={allWords.length}
      />
    </div>
  );
};
