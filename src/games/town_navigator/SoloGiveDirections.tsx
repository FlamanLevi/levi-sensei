import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Compass,
  Eye,
  HelpCircle,
  MessageCircle,
  Play,
  RefreshCw,
  Trash2,
  Trophy,
  Undo2,
  Volume2,
  Zap,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useClassroom } from '@/context/ClassroomContext';
import { useAudio } from '@/context/AudioContext';
import { soundEffects } from '@/services/soundEffects';
import { generateTownLayout, PlacedBuilding } from './townGenerator';
import { layoutFromBlueprint, type TownBlueprint } from './townBlueprint';
import { buildRaceRoundPlan } from './multiplayer/roundBuilder';
import type {
  HostSecretRoundPlan,
  TownCurriculumGrade,
  TownDifficulty,
} from './multiplayer/types';
import { Town2DMap } from './Town2DMap';
import { Town3DStage, GuideTravelerPose, TownViewMode } from './Town3DStage';
import { getBuildingSpriteUrl } from './buildingSprites';
import {
  compactDirectionQueue,
  executeDirectionCommand,
  formatMextCommand,
  MextDirectionCommand,
} from './roadMovement';
import {
  speakBriefPhrase,
  speakDirectionSuite,
  stopDirectionVoice,
} from './directionVoicePlayer';
import { DirectionTapPad } from './DirectionTapPad';
import type { Point2D } from './navigationLogic';

interface SoloGiveDirectionsProps {
  initialViewMode?: TownViewMode;
  initialGrade?: TownCurriculumGrade;
  initialSeed?: number;
  customBlueprint?: TownBlueprint | null;
  onBackToHub: () => void;
}

interface CommandLogEntry {
  id: number;
  textEn: string;
  textJa: string;
  replyEn?: string;
  isSuccess?: boolean;
}

