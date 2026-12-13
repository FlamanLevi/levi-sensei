import React, { useLayoutEffect, useRef, useState } from 'react';

interface AutoFitVocabTextProps {
  text: string;
  /** Maximum back-row-legible font size in px */
  maxPx?: number;
  /** Minimum readable floor in px */
  minPx?: number;
  /** Maximum wrapped lines allowed (multi-word phrases wrap cleanly on spaces) */
  maxLines?: number;
  className?: string;
  as?: 'h1' | 'h2' | 'h3' | 'div' | 'span';
}

/**
 * AutoFitVocabText
 * Renders vocabulary words at the largest readable size that fits their container
 * without mid-word breaks (e.g., "mushroo / m", "strawberr / y") or "..." truncation.
 * Multi-word phrases ("green pepper") still wrap cleanly at word boundaries.
 */
export const AutoFitVocabText: React.FC<AutoFitVocabTextProps> = ({
  text,
  maxPx = 56,
  minPx = 20,
  maxLines = 2,
  className = '',
  as: Tag = 'h3'
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLElement>(null);
  const [fontSize, setFontSize] = useState<number>(maxPx);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const el = textRef.current;
    if (!container || !el) return;

    const fit = () => {
      const availW = container.clientWidth;
      if (availW <= 0) return;

      // Binary search between minPx and maxPx so every unbroken word fits within availW
      // and wrapped line count stays <= maxLines without breaking inside a word.
      let lo = minPx;
      let hi = maxPx;
      let best = minPx;

      const prevFontSize = el.style.fontSize;

      while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        el.style.fontSize = `${mid}px`;

        const computed = window.getComputedStyle(el);
        const lineHeight = parseFloat(computed.lineHeight) || mid * 1.15;
        const maxAllowedHeight = lineHeight * maxLines + 4;

        const fitsWidth = el.scrollWidth <= availW + 1;
        const fitsHeight = el.scrollHeight <= maxAllowedHeight;

        if (fitsWidth && fitsHeight) {
          best = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }

      el.style.fontSize = prevFontSize;
      setFontSize(best);
    };

    fit();

    let cancelled = false;
    if (typeof document !== 'undefined' && 'fonts' in document) {
      document.fonts.ready.then(() => {
        if (!cancelled) fit();
      }).catch(() => {});
    }

    if (typeof ResizeObserver === 'undefined') {
      return () => { cancelled = true; };
    }
    const ro = new ResizeObserver(fit);
    ro.observe(container);
    return () => {
      cancelled = true;
      ro.disconnect();
    };
  }, [text, maxPx, minPx, maxLines]);

  return (
    <div ref={containerRef} className="w-full min-w-0">
      <Tag
        ref={textRef as React.RefObject<never>}
        style={{
          fontSize: `${fontSize}px`,
          overflowWrap: 'normal',
          wordBreak: 'normal',
          textWrap: 'balance'
        }}
        className={`leading-[1.12] whitespace-normal ${className}`}
      >
        {text}
      </Tag>
    </div>
  );
};
