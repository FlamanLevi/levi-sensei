import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { soundEffects } from '@/services/soundEffects';
import { townAudio } from '@/games/town_navigator/townAudio';
import { speechService } from '@/services/speechService';

interface AudioContextType {
  isMuted: boolean;
  setMuted: (muted: boolean) => void;
  toggleMute: () => void;
  volume: number;
  setVolume: (v: number) => void;
  isQuietClassroomMode: boolean;
  setQuietClassroomMode: (quiet: boolean) => void;
  playPop: () => void;
  playSuccess: () => void;
  playBuzzer: () => void;
  playFanfare: () => void;
  playTick: () => void;
  playWordAudio: (soundFile?: string, fallbackText?: string) => Promise<void>;
  preloadWordAudio: (soundFiles: (string | undefined)[]) => void;
  speakText: (text: string) => void;
  isPlayingWord: boolean;
}

const AudioContext = createContext<AudioContextType | null>(null);

const AUDIO_FILE_EXT_REGEX = /\.(mp3|wav|m4a|ogg)$/i;
const ANA_VOICE_REGEX = /_ana\.(mp3|wav|m4a|ogg)$/i;
const MAX_CACHED_WORD_BUFFERS = 40;
const MAX_CONCURRENT_PRELOADS = 2;
const PRELOAD_FETCH_TIMEOUT_MS = 6000;
const INTERACTIVE_BUFFER_TIMEOUT_MS = 1800;
const CONTEXT_RESUME_TIMEOUT_MS = 350;
const FALLBACK_STALL_TIMEOUT_MS = 1500;

/**
 * Normalizes a vocabulary sound filename or relative path into a fetchable URL.
 */
export function normalizeWordAudioUrl(soundFile: string): string {
  const trimmed = soundFile.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/')) return trimmed;
  if (trimmed.startsWith('media/')) return `/${trimmed}`;
  return `/media/sound/${trimmed}`;
}

function lruGet<K, V>(map: Map<K, V>, key: K): V | undefined {
  const value = map.get(key);
  if (value === undefined) return undefined;
  map.delete(key);
  map.set(key, value);
  return value;
}

function lruSet<K, V>(map: Map<K, V>, key: K, value: V, maxSize: number): void {
  if (map.has(key)) {
    map.delete(key);
  }
  map.set(key, value);
  while (map.size > maxSize) {
    const oldestKey = map.keys().next().value;
    if (oldestKey === undefined) break;
    map.delete(oldestKey);
  }
}

function decodeAudioDataCompat(ctx: globalThis.AudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  // Always slice so WebKit never detaches a cached ArrayBuffer during decoding.
  const copy = data.slice(0);
  return new Promise((resolve, reject) => {
    let settled = false;
    const onSuccess = (buffer: AudioBuffer) => {
      if (settled) return;
      settled = true;
      resolve(buffer);
    };
    const onError = (err: unknown) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    try {
      const maybePromise = ctx.decodeAudioData(copy, onSuccess, onError);
      if (maybePromise && typeof (maybePromise as Promise<AudioBuffer>).then === 'function') {
        (maybePromise as Promise<AudioBuffer>).then(onSuccess, onError);
      }
    } catch (err) {
      onError(err);
    }
  });
}

function raceTimeout<T>(promise: Promise<T>, timeoutMs: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    let done = false;
    const timer = window.setTimeout(() => {
      if (done) return;
      done = true;
      resolve(fallback);
    }, timeoutMs);

    promise.then(
      (value) => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        resolve(value);
      },
      () => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        resolve(fallback);
      }
    );
  });
}

