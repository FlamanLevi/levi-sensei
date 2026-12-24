import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ensureAnonymousAuth } from '@/services/firebase';
import {
  getServerTime,
  safeConfigureOnDisconnectUpdate,
  safeGet,
  safeRemove,
  safeSet,
  safeSubscribe,
  safeUpdate,
} from '@/services/rtdbSafe';
import type { SchoolId } from '@/types/roster';
import { generateTownLayout, type PlacedBuilding, type TownLayout } from '../townGenerator';
import { buildRaceRoundPlan, CHECK_IN_RADIUS_METERS, computeDistanceToBuilding } from './roundBuilder';
import type { TownCurriculumGrade, TownDifficulty } from './types';
import type { MextCommandKind } from '../roadMovement';

export type PairRole = 'GUIDE' | 'TRAVELER';
export type PairCommMode = 'CHIPS' | 'SPEAK';
export type PairRoomStatus = 'LOBBY' | 'PLAYING' | 'ROUND_SUCCESS';

export interface PairPlayerSlot {
  uid: string;
  nickname: string;
  role: PairRole;
  online: boolean;
  joinedAt: number;
}

export interface PairTravelerPose {
  x: number;
  z: number;
  yaw: number;
  isMoving: boolean;
  updatedAt: number;
}

export interface PairRadioMessage {
  id: string;
  textEn: string;
  textJa: string;
  voiceStepsEn: string[];
  kind: MextCommandKind;
  sentAt: number;
}

export interface PairCheckInFeedback {
  id: number;
  buildingId: string;
  buildingNameEn: string;
  buildingNameJa: string;
  isCorrect: boolean;
  at: number;
}

export interface PairRoundData {
  roundIndex: number;
  startBuildingId: string;
  startNameEn: string;
  startNameJa: string;
  targetBuildingId: string;
  targetNameEn: string;
  targetNameJa: string;
  spawnPos: [number, number];
  spawnHeading: number;
  targetWorldPos: [number, number, number];
  optimalPath: Array<{ x: number; z: number }>;
  suggestedStepsEn: string[];
  startedAt: number;
  completedAt?: number;
  lastPointsEarned?: number;
  wrongAttempts: number;
}

export interface TownPairRoomData {
  roomCode: string;
  status: PairRoomStatus;
  townSeed: number;
  schoolId: SchoolId;
  difficulty: TownDifficulty;
  curriculumGrade?: TownCurriculumGrade;
  commMode: PairCommMode;
  roundIndex: number;
  teamScore: number;
  streak: number;
  usedTargets?: string[];
  createdAt: number;
  updatedAt: number;
  host: PairPlayerSlot;
  guest?: PairPlayerSlot | null;
  currentRound?: PairRoundData | null;
  travelerPose?: PairTravelerPose | null;
  radioFeed?: Record<string, PairRadioMessage> | null;
  lastCheckIn?: PairCheckInFeedback | null;
}

const PAIR_TELEMETRY_INTERVAL_MS = 180; // ~5.5 Hz (within 5-10 Hz classroom RTDB budget)
const STALE_ROOM_MS = 3 * 60 * 60 * 1000; // 3 hours

function randomFourDigitCode(): string {
  return `7${Math.floor(Math.random() * 1000).toString().padStart(3, '0')}`;
}

function buildPairRound(
  layout: TownLayout,
  townSeed: number,
  difficulty: TownDifficulty,
  roundIndex: number,
  usedTargets: string[],
  curriculumGrade: TownCurriculumGrade = 5
): PairRoundData {
  const usedSet = new Set(usedTargets);
  const plan = buildRaceRoundPlan(
    layout.buildingsList,
    roundIndex,
    difficulty,
    usedSet,
    townSeed,
    curriculumGrade
  );
  const startBuilding = layout.buildingsList.find((b) => b.id === plan.startBuildingId);
  const targetBuilding = layout.buildingsList.find((b) => b.id === plan.targetBuildingId);

  return {
    roundIndex,
    startBuildingId: plan.startBuildingId,
    startNameEn: startBuilding?.nameEn ?? plan.startNameEn,
    startNameJa: startBuilding?.nameJa ?? plan.startNameJa,
    targetBuildingId: plan.targetBuildingId,
    targetNameEn: targetBuilding?.nameEn ?? plan.targetNameEn,
    targetNameJa: targetBuilding?.nameJa ?? plan.targetNameJa,
    spawnPos: plan.spawnPos,
    spawnHeading: plan.spawnHeading,
    targetWorldPos: plan.targetWorldPos,
    optimalPath: plan.optimalPath,
    suggestedStepsEn: plan.stepsEn,
    startedAt: getServerTime(),
    wrongAttempts: 0,
  };
}

