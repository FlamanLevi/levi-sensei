import * as THREE from 'three';

export interface ChoroQPlateDrawOptions {
  plateId?: string;
  number: number;
  classLabel?: string;
}

export const CHOROQ_PLATE_IDS = [
  'racing_white',
  'kei_yellow',
  'diplomatic_blue',
  'tokyo_sakura',
  'gold_champion',
  'carbon_fiber',
  'checkerboard',
  'showa_green',
  'cyber_neon',
  'crimson_stripe',
  'mt_fuji',
  'rainbow_prism',
  'vintage_brass',
] as const;

export const CHOROQ_RIM_IDS = [
  'classic_5spoke',
  'deep_dish_gold',
  'turbofan_aero',
  'star_alloy',
  'multi_mesh',
  'neon_cyan_ring',
  'crimson_blade',
  'carbon_disc',
  'white_rally',
  'chrome_wire',
  'sakura_petal',
] as const;

function safeRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.rect(x, y, w, h);
  }
}

interface PlateStylePalette {
  bg: string;
  bg2?: string;
  border: string;
  banner: string;
  bannerText: string;
  numColor: string;
  motif?: 'sakura' | 'carbon' | 'checker' | 'fuji' | 'rainbow' | 'stripe';
}

const PLATE_PALETTES: Record<string, PlateStylePalette> = {
  racing_white: {
    bg: '#f8fafc',
    border: '#0f172a',
    banner: '#dc2626',
    bannerText: '#ffffff',
    numColor: '#0f172a',
  },
  kei_yellow: {
    bg: '#facc15',
    border: '#18181b',
    banner: '#18181b',
    bannerText: '#facc15',
    numColor: '#18181b',
  },
  diplomatic_blue: {
    bg: '#1d4ed8',
    border: '#dbeafe',
    banner: '#1e3a8a',
    bannerText: '#fef08a',
    numColor: '#ffffff',
  },
  tokyo_sakura: {
    bg: '#fce7f3',
    bg2: '#fbcfe8',
    border: '#be185d',
    banner: '#db2777',
    bannerText: '#ffffff',
    numColor: '#831843',
    motif: 'sakura',
  },
  gold_champion: {
    bg: '#fef08a',
    bg2: '#d97706',
    border: '#78350f',
    banner: '#78350f',
    bannerText: '#fef08a',
    numColor: '#451a03',
  },
  carbon_fiber: {
    bg: '#1e293b',
    border: '#38bdf8',
    banner: '#0f172a',
    bannerText: '#38bdf8',
    numColor: '#f8fafc',
    motif: 'carbon',
  },
  checkerboard: {
    bg: '#f8fafc',
    border: '#0f172a',
    banner: '#0f172a',
    bannerText: '#ffffff',
    numColor: '#0f172a',
    motif: 'checker',
  },
  showa_green: {
    bg: '#166534',
    border: '#fef08a',
    banner: '#14532d',
    bannerText: '#fef08a',
    numColor: '#fef9c3',
  },
  cyber_neon: {
    bg: '#0f172a',
    bg2: '#172554',
    border: '#22d3ee',
    banner: '#0891b2',
    bannerText: '#ecfeff',
    numColor: '#22d3ee',
  },
  crimson_stripe: {
    bg: '#dc2626',
    border: '#ffffff',
    banner: '#7f1d1d',
    bannerText: '#fef08a',
    numColor: '#ffffff',
    motif: 'stripe',
  },
  mt_fuji: {
    bg: '#bae6fd',
    bg2: '#e0f2fe',
    border: '#1e3a8a',
    banner: '#1e3a8a',
    bannerText: '#ffffff',
    numColor: '#0f172a',
    motif: 'fuji',
  },
  rainbow_prism: {
    bg: '#c084fc',
    border: '#ffffff',
    banner: '#0f172a',
    bannerText: '#fde047',
    numColor: '#ffffff',
    motif: 'rainbow',
  },
  vintage_brass: {
    bg: '#d97706',
    bg2: '#fef3c7',
    border: '#78350f',
    banner: '#451a03',
    bannerText: '#fde68a',
    numColor: '#451a03',
  },
};

/**
 * Draws any of the 13 themed Choro-Q / Suzuka license plates into a rectangular cell on a Canvas2D context.
 * Shared between Suzuka GP's dynamic 5×8 plate atlas (0 extra draw calls!) and individual Choro-Q vehicles.
 */
