import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Moon,
  Play,
  Sun,
  X,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useClassroom } from '@/context/ClassroomContext';

interface TutorialSlide {
  step: number;
  theme: {
    border: string;
    pillBg: string;
    graphicBg: string;
    accentText: string;
  };
  graphicIcons: React.ReactNode;
  badgeJa: string;
  badgeEn: string;
  titleJa: React.ReactNode;
  titleEn: string;
  instructionJa: React.ReactNode;
  instructionEn: string;
  tipJa: React.ReactNode;
  tipEn: string;
}

const SLIDES: TutorialSlide[] = [
  {
    step: 1,
    theme: {
      border: 'border-sky-400 dark:border-sky-500',
      pillBg: 'bg-sky-500 text-white',
      graphicBg: 'bg-sky-50 dark:bg-sky-950/40',
      accentText: 'text-sky-600 dark:text-sky-400',
    },
    graphicIcons: <span className="text-5xl sm:text-6xl">🏎️ 🏁 🚄</span>,
    badgeJa: 'モード',
    badgeEn: 'MODES',
    titleJa: (
      <>
        ひとりで<ruby>挑戦<rt>ちょうせん</rt></ruby> or みんなで<ruby>対戦<rt>たいせん</rt></ruby>！
      </>
    ),
    titleEn: 'Play Solo or Race Up to 4 Friends!',
    instructionJa: (
      <>
        <ruby>自分<rt>じぶん</rt></ruby>のベストタイムに<ruby>挑<rt>いど</rt></ruby>む「ひとりで<ruby>遊<rt>あそ</rt></ruby>ぶ」と、4けたの<ruby>部屋番号<rt>へやばんごう</rt></ruby>で2〜4<ruby>人<rt>にん</rt></ruby>バトルする「みんなで<ruby>遊<rt>あそ</rt></ruby>ぶ」があるよ。
      </>
    ),
    instructionEn:
      'Practice solo against your PB Ghost, or share a 4-digit room code to race 2–4 classmates live!',
    tipJa: (
      <>
        <ruby>好<rt>す</rt></ruby>きなのりものやキャラクターをえらんでスタートしよう！
      </>
    ),
    tipEn: 'Pick your favorite vehicle before starting your sprint!',
  },
  {
    step: 2,
    theme: {
      border: 'border-emerald-400 dark:border-emerald-500',
      pillBg: 'bg-emerald-500 text-white',
      graphicBg: 'bg-emerald-50 dark:bg-emerald-950/40',
      accentText: 'text-emerald-600 dark:text-emerald-400',
    },
    graphicIcons: <span className="text-5xl sm:text-6xl">📘 🔤 🗼</span>,
    badgeJa: 'コース',
    badgeEn: 'COURSES',
    titleJa: (
      <>
        <ruby>英語<rt>えいご</rt></ruby>もローマ<ruby>字<rt>じ</rt></ruby>もえらべる3コース！
      </>
    ),
    titleEn: '3 Fun Courses: English & Romaji!',
    instructionJa: (
      <>
        「きょうかしょ<ruby>単語<rt>たんご</rt></ruby>」「フォニックス<ruby>基礎<rt>きそ</rt></ruby>」「<ruby>日本<rt>にほん</rt></ruby>・<ruby>東京<rt>とうきょう</rt></ruby>ローマ<ruby>字<rt>じ</rt></ruby>」からえらんで5<ruby>問<rt>もん</rt></ruby>か10<ruby>問<rt>もん</rt></ruby>をすばやくタイプ！
      </>
    ),
    instructionEn:
      'Choose Textbook Vocab (with art & audio), Alphabet & Phonics, or Japan & Tokyo Romaji in 5- or 10-word sprints.',
    tipJa: (
      <>
        ローマ<ruby>字<rt>じ</rt></ruby>は「shi」でも「si」でも、どっちの<ruby>打<rt>う</rt></ruby>ち<ruby>方<rt>かた</rt></ruby>もOKだよ！
      </>
    ),
    tipEn: 'Tap the speaker icon anytime to hear English pronunciation!',
  },
  {
    step: 3,
    theme: {
      border: 'border-amber-400 dark:border-amber-500',
      pillBg: 'bg-amber-500 text-slate-950',
      graphicBg: 'bg-amber-50 dark:bg-amber-950/40',
      accentText: 'text-amber-600 dark:text-amber-400',
    },
    graphicIcons: <span className="text-5xl sm:text-6xl">⌨️ ✨ 👆</span>,
    badgeJa: 'キーボード',
    badgeEn: 'KEYBOARD',
    titleJa: (
      <>
        タッチキーボード &amp; <ruby>外付<rt>そとづ</rt></ruby>け<ruby>対応<rt>たいおう</rt></ruby>！
      </>
    ),
    titleEn: 'Works With Touch OR Hardware Keyboards!',
    instructionJa: (
      <>
        iPadの<ruby>画面<rt>がめん</rt></ruby>キーボードは<ruby>色分<rt>いろわ</rt></ruby>けと<ruby>次<rt>つぎ</rt></ruby>のキーが<ruby>光<rt>ひか</rt></ruby>るガイド<ruby>付<rt>つ</rt></ruby>き。キーボードがある<ruby>人<rt>ひと</rt></ruby>は<ruby>右<rt>みぎ</rt></ruby>のボタンで<ruby>閉<rt>と</rt></ruby>じてもOK！
      </>
    ),
    instructionEn:
      'Use the built-in zero-bounce color-coded touch keyboard, or collapse it when typing on an iPad folio keyboard.',
    tipJa: (
      <>
        <ruby>間違<rt>まちが</rt></ruby>えても<ruby>途中<rt>とちゅう</rt></ruby>まで<ruby>打<rt>う</rt></ruby>った<ruby>文字<rt>もじ</rt></ruby>は<ruby>消<rt>き</rt></ruby>えないから<ruby>安心<rt>あんしん</rt></ruby>してね。
      </>
    ),
    tipEn: 'Place your left index finger on F and right index finger on J!',
  },
  {
    step: 4,
    theme: {
      border: 'border-purple-400 dark:border-purple-500',
      pillBg: 'bg-purple-600 text-white',
      graphicBg: 'bg-purple-50 dark:bg-purple-950/40',
      accentText: 'text-purple-600 dark:text-purple-400',
    },
    graphicIcons: <span className="text-5xl sm:text-6xl">📅 🏆 💰</span>,
    badgeJa: 'ごほうび',
    badgeEn: 'REWARDS',
    titleJa: (
      <>
        スコア<ruby>帳<rt>ちょう</rt></ruby> &amp; ランキング &amp; ゴールド！
      </>
    ),
    titleEn: 'Score Calendar, Ranking & Eigo Gold!',
    instructionJa: (
      <>
        <ruby>毎日<rt>まいにち</rt></ruby>のベストタイムはカレンダーに<ruby>記録<rt>きろく</rt></ruby>！クラスの<ruby>月間<rt>げっかん</rt></ruby>ランキングや、<ruby>Eigoショップ<rt>えいごしょっぷ</rt></ruby>で<ruby>使<rt>つか</rt></ruby>えるXP・ゴールドもたまるよ。
      </>
    ),
    instructionEn:
      'Your daily best times save to the Score Calendar and Class Monthly Ranking — plus every race earns XP & Gold!',
    tipJa: (
      <>
        さあ、スピードと<ruby>正確<rt>せいかく</rt></ruby>さでゴールをめざそう！
      </>
    ),
    tipEn: 'Hit Play and chase a brand new personal best!',
  },
];

