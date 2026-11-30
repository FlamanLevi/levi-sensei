import * as THREE from 'three';
import type { PizzaToppingId } from '../orderRules';
import type { StudioTextureLibrary } from './textures';
import {
  createEmptyScatterPose,
  createScatterPieceSpec,
  evaluateScatterInto,
  retargetScatterOrigin,
  type ScatterPieceSpec,
} from './scatterMath';

export interface PizzaToppingHandle {
  group: THREE.Group;
  visible: boolean;
  isEntering: boolean;
  progress: number;
  applyProgress: (progress: number, isEntering: boolean) => void;
  launchFromOffscreen: (localThrowAngle: number) => void;
}

export interface PizzaRig {
  root: THREE.Group;
  toppings: Record<PizzaToppingId, PizzaToppingHandle>;
  dispose: () => void;
}

// Pre-allocated scratch helpers (zero GC allocations during animation frames)
const _scatterPose = createEmptyScatterPose();
const _instanceDummy = new THREE.Object3D();

const PIZZA_SURFACE_Y = 0.275;

export function buildPizzaRig(textures: StudioTextureLibrary): PizzaRig {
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

  // --- 1. Crafted Wooden Pizza Peel Board (pivoted flush at y = 0) ---
  const peelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.woodAlbedo,
      bumpMap: textures.woodBump,
      bumpScale: 0.018,
      roughness: 0.62,
      metalness: 0.02,
    }),
  );

  // Main circular board with bevelled profile
  const boardProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(2.05, 0.0),
    new THREE.Vector2(2.14, 0.045),
    new THREE.Vector2(2.14, 0.095),
    new THREE.Vector2(2.08, 0.12),
    new THREE.Vector2(0.0, 0.12),
  ];
  const boardMesh = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(boardProfile, 56)), peelMat);
  boardMesh.castShadow = true;
  boardMesh.receiveShadow = true;
  root.add(boardMesh);

  // Carved handle extending cleanly from the peel
  const handleShape = new THREE.Shape();
  handleShape.moveTo(-0.24, 0);
  handleShape.lineTo(0.24, 0);
  handleShape.lineTo(0.18, 0.86);
  handleShape.quadraticCurveTo(0, 0.98, -0.18, 0.86);
  handleShape.closePath();

  const handleGeo = trackGeo(
    new THREE.ExtrudeGeometry(handleShape, {
      depth: 0.075,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.016,
      bevelSegments: 2,
    }),
  );
  handleGeo.rotateX(Math.PI / 2);
  const handleMesh = new THREE.Mesh(handleGeo, peelMat);
  handleMesh.position.set(0, 0.095, 1.98);
  handleMesh.castShadow = true;
  handleMesh.receiveShadow = true;
  root.add(handleMesh);

  // --- 2. Artisan Wood-Fired Blistered Pizza Crust (LatheGeometry with organic wave) ---
  const crustProfile = [
    new THREE.Vector2(0.0, 0.125),
    new THREE.Vector2(1.62, 0.125),
    new THREE.Vector2(1.78, 0.135),
    new THREE.Vector2(1.88, 0.21),
    new THREE.Vector2(1.84, 0.34),
    new THREE.Vector2(1.69, 0.37),
    new THREE.Vector2(1.56, 0.29),
    new THREE.Vector2(1.48, 0.22),
    new THREE.Vector2(0.0, 0.215),
  ];
  const crustGeo = trackGeo(new THREE.LatheGeometry(crustProfile, 64));
  // Add subtle hand-stretched organic puffiness around the cornicione rim
  const cPos = crustGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i);
    const y = cPos.getY(i);
    const z = cPos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 1.42 && y > 0.16) {
      const a = Math.atan2(z, x);
      const puff = Math.sin(a * 7) * 0.022 + Math.cos(a * 11) * 0.015;
      const radialWave = 1 + Math.sin(a * 5) * 0.016;
      cPos.setXYZ(i, x * radialWave, y + puff, z * radialWave);
    }
  }
  crustGeo.computeVertexNormals();

  const crustMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.crustAlbedo,
      bumpMap: textures.crustBump,
      bumpScale: 0.04,
      roughness: 0.82,
      metalness: 0.0,
    }),
  );
  const crustMesh = new THREE.Mesh(crustGeo, crustMat);
  crustMesh.castShadow = true;
  crustMesh.receiveShadow = true;
  root.add(crustMesh);

  // --- 3. Default Base Layer 1: Rich Crushed Tomato Sauce ---
  const sauceMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.sauceAlbedo,
      bumpMap: textures.sauceBump,
      bumpScale: 0.025,
      roughness: 0.34,
      clearcoat: 0.35,
      clearcoatRoughness: 0.28,
    }),
  );
  const sauceGeo = trackGeo(new THREE.CylinderGeometry(1.55, 1.56, 0.032, 56));
  const sauceMesh = new THREE.Mesh(sauceGeo, sauceMat);
  sauceMesh.position.y = 0.235;
  sauceMesh.receiveShadow = true;
  root.add(sauceMesh);

  // --- 4. Default Base Layer 2: Melted Mozzarella Cheese Blanket + Melted Pools ---
  const cheeseMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.cheeseAlbedo,
      bumpMap: textures.cheeseBump,
      bumpScale: 0.03,
      roughness: 0.28,
      clearcoat: 0.42,
      clearcoatRoughness: 0.22,
    }),
  );
  const cheeseGeo = trackGeo(new THREE.CylinderGeometry(1.44, 1.46, 0.03, 56));
  // Wavy melted cheese edge so rich crimson tomato sauce peeks out around perimeter
  const chPos = cheeseGeo.attributes.position;
  for (let i = 0; i < chPos.count; i++) {
    const x = chPos.getX(i);
    const y = chPos.getY(i);
    const z = chPos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.3) {
      const a = Math.atan2(z, x);
      const scale = 1 + Math.sin(a * 6) * 0.035 + Math.cos(a * 9) * 0.02;
      chPos.setXYZ(i, x * scale, y, z * scale);
    }
  }
  cheeseGeo.computeVertexNormals();

  const cheeseMesh = new THREE.Mesh(cheeseGeo, cheeseMat);
  cheeseMesh.position.y = 0.262;
  cheeseMesh.receiveShadow = true;
  root.add(cheeseMesh);

  // Sculpted bubbling mozzarella pools for tactile 3D relief
  const poolGeo = trackGeo(new THREE.SphereGeometry(0.24, 16, 12));
  poolGeo.scale(1.2, 0.14, 0.95);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3;
    const dist = i % 2 === 0 ? 0.55 : 0.98;
    const pool = new THREE.Mesh(poolGeo, cheeseMat);
    pool.position.set(Math.cos(a) * dist, 0.274, Math.sin(a) * dist);
    pool.rotation.y = a * 1.4;
    pool.receiveShadow = true;
    root.add(pool);
  }

  // --- 5. All 9 Vegetables + Sausage (Per-Piece Throw & Scatter Arrangements) ---
  const toppings: Record<PizzaToppingId, PizzaToppingHandle> = {
    onions: wrapScatteredGroup(buildOnions(textures, trackGeo, trackMat), 1),
    mushrooms: wrapScatteredGroup(buildMushrooms(textures, trackGeo, trackMat), 2),
    green_peppers: wrapScatteredGroup(buildGreenPeppers(trackGeo, trackMat), 3),
    tomatoes: wrapScatteredGroup(buildTomatoes(textures, trackGeo, trackMat), 4),
    cabbage: wrapScatteredGroup(buildCabbage(textures, trackGeo, trackMat), 5),
    corn: buildCornHandle(trackGeo, trackMat, 6),
    carrots: wrapScatteredGroup(buildCarrots(textures, trackGeo, trackMat), 7),
    cucumbers: wrapScatteredGroup(buildCucumbers(textures, trackGeo, trackMat), 8),
    potatoes: wrapScatteredGroup(buildPotatoes(textures, trackGeo, trackMat), 9),
    sausage: wrapScatteredGroup(buildSausage(textures, trackGeo, trackMat), 10),
  };

  for (const handle of Object.values(toppings)) {
    handle.applyProgress(0, true);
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

function wrapScatteredGroup(group: THREE.Group, groupSeed: number): PizzaToppingHandle {
  const pieces: { obj: THREE.Object3D; spec: ScatterPieceSpec }[] = group.children.map(
    (obj, idx) => ({
      obj,
      spec: createScatterPieceSpec(
        idx,
        groupSeed,
        obj.position.x,
        obj.position.y,
        obj.position.z,
        obj.rotation.x,
        obj.rotation.y,
        obj.rotation.z,
        obj.scale.x,
      ),
    }),
  );

  return {
    group,
    visible: false,
    isEntering: true,
    progress: 0,
    applyProgress(progress: number, isEntering: boolean) {
      if (progress <= 0.001) {
        group.visible = false;
        return;
      }
      group.visible = true;
      for (let i = 0; i < pieces.length; i++) {
        const item = pieces[i];
        const showPiece = evaluateScatterInto(item.spec, progress, isEntering, _scatterPose);
        item.obj.visible = showPiece;
        if (showPiece) {
          item.obj.position.set(_scatterPose.x, _scatterPose.y, _scatterPose.z);
          item.obj.rotation.set(_scatterPose.rotX, _scatterPose.rotY, _scatterPose.rotZ);
          item.obj.scale.set(_scatterPose.scaleX, _scatterPose.scaleY, _scatterPose.scaleZ);
        }
      }
    },
    launchFromOffscreen(localThrowAngle: number) {
      for (let i = 0; i < pieces.length; i++) {
        retargetScatterOrigin(pieces[i].spec, localThrowAngle);
      }
    },
  };
}

// Helper for evenly scattered organic radial rings with deterministic offset per topping
function ringSpots(
  count: number,
  radius: number,
  angleOffset: number,
  radialJitter: number,
): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + angleOffset;
    const r = radius + (i % 2 === 0 ? radialJitter : -radialJitter);
    out.push([Math.cos(a) * r, Math.sin(a) * r, a]);
  }
  return out;
}

