import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Play,
  Maximize2,
  Minimize2,
  Sun,
  Moon,
  EyeOff,
  Hash,
  Layers,
  Sparkles,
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
      border: 'border-amber-400 dark:border-amber-500',
      pillBg: 'bg-amber-500 text-slate-950',
      graphicBg: 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800',
      accentText: 'text-amber-600 dark:text-amber-400',
    },
    graphicIcons: <EyeOff className="w-12 h-12 sm:w-16 sm:h-16 text-amber-500" />,
    badgeJa: 'ステップ 1 · 8分',
    badgeEn: 'Stage 1 · 8 min',
    titleJa: (
      <>
        <ruby>色<rt>いろ</rt></ruby>と<ruby>形<rt>かたち</rt></ruby> ＋ 「<ruby>何<rt>なに</rt></ruby>が<ruby>消<rt>き</rt></ruby>えた？」
      </>
    ),
    titleEn: "Colors & Shapes + What's Missing?",
    instructionJa: (
      <>
        12<ruby>色<rt>いろ</rt></ruby>と8つの<ruby>形<rt>かたち</rt></ruby>をみんなで<ruby>発音<rt>はつおん</rt></ruby>したあと、「Close your eyes!」のカーテンで1〜2つ<ruby>隠<rt>かく</rt></ruby>して<ruby>記憶<rt>きおく</rt></ruby>ゲーム！
      </>
    ),
    instructionEn:
      'Review 12 colors and 8 shapes together, then use the "Close your eyes!" curtain to hide 1 or 2 cards for a quick memory challenge.',
    tipJa: (
      <>
        <ruby>文字<rt>もじ</rt></ruby>を<ruby>隠<rt>かく</rt></ruby>す（Hide Words）をONにして、カードを見たらすぐ<ruby>英語<rt>えいご</rt></ruby>で言えるようにしましょう。
      </>
    ),
    tipEn:
      'Keep Hide Words ON for Grade 1 & 2 so students focus on listening and shouting the English words aloud.',
  },
  {
    step: 2,
    theme: {
      border: 'border-sky-400 dark:border-sky-500',
      pillBg: 'bg-sky-500 text-slate-950',
      graphicBg: 'bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800',
      accentText: 'text-sky-600 dark:text-sky-400',
    },
    graphicIcons: <Hash className="w-12 h-12 sm:w-16 sm:h-16 text-sky-500" />,
    badgeJa: 'ステップ 2 · 10分',
    badgeEn: 'Stage 2 · 10 min',
    titleJa: (
      <>
        <ruby>英語<rt>えいご</rt></ruby>でカウント（1–5 / 1–10 / 1–20）
      </>
    ),
    titleEn: 'Choral Counting (1–5 / 1–10 / 1–20)',
    instructionJa: (
      <>
        <ruby>指<rt>ゆび</rt></ruby>を使いながら「One, two, three…」とカウントアップ！5・10・15・20のゴールドの<ruby>星<rt>ほし</rt></ruby>でみんなで<ruby>拍手<rt>はくしゅ</rt></ruby>しよう！
      </>
    ),
    instructionEn:
      'Count up together with fingers (or turn on Auto-Count)! Clap as a class on the gold star milestones (5, 10, 15, 20).',
    tipJa: (
      <>
        まずは1–10から。<ruby>余裕<rt>よゆう</rt></ruby>があれば<ruby>設定<rt>せってい</rt></ruby>から1–20やランダム<ruby>出題<rt>しゅつだい</rt></ruby>にも挑戦できます。
      </>
    ),
    tipEn:
      'Start with 1–5 or 1–10, then use Random to test out-of-order recognition before unlocking 1–20.',
  },
  {
    step: 3,
    theme: {
      border: 'border-emerald-400 dark:border-emerald-500',
      pillBg: 'bg-emerald-500 text-slate-950',
      graphicBg: 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800',
      accentText: 'text-emerald-600 dark:text-emerald-400',
    },
    graphicIcons: <Layers className="w-12 h-12 sm:w-16 sm:h-16 text-emerald-500" />,
    badgeJa: 'ステップ 3 · 10分',
    badgeEn: 'Stage 3 · 10 min',
    titleJa: (
      <>
        <ruby>数<rt>かず</rt></ruby> ＋ <ruby>形<rt>かたち</rt></ruby>（two star<span className="text-emerald-500">s</span>）
      </>
    ),
    titleEn: 'Layer 1: Number + Shape',
    instructionJa: (
      <>
        「one square」「two star<span className="underline">s</span>」のように2つを<ruby>組<rt>く</rt></ruby>み<ruby>合<rt>あ</rt></ruby>わせます。2つ以上の「-s」を<ruby>楽<rt>たの</rt></ruby>しく<ruby>発音<rt>はつおん</rt></ruby>しよう！
      </>
    ),
    instructionEn:
      'Combine numbers and shapes ("one square", "two stars"). Gently emphasize the plural -s sound for 2 or more!',
    tipJa: (
      <>
        <ruby>形<rt>かたち</rt></ruby>をタップすると「1, 2, 3…」と<ruby>順番<rt>じゅんばん</rt></ruby>に<ruby>数<rt>かぞ</rt></ruby>えることができます。
      </>
    ),
    tipEn:
      'Tap shapes on the TV (or press Count Along) to stamp 1, 2, 3… aloud when counting larger groups.',
  },
  {
    step: 4,
    theme: {
      border: 'border-violet-400 dark:border-violet-500',
      pillBg: 'bg-violet-500 text-white',
      graphicBg: 'bg-violet-50 dark:bg-violet-950/40 border-violet-200 dark:border-violet-800',
      accentText: 'text-violet-600 dark:text-violet-400',
    },
    graphicIcons: <Sparkles className="w-12 h-12 sm:w-16 sm:h-16 text-violet-500" />,
    badgeJa: 'ステップ 4 · 12分',
    badgeEn: 'Stage 4 · 12 min',
    titleJa: (
      <>
        フルコンボ：<ruby>数<rt>かず</rt></ruby> ＋ <ruby>色<rt>いろ</rt></ruby> ＋ <ruby>形<rt>かたち</rt></ruby>
      </>
    ),
    titleEn: 'Layer 2: Number + Color + Shape',
    instructionJa: (
      <>
        「見て言う」や「聞いて当てる（ミステリーボックス）」で楽しくチャレンジ！みんなが英語で言えたらオープンしよう！
      </>
    ),
    instructionEn:
      'Use See→Say or Hear→Box (Mystery Box)! Students shout or listen to the full phrase ("two blue triangles!") before you reveal.',
    tipJa: (
      <>
        <ruby>小<rt>しょう</rt></ruby>1・<ruby>小<rt>しょう</rt></ruby>2はiPadを使わず、テレビの<ruby>前<rt>まえ</rt></ruby>でみんなで<ruby>声<rt>こえ</rt></ruby>を出すのがいちばん<ruby>盛<rt>も</rt></ruby>り<ruby>上<rt>あ</rt></ruby>がります！
      </>
    ),
    tipEn:
      'For Grade 1 & 2, keeping eyes up on the front TV maximizes speaking energy without iPad setup delays.',
  },
];

