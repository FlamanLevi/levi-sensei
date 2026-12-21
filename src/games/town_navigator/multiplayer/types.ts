export type TownPhase = 'BRIEFING' | 'ACTIVE' | 'ROUND_REVEAL' | 'GAME_OVER';

export type TownDifficulty = 'EASY' | 'MEDIUM' | 'HARD';

export type TownCameraMode = 'OVERVIEW' | 'MYSTERY_SKY' | 'FOLLOW_LEADER';

export type TownPresentationMode = 'FULL' | 'AUDIO_ONLY' | 'SENSEI_LIVE';

export type TownCurriculumGrade = 5 | 6;

export interface TownGameSettings {
  totalRounds: number;
  briefingSec: number;
  roundDurationSec: number;
  graceDurationSec: number;
  difficulty: TownDifficulty;
  curriculumGrade?: TownCurriculumGrade;
  presentationMode?: TownPresentationMode;
  showJapaneseHints: boolean;
  showStepChecklist: boolean;
  tvRenderMode: '3D' | '2D';
  defaultStudentMode: '3D_ISO' | '3D_STREET' | '2D' | '3D';
  tvCameraMode: TownCameraMode;
}

export const DEFAULT_TOWN_SETTINGS: TownGameSettings = {
  totalRounds: 5,
  briefingSec: 8,
  roundDurationSec: 45,
  graceDurationSec: 10,
  difficulty: 'MEDIUM',
  curriculumGrade: 5,
  presentationMode: 'FULL',
  showJapaneseHints: true,
  showStepChecklist: true,
  tvRenderMode: '3D',
  defaultStudentMode: '3D_ISO',
  tvCameraMode: 'OVERVIEW',
};

export interface TownPodiumEntry {
  place: 1 | 2 | 3;
  playerId: string;
  nickname: string;
  attendanceNumber?: number;
  avatarColor: string;
  finishMs: number;
  bonusPts: number;
}

export interface TownRoundScoreEntry {
  playerId: string;
  nickname: string;
  attendanceNumber?: number;
  avatarColor: string;
  distanceMeters: number;
  distancePts: number;
  podiumPlace?: 1 | 2 | 3;
  bonusPts: number;
  roundPts: number;
  totalPts: number;
  finishMs?: number;
}

export interface TownRevealedTarget {
  id: string;
  nameEn: string;
  nameJa: string;
  worldPos: [number, number, number];
  entrancePos: [number, number, number];
  optimalPath: Array<{ x: number; z: number }>;
}

/**
 * Synced to `rooms/{code}/townState/currentRound`.
 * Target building identity & coordinates are intentionally omitted during BRIEFING and ACTIVE
 * to prevent client-side inspection cheating, and populated only on ROUND_REVEAL.
 */
export interface TownRoundState {
  roundIndex: number;
  startBuildingId: string;
  startNameEn: string;
  startNameJa: string;
  spawnPos: [number, number];
  spawnHeading: number;
  stepsEn: string[];
  stepsJa: string[];
  briefingEndsAt: number;
  raceStartedAt: number;
  raceEndsAt: number;
  graceEndsAt?: number;
  podium: TownPodiumEntry[];
  revealedTarget?: TownRevealedTarget;
  roundScores?: TownRoundScoreEntry[];
}

export type TownActivityMode = 'RACE' | 'MAP_SKETCH';

export type TownSketchMode = 'AUTO' | 'SENSEI_LIVE';

export type TownSketchPhase = 'DRAWING' | 'REPLAY' | 'REVEAL' | 'GAME_OVER';

export type SketchRoundDurationSec = 0 | 10 | 20 | 30 | 40 | 50 | 60;

export const SKETCH_TIMER_OPTIONS: readonly SketchRoundDurationSec[] = [0, 10, 20, 30, 40, 50, 60];

export type SketchBlockSize =
  | '5x3'
  | '3x3'
  | '6x4'
  | '2x2_COMPACT'
  | '2x2'
  | '3x2'
  | '2x3';

export type SketchMapTheme = 'TEXTBOOK_BOARD' | 'ILLUSTRATED_MAP';

export type SketchDrawMode = 'ROAD_TRACE' | 'FREEHAND_CAPPED';

