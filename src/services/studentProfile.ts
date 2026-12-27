import { safeGet, safeSet, safeRemove, safeUpdate, safeSubscribe } from '@/services/rtdbSafe';
import { 
  SchoolId, 
  StudentProfile, 
  PaintFinishId,
  calculateLevel, 
  getRandomAvatarEmoji, 
  getDefaultSecretCharm,
  generateDefaultCallsign 
} from '@/types/roster';
import { ensureAnonymousAuth } from '@/services/firebase';
import { applyAwardsToBadges, BadgeLevelUpEvent } from '@/services/badgeEngine';
import { getShopItemById, ShopItem } from '@/services/shopCatalog';
import {
  getMachineById,
  getMachinePoolStats,
  pickWeightedUnownedReward,
  STARTER_KART_BODY,
  STARTER_KART_FINISH,
  STARTER_KART_PAINT_ID,
  STARTER_KART_PLATE,
  STARTER_KART_RIM,
  type RewardItem,
} from '@/services/rewardCatalog';

const LOCAL_STORAGE_KEY = 'levi_sensei_student_profile';

export interface AdditionalGameStats {
  awardIds?: string[];
  maxStreak?: number;
  fastestTimeMs?: number;
  totalAnswerTimeMs?: number;
  totalCorrectTimeMs?: number;
  rank?: number;
  troubleQuestions?: {
    wordId: string;
    english: string;
    japanese: string;
    isCorrect: boolean;
  }[];
}

export type RewardedStudentProfile = StudentProfile & {
  levelUps?: BadgeLevelUpEvent[];
};

export const MAX_NICKNAME_LENGTH = 10;

/**
 * Enforces the 10-character nickname cap safely for Japanese IME, emoji, and pasted strings
 * (iOS Safari's HTML maxLength does not block IME composition or predictive suggestions).
 */
export function sanitizeNickname(raw: string | undefined | null, maxChars = MAX_NICKNAME_LENGTH): string {
  if (!raw) return '';
  return Array.from(raw.trim()).slice(0, maxChars).join('').trim();
}

/**
 * Update an existing student's nickname or avatar without resetting seat, level, gold, or XP
 */
export async function updateStudentProfileInfo(
  schoolId: SchoolId,
  classId: string,
  attendanceNumber: number,
  updates: { nickname?: string; callsign?: string; avatar?: string; secretCharm?: string }
): Promise<StudentProfile | null> {
  const saved = getSavedStudentProfile();
  const current: StudentProfile = saved || {
    schoolId,
    classId,
    attendanceNumber,
    nickname: sanitizeNickname(updates.nickname) || 'Student',
    avatar: updates.avatar || '🇯🇵',
    xp: 0,
    level: 1,
    gold: 0,
    boundAt: Date.now()
  };

  const newNickname = updates.nickname !== undefined ? sanitizeNickname(updates.nickname) : sanitizeNickname(current.nickname);
  const newCallsign = updates.callsign !== undefined 
    ? updates.callsign.trim().toUpperCase().replace(/[^A-Z0-9\-]/g, '').slice(0, 6) 
    : (current.callsign || generateDefaultCallsign(newNickname, attendanceNumber, classId));
  const newAvatar = updates.avatar !== undefined ? updates.avatar : current.avatar;
  const newSecretCharm = updates.secretCharm !== undefined ? updates.secretCharm : current.secretCharm;

  const updatedProfile: StudentProfile = {
    ...current,
    nickname: newNickname || sanitizeNickname(current.nickname) || 'Student',
    callsign: newCallsign,
    avatar: newAvatar || current.avatar,
    secretCharm: newSecretCharm || current.secretCharm,
    lastPlayedAt: Date.now()
  };

  // 1. Update localStorage
  setLocalStudentProfile(updatedProfile);

  // 2. If it's a real student seat (1-35), update Firebase RTDB student node
  if (attendanceNumber > 0) {
    try {
      await ensureAnonymousAuth();
      const studentPath = `schools/${schoolId}/classes/${classId}/students/${attendanceNumber}`;
      await safeUpdate(studentPath, {
        nickname: updatedProfile.nickname,
        callsign: updatedProfile.callsign,
        avatar: updatedProfile.avatar,
        secretCharm: updatedProfile.secretCharm,
        lastPlayedAt: updatedProfile.lastPlayedAt
      });
    } catch (err) {
      console.warn('Error syncing profile update to RTDB:', err);
    }
  }

  return updatedProfile;
}

const PROFILE_COOKIE_KEY = 'levi_sensei_profile_ptr';
const IDB_PROFILE_KEY = 'levi_sensei_student_profile';

interface CompactProfileCookie {
  s: SchoolId;
  c: string;
  n: number;
  k: string;
  a?: string;
  cs?: string;
  sc?: string;
}

function readProfileFromCookie(): StudentProfile | null {
  try {
    const raw = readCookie(PROFILE_COOKIE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CompactProfileCookie;
    if (
      parsed &&
      (parsed.s === 'futakotamagawa' || parsed.s === 'toyogaoka') &&
      typeof parsed.c === 'string' &&
      parsed.c.length > 0 &&
      typeof parsed.n === 'number' &&
      parsed.n >= 0
    ) {
      return {
        schoolId: parsed.s,
        classId: parsed.c,
        attendanceNumber: parsed.n,
        nickname: parsed.k || (parsed.n === 0 ? '先生' : `${parsed.n}番`),
        callsign: parsed.cs || generateDefaultCallsign(parsed.k || '', parsed.n, parsed.c),
        avatar: parsed.a || getRandomAvatarEmoji(parsed.n),
        ...(parsed.sc ? { secretCharm: parsed.sc } : {}),
        xp: 0,
        level: 1,
        gold: 0,
        boundAt: Date.now(),
      };
    }
  } catch {
    // Ignore malformed cookie
  }
  return null;
}

function writeProfileToCookie(profile: StudentProfile): void {
  if (profile.isGuest || profile.attendanceNumber < 0) return;
  try {
    const compact: CompactProfileCookie = {
      s: profile.schoolId,
      c: profile.classId,
      n: profile.attendanceNumber,
      k: sanitizeNickname(profile.nickname) || (profile.attendanceNumber === 0 ? '先生' : `${profile.attendanceNumber}番`),
      a: profile.avatar,
      cs: profile.callsign,
      sc: profile.secretCharm,
    };
    writeCookie(PROFILE_COOKIE_KEY, JSON.stringify(compact), 365);
  } catch {
    // Ignore cookie errors
  }
}

/**
 * Read student profile bound to this specific iPad from localStorage,
 * falling back synchronously to the compact first-party cookie if iOS Safari cleared localStorage.
 */
export function getSavedStudentProfile(): StudentProfile | null {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const profile = JSON.parse(raw) as StudentProfile;
      if (profile && profile.schoolId && profile.classId && typeof profile.attendanceNumber === 'number') {
        return profile;
      }
    }
  } catch (err) {
    console.error('Error reading saved student profile:', err);
  }

  // Layer 2 synchronous fallback: restore from persistent first-party cookie
  const fromCookie = readProfileFromCookie();
  if (fromCookie) {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(fromCookie));
    } catch {}
    return fromCookie;
  }

  return null;
}

/**
 * Create a local-only Guest / Demo profile for visiting teachers, friends, or networking demos.
 * Uses attendanceNumber = -1 and isGuest = true so it NEVER reads or writes classroom roster nodes in RTDB.
 */
