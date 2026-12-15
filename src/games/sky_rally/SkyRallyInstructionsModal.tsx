import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Maximize2,
  Minimize2,
  Moon,
  Play,
  Sun,
  X,
  Plane,
  Compass,
  Zap,
  Users,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useClassroom } from '@/context/ClassroomContext';

interface SkyRallyInstructionsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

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
      graphicBg: 'bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800',
      accentText: 'text-sky-600 dark:text-sky-400',
    },
    graphicIcons: (
      <div className="flex items-center gap-4 text-4xl sm:text-5xl">
        <Plane className="w-12 h-12 text-sky-500" />
        <span>🕹️</span>
        <span>🔊</span>
      </div>
    ),
    badgeJa: 'ステップ 1 / そうじゅう',
    badgeEn: 'STEP 1 / FLIGHT CONTROLS',
    titleJa: (
      <>
        <ruby>英語<rt>えいご</rt></ruby>を<ruby>聞<rt>き</rt></ruby>いて<ruby>空<rt>そら</rt></ruby>を<ruby>飛<rt>と</rt></ruby>ぼう！
      </>
    ),
    titleEn: 'Listen to the English & Steer Your Plane!',
    instructionJa: (
      <>
        <ruby>左<rt>ひだり</rt></ruby>のスティック（または<ruby>矢印<rt>やじるし</rt></ruby>キー）で<ruby>左右<rt>さゆう</rt></ruby>・<ruby>上下<rt>じょうげ</rt></ruby>に<ruby>飛<rt>と</rt></ruby>びます。<ruby>手<rt>て</rt></ruby>をはなすと<ruby>自動<rt>じどう</rt></ruby>でまっすぐ<ruby>安定<rt>あんてい</rt></ruby>するので<ruby>安心<rt>あんしん</rt></ruby>！
      </>
    ),
    instructionEn:
      'Use the left thumbstick (or Arrow/WASD keys) to bank left, right, up, and down. Let go and your wings auto-level smoothly!',
    tipJa: (
      <>
        「🔊 きく」ボタン（または R キー）で、いつでも<ruby>英語<rt>えいご</rt></ruby>をもう<ruby>一度<rt>いちど</rt></ruby><ruby>聞<rt>き</rt></ruby>けます。
      </>
    ),
    tipEn: 'Tap the AUDIO button (or press R) anytime to hear the English prompt again.',
  },
  {
    step: 2,
    theme: {
      border: 'border-emerald-400 dark:border-emerald-500',
      pillBg: 'bg-emerald-500 text-slate-950',
      graphicBg: 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800',
      accentText: 'text-emerald-600 dark:text-emerald-400',
    },
    graphicIcons: (
      <div className="flex items-center gap-4 text-4xl sm:text-5xl">
        <Compass className="w-12 h-12 text-emerald-500" />
        <span>⭕</span>
        <span>🏙️</span>
      </div>
    ),
    badgeJa: 'ステップ 2 / 2つのモード',
    badgeEn: 'STEP 2 / CORRIDOR & ALL-RANGE',
    titleJa: (
      <>
        スカイハイウェイ ＆ オールレンジ<ruby>争奪戦<rt>そうだつせん</rt></ruby>
      </>
    ),
    titleEn: 'Corridor Skyway & 360° All-Range Arena!',
    instructionJa: (
      <>
        「スカイハイウェイ」は<ruby>前<rt>まえ</rt></ruby>に<ruby>並<rt>なら</rt></ruby>ぶリングをくぐるレース！「オールレンジ」は3Dの<ruby>街<rt>まち</rt></ruby>の<ruby>上空<rt>じょうくう</rt></ruby>を360°<ruby>自由<rt>じゆう</rt></ruby>に<ruby>飛<rt>と</rt></ruby>んで<ruby>正解<rt>せいかい</rt></ruby>リングを<ruby>探<rt>さが</rt></ruby>します。
      </>
    ),
    instructionEn:
      'Fly forward through sky-gates in Corridor Rally, or roam freely in 360° All-Range Mode over the 3D Town to find the matching beacon first!',
    tipJa: (
      <>
        オールレンジでは「↻ Uターン」ボタンでカッコよく180°<ruby>方向転換<rt>ほうこうてんかん</rt></ruby>できるよ！
      </>
    ),
    tipEn: 'In All-Range Mode, tap U-TURN (or press U / Shift) for an instant 180° fighter flip!',
  },
  {
    step: 3,
    theme: {
      border: 'border-amber-400 dark:border-amber-500',
      pillBg: 'bg-amber-500 text-slate-950',
      graphicBg: 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800',
      accentText: 'text-amber-600 dark:text-amber-400',
    },
    graphicIcons: (
      <div className="flex items-center gap-4 text-4xl sm:text-5xl">
        <Zap className="w-12 h-12 text-amber-500" />
        <span>✨</span>
        <span>💨</span>
      </div>
    ),
    badgeJa: 'ステップ 3 / ブースト＆コンボ',
    badgeEn: 'STEP 3 / BOOST & TURBULENCE',
    titleJa: (
      <>
        <ruby>正解<rt>せいかい</rt></ruby>リングでターボブースト！
      </>
    ),
    titleEn: 'Hit the Right Ring for Turbo Boost!',
    instructionJa: (
      <>
        <ruby>正解<rt>せいかい</rt></ruby>リングをくぐるとコンボ<ruby>得点<rt>とくてん</rt></ruby>＆アフターバーナー<ruby>加速<rt>かそく</rt></ruby>！まちがえると<ruby>雲<rt>くも</rt></ruby>（らんきりゅう）で2.3<ruby>秒<rt>びょう</rt></ruby>スピードダウンするよ。
      </>
    ),
    instructionEn:
      'Flying through the right ring triggers an afterburner boost, barrel roll, and streak multiplier! Wrong rings hit a harmless turbulence cloud slowdown.',
    tipJa: (
      <>
        あせらず<ruby>英語<rt>えいご</rt></ruby>とイラストを<ruby>確認<rt>かくにん</rt></ruby>してからくぐるのが<ruby>高得点<rt>こうとくてん</rt></ruby>のコツ！
      </>
    ),
    tipEn: 'Listen carefully before diving in—keeping your streak alive multiplies every ring!',
  },
  {
    step: 4,
    theme: {
      border: 'border-indigo-400 dark:border-indigo-500',
      pillBg: 'bg-indigo-600 text-white',
      graphicBg: 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200 dark:border-indigo-800',
      accentText: 'text-indigo-600 dark:text-indigo-400',
    },
    graphicIcons: (
      <div className="flex items-center gap-4 text-4xl sm:text-5xl">
        <Users className="w-12 h-12 text-indigo-500" />
        <span>📺</span>
        <span>🏆</span>
      </div>
    ),
    badgeJa: 'ステップ 4 / みんなでフライト',
    badgeEn: 'STEP 4 / LIVE CLASS SQUADRON',
    titleJa: (
      <>
        クラスみんなで<ruby>大空<rt>おおぞら</rt></ruby>マルチプレイ！
      </>
    ),
    titleEn: 'Fly Together Live With Your Whole Class!',
    instructionJa: (
      <>
        <ruby>先生<rt>せんせい</rt></ruby>のテレビにクラス<ruby>全員<rt>ぜんいん</rt></ruby>の<ruby>飛行機<rt>ひこうき</rt></ruby>が<ruby>登場<rt>とうじょう</rt></ruby>！だれかが1<ruby>番<rt>ばん</rt></ruby>のりすると4<ruby>秒間<rt>びょうかん</rt></ruby>のゴールドチャンスが<ruby>始<rt>はじ</rt></ruby>まります。
      </>
    ),
    instructionEn:
      'Watch the whole class squadron fly together on the front TV! In Closing-Window mode, First-Strike opens a 4-second golden bonus window for everyone else.',
    tipJa: (
      <>
        お<ruby>気<rt>き</rt></ruby>に<ruby>入<rt>い</rt></ruby>りの<ruby>機体<rt>きたい</rt></ruby>（ジェット・プロペラ・<ruby>紙<rt>かみ</rt></ruby><ruby>飛行機<rt>ひこうき</rt></ruby>）とカラーを<ruby>選<rt>えら</rt></ruby>んで<ruby>出発<rt>しゅっぱつ</rt></ruby>しよう！
      </>
    ),
    tipEn: 'Pick your favorite Jet, Prop Plane, or Paper Airplane livery in the hangar and take off!',
  },
];

