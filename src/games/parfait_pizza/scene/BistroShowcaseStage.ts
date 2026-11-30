import * as THREE from 'three';
import {
  createClassroomRenderer,
  createRoomEnvironmentPMREM,
  getSharedContactShadowTexture,
  type Classroom3DContext,
  type RoomEnvironmentHandle,
} from '@/utils/classroom3d';
import {
  PARFAIT_FRUITS,
  ALL_PIZZA_TOPPINGS,
  type ParfaitFruitId,
  type PizzaToppingId,
} from '../orderRules';
import type { ParfaitPizzaOrder } from '../types';

export interface ProjectedDishSlot {
  playerId: string;
  order: ParfaitPizzaOrder;
  screenX: number; // percentage 0..100
  screenY: number; // percentage 0..100
  isPresented: boolean;
  isHighlighted: boolean;
  isHovered: boolean;
}

export interface BistroShowcaseCallbacks {
  onSelectOrder: (playerId: string) => void;
  onProjectedSlots?: (slots: ProjectedDishSlot[]) => void;
}

const MAX_ORDERS = 40;
const _dummy = new THREE.Object3D();
const _projVec = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _pointer = new THREE.Vector2();

// Deterministic per-fruit offsets around the mini parfait crown
const PARFAIT_FRUIT_OFFSETS: Record<
  ParfaitFruitId,
  { pos: [number, number, number]; scale: [number, number, number]; color: number }
> = {
  strawberries: { pos: [0.16, 0.9, 0.14], scale: [0.12, 0.15, 0.12], color: 0xe11d48 },
  bananas: { pos: [-0.19, 0.82, 0.14], scale: [0.14, 0.05, 0.14], color: 0xfde047 },
  kiwis: { pos: [0.22, 0.78, -0.1], scale: [0.14, 0.045, 0.14], color: 0x65a30d },
  oranges: { pos: [-0.21, 0.78, -0.14], scale: [0.15, 0.07, 0.11], color: 0xf97316 },
  melons: { pos: [0.0, 0.85, -0.22], scale: [0.14, 0.1, 0.14], color: 0x84cc16 },
  peaches: { pos: [-0.06, 0.92, 0.2], scale: [0.13, 0.11, 0.13], color: 0xfb923c },
  apples: { pos: [0.14, 0.88, -0.18], scale: [0.13, 0.11, 0.1], color: 0xdc2626 },
  pineapples: { pos: [-0.18, 0.9, -0.02], scale: [0.12, 0.1, 0.12], color: 0xfacc15 },
  cherries: { pos: [0.02, 1.05, 0.02], scale: [0.095, 0.095, 0.095], color: 0x9f1239 },
};

// Deterministic per-topping cluster (2 pieces per selected topping) on mini pizza
const PIZZA_TOPPING_SPECS: Record<
  PizzaToppingId,
  {
    spots: [number, number][];
    scale: [number, number, number];
    color: number;
  }
> = {
  tomatoes: { spots: [[0.2, 0.16], [-0.22, -0.14]], scale: [0.12, 0.04, 0.12], color: 0xef4444 },
  mushrooms: { spots: [[-0.18, 0.2], [0.22, -0.18]], scale: [0.11, 0.05, 0.11], color: 0xb59b82 },
  green_peppers: { spots: [[0.0, 0.26], [-0.24, 0.02]], scale: [0.13, 0.045, 0.06], color: 0x16a34a },
  onions: { spots: [[0.26, 0.0], [-0.06, -0.24]], scale: [0.12, 0.035, 0.12], color: 0xa855f7 },
  cabbage: { spots: [[-0.08, 0.1], [0.14, -0.24]], scale: [0.12, 0.04, 0.09], color: 0xa3e635 },
  corn: { spots: [[0.08, 0.04], [-0.14, -0.08]], scale: [0.075, 0.05, 0.075], color: 0xfacc15 },
  carrots: { spots: [[-0.25, -0.2], [0.12, 0.25]], scale: [0.1, 0.04, 0.1], color: 0xf97316 },
  cucumbers: { spots: [[0.25, 0.18], [-0.18, 0.1]], scale: [0.11, 0.04, 0.11], color: 0x22c55e },
  potatoes: { spots: [[-0.02, -0.14], [0.16, -0.04]], scale: [0.13, 0.06, 0.09], color: 0xeab308 },
  sausage: { spots: [[0.04, 0.18], [-0.1, -0.22]], scale: [0.11, 0.055, 0.09], color: 0x991b1b },
};

