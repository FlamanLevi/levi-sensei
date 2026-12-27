/**
 * Levi-Sensei English & STEM Platform
 * Pure, zero-dependency inline SVG diagram builders for Keisan Arena (Math G1–G6).
 *
 * Every builder returns a URI-encoded `data:image/svg+xml;charset=utf-8,...` string
 * with viewBox="0 0 320 240", crisp white card background, high-contrast slate ink,
 * and MEXT elementary font stack.
 */

const FONT_STACK = `'UD Digi Kyokasho N-B','BIZ UDPGothic','Zen Maru Gothic',sans-serif`;

function wrapSvgDataUrl(inner: string, width = 320, height = 240): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="font-family:${FONT_STACK}"><rect width="${width}" height="${height}" rx="18" fill="#ffffff"/>${inner}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function escapeXml(str: string | number): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function labelPill(x: number, y: number, text: string, color = '#0f172a', bg = '#f8fafc', border = '#cbd5e1', fontSize = 18): string {
  const w = Math.max(40, text.length * fontSize * 0.7 + 16);
  const h = fontSize + 10;
  return `<rect x="${(x - w / 2).toFixed(1)}" y="${(y - h / 2).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="8" fill="${bg}" stroke="${border}" stroke-width="1.8"/><text x="${x.toFixed(1)}" y="${(y + fontSize * 0.36).toFixed(1)}" text-anchor="middle" font-size="${fontSize}" font-weight="800" fill="${color}">${escapeXml(text)}</text>`;
}

/**
 * Analog clock SVG for Grade 1 (hour / half-hour) and Grade 2 (5-minute intervals).
 */
export function createClockSvg(hour: number, minute: number): string {
  const cx = 160;
  const cy = 120;
  const r = 96;
  const ticks: string[] = [];
  for (let i = 0; i < 60; i++) {
    const angle = (i * 6 - 90) * (Math.PI / 180);
    const isHour = i % 5 === 0;
    const rOuter = r - 4;
    const rInner = isHour ? r - 13 : r - 8;
    const x1 = cx + Math.cos(angle) * rInner;
    const y1 = cy + Math.sin(angle) * rInner;
    const x2 = cx + Math.cos(angle) * rOuter;
    const y2 = cy + Math.sin(angle) * rOuter;
    ticks.push(
      `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${isHour ? '#0f172a' : '#94a3b8'}" stroke-width="${isHour ? 3 : 1.4}" stroke-linecap="round"/>`
    );
  }

  const numerals: string[] = [];
  for (let n = 1; n <= 12; n++) {
    const angle = (n * 30 - 90) * (Math.PI / 180);
    const nr = r - 27;
    const nx = cx + Math.cos(angle) * nr;
    const ny = cy + Math.sin(angle) * nr + 7;
    numerals.push(
      `<text x="${nx.toFixed(1)}" y="${ny.toFixed(1)}" text-anchor="middle" font-size="20" font-weight="800" fill="#0f172a">${n}</text>`
    );
  }

  const hourDeg = ((hour % 12) * 30) + minute * 0.5;
  const minDeg = minute * 6;

  return wrapSvgDataUrl(
    `<circle cx="${cx}" cy="${cy}" r="${r + 4}" fill="#e2e8f0"/>` +
      `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#ffffff" stroke="#0f172a" stroke-width="5"/>` +
      ticks.join('') +
      numerals.join('') +
      // Hour hand (short, rose)
      `<g transform="rotate(${hourDeg.toFixed(2)} ${cx} ${cy})"><line x1="${cx}" y1="${cy + 6}" x2="${cx}" y2="${cy - 48}" stroke="#e11d48" stroke-width="8" stroke-linecap="round"/></g>` +
      // Minute hand (long, indigo)
      `<g transform="rotate(${minDeg.toFixed(2)} ${cx} ${cy})"><line x1="${cx}" y1="${cy + 8}" x2="${cx}" y2="${cy - 76}" stroke="#4338ca" stroke-width="5" stroke-linecap="round"/></g>` +
      `<circle cx="${cx}" cy="${cy}" r="7" fill="#0f172a"/>` +
      `<circle cx="${cx}" cy="${cy}" r="3" fill="#ffffff"/>`
  );
}

