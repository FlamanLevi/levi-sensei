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
import type {
  TypingCourse,
  TypingDifficulty,
  TypingPrompt,
  TypingRunnerAppearance,
} from '../types';
import {
  BOMB_MAX_PLAYERS,
  BOMB_STARTING_HEARTS,
  applyBombExplosion,
  applyDefusePass,
  computeNextFuseMs,
  startNextBombRound,
  type BombMatchState,
  type BombPlayerState,
} from './bombEngine';

const COUNTDOWN_LEAD_MS = 3200;
const EXPLODE_PAUSE_MS = 1900;
const PROGRESS_THROTTLE_MS = 160; // ~6 Hz

function generateBombRoomCode(): string {
  return String(7000 + Math.floor(Math.random() * 1000));
}

export interface BombRoomConfig {
  course: TypingCourse;
  difficulty: TypingDifficulty;
}

export interface BombRoomPlayerNode {
  id: string;
  nickname: string;
  score: number;
  avatar: string;
  appearance?: TypingRunnerAppearance;
  hearts: number;
  defuses: number;
  powerThrows: number;
  eliminated: boolean;
  currentCharRatio: number;
  online: boolean;
  joinedAt: number;
}

export interface BombResponseNode {
  passSeq: number;
  targetId?: string | null;
  solvedAt: number;
}

export interface TypingBombRoom {
  code: string;
  hostId: string;
  gamePlayType: 'TYPING_BOMB';
  status: 'LOBBY' | 'COUNTDOWN' | 'ACTIVE' | 'GAME_OVER' | 'CLOSED';
  schoolId?: string;
  classId?: string;
  createdAt: number;
  updatedAt: number;
  raceStartTime: number;
  config: BombRoomConfig;
  prompts: TypingPrompt[];
  bombState?: BombMatchState;
  players?: Record<string, BombRoomPlayerNode>;
  responses?: Record<string, BombResponseNode>;
}

function toBombPlayerStates(
  playersMap: Record<string, BombRoomPlayerNode> | undefined,
  myUid: string | null,
  fallbackAppearance: TypingRunnerAppearance
): BombPlayerState[] {
  if (!playersMap) return [];
  return Object.values(playersMap)
    .sort((a, b) => a.joinedAt - b.joinedAt)
    .map((p) => ({
      id: p.id,
      nickname: p.nickname,
      avatar: p.avatar,
      appearance: p.appearance || fallbackAppearance,
      hearts: p.hearts ?? BOMB_STARTING_HEARTS,
      defuses: p.defuses ?? 0,
      powerThrows: p.powerThrows ?? 0,
      eliminated: Boolean(p.eliminated),
      isMe: p.id === myUid,
      currentCharRatio: p.currentCharRatio ?? 0,
      online: p.online !== false,
      joinedAt: p.joinedAt,
      score: p.score ?? 0,
    }));
}

