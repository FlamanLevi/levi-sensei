import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  createClassroomRenderer,
  createRoomEnvironmentPMREM,
  getCappedAnisotropy,
  type Classroom3DContext,
  type RoomEnvironmentHandle,
} from '@/utils/classroom3d';
import {
  DEFAULT_BURGER_CONFIG,
  DEFAULT_PARFAIT_SCOOPS,
  type BurgerConfig,
  type DishType,
  type IceCreamFlavorId,
  type ParfaitFruitId,
  type PizzaToppingId,
  type ToppingId,
} from '../orderRules';
import {
  CULINARY_METER_SCALE,
  createStudioTextures,
  type StudioTextureLibrary,
} from './textures';
import {
  buildParfaitRig,
  type ParfaitRig,
  type ParfaitScoopHandle,
  type ParfaitSlotHandle,
} from './parfaitBuilder';
import { buildPizzaRig, type PizzaRig, type PizzaSlotHandle } from './pizzaBuilder';
import { buildBurgerRig, type BurgerRig } from './burgerBuilder';
import {
  buildParfaitHeroGarnishes,
  buildPizzaHeroGarnishes,
  createHeroFlourishController,
  type HeroFlourishController,
} from './heroFlourishes';
import {
  buildHeroEnvironments,
  type HeroEnvironmentHandle,
} from './heroEnvironments';
import {
  loadRapier,
  PizzaPhysicsWorld,
  type PizzaDropMode,
  type RapierModule,
} from './pizzaPhysics';
import { ParfaitPhysicsWorld } from './parfaitPhysics';
import { BurgerPhysicsWorld, type BurgerLayerSpec } from './burgerPhysics';

export type { PizzaDropMode } from './pizzaPhysics';
export type StageMode = 'select' | 'customize' | 'finalized';
export type CameraPreset = 'hero' | 'top';

export interface StageState {
  stageMode: StageMode;
  dish: DishType;
  selectedToppings: readonly ToppingId[];
  /** Student/teacher chosen 1-3 parfait ice cream scoop flavors (defaults to ['vanilla'] if omitted). */
  selectedIceCream?: readonly IceCreamFlavorId[];
  /** Custom burger diner meal configuration. */
  burgerConfig?: BurgerConfig;
  /** Whether the toasted sesame top bun is placed (true on Step 3 & Finalized/Hero). */
  burgerShowTopBun?: boolean;
  /** Whether the diner tray & side/drink combo are visible (true on Step 3 & Finalized/Hero). */
  burgerShowTray?: boolean;
  /** Hero-only Exploded View toggle separating every burger layer vertically! */
  burgerExploded?: boolean;
  isRotating: boolean;
  cameraPreset: CameraPreset;
  hoverDish: DishType | null;
  studentName?: string;
  pizzaDropMode?: PizzaDropMode;
  /** Optional baked mozzarella visibility multiplier (0..1, defaults to 1.0). */
  bakedCheeseOpacity?: number;
}

export const PIZZA_TOSS_COOLDOWN_SEC = 2.6;

export interface CulinaryStageOptions {
  isStudentView?: boolean;
  heroMode?: boolean;
  isDarkTheme?: boolean;
  hidePennantFlag?: boolean;
  onPizzaJostled?: () => void;
  onPizzaTossStateChange?: (isCoolingDown: boolean) => void;
  onParfaitJiggled?: () => void;
  onBurgerSquished?: () => void;
}

const STUDIO_BG_LIGHT = 0xe8e2d8;
const STUDIO_BG_HERO_PARFAIT = 0xf4f7fb;
const STUDIO_BG_HERO_PIZZA = 0x1d1715;
const STUDIO_BG_HERO_BURGER = 0xf4ede4;
const STUDIO_BG_DARK = 0x121622;

// Pre-allocated scratch vectors outside render loop (zero GC churn)
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2();

export class CulinaryStage {
  private container: HTMLElement;
  private ctx3d: Classroom3DContext;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private envHandle: RoomEnvironmentHandle;
  private textures: StudioTextureLibrary;
  private parfaitRig: ParfaitRig;
  private pizzaRig: PizzaRig;
  private burgerRig: BurgerRig;
  private pizzaPhysics: PizzaPhysicsWorld | null = null;
  private parfaitPhysics: ParfaitPhysicsWorld | null = null;
  private burgerPhysics: BurgerPhysicsWorld | null = null;
  private lastBurgerLayerSpecs: BurgerLayerSpec[] = [];
  private burgerExplodedProgress = 0;
  private burgerSquishCooldown = 0;
  private parfaitTurntable: THREE.Group;
  private pizzaTurntable: THREE.Group;
  private burgerTurntable: THREE.Group;
  private heroFlourish: HeroFlourishController | null = null;
  private heroEnv: HeroEnvironmentHandle | null = null;
  private heroGarnishDisposers: (() => void)[] = [];
  private extraGeos: THREE.BufferGeometry[] = [];
  private extraMats: THREE.Material[] = [];

  private heroMode: boolean;
  private onPizzaJostled?: () => void;
  private onPizzaTossStateChange?: (isCoolingDown: boolean) => void;
  private onParfaitJiggled?: () => void;
  private onBurgerSquished?: () => void;
  private state: StageState;
  private frameId = 0;
  private isDisposed = false;
  private lastTimeMs = performance.now();
  private elapsedSec = 0;
  private hasCameraGoal = false;
  private userDragging = false;
  private projectileThrowCount = 0;

  // Dramatic chef peel toss recoil & 2.6s settle-guarded cooldown (Builder mode only)
  private peelJostleTimer = 0;
  private tossCooldownTimer = 0;
  private tossMaxLockTimer = 0;
  private isTossLocked = false;
  // Playful whipped-cream jiggle recoil & quick cooldown (Parfait Builder only)
  private parfaitJiggleTimer = 0;
  private parfaitJiggleCooldown = 0;
  private pointerDownPos = { x: 0, y: 0, time: 0 };
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;

  // Dramatic oven slide-out progress for Hero Pizza reveal (0 = inside glowing oven, 1 = pulled halfway out!)
  private pizzaOvenSlideProgress = 1;

  // Topping highlight pulse (Hero Spotlight interactive teaching tool)
  private pulsedToppingId: ToppingId | null = null;
  private pulseTimer = 0;
  private whippedPeakProgress = 1;
  private activeScoopCount = 1;

