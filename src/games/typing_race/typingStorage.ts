import { ensureAnonymousAuth } from '@/services/firebase';
import { getServerTime, safeGet, safeUpdate } from '@/services/rtdbSafe';
import { addRewardsToProfile } from '@/services/studentProfile';
import type { SchoolId, StudentProfile } from '@/types/roster';
import { getRandomAvatarEmoji, generateDefaultCallsign } from '@/types/roster';
import { makeBucketKey } from './typingEngine';
import {
  DEFAULT_RUNNER_APPEARANCE,
  type SpellLeaderboardEntry,
  type SpellWordMastery,
  type TypingBucketBest,
  type TypingLeaderboardEntry,
  type TypingRaceRunResult,
  type TypingRunnerAppearance,
  type TypingStudentStats,
} from './types';

const LOCAL_STORAGE_KEY = 'levi_typing_race_stats_v1';
const APPEARANCE_STORAGE_KEY = 'levi_typing_race_appearance_v1';

export function formatLocalDateKey(timestampMs: number): string {
  const d = new Date(timestampMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatMonthKey(timestampMs: number): string {
  const d = new Date(timestampMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function createEmptyStats(): TypingStudentStats {
  return {
    totalRaces: 0,
    totalWordsTyped: 0,
    bests: {},
    daily: {},
    bombBestDefuses: 0,
    bombWins: 0,
    spellStage: 1,
    spellMasteredCount: 0,
    spellWordMastery: {},
  };
}

function sanitizeMasteryMap(raw: unknown): Record<string, SpellWordMastery> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, SpellWordMastery> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!v || typeof v !== 'object') continue;
    const rec = v as Partial<SpellWordMastery>;
    const lvl = typeof rec.level === 'number' && Number.isFinite(rec.level) ? Math.max(0, Math.min(3, Math.floor(rec.level))) : 0;
    out[k] = {
      level: lvl as 0 | 1 | 2 | 3,
      streak: typeof rec.streak === 'number' && Number.isFinite(rec.streak) ? Math.max(0, Math.floor(rec.streak)) : 0,
      attempts: typeof rec.attempts === 'number' && Number.isFinite(rec.attempts) ? Math.max(0, Math.floor(rec.attempts)) : 0,
      noHintClears: typeof rec.noHintClears === 'number' && Number.isFinite(rec.noHintClears) ? Math.max(0, Math.floor(rec.noHintClears)) : 0,
      lastPracticedAt: typeof rec.lastPracticedAt === 'number' && Number.isFinite(rec.lastPracticedAt) ? rec.lastPracticedAt : 0,
    };
  }
  return out;
}

function countMastered(map: Record<string, SpellWordMastery>): number {
  let c = 0;
  for (const rec of Object.values(map)) {
    if (rec.noHintClears > 0) c++;
  }
  return c;
}

function sanitizeStats(raw: unknown): TypingStudentStats {
  if (!raw || typeof raw !== 'object') return createEmptyStats();
  const obj = raw as Partial<TypingStudentStats>;
  const masteryMap = sanitizeMasteryMap(obj.spellWordMastery);
  return {
    totalRaces: typeof obj.totalRaces === 'number' && Number.isFinite(obj.totalRaces) ? obj.totalRaces : 0,
    totalWordsTyped:
      typeof obj.totalWordsTyped === 'number' && Number.isFinite(obj.totalWordsTyped)
        ? obj.totalWordsTyped
        : 0,
    bests: obj.bests && typeof obj.bests === 'object' ? { ...obj.bests } : {},
    daily: obj.daily && typeof obj.daily === 'object' ? { ...obj.daily } : {},
    bombBestDefuses:
      typeof obj.bombBestDefuses === 'number' && Number.isFinite(obj.bombBestDefuses)
        ? obj.bombBestDefuses
        : 0,
    bombWins:
      typeof obj.bombWins === 'number' && Number.isFinite(obj.bombWins)
        ? obj.bombWins
        : 0,
    spellStage:
      typeof obj.spellStage === 'number' && Number.isFinite(obj.spellStage) && obj.spellStage >= 1
        ? Math.floor(obj.spellStage)
        : 1,
    spellMasteredCount: Math.max(
      countMastered(masteryMap),
      typeof obj.spellMasteredCount === 'number' && Number.isFinite(obj.spellMasteredCount)
        ? Math.floor(obj.spellMasteredCount)
        : 0
    ),
    spellWordMastery: masteryMap,
  };
}

export function loadLocalTypingStats(): TypingStudentStats {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return createEmptyStats();
    return sanitizeStats(JSON.parse(raw));
  } catch {
    return createEmptyStats();
  }
}

