import * as THREE from 'three';
import { MAX_PIZZA_TOPPINGS, type PizzaToppingId } from '../orderRules';
import type { StudioTextureLibrary } from './textures';
import {
  createEmptyScatterPose,
  createScatterPieceSpec,
  evaluateScatterInto,
  retargetScatterOrigin,
  type ScatterPieceSpec,
} from './scatterMath';

export interface FermatSpot {
  x: number;
  z: number;
  angle: number;
}

export interface PizzaSlotHandle {
  slotIndex: number;
  toppingId: PizzaToppingId | null;
  spots: readonly [FermatSpot, FermatSpot, FermatSpot, FermatSpot];
  visible: boolean;
  isEntering: boolean;
  progress: number;
  launchFromOffscreen: (localThrowAngle: number) => void;
}

export interface BakedToppingSample {
  x: number;
  y: number;
  z: number;
  radius: number;
  halfHeight: number;
}

export interface PizzaRig {
  root: THREE.Group;
  cheeseMesh: THREE.Mesh;
  slots: PizzaSlotHandle[];
  setSlotTopping: (slotIndex: number, toppingId: PizzaToppingId | null) => void;
  setBaked: (baked: boolean) => void;
  drapeBakedCheese: (samples: readonly BakedToppingSample[]) => void;
  beginInstanceFrame: () => void;
  pushInstanceQuat: (
    toppingId: PizzaToppingId,
    x: number,
    y: number,
    z: number,
    qx: number,
    qy: number,
    qz: number,
    qw: number,
    scale: number,
  ) => void;
  emitKinematicSlot: (
    slotIndex: number,
    progress: number,
    isEntering: boolean,
    liftY?: number,
  ) => void;
  commitInstanceFrame: () => void;
  dispose: () => void;
}

// Pre-allocated scratch helpers (zero GC allocations during animation frames)
const _scatterPose = createEmptyScatterPose();
const _instanceDummy = new THREE.Object3D();

const PIZZA_SURFACE_Y = 0.275;
const GOLDEN_ANGLE = 2.399963229728653;
export const SPOTS_PER_PIZZA_SLOT = 4;
export const CORN_KERNELS_PER_SPOT = 3; // 4 spots × 3 kernels = 12 rolling kernels per corn portion
const TOTAL_FERMAT_SPOTS = MAX_PIZZA_TOPPINGS * SPOTS_PER_PIZZA_SLOT; // 80 spots across the pie

const ALL_PIZZA_TOPPING_IDS: readonly PizzaToppingId[] = [
  'onions',
  'mushrooms',
  'green_peppers',
  'tomatoes',
  'cabbage',
  'corn',
  'carrots',
  'cucumbers',
  'potatoes',
  'sausage',
];

// 80-spot Golden-Angle Fermat Spiral across the melted mozzarella disc (r = 0.16..1.25).
// Each of the 20 slots claims 4 evenly spread spots (center, inner-mid, outer-mid, outer-rim).
const FERMAT_SPOTS: readonly FermatSpot[] = Array.from({ length: TOTAL_FERMAT_SPOTS }, (_, k) => {
  const angle = k * GOLDEN_ANGLE + 0.42;
  const r = 0.14 + Math.sqrt((k + 0.5) / TOTAL_FERMAT_SPOTS) * 1.11;
  return {
    x: Math.cos(angle) * r,
    z: Math.sin(angle) * r,
    angle,
  };
});

function getSpotsForSlot(
  slotIndex: number,
): [FermatSpot, FermatSpot, FermatSpot, FermatSpot] {
  return [
    FERMAT_SPOTS[slotIndex],
    FERMAT_SPOTS[slotIndex + MAX_PIZZA_TOPPINGS],
    FERMAT_SPOTS[slotIndex + MAX_PIZZA_TOPPINGS * 2],
    FERMAT_SPOTS[slotIndex + MAX_PIZZA_TOPPINGS * 3],
  ];
}

