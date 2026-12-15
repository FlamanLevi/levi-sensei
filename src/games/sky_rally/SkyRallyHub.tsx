import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  HelpCircle,
  Plane,
  Settings,
  Sparkles,
  Users,
  Wind,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useClassroom } from '@/context/ClassroomContext';
import { useVocabulary } from '@/context/VocabularyContext';
import { KART_THEMES, type KartThemeId } from '../suzuka_grand_prix/kartPresets';
import { SkyRallySolo } from './SkyRallySolo';
import { SkyRallyHostContainer } from './SkyRallyHostContainer';
import { SkyRallySettingsModal } from './SkyRallySettingsModal';
import { SkyRallyInstructionsModal } from './SkyRallyInstructionsModal';
import {
  DEFAULT_SKY_SETTINGS,
  type SkyAircraftType,
  type SkyGameSettings,
} from './engine/types';

type ActiveSkyView = 'HUB' | 'SOLO' | 'HOST_MULTIPLAYER';

export interface SkyRallyHubProps {
  onExit: () => void;
}

const FEATURED_LIVERIES: KartThemeId[] = [
  'RED_COMET',
  'BLUE_LIGHTNING',
  'SAKURA_BREEZE',
  'FOREST_MACH',
  'THUNDER_BEE',
  'CYBER_NEON',
  'GOLD_CHAMPION',
  'COSMIC_GALAXY',
];

