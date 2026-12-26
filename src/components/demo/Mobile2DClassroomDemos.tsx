import React, { useCallback, useEffect, useMemo, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  Grid2x2,
  Layers,
  LayoutGrid,
  RotateCcw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { useVocabulary } from '@/context/VocabularyContext';
import { useClassroom } from '@/context/ClassroomContext';
import { useAudio } from '@/context/AudioContext';
import { useLanguage } from '@/context/LanguageContext';
import { soundEffects } from '@/services/soundEffects';
import { speechService } from '@/services/speechService';
import { resolveCardImage } from '@/utils/cardUtils';
import { AnalogClock } from '@/games/clock/AnalogClock';
import type { VocabularyItem } from '@data/types';

interface DemoProps {
  onExit: () => void;
  onOpenSwitcher?: () => void;
}

function useImageWordPool(): VocabularyItem[] {
  const { activeGrade } = useClassroom();
  const { gradeWords, allWords } = useVocabulary();
  return useMemo(() => {
    const base = gradeWords.length >= 12 ? gradeWords : allWords;
    return base.filter((w) => w.english && resolveCardImage(w, 'picture_only', activeGrade));
  }, [gradeWords, allWords, activeGrade]);
}

function pickUniqueWords(pool: VocabularyItem[], count: number): VocabularyItem[] {
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  const out: VocabularyItem[] = [];
  const seen = new Set<string>();
  for (const w of shuffled) {
    const key = w.english.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(w);
      if (out.length >= count) break;
    }
  }
  return out;
}

