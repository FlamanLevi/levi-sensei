import * as THREE from 'three';
import {
  MAX_PARFAIT_SCOOPS,
  MAX_PARFAIT_TOPPINGS,
  PARFAIT_ICE_CREAM_FLAVORS,
  type IceCreamFlavorId,
  type ParfaitFruitId,
} from '../orderRules';
import { CULINARY_METER_SCALE, type StudioTextureLibrary } from './textures';

export interface ParfaitSlotHandle {
  slotIndex: number;
  fruitId: ParfaitFruitId | null;
  group: THREE.Group;
  targetPos: THREE.Vector3;
  targetRot: THREE.Euler;
  isPeak: boolean;
  visible: boolean;
  progress: number; // 0 = hidden, 1 = settled
}

export interface ParfaitScoopHandle {
  slotIndex: number;
  flavorId: IceCreamFlavorId | null;
  mesh: THREE.Mesh;
  targetPos: THREE.Vector3;
  targetScale: number;
  currentPos: THREE.Vector3;
  currentScale: number;
  visible: boolean;
  /** 0 = high above glass ready to drop, 1 = landed & settled in bowl. */
  dropProgress: number;
}

export interface ParfaitRig {
  root: THREE.Group;
  glassMesh: THREE.Mesh;
  slots: ParfaitSlotHandle[];
  scoopSlots: ParfaitScoopHandle[];
  setSlotFruit: (slotIndex: number, fruitId: ParfaitFruitId | null) => void;
  setScoopFlavor: (slotIndex: number, flavorId: IceCreamFlavorId | null) => void;
  updateScoopLayout: (activeCount: number) => void;
  setWhippedPeakProgress: (progress: number, yOffset: number, zOffset: number) => void;
  dispose: () => void;
}

interface SlotAnchorSpec {
  pos: [number, number, number];
  rot: [number, number, number];
  isPeak?: boolean;
}

// 9 Non-Overlapping Garnish Slots around the ice cream crown (6 rim + 2 upper tier + 1 peak).
// Every pair of slots is separated by >= 0.495 units so even 9 identical fruits remain cleanly distinct.
const R_RIM = 0.63;
const hexPos = (deg: number, y: number): SlotAnchorSpec => {
  const rad = (deg * Math.PI) / 180;
  const x = Math.cos(rad) * R_RIM;
  const z = Math.sin(rad) * R_RIM;
  const yawOutward = Math.atan2(x, z);
  return {
    pos: [x, y, z],
    rot: [0.3, yawOutward, 0],
  };
};

const PARFAIT_SLOT_ANCHORS: readonly SlotAnchorSpec[] = [
  // Slots 0..5: Balanced outer rim ring around the ice cream scoop (60° spacing, interleaved front-first)
  hexPos(60, 2.38),   // 0: Front-right rim
  hexPos(120, 2.40),  // 1: Front-left rim
  hexPos(300, 2.38),  // 2: Back-right rim
  hexPos(180, 2.41),  // 3: Far-left rim
  hexPos(0, 2.37),    // 4: Far-right rim
  hexPos(240, 2.40),  // 5: Back-left rim
  // Slots 6..7: Upper scoop shoulder tier (offset cleanly between rim pairs)
  { pos: [0.0, 2.75, 0.35], rot: [0.22, 0.0, 0] },           // 6: Front-center upper
  { pos: [0.0, 2.75, -0.35], rot: [0.22, Math.PI, 0] },      // 7: Back-center upper
  // Slot 8: Crowning whipped-cream peak
  { pos: [0.0, 3.09, 0.0], rot: [0.0, 0.25, 0], isPeak: true },
];