export const SkyRallyHub: React.FC<SkyRallyHubProps> = ({ onExit }) => {
  const { language } = useLanguage();
  const isJa = language === 'ja';
  const { activeGrade: selectedGrade, activeUnit: selectedUnit } = useClassroom();
  const { filteredWords } = useVocabulary();

  const [view, setView] = useState<ActiveSkyView>('HUB');
  const [settings, setSettings] = useState<SkyGameSettings>(DEFAULT_SKY_SETTINGS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [instructionsOpen, setInstructionsOpen] = useState(false);

  const [aircraftType, setAircraftType] = useState<SkyAircraftType>(() => {
    const saved = localStorage.getItem('skyRallyAircraftType');
    return saved === 'PROP' || saved === 'PAPER' ? saved : 'JET';
  });

  const [themeId, setThemeId] = useState<KartThemeId>(() => {
    const saved = localStorage.getItem('suzukaKartTheme') as KartThemeId | null;
    return saved && KART_THEMES[saved] ? saved : 'RED_COMET';
  });

  const handleSelectAircraft = (type: SkyAircraftType) => {
    setAircraftType(type);
    localStorage.setItem('skyRallyAircraftType', type);
  };

  const handleSelectLivery = (id: KartThemeId) => {
    setThemeId(id);
    localStorage.setItem('suzukaKartTheme', id);
  };

  const launchSolo = (flightMode: 'CORRIDOR' | 'ALL_RANGE') => {
    setSettings((prev) => ({ ...prev, flightMode }));
    setView('SOLO');
  };

  if (view === 'SOLO') {
    return (
      <SkyRallySolo
        initialSettings={settings}
        aircraftType={aircraftType}
        themeId={themeId}
        onBackToHub={() => setView('HUB')}
      />
    );
  }

  if (view === 'HOST_MULTIPLAYER') {
    return (
      <SkyRallyHostContainer
        initialSettings={settings}
        onExit={() => setView('HUB')}
      />
    );
  }

  const aircraftChoices: Array<{ id: SkyAircraftType; emoji: string; en: string; ja: string }> = [
    { id: 'JET', emoji: '✈️', en: 'Sports Jet', ja: 'ジェット機' },
    { id: 'PROP', emoji: '🛩️', en: 'Prop Plane', ja: 'プロペラ機' },
    { id: 'PAPER', emoji: '📄', en: 'Paper Plane', ja: '紙ひこうき' },
  ];

  const activeTheme = KART_THEMES[themeId] || KART_THEMES.RED_COMET;

  return (
    <div className="h-[100dvh] w-full bg-gradient-to-br from-sky-50 via-indigo-50/50 to-emerald-50/40 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900 text-slate-900 dark:text-white flex flex-col overflow-hidden select-none">
      {/* Zero-Shift Bilingual Header */}
      <header className="px-4 sm:px-6 py-2.5 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={onExit}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition shrink-0"
            aria-label="Back to Portal"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white flex items-center justify-center shadow shrink-0">
            <Plane className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="font-black text-base sm:text-xl truncate">
              {isJa ? (
                <>
                  3D <ruby>大空<rt>おおぞら</rt></ruby>スカイラリー
                </>
              ) : (
                '3D Town Sky Rally'
              )}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-bold truncate">
              {isJa
                ? `${selectedGrade || 'ES'}・${selectedUnit || '全単元'} (${filteredWords.length}語) — 3Dの街の上空で英語フライト！`
                : `${selectedGrade || 'All Grades'} · ${selectedUnit || 'Active Deck'} (${filteredWords.length} words) — Corridor & 360° All-Range Flight`}
            </p>
          </div>
        </div>

        {/* Right Action Cluster */}
        <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
          {/* Quick Target Deck Toggle */}
          <div className="hidden sm:grid grid-cols-2 rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setSettings((s) => ({ ...s, contentSource: 'VOCAB_UNIT' }))}
              className={`px-2.5 py-1.5 rounded-lg font-black text-xs transition whitespace-nowrap ${
                settings.contentSource === 'VOCAB_UNIT'
                  ? 'bg-sky-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {isJa ? '単元カード' : 'Unit Vocab'}
            </button>
            <button
              type="button"
              onClick={() => setSettings((s) => ({ ...s, contentSource: 'TOWN_LANDMARKS' }))}
              className={`px-2.5 py-1.5 rounded-lg font-black text-xs transition whitespace-nowrap ${
                settings.contentSource === 'TOWN_LANDMARKS'
                  ? 'bg-emerald-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {isJa ? '3Dの街の建物' : 'Town Buildings'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setInstructionsOpen(true)}
            className="h-10 px-3 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-300/70 dark:border-amber-700 font-black text-xs flex items-center gap-1.5 transition hover:brightness-95"
          >
            <HelpCircle className="w-4 h-4" />
            <span className="hidden md:inline">{isJa ? '遊び方' : 'How to Play'}</span>
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="h-10 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 font-black text-xs flex items-center gap-1.5 transition"
          >
            <Settings className="w-4 h-4" />
            <span className="hidden md:inline">{isJa ? '設定' : 'Settings'}</span>
          </button>
        </div>
      </header>

      {/* Landscape-First 12-Column Main Stage (fits 100dvh on iPads & 16:9 TVs) */}
      <main className="flex-1 p-3 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 overflow-y-auto items-stretch">
        {/* LEFT WING (4 cols): Hangar — Aircraft Silhouette & Livery Picker */}
        <section className="lg:col-span-4 rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-xl flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-black text-sm sm:text-base flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-sky-500" />
                {isJa ? (
                  <>
                    マイ<ruby>飛行機<rt>ひこうき</rt></ruby>ハンガー
                  </>
                ) : (
                  'My Aircraft Hangar'
                )}
              </h2>
              <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300">
                {activeTheme.emoji} {isJa ? activeTheme.nameJa : activeTheme.nameEn}
              </span>
            </div>

            {/* 3 Aircraft Silhouettes */}
            <div className="grid grid-cols-3 gap-2">
              {aircraftChoices.map((a) => {
                const active = aircraftType === a.id;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => handleSelectAircraft(a.id)}
                    className={`p-2.5 rounded-2xl border-2 flex flex-col items-center gap-1 transition ${
                      active
                        ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-500 shadow-md scale-[1.02]'
                        : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:border-sky-300'
                    }`}
                  >
                    <span className="text-2xl">{a.emoji}</span>
                    <span className="font-black text-[11px] sm:text-xs whitespace-nowrap">
                      {isJa ? a.ja : a.en}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Livery Swatches (reusing Suzuka KART_THEMES!) */}
            <div>
              <div className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                {isJa ? 'カラーリング (鈴鹿カート連動)' : 'Livery Paint (Synced with Kart Themes)'}
              </div>
              <div className="grid grid-cols-4 gap-2">
                {FEATURED_LIVERIES.map((id) => {
                  const t = KART_THEMES[id];
                  const active = themeId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleSelectLivery(id)}
                      className={`h-11 rounded-xl border-2 bg-gradient-to-br ${t.accentBg} flex items-center justify-center text-base transition ${
                        active
                          ? 'border-slate-900 dark:border-white ring-2 ring-sky-400 scale-105 shadow-md'
                          : 'border-white/40 opacity-85 hover:opacity-100'
                      }`}
                      title={isJa ? t.nameJa : t.nameEn}
                    >
                      <span>{t.emoji}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Quick Weather Bar */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'SUNNY', icon: '☀️', ja: 'はれ', en: 'Sunny' },
                  { id: 'SUNSET', icon: '🌇', ja: '夕方', en: 'Sunset' },
                  { id: 'NIGHT', icon: '🌙', ja: 'よる', en: 'Night' },
                  { id: 'SNOW', icon: '❄️', ja: 'ゆき', en: 'Snow' },
                ] as const
              ).map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => setSettings((s) => ({ ...s, weather: w.id }))}
                  className={`py-1.5 rounded-xl border font-black text-[11px] flex items-center justify-center gap-1 transition ${
                    settings.weather === w.id
                      ? 'bg-sky-600 text-white border-sky-400 shadow'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <span>{w.icon}</span>
                  <span>{isJa ? w.ja : w.en}</span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* RIGHT WING (8 cols): 3 Big Mode Launch Cards */}
        <section className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Card 1: Corridor Sky Rally (Star Fox On-Rails Highway) */}
          <button
            type="button"
            onClick={() => launchSolo('CORRIDOR')}
            className="group rounded-3xl bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-700 text-white p-5 sm:p-6 shadow-xl border-2 border-sky-300/60 text-left flex flex-col justify-between transition hover:scale-[1.01] active:scale-[0.99]"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-1 rounded-full bg-white/20 backdrop-blur font-black text-[11px]">
                  {isJa ? 'ひとり・入門おすすめ' : 'SOLO · ON-RAILS HIGHWAY'}
                </span>
                <Wind className="w-7 h-7 text-sky-200" />
              </div>
              <h3 className="text-2xl sm:text-3xl font-black leading-tight">
                {isJa ? (
                  <>
                    スカイハイウェイ<br />ラリー
                  </>
                ) : (
                  'Corridor Sky Rally'
                )}
              </h3>
              <p className="text-sm font-bold text-sky-100 leading-relaxed">
                {isJa
                  ? '3Dの街の大通りから富士山へ向かって一直線！前に並ぶリングから正解をくぐり抜けてブーストしよう。'
                  : 'Sweep down Grand Boulevard & past Mt. Fuji! Bank through the matching vocabulary ring ahead for turbo boosts.'}
              </p>
            </div>
            <div className="mt-4 inline-flex items-center gap-2 font-black text-sm bg-white text-sky-700 px-4 py-2.5 rounded-xl w-fit shadow group-hover:translate-x-1 transition">
              <span>{isJa ? 'テイクオフ！' : 'Take Off!'}</span>
              <ArrowRight className="w-4 h-4" />
            </div>
          </button>

          {/* Card 2: 360° All-Range Town Scramble (Star Fox Katina / Fortuna Arena!) */}
          <button
            type="button"
            onClick={() => launchSolo('ALL_RANGE')}
            className="group rounded-3xl bg-gradient-to-br from-emerald-500 via-teal-600 to-cyan-700 text-white p-5 sm:p-6 shadow-xl border-2 border-emerald-300/60 text-left flex flex-col justify-between transition hover:scale-[1.01] active:scale-[0.99]"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-1 rounded-full bg-white/20 backdrop-blur font-black text-[11px]">
                  {isJa ? '360° 自由フライト' : 'SOLO · 360° ALL-RANGE ARENA'}
                </span>
                <Compass className="w-7 h-7 text-emerald-200" />
              </div>
              <h3 className="text-2xl sm:text-3xl font-black leading-tight">
                {isJa ? (
                  <>
                    オールレンジ<br />争奪戦
                  </>
                ) : (
                  'All-Range Scramble'
                )}
              </h3>
              <p className="text-sm font-bold text-emerald-100 leading-relaxed">
                {isJa
                  ? '3Dの街の上空を360°自由に飛び回ろう！レーダーとUターンを使って、街中に現れる正解リングへ一番のり！'
                  : 'Roam freely in 360° airspace over the 3D Town! Use radar & 180° U-turns to scramble to the matching sky-beacon.'}
              </p>
            </div>
            <div className="mt-4 inline-flex items-center gap-2 font-black text-sm bg-white text-emerald-700 px-4 py-2.5 rounded-xl w-fit shadow group-hover:translate-x-1 transition">
              <span>{isJa ? 'オールレンジ出撃！' : 'Launch All-Range!'}</span>
              <ArrowRight className="w-4 h-4" />
            </div>
          </button>

          {/* Card 3 (Spans 2 cols): Live Class Multiplayer Host TV + 35 iPads! */}
          <button
            type="button"
            onClick={() => setView('HOST_MULTIPLAYER')}
            className="md:col-span-2 group rounded-3xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-600 text-white p-5 shadow-xl border-2 border-amber-200/80 text-left flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 transition hover:scale-[1.005] active:scale-[0.995]"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-950/30 font-black text-[11px]">
                <Users className="w-3.5 h-3.5" />
                <span>{isJa ? 'STREAM A + B · クラス全員ライブ対戦 (Firebase)' : 'STREAM A + B · LIVE CLASSROOM MULTIPLAYER'}</span>
              </div>
              <h3 className="text-xl sm:text-2xl font-black">
                {isJa ? (
                  <>
                    📺 クラスみんなで<ruby>大空<rt>おおぞら</rt></ruby>マルチプレイ（先生ホスト）
                  </>
                ) : (
                  '📺 Host Live Class Squadron (Front TV + Student iPads)'
                )}
              </h3>
              <p className="text-xs sm:text-sm font-bold text-amber-50">
                {isJa
                  ? '最大35台のiPadが3Dの街の上空で同時フライト！「1番のり＋4秒チャンス」や「各自マイターゲット」にも対応。'
                  : 'Fly together in real time across 35 iPads with 1-tap Class Auto-Join, TV Blimp Cam, and First-Strike Closing Windows!'}
              </p>
            </div>
            <div className="inline-flex items-center gap-2 font-black text-sm bg-slate-950 text-amber-300 px-5 py-3 rounded-2xl shrink-0 shadow-lg group-hover:translate-x-1 transition">
              <span>{isJa ? 'ルームを作成' : 'Host Live Room'}</span>
              <ArrowRight className="w-4 h-4" />
            </div>
          </button>
        </section>
      </main>

      <SkyRallySettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onChange={(partial) => setSettings((prev) => ({ ...prev, ...partial }))}
        lang={language}
      />

      <SkyRallyInstructionsModal
        isOpen={instructionsOpen}
        onClose={() => setInstructionsOpen(false)}
      />
    </div>
  );
};