export type BasicShapeKind =
  | 'triangle'
  | 'square'
  | 'rectangle'
  | 'circle'
  | 'right_triangle'
  | 'parallelogram'
  | 'trapezoid'
  | 'rhombus'
  | 'isosceles_triangle'
  | 'equilateral_triangle';

export interface BasicShapeOptions {
  showMarks?: boolean;
  showDiagonals?: boolean;
  fill?: string;
  stroke?: string;
}

export function createBasicShapeSvg(shape: BasicShapeKind, options: BasicShapeOptions = {}): string {
  const { showMarks = false, showDiagonals = false, fill = '#dbeafe', stroke = '#0f172a' } = options;
  let inner = '';

  const tickMark = (x1: number, y1: number, x2: number, y2: number, count: 1 | 2 = 1) => {
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * 7;
    const ny = (dx / len) * 7;
    if (count === 1) {
      return `<line x1="${(mx - nx).toFixed(1)}" y1="${(my - ny).toFixed(1)}" x2="${(mx + nx).toFixed(1)}" y2="${(my + ny).toFixed(1)}" stroke="#e11d48" stroke-width="3" stroke-linecap="round"/>`;
    }
    const ox = (dx / len) * 4;
    const oy = (dy / len) * 4;
    return (
      `<line x1="${(mx - ox - nx).toFixed(1)}" y1="${(my - oy - ny).toFixed(1)}" x2="${(mx - ox + nx).toFixed(1)}" y2="${(my - oy + ny).toFixed(1)}" stroke="#2563eb" stroke-width="3" stroke-linecap="round"/>` +
      `<line x1="${(mx + ox - nx).toFixed(1)}" y1="${(my + oy - ny).toFixed(1)}" x2="${(mx + ox + nx).toFixed(1)}" y2="${(my + oy + ny).toFixed(1)}" stroke="#2563eb" stroke-width="3" stroke-linecap="round"/>`
    );
  };

  const rightAngleMark = (x: number, y: number, sx: number, sy: number, size = 16) =>
    `<path d="M ${x + sx * size} ${y} L ${x + sx * size} ${y + sy * size} L ${x} ${y + sy * size}" fill="none" stroke="#e11d48" stroke-width="2.5"/>`;

  const arrowMark = (mx: number, my: number, dirX: number, dirY: number) =>
    `<path d="M ${(mx - dirX * 5 - dirY * 5).toFixed(1)} ${(my - dirY * 5 + dirX * 5).toFixed(1)} L ${(mx + dirX * 5).toFixed(1)} ${(my + dirY * 5).toFixed(1)} L ${(mx - dirX * 5 + dirY * 5).toFixed(1)} ${(my - dirY * 5 - dirX * 5).toFixed(1)}" fill="none" stroke="#059669" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`;

  switch (shape) {
    case 'circle':
      inner = `<circle cx="160" cy="120" r="82" fill="#fef3c7" stroke="${stroke}" stroke-width="4"/>`;
      if (showMarks) inner += `<circle cx="160" cy="120" r="4" fill="#e11d48"/>`;
      break;
    case 'square':
      inner = `<rect x="85" y="45" width="150" height="150" fill="#dcfce7" stroke="${stroke}" stroke-width="4"/>`;
      if (showDiagonals) {
        inner += `<line x1="85" y1="45" x2="235" y2="195" stroke="#4338ca" stroke-width="2.5" stroke-dasharray="7 5"/>` +
          `<line x1="235" y1="45" x2="85" y2="195" stroke="#4338ca" stroke-width="2.5" stroke-dasharray="7 5"/>`;
      }
      if (showMarks) {
        inner += rightAngleMark(85, 45, 1, 1) + rightAngleMark(235, 45, -1, 1) +
          rightAngleMark(85, 195, 1, -1) + rightAngleMark(235, 195, -1, -1) +
          tickMark(85, 45, 235, 45) + tickMark(85, 195, 235, 195) +
          tickMark(85, 45, 85, 195) + tickMark(235, 45, 235, 195);
      }
      break;
    case 'rectangle':
      inner = `<rect x="52" y="64" width="216" height="112" fill="${fill}" stroke="${stroke}" stroke-width="4"/>`;
      if (showDiagonals) {
        inner += `<line x1="52" y1="64" x2="268" y2="176" stroke="#4338ca" stroke-width="2.5" stroke-dasharray="7 5"/>` +
          `<line x1="268" y1="64" x2="52" y2="176" stroke="#4338ca" stroke-width="2.5" stroke-dasharray="7 5"/>`;
      }
      if (showMarks) {
        inner += rightAngleMark(52, 64, 1, 1) + rightAngleMark(268, 64, -1, 1) +
          rightAngleMark(52, 176, 1, -1) + rightAngleMark(268, 176, -1, -1) +
          tickMark(52, 64, 268, 64, 2) + tickMark(52, 176, 268, 176, 2) +
          tickMark(52, 64, 52, 176, 1) + tickMark(268, 64, 268, 176, 1);
      }
      break;
    case 'triangle':
      inner = `<polygon points="160,38 56,192 264,192" fill="#fee2e2" stroke="${stroke}" stroke-width="4" stroke-linejoin="round"/>`;
      break;
    case 'equilateral_triangle':
      inner = `<polygon points="160,40 72,192 248,192" fill="#ede9fe" stroke="${stroke}" stroke-width="4" stroke-linejoin="round"/>`;
      if (showMarks) {
        inner += tickMark(160, 40, 72, 192) + tickMark(160, 40, 248, 192) + tickMark(72, 192, 248, 192);
      }
      break;
    case 'isosceles_triangle':
      inner = `<polygon points="160,32 96,196 224,196" fill="#ffedd5" stroke="${stroke}" stroke-width="4" stroke-linejoin="round"/>`;
      if (showMarks) {
        inner += tickMark(160, 32, 96, 196) + tickMark(160, 32, 224, 196);
      }
      break;
    case 'right_triangle':
      inner = `<polygon points="78,44 78,192 252,192" fill="#fce7f3" stroke="${stroke}" stroke-width="4" stroke-linejoin="round"/>`;
      if (showMarks) inner += rightAngleMark(78, 192, 1, -1, 18);
      break;
    case 'parallelogram':
      inner = `<polygon points="104,60 274,60 216,180 46,180" fill="#e0f2fe" stroke="${stroke}" stroke-width="4" stroke-linejoin="round"/>`;
      if (showDiagonals) {
        inner += `<line x1="104" y1="60" x2="216" y2="180" stroke="#4338ca" stroke-width="2.5" stroke-dasharray="7 5"/>` +
          `<line x1="274" y1="60" x2="46" y2="180" stroke="#4338ca" stroke-width="2.5" stroke-dasharray="7 5"/>`;
      }
      if (showMarks) {
        inner += arrowMark(189, 60, 1, 0) + arrowMark(131, 180, 1, 0) +
          arrowMark(75, 120, 0.43, -0.9) + arrowMark(245, 120, 0.43, -0.9);
      }
      break;
    case 'trapezoid':
      inner = `<polygon points="108,58 212,58 268,182 52,182" fill="#fef9c3" stroke="${stroke}" stroke-width="4" stroke-linejoin="round"/>`;
      if (showMarks) {
        inner += arrowMark(160, 58, 1, 0) + arrowMark(160, 182, 1, 0);
      }
      break;
    case 'rhombus':
      inner = `<polygon points="160,36 258,120 160,204 62,120" fill="#fae8ff" stroke="${stroke}" stroke-width="4" stroke-linejoin="round"/>`;
      if (showDiagonals) {
        inner += `<line x1="160" y1="36" x2="160" y2="204" stroke="#4338ca" stroke-width="2.5" stroke-dasharray="7 5"/>` +
          `<line x1="62" y1="120" x2="258" y2="120" stroke="#4338ca" stroke-width="2.5" stroke-dasharray="7 5"/>` +
          rightAngleMark(160, 120, 1, -1, 14);
      }
      if (showMarks) {
        inner += tickMark(160, 36, 258, 120) + tickMark(258, 120, 160, 204) +
          tickMark(160, 204, 62, 120) + tickMark(62, 120, 160, 36);
      }
      break;
  }

  return wrapSvgDataUrl(inner);
}