export interface TypingRaceInstructionsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const TypingRaceInstructionsModal: React.FC<TypingRaceInstructionsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { language, toggleLanguage } = useLanguage();
  const { theme, toggleTheme } = useClassroom();
  const isJa = language === 'ja';
  const [stepIdx, setStepIdx] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setStepIdx(0);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        setStepIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (stepIdx >= SLIDES.length - 1) {
          onClose();
        } else {
          setStepIdx((i) => Math.min(SLIDES.length - 1, i + 1));
        }
      } else if (/^[1-4]$/.test(e.key)) {
        setStepIdx(Number(e.key) - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, stepIdx, onClose]);

  const toggleFullscreen = () => {
    try {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
        setIsFullscreen(true);
      } else {
        document.exitFullscreen?.().catch(() => {});
        setIsFullscreen(false);
      }
    } catch {}
  };

  if (!isOpen) return null;

  const currentSlide = SLIDES[stepIdx];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-[98vw] max-w-[1800px] h-[95vh] max-h-[980px] bg-white dark:bg-slate-900 border-4 sm:border-6 border-amber-400 dark:border-amber-500 rounded-3xl shadow-2xl overflow-hidden flex flex-col text-slate-900 dark:text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 flex-nowrap">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-black ${currentSlide.theme.pillBg} shrink-0`}>
              {isJa ? currentSlide.badgeJa : currentSlide.badgeEn}
            </span>
            <h2 className="font-black text-sm sm:text-lg truncate">
              {isJa ? '英語タイピングレースのあそびかた' : 'How to Play Eigo Typing Race'}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
            <button
              type="button"
              onClick={toggleFullscreen}
              className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer"
              aria-label="Toggle fullscreen"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={toggleLanguage}
              className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-black text-xs cursor-pointer"
            >
              {isJa ? 'EN' : '日'}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-100 dark:hover:bg-rose-950/60 hover:text-rose-600 flex items-center justify-center cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Slide Body */}
        <div className="flex-1 min-h-0 p-3 sm:p-5 flex items-center justify-center overflow-hidden">
          <div
            className={`w-full h-full rounded-2xl sm:rounded-3xl border-4 ${currentSlide.theme.border} bg-white dark:bg-slate-900 p-4 sm:p-6 shadow-xl flex flex-col items-center justify-between text-center overflow-y-auto`}
          >
            <div
              className={`w-auto min-w-[200px] max-w-fit px-8 sm:px-12 py-3 rounded-2xl sm:rounded-3xl border-3 ${currentSlide.theme.border} ${currentSlide.theme.graphicBg}`}
            >
              {currentSlide.graphicIcons}
            </div>

            <div className="max-w-3xl space-y-3 sm:space-y-4 my-auto py-3">
              <h3
                className={`font-black leading-snug text-balance ${
                  isJa ? 'text-2xl sm:text-4xl xl:text-5xl' : 'text-xl sm:text-3xl xl:text-4xl'
                } ${currentSlide.theme.accentText}`}
              >
                {isJa ? currentSlide.titleJa : currentSlide.titleEn}
              </h3>
              <p className="text-base sm:text-xl xl:text-2xl font-bold text-slate-700 dark:text-slate-200 leading-relaxed text-balance">
                {isJa ? currentSlide.instructionJa : currentSlide.instructionEn}
              </p>
            </div>

            <div
              className={`px-4 sm:px-6 py-2.5 rounded-2xl ${currentSlide.theme.graphicBg} border border-slate-200 dark:border-slate-700 text-xs sm:text-base font-black text-slate-700 dark:text-slate-200`}
            >
              💡 {isJa ? currentSlide.tipJa : currentSlide.tipEn}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            disabled={stepIdx === 0}
            className="h-11 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 font-black text-sm flex items-center gap-1 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>{isJa ? 'もどる' : 'Back'}</span>
          </button>

          <div className="flex items-center gap-1.5">
            {SLIDES.map((s, idx) => (
              <button
                key={s.step}
                type="button"
                onClick={() => setStepIdx(idx)}
                className={`w-9 h-9 rounded-xl font-black text-sm transition cursor-pointer ${
                  idx === stepIdx
                    ? `${s.theme.pillBg} shadow scale-105`
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {s.step}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              if (stepIdx >= SLIDES.length - 1) onClose();
              else setStepIdx((i) => i + 1);
            }}
            className={`h-11 px-5 rounded-xl font-black text-sm flex items-center gap-1.5 cursor-pointer shadow ${
              stepIdx >= SLIDES.length - 1
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                : 'bg-indigo-600 hover:bg-indigo-500 text-white'
            }`}
          >
            {stepIdx >= SLIDES.length - 1 ? (
              <>
                <Play className="w-4 h-4" />
                <span>{isJa ? 'あそぶ！' : 'Play!'}</span>
              </>
            ) : (
              <>
                <span>{isJa ? 'つぎへ' : 'Next'}</span>
                <ChevronRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