function saveLocalTypingStats(stats: TypingStudentStats): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors
  }
}

export function getBucketBest(stats: TypingStudentStats, bucketKey: string): TypingBucketBest | null {
  return stats.bests[bucketKey] || null;
}

export function getTodayBucketBest(stats: TypingStudentStats, bucketKey: string): number | null {
  const todayKey = formatLocalDateKey(getServerTime());
  const val = stats.daily[todayKey]?.[bucketKey];
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

export interface SaveTypingResultResponse {
  isNewAllTimeBest: boolean;
  isNewDailyBest: boolean;
  updatedStats: TypingStudentStats;
  xpEarned: number;
  goldEarned: number;
}

/**
 * Save a completed Typing Race run to localStorage immediately, and for real
 * student seats (1–35, never Guest or Seat 00 Teacher/Tester), persist to RTDB
 * and credit XP/Gold into the student's real Eigo Shop wallet.
 */
export async function saveTypingRunResult(
  result: TypingRaceRunResult,
  profile: StudentProfile | null
): Promise<SaveTypingResultResponse> {
  const now = getServerTime();
  const bucketKey = makeBucketKey(result.course, result.difficulty, result.count);
  const dateKey = formatLocalDateKey(now);

  const current = loadLocalTypingStats();
  const prevBest = current.bests[bucketKey];
  const prevDailyBest = current.daily[dateKey]?.[bucketKey];

  const isCompletedFull = result.completedWords >= result.totalQuestions && result.elapsedMs > 0;
  const isNewAllTimeBest =
    isCompletedFull && (!prevBest || result.elapsedMs < prevBest.bestTimeMs);
  const isNewDailyBest =
    isCompletedFull && (prevDailyBest === undefined || result.elapsedMs < prevDailyBest);

  const nextBests: Record<string, TypingBucketBest> = { ...current.bests };
  if (isCompletedFull) {
    const resolvedSplits = isNewAllTimeBest
      ? result.wordSplitsMs
      : prevBest?.wordSplitsMs;
    nextBests[bucketKey] = {
      bestTimeMs: isNewAllTimeBest ? result.elapsedMs : (prevBest?.bestTimeMs ?? result.elapsedMs),
      bestAccuracy: Math.max(prevBest?.bestAccuracy ?? 0, result.accuracy),
      bestWpm: Math.max(prevBest?.bestWpm ?? 0, result.wpm),
      achievedAt: isNewAllTimeBest ? now : (prevBest?.achievedAt ?? now),
      ...(resolvedSplits && resolvedSplits.length > 0 ? { wordSplitsMs: resolvedSplits } : {}),
    };
  }

  const nextDaily: Record<string, Record<string, number>> = { ...current.daily };
  if (isCompletedFull) {
    const dayEntry = { ...(nextDaily[dateKey] || {}) };
    if (prevDailyBest === undefined || result.elapsedMs < prevDailyBest) {
      dayEntry[bucketKey] = result.elapsedMs;
    }
    nextDaily[dateKey] = dayEntry;
  }

  // Keep at most 180 most recent calendar days in localStorage to stay compact
  const sortedDates = Object.keys(nextDaily).sort();
  if (sortedDates.length > 180) {
    for (const oldDate of sortedDates.slice(0, sortedDates.length - 180)) {
      delete nextDaily[oldDate];
    }
  }

  const updatedStats: TypingStudentStats = {
    totalRaces: current.totalRaces + 1,
    totalWordsTyped: current.totalWordsTyped + result.completedWords,
    bests: nextBests,
    daily: nextDaily,
  };

  saveLocalTypingStats(updatedStats);

  // Reward formula
  const xpEarned =
    15 +
    result.completedWords * 3 +
    (result.accuracy >= 95 ? 10 : 0) +
    (result.mode === 'MULTIPLAYER' && result.rank === 1 && (result.playerCount || 1) >= 2 ? 10 : 0);
  const goldEarned =
    10 +
    result.completedWords * 2 +
    (isNewAllTimeBest ? 15 : 0);

  // Strict Seat 00 & Guest isolation: ONLY persist to RTDB for real student seats 1–35
  const isRealStudent =
    Boolean(profile) &&
    !profile!.isGuest &&
    profile!.attendanceNumber > 0 &&
    Boolean(profile!.schoolId) &&
    Boolean(profile!.classId) &&
    profile!.classId !== 'GUEST' &&
    profile!.classId !== 'TEST';

  if (isRealStudent && profile) {
    try {
      await ensureAnonymousAuth();
      const studentPath = `schools/${profile.schoolId}/classes/${profile.classId}/students/${profile.attendanceNumber}/typingStats`;
      await safeUpdate(studentPath, {
        totalRaces: updatedStats.totalRaces,
        totalWordsTyped: updatedStats.totalWordsTyped,
        bests: updatedStats.bests,
        daily: updatedStats.daily,
        updatedAt: now,
      });
    } catch (err) {
      console.warn('[typingStorage] Failed to sync typingStats to RTDB:', err);
    }

    try {
      await addRewardsToProfile(
        profile.schoolId,
        profile.classId,
        profile.attendanceNumber,
        xpEarned,
        goldEarned,
        result.completedWords,
        result.totalQuestions
      );
    } catch (err) {
      console.warn('[typingStorage] Failed to credit XP/Gold:', err);
    }
  }

  return {
    isNewAllTimeBest,
    isNewDailyBest,
    updatedStats,
    xpEarned,
    goldEarned,
  };
}

/**
 * Sync local typingStats with cloud RTDB typingStats for a real student seat (merges bests cleanly).
 */
export async function syncTypingStatsWithCloud(profile: StudentProfile | null): Promise<TypingStudentStats> {
  const local = loadLocalTypingStats();
  if (!profile || profile.isGuest || profile.attendanceNumber <= 0 || profile.classId === 'GUEST' || profile.classId === 'TEST') {
    return local;
  }

  try {
    const cloudPath = `schools/${profile.schoolId}/classes/${profile.classId}/students/${profile.attendanceNumber}/typingStats`;
    const cloudRaw = await safeGet<TypingStudentStats>(cloudPath);
    if (!cloudRaw) return local;

    const cloud = sanitizeStats(cloudRaw);
    const mergedBests: Record<string, TypingBucketBest> = { ...local.bests };
    for (const [key, cBest] of Object.entries(cloud.bests)) {
      const lBest = mergedBests[key];
      if (!lBest || cBest.bestTimeMs < lBest.bestTimeMs) {
        mergedBests[key] = cBest;
      } else {
        mergedBests[key] = {
          ...lBest,
          bestAccuracy: Math.max(lBest.bestAccuracy, cBest.bestAccuracy || 0),
          bestWpm: Math.max(lBest.bestWpm, cBest.bestWpm || 0),
        };
      }
    }

    const mergedDaily: Record<string, Record<string, number>> = { ...local.daily };
    for (const [dateKey, dayMap] of Object.entries(cloud.daily)) {
      if (!dayMap || typeof dayMap !== 'object') continue;
      const mergedDay = { ...(mergedDaily[dateKey] || {}) };
      for (const [bKey, timeMs] of Object.entries(dayMap)) {
        if (typeof timeMs !== 'number' || !Number.isFinite(timeMs)) continue;
        if (mergedDay[bKey] === undefined || timeMs < mergedDay[bKey]) {
          mergedDay[bKey] = timeMs;
        }
      }
      mergedDaily[dateKey] = mergedDay;
    }

    const mergedMastery: Record<string, SpellWordMastery> = { ...(local.spellWordMastery || {}) };
    for (const [k, cRec] of Object.entries(cloud.spellWordMastery || {})) {
      const lRec = mergedMastery[k];
      if (!lRec) {
        mergedMastery[k] = cRec;
      } else {
        mergedMastery[k] = {
          level: Math.max(lRec.level, cRec.level) as 0 | 1 | 2 | 3,
          streak: Math.max(lRec.streak, cRec.streak),
          attempts: Math.max(lRec.attempts, cRec.attempts),
          noHintClears: Math.max(lRec.noHintClears, cRec.noHintClears),
          lastPracticedAt: Math.max(lRec.lastPracticedAt, cRec.lastPracticedAt),
        };
      }
    }

    const merged: TypingStudentStats = {
      totalRaces: Math.max(local.totalRaces, cloud.totalRaces),
      totalWordsTyped: Math.max(local.totalWordsTyped, cloud.totalWordsTyped),
      bests: mergedBests,
      daily: mergedDaily,
      bombBestDefuses: Math.max(local.bombBestDefuses ?? 0, cloud.bombBestDefuses ?? 0),
      bombWins: Math.max(local.bombWins ?? 0, cloud.bombWins ?? 0),
      spellStage: Math.max(local.spellStage ?? 1, cloud.spellStage ?? 1),
      spellMasteredCount: countMastered(mergedMastery),
      spellWordMastery: mergedMastery,
    };

    saveLocalTypingStats(merged);
    return merged;
  } catch {
    return local;
  }
}

export interface SaveSpellQuestResultInput {
  masteryUpdates: Record<string, SpellWordMastery>;
  stageCleared: boolean;
  wordsCompleted: number;
  noHintSolves: number;
  accuracy: number;
}

export interface SaveSpellQuestResultResponse {
  updatedStats: TypingStudentStats;
  newStage: number;
  xpEarned: number;
  goldEarned: number;
}

export async function saveSpellQuestStageResult(
  input: SaveSpellQuestResultInput,
  profile: StudentProfile | null
): Promise<SaveSpellQuestResultResponse> {
  const now = getServerTime();
  const current = loadLocalTypingStats();
  const mergedMastery: Record<string, SpellWordMastery> = {
    ...(current.spellWordMastery || {}),
    ...input.masteryUpdates,
  };

  // Prune oldest entries beyond 250 keys to keep RTDB compact
  const keys = Object.keys(mergedMastery);
  if (keys.length > 250) {
    keys.sort((a, b) => (mergedMastery[a].lastPracticedAt || 0) - (mergedMastery[b].lastPracticedAt || 0));
    for (const oldKey of keys.slice(0, keys.length - 250)) {
      delete mergedMastery[oldKey];
    }
  }

  const nextStage = (current.spellStage ?? 1) + (input.stageCleared ? 1 : 0);
  const masteredCount = countMastered(mergedMastery);

  const updatedStats: TypingStudentStats = {
    ...current,
    totalRaces: current.totalRaces + 1,
    totalWordsTyped: current.totalWordsTyped + input.wordsCompleted,
    spellStage: nextStage,
    spellMasteredCount: masteredCount,
    spellWordMastery: mergedMastery,
  };

  saveLocalTypingStats(updatedStats);

  const xpEarned =
    20 +
    input.wordsCompleted * 4 +
    input.noHintSolves * 6 +
    (input.accuracy >= 95 ? 10 : 0);
  const goldEarned =
    12 +
    input.wordsCompleted * 2 +
    input.noHintSolves * 4;

  const isRealStudent =
    Boolean(profile) &&
    !profile!.isGuest &&
    profile!.attendanceNumber > 0 &&
    Boolean(profile!.schoolId) &&
    Boolean(profile!.classId) &&
    profile!.classId !== 'GUEST' &&
    profile!.classId !== 'TEST';

  if (isRealStudent && profile) {
    try {
      await ensureAnonymousAuth();
      const studentPath = `schools/${profile.schoolId}/classes/${profile.classId}/students/${profile.attendanceNumber}/typingStats`;
      await safeUpdate(studentPath, {
        totalRaces: updatedStats.totalRaces,
        totalWordsTyped: updatedStats.totalWordsTyped,
        spellStage: nextStage,
        spellMasteredCount: masteredCount,
        spellWordMastery: mergedMastery,
        updatedAt: now,
      });
    } catch (err) {
      console.warn('[typingStorage] Failed to sync spell mastery to RTDB:', err);
    }

    try {
      await addRewardsToProfile(
        profile.schoolId,
        profile.classId,
        profile.attendanceNumber,
        xpEarned,
        goldEarned,
        input.wordsCompleted,
        Math.max(1, input.wordsCompleted)
      );
    } catch (err) {
      console.warn('[typingStorage] Failed to credit spell XP/Gold:', err);
    }
  }

  return {
    updatedStats,
    newStage: nextStage,
    xpEarned,
    goldEarned,
  };
}

export async function fetchClassSpellLeaderboard(
  schoolId: SchoolId,
  classId: string
): Promise<SpellLeaderboardEntry[]> {
  if (!schoolId || !classId || classId === 'GUEST' || classId === 'TEST') return [];

  try {
    const studentsMap = await safeGet<Record<string, RawClassStudentNode>>(
      `schools/${schoolId}/classes/${classId}/students`
    );
    if (!studentsMap || typeof studentsMap !== 'object') return [];

    const rows: Array<Omit<SpellLeaderboardEntry, 'rank'>> = [];
    for (const [key, node] of Object.entries(studentsMap)) {
      if (!node || typeof node !== 'object') continue;
      const num = typeof node.attendanceNumber === 'number' ? node.attendanceNumber : Number(key);
      if (!Number.isFinite(num) || num <= 0) continue; // Exclude teacher seat 00

      const stage =
        typeof node.typingStats?.spellStage === 'number' && Number.isFinite(node.typingStats.spellStage)
          ? Math.floor(node.typingStats.spellStage)
          : 1;
      const masteredCount =
        typeof node.typingStats?.spellMasteredCount === 'number' && Number.isFinite(node.typingStats.spellMasteredCount)
          ? Math.floor(node.typingStats.spellMasteredCount)
          : 0;
      if (stage <= 1 && masteredCount <= 0) continue;

      const nickname = node.nickname || `${num}番`;
      rows.push({
        stage,
        masteredCount,
        attendanceNumber: num,
        callsign: node.callsign || generateDefaultCallsign(nickname, num, classId),
        nickname,
        avatar: node.avatar || getRandomAvatarEmoji(num),
      });
    }

    rows.sort((a, b) => {
      if (b.stage !== a.stage) return b.stage - a.stage;
      return b.masteredCount - a.masteredCount;
    });

    return rows.map((row, idx) => ({ ...row, rank: idx + 1 }));
  } catch {
    return [];
  }
}

export interface SaveTypingBombResultInput {
  defuses: number;
  powerThrows: number;
  won: boolean;
  accuracy: number;
  correctKeys: number;
  mode: 'SOLO' | 'MULTIPLAYER';
  playerCount: number;
}

export interface SaveTypingBombResultResponse {
  updatedStats: TypingStudentStats;
  isNewBestDefuses: boolean;
  xpEarned: number;
  goldEarned: number;
}

export async function saveTypingBombResult(
  result: SaveTypingBombResultInput,
  profile: StudentProfile | null
): Promise<SaveTypingBombResultResponse> {
  const now = getServerTime();
  const current = loadLocalTypingStats();
  const prevBest = current.bombBestDefuses ?? 0;
  const isNewBestDefuses = result.defuses > prevBest;

  const updatedStats: TypingStudentStats = {
    ...current,
    totalRaces: current.totalRaces + 1,
    totalWordsTyped: current.totalWordsTyped + result.defuses,
    bombBestDefuses: Math.max(prevBest, result.defuses),
    bombWins: (current.bombWins ?? 0) + (result.won ? 1 : 0),
  };

  saveLocalTypingStats(updatedStats);

  const xpEarned =
    15 +
    result.defuses * 4 +
    (result.won ? 20 : 0) +
    (result.accuracy >= 95 ? 10 : 0);
  const goldEarned =
    10 +
    result.defuses * 3 +
    (result.won ? 15 : 0);

  const isRealStudent =
    Boolean(profile) &&
    !profile!.isGuest &&
    profile!.attendanceNumber > 0 &&
    Boolean(profile!.schoolId) &&
    Boolean(profile!.classId) &&
    profile!.classId !== 'GUEST' &&
    profile!.classId !== 'TEST';

  if (isRealStudent && profile) {
    try {
      await ensureAnonymousAuth();
      const studentPath = `schools/${profile.schoolId}/classes/${profile.classId}/students/${profile.attendanceNumber}/typingStats`;
      await safeUpdate(studentPath, {
        totalRaces: updatedStats.totalRaces,
        totalWordsTyped: updatedStats.totalWordsTyped,
        bombBestDefuses: updatedStats.bombBestDefuses ?? 0,
        bombWins: updatedStats.bombWins ?? 0,
        updatedAt: now,
      });
    } catch (err) {
      console.warn('[typingStorage] Failed to sync bomb typingStats to RTDB:', err);
    }

    try {
      await addRewardsToProfile(
        profile.schoolId,
        profile.classId,
        profile.attendanceNumber,
        xpEarned,
        goldEarned,
        result.defuses,
        Math.max(1, result.defuses)
      );
    } catch (err) {
      console.warn('[typingStorage] Failed to credit bomb XP/Gold:', err);
    }
  }

  return {
    updatedStats,
    isNewBestDefuses,
    xpEarned,
    goldEarned,
  };
}

interface RawClassStudentNode {
  attendanceNumber?: number;
  nickname?: string;
  callsign?: string;
  avatar?: string;
  typingStats?: Partial<TypingStudentStats>;
}

/**
 * Fetch the class monthly leaderboard for a specific (course, difficulty, count) bucket.
 */
export async function fetchClassMonthlyLeaderboard(
  schoolId: SchoolId,
  classId: string,
  monthYYYYMM: string,
  bucketKey: string
): Promise<TypingLeaderboardEntry[]> {
  if (!schoolId || !classId || classId === 'GUEST' || classId === 'TEST') return [];

  try {
    const studentsMap = await safeGet<Record<string, RawClassStudentNode>>(
      `schools/${schoolId}/classes/${classId}/students`
    );
    if (!studentsMap || typeof studentsMap !== 'object') return [];

    const entries: Array<Omit<TypingLeaderboardEntry, 'rank'>> = [];

    for (const [key, node] of Object.entries(studentsMap)) {
      if (!node || typeof node !== 'object') continue;
      const num = typeof node.attendanceNumber === 'number' ? node.attendanceNumber : Number(key);
      if (!Number.isFinite(num) || num <= 0) continue; // Exclude teacher seat 00

      const daily = node.typingStats?.daily;
      if (!daily || typeof daily !== 'object') continue;

      let bestTimeMs = Infinity;
      let bestDate = '';

      for (const [dateKey, dayMap] of Object.entries(daily)) {
        if (!dateKey.startsWith(monthYYYYMM)) continue;
        const val = dayMap?.[bucketKey];
        if (typeof val === 'number' && Number.isFinite(val) && val > 0 && val < bestTimeMs) {
          bestTimeMs = val;
          bestDate = dateKey;
        }
      }

      if (bestTimeMs < Infinity) {
        const nickname = node.nickname || `${num}番`;
        entries.push({
          timeMs: bestTimeMs,
          dateStr: bestDate.replace(/-/g, '.'),
          callsign: node.callsign || generateDefaultCallsign(nickname, num, classId),
          nickname,
          avatar: node.avatar || getRandomAvatarEmoji(num),
          attendanceNumber: num,
        });
      }
    }

    entries.sort((a, b) => a.timeMs - b.timeMs);

    return entries.slice(0, 20).map((e, idx) => ({
      ...e,
      rank: idx + 1,
    }));
  } catch (err) {
    console.warn('[typingStorage] Failed to fetch leaderboard:', err);
    return [];
  }
}

function sanitizeRunnerAppearance(raw: unknown): TypingRunnerAppearance {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_RUNNER_APPEARANCE };
  const obj = raw as Partial<TypingRunnerAppearance>;
  const str = (v: unknown, fb: string) =>
    typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : fb;
  return {
    hairColor: str(obj.hairColor, DEFAULT_RUNNER_APPEARANCE.hairColor),
    shirtColor: str(obj.shirtColor, DEFAULT_RUNNER_APPEARANCE.shirtColor),
    shortsColor: str(obj.shortsColor, DEFAULT_RUNNER_APPEARANCE.shortsColor),
    shoeColor: str(obj.shoeColor, DEFAULT_RUNNER_APPEARANCE.shoeColor),
    capColor: str(obj.capColor, DEFAULT_RUNNER_APPEARANCE.capColor),
    randoColor: str(obj.randoColor, DEFAULT_RUNNER_APPEARANCE.randoColor),
    headgear: obj.headgear === 'CAP' || obj.headgear === 'HEADBAND' || obj.headgear === 'NONE'
      ? obj.headgear
      : DEFAULT_RUNNER_APPEARANCE.headgear,
    outfit: obj.outfit === 'TRACK' || obj.outfit === 'SCHOOL'
      ? obj.outfit
      : DEFAULT_RUNNER_APPEARANCE.outfit,
  };
}

