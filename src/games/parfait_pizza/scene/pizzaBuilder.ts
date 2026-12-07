import * as THREE from 'three';
import { MAX_PIZZA_TOPPINGS, type PizzaToppingId } from '../orderRules';
import { CULINARY_METER_SCALE, type StudioTextureLibrary } from './textures';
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
  /** Optional world-space upward normal of tilted topping (defaults to 0, 1, 0). */
  nx?: number;
  ny?: number;
  nz?: number;
}

export interface PizzaRig {
  root: THREE.Group;
  cheeseMesh: THREE.Mesh;
  slots: PizzaSlotHandle[];
  setSlotTopping: (slotIndex: number, toppingId: PizzaToppingId | null) => void;
  setBaked: (baked: boolean) => void;
  setCheeseOpacity: (opacity: number) => void;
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

  // --- 4. Oven-Baked Melted Golden-Brown Cheese Layer (hidden while building, draped STRICTLY OVER toppings after Submit!) ---
  const bakedCheeseGroup = new THREE.Group();
  bakedCheeseGroup.visible = false;
  root.add(bakedCheeseGroup);

  const CHEESE_RADIUS = 1.56;
  const CHEESE_RINGS = 36;
  const CHEESE_SEGMENTS = 72;
  const {
    geometry: drapedCheeseGeo,
    baseXZ: drapedBaseXZ,
  } = createPolarCheeseBlanketGeometry(CHEESE_RADIUS, CHEESE_RINGS, CHEESE_SEGMENTS);
  trackGeo(drapedCheeseGeo);

  // Dynamic 256x256 melted mozzarella alpha map (flipY=false -> exact 1:1 world XZ to canvas XY mapping).
  // Paints thick golden melted mozzarella blankets + gooey melted strands RIGHT OVER each topping
  // while leaving organic translucent melt-glaze windows so every ingredient underneath is unmistakable!
  const alphaCanvas = document.createElement('canvas');
  alphaCanvas.width = 256;
  alphaCanvas.height = 256;
  const alphaCtx = alphaCanvas.getContext('2d');
  const dynamicCheeseAlphaTex = new THREE.CanvasTexture(alphaCanvas);
  dynamicCheeseAlphaTex.flipY = false;
  dynamicCheeseAlphaTex.wrapS = THREE.ClampToEdgeWrapping;
  dynamicCheeseAlphaTex.wrapT = THREE.ClampToEdgeWrapping;
  dynamicCheeseAlphaTex.minFilter = THREE.LinearFilter;
  dynamicCheeseAlphaTex.magFilter = THREE.LinearFilter;

