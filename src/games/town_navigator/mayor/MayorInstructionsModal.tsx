import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Compass,
  Hammer,
  Maximize2,
  MessageCircle,
  Minimize2,
  Moon,
  Plane,
  Play,
  Sun,
  X,
} from 'lucide-react';
import { useClassroom } from '@/context/ClassroomContext';
import { useLanguage } from '@/context/LanguageContext';

interface MayorInstructionsModalProps {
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
      border: 'border-amber-400 dark:border-amber-500',
      pillBg: 'bg-amber-500 text-slate-950',
      graphicBg: 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800',
      accentText: 'text-amber-600 dark:text-amber-400',
    },
    graphicIcons: (
      <div className="flex items-center gap-4 text-amber-600 dark:text-amber-400">
        <Compass className="w-12 h-12 sm:w-14 sm:h-14" />
        <MessageCircle className="w-12 h-12 sm:w-14 sm:h-14" />
      </div>
    ),
    badgeJa: 'ステップ 1 • まちを歩こう',
    badgeEn: 'STEP 1 • WALK & TALK',
    titleJa: (
      <>
        <ruby>住人<rt>じゅうにん</rt></ruby>の<ruby>英語<rt>えいご</rt></ruby>リクエストを<ruby>聞<rt>き</rt></ruby>こう！
      </>
    ),
    titleEn: 'Walk Your Streets & Talk to Residents!',
    instructionJa: (
      <>
        <ruby>市長<rt>しちょう</rt></ruby>になって<ruby>町<rt>まち</rt></ruby>を<ruby>歩<rt>ある</rt></ruby>き、「！」マークの<ruby>住人<rt>じゅうにん</rt></ruby>に<ruby>話<rt>はな</rt></ruby>しかけよう。「restaurant」や「bookstore」など、ほしい<ruby>建物<rt>たてもの</rt></ruby>を<ruby>英語<rt>えいご</rt></ruby>で<ruby>教<rt>おし</rt></ruby>えてくれるよ！
      </>
    ),
    instructionEn:
      'Stroll or ride your bike around town and talk to residents with a "!" bubble. Listen to their English requests to discover what buildings your neighborhood needs!',
    tipJa: (
      <>
        ヒント：<ruby>右上<rt>みぎうえ</rt></ruby>のリクエストをタップすると、<ruby>金色<rt>きんいろ</rt></ruby>の<ruby>光<rt>ひかり</rt></ruby>で<ruby>住人<rt>じゅうにん</rt></ruby>の<ruby>場所<rt>ばしょ</rt></ruby>を<ruby>案内<rt>あんない</rt></ruby>してくれるよ。
      </>
    ),
    tipEn: 'Tip: Tap any quest in the top-right list to shine a golden beacon above that resident!',
  },
  {
    step: 2,
    theme: {
      border: 'border-emerald-400 dark:border-emerald-500',
      pillBg: 'bg-emerald-500 text-slate-950',
      graphicBg: 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800',
      accentText: 'text-emerald-600 dark:text-emerald-400',
    },
    graphicIcons: (
      <div className="flex items-center gap-4 text-emerald-600 dark:text-emerald-400">
        <Hammer className="w-12 h-12 sm:w-14 sm:h-14" />
        <Building2 className="w-12 h-12 sm:w-14 sm:h-14" />
      </div>
    ),
    badgeJa: 'ステップ 2 • 建物を建てよう',
    badgeEn: 'STEP 2 • BUILD & CUSTOMIZE',
    titleJa: (
      <>
        <ruby>上空<rt>じょうくう</rt></ruby>ビルドモードで<ruby>好<rt>す</rt></ruby>きな<ruby>場所<rt>ばしょ</rt></ruby>に<ruby>建設<rt>けんせつ</rt></ruby>！
      </>
    ),
    titleEn: 'Switch to Bird’s-Eye Build View!',
    instructionJa: (
      <>
        「<ruby>建<rt>た</rt></ruby>てる」ボタンで<ruby>上空<rt>じょうくう</rt></ruby>カメラに<ruby>切<rt>き</rt></ruby>りかえ！<ruby>緑色<rt>みどりいろ</rt></ruby>に<ruby>光<rt>ひか</rt></ruby>る<ruby>空<rt>あ</rt></ruby>き<ruby>地<rt>ち</rt></ruby>をタップして、<ruby>お店<rt>みせ</rt></ruby>や<ruby>家<rt>いえ</rt></ruby>を<ruby>建<rt>た</rt></ruby>てよう。<ruby>色<rt>いろ</rt></ruby>や<ruby>向<rt>む</rt></ruby>きも<ruby>自由<rt>じゆう</rt></ruby>に<ruby>変<rt>か</rt></ruby>えられるよ！
      </>
    ),
    instructionEn:
      'Tap "Build View" to lift the camera above your town. Pick a building, aim for a green roadside lot, and tap to build! Rotate entrances or change store colors anytime.',
    tipJa: (
      <>
        ヒント：<ruby>駅<rt>えき</rt></ruby>（Station）は<ruby>町<rt>まち</rt></ruby>の<ruby>外周<rt>がいしゅう</rt></ruby>の<ruby>線路沿<rt>せんろぞ</rt></ruby>いにぴったり<ruby>建<rt>た</rt></ruby>てられるよ！
      </>
    ),
    tipEn: 'Tip: The Train Station snaps right onto the blue trackside bays along the perimeter railway!',
  },
  {
    step: 3,
    theme: {
      border: 'border-indigo-400 dark:border-indigo-500',
      pillBg: 'bg-indigo-500 text-white',
      graphicBg: 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800',
      accentText: 'text-indigo-600 dark:text-indigo-400',
    },
    graphicIcons: (
      <div className="flex items-center gap-3 text-4xl sm:text-5xl">
        <span>🏠</span>
        <span>➡️</span>
        <span>🏯</span>
      </div>
    ),
    badgeJa: 'ステップ 3 • ランクアップ ＆ サンドボックス',
    badgeEn: 'STEP 3 • GROW TO A METROPOLIS',
    titleJa: (
      <>
        <ruby>人口<rt>じんこう</rt></ruby>を<ruby>増<rt>ふ</rt></ruby>やして<ruby>大<rt>おお</rt></ruby>ランドマークを<ruby>解放<rt>かいほう</rt></ruby>！
      </>
    ),
    titleEn: 'Unlock Civic Buildings & Mega-Landmarks!',
    instructionJa: (
      <>
        リクエストをかなえて<ruby>家<rt>いえ</rt></ruby>やアパートを<ruby>増<rt>ふ</rt></ruby>やすと<ruby>町<rt>まち</rt></ruby>がランクアップ！<ruby>動物園<rt>どうぶつえん</rt></ruby>・<ruby>水族館<rt>すいぞくかん</rt></ruby>・<ruby>遊園地<rt>ゆうえんち</rt></ruby>・お<ruby>城<rt>しろ</rt></ruby>まで<ruby>建<rt>た</rt></ruby>てられるよ。<ruby>最初<rt>さいしょ</rt></ruby>から<ruby>全部<rt>ぜんぶ</rt></ruby><ruby>使<rt>つか</rt></ruby>いたいときは「Sandbox」に切替OK！
      </>
    ),
    instructionEn:
      'Fulfill requests and build homes to level up from Rank 1 to Rank 4—unlocking Schools, Hospitals, Stations, Zoos, Aquariums, and Castles! Or switch to Sandbox Mode to unlock everything instantly.',
    tipJa: (
      <>
        ヒント：スタジアムの<ruby>隣<rt>となり</rt></ruby>がにぎやかすぎるときは、<ruby>公園<rt>こうえん</rt></ruby>や<ruby>花屋<rt>はなや</rt></ruby>を<ruby>置<rt>お</rt></ruby>いて<ruby>住人<rt>じゅうにん</rt></ruby>を<ruby>笑顔<rt>えがお</rt></ruby>にしよう！
      </>
    ),
    tipEn: 'Tip: If a Stadium makes a neighbor’s house noisy, add a Park or Flower Shop nearby to boost Happiness!',
  },
  {
    step: 4,
    theme: {
      border: 'border-sky-400 dark:border-sky-500',
      pillBg: 'bg-sky-500 text-white',
      graphicBg: 'bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800',
      accentText: 'text-sky-600 dark:text-sky-400',
    },
    graphicIcons: (
      <div className="flex items-center gap-4 text-sky-600 dark:text-sky-400">
        <Compass className="w-12 h-12 sm:w-14 sm:h-14" />
        <Plane className="w-12 h-12 sm:w-14 sm:h-14" />
      </div>
    ),
    badgeJa: 'ステップ 4 • セーブしてあそぶ！',
    badgeEn: 'STEP 4 • EXPLORE & FLY YOUR TOWN!',
    titleJa: (
      <>
        つくった<ruby>町<rt>まち</rt></ruby>で<ruby>道案内<rt>みちあんない</rt></ruby>や<ruby>飛行機<rt>ひこうき</rt></ruby>フライト！
      </>
    ),
    titleEn: 'Save, Share & Fly Over Your Own Town!',
    instructionJa: (
      <>
        セーブした<ruby>町<rt>まち</rt></ruby>はそのまま「3D<ruby>道案内<rt>みちあんない</rt></ruby>」や「3Dスカイラリー」で<ruby>遊<rt>あそ</rt></ruby>べるよ！コードで友だちと<ruby>町<rt>まち</rt></ruby>を<ruby>交換<rt>こうかん</rt></ruby>することもできるよ！
      </>
    ),
    instructionEn:
      'Save your creation and jump straight into 3D Town Navigator to practice English directions—or launch 3D Sky Rally to fly an airplane right over the town you built!',
    tipJa: (
      <>
        ヒント：<ruby>交差点<rt>こうさてん</rt></ruby>の<ruby>看板<rt>かんばん</rt></ruby>（「<ruby>駅前<rt>えきまえ</rt></ruby>」「お<ruby>城前<rt>しろまえ</rt></ruby>」など）も、あなたが<ruby>建<rt>た</rt></ruby>てた<ruby>場所<rt>ばしょ</rt></ruby>に合わせて<ruby>自動<rt>じどう</rt></ruby>で<ruby>変<rt>か</rt></ruby>わるよ！
      </>
    ),
    tipEn: 'Tip: Street intersection signs automatically rename themselves after the landmarks you place!',
  },
];

