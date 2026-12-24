export type TypingCourse = 'VOCAB_UNIT' | 'ALPHABET_PHONICS' | 'JAPAN_ROMAJI';

export type TypingDifficulty = 'EASY' | 'NORMAL' | 'HARD';

export type TypingQuestionCount = 5 | 10;

export type TypingRacerVehicleId =
  | 'KART'
  | 'SHINKANSEN'
  | 'ROCKET'
  | 'PANDA'
  | 'NINJA'
  | 'DRAGON';

export interface TypingRacerVehicle {
  id: TypingRacerVehicleId;
  emoji: string;
  en: string;
  ja: string;
  color: string;
}

export const TYPING_VEHICLES: TypingRacerVehicle[] = [
  { id: 'KART', emoji: '🏎️', en: 'Turbo Kart', ja: 'ターボカート', color: 'from-rose-500 to-amber-500' },
  { id: 'SHINKANSEN', emoji: '🚄', en: 'Shinkansen', ja: 'しんかんせん', color: 'from-sky-500 to-indigo-600' },
  { id: 'ROCKET', emoji: '🚀', en: 'Star Rocket', ja: 'ロケット', color: 'from-violet-500 to-fuchsia-600' },
  { id: 'PANDA', emoji: '🐼', en: 'Panda Dash', ja: 'パンダ', color: 'from-emerald-500 to-teal-600' },
  { id: 'NINJA', emoji: '🥷', en: 'Swift Ninja', ja: 'にんじゃ', color: 'from-slate-600 to-indigo-800' },
  { id: 'DRAGON', emoji: '🐉', en: 'Sky Dragon', ja: 'ドラゴン', color: 'from-amber-500 to-red-600' },
];

export function getVehicleById(id?: TypingRacerVehicleId | string): TypingRacerVehicle {
  return TYPING_VEHICLES.find((v) => v.id === id) || TYPING_VEHICLES[0];
}

export interface TypingPrompt {
  id: string;
  displayText: string;      // e.g. "apple" or "しんかんせん"
  japanese?: string;        // e.g. "りんご" or "新幹線"
  hiragana?: string;        // Present for JAPAN_ROMAJI prompts
  canonicalTarget: string;  // Default lowercase typing target e.g. "apple" or "shinkansen"
  imageUrl?: string | null; // Textbook illustration for VOCAB_UNIT
  audioUrl?: string | null; // Word audio path for VOCAB_UNIT
  emoji?: string;           // Fallback visual for JAPAN_ROMAJI / ALPHABET_PHONICS
  isRomaji?: boolean;
}

export interface TypingSettings {
  course: TypingCourse;
  difficulty: TypingDifficulty;
  count: TypingQuestionCount;
  showNextKeyHint: boolean;
  showFingerColors: boolean;
  showTouchKeyboard: boolean;
  autoPlayAudio: boolean;
}

export const DEFAULT_TYPING_SETTINGS: TypingSettings = {
  course: 'VOCAB_UNIT',
  difficulty: 'EASY',
  count: 5,
  showNextKeyHint: true,
  showFingerColors: true,
  showTouchKeyboard: true,
  autoPlayAudio: true,
};

export interface TypingRacePlayer {
  id: string;
  nickname: string;
  score: number;              // Required by database.rules.json validation
  avatar: string;
  vehicle: TypingRacerVehicleId;
  completedWords: number;
  currentCharRatio: number;   // 0..1 progress within current word
  mistakes: number;
  totalKeystrokes: number;
  finished: boolean;
  finishTimeMs: number | null;
  online: boolean;
  joinedAt: number;
}

export type TypingRaceRoomStatus = 'LOBBY' | 'COUNTDOWN' | 'RACING' | 'GAME_OVER' | 'CLOSED';

export interface TypingRaceRoomConfig {
  course: TypingCourse;
  difficulty: TypingDifficulty;
  count: TypingQuestionCount;
}

export interface TypingRaceRoom {
  code: string;
  hostId: string;
  gamePlayType: 'TYPING_RACE';
  status: TypingRaceRoomStatus;
  isStudentHost: boolean;
  schoolId?: string;
  classId?: string;
  createdAt: number;
  updatedAt: number;
  raceStartTime: number;
  config: TypingRaceRoomConfig;
  prompts: TypingPrompt[];
  players?: Record<string, TypingRacePlayer>;
}

export interface TypingRaceRunResult {
  course: TypingCourse;
  difficulty: TypingDifficulty;
  count: TypingQuestionCount;
  completedWords: number;
  totalQuestions: number;
  elapsedMs: number;
  correctKeys: number;
  mistakes: number;
  wpm: number;
  kps: number;
  accuracy: number;
  mode: 'SOLO' | 'MULTIPLAYER';
  rank?: number;
  playerCount?: number;
}

export interface TypingBucketBest {
  bestTimeMs: number;
  bestAccuracy: number;
  bestWpm: number;
  achievedAt: number;
}

export interface TypingStudentStats {
  totalRaces: number;
  totalWordsTyped: number;
  bests: Record<string, TypingBucketBest>; // key = bucketKey
  daily: Record<string, Record<string, number>>; // YYYY-MM-DD -> bucketKey -> bestTimeMs
}

export interface TypingLeaderboardEntry {
  rank: number;
  timeMs: number;
  dateStr: string;
  callsign: string;
  nickname: string;
  avatar: string;
  attendanceNumber: number;
}

export interface TypingCourseMeta {
  id: TypingCourse;
  emoji: string;
  titleEn: string;
  titleJa: string;
  descEn: string;
  descJa: string;
  badgeColor: string;
}

export const TYPING_COURSES: TypingCourseMeta[] = [
  {
    id: 'VOCAB_UNIT',
    emoji: '📘',
    titleEn: 'Textbook Vocab',
    titleJa: 'きょうかしょ単語',
    descEn: 'Grade words with art & audio',
    descJa: 'イラストと音声つきの英単語',
    badgeColor: 'bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-200',
  },
  {
    id: 'ALPHABET_PHONICS',
    emoji: '🔤',
    titleEn: 'Alphabet & Phonics',
    titleJa: 'フォニックス基礎',
    descEn: 'Short letters, CVC & phrases',
    descJa: '短い英単語からフレーズまで',
    badgeColor: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200',
  },
  {
    id: 'JAPAN_ROMAJI',
    emoji: '🗼',
    titleEn: 'Japan & Tokyo Romaji',
    titleJa: '日本・東京ローマ字',
    descEn: 'Tokyo landmarks in Romaji',
    descJa: '東京や全国の名物をローマ字で',
    badgeColor: 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-200',
  },
];
