import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Crown,
  Dices,
  HelpCircle,
  Keyboard,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Users,
  Volume2,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useClassroom } from '@/context/ClassroomContext';
import { useVocabulary } from '@/context/VocabularyContext';
import { useAudio } from '@/context/AudioContext';
import { resolveCardImage } from '@/utils/cardUtils';
import { getSavedStudentProfile } from '@/services/studentProfile';
import { soundEffects } from '@/services/soundEffects';
import { SCHOOL_CONFIGS } from '@/types/roster';
import { AvatarPreview3D } from './AvatarPreview3D';
import { TypingRaceStage } from './TypingRaceStage';
import { TypingScorebookModal, type ScorebookTab } from './TypingScorebookModal';
import { TypingRaceInstructionsModal } from './TypingRaceInstructionsModal';

const TypingBombContainer = React.lazy(() =>
  import('./bomb/TypingBombContainer').then((m) => ({ default: m.TypingBombContainer }))
);
const SpellQuestContainer = React.lazy(() =>
  import('./spell_quest/SpellQuestContainer').then((m) => ({ default: m.SpellQuestContainer }))
);
import { formatStageLabel } from './spell_quest/spellQuestEngine';
import {
  buildTypingDeck,
  formatRaceTime,
  makeBucketKey,
} from './typingEngine';
import {
  getBucketBest,
  getTodayBucketBest,
  loadLocalRunnerAppearance,
  loadLocalTypingStats,
  saveRunnerAppearance,
  saveTypingRunResult,
  syncRunnerAppearanceWithCloud,
  syncTypingStatsWithCloud,
  type SaveTypingResultResponse,
} from './typingStorage';
import {
  TYPING_MAX_PLAYERS,
  useTypingRaceRoom,
} from './useTypingRaceRoom';
import {
  ACCENT_SWATCHES,
  DEFAULT_TYPING_SETTINGS,
  HAIR_SWATCHES,
  SHIRT_SWATCHES,
  SHOE_SWATCHES,
  SHORTS_SWATCHES,
  TYPING_COURSES,
  TYPING_VEHICLES,
  getVehicleById,
  randomizeRunnerAppearance,
  type TypingCourse,
  type TypingDifficulty,
  type TypingPrompt,
  type TypingQuestionCount,
  type TypingRaceRunResult,
  type TypingRacerVehicleId,
  type TypingRunnerAppearance,
  type TypingSettings,
  type TypingStudentStats,
} from './types';

type HubView =
  | 'HUB'
  | 'MULTI_SELECT'
  | 'LOBBY'
  | 'RACING_SOLO'
  | 'RACING_MULTI'
  | 'RESULTS'
  | 'BOMB_SOLO'
  | 'BOMB_MULTI'
  | 'SPELL_QUEST';
type CustomizerPart = 'HAIR' | 'SHIRT' | 'SHORTS' | 'SHOES' | 'GEAR';

const SETTINGS_STORAGE_KEY = 'levi_typing_race_settings_v1';
const VEHICLE_STORAGE_KEY = 'levi_typing_race_vehicle_v1';

function loadSavedSettings(): TypingSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_TYPING_SETTINGS;
    return { ...DEFAULT_TYPING_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_TYPING_SETTINGS;
  }
}

export interface TypingRaceHubProps {
  onExit: () => void;
}