export function useTypingBombRoom(defaultAppearance: TypingRunnerAppearance) {
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [room, setRoom] = useState<TypingBombRoom | null>(null);
  const [myUid, setMyUid] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lastHandledSeqRef = useRef<number>(-1);
  const roomRef = useRef<TypingBombRoom | null>(null);
  const roomCodeRef = useRef<string | null>(null);
  const myUidRef = useRef<string | null>(null);
  const throttleTimerRef = useRef<number | null>(null);
  const lastPushAtRef = useRef<number>(0);
  const pendingRatioRef = useRef<number | null>(null);

  const isHost = Boolean(room && myUid && room.hostId === myUid);

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  useEffect(() => {
    roomCodeRef.current = roomCode;
  }, [roomCode]);

  useEffect(() => {
    myUidRef.current = myUid;
  }, [myUid]);

  // Subscribe to room
  useEffect(() => {
    if (!roomCode) {
      setRoom(null);
      return;
    }
    const unsubscribe = safeSubscribe<TypingBombRoom>(`rooms/${roomCode}`, (data) => {
      setRoom(data || null);
    });
    return () => {
      unsubscribe();
    };
  }, [roomCode]);

  // Configure onDisconnect for my player node
  useEffect(() => {
    if (!roomCode || !myUid) return;
    safeConfigureOnDisconnectUpdate(`rooms/${roomCode}/players/${myUid}`, { online: false }).catch(() => {});
  }, [roomCode, myUid]);

  // Cleanup throttle timer
  useEffect(() => {
    return () => {
      if (throttleTimerRef.current !== null) {
        window.clearTimeout(throttleTimerRef.current);
      }
    };
  }, []);

  // Host-authoritative: process incoming defuse claims & countdown/fuse/explosion timers
  useEffect(() => {
    if (!isHost || !roomCode) return;

    const timer = window.setInterval(() => {
      const r = roomRef.current;
      if (!r || !r.players) return;
      const now = getServerTime();

      if (r.status === 'COUNTDOWN' && r.raceStartTime > 0 && now >= r.raceStartTime) {
        const list = toBombPlayerStates(r.players, myUidRef.current, defaultAppearance);
        const alive = list.filter((p) => p.online !== false);
        const starter = alive[Math.floor(Math.random() * Math.max(1, alive.length))] ?? list[0];
        if (!starter) return;
        const initFuse = computeNextFuseMs(r.config.difficulty, 0, false);
        const bombState: BombMatchState = {
          phase: 'ACTIVE',
          holderId: starter.id,
          prevHolderId: null,
          passSeq: 1,
          promptIndex: 0,
          fuseDurationMs: initFuse,
          fuseStartedAt: now,
          fuseExpiresAt: now + initFuse,
          totalDefuses: 0,
          lastPowerThrow: false,
          lastExplodedId: null,
          explodedAt: 0,
          winnerId: null,
        };
        lastHandledSeqRef.current = 0;
        safeUpdate(`rooms/${roomCode}`, {
          status: 'ACTIVE',
          bombState,
          updatedAt: now,
        }).catch(() => {});
        return;
      }

      if (r.status !== 'ACTIVE' || !r.bombState) return;
      const bs = r.bombState;
      const playersList = toBombPlayerStates(r.players, myUidRef.current, defaultAppearance);

      if (bs.phase === 'ACTIVE') {
        // Check if current holder submitted a defuse matching passSeq
        const claim = r.responses?.[bs.holderId];
        if (claim && claim.passSeq === bs.passSeq && lastHandledSeqRef.current !== bs.passSeq) {
          lastHandledSeqRef.current = bs.passSeq;
          const { nextState, nextPlayers } = applyDefusePass(
            bs,
            playersList,
            now,
            r.config.difficulty,
            claim.targetId || null
          );
          const prevHolder = nextPlayers.find((p) => p.id === bs.holderId);
          const updates: Record<string, unknown> = {
            bombState: nextState,
            updatedAt: now,
          };
          if (prevHolder) {
            updates[`players/${prevHolder.id}/defuses`] = prevHolder.defuses;
            updates[`players/${prevHolder.id}/powerThrows`] = prevHolder.powerThrows;
            updates[`players/${prevHolder.id}/currentCharRatio`] = 0;
            updates[`players/${prevHolder.id}/score`] = prevHolder.score ?? 0;
          }
          safeUpdate(`rooms/${roomCode}`, updates).catch(() => {});
          return;
        }

        // Check fuse expiry
        if (now >= bs.fuseExpiresAt && lastHandledSeqRef.current !== bs.passSeq) {
          lastHandledSeqRef.current = bs.passSeq;
          const { nextState, nextPlayers } = applyBombExplosion(bs, playersList, now, r.config.difficulty);
          const blasted = nextPlayers.find((p) => p.id === bs.holderId);
          const updates: Record<string, unknown> = {
            bombState: nextState,
            updatedAt: now,
          };
          if (blasted) {
            updates[`players/${blasted.id}/hearts`] = blasted.hearts;
            updates[`players/${blasted.id}/eliminated`] = blasted.eliminated;
            updates[`players/${blasted.id}/currentCharRatio`] = 0;
            updates[`players/${blasted.id}/score`] = blasted.score ?? 0;
          }
          safeUpdate(`rooms/${roomCode}`, updates).catch(() => {});
        }
      } else if (bs.phase === 'EXPLODING' && now - bs.explodedAt >= EXPLODE_PAUSE_MS) {
        const nextRound = startNextBombRound(bs, playersList, now, r.config.difficulty);
        safeUpdate(`rooms/${roomCode}`, {
          status: nextRound.phase === 'GAME_OVER' ? 'GAME_OVER' : 'ACTIVE',
          bombState: nextRound,
          updatedAt: now,
        }).catch(() => {});
      }
    }, 180);

    return () => window.clearInterval(timer);
  }, [isHost, roomCode, defaultAppearance]);

  const clearError = useCallback(() => setError(null), []);

  const createRoom = useCallback(
    async (params: {
      config: BombRoomConfig;
      prompts: TypingPrompt[];
      nickname: string;
      avatar: string;
      appearance: TypingRunnerAppearance;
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
        for (let i = 0; i < 8; i++) {
          const candidate = generateBombRoomCode();
          const existing = await safeGet<TypingBombRoom>(`rooms/${candidate}`);
          if (!existing || existing.status === 'CLOSED' || existing.status === 'GAME_OVER') {
            chosenCode = candidate;
            break;
          }
        }
        if (!chosenCode) chosenCode = generateBombRoomCode();

        const now = getServerTime();
        const hostPlayer: BombRoomPlayerNode = {
          id: uid,
          nickname: params.nickname.trim().slice(0, 12) || 'Player 1',
          score: BOMB_STARTING_HEARTS * 80,
          avatar: params.avatar || '💣',
          appearance: params.appearance,
          hearts: BOMB_STARTING_HEARTS,
          defuses: 0,
          powerThrows: 0,
          eliminated: false,
          currentCharRatio: 0,
          online: true,
          joinedAt: now,
        };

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

        const roomData: TypingBombRoom = {
          code: chosenCode,
          hostId: uid,
          gamePlayType: 'TYPING_BOMB',
          status: 'LOBBY',
          ...(params.schoolId ? { schoolId: params.schoolId } : {}),
          ...(params.classId ? { classId: params.classId } : {}),
          createdAt: now,
          updatedAt: now,
          raceStartTime: 0,
          config: params.config,
          prompts: cleanPrompts,
          players: { [uid]: hostPlayer },
        };

        await safeSet(`rooms/${chosenCode}`, roomData);
        safeConfigureOnDisconnectUpdate(`rooms/${chosenCode}`, {
          status: 'CLOSED',
          updatedAt: now,
        }).catch(() => {});

        lastHandledSeqRef.current = -1;
        setRoomCode(chosenCode);
        setRoom(roomData);
        return chosenCode;
      } catch (err) {
        console.warn('[useTypingBombRoom] createRoom error:', err);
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
      appearance: TypingRunnerAppearance;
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

        const existing = await safeGet<TypingBombRoom>(`rooms/${cleanCode}`);
        if (!existing || existing.gamePlayType !== 'TYPING_BOMB') {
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
        const currentCount = Object.keys(existing.players || {}).length;
        if (currentCount >= BOMB_MAX_PLAYERS && !existing.players?.[uid]) {
          setError('ROOM_FULL');
          return false;
        }

        const now = getServerTime();
        const playerNode: BombRoomPlayerNode = {
          id: uid,
          nickname: params.nickname.trim().slice(0, 12) || `Player ${currentCount + 1}`,
          score: BOMB_STARTING_HEARTS * 80,
          avatar: params.avatar || '🐼',
          appearance: params.appearance,
          hearts: BOMB_STARTING_HEARTS,
          defuses: 0,
          powerThrows: 0,
          eliminated: false,
          currentCharRatio: 0,
          online: true,
          joinedAt: now,
        };

        await safeSet(`rooms/${cleanCode}/players/${uid}`, playerNode);
        setRoomCode(cleanCode);
        return true;
      } catch (err) {
        console.warn('[useTypingBombRoom] joinRoom error:', err);
        setError('JOIN_FAILED');
        return false;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const startMatch = useCallback(async () => {
    if (!roomCodeRef.current || !isHost) return;
    const now = getServerTime();
    await safeUpdate(`rooms/${roomCodeRef.current}`, {
      status: 'COUNTDOWN',
      raceStartTime: now + COUNTDOWN_LEAD_MS,
      updatedAt: now,
    });
  }, [isHost]);

  const rematchMatch = useCallback(
    async (newPrompts: TypingPrompt[], config?: BombRoomConfig) => {
      if (!roomCodeRef.current || !isHost || !roomRef.current?.players) return;
      const now = getServerTime();
      const resetPlayers: Record<string, BombRoomPlayerNode> = {};
      for (const [id, p] of Object.entries(roomRef.current.players)) {
        resetPlayers[id] = {
          ...p,
          hearts: BOMB_STARTING_HEARTS,
          defuses: 0,
          powerThrows: 0,
          eliminated: false,
          currentCharRatio: 0,
          score: BOMB_STARTING_HEARTS * 80,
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
      lastHandledSeqRef.current = -1;
      await safeUpdate(`rooms/${roomCodeRef.current}`, {
        status: 'LOBBY',
        raceStartTime: 0,
        config: config || roomRef.current.config,
        prompts: cleanPrompts,
        players: resetPlayers,
        bombState: null,
        responses: null,
        updatedAt: now,
      });
    },
    [isHost]
  );

  const submitDefuse = useCallback(async (passSeq: number, targetId?: string | null) => {
    const code = roomCodeRef.current;
    const uid = myUidRef.current;
    if (!code || !uid) return;
    await safeSet(`rooms/${code}/responses/${uid}`, {
      passSeq,
      targetId: targetId || null,
      solvedAt: getServerTime(),
    });
  }, []);

  const pushCharRatio = useCallback((ratio: number) => {
    const code = roomCodeRef.current;
    const uid = myUidRef.current;
    if (!code || !uid) return;
    pendingRatioRef.current = ratio;
    const now = performance.now();
    const wait = PROGRESS_THROTTLE_MS - (now - lastPushAtRef.current);
    const flush = () => {
      throttleTimerRef.current = null;
      if (pendingRatioRef.current === null || !roomCodeRef.current || !myUidRef.current) return;
      lastPushAtRef.current = performance.now();
      const val = pendingRatioRef.current;
      pendingRatioRef.current = null;
      safeUpdate(`rooms/${roomCodeRef.current}/players/${myUidRef.current}`, {
        currentCharRatio: val,
      }).catch(() => {});
    };
    if (wait <= 0) {
      flush();
    } else if (throttleTimerRef.current === null) {
      throttleTimerRef.current = window.setTimeout(flush, wait);
    }
  }, []);

  const leaveRoom = useCallback(async () => {
    const code = roomCodeRef.current;
    const uid = myUidRef.current;
    if (code && uid) {
      if (isHost) {
        await safeUpdate(`rooms/${code}`, { status: 'CLOSED', updatedAt: getServerTime() }).catch(() => {});
      } else {
        await safeRemove(`rooms/${code}/players/${uid}`).catch(() => {});
      }
    }
    setRoomCode(null);
    setRoom(null);
    setError(null);
    lastHandledSeqRef.current = -1;
  }, [isHost]);

  return {
    room,
    roomCode,
    myUid,
    isHost,
    loading,
    error,
    clearError,
    players: toBombPlayerStates(room?.players, myUid, defaultAppearance),
    createRoom,
    joinRoom,
    startMatch,
    rematchMatch,
    submitDefuse,
    pushCharRatio,
    leaveRoom,
  };
}
