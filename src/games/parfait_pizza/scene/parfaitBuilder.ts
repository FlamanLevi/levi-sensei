import * as THREE from 'three';
import type { ParfaitFruitId } from '../orderRules';
import type { StudioTextureLibrary } from './textures';

export interface AnimatedToppingHandle {
  group: THREE.Group;
  targetY: number;
  visible: boolean;
  progress: number; // 0 = hidden, 1 = settled
}

export interface ParfaitRig {
  root: THREE.Group;
  toppings: Record<ParfaitFruitId, AnimatedToppingHandle>;
  dispose: () => void;
}

export function buildParfaitRig(
  textures: StudioTextureLibrary,
  isSoftwareGl: boolean,
): ParfaitRig {
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // --- 1. Porcelain Saucer + Brass Rim (pivoted flush at y = 0) ---
  const saucerPoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.88, 0.0),
    new THREE.Vector2(1.02, 0.05),
    new THREE.Vector2(1.38, 0.16),
    new THREE.Vector2(1.42, 0.19),
    new THREE.Vector2(1.36, 0.21),
    new THREE.Vector2(0.95, 0.11),
    new THREE.Vector2(0.68, 0.09),
    new THREE.Vector2(0.0, 0.09),
  ];
  const saucerMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xfbf9f4,
      roughness: 0.14,
      metalness: 0.02,
      clearcoat: 0.7,
      clearcoatRoughness: 0.1,
    }),
  );
  const saucerMesh = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(saucerPoints, 48)), saucerMat);
  saucerMesh.castShadow = true;
  saucerMesh.receiveShadow = true;
  root.add(saucerMesh);

  // Subtle gold trim ring on saucer lip
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd5b268,
      metalness: 0.88,
      roughness: 0.22,
    }),
  );
  const saucerRim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.39, 0.014, 12, 64)), brassMat);
  saucerRim.rotation.x = Math.PI / 2;
  saucerRim.position.y = 0.195;
  root.add(saucerRim);

  // Brushed stainless-steel parfait spoon resting cleanly atop the saucer rim
  const spoonGroup = buildParfaitSpoon(trackGeo, trackMat);
  spoonGroup.position.set(0.84, 0.235, 0.44);
  spoonGroup.rotation.set(-0.04, -0.52, 0.11);
  root.add(spoonGroup);

  // --- 2. Interior Parfait Layers (inside glass, y = 0.75..2.35) ---
  // Bottom golden granola / cornflake crunch
  const granolaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.granolaAlbedo,
      bumpMap: textures.granolaBump,
      bumpScale: 0.03,
      roughness: 0.88,
      metalness: 0.0,
    }),
  );
  const granolaGeo = trackGeo(new THREE.CylinderGeometry(0.51, 0.34, 0.46, 32));
  const granolaMesh = new THREE.Mesh(granolaGeo, granolaMat);
  granolaMesh.position.y = 1.02;
  root.add(granolaMesh);

  // Warm berry coulis ribbon layer
  const coulisMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xb8223d,
      roughness: 0.18,
      metalness: 0.0,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    }),
  );
  const coulisMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.61, 0.51, 0.24, 32)),
    coulisMat,
  );
  coulisMesh.position.y = 1.36;
  root.add(coulisMesh);

  // Lower creamy vanilla custard / ice cream fill inside glass
  const vanillaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.vanillaAlbedo,
      bumpMap: textures.vanillaBump,
      bumpScale: 0.045,
      roughness: 0.62,
      metalness: 0.0,
    }),
  );
  const innerCream = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.75, 0.61, 0.58, 36)),
    vanillaMat,
  );
  innerCream.position.y = 1.77;
  root.add(innerCream);

  // --- 3. Sculpted Artisanal Vanilla Ice Cream Base Scoops (always present) ---
  const iceCreamGroup = new THREE.Group();
  const mainScoopGeo = trackGeo(createSculptedScoopGeometry(0.62, 28, 22));
  const mainScoop = new THREE.Mesh(mainScoopGeo, vanillaMat);
  mainScoop.position.set(0, 2.28, 0);
  mainScoop.castShadow = true;
  mainScoop.receiveShadow = true;
  iceCreamGroup.add(mainScoop);

  // Secondary overlapping scoops for luscious volume
  const subScoopGeo = trackGeo(createSculptedScoopGeometry(0.41, 22, 18));
  const scoopOffsets: [number, number, number, number][] = [
    [-0.36, 2.12, 0.24, 0.4],
    [0.36, 2.13, 0.22, 1.8],
    [0.02, 2.14, -0.38, 3.1],
  ];
  for (const [sx, sy, sz, rot] of scoopOffsets) {
    const scoop = new THREE.Mesh(subScoopGeo, vanillaMat);
    scoop.position.set(sx, sy, sz);
    scoop.rotation.y = rot;
    scoop.castShadow = true;
    scoop.receiveShadow = true;
    iceCreamGroup.add(scoop);
  }

  // Piped whipped cream rosette collar around rim
  const whipMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfffdf6,
      roughness: 0.42,
      metalness: 0.0,
    }),
  );
  const rosetteCount = 12;
  const rosetteGeo = trackGeo(new THREE.SphereGeometry(0.16, 14, 12));
  rosetteGeo.scale(1.0, 0.85, 1.0);
  for (let i = 0; i < rosetteCount; i++) {
    const a = (i / rosetteCount) * Math.PI * 2;
    const puff = new THREE.Mesh(rosetteGeo, whipMat);
    puff.position.set(Math.cos(a) * 0.68, 2.09, Math.sin(a) * 0.68);
    puff.castShadow = true;
    iceCreamGroup.add(puff);
  }

  // Top piped whipped cream peak
  const peakCurvePoints: THREE.Vector3[] = [];
  for (let i = 0; i <= 28; i++) {
    const t = i / 28;
    const angle = t * Math.PI * 5.2;
    const r = (1 - t) * 0.28;
    peakCurvePoints.push(new THREE.Vector3(Math.cos(angle) * r, 2.75 + t * 0.42, Math.sin(angle) * r));
  }
  const peakCurve = new THREE.CatmullRomCurve3(peakCurvePoints);
  const peakMesh = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(peakCurve, 44, 0.075, 10, false)),
    whipMat,
  );
  peakMesh.castShadow = true;
  iceCreamGroup.add(peakMesh);
  root.add(iceCreamGroup);

  // --- 4. Fluted Crystal Parfait Tulip Glass (LatheGeometry, outer transparent layer) ---
  const glassProfile = [
    new THREE.Vector2(0.0, 0.1),
    new THREE.Vector2(0.56, 0.1),
    new THREE.Vector2(0.58, 0.14),
    new THREE.Vector2(0.45, 0.2),
    new THREE.Vector2(0.16, 0.34),
    new THREE.Vector2(0.14, 0.58),
    new THREE.Vector2(0.22, 0.72),
    new THREE.Vector2(0.42, 0.86),
    new THREE.Vector2(0.58, 1.18),
    new THREE.Vector2(0.72, 1.62),
    new THREE.Vector2(0.84, 2.02),
    new THREE.Vector2(0.92, 2.2),
    new THREE.Vector2(0.88, 2.22),
    new THREE.Vector2(0.79, 2.02),
    new THREE.Vector2(0.67, 1.6),
    new THREE.Vector2(0.52, 1.14),
    new THREE.Vector2(0.35, 0.84),
    new THREE.Vector2(0.0, 0.76),
  ];
  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.05,
      metalness: 0.0,
      transmission: isSoftwareGl ? 0 : 0.88,
      transparent: true,
      opacity: isSoftwareGl ? 0.3 : 1.0,
      ior: 1.52,
      thickness: 0.25,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      depthWrite: false,
      side: THREE.FrontSide,
    }),
  );
  const glassMesh = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(glassProfile, 48)), glassMat);
  glassMesh.renderOrder = 12;
  root.add(glassMesh);

  // Subtle rim highlight ring so crystal lip reads crisply even on software WebGL
  const lipRingMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.05,
      metalness: 0.1,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
  const lipRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.9, 0.016, 12, 48)), lipRingMat);
  lipRing.rotation.x = Math.PI / 2;
  lipRing.position.y = 2.21;
  lipRing.renderOrder = 13;
  root.add(lipRing);

  // --- 5. All 9 Distinct Sculpted Fruit Toppings ---
  const toppings: Record<ParfaitFruitId, AnimatedToppingHandle> = {
    strawberries: wrapTopping(buildStrawberries(textures, trackGeo, trackMat)),
    bananas: wrapTopping(buildBananas(textures, trackGeo, trackMat)),
    kiwis: wrapTopping(buildKiwis(textures, trackGeo, trackMat)),
    oranges: wrapTopping(buildOranges(textures, trackGeo, trackMat)),
    melons: wrapTopping(buildMelons(textures, trackGeo, trackMat)),
    peaches: wrapTopping(buildPeaches(textures, trackGeo, trackMat)),
    apples: wrapTopping(buildApples(textures, trackGeo, trackMat)),
    pineapples: wrapTopping(buildPineapples(textures, trackGeo, trackMat)),
    cherries: wrapTopping(buildCherries(trackGeo, trackMat)),
  };

  for (const handle of Object.values(toppings)) {
    handle.group.visible = false;
    handle.group.scale.setScalar(0.001);
    root.add(handle.group);
  }

  return {
    root,
    toppings,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}

