import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  HelpCircle,
  Lock,
  Plane,
  Settings,
  Sparkles,
  Users,
  Wind,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useClassroom } from '@/context/ClassroomContext';
import { useVocabulary } from '@/context/VocabularyContext';
import {
  ALL_REWARDS,
  STARTER_AIRCRAFT_ITEMS,
  isRewardOwned,
} from '@/services/rewardCatalog';
import {
  equipProfileItem,
  getSavedStudentProfile,
} from '@/services/studentProfile';
import { resolveExternalAircraftSpec } from '../asset_catalog/cc0AircraftManifest';
import { KART_THEMES, type KartThemeId } from '../suzuka_grand_prix/kartPresets';
import {
  CLOUD_COVER_LIST,
  PRECIPITATION_LIST,
  TIME_OF_DAY_LIST,
} from '../suzuka_grand_prix/trackThemes';
import { SkyRallySolo } from './SkyRallySolo';
import { SkyRallyHostContainer } from './SkyRallyHostContainer';
import { SkyRallySettingsModal } from './SkyRallySettingsModal';
import { SkyRallyInstructionsModal } from './SkyRallyInstructionsModal';
import { listTownBlueprints, type TownBlueprint } from '../town_navigator/townBlueprint';
import {
  DEFAULT_SKY_SETTINGS,
  coerceSkyWeatherChange,
  resolveSkyAtmosphereSettings,
  type SkyAircraftPaintMode,
  type SkyAircraftType,
  type SkyGameSettings,
} from './engine/types';

type ActiveSkyView = 'HUB' | 'SOLO' | 'HOST_MULTIPLAYER';
type HangarCategory = 'starter' | 'kenney_space' | 'civilian' | 'jets';

function isValidAircraftId(id: string | null | undefined): id is SkyAircraftType {
  if (!id) return false;
  if (id === 'JET' || id === 'PROP' || id === 'PAPER') return true;
  return Boolean(resolveExternalAircraftSpec(id));
}

