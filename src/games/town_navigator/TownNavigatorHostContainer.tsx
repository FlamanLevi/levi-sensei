import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Compass,
  Eye,
  Headphones,
  Map as MapIcon,
  Mic,
  RotateCcw,
  Settings,
  Trophy,
  Volume2,
  Flag,
  LogOut,
  Zap,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useClassroom } from '@/context/ClassroomContext';
import { useAudio } from '@/context/AudioContext';
import { soundEffects } from '@/services/soundEffects';
import { getServerTime, safeRemove } from '@/services/rtdbSafe';
import { detectClassroomGpuProfile } from '@/utils/classroom3d';
import { QuizHostLobby } from '../quiz/host/QuizHostLobby';
import { useTownRoom, getPlayerColor } from './multiplayer/useTownRoom';
import {
  DEFAULT_TOWN_SETTINGS,
  TownCameraMode,
  TownCurriculumGrade,
  TownGameSettings,
  TownPresentationMode,
} from './multiplayer/types';
import { Town3DStage, LiveAvatarPose } from './Town3DStage';
import { Town2DMap, Town2DPlayerMarker } from './Town2DMap';
import { TownNavigatorSettingsModal } from './TownNavigatorSettingsModal';
import { speakDirectionSuite, stopDirectionVoice } from './directionVoicePlayer';
import { getBuildingSpriteUrl } from './buildingSprites';

interface TownNavigatorHostContainerProps {
  initialGrade?: TownCurriculumGrade;
  onExit: () => void;
}

