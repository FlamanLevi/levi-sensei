import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Flame,
  RotateCcw,
  Settings,
  Trophy,
  Volume2,
  Zap,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useClassroom } from '@/context/ClassroomContext';
import { useVocabulary } from '@/context/VocabularyContext';
import { useAudio } from '@/context/AudioContext';
import { speechService } from '@/services/speechService';
import { soundEffects } from '@/services/soundEffects';
import { STARTER_KART_THEMES } from '@/services/shopCatalog';
import type { KartThemeId } from '../suzuka_grand_prix/kartPresets';
import { getLeMansPhaseBadge } from '../suzuka_grand_prix/trackThemes';
import { generateTownLayout } from '../town_navigator/townGenerator';
import { layoutFromBlueprint, type TownBlueprint } from '../town_navigator/townBlueprint';
import { getPlayerColor } from '../town_navigator/multiplayer/useTownRoom';
import {
  buildCorridorGateRings,
  buildCorridorSpline,
  sampleCorridorFrame,
} from './engine/flightPhysics';
import {
  buildAllRangeArenaBeacons,
  buildCorridorGateOptions,
  buildSkyPromptDeck,
} from './engine/deckBuilder';
import {
  SkyRally3DStage,
  type SkyHudTelemetrySnapshot,
} from './engine/SkyRally3DStage';
import { SkyFlightControls } from './SkyFlightControls';
import { SkyRallySettingsModal } from './SkyRallySettingsModal';
import { SkyPreFlightSplash, type SkyLoadStage } from './SkyPreFlightSplash';
import {
  RING_PALETTE,
  resolveSkyAtmosphereSettings,
  type SkyAircraftPaintMode,
  type SkyAircraftType,
  type SkyFlightInput,
  type SkyGameSettings,
  type SkyPlanePose,
  type SkyPromptCard,
  type SkyRemotePlane,
  type SkyRingTarget,
} from './engine/types';

export interface SkyRallySoloProps {
  initialSettings: SkyGameSettings;
  aircraftType: SkyAircraftType;
  aircraftPaintMode?: SkyAircraftPaintMode;
  themeId: KartThemeId;
  customBlueprint?: TownBlueprint | null;
  onBackToHub: () => void;
}

interface AiWingmanState {
  id: string;
  nickname: string;
  color: string;
  aircraftType: SkyAircraftType;
  themeId: KartThemeId;
  angle: number;
  orbitRadius: number;
  altitude: number;
  angularSpeed: number;
  splineT: number;
  lateral: number;
  score: number;
}

