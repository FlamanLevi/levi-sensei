import React, { useEffect, useState } from 'react';
import {
  X,
  Maximize2,
  Minimize2,
  Sun,
  Moon,
  ArrowLeft,
  ArrowRight,
  Play,
  Smartphone,
  Utensils,
  Sparkles,
  Mic,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useClassroom } from '@/context/ClassroomContext';

interface ParfaitPizzaInstructionsModalProps {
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
      border: 'border-rose-400 dark:border-rose-500',
      pillBg: 'bg-rose-500 text-white',
      graphicBg: 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800',
      accentText: 'text-rose-600 dark:text-rose-400',
    },
    graphicIcons: (
      <div className="flex items-center gap-4 text-5xl sm:text-6xl">
        <span>📱</span>
        <Smartphone className="w-12 h-12 text-rose-500" />
        <span>🍨🍕</span>
      </div>
    ),
    badgeJa: 'ステップ 1',
    badgeEn: 'STEP 1',
    titleJa: (
      <>
        iPadで<ruby>参加<rt>さんか</rt></ruby>してメニューをえらぼう！
      </>
    ),
    titleEn: 'Join on iPad & Pick Parfait or Pizza!',
    instructionJa: (
      <>
        テレビのQRコード・4けたPIN・またはポータルの「ゲームに<ruby>参加<rt>さんか</rt></ruby>」ボタンからルームに入ると、すぐにパフェかピザをえらべます。
      </>
    ),
    instructionEn:
      'Scan the QR code, enter the 4-digit PIN, or tap the live room banner on your iPad. You jump straight into choosing a Parfait or Pizza!',
    tipJa: (
      <>
        <ruby>先生<rt>せんせい</rt></ruby>は<ruby>画面上<rt>がめんじょう</rt></ruby>のボタンで「パフェのみ」「ピザのみ」「りょうほう」をいつでも<ruby>切<rt>き</rt></ruby>りかえられます。
      </>
    ),
    tipEn: 'Teachers can switch between Both, Parfait Only, or Pizza Only anytime from the top bar.',
  },
  {
    step: 2,
    theme: {
      border: 'border-amber-400 dark:border-amber-500',
      pillBg: 'bg-amber-500 text-slate-950',
      graphicBg: 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800',
      accentText: 'text-amber-600 dark:text-amber-400',
    },
    graphicIcons: (
      <div className="flex items-center gap-4 text-5xl sm:text-6xl">
        <span>🍓</span>
        <Utensils className="w-12 h-12 text-amber-500" />
        <span>🍅🫑</span>
      </div>
    ),
    badgeJa: 'ステップ 2',
    badgeEn: 'STEP 2',
    titleJa: (
      <>
        3Dでトッピングをのせて<ruby>注文<rt>ちゅうもん</rt></ruby>しよう！
      </>
    ),
    titleEn: 'Add Toppings in 3D & Submit Your Order!',
    instructionJa: (
      <>
        すきな<ruby>果物<rt>くだもの</rt></ruby>や<ruby>野菜<rt>やさい</rt></ruby>をタップしてオリジナルりょうりを<ruby>作<rt>つく</rt></ruby>り、「<ruby>注文<rt>ちゅうもん</rt></ruby>をだす」をおすと、テレビの3Dカウンターにぽんっと<ruby>並<rt>なら</rt></ruby>びます！
      </>
    ),
    instructionEn:
      'Tap fruits or vegetables to build your 3D creation, spin it around, and tap Submit Order. Your dish pops right onto the Front TV 3D café shelves!',
    tipJa: (
      <>
        「I want strawberries, bananas, please!」と<ruby>英語<rt>えいご</rt></ruby>をつぶやきながらえらぶと<ruby>練習<rt>れんしゅう</rt></ruby>になるよ！
      </>
    ),
    tipEn: 'Encourage students to whisper the English names as they add each topping!',
  },
  {
    step: 3,
    theme: {
      border: 'border-emerald-400 dark:border-emerald-500',
      pillBg: 'bg-emerald-500 text-white',
      graphicBg: 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800',
      accentText: 'text-emerald-600 dark:text-emerald-400',
    },
    graphicIcons: (
      <div className="flex items-center gap-4 text-5xl sm:text-6xl">
        <span>🎲</span>
        <Sparkles className="w-12 h-12 text-emerald-500" />
        <Mic className="w-12 h-12 text-amber-500" />
      </div>
    ),
    badgeJa: 'ステップ 3',
    badgeEn: 'STEP 3',
    titleJa: (
      <>
        スポットライトで<ruby>英語<rt>えいご</rt></ruby>スピーチ！
      </>
    ),
    titleEn: 'Spotlight Reveal & English Presentation!',
    instructionJa: (
      <>
        カウンターのりょうりをクリックするか「ランダムにえらぶ」をおすと、テレビに<ruby>豪華<rt>ごうか</rt></ruby>な3Dでアップ<ruby>表示<rt>ひょうじ</rt></ruby>！えらばれた<ruby>人<rt>ひと</rt></ruby>はiPadの台本を<ruby>見<rt>み</rt></ruby>ながら<ruby>立<rt>た</rt></ruby>って<ruby>発表<rt>はっぴょう</rt></ruby>しよう！
      </>
    ),
    instructionEn:
      'Click any dish on the 3D shelves or press Random Pick to unveil it in full gourmet 3D! The chosen student stands up and presents using the script on their iPad.',
    tipJa: (
      <>
        ランダムボタンは<ruby>発表<rt>はっぴょう</rt></ruby>ずみの<ruby>人<rt>ひと</rt></ruby>を<ruby>自動<rt>じどう</rt></ruby>でスキップ！スピーチ<ruby>形式<rt>けいしき</rt></ruby>は「<ruby>自己紹介<rt>じこしょうかい</rt></ruby>」と「What do you want? Q&amp;A」を<ruby>切<rt>き</rt></ruby>りかえられます。
      </>
    ),
    tipEn: 'Random Pick automatically skips students who already presented. Switch between Solo Intro and "What do you want?" Q&A scripts anytime.',
  },
];