interface EigoStepInstructionsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const EigoStepInstructionsModal: React.FC<EigoStepInstructionsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { language, toggleLanguage, t } = useLanguage();
  const { theme, toggleTheme } = useClassroom();
  const [stepIndex, setStepIndex] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const currentSlide = SLIDES[stepIndex];

  const handleNext = useCallback(() => {
    if (stepIndex < SLIDES.length - 1) {
      setStepIndex((i) => i + 1);
    } else {
      onClose();
    }
  }, [stepIndex, onClose]);

  const handlePrev = useCallback(() => {
    setStepIndex((i) => Math.max(0, i - 1));
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setStepIndex(0);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        handlePrev();
      } else if (e.key >= '1' && e.key <= String(SLIDES.length)) {
        e.preventDefault();
        setStepIndex(Number(e.key) - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, handleNext, handlePrev]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('Eigo Step Lesson Guide', 'Eigo Step 授業ガイド')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-[98vw] max-w-[1800px] h-[95vh] max-h-[980px] bg-white dark:bg-slate-900 border-4 sm:border-6 border-amber-400 dark:border-amber-500 rounded-3xl shadow-2xl overflow-hidden flex flex-col p-3 sm:p-5 ${
          isFullscreen ? 'w-screen h-screen max-w-none max-h-none rounded-none' : ''
        }`}
      >
        {/* Header Controls */}
        <div className="flex items-center justify-between gap-2 pb-2 shrink-0">
          <span className={`px-3 py-1 rounded-full text-xs sm:text-sm font-black ${currentSlide.theme.pillBg}`}>
            {language === 'ja' ? currentSlide.badgeJa : currentSlide.badgeEn}
          </span>

          <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
            <button
              type="button"
              onClick={() => setIsFullscreen((f) => !f)}
              className="h-10 w-10 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
              aria-label={t('Toggle expanded modal', '拡大表示')}
            >
              {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
            </button>
            <button
              type="button"
              onClick={toggleLanguage}
              className="h-10 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-black cursor-pointer"
            >
              {language === 'ja' ? 'EN' : '日'}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="h-10 w-10 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 flex items-center justify-center cursor-pointer"
              aria-label={t('Toggle theme', 'テーマ切替')}
            >
              {theme === 'dark' ? <Sun size={18} className="text-amber-400" /> : <Moon size={18} />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-10 w-10 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
              aria-label={t('Close guide', '閉じる')}
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Slide Card Surface */}
        <div
          className={`flex-1 min-h-0 w-full rounded-2xl sm:rounded-3xl border-4 ${currentSlide.theme.border} bg-white dark:bg-slate-900 p-4 sm:p-6 md:p-8 shadow-xl flex flex-col items-center justify-between text-center overflow-y-auto`}
        >
          <div
            className={`w-auto min-w-[200px] max-w-fit px-8 sm:px-12 py-3 sm:py-4 rounded-2xl sm:rounded-3xl border-3 ${currentSlide.theme.border} ${currentSlide.theme.graphicBg} flex items-center justify-center`}
          >
            {currentSlide.graphicIcons}
          </div>

          <div className="max-w-4xl space-y-4 my-auto py-4">
            <h2
              className={`font-black text-slate-900 dark:text-white text-balance ${
                language === 'ja'
                  ? 'text-2xl sm:text-4xl xl:text-5xl leading-snug'
                  : 'text-xl sm:text-3xl xl:text-4xl leading-tight'
              }`}
            >
              {language === 'ja' ? currentSlide.titleJa : currentSlide.titleEn}
            </h2>

            <p className="text-base sm:text-xl xl:text-2xl font-bold text-slate-700 dark:text-slate-200 text-balance leading-relaxed">
              {language === 'ja' ? currentSlide.instructionJa : currentSlide.instructionEn}
            </p>
          </div>

          <div className="w-full max-w-3xl px-4 py-3 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm sm:text-base font-bold text-slate-700 dark:text-slate-300">
            <span className={`font-black mr-2 ${currentSlide.theme.accentText}`}>
              {t('ALT Tip:', '授業のコツ:')}
            </span>
            {language === 'ja' ? currentSlide.tipJa : currentSlide.tipEn}
          </div>
        </div>

        {/* Footer Navigation */}
        <div className="pt-3 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={handlePrev}
            disabled={stepIndex === 0}
            className="h-12 px-4 sm:px-6 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-black text-sm flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronLeft size={18} />
            <span>{t('Back', 'もどる')}</span>
          </button>

          <div className="flex items-center gap-1.5">
            {SLIDES.map((s, idx) => (
              <button
                key={s.step}
                type="button"
                onClick={() => setStepIndex(idx)}
                className={`w-10 h-10 rounded-xl font-black text-sm transition cursor-pointer ${
                  idx === stepIndex
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {s.step}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleNext}
            className="h-12 px-5 sm:px-7 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-sm flex items-center gap-1.5 cursor-pointer shadow-md"
          >
            {stepIndex === SLIDES.length - 1 ? (
              <>
                <Play size={18} />
                <span>{t('Start Lesson', 'スタート')}</span>
              </>
            ) : (
              <>
                <span>{t('Next', 'つぎへ')}</span>
                <ChevronRight size={18} />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
