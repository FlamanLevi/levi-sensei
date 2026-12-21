import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Dices,
  Eye,
  EyeOff,
  Film,
  Flag,
  Headphones,
  Languages,
  Layers,
  LogOut,
  Map as MapIcon,
  MapPin,
  Maximize2,
  Mic,
  Minimize2,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Settings,
  SkipForward,
  Sliders,
  Sparkles,
  Timer,
  Users,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useClassroom } from '@/context/ClassroomContext';
import { useAudio } from '@/context/AudioContext';
import { getServerTime, safeRemove } from '@/services/rtdbSafe';
import { QuizHostLobby } from '../quiz/host/QuizHostLobby';
import {
  SketchTownMap,
  type SketchReplayConfig,
  type Town2DBuildingBadge,
  type Town2DSketchOverlay,
} from './SketchTownMap';
import {
  MiniBlockDiagram,
  TownMapSketchSettingsModal,
} from './TownMapSketchSettingsModal';
import { getBuildingSpriteUrl } from './buildingSprites';
import { speakDirectionSuite, stopDirectionVoice } from './directionVoicePlayer';
import {
  SKETCH_BLOCK_PRESETS,
  buildSketchGridRoundPlan,
  generateSketchGridLayout,
  type SketchGridBuilding,
} from './multiplayer/sketchGridGenerator';
import {
  computeReplayTimeSpanMs,
  REPLAY_TARGET_DURATION_MS,
} from './multiplayer/sketchReplay';
import { useTownSketchRoom } from './multiplayer/useTownSketchRoom';
import { getPlayerColor } from './multiplayer/useTownRoom';
import {
  DEFAULT_SKETCH_SETTINGS,
  SKETCH_TIMER_OPTIONS,
  type SketchBlockSize,
  type SketchMapTheme,
  type SketchRoundDurationSec,
  type TownCurriculumGrade,
  type TownDifficulty,
  type TownSketchSettings,
  type TownSketchSubmission,
} from './multiplayer/types';

