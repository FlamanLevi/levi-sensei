import * as THREE from 'three';
import {
  createClassroomRenderer,
  createRoomEnvironmentPMREM,
  getCappedAnisotropy,
  type Classroom3DContext,
  type RoomEnvironmentHandle,
} from '@/utils/classroom3d';
import type { ParfaitPizzaOrder } from '../types';
import type { BistroShowcaseCallbacks, ProjectedDishSlot } from './BistroShowcaseStage';
import {
  createBrushedSteelTexture,
  createCheckerFloorTexture,
  createDarkWoodFloorTexture,
  createItalianStripeWallpaperTexture,
  createStoneOvenTexture,
  createSubwayTileTexture,
  createTrattoriaGinghamTexture,
  createWoodWainscotingTexture,
} from './venueTextures';

const MAX_TICKETS = 40;
const _dummy = new THREE.Object3D();
const _projVec = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _pointer = new THREE.Vector2();

interface TicketSlot {
  x: number;
  y: number;
  z: number;
  row: number;
}

/**
 * Full 3D Old-World Italian Trattoria Pizzeria Dining Room Stage!
 * - Dark hardwood floor, wood-panel wainscoting half-walls & red/white/green striped Italian wallpaper
 * - Foreground dressed trattoria dining tables with gingham tablecloths, flower vases & flickering candles
 * - Wide arched open kitchen pass-through window revealing the tiled kitchen & glowing brick oven behind
 * - Up to 40 mystery order tickets clipped to taut stainless strings across the pass-through window
 * - Clicking any ticket shifts into the Brick-Oven Kitchen Hero Reveal!
 */
export class PizzeriaDiningStage {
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
  private ticketSlots: TicketSlot[] = [];
  private popStartTimes: Map<string, number> = new Map();

  // Instanced mystery hanging tickets
  private ticketPaperInst: THREE.InstancedMesh;
  private ticketClipInst: THREE.InstancedMesh;
  private ticketHitInst: THREE.InstancedMesh;
  private highlightFrame: THREE.Mesh;

  // Animated candle flames & distant brick oven glow
  private candleFlames: THREE.Mesh[] = [];
  private ovenGlowLight: THREE.PointLight | null = null;

  private extraGeos: THREE.BufferGeometry[] = [];
  private extraMats: THREE.Material[] = [];
  private extraTexs: THREE.Texture[] = [];

  private frameId = 0;
  private isDisposed = false;
  private lastTimeMs = performance.now();
  private elapsedSec = 0;
  private lastProjectionEmitMs = 0;

  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerClickBound: (e: MouseEvent) => void;