export function createGuestStudentProfile(nickname?: string, avatar?: string): StudentProfile {
  const cleanName = (nickname || 'Guest').trim().slice(0, 10) || 'Guest';
  const guestProfile: StudentProfile = {
    schoolId: 'futakotamagawa',
    classId: 'GUEST',
    attendanceNumber: -1,
    isGuest: true,
    nickname: cleanName,
    callsign: 'GUEST',
    avatar: avatar || '🐼',
    xp: 500,
    level: 3,
    gold: 300,
    boundAt: Date.now(),
    lastPlayedAt: Date.now(),
  };
  setLocalStudentProfile(guestProfile);
  return guestProfile;
}

/**
 * Silently refresh a locally restored student profile's full XP, Gold, avatar, and inventory from Firebase RTDB.
 */
export async function refreshStudentProfileFromCloud(current: StudentProfile): Promise<StudentProfile | null> {
  if (!current || current.isGuest || current.attendanceNumber <= 0) return null;
  try {
    const studentPath = `schools/${current.schoolId}/classes/${current.classId}/students/${current.attendanceNumber}`;
    const cloudProfile = await safeGet<StudentProfile>(studentPath);
    if (cloudProfile && cloudProfile.schoolId && cloudProfile.classId && typeof cloudProfile.attendanceNumber === 'number') {
      const merged: StudentProfile = {
        ...current,
        ...cloudProfile,
        schoolId: current.schoolId,
        classId: current.classId,
        attendanceNumber: current.attendanceNumber,
      };
      setLocalStudentProfile(merged);
      return merged;
    }
  } catch {
    // Non-fatal on transient school Wi-Fi hiccups
  }
  return null;
}

/**
 * Attempt to restore student profile across IndexedDB, Firebase cloud SSO (/users/$uid),
 * and class device-token bindings if localStorage & cookies were cleared on iPad.
 */
export async function fetchCloudStudentProfile(
  hintSchoolId?: SchoolId,
  hintClassId?: string
): Promise<StudentProfile | null> {
  // Layer 3: Check persistent IndexedDB backup first (0 network latency)
  try {
    const idbRaw = await idbGet(IDB_PROFILE_KEY);
    if (idbRaw) {
      const idbProf = JSON.parse(idbRaw) as StudentProfile;
      if (idbProf && idbProf.schoolId && idbProf.classId && typeof idbProf.attendanceNumber === 'number' && !idbProf.isGuest) {
        setLocalStudentProfile(idbProf);
        // Kick off silent cloud refresh without blocking restore
        refreshStudentProfileFromCloud(idbProf).catch(() => {});
        return idbProf;
      }
    }
  } catch {
    // Continue to cloud restore
  }

  // Layer 4: Firebase Anonymous Auth SSO (/users/$uid)
  try {
    const uid = await ensureAnonymousAuth();
    if (uid) {
      const userBinding = await safeGet<{
        schoolId: SchoolId;
        classId: string;
        attendanceNumber: number;
      }>(`users/${uid}`);
      if (userBinding && userBinding.schoolId && userBinding.classId && userBinding.attendanceNumber) {
        const studentPath = `schools/${userBinding.schoolId}/classes/${userBinding.classId}/students/${userBinding.attendanceNumber}`;
        const profile = await safeGet<StudentProfile>(studentPath);
        if (profile) {
          setLocalStudentProfile(profile);
          return profile;
        }
      }
    }
  } catch (err) {
    console.warn('Error restoring cloud student profile via SSO:', err);
  }

  // Layer 5: Cloud deviceToken lookup inside hinted school/class boundNumbers
  try {
    const resolvedSchool = hintSchoolId || (localStorage.getItem('levi_sensei_pending_school') as SchoolId | null);
    const resolvedClass = hintClassId || localStorage.getItem('levi_sensei_pending_class');
    if (resolvedSchool && resolvedClass && (resolvedSchool === 'futakotamagawa' || resolvedSchool === 'toyogaoka')) {
      const myToken = await getPersistentDeviceToken();
      if (myToken && !myToken.startsWith('ephemeral-')) {
        const boundMap = await safeGet<Record<string, { deviceToken?: string }>>(
          `class_rosters/${resolvedSchool}/${resolvedClass}/boundNumbers`
        );
        if (boundMap) {
          for (const [seatKey, entry] of Object.entries(boundMap)) {
            const seatNum = parseInt(seatKey, 10);
            if (!isNaN(seatNum) && seatNum > 0 && entry?.deviceToken === myToken) {
              const studentPath = `schools/${resolvedSchool}/classes/${resolvedClass}/students/${seatNum}`;
              const profile = await safeGet<StudentProfile>(studentPath);
              if (profile) {
                setLocalStudentProfile(profile);
                return profile;
              }
            }
          }
        }
      }
    }
  } catch (err) {
    console.warn('Error restoring student profile via device token:', err);
  }

  return null;
}

/**
 * Save student profile locally across localStorage, first-party cookie, and IndexedDB
 * so 1:1 student iPads survive iOS Safari storage purges across lessons.
 */
export function setLocalStudentProfile(profile: StudentProfile): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(profile));
  } catch (err) {
    console.error('Error writing local student profile:', err);
  }
  if (!profile.isGuest && profile.attendanceNumber >= 0) {
    writeProfileToCookie(profile);
    try {
      idbSet(IDB_PROFILE_KEY, JSON.stringify(profile));
    } catch {}
  }
}

/**
 * Clear local iPad profile binding across localStorage, cookie, and IndexedDB
 * (e.g. for swapping iPads or re-assignment)
 */
export function clearLocalStudentProfile(): void {
  try {
    localStorage.removeItem(LOCAL_STORAGE_KEY);
  } catch (err) {
    console.error('Error clearing local student profile:', err);
  }
  deleteCookie(PROFILE_COOKIE_KEY);
  idbRemove(IDB_PROFILE_KEY).catch(() => {});
}

/**
 * Completely unlink this iPad from localStorage, cookie, IndexedDB, cloud SSO (/users/$uid),
 * and matching boundNumbers deviceToken so the student doesn't get boomeranged back into their old seat.
 */
export async function unlinkStudentDevice(): Promise<void> {
  const prev = getSavedStudentProfile();
  clearLocalStudentProfile();
  try {
    const uid = await ensureAnonymousAuth();
    if (uid) {
      await safeRemove(`users/${uid}`);
    }
    if (prev && !prev.isGuest && prev.attendanceNumber > 0) {
      const myToken = getDeviceToken();
      const boundPath = `class_rosters/${prev.schoolId}/${prev.classId}/boundNumbers/${prev.attendanceNumber}`;
      const existingBound = await safeGet<{ deviceToken?: string }>(boundPath).catch(() => null);
      if (existingBound?.deviceToken && existingBound.deviceToken === myToken) {
        await safeRemove(`${boundPath}/deviceToken`).catch(() => {});
      }
    }
  } catch (err) {
    console.warn('Error clearing cloud SSO binding:', err);
  }
}

/**
 * Fetch all claimed attendance numbers for a specific school & class from Firebase
 */
