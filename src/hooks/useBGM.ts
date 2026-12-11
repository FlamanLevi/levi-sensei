import { useState, useEffect, useRef, useCallback } from 'react';
import {
  BgmRole,
  BGMTrackMeta,
  ResolvedBGMTrack,
  QuizHostBgmPhase,
  MARIO_BGM_TRACKS,
  WANGAN_BGM_TRACKS,
  ALL_BGM_TRACKS,
  BGM_CATEGORIES,
  DEFAULT_FADE_IN_DURATION_MS,
  GAME_CROSSFADE_DURATION_MS,
  LOBBY_FADE_IN_DURATION_MS,
  LOBBY_CROSSFADE_DURATION_MS,
  RACE_CROSSFADE_DURATION_MS,
  AUTO_ADVANCE_CROSSFADE_MS,
  DEFAULT_BGM_MASTER_VOLUME,
  drawNextTrackFromDeck,
  resolveBGMTrack,
  peekNextBGMTrack,
  getRoleTrackCount,
  resolveQuizHostBgmPhase,
  computeGradualFadeInVolume,
  computeCrossfadeVolumes,
  computeEffectiveBgmVolume,
  computeGrandPrix3DBgmRate,
  shouldAutoAdvanceAtTime,
  sanitizeTrackGain,
  getStoredBgmVolume,
  setStoredBgmVolume,
  subscribeBgmVolume,
} from './bgmHelpers';

export type { BgmRole, BGMTrackMeta, ResolvedBGMTrack, QuizHostBgmPhase };
export {
  MARIO_BGM_TRACKS,
  WANGAN_BGM_TRACKS,
  ALL_BGM_TRACKS,
  BGM_CATEGORIES,
  DEFAULT_FADE_IN_DURATION_MS,
  GAME_CROSSFADE_DURATION_MS,
  LOBBY_FADE_IN_DURATION_MS,
  LOBBY_CROSSFADE_DURATION_MS,
  RACE_CROSSFADE_DURATION_MS,
  AUTO_ADVANCE_CROSSFADE_MS,
  DEFAULT_BGM_MASTER_VOLUME,
  drawNextTrackFromDeck,
  resolveBGMTrack,
  peekNextBGMTrack,
  getRoleTrackCount,
  resolveQuizHostBgmPhase,
  computeGradualFadeInVolume,
  computeCrossfadeVolumes,
  computeEffectiveBgmVolume,
  computeGrandPrix3DBgmRate,
  shouldAutoAdvanceAtTime,
  sanitizeTrackGain,
  getStoredBgmVolume,
  setStoredBgmVolume,
  subscribeBgmVolume,
};

export interface UseBGMOptions {
  /** Activity phase role used to pick matching tracks ('lobby', 'quiz', 'rush', 'boss', 'podium'). */
  role?: BgmRole;
  /** Duration (ms) to gradually fade in when starting cold (no active outgoing track). */
  fadeInDurationMs?: number;
  /** Duration (ms) for overlapping crossfade when transitioning between playing tracks. */
  crossfadeDurationMs?: number;
  /** Optional upcoming phase role (e.g., 'rush' / 'quiz') to silently pre-warm while idling in Lobby. */
  preloadNextRole?: BgmRole;
}

type PrimaryFadeCurve = 'linear' | 'gradual-fade-in' | 'crossfade-in' | 'cos-fade-out';
type TargetVolumeMode = 'active' | 'zero';

interface OutgoingFadeEntry {
  audio: HTMLAudioElement;
  timerId: ReturnType<typeof setInterval>;
}

const FADE_TICK_MS = 25;
const PAUSE_FADE_OUT_MS = 320;
const MAX_CONCURRENT_OUTGOING_FADES = 2;
const MAX_CONSECUTIVE_TRACK_ERRORS = 3;
const SILENT_UNLOCK_WAV =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function pauseAudioQuietly(audio: HTMLAudioElement | null | undefined, releaseSrc = false): void {
  if (!audio) return;
  try {
    audio.pause();
    audio.volume = 0;
    audio.currentTime = 0;
    if (releaseSrc) {
      audio.src = '';
    }
  } catch {
    // Ignore hardware audio release quirks on mobile Safari
  }
}

// Ensures two separate mounted components never accidentally stack orphaned BGM loops,
// while letting one active hook instance smoothly crossfade its own outgoing/incoming elements.
let activeGlobalHookStopper: (() => void) | null = null;