export const MayorInstructionsModal: React.FC<MayorInstructionsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { language: lang, setLanguage } = useLanguage();
  const { theme, toggleTheme } = useClassroom();
  const [idx, setIdx] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setIdx(0);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        setIdx((p) => Math.max(0, p - 1));
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        setIdx((p) => {
          if (p >= SLIDES.length - 1) {
            onClose();
            return p;
          }
          return p + 1;
        });
      } else if (e.key >= '1' && e.key <= String(SLIDES.length)) {
        setIdx(Number(e.key) - 1);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const currentSlide = SLIDES[idx];
  const isLast = idx === SLIDES.length - 1;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className={`${
          isFullscreen
            ? 'w-screen h-screen rounded-none'
            : 'w-[98vw] max-w-[1400px] h-[92vh] max-h-[820px] rounded-3xl'
        } bg-white dark:bg-slate-900 border-4 sm:border-6 border-amber-400 dark:border-amber-500 shadow-2xl overflow-hidden flex flex-col text-slate-900 dark:text-white`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className={`px-3 py-1 rounded-full font-black text-xs whitespace-nowrap ${currentSlide.theme.pillBg}`}>
              {lang === 'ja' ? currentSlide.badgeJa : currentSlide.badgeEn}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
            <button
              type="button"
              onClick={() => setLanguage(lang === 'ja' ? 'en' : 'ja')}
              className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 font-black text-xs cursor-pointer"
            >
              {lang === 'ja' ? 'EN' : '日'}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="h-9 w-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setIsFullscreen((f) => !f)}
              className="h-9 w-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
              aria-label="Toggle fullscreen"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-9 w-9 rounded-xl bg-slate-200 dark:bg-slate-700 flex items-center justify-center cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Slide Body */}
        <div className="flex-1 min-h-0 p-3 sm:p-5">
          <div
            className={`w-full h-full rounded-2xl sm:rounded-3xl border-4 ${currentSlide.theme.border} bg-white dark:bg-slate-900 p-4 sm:p-6 shadow-xl flex flex-col items-center justify-between text-center overflow-y-auto`}
          >
            <div
              className={`w-auto min-w-[200px] max-w-fit px-8 sm:px-12 py-3 rounded-2xl sm:rounded-3xl border-2 ${currentSlide.theme.graphicBg}`}
            >
              {currentSlide.graphicIcons}
            </div>

            <div className="max-w-3xl space-y-3 my-auto py-3">
              <h2
                className={`font-black text-balance leading-tight ${
                  lang === 'ja'
                    ? 'text-2xl sm:text-4xl'
                    : 'text-xl sm:text-3xl'
                }`}
              >
                {lang === 'ja' ? currentSlide.titleJa : currentSlide.titleEn}
              </h2>
              <p className="text-sm sm:text-lg font-bold text-slate-600 dark:text-slate-300 leading-relaxed text-balance">
                {lang === 'ja' ? currentSlide.instructionJa : currentSlide.instructionEn}
              </p>
            </div>

            <div
              className={`w-full max-w-3xl rounded-2xl px-4 py-2.5 text-xs sm:text-sm font-black bg-slate-100 dark:bg-slate-800/80 ${currentSlide.theme.accentText}`}
            >
              {lang === 'ja' ? currentSlide.tipJa : currentSlide.tipEn}
            </div>
          </div>
        </div>

        {/* Footer Navigation */}
        <div className="px-4 sm:px-6 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setIdx((p) => Math.max(0, p - 1))}
            disabled={idx === 0}
            className="h-11 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 disabled:opacity-40 font-black text-sm flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{lang === 'ja' ? 'もどる' : 'Back'}</span>
          </button>

          <div className="flex items-center gap-2">
            {SLIDES.map((s, i) => (
              <button
                key={s.step}
                type="button"
                onClick={() => setIdx(i)}
                className={`h-9 w-9 rounded-full font-black text-xs transition cursor-pointer ${
                  i === idx
                    ? 'bg-amber-500 text-slate-950 scale-110 shadow'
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
              if (isLast) onClose();
              else setIdx((p) => p + 1);
            }}
            className="h-11 px-5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-sm flex items-center gap-1.5 shadow cursor-pointer"
          >
            {isLast ? <Play className="w-4 h-4 fill-current" /> : null}
            <span>
              {isLast
                ? lang === 'ja'
                  ? 'スタート！'
                  : 'Play!'
                : lang === 'ja'
                ? 'つぎへ'
                : 'Next'}
            </span>
            {!isLast ? <ArrowRight className="w-4 h-4" /> : null}
          </button>
        </div>
      </div>
    </div>
  );
};