// 1. Onions (curved purple/red onion rings)
function buildOnions(
  textures: StudioTextureLibrary,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): THREE.Group {
  const group = new THREE.Group();
  const onionMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.onionRing,
      roughness: 0.25,
      clearcoat: 0.4,
    }),
  );
  const ringGeo = trackGeo(new THREE.TorusGeometry(0.18, 0.028, 10, 24, Math.PI * 1.45));
  ringGeo.rotateX(Math.PI / 2);

  const spots = [
    ...ringSpots(6, 1.02, 0.15, 0.08),
    ...ringSpots(3, 0.44, 0.7, 0.05),
  ];

  for (const [x, z, a] of spots) {
    const mesh = new THREE.Mesh(ringGeo, onionMat);
    mesh.position.set(x, PIZZA_SURFACE_Y + 0.042, z);
    mesh.rotation.y = a * 1.7;
    mesh.castShadow = true;
    group.add(mesh);
  }
  return group;
}

// 2. Mushrooms (classic T-profile sliced cremini mushrooms)
function buildMushrooms(
  textures: StudioTextureLibrary,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): THREE.Group {
  const group = new THREE.Group();
  const mushMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.mushroomSlice,
      roughness: 0.68,
    }),
  );

  const shape = new THREE.Shape();
  shape.moveTo(-0.055, -0.13);
  shape.lineTo(0.055, -0.13);
  shape.lineTo(0.065, -0.02);
  shape.quadraticCurveTo(0.19, -0.04, 0.18, 0.05);
  shape.quadraticCurveTo(0.14, 0.16, 0, 0.17);
  shape.quadraticCurveTo(-0.14, 0.16, -0.18, 0.05);
  shape.quadraticCurveTo(-0.19, -0.04, -0.065, -0.02);
  shape.closePath();

  const sliceGeo = trackGeo(
    new THREE.ExtrudeGeometry(shape, {
      depth: 0.042,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 2,
    }),
  );
  sliceGeo.rotateX(-Math.PI / 2);

  const spots = [
    ...ringSpots(6, 0.88, 0.52, 0.12),
    ...ringSpots(3, 0.34, 1.35, 0.04),
  ];

  for (const [x, z, a] of spots) {
    const mesh = new THREE.Mesh(sliceGeo, mushMat);
    mesh.position.set(x, PIZZA_SURFACE_Y + 0.02, z);
    mesh.rotation.y = a + 0.8;
    mesh.castShadow = true;
    group.add(mesh);
  }
  return group;
}

