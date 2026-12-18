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
import type { SchoolId } from '@/types/roster';
import {
  buildSimulatedGridBotSketch,
  buildSketchGridRoundPlan,
  computeSketchGridPath,
  generateSketchGridLayout,
  type SketchGridLayout,
} from './sketchGridGenerator';
import { getPlayerColor } from './useTownRoom';
import {
  DEFAULT_SKETCH_SETTINGS,
  DEFAULT_TOWN_SETTINGS,
  HostSecretRoundPlan,
  SketchBlockSize,
  SketchMapTheme,
  TownDifficulty,
  TownRevealedTarget,
  TownRoomState,
  TownSketchMode,
  TownSketchRoundState,
  TownSketchSettings,
  TownSketchStroke,
  TownSketchSubmission,
} from './types';

function generateRoomCode(): string {
  return Math.floor(1000 + Math.random() * 6000).toString();
}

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
  blockSize?: SketchBlockSize;
  mapTheme?: SketchMapTheme;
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
  const [hostSecretTargetId, setHostSecretTargetId] = useState<string | null>(null);
  const usedTargetsRef = useRef<Set<string>>(new Set());
  const botTimersRef = useRef<number[]>([]);
  const playersRef = useRef<Record<string, QuizPlayer>>({});
  playersRef.current = players;

  const clearBotTimers = useCallback(() => {
    botTimersRef.current.forEach((id) => window.clearTimeout(id));
    botTimersRef.current = [];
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

  // Deterministically generate the shared rectangular town grid from townSeed & blockSize
  useEffect(() => {
    if (!townState?.townSeed) return;
    const nextLayout = generateSketchGridLayout(townState.townSeed, activeBlockSize);
    setLayout(nextLayout);
  }, [townState?.townSeed, activeBlockSize]);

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

        let code = generateRoomCode();
        for (let attempt = 0; attempt < 5; attempt++) {
          const candidate = attempt === 0 ? code : generateRoomCode();
          const existingStatus = await safeGet<string>(`rooms/${candidate}/status`).catch(() => null);
          if (!existingStatus || existingStatus === 'CLOSED') {
            code = candidate;
            break;
          }
        }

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
          schoolId,
          classId: classId || null,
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
      await safeUpdate(`rooms/${roomCode}/townState`, patch);
    },
    [roomCode, townState]
  );

  // HOST: Start or regenerate a Map Sketch round
  const startRound = useCallback(
    async (roundIndex: number, options: StartSketchRoundOptions = {}) => {
      if (!roomCode || !townState) return;
      clearBotTimers();

      const activeSettings = townState.sketchSettings ?? DEFAULT_SKETCH_SETTINGS;
      const effectiveMode: TownSketchMode = options.mode ?? activeSettings.mode;
      const effectiveDifficulty: TownDifficulty = options.difficulty ?? activeSettings.difficulty;
      const effectiveBlockSize: SketchBlockSize =
        options.blockSize ?? activeSettings.blockSize ?? '2x2';
      const effectiveMapTheme: SketchMapTheme =
        options.mapTheme ?? activeSettings.mapTheme ?? 'TEXTBOOK_BOARD';

      let activeSeed = townState.townSeed;
      let activeLayout = layout;
      if (
        options.newMap ||
        !activeLayout ||
        activeLayout.blockSize !== effectiveBlockSize
      ) {
        activeSeed = options.newMap
          ? Math.floor(Math.random() * 900000) + 100000
          : townState.townSeed;
        activeLayout = generateSketchGridLayout(activeSeed, effectiveBlockSize);
        setLayout(activeLayout);
        if (options.newMap || layout?.blockSize !== effectiveBlockSize) {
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

      const now = getServerTime();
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
          mapTheme: effectiveMapTheme,
        },
        'townState/sketchRound': publicRound,
        'townState/updatedAt': now,
      });

      // Schedule simulated bots to draw & submit realistic traces so teachers can demo overlays solo!
      const currentPlayers = playersRef.current;
      const botEntries = Object.entries(currentPlayers).filter(([pid]) => pid.startsWith('bot_'));
      if (botEntries.length > 0 && activeLayout) {
        const botPlan = plan; // Use full plan for bot simulation even in Sensei Live preview
        botEntries.forEach(([botId, botPlayer], idx) => {
          const delayMs = 1800 + Math.floor(Math.random() * 4800) + idx * 140;
          const timerId = window.setTimeout(() => {
            const color = getPlayerColor(botId, botPlayer.attendanceNumber);
            // ~65% correct, ~35% plausible wrong routes so filtering & grouping look authentic!
            const shouldBeCorrect = Math.random() < 0.65;
            const { strokes, selectedBuildingId } = buildSimulatedGridBotSketch(
              botPlan,
              activeLayout!,
              color,
              shouldBeCorrect,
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
            };
            safeSet(`roomResponses/${roomCode}/${botId}`, submission).catch(() => {});
          }, delayMs);
          botTimersRef.current.push(timerId);
        });
      }
    },
    [roomCode, townState, layout, clearBotTimers]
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

  // HOST: Reveal all student overlays + official answer path on TV & iPads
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
    await safeUpdate(`rooms/${roomCode}/townState`, {
      sketchPhase: 'DRAWING',
      'sketchRound/revealedTarget': null,
      updatedAt: getServerTime(),
    });
  }, [roomCode]);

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

  // STUDENT: Submit drawn strokes + tapped destination building
  const submitSketch = useCallback(
    async (strokes: TownSketchStroke[], selectedBuildingId: string | null) => {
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
    revealRound,
    reopenDrawing,
    spawnBots,
    closeRoom,
    submitSketch,
    unsubmitSketch,
  };
}
