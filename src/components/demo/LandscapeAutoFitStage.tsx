import React, { useEffect, useState } from 'react';
import { ArrowLeft, LayoutGrid, Maximize2, Minimize2, RotateCw, Smartphone, X } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';

interface LandscapeAutoFitStageProps {
  title: string;
  onExit: () => void;
  onOpenSwitcher?: () => void;
  /** Virtual classroom stage width (default 1280 for 16:9 TV/iPad layout) */
  virtualWidth?: number;
  /** Virtual classroom stage height (default 840 for 16:9 TV/iPad layout) */
  virtualHeight?: number;
  children: React.ReactNode;
}

function readViewportSize(): { w: number; h: number } {
  if (typeof window === 'undefined') return { w: 412, h: 915 };
  const vv = window.visualViewport;
  return {
    w: Math.round(vv ? vv.width : window.innerWidth),
    h: Math.round(vv ? vv.height : window.innerHeight),
  };
}

/**
 * Universal Landscape Auto-Fit Stage for mobile showcase fallback.
 * Renders full classroom 16:9 activities inside an isolated virtual viewport
 * scaled smoothly to fit any phone screen with zero clipping or element overlap.
 */
export const LandscapeAutoFitStage: React.FC<LandscapeAutoFitStageProps> = ({
  title,
  onExit,
  onOpenSwitcher,
  virtualWidth = 1280,
  virtualHeight = 840,
  children,
}) => {
  const { t } = useLanguage();
  const [viewport, setViewport] = useState<{ w: number; h: number }>(readViewportSize);
  const [dismissedRotateHint, setDismissedRotateHint] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const update = () => {
      setViewport(readViewportSize());
    };
    const vv = window.visualViewport;
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    vv?.addEventListener('resize', update);
    vv?.addEventListener('scroll', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      vv?.removeEventListener('resize', update);
      vv?.removeEventListener('scroll', update);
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

  const headerHeight = 48;
  const availW = Math.max(240, viewport.w - 4);
  const availH = Math.max(200, viewport.h - headerHeight - 4);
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
        style={{ minHeight: headerHeight }}
        className="py-1.5 demo-safe-header bg-slate-900/95 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0 z-30"
      >
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onExit}
            className="h-8 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-black flex items-center gap-1 shrink-0 cursor-pointer active:scale-95 whitespace-nowrap"
          >
            <ArrowLeft size={14} />
            <span>{t('Demos', '戻る')}</span>
          </button>
          {onOpenSwitcher && (
            <button
              type="button"
              onClick={onOpenSwitcher}
              aria-label={t('Switch Demo', 'デモ切替')}
              className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-indigo-600 text-slate-200 flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
            >
              <LayoutGrid size={14} />
            </button>
          )}
          <span className="text-xs font-black truncate text-slate-100">{title}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 text-[10px] font-mono font-bold whitespace-nowrap">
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
      <div className="relative flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden bg-slate-950 demo-safe-x demo-safe-bottom">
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
          <div
            className="absolute left-1/2 -translate-x-1/2 z-40 max-w-[92vw] px-3 py-2 rounded-2xl bg-slate-900/95 border border-indigo-400/40 shadow-2xl backdrop-blur-md flex items-center gap-2.5 text-xs"
            style={{ bottom: 'max(1rem, var(--demo-safe-bottom))' }}
          >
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