// ============================================================================
// 1. PIXEL REVEAL MOBILE DEMO
// ============================================================================
export const MobilePixelRevealDemo: React.FC<DemoProps> = ({ onExit, onOpenSwitcher }) => {
  const { activeGrade } = useClassroom();
  const { playWordAudio } = useAudio();
  const { t } = useLanguage();
  const pool = useImageWordPool();

  const [mode, setMode] = useState<'MOSAIC' | 'TILES' | 'SILHOUETTE'>('MOSAIC');
  const [step, setStep] = useState(0); // 0..3
  const [peeled, setPeeled] = useState<number[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [wrongId, setWrongId] = useState<string | null>(null);
  const [roundSet, setRoundSet] = useState<{ target: VocabularyItem; choices: VocabularyItem[] } | null>(null);

  const nextRound = useCallback(() => {
    if (pool.length < 4) return;
    const picked = pickUniqueWords(pool, 4);
    const target = picked[0];
    const choices = [...picked].sort(() => Math.random() - 0.5);
    setRoundSet({ target, choices });
    setStep(0);
    setPeeled([]);
    setRevealed(false);
    setWrongId(null);
  }, [pool]);

  useEffect(() => {
    if (!roundSet && pool.length >= 4) nextRound();
  }, [pool, roundSet, nextRound]);

  const imgUrl = roundSet ? resolveCardImage(roundSet.target, 'picture_only', activeGrade) : null;

  const triggerReveal = (earnedPoint: boolean) => {
    setRevealed(true);
    setStep(3);
    setPeeled([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    if (earnedPoint) {
      soundEffects.playCorrect();
      confetti({ particleCount: 45, spread: 60, origin: { y: 0.6 } });
      setScore((s) => s + Math.max(10, 40 - step * 10));
      setStreak((s) => s + 1);
    } else {
      soundEffects.playReveal();
      setStreak(0);
    }
    if (roundSet) {
      playWordAudio(
        roundSet.target.sound_file || roundSet.target.primary_audio,
        roundSet.target.english
      );
    }
  };

  const handleGuess = (choice: VocabularyItem) => {
    if (!roundSet || revealed) return;
    if (choice.id === roundSet.target.id) {
      triggerReveal(true);
    } else {
      soundEffects.playIncorrect();
      setWrongId(choice.id);
      setStreak(0);
      setTimeout(() => setWrongId(null), 450);
    }
  };

  const blurClass = revealed
    ? 'blur-0 scale-100 brightness-100'
    : mode === 'MOSAIC'
    ? step === 0
      ? 'blur-[18px] scale-110'
      : step === 1
      ? 'blur-[10px] scale-105'
      : 'blur-[4px] scale-100'
    : mode === 'SILHOUETTE'
    ? step === 0
      ? 'brightness-0 contrast-200'
      : step === 1
      ? 'brightness-0 opacity-75'
      : 'brightness-50 saturate-50'
    : 'blur-0';

  return (
    <div className="fixed inset-0 z-50 w-screen h-[100dvh] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col overflow-hidden select-none">
      <header className="min-h-12 py-1.5 demo-safe-header bg-white/95 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onExit}
            className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-black flex items-center gap-1 cursor-pointer active:scale-95 shrink-0 whitespace-nowrap"
          >
            <ArrowLeft size={14} />
            <span>{t('Demos', '戻る')}</span>
          </button>
          {onOpenSwitcher && (
            <button
              type="button"
              onClick={onOpenSwitcher}
              aria-label={t('Switch Demo', 'デモ切替')}
              className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-950 flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
            >
              <LayoutGrid size={14} />
            </button>
          )}
          <span className="text-xs sm:text-sm font-black truncate">✨ {t('Pixel Reveal', 'ピクセル・リビール')}</span>
        </div>
        <div className="flex items-center gap-1.5 text-xs font-black shrink-0">
          {streak >= 2 && (
            <span className="px-2 py-0.5 rounded-lg bg-amber-400 text-slate-950 flex items-center gap-0.5">
              <Flame size={12} /> {streak}
            </span>
          )}
          <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white tabular-nums">{score} pts</span>
        </div>
      </header>

      {/* Mode Switcher */}
      <div className="grid grid-cols-3 gap-1.5 p-2.5 pb-1 shrink-0 max-w-xl w-full mx-auto">
        {(
          [
            ['MOSAIC', t('Blur Zoom', 'モザイク')],
            ['TILES', t('Tile Peel', 'タイル')],
            ['SILHOUETTE', t('Shadow', 'シルエット')],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setMode(id);
              setStep(0);
              setPeeled([]);
            }}
            className={`py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
              mode === id
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Main Content */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row items-center justify-center gap-3 p-3 max-w-4xl w-full mx-auto overflow-hidden demo-safe-bottom">
        {/* Mystery Card Viewport */}
        <div className="w-full max-w-sm flex-1 md:flex-none md:h-full max-h-[46dvh] md:max-h-[420px] aspect-square bg-white dark:bg-slate-900 rounded-3xl border-4 border-amber-400 shadow-xl relative overflow-hidden flex items-center justify-center p-4">
          {imgUrl && roundSet && (
            <img
              key={`pr-img-${roundSet.target.id}`}
              src={imgUrl}
              alt="Mystery card"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
                const fb = e.currentTarget.nextElementSibling as HTMLElement | null;
                if (fb) fb.style.display = 'flex';
              }}
              className={`w-full h-full object-contain transition-all duration-500 ${blurClass}`}
            />
          )}
          {roundSet && (
            <div
              key={`pr-fb-${roundSet.target.id}`}
              style={{ display: imgUrl ? 'none' : 'flex' }}
              className={`w-full h-full items-center justify-center text-center px-3 text-2xl font-black text-amber-600 dark:text-amber-300 transition-all duration-500 ${blurClass}`}
            >
              {roundSet.target.ja_kanji || roundSet.target.ja_hiragana}
            </div>
          )}

          {/* 3x3 Tile Peel Overlay (zero-gap opaque borders so hidden card never peeks through) */}
          {mode === 'TILES' && !revealed && (
            <div className="absolute inset-0 grid grid-cols-3 grid-rows-3">
              {Array.from({ length: 9 }, (_, i) => {
                const isOpen = peeled.includes(i);
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      if (isOpen) return;
                      soundEffects.playCardFlip();
                      setPeeled((p) => [...p, i]);
                    }}
                    className={`font-black text-xl transition-all duration-300 flex items-center justify-center cursor-pointer ${
                      isOpen
                        ? 'opacity-0 pointer-events-none scale-75'
                        : 'bg-gradient-to-br from-amber-500 to-orange-600 text-white active:scale-95 border border-amber-300/60'
                    }`}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>
          )}

          {/* Revealed Word Banner */}
          {revealed && roundSet && (
            <div className="absolute bottom-2.5 inset-x-2.5 px-3 py-2 rounded-2xl bg-slate-950/90 text-white flex items-center justify-between gap-2 shadow-lg">
              <div className="min-w-0">
                <p className="text-base font-black truncate">{roundSet.target.english}</p>
                <p className="text-[11px] text-amber-300 font-bold truncate">{roundSet.target.ja_kanji || roundSet.target.ja_hiragana}</p>
              </div>
              <button
                type="button"
                aria-label={t('Play pronunciation', '発音をきく')}
                onClick={() =>
                  playWordAudio(
                    roundSet.target.sound_file || roundSet.target.primary_audio,
                    roundSet.target.english
                  )
                }
                className="w-9 h-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
              >
                <Volume2 size={16} />
              </button>
            </div>
          )}
        </div>

        {/* Action & 4-Choice Guessing Panel */}
        <div className="w-full max-w-sm flex flex-col gap-2 shrink-0">
          <div className="grid grid-cols-2 gap-2">
            {!revealed ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (mode === 'TILES') {
                      const closed = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((i) => !peeled.includes(i));
                      if (closed.length > 0) {
                        soundEffects.playCardFlip();
                        setPeeled((p) => [...p, closed[Math.floor(Math.random() * closed.length)]]);
                      }
                    } else {
                      soundEffects.playReveal();
                      setStep((s) => Math.min(2, s + 1));
                    }
                  }}
                  className="py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-sm cursor-pointer active:scale-95"
                >
                  <Sparkles size={14} />
                  <span>{mode === 'TILES' ? t('Peel Random', '1枚めくる') : t('Sharpen Hint', 'はっきり')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerReveal(false)}
                  className="py-2.5 rounded-2xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <Eye size={14} />
                  <span>{t('Reveal Answer', 'こたえ')}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={nextRound}
                className="col-span-2 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-sm font-black flex items-center justify-center gap-2 shadow-lg cursor-pointer active:scale-95"
              >
                <RotateCcw size={16} />
                <span>{t('Next Mystery Card →', 'つぎのカードへ →')}</span>
              </button>
            )}
          </div>

          {roundSet && !revealed && (
            <div className="grid grid-cols-2 gap-2">
              {roundSet.choices.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => handleGuess(c)}
                  className={`py-3 px-2.5 rounded-2xl border-2 text-sm font-black transition-all cursor-pointer active:scale-95 truncate ${
                    wrongId === c.id
                      ? 'bg-rose-600 text-white border-rose-400 animate-card-shake'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-amber-400'
                  }`}
                >
                  {c.english}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 2. WHAT'S MISSING? MOBILE DEMO
// ============================================================================
export const MobileWhatsMissingDemo: React.FC<DemoProps> = ({ onExit, onOpenSwitcher }) => {
  const { activeGrade } = useClassroom();
  const { playWordAudio } = useAudio();
  const { t } = useLanguage();
  const pool = useImageWordPool();

  const [cardCount, setCardCount] = useState<4 | 6>(4);
  const [phase, setPhase] = useState<'STUDY' | 'CURTAIN' | 'GUESS' | 'REVEAL'>('STUDY');
  const [cards, setCards] = useState<VocabularyItem[]>([]);
  const [missingIdx, setMissingIdx] = useState<number>(0);
  const [streak, setStreak] = useState(0);
  const [wrongId, setWrongId] = useState<string | null>(null);

  const startNewRound = useCallback(
    (count: 4 | 6 = cardCount) => {
      if (pool.length < count) return;
      const picked = pickUniqueWords(pool, count);
      setCards(picked);
      setMissingIdx(Math.floor(Math.random() * count));
      setPhase('STUDY');
      setWrongId(null);
    },
    [pool, cardCount]
  );

  useEffect(() => {
    if (cards.length === 0 && pool.length >= 6) startNewRound(cardCount);
  }, [pool, cards.length, cardCount, startNewRound]);

  const handleDropCurtain = () => {
    soundEffects.playCardFlip();
    setPhase('CURTAIN');
    window.setTimeout(() => {
      soundEffects.playReveal();
      setPhase('GUESS');
    }, 950);
  };

  const missingCard = cards[missingIdx];

  const handleGuess = (word: VocabularyItem) => {
    if (phase !== 'GUESS' || !missingCard) return;
    if (word.id === missingCard.id) {
      soundEffects.playCorrect();
      confetti({ particleCount: 55, spread: 65, origin: { y: 0.6 } });
      setStreak((s) => s + 1);
      setPhase('REVEAL');
      playWordAudio(missingCard.sound_file || missingCard.primary_audio, missingCard.english);
    } else {
      soundEffects.playIncorrect();
      setStreak(0);
      setWrongId(word.id);
      window.setTimeout(() => setWrongId(null), 450);
    }
  };

  return (
    <div className="fixed inset-0 z-50 w-screen h-[100dvh] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col overflow-hidden select-none">
      <header className="min-h-12 py-1.5 demo-safe-header bg-white/95 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onExit}
            className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-black flex items-center gap-1 cursor-pointer active:scale-95 shrink-0 whitespace-nowrap"
          >
            <ArrowLeft size={14} />
            <span>{t('Demos', '戻る')}</span>
          </button>
          {onOpenSwitcher && (
            <button
              type="button"
              onClick={onOpenSwitcher}
              aria-label={t('Switch Demo', 'デモ切替')}
              className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-950 flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
            >
              <LayoutGrid size={14} />
            </button>
          )}
          <span className="text-xs sm:text-sm font-black truncate">🎭 {t("What's Missing?", '何が消えた？')}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              const next = cardCount === 4 ? 6 : 4;
              setCardCount(next);
              startNewRound(next);
            }}
            className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-black cursor-pointer"
          >
            {cardCount} {t('Cards', '枚')}
          </button>
          <span className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-xs font-black tabular-nums">
            🔥 {streak}
          </span>
        </div>
      </header>

      <div className="flex-1 min-h-0 flex flex-col justify-between p-3 gap-3 max-w-2xl w-full mx-auto overflow-hidden demo-safe-bottom">
        {/* Card Stage with Theatrical Curtain */}
        <div className="relative flex-1 min-h-0 rounded-3xl bg-slate-200/70 dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-800 p-2.5 overflow-hidden flex items-center justify-center">
          <div
            className={`w-full h-full grid gap-2.5 ${
              cardCount === 4 ? 'grid-cols-2 grid-rows-2' : 'grid-cols-2 sm:grid-cols-3 grid-rows-3 sm:grid-rows-2'
            }`}
          >
            {cards.map((card, idx) => {
              const isHidden = idx === missingIdx && (phase === 'GUESS' || phase === 'CURTAIN');
              const isRevealedMissing = idx === missingIdx && phase === 'REVEAL';
              const url = resolveCardImage(card, 'picture_only', activeGrade);
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() =>
                    !isHidden && playWordAudio(card.sound_file || card.primary_audio, card.english)
                  }
                  className={`rounded-2xl border-3 flex flex-col items-center justify-center p-2 transition-all overflow-hidden ${
                    isHidden
                      ? 'bg-slate-300/60 dark:bg-slate-800/60 border-dashed border-slate-400 dark:border-slate-600'
                      : isRevealedMissing
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 ring-4 ring-emerald-400/40 scale-[1.02]'
                      : 'bg-white dark:bg-slate-800 border-white dark:border-slate-700 shadow-md'
                  }`}
                >
                  {isHidden ? (
                    <div className="text-center text-slate-500 dark:text-slate-400">
                      <EyeOff size={28} className="mx-auto mb-1 opacity-60" />
                      <span className="text-xs font-black">???</span>
                    </div>
                  ) : (
                    <>
                      {url && (
                        <img
                          key={`wm-img-${card.id}`}
                          src={url}
                          alt={card.english}
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                            const fb = e.currentTarget.nextElementSibling as HTMLElement | null;
                            if (fb) fb.style.display = 'flex';
                          }}
                          className="w-full flex-1 min-h-0 object-contain"
                        />
                      )}
                      <div
                        key={`wm-fb-${card.id}`}
                        style={{ display: url ? 'none' : 'flex' }}
                        className="w-full flex-1 min-h-0 items-center justify-center text-center px-1 text-sm font-black text-teal-700 dark:text-teal-300 leading-tight"
                      >
                        {card.ja_kanji || card.ja_hiragana}
                      </div>
                      {(phase === 'STUDY' || isRevealedMissing) && (
                        <span className="text-xs font-black mt-1 truncate max-w-full text-slate-800 dark:text-white">
                          {card.english}
                        </span>
                      )}
                    </>
                  )}
                </button>
              );
            })}
          </div>

          {/* Theatrical Red Velvet Curtain */}
          <div
            className={`absolute inset-0 z-20 bg-gradient-to-b from-rose-900 via-red-800 to-rose-950 flex flex-col items-center justify-center text-white transition-transform duration-500 ${
              phase === 'CURTAIN' ? 'translate-y-0' : '-translate-y-full pointer-events-none'
            }`}
          >
            <Sparkles size={40} className="text-amber-300 animate-spin mb-2" />
            <p className="text-xl font-black tracking-wide">{t('Close your eyes...', '目をとじて…')}</p>
          </div>
        </div>

        {/* Bottom Controls */}
        <div className="shrink-0">
          {phase === 'STUDY' && (
            <button
              type="button"
              onClick={handleDropCurtain}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-rose-600 to-amber-500 text-white font-black text-base shadow-lg cursor-pointer active:scale-95"
            >
              🎭 {t('Memorized! Drop the Curtain', '覚えた！カーテンをしめる')}
            </button>
          )}

          {phase === 'GUESS' && (
            <div className="space-y-1.5">
              <p className="text-center text-xs font-black text-amber-600 dark:text-amber-400">
                {t('Tap the card that vanished!', '消えたカードを当てよう！')}
              </p>
              <div className={`grid gap-2 ${cardCount === 4 ? 'grid-cols-2' : 'grid-cols-3'}`}>
                {cards.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleGuess(c)}
                    className={`py-2.5 px-2 rounded-xl border-2 text-xs sm:text-sm font-black truncate transition-all cursor-pointer active:scale-95 ${
                      wrongId === c.id
                        ? 'bg-rose-600 text-white border-rose-400 animate-card-shake'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-teal-500'
                    }`}
                  >
                    {c.english}
                  </button>
                ))}
              </div>
            </div>
          )}

          {phase === 'REVEAL' && missingCard && (
            <button
              type="button"
              onClick={() => startNewRound(cardCount)}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-black text-base shadow-lg cursor-pointer active:scale-95 flex items-center justify-center gap-2"
            >
              <CheckCircle2 size={18} />
              <span>
                {missingCard.english}! — {t('Next Round →', 'つぎのラウンド →')}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 3. CONCENTRATION 3D FLIP MOBILE DEMO
// ============================================================================
interface DemoFlipCard {
  uid: string;
  word: VocabularyItem;
  kind: 'PIC' | 'WORD';
  matched: boolean;
}

export const MobileConcentrationDemo: React.FC<DemoProps> = ({ onExit, onOpenSwitcher }) => {
  const { activeGrade } = useClassroom();
  const { playWordAudio } = useAudio();
  const { t } = useLanguage();
  const pool = useImageWordPool();

  const [pairCount, setPairCount] = useState<4 | 6>(6);
  const [matchMode, setMatchMode] = useState<'SAME' | 'PIC_WORD'>('PIC_WORD');
  const [deck, setDeck] = useState<DemoFlipCard[]>([]);
  const [flipped, setFlipped] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [busy, setBusy] = useState(false);

  const dealDeck = useCallback(
    (pairs: 4 | 6 = pairCount, mode: 'SAME' | 'PIC_WORD' = matchMode) => {
      if (pool.length < pairs) return;
      const chosen = pickUniqueWords(pool, pairs);
      const raw: DemoFlipCard[] = [];
      chosen.forEach((w) => {
        raw.push({ uid: `${w.id}_a`, word: w, kind: 'PIC', matched: false });
        raw.push({ uid: `${w.id}_b`, word: w, kind: mode === 'PIC_WORD' ? 'WORD' : 'PIC', matched: false });
      });
      setDeck(raw.sort(() => Math.random() - 0.5));
      setFlipped([]);
      setMoves(0);
      setBusy(false);
    },
    [pool, pairCount, matchMode]
  );

  useEffect(() => {
    if (deck.length === 0 && pool.length >= 6) dealDeck(pairCount, matchMode);
  }, [pool, deck.length, pairCount, matchMode, dealDeck]);

  const allMatched = deck.length > 0 && deck.every((c) => c.matched);

  const handleFlip = (idx: number) => {
    if (busy || flipped.includes(idx) || deck[idx]?.matched) return;
    soundEffects.playCardFlip();
    const card = deck[idx];
    playWordAudio(card.word.sound_file || card.word.primary_audio, card.word.english);

    const next = [...flipped, idx];
    setFlipped(next);

    if (next.length === 2) {
      setMoves((m) => m + 1);
      setBusy(true);
      const [a, b] = next;
      if (deck[a].word.id === deck[b].word.id) {
        window.setTimeout(() => {
          soundEffects.playCorrect();
          setDeck((prev) => {
            const updated = prev.map((c, i) => (i === a || i === b ? { ...c, matched: true } : c));
            if (updated.every((c) => c.matched)) {
              soundEffects.playFanfare();
              confetti({ particleCount: 70, spread: 70, origin: { y: 0.6 } });
            }
            return updated;
          });
          setFlipped([]);
          setBusy(false);
        }, 420);
      } else {
        window.setTimeout(() => {
          soundEffects.playIncorrect();
          setFlipped([]);
          setBusy(false);
        }, 820);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 w-screen h-[100dvh] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col overflow-hidden select-none">
      <header className="min-h-12 py-1.5 demo-safe-header bg-white/95 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onExit}
            className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-black flex items-center gap-1 cursor-pointer active:scale-95 shrink-0 whitespace-nowrap"
          >
            <ArrowLeft size={14} />
            <span>{t('Demos', '戻る')}</span>
          </button>
          {onOpenSwitcher && (
            <button
              type="button"
              onClick={onOpenSwitcher}
              aria-label={t('Switch Demo', 'デモ切替')}
              className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-950 flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
            >
              <LayoutGrid size={14} />
            </button>
          )}
          <span className="text-xs sm:text-sm font-black truncate">🃏 {t('Concentration', '神経衰弱')}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              const nextMode = matchMode === 'PIC_WORD' ? 'SAME' : 'PIC_WORD';
              setMatchMode(nextMode);
              dealDeck(pairCount, nextMode);
            }}
            className="h-8 px-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-black flex items-center gap-1 cursor-pointer"
          >
            <Layers size={12} />
            <span>{matchMode === 'PIC_WORD' ? t('Pic↔Word', '絵↔単語') : t('Pic↔Pic', '絵↔絵')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const nextPairs = pairCount === 6 ? 4 : 6;
              setPairCount(nextPairs);
              dealDeck(nextPairs, matchMode);
            }}
            className="h-8 px-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-black flex items-center gap-1 cursor-pointer"
          >
            <Grid2x2 size={12} />
            <span>{pairCount * 2}</span>
          </button>
        </div>
      </header>

      <div className="flex-1 min-h-0 flex flex-col p-3 gap-2.5 max-w-2xl w-full mx-auto overflow-hidden demo-safe-bottom">
        <div className="flex items-center justify-between text-xs font-black text-slate-500 dark:text-slate-400 shrink-0 px-1">
          <span>
            {t('Matched', 'ペア')}: {deck.filter((c) => c.matched).length / 2} / {pairCount}
          </span>
          <span>
            {t('Moves', '手数')}: {moves}
          </span>
        </div>

        <div
          className={`flex-1 min-h-0 grid gap-2 ${
            pairCount === 6
              ? 'grid-cols-3 grid-rows-4 sm:grid-cols-4 sm:grid-rows-3'
              : 'grid-cols-2 grid-rows-4 sm:grid-cols-4 sm:grid-rows-2'
          }`}
        >
          {deck.map((card, idx) => {
            const isUp = card.matched || flipped.includes(idx);
            const url = resolveCardImage(card.word, 'picture_only', activeGrade);
            return (
              <button
                key={card.uid}
                type="button"
                onClick={() => handleFlip(idx)}
                className="perspective-1000 w-full h-full cursor-pointer active:scale-95 transition-transform"
              >
                <div
                  className={`relative w-full h-full transform-style-3d transition-transform duration-500 rounded-2xl ${
                    isUp ? 'rotate-y-180' : ''
                  }`}
                >
                  {/* Face Down */}
                  <div className="absolute inset-0 backface-hidden rounded-2xl bg-gradient-to-br from-indigo-600 via-purple-600 to-fuchsia-600 border-2 border-indigo-300/60 shadow-md flex flex-col items-center justify-center text-white">
                    <span className="text-xl font-black opacity-90">{idx + 1}</span>
                    <span className="text-[10px] font-bold uppercase tracking-widest opacity-60">EIGO</span>
                  </div>

                  {/* Face Up */}
                  <div
                    aria-hidden={!isUp}
                    className={`absolute inset-0 backface-hidden rotate-y-180 rounded-2xl border-2 p-2 flex flex-col items-center justify-center overflow-hidden shadow-md ${
                      card.matched
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400'
                        : 'bg-white dark:bg-slate-800 border-indigo-400'
                    }`}
                  >
                    {card.kind === 'PIC' && url ? (
                      <>
                        <img
                          key={`cc-img-${card.uid}`}
                          src={url}
                          alt={isUp ? card.word.english : ''}
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                            const fb = e.currentTarget.nextElementSibling as HTMLElement | null;
                            if (fb) fb.style.display = 'flex';
                          }}
                          className="w-full h-full object-contain"
                        />
                        <div
                          key={`cc-fb-${card.uid}`}
                          style={{ display: 'none' }}
                          className="w-full h-full items-center justify-center text-center px-1 text-xs font-black text-indigo-700 dark:text-indigo-300 leading-tight"
                        >
                          {card.word.ja_kanji || card.word.ja_hiragana}
                        </div>
                      </>
                    ) : (
                      <div className="text-center px-1">
                        <p className="text-sm sm:text-base font-black text-slate-900 dark:text-white leading-tight break-words">
                          {card.word.english}
                        </p>
                        <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {card.word.ja_kanji || card.word.ja_hiragana}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {allMatched && (
          <button
            type="button"
            onClick={() => dealDeck(pairCount, matchMode)}
            className="w-full py-3 rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-black text-sm shadow-lg cursor-pointer active:scale-95 flex items-center justify-center gap-2 shrink-0"
          >
            <RotateCcw size={16} />
            <span>{t(`Cleared in ${moves} moves! Play Again`, `${moves}手でクリア！もういちど`)}</span>
          </button>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 4. CLOCK MASTER MOBILE DEMO
// ============================================================================
export const MobileClockMasterDemo: React.FC<DemoProps> = ({ onExit, onOpenSwitcher }) => {
  const { t, language } = useLanguage();
  const { isMuted } = useAudio();
  const [hour, setHour] = useState(7);
  const [minute, setMinute] = useState(30);
  const [period, setPeriod] = useState<'a.m.' | 'p.m.'>('a.m.');
  const [quizTarget, setQuizTarget] = useState<{ hour: number; minute: number } | null>(null);
  const [score, setScore] = useState(0);
  const [clockSize, setClockSize] = useState(250);

  useEffect(() => {
    const computeSize = () => {
      const minDim = Math.min(window.innerWidth - 48, window.innerHeight * 0.42);
      setClockSize(Math.max(200, Math.min(300, Math.floor(minDim))));
    };
    computeSize();
    window.addEventListener('resize', computeSize);
    return () => window.removeEventListener('resize', computeSize);
  }, []);

  const speakTime = useCallback(
    (h: number, m: number, p: 'a.m.' | 'p.m.') => {
      if (isMuted) return;
      const mStr = m === 0 ? "o'clock" : m < 10 ? `oh ${m}` : `${m}`;
      const text =
        language === 'ja'
          ? `${p === 'a.m.' ? '午前' : '午後'}${h}時${m === 0 ? 'ちょうど' : `${m}分`}です。`
          : `It's ${h} ${mStr} ${p === 'a.m.' ? 'A M' : 'P M'}.`;
      speechService.speak(text, { lang: language === 'ja' ? 'ja-JP' : 'en-US', rate: 0.9 });
    },
    [language, isMuted]
  );

  const startQuiz = () => {
    const h = Math.floor(Math.random() * 12) + 1;
    const mins = [0, 15, 30, 45, 5, 10, 20, 25, 35, 40, 50, 55];
    const m = mins[Math.floor(Math.random() * mins.length)];
    setQuizTarget({ hour: h, minute: m });
    if (!isMuted) {
      const mStr = m === 0 ? "o'clock" : m < 10 ? `oh ${m}` : `${m}`;
      speechService.speak(`Set the clock to ${h} ${mStr}!`, { lang: 'en-US', rate: 0.9 });
    }
  };

  const checkQuiz = () => {
    if (!quizTarget) return;
    if (hour === quizTarget.hour && minute === quizTarget.minute) {
      soundEffects.playCorrect();
      confetti({ particleCount: 55, spread: 60, origin: { y: 0.6 } });
      setScore((s) => s + 1);
      setQuizTarget(null);
    } else {
      soundEffects.playIncorrect();
    }
  };

  const padMin = minute.toString().padStart(2, '0');

  return (
    <div className="fixed inset-0 z-50 w-screen h-[100dvh] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col overflow-hidden select-none">
      <header className="min-h-12 py-1.5 demo-safe-header bg-white/95 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onExit}
            className="h-8 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-black flex items-center gap-1 cursor-pointer active:scale-95 shrink-0 whitespace-nowrap"
          >
            <ArrowLeft size={14} />
            <span>{t('Demos', '戻る')}</span>
          </button>
          {onOpenSwitcher && (
            <button
              type="button"
              onClick={onOpenSwitcher}
              aria-label={t('Switch Demo', 'デモ切替')}
              className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-950 flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
            >
              <LayoutGrid size={14} />
            </button>
          )}
          <span className="text-xs sm:text-sm font-black truncate">⏰ {t('Clock Master', '時計マスター')}</span>
        </div>
        <span className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-xs font-black tabular-nums">
          ★ {score}
        </span>
      </header>

      <div className="flex-1 min-h-0 flex flex-col md:flex-row items-center justify-center gap-4 p-4 max-w-3xl w-full mx-auto overflow-y-auto demo-safe-bottom">
        {/* Interactive Draggable SVG Analog Clock */}
        <div className="flex flex-col items-center gap-2 shrink-0">
          <AnalogClock
            hour={hour}
            minute={minute}
            interactive
            size={clockSize}
            resolution={5}
            onTimeChange={(h, m) => {
              setHour(h);
              setMinute(m);
            }}
          />
          <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
            {t('Drag the red hour or blue minute hand!', '赤（時針）・青（分針）をドラッグして動かそう！')}
          </p>
        </div>

        {/* Digital Readout & Controls */}
        <div className="w-full max-w-xs space-y-3">
          {quizTarget && (
            <div className="p-3 rounded-2xl bg-amber-100 dark:bg-amber-950/60 border-2 border-amber-400 text-center">
              <p className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-300">
                {t('Challenge — Drag Hands To Match', 'チャレンジ：針を合わせよう')}
              </p>
              <p className="text-xl font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {quizTarget.hour}:{quizTarget.minute.toString().padStart(2, '0')}
              </p>
            </div>
          )}

          <div className="rounded-3xl bg-slate-900 text-emerald-400 border-4 border-slate-700 p-4 text-center shadow-xl">
            <div className="font-mono text-4xl font-black tracking-wider tabular-nums">
              {hour}:{padMin}
              <span className="text-base ml-2 text-amber-400">{period}</span>
            </div>
            <p className="text-xs font-bold text-slate-300 mt-1">
              It&apos;s {hour}:{padMin} {period}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => speakTime(hour, minute, period)}
              className="py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-md cursor-pointer active:scale-95"
            >
              <Volume2 size={15} />
              <span>{t('Speak Time', '英語でよむ')}</span>
            </button>
            <button
              type="button"
              onClick={() => setPeriod((p) => (p === 'a.m.' ? 'p.m.' : 'a.m.'))}
              className="py-3 rounded-2xl bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 text-xs font-black cursor-pointer active:scale-95"
            >
              {period === 'a.m.' ? '☀️ a.m.' : '🌙 p.m.'}
            </button>
          </div>

          {quizTarget ? (
            <button
              type="button"
              onClick={checkQuiz}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-sm font-black shadow-lg cursor-pointer active:scale-95 flex items-center justify-center gap-1.5"
            >
              <CheckCircle2 size={16} />
              <span>{t('Check My Time!', 'こたえあわせ！')}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={startQuiz}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 text-sm font-black shadow-lg cursor-pointer active:scale-95 flex items-center justify-center gap-1.5"
            >
              <Sparkles size={16} />
              <span>{t('Quiz Me! (Random Time)', 'クイズに挑戦！')}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
