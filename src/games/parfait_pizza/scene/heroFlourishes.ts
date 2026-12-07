import * as THREE from 'three';
import type { DishType } from '../orderRules';
import { CULINARY_METER_SCALE } from './textures';

export interface HeroFlourishController {
  root: THREE.Group;
  setBanner: (studentName: string, dish: DishType) => void;
  triggerConfettiBurst: () => void;
  update: (dt: number, elapsed: number, dish: DishType) => void;
  dispose: () => void;
}

function createRadialGlowTexture(innerRgba: string, outerRgba: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  grad.addColorStop(0, innerRgba);
  grad.addColorStop(0.5, innerRgba.replace(/[\d.]+\)$/, '0.35)'));
  grad.addColorStop(1, outerRgba);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGinghamTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fbf7ef';
  ctx.fillRect(0, 0, 256, 256);

  const cell = 32;
  for (let y = 0; y < 256; y += cell) {
    for (let x = 0; x < 256; x += cell) {
      const ix = (x / cell) | 0;
      const iy = (y / cell) | 0;
      if (ix % 2 === 0 && iy % 2 === 0) {
        ctx.fillStyle = 'rgba(196, 48, 56, 0.86)';
        ctx.fillRect(x, y, cell, cell);
      } else if (ix % 2 === 0 || iy % 2 === 0) {
        ctx.fillStyle = 'rgba(214, 92, 92, 0.34)';
        ctx.fillRect(x, y, cell, cell);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function createMarbleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const bg = ctx.createLinearGradient(0, 0, 256, 256);
  bg.addColorStop(0, '#fcfaf6');
  bg.addColorStop(0.5, '#f4efe7');
  bg.addColorStop(1, '#ede6dc');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  // Delicate warm gray-gold marble veins
  for (let v = 0; v < 14; v++) {
    ctx.strokeStyle = v % 3 === 0 ? 'rgba(186, 154, 102, 0.22)' : 'rgba(130, 122, 114, 0.16)';
    ctx.lineWidth = 1 + (v % 3) * 0.8;
    ctx.beginPath();
    let x = (v * 37) % 256;
    let y = 0;
    ctx.moveTo(x, y);
    for (let s = 0; s < 10; s++) {
      x += Math.sin(v * 1.7 + s * 0.9) * 24 + 8;
      y += 28;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createWaferTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e8c488';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#9c5f2b';
  ctx.lineWidth = 14;
  for (let i = -128; i < 256; i += 34) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  return tex;
}

function drawPennantCanvas(
  canvas: HTMLCanvasElement,
  studentName: string,
  dish: DishType
): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const primary =
    dish === 'parfait' ? '#be123c' : dish === 'burger' ? '#c92a2a' : '#15803d';
  const secondary =
    dish === 'parfait' ? '#fda4af' : dish === 'burger' ? '#ffd43b' : '#fde047';

  // Pennant flag silhouette with ribbon notch
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.moveTo(10, 14);
  ctx.lineTo(w - 16, 14);
  ctx.lineTo(w - 42, h / 2);
  ctx.lineTo(w - 16, h - 14);
  ctx.lineTo(10, h - 14);
  ctx.closePath();
  ctx.fill();

  // Gold border trim
  ctx.strokeStyle = secondary;
  ctx.lineWidth = 5;
  ctx.stroke();

  const clean = studentName.trim();
  const label = clean
    ? clean.startsWith('#') || clean.endsWith('番')
      ? `ORDER ${clean}`
      : `${clean}'s`
    : 'CHEF';
  const sub =
    dish === 'parfait'
      ? 'SPECIAL PARFAIT'
      : dish === 'burger'
      ? 'DINER BURGER MEAL'
      : 'WOOD-FIRED PIZZA';

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 42px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 28, h * 0.41, w - 95);

  ctx.fillStyle = secondary;
  ctx.font = '700 21px system-ui, -apple-system, sans-serif';
  ctx.fillText(sub, 28, h * 0.72, w - 95);
}

/**
 * Attaches elevated "Depachika Gourmet" Hero garnishes to a Parfait rig for Front TV Spotlight:
 * - Marble & brass cake pedestal accent ring
 * - Rolled striped wafer biscuit stick
 * - Glossy berry/chocolate drizzle ribbons
 * - Fresh twin mint sprig at the crown
 */
export function buildParfaitHeroGarnishes(): {
  group: THREE.Group;
  dispose: () => void;
} {
  const meterGroup = new THREE.Group();
  const group = new THREE.Group();
  group.scale.setScalar(CULINARY_METER_SCALE);
  meterGroup.add(group);
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  const trackG = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackM = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  // 1. Marble & gilded doily under-plate ring resting cleanly on the turntable
  const marbleTex = createMarbleTexture();
  texs.push(marbleTex);
  const marbleMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: marbleTex,
      roughness: 0.14,
      metalness: 0.04,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
    })
  );
  const laceRing = new THREE.Mesh(
    trackG(new THREE.CylinderGeometry(1.58, 1.62, 0.035, 48)),
    marbleMat
  );
  laceRing.position.y = 0.015;
  laceRing.receiveShadow = true;
  group.add(laceRing);

  const goldMat = trackM(
    new THREE.MeshStandardMaterial({
      color: 0xe6c16c,
      metalness: 0.92,
      roughness: 0.18,
    })
  );
  const goldTrim = new THREE.Mesh(
    trackG(new THREE.TorusGeometry(1.6, 0.018, 10, 56)),
    goldMat
  );
  goldTrim.rotation.x = Math.PI / 2;
  goldTrim.position.y = 0.035;
  group.add(goldTrim);

  // 2. Artisanal striped wafer biscuit stick angled out of the whipped cream crown
  const waferTex = createWaferTexture();
  texs.push(waferTex);
  const waferMat = trackM(
    new THREE.MeshStandardMaterial({
      map: waferTex,
      roughness: 0.62,
      metalness: 0.02,
    })
  );
  const waferStick = new THREE.Mesh(
    trackG(new THREE.CylinderGeometry(0.068, 0.065, 1.38, 18)),
    waferMat
  );
  waferStick.position.set(0.46, 2.86, -0.32);
  waferStick.rotation.set(-0.24, 0.35, -0.46);
  waferStick.castShadow = true;
  group.add(waferStick);

  // Second shorter cocoa-dipped wafer stick
  const waferStick2 = new THREE.Mesh(
    trackG(new THREE.CylinderGeometry(0.056, 0.054, 1.12, 16)),
    waferMat
  );
  waferStick2.position.set(0.62, 2.74, -0.18);
  waferStick2.rotation.set(-0.18, 0.6, -0.62);
  waferStick2.castShadow = true;
  group.add(waferStick2);

  // 3. Glossy crimson berry drizzle ribbon cascading gracefully over the scoops
  const drizzleMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: 0x9f1239,
      roughness: 0.09,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    })
  );
  const drizzleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.34, 2.72, 0.32),
    new THREE.Vector3(-0.1, 2.84, 0.42),
    new THREE.Vector3(0.22, 2.66, 0.48),
    new THREE.Vector3(0.46, 2.42, 0.42),
    new THREE.Vector3(0.56, 2.15, 0.34),
  ]);
  const drizzleRibbon = new THREE.Mesh(
    trackG(new THREE.TubeGeometry(drizzleCurve, 28, 0.024, 10, false)),
    drizzleMat
  );
  group.add(drizzleRibbon);

  // Warm caramel drizzle ribbon on opposite side
  const caramelMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: 0xc26d1f,
      roughness: 0.12,
      clearcoat: 0.95,
      clearcoatRoughness: 0.05,
    })
  );
  const caramelCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.28, 2.74, -0.22),
    new THREE.Vector3(-0.08, 2.86, -0.34),
    new THREE.Vector3(-0.42, 2.58, -0.36),
    new THREE.Vector3(-0.56, 2.24, -0.22),
  ]);
  const caramelRibbon = new THREE.Mesh(
    trackG(new THREE.TubeGeometry(caramelCurve, 24, 0.022, 10, false)),
    caramelMat
  );
  group.add(caramelRibbon);

  // 4. Fresh emerald mint leaf sprig tucked at the crown
  const mintMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: 0x228b3b,
      roughness: 0.36,
      clearcoat: 0.45,
      side: THREE.DoubleSide,
    })
  );
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.14, 0.12, 0.09, 0.32);
  leafShape.quadraticCurveTo(0, 0.42, 0, 0.44);
  leafShape.quadraticCurveTo(0, 0.42, -0.09, 0.32);
  leafShape.quadraticCurveTo(-0.14, 0.12, 0, 0);
  const leafGeo = trackG(new THREE.ShapeGeometry(leafShape, 8));

  const mintRoot = new THREE.Group();
  mintRoot.position.set(-0.22, 2.94, 0.18);
  const leafSpecs: [number, number, number, number][] = [
    [0.45, 0.2, 0.25, 1.0],
    [0.52, 2.4, -0.2, 0.92],
    [0.35, -1.8, 0.15, 0.85],
  ];
  for (const [rx, ry, rz, sc] of leafSpecs) {
    const leaf = new THREE.Mesh(leafGeo, mintMat);
    leaf.rotation.set(rx, ry, rz);
    leaf.scale.setScalar(sc);
    mintRoot.add(leaf);
  }
  group.add(mintRoot);

  // 5. Golden pearl sugar dragees scattered over the whipped cream
  const pearlGeo = trackG(new THREE.SphereGeometry(0.032, 10, 8));
  const pearlPositions: [number, number, number][] = [
    [0.34, 2.48, 0.56],
    [-0.42, 2.44, 0.48],
    [0.58, 2.38, 0.12],
    [-0.56, 2.4, -0.18],
    [0.18, 2.52, -0.58],
    [-0.14, 2.86, 0.36],
  ];
  for (const [px, py, pz] of pearlPositions) {
    const p = new THREE.Mesh(pearlGeo, goldMat);
    p.position.set(px, py, pz);
    group.add(p);
  }

  return {
    group: meterGroup,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
    },
  };
}