export type AreaDiagramSpec =
  | { kind: 'rectangle'; height: number; width: number; unit?: string }
  | { kind: 'triangle'; base: number; height: number; unit?: string }
  | { kind: 'parallelogram'; base: number; height: number; unit?: string }
  | { kind: 'trapezoid'; top: number; bottom: number; height: number; unit?: string }
  | { kind: 'rhombus'; d1: number; d2: number; unit?: string }
  | { kind: 'circle'; radius?: number; diameter?: number; unit?: string };

export function createAreaDiagramSvg(spec: AreaDiagramSpec): string {
  const unit = spec.unit || 'cm';
  let inner = '';

  if (spec.kind === 'rectangle') {
    const isSquare = spec.height === spec.width;
    const x = isSquare ? 96 : 64;
    const y = isSquare ? 50 : 62;
    const w = isSquare ? 128 : 192;
    const h = isSquare ? 128 : 116;
    inner =
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#dbeafe" stroke="#0f172a" stroke-width="3.5"/>` +
      `<path d="M ${x + 14} ${y} L ${x + 14} ${y + 14} L ${x} ${y + 14}" fill="none" stroke="#e11d48" stroke-width="2"/>` +
      labelPill(x + w / 2, y + h + 28, `${spec.width}${unit}`, '#1e3a8a', '#eff6ff', '#93c5fd', 17) +
      labelPill(x - 32, y + h / 2, `${spec.height}${unit}`, '#9f1239', '#fff1f2', '#fda4af', 16);
  } else if (spec.kind === 'triangle') {
    inner =
      `<polygon points="150,42 54,182 266,182" fill="#fee2e2" stroke="#0f172a" stroke-width="3.5" stroke-linejoin="round"/>` +
      `<line x1="150" y1="42" x2="150" y2="182" stroke="#e11d48" stroke-width="2.8" stroke-dasharray="6 4"/>` +
      `<path d="M 150 166 L 166 166 L 166 182" fill="none" stroke="#e11d48" stroke-width="2.2"/>` +
      labelPill(160, 212, `${spec.base}${unit}`, '#0f172a', '#f8fafc', '#94a3b8', 17) +
      labelPill(192, 118, `${spec.height}${unit}`, '#9f1239', '#fff1f2', '#fda4af', 16);
  } else if (spec.kind === 'parallelogram') {
    inner =
      `<polygon points="104,56 276,56 216,180 44,180" fill="#dcfce7" stroke="#0f172a" stroke-width="3.5" stroke-linejoin="round"/>` +
      `<line x1="124" y1="56" x2="124" y2="180" stroke="#e11d48" stroke-width="2.8" stroke-dasharray="6 4"/>` +
      `<path d="M 124 164 L 140 164 L 140 180" fill="none" stroke="#e11d48" stroke-width="2.2"/>` +
      labelPill(130, 210, `${spec.base}${unit}`, '#065f46', '#ecfdf5', '#6ee7b7', 17) +
      labelPill(166, 120, `${spec.height}${unit}`, '#9f1239', '#fff1f2', '#fda4af', 16);
  } else if (spec.kind === 'trapezoid') {
    inner =
      `<polygon points="106,58 214,58 268,180 52,180" fill="#fef3c7" stroke="#0f172a" stroke-width="3.5" stroke-linejoin="round"/>` +
      `<line x1="126" y1="58" x2="126" y2="180" stroke="#e11d48" stroke-width="2.8" stroke-dasharray="6 4"/>` +
      `<path d="M 126 164 L 142 164 L 142 180" fill="none" stroke="#e11d48" stroke-width="2.2"/>` +
      labelPill(160, 28, `${spec.top}${unit}`, '#92400e', '#fffbeb', '#fcd34d', 16) +
      labelPill(160, 210, `${spec.bottom}${unit}`, '#92400e', '#fffbeb', '#fcd34d', 16) +
      labelPill(172, 120, `${spec.height}${unit}`, '#9f1239', '#fff1f2', '#fda4af', 16);
  } else if (spec.kind === 'rhombus') {
    inner =
      `<polygon points="160,34 264,120 160,206 56,120" fill="#ede9fe" stroke="#0f172a" stroke-width="3.5" stroke-linejoin="round"/>` +
      `<line x1="160" y1="34" x2="160" y2="206" stroke="#e11d48" stroke-width="2.8" stroke-dasharray="6 4"/>` +
      `<line x1="56" y1="120" x2="264" y2="120" stroke="#2563eb" stroke-width="2.8" stroke-dasharray="6 4"/>` +
      `<path d="M 160 106 L 174 106 L 174 120" fill="none" stroke="#0f172a" stroke-width="2"/>` +
      labelPill(160, 18, `${spec.d1}${unit}`, '#9f1239', '#fff1f2', '#fda4af', 15) +
      labelPill(274, 120, `${spec.d2}${unit}`, '#1e3a8a', '#eff6ff', '#93c5fd', 15);
  } else if (spec.kind === 'circle') {
    inner = `<circle cx="160" cy="120" r="84" fill="#e0f2fe" stroke="#0f172a" stroke-width="3.5"/>`;
    inner += `<circle cx="160" cy="120" r="4.5" fill="#0f172a"/>`;
    if (spec.diameter !== undefined) {
      inner +=
        `<line x1="76" y1="120" x2="244" y2="120" stroke="#e11d48" stroke-width="4"/>` +
        labelPill(160, 90, `${spec.diameter}${unit}`, '#9f1239', '#fff1f2', '#fda4af', 18);
    } else if (spec.radius !== undefined) {
      inner +=
        `<line x1="160" y1="120" x2="244" y2="120" stroke="#2563eb" stroke-width="4"/>` +
        labelPill(202, 92, `${spec.radius}${unit}`, '#1e3a8a', '#eff6ff', '#93c5fd', 18);
    }
  }

  return wrapSvgDataUrl(inner);
}