  constructor(
    container: HTMLElement,
    initialState: StageState,
    options: CulinaryStageOptions = {}
  ) {
    this.container = container;
    this.state = { ...initialState };
    this.heroMode = Boolean(options.heroMode);
    this.onPizzaJostled = options.onPizzaJostled;
    this.onPizzaTossStateChange = options.onPizzaTossStateChange;
    this.onParfaitJiggled = options.onParfaitJiggled;
    this.onBurgerSquished = options.onBurgerSquished;
    this.onPointerDownBound = (e) => this.handleCanvasPointerDown(e);
    this.onPointerUpBound = (e) => this.handleCanvasPointerUp(e);

    const bgHex = this.heroMode
      ? initialState.dish === 'parfait'
        ? STUDIO_BG_HERO_PARFAIT
        : initialState.dish === 'burger'
        ? STUDIO_BG_HERO_BURGER
        : STUDIO_BG_HERO_PIZZA
      : options.isDarkTheme
      ? STUDIO_BG_DARK
      : STUDIO_BG_LIGHT;

    const S = CULINARY_METER_SCALE;

    // 1. Centralized Classroom Renderer (enforces GEMINI.md WebGL budgets & Adaptive DRS)
    this.ctx3d = createClassroomRenderer(container, {
      fov: this.heroMode ? 36 : 36,
      near: 0.01,
      far: 15,
      isStudentView: options.isStudentView ?? !this.heroMode,
      enableDrs: true,
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposure: this.heroMode ? 1.04 : 0.95,
      clearColor: bgHex,
      onContextLost: () => this.stopLoop(),
      onContextRestored: () => {
        this.lastTimeMs = performance.now();
        this.scheduleNextTick();
      },
    });

    this.renderer = this.ctx3d.renderer;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.camera = this.ctx3d.camera;

    // 2. Scene, horizon-matched fog, and studio RoomEnvironment IBL
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(bgHex);
    this.scene.fog = new THREE.Fog(
      bgHex,
      (this.heroMode ? 14 : 13) * S,
      (this.heroMode ? 32 : 30) * S
    );

    this.envHandle = createRoomEnvironmentPMREM(this.renderer, 0.04);
    this.scene.environment = this.envHandle.texture;
    this.scene.environmentIntensity = this.heroMode ? 0.68 : 0.54;

    // 3. OrbitControls (true real-world meter distances)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enablePan = false;
    this.controls.enableDamping = !this.ctx3d.gpuProfile.isSoftware;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 3.2 * S;
    this.controls.maxDistance = 12.5 * S;
    this.controls.minPolarAngle = 0.12;
    this.controls.maxPolarAngle = Math.PI * 0.46;

    this.controls.addEventListener('start', () => {
      this.userDragging = true;
      this.hasCameraGoal = false;
    });
    this.controls.addEventListener('end', () => {
      this.userDragging = false;
    });

    // 4. Lighting Rig
    const hemiLight = new THREE.HemisphereLight(
      this.heroMode ? 0xfff8ee : 0xe4effc,
      this.heroMode ? 0x6b5748 : 0x9c8973,
      this.heroMode ? 0.78 : 0.65
    );
    hemiLight.position.set(0, 12 * S, 0);
    this.scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(
      this.heroMode ? 0xffe9cc : 0xffe9ca,
      this.heroMode ? 1.85 : 1.65
    );
    keyLight.position.set(4.6 * S, 8.8 * S, 5.2 * S);
    if (this.ctx3d.gpuProfile.enableDynamicShadows) {
      keyLight.castShadow = true;
      const res = Math.min(1024, this.ctx3d.gpuProfile.shadowMapRes || 1024);
      keyLight.shadow.mapSize.set(res, res);
      keyLight.shadow.camera.near = 1.0 * S;
      keyLight.shadow.camera.far = 22 * S;
      keyLight.shadow.camera.left = -5.5 * S;
      keyLight.shadow.camera.right = 5.5 * S;
      keyLight.shadow.camera.top = 5.5 * S;
      keyLight.shadow.camera.bottom = -5.5 * S;
      keyLight.shadow.bias = -0.0002;
      keyLight.shadow.normalBias = 0.002;
    }
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(
      this.heroMode ? 0xbbe0ff : 0xcfe4ff,
      this.heroMode ? 0.95 : 0.72
    );
    rimLight.position.set(-5.2 * S, 4.8 * S, -5.0 * S);
    this.scene.add(rimLight);

    // 5. Procedural Textures & Environment
    const aniso = getCappedAnisotropy(this.renderer, this.ctx3d.gpuProfile);
    this.textures = createStudioTextures(aniso);

    if (this.heroMode) {
      this.heroEnv = buildHeroEnvironments(aniso);
      this.scene.add(this.heroEnv.parfaitGroup);
      this.scene.add(this.heroEnv.pizzaKitchenGroup);
      this.scene.add(this.heroEnv.burgerDinerGroup);
      this.heroEnv.update(0, initialState.dish);
    } else {
      this.buildTabletop();
    }

    // 6. Composite 3D Parfait, Pizza & Burger Turntables (true real-world meters)
    this.parfaitTurntable = new THREE.Group();
    this.pizzaTurntable = new THREE.Group();
    this.burgerTurntable = new THREE.Group();

    const parfaitPedestal = this.buildOakTurntable(1.74 * S, (this.heroMode ? 0.24 : 0.16) * S);
    this.parfaitTurntable.add(parfaitPedestal);
    this.parfaitRig = buildParfaitRig(this.textures, this.ctx3d.gpuProfile.isSoftware);
    this.parfaitRig.root.position.y = (this.heroMode ? 0.24 : 0.16) * S;
    this.parfaitTurntable.add(this.parfaitRig.root);

    // In Hero Pizza mode, the pizza rests directly on its wooden peel pulled halfway out of the stone oven!
    if (!this.heroMode) {
      const pizzaPedestal = this.buildOakTurntable(2.26 * S, 0.14 * S);
      this.pizzaTurntable.add(pizzaPedestal);
    }
    this.pizzaRig = buildPizzaRig(this.textures);
    this.pizzaRig.root.position.y = (this.heroMode ? 0.02 : 0.14) * S;
    this.pizzaTurntable.add(this.pizzaRig.root);

    this.burgerRig = buildBurgerRig(this.textures);
    this.burgerRig.root.position.y = 0.01 * S;
    this.burgerTurntable.add(this.burgerRig.root);

    // 7. Attach "Depachika Gourmet" & "Artisan Brick-Oven" Hero Upgrades on Front TV Spotlight
    if (this.heroMode) {
      const parfaitHero = buildParfaitHeroGarnishes();
      this.parfaitRig.root.add(parfaitHero.group);
      this.heroGarnishDisposers.push(parfaitHero.dispose);

      const pizzaHero = buildPizzaHeroGarnishes();
      this.pizzaRig.root.add(pizzaHero.group);
      this.heroGarnishDisposers.push(pizzaHero.dispose);

      this.heroFlourish = createHeroFlourishController(Boolean(options.hidePennantFlag));
      this.scene.add(this.heroFlourish.root);
      this.heroFlourish.setBanner(initialState.studentName || 'Chef', initialState.dish);

      if (initialState.dish === 'pizza') {
        this.pizzaOvenSlideProgress = 0;
      }
    }

    this.scene.add(this.parfaitTurntable);
    this.scene.add(this.pizzaTurntable);
    this.scene.add(this.burgerTurntable);

    // 8. Sync initial layout & camera
    this.syncStageState(initialState, true);

    // 9. Attach tap-to-jostle/jiggle/squish interaction & lazily initialize Rapier 3D physics
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDownBound);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUpBound);
    void loadRapier().then((rapier) => {
      if (this.isDisposed || !rapier) return;
      this.initPizzaPhysics(rapier);
      this.initParfaitPhysics(rapier);
      this.initBurgerPhysics(rapier);
    });

    if (!this.ctx3d.gpuProfile.isSoftware) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.tick();
  }

  private buildTabletop(): void {
    const S = CULINARY_METER_SCALE;
    const tableGeo = new THREE.CircleGeometry(18 * S, 56);
    tableGeo.rotateX(-Math.PI / 2);
    const tableMat = new THREE.MeshStandardMaterial({
      color: this.heroMode ? 0x6b523d : 0xffffff,
      map: this.heroMode ? this.textures.woodAlbedo : this.textures.tableAlbedo,
      bumpMap: this.heroMode ? this.textures.woodBump : this.textures.tableBump,
      bumpScale: 0.015 * S,
      roughness: this.heroMode ? 0.48 : 0.86,
      metalness: this.heroMode ? 0.06 : 0.0,
    });
    const tableMesh = new THREE.Mesh(tableGeo, tableMat);
    tableMesh.position.y = 0;
    tableMesh.receiveShadow = this.ctx3d.gpuProfile.enableDynamicShadows;
    this.scene.add(tableMesh);
    this.extraGeos.push(tableGeo);
    this.extraMats.push(tableMat);

    // Subtle warm golden spotlight glow pool on table beneath the hero dish
    if (this.heroMode) {
      const glowCanvas = document.createElement('canvas');
      glowCanvas.width = 256;
      glowCanvas.height = 256;
      const ctx = glowCanvas.getContext('2d')!;
      const grad = ctx.createRadialGradient(128, 128, 16, 128, 128, 124);
      grad.addColorStop(0, 'rgba(255, 224, 155, 0.36)');
      grad.addColorStop(0.55, 'rgba(255, 198, 110, 0.14)');
      grad.addColorStop(1, 'rgba(255, 198, 110, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);
      const glowTex = new THREE.CanvasTexture(glowCanvas);
      glowTex.colorSpace = THREE.SRGBColorSpace;

      const glowGeo = new THREE.PlaneGeometry(7.2 * S, 7.2 * S);
      glowGeo.rotateX(-Math.PI / 2);
      const glowMat = new THREE.MeshBasicMaterial({
        map: glowTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const glowMesh = new THREE.Mesh(glowGeo, glowMat);
      glowMesh.position.y = 0.005 * S;
      this.scene.add(glowMesh);
      this.extraGeos.push(glowGeo);
      this.extraMats.push(glowMat);
      this.heroGarnishDisposers.push(() => glowTex.dispose());
    }
  }

  private buildOakTurntable(radius: number, height: number): THREE.Group {
    const S = CULINARY_METER_SCALE;
    const group = new THREE.Group();

    // Soft radial contact shadow directly on tabletop
    const shadowGeo = new THREE.CircleGeometry(radius * 1.32, 32);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.textures.contactShadow,
      transparent: true,
      opacity: this.heroMode ? 0.65 : 0.5,
      depthWrite: false,
    });
    const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisc.position.y = 0.008 * S;
    group.add(shadowDisc);
    this.extraGeos.push(shadowGeo);
    this.extraMats.push(shadowMat);

    // Turned wooden lazy-susan pedestal with chamfered profile
    const pts = [
      new THREE.Vector2(0, 0.012 * S),
      new THREE.Vector2(radius * 0.88, 0.012 * S),
      new THREE.Vector2(radius * 0.92, height * 0.35),
      new THREE.Vector2(radius, height * 0.55),
      new THREE.Vector2(radius, height * 0.88),
      new THREE.Vector2(radius * 0.96, height),
      new THREE.Vector2(0, height),
    ];
    const pedGeo = new THREE.LatheGeometry(pts, 44);
    const pedMat = new THREE.MeshStandardMaterial({
      color: this.heroMode ? 0xe9d8c0 : 0xffffff,
      map: this.textures.woodAlbedo,
      bumpMap: this.textures.woodBump,
      bumpScale: 0.016 * S,
      roughness: this.heroMode ? 0.42 : 0.58,
      metalness: 0.04,
    });
    const pedMesh = new THREE.Mesh(pedGeo, pedMat);
    pedMesh.castShadow = this.ctx3d.gpuProfile.enableDynamicShadows;
    pedMesh.receiveShadow = this.ctx3d.gpuProfile.enableDynamicShadows;
    group.add(pedMesh);
    this.extraGeos.push(pedGeo);
    this.extraMats.push(pedMat);

    // Brushed brass accent groove ring
    const ringGeo = new THREE.TorusGeometry(
      radius * 0.995,
      (this.heroMode ? 0.016 : 0.012) * S,
      10,
      48
    );
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshStandardMaterial({
      color: this.heroMode ? 0xe6c16c : 0xc9a864,
      metalness: 0.88,
      roughness: 0.22,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.y = height * 0.72;
    group.add(ringMesh);
    this.extraGeos.push(ringGeo);
    this.extraMats.push(ringMat);

    return group;
  }

  public setTheme(isDarkTheme: boolean): void {
    if (this.heroMode) return;
    const bgHex = isDarkTheme ? STUDIO_BG_DARK : STUDIO_BG_LIGHT;
    this.scene.background = new THREE.Color(bgHex);
    this.scene.fog = new THREE.Fog(bgHex, 13 * CULINARY_METER_SCALE, 30 * CULINARY_METER_SCALE);
    this.renderer.setClearColor(bgHex, 1);
  }

  public updateState(next: StageState): void {
    const prevMode = this.state.stageMode;
    const modeChanged = next.stageMode !== prevMode;
    const dishChanged = next.dish !== this.state.dish;
    const presetChanged = next.cameraPreset !== this.state.cameraPreset;
    const nameChanged = next.studentName !== this.state.studentName;
    const burgerViewChanged =
      next.burgerShowTray !== this.state.burgerShowTray ||
      next.burgerExploded !== this.state.burgerExploded;
    const snapToppings =
      (modeChanged && (next.stageMode === 'select' || prevMode === 'select')) ||
      (this.heroMode && (dishChanged || nameChanged));

    this.state = { ...next };

    if (this.heroFlourish && (dishChanged || nameChanged)) {
      this.heroFlourish.setBanner(next.studentName || 'Chef', next.dish);
      if (this.heroMode && next.dish === 'pizza') {
        this.pizzaOvenSlideProgress = 0;
      }
      if (this.heroMode && dishChanged) {
        const bgHex =
          next.dish === 'parfait'
            ? STUDIO_BG_HERO_PARFAIT
            : next.dish === 'burger'
            ? STUDIO_BG_HERO_BURGER
            : STUDIO_BG_HERO_PIZZA;
        this.scene.background = new THREE.Color(bgHex);
        this.scene.fog = new THREE.Fog(bgHex, 14 * CULINARY_METER_SCALE, 32 * CULINARY_METER_SCALE);
        this.renderer.setClearColor(bgHex, 1);
      }
    }

    this.syncStageState(
      next,
      false,
      modeChanged || dishChanged || presetChanged || burgerViewChanged,
      snapToppings
    );
  }

  public triggerConfettiBurst(): void {
    this.heroFlourish?.triggerConfettiBurst();
  }

  public pulseTopping(toppingId: ToppingId): void {
    this.pulsedToppingId = toppingId;
    this.pulseTimer = 1.15;

    // In Rapier physics mode, physically pop all matching toppings into the air!
    if (this.pizzaPhysics && this.state.dish === 'pizza') {
      for (const slot of this.pizzaRig.slots) {
        if (slot.visible && slot.toppingId === toppingId) {
          this.pizzaPhysics.pulseSlot(slot.slotIndex);
        }
      }
    } else if (this.parfaitPhysics && this.state.dish === 'parfait') {
      this.parfaitPhysics.pulseFruit(toppingId as ParfaitFruitId);
    }
  }

  private isPizzaBaked(mode: StageMode = this.state.stageMode): boolean {
    return mode === 'finalized' || mode === 'select';
  }

  private refreshBakedCheeseDrape(): void {
    if (!this.isPizzaBaked()) return;
    if (this.pizzaPhysics) {
      this.pizzaRig.drapeBakedCheese(this.pizzaPhysics.collectSettledSamples());
      return;
    }
    // Kinematic fallback drape before Rapier finishes loading
    const fallbackSamples = [];
    for (const slot of this.pizzaRig.slots) {
      if (!slot.visible || !slot.toppingId) continue;
      for (const sp of slot.spots) {
        fallbackSamples.push({
          x: sp.x,
          y: 0.305,
          z: sp.z,
          radius: slot.toppingId === 'corn' ? 0.08 : 0.16,
          halfHeight: 0.03,
        });
      }
    }
    this.pizzaRig.drapeBakedCheese(fallbackSamples);
  }

  /**
   * Dramatic Chef Toss / Shake (unbaked Pizza Builder mode ONLY):
   * Launches all toppings high into frame with a forceful wooden-peel whip recoil,
   * then locks tossing for at least 2.6s AND until all toppings settle cleanly back onto the sauce!
   */
  public jostlePizza(): boolean {
    if (
      this.heroMode ||
      this.state.stageMode !== 'customize' ||
      this.state.dish !== 'pizza' ||
      !this.pizzaTurntable.visible ||
      this.isTossLocked
    ) {
      return false;
    }

    this.peelJostleTimer = 0.36;
    this.tossCooldownTimer = PIZZA_TOSS_COOLDOWN_SEC;
    this.tossMaxLockTimer = 3.2;
    this.isTossLocked = true;
    this.onPizzaTossStateChange?.(true);

    if (this.pizzaPhysics) {
      this.pizzaPhysics.jostleAll(1.0);
    }
    this.onPizzaJostled?.();
    return true;
  }

  /**
   * Playful Whipped-Cream Jiggle (Parfait Builder mode ONLY):
   * Gives the glass a soft cushiony bounce and wobbles all embedded fruits in the whipped cream!
   */
  public jiggleParfait(): boolean {
    if (
      this.heroMode ||
      this.state.stageMode !== 'customize' ||
      this.state.dish !== 'parfait' ||
      !this.parfaitTurntable.visible ||
      this.parfaitJiggleCooldown > 0
    ) {
      return false;
    }

    this.parfaitJiggleTimer = 0.36;
    this.parfaitJiggleCooldown = 0.75;

    if (this.parfaitPhysics) {
      this.parfaitPhysics.jiggleAll(1.0);
    }
    this.onParfaitJiggled?.();
    return true;
  }

  /**
   * Playful Burger Accordion Squish & Bounce (Burger Builder mode ONLY):
   * Pops & bounces the burger stack vertically with juicy patty squish without toppling!
   */
  public squishBurger(): boolean {
    if (
      this.heroMode ||
      this.state.stageMode !== 'customize' ||
      this.state.dish !== 'burger' ||
      !this.burgerTurntable.visible ||
      this.burgerSquishCooldown > 0
    ) {
      return false;
    }
    this.burgerSquishCooldown = 0.7;
    if (this.burgerPhysics) {
      this.burgerPhysics.squishAll(1.0);
    }
    this.onBurgerSquished?.();
    return true;
  }

  public pulseBurgerLayer(key: string): void {
    this.burgerPhysics?.pulseLayer(key);
  }

  private handleCanvasPointerDown(e: PointerEvent): void {
    this.pointerDownPos = { x: e.clientX, y: e.clientY, time: performance.now() };
  }

  private handleCanvasPointerUp(e: PointerEvent): void {
    // Only allow tap-to-toss / tap-to-jiggle / tap-to-squish during active Builder mode!
    if (this.heroMode || this.state.stageMode !== 'customize') {
      return;
    }
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    const elapsed = performance.now() - this.pointerDownPos.time;
    // Only trigger on a quick tap/click (< 7px drag & < 320ms), never after OrbitControls drag
    if (dx * dx + dy * dy > 49 || elapsed > 320) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_pointerNdc, this.camera);

    if (this.state.dish === 'pizza' && this.pizzaTurntable.visible && !this.isTossLocked) {
      const hits = _raycaster.intersectObject(this.pizzaRig.cheeseMesh, false);
      if (hits.length > 0) {
        this.jostlePizza();
      }
    } else if (
      this.state.dish === 'parfait' &&
      this.parfaitTurntable.visible &&
      this.parfaitJiggleCooldown <= 0
    ) {
      const hits = _raycaster.intersectObject(this.parfaitRig.glassMesh, false);
      if (hits.length > 0) {
        this.jiggleParfait();
      }
    } else if (
      this.state.dish === 'burger' &&
      this.burgerTurntable.visible &&
      this.burgerSquishCooldown <= 0
    ) {
      const hits = _raycaster.intersectObject(this.burgerRig.hitTarget, false);
      if (hits.length > 0) {
        this.squishBurger();
      }
    }
  }

  private initBurgerPhysics(rapier: RapierModule): void {
    const physics = new BurgerPhysicsWorld(rapier);
    this.burgerPhysics = physics;
    if (this.lastBurgerLayerSpecs.length > 0) {
      physics.syncStack(this.lastBurgerLayerSpecs, true);
      physics.fastForward(65);
      this.burgerRig.syncFromPhysics(
        physics.getLayerTransforms(),
        physics.getBottomBunSquish(),
        this.burgerExplodedProgress
      );
    }
  }

  private initPizzaPhysics(rapier: RapierModule): void {
    const physics = new PizzaPhysicsWorld(rapier);
    this.pizzaPhysics = physics;

    // Hydrate any currently visible pizza slots into Rapier & fast-forward to a crisp settled pile
    let hasAny = false;
    for (const slot of this.pizzaRig.slots) {
      if (slot.visible && slot.toppingId) {
        slot.progress = 1;
        physics.spawnSlot(slot.slotIndex, slot.toppingId, slot.spots, 'settle', 0);
        hasAny = true;
      }
    }
    if (hasAny) {
      physics.fastForward(120);
      this.syncPhysicsToPizzaMeshes();
    }
    this.refreshBakedCheeseDrape();
  }

  private initParfaitPhysics(rapier: RapierModule): void {
    const physics = new ParfaitPhysicsWorld(rapier);
    this.parfaitPhysics = physics;
    physics.setScoopCount(Math.max(1, this.activeScoopCount));

    // Hydrate any already-placed parfait fruit slots into sticky-cream Rapier physics
    let hasAny = false;
    for (const slot of this.parfaitRig.slots) {
      if (slot.visible && slot.fruitId) {
        slot.progress = 1;
        physics.spawnSlot(
          slot.slotIndex,
          slot.fruitId,
          {
            x: slot.targetPos.x,
            y: slot.targetPos.y,
            z: slot.targetPos.z,
            rotX: slot.targetRot.x,
            rotY: slot.targetRot.y,
            rotZ: slot.targetRot.z,
            isPeak: slot.isPeak,
          },
          'settle',
          0
        );
        hasAny = true;
      }
    }
    if (hasAny) {
      physics.fastForward(50);
      this.syncPhysicsToParfaitMeshes();
    }
  }

  private syncPhysicsToParfaitMeshes(): void {
    if (!this.parfaitPhysics) return;
    this.parfaitPhysics.syncToSlotGroups((slotIndex, x, y, z, qx, qy, qz, qw) => {
      const slot = this.parfaitRig.slots[slotIndex];
      if (!slot || !slot.visible) return;
      slot.group.visible = true;
      slot.group.scale.setScalar(1);
      slot.group.position.set(x, y, z);
      slot.group.quaternion.set(qx, qy, qz, qw);
    });
  }

  private syncPhysicsToPizzaMeshes(): void {
    if (!this.pizzaPhysics) return;
    this.pizzaRig.beginInstanceFrame();
    for (const slot of this.pizzaRig.slots) {
      if (slot.visible && slot.toppingId) {
        this.pizzaPhysics.emitSlotInstances(
          slot.slotIndex,
          slot.toppingId,
          this.pizzaRig.pushInstanceQuat
        );
      }
    }
    this.pizzaRig.commitInstanceFrame();
  }

  private renderKinematicPizzaFrame(): void {
    this.pizzaRig.beginInstanceFrame();
    for (const slot of this.pizzaRig.slots) {
      if (slot.toppingId && slot.progress > 0.001) {
        const lift =
          this.pulseTimer > 0 && slot.visible && slot.toppingId === this.pulsedToppingId
            ? Math.sin((this.pulseTimer / 1.15) * Math.PI) * 0.28
            : 0;
        this.pizzaRig.emitKinematicSlot(slot.slotIndex, slot.progress, slot.isEntering, lift);
      }
    }
    this.pizzaRig.commitInstanceFrame();
  }

  private nextLocalThrowAngle(): number {
    const worldAngles = [-2.55, -0.58, 2.72, 0.42];
    const worldAngle = worldAngles[this.projectileThrowCount % worldAngles.length];
    this.projectileThrowCount += 1;
    return worldAngle + this.pizzaTurntable.rotation.y;
  }

  private launchPizzaSlotFromOffscreen(slot: PizzaSlotHandle): void {
    const localThrowAngle = this.nextLocalThrowAngle();
    slot.launchFromOffscreen(localThrowAngle);
    slot.visible = true;
    slot.isEntering = true;
    slot.progress = 0;
  }

  private syncParfaitScoops(
    flavors: readonly IceCreamFlavorId[],
    snap: boolean
  ): void {
    const activeCount = Math.min(this.parfaitRig.scoopSlots.length, flavors.length);
    this.activeScoopCount = activeCount;
    this.parfaitRig.updateScoopLayout(Math.max(1, activeCount));
    this.parfaitPhysics?.setScoopCount(Math.max(1, activeCount));

    for (let i = 0; i < this.parfaitRig.scoopSlots.length; i++) {
      const slot = this.parfaitRig.scoopSlots[i];
      const nextFlavor = flavors[i] ?? null;

      if (nextFlavor) {
        const wasHidden = !slot.visible;
        const changedFlavor = slot.flavorId !== nextFlavor;
        this.parfaitRig.setScoopFlavor(i, nextFlavor);
        slot.visible = true;
        slot.mesh.visible = true;

        if (snap) {
          slot.dropProgress = 1;
          slot.currentPos.copy(slot.targetPos);
          slot.currentScale = slot.targetScale;
          this.applyParfaitScoopTransform(slot);
        } else if (wasHidden || changedFlavor) {
          // Drop freshly chosen scoop straight down from above into the bowl!
          slot.dropProgress = 0;
          slot.currentPos.copy(slot.targetPos);
          slot.currentScale = slot.targetScale;
          this.applyParfaitScoopTransform(slot);
        }
      } else {
        slot.visible = false;
        slot.flavorId = null;
        slot.dropProgress = 0;
        slot.mesh.visible = false;
      }
    }

    if (snap) {
      this.whippedPeakProgress = activeCount > 0 ? 1 : 0;
      const peakYOff = activeCount === 3 ? 0.16 : 0;
      const peakZOff = activeCount === 3 ? -0.06 : 0;
      this.parfaitRig.setWhippedPeakProgress(this.whippedPeakProgress, peakYOff, peakZOff);
    }
  }

  private syncParfaitSlots(fruitIds: readonly ToppingId[], snap: boolean): void {
    if (this.parfaitPhysics) {
      const dropMode: PizzaDropMode = this.state.pizzaDropMode || 'toss';
      let spawnedForSnap = false;

      for (let i = 0; i < this.parfaitRig.slots.length; i++) {
        const slot = this.parfaitRig.slots[i];
        const nextFruit = (fruitIds[i] as ParfaitFruitId | undefined) ?? null;

        if (nextFruit) {
          const changed =
            slot.fruitId !== nextFruit || !slot.visible || !this.parfaitPhysics.hasSlot(i);
          this.parfaitRig.setSlotFruit(i, nextFruit);
          slot.visible = true;
          slot.progress = 1;

          if (snap || changed) {
            const throwAngle = this.nextParfaitLocalThrowAngle();
            this.parfaitPhysics.spawnSlot(
              i,
              nextFruit,
              {
                x: slot.targetPos.x,
                y: slot.targetPos.y,
                z: slot.targetPos.z,
                rotX: slot.targetRot.x,
                rotY: slot.targetRot.y,
                rotZ: slot.targetRot.z,
                isPeak: slot.isPeak,
              },
              snap ? 'settle' : dropMode,
              throwAngle
            );
            if (snap) spawnedForSnap = true;
          }
        } else {
          slot.visible = false;
          slot.progress = 0;
          slot.group.visible = false;
          this.parfaitPhysics.removeSlot(i);
          this.parfaitRig.setSlotFruit(i, null);
        }
      }

      if (snap && spawnedForSnap) {
        this.parfaitPhysics.fastForward(50);
      }
      this.syncPhysicsToParfaitMeshes();
      return;
    }

    for (let i = 0; i < this.parfaitRig.slots.length; i++) {
      const slot = this.parfaitRig.slots[i];
      const nextFruit = (fruitIds[i] as ParfaitFruitId | undefined) ?? null;

      if (nextFruit) {
        const changed = slot.fruitId !== nextFruit || !slot.visible;
        this.parfaitRig.setSlotFruit(i, nextFruit);
        slot.visible = true;
        if (snap) {
          slot.progress = 1;
          this.applyParfaitSlotTransform(slot);
        } else if (changed) {
          slot.progress = 0;
          this.applyParfaitSlotTransform(slot);
        }
      } else {
        slot.visible = false;
        if (snap) {
          slot.progress = 0;
          this.applyParfaitSlotTransform(slot);
          this.parfaitRig.setSlotFruit(i, null);
        }
      }
    }
  }

  private nextParfaitLocalThrowAngle(): number {
    const worldAngles = [-2.4, -0.65, 2.55, 0.55];
    const worldAngle = worldAngles[this.projectileThrowCount % worldAngles.length];
    this.projectileThrowCount += 1;
    return worldAngle + this.parfaitTurntable.rotation.y;
  }

  private syncPizzaSlots(toppingIds: readonly ToppingId[], snap: boolean): void {
    if (this.pizzaPhysics) {
      const dropMode: PizzaDropMode = this.state.pizzaDropMode || 'toss';
      let spawnedForSnap = false;

      for (let i = 0; i < this.pizzaRig.slots.length; i++) {
        const slot = this.pizzaRig.slots[i];
        const nextTopping = (toppingIds[i] as PizzaToppingId | undefined) ?? null;

        if (nextTopping) {
          const changed =
            slot.toppingId !== nextTopping ||
            !slot.visible ||
            !this.pizzaPhysics.hasSlot(i);
          this.pizzaRig.setSlotTopping(i, nextTopping);
          slot.visible = true;
          slot.progress = 1;

          if (snap || changed) {
            const throwAngle = this.nextLocalThrowAngle();
            this.pizzaPhysics.spawnSlot(
              i,
              nextTopping,
              slot.spots,
              snap ? 'settle' : dropMode,
              throwAngle
            );
            if (snap) spawnedForSnap = true;
          }
        } else {
          slot.visible = false;
          slot.progress = 0;
          this.pizzaPhysics.removeSlot(i);
          this.pizzaRig.setSlotTopping(i, null);
        }
      }

      if (snap && spawnedForSnap) {
        this.pizzaPhysics.fastForward(120);
      } else if (this.isPizzaBaked() && !this.pizzaPhysics.areToppingsSettled()) {
        // Settle any mid-air toppings before draping oven-baked cheese so every piece bakes cleanly underneath
        this.pizzaPhysics.fastForward(90);
      }
      this.syncPhysicsToPizzaMeshes();
      this.refreshBakedCheeseDrape();
      return;
    }

    // Fallback kinematic Bezier scatter while Rapier WASM loads (or if WASM is unavailable)
    for (let i = 0; i < this.pizzaRig.slots.length; i++) {
      const slot = this.pizzaRig.slots[i];
      const nextTopping = (toppingIds[i] as PizzaToppingId | undefined) ?? null;

      if (nextTopping) {
        const changed = slot.toppingId !== nextTopping || !slot.visible;
        this.pizzaRig.setSlotTopping(i, nextTopping);
        slot.visible = true;
        if (snap) {
          slot.isEntering = true;
          slot.progress = 1;
        } else if (changed) {
          this.launchPizzaSlotFromOffscreen(slot);
        }
      } else {
        const wasVisible = slot.visible;
        slot.visible = false;
        if (snap) {
          slot.isEntering = true;
          slot.progress = 0;
          this.pizzaRig.setSlotTopping(i, null);
        } else if (wasVisible) {
          slot.isEntering = false;
        }
      }
    }
    this.renderKinematicPizzaFrame();
    this.refreshBakedCheeseDrape();
  }

  private syncStageState(
    next: StageState,
    snapImmediately: boolean,
    reframeCamera = true,
    snapToppings = false
  ): void {
    const isSelect = next.stageMode === 'select';
    const shouldSnapToppings = snapImmediately || snapToppings;
    this.pizzaRig.setBaked(this.isPizzaBaked(next.stageMode));
    this.pizzaRig.setCheeseOpacity(next.bakedCheeseOpacity ?? 1);

    if (isSelect) {
      this.parfaitTurntable.visible = true;
      this.pizzaTurntable.visible = true;
      this.burgerTurntable.visible = true;
      const S = CULINARY_METER_SCALE;
      this.parfaitTurntable.position.set(-3.35 * S, 0, 0.15 * S);
      this.pizzaTurntable.position.set(0, 0, -0.35 * S);
      this.burgerTurntable.position.set(3.35 * S, 0, 0.2 * S);

      const showcaseFruits: ParfaitFruitId[] = [
        'strawberries',
        'bananas',
        'kiwis',
        'oranges',
        'peaches',
        'melons',
        'strawberries',
        'pineapples',
        'cherries',
      ];
      const showcaseScoops: IceCreamFlavorId[] = ['strawberry', 'vanilla', 'matcha'];
      this.syncParfaitScoops(showcaseScoops, shouldSnapToppings);
      this.syncParfaitSlots(showcaseFruits, shouldSnapToppings);

      const showcasePizza: PizzaToppingId[] = [
        'tomatoes',
        'mushrooms',
        'green_peppers',
        'onions',
        'corn',
        'sausage',
        'tomatoes',
        'mushrooms',
        'sausage',
        'green_peppers',
      ];
      this.syncPizzaSlots(showcasePizza, shouldSnapToppings);

      const showcaseBurgerSpecs = this.burgerRig.applyConfig(
        {
          protein: 'beef',
          pattyCount: 2,
          extras: ['cheese', 'bacon'],
          veggies: ['lettuce', 'tomato', 'onion'],
          sauces: ['ketchup', 'mustard'],
          side: 'fries',
          drink: 'melon_soda',
        },
        true,
        true,
        false
      );
      this.lastBurgerLayerSpecs = showcaseBurgerSpecs;
      if (this.burgerPhysics) {
        this.burgerPhysics.syncStack(showcaseBurgerSpecs, true);
        this.burgerPhysics.fastForward(65);
        this.burgerRig.syncFromPhysics(
          this.burgerPhysics.getLayerTransforms(),
          this.burgerPhysics.getBottomBunSquish(),
          0
        );
      } else {
        this.burgerRig.syncKinematicFallback(0);
      }
    } else {
      const showParfait = next.dish === 'parfait';
      const showPizza = next.dish === 'pizza';
      const showBurger = next.dish === 'burger';
      this.parfaitTurntable.visible = showParfait;
      this.pizzaTurntable.visible = showPizza;
      this.burgerTurntable.visible = showBurger;
      this.parfaitTurntable.position.set(0, 0, 0);
      this.pizzaTurntable.position.set(0, 0, 0);
      this.burgerTurntable.position.set(0, 0, 0);

      if (showParfait) {
        const scoops =
          next.selectedIceCream !== undefined ? next.selectedIceCream : DEFAULT_PARFAIT_SCOOPS;
        this.syncParfaitScoops(scoops, shouldSnapToppings);
        this.syncParfaitSlots(next.selectedToppings, shouldSnapToppings);
      } else if (showPizza) {
        this.syncPizzaSlots(next.selectedToppings, shouldSnapToppings);
      } else if (showBurger) {
        const cfg = next.burgerConfig || DEFAULT_BURGER_CONFIG;
        const isFinalized = next.stageMode === 'finalized' || this.heroMode;
        const showTopBun = isFinalized || Boolean(next.burgerShowTopBun);
        const showTray = isFinalized || Boolean(next.burgerShowTray);
        const specs = this.burgerRig.applyConfig(cfg, showTopBun, showTray, this.heroMode);
        this.lastBurgerLayerSpecs = specs;
        if (this.burgerPhysics) {
          this.burgerPhysics.syncStack(specs, shouldSnapToppings || isFinalized);
          if (shouldSnapToppings || isFinalized) {
            this.burgerPhysics.fastForward(75);
          }
          this.burgerRig.syncFromPhysics(
            this.burgerPhysics.getLayerTransforms(),
            this.burgerPhysics.getBottomBunSquish(),
            this.burgerExplodedProgress
          );
        } else {
          this.burgerRig.syncKinematicFallback(this.burgerExplodedProgress);
        }
      }
    }

    if (reframeCamera || snapImmediately) {
      this.computeCameraGoal(next);
      if (snapImmediately) {
        this.camera.position.copy(_camGoalPos);
        this.controls.target.copy(_camGoalTarget);
        this.controls.update();
        this.hasCameraGoal = false;
      } else {
        this.hasCameraGoal = true;
      }
    }
  }

  private computeCameraGoal(s: StageState): void {
    this.computeCameraGoalRaw(s);
    _camGoalPos.multiplyScalar(CULINARY_METER_SCALE);
    _camGoalTarget.multiplyScalar(CULINARY_METER_SCALE);
  }

  private computeCameraGoalRaw(s: StageState): void {
    const aspect = this.camera.aspect || 1.6;
    const narrowScale = aspect < 1.0 ? 1.38 : 1.0;

    if (s.stageMode === 'select') {
      _camGoalPos.set(0, 4.75 * narrowScale, 11.4 * narrowScale);
      _camGoalTarget.set(0, 1.0, 0);
      return;
    }

    if (this.heroMode) {
      if (s.dish === 'parfait') {
        if (s.cameraPreset === 'top') {
          _camGoalPos.set(0, 6.2 * narrowScale, 2.6 * narrowScale);
          _camGoalTarget.set(0, 2.2, 0);
        } else {
          _camGoalPos.set(0, 3.65 * narrowScale, 6.75 * narrowScale);
          _camGoalTarget.set(0, 1.85, 0);
        }
      } else if (s.dish === 'burger') {
        if (s.cameraPreset === 'top') {
          _camGoalPos.set(0, 6.2 * narrowScale, 1.6 * narrowScale);
          _camGoalTarget.set(0, 0.75, 0);
        } else {
          const lift = s.burgerExploded ? 0.55 : 0;
          _camGoalPos.set(0.25 * narrowScale, (2.75 + lift) * narrowScale, (5.55 + lift * 1.4) * narrowScale);
          _camGoalTarget.set(0, 0.85 + lift * 0.65, 0);
        }
      } else {
        if (s.cameraPreset === 'top') {
          _camGoalPos.set(0, 6.0 * narrowScale, 1.15 * narrowScale);
          _camGoalTarget.set(0, 0.2, 0.25);
        } else {
          // Emphasize the full finished pizza center-stage with the glowing brick oven & kitchen framed behind!
          _camGoalPos.set(0.35 * narrowScale, 4.1 * narrowScale, 5.25 * narrowScale);
          _camGoalTarget.set(0, 0.15, 0.15);
        }
      }
      return;
    }

    if (s.dish === 'parfait') {
      if (s.cameraPreset === 'top') {
        _camGoalPos.set(0, 6.5 * narrowScale, 2.65 * narrowScale);
        _camGoalTarget.set(0, 2.05, 0);
      } else {
        _camGoalPos.set(0, 3.85 * narrowScale, 7.25 * narrowScale);
        _camGoalTarget.set(0, 1.68, 0);
      }
      return;
    }

    if (s.dish === 'burger') {
      if (s.cameraPreset === 'top') {
        _camGoalPos.set(0, 6.0 * narrowScale, 1.6 * narrowScale);
        _camGoalTarget.set(0, 0.7, 0);
      } else {
        const trayZoom = s.burgerShowTray ? 5.75 : 4.55;
        _camGoalPos.set(0, 2.55 * narrowScale, trayZoom * narrowScale);
        _camGoalTarget.set(0, 0.82, 0);
      }
      return;
    }

    // Pizza framing
    if (s.cameraPreset === 'top') {
      _camGoalPos.set(0, 6.6 * narrowScale, 1.05 * narrowScale);
      _camGoalTarget.set(0, 0.15, 0.3);
    } else {
      _camGoalPos.set(0, 4.45 * narrowScale, 5.55 * narrowScale);
      _camGoalTarget.set(0, 0.18, 0.25);
    }
  }

  private applyParfaitScoopTransform(slot: ParfaitScoopHandle): void {
    const p = THREE.MathUtils.clamp(slot.dropProgress, 0, 1);
    const fallPhase = 0.56;

    let dropLift = 0;
    let squish = 0;
    if (p < fallPhase) {
      const t = p / fallPhase;
      // Accelerated gravity fall straight down into the glass!
      dropLift = (1 - t * t) * 2.55;
      // Subtle vertical elongation as it falls fast
      squish = -0.08 * t;
    } else {
      const u = (p - fallPhase) / (1 - fallPhase);
      // Juicy damped elastic squish upon landing in the parfait glass
      squish = Math.sin(u * Math.PI * 2.5) * Math.exp(-u * 4.2) * 0.22;
    }

    const baseScale = slot.currentScale;
    const scaleY = baseScale * (1 - squish);
    const scaleXZ = baseScale * (1 + squish * 0.58);
    const settleDip = squish > 0 ? squish * 0.14 : 0;

    slot.mesh.scale.set(scaleXZ, scaleY, scaleXZ);
    slot.mesh.position.set(
      slot.currentPos.x,
      slot.currentPos.y + dropLift - settleDip,
      slot.currentPos.z
    );
  }

  private animateParfaitScoops(dt: number): void {
    const dropDuration = 0.56;
    for (const slot of this.parfaitRig.scoopSlots) {
      if (!slot.visible) continue;

      let dirty = false;
      if (slot.dropProgress < 1) {
        slot.dropProgress = Math.min(1, slot.dropProgress + dt / dropDuration);
        dirty = true;
      }

      if (slot.currentPos.distanceToSquared(slot.targetPos) > 0.00005) {
        const alpha = 1 - Math.exp(-10 * dt);
        slot.currentPos.lerp(slot.targetPos, alpha);
        dirty = true;
      }

      if (Math.abs(slot.currentScale - slot.targetScale) > 0.001) {
        slot.currentScale = THREE.MathUtils.damp(slot.currentScale, slot.targetScale, 10, dt);
        dirty = true;
      }

      if (dirty) {
        this.applyParfaitScoopTransform(slot);
      }
    }

    const peakTarget = this.activeScoopCount > 0 ? 1 : 0;
    if (Math.abs(this.whippedPeakProgress - peakTarget) > 0.002) {
      this.whippedPeakProgress = THREE.MathUtils.damp(
        this.whippedPeakProgress,
        peakTarget,
        8.5,
        dt
      );
    } else {
      this.whippedPeakProgress = peakTarget;
    }
    const peakYOff = this.activeScoopCount === 3 ? 0.16 : 0;
    const peakZOff = this.activeScoopCount === 3 ? -0.06 : 0;
    this.parfaitRig.setWhippedPeakProgress(this.whippedPeakProgress, peakYOff, peakZOff);
  }

  private applyParfaitSlotTransform(slot: ParfaitSlotHandle, extraPulse = 0): void {
    const p = slot.progress;
    if (p <= 0.005) {
      slot.group.visible = false;
      slot.group.scale.setScalar(0.001);
      return;
    }
    slot.group.visible = true;
    const eased = 1 - Math.pow(1 - p, 3);
    const bounce = Math.sin(p * Math.PI) * 0.08;
    const scale = Math.min(1.24, eased + bounce + extraPulse * 0.18);
    const peakLift = slot.slotIndex === 8 && this.activeScoopCount === 3 ? 0.16 : 0;
    const peakZ = slot.slotIndex === 8 && this.activeScoopCount === 3 ? -0.06 : 0;
    slot.group.scale.setScalar(Math.max(0.01, scale));
    slot.group.position.set(
      slot.targetPos.x,
      slot.targetPos.y + peakLift + (1 - eased) * 0.65 + extraPulse * 0.24,
      slot.targetPos.z + peakZ
    );
  }

  private animateParfaitSlots(dt: number): void {
    const speed = 7.0;
    for (const slot of this.parfaitRig.slots) {
      const target = slot.visible ? 1 : 0;
      const isPulsed =
        this.pulseTimer > 0 && slot.visible && slot.fruitId === this.pulsedToppingId;
      const extraPulse = isPulsed
        ? Math.sin((this.pulseTimer / 1.15) * Math.PI * 2) * 0.5 + 0.5
        : 0;

      if (Math.abs(slot.progress - target) > 0.002 || isPulsed) {
        slot.progress = THREE.MathUtils.damp(slot.progress, target, speed, dt);
        if (Math.abs(slot.progress - target) <= 0.005) {
          slot.progress = target;
          if (target === 0 && !slot.visible) {
            this.parfaitRig.setSlotFruit(slot.slotIndex, null);
          }
        }
        this.applyParfaitSlotTransform(slot, extraPulse);
      } else if (slot.visible && slot.group.position.y !== slot.targetPos.y) {
        this.applyParfaitSlotTransform(slot, 0);
      }
    }
  }

  private animatePizzaToppings(dt: number): void {
    const enterDuration = 0.82;
    const exitDuration = 0.22;
    let needsRender = this.pulseTimer > 0;
    for (const slot of this.pizzaRig.slots) {
      const target = slot.visible ? 1 : 0;
      if (slot.progress !== target) {
        if (target === 1) {
          slot.progress = Math.min(1, slot.progress + dt / enterDuration);
        } else {
          slot.progress = Math.max(0, slot.progress - dt / exitDuration);
          if (slot.progress === 0 && !slot.visible) {
            this.pizzaRig.setSlotTopping(slot.slotIndex, null);
          }
        }
        needsRender = true;
      }
    }
    if (needsRender) {
      this.renderKinematicPizzaFrame();
    }
  }

  private tick = (): void => {
    if (this.isDisposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTimeMs) / 1000;
    const dt = Math.min(0.08, Math.max(0.001, rawDt));
    this.lastTimeMs = now;
    this.elapsedSec += dt;

    this.ctx3d.trackFrameRate(rawDt);

    if (this.pulseTimer > 0) {
      this.pulseTimer = Math.max(0, this.pulseTimer - dt);
      if (this.pulseTimer === 0) {
        this.pulsedToppingId = null;
      }
    }

    // Dramatic wooden-peel whip recoil when tossing pizza toppings
    const S = CULINARY_METER_SCALE;
    if (this.peelJostleTimer > 0) {
      this.peelJostleTimer = Math.max(0, this.peelJostleTimer - dt);
      const t = 1 - this.peelJostleTimer / 0.36;
      const flick = Math.sin(t * Math.PI);
      this.pizzaTurntable.position.y = flick * 0.24 * S;
      this.pizzaTurntable.rotation.x = -flick * 0.16;
    } else if (this.pizzaTurntable.position.y !== 0 || this.pizzaTurntable.rotation.x !== 0) {
      this.pizzaTurntable.position.y = 0;
      this.pizzaTurntable.rotation.x = 0;
    }

    // Playful whipped-cream parfait wobble when jiggling
    if (this.parfaitJiggleCooldown > 0) {
      this.parfaitJiggleCooldown = Math.max(0, this.parfaitJiggleCooldown - dt);
    }
    if (this.parfaitJiggleTimer > 0) {
      this.parfaitJiggleTimer = Math.max(0, this.parfaitJiggleTimer - dt);
      const u = 1 - this.parfaitJiggleTimer / 0.36;
      const wobble = Math.sin(u * Math.PI * 3.0) * Math.exp(-u * 3.8);
      this.parfaitTurntable.position.y = Math.abs(wobble) * 0.09 * S;
      this.parfaitTurntable.rotation.z = wobble * 0.085;
      this.parfaitTurntable.rotation.x = wobble * 0.05;
    } else if (
      this.parfaitTurntable.position.y !== 0 ||
      this.parfaitTurntable.rotation.z !== 0 ||
      this.parfaitTurntable.rotation.x !== 0
    ) {
      this.parfaitTurntable.position.y = 0;
      this.parfaitTurntable.rotation.z = 0;
      this.parfaitTurntable.rotation.x = 0;
    }

    // Release Builder Toss lock only after minimum 2.6s cooldown AND all toppings have settled
    if (this.isTossLocked) {
      this.tossCooldownTimer = Math.max(0, this.tossCooldownTimer - dt);
      this.tossMaxLockTimer = Math.max(0, this.tossMaxLockTimer - dt);
      const settled = !this.pizzaPhysics || this.pizzaPhysics.areToppingsSettled();
      if ((this.tossCooldownTimer <= 0 && settled) || this.tossMaxLockTimer <= 0) {
        this.isTossLocked = false;
        this.onPizzaTossStateChange?.(false);
      }
    }

    // Hero Pizza Oven Slide-Out Animation: glides piping hot out of the brick oven on its wooden peel!
    if (this.heroMode && this.state.dish === 'pizza') {
      if (this.pizzaOvenSlideProgress < 1) {
        this.pizzaOvenSlideProgress = Math.min(1, this.pizzaOvenSlideProgress + dt * 1.15);
      }
      const easeOut = 1 - Math.pow(1 - this.pizzaOvenSlideProgress, 3);
      // Starts inside glowing oven mouth (z = -0.165m) and settles halfway pulled out (z = 0.022m)
      this.pizzaTurntable.position.z = THREE.MathUtils.lerp(-1.65 * S, 0.22 * S, easeOut);
      // Keep peel handle cleanly facing out of the oven, with gentle sway when rotating is enabled
      if (this.state.isRotating) {
        this.pizzaTurntable.rotation.y = Math.sin(this.elapsedSec * 0.45) * 0.28;
      }
    } else if (this.state.isRotating) {
      const rotSpeed = this.heroMode ? 0.32 : this.state.stageMode === 'finalized' ? 0.34 : 0.24;
      if (this.parfaitTurntable.visible) {
        this.parfaitTurntable.rotation.y += rotSpeed * dt;
      }
      if (this.pizzaTurntable.visible) {
        this.pizzaTurntable.rotation.y += rotSpeed * dt;
      }
      if (this.burgerTurntable.visible) {
        this.burgerTurntable.rotation.y += rotSpeed * dt;
      }
    }

    if (this.state.stageMode === 'select') {
      const parfTargetScale = this.state.hoverDish === 'parfait' ? 1.06 : 1.0;
      const pizzaTargetScale = this.state.hoverDish === 'pizza' ? 1.06 : 1.0;
      const burgerTargetScale = this.state.hoverDish === 'burger' ? 1.06 : 1.0;
      this.parfaitTurntable.scale.setScalar(
        THREE.MathUtils.damp(this.parfaitTurntable.scale.x, parfTargetScale, 8, dt)
      );
      this.pizzaTurntable.scale.setScalar(
        THREE.MathUtils.damp(this.pizzaTurntable.scale.x, pizzaTargetScale, 8, dt)
      );
      this.burgerTurntable.scale.setScalar(
        THREE.MathUtils.damp(this.burgerTurntable.scale.x, burgerTargetScale, 8, dt)
      );
    } else {
      this.parfaitTurntable.scale.setScalar(1);
      this.pizzaTurntable.scale.setScalar(1);
      this.burgerTurntable.scale.setScalar(1);
    }

    if (this.burgerSquishCooldown > 0) {
      this.burgerSquishCooldown = Math.max(0, this.burgerSquishCooldown - dt);
    }
    const targetExploded = this.heroMode && this.state.dish === 'burger' && this.state.burgerExploded ? 1 : 0;
    if (Math.abs(this.burgerExplodedProgress - targetExploded) > 0.001) {
      this.burgerExplodedProgress = THREE.MathUtils.damp(
        this.burgerExplodedProgress,
        targetExploded,
        8.5,
        dt
      );
    } else {
      this.burgerExplodedProgress = targetExploded;
    }

    this.animateParfaitScoops(dt);
    if (this.parfaitPhysics && this.parfaitTurntable.visible) {
      this.parfaitPhysics.step(dt);
      this.syncPhysicsToParfaitMeshes();
    } else {
      this.animateParfaitSlots(dt);
    }
    if (this.pizzaPhysics && this.pizzaTurntable.visible) {
      this.pizzaPhysics.step(dt);
      this.syncPhysicsToPizzaMeshes();
    } else {
      this.animatePizzaToppings(dt);
    }
    if (this.burgerTurntable.visible) {
      this.burgerRig.animateTrayAndSides(dt);
      if (this.burgerPhysics) {
        this.burgerPhysics.step(dt);
        this.burgerRig.syncFromPhysics(
          this.burgerPhysics.getLayerTransforms(),
          this.burgerPhysics.getBottomBunSquish(),
          this.burgerExplodedProgress
        );
      } else {
        this.burgerRig.syncKinematicFallback(this.burgerExplodedProgress);
      }
    }
    this.heroEnv?.update(this.elapsedSec, this.state.dish);
    this.heroFlourish?.update(dt, this.elapsedSec, this.state.dish);

    if (this.hasCameraGoal && !this.userDragging) {
      const alpha = 1 - Math.exp(-6.5 * dt);
      this.camera.position.lerp(_camGoalPos, alpha);
      this.controls.target.lerp(_camGoalTarget, alpha);
      const camEpsSq = 0.0008 * S * S;
      if (
        this.camera.position.distanceToSquared(_camGoalPos) < camEpsSq &&
        this.controls.target.distanceToSquared(_camGoalTarget) < camEpsSq
      ) {
        this.camera.position.copy(_camGoalPos);
        this.controls.target.copy(_camGoalTarget);
        this.hasCameraGoal = false;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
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
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDownBound);
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUpBound);
    this.pizzaPhysics?.dispose();
    this.pizzaPhysics = null;
    this.parfaitPhysics?.dispose();
    this.parfaitPhysics = null;
    this.burgerPhysics?.dispose();
    this.burgerPhysics = null;
    this.controls.dispose();
    this.parfaitRig.dispose();
    this.pizzaRig.dispose();
    this.burgerRig.dispose();
    this.heroEnv?.dispose();
    this.heroFlourish?.dispose();
    this.heroGarnishDisposers.forEach((fn) => fn());
    this.textures.dispose();
    this.extraGeos.forEach((g) => g.dispose());
    this.extraMats.forEach((m) => m.dispose());
    this.envHandle.dispose();
    this.ctx3d.cleanup();
  }
}
