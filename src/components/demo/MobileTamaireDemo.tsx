import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Flame,
  LayoutGrid,
  RotateCcw,
  Sparkles,
  Timer,
  Trophy,
  Volume2,
} from 'lucide-react';
import { useVocabulary } from '@/context/VocabularyContext';
import { useClassroom } from '@/context/ClassroomContext';
import { useAudio } from '@/context/AudioContext';
import { useLanguage } from '@/context/LanguageContext';
import { soundEffects } from '@/services/soundEffects';
import { resolveCardImage } from '@/utils/cardUtils';
import type { VocabularyItem } from '@data/types';
import {
  Tamaire3DStage,
  type TamaireStudentRosterItem,
  type VolleyballAnswerEvent,
} from '@/games/quiz/host/Tamaire3DStage';

interface MobileTamaireDemoProps {
  onExit: () => void;
  onOpenSwitcher?: () => void;
}

interface QuizQuestion {
  target: VocabularyItem;
  imageUrl: string | null;
  choices: VocabularyItem[];
}

const DEMO_ROSTER: TamaireStudentRosterItem[] = [
  { id: 'demo_player', nickname: 'YOU', team: 'red' },
  { id: 'red_2', nickname: 'Haruto', team: 'red' },
  { id: 'red_3', nickname: 'Yui', team: 'red' },
  { id: 'red_4', nickname: 'Sota', team: 'red' },
  { id: 'red_5', nickname: 'Hina', team: 'red' },
  { id: 'red_6', nickname: 'Ren', team: 'red' },
  { id: 'white_1', nickname: 'Mei', team: 'white' },
  { id: 'white_2', nickname: 'Kaito', team: 'white' },
  { id: 'white_3', nickname: 'Sakura', team: 'white' },
  { id: 'white_4', nickname: 'Riku', team: 'white' },
  { id: 'white_5', nickname: 'Aoi', team: 'white' },
  { id: 'white_6', nickname: 'Mio', team: 'white' },
];

const SHAPES = [
  { icon: '▲', bg: 'bg-rose-600 active:bg-rose-700 border-rose-400/50' },
  { icon: '◆', bg: 'bg-blue-600 active:bg-blue-700 border-blue-400/50' },
  { icon: '●', bg: 'bg-amber-500 active:bg-amber-600 border-amber-300/50 text-slate-950' },
  { icon: '■', bg: 'bg-emerald-600 active:bg-emerald-700 border-emerald-400/50' },
] as const;

type ViewPreset = 'THIRD_PERSON' | 'FIRST_PERSON' | 'DIRECTOR';

const ROUND_SECONDS = 40;

