import React, { useLayoutEffect, useRef, useState } from 'react';
import { formatVocabDisplayText, measureFitFontSizePx } from '@/utils/vocabTypography';

interface AutoFitVocabTextProps {
  /** Vocabulary text to measure and render (used for zero-reflow Canvas sizing) */
  text: string;
  /** Optional custom JSX content (e.g., underlined phonics chunks) sized using `text` metrics */
  children?: React.ReactNode;
  /** Maximum back-row-legible font size in px */
  maxPx?: number;
  /** Minimum readable floor in px */
  minPx?: number;
  /**
   * Maximum wrapped lines allowed:
   * - 'auto' (default): 1 line for single words; wraps multi-word phrases to 2 balanced lines
   *   when single-line fitting would shrink below `singleLineRatio * maxPx`.
   * - number: strict line cap (single words still stay on 1 line to prevent mid-word splits).
   */
  maxLines?: number | 'auto';
  /** Optional vertical height budget in px (useful inside fixed-height buttons/tiles) */
  maxHeightPx?: number;
  /** Prefer 1 line in 'auto' mode if single-line fit >= singleLineRatio * maxPx */
  singleLineRatio?: number;
  className?: string;
  as?: 'h1' | 'h2' | 'h3' | 'div' | 'span';
}

/**
 * AutoFitVocabText
 * Zero-reflow Canvas-backed vocabulary text fitter for classroom TVs and landscape iPads.
 * Guarantees no mid-word splits ("mushroo / m", "strawberr / y") and no "..." truncation,
 * while keeping short words back-row huge and wrapping multi-word phrases cleanly on spaces.
 */
export const AutoFitVocabText: React.FC<AutoFitVocabTextProps> = ({
  text,
  children,
  maxPx = 56,
  minPx = 16,
  maxLines = 'auto',
  maxHeightPx,
  singleLineRatio = 0.68,
  className = '',
  as: Tag = 'h3'
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLElement>(null);
  const [fontSize, setFontSize] = useState<number>(maxPx);

  const formattedText = formatVocabDisplayText(text);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const el = textRef.current;
    if (!container || !el) return;

    const fit = () => {
      const availW = container.clientWidth;
      if (availW <= 0) return;

      const computed = window.getComputedStyle(el);
      const fontWeight = computed.fontWeight || '900';
      const fontFamily = computed.fontFamily || 'sans-serif';
      const rawSpacing = parseFloat(computed.letterSpacing);
      const letterSpacingPx = Number.isFinite(rawSpacing) ? rawSpacing : 0;

      const nextPx = measureFitFontSizePx({
        text: formattedText,
        containerWidthPx: availW,
        maxPx,
        minPx,
        maxLines,
        maxHeightPx,
        singleLineRatio,
        fontWeight,
        fontFamily,
        letterSpacingPx
      });

      setFontSize(prev => (prev === nextPx ? prev : nextPx));
    };

    fit();

    let cancelled = false;
    if (typeof document !== 'undefined' && 'fonts' in document) {
      document.fonts.ready
        .then(() => {
          if (!cancelled) fit();
        })
        .catch(() => {});
    }

    if (typeof ResizeObserver === 'undefined') {
      return () => {
        cancelled = true;
      };
    }

    const ro = new ResizeObserver(fit);
    ro.observe(container);
    return () => {
      cancelled = true;
      ro.disconnect();
    };
  }, [formattedText, maxPx, minPx, maxLines, maxHeightPx, singleLineRatio]);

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
        className={`leading-[1.12] whitespace-normal block ${className}`}
      >
        {children ?? formattedText}
      </Tag>
    </div>
  );
};