export const useBGM = (
  trackSelection?: string,
  isPlaying = true,
  _estimatedDurationSeconds = 0,
  options?: UseBGMOptions
) => {
  const role = options?.role;
  const preloadNextRole = options?.preloadNextRole;
  const fadeInDurationMs = options?.fadeInDurationMs ?? DEFAULT_FADE_IN_DURATION_MS;
  const crossfadeDurationMs = options?.crossfadeDurationMs ?? GAME_CROSSFADE_DURATION_MS;

  const [isUserMuted, setIsUserMuted] = useState<boolean>(() => {
    try {
      return localStorage.getItem('levi_sensei_bgm_muted') === 'true';
    } catch {
      return false;
    }
  });

  const [bgmVolume, setBgmVolumeState] = useState<number>(() => getStoredBgmVolume());
  useEffect(() => {
    return subscribeBgmVolume(setBgmVolumeState);
  }, []);

  const setBgmVolume = useCallback((vol: number) => {
    setStoredBgmVolume(vol);
  }, []);

  const [resolvedTrack, setResolvedTrack] = useState<ResolvedBGMTrack | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const deckPoolRef = useRef<[HTMLAudioElement | null, HTMLAudioElement | null]>([null, null]);
  const deckIdxRef = useRef<0 | 1>(0);
  const lastBlessedDeckRef = useRef<HTMLAudioElement | null>(null);
  const blessedDecksRef = useRef<WeakSet<HTMLAudioElement>>(new WeakSet());
  const consecutiveErrorCountRef = useRef<number>(0);
  const prewarmAudioRef = useRef<HTMLAudioElement | null>(null);
  const prewarmUrlRef = useRef<string | null>(null);
  const volumeIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const outgoingFadesRef = useRef<OutgoingFadeEntry[]>([]);
  const trackFadeHintRef = useRef<'fade-in' | 'crossfade'>('fade-in');
  const nextCrossfadeOverrideRef = useRef<number | null>(null);
  const activeCrossfadeMsRef = useRef<number>(crossfadeDurationMs);
  const trackGenerationRef = useRef<number>(0);
  const retryInteractionCleanupRef = useRef<(() => void) | null>(null);

  const [isDucked, setIsDucked] = useState<boolean>(false);
  const isDuckedRef = useRef<boolean>(false);
  isDuckedRef.current = isDucked;

  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const playbackRateRef = useRef<number>(1.0);
  playbackRateRef.current = role === 'lobby' || role === 'podium' ? 1.0 : playbackRate;

  const isPlayingRef = useRef<boolean>(isPlaying);
  isPlayingRef.current = isPlaying;
  const isUserMutedRef = useRef<boolean>(isUserMuted);
  isUserMutedRef.current = isUserMuted;
  const bgmVolumeRef = useRef<number>(bgmVolume);
  bgmVolumeRef.current = bgmVolume;
  const resolvedTrackGainRef = useRef<number>(sanitizeTrackGain(resolvedTrack?.gain));
  resolvedTrackGainRef.current = sanitizeTrackGain(resolvedTrack?.gain);

  const fadeInDurationRef = useRef<number>(fadeInDurationMs);
  fadeInDurationRef.current = fadeInDurationMs;
  const crossfadeDurationRef = useRef<number>(crossfadeDurationMs);
  crossfadeDurationRef.current = crossfadeDurationMs;

  const isSingleTrackPool = getRoleTrackCount(trackSelection, role) <= 1;
  const isSingleTrackPoolRef = useRef<boolean>(isSingleTrackPool);
  isSingleTrackPoolRef.current = isSingleTrackPool;

  const getOrCreateDeck = useCallback((slot: 0 | 1): HTMLAudioElement => {
    let el = deckPoolRef.current[slot];
    if (!el) {
      el = new Audio();
      el.preload = 'auto';
      deckPoolRef.current[slot] = el;
    }
    return el;
  }, []);

  // Pre-bless both reusable audio decks on first user gesture so timer-triggered
  // mid-race song advances & automatic GAME_OVER podium crossfades never get blocked on iPad Safari.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const blessBothDecks = () => {
      for (const slot of [0, 1] as const) {
        const deck = getOrCreateDeck(slot);
        if (blessedDecksRef.current.has(deck)) continue;
        // Skip if currently actively playing a real track
        if (!deck.paused && deck.src && !deck.src.startsWith('data:')) {
          blessedDecksRef.current.add(deck);
          lastBlessedDeckRef.current = deck;
          continue;
        }
        try {
          const hadSrc = Boolean(deck.src);
          if (!hadSrc) {
            deck.src = SILENT_UNLOCK_WAV;
          }
          deck.volume = 0;
          const p = deck.play();
          if (p !== undefined) {
            p.then(() => {
              blessedDecksRef.current.add(deck);
              if (!lastBlessedDeckRef.current) lastBlessedDeckRef.current = deck;
              if (!hadSrc && audioRef.current !== deck) {
                try {
                  deck.pause();
                  deck.currentTime = 0;
                } catch {}
              }
            }).catch(() => {});
          }
        } catch {}
      }
      if (
        deckPoolRef.current[0] &&
        deckPoolRef.current[1] &&
        blessedDecksRef.current.has(deckPoolRef.current[0]) &&
        blessedDecksRef.current.has(deckPoolRef.current[1])
      ) {
        window.removeEventListener('pointerdown', blessBothDecks, true);
        window.removeEventListener('touchstart', blessBothDecks, true);
        window.removeEventListener('keydown', blessBothDecks, true);
      }
    };
    window.addEventListener('pointerdown', blessBothDecks, { capture: true, passive: true });
    window.addEventListener('touchstart', blessBothDecks, { capture: true, passive: true });
    window.addEventListener('keydown', blessBothDecks, { capture: true });
    return () => {
      window.removeEventListener('pointerdown', blessBothDecks, true);
      window.removeEventListener('touchstart', blessBothDecks, true);
      window.removeEventListener('keydown', blessBothDecks, true);
    };
  }, [getOrCreateDeck]);

  const getLiveTargetVolume = useCallback((mode: TargetVolumeMode): number => {
    if (mode === 'zero') return 0;
    return computeEffectiveBgmVolume({
      masterVolume: bgmVolumeRef.current,
      trackGain: resolvedTrackGainRef.current,
      isDucked: isDuckedRef.current,
      isMuted: isUserMutedRef.current,
    });
  }, []);

  // Reset speed-up pitch whenever returning to Lobby or entering Podium
  useEffect(() => {
    if (role === 'lobby' || role === 'podium') {
      setPlaybackRate(1.0);
    }
  }, [role]);

  // Draw or re-draw track respecting active role
  const advanceToNextTrack = useCallback(() => {
    if (!trackSelection || trackSelection === 'none') {
      setResolvedTrack(null);
      return;
    }
    const next = resolveBGMTrack(trackSelection, role);
    setResolvedTrack(next);
  }, [trackSelection, role]);

  const advanceToNextTrackRef = useRef(advanceToNextTrack);
  advanceToNextTrackRef.current = advanceToNextTrack;

  // Resolve track when selection or role changes
  useEffect(() => {
    consecutiveErrorCountRef.current = 0;
    advanceToNextTrack();
  }, [advanceToNextTrack]);

  const clearAutoplayRetry = useCallback(() => {
    if (retryInteractionCleanupRef.current) {
      retryInteractionCleanupRef.current();
      retryInteractionCleanupRef.current = null;
    }
  }, []);

  const clearPrimaryVolumeRamp = useCallback(() => {
    if (volumeIntervalRef.current) {
      clearInterval(volumeIntervalRef.current);
      volumeIntervalRef.current = null;
    }
  }, []);

  const clearAllOutgoingFades = useCallback((releaseSrc = false) => {
    const entries = outgoingFadesRef.current;
    if (entries.length === 0) return;
    outgoingFadesRef.current = [];
    for (const entry of entries) {
      clearInterval(entry.timerId);
      pauseAudioQuietly(entry.audio, releaseSrc);
    }
  }, []);

  const stopAllInstanceAudio = useCallback(
    (releaseSrc = false) => {
      trackGenerationRef.current += 1;
      clearAutoplayRetry();
      clearPrimaryVolumeRamp();
      clearAllOutgoingFades(releaseSrc);
      if (audioRef.current) {
        pauseAudioQuietly(audioRef.current, releaseSrc);
        audioRef.current = null;
      }
      for (const slot of [0, 1] as const) {
        if (deckPoolRef.current[slot]) {
          pauseAudioQuietly(deckPoolRef.current[slot], releaseSrc);
        }
      }
      if (prewarmAudioRef.current) {
        pauseAudioQuietly(prewarmAudioRef.current, true);
        prewarmAudioRef.current = null;
        prewarmUrlRef.current = null;
      }
    },
    [clearAutoplayRetry, clearPrimaryVolumeRamp, clearAllOutgoingFades]
  );

  const stopAllInstanceAudioRef = useRef(stopAllInstanceAudio);
  stopAllInstanceAudioRef.current = stopAllInstanceAudio;

  // Stable identity per mounted hook so track swaps NEVER trigger self-stop!
  const instanceStopperRef = useRef<() => void>(() => {
    stopAllInstanceAudioRef.current(false);
  });

  // Timestamped smooth primary volume animator honoring live Master Volume & track LUFS gain
  const rampPrimaryVolumeTo = useCallback(
    (
      targetMode: TargetVolumeMode,
      durationMs = 300,
      curve: PrimaryFadeCurve = 'linear',
      onComplete?: () => void
    ) => {
      const audio = audioRef.current;
      if (!audio) return;

      clearPrimaryVolumeRamp();

      const initialTarget = clamp01(getLiveTargetVolume(targetMode));
      const startVol = clamp01(audio.volume);

      if (durationMs <= 0 || Math.abs(initialTarget - startVol) < 0.004) {
        try {
          audio.volume = initialTarget;
        } catch {}
        onComplete?.();
        return;
      }

      const startedAt = performance.now();
      volumeIntervalRef.current = setInterval(() => {
        const currentAudio = audioRef.current;
        if (!currentAudio || currentAudio !== audio) {
          clearPrimaryVolumeRamp();
          return;
        }

        const clampedTarget = clamp01(getLiveTargetVolume(targetMode));
        const diff = clampedTarget - startVol;
        const progress = Math.min(1, (performance.now() - startedAt) / durationMs);
        let nextVol: number;

        if (curve === 'gradual-fade-in') {
          nextVol =
            startVol <= 0.004
              ? computeGradualFadeInVolume(progress, clampedTarget)
              : clamp01(startVol + diff * Math.pow(progress, 1.75));
        } else if (curve === 'crossfade-in') {
          nextVol =
            startVol <= 0.004
              ? computeCrossfadeVolumes(progress, 0, clampedTarget).incomingVolume
              : clamp01(startVol + diff * Math.sin(progress * (Math.PI / 2)));
        } else if (curve === 'cos-fade-out') {
          nextVol = clamp01(
            startVol * Math.cos(progress * (Math.PI / 2)) +
              clampedTarget * (1 - Math.cos(progress * (Math.PI / 2)))
          );
        } else {
          nextVol = clamp01(startVol + diff * progress);
        }

        try {
          currentAudio.volume = nextVol;
        } catch {}

        if (progress >= 1) {
          clearPrimaryVolumeRamp();
          try {
            currentAudio.volume = clampedTarget;
          } catch {}
          onComplete?.();
        }
      }, FADE_TICK_MS);
    },
    [clearPrimaryVolumeRamp, getLiveTargetVolume]
  );

  // Fade out an outgoing deck concurrently for true equal-power crossfades (keeping the deck blessed in pool)
  const fadeOutAndDispose = useCallback((outgoingAudio: HTMLAudioElement, durationMs: number) => {
    // Cancel any existing fade targeting this exact deck
    outgoingFadesRef.current = outgoingFadesRef.current.filter((entry) => {
      if (entry.audio === outgoingAudio) {
        clearInterval(entry.timerId);
        return false;
      }
      return true;
    });

    while (outgoingFadesRef.current.length >= MAX_CONCURRENT_OUTGOING_FADES) {
      const oldest = outgoingFadesRef.current.shift();
      if (oldest) {
        clearInterval(oldest.timerId);
        pauseAudioQuietly(oldest.audio, false);
      }
    }

    const startVol = clamp01(outgoingAudio.volume);
    if (durationMs <= 0 || startVol <= 0.004 || outgoingAudio.paused) {
      pauseAudioQuietly(outgoingAudio, false);
      return;
    }

    const startedAt = performance.now();
    const entry: OutgoingFadeEntry = {
      audio: outgoingAudio,
      timerId: setInterval(() => {
        // Abort if this deck was reclaimed as the active primary deck
        if (audioRef.current === outgoingAudio) {
          clearInterval(entry.timerId);
          outgoingFadesRef.current = outgoingFadesRef.current.filter((item) => item !== entry);
          return;
        }
        const progress = Math.min(1, (performance.now() - startedAt) / durationMs);
        const { outgoingVolume } = computeCrossfadeVolumes(progress, startVol, 0);
        try {
          outgoingAudio.volume = outgoingVolume;
        } catch {}

        if (progress >= 1) {
          clearInterval(entry.timerId);
          outgoingFadesRef.current = outgoingFadesRef.current.filter((item) => item !== entry);
          if (audioRef.current !== outgoingAudio) {
            pauseAudioQuietly(outgoingAudio, false);
          }
        }
      }, FADE_TICK_MS),
    };

    outgoingFadesRef.current.push(entry);
  }, []);

  // Retry autoplay on first user gesture if async room creation exceeded activation window
  const scheduleAutoplayRetry = useCallback(
    (
      audio: HTMLAudioElement,
      expectedGen: number,
      fadeMs: number,
      curve: PrimaryFadeCurve
    ) => {
      clearAutoplayRetry();
      if (typeof window === 'undefined') return;

      const handleUnlock = () => {
        clearAutoplayRetry();
        if (
          expectedGen !== trackGenerationRef.current ||
          audioRef.current !== audio ||
          !isPlayingRef.current ||
          isUserMutedRef.current
        ) {
          return;
        }
        try {
          const retryPromise = audio.play();
          const beginRamp = () => {
            blessedDecksRef.current.add(audio);
            lastBlessedDeckRef.current = audio;
            if (
              expectedGen !== trackGenerationRef.current ||
              audioRef.current !== audio ||
              !isPlayingRef.current ||
              isUserMutedRef.current
            ) {
              return;
            }
            rampPrimaryVolumeTo('active', fadeMs, curve);
          };
          if (retryPromise !== undefined) {
            retryPromise.then(beginRamp).catch(() => {});
          } else {
            beginRamp();
          }
        } catch {
          // Ignore unlock failure
        }
      };

      const opts: AddEventListenerOptions = { capture: true, passive: true };
      window.addEventListener('pointerdown', handleUnlock, opts);
      window.addEventListener('touchstart', handleUnlock, opts);
      window.addEventListener('keydown', handleUnlock, { capture: true });

      retryInteractionCleanupRef.current = () => {
        window.removeEventListener('pointerdown', handleUnlock, opts);
        window.removeEventListener('touchstart', handleUnlock, opts);
        window.removeEventListener('keydown', handleUnlock, { capture: true });
      };
    },
    [clearAutoplayRetry, rampPrimaryVolumeTo]
  );

  // Unmount cleanup (uses stable instanceStopperRef so track swaps never trigger self-kill)
  useEffect(() => {
    const stopper = instanceStopperRef.current;
    return () => {
      stopAllInstanceAudioRef.current(true);
      if (activeGlobalHookStopper === stopper) {
        activeGlobalHookStopper = null;
      }
    };
  }, []);

  // Helper to attach auto-advance + error recovery listeners cleanly to an active deck
  const detachActiveListenersRef = useRef<(() => void) | null>(null);
  const attachDeckListeners = useCallback((audio: HTMLAudioElement) => {
    if (detachActiveListenersRef.current) {
      detachActiveListenersRef.current();
      detachActiveListenersRef.current = null;
    }

    let autoAdvanced = false;
    const triggerAutoAdvance = () => {
      if (
        autoAdvanced ||
        isSingleTrackPoolRef.current ||
        audioRef.current !== audio ||
        !isPlayingRef.current ||
        isUserMutedRef.current
      ) {
        return;
      }
      autoAdvanced = true;
      nextCrossfadeOverrideRef.current = AUTO_ADVANCE_CROSSFADE_MS;
      advanceToNextTrackRef.current();
    };

    const handleTimeUpdate = () => {
      if (
        shouldAutoAdvanceAtTime(
          audio.currentTime,
          audio.duration,
          isSingleTrackPoolRef.current
        )
      ) {
        triggerAutoAdvance();
      }
    };

    const handleEnded = () => {
      if (isSingleTrackPoolRef.current) {
        // Explicit safety loop in case native audio.loop stalls on a mobile browser
        if (audioRef.current === audio && isPlayingRef.current && !isUserMutedRef.current) {
          try {
            audio.currentTime = 0;
            audio.play().catch(() => {});
          } catch {}
        }
        return;
      }
      triggerAutoAdvance();
    };

    const handleError = () => {
      if (audioRef.current !== audio || !isPlayingRef.current || isUserMutedRef.current) return;
      if (consecutiveErrorCountRef.current >= MAX_CONSECUTIVE_TRACK_ERRORS) return;
      consecutiveErrorCountRef.current += 1;
      console.warn('BGM track load error, advancing to next track in pool:', audio.src);
      triggerAutoAdvance();
    };

    const handlePlaying = () => {
      consecutiveErrorCountRef.current = 0;
      blessedDecksRef.current.add(audio);
      lastBlessedDeckRef.current = audio;
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleError);
    audio.addEventListener('playing', handlePlaying);

    detachActiveListenersRef.current = () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleError);
      audio.removeEventListener('playing', handlePlaying);
    };
  }, []);

  // 1. Initialize New Track on Blessed Reusable Deck, Wire Auto-Advance & Crossfade Between Decks
  useEffect(() => {
    trackGenerationRef.current += 1;
    clearAutoplayRetry();
    clearPrimaryVolumeRamp();

    const prevAudio = audioRef.current;

    if (!resolvedTrack) {
      if (detachActiveListenersRef.current) {
        detachActiveListenersRef.current();
        detachActiveListenersRef.current = null;
      }
      audioRef.current = null;
      pauseAudioQuietly(prevAudio, false);
      clearAllOutgoingFades(false);
      return;
    }

    // Only stop a DIFFERENT mounted useBGM hook — never stop ourselves!
    const thisStopper = instanceStopperRef.current;
    if (activeGlobalHookStopper && activeGlobalHookStopper !== thisStopper) {
      try {
        activeGlobalHookStopper();
      } catch {}
    }
    activeGlobalHookStopper = thisStopper;

    const overrideCrossfadeMs = nextCrossfadeOverrideRef.current;
    nextCrossfadeOverrideRef.current = null;
    const crossfadeMs = overrideCrossfadeMs ?? crossfadeDurationRef.current;
    activeCrossfadeMsRef.current = crossfadeMs;

    const canCrossfadeFromPrev =
      Boolean(prevAudio) &&
      isPlayingRef.current &&
      !isUserMutedRef.current &&
      !prevAudio!.paused &&
      prevAudio!.volume > 0.008;

    // Choose standby deck from our 2-deck blessed pool for overlap crossfade
    const nextSlot: 0 | 1 =
      prevAudio === deckPoolRef.current[0]
        ? 1
        : prevAudio === deckPoolRef.current[1]
        ? 0
        : deckIdxRef.current;
    deckIdxRef.current = nextSlot;
    const audio = getOrCreateDeck(nextSlot);

    // Ensure the incoming deck isn't mid-fade from an older crossfade
    outgoingFadesRef.current = outgoingFadesRef.current.filter((entry) => {
      if (entry.audio === audio) {
        clearInterval(entry.timerId);
        return false;
      }
      return true;
    });

    if (canCrossfadeFromPrev && prevAudio && prevAudio !== audio) {
      trackFadeHintRef.current = 'crossfade';
      fadeOutAndDispose(prevAudio, crossfadeMs);
    } else {
      trackFadeHintRef.current = 'fade-in';
      if (prevAudio && prevAudio !== audio) {
        pauseAudioQuietly(prevAudio, false);
      }
    }

    const trackUrl = `/media/bgm/${resolvedTrack.file}`;
    const singleTrackPool = isSingleTrackPoolRef.current;
    try {
      audio.pause();
    } catch {}
    audio.src = trackUrl;
    audio.loop = singleTrackPool;
    audio.preload = 'auto';

    try {
      audio.volume = 0; // Start at silence for smooth fade-in or crossfade-in
    } catch (e) {
      console.warn('Could not set volume on this device:', e);
    }

    try {
      audio.playbackRate = playbackRateRef.current;
      if ('preservesPitch' in audio) {
        (audio as unknown as { preservesPitch: boolean }).preservesPitch = true;
      }
    } catch {
      // Ignore playbackRate errors on unsupported devices
    }

    try {
      audio.currentTime = 0;
    } catch {}
    audio.load();
    audioRef.current = audio;
    attachDeckListeners(audio);

    return () => {
      if (detachActiveListenersRef.current) {
        detachActiveListenersRef.current();
        detachActiveListenersRef.current = null;
      }
    };
  }, [
    resolvedTrack?.file,
    clearAutoplayRetry,
    clearPrimaryVolumeRamp,
    clearAllOutgoingFades,
    fadeOutAndDispose,
    getOrCreateDeck,
    attachDeckListeners,
  ]);

  // 2. Handle Play / Pause / Mute / Gradual Fade-In / Crossfade-In + Safari Blessed-Deck Fallback
  useEffect(() => {
    clearAutoplayRetry();
    const audio = audioRef.current;
    if (!audio) return;

    const myGen = trackGenerationRef.current;

    if (isPlaying && !isUserMuted) {
      const fadeMode = trackFadeHintRef.current;
      trackFadeHintRef.current = 'fade-in';

      const durationMs =
        fadeMode === 'crossfade' ? activeCrossfadeMsRef.current : fadeInDurationRef.current;
      const curve: PrimaryFadeCurve =
        fadeMode === 'crossfade' ? 'crossfade-in' : 'gradual-fade-in';

      // If audio is already actively playing (e.g., resuming from brief pause-fade), ramp directly
      if (!audio.paused) {
        rampPrimaryVolumeTo('active', durationMs, curve);
        return;
      }

      const startRampOnPlayback = (activeEl: HTMLAudioElement) => {
        blessedDecksRef.current.add(activeEl);
        lastBlessedDeckRef.current = activeEl;
        if (
          myGen !== trackGenerationRef.current ||
          audioRef.current !== activeEl ||
          !isPlayingRef.current ||
          isUserMutedRef.current
        ) {
          return;
        }
        rampPrimaryVolumeTo('active', durationMs, curve);
      };

      const handlePlaybackBlocked = (err: unknown) => {
        if (myGen !== trackGenerationRef.current || audioRef.current !== audio) return;

        // Safari / strict autoplay fallback: if standby deck wasn't blessed yet,
        // immediately take over the already-blessed deck so mid-race & podium songs NEVER go silent!
        const blessedFallback = lastBlessedDeckRef.current;
        if (
          blessedFallback &&
          blessedFallback !== audio &&
          blessedDecksRef.current.has(blessedFallback) &&
          resolvedTrack?.file
        ) {
          clearAllOutgoingFades(false);
          const fallbackUrl = `/media/bgm/${resolvedTrack.file}`;
          try {
            blessedFallback.pause();
            blessedFallback.src = fallbackUrl;
            blessedFallback.loop = isSingleTrackPoolRef.current;
            blessedFallback.volume = 0;
            blessedFallback.playbackRate = playbackRateRef.current;
            if ('preservesPitch' in blessedFallback) {
              (blessedFallback as unknown as { preservesPitch: boolean }).preservesPitch = true;
            }
            blessedFallback.currentTime = 0;
            blessedFallback.load();
            audioRef.current = blessedFallback;
            attachDeckListeners(blessedFallback);
            const fallbackPromise = blessedFallback.play();
            if (fallbackPromise !== undefined) {
              fallbackPromise
                .then(() => startRampOnPlayback(blessedFallback))
                .catch(() => {
                  scheduleAutoplayRetry(blessedFallback, myGen, durationMs, 'gradual-fade-in');
                });
            } else {
              startRampOnPlayback(blessedFallback);
            }
            return;
          } catch {
            // Fall through to gesture retry
          }
        }

        console.warn('BGM Auto-play waiting for user interaction:', err);
        scheduleAutoplayRetry(audio, myGen, durationMs, curve);
      };

      try {
        const playPromise = audio.play();
        if (playPromise !== undefined) {
          playPromise
            .then(() => startRampOnPlayback(audio))
            .catch(handlePlaybackBlocked);
        } else {
          startRampOnPlayback(audio);
        }
      } catch (e) {
        handlePlaybackBlocked(e);
      }
    } else {
      clearAllOutgoingFades(false);

      if (isUserMuted) {
        // Explicit mute should respond immediately
        clearPrimaryVolumeRamp();
        try {
          audio.volume = 0;
          audio.pause();
        } catch {}
      } else if (!audio.paused && audio.volume > 0.01) {
        // Phase transition stop (e.g., Edit Settings): gentle fade-out before pause
        rampPrimaryVolumeTo('zero', PAUSE_FADE_OUT_MS, 'cos-fade-out', () => {
          if (audioRef.current === audio && !isPlayingRef.current) {
            try {
              audio.pause();
            } catch {}
          }
        });
      } else {
        clearPrimaryVolumeRamp();
        try {
          audio.pause();
        } catch {}
      }
    }
  }, [
    isPlaying,
    isUserMuted,
    resolvedTrack?.file,
    clearAutoplayRetry,
    clearAllOutgoingFades,
    clearPrimaryVolumeRamp,
    rampPrimaryVolumeTo,
    scheduleAutoplayRetry,
    attachDeckListeners,
  ]);

  // Keep native loop property synced if track selection/role changes while same audio element plays
  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.loop = isSingleTrackPool;
    }
  }, [isSingleTrackPool]);

  // Apply live Master BGM Volume slider adjustments immediately when steady (mid-fade ticks already read live target!)
  const prevBgmVolumeRef = useRef<number>(bgmVolume);
  useEffect(() => {
    if (prevBgmVolumeRef.current === bgmVolume) return;
    prevBgmVolumeRef.current = bgmVolume;

    const audio = audioRef.current;
    if (!audio || audio.paused || !isPlayingRef.current || isUserMutedRef.current) return;
    if (volumeIntervalRef.current) return;

    try {
      audio.volume = getLiveTargetVolume('active');
    } catch {}
  }, [bgmVolume, getLiveTargetVolume]);

  // 3. Pre-warm upcoming phase track (e.g., 'rush' or 'quiz') silently while sitting in Lobby
  useEffect(() => {
    if (
      !isPlaying ||
      isUserMuted ||
      !trackSelection ||
      trackSelection === 'none' ||
      !preloadNextRole ||
      preloadNextRole === role
    ) {
      if (prewarmAudioRef.current) {
        pauseAudioQuietly(prewarmAudioRef.current, true);
        prewarmAudioRef.current = null;
        prewarmUrlRef.current = null;
      }
      return;
    }

    const timerId = setTimeout(() => {
      if (!isPlayingRef.current || isUserMutedRef.current) return;
      const upcoming = peekNextBGMTrack(trackSelection, preloadNextRole, undefined, {
        primeIfEmpty: true,
      });
      if (!upcoming || upcoming.file === resolvedTrack?.file) return;

      const nextUrl = `/media/bgm/${upcoming.file}`;
      if (prewarmUrlRef.current === nextUrl && prewarmAudioRef.current) return;

      if (prewarmAudioRef.current) {
        pauseAudioQuietly(prewarmAudioRef.current, true);
        prewarmAudioRef.current = null;
      }

      try {
        const prewarm = new Audio();
        prewarm.preload = 'auto';
        prewarm.muted = true;
        prewarm.src = nextUrl;
        prewarm.load();
        prewarmAudioRef.current = prewarm;
        prewarmUrlRef.current = nextUrl;
      } catch {
        prewarmUrlRef.current = null;
      }
    }, 1200);

    return () => {
      clearTimeout(timerId);
    };
  }, [isPlaying, isUserMuted, trackSelection, role, preloadNextRole, resolvedTrack?.file]);

  // Apply dynamic playbackRate (e.g. 1.25x speed up during Final Sprint grace period!)
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    try {
      audio.playbackRate = playbackRate;
      if ('preservesPitch' in audio) {
        (audio as unknown as { preservesPitch: boolean }).preservesPitch = true;
      }
    } catch (e) {
      console.warn('Could not set audio playbackRate:', e);
    }
  }, [playbackRate, resolvedTrack?.file]);

  // Dynamic BGM Ducking (smoothly dims volume for native speech prompts)
  const duckBGM = useCallback(
    (duck: boolean) => {
      setIsDucked(duck);
      isDuckedRef.current = duck;
      const audio = audioRef.current;
      if (!audio || !isPlayingRef.current || isUserMutedRef.current) return;

      const duration = duck ? 200 : 350;
      rampPrimaryVolumeTo('active', duration, 'linear');
    },
    [rampPrimaryVolumeTo]
  );

  // High-Energy Speed Up during Final Sprint Grace Period (classic Mario Kart rush!)
  const speedUpBGM = useCallback((speedUp: boolean) => {
    setPlaybackRate(speedUp ? 1.25 : 1.0);
  }, []);

  // Granular playbackRate setter for incremental speed up as racers finish
  const setBgmPlaybackRate = useCallback((rate: number) => {
    const clamped = Math.max(0.75, Math.min(1.5, rate));
    setPlaybackRate(clamped);
  }, []);

  const toggleMute = useCallback(() => {
    setIsUserMuted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('levi_sensei_bgm_muted', String(next));
      } catch {}
      return next;
    });
  }, []);

  const setMuted = useCallback((muted: boolean) => {
    setIsUserMuted(muted);
    try {
      localStorage.setItem('levi_sensei_bgm_muted', String(muted));
    } catch {}
  }, []);

  return {
    isMuted: isUserMuted,
    toggleMute,
    setMuted,
    bgmVolume,
    setBgmVolume,
    duckBGM,
    speedUpBGM,
    setBgmPlaybackRate,
    playbackRate,
    isDucked,
    currentTrackTitle: resolvedTrack?.title || null,
    currentTrackRole: resolvedTrack?.role || role || null,
    hasTrack: Boolean(resolvedTrack),
    nextTrack: advanceToNextTrack,
  };
};
