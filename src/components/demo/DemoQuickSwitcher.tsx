import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Box,
  Check,
  Maximize2,
  Minimize2,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAudio } from '@/context/AudioContext';
import { LanguageToggle, useLanguage } from '@/context/LanguageContext';
import {
  FEATURED_2D_DEMOS,
  FEATURED_3D_DEMOS,
  type ActiveDemoId,
} from './demoCatalog';

interface DemoQuickSwitcherProps {
  isOpen: boolean;
  activeDemo: ActiveDemoId;
  onClose: () => void;
  onSelectDemo: (id: Exclude<ActiveDemoId, null>) => void;
  onReturnHub: () => void;
}

export const DemoQuickSwitcher: React.FC<DemoQuickSwitcherProps> = ({
  isOpen,
  activeDemo,
  onClose,
  onSelectDemo,
  onReturnHub,
}) => {
  const { t } = useLanguage();
  const { isMuted, toggleMute, playPop } = useAudio();
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const syncFs = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element };
      setIsFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
    };
    syncFs();
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs);
    return () => {
      document.removeEventListener('fullscreenchange', syncFs);
      document.removeEventListener('webkitfullscreenchange', syncFs);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const toggleFullscreen = () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element;
      webkitExitFullscreen?: () => Promise<void>;
    };
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };
    playPop();
    if (!(doc.fullscreenElement || doc.webkitFullscreenElement)) {
      el.requestFullscreen?.().catch(() => {});
      el.webkitRequestFullscreen?.();
    } else {
      document.exitFullscreen?.().catch(() => {});
      doc.webkitExitFullscreen?.();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('Quick Demo Switcher', 'デモ切替メニュー')}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-xl max-h-[82dvh] bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border-t sm:border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden text-slate-900 dark:text-white"
      >
        {/* Sheet Header */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm font-black tracking-tight truncate">
              {t('Quick Switch Demo', 'デモをすぐ切替')}
            </h2>
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">
              {t('Jump directly without losing your flow', 'ワンタップで次のデモへ移動')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Close Switcher', 'とじる')}
            className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
          >
            <X size={18} />
          </button>
        </div>

        {/* Utility Controls Row */}
        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              playPop();
              onClose();
              onReturnHub();
            }}
            className="h-9 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer active:scale-95 whitespace-nowrap"
          >
            <ArrowLeft size={14} />
            <span>{t('All Demos Hub', 'デモ一覧へ')}</span>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <LanguageToggle />
            <button
              type="button"
              onClick={() => {
                playPop();
                toggleMute();
              }}
              aria-label={t('Toggle Audio', '音声切替')}
              className="h-9 w-9 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer active:scale-95"
            >
              {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={t('Toggle Fullscreen', '全画面切替')}
              className="h-9 w-9 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer active:scale-95"
            >
              {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
          </div>
        </div>

        {/* Scrollable Demo Lists */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 demo-safe-bottom">
          <div className="space-y-2">
            <h3 className="text-[11px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
              <Box size={13} />
              <span>{t('Flagship 3D Demos', '注目3Dデモ')}</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {FEATURED_3D_DEMOS.map((demo) => {
                const isActive = activeDemo === demo.id;
                return (
                  <button
                    key={demo.id}
                    type="button"
                    onClick={() => {
                      if (isActive) {
                        onClose();
                        return;
                      }
                      onSelectDemo(demo.id);
                    }}
                    className={`p-2.5 rounded-2xl border-2 text-left flex items-center gap-2.5 transition-all cursor-pointer active:scale-[0.98] ${
                      isActive
                        ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-500'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                    }`}
                  >
                    <span className="text-2xl shrink-0">{demo.emoji}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-black truncate">{t(demo.titleEn, demo.titleJa)}</p>
                      <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 truncate">
                        {t(demo.tagEn, demo.tagJa)}
                      </p>
                    </div>
                    {isActive && (
                      <span className="w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center shrink-0">
                        <Check size={13} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-[11px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
              <Sparkles size={13} />
              <span>{t('Fast 2D Classroom Games', '定番2D授業ゲーム')}</span>
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {FEATURED_2D_DEMOS.map((demo) => {
                const isActive = activeDemo === demo.id;
                return (
                  <button
                    key={demo.id}
                    type="button"
                    onClick={() => {
                      if (isActive) {
                        onClose();
                        return;
                      }
                      onSelectDemo(demo.id);
                    }}
                    className={`p-2.5 rounded-2xl border-2 text-left flex items-center gap-2 transition-all cursor-pointer active:scale-[0.98] ${
                      isActive
                        ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-500'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:border-amber-400'
                    }`}
                  >
                    <span className="text-xl shrink-0">{demo.emoji}</span>
                    <span className="text-xs font-black truncate flex-1">
                      {t(demo.titleEn, demo.titleJa)}
                    </span>
                    {isActive && (
                      <Check size={14} className="text-amber-600 dark:text-amber-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
