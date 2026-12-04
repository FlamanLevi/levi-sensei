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
  getBurgerDrinkDef,
  getBurgerProteinDef,
  getBurgerSideDef,
  normalizeBurgerConfig,
} from '../orderRules';
import type { ParfaitPizzaOrder } from '../types';
import type { BistroShowcaseCallbacks, ProjectedDishSlot } from './BistroShowcaseStage';
import { createCheckerFloorTexture, createSubwayTileTexture } from './venueTextures';

const MAX_ORDERS = 40;
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _projVec = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _pointer = new THREE.Vector2();

interface DinerSlotPos {
  x: number;
  y: number;
  z: number;
}

/**
 * Full 3D Retro Burger Diner Pass-Through Stage (Burgers Only — up to 40 live 3D meal trays!).
 * - Bright retro diner atmosphere with black-and-white checkered floor, subway tile walls,
 *   red vinyl trim, glowing chrome pass-through shelves, and neon golden accent strip.
 * - Up to 40 instanced red diner meal trays showing each student's stacked burger (patty color &
 *   height!), optional golden fries/side carton, and colorful drink cup (< 15 draw calls total!).
 */
export class BurgerDinerStage {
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
  private popStartTimes = new Map<string, number>();
  private slotPositions: DinerSlotPos[] = [];

  // Instanced meal tray meshes (1 draw call per part -> ~10 draw calls total for 40 full meals!)
  private shadowInst: THREE.InstancedMesh;
  private hitCylinderInst: THREE.InstancedMesh;
  private trayInst: THREE.InstancedMesh;
  private bunBottomInst: THREE.InstancedMesh;
  private pattyInst: THREE.InstancedMesh;
  private cheeseInst: THREE.InstancedMesh;
  private lettuceInst: THREE.InstancedMesh;
  private bunTopInst: THREE.InstancedMesh;
  private sideInst: THREE.InstancedMesh;
  private drinkInst: THREE.InstancedMesh;
  private starBadgeInst: THREE.InstancedMesh;
  private highlightRing: THREE.Mesh;

  private extraGeos: THREE.BufferGeometry[] = [];
  private extraMats: THREE.Material[] = [];
  private extraTexs: THREE.Texture[] = [];

  private camGoalPos = new THREE.Vector3(0, 4.3, 12.2);
  private camGoalLook = new THREE.Vector3(0, 3.0, -2.5);
  private camCurrentLook = new THREE.Vector3(0, 3.0, -2.5);

  private frameId = 0;
  private isDisposed = false;
  private lastTimeMs = performance.now();
  private elapsedSec = 0;
  private lastProjectionMs = 0;

  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerClickBound: (e: MouseEvent) => void;
  private onPointerLeaveBound: () => void;

  constructor(container: HTMLElement, callbacks: BistroShowcaseCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    const bgHex = 0xf4eee6;
    this.ctx3d = createClassroomRenderer(container, {
      fov: 40,
      near: 0.1,
      far: 80,
      isStudentView: false,
      enableDrs: true,
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposure: 1.06,
      clearColor: bgHex,
      cameraPosition: [this.camGoalPos.x, this.camGoalPos.y, this.camGoalPos.z],
      cameraLookAt: [this.camGoalLook.x, this.camGoalLook.y, this.camGoalLook.z],
      onContextLost: () => {
        window.cancelAnimationFrame(this.frameId);
      },
      onContextRestored: () => {
        this.lastTimeMs = performance.now();
        this.frameId = window.requestAnimationFrame(this.tick);
      },
    });
    this.renderer = this.ctx3d.renderer;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.camera = this.ctx3d.camera;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(bgHex);
    this.scene.fog = new THREE.Fog(bgHex, 18, 42);

    this.envHandle = createRoomEnvironmentPMREM(this.renderer, 0.04);
    this.scene.environment = this.envHandle.texture;
    this.scene.environmentIntensity = 0.72;

    // Warm, bright retro diner lighting
    const hemi = new THREE.HemisphereLight(0xfff9f0, 0xead8c5, 0.92);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff4e0, 1.38);
    key.position.set(5, 11, 10);
    this.scene.add(key);

    const warmFill = new THREE.DirectionalLight(0xffd8b0, 0.55);
    warmFill.position.set(-7, 6, 4);
    this.scene.add(warmFill);