function wrapTopping(group: THREE.Group): AnimatedToppingHandle {
  return {
    group,
    targetY: group.position.y,
    visible: false,
    progress: 0,
  };
}

function createSculptedScoopGeometry(radius: number, segW: number, segH: number): THREE.SphereGeometry {
  const geo = new THREE.SphereGeometry(radius, segW, segH);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const angle = Math.atan2(z, x);
    // Slight artisanal scoop ridge near equator & organic micro-undulation
    const ripple =
      Math.sin(angle * 5 + y * 6) * 0.022 +
      Math.cos(angle * 3 - y * 4) * 0.018;
    const ridge = Math.exp(-Math.pow((y + radius * 0.35) / (radius * 0.25), 2)) * 0.045;
    const factor = 1 + ripple + ridge;
    pos.setXYZ(i, x * factor, y * (0.94 + ripple * 0.4), z * factor);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildParfaitSpoon(
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): THREE.Group {
  const g = new THREE.Group();
  const steelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6e8ec,
      metalness: 0.94,
      roughness: 0.16,
    }),
  );
  const handle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.022, 0.016, 1.35, 12)), steelMat);
  handle.rotation.z = Math.PI / 2;
  g.add(handle);

  const bowlGeo = trackGeo(new THREE.SphereGeometry(0.11, 16, 12, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45));
  bowlGeo.scale(1.5, 0.55, 0.85);
  const bowl = new THREE.Mesh(bowlGeo, steelMat);
  bowl.position.set(0.75, 0.03, 0);
  g.add(bowl);
  return g;
}

