import React, { Suspense, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Box,
  ChevronDown,
  ChevronUp,
  Compass,
  ExternalLink,
  Info,
  LayoutGrid,
  Maximize2,
  Minimize2,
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
import { DemoCaseStudyModal } from './DemoCaseStudyModal';
import { DemoQuickSwitcher } from './DemoQuickSwitcher';
import { LandscapeAutoFitStage } from './LandscapeAutoFitStage';
import {
  DEMO_GRADES,
  FALLBACK_ACTIVITIES,
  FEATURED_2D_DEMOS,
  FEATURED_3D_DEMOS,
  isValidDemoId,
  type ActiveDemoId,
} from './demoCatalog';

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

type CategoryFilter = 'all' | '3d' | '2d' | 'classroom';

const DemoLoadingFallback: React.FC = () => (
  <div className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col items-center justify-center gap-3 p-6 text-center">
    <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-indigo-500 to-cyan-500 flex items-center justify-center shadow-lg animate-pulse">
      <Sparkles size={24} />
    </div>
    <p className="text-sm font-black tracking-tight">Loading interactive demo...</p>
  </div>
);

function stripStrayCatalogParams(url: URL) {
  url.searchParams.delete('lab');
  url.searchParams.delete('asset');
  url.searchParams.delete('variant');
}

export const MobileDemoHub: React.FC = () => {
  const { activeGrade, setActiveGrade, theme, toggleTheme } = useClassroom();
  const { allWords, isLoading } = useVocabulary();
  const { isMuted, toggleMute, playPop } = useAudio();
  const { t, language } = useLanguage();

  const [activeDemo, setActiveDemo] = useState<ActiveDemoId>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const q = params.get('game');
      return isValidDemoId(q) ? q : null;
    } catch {
      return null;
    }
  });
  const [isCaseStudyOpen, setIsCaseStudyOpen] = useState(false);
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);
  const [showAllClassroom, setShowAllClassroom] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const hubScrollYRef = useRef<number>(0);
  const pushedHistoryRef = useRef<boolean>(false);
  const prevActiveDemoRef = useRef<ActiveDemoId>(activeDemo);

  // Ensure PWA manifest & iOS title point to the dedicated demo manifest even on client-side entry
  useEffect(() => {
    try {
      const m = document.getElementById('app-manifest');
      if (m) m.setAttribute('href', '/manifest-demo.json');
      const titleMeta = document.querySelector('meta[name="apple-mobile-web-app-title"]');
      if (titleMeta) titleMeta.setAttribute('content', 'Levi Demo');
    } catch {}
  }, []);

  // Sync fullscreen state
  useEffect(() => {
    const syncFs = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element };
      setIsFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
    };
    syncFs();
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs);
    return () => {
      document.removeEventListener('fullscreenchange', syncFs);
      document.removeEventListener('webkitfullscreenchange', syncFs);
    };
  }, []);

  const toggleFullscreen = () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element;
      webkitExitFullscreen?: () => Promise<void>;
    };
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };
    playPop();
    if (!(doc.fullscreenElement || doc.webkitFullscreenElement)) {
      el.requestFullscreen?.().catch(() => {});
      el.webkitRequestFullscreen?.();
    } else {
      document.exitFullscreen?.().catch(() => {});
      doc.webkitExitFullscreen?.();
    }
  };

  // Restore hub scroll position smoothly when returning from any demo
  useEffect(() => {
    if (prevActiveDemoRef.current !== null && activeDemo === null) {
      const targetY = hubScrollYRef.current;
      requestAnimationFrame(() => {
        window.scrollTo(0, targetY);
      });
    }
    prevActiveDemoRef.current = activeDemo;
  }, [activeDemo]);

  // Sync Android hardware back / browser Back button cleanly to return from a demo to /demo hub
  useEffect(() => {
    const onPopState = () => {
      setIsSwitcherOpen(false);
      try {
        const params = new URLSearchParams(window.location.search);
        const q = params.get('game');
        if (isValidDemoId(q)) {
          setActiveDemo(q);
        } else {
          pushedHistoryRef.current = false;
          setActiveDemo(null);
        }
      } catch {
        pushedHistoryRef.current = false;
        setActiveDemo(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const openDemo = (id: Exclude<ActiveDemoId, null>) => {
    playPop();
    setIsSwitcherOpen(false);
    if (!activeDemo) {
      hubScrollYRef.current = window.scrollY;
      try {
        const url = new URL(window.location.href);
        stripStrayCatalogParams(url);
        url.searchParams.set('game', id);
        window.history.pushState({ demo: id }, '', url.pathname + url.search);
        pushedHistoryRef.current = true;
      } catch {}
    } else {
      try {
        const url = new URL(window.location.href);
        stripStrayCatalogParams(url);
        url.searchParams.set('game', id);
        window.history.replaceState({ demo: id }, '', url.pathname + url.search);
      } catch {}
    }
    setActiveDemo(id);
  };

  const exitDemo = () => {
    playPop();
    setIsSwitcherOpen(false);
    try {
      const url = new URL(window.location.href);
      stripStrayCatalogParams(url);
      if (pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        window.history.back();
        return;
      }
      if (url.searchParams.has('game') || window.location.search.includes('lab=')) {
        url.searchParams.delete('game');
        window.history.replaceState({}, '', url.pathname + (url.search ? url.search : ''));
      }
    } catch {}
    setActiveDemo(null);
  };

  const openSwitcher = () => {
    playPop();
    setIsSwitcherOpen(true);
  };

  const show3DSection = categoryFilter === 'all' || categoryFilter === '3d';
  const show2DSection = categoryFilter === 'all' || categoryFilter === '2d';
  const showClassroomSection = categoryFilter === 'all' || categoryFilter === 'classroom';
  const isClassroomExpanded = categoryFilter === 'classroom' || showAllClassroom;

  // Render active native mobile demo or landscape auto-fit classroom game
  if (activeDemo) {
    const renderActiveDemo = () => {
      switch (activeDemo) {
        // --- Native Mobile-First Demos ---
        case 'suzuka_demo':
          return <MobileSuzukaDemo onExit={exitDemo} onOpenSwitcher={openSwitcher} />;
        case 'tamaire_demo':
          return <MobileTamaireDemo onExit={exitDemo} onOpenSwitcher={openSwitcher} />;
        case 'parfait_demo':
          return (
            <ParfaitPizzaStudentContainer
              demoMode={true}
              onOpenDemoSwitcher={openSwitcher}
              onLeave={exitDemo}
            />
          );
        case 'asset_catalog_demo':
          return (
            <AssetCatalog3D
              demoMode={true}
              onOpenDemoSwitcher={openSwitcher}
              onExit={exitDemo}
            />
          );
        case 'town_demo':
          return <MobileTownNavigatorDemo onExit={exitDemo} onOpenSwitcher={openSwitcher} />;
        case 'gacha_demo':
          return <MobileGachaShopDemo onExit={exitDemo} onOpenSwitcher={openSwitcher} />;
        case 'pixel_demo':
          return <MobilePixelRevealDemo onExit={exitDemo} onOpenSwitcher={openSwitcher} />;
        case 'missing_demo':
          return <MobileWhatsMissingDemo onExit={exitDemo} onOpenSwitcher={openSwitcher} />;
        case 'concentration_demo':
          return <MobileConcentrationDemo onExit={exitDemo} onOpenSwitcher={openSwitcher} />;
        case 'clock_demo':
          return <MobileClockMasterDemo onExit={exitDemo} onOpenSwitcher={openSwitcher} />;

        // --- Universal Landscape Auto-Fit Classroom Games ---
        case 'anticipation_solo':
          return (
            <LandscapeAutoFitStage title="Anticipation Sketch & Board" onExit={exitDemo} onOpenSwitcher={openSwitcher}>
              <AnticipationSoloContainer onExit={exitDemo} />
            </LandscapeAutoFitStage>
          );
        case 'dream_town':
          return (
            <LandscapeAutoFitStage title="Dream Town Architects (3D)" onExit={exitDemo} onOpenSwitcher={openSwitcher}>
              <DreamTownContainer onExit={exitDemo} />
            </LandscapeAutoFitStage>
          );
        case 'typhoon':
          return (
            <LandscapeAutoFitStage title="Typhoon Team Battle" onExit={exitDemo} onOpenSwitcher={openSwitcher}>
              <div className="w-full h-full bg-slate-950 p-3 flex flex-col">
                <TyphoonGame onExit={exitDemo} />
              </div>
            </LandscapeAutoFitStage>
          );
        case 'speed_flash':
          return (
            <LandscapeAutoFitStage title="Speed Flashcard Race" onExit={exitDemo} onOpenSwitcher={openSwitcher}>
              <div className="w-full h-full bg-slate-50 dark:bg-slate-950 p-3 flex flex-col">
                <SpeedFlashGame onExit={exitDemo} />
              </div>
            </LandscapeAutoFitStage>
          );
        case 'three_hints':
          return (
            <LandscapeAutoFitStage title="Three-Hint Master" onExit={exitDemo} onOpenSwitcher={openSwitcher}>
              <div className="w-full h-full bg-slate-50 dark:bg-slate-950 p-3 flex flex-col">
                <ThreeHintsGame onExit={exitDemo} />
              </div>
            </LandscapeAutoFitStage>
          );
        case 'mystery_pencil_case':
          return (
            <LandscapeAutoFitStage title="Mystery Pencil Case" onExit={exitDemo} onOpenSwitcher={openSwitcher}>
              <div className="w-full h-full bg-slate-50 dark:bg-slate-950 p-3 flex flex-col">
                <MysteryPencilCaseGame onExit={exitDemo} />
              </div>
            </LandscapeAutoFitStage>
          );
        case 'eigo_step':
          return (
            <LandscapeAutoFitStage title="Eigo Step" onExit={exitDemo} onOpenSwitcher={openSwitcher}>
              <div className="w-full h-full bg-slate-50 dark:bg-slate-950 p-3 flex flex-col">
                <EigoStepGame onExit={exitDemo} />
              </div>
            </LandscapeAutoFitStage>
          );
        case 'katakana_breaker':
          return (
            <LandscapeAutoFitStage title="Katakana Breaker Chant" onExit={exitDemo} onOpenSwitcher={openSwitcher}>
              <div className="w-full h-full bg-slate-50 dark:bg-slate-950 p-3 flex flex-col">
                <KatakanaBreakerGame onExit={exitDemo} />
              </div>
            </LandscapeAutoFitStage>
          );
        case 'timebomb':
          return (
            <LandscapeAutoFitStage title="Hot Potato & Pop Relay" onExit={exitDemo} onOpenSwitcher={openSwitcher}>
              <div className="w-full h-full bg-slate-50 dark:bg-slate-950 p-3 flex flex-col">
                <TimebombGame onExit={exitDemo} />
              </div>
            </LandscapeAutoFitStage>
          );
        case 'criss_cross':
          return (
            <LandscapeAutoFitStage title="Criss-Cross Q&A" onExit={exitDemo} onOpenSwitcher={openSwitcher}>
              <div className="w-full h-full bg-slate-50 dark:bg-slate-950 p-3 flex flex-col">
                <CrissCrossGame onExit={exitDemo} />
              </div>
            </LandscapeAutoFitStage>
          );
        case 'challenge_60s':
          return (
            <LandscapeAutoFitStage title="60-Second Class Sprint" onExit={exitDemo} onOpenSwitcher={openSwitcher}>
              <div className="w-full h-full bg-slate-50 dark:bg-slate-950 p-3 flex flex-col">
                <Challenge60sGame onExit={exitDemo} />
              </div>
            </LandscapeAutoFitStage>
          );
        case 'keyword_game':
          return (
            <LandscapeAutoFitStage title="Keyword Grab Game" onExit={exitDemo} onOpenSwitcher={openSwitcher}>
              <div className="w-full h-full bg-slate-50 dark:bg-slate-950 p-3 flex flex-col">
                <KeywordGame onExit={exitDemo} />
              </div>
            </LandscapeAutoFitStage>
          );
        case 'live_bingo':
          return (
            <LandscapeAutoFitStage title="Live Classroom Bingo" onExit={exitDemo} onOpenSwitcher={openSwitcher}>
              <div className="w-full h-full bg-slate-50 dark:bg-slate-950 p-3 flex flex-col">
                <LiveBingoGame onExit={exitDemo} />
              </div>
            </LandscapeAutoFitStage>
          );
        case 'monster_maker':
          return (
            <LandscapeAutoFitStage title="Monster Lab" onExit={exitDemo} onOpenSwitcher={openSwitcher}>
              <div className="w-full h-full bg-slate-50 dark:bg-slate-950 p-3 flex flex-col">
                <MonsterMakerGame onExit={exitDemo} />
              </div>
            </LandscapeAutoFitStage>
          );
        case 'alphabet_studio':
          return (
            <LandscapeAutoFitStage title="Alphabet Comparison Studio" onExit={exitDemo} onOpenSwitcher={openSwitcher}>
              <AlphabetComparisonStudio onExit={exitDemo} />
            </LandscapeAutoFitStage>
          );
        case 'picture_dictionary':
          return (
            <div className="fixed inset-0 z-50 w-screen h-[100dvh] bg-slate-50 dark:bg-slate-950 flex flex-col overflow-hidden">
              <header className="min-h-12 py-1.5 demo-safe-header bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={exitDemo}
                    className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-black text-slate-800 dark:text-slate-100 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <ArrowLeft size={14} />
                    <span>{t('Demos', '戻る')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={openSwitcher}
                    aria-label={t('Switch Demo', 'デモ切替')}
                    className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-950 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer active:scale-95"
                  >
                    <LayoutGrid size={14} />
                  </button>
                </div>
                <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
                  📖 {t('MEXT Picture Dictionary', 'ピクチャー辞書')}
                </span>
                <div className="w-8 shrink-0" />
              </header>
              <div className="flex-1 min-h-0 overflow-y-auto demo-safe-bottom">
                <PictureDictionaryBrowser />
              </div>
            </div>
          );
        default:
          return null;
      }
    };

    return (
      <>
        <Suspense fallback={<DemoLoadingFallback />}>{renderActiveDemo()}</Suspense>
        <DemoQuickSwitcher
          isOpen={isSwitcherOpen}
          activeDemo={activeDemo}
          onClose={() => setIsSwitcherOpen(false)}
          onSelectDemo={openDemo}
          onReturnHub={exitDemo}
        />
      </>
    );
  }

  return (
    <div className="min-h-[100dvh] w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col">
      {/* Zero-Shift Sticky Mobile Header */}
      <header className="sticky top-0 z-30 min-h-14 py-2 sm:px-5 demo-safe-header bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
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
            onClick={toggleFullscreen}
            aria-label={t('Toggle Fullscreen', '全画面切替')}
            className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer active:scale-95"
          >
            {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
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

      <main className="flex-1 w-full max-w-5xl mx-auto px-3.5 sm:px-5 py-3 sm:py-4 space-y-4 sm:space-y-5 pb-10 demo-safe-bottom">
        {/* Hero Portfolio Banner + Interactive PM Case Study Trigger */}
        <section className="rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-3.5 sm:p-5 border border-indigo-500/30 shadow-xl space-y-2.5 sm:space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-500/25 border border-indigo-400/30 text-[10px] font-black uppercase tracking-wider text-indigo-200">
                <Sparkles size={11} />
                <span>{t('Solo PM & Full-Stack Showcase', '企画・PM・開発一貫プロダクト')}</span>
              </div>
              <h2 className="text-base sm:text-2xl font-black tracking-tight leading-snug">
                {t(
                  'Bilingual 3D Classroom Platform for Japanese Elementary Schools',
                  '日本の小学校向け 3Dバイリンガル英語授業プラットフォーム'
                )}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-300 leading-relaxed">
                {t(
                  'Tap any card below to play live on your phone — zero login, zero classroom Wi-Fi needed.',
                  '下のカードをタップするだけですぐ体験できます（ログイン・初期設定不要）。'
                )}
              </p>
            </div>
          </div>

          {/* KPI Strip + Case Study CTA */}
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 items-stretch">
            <div className="rounded-2xl bg-white/8 border border-white/10 p-1.5 sm:p-2 text-center">
              <div className="text-sm sm:text-base font-black text-amber-300 tabular-nums">25+</div>
              <div className="text-[10px] font-bold text-slate-300">{t('Activities', 'アプリ数')}</div>
            </div>
            <div className="rounded-2xl bg-white/8 border border-white/10 p-1.5 sm:p-2 text-center">
              <div className="text-sm sm:text-base font-black text-emerald-300 tabular-nums">
                {(allWords.length > 0 ? allWords.length : 1111).toLocaleString()}
              </div>
              <div className="text-[10px] font-bold text-slate-300">{t('MEXT Cards', '教材カード')}</div>
            </div>
            <div className="rounded-2xl bg-white/8 border border-white/10 p-1.5 sm:p-2 text-center">
              <div className="text-sm sm:text-base font-black text-sky-300 tabular-nums">40</div>
              <div className="text-[10px] font-bold text-slate-300">{t('iPad Sync', 'iPad連動')}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                playPop();
                setIsCaseStudyOpen(true);
              }}
              className="col-span-3 sm:col-span-2 rounded-2xl bg-gradient-to-r from-indigo-500 to-cyan-500 hover:brightness-110 text-white px-3 py-2 sm:py-2.5 text-xs font-black flex items-center justify-center gap-1.5 shadow-lg cursor-pointer active:scale-95 transition-all"
            >
              <Info size={15} />
              <span>{t('Architecture & PM Case Study', '技術設計 & PMケーススタディ')}</span>
            </button>
          </div>
        </section>

        {/* Compact Category Filter Pills + Grade Deck Selector */}
        <section className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full">
            {(
              [
                { id: 'all', label: t('All', 'すべて') },
                { id: '3d', label: t(`3D (${FEATURED_3D_DEMOS.length})`, `3D (${FEATURED_3D_DEMOS.length})`) },
                { id: '2d', label: t(`2D (${FEATURED_2D_DEMOS.length})`, `2D (${FEATURED_2D_DEMOS.length})`) },
                {
                  id: 'classroom',
                  label: t(`Classroom (${FALLBACK_ACTIVITIES.length})`, `授業 (${FALLBACK_ACTIVITIES.length})`),
                },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  playPop();
                  setCategoryFilter(cat.id);
                  if (cat.id === 'classroom') setShowAllClassroom(true);
                }}
                className={`h-8 px-2.5 rounded-xl text-[11px] font-black whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  categoryFilter === cat.id
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 shadow-xs'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800 shrink-0">
            {DEMO_GRADES.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  playPop();
                  setActiveGrade(g.id);
                }}
                className={`px-2 py-1 rounded-lg text-[11px] font-black transition-all cursor-pointer ${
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
        {show3DSection && (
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
        )}

        {/* Section 2: Fast 2D Classroom Classics (Portrait-Native) */}
        {show2DSection && (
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
        )}

        {/* Section 3: Universal Landscape Auto-Fit Library (All Other Built Games) */}
        {showClassroomSection && (
          <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
            <button
              type="button"
              onClick={() => {
                playPop();
                if (categoryFilter === 'classroom') return;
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
              {categoryFilter !== 'classroom' && (
                <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                  {isClassroomExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </div>
              )}
            </button>

            {isClassroomExpanded && (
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
        )}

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