function getKinematicYOffset(toppingId: PizzaToppingId): number {
  switch (toppingId) {
    case 'onions':
      return 0.042;
    case 'mushrooms':
      return 0.032;
    case 'green_peppers':
      return 0.046;
    case 'tomatoes':
      return 0.028;
    case 'cabbage':
      return 0.048;
    case 'corn':
      return 0.038;
    case 'carrots':
      return 0.032;
    case 'cucumbers':
      return 0.026;
    case 'potatoes':
      return 0.03;
    case 'sausage':
    default:
      return 0.044;
  }
}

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

  // --- 3. Base Layer: Rich Crushed Tomato Sauce (top surface sits flush at PIZZA_SURFACE_Y = 0.275) ---
  const sauceMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.sauceAlbedo,
      bumpMap: textures.sauceBump,
      bumpScale: 0.028,
      roughness: 0.3,
      clearcoat: 0.42,
      clearcoatRoughness: 0.24,
    }),
  );
  const sauceGeo = trackGeo(new THREE.CylinderGeometry(1.54, 1.56, 0.032, 56));
  const sauceMesh = new THREE.Mesh(sauceGeo, sauceMat);
  sauceMesh.position.y = 0.258;
  sauceMesh.receiveShadow = true;
  root.add(sauceMesh);

  // --- 4. Oven-Baked Melted Golden-Brown Cheese Layer (hidden while building, draped OVER toppings after Submit!) ---
  const bakedCheeseGroup = new THREE.Group();
  bakedCheeseGroup.visible = false;
  root.add(bakedCheeseGroup);

  const {
    geometry: drapedCheeseGeo,
    baseXZ: drapedBaseXZ,
  } = createPolarCheeseBlanketGeometry(1.48, 20, 52);
  trackGeo(drapedCheeseGeo);

  const bakedCheeseMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.bakedCheeseAlbedo,
      alphaMap: textures.bakedCheeseAlpha,
      bumpMap: textures.cheeseBump,
      bumpScale: 0.038,
      roughness: 0.24,
      metalness: 0.0,
      clearcoat: 0.72,
      clearcoatRoughness: 0.14,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const drapedCheeseMesh = new THREE.Mesh(drapedCheeseGeo, bakedCheeseMat);
  drapedCheeseMesh.renderOrder = 4;
  drapedCheeseMesh.receiveShadow = true;
  bakedCheeseGroup.add(drapedCheeseMesh);

  // 16 Glossy Golden-Brown Broiled Cheese Bubbles catching brick-oven highlights
  const bubbleGeo = trackGeo(new THREE.SphereGeometry(0.145, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58));
  bubbleGeo.scale(1.22, 0.28, 0.96);
  const bubbleMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf4c56a,
      map: textures.bakedCheeseAlbedo,
      bumpMap: textures.cheeseBump,
      bumpScale: 0.025,
      roughness: 0.22,
      clearcoat: 0.8,
      clearcoatRoughness: 0.12,
      transparent: true,
      opacity: 0.84,
      depthWrite: false,
    }),
  );
  const bubbleCount = 16;
  const bubbleInst = new THREE.InstancedMesh(bubbleGeo, bubbleMat, bubbleCount);
  bubbleInst.renderOrder = 5;
  const bubbleAnchors: [number, number, number][] = Array.from({ length: bubbleCount }, (_, i) => {
    const a = i * GOLDEN_ANGLE + 0.85;
    const r = 0.22 + Math.sqrt((i + 0.5) / bubbleCount) * 1.02;
    return [Math.cos(a) * r, Math.sin(a) * r, a];
  });
  bakedCheeseGroup.add(bubbleInst);

  const evaluateDrapeHeight = (
    vx: number,
    vz: number,
    samples: readonly BakedToppingSample[],
  ): number => {
    const vr = Math.hypot(vx, vz);
    // Gentle organic melted cheese wave in the crimson sauce valleys
    let y =
      PIZZA_SURFACE_Y +
      0.012 +
      Math.sin(vx * 5.4 + 0.4) * Math.cos(vz * 5.4 - 0.3) * 0.006;

    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      const dx = vx - s.x;
      const dz = vz - s.z;
      const maxReach = s.radius * 1.55;
      const dSq = dx * dx + dz * dz;
      if (dSq >= maxReach * maxReach) continue;

      const d = Math.sqrt(dSq);
      const norm = d / Math.max(0.05, s.radius);
      // Drape smoothly UP over the topping's shoulders/edges so cheese visibly blankets and bridges pieces,
      // while dipping subtly at the exact crown so vibrant topping faces poke cleanly through the melted cheese!
      let drapeH: number;
      if (norm < 0.6) {
        // Slight dimple right at crown so red tomato / green pepper / sausage / mushroom center stays unmistakable
        const crownFactor = 1 - (0.6 - norm) * 0.45;
        drapeH = s.y + s.halfHeight * crownFactor - 0.006;
      } else {
        const edgeT = (norm - 0.6) / 0.95; // 0 at shoulder -> 1 at outer melt skirt
        const skirt = Math.cos(Math.min(1, edgeT) * Math.PI * 0.5);
        const shoulderPeak = s.y + s.halfHeight * 1.02 + 0.014;
        drapeH = THREE.MathUtils.lerp(PIZZA_SURFACE_Y + 0.012, shoulderPeak, skirt * skirt);
      }
      if (drapeH > y) y = drapeH;
    }

    // Tuck smoothly inside the raised cornicione crust perimeter
    if (vr > 1.28) {
      const edgeFade = Math.min(1, (vr - 1.28) / 0.2);
      y = THREE.MathUtils.lerp(y, PIZZA_SURFACE_Y + 0.008, edgeFade);
    }
    return y;
  };

  const drapeBakedCheese = (samples: readonly BakedToppingSample[]) => {
    const pos = drapedCheeseGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = drapedBaseXZ[i * 2];
      const vz = drapedBaseXZ[i * 2 + 1];
      pos.setY(i, evaluateDrapeHeight(vx, vz, samples));
    }
    pos.needsUpdate = true;
    drapedCheeseGeo.computeVertexNormals();

    // Seat the 16 golden broiled mozzarella bubble domes right atop the draped blanket
    for (let i = 0; i < bubbleAnchors.length; i++) {
      const [bx, bz, ba] = bubbleAnchors[i];
      const by = evaluateDrapeHeight(bx, bz, samples) - 0.006;
      const sc = 0.72 + (i % 4) * 0.16;
      _instanceDummy.position.set(bx, by, bz);
      _instanceDummy.rotation.set(0, ba * 1.7, 0);
      _instanceDummy.scale.setScalar(sc);
      _instanceDummy.updateMatrix();
      bubbleInst.setMatrixAt(i, _instanceDummy.matrix);
    }
    bubbleInst.instanceMatrix.needsUpdate = true;
  };

  // Initialize default drape (even with 0 toppings, looks cleanly rippled)
  drapeBakedCheese([]);

  const setBaked = (baked: boolean) => {
    bakedCheeseGroup.visible = baked;
    // Unbaked pale stretched dough while building -> warm golden toasted wood-fired crust when baked!
    if (baked) {
      crustMat.color.setHex(0xe8c28a);
      crustMat.roughness = 0.76;
    } else {
      crustMat.color.setHex(0xfff4e2);
      crustMat.roughness = 0.88;
    }
  };
  setBaked(false);

  // --- 5. InstancedMesh Pool per Topping Type (MAX 10 draw calls for ALL 20 toppings / 80-240 pieces!) ---
  const pools = createToppingInstancePools(textures, trackGeo, trackMat);
  const cursors: Record<PizzaToppingId, number> = {
    onions: 0,
    mushrooms: 0,
    green_peppers: 0,
    tomatoes: 0,
    cabbage: 0,
    corn: 0,
    carrots: 0,
    cucumbers: 0,
    potatoes: 0,
    sausage: 0,
  };

  for (const id of ALL_PIZZA_TOPPING_IDS) {
    const inst = pools[id].mesh;
    inst.count = 0;
    inst.visible = false;
    inst.castShadow = true;
    inst.frustumCulled = false;
    root.add(inst);
  }

  // --- 6. Build 20 Dynamic Non-Overlapping Fermat Spiral Slots (with lightweight kinematic fallback specs) ---
  interface InternalSlot extends PizzaSlotHandle {
    specs: ScatterPieceSpec[];
  }

  const slots: InternalSlot[] = [];
  for (let i = 0; i < MAX_PIZZA_TOPPINGS; i++) {
    const slot: InternalSlot = {
      slotIndex: i,
      toppingId: null,
      spots: getSpotsForSlot(i),
      visible: false,
      isEntering: true,
      progress: 0,
      specs: [],
      launchFromOffscreen(localThrowAngle: number) {
        for (let k = 0; k < slot.specs.length; k++) {
          retargetScatterOrigin(slot.specs[k], localThrowAngle);
        }
      },
    };
    slots.push(slot);
  }

  const setSlotTopping = (slotIndex: number, toppingId: PizzaToppingId | null) => {
    const slot = slots[slotIndex];
    if (!slot || slot.toppingId === toppingId) return;
    slot.toppingId = toppingId;

    if (!toppingId) {
      slot.specs = [];
      return;
    }

    const seed = slotIndex * 31 + 7;
    const yOffset = getKinematicYOffset(toppingId);
    const nextSpecs: ScatterPieceSpec[] = [];

    if (toppingId === 'corn') {
      let idx = 0;
      for (let sIdx = 0; sIdx < slot.spots.length; sIdx++) {
        const spot = slot.spots[sIdx];
        for (let k = 0; k < CORN_KERNELS_PER_SPOT; k++) {
          const ka = (k / CORN_KERNELS_PER_SPOT) * Math.PI * 2 + spot.angle;
          const kr = k === 0 ? 0.02 : 0.092;
          const tx = spot.x + Math.cos(ka) * kr;
          const tz = spot.z + Math.sin(ka) * kr;
          const rx = 0.12 * Math.sin(idx + slotIndex);
          const ry = ka * 1.4;
          const rz = 0.1 * Math.cos(idx + slotIndex);
          const sc = 0.92 + (idx % 3) * 0.08;
          nextSpecs.push(
            createScatterPieceSpec(idx, seed, tx, PIZZA_SURFACE_Y + yOffset, tz, rx, ry, rz, sc),
          );
          idx++;
        }
      }
    } else {
      for (let pIdx = 0; pIdx < slot.spots.length; pIdx++) {
        const spot = slot.spots[pIdx];
        const rotX = toppingId === 'cabbage' ? 0.08 : 0;
        const rotY = spot.angle * 1.7 + pIdx * 0.9;
        const rotZ = toppingId === 'cabbage' ? 0.06 : 0;
        nextSpecs.push(
          createScatterPieceSpec(
            pIdx,
            seed,
            spot.x,
            PIZZA_SURFACE_Y + yOffset,
            spot.z,
            rotX,
            rotY,
            rotZ,
            1.0,
          ),
        );
      }
    }
    slot.specs = nextSpecs;
  };

  const beginInstanceFrame = () => {
    for (const id of ALL_PIZZA_TOPPING_IDS) {
      cursors[id] = 0;
    }
  };

  const pushInstanceQuat = (
    toppingId: PizzaToppingId,
    x: number,
    y: number,
    z: number,
    qx: number,
    qy: number,
    qz: number,
    qw: number,
    scale: number,
  ) => {
    const pool = pools[toppingId];
    const idx = cursors[toppingId];
    if (idx >= pool.capacity) return;
    cursors[toppingId] = idx + 1;

    _instanceDummy.position.set(x, y, z);
    _instanceDummy.quaternion.set(qx, qy, qz, qw);
    _instanceDummy.scale.setScalar(scale);
    _instanceDummy.updateMatrix();
    pool.mesh.setMatrixAt(idx, _instanceDummy.matrix);
  };

  const emitKinematicSlot = (
    slotIndex: number,
    progress: number,
    isEntering: boolean,
    liftY = 0,
  ) => {
    const slot = slots[slotIndex];
    if (!slot || !slot.toppingId || progress <= 0.001) return;
    const pool = pools[slot.toppingId];

    for (let i = 0; i < slot.specs.length; i++) {
      const show = evaluateScatterInto(slot.specs[i], progress, isEntering, _scatterPose);
      if (!show) continue;
      const idx = cursors[slot.toppingId];
      if (idx >= pool.capacity) break;
      cursors[slot.toppingId] = idx + 1;

      _instanceDummy.position.set(_scatterPose.x, _scatterPose.y + liftY, _scatterPose.z);
      _instanceDummy.rotation.set(_scatterPose.rotX, _scatterPose.rotY, _scatterPose.rotZ);
      _instanceDummy.scale.set(_scatterPose.scaleX, _scatterPose.scaleY, _scatterPose.scaleZ);
      _instanceDummy.updateMatrix();
      pool.mesh.setMatrixAt(idx, _instanceDummy.matrix);
    }
  };

  const commitInstanceFrame = () => {
    for (const id of ALL_PIZZA_TOPPING_IDS) {
      const count = cursors[id];
      const mesh = pools[id].mesh;
      mesh.count = count;
      mesh.visible = count > 0;
      if (count > 0) {
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  };

  return {
    root,
    cheeseMesh: sauceMesh,
    slots,
    setSlotTopping,
    setBaked,
    drapeBakedCheese,
    beginInstanceFrame,
    pushInstanceQuat,
    emitKinematicSlot,
    commitInstanceFrame,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}

/**
 * Builds a clean concentric polar grid disc in the XZ plane for smooth 3D cheese draping
 * over settled pizza toppings (with UV [0..1] mapped cleanly across the circular pie).
 */
function createPolarCheeseBlanketGeometry(
  radius: number,
  rings: number,
  segments: number,
): { geometry: THREE.BufferGeometry; baseXZ: Float32Array } {
  const vertexCount = 1 + rings * segments;
  const positions = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const baseXZ = new Float32Array(vertexCount * 2);
  const indices: number[] = [];

  // Center vertex (index 0)
  positions[0] = 0;
  positions[1] = PIZZA_SURFACE_Y + 0.012;
  positions[2] = 0;
  uvs[0] = 0.5;
  uvs[1] = 0.5;
  baseXZ[0] = 0;
  baseXZ[1] = 0;

  let vIdx = 1;
  for (let r = 1; r <= rings; r++) {
    const frac = r / rings;
    const rad = frac * radius;
    for (let s = 0; s < segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      positions[vIdx * 3] = x;
      positions[vIdx * 3 + 1] = PIZZA_SURFACE_Y + 0.012;
      positions[vIdx * 3 + 2] = z;
      uvs[vIdx * 2] = x / (radius * 2) + 0.5;
      uvs[vIdx * 2 + 1] = z / (radius * 2) + 0.5;
      baseXZ[vIdx * 2] = x;
      baseXZ[vIdx * 2 + 1] = z;
      vIdx++;
    }
  }

  // Center fan triangles (CCW when viewed from +Y -> normal points +Y)
  for (let s = 0; s < segments; s++) {
    const nextS = (s + 1) % segments;
    indices.push(0, 1 + nextS, 1 + s);
  }

  // Concentric quad rings
  for (let r = 1; r < rings; r++) {
    const innerStart = 1 + (r - 1) * segments;
    const outerStart = 1 + r * segments;
    for (let s = 0; s < segments; s++) {
      const nextS = (s + 1) % segments;
      const i0 = innerStart + s;
      const i1 = innerStart + nextS;
      const o0 = outerStart + s;
      const o1 = outerStart + nextS;
      indices.push(i0, o1, o0);
      indices.push(i0, i1, o1);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return { geometry, baseXZ };
}

interface ToppingPoolEntry {
  mesh: THREE.InstancedMesh;
  capacity: number;
}

function createToppingInstancePools(
  textures: StudioTextureLibrary,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): Record<PizzaToppingId, ToppingPoolEntry> {
  const regularCap = MAX_PIZZA_TOPPINGS * SPOTS_PER_PIZZA_SLOT; // 80 instances
  const cornCap = MAX_PIZZA_TOPPINGS * SPOTS_PER_PIZZA_SLOT * CORN_KERNELS_PER_SPOT; // 240 instances

  // 1. Onions
  const onionMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.onionRing,
      roughness: 0.25,
      clearcoat: 0.4,
    }),
  );
  const onionGeo = trackGeo(new THREE.TorusGeometry(0.155, 0.025, 10, 22, Math.PI * 1.48));
  onionGeo.rotateX(Math.PI / 2);

  // 2. Mushrooms (centered to match Rapier rigid body origin)
  const mushMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.mushroomSlice,
      roughness: 0.68,
    }),
  );
  const mushShape = new THREE.Shape();
  mushShape.moveTo(-0.052, -0.125);
  mushShape.lineTo(0.052, -0.125);
  mushShape.lineTo(0.062, -0.02);
  mushShape.quadraticCurveTo(0.175, -0.04, 0.165, 0.048);
  mushShape.quadraticCurveTo(0.13, 0.152, 0, 0.162);
  mushShape.quadraticCurveTo(-0.13, 0.152, -0.165, 0.048);
  mushShape.quadraticCurveTo(-0.175, -0.04, -0.062, -0.02);
  mushShape.closePath();
  const mushGeo = trackGeo(
    new THREE.ExtrudeGeometry(mushShape, {
      depth: 0.042,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 2,
    }),
  );
  mushGeo.center();
  mushGeo.rotateX(-Math.PI / 2);

  // 3. Green peppers
  const pepperMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x26893e,
      roughness: 0.2,
      clearcoat: 0.72,
      clearcoatRoughness: 0.14,
    }),
  );
  const pepperPts: THREE.Vector3[] = [];
  for (let i = 0; i < 24; i++) {
    const t = (i / 24) * Math.PI * 2;
    const rad = 0.155 + Math.cos(t * 3) * 0.032;
    pepperPts.push(new THREE.Vector3(Math.cos(t) * rad, 0, Math.sin(t) * rad));
  }
  const pepperGeo = trackGeo(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pepperPts, true), 28, 0.025, 8, true),
  );

  // 4. Tomatoes
  const tomatoFaceMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.tomatoSlice,
      roughness: 0.2,
      clearcoat: 0.75,
      clearcoatRoughness: 0.12,
    }),
  );
  const tomatoRimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc2221a,
      roughness: 0.35,
    }),
  );
  const tomatoGeo = trackGeo(new THREE.CylinderGeometry(0.185, 0.185, 0.044, 22));

  // 5. Cabbage
  const cabMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.cabbageLeaf,
      roughness: 0.52,
      side: THREE.DoubleSide,
    }),
  );
  const cabGeo = trackGeo(new THREE.PlaneGeometry(0.28, 0.105, 8, 2));
  const rPos = cabGeo.attributes.position;
  for (let i = 0; i < rPos.count; i++) {
    const x = rPos.getX(i);
    const y = rPos.getY(i);
    rPos.setZ(i, Math.sin(x * 16) * 0.03 + Math.cos(y * 18) * 0.016);
  }
  cabGeo.computeVertexNormals();
  cabGeo.rotateX(-Math.PI / 2);

  // 6. Corn (plump buttered golden kernels with pre-baked warm HSL tint variation)
  const cornGeo = trackGeo(new THREE.SphereGeometry(0.052, 10, 8));
  cornGeo.scale(1.0, 0.74, 1.28);
  const cornMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf7c92a,
      roughness: 0.24,
      clearcoat: 0.55,
      clearcoatRoughness: 0.16,
    }),
  );
  const cornMesh = new THREE.InstancedMesh(cornGeo, cornMat, cornCap);
  const tint = new THREE.Color();
  for (let i = 0; i < cornCap; i++) {
    tint.setHSL(0.12 + ((i % 5) - 2) * 0.008, 0.92, 0.56 + ((i % 3) - 1) * 0.04);
    cornMesh.setColorAt(i, tint);
  }
  if (cornMesh.instanceColor) cornMesh.instanceColor.needsUpdate = true;

  // 7. Carrots
  const carrotFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.carrotSlice,
      roughness: 0.42,
    }),
  );
  const carrotRimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd65b12,
      roughness: 0.52,
    }),
  );
  const carrotGeo = trackGeo(new THREE.CylinderGeometry(0.135, 0.135, 0.042, 20));

  // 8. Cucumbers
  const cucFaceMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.cucumberSlice,
      roughness: 0.26,
      clearcoat: 0.48,
    }),
  );
  const cucSkinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x26622b,
      roughness: 0.42,
    }),
  );
  const cucGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.038, 22));

  // 9. Potatoes (centered half-moon wedge)
  const potMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.potatoSlice,
      roughness: 0.78,
    }),
  );
  const potSkinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9b6d38,
      roughness: 0.88,
    }),
  );
  const potShape = new THREE.Shape();
  potShape.absarc(0, 0, 0.185, 0, Math.PI, false);
  potShape.closePath();
  const potGeo = trackGeo(
    new THREE.ExtrudeGeometry(potShape, {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
    }),
  );
  potGeo.center();
  potGeo.rotateX(-Math.PI / 2);

  // 10. Sausage
  const sausageFaceMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.sausageSlice,
      roughness: 0.32,
      clearcoat: 0.45,
      clearcoatRoughness: 0.25,
    }),
  );
  const sausageCasingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x6f2a1c,
      roughness: 0.42,
    }),
  );
  const sausageGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.165, 0.068, 22));
  sausageGeo.scale(1.15, 1.0, 0.88);

  return {
    onions: {
      mesh: new THREE.InstancedMesh(onionGeo, onionMat, regularCap),
      capacity: regularCap,
    },
    mushrooms: {
      mesh: new THREE.InstancedMesh(mushGeo, mushMat, regularCap),
      capacity: regularCap,
    },
    green_peppers: {
      mesh: new THREE.InstancedMesh(pepperGeo, pepperMat, regularCap),
      capacity: regularCap,
    },
    tomatoes: {
      mesh: new THREE.InstancedMesh(tomatoGeo, [tomatoRimMat, tomatoFaceMat, tomatoFaceMat], regularCap),
      capacity: regularCap,
    },
    cabbage: {
      mesh: new THREE.InstancedMesh(cabGeo, cabMat, regularCap),
      capacity: regularCap,
    },
    corn: {
      mesh: cornMesh,
      capacity: cornCap,
    },
    carrots: {
      mesh: new THREE.InstancedMesh(carrotGeo, [carrotRimMat, carrotFaceMat, carrotFaceMat], regularCap),
      capacity: regularCap,
    },
    cucumbers: {
      mesh: new THREE.InstancedMesh(cucGeo, [cucSkinMat, cucFaceMat, cucFaceMat], regularCap),
      capacity: regularCap,
    },
    potatoes: {
      mesh: new THREE.InstancedMesh(potGeo, [potMat, potSkinMat], regularCap),
      capacity: regularCap,
    },
    sausage: {
      mesh: new THREE.InstancedMesh(sausageGeo, [sausageCasingMat, sausageFaceMat, sausageFaceMat], regularCap),
      capacity: regularCap,
    },
  };
}
