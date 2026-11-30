import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  createClassroomRenderer,
  createRoomEnvironmentPMREM,
  getCappedAnisotropy,
  type Classroom3DContext,
  type RoomEnvironmentHandle,
} from '@/utils/classroom3d';
import type { DishType, ParfaitFruitId, PizzaToppingId, ToppingId } from '../orderRules';
import { createStudioTextures, type StudioTextureLibrary } from './textures';
import { buildParfaitRig, type AnimatedToppingHandle, type ParfaitRig } from './parfaitBuilder';
import { buildPizzaRig, type PizzaRig, type PizzaToppingHandle } from './pizzaBuilder';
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

export type StageMode = 'select' | 'customize' | 'finalized';
export type CameraPreset = 'hero' | 'top';

export interface StageState {
  stageMode: StageMode;
  dish: DishType;
  selectedToppings: readonly ToppingId[];
  isRotating: boolean;
  cameraPreset: CameraPreset;
  hoverDish: DishType | null;
  studentName?: string;
}

export interface CulinaryStageOptions {
  isStudentView?: boolean;
  heroMode?: boolean;
  isDarkTheme?: boolean;
  hidePennantFlag?: boolean;
}

const STUDIO_BG_LIGHT = 0xe8e2d8;
const STUDIO_BG_HERO_PARFAIT = 0xf4f7fb;
const STUDIO_BG_HERO_PIZZA = 0x1d1715;
const STUDIO_BG_DARK = 0x121622;

