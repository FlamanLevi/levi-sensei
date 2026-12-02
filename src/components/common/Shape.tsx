import React, { useId } from 'react';

export const SHAPE_COLORS = {
  red: '#EF4444',
  blue: '#3B82F6',
  yellow: '#FACC15',
  green: '#22C55E',
  orange: '#F97316',
  purple: '#8B5CF6',
  pink: '#EC4899',
  brown: '#92400E',
  black: '#111827',
  white: '#FFFFFF',
  gray: '#6B7280',
  grey: '#6B7280',
  gold: '#D4AF37',
} as const;

export const COLORS = SHAPE_COLORS;

export const CANONICAL_SHAPE_COLORS = [
  'red',
  'blue',
  'yellow',
  'green',
  'orange',
  'purple',
  'pink',
  'brown',
  'black',
  'white',
  'gray',
  'gold',
] as const;

export const SHAPE_SVG_MARKUP = {
  circle: '<circle cx="50" cy="50" r="38" />',
  triangle: '<polygon points="50,14 88,82 12,82" />',
  cross: '<path d="M36,12 H64 V36 H88 V64 H64 V88 H36 V64 H12 V36 H36 Z" />',
  heart:
    '<path d="M50,86 C50,86 12,60 12,34 C12,20 23,12 34,12 C42,12 47,17 50,23 C53,17 58,12 66,12 C77,12 88,20 88,34 C88,60 50,86 50,86 Z" />',
  square: '<rect x="14" y="14" width="72" height="72" rx="4" />',
  rectangle: '<rect x="10" y="24" width="80" height="52" rx="4" />',
  star: '<polygon points="50,10 61,36 89,38 68,57 74,85 50,70 26,85 32,57 11,38 39,36" />',
  diamond: '<polygon points="50,10 82,50 50,90 18,50" />',
  oval: '<ellipse cx="50" cy="50" rx="42" ry="28" />',
} as const;

export const SHAPES = {
  circle: <circle cx="50" cy="50" r="38" />,
  triangle: <polygon points="50,14 88,82 12,82" />,
  cross: <path d="M36,12 H64 V36 H88 V64 H64 V88 H36 V64 H12 V36 H36 Z" />,
  heart: (
    <path d="M50,86 C50,86 12,60 12,34 C12,20 23,12 34,12 C42,12 47,17 50,23 C53,17 58,12 66,12 C77,12 88,20 88,34 C88,60 50,86 50,86 Z" />
  ),
  square: <rect x="14" y="14" width="72" height="72" rx="4" />,
  rectangle: <rect x="10" y="24" width="80" height="52" rx="4" />,
  star: (
    <polygon points="50,10 61,36 89,38 68,57 74,85 50,70 26,85 32,57 11,38 39,36" />
  ),
  diamond: <polygon points="50,10 82,50 50,90 18,50" />,
  oval: <ellipse cx="50" cy="50" rx="42" ry="28" />,
} as const;

export const SHAPE_TYPES = Object.keys(SHAPES) as ShapeType[];

export type ShapeColorName = keyof typeof SHAPE_COLORS;
export type ShapeType = keyof typeof SHAPES;

export function normalizeShapeColorKey(raw: string): ShapeColorName | null {
  const key = raw.trim().toLowerCase();
  if (key === 'grey') return 'gray';
  return key in SHAPE_COLORS ? (key as ShapeColorName) : null;
}

export function normalizeShapeTypeKey(raw: string): ShapeType | null {
  const key = raw.trim().toLowerCase();
  return key in SHAPES ? (key as ShapeType) : null;
}

/**
 * Generates a compact, Light/Dark-safe SVG data URI for rendering colored shapes
 * in any `<img src={...} />` surface (Eigo Arena TV, iPads, Sprint, Reveal, Recap).
 */
export function buildShapeSvgDataUri(
  type: ShapeType,
  color: ShapeColorName | (string & {}),
  outlineOnly = false
): string {
  const normalized = color.trim().toLowerCase();
  const hex =
    normalized in SHAPE_COLORS
      ? SHAPE_COLORS[normalized as ShapeColorName]
      : color;

  const isLight = normalized === 'white' || normalized === 'yellow';
  const isBlack = normalized === 'black';
  const isGold = normalized === 'gold';

  const fill = outlineOnly ? 'none' : isGold ? 'url(#goldGrad)' : hex;
  const stroke = outlineOnly
    ? normalized === 'white'
      ? '#111827'
      : isBlack
        ? '#334155'
        : hex
    : isLight
      ? '#111827'
      : isBlack
        ? '#CBD5E1'
        : isGold
          ? '#92400E'
          : 'rgba(15,23,42,0.18)';

  const strokeWidth = outlineOnly ? 8 : isLight ? 4 : isBlack ? 3 : 2;
  const defs =
    isGold && !outlineOnly
      ? '<defs><linearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#FEF08A"/><stop offset="45%" stop-color="#EAB308"/><stop offset="100%" stop-color="#A16207"/></linearGradient></defs>'
      : '';

  const geometry = SHAPE_SVG_MARKUP[type] ?? SHAPE_SVG_MARKUP.circle;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linejoin="round">${defs}${geometry}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export interface ShapeProps {
  type?: ShapeType;
  color?: ShapeColorName | (string & {});
  outlineOnly?: boolean;
  className?: string;
}

export function Shape({
  type = 'circle',
  color = 'blue',
  outlineOnly = false,
  className = 'w-24 h-24',
}: ShapeProps) {
  const gradId = useId();
  const normalizedColor = color.trim().toLowerCase();
  const hex =
    normalizedColor in SHAPE_COLORS
      ? SHAPE_COLORS[normalizedColor as ShapeColorName]
      : color;

  const isLight = normalizedColor === 'white' || normalizedColor === 'yellow';
  const isBlack = normalizedColor === 'black';
  const isGold = normalizedColor === 'gold';

  const fillValue = outlineOnly ? 'none' : isGold ? `url(#${gradId})` : hex;
  const strokeValue = outlineOnly
    ? normalizedColor === 'white'
      ? '#111827'
      : hex
    : isLight
      ? '#111827'
      : isGold
        ? '#92400E'
        : undefined;

  const strokeWidth = outlineOnly
    ? 8
    : isLight || isBlack
      ? 4
      : isGold
        ? 2
        : 0;

  return (
    <svg
      viewBox="0 0 100 100"
      className={`${className} ${isBlack ? 'dark:stroke-slate-300' : ''}`.trim()}
      fill={fillValue}
      stroke={strokeValue}
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
      aria-label={`${color} ${type}`}
      role="img"
    >
      {isGold && !outlineOnly && (
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="45%" stopColor="#EAB308" />
            <stop offset="100%" stopColor="#A16207" />
          </linearGradient>
        </defs>
      )}
      {SHAPES[type] ?? SHAPES.circle}
    </svg>
  );
}
