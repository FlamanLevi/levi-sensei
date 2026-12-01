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
  group: THREE.Group;
  spots: readonly [FermatSpot, FermatSpot, FermatSpot];
  visible: boolean;
  isEntering: boolean;
  progress: number;
  applyProgress: (progress: number, isEntering: boolean) => void;
  launchFromOffscreen: (localThrowAngle: number) => void;
}

export interface PizzaRig {
  root: THREE.Group;
  cheeseMesh: THREE.Mesh;
  slots: PizzaSlotHandle[];
  setSlotTopping: (slotIndex: number, toppingId: PizzaToppingId | null) => void;
  dispose: () => void;
}

// Pre-allocated scratch helpers (zero GC allocations during animation frames)
const _scatterPose = createEmptyScatterPose();
const _instanceDummy = new THREE.Object3D();

const PIZZA_SURFACE_Y = 0.275;
const GOLDEN_ANGLE = 2.399963229728653;
const SPOTS_PER_SLOT = 3;
const TOTAL_FERMAT_SPOTS = MAX_PIZZA_TOPPINGS * SPOTS_PER_SLOT; // 30 non-overlapping spots

// 30-spot Golden-Angle Fermat Spiral across the melted mozzarella disc (r = 0.31..1.23).
// Minimum neighbor distance is ~0.41 units -> strictly larger than every topping piece (0.27..0.36),
// guaranteeing zero clipping/phasing even when a student orders 10 of the exact same topping!
const FERMAT_SPOTS: readonly FermatSpot[] = Array.from({ length: TOTAL_FERMAT_SPOTS }, (_, k) => {
  const angle = k * GOLDEN_ANGLE + 0.42;
  const r = 0.17 + Math.sqrt((k + 0.5) / TOTAL_FERMAT_SPOTS) * 1.07;
  return {
    x: Math.cos(angle) * r,
    z: Math.sin(angle) * r,
    angle,
  };
});

function getSpotsForSlot(slotIndex: number): [FermatSpot, FermatSpot, FermatSpot] {
  // Each slot s owns 1 inner (s), 1 mid (s+10), and 1 outer (s+20) spot for natural full-pie spread!
  return [
    FERMAT_SPOTS[slotIndex],
    FERMAT_SPOTS[slotIndex + MAX_PIZZA_TOPPINGS],
    FERMAT_SPOTS[slotIndex + MAX_PIZZA_TOPPINGS * 2],
  ];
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

  // --- 4. Default Base Layer 2: Melted Mozzarella Cheese Blanket + Instanced Melted Pools ---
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

  const poolGeo = trackGeo(new THREE.SphereGeometry(0.24, 16, 12));
  poolGeo.scale(1.2, 0.14, 0.95);
  const poolInst = new THREE.InstancedMesh(poolGeo, cheeseMat, 9);
  poolInst.receiveShadow = true;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3;
    const dist = i % 2 === 0 ? 0.55 : 0.98;
    _instanceDummy.position.set(Math.cos(a) * dist, 0.274, Math.sin(a) * dist);
    _instanceDummy.rotation.set(0, a * 1.4, 0);
    _instanceDummy.scale.setScalar(1);
    _instanceDummy.updateMatrix();
    poolInst.setMatrixAt(i, _instanceDummy.matrix);
  }
  poolInst.instanceMatrix.needsUpdate = true;
  root.add(poolInst);

  // --- 5. Shared Topping Asset Library (Allocated Once, Reused Across All 10 Dynamic Slots) ---
  const buildSlotPayload = createSharedPizzaSlotFactory(textures, trackGeo, trackMat);

  // --- 6. Build 10 Dynamic Non-Overlapping Fermat Spiral Slots ---
  interface InternalSlot extends PizzaSlotHandle {
    payloadApply: (progress: number, isEntering: boolean) => void;
    payloadLaunch: (localThrowAngle: number) => void;
  }

  const noopApply = () => {};
  const noopLaunch = () => {};

  const slots: InternalSlot[] = [];
  for (let i = 0; i < MAX_PIZZA_TOPPINGS; i++) {
    const group = new THREE.Group();
    group.visible = false;
    root.add(group);

    const slot: InternalSlot = {
      slotIndex: i,
      toppingId: null,
      group,
      spots: getSpotsForSlot(i),
      visible: false,
      isEntering: true,
      progress: 0,
      payloadApply: noopApply,
      payloadLaunch: noopLaunch,
      applyProgress(progress: number, isEntering: boolean) {
        if (progress <= 0.001 || !slot.toppingId) {
          group.visible = false;
          return;
        }
        group.visible = true;
        slot.payloadApply(progress, isEntering);
      },
      launchFromOffscreen(localThrowAngle: number) {
        slot.payloadLaunch(localThrowAngle);
      },
    };
    slots.push(slot);
  }

  const setSlotTopping = (slotIndex: number, toppingId: PizzaToppingId | null) => {
    const slot = slots[slotIndex];
    if (!slot) return;
    if (slot.toppingId === toppingId) return;

    while (slot.group.children.length > 0) {
      slot.group.remove(slot.group.children[0]);
    }
    slot.toppingId = toppingId;

    if (!toppingId) {
      slot.payloadApply = noopApply;
      slot.payloadLaunch = noopLaunch;
      slot.group.visible = false;
      return;
    }

    const payload = buildSlotPayload(toppingId, slotIndex);
    for (const child of payload.children) {
      slot.group.add(child);
    }
    slot.payloadApply = payload.applyProgress;
    slot.payloadLaunch = payload.launchFromOffscreen;
    slot.applyProgress(slot.progress, slot.isEntering);
  };

  return {
    root,
    cheeseMesh,
    slots,
    setSlotTopping,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}