export interface TownSketchSettings {
  totalRounds: number;
  difficulty: TownDifficulty;
  curriculumGrade?: TownCurriculumGrade;
  mode: TownSketchMode;
  hideDirectionsText: boolean;
  showJapaneseHints: boolean;
  showBuildingNames?: boolean;
  blockSize?: SketchBlockSize;
  mapTheme?: SketchMapTheme;
  drawMode?: SketchDrawMode;
  roundDurationSec?: SketchRoundDurationSec;
}

export const DEFAULT_SKETCH_SETTINGS: TownSketchSettings = {
  totalRounds: 5,
  difficulty: 'MEDIUM',
  curriculumGrade: 5,
  mode: 'AUTO',
  hideDirectionsText: false,
  showJapaneseHints: true,
  showBuildingNames: true,
  blockSize: '5x3',
  mapTheme: 'TEXTBOOK_BOARD',
  drawMode: 'ROAD_TRACE',
  roundDurationSec: 20,
};

/** Compact world-coordinate polyline stroke (points stored as flat [x0, z0, x1, z1, ...]). */
export interface TownSketchStroke {
  color: string;
  width: number;
  points: number[];
}

/**
 * Student Map Sketch submission written to `roomResponses/{code}/{playerId}` when the student taps "Done!".
 */
export interface TownSketchSubmission {
  playerId: string;
  nickname: string;
  attendanceNumber?: number;
  avatarColor: string;
  roundIndex: number;
  strokes: TownSketchStroke[];
  selectedBuildingId: string | null;
  submittedAt: number;
  /** Compact flat [tMs0, cumLen0, tMs1, cumLen1, ...] elapsed from round.startedAt */
  drawTimeline?: number[];
}

/**
 * Synced to `rooms/{code}/townState/sketchRound`.
 * Target building identity & optimal path are withheld during DRAWING and populated on REVEAL.
 */
export interface TownSketchRoundState {
  roundIndex: number;
  mode: TownSketchMode;
  startBuildingId: string;
  startNameEn: string;
  startNameJa: string;
  flagPos: [number, number];
  flagHeading: number;
  stepsEn: string[];
  stepsJa: string[];
  hideDirectionsText: boolean;
  startedAt: number;
  roundDurationSec?: number;
  endsAt?: number | null;
  pausedRemainingMs?: number | null;
  revealedTarget?: TownRevealedTarget;
}

export interface TownRoomState {
  activityMode?: TownActivityMode;
  townSeed: number;
  phase: TownPhase;
  sketchPhase?: TownSketchPhase;
  roundIndex: number;
  totalRounds: number;
  settings: TownGameSettings;
  sketchSettings?: TownSketchSettings;
  currentRound?: TownRoundState;
  sketchRound?: TownSketchRoundState;
  updatedAt: number;
}

/**
 * Student telemetry written at 5 Hz to `roomResponses/{code}/{playerId}`.
 */
export interface TownPlayerTelemetry {
  x: number;
  z: number;
  yaw: number;
  updatedAt: number;
  /** Set when the student taps the explicit "I'm here!" check-in button */
  checkInBuildingId?: string;
  checkInAt?: number;
}

/** Compact tuple: [x, z, yaw, elapsedMs] */
export type TownReplayFrame = [number, number, number, number];

export interface TownReplayTrack {
  playerId: string;
  nickname: string;
  color: string;
  attendanceNumber?: number;
  podiumPlace?: 1 | 2 | 3;
  frames: TownReplayFrame[];
}

/**
 * Host-local RAM recording of all players in a round (zero extra RTDB writes).
 */
export interface TownReplayRecording {
  roundIndex: number;
  durationMs: number;
  goldPlayerId?: string;
  goldFinishMs?: number;
  silverFinishMs?: number;
  /** True only when 2nd place finishes within 1.5s of 1st place */
  isPhotoFinish: boolean;
  tracks: TownReplayTrack[];
}

/**
 * Host-only secret round plan (never written to RTDB until ROUND_REVEAL).
 */
export interface HostSecretRoundPlan {
  roundIndex: number;
  startBuildingId: string;
  startNameEn: string;
  startNameJa: string;
  targetBuildingId: string;
  targetNameEn: string;
  targetNameJa: string;
  targetWorldPos: [number, number, number];
  targetEntrancePos: [number, number, number];
  spawnPos: [number, number];
  spawnHeading: number;
  optimalPath: Array<{ x: number; z: number }>;
  stepsEn: string[];
  stepsJa: string[];
  turnCount: number;
  totalPathMeters: number;
}