export const AudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.8);
  const [isQuietClassroomMode, setIsQuietClassroomModeState] = useState(soundEffects.isQuietClassroomMode());
  const [isPlayingWord, setIsPlayingWord] = useState(false);

  const audioCtxRef = useRef<globalThis.AudioContext | null>(null);
  const hasUnlockedOnceRef = useRef(false);
  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  const volumeRef = useRef(volume);
  volumeRef.current = volume;

  // Clean Web Audio decoded-buffer boost bus (never uses createMediaElementSource)
  const wordBusCtxRef = useRef<globalThis.AudioContext | null>(null);
  const wordGainNodeRef = useRef<GainNode | null>(null);
  const wordCompressorRef = useRef<DynamicsCompressorNode | null>(null);

  // LRU caches & in-flight deduplication so Repeat taps never abort & restart downloads
  const audioBufferCacheRef = useRef<Map<string, AudioBuffer>>(new Map());
  const arrayBufferCacheRef = useRef<Map<string, ArrayBuffer>>(new Map());
  const inFlightArrayBufRef = useRef<Map<string, Promise<ArrayBuffer | null>>>(new Map());
  const inFlightDecodeRef = useRef<Map<string, Promise<AudioBuffer | null>>>(new Map());
  const preloadQueueRef = useRef<string[]>([]);
  const activePreloadsRef = useRef<number>(0);

  // Active playback lifecycle & cancellation
  const playbackSeqRef = useRef<number>(0);
  const activeBufferSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const fallbackAudioRef = useRef<HTMLAudioElement | null>(null);
  const playbackSafetyTimerRef = useRef<number | null>(null);
  const fallbackStallTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);

  const setQuietClassroomMode = useCallback((quiet: boolean) => {
    setIsQuietClassroomModeState(quiet);
    soundEffects.setQuietClassroomMode(quiet);
    townAudio.setQuietClassroomMode(quiet);
  }, []);

  const createOrGetAudioCtx = useCallback((): globalThis.AudioContext | null => {
    if (typeof window === 'undefined') return null;
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof globalThis.AudioContext }).webkitAudioContext;
      if (AudioContextClass) {
        audioCtxRef.current = new AudioContextClass();
        wordBusCtxRef.current = null;
        wordGainNodeRef.current = null;
        wordCompressorRef.current = null;
        // Cached AudioBuffers remain playable on WebKit/Blink, clear only if tied to closed ctx edge cases
      }
    }
    return audioCtxRef.current;
  }, []);

  const getAudioCtx = useCallback((): globalThis.AudioContext | null => {
    const ctx = createOrGetAudioCtx();
    if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }, [createOrGetAudioCtx]);

  const ensureRunningAudioContext = useCallback(
    async (timeoutMs: number = CONTEXT_RESUME_TIMEOUT_MS): Promise<globalThis.AudioContext | null> => {
      const ctx = createOrGetAudioCtx();
      if (!ctx || ctx.state === 'closed') return null;
      if (ctx.state === 'running') return ctx;
      try {
        await raceTimeout(
          ctx.resume().then(() => true, () => false),
          timeoutMs,
          false
        );
      } catch {}
      return (ctx.state as AudioContextState) === 'running' ? ctx : null;
    },
    [createOrGetAudioCtx]
  );

  const ensureWordBoostBus = useCallback((ctx: globalThis.AudioContext, soundFile: string): AudioNode => {
    if (wordBusCtxRef.current !== ctx || !wordGainNodeRef.current || !wordCompressorRef.current) {
      const gainNode = ctx.createGain();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-6, ctx.currentTime);
      compressor.knee.setValueAtTime(12, ctx.currentTime);
      compressor.ratio.setValueAtTime(6, ctx.currentTime);
      compressor.attack.setValueAtTime(0.003, ctx.currentTime);
      compressor.release.setValueAtTime(0.12, ctx.currentTime);

      gainNode.connect(compressor);
      compressor.connect(ctx.destination);

      wordBusCtxRef.current = ctx;
      wordGainNodeRef.current = gainNode;
      wordCompressorRef.current = compressor;
    }

    // Azure's en-US-AnaNeural child voice is noticeably quieter than Jenny/Andrew;
    // boost Ana (+6.6 dB) and standard word MP3s (+3.5 dB) cleanly into the soft limiter.
    const isAnaVoice = ANA_VOICE_REGEX.test(soundFile.trim());
    const targetGain = isAnaVoice ? 2.15 : 1.5;
    wordGainNodeRef.current.gain.setValueAtTime(targetGain, ctx.currentTime);
    return wordGainNodeRef.current;
  }, []);

  const clearPlaybackTimers = useCallback(() => {
    if (playbackSafetyTimerRef.current !== null) {
      window.clearTimeout(playbackSafetyTimerRef.current);
      playbackSafetyTimerRef.current = null;
    }
    if (fallbackStallTimerRef.current !== null) {
      window.clearTimeout(fallbackStallTimerRef.current);
      fallbackStallTimerRef.current = null;
    }
  }, []);

  const stopAllWordPlayback = useCallback(() => {
    clearPlaybackTimers();

    if (activeBufferSourceRef.current) {
      try {
        activeBufferSourceRef.current.onended = null;
        activeBufferSourceRef.current.stop();
        activeBufferSourceRef.current.disconnect();
      } catch {}
      activeBufferSourceRef.current = null;
    }

    if (fallbackAudioRef.current) {
      try {
        fallbackAudioRef.current.onplaying = null;
        fallbackAudioRef.current.onended = null;
        fallbackAudioRef.current.onerror = null;
        fallbackAudioRef.current.pause();
      } catch {}
    }

    speechService.cancel();
  }, [clearPlaybackTimers]);

  // Persistent gesture/visibility self-healer for iOS/iPadOS Safari AudioContext interruptions
  useEffect(() => {
    const unlockOrHealAudio = () => {
      const ctx = createOrGetAudioCtx();
      if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') {
        ctx.resume().catch(() => {});
      }

      if (hasUnlockedOnceRef.current) return;
      hasUnlockedOnceRef.current = true;

      // Unlock soundEffects Web Audio context
      try {
        soundEffects.playTick();
      } catch {}

      // Pre-warm an UNROUTED HTMLAudioElement for Tier 2 fallback (never pass to createMediaElementSource)
      if (!fallbackAudioRef.current) {
        try {
          const blessedAudio = new Audio();
          blessedAudio.preload = 'auto';
          blessedAudio.src = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
          blessedAudio.volume = 0.01;
          blessedAudio.play().catch(() => {});
          fallbackAudioRef.current = blessedAudio;
        } catch {}
      }

      // Unlock Web Speech API on iOS Safari synchronously within the first user gesture
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          const silentUtterance = new SpeechSynthesisUtterance('');
          silentUtterance.volume = 0;
          window.speechSynthesis.speak(silentUtterance);
        } catch {}
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && audioCtxRef.current) {
        const state = audioCtxRef.current.state;
        if (state !== 'running' && state !== 'closed') {
          audioCtxRef.current.resume().catch(() => {});
        }
      }
    };

    window.addEventListener('pointerdown', unlockOrHealAudio, { passive: true });
    window.addEventListener('touchstart', unlockOrHealAudio, { passive: true });
    window.addEventListener('click', unlockOrHealAudio, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('pointerdown', unlockOrHealAudio);
      window.removeEventListener('touchstart', unlockOrHealAudio);
      window.removeEventListener('click', unlockOrHealAudio);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [createOrGetAudioCtx]);

  // Clean up any active playback on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      playbackSeqRef.current += 1;
      stopAllWordPlayback();
    };
  }, [stopAllWordPlayback]);

  // Sync soundEffects and townAudio synthesizers with global mute and volume state
  useEffect(() => {
    soundEffects.setMuted(isMuted);
    townAudio.setMuted(isMuted);
  }, [isMuted]);

  useEffect(() => {
    soundEffects.setVolume(volume);
    townAudio.setVolume(volume);
  }, [volume]);

  const fetchWordArrayBuffer = useCallback((audioUrl: string): Promise<ArrayBuffer | null> => {
    const cached = lruGet(arrayBufferCacheRef.current, audioUrl);
    if (cached) return Promise.resolve(cached);

    const existing = inFlightArrayBufRef.current.get(audioUrl);
    if (existing) return existing;

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = window.setTimeout(() => {
      try {
        controller?.abort();
      } catch {}
    }, PRELOAD_FETCH_TIMEOUT_MS);

    const promise = fetch(audioUrl, controller ? { signal: controller.signal } : undefined)
      .then((resp) => {
        if (!resp.ok) return null;
        return resp.arrayBuffer();
      })
      .then((buf) => {
        if (buf && buf.byteLength > 0) {
          lruSet(arrayBufferCacheRef.current, audioUrl, buf, MAX_CACHED_WORD_BUFFERS);
          return buf;
        }
        return null;
      })
      .catch(() => null)
      .finally(() => {
        window.clearTimeout(timeoutId);
        inFlightArrayBufRef.current.delete(audioUrl);
      });

    inFlightArrayBufRef.current.set(audioUrl, promise);
    return promise;
  }, []);

  const getOrDecodeAudioBuffer = useCallback(
    (audioUrl: string, ctx: globalThis.AudioContext): Promise<AudioBuffer | null> => {
      const cached = lruGet(audioBufferCacheRef.current, audioUrl);
      if (cached) return Promise.resolve(cached);

      const existingDecode = inFlightDecodeRef.current.get(audioUrl);
      if (existingDecode) return existingDecode;

      const decodePromise = (async () => {
        const raw = await fetchWordArrayBuffer(audioUrl);
        if (!raw || ctx.state === 'closed') return null;
        try {
          const decoded = await decodeAudioDataCompat(ctx, raw);
          lruSet(audioBufferCacheRef.current, audioUrl, decoded, MAX_CACHED_WORD_BUFFERS);
          return decoded;
        } catch {
          return null;
        }
      })().finally(() => {
        inFlightDecodeRef.current.delete(audioUrl);
      });

      inFlightDecodeRef.current.set(audioUrl, decodePromise);
      return decodePromise;
    },
    [fetchWordArrayBuffer]
  );

  const pumpPreloadQueue = useCallback(() => {
    while (activePreloadsRef.current < MAX_CONCURRENT_PRELOADS && preloadQueueRef.current.length > 0) {
      const nextUrl = preloadQueueRef.current.shift();
      if (!nextUrl) continue;
      if (
        audioBufferCacheRef.current.has(nextUrl) ||
        (arrayBufferCacheRef.current.has(nextUrl) && !audioCtxRef.current)
      ) {
        continue;
      }

      activePreloadsRef.current += 1;
      const ctx = audioCtxRef.current && audioCtxRef.current.state !== 'closed' ? audioCtxRef.current : null;
      const task = ctx ? getOrDecodeAudioBuffer(nextUrl, ctx) : fetchWordArrayBuffer(nextUrl);
      task.finally(() => {
        activePreloadsRef.current = Math.max(0, activePreloadsRef.current - 1);
        if (isMountedRef.current) {
          pumpPreloadQueue();
        }
      });
    }
  }, [fetchWordArrayBuffer, getOrDecodeAudioBuffer]);

  const preloadWordAudio = useCallback(
    (soundFiles: (string | undefined)[]) => {
      if (!soundFiles || soundFiles.length === 0) return;
      for (const rawFile of soundFiles) {
        if (!rawFile || !AUDIO_FILE_EXT_REGEX.test(rawFile.trim())) continue;
        const url = normalizeWordAudioUrl(rawFile);
        if (!url) continue;
        if (audioBufferCacheRef.current.has(url)) continue;
        if (preloadQueueRef.current.includes(url)) continue;
        if (inFlightDecodeRef.current.has(url)) continue;
        if (arrayBufferCacheRef.current.has(url) && !audioCtxRef.current) continue;
        preloadQueueRef.current.push(url);
      }
      pumpPreloadQueue();
    },
    [pumpPreloadQueue]
  );

  // Sound Synthesizers (Zero latency, built-in)
  const playPop = useCallback(() => {
    if (isMutedRef.current) return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    const vol = volumeRef.current;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const now = ctx.currentTime;
    osc.frequency.setValueAtTime(450, now);
    osc.frequency.exponentialRampToValueAtTime(900, now + 0.08);
    gain.gain.setValueAtTime(vol * 0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }, [getAudioCtx]);

  const playSuccess = useCallback(() => {
    if (isMutedRef.current) return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    const vol = volumeRef.current;
    const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const now = ctx.currentTime + idx * 0.08;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(vol * 0.4, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    });
  }, [getAudioCtx]);

  const playBuzzer = useCallback(() => {
    if (isMutedRef.current) return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    const vol = volumeRef.current;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.linearRampToValueAtTime(130, now + 0.25);
    gain.gain.setValueAtTime(vol * 0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }, [getAudioCtx]);

  const playTick = useCallback(() => {
    if (isMutedRef.current) return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    const vol = volumeRef.current;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1200, now);
    gain.gain.setValueAtTime(vol * 0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.03);
  }, [getAudioCtx]);

  const playFanfare = useCallback(() => {
    if (isMutedRef.current) return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    const vol = volumeRef.current;
    const melody = [
      { f: 523.25, d: 0.12 },
      { f: 659.25, d: 0.12 },
      { f: 783.99, d: 0.12 },
      { f: 1046.50, d: 0.35 }
    ];
    let offset = 0;
    melody.forEach(n => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const now = ctx.currentTime + offset;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.f, now);
      gain.gain.setValueAtTime(vol * 0.4, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.d);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + n.d);
      offset += n.d * 0.9;
    });
  }, [getAudioCtx]);

  const runSpeechFallback = useCallback((text: string, seq: number) => {
    if (isMutedRef.current || playbackSeqRef.current !== seq) return;
    setIsPlayingWord(true);
    speechService.speak(text, {
      volume: 1.0,
      onStart: () => {
        if (isMountedRef.current && playbackSeqRef.current === seq) {
          setIsPlayingWord(true);
        }
      },
      onEnd: () => {
        if (isMountedRef.current && playbackSeqRef.current === seq) {
          setIsPlayingWord(false);
        }
      },
    });
  }, []);

  const speakText = useCallback(
    (text: string) => {
      if (isMutedRef.current) return;
      const seq = ++playbackSeqRef.current;
      stopAllWordPlayback();
      runSpeechFallback(text, seq);
    },
    [stopAllWordPlayback, runSpeechFallback]
  );

  const playDecodedBuffer = useCallback(
    (
      ctx: globalThis.AudioContext,
      buffer: AudioBuffer,
      soundFile: string,
      seq: number
    ): boolean => {
      if (ctx.state !== 'running' || playbackSeqRef.current !== seq || isMutedRef.current) {
        return false;
      }
      try {
        const destination = ensureWordBoostBus(ctx, soundFile);
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(destination);
        activeBufferSourceRef.current = src;

        const finish = () => {
          if (playbackSafetyTimerRef.current !== null) {
            window.clearTimeout(playbackSafetyTimerRef.current);
            playbackSafetyTimerRef.current = null;
          }
          if (activeBufferSourceRef.current === src) {
            activeBufferSourceRef.current = null;
          }
          try {
            src.disconnect();
          } catch {}
          if (isMountedRef.current && playbackSeqRef.current === seq) {
            setIsPlayingWord(false);
          }
        };

        src.onended = finish;
        const safetyMs = Math.max(400, Math.ceil(buffer.duration * 1000) + 500);
        playbackSafetyTimerRef.current = window.setTimeout(finish, safetyMs);
        src.start(0);
        return true;
      } catch {
        return false;
      }
    },
    [ensureWordBoostBus]
  );

  const playUnroutedFallbackElement = useCallback(
    (audioUrl: string, fallbackText: string | undefined, seq: number): Promise<void> => {
      return new Promise((resolve) => {
        if (playbackSeqRef.current !== seq || isMutedRef.current) {
          resolve();
          return;
        }

        let settled = false;
        const triggerSpeechTier = () => {
          if (settled) return;
          settled = true;
          clearPlaybackTimers();
          if (fallbackAudioRef.current) {
            try {
              fallbackAudioRef.current.onplaying = null;
              fallbackAudioRef.current.onended = null;
              fallbackAudioRef.current.onerror = null;
              fallbackAudioRef.current.pause();
            } catch {}
          }
          if (playbackSeqRef.current !== seq || isMutedRef.current) {
            resolve();
            return;
          }
          if (fallbackText) {
            runSpeechFallback(fallbackText, seq);
          } else if (isMountedRef.current) {
            setIsPlayingWord(false);
          }
          resolve();
        };

        let audio = fallbackAudioRef.current;
        if (!audio) {
          audio = new Audio();
          audio.preload = 'auto';
          fallbackAudioRef.current = audio;
        }

        audio.onplaying = () => {
          if (fallbackStallTimerRef.current !== null) {
            window.clearTimeout(fallbackStallTimerRef.current);
            fallbackStallTimerRef.current = null;
          }
        };
        audio.onended = () => {
          if (settled) return;
          settled = true;
          clearPlaybackTimers();
          if (isMountedRef.current && playbackSeqRef.current === seq) {
            setIsPlayingWord(false);
          }
          resolve();
        };
        audio.onerror = triggerSpeechTier;

        // Stall watchdog: if unrouted <audio> hangs without playing within 1.5s, fall back to speechSynthesis
        fallbackStallTimerRef.current = window.setTimeout(triggerSpeechTier, FALLBACK_STALL_TIMEOUT_MS);

        try {
          audio.pause();
          // Intentionally NO crossOrigin for same-origin media and NEVER route through createMediaElementSource
          audio.src = audioUrl;
          audio.volume = 1.0;
          const playPromise = audio.play();
          if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(triggerSpeechTier);
          }
        } catch {
          triggerSpeechTier();
        }
      });
    },
    [clearPlaybackTimers, runSpeechFallback]
  );

  const playWordAudio = useCallback(
    async (soundFile?: string, fallbackText?: string): Promise<void> => {
      if (isMutedRef.current) return;

      const seq = ++playbackSeqRef.current;
      stopAllWordPlayback();

      const trimmedFile = soundFile?.trim() || '';
      const isAudioFile = trimmedFile.length > 0 && AUDIO_FILE_EXT_REGEX.test(trimmedFile);

      if (isAudioFile) {
        setIsPlayingWord(true);
        const audioUrl = normalizeWordAudioUrl(trimmedFile);

        // Tier 1 Fast Path: 0ms synchronous playback when decoded AudioBuffer is cached & ctx is running
        const cachedBuffer = lruGet(audioBufferCacheRef.current, audioUrl);
        const syncCtx = audioCtxRef.current;
        if (cachedBuffer && syncCtx && syncCtx.state === 'running') {
          if (playDecodedBuffer(syncCtx, cachedBuffer, trimmedFile, seq)) {
            return;
          }
        }

        // Tier 1 Async Path: Ensure AudioContext is running, then fetch/decode (shared in-flight cache!)
        const ctx = await ensureRunningAudioContext(CONTEXT_RESUME_TIMEOUT_MS);
        if (playbackSeqRef.current !== seq || isMutedRef.current) return;

        let timedOut = false;
        if (ctx) {
          const TIMEOUT_SENTINEL = Symbol('timeout');
          const bufferOrSentinel = await raceTimeout<AudioBuffer | null | typeof TIMEOUT_SENTINEL>(
            getOrDecodeAudioBuffer(audioUrl, ctx),
            INTERACTIVE_BUFFER_TIMEOUT_MS,
            TIMEOUT_SENTINEL
          );
          if (playbackSeqRef.current !== seq || isMutedRef.current) return;

          if (bufferOrSentinel === TIMEOUT_SENTINEL) {
            // Do NOT abort the shared cached download — let it finish warming cache for instant Repeat!
            timedOut = true;
          } else if (bufferOrSentinel && playDecodedBuffer(ctx, bufferOrSentinel, trimmedFile, seq)) {
            return;
          }
        }

        // Tier 2: Clean unrouted <audio> fallback only when Web Audio context/decode failed (not on network timeout)
        if (!timedOut) {
          await playUnroutedFallbackElement(audioUrl, fallbackText, seq);
          return;
        }

        // Tier 3: Instant on-device speechSynthesis fallback after interactive timeout
        if (fallbackText) {
          runSpeechFallback(fallbackText, seq);
        } else if (isMountedRef.current && playbackSeqRef.current === seq) {
          setIsPlayingWord(false);
        }
        return;
      }

      if (fallbackText || trimmedFile) {
        runSpeechFallback(fallbackText || trimmedFile, seq);
      } else {
        setIsPlayingWord(false);
      }
    },
    [
      stopAllWordPlayback,
      ensureRunningAudioContext,
      getOrDecodeAudioBuffer,
      playDecodedBuffer,
      playUnroutedFallbackElement,
      runSpeechFallback,
    ]
  );

  const toggleMute = useCallback(() => {
    setIsMuted(prev => {
      const next = !prev;
      isMutedRef.current = next;
      if (next) {
        playbackSeqRef.current += 1;
        stopAllWordPlayback();
        setIsPlayingWord(false);
      }
      return next;
    });
  }, [stopAllWordPlayback]);

  const setMuted = useCallback(
    (muted: boolean) => {
      isMutedRef.current = muted;
      soundEffects.setMuted(muted);
      townAudio.setMuted(muted);
      if (muted) {
        playbackSeqRef.current += 1;
        stopAllWordPlayback();
        setIsPlayingWord(false);
      }
      setIsMuted(muted);
    },
    [stopAllWordPlayback]
  );

  const contextValue = useMemo<AudioContextType>(() => ({
    isMuted,
    setMuted,
    toggleMute,
    volume,
    setVolume,
    isQuietClassroomMode,
    setQuietClassroomMode,
    playPop,
    playSuccess,
    playBuzzer,
    playFanfare,
    playTick,
    playWordAudio,
    preloadWordAudio,
    speakText,
    isPlayingWord
  }), [
    isMuted,
    setMuted,
    toggleMute,
    volume,
    isQuietClassroomMode,
    setQuietClassroomMode,
    playPop,
    playSuccess,
    playBuzzer,
    playFanfare,
    playTick,
    playWordAudio,
    preloadWordAudio,
    speakText,
    isPlayingWord
  ]);

  return (
    <AudioContext.Provider value={contextValue}>
      {children}
    </AudioContext.Provider>
  );
};

export const useAudio = () => {
  const context = useContext(AudioContext);
  if (!context) throw new Error('useAudio must be used within an AudioProvider');
  return context;
};
