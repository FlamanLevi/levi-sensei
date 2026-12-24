import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ensureAnonymousAuth } from '@/services/firebase';
import {
  getServerTime,
  initServerTimeSync,
  safeConfigureOnDisconnectUpdate,
  safeRemove,
  safeSet,
  safeSubscribe,
  safeUpdate,
} from '@/services/rtdbSafe';
import { clearClassRoomPointers, sweepStaleRooms } from '@/services/roomSweeper';
import type { QuizRoomState } from '@/games/quiz/types';
import { generateUniqueRoomPin } from '../quiz/useQuizRoom';
import type { SchoolId } from '@/types/roster';
import {
  generateDeluxePizzaToppings,
  generateDemoBurgerConfig,
  PARFAIT_ICE_CREAM_FLAVORS,
  type BurgerConfig,
  type DishType,
  type IceCreamFlavorId,
  type ToppingId,
} from './orderRules';
import {
  DEFAULT_PARFAIT_PIZZA_STATE,
  type ParfaitPizzaOrder,
  type ParfaitPizzaRoomState,
} from './types';

const DEMO_ORDERS: Array<{
  id: string;
  nickname: string;
  seat: number;
  avatar: string;
  dish: DishType;
  toppings: ToppingId[];
}> = [
  {
    id: 'demo_01',
    nickname: 'Yuki',
    seat: 1,
    avatar: '🦊',
    dish: 'parfait',
    toppings: ['strawberries', 'bananas', 'cherries', 'kiwis'],
  },
  {
    id: 'demo_02',
    nickname: 'Ren',
    seat: 4,
    avatar: '🦁',
    dish: 'pizza',
    toppings: ['tomatoes', 'mushrooms', 'green_peppers', 'sausage'],
  },
  {
    id: 'demo_03',
    nickname: 'Hana',
    seat: 7,
    avatar: '🐰',
    dish: 'parfait',
    toppings: ['peaches', 'melons', 'oranges', 'strawberries'],
  },
  {
    id: 'demo_04',
    nickname: 'Sota',
    seat: 11,
    avatar: '🐼',
    dish: 'pizza',
    toppings: ['corn', 'potatoes', 'onions', 'carrots', 'sausage'],
  },
  {
    id: 'demo_05',
    nickname: 'Mei',
    seat: 15,
    avatar: '🐱',
    dish: 'parfait',
    toppings: ['apples', 'pineapples', 'bananas', 'cherries'],
  },
  {
    id: 'demo_06',
    nickname: 'Kaito',
    seat: 19,
    avatar: '🐶',
    dish: 'pizza',
    toppings: ['cabbage', 'tomatoes', 'cucumbers', 'mushrooms', 'corn'],
  },
  {
    id: 'demo_07',
    nickname: 'Aoi',
    seat: 23,
    avatar: '🐨',
    dish: 'parfait',
    toppings: ['kiwis', 'melons', 'pineapples', 'oranges', 'cherries'],
  },
  {
    id: 'demo_08',
    nickname: 'Haruto',
    seat: 28,
    avatar: '🐯',
    dish: 'pizza',
    toppings: ['green_peppers', 'onions', 'tomatoes', 'potatoes'],
  },
];