/**
 * Attaches elevated "Artisan Trattoria" Hero garnishes to a Pizza rig for Front TV Spotlight:
 * - Red-and-white gingham Italian bistro mat beneath the wooden peel
 * - Fresh bright-green sweet basil leaves artfully tucked on top
 * - Stainless steel rotary pizza cutter resting beside the peel
 */
export function buildPizzaHeroGarnishes(): {
  group: THREE.Group;
  dispose: () => void;
} {
  const meterGroup = new THREE.Group();
  const group = new THREE.Group();
  group.scale.setScalar(CULINARY_METER_SCALE);
  meterGroup.add(group);
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  const trackG = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackM = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  // 1. Checkered Italian trattoria mat slightly under the peel rim
  const ginghamTex = createGinghamTexture();
  texs.push(ginghamTex);
  const clothMat = trackM(
    new THREE.MeshStandardMaterial({
      map: ginghamTex,
      roughness: 0.9,
      metalness: 0.0,
    })
  );
  const clothMesh = new THREE.Mesh(
    trackG(new THREE.CylinderGeometry(2.16, 2.18, 0.014, 48)),
    clothMat
  );
  clothMesh.position.y = 0.004;
  clothMesh.receiveShadow = true;
  group.add(clothMesh);

  // 2. Fresh basil leaves garnished across the melted mozzarella
  const basilMat = trackM(
    new THREE.MeshPhysicalMaterial({
      color: 0x267c32,
      roughness: 0.3,
      clearcoat: 0.55,
      clearcoatRoughness: 0.18,
      side: THREE.DoubleSide,
    })
  );
  const basilShape = new THREE.Shape();
  basilShape.moveTo(0, 0);
  basilShape.bezierCurveTo(0.18, 0.08, 0.2, 0.34, 0, 0.46);
  basilShape.bezierCurveTo(-0.2, 0.34, -0.18, 0.08, 0, 0);
  const basilGeo = trackG(new THREE.ShapeGeometry(basilShape, 10));

  const basilSpots: [number, number, number, number][] = [
    [0.05, 0.34, -0.05, 0.4],
    [0.72, 0.335, 0.42, 1.8],
    [-0.78, 0.335, 0.34, 3.6],
    [0.54, 0.335, -0.76, 5.1],
    [-0.58, 0.335, -0.68, 2.7],
  ];
  for (const [bx, by, bz, ry] of basilSpots) {
    const leafHolder = new THREE.Group();
    leafHolder.position.set(bx, by, bz);
    leafHolder.rotation.y = ry;
    const leaf = new THREE.Mesh(basilGeo, basilMat);
    leaf.rotation.x = -Math.PI / 2 + 0.14;
    leaf.scale.setScalar(0.84);
    leafHolder.add(leaf);
    group.add(leafHolder);
  }

  // 3. Sleek stainless steel & walnut rotary pizza cutter resting beside the peel
  const cutterGroup = new THREE.Group();
  const steelMat = trackM(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.92,
      roughness: 0.18,
    })
  );
  const walnutMat = trackM(
    new THREE.MeshStandardMaterial({
      color: 0x5c3721,
      roughness: 0.55,
      metalness: 0.05,
    })
  );
  const wheel = new THREE.Mesh(
    trackG(new THREE.CylinderGeometry(0.24, 0.24, 0.016, 28)),
    steelMat
  );
  wheel.position.set(0, 0.05, 0);
  cutterGroup.add(wheel);

  const guard = new THREE.Mesh(
    trackG(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 16)),
    steelMat
  );
  guard.position.set(0, 0.05, 0);
  cutterGroup.add(guard);

  const handle = new THREE.Mesh(
    trackG(new THREE.CylinderGeometry(0.055, 0.042, 0.72, 16)),
    walnutMat
  );
  handle.rotation.z = Math.PI / 2;
  handle.position.set(0.5, 0.06, 0);
  cutterGroup.add(handle);

  cutterGroup.position.set(1.56, 0.11, 1.38);
  cutterGroup.rotation.y = -0.78;
  group.add(cutterGroup);

  return {
    group: meterGroup,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
    },
  };
}

