import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ensureAnonymousAuth } from '@/services/firebase';
import {
  getServerTime,
  safeConfigureOnDisconnectUpdate,
  safeRemove,
  safeSet,
  safeSubscribe,
  safeUpdate,
} from '@/services/rtdbSafe';
import type { QuizPlayer, QuizRoomState } from '../../quiz/types';
import { generateUniqueRoomPin } from '../../quiz/useQuizRoom';
import type { SchoolId } from '@/types/roster';
import type { KartThemeId } from '../../suzuka_grand_prix/kartPresets';
import { STARTER_KART_THEMES } from '@/services/shopCatalog';
import { generateTownLayout } from '../../town_navigator/townGenerator';
import { getPlayerColor } from '../../town_navigator/multiplayer/useTownRoom';
import { buildAllRangeArenaBeacons } from '../engine/deckBuilder';
import {
  DEFAULT_SKY_SETTINGS,
  type SkyAircraftType,
  type SkyCameraMode,
  type SkyGameSettings,
  type SkyPlanePose,
  type SkyPlayerTelemetry,
  type SkyPromptCard,
  type SkyRemotePlane,
  type SkyRoomRoundState,
} from '../engine/types';

const GRACE_WINDOW_MS = 4000;

export interface SkyClaimPayload {
  targetIndex: number;
  targetSerial?: number;
  cardId: string;
  isCorrect: boolean;
  score: number;
  streak: number;
  correctCount: number;
  nickname: string;
  claimedAt: number;
}

type CompactArenaBeacon = SkyRoomRoundState['arenaBeacons'][number];

function toCompactBeacon(b: ReturnType<typeof buildAllRangeArenaBeacons>[number]): CompactArenaBeacon {
  return {
    id: b.id,
    cardId: b.cardId,
    shapeIndex: b.shapeIndex,
    colorHex: b.colorHex,
    x: b.x,
    y: b.y,
    z: b.z,
    isLandmark: b.isLandmark,
    buildingId: b.buildingId,
  };
}

function buildPersistentWaveBeacons(
  deck: SkyPromptCard[],
  targetIdx: number,
  seed: number
): CompactArenaBeacon[] {
  if (deck.length === 0) return [];
  const waveSize = Math.min(8, deck.length);
  const waveCards: SkyPromptCard[] = [];
  for (let i = 0; i < waveSize; i++) {
    waveCards.push(deck[(targetIdx + i) % deck.length]);
  }
  return buildAllRangeArenaBeacons(waveCards, deck[targetIdx % deck.length].id, seed, 8).map(
    toCompactBeacon
  );
}

function resolveNextArenaBeacons(st: SkyRoomRoundState, nextIdx: number): CompactArenaBeacon[] {
  const deck = st.deck || [];
  if (deck.length === 0) return [];
  const nextCard = deck[nextIdx % deck.length];
  if (st.settings.persistentField) {
    const alreadyPresent = (st.arenaBeacons || []).some((b) => b.cardId === nextCard.id);
    if (alreadyPresent) return st.arenaBeacons;
    return buildPersistentWaveBeacons(deck, nextIdx, st.townSeed + nextIdx * 37);
  }
  return buildAllRangeArenaBeacons(deck, nextCard.id, st.townSeed + nextIdx * 37, 8).map(
    toCompactBeacon
  );
}

export interface UseSkyRoomOptions {
  role: 'HOST' | 'STUDENT';
  roomCode?: string | null;
  playerId?: string | null;
  schoolId?: SchoolId;
  classId?: string;
}

