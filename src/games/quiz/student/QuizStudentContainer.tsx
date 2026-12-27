import React, { useState, useEffect, useCallback, useMemo, Suspense } from 'react';
import { useQuizRoom } from '../useQuizRoom';
import { getServerTime, safeGet } from '@/services/rtdbSafe';
import { TeamId, QuizQuestion, QuizResponse } from '../types';
import { QuizStudentJoin } from './QuizStudentJoin';
import { QuizStudentLobby } from './QuizStudentLobby';
import { QuizStudentQuestion } from './QuizStudentQuestion';
import { QuizStudentFeedback } from './QuizStudentFeedback';
import { QuizStudentGameOver } from './QuizStudentGameOver';
import { Trophy, ArrowLeft, AlertCircle } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { soundEffects } from '@/services/soundEffects';
import { personalizeQuestion } from '../optionOrder';
import { roomHasAudioPrompts } from '../core/quizEngine';

const QuizStudentGrandPrix3D = React.lazy(() =>
  import('./QuizStudentGrandPrix3D').then((m) => ({ default: m.QuizStudentGrandPrix3D }))
);
const QuizStudentTugOfWar = React.lazy(() =>
  import('./QuizStudentTugOfWar').then((m) => ({ default: m.QuizStudentTugOfWar }))
);
const QuizStudentTamaire = React.lazy(() =>
  import('./QuizStudentTamaire').then((m) => ({ default: m.QuizStudentTamaire }))
);
const AnticipationStudentContainer = React.lazy(() =>
  import('@/games/anticipation').then((m) => ({ default: m.AnticipationStudentContainer }))
);
const TownNavigatorStudentContainer = React.lazy(() =>
  import('@/games/town_navigator/TownNavigatorStudentContainer').then((m) => ({ default: m.TownNavigatorStudentContainer }))
);
const TownMapSketchStudent = React.lazy(() =>
  import('@/games/town_navigator/TownMapSketchStudent').then((m) => ({ default: m.TownMapSketchStudent }))
);
const ParfaitPizzaStudentContainer = React.lazy(() =>
  import('@/games/parfait_pizza').then((m) => ({ default: m.ParfaitPizzaStudentContainer }))
);
const SkyRallyStudentContainer = React.lazy(() =>
  import('@/games/sky_rally/SkyRallyStudentContainer').then((m) => ({ default: m.SkyRallyStudentContainer }))
);

interface QuizStudentContainerProps {
  initialPin?: string;
  onExit: () => void;
}

