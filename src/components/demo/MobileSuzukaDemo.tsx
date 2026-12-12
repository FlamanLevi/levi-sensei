import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  Camera,
  CloudRain,
  Flame,
  Gauge,
  RotateCcw,
  Sun,
  Trophy,
  Volume2,
  Wrench,
} from 'lucide-react';
import { useVocabulary } from '@/context/VocabularyContext';
import { useClassroom } from '@/context/ClassroomContext';
import { useAudio } from '@/context/AudioContext';
import { useLanguage } from '@/context/LanguageContext';
import { soundEffects } from '@/services/soundEffects';
import { resolveCardImage } from '@/utils/cardUtils';
import type { VocabularyItem } from '@data/types';
import {
  Suzuka3DStage,
  type CameraViewMode,
  type RacerState,
  type RacerTelemetry,
} from '@/games/suzuka_grand_prix/Suzuka3DStage';
import { KART_THEMES, type KartThemeId } from '@/games/suzuka_grand_prix/kartPresets';
import type {
  SuzukaPrecipitationId,
  SuzukaTimeOfDayId,
  SuzukaTrackThemeId,
} from '@/games/suzuka_grand_prix/trackThemes';

interface MobileSuzukaDemoProps {
  onExit: () => void;
}

interface QuizQuestion {
  target: VocabularyItem;
  imageUrl: string | null;
  choices: VocabularyItem[];
}

const BOT_PRESETS: { id: string; name: string; number: number; theme: KartThemeId; baseSpeed: number }[] = [
  { id: 'bot_1', name: 'Haruto', number: 7, theme: 'CYBER_NEON', baseSpeed: 174 },
  { id: 'bot_2', name: 'Sakura', number: 12, theme: 'SAKURA_BREEZE', baseSpeed: 168 },
  { id: 'bot_3', name: 'Kaito', number: 23, theme: 'THUNDER_BEE', baseSpeed: 162 },
  { id: 'bot_4', name: 'Yui', number: 31, theme: 'FOREST_MACH', baseSpeed: 156 },
  { id: 'bot_5', name: 'Ren', number: 44, theme: 'MIDNIGHT_PHANTOM', baseSpeed: 150 },
];

const CAMERA_CYCLE: { id: CameraViewMode; labelEn: string; labelJa: string }[] = [
  { id: 'COCKPIT', labelEn: 'Chase', labelJa: 'チェイス' },
  { id: 'DIRECTOR', labelEn: 'TV Cam', labelJa: '中継' },
  { id: 'BATTLE', labelEn: 'Battle', labelJa: 'バトル' },
  { id: 'ORBIT', labelEn: 'Orbit', labelJa: '旋回' },
];

const ATMOSPHERE_CYCLE: {
  id: string;
  label: string;
  theme: SuzukaTrackThemeId;
  time: SuzukaTimeOfDayId;
  rain: SuzukaPrecipitationId;
}[] = [
  { id: 'lemans', label: '24h Le Mans', theme: 'TEMPERATE', time: 'LE_MANS_CYCLE', rain: 'NONE' },
  { id: 'sunset', label: 'Sunset', theme: 'TEMPERATE', time: 'SUNSET', rain: 'NONE' },
  { id: 'night_rain', label: 'Night Rain', theme: 'TEMPERATE', time: 'NIGHT', rain: 'LIGHT_RAIN' },
  { id: 'desert', label: 'Desert', theme: 'DESERT', time: 'NOON', rain: 'NONE' },
  { id: 'snow', label: 'Snow GP', theme: 'SNOW', time: 'SUNRISE', rain: 'LIGHT_SNOW' },
];

const SHAPES = [
  { icon: '▲', bg: 'bg-rose-600 active:bg-rose-700 border-rose-400/50' },
  { icon: '◆', bg: 'bg-blue-600 active:bg-blue-700 border-blue-400/50' },
  { icon: '●', bg: 'bg-amber-500 active:bg-amber-600 border-amber-300/50 text-slate-950' },
  { icon: '■', bg: 'bg-emerald-600 active:bg-emerald-700 border-emerald-400/50' },
] as const;