export async function fetchClassBoundNumbers(
  schoolId: SchoolId, 
  classId: string
): Promise<Record<number, { nickname: string; callsign?: string; xp: number; avatar: string; secretCharm?: string }>> {
  try {
    try {
      await ensureAnonymousAuth();
    } catch {}

    const classPath = 'schools/' + schoolId + '/classes/' + classId + '/students';
    const rawData = await safeGet<Record<string, any> | Array<any>>(classPath);
    if (!rawData) return {};
    
    const result: Record<number, { nickname: string; callsign?: string; xp: number; avatar: string; secretCharm?: string }> = {};
    
    if (Array.isArray(rawData)) {
      rawData.forEach((val, idx) => {
        if (val && idx > 0 && typeof val === 'object') {
          result[idx] = {
            nickname: val.nickname || ('#' + idx),
            callsign: val.callsign || generateDefaultCallsign(val.nickname || '', idx, classId),
            xp: val.xp || 0,
            avatar: val.avatar || getRandomAvatarEmoji(idx),
            secretCharm: val.secretCharm || undefined
          };
        }
      });
    } else {
      Object.entries(rawData).forEach(([key, val]) => {
        const num = parseInt(key, 10);
        if (!isNaN(num) && val && typeof val === 'object') {
          result[num] = {
            nickname: val.nickname || ('#' + num),
            callsign: val.callsign || generateDefaultCallsign(val.nickname || '', num, classId),
            xp: val.xp || 0,
            avatar: val.avatar || getRandomAvatarEmoji(num),
            secretCharm: val.secretCharm || undefined
          };
        }
      });
    }
    return result;
  } catch (err) {
    console.error('Error fetching class bound numbers:', err);
    return {};
  }
}

/**
 * Claim an attendance number, initialize or update cloud profile, and bind to this iPad
 */
export async function claimAttendanceNumber(
  schoolId: SchoolId,
  classId: string,
  attendanceNumber: number,
  nickname: string,
  earnedXp: number = 0,
  earnedGold: number = 0,
  avatar?: string,
  correctCount: number = 0,
  totalQuestions: number = 0,
  gameSessionId?: string,
  secretCharm?: string,
  callsign?: string,
  additionalStats?: AdditionalGameStats
): Promise<RewardedStudentProfile> {
  const fallbackAvatar = getRandomAvatarEmoji(attendanceNumber);
  const studentPath = 'schools/' + schoolId + '/classes/' + classId + '/students/' + attendanceNumber;
  const cloudExisting = await safeGet<StudentProfile>(studentPath);
  const localExisting = getSavedStudentProfile();

  // If cloud read failed due to brief Wi-Fi drop, fall back to local profile so we NEVER wipe XP to 0!
  const existing = cloudExisting || (
    localExisting &&
    localExisting.schoolId === schoolId &&
    localExisting.classId === classId &&
    localExisting.attendanceNumber === attendanceNumber
      ? localExisting
      : null
  );

  const resolvedCharm = secretCharm || existing?.secretCharm || undefined;
  const resolvedCallsign = callsign !== undefined
    ? callsign.trim().toUpperCase().replace(/[^A-Z0-9\-]/g, '').slice(0, 6)
    : (existing?.callsign || generateDefaultCallsign(nickname, attendanceNumber, classId));

  let profile: StudentProfile;
  let levelUps: BadgeLevelUpEvent[] = [];
  let bonusGoldTotal = 0;

  // Collect award IDs to apply
  const awardIdsToApply = [...(additionalStats?.awardIds || [])];
  if (additionalStats?.rank === 1 && !awardIdsToApply.includes('champion')) {
    awardIdsToApply.push('champion');
  }
  if (additionalStats?.rank && additionalStats.rank <= 3 && additionalStats.rank > 0 && !awardIdsToApply.includes('podium')) {
    awardIdsToApply.push('podium');
  }
  if (totalQuestions >= 3 && correctCount === totalQuestions && !awardIdsToApply.includes('perfectionist')) {
    awardIdsToApply.push('perfectionist');
  }

  if (existing) {
    // If this session was already rewarded, don't re-add XP/gold
    const alreadyRewarded = !!(gameSessionId && existing.rewardedSessions?.[gameSessionId]);
    const xpToAdd = alreadyRewarded ? 0 : earnedXp;

    // Badges calculation
    let updatedBadges = existing.stats?.badges || {};
    if (!alreadyRewarded) {
      const badgeRes = applyAwardsToBadges(updatedBadges, awardIdsToApply);
      updatedBadges = badgeRes.updatedBadges;
      levelUps = badgeRes.levelUps;
      bonusGoldTotal = badgeRes.bonusGoldTotal;
    }

    const goldToAdd = alreadyRewarded ? 0 : (earnedGold + bonusGoldTotal);
    const newXp = (existing.xp || 0) + xpToAdd;
    const newGold = (existing.gold || 0) + goldToAdd;
    const { level } = calculateLevel(newXp);

    // Trouble words
    const updatedTroubleWords = { ...(existing.stats?.troubleWords || {}) };
    if (!alreadyRewarded && additionalStats?.troubleQuestions) {
      for (const item of additionalStats.troubleQuestions) {
        if (!item.wordId) continue;
        const curr = updatedTroubleWords[item.wordId] || {
          wordId: item.wordId,
          english: item.english,
          japanese: item.japanese,
          missCount: 0,
          correctCount: 0,
          lastAttemptedAt: Date.now()
        };
        if (item.isCorrect) curr.correctCount += 1;
        else curr.missCount += 1;
        curr.lastAttemptedAt = Date.now();
        updatedTroubleWords[item.wordId] = curr;
      }
    }

    const currentBestStreak = existing.stats?.bestStreak || 0;
    const gameStreak = additionalStats?.maxStreak || 0;
    const bestStreak = Math.max(currentBestStreak, gameStreak);

    const currentFastest = existing.stats?.allTimeFastestMs && existing.stats.allTimeFastestMs < 999999
      ? existing.stats.allTimeFastestMs
      : 999999;
    const gameFastest = additionalStats?.fastestTimeMs && additionalStats.fastestTimeMs < 999999
      ? additionalStats.fastestTimeMs
      : 999999;
    const allTimeFastestMs = Math.min(currentFastest, gameFastest);

    let podiumFinishes = existing.stats?.podiumFinishes || 0;
    let championshipWins = existing.stats?.championshipWins || 0;
    if (!alreadyRewarded) {
      if (additionalStats?.rank && additionalStats.rank <= 3 && additionalStats.rank > 0) podiumFinishes += 1;
      if (additionalStats?.rank === 1) championshipWins += 1;
    }
    
    profile = {
      ...existing,
      nickname: sanitizeNickname(nickname) || sanitizeNickname(existing.nickname) || ('#' + attendanceNumber),
      callsign: resolvedCallsign,
      avatar: avatar || existing.avatar || fallbackAvatar,
      ...(resolvedCharm ? { secretCharm: resolvedCharm } : {}),
      xp: newXp,
      level,
      gold: newGold,
      lastPlayedAt: Date.now(),
      rewardedSessions: {
        ...(existing.rewardedSessions || {}),
        ...(gameSessionId ? { [gameSessionId]: Date.now() } : {})
      },
      stats: {
        gamesPlayed: (existing.stats?.gamesPlayed || 0) + (!alreadyRewarded && earnedXp > 0 ? 1 : 0),
        correctAnswers: (existing.stats?.correctAnswers || 0) + (!alreadyRewarded ? correctCount : 0),
        totalAnswers: (existing.stats?.totalAnswers || 0) + (!alreadyRewarded ? totalQuestions : 0),
        bestStreak: bestStreak > 0 ? bestStreak : undefined,
        allTimeFastestMs: allTimeFastestMs < 999999 ? allTimeFastestMs : undefined,
        totalAnswerTimeMs: (existing.stats?.totalAnswerTimeMs || 0) + (!alreadyRewarded ? (additionalStats?.totalAnswerTimeMs || 0) : 0),
        totalCorrectTimeMs: (existing.stats?.totalCorrectTimeMs || 0) + (!alreadyRewarded ? (additionalStats?.totalCorrectTimeMs || 0) : 0),
        podiumFinishes: podiumFinishes > 0 ? podiumFinishes : undefined,
        championshipWins: championshipWins > 0 ? championshipWins : undefined,
        badges: updatedBadges,
        troubleWords: Object.keys(updatedTroubleWords).length > 0 ? updatedTroubleWords : undefined
      }
    };
  } else {
    const badgeRes = applyAwardsToBadges({}, awardIdsToApply);
    levelUps = badgeRes.levelUps;
    bonusGoldTotal = badgeRes.bonusGoldTotal;

    const initialTroubleWords: Record<string, any> = {};
    if (additionalStats?.troubleQuestions) {
      for (const item of additionalStats.troubleQuestions) {
        if (!item.wordId) continue;
        initialTroubleWords[item.wordId] = {
          wordId: item.wordId,
          english: item.english,
          japanese: item.japanese,
          missCount: item.isCorrect ? 0 : 1,
          correctCount: item.isCorrect ? 1 : 0,
          lastAttemptedAt: Date.now()
        };
      }
    }

    const { level } = calculateLevel(earnedXp);
    profile = {
      schoolId,
      classId,
      attendanceNumber,
      nickname: sanitizeNickname(nickname) || ('#' + attendanceNumber),
      callsign: resolvedCallsign,
      avatar: avatar || fallbackAvatar,
      ...(resolvedCharm ? { secretCharm: resolvedCharm } : {}),
      xp: earnedXp,
      level,
      gold: earnedGold + bonusGoldTotal,
      boundAt: Date.now(),
      lastPlayedAt: Date.now(),
      rewardedSessions: gameSessionId ? { [gameSessionId]: Date.now() } : {},
      stats: {
        gamesPlayed: earnedXp > 0 ? 1 : 0,
        correctAnswers: correctCount,
        totalAnswers: totalQuestions,
        bestStreak: additionalStats?.maxStreak,
        allTimeFastestMs: additionalStats?.fastestTimeMs && additionalStats.fastestTimeMs < 999999 ? additionalStats.fastestTimeMs : undefined,
        totalAnswerTimeMs: additionalStats?.totalAnswerTimeMs || 0,
        totalCorrectTimeMs: additionalStats?.totalCorrectTimeMs || 0,
        podiumFinishes: additionalStats?.rank && additionalStats.rank <= 3 && additionalStats.rank > 0 ? 1 : undefined,
        championshipWins: additionalStats?.rank === 1 ? 1 : undefined,
        badges: badgeRes.updatedBadges,
        troubleWords: Object.keys(initialTroubleWords).length > 0 ? initialTroubleWords : undefined
      }
    };
  }

  // Update cloud roster for real student seats (1-35); seat 0 (teacher/tester) stays local
  if (attendanceNumber > 0) {
    const uid = await ensureAnonymousAuth();
    await safeSet(studentPath, profile);

    // Mirror to SSO device binding (/users/$uid) and class_rosters boundNumbers deviceToken
    try {
      const deviceToken = getDeviceToken();
      const parallelWrites: Promise<any>[] = [];
      if (uid) {
        parallelWrites.push(
          safeSet(`users/${uid}`, {
            schoolId,
            classId,
            attendanceNumber,
            nickname: profile.nickname,
            callsign: profile.callsign,
            avatar: profile.avatar || fallbackAvatar,
            boundAt: profile.boundAt || Date.now()
          })
        );
      }
      if (deviceToken && !deviceToken.startsWith('ephemeral-')) {
        parallelWrites.push(
          safeUpdate(`class_rosters/${schoolId}/${classId}/boundNumbers/${attendanceNumber}`, {
            deviceToken,
            updatedAt: Date.now()
          })
        );
      }
      if (parallelWrites.length > 0) {
        await Promise.all(parallelWrites);
      }
    } catch (ssoErr) {
      console.warn('Could not mirror user SSO/device binding:', ssoErr);
    }
  }

  // Update local device binding
  setLocalStudentProfile(profile);

  return profile;
}