// 1. Strawberries (tapered berries with recessed seed texture + 5-leaf green calyx)
function buildStrawberries(
  textures: StudioTextureLibrary,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): THREE.Group {
  const group = new THREE.Group();
  const berryProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.07, 0.03),
    new THREE.Vector2(0.15, 0.12),
    new THREE.Vector2(0.18, 0.24),
    new THREE.Vector2(0.14, 0.34),
    new THREE.Vector2(0.06, 0.38),
    new THREE.Vector2(0.0, 0.38),
  ];
  const berryGeo = trackGeo(new THREE.LatheGeometry(berryProfile, 22));
  const berryMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.strawberryAlbedo,
      bumpMap: textures.strawberryBump,
      bumpScale: 0.024,
      roughness: 0.24,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18,
    }),
  );
  const leafMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x387d2e,
      roughness: 0.52,
      side: THREE.DoubleSide,
    }),
  );
  const leafGeo = trackGeo(new THREE.ConeGeometry(0.055, 0.14, 5));

  const placements: [number, number, number, number, number, number][] = [
    [0.52, 2.38, 0.48, 0.38, 0.4, -0.35],
    [-0.56, 2.36, 0.36, 0.3, -0.5, 0.42],
    [0.14, 2.68, 0.32, 0.25, 0.8, -0.18],
    [-0.18, 2.36, -0.58, -0.4, 2.6, 0.2],
  ];

  for (const [x, y, z, rx, ry, rz] of placements) {
    const unit = new THREE.Group();
    const berry = new THREE.Mesh(berryGeo, berryMat);
    berry.rotation.x = Math.PI; // point tip downward/outward naturally
    berry.position.y = 0.2;
    berry.castShadow = true;
    unit.add(berry);

    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const leaf = new THREE.Mesh(leafGeo, leafMat);
      leaf.position.set(Math.cos(a) * 0.07, 0.18, Math.sin(a) * 0.07);
      leaf.rotation.set(Math.PI * 0.48, -a, Math.PI * 0.5);
      unit.add(leaf);
    }

    unit.position.set(x, y, z);
    unit.rotation.set(rx, ry, rz);
    group.add(unit);
  }
  return group;
}

