import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Flame,
  Keyboard,
  Play,
  RotateCcw,
  ShieldAlert,
  Trophy,
  Users,
  Volume2,
  Zap,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useAudio } from '@/context/AudioContext';
import { soundEffects } from '@/services/soundEffects';
import { getServerTime } from '@/services/rtdbSafe';
import { Classroom3DErrorBoundary } from '@/components/common/Classroom3DErrorBoundary';
import type { GradeLevel, VocabularyItem } from '@data/types';
import type { StudentProfile } from '@/types/roster';
import { TypingKeyboard } from '../TypingKeyboard';
import {
  buildTypingDeck,
  createPromptTypingState,
  getTypingDisplayParts,
  processKeyInput,
  type PromptTypingState,
} from '../typingEngine';
import { saveTypingBombResult, type SaveTypingBombResultResponse } from '../typingStorage';
import type {
  TypingCourse,
  TypingDifficulty,
  TypingPrompt,
  TypingRunnerAppearance,
  TypingSettings,
  TypingStudentStats,
} from '../types';
import {
  BOMB_FUSE_CONFIG,
  BOMB_MAX_PLAYERS,
  BOMB_STARTING_HEARTS,
  applyBombExplosion,
  applyDefusePass,
  computeNextFuseMs,
  startNextBombRound,
  type BombMatchState,
  type BombPlayerState,
} from './bombEngine';
import { TypingBomb3DStage } from './TypingBomb3DStage';
import { useTypingBombRoom } from './useTypingBombRoom';

const CPU_BOTS: Array<{
  id: string;
  nickname: string;
  avatar: string;
  solveFactor: number;
  fumbleChance: number;
  appearance: TypingRunnerAppearance;
}> = [
  {
    id: 'cpu_hana',
    nickname: 'Hana',
    avatar: '🌸',
    solveFactor: 0.72,
    fumbleChance: 0.24,
    appearance: {
      hairColor: '#4a3121',
      shirtColor: '#ec4899',
      shortsColor: '#1e293b',
      shoeColor: '#f59e0b',
      capColor: '#f8fafc',
      randoColor: '#ec4899',
      headgear: 'HEADBAND',
      outfit: 'TRACK',
    },
  },
  {
    id: 'cpu_ren',
    nickname: 'Ren',
    avatar: '⚡',
    solveFactor: 0.58,
    fumbleChance: 0.16,
    appearance: {
      hairColor: '#1e1b2e',
      shirtColor: '#10b981',
      shortsColor: '#1e293b',
      shoeColor: '#2563eb',
      capColor: '#facc15',
      randoColor: '#10b981',
      headgear: 'CAP',
      outfit: 'TRACK',
    },
  },
  {
    id: 'cpu_sora',
    nickname: 'Sora',
    avatar: '🔥',
    solveFactor: 0.48,
    fumbleChance: 0.12,
    appearance: {
      hairColor: '#7c4d25',
      shirtColor: '#f59e0b',
      shortsColor: '#1d4ed8',
      shoeColor: '#e11d48',
      capColor: '#e11d48',
      randoColor: '#2563eb',
      headgear: 'HEADBAND',
      outfit: 'TRACK',
    },
  },
];

export interface TypingBombContainerProps {
  initialMode: 'SOLO' | 'MULTI';
  course: TypingCourse;
  difficulty: TypingDifficulty;
  settings: TypingSettings;
  vocabItems: VocabularyItem[];
  activeGrade?: GradeLevel;
  resolveImage: (w: VocabularyItem) => string | null;
  myNickname: string;
  myAvatar: string;
  myAppearance: TypingRunnerAppearance;
  schoolShortName: string;
  profile: StudentProfile | null;
  onStatsUpdated: (stats: TypingStudentStats) => void;
  onBackToHub: () => void;
}

type BombView = 'MULTI_SELECT' | 'LOBBY' | 'PLAYING' | 'RESULTS';

function createInitialSoloMatch(
  meId: string,
  nickname: string,
  avatar: string,
  appearance: TypingRunnerAppearance,
  difficulty: TypingDifficulty,
  nowMs: number
): { players: BombPlayerState[]; match: BombMatchState } {
  const players: BombPlayerState[] = [
    {
      id: meId,
      nickname: nickname || 'You',
      avatar,
      appearance,
      hearts: BOMB_STARTING_HEARTS,
      defuses: 0,
      powerThrows: 0,
      eliminated: false,
      isMe: true,
      online: true,
    },
    ...CPU_BOTS.map((bot) => ({
      id: bot.id,
      nickname: bot.nickname,
      avatar: bot.avatar,
      appearance: bot.appearance,
      hearts: BOMB_STARTING_HEARTS,
      defuses: 0,
      powerThrows: 0,
      eliminated: false,
      isMe: false,
      isCpu: true,
      online: true,
    })),
  ];

  const initialFuse = computeNextFuseMs(difficulty, 0, false);
  const match: BombMatchState = {
    phase: 'ACTIVE',
    holderId: meId,
    prevHolderId: null,
    passSeq: 1,
    promptIndex: 0,
    fuseDurationMs: initialFuse,
    fuseStartedAt: nowMs,
    fuseExpiresAt: nowMs + initialFuse,
    totalDefuses: 0,
    lastPowerThrow: false,
    lastExplodedId: null,
    explodedAt: 0,
    winnerId: null,
  };
  return { players, match };
}

