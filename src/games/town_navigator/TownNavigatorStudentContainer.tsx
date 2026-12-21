import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  CheckCircle2,
  Compass,
  Eye,
  Headphones,
  MapPin,
  Mic,
  Lock,
  RotateCcw,
  Trophy,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { soundEffects } from '@/services/soundEffects';
import { getServerTime } from '@/services/rtdbSafe';
import { useTownRoom } from './multiplayer/useTownRoom';
import { findNearestNamedBuilding } from './multiplayer/roundBuilder';
import { Town3DStage, type TownViewMode } from './Town3DStage';
import { Town2DMap } from './Town2DMap';
import { TownMapSketchStudent } from './TownMapSketchStudent';
import { getBuildingSpriteUrl } from './buildingSprites';
import { useTown2DNavigation } from './useTown2DNavigation';
import type { PlacedBuilding } from './townGenerator';
import type { TownPresentationMode } from './multiplayer/types';

interface TownNavigatorStudentContainerProps {
  roomCode: string;
  playerId: string;
  nickname: string;
  onExit: () => void;
}

const WRONG_CHECKIN_LOCKOUT_MS = 2500;

export const TownNavigatorStudentContainer: React.FC<TownNavigatorStudentContainerProps> = ({
  roomCode,
  playerId,
  nickname,
  onExit,
}) => {
  const { language: lang } = useLanguage();
  const { room, townState, layout, pushTelemetry, submitCheckIn } = useTownRoom({
    role: 'STUDENT',
    roomCode,
    playerId,
  });

  const [renderMode, setRenderMode] = useState<TownViewMode>('3D_ISO');
  const [checkedSteps, setCheckedSteps] = useState<Set<number>>(new Set());
  const [nearbyBuilding, setNearbyBuilding] = useState<PlacedBuilding | null>(null);
  const [wrongCheckInBuilding, setWrongCheckInBuilding] = useState<PlacedBuilding | null>(null);
  const [lockoutUntil, setLockoutUntil] = useState<number>(0);
  const [respawnTrigger, setRespawnTrigger] = useState<number>(0);
  const [nowMs, setNowMs] = useState(() => getServerTime());
  const [local2DPose, setLocal2DPose] = useState({ x: 0, z: 33, yaw: 0 });
  const [zoomFollow, setZoomFollow] = useState(false);
  const [headingUp, setHeadingUp] = useState(false);
  const [showGoFlash, setShowGoFlash] = useState(false);

  const localPoseRef = useRef({ x: 0, z: 33, yaw: 0 });

  // Enforce quiet classroom mode on student iPads
  useEffect(() => {
    soundEffects.setQuietClassroomMode(true);
    return () => soundEffects.setQuietClassroomMode(false);
  }, []);

  // Sync default student mode from host settings once loaded
  const syncedModeRef = useRef(false);
  useEffect(() => {
    const def = townState?.settings?.defaultStudentMode;
    if (def && !syncedModeRef.current) {
      syncedModeRef.current = true;
      if (def === '2D') setRenderMode('2D');
      else if (def === '3D_STREET') setRenderMode('3D_STREET');
      else setRenderMode('3D_ISO');
    }
  }, [townState?.settings?.defaultStudentMode]);

  // Reset checklist & lockout when a new round starts
  useEffect(() => {
    setCheckedSteps(new Set());
    setLockoutUntil(0);
    setWrongCheckInBuilding(null);
    if (townState?.currentRound) {
      const [sx, sz] = townState.currentRound.spawnPos;
      const sh = townState.currentRound.spawnHeading;
      localPoseRef.current = { x: sx, z: sz, yaw: sh };
      setLocal2DPose({ x: sx, z: sz, yaw: sh });
    }
  }, [townState?.currentRound?.roundIndex]);

  // Trigger brief GO! flash when BRIEFING transitions into ACTIVE
  const prevPhaseRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    const phase = townState?.phase;
    if (prevPhaseRef.current === 'BRIEFING' && phase === 'ACTIVE') {
      setShowGoFlash(true);
      const t = window.setTimeout(() => setShowGoFlash(false), 1150);
      prevPhaseRef.current = phase;
      return () => window.clearTimeout(t);
    }
    prevPhaseRef.current = phase;
  }, [townState?.phase]);

  const cr = townState?.currentRound;
  const isBriefing = townState?.phase === 'BRIEFING';
  const isActive = townState?.phase === 'ACTIVE';
  const isReveal = townState?.phase === 'ROUND_REVEAL';
  const isGameOver = townState?.phase === 'GAME_OVER' || room?.status === 'GAME_OVER';
  const presentationMode: TownPresentationMode = townState?.settings?.presentationMode ?? 'FULL';

  const isLockedOut = lockoutUntil > Date.now();
  const lastProximityCheckRef = useRef<number>(0);

  // 200ms UI clock (runs only during active BRIEFING/ACTIVE countdowns or lockout)
  const shouldTickClock = isBriefing || isActive || isLockedOut;
  useEffect(() => {
    if (!shouldTickClock) return;
    setNowMs(getServerTime());
    const id = window.setInterval(() => setNowMs(getServerTime()), 200);
    return () => window.clearInterval(id);
  }, [shouldTickClock, lockoutUntil]);

  const myPodium = useMemo(
    () => cr?.podium?.find((p) => p.playerId === playerId) ?? null,
    [cr?.podium, playerId]
  );

  const controlsLocked = !isActive || isLockedOut || Boolean(myPodium);

  // Handle pose updates from 3D stage or 2D nav hook
  const handleLocalPoseChange = useCallback(
    (x: number, z: number, yaw: number) => {
      localPoseRef.current = { x, z, yaw };
      if (isActive && !myPodium) {
        pushTelemetry(x, z, yaw);
      }
      if (layout) {
        const now = performance.now();
        if (now - lastProximityCheckRef.current >= 120) {
          lastProximityCheckRef.current = now;
          const nearest = findNearestNamedBuilding(x, z, layout.buildingsList);
          setNearbyBuilding((prev) =>
            prev?.id === nearest?.building.id ? prev : nearest?.building ?? null
          );
        }
      }
    },
    [isActive, myPodium, pushTelemetry, layout]
  );

  const podiumRef = useRef(cr?.podium ?? []);
  podiumRef.current = cr?.podium ?? [];

  const {
    joystickRef,
    joyKnob,
    onJoyDown,
    onJoyMove,
    onJoyUp,
    handleQuickTurn,
    handleQuickStepBlock,
  } = useTown2DNavigation({
    enabled: renderMode === '2D' && isActive && !controlsLocked,
    poseRef: localPoseRef,
    onPoseChange: (x, z, yaw) => {
      setLocal2DPose({ x, z, yaw });
      handleLocalPoseChange(x, z, yaw);
    },
    headingUp,
    enableKeyboard: true,
    speedMetersPerSec: 12.5,
    maxRadiusPx: 44,
    buildings: layout?.buildingsList,
  });

  const handleBackToStart = useCallback(() => {
    if (!cr || controlsLocked) return;
    const [sx, sz] = cr.spawnPos;
    const sh = cr.spawnHeading;
    localPoseRef.current = { x: sx, z: sz, yaw: sh };
    setLocal2DPose({ x: sx, z: sz, yaw: sh });
    lastProximityCheckRef.current = 0;
    if (layout) {
      const nearest = findNearestNamedBuilding(sx, sz, layout.buildingsList);
      setNearbyBuilding(nearest?.building ?? null);
    }
    setRespawnTrigger((n) => n + 1);
    pushTelemetry(sx, sz, sh);
  }, [cr, controlsLocked, layout, pushTelemetry]);

  // Explicit "I'm here!" check-in handler with 2.5s wrong-building vocab feedback lockout
  const handleCheckIn = async () => {
    if (!nearbyBuilding || controlsLocked) return;
    const checkedBuilding = nearbyBuilding;
    const { x, z, yaw } = localPoseRef.current;
    await submitCheckIn(checkedBuilding.id, x, z, yaw);

    // If host hasn't put us on the podium after 850ms, apply 2.5s wrong-building vocab lockout
    window.setTimeout(() => {
      if (!podiumRef.current.some((p) => p.playerId === playerId)) {
        setWrongCheckInBuilding(checkedBuilding);
        setLockoutUntil(Date.now() + WRONG_CHECKIN_LOCKOUT_MS);
        window.setTimeout(() => {
          setWrongCheckInBuilding((cur) => (cur?.id === checkedBuilding.id ? null : cur));
        }, WRONG_CHECKIN_LOCKOUT_MS + 400);
      }
    }, 850);
  };

  if (townState?.activityMode === 'MAP_SKETCH') {
    return (
      <TownMapSketchStudent
        roomCode={roomCode}
        playerId={playerId}
        nickname={nickname}
        onExit={onExit}
      />
    );
  }

  if (!townState || !cr) {
    return (
      <div className="h-[100dvh] w-full flex items-center justify-center bg-slate-950 text-white p-6">
        <div className="text-center space-y-2">
          <p className="text-xl font-black">{nickname}</p>
          <p className="text-sm text-slate-400">
            {lang === 'ja' ? '先生からのスタートを待っています…' : 'Waiting for teacher to start the race…'}
          </p>
        </div>
      </div>
    );
  }

  // ROUND_REVEAL or GAME_OVER summary screen (landscape 2-column)
  if (isReveal || isGameOver) {
    const myScore = cr.roundScores?.find((s) => s.playerId === playerId);
    return (
      <div className="h-[100dvh] w-full bg-slate-950 text-white p-6 flex items-center justify-center">
        <div className="w-full max-w-3xl grid grid-cols-1 md:grid-cols-2 gap-6 bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl">
          <div className="flex flex-col justify-center items-center text-center space-y-3">
            {cr.revealedTarget && getBuildingSpriteUrl(cr.revealedTarget.id) ? (
              <img
                src={getBuildingSpriteUrl(cr.revealedTarget.id)}
                alt={cr.revealedTarget.nameEn}
                className="w-28 h-28 object-contain drop-shadow-xl"
              />
            ) : (
              <Trophy className="w-12 h-12 text-amber-400" />
            )}
            <h2 className="text-2xl font-black">
              {isGameOver
                ? lang === 'ja' ? 'レース終了！' : 'Race Complete!'
                : lang === 'ja' ? 'テレビのリプレイを見よう！' : 'Watch the Replay on TV!'}
            </h2>
            {cr.revealedTarget && (
              <div className="px-4 py-2 rounded-2xl bg-emerald-950/70 border border-emerald-700 text-emerald-300 font-black">
                {cr.revealedTarget.nameEn} ({cr.revealedTarget.nameJa})
              </div>
            )}
          </div>

          <div className="flex flex-col justify-center space-y-3">
            {myScore ? (
              <>
                <div className="p-4 rounded-2xl bg-slate-800/80 flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-400">
                    {lang === 'ja' ? 'ゴールまでの距離' : 'Distance'}
                  </span>
                  <span className="text-lg font-black">
                    {myScore.distanceMeters === 0 ? '🎯 0m (Arrived!)' : `${myScore.distanceMeters}m`}
                  </span>
                </div>
                <div className="p-4 rounded-2xl bg-slate-800/80 flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-400">
                    {lang === 'ja' ? '今回のスコア' : 'Round Points'}
                  </span>
                  <span className="text-2xl font-black text-indigo-400">
                    +{myScore.roundPts}
                  </span>
                </div>
                <div className="p-4 rounded-2xl bg-indigo-950/60 border border-indigo-700 flex items-center justify-between">
                  <span className="text-sm font-bold text-indigo-300">
                    {lang === 'ja' ? '合計スコア' : 'Total Score'}
                  </span>
                  <span className="text-2xl font-black text-white">
                    {myScore.totalPts.toLocaleString()} pts
                  </span>
                </div>
              </>
            ) : (
              <p className="text-slate-400 text-center font-bold">
                {lang === 'ja' ? '次のラウンドを準備中…' : 'Preparing next round…'}
              </p>
            )}
            {isGameOver && (
              <button
                onClick={onExit}
                className="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 font-black text-sm"
              >
                {lang === 'ja' ? 'ポータルに戻る' : 'Back to Portal'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const briefingRemainSec = Math.max(0, Math.ceil((cr.briefingEndsAt - nowMs) / 1000));
  const lockoutRemainSec = Math.max(0, ((lockoutUntil - Date.now()) / 1000)).toFixed(1);
  const startSprite = getBuildingSpriteUrl(cr.startBuildingId);
  const nearbySprite = getBuildingSpriteUrl(nearbyBuilding?.id);

  return (
    <div className="h-[100dvh] w-full bg-slate-950 text-white flex flex-col overflow-hidden select-none">
      {/* Compact Top Bar */}
      <header className="px-3 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className="px-2.5 py-0.5 rounded-lg bg-indigo-600 font-black text-xs shrink-0">
            R{townState.roundIndex + 1}/{townState.totalRounds}
          </span>
          <span className="font-black text-sm truncate">
            {lang === 'ja' ? `スタート: ${cr.startNameJa}` : `Start: ${cr.startNameEn}`}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
          {isActive && !myPodium && (
            <button
              onClick={() => {
                const [sx, sz] = cr.spawnPos;
                const sh = cr.spawnHeading;
                localPoseRef.current = { x: sx, z: sz, yaw: sh };
                setLocal2DPose({ x: sx, z: sz, yaw: sh });
                setCheckedSteps(new Set());
                setRespawnTrigger((n) => n + 1);
                pushTelemetry(sx, sz, sh);
              }}
              className="px-3 py-1 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-300 font-black text-xs flex items-center gap-1.5 shrink-0"
              title="Teleport back to starting intersection"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {lang === 'ja' ? 'スタートに戻る' : 'Back to Start'}
            </button>
          )}
          <div className="grid grid-cols-3 rounded-xl bg-slate-800 p-0.5 border border-slate-700 shrink-0">
            {(
              [
                { id: '2D', label: '2D' },
                { id: '3D_ISO', label: '3D Iso' },
                { id: '3D_STREET', label: 'Street' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                onClick={() => setRenderMode(opt.id)}
                className={`px-2 py-1 rounded-lg font-black text-[11px] transition whitespace-nowrap ${
                  renderMode === opt.id
                    ? 'bg-indigo-600 text-white shadow'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Landscape Split: Viewport + Directions Checklist */}
      <main className="flex-1 grid grid-cols-1 md:grid-cols-12 min-h-0 overflow-hidden">
        {/* Driving Viewport (8 cols) */}
        <div className="md:col-span-8 relative min-h-0 bg-slate-900">
          {renderMode !== '2D' ? (
            <Town3DStage
              mode="STUDENT_DRIVE"
              townSeed={townState.townSeed}
              lowPower={true}
              spawnPos={cr.spawnPos}
              spawnHeading={cr.spawnHeading}
              studentCameraStyle={renderMode === '3D_ISO' ? 'ISO' : 'STREET'}
              respawnTrigger={respawnTrigger}
              controlsLocked={controlsLocked}
              joystickRef={joystickRef}
              onLocalPoseChange={handleLocalPoseChange}
              onRequest2DFallback={() => setRenderMode('2D')}
            />
          ) : (
            layout && (
              <Town2DMap
                buildings={layout.buildingsList}
                players={[
                  {
                    playerId,
                    nickname,
                    x: local2DPose.x,
                    z: local2DPose.z,
                    yaw: local2DPose.yaw,
                    color: '#38bdf8',
                    isSelf: true,
                    showLeftRightCues: true,
                  },
                ]}
                startBuildingId={cr.startBuildingId}
                nearbyBuildingId={nearbyBuilding?.id}
                showJapanese={townState.settings.showJapaneseHints}
                zoomFollowSelf={zoomFollow}
                headingUp={headingUp}
              />
            )
          )}

          {/* Top-Left Map Controls (2D Zoom / GPS Up + Back to Start in 2D & 3D) */}
          {isActive && !myPodium && (
            <div className="absolute top-3 left-3 flex items-center gap-1.5 z-10 flex-wrap">
              {renderMode === '2D' && (
                <>
                  <button
                    onClick={() => setZoomFollow((z) => !z)}
                    className={`px-2.5 py-1.5 rounded-xl font-black text-xs shadow-md backdrop-blur border transition ${
                      zoomFollow
                        ? 'bg-sky-600 text-white border-sky-400'
                        : 'bg-slate-900/90 text-slate-100 border-slate-700'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5 inline mr-1" />
                    {zoomFollow ? 'Zoom' : 'Full Map'}
                  </button>
                  <button
                    onClick={() => setHeadingUp((h) => !h)}
                    className={`px-2.5 py-1.5 rounded-xl font-black text-xs shadow-md backdrop-blur border transition ${
                      headingUp
                        ? 'bg-indigo-600 text-white border-indigo-400'
                        : 'bg-slate-900/90 text-slate-100 border-slate-700'
                    }`}
                  >
                    <Compass className="w-3.5 h-3.5 inline mr-1" />
                    {headingUp ? 'GPS Up' : 'North Up'}
                  </button>
                </>
              )}
              <button
                onClick={handleBackToStart}
                disabled={isLockedOut}
                className="px-2.5 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 disabled:opacity-50 text-slate-100 font-black text-xs shadow-md backdrop-blur border border-slate-700 flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{lang === 'ja' ? 'スタートへ' : 'Back to Start'}</span>
              </button>
            </div>
          )}

          {/* BRIEFING 3-2-1 Countdown Lock Overlay */}
          {isBriefing && (
            <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4 z-20">
              <div className="px-7 py-5 rounded-3xl bg-amber-500 border-4 border-white/80 text-slate-950 font-black text-center shadow-2xl">
                <div className="text-xs uppercase tracking-wider">
                  {presentationMode === 'SENSEI_LIVE' ? (
                    lang === 'ja' ? (
                      <>
                        <ruby>先生<rt>せんせい</rt></ruby>の<ruby>英語<rt>えいご</rt></ruby>を<ruby>聞<rt>き</rt></ruby>こう！
                      </>
                    ) : (
                      'LISTEN TO SENSEI!'
                    )
                  ) : presentationMode === 'AUDIO_ONLY' ? (
                    lang === 'ja' ? (
                      <>
                        テレビの<ruby>英語<rt>えいご</rt></ruby>を<ruby>聞<rt>き</rt></ruby>こう！
                      </>
                    ) : (
                      'LISTEN TO THE TV!'
                    )
                  ) : lang === 'ja' ? (
                    <>
                      <ruby>道案内<rt>みちあんない</rt></ruby>をよく<ruby>読<rt>よ</rt></ruby>んでね！
                    </>
                  ) : (
                    'READ THE DIRECTIONS!'
                  )}
                </div>
                <div className="text-5xl mt-1 leading-none">
                  {briefingRemainSec <= 3 ? briefingRemainSec : `GO IN ${briefingRemainSec}…`}
                </div>
              </div>
            </div>
          )}

          {/* GO! Launch Flash */}
          {showGoFlash && isActive && (
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center z-20">
              <div className="px-10 py-4 rounded-full bg-emerald-500 border-4 border-white text-slate-950 shadow-2xl animate-bounce">
                <span className="text-5xl font-black tracking-wider">GO!</span>
              </div>
            </div>
          )}

          {/* Wrong-Building Vocabulary Feedback Toast (during 2.5s Lockout) */}
          {wrongCheckInBuilding && isLockedOut && (
            <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 px-4 py-2.5 rounded-2xl bg-rose-600/95 text-white shadow-2xl border-2 border-rose-300 flex items-center gap-3 animate-bounce max-w-[90%]">
              {getBuildingSpriteUrl(wrongCheckInBuilding.id) && (
                <img
                  src={getBuildingSpriteUrl(wrongCheckInBuilding.id)}
                  alt={wrongCheckInBuilding.nameEn}
                  className="w-11 h-11 object-contain shrink-0 drop-shadow"
                />
              )}
              <div className="leading-tight min-w-0">
                <p className="font-black text-sm truncate">
                  Oops! That&apos;s the <span className="underline">{wrongCheckInBuilding.nameEn}</span>!
                </p>
                <p className="text-xs text-rose-100 font-bold truncate">
                  {lang === 'ja'
                    ? `ここは${wrongCheckInBuilding.nameJa}だよ！あと ${lockoutRemainSec}秒`
                    : `Keep looking! Wait ${lockoutRemainSec}s`}
                </p>
              </div>
            </div>
          )}

          {/* Podium Arrived Banner */}
          {myPodium && (
            <div className="absolute inset-x-4 top-4 p-4 rounded-3xl bg-amber-500 text-slate-950 font-black text-center shadow-2xl">
              {myPodium.place === 1 ? '🥇 1ST PLACE!' : myPodium.place === 2 ? '🥈 2ND PLACE!' : '🥉 3RD PLACE!'}{' '}
              ({(myPodium.finishMs / 1000).toFixed(1)}s)
            </div>
          )}

          {/* Bottom-Left Touch Virtual Joystick + 2D Quick Block Controls */}
          {isActive && !myPodium && (
            <div className="absolute bottom-4 left-4 flex items-end gap-3 z-10">
              <div
                onPointerDown={onJoyDown}
                onPointerMove={onJoyMove}
                onPointerUp={onJoyUp}
                onPointerCancel={onJoyUp}
                className="w-28 h-28 rounded-full bg-slate-900/60 border-2 border-white/30 backdrop-blur flex items-center justify-center touch-none"
              >
                <div
                  className="w-12 h-12 rounded-full bg-white/90 shadow-lg transition-transform duration-75"
                  style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
                />
              </div>

              {renderMode === '2D' && !isLockedOut && (
                <div className="flex flex-col gap-1.5">
                  <button
                    onClick={handleQuickStepBlock}
                    className="px-3 py-2 rounded-xl bg-sky-600/95 hover:bg-sky-500 text-white font-black text-xs shadow-lg flex items-center justify-center gap-1"
                  >
                    <ArrowUp className="w-4 h-4" />
                    <span>1 Block</span>
                  </button>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => handleQuickTurn('LEFT')}
                      className="px-2.5 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-white font-black text-xs shadow-lg border border-white/20"
                    >
                      ↺ L
                    </button>
                    <button
                      onClick={() => handleQuickTurn('RIGHT')}
                      className="px-2.5 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-white font-black text-xs shadow-lg border border-white/20"
                    >
                      R ↻
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Bottom-Right Explicit "I'm here!" Check-In Button */}
          {isActive && !myPodium && (
            <div className="absolute bottom-4 right-4 flex flex-col items-end gap-2 z-10">
              {isLockedOut ? (
                <div className="px-5 py-3.5 rounded-2xl bg-rose-600 text-white font-black text-sm shadow-xl flex items-center gap-2">
                  <Lock className="w-4 h-4" />
                  {wrongCheckInBuilding
                    ? lang === 'ja'
                      ? `${wrongCheckInBuilding.nameJa}じゃないよ！ ${lockoutRemainSec}s`
                      : `Not ${wrongCheckInBuilding.nameEn}! ${lockoutRemainSec}s`
                    : lang === 'ja'
                    ? `ちがう建物だよ！ ${lockoutRemainSec}s`
                    : `Wrong building! Wait ${lockoutRemainSec}s`}
                </div>
              ) : (
                <button
                  onClick={handleCheckIn}
                  disabled={!nearbyBuilding}
                  className={`px-4 py-3 rounded-2xl font-black text-sm shadow-2xl flex items-center gap-2.5 transition-all ${
                    nearbyBuilding
                      ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 scale-105'
                      : 'bg-slate-800/80 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  {nearbySprite ? (
                    <img
                      src={nearbySprite}
                      alt={nearbyBuilding?.nameEn}
                      className="w-8 h-8 object-contain shrink-0 drop-shadow"
                    />
                  ) : (
                    <MapPin className="w-5 h-5 shrink-0" />
                  )}
                  <span>
                    {nearbyBuilding
                      ? `I'm here! (${nearbyBuilding.nameEn})`
                      : lang === 'ja'
                      ? '建物の前で押そう'
                      : 'Walk to a building'}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Right Wing: Directions Checklist OR Listening Challenge Card (4 cols) */}
        <aside className="md:col-span-4 bg-slate-900 border-l border-slate-800 p-3 flex flex-col min-h-0 overflow-y-auto space-y-2">
          <div className="text-[11px] font-black uppercase tracking-wider text-indigo-400">
            {lang === 'ja' ? '道案内ステップ' : 'DIRECTIONS'}
          </div>

          {/* Persistent Step 0: Starting Point + Sprite */}
          <div className="p-2.5 rounded-2xl bg-indigo-950/60 border border-indigo-500/40 flex items-center gap-2.5">
            {startSprite ? (
              <img
                src={startSprite}
                alt={cr.startNameEn}
                className="w-10 h-10 object-contain shrink-0 drop-shadow"
              />
            ) : (
              <span className="w-5 h-5 rounded-full bg-amber-400 text-slate-950 font-black text-[11px] flex items-center justify-center shrink-0">
                ★
              </span>
            )}
            <div className="min-w-0">
              <div className="font-black text-sm text-amber-300 leading-snug">
                Start at the {cr.startNameEn}.
              </div>
              {townState.settings.showJapaneseHints && (
                <div className="text-[11px] text-indigo-200/80 mt-0.5">
                  「{cr.startNameJa}」からスタート！
                </div>
              )}
            </div>
          </div>

          {presentationMode === 'FULL' ? (
            cr.stepsEn.map((step, idx) => {
              const done = checkedSteps.has(idx);
              const canCheck = townState.settings.showStepChecklist;
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={!canCheck}
                  onClick={() => {
                    if (!canCheck) return;
                    setCheckedSteps((prev) => {
                      const next = new Set(prev);
                      if (next.has(idx)) next.delete(idx);
                      else next.add(idx);
                      return next;
                    });
                  }}
                  className={`w-full text-left p-2.5 rounded-2xl border transition-all flex items-start gap-2 ${
                    done
                      ? 'bg-emerald-950/40 border-emerald-700/70 opacity-70'
                      : 'bg-slate-800/80 border-slate-700'
                  }`}
                >
                  <span className="mt-0.5 shrink-0">
                    {done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <span className="w-5 h-5 rounded-full bg-indigo-600 text-white font-black text-[11px] flex items-center justify-center">
                        {idx + 1}
                      </span>
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className={`font-bold text-sm leading-snug ${done ? 'line-through' : ''}`}>
                      {step}
                    </div>
                    {townState.settings.showJapaneseHints && cr.stepsJa[idx] && (
                      <div className="text-[11px] text-slate-400 mt-0.5">{cr.stepsJa[idx]}</div>
                    )}
                  </div>
                </button>
              );
            })
          ) : (
            <div className="flex-1 rounded-2xl bg-purple-950/40 border-2 border-dashed border-purple-700/70 p-4 flex flex-col items-center justify-center text-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-purple-600/90 text-white flex items-center justify-center shadow-lg">
                {presentationMode === 'SENSEI_LIVE' ? (
                  <Mic className="w-6 h-6" />
                ) : (
                  <Headphones className="w-6 h-6" />
                )}
              </div>
              <div>
                <p className="font-black text-base text-purple-200">
                  {presentationMode === 'SENSEI_LIVE'
                    ? lang === 'ja'
                      ? '先生の英語を聞こう！'
                      : 'Listen to Sensei!'
                    : lang === 'ja'
                    ? 'テレビの英語を聞こう！'
                    : 'Listen to the TV!'}
                </p>
                <p className="text-xs font-semibold text-slate-300 mt-1">
                  {lang === 'ja'
                    ? 'よく聞いてゴールを見つけたら「I’m here!」をタップ！'
                    : 'Listen closely and tap “I’m here!” at the right building.'}
                </p>
              </div>
              <div className="grid grid-cols-3 gap-1.5 w-full text-[11px] font-black text-slate-200 pt-1">
                <div className="py-1.5 rounded-xl bg-slate-800/80 border border-slate-700">← Left</div>
                <div className="py-1.5 rounded-xl bg-slate-800/80 border border-slate-700">↑ Straight</div>
                <div className="py-1.5 rounded-xl bg-slate-800/80 border border-slate-700">Right →</div>
              </div>
            </div>
          )}
        </aside>
      </main>
    </div>
  );
};