// 3. Green peppers (wavy 3-lobed bell pepper rings)
function buildGreenPeppers(
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): THREE.Group {
  const group = new THREE.Group();
  const pepperMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x26893e,
      roughness: 0.2,
      clearcoat: 0.72,
      clearcoatRoughness: 0.14,
    }),
  );

  // Lobed bell-pepper cross section curve
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < 24; i++) {
    const t = (i / 24) * Math.PI * 2;
    const rad = 0.18 + Math.cos(t * 3) * 0.036;
    pts.push(new THREE.Vector3(Math.cos(t) * rad, 0, Math.sin(t) * rad));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true);
  const ringGeo = trackGeo(new THREE.TubeGeometry(curve, 32, 0.028, 8, true));

  const spots = [
    ...ringSpots(5, 1.05, 0.92, 0.09),
    ...ringSpots(3, 0.5, 0.22, 0.06),
  ];

  for (const [x, z, a] of spots) {
    const mesh = new THREE.Mesh(ringGeo, pepperMat);
    mesh.position.set(x, PIZZA_SURFACE_Y + 0.048, z);
    mesh.rotation.y = a * 2.1;
    mesh.castShadow = true;
    group.add(mesh);
  }
  return group;
}

// 4. Tomatoes (juicy sliced ripe tomatoes with locules & seeds)
function buildTomatoes(
  textures: StudioTextureLibrary,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): THREE.Group {
  const group = new THREE.Group();
  const faceMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.tomatoSlice,
      roughness: 0.2,
      clearcoat: 0.75,
      clearcoatRoughness: 0.12,
    }),
  );
  const rimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc2221a,
      roughness: 0.35,
    }),
  );
  const sliceGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.045, 24));

  const spots = [
    ...ringSpots(5, 0.78, 1.25, 0.14),
    [0.04, -0.04, 0.5] as [number, number, number],
  ];

  for (const [x, z, a] of spots) {
    const mesh = new THREE.Mesh(sliceGeo, [rimMat, faceMat, faceMat]);
    mesh.position.set(x, PIZZA_SURFACE_Y + 0.028, z);
    mesh.rotation.y = a;
    mesh.castShadow = true;
    group.add(mesh);
  }
  return group;
}