interface SlotPayload {
  children: THREE.Object3D[];
  applyProgress: (progress: number, isEntering: boolean) => void;
  launchFromOffscreen: (localThrowAngle: number) => void;
}

function createSharedPizzaSlotFactory(
  textures: StudioTextureLibrary,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): (toppingId: PizzaToppingId, slotIndex: number) => SlotPayload {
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

  // 2. Mushrooms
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

  // 6. Corn (buttered golden kernels — single InstancedMesh per slot of 15 kernels across 3 clusters)
  const cornGeo = trackGeo(new THREE.SphereGeometry(0.048, 10, 8));
  cornGeo.scale(1.0, 0.72, 1.28);
  const cornMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf7c92a,
      roughness: 0.24,
      clearcoat: 0.55,
      clearcoatRoughness: 0.16,
    }),
  );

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

  // 9. Potatoes (single-mesh beveled half-moon wedge)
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

  return (toppingId: PizzaToppingId, slotIndex: number): SlotPayload => {
    const spots = getSpotsForSlot(slotIndex);
    const seed = slotIndex * 31 + 7;

    // Special instanced cluster builder for Corn (15 buttered kernels = 1 draw call per slot)
    if (toppingId === 'corn') {
      const kernelsPerSpot = 5;
      const totalKernels = spots.length * kernelsPerSpot;
      const inst = new THREE.InstancedMesh(cornGeo, cornMat, totalKernels);
      inst.castShadow = true;
      inst.frustumCulled = false;

      const specs: ScatterPieceSpec[] = [];
      const tint = new THREE.Color();
      let idx = 0;

      for (let sIdx = 0; sIdx < spots.length; sIdx++) {
        const spot = spots[sIdx];
        for (let k = 0; k < kernelsPerSpot; k++) {
          const ka = (k / kernelsPerSpot) * Math.PI * 2 + spot.angle;
          const kr = k === 0 ? 0.015 : 0.088 + (k % 2) * 0.025;
          const tx = spot.x + Math.cos(ka) * kr;
          const ty = PIZZA_SURFACE_Y + 0.036;
          const tz = spot.z + Math.sin(ka) * kr;
          const rx = 0.12 * Math.sin(idx + slotIndex);
          const ry = ka * 1.4;
          const rz = 0.1 * Math.cos(idx + slotIndex);
          const sc = 0.9 + (idx % 3) * 0.09;

          specs.push(createScatterPieceSpec(idx, seed, tx, ty, tz, rx, ry, rz, sc));
          _instanceDummy.position.set(tx, ty, tz);
          _instanceDummy.rotation.set(rx, ry, rz);
          _instanceDummy.scale.setScalar(sc);
          _instanceDummy.updateMatrix();
          inst.setMatrixAt(idx, _instanceDummy.matrix);

          tint.setHSL(0.12 + ((idx % 5) - 2) * 0.008, 0.92, 0.56 + ((idx % 3) - 1) * 0.04);
          inst.setColorAt(idx, tint);
          idx++;
        }
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();

      return {
        children: [inst],
        applyProgress(progress: number, isEntering: boolean) {
          for (let i = 0; i < specs.length; i++) {
            const show = evaluateScatterInto(specs[i], progress, isEntering, _scatterPose);
            if (show) {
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

    // Standard 3-piece non-overlapping Fermat Spiral meshes for all other 9 pizza toppings
    const pieces: { obj: THREE.Object3D; spec: ScatterPieceSpec }[] = [];
    const children: THREE.Object3D[] = [];

    for (let pIdx = 0; pIdx < spots.length; pIdx++) {
      const spot = spots[pIdx];
      let mesh: THREE.Mesh;
      let yOffset = 0.032;
      let rotX = 0;
      let rotY = spot.angle * 1.7 + pIdx * 0.9;
      let rotZ = 0;

      switch (toppingId) {
        case 'onions':
          mesh = new THREE.Mesh(onionGeo, onionMat);
          yOffset = 0.042;
          break;
        case 'mushrooms':
          mesh = new THREE.Mesh(mushGeo, mushMat);
          yOffset = 0.022;
          rotY = spot.angle + 0.8 + pIdx * 1.1;
          break;
        case 'green_peppers':
          mesh = new THREE.Mesh(pepperGeo, pepperMat);
          yOffset = 0.046;
          rotY = spot.angle * 2.1;
          break;
        case 'tomatoes':
          mesh = new THREE.Mesh(tomatoGeo, [tomatoRimMat, tomatoFaceMat, tomatoFaceMat]);
          yOffset = 0.028;
          break;
        case 'cabbage':
          mesh = new THREE.Mesh(cabGeo, cabMat);
          yOffset = 0.05;
          rotX = 0.08;
          rotY = spot.angle * 2.3;
          rotZ = 0.06;
          break;
        case 'carrots':
          mesh = new THREE.Mesh(carrotGeo, [carrotRimMat, carrotFaceMat, carrotFaceMat]);
          yOffset = 0.032;
          break;
        case 'cucumbers':
          mesh = new THREE.Mesh(cucGeo, [cucSkinMat, cucFaceMat, cucFaceMat]);
          yOffset = 0.026;
          break;
        case 'potatoes':
          mesh = new THREE.Mesh(potGeo, [potMat, potSkinMat]);
          yOffset = 0.024;
          rotY = spot.angle + 0.5 + pIdx;
          break;
        case 'sausage':
        default:
          mesh = new THREE.Mesh(sausageGeo, [sausageCasingMat, sausageFaceMat, sausageFaceMat]);
          yOffset = 0.044;
          rotY = spot.angle + 0.4;
          break;
      }

      mesh.position.set(spot.x, PIZZA_SURFACE_Y + yOffset, spot.z);
      mesh.rotation.set(rotX, rotY, rotZ);
      mesh.castShadow = true;

      const spec = createScatterPieceSpec(
        pIdx,
        seed,
        spot.x,
        PIZZA_SURFACE_Y + yOffset,
        spot.z,
        rotX,
        rotY,
        rotZ,
        1.0,
      );
      pieces.push({ obj: mesh, spec });
      children.push(mesh);
    }

    return {
      children,
      applyProgress(progress: number, isEntering: boolean) {
        for (let i = 0; i < pieces.length; i++) {
          const item = pieces[i];
          const show = evaluateScatterInto(item.spec, progress, isEntering, _scatterPose);
          item.obj.visible = show;
          if (show) {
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
  };
}