// Pre-allocated scratch vectors outside render loop (zero GC churn)
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();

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
  private parfaitTurntable: THREE.Group;
  private pizzaTurntable: THREE.Group;
  private heroFlourish: HeroFlourishController | null = null;
  private heroEnv: HeroEnvironmentHandle | null = null;
  private heroGarnishDisposers: (() => void)[] = [];
  private extraGeos: THREE.BufferGeometry[] = [];
  private extraMats: THREE.Material[] = [];

  private heroMode: boolean;
  private state: StageState;
  private frameId = 0;
  private isDisposed = false;
  private lastTimeMs = performance.now();
  private elapsedSec = 0;
  private hasCameraGoal = false;
  private userDragging = false;
  private projectileThrowCount = 0;

  // Dramatic oven slide-out progress for Hero Pizza reveal (0 = inside glowing oven, 1 = pulled halfway out!)
  private pizzaOvenSlideProgress = 1;

  // Topping highlight pulse (Hero Spotlight interactive teaching tool)
  private pulsedToppingId: ToppingId | null = null;
  private pulseTimer = 0;

  constructor(
    container: HTMLElement,
    initialState: StageState,
    options: CulinaryStageOptions = {}
  ) {
    this.container = container;
    this.state = { ...initialState };
    this.heroMode = Boolean(options.heroMode);

    const bgHex = this.heroMode
      ? initialState.dish === 'parfait'
        ? STUDIO_BG_HERO_PARFAIT
        : STUDIO_BG_HERO_PIZZA
      : options.isDarkTheme
      ? STUDIO_BG_DARK
      : STUDIO_BG_LIGHT;

    // 1. Centralized Classroom Renderer (enforces GEMINI.md WebGL budgets & Adaptive DRS)
    this.ctx3d = createClassroomRenderer(container, {
      fov: this.heroMode ? 36 : 36,
      near: 0.1,
      far: 70,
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
    this.scene.fog = new THREE.Fog(bgHex, this.heroMode ? 14 : 13, this.heroMode ? 32 : 30);

    this.envHandle = createRoomEnvironmentPMREM(this.renderer, 0.04);
    this.scene.environment = this.envHandle.texture;
    this.scene.environmentIntensity = this.heroMode ? 0.68 : 0.54;

    // 3. OrbitControls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enablePan = false;
    this.controls.enableDamping = !this.ctx3d.gpuProfile.isSoftware;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 3.2;
    this.controls.maxDistance = 12.5;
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
    hemiLight.position.set(0, 12, 0);
    this.scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(
      this.heroMode ? 0xffe9cc : 0xffe9ca,
      this.heroMode ? 1.85 : 1.65
    );
    keyLight.position.set(4.6, 8.8, 5.2);
    if (this.ctx3d.gpuProfile.enableDynamicShadows) {
      keyLight.castShadow = true;
      const res = Math.min(1024, this.ctx3d.gpuProfile.shadowMapRes || 1024);
      keyLight.shadow.mapSize.set(res, res);
      keyLight.shadow.camera.near = 1.0;
      keyLight.shadow.camera.far = 22;
      keyLight.shadow.camera.left = -5.5;
      keyLight.shadow.camera.right = 5.5;
      keyLight.shadow.camera.top = 5.5;
      keyLight.shadow.camera.bottom = -5.5;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(
      this.heroMode ? 0xbbe0ff : 0xcfe4ff,
      this.heroMode ? 0.95 : 0.72
    );
    rimLight.position.set(-5.2, 4.8, -5.0);
    this.scene.add(rimLight);

    // 5. Procedural Textures & Environment
    const aniso = getCappedAnisotropy(this.renderer, this.ctx3d.gpuProfile);
    this.textures = createStudioTextures(aniso);

    if (this.heroMode) {
      this.heroEnv = buildHeroEnvironments(aniso);
      this.scene.add(this.heroEnv.parfaitGroup);
      this.scene.add(this.heroEnv.pizzaKitchenGroup);
      this.heroEnv.update(0, initialState.dish);
    } else {
      this.buildTabletop();
    }

    // 6. Composite 3D Parfait & Pizza Turntables
    this.parfaitTurntable = new THREE.Group();
    this.pizzaTurntable = new THREE.Group();

    const parfaitPedestal = this.buildOakTurntable(1.74, this.heroMode ? 0.24 : 0.16);
    this.parfaitTurntable.add(parfaitPedestal);
    this.parfaitRig = buildParfaitRig(this.textures, this.ctx3d.gpuProfile.isSoftware);
    this.parfaitRig.root.position.y = this.heroMode ? 0.24 : 0.16;
    this.parfaitTurntable.add(this.parfaitRig.root);

    // In Hero Pizza mode, the pizza rests directly on its wooden peel pulled halfway out of the stone oven!
    if (!this.heroMode) {
      const pizzaPedestal = this.buildOakTurntable(2.26, 0.14);
      this.pizzaTurntable.add(pizzaPedestal);
    }
    this.pizzaRig = buildPizzaRig(this.textures);
    this.pizzaRig.root.position.y = this.heroMode ? 0.02 : 0.14;
    this.pizzaTurntable.add(this.pizzaRig.root);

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

    // 8. Sync initial layout & camera
    this.syncStageState(initialState, true);

    if (!this.ctx3d.gpuProfile.isSoftware) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.tick();
  }

  private buildTabletop(): void {
    const tableGeo = new THREE.CircleGeometry(18, 56);
    tableGeo.rotateX(-Math.PI / 2);
    const tableMat = new THREE.MeshStandardMaterial({
      color: this.heroMode ? 0x6b523d : 0xffffff,
      map: this.heroMode ? this.textures.woodAlbedo : this.textures.tableAlbedo,
      bumpMap: this.heroMode ? this.textures.woodBump : this.textures.tableBump,
      bumpScale: 0.015,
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

      const glowGeo = new THREE.PlaneGeometry(7.2, 7.2);
      glowGeo.rotateX(-Math.PI / 2);
      const glowMat = new THREE.MeshBasicMaterial({
        map: glowTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const glowMesh = new THREE.Mesh(glowGeo, glowMat);
      glowMesh.position.y = 0.005;
      this.scene.add(glowMesh);
      this.extraGeos.push(glowGeo);
      this.extraMats.push(glowMat);
      this.heroGarnishDisposers.push(() => glowTex.dispose());
    }
  }

  private buildOakTurntable(radius: number, height: number): THREE.Group {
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
    shadowDisc.position.y = 0.008;
    group.add(shadowDisc);
    this.extraGeos.push(shadowGeo);
    this.extraMats.push(shadowMat);

    // Turned wooden lazy-susan pedestal with chamfered profile
    const pts = [
      new THREE.Vector2(0, 0.012),
      new THREE.Vector2(radius * 0.88, 0.012),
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
      bumpScale: 0.016,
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
    const ringGeo = new THREE.TorusGeometry(radius * 0.995, this.heroMode ? 0.016 : 0.012, 10, 48);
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
    this.scene.fog = new THREE.Fog(bgHex, 13, 30);
    this.renderer.setClearColor(bgHex, 1);
  }

  public updateState(next: StageState): void {
    const prevMode = this.state.stageMode;
    const modeChanged = next.stageMode !== prevMode;
    const dishChanged = next.dish !== this.state.dish;
    const presetChanged = next.cameraPreset !== this.state.cameraPreset;
    const nameChanged = next.studentName !== this.state.studentName;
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
          next.dish === 'parfait' ? STUDIO_BG_HERO_PARFAIT : STUDIO_BG_HERO_PIZZA;
        this.scene.background = new THREE.Color(bgHex);
        this.scene.fog = new THREE.Fog(bgHex, 14, 32);
        this.renderer.setClearColor(bgHex, 1);
      }
    }

    this.syncStageState(next, false, modeChanged || dishChanged || presetChanged, snapToppings);
  }

  public triggerConfettiBurst(): void {
    this.heroFlourish?.triggerConfettiBurst();
  }

  public pulseTopping(toppingId: ToppingId): void {
    this.pulsedToppingId = toppingId;
    this.pulseTimer = 1.15;
  }

  public triggerPizzaProjectile(toppingId: PizzaToppingId): void {
    const handle = this.pizzaRig.toppings[toppingId];
    if (!handle) return;

    const worldAngles = [-2.55, -0.58, 2.72, 0.42];
    const worldAngle = worldAngles[this.projectileThrowCount % worldAngles.length];
    this.projectileThrowCount += 1;

    const localThrowAngle = worldAngle + this.pizzaTurntable.rotation.y;
    handle.launchFromOffscreen(localThrowAngle);
    handle.visible = true;
    handle.isEntering = true;
    handle.progress = 0;
    handle.applyProgress(0, true);
  }

  private syncPizzaHandle(
    handle: PizzaToppingHandle,
    show: boolean,
    snap: boolean
  ): void {
    const wasVisible = handle.visible;
    handle.visible = show;
    if (snap) {
      handle.isEntering = true;
      handle.progress = show ? 1 : 0;
      handle.applyProgress(handle.progress, true);
      return;
    }
    if (!wasVisible && show) {
      handle.isEntering = true;
      handle.progress = 0;
      handle.applyProgress(0, true);
    } else if (wasVisible && !show) {
      handle.isEntering = false;
    }
  }

  private syncStageState(
    next: StageState,
    snapImmediately: boolean,
    reframeCamera = true,
    snapToppings = false
  ): void {
    const isSelect = next.stageMode === 'select';
    const shouldSnapToppings = snapImmediately || snapToppings;

    if (isSelect) {
      this.parfaitTurntable.visible = true;
      this.pizzaTurntable.visible = true;
      this.parfaitTurntable.position.set(-2.25, 0, 0);
      this.pizzaTurntable.position.set(2.15, 0, 0.15);

      const showcaseFruits: ParfaitFruitId[] = [
        'strawberries',
        'bananas',
        'kiwis',
        'cherries',
        'oranges',
      ];
      for (const [id, handle] of Object.entries(this.parfaitRig.toppings) as [
        ParfaitFruitId,
        AnimatedToppingHandle,
      ][]) {
        const show = showcaseFruits.includes(id);
        handle.visible = show;
        if (shouldSnapToppings) {
          handle.progress = show ? 1 : 0;
          this.applyToppingTransform(handle);
        }
      }

      const showcasePizza: PizzaToppingId[] = [
        'tomatoes',
        'mushrooms',
        'green_peppers',
        'onions',
        'corn',
      ];
      for (const [id, handle] of Object.entries(this.pizzaRig.toppings) as [
        PizzaToppingId,
        PizzaToppingHandle,
      ][]) {
        this.syncPizzaHandle(handle, showcasePizza.includes(id), shouldSnapToppings);
      }
    } else {
      const showParfait = next.dish === 'parfait';
      this.parfaitTurntable.visible = showParfait;
      this.pizzaTurntable.visible = !showParfait;
      this.parfaitTurntable.position.set(0, 0, 0);
      this.pizzaTurntable.position.set(0, 0, 0);

      const selectedSet = new Set(next.selectedToppings);
      if (showParfait) {
        for (const [id, handle] of Object.entries(this.parfaitRig.toppings) as [
          ParfaitFruitId,
          AnimatedToppingHandle,
        ][]) {
          handle.visible = selectedSet.has(id);
          if (shouldSnapToppings) {
            handle.progress = handle.visible ? 1 : 0;
            this.applyToppingTransform(handle);
          }
        }
      } else {
        for (const [id, handle] of Object.entries(this.pizzaRig.toppings) as [
          PizzaToppingId,
          PizzaToppingHandle,
        ][]) {
          this.syncPizzaHandle(handle, selectedSet.has(id), shouldSnapToppings);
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
    const aspect = this.camera.aspect || 1.6;
    const narrowScale = aspect < 1.0 ? 1.38 : 1.0;

    if (s.stageMode === 'select') {
      _camGoalPos.set(0, 4.35 * narrowScale, 9.4 * narrowScale);
      _camGoalTarget.set(0, 1.05, 0);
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

    // Pizza framing
    if (s.cameraPreset === 'top') {
      _camGoalPos.set(0, 6.6 * narrowScale, 1.05 * narrowScale);
      _camGoalTarget.set(0, 0.15, 0.3);
    } else {
      _camGoalPos.set(0, 4.45 * narrowScale, 5.55 * narrowScale);
      _camGoalTarget.set(0, 0.18, 0.25);
    }
  }

  private applyToppingTransform(handle: AnimatedToppingHandle, extraPulse = 0): void {
    const p = handle.progress;
    if (p <= 0.005) {
      handle.group.visible = false;
      handle.group.scale.setScalar(0.001);
      return;
    }
    handle.group.visible = true;
    const eased = 1 - Math.pow(1 - p, 3);
    const bounce = Math.sin(p * Math.PI) * 0.08;
    const scale = Math.min(1.22, eased + bounce + extraPulse * 0.16);
    handle.group.scale.setScalar(Math.max(0.01, scale));
    handle.group.position.y = handle.targetY + (1 - eased) * 0.65 + extraPulse * 0.24;
  }

  private animateToppings(map: Record<string, AnimatedToppingHandle>, dt: number): void {
    const speed = 6.5;
    for (const [id, handle] of Object.entries(map)) {
      const target = handle.visible ? 1 : 0;
      const isPulsed = this.pulseTimer > 0 && this.pulsedToppingId === id;
      const extraPulse = isPulsed ? Math.sin((this.pulseTimer / 1.15) * Math.PI * 2) * 0.5 + 0.5 : 0;

      if (Math.abs(handle.progress - target) > 0.002 || isPulsed) {
        handle.progress = THREE.MathUtils.damp(handle.progress, target, speed, dt);
        if (Math.abs(handle.progress - target) <= 0.005) {
          handle.progress = target;
        }
        this.applyToppingTransform(handle, extraPulse);
      } else if (handle.visible && handle.group.position.y !== handle.targetY) {
        this.applyToppingTransform(handle, 0);
      }
    }
  }

  private animatePizzaToppings(dt: number): void {
    const enterDuration = 0.86;
    const exitDuration = 0.24;
    for (const [id, handle] of Object.entries(this.pizzaRig.toppings)) {
      const target = handle.visible ? 1 : 0;
      if (handle.progress !== target) {
        if (target === 1) {
          handle.progress = Math.min(1, handle.progress + dt / enterDuration);
        } else {
          handle.progress = Math.max(0, handle.progress - dt / exitDuration);
        }
        handle.applyProgress(handle.progress, handle.isEntering);
      }

      if (this.pulseTimer > 0 && this.pulsedToppingId === id && handle.visible) {
        const lift = Math.sin((this.pulseTimer / 1.15) * Math.PI) * 0.28;
        handle.group.position.y = lift;
      } else if (handle.group.position.y !== 0) {
        handle.group.position.y = 0;
      }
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

    // Hero Pizza Oven Slide-Out Animation: glides piping hot out of the brick oven on its wooden peel!
    if (this.heroMode && this.state.dish === 'pizza') {
      if (this.pizzaOvenSlideProgress < 1) {
        this.pizzaOvenSlideProgress = Math.min(1, this.pizzaOvenSlideProgress + dt * 1.15);
      }
      const easeOut = 1 - Math.pow(1 - this.pizzaOvenSlideProgress, 3);
      // Starts inside glowing oven mouth (z = -1.65) and settles halfway pulled out (z = 0.22)
      this.pizzaTurntable.position.z = THREE.MathUtils.lerp(-1.65, 0.22, easeOut);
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
    }

    if (this.state.stageMode === 'select') {
      const parfTargetScale = this.state.hoverDish === 'parfait' ? 1.06 : 1.0;
      const pizzaTargetScale = this.state.hoverDish === 'pizza' ? 1.06 : 1.0;
      this.parfaitTurntable.scale.setScalar(
        THREE.MathUtils.damp(this.parfaitTurntable.scale.x, parfTargetScale, 8, dt)
      );
      this.pizzaTurntable.scale.setScalar(
        THREE.MathUtils.damp(this.pizzaTurntable.scale.x, pizzaTargetScale, 8, dt)
      );
    } else {
      this.parfaitTurntable.scale.setScalar(1);
      this.pizzaTurntable.scale.setScalar(1);
    }

    this.animateToppings(this.parfaitRig.toppings, dt);
    this.animatePizzaToppings(dt);
    this.heroEnv?.update(this.elapsedSec, this.state.dish);
    this.heroFlourish?.update(dt, this.elapsedSec, this.state.dish);

    if (this.hasCameraGoal && !this.userDragging) {
      const alpha = 1 - Math.exp(-6.5 * dt);
      this.camera.position.lerp(_camGoalPos, alpha);
      this.controls.target.lerp(_camGoalTarget, alpha);
      if (
        this.camera.position.distanceToSquared(_camGoalPos) < 0.0008 &&
        this.controls.target.distanceToSquared(_camGoalTarget) < 0.0008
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
    this.controls.dispose();
    this.parfaitRig.dispose();
    this.pizzaRig.dispose();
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