// 5. Cabbage (crisp curled pale-green ribbons)
function buildCabbage(
  textures: StudioTextureLibrary,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): THREE.Group {
  const group = new THREE.Group();
  const cabMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.cabbageLeaf,
      roughness: 0.52,
      side: THREE.DoubleSide,
    }),
  );

  // Wavy crinkled cabbage ribbon
  const ribbonGeo = trackGeo(new THREE.PlaneGeometry(0.32, 0.11, 8, 2));
  const rPos = ribbonGeo.attributes.position;
  for (let i = 0; i < rPos.count; i++) {
    const x = rPos.getX(i);
    const y = rPos.getY(i);
    const z = Math.sin(x * 16) * 0.032 + Math.cos(y * 18) * 0.018;
    rPos.setZ(i, z);
  }
  ribbonGeo.computeVertexNormals();
  ribbonGeo.rotateX(-Math.PI / 2);

  const spots = [
    ...ringSpots(8, 1.12, 0.33, 0.1),
    ...ringSpots(5, 0.62, 1.1, 0.08),
  ];

  for (const [x, z, a] of spots) {
    const mesh = new THREE.Mesh(ribbonGeo, cabMat);
    mesh.position.set(x, PIZZA_SURFACE_Y + 0.052, z);
    mesh.rotation.set(0.08, a * 2.3, 0.06);
    mesh.castShadow = true;
    group.add(mesh);
  }
  return group;
}

