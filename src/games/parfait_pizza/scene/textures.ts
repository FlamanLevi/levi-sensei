import * as THREE from 'three';
import type { IceCreamFlavorId } from '../orderRules';

/**
 * Universal Platform Scale Invariant (`1 Three.js unit = 1 meter`).
 * Culinary builders author local geometry in tabletop decimeters (1 local unit = 10cm)
 * for Rapier physics stability and wrap their exported root groups at `0.1×` so every
 * dish, studio turntable, and hero environment lives in true real-world meters.
 */
export const CULINARY_METER_SCALE = 0.1;

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export interface StudioTextureLibrary {
  woodAlbedo: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  tableAlbedo: THREE.CanvasTexture;
  tableBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  vanillaAlbedo: THREE.CanvasTexture;
  vanillaBump: THREE.CanvasTexture;
  iceCreamAlbedos: Record<IceCreamFlavorId, THREE.CanvasTexture>;
  granolaAlbedo: THREE.CanvasTexture;
  granolaBump: THREE.CanvasTexture;
  strawberryAlbedo: THREE.CanvasTexture;
  strawberryBump: THREE.CanvasTexture;
  kiwiFace: THREE.CanvasTexture;
  kiwiSkin: THREE.CanvasTexture;
  orangeFace: THREE.CanvasTexture;
  orangeRind: THREE.CanvasTexture;
  bananaFace: THREE.CanvasTexture;
  melonFlesh: THREE.CanvasTexture;
  melonRind: THREE.CanvasTexture;
  pineappleFlesh: THREE.CanvasTexture;
  peachSkin: THREE.CanvasTexture;
  appleSkin: THREE.CanvasTexture;
  crustAlbedo: THREE.CanvasTexture;
  crustBump: THREE.CanvasTexture;
  sauceAlbedo: THREE.CanvasTexture;
  sauceBump: THREE.CanvasTexture;
  cheeseAlbedo: THREE.CanvasTexture;
  cheeseBump: THREE.CanvasTexture;
  bakedCheeseAlbedo: THREE.CanvasTexture;
  bakedCheeseAlpha: THREE.CanvasTexture;
  tomatoSlice: THREE.CanvasTexture;
  mushroomSlice: THREE.CanvasTexture;
  onionRing: THREE.CanvasTexture;
  carrotSlice: THREE.CanvasTexture;
  cucumberSlice: THREE.CanvasTexture;
  potatoSlice: THREE.CanvasTexture;
  cabbageLeaf: THREE.CanvasTexture;
  sausageSlice: THREE.CanvasTexture;
  dispose: () => void;
}

export function createStudioTextures(maxAnisotropy: number): StudioTextureLibrary {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));
  const all: THREE.Texture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    all.push(t);
    return t;
  };

  // 1. Warm oak wood (turntable & pizza peel)
  const woodAlbedo = track(buildWoodTexture(aniso, false));
  const woodBump = track(buildWoodTexture(aniso, true));

  // 2. Warm sunlit travertine stone tabletop
  const tableAlbedo = track(buildTableTexture(aniso, false));
  const tableBump = track(buildTableTexture(aniso, true));

  // 3. Soft radial contact shadow
  const contactShadow = track(buildContactShadowTexture(aniso));

  // 4. Ice cream flavor textures (vanilla + 9 artisanal Japanese parlor flavors)
  const vanillaAlbedo = track(buildVanillaIceCreamTexture(aniso, false));
  const vanillaBump = track(buildVanillaIceCreamTexture(aniso, true));
  const iceCreamAlbedos: Record<IceCreamFlavorId, THREE.CanvasTexture> = {
    vanilla: vanillaAlbedo,
    chocolate: track(buildIceCreamFlavorTexture('chocolate', aniso)),
    strawberry: track(buildIceCreamFlavorTexture('strawberry', aniso)),
    matcha: track(buildIceCreamFlavorTexture('matcha', aniso)),
    choco_mint: track(buildIceCreamFlavorTexture('choco_mint', aniso)),
    mango: track(buildIceCreamFlavorTexture('mango', aniso)),
    blueberry: track(buildIceCreamFlavorTexture('blueberry', aniso)),
    cookies_cream: track(buildIceCreamFlavorTexture('cookies_cream', aniso)),
    caramel: track(buildIceCreamFlavorTexture('caramel', aniso)),
    soda: track(buildIceCreamFlavorTexture('soda', aniso)),
  };

  // 5. Granola / crispy cornflake base
  const granolaAlbedo = track(buildGranolaTexture(aniso, false));
  const granolaBump = track(buildGranolaTexture(aniso, true));

  // 6. Fruits
  const strawberryAlbedo = track(buildStrawberryTexture(aniso, false));
  const strawberryBump = track(buildStrawberryTexture(aniso, true));
  const kiwiFace = track(buildKiwiFaceTexture(aniso));
  const kiwiSkin = track(buildKiwiSkinTexture(aniso));
  const orangeFace = track(buildOrangeFaceTexture(aniso));
  const orangeRind = track(buildOrangeRindTexture(aniso));
  const bananaFace = track(buildBananaFaceTexture(aniso));
  const melonFlesh = track(buildMelonFleshTexture(aniso));
  const melonRind = track(buildMelonRindTexture(aniso));
  const pineappleFlesh = track(buildPineappleTexture(aniso));
  const peachSkin = track(buildPeachTexture(aniso));
  const appleSkin = track(buildAppleSkinTexture(aniso));

  // 7. Pizza base & toppings
  const crustAlbedo = track(buildCrustTexture(aniso, false));
  const crustBump = track(buildCrustTexture(aniso, true));
  const sauceAlbedo = track(buildSauceTexture(aniso, false));
  const sauceBump = track(buildSauceTexture(aniso, true));
  const cheeseAlbedo = track(buildCheeseTexture(aniso, false));
  const cheeseBump = track(buildCheeseTexture(aniso, true));
  const bakedCheeseAlbedo = track(buildBakedCheeseAlbedo(aniso));
  const bakedCheeseAlpha = track(buildBakedCheeseAlpha(aniso));

  const tomatoSlice = track(buildTomatoSliceTexture(aniso));
  const mushroomSlice = track(buildMushroomTexture(aniso));
  const onionRing = track(buildOnionTexture(aniso));
  const carrotSlice = track(buildCarrotSliceTexture(aniso));
  const cucumberSlice = track(buildCucumberSliceTexture(aniso));
  const potatoSlice = track(buildPotatoTexture(aniso));
  const cabbageLeaf = track(buildCabbageTexture(aniso));
  const sausageSlice = track(buildSausageTexture(aniso));

  return {
    woodAlbedo,
    woodBump,
    tableAlbedo,
    tableBump,
    contactShadow,
    vanillaAlbedo,
    vanillaBump,
    iceCreamAlbedos,
    granolaAlbedo,
    granolaBump,
    strawberryAlbedo,
    strawberryBump,
    kiwiFace,
    kiwiSkin,
    orangeFace,
    orangeRind,
    bananaFace,
    melonFlesh,
    melonRind,
    pineappleFlesh,
    peachSkin,
    appleSkin,
    crustAlbedo,
    crustBump,
    sauceAlbedo,
    sauceBump,
    cheeseAlbedo,
    cheeseBump,
    bakedCheeseAlbedo,
    bakedCheeseAlpha,
    tomatoSlice,
    mushroomSlice,
    onionRing,
    carrotSlice,
    cucumberSlice,
    potatoSlice,
    cabbageLeaf,
    sausageSlice,
    dispose: () => {
      for (const tex of all) {
        tex.dispose();
      }
    },
  };
}