export function usePairRoom(defaultSchoolId: SchoolId = 'futakotamagawa') {
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [myUid, setMyUid] = useState<string | null>(null);
  const [mySlot, setMySlot] = useState<'host' | 'guest' | null>(null);
  const [room, setRoom] = useState<TownPairRoomData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lastPosePushRef = useRef<number>(0);
  const lastPushedMovingRef = useRef<boolean>(false);

  // Subscribe to the active pair room
  useEffect(() => {
    if (!roomCode) {
      setRoom(null);
      return;
    }

    const unsub = safeSubscribe<TownPairRoomData>(
      `town_pair_rooms/${roomCode}`,
      (val) => {
        setRoom(val);
      },
      (err) => {
        console.error('[usePairRoom] Subscription error:', err);
        setError('Connection lost. Please check Wi-Fi.');
      }
    );

    return () => {
      unsub();
    };
  }, [roomCode]);

  const layout = useMemo<TownLayout | null>(() => {
    if (!room?.townSeed) return null;
    return generateTownLayout(room.townSeed, {
      schoolId: room.schoolId || defaultSchoolId,
    });
  }, [room?.townSeed, room?.schoolId, defaultSchoolId]);

  const myPlayer: PairPlayerSlot | null = useMemo(() => {
    if (!room || !mySlot) return null;
    return mySlot === 'host' ? room.host : room.guest ?? null;
  }, [room, mySlot]);

  const partnerPlayer: PairPlayerSlot | null = useMemo(() => {
    if (!room || !mySlot) return null;
    return mySlot === 'host' ? room.guest ?? null : room.host;
  }, [room, mySlot]);

  const myRole: PairRole | null = myPlayer?.role ?? null;
  const isHost = mySlot === 'host';

  const radioMessages = useMemo<PairRadioMessage[]>(() => {
    if (!room?.radioFeed) return [];
    return Object.values(room.radioFeed).sort((a, b) => a.sentAt - b.sentAt);
  }, [room?.radioFeed]);

  // Create a brand-new 4-digit Pair Room
  const createPairRoom = useCallback(
    async (opts: {
      nickname: string;
      difficulty: TownDifficulty;
      curriculumGrade?: TownCurriculumGrade;
      commMode: PairCommMode;
      schoolId?: SchoolId;
    }) => {
      setBusy(true);
      setError(null);
      try {
        const uid = await ensureAnonymousAuth();
        const now = getServerTime();

        // Pick an unused 4-digit code (or reuse a stale >3h room)
        let chosenCode = randomFourDigitCode();
        for (let attempt = 0; attempt < 8; attempt++) {
          const existing = await safeGet<TownPairRoomData>(`town_pair_rooms/${chosenCode}`);
          if (
            !existing ||
            now - (existing.updatedAt || existing.createdAt || 0) > STALE_ROOM_MS ||
            (!existing.host?.online && !existing.guest?.online)
          ) {
            break;
          }
          chosenCode = randomFourDigitCode();
        }

        const townSeed = Math.floor(Math.random() * 899999) + 100000;
        const cleanNick = opts.nickname.trim().slice(0, 10) || 'Player 1';

        const initialData: TownPairRoomData = {
          roomCode: chosenCode,
          status: 'LOBBY',
          townSeed,
          schoolId: opts.schoolId || defaultSchoolId,
          difficulty: opts.difficulty,
          curriculumGrade: opts.curriculumGrade ?? 5,
          commMode: opts.commMode,
          roundIndex: 0,
          teamScore: 0,
          streak: 0,
          usedTargets: [],
          createdAt: now,
          updatedAt: now,
          host: {
            uid,
            nickname: cleanNick,
            role: 'GUIDE',
            online: true,
            joinedAt: now,
          },
          guest: null,
          currentRound: null,
          travelerPose: null,
          radioFeed: null,
          lastCheckIn: null,
        };

        await safeSet(`town_pair_rooms/${chosenCode}`, initialData);
        await safeConfigureOnDisconnectUpdate(`town_pair_rooms/${chosenCode}/host`, {
          online: false,
        });

        setMyUid(uid);
        setMySlot('host');
        setRoomCode(chosenCode);
        return chosenCode;
      } catch (err: any) {
        console.error('[usePairRoom] createPairRoom failed:', err);
        setError('Could not create pair room. Please try again.');
        return null;
      } finally {
        setBusy(false);
      }
    },
    [defaultSchoolId]
  );

  // Join an existing 4-digit Pair Room
  const joinPairRoom = useCallback(async (rawCode: string, nickname: string) => {
    const cleanCode = rawCode.replace(/\D/g, '').slice(0, 4);
    if (cleanCode.length !== 4) {
      setError('Enter a 4-digit Pair Code.');
      return false;
    }
    setBusy(true);
    setError(null);
    try {
      const uid = await ensureAnonymousAuth();
      const existing = await safeGet<TownPairRoomData>(`town_pair_rooms/${cleanCode}`);
      if (!existing) {
        setError('Pair Code not found. Check the 4 digits with your partner!');
        return false;
      }

      const cleanNick = nickname.trim().slice(0, 10) || 'Player 2';
      const now = getServerTime();

      // Rejoin as host if same uid
      if (existing.host?.uid === uid) {
        await safeUpdate(`town_pair_rooms/${cleanCode}/host`, {
          nickname: cleanNick,
          online: true,
        });
        await safeConfigureOnDisconnectUpdate(`town_pair_rooms/${cleanCode}/host`, {
          online: false,
        });
        setMyUid(uid);
        setMySlot('host');
        setRoomCode(cleanCode);
        return true;
      }

      // Prevent joining if a different online guest is already in the room
      if (existing.guest && existing.guest.online && existing.guest.uid !== uid) {
        setError('That pair room already has 2 players!');
        return false;
      }

      const guestRole: PairRole = existing.host?.role === 'GUIDE' ? 'TRAVELER' : 'GUIDE';
      const guestSlot: PairPlayerSlot = {
        uid,
        nickname: cleanNick,
        role: guestRole,
        online: true,
        joinedAt: now,
      };

      await safeUpdate(`town_pair_rooms/${cleanCode}`, {
        guest: guestSlot,
        updatedAt: now,
      });
      await safeConfigureOnDisconnectUpdate(`town_pair_rooms/${cleanCode}/guest`, {
        online: false,
      });

      setMyUid(uid);
      setMySlot('guest');
      setRoomCode(cleanCode);
      return true;
    } catch (err: any) {
      console.error('[usePairRoom] joinPairRoom failed:', err);
      setError('Could not join room. Please check your Wi-Fi.');
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  // Update lobby settings (difficulty, commMode, or new town seed)
  const updateLobbySettings = useCallback(
    async (patch: Partial<Pick<TownPairRoomData, 'difficulty' | 'commMode' | 'townSeed'>>) => {
      if (!roomCode) return;
      await safeUpdate(`town_pair_rooms/${roomCode}`, {
        ...patch,
        updatedAt: getServerTime(),
      });
    },
    [roomCode]
  );

  // Swap Guide / Traveler roles between host and guest
  const swapRoles = useCallback(async () => {
    if (!roomCode || !room) return;
    const nextHostRole: PairRole = room.host.role === 'GUIDE' ? 'TRAVELER' : 'GUIDE';
    const nextGuestRole: PairRole = nextHostRole === 'GUIDE' ? 'TRAVELER' : 'GUIDE';
    const updates: Record<string, any> = {
      'host/role': nextHostRole,
      updatedAt: getServerTime(),
    };
    if (room.guest) {
      updates['guest/role'] = nextGuestRole;
    }
    await safeUpdate(`town_pair_rooms/${roomCode}`, updates);
  }, [roomCode, room]);

  // Launch a round (from Lobby or Next Round)
  const startRound = useCallback(
    async (opts?: { swapPlayers?: boolean; newTown?: boolean }) => {
      if (!roomCode || !room) return;
      const now = getServerTime();

      let nextSeed = room.townSeed;
      let usedTargets = Array.isArray(room.usedTargets) ? [...room.usedTargets] : [];
      if (opts?.newTown) {
        nextSeed = Math.floor(Math.random() * 899999) + 100000;
        usedTargets = [];
      }

      const nextLayout = generateTownLayout(nextSeed, {
        schoolId: room.schoolId || defaultSchoolId,
      });

      const nextRoundIndex = room.status === 'LOBBY' ? 0 : room.roundIndex + 1;
      if (usedTargets.length >= 16) usedTargets = [];

      const round = buildPairRound(
        nextLayout,
        nextSeed,
        room.difficulty,
        nextRoundIndex,
        usedTargets,
        room.curriculumGrade ?? 5
      );
      usedTargets.push(round.targetBuildingId);

      const updates: Record<string, any> = {
        status: 'PLAYING',
        townSeed: nextSeed,
        roundIndex: nextRoundIndex,
        usedTargets,
        currentRound: round,
        travelerPose: {
          x: round.spawnPos[0],
          z: round.spawnPos[1],
          yaw: round.spawnHeading,
          isMoving: false,
          updatedAt: now,
        },
        radioFeed: null,
        lastCheckIn: null,
        updatedAt: now,
      };

      if (opts?.swapPlayers) {
        const nextHostRole: PairRole = room.host.role === 'GUIDE' ? 'TRAVELER' : 'GUIDE';
        updates['host/role'] = nextHostRole;
        if (room.guest) {
          updates['guest/role'] = nextHostRole === 'GUIDE' ? 'TRAVELER' : 'GUIDE';
        }
      }

      await safeUpdate(`town_pair_rooms/${roomCode}`, updates);
    },
    [roomCode, room, defaultSchoolId]
  );

  // Guide sends a MEXT direction chip to Traveler's radio feed
  const sendRadioDirection = useCallback(
    async (msg: {
      textEn: string;
      textJa: string;
      voiceStepsEn: string[];
      kind: MextCommandKind;
    }) => {
      if (!roomCode) return;
      const now = getServerTime();
      const id = `m_${now}_${Math.floor(Math.random() * 1000)}`;
      const entry: PairRadioMessage = {
        id,
        textEn: msg.textEn,
        textJa: msg.textJa,
        voiceStepsEn: msg.voiceStepsEn,
        kind: msg.kind,
        sentAt: now,
      };
      await safeUpdate(`town_pair_rooms/${roomCode}`, {
        [`radioFeed/${id}`]: entry,
        updatedAt: now,
      });
    },
    [roomCode]
  );

  // Traveler pushes live pose throttled to ~5.5 Hz (immediate flush on stop or force)
  const pushTravelerPose = useCallback(
    (x: number, z: number, yaw: number, isMoving: boolean, force = false) => {
      if (!roomCode) return;
      const nowPerf = performance.now();
      const stoppedJustNow = lastPushedMovingRef.current && !isMoving;
      if (!force && !stoppedJustNow && nowPerf - lastPosePushRef.current < PAIR_TELEMETRY_INTERVAL_MS) {
        return;
      }
      lastPosePushRef.current = nowPerf;
      lastPushedMovingRef.current = isMoving;

      const pose: PairTravelerPose = {
        x: Math.round(x * 100) / 100,
        z: Math.round(z * 100) / 100,
        yaw: Math.round(yaw * 1000) / 1000,
        isMoving,
        updatedAt: getServerTime(),
      };
      safeSet(`town_pair_rooms/${roomCode}/travelerPose`, pose).catch(() => {});
    },
    [roomCode]
  );

  // Traveler taps "I'm here!" — validates against target building & shares feedback with BOTH players
  const submitTravelerCheckIn = useCallback(
    async (nearbyBuilding: PlacedBuilding | null, travelerX: number, travelerZ: number) => {
      if (!roomCode || !room?.currentRound || !layout || room.status !== 'PLAYING') {
        return { isCorrect: false };
      }

      const cr = room.currentRound;
      const distToTarget = computeDistanceToBuilding(travelerX, travelerZ, cr.targetWorldPos);

      const isCorrect =
        (nearbyBuilding?.id === cr.targetBuildingId) ||
        distToTarget <= CHECK_IN_RADIUS_METERS;

      const now = getServerTime();

      if (isCorrect) {
        const wrongCount = cr.wrongAttempts || 0;
        const modeBonus = room.commMode === 'SPEAK' ? 100 : 0;
        const diffBonus = room.difficulty === 'HARD' ? 150 : room.difficulty === 'MEDIUM' ? 75 : 0;
        const cleanBonus = wrongCount === 0 ? 100 : 0;
        const pointsEarned = 200 + modeBonus + diffBonus + cleanBonus;

        const feedback: PairCheckInFeedback = {
          id: now,
          buildingId: cr.targetBuildingId,
          buildingNameEn: cr.targetNameEn,
          buildingNameJa: cr.targetNameJa,
          isCorrect: true,
          at: now,
        };

        await safeUpdate(`town_pair_rooms/${roomCode}`, {
          status: 'ROUND_SUCCESS',
          teamScore: (room.teamScore || 0) + pointsEarned,
          streak: (room.streak || 0) + 1,
          'currentRound/completedAt': now,
          'currentRound/lastPointsEarned': pointsEarned,
          lastCheckIn: feedback,
          updatedAt: now,
        });
        return { isCorrect: true, pointsEarned };
      }

      // Wrong building: share exact building name with both Guide & Traveler!
      if (!nearbyBuilding) return { isCorrect: false };

      const feedback: PairCheckInFeedback = {
        id: now,
        buildingId: nearbyBuilding.id,
        buildingNameEn: nearbyBuilding.nameEn,
        buildingNameJa: nearbyBuilding.nameJa,
        isCorrect: false,
        at: now,
      };

      await safeUpdate(`town_pair_rooms/${roomCode}`, {
        streak: 0,
        'currentRound/wrongAttempts': (cr.wrongAttempts || 0) + 1,
        lastCheckIn: feedback,
        updatedAt: now,
      });

      return { isCorrect: false };
    },
    [roomCode, room, layout]
  );

  // Leave the pair room cleanly
  const leavePairRoom = useCallback(async () => {
    if (roomCode && mySlot) {
      try {
        if (mySlot === 'guest') {
          if (room?.status === 'LOBBY') {
            await safeUpdate(`town_pair_rooms/${roomCode}`, {
              guest: null,
              updatedAt: getServerTime(),
            });
          } else {
            await safeUpdate(`town_pair_rooms/${roomCode}/guest`, { online: false });
          }
        } else {
          if (!room?.guest?.online) {
            await safeRemove(`town_pair_rooms/${roomCode}`);
          } else {
            await safeUpdate(`town_pair_rooms/${roomCode}/host`, { online: false });
          }
        }
      } catch {
        // Ignore cleanup failures on exit
      }
    }
    setRoomCode(null);
    setMySlot(null);
    setRoom(null);
    setError(null);
  }, [roomCode, mySlot, room?.status, room?.guest?.online]);

  return {
    roomCode,
    myUid,
    mySlot,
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
    createPairRoom,
    joinPairRoom,
    updateLobbySettings,
    swapRoles,
    startRound,
    sendRadioDirection,
    pushTravelerPose,
    submitTravelerCheckIn,
    leavePairRoom,
  };
}