export const ParfaitPizzaInstructionsModal: React.FC<ParfaitPizzaInstructionsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { language, setLanguage } = useLanguage();
  const { theme, toggleTheme } = useClassroom();
  const isDarkMode = theme === 'dark';
  const [slideIdx, setSlideIdx] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const isJa = language === 'ja';
  const currentSlide = SLIDES[slideIdx] || SLIDES[0];

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        setSlideIdx((p) => Math.max(0, p - 1));
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (slideIdx >= SLIDES.length - 1) {
          onClose();
        } else {
          setSlideIdx((p) => Math.min(SLIDES.length - 1, p + 1));
        }
      } else if (e.key >= '1' && e.key <= String(SLIDES.length)) {
        setSlideIdx(Number(e.key) - 1);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, slideIdx, onClose]);

  if (!isOpen) return null;

  const toggleFs = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="w-[98vw] max-w-[1800px] h-[95vh] max-h-[980px] bg-white dark:bg-slate-900 border-4 sm:border-6 border-amber-400 dark:border-amber-500 rounded-3xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 sm:px-6 py-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="min-w-0 flex-1 truncate flex items-center gap-2">
            <span className="text-xl sm:text-2xl">🍨🍕</span>
            <h2 className="text-base sm:text-xl font-black text-slate-900 dark:text-white truncate">
              {isJa ? (
                <>
                  3Dパフェ＆ピザ<ruby>工房<rt>こうぼう</rt></ruby>のあそびかた
                </>
              ) : (
                'How to Play — 3D Parfait & Pizza Studio'
              )}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
            <button
              type="button"
              onClick={() => setLanguage(isJa ? 'en' : 'ja')}
              className="h-9 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-black text-slate-800 dark:text-slate-100"
            >
              {isJa ? 'EN' : '日'}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="h-9 w-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-amber-300"
            >
              {isDarkMode ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <button
              type="button"
              onClick={toggleFs}
              className="h-9 w-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200"
            >
              {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-9 w-9 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 flex items-center justify-center"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Slide Body */}
        <div className="flex-1 p-3 sm:p-5 overflow-hidden">
          <div
            className={`w-full h-full rounded-2xl sm:rounded-3xl border-4 ${currentSlide.theme.border} bg-white dark:bg-slate-900 p-4 sm:p-6 shadow-xl flex flex-col items-center justify-between text-center overflow-y-auto`}
          >
            <div className="flex flex-col items-center gap-3">
              <span
                className={`px-4 py-1 rounded-full text-xs sm:text-sm font-black tracking-wider ${currentSlide.theme.pillBg}`}
              >
                {isJa ? currentSlide.badgeJa : currentSlide.badgeEn}
              </span>
              <div
                className={`w-auto min-w-[200px] max-w-fit px-8 sm:px-12 py-2.5 sm:py-3.5 rounded-2xl sm:rounded-3xl border-3 ${currentSlide.theme.border} ${currentSlide.theme.graphicBg}`}
              >
                {currentSlide.graphicIcons}
              </div>
            </div>

            <div className="max-w-4xl space-y-3 sm:space-y-4 my-2">
              <h3
                className={`font-black text-slate-900 dark:text-white text-balance leading-tight ${
                  isJa ? 'text-2xl sm:text-4xl xl:text-5xl' : 'text-xl sm:text-3xl xl:text-4xl'
                }`}
              >
                {isJa ? currentSlide.titleJa : currentSlide.titleEn}
              </h3>
              <p
                className={`font-bold text-slate-700 dark:text-slate-200 text-balance leading-relaxed ${
                  isJa ? 'text-lg sm:text-2xl' : 'text-base sm:text-xl'
                }`}
              >
                {isJa ? currentSlide.instructionJa : currentSlide.instructionEn}
              </p>
            </div>

            <div
              className={`w-full max-w-3xl rounded-2xl border-2 px-4 py-3 text-sm sm:text-lg font-bold ${currentSlide.theme.graphicBg} ${currentSlide.theme.accentText}`}
            >
              💡 {isJa ? currentSlide.tipJa : currentSlide.tipEn}
            </div>
          </div>
        </div>

        {/* Footer Navigation */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 border-t border-slate-200 dark:border-slate-800 shrink-0">
          <button
            type="button"
            disabled={slideIdx === 0}
            onClick={() => setSlideIdx((p) => Math.max(0, p - 1))}
            className="h-12 px-5 rounded-2xl font-black text-sm sm:text-base bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-white disabled:opacity-40 flex items-center gap-2"
          >
            <ArrowLeft size={18} />
            <span>{isJa ? 'もどる' : 'Back'}</span>
          </button>

          <div className="flex items-center gap-2">
            {SLIDES.map((s, idx) => (
              <button
                key={s.step}
                type="button"
                onClick={() => setSlideIdx(idx)}
                className={`w-10 h-10 rounded-full font-black text-sm transition-all ${
                  idx === slideIdx
                    ? 'bg-amber-500 text-slate-950 scale-110 shadow-md'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {s.step}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              if (slideIdx >= SLIDES.length - 1) {
                onClose();
              } else {
                setSlideIdx((p) => p + 1);
              }
            }}
            className="h-12 px-6 rounded-2xl font-black text-sm sm:text-base bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg flex items-center gap-2"
          >
            {slideIdx >= SLIDES.length - 1 ? (
              <>
                <Play size={18} />
                <span>{isJa ? 'スタート！' : 'Start!'}</span>
              </>
            ) : (
              <>
                <span>{isJa ? 'つぎへ' : 'Next'}</span>
                <ArrowRight size={18} />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