export const SkyRallySolo: React.FC<SkyRallySoloProps> = ({
  initialSettings,
  aircraftType,
  aircraftPaintMode = 'original',
  themeId,
  customBlueprint = null,
  onBackToHub,
}) => {
  const { language } = useLanguage();
  const isJa = language === 'ja';
  const { activeSchool, activeGrade: selectedGrade } = useClassroom();
  const { isMuted } = useAudio();
  const { filteredWords } = useVocabulary();

  const [settings, setSettings] = useState<SkyGameSettings>(initialSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [townSeed, setTownSeed] = useState(
    () => customBlueprint?.ambientSeed ?? Math.floor(Math.random() * 900000) + 100000
  );
  const [phase, setPhase] = useState<'COUNTDOWN' | 'FLYING' | 'FINISHED'>('COUNTDOWN');
  const [countdownVal, setCountdownVal] = useState(3);
  const [timeLeftSec, setTimeLeftSec] = useState<number>(initialSettings.durationSec);
  const [isSceneReady, setIsSceneReady] = useState(false);
  const [loadStage, setLoadStage] = useState<SkyLoadStage>('town');
  const handleSceneReady = useCallback(() => setIsSceneReady(true), []);

  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [missCount, setMissCount] = useState(0);
  const [missedCards, setMissedCards] = useState<SkyPromptCard[]>([]);
  const [feedbackToast, setFeedbackToast] = useState<{
    seq: number;
    kind: 'CORRECT' | 'TURBULENCE';
    text: string;
  } | null>(null);
  const [effectSignal, setEffectSignal] = useState<{
    seq: number;
    kind: 'CORRECT' | 'TURBULENCE';
    x?: number;
    y?: number;
    z?: number;
  }>({ seq: 0, kind: 'CORRECT' });

  const [hudMetrics, setHudMetrics] = useState<SkyHudTelemetrySnapshot>({
    speed: 86,
    altitude: 32,
    boostCharge: 1,
    boosting: false,
    stalled: false,
    returningToZone: false,
    uTurning: false,
    x: 0,
    z: 72,
    heading: 0,
  });

  const inputRef = useRef<SkyFlightInput>({
    steerX: 0,
    steerY: 0,
    boost: false,
    uTurn: false,
    invertPitch: false,
  });

  const splineRef = useRef(buildCorridorSpline());

  // Deterministic Town Layout for landmark anchors (or custom Mayor Mode blueprint!)
  const townLayout = useMemo(
    () =>
      customBlueprint
        ? layoutFromBlueprint(customBlueprint, { schoolId: activeSchool || 'futakotamagawa' })
        : generateTownLayout(townSeed, { schoolId: activeSchool || 'futakotamagawa' }),
    [customBlueprint, townSeed, activeSchool]
  );

  // Build prompt deck from either active textbook unit or 3D town buildings
  const deck = useMemo(
    () =>
      buildSkyPromptDeck({
        source: settings.contentSource,
        vocabWords: filteredWords,
        activeGrade: selectedGrade,
        buildingsList: townLayout.buildingsList,
        seed: townSeed,
        maxCards: 24,
      }),
    [settings.contentSource, filteredWords, selectedGrade, townLayout.buildingsList, townSeed]
  );

  const [targetIndex, setTargetIndex] = useState(0);
  const currentTarget = deck[targetIndex % Math.max(1, deck.length)] || null;

  // Active 3D Sky Rings
  const [rings, setRings] = useState<SkyRingTarget[]>([]);
  const corridorGateRef = useRef<{ gateIndex: number; gateSplineT: number }>({
    gateIndex: 0,
    gateSplineT: 0.14,
  });
  const corridorSeedRef = useRef<number>(Math.floor(Math.random() * 0x7fffffff));
  const recentCorrectSlotsRef = useRef<number[]>([]);
  const correctLockRef = useRef<number>(0);
  const wrongRingLockRef = useRef<number>(0);

  // Auto-dismiss transient feedback toast after 1.8s
  useEffect(() => {
    if (!feedbackToast) return;
    const t = window.setTimeout(() => setFeedbackToast(null), 1800);
    return () => window.clearTimeout(t);
  }, [feedbackToast]);

  const speakCurrentTarget = useCallback(
    (card: SkyPromptCard | null) => {
      if (!card || isMuted) return;
      try {
        speechService.cancel();
        speechService.speak(card.english, { lang: 'en-US', rate: 0.9 });
      } catch {
        // Safely ignore Web Speech errors
      }
    },
    [isMuted]
  );

  // Initialize rings for Corridor or All-Range mode
  const spawnCorridorGate = useCallback(
    (gateIdx: number, splineT: number, targetCard: SkyPromptCard) => {
      const options = buildCorridorGateOptions(deck, targetCard, gateIdx, 4, {
        sessionSeed: corridorSeedRef.current,
        recentCorrectSlots: recentCorrectSlotsRef.current,
      });
      const winSlot = options.findIndex((o) => o.isCorrect);
      if (winSlot >= 0) {
        recentCorrectSlotsRef.current = [...recentCorrectSlotsRef.current.slice(-3), winSlot];
      }
      const gateRings = buildCorridorGateRings(
        splineRef.current,
        splineT,
        gateIdx,
        options,
        RING_PALETTE
      );
      corridorGateRef.current = { gateIndex: gateIdx, gateSplineT: splineT };
      setRings(gateRings);
    },
    [deck]
  );

  const initArenaBeacons = useCallback(
    (targetCard: SkyPromptCard, seedOffset: number, startIdx: number = 0) => {
      if (settings.persistentField && deck.length > 8) {
        const waveCards: SkyPromptCard[] = [];
        for (let i = 0; i < 8; i++) {
          waveCards.push(deck[(startIdx + i) % deck.length]);
        }
        setRings(buildAllRangeArenaBeacons(waveCards, targetCard.id, townSeed + seedOffset, 8));
        return;
      }
      const beacons = buildAllRangeArenaBeacons(deck, targetCard.id, townSeed + seedOffset, 8);
      setRings(beacons);
    },
    [deck, townSeed, settings.persistentField]
  );

  // Reset match cleanly whenever settings.flightMode, settings.contentSource, or townSeed resets
  const restartFlight = useCallback(
    (overrides?: number | { newSeed?: number; durationSec?: 60 | 90 | 120 | 180 }) => {
      const newSeed = typeof overrides === 'number' ? overrides : overrides?.newSeed;
      const nextDuration =
        typeof overrides === 'object' && overrides?.durationSec !== undefined
          ? overrides.durationSec
          : settings.durationSec;
      const nextSeed = newSeed ?? Math.floor(Math.random() * 900000) + 100000;
      setIsSceneReady(false);
      setLoadStage('town');
      setTownSeed(nextSeed);
      setPhase('COUNTDOWN');
      setCountdownVal(3);
      setTimeLeftSec(nextDuration);
      setScore(0);
      setStreak(0);
      setBestStreak(0);
      setCorrectCount(0);
      setMissCount(0);
      setMissedCards([]);
      setTargetIndex(0);
      setFeedbackToast(null);
      corridorGateRef.current = { gateIndex: 0, gateSplineT: 0.14 };
      corridorSeedRef.current = Math.floor(Math.random() * 0x7fffffff);
      recentCorrectSlotsRef.current = [];
      correctLockRef.current = 0;
      wrongRingLockRef.current = 0;
    },
    [settings.durationSec]
  );

  // Build initial rings whenever deck/mode/seed changes at match start
  useEffect(() => {
    if (deck.length === 0) return;
    const firstCard = deck[0];
    if (settings.flightMode === 'CORRIDOR') {
      spawnCorridorGate(0, 0.14, firstCard);
    } else {
      initArenaBeacons(firstCard, 0, 0);
    }
  }, [deck, settings.flightMode, spawnCorridorGate, initArenaBeacons]);

  // 3-2-1-GO Countdown (waits until 3D scene finishes warming up!)
  useEffect(() => {
    if (phase !== 'COUNTDOWN' || !isSceneReady) return;
    setCountdownVal(3);
    const t1 = window.setTimeout(() => setCountdownVal(2), 750);
    const t2 = window.setTimeout(() => setCountdownVal(1), 1500);
    const t3 = window.setTimeout(() => {
      setPhase('FLYING');
      if (!isMuted) {
        try {
          soundEffects.playCorrect();
        } catch {}
      }
      speakCurrentTarget(deck[0] || null);
    }, 2250);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [phase, isSceneReady, deck, isMuted, speakCurrentTarget]);

  // Match Countdown Timer (paused while Settings modal is open)
  useEffect(() => {
    if (phase !== 'FLYING' || settingsOpen) return;
    const iv = window.setInterval(() => {
      setTimeLeftSec((prev) => {
        if (prev <= 1) {
          setPhase('FINISHED');
          speechService.cancel();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(iv);
  }, [phase, settingsOpen]);

  // Lively AI Rival Wingmen so Solo flight feels alive like Katina / Corneria!
  const aiStateRef = useRef<AiWingmanState[]>([]);
  const [aiPlanes, setAiPlanes] = useState<SkyRemotePlane[]>([]);

  useEffect(() => {
    const names = ['Sora', 'Haru', 'Yuki', 'Ren', 'Hina', 'Kaito'];
    const types: SkyAircraftType[] = [
      'JET',
      'kenney_space:craft_racer',
      'zuujis:f15',
      'zuujis:concorde',
      'zuujis:spitfire',
      'kenney_space:craft_speederA',
    ];
    const count = Math.max(0, Math.min(6, settings.aiWingmenCount));
    aiStateRef.current = Array.from({ length: count }, (_, i) => ({
      id: `ai_${i}`,
      nickname: `${names[i % names.length]}`,
      color: getPlayerColor(`ai_${i}`, i + 2),
      aircraftType: types[i % types.length],
      themeId: (STARTER_KART_THEMES[(i + 1) % STARTER_KART_THEMES.length] || 'BLUE_LIGHTNING') as KartThemeId,
      angle: (i / Math.max(1, count)) * Math.PI * 2,
      orbitRadius: 48 + (i % 3) * 26,
      altitude: 25 + (i % 4) * 7,
      angularSpeed: (i % 2 === 0 ? 1 : -1) * (0.28 + (i % 3) * 0.07),
      splineT: (i * 0.14) % 1,
      lateral: (i - 2) * 5.5,
      score: 0,
    }));
  }, [settings.aiWingmenCount, townSeed]);

  useEffect(() => {
    if (phase !== 'FLYING' || settings.aiWingmenCount <= 0) {
      setAiPlanes([]);
      return;
    }
    const spline = splineRef.current;
    const iv = window.setInterval(() => {
      const dt = 0.2;
      const now = Date.now();
      const next: SkyRemotePlane[] = aiStateRef.current.map((bot) => {
        if (settings.flightMode === 'CORRIDOR') {
          bot.splineT = (bot.splineT + 0.028 * dt) % 1;
          const frame = sampleCorridorFrame(spline, bot.splineT);
          const lat = Math.sin(now * 0.001 + bot.angle) * 14;
          return {
            playerId: bot.id,
            nickname: bot.nickname,
            color: bot.color,
            aircraftType: bot.aircraftType,
            themeId: bot.themeId,
            x: frame.position.x + frame.right.x * lat,
            y: frame.position.y + Math.cos(now * 0.0013 + bot.angle) * 4,
            z: frame.position.z + frame.right.z * lat,
            heading: frame.heading,
            pitch: 0,
            roll: -Math.cos(now * 0.001 + bot.angle) * 0.35,
            speed: 23,
            boosting: false,
            score: bot.score,
            streak: 0,
            correctCount: 0,
            updatedAt: now,
          };
        }

        // All-Range graceful patrols across the 3D Town
        bot.angle += bot.angularSpeed * dt;
        const x = Math.cos(bot.angle) * bot.orbitRadius;
        const z = Math.sin(bot.angle) * bot.orbitRadius;
        const dx = -Math.sin(bot.angle) * bot.angularSpeed;
        const dz = Math.cos(bot.angle) * bot.angularSpeed;
        const heading = Math.atan2(-dx, -dz);
        return {
          playerId: bot.id,
          nickname: bot.nickname,
          color: bot.color,
          aircraftType: bot.aircraftType,
          themeId: bot.themeId,
          x,
          y: bot.altitude + Math.sin(now * 0.0015 + bot.angle) * 4,
          z,
          heading,
          pitch: 0,
          roll: bot.angularSpeed > 0 ? 0.32 : -0.32,
          speed: 22,
          boosting: false,
          score: bot.score,
          streak: 0,
          correctCount: 0,
          updatedAt: now,
        };
      });
      setAiPlanes(next);
    }, 200);
    return () => window.clearInterval(iv);
  }, [phase, settings.flightMode, settings.aiWingmenCount]);

  // Corridor missed-gate auto-advance (if plane flew past the gate without entering any ring)
  const handleCorridorProgress = useCallback(
    (splineT: number, _pose: SkyPlanePose) => {
      if (phase !== 'FLYING' || settings.flightMode !== 'CORRIDOR' || deck.length === 0) return;
      const { gateIndex, gateSplineT } = corridorGateRef.current;
      // Compute forward wrapped distance past gateSplineT
      let past = splineT - gateSplineT;
      if (past < -0.5) past += 1;
      if (past > 0.5) past -= 1;

      if (past > 0.032) {
        const nextGateIdx = gateIndex + 1;
        const nextTargetIdx = (targetIndex + 1) % deck.length;
        const nextCard = deck[nextTargetIdx];
        const nextT = (splineT + 0.14) % 1;
        setStreak(0);
        setTargetIndex(nextTargetIdx);
        spawnCorridorGate(nextGateIdx, nextT, nextCard);
        speakCurrentTarget(nextCard);
      }
    },
    [phase, settings.flightMode, deck, targetIndex, spawnCorridorGate, speakCurrentTarget]
  );

  // Handle flying through a 3D Sky-Ring!
  const handleRingTriggered = useCallback(
    (ring: SkyRingTarget) => {
      if (phase !== 'FLYING' || deck.length === 0) return;
      const now = performance.now();

      if (ring.isCorrect) {
        const nextStreak = streak + 1;
        const bonus = 100 + Math.min(nextStreak - 1, 5) * 30;
        setScore((s) => s + bonus);
        setStreak(nextStreak);
        setBestStreak((b) => Math.max(b, nextStreak));
        setCorrectCount((c) => c + 1);
        setEffectSignal((prev) => ({
          seq: prev.seq + 1,
          kind: 'CORRECT',
          x: ring.x,
          y: ring.y,
          z: ring.z,
        }));
        setFeedbackToast({
          seq: Date.now(),
          kind: 'CORRECT',
          text: `+${bonus} ${ring.labelEn}!`,
        });

        if (!isMuted) {
          try {
            soundEffects.playCorrect();
          } catch {}
        }

        const nextTargetIdx = (targetIndex + 1) % deck.length;
        const nextCard = deck[nextTargetIdx];
        setTargetIndex(nextTargetIdx);

        if (settings.flightMode === 'CORRIDOR') {
          const nextGateIdx = corridorGateRef.current.gateIndex + 1;
          const nextT = ((ring.splineT ?? corridorGateRef.current.gateSplineT) + 0.145) % 1;
          spawnCorridorGate(nextGateIdx, nextT, nextCard);
        } else if (settings.persistentField) {
          // Persistent spatial memory field! Keep beacons in place, swap which one is correct!
          setRings((prev) => {
            const hasNext = prev.some((b) => b.cardId === nextCard.id);
            if (!hasNext) {
              return buildAllRangeArenaBeacons(deck, nextCard.id, townSeed + nextTargetIdx * 31, 8);
            }
            return prev.map((b) => ({
              ...b,
              isCorrect: b.cardId === nextCard.id,
              state: 'ACTIVE',
            }));
          });
        } else {
          initArenaBeacons(nextCard, nextTargetIdx * 43);
        }

        window.setTimeout(() => speakCurrentTarget(nextCard), 450);
      } else {
        // Wrong Ring -> Harmless Turbulence Cloud + 2.3s slowdown + replay correct word!
        if (now - wrongRingLockRef.current < 1600) return;
        wrongRingLockRef.current = now;
        setStreak(0);
        setMissCount((m) => m + 1);
        if (currentTarget) {
          setMissedCards((prev) =>
            prev.some((c) => c.id === currentTarget.id) ? prev : [...prev, currentTarget]
          );
        }
        setEffectSignal((prev) => ({
          seq: prev.seq + 1,
          kind: 'TURBULENCE',
          x: ring.x,
          y: ring.y,
          z: ring.z,
        }));
        setFeedbackToast({
          seq: Date.now(),
          kind: 'TURBULENCE',
          text: isJa ? `💨 らんきりゅう！(${ring.labelEn})` : `💨 Turbulence! (${ring.labelEn})`,
        });
        setRings((prev) =>
          prev.map((r) => (r.id === ring.id ? { ...r, state: 'TURBULENCE' } : r))
        );
        if (!isMuted) {
          try {
            soundEffects.playIncorrect();
          } catch {}
        }
        window.setTimeout(() => speakCurrentTarget(currentTarget), 450);
      }
    },
    [
      phase,
      deck,
      streak,
      isMuted,
      targetIndex,
      settings.flightMode,
      settings.persistentField,
      spawnCorridorGate,
      initArenaBeacons,
      townSeed,
      speakCurrentTarget,
      currentTarget,
      isJa,
    ]
  );

  // POST-FLIGHT DEBRIEF (Landscape 2-Column Layout — fits inside 100dvh!)
  if (phase === 'FINISHED') {
    const totalAttempts = correctCount + missCount;
    const accuracy = totalAttempts > 0 ? Math.round((correctCount / totalAttempts) * 100) : 100;

    return (
      <div className="h-[100dvh] w-full bg-gradient-to-br from-sky-50 via-indigo-50 to-amber-50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 text-slate-900 dark:text-white flex flex-col overflow-hidden select-none">
        <header className="px-5 py-3 bg-white/90 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <Trophy className="w-6 h-6 text-amber-500 shrink-0" />
            <h1 className="font-black text-lg sm:text-xl truncate">
              {isJa ? (
                <>
                  フライト<ruby>完了<rt>かんりょう</rt></ruby>！
                </>
              ) : (
                'Flight Complete!'
              )}
            </h1>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-nowrap">
            <button
              type="button"
              onClick={() => restartFlight()}
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-black text-sm flex items-center gap-1.5 shadow transition"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{isJa ? 'もう1回飛ぶ' : 'Fly Again'}</span>
            </button>
            <button
              type="button"
              onClick={onBackToHub}
              className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 font-black text-sm transition"
            >
              {isJa ? 'ハンガーへ' : 'Hangar'}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-5 overflow-y-auto items-stretch">
          {/* Left Wing: Score & Stats */}
          <div className="md:col-span-6 rounded-3xl bg-white dark:bg-slate-900 border-2 border-sky-300/60 dark:border-sky-700/60 p-6 shadow-xl flex flex-col justify-between">
            <div>
              <div className="text-xs font-black uppercase tracking-wider text-sky-600 dark:text-sky-400">
                {settings.flightMode === 'CORRIDOR'
                  ? isJa
                    ? 'スカイハイウェイ結果'
                    : 'CORRIDOR RALLY RESULT'
                  : isJa
                  ? 'オールレンジ争奪戦 結果'
                  : 'ALL-RANGE SCRAMBLE RESULT'}
              </div>
              <div className="mt-2 text-5xl sm:text-6xl font-black text-transparent bg-clip-text bg-gradient-to-r from-sky-500 to-indigo-600">
                {score.toLocaleString()} <span className="text-xl text-slate-400">pts</span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 my-5">
              <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 p-3 text-center">
                <div className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400">
                  {correctCount}
                </div>
                <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  {isJa ? 'せいかい' : 'Rings Hit'}
                </div>
              </div>
              <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 p-3 text-center">
                <div className="text-2xl sm:text-3xl font-black text-amber-600 dark:text-amber-400">
                  {bestStreak}
                </div>
                <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  {isJa ? 'さいだい連続' : 'Best Streak'}
                </div>
              </div>
              <div className="rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 p-3 text-center">
                <div className="text-2xl sm:text-3xl font-black text-indigo-600 dark:text-indigo-400">
                  {accuracy}%
                </div>
                <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  {isJa ? 'せいかい率' : 'Accuracy'}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const nextMode = settings.flightMode === 'CORRIDOR' ? 'ALL_RANGE' : 'CORRIDOR';
                setSettings((s) => ({ ...s, flightMode: nextMode }));
                restartFlight();
              }}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-indigo-600 to-sky-600 text-white font-black text-sm shadow-lg transition hover:brightness-110"
            >
              {settings.flightMode === 'CORRIDOR'
                ? isJa
                  ? '🧭 次はオールレンジ争奪戦に挑戦！'
                  : '🧭 Try 360° All-Range Scramble Next!'
                : isJa
                ? '✈️ 次はスカイハイウェイに挑戦！'
                : '✈️ Try Corridor Sky Rally Next!'}
            </button>
          </div>

          {/* Right Wing: Review Missed Words with 1-Tap Audio */}
          <div className="md:col-span-6 rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 p-6 shadow-xl flex flex-col">
            <h2 className="font-black text-base sm:text-lg mb-3">
              {missedCards.length === 0
                ? isJa
                  ? '🌟 パーフェクトフライト！'
                  : '🌟 Flawless Flight!'
                : isJa
                ? '🔊 まちがえた単語を復習しよう'
                : '🔊 Review Words (Tap to Listen)'}
            </h2>
            {missedCards.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center text-slate-500 dark:text-slate-400 gap-2">
                <span className="text-5xl">🏅</span>
                <p className="font-bold text-sm">
                  {isJa
                    ? 'らんきりゅうゼロ！すごいパイロットだね！'
                    : 'Zero turbulence clouds hit—ace pilot work!'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 overflow-y-auto pr-1">
                {missedCards.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => speakCurrentTarget(c)}
                    className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-sky-400 flex items-center gap-2.5 text-left transition"
                  >
                    <Volume2 className="w-5 h-5 text-sky-500 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-black text-sm truncate">{c.english}</div>
                      <div className="text-xs font-bold text-slate-500 dark:text-slate-400 truncate">
                        {c.japanese}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  const soloAtmo = resolveSkyAtmosphereSettings(settings);
  const leMansProgress =
    phase === 'COUNTDOWN'
      ? 0
      : Math.max(0, Math.min(1, (settings.durationSec - timeLeftSec) / Math.max(1, settings.durationSec)));
  const phaseBadge =
    soloAtmo.timeOfDay === 'LE_MANS_CYCLE' ? getLeMansPhaseBadge(leMansProgress) : null;

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-slate-950 select-none">
      {/* 3D Town Sky Stage */}
      <SkyRally3DStage
        townSeed={townSeed}
        customLayout={customBlueprint ? townLayout : null}
        schoolId={activeSchool || 'futakotamagawa'}
        flightMode={settings.flightMode}
        promptMode={settings.promptMode}
        weather={settings.weather}
        timeOfDay={soloAtmo.timeOfDay}
        cloudCover={soloAtmo.cloudCover}
        precipitation={soloAtmo.precipitation}
        leMansProgress={leMansProgress}
        cameraMode="PILOT_CHASE"
        inputRef={inputRef}
        aircraftType={aircraftType}
        aircraftPaintMode={aircraftPaintMode}
        themeId={themeId}
        rings={rings}
        remotePlanes={aiPlanes}
        isFlying={phase === 'FLYING' && !settingsOpen}
        lowPower={false}
        showRadarHint={settings.showRadarHint}
        onRingTriggered={handleRingTriggered}
        onCorridorProgress={handleCorridorProgress}
        onHudMetrics={setHudMetrics}
        effectSignal={effectSignal}
        showRadar={true}
        onLoadProgress={setLoadStage}
        onSceneReady={handleSceneReady}
      />

      {/* TOP ZERO-SHIFT FLIGHT HUD BAR (Balanced 3-track grid keeps prompt pixel-centered) */}
      <div className="absolute top-2 left-2 right-2 sm:top-3 sm:left-3 sm:right-3 z-20 grid grid-cols-[1fr_auto_1fr] items-center gap-2 pointer-events-none">
        {/* Left: Back, Speed/Alt & Le Mans Phase Badge */}
        <div className="flex items-center gap-1.5 pointer-events-auto justify-self-start">
          <button
            type="button"
            onClick={() => {
              speechService.cancel();
              onBackToHub();
            }}
            className="h-10 px-3 rounded-xl bg-slate-950/70 hover:bg-slate-900 text-white border border-white/25 backdrop-blur-md font-black text-xs flex items-center gap-1.5 shadow-lg transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">{isJa ? 'もどる' : 'Exit'}</span>
          </button>
          <div className="hidden md:flex items-center gap-2 px-3 h-10 rounded-xl bg-slate-950/65 text-sky-200 border border-sky-400/30 backdrop-blur-md text-xs font-black whitespace-nowrap">
            <span>{hudMetrics.speed} km/h</span>
            <span className="text-white/30">|</span>
            <span>ALT {hudMetrics.altitude}m</span>
            {phaseBadge && (
              <>
                <span className="text-white/30">|</span>
                <span className="text-amber-300">
                  {phaseBadge.emoji} {isJa ? phaseBadge.labelJa : phaseBadge.labelEn}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Center: Target English Prompt Banner (Clickable to Replay Audio!) */}
        {currentTarget ? (
          <button
            type="button"
            onClick={() => speakCurrentTarget(currentTarget)}
            className="pointer-events-auto min-w-[200px] sm:min-w-[300px] max-w-[440px] px-4 py-1.5 sm:py-2 rounded-2xl bg-slate-950/80 hover:bg-slate-900/90 border-2 border-amber-400/90 shadow-2xl backdrop-blur-md flex items-center justify-center gap-2.5 text-white transition active:scale-95 justify-self-center"
          >
            {settings.promptMode === 'PIC_TO_WORD' && currentTarget.imageUrl ? (
              <img
                src={currentTarget.imageUrl}
                alt={currentTarget.english}
                className="w-10 h-10 sm:w-12 sm:h-12 object-contain rounded-lg bg-white p-0.5 shrink-0"
              />
            ) : (
              <Volume2 className="w-5 h-5 sm:w-6 sm:h-6 text-amber-300 shrink-0 animate-pulse" />
            )}
            <div className="min-w-0 text-center">
              <div className="font-black text-base sm:text-xl md:text-2xl truncate leading-tight">
                {settings.promptMode === 'AUDIO_ONLY_TO_PIC'
                  ? isJa
                    ? '🔊 英語をきいてね！'
                    : '🔊 Listen Carefully!'
                  : settings.promptMode === 'PIC_TO_WORD'
                  ? isJa
                    ? 'この絵の英語リングへ！'
                    : 'Find the Word Ring!'
                  : currentTarget.english}
              </div>
            </div>
          </button>
        ) : (
          <div />
        )}

        {/* Right: Score, Streak, Timer & Settings */}
        <div className="flex items-center gap-1.5 pointer-events-auto justify-self-end flex-nowrap">
          <div className="h-10 px-3 rounded-xl bg-slate-950/75 border border-white/25 backdrop-blur-md text-white font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg">
            <span className="text-amber-300">{score}</span>
            {streak >= 2 && (
              <span className="flex items-center gap-0.5 text-orange-400">
                <Flame className="w-3.5 h-3.5 fill-current" />
                {streak}
              </span>
            )}
            <span className="text-white/30">|</span>
            <span className={timeLeftSec <= 10 ? 'text-rose-400 animate-pulse' : 'text-sky-300'}>
              {timeLeftSec}s
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="h-10 w-10 rounded-xl bg-slate-950/75 hover:bg-slate-900 text-white border border-white/25 backdrop-blur-md flex items-center justify-center shadow-lg transition"
            aria-label="Flight Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Returning to Sky Zone Warning (Classic Star Fox All-Range Boundary!) */}
      {hudMetrics.returningToZone && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20 px-4 py-1.5 rounded-full bg-amber-500/95 text-slate-950 font-black text-xs sm:text-sm shadow-xl animate-pulse pointer-events-none">
          ⚠️ {isJa ? 'エリアにもどっています…' : 'RETURNING TO SKY ZONE!'}
        </div>
      )}

      {/* Ring Hit / Turbulence Toast */}
      {feedbackToast && (
        <div
          key={feedbackToast.seq}
          className={`absolute top-24 left-1/2 -translate-x-1/2 z-20 px-5 py-2 rounded-2xl font-black text-sm sm:text-base shadow-2xl pointer-events-none animate-in zoom-in-95 fade-in duration-150 ${
            feedbackToast.kind === 'CORRECT'
              ? 'bg-emerald-500 text-slate-950 border-2 border-white'
              : 'bg-slate-800/95 text-slate-100 border-2 border-slate-400'
          }`}
        >
          {feedbackToast.kind === 'CORRECT' && <Zap className="w-4 h-4 inline mr-1 fill-current" />}
          {feedbackToast.text}
        </div>
      )}

      {/* 3-2-1-GO Overlay */}
      {phase === 'COUNTDOWN' && isSceneReady && (
        <div className="absolute inset-0 z-30 bg-slate-950/45 backdrop-blur-[2px] flex items-center justify-center pointer-events-none">
          <div className="text-center">
            <div className="text-7xl sm:text-9xl font-black text-amber-300 drop-shadow-[0_6px_24px_rgba(0,0,0,0.65)] animate-bounce">
              {countdownVal}
            </div>
            <div className="mt-2 px-4 py-1 rounded-full bg-slate-950/75 text-white font-black text-sm sm:text-base">
              {settings.flightMode === 'CORRIDOR'
                ? isJa
                  ? '✈️ スカイハイウェイ出発！'
                  : '✈️ CORRIDOR SKY RALLY!'
                : isJa
                ? '🧭 オールレンジ争奪戦！'
                : '🧭 360° ALL-RANGE SCRAMBLE!'}
            </div>
          </div>
        </div>
      )}

      {/* Pre-Flight Loading Splash (covers scene while 3D town builds & shaders compile) */}
      {!isSceneReady && (
        <SkyPreFlightSplash
          stage={loadStage}
          flightMode={settings.flightMode}
          aircraftType={aircraftType}
          language={language}
        />
      )}

      {/* iPad & Keyboard Flight Controls */}
      <SkyFlightControls
        inputRef={inputRef}
        flightMode={settings.flightMode}
        boostCharge={hudMetrics.boostCharge}
        boosting={hudMetrics.boosting}
        stalled={hudMetrics.stalled}
        onReplayAudio={() => speakCurrentTarget(currentTarget)}
        language={language}
      />

      <SkyRallySettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onChange={(partial) => {
          setSettings((prev) => ({ ...prev, ...partial }));
          if (partial.flightMode || partial.contentSource || partial.durationSec) {
            restartFlight(partial.durationSec !== undefined ? { durationSec: partial.durationSec } : undefined);
          }
        }}
        lang={language}
      />
    </div>
  );
};