// 6. Corn (buttered golden sweet corn kernels — per-kernel scattered InstancedMesh!)
function buildCornHandle(
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  groupSeed: number,
): PizzaToppingHandle {
  const group = new THREE.Group();
  const kernelGeo = trackGeo(new THREE.SphereGeometry(0.052, 10, 8));
  kernelGeo.scale(1.0, 0.72, 1.28);
  const kernelMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf7c92a,
      roughness: 0.24,
      clearcoat: 0.55,
      clearcoatRoughness: 0.16,
    }),
  );

  const count = 42;
  const inst = new THREE.InstancedMesh(kernelGeo, kernelMat, count);
  inst.castShadow = true;
  inst.frustumCulled = false;

  const specs: ScatterPieceSpec[] = [];
  const tint = new THREE.Color();
  for (let i = 0; i < count; i++) {
    // Golden-angle phyllotaxis scatter so corn distributes naturally across the pie
    const angle = i * 2.3999632;
    const rad = 0.2 + Math.sqrt((i + 0.5) / count) * 1.16;
    const tx = Math.cos(angle) * rad;
    const ty = PIZZA_SURFACE_Y + 0.036;
    const tz = Math.sin(angle) * rad;
    const rx = 0.12 * Math.sin(i);
    const ry = angle * 1.4;
    const rz = 0.1 * Math.cos(i);
    const s = 0.88 + (i % 4) * 0.08;

    specs.push(createScatterPieceSpec(i, groupSeed, tx, ty, tz, rx, ry, rz, s));

    _instanceDummy.position.set(tx, ty, tz);
    _instanceDummy.rotation.set(rx, ry, rz);
    _instanceDummy.scale.setScalar(s);
    _instanceDummy.updateMatrix();
    inst.setMatrixAt(i, _instanceDummy.matrix);

    tint.setHSL(0.12 + ((i % 5) - 2) * 0.008, 0.92, 0.56 + ((i % 3) - 1) * 0.04);
    inst.setColorAt(i, tint);
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.computeBoundingSphere();

  group.add(inst);

  return {
    group,
    visible: false,
    isEntering: true,
    progress: 0,
    applyProgress(progress: number, isEntering: boolean) {
      if (progress <= 0.001) {
        group.visible = false;
        return;
      }
      group.visible = true;
      for (let i = 0; i < specs.length; i++) {
        const showKernel = evaluateScatterInto(specs[i], progress, isEntering, _scatterPose);
        if (showKernel) {
          _instanceDummy.position.set(_scatterPose.x, _scatterPose.y, _scatterPose.z);
          _instanceDummy.rotation.set(_scatterPose.rotX, _scatterPose.rotY, _scatterPose.rotZ);
          _instanceDummy.scale.set(_scatterPose.scaleX, _scatterPose.scaleY, _scatterPose.scaleZ);
        } else {
          _instanceDummy.position.set(0, -10, 0);
          _instanceDummy.scale.setScalar(0);
        }
        _instanceDummy.updateMatrix();
        inst.setMatrixAt(i, _instanceDummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    },
    launchFromOffscreen(localThrowAngle: number) {
      for (let i = 0; i < specs.length; i++) {
        retargetScatterOrigin(specs[i], localThrowAngle);
      }
    },
  };
}

// 7. Carrots (bright orange concentric carrot medallions)
function buildCarrots(
  textures: StudioTextureLibrary,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): THREE.Group {
  const group = new THREE.Group();
  const faceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.carrotSlice,
      roughness: 0.42,
    }),
  );
  const rimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd65b12,
      roughness: 0.52,
    }),
  );
  const coinGeo = trackGeo(new THREE.CylinderGeometry(0.145, 0.145, 0.042, 20));

  const spots = [
    ...ringSpots(7, 0.96, 1.55, 0.13),
    ...ringSpots(4, 0.44, 2.05, 0.06),
  ];

  for (const [x, z, a] of spots) {
    const mesh = new THREE.Mesh(coinGeo, [rimMat, faceMat, faceMat]);
    mesh.position.set(x, PIZZA_SURFACE_Y + 0.032, z);
    mesh.rotation.y = a;
    mesh.castShadow = true;
    group.add(mesh);
  }
  return group;
}