export type AngleDiagramSpec =
  | { kind: 'triangle_missing'; angleA: number; angleB: number }
  | { kind: 'straight_line'; angleA: number }
  | { kind: 'quadrilateral_missing'; angleA: number; angleB: number; angleC: number };

export function createAngleDiagramSvg(spec: AngleDiagramSpec): string {
  let inner = '';
  if (spec.kind === 'straight_line') {
    const rad = ((180 - spec.angleA) * Math.PI) / 180;
    const cx = 160;
    const cy = 176;
    const rayLen = 112;
    const rx = cx + Math.cos(rad) * rayLen;
    const ry = cy - Math.sin(rad) * rayLen;
    const arcR = 46;
    const ax = cx + Math.cos(rad) * arcR;
    const ay = cy - Math.sin(rad) * arcR;
    inner =
      `<line x1="36" y1="${cy}" x2="284" y2="${cy}" stroke="#0f172a" stroke-width="4" stroke-linecap="round"/>` +
      `<line x1="${cx}" y1="${cy}" x2="${rx.toFixed(1)}" y2="${ry.toFixed(1)}" stroke="#0f172a" stroke-width="4" stroke-linecap="round"/>` +
      // Left arc (known angleA)
      `<path d="M ${cx - arcR} ${cy} A ${arcR} ${arcR} 0 0 1 ${ax.toFixed(1)} ${ay.toFixed(1)}" fill="rgba(59,130,246,0.2)" stroke="#2563eb" stroke-width="2.5"/>` +
      // Right arc (unknown ?)
      `<path d="M ${ax.toFixed(1)} ${ay.toFixed(1)} A ${arcR} ${arcR} 0 0 1 ${cx + arcR} ${cy}" fill="rgba(225,29,72,0.2)" stroke="#e11d48" stroke-width="2.5"/>` +
      `<circle cx="${cx}" cy="${cy}" r="4.5" fill="#0f172a"/>` +
      labelPill(96, 128, `${spec.angleA}°`, '#1e3a8a', '#eff6ff', '#93c5fd', 18) +
      labelPill(230, 128, `?°`, '#9f1239', '#fff1f2', '#fda4af', 18);
  } else if (spec.kind === 'triangle_missing') {
    inner =
      `<polygon points="154,42 52,190 268,190" fill="#f8fafc" stroke="#0f172a" stroke-width="3.8" stroke-linejoin="round"/>` +
      `<path d="M 88 190 A 36 36 0 0 0 72 161" fill="rgba(59,130,246,0.22)" stroke="#2563eb" stroke-width="2.5"/>` +
      `<path d="M 232 190 A 36 36 0 0 1 247 162" fill="rgba(16,185,129,0.22)" stroke="#059669" stroke-width="2.5"/>` +
      `<path d="M 134 72 A 36 36 0 0 0 175 70" fill="rgba(225,29,72,0.25)" stroke="#e11d48" stroke-width="2.8"/>` +
      labelPill(102, 162, `${spec.angleA}°`, '#1e3a8a', '#eff6ff', '#93c5fd', 16) +
      labelPill(218, 162, `${spec.angleB}°`, '#065f46', '#ecfdf5', '#6ee7b7', 16) +
      labelPill(154, 98, `?°`, '#9f1239', '#fff1f2', '#fda4af', 18);
  } else {
    inner =
      `<polygon points="78,62 238,50 266,184 54,192" fill="#f8fafc" stroke="#0f172a" stroke-width="3.8" stroke-linejoin="round"/>` +
      labelPill(104, 94, `${spec.angleA}°`, '#1e3a8a', '#eff6ff', '#93c5fd', 15) +
      labelPill(212, 86, `${spec.angleB}°`, '#065f46', '#ecfdf5', '#6ee7b7', 15) +
      labelPill(92, 164, `${spec.angleC}°`, '#92400e', '#fffbeb', '#fcd34d', 15) +
      labelPill(226, 158, `?°`, '#9f1239', '#fff1f2', '#fda4af', 17);
  }

  return wrapSvgDataUrl(inner);
}