function formatShortClock(ms: number): string {
  const sec = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

interface TownMapSketchHostProps {
  initialGrade?: TownCurriculumGrade;
  onExit: () => void;
}

type SubmissionFilter = 'ALL' | 'CORRECT' | 'WRONG';
type SubmissionSort = 'SEAT' | 'FASTEST' | 'CORRECT_FIRST' | 'BUILDING';
type OverlayColorMode = 'STUDENT' | 'ACCURACY';

const BLOCK_SIZE_ORDER: SketchBlockSize[] = ['2x2_COMPACT', '2x2', '3x2', '2x3'];

export const TownMapSketchHost: React.FC<TownMapSketchHostProps> = ({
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
    submissions,
    layout,
    isCreating,
    hostSecretTargetId,
    createRoom,
    updateSketchSettings,
    startRound,
    setStartBuilding,
    setOfficialTarget,
    startReplayPhase,
    extendTimer,
    togglePauseTimer,
    revealRound,
    reopenDrawing,
    spawnBots,
    closeRoom,
  } = useTownSketchRoom({
    role: 'HOST',
    schoolId: activeSchool || 'futakotamagawa',
    classId: activeClassId || undefined,
  });

  // Pre-game setup draft settings & live preview seed
  const [draftSettings, setDraftSettings] = useState<TownSketchSettings>(() => ({
    ...DEFAULT_SKETCH_SETTINGS,
    curriculumGrade,
  }));
  const [previewSeed, setPreviewSeed] = useState<number>(() =>
    Math.floor(Math.random() * 900000) + 100000
  );
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);

  // Stage / Audio / HUD overlay UI state
  const [activeSpokenStep, setActiveSpokenStep] = useState<number | null>(null);
  const [showLRCues, setShowLRCues] = useState<boolean>(true);
  const [senseiPeekText, setSenseiPeekText] = useState<boolean>(false);
  const [senseiClickTool, setSenseiClickTool] = useState<'START' | 'TARGET'>('TARGET');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [isRevealDockCollapsed, setIsRevealDockCollapsed] = useState<boolean>(false);

  // Timer & Two-Beat Instant Replay state
  const [remainingSec, setRemainingSec] = useState<number | null>(null);
  const [replayPlaying, setReplayPlaying] = useState<boolean>(false);
  const [replayProgress, setReplayProgress] = useState<number>(1);
  const [replayPlayToken, setReplayPlayToken] = useState<number>(0);
  const autoTriggeredRoundRef = useRef<string>('');
  const allDoneTimerRef = useRef<number | null>(null);
  const prevPhaseRef = useRef<string>('DRAWING');

  // Reveal Overlay Control Center state
  const [filterMode, setFilterMode] = useState<SubmissionFilter>('ALL');
  const [buildingFilterId, setBuildingFilterId] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<SubmissionSort>('SEAT');
  const [hiddenPlayerIds, setHiddenPlayerIds] = useState<Set<string>>(new Set());
  const [spotlightPlayerId, setSpotlightPlayerId] = useState<string | null>(null);
  const [overlayOpacity, setOverlayOpacity] = useState<number>(0.8);
  const [overlayColorMode, setOverlayColorMode] = useState<OverlayColorMode>('STUDENT');
  const [showOfficialRoute, setShowOfficialRoute] = useState<boolean>(true);
  const [showVoteBadges, setShowVoteBadges] = useState<boolean>(true);
  const [showSeatTags, setShowSeatTags] = useState<boolean>(true);
  const [isPickingRevealTarget, setIsPickingRevealTarget] = useState<boolean>(false);

  // Stop voice & timers on unmount
  useEffect(
    () => () => {
      stopDirectionVoice();
      if (allDoneTimerRef.current !== null) window.clearTimeout(allDoneTimerRef.current);
    },
    []
  );

  const round = townState?.sketchRound;
  const phase = townState?.sketchPhase ?? 'DRAWING';
  const isReplay = phase === 'REPLAY';
  const isReveal = phase === 'REVEAL';
  const isShowingOverlays = isReplay || isReveal;
  const settings = townState?.sketchSettings ?? DEFAULT_SKETCH_SETTINGS;
  const activeBlockSize: SketchBlockSize = settings.blockSize ?? '2x2';
  const activeMapTheme: SketchMapTheme = settings.mapTheme ?? 'TEXTBOOK_BOARD';

  // Live Setup Preview Layout + Sample Route
  const previewLayout = useMemo(
    () =>
      generateSketchGridLayout(
        previewSeed,
        draftSettings.blockSize ?? '2x2',
        draftSettings.curriculumGrade ?? curriculumGrade
      ),
    [previewSeed, draftSettings.blockSize, draftSettings.curriculumGrade, curriculumGrade]
  );

  const previewPlan = useMemo(
    () =>
      buildSketchGridRoundPlan(
        previewLayout,
        0,
        draftSettings.difficulty,
        new Set<string>(),
        previewSeed
      ),
    [previewLayout, draftSettings.difficulty, previewSeed]
  );

  // Reset overlay filters & timer triggers cleanly whenever a new round starts
  useEffect(() => {
    setFilterMode('ALL');
    setBuildingFilterId(null);
    setHiddenPlayerIds(new Set());
    setSpotlightPlayerId(null);
    setSenseiPeekText(false);
    setIsPickingRevealTarget(false);
    setActiveSpokenStep(null);
    setReplayPlaying(false);
    setReplayProgress(1);
    autoTriggeredRoundRef.current = '';
    if (allDoneTimerRef.current !== null) {
      window.clearTimeout(allDoneTimerRef.current);
      allDoneTimerRef.current = null;
    }
    stopDirectionVoice();
  }, [round?.roundIndex, round?.startedAt, townState?.townSeed]);

  // Clear auto-trigger guard if teacher manually reopens drawing
  useEffect(() => {
    if (phase === 'DRAWING' && prevPhaseRef.current !== 'DRAWING') {
      autoTriggeredRoundRef.current = '';
    }
    if (phase === 'REPLAY' && prevPhaseRef.current !== 'REPLAY') {
      setReplayProgress(0);
      setReplayPlaying(true);
      setReplayPlayToken((t) => t + 1);
    }
    if (phase === 'REVEAL' && prevPhaseRef.current === 'REPLAY') {
      setReplayPlaying(false);
      setReplayProgress(1);
    }
    prevPhaseRef.current = phase;
  }, [phase]);

  // Auto-speak directions once when a new AUTO round starts (if not muted)
  const lastSpokenKeyRef = useRef<string>('');
  const roundVoiceRef = useRef<string | undefined>(undefined);
  const handleSpeakDirections = (reuseVoice = false) => {
    if (!round || round.stepsEn.length === 0) return;
    speakDirectionSuite({
      startBuildingId: round.startBuildingId,
      startNameEn: round.startNameEn,
      stepsEn: round.stepsEn,
      isMuted,
      voiceId: reuseVoice ? roundVoiceRef.current : undefined,
      onStepChange: (idx) => setActiveSpokenStep(idx),
    }).then((usedVoice) => {
      if (usedVoice) roundVoiceRef.current = usedVoice;
    });
  };

  useEffect(() => {
    if (!round || phase !== 'DRAWING' || round.mode !== 'AUTO' || round.stepsEn.length === 0) return;
    const key = `${round.roundIndex}-${round.startedAt}`;
    if (lastSpokenKeyRef.current === key) return;
    lastSpokenKeyRef.current = key;
    roundVoiceRef.current = undefined;
    handleSpeakDirections(false);
  }, [round?.roundIndex, round?.startedAt, round?.mode, phase]);

  const handleClearBots = async () => {
    if (!roomCode) return;
    const botIds = Object.keys(players).filter((id) => id.startsWith('bot_'));
    await Promise.all(botIds.map((id) => safeRemove(`rooms/${roomCode}/players/${id}`)));
  };

  const handleKickPlayer = async (pid: string) => {
    if (!roomCode) return;
    await safeRemove(`rooms/${roomCode}/players/${pid}`);
  };

  const handleCancel = async () => {
    stopDirectionVoice();
    await closeRoom();
    onExit();
  };

  const handleModalSettingsChange = (partial: Partial<TownSketchSettings>) => {
    if (!roomCode) return;
    const isLobby = room?.status === 'LOBBY';
    if (
      !isLobby &&
      (partial.blockSize || partial.difficulty || partial.mode || partial.curriculumGrade)
    ) {
      startRound(round?.roundIndex ?? 0, {
        ...(partial.blockSize ? { blockSize: partial.blockSize } : {}),
        ...(partial.difficulty ? { difficulty: partial.difficulty } : {}),
        ...(partial.mode ? { mode: partial.mode } : {}),
        ...(partial.mapTheme ? { mapTheme: partial.mapTheme } : {}),
        ...(partial.curriculumGrade ? { curriculumGrade: partial.curriculumGrade } : {}),
        ...(partial.roundDurationSec !== undefined
          ? { roundDurationSec: partial.roundDurationSec }
          : {}),
      });
      return;
    }
    updateSketchSettings(partial);
  };

  const handleToggleMapTheme = () => {
    const nextTheme: SketchMapTheme =
      activeMapTheme === 'TEXTBOOK_BOARD' ? 'ILLUSTRATED_MAP' : 'TEXTBOOK_BOARD';
    updateSketchSettings({ mapTheme: nextTheme });
  };

  // Building lookup map for fast labels
  const buildingById = useMemo(() => {
    const map = new Map<string, SketchGridBuilding>();
    layout?.buildings.forEach((b) => map.set(b.id, b));
    return map;
  }, [layout]);

  // Active round submissions only
  const roundSubmissions: TownSketchSubmission[] = useMemo(() => {
    if (!round) return [];
    return Object.values(submissions).filter((s) => s && s.roundIndex === round.roundIndex);
  }, [submissions, round]);

  const officialTargetId = round?.revealedTarget?.id ?? null;

  // Destination vote counts (for clickable building filter chips + map vote badges)
  const destinationCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const sub of roundSubmissions) {
      const key = sub.selectedBuildingId || '__NONE__';
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([id, count]) => ({
        id,
        count,
        building: id === '__NONE__' ? null : buildingById.get(id) ?? null,
        isCorrect: Boolean(officialTargetId && id === officialTargetId),
      }))
      .sort((a, b) => {
        if (a.isCorrect !== b.isCorrect) return a.isCorrect ? -1 : 1;
        return b.count - a.count;
      });
  }, [roundSubmissions, buildingById, officialTargetId]);

  // Filtered & sorted submissions for the Reveal list and TV overlay
  const filteredSortedSubmissions = useMemo(() => {
    let list = [...roundSubmissions];

    if (officialTargetId) {
      if (filterMode === 'CORRECT') {
        list = list.filter((s) => s.selectedBuildingId === officialTargetId);
      } else if (filterMode === 'WRONG') {
        list = list.filter((s) => s.selectedBuildingId !== officialTargetId);
      }
    }

    if (buildingFilterId) {
      if (buildingFilterId === '__NONE__') {
        list = list.filter((s) => !s.selectedBuildingId);
      } else {
        list = list.filter((s) => s.selectedBuildingId === buildingFilterId);
      }
    }

    list.sort((a, b) => {
      if (sortMode === 'FASTEST') {
        return (a.submittedAt || 0) - (b.submittedAt || 0);
      }
      if (sortMode === 'CORRECT_FIRST' && officialTargetId) {
        const ac = a.selectedBuildingId === officialTargetId ? 0 : 1;
        const bc = b.selectedBuildingId === officialTargetId ? 0 : 1;
        if (ac !== bc) return ac - bc;
        return (a.submittedAt || 0) - (b.submittedAt || 0);
      }
      if (sortMode === 'BUILDING') {
        const an = buildingById.get(a.selectedBuildingId || '')?.nameEn ?? 'zzz';
        const bn = buildingById.get(b.selectedBuildingId || '')?.nameEn ?? 'zzz';
        if (an !== bn) return an.localeCompare(bn);
      }
      const sa = a.attendanceNumber ?? 999;
      const sb = b.attendanceNumber ?? 999;
      if (sa !== sb) return sa - sb;
      return (a.nickname || '').localeCompare(b.nickname || '');
    });

    return list;
  }, [roundSubmissions, officialTargetId, filterMode, buildingFilterId, sortMode, buildingById]);

  // Total elapsed time span across submissions for synchronized replay scaling
  const replaySpanMs = useMemo(
    () => computeReplayTimeSpanMs(roundSubmissions, round?.startedAt ?? 0),
    [roundSubmissions, round?.startedAt]
  );

  const triggerRevealFlow = () => {
    const hasAnyStrokes = roundSubmissions.some((s) => s.strokes && s.strokes.length > 0);
    if (hasAnyStrokes) {
      startReplayPhase();
    } else {
      revealRound();
    }
  };

  const triggerRevealRef = useRef(triggerRevealFlow);
  triggerRevealRef.current = triggerRevealFlow;

  const handleReplayComplete = () => {
    setReplayPlaying(false);
    setReplayProgress(1);
    if (phase === 'REPLAY') {
      revealRound();
    }
  };

  const handleRestartReplay = () => {
    setReplayProgress(0);
    setReplayPlaying(true);
    setReplayPlayToken((t) => t + 1);
  };

  // Host countdown ticker & Auto-Reveal #1 (Timer Expiry)
  useEffect(() => {
    if (phase !== 'DRAWING' || !round) {
      setRemainingSec(null);
      return;
    }
    if (round.pausedRemainingMs != null) {
      setRemainingSec(Math.ceil(round.pausedRemainingMs / 1000));
      return;
    }
    if (round.endsAt == null) {
      setRemainingSec(null);
      return;
    }

    const roundKey = `${round.roundIndex}-${round.startedAt}`;
    const tick = () => {
      const now = getServerTime();
      const remMs = round.endsAt! - now;
      setRemainingSec(Math.max(0, Math.ceil(remMs / 1000)));
      if (remMs <= -900 && autoTriggeredRoundRef.current !== roundKey) {
        autoTriggeredRoundRef.current = roundKey;
        triggerRevealRef.current();
      }
    };
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [phase, round?.roundIndex, round?.startedAt, round?.endsAt, round?.pausedRemainingMs]);

  // Auto-Reveal #2 (100% of connected students submitted)
  const liveConnectedCount = Object.keys(players).length;
  useEffect(() => {
    if (phase !== 'DRAWING' || !round || liveConnectedCount === 0) return;
    const roundKey = `${round.roundIndex}-${round.startedAt}`;
    if (roundSubmissions.length >= liveConnectedCount && autoTriggeredRoundRef.current !== roundKey) {
      if (allDoneTimerRef.current !== null) return;
      allDoneTimerRef.current = window.setTimeout(() => {
        allDoneTimerRef.current = null;
        if (autoTriggeredRoundRef.current !== roundKey) {
          autoTriggeredRoundRef.current = roundKey;
          triggerRevealRef.current();
        }
      }, 700);
    } else if (roundSubmissions.length < liveConnectedCount && allDoneTimerRef.current !== null) {
      window.clearTimeout(allDoneTimerRef.current);
      allDoneTimerRef.current = null;
    }
  }, [phase, round?.roundIndex, round?.startedAt, liveConnectedCount, roundSubmissions.length]);

  // Build SketchTownMap overlays from visible filtered submissions (Beat 1 REPLAY + Beat 2 REVEAL)
  const sketchOverlays: Town2DSketchOverlay[] = useMemo(() => {
    if (!isShowingOverlays) return [];
    const hasSpotlight = Boolean(
      isReveal &&
        spotlightPlayerId &&
        filteredSortedSubmissions.some(
          (s) => s.playerId === spotlightPlayerId && !hiddenPlayerIds.has(s.playerId)
        )
    );

    const baseList = isReplay ? roundSubmissions : filteredSortedSubmissions;
    return baseList
      .filter(
        (s) =>
          (isReplay || !hiddenPlayerIds.has(s.playerId)) &&
          s.strokes &&
          s.strokes.length > 0
      )
      .map((s) => {
        const isCorrect = Boolean(officialTargetId && s.selectedBuildingId === officialTargetId);
        // Keep neutral student ink during Beat 1 REPLAY so correct/wrong stays secret until Beat 2!
        const color =
          isReveal && overlayColorMode === 'ACCURACY' && officialTargetId
            ? isCorrect
              ? '#10b981'
              : '#ef4444'
            : s.avatarColor || s.strokes[0]?.color || '#2563eb';
        const isSpot = isReveal && spotlightPlayerId === s.playerId;
        const elapsedSubmit =
          round?.startedAt && s.submittedAt > round.startedAt
            ? s.submittedAt - round.startedAt
            : replaySpanMs;
        return {
          id: s.playerId,
          label:
            s.attendanceNumber != null
              ? String(s.attendanceNumber)
              : (s.nickname || '?').slice(0, 2).toUpperCase(),
          color,
          strokes: s.strokes,
          opacity: isReplay ? 0.92 : overlayOpacity,
          strokeScale: baseList.length > 15 ? 0.95 : 1.1,
          isSpotlight: isSpot,
          isDimmed: hasSpotlight && !isSpot,
          showEndBadge: isReplay || showSeatTags || isSpot,
          drawTimeline: s.drawTimeline,
          fallbackStartMs: Math.max(0, Math.round(elapsedSubmit * 0.2)),
          fallbackEndMs: Math.max(500, Math.round(elapsedSubmit)),
        };
      });
  }, [
    isShowingOverlays,
    isReplay,
    isReveal,
    roundSubmissions,
    filteredSortedSubmissions,
    hiddenPlayerIds,
    spotlightPlayerId,
    officialTargetId,
    overlayColorMode,
    overlayOpacity,
    showSeatTags,
    round?.startedAt,
    replaySpanMs,
  ]);

  const replayConfig: SketchReplayConfig | undefined = useMemo(() => {
    if (!isShowingOverlays) return undefined;
    const isActive = isReplay || replayPlaying || replayProgress < 0.999;
    if (!isActive) return undefined;
    return {
      active: true,
      playing: replayPlaying,
      progress: replayProgress,
      spanMs: replaySpanMs,
      durationMs: REPLAY_TARGET_DURATION_MS,
      playToken: replayPlayToken,
      onProgressSync: (p) => setReplayProgress(p),
      onComplete: handleReplayComplete,
    };
  }, [
    isShowingOverlays,
    isReplay,
    replayPlaying,
    replayProgress,
    replaySpanMs,
    replayPlayToken,
  ]);

  // Building vote count badges for Reveal map
  const buildingBadges: Record<string, Town2DBuildingBadge> | undefined = useMemo(() => {
    if (!isReveal || !showVoteBadges) return undefined;
    const out: Record<string, Town2DBuildingBadge> = {};
    for (const item of destinationCounts) {
      if (item.id === '__NONE__') continue;
      out[item.id] = {
        count: item.count,
        isCorrect: item.isCorrect,
        isSelectedFilter: buildingFilterId === item.id,
      };
    }
    return out;
  }, [isReveal, showVoteBadges, destinationCounts, buildingFilterId]);

  const toggleStudentVisibility = (pid: string) => {
    setHiddenPlayerIds((prev) => {
      const next = new Set(prev);
      if (next.has(pid)) next.delete(pid);
      else next.add(pid);
      return next;
    });
  };

  const handleShowAllFiltered = () => {
    setHiddenPlayerIds(new Set());
    setSpotlightPlayerId(null);
  };

  const handleHideAllFiltered = () => {
    setHiddenPlayerIds(new Set(roundSubmissions.map((s) => s.playerId)));
    setSpotlightPlayerId(null);
  };

  const handleStepSpotlight = (delta: 1 | -1) => {
    const visible = filteredSortedSubmissions.filter((s) => !hiddenPlayerIds.has(s.playerId));
    if (visible.length === 0) return;
    if (!spotlightPlayerId) {
      setSpotlightPlayerId(delta > 0 ? visible[0].playerId : visible[visible.length - 1].playerId);
      return;
    }
    const idx = visible.findIndex((s) => s.playerId === spotlightPlayerId);
    const nextIdx = (idx + delta + visible.length) % visible.length;
    setSpotlightPlayerId(visible[nextIdx].playerId);
  };

  const handleMapBuildingClick = (b: SketchGridBuilding) => {
    if (!round) return;
    if (phase === 'DRAWING' && round.mode === 'SENSEI_LIVE') {
      if (senseiClickTool === 'START') {
        setStartBuilding(b.id);
      } else {
        setOfficialTarget(hostSecretTargetId === b.id ? null : b.id);
      }
      return;
    }
    if (isReveal) {
      if (isPickingRevealTarget) {
        setOfficialTarget(b.id);
        setIsPickingRevealTarget(false);
        return;
      }
      const hasVotes = roundSubmissions.some((s) => s.selectedBuildingId === b.id);
      if (hasVotes) {
        setBuildingFilterId((prev) => (prev === b.id ? null : b.id));
        setSpotlightPlayerId(null);
      }
    }
  };

  // 0. PRE-GAME CREATION & LIVE MAP PREVIEW STUDIO
  if (!roomCode && !isCreating) {
    const draftTheme: SketchMapTheme = draftSettings.mapTheme ?? 'TEXTBOOK_BOARD';
    const draftBlockSize: SketchBlockSize = draftSettings.blockSize ?? '2x2';
    const activePreset = SKETCH_BLOCK_PRESETS[draftBlockSize];

    return (
      <div className="h-[100dvh] w-full bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col overflow-hidden select-none">
        {/* Zero-Shift Setup Top Bar */}
        <header className="px-4 sm:px-6 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={onExit}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition shrink-0 cursor-pointer"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow shrink-0">
              <Flag className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="font-black text-base sm:text-xl truncate">
                {lang === 'ja' ? (
                  <>
                    <ruby>地図<rt>ちず</rt></ruby>お<ruby>絵<rt>え</rt></ruby>かき<ruby>道案内<rt>みちあんない</rt></ruby>・ルーム<ruby>作成<rt>さくせい</rt></ruby>
                  </>
                ) : (
                  'Map Sketch & Trace Studio Setup'
                )}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-nowrap">
            {activeClassId && (
              <span className="px-3 py-1 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-black text-xs whitespace-nowrap">
                {activeClassId}
              </span>
            )}
          </div>
        </header>

        {/* Landscape 2-Column Setup Stage */}
        <main className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 p-3 overflow-hidden">
          {/* Left Stage: Live Instant Map Preview */}
          <section className="lg:col-span-7 xl:col-span-8 min-h-0 flex flex-col overflow-hidden">
            <div className="flex-1 min-h-0 relative rounded-3xl border-2 border-slate-300 dark:border-slate-700 shadow-xl overflow-hidden bg-emerald-50 dark:bg-slate-900">
              <SketchTownMap
                layout={previewLayout}
                theme={draftTheme}
                startBuildingId={previewPlan.startBuildingId}
                revealedTargetId={previewPlan.targetBuildingId}
                optimalPath={previewPlan.optimalPath}
                startFlag={{
                  x: previewPlan.spawnPos[0],
                  z: previewPlan.spawnPos[1],
                  heading: previewPlan.spawnHeading,
                  showLeftRightCues: showLRCues,
                }}
                showJapanese={draftSettings.showJapaneseHints}
              />

              {/* Floating Top-Left Live Preview Spec Pill */}
              <div className="absolute top-3 left-3 flex items-center gap-2 flex-wrap">
                <div className="px-3 py-1.5 rounded-full bg-slate-900/88 text-white text-xs font-black shadow-lg backdrop-blur flex items-center gap-2 pointer-events-none">
                  <span>🗺️</span>
                  <span>
                    {lang === 'ja' ? activePreset.labelJa : activePreset.labelEn} •{' '}
                    {activePreset.totalBuildings}
                    {lang === 'ja' ? '棟' : ' buildings'}
                  </span>
                  <span className="opacity-60">•</span>
                  <span className="text-emerald-300">
                    {draftTheme === 'ILLUSTRATED_MAP'
                      ? lang === 'ja'
                        ? 'イラスト街'
                        : 'Illustrated'
                      : lang === 'ja'
                      ? '教科書ボード'
                      : 'Textbook'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setPreviewSeed(Math.floor(Math.random() * 900000) + 100000)}
                  className="px-3 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs shadow-lg flex items-center gap-1 cursor-pointer transition"
                >
                  <Dices className="w-3.5 h-3.5" />
                  <span>{lang === 'ja' ? '別パターン' : 'Shuffle Map'}</span>
                </button>
              </div>

              {/* Floating Sample Route Preview Pill */}
              <div className="absolute bottom-3 left-3 right-3 sm:right-auto max-w-xl px-3.5 py-2 rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-slate-700 shadow-lg pointer-events-none">
                <div className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  {lang === 'ja' ? '道案内サンプル' : 'SAMPLE ROUTE PREVIEW'} • Start at{' '}
                  {previewPlan.startNameEn} → {previewPlan.targetNameEn}
                </div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                  {previewPlan.stepsEn.join(' ')}
                </p>
              </div>
            </div>
          </section>

          {/* Right Panel: Block Size, Map Style, Difficulty & Launch */}
          <aside className="lg:col-span-5 xl:col-span-4 min-h-0 flex flex-col justify-between gap-2.5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm overflow-y-auto">
            <div className="space-y-3.5">
              {/* 1. Block Size */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {lang === 'ja' ? '1. ブロックサイズ' : '1. Block Size Layout'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {BLOCK_SIZE_ORDER.map((size) => {
                    const preset = SKETCH_BLOCK_PRESETS[size];
                    const active = draftBlockSize === size;
                    return (
                      <button
                        key={size}
                        type="button"
                        onClick={() => setDraftSettings((s) => ({ ...s, blockSize: size }))}
                        className={`p-2.5 rounded-2xl border-2 text-left transition-all flex flex-col items-start gap-1.5 cursor-pointer ${
                          active
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 shadow-sm'
                            : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 hover:border-emerald-300'
                        }`}
                      >
                        <div className="w-full flex items-center justify-between gap-2">
                          <MiniBlockDiagram size={size} active={active} />
                          <span
                            className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${
                              active
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {preset.totalBuildings}
                          </span>
                        </div>
                        <div className="w-full min-w-0">
                          <div className="font-black text-xs text-slate-900 dark:text-white leading-tight">
                            {lang === 'ja' ? preset.labelJa : preset.labelEn}
                          </div>
                          <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 leading-tight">
                            {lang === 'ja' ? preset.subtitleJa : preset.subtitleEn}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Aesthetic Theme Style */}
              <div>
                <span className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1.5">
                  {lang === 'ja' ? '2. マップデザイン（後から切替可）' : '2. Map Style (Live Toggle Anytime)'}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDraftSettings((s) => ({ ...s, mapTheme: 'TEXTBOOK_BOARD' }))}
                    className={`p-2.5 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                      draftTheme === 'TEXTBOOK_BOARD'
                        ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-500 shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="font-black text-xs sm:text-sm flex items-center gap-1.5">
                      <span>📋</span>
                      <span>{lang === 'ja' ? '教科書ボード' : 'Textbook Board'}</span>
                    </div>
                    <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {lang === 'ja' ? 'すっきりシンプル' : 'Clean paper & crosswalks'}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDraftSettings((s) => ({ ...s, mapTheme: 'ILLUSTRATED_MAP' }))}
                    className={`p-2.5 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                      draftTheme === 'ILLUSTRATED_MAP'
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="font-black text-xs sm:text-sm flex items-center gap-1.5">
                      <span>🏞️</span>
                      <span>{lang === 'ja' ? 'イラスト街' : 'Illustrated Map'}</span>
                    </div>
                    <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {lang === 'ja' ? '川・線路・桜ボーダー' : 'River, rail & sakura frame'}
                    </p>
                  </button>
                </div>
              </div>

              {/* 3. Mode & Complexity */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1">
                    {lang === 'ja' ? '出題モード' : 'Mode'}
                  </span>
                  <div className="grid grid-cols-2 rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={() => setDraftSettings((s) => ({ ...s, mode: 'AUTO' }))}
                      className={`py-1.5 rounded-lg text-xs font-black cursor-pointer transition ${
                        draftSettings.mode === 'AUTO'
                          ? 'bg-indigo-600 text-white shadow'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Auto
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraftSettings((s) => ({ ...s, mode: 'SENSEI_LIVE' }))}
                      className={`py-1.5 rounded-lg text-xs font-black cursor-pointer transition ${
                        draftSettings.mode === 'SENSEI_LIVE'
                          ? 'bg-rose-600 text-white shadow'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Live
                    </button>
                  </div>
                </div>

                <div>
                  <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1">
                    {lang === 'ja' ? 'むずかしさ' : 'Difficulty'}
                  </span>
                  <div className="grid grid-cols-3 rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700">
                    {(['EASY', 'MEDIUM', 'HARD'] as TownDifficulty[]).map((diff) => (
                      <button
                        key={diff}
                        type="button"
                        onClick={() => setDraftSettings((s) => ({ ...s, difficulty: diff }))}
                        className={`py-1.5 rounded-lg text-xs font-black cursor-pointer transition ${
                          draftSettings.difficulty === diff
                            ? 'bg-sky-600 text-white shadow'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {diff === 'EASY' ? 'Easy' : diff === 'MEDIUM' ? 'Med' : 'Hard'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 3b. Student Drawing Rule (Road Trace vs Capped Freehand) */}
              <div>
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1">
                  {lang === 'ja' ? (
                    <>
                      <ruby>描<rt>か</rt></ruby>き<ruby>方<rt>かた</rt></ruby>ルール（落書き防止）
                    </>
                  ) : (
                    'Student Drawing Mode'
                  )}
                </span>
                <div className="grid grid-cols-2 rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setDraftSettings((s) => ({ ...s, drawMode: 'ROAD_TRACE' }))}
                    className={`py-1.5 rounded-lg text-xs font-black cursor-pointer transition ${
                      (draftSettings.drawMode ?? 'ROAD_TRACE') === 'ROAD_TRACE'
                        ? 'bg-emerald-600 text-white shadow'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {lang === 'ja' ? '道路トレース' : 'Road Trace'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraftSettings((s) => ({ ...s, drawMode: 'FREEHAND_CAPPED' }))}
                    className={`py-1.5 rounded-lg text-xs font-black cursor-pointer transition ${
                      draftSettings.drawMode === 'FREEHAND_CAPPED'
                        ? 'bg-amber-500 text-white shadow'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {lang === 'ja' ? '手描き (制限付)' : 'Freehand (Cap)'}
                  </button>
                </div>
              </div>

              {/* 3c. Round Timer (Off / 10s–60s, default 20s) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Timer className="w-3 h-3 text-amber-500" />
                    <span>
                      {lang === 'ja' ? (
                        <>
                          <ruby>制限時間<rt>せいげんじかん</rt></ruby>（<ruby>自動提出<rt>じどうていしゅつ</rt></ruby>）
                        </>
                      ) : (
                        'Round Timer'
                      )}
                    </span>
                  </span>
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {SKETCH_TIMER_OPTIONS.map((sec: SketchRoundDurationSec) => {
                    const active = (draftSettings.roundDurationSec ?? 20) === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setDraftSettings((s) => ({ ...s, roundDurationSec: sec }))}
                        className={`py-1.5 rounded-lg text-[11px] font-black tabular-nums cursor-pointer border transition ${
                          active
                            ? 'bg-amber-500 text-slate-950 border-amber-500 shadow'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {sec === 0 ? (lang === 'ja' ? 'なし' : 'Off') : `${sec}s`}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. Audio & Bilingual Hints */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setDraftSettings((s) => ({ ...s, hideDirectionsText: !s.hideDirectionsText }))
                  }
                  className={`px-3 py-2 rounded-xl border-2 text-xs font-black flex items-center gap-1.5 cursor-pointer transition ${
                    draftSettings.hideDirectionsText
                      ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-500 text-purple-800 dark:text-purple-200'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Headphones className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {draftSettings.hideDirectionsText
                      ? lang === 'ja'
                        ? '音声のみ'
                        : 'Audio Only'
                      : lang === 'ja'
                      ? '文字あり'
                      : 'Text + Audio'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setDraftSettings((s) => ({ ...s, showJapaneseHints: !s.showJapaneseHints }))
                  }
                  className={`px-3 py-2 rounded-xl border-2 text-xs font-black flex items-center gap-1.5 cursor-pointer transition ${
                    draftSettings.showJapaneseHints
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-800 dark:text-emerald-200'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Languages className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {draftSettings.showJapaneseHints
                      ? lang === 'ja'
                        ? '日本語ヒントON'
                        : 'JP Hints: On'
                      : lang === 'ja'
                      ? '英語のみ'
                      : 'JP Hints: Off'}
                  </span>
                </button>
              </div>
            </div>

            {/* Primary CTA: Open Classroom Lobby */}
            <button
              type="button"
              onClick={() => createRoom(draftSettings)}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-base shadow-xl active:scale-[0.99] transition flex items-center justify-center gap-2 cursor-pointer shrink-0"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>
                {lang === 'ja' ? 'クラスロビーを開く' : 'Open Classroom Lobby'}
              </span>
            </button>
          </aside>
        </main>
      </div>
    );
  }

  // Loading state while creating room
  if (!roomCode || !townState || !layout) {
    return (
      <div className="h-[100dvh] w-full flex items-center justify-center bg-slate-950 text-white">
        <div className="flex flex-col items-center gap-3">
          <Compass className="w-10 h-10 text-emerald-400 animate-spin" />
          <p className="text-lg font-black">
            {lang === 'ja' ? 'マップスケッチルームを作成中…' : 'Creating Map Sketch Room…'}
          </p>
        </div>
      </div>
    );
  }

  const botCount = Object.keys(players).filter((id) => id.startsWith('bot_')).length;

  // 1. LOBBY PHASE (shared Stream B QuizHostLobby + Settings modal!)
  if (room?.status === 'LOBBY') {
    return (
      <div className="h-[100dvh] w-full bg-slate-50 dark:bg-slate-950 overflow-hidden flex flex-col">
        <QuizHostLobby
          roomCode={roomCode}
          grade="G5-G6"
          unit="Map Sketch & Trace"
          schoolId={activeSchool || 'futakotamagawa'}
          classId={activeClassId || undefined}
          gamePlayType="TOWN_NAVIGATOR"
          totalQuestions={settings.totalRounds}
          players={players}
          botCount={botCount}
          onAddBots={(count) => spawnBots(count)}
          onClearBots={handleClearBots}
          onEditSettings={() => setIsSettingsOpen(true)}
          onStart={() => startRound(0)}
          onKickPlayer={handleKickPlayer}
          onCancel={handleCancel}
        />

        <TownMapSketchSettingsModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          settings={settings}
          onChange={handleModalSettingsChange}
          isInLobby={true}
          lang={lang}
        />
      </div>
    );
  }

  const connectedPlayers = Object.entries(players)
    .map(([pid, p]) => ({
      playerId: pid,
      nickname: p.nickname || 'Student',
      attendanceNumber: p.attendanceNumber,
      color: getPlayerColor(pid, p.attendanceNumber),
      submitted: Boolean(round && submissions[pid]?.roundIndex === round.roundIndex),
    }))
    .sort((a, b) => (a.attendanceNumber ?? 999) - (b.attendanceNumber ?? 999));

  const doneCount = roundSubmissions.length;
  const totalCount = Math.max(connectedPlayers.length, doneCount);
  const donePct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
  const correctCount = officialTargetId
    ? roundSubmissions.filter((s) => s.selectedBuildingId === officialTargetId).length
    : 0;
  const wrongCount = officialTargetId ? roundSubmissions.length - correctCount : 0;
  const startSprite = round ? getBuildingSpriteUrl(round.startBuildingId) : undefined;
  const secretTargetBuilding = hostSecretTargetId ? buildingById.get(hostSecretTargetId) : null;

  return (
    <div className="h-[100dvh] w-full bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col overflow-hidden select-none">
      {/* Zero-Shift Bilingual Host Top Bar */}
      <header className="px-3 sm:px-5 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow shrink-0">
            <Flag className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="font-black text-sm sm:text-base truncate">
                {lang === 'ja' ? (
                  <>
                    <ruby>地図<rt>ちず</rt></ruby>お<ruby>絵<rt>え</rt></ruby>かき<ruby>道案内<rt>みちあんない</rt></ruby>
                  </>
                ) : (
                  'Map Sketch & Trace'
                )}
              </h1>
              <span className="px-2 py-0.5 rounded-full text-xs font-black bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 shrink-0 whitespace-nowrap">
                R{(round?.roundIndex ?? 0) + 1}
              </span>
              <span className="hidden md:inline-flex px-2 py-0.5 rounded-full text-xs font-black bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 shrink-0 whitespace-nowrap">
                PIN: {roomCode}
              </span>
              <span className="hidden 2xl:inline-flex px-2 py-0.5 rounded-full text-[11px] font-black bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shrink-0 whitespace-nowrap">
                {SKETCH_BLOCK_PRESETS[activeBlockSize].labelEn}
              </span>
            </div>
          </div>
        </div>

        {/* Right Action Cluster (Zero-wrap) */}
        <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
          {/* Live Countdown Timer Controls (DRAWING phase) */}
          {phase === 'DRAWING' && round && (
            <div className="flex items-center gap-1 shrink-0">
              {(remainingSec !== null || round.pausedRemainingMs != null) && (
                <span
                  className={`px-2.5 py-1 rounded-xl text-xs font-black tabular-nums border flex items-center gap-1 whitespace-nowrap ${
                    round.pausedRemainingMs != null
                      ? 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      : (remainingSec ?? 0) <= 3
                      ? 'bg-rose-600 border-rose-500 text-white animate-pulse shadow'
                      : (remainingSec ?? 0) <= 5
                      ? 'bg-amber-400 border-amber-500 text-slate-950 shadow'
                      : 'bg-emerald-100 dark:bg-emerald-950 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
                  }`}
                >
                  <Timer className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {round.pausedRemainingMs != null
                      ? `${Math.ceil(round.pausedRemainingMs / 1000)}s`
                      : `0:${String(remainingSec ?? 0).padStart(2, '0')}`}
                  </span>
                </span>
              )}
              {(round.endsAt != null || round.pausedRemainingMs != null) && (
                <button
                  type="button"
                  onClick={togglePauseTimer}
                  className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer shrink-0"
                  title={round.pausedRemainingMs != null ? 'Resume timer' : 'Pause timer'}
                >
                  {round.pausedRemainingMs != null ? (
                    <Play className="w-3.5 h-3.5" />
                  ) : (
                    <Pause className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => extendTimer(10)}
                className="px-2 py-1 rounded-xl bg-amber-100 dark:bg-amber-950/70 hover:bg-amber-200 dark:hover:bg-amber-900 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700 text-[11px] font-black cursor-pointer shrink-0 whitespace-nowrap"
                title="Add 10 seconds to timer"
              >
                +10s
              </button>
            </div>
          )}

          {/* Auto vs Sensei Live Switch */}
          <div className="grid grid-cols-2 rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700">
            <button
              onClick={() => startRound(round?.roundIndex ?? 0, { mode: 'AUTO' })}
              className={`px-2 py-1 rounded-lg text-xs font-black transition whitespace-nowrap cursor-pointer ${
                round?.mode === 'AUTO'
                  ? 'bg-indigo-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Auto
            </button>
            <button
              onClick={() => startRound(round?.roundIndex ?? 0, { mode: 'SENSEI_LIVE' })}
              className={`px-2 py-1 rounded-lg text-xs font-black transition whitespace-nowrap flex items-center gap-1 cursor-pointer ${
                round?.mode === 'SENSEI_LIVE'
                  ? 'bg-rose-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Mic className="w-3 h-3" />
              <span>Sensei</span>
            </button>
          </div>

          {/* Difficulty pills (Auto mode) */}
          {round?.mode === 'AUTO' && (
            <div className="hidden xl:grid grid-cols-3 rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700">
              {(['EASY', 'MEDIUM', 'HARD'] as TownDifficulty[]).map((diff) => (
                <button
                  key={diff}
                  onClick={() => startRound(round.roundIndex, { difficulty: diff })}
                  className={`px-2 py-1 rounded-lg text-[11px] font-black transition whitespace-nowrap cursor-pointer ${
                    settings.difficulty === diff
                      ? 'bg-sky-600 text-white shadow'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {diff === 'EASY' ? 'Easy' : diff === 'MEDIUM' ? 'Med' : 'Hard'}
                </button>
              ))}
            </div>
          )}

          {/* 1-Click Live Map Style Switcher (Textbook Board <-> Illustrated Map) */}
          <button
            type="button"
            onClick={handleToggleMapTheme}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-black border flex items-center gap-1 transition whitespace-nowrap cursor-pointer ${
              activeMapTheme === 'ILLUSTRATED_MAP'
                ? 'bg-emerald-100 dark:bg-emerald-950 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
                : 'bg-sky-50 dark:bg-sky-950/60 border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-200'
            }`}
            title="Switch between Textbook Board & Illustrated Map live"
          >
            <MapIcon className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {activeMapTheme === 'ILLUSTRATED_MAP'
                ? lang === 'ja'
                  ? 'イラスト'
                  : 'Illustrated'
                : lang === 'ja'
                ? '教科書'
                : 'Board'}
            </span>
          </button>

          {/* Hide / Show Text (Listening-Only) */}
          {round?.mode === 'AUTO' && (
            <button
              onClick={() =>
                updateSketchSettings({ hideDirectionsText: !settings.hideDirectionsText })
              }
              className={`px-2 py-1.5 rounded-xl text-xs font-black border flex items-center gap-1 transition whitespace-nowrap cursor-pointer ${
                settings.hideDirectionsText
                  ? 'bg-indigo-600 border-indigo-500 text-white shadow'
                  : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
              title="Toggle Listening-Only (hides text on TV & iPads)"
            >
              <Headphones className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {settings.hideDirectionsText
                  ? lang === 'ja'
                    ? '音声'
                    : 'Audio'
                  : lang === 'ja'
                  ? '文字'
                  : 'Text'}
              </span>
            </button>
          )}

          {/* L/R Cues Toggle */}
          <button
            onClick={() => setShowLRCues((v) => !v)}
            className={`px-2 py-1.5 rounded-xl text-xs font-black border transition whitespace-nowrap cursor-pointer ${
              showLRCues
                ? 'bg-sky-100 dark:bg-sky-950 border-sky-300 dark:border-sky-700 text-sky-700 dark:text-sky-300'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
            }`}
            title="Show L / R cues around green start flag"
          >
            L/R
          </button>

          {/* Randomize Town Map */}
          <button
            onClick={() => startRound(round?.roundIndex ?? 0, { newMap: true })}
            className="px-2.5 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-950/70 hover:bg-amber-200 dark:hover:bg-amber-900 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 text-xs font-black flex items-center gap-1 transition whitespace-nowrap cursor-pointer"
            title="Generate a brand-new random town grid"
          >
            <Dices className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{lang === 'ja' ? '新マップ' : 'New Map'}</span>
          </button>

          {/* Settings Modal Button */}
          <button
            type="button"
            onClick={() => setIsSettingsOpen(true)}
            className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition cursor-pointer"
            title="Map Sketch Settings"
            aria-label="Settings"
          >
            <Settings className="w-4 h-4" />
          </button>

          {/* Exit */}
          <button
            onClick={handleCancel}
            className="px-2.5 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-rose-100 dark:hover:bg-rose-950 hover:text-rose-600 text-xs font-black flex items-center gap-1 transition whitespace-nowrap cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{lang === 'ja' ? '終了' : 'Exit'}</span>
          </button>
        </div>
      </header>

      {/* Main 16:9 Overlay-First Stage */}
      <main className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5 p-2.5 overflow-hidden">
        {/* LEFT/FULL STAGE: Edge-to-Edge Rectangular Map + Floating Frosted Docks */}
        <section
          className={`${
            isSidebarCollapsed ? 'lg:col-span-12' : 'lg:col-span-9'
          } min-h-0 relative rounded-3xl border-2 border-slate-300 dark:border-slate-700 shadow-xl overflow-hidden bg-emerald-50 dark:bg-slate-900 transition-all`}
        >
          <SketchTownMap
            layout={layout}
            theme={activeMapTheme}
            startBuildingId={round?.startBuildingId}
            revealedTargetId={
              isReveal && showOfficialRoute ? round?.revealedTarget?.id : undefined
            }
            optimalPath={
              isReveal && showOfficialRoute ? round?.revealedTarget?.optimalPath : undefined
            }
            highlightBuildingId={
              buildingFilterId && buildingFilterId !== '__NONE__' ? buildingFilterId : undefined
            }
            startFlag={
              round
                ? {
                    x: round.flagPos[0],
                    z: round.flagPos[1],
                    heading: round.flagHeading,
                    showLeftRightCues: showLRCues,
                  }
                : null
            }
            sketchOverlays={sketchOverlays}
            buildingBadges={buildingBadges}
            replayConfig={replayConfig}
            onBuildingClick={handleMapBuildingClick}
            showJapanese={settings.showJapaneseHints}
          />

          {/* Top-Left Floating Status & Panel Collapse Cluster */}
          <div className="absolute top-3 left-3 z-20 flex items-center gap-2 flex-wrap pointer-events-none">
            {isReplay ? (
              <>
                <div className="px-3.5 py-1.5 rounded-full bg-indigo-600/95 text-white text-xs font-black shadow-lg backdrop-blur flex items-center gap-2 border border-indigo-300/60">
                  <Film className="w-4 h-4 animate-pulse" />
                  <span className="tabular-nums">
                    {lang === 'ja'
                      ? `みんなのリプレイ中 • ${formatShortClock(replayProgress * replaySpanMs)} / ${formatShortClock(replaySpanMs)}`
                      : `Instant Replay • ${formatShortClock(replayProgress * replaySpanMs)} / ${formatShortClock(replaySpanMs)}`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReplayPlaying(false);
                    setReplayProgress(1);
                    revealRound();
                  }}
                  className="pointer-events-auto px-3 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black shadow-lg flex items-center gap-1 cursor-pointer transition"
                >
                  <span>{lang === 'ja' ? '答えを見る' : 'Skip to Answer'}</span>
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
              </>
            ) : isReveal ? (
              <div className="px-3.5 py-1.5 rounded-full bg-slate-900/90 text-white text-xs font-black shadow-lg backdrop-blur flex items-center gap-2">
                <Layers className="w-4 h-4 text-emerald-400" />
                <span>
                  {lang === 'ja'
                    ? `${sketchOverlays.length}人のルートを表示中`
                    : `Showing ${sketchOverlays.length} overlaid ${
                        sketchOverlays.length === 1 ? 'route' : 'routes'
                      }`}
                </span>
              </div>
            ) : (
              <div className="px-3.5 py-1.5 rounded-full bg-slate-900/90 text-white text-xs font-black shadow-lg backdrop-blur flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>
                  {round?.mode === 'SENSEI_LIVE'
                    ? senseiClickTool === 'START'
                      ? lang === 'ja'
                        ? '建物をクリックしてスタート旗を移動'
                        : 'Click any building to move Green Flag'
                      : lang === 'ja'
                      ? '建物をクリックして秘密の正解を設定'
                      : 'Click any building to set secret answer'
                    : lang === 'ja'
                    ? '生徒がiPadで描画中（非表示）'
                    : 'Students drawing privately on iPads'}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={() => setIsSidebarCollapsed((v) => !v)}
              className="pointer-events-auto hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/92 dark:bg-slate-900/92 hover:bg-white text-slate-800 dark:text-slate-100 border border-slate-300/80 dark:border-slate-700 text-xs font-black shadow-lg backdrop-blur cursor-pointer transition"
              title={isSidebarCollapsed ? 'Show sidebar panel' : 'Expand map full screen'}
            >
              {isSidebarCollapsed ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5 text-indigo-500" />
                  <span>{lang === 'ja' ? 'パネル表示' : 'Show Panel'}</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5 text-indigo-500" />
                  <span>{lang === 'ja' ? '地図を最大化' : 'Expand Map'}</span>
                </>
              )}
            </button>

            {isPickingRevealTarget && (
              <div className="px-3 py-1.5 rounded-full bg-rose-600 text-white text-xs font-black shadow-lg animate-pulse">
                {lang === 'ja'
                  ? '正解の建物をクリックしてください！'
                  : 'Click the correct building on the map!'}
              </div>
            )}
          </div>

          {/* Active Spotlight Banner (Anchored cleanly under top-left pill so bottom dock never collides) */}
          {isReveal && spotlightPlayerId && (() => {
            const spot = roundSubmissions.find((s) => s.playerId === spotlightPlayerId);
            if (!spot) return null;
            const picked = spot.selectedBuildingId
              ? buildingById.get(spot.selectedBuildingId)
              : null;
            const isSpotCorrect = Boolean(
              officialTargetId && spot.selectedBuildingId === officialTargetId
            );
            return (
              <div className="absolute top-14 left-3 z-20 px-4 py-2 rounded-2xl bg-slate-950/92 text-white border border-white/20 shadow-2xl backdrop-blur flex items-center gap-3 max-w-sm">
                <span
                  className="w-4 h-4 rounded-full border-2 border-white shrink-0"
                  style={{ backgroundColor: spot.avatarColor }}
                />
                <div className="min-w-0 flex-1">
                  <p className="font-black text-sm truncate">
                    {spot.attendanceNumber != null ? `#${spot.attendanceNumber} ` : ''}
                    {spot.nickname}
                  </p>
                  <p className="text-xs font-bold text-slate-300 truncate">
                    {picked ? picked.nameEn : lang === 'ja' ? '建物未選択' : 'No building tapped'}
                    {officialTargetId && (isSpotCorrect ? ' • ✓ Correct' : ' • ✗ Wrong')}
                  </p>
                </div>
                <button
                  onClick={() => setSpotlightPlayerId(null)}
                  className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 transition pointer-events-auto cursor-pointer"
                  title="Clear spotlight"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            );
          })()}

          {/* Floating Frosted-Glass Overlay Reveal Controls Dock */}
          {isReveal && (
            <div className="absolute bottom-3 inset-x-0 mx-auto w-fit max-w-[96%] z-20 pointer-events-auto">
              {isRevealDockCollapsed ? (
                <button
                  type="button"
                  onClick={() => setIsRevealDockCollapsed(false)}
                  className="px-3.5 py-1.5 rounded-full bg-white/92 dark:bg-slate-900/92 backdrop-blur-md border border-slate-300/80 dark:border-slate-700 shadow-xl text-xs font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <Sliders className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{lang === 'ja' ? '表示設定' : 'Overlay Controls'}</span>
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
              ) : (
                <div className="px-3 py-1.5 rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-300/80 dark:border-slate-700/80 shadow-2xl flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar">
                  <button
                    onClick={() => setShowOfficialRoute((v) => !v)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-black border flex items-center gap-1 transition whitespace-nowrap cursor-pointer ${
                      showOfficialRoute
                        ? 'bg-amber-100 dark:bg-amber-950 border-amber-400 dark:border-amber-700 text-amber-900 dark:text-amber-200'
                        : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{lang === 'ja' ? '正解ルート' : 'Answer Route'}</span>
                  </button>
                  <button
                    onClick={() => setShowVoteBadges((v) => !v)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-black border flex items-center gap-1 transition whitespace-nowrap cursor-pointer ${
                      showVoteBadges
                        ? 'bg-sky-100 dark:bg-sky-950 border-sky-400 dark:border-sky-700 text-sky-900 dark:text-sky-200'
                        : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>{lang === 'ja' ? '人数バッジ' : 'Counts'}</span>
                  </button>
                  <button
                    onClick={() => setShowSeatTags((v) => !v)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-black border flex items-center gap-1 transition whitespace-nowrap cursor-pointer ${
                      showSeatTags
                        ? 'bg-emerald-100 dark:bg-emerald-950 border-emerald-400 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200'
                        : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>{lang === 'ja' ? '出席番号' : 'Seat #'}</span>
                  </button>
                  {officialTargetId && (
                    <button
                      onClick={() =>
                        setOverlayColorMode((m) => (m === 'STUDENT' ? 'ACCURACY' : 'STUDENT'))
                      }
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-black border flex items-center gap-1 transition whitespace-nowrap cursor-pointer ${
                        overlayColorMode === 'ACCURACY'
                          ? 'bg-indigo-600 border-indigo-500 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                      title="Color lines by individual student or Green=Correct / Red=Wrong"
                    >
                      <Palette className="w-3.5 h-3.5" />
                      <span>
                        {overlayColorMode === 'ACCURACY'
                          ? lang === 'ja'
                            ? '正誤カラー'
                            : 'Correct/Wrong'
                          : lang === 'ja'
                          ? '個人カラー'
                          : 'Student Ink'}
                      </span>
                    </button>
                  )}

                  {/* Divider + Instant Replay Scrubber */}
                  <div className="h-5 w-px bg-slate-300 dark:bg-slate-700 shrink-0 mx-0.5" />
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (replayPlaying) {
                          setReplayPlaying(false);
                        } else if (replayProgress >= 0.995) {
                          handleRestartReplay();
                        } else {
                          setReplayPlaying(true);
                          setReplayPlayToken((t) => t + 1);
                        }
                      }}
                      className="p-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white shadow cursor-pointer shrink-0 transition"
                      title={replayPlaying ? 'Pause replay' : 'Play replay'}
                    >
                      {replayPlaying ? (
                        <Pause className="w-3.5 h-3.5" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleRestartReplay}
                      className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer shrink-0 transition"
                      title="Replay from start"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.005}
                      value={replayProgress}
                      onChange={(e) => {
                        setReplayPlaying(false);
                        setReplayProgress(Number(e.target.value));
                      }}
                      className="w-24 sm:w-28 accent-indigo-600 cursor-pointer"
                      aria-label="Replay timeline scrubber"
                    />
                    <span className="text-[11px] font-black tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {formatShortClock(replayProgress * replaySpanMs)}
                    </span>
                  </div>

                  {/* Divider + Opacity Slider */}
                  <div className="h-5 w-px bg-slate-300 dark:bg-slate-700 shrink-0 mx-0.5" />
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[11px] font-black text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {Math.round(overlayOpacity * 100)}%
                    </span>
                    <input
                      type="range"
                      min={0.25}
                      max={1}
                      step={0.05}
                      value={overlayOpacity}
                      onChange={(e) => setOverlayOpacity(Number(e.target.value))}
                      className="w-16 accent-emerald-600 cursor-pointer"
                      aria-label="Overlay opacity"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsRevealDockCollapsed(true)}
                    className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 cursor-pointer shrink-0"
                    title="Hide overlay bar"
                    aria-label="Hide overlay bar"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        {/* RIGHT SIDEBAR (Collapsible 3-col rail): Directions & Progress OR Overlay Control Center */}
        {!isSidebarCollapsed && (
          <aside className="lg:col-span-3 min-h-0 flex flex-col gap-2.5 overflow-hidden">
            {!isReveal ? (
              <>
                {/* 1. DIRECTIONS CARD */}
                <div className="flex-1 min-h-0 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 flex flex-col overflow-hidden shadow-sm">
                  {/* Start Building Header */}
                  {round && (
                    <div className="p-2.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border-2 border-emerald-300 dark:border-emerald-800 flex items-center gap-2.5 mb-2.5 shrink-0">
                      {startSprite ? (
                        <img
                          src={startSprite}
                          alt={round.startNameEn}
                          className="w-12 h-12 object-contain shrink-0 drop-shadow"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-black shrink-0">
                          🚩
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <span className="text-[11px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                          🟢 {lang === 'ja' ? 'スタート地点' : 'START AT'}
                        </span>
                        <h2 className="text-base sm:text-lg font-black text-slate-950 dark:text-white leading-tight truncate">
                          Start at the {round.startNameEn}.
                        </h2>
                        {settings.showJapaneseHints && (
                          <p className="text-[11px] font-bold text-slate-700 dark:text-slate-300 truncate">
                            {round.startNameJa} からスタート！
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {round?.mode === 'SENSEI_LIVE' ? (
                    <div className="flex-1 min-h-0 flex flex-col justify-between gap-2.5 overflow-y-auto">
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-black text-sm">
                          <Mic className="w-4 h-4" />
                          <span>
                            {lang === 'ja'
                              ? '先生ライブ道案内モード'
                              : 'Sensei Live Spoken Directions'}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-slate-600 dark:text-slate-300 leading-relaxed">
                          {lang === 'ja'
                            ? '好きなルートを英語で読み上げましょう！地図上の建物をクリックして、緑のスタート旗や秘密の正解を自由に設定できます。'
                            : 'Read your own custom directions aloud! Click buildings on the map to move the green start flag or set an optional secret answer.'}
                        </p>
                        <div className="grid grid-cols-2 gap-1.5 pt-1">
                          <button
                            onClick={() => setSenseiClickTool('START')}
                            className={`p-2 rounded-xl border-2 text-xs font-black transition cursor-pointer ${
                              senseiClickTool === 'START'
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-800 dark:text-emerald-200'
                                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            🟢 {lang === 'ja' ? 'スタート旗' : 'Start Flag'}
                          </button>
                          <button
                            onClick={() => setSenseiClickTool('TARGET')}
                            className={`p-2 rounded-xl border-2 text-xs font-black transition cursor-pointer ${
                              senseiClickTool === 'TARGET'
                                ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-500 text-rose-800 dark:text-rose-200'
                                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            🎯 {lang === 'ja' ? '秘密の正解' : 'Secret Answer'}
                          </button>
                        </div>
                      </div>

                      <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center justify-between gap-2">
                        <span className="text-slate-600 dark:text-slate-300 shrink-0">
                          {lang === 'ja' ? '秘密の正解:' : 'Answer:'}
                        </span>
                        <span className="font-black text-slate-900 dark:text-white truncate">
                          {secretTargetBuilding
                            ? `${secretTargetBuilding.nameEn}`
                            : lang === 'ja'
                            ? '未設定'
                            : 'None'}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2 mb-2 shrink-0">
                        <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {lang === 'ja' ? '道案内スクリプト' : 'Directions Script'}
                        </span>
                        <div className="flex items-center gap-1">
                          {settings.hideDirectionsText && (
                            <button
                              onClick={() => setSenseiPeekText((v) => !v)}
                              className="px-2 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-black flex items-center gap-1 cursor-pointer"
                            >
                              {senseiPeekText ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                              <span>{senseiPeekText ? 'Hide' : 'Peek'}</span>
                            </button>
                          )}
                          <button
                            onClick={() => handleSpeakDirections(true)}
                            className="px-2.5 py-1 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-1 shadow cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>{lang === 'ja' ? '読み上げ' : 'Read Aloud'}</span>
                          </button>
                        </div>
                      </div>

                      {settings.hideDirectionsText && !senseiPeekText ? (
                        <div className="flex-1 flex flex-col items-center justify-center text-center p-4 gap-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900">
                          <Headphones className="w-9 h-9 text-indigo-500" />
                          <p className="font-black text-sm text-slate-900 dark:text-white">
                            {lang === 'ja' ? 'リスニングモード（文字非表示）' : 'Listening-Only Mode'}
                          </p>
                          <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                            {lang === 'ja'
                              ? '「読み上げ」を押して英語を聞かせましょう！'
                              : 'Press "Read Aloud" to replay audio.'}
                          </p>
                        </div>
                      ) : (
                        <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-0.5">
                          {round?.stepsEn.map((stepEn, idx) => {
                            const isSpoken = activeSpokenStep === idx;
                            return (
                              <div
                                key={idx}
                                className={`p-2.5 rounded-2xl border-2 transition ${
                                  isSpoken
                                    ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-400 dark:border-amber-600 shadow-md'
                                    : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700'
                                }`}
                              >
                                <div className="flex items-start gap-2">
                                  <span
                                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-black shrink-0 mt-0.5 ${
                                      isSpoken
                                        ? 'bg-amber-500 text-slate-950'
                                        : 'bg-indigo-600 text-white'
                                    }`}
                                  >
                                    {idx + 1}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <p className="text-sm font-black leading-snug text-slate-950 dark:text-white">
                                      {stepEn}
                                    </p>
                                    {settings.showJapaneseHints && round.stepsJa[idx] && (
                                      <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300 mt-0.5">
                                        {round.stepsJa[idx]}
                                      </p>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* 2. LIVE COMPLETION TRACKER + REVEAL BUTTON */}
                <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5 shrink-0 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-black text-sm">
                      <Users className="w-4 h-4 text-emerald-500" />
                      <span>{lang === 'ja' ? '提出状況' : 'Completed'}</span>
                    </div>
                    <span className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                      {doneCount} / {totalCount}
                    </span>
                  </div>

                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-300"
                      style={{ width: `${donePct}%` }}
                    />
                  </div>

                  {connectedPlayers.length > 0 && (
                    <div className="flex flex-wrap gap-1 max-h-16 overflow-y-auto">
                      {connectedPlayers.map((p) => (
                        <span
                          key={p.playerId}
                          className={`px-1.5 py-0.5 rounded-lg text-[11px] font-black border transition ${
                            p.submitted
                              ? 'bg-emerald-500 border-emerald-600 text-white shadow-sm'
                              : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                          }`}
                          title={p.nickname}
                        >
                          {p.attendanceNumber != null
                            ? String(p.attendanceNumber).padStart(2, '0')
                            : p.nickname.slice(0, 4)}
                          {p.submitted ? ' ✓' : ''}
                        </span>
                      ))}
                    </div>
                  )}

                  {isReplay ? (
                    <button
                      onClick={() => {
                        setReplayPlaying(false);
                        setReplayProgress(1);
                        revealRound();
                      }}
                      className="w-full py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm shadow-lg flex items-center justify-center gap-2 active:scale-[0.99] transition cursor-pointer"
                    >
                      <span>{lang === 'ja' ? '答えを見る' : 'Skip to Answer'}</span>
                      <SkipForward className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      onClick={triggerRevealFlow}
                      className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-sm shadow-lg flex items-center justify-center gap-2 active:scale-[0.99] transition cursor-pointer"
                    >
                      <Layers className="w-4 h-4" />
                      <span>
                        {lang === 'ja'
                          ? `重ねて表示 (${doneCount})`
                          : `Reveal All Overlays (${doneCount})`}
                      </span>
                    </button>
                  )}
                </div>
              </>
            ) : (
              /* REVEAL MODE: SUBMISSION OVERLAY CONTROL CENTER */
              <div className="flex-1 min-h-0 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 flex flex-col gap-2 overflow-hidden shadow-sm">
                {/* Official Answer Header */}
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800 shrink-0">
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
                      {officialTargetId
                        ? lang === 'ja'
                          ? '正解の建物'
                          : 'OFFICIAL ANSWER'
                        : lang === 'ja'
                        ? '提出オーバーレイ'
                        : 'SUBMISSIONS'}
                    </div>
                    <h2 className="font-black text-base truncate text-slate-950 dark:text-white">
                      {round?.revealedTarget
                        ? `${round.revealedTarget.nameEn}`
                        : lang === 'ja'
                        ? `${roundSubmissions.length}件のルート`
                        : `${roundSubmissions.length} Submissions`}
                    </h2>
                  </div>

                  {round?.mode === 'SENSEI_LIVE' && (
                    <button
                      onClick={() => setIsPickingRevealTarget((v) => !v)}
                      className={`px-2 py-1 rounded-xl text-xs font-black border shrink-0 transition cursor-pointer ${
                        isPickingRevealTarget
                          ? 'bg-rose-600 border-rose-500 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      🎯 {lang === 'ja' ? '正解設定' : 'Answer'}
                    </button>
                  )}
                </div>

                {/* Destination Breakdown Chips */}
                {destinationCounts.length > 0 && (
                  <div className="flex flex-wrap gap-1 shrink-0 max-h-20 overflow-y-auto">
                    <button
                      onClick={() => {
                        setBuildingFilterId(null);
                        setSpotlightPlayerId(null);
                      }}
                      className={`px-2 py-1 rounded-xl text-[11px] font-black border transition cursor-pointer ${
                        buildingFilterId === null
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 border-slate-900 dark:border-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {lang === 'ja' ? 'すべて' : 'All'} ({roundSubmissions.length})
                    </button>
                    {destinationCounts.map((item) => (
                      <button
                        key={item.id}
                        onClick={() => {
                          setBuildingFilterId((prev) => (prev === item.id ? null : item.id));
                          setSpotlightPlayerId(null);
                        }}
                        className={`px-2 py-1 rounded-xl text-[11px] font-black border transition flex items-center gap-1 cursor-pointer ${
                          buildingFilterId === item.id
                            ? 'bg-blue-600 text-white border-blue-500 shadow'
                            : item.isCorrect
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {item.isCorrect && <span>✓</span>}
                        <span className="truncate max-w-[170px]">
                          {item.building ? item.building.nameEn : lang === 'ja' ? '未選択' : 'Unpicked'}
                        </span>
                        <span className="opacity-75">({item.count})</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Accuracy Filter + Sort Controls */}
                <div className="flex items-center justify-between gap-1.5 shrink-0 flex-wrap">
                  {officialTargetId ? (
                    <div className="grid grid-cols-3 rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700">
                      <button
                        onClick={() => setFilterMode('ALL')}
                        className={`px-2 py-1 rounded-lg text-[11px] font-black transition cursor-pointer ${
                          filterMode === 'ALL'
                            ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        All
                      </button>
                      <button
                        onClick={() => setFilterMode('CORRECT')}
                        className={`px-2 py-1 rounded-lg text-[11px] font-black transition cursor-pointer ${
                          filterMode === 'CORRECT'
                            ? 'bg-emerald-600 text-white'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        ✓ {correctCount}
                      </button>
                      <button
                        onClick={() => setFilterMode('WRONG')}
                        className={`px-2 py-1 rounded-lg text-[11px] font-black transition cursor-pointer ${
                          filterMode === 'WRONG'
                            ? 'bg-rose-600 text-white'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        ✗ {wrongCount}
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs font-black text-slate-500 dark:text-slate-400">
                      {lang === 'ja' ? '並び替え:' : 'Sort:'}
                    </span>
                  )}

                  <select
                    value={sortMode}
                    onChange={(e) => setSortMode(e.target.value as SubmissionSort)}
                    className="px-2 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-black text-slate-800 dark:text-slate-100"
                  >
                    <option value="SEAT">{lang === 'ja' ? '出席番号順' : 'Sort: Seat #'}</option>
                    <option value="FASTEST">{lang === 'ja' ? '提出が早い順' : 'Sort: Fastest'}</option>
                    {officialTargetId && (
                      <option value="CORRECT_FIRST">
                        {lang === 'ja' ? '正解を上に' : 'Sort: Correct First'}
                      </option>
                    )}
                    <option value="BUILDING">{lang === 'ja' ? '選んだ建物順' : 'Sort: Building'}</option>
                  </select>
                </div>

                {/* Bulk Show/Hide & Step-Through Spotlight Controls */}
                <div className="flex items-center justify-between gap-1 shrink-0">
                  <div className="flex items-center gap-1">
                    <button
                      onClick={handleShowAllFiltered}
                      className="px-2 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-black flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3 h-3 text-emerald-500" />
                      <span>{lang === 'ja' ? '全表示' : 'Show All'}</span>
                    </button>
                    <button
                      onClick={handleHideAllFiltered}
                      className="px-2 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-black flex items-center gap-1 cursor-pointer"
                    >
                      <EyeOff className="w-3 h-3 text-slate-500" />
                      <span>{lang === 'ja' ? '全非表示' : 'Hide All'}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-0.5">
                    <button
                      onClick={() => handleStepSpotlight(-1)}
                      className="p-1 rounded-xl bg-indigo-100 dark:bg-indigo-950 hover:bg-indigo-200 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 cursor-pointer"
                      title="Spotlight previous student"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="text-[11px] font-black text-indigo-600 dark:text-indigo-300 px-1">
                      {lang === 'ja' ? '注目' : 'Focus'}
                    </span>
                    <button
                      onClick={() => handleStepSpotlight(1)}
                      className="p-1 rounded-xl bg-indigo-100 dark:bg-indigo-950 hover:bg-indigo-200 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 cursor-pointer"
                      title="Spotlight next student"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Scrollable Individual Submission Rows */}
                <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-0.5">
                  {filteredSortedSubmissions.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center p-4 text-slate-400">
                      <p className="text-xs font-black">
                        {lang === 'ja' ? '該当する提出がありません' : 'No matching submissions'}
                      </p>
                    </div>
                  ) : (
                    filteredSortedSubmissions.map((sub) => {
                      const isHidden = hiddenPlayerIds.has(sub.playerId);
                      const isSpot = spotlightPlayerId === sub.playerId;
                      const picked = sub.selectedBuildingId
                        ? buildingById.get(sub.selectedBuildingId)
                        : null;
                      const isSubCorrect = Boolean(
                        officialTargetId && sub.selectedBuildingId === officialTargetId
                      );
                      const elapsedSec =
                        round && sub.submittedAt >= round.startedAt
                          ? ((sub.submittedAt - round.startedAt) / 1000).toFixed(1)
                          : null;

                      return (
                        <div
                          key={sub.playerId}
                          onClick={() => {
                            if (isHidden) toggleStudentVisibility(sub.playerId);
                            setSpotlightPlayerId((prev) =>
                              prev === sub.playerId ? null : sub.playerId
                            );
                          }}
                          className={`px-2 py-1.5 rounded-xl border-2 cursor-pointer transition flex items-center gap-2 ${
                            isSpot
                              ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-500 shadow-sm'
                              : isHidden
                              ? 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 opacity-55'
                              : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:border-sky-400'
                          }`}
                        >
                          <span
                            className="w-3 h-3 rounded-full border border-white shadow shrink-0"
                            style={{ backgroundColor: sub.avatarColor }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1">
                              {sub.attendanceNumber != null && (
                                <span className="text-[10px] font-black text-slate-500 dark:text-slate-400">
                                  #{String(sub.attendanceNumber).padStart(2, '0')}
                                </span>
                              )}
                              <span className="font-black text-xs truncate text-slate-900 dark:text-white">
                                {sub.nickname}
                              </span>
                              {elapsedSec && (
                                <span className="text-[10px] font-bold text-slate-400 shrink-0">
                                  {elapsedSec}s
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1 text-[11px] font-bold truncate">
                              {officialTargetId &&
                                (isSubCorrect ? (
                                  <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                                ) : (
                                  <XCircle className="w-3 h-3 text-rose-500 shrink-0" />
                                ))}
                              <span
                                className={`truncate ${
                                  officialTargetId
                                    ? isSubCorrect
                                      ? 'text-emerald-700 dark:text-emerald-300'
                                      : 'text-rose-600 dark:text-rose-400'
                                    : 'text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {picked ? picked.nameEn : lang === 'ja' ? '未選択' : 'No building'}
                              </span>
                            </div>
                          </div>

                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleStudentVisibility(sub.playerId);
                              if (!isHidden && spotlightPlayerId === sub.playerId) {
                                setSpotlightPlayerId(null);
                              }
                            }}
                            className={`p-1 rounded-lg transition shrink-0 cursor-pointer ${
                              isHidden
                                ? 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                                : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                            }`}
                            title={isHidden ? 'Show this drawing' : 'Hide this drawing'}
                          >
                            {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Bottom Round Controls */}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={reopenDrawing}
                    className="px-2.5 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 font-black text-xs flex items-center gap-1 shrink-0 cursor-pointer"
                    title="Return to drawing phase"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{lang === 'ja' ? '描き直す' : 'Reopen'}</span>
                  </button>
                  <button
                    onClick={() => startRound((round?.roundIndex ?? 0) + 1)}
                    className="flex-1 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-500 hover:to-sky-500 text-white font-black text-xs sm:text-sm shadow flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <span>{lang === 'ja' ? '次の道案内へ' : 'Next Directions'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </aside>
        )}
      </main>

      {/* In-Game / Lobby Settings Modal */}
      <TownMapSketchSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onChange={handleModalSettingsChange}
        isInLobby={false}
        lang={lang}
      />
    </div>
  );
};