  constructor(container: HTMLElement, callbacks: BistroShowcaseCallbacks) {
    this.callbacks = callbacks;

    const bgHex = 0x241712;
    this.ctx3d = createClassroomRenderer(container, {
      fov: 39,
      near: 0.1,
      far: 80,
      isStudentView: false,
      enableDrs: true,
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposure: 1.05,
      clearColor: bgHex,
      cameraPosition: [0, 3.35, 11.4],
      cameraLookAt: [0, 3.05, -2.5],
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
    this.scene.fog = new THREE.Fog(bgHex, 18, 38);

    this.envHandle = createRoomEnvironmentPMREM(this.renderer, 0.05);
    this.scene.environment = this.envHandle.texture;
    this.scene.environmentIntensity = 0.52;

    // Warm candlelight trattoria lighting
    const hemi = new THREE.HemisphereLight(0xffe9cc, 0x3b2316, 0.78);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffdca8, 1.35);
    key.position.set(4, 9, 8);
    this.scene.add(key);

    const kitchenFill = new THREE.PointLight(0xfff5e4, 7.5, 18, 1.4);
    kitchenFill.position.set(0, 5.2, -3.2);
    this.scene.add(kitchenFill);

    const aniso = getCappedAnisotropy(this.renderer, this.ctx3d.gpuProfile);
    this.buildTrattoriaRoom(aniso);
    this.buildKitchenPassThroughVista(aniso);
    this.buildForegroundDiningTables(aniso);

    // === INSTANCED MYSTERY HANGING TICKETS (40-Ticket Capacity) ===
    const ticketGeo = new THREE.BoxGeometry(0.68, 0.88, 0.02);
    // Pivot slightly near top edge so tickets swing from their clip!
    ticketGeo.translate(0, -0.44, 0);
    const ticketMat = new THREE.MeshStandardMaterial({
      color: 0xfef9eb,
      roughness: 0.82,
    });
    this.extraGeos.push(ticketGeo);
    this.extraMats.push(ticketMat);
    this.ticketPaperInst = new THREE.InstancedMesh(ticketGeo, ticketMat, MAX_TICKETS);
    this.ticketPaperInst.count = 0;
    this.scene.add(this.ticketPaperInst);

    const clipGeo = new THREE.BoxGeometry(0.14, 0.14, 0.06);
    const clipMat = new THREE.MeshStandardMaterial({
      color: 0xd9b465,
      metalness: 0.85,
      roughness: 0.25,
    });
    this.extraGeos.push(clipGeo);
    this.extraMats.push(clipMat);
    this.ticketClipInst = new THREE.InstancedMesh(clipGeo, clipMat, MAX_TICKETS);
    this.ticketClipInst.count = 0;
    this.scene.add(this.ticketClipInst);

    const hitGeo = new THREE.BoxGeometry(0.84, 1.0, 0.15);
    hitGeo.translate(0, -0.44, 0);
    const hitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.extraGeos.push(hitGeo);
    this.extraMats.push(hitMat);
    this.ticketHitInst = new THREE.InstancedMesh(hitGeo, hitMat, MAX_TICKETS);
    this.ticketHitInst.count = 0;
    this.scene.add(this.ticketHitInst);

    // Golden glowing highlight border for Roulette & hover
    const frameGeo = new THREE.BoxGeometry(0.78, 0.98, 0.05);
    frameGeo.translate(0, -0.44, 0);
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.95,
      roughness: 0.2,
    });
    this.extraGeos.push(frameGeo);
    this.extraMats.push(frameMat);
    this.highlightFrame = new THREE.Mesh(frameGeo, frameMat);
    this.highlightFrame.visible = false;
    this.scene.add(this.highlightFrame);

    this.onPointerMoveBound = (e) => this.handlePointerMove(e);
    this.onPointerClickBound = (e) => this.handlePointerClick(e);
    this.renderer.domElement.addEventListener('pointermove', this.onPointerMoveBound);
    this.renderer.domElement.addEventListener('click', this.onPointerClickBound);