/**
 * Japanese textbook fraction tape diagram (テープ図).
 * Supports single fraction (`numerator / denominator`) or two-part addition bar.
 */
export function createFractionBarSvg(
  numerator: number,
  denominator: number,
  secondNumerator?: number
): string {
  const safeDen = Math.max(2, denominator);
  const totalWidth = 264;
  const barX = 28;
  const barY = 82;
  const barH = 68;
  const cellW = totalWidth / safeDen;

  const cells: string[] = [];
  for (let i = 0; i < safeDen; i++) {
    let fill = '#f1f5f9';
    if (i < numerator) fill = '#3b82f6';
    else if (secondNumerator !== undefined && i < numerator + secondNumerator) fill = '#f59e0b';
    cells.push(
      `<rect x="${(barX + i * cellW).toFixed(1)}" y="${barY}" width="${cellW.toFixed(1)}" height="${barH}" fill="${fill}" stroke="#0f172a" stroke-width="2.5"/>`
    );
  }

  const topBracket =
    secondNumerator !== undefined
      ? labelPill(barX + (numerator * cellW) / 2, 54, `${numerator}/${safeDen}`, '#1e3a8a', '#eff6ff', '#93c5fd', 15) +
        labelPill(
          barX + numerator * cellW + (secondNumerator * cellW) / 2,
          54,
          `${secondNumerator}/${safeDen}`,
          '#92400e',
          '#fffbeb',
          '#fcd34d',
          15
        )
      : labelPill(barX + (Math.min(numerator, safeDen) * cellW) / 2, 54, `? / ${safeDen}`, '#1e3a8a', '#eff6ff', '#93c5fd', 16);

  return wrapSvgDataUrl(
    cells.join('') +
      topBracket +
      `<text x="160" y="186" text-anchor="middle" font-size="16" font-weight="800" fill="#475569">0 ← 1 (${safeDen}/${safeDen}) →</text>`
  );
}