/**
 * Add XP, Gold, badges and cumulative stats to a student profile
 */
export async function addRewardsToProfile(
  schoolId: SchoolId,
  classId: string,
  attendanceNumber: number,
  earnedXp: number,
  earnedGold: number,
  correctCount: number = 0,
  totalQuestions: number = 0,
  gameSessionId?: string,
  additionalStats?: AdditionalGameStats
): Promise<RewardedStudentProfile | null> {
  try {
    if (attendanceNumber > 0) {
      await ensureAnonymousAuth();
    }
    const studentPath = 'schools/' + schoolId + '/classes/' + classId + '/students/' + attendanceNumber;
    const cloudExisting = await safeGet<StudentProfile>(studentPath);
    const localExisting = getSavedStudentProfile();

    // If cloud read failed due to brief Wi-Fi drop, fall back to local profile so we NEVER wipe XP to 0!
    const existing = cloudExisting || (
      localExisting &&
      localExisting.schoolId === schoolId &&
      localExisting.classId === classId &&
      localExisting.attendanceNumber === attendanceNumber
        ? localExisting
        : null
    );

    let profile: StudentProfile;
    let levelUps: BadgeLevelUpEvent[] = [];
    let bonusGoldTotal = 0;

    // Collect award IDs to apply
    const awardIdsToApply = [...(additionalStats?.awardIds || [])];
    if (additionalStats?.rank === 1 && !awardIdsToApply.includes('champion')) {
      awardIdsToApply.push('champion');
    }
    if (additionalStats?.rank && additionalStats.rank <= 3 && additionalStats.rank > 0 && !awardIdsToApply.includes('podium')) {
      awardIdsToApply.push('podium');
    }
    if (totalQuestions >= 3 && correctCount === totalQuestions && !awardIdsToApply.includes('perfectionist')) {
      awardIdsToApply.push('perfectionist');
    }

    if (existing) {
      // Idempotency check: if this specific round/session was already rewarded, return existing without double-awarding
      if (gameSessionId && existing.rewardedSessions?.[gameSessionId]) {
        console.warn(`[Rewards] Session ${gameSessionId} already awarded to seat ${attendanceNumber}. Skipping duplicate.`);
        return existing;
      }

      // Compute badge level progress
      const badgeRes = applyAwardsToBadges(
        existing.stats?.badges || {},
        awardIdsToApply
      );
      levelUps = badgeRes.levelUps;
      bonusGoldTotal = badgeRes.bonusGoldTotal;

      // Trouble words merge
      const updatedTroubleWords = { ...(existing.stats?.troubleWords || {}) };
      if (additionalStats?.troubleQuestions) {
        for (const item of additionalStats.troubleQuestions) {
          if (!item.wordId) continue;
          const curr = updatedTroubleWords[item.wordId] || {
            wordId: item.wordId,
            english: item.english,
            japanese: item.japanese,
            missCount: 0,
            correctCount: 0,
            lastAttemptedAt: Date.now()
          };
          if (item.isCorrect) {
            curr.correctCount += 1;
          } else {
            curr.missCount += 1;
          }
          curr.lastAttemptedAt = Date.now();
          updatedTroubleWords[item.wordId] = curr;
        }
      }

      const newGold = (existing.gold || 0) + earnedGold + bonusGoldTotal;
      const newXp = (existing.xp || 0) + earnedXp;
      const { level } = calculateLevel(newXp);

      // Best streak
      const currentBestStreak = existing.stats?.bestStreak || 0;
      const gameStreak = additionalStats?.maxStreak || 0;
      const bestStreak = Math.max(currentBestStreak, gameStreak);

      // Fastest ms
      const currentFastest = existing.stats?.allTimeFastestMs && existing.stats.allTimeFastestMs < 999999
        ? existing.stats.allTimeFastestMs
        : 999999;
      const gameFastest = additionalStats?.fastestTimeMs && additionalStats.fastestTimeMs < 999999
        ? additionalStats.fastestTimeMs
        : 999999;
      const allTimeFastestMs = Math.min(currentFastest, gameFastest);

      // Podium and championship counts
      let podiumFinishes = existing.stats?.podiumFinishes || 0;
      let championshipWins = existing.stats?.championshipWins || 0;
      if (additionalStats?.rank && additionalStats.rank <= 3 && additionalStats.rank > 0) {
        podiumFinishes += 1;
      }
      if (additionalStats?.rank === 1) {
        championshipWins += 1;
      }

      const isRealGame = totalQuestions > 0;
      profile = {
        ...existing,
        xp: newXp,
        level,
        gold: newGold,
        lastPlayedAt: Date.now(),
        rewardedSessions: {
          ...(existing.rewardedSessions || {}),
          ...(gameSessionId ? { [gameSessionId]: Date.now() } : {})
        },
        stats: {
          gamesPlayed: (existing.stats?.gamesPlayed || 0) + (isRealGame ? 1 : 0),
          correctAnswers: (existing.stats?.correctAnswers || 0) + correctCount,
          totalAnswers: (existing.stats?.totalAnswers || 0) + totalQuestions,
          bestStreak: bestStreak > 0 ? bestStreak : undefined,
          allTimeFastestMs: allTimeFastestMs < 999999 ? allTimeFastestMs : undefined,
          totalAnswerTimeMs: (existing.stats?.totalAnswerTimeMs || 0) + (additionalStats?.totalAnswerTimeMs || 0),
          totalCorrectTimeMs: (existing.stats?.totalCorrectTimeMs || 0) + (additionalStats?.totalCorrectTimeMs || 0),
          podiumFinishes: podiumFinishes > 0 ? podiumFinishes : undefined,
          championshipWins: championshipWins > 0 ? championshipWins : undefined,
          badges: badgeRes.updatedBadges,
          troubleWords: Object.keys(updatedTroubleWords).length > 0 ? updatedTroubleWords : undefined
        }
      };
      if (attendanceNumber > 0) {
        await safeSet(studentPath, profile);
      }
    } else {
      // Create fresh profile if not existed yet
      const badgeRes = applyAwardsToBadges({}, awardIdsToApply);
      levelUps = badgeRes.levelUps;
      bonusGoldTotal = badgeRes.bonusGoldTotal;

      const initialTroubleWords: Record<string, any> = {};
      if (additionalStats?.troubleQuestions) {
        for (const item of additionalStats.troubleQuestions) {
          if (!item.wordId) continue;
          initialTroubleWords[item.wordId] = {
            wordId: item.wordId,
            english: item.english,
            japanese: item.japanese,
            missCount: item.isCorrect ? 0 : 1,
            correctCount: item.isCorrect ? 1 : 0,
            lastAttemptedAt: Date.now()
          };
        }
      }

      const newGold = earnedGold + bonusGoldTotal;
      const { level } = calculateLevel(earnedXp);
      const isRealGame = totalQuestions > 0;

      profile = {
        schoolId,
        classId,
        attendanceNumber,
        nickname: 'Student ' + attendanceNumber,
        avatar: getRandomAvatarEmoji(attendanceNumber),
        xp: earnedXp,
        level,
        gold: newGold,
        boundAt: Date.now(),
        lastPlayedAt: Date.now(),
        rewardedSessions: gameSessionId ? { [gameSessionId]: Date.now() } : {},
        stats: {
          gamesPlayed: isRealGame ? 1 : 0,
          correctAnswers: correctCount,
          totalAnswers: totalQuestions,
          bestStreak: additionalStats?.maxStreak,
          allTimeFastestMs: additionalStats?.fastestTimeMs && additionalStats.fastestTimeMs < 999999 ? additionalStats.fastestTimeMs : undefined,
          totalAnswerTimeMs: additionalStats?.totalAnswerTimeMs || 0,
          totalCorrectTimeMs: additionalStats?.totalCorrectTimeMs || 0,
          podiumFinishes: additionalStats?.rank && additionalStats.rank <= 3 && additionalStats.rank > 0 ? 1 : undefined,
          championshipWins: additionalStats?.rank === 1 ? 1 : undefined,
          badges: badgeRes.updatedBadges,
          troubleWords: Object.keys(initialTroubleWords).length > 0 ? initialTroubleWords : undefined
        }
      };
      if (attendanceNumber > 0) {
        await safeSet(studentPath, profile);
      }
    }

    setLocalStudentProfile(profile);
    return {
      ...profile,
      levelUps
    };
  } catch (err) {
    console.error('Error adding rewards to student profile:', err);
    return null;
  }
}