    this.tick();
  }

  private buildTrattoriaRoom(aniso: number): void {
    // 1. Dark walnut hardwood floor
    const floorTex = createDarkWoodFloorTexture(7, 6, aniso);
    this.extraTexs.push(floorTex);
    const floorGeo = new THREE.PlaneGeometry(34, 24);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.56,
      metalness: 0.05,
    });
    this.extraGeos.push(floorGeo);
    this.extraMats.push(floorMat);
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.set(0, 0, 2);
    this.scene.add(floor);

    // 2. Wood-panel wainscoting half-walls + Italian Red/White/Green striped upper wallpaper!
    const wainscotTex = createWoodWainscotingTexture(9, 1, aniso);
    const flankStripeTex = createItalianStripeWallpaperTexture(3.2, 1, aniso);
    const topStripeTex = createItalianStripeWallpaperTexture(6.6, 1, aniso);
    const sideStripeTex = createItalianStripeWallpaperTexture(9, 1, aniso);
    this.extraTexs.push(wainscotTex, flankStripeTex, topStripeTex, sideStripeTex);

    const wainscotMat = new THREE.MeshStandardMaterial({ map: wainscotTex, roughness: 0.62 });
    const flankStripeMat = new THREE.MeshStandardMaterial({ map: flankStripeTex, roughness: 0.85 });
    const topStripeMat = new THREE.MeshStandardMaterial({ map: topStripeTex, roughness: 0.85 });
    const sideStripeMat = new THREE.MeshStandardMaterial({ map: sideStripeTex, roughness: 0.85 });
    const darkOakMat = new THREE.MeshStandardMaterial({ color: 0x3b2113, roughness: 0.54 });
    this.extraMats.push(wainscotMat, flankStripeMat, topStripeMat, sideStripeMat, darkOakMat);

    // Wider central open kitchen pass-through window (x: -6.6..+6.6 = 13.2 wide, y: 1.72..6.05)
    // Comfortably fits 12 tickets x 3 rows = 36 orders completely INSIDE the window!
    const lowerBackGeo = new THREE.BoxGeometry(28, 1.72, 0.35);
    this.extraGeos.push(lowerBackGeo);
    const lowerBack = new THREE.Mesh(lowerBackGeo, wainscotMat);
    lowerBack.position.set(0, 0.86, -2.55);
    this.scene.add(lowerBack);

    // Left & right upper striped wallpaper wall sections flanking the wider window
    const flankGeo = new THREE.BoxGeometry(6.8, 6.1, 0.35);
    this.extraGeos.push(flankGeo);
    const leftFlank = new THREE.Mesh(flankGeo, flankStripeMat);
    leftFlank.position.set(-10.1, 4.75, -2.55);
    this.scene.add(leftFlank);
    const rightFlank = new THREE.Mesh(flankGeo, flankStripeMat);
    rightFlank.position.set(10.1, 4.75, -2.55);
    this.scene.add(rightFlank);

    // Header lintel wall cleanly above pass-through window (flush width = 13.4)
    const topLintelGeo = new THREE.BoxGeometry(13.4, 1.85, 0.35);
    this.extraGeos.push(topLintelGeo);
    const topLintel = new THREE.Mesh(topLintelGeo, topStripeMat);
    topLintel.position.set(0, 6.95, -2.55);
    this.scene.add(topLintel);

    // Side walls (wood wainscoting bottom + red/white/green striped wallpaper top)
    const sideLowerGeo = new THREE.PlaneGeometry(20, 2.2);
    const sideUpperGeo = new THREE.PlaneGeometry(20, 6.2);
    this.extraGeos.push(sideLowerGeo, sideUpperGeo);
    for (const side of [-1, 1]) {
      const sLow = new THREE.Mesh(sideLowerGeo, wainscotMat);
      sLow.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
      sLow.position.set(side * 12.2, 1.1, 4);
      this.scene.add(sLow);

      const sUp = new THREE.Mesh(sideUpperGeo, sideStripeMat);
      sUp.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
      sUp.position.set(side * 12.2, 5.3, 4);
      this.scene.add(sUp);
    }

    // Dark oak timber frame around the wide open pass-through window
    const postGeo = new THREE.BoxGeometry(0.3, 4.5, 0.48);
    const beamGeo = new THREE.BoxGeometry(13.8, 0.3, 0.48);
    this.extraGeos.push(postGeo, beamGeo);
    for (const px of [-6.75, 6.75]) {
      const post = new THREE.Mesh(postGeo, darkOakMat);
      post.position.set(px, 3.85, -2.5);
      this.scene.add(post);
    }
    const topBeam = new THREE.Mesh(beamGeo, darkOakMat);
    topBeam.position.set(0, 6.08, -2.5);
    this.scene.add(topBeam);

    // Stainless steel pass-through service shelf ledge
    const steelTex = createBrushedSteelTexture(5, 1, aniso);
    this.extraTexs.push(steelTex);
    const steelMat = new THREE.MeshStandardMaterial({
      map: steelTex,
      metalness: 0.78,
      roughness: 0.25,
    });
    this.extraMats.push(steelMat);
    const ledgeGeo = new THREE.BoxGeometry(13.6, 0.14, 0.95);
    this.extraGeos.push(ledgeGeo);
    const ledge = new THREE.Mesh(ledgeGeo, steelMat);
    ledge.position.set(0, 1.72, -2.42);
    this.scene.add(ledge);

    // 3 Taut Stainless Ticket Wires cleanly inside the window (row 3 ends well above sill!)
    const wireGeo = new THREE.CylinderGeometry(0.014, 0.014, 13.2, 6);
    wireGeo.rotateZ(Math.PI / 2);
    this.extraGeos.push(wireGeo);
    const wireYs = [5.46, 4.24, 3.02];
    for (const wy of wireYs) {
      const wire = new THREE.Mesh(wireGeo, steelMat);
      wire.position.set(0, wy, -2.3);
      this.scene.add(wire);
    }

    // 3 Brass Kitchen Pass-Through Heat Lamps hanging above the window
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd9a84e,
      metalness: 0.85,
      roughness: 0.22,
    });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffdf99 });
    this.extraMats.push(brassMat, bulbMat);
    const lampConeGeo = new THREE.ConeGeometry(0.36, 0.28, 16, 1, true);
    const bulbGeo = new THREE.SphereGeometry(0.11, 10, 8);
    this.extraGeos.push(lampConeGeo, bulbGeo);

    for (const lx of [-4.2, 0, 4.2]) {
      const shade = new THREE.Mesh(lampConeGeo, brassMat);
      shade.position.set(lx, 5.88, -2.18);
      this.scene.add(shade);
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(lx, 5.76, -2.18);
      this.scene.add(bulb);
    }
  }

  /** Recessed Pizzeria Kitchen glimpsed right through the open pass-through window! */
  private buildKitchenPassThroughVista(aniso: number): void {
    const subwayTex = createSubwayTileTexture(7, 3, aniso);
    const checkerTex = createCheckerFloorTexture(6, 3, aniso);
    const stoneTex = createStoneOvenTexture(3, 2, aniso);
    this.extraTexs.push(subwayTex, checkerTex, stoneTex);

    const tileMat = new THREE.MeshStandardMaterial({ map: subwayTex, roughness: 0.35 });
    const floorMat = new THREE.MeshStandardMaterial({ map: checkerTex, roughness: 0.45 });
    const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.86 });
    const fireMat = new THREE.MeshBasicMaterial({ color: 0xff7b1c });
    this.extraMats.push(tileMat, floorMat, stoneMat, fireMat);

    // Kitchen back white subway-tile wall behind the wider window
    const kBackGeo = new THREE.PlaneGeometry(16, 7.5);
    this.extraGeos.push(kBackGeo);
    const kBack = new THREE.Mesh(kBackGeo, tileMat);
    kBack.position.set(0, 4.2, -6.4);
    this.scene.add(kBack);

    // Kitchen floor strip visible through pass-through
    const kFloorGeo = new THREE.PlaneGeometry(16, 4.5);
    kFloorGeo.rotateX(-Math.PI / 2);
    this.extraGeos.push(kFloorGeo);
    const kFloor = new THREE.Mesh(kFloorGeo, floorMat);
    kFloor.position.set(0, 0.05, -4.6);
    this.scene.add(kFloor);

    // Distant curved stone wood-fired pizza oven dome visible inside the kitchen!
    const domeGeo = new THREE.SphereGeometry(2.15, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.55);
    this.extraGeos.push(domeGeo);
    const dome = new THREE.Mesh(domeGeo, stoneMat);
    dome.position.set(0, 2.35, -5.6);
    this.scene.add(dome);

    const hearthGeo = new THREE.CylinderGeometry(2.2, 2.25, 2.35, 22);
    this.extraGeos.push(hearthGeo);
    const hearth = new THREE.Mesh(hearthGeo, stoneMat);
    hearth.position.set(0, 1.18, -5.6);
    this.scene.add(hearth);

    // Warm glowing arched firebox mouth visible right behind the tickets!
    const mouthGeo = new THREE.CircleGeometry(0.85, 18, 0, Math.PI);
    this.extraGeos.push(mouthGeo);
    const mouth = new THREE.Mesh(mouthGeo, fireMat);
    mouth.position.set(0, 2.45, -3.55);
    this.scene.add(mouth);

    const ovenGlow = new THREE.PointLight(0xff7a21, 9.0, 12, 1.4);
    ovenGlow.position.set(0, 2.95, -3.3);
    this.scene.add(ovenGlow);
    this.ovenGlowLight = ovenGlow;
  }

  /** Foreground Old-World Trattoria Tables with gingham tablecloths, flower vases & candles! */
  private buildForegroundDiningTables(aniso: number): void {
    const ginghamTex = createTrattoriaGinghamTexture(3, 3, aniso);
    this.extraTexs.push(ginghamTex);

    const clothMat = new THREE.MeshStandardMaterial({ map: ginghamTex, roughness: 0.85 });
    const waxMat = new THREE.MeshStandardMaterial({ color: 0xfff8e7, roughness: 0.6 });
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
    const vaseMat = new THREE.MeshPhysicalMaterial({
      color: 0xd9f99d,
      transparent: true,
      opacity: 0.65,
      roughness: 0.15,
    });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.65 });
    const petalRedMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.45 });
    const petalYellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd4a84f,
      metalness: 0.85,
      roughness: 0.22,
    });
    this.extraMats.push(
      clothMat,
      waxMat,
      flameMat,
      vaseMat,
      stemMat,
      petalRedMat,
      petalYellowMat,
      brassMat
    );

    const topGeo = new THREE.CylinderGeometry(1.55, 1.65, 0.62, 24);
    const holderGeo = new THREE.CylinderGeometry(0.11, 0.15, 0.06, 12);
    const candleGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.34, 10);
    const flameGeo = new THREE.ConeGeometry(0.045, 0.14, 8);
    const vaseGeo = new THREE.CylinderGeometry(0.08, 0.12, 0.28, 12);
    const stemGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.34, 6);
    const flowerGeo = new THREE.SphereGeometry(0.075, 8, 6);
    this.extraGeos.push(topGeo, holderGeo, candleGeo, flameGeo, vaseGeo, stemGeo, flowerGeo);

    // Two cozy foreground tables framing the lower-left and lower-right edges
    const tableSpots: [number, number][] = [
      [-5.1, 4.25],
      [5.1, 4.25],
    ];

    for (const [tx, tz] of tableSpots) {
      const tbl = new THREE.Group();
      tbl.position.set(tx, 0, tz);

      const cloth = new THREE.Mesh(topGeo, clothMat);
      cloth.position.y = 1.02;
      tbl.add(cloth);

      // Brass candle holder + flickering candle
      const holder = new THREE.Mesh(holderGeo, brassMat);
      holder.position.set(tx < 0 ? 0.35 : -0.35, 1.36, -0.15);
      tbl.add(holder);

      const candle = new THREE.Mesh(candleGeo, waxMat);
      candle.position.set(tx < 0 ? 0.35 : -0.35, 1.54, -0.15);
      tbl.add(candle);

      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(tx < 0 ? 0.35 : -0.35, 1.78, -0.15);
      tbl.add(flame);
      this.candleFlames.push(flame);

      // Glass bud vase + tiny bouquet of red & yellow trattoria flowers
      const vx = tx < 0 ? -0.15 : 0.15;
      const vase = new THREE.Mesh(vaseGeo, vaseMat);
      vase.position.set(vx, 1.47, 0.12);
      tbl.add(vase);

      const blooms: [number, number, number, THREE.Material][] = [
        [0, 0.28, 0, petalRedMat],
        [0.09, 0.24, 0.06, petalYellowMat],
        [-0.08, 0.25, -0.04, petalRedMat],
      ];
      for (const [bx, by, bz, mat] of blooms) {
        const stem = new THREE.Mesh(stemGeo, stemMat);
        stem.position.set(vx + bx * 0.5, 1.54, 0.12 + bz * 0.5);
        tbl.add(stem);
        const fl = new THREE.Mesh(flowerGeo, mat);
        fl.position.set(vx + bx, 1.56 + by, 0.12 + bz);
        tbl.add(fl);
      }

      this.scene.add(tbl);
    }
  }

  public updateOrders(
    orders: ParfaitPizzaOrder[],
    presentedMap: Record<string, boolean>,
    highlightedPlayerId: string | null
  ): void {
    const now = performance.now();
    const clamped = orders.slice(0, MAX_TICKETS);

    for (const o of clamped) {
      const prev = this.orders.find((p) => p.playerId === o.playerId);
      if (!prev || prev.updatedAt !== o.updatedAt) {
        this.popStartTimes.set(o.playerId, now);
      }
    }

    this.orders = clamped;
    this.presentedMap = presentedMap;
    this.highlightedPlayerId = highlightedPlayerId;

    this.computeTicketLayout(clamped.length);
    this.syncInstances(now);
  }

  private computeTicketLayout(count: number): void {
    // 3 taut stainless wires cleanly inside the wider pass-through window (12 per row = 36, up to 14/row = 40!)
    const wireYs = [5.46, 4.24, 3.02];
    const z = -2.28;

    const cols = count <= 12 ? Math.max(6, count) : count <= 36 ? 12 : Math.ceil(count / 3);
    const spacingX = cols > 12 ? 12.1 / (cols - 1) : cols >= 12 ? 1.04 : 1.15;

    const slots: TicketSlot[] = [];
    for (let i = 0; i < count; i++) {
      const row = Math.min(2, Math.floor(i / cols));
      const idxInRow = i % cols;
      const itemsInRow = Math.min(cols, count - row * cols);
      const rowWidth = (itemsInRow - 1) * spacingX;
      const x = -rowWidth / 2 + idxInRow * spacingX;
      slots.push({ x, y: wireYs[row], z, row });
    }
    this.ticketSlots = slots;
  }

  private syncInstances(nowMs: number): void {
    const paperColorFresh = new THREE.Color(0xfef9eb);
    const paperColorDone = new THREE.Color(0xd1fae5);

    for (let i = 0; i < this.orders.length; i++) {
      const order = this.orders[i];
      const slot = this.ticketSlots[i];
      if (!slot) continue;

      const popStart = this.popStartTimes.get(order.playerId) ?? 0;
      const ageSec = Math.min(1, Math.max(0, (nowMs - popStart) / 420));
      const easeOut = 1 - Math.pow(1 - ageSec, 3);
      const bounce = ageSec < 1 ? Math.sin(ageSec * Math.PI) * 0.14 : 0;

      const isActive =
        order.playerId === this.highlightedPlayerId ||
        order.playerId === this.hoveredPlayerId;
      const scale = Math.max(0.01, (easeOut + bounce) * (isActive ? 1.16 : 1.0));
      // Gentle breeze flutter on hanging order slips
      const swayX = Math.sin(this.elapsedSec * 2.1 + i * 0.85) * 0.055;
      const swayZ = Math.cos(this.elapsedSec * 1.6 + i * 1.15) * 0.03;

      _dummy.position.set(slot.x, slot.y, slot.z + (isActive ? 0.18 : 0));
      _dummy.rotation.set(swayX, 0, swayZ);
      _dummy.scale.setScalar(scale);
      _dummy.updateMatrix();
      this.ticketPaperInst.setMatrixAt(i, _dummy.matrix);
      this.ticketPaperInst.setColorAt(
        i,
        this.presentedMap[order.playerId] ? paperColorDone : paperColorFresh
      );

      // Clip on wire
      _dummy.position.set(slot.x, slot.y, slot.z + (isActive ? 0.18 : 0));
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(easeOut);
      _dummy.updateMatrix();
      this.ticketClipInst.setMatrixAt(i, _dummy.matrix);

      // Hitbox
      _dummy.position.set(slot.x, slot.y, slot.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      this.ticketHitInst.setMatrixAt(i, _dummy.matrix);
    }

    this.ticketPaperInst.count = this.orders.length;
    this.ticketPaperInst.instanceMatrix.needsUpdate = true;
    if (this.ticketPaperInst.instanceColor) {
      this.ticketPaperInst.instanceColor.needsUpdate = true;
    }
    this.ticketClipInst.count = this.orders.length;
    this.ticketClipInst.instanceMatrix.needsUpdate = true;
    this.ticketHitInst.count = this.orders.length;
    this.ticketHitInst.instanceMatrix.needsUpdate = true;

    const targetId = this.highlightedPlayerId || this.hoveredPlayerId;
    const targetIdx = targetId ? this.orders.findIndex((o) => o.playerId === targetId) : -1;
    if (targetIdx >= 0 && this.ticketSlots[targetIdx]) {
      const sl = this.ticketSlots[targetIdx];
      this.highlightFrame.visible = true;
      this.highlightFrame.position.set(sl.x, sl.y, sl.z + 0.14);
      const pulse = 1.08 + Math.sin(this.elapsedSec * 9) * 0.05;
      this.highlightFrame.scale.setScalar(pulse);
    } else {
      this.highlightFrame.visible = false;
    }
  }

  private pickOrderAtClientPos(clientX: number, clientY: number): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_pointer, this.camera);
    const hits = _raycaster.intersectObject(this.ticketHitInst, false);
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
      const slot = this.ticketSlots[i];
      if (!slot) continue;
      // Project directly onto the center of each hanging ticket slip!
      _projVec.set(slot.x, slot.y - 0.44, slot.z + 0.08);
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

    // Subtle candle flame & wood-fired brick oven firelight flicker
    for (let i = 0; i < this.candleFlames.length; i++) {
      const f = this.candleFlames[i];
      const flick = 0.9 + Math.sin(this.elapsedSec * 14 + i * 3.1) * 0.14;
      f.scale.set(1, flick, 1);
    }
    if (this.ovenGlowLight) {
      this.ovenGlowLight.intensity =
        8.5 + Math.sin(this.elapsedSec * 9.5) * 1.4 + Math.cos(this.elapsedSec * 15) * 0.7;
    }

    // Gentle ambient sway in the dining room
    this.camera.position.x = Math.sin(this.elapsedSec * 0.28) * 0.16;
    this.camera.lookAt(0, 3.45, -2.35);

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

    this.ticketPaperInst.dispose();
    this.ticketClipInst.dispose();
    this.ticketHitInst.dispose();

    this.extraGeos.forEach((g) => g.dispose());
    this.extraMats.forEach((m) => m.dispose());
    this.extraTexs.forEach((t) => t.dispose());
    this.envHandle.dispose();
    this.ctx3d.cleanup();
  }
}