function buildWoodTexture(aniso: number, isBump: boolean): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  const rand = createRng(101);
  ctx.fillStyle = isBump ? '#808080' : '#AF8250';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 160; i++) {
    const y = rand() * 512;
    const thickness = 1 + rand() * 4.5;
    const waveAmp = 2 + rand() * 7;
    const freq = 0.008 + rand() * 0.012;
    const phase = rand() * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= 512; x += 16) {
      ctx.lineTo(x, y + Math.sin(x * freq + phase) * waveAmp);
    }
    const tone = rand();
    if (isBump) {
      const v = Math.floor(95 + tone * 75);
      ctx.strokeStyle = `rgba(${v},${v},${v},0.45)`;
    } else {
      const r = Math.floor(155 + tone * 55);
      const g = Math.floor(110 + tone * 45);
      const b = Math.floor(68 + tone * 32);
      ctx.strokeStyle = `rgba(${r},${g},${b},0.34)`;
    }
    ctx.lineWidth = thickness;
    ctx.stroke();
  }

  // Subtle wood pores
  for (let i = 0; i < 900; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const w = 6 + rand() * 18;
    ctx.fillStyle = isBump ? 'rgba(40,40,40,0.22)' : 'rgba(92,58,30,0.16)';
    ctx.fillRect(x, y, w, 1.2);
  }
  return finalizeTexture(canvas, !isBump, aniso, 1, 1);
}

function buildTableTexture(aniso: number, isBump: boolean): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  const rand = createRng(202);
  ctx.fillStyle = isBump ? '#848484' : '#D5CEC2';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 36; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 35 + rand() * 110;
    const grad = ctx.createRadialGradient(x, y, 4, x, y, r);
    if (isBump) {
      const v = rand() > 0.5 ? 148 : 112;
      grad.addColorStop(0, `rgba(${v},${v},${v},0.22)`);
      grad.addColorStop(1, 'rgba(130,130,130,0)');
    } else {
      const warm = rand() > 0.5 ? '219,211,197' : '242,239,233';
      grad.addColorStop(0, `rgba(${warm},0.32)`);
      grad.addColorStop(1, 'rgba(231,226,216,0)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
  }

  // Subtle travertine mineral speckles
  for (let i = 0; i < 1800; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const s = 0.8 + rand() * 2;
    ctx.fillStyle = isBump
      ? `rgba(${rand() > 0.5 ? 155 : 100},${rand() > 0.5 ? 155 : 100},${rand() > 0.5 ? 155 : 100},0.25)`
      : `rgba(175,166,150,${0.08 + rand() * 0.14})`;
    ctx.fillRect(x, y, s, s);
  }
  return finalizeTexture(canvas, !isBump, aniso, 3, 3);
}

