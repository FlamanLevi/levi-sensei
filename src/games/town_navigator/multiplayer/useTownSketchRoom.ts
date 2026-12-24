import { useCallback, useEffect, useRef, useState } from 'react';
import { ensureAnonymousAuth } from '@/services/firebase';
import { clearClassRoomPointers, sweepStaleRooms } from '@/services/roomSweeper';
import {
  getServerTime,
  safeConfigureOnDisconnectUpdate,
  safeGet,
  safeRemove,
  safeSet,
  safeSubscribe,
  safeUpdate,
} from '@/services/rtdbSafe';
import type { QuizPlayer, QuizRoomState } from '../../quiz/types';
import { generateUniqueRoomPin } from '../../quiz/useQuizRoom';
import type { SchoolId } from '@/types/roster';
import {
  buildSimulatedGridBotSketch,
  buildSketchGridRoundPlan,
  computeSketchGridPath,
  generateSketchGridLayout,
  type SketchGridLayout,
} from './sketchGridGenerator';
import { getPlayerColor } from './useTownRoom';
import { computeStrokesTotalLength } from './sketchRoadTrace';
import { buildSyntheticBotTimeline } from './sketchReplay';
import {
  DEFAULT_SKETCH_SETTINGS,
  DEFAULT_TOWN_SETTINGS,
  HostSecretRoundPlan,
  SketchBlockSize,
  SketchMapTheme,
  SketchRoundDurationSec,
  TownCurriculumGrade,
  TownDifficulty,
  TownRevealedTarget,
  TownRoomState,
  TownSketchMode,
  TownSketchRoundState,
  TownSketchSettings,
  TownSketchStroke,
  TownSketchSubmission,
} from './types';

const BOT_NAMES = [
  'Haruto', 'Yui', 'Sota', 'Hina', 'Ren', 'Aoi', 'Kaito', 'Mei',
  'Riku', 'Sakura', 'Yuto', 'Koharu', 'Minato', 'Tsumugi', 'Asahi', 'Ema',
];

export interface UseTownSketchRoomOptions {
  role: 'HOST' | 'STUDENT';
  roomCode?: string | null;
  playerId?: string | null;
  nickname?: string;
  attendanceNumber?: number;
  schoolId?: SchoolId;
  classId?: string;
}

export interface StartSketchRoundOptions {
  newMap?: boolean;
  mode?: TownSketchMode;
  difficulty?: TownDifficulty;
  curriculumGrade?: TownCurriculumGrade;
  blockSize?: SketchBlockSize;
  mapTheme?: SketchMapTheme;
  roundDurationSec?: SketchRoundDurationSec;
  forcedStartBuildingId?: string;
}

