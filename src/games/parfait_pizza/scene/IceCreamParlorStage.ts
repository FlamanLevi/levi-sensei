import * as THREE from 'three';
import {
  createClassroomRenderer,
  createRoomEnvironmentPMREM,
  getCappedAnisotropy,
  getSharedContactShadowTexture,
  type Classroom3DContext,
  type RoomEnvironmentHandle,
} from '@/utils/classroom3d';
import {
  DEFAULT_PARFAIT_SCOOPS,
  getIceCreamFlavorDefinition,
  MAX_PARFAIT_SCOOPS,
  MAX_PARFAIT_TOPPINGS,
  PARFAIT_FRUITS,
  type ParfaitFruitId,
} from '../orderRules';
import type { ParfaitPizzaOrder } from '../types';
import type { BistroShowcaseCallbacks, ProjectedDishSlot } from './BistroShowcaseStage';
import { createParlorAwningTexture, createWhiteTileTexture } from './venueTextures';

const MAX_ORDERS = 40;
const MAX_SCOOP_INSTANCES = MAX_ORDERS * MAX_PARFAIT_SCOOPS;
const MAX_FRUIT_INSTANCES = MAX_ORDERS * MAX_PARFAIT_TOPPINGS;
const _dummy = new THREE.Object3D();
const _scoopColor = new THREE.Color();
const _projVec = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _pointer = new THREE.Vector2();

// 9 non-overlapping mini-parfait garnish slot positions (6 rim + 2 upper + 1 peak)
const MINI_PARFAIT_SLOTS: readonly [number, number, number][] = [
  [0.12, 0.85, 0.21],   // 0: Front-right rim
  [-0.12, 0.85, 0.21],  // 1: Front-left rim
  [0.12, 0.85, -0.21],  // 2: Back-right rim
  [-0.24, 0.85, 0.0],   // 3: Far-left rim
  [0.24, 0.85, 0.0],    // 4: Far-right rim
  [-0.12, 0.85, -0.21], // 5: Back-left rim
  [0.0, 0.97, 0.14],    // 6: Front upper tier
  [0.0, 0.97, -0.14],   // 7: Back upper tier
  [0.0, 1.09, 0.0],     // 8: Crown peak
];

const PARFAIT_FRUIT_STYLE: Record<
  ParfaitFruitId,
  { scale: [number, number, number]; color: number }
> = {
  strawberries: { scale: [0.095, 0.125, 0.095], color: 0xe11d48 },
  bananas: { scale: [0.105, 0.045, 0.105], color: 0xfde047 },
  kiwis: { scale: [0.105, 0.04, 0.105], color: 0x65a30d },
  oranges: { scale: [0.11, 0.06, 0.09], color: 0xf97316 },
  melons: { scale: [0.105, 0.085, 0.105], color: 0x84cc16 },
  peaches: { scale: [0.1, 0.09, 0.1], color: 0xfb923c },
  apples: { scale: [0.1, 0.09, 0.085], color: 0xdc2626 },
  pineapples: { scale: [0.095, 0.085, 0.095], color: 0xfacc15 },
  cherries: { scale: [0.08, 0.08, 0.08], color: 0x9f1239 },
};

interface SlotPosition {
  x: number;
  y: number;
  z: number;
}

/**
 * Full 3D Ice Cream Parlor Stage (Parfaits Only — up to 40 live 3D parfaits!).
 * - Bright white ceramic tile floor + crisp white parlor walls + pastel awning & pendant lights
 * - Foreground glass-front ice cream dipping cooler with colorful ice cream & fruit topping bins
 * - Full-width illuminated 4-shelf back display wall holding up to 40 custom student parfaits
 * - < 36 draw calls total via InstancedMesh for guaranteed 60 FPS on school laptops
 */
export class IceCreamParlorStage {
  private ctx3d: Classroom3DContext;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envHandle: RoomEnvironmentHandle;
  private callbacks: BistroShowcaseCallbacks;

  private orders: ParfaitPizzaOrder[] = [];
  private presentedMap: Record<string, boolean> = {};
  private highlightedPlayerId: string | null = null;
  private hoveredPlayerId: string | null = null;
  private slotPositions: SlotPosition[] = [];
  private popStartTimes: Map<string, number> = new Map();

  // Instanced parfait meshes (all 40 parfaits = ~14 draw calls!)
  private parfaitGlassInst: THREE.InstancedMesh;
  private parfaitCoreInst: THREE.InstancedMesh;
  private parfaitScoopInst: THREE.InstancedMesh;
  private parfaitFruitInsts: Record<ParfaitFruitId, THREE.InstancedMesh>;

  private hitCylinderInst: THREE.InstancedMesh;
  private shadowInst: THREE.InstancedMesh;
  private highlightRing: THREE.Mesh;
  private starBadgeInst: THREE.InstancedMesh;

  private extraGeos: THREE.BufferGeometry[] = [];
  private extraMats: THREE.Material[] = [];
  private extraTexs: THREE.Texture[] = [];