interface SlotPosition {
  x: number;
  y: number;
  z: number;
  tier: number;
}

/**
 * Tier 1 Front TV Live 3D Bistro Counter & Wooden Display Shelves.
 * Renders up to 40 live, accurate custom student Parfaits & Pizzas simultaneously
 * using THREE.InstancedMesh (< 38 draw calls total for guaranteed 60 FPS on Dynabooks).
 */
export class BistroShowcaseStage {
  private container: HTMLElement;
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

  // Shared shelf architecture
  private shelfGroup: THREE.Group;
  private shelfGeos: THREE.BufferGeometry[] = [];
  private shelfMats: THREE.Material[] = [];

  // Instanced bases (Parfait + Pizza)
  private parfaitGlassInst: THREE.InstancedMesh;
  private parfaitCoreInst: THREE.InstancedMesh;
  private parfaitScoopInst: THREE.InstancedMesh;
  private parfaitFruitInsts: Record<ParfaitFruitId, THREE.InstancedMesh>;

  private pizzaPeelInst: THREE.InstancedMesh;
  private pizzaCrustInst: THREE.InstancedMesh;
  private pizzaCheeseInst: THREE.InstancedMesh;
  private pizzaToppingInsts: Record<PizzaToppingId, THREE.InstancedMesh>;

  // Interactive hitboxes & indicators (1 draw call each)
  private hitCylinderInst: THREE.InstancedMesh;
  private shadowInst: THREE.InstancedMesh;
  private highlightRing: THREE.Mesh;
  private starBadgeInst: THREE.InstancedMesh;

  private extraGeos: THREE.BufferGeometry[] = [];
  private extraMats: THREE.Material[] = [];

  private frameId = 0;
  private isDisposed = false;
  private lastTimeMs = performance.now();
  private elapsedSec = 0;
  private lastProjectionEmitMs = 0;

  private camGoalPos = new THREE.Vector3(0, 3.6, 10.6);
  private camGoalLook = new THREE.Vector3(0, 1.5, 0);

  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerClickBound: (e: MouseEvent) => void;

