import * as THREE from 'three';

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function wrapTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  aniso: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, Math.min(4, aniso));
  tex.needsUpdate = true;
  return tex;
}

/** Crisp white square ceramic tile floor for the Ice Cream Parlor. */
export function createWhiteTileTexture(rx = 8, ry = 8, aniso = 2): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle ceramic highlight variations
  const tiles = 4;
  const step = 256 / tiles;
  for (let y = 0; y < tiles; y++) {
    for (let x = 0; x < tiles; x++) {
      const shade = (x + y) % 2 === 0 ? '#ffffff' : '#f4f7fb';
      ctx.fillStyle = shade;
      ctx.fillRect(x * step + 2, y * step + 2, step - 4, step - 4);
    }
  }
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3;
  for (let i = 0; i <= tiles; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * step);
    ctx.lineTo(256, i * step);
    ctx.stroke();
  }
  return wrapTexture(c, rx, ry, aniso);
}

/** Pastel strawberry-pink and cream vertical striped awning for the Ice Cream Parlor. */
export function createParlorAwningTexture(rx = 6, ry = 1, aniso = 2): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256);
  ctx.fillStyle = '#fff9f5';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#f47292';
  ctx.fillRect(0, 0, 128, 256);
  // Subtle woven trim line
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(118, 0, 10, 256);
  return wrapTexture(c, rx, ry, aniso);
}

/** Rich old-world dark walnut hardwood planks for the Pizzeria dining room. */
export function createDarkWoodFloorTexture(rx = 6, ry = 6, aniso = 2): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256);
  ctx.fillStyle = '#3b2416';
  ctx.fillRect(0, 0, 256, 256);

  const planks = 6;
  const ph = 256 / planks;
  const shades = ['#472c1c', '#3d2517', '#4f3220', '#382215', '#4a2e1d', '#402719'];
  for (let i = 0; i < planks; i++) {
    const y = i * ph;
    ctx.fillStyle = shades[i % shades.length];
    ctx.fillRect(0, y, 256, ph - 2);
    // Subtle wood grain streaks
    ctx.strokeStyle = 'rgba(24, 12, 6, 0.25)';
    ctx.lineWidth = 1.5;
    for (let g = 0; g < 5; g++) {
      ctx.beginPath();
      ctx.moveTo(0, y + 6 + g * 8);
      ctx.bezierCurveTo(85, y + 4 + g * 8, 170, y + 9 + g * 8, 256, y + 6 + g * 8);
      ctx.stroke();
    }
    // Plank seam
    ctx.fillStyle = '#24140c';
    ctx.fillRect(0, y + ph - 2, 256, 2);
    // Staggered cross joint
    const jx = ((i * 97 + 40) % 210) + 20;
    ctx.fillRect(jx, y, 2, ph);
  }
  return wrapTexture(c, rx, ry, aniso);
}

/** Classic Old-World Italian Red, Cream-White & Tuscan Green Striped Wallpaper. */
export function createItalianStripeWallpaperTexture(rx = 8, ry = 1, aniso = 2): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256);
  // Warm cream base
  ctx.fillStyle = '#f6ecd9';
  ctx.fillRect(0, 0, 256, 256);

  // Venetian red wide stripe
  ctx.fillStyle = '#a32828';
  ctx.fillRect(0, 0, 74, 256);
  // Fine gold pinstripe border
  ctx.fillStyle = '#d4af66';
  ctx.fillRect(74, 0, 4, 256);

  // Cream white band (78..126)

  // Tuscan basil green wide stripe
  ctx.fillStyle = '#24663c';
  ctx.fillRect(128, 0, 74, 256);
  // Fine gold pinstripe border
  ctx.fillStyle = '#d4af66';
  ctx.fillRect(202, 0, 4, 256);

  // Subtle woven damask vertical texture lines
  ctx.fillStyle = 'rgba(0, 0, 0, 0.045)';
  for (let x = 0; x < 256; x += 8) {
    ctx.fillRect(x, 0, 2, 256);
  }
  return wrapTexture(c, rx, ry, aniso);
}