    const aniso = getCappedAnisotropy(this.renderer, this.ctx3d.gpuProfile);
    this.buildDinerVenue(aniso);

    // Contact shadow discs
    const shadowGeo = new THREE.PlaneGeometry(1.18, 0.92);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: getSharedContactShadowTexture(),
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.extraGeos.push(shadowGeo);
    this.extraMats.push(shadowMat);
    this.shadowInst = new THREE.InstancedMesh(shadowGeo, shadowMat, MAX_ORDERS);
    this.shadowInst.count = 0;
    this.scene.add(this.shadowInst);

    // Invisible hit proxy boxes for easy clicking on any tray
    const hitGeo = new THREE.BoxGeometry(1.15, 0.95, 0.9);
    hitGeo.translate(0, 0.45, 0);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.extraGeos.push(hitGeo);
    this.extraMats.push(hitMat);
    this.hitCylinderInst = new THREE.InstancedMesh(hitGeo, hitMat, MAX_ORDERS);
    this.hitCylinderInst.count = 0;
    this.scene.add(this.hitCylinderInst);

    // Red retro meal trays
    const trayGeo = new THREE.BoxGeometry(1.06, 0.05, 0.76);
    trayGeo.translate(0, 0.025, 0);
    const trayMat = new THREE.MeshStandardMaterial({ color: 0xc92626, roughness: 0.35 });
    this.extraGeos.push(trayGeo);
    this.extraMats.push(trayMat);
    this.trayInst = new THREE.InstancedMesh(trayGeo, trayMat, MAX_ORDERS);
    this.trayInst.count = 0;
    this.scene.add(this.trayInst);

    // Mini burger bottom buns
    const bunBotGeo = new THREE.CylinderGeometry(0.27, 0.25, 0.09, 14);
    const bunMat = new THREE.MeshStandardMaterial({ color: 0xdf953c, roughness: 0.6 });
    this.extraGeos.push(bunBotGeo);
    this.extraMats.push(bunMat);
    this.bunBottomInst = new THREE.InstancedMesh(bunBotGeo, bunMat, MAX_ORDERS);
    this.bunBottomInst.count = 0;
    this.scene.add(this.bunBottomInst);