function buildContactShadowTexture(aniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
  grad.addColorStop(0, 'rgba(28, 22, 16, 0.58)');
  grad.addColorStop(0.55, 'rgba(28, 22, 16, 0.24)');
  grad.addColorStop(1, 'rgba(28, 22, 16, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  return tex;
}

function buildVanillaIceCreamTexture(aniso: number, isBump: boolean): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  const rand = createRng(303);
  ctx.fillStyle = isBump ? '#828282' : '#F8EBC7';
  ctx.fillRect(0, 0, 512, 512);

  // Creamy soft swirls & frozen crystal texture
  for (let i = 0; i < 420; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 6 + rand() * 26;
    const grad = ctx.createRadialGradient(x, y, 1, x, y, r);
    if (isBump) {
      const v = Math.floor(85 + rand() * 90);
      grad.addColorStop(0, `rgba(${v},${v},${v},0.32)`);
      grad.addColorStop(1, 'rgba(130,130,130,0)');
    } else {
      const shade = rand() > 0.5 ? '255,252,242' : '244,232,203';
      grad.addColorStop(0, `rgba(${shade},0.35)`);
      grad.addColorStop(1, 'rgba(255,247,228,0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine frosty micro-dimples
  for (let i = 0; i < 3200; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const s = 1 + rand() * 2.4;
    if (isBump) {
      const v = Math.floor(65 + rand() * 125);
      ctx.fillStyle = `rgba(${v},${v},${v},0.38)`;
    } else {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(232,216,184,0.2)';
    }
    ctx.fillRect(x, y, s, s);
  }

  // Real Madagascar vanilla bean specks
  if (!isBump) {
    for (let i = 0; i < 240; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const r = 0.7 + rand() * 1.4;
      ctx.fillStyle = `rgba(56, 38, 22, ${0.45 + rand() * 0.4})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return finalizeTexture(canvas, !isBump, aniso, 2, 2);
}

function buildIceCreamFlavorTexture(
  flavor: Exclude<IceCreamFlavorId, 'vanilla'>,
  aniso: number,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);

  const configs: Record<
    Exclude<IceCreamFlavorId, 'vanilla'>,
    {
      seed: number;
      base: string;
      light: string;
      mid: string;
      speck?: string;
      chip?: string;
      swirl?: string;
    }
  > = {
    chocolate: {
      seed: 4101,
      base: '#61341D',
      light: '126,76,46',
      mid: '74,38,18',
      speck: 'rgba(40,18,8,0.6)',
      swirl: 'rgba(46,20,8,0.45)',
    },
    strawberry: {
      seed: 4102,
      base: '#F9A9BA',
      light: '255,212,222',
      mid: '239,134,158',
      speck: 'rgba(196,42,74,0.68)',
      swirl: 'rgba(222,68,104,0.36)',
    },
    matcha: {
      seed: 4103,
      base: '#75A34E',
      light: '154,196,108',
      mid: '96,142,60',
      speck: 'rgba(42,74,24,0.58)',
    },
    choco_mint: {
      seed: 4104,
      base: '#8BE3C7',
      light: '176,245,222',
      mid: '108,208,176',
      chip: '#331A0D',
    },
    mango: {
      seed: 4105,
      base: '#FFB836',
      light: '255,218,118',
      mid: '240,148,28',
      swirl: 'rgba(228,108,18,0.38)',
    },
    blueberry: {
      seed: 4106,
      base: '#9D82DE',
      light: '196,178,244',
      mid: '128,96,200',
      speck: 'rgba(66,34,132,0.72)',
      swirl: 'rgba(84,48,158,0.42)',
    },
    cookies_cream: {
      seed: 4107,
      base: '#F5F1E9',
      light: '255,255,252',
      mid: '234,228,218',
      chip: '#28211E',
    },
    caramel: {
      seed: 4108,
      base: '#DC9142',
      light: '244,186,112',
      mid: '194,114,40',
      swirl: 'rgba(136,64,14,0.52)',
    },
    soda: {
      seed: 4109,
      base: '#82D9F4',
      light: '196,242,255',
      mid: '92,194,232',
      speck: 'rgba(255,255,255,0.68)',
    },
  };

  const cfg = configs[flavor];
  const rand = createRng(cfg.seed);
  ctx.fillStyle = cfg.base;
  ctx.fillRect(0, 0, 256, 256);

  // Soft creamy churn marbling
  for (let i = 0; i < 65; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 10 + rand() * 28;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    const tone = rand() > 0.5 ? cfg.light : cfg.mid;
    grad.addColorStop(0, `rgba(${tone},0.42)`);
    grad.addColorStop(1, `rgba(${tone},0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Optional rich swirl ribbons (strawberry, mango, blueberry, caramel, chocolate)
  if (cfg.swirl) {
    ctx.strokeStyle = cfg.swirl;
    ctx.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const x0 = rand() * 256;
      const y0 = rand() * 256;
      const a = rand() * Math.PI * 2;
      const len = 34 + rand() * 52;
      ctx.lineWidth = 3 + rand() * 6;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(
        x0 + Math.cos(a + 0.7) * len * 0.5,
        y0 + Math.sin(a + 0.7) * len * 0.5,
        x0 + Math.cos(a) * len,
        y0 + Math.sin(a) * len,
      );
      ctx.stroke();
    }
  }

  // Frosty micro-dimples for real ice cream texture
  for (let i = 0; i < 900; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const s = 1 + rand() * 1.8;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, s, s);
  }

  // Optional natural flecks (berry bits, matcha powder, soda sparkle)
  if (cfg.speck) {
    ctx.fillStyle = cfg.speck;
    for (let i = 0; i < 140; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const r = 0.8 + rand() * 1.8;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Optional crunchy dark chocolate chips / Oreo cookie chunks!
  if (cfg.chip) {
    ctx.fillStyle = cfg.chip;
    const chipCount = flavor === 'cookies_cream' ? 95 : 75;
    for (let i = 0; i < chipCount; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const w = 2.5 + rand() * (flavor === 'cookies_cream' ? 5.5 : 4.2);
      const h = 2.0 + rand() * (flavor === 'cookies_cream' ? 4.8 : 3.2);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rand() * Math.PI);
      ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
      ctx.restore();
    }
  }

  return finalizeTexture(canvas, true, aniso, 2, 2);
}

function buildGranolaTexture(aniso: number, isBump: boolean): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = createRng(404);
  ctx.fillStyle = isBump ? '#707070' : '#C68B42';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 600; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const rx = 3 + rand() * 9;
    const ry = 2 + rand() * 6;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rand() * Math.PI);
    if (isBump) {
      const v = Math.floor(70 + rand() * 145);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
    } else {
      const palette = ['#DFAD5B', '#C9893C', '#9E6225', '#EBC47A', '#B2722E'];
      ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
    }
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  return finalizeTexture(canvas, !isBump, aniso, 2, 2);
}

function buildStrawberryTexture(aniso: number, isBump: boolean): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = createRng(505);

  if (isBump) {
    ctx.fillStyle = '#B8B8B8';
    ctx.fillRect(0, 0, 256, 256);
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#E83D3A');
    grad.addColorStop(0.3, '#CC1C28');
    grad.addColorStop(1, '#990F1E');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }

  // Offset grid of recessed achenes (strawberry seeds)
  const rows = 14;
  const cols = 16;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = ((c + (r % 2) * 0.5) / cols) * 256 + (rand() - 0.5) * 3;
      const y = ((r + 0.5) / rows) * 256 + (rand() - 0.5) * 3;
      if (isBump) {
        ctx.fillStyle = '#383838';
        ctx.beginPath();
        ctx.ellipse(x, y, 3.6, 5.0, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#DFDFDF';
        ctx.beginPath();
        ctx.ellipse(x, y, 1.5, 2.3, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(110, 10, 18, 0.55)';
        ctx.beginPath();
        ctx.ellipse(x, y, 3.2, 4.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#E8C55B';
        ctx.beginPath();
        ctx.ellipse(x, y, 1.6, 2.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  return finalizeTexture(canvas, !isBump, aniso, 1, 1);
}

function buildKiwiFaceTexture(aniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const cx = 128;
  const cy = 128;

  // Outer brown fuzzy skin rim
  ctx.fillStyle = '#6D4C2D';
  ctx.fillRect(0, 0, 256, 256);

  // Lush emerald kiwi flesh radial gradient
  const fleshGrad = ctx.createRadialGradient(cx, cy, 12, cx, cy, 118);
  fleshGrad.addColorStop(0, '#EDF5C9');
  fleshGrad.addColorStop(0.24, '#CFE387');
  fleshGrad.addColorStop(0.45, '#7BC038');
  fleshGrad.addColorStop(0.88, '#539A24');
  fleshGrad.addColorStop(0.95, '#4A7F20');
  fleshGrad.addColorStop(1, '#6D4C2D');
  ctx.fillStyle = fleshGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 120, 0, Math.PI * 2);
  ctx.fill();

  // Radiating pale fibers
  ctx.strokeStyle = 'rgba(232, 248, 185, 0.45)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 18, cy + Math.sin(a) * 18);
    ctx.lineTo(cx + Math.cos(a) * 96, cy + Math.sin(a) * 96);
    ctx.stroke();
  }

  // Pale starburst core
  ctx.fillStyle = '#F2F7D4';
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const rad = i % 2 === 0 ? 34 : 22;
    const px = cx + Math.cos(a) * rad;
    const py = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // Ring of glossy black kiwi seeds
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const r = 46 + (i % 2) * 11;
    const sx = cx + Math.cos(a) * r;
    const sy = cy + Math.sin(a) * r;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(a);
    ctx.fillStyle = '#191410';
    ctx.beginPath();
    ctx.ellipse(0, 0, 5.2, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  return finalizeTexture(canvas, true, aniso);
}

function buildKiwiSkinTexture(aniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = createRng(606);
  ctx.fillStyle = '#7A5936';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(165, 130, 82, 0.35)' : 'rgba(65, 42, 20, 0.35)';
    ctx.fillRect(x, y, 2, 3);
  }
  return finalizeTexture(canvas, true, aniso);
}

function buildOrangeFaceTexture(aniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const cx = 128;
  const cy = 128;
  ctx.fillStyle = '#EA7514';
  ctx.fillRect(0, 0, 256, 256);

  // White pith ring
  ctx.fillStyle = '#FFF2D6';
  ctx.beginPath();
  ctx.arc(cx, cy, 114, 0, Math.PI * 2);
  ctx.fill();

  // 10 juicy citrus segments
  const segments = 10;
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2 + 0.06;
    const a1 = ((i + 1) / segments) * Math.PI * 2 - 0.06;
    const segGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 104);
    segGrad.addColorStop(0, '#FFB940');
    segGrad.addColorStop(0.65, '#F58518');
    segGrad.addColorStop(1, '#DE610E');
    ctx.fillStyle = segGrad;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos((a0 + a1) * 0.5) * 14, cy + Math.sin((a0 + a1) * 0.5) * 14);
    ctx.arc(cx, cy, 102, a0, a1);
    ctx.closePath();
    ctx.fill();

    // Subtle pulp vesicle lines
    ctx.strokeStyle = 'rgba(255, 224, 150, 0.32)';
    ctx.lineWidth = 1.4;
    for (let k = 1; k <= 4; k++) {
      const ak = a0 + ((a1 - a0) * k) / 5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ak) * 26, cy + Math.sin(ak) * 26);
      ctx.lineTo(cx + Math.cos(ak) * 96, cy + Math.sin(ak) * 96);
      ctx.stroke();
    }
  }

  // Center white core
  ctx.fillStyle = '#FFF4DC';
  ctx.beginPath();
  ctx.arc(cx, cy, 12, 0, Math.PI * 2);
  ctx.fill();

  return finalizeTexture(canvas, true, aniso);
}

