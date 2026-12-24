import { useCallback, useEffect, useRef, useState } from 'react';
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
import { computeTypingRaceScore } from './typingEngine';
import type {
  TypingPrompt,
  TypingRacePlayer,
  TypingRaceRoom,
  TypingRaceRoomConfig,
  TypingRacerVehicleId,
  TypingRunnerAppearance,
} from './types';

export const TYPING_MAX_PLAYERS = 4;
const PROGRESS_THROTTLE_MS = 160; // ~6 Hz (within 5-10 Hz classroom RTDB budget)
const COUNTDOWN_LEAD_MS = 3200;

function generateRoomCode(): string {
  return String(8000 + Math.floor(Math.random() * 1000));
}

export interface TypingProgressPayload {
  completedWords: number;
  currentCharRatio: number;
  mistakes: number;
  totalKeystrokes: number;
  accuracy: number;
  finished: boolean;
  finishTimeMs: number | null;
}

export interface UseTypingRaceRoomResult {
  room: TypingRaceRoom | null;
  roomCode: string | null;
  myUid: string | null;
  isHost: boolean;
  loading: boolean;
  error: string | null;
  clearError: () => void;
  createRoom: (params: {
    config: TypingRaceRoomConfig;
    prompts: TypingPrompt[];
    nickname: string;
    avatar: string;
    vehicle: TypingRacerVehicleId;
    appearance?: TypingRunnerAppearance;
    schoolId?: SchoolId;
    classId?: string;
  }) => Promise<string | null>;
  joinRoom: (params: {
    code: string;
    nickname: string;
    avatar: string;
    vehicle: TypingRacerVehicleId;
    appearance?: TypingRunnerAppearance;
  }) => Promise<boolean>;
  updateMyVehicle: (vehicle: TypingRacerVehicleId) => Promise<void>;
  updateMyAppearance: (appearance: TypingRunnerAppearance) => Promise<void>;
  startRace: () => Promise<void>;
  rematchRace: (newPrompts: TypingPrompt[], config?: TypingRaceRoomConfig) => Promise<void>;
  pushProgress: (payload: TypingProgressPayload, forceFlush?: boolean) => void;
  leaveRoom: () => Promise<void>;
}