export const MobileTamaireDemo: React.FC<MobileTamaireDemoProps> = ({
  onExit,
  onOpenSwitcher,
}) => {
  const { activeGrade } = useClassroom();
  const { gradeWords, allWords } = useVocabulary();
  const { playWordAudio } = useAudio();
  const { t } = useLanguage();

  const pool = useMemo(() => {
    const base = gradeWords.length >= 12 ? gradeWords : allWords;
    return base.filter((w) => w.english && resolveCardImage(w, 'picture_only', activeGrade));
  }, [gradeWords, allWords, activeGrade]);

  const [redScore, setRedScore] = useState(0);
  const [whiteScore, setWhiteScore] = useState(0);
  const [timeRemaining, setTimeRemaining] = useState(ROUND_SECONDS);
  const [matchEnded, setMatchEnded] = useState(false);
  const [viewPreset, setViewPreset] = useState<ViewPreset>('THIRD_PERSON');
  const [streak, setStreak] = useState(0);
  const [answerEvents, setAnswerEvents] = useState<VolleyballAnswerEvent[]>([]);
  const [flashState, setFlashState] = useState<'CORRECT' | 'WRONG' | null>(null);
  const [stageKey, setStageKey] = useState(0);

  const eventIdRef = useRef(1);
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

  // Countdown timer
  useEffect(() => {
    if (matchEnded) return;
    const timer = window.setInterval(() => {
      setTimeRemaining((prev) => {
        if (prev <= 1) {
          setMatchEnded(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [matchEnded]);

  // Ambient bot throws so both teams stay lively in the 3D arena
  useEffect(() => {
    if (matchEnded) return;
    const botTimer = window.setInterval(() => {
      const bots = DEMO_ROSTER.filter((p) => p.id !== 'demo_player');
      const actor = bots[Math.floor(Math.random() * bots.length)];
      const isMiss = Math.random() < 0.22;
      const id = eventIdRef.current++;
      const evt: VolleyballAnswerEvent = {
        id,
        playerId: actor.id,
        playerName: actor.nickname,
        team: actor.team,
        timestamp: Date.now(),
        isMiss,
        stepAction: isMiss ? 'RIM_DOINK' : 'SWISH',
      };
      setAnswerEvents((prev) => [...prev.slice(-18), evt]);
      if (!isMiss) {
        if (actor.team === 'red') setRedScore((s) => s + 1);
        else setWhiteScore((s) => s + 1);
      }
    }, 1150);
    return () => window.clearInterval(botTimer);
  }, [matchEnded]);

  const isGoldenNext = streak >= 2;

  const handleAnswer = (choice: VocabularyItem) => {
    if (!question || matchEnded) return;
    const id = eventIdRef.current++;
    if (choice.id === question.target.id) {
      soundEffects.playCorrect();
      playWordAudio(question.target.sound_file || question.target.primary_audio, question.target.english);
      const golden = isGoldenNext;
      const pts = golden ? 2 : 1;
      setStreak((s) => s + 1);
      setRedScore((s) => s + pts);
      setFlashState('CORRECT');
      const evt: VolleyballAnswerEvent = {
        id,
        playerId: 'demo_player',
        playerName: 'YOU',
        team: 'red',
        timestamp: Date.now(),
        isGoldenDouble: golden,
        stepAction: golden ? 'GOLDEN_SWISH' : 'SWISH',
      };
      setAnswerEvents((prev) => [...prev.slice(-18), evt]);
      window.setTimeout(() => {
        setFlashState(null);
        setQuestion(makeQuestion());
      }, 260);
    } else {
      soundEffects.playIncorrect();
      setStreak(0);
      setFlashState('WRONG');
      const evt: VolleyballAnswerEvent = {
        id,
        playerId: 'demo_player',
        playerName: 'YOU',
        team: 'red',
        timestamp: Date.now(),
        isMiss: true,
        stepAction: 'RIM_DOINK',
      };
      setAnswerEvents((prev) => [...prev.slice(-18), evt]);
      window.setTimeout(() => setFlashState(null), 420);
    }
  };

  const handleTriggerCeremony = () => {
    if (redScore < 5) setRedScore(12);
    if (whiteScore < 5) setWhiteScore(10);
    setTimeRemaining(0);
    setMatchEnded(true);
  };

  const handleRestart = () => {
    setRedScore(0);
    setWhiteScore(0);
    setTimeRemaining(ROUND_SECONDS);
    setMatchEnded(false);
    setStreak(0);
    setAnswerEvents([]);
    setStageKey((k) => k + 1);
    setQuestion(makeQuestion());
  };

  const cycleView = () => {
    setViewPreset((v) =>
      v === 'THIRD_PERSON' ? 'FIRST_PERSON' : v === 'FIRST_PERSON' ? 'DIRECTOR' : 'THIRD_PERSON'
    );
  };

  const winner: 'team_red' | 'team_white' | 'draw' | null = matchEnded
    ? redScore > whiteScore
      ? 'team_red'
      : whiteScore > redScore
      ? 'team_white'
      : 'draw'
    : null;

  return (
    <div className="fixed inset-0 z-50 w-screen h-[100dvh] bg-slate-950 text-white flex flex-col overflow-hidden select-none">
      {/* Compact Zero-Shift Header */}
      <header className="min-h-12 py-1.5 demo-safe-header bg-slate-900/95 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0 z-20">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onExit}
            className="h-8 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-black flex items-center gap-1 shrink-0 cursor-pointer active:scale-95 whitespace-nowrap"
          >
            <ArrowLeft size={14} />
            <span>{t('Demos', '戻る')}</span>
          </button>
          {onOpenSwitcher && (
            <button
              type="button"
              onClick={onOpenSwitcher}
              aria-label={t('Switch Demo', 'デモ切替')}
              className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-indigo-600 text-slate-200 flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
            >
              <LayoutGrid size={14} />
            </button>
          )}
          <span className="text-xs sm:text-sm font-black truncate">
            🏮 {t('Tamaire', '玉入れ')}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
          <button
            type="button"
            onClick={cycleView}
            className="h-8 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-black flex items-center gap-1 cursor-pointer active:scale-95 whitespace-nowrap"
          >
            <Camera size={12} className="text-sky-400" />
            <span>
              {viewPreset === 'THIRD_PERSON'
                ? t('3rd POV', '後方視点')
                : viewPreset === 'FIRST_PERSON'
                ? t('1st POV', '一人称')
                : t('TV Cam', '中継')}
            </span>
          </button>
          {!matchEnded && (
            <button
              type="button"
              onClick={handleTriggerCeremony}
              className="h-8 px-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-black flex items-center gap-1 cursor-pointer active:scale-95 whitespace-nowrap"
              title={t('Jump straight to Japanese Counting Ceremony', '玉かぞえ演出をすぐに見る')}
            >
              <Sparkles size={12} />
              <span>{t('Count!', '玉かぞえ')}</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Split: Portrait Stack -> Landscape Side-by-Side */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
        {/* 3D Schoolyard Stage */}
        <div
          className={`relative bg-sky-900 overflow-hidden transition-all ${
            matchEnded ? 'flex-1 h-full' : 'h-[47%] md:h-full md:flex-[1.3]'
          }`}
        >
          <Tamaire3DStage
            key={stageKey}
            redScore={redScore}
            whiteScore={whiteScore}
            matchEnded={matchEnded}
            winner={winner}
            studentRoster={DEMO_ROSTER}
            cameraMode={viewPreset === 'DIRECTOR' ? 'DIRECTOR' : 'STUDENT_CHASE'}
            studentViewPerspective={viewPreset === 'FIRST_PERSON' ? 'FIRST_PERSON' : 'THIRD_PERSON'}
            focusPlayer={{ id: 'demo_player', nickname: 'YOU', team: 'red' }}
            timeRemainingSeconds={timeRemaining}
            isGoldenNext={isGoldenNext}
            studentActionStep={2}
            answerEvents={answerEvents}
            hideScoreUntilEnd={false}
          />

          {/* Compact Score & Timer Pills */}
          {!matchEnded && (
            <div className="absolute top-2.5 left-2.5 right-2.5 pointer-events-none flex items-center justify-between gap-2 z-10">
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-950/80 backdrop-blur border border-white/15 text-xs font-black tabular-nums">
                <span className="text-rose-400">🔴 {redScore}</span>
                <span className="text-slate-500">vs</span>
                <span className="text-slate-100">⚪ {whiteScore}</span>
              </div>

              <div className="flex items-center gap-1.5">
                {isGoldenNext && (
                  <span className="px-2 py-1 rounded-xl bg-amber-400 text-slate-950 text-[11px] font-black flex items-center gap-1 shadow-md animate-pulse">
                    <Flame size={12} />
                    <span>2× GOLD</span>
                  </span>
                )}
                <div className="px-2.5 py-1 rounded-xl bg-slate-950/80 backdrop-blur border border-white/15 text-xs font-mono font-black tabular-nums flex items-center gap-1">
                  <Timer size={12} className="text-amber-400" />
                  <span>{timeRemaining}s</span>
                </div>
              </div>
            </div>
          )}

          {/* Post-Ceremony Quick Restart Bar */}
          {matchEnded && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2">
              <button
                type="button"
                onClick={handleRestart}
                className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-rose-600 to-amber-500 text-white font-black text-sm shadow-2xl border border-white/25 flex items-center gap-2 cursor-pointer active:scale-95"
              >
                <RotateCcw size={16} />
                <span>{t('Play Again', 'もういちど')}</span>
              </button>
            </div>
          )}
        </div>

        {/* Bottom / Right Rapid-Fire Toss Pad */}
        {!matchEnded && (
          <div className="h-[53%] md:h-full md:w-[390px] lg:w-[430px] bg-slate-900 border-t md:border-t-0 md:border-l border-slate-800 p-3 flex flex-col gap-2.5 min-h-0 overflow-hidden shrink-0 demo-safe-bottom">
            {question ? (
              <>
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
                      className="w-full h-full items-center justify-center text-center px-1 text-xs font-black text-rose-700 leading-tight"
                    >
                      {question.target.ja_kanji || question.target.ja_hiragana}
                    </div>
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-black uppercase tracking-wider text-rose-400 flex items-center gap-1">
                        <Trophy size={11} />
                        <span>{t('Red Team — Answer to Toss!', '紅組・正解で玉を投げよう！')}</span>
                      </span>
                    </div>
                    <p className="text-sm font-black text-white truncate">{question.target.ja_kanji || question.target.ja_hiragana}</p>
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

                <div className="flex-1 min-h-0 grid grid-cols-2 grid-rows-2 gap-2">
                  {question.choices.map((choice, idx) => {
                    const shape = SHAPES[idx % 4];
                    return (
                      <button
                        key={choice.id}
                        type="button"
                        onClick={() => handleAnswer(choice)}
                        className={`relative rounded-2xl border-2 p-2.5 font-black text-sm sm:text-base flex items-center justify-center text-center shadow-lg transition-transform active:scale-95 cursor-pointer ${shape.bg}`}
                      >
                        <span className="absolute top-1.5 left-2 text-[11px] opacity-80 leading-none">
                          {shape.icon}
                        </span>
                        <span className="px-2 leading-tight line-clamp-2">{choice.english}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
                {t('Loading curriculum cards...', '教材カードを読み込み中...')}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