// 2. Bananas (angled creamy coin slices with 3-lobed core pattern)
function buildBananas(
  textures: StudioTextureLibrary,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): THREE.Group {
  const group = new THREE.Group();
  const faceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.bananaFace,
      roughness: 0.48,
    }),
  );
  const edgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6d07a,
      roughness: 0.62,
    }),
  );
  const sliceGeo = trackGeo(new THREE.CylinderGeometry(0.19, 0.19, 0.085, 24));
  sliceGeo.scale(1.12, 1.0, 0.92);

  const placements: [number, number, number, number, number, number][] = [
    [-0.64, 2.24, -0.15, 0.45, 0.2, 0.85],
    [-0.56, 2.38, -0.32, 0.35, 0.5, 0.72],
    [-0.45, 2.52, -0.18, 0.28, 0.8, 0.6],
    [0.42, 2.26, -0.52, -0.5, 0.3, -0.65],
    [0.54, 2.39, -0.38, -0.35, 0.7, -0.78],
  ];

  for (const [x, y, z, rx, ry, rz] of placements) {
    const coin = new THREE.Mesh(sliceGeo, [edgeMat, faceMat, faceMat]);
    coin.position.set(x, y, z);
    coin.rotation.set(rx, ry, rz);
    coin.castShadow = true;
    group.add(coin);
  }
  return group;
}

// 3. Kiwi fruits (vibrant emerald slices with starburst core & black seeds)
function buildKiwis(
  textures: StudioTextureLibrary,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): THREE.Group {
  const group = new THREE.Group();
  const faceMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.kiwiFace,
      roughness: 0.25,
      clearcoat: 0.6,
      clearcoatRoughness: 0.18,
    }),
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.kiwiSkin,
      roughness: 0.9,
    }),
  );
  const sliceGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.065, 28));

  const placements: [number, number, number, number, number, number][] = [
    [-0.48, 2.48, 0.52, 1.05, 0.55, 0.2],
    [0.64, 2.34, 0.08, 1.15, -1.2, 0.15],
    [-0.08, 2.58, -0.52, -1.0, 0.2, 0.1],
  ];

  for (const [x, y, z, rx, ry, rz] of placements) {
    const slice = new THREE.Mesh(sliceGeo, [skinMat, faceMat, faceMat]);
    slice.position.set(x, y, z);
    slice.rotation.set(rx, ry, rz);
    slice.castShadow = true;
    group.add(slice);
  }
  return group;
}