export const SoloGiveDirections: React.FC<SoloGiveDirectionsProps> = ({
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
  const viewModeRef = useRef<TownViewMode>(viewMode);
  viewModeRef.current = viewMode;
  const [overview3D, setOverview3D] = useState<boolean>(false);
  const [difficulty, setDifficulty] = useState<TownDifficulty>('MEDIUM');
  const [showHintRoute, setShowHintRoute] = useState<boolean>(false);
  const [showJapanese, setShowJapanese] = useState<boolean>(true);
  const [missionIndex, setMissionIndex] = useState<number>(0);
  const [score, setScore] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);

  // Control mode: 'LIVE' = 1-tap instant (with tap-ahead!), 'ROUTE' = chain full directions then Go!
  const [controlMode, setControlMode] = useState<'LIVE' | 'ROUTE'>('LIVE');
  const [plannedRoute, setPlannedRoute] = useState<MextDirectionCommand[]>([]);
  const [queuedCount, setQueuedCount] = useState<number>(0);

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

  // CPU Traveler live animated pose (shared across 2D & 3D!)
  const [cpuPose, setCpuPose] = useState<GuideTravelerPose>({
    x: mission.spawnPos[0],
    z: mission.spawnPos[1],
    yaw: mission.spawnHeading,
    isMoving: false,
  });
  const guidePoseRef = useRef<GuideTravelerPose>(cpuPose);
  const [traveledPath, setTraveledPath] = useState<Point2D[]>([
    { x: mission.spawnPos[0], z: mission.spawnPos[1] },
  ]);
  const [commandLog, setCommandLog] = useState<CommandLogEntry[]>([]);
  const [isAnimating, setIsAnimating] = useState<boolean>(false);
  const [missionStatus, setMissionStatus] = useState<'PLAYING' | 'SUCCESS'>('PLAYING');
  const [touristReply, setTouristReply] = useState<{
    textEn: string;
    textJa: string;
    building?: PlacedBuilding | null;
    tone: 'ASK' | 'HINT' | 'SUCCESS';
  }>({
    textEn: `Excuse me. Where is the ${mission.targetNameEn.toLowerCase()}?`,
    textJa: `すみません、${mission.targetNameJa}はどこですか？`,
    tone: 'ASK',
  });

  const animCancelRef = useRef<number>(0);
  const isAnimatingRef = useRef<boolean>(false);
  const missionStatusRef = useRef<'PLAYING' | 'SUCCESS'>('PLAYING');
  const commandCountRef = useRef<number>(0);
  const pendingQueueRef = useRef<MextDirectionCommand[]>([]);
  const runningFullRouteRef = useRef<boolean>(false);

  missionStatusRef.current = missionStatus;

  // Reset CPU tourist when mission changes
  useEffect(() => {
    cancelAnimationFrame(animCancelRef.current);
    pendingQueueRef.current = [];
    runningFullRouteRef.current = false;
    isAnimatingRef.current = false;
    commandCountRef.current = 0;
    setQueuedCount(0);
    setPlannedRoute([]);
    const startPose: GuideTravelerPose = {
      x: mission.spawnPos[0],
      z: mission.spawnPos[1],
      yaw: mission.spawnHeading,
      isMoving: false,
    };
    guidePoseRef.current = startPose;
    setCpuPose(startPose);
    setTraveledPath([{ x: startPose.x, z: startPose.z }]);
    setCommandLog([]);
    setIsAnimating(false);
    setMissionStatus('PLAYING');
    roundVoiceRef.current = undefined;
    setTouristReply({
      textEn: `Excuse me. Where is the ${mission.targetNameEn.toLowerCase()}?`,
      textJa: `すみません、${mission.targetNameJa}はどこですか？`,
      tone: 'ASK',
    });

    speakBriefPhrase(`Excuse me. Where is the ${mission.targetNameEn.toLowerCase()}?`, isMuted);

    return () => {
      cancelAnimationFrame(animCancelRef.current);
      stopDirectionVoice();
    };
  }, [mission]);

  useEffect(() => () => stopDirectionVoice(), []);

  // Smoothly animate CPU traveler along road waypoints
  const animateWaypoints = useCallback(
    (waypoints: Point2D[], finalHeading: number, onComplete: () => void) => {
      cancelAnimationFrame(animCancelRef.current);

      const segs: Array<{ a: Point2D; b: Point2D; len: number; yaw: number }> = [];
      let totalLen = 0;
      for (let i = 0; i < waypoints.length - 1; i++) {
        const a = waypoints[i];
        const b = waypoints[i + 1];
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        if (len > 0.2) {
          segs.push({ a, b, len, yaw: Math.atan2(b.x - a.x, b.z - a.z) });
          totalLen += len;
        }
      }

      // Snappy turn-in-place (220ms)
      if (segs.length === 0 || totalLen < 0.2) {
        const startYaw = guidePoseRef.current.yaw;
        let diff = finalHeading - startYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const turnDuration = 220;
        const startTime = performance.now();

        isAnimatingRef.current = true;
        setIsAnimating(true);
        const tickTurn = (now: number) => {
          const t = Math.min(1, (now - startTime) / turnDuration);
          const eased = 1 - Math.pow(1 - t, 3);
          const next: GuideTravelerPose = {
            x: guidePoseRef.current.x,
            z: guidePoseRef.current.z,
            yaw: startYaw + diff * eased,
            isMoving: false,
          };
          guidePoseRef.current = next;
          if (viewModeRef.current === '2D') {
            setCpuPose(next);
          }
          if (t < 1) {
            animCancelRef.current = requestAnimationFrame(tickTurn);
          } else {
            const settled = { ...next, yaw: finalHeading, isMoving: false };
            guidePoseRef.current = settled;
            setCpuPose(settled);
            isAnimatingRef.current = false;
            setIsAnimating(false);
            onComplete();
          }
        };
        animCancelRef.current = requestAnimationFrame(tickTurn);
        return;
      }

      const speedMps = 25.0; // Crisp classroom pace (~1.2s per 30m block)
      const durationMs = (totalLen / speedMps) * 1000;
      const startTime = performance.now();
      isAnimatingRef.current = true;
      setIsAnimating(true);

      const tickWalk = (now: number) => {
        const t = Math.min(1, (now - startTime) / durationMs);
        const targetDist = t * totalLen;
        let acc = 0;
        let curX = segs[segs.length - 1].b.x;
        let curZ = segs[segs.length - 1].b.z;
        let curYaw = finalHeading;

        for (const seg of segs) {
          if (targetDist <= acc + seg.len) {
            const localT = (targetDist - acc) / seg.len;
            curX = seg.a.x + (seg.b.x - seg.a.x) * localT;
            curZ = seg.a.z + (seg.b.z - seg.a.z) * localT;
            curYaw = seg.yaw;
            break;
          }
          acc += seg.len;
        }

        const next: GuideTravelerPose = {
          x: curX,
          z: curZ,
          yaw: curYaw,
          isMoving: t < 1,
        };
        guidePoseRef.current = next;
        if (viewModeRef.current === '2D') {
          setCpuPose(next);
        }
        setTraveledPath((prev) => {
          const last = prev[prev.length - 1];
          if (!last || Math.hypot(curX - last.x, curZ - last.z) >= 2.5) {
            return [...prev.slice(-140), { x: curX, z: curZ }];
          }
          return prev;
        });

        if (t < 1) {
          animCancelRef.current = requestAnimationFrame(tickWalk);
        } else {
          const endPt = waypoints[waypoints.length - 1];
          const settled: GuideTravelerPose = {
            x: endPt.x,
            z: endPt.z,
            yaw: finalHeading,
            isMoving: false,
          };
          guidePoseRef.current = settled;
          setCpuPose(settled);
          isAnimatingRef.current = false;
          setIsAnimating(false);
          onComplete();
        }
      };

      animCancelRef.current = requestAnimationFrame(tickWalk);
    },
    []
  );

  // Execute a single command and automatically drain any queued tap-ahead / full-route commands!
  const runCommandStep = useCallback(
    (cmd: MextDirectionCommand, skipVoice = false) => {
      if (!targetBuilding || missionStatusRef.current !== 'PLAYING') {
        pendingQueueRef.current = [];
        setQueuedCount(0);
        runningFullRouteRef.current = false;
        return;
      }

      const { textEn, textJa, voiceStepsEn } = formatMextCommand(cmd);

      if (!skipVoice && !isMuted) {
        if (voiceStepsEn.length > 0) {
          speakDirectionSuite({
            stepsEn: voiceStepsEn,
            isMuted,
            voiceId: roundVoiceRef.current,
          }).then((v) => {
            if (v) roundVoiceRef.current = v;
          });
        } else {
          speakBriefPhrase(textEn, isMuted);
        }
      }

      const result = executeDirectionCommand(
        {
          x: guidePoseRef.current.x,
          z: guidePoseRef.current.z,
          heading: guidePoseRef.current.yaw,
        },
        cmd,
        layout.buildingsList,
        targetBuilding
      );

      const entryId = Date.now() + Math.floor(Math.random() * 1000);
      commandCountRef.current += 1;

      animateWaypoints(result.waypoints, result.endPose.heading, () => {
        if (cmd.kind === 'ARRIVE') {
          if (result.arrivedSuccess) {
            pendingQueueRef.current = [];
            setQueuedCount(0);
            soundEffects.playCorrect();
            const efficiencyBonus = commandCountRef.current <= mission.stepsEn.length + 2 ? 100 : 0;
            const fullRouteBonus = runningFullRouteRef.current ? 50 : 0;
            runningFullRouteRef.current = false;
            setScore((s) => s + 200 + efficiencyBonus + fullRouteBonus);
            setStreak((st) => st + 1);
            setMissionStatus('SUCCESS');
            setTouristReply({
              textEn: `Thank you! I found the ${mission.targetNameEn.toLowerCase()}!`,
              textJa: `ありがとう！${mission.targetNameJa}に着いたよ！`,
              building: targetBuilding,
              tone: 'SUCCESS',
            });
            setCommandLog((prev) => [
              ...prev,
              { id: entryId, textEn, textJa, replyEn: 'Thank you!', isSuccess: true },
            ]);
            return;
          } else {
            pendingQueueRef.current = [];
            setQueuedCount(0);
            runningFullRouteRef.current = false;
            soundEffects.playIncorrect();
            setStreak(0);
            let replyEn = `Hmm, I don't see the ${mission.targetNameEn.toLowerCase()} there!`;
            let replyJa = `うーん、そこに${mission.targetNameJa}は見えないよ！`;

            if (result.targetOnOppositeSide) {
              const other = cmd.side === 'left' ? 'right' : 'left';
              const otherJa = other === 'left' ? '左' : '右';
              replyEn = `Wait! Is it on my ${other}? Look closely!`;
              replyJa = `あれ？もしかして${otherJa}側じゃないかな？`;
            } else if (result.spottedBuilding) {
              replyEn = `That's the ${result.spottedBuilding.nameEn.toLowerCase()}! I want the ${mission.targetNameEn.toLowerCase()}.`;
              replyJa = `そこは${result.spottedBuilding.nameJa}だよ！${mission.targetNameJa}に行きたいんだ。`;
            }

            setTouristReply({
              textEn: replyEn,
              textJa: replyJa,
              building: result.spottedBuilding,
              tone: 'HINT',
            });
            setCommandLog((prev) => [...prev, { id: entryId, textEn, textJa, replyEn }]);
            return;
          }
        }

        if (result.hitEdge) {
          pendingQueueRef.current = [];
          setQueuedCount(0);
          runningFullRouteRef.current = false;
          soundEffects.playIncorrect();
          const replyEn = 'Oops! I reached the edge of town. Which way now?';
          setTouristReply({
            textEn: replyEn,
            textJa: 'おっと、街のはじっこに着いちゃった！次はどっち？',
            tone: 'HINT',
          });
          setCommandLog((prev) => [...prev, { id: entryId, textEn, textJa, replyEn }]);
          return;
        }

        setCommandLog((prev) => [...prev, { id: entryId, textEn, textJa }]);

        // Drain next queued command automatically (tap-ahead in LIVE mode or next step in FULL ROUTE!)
        const nextCmd = pendingQueueRef.current.shift();
        setQueuedCount(pendingQueueRef.current.length);
        if (nextCmd) {
          runCommandStep(nextCmd, runningFullRouteRef.current);
        } else {
          runningFullRouteRef.current = false;
          setTouristReply({
            textEn: `Okay! Now what? Where is the ${mission.targetNameEn.toLowerCase()}?`,
            textJa: `オッケー！次はどうすればいい？`,
            tone: 'ASK',
          });
        }
      });
    },
    [targetBuilding, isMuted, layout.buildingsList, animateWaypoints, mission]
  );

  // Unified 1-tap handler for DirectionTapPad
  const handlePadTap = useCallback(
    (cmd: MextDirectionCommand) => {
      if (missionStatus !== 'PLAYING') return;
      soundEffects.playTick();

      if (controlMode === 'ROUTE') {
        if (isAnimatingRef.current) return;
        setPlannedRoute((prev) => compactDirectionQueue([...prev, cmd]));
        return;
      }

      // LIVE 1-tap mode: run immediately, or buffer smoothly if currently walking/turning!
      if (!isAnimatingRef.current) {
        runningFullRouteRef.current = false;
        runCommandStep(cmd, false);
      } else if (pendingQueueRef.current.length < 6) {
        pendingQueueRef.current.push(cmd);
        setQueuedCount(pendingQueueRef.current.length);
      }
    },
    [missionStatus, controlMode, runCommandStep]
  );

  // Execute the entire chained Full Route in one continuous voice + walk!
  const handleRunFullRoute = useCallback(() => {
    if (missionStatus !== 'PLAYING' || isAnimatingRef.current || plannedRoute.length === 0) return;
    const steps = [...plannedRoute];
    setPlannedRoute([]);

    // Speak the full natural MEXT script with Azure Neural voice!
    if (!isMuted) {
      const allVoiceSteps = steps.flatMap((s) => formatMextCommand(s).voiceStepsEn);
      if (allVoiceSteps.length > 0) {
        speakDirectionSuite({
          stepsEn: allVoiceSteps,
          isMuted,
          voiceId: roundVoiceRef.current,
        }).then((v) => {
          if (v) roundVoiceRef.current = v;
        });
      }
    }

    const [first, ...rest] = steps;
    runningFullRouteRef.current = true;
    pendingQueueRef.current = rest;
    setQueuedCount(rest.length);
    runCommandStep(first, true);
  }, [missionStatus, plannedRoute, isMuted, runCommandStep]);

  // Helpful keyboard shortcuts (1-4, WASD/Arrows, Enter for Full Route, Backspace to undo)
  useEffect(() => {
    if (missionStatus !== 'PLAYING') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === '1' || e.key === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        handlePadTap({ kind: 'GO_STRAIGHT', blocks: 1 });
      } else if (e.key === '2') {
        handlePadTap({ kind: 'GO_STRAIGHT', blocks: 2 });
      } else if (e.key === '3') {
        handlePadTap({ kind: 'GO_STRAIGHT', blocks: 3 });
      } else if (e.key === '4') {
        handlePadTap({ kind: 'GO_STRAIGHT', blocks: 4 });
      } else if (e.key === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        handlePadTap({ kind: 'TURN_LEFT', blocks: 0 });
      } else if (e.key === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        handlePadTap({ kind: 'TURN_RIGHT', blocks: 0 });
      } else if (e.key === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        handlePadTap({ kind: 'TURN_AROUND', blocks: 0 });
      } else if (e.key === 'Enter' && controlMode === 'ROUTE') {
        e.preventDefault();
        handleRunFullRoute();
      } else if (e.key === 'Backspace' && controlMode === 'ROUTE') {
        setPlannedRoute((prev) => prev.slice(0, -1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [missionStatus, controlMode, handlePadTap, handleRunFullRoute]);

  const handleResetTourist = () => {
    cancelAnimationFrame(animCancelRef.current);
    stopDirectionVoice();
    pendingQueueRef.current = [];
    runningFullRouteRef.current = false;
    isAnimatingRef.current = false;
    commandCountRef.current = 0;
    setQueuedCount(0);
    setPlannedRoute([]);
    const startPose: GuideTravelerPose = {
      x: mission.spawnPos[0],
      z: mission.spawnPos[1],
      yaw: mission.spawnHeading,
      isMoving: false,
    };
    guidePoseRef.current = startPose;
    setCpuPose(startPose);
    setTraveledPath([{ x: startPose.x, z: startPose.z }]);
    setCommandLog([]);
    setIsAnimating(false);
    setTouristReply({
      textEn: `Let's try again! Where is the ${mission.targetNameEn.toLowerCase()}?`,
      textJa: `もう一回お願い！${mission.targetNameJa}はどこですか？`,
      tone: 'ASK',
    });
  };

  const handleNextMission = () => setMissionIndex((i) => i + 1);
  const handleNewTown = () => {
    usedTargetsRef.current.clear();
    setTownSeed(Math.floor(Math.random() * 899999) + 100000);
    setMissionIndex(0);
  };

  const targetSprite = getBuildingSpriteUrl(mission.targetBuildingId);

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
                  <ruby>道案内<rt>みちあんない</rt></ruby>をする —{' '}
                  <span className="text-emerald-600 dark:text-emerald-400">Give Directions</span>
                </>
              ) : (
                'Give Directions — Guide the Tourist'
              )}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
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
                onClick={() => {
                  if (opt.id === '2D') setCpuPose({ ...guidePoseRef.current });
                  setViewMode(opt.id);
                  if (opt.id !== '2D') setOverview3D(false);
                }}
                className={`px-2 py-1 rounded-lg font-black text-[11px] transition whitespace-nowrap ${
                  viewMode === opt.id
                    ? opt.id === '2D'
                      ? 'bg-emerald-600 text-white shadow'
                      : 'bg-indigo-600 text-white shadow'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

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
        {/* Left: Live Town Stage watching the Obedient CPU Tourist (7 cols) */}
        <section className="lg:col-span-7 relative rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 shadow-lg min-h-0">
          {viewMode === '2D' ? (
            <Town2DMap
              buildings={layout.buildingsList}
              players={[
                {
                  playerId: 'cpu-tourist',
                  nickname: 'Tourist',
                  x: cpuPose.x,
                  z: cpuPose.z,
                  yaw: cpuPose.yaw,
                  color: '#10b981',
                  isSelf: true,
                  showLeftRightCues: true,
                },
              ]}
              startBuildingId={mission.startBuildingId}
              revealedTargetId={mission.targetBuildingId}
              optimalPath={showHintRoute || missionStatus === 'SUCCESS' ? mission.optimalPath : undefined}
              traveledPath={traveledPath}
              showJapanese={showJapanese}
            />
          ) : (
            <Town3DStage
              mode="GUIDE_FOLLOW"
              townSeed={townSeed}
              customLayout={customBlueprint ? layout : null}
              schoolId={activeSchool || 'futakotamagawa'}
              lowPower
              spawnPos={mission.spawnPos}
              spawnHeading={mission.spawnHeading}
              guidePoseRef={guidePoseRef}
              guideCameraStyle={
                overview3D ? 'DIORAMA' : viewMode === '3D_ISO' ? 'ISO' : 'STREET'
              }
              revealedTargetPos={mission.targetWorldPos}
              showTargetBeacon
              onRequest2DFallback={() => setViewMode('2D')}
            />
          )}

          {/* Top-Left Stage Controls */}
          <div className="absolute top-3 left-3 flex items-center gap-1.5 flex-wrap">
            {viewMode !== '2D' && (
              <button
                onClick={() => setOverview3D((o) => !o)}
                className={`px-2.5 py-1.5 rounded-xl font-black text-xs shadow-md flex items-center gap-1 transition ${
                  overview3D
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white/90 dark:bg-slate-900/90 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                {overview3D ? 'Follow Tourist' : '3D Overview'}
              </button>
            )}
            <button
              onClick={() => setShowHintRoute((h) => !h)}
              className={`px-2.5 py-1.5 rounded-xl font-black text-xs shadow-md backdrop-blur border flex items-center gap-1 transition ${
                showHintRoute
                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                  : 'bg-white/90 dark:bg-slate-900/90 text-slate-800 dark:text-slate-100 border-slate-300 dark:border-slate-700'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
              {lang === 'ja' ? 'ルートヒント' : 'Route Hint'}
            </button>
            <button
              onClick={() => setShowJapanese((j) => !j)}
              className="px-2.5 py-1.5 rounded-xl bg-white/90 dark:bg-slate-900/90 text-slate-800 dark:text-slate-100 font-black text-xs shadow-md backdrop-blur border border-slate-300 dark:border-slate-700"
            >
              {showJapanese ? '日 ON' : 'EN Only'}
            </button>
            <button
              onClick={handleResetTourist}
              disabled={isAnimating}
              className="px-2.5 py-1.5 rounded-xl bg-white/90 dark:bg-slate-900/90 hover:bg-white text-slate-800 dark:text-slate-100 font-black text-xs shadow-md backdrop-blur border border-slate-300 dark:border-slate-700 flex items-center gap-1 disabled:opacity-50"
            >
              <Undo2 className="w-3.5 h-3.5" />
              {lang === 'ja' ? 'やり直し' : 'Reset'}
            </button>
          </div>

          {/* Bottom Tourist Speech Bubble */}
          <div
            className={`absolute inset-x-3 bottom-3 rounded-2xl p-3 backdrop-blur-md border-2 shadow-2xl flex items-center justify-between gap-3 ${
              touristReply.tone === 'SUCCESS'
                ? 'bg-emerald-950/95 border-emerald-400 text-white'
                : touristReply.tone === 'HINT'
                ? 'bg-amber-950/95 border-amber-400 text-white'
                : 'bg-white/95 dark:bg-slate-900/95 border-sky-400 text-slate-900 dark:text-white'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              {touristReply.building && getBuildingSpriteUrl(touristReply.building.id) ? (
                <img
                  src={getBuildingSpriteUrl(touristReply.building.id)}
                  alt={touristReply.building.nameEn}
                  className="w-12 h-12 object-contain shrink-0 drop-shadow"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow">
                  <MessageCircle className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="font-black text-sm sm:text-base leading-snug">
                  “{touristReply.textEn}”
                </p>
                {showJapanese && (
                  <p className="text-xs opacity-80 font-bold mt-0.5 truncate">
                    {touristReply.textJa}
                  </p>
                )}
              </div>
            </div>

            {missionStatus === 'SUCCESS' && (
              <button
                onClick={handleNextMission}
                className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-95 text-slate-950 font-black text-sm shrink-0 flex items-center gap-1.5 shadow-lg"
              >
                <span>{lang === 'ja' ? '次の人へ' : 'Next Tourist'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </section>

        {/* Right: MEXT Direction Sentence Builder & Command Log (5 cols) */}
        <aside className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-3.5 flex flex-col gap-2.5 min-h-0 overflow-hidden shadow-lg">
          {/* Destination Target Card */}
          <div className="rounded-2xl bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/50 dark:to-teal-950/50 border border-emerald-200 dark:border-emerald-800 p-2.5 flex items-center gap-3 shrink-0">
            {targetSprite && (
              <img
                src={targetSprite}
                alt={mission.targetNameEn}
                className="w-14 h-14 object-contain shrink-0 drop-shadow"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                {lang === 'ja' ? '目的地まで案内しよう！' : 'Guide Tourist To:'}
              </p>
              <p className="font-black text-lg leading-tight truncate">
                {mission.targetNameEn}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-bold">
                {mission.targetNameJa} • Start: {mission.startNameEn}
              </p>
            </div>
            <button
              onClick={() =>
                speakBriefPhrase(
                  `Excuse me. Where is the ${mission.targetNameEn.toLowerCase()}?`,
                  isMuted
                )
              }
              className="p-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
              title="Replay Question"
            >
              <Volume2 className="w-4 h-4" />
            </button>
          </div>

          {/* Control Mode Toggle: 1-Tap Live vs Full Route */}
          <div className="grid grid-cols-2 rounded-2xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700 shrink-0">
            <button
              type="button"
              onClick={() => {
                setControlMode('LIVE');
                setPlannedRoute([]);
              }}
              className={`py-1.5 px-2.5 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition cursor-pointer ${
                controlMode === 'LIVE'
                  ? 'bg-emerald-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{lang === 'ja' ? '1タップ即案内' : '1-Tap Live'}</span>
            </button>
            <button
              type="button"
              onClick={() => setControlMode('ROUTE')}
              className={`py-1.5 px-2.5 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition cursor-pointer ${
                controlMode === 'ROUTE'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Play className="w-3.5 h-3.5" />
              <span>{lang === 'ja' ? 'まとめて案内 (+50)' : 'Full Route (+50)'}</span>
            </button>
          </div>

          {/* 9-Button 1-Tap Direction Pad */}
          <DirectionTapPad
            onTapCommand={handlePadTap}
            disabled={missionStatus !== 'PLAYING' || (controlMode === 'ROUTE' && isAnimating)}
            lang={lang}
            showJapanese={showJapanese}
            compact={controlMode === 'ROUTE'}
          />

          {/* Full Route Queue Builder OR Live History Log */}
          {controlMode === 'ROUTE' ? (
            <div className="flex-1 min-h-0 flex flex-col rounded-2xl bg-slate-900 dark:bg-slate-950 text-white p-3 border border-slate-700 gap-2 overflow-hidden">
              <div className="flex items-center justify-between gap-2 shrink-0">
                <span className="text-[11px] font-black uppercase tracking-wider text-sky-400">
                  {lang === 'ja'
                    ? `ルート予定 (${plannedRoute.length}ステップ)`
                    : `PLANNED ROUTE (${plannedRoute.length})`}
                </span>
                {plannedRoute.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPlannedRoute((prev) => prev.slice(0, -1))}
                      disabled={isAnimating}
                      className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-black text-[11px] flex items-center gap-1"
                    >
                      <Undo2 className="w-3 h-3" />
                      {lang === 'ja' ? '1つ戻す' : 'Undo'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPlannedRoute([])}
                      disabled={isAnimating}
                      className="p-1 rounded-lg bg-slate-800 hover:bg-rose-900 text-slate-300 hover:text-white"
                      title="Clear"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-1">
                {plannedRoute.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-center text-xs font-bold text-slate-400 px-3">
                    {lang === 'ja'
                      ? '上のボタンを順番にタップして、道案内をまとめて作ろう！(曲がる＋まっすぐは自動で1文になります)'
                      : 'Tap directions above in order! Turns + straight blocks auto-merge into natural English.'}
                  </div>
                ) : (
                  plannedRoute.map((cmd, idx) => {
                    const fmt = formatMextCommand(cmd);
                    return (
                      <div
                        key={idx}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-800/90 border border-slate-700 flex items-start gap-2 text-xs"
                      >
                        <span className="w-5 h-5 rounded-full bg-indigo-500 text-white font-black text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="font-black text-amber-300 leading-snug">{fmt.textEn}</p>
                          {showJapanese && (
                            <p className="text-[10px] text-slate-400 font-semibold">{fmt.textJa}</p>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <button
                type="button"
                onClick={handleRunFullRoute}
                disabled={isAnimating || plannedRoute.length === 0 || missionStatus !== 'PLAYING'}
                className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] disabled:opacity-45 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-lg transition shrink-0 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>
                  {isAnimating
                    ? lang === 'ja'
                      ? '案内中…'
                      : 'Guiding…'
                    : lang === 'ja'
                    ? 'まとめて英語で案内する！'
                    : 'Speak & Guide Full Route!'}
                </span>
              </button>
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="flex items-center justify-between mb-1 shrink-0">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                  {lang === 'ja' ? 'あなたの道案内' : 'YOUR DIRECTIONS'}
                </span>
                {queuedCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-black text-[10px]">
                    +{queuedCount} queued
                  </span>
                )}
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-1">
                {commandLog.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-center text-xs font-bold text-slate-400 px-4">
                    <Compass className="w-4 h-4 mr-1.5 shrink-0" />
                    {lang === 'ja'
                      ? '上のボタンを1タップすると、すぐ英語で案内して観光客が歩きます！'
                      : 'Tap any button above — the tourist immediately obeys your English!'}
                  </div>
                ) : (
                  [...commandLog].reverse().map((entry, revIdx) => (
                    <div
                      key={entry.id}
                      className={`px-2.5 py-1.5 rounded-xl text-xs border flex items-center gap-2 ${
                        entry.isSuccess
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400'
                          : revIdx === 0
                          ? 'bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700'
                          : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-indigo-600 text-white font-black text-[10px] flex items-center justify-center shrink-0">
                        {entry.isSuccess ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          commandLog.length - revIdx
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-black truncate">{entry.textEn}</p>
                        {entry.replyEn && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            ↳ {entry.replyEn}
                          </p>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </aside>
      </main>
    </div>
  );
};