export function useParfaitPizzaHostRoom() {
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [room, setRoom] = useState<QuizRoomState | null>(null);
  const [ordersMap, setOrdersMap] = useState<Record<string, ParfaitPizzaOrder>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const metaRef = useRef<{ schoolId?: SchoolId; classId?: string; code?: string }>({});

  useEffect(() => {
    initServerTimeSync();
  }, []);

  useEffect(() => {
    if (!roomCode) {
      setRoom(null);
      setOrdersMap({});
      return;
    }

    let throttleTimer: ReturnType<typeof setTimeout> | null = null;
    let latestOrders: Record<string, ParfaitPizzaOrder> = {};

    const unsubRoom = safeSubscribe<QuizRoomState>(
      `rooms/${roomCode}`,
      (data) => {
        setRoom(data || null);
      },
      (err) => {
        setError(err?.message || 'Room sync error');
      }
    );

    const unsubOrders = safeSubscribe<Record<string, ParfaitPizzaOrder>>(
      `roomResponses/${roomCode}`,
      (data) => {
        latestOrders = data ? { ...data } : {};
        if (!data || Object.keys(latestOrders).length === 0) {
          if (throttleTimer) {
            clearTimeout(throttleTimer);
            throttleTimer = null;
          }
          setOrdersMap({});
          return;
        }
        if (!throttleTimer) {
          throttleTimer = setTimeout(() => {
            throttleTimer = null;
            setOrdersMap({ ...latestOrders });
          }, 120);
        }
      }
    );

    return () => {
      unsubRoom();
      unsubOrders();
      if (throttleTimer) clearTimeout(throttleTimer);
    };
  }, [roomCode]);

  const createRoom = useCallback(
    async (
      schoolId?: SchoolId,
      classId?: string,
      initialOverrides?: Partial<ParfaitPizzaRoomState>
    ): Promise<string | null> => {
      setLoading(true);
      setError(null);
      try {
        sweepStaleRooms().catch(() => {});
        const hostId = await ensureAnonymousAuth();
        const isTest = !schoolId || !classId || classId === 'TEST';
        const code = await generateUniqueRoomPin({
          isTestGame: isTest,
          grade: 'ES_G4',
          classId: isTest ? 'TEST' : classId,
        });
        const now = getServerTime();

        const studioState: ParfaitPizzaRoomState = {
          ...DEFAULT_PARFAIT_PIZZA_STATE,
          ...initialOverrides,
          updatedAt: now,
        };

        const initialRoom: QuizRoomState = {
          code,
          hostId,
          createdAt: now,
          updatedAt: now,
          status: 'PARFAIT_PIZZA',
          subject: 'ENGLISH',
          grade: 'ES_G4',
          unit: 'Unit 7: What do you want?',
          schoolId,
          classId: isTest ? 'TEST' : classId,
          recordRoster: !isTest,
          isStudentHost: false,
          isTestGame: isTest,
          mode: 'INDIVIDUAL',
          teamAssignment: 'AUTO_BALANCE',
          teamCount: 2,
          deliveryStream: 'STREAM_B_MULTIPLAYER',
          ipadDisplayMode: 'MIRRORED',
          totalQuestions: 1,
          currentQuestionIndex: 0,
          currentQuestion: null,
          players: {},
          responses: {},
          teamScores: {},
          awardToggles: { effortGrowth: false, skillChallenge: false, funSurprise: false },
          troubleWords: {},
          boundStudents: {},
          gamePlayType: 'PARFAIT_PIZZA',
          parfaitPizzaState: studioState,
        };

        await safeRemove(`roomResponses/${code}`).catch(() => {});
        await safeRemove(`roomPlayers/${code}`).catch(() => {});
        await safeSet(`rooms/${code}`, initialRoom);
        await safeConfigureOnDisconnectUpdate(`rooms/${code}`, {
          hostDisconnectedAt: now,
        });

        if (schoolId && classId && !isTest) {
          const pointer = {
            code,
            gamePlayType: 'PARFAIT_PIZZA',
            unit: 'Unit 7: Parfait & Pizza Studio',
            isTeacher: true,
            updatedAt: now,
          };
          await Promise.all([
            safeSet(
              `schools/${schoolId}/classes/${classId}/analyticsSummary/teacherRoom`,
              pointer
            ),
            safeSet(
              `schools/${schoolId}/classes/${classId}/analyticsSummary/activeRoom`,
              pointer
            ),
          ]).catch(() => {});
        }

        metaRef.current = { schoolId, classId, code };
        setRoomCode(code);
        setRoom(initialRoom);
        setLoading(false);
        return code;
      } catch (err: any) {
        setError(err?.message || 'Could not start Parfait & Pizza Studio room');
        setLoading(false);
        return null;
      }
    },
    []
  );

  const updateStudioState = useCallback(
    async (partial: Partial<ParfaitPizzaRoomState>) => {
      if (!roomCode) return;
      await safeUpdate(`rooms/${roomCode}/parfaitPizzaState`, {
        ...partial,
        updatedAt: getServerTime(),
      }).catch(() => {});
    },
    [roomCode]
  );

  const setSpotlight = useCallback(
    async (playerId: string | null) => {
      if (!roomCode) return;
      await safeUpdate(`rooms/${roomCode}/parfaitPizzaState`, {
        spotlightPlayerId: playerId,
        highlightedToppingId: null,
        updatedAt: getServerTime(),
      }).catch(() => {});
    },
    [roomCode]
  );

  const markPresented = useCallback(
    async (playerId: string, presented: boolean) => {
      if (!roomCode) return;
      if (presented) {
        await safeSet(`rooms/${roomCode}/parfaitPizzaState/presentedIds/${playerId}`, true).catch(
          () => {}
        );
      } else {
        await safeRemove(`rooms/${roomCode}/parfaitPizzaState/presentedIds/${playerId}`).catch(
          () => {}
        );
      }
    },
    [roomCode]
  );

  const resetPresented = useCallback(async () => {
    if (!roomCode) return;
    await safeRemove(`rooms/${roomCode}/parfaitPizzaState/presentedIds`).catch(() => {});
  }, [roomCode]);

  const pulseTopping = useCallback(
    async (toppingId: ToppingId | null) => {
      if (!roomCode) return;
      await safeUpdate(`rooms/${roomCode}/parfaitPizzaState`, {
        highlightedToppingId: toppingId,
        updatedAt: getServerTime(),
      }).catch(() => {});
    },
    [roomCode]
  );

  const addDemoOrders = useCallback(
    async (dish: DishType, count = 10) => {
      if (!roomCode) return;
      const now = getServerTime();
      const parfaitPool: ToppingId[] = [
        'strawberries',
        'bananas',
        'cherries',
        'kiwis',
        'peaches',
        'melons',
        'oranges',
        'apples',
        'pineapples',
      ];
      const pizzaVegPool: ToppingId[] = [
        'tomatoes',
        'mushrooms',
        'green_peppers',
        'onions',
        'cabbage',
        'corn',
        'carrots',
        'cucumbers',
        'potatoes',
      ];
      const avatars = ['🦊', '🦁', '🐰', '🐼', '🐱', '🐶', '🐨', '🐯', '🐸', '🐧'];
      const writes: Promise<unknown>[] = [];

      for (let i = 0; i < count; i++) {
        const seat = i + 1;
        const id = `demo_${String(seat).padStart(2, '0')}`;
        const toppings: ToppingId[] = [];
        let iceCreamFlavors: IceCreamFlavorId[] | undefined;
        let burgerConfig: BurgerConfig | undefined;

        if (dish === 'burger') {
          burgerConfig = generateDemoBurgerConfig(seat);
        } else {
          const pool = dish === 'parfait' ? parfaitPool : pizzaVegPool;
          if (dish === 'pizza' && seat === 1) {
            // Showcase a full 20-topping (80+ piece) Deluxe Pizza right on seat #1!
            toppings.push(...generateDeluxePizzaToppings());
          } else if (seat === 3) {
            // Showcase a dramatic mono-topping order (6x strawberries or 12x mushrooms)
            const mono: ToppingId = dish === 'parfait' ? 'strawberries' : 'mushrooms';
            const qty = dish === 'parfait' ? 6 : 12;
            for (let k = 0; k < qty; k++) toppings.push(mono);
          } else if (seat % 4 === 0) {
            // Multiples mix (e.g., 3x favorite + 2x secondary + 1x accent)
            const fav = pool[(seat * 2) % pool.length];
            const sec = pool[(seat * 2 + 3) % pool.length];
            const acc = dish === 'pizza' ? 'sausage' : pool[(seat * 2 + 5) % pool.length];
            if (dish === 'pizza') {
              toppings.push(fav, fav, fav, fav, sec, sec, sec, acc, acc, acc);
            } else {
              toppings.push(fav, fav, fav, sec, sec, acc);
            }
          } else {
            const pickCount = dish === 'pizza' ? 8 + ((seat * 3) % 7) : 3 + ((seat * 3) % 4);
            for (let k = 0; k < pickCount; k++) {
              const item = pool[(seat * 2 + k * 3) % pool.length];
              toppings.push(item);
            }
            if (dish === 'pizza' && seat % 2 === 0 && toppings.length < 19) {
              toppings.push('sausage', 'sausage');
            }
          }

          if (dish === 'parfait') {
            const flavorPool = PARFAIT_ICE_CREAM_FLAVORS.map((f) => f.id);
            const scoopCount = 1 + (seat % 3); // 1, 2, or 3 scoops
            iceCreamFlavors = [];
            for (let s = 0; s < scoopCount; s++) {
              iceCreamFlavors.push(flavorPool[(seat * 3 + s * 2) % flavorPool.length]);
            }
          }
        }

        const order: ParfaitPizzaOrder = {
          playerId: id,
          nickname: `#${seat}`,
          attendanceNumber: seat,
          avatar: avatars[i % avatars.length],
          dish,
          toppings,
          ...(iceCreamFlavors ? { iceCreamFlavors } : {}),
          ...(burgerConfig ? { burgerConfig } : {}),
          submittedAt: now + i * 25,
          updatedAt: now + i * 25,
        };
        writes.push(safeSet(`roomResponses/${roomCode}/${id}`, order));
        writes.push(
          safeSet(`rooms/${roomCode}/players/${id}`, {
            id,
            nickname: `#${seat}`,
            attendanceNumber: seat,
            avatar: avatars[i % avatars.length],
            score: 0,
            streak: 0,
            maxStreak: 0,
            correctCount: 0,
            totalAnswered: 0,
            fastestTimeMs: 999999,
            joinedAt: now,
            answers: {},
          })
        );
      }
      await Promise.all(writes).catch(() => {});
    },
    [roomCode]
  );

  const clearDemoOrders = useCallback(async () => {
    if (!roomCode) return;
    const writes: Promise<unknown>[] = [];
    for (let seat = 1; seat <= 40; seat++) {
      const id = `demo_${String(seat).padStart(2, '0')}`;
      writes.push(safeRemove(`roomResponses/${roomCode}/${id}`));
      writes.push(safeRemove(`rooms/${roomCode}/players/${id}`));
      writes.push(safeRemove(`rooms/${roomCode}/parfaitPizzaState/presentedIds/${id}`));
    }
    await Promise.all(writes).catch(() => {});
  }, [roomCode]);

  const closeRoom = useCallback(async () => {
    const code = roomCode || metaRef.current.code;
    if (!code) return;
    const { schoolId, classId } = metaRef.current;
    try {
      await safeUpdate(`rooms/${code}`, {
        status: 'CLOSED',
        updatedAt: getServerTime(),
      });
      if (schoolId && classId && classId !== 'TEST') {
        await clearClassRoomPointers(schoolId, classId, code).catch(() => {});
      }
    } catch {}
    setRoomCode(null);
    setRoom(null);
    setOrdersMap({});
  }, [roomCode]);

  const studioState: ParfaitPizzaRoomState = useMemo(
    () => ({
      ...DEFAULT_PARFAIT_PIZZA_STATE,
      ...(room?.parfaitPizzaState || {}),
      presentedIds: room?.parfaitPizzaState?.presentedIds || {},
    }),
    [room?.parfaitPizzaState]
  );

  const orders: ParfaitPizzaOrder[] = useMemo(() => {
    return Object.values(ordersMap)
      .filter((o): o is ParfaitPizzaOrder => Boolean(o && o.playerId && o.dish))
      .sort((a, b) => (a.submittedAt || 0) - (b.submittedAt || 0));
  }, [ordersMap]);

  const connectedCount = useMemo(
    () => Object.keys(room?.players || {}).length,
    [room?.players]
  );

  const hasDemoOrders = useMemo(
    () => orders.some((o) => o.playerId.startsWith('demo_')),
    [orders]
  );

  return {
    roomCode,
    room,
    studioState,
    orders,
    connectedCount,
    hasDemoOrders,
    loading,
    error,
    createRoom,
    updateStudioState,
    setSpotlight,
    markPresented,
    resetPresented,
    pulseTopping,
    addDemoOrders,
    clearDemoOrders,
    closeRoom,
  };
}