/**
 * Teacher release action: unbind a student attendance number in case of accidental tap
 */
export async function releaseStudentNumber(
  schoolId: SchoolId,
  classId: string,
  attendanceNumber: number
): Promise<void> {
  try {
    await ensureAnonymousAuth();
    const studentPath = 'schools/' + schoolId + '/classes/' + classId + '/students/' + attendanceNumber;
    await safeRemove(studentPath);
  } catch (err) {
    console.error('Error releasing student number:', err);
  }
}

/**
 * Teacher edit action: update nickname, avatar, or callsign for a student
 */
export async function updateStudentProfileByTeacher(
  schoolId: SchoolId,
  classId: string,
  attendanceNumber: number,
  updates: { nickname?: string; avatar?: string; callsign?: string; secretCharm?: string }
): Promise<StudentProfile | null> {
  try {
    await ensureAnonymousAuth();
    const studentPath = 'schools/' + schoolId + '/classes/' + classId + '/students/' + attendanceNumber;
    const existing = await safeGet<StudentProfile>(studentPath);
    const fallbackAvatar = getRandomAvatarEmoji(attendanceNumber);

    const updatedProfile: StudentProfile = {
      ...(existing || {
        schoolId,
        classId,
        attendanceNumber,
        nickname: updates.nickname || ('#' + attendanceNumber),
        avatar: updates.avatar || fallbackAvatar,
        xp: 0,
        level: 1,
        gold: 0,
        boundAt: Date.now()
      }),
      ...(updates.nickname !== undefined ? { nickname: updates.nickname.trim() } : {}),
      ...(updates.avatar !== undefined ? { avatar: updates.avatar } : {}),
      ...(updates.callsign !== undefined ? { callsign: updates.callsign.trim().toUpperCase() } : {}),
      ...(updates.secretCharm !== undefined ? { secretCharm: updates.secretCharm || undefined } : {})
    };

    if (updates.secretCharm === '') {
      delete updatedProfile.secretCharm;
    }

    await safeSet(studentPath, updatedProfile);
    return updatedProfile;
  } catch (err) {
    console.error('Error updating student profile by teacher:', err);
    return null;
  }
}

export type ResetProfileField = 'nickname' | 'callsign' | 'avatar' | 'secretCharm' | 'ALL';

/**
 * Reset a specific field or all fields of a student profile to school defaults:
 * - Nickname -> `${attendanceNumber}番`
 * - Callsign / Short Name -> `G-C-A` (e.g. `6-4-10`)
 * - Avatar -> `🇯🇵` (Japan Flag)
 * - Secret Passcode Charm -> removed / null
 */
