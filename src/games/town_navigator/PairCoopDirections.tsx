import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Compass,
  CornerUpLeft,
  CornerUpRight,
  Delete,
  Eye,
  HelpCircle,
  LogOut,
  MapPin,
  Mic,
  Radio,
  RefreshCw,
  Repeat,
  RotateCcw,
  Send,
  Sparkles,
  Trophy,
  Users,
  Volume2,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useClassroom } from '@/context/ClassroomContext';
import { useAudio } from '@/context/AudioContext';
import { soundEffects } from '@/services/soundEffects';
import { getBuildingSpriteUrl } from './buildingSprites';
import { Town2DMap } from './Town2DMap';
import { Town3DStage, type GuideTravelerPose, type TownViewMode } from './Town3DStage';
import { findNearestNamedBuilding } from './multiplayer/roundBuilder';
import { speakDirectionSuite, stopDirectionVoice } from './directionVoicePlayer';
import type { TownDifficulty } from './multiplayer/types';
import {
  clampToWalkableCorridor,
  executeDirectionCommand,
  formatMextCommand,
  snapHeadingToCardinal,
  turnHeadingLeft,
  turnHeadingRight,
  type MextDirectionCommand,
  type MextCommandKind,
} from './roadMovement';
import { usePairRoom, type PairCommMode, type PairRadioMessage } from './multiplayer/usePairRoom';

interface PairCoopDirectionsProps {
  initialViewMode?: TownViewMode;
  onBackToHub: () => void;
}

function getDefaultNickname(): string {
  try {
    const raw = localStorage.getItem('levi_sensei_student_profile');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.nickname && typeof parsed.nickname === 'string') {
        return parsed.nickname.trim().slice(0, 10);
      }
    }
  } catch {
    // ignore storage errors
  }
  return '';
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
    // ignore restricted TTS
  }
}

