import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  CheckCircle2,
  MapPin,
  Pencil,
  RefreshCw,
  RotateCcw,
  Route,
  Send,
  Sparkles,
  Trash2,
  Undo2,
  Volume2,
  X,
} from 'lucide-react';
import { useAudio } from '@/context/AudioContext';
import { soundEffects } from '@/services/soundEffects';
import { SketchTownMap } from './SketchTownMap';
import { getBuildingSpriteUrl } from './buildingSprites';
import {
  speakDirectionStep,
  speakDirectionSuite,
  stopDirectionVoice,
} from './directionVoicePlayer';
import {
  buildSketchGridRoundPlan,
  generateSketchGridLayout,
  type SketchGridBuilding,
} from './multiplayer/sketchGridGenerator';
import {
  MAX_FREEHAND_STROKES,
  ROUTE_PEN_WIDTH,
  computeStrokesTotalLength,
  getInkBudgetForLayout,
} from './multiplayer/sketchRoadTrace';
import type {
  SketchDrawMode,
  TownSketchSettings,
  TownSketchStroke,
} from './multiplayer/types';

interface TownMapSketchDemoModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: TownSketchSettings;
  lang: 'en' | 'ja';
}

const INK_COLORS = [
  { id: 'red', hex: '#ef4444', label: 'Red' },
  { id: 'blue', hex: '#2563eb', label: 'Blue' },
  { id: 'emerald', hex: '#059669', label: 'Green' },
  { id: 'purple', hex: '#9333ea', label: 'Purple' },
  { id: 'orange', hex: '#ea580c', label: 'Orange' },
];

function randomSeed(): number {
  return Math.floor(Math.random() * 900000) + 100000;
}