function buildOrangeRindTexture(aniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = createRng(707);
  ctx.fillStyle = '#EE7812';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,165,55,0.35)' : 'rgba(186,74,6,0.28)';
    ctx.beginPath();
    ctx.arc(rand() * 256, rand() * 256, 1.5 + rand() * 2, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(canvas, true, aniso);
}

function buildBananaFaceTexture(aniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const cx = 128;
  const cy = 128;
  ctx.fillStyle = '#E6CE74';
  ctx.fillRect(0, 0, 256, 256);

  const grad = ctx.createRadialGradient(cx, cy, 6, cx, cy, 118);
  grad.addColorStop(0, '#F3DF98');
  grad.addColorStop(0.55, '#FAF0C4');
  grad.addColorStop(0.92, '#F0DF9B');
  grad.addColorStop(1, '#DEC468');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 118, 0, Math.PI * 2);
  ctx.fill();

  // Signature 3-lobed banana seed star
  ctx.strokeStyle = 'rgba(176, 140, 70, 0.38)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * 52, cy + Math.sin(a) * 52);
    ctx.stroke();

    ctx.fillStyle = 'rgba(130, 96, 46, 0.45)';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a + 0.35) * 32, cy + Math.sin(a + 0.35) * 32, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(canvas, true, aniso);
}