function shortestAngleDiff(a: number, b: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

const SPEAK_PHRASE_CARDS = [
  {
    en: 'Go straight for 1 / 2 / 3 blocks.',
    ja: '1 / 2 / 3 ブロックまっすぐ行ってね。',
    tts: 'Go straight for two blocks.',
  },
  {
    en: 'Turn left at the corner.',
    ja: 'かどを左に曲がってね。',
    tts: 'Turn left at the corner.',
  },
  {
    en: 'Turn right at the corner.',
    ja: 'かどを右に曲がってね。',
    tts: 'Turn right at the corner.',
  },
  {
    en: 'You can see it on your left.',
    ja: '左側に見えるよ！',
    tts: 'You can see it on your left.',
  },
  {
    en: 'You can see it on your right.',
    ja: '右側に見えるよ！',
    tts: 'You can see it on your right.',
  },
  {
    en: 'Stop! Turn around and go back!',
    ja: 'ストップ！Uターンして戻って！',
    tts: 'Stop! Turn around and go back!',
  },
];

export const PairCoopDirections: React.FC<PairCoopDirectionsProps> = ({
  initialViewMode = '3D_ISO',
  onBackToHub,
}) => {
  const { language: lang } = useLanguage();
  const { activeSchool } = useClassroom();
  const { isMuted } = useAudio();

  const pair = usePairRoom(activeSchool || 'futakotamagawa');
  const {
    roomCode,
    myPlayer,
    partnerPlayer,
    myRole,
    isHost,
    room,
    layout,
    radioMessages,
    busy,
    error,
    setError,
  } = pair;

  // Entry screen local state
  const [nickname, setNickname] = useState<string>(getDefaultNickname);
  const [joinCodeInput, setJoinCodeInput] = useState<string>('');
  const [entryCommMode, setEntryCommMode] = useState<PairCommMode>('CHIPS');
  const [entryDifficulty, setEntryDifficulty] = useState<TownDifficulty>('MEDIUM');

  // Independent per-player viewport controls
  const [viewMode, setViewMode] = useState<TownViewMode>(initialViewMode);
  const [overview3D, setOverview3D] = useState<boolean>(false);
  const [zoomFollow, setZoomFollow] = useState<boolean>(false);
  const [headingUp, setHeadingUp] = useState<boolean>(false);
  const [showHintRoute, setShowHintRoute] = useState<boolean>(false);
  const [showJapanese, setShowJapanese] = useState<boolean>(true);
  const [respawnTrigger, setRespawnTrigger] = useState<number>(0);

  // Guide command builder state (CHIPS mode)
  const [selectedKind, setSelectedKind] = useState<MextCommandKind>('GO_STRAIGHT');
  const [selectedBlocks, setSelectedBlocks] = useState<0 | 1 | 2 | 3 | 4>(1);
  const [selectedSide, setSelectedSide] = useState<'left' | 'right'>('left');
  const [sendingChip, setSendingChip] = useState<boolean>(false);

  // Traveler local driving state
  const [localPose, setLocalPose] = useState({ x: 0, z: 33, yaw: 0 });
  const localPoseRef = useRef({ x: 0, z: 33, yaw: 0 });
  const [traveledPath, setTraveledPath] = useState<Array<{ x: number; z: number }>>([]);
  const [nearbyBuildingId, setNearbyBuildingId] = useState<string | null>(null);
  const [checkingIn, setCheckingIn] = useState(false);

  // Virtual joystick & keyboard refs for Traveler
  const joystickRef = useRef({ x: 0, y: 0 });
  const joyOriginRef = useRef<{ x: number; y: number } | null>(null);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });
  const keysRef = useRef<Set<string>>(new Set());

  // Guide smooth interpolation of remote Traveler pose (for 60fps 3D & 2D tracking!)
  const guidePoseRef = useRef<GuideTravelerPose>({ x: 0, z: 33, yaw: 0, isMoving: false });
  const remoteTargetPoseRef = useRef<GuideTravelerPose>({ x: 0, z: 33, yaw: 0, isMoving: false });
  const [guideDisplayPose, setGuideDisplayPose] = useState<GuideTravelerPose>({
    x: 0,
    z: 33,
    yaw: 0,
    isMoving: false,
  });

  // Audio playback tracking
  const roundVoiceRef = useRef<string | undefined>(undefined);
  const lastSpokenMsgIdRef = useRef<string | null>(null);
  const lastCheckInSeenRef = useRef<number>(0);
  const [activeToastCheckInId, setActiveToastCheckInId] = useState<number | null>(null);

  const cr = room?.currentRound ?? null;
  const isPlaying = room?.status === 'PLAYING' && Boolean(cr);
  const isRoundSuccess = room?.status === 'ROUND_SUCCESS' && Boolean(cr);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      stopDirectionVoice();
    };
  }, []);

  // Reset local round state whenever roundIndex changes
  useEffect(() => {
    if (!cr) return;
    const [sx, sz] = cr.spawnPos;
    const sh = cr.spawnHeading;
    localPoseRef.current = { x: sx, z: sz, yaw: sh };
    setLocalPose({ x: sx, z: sz, yaw: sh });
    guidePoseRef.current = { x: sx, z: sz, yaw: sh, isMoving: false };
    remoteTargetPoseRef.current = { x: sx, z: sz, yaw: sh, isMoving: false };
    setGuideDisplayPose({ x: sx, z: sz, yaw: sh, isMoving: false });
    setTraveledPath([{ x: sx, z: sz }]);
    setNearbyBuildingId(null);
    setShowHintRoute(false);
    setOverview3D(false);
    lastSpokenMsgIdRef.current = null;
    roundVoiceRef.current = undefined;
    setRespawnTrigger((n) => n + 1);
  }, [cr?.roundIndex, room?.townSeed]);

  // Update remote target pose for Guide whenever RTDB travelerPose ticks
  useEffect(() => {
    if (!room?.travelerPose || myRole !== 'GUIDE') return;
    const tp = room.travelerPose;
    remoteTargetPoseRef.current = {
      x: tp.x,
      z: tp.z,
      yaw: tp.yaw,
      isMoving: tp.isMoving,
    };
    setTraveledPath((prev) => {
      const last = prev[prev.length - 1];
      if (!last || Math.hypot(tp.x - last.x, tp.z - last.z) >= 2.5) {
        return [...prev.slice(-160), { x: tp.x, z: tp.z }];
      }
      return prev;
    });
  }, [room?.travelerPose, myRole]);

  // Smooth 60fps interpolation loop for Guide watching remote Traveler
  useEffect(() => {
    if (myRole !== 'GUIDE' || !isPlaying) return;
    let rafId = 0;
    let last = performance.now();
    let uiTick = 0;

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;

      const cur = guidePoseRef.current;
      const target = remoteTargetPoseRef.current;
      const alpha = 1 - Math.exp(-10 * dt);
      const nx = cur.x + (target.x - cur.x) * alpha;
      const nz = cur.z + (target.z - cur.z) * alpha;
      const nyaw = cur.yaw + shortestAngleDiff(cur.yaw, target.yaw) * alpha;
      const moving = target.isMoving || Math.hypot(target.x - nx, target.z - nz) > 0.25;

      const next: GuideTravelerPose = { x: nx, z: nz, yaw: nyaw, isMoving: moving };
      guidePoseRef.current = next;

      // Throttle React state updates for 2D SVG to ~20fps while 3D reads ref at 60fps
      if (now - uiTick >= 48) {
        uiTick = now;
        setGuideDisplayPose(next);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [myRole, isPlaying]);

  // Auto-speak newest incoming radio message on Traveler's device
  useEffect(() => {
    if (myRole !== 'TRAVELER' || !isPlaying || room?.commMode !== 'CHIPS') return;
    const latest = radioMessages[radioMessages.length - 1];
    if (!latest || latest.id === lastSpokenMsgIdRef.current) return;
    lastSpokenMsgIdRef.current = latest.id;

    if (!isMuted) {
      if (latest.voiceStepsEn && latest.voiceStepsEn.length > 0) {
        speakDirectionSuite({
          stepsEn: latest.voiceStepsEn,
          isMuted,
          voiceId: roundVoiceRef.current,
        }).then((v) => {
          if (v) roundVoiceRef.current = v;
        });
      } else {
        speakBriefPhrase(latest.textEn, isMuted);
      }
    }
  }, [radioMessages, myRole, isPlaying, room?.commMode, isMuted]);

  // Play shared sound + show toast on check-in event (both Guide & Traveler see it!)
  useEffect(() => {
    const ci = room?.lastCheckIn;
    if (!ci || ci.id === lastCheckInSeenRef.current) return;
    lastCheckInSeenRef.current = ci.id;
    if (ci.isCorrect) {
      soundEffects.playCorrect();
      setActiveToastCheckInId(null);
    } else {
      soundEffects.playIncorrect();
      setActiveToastCheckInId(ci.id);
      const timer = window.setTimeout(() => {
        setActiveToastCheckInId((cur) => (cur === ci.id ? null : cur));
      }, 4000);
      return () => window.clearTimeout(timer);
    }
  }, [room?.lastCheckIn]);

  // Traveler keyboard support (WASD / Arrows)
  useEffect(() => {
    if (myRole !== 'TRAVELER' || !isPlaying) return;
    const onDown = (e: KeyboardEvent) => keysRef.current.add(e.code);
    const onUp = (e: KeyboardEvent) => keysRef.current.delete(e.code);
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      keysRef.current.clear();
    };
  }, [myRole, isPlaying]);

  // Traveler pose update callback (used by both 2D driving loop & 3D stage)
  const updateTravelerPose = useCallback(
    (x: number, z: number, yaw: number, isMoving = true, forcePush = false) => {
      localPoseRef.current = { x, z, yaw };
      setLocalPose({ x, z, yaw });
      setTraveledPath((prev) => {
        const last = prev[prev.length - 1];
        if (!last || Math.hypot(x - last.x, z - last.z) >= 2.5) {
          return [...prev.slice(-160), { x, z }];
        }
        return prev;
      });
      if (layout) {
        const nearest = findNearestNamedBuilding(x, z, layout.buildingsList);
        setNearbyBuildingId(nearest?.building.id ?? null);
      }
      if (isPlaying && myRole === 'TRAVELER') {
        pair.pushTravelerPose(x, z, yaw, isMoving, forcePush);
      }
    },
    [layout, isPlaying, myRole, pair]
  );

  // Traveler 2D driving loop (same road-corridor physics as 3D)
  useEffect(() => {
    if (myRole !== 'TRAVELER' || viewMode !== '2D' || !isPlaying) return;
    let rafId = 0;
    let last = performance.now();
    let wasMoving = false;

    const step = (now: number) => {
      rafId = requestAnimationFrame(step);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;

      let mx = joystickRef.current.x;
      let my = joystickRef.current.y;
      if (keysRef.current.has('KeyW') || keysRef.current.has('ArrowUp')) my += 1;
      if (keysRef.current.has('KeyS') || keysRef.current.has('ArrowDown')) my -= 1;
      if (keysRef.current.has('KeyD') || keysRef.current.has('ArrowRight')) mx += 1;
      if (keysRef.current.has('KeyA') || keysRef.current.has('ArrowLeft')) mx -= 1;

      const mag = Math.hypot(mx, my);
      if (mag > 0.08) {
        const nx = mx / Math.max(1, mag);
        const ny = my / Math.max(1, mag);
        const cur = localPoseRef.current;

        let vx = nx;
        let vz = -ny;
        if (headingUp) {
          const fx = Math.sin(cur.yaw);
          const fz = Math.cos(cur.yaw);
          const rx = -Math.cos(cur.yaw);
          const rz = Math.sin(cur.yaw);
          vx = fx * ny + rx * nx;
          vz = fz * ny + rz * nx;
        }

        const nextYaw = Math.atan2(vx, vz);
        const [cx, cz] = clampToWalkableCorridor(
          cur.x + vx * 14.0 * dt,
          cur.z + vz * 14.0 * dt
        );
        wasMoving = true;
        updateTravelerPose(cx, cz, nextYaw, true, false);
      } else if (wasMoving) {
        wasMoving = false;
        const cur = localPoseRef.current;
        pair.pushTravelerPose(cur.x, cur.z, cur.yaw, false, true);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [myRole, viewMode, isPlaying, headingUp, updateTravelerPose, pair]);

  // Quick 2D 1-tap turns & 1-block advance for Traveler
  const handleQuickTurn = (dir: 'LEFT' | 'RIGHT') => {
    if (!isPlaying || myRole !== 'TRAVELER') return;
    const cur = localPoseRef.current;
    const nextYaw = dir === 'LEFT' ? turnHeadingLeft(cur.yaw) : turnHeadingRight(cur.yaw);
    updateTravelerPose(cur.x, cur.z, nextYaw, false, true);
  };

  const handleQuickStepBlock = () => {
    if (!isPlaying || myRole !== 'TRAVELER' || !layout || !cr) return;
    const targetBuilding = layout.buildingsList.find((b) => b.id === cr.targetBuildingId);
    if (!targetBuilding) return;
    const cur = localPoseRef.current;
    const res = executeDirectionCommand(
      { x: cur.x, z: cur.z, heading: snapHeadingToCardinal(cur.yaw) },
      { kind: 'GO_STRAIGHT', blocks: 1 },
      layout.buildingsList,
      targetBuilding
    );
    updateTravelerPose(res.endPose.x, res.endPose.z, res.endPose.heading, false, true);
  };

  const handleBackToStart = () => {
    if (!cr || myRole !== 'TRAVELER') return;
    const [sx, sz] = cr.spawnPos;
    const sh = cr.spawnHeading;
    setTraveledPath([{ x: sx, z: sz }]);
    setRespawnTrigger((n) => n + 1);
    updateTravelerPose(sx, sz, sh, false, true);
  };

  const handleTravelerCheckIn = async () => {
    if (!isPlaying || myRole !== 'TRAVELER' || !layout || checkingIn) return;
    const cur = localPoseRef.current;
    const nearby = nearbyBuildingId
      ? layout.buildingsList.find((b) => b.id === nearbyBuildingId) ?? null
      : null;
    if (!nearby) return;
    setCheckingIn(true);
    try {
      await pair.submitTravelerCheckIn(nearby, cur.x, cur.z);
    } finally {
      setCheckingIn(false);
    }
  };

  // Guide MEXT chip builder preview
  const activeCommand = useMemo<MextDirectionCommand>(() => {
    if (selectedKind === 'GO_STRAIGHT') {
      return { kind: 'GO_STRAIGHT', blocks: Math.max(1, selectedBlocks) as 1 | 2 | 3 | 4 };
    }
    if (selectedKind === 'TURN_LEFT') {
      return { kind: 'TURN_LEFT', blocksAfter: selectedBlocks };
    }
    if (selectedKind === 'TURN_RIGHT') {
      return { kind: 'TURN_RIGHT', blocksAfter: selectedBlocks };
    }
    return { kind: 'ARRIVE', side: selectedSide };
  }, [selectedKind, selectedBlocks, selectedSide]);

  const formattedPreview = useMemo(() => formatMextCommand(activeCommand), [activeCommand]);

  const handleSendRadioChip = async () => {
    if (!isPlaying || myRole !== 'GUIDE' || sendingChip) return;
    setSendingChip(true);
    try {
      await pair.sendRadioDirection({
        textEn: formattedPreview.textEn,
        textJa: formattedPreview.textJa,
        voiceStepsEn: formattedPreview.voiceStepsEn,
        kind: activeCommand.kind,
      });
      soundEffects.playTick();
    } finally {
      setSendingChip(false);
    }
  };

  const handleReplayRadioMsg = (msg: PairRadioMessage) => {
    if (msg.voiceStepsEn && msg.voiceStepsEn.length > 0) {
      speakDirectionSuite({
        stepsEn: msg.voiceStepsEn,
        isMuted: false,
        voiceId: roundVoiceRef.current,
      }).then((v) => {
        if (v) roundVoiceRef.current = v;
      });
    } else {
      speakBriefPhrase(msg.textEn, false);
    }
  };

  // Virtual joystick pointer handlers
  const onJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    joyOriginRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  };
  const onJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyOriginRef.current) return;
    const dx = e.clientX - joyOriginRef.current.x;
    const dy = e.clientY - joyOriginRef.current.y;
    const maxR = 42;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const angle = Math.atan2(dy, dx);
    const nx = (Math.cos(angle) * clamped) / maxR;
    const ny = -(Math.sin(angle) * clamped) / maxR;
    joystickRef.current = { x: nx, y: ny };
    setJoyKnob({ x: nx * maxR, y: -ny * maxR });
  };
  const onJoyUp = () => {
    joyOriginRef.current = null;
    joystickRef.current = { x: 0, y: 0 };
    setJoyKnob({ x: 0, y: 0 });
  };

  // Derived building info for Guide & Traveler
  const nearbyBuilding = useMemo(() => {
    if (!layout || !nearbyBuildingId) return null;
    return layout.buildingsList.find((b) => b.id === nearbyBuildingId) ?? null;
  }, [layout, nearbyBuildingId]);

  const partnerNearbyBuilding = useMemo(() => {
    if (!layout || myRole !== 'GUIDE') return null;
    const nearest = findNearestNamedBuilding(
      guideDisplayPose.x,
      guideDisplayPose.z,
      layout.buildingsList
    );
    return nearest?.building ?? null;
  }, [layout, myRole, guideDisplayPose.x, guideDisplayPose.z]);

  const partnerAtTarget = Boolean(
    cr && partnerNearbyBuilding && partnerNearbyBuilding.id === cr.targetBuildingId
  );

  const handleExit = async () => {
    stopDirectionVoice();
    await pair.leavePairRoom();
    onBackToHub();
  };

  // =========================================================================
  // VIEW 1: ENTRY SCREEN (Create Pair Code OR Join Partner's 4-Digit Code)
  // =========================================================================
  if (!roomCode || !room) {
    const appendDigit = (d: string) => {
      setError(null);
      setJoinCodeInput((prev) => (prev.length < 4 ? prev + d : prev));
    };

    return (
      <div className="h-[100dvh] w-full bg-gradient-to-br from-slate-100 via-purple-50/50 to-sky-50/50 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900 text-slate-900 dark:text-white flex flex-col overflow-hidden select-none">
        {/* Zero-Shift Header */}
        <header className="px-4 py-2.5 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <button
              onClick={onBackToHub}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition shrink-0"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-purple-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow">
              <Users className="w-4 h-4" />
            </div>
            <h1 className="font-black text-sm sm:text-lg truncate">
              {lang === 'ja' ? (
                <>
                  ペア<ruby>道案内<rt>みちあんない</rt></ruby> —{' '}
                  <span className="text-purple-600 dark:text-purple-400">2-Player Co-Op</span>
                </>
              ) : (
                '2-Player Co-Op — Guide & Traveler'
              )}
            </h1>
          </div>

          {/* Nickname input compactly in header bar */}
          <div className="flex items-center gap-2 shrink-0 flex-nowrap">
            <label className="hidden sm:inline text-xs font-black text-slate-500 dark:text-slate-400">
              {lang === 'ja' ? 'ニックネーム' : 'Name'}:
            </label>
            <input
              type="text"
              maxLength={10}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder={lang === 'ja' ? 'なまえ (10文字)' : 'Nickname'}
              className="w-32 sm:w-40 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-black text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>
        </header>

        {/* Landscape 2-Column Entry Grid */}
        <main className="flex-1 min-h-0 p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-4 overflow-y-auto md:overflow-hidden">
          {/* LEFT CARD: CREATE A PAIR ROOM */}
          <section className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-purple-200 dark:border-purple-900 p-5 shadow-lg flex flex-col justify-between min-h-0">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 font-black text-[11px]">
                    <Sparkles className="w-3.5 h-3.5" />
                    {lang === 'ja' ? 'プレイヤー1 • ルームをつくる' : 'PLAYER 1 • CREATE PAIR'}
                  </span>
                  <h2 className="text-xl sm:text-2xl font-black">
                    {lang === 'ja' ? (
                      <>
                        ペアコードを<ruby>作<rt>つく</rt></ruby>る
                      </>
                    ) : (
                      'Create a Pair Code'
                    )}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-semibold">
                    {lang === 'ja'
                      ? '4ケタの番号を作ってパートナーに教えよう！2人とも好きな視点(2D・3D)を選べます。'
                      : 'Generate a 4-digit code for your partner. Each player chooses 2D, 3D Iso, or Street freely!'}
                  </p>
                </div>
                <img
                  src={getBuildingSpriteUrl('HOSPITAL')}
                  alt="Town"
                  className="w-16 h-16 sm:w-20 sm:h-20 object-contain shrink-0 drop-shadow"
                />
              </div>

              {/* Communication Mode Picker */}
              <div className="space-y-1.5">
                <p className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {lang === 'ja' ? 'つたえ方モード' : 'Communication Mode'}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setEntryCommMode('CHIPS')}
                    className={`p-3 rounded-2xl border-2 text-left transition ${
                      entryCommMode === 'CHIPS'
                        ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-500 text-purple-900 dark:text-purple-100 shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-black text-sm">
                      <Radio className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                      <span>{lang === 'ja' ? 'ラジオ送信' : 'Device Radio'}</span>
                    </div>
                    <p className="text-[11px] font-semibold mt-0.5 opacity-80">
                      {lang === 'ja'
                        ? '英語カードを送って音声再生'
                        : 'Tap & send English cards + voice'}
                    </p>
                  </button>
                  <button
                    onClick={() => setEntryCommMode('SPEAK')}
                    className={`p-3 rounded-2xl border-2 text-left transition ${
                      entryCommMode === 'SPEAK'
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-900 dark:text-emerald-100 shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-black text-sm">
                      <Mic className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <span>{lang === 'ja' ? '声で話す' : 'Speak Aloud'}</span>
                    </div>
                    <p className="text-[11px] font-semibold mt-0.5 opacity-80">
                      {lang === 'ja'
                        ? 'となりの友達に直接英語で案内！'
                        : 'Speak face-to-face (+100 bonus!)'}
                    </p>
                  </button>
                </div>
              </div>

              {/* Difficulty Picker */}
              <div className="space-y-1.5">
                <p className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {lang === 'ja' ? 'むずかしさ' : 'Difficulty'}
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'EASY', label: '★ Easy' },
                      { id: 'MEDIUM', label: '★★ Med' },
                      { id: 'HARD', label: '★★★ Hard' },
                    ] as const
                  ).map((d) => (
                    <button
                      key={d.id}
                      onClick={() => setEntryDifficulty(d.id)}
                      className={`py-2 rounded-xl font-black text-xs border-2 transition ${
                        entryDifficulty === d.id
                          ? 'bg-indigo-600 text-white border-indigo-500 shadow'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              onClick={() =>
                pair.createPairRoom({
                  nickname: nickname || 'Player 1',
                  difficulty: entryDifficulty,
                  commMode: entryCommMode,
                  schoolId: activeSchool || 'futakotamagawa',
                })
              }
              disabled={busy}
              className="mt-4 w-full py-3.5 rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-black text-base shadow-lg flex items-center justify-center gap-2 transition disabled:opacity-60"
            >
              <Users className="w-5 h-5" />
              <span>
                {busy
                  ? lang === 'ja'
                    ? '作成中...'
                    : 'Creating...'
                  : lang === 'ja'
                  ? '4ケタのペアコードを作る'
                  : 'Create 4-Digit Pair Code'}
              </span>
            </button>
          </section>

          {/* RIGHT CARD: JOIN PARTNER'S ROOM (Tactile 4-Digit Keypad) */}
          <section className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-sky-200 dark:border-sky-900 p-5 shadow-lg flex flex-col justify-between min-h-0">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 font-black text-[11px]">
                    {lang === 'ja' ? 'プレイヤー2 • さんかする' : 'PLAYER 2 • JOIN PARTNER'}
                  </span>
                  <h2 className="text-xl sm:text-2xl font-black mt-1">
                    {lang === 'ja' ? (
                      <>
                        ペアコードを<ruby>入力<rt>にゅうりょく</rt></ruby>
                      </>
                    ) : (
                      'Enter Pair Code'
                    )}
                  </h2>
                </div>

                {/* 4-Digit Display Slots */}
                <div className="flex items-center gap-1.5">
                  {[0, 1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className={`w-11 h-12 sm:w-12 sm:h-14 rounded-2xl border-2 flex items-center justify-center font-black text-2xl transition ${
                        joinCodeInput[idx]
                          ? 'bg-sky-50 dark:bg-sky-950 border-sky-500 text-sky-700 dark:text-sky-300'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400'
                      }`}
                    >
                      {joinCodeInput[idx] || '•'}
                    </div>
                  ))}
                </div>
              </div>

              {error && (
                <div className="px-3 py-2 rounded-xl bg-rose-100 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 font-bold text-xs">
                  {error}
                </div>
              )}

              {/* Big iPad-Friendly Keypad */}
              <div className="grid grid-cols-3 gap-2">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                  <button
                    key={digit}
                    onClick={() => appendDigit(digit)}
                    className="py-2.5 sm:py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-sky-100 dark:hover:bg-sky-900/60 active:scale-95 font-black text-xl transition border border-slate-200 dark:border-slate-700"
                  >
                    {digit}
                  </button>
                ))}
                <button
                  onClick={() => {
                    setError(null);
                    setJoinCodeInput('');
                  }}
                  className="py-2.5 sm:py-3 rounded-2xl bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 font-black text-xs transition"
                >
                  {lang === 'ja' ? 'クリア' : 'Clear'}
                </button>
                <button
                  onClick={() => appendDigit('0')}
                  className="py-2.5 sm:py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-sky-100 dark:hover:bg-sky-900/60 active:scale-95 font-black text-xl transition border border-slate-200 dark:border-slate-700"
                >
                  0
                </button>
                <button
                  onClick={() => setJoinCodeInput((prev) => prev.slice(0, -1))}
                  className="py-2.5 sm:py-3 rounded-2xl bg-slate-200/80 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 font-black text-sm flex items-center justify-center transition"
                  aria-label="Backspace"
                >
                  <Delete className="w-5 h-5" />
                </button>
              </div>
            </div>

            <button
              onClick={() => pair.joinPairRoom(joinCodeInput, nickname || 'Player 2')}
              disabled={busy || joinCodeInput.length !== 4}
              className="mt-3 w-full py-3.5 rounded-2xl bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 text-white font-black text-base shadow-lg flex items-center justify-center gap-2 transition disabled:opacity-45"
            >
              <ArrowRight className="w-5 h-5" />
              <span>
                {busy
                  ? lang === 'ja'
                    ? '接続中...'
                    : 'Joining...'
                  : lang === 'ja'
                  ? 'パートナーに合流する'
                  : 'Join Pair Room'}
              </span>
            </button>
          </section>
        </main>
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: PAIR LOBBY (Waiting for Partner, Swapping Roles, Settings)
  // =========================================================================
  if (room.status === 'LOBBY') {
    const partnerReady = Boolean(room.guest && room.guest.online);
    return (
      <div className="h-[100dvh] w-full bg-gradient-to-br from-slate-100 via-purple-50/50 to-emerald-50/40 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900 text-slate-900 dark:text-white flex flex-col overflow-hidden select-none">
        <header className="px-4 py-2.5 bg-white/90 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <button
              onClick={handleExit}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition shrink-0"
              aria-label="Leave"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h1 className="font-black text-sm sm:text-lg truncate">
              {lang === 'ja' ? (
                <>
                  ペアロビー — <span className="text-purple-600 dark:text-purple-400">Pair Lobby</span>
                </>
              ) : (
                'Pair Co-Op Lobby'
              )}
            </h1>
          </div>
          <button
            onClick={handleExit}
            className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-100 dark:hover:bg-rose-950 text-slate-700 dark:text-slate-200 font-black text-xs flex items-center gap-1.5 shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{lang === 'ja' ? '出る' : 'Leave'}</span>
          </button>
        </header>

        <main className="flex-1 min-h-0 p-4 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-4 overflow-y-auto md:overflow-hidden">
          {/* LEFT (7 cols): Giant Pair Code + Player Role Cards */}
          <section className="md:col-span-7 rounded-3xl bg-white dark:bg-slate-900 border-2 border-purple-200 dark:border-purple-900 p-5 shadow-lg flex flex-col justify-between gap-4">
            <div className="rounded-2xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white p-5 flex items-center justify-between gap-4 shadow-md">
              <div>
                <p className="text-xs font-black uppercase tracking-widest text-purple-200">
                  {lang === 'ja' ? '4ケタのペアコード' : '4-DIGIT PAIR CODE'}
                </p>
                <p className="text-5xl sm:text-6xl font-black tracking-[0.2em] mt-1 font-mono">
                  {room.roomCode}
                </p>
              </div>
              <div className="text-right text-xs font-bold text-purple-100 max-w-[180px]">
                {partnerReady
                  ? lang === 'ja'
                    ? 'パートナー準備OK！スタートしよう！'
                    : 'Both players connected! Ready to start!'
                  : lang === 'ja'
                  ? 'パートナーのiPadでこの4ケタを入力してね'
                  : 'Have your partner enter these 4 digits on their iPad!'}
              </div>
            </div>

            {/* Two Player Slots */}
            <div className="grid grid-cols-2 gap-3">
              {/* Host Slot */}
              <div
                className={`rounded-2xl p-4 border-2 ${
                  room.host.role === 'GUIDE'
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400'
                    : 'bg-sky-50 dark:bg-sky-950/50 border-sky-400'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-black text-[11px] ${
                      room.host.role === 'GUIDE'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-sky-600 text-white'
                    }`}
                  >
                    {room.host.role === 'GUIDE'
                      ? lang === 'ja'
                        ? '案内役 (GUIDE)'
                        : 'GUIDE'
                      : lang === 'ja'
                      ? '旅行者 (TRAVELER)'
                      : 'TRAVELER'}
                  </span>
                  {isHost && (
                    <span className="text-[11px] font-black text-slate-500 dark:text-slate-400">
                      YOU
                    </span>
                  )}
                </div>
                <p className="text-xl font-black mt-2 truncate">{room.host.nickname}</p>
                <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                  {room.host.role === 'GUIDE'
                    ? lang === 'ja'
                      ? '目的地を見て英語で案内'
                      : 'Sees target & gives directions'
                    : lang === 'ja'
                    ? '案内を聞いてゴールへ移動'
                    : 'Listens & navigates the town'}
                </p>
              </div>

              {/* Guest Slot */}
              <div
                className={`rounded-2xl p-4 border-2 ${
                  partnerReady
                    ? room.guest?.role === 'GUIDE'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400'
                      : 'bg-sky-50 dark:bg-sky-950/50 border-sky-400'
                    : 'bg-slate-50 dark:bg-slate-800/50 border-dashed border-slate-300 dark:border-slate-700'
                }`}
              >
                {partnerReady && room.guest ? (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-black text-[11px] ${
                          room.guest.role === 'GUIDE'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-sky-600 text-white'
                        }`}
                      >
                        {room.guest.role === 'GUIDE'
                          ? lang === 'ja'
                            ? '案内役 (GUIDE)'
                            : 'GUIDE'
                          : lang === 'ja'
                          ? '旅行者 (TRAVELER)'
                          : 'TRAVELER'}
                      </span>
                      {!isHost && (
                        <span className="text-[11px] font-black text-slate-500 dark:text-slate-400">
                          YOU
                        </span>
                      )}
                    </div>
                    <p className="text-xl font-black mt-2 truncate">{room.guest.nickname}</p>
                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                      {room.guest.role === 'GUIDE'
                        ? lang === 'ja'
                          ? '目的地を見て英語で案内'
                          : 'Sees target & gives directions'
                        : lang === 'ja'
                        ? '案内を聞いてゴールへ移動'
                        : 'Listens & navigates the town'}
                    </p>
                  </>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center py-3">
                    <div className="w-8 h-8 rounded-full border-2 border-purple-400 border-t-transparent animate-spin mb-2" />
                    <p className="font-black text-sm text-slate-500 dark:text-slate-400">
                      {lang === 'ja' ? 'パートナーを待っています...' : 'Waiting for partner...'}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <button
              onClick={() => pair.swapRoles()}
              className="w-full py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-black text-sm flex items-center justify-center gap-2 border border-slate-200 dark:border-slate-700 transition"
            >
              <Repeat className="w-4 h-4 text-purple-600 dark:text-purple-400" />
              <span>{lang === 'ja' ? '案内役と旅行者役を入れかえる' : 'Swap Guide & Traveler Roles'}</span>
            </button>
          </section>

          {/* RIGHT (5 cols): Mission Settings & Launch */}
          <section className="md:col-span-5 rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 p-5 shadow-lg flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <h2 className="font-black text-lg">
                {lang === 'ja' ? 'ミッション設定' : 'Mission Settings'}
              </h2>

              <div className="space-y-1.5">
                <p className="text-xs font-black uppercase text-slate-500 dark:text-slate-400">
                  {lang === 'ja' ? 'つたえ方' : 'Mode'}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => pair.updateLobbySettings({ commMode: 'CHIPS' })}
                    className={`py-2.5 px-3 rounded-xl font-black text-xs border-2 flex items-center justify-center gap-1.5 transition ${
                      room.commMode === 'CHIPS'
                        ? 'bg-purple-600 text-white border-purple-500 shadow'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <Radio className="w-4 h-4" />
                    <span>{lang === 'ja' ? 'ラジオ送信' : 'Device Radio'}</span>
                  </button>
                  <button
                    onClick={() => pair.updateLobbySettings({ commMode: 'SPEAK' })}
                    className={`py-2.5 px-3 rounded-xl font-black text-xs border-2 flex items-center justify-center gap-1.5 transition ${
                      room.commMode === 'SPEAK'
                        ? 'bg-emerald-600 text-white border-emerald-500 shadow'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <Mic className="w-4 h-4" />
                    <span>{lang === 'ja' ? '声で話す' : 'Speak Aloud'}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-black uppercase text-slate-500 dark:text-slate-400">
                  {lang === 'ja' ? 'むずかしさ' : 'Difficulty'}
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'EASY', label: '★ Easy' },
                      { id: 'MEDIUM', label: '★★ Med' },
                      { id: 'HARD', label: '★★★ Hard' },
                    ] as const
                  ).map((d) => (
                    <button
                      key={d.id}
                      onClick={() => pair.updateLobbySettings({ difficulty: d.id })}
                      className={`py-2 rounded-xl font-black text-xs border-2 transition ${
                        room.difficulty === d.id
                          ? 'bg-indigo-600 text-white border-indigo-500 shadow'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-black uppercase text-slate-500 dark:text-slate-400">
                  {lang === 'ja' ? 'あなたの視点 (いつでも変更OK)' : 'Your View (independent)'}
                </p>
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                  {(
                    [
                      { id: '2D', label: '2D Map' },
                      { id: '3D_ISO', label: '3D Iso' },
                      { id: '3D_STREET', label: '3D Street' },
                    ] as const
                  ).map((v) => (
                    <button
                      key={v.id}
                      onClick={() => setViewMode(v.id)}
                      className={`py-2 rounded-lg font-black text-xs transition ${
                        viewMode === v.id
                          ? 'bg-indigo-600 text-white shadow'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              onClick={() => pair.startRound({ swapPlayers: false })}
              disabled={!partnerReady}
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-base shadow-xl flex items-center justify-center gap-2 transition disabled:opacity-45"
            >
              <Sparkles className="w-5 h-5" />
              <span>
                {partnerReady
                  ? lang === 'ja'
                    ? 'ミッションスタート！'
                    : 'Start Co-Op Mission!'
                  : lang === 'ja'
                  ? 'パートナーの参加を待っています...'
                  : 'Waiting for Partner to Join...'}
              </span>
            </button>
          </section>
        </main>
      </div>
    );
  }

  // =========================================================================
  // VIEW 3: ACTIVE PLAYING & ROUND SUCCESS (GUIDE OR TRAVELER)
  // =========================================================================
  if (!layout || !cr || !myRole) return null;

  const targetSprite = getBuildingSpriteUrl(cr.targetBuildingId);
  const nearbySprite = getBuildingSpriteUrl(nearbyBuilding?.id);
  const wrongToast =
    room.lastCheckIn &&
    !room.lastCheckIn.isCorrect &&
    activeToastCheckInId === room.lastCheckIn.id
      ? room.lastCheckIn
      : null;

  return (
    <div className="h-[100dvh] w-full bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col overflow-hidden select-none">
      {/* Zero-Shift Bilingual Header */}
      <header className="px-3 sm:px-4 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            onClick={handleExit}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition shrink-0"
            aria-label="Leave"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <span
            className={`px-2.5 py-1 rounded-xl font-black text-[11px] shrink-0 ${
              myRole === 'GUIDE'
                ? 'bg-emerald-600 text-white'
                : 'bg-sky-600 text-white'
            }`}
          >
            {myRole === 'GUIDE'
              ? lang === 'ja'
                ? '案内役'
                : 'GUIDE'
              : lang === 'ja'
              ? '旅行者'
              : 'TRAVELER'}
          </span>
          <h1 className="font-black text-xs sm:text-sm truncate min-w-0 flex-1">
            {myRole === 'GUIDE'
              ? lang === 'ja'
                ? `${partnerPlayer?.nickname || 'パートナー'}を案内しよう！`
                : `Guide ${partnerPlayer?.nickname || 'Partner'} to the ${cr.targetNameEn}`
              : lang === 'ja'
              ? `${partnerPlayer?.nickname || 'パートナー'}の案内を聞いて進もう！`
              : `Follow ${partnerPlayer?.nickname || 'Partner'}'s Directions`}
          </h1>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
          <div className="hidden sm:flex px-2 py-1 rounded-xl bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300 font-mono font-black text-xs">
            #{room.roomCode}
          </div>
          <div className="px-2.5 py-1 rounded-xl bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 font-black text-xs flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5" />
            <span>{room.teamScore}</span>
            {room.streak >= 2 && (
              <span className="text-orange-600 dark:text-orange-400">🔥{room.streak}</span>
            )}
          </div>

          {/* Independent 2D | 3D Iso | Street Switcher */}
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
                      ? myRole === 'GUIDE'
                        ? 'bg-emerald-600 text-white shadow'
                        : 'bg-sky-600 text-white shadow'
                      : 'bg-indigo-600 text-white shadow'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Main Landscape Split Stage */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 p-3 min-h-0 overflow-hidden relative">
        {/* ================================================================ */}
        {/* ROLE A: GUIDE VIEW                                               */}
        {/* ================================================================ */}
        {myRole === 'GUIDE' ? (
          <>
            {/* Left: Live Town Stage watching human Partner move (7 cols) */}
            <section className="lg:col-span-7 relative rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 shadow-lg min-h-0">
              {viewMode === '2D' ? (
                <Town2DMap
                  buildings={layout.buildingsList}
                  players={[
                    {
                      playerId: partnerPlayer?.uid || 'partner',
                      nickname: partnerPlayer?.nickname || 'Partner',
                      x: guideDisplayPose.x,
                      z: guideDisplayPose.z,
                      yaw: guideDisplayPose.yaw,
                      color: '#0ea5e9',
                      isSelf: true,
                      showLeftRightCues: true,
                    },
                  ]}
                  startBuildingId={cr.startBuildingId}
                  revealedTargetId={cr.targetBuildingId}
                  nearbyBuildingId={partnerNearbyBuilding?.id}
                  optimalPath={showHintRoute || isRoundSuccess ? cr.optimalPath : undefined}
                  traveledPath={traveledPath}
                  showJapanese={showJapanese}
                />
              ) : (
                <Town3DStage
                  mode="GUIDE_FOLLOW"
                  townSeed={room.townSeed}
                  schoolId={room.schoolId || activeSchool || 'futakotamagawa'}
                  lowPower
                  spawnPos={cr.spawnPos}
                  spawnHeading={cr.spawnHeading}
                  guidePoseRef={guidePoseRef}
                  guideCameraStyle={
                    overview3D ? 'DIORAMA' : viewMode === '3D_ISO' ? 'ISO' : 'STREET'
                  }
                  revealedTargetPos={cr.targetWorldPos}
                  showTargetBeacon
                  onRequest2DFallback={() => setViewMode('2D')}
                />
              )}

              {/* Top-Left Guide Controls */}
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
                    {overview3D ? 'Follow Partner' : '3D Overview'}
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
                {viewMode === '2D' && (
                  <button
                    onClick={() => setShowJapanese((j) => !j)}
                    className="px-2.5 py-1.5 rounded-xl bg-white/90 dark:bg-slate-900/90 text-slate-800 dark:text-slate-100 font-black text-xs shadow-md backdrop-blur border border-slate-300 dark:border-slate-700"
                  >
                    {showJapanese ? '日 ON' : 'EN Only'}
                  </button>
                )}
              </div>

              {/* Shared Wrong Check-In Alert on Guide Screen */}
              {wrongToast && (
                <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 px-4 py-2.5 rounded-2xl bg-rose-600/95 text-white shadow-2xl border border-rose-400 flex items-center gap-3 animate-bounce">
                  {getBuildingSpriteUrl(wrongToast.buildingId) && (
                    <img
                      src={getBuildingSpriteUrl(wrongToast.buildingId)}
                      alt={wrongToast.buildingNameEn}
                      className="w-10 h-10 object-contain shrink-0 drop-shadow"
                    />
                  )}
                  <div className="leading-tight">
                    <p className="font-black text-sm">
                      {partnerPlayer?.nickname || 'Partner'} checked in at the{' '}
                      <span className="underline">{wrongToast.buildingNameEn}</span>!
                    </p>
                    <p className="text-xs text-rose-100 font-bold">
                      {lang === 'ja'
                        ? `そこは${wrongToast.buildingNameJa}！正しい方向を教えてあげよう！`
                        : 'Give them a hint to get back on track!'}
                    </p>
                  </div>
                </div>
              )}

              {/* Bottom Partner Live Status Bar */}
              <div
                className={`absolute inset-x-3 bottom-3 rounded-2xl px-3.5 py-2.5 backdrop-blur-md border-2 shadow-xl flex items-center justify-between gap-2 ${
                  partnerAtTarget
                    ? 'bg-emerald-950/95 border-emerald-400 text-white'
                    : 'bg-white/95 dark:bg-slate-900/95 border-sky-400 text-slate-900 dark:text-white'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <MapPin
                    className={`w-5 h-5 shrink-0 ${
                      partnerAtTarget ? 'text-emerald-400 animate-bounce' : 'text-sky-500'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-black text-xs sm:text-sm truncate">
                      {partnerAtTarget
                        ? lang === 'ja'
                          ? `${partnerPlayer?.nickname || 'パートナー'}が${cr.targetNameJa}の前に到着！「I'm here!」を押してもらおう！`
                          : `${partnerPlayer?.nickname || 'Partner'} is RIGHT AT the ${cr.targetNameEn}! Tell them to check in!`
                        : partnerNearbyBuilding
                        ? lang === 'ja'
                          ? `パートナーの現在地: ${partnerNearbyBuilding.nameEn} (${partnerNearbyBuilding.nameJa}) の近く`
                          : `Partner is near: ${partnerNearbyBuilding.nameEn}`
                        : lang === 'ja'
                        ? `パートナーが移動中...`
                        : `${partnerPlayer?.nickname || 'Partner'} is walking...`}
                    </p>
                  </div>
                </div>
                {!partnerPlayer?.online && (
                  <span className="px-2 py-0.5 rounded-lg bg-amber-500 text-slate-950 font-black text-[10px] shrink-0">
                    Reconnecting...
                  </span>
                )}
              </div>
            </section>

            {/* Right: Guide Control Panel (5 cols — CHIPS Builder OR SPEAK Cards) */}
            <aside className="lg:col-span-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg p-3.5 flex flex-col gap-2.5 min-h-0 overflow-hidden">
              {/* Target Destination Card */}
              <div className="rounded-2xl bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/60 dark:to-teal-950/50 border border-emerald-200 dark:border-emerald-800 p-3 flex items-center gap-3 shrink-0">
                {targetSprite && (
                  <img
                    src={targetSprite}
                    alt={cr.targetNameEn}
                    className="w-14 h-14 object-contain shrink-0 drop-shadow-md"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                    {lang === 'ja' ? 'もくてきち (案内先)' : 'GOAL DESTINATION'}
                  </p>
                  <p className="font-black text-lg leading-tight truncate">{cr.targetNameEn}</p>
                  <p className="text-xs font-bold text-slate-600 dark:text-slate-300 truncate">
                    {cr.targetNameJa}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-emerald-300 dark:border-emerald-700 font-black text-[11px] text-emerald-700 dark:text-emerald-300 shrink-0">
                  {room.commMode === 'CHIPS' ? 'Radio' : 'Speak'}
                </span>
              </div>

              {room.commMode === 'CHIPS' ? (
                <>
                  {/* MEXT Direction Chip Builder */}
                  <div className="space-y-2 shrink-0">
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { kind: 'GO_STRAIGHT', label: 'Go straight', icon: ArrowUp },
                          { kind: 'TURN_LEFT', label: 'Turn left', icon: CornerUpLeft },
                          { kind: 'TURN_RIGHT', label: 'Turn right', icon: CornerUpRight },
                          { kind: 'ARRIVE', label: 'You can see it...', icon: CheckCircle2 },
                        ] as const
                      ).map((opt) => {
                        const Icon = opt.icon;
                        const active = selectedKind === opt.kind;
                        return (
                          <button
                            key={opt.kind}
                            onClick={() => {
                              setSelectedKind(opt.kind);
                              if (opt.kind === 'GO_STRAIGHT' && selectedBlocks === 0) {
                                setSelectedBlocks(1);
                              }
                            }}
                            className={`px-2.5 py-2 rounded-xl font-black text-xs flex items-center gap-1.5 border-2 transition ${
                              active
                                ? 'bg-emerald-600 text-white border-emerald-500 shadow'
                                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            <Icon className="w-4 h-4 shrink-0" />
                            <span className="truncate">{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Modifier row */}
                    {selectedKind === 'ARRIVE' ? (
                      <div className="grid grid-cols-2 gap-1.5">
                        {(['left', 'right'] as const).map((side) => (
                          <button
                            key={side}
                            onClick={() => setSelectedSide(side)}
                            className={`py-2 rounded-xl font-black text-xs border-2 transition ${
                              selectedSide === side
                                ? 'bg-sky-600 text-white border-sky-500 shadow'
                                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {side === 'left' ? '← on your left' : 'on your right →'}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-black text-slate-500 dark:text-slate-400 shrink-0">
                          {selectedKind === 'GO_STRAIGHT' ? 'Blocks:' : 'Then go:'}
                        </span>
                        <div className="grid grid-cols-5 gap-1 flex-1">
                          {(selectedKind === 'GO_STRAIGHT'
                            ? ([1, 2, 3, 4] as const)
                            : ([0, 1, 2, 3, 4] as const)
                          ).map((n) => (
                            <button
                              key={n}
                              onClick={() => setSelectedBlocks(n)}
                              className={`py-1.5 rounded-lg font-black text-xs border transition ${
                                selectedBlocks === n
                                  ? 'bg-indigo-600 text-white border-indigo-500'
                                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              {n === 0 ? 'Turn' : `${n}`}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Live Preview + Send to Partner */}
                    <div className="rounded-2xl bg-slate-100 dark:bg-slate-800/80 p-2.5 border border-slate-200 dark:border-slate-700 space-y-2">
                      <div>
                        <p className="font-black text-sm text-slate-900 dark:text-white leading-snug">
                          “{formattedPreview.textEn}”
                        </p>
                        <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                          {formattedPreview.textJa}
                        </p>
                      </div>
                      <button
                        onClick={handleSendRadioChip}
                        disabled={sendingChip || !isPlaying}
                        className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-sm shadow flex items-center justify-center gap-2 transition disabled:opacity-50"
                      >
                        <Send className="w-4 h-4" />
                        <span>
                          {lang === 'ja' ? 'パートナーに送る！' : 'Send Direction to Partner'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Sent Radio Log */}
                  <div className="flex-1 min-h-0 flex flex-col">
                    <p className="text-[11px] font-black uppercase tracking-wider text-slate-400 mb-1">
                      {lang === 'ja'
                        ? `送った道案内 (${radioMessages.length})`
                        : `Sent Directions (${radioMessages.length})`}
                    </p>
                    <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                      {radioMessages.length === 0 ? (
                        <p className="text-xs font-semibold text-slate-400 text-center py-4">
                          {lang === 'ja'
                            ? '上のボタンで最初の道案内を送ってみよう！'
                            : 'Build and send your first direction above!'}
                        </p>
                      ) : (
                        [...radioMessages].reverse().map((msg, i) => (
                          <div
                            key={msg.id}
                            className={`px-3 py-2 rounded-xl border text-xs ${
                              i === 0
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700'
                                : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            <p className="font-black">{msg.textEn}</p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
                              {msg.textJa}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </>
              ) : (
                /* SPEAK ALOUD MODE: Clean MEXT Speaking Prompt Cards */
                <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-y-auto pr-1">
                  <div className="px-3 py-2 rounded-xl bg-purple-50 dark:bg-purple-950/50 border border-purple-200 dark:border-purple-800 flex items-center gap-2 shrink-0">
                    <Mic className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                    <p className="text-xs font-bold text-purple-900 dark:text-purple-200">
                      {lang === 'ja'
                        ? '英語を声に出してパートナーに教えよう！タップでお手本も聞けます。'
                        : 'Speak these English directions aloud to your partner! Tap any card to hear it.'}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    {SPEAK_PHRASE_CARDS.map((card) => (
                      <button
                        key={card.en}
                        onClick={() => speakBriefPhrase(card.tts, isMuted)}
                        className="w-full text-left px-3 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 transition"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-black text-sm leading-snug">{card.en}</p>
                          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            {card.ja}
                          </p>
                        </div>
                        <Volume2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </aside>
          </>
        ) : (
          /* ================================================================ */
          /* ROLE B: TRAVELER VIEW                                            */
          /* ================================================================ */
          <>
            {/* Left: Live Driving Viewport (8 cols — target HIDDEN until success!) */}
            <section className="lg:col-span-8 relative rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 shadow-lg min-h-0">
              {viewMode === '2D' ? (
                <Town2DMap
                  buildings={layout.buildingsList}
                  players={[
                    {
                      playerId: myPlayer?.uid || 'self',
                      nickname: myPlayer?.nickname || 'You',
                      x: localPose.x,
                      z: localPose.z,
                      yaw: localPose.yaw,
                      color: '#0284c7',
                      isSelf: true,
                      showLeftRightCues: true,
                    },
                  ]}
                  startBuildingId={cr.startBuildingId}
                  revealedTargetId={isRoundSuccess ? cr.targetBuildingId : undefined}
                  nearbyBuildingId={nearbyBuilding?.id}
                  optimalPath={isRoundSuccess ? cr.optimalPath : undefined}
                  traveledPath={traveledPath}
                  showJapanese={showJapanese}
                  zoomFollowSelf={zoomFollow}
                  headingUp={headingUp}
                />
              ) : (
                <Town3DStage
                  mode="STUDENT_DRIVE"
                  townSeed={room.townSeed}
                  schoolId={room.schoolId || activeSchool || 'futakotamagawa'}
                  lowPower
                  spawnPos={[localPoseRef.current.x, localPoseRef.current.z]}
                  spawnHeading={localPoseRef.current.yaw}
                  studentCameraStyle={viewMode === '3D_ISO' ? 'ISO' : 'STREET'}
                  controlsLocked={!isPlaying}
                  joystickRef={joystickRef}
                  onLocalPoseChange={(x, z, yaw) => updateTravelerPose(x, z, yaw, true, false)}
                  revealedTargetPos={cr.targetWorldPos}
                  showTargetBeacon={isRoundSuccess}
                  respawnTrigger={respawnTrigger}
                  onRequest2DFallback={() => setViewMode('2D')}
                />
              )}

              {/* Top-Left Traveler Controls */}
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

              {/* Wrong Building Vocab Toast */}
              {wrongToast && (
                <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 px-4 py-2.5 rounded-2xl bg-rose-600/95 text-white shadow-2xl border border-rose-400 flex items-center gap-3 animate-bounce">
                  {getBuildingSpriteUrl(wrongToast.buildingId) && (
                    <img
                      src={getBuildingSpriteUrl(wrongToast.buildingId)}
                      alt={wrongToast.buildingNameEn}
                      className="w-10 h-10 object-contain shrink-0 drop-shadow"
                    />
                  )}
                  <div className="leading-tight">
                    <p className="font-black text-sm">
                      Oops! That&apos;s the{' '}
                      <span className="underline">{wrongToast.buildingNameEn}</span>!
                    </p>
                    <p className="text-xs text-rose-100 font-bold">
                      {lang === 'ja'
                        ? `ここは${wrongToast.buildingNameJa}だよ！パートナーの案内を聞こう！`
                        : 'Ask your partner where to go next!'}
                    </p>
                  </div>
                </div>
              )}

              {/* Bottom-Left Virtual Joystick + 2D Quick Block Controls */}
              {isPlaying && (
                <div className="absolute bottom-4 left-4 flex items-end gap-3 z-10">
                  <div
                    onPointerDown={onJoyDown}
                    onPointerMove={onJoyMove}
                    onPointerUp={onJoyUp}
                    onPointerCancel={onJoyUp}
                    className="w-28 h-28 rounded-full bg-slate-950/55 border-2 border-white/30 backdrop-blur-sm flex items-center justify-center touch-none shadow-xl"
                  >
                    <div
                      style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
                      className="w-12 h-12 rounded-full bg-sky-500/90 border-2 border-white shadow-lg"
                    />
                  </div>
                  {viewMode === '2D' && (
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

              {/* Bottom-Right Floating "I'm here!" Check-In Button */}
              {isPlaying && (
                <div className="absolute bottom-4 right-4 z-10">
                  <button
                    onClick={handleTravelerCheckIn}
                    disabled={!nearbyBuilding || checkingIn}
                    className={`px-4 py-3 rounded-2xl font-black text-sm shadow-2xl border-2 flex items-center gap-2.5 transition ${
                      nearbyBuilding
                        ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-300 text-white active:scale-95'
                        : 'bg-slate-900/80 border-slate-700 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    {nearbySprite ? (
                      <img
                        src={nearbySprite}
                        alt={nearbyBuilding?.nameEn}
                        className="w-9 h-9 object-contain shrink-0 drop-shadow"
                      />
                    ) : (
                      <MapPin className="w-5 h-5 shrink-0" />
                    )}
                    <div className="text-left leading-tight">
                      <p className="text-[10px] uppercase tracking-wider opacity-85">
                        {nearbyBuilding
                          ? lang === 'ja'
                            ? 'ここに到着！'
                            : 'Check in here!'
                          : lang === 'ja'
                          ? '建物の前でタップ'
                          : 'Walk to a building'}
                      </p>
                      <p className="font-black text-sm">
                        {nearbyBuilding ? `I'm here! (${nearbyBuilding.nameEn})` : "I'm here!"}
                      </p>
                    </div>
                  </button>
                </div>
              )}
            </section>

            {/* Right: Traveler Question + Partner Radio / Speaking Panel (4 cols) */}
            <aside className="lg:col-span-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg p-3.5 flex flex-col gap-3 min-h-0 overflow-hidden">
              {/* "Excuse me, where is the ____?" Mission Card */}
              <div className="rounded-2xl bg-gradient-to-r from-sky-50 to-indigo-50 dark:from-sky-950/60 dark:to-indigo-950/50 border border-sky-200 dark:border-sky-800 p-3 flex items-center gap-3 shrink-0">
                {targetSprite && (
                  <img
                    src={targetSprite}
                    alt={cr.targetNameEn}
                    className="w-14 h-14 object-contain shrink-0 drop-shadow-md"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-black uppercase tracking-wider text-sky-700 dark:text-sky-300">
                    {lang === 'ja' ? 'パートナーに聞こう' : 'ASK YOUR PARTNER'}
                  </p>
                  <p className="font-black text-sm sm:text-base leading-snug">
                    “Excuse me, where is the{' '}
                    <span className="text-sky-700 dark:text-sky-300 underline">
                      {cr.targetNameEn.toLowerCase()}
                    </span>
                    ?”
                  </p>
                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                    {cr.targetNameJa}をさがそう！
                  </p>
                </div>
              </div>

              {room.commMode === 'CHIPS' ? (
                /* Live Partner Radio Feed */
                <div className="flex-1 min-h-0 flex flex-col">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-black text-purple-600 dark:text-purple-400">
                      <Radio className="w-4 h-4" />
                      {lang === 'ja' ? 'パートナーからの道案内' : 'Partner Radio Feed'}
                    </span>
                    <span className="text-[11px] font-bold text-slate-400">
                      {radioMessages.length} {lang === 'ja' ? '件' : 'steps'}
                    </span>
                  </div>

                  <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                    {radioMessages.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-center p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-300 dark:border-slate-700">
                        <Radio className="w-8 h-8 text-purple-400 mb-2 animate-pulse" />
                        <p className="font-black text-sm text-slate-600 dark:text-slate-300">
                          {lang === 'ja'
                            ? `${partnerPlayer?.nickname || 'パートナー'}の指示を待っています...`
                            : `Waiting for ${partnerPlayer?.nickname || 'Partner'}'s first direction...`}
                        </p>
                      </div>
                    ) : (
                      [...radioMessages].reverse().map((msg, idx) => (
                        <button
                          key={msg.id}
                          onClick={() => handleReplayRadioMsg(msg)}
                          className={`w-full text-left p-3 rounded-2xl border-2 flex items-center justify-between gap-2 transition ${
                            idx === 0
                              ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-400 shadow-md'
                              : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 opacity-85'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            {idx === 0 && (
                              <span className="inline-block px-1.5 py-0.5 rounded bg-sky-600 text-white font-black text-[9px] uppercase mb-1">
                                NEW
                              </span>
                            )}
                            <p className="font-black text-sm leading-snug">{msg.textEn}</p>
                            {showJapanese && (
                              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
                                {msg.textJa}
                              </p>
                            )}
                          </div>
                          <Volume2 className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                        </button>
                      ))
                    )}
                  </div>
                </div>
              ) : (
                /* SPEAK ALOUD MODE: Listening & Clarification Phrases */
                <div className="flex-1 min-h-0 flex flex-col justify-between gap-3">
                  <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-4 text-center space-y-2">
                    <Mic className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto" />
                    <p className="font-black text-base">
                      {lang === 'ja'
                        ? `${partnerPlayer?.nickname || 'パートナー'}の声を聞こう！`
                        : `Listen to ${partnerPlayer?.nickname || 'Partner'}!`}
                    </p>
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {lang === 'ja'
                        ? 'パートナーの英語を聞いて街を歩こう！到着したら「I’m here!」をタップ！'
                        : 'Follow your partner’s spoken English directions and tap “I’m here!” when you arrive.'}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                      {lang === 'ja' ? '聞きかえすフレーズ' : 'Helpful Phrases'}
                    </p>
                    {[
                      { en: 'One more time, please!', ja: 'もう一回おねがい！' },
                      { en: 'Turn left or turn right?', ja: '左？それとも右？' },
                      { en: 'How many blocks?', ja: '何ブロックですか？' },
                    ].map((p) => (
                      <div
                        key={p.en}
                        className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700"
                      >
                        <p className="font-black text-xs">{p.en}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
                          {p.ja}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </aside>
          </>
        )}

        {/* ================================================================ */}
        {/* SHARED ROUND SUCCESS OVERLAY                                     */}
        {/* ================================================================ */}
        {isRoundSuccess && (
          <div className="absolute inset-0 z-30 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-2xl rounded-3xl bg-white dark:bg-slate-900 border-2 border-emerald-400 p-6 shadow-2xl grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
              <div className="sm:col-span-5 flex flex-col items-center text-center">
                {targetSprite && (
                  <img
                    src={targetSprite}
                    alt={cr.targetNameEn}
                    className="w-32 h-32 object-contain drop-shadow-xl"
                  />
                )}
                <span className="mt-2 px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-black text-xs">
                  +{cr.lastPointsEarned ?? 200} PTS
                </span>
              </div>

              <div className="sm:col-span-7 space-y-4">
                <div>
                  <p className="text-xs font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                    {lang === 'ja' ? 'チームミッションクリア！' : 'TEAM MISSION CLEAR!'}
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-black mt-0.5">
                    {lang === 'ja' ? (
                      <>
                        {cr.targetNameJa}に<ruby>到着<rt>とうちゃく</rt></ruby>！
                      </>
                    ) : (
                      `You found the ${cr.targetNameEn}!`
                    )}
                  </h2>
                  <p className="text-sm font-bold text-slate-600 dark:text-slate-300 mt-1">
                    {lang === 'ja'
                      ? `チームスコア: ${room.teamScore}点 • 連続クリア: ${room.streak}`
                      : `Team Score: ${room.teamScore} • Streak: ${room.streak}`}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    onClick={() => pair.startRound({ swapPlayers: true })}
                    className="py-3 px-4 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-sm shadow-lg flex items-center justify-center gap-2 transition"
                  >
                    <Repeat className="w-4 h-4" />
                    <span>{lang === 'ja' ? '交代して次へ！' : 'Swap & Next Round'}</span>
                  </button>
                  <button
                    onClick={() => pair.startRound({ swapPlayers: true, newTown: true })}
                    className="py-3 px-4 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-black text-sm flex items-center justify-center gap-2 border border-slate-200 dark:border-slate-700 transition"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>{lang === 'ja' ? '新しい街で交代' : 'New Town & Swap'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
