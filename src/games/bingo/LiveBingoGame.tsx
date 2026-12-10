import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import confetti from 'canvas-confetti';
import { useVocabulary } from '@/context/VocabularyContext';
import { useClassroom } from '@/context/ClassroomContext';
import { useAudio } from '@/context/AudioContext';
import { useLanguage } from '@/context/LanguageContext';
import { soundEffects } from '@/services/soundEffects';
import { VocabularyItem } from '@data/types';
import { resolveCardImage, shuffleArray } from '@/games/speed_flash/utils';
import { BingoPrintModal } from './BingoPrintModal';
import { BingoSettingsModal } from './BingoSettingsModal';
import { useGlyphPreferences } from '@/hooks/useGlyphPreferences';
import {
  Printer,
  Volume2,
  RotateCcw,
  Play,
  Pause,
  Shuffle,
  Trophy,
  CheckCircle2,
  Clock,
  ChevronRight,
  Settings,
  Eye,
  EyeOff,
  LayoutGrid,
  List,
} from 'lucide-react';

interface LiveBingoGameProps {
  onExit?: () => void;
}

export const LiveBingoGame: React.FC<LiveBingoGameProps> = () => {
  const { scopedWords, filteredWords, gradeWords, allWords } = useVocabulary();
  const { activeGrade, activeUnit } = useClassroom();
  const { playWordAudio, speakText } = useAudio();
  const { t } = useLanguage();
  const { letterGuideMode, numberColorMode } = useGlyphPreferences();

  // Active word pool: strictly filter out words that do not have valid illustration assets
  const rawPool = scopedWords.length >= 4
    ? scopedWords
    : (filteredWords.length >= 4 ? filteredWords : (gradeWords.length >= 4 ? gradeWords : allWords));

  const wordPool: VocabularyItem[] = useMemo(() => {
    return rawPool.filter((w: VocabularyItem) => {
      const img = resolveCardImage(w, 'picture_only', activeGrade);
      return Boolean(img && img.trim() !== '');
    });
  }, [rawPool, activeGrade]);

  // Game state
  const [undrawnWords, setUndrawnWords] = useState<VocabularyItem[]>([]);
  const [drawnWords, setDrawnWords] = useState<VocabularyItem[]>([]);
  const [currentWord, setCurrentWord] = useState<VocabularyItem | null>(null);
  const [isRolling, setIsRolling] = useState<boolean>(false);

  // Display & History layout state
  const [showCardText, setShowCardText] = useState<boolean>(true);
  const [historyLayout, setHistoryLayout] = useState<'grid' | 'list'>('grid');

  // Auto-draw state
  const [autoDraw, setAutoDraw] = useState<boolean>(false);
  const [autoSpeedSec, setAutoSpeedSec] = useState<number>(7);
  const [autoCountdown, setAutoCountdown] = useState<number>(7);

  // Audio & Modals
  const [playAudio, setPlayAudio] = useState<boolean>(true);
  const [showPrintModal, setShowPrintModal] = useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);

  // Auto-draw interval ref
  const autoTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Deterministic Audio Helper (No stale closures)
  const speakSpecificWord = useCallback((item: VocabularyItem | null) => {
    if (!item) return;
    if (item.sound_file) {
      playWordAudio(item.sound_file, item.english);
    } else {
      speakText(item.english);
    }
  }, [playWordAudio, speakText]);

  // Initialize pool
  const initializeGame = useCallback(() => {
    if (wordPool.length === 0) return;
    const shuffled = shuffleArray([...wordPool]);
    setUndrawnWords(shuffled);
    setDrawnWords([]);
    setCurrentWord(null);
    setIsRolling(false);
    setAutoDraw(false);
    setAutoCountdown(autoSpeedSec);
    soundEffects.playCardFlip();
  }, [wordPool, autoSpeedSec]);

  useEffect(() => {
    initializeGame();
  }, [initializeGame]);

  // Ref for history list auto-scroll
  const historyListRef = useRef<HTMLDivElement>(null);

  // Auto-scroll called words rack to top on new draw
  useEffect(() => {
    if (historyListRef.current) {
      historyListRef.current.scrollTop = 0;
    }
  }, [drawnWords.length]);

  // Draw next word
  const drawNextWord = useCallback(() => {
    if (undrawnWords.length === 0 || isRolling) {
      setAutoDraw(false);
      return;
    }

    setIsRolling(true);
    soundEffects.playTick();

    const nextWord = undrawnWords[0];
    const remaining = undrawnWords.slice(1);

    // Preload the next image immediately
    const nextImgUrl = resolveCardImage(nextWord, 'picture_only', activeGrade);
    if (nextImgUrl) {
      const preloadImg = new Image();
      preloadImg.src = nextImgUrl;
    }

    // Step 1: Switch the word BEHIND the opaque curtain at 120ms (while curtain is fully opaque)
    setTimeout(() => {
      setCurrentWord(nextWord);
      setDrawnWords((prev) => [nextWord, ...prev]);
      setUndrawnWords(remaining);
    }, 120);

    // Step 2: Lift the curtain at 500ms when the new word is 100% mounted, decoded, and ready
    setTimeout(() => {
      setIsRolling(false);
      setAutoCountdown(autoSpeedSec);
      soundEffects.playReveal();

      if (playAudio) {
        speakSpecificWord(nextWord);
      }
    }, 500);
  }, [undrawnWords, isRolling, activeGrade, playAudio, autoSpeedSec, speakSpecificWord]);

  // Auto-draw interval countdown manager
  useEffect(() => {
    if (autoTimerRef.current) {
      clearInterval(autoTimerRef.current);
      autoTimerRef.current = null;
    }

    if (autoDraw && undrawnWords.length > 0) {
      autoTimerRef.current = setInterval(() => {
        setAutoCountdown((prev) => {
          if (prev <= 1) {
            drawNextWord();
            return autoSpeedSec;
          }
          return prev - 1;
        });
      }, 1000);
    } else if (undrawnWords.length === 0) {
      setAutoDraw(false);
    }

    return () => {
      if (autoTimerRef.current) {
        clearInterval(autoTimerRef.current);
        autoTimerRef.current = null;
      }
    };
  }, [autoDraw, undrawnWords.length, autoSpeedSec, drawNextWord]);

  // Keyboard shortcut listener (Space or Enter to draw next word)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (showPrintModal || isSettingsOpen) return;
      if (e.code === 'Space' || e.code === 'Enter') {
        const target = e.target as HTMLElement;
        if (target && ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(target.tagName)) {
          return;
        }
        e.preventDefault();
        if (undrawnWords.length > 0 && !isRolling) {
          drawNextWord();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undrawnWords.length, isRolling, drawNextWord, showPrintModal, isSettingsOpen]);

  // Trigger BINGO celebration
  const handleBingoCelebration = () => {
    soundEffects.playFanfare();
    confetti({
      particleCount: 160,
      spread: 110,
      origin: { y: 0.5 },
    });
  };

  // Current Card Image
  const cardImage = useMemo(() => {
    if (!currentWord) return null;
    return resolveCardImage(currentWord, 'picture_only', activeGrade);
  }, [currentWord, activeGrade, letterGuideMode, numberColorMode]);

  const progressPct = wordPool.length > 0 ? (drawnWords.length / wordPool.length) * 100 : 0;

  return (
    <>
      <div className="w-full flex-1 min-h-0 h-full max-w-[1800px] mx-auto flex flex-col lg:flex-row items-stretch gap-2.5 sm:gap-3 p-0.5 sm:p-1 select-none font-['UD_Digi_Kyokasho_NP-R','BIZ_UDPGothic','Zen_Maru_Gothic',sans-serif]">
        {/* =====================================================================
            MAIN STAGE (LEFT / PRIMARY): Progress Strip + Hero Card + Action Dock
           ===================================================================== */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col gap-2.5">
          {/* Compact Top Control & Progress Strip */}
          <div className="shrink-0 flex flex-nowrap items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs overflow-x-auto no-scrollbar">
            {/* Pool Progress */}
            <div className="flex items-center gap-2.5 min-w-0 shrink-0">
              <span className="text-xs sm:text-sm font-black tabular-nums text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                {drawnWords.length} / {wordPool.length}
              </span>
              <div className="w-20 sm:w-32 h-2.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden shrink-0">
                <div
                  className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 transition-all duration-300 rounded-full"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                {t(`${undrawnWords.length} left`, `残り ${undrawnWords.length}`)}
              </span>
            </div>

            {/* Quick Teacher Controls */}
            <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
              {/* Show/Hide Word Label Toggle */}
              <button
                type="button"
                onClick={() => {
                  setShowCardText((v) => !v);
                  soundEffects.playCardFlip();
                }}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-black border transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                  showCardText
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
                    : 'bg-indigo-600 text-white border-indigo-500 shadow-xs'
                }`}
                title={showCardText ? t('Hide word text (Picture Only)', '文字を隠す（イラストのみ）') : t('Show word text', '文字を表示する')}
              >
                {showCardText ? <Eye size={14} className="shrink-0" /> : <EyeOff size={14} className="shrink-0" />}
                <span className="hidden sm:inline">
                  {showCardText ? t('Word ON', '文字あり') : t('Picture Only', 'イラストのみ')}
                </span>
              </button>

              {/* Auto-Draw Toggle */}
              <button
                type="button"
                onClick={() => {
                  if (undrawnWords.length === 0) return;
                  setAutoDraw((prev) => !prev);
                  setAutoCountdown(autoSpeedSec);
                  soundEffects.playCardFlip();
                }}
                disabled={undrawnWords.length === 0}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-black border transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${
                  autoDraw
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-400 shadow-sm animate-pulse'
                    : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                }`}
                title={t('Toggle Auto-Draw Caller', '自動ドロー切替')}
              >
                {autoDraw ? (
                  <>
                    <Pause size={14} className="shrink-0" />
                    <Clock size={13} className="shrink-0" />
                    <span className="tabular-nums">{autoCountdown}s</span>
                  </>
                ) : (
                  <>
                    <Play size={14} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>{t(`Auto (${autoSpeedSec}s)`, `自動 (${autoSpeedSec}秒)`)}</span>
                  </>
                )}
              </button>

              {/* Print Cards Shortcut */}
              <button
                type="button"
                onClick={() => {
                  setShowPrintModal(true);
                  soundEffects.playCardFlip();
                }}
                className="px-2.5 py-1.5 rounded-xl text-xs font-black bg-amber-100 dark:bg-amber-500/15 hover:bg-amber-200 dark:hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40 transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                title={t('Print Bingo Cards', 'ビンゴカードを印刷')}
              >
                <Printer size={14} className="shrink-0" />
                <span className="hidden sm:inline">{t('Print', <><ruby>印刷<rt>いんさつ</rt></ruby></>)}</span>
              </button>

              {/* Settings Button */}
              <button
                type="button"
                onClick={() => {
                  setIsSettingsOpen(true);
                  soundEffects.playCardFlip();
                }}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 transition-all cursor-pointer shrink-0"
                title={t('Bingo Settings', '設定')}
              >
                <Settings size={15} />
              </button>

              {/* Reset Button */}
              <button
                type="button"
                onClick={initializeGame}
                disabled={drawnWords.length === 0}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-100 dark:hover:bg-rose-900/40 text-slate-600 dark:text-slate-300 hover:text-rose-700 dark:hover:text-rose-300 border border-slate-200 dark:border-slate-700 transition-all cursor-pointer shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                title={t('Reset & Reshuffle', 'リセット・シャッフル')}
              >
                <RotateCcw size={15} />
              </button>
            </div>
          </div>

          {/* Hero Card Canvas */}
          <div className="flex-1 min-h-0 relative rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 shadow-lg overflow-hidden flex flex-col">
            {/* Rolling Strobe Suspense Overlay - Fully Opaque so old word is 100% hidden */}
            {isRolling && (
              <div className="absolute inset-0 bg-slate-900/95 dark:bg-slate-950 flex flex-col items-center justify-center z-30 animate-in fade-in duration-100">
                <div className="text-7xl md:text-9xl animate-bounce mb-3">🎲</div>
                <p className="text-2xl md:text-3xl font-black text-amber-400 tracking-wider animate-pulse">
                  {t('Rolling...', 'カードを選んでいます...')}
                </p>
              </div>
            )}

            {currentWord ? (
              <>
                {/* Draw Number Badge */}
                <div className="absolute top-3 left-3 z-10 px-2.5 py-1 rounded-full bg-slate-100/90 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-xs font-black text-slate-600 dark:text-slate-300 tabular-nums backdrop-blur-xs">
                  #{drawnWords.length}
                </div>

                {/* Illustration fills the majority of the card — click to replay pronunciation */}
                <div
                  onClick={() => speakSpecificWord(currentWord)}
                  className={`relative flex-1 w-full min-h-0 overflow-hidden cursor-pointer group ${
                    cardImage?.startsWith('data:image/svg+xml') ? 'bg-white' : 'bg-white dark:bg-slate-900'
                  }`}
                  title={t('Click to hear pronunciation', 'クリックして発音を聞く')}
                >
                  {cardImage ? (
                    <img
                      key={currentWord.id || currentWord.english}
                      src={cardImage}
                      alt={currentWord.english}
                      className="absolute inset-3 sm:inset-5 w-[calc(100%-1.5rem)] sm:w-[calc(100%-2.5rem)] h-[calc(100%-1.5rem)] sm:h-[calc(100%-2.5rem)] object-contain transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-400 font-bold text-lg">
                      {t('No Image Available', '画像なし')}
                    </div>
                  )}

                  {/* Floating speaker button when word banner is hidden */}
                  {!showCardText && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        speakSpecificWord(currentWord);
                      }}
                      className="absolute bottom-4 right-4 p-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg transition-all active:scale-95 cursor-pointer"
                      title={t('Hear Pronunciation', '発音を聞く')}
                    >
                      <Volume2 size={24} />
                    </button>
                  )}
                </div>

                {/* Word & Japanese Reading Banner */}
                {showCardText && (
                  <div className="w-full shrink-0 px-4 py-2.5 sm:py-3.5 bg-slate-50/90 dark:bg-slate-950/60 border-t border-slate-200/80 dark:border-slate-800 flex flex-col items-center justify-center">
                    <div className="flex items-center justify-center gap-3 max-w-full">
                      <h2 className="text-4xl sm:text-5xl xl:text-6xl font-black text-slate-900 dark:text-white tracking-wide leading-tight truncate">
                        {currentWord.english}
                      </h2>
                      <button
                        type="button"
                        onClick={() => speakSpecificWord(currentWord)}
                        className="p-2 sm:p-2.5 rounded-full bg-white dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-slate-700 text-indigo-600 dark:text-indigo-400 transition-all border border-slate-200 dark:border-slate-700 shadow-xs cursor-pointer shrink-0 active:scale-95"
                        title={t('Hear Pronunciation', '発音を聞く')}
                      >
                        <Volume2 size={24} />
                      </button>
                    </div>
                    {(currentWord.ja_hiragana || currentWord.ja_kanji) && (
                      <p className="text-lg sm:text-2xl font-bold text-indigo-600 dark:text-indigo-400 leading-snug mt-0.5 truncate max-w-full">
                        {currentWord.ja_hiragana || currentWord.ja_kanji}
                      </p>
                    )}
                  </div>
                )}
              </>
            ) : (
              /* IDLE READY STATE */
              <div className="w-full flex-1 flex flex-col items-center justify-center p-6 text-center">
                <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-3xl bg-indigo-50 dark:bg-indigo-500/10 border-4 border-dashed border-indigo-300 dark:border-indigo-400/40 flex items-center justify-center text-6xl sm:text-7xl mb-4 shadow-inner">
                  🎰
                </div>
                <h2 className="text-3xl sm:text-5xl font-black text-slate-900 dark:text-white mb-2">
                  {t('Ready for Bingo!', 'ビンゴ大会スタート！')}
                </h2>
                <p className="text-sm sm:text-lg font-bold text-slate-500 dark:text-slate-400 max-w-lg mb-5">
                  {t(
                    'Click "DRAW NEXT WORD" or press Space to reveal the first card!',
                    '下の「次のカードを引く」または Space キーで最初の言葉を引こう！'
                  )}
                </p>
                <div className="px-4 py-2 rounded-2xl bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-400 font-black text-sm">
                  {wordPool.length} {t('cards ready in deck', '枚のカードがセットされています')}
                </div>
              </div>
            )}
          </div>

          {/* Bottom Action Dock: Primary Draw + Golden BINGO Celebration */}
          <div className="w-full shrink-0 flex items-stretch gap-2.5">
            <button
              type="button"
              onClick={drawNextWord}
              disabled={undrawnWords.length === 0 || isRolling}
              className={`flex-1 py-3.5 sm:py-4 px-5 text-white text-lg sm:text-2xl font-black rounded-2xl shadow-lg transition-all transform active:scale-[0.99] flex items-center justify-center gap-2.5 border-2 cursor-pointer ${
                undrawnWords.length === 0
                  ? 'bg-slate-300 dark:bg-slate-800 text-slate-500 dark:text-slate-500 border-slate-300 dark:border-slate-700 cursor-not-allowed shadow-none'
                  : 'bg-gradient-to-r from-indigo-600 via-purple-600 to-indigo-700 hover:from-indigo-500 hover:to-purple-500 border-indigo-400/80 shadow-indigo-500/30'
              }`}
            >
              <Shuffle size={22} className="shrink-0" />
              <span className="truncate">
                {undrawnWords.length === 0
                  ? t('ALL CARDS DRAWN', '全カード終了')
                  : t('DRAW NEXT WORD!', '次のカードを引く！')}
              </span>
              {undrawnWords.length > 0 && (
                <>
                  <ChevronRight size={24} className="shrink-0" />
                  <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-lg bg-white/15 border border-white/25 text-[11px] font-mono font-bold tracking-normal shrink-0">
                    Space
                  </kbd>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleBingoCelebration}
              className="shrink-0 px-4 sm:px-7 py-3.5 sm:py-4 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 hover:from-amber-300 hover:to-yellow-300 text-slate-950 font-black text-base sm:text-xl shadow-lg hover:shadow-amber-500/30 transition-all transform active:scale-95 flex items-center justify-center gap-2 border-2 border-amber-300 cursor-pointer whitespace-nowrap"
              title={t('Celebrate a BINGO!', 'ビンゴ成立をお祝いする！')}
            >
              <Trophy size={20} className="fill-slate-950 shrink-0" />
              <span>🎉 {t('BINGO!!', 'ビンゴ！')}</span>
            </button>
          </div>
        </div>

        {/* =====================================================================
            RIGHT RAIL: High-Density Called Words Verification Board
           ===================================================================== */}
        <div className="w-full lg:w-[350px] xl:w-[420px] shrink-0 flex flex-col min-h-0 max-h-[240px] lg:max-h-full rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 shadow-lg overflow-hidden">
          {/* Board Header */}
          <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <CheckCircle2 size={17} className="text-emerald-500 shrink-0" />
              <h3 className="font-black text-xs sm:text-sm uppercase tracking-wider text-slate-800 dark:text-slate-200 truncate">
                {t('Called Words', <><ruby>出<rt>で</rt></ruby>た<ruby>言葉<rt>ことば</rt></ruby></>)}
              </h3>
              <span className="px-2 py-0.5 rounded-full text-xs font-black tabular-nums bg-emerald-100 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-700/60 text-emerald-700 dark:text-emerald-400 shrink-0">
                {drawnWords.length}
              </span>
            </div>

            {/* Grid / List View Toggle */}
            <div className="flex items-center bg-slate-200/70 dark:bg-slate-800 p-0.5 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0">
              <button
                type="button"
                onClick={() => setHistoryLayout('grid')}
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  historyLayout === 'grid'
                    ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
                }`}
                title={t('Grid View (More words visible)', 'グリッド表示')}
              >
                <LayoutGrid size={14} />
              </button>
              <button
                type="button"
                onClick={() => setHistoryLayout('list')}
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  historyLayout === 'list'
                    ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
                }`}
                title={t('List View', 'リスト表示')}
              >
                <List size={14} />
              </button>
            </div>
          </div>

          {/* Scrollable History Rack */}
          <div ref={historyListRef} className="flex-1 overflow-y-auto p-2.5 min-h-0 overscroll-contain custom-scrollbar">
            {drawnWords.length === 0 ? (
              <div className="h-full min-h-[140px] flex flex-col items-center justify-center text-center text-xs font-bold text-slate-400 dark:text-slate-500 space-y-1.5 px-4">
                <span className="text-3xl opacity-75">📋</span>
                <span>{t('No cards drawn yet', 'まだ引かれたカードはありません')}</span>
                <span className="text-[11px] font-medium opacity-75">
                  {t('Called cards appear here for instant BINGO checks', '引いたカードがここに並び、ビンゴ確認がすぐにできます')}
                </span>
              </div>
            ) : historyLayout === 'grid' ? (
              <div className="grid grid-cols-2 gap-2">
                {drawnWords.map((item, idx) => {
                  const isLatest = idx === 0;
                  const drawNum = drawnWords.length - idx;
                  const imgUrl = resolveCardImage(item, 'picture_only', activeGrade);

                  return (
                    <button
                      type="button"
                      key={`${item.id}-${drawNum}`}
                      onClick={() => speakSpecificWord(item)}
                      className={`relative p-2 rounded-2xl border transition-all cursor-pointer group flex flex-col items-center text-center min-w-0 ${
                        isLatest
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-400 dark:border-indigo-500 ring-2 ring-indigo-500/20 shadow-sm'
                          : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 hover:bg-white dark:hover:bg-slate-800/70'
                      }`}
                      title={t('Click to hear pronunciation', 'クリックして発音を聞く')}
                    >
                      {/* Draw order / NEW pill */}
                      <span
                        className={`absolute top-1.5 left-1.5 z-10 px-1.5 py-0.5 rounded-md text-[9px] font-black tabular-nums leading-none ${
                          isLatest
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-200/90 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        #{drawNum}
                      </span>
                      {isLatest && (
                        <span className="absolute top-1.5 right-1.5 z-10 px-1.5 py-0.5 rounded-md text-[9px] font-black bg-indigo-500 text-white uppercase leading-none animate-pulse">
                          NEW
                        </span>
                      )}

                      {/* Illustration Thumbnail */}
                      <div className="relative w-full h-14 sm:h-16 rounded-xl bg-white border border-slate-200/80 dark:border-slate-700/70 overflow-hidden mb-1.5 shrink-0">
                        {imgUrl ? (
                          <img
                            src={imgUrl}
                            alt={item.english}
                            className="absolute inset-1 w-[calc(100%-8px)] h-[calc(100%-8px)] object-contain transition-transform duration-200 group-hover:scale-105"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-base">🖼️</div>
                        )}
                      </div>

                      {/* Word Label */}
                      <span className="font-black text-xs sm:text-sm text-slate-900 dark:text-white truncate w-full leading-tight group-hover:text-indigo-600 dark:group-hover:text-indigo-300 transition-colors">
                        {item.english}
                      </span>
                      {(item.ja_hiragana || item.ja_kanji) && (
                        <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 truncate w-full leading-tight mt-0.5">
                          {item.ja_hiragana || item.ja_kanji}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-1.5">
                {drawnWords.map((item, idx) => {
                  const isLatest = idx === 0;
                  const drawNum = drawnWords.length - idx;
                  const imgUrl = resolveCardImage(item, 'picture_only', activeGrade);

                  return (
                    <button
                      type="button"
                      key={`${item.id}-${drawNum}`}
                      onClick={() => speakSpecificWord(item)}
                      className={`w-full flex items-center gap-2.5 p-1.5 sm:p-2 rounded-2xl border transition-all cursor-pointer group text-left ${
                        isLatest
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-400 dark:border-indigo-500 shadow-sm'
                          : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 hover:bg-white dark:hover:bg-slate-800/70'
                      }`}
                      title={t('Click to hear pronunciation', 'クリックして発音を聞く')}
                    >
                      <div className="relative w-11 h-11 rounded-xl bg-white border border-slate-200 dark:border-slate-700 overflow-hidden shrink-0">
                        {imgUrl ? (
                          <img
                            src={imgUrl}
                            alt={item.english}
                            className="absolute inset-1 w-[calc(100%-8px)] h-[calc(100%-8px)] object-contain"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-sm">🖼️</div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-black text-xs sm:text-sm text-slate-900 dark:text-white truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-300 transition-colors">
                            {item.english}
                          </span>
                          {isLatest ? (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-indigo-500 text-white uppercase animate-pulse shrink-0">
                              NEW
                            </span>
                          ) : (
                            <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
                              #{drawNum}
                            </span>
                          )}
                        </div>
                        {(item.ja_hiragana || item.ja_kanji) && (
                          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate block">
                            {item.ja_hiragana || item.ja_kanji}
                          </span>
                        )}
                      </div>
                      <Volume2 size={13} className="text-slate-400 group-hover:text-indigo-500 shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bingo Settings & Tools Modal */}
      <BingoSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        autoSpeedSec={autoSpeedSec}
        setAutoSpeedSec={setAutoSpeedSec}
        playAudio={playAudio}
        setPlayAudio={setPlayAudio}
        onOpenPrintModal={() => setShowPrintModal(true)}
        onResetGame={initializeGame}
      />

      {/* Printable Bingo Cards Modal */}
      {showPrintModal && (
        <BingoPrintModal
          words={wordPool}
          grade={activeGrade}
          unitName={activeUnit || undefined}
          onClose={() => setShowPrintModal(false)}
        />
      )}
    </>
  );
};