/**
 * Full Hero Spotlight atmospheric effects controller (exported in universal 1 unit = 1m space):
 * - Custom student pennant flag perched on the dish
 * - Rising chilled mist + golden sparkles (parfait) / rising oven-fresh steam wisps (pizza)
 * - Celebratory 3D confetti burst on unveil
 */
export function createHeroFlourishController(hideFlag = false): HeroFlourishController {
  const meterRoot = new THREE.Group();
  const root = new THREE.Group();
  root.scale.setScalar(CULINARY_METER_SCALE);
  meterRoot.add(root);
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  // 1. Custom Student Pennant Flag (larger, projector-crisp seat badge; hidden in Stream A mode)
  const flagGroup = new THREE.Group();
  flagGroup.visible = !hideFlag;
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0xe6c16c,
    metalness: 0.88,
    roughness: 0.2,
  });
  mats.push(poleMat);
  const poleGeo = new THREE.CylinderGeometry(0.018, 0.014, 1.48, 10);
  geos.push(poleGeo);
  const poleMesh = new THREE.Mesh(poleGeo, poleMat);
  poleMesh.position.y = 0.74;
  flagGroup.add(poleMesh);

  const flagCanvas = document.createElement('canvas');
  flagCanvas.width = 512;
  flagCanvas.height = 184;
  drawPennantCanvas(flagCanvas, 'Chef', 'parfait');
  const flagTex = new THREE.CanvasTexture(flagCanvas);
  flagTex.colorSpace = THREE.SRGBColorSpace;
  texs.push(flagTex);

  const flagMat = new THREE.MeshStandardMaterial({
    map: flagTex,
    transparent: true,
    roughness: 0.42,
    side: THREE.DoubleSide,
  });
  mats.push(flagMat);
  const flagGeo = new THREE.PlaneGeometry(1.42, 0.51);
  geos.push(flagGeo);
  const flagMesh = new THREE.Mesh(flagGeo, flagMat);
  flagMesh.position.set(0.71, 1.24, 0);
  flagGroup.add(flagMesh);
  root.add(flagGroup);

  // 2. Steam / Chilled Mist Wisps (10 soft floating sprites)
  const mistTex = createRadialGlowTexture('rgba(255, 255, 255, 0.55)', 'rgba(255, 255, 255, 0.0)');
  texs.push(mistTex);
  const mistSprites: {
    sprite: THREE.Sprite;
    phase: number;
    speed: number;
    radius: number;
    angle: number;
  }[] = [];

  for (let i = 0; i < 10; i++) {
    const mat = new THREE.SpriteMaterial({
      map: mistTex,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    mats.push(mat);
    const sprite = new THREE.Sprite(mat);
    root.add(sprite);
    mistSprites.push({
      sprite,
      phase: i / 10,
      speed: 0.22 + (i % 4) * 0.04,
      radius: 0.25 + (i % 5) * 0.22,
      angle: i * 2.1,
    });
  }

  // 3. Golden Gourmet Sparkles (16 twinkling star sprites around hero dish)
  const sparkleTex = createRadialGlowTexture('rgba(255, 240, 170, 0.95)', 'rgba(255, 220, 110, 0.0)');
  texs.push(sparkleTex);
  const sparkles: {
    sprite: THREE.Sprite;
    angle: number;
    radius: number;
    baseY: number;
    speed: number;
    phase: number;
  }[] = [];

  for (let i = 0; i < 16; i++) {
    const mat = new THREE.SpriteMaterial({
      map: sparkleTex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    mats.push(mat);
    const sprite = new THREE.Sprite(mat);
    root.add(sprite);
    sparkles.push({
      sprite,
      angle: (i / 16) * Math.PI * 2,
      radius: 1.05 + (i % 3) * 0.45,
      baseY: 0.8 + (i % 5) * 0.52,
      speed: 0.45 + (i % 4) * 0.14,
      phase: i * 0.9,
    });
  }

  // 4. Celebratory 3D Confetti Burst (48 instanced ribbons, 1 draw call!)
  const CONFETTI_COUNT = 48;
  const confettiGeo = new THREE.PlaneGeometry(0.11, 0.06);
  geos.push(confettiGeo);
  const confettiMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
  });
  mats.push(confettiMat);
  const confettiMesh = new THREE.InstancedMesh(confettiGeo, confettiMat, CONFETTI_COUNT);
  confettiMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const palette = [
    new THREE.Color('#f43f5e'),
    new THREE.Color('#f59e0b'),
    new THREE.Color('#10b981'),
    new THREE.Color('#3b82f6'),
    new THREE.Color('#a855f7'),
    new THREE.Color('#fde047'),
  ];
  for (let i = 0; i < CONFETTI_COUNT; i++) {
    confettiMesh.setColorAt(i, palette[i % palette.length]);
  }
  if (confettiMesh.instanceColor) confettiMesh.instanceColor.needsUpdate = true;
  confettiMesh.visible = false;
  root.add(confettiMesh);

  interface ConfettiParticle {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    rx: number;
    ry: number;
    rz: number;
    vrx: number;
    vry: number;
  }
  const confettiParticles: ConfettiParticle[] = Array.from({ length: CONFETTI_COUNT }, () => ({
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    rx: 0,
    ry: 0,
    rz: 0,
    vrx: 0,
    vry: 0,
  }));
  let confettiTimer = 0;
  const dummy = new THREE.Object3D();

  const setBanner = (studentName: string, dish: DishType) => {
    drawPennantCanvas(flagCanvas, studentName, dish);
    flagTex.needsUpdate = true;
    if (dish === 'parfait') {
      flagGroup.position.set(-0.46, 2.74, -0.22);
      flagGroup.rotation.set(0, 0.25, 0.1);
    } else if (dish === 'burger') {
      flagGroup.position.set(-1.25, 1.35, -0.45);
      flagGroup.rotation.set(0, 0.25, 0.06);
    } else {
      flagGroup.position.set(-1.05, 0.34, -0.55);
      flagGroup.rotation.set(0, 0.28, 0.05);
    }
  };

  const triggerConfettiBurst = () => {
    confettiTimer = 2.6;
    confettiMesh.visible = true;
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      const a = (i / CONFETTI_COUNT) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      const spd = 1.6 + Math.random() * 2.4;
      const p = confettiParticles[i];
      p.x = (Math.random() - 0.5) * 0.4;
      p.y = 1.8 + Math.random() * 0.6;
      p.z = (Math.random() - 0.5) * 0.4;
      p.vx = Math.cos(a) * spd;
      p.vy = 2.4 + Math.random() * 2.6;
      p.vz = Math.sin(a) * spd;
      p.rx = Math.random() * Math.PI;
      p.ry = Math.random() * Math.PI;
      p.rz = Math.random() * Math.PI;
      p.vrx = (Math.random() - 0.5) * 9;
      p.vry = (Math.random() - 0.5) * 9;
    }
  };

  const update = (dt: number, elapsed: number, dish: DishType) => {
    // Gentle breeze sway on pennant flag
    flagMesh.rotation.y = Math.sin(elapsed * 2.4) * 0.08;

    // Update rising steam (pizza / hot burger) or chilled mist (parfait)
    const isHot = dish === 'pizza' || dish === 'burger';
    for (const m of mistSprites) {
      const t = (elapsed * m.speed + m.phase) % 1;
      const baseH = dish === 'pizza' ? 0.52 : dish === 'burger' ? 1.05 : 2.1;
      const rise = isHot ? 1.85 : 1.05;
      const sway = Math.sin(elapsed * 1.4 + m.angle) * (isHot ? 0.22 : 0.14);
      m.sprite.position.set(
        Math.cos(m.angle) * m.radius * (dish === 'pizza' ? 1.1 : 0.72) + sway,
        baseH + t * rise,
        Math.sin(m.angle) * m.radius * (dish === 'pizza' ? 1.1 : 0.72)
      );
      const scale = (isHot ? 0.58 : 0.45) + t * (isHot ? 0.95 : 0.55);
      m.sprite.scale.set(scale, scale, 1);
      const fade = Math.sin(t * Math.PI);
      (m.sprite.material as THREE.SpriteMaterial).opacity = fade * (isHot ? 0.24 : 0.18);
    }

    // Update gourmet golden sparkles
    for (const sp of sparkles) {
      const a = sp.angle + elapsed * sp.speed * 0.35;
      const yOff = dish === 'pizza' ? -0.45 : dish === 'burger' ? -0.1 : 0.35;
      sp.sprite.position.set(
        Math.cos(a) * sp.radius,
        Math.max(0.35, sp.baseY + yOff + Math.sin(elapsed * 1.8 + sp.phase) * 0.18),
        Math.sin(a) * sp.radius
      );
      const twinkle = 0.5 + 0.5 * Math.sin(elapsed * 3.8 + sp.phase);
      const s = 0.11 + twinkle * 0.16;
      sp.sprite.scale.set(s, s, 1);
      (sp.sprite.material as THREE.SpriteMaterial).opacity = 0.3 + twinkle * 0.65;
    }

    // Update confetti burst physics
    if (confettiTimer > 0) {
      confettiTimer = Math.max(0, confettiTimer - dt);
      const fadeScale = Math.min(1, confettiTimer / 0.55);
      for (let i = 0; i < CONFETTI_COUNT; i++) {
        const p = confettiParticles[i];
        p.vy -= 4.8 * dt;
        p.vx *= 0.985;
        p.vz *= 0.985;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.rx += p.vrx * dt;
        p.ry += p.vry * dt;

        dummy.position.set(p.x, Math.max(0.05, p.y), p.z);
        dummy.rotation.set(p.rx, p.ry, p.rz);
        dummy.scale.setScalar(fadeScale);
        dummy.updateMatrix();
        confettiMesh.setMatrixAt(i, dummy.matrix);
      }
      confettiMesh.instanceMatrix.needsUpdate = true;
      if (confettiTimer <= 0) {
        confettiMesh.visible = false;
      }
    }
  };

  return {
    root: meterRoot,
    setBanner,
    triggerConfettiBurst,
    update,
    dispose: () => {
      confettiMesh.dispose();
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
    },
  };
}
