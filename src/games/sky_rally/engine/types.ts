import type { KartThemeId } from '../../suzuka_grand_prix/kartPresets';

export type SkyFlightMode = 'CORRIDOR' | 'ALL_RANGE';

export type SkyContentSource = 'VOCAB_UNIT' | 'TOWN_LANDMARKS';

export type SkyScrambleRule =
  | 'CLOSING_WINDOW'    // 1st pilot triggers 4s golden grace window so classmates can still dive in
  | 'SUDDEN_SNATCH'     // Winner-take-all: 1st pilot claims immediately, next target fires right away
  | 'PERSONAL_SCRAMBLE'; // Everyone shares the same sky arena & beacons, but each pilot hunts their own target word

export type SkyAircraftType = 'JET' | 'PROP' | 'PAPER';

export type SkyWeatherPreset = 'SUNNY' | 'SUNSET' | 'NIGHT' | 'SNOW';

export type SkyPromptMode = 'AUDIO_EN_TO_PIC' | 'AUDIO_ONLY_TO_PIC' | 'PIC_TO_WORD';

export type SkyCameraMode = 'PILOT_CHASE' | 'HOST_BLIMP' | 'HOST_LEAD' | 'HOST_ORBIT';

export interface SkyPromptCard {
  id: string;
  english: string;
  japanese: string;
  imageUrl?: string | null;
  buildingId?: string;
  /** Optional world coordinates if anchored directly above a 3D town landmark building */
  anchorX?: number;
  anchorZ?: number;
}

export interface SkyRingTarget {
  id: string;
  cardId: string;
  labelEn: string;
  labelJa: string;
  imageUrl?: string | null;
  shapeIndex: 0 | 1 | 2 | 3;
  colorHex: string;
  x: number;
  y: number;
  z: number;
  /** Yaw orientation (radians) so corridor rings face along the flight path */
  yaw: number;
  radius: number;
  isCorrect: boolean;
  isLandmark?: boolean;
  buildingId?: string;
  /** Corridor spline parameter [0..1) */
  splineT?: number;
  gateIndex?: number;
  /** Visual state */
  state: 'ACTIVE' | 'GRACE_CLOSING' | 'CLAIMED' | 'TURBULENCE';
  claimedByNickname?: string | null;
  graceEndsAt?: number | null;
}

export interface SkyFlightInput {
  /** Horizontal stick [-1 = full left, +1 = full right] */
  steerX: number;
  /** Vertical stick [-1 = stick down, +1 = stick up] */
  steerY: number;
  /** Request afterburner boost */
  boost: boolean;
  /** Trigger 180-degree Immelmann U-Turn (All-Range mode) */
  uTurn: boolean;
  /** Invert vertical axis (pull down to climb) */
  invertPitch: boolean;
}

export interface SkyPlanePose {
  x: number;
  y: number;
  z: number;
  /** Radians: 0 = facing -Z (North), +PI/2 = facing -X (West/Left) */
  heading: number;
  /** Radians: +pitch = nose up */
  pitch: number;
  /** Radians: +roll = bank left */
  roll: number;
  /** Forward speed in m/s */
  speed: number;
  boosting: boolean;
  boostCharge: number; // 0..1
  boostRemaining: number; // seconds
  stalled: boolean;
  stallRemaining: number; // seconds
  uTurning: boolean;
  uTurnProgress: number; // 0..1
  barrelRollRemaining: number; // seconds
  returningToZone: boolean;
  /** Corridor mode spline state */
  splineT: number;
  lateralOffset: number;
  verticalOffset: number;
}

/** Compact 5 Hz Firebase RTDB telemetry packet (~90 bytes) */
export interface SkyPlayerTelemetry {
  x: number;
  y: number;
  z: number;
  /** Heading degrees (integer) */
  h: number;
  /** Pitch degrees (integer) */
  p: number;
  /** Roll degrees (integer) */
  r: number;
  /** Speed m/s (integer) */
  v: number;
  /** Boosting flag (0 or 1) */
  b: 0 | 1;
  /** Aircraft silhouette */
  a: SkyAircraftType;
  /** Student kart/plane livery theme */
  k: KartThemeId;
  /** Player display color hex */
  c: string;
  /** Nickname */
  n: string;
  /** Current score */
  s: number;
  /** Current streak */
  st: number;
  /** Correct hits count */
  ok: number;
  /** Server timestamp */
  t: number;
}

export interface SkyGameSettings {
  flightMode: SkyFlightMode;
  contentSource: SkyContentSource;
  scrambleRule: SkyScrambleRule;
  promptMode: SkyPromptMode;
  weather: SkyWeatherPreset;
  durationSec: 60 | 90 | 120 | 180;
  /** Persistent field keeps the same 8–10 beacons across rounds for spatial memory */
  persistentField: boolean;
  /** Show helper compass arrow toward target after delay or in easy mode */
  showRadarHint: boolean;
  /** Show AI wingmen bots in solo/small rooms */
  aiWingmenCount: number;
}

export const DEFAULT_SKY_SETTINGS: SkyGameSettings = {
  flightMode: 'ALL_RANGE',
  contentSource: 'VOCAB_UNIT',
  scrambleRule: 'CLOSING_WINDOW',
  promptMode: 'AUDIO_EN_TO_PIC',
  weather: 'SUNNY',
  durationSec: 90,
  persistentField: true,
  showRadarHint: false,
  aiWingmenCount: 5,
};

export interface SkyRoomRoundState {
  phase: 'LOBBY' | 'COUNTDOWN' | 'FLYING' | 'FINISHED';
  townSeed: number;
  startedAt: number | null;
  endsAt: number | null;
  settings: SkyGameSettings;
  /** Serialized prompt deck shared by all participants */
  deck: SkyPromptCard[];
  /** Shared current target index (used in CLOSING_WINDOW & SUDDEN_SNATCH) */
  sharedTargetIndex: number;
  /** In CLOSING_WINDOW mode, timestamp when the 4-second grace window expires */
  graceWindowEndsAt: number | null;
  /** Player ID who triggered First-Strike on the active shared target */
  firstStrikeBy: string | null;
  firstStrikeNickname: string | null;
  /** Active beacon layout for ALL_RANGE shared mode */
  arenaBeacons: Array<{
    id: string;
    cardId: string;
    shapeIndex: 0 | 1 | 2 | 3;
    colorHex: string;
    x: number;
    y: number;
    z: number;
    isLandmark?: boolean;
    buildingId?: string;
  }>;
  /** Host camera view */
  hostCameraMode: SkyCameraMode;
  /** Increment to trigger an audio replay across host TV */
  audioPingCounter: number;
}

export interface SkyRemotePlane {
  playerId: string;
  nickname: string;
  color: string;
  aircraftType: SkyAircraftType;
  themeId: KartThemeId;
  x: number;
  y: number;
  z: number;
  heading: number;
  pitch: number;
  roll: number;
  speed: number;
  boosting: boolean;
  score: number;
  streak: number;
  correctCount: number;
  updatedAt: number;
}

export const RING_SHAPE_SYMBOLS = ['▲', '◆', '●', '■'] as const;

export const RING_PALETTE = [
  '#ef4444', // Red (Triangle)
  '#3b82f6', // Blue (Diamond)
  '#f59e0b', // Amber (Circle)
  '#10b981', // Emerald (Square)
  '#a855f7', // Purple
  '#ec4899', // Pink
  '#06b6d4', // Cyan
  '#f97316', // Orange
  '#84cc16', // Lime
  '#6366f1', // Indigo
] as const;