function buildInitialRacers(): RacerState[] {
  const playerTheme = KART_THEMES.RED_COMET;
  const player: RacerState = {
    id: 'demo_player',
    name: 'YOU',
    number: 1,
    gridSlot: 0,
    colorHex: playerTheme.colorHex,
    stripeHex: playerTheme.stripeHex,
    rimHex: playerTheme.rimHex,
    suitHex: playerTheme.suitHex,
    helmetHex: playerTheme.helmetHex,
    visorHex: playerTheme.visorHex,
    speedKmh: 155,
    targetSpeedKmh: 165,
    streak: 0,
    isFinished: false,
    inPitStop: false,
    laneOffset: -2.5,
    isBoosting: false,
  };

  const bots: RacerState[] = BOT_PRESETS.map((b, idx) => {
    const preset = KART_THEMES[b.theme] || KART_THEMES.CYBER_NEON;
    return {
      id: b.id,
      name: b.name,
      number: b.number,
      gridSlot: idx + 1,
      colorHex: preset.colorHex,
      stripeHex: preset.stripeHex,
      rimHex: preset.rimHex,
      suitHex: preset.suitHex,
      helmetHex: preset.helmetHex,
      visorHex: preset.visorHex,
      speedKmh: b.baseSpeed - 12,
      targetSpeedKmh: b.baseSpeed,
      streak: 0,
      isFinished: false,
      inPitStop: false,
      laneOffset: [-2.5, 0, 2.5][(idx + 1) % 3],
      isBoosting: false,
    };
  });

  return [player, ...bots];
}