export function useSkyRoom({
  role,
  roomCode: initialRoomCode = null,
  playerId = null,
  schoolId = 'futakotamagawa',
  classId,
}: UseSkyRoomOptions) {
  const [roomCode, setRoomCode] = useState<string | null>(initialRoomCode);
  const [room, setRoom] = useState<QuizRoomState | null>(null);
  const [skyState, setSkyState] = useState<SkyRoomRoundState | null>(null);
  const [players, setPlayers] = useState<Record<string, QuizPlayer>>({});
  const [telemetryMap, setTelemetryMap] = useState<Record<string, SkyPlayerTelemetry>>({});
  const [claimsMap, setClaimsMap] = useState<Record<string, SkyClaimPayload>>({});
  const [isCreating, setIsCreating] = useState(false);

  const skyStateRef = useRef<SkyRoomRoundState | null>(null);
  skyStateRef.current = skyState;
  const playersRef = useRef<Record<string, QuizPlayer>>({});
  playersRef.current = players;

  // Keep synced if parent passes a new roomCode
  useEffect(() => {
    if (initialRoomCode && initialRoomCode !== roomCode) {
      setRoomCode(initialRoomCode);
    }
  }, [initialRoomCode, roomCode]);

  // Subscribe to room, players, 5 Hz telemetry (`roomPlayers`), and ring claims (`roomResponses`)
  useEffect(() => {
    if (!roomCode) return;

    const unsubRoom = safeSubscribe<QuizRoomState & { skyState?: SkyRoomRoundState }>(
      `rooms/${roomCode}`,
      (val) => {
        if (!val) {
          setRoom(null);
          setSkyState(null);
          return;
        }
        setRoom(val);
        setSkyState(val.skyState ?? null);
      }
    );

    const unsubPlayers = safeSubscribe<Record<string, QuizPlayer>>(
      `rooms/${roomCode}/players`,
      (val) => setPlayers(val ?? {})
    );

    const unsubTelemetry = safeSubscribe<Record<string, SkyPlayerTelemetry>>(
      `roomPlayers/${roomCode}`,
      (val) => setTelemetryMap(val ?? {})
    );

    const unsubClaims = safeSubscribe<Record<string, SkyClaimPayload>>(
      `roomResponses/${roomCode}`,
      (val) => setClaimsMap(val ?? {})
    );

    return () => {
      unsubRoom();
      unsubPlayers();
      unsubTelemetry();
      unsubClaims();
    };
  }, [roomCode]);

  // Build normalized remote planes array for SkyRally3DStage
  const remotePlanes: SkyRemotePlane[] = useMemo(() => {
    const out: SkyRemotePlane[] = [];
    for (const [pid, tel] of Object.entries(telemetryMap)) {
      if (role === 'STUDENT' && pid === playerId) continue;
      if (!tel || typeof tel.x !== 'number') continue;
      out.push({
        playerId: pid,
        nickname: tel.n || players[pid]?.nickname || 'Pilot',
        color: tel.c || getPlayerColor(pid, players[pid]?.attendanceNumber),
        aircraftType: tel.a || 'JET',
        themeId: tel.k || 'RED_COMET',
        x: tel.x,
        y: tel.y,
        z: tel.z,
        heading: ((tel.h || 0) * Math.PI) / 180,
        pitch: ((tel.p || 0) * Math.PI) / 180,
        roll: ((tel.r || 0) * Math.PI) / 180,
        speed: tel.v || 24,
        boosting: tel.b === 1,
        score: tel.s || 0,
        streak: tel.st || 0,
        correctCount: tel.ok || 0,
        updatedAt: tel.t || 0,
      });
    }
    return out;
  }, [telemetryMap, players, role, playerId]);

  // HOST: Authoritative All-Range Shared-Target Resolution (CLOSING_WINDOW & SUDDEN_SNATCH)
  const resolvingTargetRef = useRef<number>(-1);
  useEffect(() => {
    if (role !== 'HOST' || !roomCode || !skyState || skyState.phase !== 'FLYING') return;
    if (skyState.settings.flightMode !== 'ALL_RANGE') return;
    if (skyState.settings.scrambleRule === 'PERSONAL_SCRAMBLE') return;

    const currIdx = skyState.sharedTargetIndex;
    const currentSerial = skyState.targetSerial ?? currIdx;
    const matchingClaims = Object.entries(claimsMap)
      .filter(
        ([, c]) =>
          c &&
          c.isCorrect &&
          (c.targetSerial !== undefined
            ? c.targetSerial === currentSerial
            : c.targetIndex === currIdx)
      )
      .sort((a, b) => (a[1].claimedAt || 0) - (b[1].claimedAt || 0));

    if (matchingClaims.length === 0) return;

    const [firstPid, firstClaim] = matchingClaims[0];
    const now = getServerTime();

    const advanceToNextTarget = async () => {
      if (resolvingTargetRef.current === currentSerial) return;
      resolvingTargetRef.current = currentSerial;
      const deck = skyState.deck || [];
      if (deck.length === 0) return;
      const nextIdx = (currIdx + 1) % deck.length;
      const nextBeacons = resolveNextArenaBeacons(skyState, nextIdx);

      await safeRemove(`roomResponses/${roomCode}`).catch(() => {});
      await safeUpdate(`rooms/${roomCode}/skyState`, {
        sharedTargetIndex: nextIdx,
        targetSerial: currentSerial + 1,
        graceWindowEndsAt: null,
        firstStrikeBy: null,
        firstStrikeNickname: null,
        arenaBeacons: nextBeacons,
        audioPingCounter: (skyState.audioPingCounter || 0) + 1,
      }).catch(() => {});
    };

    if (skyState.settings.scrambleRule === 'SUDDEN_SNATCH') {
      void advanceToNextTarget();
      return;
    }

    // CLOSING_WINDOW: Start 4-second golden grace countdown on first strike
    if (!skyState.firstStrikeBy) {
      safeUpdate(`rooms/${roomCode}/skyState`, {
        firstStrikeBy: firstPid,
        firstStrikeNickname: firstClaim.nickname || 'Pilot',
        graceWindowEndsAt: now + GRACE_WINDOW_MS,
      }).catch(() => {});
    }
  }, [role, roomCode, skyState, claimsMap]);

  // HOST: Grace window expiration timer & match end timer
  useEffect(() => {
    if (role !== 'HOST' || !roomCode || !skyState || skyState.phase !== 'FLYING') return;

    const timer = window.setInterval(() => {
      const st = skyStateRef.current;
      if (!st || st.phase !== 'FLYING') return;
      const now = getServerTime();

      // Match duration elapsed -> FINISH!
      if (st.endsAt && now >= st.endsAt) {
        safeUpdate(`rooms/${roomCode}/skyState`, {
          phase: 'FINISHED',
          graceWindowEndsAt: null,
        }).catch(() => {});
        return;
      }

      // Grace window expired -> advance shared target!
      if (
        st.settings.flightMode === 'ALL_RANGE' &&
        st.settings.scrambleRule === 'CLOSING_WINDOW' &&
        st.graceWindowEndsAt &&
        now >= st.graceWindowEndsAt
      ) {
        const currIdx = st.sharedTargetIndex;
        const currentSerial = st.targetSerial ?? currIdx;
        if (resolvingTargetRef.current === currentSerial) return;
        resolvingTargetRef.current = currentSerial;
        const deck = st.deck || [];
        if (deck.length === 0) return;
        const nextIdx = (currIdx + 1) % deck.length;
        const nextBeacons = resolveNextArenaBeacons(st, nextIdx);

        void safeRemove(`roomResponses/${roomCode}`).catch(() => {});
        safeUpdate(`rooms/${roomCode}/skyState`, {
          sharedTargetIndex: nextIdx,
          targetSerial: currentSerial + 1,
          graceWindowEndsAt: null,
          firstStrikeBy: null,
          firstStrikeNickname: null,
          arenaBeacons: nextBeacons,
          audioPingCounter: (st.audioPingCounter || 0) + 1,
        }).catch(() => {});
      }
    }, 250);

    return () => window.clearInterval(timer);
  }, [role, roomCode, skyState?.phase]);

  // HOST: Create a new Stream B Sky Rally room
  const createRoom = useCallback(
    async (settings: SkyGameSettings = DEFAULT_SKY_SETTINGS) => {
      setIsCreating(true);
      try {
        const hostId = await ensureAnonymousAuth();
        const isTest = classId === 'TEST' || classId === 'test';
        const code = await generateUniqueRoomPin({
          isTestGame: isTest,
          classId,
        });
        const now = getServerTime();
        const townSeed = Math.floor(Math.random() * 900000) + 100000;

        const initialSkyState: SkyRoomRoundState = {
          phase: 'LOBBY',
          townSeed,
          startedAt: null,
          endsAt: null,
          settings,
          deck: [],
          sharedTargetIndex: 0,
          targetSerial: 0,
          graceWindowEndsAt: null,
          firstStrikeBy: null,
          firstStrikeNickname: null,
          arenaBeacons: [],
          hostCameraMode: 'HOST_BLIMP',
          audioPingCounter: 0,
        };

        const roomData: Record<string, unknown> = {
          code,
          roomCode: code,
          hostId,
          status: 'LOBBY',
          gamePlayType: 'SKY_RALLY',
          subject: 'ENGLISH',
          schoolId,
          classId: classId || null,
          isTestGame: isTest,
          createdAt: now,
          updatedAt: now,
          skyState: initialSkyState,
          settings: {
            gamePlayType: 'SKY_RALLY',
            gameMode: 'INDIVIDUAL',
            questionCount: 12,
          },
        };

        await safeSet(`rooms/${code}`, roomData);
        await safeConfigureOnDisconnectUpdate(`rooms/${code}`, { status: 'CLOSED' });

        // Publish active classroom pointer for Zero-PIN 1-Tap iPad Launch
        if (schoolId && classId && classId !== 'TEST') {
          const pointer = {
            code,
            pin: code,
            roomCode: code,
            gamePlayType: 'SKY_RALLY',
            isTeacher: true,
            hostId,
            updatedAt: now,
          };
          await Promise.all([
            safeSet(`schools/${schoolId}/classes/${classId}/analyticsSummary/teacherRoom`, pointer).catch(() => {}),
            safeSet(`schools/${schoolId}/classes/${classId}/analyticsSummary/activeRoom`, pointer).catch(() => {}),
          ]);
        }

        setRoomCode(code);
        return code;
      } finally {
        setIsCreating(false);
      }
    },
    [schoolId, classId]
  );

  // HOST: Update SkyGameSettings in Lobby or Live
  const updateSettings = useCallback(
    async (partial: Partial<SkyGameSettings>) => {
      if (!roomCode || !skyStateRef.current) return;
      const next: SkyGameSettings = { ...skyStateRef.current.settings, ...partial };
      await safeUpdate(`rooms/${roomCode}/skyState`, {
        settings: next,
      });
    },
    [roomCode]
  );

  const setHostCameraMode = useCallback(
    async (mode: SkyCameraMode) => {
      if (!roomCode) return;
      await safeUpdate(`rooms/${roomCode}/skyState`, { hostCameraMode: mode }).catch(() => {});
    },
    [roomCode]
  );

  // HOST: Start Flight Rally (publishes shared prompt deck + arena beacons + 3s countdown)
  const startFlight = useCallback(
    async (deck: SkyPromptCard[]) => {
      if (!roomCode || !skyStateRef.current || deck.length === 0) return;
      const st = skyStateRef.current;
      const now = getServerTime();
      const startedAt = now + 3000;
      const endsAt = startedAt + st.settings.durationSec * 1000;
      resolvingTargetRef.current = -1;

      const beacons = st.settings.persistentField
        ? buildPersistentWaveBeacons(deck, 0, st.townSeed)
        : buildAllRangeArenaBeacons(deck, deck[0].id, st.townSeed, 8).map(toCompactBeacon);

      const resetUpdates: Record<string, unknown> = {};
      for (const pid of Object.keys(playersRef.current)) {
        resetUpdates[`rooms/${roomCode}/players/${pid}/score`] = 0;
        resetUpdates[`rooms/${roomCode}/players/${pid}/currentStreak`] = 0;
        resetUpdates[`rooms/${roomCode}/players/${pid}/correctCount`] = 0;
        resetUpdates[`roomPlayers/${roomCode}/${pid}/s`] = 0;
        resetUpdates[`roomPlayers/${roomCode}/${pid}/st`] = 0;
        resetUpdates[`roomPlayers/${roomCode}/${pid}/ok`] = 0;
      }

      await safeRemove(`roomResponses/${roomCode}`).catch(() => {});
      if (Object.keys(resetUpdates).length > 0) {
        await safeUpdate('/', resetUpdates).catch(() => {});
      }
      await safeUpdate(`rooms/${roomCode}`, {
        status: 'SKY_RALLY',
        updatedAt: now,
        skyState: {
          ...st,
          phase: 'FLYING',
          startedAt,
          endsAt,
          deck,
          sharedTargetIndex: 0,
          targetSerial: 0,
          graceWindowEndsAt: null,
          firstStrikeBy: null,
          firstStrikeNickname: null,
          arenaBeacons: beacons,
          audioPingCounter: (st.audioPingCounter || 0) + 1,
        },
      });
    },
    [roomCode]
  );

  const finishFlight = useCallback(async () => {
    if (!roomCode) return;
    await safeUpdate(`rooms/${roomCode}/skyState`, {
      phase: 'FINISHED',
      graceWindowEndsAt: null,
    }).catch(() => {});
  }, [roomCode]);

  const returnToLobby = useCallback(async () => {
    if (!roomCode || !skyStateRef.current) return;
    await safeUpdate(`rooms/${roomCode}`, {
      status: 'LOBBY',
      skyState: {
        ...skyStateRef.current,
        phase: 'LOBBY',
        startedAt: null,
        endsAt: null,
        graceWindowEndsAt: null,
        firstStrikeBy: null,
        firstStrikeNickname: null,
      },
    }).catch(() => {});
  }, [roomCode]);

  // HOST: Spawn classroom practice AI wingmen bots
  const spawnBots = useCallback(
    async (count: number = 6) => {
      if (!roomCode) return;
      const botNames = ['Sora', 'Haru', 'Yuki', 'Ren', 'Hina', 'Kaito', 'Mei', 'Leo'];
      const silhouettes: SkyAircraftType[] = ['JET', 'PROP', 'PAPER'];
      const now = getServerTime();

      const updates: Record<string, unknown> = {};
      for (let i = 0; i < count; i++) {
        const botId = `bot_sky_${i + 1}`;
        const name = `${botNames[i % botNames.length]} (AI)`;
        const themeId = (STARTER_KART_THEMES[i % STARTER_KART_THEMES.length] || 'RED_COMET') as KartThemeId;
        const angle = (i / Math.max(1, count)) * Math.PI * 2;
        updates[`rooms/${roomCode}/players/${botId}`] = {
          id: botId,
          nickname: name,
          score: 0,
          streak: 0,
          isBot: true,
          joinedAt: now,
          avatar: '✈️',
        };
        updates[`roomPlayers/${roomCode}/${botId}`] = {
          x: Math.round(Math.sin(angle) * 70),
          y: 32 + (i % 3) * 4,
          z: Math.round(Math.cos(angle) * 70),
          h: Math.round((angle * 180) / Math.PI),
          p: 0,
          r: 0,
          v: 24,
          b: 0,
          a: silhouettes[i % silhouettes.length],
          k: themeId,
          c: getPlayerColor(botId, i + 1),
          n: name,
          s: 0,
          st: 0,
          ok: 0,
          t: now,
        } satisfies SkyPlayerTelemetry;
      }
      await safeUpdate('/', updates).catch(() => {});
    },
    [roomCode]
  );

  // HOST: Cleanly close room & clear active pointer
  const closeRoom = useCallback(async () => {
    if (!roomCode) return;
    await safeUpdate(`rooms/${roomCode}`, { status: 'CLOSED' }).catch(() => {});
    await safeRemove(`roomPlayers/${roomCode}`).catch(() => {});
    await safeRemove(`roomResponses/${roomCode}`).catch(() => {});
    if (schoolId && classId) {
      await safeRemove(`schools/${schoolId}/classes/${classId}/analyticsSummary/activeRoom`).catch(() => {});
      await safeRemove(`schools/${schoolId}/classes/${classId}/analyticsSummary/teacherRoom`).catch(() => {});
    }
  }, [roomCode, schoolId, classId]);

  // STUDENT: Push throttled 5 Hz aircraft telemetry
  const lastPushRef = useRef<number>(0);
  const pushTelemetry = useCallback(
    (
      pose: SkyPlanePose,
      meta: {
        nickname: string;
        aircraftType: SkyAircraftType;
        themeId: KartThemeId;
        score: number;
        streak: number;
        correctCount: number;
      }
    ) => {
      if (!roomCode || !playerId) return;
      const now = performance.now();
      if (now - lastPushRef.current < 190) return;
      lastPushRef.current = now;

      const packet: SkyPlayerTelemetry = {
        x: Math.round(pose.x * 10) / 10,
        y: Math.round(pose.y * 10) / 10,
        z: Math.round(pose.z * 10) / 10,
        h: Math.round((pose.heading * 180) / Math.PI),
        p: Math.round((pose.pitch * 180) / Math.PI),
        r: Math.round((pose.roll * 180) / Math.PI),
        v: Math.round(pose.speed),
        b: pose.boosting ? 1 : 0,
        a: meta.aircraftType,
        k: meta.themeId,
        c: getPlayerColor(playerId),
        n: meta.nickname.slice(0, 10),
        s: meta.score,
        st: meta.streak,
        ok: meta.correctCount,
        t: getServerTime(),
      };

      safeSet(`roomPlayers/${roomCode}/${playerId}`, packet).catch(() => {});
    },
    [roomCode, playerId]
  );

  // STUDENT: Report ring claim + score update
  const submitRingClaim = useCallback(
    async (payload: SkyClaimPayload) => {
      if (!roomCode || !playerId) return;
      await Promise.all([
        safeSet(`roomResponses/${roomCode}/${playerId}`, payload).catch(() => {}),
        safeUpdate(`rooms/${roomCode}/players/${playerId}`, {
          score: payload.score,
          currentStreak: payload.streak,
          correctCount: payload.correctCount,
        }).catch(() => {}),
      ]);
    },
    [roomCode, playerId]
  );

  // Layout helper for host town landmark building lookups
  const townLayout = useMemo(() => {
    if (!skyState?.townSeed) return null;
    return generateTownLayout(skyState.townSeed, { schoolId });
  }, [skyState?.townSeed, schoolId]);

  return {
    roomCode,
    room,
    skyState,
    players,
    remotePlanes,
    townLayout,
    isCreating,
    createRoom,
    updateSettings,
    setHostCameraMode,
    startFlight,
    finishFlight,
    returnToLobby,
    spawnBots,
    closeRoom,
    pushTelemetry,
    submitRingClaim,
  };
}