export function useParfaitPizzaStudentOrder(
  roomCode: string | null,
  playerId: string | null
) {
  const [submittedOrder, setSubmittedOrder] = useState<ParfaitPizzaOrder | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!roomCode || !playerId) {
      setSubmittedOrder(null);
      return;
    }
    const unsub = safeSubscribe<ParfaitPizzaOrder>(
      `roomResponses/${roomCode}/${playerId}`,
      (data) => {
        setSubmittedOrder(data || null);
      }
    );
    return () => unsub();
  }, [roomCode, playerId]);

  const submitOrder = useCallback(
    async (
      dish: DishType,
      toppings: ToppingId[],
      meta: { nickname: string; attendanceNumber?: number; avatar?: string },
      iceCreamFlavors?: IceCreamFlavorId[],
      burgerConfig?: BurgerConfig
    ): Promise<boolean> => {
      if (!roomCode || !playerId) return false;
      setSubmitting(true);
      try {
        const now = getServerTime();
        const order: ParfaitPizzaOrder = {
          playerId,
          nickname: meta.nickname || 'Chef',
          ...(meta.attendanceNumber !== undefined
            ? { attendanceNumber: meta.attendanceNumber }
            : {}),
          ...(meta.avatar ? { avatar: meta.avatar } : {}),
          dish,
          toppings: [...toppings],
          ...(dish === 'parfait' && iceCreamFlavors && iceCreamFlavors.length > 0
            ? { iceCreamFlavors: [...iceCreamFlavors] }
            : {}),
          ...(dish === 'burger' && burgerConfig
            ? { burgerConfig: { ...burgerConfig } }
            : {}),
          submittedAt: submittedOrder?.submittedAt || now,
          updatedAt: now,
        };
        await safeSet(`roomResponses/${roomCode}/${playerId}`, order);
        setSubmittedOrder(order);
        setSubmitting(false);
        return true;
      } catch {
        setSubmitting(false);
        return false;
      }
    },
    [roomCode, playerId, submittedOrder?.submittedAt]
  );

  return {
    submittedOrder,
    submitting,
    submitOrder,
  };
}
