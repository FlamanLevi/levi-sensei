import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  BURGER_DRINKS,
  BURGER_SAUCES,
  normalizeBurgerConfig,
  type BurgerConfig,
  type BurgerDrinkId,
  type BurgerProteinId,
  type BurgerSauceId,
  type BurgerSideId,
} from '../orderRules';
import { CULINARY_METER_SCALE, type StudioTextureLibrary } from './textures';
import {
  BURGER_BOTTOM_BUN_TOP_Y,
  type BurgerLayerSpec,
  type BurgerLayerTransform,
} from './burgerPhysics';

export interface BurgerRig {
  root: THREE.Group;
  burgerGroup: THREE.Group;
  hitTarget: THREE.Object3D;
  applyConfig: (
    config: BurgerConfig,
    showTopBun: boolean,
    showTrayMeal: boolean,
    isHero: boolean,
  ) => BurgerLayerSpec[];
  syncFromPhysics: (
    transforms: readonly BurgerLayerTransform[],
    bottomBunSquish: { scaleXZ: number; scaleY: number },
    explodedFactor: number,
  ) => void;
  syncKinematicFallback: (explodedFactor: number) => void;
  animateTrayAndSides: (dt: number) => void;
  dispose: () => void;
}

const cachedBurgerTexMap = new Map<string, THREE.CanvasTexture>();

function createCheckeredPaperTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const cell = 32;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#fffaf0' : '#d62828';
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.needsUpdate = true;
  return tex;
}

function createSesameBunTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 16, 128, 128, 130);
  grad.addColorStop(0, '#e3963e');
  grad.addColorStop(0.7, '#d17b24');
  grad.addColorStop(1, '#b66114');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle baked mottling
  let seed = 7711;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 60; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 8 + rand() * 18;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, rand() > 0.5 ? 'rgba(255,212,140,0.22)' : 'rgba(130,60,10,0.18)');
    g.addColorStop(1, 'rgba(200,120,40,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp toasted sesame seeds on the crown
  ctx.fillStyle = '#fff5d6';
  ctx.strokeStyle = 'rgba(130,72,20,0.45)';
  ctx.lineWidth = 0.8;
  for (let i = 0; i < 95; i++) {
    const a = rand() * Math.PI * 2;
    const dist = Math.sqrt(rand()) * 114;
    const sx = 128 + Math.cos(a) * dist;
    const sy = 128 + Math.sin(a) * dist;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(rand() * Math.PI);
    ctx.beginPath();
    ctx.ellipse(0, 0, 3.6, 1.9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createPattyTexture(protein: BurgerProteinId): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  let seed = protein === 'beef' ? 11 : protein === 'chicken' ? 22 : protein === 'fish' ? 33 : 44;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  if (protein === 'beef') {
    ctx.fillStyle = '#5c2d17';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(110,56,28,0.4)' : 'rgba(38,16,8,0.45)';
      ctx.fillRect(rand() * 256, rand() * 256, 4 + rand() * 8, 4 + rand() * 8);
    }
    // Charbroiled grill marks
    ctx.strokeStyle = 'rgba(28,10,4,0.68)';
    ctx.lineWidth = 10;
    for (let y = 32; y < 256; y += 52) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y + 18);
      ctx.stroke();
    }
  } else if (protein === 'chicken') {
    ctx.fillStyle = '#d4862f';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = rand() > 0.45 ? 'rgba(245,192,102,0.52)' : 'rgba(150,76,18,0.45)';
      ctx.fillRect(rand() * 256, rand() * 256, 3 + rand() * 7, 3 + rand() * 6);
    }
  } else if (protein === 'fish') {
    ctx.fillStyle = '#e5a43e';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 600; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,222,148,0.52)' : 'rgba(176,104,24,0.42)';
      ctx.fillRect(rand() * 256, rand() * 256, 2.5 + rand() * 5.5, 2.5 + rand() * 5.5);
    }
  } else {
    // Hearty herb & corn & bean veggie patty
    ctx.fillStyle = '#63783b';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 420; i++) {
      const pick = rand();
      ctx.fillStyle =
        pick < 0.35
          ? 'rgba(130,92,48,0.55)'
          : pick < 0.7
          ? 'rgba(54,96,36,0.55)'
          : pick < 0.88
          ? 'rgba(246,198,64,0.65)'
          : 'rgba(220,108,42,0.6)';
      ctx.beginPath();
      ctx.arc(rand() * 256, rand() * 256, 2 + rand() * 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createLettuceLeafTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
  grad.addColorStop(0, '#e3f5b0');
  grad.addColorStop(0.32, '#a7e05c');
  grad.addColorStop(0.72, '#5cb834');
  grad.addColorStop(1, '#3c8e22');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Crisp branching veins radiating from pale crunchy center rib
  ctx.strokeStyle = 'rgba(235, 252, 188, 0.58)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.lineWidth = i % 3 === 0 ? 5.5 : 2.8;
    ctx.beginPath();
    ctx.moveTo(128, 128);
    const mx = 128 + Math.cos(a + 0.14) * 62;
    const my = 128 + Math.sin(a + 0.14) * 62;
    const ex = 128 + Math.cos(a) * 116;
    const ey = 128 + Math.sin(a) * 116;
    ctx.quadraticCurveTo(mx, my, ex, ey);
    ctx.stroke();

    // Fine sub-veins
    ctx.lineWidth = 1.4;
    for (const side of [-0.35, 0.35]) {
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(mx + Math.cos(a + side) * 34, my + Math.sin(a + side) * 34);
      ctx.stroke();
    }
  }

  // Subtle dark-green organic crinkle mottling
  let seed = 3107;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 120; i++) {
    const r = 36 + rand() * 88;
    const a = rand() * Math.PI * 2;
    ctx.fillStyle = rand() > 0.45 ? 'rgba(42, 118, 22, 0.16)' : 'rgba(210, 250, 140, 0.16)';
    ctx.beginPath();
    ctx.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 4 + rand() * 10, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createBeefsteakTomatoTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Glossy crimson outer skin rim
  ctx.fillStyle = '#a81313';
  ctx.fillRect(0, 0, 256, 256);

  // Juicy outer red flesh wall
  const fleshGrad = ctx.createRadialGradient(128, 128, 10, 128, 128, 120);
  fleshGrad.addColorStop(0, '#f26a5b');
  fleshGrad.addColorStop(0.28, '#e0352b');
  fleshGrad.addColorStop(0.84, '#cf201b');
  fleshGrad.addColorStop(0.95, '#b11614');
  fleshGrad.addColorStop(1, '#8c0f0e');
  ctx.fillStyle = fleshGrad;
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();

  // 6 radial juicy seed gel pockets (locules)
  const pockets = 6;
  for (let i = 0; i < pockets; i++) {
    const a = (i / pockets) * Math.PI * 2 + 0.18;
    ctx.save();
    ctx.translate(128, 128);
    ctx.rotate(a);

    ctx.fillStyle = 'rgba(155, 16, 18, 0.56)';
    ctx.beginPath();
    ctx.ellipse(58, 0, 32, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(246, 122, 108, 0.36)';
    ctx.beginPath();
    ctx.ellipse(56, -2, 24, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pale-gold teardrop tomato seeds nestled in each gel pocket
    ctx.fillStyle = '#f8df92';
    ctx.strokeStyle = 'rgba(195, 125, 42, 0.55)';
    ctx.lineWidth = 0.8;
    for (const [sx, sy, rot] of [
      [44, -6, 0.25],
      [62, -9, -0.15],
      [74, 1, 0.1],
      [58, 8, -0.3],
      [44, 7, 0.35],
    ]) {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.2, 2.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // Pale-pink fleshy core & radial septa lines
  ctx.fillStyle = '#f28b7c';
  ctx.beginPath();
  ctx.arc(128, 128, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 170, 154, 0.52)';
  ctx.lineWidth = 5;
  for (let i = 0; i < pockets; i++) {
    const a = ((i + 0.5) / pockets) * Math.PI * 2 + 0.18;
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.lineTo(128 + Math.cos(a) * 102, 128 + Math.sin(a) * 102);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createRedOnionTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  // Concentric pearlescent purple-to-white sliced red onion gradient
  const grad = ctx.createRadialGradient(128, 128, 30, 128, 128, 128);
  grad.addColorStop(0, '#fcf6fa');
  grad.addColorStop(0.55, '#f2dfec');
  grad.addColorStop(0.76, '#cfa0c5');
  grad.addColorStop(0.9, '#8b2964');
  grad.addColorStop(1, '#5d1441');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle concentric fibrous onion rings
  for (let r = 42; r <= 122; r += 10) {
    ctx.strokeStyle = r > 96 ? 'rgba(116, 24, 78, 0.45)' : 'rgba(175, 118, 160, 0.28)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(128, 128, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createDillPickleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Deep pickled olive-green skin + translucent chartreuse interior
  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 126);
  grad.addColorStop(0, '#c7da7c');
  grad.addColorStop(0.45, '#a2bd54');
  grad.addColorStop(0.78, '#6a8e32');
  grad.addColorStop(0.92, '#3d631e');
  grad.addColorStop(1, '#2a4714');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // 3-lobed translucent dill pickle seed chamber
  ctx.fillStyle = 'rgba(222, 236, 152, 0.45)';
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    ctx.save();
    ctx.translate(128, 128);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.ellipse(32, 0, 32, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pale translucent cucumber seeds
    ctx.fillStyle = 'rgba(246, 250, 206, 0.78)';
    for (const [sx, sy] of [
      [22, -6],
      [38, -7],
      [48, 0],
      [36, 8],
      [22, 6],
    ]) {
      ctx.beginPath();
      ctx.ellipse(sx, sy, 5.5, 2.8, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Subtle crinkle-cut shading bands across X
  for (let x = 0; x < 256; x += 24) {
    ctx.fillStyle = 'rgba(255, 255, 220, 0.08)';
    ctx.fillRect(x, 0, 11, 256);
    ctx.fillStyle = 'rgba(20, 45, 8, 0.09)';
    ctx.fillRect(x + 11, 0, 11, 256);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createAvocadoTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  // Smooth creamy pale-yellow-green inner flesh -> vibrant green -> dark Hass skin edge
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, '#e9ec92');
  grad.addColorStop(0.45, '#c7df65');
  grad.addColorStop(0.8, '#7ab839');
  grad.addColorStop(0.94, '#477f22');
  grad.addColorStop(1, '#264415');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSauceTexture(sauceId: BurgerSauceId, baseHex: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const baseCol = new THREE.Color(baseHex);
  ctx.fillStyle = `#${baseCol.getHexString()}`;
  ctx.fillRect(0, 0, 128, 128);

  let seed = sauceId.charCodeAt(0) * 997 + 31;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  if (sauceId === 'mustard') {
    // Classic diner yellow mustard with tiny stone-ground mustard seed flecks
    for (let i = 0; i < 110; i++) {
      ctx.fillStyle = rand() > 0.4 ? 'rgba(128, 72, 10, 0.58)' : 'rgba(255, 232, 122, 0.35)';
      ctx.beginPath();
      ctx.arc(rand() * 128, rand() * 128, 1 + rand() * 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sauceId === 'teriyaki') {
    // Glossy dark soy-ginger teriyaki glaze speckled with toasted sesame seeds!
    for (let i = 0; i < 75; i++) {
      ctx.save();
      ctx.translate(rand() * 128, rand() * 128);
      ctx.rotate(rand() * Math.PI);
      ctx.fillStyle = '#fff3cf';
      ctx.beginPath();
      ctx.ellipse(0, 0, 2.8, 1.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (sauceId === 'bbq') {
    // Rich hickory BBQ sauce with cracked black pepper & smoked paprika flecks
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(26, 8, 4, 0.65)' : 'rgba(182, 54, 18, 0.45)';
      ctx.beginPath();
      ctx.arc(rand() * 128, rand() * 128, 1 + rand() * 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sauceId === 'ketchup') {
    // Subtle rich tomato puree depth & tiny spice flecks
    for (let i = 0; i < 65; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(145, 14, 10, 0.35)' : 'rgba(255, 104, 82, 0.22)';
      ctx.beginPath();
      ctx.arc(rand() * 128, rand() * 128, 1.2 + rand() * 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Creamy satin mayo with subtle warm egg-emulsion richness
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = 'rgba(246, 232, 194, 0.25)';
      ctx.beginPath();
      ctx.arc(rand() * 128, rand() * 128, 3 + rand() * 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.needsUpdate = true;
  return tex;
}

export function buildBurgerRig(_textures: StudioTextureLibrary): BurgerRig {
  const meterRoot = new THREE.Group();
  const root = new THREE.Group();
  root.scale.setScalar(CULINARY_METER_SCALE);
  meterRoot.add(root);
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const ownedTextures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    ownedTextures.push(t);
    return t;
  };

  const sharedTex = (key: string, factory: () => THREE.CanvasTexture): THREE.CanvasTexture => {
    let t = cachedBurgerTexMap.get(key);
    if (!t) {
      t = factory();
      t.userData.isSharedResource = true;
      cachedBurgerTexMap.set(key, t);
    }
    return t;
  };

  const checkerTex = sharedTex('checker', createCheckeredPaperTexture);
  const sesameTex = sharedTex('sesame', createSesameBunTexture);
  const lettuceTex = sharedTex('lettuce', createLettuceLeafTexture);
  const tomatoTex = sharedTex('tomato', createBeefsteakTomatoTexture);
  const onionTex = sharedTex('onion', createRedOnionTexture);
  const pickleTex = sharedTex('pickle', createDillPickleTexture);
  const avoTex = sharedTex('avo', createAvocadoTexture);
  const pattyTextures: Record<BurgerProteinId, THREE.CanvasTexture> = {
    beef: sharedTex('patty_beef', () => createPattyTexture('beef')),
    chicken: sharedTex('patty_chicken', () => createPattyTexture('chicken')),
    fish: sharedTex('patty_fish', () => createPattyTexture('fish')),
    veggie: sharedTex('patty_veggie', () => createPattyTexture('veggie')),
  };

  // --- 1. Retro Fast-Food Diner Tray (merged into 1 draw call) ---
  const trayGroup = new THREE.Group();
  const trayMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xc92626,
      roughness: 0.34,
      metalness: 0.04,
      clearcoat: 0.4,
      clearcoatRoughness: 0.25,
    }),
  );
  const trayParts: THREE.BufferGeometry[] = [];
  const trayBasePart = new THREE.BoxGeometry(3.45, 0.08, 2.35);
  trayBasePart.translate(0, 0.04, 0);
  trayParts.push(trayBasePart);
  for (const z of [-1.17, 1.17]) {
    const lip = new THREE.BoxGeometry(3.55, 0.13, 0.09);
    lip.translate(0, 0.085, z);
    trayParts.push(lip);
  }
  for (const x of [-1.73, 1.73]) {
    const lip = new THREE.BoxGeometry(0.09, 0.13, 2.45);
    lip.translate(x, 0.085, 0);
    trayParts.push(lip);
  }
  const mergedTrayGeo = trackGeo(mergeGeometries(trayParts, false)!);
  trayParts.forEach((p) => p.dispose());
  const trayMesh = new THREE.Mesh(mergedTrayGeo, trayMat);
  trayMesh.receiveShadow = true;
  trayGroup.add(trayMesh);

  // Checkered paper liner
  const linerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: checkerTex,
      roughness: 0.85,
    }),
  );
  const linerMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(3.2, 2.12)), linerMat);
  linerMesh.rotation.x = -Math.PI / 2;
  linerMesh.position.y = 0.084;
  linerMesh.receiveShadow = true;
  trayGroup.add(linerMesh);
  root.add(trayGroup);

  // --- 2. Burger Assembly Group (slides smoothly to x = -0.64 when Side/Drink tray opens!) ---
  const burgerGroup = new THREE.Group();
  root.add(burgerGroup);

  // Subtle parchment wrapper disc beneath the burger
  const wrapDisk = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.02, 1.04, 0.014, 36)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xfff8ea, roughness: 0.8 })),
  );
  wrapDisk.position.y = 0.092;
  wrapDisk.receiveShadow = true;
  burgerGroup.add(wrapDisk);

  // Toasted Golden Brioche Bottom Bun (top sits cleanly at BURGER_BOTTOM_BUN_TOP_Y = 0.34)
  const bunCrumbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe39b42,
      roughness: 0.72,
    }),
  );
  const bunTopMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: sesameTex,
      roughness: 0.46,
      clearcoat: 0.25,
      clearcoatRoughness: 0.42,
    }),
  );

  const bottomBunGroup = new THREE.Group();
  bottomBunGroup.position.y = 0.1;
  const bottomBunGeo = trackGeo(new THREE.CylinderGeometry(0.88, 0.82, 0.24, 36));
  const bottomBunMesh = new THREE.Mesh(bottomBunGeo, bunCrumbMat);
  bottomBunMesh.position.y = 0.12;
  bottomBunMesh.castShadow = true;
  bottomBunMesh.receiveShadow = true;
  bottomBunGroup.add(bottomBunMesh);

  // Lighter toasted inner crumb top face (world y = 0.10 + 0.242 = 0.342)
  const crumbFace = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(0.84, 32)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf6d598, roughness: 0.82 })),
  );
  crumbFace.rotation.x = -Math.PI / 2;
  crumbFace.position.y = BURGER_BOTTOM_BUN_TOP_Y - 0.1 + 0.002;
  bottomBunGroup.add(crumbFace);
  burgerGroup.add(bottomBunGroup);

  // Invisible hit cylinder covering the burger stack for tap-to-squish raycasting
  const hitTarget = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.95, 0.95, 1.85, 16)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false })),
  );
  hitTarget.position.y = 1.05;
  burgerGroup.add(hitTarget);

  // --- 3. Reusable Layer Factory ---
  // Sculpted hand-formed beveled patty profile (curves inward at top/bottom rims so stacked patties
  // always show a crisp, appetizing horizontal seam instead of merging into a solid cylinder!)
  const pattyProfile = [
    new THREE.Vector2(0.0, -0.095),
    new THREE.Vector2(0.70, -0.095),
    new THREE.Vector2(0.81, -0.082),
    new THREE.Vector2(0.875, -0.045),
    new THREE.Vector2(0.89, 0.0),
    new THREE.Vector2(0.875, 0.045),
    new THREE.Vector2(0.81, 0.082),
    new THREE.Vector2(0.70, 0.095),
    new THREE.Vector2(0.0, 0.095),
  ];
  const pattyGeoRound = trackGeo(new THREE.LatheGeometry(pattyProfile, 32));
  const pattyGeoFish = trackGeo(new THREE.BoxGeometry(1.46, 0.18, 1.46));

  const pattyMats: Record<BurgerProteinId, THREE.MeshPhysicalMaterial> = {
    beef: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: pattyTextures.beef,
        roughness: 0.62,
        clearcoat: 0.14,
      }),
    ),
    chicken: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: pattyTextures.chicken,
        roughness: 0.72,
        clearcoat: 0.1,
      }),
    ),
    fish: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: pattyTextures.fish,
        roughness: 0.7,
        clearcoat: 0.1,
      }),
    ),
    veggie: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: pattyTextures.veggie,
        roughness: 0.78,
        clearcoat: 0.06,
      }),
    ),
  };

  // Glossy Teriyaki glazed material (applied to Beef / Chicken when Teriyaki sauce is active!)
  const teriyakiPattyMats: Record<'beef' | 'chicken', THREE.MeshPhysicalMaterial> = {
    beef: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x7d4528,
        map: pattyTextures.beef,
        roughness: 0.18,
        clearcoat: 0.92,
        clearcoatRoughness: 0.08,
      }),
    ),
    chicken: trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x8f4e22,
        map: pattyTextures.chicken,
        roughness: 0.2,
        clearcoat: 0.92,
        clearcoatRoughness: 0.08,
      }),
    ),
  };

  // Cheddar cheese square with slightly drooping melted corners
  const cheeseGeo = trackGeo(new THREE.PlaneGeometry(1.56, 1.56, 10, 10));
  cheeseGeo.rotateX(-Math.PI / 2);
  {
    const pos = cheeseGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const dist = Math.hypot(x, z);
      const droop = dist > 0.74 ? -Math.pow(dist - 0.74, 1.65) * 0.42 : 0;
      pos.setY(i, droop);
    }
    cheeseGeo.computeVertexNormals();
  }
  const cheeseMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf9b822,
      roughness: 0.28,
      clearcoat: 0.45,
      clearcoatRoughness: 0.2,
      side: THREE.DoubleSide,
    }),
  );

  // Crispy wavy bacon strips
  const baconStripGeo = trackGeo(new THREE.BoxGeometry(1.48, 0.036, 0.34, 12, 1, 1));
  {
    const pos = baconStripGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      pos.setY(i, pos.getY(i) + Math.sin(x * 7.5) * 0.025);
    }
    baconStripGeo.computeVertexNormals();
  }
  const baconMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x9b2c1d,
      roughness: 0.34,
      clearcoat: 0.55,
      clearcoatRoughness: 0.16,
    }),
  );
  const baconFatMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf4c7a8, roughness: 0.42 }),
  );

  // Fried egg (ruffled white + glossy sunny yolk)
  const eggWhiteGeo = trackGeo(new THREE.CylinderGeometry(0.74, 0.78, 0.05, 24));
  {
    const pos = eggWhiteGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const a = Math.atan2(z, x);
      const wave = 1 + Math.sin(a * 5) * 0.08 + Math.cos(a * 3) * 0.06;
      pos.setX(i, x * wave);
      pos.setZ(i, z * wave);
    }
    eggWhiteGeo.computeVertexNormals();
  }
  const eggWhiteMat = trackMat(
    new THREE.MeshPhysicalMaterial({ color: 0xfffaf2, roughness: 0.32, clearcoat: 0.35 }),
  );
  const eggYolkGeo = trackGeo(new THREE.SphereGeometry(0.28, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56));
  eggYolkGeo.scale(1.0, 0.58, 1.0);
  const eggYolkMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffa614,
      roughness: 0.12,
      clearcoat: 0.9,
      clearcoatRoughness: 0.06,
    }),
  );

  // --- Realistic Sculpted Veggies & Viscous Sauces ---

  // 1. Crisp Ruffled Romaine/Iceberg Lettuce (multi-layered cupped veined leaf blades)
  const lettuceLeafGeo = trackGeo(new THREE.CircleGeometry(0.66, 36));
  lettuceLeafGeo.rotateX(-Math.PI / 2);
  {
    // Subdivide radial cup + ruffled curly edges using a custom radial disc grid
    const radialRings = 5;
    const segs = 32;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let rIdx = 0; rIdx <= radialRings; rIdx++) {
      const frac = rIdx / radialRings;
      for (let s = 0; s <= segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        const radMod = 1 + Math.sin(a * 5 + 0.6) * 0.1 + Math.cos(a * 9) * 0.06 * frac;
        const rad = frac * 0.68 * radMod;
        const x = Math.cos(a) * rad;
        const z = Math.sin(a) * rad;
        // Organic curling upward along outer frills + crisp radial wave ridges
        const edgeFrill =
          Math.pow(frac, 1.7) * (Math.sin(a * 11) * 0.065 + Math.cos(a * 7) * 0.04);
        const cup = Math.pow(frac, 2.2) * 0.045;
        positions.push(x, edgeFrill + cup - 0.015, z);
        uvs.push(0.5 + (x / 1.48), 0.5 + (z / 1.48));
      }
    }
    const stride = segs + 1;
    for (let rIdx = 0; rIdx < radialRings; rIdx++) {
      for (let s = 0; s < segs; s++) {
        const a = rIdx * stride + s;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    lettuceLeafGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    lettuceLeafGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    lettuceLeafGeo.setIndex(indices);
    lettuceLeafGeo.computeVertexNormals();
  }
  const lettuceMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: lettuceTex,
      roughness: 0.36,
      clearcoat: 0.32,
      clearcoatRoughness: 0.25,
      side: THREE.DoubleSide,
    }),
  );

  // 2. Juicy Heirloom Beefsteak Tomato Slices (glossy crimson skin rim + detailed seeded cross-section)
  const tomatoGeo = trackGeo(new THREE.CylinderGeometry(0.41, 0.41, 0.072, 28));
  const tomatoSideMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xb81614,
      roughness: 0.16,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
    }),
  );
  const tomatoFaceMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: tomatoTex,
      roughness: 0.16,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
    }),
  );
  const tomatoMats = [tomatoSideMat, tomatoFaceMat, tomatoFaceMat];

  // 3. Sliced Red Onion Rings (flat beveled concentric slices, NOT tubular O-rings!)
  const makeOnionSliceGeo = (outerR: number, innerR: number, thickness: number): THREE.ExtrudeGeometry => {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, outerR, 0, Math.PI * 2, false);
    const hole = new THREE.Path();
    hole.absarc(0, 0, innerR, 0, Math.PI * 2, true);
    shape.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: thickness,
      bevelEnabled: true,
      bevelSize: 0.008,
      bevelThickness: 0.008,
      bevelSegments: 2,
      curveSegments: 28,
    });
    geo.rotateX(Math.PI / 2);
    geo.center();
    // Planar radial UVs so purple skin maps cleanly to outer circumference & pearly white inside!
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const maxSpan = outerR * 2.02;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, 0.5 + pos.getX(i) / maxSpan, 0.5 + pos.getZ(i) / maxSpan);
    }
    uv.needsUpdate = true;
    return trackGeo(geo);
  };
  const onionOuterGeo = makeOnionSliceGeo(0.36, 0.27, 0.042);
  const onionInnerGeo = makeOnionSliceGeo(0.24, 0.165, 0.04);
  const onionMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: onionTex,
      roughness: 0.22,
      clearcoat: 0.58,
      clearcoatRoughness: 0.14,
    }),
  );

  // 4. Crinkle-Cut Dill Pickle Chips (sculpted corrugated ridges + bumpy dark-olive pickled rim)
  const pickleGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.048, 28, 2));
  {
    const pos = pickleGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      const a = Math.atan2(z, x);
      // Crinkle-cut sinusoidal corrugation across X + subtle scalloped pickle skin bumps
      const crinkle = Math.sin(x * 46) * 0.011;
      const skinBump = r > 0.24 ? 1 + Math.sin(a * 14) * 0.035 : 1;
      pos.setXYZ(i, x * skinBump, y + crinkle, z * skinBump);
    }
    pickleGeo.computeVertexNormals();
  }
  const pickleRimMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x345919,
      roughness: 0.3,
      clearcoat: 0.52,
    }),
  );
  const pickleFaceMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: pickleTex,
      roughness: 0.24,
      clearcoat: 0.58,
    }),
  );
  const pickleMats = [pickleRimMat, pickleFaceMat, pickleFaceMat];

  // 5. Creamy Hass Avocado Crescent Fan (beveled plump slices with creamy-to-emerald gradient)
  const avoShape = new THREE.Shape();
  avoShape.absarc(0, 0, 0.45, -Math.PI * 0.26, Math.PI * 0.26, false);
  avoShape.absarc(0, 0, 0.19, Math.PI * 0.23, -Math.PI * 0.23, true);
  avoShape.closePath();
  const avoGeo = trackGeo(
    new THREE.ExtrudeGeometry(avoShape, {
      depth: 0.056,
      bevelEnabled: true,
      bevelSize: 0.014,
      bevelThickness: 0.014,
      bevelSegments: 2,
      curveSegments: 22,
    }),
  );
  avoGeo.rotateX(Math.PI / 2);
  avoGeo.center();
  {
    // Map radial distance (inner pit curve -> outer dark skin edge) smoothly to U in [0..1]
    const pos = avoGeo.attributes.position;
    const uv = avoGeo.attributes.uv;
    let minX = Infinity;
    let maxX = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
    }
    const spanX = Math.max(0.01, maxX - minX);
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getX(i) - minX) / spanX, 0.5);
    }
    uv.needsUpdate = true;
  }
  const avoMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: avoTex,
      roughness: 0.36,
      clearcoat: 0.25,
    }),
  );

  // 6. Pickled Jalapeño Pepper Rings (organic lobed outer wall + pale placenta ribs + golden seeds!)
  const jalapenoShape = new THREE.Shape();
  const jSegs = 24;
  for (let s = 0; s <= jSegs; s++) {
    const a = (s / jSegs) * Math.PI * 2;
    const lobe = 0.22 + Math.sin(a * 3 + 0.4) * 0.02 + Math.cos(a * 5) * 0.012;
    const x = Math.cos(a) * lobe;
    const y = Math.sin(a) * lobe;
    if (s === 0) jalapenoShape.moveTo(x, y);
    else jalapenoShape.lineTo(x, y);
  }
  const jalapenoHole = new THREE.Path();
  for (let s = 0; s <= jSegs; s++) {
    const a = (s / jSegs) * Math.PI * 2;
    const holeR = 0.145 + Math.sin(a * 3 + 0.4) * 0.014;
    const x = Math.cos(-a) * holeR;
    const y = Math.sin(-a) * holeR;
    if (s === 0) jalapenoHole.moveTo(x, y);
    else jalapenoHole.lineTo(x, y);
  }
  jalapenoShape.holes.push(jalapenoHole);
  const jalapenoRingGeo = trackGeo(
    new THREE.ExtrudeGeometry(jalapenoShape, {
      depth: 0.044,
      bevelEnabled: true,
      bevelSize: 0.008,
      bevelThickness: 0.008,
      bevelSegments: 2,
    }),
  );
  jalapenoRingGeo.rotateX(Math.PI / 2);
  jalapenoRingGeo.center();

  const jalapenoRibGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.024, 0.024));
  const jalapenoSeedGeo = trackGeo(new THREE.SphereGeometry(0.022, 8, 6));
  jalapenoSeedGeo.scale(1.25, 0.45, 0.9);
  const jalapenoMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x2f7d2c,
      roughness: 0.2,
      clearcoat: 0.78,
      clearcoatRoughness: 0.1,
    }),
  );
  const jalapenoRibMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdee89b, roughness: 0.42 }),
  );
  const jalapenoSeedMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xe8c45e,
      roughness: 0.25,
      clearcoat: 0.6,
    }),
  );

  // 7. Viscous Squeeze-Bottle Organic Sauce Swirl + Soft Dollops & Edge Drips
  const makeSauceSwirlGeo = (variant: 0 | 1): THREE.BufferGeometry => {
    const pts: THREE.Vector3[] = [];
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const theta = t * Math.PI * 4.35 + (variant === 1 ? 1.45 : 0);
      // Organic Archimedean squeeze-bottle spiral with gentle hand-squeezed wobble
      const r = 0.08 + t * 0.56 + Math.sin(t * Math.PI * 7) * 0.035;
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      pts.push(new THREE.Vector3(x, 0, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.TubeGeometry(curve, 64, 0.052, 8, false);
    // Flatten vertically (viscous liquid hugging the patty/veggies!) & taper ends smoothly
    const pos = tube.attributes.position;
    const radialSegments = 8;
    const tubularSegments = 64;
    for (let i = 0; i <= tubularSegments; i++) {
      const t = i / tubularSegments;
      const center = curve.getPointAt(t);
      // Pinch smoothly at squeeze start/end + natural gentle pulsing nozzle width
      const endPinch = Math.sin(Math.min(1, t * 7) * (Math.PI / 2)) *
        Math.sin(Math.min(1, (1 - t) * 7) * (Math.PI / 2));
      const pulse = 0.78 + 0.28 * Math.sin(t * Math.PI * 9) + 0.15 * endPinch;
      const widthScale = Math.max(0.28, endPinch * pulse);
      for (let j = 0; j <= radialSegments; j++) {
        const idx = i * (radialSegments + 1) + j;
        if (idx >= pos.count) continue;
        const dx = (pos.getX(idx) - center.x) * widthScale * 1.15;
        const dy = pos.getY(idx) * widthScale * 0.44; // Flattened viscous ribbon!
        const dz = (pos.getZ(idx) - center.z) * widthScale * 1.15;
        pos.setXYZ(idx, center.x + dx, dy, center.z + dz);
      }
    }
    tube.computeVertexNormals();
    return trackGeo(tube);
  };

  const sauceSwirlPrimaryGeo = makeSauceSwirlGeo(0);
  const sauceSwirlSecondaryGeo = makeSauceSwirlGeo(1);
  const saucePoolGeo = trackGeo(new THREE.SphereGeometry(0.14, 14, 10));
  saucePoolGeo.scale(1.2, 0.24, 1.0);
  const sauceDropGeo = trackGeo(new THREE.SphereGeometry(0.055, 10, 8));
  sauceDropGeo.scale(1.15, 0.42, 0.95);

  const sauceMats = {} as Record<BurgerSauceId, THREE.MeshPhysicalMaterial>;
  for (const s of BURGER_SAUCES) {
    const tex = trackTex(createSauceTexture(s.id, s.colorHex));
    const isMayo = s.id === 'mayo';
    const isGlaze = s.id === 'teriyaki' || s.id === 'bbq';
    sauceMats[s.id] = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: tex,
        roughness: isMayo ? 0.24 : isGlaze ? 0.1 : 0.14,
        clearcoat: isMayo ? 0.62 : 0.96,
        clearcoatRoughness: isGlaze ? 0.06 : 0.1,
      }),
    );
  }

  // Domed Golden Sesame Top Bun + optional Hero Cocktail Toothpick
  const topBunGeo = trackGeo(
    new THREE.SphereGeometry(0.92, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.54),
  );
  topBunGeo.scale(1.0, 0.56, 1.0);
  const topBunUndersideGeo = trackGeo(new THREE.CircleGeometry(0.91, 32));
  topBunUndersideGeo.rotateX(Math.PI / 2);
  const toothpickMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6c896, roughness: 0.72 }));
  const frillMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.45 }));
  const toothpickGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.012, 0.58, 8));
  const frillGeo = trackGeo(new THREE.ConeGeometry(0.085, 0.14, 10));

  const buildLayerMesh = (
    key: string,
    cfg: BurgerConfig,
    isHero: boolean,
  ): THREE.Group => {
    const g = new THREE.Group();
    const hasTeriyaki = cfg.sauces.includes('teriyaki');

    if (key.startsWith('patty_')) {
      const pattyIdx = Number(key.slice(6)) || 0;
      const mat =
        hasTeriyaki && (cfg.protein === 'beef' || cfg.protein === 'chicken')
          ? teriyakiPattyMats[cfg.protein]
          : pattyMats[cfg.protein];
      const mesh = new THREE.Mesh(
        cfg.protein === 'fish' ? pattyGeoFish : pattyGeoRound,
        mat,
      );
      // Organic hand-stacked offset & rotation so multiple patties read unmistakably as distinct layers
      if (pattyIdx > 0) {
        const staggerX = pattyIdx % 2 === 1 ? 0.032 : -0.026;
        const staggerZ = pattyIdx % 2 === 1 ? -0.024 : 0.028;
        mesh.position.set(staggerX, 0, staggerZ);
        mesh.rotation.y = cfg.protein === 'fish' ? pattyIdx * 0.24 : pattyIdx * 1.15;
      }
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);

      // On multi-patty cheeseburgers, melt an interleaved golden cheddar slice between patties!
      if (cfg.extras.includes('cheese') && pattyIdx < cfg.pattyCount - 1) {
        const meltSlice = new THREE.Mesh(cheeseGeo, cheeseMat);
        meltSlice.rotation.y = Math.PI * 0.25 + (pattyIdx + 1) * 0.58;
        meltSlice.position.set(0, 0.094, 0);
        meltSlice.scale.set(0.98, 0.9, 0.98);
        meltSlice.castShadow = true;
        g.add(meltSlice);
      }
      return g;
    }

    if (key === 'extra_cheese') {
      const mesh = new THREE.Mesh(cheeseGeo, cheeseMat);
      mesh.rotation.y = Math.PI * 0.25;
      mesh.position.y = 0.015;
      mesh.castShadow = true;
      g.add(mesh);
      return g;
    }

    if (key === 'extra_bacon') {
      for (let b = 0; b < 2; b++) {
        const strip = new THREE.Mesh(baconStripGeo, baconMat);
        strip.position.set(0, b * 0.025 - 0.01, b === 0 ? -0.18 : 0.18);
        strip.rotation.y = b === 0 ? 0.34 : -0.32;
        strip.castShadow = true;
        g.add(strip);
        const stripe = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(1.4, 0.04, 0.08)),
          baconFatMat,
        );
        stripe.position.copy(strip.position);
        stripe.rotation.copy(strip.rotation);
        g.add(stripe);
      }
      return g;
    }

    if (key === 'extra_egg') {
      const white = new THREE.Mesh(eggWhiteGeo, eggWhiteMat);
      white.castShadow = true;
      g.add(white);
      const yolk = new THREE.Mesh(eggYolkGeo, eggYolkMat);
      yolk.position.set(0.06, 0.02, -0.04);
      yolk.castShadow = true;
      g.add(yolk);
      return g;
    }

    if (key === 'veggie_lettuce') {
      // 3 overlapping crisp ruffled leaves spilling organically past the patty rim
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2 + 0.45;
        const leaf = new THREE.Mesh(lettuceLeafGeo, lettuceMat);
        leaf.position.set(Math.cos(a) * 0.32, k * 0.014 - 0.012, Math.sin(a) * 0.32);
        leaf.rotation.set(Math.sin(a) * 0.07, a + 0.5, -Math.cos(a) * 0.07);
        leaf.scale.set(1.06, 1, 0.96);
        leaf.castShadow = true;
        g.add(leaf);
      }
      return g;
    }

    if (key === 'veggie_tomato') {
      // 3 thick juicy heirloom tomato slices shingled naturally across the burger
      const placements: Array<[number, number, number, number, number]> = [
        [-0.31, -0.008, 0.22, 0.04, -0.05],
        [0.32, 0.004, 0.12, -0.05, 0.04],
        [-0.02, 0.016, -0.32, 0.06, 0.03],
      ];
      for (const [tx, ty, tz, rx, rz] of placements) {
        const sl = new THREE.Mesh(tomatoGeo, tomatoMats);
        sl.position.set(tx, ty, tz);
        sl.rotation.set(rx, tx * 4, rz);
        sl.castShadow = true;
        g.add(sl);
      }
      return g;
    }

    if (key === 'veggie_onion') {
      // Overlapping nested flat-sliced red onion rings
      const placements: Array<[number, number, number, number, number, boolean]> = [
        [-0.25, -0.006, 0.2, 1.0, 0.05, true],
        [0.27, 0.008, -0.1, 0.95, -0.05, true],
        [-0.04, 0.016, -0.26, 0.88, 0.04, false],
      ];
      for (const [ox, oy, oz, sc, tilt, withInner] of placements) {
        const outer = new THREE.Mesh(onionOuterGeo, onionMat);
        outer.position.set(ox, oy, oz);
        outer.rotation.set(tilt, ox * 3, -tilt * 0.6);
        outer.scale.setScalar(sc);
        outer.castShadow = true;
        g.add(outer);
        if (withInner) {
          const inner = new THREE.Mesh(onionInnerGeo, onionMat);
          inner.position.set(ox + 0.03, oy + 0.005, oz - 0.02);
          inner.rotation.set(-tilt * 0.5, oz * 3, tilt);
          inner.scale.setScalar(sc);
          g.add(inner);
        }
      }
      return g;
    }

    if (key === 'veggie_pickles') {
      // 4 overlapping crinkle-cut dill pickle chips peeking out
      const placements: Array<[number, number, number, number]> = [
        [-0.36, -0.005, 0.22, 0.4],
        [0.36, 0.006, 0.18, 1.2],
        [-0.14, 0.012, -0.36, 2.1],
        [0.26, 0.002, -0.28, 0.9],
      ];
      for (const [px, py, pz, ry] of placements) {
        const chip = new THREE.Mesh(pickleGeo, pickleMats);
        chip.position.set(px, py, pz);
        chip.rotation.set(py * 2, ry, -py * 1.5);
        chip.castShadow = true;
        g.add(chip);
      }
      return g;
    }

    if (key === 'veggie_avocado') {
      // 5 shingled creamy Hass avocado fan crescents
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + 0.25;
        const sl = new THREE.Mesh(avoGeo, avoMat);
        sl.position.set(Math.cos(a) * 0.31, k * 0.006 - 0.012, Math.sin(a) * 0.31);
        sl.rotation.set(0.05, -a, -0.04);
        sl.castShadow = true;
        g.add(sl);
      }
      return g;
    }

    if (key === 'veggie_jalapeno') {
      // 5 pickled jalapeño rings with inner pale placenta ribs & tiny golden seeds!
      const placements: Array<[number, number, number, number]> = [
        [-0.38, -0.004, 0.22, 0.3],
        [0.36, 0.006, 0.18, 1.4],
        [-0.16, 0.012, -0.36, 2.5],
        [0.24, 0.002, -0.3, 0.9],
        [0.02, 0.008, 0.08, 1.9],
      ];
      for (const [jx, jy, jz, ry] of placements) {
        const pepGroup = new THREE.Group();
        pepGroup.position.set(jx, jy, jz);
        pepGroup.rotation.set(jy * 2.5, ry, -jy * 2);

        const ring = new THREE.Mesh(jalapenoRingGeo, jalapenoMat);
        ring.castShadow = true;
        pepGroup.add(ring);

        // 3 radial cream placenta membranes + tiny seeds inside the hollow pepper ring
        for (let r = 0; r < 3; r++) {
          const ra = (r / 3) * Math.PI * 2 + 0.2;
          const rib = new THREE.Mesh(jalapenoRibGeo, jalapenoRibMat);
          rib.position.set(Math.cos(ra) * 0.07, 0, Math.sin(ra) * 0.07);
          rib.rotation.y = -ra;
          pepGroup.add(rib);

          const seed = new THREE.Mesh(jalapenoSeedGeo, jalapenoSeedMat);
          seed.position.set(Math.cos(ra + 0.32) * 0.075, 0.006, Math.sin(ra + 0.32) * 0.075);
          seed.rotation.y = ra;
          pepGroup.add(seed);
        }
        g.add(pepGroup);
      }
      return g;
    }

    if (key.startsWith('sauce_')) {
      const sauceId = key.replace('sauce_', '') as BurgerSauceId;
      const mat = sauceMats[sauceId] || sauceMats.ketchup;
      const isSecond = cfg.sauces.indexOf(sauceId) === 1;

      // Flattened viscous squeeze-bottle spiral swirl
      const swirl = new THREE.Mesh(
        isSecond ? sauceSwirlSecondaryGeo : sauceSwirlPrimaryGeo,
        mat,
      );
      swirl.rotation.y = isSecond ? Math.PI * 0.58 : 0.22;
      g.add(swirl);

      // Soft pooled center & outer dollop beads so it reads as real creamy/glossy sauce
      const poolOffsets: Array<[number, number, number]> = isSecond
        ? [
            [-0.22, -0.18, 0.95],
            [0.34, 0.14, 0.85],
            [0.04, 0.38, 0.78],
          ]
        : [
            [0.06, 0.04, 1.05],
            [-0.38, 0.24, 0.82],
            [0.32, -0.28, 0.88],
          ];
      for (const [px, pz, sc] of poolOffsets) {
        const pool = new THREE.Mesh(saucePoolGeo, mat);
        pool.position.set(px, -0.002, pz);
        pool.scale.setScalar(sc);
        g.add(pool);
      }

      // 5 glossy edge droplets peeking deliciously toward the bun rim
      for (let d = 0; d < 5; d++) {
        const a = (d / 5) * Math.PI * 2 + (isSecond ? 0.65 : 0.1);
        const rad = 0.6 + (d % 2) * 0.12;
        const drop = new THREE.Mesh(sauceDropGeo, mat);
        drop.position.set(Math.cos(a) * rad, -0.004, Math.sin(a) * rad);
        drop.rotation.y = a;
        g.add(drop);
      }
      return g;
    }

    // Top Sesame Bun
    const dome = new THREE.Mesh(topBunGeo, bunTopMat);
    dome.position.y = -0.18;
    dome.castShadow = true;
    dome.receiveShadow = true;
    g.add(dome);
    const under = new THREE.Mesh(topBunUndersideGeo, bunCrumbMat);
    under.position.y = -0.18;
    g.add(under);

    if (isHero) {
      const stick = new THREE.Mesh(toothpickGeo, toothpickMat);
      stick.position.y = 0.46;
      g.add(stick);
      const frill = new THREE.Mesh(frillGeo, frillMat);
      frill.position.y = 0.72;
      frill.rotation.x = Math.PI;
      g.add(frill);
    }
    return g;
  };

  // --- 4. 3D Side & Drink Containers (drop onto right side of tray on Step 3 & Hero!) ---
  const sideGroup = new THREE.Group();
  sideGroup.position.set(0.92, 0.085, 0.36);
  sideGroup.visible = false;
  root.add(sideGroup);

  const drinkGroup = new THREE.Group();
  drinkGroup.position.set(0.86, 0.085, -0.56);
  drinkGroup.visible = false;
  root.add(drinkGroup);

  const sideMatRed = trackMat(new THREE.MeshStandardMaterial({ color: 0xd92626, roughness: 0.45 }));
  const fryMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf4c238, roughness: 0.56 }));
  const fryGeo = trackGeo(new THREE.BoxGeometry(0.075, 0.62, 0.075));
  const crispMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd88c2c, roughness: 0.68 }));
  const cupWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfaf7f0, roughness: 0.45 }));
  const bowlWhiteMat = trackMat(
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.18, clearcoat: 0.6 }),
  );

  const buildSideMesh = (sideId: BurgerSideId): THREE.Group => {
    const g = new THREE.Group();
    if (sideId === 'fries') {
      const box = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.36, 0.25, 0.56, 4)),
        sideMatRed,
      );
      box.rotation.y = Math.PI / 4;
      box.position.y = 0.28;
      box.castShadow = true;
      g.add(box);
      for (let f = 0; f < 14; f++) {
        const a = (f / 14) * Math.PI * 2;
        const r = f < 5 ? 0.06 : 0.16;
        const fry = new THREE.Mesh(fryGeo, fryMat);
        fry.position.set(Math.cos(a) * r, 0.54 + (f % 3) * 0.07, Math.sin(a) * r);
        fry.rotation.set((f % 2 === 0 ? 1 : -1) * 0.14, a, (f % 3 - 1) * 0.12);
        fry.castShadow = true;
        g.add(fry);
      }
    } else if (sideId === 'onion_rings') {
      const boat = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.46, 0.34, 0.22, 16)),
        sideMatRed,
      );
      boat.position.y = 0.11;
      g.add(boat);
      const ringGeo = trackGeo(new THREE.TorusGeometry(0.24, 0.075, 10, 22));
      ringGeo.rotateX(Math.PI / 2);
      for (let i = 0; i < 4; i++) {
        const r = new THREE.Mesh(ringGeo, crispMat);
        r.position.set((i % 2 === 0 ? -0.05 : 0.05), 0.2 + i * 0.12, (i - 1.5) * 0.04);
        r.rotation.z = (i % 2 === 0 ? 0.12 : -0.1);
        r.castShadow = true;
        g.add(r);
      }
    } else if (sideId === 'nuggets') {
      const tray = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.76, 0.2, 0.62)), sideMatRed);
      tray.position.y = 0.1;
      g.add(tray);
      const nugGeo = trackGeo(new THREE.SphereGeometry(0.15, 12, 10));
      nugGeo.scale(1.25, 0.65, 0.95);
      for (const [nx, ny, nz] of [
        [-0.18, 0.22, -0.1],
        [0.16, 0.22, -0.12],
        [-0.14, 0.24, 0.14],
        [0.18, 0.23, 0.12],
        [0.0, 0.34, 0.0],
      ]) {
        const n = new THREE.Mesh(nugGeo, crispMat);
        n.position.set(nx, ny, nz);
        n.castShadow = true;
        g.add(n);
      }
    } else if (sideId === 'salad') {
      const bowl = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.48, 0.32, 0.32, 22)),
        bowlWhiteMat,
      );
      bowl.position.y = 0.16;
      g.add(bowl);
      const greens = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.4, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)),
        lettuceMat,
      );
      greens.position.y = 0.22;
      g.add(greens);
      const cherryTomGeo = trackGeo(new THREE.SphereGeometry(0.085, 10, 8));
      for (const [tx, tz] of [
        [-0.18, 0.12],
        [0.18, -0.1],
        [0.02, 0.22],
      ]) {
        const tom = new THREE.Mesh(cherryTomGeo, tomatoSideMat);
        tom.position.set(tx, 0.52, tz);
        g.add(tom);
      }
    } else if (sideId === 'hash_brown') {
      const sleeve = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.68, 0.42, 0.22)),
        cupWhiteMat,
      );
      sleeve.position.y = 0.21;
      g.add(sleeve);
      const patty = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 0.14, 20)),
        crispMat,
      );
      patty.scale.set(1.0, 1.0, 1.45);
      patty.rotation.z = Math.PI / 2;
      patty.position.y = 0.48;
      patty.castShadow = true;
      g.add(patty);
    } else {
      // Creamy golden corn soup cup
      const cup = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.38, 0.28, 0.46, 22)),
        cupWhiteMat,
      );
      cup.position.y = 0.23;
      g.add(cup);
      const soup = new THREE.Mesh(
        trackGeo(new THREE.CircleGeometry(0.35, 22)),
        trackMat(new THREE.MeshPhysicalMaterial({ color: 0xf6d256, roughness: 0.22, clearcoat: 0.5 })),
      );
      soup.rotation.x = -Math.PI / 2;
      soup.position.y = 0.44;
      g.add(soup);
    }
    return g;
  };

  const clearGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.08,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    }),
  );
  const strawMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.35 }));
  const lidMat = trackMat(
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.2, transparent: true, opacity: 0.65 }),
  );
  const iceMat = trackMat(
    new THREE.MeshPhysicalMaterial({ color: 0xe8f9ff, roughness: 0.12, transparent: true, opacity: 0.72 }),
  );

  const buildDrinkMesh = (drinkId: BurgerDrinkId): THREE.Group => {
    const g = new THREE.Group();
    const def = BURGER_DRINKS.find((d) => d.id === drinkId) || BURGER_DRINKS[0];

    if (drinkId === 'ramune') {
      // Iconic Japanese pinched-neck pale-blue glass Ramune bottle + marble!
      const bottlePts = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.24, 0.0),
        new THREE.Vector2(0.25, 0.62),
        new THREE.Vector2(0.18, 0.76),
        new THREE.Vector2(0.11, 0.88),
        new THREE.Vector2(0.16, 1.02),
        new THREE.Vector2(0.14, 1.24),
        new THREE.Vector2(0.16, 1.28),
      ];
      const bottleMat = trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0x8ce2ff,
          roughness: 0.08,
          transparent: true,
          opacity: 0.68,
          clearcoat: 0.9,
        }),
      );
      const bottle = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(bottlePts, 24)), bottleMat);
      bottle.castShadow = true;
      g.add(bottle);

      // Fizzy soda inside + iconic blue glass marble at neck!
      const soda = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.21, 0.21, 0.62, 18)),
        trackMat(new THREE.MeshPhysicalMaterial({ color: 0x62d1f7, roughness: 0.15, transparent: true, opacity: 0.78 })),
      );
      soda.position.y = 0.34;
      g.add(soda);

      const marble = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.075, 14, 12)),
        trackMat(new THREE.MeshPhysicalMaterial({ color: 0x1e88e5, roughness: 0.06, clearcoat: 1.0 })),
      );
      marble.position.set(0, 0.96, 0);
      g.add(marble);
      return g;
    }

    // Clear fast-food soda cup with liquid, ice cubes, dome lid & straw
    const liquid = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.31, 0.22, 0.86, 22)),
      trackMat(
        new THREE.MeshPhysicalMaterial({
          color: def.colorHex,
          roughness: 0.14,
          clearcoat: 0.85,
          transparent: true,
          opacity: drinkId === 'cola' ? 0.95 : 0.84,
        }),
      ),
    );
    liquid.position.y = 0.45;
    g.add(liquid);

    const cup = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.34, 0.24, 0.98, 22, 1, true)),
      clearGlassMat,
    );
    cup.position.y = 0.49;
    cup.renderOrder = 6;
    g.add(cup);

    // Floating ice cubes
    const iceGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.11, 0.11));
    for (const [ix, iz, ry] of [
      [-0.1, 0.08, 0.4],
      [0.11, -0.06, 1.1],
      [0.02, 0.12, 0.7],
    ]) {
      const ice = new THREE.Mesh(iceGeo, iceMat);
      ice.position.set(ix, 0.84, iz);
      ice.rotation.set(0.25, ry, 0.2);
      g.add(ice);
    }

    const lid = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 24)),
      lidMat,
    );
    lid.position.y = 0.99;
    g.add(lid);

    const straw = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.56, 10)),
      strawMat,
    );
    straw.position.set(0.05, 1.18, 0);
    straw.rotation.z = -0.14;
    g.add(straw);

    return g;
  };

  // --- 5. Active Layer & Combo State Tracking ---
  const layerMeshes = new Map<string, { group: THREE.Group; signature: string; spec: BurgerLayerSpec }>();
  let orderedKeys: string[] = [];
  let activeSideId: BurgerSideId | null = null;
  let activeDrinkId: BurgerDrinkId | null = null;
  let sideDropProgress = 1;
  let drinkDropProgress = 1;
  let trayTargetVisible = false;
  let traySlideX = 0;

  const applyConfig = (
    rawConfig: BurgerConfig,
    showTopBun: boolean,
    showTrayMeal: boolean,
    isHero: boolean,
  ): BurgerLayerSpec[] => {
    const cfg = normalizeBurgerConfig(rawConfig);
    trayTargetVisible = showTrayMeal || isHero;

    // Build ordered layer specs bottom -> top
    const specs: BurgerLayerSpec[] = [];
    for (let p = 0; p < cfg.pattyCount; p++) {
      specs.push({
        key: `patty_${p}`,
        kind: 'patty',
        halfHeight: 0.095,
        radius: 0.85,
        orderIndex: specs.length,
      });
    }
    if (cfg.extras.includes('cheese')) {
      specs.push({
        key: 'extra_cheese',
        kind: 'cheese',
        halfHeight: 0.022,
        radius: 0.82,
        orderIndex: specs.length,
      });
    }
    if (cfg.extras.includes('bacon')) {
      specs.push({
        key: 'extra_bacon',
        kind: 'bacon',
        halfHeight: 0.032,
        radius: 0.78,
        orderIndex: specs.length,
      });
    }
    if (cfg.extras.includes('egg')) {
      specs.push({
        key: 'extra_egg',
        kind: 'egg',
        halfHeight: 0.048,
        radius: 0.76,
        orderIndex: specs.length,
      });
    }
    for (const v of cfg.veggies) {
      specs.push({
        key: `veggie_${v}`,
        kind: 'veggie',
        halfHeight: v === 'lettuce' ? 0.036 : v === 'tomato' ? 0.038 : 0.031,
        radius: v === 'lettuce' ? 0.92 : 0.76,
        orderIndex: specs.length,
      });
    }
    for (const s of cfg.sauces) {
      specs.push({
        key: `sauce_${s}`,
        kind: 'sauce',
        halfHeight: 0.017,
        radius: 0.66,
        orderIndex: specs.length,
      });
    }
    if (showTopBun) {
      specs.push({
        key: 'top_bun',
        kind: 'top_bun',
        halfHeight: 0.19,
        radius: 0.88,
        orderIndex: specs.length,
      });
    }

    const nextKeySet = new Set(specs.map((s) => s.key));
    for (const [k, entry] of layerMeshes.entries()) {
      if (!nextKeySet.has(k)) {
        burgerGroup.remove(entry.group);
        layerMeshes.delete(k);
      }
    }

    const teriyakiFlag = cfg.sauces.includes('teriyaki') ? 't1' : 't0';
    const hasCheese = cfg.extras.includes('cheese');
    for (const spec of specs) {
      const pattyIdx = spec.key.startsWith('patty_') ? Number(spec.key.slice(6)) || 0 : -1;
      const hasMidCheese = hasCheese && pattyIdx >= 0 && pattyIdx < cfg.pattyCount - 1;
      const sig = spec.key.startsWith('patty_')
        ? `${cfg.protein}_${teriyakiFlag}_${hasMidCheese ? 'c1' : 'c0'}`
        : spec.key === 'top_bun'
        ? `bun_${isHero ? 'h' : 'b'}`
        : spec.key;

      const existing = layerMeshes.get(spec.key);
      if (existing && existing.signature === sig) {
        existing.spec = spec;
        continue;
      }
      if (existing) {
        burgerGroup.remove(existing.group);
      }
      const group = buildLayerMesh(spec.key, cfg, isHero);
      burgerGroup.add(group);
      layerMeshes.set(spec.key, { group, signature: sig, spec });
    }
    orderedKeys = specs.map((s) => s.key);

    // Side & Drink updates
    const nextSide = showTrayMeal || isHero ? cfg.side : null;
    if (nextSide !== activeSideId) {
      activeSideId = nextSide;
      while (sideGroup.children.length > 0) sideGroup.remove(sideGroup.children[0]);
      if (nextSide) {
        sideGroup.add(buildSideMesh(nextSide));
        sideGroup.visible = true;
        sideDropProgress = isHero ? 1 : 0;
      } else {
        sideGroup.visible = false;
      }
    }

    const nextDrink = showTrayMeal || isHero ? cfg.drink : null;
    if (nextDrink !== activeDrinkId) {
      activeDrinkId = nextDrink;
      while (drinkGroup.children.length > 0) drinkGroup.remove(drinkGroup.children[0]);
      if (nextDrink) {
        drinkGroup.add(buildDrinkMesh(nextDrink));
        drinkGroup.visible = true;
        drinkDropProgress = isHero ? 1 : 0;
      } else {
        drinkGroup.visible = false;
      }
    }

    return specs;
  };

  const syncFromPhysics = (
    transforms: readonly BurgerLayerTransform[],
    bottomBunSquish: { scaleXZ: number; scaleY: number },
    explodedFactor: number,
  ) => {
    bottomBunGroup.scale.set(
      bottomBunSquish.scaleXZ,
      bottomBunSquish.scaleY,
      bottomBunSquish.scaleXZ,
    );

    const ex = THREE.MathUtils.clamp(explodedFactor, 0, 1);
    for (let i = 0; i < transforms.length; i++) {
      const tr = transforms[i];
      const entry = layerMeshes.get(tr.key);
      if (!entry) continue;
      // In Hero Exploded View, cleanly separate every layer vertically so every hidden ingredient shines!
      const extraLift = ex * (i + 1) * 0.26;
      entry.group.position.set(tr.x, tr.y + extraLift, tr.z);
      entry.group.quaternion.set(tr.qx, tr.qy, tr.qz, tr.qw);
      entry.group.scale.set(tr.scaleXZ, tr.scaleY, tr.scaleXZ);
    }
  };

  const syncKinematicFallback = (explodedFactor: number) => {
    const ex = THREE.MathUtils.clamp(explodedFactor, 0, 1);
    let yCursor = BURGER_BOTTOM_BUN_TOP_Y;
    for (let i = 0; i < orderedKeys.length; i++) {
      const entry = layerMeshes.get(orderedKeys[i]);
      if (!entry) continue;
      const y = yCursor + entry.spec.halfHeight + ex * (i + 1) * 0.26;
      entry.group.position.set(0, y, 0);
      entry.group.rotation.set(0, i * 0.7, 0);
      entry.group.scale.setScalar(1);
      yCursor += entry.spec.halfHeight * 2;
    }
  };

  const animateTrayAndSides = (dt: number) => {
    const hasSideOrDrink = Boolean(activeSideId || activeDrinkId);
    const goalX = trayTargetVisible && hasSideOrDrink ? -0.64 : 0;
    traySlideX = THREE.MathUtils.damp(traySlideX, goalX, 8, dt);
    burgerGroup.position.x = traySlideX;

    trayGroup.visible = trayTargetVisible;

    if (sideGroup.visible && sideDropProgress < 1) {
      sideDropProgress = Math.min(1, sideDropProgress + dt / 0.45);
      const t = sideDropProgress;
      const ease = 1 - Math.pow(1 - t, 3);
      const bounce = Math.sin(t * Math.PI) * 0.14;
      sideGroup.position.y = 0.085 + (1 - ease) * 1.45;
      sideGroup.scale.setScalar(Math.max(0.01, ease + bounce));
    } else if (sideGroup.visible) {
      sideGroup.position.y = 0.085;
      sideGroup.scale.setScalar(1);
    }

    if (drinkGroup.visible && drinkDropProgress < 1) {
      drinkDropProgress = Math.min(1, drinkDropProgress + dt / 0.48);
      const t = drinkDropProgress;
      const ease = 1 - Math.pow(1 - t, 3);
      const bounce = Math.sin(t * Math.PI) * 0.12;
      drinkGroup.position.y = 0.085 + (1 - ease) * 1.65;
      drinkGroup.scale.setScalar(Math.max(0.01, ease + bounce));
    } else if (drinkGroup.visible) {
      drinkGroup.position.y = 0.085;
      drinkGroup.scale.setScalar(1);
    }
  };

  return {
    root: meterRoot,
    burgerGroup,
    hitTarget,
    applyConfig,
    syncFromPhysics,
    syncKinematicFallback,
    animateTrayAndSides,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of ownedTextures) t.dispose();
    },
  };
}