// 4. Oranges (juicy citrus half-moon slices)
function buildOranges(
  textures: StudioTextureLibrary,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): THREE.Group {
  const group = new THREE.Group();
  const faceMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.orangeFace,
      roughness: 0.22,
      clearcoat: 0.72,
      clearcoatRoughness: 0.14,
    }),
  );
  const rindMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.orangeRind,
      roughness: 0.62,
    }),
  );

  // Half-wheel citrus geometry
  const halfGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 0.075, 24, 1, false, 0, Math.PI));
  // Close the flat cut face with a thin plane
  const cutPlaneGeo = trackGeo(new THREE.PlaneGeometry(0.64, 0.075));

  const placements: [number, number, number, number, number, number][] = [
    [0.58, 2.46, 0.28, 1.25, -0.6, 0.4],
    [-0.62, 2.42, 0.05, 1.2, 1.4, -0.35],
    [0.12, 2.42, 0.64, 1.15, 0.1, 0.15],
  ];

  for (const [x, y, z, rx, ry, rz] of placements) {
    const unit = new THREE.Group();
    const arc = new THREE.Mesh(halfGeo, [rindMat, faceMat, faceMat]);
    arc.castShadow = true;
    unit.add(arc);

    const cut = new THREE.Mesh(cutPlaneGeo, faceMat);
    cut.rotation.y = Math.PI;
    unit.add(cut);

    unit.position.set(x, y, z);
    unit.rotation.set(rx, ry, rz);
    group.add(unit);
  }
  return group;
}

// 5. Melons (tall sculpted Japanese musk melon crescent wedges)
function buildMelons(
  textures: StudioTextureLibrary,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): THREE.Group {
  const group = new THREE.Group();
  const fleshMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.melonFlesh,
      roughness: 0.3,
      clearcoat: 0.4,
    }),
  );
  const rindMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.melonRind,
      roughness: 0.78,
    }),
  );

  const shape = new THREE.Shape();
  shape.absarc(0, 0, 0.42, -Math.PI * 0.28, Math.PI * 0.28, false);
  shape.lineTo(0.18, 0.12);
  shape.absarc(0, 0, 0.21, Math.PI * 0.22, -Math.PI * 0.22, true);
  shape.closePath();

  const wedgeGeo = trackGeo(
    new THREE.ExtrudeGeometry(shape, {
      depth: 0.13,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.018,
      bevelSegments: 3,
    }),
  );
  wedgeGeo.center();

  const placements: [number, number, number, number, number, number][] = [
    [-0.38, 2.66, -0.44, -0.25, 0.85, 0.45],
    [0.54, 2.58, -0.34, 0.2, -0.75, -0.35],
  ];

  for (const [x, y, z, rx, ry, rz] of placements) {
    const wedge = new THREE.Mesh(wedgeGeo, [fleshMat, rindMat]);
    wedge.position.set(x, y, z);
    wedge.rotation.set(rx, ry, rz);
    wedge.castShadow = true;
    group.add(wedge);
  }
  return group;
}

// 6. Peaches (curved velvety coral-blush peach wedges)
function buildPeaches(
  textures: StudioTextureLibrary,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): THREE.Group {
  const group = new THREE.Group();
  const peachMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.peachSkin,
      roughness: 0.56,
    }),
  );

  const shape = new THREE.Shape();
  shape.absarc(0, 0, 0.34, -Math.PI * 0.35, Math.PI * 0.35, false);
  shape.quadraticCurveTo(0.06, 0.06, 0.12, -0.22);
  shape.closePath();

  const sliceGeo = trackGeo(
    new THREE.ExtrudeGeometry(shape, {
      depth: 0.11,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 3,
    }),
  );
  sliceGeo.center();

  const placements: [number, number, number, number, number, number][] = [
    [0.28, 2.52, -0.48, 0.3, -0.3, -0.55],
    [-0.18, 2.48, 0.56, 0.45, 0.9, 0.4],
    [0.52, 2.44, -0.05, 0.25, -1.2, 0.35],
  ];

  for (const [x, y, z, rx, ry, rz] of placements) {
    const mesh = new THREE.Mesh(sliceGeo, peachMat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    group.add(mesh);
  }
  return group;
}