export const SkyRallyInstructionsModal: React.FC<SkyRallyInstructionsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { language, setLanguage } = useLanguage();
  const { theme, toggleTheme } = useClassroom();
  const [stepIdx, setStepIdx] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const isJa = language === 'ja';
  const currentSlide = SLIDES[stepIdx] || SLIDES[0];

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        setStepIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        setStepIdx((i) => {
          if (i >= SLIDES.length - 1) {
            onClose();
            return i;
          }
          return i + 1;
        });
      } else if (/^[1-4]$/.test(e.key)) {
        setStepIdx(Number(e.key) - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const toggleFs = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 select-none">
      <div className="w-[98vw] max-w-[1800px] h-[95vh] max-h-[980px] bg-white dark:bg-slate-900 border-4 sm:border-6 border-amber-400 dark:border-amber-500 rounded-3xl shadow-2xl overflow-hidden flex flex-col text-slate-900 dark:text-white">
        {/* Top Bar */}
        <div className="px-4 sm:px-6 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="font-black text-base sm:text-xl truncate min-w-0 flex-1">
            {isJa ? (
              <>
                ✈️ スカイラリー3D <ruby>遊<rt>あそ</rt></ruby>び<ruby>方<rt>かた</rt></ruby>ガイド
              </>
            ) : (
              '✈️ Sky Rally 3D — How to Play'
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
            <button
              type="button"
              onClick={toggleFs}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
              aria-label="Toggle Fullscreen"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setLanguage(isJa ? 'en' : 'ja')}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-black text-xs hover:bg-slate-200 dark:hover:bg-slate-700 transition"
            >
              {isJa ? 'EN' : '日'}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
              aria-label="Toggle Theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 hover:bg-rose-200 transition"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Slide Content */}
        <div className="flex-1 p-3 sm:p-5 overflow-hidden">
          <div
            className={`w-full h-full rounded-2xl sm:rounded-3xl border-4 ${currentSlide.theme.border} bg-white dark:bg-slate-900 p-4 sm:p-6 md:p-8 shadow-xl flex flex-col items-center justify-between text-center overflow-y-auto`}
          >
            <div className="flex flex-col items-center gap-3">
              <span className={`px-4 py-1 rounded-full font-black text-xs sm:text-sm ${currentSlide.theme.pillBg}`}>
                {isJa ? currentSlide.badgeJa : currentSlide.badgeEn}
              </span>
              <div
                className={`w-auto min-w-[200px] max-w-fit px-8 sm:px-12 py-3 rounded-2xl sm:rounded-3xl border-3 ${currentSlide.theme.border} ${currentSlide.theme.graphicBg}`}
              >
                {currentSlide.graphicIcons}
              </div>
            </div>

            <div className="max-w-4xl space-y-4 my-3">
              <h3
                className={`font-black text-balance leading-snug ${
                  isJa ? 'text-2xl sm:text-4xl xl:text-5xl' : 'text-xl sm:text-3xl xl:text-4xl'
                }`}
              >
                {isJa ? currentSlide.titleJa : currentSlide.titleEn}
              </h3>
              <p className="text-base sm:text-xl xl:text-2xl font-bold text-slate-600 dark:text-slate-300 text-balance leading-relaxed">
                {isJa ? currentSlide.instructionJa : currentSlide.instructionEn}
              </p>
            </div>

            <div className="w-full max-w-3xl rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 px-5 py-3 text-sm sm:text-lg font-bold">
              <span className={`font-black mr-2 ${currentSlide.theme.accentText}`}>💡 TIP:</span>
              {isJa ? currentSlide.tipJa : currentSlide.tipEn}
            </div>
          </div>
        </div>

        {/* Footer Nav */}
        <div className="px-4 sm:px-6 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            disabled={stepIdx === 0}
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            className="h-12 px-4 sm:px-5 rounded-xl bg-slate-100 dark:bg-slate-800 disabled:opacity-40 font-black flex items-center gap-2 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{isJa ? 'もどる' : 'Back'}</span>
          </button>

          <div className="flex items-center gap-2">
            {SLIDES.map((s, idx) => (
              <button
                key={s.step}
                type="button"
                onClick={() => setStepIdx(idx)}
                className={`w-10 h-10 rounded-xl font-black text-sm transition ${
                  idx === stepIdx
                    ? 'bg-amber-400 text-slate-950 shadow-md scale-105'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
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
            className="h-12 px-5 sm:px-6 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white font-black flex items-center gap-2 shadow-lg transition"
          >
            <span>
              {stepIdx >= SLIDES.length - 1
                ? isJa
                  ? 'とじる'
                  : 'Ready!'
                : isJa
                ? 'つぎへ'
                : 'Next'}
            </span>
            {stepIdx >= SLIDES.length - 1 ? <Play className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
};