// 8. Cucumbers (thin crisp pale-green medallions with dark forest skin)
function buildCucumbers(
  textures: StudioTextureLibrary,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): THREE.Group {
  const group = new THREE.Group();
  const faceMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.cucumberSlice,
      roughness: 0.26,
      clearcoat: 0.48,
    }),
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x26622b,
      roughness: 0.42,
    }),
  );
  const sliceGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.038, 22));

  const spots = [
    ...ringSpots(6, 1.14, 0.72, 0.07),
    ...ringSpots(3, 0.56, 2.45, 0.05),
  ];

  for (const [x, z, a] of spots) {
    const mesh = new THREE.Mesh(sliceGeo, [skinMat, faceMat, faceMat]);
    mesh.position.set(x, PIZZA_SURFACE_Y + 0.026, z);
    mesh.rotation.y = a;
    mesh.castShadow = true;
    group.add(mesh);
  }
  return group;
}

// 9. Potatoes (rustic skin-on roasted golden potato half-moons)
function buildPotatoes(
  textures: StudioTextureLibrary,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): THREE.Group {
  const group = new THREE.Group();
  const potMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.potatoSlice,
      roughness: 0.78,
    }),
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9b6d38,
      roughness: 0.88,
    }),
  );

  const halfGeo = trackGeo(new THREE.CylinderGeometry(0.21, 0.22, 0.046, 20, 1, false, 0, Math.PI));
  const cutGeo = trackGeo(new THREE.PlaneGeometry(0.43, 0.046));

  const spots = [
    ...ringSpots(6, 0.84, 2.0, 0.12),
    ...ringSpots(2, 0.3, 0.9, 0.03),
  ];

  for (const [x, z, a] of spots) {
    const unit = new THREE.Group();
    const wedge = new THREE.Mesh(halfGeo, [skinMat, potMat, potMat]);
    wedge.castShadow = true;
    unit.add(wedge);

    const cut = new THREE.Mesh(cutGeo, potMat);
    cut.rotation.y = Math.PI;
    unit.add(cut);

    unit.position.set(x, PIZZA_SURFACE_Y + 0.025, z);
    unit.rotation.y = a + 0.5;
    group.add(unit);
  }
  return group;
}

// 10. Sausage (Non-vegetable optional — angled savory Italian sausage coins)
function buildSausage(
  textures: StudioTextureLibrary,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): THREE.Group {
  const group = new THREE.Group();
  const faceMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.sausageSlice,
      roughness: 0.32,
      clearcoat: 0.45,
      clearcoatRoughness: 0.25,
    }),
  );
  const casingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x6f2a1c,
      roughness: 0.42,
    }),
  );

  const coinGeo = trackGeo(new THREE.CylinderGeometry(0.185, 0.19, 0.075, 22));
  coinGeo.scale(1.18, 1.0, 0.88);

  const spots = [
    ...ringSpots(7, 1.04, 2.3, 0.1),
    ...ringSpots(4, 0.48, 1.75, 0.07),
  ];

  for (const [x, z, a] of spots) {
    const mesh = new THREE.Mesh(coinGeo, [casingMat, faceMat, faceMat]);
    mesh.position.set(x, PIZZA_SURFACE_Y + 0.044, z);
    mesh.rotation.y = a + 0.4;
    mesh.castShadow = true;
    group.add(mesh);
  }
  return group;
}
