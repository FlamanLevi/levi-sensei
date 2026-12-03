import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Compass,
  Eye,
  Flag,
  HelpCircle,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Trophy,
  Undo2,
  Volume2,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useClassroom } from '@/context/ClassroomContext';
import { useAudio } from '@/context/AudioContext';
import { soundEffects } from '@/services/soundEffects';
import { generateTownLayout, PlacedBuilding } from './townGenerator';
import { buildRaceRoundPlan } from './multiplayer/roundBuilder';
import type { HostSecretRoundPlan, TownDifficulty } from './multiplayer/types';
import { Town2DMap } from './Town2DMap';
import { Town3DStage, GuideTravelerPose, Guide3DCameraStyle, TownViewMode } from './Town3DStage';
import { getBuildingSpriteUrl } from './buildingSprites';
import {
  executeDirectionCommand,
  formatMextCommand,
  MextCommandKind,
  MextDirectionCommand,
} from './roadMovement';
import { speakDirectionSuite, stopDirectionVoice } from './directionVoicePlayer';
import type { Point2D } from './navigationLogic';

interface SoloGiveDirectionsProps {
  initialViewMode?: TownViewMode;
  initialSeed?: number;
  onBackToHub: () => void;
}

interface CommandLogEntry {
  id: number;
  textEn: string;
  textJa: string;
  replyEn?: string;
  isSuccess?: boolean;
}

function speakBriefPhrase(text: string, isMuted: boolean): void {
  if (isMuted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = 0.92;
    const voices = window.speechSynthesis.getVoices();
    const pref =
      voices.find((v) => /Natural|Online/i.test(v.name) && /^en-(US|CA)/i.test(v.lang)) ||
      voices.find((v) => /Google US English/i.test(v.name)) ||
      voices.find((v) => /^en-(US|CA)/i.test(v.lang));
    if (pref) u.voice = pref;
    window.speechSynthesis.speak(u);
  } catch {
    // Ignore restricted TTS
  }
}

