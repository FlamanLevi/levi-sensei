import { useSyncExternalStore } from 'react';
import {
  getGlyphPreferences,
  GlyphPreferencesSnapshot,
  LetterGuideMode,
  NumberColorMode,
  setLetterGuideMode,
  setNumberColorMode,
  subscribeGlyphPreferences,
} from '@/utils/glyphPreferences';

export type { LetterGuideMode, NumberColorMode, GlyphPreferencesSnapshot };

export function useGlyphPreferences(): GlyphPreferencesSnapshot & {
  setLetterGuideMode: (mode: LetterGuideMode) => void;
  setNumberColorMode: (mode: NumberColorMode) => void;
} {
  const current = useSyncExternalStore(
    subscribeGlyphPreferences,
    getGlyphPreferences,
    getGlyphPreferences
  );
  return {
    ...current,
    setLetterGuideMode,
    setNumberColorMode,
  };
}
