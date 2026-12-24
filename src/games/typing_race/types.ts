export type TypingCourse = 'VOCAB_UNIT' | 'ALPHABET_PHONICS' | 'JAPAN_ROMAJI' | 'EIGO_MATH';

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
  emoji?: string;           // Fallback visual for JAPAN_ROMAJI / ALPHABET_PHONICS / EIGO_MATH
  isRomaji?: boolean;
  isMath?: boolean;
}

export type TypingSoloTrackMode = 'HURDLES_STRAIGHT' | 'SCHOOLYARD_OVAL';

export type TypingRunnerHeadgear = 'CAP' | 'HEADBAND' | 'NONE';

export type TypingRunnerOutfit = 'TRACK' | 'SCHOOL';

export interface TypingRunnerAppearance {
  hairColor: string;
  shirtColor: string;
  shortsColor: string;
  shoeColor: string;
  capColor: string;
  randoColor: string;
  headgear: TypingRunnerHeadgear;
  outfit: TypingRunnerOutfit;
}

export const HAIR_SWATCHES = ['#1e1b2e', '#4a3121', '#7c4d25', '#b45309', '#d97706', '#1e3a8a', '#be123c', '#7c3aed'];
export const SHIRT_SWATCHES = ['#ef4444', '#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#f8fafc'];
export const SHORTS_SWATCHES = ['#1e293b', '#1d4ed8', '#be123c', '#047857', '#7c2d12', '#4c1d95', '#334155', '#0f766e'];
export const SHOE_SWATCHES = ['#e11d48', '#2563eb', '#10b981', '#f59e0b', '#334155', '#f8fafc', '#8b5cf6', '#ea580c'];
export const ACCENT_SWATCHES = ['#facc15', '#e11d48', '#2563eb', '#10b981', '#f8fafc', '#7c3aed', '#f97316', '#0ea5e9'];

export const DEFAULT_RUNNER_APPEARANCE: TypingRunnerAppearance = {
  hairColor: '#1e1b2e',
  shirtColor: '#2563eb',
  shortsColor: '#1e293b',
  shoeColor: '#e11d48',
  capColor: '#facc15',
  randoColor: '#e11d48',
  headgear: 'HEADBAND',
  outfit: 'TRACK',
};

function pickSwatch<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function randomizeRunnerAppearance(): TypingRunnerAppearance {
  return {
    hairColor: pickSwatch(HAIR_SWATCHES),
    shirtColor: pickSwatch(SHIRT_SWATCHES),
    shortsColor: pickSwatch(SHORTS_SWATCHES),
    shoeColor: pickSwatch(SHOE_SWATCHES),
    capColor: pickSwatch(ACCENT_SWATCHES),
    randoColor: pickSwatch(ACCENT_SWATCHES),
    headgear: pickSwatch(['CAP', 'HEADBAND', 'NONE'] as const),
    outfit: pickSwatch(['TRACK', 'SCHOOL'] as const),
  };
}

export interface TypingSettings {
  course: TypingCourse;
  difficulty: TypingDifficulty;
  count: TypingQuestionCount;
  showNextKeyHint: boolean;
  showFingerColors: boolean;
  showTouchKeyboard: boolean;
  autoPlayAudio: boolean;
  soloTrackMode: TypingSoloTrackMode;
  use3DStage: boolean;
}

export const DEFAULT_TYPING_SETTINGS: TypingSettings = {
  course: 'VOCAB_UNIT',
  difficulty: 'EASY',
  count: 5,
  showNextKeyHint: true,
  showFingerColors: true,
  showTouchKeyboard: true,
  autoPlayAudio: true,
  soloTrackMode: 'HURDLES_STRAIGHT',
  use3DStage: true,
};

export interface TypingRacePlayer {
  id: string;
  nickname: string;
  score: number;              // Required by database.rules.json validation
  avatar: string;
  vehicle: TypingRacerVehicleId;
  appearance?: TypingRunnerAppearance;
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
  wordSplitsMs?: number[];
}

export interface TypingBucketBest {
  bestTimeMs: number;
  bestAccuracy: number;
  bestWpm: number;
  achievedAt: number;
  wordSplitsMs?: number[];
}

export type WordMasteryLevel = 0 | 1 | 2 | 3;

export interface SpellWordMastery {
  level: WordMasteryLevel; // 0=Full, 1=Blanks, 2=First Letter, 3=No Hint
  streak: number;
  attempts: number;
  noHintClears: number;
  lastPracticedAt: number;
}

export interface SpellLeaderboardEntry {
  rank: number;
  stage: number;
  masteredCount: number;
  callsign: string;
  nickname: string;
  avatar: string;
  attendanceNumber: number;
}

export interface TypingStudentStats {
  totalRaces: number;
  totalWordsTyped: number;
  bests: Record<string, TypingBucketBest>; // key = bucketKey
  daily: Record<string, Record<string, number>>; // YYYY-MM-DD -> bucketKey -> bestTimeMs
  bombBestDefuses?: number;
  bombWins?: number;
  spellStage?: number;
  spellMasteredCount?: number;
  spellWordMastery?: Record<string, SpellWordMastery>;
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
  {
    id: 'EIGO_MATH',
    emoji: '🔢',
    titleEn: 'Eigo Math & Numbers',
    titleJa: '英語さんすう・九九',
    descEn: 'Mental math & times tables in English',
    descJa: '英語の数・九九・お買いもの暗算！',
    badgeColor: 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200',
  },
];
