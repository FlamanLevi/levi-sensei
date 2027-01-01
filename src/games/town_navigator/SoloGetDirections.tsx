import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Compass,
  Eye,
  Headphones,
  HelpCircle,
  Map as MapIcon,
  MapPin,
  Navigation,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useClassroom } from '@/context/ClassroomContext';
import { useAudio } from '@/context/AudioContext';
import { soundEffects } from '@/services/soundEffects';
import { generateTownLayout, PlacedBuilding } from './townGenerator';
import { layoutFromBlueprint, type TownBlueprint } from './townBlueprint';
import { buildRaceRoundPlan, findNearestNamedBuilding } from './multiplayer/roundBuilder';
import type {
  HostSecretRoundPlan,
  TownCurriculumGrade,
  TownDifficulty,
} from './multiplayer/types';
import { Town2DMap } from './Town2DMap';
import { Town3DStage, TownViewMode } from './Town3DStage';
import { getBuildingSpriteUrl } from './buildingSprites';
import { useTown2DNavigation } from './useTown2DNavigation';
import { speakDirectionSuite, stopDirectionVoice } from './directionVoicePlayer';

export type GetDirectionsScaffold = 'GUIDED' | 'STANDARD' | 'LISTENING';

interface SoloGetDirectionsProps {
  initialViewMode?: TownViewMode;
  initialGrade?: TownCurriculumGrade;
  initialSeed?: number;
  customBlueprint?: TownBlueprint | null;
  onBackToHub: () => void;
}