/** Warm wood-panel wainscoting for the lower half of the Pizzeria dining room walls. */
export function createWoodWainscotingTexture(rx = 8, ry = 1, aniso = 2): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256);
  ctx.fillStyle = '#5a3620';
  ctx.fillRect(0, 0, 256, 256);

  // Recessed raised-panel frame
  const panels = 2;
  const pw = 256 / panels;
  for (let i = 0; i < panels; i++) {
    const x = i * pw;
    ctx.fillStyle = '#6c4228';
    ctx.fillRect(x + 12, 18, pw - 24, 220);
    ctx.strokeStyle = '#3c2213';
    ctx.lineWidth = 4;
    ctx.strokeRect(x + 12, 18, pw - 24, 220);

    ctx.strokeStyle = '#875736';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 22, 28, pw - 44, 200);
  }
  return wrapTexture(c, rx, ry, aniso);
}

/** Classic red-and-white checkered gingham Italian trattoria tablecloth. */
export function createTrattoriaGinghamTexture(rx = 4, ry = 4, aniso = 2): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256);
  ctx.fillStyle = '#fcf8f0';
  ctx.fillRect(0, 0, 256, 256);

  const cell = 32;
  for (let y = 0; y < 256; y += cell) {
    for (let x = 0; x < 256; x += cell) {
      const ix = (x / cell) | 0;
      const iy = (y / cell) | 0;
      if (ix % 2 === 0 && iy % 2 === 0) {
        ctx.fillStyle = 'rgba(188, 36, 42, 0.9)';
        ctx.fillRect(x, y, cell, cell);
      } else if (ix % 2 === 0 || iy % 2 === 0) {
        ctx.fillStyle = 'rgba(205, 76, 78, 0.38)';
        ctx.fillRect(x, y, cell, cell);
      }
    }
  }
  return wrapTexture(c, rx, ry, aniso);
}

/** Gleaming white subway tile walls for the Pizzeria Kitchen. */
export function createSubwayTileTexture(rx = 6, ry = 4, aniso = 2): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256);
  ctx.fillStyle = '#d4dbe3';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const cols = 4;
  const rh = 256 / rows;
  const cw = 256 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw / 2);
    for (let col = -1; col <= cols; col++) {
      const x = col * cw + offset;
      const y = r * rh;
      const grad = ctx.createLinearGradient(x, y, x, y + rh);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.85, '#f6f8fa');
      grad.addColorStop(1, '#e8edf2');
      ctx.fillStyle = grad;
      ctx.fillRect(x + 2, y + 2, cw - 4, rh - 4);
    }
  }
  return wrapTexture(c, rx, ry, aniso);
}

/** Classic black-and-white checkered tile floor for the Pizzeria Kitchen. */
export function createCheckerFloorTexture(rx = 6, ry = 6, aniso = 2): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256);
  const step = 64;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#f8fafc' : '#1e242b';
      ctx.fillRect(x * step, y * step, step, step);
    }
  }
  ctx.strokeStyle = 'rgba(120, 130, 145, 0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * step);
    ctx.lineTo(256, i * step);
    ctx.stroke();
  }
  return wrapTexture(c, rx, ry, aniso);
}

/** Rustic stone & kiln-fired terracotta brick texture for the Wood-Fired Pizza Oven. */
export function createStoneOvenTexture(rx = 3, ry = 2, aniso = 2): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256);
  ctx.fillStyle = '#75685c';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const cols = 4;
  const rh = 256 / rows;
  const cw = 256 / cols;
  const brickTones = ['#9e654b', '#8e5a44', '#b07a5c', '#7d5b49', '#a66f53', '#8c6b58'];

  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const idx = (r * 7 + col * 3 + 12) % brickTones.length;
      ctx.fillStyle = brickTones[idx];
      ctx.fillRect(col * cw + off + 3, r * rh + 3, cw - 6, rh - 6);
      // Warm highlight top edge
      ctx.fillStyle = 'rgba(255, 226, 196, 0.16)';
      ctx.fillRect(col * cw + off + 4, r * rh + 4, cw - 8, 4);
    }
  }
  return wrapTexture(c, rx, ry, aniso);
}

/** Subtle brushed stainless steel for kitchen counters, shelves & appliances. */
export function createBrushedSteelTexture(rx = 2, ry = 2, aniso = 2): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#dbe2ea');
  grad.addColorStop(0.5, '#c7d0da');
  grad.addColorStop(1, '#dce3ec');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(60,70,85,0.06)';
    ctx.fillRect(0, y, 256, 1);
  }
  return wrapTexture(c, rx, ry, aniso);
}