export const TypingRaceHub: React.FC<TypingRaceHubProps> = ({ onExit }) => {
  const { language } = useLanguage();
  const isJa = language === 'ja';
  const { activeGrade, activeUnit, activeSchool, activeClassId } = useClassroom();
  const { filteredWords, gradeWords } = useVocabulary();
  const { playPop, playWordAudio, isMuted } = useAudio();

  const profile = useMemo(() => getSavedStudentProfile(), []);

  const [view, setView] = useState<HubView>(() => {
    try {
      const hint = sessionStorage.getItem('typingRaceInitialTab');
      if (hint === 'MULTIPLAYER') {
        sessionStorage.removeItem('typingRaceInitialTab');
        return 'MULTI_SELECT';
      }
    } catch {}
    return 'HUB';
  });

  const [settings, setSettings] = useState<TypingSettings>(() => loadSavedSettings());
  const [vehicle, setVehicle] = useState<TypingRacerVehicleId>(() => {
    try {
      const saved = localStorage.getItem(VEHICLE_STORAGE_KEY) as TypingRacerVehicleId | null;
      if (saved && TYPING_VEHICLES.some((v) => v.id === saved)) return saved;
    } catch {}
    return 'KART';
  });
  const [appearance, setAppearance] = useState<TypingRunnerAppearance>(() => loadLocalRunnerAppearance());
  const [customizerPart, setCustomizerPart] = useState<CustomizerPart>('SHIRT');

  const [guestNickname, setGuestNickname] = useState<string>(() => {
    if (profile?.nickname) return profile.nickname;
    try {
      return localStorage.getItem('levi_typing_race_nick_v1') || '';
    } catch {
      return '';
    }
  });

  const [joinCode, setJoinCode] = useState('');
  const [stats, setStats] = useState<TypingStudentStats>(() => loadLocalTypingStats());
  const [activePrompts, setActivePrompts] = useState<TypingPrompt[]>([]);
  const [lastResult, setLastResult] = useState<TypingRaceRunResult | null>(null);
  const [lastSavedMeta, setLastSavedMeta] = useState<SaveTypingResultResponse | null>(null);
  const [lastRaceMode, setLastRaceMode] = useState<'SOLO' | 'MULTIPLAYER'>('SOLO');

  const [scorebookOpen, setScorebookOpen] = useState(false);
  const [scorebookTab, setScorebookTab] = useState<ScorebookTab>('CALENDAR');
  const [instructionsOpen, setInstructionsOpen] = useState(false);

  const mpRoom = useTypingRaceRoom();

  const myNickname = (guestNickname.trim() || profile?.nickname || (isJa ? 'レーサー' : 'Racer')).slice(0, 12);
  const myAvatar = profile?.avatar || '🐼';
  const schoolShortName = useMemo(() => {
    const sId = (profile && !profile.isGuest ? profile.schoolId : activeSchool) || 'futakotamagawa';
    return `${SCHOOL_CONFIGS[sId]?.shortKanji || '二子玉'}小`;
  }, [profile, activeSchool]);

  // Sync typing stats & 3D runner appearance from RTDB on mount (real student seats only)
  useEffect(() => {
    let active = true;
    syncTypingStatsWithCloud(profile).then((merged) => {
      if (active) setStats(merged);
    });
    syncRunnerAppearanceWithCloud(profile).then((cloudApp) => {
      if (active) setAppearance(cloudApp);
    });
    return () => {
      active = false;
    };
  }, [profile]);

  const handleUpdateAppearance = useCallback(
    (patch: Partial<TypingRunnerAppearance>) => {
      setAppearance((prev) => {
        const next = { ...prev, ...patch };
        saveRunnerAppearance(next, profile).catch(() => {});
        if (mpRoom.roomCode) {
          mpRoom.updateMyAppearance(next).catch(() => {});
        }
        return next;
      });
    },
    [profile, mpRoom]
  );

  // Persist settings & vehicle preferences
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {}
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(VEHICLE_STORAGE_KEY, vehicle);
    } catch {}
  }, [vehicle]);

  const buildDeckForCurrentSettings = useCallback(
    (override?: { course?: TypingCourse; difficulty?: TypingDifficulty; count?: TypingQuestionCount }) => {
      const vocabPool = filteredWords.length >= 3 ? filteredWords : gradeWords;
      return buildTypingDeck({
        course: override?.course ?? settings.course,
        difficulty: override?.difficulty ?? settings.difficulty,
        count: override?.count ?? settings.count,
        vocabItems: vocabPool,
        grade: activeGrade,
        resolveImage: (w) => resolveCardImage(w, 'picture_only', activeGrade),
      });
    },
    [filteredWords, gradeWords, settings.course, settings.difficulty, settings.count, activeGrade]
  );

  // Sync view transitions with multiplayer room status
  useEffect(() => {
    if (!mpRoom.room) return;
    if (mpRoom.room.status === 'RACING' && view === 'LOBBY') {
      setActivePrompts(mpRoom.room.prompts || []);
      setLastRaceMode('MULTIPLAYER');
      setView('RACING_MULTI');
    } else if (mpRoom.room.status === 'LOBBY' && view === 'RESULTS' && lastRaceMode === 'MULTIPLAYER') {
      setView('LOBBY');
    } else if (mpRoom.room.status === 'GAME_OVER' && view === 'RACING_MULTI') {
      setView('RESULTS');
    }
  }, [mpRoom.room, view, lastRaceMode]);

  const openScorebook = (tab: ScorebookTab) => {
    playPop();
    setScorebookTab(tab);
    setScorebookOpen(true);
  };

  const handleSelectVehicle = (id: TypingRacerVehicleId) => {
    playPop();
    setVehicle(id);
    if (mpRoom.roomCode) {
      mpRoom.updateMyVehicle(id).catch(() => {});
    }
  };

  const handleStartSolo = () => {
    playPop();
    const deck = buildDeckForCurrentSettings();
    setActivePrompts(deck);
    setLastResult(null);
    setLastSavedMeta(null);
    setLastRaceMode('SOLO');
    setView('RACING_SOLO');
  };

  const handleHostMultiRoom = async () => {
    playPop();
    try {
      if (guestNickname.trim()) localStorage.setItem('levi_typing_race_nick_v1', guestNickname.trim());
    } catch {}
    const deck = buildDeckForCurrentSettings();
    const code = await mpRoom.createRoom({
      config: {
        course: settings.course,
        difficulty: settings.difficulty,
        count: settings.count,
      },
      prompts: deck,
      nickname: myNickname,
      avatar: myAvatar,
      vehicle,
      schoolId: profile && !profile.isGuest ? profile.schoolId : activeSchool,
      classId: profile && !profile.isGuest ? profile.classId : activeClassId,
    });
    if (code) {
      setView('LOBBY');
    }
  };

  const handleJoinMultiRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    playPop();
    try {
      if (guestNickname.trim()) localStorage.setItem('levi_typing_race_nick_v1', guestNickname.trim());
    } catch {}
    const ok = await mpRoom.joinRoom({
      code: joinCode,
      nickname: myNickname,
      avatar: myAvatar,
      vehicle,
    });
    if (ok) {
      setView('LOBBY');
    }
  };

  const handleRaceFinish = useCallback(
    async (result: TypingRaceRunResult) => {
      setLastResult(result);
      const saved = await saveTypingRunResult(result, profile);
      setStats(saved.updatedStats);
      setLastSavedMeta(saved);

      if (saved.isNewAllTimeBest || result.accuracy >= 95) {
        if (!isMuted) soundEffects.playFanfare();
        try {
          confetti({ particleCount: 70, spread: 70, origin: { y: 0.65 } });
        } catch {}
      }

      if (result.mode === 'SOLO') {
        setView('RESULTS');
      }
    },
    [profile, isMuted]
  );

  const handleLeaveMultiplayer = async () => {
    playPop();
    await mpRoom.leaveRoom();
    setView('HUB');
  };

  const handleRematch = async () => {
    playPop();
    if (lastRaceMode === 'MULTIPLAYER' && mpRoom.roomCode) {
      if (mpRoom.isHost) {
        const cfg = mpRoom.room?.config;
        const deck = buildDeckForCurrentSettings(cfg);
        await mpRoom.rematchRace(deck, cfg);
      }
      setView('LOBBY');
    } else {
      handleStartSolo();
    }
  };

  const bucketKey = useMemo(
    () => makeBucketKey(settings.course, settings.difficulty, settings.count),
    [settings.course, settings.difficulty, settings.count]
  );
  const currentBest = getBucketBest(stats, bucketKey);
  const todayBestMs = getTodayBucketBest(stats, bucketKey);

  const translateRoomError = (code: string | null): string => {
    if (!code) return '';
    switch (code) {
      case 'INVALID_CODE': return isJa ? '4けたの番号を入れてね。' : 'Please enter a 4-digit room code.';
      case 'ROOM_NOT_FOUND': return isJa ? 'その部屋が見つかりませんでした。' : 'Room not found. Check the code!';
      case 'ROOM_CLOSED': return isJa ? 'この部屋はもう終了しています。' : 'This room has closed.';
      case 'ROOM_FULL': return isJa ? 'すでに4人あつまっています。新しく作ってね！' : 'Room is full (max 4 players).';
      case 'ALREADY_STARTED': return isJa ? 'レースはもうスタートしています。' : 'Race has already started.';
      default: return isJa ? 'つなげませんでした。もう一度ためしてね。' : 'Could not connect. Please try again.';
    }
  };

  // =========================================================================
  // Spell Quest (Adaptive Fading-Hint Mastery, Lazy-loaded)
  // =========================================================================
  if (view === 'SPELL_QUEST') {
    const vocabPool = filteredWords.length >= 3 ? filteredWords : gradeWords;
    return (
      <Suspense
        fallback={
          <div className="h-[100dvh] w-full bg-emerald-950 text-white flex flex-col items-center justify-center gap-3">
            <span className="text-5xl animate-bounce">🎓</span>
            <p className="font-black text-sm text-emerald-100">
              {isJa ? 'スペルクエストを読み込み中…' : 'Loading Spell Quest…'}
            </p>
          </div>
        }
      >
        <SpellQuestContainer
          vocabItems={vocabPool}
          activeGrade={activeGrade}
          resolveImage={(w) => resolveCardImage(w, 'picture_only', activeGrade)}
          appearance={appearance}
          settings={settings}
          stats={stats}
          profile={profile}
          onStatsUpdated={setStats}
          onBackToHub={() => setView('HUB')}
        />
      </Suspense>
    );
  }

  // =========================================================================
  // 3D Typing Bomb Mode (Lazy-loaded, unmounts Hub AvatarPreview3D first!)
  // =========================================================================
  if (view === 'BOMB_SOLO' || view === 'BOMB_MULTI') {
    const vocabPool = filteredWords.length >= 3 ? filteredWords : gradeWords;
    return (
      <Suspense
        fallback={
          <div className="h-[100dvh] w-full bg-slate-950 text-white flex flex-col items-center justify-center gap-3">
            <span className="text-5xl animate-bounce">💣</span>
            <p className="font-black text-sm text-slate-200">
              {isJa ? 'タイピング爆弾を読み込み中…' : 'Loading 3D Typing Bomb…'}
            </p>
          </div>
        }
      >
        <TypingBombContainer
          initialMode={view === 'BOMB_MULTI' ? 'MULTI' : 'SOLO'}
          course={settings.course}
          difficulty={settings.difficulty}
          settings={settings}
          vocabItems={vocabPool}
          activeGrade={activeGrade}
          resolveImage={(w) => resolveCardImage(w, 'picture_only', activeGrade)}
          myNickname={myNickname}
          myAvatar={myAvatar}
          myAppearance={appearance}
          schoolShortName={schoolShortName}
          profile={profile}
          onStatsUpdated={setStats}
          onBackToHub={() => setView('HUB')}
        />
      </Suspense>
    );
  }

  // =========================================================================
  // Active Race Stage (Solo or Multiplayer)
  // =========================================================================
  if (view === 'RACING_SOLO') {
    return (
      <TypingRaceStage
        mode="SOLO"
        course={settings.course}
        difficulty={settings.difficulty}
        count={settings.count}
        prompts={activePrompts}
        settings={settings}
        myNickname={myNickname}
        myAvatar={myAvatar}
        myVehicle={vehicle}
        myAppearance={appearance}
        schoolShortName={schoolShortName}
        pbBestTimeMs={currentBest?.bestTimeMs ?? null}
        pbWordSplitsMs={currentBest?.wordSplitsMs ?? null}
        onFinish={handleRaceFinish}
        onExit={() => setView('HUB')}
      />
    );
  }

  if (view === 'RACING_MULTI' && mpRoom.room) {
    const cfg = mpRoom.room.config;
    return (
      <TypingRaceStage
        mode="MULTIPLAYER"
        course={cfg.course}
        difficulty={cfg.difficulty}
        count={cfg.count}
        prompts={mpRoom.room.prompts || activePrompts}
        settings={settings}
        myNickname={myNickname}
        myAvatar={myAvatar}
        myVehicle={vehicle}
        myAppearance={appearance}
        schoolShortName={schoolShortName}
        myUid={mpRoom.myUid}
        players={mpRoom.room.players}
        raceStartTime={mpRoom.room.raceStartTime}
        onProgress={mpRoom.pushProgress}
        onFinish={handleRaceFinish}
        onExit={handleLeaveMultiplayer}
      />
    );
  }

  // =========================================================================
  // Shared Zero-Shift Bilingual Header
  // =========================================================================
  const header = (
    <header className="px-4 sm:px-6 py-2.5 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 flex-nowrap">
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={() => {
            if (view === 'MULTI_SELECT') setView('HUB');
            else if (view === 'LOBBY') handleLeaveMultiplayer();
            else if (view === 'RESULTS') setView('HUB');
            else onExit();
          }}
          className="h-10 w-10 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center transition cursor-pointer shrink-0"
          aria-label="Back"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-sky-500 via-indigo-600 to-amber-500 text-white flex items-center justify-center shadow shrink-0">
          <Keyboard className="w-5 h-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="font-black text-base sm:text-xl truncate">
            {isJa ? (
              <>
                <ruby>英語<rt>えいご</rt></ruby>タイピングスタジオ
              </>
            ) : (
              'Eigo Typing Studio'
            )}
          </h1>
          <p className="text-[11px] sm:text-xs font-bold text-slate-500 dark:text-slate-400 truncate">
            {isJa
              ? `${activeGrade || 'ES'}・${activeUnit || '全単元'} — 3Dレース・爆弾バトル・英語さんすう`
              : `${activeGrade || 'All Grades'} · ${activeUnit || 'Active Deck'} — 3D Race · Typing Bomb · Math`}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
        <button
          type="button"
          onClick={() => openScorebook('CALENDAR')}
          className="h-10 px-3 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300/70 dark:border-emerald-700 font-black text-xs flex items-center gap-1.5 cursor-pointer hover:brightness-95"
        >
          <Calendar className="w-4 h-4" />
          <span className="hidden md:inline">{isJa ? 'スコア帳' : 'Scorebook'}</span>
        </button>
        <button
          type="button"
          onClick={() => openScorebook('RANKING')}
          className="h-10 px-3 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300/70 dark:border-amber-700 font-black text-xs flex items-center gap-1.5 cursor-pointer hover:brightness-95"
        >
          <Trophy className="w-4 h-4" />
          <span className="hidden md:inline">{isJa ? 'ランキング' : 'Ranking'}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            playPop();
            setInstructionsOpen(true);
          }}
          className="h-10 px-3 rounded-xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 border border-indigo-300/70 dark:border-indigo-700 font-black text-xs flex items-center gap-1.5 cursor-pointer hover:brightness-95"
        >
          <HelpCircle className="w-4 h-4" />
          <span className="hidden md:inline">{isJa ? '遊び方' : 'Guide'}</span>
        </button>
      </div>
    </header>
  );

  // =========================================================================
  // RESULTS PODIUM VIEW (2-Column Landscape)
  // =========================================================================
  if (view === 'RESULTS') {
    const standings =
      lastRaceMode === 'MULTIPLAYER' && mpRoom.room?.players
        ? Object.values(mpRoom.room.players).sort((a, b) => {
            if (a.finished && !b.finished) return -1;
            if (!a.finished && b.finished) return 1;
            if (a.finished && b.finished) {
              return (a.finishTimeMs ?? 9999999) - (b.finishTimeMs ?? 9999999);
            }
            return b.completedWords + b.currentCharRatio - (a.completedWords + a.currentCharRatio);
          })
        : [];

    return (
      <div className="h-[100dvh] w-full bg-gradient-to-br from-sky-50 via-indigo-50/50 to-amber-50/50 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900 text-slate-900 dark:text-white flex flex-col overflow-hidden">
        {header}
        <main className="flex-1 min-h-0 p-3 sm:p-5 grid grid-cols-1 lg:grid-cols-2 gap-4 max-w-6xl w-full mx-auto overflow-y-auto items-stretch">
          {/* Left: Run Summary + Rewards */}
          <section className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-amber-300 dark:border-amber-700 p-5 shadow-xl flex flex-col justify-between gap-4">
            <div className="text-center space-y-2">
              <div className="text-5xl">
                {lastSavedMeta?.isNewAllTimeBest ? '🏆' : '🏁'}
              </div>
              <h2 className="text-2xl sm:text-3xl font-black">
                {lastSavedMeta?.isNewAllTimeBest
                  ? isJa ? 'ニューレコード達成！' : 'NEW PERSONAL BEST!'
                  : isJa ? 'ゴールおめでとう！' : 'Race Complete!'}
              </h2>
              <div className="font-mono font-black text-5xl sm:text-6xl text-emerald-600 dark:text-emerald-400">
                {formatRaceTime(lastResult?.elapsedMs)}
                <span className="text-2xl ml-1 text-emerald-500">s</span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800 p-3 text-center">
                <div className="text-[11px] font-black text-slate-500 dark:text-slate-400">
                  {isJa ? 'せいかくさ' : 'Accuracy'}
                </div>
                <div className="font-mono font-black text-2xl text-sky-600 dark:text-sky-400">
                  {lastResult?.accuracy ?? 100}%
                </div>
              </div>
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800 p-3 text-center">
                <div className="text-[11px] font-black text-slate-500 dark:text-slate-400">
                  WPM
                </div>
                <div className="font-mono font-black text-2xl text-indigo-600 dark:text-indigo-400">
                  {lastResult?.wpm ?? 0}
                </div>
              </div>
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800 p-3 text-center">
                <div className="text-[11px] font-black text-slate-500 dark:text-slate-400">
                  {isJa ? 'ミス' : 'Mistakes'}
                </div>
                <div className="font-mono font-black text-2xl text-rose-500">
                  {lastResult?.mistakes ?? 0}
                </div>
              </div>
            </div>

            {lastSavedMeta && (
              <div className="rounded-2xl bg-gradient-to-r from-amber-50 to-yellow-50 dark:from-amber-950/40 dark:to-yellow-950/30 border border-amber-300/80 dark:border-amber-700 p-3 flex items-center justify-around font-black text-sm">
                <span className="text-indigo-700 dark:text-indigo-300">
                  ✨ +{lastSavedMeta.xpEarned} XP
                </span>
                <span className="text-amber-700 dark:text-amber-300">
                  💰 +{lastSavedMeta.goldEarned} Gold
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleRematch}
                className="h-12 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:brightness-105 text-white font-black text-sm shadow-lg cursor-pointer flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{isJa ? 'もう1回！' : 'Rematch!'}</span>
              </button>
              <button
                type="button"
                onClick={() => (lastRaceMode === 'MULTIPLAYER' ? handleLeaveMultiplayer() : setView('HUB'))}
                className="h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-black text-sm cursor-pointer"
              >
                {isJa ? 'コースえらびへ' : 'Back to Hub'}
              </button>
            </div>
          </section>

          {/* Right: Podium (Multi) OR Clickable Word Review List (Solo) */}
          <section className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 p-5 shadow-xl flex flex-col gap-3 min-h-0 overflow-hidden">
            <h3 className="font-black text-base flex items-center gap-2 shrink-0">
              {lastRaceMode === 'MULTIPLAYER' ? (
                <>
                  <Trophy className="w-5 h-5 text-amber-500" />
                  <span>{isJa ? 'レースけっか発表！' : 'Race Standings'}</span>
                </>
              ) : (
                <>
                  <BookOpen className="w-5 h-5 text-sky-500" />
                  <span>{isJa ? '出たワードをふくしゅう' : 'Word Review (Tap for Audio)'}</span>
                </>
              )}
            </h3>

            <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
              {lastRaceMode === 'MULTIPLAYER'
                ? standings.map((p, idx) => {
                    const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}`;
                    const v = getVehicleById(p.vehicle);
                    return (
                      <div
                        key={p.id}
                        className={`rounded-2xl p-3 flex items-center justify-between gap-3 border-2 ${
                          p.id === mpRoom.myUid
                            ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-400'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-2xl w-8 text-center shrink-0">{medal}</span>
                          <span className="text-xl shrink-0">{v.emoji}</span>
                          <div className="min-w-0">
                            <div className="font-black text-sm truncate">{p.nickname}</div>
                            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                              {p.mistakes} {isJa ? 'ミス' : 'mistakes'}
                            </div>
                          </div>
                        </div>
                        <span className="font-mono font-black text-lg text-emerald-600 dark:text-emerald-400 shrink-0">
                          {p.finished ? `${formatRaceTime(p.finishTimeMs)}s` : `${p.completedWords}/${mpRoom.room?.config.count ?? 5}`}
                        </span>
                      </div>
                    );
                  })
                : activePrompts.map((p, idx) => (
                    <button
                      key={`${p.id}-${idx}`}
                      type="button"
                      onClick={() => {
                        if (!p.isRomaji && !isMuted) {
                          playWordAudio(p.audioUrl || undefined, p.canonicalTarget).catch(() => {});
                        }
                      }}
                      className="w-full rounded-2xl p-2.5 bg-slate-50 dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3 cursor-pointer text-left transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {p.imageUrl ? (
                          <img src={p.imageUrl} alt={p.displayText} className="w-10 h-10 object-contain shrink-0" />
                        ) : (
                          <span className="text-2xl w-10 text-center shrink-0">{p.emoji || '⌨️'}</span>
                        )}
                        <div className="min-w-0">
                          <div className="font-black text-sm text-slate-900 dark:text-white truncate">
                            {p.displayText}
                          </div>
                          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">
                            {p.isRomaji ? `${p.japanese || ''} · ${p.canonicalTarget}` : p.japanese || ''}
                          </div>
                        </div>
                      </div>
                      {!p.isRomaji && <Volume2 className="w-4 h-4 text-sky-500 shrink-0" />}
                    </button>
                  ))}
            </div>
          </section>
        </main>
        <TypingScorebookModal
          isOpen={scorebookOpen}
          initialTab={scorebookTab}
          initialCourse={settings.course}
          initialDifficulty={settings.difficulty}
          initialCount={settings.count}
          stats={stats}
          profile={profile}
          onClose={() => setScorebookOpen(false)}
        />
        <TypingRaceInstructionsModal isOpen={instructionsOpen} onClose={() => setInstructionsOpen(false)} />
      </div>
    );
  }

  // =========================================================================
  // MULTIPLAYER HOST / JOIN SELECT (2-Column Landscape)
  // =========================================================================
  if (view === 'MULTI_SELECT') {
    return (
      <div className="h-[100dvh] w-full bg-gradient-to-br from-sky-50 via-indigo-50/50 to-emerald-50/40 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900 text-slate-900 dark:text-white flex flex-col overflow-hidden">
        {header}
        <main className="flex-1 min-h-0 p-4 sm:p-6 max-w-5xl w-full mx-auto grid grid-cols-1 md:grid-cols-2 gap-4 items-center overflow-y-auto">
          {/* Left: Host a 2-4P Race */}
          <section className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-teal-300 dark:border-teal-700 p-5 sm:p-6 shadow-xl flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-600 text-white flex items-center justify-center shadow shrink-0">
                <Crown className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-black text-lg sm:text-xl">
                  {isJa ? 'レースをひらく' : 'Host a Race'}
                </h2>
                <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  {isJa ? '4けたの部屋番号で2〜4人まで対戦！' : 'Create a 4-digit code for 2–4 friends'}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-black text-slate-500 dark:text-slate-400">
                {isJa ? 'ニックネーム' : 'Your Nickname'}
              </label>
              <input
                type="text"
                maxLength={12}
                value={guestNickname}
                onChange={(e) => setGuestNickname(e.target.value)}
                placeholder={profile?.nickname || (isJa ? 'なまえ' : 'Racer')}
                className="w-full h-12 px-4 rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-black text-sm focus:border-teal-500 focus:outline-none"
              />
            </div>

            <div className="rounded-2xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 p-3 text-xs font-bold text-teal-900 dark:text-teal-200">
              {TYPING_COURSES.find((c) => c.id === settings.course)?.emoji}{' '}
              {isJa
                ? TYPING_COURSES.find((c) => c.id === settings.course)?.titleJa
                : TYPING_COURSES.find((c) => c.id === settings.course)?.titleEn}{' '}
              · {settings.difficulty} · {settings.count}Q
            </div>

            <button
              type="button"
              onClick={handleHostMultiRoom}
              disabled={mpRoom.loading}
              className="h-13 rounded-2xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:brightness-105 text-white font-black text-base shadow-lg cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Crown className="w-5 h-5" />
              <span>{isJa ? '部屋をつくる！' : 'Create Room!'}</span>
            </button>
          </section>

          {/* Right: Join with 4-Digit Code */}
          <form
            onSubmit={handleJoinMultiRoom}
            className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-indigo-300 dark:border-indigo-700 p-5 sm:p-6 shadow-xl flex flex-col gap-4"
          >
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white flex items-center justify-center shadow shrink-0">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-black text-lg sm:text-xl">
                  {isJa ? 'レースに参加する' : 'Join a Race'}
                </h2>
                <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  {isJa ? '友だちの4けた番号を入れてね！' : "Enter your friend's 4-digit code"}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-black text-slate-500 dark:text-slate-400">
                {isJa ? '4けたの部屋番号' : '4-Digit Room Code'}
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                value={joinCode}
                onChange={(e) => {
                  mpRoom.clearError();
                  setJoinCode(e.target.value.replace(/\D/g, ''));
                }}
                placeholder="8 1 2 3"
                className="w-full h-14 text-center font-mono font-black text-3xl tracking-widest rounded-2xl border-2 border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            {mpRoom.error && (
              <div className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-black text-center">
                {translateRoomError(mpRoom.error)}
              </div>
            )}

            <button
              type="submit"
              disabled={joinCode.length !== 4 || mpRoom.loading}
              className="h-13 rounded-2xl bg-gradient-to-r from-indigo-500 to-purple-600 hover:brightness-105 text-white font-black text-base shadow-lg cursor-pointer flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Play className="w-5 h-5" />
              <span>{isJa ? '参加する！' : 'Join Race!'}</span>
            </button>
          </form>
        </main>
        <TypingScorebookModal
          isOpen={scorebookOpen}
          initialTab={scorebookTab}
          initialCourse={settings.course}
          initialDifficulty={settings.difficulty}
          initialCount={settings.count}
          stats={stats}
          profile={profile}
          onClose={() => setScorebookOpen(false)}
        />
        <TypingRaceInstructionsModal isOpen={instructionsOpen} onClose={() => setInstructionsOpen(false)} />
      </div>
    );
  }

  // =========================================================================
  // MULTIPLAYER LOBBY (2-Column Landscape, 4 Player Slots)
  // =========================================================================
  if (view === 'LOBBY' && mpRoom.room) {
    const roomPlayers = Object.values(mpRoom.room.players || {}).sort((a, b) => a.joinedAt - b.joinedAt);
    const courseMeta = TYPING_COURSES.find((c) => c.id === mpRoom.room?.config.course);
    return (
      <div className="h-[100dvh] w-full bg-gradient-to-br from-sky-50 via-indigo-50/50 to-emerald-50/40 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900 text-slate-900 dark:text-white flex flex-col overflow-hidden">
        {header}
        <main className="flex-1 min-h-0 p-4 sm:p-6 max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch overflow-y-auto">
          {/* Left: Giant 4-Digit Room Code */}
          <section className="lg:col-span-5 rounded-3xl bg-white dark:bg-slate-900 border-2 border-teal-300 dark:border-teal-700 p-5 shadow-xl flex flex-col items-center justify-between text-center gap-4">
            <div className="space-y-1">
              <span className="px-3 py-1 rounded-full bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 font-black text-xs">
                {courseMeta?.emoji} {isJa ? courseMeta?.titleJa : courseMeta?.titleEn} · {mpRoom.room.config.difficulty} · {mpRoom.room.config.count}Q
              </span>
              <h2 className="text-sm font-black text-slate-500 dark:text-slate-400 pt-2">
                {isJa ? '部屋番号（友だちに教えてね！）' : 'ROOM CODE (Share with friends!)'}
              </h2>
              <div className="font-mono font-black text-6xl sm:text-7xl tracking-[0.18em] text-indigo-600 dark:text-amber-300 py-2">
                {mpRoom.room.code}
              </div>
            </div>

            <div className="w-full space-y-2.5">
              {mpRoom.isHost ? (
                <button
                  type="button"
                  onClick={() => {
                    playPop();
                    mpRoom.startRace();
                  }}
                  className="w-full h-14 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:brightness-105 text-white font-black text-lg shadow-xl cursor-pointer flex items-center justify-center gap-2"
                >
                  <Play className="w-6 h-6" />
                  <span>{isJa ? 'レーススタート！' : 'START RACE!'}</span>
                </button>
              ) : (
                <div className="w-full py-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 font-black text-sm text-indigo-700 dark:text-indigo-300">
                  {isJa ? 'ホストのスタートを待っています...' : 'Waiting for host to start...'}
                </div>
              )}
              <button
                type="button"
                onClick={handleLeaveMultiplayer}
                className="w-full h-10 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-black text-xs cursor-pointer"
              >
                {isJa ? '部屋を出る' : 'Leave Room'}
              </button>
            </div>
          </section>

          {/* Right: 4-Slot Player Grid */}
          <section className="lg:col-span-7 rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 p-5 shadow-xl flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-base flex items-center gap-2">
                <Users className="w-5 h-5 text-indigo-500" />
                <span>
                  {isJa ? 'さんかメンバー' : 'Racers'} ({roomPlayers.length}/{TYPING_MAX_PLAYERS})
                </span>
              </h3>
            </div>

            <div className="grid grid-cols-2 gap-3 flex-1">
              {[0, 1, 2, 3].map((slot) => {
                const p = roomPlayers[slot];
                if (!p) {
                  return (
                    <div
                      key={slot}
                      className="rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/30 flex flex-col items-center justify-center p-4 text-slate-400 font-black text-xs gap-1"
                    >
                      <span className="text-2xl opacity-40">🏁</span>
                      <span>{isJa ? '参加まち...' : 'Open Slot'}</span>
                    </div>
                  );
                }
                const v = getVehicleById(p.vehicle);
                return (
                  <div
                    key={p.id}
                    className={`rounded-2xl border-2 p-4 flex flex-col items-center justify-center gap-1.5 text-center shadow-sm ${
                      p.id === mpRoom.myUid
                        ? 'border-amber-400 bg-amber-50/70 dark:bg-amber-950/30'
                        : 'border-indigo-200 dark:border-slate-700 bg-indigo-50/40 dark:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-5 h-5 rounded-full border-2 border-white shadow shrink-0"
                        style={{ backgroundColor: p.appearance?.shirtColor || '#2563eb' }}
                      />
                      <span className="text-2xl">{p.avatar}</span>
                    </div>
                    <div className="font-black text-sm truncate max-w-full">{p.nickname}</div>
                    {p.id === mpRoom.room?.hostId && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black text-[10px]">
                        👑 HOST
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </main>
        <TypingScorebookModal
          isOpen={scorebookOpen}
          initialTab={scorebookTab}
          initialCourse={settings.course}
          initialDifficulty={settings.difficulty}
          initialCount={settings.count}
          stats={stats}
          profile={profile}
          onClose={() => setScorebookOpen(false)}
        />
        <TypingRaceInstructionsModal isOpen={instructionsOpen} onClose={() => setInstructionsOpen(false)} />
      </div>
    );
  }

  // =========================================================================
  // MAIN HUB VIEW (12-Column 3-Wing Landscape Layout)
  // =========================================================================
  const activeVehicle = getVehicleById(vehicle);

  return (
    <div className="h-[100dvh] w-full bg-gradient-to-br from-sky-50 via-indigo-50/50 to-amber-50/40 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900 text-slate-900 dark:text-white flex flex-col overflow-hidden select-none">
      {header}

      <main className="flex-1 min-h-0 p-3 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 overflow-y-auto items-stretch max-w-[1440px] w-full mx-auto">
        {/* LEFT WING (4 cols): Live 3D Runner Customizer & PB */}
        <section className="lg:col-span-4 rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 p-3.5 sm:p-4 shadow-xl flex flex-col justify-between gap-2.5">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                <span className="font-black text-xs sm:text-sm truncate">
                  {isJa ? '3Dランナーをカスタム' : 'Customize 3D Runner'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  playPop();
                  const next = randomizeRunnerAppearance();
                  setAppearance(next);
                  saveRunnerAppearance(next, profile).catch(() => {});
                  if (mpRoom.roomCode) mpRoom.updateMyAppearance(next).catch(() => {});
                }}
                className="h-8 px-2.5 rounded-xl bg-amber-100 dark:bg-amber-950/60 hover:bg-amber-200 dark:hover:bg-amber-900/70 text-amber-900 dark:text-amber-200 font-black text-[11px] flex items-center gap-1 cursor-pointer shrink-0"
                title={isJa ? 'ランダム配色' : 'Randomize colors'}
              >
                <Dices className="w-3.5 h-3.5" />
                <span>{isJa ? 'おまかせ' : 'Random'}</span>
              </button>
            </div>

            {/* Live rotating 3D preview (unmounts before race stage mounts -> 1 WebGL context max) */}
            <AvatarPreview3D appearance={appearance} className="w-full h-[142px] sm:h-[160px]" />

            {/* Part Tabs */}
            <div className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
              {([
                ['HAIR', isJa ? 'かみ' : 'Hair'],
                ['SHIRT', isJa ? 'シャツ' : 'Shirt'],
                ['SHORTS', isJa ? 'ズボン' : 'Shorts'],
                ['SHOES', isJa ? 'くつ' : 'Shoes'],
                ['GEAR', isJa ? 'そうび' : 'Gear'],
              ] as Array<[CustomizerPart, string]>).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    playPop();
                    setCustomizerPart(id);
                  }}
                  className={`h-8 rounded-lg font-black text-[10px] sm:text-[11px] transition cursor-pointer truncate ${
                    customizerPart === id
                      ? 'bg-white dark:bg-slate-700 text-indigo-700 dark:text-amber-300 shadow'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Active Part Swatches or Gear Controls */}
            {customizerPart === 'GEAR' ? (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-1.5">
                  {([
                    ['TRACK', isJa ? '🏃 たいいく服' : '🏃 Track PE'],
                    ['SCHOOL', isJa ? '🎒 ランドセル' : '🎒 School'],
                  ] as const).map(([outfitId, label]) => (
                    <button
                      key={outfitId}
                      type="button"
                      onClick={() => {
                        playPop();
                        handleUpdateAppearance({ outfit: outfitId });
                      }}
                      className={`h-9 rounded-xl font-black text-[11px] border-2 cursor-pointer transition ${
                        appearance.outfit === outfitId
                          ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-200'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    ['HEADBAND', isJa ? 'ハチマキ' : 'Headband'],
                    ['CAP', isJa ? 'ぼうし' : 'Cap'],
                    ['NONE', isJa ? 'なし' : 'None'],
                  ] as const).map(([hg, label]) => (
                    <button
                      key={hg}
                      type="button"
                      onClick={() => {
                        playPop();
                        handleUpdateAppearance({ headgear: hg });
                      }}
                      className={`h-8 rounded-xl font-black text-[10px] border-2 cursor-pointer transition ${
                        appearance.headgear === hg
                          ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-1.5">
                  {ACCENT_SWATCHES.map((hex) => {
                    const targetKey = appearance.outfit === 'SCHOOL' ? 'randoColor' : 'capColor';
                    const isSelected = appearance[targetKey] === hex;
                    return (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => {
                          playPop();
                          handleUpdateAppearance(
                            appearance.outfit === 'SCHOOL'
                              ? { randoColor: hex, capColor: hex }
                              : { capColor: hex }
                          );
                        }}
                        className={`w-7 h-7 rounded-full border-2 cursor-pointer transition ${
                          isSelected ? 'border-slate-900 dark:border-white scale-115 shadow' : 'border-slate-300 dark:border-slate-600'
                        }`}
                        style={{ backgroundColor: hex }}
                        aria-label={hex}
                      />
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-8 gap-1.5 py-1">
                {(customizerPart === 'HAIR'
                  ? HAIR_SWATCHES
                  : customizerPart === 'SHIRT'
                    ? SHIRT_SWATCHES
                    : customizerPart === 'SHORTS'
                      ? SHORTS_SWATCHES
                      : SHOE_SWATCHES
                ).map((hex) => {
                  const key =
                    customizerPart === 'HAIR'
                      ? 'hairColor'
                      : customizerPart === 'SHIRT'
                        ? 'shirtColor'
                        : customizerPart === 'SHORTS'
                          ? 'shortsColor'
                          : 'shoeColor';
                  const isSelected = appearance[key] === hex;
                  return (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => {
                        playPop();
                        handleUpdateAppearance({ [key]: hex });
                      }}
                      className={`h-8 w-full rounded-xl border-2 cursor-pointer transition ${
                        isSelected
                          ? 'border-slate-900 dark:border-white scale-110 shadow-md ring-2 ring-amber-400/70'
                          : 'border-slate-300/80 dark:border-slate-600 hover:scale-105'
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label={`${customizerPart} ${hex}`}
                    />
                  );
                })}
              </div>
            )}
          </div>

          {/* Studio Mastery Summary Strip (Sprint PB · Bomb Best · Spell Mastered) */}
          <div className="grid grid-cols-3 gap-1.5">
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 p-2 text-center">
              <div className="text-[10px] font-black text-amber-700 dark:text-amber-300 truncate">
                {isJa ? '🏁 歴代PB' : '🏁 Best PB'}
              </div>
              <div className="font-mono font-black text-sm sm:text-base text-amber-900 dark:text-amber-100">
                {currentBest ? `${formatRaceTime(currentBest.bestTimeMs)}s` : '--.--'}
              </div>
            </div>
            <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 p-2 text-center">
              <div className="text-[10px] font-black text-rose-700 dark:text-rose-300 truncate">
                {isJa ? '💣 解除' : '💣 Best'}
              </div>
              <div className="font-mono font-black text-sm sm:text-base text-rose-900 dark:text-rose-100">
                {stats.bombBestDefuses ?? 0}
              </div>
            </div>
            <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 p-2 text-center">
              <div className="text-[10px] font-black text-emerald-700 dark:text-emerald-300 truncate">
                {isJa ? '🎓 暗記' : '🎓 Mastered'}
              </div>
              <div className="font-mono font-black text-sm sm:text-base text-emerald-900 dark:text-emerald-100">
                {stats.spellMasteredCount ?? 0}
              </div>
            </div>
          </div>
        </section>

        {/* CENTER WING (5 cols): Course, Difficulty, Length, Track Mode & Toggles */}
        <section className="lg:col-span-5 rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-xl flex flex-col justify-between gap-3">
          <div className="space-y-2">
            <h2 className="font-black text-xs text-slate-500 dark:text-slate-400">
              {isJa ? '① コースをえらぶ' : '1. Choose Course'}
            </h2>
            <div className="grid grid-cols-2 gap-2">
              {TYPING_COURSES.map((c) => {
                const active = settings.course === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      playPop();
                      setSettings((s) => ({ ...s, course: c.id }));
                    }}
                    className={`w-full p-2.5 rounded-2xl border-2 flex flex-col items-start gap-1 text-left cursor-pointer transition min-w-0 ${
                      active
                        ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40 shadow-md'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:border-indigo-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 w-full min-w-0">
                      <span className="text-xl shrink-0">{c.emoji}</span>
                      <span className="font-black text-xs sm:text-sm truncate">
                        {isJa ? c.titleJa : c.titleEn}
                      </span>
                    </div>
                    <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 line-clamp-1 w-full">
                      {isJa ? c.descJa : c.descEn}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Solo 3D Track Style Selector (Versus always uses Schoolyard Oval Chase-Cam!) */}
          <div>
            <h2 className="font-black text-xs text-slate-500 dark:text-slate-400 mb-1.5">
              {isJa ? '② 3Dトラック（ひとりで遊ぶ時）' : '2. Solo 3D Track'}
            </h2>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => {
                  playPop();
                  setSettings((s) => ({ ...s, soloTrackMode: 'HURDLES_STRAIGHT' }));
                }}
                className={`h-9 rounded-xl font-black text-[11px] transition cursor-pointer ${
                  settings.soloTrackMode !== 'SCHOOLYARD_OVAL'
                    ? 'bg-white dark:bg-slate-700 text-rose-700 dark:text-rose-300 shadow'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                🏃 {isJa ? '直線ハードル' : 'Straight Hurdles'}
              </button>
              <button
                type="button"
                onClick={() => {
                  playPop();
                  setSettings((s) => ({ ...s, soloTrackMode: 'SCHOOLYARD_OVAL' }));
                }}
                className={`h-9 rounded-xl font-black text-[11px] transition cursor-pointer ${
                  settings.soloTrackMode === 'SCHOOLYARD_OVAL'
                    ? 'bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-300 shadow'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                🏫 {isJa ? '校庭トラック(CPU戦)' : 'Schoolyard Oval'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[1.5fr_1fr] gap-3">
            <div>
              <h2 className="font-black text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                {isJa ? '③ なんいど' : '3. Difficulty'}
              </h2>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800">
                {(['EASY', 'NORMAL', 'HARD'] as TypingDifficulty[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      playPop();
                      setSettings((s) => ({ ...s, difficulty: d }));
                    }}
                    className={`h-10 rounded-xl font-black text-xs transition cursor-pointer ${
                      settings.difficulty === d
                        ? 'bg-white dark:bg-slate-700 text-indigo-700 dark:text-amber-300 shadow'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {d === 'EASY' ? (isJa ? 'やさしい' : 'Easy') : d === 'NORMAL' ? (isJa ? 'ふつう' : 'Normal') : (isJa ? 'むずい' : 'Hard')}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h2 className="font-black text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                {isJa ? '④ 問題数' : '4. Sprint'}
              </h2>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800">
                {([5, 10] as TypingQuestionCount[]).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => {
                      playPop();
                      setSettings((s) => ({ ...s, count: cnt }));
                    }}
                    className={`h-10 rounded-xl font-black text-xs transition cursor-pointer ${
                      settings.count === cnt
                        ? 'bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-300 shadow'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {isJa ? `${cnt}問` : `${cnt} Q`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Quick Assistance Toggles */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setSettings((s) => ({ ...s, showNextKeyHint: !s.showNextKeyHint }))}
              className={`h-10 px-2 rounded-xl border text-[11px] font-black cursor-pointer transition truncate ${
                settings.showNextKeyHint
                  ? 'bg-amber-100 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
                  : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400'
              }`}
            >
              ✨ {isJa ? 'キー光る' : 'Key Hint'}
            </button>
            <button
              type="button"
              onClick={() => setSettings((s) => ({ ...s, showTouchKeyboard: !s.showTouchKeyboard }))}
              className={`h-10 px-2 rounded-xl border text-[11px] font-black cursor-pointer transition truncate ${
                settings.showTouchKeyboard
                  ? 'bg-indigo-100 dark:bg-indigo-950/60 border-indigo-300 dark:border-indigo-700 text-indigo-900 dark:text-indigo-200'
                  : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400'
              }`}
            >
              ⌨️ {isJa ? '画面キー' : 'Touch KB'}
            </button>
            <button
              type="button"
              onClick={() => setSettings((s) => ({ ...s, autoPlayAudio: !s.autoPlayAudio }))}
              className={`h-10 px-2 rounded-xl border text-[11px] font-black cursor-pointer transition truncate ${
                settings.autoPlayAudio
                  ? 'bg-sky-100 dark:bg-sky-950/60 border-sky-300 dark:border-sky-700 text-sky-900 dark:text-sky-200'
                  : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400'
              }`}
            >
              🔊 {isJa ? '自動音声' : 'Audio'}
            </button>
          </div>
        </section>

        {/* RIGHT WING (3 cols): Unified Studio Mode Launchers & Shortcuts */}
        <section className="lg:col-span-3 rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 p-3.5 sm:p-4 shadow-xl flex flex-col justify-between gap-2.5">
          <div className="space-y-2.5">
            {/* Mode 1: 3D Sprint Race */}
            <div className="rounded-2xl bg-gradient-to-br from-sky-500 via-indigo-600 to-purple-600 p-3 text-white shadow-lg space-y-2">
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-xl shrink-0">🏃</span>
                  <div className="min-w-0">
                    <div className="font-black text-sm leading-tight truncate">
                      {isJa ? '3Dスプリント' : '3D Sprint Race'}
                    </div>
                    <div className="text-[10px] font-bold text-sky-100 truncate">
                      {isJa ? 'ハードル＆校庭トラック' : 'Hurdles & Oval Track'}
                    </div>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={handleStartSolo}
                  className="h-10 rounded-xl bg-white/95 hover:bg-white text-indigo-700 font-black text-xs cursor-pointer shadow flex items-center justify-center gap-1 transition"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{isJa ? 'ひとり' : 'Solo'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playPop();
                    mpRoom.clearError();
                    setView('MULTI_SELECT');
                  }}
                  className="h-10 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-xs cursor-pointer shadow flex items-center justify-center gap-1 transition"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>{isJa ? '2〜4人' : '2–4P'}</span>
                </button>
              </div>
            </div>

            {/* Mode 2: 3D Typing Bomb (PicTyping Hot-Potato) */}
            <div className="rounded-2xl bg-gradient-to-br from-rose-500 via-orange-500 to-amber-500 p-3 text-white shadow-lg space-y-2 relative overflow-hidden">
              <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-full bg-white/90 text-rose-600 font-black text-[9px] tracking-wider">
                NEW
              </span>
              <div className="flex items-center gap-1.5 min-w-0 pr-10">
                <span className="text-xl shrink-0">💣</span>
                <div className="min-w-0">
                  <div className="font-black text-sm leading-tight truncate">
                    {isJa ? '3Dタイピング爆弾' : '3D Typing Bomb'}
                  </div>
                  <div className="text-[10px] font-bold text-amber-100 truncate">
                    {isJa ? '校庭ホットポテト対戦！' : 'Hot-Potato Battle!'}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    playPop();
                    setView('BOMB_SOLO');
                  }}
                  className="h-10 rounded-xl bg-white/95 hover:bg-white text-rose-600 font-black text-xs cursor-pointer shadow flex items-center justify-center gap-1 transition"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{isJa ? 'CPU戦' : 'Solo vs CPU'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playPop();
                    setView('BOMB_MULTI');
                  }}
                  className="h-10 rounded-xl bg-slate-900/90 hover:bg-slate-900 text-amber-300 font-black text-xs cursor-pointer shadow flex items-center justify-center gap-1 transition"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>{isJa ? '2〜5人' : '2–5P Room'}</span>
                </button>
              </div>
            </div>

            {/* Mode 3: Spell Quest (Adaptive Fading-Hint Mastery) */}
            <div className="rounded-2xl bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-600 p-3 text-white shadow-lg flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xl shrink-0">🎓</span>
                <div className="min-w-0">
                  <div className="font-black text-sm leading-tight truncate">
                    {isJa ? 'スペルクエスト' : 'Spell Quest'}
                  </div>
                  <div className="text-[10px] font-bold text-emerald-100 truncate">
                    {formatStageLabel(stats.spellStage ?? 1)} · 🏆 {stats.spellMasteredCount ?? 0}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  playPop();
                  setView('SPELL_QUEST');
                }}
                className="h-9 px-3 rounded-xl bg-white/95 hover:bg-white text-emerald-700 font-black text-xs cursor-pointer shadow shrink-0 flex items-center gap-1 transition"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{isJa ? '開始' : 'Start'}</span>
              </button>
            </div>
          </div>

          <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => openScorebook('CALENDAR')}
              className="w-full h-9 px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 font-black text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>{isJa ? 'スコア帳カレンダー' : 'Score Calendar'}</span>
            </button>
            <button
              type="button"
              onClick={() => openScorebook('RANKING')}
              className="w-full h-9 px-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-950/60 border border-amber-200 dark:border-amber-800 font-black text-xs text-amber-800 dark:text-amber-200 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>{isJa ? '月間クラスランキング' : 'Class Monthly Rank'}</span>
            </button>
            <button
              type="button"
              onClick={() => openScorebook('GUIDE')}
              className="w-full h-9 px-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 font-black text-xs text-indigo-800 dark:text-indigo-200 flex items-center justify-center gap-2 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>{isJa ? 'コツ & ローマ字表' : 'Tips & Romaji Chart'}</span>
            </button>
          </div>
        </section>
      </main>

      <TypingScorebookModal
        isOpen={scorebookOpen}
        initialTab={scorebookTab}
        initialCourse={settings.course}
        initialDifficulty={settings.difficulty}
        initialCount={settings.count}
        stats={stats}
        profile={profile}
        onClose={() => setScorebookOpen(false)}
      />
      <TypingRaceInstructionsModal
        isOpen={instructionsOpen}
        onClose={() => setInstructionsOpen(false)}
      />
    </div>
  );
};
