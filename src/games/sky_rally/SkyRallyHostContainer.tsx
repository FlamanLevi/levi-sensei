import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Flag,
  Flame,
  LogOut,
  RotateCcw,
  Settings,
  Trophy,
  Users,
  Volume2,
  Zap,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useClassroom } from '@/context/ClassroomContext';
import { useVocabulary } from '@/context/VocabularyContext';
import { useAudio } from '@/context/AudioContext';
import { speechService } from '@/services/speechService';
import { soundEffects } from '@/services/soundEffects';
import { getServerTime, safeRemove, safeUpdate } from '@/services/rtdbSafe';
import { QuizHostLobby } from '../quiz/host/QuizHostLobby';
import { getPlayerColor } from '../town_navigator/multiplayer/useTownRoom';
import { useSkyRoom } from './multiplayer/useSkyRoom';
import { buildSkyPromptDeck } from './engine/deckBuilder';
import { buildCorridorSpline, sampleCorridorFrame } from './engine/flightPhysics';
import { SkyRally3DStage } from './engine/SkyRally3DStage';
import { SkyRallySettingsModal } from './SkyRallySettingsModal';
import { SkyPreFlightSplash, type SkyLoadStage } from './SkyPreFlightSplash';
import { getLeMansPhaseBadge } from '../suzuka_grand_prix/trackThemes';
import {
  DEFAULT_SKY_SETTINGS,
  resolveSkyAtmosphereSettings,
  type SkyCameraMode,
  type SkyGameSettings,
  type SkyRingTarget,
} from './engine/types';

export interface SkyRallyHostContainerProps {
  initialSettings?: SkyGameSettings;
  onExit: () => void;
}