export const MobileSuzukaDemo: React.FC<MobileSuzukaDemoProps> = ({ onExit }) => {
  const { activeGrade } = useClassroom();
  const { gradeWords, allWords } = useVocabulary();
  const { playWordAudio } = useAudio();
  const { t, language } = useLanguage();

  const pool = useMemo(() => {
    const base = gradeWords.length >= 12 ? gradeWords : allWords;
    return base.filter((w) => w.english && resolveCardImage(w, 'picture_only', activeGrade));
  }, [gradeWords, allWords, activeGrade]);

  const [racers, setRacers] = useState<RacerState[]>(() => buildInitialRacers());
  const [telemetry, setTelemetry] = useState<RacerTelemetry[]>([]);
  const [cameraIdx, setCameraIdx] = useState(0);
  const [atmoIdx, setAtmoIdx] = useState(0);
  const [streak, setStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [pitLockUntil, setPitLockUntil] = useState<number>(0);
  const [pitSecondsLeft, setPitSecondsLeft] = useState<number>(0);
  const [flashState, setFlashState] = useState<'CORRECT' | 'WRONG' | null>(null);
  const [finished, setFinished] = useState(false);
  const [raceKey, setRaceKey] = useState(0);

  const boostTimeoutRef = useRef<number | null>(null);
  const recentIdsRef = useRef<string[]>([]);

  const makeQuestion = useCallback((): QuizQuestion | null => {
    if (pool.length < 4) return null;
    const candidates = pool.filter((w) => !recentIdsRef.current.includes(w.id));
    const source = candidates.length > 0 ? candidates : pool;
    const target = source[Math.floor(Math.random() * source.length)];
    recentIdsRef.current = [...recentIdsRef.current.slice(-8), target.id];

    const distractors: VocabularyItem[] = [];
    const seen = new Set<string>([target.english.toLowerCase()]);
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    for (const item of shuffled) {
      if (distractors.length >= 3) break;
      const key = item.english.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        distractors.push(item);
      }
    }
    const choices = [target, ...distractors].sort(() => Math.random() - 0.5);
    return {
      target,
      imageUrl: resolveCardImage(target, 'picture_only', activeGrade),
      choices,
    };
  }, [pool, activeGrade]);

  const [question, setQuestion] = useState<QuizQuestion | null>(null);

  useEffect(() => {
    if (!question && pool.length >= 4) {
      setQuestion(makeQuestion());
    }
  }, [pool, question, makeQuestion]);

  // Bot speed fluctuation + player natural speed decay (pure local simulation)
  useEffect(() => {
    if (finished) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      const locked = now < pitLockUntil;
      setRacers((prev) =>
        prev.map((r) => {
          if (r.id === 'demo_player') {
            if (locked) {
              return { ...r, targetSpeedKmh: 72, inPitStop: true, isBoosting: false };
            }
            const decel = r.isBoosting ? r.targetSpeedKmh : Math.max(158, r.targetSpeedKmh - 2.2);
            return { ...r, targetSpeedKmh: decel, inPitStop: false };
          }
          const preset = BOT_PRESETS.find((b) => b.id === r.id);
          const base = preset?.baseSpeed ?? 162;
          const jitter = (Math.random() - 0.48) * 18;
          const nextTarget = Math.max(142, Math.min(206, base + jitter));
          return { ...r, targetSpeedKmh: nextTarget, isBoosting: nextTarget > 192 };
        })
      );
    }, 850);
    return () => window.clearInterval(id);
  }, [finished, pitLockUntil]);

  // Pit stop lockout countdown ticker
  useEffect(() => {
    if (pitLockUntil <= Date.now()) {
      setPitSecondsLeft(0);
      return;
    }
    const tick = window.setInterval(() => {
      const rem = Math.max(0, pitLockUntil - Date.now());
      setPitSecondsLeft(Math.ceil(rem / 100) / 10);
      if (rem <= 0) {
        window.clearInterval(tick);
      }
    }, 100);
    return () => window.clearInterval(tick);
  }, [pitLockUntil]);

  // Cleanup boost timeout on unmount
  useEffect(() => {
    return () => {
      if (boostTimeoutRef.current) window.clearTimeout(boostTimeoutRef.current);
    };
  }, []);

  const handleTelemetry = useCallback((items: RacerTelemetry[]) => {
    setTelemetry(items);
    const me = items.find((tItem) => tItem.id === 'demo_player');
    if (me && me.progress >= 1 && !finished) {
      setFinished(true);
      soundEffects.playFanfare();
      confetti({ particleCount: 70, spread: 70, origin: { y: 0.55 } });
    }
  }, [finished]);

  const sortedStandings = useMemo(() => {
    return [...telemetry].sort((a, b) => b.distanceMeters - a.distanceMeters);
  }, [telemetry]);

  const playerTelemetry = telemetry.find((item) => item.id === 'demo_player');
  const playerRank = Math.max(1, sortedStandings.findIndex((item) => item.id === 'demo_player') + 1);

  const handleAnswer = (choice: VocabularyItem) => {
    if (!question || finished) return;
    if (Date.now() < pitLockUntil) return;

    if (choice.id === question.target.id) {
      soundEffects.playCorrect();
      playWordAudio(question.target.sound_file || question.target.primary_audio, question.target.english);
      const nextStreak = streak + 1;
      setStreak(nextStreak);
      setCorrectCount((c) => c + 1);
      setFlashState('CORRECT');

      const boostSpeed = Math.min(268, 218 + nextStreak * 8);
      setRacers((prev) =>
        prev.map((r) =>
          r.id === 'demo_player'
            ? { ...r, targetSpeedKmh: boostSpeed, streak: nextStreak, isBoosting: true, inPitStop: false }
            : r
        )
      );

      if (boostTimeoutRef.current) window.clearTimeout(boostTimeoutRef.current);
      boostTimeoutRef.current = window.setTimeout(() => {
        setRacers((prev) =>
          prev.map((r) => (r.id === 'demo_player' ? { ...r, isBoosting: false } : r))
        );
      }, 2100);

      window.setTimeout(() => {
        setFlashState(null);
        setQuestion(makeQuestion());
      }, 280);
    } else {
      // 2.5s Pit Stop anti-spam lockout (core quiz integrity invariant)
      soundEffects.playIncorrect();
      setStreak(0);
      setFlashState('WRONG');
      const lockUntil = Date.now() + 2500;
      setPitLockUntil(lockUntil);
      setPitSecondsLeft(2.5);
      setRacers((prev) =>
        prev.map((r) =>
          r.id === 'demo_player'
            ? { ...r, targetSpeedKmh: 72, streak: 0, inPitStop: true, isBoosting: false }
            : r
        )
      );
      window.setTimeout(() => setFlashState(null), 500);
    }
  };

  const handleRestart = () => {
    setFinished(false);
    setStreak(0);
    setCorrectCount(0);
    setPitLockUntil(0);
    setPitSecondsLeft(0);
    setRacers(buildInitialRacers());
    setTelemetry([]);
    setRaceKey((k) => k + 1);
    setQuestion(makeQuestion());
  };

  const activeCamera = CAMERA_CYCLE[cameraIdx];
  const activeAtmo = ATMOSPHERE_CYCLE[atmoIdx];
  const isPitLocked = pitSecondsLeft > 0;

  return (
    <div className="fixed inset-0 z-50 w-screen h-[100dvh] bg-slate-950 text-white flex flex-col overflow-hidden select-none">
      {/* Compact Zero-Shift Top Bar */}
      <header className="h-12 px-2.5 bg-slate-900/95 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0 z-20">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={onExit}
            className="h-8 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-black flex items-center gap-1 shrink-0 cursor-pointer active:scale-95"
          >
            <ArrowLeft size={14} />
            <span>{t('Demos', '戻る')}</span>
          </button>
          <span className="text-xs sm:text-sm font-black truncate">
            🏎️ {t('Suzuka', '鈴鹿GP')}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
          <button
            type="button"
            onClick={() => setCameraIdx((i) => (i + 1) % CAMERA_CYCLE.length)}
            className="h-8 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-black flex items-center gap-1 cursor-pointer active:scale-95 whitespace-nowrap"
          >
            <Camera size={12} className="text-sky-400" />
            <span>{t(activeCamera.labelEn, activeCamera.labelJa)}</span>
          </button>
          <button
            type="button"
            onClick={() => setAtmoIdx((i) => (i + 1) % ATMOSPHERE_CYCLE.length)}
            className="h-8 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-black flex items-center gap-1 cursor-pointer active:scale-95 whitespace-nowrap"
          >
            {activeAtmo.rain !== 'NONE' ? (
              <CloudRain size={12} className="text-cyan-300" />
            ) : (
              <Sun size={12} className="text-amber-400" />
            )}
            <span>{activeAtmo.label}</span>
          </button>
        </div>
      </header>

      {/* Main Split: Stacked in Portrait, Side-by-Side in Landscape (md+) */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
        {/* Live 3D Suzuka Circuit Viewport */}
        <div className="relative h-[46%] md:h-full md:flex-[1.3] min-h-0 bg-slate-950 overflow-hidden">
          <Suzuka3DStage
            key={raceKey}
            mode={activeCamera.id === 'COCKPIT' ? 'STUDENT_COCKPIT' : 'BROADCAST'}
            cameraMode={activeCamera.id}
            activeRacerId="demo_player"
            racers={racers}
            lightsCount={6}
            trackTheme={activeAtmo.theme}
            timeOfDay={activeAtmo.time}
            precipitation={activeAtmo.rain}
            targetLaps={2}
            performanceProfile="MOBILE"
            onTelemetryUpdate={handleTelemetry}
            hideSectorBadge
            language={language}
          />

          {/* Compact Telemetry Overlay Pills */}
          <div className="absolute top-2.5 left-2.5 right-2.5 pointer-events-none flex items-center justify-between gap-2 z-10">
            <div className="flex items-center gap-1.5">
              <div className="px-2.5 py-1 rounded-xl bg-slate-950/80 backdrop-blur border border-white/15 text-xs font-black tabular-nums flex items-center gap-1.5">
                <span className="text-amber-400">P{playerRank}</span>
                <span className="text-slate-400">/6</span>
                <span className="text-slate-600">|</span>
                <span className="text-sky-300">
                  {t('Lap', '周')} {Math.min(2, playerTelemetry?.lap ?? 1)}/2
                </span>
              </div>
              {streak >= 2 && (
                <div className="px-2 py-1 rounded-xl bg-amber-500 text-slate-950 text-xs font-black flex items-center gap-1 shadow-lg animate-pulse">
                  <Flame size={12} />
                  <span>{streak}×</span>
                </div>
              )}
            </div>

            <div className="px-2.5 py-1 rounded-xl bg-slate-950/80 backdrop-blur border border-white/15 text-xs font-mono font-black tabular-nums flex items-center gap-1">
              <Gauge size={13} className="text-emerald-400" />
              <span>{Math.round(playerTelemetry?.speedKmh ?? 155)}</span>
              <span className="text-[10px] text-slate-400">km/h</span>
            </div>
          </div>

          {/* Progress Strip */}
          <div className="absolute bottom-0 inset-x-0 h-1.5 bg-slate-900/80 z-10">
            <div
              className="h-full bg-gradient-to-r from-rose-500 via-amber-400 to-emerald-400 transition-all duration-200"
              style={{ width: `${Math.min(100, Math.round((playerTelemetry?.progress ?? 0) * 100))}%` }}
            />
          </div>
        </div>

        {/* Bottom / Right Answer Boost Deck */}
        <div className="h-[54%] md:h-full md:w-[390px] lg:w-[430px] bg-slate-900 border-t md:border-t-0 md:border-l border-slate-800 p-3 flex flex-col gap-2.5 min-h-0 overflow-hidden shrink-0">
          {finished ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 p-2">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-amber-400 to-yellow-500 text-slate-950 flex items-center justify-center shadow-xl">
                <Trophy size={30} />
              </div>
              <div>
                <p className="text-xs font-black uppercase tracking-widest text-amber-400">
                  {t('Checkered Flag!', 'フィニッシュ！')}
                </p>
                <h2 className="text-2xl font-black mt-0.5">
                  {t(`Finished P${playerRank} of 6`, `6台中 ${playerRank}位 フィニッシュ！`)}
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  {t(`${correctCount} turbo boosts answered`, `${correctCount}問のブーストに正解`)}
                </p>
              </div>
              <button
                type="button"
                onClick={handleRestart}
                className="w-full max-w-xs py-3 rounded-2xl bg-gradient-to-r from-rose-600 to-amber-500 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer active:scale-95"
              >
                <RotateCcw size={16} />
                <span>{t('Race Again', 'もう1レース！')}</span>
              </button>
            </div>
          ) : question ? (
            <>
              {/* Prompt Card (Picture + Audio) */}
              <div
                className={`flex items-center gap-3 p-2.5 rounded-2xl border-2 transition-colors shrink-0 ${
                  flashState === 'CORRECT'
                    ? 'bg-emerald-950/60 border-emerald-400'
                    : flashState === 'WRONG'
                    ? 'bg-rose-950/60 border-rose-500'
                    : 'bg-slate-950/80 border-slate-800'
                }`}
              >
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0 overflow-hidden shadow-md">
                  {question.imageUrl ? (
                    <img
                      key={`img-${question.target.id}`}
                      src={question.imageUrl}
                      alt={question.target.ja_kanji || question.target.ja_hiragana}
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                        const fallback = e.currentTarget.nextElementSibling as HTMLElement | null;
                        if (fallback) fallback.style.display = 'flex';
                      }}
                      className="w-full h-full object-contain"
                    />
                  ) : null}
                  <div
                    key={`fb-${question.target.id}`}
                    style={{ display: question.imageUrl ? 'none' : 'flex' }}
                    className="w-full h-full items-center justify-center text-center px-1 text-xs font-black text-indigo-700 leading-tight"
                  >
                    {question.target.ja_kanji || question.target.ja_hiragana}
                  </div>
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-amber-400">
                      {t('Answer fast to Turbo Boost!', '正解でターボ加速！')}
                    </span>
                    <span className="text-[11px] font-black text-slate-400 tabular-nums">
                      ✓ {correctCount}
                    </span>
                  </div>
                  <p className="text-sm font-black text-white truncate">
                    {question.target.ja_kanji || question.target.ja_hiragana}
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      playWordAudio(
                        question.target.sound_file || question.target.primary_audio,
                        question.target.english
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 text-xs font-black cursor-pointer active:scale-95"
                  >
                    <Volume2 size={13} />
                    <span>{t('Hear Audio', '音声をきく')}</span>
                  </button>
                </div>
              </div>

              {/* 2×2 Thumb-Friendly Choice Buttons or Pit Stop Lockout */}
              <div className="relative flex-1 min-h-0 grid grid-cols-2 grid-rows-2 gap-2">
                {question.choices.map((choice, idx) => {
                  const shape = SHAPES[idx % 4];
                  return (
                    <button
                      key={choice.id}
                      type="button"
                      disabled={isPitLocked}
                      onClick={() => handleAnswer(choice)}
                      className={`relative rounded-2xl border-2 p-2.5 font-black text-sm sm:text-base flex items-center justify-center text-center shadow-lg transition-transform active:scale-95 cursor-pointer disabled:opacity-45 ${shape.bg}`}
                    >
                      <span className="absolute top-1.5 left-2 text-[11px] opacity-80 leading-none">
                        {shape.icon}
                      </span>
                      <span className="px-2 leading-tight line-clamp-2">{choice.english}</span>
                    </button>
                  );
                })}

                {isPitLocked && (
                  <div className="absolute inset-0 rounded-2xl bg-slate-950/88 backdrop-blur-xs border-2 border-amber-400 flex flex-col items-center justify-center gap-1.5 text-center p-3 z-10">
                    <div className="w-10 h-10 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center animate-bounce">
                      <Wrench size={20} />
                    </div>
                    <p className="text-sm font-black text-amber-300">
                      {t('PIT STOP PENALTY!', 'ピットストップ！')}
                    </p>
                    <p className="text-xs font-mono font-bold text-slate-200">
                      {pitSecondsLeft.toFixed(1)}s — {t('Anti-spam lockout', '連打防止ペナルティ')}
                    </p>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
              {t('Loading curriculum cards...', '教材カードを読み込み中...')}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
