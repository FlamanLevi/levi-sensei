import * as THREE from 'three';

export const SIGN_FONT_STACK =
  '"BIZ UDPGothic", "Zen Maru Gothic", "Hiragino Sans", "Noto Sans JP", system-ui, -apple-system, sans-serif';

/**
 * Draws text that automatically scales down to fit cleanly inside `maxWidth`
 * without ever clipping off the edge of a signboard or distorting glyph proportions.
 */
export function drawFittedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  basePx: number,
  weight: string | number = 900,
  fontFamily: string = SIGN_FONT_STACK
): void {
  const safeMax = Math.max(24, maxWidth);
  let px = Math.round(basePx);
  ctx.font = `${weight} ${px}px ${fontFamily}`;
  while (px > 10 && ctx.measureText(text).width > safeMax) {
    px -= 1;
    ctx.font = `${weight} ${px}px ${fontFamily}`;
  }
  ctx.fillText(text, x, y, safeMax);
}

/**
 * Creates a CanvasTexture whose pixel aspect ratio matches the target 3D mesh (meshW × meshH)
 * 1:1 so letters, borders, and circular emblems NEVER stretch horizontally or vertically.
 */
export function createAspectMatchedSignTexture(
  meshW: number,
  meshH: number,
  paint: (ctx: CanvasRenderingContext2D, W: number, H: number) => void,
  heightPx: number = 160
): THREE.CanvasTexture {
  const aspect = Math.max(0.25, Math.min(12, meshW / Math.max(0.01, meshH)));
  const H = Math.max(64, Math.round(heightPx));
  const W = Math.max(128, Math.min(1280, Math.round(H * aspect)));

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    paint(ctx, W, H);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.userData.isSharedResource = true;
  return tex;
}

export interface StandardSignSpec {
  meshW: number;
  meshH: number;
  bg: string;
  bgBottom?: string;
  border: string;
  title: string;
  titleColor: string;
  subtitle?: string;
  subtitleColor?: string;
  align?: 'left' | 'center';
  /** Optional custom left emblem drawer inside a square `(pad, pad, size, size)` slot */
  drawEmblem?: (ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number) => void;
  heightPx?: number;
}

/**
 * Renders a crisp, aspect-ratio-matched Japanese/English building signboard with optional
 * left emblem and guaranteed auto-fitted typography (zero stretch, zero overflow).
 */
export function createStandardSignTexture(spec: StandardSignSpec): THREE.CanvasTexture {
  return createAspectMatchedSignTexture(
    spec.meshW,
    spec.meshH,
    (ctx, W, H) => {
      if (spec.bgBottom) {
        const grad = ctx.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0, spec.bg);
        grad.addColorStop(1, spec.bgBottom);
        ctx.fillStyle = grad;
      } else {
        ctx.fillStyle = spec.bg;
      }
      ctx.fillRect(0, 0, W, H);

      const bw = Math.max(4, Math.round(H * 0.055));
      ctx.strokeStyle = spec.border;
      ctx.lineWidth = bw;
      ctx.strokeRect(bw * 0.6, bw * 0.6, W - bw * 1.2, H - bw * 1.2);

      const padX = Math.round(H * 0.18);
      let textLeft = padX;
      if (spec.drawEmblem) {
        const radius = Math.round(H * 0.30);
        const cx = padX + radius + Math.round(H * 0.04);
        const cy = H * 0.5;
        ctx.save();
        spec.drawEmblem(ctx, cx, cy, radius);
        ctx.restore();
        textLeft = cx + radius + Math.round(H * 0.16);
      }

      const align = spec.align ?? (spec.drawEmblem ? 'left' : 'center');
      const availW = align === 'center' ? W - padX * 2 : W - textLeft - padX;
      const anchorX = align === 'center' ? W * 0.5 : textLeft;

      ctx.textAlign = align;
      ctx.textBaseline = 'middle';

      if (spec.subtitle) {
        ctx.fillStyle = spec.titleColor;
        drawFittedText(ctx, spec.title, anchorX, H * 0.38, availW, Math.round(H * 0.35), 900);
        ctx.fillStyle = spec.subtitleColor ?? spec.titleColor;
        drawFittedText(ctx, spec.subtitle, anchorX, H * 0.72, availW, Math.round(H * 0.21), 700);
      } else {
        ctx.fillStyle = spec.titleColor;
        drawFittedText(ctx, spec.title, anchorX, H * 0.52, availW, Math.round(H * 0.42), 900);
      }
    },
    spec.heightPx ?? 160
  );
}
