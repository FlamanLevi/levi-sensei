import React, { useEffect } from 'react';
import { X, Eye, EyeOff, Volume2, VolumeX, Palette, Hash, Keyboard, Sun, Moon } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useClassroom } from '@/context/ClassroomContext';
import { CountRange } from './lessonEngine';

interface EigoStepSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  maxCount: CountRange;
  onChangeMaxCount: (range: CountRange) => void;
  hideWords: boolean;
  onToggleHideWords: () => void;
  speechEnabled: boolean;
  onToggleSpeech: () => void;
  neutralStage3Shapes: boolean;
  onToggleNeutralStage3Shapes: () => void;
}

export const EigoStepSettingsModal: React.FC<EigoStepSettingsModalProps> = ({
  isOpen,
  onClose,
  maxCount,
  onChangeMaxCount,
  hideWords,
  onToggleHideWords,
  speechEnabled,
  onToggleSpeech,
  neutralStage3Shapes,
  onToggleNeutralStage3Shapes,
}) => {
  const { t, language, toggleLanguage } = useLanguage();
  const { theme, toggleTheme } = useClassroom();

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="eigo-step-settings-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[92dvh] overflow-y-auto bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 rounded-3xl shadow-2xl p-5 sm:p-7">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <p className="text-xs font-black uppercase tracking-wider text-blue-600 dark:text-blue-400">
              {t('Eigo Step · Teacher Controls', 'Eigo Step・先生用設定')}
            </p>
            <h2
              id="eigo-step-settings-title"
              className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white truncate"
            >
              {t('Lesson Board Settings', <>レッスンボード<ruby>設定<rt>せってい</rt></ruby></>)}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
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
              aria-label={t('Toggle theme', 'テーマ切替')}
              className="h-10 w-10 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 flex items-center justify-center cursor-pointer"
            >
              {theme === 'dark' ? <Sun size={18} className="text-amber-400" /> : <Moon size={18} />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('Close settings', '閉じる')}
              className="h-10 w-10 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* 2-Column Landscape Settings Grid */}
        <div className="py-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Number Range */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center gap-2 text-slate-900 dark:text-white font-black text-sm">
              <Hash size={18} className="text-blue-500" />
              <span>{t('Counting Range', <><ruby>数<rt>かず</rt></ruby>のはんい</>)}</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {t(
                'Start Grade 1 classes with 1–5 or 1–10; unlock 1–20 for confident classes.',
                '小1は1–5や1–10からスタートし、慣れたら1–20に挑戦しましょう。'
              )}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {([5, 10, 20] as CountRange[]).map((range) => (
                <button
                  key={range}
                  type="button"
                  onClick={() => onChangeMaxCount(range)}
                  aria-pressed={maxCount === range}
                  className={`h-12 rounded-xl font-black text-sm border-2 transition cursor-pointer tabular-nums ${
                    maxCount === range
                      ? 'bg-blue-600 border-blue-500 text-white shadow-md'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-blue-400'
                  }`}
                >
                  1–{range}
                </button>
              ))}
            </div>
          </div>

          {/* Oral-First & Voice */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center gap-2 text-slate-900 dark:text-white font-black text-sm">
              {hideWords ? <EyeOff size={18} className="text-amber-500" /> : <Eye size={18} className="text-blue-500" />}
              <span>{t('Oral-First & Audio', <>文字<ruby>表示<rt>ひょうじ</rt></ruby>と<ruby>音声<rt>おんせい</rt></ruby></>)}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onToggleHideWords}
                aria-pressed={hideWords}
                className={`h-12 px-3 rounded-xl border-2 font-bold text-xs flex items-center justify-between transition cursor-pointer ${
                  hideWords
                    ? 'bg-amber-500/15 border-amber-500 text-amber-700 dark:text-amber-300'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  {hideWords ? <EyeOff size={16} /> : <Eye size={16} />}
                  <span>{t('Hide Words', '文字を隠す')}</span>
                </span>
                <span className="font-black">{hideWords ? 'ON' : 'OFF'}</span>
              </button>

              <button
                type="button"
                onClick={onToggleSpeech}
                aria-pressed={speechEnabled}
                className={`h-12 px-3 rounded-xl border-2 font-bold text-xs flex items-center justify-between transition cursor-pointer ${
                  speechEnabled
                    ? 'bg-blue-500/15 border-blue-500 text-blue-700 dark:text-blue-300'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  {speechEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
                  <span>{t('English Voice', '英語音声')}</span>
                </span>
                <span className="font-black">{speechEnabled ? 'ON' : 'OFF'}</span>
              </button>
            </div>
          </div>

          {/* Stage 3 Neutral Shapes */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center gap-2 text-slate-900 dark:text-white font-black text-sm">
              <Palette size={18} className="text-emerald-500" />
              <span>{t('Stage 3 Shape Color', 'ステージ3の形の色')}</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {t(
                'Use neutral charcoal shapes in Stage 3 (Number + Shape) so students focus on "two stars" without shouting a color.',
                'ステージ3（数＋形）では落ち着いたチャコール色を使い、色の名前を混ぜずに「two stars」に集中できます。'
              )}
            </p>
            <button
              type="button"
              onClick={onToggleNeutralStage3Shapes}
              aria-pressed={neutralStage3Shapes}
              className={`w-full h-12 px-4 rounded-xl border-2 font-bold text-xs flex items-center justify-between transition cursor-pointer ${
                neutralStage3Shapes
                  ? 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              <span>{t('Neutral Charcoal Shapes (Stage 3)', 'ステージ3をニュートラル色にする')}</span>
              <span className="font-black">{neutralStage3Shapes ? 'ON' : 'OFF'}</span>
            </button>
          </div>

          {/* Presenter Clicker & Keyboard Shortcuts */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center gap-2 text-slate-900 dark:text-white font-black text-sm">
              <Keyboard size={18} className="text-violet-500" />
              <span>{t('Presenter & Keyboard Shortcuts', 'リモコン・キーボード操作')}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="flex items-center justify-between bg-white dark:bg-slate-900 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-400">{t('Speak / Reveal', '発音 / 正解')}</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono font-bold">Space</kbd>
              </div>
              <div className="flex items-center justify-between bg-white dark:bg-slate-900 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-400">{t('Next / +1', '次へ / +1')}</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono font-bold">→ / PgDn</kbd>
              </div>
              <div className="flex items-center justify-between bg-white dark:bg-slate-900 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-400">{t('Back / -1', '戻る / -1')}</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono font-bold">← / PgUp</kbd>
              </div>
              <div className="flex items-center justify-between bg-white dark:bg-slate-900 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800">
                <span className="text-slate-600 dark:text-slate-400">{t('Hide Words', '文字表示')}</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono font-bold">H</kbd>
              </div>
              <div className="flex items-center justify-between bg-white dark:bg-slate-900 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 col-span-2">
                <span className="text-slate-600 dark:text-slate-400">{t('Exit Spotlight', '拡大カードをもどす')}</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono font-bold">Esc</kbd>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-12 px-6 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-sm cursor-pointer shadow-md"
          >
            {t('Back to Lesson Board', 'ボードにもどる')}
          </button>
        </div>
      </div>
    </div>
  );
};