// 7. Apples (crisp crimson-skinned crescent fan slices)
function buildApples(
  textures: StudioTextureLibrary,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): THREE.Group {
  const group = new THREE.Group();
  const fleshMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfbf2d8,
      roughness: 0.38,
    }),
  );
  const skinMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.appleSkin,
      roughness: 0.16,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
    }),
  );

  const shape = new THREE.Shape();
  shape.absarc(0, 0, 0.36, -Math.PI * 0.36, Math.PI * 0.36, false);
  shape.lineTo(0.09, 0.06);
  shape.lineTo(0.09, -0.06);
  shape.closePath();

  const sliceGeo = trackGeo(
    new THREE.ExtrudeGeometry(shape, {
      depth: 0.065,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.012,
      bevelSegments: 2,
    }),
  );
  sliceGeo.center();

  // Fan of 3 crisp overlapping apple slices tucked into the left-rear crown
  const placements: [number, number, number, number, number, number][] = [
    [-0.56, 2.62, -0.02, 0.25, 0.4, 0.55],
    [-0.46, 2.74, -0.14, 0.2, 0.65, 0.32],
    [-0.34, 2.82, -0.24, 0.15, 0.9, 0.12],
  ];

  for (const [x, y, z, rx, ry, rz] of placements) {
    const slice = new THREE.Mesh(sliceGeo, [fleshMat, skinMat]);
    slice.position.set(x, y, z);
    slice.rotation.set(rx, ry, rz);
    slice.castShadow = true;
    group.add(slice);
  }
  return group;
}

// 8. Pineapples (golden beveled triangular chunks)
function buildPineapples(
  textures: StudioTextureLibrary,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): THREE.Group {
  const group = new THREE.Group();
  const pineMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.pineappleFlesh,
      roughness: 0.28,
      clearcoat: 0.52,
      clearcoatRoughness: 0.18,
    }),
  );

  const tri = new THREE.Shape();
  tri.moveTo(0, 0.18);
  tri.lineTo(-0.22, -0.14);
  tri.quadraticCurveTo(0, -0.2, 0.22, -0.14);
  tri.closePath();

  const chunkGeo = trackGeo(
    new THREE.ExtrudeGeometry(tri, {
      depth: 0.13,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.018,
      bevelSegments: 2,
    }),
  );
  chunkGeo.center();

  const placements: [number, number, number, number, number, number][] = [
    [0.34, 2.74, 0.12, 0.35, 0.4, -0.25],
    [0.14, 2.66, -0.34, -0.3, 1.2, 0.4],
    [-0.24, 2.62, 0.28, 0.4, -0.6, 0.25],
    [0.44, 2.36, 0.56, 0.55, 0.2, -0.4],
  ];

  for (const [x, y, z, rx, ry, rz] of placements) {
    const chunk = new THREE.Mesh(chunkGeo, pineMat);
    chunk.position.set(x, y, z);
    chunk.rotation.set(rx, ry, rz);
    chunk.castShadow = true;
    group.add(chunk);
  }
  return group;
}

// 9. Cherries (twin glossy deep-crimson cherries crowning the whipped cream peak)
function buildCherries(
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): THREE.Group {
  const group = new THREE.Group();
  const cherryMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xa60c22,
      roughness: 0.08,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    }),
  );
  const stemMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b6e28,
      roughness: 0.55,
    }),
  );

  // Subtle heart-dimpled cherry profile
  const cherryProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.11, 0.02),
    new THREE.Vector2(0.17, 0.11),
    new THREE.Vector2(0.16, 0.22),
    new THREE.Vector2(0.09, 0.27),
    new THREE.Vector2(0.02, 0.24),
    new THREE.Vector2(0.0, 0.23),
  ];
  const cherryGeo = trackGeo(new THREE.LatheGeometry(cherryProfile, 24));

  const cherrySpecs: { pos: [number, number, number]; tilt: number }[] = [
    { pos: [0.02, 3.06, 0.02], tilt: 0.15 },
    { pos: [-0.26, 2.86, 0.24], tilt: -0.35 },
  ];

  for (const spec of cherrySpecs) {
    const unit = new THREE.Group();
    const fruit = new THREE.Mesh(cherryGeo, cherryMat);
    fruit.castShadow = true;
    unit.add(fruit);

    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.23, 0),
      new THREE.Vector3(0.05 * Math.sign(spec.tilt), 0.44, 0.02),
      new THREE.Vector3(0.19 * Math.sign(spec.tilt), 0.62, -0.04),
    ]);
    const stem = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(stemCurve, 16, 0.011, 8, false)),
      stemMat,
    );
    unit.add(stem);

    unit.position.set(...spec.pos);
    unit.rotation.z = spec.tilt;
    group.add(unit);
  }
  return group;
}
