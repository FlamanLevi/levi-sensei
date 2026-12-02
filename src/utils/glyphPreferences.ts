export type LetterGuideMode = 'none' | 'baseline' | 'four_line';
export type NumberColorMode = 'decade' | 'black';

export interface GlyphPreferencesSnapshot {
  letterGuideMode: LetterGuideMode;
  numberColorMode: NumberColorMode;
}

const LS_LETTER_GUIDE_KEY = 'levi_sensei_letter_guide_mode';
const LS_NUMBER_COLOR_KEY = 'levi_sensei_number_color_mode';

function isValidLetterGuideMode(value: unknown): value is LetterGuideMode {
  return value === 'none' || value === 'baseline' || value === 'four_line';
}

function isValidNumberColorMode(value: unknown): value is NumberColorMode {
  return value === 'decade' || value === 'black';
}

function readInitialLetterGuideMode(): LetterGuideMode {
  if (typeof window === 'undefined') return 'baseline';
  try {
    const saved = window.localStorage.getItem(LS_LETTER_GUIDE_KEY);
    if (isValidLetterGuideMode(saved)) return saved;
  } catch {
    // Ignore storage access failures in private browsing
  }
  return 'baseline';
}

function readInitialNumberColorMode(): NumberColorMode {
  if (typeof window === 'undefined') return 'decade';
  try {
    const saved = window.localStorage.getItem(LS_NUMBER_COLOR_KEY);
    if (isValidNumberColorMode(saved)) return saved;
  } catch {
    // Ignore storage access failures in private browsing
  }
  return 'decade';
}

let snapshot: GlyphPreferencesSnapshot = {
  letterGuideMode: readInitialLetterGuideMode(),
  numberColorMode: readInitialNumberColorMode(),
};

const listeners = new Set<() => void>();

function emitChange(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function getGlyphPreferences(): GlyphPreferencesSnapshot {
  return snapshot;
}

export function getLetterGuideMode(): LetterGuideMode {
  return snapshot.letterGuideMode;
}

export function getNumberColorMode(): NumberColorMode {
  return snapshot.numberColorMode;
}

export function setLetterGuideMode(mode: LetterGuideMode): void {
  if (!isValidLetterGuideMode(mode) || snapshot.letterGuideMode === mode) return;
  snapshot = { ...snapshot, letterGuideMode: mode };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LS_LETTER_GUIDE_KEY, mode);
    } catch {
      // Ignore storage write errors
    }
  }
  emitChange();
}

export function setNumberColorMode(mode: NumberColorMode): void {
  if (!isValidNumberColorMode(mode) || snapshot.numberColorMode === mode) return;
  snapshot = { ...snapshot, numberColorMode: mode };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LS_NUMBER_COLOR_KEY, mode);
    } catch {
      // Ignore storage write errors
    }
  }
  emitChange();
}

export function subscribeGlyphPreferences(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