export const TypingBombContainer: React.FC<TypingBombContainerProps> = ({
  initialMode,
  course,
  difficulty,
  settings,
  vocabItems,
  activeGrade,
  resolveImage,
  myNickname,
  myAvatar,
  myAppearance,
  schoolShortName,
  profile,
  onStatsUpdated,
  onBackToHub,
}) => {
  const { language } = useLanguage();
  const isJa = language === 'ja';
  const { playWordAudio, isMuted } = useAudio();

  const [mode] = useState<'SOLO' | 'MULTI'>(initialMode);
  const [view, setView] = useState<BombView>(initialMode === 'SOLO' ? 'PLAYING' : 'MULTI_SELECT');
  const [joinCode, setJoinCode] = useState('');
  const [showKeyboard, setShowKeyboard] = useState(settings.showTouchKeyboard);
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const [use3D, setUse3D] = useState(true);

  const [soloPrompts, setSoloPrompts] = useState<TypingPrompt[]>(() =>
    buildTypingDeck({ course, difficulty, count: 30, vocabItems, grade: activeGrade, resolveImage })
  );
  const [soloPlayers, setSoloPlayers] = useState<BombPlayerState[]>(() =>
    createInitialSoloMatch('me', myNickname, myAvatar, myAppearance, difficulty, performance.now()).players
  );
  const [soloMatch, setSoloMatch] = useState<BombMatchState>(() =>
    createInitialSoloMatch('me', myNickname, myAvatar, myAppearance, difficulty, performance.now()).match
  );

  const [typingState, setTypingState] = useState<PromptTypingState>(() =>
    createPromptTypingState(
      soloPrompts[0] || { id: 'fallback', displayText: 'cat', canonicalTarget: 'cat' }
    )
  );
  const [correctKeys, setCorrectKeys] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [lastPressedKey, setLastPressedKey] = useState<string | null>(null);
  const [lastKeyMatched, setLastKeyMatched] = useState<boolean | null>(null);
  const [fuseRemainingRatio, setFuseRemainingRatio] = useState(1);
  const [fuseRemainingSec, setFuseRemainingSec] = useState(
    (BOMB_FUSE_CONFIG[difficulty].initialMs / 1000).toFixed(1)
  );
  const [savedMeta, setSavedMeta] = useState<SaveTypingBombResultResponse | null>(null);

  const keyFlashTimerRef = useRef<number | null>(null);
  const lastSeqSeenRef = useRef<number>(-1);
  const lastTickSecRef = useRef<number>(-1);
  const lastPhaseRef = useRef<string>('');
  const resultSavedRef = useRef<boolean>(false);
  const cpuSolveAtRef = useRef<number>(0);
  const cpuSeqScheduledRef = useRef<number>(-1);
  const soloPlayersRef = useRef(soloPlayers);
  const soloMatchRef = useRef(soloMatch);
  const selectedTargetRef = useRef<string | null>(selectedTargetId);

  useEffect(() => {
    soloPlayersRef.current = soloPlayers;
  }, [soloPlayers]);
  useEffect(() => {
    soloMatchRef.current = soloMatch;
  }, [soloMatch]);
  useEffect(() => {
    selectedTargetRef.current = selectedTargetId;
  }, [selectedTargetId]);

  const mpRoom = useTypingBombRoom(myAppearance);

  const isMulti = mode === 'MULTI';
  const activePrompts = isMulti ? (mpRoom.room?.prompts || soloPrompts) : soloPrompts;
  const activePlayers = isMulti ? mpRoom.players : soloPlayers;
  const activeMatch: BombMatchState | null = isMulti ? (mpRoom.room?.bombState || null) : soloMatch;
  const myId = isMulti ? (mpRoom.myUid || 'me') : 'me';
  const activeCourse = isMulti ? (mpRoom.room?.config.course || course) : course;
  const activeDifficulty = isMulti ? (mpRoom.room?.config.difficulty || difficulty) : difficulty;

  const isMyTurn = Boolean(
    activeMatch && activeMatch.phase === 'ACTIVE' && activeMatch.holderId === myId
  );

  const currentPrompt = useMemo(() => {
    if (!activePrompts.length) return null;
    const idx = activeMatch ? activeMatch.promptIndex % activePrompts.length : 0;
    return activePrompts[idx];
  }, [activePrompts, activeMatch]);

  const displayParts = useMemo(() => getTypingDisplayParts(typingState), [typingState]);

  const needsNumberRow = useMemo(
    () => activeCourse === 'EIGO_MATH' || activePrompts.some((p) => /[0-9]/.test(p.canonicalTarget)),
    [activeCourse, activePrompts]
  );
  const needsSpace = useMemo(
    () => activePrompts.some((p) => p.canonicalTarget.includes(' ')),
    [activePrompts]
  );
  const needsHyphen = useMemo(
    () => activePrompts.some((p) => p.canonicalTarget.includes('-') || p.hiragana?.includes('ー')),
    [activePrompts]
  );

  // Sync MP room status -> container view
  useEffect(() => {
    if (!isMulti || !mpRoom.room) return;
    if (mpRoom.room.status === 'LOBBY') {
      setView('LOBBY');
      resultSavedRef.current = false;
      setSavedMeta(null);
    } else if (mpRoom.room.status === 'COUNTDOWN' || mpRoom.room.status === 'ACTIVE') {
      setView('PLAYING');
    } else if (mpRoom.room.status === 'GAME_OVER') {
      setView('RESULTS');
    }
  }, [isMulti, mpRoom.room?.status]);

  // Reset typing input & play pass/explosion SFX on passSeq or phase changes
  useEffect(() => {
    if (!activeMatch) return;
    if (activeMatch.passSeq !== lastSeqSeenRef.current) {
      lastSeqSeenRef.current = activeMatch.passSeq;
      lastTickSecRef.current = -1;
      if (currentPrompt) {
        setTypingState(createPromptTypingState(currentPrompt));
      }
      if (activeMatch.passSeq > 1 && !isMuted) {
        soundEffects.playPassSwoosh();
      }
      if (
        settings.autoPlayAudio &&
        activeMatch.holderId === myId &&
        currentPrompt &&
        !currentPrompt.isRomaji &&
        !currentPrompt.isMath &&
        !isMuted
      ) {
        playWordAudio(currentPrompt.audioUrl || undefined, currentPrompt.canonicalTarget).catch(() => {});
      }
    }

    if (activeMatch.phase !== lastPhaseRef.current) {
      lastPhaseRef.current = activeMatch.phase;
      if (activeMatch.phase === 'EXPLODING' && !isMuted) {
        soundEffects.playExplosion();
      } else if (activeMatch.phase === 'GAME_OVER' && !isMuted) {
        soundEffects.playCheckeredFlag();
      }
    }
  }, [activeMatch, currentPrompt, myId, isMuted, settings.autoPlayAudio, playWordAudio]);

  // Clear invalid selected target
  useEffect(() => {
    if (!selectedTargetId) return;
    const t = activePlayers.find((p) => p.id === selectedTargetId);
    if (!t || t.eliminated || t.isMe || t.online === false) {
      setSelectedTargetId(null);
    }
  }, [activePlayers, selectedTargetId]);

  // Persist results once when GAME_OVER arrives
  useEffect(() => {
    if (view !== 'RESULTS' || resultSavedRef.current) return;
    resultSavedRef.current = true;
    const me = activePlayers.find((p) => p.id === myId);
    const totalAttempts = Math.max(0, correctKeys + mistakes);
    const accuracy = totalAttempts === 0 ? 100 : Math.round((correctKeys / totalAttempts) * 100);
    const won = Boolean(activeMatch?.winnerId && activeMatch.winnerId === myId);

    saveTypingBombResult(
      {
        defuses: me?.defuses ?? 0,
        powerThrows: me?.powerThrows ?? 0,
        won,
        accuracy,
        correctKeys,
        mode: isMulti ? 'MULTIPLAYER' : 'SOLO',
        playerCount: activePlayers.length,
      },
      profile
    ).then((res) => {
      setSavedMeta(res);
      onStatsUpdated(res.updatedStats);
    });
  }, [view, activePlayers, myId, correctKeys, mistakes, activeMatch, isMulti, profile, onStatsUpdated]);

  // Solo game loop (fuse timer, urgency ticks, CPU bot turns, explosions)
  useEffect(() => {
    if (isMulti || view !== 'PLAYING') return;

    const interval = window.setInterval(() => {
      const now = performance.now();
      const match = soloMatchRef.current;
      const plist = soloPlayersRef.current;

      if (match.phase === 'ACTIVE') {
        const remMs = Math.max(0, match.fuseExpiresAt - now);
        const ratio = match.fuseDurationMs > 0 ? remMs / match.fuseDurationMs : 0;
        setFuseRemainingRatio(ratio);
        setFuseRemainingSec((remMs / 1000).toFixed(1));

        // Urgency countdown tick in final 3 seconds
        const secCeil = Math.ceil(remMs / 1000);
        if (remMs > 0 && remMs <= 3200 && secCeil !== lastTickSecRef.current) {
          lastTickSecRef.current = secCeil;
          if (!isMuted) soundEffects.playUrgencyTick();
        }

        // Fuse exploded!
        if (remMs <= 0) {
          const { nextState, nextPlayers } = applyBombExplosion(match, plist, now, activeDifficulty);
          setSoloPlayers(nextPlayers);
          setSoloMatch(nextState);
          return;
        }

        // CPU turn logic
        const bot = CPU_BOTS.find((b) => b.id === match.holderId);
        if (bot) {
          if (cpuSeqScheduledRef.current !== match.passSeq) {
            cpuSeqScheduledRef.current = match.passSeq;
            const willFumble = Math.random() < bot.fumbleChance && match.fuseDurationMs < 7200;
            const delay = willFumble
              ? match.fuseDurationMs + 800
              : Math.max(1500, match.fuseDurationMs * (bot.solveFactor + (Math.random() - 0.5) * 0.16));
            cpuSolveAtRef.current = now + delay;
          } else if (now >= cpuSolveAtRef.current) {
            const { nextState, nextPlayers } = applyDefusePass(match, plist, now, activeDifficulty);
            setSoloPlayers(nextPlayers);
            setSoloMatch(nextState);
          }
        }
      } else if (match.phase === 'EXPLODING') {
        setFuseRemainingRatio(0);
        setFuseRemainingSec('0.0');
        if (now - match.explodedAt >= 1800) {
          const next = startNextBombRound(match, plist, now, activeDifficulty);
          setSoloMatch(next);
          if (next.phase === 'GAME_OVER') {
            setView('RESULTS');
          }
        }
      }
    }, 80);

    return () => window.clearInterval(interval);
  }, [isMulti, view, activeDifficulty, isMuted]);

  // Multiplayer visual fuse clock interpolation
  useEffect(() => {
    if (!isMulti || view !== 'PLAYING') return;
    const interval = window.setInterval(() => {
      if (!activeMatch || activeMatch.phase !== 'ACTIVE') {
        setFuseRemainingRatio(activeMatch?.phase === 'EXPLODING' ? 0 : 1);
        setFuseRemainingSec('0.0');
        return;
      }
      const remMs = Math.max(0, activeMatch.fuseExpiresAt - getServerTime());
      const ratio = activeMatch.fuseDurationMs > 0 ? remMs / activeMatch.fuseDurationMs : 0;
      setFuseRemainingRatio(ratio);
      setFuseRemainingSec((remMs / 1000).toFixed(1));
      const secCeil = Math.ceil(remMs / 1000);
      if (remMs > 0 && remMs <= 3200 && secCeil !== lastTickSecRef.current) {
        lastTickSecRef.current = secCeil;
        if (!isMuted) soundEffects.playUrgencyTick();
      }
    }, 80);
    return () => window.clearInterval(interval);
  }, [isMulti, view, activeMatch, isMuted]);

  const handleRestartSolo = () => {
    const freshDeck = buildTypingDeck({
      course,
      difficulty,
      count: 30,
      vocabItems,
      grade: activeGrade,
      resolveImage,
    });
    const fresh = createInitialSoloMatch(
      'me',
      myNickname,
      myAvatar,
      myAppearance,
      difficulty,
      performance.now()
    );
    setSoloPrompts(freshDeck);
    setSoloPlayers(fresh.players);
    setSoloMatch(fresh.match);
    setTypingState(createPromptTypingState(freshDeck[0]));
    setCorrectKeys(0);
    setMistakes(0);
    setSelectedTargetId(null);
    setSavedMeta(null);
    resultSavedRef.current = false;
    lastSeqSeenRef.current = -1;
    cpuSeqScheduledRef.current = -1;
    setView('PLAYING');
  };

  const triggerKeyFeedback = useCallback((key: string, matched: boolean) => {
    setLastPressedKey(key);
    setLastKeyMatched(matched);
    if (keyFlashTimerRef.current !== null) window.clearTimeout(keyFlashTimerRef.current);
    keyFlashTimerRef.current = window.setTimeout(() => {
      setLastPressedKey(null);
      setLastKeyMatched(null);
    }, 120);
  }, []);

  useEffect(() => {
    return () => {
      if (keyFlashTimerRef.current !== null) window.clearTimeout(keyFlashTimerRef.current);
    };
  }, []);

  const handleKeyInput = useCallback(
    (rawKey: string) => {
      if (view !== 'PLAYING' || !isMyTurn || !currentPrompt || !activeMatch) return;
      if (!rawKey || rawKey.length !== 1) return;
      const lower = rawKey.toLowerCase();
      if (!/^[a-z0-9 '-]$/.test(lower)) return;

      const res = processKeyInput(typingState, lower);
      triggerKeyFeedback(lower, res.matched);

      if (!res.matched) {
        setMistakes((m) => m + 1);
        if (!isMuted) soundEffects.playTick();
        return;
      }

      setCorrectKeys((c) => c + 1);
      if (res.wordCompleted) {
        if (!isMuted) soundEffects.playCorrect();
        if (isMulti) {
          mpRoom.submitDefuse(activeMatch.passSeq, selectedTargetRef.current).catch(() => {});
          mpRoom.pushCharRatio(0);
        } else {
          const { nextState, nextPlayers } = applyDefusePass(
            soloMatchRef.current,
            soloPlayersRef.current,
            performance.now(),
            activeDifficulty,
            selectedTargetRef.current
          );
          setSoloPlayers(nextPlayers);
          setSoloMatch(nextState);
        }
      } else {
        setTypingState(res.nextState);
        if (!isMuted) soundEffects.playWheelClick(860);
        if (isMulti) {
          mpRoom.pushCharRatio(getTypingDisplayParts(res.nextState).progressRatio);
        }
      }
    },
    [view, isMyTurn, currentPrompt, activeMatch, typingState, triggerKeyFeedback, isMuted, isMulti, mpRoom, activeDifficulty]
  );

  // Physical keyboard listener
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (view !== 'PLAYING') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === ' ') e.preventDefault();
      if (e.key.length === 1) handleKeyInput(e.key);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view, handleKeyInput]);

  const handleCreateMulti = async () => {
    const deck = buildTypingDeck({
      course,
      difficulty,
      count: 30,
      vocabItems,
      grade: activeGrade,
      resolveImage,
    });
    const code = await mpRoom.createRoom({
      config: { course, difficulty },
      prompts: deck,
      nickname: myNickname,
      avatar: myAvatar,
      appearance: myAppearance,
      schoolId: profile?.schoolId,
      classId: profile?.classId,
    });
    if (code) setView('LOBBY');
  };

  const handleJoinMulti = async () => {
    const ok = await mpRoom.joinRoom({
      code: joinCode,
      nickname: myNickname,
      avatar: myAvatar,
      appearance: myAppearance,
    });
    if (ok) setView('LOBBY');
  };

  const handleLeaveMulti = async () => {
    await mpRoom.leaveRoom();
    onBackToHub();
  };

  const header = (
    <header className="px-3 sm:px-5 py-2 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 flex-nowrap">
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <button
          type="button"
          onClick={() => (isMulti ? handleLeaveMulti() : onBackToHub())}
          className="h-9 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-black text-xs flex items-center gap-1 cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="hidden sm:inline">{isJa ? 'スタジオへ' : 'Studio'}</span>
        </button>
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-xl shrink-0">💣</span>
          <h1 className="font-black text-sm sm:text-base truncate">
            {isJa ? (
              <>
                3Dタイピング<ruby>爆弾<rt>ばくだん</rt></ruby>
              </>
            ) : (
              '3D Typing Bomb'
            )}
          </h1>
        </div>
      </div>

      {view === 'PLAYING' && (
        <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
          <button
            type="button"
            onClick={() => setUse3D((v) => !v)}
            className={`h-9 px-2.5 rounded-xl text-xs font-black border cursor-pointer ${
              use3D
                ? 'bg-emerald-100 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
            }`}
          >
            {use3D ? '3D' : '2D'}
          </button>
          <button
            type="button"
            onClick={() => setShowKeyboard((v) => !v)}
            className={`h-9 px-2.5 rounded-xl text-xs font-black border cursor-pointer ${
              showKeyboard
                ? 'bg-rose-600 text-white border-rose-700'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700'
            }`}
          >
            <Keyboard className="w-4 h-4" />
          </button>
        </div>
      )}
    </header>
  );

  // =========================================================================
  // MULTI_SELECT (2-Column Landscape)
  // =========================================================================
  if (view === 'MULTI_SELECT') {
    return (
      <div className="h-[100dvh] w-full bg-gradient-to-br from-rose-50 via-amber-50/50 to-orange-50/50 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900 text-slate-900 dark:text-white flex flex-col overflow-hidden">
        {header}
        <main className="flex-1 min-h-0 p-4 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-4 max-w-4xl w-full mx-auto items-center">
          <section className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-rose-300 dark:border-rose-800 p-6 shadow-xl space-y-4">
            <div className="text-4xl">💣</div>
            <h2 className="text-xl font-black">
              {isJa ? 'へやをつくる（2〜5人）' : 'Create Bomb Room (2–5P)'}
            </h2>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
              {isJa
                ? '4けたのコードで友だちをしょうたいして、熱い爆弾パス対戦！'
                : 'Share a 4-digit code with classmates for a real-time hot-potato showdown!'}
            </p>
            <button
              type="button"
              onClick={handleCreateMulti}
              disabled={mpRoom.loading}
              className="w-full h-12 rounded-2xl bg-gradient-to-r from-rose-500 to-orange-500 hover:brightness-105 text-white font-black shadow-lg cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Play className="w-4 h-4" />
              <span>{mpRoom.loading ? (isJa ? '作成中...' : 'Creating...') : (isJa ? '部屋を作成' : 'Create Room')}</span>
            </button>
          </section>

          <section className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-amber-300 dark:border-amber-800 p-6 shadow-xl space-y-4">
            <div className="text-4xl">🔑</div>
            <h2 className="text-xl font-black">
              {isJa ? 'へやにはいる' : 'Join with 4-Digit Code'}
            </h2>
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="7000"
              className="w-full h-14 px-4 rounded-2xl bg-slate-100 dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 font-mono font-black text-3xl text-center tracking-[0.4em]"
            />
            {mpRoom.error && (
              <p className="text-xs font-black text-rose-600 dark:text-rose-400">
                {mpRoom.error}
              </p>
            )}
            <button
              type="button"
              onClick={handleJoinMulti}
              disabled={mpRoom.loading || joinCode.length !== 4}
              className="w-full h-12 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 hover:brightness-105 text-white font-black shadow-lg cursor-pointer disabled:opacity-50"
            >
              {isJa ? 'さんかする！' : 'Join Room!'}
            </button>
          </section>
        </main>
      </div>
    );
  }

  // =========================================================================
  // LOBBY (2-Column Landscape, 5 Slots)
  // =========================================================================
  if (view === 'LOBBY') {
    const canStart = mpRoom.isHost && activePlayers.length >= 2;
    return (
      <div className="h-[100dvh] w-full bg-gradient-to-br from-rose-50 via-amber-50/50 to-orange-50/50 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900 text-slate-900 dark:text-white flex flex-col overflow-hidden">
        {header}
        <main className="flex-1 min-h-0 p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-2 gap-4 max-w-5xl w-full mx-auto items-stretch">
          <section className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-rose-300 dark:border-rose-800 p-6 shadow-xl flex flex-col items-center justify-center gap-4 text-center">
            <div className="text-xs font-black uppercase tracking-wider text-rose-600 dark:text-rose-400">
              {isJa ? 'へやコード' : 'ROOM CODE'}
            </div>
            <div className="font-mono font-black text-6xl tracking-[0.2em] text-slate-900 dark:text-white">
              {mpRoom.roomCode || '----'}
            </div>
            <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
              {activePlayers.length} / {BOMB_MAX_PLAYERS} {isJa ? '人参加中' : 'players joined'}
            </div>
            {mpRoom.isHost ? (
              <button
                type="button"
                onClick={() => mpRoom.startMatch()}
                disabled={!canStart}
                className="w-full max-w-xs h-14 rounded-2xl bg-gradient-to-r from-rose-500 to-orange-500 text-white font-black text-lg shadow-xl cursor-pointer disabled:opacity-50"
              >
                {canStart
                  ? isJa ? 'スタート！' : 'START MATCH!'
                  : isJa ? 'あと1人まっています...' : 'Need at least 2 players'}
              </button>
            ) : (
              <div className="px-4 py-2 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 font-black text-sm">
                {isJa ? 'ホストのスタート待ち…' : 'Waiting for host to start…'}
              </div>
            )}
          </section>

          <section className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 p-5 shadow-xl flex flex-col gap-2.5">
            <div className="flex items-center gap-2 font-black text-sm">
              <Users className="w-4 h-4 text-rose-500" />
              <span>{isJa ? 'さんかメンバー' : 'Circle Players'}</span>
            </div>
            <div className="space-y-2 flex-1">
              {Array.from({ length: BOMB_MAX_PLAYERS }).map((_, idx) => {
                const p = activePlayers[idx];
                return (
                  <div
                    key={p ? p.id : `empty_${idx}`}
                    className={`h-12 px-3 rounded-2xl border-2 flex items-center gap-3 ${
                      p
                        ? 'border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30'
                        : 'border-dashed border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40'
                    }`}
                  >
                    {p ? (
                      <>
                        <span
                          className="w-4 h-4 rounded-full border border-white shadow shrink-0"
                          style={{ backgroundColor: p.appearance.shirtColor }}
                        />
                        <span className="font-black text-sm truncate flex-1">{p.nickname}</span>
                        <span className="text-xs font-bold">{p.isMe ? (isJa ? 'あなた' : 'YOU') : ''}</span>
                      </>
                    ) : (
                      <span className="text-xs font-bold text-slate-400">
                        {isJa ? `あきスロット ${idx + 1}` : `Open Seat ${idx + 1}`}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </main>
      </div>
    );
  }

  // =========================================================================
  // RESULTS (2-Column Landscape Podium)
  // =========================================================================
  if (view === 'RESULTS') {
    const standings = [...activePlayers].sort((a, b) => {
      if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
      if (a.hearts !== b.hearts) return b.hearts - a.hearts;
      return b.defuses - a.defuses;
    });
    const me = activePlayers.find((p) => p.id === myId);
    const won = activeMatch?.winnerId === myId;
    const totalAttempts = Math.max(0, correctKeys + mistakes);
    const accuracy = totalAttempts === 0 ? 100 : Math.round((correctKeys / totalAttempts) * 100);

    return (
      <div className="h-[100dvh] w-full bg-gradient-to-br from-rose-50 via-amber-50/50 to-orange-50/50 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900 text-slate-900 dark:text-white flex flex-col overflow-hidden">
        {header}
        <main className="flex-1 min-h-0 p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-2 gap-4 max-w-5xl w-full mx-auto items-stretch">
          <section className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-amber-300 dark:border-amber-700 p-5 shadow-xl flex flex-col justify-between gap-4">
            <div className="text-center space-y-2">
              <div className="text-6xl">{won ? '🏆' : '💥'}</div>
              <h2 className="text-2xl sm:text-3xl font-black">
                {won
                  ? isJa ? 'サバイバル優勝！' : 'VICTORY!'
                  : isJa ? 'バトル終了！' : 'Match Complete!'}
              </h2>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800 p-3 text-center">
                <div className="text-[11px] font-black text-slate-500">{isJa ? '解除数' : 'Defuses'}</div>
                <div className="font-mono font-black text-2xl text-emerald-600 dark:text-emerald-400">
                  {me?.defuses ?? 0}
                </div>
              </div>
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800 p-3 text-center">
                <div className="text-[11px] font-black text-slate-500">{isJa ? 'スピード' : 'Power'}</div>
                <div className="font-mono font-black text-2xl text-amber-500">
                  {me?.powerThrows ?? 0}
                </div>
              </div>
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800 p-3 text-center">
                <div className="text-[11px] font-black text-slate-500">{isJa ? 'せいかくさ' : 'Acc'}</div>
                <div className="font-mono font-black text-2xl text-sky-600 dark:text-sky-400">
                  {accuracy}%
                </div>
              </div>
            </div>

            {savedMeta && (
              <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300/80 dark:border-amber-700 p-3 flex items-center justify-around font-black text-sm">
                <span className="text-indigo-700 dark:text-indigo-300">✨ +{savedMeta.xpEarned} XP</span>
                <span className="text-amber-700 dark:text-amber-300">💰 +{savedMeta.goldEarned} Gold</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              {(!isMulti || mpRoom.isHost) && (
                <button
                  type="button"
                  onClick={() => {
                    if (isMulti) {
                      const deck = buildTypingDeck({
                        course: activeCourse,
                        difficulty: activeDifficulty,
                        count: 30,
                        vocabItems,
                        grade: activeGrade,
                        resolveImage,
                      });
                      mpRoom.rematchMatch(deck, { course: activeCourse, difficulty: activeDifficulty });
                    } else {
                      handleRestartSolo();
                    }
                  }}
                  className="h-12 rounded-2xl bg-gradient-to-r from-rose-500 to-orange-500 text-white font-black text-sm shadow-lg cursor-pointer flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>{isJa ? 'もう1回！' : 'Play Again!'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => (isMulti ? handleLeaveMulti() : onBackToHub())}
                className="h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-black text-sm cursor-pointer"
              >
                {isJa ? 'スタジオへ' : 'Back to Studio'}
              </button>
            </div>
          </section>

          <section className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 p-5 shadow-xl flex flex-col gap-3">
            <h3 className="font-black text-base flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500" />
              <span>{isJa ? 'ランキング' : 'Final Standings'}</span>
            </h3>
            <div className="space-y-2 flex-1">
              {standings.map((p, idx) => (
                <div
                  key={p.id}
                  className={`p-3 rounded-2xl border flex items-center gap-3 ${
                    idx === 0
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700'
                      : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <span className="font-mono font-black text-lg w-7 text-center">
                    {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : idx + 1}
                  </span>
                  <span className="font-black text-sm flex-1 truncate">{p.nickname}</span>
                  <span className="text-xs font-bold">{p.eliminated ? '💀' : '❤️'.repeat(p.hearts)}</span>
                  <span className="font-mono font-black text-xs text-emerald-600 dark:text-emerald-400">
                    {p.defuses} {isJa ? '解除' : 'def'}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </main>
      </div>
    );
  }

  // =========================================================================
  // PLAYING ARENA (3D Schoolyard Bomb Circle + Fuse Bar + Prompt + Keyboard)
  // =========================================================================
  const aliveOpponents = activePlayers.filter((p) => !p.isMe && !p.eliminated && p.online !== false);
  const canAimTarget = aliveOpponents.length >= 2;
  const currentHolder = activePlayers.find((p) => p.id === activeMatch?.holderId);

  const fallback2D = (
    <section className="rounded-2xl bg-slate-800 dark:bg-slate-900 border-2 border-slate-700 p-3 flex items-center justify-around gap-2 min-h-[120px]">
      {activePlayers.map((p) => {
        const isHolder = p.id === activeMatch?.holderId;
        return (
          <button
            key={p.id}
            type="button"
            onClick={() => canAimTarget && !p.isMe && !p.eliminated && setSelectedTargetId(p.id)}
            className={`px-3 py-2 rounded-2xl border-2 text-center transition ${
              isHolder
                ? 'border-amber-400 bg-rose-600 text-white scale-105'
                : selectedTargetId === p.id
                  ? 'border-amber-300 bg-rose-900/60 text-white'
                  : 'border-slate-600 bg-slate-700/70 text-white'
            } ${p.eliminated ? 'opacity-40' : ''}`}
          >
            <div className="text-2xl">{isHolder ? '💣' : p.eliminated ? '💀' : p.avatar}</div>
            <div className="text-[11px] font-black truncate max-w-[72px]">{p.nickname}</div>
            <div className="text-[10px]">{p.eliminated ? 'OUT' : '❤️'.repeat(p.hearts)}</div>
          </button>
        );
      })}
    </section>
  );

  return (
    <div className="h-[100dvh] w-full bg-gradient-to-br from-rose-50 via-amber-50/40 to-orange-50/40 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900 text-slate-900 dark:text-white flex flex-col overflow-hidden select-none">
      {header}

      <main className="flex-1 min-h-0 flex flex-col justify-between gap-2 p-2.5 sm:p-3 max-w-6xl w-full mx-auto overflow-hidden">
        {/* 3D Hot-Potato Circle Stage */}
        <div className="shrink-0">
          {use3D ? (
            <Classroom3DErrorBoundary fallback={fallback2D}>
              <TypingBomb3DStage
                players={activePlayers}
                holderId={activeMatch?.holderId || myId}
                prevHolderId={activeMatch?.prevHolderId || null}
                passSeq={activeMatch?.passSeq || 0}
                phase={activeMatch?.phase || 'ACTIVE'}
                fuseRemainingRatio={fuseRemainingRatio}
                lastPowerThrow={Boolean(activeMatch?.lastPowerThrow)}
                selectedTargetId={selectedTargetId}
                onSelectTarget={setSelectedTargetId}
                canAimTarget={canAimTarget}
                schoolShortName={schoolShortName}
                className={
                  showKeyboard
                    ? 'h-[155px] sm:h-[185px] md:h-[205px]'
                    : 'h-[240px] sm:h-[300px]'
                }
              />
            </Classroom3DErrorBoundary>
          ) : (
            fallback2D
          )}
        </div>

        {/* Fuse Progress Bar */}
        <div className="shrink-0 flex items-center gap-2.5 px-1">
          <Flame
            className={`w-5 h-5 shrink-0 ${
              fuseRemainingRatio < 0.35 ? 'text-rose-500 animate-bounce' : 'text-amber-500'
            }`}
          />
          <div className="flex-1 h-3.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden border border-slate-300 dark:border-slate-700">
            <div
              className={`h-full transition-all duration-75 ${
                fuseRemainingRatio < 0.3
                  ? 'bg-gradient-to-r from-rose-600 to-red-500'
                  : fuseRemainingRatio < 0.6
                    ? 'bg-gradient-to-r from-amber-500 to-orange-500'
                    : 'bg-gradient-to-r from-emerald-400 to-lime-500'
              }`}
              style={{ width: `${Math.max(2, fuseRemainingRatio * 100)}%` }}
            />
          </div>
          <span className="font-mono font-black text-sm w-12 text-right tabular-nums">
            {fuseRemainingSec}s
          </span>
        </div>

        {/* Central Prompt Card (Urgent My-Turn vs Watching) */}
        <section
          className={`flex-1 min-h-0 rounded-3xl border-4 px-4 sm:px-6 py-2.5 flex items-center justify-center shadow-xl overflow-hidden transition ${
            activeMatch?.phase === 'EXPLODING'
              ? 'bg-orange-100 dark:bg-orange-950/60 border-orange-500'
              : isMyTurn
                ? 'bg-white dark:bg-slate-900 border-rose-500 ring-4 ring-rose-400/30'
                : 'bg-white/80 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800'
          }`}
        >
          {activeMatch?.phase === 'EXPLODING' ? (
            <div className="text-center space-y-1">
              <div className="text-4xl sm:text-5xl">💥</div>
              <div className="font-black text-xl sm:text-2xl text-orange-700 dark:text-orange-300">
                {activePlayers.find((p) => p.id === activeMatch.lastExplodedId)?.nickname || ''}{' '}
                {isJa ? 'に命中！' : 'GOT BLASTED!'}
              </div>
            </div>
          ) : isMyTurn && currentPrompt ? (
            <div className="w-full flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-6">
              <div className="flex sm:flex-col items-center gap-2 shrink-0">
                {currentPrompt.imageUrl ? (
                  <button
                    type="button"
                    onClick={() =>
                      !currentPrompt.isRomaji &&
                      !currentPrompt.isMath &&
                      !isMuted &&
                      playWordAudio(currentPrompt.audioUrl || undefined, currentPrompt.canonicalTarget).catch(() => {})
                    }
                    className="w-16 h-16 sm:w-24 sm:h-24 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-1.5 flex items-center justify-center cursor-pointer"
                  >
                    <img
                      src={currentPrompt.imageUrl}
                      alt={currentPrompt.displayText}
                      className="w-full h-full object-contain"
                      draggable={false}
                    />
                  </button>
                ) : (
                  <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center justify-center text-3xl sm:text-4xl">
                    {currentPrompt.emoji || '💣'}
                  </div>
                )}
                {currentPrompt.japanese && (
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-black truncate max-w-[160px]">
                    {currentPrompt.japanese}
                  </span>
                )}
              </div>

              <div className="flex flex-col items-center sm:items-start gap-1.5 min-w-0 text-center sm:text-left">
                <div className="flex items-center gap-1.5 text-[11px] font-black text-rose-600 dark:text-rose-400">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>{isJa ? 'うってなげ返せ！' : 'TYPE TO DEFUSE & PASS!'}</span>
                  {selectedTargetId && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200">
                      🎯 {activePlayers.find((p) => p.id === selectedTargetId)?.nickname}
                    </span>
                  )}
                </div>

                {currentPrompt.isRomaji && currentPrompt.hiragana && (
                  <div className="text-xl sm:text-3xl font-black text-slate-900 dark:text-white leading-tight">
                    {currentPrompt.hiragana}
                  </div>
                )}
                {currentPrompt.isMath && (
                  <div className="text-xl sm:text-3xl font-black text-slate-900 dark:text-white leading-tight">
                    {currentPrompt.displayText}
                  </div>
                )}

                <div className="font-mono font-black text-2xl sm:text-4xl lg:text-5xl tracking-wider leading-tight break-all">
                  <span className="text-emerald-500 dark:text-emerald-400">
                    {displayParts.typed.replace(/ /g, '␣')}
                  </span>
                  {displayParts.nextKey && (
                    <span className="inline-block px-1 mx-0.5 rounded-xl bg-amber-300 dark:bg-amber-400 text-slate-950 border-b-4 border-amber-600">
                      {currentPrompt.isMath ? '?' : displayParts.nextKey === ' ' ? '␣' : displayParts.nextKey}
                    </span>
                  )}
                  <span className="text-slate-300 dark:text-slate-600">
                    {currentPrompt.isMath
                      ? displayParts.remainingAfterNext.replace(/./g, '?')
                      : displayParts.remainingAfterNext.replace(/ /g, '␣')}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center space-y-1">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 font-black text-xs text-slate-600 dark:text-slate-300">
                <Zap className="w-3.5 h-3.5 text-amber-500" />
                <span>
                  {currentHolder
                    ? isJa
                      ? `${currentHolder.nickname} が解除中…`
                      : `${currentHolder.nickname} is holding the bomb…`
                    : isJa
                      ? 'じゅんび中…'
                      : 'Get ready…'}
                </span>
              </div>
              {canAimTarget && (
                <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  {isJa
                    ? '上の 🎯 ボタンで次に投げる相手を選べるよ！'
                    : 'Tap 🎯 on an opponent above to lock your next pass!'}
                </p>
              )}
              {!isMuted && (
                <div className="sr-only">
                  <Volume2 />
                </div>
              )}
            </div>
          )}
        </section>

        {/* Shared Touch Keyboard */}
        {showKeyboard && (
          <section className={`shrink-0 ${!isMyTurn ? 'opacity-50 pointer-events-none' : ''}`}>
            <TypingKeyboard
              activeKey={isMyTurn ? displayParts.nextKey : ''}
              showNextKeyHint={isMyTurn && settings.showNextKeyHint && !currentPrompt?.isMath}
              showFingerColors={settings.showFingerColors}
              showHyphenKey={needsHyphen}
              showNumberRow={needsNumberRow}
              showSpaceKey={needsSpace}
              lastPressedKey={lastPressedKey}
              lastKeyMatched={lastKeyMatched}
              onKeyTap={handleKeyInput}
              compact
            />
          </section>
        )}
      </main>
    </div>
  );
};