export const SoloGetDirections: React.FC<SoloGetDirectionsProps> = ({
  initialViewMode = '3D_ISO',
  initialGrade,
  initialSeed,
  customBlueprint = null,
  onBackToHub,
}) => {
  const { language: lang } = useLanguage();
  const { activeSchool, activeGrade, activeClassId } = useClassroom();
  const { isMuted } = useAudio();

  const curriculumGrade: TownCurriculumGrade = useMemo(() => {
    if (initialGrade === 5 || initialGrade === 6) return initialGrade;
    if (activeGrade === 'ES_G6' || (activeClassId && activeClassId.startsWith('6'))) {
      return 6;
    }
    return 5;
  }, [initialGrade, activeGrade, activeClassId]);

  const [townSeed, setTownSeed] = useState<number>(
    () => customBlueprint?.ambientSeed ?? initialSeed ?? Math.floor(Math.random() * 899999) + 100000
  );
  const [viewMode, setViewMode] = useState<TownViewMode>(initialViewMode);
  const [difficulty, setDifficulty] = useState<TownDifficulty>('MEDIUM');
  const [scaffold, setScaffold] = useState<GetDirectionsScaffold>('STANDARD');
  const [zoomFollow, setZoomFollow] = useState<boolean>(false);
  const [headingUp, setHeadingUp] = useState<boolean>(false);
  const [missionIndex, setMissionIndex] = useState<number>(0);
  const [score, setScore] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);

  const usedTargetsRef = useRef<Set<string>>(new Set());
  const roundVoiceRef = useRef<string | undefined>(undefined);

  const layout = useMemo(
    () =>
      customBlueprint
        ? layoutFromBlueprint(customBlueprint, { schoolId: activeSchool || 'futakotamagawa' })
        : generateTownLayout(townSeed, { schoolId: activeSchool || 'futakotamagawa' }),
    [customBlueprint, townSeed, activeSchool]
  );

  const mission: HostSecretRoundPlan = useMemo(() => {
    const plan = buildRaceRoundPlan(
      layout.buildingsList,
      missionIndex,
      difficulty,
      usedTargetsRef.current,
      townSeed,
      curriculumGrade
    );
    usedTargetsRef.current.add(plan.targetBuildingId);
    if (usedTargetsRef.current.size > 16) {
      usedTargetsRef.current.clear();
    }
    return plan;
  }, [layout, missionIndex, difficulty, townSeed, curriculumGrade]);

  const targetBuilding = useMemo(
    () => layout.buildingsList.find((b) => b.id === mission.targetBuildingId) ?? null,
    [layout, mission.targetBuildingId]
  );

  const [pose, setPose] = useState<{ x: number; z: number; yaw: number }>({
    x: mission.spawnPos[0],
    z: mission.spawnPos[1],
    yaw: mission.spawnHeading,
  });
  const poseRef = useRef(pose);
  const viewModeRef = useRef<TownViewMode>(viewMode);
  viewModeRef.current = viewMode;
  const [stageSpawn, setStageSpawn] = useState<{ pos: [number, number]; heading: number }>(() => ({
    pos: mission.spawnPos,
    heading: mission.spawnHeading,
  }));
  const [traveledPath, setTraveledPath] = useState<Array<{ x: number; z: number }>>([
    { x: mission.spawnPos[0], z: mission.spawnPos[1] },
  ]);
  const traveledPathRef = useRef<Array<{ x: number; z: number }>>([
    { x: mission.spawnPos[0], z: mission.spawnPos[1] },
  ]);
  const lastProximityCheckRef = useRef<number>(0);
  const [activeSpokenStep, setActiveSpokenStep] = useState<number | null>(null);
  const [checkedSteps, setCheckedSteps] = useState<Set<number>>(new Set());
  const [nearbyBuilding, setNearbyBuilding] = useState<PlacedBuilding | null>(null);
  const [respawnTrigger, setRespawnTrigger] = useState<number>(0);
  const [missionStatus, setMissionStatus] = useState<'PLAYING' | 'SUCCESS'>('PLAYING');
  const [wrongFeedback, setWrongFeedback] = useState<PlacedBuilding | null>(null);

  const handleSelectViewMode = useCallback((nextMode: TownViewMode) => {
    const prevMode = viewModeRef.current;
    if (nextMode === '2D') {
      setPose({ ...poseRef.current });
      setTraveledPath([...traveledPathRef.current]);
    } else if (prevMode === '2D') {
      setStageSpawn({
        pos: [poseRef.current.x, poseRef.current.z],
        heading: poseRef.current.yaw,
      });
    }
    setViewMode(nextMode);
  }, []);

  // Reset pose & speak new directions whenever mission changes
  useEffect(() => {
    const startPose = {
      x: mission.spawnPos[0],
      z: mission.spawnPos[1],
      yaw: mission.spawnHeading,
    };
    poseRef.current = startPose;
    setPose(startPose);
    setStageSpawn({ pos: mission.spawnPos, heading: mission.spawnHeading });
    const startPath = [{ x: startPose.x, z: startPose.z }];
    traveledPathRef.current = startPath;
    setTraveledPath(startPath);
    lastProximityCheckRef.current = 0;
    setActiveSpokenStep(null);
    setCheckedSteps(new Set());
    setMissionStatus('PLAYING');
    setWrongFeedback(null);
    setRespawnTrigger((n) => n + 1);
    roundVoiceRef.current = undefined;

    const nearest = findNearestNamedBuilding(startPose.x, startPose.z, layout.buildingsList);
    setNearbyBuilding(nearest?.building ?? null);

    if (!isMuted) {
      speakDirectionSuite({
        startBuildingId: mission.startBuildingId,
        startNameEn: mission.startNameEn,
        stepsEn: mission.stepsEn,
        isMuted,
        onStepChange: (idx) => setActiveSpokenStep(idx),
      }).then((v) => {
        if (v) roundVoiceRef.current = v;
      });
    }

    return () => stopDirectionVoice();
  }, [mission, layout.buildingsList]);

  useEffect(() => () => stopDirectionVoice(), []);

  const handleReplayAudio = useCallback(() => {
    if (isMuted) return;
    speakDirectionSuite({
      startBuildingId: mission.startBuildingId,
      startNameEn: mission.startNameEn,
      stepsEn: mission.stepsEn,
      isMuted,
      voiceId: roundVoiceRef.current,
      onStepChange: (idx) => setActiveSpokenStep(idx),
    }).then((v) => {
      if (v) roundVoiceRef.current = v;
    });
  }, [isMuted, mission]);

  const updatePose = useCallback(
    (x: number, z: number, yaw: number) => {
      poseRef.current = { x, z, yaw };
      const path = traveledPathRef.current;
      const last = path[path.length - 1];
      if (!last || Math.hypot(x - last.x, z - last.z) >= 2.2) {
        const nextPath = [...path.slice(-120), { x, z }];
        traveledPathRef.current = nextPath;
        if (viewModeRef.current === '2D') {
          setTraveledPath(nextPath);
        }
      }
      if (viewModeRef.current === '2D') {
        setPose({ x, z, yaw });
      }
      const now = performance.now();
      if (now - lastProximityCheckRef.current >= 120) {
        lastProximityCheckRef.current = now;
        const nearest = findNearestNamedBuilding(x, z, layout.buildingsList);
        setNearbyBuilding((prev) =>
          prev?.id === nearest?.building.id ? prev : nearest?.building ?? null
        );
      }
    },
    [layout.buildingsList]
  );

  const {
    joystickRef,
    joyKnob,
    onJoyDown,
    onJoyMove,
    onJoyUp,
    handleQuickTurn,
    handleQuickStepBlock,
  } = useTown2DNavigation({
    enabled: viewMode === '2D' && missionStatus === 'PLAYING',
    poseRef,
    onPoseChange: (x, z, yaw) => updatePose(x, z, yaw),
    headingUp,
    enableKeyboard: true,
    speedMetersPerSec: 14.0,
    maxRadiusPx: 42,
    buildings: layout.buildingsList,
    targetBuilding,
  });

  const handleBackToStart = () => {
    const startPose = {
      x: mission.spawnPos[0],
      z: mission.spawnPos[1],
      yaw: mission.spawnHeading,
    };
    poseRef.current = startPose;
    setPose(startPose);
    setStageSpawn({ pos: mission.spawnPos, heading: mission.spawnHeading });
    const startPath = [{ x: startPose.x, z: startPose.z }];
    traveledPathRef.current = startPath;
    setTraveledPath(startPath);
    lastProximityCheckRef.current = 0;
    const nearest = findNearestNamedBuilding(startPose.x, startPose.z, layout.buildingsList);
    setNearbyBuilding(nearest?.building ?? null);
    setRespawnTrigger((n) => n + 1);
    setWrongFeedback(null);
  };

  const handleCheckIn = () => {
    if (!nearbyBuilding || missionStatus !== 'PLAYING') return;
    if (nearbyBuilding.id === mission.targetBuildingId) {
      soundEffects.playCorrect();
      const pts = scaffold === 'LISTENING' ? 300 : scaffold === 'STANDARD' ? 200 : 100;
      setScore((s) => s + pts);
      setStreak((st) => st + 1);
      setWrongFeedback(null);
      setMissionStatus('SUCCESS');
    } else {
      soundEffects.playIncorrect();
      setStreak(0);
      setWrongFeedback(nearbyBuilding);
      window.setTimeout(() => {
        setWrongFeedback((prev) => (prev?.id === nearbyBuilding.id ? null : prev));
      }, 3200);
    }
  };

  const handleNextMission = () => {
    setMissionIndex((i) => i + 1);
  };

  const handleNewTown = () => {
    usedTargetsRef.current.clear();
    setTownSeed(Math.floor(Math.random() * 899999) + 100000);
    setMissionIndex(0);
  };

  const targetSprite = getBuildingSpriteUrl(mission.targetBuildingId);
  const nearbySprite = getBuildingSpriteUrl(nearbyBuilding?.id);

  return (
    <div className="h-[100dvh] w-full bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col overflow-hidden select-none">
      {/* Zero-Shift Bilingual Header */}
      <header className="px-3 sm:px-4 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            onClick={onBackToHub}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition shrink-0"
            aria-label="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="font-black text-sm sm:text-base truncate">
              {lang === 'ja' ? (
                <>
                  <ruby>道案内<rt>みちあんない</rt></ruby>を<ruby>聞<rt>き</rt></ruby>く —{' '}
                  <span className="text-sky-600 dark:text-sky-400">Get Directions</span>
                </>
              ) : (
                'Get Directions — Listen & Navigate'
              )}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
          {/* Score Pill */}
          <div className="px-2.5 py-1 rounded-xl bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 font-black text-xs flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5" />
            <span>{score}</span>
            {streak >= 2 && <span className="text-orange-600 dark:text-orange-400">🔥{streak}</span>}
          </div>

          {/* 2D / 3D Iso / Street Switch */}
          <div className="grid grid-cols-3 rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700 shrink-0">
            {(
              [
                { id: '2D', label: '2D' },
                { id: '3D_ISO', label: '3D Iso' },
                { id: '3D_STREET', label: 'Street' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                onClick={() => handleSelectViewMode(opt.id)}
                className={`px-2 py-1 rounded-lg font-black text-[11px] transition whitespace-nowrap ${
                  viewMode === opt.id
                    ? opt.id === '2D'
                      ? 'bg-sky-600 text-white shadow'
                      : 'bg-indigo-600 text-white shadow'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Difficulty Cycle */}
          <button
            onClick={() => {
              const order: TownDifficulty[] = ['EASY', 'MEDIUM', 'HARD'];
              setDifficulty(order[(order.indexOf(difficulty) + 1) % order.length]);
            }}
            className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-black text-xs border border-slate-200 dark:border-slate-700"
          >
            {difficulty === 'EASY' ? '★ Easy' : difficulty === 'MEDIUM' ? '★★ Med' : '★★★ Hard'}
          </button>

          <button
            onClick={handleNewTown}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
            title={lang === 'ja' ? '新しい街' : 'New Town'}
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Landscape Twin-Wing Stage */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 p-3 min-h-0 overflow-hidden">
        {/* Left: 2D Illustrated Map or 3D Iso/Street View (8 cols) */}
        <section className="lg:col-span-8 relative rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 shadow-lg min-h-0">
          {viewMode === '2D' ? (
            <Town2DMap
              buildings={layout.buildingsList}
              players={[
                {
                  playerId: 'self',
                  nickname: 'You',
                  x: pose.x,
                  z: pose.z,
                  yaw: pose.yaw,
                  color: '#0284c7',
                  isSelf: true,
                  showLeftRightCues: true,
                },
              ]}
              startBuildingId={mission.startBuildingId}
              revealedTargetId={
                scaffold === 'GUIDED' || missionStatus === 'SUCCESS'
                  ? mission.targetBuildingId
                  : undefined
              }
              nearbyBuildingId={nearbyBuilding?.id}
              optimalPath={
                scaffold === 'GUIDED' || missionStatus === 'SUCCESS'
                  ? mission.optimalPath
                  : undefined
              }
              traveledPath={traveledPath}
              showJapanese={scaffold === 'GUIDED'}
              zoomFollowSelf={zoomFollow}
              headingUp={headingUp}
            />
          ) : (
            <Town3DStage
              mode="STUDENT_DRIVE"
              townSeed={townSeed}
              customLayout={customBlueprint ? layout : null}
              schoolId={activeSchool || 'futakotamagawa'}
              lowPower
              spawnPos={stageSpawn.pos}
              spawnHeading={stageSpawn.heading}
              studentCameraStyle={viewMode === '3D_ISO' ? 'ISO' : 'STREET'}
              controlsLocked={missionStatus !== 'PLAYING'}
              joystickRef={joystickRef}
              onLocalPoseChange={updatePose}
              revealedTargetPos={mission.targetWorldPos}
              showTargetBeacon={scaffold === 'GUIDED' || missionStatus === 'SUCCESS'}
              respawnTrigger={respawnTrigger}
              onRequest2DFallback={() => handleSelectViewMode('2D')}
            />
          )}

          {/* Top-Left Map Controls (2D Zoom / Heading-Up / Back to Start) */}
          <div className="absolute top-3 left-3 flex items-center gap-1.5 flex-wrap">
            {viewMode === '2D' && (
              <>
                <button
                  onClick={() => setZoomFollow((z) => !z)}
                  className={`px-2.5 py-1.5 rounded-xl font-black text-xs shadow-md backdrop-blur border transition ${
                    zoomFollow
                      ? 'bg-sky-600 text-white border-sky-400'
                      : 'bg-white/90 dark:bg-slate-900/90 text-slate-800 dark:text-slate-100 border-slate-300 dark:border-slate-700'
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
                      : 'bg-white/90 dark:bg-slate-900/90 text-slate-800 dark:text-slate-100 border-slate-300 dark:border-slate-700'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5 inline mr-1" />
                  {headingUp ? 'GPS Up' : 'North Up'}
                </button>
              </>
            )}
            <button
              onClick={handleBackToStart}
              className="px-2.5 py-1.5 rounded-xl bg-white/90 dark:bg-slate-900/90 hover:bg-white text-slate-800 dark:text-slate-100 font-black text-xs shadow-md backdrop-blur border border-slate-300 dark:border-slate-700 flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {lang === 'ja' ? 'スタートへ' : 'Back to Start'}
            </button>
          </div>

          {/* Wrong Building Vocabulary Feedback Toast */}
          {wrongFeedback && (
            <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 px-4 py-2.5 rounded-2xl bg-rose-600/95 text-white shadow-2xl border border-rose-400 flex items-center gap-3 animate-bounce">
              {getBuildingSpriteUrl(wrongFeedback.id) && (
                <img
                  src={getBuildingSpriteUrl(wrongFeedback.id)}
                  alt={wrongFeedback.nameEn}
                  className="w-10 h-10 object-contain shrink-0 drop-shadow"
                />
              )}
              <div className="text-left leading-tight">
                <p className="font-black text-sm">
                  Oops! That&apos;s the <span className="underline">{wrongFeedback.nameEn}</span>!
                </p>
                <p className="text-xs text-rose-100 font-bold">
                  {lang === 'ja'
                    ? `ここは${wrongFeedback.nameJa}だよ！もう一度さがそう！`
                    : 'Keep following the directions!'}
                </p>
              </div>
            </div>
          )}

          {/* Bottom-Left: Touch Joystick (works in both 2D & 3D) */}
          {missionStatus === 'PLAYING' && (
            <div className="absolute bottom-3 left-3 flex items-end gap-2">
              <div
                onPointerDown={onJoyDown}
                onPointerMove={onJoyMove}
                onPointerUp={onJoyUp}
                onPointerCancel={onJoyUp}
                className="w-24 h-24 rounded-full bg-slate-900/65 border-2 border-white/40 backdrop-blur-sm flex items-center justify-center touch-none shadow-xl"
              >
                <div
                  className="w-10 h-10 rounded-full bg-sky-500 border-2 border-white shadow-lg"
                  style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
                />
              </div>

              {/* Crisp 1-Tap Turn & Block-Step Buttons in 2D Mode */}
              {viewMode === '2D' && (
                <div className="flex items-center gap-1 bg-slate-900/75 backdrop-blur-md p-1.5 rounded-2xl border border-white/20 shadow-xl">
                  <button
                    onClick={() => handleQuickTurn('LEFT')}
                    className="w-10 h-10 rounded-xl bg-sky-600 hover:bg-sky-500 active:scale-95 text-white font-black flex items-center justify-center"
                    title="Turn Left"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <button
                    onClick={handleQuickStepBlock}
                    className="px-3 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-black text-xs flex items-center gap-1"
                    title="Go Straight 1 Block"
                  >
                    <ArrowUp className="w-4 h-4" />
                    <span>1 blk</span>
                  </button>
                  <button
                    onClick={() => handleQuickTurn('RIGHT')}
                    className="w-10 h-10 rounded-xl bg-orange-600 hover:bg-orange-500 active:scale-95 text-white font-black flex items-center justify-center"
                    title="Turn Right"
                  >
                    <ArrowRight className="w-5 h-5" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Bottom-Right: Explicit "I'm Here!" Check-In Card */}
          {missionStatus === 'PLAYING' && nearbyBuilding && (
            <div className="absolute bottom-3 right-3 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-2 border-emerald-500 rounded-2xl p-2.5 shadow-2xl flex items-center gap-3 max-w-[280px]">
              {nearbySprite && (
                <img
                  src={nearbySprite}
                  alt={nearbyBuilding.nameEn}
                  className="w-12 h-12 object-contain shrink-0"
                />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  {lang === 'ja' ? '目の前の建物' : 'In Front Of'}
                </p>
                <p className="font-black text-sm truncate">{nearbyBuilding.nameEn}</p>
                <button
                  onClick={handleCheckIn}
                  className="mt-1.5 w-full py-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-black text-xs flex items-center justify-center gap-1 shadow"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  {lang === 'ja' ? 'ここだ！(I’m here!)' : "I'm here!"}
                </button>
              </div>
            </div>
          )}

          {/* Success Celebration Overlay */}
          {missionStatus === 'SUCCESS' && (
            <div className="absolute inset-x-4 bottom-4 z-20 bg-emerald-950/95 border-2 border-emerald-400 rounded-3xl p-4 text-white shadow-2xl flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                {targetSprite && (
                  <img
                    src={targetSprite}
                    alt={mission.targetNameEn}
                    className="w-16 h-16 object-contain shrink-0 drop-shadow-lg"
                  />
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-emerald-300 font-black text-xs uppercase">
                    <Sparkles className="w-4 h-4" />
                    {lang === 'ja' ? 'ミッションクリア！' : 'Destination Found!'}
                  </div>
                  <h2 className="text-lg sm:text-xl font-black truncate">
                    Here is the {mission.targetNameEn}!
                  </h2>
                  <p className="text-xs text-emerald-200 font-bold">
                    {mission.targetNameJa} — Great listening!
                  </p>
                </div>
              </div>
              <button
                onClick={handleNextMission}
                className="px-5 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 active:scale-95 text-slate-950 font-black text-sm shrink-0 flex items-center gap-1.5 shadow-lg"
              >
                <span>{lang === 'ja' ? '次の問題へ' : 'Next Mission'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </section>

        {/* Right: Directions Briefing, Audio & Checklist Wing (4 cols) */}
        <aside className="lg:col-span-4 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-3.5 flex flex-col gap-3 min-h-0 overflow-hidden shadow-lg">
          {/* Scaffolding Mode Selector */}
          <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl shrink-0">
            {(
              [
                { id: 'GUIDED', labelEn: 'Guided', labelJa: 'ガイド', icon: Navigation },
                { id: 'STANDARD', labelEn: 'Standard', labelJa: '標準', icon: MapIcon },
                { id: 'LISTENING', labelEn: 'Audio Only', labelJa: '音声のみ', icon: Headphones },
              ] as const
            ).map(({ id, labelEn, labelJa, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setScaffold(id)}
                className={`py-1.5 px-2 rounded-xl font-black text-xs flex items-center justify-center gap-1 transition ${
                  scaffold === id
                    ? 'bg-sky-600 text-white shadow'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{lang === 'ja' ? labelJa : labelEn}</span>
              </button>
            ))}
          </div>

          {/* Dialogue Header: "Excuse me. Where is the ___?" */}
          <div className="rounded-2xl bg-gradient-to-br from-sky-50 to-indigo-50 dark:from-sky-950/50 dark:to-indigo-950/50 border border-sky-200 dark:border-sky-800 p-3 flex items-center gap-3 shrink-0">
            {scaffold !== 'LISTENING' && targetSprite ? (
              <img
                src={targetSprite}
                alt={mission.targetNameEn}
                className="w-16 h-16 object-contain shrink-0 drop-shadow"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-indigo-100 dark:bg-indigo-900/70 flex items-center justify-center text-indigo-600 dark:text-indigo-300 shrink-0">
                <HelpCircle className="w-8 h-8" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-black text-sky-600 dark:text-sky-400">
                YOU ASK:
              </p>
              <p className="font-black text-sm sm:text-base leading-snug">
                {scaffold === 'LISTENING' && missionStatus !== 'SUCCESS'
                  ? '“Excuse me. Where is the secret place?”'
                  : `“Excuse me. Where is the ${mission.targetNameEn.toLowerCase()}?”`}
              </p>
              <p
                className={`text-xs font-bold mt-0.5 truncate rounded-md px-1 -mx-1 transition-colors ${
                  activeSpokenStep === -1
                    ? 'bg-amber-200/80 dark:bg-amber-900/70 text-amber-950 dark:text-amber-100'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Start: {mission.startNameEn} ({mission.startNameJa})
              </p>
            </div>
          </div>

          {/* Replay Voice Button */}
          <button
            onClick={handleReplayAudio}
            className="w-full py-2.5 px-4 rounded-2xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] text-white font-black text-sm flex items-center justify-center gap-2 shadow-md shrink-0"
          >
            <Volume2 className="w-4 h-4" />
            <span>
              {lang === 'ja' ? (
                <>
                  <ruby>英語<rt>えいご</rt></ruby>をもう<ruby>一度<rt>いちど</rt></ruby><ruby>聞<rt>き</rt></ruby>く
                </>
              ) : (
                'Listen to Directions Again'
              )}
            </span>
          </button>

          {/* Step-by-Step Checklist (or Audio-Only Challenge Prompt) */}
          <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
            {scaffold === 'LISTENING' && missionStatus !== 'SUCCESS' ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-300 dark:border-slate-700">
                <Headphones className="w-10 h-10 text-indigo-500 mb-2" />
                <p className="font-black text-base">
                  {lang === 'ja' ? 'リスニングチャレンジ！' : 'Listening Challenge!'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mt-1">
                  {lang === 'ja' ? (
                    <>
                      <ruby>英語<rt>えいご</rt></ruby>の<ruby>道案内<rt>みちあんない</rt></ruby>をよく<ruby>聞<rt>き</rt></ruby>いて、ゴールを<ruby>見<rt>み</rt></ruby>つけよう！
                    </>
                  ) : (
                    'Listen carefully and navigate to the mystery destination!'
                  )}
                </p>
                <button
                  onClick={() => setScaffold('STANDARD')}
                  className="mt-3 px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-700 text-xs font-black"
                >
                  {lang === 'ja' ? (
                    <>
                      ヒント（<ruby>英語<rt>えいご</rt></ruby>を<ruby>表示<rt>ひょうじ</rt></ruby>）
                    </>
                  ) : (
                    'Show Text Hint'
                  )}
                </button>
              </div>
            ) : (
              mission.stepsEn.map((stepEn, idx) => {
                const isDone = checkedSteps.has(idx);
                const isSpokenNow = activeSpokenStep === idx;
                return (
                  <button
                    key={idx}
                    onClick={() =>
                      setCheckedSteps((prev) => {
                        const next = new Set(prev);
                        if (next.has(idx)) next.delete(idx);
                        else next.add(idx);
                        return next;
                      })
                    }
                    className={`w-full text-left p-2.5 rounded-2xl border-2 transition flex items-start gap-2.5 ${
                      isSpokenNow
                        ? 'bg-indigo-50 dark:bg-indigo-950/70 border-indigo-500 ring-2 ring-indigo-400/30 shadow-md'
                        : isDone
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 opacity-75'
                        : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:border-sky-400'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center font-black text-xs shrink-0 mt-0.5 ${
                        isSpokenNow
                          ? 'bg-indigo-600 text-white animate-pulse'
                          : isDone
                          ? 'bg-emerald-500 text-white'
                          : 'bg-sky-600 text-white'
                      }`}
                    >
                      {isDone ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className={`font-black text-sm leading-snug ${isDone ? 'line-through' : ''}`}>
                        {stepEn}
                      </p>
                      {scaffold === 'GUIDED' && mission.stepsJa[idx] && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mt-0.5">
                          {mission.stepsJa[idx]}
                        </p>
                      )}
                    </div>
                    {isSpokenNow && (
                      <Volume2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-1 animate-bounce" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </aside>
      </main>
    </div>
  );
};