function buildMelonFleshTexture(aniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = createRng(808);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#D4F09A');
  grad.addColorStop(0.65, '#A9DD72');
  grad.addColorStop(0.88, '#6DB547');
  grad.addColorStop(1, '#558B39');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(245,255,220,0.18)' : 'rgba(92,155,58,0.14)';
    ctx.fillRect(rand() * 256, rand() * 256, 2 + rand() * 4, 2 + rand() * 4);
  }
  return finalizeTexture(canvas, true, aniso);
}

function buildMelonRindTexture(aniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = createRng(809);
  ctx.fillStyle = '#739D54';
  ctx.fillRect(0, 0, 256, 256);
  // Characteristic Japanese musk melon netting
  ctx.strokeStyle = 'rgba(220, 212, 185, 0.65)';
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 48; i++) {
    ctx.beginPath();
    ctx.moveTo(rand() * 256, 0);
    ctx.bezierCurveTo(rand() * 256, 85, rand() * 256, 170, rand() * 256, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, rand() * 256);
    ctx.bezierCurveTo(85, rand() * 256, 170, rand() * 256, 256, rand() * 256);
    ctx.stroke();
  }
  return finalizeTexture(canvas, true, aniso);
}

function buildPineappleTexture(aniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = createRng(909);
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#FCE05A');
  grad.addColorStop(0.55, '#F2BE26');
  grad.addColorStop(1, '#DE9C14');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Fibrous golden striations
  for (let i = 0; i < 120; i++) {
    const y = rand() * 256;
    ctx.strokeStyle = rand() > 0.5 ? 'rgba(255, 245, 175, 0.35)' : 'rgba(195, 128, 12, 0.25)';
    ctx.lineWidth = 1.5 + rand() * 2.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y + (rand() - 0.5) * 16);
    ctx.stroke();
  }
  return finalizeTexture(canvas, true, aniso);
}

function buildPeachTexture(aniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = createRng(910);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#E85E54');
  grad.addColorStop(0.32, '#F79D6C');
  grad.addColorStop(0.75, '#FAD29A');
  grad.addColorStop(1, '#FCE7BE');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = 'rgba(255, 248, 232, 0.14)';
    ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
  }
  return finalizeTexture(canvas, true, aniso);
}

function buildAppleSkinTexture(aniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = createRng(911);
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, '#C51D26');
  grad.addColorStop(0.5, '#DE3232');
  grad.addColorStop(1, '#A91722');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  // Subtle natural vertical striping and lenticels
  for (let i = 0; i < 55; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(248, 178, 92, 0.16)' : 'rgba(130, 12, 20, 0.18)';
    ctx.fillRect(rand() * 256, 0, 3 + rand() * 6, 256);
  }
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = 'rgba(255, 238, 205, 0.32)';
    ctx.fillRect(rand() * 256, rand() * 256, 1.5, 1.5);
  }
  return finalizeTexture(canvas, true, aniso);
}