export const SkyRallyHostContainer: React.FC<SkyRallyHostContainerProps> = ({
  initialSettings = DEFAULT_SKY_SETTINGS,
  onExit,
}) => {
  const { language: lang } = useLanguage();
  const isJa = lang === 'ja';
  const { activeSchool, activeClassId, activeGrade: selectedGrade, activeUnit: selectedUnit } = useClassroom();
  const { filteredWords } = useVocabulary();
  const { isMuted } = useAudio();

  const {
    roomCode,
    room,
    skyState,
    players,
    remotePlanes,
    townLayout,
    isCreating,
    createRoom,
    updateSettings,
    setHostCameraMode,
    startFlight,
    finishFlight,
    returnToLobby,
    spawnBots,
    closeRoom,
  } = useSkyRoom({
    role: 'HOST',
    schoolId: activeSchool || 'futakotamagawa',
    classId: activeClassId || undefined,
  });

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => getServerTime());
  const [isSceneReady, setIsSceneReady] = useState(false);
  const [loadStage, setLoadStage] = useState<SkyLoadStage>('town');
  const handleSceneReady = useCallback(() => setIsSceneReady(true), []);

  useEffect(() => {
    if (skyState?.phase !== 'FLYING') {
      setIsSceneReady(false);
      setLoadStage('town');
    }
  }, [skyState?.phase, skyState?.townSeed]);

  // Auto-create room on mount
  const createdRef = useRef(false);
  useEffect(() => {
    if (!createdRef.current && !roomCode && !isCreating) {
      createdRef.current = true;
      void createRoom(initialSettings);
    }
  }, [roomCode, isCreating, createRoom, initialSettings]);

  // 200ms UI clock for countdown & grace window timer
  useEffect(() => {
    const iv = window.setInterval(() => setNowMs(getServerTime()), 200);
    return () => window.clearInterval(iv);
  }, []);

  const settings: SkyGameSettings = skyState?.settings || initialSettings;
  const isIndividualTargets =
    settings.flightMode === 'CORRIDOR' || settings.scrambleRule === 'PERSONAL_SCRAMBLE';
  const currentSharedCard =
    skyState?.deck && skyState.deck.length > 0
      ? skyState.deck[skyState.sharedTargetIndex % skyState.deck.length]
      : null;

  const playersRef = useRef(players);
  playersRef.current = players;
  const corridorSplineRef = useRef(buildCorridorSpline());

  const speakWord = useCallback(
    (text?: string) => {
      if (!text || isMuted) return;
      try {
        speechService.cancel();
        speechService.speak(text, { lang: 'en-US', rate: 0.9 });
      } catch {}
    },
    [isMuted]
  );

  // Speak automatically whenever the host's active shared target changes or pings
  const lastAudioPingRef = useRef<number>(-1);
  useEffect(() => {
    if (!skyState || skyState.phase !== 'FLYING') return;
    if (skyState.audioPingCounter !== lastAudioPingRef.current) {
      lastAudioPingRef.current = skyState.audioPingCounter;
      if (!isIndividualTargets && currentSharedCard) {
        speakWord(currentSharedCard.english);
      }
    }
  }, [skyState?.phase, skyState?.audioPingCounter, isIndividualTargets, currentSharedCard, speakWord]);

  // Gentle host-side AI Bot flight animation when practice bots are added in lobby
  const botAngleRef = useRef<number>(0);
  const botSplineTRef = useRef<number>(0);
  useEffect(() => {
    if (!roomCode || !skyState || skyState.phase !== 'FLYING') return;
    const spline = corridorSplineRef.current;

    const iv = window.setInterval(() => {
      const botIds = Object.keys(playersRef.current).filter((id) => id.startsWith('bot_sky_'));
      if (botIds.length === 0) return;

      botAngleRef.current += 0.14;
      botSplineTRef.current = (botSplineTRef.current + 0.01) % 1;
      const now = getServerTime();
      const updates: Record<string, unknown> = {};
      botIds.forEach((bid, idx) => {
        if (settings.flightMode === 'CORRIDOR') {
          const t = (botSplineTRef.current + (idx / Math.max(1, botIds.length)) * 0.85) % 1;
          const frame = sampleCorridorFrame(spline, t);
          const lat = Math.sin(botAngleRef.current * 1.4 + idx) * 10;
          updates[`roomPlayers/${roomCode}/${bid}/x`] = Math.round((frame.position.x + frame.right.x * lat) * 10) / 10;
          updates[`roomPlayers/${roomCode}/${bid}/y`] = Math.round((frame.position.y + Math.cos(botAngleRef.current + idx) * 3) * 10) / 10;
          updates[`roomPlayers/${roomCode}/${bid}/z`] = Math.round((frame.position.z + frame.right.z * lat) * 10) / 10;
          updates[`roomPlayers/${roomCode}/${bid}/h`] = Math.round((frame.heading * 180) / Math.PI);
          updates[`roomPlayers/${roomCode}/${bid}/r`] = Math.round(-Math.cos(botAngleRef.current * 1.4 + idx) * 20);
          updates[`roomPlayers/${roomCode}/${bid}/t`] = now;
          return;
        }
        const ang = botAngleRef.current + (idx / Math.max(1, botIds.length)) * Math.PI * 2;
        const rad = 46 + (idx % 3) * 24;
        const x = Math.round(Math.cos(ang) * rad * 10) / 10;
        const z = Math.round(Math.sin(ang) * rad * 10) / 10;
        const headingDeg = Math.round((Math.atan2(Math.sin(ang), -Math.cos(ang)) * 180) / Math.PI);
        updates[`roomPlayers/${roomCode}/${bid}/x`] = x;
        updates[`roomPlayers/${roomCode}/${bid}/y`] = 28 + (idx % 4) * 5;
        updates[`roomPlayers/${roomCode}/${bid}/z`] = z;
        updates[`roomPlayers/${roomCode}/${bid}/h`] = headingDeg;
        updates[`roomPlayers/${roomCode}/${bid}/r`] = 18;
        updates[`roomPlayers/${roomCode}/${bid}/t`] = now;
      });
      safeUpdate('/', updates).catch(() => {});
    }, 350);

    return () => window.clearInterval(iv);
  }, [roomCode, skyState?.phase, settings.flightMode]);

  // Build SkyRingTarget[] for host 3D spectator stage
  const hostRings: SkyRingTarget[] = useMemo(() => {
    if (!skyState || settings.flightMode === 'CORRIDOR') return [];
    if (!skyState.arenaBeacons || !skyState.deck) return [];
    const cardMap = new Map(skyState.deck.map((c) => [c.id, c]));
    const activeTargetId = currentSharedCard?.id;
    const inGrace = !!(skyState.graceWindowEndsAt && nowMs < skyState.graceWindowEndsAt);

    return skyState.arenaBeacons.map((b) => {
      const card = cardMap.get(b.cardId);
      const isCorrect = b.cardId === activeTargetId;
      return {
        id: b.id,
        cardId: b.cardId,
        labelEn: card?.english || b.cardId,
        labelJa: card?.japanese || '',
        imageUrl: card?.imageUrl,
        shapeIndex: b.shapeIndex,
        colorHex: b.colorHex,
        x: b.x,
        y: b.y,
        z: b.z,
        yaw: Math.atan2(b.x, b.z),
        radius: 7.4,
        isCorrect,
        isLandmark: b.isLandmark,
        buildingId: b.buildingId,
        state: isCorrect && inGrace ? 'GRACE_CLOSING' : 'ACTIVE',
      };
    });
  }, [skyState, settings.flightMode, currentSharedCard, nowMs]);

  const handleStartFromLobby = useCallback(() => {
    const freshSeed = Math.floor(Math.random() * 900000) + 100000;
    const deck = buildSkyPromptDeck({
      source: settings.contentSource,
      vocabWords: filteredWords,
      activeGrade: selectedGrade,
      buildingsList: townLayout?.buildingsList || [],
      seed: freshSeed,
      maxCards: 24,
    });
    if (!isMuted) {
      try {
        soundEffects.playCorrect();
      } catch {}
    }
    void startFlight(deck);
  }, [settings.contentSource, filteredWords, selectedGrade, townLayout, isMuted, startFlight]);

  const handleKickPlayer = useCallback(
    async (pid: string) => {
      if (!roomCode) return;
      await safeRemove(`rooms/${roomCode}/players/${pid}`).catch(() => {});
      await safeRemove(`roomPlayers/${roomCode}/${pid}`).catch(() => {});
    },
    [roomCode]
  );

  const handleClearBots = useCallback(async () => {
    if (!roomCode) return;
    const botIds = Object.keys(players).filter((id) => id.startsWith('bot_'));
    await Promise.all(
      botIds.map((bid) =>
        Promise.all([
          safeRemove(`rooms/${roomCode}/players/${bid}`).catch(() => {}),
          safeRemove(`roomPlayers/${roomCode}/${bid}`).catch(() => {}),
        ])
      )
    );
  }, [roomCode, players]);

  const handleExit = useCallback(async () => {
    speechService.cancel();
    await closeRoom();
    onExit();
  }, [closeRoom, onExit]);

  // Sorted live leaderboard
  const leaderboard = useMemo(() => {
    const map = new Map<string, { id: string; nickname: string; score: number; streak: number; color: string }>();
    for (const [pid, p] of Object.entries(players)) {
      map.set(pid, {
        id: pid,
        nickname: p.nickname || 'Pilot',
        score: p.score || 0,
        streak: p.currentStreak || 0,
        color: getPlayerColor(pid, p.attendanceNumber),
      });
    }
    for (const rp of remotePlanes) {
      const existing = map.get(rp.playerId);
      if (!existing || rp.score > existing.score) {
        map.set(rp.playerId, {
          id: rp.playerId,
          nickname: rp.nickname,
          score: rp.score,
          streak: rp.streak,
          color: rp.color,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.score - a.score);
  }, [players, remotePlanes]);

  if (!roomCode || !skyState) {
    return (
      <div className="h-[100dvh] w-full bg-slate-950 text-white flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="text-4xl animate-bounce">✈️</div>
          <div className="font-black text-lg">
            {isJa ? 'スカイラリーのルームを作成中…' : 'Creating Sky Rally Squadron Room…'}
          </div>
        </div>
      </div>
    );
  }

  const botCount = Object.keys(players).filter((id) => id.startsWith('bot_')).length;

  // 1. LOBBY PHASE (reuses battle-tested Stream B QuizHostLobby!)
  if (room?.status === 'LOBBY' || skyState.phase === 'LOBBY') {
    return (
      <>
        <QuizHostLobby
          roomCode={roomCode}
          grade={selectedGrade || 'ES_G4'}
          unit={
            settings.contentSource === 'TOWN_LANDMARKS'
              ? '3D Town Landmarks'
              : selectedUnit || 'Sky Rally 3D'
          }
          schoolId={activeSchool || 'futakotamagawa'}
          classId={activeClassId || undefined}
          gamePlayType="SKY_RALLY"
          totalQuestions={settings.durationSec}
          players={players}
          botCount={botCount}
          onAddBots={(count) => void spawnBots(count)}
          onClearBots={handleClearBots}
          onStart={handleStartFromLobby}
          onEditSettings={() => setSettingsOpen(true)}
          onKickPlayer={handleKickPlayer}
          onCancel={handleExit}
        />
        <SkyRallySettingsModal
          isOpen={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          settings={settings}
          onChange={updateSettings}
          lang={lang}
        />
      </>
    );
  }

  // 2. FINISHED PODIUM PHASE (Landscape 2-Column)
  if (skyState.phase === 'FINISHED') {
    const top3 = leaderboard.slice(0, 3);
    return (
      <div className="h-[100dvh] w-full bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 text-white flex flex-col overflow-hidden select-none">
        <header className="px-6 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <Trophy className="w-6 h-6 text-amber-400 shrink-0" />
            <h1 className="font-black text-xl truncate">
              {isJa ? '✈️ スカイラリー3D 最終結果！' : '✈️ Sky Rally 3D — Final Squadron Podium!'}
            </h1>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-nowrap">
            <button
              type="button"
              onClick={() => void returnToLobby()}
              className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-sm flex items-center gap-1.5 transition"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{isJa ? 'ロビーへ戻る' : 'Back to Lobby'}</span>
            </button>
            <button
              type="button"
              onClick={handleExit}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 font-black text-sm flex items-center gap-1.5 transition"
            >
              <LogOut className="w-4 h-4" />
              <span>{isJa ? 'おわる' : 'Close Room'}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-5 grid grid-cols-1 md:grid-cols-12 gap-5 overflow-hidden">
          {/* Left: Top 3 Aces */}
          <div className="md:col-span-7 rounded-3xl bg-white/5 border border-white/10 p-6 flex flex-col justify-center items-center gap-6">
            <div className="text-sm font-black uppercase tracking-widest text-amber-300">
              {isJa ? 'トップエース・パイロット' : 'TOP ACE PILOTS'}
            </div>
            <div className="w-full grid grid-cols-3 gap-4 items-end">
              {[top3[1], top3[0], top3[2]].map((entry, colIdx) => {
                const rank = colIdx === 1 ? 1 : colIdx === 0 ? 2 : 3;
                const heightCls = rank === 1 ? 'h-48 bg-amber-400/20 border-amber-400' : rank === 2 ? 'h-36 bg-slate-300/15 border-slate-300' : 'h-28 bg-orange-400/15 border-orange-400';
                return (
                  <div
                    key={rank}
                    className={`rounded-2xl border-2 p-3 flex flex-col items-center justify-between text-center ${heightCls}`}
                  >
                    <div className="text-2xl">{rank === 1 ? '🥇' : rank === 2 ? '🥈' : '🥉'}</div>
                    <div className="font-black text-base sm:text-xl truncate w-full">
                      {entry ? entry.nickname : '—'}
                    </div>
                    <div className="font-black text-lg text-amber-300">
                      {entry ? `${entry.score.toLocaleString()} pts` : ''}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Full Squadron Standings */}
          <div className="md:col-span-5 rounded-3xl bg-white/5 border border-white/10 p-5 flex flex-col overflow-hidden">
            <div className="font-black text-sm uppercase tracking-wider text-sky-300 mb-3 flex items-center gap-2">
              <Users className="w-4 h-4" />
              {isJa ? `参加パイロット (${leaderboard.length}人)` : `Full Squadron (${leaderboard.length} students)`}
            </div>
            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {leaderboard.map((p, i) => (
                <div
                  key={p.id}
                  className="px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 text-center font-black text-slate-400">#{i + 1}</span>
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
                    <span className="font-black truncate">{p.nickname}</span>
                  </div>
                  <span className="font-black text-amber-300 shrink-0">{p.score.toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        </main>
      </div>
    );
  }

  // 3. LIVE FLIGHT SPECTATOR STAGE (Landscape 12-Col Split for Stream A Front TV!)
  const remainingSec = skyState.endsAt ? Math.max(0, Math.ceil((skyState.endsAt - nowMs) / 1000)) : 0;
  const preCountdown = skyState.startedAt && nowMs < skyState.startedAt ? Math.ceil((skyState.startedAt - nowMs) / 1000) : 0;
  const hostAtmo = resolveSkyAtmosphereSettings(settings);
  const leMansProgress =
    skyState.startedAt && skyState.endsAt && skyState.endsAt > skyState.startedAt
      ? Math.max(0, Math.min(1, (nowMs - skyState.startedAt) / (skyState.endsAt - skyState.startedAt)))
      : 0;
  const phaseBadge =
    hostAtmo.timeOfDay === 'LE_MANS_CYCLE' ? getLeMansPhaseBadge(leMansProgress) : null;
  const graceRemaining =
    skyState.graceWindowEndsAt && nowMs < skyState.graceWindowEndsAt
      ? ((skyState.graceWindowEndsAt - nowMs) / 1000).toFixed(1)
      : null;

  const camOptions: Array<{ id: SkyCameraMode; en: string; ja: string }> = [
    { id: 'HOST_BLIMP', en: 'Blimp View', ja: '飛行船' },
    { id: 'HOST_LEAD', en: 'Lead Chase', ja: 'トップ追跡' },
    { id: 'HOST_ORBIT', en: 'Town Orbit', ja: 'パノラマ' },
  ];

  return (
    <div className="h-[100dvh] w-full bg-slate-950 text-white flex flex-col overflow-hidden select-none">
      {/* Compact Zero-Shift Header */}
      <header className="px-4 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <span className="px-2.5 py-1 rounded-lg bg-sky-500 text-slate-950 font-black text-xs shrink-0">
            PIN {roomCode}
          </span>
          <h1 className="font-black text-base sm:text-lg truncate">
            {settings.flightMode === 'CORRIDOR'
              ? isJa
                ? '✈️ スカイハイウェイ・ラリー'
                : '✈️ Corridor Sky Rally'
              : isJa
              ? '🧭 オールレンジ争奪戦 (3Dの街)'
              : '🧭 360° All-Range Town Scramble'}
          </h1>
        </div>

        {/* Camera Switcher + Phase Badge + Timer + Controls */}
        <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
          <div className="hidden md:grid grid-cols-3 rounded-xl bg-slate-800 p-0.5 border border-slate-700">
            {camOptions.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => void setHostCameraMode(c.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-black flex items-center justify-center gap-1 transition whitespace-nowrap ${
                  skyState.hostCameraMode === c.id
                    ? 'bg-sky-500 text-slate-950 shadow'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Camera className="w-3 h-3" />
                <span>{isJa ? c.ja : c.en}</span>
              </button>
            ))}
          </div>

          {phaseBadge && (
            <div className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800 border border-amber-400/40 text-amber-300 font-black text-xs whitespace-nowrap">
              <span>{phaseBadge.emoji}</span>
              <span>{isJa ? phaseBadge.labelJa : phaseBadge.labelEn}</span>
            </div>
          )}

          <div
            className={`px-3 py-1.5 rounded-xl font-black text-sm border ${
              remainingSec <= 10
                ? 'bg-rose-600 border-rose-300 animate-pulse'
                : 'bg-slate-800 border-slate-700 text-sky-300'
            }`}
          >
            ⏱️ {remainingSec}s
          </div>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 transition"
            aria-label="Settings"
          >
            <Settings className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => void finishFlight()}
            className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center gap-1 transition"
          >
            <Flag className="w-3.5 h-3.5" />
            <span>{isJa ? '終了' : 'Finish'}</span>
          </button>
        </div>
      </header>

      {/* Main 12-Col Landscape Split: 8-Col 3D Aerial Stage + 4-Col Prompt & Squadron Board */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
        <div className="lg:col-span-8 relative overflow-hidden">
          <SkyRally3DStage
            townSeed={skyState.townSeed}
            schoolId={activeSchool || 'futakotamagawa'}
            flightMode={settings.flightMode}
            promptMode={settings.promptMode}
            weather={settings.weather}
            timeOfDay={hostAtmo.timeOfDay}
            cloudCover={hostAtmo.cloudCover}
            precipitation={hostAtmo.precipitation}
            leMansProgress={leMansProgress}
            cameraMode={skyState.hostCameraMode || 'HOST_BLIMP'}
            rings={hostRings}
            remotePlanes={remotePlanes}
            isFlying={preCountdown <= 0 && isSceneReady}
            lowPower={false}
            showRadar={false}
            onLoadProgress={setLoadStage}
            onSceneReady={handleSceneReady}
          />

          {/* Pre-flight 3-2-1-GO Overlay */}
          {preCountdown > 0 && isSceneReady && (
            <div className="absolute inset-0 z-20 bg-slate-950/50 flex items-center justify-center pointer-events-none">
              <div className="text-8xl font-black text-amber-300 drop-shadow-2xl animate-bounce">
                {preCountdown}
              </div>
            </div>
          )}

          {!isSceneReady && (
            <SkyPreFlightSplash
              stage={loadStage}
              flightMode={settings.flightMode}
              isHost
              compact
              language={lang}
            />
          )}

          {/* First-Strike 4-Second Closing Window Banner */}
          {graceRemaining && skyState.firstStrikeNickname && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 px-5 py-2.5 rounded-2xl bg-amber-400 text-slate-950 border-2 border-white shadow-2xl font-black text-sm sm:text-base flex items-center gap-2 animate-pulse">
              <Zap className="w-5 h-5 fill-current" />
              <span>
                {isJa
                  ? `👑 ${skyState.firstStrikeNickname} が1番のり！あと ${graceRemaining} 秒！`
                  : `👑 FIRST STRIKE: ${skyState.firstStrikeNickname}! Closing in ${graceRemaining}s!`}
              </span>
            </div>
          )}
        </div>

        {/* Right 4-Col TV Command & Live Squadron Leaderboard */}
        <aside className="lg:col-span-4 bg-slate-900 border-l border-slate-800 p-4 flex flex-col gap-3 overflow-hidden">
          {/* Active Shared English Prompt Card (Readable from 8m away!) */}
          <div className="rounded-2xl bg-gradient-to-br from-indigo-900/90 to-slate-800 border-2 border-amber-400/80 p-4 text-center shrink-0">
            <div className="text-[11px] font-black uppercase tracking-widest text-amber-300 mb-1">
              {settings.flightMode === 'CORRIDOR'
                ? isJa
                  ? '各自スカイハイウェイ飛行中'
                  : 'CORRIDOR RALLY ACTIVE'
                : settings.scrambleRule === 'PERSONAL_SCRAMBLE'
                ? isJa
                  ? '各自マイターゲット飛行中'
                  : 'PERSONAL TARGETS ACTIVE'
                : isJa
                ? 'ターゲット英語'
                : 'ACTIVE TARGET'}
            </div>

            {isIndividualTargets ? (
              <div className="font-black text-lg text-white py-2">
                {settings.flightMode === 'CORRIDOR'
                  ? isJa
                    ? '各自のiPadで前方リングをくぐろう！'
                    : 'Each pilot is flying through their own corridor gates!'
                  : isJa
                  ? '各自のiPadの英語をさがそう！'
                  : 'Check your iPad for your personal target!'}
              </div>
            ) : currentSharedCard ? (
              <button
                type="button"
                onClick={() => speakWord(currentSharedCard.english)}
                className="w-full flex flex-col items-center gap-2 group"
              >
                {settings.promptMode === 'PIC_TO_WORD' && currentSharedCard.imageUrl ? (
                  <img
                    src={currentSharedCard.imageUrl}
                    alt={currentSharedCard.english}
                    className="w-24 h-24 object-contain rounded-xl bg-white p-1.5 shadow-lg"
                  />
                ) : (
                  <div className="text-3xl sm:text-4xl font-black text-white tracking-tight leading-tight">
                    {settings.promptMode === 'AUDIO_ONLY_TO_PIC' ? '🔊 Listen!' : currentSharedCard.english}
                  </div>
                )}
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400 text-slate-950 font-black text-xs group-hover:scale-105 transition">
                  <Volume2 className="w-3.5 h-3.5" />
                  {isJa ? '音声をもう1回' : 'Replay Audio'}
                </span>
              </button>
            ) : null}
          </div>

          {/* Live Top 10 Squadron Leaderboard */}
          <div className="flex-1 rounded-2xl bg-slate-950/70 border border-slate-800 p-3 flex flex-col overflow-hidden">
            <div className="text-xs font-black uppercase tracking-wider text-sky-400 mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5" />
                {isJa ? 'ライブ順位' : 'Live Squadron'}
              </span>
              <span className="text-slate-400">{leaderboard.length}</span>
            </div>
            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
              {leaderboard.slice(0, 12).map((p, idx) => (
                <div
                  key={p.id}
                  className={`px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-sm font-black ${
                    idx === 0
                      ? 'bg-amber-400/20 border border-amber-400/60'
                      : 'bg-slate-900 border border-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-5 text-center text-xs text-slate-400">{idx + 1}</span>
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
                    <span className="truncate">{p.nickname}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {p.streak >= 2 && (
                      <span className="text-xs text-orange-400 flex items-center">
                        <Flame className="w-3 h-3 fill-current" />
                        {p.streak}
                      </span>
                    )}
                    <span className="text-amber-300">{p.score}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>

      <SkyRallySettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onChange={updateSettings}
        lang={lang}
      />
    </div>
  );
};
