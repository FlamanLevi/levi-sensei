import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Flame, Trophy, Volume2, Zap } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useAudio } from '@/context/AudioContext';
import { speechService } from '@/services/speechService';
import { soundEffects } from '@/services/soundEffects';
import { getServerTime } from '@/services/rtdbSafe';
import { getSavedStudentProfile } from '@/services/studentProfile';
import type { KartThemeId } from '../suzuka_grand_prix/kartPresets';
import { resolveExternalAircraftSpec } from '../asset_catalog/cc0AircraftManifest';
import { useSkyRoom } from './multiplayer/useSkyRoom';
import { buildCorridorGateOptions } from './engine/deckBuilder';
import { buildCorridorGateRings, buildCorridorSpline } from './engine/flightPhysics';
import {
  SkyRally3DStage,
  type SkyHudTelemetrySnapshot,
} from './engine/SkyRally3DStage';
import { SkyFlightControls } from './SkyFlightControls';
import { SkyPreFlightSplash, type SkyLoadStage } from './SkyPreFlightSplash';
import {
  RING_PALETTE,
  resolveSkyAtmosphereSettings,
  type SkyAircraftPaintMode,
  type SkyAircraftType,
  type SkyFlightInput,
  type SkyPlanePose,
  type SkyPromptCard,
  type SkyRingTarget,
} from './engine/types';

function isValidAircraftId(id: string | null | undefined): id is SkyAircraftType {
  if (!id) return false;
  if (id === 'JET' || id === 'PROP' || id === 'PAPER') return true;
  return Boolean(resolveExternalAircraftSpec(id));
}

export interface SkyRallyStudentContainerProps {
  roomCode: string;
  playerId: string;
  nickname: string;
  onExit: () => void;
}