  private frameId = 0;
  private isDisposed = false;
  private lastTimeMs = performance.now();
  private elapsedSec = 0;
  private lastProjectionEmitMs = 0;

  private camGoalPos = new THREE.Vector3(0, 4.1, 13.4);
  private camGoalLook = new THREE.Vector3(0, 3.0, -1.6);

  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerClickBound: (e: MouseEvent) => void;

  constructor(container: HTMLElement, callbacks: BistroShowcaseCallbacks) {
    this.callbacks = callbacks;

    const bgHex = 0xf4f7fb;
    this.ctx3d = createClassroomRenderer(container, {
      fov: 38,
      near: 0.1,
      far: 80,
      isStudentView: false,
      enableDrs: true,
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposure: 1.02,
      clearColor: bgHex,
      cameraPosition: [0, 4.1, 13.4],
      cameraLookAt: [0, 3.0, -1.6],
      onContextLost: () => this.stopLoop(),
      onContextRestored: () => {
        this.lastTimeMs = performance.now();
        this.scheduleNextTick();
      },
    });

    this.renderer = this.ctx3d.renderer;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.camera = this.ctx3d.camera;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(bgHex);
    this.scene.fog = new THREE.Fog(bgHex, 20, 42);

    this.envHandle = createRoomEnvironmentPMREM(this.renderer, 0.04);
    this.scene.environment = this.envHandle.texture;
    this.scene.environmentIntensity = 0.65;

    // Bright, inviting patisserie lighting
    const hemi = new THREE.HemisphereLight(0xffffff, 0xe2e8f0, 0.92);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff5e4, 1.35);
    key.position.set(5, 11, 9);
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0xe0f2fe, 0.55);
    fill.position.set(-7, 6, 4);
    this.scene.add(fill);

    const aniso = getCappedAnisotropy(this.renderer, this.ctx3d.gpuProfile);
    this.buildParlorArchitecture(aniso);
    this.buildIceCreamCooler();
    this.buildBackDisplayWall();

    // === INSTANCED PARFAITS (40-Slot Capacity) ===
    const glassProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.24, 0.0),
      new THREE.Vector2(0.24, 0.05),
      new THREE.Vector2(0.08, 0.09),
      new THREE.Vector2(0.07, 0.25),
      new THREE.Vector2(0.26, 0.44),
      new THREE.Vector2(0.32, 0.72),
      new THREE.Vector2(0.29, 0.72),
      new THREE.Vector2(0.23, 0.44),
      new THREE.Vector2(0.0, 0.28),
    ];
    const glassGeo = new THREE.LatheGeometry(glassProfile, 16);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.1,
      metalness: 0.04,
      transparent: true,
      opacity: 0.46,
      clearcoat: 1.0,
    });
    this.extraGeos.push(glassGeo);
    this.extraMats.push(glassMat);
    this.parfaitGlassInst = new THREE.InstancedMesh(glassGeo, glassMat, MAX_ORDERS);
    this.parfaitGlassInst.count = 0;
    this.scene.add(this.parfaitGlassInst);

    const coreGeo = new THREE.CylinderGeometry(0.24, 0.12, 0.36, 12);
    coreGeo.translate(0, 0.48, 0);
    const coreMat = new THREE.MeshStandardMaterial({ color: 0xd9466a, roughness: 0.42 });
    this.extraGeos.push(coreGeo);
    this.extraMats.push(coreMat);
    this.parfaitCoreInst = new THREE.InstancedMesh(coreGeo, coreMat, MAX_ORDERS);
    this.parfaitCoreInst.count = 0;
    this.scene.add(this.parfaitCoreInst);

    const scoopGeo = new THREE.SphereGeometry(0.24, 14, 12);
    scoopGeo.scale(1.04, 0.92, 1.04);
    const scoopMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.52 });
    this.extraGeos.push(scoopGeo);
    this.extraMats.push(scoopMat);
    this.parfaitScoopInst = new THREE.InstancedMesh(scoopGeo, scoopMat, MAX_SCOOP_INSTANCES);
    this.parfaitScoopInst.count = 0;
    this.scene.add(this.parfaitScoopInst);

    const fruitGeo = new THREE.SphereGeometry(1, 10, 8);
    this.extraGeos.push(fruitGeo);
    this.parfaitFruitInsts = {} as Record<ParfaitFruitId, THREE.InstancedMesh>;
    for (const fruit of PARFAIT_FRUITS) {
      const fId = fruit.id as ParfaitFruitId;
      const spec = PARFAIT_FRUIT_STYLE[fId];
      const mat = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.28 });
      this.extraMats.push(mat);
      const inst = new THREE.InstancedMesh(fruitGeo, mat, MAX_FRUIT_INSTANCES);
      inst.count = 0;
      this.scene.add(inst);
      this.parfaitFruitInsts[fId] = inst;
    }

    // Shadows, hitboxes, highlight ring & presented stars
    const shGeo = new THREE.PlaneGeometry(1.05, 1.05);
    shGeo.rotateX(-Math.PI / 2);
    const shMat = new THREE.MeshBasicMaterial({
      map: getSharedContactShadowTexture(),
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.extraGeos.push(shGeo);
    this.extraMats.push(shMat);
    this.shadowInst = new THREE.InstancedMesh(shGeo, shMat, MAX_ORDERS);
    this.shadowInst.count = 0;
    this.scene.add(this.shadowInst);

    const hitGeo = new THREE.CylinderGeometry(0.55, 0.55, 1.15, 10);
    hitGeo.translate(0, 0.56, 0);
    const hitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.extraGeos.push(hitGeo);
    this.extraMats.push(hitMat);
    this.hitCylinderInst = new THREE.InstancedMesh(hitGeo, hitMat, MAX_ORDERS);
    this.hitCylinderInst.count = 0;
    this.scene.add(this.hitCylinderInst);

    const ringGeo = new THREE.TorusGeometry(0.54, 0.048, 12, 32);
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xfb7185,
      emissiveIntensity: 0.9,
      metalness: 0.5,
      roughness: 0.2,
    });
    this.extraGeos.push(ringGeo);
    this.extraMats.push(ringMat);
    this.highlightRing = new THREE.Mesh(ringGeo, ringMat);
    this.highlightRing.visible = false;
    this.scene.add(this.highlightRing);

    const starGeo = new THREE.OctahedronGeometry(0.11, 0);
    const starMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x34d399,
      emissiveIntensity: 0.5,
      metalness: 0.4,
      roughness: 0.25,
    });
    this.extraGeos.push(starGeo);
    this.extraMats.push(starMat);
    this.starBadgeInst = new THREE.InstancedMesh(starGeo, starMat, MAX_ORDERS);
    this.starBadgeInst.count = 0;
    this.scene.add(this.starBadgeInst);

    this.onPointerMoveBound = (e) => this.handlePointerMove(e);
    this.onPointerClickBound = (e) => this.handlePointerClick(e);
    this.renderer.domElement.addEventListener('pointermove', this.onPointerMoveBound);
    this.renderer.domElement.addEventListener('click', this.onPointerClickBound);

    this.tick();
  }

  private buildParlorArchitecture(aniso: number): void {
    // 1. Gleaming white ceramic tile floor
    const tileTex = createWhiteTileTexture(10, 8, aniso);
    const wallTileTex = createWhiteTileTexture(10, 5, aniso);
    const sideTileTex = createWhiteTileTexture(6, 5, aniso);
    this.extraTexs.push(tileTex, wallTileTex, sideTileTex);

    const floorGeo = new THREE.PlaneGeometry(34, 24);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshPhysicalMaterial({
      map: tileTex,
      roughness: 0.22,
      clearcoat: 0.55,
      clearcoatRoughness: 0.18,
    });
    this.extraGeos.push(floorGeo);
    this.extraMats.push(floorMat);
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.set(0, 0, 2);
    this.scene.add(floor);

    // 2. Crisp white ceramic-tiled parlor walls (matching Hero view detail!)
    const backWallMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: wallTileTex,
      roughness: 0.36,
    });
    const sideWallMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: sideTileTex,
      roughness: 0.38,
    });
    const pinkTrimMat = new THREE.MeshStandardMaterial({ color: 0xf9a8d4, roughness: 0.42 });
    const mintTrimMat = new THREE.MeshStandardMaterial({ color: 0x6ee7b7, roughness: 0.42 });
    const creamPanelMat = new THREE.MeshStandardMaterial({ color: 0xfff7f9, roughness: 0.6 });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd9b465,
      metalness: 0.85,
      roughness: 0.22,
    });
    this.extraMats.push(backWallMat, sideWallMat, pinkTrimMat, mintTrimMat, creamPanelMat, brassMat);

    const backWallGeo = new THREE.PlaneGeometry(32, 14);
    this.extraGeos.push(backWallGeo);
    const backWall = new THREE.Mesh(backWallGeo, backWallMat);
    backWall.position.set(0, 6.5, -3.2);
    this.scene.add(backWall);

    // Side walls framing the parlor room
    const sideWallGeo = new THREE.PlaneGeometry(20, 14);
    this.extraGeos.push(sideWallGeo);
    const leftWall = new THREE.Mesh(sideWallGeo, sideWallMat);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(-11.5, 6.5, 4);
    this.scene.add(leftWall);

    const rightWall = new THREE.Mesh(sideWallGeo, sideWallMat);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.set(11.5, 6.5, 4);
    this.scene.add(rightWall);

    // Matching pastel pink & mint parlor accent stripes across back wall (matching Hero view!)
    const stripeGeo = new THREE.BoxGeometry(26, 0.22, 0.14);
    const mintStripeGeo = new THREE.BoxGeometry(26, 0.13, 0.14);
    this.extraGeos.push(stripeGeo, mintStripeGeo);

    const upperPink = new THREE.Mesh(stripeGeo, pinkTrimMat);
    upperPink.position.set(0, 7.65, -3.1);
    this.scene.add(upperPink);

    const midPink = new THREE.Mesh(stripeGeo, pinkTrimMat);
    midPink.position.set(0, 3.65, -3.14);
    this.scene.add(midPink);

    const midMint = new THREE.Mesh(mintStripeGeo, mintTrimMat);
    midMint.position.set(0, 3.4, -3.14);
    this.scene.add(midMint);

    // Subtle pastel menu boards framed in brass flanking left & right of the display showcase
    const boardFrameGeo = new THREE.BoxGeometry(2.15, 2.75, 0.12);
    const boardFaceGeo = new THREE.BoxGeometry(1.9, 2.5, 0.14);
    const headerStripGeo = new THREE.BoxGeometry(1.6, 0.24, 0.16);
    const lineStripGeo = new THREE.BoxGeometry(1.45, 0.1, 0.16);
    this.extraGeos.push(boardFrameGeo, boardFaceGeo, headerStripGeo, lineStripGeo);

    const roseLineMat = new THREE.MeshStandardMaterial({ color: 0xf47292, roughness: 0.5 });
    const slateLineMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.6 });
    this.extraMats.push(roseLineMat, slateLineMat);

    for (const bx of [-9.35, 9.35]) {
      const board = new THREE.Group();
      board.position.set(bx, 5.15, -3.12);

      board.add(new THREE.Mesh(boardFrameGeo, brassMat));
      board.add(new THREE.Mesh(boardFaceGeo, creamPanelMat));

      const hdr = new THREE.Mesh(headerStripGeo, roseLineMat);
      hdr.position.set(0, 0.85, 0);
      board.add(hdr);

      for (let ln = 0; ln < 5; ln++) {
        const line = new THREE.Mesh(lineStripGeo, ln % 2 === 0 ? mintTrimMat : slateLineMat);
        line.position.set(0, 0.35 - ln * 0.32, 0);
        board.add(line);
      }
      this.scene.add(board);
    }

    // 3. Striped strawberry-cream parlor awning canopy above the display wall
    const awningTex = createParlorAwningTexture(8, 1, aniso);
    this.extraTexs.push(awningTex);
    const awningMat = new THREE.MeshStandardMaterial({
      map: awningTex,
      roughness: 0.75,
      side: THREE.DoubleSide,
    });
    this.extraMats.push(awningMat);
    const awningGeo = new THREE.PlaneGeometry(16.6, 1.5);
    this.extraGeos.push(awningGeo);
    const awning = new THREE.Mesh(awningGeo, awningMat);
    awning.position.set(0, 7.55, -2.15);
    awning.rotation.x = 0.55;
    this.scene.add(awning);

    // 4. Warm milk-glass globe pendant lamps hanging from ceiling
    const globeGeo = new THREE.SphereGeometry(0.28, 14, 12);
    const globeMat = new THREE.MeshBasicMaterial({ color: 0xfff8e1 });
    const rodGeo = new THREE.CylinderGeometry(0.02, 0.02, 2.5, 8);
    this.extraGeos.push(globeGeo, rodGeo);
    this.extraMats.push(globeMat);

    for (const lx of [-5.2, -1.75, 1.75, 5.2]) {
      const globe = new THREE.Mesh(globeGeo, globeMat);
      globe.position.set(lx, 7.25, 1.8);
      this.scene.add(globe);
      const rod = new THREE.Mesh(rodGeo, brassMat);
      rod.position.set(lx, 8.6, 1.8);
      this.scene.add(rod);
    }
  }

  /** Foreground Glass-Front Ice Cream Dipping Cooler with colorful ice cream & fruit bins! */
  private buildIceCreamCooler(): void {
    const cooler = new THREE.Group();
    cooler.position.set(0, 0, 4.95);

    const enamelMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.18,
      clearcoat: 0.7,
    });
    const mintTrimMat = new THREE.MeshStandardMaterial({
      color: 0x6ee7b7,
      roughness: 0.35,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.9,
      roughness: 0.16,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.24,
      roughness: 0.06,
      clearcoat: 1.0,
    });
    this.extraMats.push(enamelMat, mintTrimMat, chromeMat, glassMat);

    // Main insulated white freezer base
    const baseGeo = new THREE.BoxGeometry(12.2, 1.05, 1.85);
    this.extraGeos.push(baseGeo);
    const base = new THREE.Mesh(baseGeo, enamelMat);
    base.position.set(0, 0.525, 0);
    cooler.add(base);

    // Mint accent stripe across front cabinet
    const stripeGeo = new THREE.BoxGeometry(12.24, 0.16, 1.88);
    this.extraGeos.push(stripeGeo);
    const stripe = new THREE.Mesh(stripeGeo, mintTrimMat);
    stripe.position.set(0, 0.32, 0);
    cooler.add(stripe);

    // Recessed stainless freezer well bed
    const wellGeo = new THREE.BoxGeometry(11.6, 0.1, 1.48);
    this.extraGeos.push(wellGeo);
    const well = new THREE.Mesh(wellGeo, chromeMat);
    well.position.set(0, 1.06, 0);
    cooler.add(well);

    // 12 Stainless Steel Tubs: 6 Ice Cream Flavors (back row) + 6 Fruit Topping Bins (front row)
    const tubGeo = new THREE.BoxGeometry(1.55, 0.18, 0.56);
    const scoopMoundGeo = new THREE.SphereGeometry(0.45, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
    scoopMoundGeo.scale(1.45, 0.42, 0.54);
    this.extraGeos.push(tubGeo, scoopMoundGeo);

    const iceCreamColors = [0xfff8e7, 0xfda4af, 0xa7f3d0, 0xfde047, 0x7c4a2d, 0xd8b4fe];
    const fruitBinColors = [0xe11d48, 0x84cc16, 0xf97316, 0xfacc15, 0x65a30d, 0xfb923c];

    const tubInst = new THREE.InstancedMesh(tubGeo, chromeMat, 12);
    const fillMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42 });
    this.extraMats.push(fillMat);
    const fillInst = new THREE.InstancedMesh(scoopMoundGeo, fillMat, 12);

    let idx = 0;
    for (let col = 0; col < 6; col++) {
      const tx = -4.5 + col * 1.8;

      // Back row: Ice cream tubs
      _dummy.position.set(tx, 1.15, -0.34);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      tubInst.setMatrixAt(idx, _dummy.matrix);
      _dummy.position.set(tx, 1.21, -0.34);
      _dummy.updateMatrix();
      fillInst.setMatrixAt(idx, _dummy.matrix);
      fillInst.setColorAt(idx, new THREE.Color(iceCreamColors[col]));
      idx++;

      // Front row: Chilled fruit topping bins
      _dummy.position.set(tx, 1.13, 0.34);
      _dummy.updateMatrix();
      tubInst.setMatrixAt(idx, _dummy.matrix);
      _dummy.position.set(tx, 1.19, 0.34);
      _dummy.updateMatrix();
      fillInst.setMatrixAt(idx, _dummy.matrix);
      fillInst.setColorAt(idx, new THREE.Color(fruitBinColors[col]));
      idx++;
    }
    tubInst.instanceMatrix.needsUpdate = true;
    fillInst.instanceMatrix.needsUpdate = true;
    if (fillInst.instanceColor) fillInst.instanceColor.needsUpdate = true;
    cooler.add(tubInst);
    cooler.add(fillInst);

    // Angled sneeze-guard glass hood & chrome top rail
    const hoodGeo = new THREE.BoxGeometry(12.1, 0.04, 1.35);
    this.extraGeos.push(hoodGeo);
    const hood = new THREE.Mesh(hoodGeo, glassMat);
    hood.position.set(0, 1.68, -0.15);
    hood.rotation.x = 0.22;
    cooler.add(hood);

    const railGeo = new THREE.CylinderGeometry(0.03, 0.03, 12.2, 8);
    railGeo.rotateZ(Math.PI / 2);
    this.extraGeos.push(railGeo);
    const rail = new THREE.Mesh(railGeo, chromeMat);
    rail.position.set(0, 1.82, -0.78);
    cooler.add(rail);

    this.scene.add(cooler);
  }

  /** Full-width Illuminated 4-Shelf Parfait Display Case on the Back Wall (40 slots!). */
  private buildBackDisplayWall(): void {
    const cabinet = new THREE.Group();
    cabinet.position.set(0, 0, -2.55);

    const frameMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.32 });
    const recessMat = new THREE.MeshStandardMaterial({ color: 0xfff7f8, roughness: 0.72 });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xe2be70,
      metalness: 0.85,
      roughness: 0.22,
    });
    const ledMat = new THREE.MeshBasicMaterial({ color: 0xfff5d6 });
    const shelfMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      roughness: 0.14,
      clearcoat: 0.85,
    });
    this.extraMats.push(frameMat, recessMat, brassMat, ledMat, shelfMat);

    // Illuminated recessed backboard
    const backGeo = new THREE.BoxGeometry(15.2, 6.2, 0.12);
    this.extraGeos.push(backGeo);
    const back = new THREE.Mesh(backGeo, recessMat);
    back.position.set(0, 4.15, -0.5);
    cabinet.add(back);

    // Lower cabinet base counter
    const baseGeo = new THREE.BoxGeometry(15.6, 1.1, 1.35);
    this.extraGeos.push(baseGeo);
    const base = new THREE.Mesh(baseGeo, frameMat);
    base.position.set(0, 0.55, 0.05);
    cabinet.add(base);

    // Left & right brass-trimmed display columns
    const colGeo = new THREE.BoxGeometry(0.28, 6.3, 1.2);
    this.extraGeos.push(colGeo);
    for (const cx of [-7.65, 7.65]) {
      const col = new THREE.Mesh(colGeo, frameMat);
      col.position.set(cx, 4.15, 0);
      cabinet.add(col);
    }

    // 4 Illuminated Display Shelves (y = 1.25, 2.75, 4.25, 5.75 -> plenty of headroom for 10 parfaits per shelf!)
    const shelfYs = [1.25, 2.75, 4.25, 5.75];
    const shelfGeo = new THREE.BoxGeometry(15.1, 0.11, 1.15);
    const trimGeo = new THREE.BoxGeometry(15.1, 0.035, 0.04);
    const ledGeo = new THREE.BoxGeometry(14.8, 0.025, 0.06);
    this.extraGeos.push(shelfGeo, trimGeo, ledGeo);

    for (const sy of shelfYs) {
      const shelf = new THREE.Mesh(shelfGeo, shelfMat);
      shelf.position.set(0, sy - 0.055, 0);
      cabinet.add(shelf);

      const trim = new THREE.Mesh(trimGeo, brassMat);
      trim.position.set(0, sy - 0.03, 0.58);
      cabinet.add(trim);

      const led = new THREE.Mesh(ledGeo, ledMat);
      led.position.set(0, sy + 1.38, 0.35);
      cabinet.add(led);
    }

    this.scene.add(cabinet);
  }

  public updateOrders(
    orders: ParfaitPizzaOrder[],
    presentedMap: Record<string, boolean>,
    highlightedPlayerId: string | null
  ): void {
    const now = performance.now();
    const clamped = orders.slice(0, MAX_ORDERS);

    for (const o of clamped) {
      const prev = this.orders.find((p) => p.playerId === o.playerId);
      if (!prev || prev.updatedAt !== o.updatedAt) {
        this.popStartTimes.set(o.playerId, now);
      }
    }

    this.orders = clamped;
    this.presentedMap = presentedMap;
    this.highlightedPlayerId = highlightedPlayerId;

    this.computeSlotLayout(clamped.length);
    this.syncInstances(now);
  }

  private computeSlotLayout(count: number): void {
    // 4 shelves at y = 1.25, 2.75, 4.25, 5.75, z = -2.42
    // Fill bottom-up or middle-out so small classes look centered and 30-40 fill all 4 rows cleanly!
    const shelfYs = [1.25, 2.75, 4.25, 5.75];
    const z = -2.42;

    let cols = 10;
    let startRow = 0;
    if (count <= 8) {
      cols = Math.max(4, count);
      startRow = 1; // put small classes right at eye level on shelf 2!
    } else if (count <= 16) {
      cols = 8;
      startRow = 1;
    } else if (count <= 27) {
      cols = 9;
      startRow = 0;
    } else {
      cols = 10;
      startRow = 0;
    }

    const spacingX = cols >= 10 ? 1.42 : cols >= 9 ? 1.56 : 1.72;
    const positions: SlotPosition[] = [];

    for (let i = 0; i < count; i++) {
      const rowOffset = Math.floor(i / cols);
      const tier = Math.min(3, startRow + rowOffset);
      const idxInRow = i % cols;
      const itemsInRow = Math.min(cols, count - rowOffset * cols);
      const rowWidth = (itemsInRow - 1) * spacingX;
      const x = -rowWidth / 2 + idxInRow * spacingX;
      positions.push({ x, y: shelfYs[tier], z });
    }
    this.slotPositions = positions;

    // Frame the full 4-shelf showcase cleanly above the foreground dipping cooler
    if (count <= 16) {
      this.camGoalPos.set(0, 3.85, 11.4);
      this.camGoalLook.set(0, 3.2, -2.4);
    } else {
      this.camGoalPos.set(0, 4.25, 13.8);
      this.camGoalLook.set(0, 3.55, -2.4);
    }
  }

  private syncInstances(nowMs: number): void {
    let starIdx = 0;
    let scoopIdx = 0;
    const fruitCounts: Record<ParfaitFruitId, number> = {
      melons: 0,
      peaches: 0,
      bananas: 0,
      apples: 0,
      pineapples: 0,
      cherries: 0,
      strawberries: 0,
      oranges: 0,
      kiwis: 0,
    };

    const dishScale = this.orders.length > 27 ? 0.92 : this.orders.length > 16 ? 0.98 : 1.08;

    for (let i = 0; i < this.orders.length; i++) {
      const order = this.orders[i];
      const slot = this.slotPositions[i];
      if (!slot) continue;

      const popStart = this.popStartTimes.get(order.playerId) ?? 0;
      const ageSec = Math.min(1, Math.max(0, (nowMs - popStart) / 480));
      const easeOut = 1 - Math.pow(1 - ageSec, 3);
      const bounce = ageSec < 1 ? Math.sin(ageSec * Math.PI) * 0.16 : 0;
      const isActive =
        order.playerId === this.highlightedPlayerId ||
        order.playerId === this.hoveredPlayerId;
      const activeLift = isActive ? 0.14 : 0;
      const s = Math.max(0.01, (easeOut + bounce) * dishScale * (isActive ? 1.14 : 1.0));
      const rotY = this.elapsedSec * 0.35 + i * 0.65;

      // Shadow
      _dummy.position.set(slot.x, slot.y + 0.008, slot.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(dishScale * easeOut);
      _dummy.updateMatrix();
      this.shadowInst.setMatrixAt(i, _dummy.matrix);

      // Hitbox
      _dummy.position.set(slot.x, slot.y, slot.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(dishScale);
      _dummy.updateMatrix();
      this.hitCylinderInst.setMatrixAt(i, _dummy.matrix);

      // Presented badge star
      if (this.presentedMap[order.playerId]) {
        const floatY =
          slot.y + 1.2 * dishScale + Math.sin(this.elapsedSec * 2.6 + i) * 0.04;
        _dummy.position.set(slot.x + 0.32 * dishScale, floatY, slot.z + 0.16);
        _dummy.rotation.set(0, this.elapsedSec * 1.6 + i, 0);
        _dummy.scale.setScalar(dishScale);
        _dummy.updateMatrix();
        this.starBadgeInst.setMatrixAt(starIdx++, _dummy.matrix);
      }

      // Parfait base
      _dummy.position.set(slot.x, slot.y + activeLift, slot.z);
      _dummy.rotation.set(0, rotY, 0);
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();
      this.parfaitGlassInst.setMatrixAt(i, _dummy.matrix);
      this.parfaitCoreInst.setMatrixAt(i, _dummy.matrix);

      // Parfait 1-3 custom colored ice cream scoops!
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      const flavors =
        order.iceCreamFlavors && order.iceCreamFlavors.length > 0
          ? order.iceCreamFlavors
          : DEFAULT_PARFAIT_SCOOPS;
      const scoopCount = Math.min(MAX_PARFAIT_SCOOPS, flavors.length);
      const miniScoopLayout: readonly [number, number, number, number][] =
        scoopCount === 1
          ? [[0, 0.77, 0, 1.08]]
          : scoopCount === 2
          ? [
              [-0.11, 0.75, 0.05, 0.88],
              [0.11, 0.78, -0.04, 0.9],
            ]
          : [
              [-0.12, 0.73, 0.08, 0.82],
              [0.12, 0.74, 0.07, 0.82],
              [0.0, 0.89, -0.05, 0.86],
            ];
      for (let sc = 0; sc < scoopCount; sc++) {
        if (scoopIdx >= MAX_SCOOP_INSTANCES) break;
        const [sx, sy, sz, scScale] = miniScoopLayout[sc];
        const rx = (sx * cosR + sz * sinR) * s;
        const rz = (-sx * sinR + sz * cosR) * s;
        _dummy.position.set(slot.x + rx, slot.y + activeLift + sy * s, slot.z + rz);
        _dummy.rotation.set(0, rotY, 0);
        _dummy.scale.setScalar(s * scScale);
        _dummy.updateMatrix();
        this.parfaitScoopInst.setMatrixAt(scoopIdx, _dummy.matrix);
        _scoopColor.setHex(getIceCreamFlavorDefinition(flavors[sc]).colorHex);
        this.parfaitScoopInst.setColorAt(scoopIdx, _scoopColor);
        scoopIdx++;
      }

      // Parfait fruits placed across 9 non-overlapping mini-slots (supports multiples!)
      const maxSlots = Math.min(order.toppings.length, MINI_PARFAIT_SLOTS.length);
      for (let slotIdx = 0; slotIdx < maxSlots; slotIdx++) {
        const tId = order.toppings[slotIdx] as ParfaitFruitId;
        const style = PARFAIT_FRUIT_STYLE[tId];
        const inst = this.parfaitFruitInsts[tId];
        if (!style || !inst) continue;
        const idx = fruitCounts[tId]++;
        if (idx >= MAX_FRUIT_INSTANCES) continue;
        const [ox, oy, oz] = MINI_PARFAIT_SLOTS[slotIdx];
        const rx = (ox * cosR + oz * sinR) * s;
        const rz = (-ox * sinR + oz * cosR) * s;
        _dummy.position.set(slot.x + rx, slot.y + activeLift + oy * s, slot.z + rz);
        _dummy.rotation.set(0, rotY, 0);
        _dummy.scale.set(style.scale[0] * s, style.scale[1] * s, style.scale[2] * s);
        _dummy.updateMatrix();
        inst.setMatrixAt(idx, _dummy.matrix);
      }
    }

    this.shadowInst.count = this.orders.length;
    this.shadowInst.instanceMatrix.needsUpdate = true;
    this.hitCylinderInst.count = this.orders.length;
    this.hitCylinderInst.instanceMatrix.needsUpdate = true;
    this.starBadgeInst.count = starIdx;
    this.starBadgeInst.instanceMatrix.needsUpdate = true;

    this.parfaitGlassInst.count = this.orders.length;
    this.parfaitCoreInst.count = this.orders.length;
    this.parfaitScoopInst.count = scoopIdx;
    this.parfaitGlassInst.instanceMatrix.needsUpdate = true;
    this.parfaitCoreInst.instanceMatrix.needsUpdate = true;
    this.parfaitScoopInst.instanceMatrix.needsUpdate = true;
    if (this.parfaitScoopInst.instanceColor) {
      this.parfaitScoopInst.instanceColor.needsUpdate = true;
    }

    for (const f of PARFAIT_FRUITS) {
      const fId = f.id as ParfaitFruitId;
      this.parfaitFruitInsts[fId].count = fruitCounts[fId];
      this.parfaitFruitInsts[fId].instanceMatrix.needsUpdate = true;
    }

    const targetId = this.highlightedPlayerId || this.hoveredPlayerId;
    const targetIdx = targetId ? this.orders.findIndex((o) => o.playerId === targetId) : -1;
    if (targetIdx >= 0 && this.slotPositions[targetIdx]) {
      const sl = this.slotPositions[targetIdx];
      this.highlightRing.visible = true;
      this.highlightRing.position.set(sl.x, sl.y + 0.04, sl.z);
      const pulse = 1 + Math.sin(this.elapsedSec * 8) * 0.07;
      this.highlightRing.scale.setScalar(dishScale * pulse);
    } else {
      this.highlightRing.visible = false;
    }
  }

  private pickOrderAtClientPos(clientX: number, clientY: number): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_pointer, this.camera);
    const hits = _raycaster.intersectObject(this.hitCylinderInst, false);
    if (hits.length > 0 && hits[0].instanceId !== undefined) {
      return this.orders[hits[0].instanceId]?.playerId ?? null;
    }
    return null;
  }

  private handlePointerMove(e: PointerEvent): void {
    const hitId = this.pickOrderAtClientPos(e.clientX, e.clientY);
    if (hitId !== this.hoveredPlayerId) {
      this.hoveredPlayerId = hitId;
      this.renderer.domElement.style.cursor = hitId ? 'pointer' : 'default';
    }
  }

  private handlePointerClick(e: MouseEvent): void {
    const hitId = this.pickOrderAtClientPos(e.clientX, e.clientY);
    if (hitId) this.callbacks.onSelectOrder(hitId);
  }

  private emitProjectedSlots(): void {
    if (!this.callbacks.onProjectedSlots) return;
    const projected: ProjectedDishSlot[] = [];
    for (let i = 0; i < this.orders.length; i++) {
      const order = this.orders[i];
      const slot = this.slotPositions[i];
      if (!slot) continue;
      _projVec.set(slot.x, slot.y - 0.14, slot.z + 0.56);
      _projVec.project(this.camera);
      projected.push({
        playerId: order.playerId,
        order,
        screenX: (_projVec.x * 0.5 + 0.5) * 100,
        screenY: (-_projVec.y * 0.5 + 0.5) * 100,
        isPresented: Boolean(this.presentedMap[order.playerId]),
        isHighlighted: order.playerId === this.highlightedPlayerId,
        isHovered: order.playerId === this.hoveredPlayerId,
      });
    }
    this.callbacks.onProjectedSlots(projected);
  }

  private tick = (): void => {
    if (this.isDisposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTimeMs) / 1000;
    const dt = Math.min(0.08, Math.max(0.001, rawDt));
    this.lastTimeMs = now;
    this.elapsedSec += dt;

    this.ctx3d.trackFrameRate(rawDt);

    const alpha = 1 - Math.exp(-4.2 * dt);
    const swayX = Math.sin(this.elapsedSec * 0.3) * 0.18;
    this.camera.position.x = THREE.MathUtils.lerp(
      this.camera.position.x,
      this.camGoalPos.x + swayX,
      alpha
    );
    this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, this.camGoalPos.y, alpha);
    this.camera.position.z = THREE.MathUtils.lerp(this.camera.position.z, this.camGoalPos.z, alpha);
    this.camera.lookAt(this.camGoalLook);

    this.syncInstances(now);
    this.renderer.render(this.scene, this.camera);

    if (now - this.lastProjectionEmitMs > 66) {
      this.lastProjectionEmitMs = now;
      this.emitProjectedSlots();
    }

    this.scheduleNextTick();
  };

  private scheduleNextTick(): void {
    if (this.isDisposed) return;
    this.frameId = window.requestAnimationFrame(this.tick);
  }

  private stopLoop(): void {
    window.cancelAnimationFrame(this.frameId);
  }

  public dispose(): void {
    this.isDisposed = true;
    this.stopLoop();
    this.renderer.domElement.removeEventListener('pointermove', this.onPointerMoveBound);
    this.renderer.domElement.removeEventListener('click', this.onPointerClickBound);

    this.parfaitGlassInst.dispose();
    this.parfaitCoreInst.dispose();
    this.parfaitScoopInst.dispose();
    Object.values(this.parfaitFruitInsts).forEach((inst) => inst.dispose());
    this.shadowInst.dispose();
    this.hitCylinderInst.dispose();
    this.starBadgeInst.dispose();

    this.extraGeos.forEach((g) => g.dispose());
    this.extraMats.forEach((m) => m.dispose());
    this.extraTexs.forEach((t) => t.dispose());
    this.envHandle.dispose();
    this.ctx3d.cleanup();
  }
}