export function buildParfaitRig(
  textures: StudioTextureLibrary,
  isSoftwareGl: boolean,
): ParfaitRig {
  const meterRoot = new THREE.Group();
  const root = new THREE.Group();
  root.scale.setScalar(CULINARY_METER_SCALE);
  meterRoot.add(root);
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

  // --- 3. Dynamic Artisanal Ice Cream Scoops (1 to 3 custom flavor balls dropping into the glass!) ---
  const iceCreamGroup = new THREE.Group();
  const scoopGeo = trackGeo(createSculptedScoopGeometry(0.56, 28, 22));

  // Pre-build 1 shared material per flavor (10 materials total, zero runtime churn!)
  const flavorMaterials = {} as Record<IceCreamFlavorId, THREE.MeshStandardMaterial>;
  for (const def of PARFAIT_ICE_CREAM_FLAVORS) {
    flavorMaterials[def.id] = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.iceCreamAlbedos[def.id],
        bumpMap: textures.vanillaBump,
        bumpScale: 0.042,
        roughness: def.id === 'chocolate' || def.id === 'caramel' ? 0.56 : 0.62,
        metalness: 0.0,
      }),
    );
  }

  const scoopLayouts: Record<
    1 | 2 | 3,
    readonly { pos: [number, number, number]; scale: number; rotY: number }[]
  > = {
    1: [{ pos: [0, 2.28, 0], scale: 1.05, rotY: 0.25 }],
    2: [
      { pos: [-0.29, 2.22, 0.14], scale: 0.86, rotY: 0.5 },
      { pos: [0.29, 2.28, -0.1], scale: 0.88, rotY: 2.1 },
    ],
    3: [
      { pos: [-0.3, 2.18, 0.21], scale: 0.78, rotY: 0.4 },
      { pos: [0.3, 2.19, 0.19], scale: 0.78, rotY: 2.0 },
      { pos: [0.0, 2.52, -0.11], scale: 0.82, rotY: 3.4 },
    ],
  };

  const scoopSlots: ParfaitScoopHandle[] = [];
  for (let i = 0; i < MAX_PARFAIT_SCOOPS; i++) {
    const initLayout = scoopLayouts[3][i];
    const mesh = new THREE.Mesh(scoopGeo, flavorMaterials.vanilla);
    mesh.position.set(...initLayout.pos);
    mesh.rotation.y = initLayout.rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.visible = false;
    iceCreamGroup.add(mesh);

    scoopSlots.push({
      slotIndex: i,
      flavorId: null,
      mesh,
      targetPos: new THREE.Vector3(...initLayout.pos),
      targetScale: initLayout.scale,
      currentPos: new THREE.Vector3(...initLayout.pos),
      currentScale: initLayout.scale,
      visible: false,
      dropProgress: 0,
    });
  }

  const setScoopFlavor = (slotIndex: number, flavorId: IceCreamFlavorId | null) => {
    const slot = scoopSlots[slotIndex];
    if (!slot) return;
    slot.flavorId = flavorId;
    if (flavorId) {
      slot.mesh.material = flavorMaterials[flavorId];
    }
  };

  const updateScoopLayout = (activeCount: number) => {
    const clampedCount = Math.min(3, Math.max(1, activeCount)) as 1 | 2 | 3;
    const layout = scoopLayouts[clampedCount];
    for (let i = 0; i < MAX_PARFAIT_SCOOPS; i++) {
      const slot = scoopSlots[i];
      const spec = layout[i] || scoopLayouts[3][i];
      slot.targetPos.set(...spec.pos);
      slot.targetScale = spec.scale;
      slot.mesh.rotation.y = spec.rotY;
    }
  };

  // Piped whipped cream rosette collar around rim (single InstancedMesh to keep draw calls low)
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
  const rosetteInst = new THREE.InstancedMesh(rosetteGeo, whipMat, rosetteCount);
  rosetteInst.castShadow = true;
  const rosetteDummy = new THREE.Object3D();
  for (let i = 0; i < rosetteCount; i++) {
    const a = (i / rosetteCount) * Math.PI * 2;
    rosetteDummy.position.set(Math.cos(a) * 0.68, 2.09, Math.sin(a) * 0.68);
    rosetteDummy.updateMatrix();
    rosetteInst.setMatrixAt(i, rosetteDummy.matrix);
  }
  rosetteInst.instanceMatrix.needsUpdate = true;
  iceCreamGroup.add(rosetteInst);

  // Top piped whipped cream peak (elevates gently for 3-scoop pyramids, hidden when 0 scoops)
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
  const peakGroup = new THREE.Group();
  peakGroup.add(peakMesh);
  iceCreamGroup.add(peakGroup);
  root.add(iceCreamGroup);

  const setWhippedPeakProgress = (progress: number, yOffset: number, zOffset: number) => {
    const p = THREE.MathUtils.clamp(progress, 0, 1);
    peakGroup.visible = p > 0.02;
    peakGroup.position.set(0, yOffset, zOffset);
    peakGroup.scale.setScalar(Math.max(0.01, p));
  };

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

  // --- 5. Shared Fruit Unit Factory (1 shared geometry/material per fruit -> zero GPU churn) ---
  const createFruitUnit = createSharedFruitUnitFactory(textures, trackGeo, trackMat);

  // --- 6. Build 9 Dynamic Non-Overlapping Garnish Slots ---
  const slots: ParfaitSlotHandle[] = [];
  for (let i = 0; i < MAX_PARFAIT_TOPPINGS; i++) {
    const anchor = PARFAIT_SLOT_ANCHORS[i];
    const group = new THREE.Group();
    group.position.set(...anchor.pos);
    group.rotation.set(...anchor.rot);
    group.visible = false;
    group.scale.setScalar(0.001);
    root.add(group);

    slots.push({
      slotIndex: i,
      fruitId: null,
      group,
      targetPos: new THREE.Vector3(...anchor.pos),
      targetRot: new THREE.Euler(...anchor.rot),
      isPeak: Boolean(anchor.isPeak),
      visible: false,
      progress: 0,
    });
  }

  const setSlotFruit = (slotIndex: number, fruitId: ParfaitFruitId | null) => {
    const slot = slots[slotIndex];
    if (!slot) return;
    if (slot.fruitId === fruitId) return;

    // Clear previous lightweight meshes (shared geometries/materials stay owned by rig)
    while (slot.group.children.length > 0) {
      slot.group.remove(slot.group.children[0]);
    }
    slot.fruitId = fruitId;

    if (fruitId) {
      const anchor = PARFAIT_SLOT_ANCHORS[slotIndex];
      const unit = createFruitUnit(fruitId, slotIndex, Boolean(anchor.isPeak));
      slot.group.add(unit);
    }
  };

  return {
    root: meterRoot,
    glassMesh,
    slots,
    scoopSlots,
    setSlotFruit,
    setScoopFlavor,
    updateScoopLayout,
    setWhippedPeakProgress,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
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

/**
 * Allocates all 9 sculpted fruit geometries & materials ONCE and returns a lightweight
 * factory producing a centered, outward-facing single-slot garnish group.
 */
function createSharedFruitUnitFactory(
  textures: StudioTextureLibrary,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
): (fruitId: ParfaitFruitId, slotIndex: number, isPeak: boolean) => THREE.Group {
  // 1. Strawberry
  const berryProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.075, 0.03),
    new THREE.Vector2(0.16, 0.125),
    new THREE.Vector2(0.195, 0.25),
    new THREE.Vector2(0.15, 0.36),
    new THREE.Vector2(0.065, 0.4),
    new THREE.Vector2(0.0, 0.4),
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
  const calyxMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x387d2e,
      roughness: 0.52,
      side: THREE.DoubleSide,
    }),
  );
  const calyxLeafGeo = trackGeo(new THREE.ConeGeometry(0.055, 0.145, 5));

  // 2. Banana (twin angled creamy coin fan)
  const bananaFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.bananaFace,
      roughness: 0.48,
    }),
  );
  const bananaEdgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6d07a,
      roughness: 0.62,
    }),
  );
  const bananaSliceGeo = trackGeo(new THREE.CylinderGeometry(0.175, 0.175, 0.078, 22));
  bananaSliceGeo.scale(1.12, 1.0, 0.92);

  // 3. Kiwi (vibrant emerald starburst disc)
  const kiwiFaceMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.kiwiFace,
      roughness: 0.25,
      clearcoat: 0.6,
      clearcoatRoughness: 0.18,
    }),
  );
  const kiwiSkinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.kiwiSkin,
      roughness: 0.9,
    }),
  );
  const kiwiSliceGeo = trackGeo(new THREE.CylinderGeometry(0.245, 0.245, 0.062, 26));

  // 4. Orange (juicy citrus half-moon wheel)
  const orangeFaceMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.orangeFace,
      roughness: 0.22,
      clearcoat: 0.72,
      clearcoatRoughness: 0.14,
    }),
  );
  const orangeRindMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.orangeRind,
      roughness: 0.62,
    }),
  );
  const orangeHalfGeo = trackGeo(
    new THREE.CylinderGeometry(0.275, 0.275, 0.07, 24, 1, false, 0, Math.PI),
  );
  const orangeCutGeo = trackGeo(new THREE.PlaneGeometry(0.55, 0.07));

  // 5. Melon (sculpted Japanese musk melon crescent wedge)
  const melonFleshMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.melonFlesh,
      roughness: 0.3,
      clearcoat: 0.4,
    }),
  );
  const melonRindMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.melonRind,
      roughness: 0.78,
    }),
  );
  const melonShape = new THREE.Shape();
  melonShape.absarc(0, 0, 0.34, -Math.PI * 0.28, Math.PI * 0.28, false);
  melonShape.lineTo(0.15, 0.1);
  melonShape.absarc(0, 0, 0.17, Math.PI * 0.22, -Math.PI * 0.22, true);
  melonShape.closePath();
  const melonWedgeGeo = trackGeo(
    new THREE.ExtrudeGeometry(melonShape, {
      depth: 0.115,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.016,
      bevelSegments: 3,
    }),
  );
  melonWedgeGeo.center();

  // 6. Peach (velvety coral-blush peach wedge)
  const peachMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.peachSkin,
      roughness: 0.56,
    }),
  );
  const peachShape = new THREE.Shape();
  peachShape.absarc(0, 0, 0.29, -Math.PI * 0.35, Math.PI * 0.35, false);
  peachShape.quadraticCurveTo(0.05, 0.05, 0.1, -0.19);
  peachShape.closePath();
  const peachSliceGeo = trackGeo(
    new THREE.ExtrudeGeometry(peachShape, {
      depth: 0.1,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.018,
      bevelSegments: 3,
    }),
  );
  peachSliceGeo.center();

  // 7. Apple (twin crimson-skinned crescent fan)
  const appleFleshMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfbf2d8,
      roughness: 0.38,
    }),
  );
  const appleSkinMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.appleSkin,
      roughness: 0.16,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
    }),
  );
  const appleShape = new THREE.Shape();
  appleShape.absarc(0, 0, 0.29, -Math.PI * 0.36, Math.PI * 0.36, false);
  appleShape.lineTo(0.075, 0.05);
  appleShape.lineTo(0.075, -0.05);
  appleShape.closePath();
  const appleSliceGeo = trackGeo(
    new THREE.ExtrudeGeometry(appleShape, {
      depth: 0.058,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 2,
    }),
  );
  appleSliceGeo.center();

  // 8. Pineapple (golden beveled triangular chunk)
  const pineMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.pineappleFlesh,
      roughness: 0.28,
      clearcoat: 0.52,
      clearcoatRoughness: 0.18,
    }),
  );
  const pineTri = new THREE.Shape();
  pineTri.moveTo(0, 0.185);
  pineTri.lineTo(-0.225, -0.145);
  pineTri.quadraticCurveTo(0, -0.205, 0.225, -0.145);
  pineTri.closePath();
  const pineChunkGeo = trackGeo(
    new THREE.ExtrudeGeometry(pineTri, {
      depth: 0.135,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.018,
      bevelSegments: 2,
    }),
  );
  pineChunkGeo.center();

  // 9. Cherry (glossy heart-dimpled crimson cherry with curved green stem)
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
  const cherryProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.115, 0.02),
    new THREE.Vector2(0.175, 0.115),
    new THREE.Vector2(0.165, 0.23),
    new THREE.Vector2(0.095, 0.28),
    new THREE.Vector2(0.02, 0.25),
    new THREE.Vector2(0.0, 0.24),
  ];
  const cherryGeo = trackGeo(new THREE.LatheGeometry(cherryProfile, 24));
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.24, 0),
    new THREE.Vector3(0.06, 0.45, 0.02),
    new THREE.Vector3(0.2, 0.63, -0.04),
  ]);
  const cherryStemGeo = trackGeo(new THREE.TubeGeometry(stemCurve, 14, 0.012, 8, false));

  return (fruitId: ParfaitFruitId, slotIndex: number, isPeak: boolean): THREE.Group => {
    const unit = new THREE.Group();
    // Subtle deterministic variation so 9 identical fruits feel hand-placed rather than cloned robots
    const spinJitter = ((slotIndex % 3) - 1) * 0.14;

    switch (fruitId) {
      case 'strawberries': {
        const berry = new THREE.Mesh(berryGeo, berryMat);
        // Flip LatheGeometry so wide calyx base rests in the cream and red tip points up/outward
        berry.rotation.x = Math.PI + (isPeak ? 0 : 0.16);
        berry.position.y = 0.25;
        berry.castShadow = true;
        unit.add(berry);

        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2 + spinJitter;
          const leaf = new THREE.Mesh(calyxLeafGeo, calyxMat);
          leaf.position.set(Math.cos(a) * 0.09, -0.11, Math.sin(a) * 0.09);
          leaf.rotation.set(Math.PI * 0.56, -a, Math.PI * 0.5);
          unit.add(leaf);
        }
        break;
      }

      case 'bananas': {
        const coin1 = new THREE.Mesh(bananaSliceGeo, [bananaEdgeMat, bananaFaceMat, bananaFaceMat]);
        coin1.position.set(-0.075, 0.02, 0.02);
        coin1.rotation.set(Math.PI * 0.4, 0.18 + spinJitter, -0.28);
        coin1.castShadow = true;
        unit.add(coin1);

        const coin2 = new THREE.Mesh(bananaSliceGeo, [bananaEdgeMat, bananaFaceMat, bananaFaceMat]);
        coin2.position.set(0.08, 0.08, -0.04);
        coin2.rotation.set(Math.PI * 0.36, -0.22 + spinJitter, 0.24);
        coin2.castShadow = true;
        unit.add(coin2);
        break;
      }

      case 'kiwis': {
        const slice = new THREE.Mesh(kiwiSliceGeo, [kiwiSkinMat, kiwiFaceMat, kiwiFaceMat]);
        slice.rotation.set(isPeak ? 0.45 : Math.PI * 0.44, spinJitter, 0.12);
        slice.position.y = 0.06;
        slice.castShadow = true;
        unit.add(slice);
        break;
      }

      case 'oranges': {
        const arc = new THREE.Mesh(orangeHalfGeo, [orangeRindMat, orangeFaceMat, orangeFaceMat]);
        arc.castShadow = true;
        const cut = new THREE.Mesh(orangeCutGeo, orangeFaceMat);
        cut.rotation.y = Math.PI;
        const wedge = new THREE.Group();
        wedge.add(arc, cut);
        wedge.rotation.set(isPeak ? 0.55 : Math.PI * 0.44, Math.PI * 0.5 + spinJitter, 0.16);
        wedge.position.y = 0.06;
        unit.add(wedge);
        break;
      }

      case 'melons': {
        const wedge = new THREE.Mesh(melonWedgeGeo, [melonFleshMat, melonRindMat]);
        wedge.rotation.set(isPeak ? 0.12 : -0.18, 0.35 + spinJitter, 0.28);
        wedge.position.y = 0.08;
        wedge.castShadow = true;
        unit.add(wedge);
        break;
      }

      case 'peaches': {
        const wedge = new THREE.Mesh(peachSliceGeo, peachMat);
        wedge.rotation.set(isPeak ? 0.18 : 0.22, -0.3 + spinJitter, -0.35);
        wedge.position.y = 0.06;
        wedge.castShadow = true;
        unit.add(wedge);
        break;
      }

      case 'apples': {
        const s1 = new THREE.Mesh(appleSliceGeo, [appleFleshMat, appleSkinMat]);
        s1.position.set(-0.055, 0.05, 0.025);
        s1.rotation.set(0.15, 0.25 + spinJitter, 0.32);
        s1.castShadow = true;
        unit.add(s1);

        const s2 = new THREE.Mesh(appleSliceGeo, [appleFleshMat, appleSkinMat]);
        s2.position.set(0.06, 0.12, -0.04);
        s2.rotation.set(0.12, -0.2 + spinJitter, -0.15);
        s2.castShadow = true;
        unit.add(s2);
        break;
      }

      case 'pineapples': {
        const chunk = new THREE.Mesh(pineChunkGeo, pineMat);
        chunk.rotation.set(0.28, 0.25 + spinJitter, -0.22);
        chunk.position.y = 0.05;
        chunk.castShadow = true;
        unit.add(chunk);
        break;
      }

      case 'cherries': {
        const fruit = new THREE.Mesh(cherryGeo, cherryMat);
        fruit.position.y = -0.06;
        fruit.castShadow = true;
        unit.add(fruit);

        const stem = new THREE.Mesh(cherryStemGeo, stemMat);
        stem.position.y = -0.06;
        stem.rotation.y = spinJitter * 3;
        unit.add(stem);
        break;
      }
    }

    return unit;
  };
}