export const SkyRallyStudentContainer: React.FC<SkyRallyStudentContainerProps> = ({
  roomCode,
  playerId,
  nickname,
  onExit,
}) => {
  const { language } = useLanguage();
  const isJa = language === 'ja';
  const { isMuted } = useAudio();

  const { room, skyState, remotePlanes, pushTelemetry, submitRingClaim } = useSkyRoom({
    role: 'STUDENT',
    roomCode,
    playerId,
  });

  // Load student's saved aircraft (starter or unlocked VIP Hangar GLB) & Suzuka kart livery
  const [aircraftType] = useState<SkyAircraftType>(() => {
    const profileId = getSavedStudentProfile()?.equipped?.aircraftId;
    if (isValidAircraftId(profileId)) return profileId;
    const saved = localStorage.getItem('skyRallyAircraftType');
    if (isValidAircraftId(saved)) return saved;
    return 'JET';
  });
  const [aircraftPaintMode] = useState<SkyAircraftPaintMode>(() => {
    return localStorage.getItem('skyRallyPaintMode') === 'clean' ? 'clean' : 'original';
  });
  const [themeId] = useState<KartThemeId>(() => {
    return (localStorage.getItem('suzukaKartTheme') as KartThemeId) || 'RED_COMET';
  });

  const [nowMs, setNowMs] = useState(() => getServerTime());
  const [isSceneReady, setIsSceneReady] = useState(false);
  const [loadStage, setLoadStage] = useState<SkyLoadStage>('town');
  const handleSceneReady = useCallback(() => setIsSceneReady(true), []);

  useEffect(() => {
    setIsSceneReady(false);
    setLoadStage('town');
  }, [skyState?.townSeed]);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [personalTargetIdx, setPersonalTargetIdx] = useState(0);
  const [claimedTargetSerial, setClaimedTargetSerial] = useState<number>(-1);
  const [corridorRings, setCorridorRings] = useState<SkyRingTarget[]>([]);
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
  const corridorGateRef = useRef({ gateIndex: 0, gateSplineT: 0.14 });
  const corridorSeedRef = useRef<number>(Math.floor(Math.random() * 0x7fffffff));
  const recentCorrectSlotsRef = useRef<number[]>([]);
  const correctLockRef = useRef<number>(0);
  const wrongLockRef = useRef(0);
  const lastRoundStartedAtRef = useRef<number | null>(null);
  const lastSpokenKeyRef = useRef<string>('');

  // Auto-dismiss transient feedback toast after 1.8s
  useEffect(() => {
    if (!feedbackToast) return;
    const t = window.setTimeout(() => setFeedbackToast(null), 1800);
    return () => window.clearTimeout(t);
  }, [feedbackToast]);

  // Unique deterministic spawn angle per student so planes don't stack at takeoff
  const spawnAngleRad = useMemo(() => {
    let h = 0;
    for (let i = 0; i < playerId.length; i++) h = (h * 31 + playerId.charCodeAt(i)) | 0;
    return (Math.abs(h) % 360) * (Math.PI / 180);
  }, [playerId]);

  useEffect(() => {
    soundEffects.setQuietClassroomMode(true);
    return () => soundEffects.setQuietClassroomMode(false);
  }, []);

  useEffect(() => {
    const iv = window.setInterval(() => setNowMs(getServerTime()), 250);
    return () => window.clearInterval(iv);
  }, []);

  const settings = skyState?.settings;
  const deck = skyState?.deck || [];
  const isPersonal =
    settings?.flightMode === 'CORRIDOR' || settings?.scrambleRule === 'PERSONAL_SCRAMBLE';
  const currentTargetSerial = skyState?.targetSerial ?? skyState?.sharedTargetIndex ?? 0;
  const activeTargetIdx = isPersonal
    ? personalTargetIdx % Math.max(1, deck.length)
    : (skyState?.sharedTargetIndex || 0) % Math.max(1, deck.length);
  const currentTarget = deck[activeTargetIdx] || null;

  const speakPrompt = useCallback(
    (text?: string) => {
      if (!text || isMuted) return;
      try {
        speechService.cancel();
        speechService.speak(text, { lang: 'en-US', rate: 0.9 });
      } catch {}
    },
    [isMuted]
  );

  // Reset local flight state cleanly on entering LOBBY or starting a new round (new startedAt)
  useEffect(() => {
    if (!skyState) return;
    const isLobby = skyState.phase === 'LOBBY';
    const isNewRound =
      skyState.phase === 'FLYING' &&
      skyState.startedAt !== null &&
      skyState.startedAt !== lastRoundStartedAtRef.current;

    if (!isLobby && !isNewRound) return;
    if (isNewRound) {
      lastRoundStartedAtRef.current = skyState.startedAt;
    } else if (isLobby) {
      lastRoundStartedAtRef.current = null;
    }

    setScore(0);
    setStreak(0);
    setCorrectCount(0);
    setClaimedTargetSerial(-1);
    setFeedbackToast(null);
    corridorGateRef.current = { gateIndex: 0, gateSplineT: 0.14 };
    corridorSeedRef.current = Math.floor(Math.random() * 0x7fffffff);
    recentCorrectSlotsRef.current = [];
    correctLockRef.current = 0;
    wrongLockRef.current = 0;
    lastSpokenKeyRef.current = '';

    if (isNewRound && skyState.deck && skyState.deck.length > 0) {
      if (
        skyState.settings.flightMode === 'ALL_RANGE' &&
        skyState.settings.scrambleRule === 'PERSONAL_SCRAMBLE' &&
        skyState.arenaBeacons &&
        skyState.arenaBeacons.length > 0
      ) {
        const beaconIds = new Set(skyState.arenaBeacons.map((b) => b.cardId));
        const validIndices = skyState.deck
          .map((c, idx) => (beaconIds.has(c.id) ? idx : -1))
          .filter((idx) => idx >= 0);
        if (validIndices.length > 0) {
          setPersonalTargetIdx(validIndices[Math.floor(Math.random() * validIndices.length)]);
        } else {
          setPersonalTargetIdx(0);
        }
      } else {
        setPersonalTargetIdx(Math.floor(Math.random() * Math.min(6, skyState.deck.length)));
      }
    }
  }, [skyState?.phase, skyState?.startedAt, skyState?.settings?.flightMode, skyState?.settings?.scrambleRule, skyState?.deck, skyState?.arenaBeacons]);

  // Safety guard: ensure PERSONAL_SCRAMBLE target always exists in active arenaBeacons
  useEffect(() => {
    if (
      !skyState ||
      skyState.phase !== 'FLYING' ||
      settings?.flightMode !== 'ALL_RANGE' ||
      settings?.scrambleRule !== 'PERSONAL_SCRAMBLE' ||
      deck.length === 0 ||
      !skyState.arenaBeacons ||
      skyState.arenaBeacons.length === 0
    ) {
      return;
    }
    const beaconIds = new Set(skyState.arenaBeacons.map((b) => b.cardId));
    const currentCard = deck[personalTargetIdx % deck.length];
    if (!currentCard || !beaconIds.has(currentCard.id)) {
      const validIndices = deck
        .map((c, idx) => (beaconIds.has(c.id) ? idx : -1))
        .filter((idx) => idx >= 0);
      if (validIndices.length > 0) {
        setPersonalTargetIdx(validIndices[Math.floor(Math.random() * validIndices.length)]);
      }
    }
  }, [skyState?.phase, skyState?.arenaBeacons, settings?.flightMode, settings?.scrambleRule, deck, personalTargetIdx]);

  // Helper to build a randomized Corridor gate and record its winning lane
  const makeCorridorGate = useCallback(
    (targetCard: SkyPromptCard, gateIdx: number, splineT: number) => {
      const opts = buildCorridorGateOptions(deck, targetCard, gateIdx, 4, {
        sessionSeed: corridorSeedRef.current,
        recentCorrectSlots: recentCorrectSlotsRef.current,
      });
      const winSlot = opts.findIndex((o) => o.isCorrect);
      if (winSlot >= 0) {
        recentCorrectSlotsRef.current = [...recentCorrectSlotsRef.current.slice(-3), winSlot];
      }
      corridorGateRef.current = { gateIndex: gateIdx, gateSplineT: splineT };
      setCorridorRings(buildCorridorGateRings(splineRef.current, splineT, gateIdx, opts, RING_PALETTE));
    },
    [deck]
  );

  // Initialize Corridor Gate 0 when flight starts
  useEffect(() => {
    if (!skyState || skyState.phase !== 'FLYING' || deck.length === 0) return;
    if (settings?.flightMode !== 'CORRIDOR') return;
    const card = deck[personalTargetIdx % deck.length];
    makeCorridorGate(card, 0, 0.14);
  }, [skyState?.phase, skyState?.startedAt, settings?.flightMode, deck.length]);

  // Auto-speak initial target once countdown reaches GO in personal modes (CORRIDOR & PERSONAL_SCRAMBLE)
  useEffect(() => {
    if (!skyState || skyState.phase !== 'FLYING' || !isPersonal || !currentTarget) return;
    if (skyState.startedAt && nowMs < skyState.startedAt) return;
    const key = `${skyState.startedAt ?? 0}:${activeTargetIdx}:${corridorGateRef.current.gateIndex}`;
    if (lastSpokenKeyRef.current === key) return;
    lastSpokenKeyRef.current = key;
    speakPrompt(currentTarget.english);
  }, [skyState?.phase, skyState?.startedAt, isPersonal, currentTarget, activeTargetIdx, nowMs, speakPrompt]);

  // All-Range Rings synced from Host's shared arenaBeacons
  const allRangeRings: SkyRingTarget[] = useMemo(() => {
    if (!skyState || !skyState.arenaBeacons || deck.length === 0) return [];
    const cardMap = new Map(deck.map((c) => [c.id, c]));
    const targetId = currentTarget?.id;
    const inGrace =
      !isPersonal && !!(skyState.graceWindowEndsAt && nowMs < skyState.graceWindowEndsAt);
    const alreadyClaimedShared = !isPersonal && claimedTargetSerial === currentTargetSerial;

    return skyState.arenaBeacons.map((b) => {
      const card = cardMap.get(b.cardId);
      const isCorrect = b.cardId === targetId;
      return {
        id: b.id,
        cardId: b.cardId,
        labelEn: card?.english || b.cardId,
        labelJa: card?.japanese || '',
        imageUrl: card?.imageUrl,
        shapeIndex: b.shapeIndex,
        colorHex: b.colorHex,
        x: b.x,
        y: b.y,
        z: b.z,
        yaw: Math.atan2(b.x, b.z),
        radius: 7.5,
        isCorrect,
        isLandmark: b.isLandmark,
        buildingId: b.buildingId,
        state:
          isCorrect && alreadyClaimedShared
            ? 'CLAIMED'
            : isCorrect && inGrace
            ? 'GRACE_CLOSING'
            : 'ACTIVE',
      };
    });
  }, [skyState, deck, currentTarget, isPersonal, nowMs, claimedTargetSerial, currentTargetSerial]);

  const activeRings = settings?.flightMode === 'CORRIDOR' ? corridorRings : allRangeRings;

  const handleCorridorProgress = useCallback(
    (splineT: number, _pose: SkyPlanePose) => {
      if (settings?.flightMode !== 'CORRIDOR' || deck.length === 0) return;
      const { gateIndex, gateSplineT } = corridorGateRef.current;
      let past = splineT - gateSplineT;
      if (past < -0.5) past += 1;
      if (past > 0.5) past -= 1;

      if (past > 0.032) {
        const nextIdx = (personalTargetIdx + 1) % deck.length;
        const nextCard = deck[nextIdx];
        const nextGateIdx = gateIndex + 1;
        const nextT = (splineT + 0.145) % 1;
        setStreak(0);
        setPersonalTargetIdx(nextIdx);
        makeCorridorGate(nextCard, nextGateIdx, nextT);
        lastSpokenKeyRef.current = `${skyState?.startedAt ?? 0}:${nextIdx}:${nextGateIdx}`;
        speakPrompt(nextCard.english);
      }
    },
    [settings?.flightMode, deck, personalTargetIdx, makeCorridorGate, skyState?.startedAt, speakPrompt]
  );

  const handleRingTriggered = useCallback(
    (ring: SkyRingTarget) => {
      if (!skyState || skyState.phase !== 'FLYING' || !currentTarget) return;
      const now = performance.now();

      if (ring.isCorrect) {
        if (!isPersonal && claimedTargetSerial === currentTargetSerial) return;
        if (isPersonal) {
          if (now - correctLockRef.current < 350) return;
          correctLockRef.current = now;
        }

        const isFirstStrike = !isPersonal && !skyState.firstStrikeBy;
        const nextStreak = streak + 1;
        const pts = (isFirstStrike ? 300 : 150) + Math.min(nextStreak - 1, 4) * 25;
        const nextScore = score + pts;
        const nextCorrect = correctCount + 1;

        setScore(nextScore);
        setStreak(nextStreak);
        setCorrectCount(nextCorrect);
        if (!isPersonal) {
          setClaimedTargetSerial(currentTargetSerial);
        }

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
          text: isFirstStrike ? `👑 FIRST! +${pts}` : `+${pts} ${ring.labelEn}!`,
        });

        void submitRingClaim({
          targetIndex: activeTargetIdx,
          targetSerial: currentTargetSerial,
          cardId: ring.cardId,
          isCorrect: true,
          score: nextScore,
          streak: nextStreak,
          correctCount: nextCorrect,
          nickname,
          claimedAt: getServerTime(),
        });

        if (settings?.flightMode === 'CORRIDOR') {
          const nextIdx = (personalTargetIdx + 1) % deck.length;
          const nextCard = deck[nextIdx];
          const nextGateIdx = corridorGateRef.current.gateIndex + 1;
          const nextT = ((ring.splineT ?? corridorGateRef.current.gateSplineT) + 0.145) % 1;
          setPersonalTargetIdx(nextIdx);
          makeCorridorGate(nextCard, nextGateIdx, nextT);
          lastSpokenKeyRef.current = `${skyState.startedAt ?? 0}:${nextIdx}:${nextGateIdx}`;
          window.setTimeout(() => speakPrompt(nextCard.english), 350);
        } else if (isPersonal && deck.length > 0) {
          // Pick a next card that exists in the arena beacons
          const beaconIds = skyState.arenaBeacons.map((b) => b.cardId);
          const nextCandidates = deck
            .map((c, idx) => ({ c, idx }))
            .filter(({ c }) => beaconIds.includes(c.id) && c.id !== currentTarget.id);
          if (nextCandidates.length > 0) {
            const pick = nextCandidates[Math.floor(Math.random() * nextCandidates.length)];
            setPersonalTargetIdx(pick.idx);
            lastSpokenKeyRef.current = `${skyState.startedAt ?? 0}:${pick.idx}:${corridorGateRef.current.gateIndex}`;
            speakPrompt(pick.c.english);
          }
        }
      } else {
        if (now - wrongLockRef.current < 1800) return;
        wrongLockRef.current = now;
        setStreak(0);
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
      }
    },
    [
      skyState,
      currentTarget,
      isPersonal,
      claimedTargetSerial,
      currentTargetSerial,
      streak,
      score,
      correctCount,
      submitRingClaim,
      activeTargetIdx,
      nickname,
      settings?.flightMode,
      personalTargetIdx,
      deck,
      makeCorridorGate,
      speakPrompt,
      isJa,
    ]
  );

  const handleTelemetrySample = useCallback(
    (pose: SkyPlanePose) => {
      pushTelemetry(pose, {
        nickname,
        aircraftType,
        themeId,
        score,
        streak,
        correctCount,
      });
    },
    [pushTelemetry, nickname, aircraftType, themeId, score, streak, correctCount]
  );

  if (!skyState || !settings) {
    return (
      <div className="relative h-[100dvh] w-full bg-slate-950 overflow-hidden">
        <SkyPreFlightSplash
          stage="town"
          flightMode="CORRIDOR"
          aircraftType={aircraftType}
          language={language}
        />
      </div>
    );
  }

  // FINISHED SCREEN (Landscape 2-Column)
  if (skyState.phase === 'FINISHED') {
    const allScores = [
      ...remotePlanes.map((p) => ({ id: p.playerId, nickname: p.nickname, score: p.score })),
      { id: playerId, nickname, score },
    ].sort((a, b) => b.score - a.score);
    const myRank = allScores.findIndex((p) => p.id === playerId) + 1;

    return (
      <div className="h-[100dvh] w-full bg-gradient-to-br from-slate-950 via-sky-950 to-indigo-950 text-white flex items-center justify-center p-4 select-none">
        <div className="w-full max-w-3xl rounded-3xl bg-slate-900/90 border-2 border-sky-400/60 p-6 sm:p-8 shadow-2xl grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
          <div className="text-center md:text-left space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400 text-slate-950 font-black text-xs">
              <Trophy className="w-4 h-4" />
              <span>{isJa ? `第 ${myRank} 位！` : `RANK #${myRank}`}</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-black">{nickname}</h2>
            <div className="text-4xl sm:text-5xl font-black text-amber-300">
              {score.toLocaleString()} <span className="text-lg text-slate-400">pts</span>
            </div>
            <p className="text-sm font-bold text-slate-300">
              {isJa
                ? `リング通過: ${correctCount} 回`
                : `Correct Rings Cleared: ${correctCount}`}
            </p>
          </div>
          <div className="flex flex-col gap-3">
            <div className="rounded-2xl bg-slate-800/80 border border-slate-700 p-4 text-sm font-bold text-slate-200 text-center">
              {isJa
                ? 'テレビ画面でクラスの最終順位を見てみよう！'
                : 'Look at the front TV for the full class podium!'}
            </div>
            <button
              type="button"
              onClick={onExit}
              className="w-full py-3.5 rounded-2xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-base shadow-lg transition"
            >
              {isJa ? 'ポータルへ戻る' : 'Back to Portal'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const preCountdown =
    skyState.startedAt && nowMs < skyState.startedAt
      ? Math.ceil((skyState.startedAt - nowMs) / 1000)
      : 0;
  const remainingSec = skyState.endsAt ? Math.max(0, Math.ceil((skyState.endsAt - nowMs) / 1000)) : 0;
  const studentAtmo = resolveSkyAtmosphereSettings(settings);
  const leMansProgress =
    skyState.startedAt && skyState.endsAt && skyState.endsAt > skyState.startedAt
      ? Math.max(0, Math.min(1, (nowMs - skyState.startedAt) / (skyState.endsAt - skyState.startedAt)))
      : 0;
  const graceRemaining =
    !isPersonal && skyState.graceWindowEndsAt && nowMs < skyState.graceWindowEndsAt
      ? ((skyState.graceWindowEndsAt - nowMs) / 1000).toFixed(1)
      : null;

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-slate-950 select-none">
      <SkyRally3DStage
        townSeed={skyState.townSeed}
        schoolId={room?.schoolId || 'futakotamagawa'}
        flightMode={settings.flightMode}
        promptMode={settings.promptMode}
        weather={settings.weather}
        timeOfDay={studentAtmo.timeOfDay}
        cloudCover={studentAtmo.cloudCover}
        precipitation={studentAtmo.precipitation}
        leMansProgress={leMansProgress}
        cameraMode="PILOT_CHASE"
        inputRef={inputRef}
        aircraftType={aircraftType}
        aircraftPaintMode={aircraftPaintMode}
        themeId={themeId}
        rings={activeRings}
        remotePlanes={remotePlanes}
        isFlying={skyState.phase === 'FLYING' && preCountdown <= 0 && isSceneReady}
        lowPower={true}
        showRadarHint={settings.showRadarHint}
        spawnAngleRad={spawnAngleRad}
        onRingTriggered={handleRingTriggered}
        onCorridorProgress={handleCorridorProgress}
        onTelemetrySample={handleTelemetrySample}
        onHudMetrics={setHudMetrics}
        effectSignal={effectSignal}
        showRadar={true}
        resetSignal={skyState.startedAt ?? 0}
        onLoadProgress={setLoadStage}
        onSceneReady={handleSceneReady}
      />

      {/* TOP ZERO-SHIFT STUDENT FLIGHT HUD */}
      <div className="absolute top-2 left-2 right-2 z-20 grid grid-cols-[1fr_auto_1fr] items-center gap-2 pointer-events-none">
        <button
          type="button"
          onClick={onExit}
          className="pointer-events-auto h-10 px-3 rounded-xl bg-slate-950/75 text-white border border-white/25 backdrop-blur-md font-black text-xs flex items-center gap-1 justify-self-start"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="hidden sm:inline">{isJa ? '退出' : 'Leave'}</span>
        </button>

        {currentTarget ? (
          <button
            type="button"
            onClick={() => speakPrompt(currentTarget.english)}
            className="pointer-events-auto min-w-[180px] sm:min-w-[280px] max-w-[420px] px-4 py-1.5 rounded-2xl bg-slate-950/85 border-2 border-amber-400 text-white shadow-2xl backdrop-blur-md flex items-center justify-center gap-2 justify-self-center"
          >
            {settings.promptMode === 'PIC_TO_WORD' && currentTarget.imageUrl ? (
              <img
                src={currentTarget.imageUrl}
                alt={currentTarget.english}
                className="w-10 h-10 object-contain rounded-lg bg-white p-0.5 shrink-0"
              />
            ) : (
              <Volume2 className="w-5 h-5 text-amber-300 shrink-0" />
            )}
            <span className="font-black text-base sm:text-xl truncate">
              {settings.promptMode === 'AUDIO_ONLY_TO_PIC'
                ? isJa
                  ? '🔊 英語をきいてね！'
                  : '🔊 Listen!'
                : settings.promptMode === 'PIC_TO_WORD'
                ? isJa
                  ? 'この絵の英語リングへ！'
                  : 'Find the Word Ring!'
                : currentTarget.english}
            </span>
          </button>
        ) : (
          <div />
        )}

        <div className="pointer-events-auto h-10 px-3 rounded-xl bg-slate-950/75 border border-white/25 backdrop-blur-md text-white font-black text-xs sm:text-sm flex items-center gap-2 justify-self-end">
          <span className="text-amber-300">{score}</span>
          {streak >= 2 && (
            <span className="flex items-center text-orange-400">
              <Flame className="w-3.5 h-3.5 fill-current" />
              {streak}
            </span>
          )}
          <span className="text-white/30">|</span>
          <span className={remainingSec <= 10 ? 'text-rose-400 animate-pulse' : 'text-sky-300'}>
            {remainingSec}s
          </span>
        </div>
      </div>

      {/* Grace Window Banner */}
      {graceRemaining && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 px-4 py-1.5 rounded-full bg-amber-400 text-slate-950 font-black text-xs sm:text-sm shadow-xl animate-pulse pointer-events-none">
          ⚡ {isJa ? `ゴールドチャンス！あと ${graceRemaining}秒！` : `GOLDEN WINDOW! ${graceRemaining}s LEFT!`}
        </div>
      )}

      {hudMetrics.returningToZone && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20 px-4 py-1 rounded-full bg-amber-500 text-slate-950 font-black text-xs shadow-lg pointer-events-none">
          ⚠️ {isJa ? 'エリアにもどっています…' : 'RETURNING TO SKY ZONE!'}
        </div>
      )}

      {feedbackToast && (
        <div
          key={feedbackToast.seq}
          className={`absolute top-24 left-1/2 -translate-x-1/2 z-20 px-4 py-1.5 rounded-2xl font-black text-sm shadow-xl pointer-events-none ${
            feedbackToast.kind === 'CORRECT'
              ? 'bg-emerald-500 text-slate-950 border-2 border-white'
              : 'bg-slate-800/95 text-white border-2 border-slate-400'
          }`}
        >
          {feedbackToast.kind === 'CORRECT' && <Zap className="w-4 h-4 inline mr-1 fill-current" />}
          {feedbackToast.text}
        </div>
      )}

      {preCountdown > 0 && isSceneReady && (
        <div className="absolute inset-0 z-30 bg-slate-950/50 flex items-center justify-center pointer-events-none">
          <div className="text-8xl font-black text-amber-300 animate-bounce">{preCountdown}</div>
        </div>
      )}

      {!isSceneReady && (
        <SkyPreFlightSplash
          stage={loadStage}
          flightMode={settings.flightMode}
          aircraftType={aircraftType}
          language={language}
        />
      )}

      <SkyFlightControls
        inputRef={inputRef}
        flightMode={settings.flightMode}
        boostCharge={hudMetrics.boostCharge}
        boosting={hudMetrics.boosting}
        stalled={hudMetrics.stalled}
        onReplayAudio={() => speakPrompt(currentTarget?.english)}
        language={language}
      />
    </div>
  );
};
