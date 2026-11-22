import { useId } from 'react';
import { ColorId, ShapeId, getColorMeta } from './lessonEngine';

interface ShapeGraphicProps {
  shape: ShapeId;
  color?: ColorId;
  className?: string;
  neutralOutline?: boolean;
}

export function ShapeGraphic({
  shape,
  color = 'blue',
  className = 'w-24 h-24',
  neutralOutline = false,
}: ShapeGraphicProps) {
  const uid = useId().replace(/:/g, '');
  const meta = getColorMeta(color);
  const goldGradId = `gold-grad-${uid}`;
  const goldSheenId = `gold-sheen-${uid}`;

  const isGold = !neutralOutline && color === 'gold';
  const fill = neutralOutline
    ? '#475569'
    : isGold
      ? `url(#${goldGradId})`
      : meta.fill;
  const stroke = neutralOutline ? '#1E293B' : meta.stroke;

  return (
    <svg
      viewBox="0 0 120 120"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={goldGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="35%" stopColor="#F59E0B" />
          <stop offset="70%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#92400E" />
        </linearGradient>
        <linearGradient id={goldSheenId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="rgba(255,255,255,0)" />
          <stop offset="50%" stopColor="rgba(255,255,255,0.45)" />
          <stop offset="100%" stopColor="rgba(255,255,255,0)" />
        </linearGradient>
      </defs>

      {shape === 'circle' && (
        <circle cx="60" cy="60" r="46" fill={fill} stroke={stroke} strokeWidth="5" />
      )}

      {shape === 'oval' && (
        <ellipse cx="60" cy="60" rx="50" ry="33" fill={fill} stroke={stroke} strokeWidth="5" />
      )}

      {shape === 'square' && (
        <rect x="16" y="16" width="88" height="88" rx="10" fill={fill} stroke={stroke} strokeWidth="5" />
      )}

      {shape === 'rectangle' && (
        <rect x="8" y="28" width="104" height="64" rx="10" fill={fill} stroke={stroke} strokeWidth="5" />
      )}

      {shape === 'triangle' && (
        <polygon
          points="60,14 108,100 12,100"
          fill={fill}
          stroke={stroke}
          strokeWidth="5"
          strokeLinejoin="round"
        />
      )}

      {shape === 'diamond' && (
        <polygon
          points="60,10 106,60 60,110 14,60"
          fill={fill}
          stroke={stroke}
          strokeWidth="5"
          strokeLinejoin="round"
        />
      )}

      {shape === 'star' && (
        <polygon
          points="60,10 73,42 108,45 81,68 89,103 60,84 31,103 39,68 12,45 47,42"
          fill={fill}
          stroke={stroke}
          strokeWidth="5"
          strokeLinejoin="round"
        />
      )}

      {shape === 'heart' && (
        <path
          d="M60 102 C60 102 14 73 14 42 C14 25 27 14 41 14 C50 14 57 19 60 26 C63 19 70 14 79 14 C93 14 106 25 106 42 C106 73 60 102 60 102 Z"
          fill={fill}
          stroke={stroke}
          strokeWidth="5"
          strokeLinejoin="round"
        />
      )}

      {/* Metallic sparkle accents so Gold is unmistakable vs Yellow on classroom projectors */}
      {isGold && (
        <g pointerEvents="none">
          <path
            d="M35 32 L38 40 L46 43 L38 46 L35 54 L32 46 L24 43 L32 40 Z"
            fill="#FFFBEB"
            opacity="0.92"
          />
          <circle cx="82" cy="46" r="3.2" fill="#FFFBEB" opacity="0.85" />
        </g>
      )}
    </svg>
  );
}