export async function resetStudentFieldToDefault(
  schoolId: SchoolId,
  classId: string,
  attendanceNumber: number,
  field: ResetProfileField
): Promise<StudentProfile | null> {
  try {
    await ensureAnonymousAuth();
    const studentPath = 'schools/' + schoolId + '/classes/' + classId + '/students/' + attendanceNumber;
    const existing = await safeGet<StudentProfile>(studentPath);
    if (!existing) return null;

    const defaultNickname = `${attendanceNumber}番`;
    const defaultCallsign = generateDefaultCallsign('', attendanceNumber, classId);
    const defaultAvatar = '🇯🇵';

    const updatedProfile: StudentProfile = {
      ...existing,
      ...(field === 'nickname' || field === 'ALL' ? { nickname: defaultNickname } : {}),
      ...(field === 'callsign' || field === 'ALL' ? { callsign: defaultCallsign } : {}),
      ...(field === 'avatar' || field === 'ALL' ? { avatar: defaultAvatar } : {}),
    };

    if (field === 'secretCharm' || field === 'ALL') {
      delete updatedProfile.secretCharm;
    }

    await safeSet(studentPath, updatedProfile);
    return updatedProfile;
  } catch (err) {
    console.error('Error resetting student profile field:', err);
    return null;
  }
}

/**
 * Fetch full profile objects for all registered students in a class
 */
export async function fetchAllClassStudents(
  schoolId: SchoolId,
  classId: string
): Promise<Record<number, StudentProfile>> {
  try {
    try {
      await ensureAnonymousAuth();
    } catch {}

    const classPath = 'schools/' + schoolId + '/classes/' + classId + '/students';
    const rawData = await safeGet<Record<string, any> | Array<any>>(classPath);
    if (!rawData) return {};

    const result: Record<number, StudentProfile> = {};

    if (Array.isArray(rawData)) {
      rawData.forEach((val, idx) => {
        if (val && idx > 0 && typeof val === 'object') {
          result[idx] = val as StudentProfile;
        }
      });
    } else {
      Object.entries(rawData).forEach(([key, val]) => {
        const num = parseInt(key, 10);
        if (!isNaN(num) && val && typeof val === 'object') {
          result[num] = val as StudentProfile;
        }
      });
    }
    return result;
  } catch (err) {
    console.error('Error fetching all class students:', err);
    return {};
  }
}

/**
 * Purchase a cosmetic or title item with Gold
 */
export async function purchaseShopItem(
  schoolId: SchoolId,
  classId: string,
  attendanceNumber: number,
  itemId: string
): Promise<{ success: boolean; profile?: StudentProfile; error?: string }> {
  try {
    const item = getShopItemById(itemId);
    if (!item) return { success: false, error: 'Item not found' };

    await ensureAnonymousAuth();
    const studentPath = `schools/${schoolId}/classes/${classId}/students/${attendanceNumber}`;
    const localExisting = getSavedStudentProfile();
    const cloudExisting =
      attendanceNumber > 0 && !localExisting?.isGuest
        ? await safeGet<StudentProfile>(studentPath)
        : null;
    const existing = cloudExisting || (
      localExisting &&
      localExisting.schoolId === schoolId &&
      localExisting.classId === classId &&
      localExisting.attendanceNumber === attendanceNumber
        ? localExisting
        : null
    );

    if (!existing) return { success: false, error: 'Student profile not found' };

    if ((existing.gold || 0) < item.price) {
      return { success: false, error: 'Not enough Gold' };
    }

    if ((existing.level || 1) < item.requiredLevel) {
      return { success: false, error: `Requires Level ${item.requiredLevel}` };
    }

    const currentInventory = existing.inventory || {};
    const updatedInventory = { ...currentInventory };
    const updatedEquipped = { ...(existing.equipped || {}) };

    if (item.category === 'aura') {
      const frames = new Set(updatedInventory.frames || []);
      frames.add(item.id);
      updatedInventory.frames = Array.from(frames);
      updatedEquipped.frame = item.id; // Auto-equip
    } else if (item.category === 'avatar') {
      const avs = new Set(updatedInventory.unlockedAvatars || []);
      const avatarEmoji = item.extraPayload || item.icon;
      avs.add(avatarEmoji);
      updatedInventory.unlockedAvatars = Array.from(avs);
    } else if (item.category === 'kart') {
      const karts = new Set(updatedInventory.kartThemes || []);
      const kartThemeId = item.extraPayload || item.id;
      karts.add(kartThemeId);
      updatedInventory.kartThemes = Array.from(karts);
      updatedEquipped.kartTheme = kartThemeId; // Auto-equip
    } else if (item.category === 'title') {
      const titles = new Set(updatedInventory.titles || []);
      const titleName = item.extraPayload || item.jaName;
      titles.add(titleName);
      updatedInventory.titles = Array.from(titles);
      updatedEquipped.title = titleName; // Auto-equip
    }

    const updatedProfile: StudentProfile = {
      ...existing,
      gold: existing.gold - item.price,
      inventory: updatedInventory,
      equipped: updatedEquipped,
      lastPlayedAt: Date.now()
    };

    if (attendanceNumber > 0 && !existing.isGuest) {
      await safeSet(studentPath, updatedProfile);
    }
    setLocalStudentProfile(updatedProfile);

    return { success: true, profile: updatedProfile };
  } catch (err: any) {
    console.error('Error purchasing shop item:', err);
    return { success: false, error: err.message || 'Purchase failed' };
  }
}

/**
 * Equip or unequip an inventory item
 */
export type EquipProfileSlot =
  | 'frame'
  | 'title'
  | 'kartTheme'
  | 'avatar'
  | 'kartBody'
  | 'aircraftBody'
  | 'kartPaint'
  | 'kartPlate'
  | 'kartRim';

function getNormalizedLoadout(existing: StudentProfile) {
  const prev = existing.equipped?.kartLoadout;
  return {
    bodyId: prev?.bodyId || STARTER_KART_BODY,
    paintId: prev?.paintId || existing.equipped?.kartTheme || STARTER_KART_PAINT_ID,
    finish: (prev?.finish || STARTER_KART_FINISH) as PaintFinishId,
    plateId: prev?.plateId || STARTER_KART_PLATE,
    rimId: prev?.rimId || STARTER_KART_RIM,
  };
}

/**
 * Pure, side-effect-free equip/unequip transformation used by both persisted
 * student profiles and ephemeral demo sandbox mode.
 */