    // Mini patties (up to 3 per burger, colored per protein!)
    const pattyGeo = new THREE.CylinderGeometry(0.26, 0.27, 0.08, 14);
    const pattyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 });
    this.extraGeos.push(pattyGeo);
    this.extraMats.push(pattyMat);
    this.pattyInst = new THREE.InstancedMesh(pattyGeo, pattyMat, MAX_ORDERS * 3);
    this.pattyInst.count = 0;
    this.scene.add(this.pattyInst);

    // Mini melted cheese squares
    const chGeo = new THREE.BoxGeometry(0.46, 0.03, 0.46);
    const chMat = new THREE.MeshStandardMaterial({ color: 0xf9b822, roughness: 0.35 });
    this.extraGeos.push(chGeo);
    this.extraMats.push(chMat);
    this.cheeseInst = new THREE.InstancedMesh(chGeo, chMat, MAX_ORDERS);
    this.cheeseInst.count = 0;
    this.scene.add(this.cheeseInst);

    // Mini crisp lettuce tufts
    const letGeo = new THREE.CylinderGeometry(0.29, 0.28, 0.04, 12);
    const letMat = new THREE.MeshStandardMaterial({ color: 0x6ec244, roughness: 0.48 });
    this.extraGeos.push(letGeo);
    this.extraMats.push(letMat);
    this.lettuceInst = new THREE.InstancedMesh(letGeo, letMat, MAX_ORDERS);
    this.lettuceInst.count = 0;
    this.scene.add(this.lettuceInst);

    // Mini domed sesame top buns
    const bunTopGeo = new THREE.SphereGeometry(0.28, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
    bunTopGeo.scale(1.0, 0.58, 1.0);
    this.extraGeos.push(bunTopGeo);
    this.bunTopInst = new THREE.InstancedMesh(bunTopGeo, bunMat, MAX_ORDERS);
    this.bunTopInst.count = 0;
    this.scene.add(this.bunTopInst);

    // Mini side cartons / bowls (colored by side choice!)
    const sideGeo = new THREE.BoxGeometry(0.26, 0.26, 0.22);
    sideGeo.translate(0, 0.13, 0);
    const sideMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 });
    this.extraGeos.push(sideGeo);
    this.extraMats.push(sideMat);
    this.sideInst = new THREE.InstancedMesh(sideGeo, sideMat, MAX_ORDERS);
    this.sideInst.count = 0;
    this.scene.add(this.sideInst);

    // Mini drink cups / bottles (colored by drink choice!)
    const drinkGeo = new THREE.CylinderGeometry(0.11, 0.085, 0.36, 12);
    drinkGeo.translate(0, 0.18, 0);
    const drinkMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 });
    this.extraGeos.push(drinkGeo);
    this.extraMats.push(drinkMat);
    this.drinkInst = new THREE.InstancedMesh(drinkGeo, drinkMat, MAX_ORDERS);
    this.drinkInst.count = 0;
    this.scene.add(this.drinkInst);

    // Presented star badges
    const starGeo = new THREE.OctahedronGeometry(0.12, 0);
    const starMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.4,
      metalness: 0.5,
      roughness: 0.2,
    });
    this.extraGeos.push(starGeo);
    this.extraMats.push(starMat);
    this.starBadgeInst = new THREE.InstancedMesh(starGeo, starMat, MAX_ORDERS);
    this.starBadgeInst.count = 0;
    this.scene.add(this.starBadgeInst);

    // Roulette / hover highlight ring
    const ringGeo = new THREE.RingGeometry(0.56, 0.68, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
    });
    this.extraGeos.push(ringGeo);
    this.extraMats.push(ringMat);
    this.highlightRing = new THREE.Mesh(ringGeo, ringMat);
    this.highlightRing.visible = false;
    this.scene.add(this.highlightRing);

    this.onPointerMoveBound = (e) => this.handlePointerMove(e);
    this.onPointerClickBound = (e) => this.handlePointerClick(e);
    this.onPointerLeaveBound = () => {
      if (this.hoveredPlayerId !== null) {
        this.hoveredPlayerId = null;
        this.renderer.domElement.style.cursor = 'default';
      }
    };
    this.renderer.domElement.addEventListener('pointermove', this.onPointerMoveBound);
    this.renderer.domElement.addEventListener('click', this.onPointerClickBound);
    this.renderer.domElement.addEventListener('pointerleave', this.onPointerLeaveBound);

    this.tick();
  }

  private buildDinerVenue(aniso: number): void {
    const checkerTex = createCheckerFloorTexture(14, 10, aniso);
    const subwayTex = createSubwayTileTexture(10, 5, aniso);
    this.extraTexs.push(checkerTex, subwayTex);

    const floorMat = new THREE.MeshStandardMaterial({ map: checkerTex, roughness: 0.35 });
    const wallMat = new THREE.MeshStandardMaterial({ map: subwayTex, roughness: 0.42 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xd62828, roughness: 0.34 });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xe6e9ef,
      metalness: 0.88,
      roughness: 0.2,
    });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfbf6ec, roughness: 0.45 });
    const neonMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
    this.extraMats.push(floorMat, wallMat, redMat, chromeMat, creamMat, neonMat);

    // Checkered diner floor
    const floorGeo = new THREE.PlaneGeometry(34, 24);
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, 1);
    this.scene.add(floor);
    this.extraGeos.push(floorGeo);

    // Subway-tiled back & side walls
    const backWallGeo = new THREE.PlaneGeometry(30, 14);
    const backWall = new THREE.Mesh(backWallGeo, wallMat);
    backWall.position.set(0, 6.2, -5.2);
    this.scene.add(backWall);
    this.extraGeos.push(backWallGeo);

    const sideWallGeo = new THREE.PlaneGeometry(20, 14);
    const leftWall = new THREE.Mesh(sideWallGeo, wallMat);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(-12.5, 6.2, 2);
    this.scene.add(leftWall);

    const rightWall = new THREE.Mesh(sideWallGeo, wallMat);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.set(12.5, 6.2, 2);
    this.scene.add(rightWall);
    this.extraGeos.push(sideWallGeo);

    // Retro red diner wall stripes & chrome rails
    const bandGeo = new THREE.BoxGeometry(28, 0.9, 0.16);
    const band = new THREE.Mesh(bandGeo, redMat);
    band.position.set(0, 0.95, -5.05);
    this.scene.add(band);
    this.extraGeos.push(bandGeo);

    // Retro Burger Diner Overhead Marquee Sign
    const signFrameGeo = new THREE.BoxGeometry(10.5, 1.35, 0.34);
    const signFrame = new THREE.Mesh(signFrameGeo, redMat);
    signFrame.position.set(0, 7.65, -3.55);
    this.scene.add(signFrame);
    this.extraGeos.push(signFrameGeo);

    const signCanvas = document.createElement('canvas');
    signCanvas.width = 1024;
    signCanvas.height = 160;
    const sctx = signCanvas.getContext('2d')!;
    sctx.fillStyle = '#1e293b';
    sctx.fillRect(0, 0, 1024, 160);
    sctx.strokeStyle = '#ffd166';
    sctx.lineWidth = 10;
    sctx.strokeRect(10, 10, 1004, 140);
    sctx.fillStyle = '#ffd166';
    sctx.font = '900 72px system-ui, -apple-system, sans-serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText('★  RETRO BURGER DINER  ★', 512, 84);
    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    this.extraTexs.push(signTex);
    const signFaceMat = new THREE.MeshBasicMaterial({ map: signTex });
    this.extraMats.push(signFaceMat);
    const signFaceGeo = new THREE.PlaneGeometry(9.9, 1.08);
    const signFace = new THREE.Mesh(signFaceGeo, signFaceMat);
    signFace.position.set(0, 7.65, -3.37);
    this.scene.add(signFace);
    this.extraGeos.push(signFaceGeo);

    // 4-Tier Chrome Diner Pass-Through Order Shelves (holds up to 40 trays cleanly!)
    const shelfYs = [1.55, 2.85, 4.15, 5.45];
    const shelfGeo = new THREE.BoxGeometry(12.8, 0.12, 1.3);
    const neonBarGeo = new THREE.BoxGeometry(12.82, 0.04, 0.05);
    this.extraGeos.push(shelfGeo, neonBarGeo);
    for (const sy of shelfYs) {
      const shelf = new THREE.Mesh(shelfGeo, chromeMat);
      shelf.position.set(0, sy - 0.06, -2.5);
      this.scene.add(shelf);

      const neon = new THREE.Mesh(neonBarGeo, neonMat);
      neon.position.set(0, sy - 0.01, -1.85);
      this.scene.add(neon);
    }

    // Foreground Diner Serving Counter
    const counterBaseGeo = new THREE.BoxGeometry(16, 1.15, 2.2);
    const counterBase = new THREE.Mesh(counterBaseGeo, redMat);
    counterBase.position.set(0, 0.575, 2.5);
    this.scene.add(counterBase);

    const counterTopGeo = new THREE.BoxGeometry(16.4, 0.14, 2.45);
    const counterTop = new THREE.Mesh(counterTopGeo, creamMat);
    counterTop.position.set(0, 1.2, 2.5);
    this.scene.add(counterTop);
    this.extraGeos.push(counterBaseGeo, counterTopGeo);
  }

  public updateOrders(
    orders: ParfaitPizzaOrder[],
    presentedMap: Record<string, boolean>,
    highlightedPlayerId: string | null,
  ): void {
    const now = performance.now();
    const capped = orders.slice(0, MAX_ORDERS);
    for (const o of capped) {
      if (!this.popStartTimes.has(o.playerId)) {
        this.popStartTimes.set(o.playerId, now);
      }
    }
    this.orders = capped;
    this.presentedMap = presentedMap;
    this.highlightedPlayerId = highlightedPlayerId;
    this.computeSlotPositions();
    this.updateCameraGoal();
    this.syncInstances(now);
    this.emitProjections(true);
  }

  private computeSlotPositions(): void {
    const n = this.orders.length;
    this.slotPositions = [];
    if (n === 0) return;

    const shelfYs = [1.55, 2.85, 4.15, 5.45];
    const perRow = n <= 8 ? Math.max(4, n) : n <= 20 ? 8 : 10;
    const rows = Math.min(4, Math.ceil(n / perRow));
    const maxW = 11.4;

    let idx = 0;
    for (let r = 0; r < rows; r++) {
      const remaining = n - idx;
      const countInRow = Math.min(perRow, remaining);
      const stepX = countInRow > 1 ? Math.min(1.42, maxW / (countInRow - 1)) : 0;
      const startX = -((countInRow - 1) * stepX) / 2;
      const y = shelfYs[r];
      for (let c = 0; c < countInRow; c++) {
        this.slotPositions.push({
          x: startX + c * stepX,
          y,
          z: -2.42,
        });
        idx++;
      }
    }
  }

  private updateCameraGoal(): void {
    const n = this.orders.length;
    if (n <= 8) {
      this.camGoalPos.set(0, 3.05, 8.6);
      this.camGoalLook.set(0, 2.35, -2.4);
    } else if (n <= 20) {
      this.camGoalPos.set(0, 3.75, 11.2);
      this.camGoalLook.set(0, 3.05, -2.4);
    } else {
      this.camGoalPos.set(0, 4.35, 13.4);
      this.camGoalLook.set(0, 3.55, -2.4);
    }
  }

  private syncInstances(nowMs: number): void {
    let pattyIdx = 0;
    let cheeseIdx = 0;
    let lettuceIdx = 0;
    let sideIdx = 0;
    let drinkIdx = 0;
    let starIdx = 0;

    const dishScale = this.orders.length > 27 ? 0.88 : this.orders.length > 16 ? 0.96 : 1.08;

    for (let i = 0; i < this.orders.length; i++) {
      const order = this.orders[i];
      const slot = this.slotPositions[i];
      if (!slot) continue;

      const cfg = normalizeBurgerConfig(order.burgerConfig);
      const popStart = this.popStartTimes.get(order.playerId) ?? 0;
      const ageSec = Math.min(1, Math.max(0, (nowMs - popStart) / 460));
      const easeOut = 1 - Math.pow(1 - ageSec, 3);
      const bounce = ageSec < 1 ? Math.sin(ageSec * Math.PI) * 0.14 : 0;
      const isActive =
        order.playerId === this.highlightedPlayerId ||
        order.playerId === this.hoveredPlayerId;
      const activeLift = isActive ? 0.14 : 0;
      const s = Math.max(0.01, (easeOut + bounce) * dishScale * (isActive ? 1.12 : 1.0));
      const rotY = Math.sin(this.elapsedSec * 0.55 + i * 0.7) * 0.16;
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);

      // Shadow & Hit Box
      _dummy.position.set(slot.x, slot.y + 0.008, slot.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(dishScale * easeOut);
      _dummy.updateMatrix();
      this.shadowInst.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(slot.x, slot.y, slot.z);
      _dummy.scale.setScalar(dishScale);
      _dummy.updateMatrix();
      this.hitCylinderInst.setMatrixAt(i, _dummy.matrix);

      // Red meal tray
      _dummy.position.set(slot.x, slot.y + activeLift, slot.z);
      _dummy.rotation.set(0, rotY, 0);
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();
      this.trayInst.setMatrixAt(i, _dummy.matrix);

      // Burger stack positioned on left of tray (or centered if no side/drink)
      const hasExtras = Boolean(cfg.side || cfg.drink);
      const bxLocal = hasExtras ? -0.2 : 0;
      const bx = slot.x + bxLocal * cosR * s;
      const bz = slot.z - bxLocal * sinR * s;
      let by = slot.y + activeLift + 0.09 * s;

      _dummy.position.set(bx, by, bz);
      _dummy.rotation.set(0, rotY, 0);
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();
      this.bunBottomInst.setMatrixAt(i, _dummy.matrix);
      by += 0.08 * s;

      const proteinHex = getBurgerProteinDef(cfg.protein).colorHex;
      for (let p = 0; p < cfg.pattyCount; p++) {
        _dummy.position.set(bx, by, bz);
        _dummy.rotation.set(0, rotY, 0);
        _dummy.scale.setScalar(s);
        _dummy.updateMatrix();
        this.pattyInst.setMatrixAt(pattyIdx, _dummy.matrix);
        _color.setHex(proteinHex);
        this.pattyInst.setColorAt(pattyIdx, _color);
        pattyIdx++;
        by += 0.078 * s;
      }

      if (cfg.extras.includes('cheese')) {
        _dummy.position.set(bx, by, bz);
        _dummy.rotation.set(0, rotY + Math.PI * 0.25, 0);
        _dummy.scale.setScalar(s);
        _dummy.updateMatrix();
        this.cheeseInst.setMatrixAt(cheeseIdx++, _dummy.matrix);
        by += 0.028 * s;
      }

      if (cfg.veggies.length > 0) {
        _dummy.position.set(bx, by, bz);
        _dummy.rotation.set(0, rotY, 0);
        _dummy.scale.setScalar(s);
        _dummy.updateMatrix();
        this.lettuceInst.setMatrixAt(lettuceIdx++, _dummy.matrix);
        by += 0.042 * s;
      }

      _dummy.position.set(bx, by, bz);
      _dummy.rotation.set(0, rotY, 0);
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();
      this.bunTopInst.setMatrixAt(i, _dummy.matrix);

      // Optional Side on front-right of tray
      if (cfg.side) {
        const sxLocal = 0.28;
        const szLocal = 0.14;
        _dummy.position.set(
          slot.x + (sxLocal * cosR + szLocal * sinR) * s,
          slot.y + activeLift + 0.05 * s,
          slot.z + (-sxLocal * sinR + szLocal * cosR) * s,
        );
        _dummy.rotation.set(0, rotY, 0);
        _dummy.scale.setScalar(s);
        _dummy.updateMatrix();
        this.sideInst.setMatrixAt(sideIdx, _dummy.matrix);
        _color.setHex(getBurgerSideDef(cfg.side)?.colorHex ?? 0xf4c132);
        this.sideInst.setColorAt(sideIdx, _color);
        sideIdx++;
      }

      // Optional Drink on back-right of tray
      if (cfg.drink) {
        const dxLocal = 0.28;
        const dzLocal = -0.17;
        _dummy.position.set(
          slot.x + (dxLocal * cosR + dzLocal * sinR) * s,
          slot.y + activeLift + 0.05 * s,
          slot.z + (-dxLocal * sinR + dzLocal * cosR) * s,
        );
        _dummy.rotation.set(0, rotY, 0);
        _dummy.scale.setScalar(s);
        _dummy.updateMatrix();
        this.drinkInst.setMatrixAt(drinkIdx, _dummy.matrix);
        _color.setHex(getBurgerDrinkDef(cfg.drink)?.colorHex ?? 0x3b1a0d);
        this.drinkInst.setColorAt(drinkIdx, _color);
        drinkIdx++;
      }

      // Presented badge star
      if (this.presentedMap[order.playerId]) {
        const floatY = slot.y + 0.92 * dishScale + Math.sin(this.elapsedSec * 2.6 + i) * 0.04;
        _dummy.position.set(slot.x + 0.36 * dishScale, floatY, slot.z + 0.18);
        _dummy.rotation.set(0, this.elapsedSec * 1.6 + i, 0);
        _dummy.scale.setScalar(dishScale);
        _dummy.updateMatrix();
        this.starBadgeInst.setMatrixAt(starIdx++, _dummy.matrix);
      }
    }

    this.shadowInst.count = this.orders.length;
    this.shadowInst.instanceMatrix.needsUpdate = true;
    this.hitCylinderInst.count = this.orders.length;
    this.hitCylinderInst.instanceMatrix.needsUpdate = true;
    this.trayInst.count = this.orders.length;
    this.trayInst.instanceMatrix.needsUpdate = true;
    this.bunBottomInst.count = this.orders.length;
    this.bunBottomInst.instanceMatrix.needsUpdate = true;
    this.bunTopInst.count = this.orders.length;
    this.bunTopInst.instanceMatrix.needsUpdate = true;

    this.pattyInst.count = pattyIdx;
    this.pattyInst.instanceMatrix.needsUpdate = true;
    if (this.pattyInst.instanceColor) this.pattyInst.instanceColor.needsUpdate = true;

    this.cheeseInst.count = cheeseIdx;
    this.cheeseInst.instanceMatrix.needsUpdate = true;
    this.lettuceInst.count = lettuceIdx;
    this.lettuceInst.instanceMatrix.needsUpdate = true;

    this.sideInst.count = sideIdx;
    this.sideInst.instanceMatrix.needsUpdate = true;
    if (this.sideInst.instanceColor) this.sideInst.instanceColor.needsUpdate = true;

    this.drinkInst.count = drinkIdx;
    this.drinkInst.instanceMatrix.needsUpdate = true;
    if (this.drinkInst.instanceColor) this.drinkInst.instanceColor.needsUpdate = true;

    this.starBadgeInst.count = starIdx;
    this.starBadgeInst.instanceMatrix.needsUpdate = true;

    const targetId = this.highlightedPlayerId || this.hoveredPlayerId;
    const targetIdx = targetId ? this.orders.findIndex((o) => o.playerId === targetId) : -1;
    if (targetIdx >= 0 && this.slotPositions[targetIdx]) {
      const sl = this.slotPositions[targetIdx];
      this.highlightRing.visible = true;
      this.highlightRing.position.set(sl.x, sl.y + 0.04, sl.z);
      const pulse = 1 + Math.sin(this.elapsedSec * 7) * 0.07;
      this.highlightRing.scale.setScalar(dishScale * pulse);
    } else {
      this.highlightRing.visible = false;
    }
  }

  private emitProjections(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastProjectionMs < 140) return;
    this.lastProjectionMs = now;

    if (this.container.clientWidth <= 0 || this.container.clientHeight <= 0) return;

    const projected: ProjectedDishSlot[] = [];
    for (let i = 0; i < this.orders.length; i++) {
      const order = this.orders[i];
      const slot = this.slotPositions[i];
      if (!slot) continue;
      _projVec.set(slot.x, slot.y - 0.14, slot.z + 0.42);
      _projVec.project(this.camera);
      if (_projVec.z > 1) continue;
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
    this.callbacks.onProjectedSlots?.(projected);
  }

  private pickOrderAtEvent(e: MouseEvent | PointerEvent): ParfaitPizzaOrder | null {
    if (this.orders.length === 0) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_pointer, this.camera);
    const hits = _raycaster.intersectObject(this.hitCylinderInst, false);
    if (hits.length === 0 || hits[0].instanceId === undefined) return null;
    return this.orders[hits[0].instanceId] ?? null;
  }

  private handlePointerMove(e: PointerEvent): void {
    const hit = this.pickOrderAtEvent(e);
    const nextId = hit?.playerId ?? null;
    if (nextId !== this.hoveredPlayerId) {
      this.hoveredPlayerId = nextId;
      this.renderer.domElement.style.cursor = nextId ? 'pointer' : 'default';
      this.emitProjections(true);
    }
  }

  private handlePointerClick(e: MouseEvent): void {
    const hit = this.pickOrderAtEvent(e);
    if (hit) {
      this.callbacks.onSelectOrder(hit.playerId);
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

    const alpha = 1 - Math.exp(-4.5 * dt);
    const swayX = Math.sin(this.elapsedSec * 0.2) * 0.25;
    this.camera.position.lerp(
      _projVec.set(this.camGoalPos.x + swayX, this.camGoalPos.y, this.camGoalPos.z),
      alpha,
    );
    this.camCurrentLook.lerp(this.camGoalLook, alpha);
    this.camera.lookAt(this.camCurrentLook);

    this.syncInstances(now);
    this.emitProjections(false);

    this.renderer.render(this.scene, this.camera);
    this.frameId = window.requestAnimationFrame(this.tick);
  };

  public dispose(): void {
    this.isDisposed = true;
    window.cancelAnimationFrame(this.frameId);
    this.renderer.domElement.removeEventListener('pointermove', this.onPointerMoveBound);
    this.renderer.domElement.removeEventListener('click', this.onPointerClickBound);
    this.renderer.domElement.removeEventListener('pointerleave', this.onPointerLeaveBound);
    this.shadowInst.dispose();
    this.hitCylinderInst.dispose();
    this.trayInst.dispose();
    this.bunBottomInst.dispose();
    this.pattyInst.dispose();
    this.cheeseInst.dispose();
    this.lettuceInst.dispose();
    this.bunTopInst.dispose();
    this.sideInst.dispose();
    this.drinkInst.dispose();
    this.starBadgeInst.dispose();
    this.extraGeos.forEach((g) => g.dispose());
    this.extraMats.forEach((m) => m.dispose());
    this.extraTexs.forEach((t) => t.dispose());
    this.envHandle.dispose();
    this.ctx3d.cleanup();
  }
}