export const QuizStudentContainer: React.FC<QuizStudentContainerProps> = ({
  initialPin = '',
  onExit
}) => {
  const { t } = useLanguage();
  const [pin, setPin] = useState<string | null>(() => {
    if (initialPin) return initialPin;
    try {
      return sessionStorage.getItem('activeQuizRoomCode') || localStorage.getItem('activeQuizRoomCode') || null;
    } catch {
      return null;
    }
  });
  const [playerId, setPlayerId] = useState<string | null>(() => {
    try {
      const savedPin = sessionStorage.getItem('activeQuizRoomCode') || localStorage.getItem('activeQuizRoomCode');
      if (initialPin && savedPin && initialPin !== savedPin) {
        return null;
      }
      return sessionStorage.getItem('activeQuizPlayerId') || localStorage.getItem('activeQuizPlayerId') || null;
    } catch {
      return null;
    }
  });
  const [nickname, setNickname] = useState<string | null>(() => {
    try {
      const savedPin = sessionStorage.getItem('activeQuizRoomCode') || localStorage.getItem('activeQuizRoomCode');
      if (initialPin && savedPin && initialPin !== savedPin) {
        return null;
      }
      return sessionStorage.getItem('activeQuizNickname') || localStorage.getItem('activeQuizNickname') || null;
    } catch {
      return null;
    }
  });
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [answeredQuestionIndex, setAnsweredQuestionIndex] = useState<number | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [localKartThemeOverride, setLocalKartThemeOverride] = useState<string | undefined>(undefined);
  const questionReceivedAtRef = React.useRef<number>(getServerTime());
  const lastSeenQuestionIndexRef = React.useRef<number | null>(null);
  const wasInRoomRef = React.useRef<string | null>(null);
  const justJoinedAtRef = React.useRef<number>(0);

  const {
    room,
    loading,
    error: roomError,
    joinRoom,
    updateKartTheme,
    updatePlayerProfile,
    submitAnswer,
    submitSprintAnswer,
    leaveRoom,
    claimRoomAttendanceNumber
  } = useQuizRoom(pin || undefined, { isStudent: true, playerId: playerId || undefined });

  const handleSelectKartTheme = useCallback(async (themeId: string) => {
    setLocalKartThemeOverride(themeId);
    await updateKartTheme(themeId);
  }, [updateKartTheme]);

  // Automatically engage Quiet Classroom Mode while in multiplayer student mode
  // (caps iPad tap sounds to 0.04 whisper and keeps teacher/TV audio dominant)
  useEffect(() => {
    soundEffects.setQuietClassroomMode(true);
    return () => {
      soundEffects.setQuietClassroomMode(false);
    };
  }, []);

  // Track whether this player was actually observed in the current room
  useEffect(() => {
    if (playerId && room && room.players?.[playerId]) {
      wasInRoomRef.current = `${room.code}:${playerId}`;
    }
  }, [playerId, room]);

  // Check if player was kicked by host (RTDB deletes `players` key completely when the last player is kicked)
  useEffect(() => {
    if (playerId && room && room.status !== 'CLOSED' && !room.players?.[playerId]) {
      const wasInThisRoom = wasInRoomRef.current === `${room.code}:${playerId}`;
      if (!wasInThisRoom && Date.now() - justJoinedAtRef.current < 4000) {
        return;
      }
      if (wasInThisRoom) {
        setJoinError(t('You were removed by the teacher. Please join again.', '先生によって退室させられました。もう一度参加してください。'));
        setPin(null);
      }
      try {
        localStorage.removeItem('activeQuizRoomCode');
        localStorage.removeItem('activeQuizPlayerId');
        localStorage.removeItem('activeQuizNickname');
        sessionStorage.removeItem('activeQuizRoomCode');
        sessionStorage.removeItem('activeQuizPlayerId');
        sessionStorage.removeItem('activeQuizNickname');
      } catch {}
      wasInRoomRef.current = null;
      setPlayerId(null);
      setSelectedOptionId(null);
    }
  }, [playerId, room, t]);

  // Clean up session if room is CLOSED
  useEffect(() => {
    if (room && room.status === 'CLOSED') {
      try {
        localStorage.removeItem('activeQuizRoomCode');
        localStorage.removeItem('activeQuizPlayerId');
        localStorage.removeItem('activeQuizNickname');
        sessionStorage.removeItem('activeQuizRoomCode');
        sessionStorage.removeItem('activeQuizPlayerId');
        sessionStorage.removeItem('activeQuizNickname');
      } catch {}
    }
  }, [room?.status]);

  // Handle joining a room
  const handleJoin = useCallback(async (code: string, nick: string, teamId?: TeamId, attendanceNumber?: number) => {
    setJoinError(null);
    const result = await joinRoom(code, nick, teamId, attendanceNumber);
    if (result.success && result.playerId) {
      justJoinedAtRef.current = Date.now();
      setPin(code);
      setPlayerId(result.playerId);
      setNickname(nick);
      try {
        localStorage.setItem('activeQuizRoomCode', code);
        localStorage.setItem('activeQuizPlayerId', result.playerId);
        localStorage.setItem('activeQuizNickname', nick);
        sessionStorage.setItem('activeQuizRoomCode', code);
        sessionStorage.setItem('activeQuizPlayerId', result.playerId);
        sessionStorage.setItem('activeQuizNickname', nick);
      } catch {}
    } else {
      setJoinError(result.error || t('Could not enter the room. Please check the PIN.', '部屋に入れませんでした。PINコードを確認してください。'));
    }
  }, [joinRoom, t]);

  // Handle answering current question with client-side measured elapsed time
  const handleAnswer = useCallback(async (optionId: string) => {
    if (!playerId || !room || !room.currentQuestion) return;
    const hostStartTime = room.currentQuestion.startTime || 0;
    const timeLimit = room.currentQuestion.timeLimitMs || 15000;
    // Calculate server-synchronized elapsed time strictly against hostStartTime to prevent iPad sleep drift
    const clientTimeTakenMs = hostStartTime > 0
      ? Math.min(timeLimit, Math.max(100, getServerTime() - hostStartTime))
      : 1000;

    setSelectedOptionId(optionId);
    setAnsweredQuestionIndex(room.currentQuestionIndex);
    await submitAnswer(playerId, optionId, clientTimeTakenMs);
  }, [playerId, room, submitAnswer]);

  // Handle leaving
  const handleLeave = useCallback(async () => {
    if (playerId) {
      await leaveRoom(playerId);
    }
    try {
      localStorage.removeItem('activeQuizRoomCode');
      localStorage.removeItem('activeQuizPlayerId');
      localStorage.removeItem('activeQuizNickname');
      sessionStorage.removeItem('activeQuizRoomCode');
      sessionStorage.removeItem('activeQuizPlayerId');
      sessionStorage.removeItem('activeQuizNickname');
    } catch {}
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('pin');
      url.searchParams.delete('room');
      window.history.replaceState({}, '', url.pathname + (url.search ? url.search : ''));
    } catch {
      // Ignore
    }
    onExit();
  }, [playerId, leaveRoom, onExit]);

  // Reset or restore answer state when question changes.
  // Crucial: decoupled from classmate responses to avoid O(N^2) render storm!
  useEffect(() => {
    let isActive = true;
    if (room && room.status === 'QUESTION') {
      if (lastSeenQuestionIndexRef.current !== room.currentQuestionIndex) {
        const targetIdx = room.currentQuestionIndex;
        lastSeenQuestionIndexRef.current = targetIdx;
        questionReceivedAtRef.current = getServerTime();

        const existingResp = playerId ? room.responses?.[playerId] : undefined;
        if (existingResp) {
          setSelectedOptionId(existingResp.answerId);
          setAnsweredQuestionIndex(targetIdx);
        } else if (playerId && pin) {
          safeGet<QuizResponse>(`roomResponses/${pin}/${playerId}`).then((r) => {
            if (!isActive || lastSeenQuestionIndexRef.current !== targetIdx) return;
            if (r) {
              setSelectedOptionId(r.answerId);
              setAnsweredQuestionIndex(targetIdx);
            } else {
              setSelectedOptionId(null);
              setAnsweredQuestionIndex(null);
            }
          });
        } else {
          setSelectedOptionId(null);
          setAnsweredQuestionIndex(null);
        }
      }
    } else if (room && room.status !== 'QUESTION') {
      lastSeenQuestionIndexRef.current = null;
    }
    return () => {
      isActive = false;
    };
  }, [room?.status, room?.currentQuestionIndex, playerId, pin]);

  // Resynchronize clock when iPad cover opens / tab becomes visible
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        questionReceivedAtRef.current = getServerTime();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  // Normalize questions array unconditionally before any early returns (Rules of Hooks)
  const cachedQuestionsRef = React.useRef<{ key: string; list: QuizQuestion[] }>({ key: '', list: [] });
  const sharedStudentQuestions: QuizQuestion[] = useMemo(() => {
    if (!room?.questions) return [];
    const raw = room.questions;
    const entries = Array.isArray(raw) ? raw : (Object.values(raw) as QuizQuestion[]);
    const key = `${entries.length}_${entries[0]?.targetWordId || ''}_${entries[entries.length - 1]?.targetWordId || ''}`;
    if (key === cachedQuestionsRef.current.key && cachedQuestionsRef.current.list.length > 0) {
      return cachedQuestionsRef.current.list;
    }
    const list = [...entries].sort((a, b) => (a.questionIndex ?? 0) - (b.questionIndex ?? 0));
    cachedQuestionsRef.current = { key, list };
    return list;
  }, [room?.questions]);

  // Private answer layout per student (seeded by room + player so it survives reloads).
  const layoutSeed = `${pin || room?.code || 'room'}:${playerId || 'anon'}`;
  const studentQuestions: QuizQuestion[] = useMemo(
    () => sharedStudentQuestions.map((q) => personalizeQuestion(q, layoutSeed)),
    [sharedStudentQuestions, layoutSeed]
  );
  const personalCurrentQuestion = useMemo(
    () => (room?.currentQuestion ? personalizeQuestion(room.currentQuestion, layoutSeed) : room?.currentQuestion),
    [room?.currentQuestion, layoutSeed]
  );

  const cachedRosterRef = React.useRef<{ key: string; list: { id: string; nickname: string; team: 'red' | 'white' }[] }>({
    key: '',
    list: []
  });
  const tamaireStudentRoster = useMemo(() => {
    const rawPlayers = room?.players;
    if (!rawPlayers) {
      if (cachedRosterRef.current.key !== '') {
        cachedRosterRef.current = { key: '', list: [] };
      }
      return cachedRosterRef.current.list;
    }
    const entries = Object.values(rawPlayers);
    const key = entries
      .map((p) => `${p.id}:${p.nickname || 'Student'}:${p.teamId === 'team_white' ? 'white' : 'red'}`)
      .sort()
      .join('|');
    if (key === cachedRosterRef.current.key) {
      return cachedRosterRef.current.list;
    }
    const list = entries.map((p) => ({
      id: p.id,
      nickname: p.nickname || 'Student',
      team: (p.teamId === 'team_white' ? 'white' : 'red') as 'red' | 'white'
    }));
    cachedRosterRef.current = { key, list };
    return list;
  }, [room?.players]);

  // If not joined yet or no player ID
  if (!playerId || !room) {
    if (loading && pin && playerId) {
      return (
        <div className="min-h-dvh bg-slate-100 dark:bg-slate-950 flex flex-col items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 max-w-sm w-full text-center shadow-2xl border-2 border-slate-200 dark:border-slate-800 animate-pulse">
            <div className="text-4xl mb-3">🔄</div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white mb-1">
              {t('Reconnecting...', '再接続中...')}
            </h2>
            <p className="text-xs font-bold text-slate-600 dark:text-slate-400">
              {t('Rejoining quiz room...', 'クイズルームに復帰しています...')}
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-dvh w-full bg-slate-100 dark:bg-slate-950 flex flex-col items-center justify-start sm:justify-center p-3 sm:p-4 md:p-6 overflow-y-auto overscroll-contain">
        <QuizStudentJoin
          initialPin={initialPin || pin || ''}
          existingRoom={room}
          onJoin={handleJoin}
          onCancel={onExit}
          loading={loading}
          error={joinError || roomError}
        />
      </div>
    );
  }

  // Active player in room
  const currentPlayer = {
    ...(room.players?.[playerId] || {
      id: playerId,
      nickname: nickname || 'Player',
      score: 0,
      currentStreak: 0,
      maxStreak: 0,
      correctCount: 0,
      totalAnswered: 0,
      fastestTimeMs: 999999,
      joinedAt: 0,
      answers: {}
    }),
    ...(localKartThemeOverride ? { kartTheme: localKartThemeOverride } : {})
  };

  // If room was closed by teacher
  if (room.status === 'CLOSED') {
    return (
      <div className="min-h-dvh bg-slate-100 dark:bg-slate-950 flex flex-col items-center justify-center p-4">
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 max-w-sm w-full text-center shadow-2xl border-4 border-slate-200 dark:border-slate-800">
          <div className="w-16 h-16 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto mb-4">
            <AlertCircle size={32} />
          </div>
          <h2 className="text-xl font-black text-slate-900 dark:text-white mb-2">
            {t('Room has ended', 'ルームが終了しました')}
          </h2>
          <p className="text-xs font-bold text-slate-600 dark:text-slate-400 mb-6">
            {t('The teacher has closed the quiz room. Great effort today!', '先生がクイズルームを終了しました。おつかれさまでした！')}
          </p>
          <button
            onClick={handleLeave}
            className="w-full py-3.5 rounded-2xl font-black text-sm text-white bg-purple-600 hover:bg-purple-500 active:scale-98 transition-all"
          >
            {t('Return to Portal', 'ポータルにもどる')}
          </button>
        </div>
      </div>
    );
  }

  const isGameplayScreen = room.status === 'QUESTION' || room.status === 'REVEAL' || room.status === 'SPRINT_RACE' || room.status === 'GRAND_PRIX_3D' || room.status === 'TUG_OF_WAR' || room.status === 'TAMAIRE' || room.status === 'VOLLEYBALL' || room.status === 'ANTICIPATION' || room.status === 'TOWN_NAVIGATOR' || room.status === 'PARFAIT_PIZZA' || room.status === 'SKY_RALLY';

  // ==========================================================================
  // [ANTIGRAVITY REFACTOR]: Unified Arcade Answer & Telemetry Adapter Callback
  // WHAT CHANGED:
  // Consolidated 5 identical inline `onAnswer={async (...) => submitSprintAnswer(...)}`
  // closures (GrandPrix3D, GrandPrix3D 2D fallback, Sprint, TugOfWar, Volleyball)
  // into a single `handleArcadeAnswer` adapter handler.
  // WHY:
  // Eliminates ~115 lines of duplicated callback boilerplate in `QuizStudentContainer`
  // and ensures all arcade modes route through the 8 Hz spoke-throttled
  // `submitSprintAnswer` pipeline.
  // ==========================================================================
  const handleArcadeAnswer = async (
    questionIndex: number,
    optionId: string,
    isCorrect: boolean,
    timeTakenMs: number,
    pointsEarned: number,
    newSprintProgress?: number,
    isFinished?: boolean,
    finishTimeMs?: number,
    cumulativeStats?: any,
    incorrectAttempts?: number
  ) => {
    if (!playerId) return;
    await submitSprintAnswer(
      playerId,
      questionIndex,
      optionId,
      isCorrect,
      timeTakenMs,
      pointsEarned,
      newSprintProgress,
      isFinished,
      finishTimeMs,
      cumulativeStats,
      incorrectAttempts
    );
  };

  const is3DGrandPrixMode =
    room.gamePlayType === 'GRAND_PRIX_3D' || room.gamePlayType === 'SPRINT_RACE';

  const studentHasAudioPrompt = roomHasAudioPrompts({
    hasAudioPrompt: room.hasAudioPrompt,
    questions: studentQuestions.length > 0 ? studentQuestions : room.questions,
  });

  const lazyModeFallback = (
    <div className="w-full h-full flex items-center justify-center p-6 text-center select-none">
      <div className="bg-white/95 dark:bg-slate-900/95 rounded-3xl p-6 shadow-2xl border-2 border-indigo-300 dark:border-indigo-800 flex items-center gap-3">
        <div className="w-6 h-6 rounded-full border-3 border-emerald-500 border-t-transparent animate-spin shrink-0" />
        <span className="text-sm font-black text-slate-800 dark:text-white">
          {t('Loading game stage...', 'ゲーム画面をよみこみ中...')}
        </span>
      </div>
    </div>
  );

  return (
    <div className={`w-full bg-slate-100 dark:bg-slate-950 flex flex-col items-center justify-center ${
      room.status === 'GRAND_PRIX_3D' ||
      room.status === 'SPRINT_RACE' ||
      (room.status === 'LOBBY' && is3DGrandPrixMode)
        ? 'fixed inset-0 z-50 w-screen h-dvh max-h-dvh overflow-hidden p-0'
        : isGameplayScreen
        ? 'fixed inset-0 z-50 w-screen h-dvh max-h-dvh overflow-hidden p-1 sm:p-2'
        : room.status === 'GAME_OVER'
        ? 'fixed inset-0 z-50 w-screen h-dvh max-h-dvh overflow-y-auto p-2 sm:p-4'
        : 'min-h-dvh p-2 sm:p-4'
    }`}>
      {/* 3D Suzuka Grand Prix Persistent Stage (Hot Pre-Warm in Lobby -> 0ms Instant Race Start!) */}
      {is3DGrandPrixMode &&
        (room.status === 'LOBBY' || room.status === 'GRAND_PRIX_3D' || room.status === 'SPRINT_RACE') &&
        studentQuestions.length > 0 && (
        <Suspense fallback={room.status === 'LOBBY' ? null : lazyModeFallback}>
          <QuizStudentGrandPrix3D
            key={`gp3d-student-session-${room.code || 'GP3D'}`}
            player={currentPlayer}
            allPlayers={room.players || {}}
            questions={studentQuestions}
            sprintSettings={room.sprintSettings}
            raceStartTime={room.raceStartTime || 0}
            raceFinishGraceStartTime={room.raceFinishGraceStartTime}
            hasAudioPrompt={studentHasAudioPrompt}
            isLobby={room.status === 'LOBBY'}
            onAnswer={handleArcadeAnswer}
            onLeave={handleLeave}
          />
        </Suspense>
      )}

      {/* 1. Lobby Waiting */}
      {room.status === 'LOBBY' && (
        <div className="relative z-20 w-full h-full flex-1 flex flex-col items-center justify-center p-2 sm:p-3 pointer-events-none">
          <QuizStudentLobby
            roomCode={room.code}
            subject={room.subject}
            schoolId={room.schoolId}
            classId={room.classId}
            player={currentPlayer}
            gamePlayType={room.gamePlayType}
            townActivityMode={(room as typeof room & { townState?: { activityMode?: string } }).townState?.activityMode}
            sprintSettings={room.sprintSettings}
            tugOfWarSettings={room.tugOfWarSettings}
            tamaireSettings={room.tamaireSettings || room.volleyballSettings}
            totalQuestions={room.totalQuestions}
            hasAudioPrompt={studentHasAudioPrompt}
            soundPingAt={room.soundPingAt}
            totalStudents={Object.keys(room.players || {}).length}
            onLeave={handleLeave}
            onUpdateKartTheme={handleSelectKartTheme}
            onUpdatePlayerProfile={updatePlayerProfile}
          />
        </div>
      )}

      {/* 2a. Tug of War Mode (Strategy Adapter) */}
      {room.status === 'TUG_OF_WAR' && studentQuestions.length > 0 && (
        <Suspense fallback={lazyModeFallback}>
          <QuizStudentTugOfWar
            key={`tug-${room.tugOfWarRound || 1}-${room.tugOfWarStartTime || 'active'}`}
            player={currentPlayer}
            questions={studentQuestions}
            raceStartTime={room.tugOfWarStartTime || room.raceStartTime || 0}
            tugOfWarSettings={room.tugOfWarSettings}
            tugOfWarFinished={room.tugOfWarFinished}
            onAnswer={handleArcadeAnswer}
            onLeave={handleLeave}
          />
        </Suspense>
      )}

      {/* 2c. Undokai Bean Bag Toss (Tamaire) Mode (Strategy Adapter) */}
      {(room.status === 'TAMAIRE' || room.status === 'VOLLEYBALL') && studentQuestions.length > 0 && (
        <Suspense fallback={lazyModeFallback}>
          <QuizStudentTamaire
            key={`tamaire-${room.tamaireStartTime || room.volleyballStartTime || 'active'}`}
            player={currentPlayer}
            questions={studentQuestions}
            raceStartTime={room.tamaireStartTime || room.volleyballStartTime || room.raceStartTime || 0}
            tamaireSettings={room.tamaireSettings || room.volleyballSettings}
            volleyballSettings={room.volleyballSettings}
            tamaireFinished={room.tamaireFinished ?? room.volleyballFinished}
            volleyballFinished={room.volleyballFinished}
            tamaireLiveState={room.tamaireLiveState || room.volleyballLiveState}
            volleyballLiveState={room.volleyballLiveState}
            redScore={(room.tamaireLiveState || room.volleyballLiveState)?.redScore}
            whiteScore={(room.tamaireLiveState || room.volleyballLiveState)?.whiteScore}
            studentRoster={tamaireStudentRoster}
            onAnswer={handleArcadeAnswer}
            onLeave={handleLeave}
          />
        </Suspense>
      )}

      {/* 2c2. Anticipation Sketch & Board Mode */}
      {room.status === 'ANTICIPATION' && (
        <Suspense fallback={lazyModeFallback}>
          <AnticipationStudentContainer
            room={room}
            player={currentPlayer}
            playerId={playerId}
            onLeave={handleLeave}
          />
        </Suspense>
      )}

      {/* 2c3. 3D Town Navigator Directions Race OR 2D Map Sketch & Trace Mode */}
      {room.status === 'TOWN_NAVIGATOR' && pin && playerId && (
        <Suspense fallback={lazyModeFallback}>
          {(room as typeof room & { townState?: { activityMode?: string } }).townState?.activityMode === 'MAP_SKETCH' ? (
            <TownMapSketchStudent
              roomCode={pin}
              playerId={playerId}
              nickname={currentPlayer?.nickname || 'Student'}
              onExit={handleLeave}
            />
          ) : (
            <TownNavigatorStudentContainer
              roomCode={pin}
              playerId={playerId}
              nickname={currentPlayer?.nickname || 'Student'}
              onExit={handleLeave}
            />
          )}
        </Suspense>
      )}

      {/* 2c4. 3D Parfait & Pizza Studio Mode */}
      {room.status === 'PARFAIT_PIZZA' && (
        <Suspense fallback={lazyModeFallback}>
          <ParfaitPizzaStudentContainer
            room={room}
            player={currentPlayer}
            playerId={playerId}
            onLeave={handleLeave}
          />
        </Suspense>
      )}

      {/* 2c5. 3D Town Sky Rally Flight Mode */}
      {room.status === 'SKY_RALLY' && pin && playerId && (
        <Suspense fallback={lazyModeFallback}>
          <SkyRallyStudentContainer
            roomCode={pin}
            playerId={playerId}
            nickname={currentPlayer?.nickname || 'Pilot'}
            onExit={handleLeave}
          />
        </Suspense>
      )}

      {/* 2d. Sprint/3D/Tug/Tamaire Loading Fallback */}
      {(room.status === 'SPRINT_RACE' || room.status === 'GRAND_PRIX_3D' || room.status === 'TUG_OF_WAR' || room.status === 'TAMAIRE' || room.status === 'VOLLEYBALL') && studentQuestions.length === 0 && (
        <div className="w-full max-w-md mx-auto p-6 text-center select-none animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 shadow-2xl border-4 border-indigo-200 dark:border-indigo-900 flex flex-col items-center">
            <div className="w-20 h-20 rounded-3xl bg-gradient-to-tr from-amber-500 to-rose-600 text-white flex items-center justify-center mx-auto mb-4 shadow-xl text-3xl font-black animate-bounce">
              🚩
            </div>
            <h2 className="text-xl font-black text-slate-900 dark:text-white mb-2">
              {t('Preparing match...', 'じゅんび中...')}
            </h2>
            <p className="text-xs font-bold text-slate-600 dark:text-slate-400 animate-pulse">
              {t('Loading questions. Please wait a moment...', 'もんだいを読み込んでいます。少々おまちください...')}
            </p>
          </div>
        </div>
      )}

      {/* 3. Classic Question View */}
      {room.status === 'QUESTION' && room.currentQuestion && (
        <QuizStudentQuestion
          question={personalCurrentQuestion || room.currentQuestion}
          ipadDisplayMode={room.ipadDisplayMode || 'EYES_UP'}
          teamId={currentPlayer.teamId}
          recallDelaySeconds={room.recallDelaySeconds}
          eliminateDistractors={room.eliminateDistractors}
          distractorEliminationMode={room.distractorEliminationMode}
          onAnswer={handleAnswer}
          alreadyAnsweredId={
            answeredQuestionIndex === room.currentQuestionIndex ? selectedOptionId || undefined : undefined
          }
          answeredCount={Object.keys(room.responses || {}).length}
          totalStudents={Object.keys(room.players || {}).length}
          playerAvatar={currentPlayer.avatar || '🐼'}
        />
      )}

      {/* 3b. Classic Question Loading Fallback */}
      {room.status === 'QUESTION' && !room.currentQuestion && (
        <div className="w-full max-w-md mx-auto p-6 text-center select-none animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 shadow-2xl border-4 border-purple-200 dark:border-purple-900 flex flex-col items-center">
            <div className="w-16 h-16 rounded-2xl bg-purple-100 dark:bg-purple-950 text-purple-600 dark:text-purple-300 flex items-center justify-center mx-auto mb-4 text-2xl font-black animate-spin">
              ❓
            </div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white mb-1">
              {t('Preparing question...', 'もんだいをじゅんび中...')}
            </h2>
            <p className="text-xs font-bold text-slate-600 dark:text-slate-400">
              {t('Waiting for teacher’s signal', '先生の合図をまっています')}
            </p>
          </div>
        </div>
      )}

      {/* 3. Reveal Feedback View */}
      {room.status === 'REVEAL' && (
        <QuizStudentFeedback
          player={currentPlayer}
          allPlayers={room.players || {}}
          question={room.currentQuestion}
        />
      )}

      {/* 4. Leaderboard View on iPad */}
      {room.status === 'LEADERBOARD' && (
        <div className="w-full max-w-md mx-auto p-6 text-center select-none animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 shadow-2xl border-4 border-slate-100 dark:border-slate-800">
            <div className="w-20 h-20 rounded-3xl bg-gradient-to-tr from-amber-400 to-orange-500 text-white flex items-center justify-center mx-auto mb-4 shadow-xl text-3xl font-black animate-pulse">
              🏆
            </div>
            <span className="text-xs font-black uppercase tracking-widest text-slate-600 dark:text-slate-400 block mb-1">
              {t('LEADERBOARD', 'ランキング')}
            </span>
            <h2 className="text-2xl font-black text-slate-900 dark:text-white mb-4">
              {t('Look at the front TV!', '前のテレビに注目！')}
            </h2>
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 mb-6">
              <span className="text-xs font-bold text-amber-700 dark:text-amber-400 block">{t('Current Score', '現在のスコア')}</span>
              <strong className="text-3xl font-black text-amber-600 dark:text-amber-300">
                {currentPlayer.score.toLocaleString()} pts
              </strong>
            </div>
            <p className="text-xs font-bold text-slate-600 dark:text-slate-400 animate-pulse">
              {t('Waiting for teacher to advance to next question...', '先生が次の問題へ進むのを待っています...')}
            </p>
          </div>
        </div>
      )}

      {/* 5. Game Over View */}
      {room.status === 'GAME_OVER' && (
        <QuizStudentGameOver
          player={currentPlayer}
          allPlayers={room.players || {}}
          awards={room.awardedBadges}
          questions={room.questions}
          totalQuestions={room.totalQuestions}
          roomCode={pin || room.code}
          schoolId={room.schoolId}
          classId={room.classId}
          recordRoster={room.recordRoster !== false}
          boundStudents={room.boundStudents}
          onClaimRoomNumber={claimRoomAttendanceNumber}
          onExit={handleLeave}
          sprintSettings={room.sprintSettings}
          podiumFinishers={room.podiumFinishers}
          gamePlayType={room.gamePlayType}
        />
      )}

      {/* Fallback for unrecognized status to prevent blank screen */}
      {!['LOBBY', 'SPRINT_RACE', 'GRAND_PRIX_3D', 'TUG_OF_WAR', 'TAMAIRE', 'VOLLEYBALL', 'ANTICIPATION', 'TOWN_NAVIGATOR', 'PARFAIT_PIZZA', 'SKY_RALLY', 'QUESTION', 'REVEAL', 'LEADERBOARD', 'GAME_OVER', 'CLOSED'].includes(room.status) && (
        <QuizStudentLobby
          roomCode={room.code}
          subject={room.subject}
          player={currentPlayer}
          gamePlayType={room.gamePlayType}
          sprintSettings={room.sprintSettings}
          tugOfWarSettings={room.tugOfWarSettings}
          tamaireSettings={room.tamaireSettings || room.volleyballSettings}
          totalQuestions={room.totalQuestions}
          hasAudioPrompt={studentHasAudioPrompt}
          soundPingAt={room.soundPingAt}
          onLeave={handleLeave}
        />
      )}

    </div>
  );
};