function buildCrustTexture(aniso: number, isBump: boolean): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  const rand = createRng(1001);
  ctx.fillStyle = isBump ? '#7D7D7D' : '#C89048';
  ctx.fillRect(0, 0, 512, 512);

  // Baked golden variation
  for (let i = 0; i < 240; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 14 + rand() * 44;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    if (isBump) {
      const v = Math.floor(80 + rand() * 110);
      grad.addColorStop(0, `rgba(${v},${v},${v},0.4)`);
      grad.addColorStop(1, 'rgba(128,128,128,0)');
    } else {
      const tone = rand() > 0.45 ? '227,183,118' : '184,122,56';
      grad.addColorStop(0, `rgba(${tone},0.35)`);
      grad.addColorStop(1, 'rgba(217,167,98,0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Wood-fired artisan leopard char blisters
  for (let i = 0; i < 75; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 4 + rand() * 13;
    const grad = ctx.createRadialGradient(x, y, 1, x, y, r);
    if (isBump) {
      grad.addColorStop(0, 'rgba(235,235,235,0.65)');
      grad.addColorStop(1, 'rgba(128,128,128,0)');
    } else {
      grad.addColorStop(0, 'rgba(72,38,18,0.68)');
      grad.addColorStop(0.6, 'rgba(132,74,30,0.4)');
      grad.addColorStop(1, 'rgba(184,122,56,0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine flour dusting
  for (let i = 0; i < 2400; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    ctx.fillStyle = isBump ? 'rgba(155,155,155,0.22)' : 'rgba(255,248,232,0.18)';
    ctx.fillRect(x, y, 1.8, 1.8);
  }
  return finalizeTexture(canvas, !isBump, aniso, 2, 2);
}

function buildSauceTexture(aniso: number, isBump: boolean): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  const rand = createRng(1002);
  ctx.fillStyle = isBump ? '#808080' : '#A61E14';
  ctx.fillRect(0, 0, 512, 512);

  // Crushed tomato richness
  for (let i = 0; i < 380; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 5 + rand() * 20;
    const grad = ctx.createRadialGradient(x, y, 1, x, y, r);
    if (isBump) {
      const v = Math.floor(80 + rand() * 110);
      grad.addColorStop(0, `rgba(${v},${v},${v},0.45)`);
      grad.addColorStop(1, 'rgba(128,128,128,0)');
    } else {
      const c = rand() > 0.5 ? '210,56,36' : '142,24,18';
      grad.addColorStop(0, `rgba(${c},0.45)`);
      grad.addColorStop(1, 'rgba(185,41,28,0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Oregano & basil herb flecks
  if (!isBump) {
    for (let i = 0; i < 420; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      ctx.fillStyle = rand() > 0.35 ? 'rgba(42,74,28,0.7)' : 'rgba(246,198,110,0.45)';
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rand() * Math.PI);
      ctx.fillRect(-2, -1, 4, 2);
      ctx.restore();
    }
  }
  return finalizeTexture(canvas, !isBump, aniso, 2, 2);
}

function buildCheeseTexture(aniso: number, isBump: boolean): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  const rand = createRng(1003);
  ctx.fillStyle = isBump ? '#808080' : '#F2DA96';
  ctx.fillRect(0, 0, 512, 512);

  // Melted mozzarella puddles
  for (let i = 0; i < 320; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 10 + rand() * 34;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    if (isBump) {
      const v = Math.floor(85 + rand() * 115);
      grad.addColorStop(0, `rgba(${v},${v},${v},0.42)`);
      grad.addColorStop(1, 'rgba(128,128,128,0)');
    } else {
      const tone = rand() > 0.5 ? '255,248,224' : '240,213,142';
      grad.addColorStop(0, `rgba(${tone},0.48)`);
      grad.addColorStop(1, 'rgba(248,231,180,0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Golden caramelized cheese blisters
  for (let i = 0; i < 95; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 4 + rand() * 11;
    const grad = ctx.createRadialGradient(x, y, 1, x, y, r);
    if (isBump) {
      grad.addColorStop(0, 'rgba(235,235,235,0.6)');
      grad.addColorStop(1, 'rgba(128,128,128,0)');
    } else {
      grad.addColorStop(0, 'rgba(192,126,38,0.58)');
      grad.addColorStop(0.65, 'rgba(225,172,72,0.35)');
      grad.addColorStop(1, 'rgba(248,231,180,0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(canvas, !isBump, aniso, 2, 2);
}

/**
 * Oven-broiled golden-brown melted mozzarella albedo for the baked pizza reveal.
 * Saturated warm melted butter-gold base so it stays rich and appetizing (never bleached white)
 * under bright studio/oven lighting, accented with deep caramelized broiled blisters.
 */
function buildBakedCheeseAlbedo(aniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  const rand = createRng(1047);

  // Rich melted mozzarella gold base (warm butter-gold center -> deeper toasted gold near crust)
  const baseGrad = ctx.createRadialGradient(256, 256, 28, 256, 256, 254);
  baseGrad.addColorStop(0, '#f3d27d');
  baseGrad.addColorStop(0.62, '#e6b852');
  baseGrad.addColorStop(1, '#ce8e32');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Creamy stretched melted mozzarella pools & gooey marbling
  for (let i = 0; i < 250; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 12 + rand() * 34;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    const tone = rand() > 0.45 ? '252,228,154' : '226,174,78';
    grad.addColorStop(0, `rgba(${tone},0.52)`);
    grad.addColorStop(1, 'rgba(235,192,102,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Deep caramelized golden-brown oven blisters & broiled leopard spots
  for (let i = 0; i < 185; i++) {
    const a = rand() * Math.PI * 2;
    const dist = Math.sqrt(rand()) * 236;
    const x = 256 + Math.cos(a) * dist;
    const y = 256 + Math.sin(a) * dist;
    const r = 6 + rand() * 16;
    const grad = ctx.createRadialGradient(x, y, 0.8, x, y, r);
    const isDarkBlister = rand() > 0.48;
    if (isDarkBlister) {
      grad.addColorStop(0, 'rgba(132,56,10,0.86)');
      grad.addColorStop(0.42, 'rgba(178,92,22,0.66)');
      grad.addColorStop(0.78, 'rgba(214,142,46,0.3)');
      grad.addColorStop(1, 'rgba(232,184,88,0)');
    } else {
      grad.addColorStop(0, 'rgba(186,104,24,0.72)');
      grad.addColorStop(0.58, 'rgba(218,152,54,0.42)');
      grad.addColorStop(1, 'rgba(232,184,88,0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle baked oregano & basil herb flecks
  for (let i = 0; i < 110; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    ctx.fillStyle = 'rgba(46,74,24,0.52)';
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rand() * Math.PI);
    ctx.fillRect(-2.2, -0.9, 4.4, 1.8);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Organic melted-mozzarella opacity mask so thick golden cheese blankets the pie
 * with a natural wavy edge leaving just a thin peek of crimson sauce near the crust.
 */
function buildBakedCheeseAlpha(aniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = createRng(1048);

  // Start transparent outside the wavy mozzarella perimeter
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 256, 256);

  // Wavy hand-scattered mozzarella coverage disc (narrow crimson sauce peek along crust rim)
  ctx.save();
  ctx.translate(128, 128);
  ctx.beginPath();
  const steps = 64;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const rad = 119 + Math.sin(a * 6) * 4.5 + Math.cos(a * 11) * 3.0;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  // Rich creamy melted mozzarella (~92% opacity)
  ctx.fillStyle = '#ebebeb';
  ctx.fill();
  ctx.restore();

  // Softly feathered perimeter edge
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  const maskGrad = ctx.createRadialGradient(128, 128, 102, 128, 128, 126);
  maskGrad.addColorStop(0, 'rgba(255,255,255,1)');
  maskGrad.addColorStop(0.78, 'rgba(255,255,255,0.97)');
  maskGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = maskGrad;
  ctx.fillRect(0, 0, 256, 256);
  ctx.restore();

  // Thick creamy melted cheese pools & bubbling bridges (~98% solid)
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 110; i++) {
    const x = 16 + rand() * 224;
    const y = 16 + rand() * 224;
    const r = 9 + rand() * 22;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(253,253,253,0.94)');
    g.addColorStop(1, 'rgba(253,253,253,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle melted cheese thin spots (~76% opacity) for natural organic texture
  for (let i = 0; i < 42; i++) {
    const x = 24 + rand() * 208;
    const y = 24 + rand() * 208;
    const r = 6 + rand() * 12;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, 'rgba(192,192,192,0.65)');
    g.addColorStop(1, 'rgba(192,192,192,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

function buildTomatoSliceTexture(aniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const cx = 128;
  const cy = 128;
  ctx.fillStyle = '#BD1F1A';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#E03428';
  ctx.beginPath();
  ctx.arc(cx, cy, 114, 0, Math.PI * 2);
  ctx.fill();

  // Inner pale fleshy wall
  ctx.fillStyle = '#EA5645';
  ctx.beginPath();
  ctx.arc(cx, cy, 98, 0, Math.PI * 2);
  ctx.fill();

  // 4 glossy seed locules
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const lx = cx + Math.cos(a) * 46;
    const ly = cy + Math.sin(a) * 46;
    ctx.fillStyle = '#A81814';
    ctx.beginPath();
    ctx.ellipse(lx, ly, 32, 24, a, 0, Math.PI * 2);
    ctx.fill();

    // Seeds inside locule
    ctx.fillStyle = '#F7DA8C';
    for (let s = 0; s < 5; s++) {
      const sa = a + (s - 2) * 0.25;
      const sx = lx + Math.cos(sa) * 14;
      const sy = ly + Math.sin(sa) * 10;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 4.5, 2.5, sa, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return finalizeTexture(canvas, true, aniso);
}

function buildMushroomTexture(aniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = createRng(1004);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#9E7F63');
  grad.addColorStop(0.28, '#DFD0BC');
  grad.addColorStop(0.6, '#E9DFCE');
  grad.addColorStop(1, '#D3C2AB');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle dark gill pockets & fibrous shading
  ctx.fillStyle = 'rgba(72, 52, 38, 0.55)';
  ctx.beginPath();
  ctx.ellipse(66, 126, 26, 16, 0.2, 0, Math.PI * 2);
  ctx.ellipse(190, 126, 26, 16, -0.2, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 350; i++) {
    ctx.fillStyle = 'rgba(130, 104, 80, 0.14)';
    ctx.fillRect(rand() * 256, rand() * 256, 2, 6);
  }
  return finalizeTexture(canvas, true, aniso);
}

function buildOnionTexture(aniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#F7EEF5';
  ctx.fillRect(0, 0, 256, 256);
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, '#8C2F6A');
  grad.addColorStop(0.22, '#B65B95');
  grad.addColorStop(0.45, '#F6EAF2');
  grad.addColorStop(0.75, '#C673A9');
  grad.addColorStop(1, '#852964');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return finalizeTexture(canvas, true, aniso);
}

function buildCarrotSliceTexture(aniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const cx = 128;
  const cy = 128;
  ctx.fillStyle = '#D95D14';
  ctx.fillRect(0, 0, 256, 256);

  const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 118);
  grad.addColorStop(0, '#FBB45C');
  grad.addColorStop(0.36, '#F48E2B');
  grad.addColorStop(0.46, '#DC6415');
  grad.addColorStop(0.85, '#EE761E');
  grad.addColorStop(1, '#C94E0E');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 118, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 210, 140, 0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 42, cy + Math.sin(a) * 42);
    ctx.lineTo(cx + Math.cos(a) * 105, cy + Math.sin(a) * 105);
    ctx.stroke();
  }
  return finalizeTexture(canvas, true, aniso);
}

function buildCucumberSliceTexture(aniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const cx = 128;
  const cy = 128;
  ctx.fillStyle = '#255E2A';
  ctx.fillRect(0, 0, 256, 256);

  const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 114);
  grad.addColorStop(0, '#C7E7B4');
  grad.addColorStop(0.48, '#DDF2CE');
  grad.addColorStop(0.86, '#B8DF9F');
  grad.addColorStop(0.95, '#599B48');
  grad.addColorStop(1, '#255E2A');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 116, 0, Math.PI * 2);
  ctx.fill();

  // Translucent 3-part seed core
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    for (let s = 0; s < 3; s++) {
      const sa = a + (s - 1) * 0.28;
      const sx = cx + Math.cos(sa) * 38;
      const sy = cy + Math.sin(sa) * 38;
      ctx.fillStyle = 'rgba(246, 252, 232, 0.82)';
      ctx.beginPath();
      ctx.ellipse(sx, sy, 9, 4.5, sa, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return finalizeTexture(canvas, true, aniso);
}

function buildPotatoTexture(aniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = createRng(1005);
  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
  grad.addColorStop(0, '#F5E4B2');
  grad.addColorStop(0.75, '#E4C47C');
  grad.addColorStop(0.93, '#B78142');
  grad.addColorStop(1, '#8C5B29');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Roasted golden speckles + tiny rosemary/pepper flecks
  for (let i = 0; i < 420; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    ctx.fillStyle = rand() > 0.15 ? 'rgba(180,126,56,0.22)' : 'rgba(54,78,34,0.65)';
    ctx.fillRect(x, y, 2.4, 2.4);
  }
  return finalizeTexture(canvas, true, aniso);
}

function buildCabbageTexture(aniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#EEF5DC');
  grad.addColorStop(0.45, '#B6DB7E');
  grad.addColorStop(1, '#79B349');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Crisp leaf veins
  ctx.strokeStyle = 'rgba(244, 252, 224, 0.58)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 10; i++) {
    ctx.beginPath();
    ctx.moveTo(0, i * 28);
    ctx.quadraticCurveTo(128, i * 28 + 14, 256, i * 28 - 8);
    ctx.stroke();
  }
  return finalizeTexture(canvas, true, aniso);
}

function buildSausageTexture(aniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = createRng(1006);
  const cx = 128;
  const cy = 128;

  // Seared brown casing edge
  ctx.fillStyle = '#6B281A';
  ctx.fillRect(0, 0, 256, 256);

  // Savory browned pork/beef sausage interior
  const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 114);
  grad.addColorStop(0, '#BD5E44');
  grad.addColorStop(0.75, '#A2422E');
  grad.addColorStop(0.92, '#782818');
  grad.addColorStop(1, '#581C11');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 116, 0, Math.PI * 2);
  ctx.fill();

  // Marbling fat flecks & cracked pepper/fennel spices
  for (let i = 0; i < 240; i++) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * 102;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    const t = rand();
    if (t > 0.35) {
      ctx.fillStyle = 'rgba(242, 206, 178, 0.52)';
      ctx.beginPath();
      ctx.ellipse(x, y, 2 + rand() * 4, 1.5 + rand() * 3, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    } else if (t > 0.14) {
      ctx.fillStyle = 'rgba(116, 36, 22, 0.52)';
      ctx.beginPath();
      ctx.arc(x, y, 2 + rand() * 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(42, 24, 16, 0.72)';
      ctx.fillRect(x, y, 2.2, 2.2);
    }
  }
  return finalizeTexture(canvas, true, aniso);
}