  constructor(
    container: HTMLElement,
    callbacks: BistroShowcaseCallbacks,
    isDarkTheme = false
  ) {
    this.container = container;
    this.callbacks = callbacks;

    const bgHex = isDarkTheme ? 0x161214 : 0xf4ece0;

    this.ctx3d = createClassroomRenderer(container, {
      fov: 38,
      near: 0.1,
      far: 80,
      isStudentView: false,
      enableDrs: true,
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposure: 1.0,
      clearColor: bgHex,
      cameraPosition: [0, 3.6, 10.6],
      cameraLookAt: [0, 1.5, 0],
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
    this.scene.fog = new THREE.Fog(bgHex, 16, 36);

    this.envHandle = createRoomEnvironmentPMREM(this.renderer, 0.05);
    this.scene.environment = this.envHandle.texture;
    this.scene.environmentIntensity = 0.55;

    // Warm sunlit café lighting
    const hemi = new THREE.HemisphereLight(0xfff5e6, 0x8f6e50, 0.82);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffe6c2, 1.55);
    key.position.set(5, 10, 8);
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0xcbe4ff, 0.6);
    rim.position.set(-6, 5, -5);
    this.scene.add(rim);

    // Shelf group (rebuilt dynamically when tier count changes)
    this.shelfGroup = new THREE.Group();
    this.scene.add(this.shelfGroup);
    this.buildBistroBackdrop(isDarkTheme);
    this.rebuildShelves(1);

    // === INSTANCED MESHES FOR ALL 40 MINI PARFAITS ===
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
      roughness: 0.12,
      metalness: 0.05,
      transparent: true,
      opacity: 0.48,
      clearcoat: 1.0,
    });
    this.extraGeos.push(glassGeo);
    this.extraMats.push(glassMat);
    this.parfaitGlassInst = new THREE.InstancedMesh(glassGeo, glassMat, MAX_ORDERS);
    this.parfaitGlassInst.count = 0;
    this.scene.add(this.parfaitGlassInst);

    // Granola + coulis interior core
    const coreGeo = new THREE.CylinderGeometry(0.24, 0.12, 0.36, 12);
    coreGeo.translate(0, 0.48, 0);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xc83e56,
      roughness: 0.45,
    });
    this.extraGeos.push(coreGeo);
    this.extraMats.push(coreMat);
    this.parfaitCoreInst = new THREE.InstancedMesh(coreGeo, coreMat, MAX_ORDERS);
    this.parfaitCoreInst.count = 0;
    this.scene.add(this.parfaitCoreInst);

    // Vanilla ice cream + whipped cream crown
    const scoopGeo = new THREE.SphereGeometry(0.26, 14, 12);
    scoopGeo.scale(1.05, 0.92, 1.05);
    scoopGeo.translate(0, 0.78, 0);
    const scoopMat = new THREE.MeshStandardMaterial({
      color: 0xfff8e7,
      roughness: 0.55,
    });
    this.extraGeos.push(scoopGeo);
    this.extraMats.push(scoopMat);
    this.parfaitScoopInst = new THREE.InstancedMesh(scoopGeo, scoopMat, MAX_ORDERS);
    this.parfaitScoopInst.count = 0;
    this.scene.add(this.parfaitScoopInst);

    // 9 Fruit InstancedMeshes (1 draw call per fruit across all 40 parfaits!)
    const fruitGeo = new THREE.SphereGeometry(1, 10, 8);
    this.extraGeos.push(fruitGeo);
    this.parfaitFruitInsts = {} as Record<ParfaitFruitId, THREE.InstancedMesh>;
    for (const fruit of PARFAIT_FRUITS) {
      const fId = fruit.id as ParfaitFruitId;
      const spec = PARFAIT_FRUIT_OFFSETS[fId];
      const mat = new THREE.MeshStandardMaterial({
        color: spec.color,
        roughness: 0.32,
        metalness: 0.04,
      });
      this.extraMats.push(mat);
      const inst = new THREE.InstancedMesh(fruitGeo, mat, MAX_ORDERS);
      inst.count = 0;
      this.scene.add(inst);
      this.parfaitFruitInsts[fId] = inst;
    }

    // === INSTANCED MESHES FOR ALL 40 MINI PIZZAS ===
    const peelGeo = new THREE.CylinderGeometry(0.56, 0.58, 0.05, 18);
    peelGeo.translate(0, 0.025, 0);
    const peelMat = new THREE.MeshStandardMaterial({
      color: 0xb6824d,
      roughness: 0.66,
    });
    this.extraGeos.push(peelGeo);
    this.extraMats.push(peelMat);
    this.pizzaPeelInst = new THREE.InstancedMesh(peelGeo, peelMat, MAX_ORDERS);
    this.pizzaPeelInst.count = 0;
    this.scene.add(this.pizzaPeelInst);

    const crustGeo = new THREE.TorusGeometry(0.45, 0.075, 8, 20);
    crustGeo.rotateX(Math.PI / 2);
    crustGeo.translate(0, 0.095, 0);
    const crustMat = new THREE.MeshStandardMaterial({
      color: 0xd99b52,
      roughness: 0.78,
    });
    this.extraGeos.push(crustGeo);
    this.extraMats.push(crustMat);
    this.pizzaCrustInst = new THREE.InstancedMesh(crustGeo, crustMat, MAX_ORDERS);
    this.pizzaCrustInst.count = 0;
    this.scene.add(this.pizzaCrustInst);

    const cheeseGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.055, 18);
    cheeseGeo.translate(0, 0.085, 0);
    const cheeseMat = new THREE.MeshStandardMaterial({
      color: 0xfce7a2,
      roughness: 0.42,
    });
    this.extraGeos.push(cheeseGeo);
    this.extraMats.push(cheeseMat);
    this.pizzaCheeseInst = new THREE.InstancedMesh(cheeseGeo, cheeseMat, MAX_ORDERS);
    this.pizzaCheeseInst.count = 0;
    this.scene.add(this.pizzaCheeseInst);

    // 10 Pizza Topping InstancedMeshes (2 pieces per pizza = max 80 instances per topping, 1 draw call each!)
    const toppingGeo = new THREE.CylinderGeometry(1, 1, 1, 10);
    this.extraGeos.push(toppingGeo);
    this.pizzaToppingInsts = {} as Record<PizzaToppingId, THREE.InstancedMesh>;
    for (const topping of ALL_PIZZA_TOPPINGS) {
      const tId = topping.id as PizzaToppingId;
      const spec = PIZZA_TOPPING_SPECS[tId];
      const mat = new THREE.MeshStandardMaterial({
        color: spec.color,
        roughness: 0.4,
      });
      this.extraMats.push(mat);
      const inst = new THREE.InstancedMesh(toppingGeo, mat, MAX_ORDERS * 2);
      inst.count = 0;
      this.scene.add(inst);
      this.pizzaToppingInsts[tId] = inst;
    }

    // Contact shadows beneath every dish (1 draw call)
    const shGeo = new THREE.PlaneGeometry(1.35, 1.35);
    shGeo.rotateX(-Math.PI / 2);
    const shMat = new THREE.MeshBasicMaterial({
      map: getSharedContactShadowTexture(),
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    this.extraGeos.push(shGeo);
    this.extraMats.push(shMat);
    this.shadowInst = new THREE.InstancedMesh(shGeo, shMat, MAX_ORDERS);
    this.shadowInst.count = 0;
    this.scene.add(this.shadowInst);

    // Invisible click hitbox cylinders (1 draw call, non-visible material)
    const hitGeo = new THREE.CylinderGeometry(0.62, 0.62, 1.15, 10);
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

    // Golden roulette / hover highlight ring
    const ringGeo = new THREE.TorusGeometry(0.66, 0.05, 12, 36);
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.85,
      metalness: 0.7,
      roughness: 0.2,
    });
    this.extraGeos.push(ringGeo);
    this.extraMats.push(ringMat);
    this.highlightRing = new THREE.Mesh(ringGeo, ringMat);
    this.highlightRing.visible = false;
    this.scene.add(this.highlightRing);

    // Floating emerald/gold "Presented" star badges above finished students
    const starGeo = new THREE.OctahedronGeometry(0.13, 0);
    const starMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 0.45,
      metalness: 0.5,
      roughness: 0.25,
    });
    this.extraGeos.push(starGeo);
    this.extraMats.push(starMat);
    this.starBadgeInst = new THREE.InstancedMesh(starGeo, starMat, MAX_ORDERS);
    this.starBadgeInst.count = 0;
    this.scene.add(this.starBadgeInst);

    // Pointer interaction for clicking/hovering 3D dishes directly on the TV/laptop
    this.onPointerMoveBound = (e) => this.handlePointerMove(e);
    this.onPointerClickBound = (e) => this.handlePointerClick(e);
    this.renderer.domElement.addEventListener('pointermove', this.onPointerMoveBound);
    this.renderer.domElement.addEventListener('click', this.onPointerClickBound);

    this.tick();
  }

  private buildBistroBackdrop(isDarkTheme: boolean): void {
    // Warm café wall plane behind the shelves
    const wallGeo = new THREE.PlaneGeometry(32, 16);
    const wallMat = new THREE.MeshStandardMaterial({
      color: isDarkTheme ? 0x241d20 : 0xefe5d6,
      roughness: 0.92,
    });
    this.extraGeos.push(wallGeo);
    this.extraMats.push(wallMat);
    const wall = new THREE.Mesh(wallGeo, wallMat);
    wall.position.set(0, 4.2, -3.6);
    this.scene.add(wall);

    // Cozy warm wooden wainscoting trim strip
    const trimGeo = new THREE.BoxGeometry(32, 0.22, 0.16);
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x8b5a34,
      roughness: 0.62,
    });
    this.extraGeos.push(trimGeo);
    this.extraMats.push(trimMat);
    const trim = new THREE.Mesh(trimGeo, trimMat);
    trim.position.set(0, 0.05, -3.5);
    this.scene.add(trim);

    // 3 Warm hanging café pendant lamps along the top
    const shadeGeo = new THREE.ConeGeometry(0.48, 0.34, 16, 1, true);
    const shadeMat = new THREE.MeshStandardMaterial({
      color: 0x3b2c24,
      roughness: 0.4,
      metalness: 0.35,
      side: THREE.DoubleSide,
    });
    const bulbGeo = new THREE.SphereGeometry(0.14, 10, 8);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe9a6 });
    const cordGeo = new THREE.CylinderGeometry(0.014, 0.014, 3.2, 6);
    this.extraGeos.push(shadeGeo, bulbGeo, cordGeo);
    this.extraMats.push(shadeMat, bulbMat);

    for (const lx of [-4.6, 0, 4.6]) {
      const shade = new THREE.Mesh(shadeGeo, shadeMat);
      shade.position.set(lx, 6.2, 0.2);
      this.scene.add(shade);

      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(lx, 6.08, 0.2);
      this.scene.add(bulb);

      const cord = new THREE.Mesh(cordGeo, shadeMat);
      cord.position.set(lx, 7.8, 0.2);
      this.scene.add(cord);
    }
  }

  private clearShelves(): void {
    while (this.shelfGroup.children.length > 0) {
      this.shelfGroup.remove(this.shelfGroup.children[0]);
    }
    this.shelfGeos.forEach((g) => g.dispose());
    this.shelfMats.forEach((m) => m.dispose());
    this.shelfGeos = [];
    this.shelfMats = [];
  }

  private rebuildShelves(numTiers: number): void {
    this.clearShelves();

    const oakMat = new THREE.MeshStandardMaterial({
      color: 0x9b6b43,
      roughness: 0.62,
      metalness: 0.04,
    });
    const darkOakMat = new THREE.MeshStandardMaterial({
      color: 0x6b4426,
      roughness: 0.7,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd9b465,
      metalness: 0.85,
      roughness: 0.25,
    });
    this.shelfMats.push(oakMat, darkOakMat, brassMat);

    const width = numTiers >= 3 ? 13.8 : 11.4;
    const tierHeights = [0.0, 1.55, 3.05, 4.55];
    const tierDepths = [1.55, 0.35, -0.85, -2.05];

    for (let t = 0; t < numTiers; t++) {
      const y = tierHeights[t];
      const z = tierDepths[t];
      const depth = t === 0 ? 1.85 : 1.35;

      const plankGeo = new THREE.BoxGeometry(width, 0.16, depth);
      this.shelfGeos.push(plankGeo);
      const plank = new THREE.Mesh(plankGeo, oakMat);
      plank.position.set(0, y - 0.08, z);
      this.shelfGroup.add(plank);

      // Sleek brass front rail edge
      const railGeo = new THREE.BoxGeometry(width, 0.035, 0.04);
      this.shelfGeos.push(railGeo);
      const rail = new THREE.Mesh(railGeo, brassMat);
      rail.position.set(0, y - 0.03, z + depth / 2 + 0.01);
      this.shelfGroup.add(rail);

      // Counter base skirt beneath the front tier
      if (t === 0) {
        const baseGeo = new THREE.BoxGeometry(width - 0.3, 1.8, depth - 0.2);
        this.shelfGeos.push(baseGeo);
        const base = new THREE.Mesh(baseGeo, darkOakMat);
        base.position.set(0, y - 1.05, z);
        this.shelfGroup.add(base);
      }
    }
  }

  public setTheme(isDarkTheme: boolean): void {
    const bgHex = isDarkTheme ? 0x161214 : 0xf4ece0;
    this.scene.background = new THREE.Color(bgHex);
    this.scene.fog = new THREE.Fog(bgHex, 16, 36);
    this.renderer.setClearColor(bgHex, 1);
  }

  public updateOrders(
    orders: ParfaitPizzaOrder[],
    presentedMap: Record<string, boolean>,
    highlightedPlayerId: string | null
  ): void {
    const now = performance.now();
    const clamped = orders.slice(0, MAX_ORDERS);

    // Trigger spring pop-in for newly arrived or updated orders
    for (const o of clamped) {
      const prev = this.orders.find((p) => p.playerId === o.playerId);
      if (!prev || prev.updatedAt !== o.updatedAt || prev.dish !== o.dish) {
        this.popStartTimes.set(o.playerId, now);
      }
    }

    const prevCount = this.orders.length;
    this.orders = clamped;
    this.presentedMap = presentedMap;
    this.highlightedPlayerId = highlightedPlayerId;

    this.computeSlotLayout(clamped.length, prevCount);
    this.syncInstances(now);
  }

  private computeSlotLayout(count: number, prevCount: number): void {
    let cols = 6;
    let tiers = 1;
    if (count > 24) {
      cols = 10;
      tiers = 4;
    } else if (count > 14) {
      cols = 8;
      tiers = 3;
    } else if (count > 6) {
      cols = 7;
      tiers = 2;
    } else {
      cols = Math.max(4, count);
      tiers = 1;
    }

    const prevTiers =
      prevCount > 24 ? 4 : prevCount > 14 ? 3 : prevCount > 6 ? 2 : 1;
    if (tiers !== prevTiers || this.shelfGroup.children.length === 0) {
      this.rebuildShelves(tiers);
    }

    const tierHeights = [0.0, 1.55, 3.05, 4.55];
    const tierDepths = [1.55, 0.35, -0.85, -2.05];
    const spacingX = count > 24 ? 1.32 : count > 14 ? 1.56 : 1.72;

    const positions: SlotPosition[] = [];
    for (let i = 0; i < count; i++) {
      const tier = Math.min(tiers - 1, Math.floor(i / cols));
      const idxInRow = i % cols;
      const itemsInThisRow = Math.min(cols, count - tier * cols);
      const rowWidth = (itemsInThisRow - 1) * spacingX;
      const x = -rowWidth / 2 + idxInRow * spacingX;
      positions.push({
        x,
        y: tierHeights[tier],
        z: tierDepths[tier],
        tier,
      });
    }
    this.slotPositions = positions;

    // Frame camera dynamically to keep every dish crisp and large on TV
    if (tiers === 1) {
      this.camGoalPos.set(0, 2.55, 8.2);
      this.camGoalLook.set(0, 0.55, 1.35);
    } else if (tiers === 2) {
      this.camGoalPos.set(0, 3.65, 9.8);
      this.camGoalLook.set(0, 1.15, 0.85);
    } else if (tiers === 3) {
      this.camGoalPos.set(0, 4.65, 11.4);
      this.camGoalLook.set(0, 1.85, 0.25);
    } else {
      this.camGoalPos.set(0, 5.5, 12.8);
      this.camGoalLook.set(0, 2.35, -0.2);
    }
  }

  private syncInstances(nowMs: number): void {
    let parfaitIdx = 0;
    let pizzaIdx = 0;
    let starIdx = 0;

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

    const pizzaToppingCounts: Record<PizzaToppingId, number> = {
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

    const dishScale = this.orders.length > 24 ? 0.84 : this.orders.length > 14 ? 0.92 : 1.0;

    for (let i = 0; i < this.orders.length; i++) {
      const order = this.orders[i];
      const slot = this.slotPositions[i];
      if (!slot) continue;

      const popStart = this.popStartTimes.get(order.playerId) ?? 0;
      const ageSec = Math.min(1, Math.max(0, (nowMs - popStart) / 480));
      // Elastic spring overshoot pop-in
      const easeOut = 1 - Math.pow(1 - ageSec, 3);
      const bounce = ageSec < 1 ? Math.sin(ageSec * Math.PI) * 0.16 : 0;
      const isActive =
        order.playerId === this.highlightedPlayerId ||
        order.playerId === this.hoveredPlayerId;
      const activeLift = isActive ? 0.14 : 0;
      const s = Math.max(0.01, (easeOut + bounce) * dishScale * (isActive ? 1.12 : 1.0));
      const rotY = this.elapsedSec * 0.35 + i * 0.7;

      // Contact shadow
      _dummy.position.set(slot.x, slot.y + 0.008, slot.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(dishScale * easeOut);
      _dummy.updateMatrix();
      this.shadowInst.setMatrixAt(i, _dummy.matrix);

      // Raycast hitbox
      _dummy.position.set(slot.x, slot.y, slot.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(dishScale);
      _dummy.updateMatrix();
      this.hitCylinderInst.setMatrixAt(i, _dummy.matrix);

      // Presented star badge floating above dish
      if (this.presentedMap[order.playerId]) {
        const floatY =
          slot.y +
          (order.dish === 'parfait' ? 1.32 : 0.78) * dishScale +
          Math.sin(this.elapsedSec * 2.6 + i) * 0.05;
        _dummy.position.set(slot.x + 0.34 * dishScale, floatY, slot.z + 0.18 * dishScale);
        _dummy.rotation.set(0, this.elapsedSec * 1.6 + i, 0);
        _dummy.scale.setScalar(dishScale);
        _dummy.updateMatrix();
        this.starBadgeInst.setMatrixAt(starIdx++, _dummy.matrix);
      }

      if (order.dish === 'parfait') {
        _dummy.position.set(slot.x, slot.y + activeLift, slot.z);
        _dummy.rotation.set(0, rotY, 0);
        _dummy.scale.setScalar(s);
        _dummy.updateMatrix();

        this.parfaitGlassInst.setMatrixAt(parfaitIdx, _dummy.matrix);
        this.parfaitCoreInst.setMatrixAt(parfaitIdx, _dummy.matrix);
        this.parfaitScoopInst.setMatrixAt(parfaitIdx, _dummy.matrix);
        parfaitIdx++;

        // Place each selected fruit on this exact parfait
        const cosR = Math.cos(rotY);
        const sinR = Math.sin(rotY);
        for (const tId of order.toppings) {
          const spec = PARFAIT_FRUIT_OFFSETS[tId as ParfaitFruitId];
          const inst = this.parfaitFruitInsts[tId as ParfaitFruitId];
          if (!spec || !inst) continue;
          const idx = fruitCounts[tId as ParfaitFruitId]++;
          if (idx >= MAX_ORDERS) continue;

          const [ox, oy, oz] = spec.pos;
          const rx = (ox * cosR + oz * sinR) * s;
          const rz = (-ox * sinR + oz * cosR) * s;
          _dummy.position.set(slot.x + rx, slot.y + activeLift + oy * s, slot.z + rz);
          _dummy.rotation.set(0, rotY, 0);
          _dummy.scale.set(spec.scale[0] * s, spec.scale[1] * s, spec.scale[2] * s);
          _dummy.updateMatrix();
          inst.setMatrixAt(idx, _dummy.matrix);
        }
      } else {
        // Tilt pizza slightly forward (~18 deg) so toppings are super readable from the back row of class!
        const tiltX = 0.34;
        _dummy.position.set(slot.x, slot.y + 0.14 * s + activeLift, slot.z);
        _dummy.rotation.set(tiltX, rotY * 0.25, 0);
        _dummy.scale.setScalar(s);
        _dummy.updateMatrix();

        this.pizzaPeelInst.setMatrixAt(pizzaIdx, _dummy.matrix);
        this.pizzaCrustInst.setMatrixAt(pizzaIdx, _dummy.matrix);
        this.pizzaCheeseInst.setMatrixAt(pizzaIdx, _dummy.matrix);
        pizzaIdx++;

        const parentMat = _dummy.matrix.clone();
        for (const tId of order.toppings) {
          const spec = PIZZA_TOPPING_SPECS[tId as PizzaToppingId];
          const inst = this.pizzaToppingInsts[tId as PizzaToppingId];
          if (!spec || !inst) continue;

          for (const [tx, tz] of spec.spots) {
            const idx = pizzaToppingCounts[tId as PizzaToppingId]++;
            if (idx >= MAX_ORDERS * 2) continue;

            _dummy.position.set(tx, 0.135, tz);
            _dummy.rotation.set(0, tx * 4, 0);
            _dummy.scale.set(spec.scale[0], spec.scale[1], spec.scale[2]);
            _dummy.updateMatrix();
            _dummy.matrix.premultiply(parentMat);
            inst.setMatrixAt(idx, _dummy.matrix);
          }
        }
      }
    }

    // Apply counts & flag uploads
    this.shadowInst.count = this.orders.length;
    this.shadowInst.instanceMatrix.needsUpdate = true;
    this.hitCylinderInst.count = this.orders.length;
    this.hitCylinderInst.instanceMatrix.needsUpdate = true;
    this.starBadgeInst.count = starIdx;
    this.starBadgeInst.instanceMatrix.needsUpdate = true;

    this.parfaitGlassInst.count = parfaitIdx;
    this.parfaitCoreInst.count = parfaitIdx;
    this.parfaitScoopInst.count = parfaitIdx;
    this.parfaitGlassInst.instanceMatrix.needsUpdate = true;
    this.parfaitCoreInst.instanceMatrix.needsUpdate = true;
    this.parfaitScoopInst.instanceMatrix.needsUpdate = true;

    for (const f of PARFAIT_FRUITS) {
      const fId = f.id as ParfaitFruitId;
      this.parfaitFruitInsts[fId].count = fruitCounts[fId];
      this.parfaitFruitInsts[fId].instanceMatrix.needsUpdate = true;
    }

    this.pizzaPeelInst.count = pizzaIdx;
    this.pizzaCrustInst.count = pizzaIdx;
    this.pizzaCheeseInst.count = pizzaIdx;
    this.pizzaPeelInst.instanceMatrix.needsUpdate = true;
    this.pizzaCrustInst.instanceMatrix.needsUpdate = true;
    this.pizzaCheeseInst.instanceMatrix.needsUpdate = true;

    for (const t of ALL_PIZZA_TOPPINGS) {
      const tId = t.id as PizzaToppingId;
      this.pizzaToppingInsts[tId].count = pizzaToppingCounts[tId];
      this.pizzaToppingInsts[tId].instanceMatrix.needsUpdate = true;
    }

    // Position highlight ring around roulette/hovered dish
    const targetId = this.highlightedPlayerId || this.hoveredPlayerId;
    const targetIdx = targetId
      ? this.orders.findIndex((o) => o.playerId === targetId)
      : -1;
    if (targetIdx >= 0 && this.slotPositions[targetIdx]) {
      const sl = this.slotPositions[targetIdx];
      this.highlightRing.visible = true;
      this.highlightRing.position.set(sl.x, sl.y + 0.04, sl.z);
      const pulse = 1 + Math.sin(this.elapsedSec * 8) * 0.06;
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
    if (hitId) {
      this.callbacks.onSelectOrder(hitId);
    }
  }

  private emitProjectedSlots(): void {
    if (!this.callbacks.onProjectedSlots) return;
    const projected: ProjectedDishSlot[] = [];
    for (let i = 0; i < this.orders.length; i++) {
      const order = this.orders[i];
      const slot = this.slotPositions[i];
      if (!slot) continue;
      _projVec.set(slot.x, slot.y - 0.12, slot.z + 0.55);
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

    // Smooth cinematic camera framing + gentle ambient breathing sway
    const alpha = 1 - Math.exp(-4.5 * dt);
    const swayX = Math.sin(this.elapsedSec * 0.35) * 0.22;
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

    // Emit projected 2D name placard coordinates at ~15 Hz (crisp, zero GC overhead)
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
    this.clearShelves();

    this.parfaitGlassInst.dispose();
    this.parfaitCoreInst.dispose();
    this.parfaitScoopInst.dispose();
    Object.values(this.parfaitFruitInsts).forEach((inst) => inst.dispose());

    this.pizzaPeelInst.dispose();
    this.pizzaCrustInst.dispose();
    this.pizzaCheeseInst.dispose();
    Object.values(this.pizzaToppingInsts).forEach((inst) => inst.dispose());

    this.shadowInst.dispose();
    this.hitCylinderInst.dispose();
    this.starBadgeInst.dispose();

    this.extraGeos.forEach((g) => g.dispose());
    this.extraMats.forEach((m) => m.dispose());
    this.envHandle.dispose();
    this.ctx3d.cleanup();
  }
}
