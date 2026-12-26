import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  CheckCircle2,
  Compass,
  LayoutGrid,
  MapPin,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
} from 'lucide-react';
import { useClassroom } from '@/context/ClassroomContext';
import { useAudio } from '@/context/AudioContext';
import { useLanguage } from '@/context/LanguageContext';
import { soundEffects } from '@/services/soundEffects';
import { generateTownLayout, type PlacedBuilding } from '@/games/town_navigator/townGenerator';
import { buildRaceRoundPlan, findNearestNamedBuilding } from '@/games/town_navigator/multiplayer/roundBuilder';
import { Town3DStage, type Student3DCameraStyle } from '@/games/town_navigator/Town3DStage';
import { speakDirectionSuite, stopDirectionVoice } from '@/games/town_navigator/directionVoicePlayer';

interface MobileTownNavigatorDemoProps {
  onExit: () => void;
  onOpenSwitcher?: () => void;
}

export const MobileTownNavigatorDemo: React.FC<MobileTownNavigatorDemoProps> = ({
  onExit,
  onOpenSwitcher,
}) => {
  const { activeSchool } = useClassroom();
  const { isMuted } = useAudio();
  const { t, language } = useLanguage();

  const [townSeed, setTownSeed] = useState<number>(() => Math.floor(Math.random() * 899999) + 100000);
  const [cameraStyle, setCameraStyle] = useState<Student3DCameraStyle>('ISO');
  const [showBeacon, setShowBeacon] = useState<boolean>(true);
  const [missionIndex, setMissionIndex] = useState<number>(0);
  const [score, setScore] = useState<number>(0);
  const [missionStatus, setMissionStatus] = useState<'PLAYING' | 'SUCCESS'>('PLAYING');
  const [wrongMsg, setWrongMsg] = useState<string | null>(null);
  const [respawnTrigger, setRespawnTrigger] = useState<number>(0);
  const [nearbyBuilding, setNearbyBuilding] = useState<PlacedBuilding | null>(null);

  const usedTargetsRef = useRef<Set<string>>(new Set());
  const joystickRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const poseRef = useRef<{ x: number; z: number; yaw: number }>({ x: 0, z: 0, yaw: 0 });
  const wrongTimerRef = useRef<number | null>(null);

  const layout = useMemo(
    () => generateTownLayout(townSeed, { schoolId: activeSchool || 'futakotamagawa' }),
    [townSeed, activeSchool]
  );

  const mission = useMemo(() => {
    const plan = buildRaceRoundPlan(
      layout.buildingsList,
      missionIndex,
      'EASY',
      usedTargetsRef.current,
      townSeed
    );
    usedTargetsRef.current.add(plan.targetBuildingId);
    if (usedTargetsRef.current.size > 12) usedTargetsRef.current.clear();
    return plan;
  }, [layout, missionIndex, townSeed]);

  const targetBuilding = useMemo(
    () => layout.buildingsList.find((b) => b.id === mission.targetBuildingId) ?? null,
    [layout, mission.targetBuildingId]
  );

  useEffect(() => {
    poseRef.current = { x: mission.spawnPos[0], z: mission.spawnPos[1], yaw: mission.spawnHeading };
    setMissionStatus('PLAYING');
    setWrongMsg(null);
    setRespawnTrigger((n) => n + 1);
    const nearest = findNearestNamedBuilding(mission.spawnPos[0], mission.spawnPos[1], layout.buildingsList);
    setNearbyBuilding(nearest?.building ?? null);
    return () => stopDirectionVoice();
  }, [mission, layout.buildingsList]);

  useEffect(() => {
    return () => {
      stopDirectionVoice();
      if (wrongTimerRef.current) window.clearTimeout(wrongTimerRef.current);
    };
  }, []);

  const handlePoseChange = useCallback(
    (x: number, z: number, yaw: number) => {
      poseRef.current = { x, z, yaw };
      const nearest = findNearestNamedBuilding(x, z, layout.buildingsList);
      setNearbyBuilding((prev) => (prev?.id === nearest?.building.id ? prev : nearest?.building ?? null));
    },
    [layout.buildingsList]
  );

  const handleSpeakDirections = () => {
    if (isMuted) return;
    speakDirectionSuite({
      startBuildingId: mission.startBuildingId,
      startNameEn: mission.startNameEn,
      stepsEn: mission.stepsEn,
      isMuted,
    }).catch(() => {});
  };

  const setDrive = (x: number, y: number) => {
    joystickRef.current.x = x;
    joystickRef.current.y = y;
  };

  const handleCheckIn = () => {
    if (missionStatus !== 'PLAYING') return;
    const { x, z } = poseRef.current;
    const nearest = findNearestNamedBuilding(x, z, layout.buildingsList);
    const isHit =
      (nearest && nearest.building.id === mission.targetBuildingId && nearest.dist <= 24) ||
      (targetBuilding &&
        Math.hypot(x - targetBuilding.worldPos[0], z - targetBuilding.worldPos[2]) <= 22);

    if (isHit) {
      soundEffects.playCorrect();
      soundEffects.playFanfare();
      confetti({ particleCount: 65, spread: 70, origin: { y: 0.55 } });
      setScore((s) => s + 1);
      setMissionStatus('SUCCESS');
      setWrongMsg(null);
    } else {
      soundEffects.playIncorrect();
      const label = nearest?.building
        ? language === 'ja'
          ? nearest.building.nameJa
          : nearest.building.nameEn
        : t('Open road', '道路上');
      setWrongMsg(t(`You are near: ${label}. Keep following the steps!`, `現在地付近: ${label}。道案内を続けよう！`));
      if (wrongTimerRef.current) window.clearTimeout(wrongTimerRef.current);
      wrongTimerRef.current = window.setTimeout(() => setWrongMsg(null), 2600);
    }
  };

  const handleNewTown = () => {
    stopDirectionVoice();
    usedTargetsRef.current.clear();
    setTownSeed(Math.floor(Math.random() * 899999) + 100000);
    setMissionIndex(0);
  };

  const targetPos: [number, number, number] | undefined = targetBuilding
    ? targetBuilding.worldPos
    : undefined;

  return (
    <div className="fixed inset-0 z-50 w-screen h-[100dvh] bg-slate-950 text-white flex flex-col overflow-hidden select-none">
      {/* Compact Zero-Shift Header */}
      <header className="min-h-12 py-1.5 demo-safe-header bg-slate-900/95 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0 z-20">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onExit}
            className="h-8 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-black flex items-center gap-1 shrink-0 cursor-pointer active:scale-95 whitespace-nowrap"
          >
            <ArrowLeft size={14} />
            <span>{t('Demos', '戻る')}</span>
          </button>
          {onOpenSwitcher && (
            <button
              type="button"
              onClick={onOpenSwitcher}
              aria-label={t('Switch Demo', 'デモ切替')}
              className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-indigo-600 text-slate-200 flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
            >
              <LayoutGrid size={14} />
            </button>
          )}
          <span className="text-xs sm:text-sm font-black truncate">🧭 {t('3D Town', '3Dタウン')}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
          <button
            type="button"
            onClick={() => setCameraStyle((c) => (c === 'ISO' ? 'STREET' : 'ISO'))}
            className="h-8 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-black flex items-center gap-1 cursor-pointer active:scale-95 whitespace-nowrap"
          >
            <Camera size={12} className="text-emerald-400" />
            <span>{cameraStyle === 'ISO' ? t('3D Iso', '鳥瞰') : t('Street', '地上')}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowBeacon((b) => !b)}
            className={`h-8 px-2 rounded-lg border text-[11px] font-black flex items-center gap-1 cursor-pointer active:scale-95 whitespace-nowrap ${
              showBeacon
                ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                : 'bg-slate-800 border-slate-700 text-slate-300'
            }`}
          >
            <Sparkles size={12} />
            <span>{t('Hint', '目印')}</span>
          </button>
          <button
            type="button"
            onClick={handleNewTown}
            aria-label={t('Generate New Town', '新しい街を作る')}
            className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center justify-center cursor-pointer active:scale-95"
          >
            <RefreshCw size={13} className="text-sky-400" />
          </button>
        </div>
      </header>

      {/* Main Split: Portrait Stack -> Landscape Side-by-Side */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
        {/* Live 3D Town Canvas */}
        <div className="relative h-[50%] md:h-full md:flex-[1.35] min-h-0 bg-sky-950 overflow-hidden">
          <Town3DStage
            mode="STUDENT_DRIVE"
            townSeed={townSeed}
            schoolId={activeSchool || 'futakotamagawa'}
            lowPower
            spawnPos={mission.spawnPos}
            spawnHeading={mission.spawnHeading}
            controlsLocked={missionStatus !== 'PLAYING'}
            joystickRef={joystickRef}
            onLocalPoseChange={handlePoseChange}
            studentCameraStyle={cameraStyle}
            revealedTargetPos={targetPos}
            showTargetBeacon={showBeacon}
            respawnTrigger={respawnTrigger}
            className="w-full h-full"
          />

          {/* Top Floating Status Bar */}
          <div className="absolute top-2.5 left-2.5 right-2.5 pointer-events-none flex items-center justify-between gap-2 z-10">
            <div className="px-2.5 py-1 rounded-xl bg-slate-950/80 backdrop-blur border border-white/15 text-[11px] font-black flex items-center gap-1.5 max-w-[68%] truncate">
              <MapPin size={12} className="text-emerald-400 shrink-0" />
              <span className="truncate">
                {nearbyBuilding
                  ? language === 'ja'
                    ? nearbyBuilding.nameJa
                    : nearbyBuilding.nameEn
                  : t('Exploring road...', '道路を移動中...')}
              </span>
            </div>

            <div className="px-2.5 py-1 rounded-xl bg-slate-950/80 backdrop-blur border border-white/15 text-[11px] font-black text-amber-300 flex items-center gap-1 shrink-0 tabular-nums">
              <Trophy size={12} />
              <span>{score}</span>
            </div>
          </div>

          {/* Wrong Check-In Toast */}
          {wrongMsg && (
            <div className="absolute bottom-2.5 left-2.5 right-2.5 z-20 px-3 py-2 rounded-xl bg-rose-600/95 text-white text-xs font-black text-center shadow-lg">
              {wrongMsg}
            </div>
          )}
        </div>

        {/* Bottom / Right Directions & Touch Controls */}
        <div className="h-[50%] md:h-full md:w-[370px] lg:w-[410px] bg-slate-900 border-t md:border-t-0 md:border-l border-slate-800 p-3 flex flex-col justify-between gap-2.5 min-h-0 overflow-hidden shrink-0 demo-safe-bottom">
          {missionStatus === 'SUCCESS' ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 p-2">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500 text-slate-950 flex items-center justify-center shadow-lg">
                <CheckCircle2 size={26} />
              </div>
              <div>
                <p className="text-[11px] font-black uppercase tracking-widest text-emerald-400">
                  {t('Destination Reached!', 'ゴール到着！')}
                </p>
                <h2 className="text-xl font-black mt-0.5">
                  {targetBuilding
                    ? language === 'ja'
                      ? `${targetBuilding.nameEn} (${targetBuilding.nameJa})`
                      : targetBuilding.nameEn
                    : 'Great Job!'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setMissionIndex((m) => m + 1)}
                className="w-full max-w-xs py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-black text-sm shadow-lg cursor-pointer active:scale-95"
              >
                {t('Next Directions Mission →', 'つぎの道案内へ →')}
              </button>
            </div>
          ) : (
            <>
              {/* Directions Card */}
              <div className="flex-1 min-h-0 rounded-2xl bg-slate-950/80 border border-slate-800 p-2.5 flex flex-col gap-1.5 overflow-y-auto">
                <div className="flex items-center justify-between gap-2 shrink-0">
                  <span className="text-[11px] font-black uppercase tracking-wider text-emerald-400 flex items-center gap-1 truncate">
                    <Compass size={13} />
                    <span>{t('Follow Directions', '英語の道案内')}</span>
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setRespawnTrigger((n) => n + 1)}
                      aria-label={t('Reset to Start', 'スタートに戻る')}
                      className="h-7 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-black flex items-center gap-1 cursor-pointer active:scale-95"
                    >
                      <RotateCcw size={11} />
                      <span>{t('Start', '最初')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSpeakDirections}
                      className="h-7 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-black flex items-center gap-1 cursor-pointer active:scale-95"
                    >
                      <Volume2 size={12} />
                      <span>{t('Listen', '音声')}</span>
                    </button>
                  </div>
                </div>

                <ol className="space-y-1 text-xs font-bold text-slate-200">
                  {mission.stepsEn.map((stepText, idx) => (
                    <li key={idx} className="flex items-start gap-1.5 leading-snug">
                      <span className="w-4 h-4 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span>{stepText}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Thumb-Friendly Drive Pad + Check-In CTA */}
              <div className="space-y-2 shrink-0">
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onPointerDown={() => setDrive(-1, 0.3)}
                    onPointerUp={() => setDrive(0, 0)}
                    onPointerLeave={() => setDrive(0, 0)}
                    onPointerCancel={() => setDrive(0, 0)}
                    className="py-3 rounded-2xl bg-slate-800 active:bg-indigo-600 border border-slate-700 text-white font-black text-xs flex flex-col items-center justify-center gap-0.5 cursor-pointer touch-none"
                  >
                    <ArrowLeft size={18} />
                    <span>{t('Left', '左へ')}</span>
                  </button>
                  <button
                    type="button"
                    onPointerDown={() => setDrive(0, 1)}
                    onPointerUp={() => setDrive(0, 0)}
                    onPointerLeave={() => setDrive(0, 0)}
                    onPointerCancel={() => setDrive(0, 0)}
                    className="py-3 rounded-2xl bg-sky-600 active:bg-sky-500 border border-sky-400/50 text-white font-black text-xs flex flex-col items-center justify-center gap-0.5 shadow-md cursor-pointer touch-none"
                  >
                    <ArrowUp size={18} />
                    <span>{t('Straight', 'まっすぐ')}</span>
                  </button>
                  <button
                    type="button"
                    onPointerDown={() => setDrive(1, 0.3)}
                    onPointerUp={() => setDrive(0, 0)}
                    onPointerLeave={() => setDrive(0, 0)}
                    onPointerCancel={() => setDrive(0, 0)}
                    className="py-3 rounded-2xl bg-slate-800 active:bg-indigo-600 border border-slate-700 text-white font-black text-xs flex flex-col items-center justify-center gap-0.5 cursor-pointer touch-none"
                  >
                    <ArrowRight size={18} />
                    <span>{t('Right', '右へ')}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleCheckIn}
                  className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-black text-sm shadow-lg flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <MapPin size={15} />
                  <span>{t("I'm Here! Check In", 'ここだ！チェックイン')}</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