export const TownMapSketchDemoModal: React.FC<TownMapSketchDemoModalProps> = ({
  isOpen,
  onClose,
  settings,
  lang,
}) => {
  const { isMuted } = useAudio();

  const [demoSeed, setDemoSeed] = useState<number>(() => randomSeed());
  const [demoDrawMode, setDemoDrawMode] = useState<SketchDrawMode>(
    settings.drawMode ?? 'ROAD_TRACE'
  );
  const [showLRCues, setShowLRCues] = useState<boolean>(true);
  const [toolMode, setToolMode] = useState<'DRAW' | 'PICK'>('DRAW');
  const [penColor, setPenColor] = useState<string>(INK_COLORS[0].hex);
  const [strokes, setStrokes] = useState<TownSketchStroke[]>([]);
  const [undoStack, setUndoStack] = useState<TownSketchStroke[][]>([]);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);
  const [isChecked, setIsChecked] = useState<boolean>(false);
  const [activeSpokenStep, setActiveSpokenStep] = useState<number | null>(null);
  const [nudgeReason, setNudgeReason] = useState<'INK' | 'STROKES' | 'START_AT_FLAG' | 'PICK_BUILDING' | null>(null);

  const nudgeTimerRef = useRef<number | null>(null);
  const roundVoiceRef = useRef<string | undefined>(undefined);

  const clearNudgeTimer = useCallback(() => {
    if (nudgeTimerRef.current !== null) {
      window.clearTimeout(nudgeTimerRef.current);
      nudgeTimerRef.current = null;
    }
  }, []);

  // Reset sandbox cleanly whenever opened
  useEffect(() => {
    if (!isOpen) {
      stopDirectionVoice();
      clearNudgeTimer();
      return;
    }
    setDemoDrawMode(settings.drawMode ?? 'ROAD_TRACE');
    setDemoSeed(randomSeed());
    setStrokes([]);
    setUndoStack([]);
    setSelectedBuildingId(null);
    setToolMode('DRAW');
    setIsChecked(false);
    setActiveSpokenStep(null);
    setNudgeReason(null);
    roundVoiceRef.current = undefined;
  }, [isOpen, settings.drawMode, clearNudgeTimer]);

  useEffect(() => {
    return () => {
      stopDirectionVoice();
      clearNudgeTimer();
    };
  }, [clearNudgeTimer]);

  const layout = useMemo(
    () =>
      generateSketchGridLayout(
        demoSeed,
        settings.blockSize ?? '2x2',
        settings.curriculumGrade ?? 5
      ),
    [demoSeed, settings.blockSize, settings.curriculumGrade]
  );

  const plan = useMemo(
    () =>
      buildSketchGridRoundPlan(
        layout,
        0,
        settings.difficulty ?? 'MEDIUM',
        new Set(),
        demoSeed + 71
      ),
    [layout, settings.difficulty, demoSeed]
  );

  const maxInkLength = useMemo(() => getInkBudgetForLayout(layout), [layout]);
  const usedInkLength = useMemo(() => computeStrokesTotalLength(strokes), [strokes]);
  const inkPct = Math.min(100, Math.round((usedInkLength / Math.max(1, maxInkLength)) * 100));

  const selectedBuilding = useMemo(
    () => layout.buildings.find((b) => b.id === selectedBuildingId) ?? null,
    [layout, selectedBuildingId]
  );
  const targetBuilding = useMemo(
    () => layout.buildings.find((b) => b.id === plan.targetBuildingId) ?? null,
    [layout, plan.targetBuildingId]
  );

  const showNudge = useCallback(
    (reason: 'INK' | 'STROKES' | 'START_AT_FLAG' | 'PICK_BUILDING') => {
      setNudgeReason(reason);
      clearNudgeTimer();
      nudgeTimerRef.current = window.setTimeout(() => {
        setNudgeReason(null);
        nudgeTimerRef.current = null;
      }, 2400);
    },
    [clearNudgeTimer]
  );

  const handleInkLimitReached = useCallback(
    (reason: 'INK' | 'STROKES' | 'START_AT_FLAG') => {
      showNudge(reason);
    },
    [showNudge]
  );

  const handleStrokeComplete = useCallback(
    (stroke: TownSketchStroke) => {
      const next = [...strokes, { ...stroke, color: penColor, width: ROUTE_PEN_WIDTH }];
      setUndoStack((hist) => [...hist.slice(-19), strokes]);
      setStrokes(next);
    },
    [strokes, penColor]
  );

  const handleReplaceStrokes = useCallback(
    (nextRaw: TownSketchStroke[]) => {
      const normalized = nextRaw.map((s) => ({
        ...s,
        color: penColor,
        width: ROUTE_PEN_WIDTH,
      }));
      setUndoStack((hist) => [...hist.slice(-19), strokes]);
      setStrokes(normalized);
    },
    [strokes, penColor]
  );

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((hist) => hist.slice(0, -1));
    setStrokes(prev);
  };

  const handleClear = () => {
    if (strokes.length === 0) return;
    setUndoStack((hist) => [...hist.slice(-19), strokes]);
    setStrokes([]);
  };

  const handleBuildingTap = useCallback(
    (b: SketchGridBuilding) => {
      if (isChecked) return;
      if (b.id === plan.startBuildingId) return;
      setSelectedBuildingId(b.id);
      setNudgeReason((prev) => (prev === 'PICK_BUILDING' ? null : prev));
      if (!isMuted) soundEffects.playTick();
    },
    [isChecked, plan.startBuildingId, isMuted]
  );

  const handlePlayAll = () => {
    speakDirectionSuite({
      startBuildingId: plan.startBuildingId,
      startNameEn: plan.startNameEn,
      stepsEn: plan.stepsEn,
      isMuted,
      voiceId: roundVoiceRef.current,
      onStepChange: (idx) => setActiveSpokenStep(idx),
    }).then((usedVoice) => {
      if (usedVoice) roundVoiceRef.current = usedVoice;
    });
  };

  const handlePlayStep = (idx: number) => {
    setActiveSpokenStep(idx);
    if (idx === -1) {
      speakDirectionStep({
        startBuildingId: plan.startBuildingId,
        startNameEn: plan.startNameEn,
        isMuted,
        voiceId: roundVoiceRef.current,
      }).then((v) => {
        if (v) roundVoiceRef.current = v;
      });
    } else if (plan.stepsEn[idx]) {
      speakDirectionStep({
        phraseEn: plan.stepsEn[idx],
        isMuted,
        voiceId: roundVoiceRef.current,
      }).then((v) => {
        if (v) roundVoiceRef.current = v;
      });
    }
  };

  const handleSubmitDemo = () => {
    if (!selectedBuildingId) {
      showNudge('PICK_BUILDING');
      return;
    }
    stopDirectionVoice();
    setIsChecked(true);
    if (selectedBuildingId === plan.targetBuildingId) {
      if (!isMuted) soundEffects.playCorrect();
      confetti({ particleCount: 65, spread: 70, origin: { y: 0.68 } });
    } else if (!isMuted) {
      soundEffects.playTick();
    }
  };

  const handleTryAgain = () => {
    setIsChecked(false);
    setStrokes([]);
    setUndoStack([]);
    setSelectedBuildingId(null);
    setToolMode('DRAW');
  };

  const handleNewDemo = () => {
    stopDirectionVoice();
    roundVoiceRef.current = undefined;
    setDemoSeed(randomSeed());
    setIsChecked(false);
    setStrokes([]);
    setUndoStack([]);
    setSelectedBuildingId(null);
    setToolMode('DRAW');
    setActiveSpokenStep(null);
    setNudgeReason(null);
  };

  if (!isOpen) return null;

  const isCorrect = isChecked && selectedBuildingId === plan.targetBuildingId;
  const startSprite = getBuildingSpriteUrl(plan.startBuildingId);
  const selectedSprite = selectedBuilding ? getBuildingSpriteUrl(selectedBuilding.id) : undefined;
  const targetSprite = targetBuilding ? getBuildingSpriteUrl(targetBuilding.id) : undefined;
  const showJapanese = settings.showJapaneseHints ?? true;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={() => {
        stopDirectionVoice();
        onClose();
      }}
    >
      <div
        className="w-full h-full max-w-[1440px] max-h-[96dvh] bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-white rounded-3xl overflow-hidden flex flex-col shadow-2xl border-2 border-slate-300 dark:border-slate-700 select-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Demo Modal Header */}
        <header className="px-3 sm:px-4 py-1.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="px-2.5 py-1 rounded-full bg-amber-400 text-slate-950 font-black text-[11px] uppercase tracking-wider shrink-0 whitespace-nowrap flex items-center gap-1 shadow-xs">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{lang === 'ja' ? 'デモ体験・児童画面' : 'DEMO · STUDENT VIEW'}</span>
            </span>
            <button
              type="button"
              onClick={() => handlePlayStep(-1)}
              className="hidden sm:flex items-center gap-1.5 pl-1 pr-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 min-w-0 shrink cursor-pointer hover:border-emerald-500"
              title="Hear start building"
            >
              {startSprite && (
                <img src={startSprite} alt={plan.startNameEn} className="w-5 h-5 object-contain shrink-0" />
              )}
              <span className="text-[11px] font-black text-emerald-900 dark:text-emerald-200 truncate">
                {lang === 'ja' ? 'スタート: ' : 'Start: '}
                {plan.startNameEn}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
            <button
              type="button"
              onClick={handlePlayAll}
              className="px-2.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-black flex items-center gap-1 shadow cursor-pointer whitespace-nowrap"
            >
              <Volume2 className="w-3.5 h-3.5 shrink-0" />
              <span>{lang === 'ja' ? '再生' : 'Play'}</span>
            </button>

            <div className="hidden md:grid grid-cols-2 rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => {
                  setDemoDrawMode('ROAD_TRACE');
                  setStrokes([]);
                  setUndoStack([]);
                }}
                className={`px-2 py-1 rounded-lg text-[11px] font-black cursor-pointer whitespace-nowrap flex items-center gap-1 ${
                  demoDrawMode === 'ROAD_TRACE'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Route className="w-3 h-3 shrink-0" />
                <span>{lang === 'ja' ? '道路' : 'Road'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDemoDrawMode('FREEHAND_CAPPED');
                  setStrokes([]);
                  setUndoStack([]);
                }}
                className={`px-2 py-1 rounded-lg text-[11px] font-black cursor-pointer whitespace-nowrap flex items-center gap-1 ${
                  demoDrawMode === 'FREEHAND_CAPPED'
                    ? 'bg-indigo-600 text-white shadow'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Pencil className="w-3 h-3 shrink-0" />
                <span>{lang === 'ja' ? '自由' : 'Free'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowLRCues((v) => !v)}
              className={`px-2 py-1.5 rounded-xl text-xs font-black border cursor-pointer whitespace-nowrap ${
                showLRCues
                  ? 'bg-sky-100 dark:bg-sky-950 border-sky-300 dark:border-sky-700 text-sky-700 dark:text-sky-300'
                  : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500'
              }`}
            >
              L/R
            </button>

            <button
              type="button"
              onClick={handleNewDemo}
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-black flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">{lang === 'ja' ? '別の例' : 'New Demo'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                stopDirectionVoice();
                onClose();
              }}
              className="p-1.5 rounded-xl bg-rose-100 dark:bg-rose-950/70 hover:bg-rose-200 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 cursor-pointer shrink-0"
              aria-label="Close demo"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Top Horizontal Directions Strip (2-col grid so steps stay fully readable) */}
        <section className="px-3 py-1.5 bg-white/95 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {plan.stepsEn.map((stepEn, idx) => {
              const active = activeSpokenStep === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handlePlayStep(idx)}
                  className={`px-2.5 py-1 rounded-xl border text-left transition cursor-pointer flex items-start gap-2 ${
                    active
                      ? 'bg-amber-100 dark:bg-amber-950/70 border-amber-500 ring-2 ring-amber-400/50'
                      : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 hover:border-sky-400'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full text-[11px] font-black flex items-center justify-center shrink-0 mt-0.5 ${
                      active ? 'bg-amber-500 text-slate-950' : 'bg-sky-600 text-white'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs sm:text-sm font-black leading-snug text-slate-900 dark:text-white">
                      {stepEn}
                    </div>
                    {showJapanese && plan.stepsJa[idx] && (
                      <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 leading-tight">
                        {plan.stepsJa[idx]}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Full-Width Interactive Map Sandbox */}
        <main className="flex-1 min-h-0 relative px-2.5 sm:px-3 py-1.5 flex items-center justify-center">
          <SketchTownMap
            layout={layout}
            theme={settings.mapTheme ?? 'TEXTBOOK_BOARD'}
            startBuildingId={plan.startBuildingId}
            selectedBuildingId={selectedBuildingId}
            revealedTargetId={isChecked ? plan.targetBuildingId : undefined}
            optimalPath={isChecked ? plan.optimalPath : undefined}
            startFlag={{
              x: plan.spawnPos[0],
              z: plan.spawnPos[1],
              heading: plan.spawnHeading,
              showLeftRightCues: showLRCues,
            }}
            showJapanese={showJapanese}
            showBuildingNames={settings.showBuildingNames ?? true}
            drawingConfig={{
              enabled: !isChecked,
              toolMode,
              drawMode: demoDrawMode,
              penColor,
              penWidth: ROUTE_PEN_WIDTH,
              strokes,
              maxInkLength,
              usedInkLength,
              maxStrokes: MAX_FREEHAND_STROKES,
              onStrokeComplete: handleStrokeComplete,
              onReplaceStrokes: handleReplaceStrokes,
              onBuildingTap: handleBuildingTap,
              onAutoPickBuilding: handleBuildingTap,
              onInkLimitReached: handleInkLimitReached,
            }}
            className="w-full h-full"
          />

          {nudgeReason && (
            <div
              className={`pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-2xl text-xs sm:text-sm font-black shadow-xl ${
                nudgeReason === 'PICK_BUILDING'
                  ? 'bg-cyan-400 text-slate-950 ring-2 ring-white'
                  : 'bg-slate-900/90 text-white border border-amber-400/70'
              }`}
            >
              {nudgeReason === 'PICK_BUILDING' ? (
                lang === 'ja' ? (
                  <>
                    ゴールの<ruby>建物<rt>たてもの</rt></ruby>をタップしてえらんでね！
                  </>
                ) : (
                  'Tap the goal building first!'
                )
              ) : nudgeReason === 'START_AT_FLAG' ? (
                lang === 'ja' ? (
                  '緑の旗（スタート）からなぞり始めよう！'
                ) : (
                  'Start tracing from the green flag!'
                )
              ) : nudgeReason === 'STROKES' ? (
                lang === 'ja' ? (
                  `線は${MAX_FREEHAND_STROKES}本まで！不要な線は戻そう`
                ) : (
                  `Max ${MAX_FREEHAND_STROKES} lines! Undo to draw more.`
                )
              ) : lang === 'ja' ? (
                'インクがいっぱい！逆にもどすと減らせるよ'
              ) : (
                'Ink limit reached! Drag back or undo.'
              )}
            </div>
          )}
        </main>

        {/* Non-Overlapping Student Action Bar */}
        <footer className="px-3 py-1.5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 min-h-[50px]">
          {!isChecked ? (
            <>
              <div className="flex items-center gap-2 min-w-0 flex-wrap sm:flex-nowrap">
                {/* Trace / Goal tool toggle */}
                <div className="grid grid-cols-2 rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700 shrink-0">
                  <button
                    type="button"
                    onClick={() => setToolMode('DRAW')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-black flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                      toolMode === 'DRAW'
                        ? 'bg-emerald-600 text-white shadow'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Pencil className="w-3.5 h-3.5 shrink-0" />
                    <span>{lang === 'ja' ? 'なぞる' : 'Trace'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setToolMode('PICK')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-black flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                      toolMode === 'PICK'
                        ? 'bg-cyan-600 text-white shadow'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span>{lang === 'ja' ? 'ゴール' : 'Goal'}</span>
                  </button>
                </div>

                {/* 5 Ink Color Dots */}
                <div className="flex items-center gap-1 shrink-0">
                  {INK_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setPenColor(c.hex);
                        setToolMode('DRAW');
                      }}
                      className={`w-5 h-5 rounded-full border-2 cursor-pointer transition ${
                        penColor === c.hex
                          ? 'scale-110 border-slate-900 dark:border-white shadow'
                          : 'border-white dark:border-slate-700 opacity-80'
                      }`}
                      style={{ backgroundColor: c.hex }}
                      aria-label={c.label}
                    />
                  ))}
                </div>

                {/* Ink Meter */}
                <div className="hidden lg:flex items-center gap-1.5 shrink-0">
                  <div className="w-20 h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden border border-slate-300 dark:border-slate-700">
                    <div
                      className={`h-full transition-all ${
                        inkPct >= 90 ? 'bg-rose-500' : inkPct >= 70 ? 'bg-amber-500' : 'bg-emerald-500'
                      }`}
                      style={{ width: `${inkPct}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-black text-slate-500 tabular-nums">
                    {inkPct}%
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={undoStack.length === 0}
                  className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-35 cursor-pointer"
                  title="Undo"
                >
                  <Undo2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleClear}
                  disabled={strokes.length === 0}
                  className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-35 cursor-pointer"
                  title="Clear"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div
                  className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-xl border-2 max-w-[200px] transition ${
                    selectedBuilding
                      ? 'bg-cyan-50 dark:bg-cyan-950/60 border-cyan-400'
                      : strokes.length > 0
                      ? 'bg-cyan-50 dark:bg-cyan-950/60 border-cyan-500 ring-2 ring-cyan-400/70 animate-pulse'
                      : 'bg-slate-50 dark:bg-slate-800/70 border-dashed border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {selectedSprite ? (
                    <img src={selectedSprite} alt={selectedBuilding?.nameEn} className="w-6 h-6 object-contain shrink-0" />
                  ) : (
                    <MapPin className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                  )}
                  <span className="text-xs font-black text-cyan-900 dark:text-cyan-200 whitespace-nowrap truncate">
                    {selectedBuilding
                      ? selectedBuilding.nameEn
                      : lang === 'ja'
                      ? '建物をタップ'
                      : 'Tap a building'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleSubmitDemo}
                  className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-black flex items-center gap-1.5 shadow cursor-pointer whitespace-nowrap transition ${
                    selectedBuildingId
                      ? 'bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white'
                      : 'bg-amber-400 hover:bg-amber-300 text-slate-950 ring-2 ring-amber-200 dark:ring-amber-600'
                  }`}
                >
                  {selectedBuildingId ? (
                    <Send className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {selectedBuildingId
                      ? lang === 'ja'
                        ? 'デモ提出・答え確認'
                        : 'Submit Demo'
                      : lang === 'ja'
                      ? (
                        <>
                          <ruby>建物<rt>たてもの</rt></ruby>をえらんでね
                        </>
                      )
                      : 'Pick Goal First'}
                  </span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`px-3 py-1 rounded-xl text-xs sm:text-sm font-black flex items-center gap-1.5 shrink-0 ${
                    isCorrect
                      ? 'bg-emerald-600 text-white shadow'
                      : 'bg-amber-400 text-slate-950 shadow'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {isCorrect
                      ? lang === 'ja'
                        ? 'せいかい！'
                        : 'Correct!'
                      : lang === 'ja'
                      ? 'ここがゴール！'
                      : 'Here is the goal!'}
                  </span>
                </span>
                {targetBuilding && (
                  <div className="flex items-center gap-1.5 pl-1 pr-2.5 py-0.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-400 min-w-0">
                    {targetSprite && (
                      <img src={targetSprite} alt={targetBuilding.nameEn} className="w-6 h-6 object-contain shrink-0" />
                    )}
                    <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
                      {targetBuilding.nameEn}
                    </span>
                    {showJapanese && (
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        ({targetBuilding.nameJa})
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleTryAgain}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-600 text-xs font-black flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>{lang === 'ja' ? 'もう一回' : 'Try Again'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleNewDemo}
                  className="px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-black flex items-center gap-1 shadow cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                  <span>{lang === 'ja' ? '別のデモ' : 'New Demo'}</span>
                </button>
              </div>
            </>
          )}
        </footer>
      </div>
    </div>
  );
};
