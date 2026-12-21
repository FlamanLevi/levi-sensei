import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Compass,
  Droplets,
  Edit3,
  Headphones,
  LogOut,
  MapPin,
  Mic,
  Pencil,
  Route,
  Send,
  Timer,
  Trash2,
  Tv,
  Undo2,
  XCircle,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { getServerTime } from '@/services/rtdbSafe';
import { soundEffects } from '@/services/soundEffects';
import { SketchTownMap, type Town2DSketchOverlay } from './SketchTownMap';
import { getBuildingSpriteUrl } from './buildingSprites';
import { useTownSketchRoom } from './multiplayer/useTownSketchRoom';
import type { SketchGridBuilding } from './multiplayer/sketchGridGenerator';
import {
  computeStrokesTotalLength,
  getInkBudgetForLayout,
  MAX_FREEHAND_STROKES,
  ROUTE_PEN_WIDTH,
} from './multiplayer/sketchRoadTrace';
import { appendTimelineSample } from './multiplayer/sketchReplay';
import type { SketchDrawMode, SketchMapTheme, TownSketchStroke } from './multiplayer/types';

interface TownMapSketchStudentProps {
  roomCode: string;
  playerId: string;
  nickname: string;
  onExit: () => void;
}

const INK_COLORS = [
  { id: 'red', hex: '#ef4444', label: 'Red' },
  { id: 'blue', hex: '#2563eb', label: 'Blue' },
  { id: 'emerald', hex: '#059669', label: 'Green' },
  { id: 'purple', hex: '#9333ea', label: 'Purple' },
  { id: 'orange', hex: '#ea580c', label: 'Orange' },
];