export const TownNavigatorHostContainer: React.FC<TownNavigatorHostContainerProps> = ({
  initialGrade,
  onExit,
}) => {
  const { language: lang } = useLanguage();
  const { activeSchool, activeClassId, activeGrade } = useClassroom();
  const { isMuted } = useAudio();

  const curriculumGrade: TownCurriculumGrade = useMemo(() => {
    if (initialGrade === 5 || initialGrade === 6) return initialGrade;
    if (activeGrade === 'ES_G6' || (activeClassId && activeClassId.startsWith('6'))) {
      return 6;
    }
    return 5;
  }, [initialGrade, activeGrade, activeClassId]);

  const {
    roomCode,
    room,
    townState,
    players,
    telemetry,
    layout,
    replayRecording,
    isCreating,
    createRoom,
    updateSettings,
    startRound,
    finishRound,
    nextRoundOrFinish,
    spawnBots,
    closeRoom,
  } = useTownRoom({
    role: 'HOST',
    schoolId: activeSchool || 'futakotamagawa',
    classId: activeClassId || undefined,
  });

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [replayTrigger, setReplayTrigger] = useState(0);
  const [replayLayout, setReplayLayout] = useState<'1' | '2' | '4'>(() =>
    detectClassroomGpuProfile().isLowPower ? '1' : '2'
  );
  const [nowMs, setNowMs] = useState(() => getServerTime());
  const [activeSpokenStep, setActiveSpokenStep] = useState<number | null>(null);
  const [showGoFlash, setShowGoFlash] = useState(false);
  const [senseiScriptPeek, setSenseiScriptPeek] = useState(false);

  // Auto-create room on mount
  const createdRef = useRef(false);
  useEffect(() => {
    if (!createdRef.current && !roomCode && !isCreating) {
      createdRef.current = true;
      createRoom({ ...DEFAULT_TOWN_SETTINGS, curriculumGrade });
    }
  }, [roomCode, isCreating, createRoom, curriculumGrade]);

  // 200ms UI clock (runs only during active BRIEFING/ACTIVE countdowns)
  const shouldTickClock = townState?.phase === 'BRIEFING' || townState?.phase === 'ACTIVE';
  useEffect(() => {
    if (!shouldTickClock) return;
    setNowMs(getServerTime());
    const id = window.setInterval(() => setNowMs(getServerTime()), 200);
    return () => window.clearInterval(id);
  }, [shouldTickClock]);

  // Stop any playing voice on unmount
  useEffect(() => () => stopDirectionVoice(), []);

  // Azure Neural TTS read-aloud of directions with synced step highlighting!
  const lastSpokenRoundRef = useRef<number>(-1);
  const roundVoiceRef = useRef<string | undefined>(undefined);
  const speakDirections = (
    startBuildingId: string,
    startNameEn: string,
    stepsEn: string[],
    reuseRoundVoice = false
  ) => {
    speakDirectionSuite({
      startBuildingId,
      startNameEn,
      stepsEn,
      isMuted,
      voiceId: reuseRoundVoice ? roundVoiceRef.current : undefined,
      onStepChange: (stepIdx) => setActiveSpokenStep(stepIdx),
    }).then((usedVoice) => {
      if (usedVoice) roundVoiceRef.current = usedVoice;
    });
  };

  useEffect(() => {
    const presMode: TownPresentationMode = townState?.settings?.presentationMode ?? 'FULL';
    if (
      townState?.phase === 'BRIEFING' &&
      townState.currentRound &&
      lastSpokenRoundRef.current !== townState.currentRound.roundIndex
    ) {
      lastSpokenRoundRef.current = townState.currentRound.roundIndex;
      roundVoiceRef.current = undefined;
      setActiveSpokenStep(null);
      setSenseiScriptPeek(false);
      // In SENSEI_LIVE mode, teacher speaks live instead of auto-TTS
      if (presMode !== 'SENSEI_LIVE') {
        speakDirections(
          townState.currentRound.startBuildingId,
          townState.currentRound.startNameEn,
          townState.currentRound.stepsEn,
          false
        );
      }
    }
  }, [townState?.phase, townState?.currentRound?.roundIndex, townState?.settings?.presentationMode]);

  // 3-2-1-GO countdown tick sounds & GO! launch banner
  const lastTickSecRef = useRef<number>(-1);
  const prevPhaseRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    const phase = townState?.phase;
    const cr = townState?.currentRound;
    if (phase === 'BRIEFING' && cr) {
      const rem = Math.max(0, Math.ceil((cr.briefingEndsAt - nowMs) / 1000));
      if (rem >= 1 && rem <= 3 && rem !== lastTickSecRef.current) {
        lastTickSecRef.current = rem;
        if (!isMuted) soundEffects.playTick();
      }
    } else {
      lastTickSecRef.current = -1;
    }

    if (prevPhaseRef.current === 'BRIEFING' && phase === 'ACTIVE') {
      if (!isMuted) soundEffects.playCorrect();
      setShowGoFlash(true);
      const t = window.setTimeout(() => setShowGoFlash(false), 1150);
      prevPhaseRef.current = phase;
      return () => window.clearTimeout(t);
    }
    prevPhaseRef.current = phase;
  }, [townState?.phase, townState?.currentRound?.briefingEndsAt, nowMs, isMuted]);

  // Live avatar poses ref for 3D Host Broadcast (zero React re-renders in WebGL loop)
  const livePlayersRef = useRef<LiveAvatarPose[]>([]);
  const map2DPlayers: Town2DPlayerMarker[] = useMemo(() => {
    const podiumMap = new Map<string, 1 | 2 | 3>();
    (townState?.currentRound?.podium ?? []).forEach((p) => podiumMap.set(p.playerId, p.place));
    const spawn = townState?.currentRound?.spawnPos ?? [0, 33];
    const heading = townState?.currentRound?.spawnHeading ?? 0;

    const list: Town2DPlayerMarker[] = Object.entries(players).map(([pid, p]) => {
      const tel = telemetry[pid];
      return {
        playerId: pid,
        nickname: p.nickname || 'Student',
        x: tel ? tel.x : spawn[0],
        z: tel ? tel.z : spawn[1],
        yaw: tel ? tel.yaw : heading,
        color: getPlayerColor(pid, p.attendanceNumber),
        attendanceNumber: p.attendanceNumber,
        podiumPlace: podiumMap.get(pid),
      };
    });

    livePlayersRef.current = list.map((p) => ({
      playerId: p.playerId,
      x: p.x,
      z: p.z,
      yaw: p.yaw,
      color: p.color,
      podiumPlace: p.podiumPlace,
    }));

    return list;
  }, [players, telemetry, townState?.currentRound]);

  const handleCancel = async () => {
    await closeRoom();
    onExit();
  };

  const handleKickPlayer = async (pid: string) => {
    if (!roomCode) return;
    await safeRemove(`rooms/${roomCode}/players/${pid}`);
  };

  const handleClearBots = async () => {
    if (!roomCode) return;
    const botIds = Object.keys(players).filter((id) => id.startsWith('bot_'));
    await Promise.all(botIds.map((id) => safeRemove(`rooms/${roomCode}/players/${id}`)));
  };

  if (!roomCode || !townState) {
    return (
      <div className="h-[100dvh] w-full flex items-center justify-center bg-slate-950 text-white">
        <div className="flex flex-col items-center gap-3">
          <Compass className="w-10 h-10 text-indigo-400 animate-spin" />
          <p className="text-lg font-black">
            {lang === 'ja' ? 'ルームを作成中…' : 'Creating Town Race Room…'}
          </p>
        </div>
      </div>
    );
  }

  const settings: TownGameSettings = townState.settings;
  const botCount = Object.keys(players).filter((id) => id.startsWith('bot_')).length;

  // 1. LOBBY PHASE (reuses shared Stream B QuizHostLobby!)
  if (room?.status === 'LOBBY') {
    return (
      <>
        <QuizHostLobby
          roomCode={roomCode}
          grade="G5-G6"
          unit="Directions Race"
          schoolId={activeSchool || 'futakotamagawa'}
          classId={activeClassId || undefined}
          gamePlayType="TOWN_NAVIGATOR"
          totalQuestions={settings.totalRounds}
          players={players}
          botCount={botCount}
          onAddBots={(count) => spawnBots(count)}
          onClearBots={handleClearBots}
          onStart={() => startRound(0)}
          onEditSettings={() => setSettingsOpen(true)}
          onKickPlayer={handleKickPlayer}
          onCancel={handleCancel}
        />
        <TownNavigatorSettingsModal
          isOpen={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          settings={settings}
          onChange={updateSettings}
          lang={lang}
        />
      </>
    );
  }

  // 2. GAME OVER PHASE
  if (townState.phase === 'GAME_OVER' || room?.status === 'GAME_OVER') {
    const sortedFinal = Object.entries(players)
      .map(([pid, p]) => ({
        playerId: pid,
        nickname: p.nickname || 'Student',
        attendanceNumber: p.attendanceNumber,
        score: p.score || 0,
        color: getPlayerColor(pid, p.attendanceNumber),
      }))
      .sort((a, b) => b.score - a.score);

    return (
      <div className="h-[100dvh] w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col overflow-hidden">
        <header className="px-6 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <Trophy className="w-6 h-6 text-amber-500 shrink-0" />
            <h1 className="text-xl font-black truncate">
              {lang === 'ja' ? '最終結果 — タウンナビゲーター' : 'Final Results — 3D Town Race'}
            </h1>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-nowrap">
            <button
              onClick={() => startRound(0)}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-sm flex items-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" />
              {lang === 'ja' ? 'もう一回' : 'Play Again'}
            </button>
            <button
              onClick={handleCancel}
              className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 font-black text-sm flex items-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              {lang === 'ja' ? '終了' : 'Exit'}
            </button>
          </div>
        </header>

        <main className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-6 p-6 overflow-hidden">
          {/* Left: Grand Podium */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 flex flex-col items-center justify-center">
            <h2 className="text-2xl font-black mb-8 text-amber-500">
              🏆 {lang === 'ja' ? 'チャンピオン表彰台' : 'Championship Podium'}
            </h2>
            <div className="flex items-end justify-center gap-4 w-full max-w-md">
              {[sortedFinal[1], sortedFinal[0], sortedFinal[2]].map((entry, idx) => {
                const place = idx === 0 ? 2 : idx === 1 ? 1 : 3;
                const height = place === 1 ? 'h-48' : place === 2 ? 'h-36' : 'h-28';
                const medal = place === 1 ? '🥇' : place === 2 ? '🥈' : '🥉';
                if (!entry) return <div key={place} className="flex-1" />;
                return (
                  <div key={entry.playerId} className="flex-1 flex flex-col items-center">
                    <div className="text-3xl mb-1">{medal}</div>
                    <div className="font-black text-base text-center truncate w-full">
                      {entry.nickname}
                    </div>
                    <div className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-2">
                      {entry.score.toLocaleString()} pts
                    </div>
                    <div
                      className={`w-full ${height} rounded-t-2xl flex items-start justify-center pt-3 font-black text-2xl text-white shadow-lg`}
                      style={{ backgroundColor: entry.color }}
                    >
                      #{place}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Full Standings */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 flex flex-col overflow-hidden">
            <h3 className="text-lg font-black mb-3 shrink-0">
              {lang === 'ja' ? 'クラスランキング' : 'Class Standings'} ({sortedFinal.length})
            </h3>
            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {sortedFinal.map((entry, i) => (
                <div
                  key={entry.playerId}
                  className="flex items-center justify-between px-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-7 text-center font-black text-slate-500">#{i + 1}</span>
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0"
                      style={{ backgroundColor: entry.color }}
                    />
                    <span className="font-bold truncate">{entry.nickname}</span>
                  </div>
                  <span className="font-black text-indigo-600 dark:text-indigo-400 shrink-0">
                    {entry.score.toLocaleString()} pts
                  </span>
                </div>
              ))}
            </div>
          </div>
        </main>
      </div>
    );
  }

  // 3. LIVE RACE (BRIEFING / ACTIVE) & ROUND_REVEAL (ALL-PLAYER MAYHEM INSTANT REPLAY)
  const cr = townState.currentRound;
  const isBriefing = townState.phase === 'BRIEFING';
  const isActive = townState.phase === 'ACTIVE';
  const isReveal = townState.phase === 'ROUND_REVEAL';

  const briefingRemainSec = cr ? Math.max(0, Math.ceil((cr.briefingEndsAt - nowMs) / 1000)) : 0;
  const activeDeadline = cr
    ? cr.graceEndsAt
      ? Math.min(cr.raceEndsAt, cr.graceEndsAt)
      : cr.raceEndsAt
    : nowMs;
  const activeRemainSec = cr ? Math.max(0, Math.ceil((activeDeadline - nowMs) / 1000)) : 0;
  const isFinalWhistle = Boolean(isActive && cr?.graceEndsAt);
  const presentationMode: TownPresentationMode = settings.presentationMode ?? 'FULL';
  const startSprite = getBuildingSpriteUrl(cr?.startBuildingId);
  const revealedSprite = getBuildingSpriteUrl(cr?.revealedTarget?.id);

  return (
    <div className="h-[100dvh] w-full bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col overflow-hidden">
      {/* Zero-Shift Bilingual Top Bar */}
      <header className="px-4 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <span className="px-3 py-1 rounded-xl bg-indigo-600 text-white font-black text-xs shrink-0">
            R{(townState.roundIndex ?? 0) + 1} / {townState.totalRounds}
          </span>
          <span className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 font-black text-xs text-slate-600 dark:text-slate-300 shrink-0">
            PIN: {roomCode}
          </span>
          <h1 className="font-black text-base truncate">
            {isReveal && cr?.revealedTarget
              ? lang === 'ja'
                ? `ゴール: ${cr.revealedTarget.nameJa} (${cr.revealedTarget.nameEn})`
                : `Destination: ${cr.revealedTarget.nameEn}`
              : lang === 'ja'
              ? `スタート: ${cr?.startNameJa ?? ''}`
              : `Start: ${cr?.startNameEn ?? ''}`}
          </h1>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
          {/* Quick Presentation Mode Cycler (syncs live to all student iPads!) */}
          <button
            onClick={() => {
              const order: TownPresentationMode[] = ['FULL', 'AUDIO_ONLY', 'SENSEI_LIVE'];
              const next = order[(order.indexOf(presentationMode) + 1) % order.length];
              updateSettings({ presentationMode: next });
            }}
            className={`px-2.5 py-1.5 rounded-xl font-black text-xs flex items-center gap-1.5 transition ${
              presentationMode === 'AUDIO_ONLY'
                ? 'bg-purple-600 text-white shadow'
                : presentationMode === 'SENSEI_LIVE'
                ? 'bg-emerald-600 text-white shadow'
                : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
            }`}
            title="Switch Text+Audio / Listening Only / Sensei Live"
          >
            {presentationMode === 'SENSEI_LIVE' ? (
              <Mic className="w-3.5 h-3.5" />
            ) : (
              <Headphones className="w-3.5 h-3.5" />
            )}
            <span>
              {presentationMode === 'FULL'
                ? lang === 'ja'
                  ? '文字＋音声'
                  : 'Text+Audio'
                : presentationMode === 'AUDIO_ONLY'
                ? lang === 'ja'
                  ? '音声のみ'
                  : 'Listening'
                : lang === 'ja'
                ? '先生ライブ'
                : 'Sensei Live'}
            </span>
          </button>

          {/* 3D / 2D Toggle */}
          <button
            onClick={() =>
              updateSettings({ tvRenderMode: settings.tvRenderMode === '3D' ? '2D' : '3D' })
            }
            className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-black text-xs flex items-center gap-1.5"
          >
            <MapIcon className="w-3.5 h-3.5" />
            {settings.tvRenderMode}
          </button>

          {/* Live Camera Mode Toggle (during BRIEFING/ACTIVE in 3D) */}
          {!isReveal && settings.tvRenderMode === '3D' && (
            <button
              onClick={() => {
                const order: TownCameraMode[] = ['OVERVIEW', 'MYSTERY_SKY', 'FOLLOW_LEADER'];
                const next = order[(order.indexOf(settings.tvCameraMode) + 1) % order.length];
                updateSettings({ tvCameraMode: next });
              }}
              className="px-3 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 font-black text-xs flex items-center gap-1.5"
            >
              <Eye className="w-3.5 h-3.5" />
              {settings.tvCameraMode === 'OVERVIEW'
                ? 'Overview'
                : settings.tvCameraMode === 'MYSTERY_SKY'
                ? 'Mystery Sky'
                : 'Follow 1st'}
            </button>
          )}

          <button
            onClick={() => setSettingsOpen(true)}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
            aria-label="Settings"
          >
            <Settings className="w-4 h-4" />
          </button>

          <button
            onClick={handleCancel}
            className="p-2 rounded-xl bg-rose-100 dark:bg-rose-950 text-rose-600 dark:text-rose-400 hover:bg-rose-200"
            aria-label="Exit"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Twin-Wing Stage */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 p-3 min-h-0 overflow-hidden">
        {/* Left / Main Viewport (8 cols) */}
        <section className="lg:col-span-8 relative rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 shadow-lg min-h-0">
          {settings.tvRenderMode === '3D' ? (
            <Town3DStage
              mode={isReveal ? 'HOST_REPLAY' : 'HOST_BROADCAST'}
              townSeed={townState.townSeed}
              schoolId={activeSchool || 'futakotamagawa'}
              spawnPos={cr?.spawnPos}
              spawnHeading={cr?.spawnHeading}
              livePlayersRef={livePlayersRef}
              cameraMode={settings.tvCameraMode}
              leaderPlayerId={cr?.podium?.[0]?.playerId}
              revealedTargetPos={cr?.revealedTarget?.worldPos}
              replayRecording={replayRecording}
              replayTrigger={replayTrigger}
              replayLayout={replayLayout}
            />
          ) : (
            layout && (
              <Town2DMap
                buildings={layout.buildingsList}
                players={map2DPlayers}
                startBuildingId={cr?.startBuildingId}
                revealedTargetId={isReveal ? cr?.revealedTarget?.id : undefined}
                optimalPath={isReveal ? cr?.revealedTarget?.optimalPath : undefined}
                showJapanese={settings.showJapaneseHints}
              />
            )
          )}

          {/* Dramatic 3-2-1-GO! Projector Center Overlay */}
          {isBriefing && briefingRemainSec >= 1 && briefingRemainSec <= 3 && (
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center z-20">
              <div
                key={briefingRemainSec}
                className="w-36 h-36 rounded-full bg-amber-500/95 border-4 border-white text-slate-950 shadow-2xl flex flex-col items-center justify-center animate-pulse"
              >
                <span className="text-7xl font-black leading-none">{briefingRemainSec}</span>
                <span className="text-xs font-black uppercase tracking-widest mt-1">READY</span>
              </div>
            </div>
          )}
          {showGoFlash && isActive && (
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center z-20">
              <div className="px-12 py-5 rounded-full bg-emerald-500 border-4 border-white text-slate-950 shadow-2xl animate-bounce">
                <span className="text-6xl font-black tracking-wider">GO!</span>
              </div>
            </div>
          )}

          {/* Top-Left HUD Overlay: Countdown / Final Whistle / Replay Badge */}
          <div className="absolute top-3 left-3 flex items-center gap-2 pointer-events-none">
            {isBriefing && (
              <div className="px-4 py-2 rounded-2xl bg-amber-500 text-slate-950 font-black text-lg shadow-xl">
                {lang === 'ja' ? `よーい… ${briefingRemainSec}` : `GET READY… ${briefingRemainSec}s`}
              </div>
            )}
            {isActive && (
              <div
                className={`px-4 py-2 rounded-2xl font-black text-lg shadow-xl ${
                  isFinalWhistle
                    ? 'bg-rose-600 text-white animate-bounce'
                    : 'bg-slate-900/85 text-white backdrop-blur'
                }`}
              >
                {isFinalWhistle
                  ? `🏁 FINAL WHISTLE: ${activeRemainSec}s`
                  : `⏱ ${activeRemainSec}s`}
              </div>
            )}
            {isReveal && (
              <div className="flex items-center gap-2 pointer-events-auto flex-wrap">
                <div className="px-4 py-2 rounded-2xl bg-indigo-600/95 text-white font-black text-sm shadow-xl flex items-center gap-2">
                  🎬 {lang === 'ja' ? '全員リプレイ再生中' : 'ALL-PLAYER INSTANT REPLAY'}
                </div>
                {replayRecording?.isPhotoFinish && (
                  <div className="px-3 py-2 rounded-2xl bg-amber-500 text-slate-950 font-black text-xs shadow-xl flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5" />
                    PHOTO FINISH 0.5×
                  </div>
                )}
                <button
                  onClick={() => setReplayTrigger((n) => n + 1)}
                  className="px-3.5 py-2 rounded-2xl bg-white/95 hover:bg-white text-slate-900 font-black text-xs shadow-xl flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {lang === 'ja' ? 'リプレイ' : 'Replay'}
                </button>
                {settings.tvRenderMode === '3D' && (
                  <div className="flex items-center bg-slate-950/85 p-1 rounded-2xl shadow-xl backdrop-blur border border-white/15">
                    {(['1', '2', '4'] as const).map((camCount) => (
                      <button
                        key={camCount}
                        onClick={() => setReplayLayout(camCount)}
                        className={`px-2.5 py-1 rounded-xl font-black text-xs transition-all ${
                          replayLayout === camCount
                            ? 'bg-indigo-500 text-white shadow'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {camCount}-Cam
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Right Wing: Directions & Live Podium (BRIEFING/ACTIVE) OR Round Leaderboard (ROUND_REVEAL) */}
        <aside className="lg:col-span-4 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col min-h-0 overflow-hidden shadow-lg">
          {!isReveal && cr ? (
            <>
              {/* Start Building + Sprite + TTS Button */}
              <div
                className={`flex items-center justify-between gap-2.5 mb-3 p-2.5 rounded-2xl border-2 shrink-0 transition-all ${
                  activeSpokenStep === -1
                    ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-400 shadow-md scale-[1.01]'
                    : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                }`}
              >
                {startSprite && (
                  <img
                    src={startSprite}
                    alt={cr.startNameEn}
                    className="w-12 h-12 object-contain shrink-0 drop-shadow"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    {lang === 'ja' ? 'スタート地点' : 'STARTING POINT'}
                  </div>
                  <div className="text-lg xl:text-xl font-black truncate leading-tight">
                    {cr.startNameEn}
                  </div>
                  {settings.showJapaneseHints && (
                    <div className="text-xs font-bold text-slate-500 dark:text-slate-400 truncate">
                      {cr.startNameJa}
                    </div>
                  )}
                </div>
                <button
                  onClick={() => speakDirections(cr.startBuildingId, cr.startNameEn, cr.stepsEn, true)}
                  className={`p-2.5 rounded-2xl shrink-0 transition ${
                    activeSpokenStep !== null
                      ? 'bg-indigo-600 text-white shadow-md animate-pulse'
                      : 'bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-200'
                  }`}
                  title="Read Directions Aloud"
                >
                  <Volume2 className="w-5 h-5" />
                </button>
              </div>

              {/* MEXT English Directions List OR Listening-Only / Sensei Live Card */}
              {presentationMode === 'FULL' || senseiScriptPeek ? (
                <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
                  {presentationMode !== 'FULL' && senseiScriptPeek && (
                    <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 text-xs font-black">
                      <span>{lang === 'ja' ? 'カンペ表示中' : 'Script Peek Active'}</span>
                      <button
                        onClick={() => setSenseiScriptPeek(false)}
                        className="underline"
                      >
                        {lang === 'ja' ? 'かくす' : 'Hide'}
                      </button>
                    </div>
                  )}
                  {cr.stepsEn.map((step, idx) => {
                    const isSpokenNow = activeSpokenStep === idx;
                    return (
                      <div
                        key={idx}
                        className={`p-3 rounded-2xl border-2 transition-all ${
                          isSpokenNow
                            ? 'bg-indigo-50 dark:bg-indigo-950/70 border-indigo-500 ring-2 ring-indigo-400/40 shadow-md scale-[1.01]'
                            : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <span
                            className={`w-7 h-7 rounded-full font-black text-sm flex items-center justify-center shrink-0 mt-0.5 ${
                              isSpokenNow
                                ? 'bg-indigo-600 text-white animate-pulse'
                                : 'bg-indigo-600/90 text-white'
                            }`}
                          >
                            {idx + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="font-black text-lg xl:text-xl leading-snug text-slate-900 dark:text-white">
                              {step}
                            </p>
                            {settings.showJapaneseHints && cr.stepsJa[idx] && (
                              <p className="text-xs xl:text-sm font-bold text-slate-600 dark:text-slate-300 mt-1">
                                {cr.stepsJa[idx]}
                              </p>
                            )}
                          </div>
                          {isSpokenNow && (
                            <Volume2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-1 animate-bounce" />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-4 rounded-2xl bg-gradient-to-br from-purple-50 to-indigo-50 dark:from-purple-950/40 dark:to-indigo-950/40 border-2 border-dashed border-purple-300 dark:border-purple-800 gap-3">
                  <div
                    className={`w-16 h-16 rounded-3xl flex items-center justify-center text-white shadow-lg ${
                      presentationMode === 'SENSEI_LIVE'
                        ? 'bg-emerald-600'
                        : 'bg-purple-600'
                    } ${activeSpokenStep !== null ? 'animate-pulse scale-105' : ''}`}
                  >
                    {presentationMode === 'SENSEI_LIVE' ? (
                      <Mic className="w-8 h-8" />
                    ) : (
                      <Headphones className="w-8 h-8" />
                    )}
                  </div>

                  <div>
                    <h3 className="font-black text-lg xl:text-xl">
                      {presentationMode === 'SENSEI_LIVE' ? (
                        lang === 'ja' ? (
                          <>
                            <ruby>先生<rt>せんせい</rt></ruby>の<ruby>英語<rt>えいご</rt></ruby>を<ruby>聞<rt>き</rt></ruby>こう！
                          </>
                        ) : (
                          'Listen to Sensei!'
                        )
                      ) : lang === 'ja' ? (
                        'リスニングチャレンジ！'
                      ) : (
                        'Listening Challenge!'
                      )}
                    </h3>
                    <p className="text-xs xl:text-sm font-bold text-slate-600 dark:text-slate-300 mt-0.5">
                      {presentationMode === 'SENSEI_LIVE' ? (
                        lang === 'ja' ? (
                          <>
                            <ruby>先生<rt>せんせい</rt></ruby>が<ruby>生<rt>なま</rt></ruby>の<ruby>声<rt>こえ</rt></ruby>で<ruby>道案内<rt>みちあんない</rt></ruby>します
                          </>
                        ) : (
                          'Teacher reads the directions live!'
                        )
                      ) : lang === 'ja' ? (
                        <>
                          {cr.stepsEn.length}ステップの<ruby>英語<rt>えいご</rt></ruby>を<ruby>聞<rt>き</rt></ruby>いてゴールしよう！
                        </>
                      ) : (
                        `Listen closely to all ${cr.stepsEn.length} direction steps!`
                      )}
                    </p>
                  </div>

                  {/* Step Progress Dots synced to live voice */}
                  <div className="flex items-center gap-2">
                    {cr.stepsEn.map((_, idx) => (
                      <span
                        key={idx}
                        className={`h-3 rounded-full transition-all ${
                          activeSpokenStep === idx
                            ? 'w-8 bg-purple-600 shadow'
                            : 'w-3 bg-purple-300 dark:bg-purple-800'
                        }`}
                      />
                    ))}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap justify-center pt-1">
                    <button
                      onClick={() =>
                        speakDirections(cr.startBuildingId, cr.startNameEn, cr.stepsEn, true)
                      }
                      className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-black text-xs shadow flex items-center gap-1.5"
                    >
                      <Volume2 className="w-4 h-4" />
                      {lang === 'ja' ? 'もう一度聞く' : 'Replay Audio'}
                    </button>
                    <button
                      onClick={() => setSenseiScriptPeek(true)}
                      className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-black text-xs text-slate-700 dark:text-slate-200"
                    >
                      {lang === 'ja' ? '文字を見る' : 'Peek Text'}
                    </button>
                    <button
                      onClick={() => updateSettings({ presentationMode: 'FULL' })}
                      className="px-3 py-2 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-black text-xs"
                    >
                      {lang === 'ja' ? '全員に文字表示' : 'Show All'}
                    </button>
                  </div>
                </div>
              )}

              {/* Live Podium Slots */}
              <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 shrink-0">
                <div className="text-xs font-black uppercase tracking-wider text-slate-500 mb-2">
                  {lang === 'ja' ? 'ゴール速報' : 'LIVE PODIUM'}
                </div>
                <div className="grid grid-cols-3 gap-2 mb-3">
                  {([1, 2, 3] as const).map((place) => {
                    const entry = cr.podium?.find((p) => p.place === place);
                    const medal = place === 1 ? '🥇' : place === 2 ? '🥈' : '🥉';
                    return (
                      <div
                        key={place}
                        className={`p-2 rounded-2xl text-center border ${
                          entry
                            ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700'
                            : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <div className="text-lg">{medal}</div>
                        <div className="text-xs font-black truncate">
                          {entry ? entry.nickname : '—'}
                        </div>
                        {entry && (
                          <div className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                            {(entry.finishMs / 1000).toFixed(1)}s
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {isActive && (
                  <button
                    onClick={finishRound}
                    className="w-full py-2.5 rounded-2xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white font-black text-sm flex items-center justify-center gap-2"
                  >
                    <Flag className="w-4 h-4" />
                    {lang === 'ja' ? 'ラウンドを終了する' : 'End Round Now'}
                  </button>
                )}
              </div>
            </>
          ) : (
            /* ROUND_REVEAL Right Wing: Destination Sprite + Round Leaderboard + Next Round */
            <>
              <div className="mb-3 p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex items-center gap-3 shrink-0">
                {revealedSprite && (
                  <img
                    src={revealedSprite}
                    alt={cr?.revealedTarget?.nameEn}
                    className="w-14 h-14 object-contain shrink-0 drop-shadow-md"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    {lang === 'ja' ? '正解の目的地' : 'DESTINATION REVEALED'}
                  </div>
                  <div className="text-xl font-black truncate">{cr?.revealedTarget?.nameEn}</div>
                  <div className="text-xs font-bold text-slate-500 dark:text-slate-400 truncate">
                    {cr?.revealedTarget?.nameJa}
                  </div>
                </div>
              </div>

              {/* Round Leaderboard */}
              <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                {(cr?.roundScores ?? []).map((entry, idx) => {
                  const medal =
                    entry.podiumPlace === 1
                      ? '🥇'
                      : entry.podiumPlace === 2
                      ? '🥈'
                      : entry.podiumPlace === 3
                      ? '🥉'
                      : `#${idx + 1}`;
                  return (
                    <div
                      key={entry.playerId}
                      className="flex items-center justify-between px-3 py-2 rounded-2xl bg-slate-50 dark:bg-slate-800/70"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-7 text-center font-black text-sm shrink-0">{medal}</span>
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: entry.avatarColor }}
                        />
                        <div className="min-w-0">
                          <div className="font-black text-sm truncate">{entry.nickname}</div>
                          <div className="text-[11px] font-bold text-slate-500">
                            {entry.distanceMeters === 0
                              ? `${((entry.finishMs ?? 0) / 1000).toFixed(1)}s`
                              : `${entry.distanceMeters}m away`}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-black text-sm text-indigo-600 dark:text-indigo-400">
                          +{entry.roundPts}
                        </div>
                        <div className="text-[10px] font-bold text-slate-500">
                          Total: {entry.totalPts}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 shrink-0">
                <button
                  onClick={nextRoundOrFinish}
                  className="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-base shadow-lg flex items-center justify-center gap-2"
                >
                  {townState.roundIndex + 1 >= townState.totalRounds
                    ? lang === 'ja'
                      ? '最終結果を見る'
                      : 'View Final Results'
                    : lang === 'ja'
                    ? '次のラウンドへ'
                    : 'Next Round'}
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>
            </>
          )}
        </aside>
      </main>

      <TownNavigatorSettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onChange={updateSettings}
        lang={lang}
      />
    </div>
  );
};
