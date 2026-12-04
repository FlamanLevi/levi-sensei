import * as THREE from 'three';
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
import type { StudioTextureLibrary } from './textures';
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

export function buildBurgerRig(textures: StudioTextureLibrary): BurgerRig {
  const root = new THREE.Group();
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

  const checkerTex = trackTex(createCheckeredPaperTexture());
  const sesameTex = trackTex(createSesameBunTexture());
  const pattyTextures: Record<BurgerProteinId, THREE.CanvasTexture> = {
    beef: trackTex(createPattyTexture('beef')),
    chicken: trackTex(createPattyTexture('chicken')),
    fish: trackTex(createPattyTexture('fish')),
    veggie: trackTex(createPattyTexture('veggie')),
  };

  // --- 1. Retro Fast-Food Diner Tray (centered under combo meal in Step 3 / Hero) ---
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
  const trayBaseGeo = trackGeo(new THREE.BoxGeometry(3.45, 0.08, 2.35));
  const trayBase = new THREE.Mesh(trayBaseGeo, trayMat);
  trayBase.position.y = 0.04;
  trayBase.receiveShadow = true;
  trayGroup.add(trayBase);

  // Raised tray lips
  const lipLongGeo = trackGeo(new THREE.BoxGeometry(3.55, 0.13, 0.09));
  const lipShortGeo = trackGeo(new THREE.BoxGeometry(0.09, 0.13, 2.45));
  for (const z of [-1.17, 1.17]) {
    const lip = new THREE.Mesh(lipLongGeo, trayMat);
    lip.position.set(0, 0.085, z);
    trayGroup.add(lip);
  }
  for (const x of [-1.73, 1.73]) {
    const lip = new THREE.Mesh(lipShortGeo, trayMat);
    lip.position.set(x, 0.085, 0);
    trayGroup.add(lip);
  }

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
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: sesameTex,
      roughness: 0.52,
    }),
  );

  const bottomBunGroup = new THREE.Group();
  const bottomBunGeo = trackGeo(new THREE.CylinderGeometry(0.88, 0.82, 0.24, 36));
  const bottomBunMesh = new THREE.Mesh(bottomBunGeo, bunCrumbMat);
  bottomBunMesh.position.y = 0.22;
  bottomBunMesh.castShadow = true;
  bottomBunMesh.receiveShadow = true;
  bottomBunGroup.add(bottomBunMesh);

  // Lighter toasted inner crumb top face
  const crumbFace = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(0.84, 32)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf6d598, roughness: 0.82 })),
  );
  crumbFace.rotation.x = -Math.PI / 2;
  crumbFace.position.y = BURGER_BOTTOM_BUN_TOP_Y + 0.002;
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
  const pattyGeoRound = trackGeo(new THREE.CylinderGeometry(0.85, 0.87, 0.19, 32));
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

  // Ruffled crisp lettuce leaf
  const lettuceGeo = trackGeo(new THREE.CylinderGeometry(0.95, 0.92, 0.04, 28, 1, false));
  {
    const pos = lettuceGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const a = Math.atan2(z, x);
      const r = Math.hypot(x, z);
      const ruffle = r > 0.4 ? Math.sin(a * 9) * 0.055 + Math.cos(a * 5) * 0.035 : 0;
      const radMod = 1 + Math.sin(a * 7) * 0.08;
      pos.setXYZ(i, x * radMod, pos.getY(i) + ruffle, z * radMod);
    }
    lettuceGeo.computeVertexNormals();
  }
  const lettuceMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x6ec244,
      roughness: 0.42,
      clearcoat: 0.25,
    }),
  );

  // Tomato, onion, pickle, avocado, jalapeno shared geometries/materials
  const tomatoGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.075, 22));
  const tomatoMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.tomatoSlice,
      roughness: 0.24,
      clearcoat: 0.6,
    }),
  );

  const onionGeo = trackGeo(new THREE.TorusGeometry(0.32, 0.046, 10, 24));
  onionGeo.rotateX(Math.PI / 2);
  const onionMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.onionRing,
      roughness: 0.28,
      clearcoat: 0.35,
    }),
  );

  const pickleGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.055, 18));
  const pickleMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x4b8e36,
      map: textures.cucumberSlice,
      roughness: 0.32,
      clearcoat: 0.35,
    }),
  );

  const avoShape = new THREE.Shape();
  avoShape.absarc(0, 0, 0.44, -Math.PI * 0.28, Math.PI * 0.28, false);
  avoShape.absarc(0, 0, 0.18, Math.PI * 0.24, -Math.PI * 0.24, true);
  avoShape.closePath();
  const avoGeo = trackGeo(
    new THREE.ExtrudeGeometry(avoShape, {
      depth: 0.065,
      bevelEnabled: true,
      bevelSize: 0.015,
      bevelThickness: 0.015,
      bevelSegments: 2,
    }),
  );
  avoGeo.rotateX(Math.PI / 2);
  avoGeo.center();
  const avoMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x91c94c, roughness: 0.48 }),
  );

  const jalapenoRingGeo = trackGeo(new THREE.TorusGeometry(0.19, 0.05, 10, 18));
  jalapenoRingGeo.rotateX(Math.PI / 2);
  const jalapenoCoreGeo = trackGeo(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 14));
  const jalapenoMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x267e30,
      roughness: 0.25,
      clearcoat: 0.55,
    }),
  );
  const jalapenoCoreMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd9e882, roughness: 0.45 }),
  );

  // Squirted glossy zigzag sauce ribbon geometry
  const saucePoints: THREE.Vector3[] = [];
  for (let i = 0; i <= 28; i++) {
    const t = i / 28;
    const x = -0.58 + t * 1.16;
    const z = Math.sin(t * Math.PI * 5.0) * 0.44;
    saucePoints.push(new THREE.Vector3(x, 0, z));
  }
  const sauceCurve = new THREE.CatmullRomCurve3(saucePoints);
  const sauceRibbonGeo = trackGeo(new THREE.TubeGeometry(sauceCurve, 44, 0.042, 8, false));

  const sauceMats = {} as Record<BurgerSauceId, THREE.MeshPhysicalMaterial>;
  for (const s of BURGER_SAUCES) {
    sauceMats[s.id] = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: s.colorHex,
        roughness: 0.14,
        clearcoat: 0.92,
        clearcoatRoughness: 0.08,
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
      const mat =
        hasTeriyaki && (cfg.protein === 'beef' || cfg.protein === 'chicken')
          ? teriyakiPattyMats[cfg.protein]
          : pattyMats[cfg.protein];
      const mesh = new THREE.Mesh(
        cfg.protein === 'fish' ? pattyGeoFish : pattyGeoRound,
        mat,
      );
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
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
      const leaf = new THREE.Mesh(lettuceGeo, lettuceMat);
      leaf.castShadow = true;
      g.add(leaf);
      return g;
    }

    if (key === 'veggie_tomato') {
      for (const [tx, tz] of [
        [-0.28, 0.14],
        [0.28, -0.12],
      ]) {
        const sl = new THREE.Mesh(tomatoGeo, tomatoMat);
        sl.position.set(tx, 0, tz);
        sl.castShadow = true;
        g.add(sl);
      }
      return g;
    }

    if (key === 'veggie_onion') {
      for (const [ox, oz, sc] of [
        [-0.24, 0.16, 1.0],
        [0.26, -0.1, 0.92],
        [0.02, -0.26, 0.78],
      ]) {
        const ring = new THREE.Mesh(onionGeo, onionMat);
        ring.position.set(ox, 0, oz);
        ring.scale.setScalar(sc);
        g.add(ring);
      }
      return g;
    }

    if (key === 'veggie_pickles') {
      for (const [px, pz] of [
        [-0.32, 0.16],
        [0.32, 0.14],
        [0.0, -0.32],
      ]) {
        const p = new THREE.Mesh(pickleGeo, pickleMat);
        p.position.set(px, 0, pz);
        g.add(p);
      }
      return g;
    }

    if (key === 'veggie_avocado') {
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + 0.3;
        const sl = new THREE.Mesh(avoGeo, avoMat);
        sl.position.set(Math.cos(a) * 0.28, 0, Math.sin(a) * 0.28);
        sl.rotation.y = -a;
        g.add(sl);
      }
      return g;
    }

    if (key === 'veggie_jalapeno') {
      for (const [jx, jz] of [
        [-0.34, 0.18],
        [0.34, 0.16],
        [-0.14, -0.32],
        [0.24, -0.28],
      ]) {
        const ring = new THREE.Mesh(jalapenoRingGeo, jalapenoMat);
        ring.position.set(jx, 0, jz);
        g.add(ring);
        const core = new THREE.Mesh(jalapenoCoreGeo, jalapenoCoreMat);
        core.position.set(jx, 0, jz);
        g.add(core);
      }
      return g;
    }

    if (key.startsWith('sauce_')) {
      const sauceId = key.replace('sauce_', '') as BurgerSauceId;
      const ribbon = new THREE.Mesh(sauceRibbonGeo, sauceMats[sauceId] || sauceMats.ketchup);
      ribbon.rotation.y = cfg.sauces.indexOf(sauceId) === 1 ? Math.PI * 0.45 : 0;
      g.add(ribbon);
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
        const tom = new THREE.Mesh(cherryTomGeo, tomatoMat);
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
        halfHeight: v === 'lettuce' ? 0.042 : v === 'tomato' ? 0.04 : 0.036,
        radius: v === 'lettuce' ? 0.92 : 0.74,
        orderIndex: specs.length,
      });
    }
    for (const s of cfg.sauces) {
      specs.push({
        key: `sauce_${s}`,
        kind: 'sauce',
        halfHeight: 0.024,
        radius: 0.62,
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
    for (const spec of specs) {
      const sig = spec.key.startsWith('patty_')
        ? `${cfg.protein}_${teriyakiFlag}`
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
    root,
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
