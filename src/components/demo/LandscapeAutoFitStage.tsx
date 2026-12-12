import React, { useEffect, useState } from 'react';
import { ArrowLeft, Maximize2, Minimize2, RotateCw, Smartphone, X } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

interface LandscapeAutoFitStageProps {
  title: string;
  onExit: () => void;
  /** Virtual classroom stage width (default 1280 for 16:9 TV/iPad layout) */
  virtualWidth?: number;
  /** Virtual classroom stage height (default 720 for 16:9 TV/iPad layout) */
  virtualHeight?: number;
  children: React.ReactNode;
}

/**
 * Universal Landscape Auto-Fit Stage for mobile showcase fallback.
 * Renders full classroom 16:9 activities inside an isolated virtual viewport
 * scaled smoothly to fit any phone screen with zero clipping or element overlap.
 */
export const LandscapeAutoFitStage: React.FC<LandscapeAutoFitStageProps> = ({
  title,
  onExit,
  virtualWidth = 1280,
  virtualHeight = 840,
  children,
}) => {
  const { t } = useLanguage();
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 412,
    h: typeof window !== 'undefined' ? window.innerHeight : 915,
  }));
  const [dismissedRotateHint, setDismissedRotateHint] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const update = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  useEffect(() => {
    const handleFs = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element };
      setIsFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFs);
    document.addEventListener('webkitfullscreenchange', handleFs);
    return () => {
      document.removeEventListener('fullscreenchange', handleFs);
      document.removeEventListener('webkitfullscreenchange', handleFs);
    };
  }, []);

  const toggleFullscreen = () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element;
      webkitExitFullscreen?: () => Promise<void>;
    };
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };
    if (!(doc.fullscreenElement || doc.webkitFullscreenElement)) {
      el.requestFullscreen?.().catch(() => {});
      el.webkitRequestFullscreen?.();
    } else {
      document.exitFullscreen?.().catch(() => {});
      doc.webkitExitFullscreen?.();
    }
  };

  const headerHeight = 44;
  const availW = Math.max(240, viewport.w);
  const availH = Math.max(200, viewport.h - headerHeight);
  const isPortraitPhone = viewport.w < 700 && viewport.h > viewport.w;

  // On larger tablet/desktop screens (>= 1024px wide), render naturally without CSS transform scaling
  const shouldScale = viewport.w < 1024 || viewport.h < 640;
  const scale = shouldScale
    ? Math.min(availW / virtualWidth, availH / virtualHeight)
    : 1;

  const scaledW = Math.round(virtualWidth * scale);
  const scaledH = Math.round(virtualHeight * scale);

  return (
    <div className="fixed inset-0 z-50 w-screen h-[100dvh] bg-slate-950 text-white flex flex-col overflow-hidden select-none">
      {/* Slim Demo Control Bar */}
      <header
        style={{ height: headerHeight }}
        className="px-2.5 bg-slate-900/95 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0 z-30"
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={onExit}
            className="h-8 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-black flex items-center gap-1 shrink-0 cursor-pointer active:scale-95"
          >
            <ArrowLeft size={14} />
            <span>{t('Demos', 'デモ一覧')}</span>
          </button>
          <span className="text-xs font-black truncate text-slate-100">{title}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="hidden xs:inline-flex items-center px-2 py-0.5 rounded-md bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 text-[10px] font-mono font-bold">
            {shouldScale ? `${Math.round(scale * 100)}% fit` : '100%'}
          </span>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={t('Toggle Fullscreen', '全画面切替')}
            className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer active:scale-95"
          >
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        </div>
      </header>

      {/* Scaled Viewport Area */}
      <div className="relative flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden bg-slate-950">
        {shouldScale ? (
          <div
            style={{ width: scaledW, height: scaledH }}
            className="relative overflow-hidden rounded-xl shadow-2xl ring-1 ring-white/15 bg-slate-900"
          >
            <div
              style={{
                width: virtualWidth,
                height: virtualHeight,
                transform: `scale(${scale})`,
                transformOrigin: 'top left',
              }}
              className="autofit-stage-root overflow-y-auto overflow-x-hidden relative bg-slate-950"
            >
              <div className="w-full h-full flex flex-col">
                {children}
              </div>
            </div>
          </div>
        ) : (
          <div className="w-full h-full overflow-hidden">{children}</div>
        )}

        {/* Non-blocking Portrait Tip Pill */}
        {isPortraitPhone && !dismissedRotateHint && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-40 max-w-[92vw] px-3 py-2 rounded-2xl bg-slate-900/95 border border-indigo-400/40 shadow-2xl backdrop-blur-md flex items-center gap-2.5 text-xs">
            <div className="w-7 h-7 rounded-xl bg-indigo-500/20 text-indigo-300 flex items-center justify-center shrink-0">
              <RotateCw size={14} />
            </div>
            <div className="min-w-0">
              <p className="font-black text-white leading-tight flex items-center gap-1">
                <Smartphone size={12} className="text-amber-400 shrink-0" />
                <span>{t('Rotate phone to Landscape', '横向きにすると大画面表示')}</span>
              </p>
              <p className="text-[10px] text-slate-300 leading-tight mt-0.5">
                {t(
                  'Classroom 16:9 view auto-fits cleanly without overlap.',
                  '16:9授業画面を自動縮小表示中（横画面でさらに見やすくなります）'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDismissedRotateHint(true)}
              aria-label="Dismiss"
              className="p-1 text-slate-400 hover:text-white shrink-0 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