export function applyEquipProfileItem(
  existing: StudentProfile,
  slot: EquipProfileSlot,
  itemId: string | null
): StudentProfile {
  const updatedEquipped = { ...(existing.equipped || {}) };
  let nextAvatar = existing.avatar;
  if (slot === 'avatar') {
    if (itemId) nextAvatar = itemId;
  } else if (slot === 'kartBody') {
    updatedEquipped.kartLoadout = {
      ...getNormalizedLoadout(existing),
      bodyId: itemId || STARTER_KART_BODY,
    };
  } else if (slot === 'aircraftBody') {
    updatedEquipped.aircraftId = itemId || 'JET';
  } else if (slot === 'kartPaint') {
    const [paintId, rawFinish] = (itemId || `${STARTER_KART_PAINT_ID}:${STARTER_KART_FINISH}`).split(':');
    const finish: PaintFinishId =
      rawFinish === 'metallic' || rawFinish === 'pearlescent' ? rawFinish : 'gloss';
    updatedEquipped.kartTheme = paintId || STARTER_KART_PAINT_ID;
    updatedEquipped.kartLoadout = {
      ...getNormalizedLoadout(existing),
      paintId: paintId || STARTER_KART_PAINT_ID,
      finish,
    };
  } else if (slot === 'kartPlate') {
    updatedEquipped.kartLoadout = {
      ...getNormalizedLoadout(existing),
      plateId: itemId || STARTER_KART_PLATE,
    };
  } else if (slot === 'kartRim') {
    updatedEquipped.kartLoadout = {
      ...getNormalizedLoadout(existing),
      rimId: itemId || STARTER_KART_RIM,
    };
  } else if (slot === 'kartTheme') {
    if (!itemId) {
      delete updatedEquipped.kartTheme;
      updatedEquipped.kartLoadout = {
        ...getNormalizedLoadout(existing),
        paintId: STARTER_KART_PAINT_ID,
        finish: STARTER_KART_FINISH,
      };
    } else {
      updatedEquipped.kartTheme = itemId;
      updatedEquipped.kartLoadout = {
        ...getNormalizedLoadout(existing),
        paintId: itemId,
        finish: 'gloss',
      };
    }
  } else if (!itemId) {
    delete updatedEquipped[slot];
  } else {
    updatedEquipped[slot] = itemId;
  }

  return {
    ...existing,
    avatar: nextAvatar,
    equipped: updatedEquipped,
    lastPlayedAt: Date.now()
  };
}

/**
 * Equip or unequip an inventory item (including Tomica vehicle loadout slots)
 */
export async function equipProfileItem(
  schoolId: SchoolId,
  classId: string,
  attendanceNumber: number,
  slot: EquipProfileSlot,
  itemId: string | null
): Promise<{ success: boolean; profile?: StudentProfile }> {
  try {
    await ensureAnonymousAuth();
    const studentPath = `schools/${schoolId}/classes/${classId}/students/${attendanceNumber}`;
    const localExisting = getSavedStudentProfile();
    const cloudExisting =
      attendanceNumber > 0 && !localExisting?.isGuest
        ? await safeGet<StudentProfile>(studentPath)
        : null;
    const existing = cloudExisting || (
      localExisting &&
      localExisting.schoolId === schoolId &&
      localExisting.classId === classId &&
      localExisting.attendanceNumber === attendanceNumber
        ? localExisting
        : null
    );

    if (!existing) return { success: false };

    const updatedProfile = applyEquipProfileItem(existing, slot, itemId);

    if (attendanceNumber > 0 && !existing.isGuest) {
      await safeSet(studentPath, updatedProfile);
    }
    setLocalStudentProfile(updatedProfile);

    return { success: true, profile: updatedProfile };
  } catch (err) {
    console.error('Error equipping profile item:', err);
    return { success: false };
  }
}

export interface SpinMachineGachaResult {
  success: boolean;
  wonReward?: RewardItem;
  bonusXp?: number;
  machineCompleted?: boolean;
  profile?: StudentProfile;
  error?: string;
}

/**
 * Pure, side-effect-free Gachapon spin transformation without mutating `existing`
 * or writing to RTDB / local storage.
 */
export function applySpinMachineGacha(
  existing: StudentProfile,
  machineId: string
): SpinMachineGachaResult {
  const machine = getMachineById(machineId);

  const isTeacherTester = existing.attendanceNumber === 0 && !existing.isGuest;
  if (machine.requiredLevel && !isTeacherTester) {
    const currentLevel = calculateLevel(existing.xp || 0).level;
    if (currentLevel < machine.requiredLevel) {
      return { success: false, error: `Requires Level ${machine.requiredLevel}` };
    }
  }

  if ((existing.gold || 0) < machine.costGold) {
    return { success: false, error: 'Not enough Gold' };
  }

  const stats = getMachinePoolStats(existing, machine.id);
  const updatedInventory = { ...(existing.inventory || {}) };
  const updatedEquipped = { ...(existing.equipped || {}) };
  let wonReward: RewardItem | undefined;
  let bonusXp: number | undefined;
  let machineCompleted = false;
  let newXp = existing.xp || 0;

  if (stats.remaining.length > 0) {
    wonReward = pickWeightedUnownedReward(stats.remaining);

    if (wonReward.type === 'aura') {
      updatedInventory.frames = Array.from(new Set([...(updatedInventory.frames || []), wonReward.payload]));
      updatedEquipped.frame = wonReward.payload;
    } else if (wonReward.type === 'title') {
      updatedInventory.titles = Array.from(new Set([...(updatedInventory.titles || []), wonReward.payload]));
      updatedEquipped.title = wonReward.payload;
    } else if (wonReward.type === 'avatar' || wonReward.type === 'flag') {
      updatedInventory.unlockedAvatars = Array.from(
        new Set([...(updatedInventory.unlockedAvatars || []), wonReward.payload])
      );
    } else if (wonReward.type === 'kart_body') {
      updatedInventory.kartBodies = Array.from(
        new Set([...(updatedInventory.kartBodies || []), wonReward.payload])
      );
      updatedEquipped.kartLoadout = {
        ...getNormalizedLoadout(existing),
        bodyId: wonReward.payload,
      };
    } else if (wonReward.type === 'aircraft_body') {
      updatedInventory.aircraftBodies = Array.from(
        new Set([...(updatedInventory.aircraftBodies || []), wonReward.payload])
      );
      updatedEquipped.aircraftId = wonReward.payload;
    } else if (wonReward.type === 'kart_paint') {
      const [paintId, rawFinish] = wonReward.payload.split(':');
      const finish: PaintFinishId =
        rawFinish === 'metallic' || rawFinish === 'pearlescent' ? rawFinish : 'gloss';
      updatedInventory.paintFinishes = Array.from(
        new Set([...(updatedInventory.paintFinishes || []), wonReward.payload])
      );
      if (paintId) {
        updatedInventory.kartThemes = Array.from(new Set([...(updatedInventory.kartThemes || []), paintId]));
        updatedEquipped.kartTheme = paintId;
      }
      updatedEquipped.kartLoadout = {
        ...getNormalizedLoadout(existing),
        paintId: paintId || STARTER_KART_PAINT_ID,
        finish,
      };
    } else if (wonReward.type === 'kart_plate') {
      updatedInventory.kartPlates = Array.from(
        new Set([...(updatedInventory.kartPlates || []), wonReward.payload])
      );
      updatedEquipped.kartLoadout = {
        ...getNormalizedLoadout(existing),
        plateId: wonReward.payload,
      };
    } else if (wonReward.type === 'kart_rim') {
      updatedInventory.kartRims = Array.from(
        new Set([...(updatedInventory.kartRims || []), wonReward.payload])
      );
      updatedEquipped.kartLoadout = {
        ...getNormalizedLoadout(existing),
        rimId: wonReward.payload,
      };
    }

    if (stats.remaining.length === 1) {
      machineCompleted = true;
      updatedInventory.completedMachines = Array.from(
        new Set([...(updatedInventory.completedMachines || []), machine.id])
      );
    }
  } else {
    // Machine already 100% cleared! Award 300 Master XP
    bonusXp = 300;
    newXp += bonusXp;
  }

  const { level } = calculateLevel(newXp);
  const updatedProfile: StudentProfile = {
    ...existing,
    gold: (existing.gold || 0) - machine.costGold,
    xp: newXp,
    level,
    inventory: updatedInventory,
    equipped: updatedEquipped,
    lastPlayedAt: Date.now(),
  };

  return {
    success: true,
    wonReward,
    bonusXp,
    machineCompleted,
    profile: updatedProfile,
  };
}