export const TownMapSketchStudent: React.FC<TownMapSketchStudentProps> = ({
  roomCode,
  playerId,
  nickname,
  onExit,
}) => {
  const { language: lang } = useLanguage();
  const {
    room,
    townState,
    submissions,
    layout,
    submitSketch,
    unsubmitSketch,
  } = useTownSketchRoom({
    role: 'STUDENT',
    roomCode,
    playerId,
    nickname,
  });

  const [strokes, setStrokes] = useState<TownSketchStroke[]>([]);
  const [undoStack, setUndoStack] = useState<TownSketchStroke[][]>([]);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);
  const [toolMode, setToolMode] = useState<'DRAW' | 'PICK'>('DRAW');
  const [penColor, setPenColor] = useState<string>(INK_COLORS[0].hex);
  const [checkedSteps, setCheckedSteps] = useState<Set<number>>(new Set());
  const [showLRCues, setShowLRCues] = useState<boolean>(true);
  const [isDockCollapsed, setIsDockCollapsed] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [nudgeReason, setNudgeReason] = useState<'INK' | 'STROKES' | 'START_AT_FLAG' | null>(null);
  const [remainingSec, setRemainingSec] = useState<number | null>(null);

  const nudgeTimerRef = useRef<number | null>(null);
  const timelineRef = useRef<number[]>([]);
  const strokesRef = useRef<TownSketchStroke[]>([]);
  strokesRef.current = strokes;
  const selectedBuildingIdRef = useRef<string | null>(null);
  selectedBuildingIdRef.current = selectedBuildingId;
  const autoSubmittedRoundRef = useRef<string>('');

  // Enforce quiet classroom mode on student iPads
  useEffect(() => {
    soundEffects.setQuietClassroomMode(true);
    return () => {
      soundEffects.setQuietClassroomMode(false);
      if (nudgeTimerRef.current !== null) window.clearTimeout(nudgeTimerRef.current);
    };
  }, []);

  const round = townState?.sketchRound;
  const phase = townState?.sketchPhase ?? 'DRAWING';
  const activeDrawMode: SketchDrawMode = townState?.sketchSettings?.drawMode ?? 'ROAD_TRACE';
  const mySubmission = submissions[playerId];
  const isSubmitted = Boolean(mySubmission && round && mySubmission.roundIndex === round.roundIndex);
  const isReplay = phase === 'REPLAY';
  const isReveal = phase === 'REVEAL';
  const isLocked = isSubmitted || isReplay || isReveal;

  const isSubmittedRef = useRef<boolean>(false);
  isSubmittedRef.current = isSubmitted;
  const roundStartedAtRef = useRef<number>(0);
  roundStartedAtRef.current = round?.startedAt ?? 0;

  // Reset local canvas & replay timeline whenever a new round, map, or draw mode changes
  useEffect(() => {
    setStrokes([]);
    setUndoStack([]);
    setSelectedBuildingId(null);
    setCheckedSteps(new Set());
    setToolMode('DRAW');
    setNudgeReason(null);
    timelineRef.current = [];
    autoSubmittedRoundRef.current = '';
  }, [
    round?.roundIndex,
    round?.startedAt,
    townState?.townSeed,
    townState?.sketchSettings?.blockSize,
    activeDrawMode,
  ]);

  const recordTimelineSample = useCallback((liveCumLen: number, force = false) => {
    const startedAt = roundStartedAtRef.current;
    if (!startedAt) return;
    const elapsed = Math.max(0, getServerTime() - startedAt);
    timelineRef.current = appendTimelineSample(timelineRef.current, elapsed, liveCumLen, 140, force);
  }, []);

  // Countdown timer synced to server clock + auto-submit when time expires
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
      const remMs = round.endsAt! - getServerTime();
      setRemainingSec(Math.max(0, Math.ceil(remMs / 1000)));
      if (
        remMs <= 0 &&
        !isSubmittedRef.current &&
        autoSubmittedRoundRef.current !== roundKey
      ) {
        autoSubmittedRoundRef.current = roundKey;
        const curStrokes = strokesRef.current;
        const curBuilding = selectedBuildingIdRef.current;
        if (curStrokes.length > 0 || curBuilding) {
          const finalLen = computeStrokesTotalLength(curStrokes);
          const elapsed = Math.max(0, getServerTime() - round.startedAt);
          const finalTimeline = appendTimelineSample(
            timelineRef.current,
            elapsed,
            finalLen,
            0,
            true
          );
          timelineRef.current = finalTimeline;
          submitSketch(curStrokes, curBuilding, finalTimeline).catch(() => {});
        }
      }
    };
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [phase, round?.roundIndex, round?.startedAt, round?.endsAt, round?.pausedRemainingMs, submitSketch]);

  // Confetti celebration on Reveal if student picked the exact destination building!
  const celebratedRoundRef = useRef<string>('');
  useEffect(() => {
    if (!isReveal || !round?.revealedTarget || !selectedBuildingId) return;
    const key = `${round.roundIndex}-${round.startedAt}-${round.revealedTarget.id}`;
    if (celebratedRoundRef.current === key) return;
    if (selectedBuildingId === round.revealedTarget.id) {
      celebratedRoundRef.current = key;
      confetti({ particleCount: 55, spread: 65, origin: { y: 0.7 } });
    }
  }, [isReveal, round?.roundIndex, round?.startedAt, round?.revealedTarget, selectedBuildingId]);

  const selectedBuilding = useMemo(
    () => layout?.buildings.find((b) => b.id === selectedBuildingId) ?? null,
    [layout, selectedBuildingId]
  );

  const handleInkLimitReached = useCallback((reason: 'INK' | 'STROKES' | 'START_AT_FLAG') => {
    setNudgeReason(reason);
    if (nudgeTimerRef.current !== null) window.clearTimeout(nudgeTimerRef.current);
    nudgeTimerRef.current = window.setTimeout(() => {
      setNudgeReason(null);
      nudgeTimerRef.current = null;
    }, 2400);
  }, []);

  const handleStrokeComplete = useCallback(
    (stroke: TownSketchStroke) => {
      const next = [...strokes, { ...stroke, color: penColor, width: ROUTE_PEN_WIDTH }];
      setUndoStack((hist) => [...hist.slice(-19), strokes]);
      setStrokes(next);
      recordTimelineSample(computeStrokesTotalLength(next), true);
    },
    [strokes, penColor, recordTimelineSample]
  );

  const handleReplaceStrokes = useCallback(
    (nextStrokes: TownSketchStroke[]) => {
      const next = nextStrokes.map((s) => ({ ...s, color: penColor, width: ROUTE_PEN_WIDTH }));
      setUndoStack((hist) => [...hist.slice(-19), strokes]);
      setStrokes(next);
      recordTimelineSample(computeStrokesTotalLength(next), true);
    },
    [strokes, penColor, recordTimelineSample]
  );

  const handleSelectColor = useCallback((hex: string) => {
    setPenColor(hex);
    setToolMode('DRAW');
    // Whole-route single color: recolor existing strokes uniformly
    setStrokes((prev) => prev.map((s) => ({ ...s, color: hex, width: ROUTE_PEN_WIDTH })));
  }, []);

  const handleBuildingTap = useCallback(
    (b: SketchGridBuilding) => {
      if (isLocked) return;
      setSelectedBuildingId((prev) => (prev === b.id ? null : b.id));
    },
    [isLocked]
  );

  const handleUndo = () => {
    if (undoStack.length > 0) {
      const previous = undoStack[undoStack.length - 1];
      setUndoStack(undoStack.slice(0, -1));
      setStrokes(previous);
      recordTimelineSample(computeStrokesTotalLength(previous), true);
    } else {
      const next = strokes.slice(0, -1);
      setStrokes(next);
      recordTimelineSample(computeStrokesTotalLength(next), true);
    }
    setNudgeReason(null);
  };

  const handleClear = () => {
    if (strokes.length > 0) {
      setUndoStack((hist) => [...hist.slice(-19), strokes]);
    }
    setStrokes([]);
    recordTimelineSample(0, true);
    setNudgeReason(null);
  };

  const handleSubmit = async () => {
    if (isSubmitting || isReplay || isReveal || (!strokes.length && !selectedBuildingId)) return;
    setIsSubmitting(true);
    try {
      const finalLen = computeStrokesTotalLength(strokes);
      const elapsed = round?.startedAt ? Math.max(0, getServerTime() - round.startedAt) : 0;
      const finalTimeline = appendTimelineSample(timelineRef.current, elapsed, finalLen, 0, true);
      timelineRef.current = finalTimeline;
      await submitSketch(strokes, selectedBuildingId, finalTimeline);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = async () => {
    if (isReplay || isReveal) return;
    await unsubmitSketch();
  };

  const toggleStep = (idx: number) => {
    setCheckedSteps((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const maxInkLength = useMemo(() => (layout ? getInkBudgetForLayout(layout) : 800), [layout]);
  const usedInkLength = useMemo(() => computeStrokesTotalLength(strokes), [strokes]);
  const remainingPct = Math.max(
    0,
    Math.min(100, Math.round(((maxInkLength - usedInkLength) / maxInkLength) * 100))
  );

  // Render student's own strokes continuously in one crisp uniform color
  const ownOverlays: Town2DSketchOverlay[] = useMemo(() => {
    const activeStrokes = isSubmitted && mySubmission ? mySubmission.strokes : strokes;
    if (!activeStrokes || activeStrokes.length === 0) return [];
    return [
      {
        id: playerId,
        color: isSubmitted ? activeStrokes[0]?.color || penColor : penColor,
        strokes: activeStrokes,
        opacity: isSubmitted || isReveal ? 0.95 : 0.96,
        strokeScale: isSubmitted || isReveal ? 1.15 : 1.05,
        isSpotlight: isSubmitted || isReveal,
        useStrokeColors: false,
      },
    ];
  }, [isSubmitted, isReveal, mySubmission, strokes, playerId, penColor]);

  if (!layout || !round || room?.status === 'CLOSED') {
    return (
      <div className="h-[100dvh] w-full flex flex-col items-center justify-center bg-slate-950 text-white gap-4 p-6">
        <Compass className="w-12 h-12 text-emerald-400 animate-spin" />
        <p className="text-lg font-black">
          {room?.status === 'CLOSED'
            ? lang === 'ja'
              ? 'ルームが終了しました'
              : 'Session ended'
            : lang === 'ja'
            ? 'マップを読み込み中…'
            : 'Loading Town Map…'}
        </p>
        <button
          onClick={onExit}
          className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 font-black text-sm cursor-pointer"
        >
          {lang === 'ja' ? 'もどる' : 'Back'}
        </button>
      </div>
    );
  }

  const showJapanese = townState?.sketchSettings?.showJapaneseHints ?? true;
  const activeMapTheme: SketchMapTheme = townState?.sketchSettings?.mapTheme ?? 'TEXTBOOK_BOARD';
  const isListeningHidden = round.mode === 'SENSEI_LIVE' || round.hideDirectionsText;
  const startSprite = getBuildingSpriteUrl(round.startBuildingId);
  const selectedSprite = selectedBuilding ? getBuildingSpriteUrl(selectedBuilding.id) : undefined;
  const targetSprite = round.revealedTarget
    ? getBuildingSpriteUrl(round.revealedTarget.id)
    : undefined;
  const isCorrect = Boolean(
    isReveal && round.revealedTarget && selectedBuildingId === round.revealedTarget.id
  );
  const canSubmit = strokes.length > 0 || Boolean(selectedBuildingId);

  return (
    <div className="h-[100dvh] w-full bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col overflow-hidden select-none">
      {/* Zero-Shift Bilingual Top Bar */}
      <header className="px-3 sm:px-5 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow shrink-0">
            <Pencil className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="font-black text-sm sm:text-base truncate">
                {lang === 'ja' ? (
                  <>
                    <ruby>地図<rt>ちず</rt></ruby>お<ruby>絵<rt>え</rt></ruby>かき<ruby>道案内<rt>みちあんない</rt></ruby>
                  </>
                ) : (
                  'Town Map Sketch'
                )}
              </h1>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 shrink-0 whitespace-nowrap">
                R{round.roundIndex + 1}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
          {phase === 'DRAWING' && remainingSec !== null && (
            <span
              className={`px-2.5 py-1 rounded-xl text-xs font-black tabular-nums border flex items-center gap-1 whitespace-nowrap ${
                round.pausedRemainingMs != null
                  ? 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  : remainingSec <= 3
                  ? 'bg-rose-600 border-rose-500 text-white animate-pulse shadow'
                  : remainingSec <= 5
                  ? 'bg-amber-400 border-amber-500 text-slate-950 shadow'
                  : 'bg-emerald-100 dark:bg-emerald-950 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
              }`}
              title="Round Timer"
            >
              <Timer className="w-3.5 h-3.5 shrink-0" />
              <span>
                {round.pausedRemainingMs != null
                  ? `${remainingSec}s`
                  : `0:${String(remainingSec).padStart(2, '0')}`}
              </span>
            </span>
          )}
          <button
            onClick={() => setShowLRCues((v) => !v)}
            className={`px-2.5 py-1 rounded-xl text-xs font-black border transition whitespace-nowrap cursor-pointer ${
              showLRCues
                ? 'bg-sky-100 dark:bg-sky-950 border-sky-300 dark:border-sky-700 text-sky-700 dark:text-sky-300'
                : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
            }`}
            title="Toggle Left / Right start flag cues"
          >
            L/R
          </button>
          <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-black text-slate-700 dark:text-slate-200 max-w-[120px] truncate">
            {nickname}
          </span>
          <button
            onClick={onExit}
            className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-100 dark:hover:bg-rose-950 hover:text-rose-600 transition shrink-0 cursor-pointer"
            aria-label="Leave room"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Landscape 2-Column Stage (Edge-to-Edge Map + Compact Right Sidebar) */}
      <main className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 gap-2.5 p-2.5 overflow-hidden">
        {/* LEFT COLUMN (9 cols): Rectangular Sketch Map + Floating Drawing Dock */}
        <section className="md:col-span-9 min-h-0 relative rounded-3xl border-2 border-slate-300 dark:border-slate-700 shadow-lg overflow-hidden bg-emerald-50 dark:bg-slate-900">
          <SketchTownMap
            layout={layout}
            theme={activeMapTheme}
            startBuildingId={round.startBuildingId}
            selectedBuildingId={selectedBuildingId}
            revealedTargetId={isReveal ? round.revealedTarget?.id : undefined}
            optimalPath={isReveal ? round.revealedTarget?.optimalPath : undefined}
            startFlag={{
              x: round.flagPos[0],
              z: round.flagPos[1],
              heading: round.flagHeading,
              showLeftRightCues: showLRCues,
            }}
            sketchOverlays={ownOverlays}
            drawingConfig={
              !isLocked
                ? {
                    enabled: true,
                    toolMode,
                    drawMode: activeDrawMode,
                    penColor,
                    penWidth: ROUTE_PEN_WIDTH,
                    strokes,
                    maxInkLength,
                    usedInkLength,
                    maxStrokes: MAX_FREEHAND_STROKES,
                    onStrokeComplete: handleStrokeComplete,
                    onReplaceStrokes: handleReplaceStrokes,
                    onBuildingTap: handleBuildingTap,
                    onInkLimitReached: handleInkLimitReached,
                    onDrawingSample: recordTimelineSample,
                  }
                : undefined
            }
            showJapanese={showJapanese}
          />

          {/* Spoiler-free Instant Replay Banner during Beat 1 */}
          {isReplay && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-full bg-indigo-600/95 text-white text-xs sm:text-sm font-black shadow-2xl border border-indigo-300/60 flex items-center gap-2 pointer-events-none whitespace-nowrap animate-pulse">
              <Tv className="w-4 h-4 shrink-0" />
              <span>
                {lang === 'ja' ? (
                  <>
                    テレビを<ruby>見<rt>み</rt></ruby>てね！みんなのルートリプレイ<ruby>中<rt>ちゅう</rt></ruby>…
                  </>
                ) : (
                  'Watch the Front TV! Class Instant Replay…'
                )}
              </span>
            </div>
          )}

          {/* Subtle top-left helper chip on map */}
          {!isLocked && (
            <div className="absolute top-2.5 left-2.5 z-10 px-3 py-1 rounded-full bg-slate-900/85 text-white text-[11px] font-black shadow backdrop-blur pointer-events-none flex items-center gap-1.5 max-w-[calc(100%-56px)] truncate">
              {toolMode === 'DRAW' ? (
                activeDrawMode === 'ROAD_TRACE' ? (
                  <>
                    <Route className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="truncate">
                      {lang === 'ja' ? (
                        <>
                          みどりの<ruby>旗<rt>はた</rt></ruby>から<ruby>道路<rt>どうろ</rt></ruby>をなぞって、ゴールをタップ！
                        </>
                      ) : (
                        'Trace along the roads from the green flag, then tap the goal!'
                      )}
                    </span>
                  </>
                ) : (
                  <>
                    <Pencil className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="truncate">
                      {lang === 'ja' ? (
                        <>
                          みどりの<ruby>旗<rt>はた</rt></ruby>から<ruby>線<rt>せん</rt></ruby>を<ruby>描<rt>か</rt></ruby>いて、ゴールをタップ！
                        </>
                      ) : (
                        'Draw from the green flag, then tap the goal building!'
                      )}
                    </span>
                  </>
                )
              ) : (
                <>
                  <MapPin className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span className="truncate">
                    {lang === 'ja' ? (
                      <>
                        ゴールの<ruby>建物<rt>たてもの</rt></ruby>をタップしてね！
                      </>
                    ) : (
                      'Tap the destination building on the map!'
                    )}
                  </span>
                </>
              )}
            </div>
          )}

          {/* Brief Nudge Toast when student tries to scribble off-road or hits ink/stroke cap */}
          {nudgeReason && !isSubmitted && !isReveal && (
            <div className="absolute top-12 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-full bg-amber-500 text-slate-950 text-xs font-black shadow-xl pointer-events-none whitespace-nowrap">
              {nudgeReason === 'START_AT_FLAG'
                ? lang === 'ja'
                  ? 'みどりの旗か線の先からなぞってね！'
                  : 'Start from the green flag (or line tip)!'
                : nudgeReason === 'STROKES'
                ? lang === 'ja'
                  ? `線は${MAX_FREEHAND_STROKES}本まで！戻すか消してね`
                  : `Max ${MAX_FREEHAND_STROKES} lines! Tap Undo or Clear.`
                : lang === 'ja'
                ? 'インクがいっぱい！戻すか消してね'
                : 'Ink full! Tap Undo or Clear.'}
            </div>
          )}

          {/* Floating Frosted-Glass Drawing Dock (Overlaid neatly at bottom-center of map!) */}
          {!isReplay && !isReveal && (
            <div
              className="absolute bottom-2.5 inset-x-0 mx-auto w-fit max-w-[96%] z-20 pointer-events-auto"
              onPointerDown={(e) => e.stopPropagation()}
            >
              {isDockCollapsed ? (
                <button
                  type="button"
                  onClick={() => setIsDockCollapsed(false)}
                  className="px-3.5 py-1.5 rounded-full bg-white/92 dark:bg-slate-900/92 backdrop-blur-md border border-slate-300/80 dark:border-slate-700 shadow-xl text-xs font-black flex items-center gap-1.5 cursor-pointer"
                >
                  {activeDrawMode === 'ROAD_TRACE' ? (
                    <Route className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Pencil className="w-3.5 h-3.5 text-emerald-500" />
                  )}
                  <span>{lang === 'ja' ? 'ペンツール' : 'Drawing Tools'}</span>
                </button>
              ) : (
                <div className="px-2.5 py-1.5 rounded-2xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-300/80 dark:border-slate-700/80 shadow-2xl flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar">
                  {/* Draw vs Pick Goal Mode Switch */}
                  <div className="grid grid-cols-2 rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700 shrink-0">
                    <button
                      disabled={isSubmitted}
                      onClick={() => setToolMode('DRAW')}
                      className={`px-2 py-1 rounded-lg text-xs font-black flex items-center justify-center gap-1 transition whitespace-nowrap cursor-pointer ${
                        toolMode === 'DRAW'
                          ? 'bg-emerald-600 text-white shadow'
                          : 'text-slate-600 dark:text-slate-300'
                      } disabled:opacity-40`}
                    >
                      {activeDrawMode === 'ROAD_TRACE' ? (
                        <Route className="w-3 h-3" />
                      ) : (
                        <Pencil className="w-3 h-3" />
                      )}
                      <span>
                        {activeDrawMode === 'ROAD_TRACE'
                          ? lang === 'ja'
                            ? 'なぞる'
                            : 'Trace'
                          : lang === 'ja'
                          ? '描く'
                          : 'Draw'}
                      </span>
                    </button>
                    <button
                      disabled={isSubmitted}
                      onClick={() => setToolMode('PICK')}
                      className={`px-2 py-1 rounded-lg text-xs font-black flex items-center justify-center gap-1 transition whitespace-nowrap cursor-pointer ${
                        toolMode === 'PICK'
                          ? 'bg-cyan-600 text-white shadow'
                          : 'text-slate-600 dark:text-slate-300'
                      } disabled:opacity-40`}
                    >
                      <MapPin className="w-3 h-3" />
                      <span>{lang === 'ja' ? '建物' : 'Goal'}</span>
                    </button>
                  </div>

                  {/* Single-Color Route Ink Dots (changing color tints the whole route) */}
                  <div className="flex items-center gap-1 shrink-0" title="Route color (single color)">
                    {INK_COLORS.map((c) => (
                      <button
                        key={c.id}
                        disabled={isSubmitted}
                        onClick={() => handleSelectColor(c.hex)}
                        className={`w-5 h-5 sm:w-6 sm:h-6 rounded-full border-2 transition-transform cursor-pointer ${
                          penColor === c.hex && toolMode === 'DRAW'
                            ? 'scale-110 border-slate-900 dark:border-white ring-2 ring-emerald-400'
                            : 'border-white dark:border-slate-700'
                        } disabled:opacity-40`}
                        style={{ backgroundColor: c.hex }}
                        aria-label={c.label}
                      />
                    ))}
                  </div>

                  {/* Compact Ink Gauge (replaces S/M/L brush size picker) */}
                  <div
                    className="hidden sm:flex items-center gap-1.5 px-2 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0"
                    title={lang === 'ja' ? 'のこりインク' : 'Remaining ink'}
                  >
                    <Droplets
                      className={`w-3.5 h-3.5 shrink-0 ${
                        remainingPct === 0
                          ? 'text-rose-500'
                          : remainingPct < 30
                          ? 'text-amber-500'
                          : 'text-emerald-500'
                      }`}
                    />
                    <div className="w-12 h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          remainingPct === 0
                            ? 'bg-rose-500'
                            : remainingPct < 30
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                        }`}
                        style={{ width: `${remainingPct}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-black tabular-nums text-slate-600 dark:text-slate-300">
                      {activeDrawMode === 'FREEHAND_CAPPED'
                        ? `${strokes.length}/${MAX_FREEHAND_STROKES}`
                        : `${remainingPct}%`}
                    </span>
                  </div>

                  {/* Undo / Clear */}
                  <button
                    disabled={isSubmitted || (strokes.length === 0 && undoStack.length === 0)}
                    onClick={handleUndo}
                    className="px-2 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-black flex items-center gap-1 disabled:opacity-40 transition cursor-pointer shrink-0"
                    title="Undo last change"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span className="hidden xl:inline">{lang === 'ja' ? '戻す' : 'Undo'}</span>
                  </button>
                  <button
                    disabled={isSubmitted || strokes.length === 0}
                    onClick={handleClear}
                    className="px-2 py-1 rounded-xl bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-300 text-xs font-black flex items-center gap-1 disabled:opacity-40 transition cursor-pointer shrink-0"
                    title="Clear route"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span className="hidden xl:inline">{lang === 'ja' ? '消す' : 'Clear'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsDockCollapsed(true)}
                    className="p-1 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 cursor-pointer shrink-0"
                    title="Minimize drawing toolbar"
                    aria-label="Minimize drawing toolbar"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        {/* RIGHT SIDEBAR (3 cols): Directions + Destination Chip + Done Button */}
        <aside className="md:col-span-3 min-h-0 flex flex-col gap-2 overflow-hidden">
          {/* Start Building Banner */}
          <div className="p-2.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border-2 border-emerald-300 dark:border-emerald-800 flex items-center gap-2.5 shrink-0">
            {startSprite ? (
              <img
                src={startSprite}
                alt={round.startNameEn}
                className="w-11 h-11 object-contain shrink-0 drop-shadow"
              />
            ) : (
              <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-black shrink-0">
                🚩
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-black uppercase tracking-wide text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                <span>🟢</span>
                <span>{lang === 'ja' ? 'スタート地点' : 'START AT'}</span>
              </div>
              <p className="font-black text-sm sm:text-base leading-tight truncate text-slate-900 dark:text-white">
                {round.startNameEn}
              </p>
              {showJapanese && (
                <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300 truncate">
                  {round.startNameJa}
                </p>
              )}
            </div>
          </div>

          {/* Directions Card (or Listening-Only / Sensei Live Prompt) */}
          <div className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5 flex flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-slate-100 dark:border-slate-800 shrink-0">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {lang === 'ja' ? (
                  <>
                    <ruby>道案内<rt>みちあんない</rt></ruby>のヒント
                  </>
                ) : (
                  'Directions'
                )}
              </span>
              {!isListeningHidden && round.stepsEn.length > 0 && (
                <span className="text-[11px] font-bold text-slate-400">
                  {checkedSteps.size}/{round.stepsEn.length}
                </span>
              )}
            </div>

            {isListeningHidden && !isReveal ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-3 gap-2.5">
                <div className="w-12 h-12 rounded-2xl bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-300 flex items-center justify-center">
                  {round.mode === 'SENSEI_LIVE' ? (
                    <Mic className="w-6 h-6" />
                  ) : (
                    <Headphones className="w-6 h-6" />
                  )}
                </div>
                <p className="font-black text-sm text-slate-800 dark:text-slate-100">
                  {round.mode === 'SENSEI_LIVE'
                    ? lang === 'ja'
                      ? (
                        <>
                          <ruby>先生<rt>せんせい</rt></ruby>の<ruby>道案内<rt>みちあんない</rt></ruby>を<ruby>聞<rt>き</rt></ruby>こう！
                        </>
                      )
                      : 'Listen to Sensei Live!'
                    : lang === 'ja'
                    ? (
                      <>
                        リスニングモード！よく<ruby>聞<rt>き</rt></ruby>いて<ruby>描<rt>か</rt></ruby>こう！
                      </>
                    )
                    : 'Listening Challenge!'}
                </p>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {lang === 'ja'
                    ? 'みどりの旗からスタートして、聞こえたとおりにルートを描いてね。'
                    : 'Start at the green flag and draw the route you hear.'}
                </p>
              </div>
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-0.5">
                {round.stepsEn.length === 0 ? (
                  <p className="text-xs font-bold text-slate-400 text-center py-6">
                    {lang === 'ja' ? '先生の道案内を聞こう！' : 'Follow Sensei’s spoken directions!'}
                  </p>
                ) : (
                  round.stepsEn.map((stepEn, idx) => {
                    const isChecked = checkedSteps.has(idx);
                    return (
                      <button
                        key={idx}
                        onClick={() => toggleStep(idx)}
                        className={`w-full text-left p-2 rounded-xl border-2 transition flex items-start gap-2 cursor-pointer ${
                          isChecked
                            ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 opacity-75'
                            : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:border-sky-400'
                        }`}
                      >
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-black shrink-0 mt-0.5 ${
                            isChecked
                              ? 'bg-emerald-500 text-white'
                              : 'bg-indigo-600 text-white'
                          }`}
                        >
                          {isChecked ? <Check className="w-3 h-3" /> : idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-xs sm:text-sm font-black leading-snug ${
                              isChecked ? 'line-through text-slate-500' : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {stepEn}
                          </p>
                          {showJapanese && round.stepsJa[idx] && (
                            <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                              {round.stepsJa[idx]}
                            </p>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Bottom Card: Selected Destination + Submit / Reveal Result */}
          <div className="p-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2 shrink-0">
            {isReveal ? (
              round.revealedTarget ? (
                <div
                  className={`p-2.5 rounded-xl border-2 flex items-center gap-2.5 ${
                    isCorrect
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400 dark:border-emerald-700'
                      : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800'
                  }`}
                >
                  {targetSprite && (
                    <img
                      src={targetSprite}
                      alt={round.revealedTarget.nameEn}
                      className="w-11 h-11 object-contain shrink-0 drop-shadow"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1 font-black text-xs">
                      {isCorrect ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span className="text-emerald-700 dark:text-emerald-300">
                            {lang === 'ja' ? (
                              <>
                                <ruby>正解<rt>せいかい</rt></ruby>！ナイス！
                              </>
                            ) : (
                              'Correct!'
                            )}
                          </span>
                        </>
                      ) : (
                        <>
                          <XCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span className="text-amber-800 dark:text-amber-300">
                            {lang === 'ja' ? 'おしい！答えは…' : 'Answer:'}
                          </span>
                        </>
                      )}
                    </div>
                    <p className="font-black text-sm truncate text-slate-900 dark:text-white">
                      {round.revealedTarget.nameEn}
                    </p>
                    {showJapanese && (
                      <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300 truncate">
                        {round.revealedTarget.nameJa}
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-center">
                  <p className="font-black text-xs text-indigo-700 dark:text-indigo-300">
                    {lang === 'ja'
                      ? 'テレビ画面でみんなのルートを見てみよう！'
                      : 'Check the front TV to see everyone’s routes!'}
                  </p>
                </div>
              )
            ) : (
              <>
                <div
                  className={`px-2.5 py-2 rounded-xl border-2 flex items-center gap-2 ${
                    selectedBuilding
                      ? 'bg-cyan-50 dark:bg-cyan-950/40 border-cyan-400 dark:border-cyan-700'
                      : 'bg-slate-50 dark:bg-slate-800/70 border-dashed border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {selectedSprite ? (
                    <img
                      src={selectedSprite}
                      alt={selectedBuilding?.nameEn}
                      className="w-8 h-8 object-contain shrink-0"
                    />
                  ) : (
                    <MapPin className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-black uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {lang === 'ja' ? 'えらんだゴール' : 'YOUR GOAL'}
                    </div>
                    <p className="font-black text-xs sm:text-sm truncate text-slate-900 dark:text-white">
                      {selectedBuilding
                        ? selectedBuilding.nameEn
                        : lang === 'ja'
                        ? '建物をタップ！'
                        : 'Tap a building'}
                    </p>
                  </div>
                </div>

                {isReplay ? (
                  <div className="px-3 py-2.5 rounded-xl bg-indigo-600 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow">
                    <Tv className="w-4 h-4 shrink-0" />
                    <span>
                      {lang === 'ja' ? (
                        <>
                          テレビを<ruby>見<rt>み</rt></ruby>てね！
                        </>
                      ) : (
                        'Watch the Front TV!'
                      )}
                    </span>
                  </div>
                ) : isSubmitted ? (
                  <div className="flex items-center gap-1.5">
                    <div className="flex-1 px-2.5 py-2 rounded-xl bg-emerald-600 text-white font-black text-xs flex items-center justify-center gap-1 shadow">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{lang === 'ja' ? 'そうしん完了' : 'Submitted!'}</span>
                    </div>
                    <button
                      onClick={handleEdit}
                      className="px-2.5 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 font-black text-xs flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>{lang === 'ja' ? '直す' : 'Edit'}</span>
                    </button>
                  </div>
                ) : (
                  <button
                    disabled={!canSubmit || isSubmitting}
                    onClick={handleSubmit}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 disabled:from-slate-300 disabled:to-slate-400 dark:disabled:from-slate-800 dark:disabled:to-slate-800 text-white disabled:text-slate-500 font-black text-sm shadow-lg active:scale-[0.99] transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'ja' ? (
                        <>
                          できた！<ruby>送信<rt>そうしん</rt></ruby>する
                        </>
                      ) : (
                        "I'm Done! Submit"
                      )}
                    </span>
                  </button>
                )}
              </>
            )}
          </div>
        </aside>
      </main>
    </div>
  );
};