export const SoloGiveDirections: React.FC<SoloGiveDirectionsProps> = ({
  initialViewMode = '2D',
  initialSeed,
  onBackToHub,
}) => {
  const { language: lang } = useLanguage();
  const { activeSchool } = useClassroom();
  const { isMuted } = useAudio();

  const [townSeed, setTownSeed] = useState<number>(
    () => initialSeed ?? Math.floor(Math.random() * 899999) + 100000
  );
  const [viewMode, setViewMode] = useState<TownViewMode>(initialViewMode);
  const [overview3D, setOverview3D] = useState<boolean>(false);
  const [difficulty, setDifficulty] = useState<TownDifficulty>('MEDIUM');
  const [showHintRoute, setShowHintRoute] = useState<boolean>(false);
  const [showJapanese, setShowJapanese] = useState<boolean>(true);
  const [missionIndex, setMissionIndex] = useState<number>(0);
  const [score, setScore] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);

  // Command builder selections
  const [selectedKind, setSelectedKind] = useState<MextCommandKind>('GO_STRAIGHT');
  const [selectedBlocks, setSelectedBlocks] = useState<0 | 1 | 2 | 3 | 4>(1);
  const [selectedSide, setSelectedSide] = useState<'left' | 'right'>('left');

  const usedTargetsRef = useRef<Set<string>>(new Set());
  const roundVoiceRef = useRef<string | undefined>(undefined);

  const layout = useMemo(
    () => generateTownLayout(townSeed, { schoolId: activeSchool || 'futakotamagawa' }),
    [townSeed, activeSchool]
  );

  const mission: HostSecretRoundPlan = useMemo(() => {
    const plan = buildRaceRoundPlan(
      layout.buildingsList,
      missionIndex,
      difficulty,
      usedTargetsRef.current,
      townSeed
    );
    usedTargetsRef.current.add(plan.targetBuildingId);
    if (usedTargetsRef.current.size > 16) {
      usedTargetsRef.current.clear();
    }
    return plan;
  }, [layout, missionIndex, difficulty, townSeed]);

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

  // Reset CPU tourist when mission changes
  useEffect(() => {
    cancelAnimationFrame(animCancelRef.current);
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
    setSelectedKind('GO_STRAIGHT');
    setSelectedBlocks(1);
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

  // Build current command preview
  const activeCommand: MextDirectionCommand = useMemo(() => {
    if (selectedKind === 'ARRIVE') {
      return { kind: 'ARRIVE', side: selectedSide };
    }
    if (selectedKind === 'GO_STRAIGHT') {
      return { kind: 'GO_STRAIGHT', blocks: (selectedBlocks === 0 ? 1 : selectedBlocks) as 1 | 2 | 3 | 4 };
    }
    return { kind: selectedKind, blocks: selectedBlocks };
  }, [selectedKind, selectedBlocks, selectedSide]);

  const formattedPreview = useMemo(() => formatMextCommand(activeCommand), [activeCommand]);

  // Smoothly animate CPU traveler along road waypoints
  const animateWaypoints = useCallback(
    (waypoints: Point2D[], finalHeading: number, onComplete: () => void) => {
      cancelAnimationFrame(animCancelRef.current);

      // Build cumulative segment lengths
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

      // Turn-in-place (no walking distance)
      if (segs.length === 0 || totalLen < 0.2) {
        const startYaw = guidePoseRef.current.yaw;
        let diff = finalHeading - startYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const turnDuration = 320;
        const startTime = performance.now();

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
          setCpuPose(next);
          if (t < 1) {
            animCancelRef.current = requestAnimationFrame(tickTurn);
          } else {
            const settled = { ...next, yaw: finalHeading, isMoving: false };
            guidePoseRef.current = settled;
            setCpuPose(settled);
            setIsAnimating(false);
            onComplete();
          }
        };
        animCancelRef.current = requestAnimationFrame(tickTurn);
        return;
      }

      const speedMps = 22.0; // Brisk classroom pace (~1.35s per 30m block)
      const durationMs = (totalLen / speedMps) * 1000;
      const startTime = performance.now();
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
        setCpuPose(next);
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
          setIsAnimating(false);
          onComplete();
        }
      };

      animCancelRef.current = requestAnimationFrame(tickWalk);
    },
    []
  );

  // Execute the student's constructed MEXT direction!
  const handleSendDirection = () => {
    if (!targetBuilding || isAnimating || missionStatus !== 'PLAYING') return;

    const { textEn, textJa, voiceStepsEn } = formattedPreview;

    // Speak the student's exact English direction (uses Azure Neural voice when clip exists!)
    if (!isMuted) {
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
      activeCommand,
      layout.buildingsList,
      targetBuilding
    );

    const entryId = Date.now();
    animateWaypoints(result.waypoints, result.endPose.heading, () => {
      if (activeCommand.kind === 'ARRIVE') {
        if (result.arrivedSuccess) {
          soundEffects.playCorrect();
          const stepsUsed = commandLog.length + 1;
          const efficiencyBonus = stepsUsed <= mission.stepsEn.length + 1 ? 100 : 0;
          setScore((s) => s + 200 + efficiencyBonus);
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
        } else {
          soundEffects.playIncorrect();
          setStreak(0);
          let replyEn = `Hmm, I don't see the ${mission.targetNameEn.toLowerCase()} there!`;
          let replyJa = `うーん、そこに${mission.targetNameJa}は見えないよ！`;

          if (result.targetOnOppositeSide) {
            const other = activeCommand.side === 'left' ? 'right' : 'left';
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
        }
      } else {
        if (result.hitEdge) {
          soundEffects.playIncorrect();
          const replyEn = 'Oops! I reached the edge of town. Which way now?';
          setTouristReply({
            textEn: replyEn,
            textJa: 'おっと、街のはじっこに着いちゃった！次はどっち？',
            tone: 'HINT',
          });
          setCommandLog((prev) => [...prev, { id: entryId, textEn, textJa, replyEn }]);
        } else {
          setTouristReply({
            textEn: `Okay! Now what? Where is the ${mission.targetNameEn.toLowerCase()}?`,
            textJa: `オッケー！次はどうすればいい？`,
            tone: 'ASK',
          });
          setCommandLog((prev) => [...prev, { id: entryId, textEn, textJa }]);
        }
      }
    });
  };

  const handleResetTourist = () => {
    cancelAnimationFrame(animCancelRef.current);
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

          {/* Step 1: Choose Action */}
          <div className="shrink-0 space-y-1.5">
            <p className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
              1. {lang === 'ja' ? '動きをえらぶ' : 'Choose Direction'}
            </p>
            <div className="grid grid-cols-5 gap-1.5">
              {(
                [
                  { kind: 'GO_STRAIGHT', label: 'Straight', icon: ArrowUp, color: 'bg-emerald-600' },
                  { kind: 'TURN_LEFT', label: 'Left', icon: ArrowLeft, color: 'bg-sky-600' },
                  { kind: 'TURN_RIGHT', label: 'Right', icon: ArrowRight, color: 'bg-orange-600' },
                  { kind: 'TURN_AROUND', label: 'U-Turn', icon: RotateCcw, color: 'bg-purple-600' },
                  { kind: 'ARRIVE', label: 'See It!', icon: Flag, color: 'bg-rose-600' },
                ] as const
              ).map(({ kind, label, icon: Icon, color }) => (
                <button
                  key={kind}
                  disabled={missionStatus !== 'PLAYING'}
                  onClick={() => {
                    setSelectedKind(kind);
                    if (kind === 'GO_STRAIGHT' && selectedBlocks === 0) setSelectedBlocks(1);
                  }}
                  className={`py-2 px-1 rounded-xl font-black text-[11px] flex flex-col items-center justify-center gap-1 border transition ${
                    selectedKind === kind
                      ? `${color} text-white border-transparent shadow-md scale-[1.02]`
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Step 2: Choose Distance or Left/Right Side */}
          <div className="shrink-0 space-y-1.5">
            <p className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
              2.{' '}
              {selectedKind === 'ARRIVE'
                ? lang === 'ja'
                  ? 'どちら側に見える？'
                  : 'Which side is it on?'
                : lang === 'ja'
                ? '何ブロック進む？'
                : 'How many blocks?'}
            </p>
            {selectedKind === 'ARRIVE' ? (
              <div className="grid grid-cols-2 gap-2">
                {(['left', 'right'] as const).map((side) => (
                  <button
                    key={side}
                    disabled={missionStatus !== 'PLAYING'}
                    onClick={() => setSelectedSide(side)}
                    className={`py-2.5 rounded-xl font-black text-sm border transition flex items-center justify-center gap-1.5 ${
                      selectedSide === side
                        ? side === 'left'
                          ? 'bg-sky-600 text-white border-sky-500 shadow-md'
                          : 'bg-orange-600 text-white border-orange-500 shadow-md'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {side === 'left' ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
                    <span>on your {side}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div
                className={`grid gap-1.5 ${
                  selectedKind === 'GO_STRAIGHT' ? 'grid-cols-4' : 'grid-cols-4'
                }`}
              >
                {(selectedKind === 'GO_STRAIGHT'
                  ? ([1, 2, 3, 4] as const)
                  : ([0, 1, 2, 3] as const)
                ).map((n) => (
                  <button
                    key={n}
                    disabled={missionStatus !== 'PLAYING'}
                    onClick={() => setSelectedBlocks(n)}
                    className={`py-2 rounded-xl font-black text-xs border transition ${
                      selectedBlocks === n
                        ? 'bg-indigo-600 text-white border-indigo-500 shadow-md'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {n === 0 ? 'Turn only' : n === 1 ? '1 block' : `${n} blocks`}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Live Sentence Preview + Guide Button */}
          <div className="rounded-2xl bg-slate-900 dark:bg-slate-950 text-white p-3 border border-slate-700 space-y-2 shrink-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-black uppercase tracking-wider text-sky-400">
                  YOUR ENGLISH DIRECTION:
                </p>
                <p className="font-black text-base leading-snug text-amber-300">
                  “{formattedPreview.textEn}”
                </p>
                {showJapanese && (
                  <p className="text-xs text-slate-300 font-bold mt-0.5">
                    {formattedPreview.textJa}
                  </p>
                )}
              </div>
            </div>

            <button
              onClick={handleSendDirection}
              disabled={isAnimating || missionStatus !== 'PLAYING'}
              className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] disabled:opacity-50 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-lg transition"
            >
              <Send className="w-4 h-4" />
              <span>
                {isAnimating
                  ? lang === 'ja'
                    ? '移動中…'
                    : 'Walking…'
                  : lang === 'ja'
                  ? '英語で案内する！(Speak & Guide)'
                  : 'Speak & Guide Tourist!'}
              </span>
            </button>
          </div>

          {/* Compact History Log */}
          <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-1">
            {commandLog.length === 0 ? (
              <div className="h-full flex items-center justify-center text-center text-xs font-bold text-slate-400 px-4">
                <Compass className="w-4 h-4 mr-1.5 shrink-0" />
                {lang === 'ja'
                  ? '上のボタンで道案内を組み立てて、観光客をゴールへ導こう！'
                  : 'Build a direction above and watch the tourist follow your exact words!'}
              </div>
            ) : (
              commandLog.map((entry, idx) => (
                <div
                  key={entry.id}
                  className={`px-2.5 py-1.5 rounded-xl text-xs border flex items-center gap-2 ${
                    entry.isSuccess
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400'
                      : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-indigo-600 text-white font-black text-[10px] flex items-center justify-center shrink-0">
                    {entry.isSuccess ? <CheckCircle2 className="w-3.5 h-3.5" /> : idx + 1}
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
        </aside>
      </main>
    </div>
  );
};