/**
 * Clean isometric 3D rectangular prism / cube with labeled edges.
 */
export function createVolumeBoxSvg(length: number, width: number, height: number, unit = 'cm'): string {
  const isCube = length === width && width === height;
  const x0 = 76;
  const y0 = 96;
  const fw = isCube ? 108 : 132;
  const fh = isCube ? 96 : 86;
  const dx = 48;
  const dy = -34;

  const front = `<rect x="${x0}" y="${y0}" width="${fw}" height="${fh}" fill="#bfdbfe" stroke="#0f172a" stroke-width="3.2" stroke-linejoin="round"/>`;
  const top = `<polygon points="${x0},${y0} ${x0 + dx},${y0 + dy} ${x0 + fw + dx},${y0 + dy} ${x0 + fw},${y0}" fill="#dbeafe" stroke="#0f172a" stroke-width="3.2" stroke-linejoin="round"/>`;
  const side = `<polygon points="${x0 + fw},${y0} ${x0 + fw + dx},${y0 + dy} ${x0 + fw + dx},${y0 + fh + dy} ${x0 + fw},${y0 + fh}" fill="#93c5fd" stroke="#0f172a" stroke-width="3.2" stroke-linejoin="round"/>`;
  const hidden =
    `<line x1="${x0}" y1="${y0 + fh}" x2="${x0 + dx}" y2="${y0 + fh + dy}" stroke="#64748b" stroke-width="1.8" stroke-dasharray="5 5"/>` +
    `<line x1="${x0 + dx}" y1="${y0 + fh + dy}" x2="${x0 + fw + dx}" y2="${y0 + fh + dy}" stroke="#64748b" stroke-width="1.8" stroke-dasharray="5 5"/>` +
    `<line x1="${x0 + dx}" y1="${y0 + dy}" x2="${x0 + dx}" y2="${y0 + fh + dy}" stroke="#64748b" stroke-width="1.8" stroke-dasharray="5 5"/>`;

  const labels =
    labelPill(x0 + fw / 2, y0 + fh + 28, `${length}${unit}`, '#1e3a8a', '#eff6ff', '#93c5fd', 15) +
    labelPill(x0 - 34, y0 + fh / 2, `${height}${unit}`, '#9f1239', '#fff1f2', '#fda4af', 15) +
    labelPill(x0 + fw + dx + 6, y0 + fh - 4, `${width}${unit}`, '#065f46', '#ecfdf5', '#6ee7b7', 14);

  return wrapSvgDataUrl(top + side + front + hidden + labels);
}

export type SymmetryShapeKind =
  | 'square'
  | 'equilateral_triangle'
  | 'rectangle'
  | 'parallelogram'
  | 'isosceles_triangle'
  | 'rhombus'
  | 'circle'
  | 'regular_pentagon';

/**
 * Clean symmetry figure WITHOUT symmetry lines drawn so the diagram never gives away the answer.
 */
export function createSymmetryDiagramSvg(shape: SymmetryShapeKind): string {
  if (shape === 'regular_pentagon') {
    const cx = 160;
    const cy = 126;
    const r = 82;
    const pts: string[] = [];
    for (let i = 0; i < 5; i++) {
      const a = (i * 72 - 90) * (Math.PI / 180);
      pts.push(`${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`);
    }
    return wrapSvgDataUrl(
      `<polygon points="${pts.join(' ')}" fill="#e0e7ff" stroke="#0f172a" stroke-width="4" stroke-linejoin="round"/>`
    );
  }
  return createBasicShapeSvg(shape, { showMarks: false, showDiagonals: false });
}