export interface SkyRallyHubProps {
  onExit: () => void;
  initialBlueprint?: TownBlueprint | null;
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

export const SkyRallyHub: React.FC<SkyRallyHubProps> = ({ onExit, initialBlueprint = null }) => {
  const { language } = useLanguage();
  const isJa = language === 'ja';
  const { activeGrade: selectedGrade, activeUnit: selectedUnit } = useClassroom();
  const { filteredWords } = useVocabulary();

  const [savedBlueprints] = useState<TownBlueprint[]>(() => listTownBlueprints());
  const [selectedBlueprint, setSelectedBlueprint] = useState<TownBlueprint | null>(
    () => initialBlueprint ?? null
  );
  const [view, setView] = useState<ActiveSkyView>(() => (initialBlueprint ? 'SOLO' : 'HUB'));
  const [settings, setSettings] = useState<SkyGameSettings>(() =>
    initialBlueprint
      ? { ...DEFAULT_SKY_SETTINGS, flightMode: 'ALL_RANGE', contentSource: 'TOWN_LANDMARKS' }
      : DEFAULT_SKY_SETTINGS
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [instructionsOpen, setInstructionsOpen] = useState(false);
  const [launchingMode, setLaunchingMode] = useState<'CORRIDOR' | 'ALL_RANGE' | null>(null);
  const [studentProfile, setStudentProfile] = useState(() => getSavedStudentProfile());
  const isTeacherUnlocked = Boolean(
    studentProfile && studentProfile.attendanceNumber === 0 && !studentProfile.isGuest
  );

  const [aircraftType, setAircraftType] = useState<SkyAircraftType>(() => {
    const profileId = studentProfile?.equipped?.aircraftId;
    if (isValidAircraftId(profileId)) return profileId;
    const saved = localStorage.getItem('skyRallyAircraftType');
    if (isValidAircraftId(saved)) return saved;
    return 'JET';
  });

  const [aircraftPaintMode, setAircraftPaintMode] = useState<SkyAircraftPaintMode>(() => {
    return localStorage.getItem('skyRallyPaintMode') === 'clean' ? 'clean' : 'original';
  });

  const [hangarCategory, setHangarCategory] = useState<HangarCategory>(() => {
    if (aircraftType.startsWith('kenney_space:')) return 'kenney_space';
    if (aircraftType.startsWith('zuujis:')) {
      const reward = ALL_REWARDS.find(
        (r) => r.type === 'aircraft_body' && r.payload === aircraftType
      );
      return reward?.machineId === 'vip_sky_civilian' ? 'civilian' : 'jets';
    }
    return 'starter';
  });

  const [themeId, setThemeId] = useState<KartThemeId>(() => {
    const saved = localStorage.getItem('suzukaKartTheme') as KartThemeId | null;
    return saved && KART_THEMES[saved] ? saved : 'RED_COMET';
  });

  const handleSelectAircraft = (type: SkyAircraftType) => {
    setAircraftType(type);
    try {
      localStorage.setItem('skyRallyAircraftType', type);
    } catch {}
    if (studentProfile && !studentProfile.isGuest) {
      void equipProfileItem(
        studentProfile.schoolId,
        studentProfile.classId,
        studentProfile.attendanceNumber,
        'aircraftBody',
        type
      ).then((res) => {
        if (res.success && res.profile) {
          setStudentProfile(res.profile);
        }
      });
    }
  };

  const handleSelectPaintMode = (mode: SkyAircraftPaintMode) => {
    setAircraftPaintMode(mode);
    try {
      localStorage.setItem('skyRallyPaintMode', mode);
    } catch {}
  };

  const handleSelectLivery = (id: KartThemeId) => {
    setThemeId(id);
    localStorage.setItem('suzukaKartTheme', id);
  };

  const launchSolo = (flightMode: 'CORRIDOR' | 'ALL_RANGE') => {
    if (launchingMode) return;
    setLaunchingMode(flightMode);
    setSettings((prev) => ({ ...prev, flightMode }));
    setView('SOLO');
  };

  const hangarItemsByCategory = useMemo(() => {
    const allExternal = ALL_REWARDS.filter((r) => r.type === 'aircraft_body');
    return {
      starter: STARTER_AIRCRAFT_ITEMS,
      kenney_space: allExternal.filter((r) => r.machineId === 'vip_sky_kenney'),
      civilian: allExternal.filter((r) => r.machineId === 'vip_sky_civilian'),
      jets: allExternal.filter((r) => r.machineId === 'vip_sky_jets'),
    };
  }, []);

  if (view === 'SOLO') {
    return (
      <SkyRallySolo
        initialSettings={settings}
        aircraftType={aircraftType}
        aircraftPaintMode={aircraftPaintMode}
        themeId={themeId}
        customBlueprint={selectedBlueprint}
        onBackToHub={() => {
          setLaunchingMode(null);
          setView('HUB');
        }}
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

  const activeTheme = KART_THEMES[themeId] || KART_THEMES.RED_COMET;
  const visibleAircraftItems = hangarItemsByCategory[hangarCategory];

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
          {savedBlueprints.length > 0 && (
            <select
              value={selectedBlueprint?.id ?? ''}
              onChange={(e) => {
                const next = savedBlueprints.find((b) => b.id === e.target.value) ?? null;
                setSelectedBlueprint(next);
              }}
              className="h-10 max-w-[165px] px-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200 font-black text-xs cursor-pointer focus:outline-none"
              title={isJa ? '飛行する3Dタウンを選択' : 'Select 3D Town Map'}
            >
              <option value="">
                {isJa ? '🎲 ランダムな街' : '🎲 Random Town'}
              </option>
              {savedBlueprints.map((bp) => (
                <option key={bp.id} value={bp.id}>
                  🏙️ {bp.name}
                </option>
              ))}
            </select>
          )}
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

            {/* 4 Hangar Category Tabs */}
            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  { id: 'starter', en: 'Starter', ja: '初期' },
                  { id: 'kenney_space', en: 'Space', ja: '宇宙' },
                  { id: 'civilian', en: 'Classics', ja: '名機' },
                  { id: 'jets', en: 'Jets', ja: '戦闘機' },
                ] as const
              ).map((tab) => {
                const items = hangarItemsByCategory[tab.id];
                const ownedCount = items.filter(
                  (item) =>
                    tab.id === 'starter' ||
                    isTeacherUnlocked ||
                    (studentProfile ? isRewardOwned(studentProfile, item) : false)
                ).length;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setHangarCategory(tab.id)}
                    className={`h-8 rounded-xl text-[10px] sm:text-[11px] font-black transition whitespace-nowrap flex items-center justify-center gap-0.5 ${
                      hangarCategory === tab.id
                        ? 'bg-sky-600 text-white shadow'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <span>{isJa ? tab.ja : tab.en}</span>
                    <span className="opacity-75 text-[9px]">
                      {ownedCount}/{items.length}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Aircraft Grid (Owned selectable, Locked VIP-gated) */}
            <div className="grid grid-cols-3 gap-1.5 max-h-32 overflow-y-auto pr-0.5">
              {visibleAircraftItems.map((item) => {
                const id = item.payload as SkyAircraftType;
                const isOwned =
                  hangarCategory === 'starter' ||
                  isTeacherUnlocked ||
                  (studentProfile ? isRewardOwned(studentProfile, item) : false);
                const active = aircraftType === id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={!isOwned}
                    onClick={() => handleSelectAircraft(id)}
                    title={
                      isOwned
                        ? isJa
                          ? item.nameJa
                          : item.nameEn
                        : isJa
                        ? 'Lv.5 VIPショールームのスカイハンガーで解放！'
                        : 'Unlock in the Level 5 VIP Showroom Sky Hangar!'
                    }
                    className={`relative p-2 rounded-2xl border-2 flex flex-col items-center gap-0.5 transition ${
                      active
                        ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-500 shadow-md scale-[1.02]'
                        : isOwned
                        ? 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:border-sky-300 cursor-pointer'
                        : 'bg-slate-100/70 dark:bg-slate-900/50 border-dashed border-slate-300 dark:border-slate-700 opacity-65 cursor-not-allowed'
                    }`}
                  >
                    {!isOwned && (
                      <span className="absolute top-1 right-1 inline-flex items-center gap-0.5 px-1 py-0.2 rounded bg-amber-500/90 text-slate-950 text-[8px] font-black leading-tight">
                        <Lock className="w-2.5 h-2.5" />
                        VIP
                      </span>
                    )}
                    <span className="text-xl leading-none">{isOwned ? item.icon : '🔒'}</span>
                    <span className="font-black text-[10px] leading-tight text-center line-clamp-2">
                      {isJa ? item.nameJa : item.nameEn}
                    </span>
                  </button>
                );
              })}
            </div>

            {hangarCategory !== 'starter' && !isTeacherUnlocked && (
              <p className="text-[10px] font-bold text-amber-700 dark:text-amber-300 leading-snug">
                {isJa
                  ? '※ 未所持の機体は「マイショップ → Lv.5 VIPショールーム（スカイハンガー）」のガチャで解放できます。'
                  : 'Locked aircraft unlock in the Eigo Shop Level 5 VIP Showroom Sky Hangar.'}
              </p>
            )}

            {/* Livery Swatches + Factory / Livery Paint Mode Toggle */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                  {isJa ? 'カラーリング' : 'Livery Paint'}
                </div>
                <div className="grid grid-cols-2 rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleSelectPaintMode('original')}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-black whitespace-nowrap transition ${
                      aircraftPaintMode === 'original'
                        ? 'bg-sky-600 text-white shadow'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {isJa ? 'オリジナル' : 'Factory'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectPaintMode('clean')}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-black whitespace-nowrap transition ${
                      aircraftPaintMode === 'clean'
                        ? 'bg-sky-600 text-white shadow'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {isJa ? 'カスタム色' : 'Livery'}
                  </button>
                </div>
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
                      className={`h-9 rounded-xl border-2 bg-gradient-to-br ${t.accentBg} flex items-center justify-center text-base transition ${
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

          {/* Quick Atmosphere Bar: Time of Day (incl. Dawn→Night), Cloud Cover & Precipitation */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
            {(() => {
              const activeAtmo = resolveSkyAtmosphereSettings(settings);
              return (
                <>
                  {/* Time of Day */}
                  <div className="grid grid-cols-5 gap-1">
                    {TIME_OF_DAY_LIST.map((tod) => {
                      const active = activeAtmo.timeOfDay === tod.id;
                      return (
                        <button
                          key={tod.id}
                          type="button"
                          onClick={() => setSettings((s) => ({ ...s, timeOfDay: tod.id }))}
                          title={isJa ? tod.nameJa : tod.nameEn}
                          className={`py-1 px-0.5 rounded-lg border font-black text-[9px] sm:text-[10px] flex items-center justify-center gap-0.5 transition whitespace-nowrap ${
                            active
                              ? 'bg-indigo-600 text-white border-indigo-400 shadow'
                              : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <span>{tod.emoji}</span>
                          <span className="truncate">
                            {tod.id === 'LE_MANS_CYCLE'
                              ? isJa
                                ? '朝→夜'
                                : 'Cycle'
                              : isJa
                              ? tod.shortJa
                              : tod.shortEn}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Cloud Cover */}
                  <div className="grid grid-cols-3 gap-1">
                    {CLOUD_COVER_LIST.map((cc) => {
                      const active = activeAtmo.cloudCover === cc.id;
                      return (
                        <button
                          key={cc.id}
                          type="button"
                          onClick={() =>
                            setSettings((s) => ({
                              ...s,
                              ...coerceSkyWeatherChange(
                                {
                                  cloudCover: activeAtmo.cloudCover,
                                  precipitation: activeAtmo.precipitation,
                                },
                                { cloudCover: cc.id }
                              ),
                            }))
                          }
                          className={`py-1 px-1 rounded-lg border font-black text-[9px] sm:text-[10px] flex items-center justify-center gap-0.5 transition whitespace-nowrap ${
                            active
                              ? 'bg-sky-600 text-white border-sky-400 shadow'
                              : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <span>{cc.emoji}</span>
                          <span className="truncate">{isJa ? cc.shortJa : cc.shortEn}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Precipitation */}
                  <div className="grid grid-cols-5 gap-1">
                    {PRECIPITATION_LIST.map((pr) => {
                      const active = activeAtmo.precipitation === pr.id;
                      return (
                        <button
                          key={pr.id}
                          type="button"
                          onClick={() =>
                            setSettings((s) => ({
                              ...s,
                              ...coerceSkyWeatherChange(
                                {
                                  cloudCover: activeAtmo.cloudCover,
                                  precipitation: activeAtmo.precipitation,
                                },
                                { precipitation: pr.id }
                              ),
                            }))
                          }
                          title={isJa ? pr.shortJa : pr.shortEn}
                          className={`py-1 px-0.5 rounded-lg border font-black text-[9px] sm:text-[10px] flex items-center justify-center gap-0.5 transition whitespace-nowrap ${
                            active
                              ? 'bg-cyan-600 text-white border-cyan-400 shadow'
                              : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <span>{pr.emoji}</span>
                          <span className="truncate">
                            {pr.id === 'NONE'
                              ? isJa
                                ? 'なし'
                                : 'Dry'
                              : pr.id === 'LIGHT_RAIN'
                              ? isJa
                                ? '小雨'
                                : 'L.Rain'
                              : pr.id === 'HEAVY_RAIN'
                              ? isJa
                                ? '大雨'
                                : 'H.Rain'
                              : pr.id === 'LIGHT_SNOW'
                              ? isJa
                                ? '小雪'
                                : 'L.Snow'
                              : isJa
                              ? '吹雪'
                              : 'Blizz.'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              );
            })()}
          </div>
        </section>

        {/* RIGHT WING (8 cols): 3 Big Mode Launch Cards */}
        <section className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Card 1: Corridor Sky Rally (Star Fox On-Rails Highway) */}
          <button
            type="button"
            disabled={launchingMode !== null}
            onClick={() => launchSolo('CORRIDOR')}
            className="group rounded-3xl bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-700 text-white p-5 sm:p-6 shadow-xl border-2 border-sky-300/60 text-left flex flex-col justify-between transition hover:scale-[1.01] active:scale-[0.99] disabled:opacity-75 disabled:cursor-wait"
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
              <span>
                {launchingMode === 'CORRIDOR'
                  ? isJa
                    ? '出撃準備中…'
                    : 'Taking Off…'
                  : isJa
                  ? 'テイクオフ！'
                  : 'Take Off!'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </div>
          </button>

          {/* Card 2: 360° All-Range Town Scramble (Star Fox Katina / Fortuna Arena!) */}
          <button
            type="button"
            disabled={launchingMode !== null}
            onClick={() => launchSolo('ALL_RANGE')}
            className="group rounded-3xl bg-gradient-to-br from-emerald-500 via-teal-600 to-cyan-700 text-white p-5 sm:p-6 shadow-xl border-2 border-emerald-300/60 text-left flex flex-col justify-between transition hover:scale-[1.01] active:scale-[0.99] disabled:opacity-75 disabled:cursor-wait"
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
              <span>
                {launchingMode === 'ALL_RANGE'
                  ? isJa
                    ? '出撃準備中…'
                    : 'Taking Off…'
                  : isJa
                  ? 'オールレンジ出撃！'
                  : 'Launch All-Range!'}
              </span>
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