export function useTypingRaceRoom(): UseTypingRaceRoomResult {
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [room, setRoom] = useState<TypingRaceRoom | null>(null);
  const [myUid, setMyUid] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const throttleTimerRef = useRef<number | null>(null);
  const lastPushAtRef = useRef<number>(0);
  const pendingPayloadRef = useRef<TypingProgressPayload | null>(null);
  const roomCodeRef = useRef<string | null>(null);
  const myUidRef = useRef<string | null>(null);
  const isHostRef = useRef<boolean>(false);

  useEffect(() => {
    roomCodeRef.current = roomCode;
  }, [roomCode]);

  useEffect(() => {
    myUidRef.current = myUid;
  }, [myUid]);

  const isHost = Boolean(room && myUid && room.hostId === myUid);

  useEffect(() => {
    isHostRef.current = isHost;
  }, [isHost]);

  // Subscribe to active room
  useEffect(() => {
    if (!roomCode) {
      setRoom(null);
      return;
    }

    const unsubscribe = safeSubscribe<TypingRaceRoom>(`rooms/${roomCode}`, (data) => {
      if (!data) {
        setRoom(null);
        return;
      }
      setRoom(data);
    });

    return () => {
      unsubscribe();
    };
  }, [roomCode]);

  // Configure onDisconnect handler once joined
  useEffect(() => {
    if (!roomCode || !myUid) return;
    const playerPath = `rooms/${roomCode}/players/${myUid}`;
    safeConfigureOnDisconnectUpdate(playerPath, { online: false }).catch(() => {});
  }, [roomCode, myUid]);

  // Cleanup throttle timer on unmount
  useEffect(() => {
    return () => {
      if (throttleTimerRef.current !== null) {
        window.clearTimeout(throttleTimerRef.current);
        throttleTimerRef.current = null;
      }
    };
  }, []);

  // Auto-mark room GAME_OVER when host sees all online players finished
  useEffect(() => {
    if (!isHost || !room || room.status !== 'RACING' || !roomCode) return;
    const players = Object.values(room.players || {});
    if (players.length === 0) return;
    const activePlayers = players.filter((p) => p.online || p.finished);
    if (activePlayers.length > 0 && activePlayers.every((p) => p.finished)) {
      safeUpdate(`rooms/${roomCode}`, {
        status: 'GAME_OVER',
        updatedAt: getServerTime(),
      }).catch(() => {});
    }
  }, [isHost, room, roomCode]);

  const clearError = useCallback(() => setError(null), []);

  const createRoom = useCallback(
    async (params: {
      config: TypingRaceRoomConfig;
      prompts: TypingPrompt[];
      nickname: string;
      avatar: string;
      vehicle: TypingRacerVehicleId;
      appearance?: TypingRunnerAppearance;
      schoolId?: SchoolId;
      classId?: string;
    }): Promise<string | null> => {
      setLoading(true);
      setError(null);
      try {
        const uid = await ensureAnonymousAuth();
        if (!uid) {
          setError('AUTH_FAILED');
          return null;
        }
        setMyUid(uid);

        let chosenCode = '';
        for (let attempt = 0; attempt < 8; attempt++) {
          const candidate = generateRoomCode();
          const existing = await safeGet<TypingRaceRoom>(`rooms/${candidate}`);
          if (!existing || existing.status === 'CLOSED' || existing.status === 'GAME_OVER') {
            chosenCode = candidate;
            break;
          }
        }
        if (!chosenCode) chosenCode = generateRoomCode();

        const now = getServerTime();
        const hostPlayer: TypingRacePlayer = {
          id: uid,
          nickname: params.nickname.trim().slice(0, 12) || 'Player 1',
          score: 0,
          avatar: params.avatar || '🐼',
          vehicle: params.vehicle,
          ...(params.appearance ? { appearance: params.appearance } : {}),
          completedWords: 0,
          currentCharRatio: 0,
          mistakes: 0,
          totalKeystrokes: 0,
          finished: false,
          finishTimeMs: null,
          online: true,
          joinedAt: now,
        };

        // Strip undefined fields for RTDB hygiene
        const cleanPrompts: TypingPrompt[] = params.prompts.map((p) => ({
          id: p.id,
          displayText: p.displayText,
          canonicalTarget: p.canonicalTarget,
          ...(p.japanese ? { japanese: p.japanese } : {}),
          ...(p.hiragana ? { hiragana: p.hiragana } : {}),
          ...(p.imageUrl ? { imageUrl: p.imageUrl } : {}),
          ...(p.audioUrl ? { audioUrl: p.audioUrl } : {}),
          ...(p.emoji ? { emoji: p.emoji } : {}),
          ...(p.isRomaji ? { isRomaji: true } : {}),
        ...(p.isMath ? { isMath: true } : {}),
        }));

        const roomData: TypingRaceRoom = {
          code: chosenCode,
          hostId: uid,
          gamePlayType: 'TYPING_RACE',
          status: 'LOBBY',
          isStudentHost: true,
          ...(params.schoolId ? { schoolId: params.schoolId } : {}),
          ...(params.classId ? { classId: params.classId } : {}),
          createdAt: now,
          updatedAt: now,
          raceStartTime: 0,
          config: params.config,
          prompts: cleanPrompts,
          players: {
            [uid]: hostPlayer,
          },
        };

        await safeSet(`rooms/${chosenCode}`, roomData);
        safeConfigureOnDisconnectUpdate(`rooms/${chosenCode}`, {
          status: 'CLOSED',
          updatedAt: now,
        }).catch(() => {});

        setRoomCode(chosenCode);
        setRoom(roomData);
        return chosenCode;
      } catch (err) {
        console.warn('[useTypingRaceRoom] createRoom error:', err);
        setError('CREATE_FAILED');
        return null;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const joinRoom = useCallback(
    async (params: {
      code: string;
      nickname: string;
      avatar: string;
      vehicle: TypingRacerVehicleId;
      appearance?: TypingRunnerAppearance;
    }): Promise<boolean> => {
      const cleanCode = params.code.replace(/\D/g, '').slice(0, 4);
      if (cleanCode.length !== 4) {
        setError('INVALID_CODE');
        return false;
      }

      setLoading(true);
      setError(null);
      try {
        const uid = await ensureAnonymousAuth();
        if (!uid) {
          setError('AUTH_FAILED');
          return false;
        }
        setMyUid(uid);

        const existing = await safeGet<TypingRaceRoom>(`rooms/${cleanCode}`);
        if (!existing || existing.gamePlayType !== 'TYPING_RACE') {
          setError('ROOM_NOT_FOUND');
          return false;
        }
        if (existing.status === 'CLOSED') {
          setError('ROOM_CLOSED');
          return false;
        }
        if (existing.status !== 'LOBBY' && !existing.players?.[uid]) {
          setError('ALREADY_STARTED');
          return false;
        }

        const currentPlayers = existing.players || {};
        if (!currentPlayers[uid] && Object.keys(currentPlayers).length >= TYPING_MAX_PLAYERS) {
          setError('ROOM_FULL');
          return false;
        }

        const now = getServerTime();
        const playerNode: TypingRacePlayer = {
          id: uid,
          nickname: params.nickname.trim().slice(0, 12) || 'Player',
          score: 0,
          avatar: params.avatar || '🐼',
          vehicle: params.vehicle,
          ...(params.appearance ? { appearance: params.appearance } : {}),
          completedWords: 0,
          currentCharRatio: 0,
          mistakes: 0,
          totalKeystrokes: 0,
          finished: false,
          finishTimeMs: null,
          online: true,
          joinedAt: now,
        };

        await safeSet(`rooms/${cleanCode}/players/${uid}`, playerNode);
        setRoomCode(cleanCode);
        return true;
      } catch (err) {
        console.warn('[useTypingRaceRoom] joinRoom error:', err);
        setError('JOIN_FAILED');
        return false;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const updateMyVehicle = useCallback(async (vehicle: TypingRacerVehicleId) => {
    const code = roomCodeRef.current;
    const uid = myUidRef.current;
    if (!code || !uid) return;
    await safeUpdate(`rooms/${code}/players/${uid}`, { vehicle }).catch(() => {});
  }, []);

  const updateMyAppearance = useCallback(async (appearance: TypingRunnerAppearance) => {
    const code = roomCodeRef.current;
    const uid = myUidRef.current;
    if (!code || !uid) return;
    await safeUpdate(`rooms/${code}/players/${uid}`, { appearance }).catch(() => {});
  }, []);

  const startRace = useCallback(async () => {
    const code = roomCodeRef.current;
    if (!code || !isHostRef.current) return;
    const now = getServerTime();
    await safeUpdate(`rooms/${code}`, {
      status: 'RACING',
      raceStartTime: now + COUNTDOWN_LEAD_MS,
      updatedAt: now,
    }).catch((err) => {
      console.warn('[useTypingRaceRoom] startRace failed:', err);
    });
  }, []);

  const rematchRace = useCallback(
    async (newPrompts: TypingPrompt[], config?: TypingRaceRoomConfig) => {
      const code = roomCodeRef.current;
      if (!code || !isHostRef.current || !room) return;
      const now = getServerTime();
      const resetPlayers: Record<string, TypingRacePlayer> = {};
      for (const [pid, p] of Object.entries(room.players || {})) {
        resetPlayers[pid] = {
          ...p,
          id: pid,
          score: 0,
          completedWords: 0,
          currentCharRatio: 0,
          mistakes: 0,
          totalKeystrokes: 0,
          finished: false,
          finishTimeMs: null,
        };
      }

      const cleanPrompts: TypingPrompt[] = newPrompts.map((p) => ({
        id: p.id,
        displayText: p.displayText,
        canonicalTarget: p.canonicalTarget,
        ...(p.japanese ? { japanese: p.japanese } : {}),
        ...(p.hiragana ? { hiragana: p.hiragana } : {}),
        ...(p.imageUrl ? { imageUrl: p.imageUrl } : {}),
        ...(p.audioUrl ? { audioUrl: p.audioUrl } : {}),
        ...(p.emoji ? { emoji: p.emoji } : {}),
        ...(p.isRomaji ? { isRomaji: true } : {}),
        ...(p.isMath ? { isMath: true } : {}),
      }));

      await safeUpdate(`rooms/${code}`, {
        status: 'LOBBY',
        raceStartTime: 0,
        prompts: cleanPrompts,
        ...(config ? { config } : {}),
        players: resetPlayers,
        updatedAt: now,
      }).catch(() => {});
    },
    [room]
  );

  const flushProgress = useCallback((payload: TypingProgressPayload) => {
    const code = roomCodeRef.current;
    const uid = myUidRef.current;
    if (!code || !uid) return;
    lastPushAtRef.current = performance.now();
    const score = computeTypingRaceScore(
      payload.completedWords,
      payload.currentCharRatio,
      payload.accuracy,
      payload.finished,
      payload.finishTimeMs
    );
    safeUpdate(`rooms/${code}/players/${uid}`, {
      score,
      completedWords: payload.completedWords,
      currentCharRatio: Number(payload.currentCharRatio.toFixed(3)),
      mistakes: payload.mistakes,
      totalKeystrokes: payload.totalKeystrokes,
      finished: payload.finished,
      finishTimeMs: payload.finishTimeMs,
      online: true,
    }).catch(() => {});
  }, []);

  const pushProgress = useCallback(
    (payload: TypingProgressPayload, forceFlush = false) => {
      pendingPayloadRef.current = payload;
      const nowPerf = performance.now();
      const elapsedSinceLast = nowPerf - lastPushAtRef.current;

      if (forceFlush || payload.finished || elapsedSinceLast >= PROGRESS_THROTTLE_MS) {
        if (throttleTimerRef.current !== null) {
          window.clearTimeout(throttleTimerRef.current);
          throttleTimerRef.current = null;
        }
        flushProgress(payload);
        return;
      }

      if (throttleTimerRef.current === null) {
        throttleTimerRef.current = window.setTimeout(() => {
          throttleTimerRef.current = null;
          if (pendingPayloadRef.current) {
            flushProgress(pendingPayloadRef.current);
          }
        }, Math.max(20, PROGRESS_THROTTLE_MS - elapsedSinceLast));
      }
    },
    [flushProgress]
  );

  const leaveRoom = useCallback(async () => {
    const code = roomCodeRef.current;
    const uid = myUidRef.current;
    const hostNow = isHostRef.current;

    if (throttleTimerRef.current !== null) {
      window.clearTimeout(throttleTimerRef.current);
      throttleTimerRef.current = null;
    }

    setRoomCode(null);
    setRoom(null);

    if (!code || !uid) return;
    try {
      if (hostNow) {
        await safeUpdate(`rooms/${code}`, {
          status: 'CLOSED',
          updatedAt: getServerTime(),
        });
      } else {
        await safeRemove(`rooms/${code}/players/${uid}`);
      }
    } catch {
      // Non-fatal
    }
  }, []);

  return {
    room,
    roomCode,
    myUid,
    isHost,
    loading,
    error,
    clearError,
    createRoom,
    joinRoom,
    updateMyVehicle,
    updateMyAppearance,
    startRace,
    rematchRace,
    pushProgress,
    leaveRoom,
  };
}