export function drawChoroQLicensePlateOnContext(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  w: number,
  h: number,
  options: ChoroQPlateDrawOptions
): void {
  const plateId = options.plateId && PLATE_PALETTES[options.plateId] ? options.plateId : 'racing_white';
  const pal = PLATE_PALETTES[plateId];
  const numStr = String(options.number);
  const cleanClass = options.classLabel?.trim();
  const scale = Math.min(w / 102, h / 64);

  ctx.save();
  ctx.translate(x0, y0);

  // Outer backing
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, w, h);

  // Plate surface fill
  if (pal.motif === 'rainbow') {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#ec4899');
    grad.addColorStop(0.28, '#f59e0b');
    grad.addColorStop(0.56, '#10b981');
    grad.addColorStop(0.8, '#3b82f6');
    grad.addColorStop(1, '#a855f7');
    ctx.fillStyle = grad;
  } else if (pal.bg2) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, pal.bg);
    grad.addColorStop(1, pal.bg2);
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = pal.bg;
  }

  ctx.beginPath();
  safeRoundRect(ctx, 2 * scale, 2 * scale, w - 4 * scale, h - 4 * scale, 6 * scale);
  ctx.fill();

  // Optional themed background motif
  if (pal.motif === 'carbon') {
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = Math.max(1, 2 * scale);
    for (let d = -h; d < w + h; d += 10 * scale) {
      ctx.beginPath();
      ctx.moveTo(d, 0);
      ctx.lineTo(d + h, h);
      ctx.stroke();
    }
  } else if (pal.motif === 'checker') {
    const sz = Math.max(4, 8 * scale);
    ctx.fillStyle = '#0f172a';
    for (let cx = 0; cx < w; cx += sz) {
      if (Math.floor(cx / sz) % 2 === 0) {
        ctx.fillRect(cx, h - sz - 3 * scale, sz, sz);
      } else {
        ctx.fillRect(cx, h - 2 * sz - 3 * scale, sz, sz);
      }
    }
  } else if (pal.motif === 'fuji') {
    ctx.fillStyle = '#1e3a8a';
    ctx.beginPath();
    ctx.moveTo(w * 0.14, h * 0.92);
    ctx.lineTo(w * 0.5, h * 0.24);
    ctx.lineTo(w * 0.86, h * 0.92);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(w * 0.39, h * 0.44);
    ctx.lineTo(w * 0.5, h * 0.24);
    ctx.lineTo(w * 0.61, h * 0.44);
    ctx.closePath();
    ctx.fill();
  } else if (pal.motif === 'sakura') {
    ctx.fillStyle = 'rgba(219,39,119,0.28)';
    for (const [px, py] of [
      [0.18, 0.42],
      [0.82, 0.36],
      [0.16, 0.78],
      [0.84, 0.76],
    ]) {
      ctx.beginPath();
      ctx.arc(w * px, h * py, 6 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (pal.motif === 'stripe') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(w * 0.18, 0, 7 * scale, h);
    ctx.fillRect(w * 0.75, 0, 7 * scale, h);
  }

  // Top header bar (class banner or accent strip)
  if (cleanClass) {
    ctx.fillStyle = pal.banner;
    ctx.fillRect(5 * scale, 4 * scale, w - 10 * scale, 18 * scale);
    ctx.fillStyle = pal.bannerText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const classFontSize = Math.max(8, Math.round((cleanClass.length <= 4 ? 13 : 10) * scale));
    ctx.font = `900 ${classFontSize}px "Arial Black", "Trebuchet MS", sans-serif`;
    ctx.fillText(cleanClass, w * 0.5, 13 * scale);
  } else {
    ctx.fillStyle = pal.banner;
    ctx.fillRect(6 * scale, 5 * scale, w - 12 * scale, 9 * scale);
  }

  // Crisp frame border
  ctx.strokeStyle = pal.border;
  ctx.lineWidth = Math.max(1.5, 3.8 * scale);
  ctx.beginPath();
  safeRoundRect(ctx, 3.5 * scale, 3.5 * scale, w - 7 * scale, h - 7 * scale, 5 * scale);
  ctx.stroke();

  // Bold numeral (with soft outline on mt_fuji / rainbow for instant readability)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const baseFont = cleanClass
    ? numStr.length <= 1
      ? 34
      : numStr.length === 2
      ? 29
      : 23
    : numStr.length === 1
    ? 40
    : 34;
  ctx.font = `900 ${Math.max(10, Math.round(baseFont * scale))}px "Impact", "Arial Black", "Trebuchet MS", sans-serif`;
  const textY = cleanClass ? h * 0.67 : h * 0.59;
  if (pal.motif === 'fuji' || pal.motif === 'rainbow' || pal.motif === 'stripe') {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(2, 4 * scale);
    ctx.strokeText(numStr, w * 0.5, textY);
    ctx.fillStyle = pal.motif === 'fuji' ? '#0f172a' : '#090d16';
  } else {
    ctx.fillStyle = pal.numColor;
  }
  ctx.fillText(numStr, w * 0.5, textY);

  ctx.restore();
}

export function createChoroQLicensePlateTexture(options: {
  plateId?: string;
  number?: number;
  classLabel?: string;
}): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    drawChoroQLicensePlateOnContext(ctx, 0, 0, 256, 128, {
      plateId: options.plateId,
      number: options.number ?? 1,
      classLabel: options.classLabel,
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a crisp 256×256 procedural alloy wheel rim face texture for any of the 11 rim designs.
 */
export function createChoroQRimTexture(rimId = 'classic_5spoke', rimHex = 0xe2e8f0): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = 128;
    const cy = 128;
    const baseCss = `#${rimHex.toString(16).padStart(6, '0')}`;

    // Dark recessed brake drum interior
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 256, 256);

    const drawOuterLip = (lipColor: string, innerR = 96) => {
      ctx.beginPath();
      ctx.arc(cx, cy, 124, 0, Math.PI * 2);
      ctx.fillStyle = lipColor;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
      ctx.fillStyle = '#111827';
      ctx.fill();
    };

    const drawSpokes = (count: number, width: number, color: string, len = 104) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = color;
      for (let i = 0; i < count; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI * 2) / count);
        ctx.fillRect(-width / 2, -len, width, len);
        ctx.restore();
      }
      ctx.restore();
    };

    switch (rimId) {
      case 'deep_dish_gold':
        drawOuterLip('#fbbf24', 86);
        drawSpokes(6, 20, '#f59e0b', 90);
        break;
      case 'turbofan_aero':
        drawOuterLip('#e2e8f0', 108);
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(cx, cy, 98, 0, Math.PI * 2);
        ctx.fill();
        drawSpokes(12, 10, '#e11d48', 96);
        break;
      case 'star_alloy':
        drawOuterLip('#f8fafc', 102);
        drawSpokes(5, 28, '#e2e8f0', 104);
        break;
      case 'multi_mesh':
        drawOuterLip('#94a3b8', 98);
        drawSpokes(10, 12, '#cbd5e1', 100);
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(cx, cy, 62, 0, Math.PI * 2);
        ctx.stroke();
        break;
      case 'neon_cyan_ring':
        drawOuterLip('#22d3ee', 100);
        drawSpokes(5, 16, '#0f172a', 96);
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(cx, cy, 88, 0, Math.PI * 2);
        ctx.stroke();
        break;
      case 'crimson_blade':
        drawOuterLip('#18181b', 102);
        drawSpokes(5, 24, '#ef4444', 102);
        break;
      case 'carbon_disc':
        drawOuterLip('#facc15', 106);
        ctx.fillStyle = '#27272a';
        ctx.beginPath();
        ctx.arc(cx, cy, 104, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.lineWidth = 4;
        for (let d = -256; d < 512; d += 22) {
          ctx.beginPath();
          ctx.moveTo(d, 0);
          ctx.lineTo(d + 256, 256);
          ctx.stroke();
        }
        break;
      case 'white_rally':
        drawOuterLip('#ffffff', 96);
        drawSpokes(8, 22, '#f8fafc', 100);
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(cx, cy, 114, 0, Math.PI * 2);
        ctx.stroke();
        break;
      case 'chrome_wire':
        drawOuterLip('#e2e8f0', 98);
        drawSpokes(16, 6, '#f8fafc', 100);
        break;
      case 'sakura_petal':
        drawOuterLip('#f472b6', 102);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.fillStyle = '#fbcfe8';
        for (let i = 0; i < 5; i++) {
          ctx.save();
          ctx.rotate((i * Math.PI * 2) / 5);
          ctx.beginPath();
          ctx.arc(0, -56, 28, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
        break;
      default:
        // classic_5spoke
        drawOuterLip(baseCss, 100);
        drawSpokes(5, 22, baseCss, 102);
        break;
    }

    // Center hubcap + lug nuts
    ctx.beginPath();
    ctx.arc(cx, cy, 30, 0, Math.PI * 2);
    ctx.fillStyle = '#334155';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fillStyle = rimId === 'sakura_petal' ? '#db2777' : '#f59e0b';
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