  const bakedCheeseMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.bakedCheeseAlbedo,
      alphaMap: dynamicCheeseAlphaTex,
      bumpMap: textures.cheeseBump,
      bumpScale: 0.048,
      roughness: 0.3,
      metalness: 0.0,
      clearcoat: 0.42,
      clearcoatRoughness: 0.2,
      vertexColors: true,
      transparent: true,
      opacity: 0.99,
      depthWrite: false,
      side: THREE.FrontSide,
    }),
  );

  const drapedCheeseMesh = new THREE.Mesh(drapedCheeseGeo, bakedCheeseMat);
  drapedCheeseMesh.renderOrder = 4;
  drapedCheeseMesh.receiveShadow = true;
  bakedCheeseGroup.add(drapedCheeseMesh);

  // Organic baked mozzarella bubble dome centers sculpted directly into the draped blanket (0 extra draw calls!)
  const domeAnchors: [number, number, number, number][] = Array.from({ length: 18 }, (_, i) => {
    const a = i * GOLDEN_ANGLE + 0.72;
    const r = 0.18 + Math.sqrt((i + 0.5) / 18) * 1.12;
    const height = 0.015 + (i % 3) * 0.005;
    const invSigmaSq = 1 / (0.022 + (i % 4) * 0.005);
    return [Math.cos(a) * r, Math.sin(a) * r, height, invSigmaSq];
  });

  const cheeseVertexCount = 1 + CHEESE_RINGS * CHEESE_SEGMENTS;
  const cheeseMinClearance = new Float32Array(cheeseVertexCount);
  const cheeseHeightsA = new Float32Array(cheeseVertexCount);
  const cheeseHeightsB = new Float32Array(cheeseVertexCount);

  const paintDynamicCheeseAlpha = (samples: readonly BakedToppingSample[]) => {
    if (!alphaCtx) return;
    const size = 256;
    const half = size * 0.5;
    const pxPerUnit = size / (CHEESE_RADIUS * 2);

    // 1. Clear outside crust perimeter
    alphaCtx.globalCompositeOperation = 'source-over';
    alphaCtx.fillStyle = '#000000';
    alphaCtx.fillRect(0, 0, size, size);

    alphaCtx.save();
    // Clip to wavy hand-stretched mozzarella perimeter reaching right up near the golden cornicione crust
    alphaCtx.beginPath();
    const rimSteps = 64;
    for (let i = 0; i <= rimSteps; i++) {
      const a = (i / rimSteps) * Math.PI * 2;
      const rad = 123.5 + Math.sin(a * 6) * 2.4 + Math.cos(a * 11) * 1.6;
      const px = half + Math.cos(a) * rad;
      const py = half + Math.sin(a) * rad;
      if (i === 0) alphaCtx.moveTo(px, py);
      else alphaCtx.lineTo(px, py);
    }
    alphaCtx.closePath();
    alphaCtx.clip();

    // Rich melted mozzarella base covering the sauce valleys (~93% opaque)
    alphaCtx.fillStyle = '#ececec';
    alphaCtx.fillRect(0, 0, size, size);

    // Organic thick cheese pools across the pie right out toward the crust rim
    for (let i = 0; i < 40; i++) {
      const a = i * GOLDEN_ANGLE + 0.4;
      const r = Math.sqrt((i + 0.5) / 40) * 116;
      const cx = half + Math.cos(a) * r;
      const cy = half + Math.sin(a) * r;
      const rad = 12 + (i % 4) * 5;
      const g = alphaCtx.createRadialGradient(cx, cy, 1, cx, cy, rad);
      g.addColorStop(0, 'rgba(255,255,255,0.92)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      alphaCtx.fillStyle = g;
      alphaCtx.beginPath();
      alphaCtx.arc(cx, cy, rad, 0, Math.PI * 2);
      alphaCtx.fill();
    }

    // 2. PASS A — Offset translucent melted-glaze windows over each topping so every ingredient
    //    shines clearly through a warm glossy melted-cheese sheen (100% identifiable underneath!)
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      const cx = half + s.x * pxPerUnit;
      const cy = half + s.z * pxPerUnit;
      const rPx = Math.max(5.5, s.radius * pxPerUnit);
      const hash = Math.abs(Math.sin(s.x * 19.3 + s.z * 31.7 + i * 2.13));
      const ang = hash * Math.PI * 2;
      const isTiny = s.radius < 0.085;

      // Offset melt window slightly toward one side so the opposite side stays under thick cheese
      const wx = cx + Math.cos(ang) * rPx * (isTiny ? 0.1 : 0.24);
      const wy = cy + Math.sin(ang) * rPx * (isTiny ? 0.1 : 0.24);
      const wRad = rPx * (isTiny ? 0.92 : 0.88);

      const g = alphaCtx.createRadialGradient(wx, wy, wRad * 0.12, wx, wy, wRad);
      // Center thins down to ~18-24% warm glossy glaze so topping color/detail reads crisply underneath!
      g.addColorStop(0, isTiny ? 'rgba(54,54,54,0.82)' : 'rgba(42,42,42,0.88)');
      g.addColorStop(0.56, 'rgba(92,92,92,0.52)');
      g.addColorStop(1, 'rgba(236,236,236,0)');
      alphaCtx.fillStyle = g;
      alphaCtx.beginPath();
      alphaCtx.arc(wx, wy, wRad, 0, Math.PI * 2);
      alphaCtx.fill();
    }

    // 3. PASS B — Thick OPAQUE gooey melted mozzarella lobes & stretched ribbons draping
    //    RIGHT OVERTOP of every topping's edges and top face!
    alphaCtx.lineCap = 'round';
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      if (s.radius < 0.085) continue; // Keep corn kernels clearly visible in their melted cheese pockets
      const cx = half + s.x * pxPerUnit;
      const cy = half + s.z * pxPerUnit;
      const rPx = s.radius * pxPerUnit;
      const hash = Math.abs(Math.sin(s.x * 19.3 + s.z * 31.7 + i * 2.13));
      const ang = hash * Math.PI * 2;

      // (a) Thick melted mozzarella lobe hugging the opposite shoulder/rim OVER the topping
      const lx = cx - Math.cos(ang) * rPx * 0.56;
      const ly = cy - Math.sin(ang) * rPx * 0.56;
      const lRad = rPx * 0.68;
      const lg = alphaCtx.createRadialGradient(lx, ly, lRad * 0.15, lx, ly, lRad);
      lg.addColorStop(0, 'rgba(255,255,255,0.97)');
      lg.addColorStop(0.65, 'rgba(250,250,250,0.78)');
      lg.addColorStop(1, 'rgba(255,255,255,0)');
      alphaCtx.fillStyle = lg;
      alphaCtx.beginPath();
      alphaCtx.arc(lx, ly, lRad, 0, Math.PI * 2);
      alphaCtx.fill();

      // (b) Primary gooey melted cheese ribbon draping right across the topping's face!
      const sAng = ang + 1.18 + (hash - 0.5) * 0.45;
      const span = rPx * 1.48;
      const x0 = cx - Math.cos(sAng) * span;
      const y0 = cy - Math.sin(sAng) * span;
      const x1 = cx + Math.cos(sAng) * span;
      const y1 = cy + Math.sin(sAng) * span;
      const bend = (hash > 0.5 ? 1 : -1) * rPx * 0.42;
      const qx = cx - Math.sin(sAng) * bend;
      const qy = cy + Math.cos(sAng) * bend;

      alphaCtx.strokeStyle = 'rgba(255,255,255,0.95)';
      alphaCtx.lineWidth = Math.max(2.6, rPx * 0.34);
      alphaCtx.beginPath();
      alphaCtx.moveTo(x0, y0);
      alphaCtx.quadraticCurveTo(qx, qy, x1, y1);
      alphaCtx.stroke();

      // (c) Secondary thinner stretched mozzarella strand crisscrossing near the edge
      const sAng2 = ang - 0.85;
      const span2 = rPx * 1.32;
      const offX = -Math.cos(ang) * rPx * 0.25;
      const offY = -Math.sin(ang) * rPx * 0.25;
      alphaCtx.strokeStyle = 'rgba(252,252,252,0.88)';
      alphaCtx.lineWidth = Math.max(1.8, rPx * 0.21);
      alphaCtx.beginPath();
      alphaCtx.moveTo(cx + offX - Math.cos(sAng2) * span2, cy + offY - Math.sin(sAng2) * span2);
      alphaCtx.quadraticCurveTo(
        cx + offX + Math.sin(sAng2) * rPx * 0.28,
        cy + offY - Math.cos(sAng2) * rPx * 0.28,
        cx + offX + Math.cos(sAng2) * span2,
        cy + offY + Math.sin(sAng2) * span2,
      );
      alphaCtx.stroke();
    }

    alphaCtx.restore();

    // 4. Tight soft perimeter feather right at the crust seam (leaves just a crisp artisanal sliver of sauce!)
    const edgeGrad = alphaCtx.createRadialGradient(half, half, 119, half, half, 127);
    edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
    edgeGrad.addColorStop(1, 'rgba(0,0,0,1)');
    alphaCtx.globalCompositeOperation = 'source-over';
    alphaCtx.fillStyle = edgeGrad;
    alphaCtx.fillRect(0, 0, size, size);

    dynamicCheeseAlphaTex.needsUpdate = true;
  };

  const evaluateDrapeEnvelope = (
    vx: number,
    vz: number,
    samples: readonly BakedToppingSample[],
  ): [number, number] => {
    const vr = Math.hypot(vx, vz);
    // Warm undulating molten mozzarella bed in the crimson sauce valleys
    let baseY =
      PIZZA_SURFACE_Y +
      0.016 +
      Math.sin(vx * 4.4 + 0.5) * Math.cos(vz * 4.4 - 0.35) * 0.005;

    // Sculpt soft organic oven-baked mozzarella domes directly into the blanket
    for (let b = 0; b < domeAnchors.length; b++) {
      const [bx, bz, bh, invSigSq] = domeAnchors[b];
      const ddx = vx - bx;
      const ddz = vz - bz;
      const dSq = ddx * ddx + ddz * ddz;
      if (dSq < 0.14) {
        baseY += bh * Math.exp(-dSq * invSigSq);
      }
    }

    let minClearY = baseY;
    let rawY = baseY;

    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      const dx = vx - s.x;
      const dz = vz - s.z;
      const maxReach = s.radius * 1.75;
      const dSq = dx * dx + dz * dz;
      if (dSq >= maxReach * maxReach) continue;

      const d = Math.sqrt(dSq);
      const norm = d / Math.max(0.055, s.radius);

      // Compute exact 3D upper surface height of this topping (accounting for Rapier 3D tilt!)
      const nx = s.nx ?? 0;
      const ny = Math.max(0.32, s.ny ?? 1);
      const nz = s.nz ?? 0;
      const tiltSin = Math.sqrt(Math.max(0, 1 - ny * ny));
      const maxPieceTopY = s.y + s.halfHeight * ny + s.radius * tiltSin;
      const rawPlaneY = s.y + (s.halfHeight - nx * dx - nz * dz) / ny;
      const pieceTopY = Math.min(maxPieceTopY + 0.006, Math.max(s.y + s.halfHeight * 0.7, rawPlaneY));

      // Guaranteed clearance strictly ABOVE the topping's top face across its full footprint (norm <= 1.08),
      // tapering smoothly down past the rim so cheese physically sits ON TOP of every tilted slice!
      const overTopY = pieceTopY + 0.018;
      if (norm <= 1.08) {
        if (overTopY > minClearY) minClearY = overTopY;
        if (overTopY > rawY) rawY = overTopY;
      } else {
        const t = Math.min(1, (norm - 1.08) / 0.67);
        const skirt = Math.cos(t * Math.PI * 0.5);
        const drapeH = baseY + Math.max(0, overTopY - baseY) * skirt * skirt;
        if (drapeH > rawY) rawY = drapeH;
      }
    }

    // Tuck cleanly into the inner cornicione crust seam (extended further out so cheese hugs the crust)
    if (vr > 1.44) {
      const edgeFade = Math.min(1, (vr - 1.44) / 0.12);
      const smoothEdge = edgeFade * edgeFade * (3 - 2 * edgeFade);
      rawY = THREE.MathUtils.lerp(rawY, PIZZA_SURFACE_Y + 0.01, smoothEdge);
      minClearY = THREE.MathUtils.lerp(minClearY, PIZZA_SURFACE_Y + 0.01, smoothEdge);
    }
    return [rawY, minClearY];
  };

  const drapeBakedCheese = (samples: readonly BakedToppingSample[]) => {
    const pos = drapedCheeseGeo.attributes.position as THREE.BufferAttribute;
    const col = drapedCheeseGeo.attributes.color as THREE.BufferAttribute;

    // 1. Evaluate exact upper-envelope height field across the polar blanket
    for (let i = 0; i < cheeseVertexCount; i++) {
      const vx = drapedBaseXZ[i * 2];
      const vz = drapedBaseXZ[i * 2 + 1];
      const [rawY, minClearY] = evaluateDrapeEnvelope(vx, vz, samples);
      cheeseHeightsA[i] = rawY;
      cheeseMinClearance[i] = minClearY;
    }

    // 2. Three lower-bound-clamped Laplacian smoothing passes:
    //    - Between toppings, cheese drapes in silky molten catenary curves
    //    - Directly over toppings, Math.max(smoothed, minClearance) guarantees cheese NEVER sinks underneath!
    let src = cheeseHeightsA;
    let dst = cheeseHeightsB;
    for (let pass = 0; pass < 3; pass++) {
      let ring1Sum = 0;
      for (let s = 0; s < CHEESE_SEGMENTS; s++) {
        ring1Sum += src[1 + s];
      }
      dst[0] = Math.max(cheeseMinClearance[0], src[0] * 0.45 + (ring1Sum / CHEESE_SEGMENTS) * 0.55);

      for (let r = 1; r <= CHEESE_RINGS; r++) {
        const ringStart = 1 + (r - 1) * CHEESE_SEGMENTS;
        if (r === CHEESE_RINGS) {
          for (let s = 0; s < CHEESE_SEGMENTS; s++) {
            const idx = ringStart + s;
            const prevS = ringStart + ((s + CHEESE_SEGMENTS - 1) % CHEESE_SEGMENTS);
            const nextS = ringStart + ((s + 1) % CHEESE_SEGMENTS);
            dst[idx] = Math.max(
              cheeseMinClearance[idx],
              src[idx] * 0.55 + (src[prevS] + src[nextS]) * 0.225,
            );
          }
          continue;
        }

        const innerStart = r === 1 ? 0 : 1 + (r - 2) * CHEESE_SEGMENTS;
        const outerStart = 1 + r * CHEESE_SEGMENTS;
        for (let s = 0; s < CHEESE_SEGMENTS; s++) {
          const idx = ringStart + s;
          const prevS = ringStart + ((s + CHEESE_SEGMENTS - 1) % CHEESE_SEGMENTS);
          const nextS = ringStart + ((s + 1) % CHEESE_SEGMENTS);
          const innerH = r === 1 ? src[0] : src[innerStart + s];
          const outerH = src[outerStart + s];
          const neighborAvg = (innerH + outerH + src[prevS] + src[nextS]) * 0.25;
          dst[idx] = Math.max(cheeseMinClearance[idx], src[idx] * 0.46 + neighborAvg * 0.54);
        }
      }

      const tmp = src;
      src = dst;
      dst = tmp;
    }

    // 3. Write draped heights + height-driven brick-oven golden caramelization vertex colors
    for (let i = 0; i < cheeseVertexCount; i++) {
      const h = src[i];
      pos.setY(i, h);

      const vx = drapedBaseXZ[i * 2];
      const vz = drapedBaseXZ[i * 2 + 1];
      const relief = Math.max(0, h - (PIZZA_SURFACE_Y + 0.016));
      const mottle =
        0.5 + 0.5 * Math.sin(vx * 5.6 + vz * 2.9 + 0.4) * Math.cos(vz * 6.2 - vx * 2.5);
      // Raised cheese mounds directly over toppings & baked bubbles caramelize warmer golden-brown!
      const toast = THREE.MathUtils.clamp((relief / 0.11) * 0.68 + mottle * 0.26 - 0.12, 0, 1);

      const cr = THREE.MathUtils.lerp(1.0, 0.78, toast);
      const cg = THREE.MathUtils.lerp(0.96, 0.49, toast);
      const cb = THREE.MathUtils.lerp(0.86, 0.2, toast);
      col.setXYZ(i, cr, cg, cb);
    }

    pos.needsUpdate = true;
    col.needsUpdate = true;
    drapedCheeseGeo.computeVertexNormals();

    // 4. Paint dynamic gooey mozzarella strands + offset melt-glaze windows aligned to the exact toppings
    paintDynamicCheeseAlpha(samples);
  };

  // Initialize default drape (even with 0 toppings, looks cleanly rippled)
  drapeBakedCheese([]);

  const setCheeseOpacity = (opacity: number) => {
    const clamped = THREE.MathUtils.clamp(opacity, 0, 1);
    bakedCheeseMat.opacity = clamped * 0.99;
    drapedCheeseMesh.visible = clamped > 0.005;
  };
  setCheeseOpacity(1);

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
    root: meterRoot,
    cheeseMesh: sauceMesh,
    slots,
    setSlotTopping,
    setBaked,
    setCheeseOpacity,
    drapeBakedCheese,
    beginInstanceFrame,
    pushInstanceQuat,
    emitKinematicSlot,
    commitInstanceFrame,
    dispose: () => {
      dynamicCheeseAlphaTex.dispose();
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
  const colors = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const baseXZ = new Float32Array(vertexCount * 2);
  const indices: number[] = [];

  // Initialize vertex colors to warm neutral white (updated on drape)
  colors.fill(1);

  // Center vertex (index 0)
  positions[0] = 0;
  positions[1] = PIZZA_SURFACE_Y + 0.015;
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
      positions[vIdx * 3 + 1] = PIZZA_SURFACE_Y + 0.015;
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
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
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