export function loadLocalRunnerAppearance(): TypingRunnerAppearance {
  try {
    const raw = localStorage.getItem(APPEARANCE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_RUNNER_APPEARANCE };
    return sanitizeRunnerAppearance(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_RUNNER_APPEARANCE };
  }
}

export async function saveRunnerAppearance(
  appearance: TypingRunnerAppearance,
  profile: StudentProfile | null
): Promise<void> {
  const clean = sanitizeRunnerAppearance(appearance);
  try {
    localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore quota errors
  }

  // Strict Seat 00 & Guest isolation
  if (
    !profile ||
    profile.isGuest ||
    profile.attendanceNumber <= 0 ||
    !profile.schoolId ||
    !profile.classId ||
    profile.classId === 'GUEST' ||
    profile.classId === 'TEST'
  ) {
    return;
  }

  try {
    await ensureAnonymousAuth();
    await safeUpdate(
      `schools/${profile.schoolId}/classes/${profile.classId}/students/${profile.attendanceNumber}/typingStats`,
      { appearance: clean, updatedAt: getServerTime() }
    );
  } catch (err) {
    console.warn('[typingStorage] Failed to sync appearance to RTDB:', err);
  }
}

export async function syncRunnerAppearanceWithCloud(
  profile: StudentProfile | null
): Promise<TypingRunnerAppearance> {
  const local = loadLocalRunnerAppearance();
  if (
    !profile ||
    profile.isGuest ||
    profile.attendanceNumber <= 0 ||
    profile.classId === 'GUEST' ||
    profile.classId === 'TEST'
  ) {
    return local;
  }

  try {
    const cloud = await safeGet<Partial<TypingRunnerAppearance>>(
      `schools/${profile.schoolId}/classes/${profile.classId}/students/${profile.attendanceNumber}/typingStats/appearance`
    );
    if (!cloud) return local;
    const clean = sanitizeRunnerAppearance(cloud);
    try {
      localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(clean));
    } catch {}
    return clean;
  } catch {
    return local;
  }
}