export function useTownSketchRoom({
  role,
  roomCode: initialRoomCode = null,
  playerId = null,
  nickname = 'Student',
  attendanceNumber,
  schoolId = 'futakotamagawa',
  classId,
}: UseTownSketchRoomOptions) {
  const [roomCode, setRoomCode] = useState<string | null>(initialRoomCode);
  const [room, setRoom] = useState<QuizRoomState | null>(null);
  const [townState, setTownState] = useState<TownRoomState | null>(null);
  const [players, setPlayers] = useState<Record<string, QuizPlayer>>({});
  const [submissions, setSubmissions] = useState<Record<string, TownSketchSubmission>>({});
  const [layout, setLayout] = useState<SketchGridLayout | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  // Host-only secret target (never leaked to RTDB during DRAWING)
  const secretPlanRef = useRef<HostSecretRoundPlan | null>(null);
  const startRoundSeqRef = useRef<number>(0);
  const [hostSecretTargetId, setHostSecretTargetId] = useState<string | null>(null);
  const usedTargetsRef = useRef<Set<string>>(new Set());
  const botTimersRef = useRef<number[]>([]);
  const playersRef = useRef<Record<string, QuizPlayer>>({});
  playersRef.current = players;
  const townStateRef = useRef<TownRoomState | null>(null);
  townStateRef.current = townState;
  const pendingBotRoundRef = useRef<{
    roundIndex: number;
    plan: HostSecretRoundPlan;
    layout: SketchGridLayout;
    durationSec: SketchRoundDurationSec;
    roundStartedAt: number;
  } | null>(null);

  const clearBotTimers = useCallback(() => {
    botTimersRef.current.forEach((id) => window.clearTimeout(id));
    botTimersRef.current = [];
    pendingBotRoundRef.current = null;
  }, []);

  useEffect(() => {
    return () => clearBotTimers();
  }, [clearBotTimers]);

  useEffect(() => {
    if (initialRoomCode && initialRoomCode !== roomCode) {
      setRoomCode(initialRoomCode);
    }
  }, [initialRoomCode, roomCode]);

  const activeBlockSize: SketchBlockSize = townState?.sketchSettings?.blockSize ?? '2x2';
  const activeCurriculumGrade: TownCurriculumGrade =
    townState?.sketchSettings?.curriculumGrade ?? 5;

  // Deterministically generate the shared rectangular town grid from townSeed, blockSize & grade
  useEffect(() => {
    if (!townState?.townSeed) return;
    const nextLayout = generateSketchGridLayout(
      townState.townSeed,
      activeBlockSize,
      activeCurriculumGrade
    );
    setLayout(nextLayout);
  }, [townState?.townSeed, activeBlockSize, activeCurriculumGrade]);

  // Subscribe to rooms/{code}, rooms/{code}/players, and roomResponses/{code}
  useEffect(() => {
    if (!roomCode) return;

    const unsubRoom = safeSubscribe<QuizRoomState & { townState?: TownRoomState }>(
      `rooms/${roomCode}`,
      (val) => {
        if (!val) {
          setRoom(null);
          setTownState(null);
          return;
        }
        setRoom(val);
        if (val.townState) {
          setTownState(val.townState);
        }
      }
    );

    const unsubPlayers = safeSubscribe<Record<string, QuizPlayer>>(
      `rooms/${roomCode}/players`,
      (val) => setPlayers(val ?? {})
    );

    const unsubResponses = safeSubscribe<Record<string, TownSketchSubmission>>(
      `roomResponses/${roomCode}`,
      (val) => setSubmissions(val ?? {})
    );

    return () => {
      unsubRoom();
      unsubPlayers();
      unsubResponses();
    };
  }, [roomCode]);

  // HOST: Create a new Stream B Town Map Sketch room
  const createRoom = useCallback(
    async (initialSketchSettings: TownSketchSettings = DEFAULT_SKETCH_SETTINGS) => {
      setIsCreating(true);
      try {
        sweepStaleRooms().catch(() => {});
        const hostId = await ensureAnonymousAuth();

        const gradeTag = `ES_G${initialSketchSettings.curriculumGrade ?? 5}`;
        const isTest = classId === 'TEST' || classId === 'test';
        const code = await generateUniqueRoomPin({
          isTestGame: isTest,
          grade: gradeTag,
          classId,
        });

        const now = getServerTime();
        const townSeed = Math.floor(Math.random() * 900000) + 100000;

        const initialTownState: TownRoomState = {
          activityMode: 'MAP_SKETCH',
          townSeed,
          phase: 'BRIEFING',
          sketchPhase: 'DRAWING',
          roundIndex: 0,
          totalRounds: initialSketchSettings.totalRounds,
          settings: DEFAULT_TOWN_SETTINGS,
          sketchSettings: initialSketchSettings,
          updatedAt: now,
        };

        const roomData: Record<string, unknown> = {
          code,
          roomCode: code,
          hostId,
          status: 'LOBBY',
          gamePlayType: 'TOWN_NAVIGATOR',
          subject: 'ENGLISH',
          grade: gradeTag,
          schoolId,
          classId: classId || null,
          isTestGame: isTest,
          createdAt: now,
          updatedAt: now,
          townState: initialTownState,
          settings: {
            gamePlayType: 'TOWN_NAVIGATOR',
            gameMode: 'INDIVIDUAL',
            questionCount: initialSketchSettings.totalRounds,
          },
        };

        await safeSet(`rooms/${code}`, roomData);
        await safeConfigureOnDisconnectUpdate(`rooms/${code}`, { status: 'CLOSED' });

        // Publish active class room pointer for Zero-PIN Auto-SSO
        if (schoolId && classId && classId !== 'TEST') {
          const pointer = {
            code,
            pin: code,
            roomCode: code,
            gamePlayType: 'TOWN_NAVIGATOR',
            townActivityMode: 'MAP_SKETCH',
            unit: 'Map Sketch & Trace',
            isTeacher: true,
            hostId,
            updatedAt: now,
          };
          await Promise.all([
            safeSet(`schools/${schoolId}/classes/${classId}/analyticsSummary/teacherRoom`, pointer).catch(() => {}),
            safeSet(`schools/${schoolId}/classes/${classId}/analyticsSummary/activeRoom`, pointer).catch(() => {}),
          ]);
        }

        usedTargetsRef.current.clear();
        secretPlanRef.current = null;
        setHostSecretTargetId(null);
        setRoomCode(code);
        return code;
      } finally {
        setIsCreating(false);
      }
    },
    [schoolId, classId]
  );

  // HOST: Update sketch settings (and live-sync hideDirectionsText if drawing)
  const updateSketchSettings = useCallback(
    async (partial: Partial<TownSketchSettings>) => {
      if (!roomCode || !townState) return;
      const current = townState.sketchSettings ?? DEFAULT_SKETCH_SETTINGS;
      const next: TownSketchSettings = { ...current, ...partial };
      const patch: Record<string, unknown> = {
        sketchSettings: next,
        totalRounds: next.totalRounds,
        updatedAt: getServerTime(),
      };
      if (partial.hideDirectionsText !== undefined && townState.sketchRound) {
        patch['sketchRound/hideDirectionsText'] = partial.hideDirectionsText;
      }
      if (
        partial.roundDurationSec !== undefined &&
        townState.sketchRound &&
        townState.sketchPhase === 'DRAWING'
      ) {
        patch['sketchRound/roundDurationSec'] = partial.roundDurationSec;
        if (partial.roundDurationSec === 0) {
          patch['sketchRound/endsAt'] = null;
          patch['sketchRound/pausedRemainingMs'] = null;
        } else if (
          townState.sketchRound.endsAt != null ||
          townState.sketchRound.pausedRemainingMs != null
        ) {
          patch['sketchRound/endsAt'] = getServerTime() + partial.roundDurationSec * 1000;
          patch['sketchRound/pausedRemainingMs'] = null;
        }
      }
      await safeUpdate(`rooms/${roomCode}/townState`, patch);
    },
    [roomCode, townState]
  );

  // Schedule simulated bots to draw & submit realistic traces with staggered timelines
  const scheduleBotsForRound = useCallback(
    (params: {
      roundIndex: number;
      plan: HostSecretRoundPlan;
      layout: SketchGridLayout;
      durationSec: number;
      roundStartedAt: number;
    }) => {
      if (!roomCode) return;
      const { roundIndex, plan: botPlan, layout: activeLayout, durationSec, roundStartedAt } = params;
      const currentPlayers = playersRef.current;
      const botEntries = Object.entries(currentPlayers).filter(([pid]) => pid.startsWith('bot_'));
      if (botEntries.length === 0) return;

      const now = getServerTime();
      const elapsedSinceStart = Math.max(0, now - roundStartedAt);
      const maxBotMs =
        durationSec > 0 ? Math.max(2500, durationSec * 1000 - 1400) : 6800;
      const minBotMs = Math.min(1800, maxBotMs * 0.35);

      botEntries.forEach(([botId, botPlayer], idx) => {
        const stagger = (idx * 140) % Math.max(600, maxBotMs - minBotMs);
        const delayMs = Math.min(
          maxBotMs,
          Math.round(
            minBotMs + Math.random() * Math.max(500, maxBotMs - minBotMs - stagger) + stagger * 0.5
          )
        );
        const endMs = Math.max(750, elapsedSinceStart + delayMs);
        const startMs = Math.max(
          250,
          Math.min(
            endMs - 900,
            Math.round(elapsedSinceStart * 0.35 + 450 + Math.random() * Math.min(2600, delayMs * 0.38))
          )
        );
        const timerId = window.setTimeout(() => {
          const color = getPlayerColor(botId, botPlayer.attendanceNumber);
          // ~65% correct, ~35% plausible wrong routes so filtering & grouping look authentic!
          const shouldBeCorrect = Math.random() < 0.65;
          const { strokes, selectedBuildingId } = buildSimulatedGridBotSketch(
            botPlan,
            activeLayout,
            color,
            shouldBeCorrect,
            Math.random
          );
          const totalLen = computeStrokesTotalLength(strokes);
          const drawTimeline = buildSyntheticBotTimeline(
            totalLen,
            startMs,
            endMs,
            Math.random
          );
          const submission: TownSketchSubmission = {
            playerId: botId,
            nickname: botPlayer.nickname || `Bot ${idx + 1}`,
            attendanceNumber: botPlayer.attendanceNumber,
            avatarColor: color,
            roundIndex,
            strokes,
            selectedBuildingId,
            submittedAt: getServerTime(),
            drawTimeline,
          };
          safeSet(`roomResponses/${roomCode}/${botId}`, submission).catch(() => {});
        }, delayMs);
        botTimersRef.current.push(timerId);
      });
    },
    [roomCode]
  );

  // HOST: Start or regenerate a Map Sketch round
  const startRound = useCallback(
    async (roundIndex: number, options: StartSketchRoundOptions = {}) => {
      if (!roomCode || !townState) return;
      const seq = ++startRoundSeqRef.current;
      clearBotTimers();

      const activeSettings = townState.sketchSettings ?? DEFAULT_SKETCH_SETTINGS;
      const effectiveMode: TownSketchMode = options.mode ?? activeSettings.mode;
      const effectiveDifficulty: TownDifficulty = options.difficulty ?? activeSettings.difficulty;
      const effectiveBlockSize: SketchBlockSize =
        options.blockSize ?? activeSettings.blockSize ?? '2x2';
      const effectiveGrade: TownCurriculumGrade =
        options.curriculumGrade ?? activeSettings.curriculumGrade ?? 5;
      const effectiveMapTheme: SketchMapTheme =
        options.mapTheme ?? activeSettings.mapTheme ?? 'TEXTBOOK_BOARD';

      let activeSeed = townState.townSeed;
      let activeLayout = layout;
      if (
        options.newMap ||
        !activeLayout ||
        activeLayout.blockSize !== effectiveBlockSize ||
        activeLayout.curriculumGrade !== effectiveGrade
      ) {
        activeSeed = options.newMap
          ? Math.floor(Math.random() * 900000) + 100000
          : townState.townSeed;
        activeLayout = generateSketchGridLayout(
          activeSeed,
          effectiveBlockSize,
          effectiveGrade
        );
        setLayout(activeLayout);
        if (
          options.newMap ||
          layout?.blockSize !== effectiveBlockSize ||
          layout?.curriculumGrade !== effectiveGrade
        ) {
          usedTargetsRef.current.clear();
        }
      }

      const plan = buildSketchGridRoundPlan(
        activeLayout,
        roundIndex,
        effectiveDifficulty,
        usedTargetsRef.current,
        activeSeed,
        options.forcedStartBuildingId
      );

      if (effectiveMode === 'AUTO') {
        usedTargetsRef.current.add(plan.targetBuildingId);
        secretPlanRef.current = plan;
        setHostSecretTargetId(plan.targetBuildingId);
      } else {
        // In Sensei Live mode, Sensei speaks custom directions and can optionally pick the official target
        secretPlanRef.current = {
          ...plan,
          targetBuildingId: '',
          targetNameEn: '',
          targetNameJa: '',
          optimalPath: [],
          stepsEn: [],
          stepsJa: [],
        };
        setHostSecretTargetId(null);
      }

      await safeRemove(`roomResponses/${roomCode}`);
      if (seq !== startRoundSeqRef.current) return;

      const now = getServerTime();
      const effectiveDurationSec: SketchRoundDurationSec =
        options.roundDurationSec ?? activeSettings.roundDurationSec ?? 20;
      const publicRound: TownSketchRoundState = {
        roundIndex,
        mode: effectiveMode,
        startBuildingId: plan.startBuildingId,
        startNameEn: plan.startNameEn,
        startNameJa: plan.startNameJa,
        flagPos: plan.spawnPos,
        flagHeading: plan.spawnHeading,
        stepsEn: effectiveMode === 'AUTO' ? plan.stepsEn : [],
        stepsJa: effectiveMode === 'AUTO' ? plan.stepsJa : [],
        hideDirectionsText: activeSettings.hideDirectionsText,
        startedAt: now,
        roundDurationSec: effectiveDurationSec,
        // Armed (null) when timed so narration / Sensei Live finishes before countdown starts
        endsAt: null,
        pausedRemainingMs: null,
      };

      await safeUpdate(`rooms/${roomCode}`, {
        status: 'TOWN_NAVIGATOR',
        updatedAt: now,
        'townState/activityMode': 'MAP_SKETCH',
        'townState/townSeed': activeSeed,
        'townState/sketchPhase': 'DRAWING',
        'townState/roundIndex': roundIndex,
        'townState/sketchSettings': {
          ...activeSettings,
          mode: effectiveMode,
          difficulty: effectiveDifficulty,
          blockSize: effectiveBlockSize,
          curriculumGrade: effectiveGrade,
          mapTheme: effectiveMapTheme,
          roundDurationSec: effectiveDurationSec,
        },
        'townState/sketchRound': publicRound,
        'townState/updatedAt': now,
      });

      if (effectiveDurationSec === 0) {
        scheduleBotsForRound({
          roundIndex,
          plan,
          layout: activeLayout,
          durationSec: 0,
          roundStartedAt: now,
        });
      } else {
        pendingBotRoundRef.current = {
          roundIndex,
          plan,
          layout: activeLayout,
          durationSec: effectiveDurationSec,
          roundStartedAt: now,
        };
      }
    },
    [roomCode, townState, layout, clearBotTimers, scheduleBotsForRound]
  );

  // HOST: Change starting building in Sensei Live mode (updates green flag immediately!)
  const setStartBuilding = useCallback(
    async (buildingId: string) => {
      if (!roomCode || !townState?.sketchRound || !layout) return;
      const b = layout.buildings.find((item) => item.id === buildingId);
      if (!b) return;
      const flagPos = b.flagPos;
      if (secretPlanRef.current) {
        secretPlanRef.current = {
          ...secretPlanRef.current,
          startBuildingId: b.id,
          startNameEn: b.nameEn,
          startNameJa: b.nameJa,
          spawnPos: flagPos,
          spawnHeading: b.flagHeading,
        };
      }
      await safeUpdate(`rooms/${roomCode}/townState/sketchRound`, {
        startBuildingId: b.id,
        startNameEn: b.nameEn,
        startNameJa: b.nameJa,
        flagPos,
        flagHeading: b.flagHeading,
      });
    },
    [roomCode, townState?.sketchRound, layout]
  );

  // HOST: Set or change the official answer building (especially useful in Sensei Live mode!)
  const setOfficialTarget = useCallback(
    async (buildingId: string | null) => {
      if (!roomCode || !townState?.sketchRound || !layout) return;
      if (!buildingId) {
        setHostSecretTargetId(null);
        if (secretPlanRef.current) {
          secretPlanRef.current = {
            ...secretPlanRef.current,
            targetBuildingId: '',
            targetNameEn: '',
            targetNameJa: '',
            optimalPath: [],
          };
        }
        if (townState.sketchPhase === 'REVEAL') {
          await safeRemove(`rooms/${roomCode}/townState/sketchRound/revealedTarget`);
        }
        return;
      }

      const target = layout.buildings.find((b) => b.id === buildingId);
      if (!target) return;
      const [fx, fz] = townState.sketchRound.flagPos;
      const optimalPath = computeSketchGridPath(layout, { x: fx, z: fz }, target);

      setHostSecretTargetId(target.id);
      if (secretPlanRef.current) {
        secretPlanRef.current = {
          ...secretPlanRef.current,
          targetBuildingId: target.id,
          targetNameEn: target.nameEn,
          targetNameJa: target.nameJa,
          targetWorldPos: target.worldPos,
          targetEntrancePos: target.entrancePos,
          optimalPath,
        };
      }

      if (townState.sketchPhase === 'REVEAL') {
        const revealed: TownRevealedTarget = {
          id: target.id,
          nameEn: target.nameEn,
          nameJa: target.nameJa,
          worldPos: target.worldPos,
          entrancePos: target.entrancePos,
          optimalPath,
        };
        await safeSet(`rooms/${roomCode}/townState/sketchRound/revealedTarget`, revealed);
      }
    },
    [roomCode, townState?.sketchRound, townState?.sketchPhase, layout]
  );

  // HOST: Start armed countdown (called automatically after narration finishes or manually in Sensei Live)
  const beginRoundTimer = useCallback(
    async (expectedStartedAt?: number) => {
      const ts = townStateRef.current;
      if (!roomCode || !ts || ts.sketchPhase !== 'DRAWING' || !ts.sketchRound) return;
      const r = ts.sketchRound;
      if (expectedStartedAt !== undefined && r.startedAt !== expectedStartedAt) return;
      if (r.endsAt != null || r.pausedRemainingMs != null) return;
      const sec = r.roundDurationSec ?? 0;
      if (sec <= 0) return;

      const now = getServerTime();
      await safeUpdate(`rooms/${roomCode}/townState`, {
        'sketchRound/endsAt': now + sec * 1000,
        'sketchRound/pausedRemainingMs': null,
        updatedAt: now,
      });

      const pending = pendingBotRoundRef.current;
      if (pending && pending.roundStartedAt === r.startedAt) {
        pendingBotRoundRef.current = null;
        scheduleBotsForRound({ ...pending, durationSec: sec });
      }
    },
    [roomCode, scheduleBotsForRound]
  );

  // HOST: Extend active countdown (or start a timer if armed / untimed)
  const extendTimer = useCallback(
    async (extraSec = 10) => {
      if (!roomCode || !townState?.sketchRound) return;
      const now = getServerTime();
      const { endsAt, pausedRemainingMs, roundDurationSec, startedAt } = townState.sketchRound;
      if (pausedRemainingMs != null) {
        await safeUpdate(`rooms/${roomCode}/townState`, {
          'sketchRound/pausedRemainingMs': pausedRemainingMs + extraSec * 1000,
          updatedAt: now,
        });
      } else if (endsAt != null) {
        await safeUpdate(`rooms/${roomCode}/townState`, {
          'sketchRound/endsAt': Math.max(now, endsAt) + extraSec * 1000,
          updatedAt: now,
        });
      } else {
        const baseSec = roundDurationSec ?? 0;
        const totalSec = baseSec + extraSec;
        await safeUpdate(`rooms/${roomCode}/townState`, {
          'sketchRound/endsAt': now + totalSec * 1000,
          'sketchRound/pausedRemainingMs': null,
          updatedAt: now,
        });
        const pending = pendingBotRoundRef.current;
        if (pending && pending.roundStartedAt === startedAt) {
          pendingBotRoundRef.current = null;
          scheduleBotsForRound({
            ...pending,
            durationSec: totalSec,
          });
        }
      }
    },
    [roomCode, townState?.sketchRound, scheduleBotsForRound]
  );

  // HOST: Pause or resume active countdown timer
  const togglePauseTimer = useCallback(async () => {
    if (!roomCode || !townState?.sketchRound) return;
    const now = getServerTime();
    const { endsAt, pausedRemainingMs } = townState.sketchRound;
    if (endsAt != null) {
      await safeUpdate(`rooms/${roomCode}/townState`, {
        'sketchRound/pausedRemainingMs': Math.max(0, endsAt - now),
        'sketchRound/endsAt': null,
        updatedAt: now,
      });
    } else if (pausedRemainingMs != null) {
      await safeUpdate(`rooms/${roomCode}/townState`, {
        'sketchRound/endsAt': now + pausedRemainingMs,
        'sketchRound/pausedRemainingMs': null,
        updatedAt: now,
      });
    }
  }, [roomCode, townState?.sketchRound]);

  // HOST: Beat 1 — Start 5s synchronized TV replay while keeping student iPads spoiler-free
  const startReplayPhase = useCallback(async () => {
    if (!roomCode || !townState?.sketchRound) return;
    clearBotTimers();
    await safeUpdate(`rooms/${roomCode}/townState`, {
      sketchPhase: 'REPLAY',
      'sketchRound/endsAt': null,
      'sketchRound/pausedRemainingMs': null,
      updatedAt: getServerTime(),
    });
  }, [roomCode, townState?.sketchRound, clearBotTimers]);

  // HOST: Beat 2 — Reveal all student overlays + official answer path on TV & iPads
  const revealRound = useCallback(async () => {
    if (!roomCode || !townState?.sketchRound) return;
    clearBotTimers();

    const plan = secretPlanRef.current;
    let revealedTarget: TownRevealedTarget | undefined;
    if (plan && plan.targetBuildingId) {
      revealedTarget = {
        id: plan.targetBuildingId,
        nameEn: plan.targetNameEn,
        nameJa: plan.targetNameJa,
        worldPos: plan.targetWorldPos,
        entrancePos: plan.targetEntrancePos,
        optimalPath: plan.optimalPath,
      };
    }

    const patch: Record<string, unknown> = {
      sketchPhase: 'REVEAL',
      'sketchRound/endsAt': null,
      'sketchRound/pausedRemainingMs': null,
      updatedAt: getServerTime(),
    };
    if (revealedTarget) {
      patch['sketchRound/revealedTarget'] = revealedTarget;
    }

    await safeUpdate(`rooms/${roomCode}/townState`, patch);
  }, [roomCode, townState?.sketchRound, clearBotTimers]);

  // HOST: Reopen drawing if teacher wants to give students extra time
  const reopenDrawing = useCallback(async () => {
    if (!roomCode) return;
    const now = getServerTime();
    const configuredSec =
      townState?.sketchRound?.roundDurationSec ??
      townState?.sketchSettings?.roundDurationSec ??
      0;
    const patch: Record<string, unknown> = {
      sketchPhase: 'DRAWING',
      'sketchRound/revealedTarget': null,
      'sketchRound/pausedRemainingMs': null,
      updatedAt: now,
    };
    if (configuredSec > 0) {
      patch['sketchRound/endsAt'] = now + Math.max(15, configuredSec) * 1000;
    } else {
      patch['sketchRound/endsAt'] = null;
    }
    await safeUpdate(`rooms/${roomCode}/townState`, patch);
  }, [roomCode, townState?.sketchRound?.roundDurationSec, townState?.sketchSettings?.roundDurationSec]);

  // HOST: Spawn classroom test bots in Lobby
  const spawnBots = useCallback(
    async (count = 5) => {
      if (!roomCode) return;
      await ensureAnonymousAuth();
      const existing = Object.keys(playersRef.current).filter((id) => id.startsWith('bot_'));
      const toAdd = Math.min(count, Math.max(0, 30 - existing.length));
      if (toAdd <= 0) return;

      const startSeat = existing.length + 1;
      const now = getServerTime();
      const patch: Record<string, unknown> = {};
      for (let i = 0; i < toAdd; i++) {
        const seat = startSeat + i;
        const botId = `bot_${now}_${seat}`;
        const name = BOT_NAMES[(seat - 1) % BOT_NAMES.length];
        patch[botId] = {
          id: botId,
          nickname: `${name} (Bot)`,
          attendanceNumber: seat,
          score: 0,
          currentStreak: 0,
          maxStreak: 0,
          correctCount: 0,
          totalAnswered: 0,
          fastestTimeMs: 999999,
          joinedAt: now,
          answers: {},
        };
      }
      await safeUpdate(`rooms/${roomCode}/players`, patch);
    },
    [roomCode]
  );

  // HOST: Close room cleanly
  const closeRoom = useCallback(async () => {
    clearBotTimers();
    if (!roomCode) return;
    const codeToRemove = roomCode;
    await Promise.all([
      safeRemove(`roomResponses/${codeToRemove}`).catch(() => {}),
      safeRemove(`roomPlayers/${codeToRemove}`).catch(() => {}),
      schoolId && classId && classId !== 'TEST'
        ? clearClassRoomPointers(schoolId, classId, codeToRemove).catch(() => {})
        : Promise.resolve(),
      safeUpdate(`rooms/${codeToRemove}`, {
        status: 'CLOSED',
        updatedAt: getServerTime(),
      }).catch(() => {}),
    ]);
    window.setTimeout(() => {
      safeRemove(`rooms/${codeToRemove}`).catch(() => {});
    }, 2500);
  }, [roomCode, clearBotTimers, schoolId, classId]);

  // STUDENT: Submit drawn strokes + tapped destination building + optional replay timeline
  const submitSketch = useCallback(
    async (
      strokes: TownSketchStroke[],
      selectedBuildingId: string | null,
      drawTimeline?: number[]
    ) => {
      if (role !== 'STUDENT' || !roomCode || !playerId || !townState?.sketchRound) return;
      const myPlayer = playersRef.current[playerId];
      const seat = attendanceNumber ?? myPlayer?.attendanceNumber;
      const submission: TownSketchSubmission = {
        playerId,
        nickname: myPlayer?.nickname || nickname,
        ...(seat != null ? { attendanceNumber: seat } : {}),
        avatarColor: getPlayerColor(playerId, seat),
        roundIndex: townState.sketchRound.roundIndex,
        strokes,
        selectedBuildingId,
        submittedAt: getServerTime(),
        ...(drawTimeline && drawTimeline.length >= 2 ? { drawTimeline } : {}),
      };
      await safeSet(`roomResponses/${roomCode}/${playerId}`, submission);
    },
    [role, roomCode, playerId, nickname, attendanceNumber, townState?.sketchRound]
  );

  // STUDENT: Retract submission to keep editing before Reveal
  const unsubmitSketch = useCallback(async () => {
    if (role !== 'STUDENT' || !roomCode || !playerId) return;
    await safeRemove(`roomResponses/${roomCode}/${playerId}`);
  }, [role, roomCode, playerId]);

  return {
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
    beginRoundTimer,
    extendTimer,
    togglePauseTimer,
    revealRound,
    reopenDrawing,
    spawnBots,
    closeRoom,
    submitSketch,
    unsubmitSketch,
  };
}