/**
 * Spin any themed Gachapon Hall machine with strict zero-duplicate protection
 */
export async function spinMachineGacha(
  schoolId: SchoolId,
  classId: string,
  attendanceNumber: number,
  machineId: string
): Promise<SpinMachineGachaResult> {
  try {
    await ensureAnonymousAuth();
    const studentPath = `schools/${schoolId}/classes/${classId}/students/${attendanceNumber}`;
    const localExisting = getSavedStudentProfile();
    const cloudExisting =
      attendanceNumber > 0 && !localExisting?.isGuest
        ? await safeGet<StudentProfile>(studentPath)
        : null;
    const existing = cloudExisting || (
      localExisting &&
      localExisting.schoolId === schoolId &&
      localExisting.classId === classId &&
      localExisting.attendanceNumber === attendanceNumber
        ? localExisting
        : null
    );

    if (!existing) return { success: false, error: 'Student profile not found' };

    const result = applySpinMachineGacha(existing, machineId);
    if (!result.success || !result.profile) return result;

    if (attendanceNumber > 0 && !existing.isGuest) {
      await safeSet(studentPath, result.profile);
    }
    setLocalStudentProfile(result.profile);

    return result;
  } catch (err: any) {
    console.error('Error spinning machine gacha:', err);
    return { success: false, error: err.message || 'Gacha failed' };
  }
}

/**
 * Legacy wrapper delegating to the Retro Mystery Dome machine
 */
export async function spinLuckyGacha(
  schoolId: SchoolId,
  classId: string,
  attendanceNumber: number
): Promise<{ success: boolean; wonItem?: ShopItem; bonusXp?: number; profile?: StudentProfile; error?: string }> {
  const res = await spinMachineGacha(schoolId, classId, attendanceNumber, 'vip_retro_mystery');
  return {
    success: res.success,
    wonItem: res.wonReward ? getShopItemById(res.wonReward.id) : undefined,
    bonusXp: res.bonusXp,
    profile: res.profile,
    error: res.error,
  };
}

export interface SeatUnlockRequest {
  attendanceNumber: number;
  nickname: string;
  requesterToken: string;
  requestedAt: number;
}

export async function requestSeatUnlock(
  schoolId: SchoolId,
  classId: string,
  attendanceNumber: number,
  nickname: string,
  requesterToken: string
): Promise<void> {
  await ensureAnonymousAuth();
  await safeSet(`class_rosters/${schoolId}/${classId}/unlockRequests/${attendanceNumber}`, {
    attendanceNumber,
    nickname,
    requesterToken,
    requestedAt: Date.now(),
  });
}

function readCookie(name: string): string | null {
  try {
    const match = document.cookie.match(new RegExp(`(?:^|; )${name.replace(/([.$?*|{}()[\]\\/+^])/g, '\\$1')}=([^;]*)`));
    return match ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

function writeCookie(name: string, value: string, days = 365): void {
  try {
    const maxAge = days * 86400;
    document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${maxAge}; SameSite=Lax`;
  } catch {
    // ignore cookie errors
  }
}

function deleteCookie(name: string): void {
  try {
    document.cookie = `${name}=; path=/; max-age=0; SameSite=Lax`;
  } catch {
    // ignore cookie errors
  }
}

function idbSet(key: string, value: string): void {
  try {
    if (typeof indexedDB === 'undefined') return;
    const req = indexedDB.open('levi_sensei_idb', 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
    };
    req.onsuccess = () => {
      try {
        const db = req.result;
        const tx = db.transaction('kv', 'readwrite');
        tx.objectStore('kv').put(value, key);
      } catch {
        // ignore
      }
    };
  } catch {
    // ignore
  }
}

function idbGet(key: string): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const req = indexedDB.open('levi_sensei_idb', 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      };
      req.onerror = () => resolve(null);
      req.onsuccess = () => {
        try {
          const db = req.result;
          const tx = db.transaction('kv', 'readonly');
          const getReq = tx.objectStore('kv').get(key);
          getReq.onsuccess = () => resolve(typeof getReq.result === 'string' ? getReq.result : null);
          getReq.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      };
    } catch {
      resolve(null);
    }
  });
}

function idbRemove(key: string): Promise<void> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve();
        return;
      }
      const req = indexedDB.open('levi_sensei_idb', 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      };
      req.onerror = () => resolve();
      req.onsuccess = () => {
        try {
          const db = req.result;
          const tx = db.transaction('kv', 'readwrite');
          tx.objectStore('kv').delete(key);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      };
    } catch {
      resolve();
    }
  });
}

export function getDeviceToken(): string {
  const key = 'levi_sensei_device_token';
  try {
    let token = localStorage.getItem(key) || readCookie(key);
    if (!token) {
      token = typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }
    localStorage.setItem(key, token);
    writeCookie(key, token, 365);
    idbSet(key, token);
    return token;
  } catch {
    return `ephemeral-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

async function getPersistentDeviceToken(): Promise<string> {
  const key = 'levi_sensei_device_token';
  try {
    const syncToken = localStorage.getItem(key) || readCookie(key);
    if (syncToken) return syncToken;
    const idbToken = await idbGet(key);
    if (idbToken) {
      try {
        localStorage.setItem(key, idbToken);
        writeCookie(key, idbToken, 365);
      } catch {}
      return idbToken;
    }
  } catch {
    // fallback
  }
  return getDeviceToken();
}

export function subscribeUnlockRequests(
  schoolId: SchoolId,
  classId: string,
  cb: (requests: SeatUnlockRequest[]) => void
): () => void {
  return safeSubscribe<Record<string, SeatUnlockRequest>>(`class_rosters/${schoolId}/${classId}/unlockRequests`, (data) => {
    if (!data) {
      cb([]);
      return;
    }
    const list = Object.values(data)
      .filter((r) => r && typeof r.attendanceNumber === 'number' && r.requesterToken)
      .sort((a, b) => a.attendanceNumber - b.attendanceNumber);
    cb(list);
  });
}

export async function approveSeatUnlock(
  schoolId: SchoolId,
  classId: string,
  attendanceNumber: number,
  requesterToken: string
): Promise<void> {
  await ensureAnonymousAuth();
  await safeUpdate(`class_rosters/${schoolId}/${classId}/boundNumbers/${attendanceNumber}`, {
    deviceToken: requesterToken,
    unlockedAt: Date.now(),
  });
  await safeRemove(`class_rosters/${schoolId}/${classId}/unlockRequests/${attendanceNumber}`);
}

export async function dismissSeatUnlock(
  schoolId: SchoolId,
  classId: string,
  attendanceNumber: number
): Promise<void> {
  await ensureAnonymousAuth();
  await safeRemove(`class_rosters/${schoolId}/${classId}/unlockRequests/${attendanceNumber}`);
}

export async function setOpenSeatingWindow(
  schoolId: SchoolId,
  classId: string,
  durationMs: number = 120_000
): Promise<void> {
  await ensureAnonymousAuth();
  const until = durationMs > 0 ? Date.now() + durationMs : 0;
  await safeSet(`class_rosters/${schoolId}/${classId}/openSeatingUntil`, until);
}

export function subscribeOpenSeating(
  schoolId: SchoolId,
  classId: string,
  cb: (untilMs: number) => void
): () => void {
  return safeSubscribe<number>(`class_rosters/${schoolId}/${classId}/openSeatingUntil`, (val) => {
    cb(typeof val === 'number' ? val : 0);
  });
}

