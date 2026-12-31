import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SUZUKA_PATH_D, SUZUKA_SECTORS, SuzukaSector } from './SuzukaPathData';
import {
  SuzukaTrackThemeId,
  SuzukaTrackThemeConfig,
  EvaluatedSuzukaAtmosphere,
  getTrackTheme,
  evaluateSuzukaAtmosphere,
  DEFAULT_TRACK_THEME_ID,
} from '../trackThemes';
import {
  SpatialInstancedCuller,
  SpatialCullUpdateOptions,
} from './spatialInstancedCuller';
import { disposeObject3D } from '../../../utils/classroom3d';
import {
  getAsphaltNormalMap,
  getAsphaltRoughnessMap,
  getKerbNormalMap,
  getWaterRippleNormalMap,
  createWetPuddleUniforms,
  patchWetPuddleMaterial,
  type WetPuddleUniforms,
} from '../../../utils/classroomPbrTextures';
import {
  createVolumetricFogUniforms,
  syncVolumetricFogUniforms,
  applyVolumetricFogToObject3D,
  type VolumetricFogUniforms,
} from '../../../utils/classroomVolumetricFog';
import type { GrassMaskBounds } from '../../../utils/classroomGrassField';
import {
  getTreeBarkAlbedoMap,
  getTreeBarkNormalMap,
  getTreeFoliageAlbedoMap,
  getTreeFoliageNormalMap,
  createTreeFoliageUniforms,
  patchTreeFoliageMaterial,
  buildSculptedTrunkGeometry,
  buildScallopedPineCanopyGeometry,
  buildOrganicLobeCanopyGeometry,
  buildDesertPalmTrunkGeometry,
  buildDesertPalmCanopyGeometry,
} from '../../../utils/classroomTreeFoliage';

export interface SuzukaTrackSample {
  index: number;
  t: number; // 0.0 to 1.0 along circuit
  distanceMeters: number;
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  normal: THREE.Vector3;
  right: THREE.Vector3;
  quaternion: THREE.Quaternion;
  elevation: number;
  sector: SuzukaSector;
}

export interface SuzukaTrackWorld {
  root: THREE.Group;
  roadMesh: THREE.Mesh;
  leftKerbMesh: THREE.Mesh;
  rightKerbMesh: THREE.Mesh;
  bridgeGroup: THREE.Group;
  gantryGroup: THREE.Group;
  sceneryGroup: THREE.Group;
  updateScenery?: (dt: number) => void;
  updateFrustumCulling?: (
    frustum: THREE.Frustum,
    cameraPos: THREE.Vector3,
    options?: SpatialCullUpdateOptions
  ) => void;
  applyAtmosphere?: (atmo: EvaluatedSuzukaAtmosphere) => void;
  wetPuddleUniforms?: WetPuddleUniforms;
  volumetricFogUniforms?: VolumetricFogUniforms;
  lakeInfo?: { x: number; y: number; z: number; radius: number; scaleX: number; scaleZ: number } | null;
  grassMaskTex?: THREE.DataTexture;
  grassMaskBounds?: GrassMaskBounds;
  updateVisualFX?: (elapsedSec: number, rainIntensity: number, wetness: number, skyTintHex: number) => void;
  setTreeWeather?: (windAmp: number, snowCover: number) => void;
  setStartLights: (count: number) => void;
  samples: SuzukaTrackSample[];
  totalLengthMeters: number;
  evaluate: (progress: number, laneOffset?: number) => SuzukaSampleResult;
}

/** Standard Suzuka 3D Circuit World Length in meters (4010.31 SVG units * 0.64 scale = 2,566.6m) */
export { SUZUKA_CIRCUIT_LENGTH_METERS } from './suzukaPhysics';

export interface SuzukaSampleResult {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  normal: THREE.Vector3;
  right: THREE.Vector3;
  quaternion: THREE.Quaternion;
  sector: SuzukaSector;
}

const _bakePos = new THREE.Vector3();
const _bakeQuat = new THREE.Quaternion();
const _bakeEuler = new THREE.Euler();
const _bakeScale = new THREE.Vector3(1, 1, 1);
const _bakeColor = new THREE.Color();

function composeBakeMatrix(
  target: THREE.Matrix4,
  pos: THREE.Vector3 | readonly [number, number, number],
  quatOrRot?: THREE.Quaternion | readonly [number, number, number],
  scale?: THREE.Vector3 | readonly [number, number, number]
): THREE.Matrix4 {
  if (pos instanceof THREE.Vector3) {
    _bakePos.copy(pos);
  } else {
    _bakePos.set(pos[0], pos[1], pos[2]);
  }
  if (!quatOrRot) {
    _bakeQuat.identity();
  } else if (quatOrRot instanceof THREE.Quaternion) {
    _bakeQuat.copy(quatOrRot);
  } else {
    _bakeEuler.set(quatOrRot[0], quatOrRot[1], quatOrRot[2], 'XYZ');
    _bakeQuat.setFromEuler(_bakeEuler);
  }
  if (!scale) {
    _bakeScale.set(1, 1, 1);
  } else if (scale instanceof THREE.Vector3) {
    _bakeScale.copy(scale);
  } else {
    _bakeScale.set(scale[0], scale[1], scale[2]);
  }
  return target.compose(_bakePos, _bakeQuat, _bakeScale);
}

interface UvRect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

function bakeTransformedGeo(
  sourceGeo: THREE.BufferGeometry,
  matrix: THREE.Matrix4,
  options?: { colorHex?: number; keepUv?: boolean; uvRect?: UvRect }
): THREE.BufferGeometry {
  const g = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo.clone();
  g.applyMatrix4(matrix);
  if (!g.attributes.normal) {
    g.computeVertexNormals();
  }
  const keepUv = options?.keepUv || Boolean(options?.uvRect);
  if (!keepUv && g.attributes.uv) {
    g.deleteAttribute('uv');
  } else if (options?.uvRect && g.attributes.uv) {
    const { u0, v0, u1, v1 } = options.uvRect;
    const uvAttr = g.attributes.uv;
    const du = u1 - u0;
    const dv = v1 - v0;
    for (let i = 0; i < uvAttr.count; i++) {
      uvAttr.setXY(i, u0 + uvAttr.getX(i) * du, v0 + uvAttr.getY(i) * dv);
    }
    uvAttr.needsUpdate = true;
  }
  if (options?.colorHex !== undefined) {
    _bakeColor.setHex(options.colorHex);
    const count = g.attributes.position.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = _bakeColor.r;
      colors[i * 3 + 1] = _bakeColor.g;
      colors[i * 3 + 2] = _bakeColor.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  return g;
}

function createVertexEmissiveMaterial(
  emissiveIntensity: number,
  roughness: number,
  metalness: number
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness,
    metalness,
  });
  const uVColEmissive = { value: emissiveIntensity };
  mat.userData.uVColEmissive = uVColEmissive;
  mat.customProgramCacheKey = () => `suzuka-vcol-emissive`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uVColEmissive = uVColEmissive;
    shader.fragmentShader = `uniform float uVColEmissive;\n` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * uVColEmissive;'
    );
  };
  return mat;
}

function mergeStaticParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (parts.length === 0) return null;
  const merged = mergeGeometries(parts, false);
  for (const p of parts) {
    p.dispose();
  }
  return merged ?? null;
}

/**
 * Lightweight BufferGeometry merger for multi-tiered instanced trees & clouds (zero extra draw calls).
 * Computes smooth vertex normals BEFORE converting to non-indexed and optionally bakes a
 * bottom-to-top ambient-occlusion & top-sunlight vertex color gradient for rich 3D volume.
 */
function mergeSimpleGeometries(
  geos: THREE.BufferGeometry[],
  verticalAoOptions?: { minY: number; maxY: number; bottomShade: number; topBoost: number }
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];

  for (const g of geos) {
    // Compute smooth normals on the indexed mesh BEFORE un-indexing so foliage & clouds have soft shading
    g.computeVertexNormals();
    const nonIndexed = g.index ? g.toNonIndexed() : g;
    const posAttr = nonIndexed.getAttribute('position');
    const normAttr = nonIndexed.getAttribute('normal');
    for (let i = 0; i < posAttr.count; i++) {
      const px = posAttr.getX(i);
      const py = posAttr.getY(i);
      const pz = posAttr.getZ(i);
      positions.push(px, py, pz);

      let ny = 1;
      if (normAttr) {
        ny = normAttr.getY(i);
        normals.push(normAttr.getX(i), ny, normAttr.getZ(i));
      } else {
        normals.push(0, 1, 0);
      }

      if (verticalAoOptions) {
        const span = Math.max(0.1, verticalAoOptions.maxY - verticalAoOptions.minY);
        const hNorm = Math.max(0, Math.min(1, (py - verticalAoOptions.minY) / span));
        const hemiShade = 0.84 + 0.16 * Math.max(-1, Math.min(1, ny));
        const vShade =
          (verticalAoOptions.bottomShade +
            hNorm * (verticalAoOptions.topBoost - verticalAoOptions.bottomShade)) *
          hemiShade;
        colors.push(vShade, vShade, vShade);
      }
    }
    if (nonIndexed !== g) {
      nonIndexed.dispose();
    }
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  if (verticalAoOptions) {
    merged.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  }
  return merged;
}

/**
 * Grounded + C2 Viaduct Elevation Profile:
 * Keeps all ground-level sectors flush at Y = 0.0m and ramps the Back Straight
 * Overpass Viaduct (t in [0.67, 0.89]) up to +9.2m over the Degner crossing (t = 0.78).
 */
function getSmoothElevation(tNorm: number): number {
  const t = ((tNorm % 1.0) + 1.0) % 1.0;
  const bridgeStart = 0.67;
  const bridgeEnd = 0.89;
  if (t > bridgeStart && t < bridgeEnd) {
    const u = (t - bridgeStart) / (bridgeEnd - bridgeStart);
    return 9.2 * 0.5 * (1 - Math.cos(2 * Math.PI * u));
  }
  return 0.0;
}

let cachedCornerSpeedLimits: Float32Array | null = null;
let cachedSignedCurvatures: Float32Array | null = null;

export function getSuzukaCornerSpeedLimit(progress: number): number {
  const t = ((progress % 1.0) + 1.0) % 1.0;
  if (cachedCornerSpeedLimits && cachedCornerSpeedLimits.length > 0) {
    const idx = Math.floor(t * cachedCornerSpeedLimits.length) % cachedCornerSpeedLimits.length;
    return cachedCornerSpeedLimits[idx];
  }
  return 180;
}

/**
 * Normalized signed track curvature in [-1.0, +1.0]:
 * Negative = left-hand turn (inside apex on -right / left),
 * Positive = right-hand turn (inside apex on +right / right).
 */
export function getSuzukaSignedCurvature(progress: number): number {
  const t = ((progress % 1.0) + 1.0) % 1.0;
  if (cachedSignedCurvatures && cachedSignedCurvatures.length > 0) {
    const len = cachedSignedCurvatures.length;
    const rawPos = t * len;
    const idx0 = Math.floor(rawPos) % len;
    const idx1 = (idx0 + 1) % len;
    const frac = rawPos - Math.floor(rawPos);
    return cachedSignedCurvatures[idx0] * (1 - frac) + cachedSignedCurvatures[idx1] * frac;
  }
  return 0;
}

// Persistent texture caches (shared invariants + per-biome theme Maps)
const cachedStandardAsphaltTexs = new Map<SuzukaTrackThemeId, THREE.CanvasTexture>();
const cachedRedSpeedZoneTexs = new Map<SuzukaTrackThemeId, THREE.CanvasTexture>();
const cachedRunoffVergeTexs = new Map<SuzukaTrackThemeId, THREE.CanvasTexture>();
const cachedControlTowerWindowsTexs = new Map<SuzukaTrackThemeId, THREE.CanvasTexture>();
const cachedTurfTexs = new Map<SuzukaTrackThemeId, THREE.CanvasTexture>();
let cachedFiaKerbTex: THREE.CanvasTexture | null = null;
let cachedGrandstandSeatsTex: THREE.CanvasTexture | null = null;
let cachedCheeringCrowdAtlasTex: THREE.CanvasTexture | null = null;
let cachedHazardStripeTex: THREE.CanvasTexture | null = null;
let cachedCheckeredLineTex: THREE.CanvasTexture | null = null;
const cachedBillboardTexs = new Map<string, THREE.CanvasTexture>();

function createHighContrastAsphaltTexture(
  isRedSpeedZone: boolean = false,
  theme: SuzukaTrackThemeConfig = getTrackTheme(DEFAULT_TRACK_THEME_ID)
): THREE.CanvasTexture {
  const targetCache = isRedSpeedZone ? cachedRedSpeedZoneTexs : cachedStandardAsphaltTexs;
  const existing = targetCache.get(theme.id);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    if (isRedSpeedZone) {
      ctx.fillStyle = theme.asphaltRedBgHex;
      ctx.fillRect(0, 0, 512, 512);

      // Subtle darker rubberized racing grooves in left & right lanes
      ctx.fillStyle = theme.asphaltRedGrooveRgba;
      ctx.fillRect(96, 0, 92, 512);
      ctx.fillRect(324, 0, 92, 512);

      // Twin dark rubber braking tire-skid streaks in left & right wheel tracks
      for (const skidX of [112, 168, 340, 396]) {
        const skidGrad = ctx.createLinearGradient(skidX - 9, 0, skidX + 9, 0);
        skidGrad.addColorStop(0, 'rgba(8, 10, 14, 0)');
        skidGrad.addColorStop(0.5, 'rgba(8, 10, 14, 0.42)');
        skidGrad.addColorStop(1, 'rgba(8, 10, 14, 0)');
        ctx.fillStyle = skidGrad;
        ctx.fillRect(skidX - 9, 0, 18, 512);
      }

      // Batched aggregate speckles (2 path fills instead of 3,600 fillRect calls)
      for (let parity = 0; parity < 2; parity++) {
        ctx.fillStyle = parity === 0 ? 'rgba(255, 255, 255, 0.055)' : 'rgba(0, 0, 0, 0.13)';
        ctx.beginPath();
        for (let i = parity; i < 3600; i += 2) {
          const gx = (i * 73) % 512;
          const gy = (i * 197) % 512;
          ctx.rect(gx, gy, 2, 2);
        }
        ctx.fill();
      }

      // Corner Speed-Zone White Chevron Arrows in both lanes
      ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
      for (const laneCenterX of [142, 370]) {
        ctx.beginPath();
        ctx.moveTo(laneCenterX - 28, 320);
        ctx.lineTo(laneCenterX, 260);
        ctx.lineTo(laneCenterX + 28, 320);
        ctx.lineTo(laneCenterX + 18, 320);
        ctx.lineTo(laneCenterX, 282);
        ctx.lineTo(laneCenterX - 18, 320);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      ctx.fillStyle = theme.asphaltBgHex;
      ctx.fillRect(0, 0, 512, 512);

      // Polished racing line rubber tracks in Driving & Passing lanes
      const leftLaneGrad = ctx.createLinearGradient(70, 0, 210, 0);
      leftLaneGrad.addColorStop(0, 'rgba(12, 15, 20, 0)');
      leftLaneGrad.addColorStop(0.5, theme.asphaltGrooveRgba);
      leftLaneGrad.addColorStop(1, 'rgba(12, 15, 20, 0)');
      ctx.fillStyle = leftLaneGrad;
      ctx.fillRect(70, 0, 140, 512);

      const rightLaneGrad = ctx.createLinearGradient(302, 0, 442, 0);
      rightLaneGrad.addColorStop(0, 'rgba(12, 15, 20, 0)');
      rightLaneGrad.addColorStop(0.5, theme.asphaltGrooveRgba);
      rightLaneGrad.addColorStop(1, 'rgba(12, 15, 20, 0)');
      ctx.fillStyle = rightLaneGrad;
      ctx.fillRect(302, 0, 140, 512);

      // Subtle rubberized wheel-track streaks in both racing lanes
      for (const wheelX of [112, 168, 344, 400]) {
        const trackGrad = ctx.createLinearGradient(wheelX - 8, 0, wheelX + 8, 0);
        trackGrad.addColorStop(0, 'rgba(6, 8, 12, 0)');
        trackGrad.addColorStop(0.5, 'rgba(6, 8, 12, 0.24)');
        trackGrad.addColorStop(1, 'rgba(6, 8, 12, 0)');
        ctx.fillStyle = trackGrad;
        ctx.fillRect(wheelX - 8, 0, 16, 512);
      }

      // Batched fine asphalt aggregate speckles (2 path fills instead of 3,800 fillRect calls)
      for (let parity = 0; parity < 2; parity++) {
        ctx.fillStyle = parity === 0 ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.14)';
        ctx.beginPath();
        for (let i = parity; i < 3800; i += 2) {
          const gx = (i * 79) % 512;
          const gy = (i * 193) % 512;
          ctx.rect(gx, gy, 2, 2);
        }
        ctx.fill();
      }
    }

    // Outer asphalt shoulder darken
    ctx.fillStyle = 'rgba(8, 10, 15, 0.5)';
    ctx.fillRect(0, 0, 14, 512);
    ctx.fillRect(512 - 14, 0, 14, 512);

    // Bold solid white edge lines + golden yellow inner accent stripe
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(16, 0, 20, 512);
    ctx.fillRect(512 - 36, 0, 20, 512);

    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(40, 0, 5, 512);
    ctx.fillRect(512 - 45, 0, 5, 512);

    // Crisp dashed lane-divider centerline with reflective cat's-eye studs
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(244, 40, 24, 210);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(250, 290, 12, 18);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  tex.anisotropy = 4;
  tex.userData = { isSharedResource: true };

  targetCache.set(theme.id, tex);
  return tex;
}

function createCheckeredStartLineTexture(): THREE.CanvasTexture {
  if (cachedCheckeredLineTex) return cachedCheckeredLineTex;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cols = 16;
    const rows = 4;
    const cw = 512 / cols;
    const rh = 128 / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#090d16';
        ctx.fillRect(c * cw, r * rh, cw, rh);
      }
    }
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 0, 512, 6);
    ctx.fillRect(0, 122, 512, 6);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { isSharedResource: true };
  cachedCheckeredLineTex = tex;
  return tex;
}

function createFiaKerbTexture(): THREE.CanvasTexture {
  if (cachedFiaKerbTex) return cachedFiaKerbTex;

  // High-detail single-block surface micro-texture (used per 3D kerb block with vertexColors: true)
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Base neutral white so vertexColors (Red / White) tint cleanly with full saturation
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 256, 256);

    // Subtle concrete aggregate grain
    for (let i = 0; i < 1600; i++) {
      const gx = (i * 67) % 256;
      const gy = (i * 157) % 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.045)' : 'rgba(255,255,255,0.08)';
      ctx.fillRect(gx, gy, 2, 2);
    }

    // Inner drainage lip highlight (U = 0..0.18)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(28, 0, 18, 256);

    // 3 tactile rumble corrugation ribs across the block length (V direction)
    for (const ry of [56, 128, 198]) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.20)';
      ctx.fillRect(36, ry - 6, 190, 5);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
      ctx.fillRect(36, ry - 1, 190, 5);
    }

    // Crisp dark concrete expansion joint mortar line at block boundary (V = 0..14 & 242..256)
    ctx.fillStyle = 'rgba(15, 23, 42, 0.38)';
    ctx.fillRect(0, 0, 256, 10);
    ctx.fillRect(0, 246, 256, 10);

    // Outer edge bevel shadow (U = 0.88..1.0)
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.fillRect(228, 0, 28, 256);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  tex.anisotropy = 4;
  tex.userData = { isSharedResource: true };
  cachedFiaKerbTex = tex;
  return tex;
}

function createRunoffVergeTexture(
  theme: SuzukaTrackThemeConfig = getTrackTheme(DEFAULT_TRACK_THEME_ID)
): THREE.CanvasTexture {
  const existing = cachedRunoffVergeTexs.get(theme.id);
  if (existing) return existing;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // FIA AstroTurf / Frost Fringe + Gravel Trap outer border
    ctx.fillStyle = theme.vergeTurfHex;
    ctx.fillRect(0, 0, 110, 256);
    ctx.fillStyle = theme.vergeLineHex;
    ctx.fillRect(110, 0, 10, 256);
    ctx.fillStyle = theme.vergeGravelBaseHex;
    ctx.fillRect(120, 0, 136, 256);

    for (let i = 0; i < 1200; i++) {
      const gx = 120 + ((i * 53) % 134);
      const gy = (i * 149) % 256;
      ctx.fillStyle = i % 2 === 0 ? theme.vergeGravelSpeckleA : theme.vergeGravelSpeckleB;
      ctx.fillRect(gx, gy, 3, 3);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.userData = { isSharedResource: true };
  cachedRunoffVergeTexs.set(theme.id, tex);
  return tex;
}

function safeRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function fillFittedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  initialFontPx: number,
  fontWeight = '900'
): void {
  const fontFamily = '"Plus Jakarta Sans", "Noto Sans JP", sans-serif';
  let fontPx = initialFontPx;
  ctx.font = `${fontWeight} ${fontPx}px ${fontFamily}`;
  while (ctx.measureText(text).width > maxWidth && fontPx > 20) {
    fontPx -= 2;
    ctx.font = `${fontWeight} ${fontPx}px ${fontFamily}`;
  }
  ctx.fillText(text, x, y, maxWidth);
}

interface QueuedBillboardSign {
  w: number;
  h: number;
  d: number;
  worldMatrix: THREE.Matrix4;
  title: string;
  sub: string;
  bg: string;
  textCol: string;
}

function drawBillboardCard(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  cellW: number,
  cellH: number,
  title: string,
  sub: string,
  bg: string,
  textCol: string
): void {
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(cellW / 1024, cellH / 256);

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 256);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 1004, 236);

  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, 976, 208);

  ctx.fillStyle = textCol;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  fillFittedText(ctx, title, 512, sub ? 94 : 128, 920, 74, '900');

  if (sub) {
    ctx.fillStyle = '#fde047';
    fillFittedText(ctx, sub, 512, 184, 920, 42, '800');
  }
  ctx.restore();
}

function createBillboardAtlasTexture(signs: QueuedBillboardSign[]): {
  tex: THREE.CanvasTexture;
  rects: UvRect[];
} {
  // Pack into a 1024x1024 POT atlas (4 cols x 8 rows of 256x128 cells -> up to 32 signs)
  const cols = 4;
  const cellW = 256;
  const cellH = 128;
  const minRows = Math.max(1, Math.ceil(signs.length / cols));
  const rows = Math.max(8, Math.pow(2, Math.ceil(Math.log2(minRows))));
  const atlasW = cols * cellW;
  const atlasH = rows * cellH;
  const key = `atlas_pot_v4_${rows}::` + signs.map((s) => `${s.title}|${s.sub}|${s.bg}|${s.textCol}`).join(';');

  const padU = 2 / atlasW;
  const padV = 2 / atlasH;
  const rects: UvRect[] = signs.map((_, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const u0 = (col * cellW) / atlasW + padU;
    const u1 = ((col + 1) * cellW) / atlasW - padU;
    const vTop = 1 - (row * cellH) / atlasH - padV;
    const vBottom = 1 - ((row + 1) * cellH) / atlasH + padV;
    return { u0, v0: vBottom, u1, v1: vTop };
  });

  const existing = cachedBillboardTexs.get(key);
  if (existing) {
    return { tex: existing, rects };
  }

  const canvas = document.createElement('canvas');
  canvas.width = atlasW;
  canvas.height = atlasH;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, atlasW, atlasH);
    signs.forEach((s, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      drawBillboardCard(ctx, col * cellW, row * cellH, cellW, cellH, s.title, s.sub, s.bg, s.textCol);
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.userData = { isSharedResource: true };
  cachedBillboardTexs.set(key, tex);
  return { tex, rects };
}

/**
 * Unified 512x128 POT texture atlas for 50m / 100m / 150m trackside brake marker boards (1 draw call).
 */
function createBrakeMarkerAtlasTexture(labels: string[]): {
  tex: THREE.CanvasTexture;
  rects: UvRect[];
} {
  const slots = Math.max(4, Math.pow(2, Math.ceil(Math.log2(Math.max(1, labels.length)))));
  const cellW = 128;
  const cellH = 128;
  const atlasW = slots * cellW; // 512 for 3 labels (POT)
  const atlasH = cellH; // 128 (POT)
  const key = `brake_atlas_pot_v4__${labels.join('_')}`;

  const padU = 2 / atlasW;
  const padV = 2 / atlasH;
  const rects: UvRect[] = labels.map((_, idx) => ({
    u0: (idx * cellW) / atlasW + padU,
    u1: ((idx + 1) * cellW) / atlasW - padU,
    v0: padV,
    v1: 1 - padV,
  }));

  const existing = cachedBillboardTexs.get(key);
  if (existing) return { tex: existing, rects };

  const canvas = document.createElement('canvas');
  canvas.width = atlasW;
  canvas.height = atlasH;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, atlasW, atlasH);
    labels.forEach((distanceLabel, idx) => {
      const ox = idx * cellW;
      ctx.save();
      ctx.translate(ox, 0);
      ctx.scale(cellW / 256, cellH / 192);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, 256, 192);

      ctx.fillStyle = '#ef4444';
      ctx.fillRect(8, 8, 240, 38);

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 8;
      ctx.strokeRect(6, 6, 244, 180);

      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      fillFittedText(ctx, 'BRAKE', 128, 28, 210, 22, '900');
      fillFittedText(ctx, distanceLabel, 128, 118, 220, 76, '900');
      ctx.restore();
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.userData = { isSharedResource: true };
  cachedBillboardTexs.set(key, tex);
  return { tex, rects };
}

function createGrandstandSeatsTexture(): THREE.CanvasTexture {
  if (cachedGrandstandSeatsTex) return cachedGrandstandSeatsTex;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Clean architectural concrete tier steps + stadium seat rails (no noisy pixel dots)
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, 256, 256);

    const rowColors = ['#1e3a8a', '#1d4ed8', '#0f172a', '#b91c1c'];
    for (let r = 0; r < 8; r++) {
      const y = r * 32;
      // Concrete step riser shadow
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, y, 256, 6);
      // Concrete walkway highlight
      ctx.fillStyle = '#64748b';
      ctx.fillRect(0, y + 6, 256, 6);
      // Stadium seat bench backrest rail
      ctx.fillStyle = rowColors[r % rowColors.length];
      ctx.fillRect(0, y + 12, 256, 16);
      // Seat dividers
      ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
      for (let x = 0; x < 256; x += 16) {
        ctx.fillRect(x, y + 12, 3, 16);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 1);
  tex.anisotropy = 4;
  tex.userData = { isSharedResource: true };
  cachedGrandstandSeatsTex = tex;
  return tex;
}

function createControlTowerWindowsTexture(
  theme: SuzukaTrackThemeConfig = getTrackTheme(DEFAULT_TRACK_THEME_ID)
): THREE.CanvasTexture {
  const existing = cachedControlTowerWindowsTexs.get(theme.id);
  if (existing) return existing;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.scale(0.5, 0.5);
    ctx.fillStyle = theme.towerWindowBg;
    ctx.fillRect(0, 0, 256, 512);
    for (let r = 0; r < 14; r++) {
      const y = 16 + r * 35;
      ctx.fillStyle = r % 3 === 0 ? theme.towerWindowColorA : theme.towerWindowColorB;
      for (let c = 0; c < 6; c++) {
        ctx.fillRect(14 + c * 39, y, 30, 22);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { isSharedResource: true };
  cachedControlTowerWindowsTexs.set(theme.id, tex);
  return tex;
}

function createHazardStripeTexture(): THREE.CanvasTexture {
  if (cachedHazardStripeTex) return cachedHazardStripeTex;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = '#0f172a';
    for (let x = -64; x < 320; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 20, 0);
      ctx.lineTo(x - 8, 64);
      ctx.lineTo(x - 28, 64);
      ctx.closePath();
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.userData = { isSharedResource: true };
  cachedHazardStripeTex = tex;
  return tex;
}

function createTurfTexture(
  theme: SuzukaTrackThemeConfig = getTrackTheme(DEFAULT_TRACK_THEME_ID)
): THREE.CanvasTexture {
  const existing = cachedTurfTexs.get(theme.id);
  if (existing) return existing;

  const grassCanvas = document.createElement('canvas');
  grassCanvas.width = 256;
  grassCanvas.height = 256;
  const gCtx = grassCanvas.getContext('2d');
  if (gCtx) {
    gCtx.fillStyle = theme.turfBgHex;
    gCtx.fillRect(0, 0, 256, 256);

    const stripeCount = 4;
    const stripeW = 256 / stripeCount;
    for (let i = 0; i < stripeCount; i++) {
      gCtx.fillStyle = i % 2 === 0 ? theme.turfStripeA : theme.turfStripeB;
      gCtx.fillRect(i * stripeW, 0, stripeW, 256);
    }

    for (let j = 0; j < stripeCount; j++) {
      gCtx.fillStyle = j % 2 === 0 ? 'rgba(255, 255, 255, 0.038)' : 'rgba(0, 20, 5, 0.038)';
      gCtx.fillRect(0, j * stripeW, 256, stripeW);
    }

    // Batch turf speckles into 3 path fills by shade instead of 4,500 individual fillRect calls
    for (let shade = 0; shade < 3; shade++) {
      gCtx.fillStyle = theme.turfSpeckles[shade];
      gCtx.beginPath();
      for (let i = shade; i < 1200; i += 3) {
        const gx = (i * 97) % 256;
        const gy = (i * 181) % 256;
        gCtx.rect(gx, gy, 1, 2);
      }
      gCtx.fill();
    }
  }

  const grassTex = new THREE.CanvasTexture(grassCanvas);
  grassTex.colorSpace = THREE.SRGBColorSpace;
  grassTex.wrapS = THREE.RepeatWrapping;
  grassTex.wrapT = THREE.RepeatWrapping;
  grassTex.repeat.set(64, 64);
  grassTex.anisotropy = 4;
  grassTex.userData = { isSharedResource: true };
  cachedTurfTexs.set(theme.id, grassTex);
  return grassTex;
}

let cachedTreeContactShadowTex: THREE.CanvasTexture | null = null;
function createTreeContactShadowTexture(): THREE.CanvasTexture {
  if (cachedTreeContactShadowTex) return cachedTreeContactShadowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
    grad.addColorStop(0.0, 'rgba(6, 10, 20, 0.56)');
    grad.addColorStop(0.45, 'rgba(8, 12, 24, 0.34)');
    grad.addColorStop(0.78, 'rgba(10, 14, 28, 0.12)');
    grad.addColorStop(1.0, 'rgba(10, 14, 28, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { isSharedResource: true };
  cachedTreeContactShadowTex = tex;
  return tex;
}

const cachedLakeWaterTexs = new Map<SuzukaTrackThemeId, THREE.CanvasTexture>();
function createLakeWaterTexture(
  theme: SuzukaTrackThemeConfig = getTrackTheme(DEFAULT_TRACK_THEME_ID)
): THREE.CanvasTexture {
  const existing = cachedLakeWaterTexs.get(theme.id);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 126);
    if (theme.id === 'DESERT') {
      grad.addColorStop(0.0, '#0f766e');
      grad.addColorStop(0.52, '#14b8a6');
      grad.addColorStop(0.84, '#5eead4');
      grad.addColorStop(1.0, '#fde68a');
    } else if (theme.id === 'SNOW') {
      grad.addColorStop(0.0, '#38bdf8');
      grad.addColorStop(0.58, '#bae6fd');
      grad.addColorStop(0.88, '#e0f2fe');
      grad.addColorStop(1.0, '#f8fafc');
    } else {
      grad.addColorStop(0.0, '#0369a1');
      grad.addColorStop(0.55, '#0284c7');
      grad.addColorStop(0.86, '#38bdf8');
      grad.addColorStop(1.0, '#bae6fd');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    if (theme.id === 'SNOW') {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
      ctx.lineWidth = 1.6;
      const cracks = [
        [48, 72, 134, 122, 198, 96],
        [82, 188, 128, 128, 184, 174],
        [64, 134, 118, 142, 152, 204],
      ];
      for (const c of cracks) {
        ctx.beginPath();
        ctx.moveTo(c[0], c[1]);
        ctx.lineTo(c[2], c[3]);
        ctx.lineTo(c[4], c[5]);
        ctx.stroke();
      }
    } else {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 1.5;
      for (const r of [38, 68, 96, 114]) {
        ctx.beginPath();
        ctx.arc(128, 128, r, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { isSharedResource: true };
  cachedLakeWaterTexs.set(theme.id, tex);
  return tex;
}

/**
 * Builds a 512x512 transparent RGBA Texture Atlas (4 columns x 2 rows = 8 cells, 128x256 each)
 * containing 8 distinct cheering Japanese elementary school student / spectator clusters
 * waving checkered flags, Uchiwa cheering fans, pom-poms, and English cheering signs.
 */
function createCheeringCrowdAtlasTexture(): THREE.CanvasTexture {
  if (cachedCheeringCrowdAtlasTex) return cachedCheeringCrowdAtlasTex;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, 512, 512);

    const cellConfigs = [
      {
        shirts: ['#ef4444', '#3b82f6', '#f59e0b'],
        caps: ['#dc2626', '#ffffff', '#facc15'],
        propType: 'FLAG',
        badgeText: 'GO!',
        badgeBg: '#ef4444',
      },
      {
        shirts: ['#06b6d4', '#ec4899', '#10b981'],
        caps: ['#0284c7', '#f43f5e', '#ffffff'],
        propType: 'UCHIWA',
        badgeText: 'P1 ★',
        badgeBg: '#2563eb',
      },
      {
        shirts: ['#8b5cf6', '#f97316', '#3b82f6'],
        caps: ['#facc15', '#ffffff', '#dc2626'],
        propType: 'BANNER',
        badgeText: 'FAST!',
        badgeBg: '#16a34a',
      },
      {
        shirts: ['#10b981', '#ef4444', '#eab308'],
        caps: ['#ffffff', '#dc2626', '#3b82f6'],
        propType: 'POMPOM',
        badgeText: 'WIN!',
        badgeBg: '#d97706',
      },
      {
        shirts: ['#f43f5e', '#38bdf8', '#a855f7'],
        caps: ['#dc2626', '#facc15', '#ffffff'],
        propType: 'FLAG',
        badgeText: 'FIGHT!',
        badgeBg: '#9333ea',
      },
      {
        shirts: ['#2563eb', '#f59e0b', '#14b8a6'],
        caps: ['#ffffff', '#dc2626', '#facc15'],
        propType: 'UCHIWA',
        badgeText: 'SUPER!',
        badgeBg: '#e11d48',
      },
      {
        shirts: ['#eab308', '#ef4444', '#06b6d4'],
        caps: ['#facc15', '#ffffff', '#0284c7'],
        propType: 'BANNER',
        badgeText: 'SPEED!',
        badgeBg: '#0284c7',
      },
      {
        shirts: ['#ec4899', '#10b981', '#6366f1'],
        caps: ['#ffffff', '#dc2626', '#facc15'],
        propType: 'POMPOM',
        badgeText: 'YAY!',
        badgeBg: '#dc2626',
      },
    ];

    const drawCheckeredMiniFlag = (fx: number, fy: number, dir: number) => {
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(dir * 0.28);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 28);
      ctx.lineTo(0, -34);
      ctx.stroke();
      const cw = 8;
      const ch = 7;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#0f172a';
          ctx.fillRect(2 + c * cw, -34 + r * ch, cw, ch);
        }
      }
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.strokeRect(2, -34, 32, 21);
      ctx.restore();
    };

    const drawStudentFigure = (
      cx: number,
      baseY: number,
      scale: number,
      shirtColor: string,
      capColor: string,
      armPose: number
    ) => {
      ctx.save();
      ctx.translate(cx, baseY);
      ctx.scale(scale, scale);

      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 13;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-18, -56);
      ctx.lineTo(-32, -96 - armPose * 8);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(18, -56);
      ctx.lineTo(32, -98 + armPose * 6);
      ctx.stroke();

      ctx.strokeStyle = shirtColor;
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.moveTo(-18, -56);
      ctx.lineTo(-32, -96 - armPose * 8);
      ctx.moveTo(18, -56);
      ctx.lineTo(32, -98 + armPose * 6);
      ctx.stroke();

      ctx.fillStyle = '#fde68a';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      for (const [hx, hy] of [
        [-32, -96 - armPose * 8],
        [32, -98 + armPose * 6],
      ]) {
        ctx.beginPath();
        ctx.arc(hx, hy, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      ctx.fillStyle = shirtColor;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      safeRoundRect(ctx, -22, -68, 44, 64, 14);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-10, -66, 20, 8);
      ctx.fillRect(-20, -34, 40, 7);

      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(0, -90, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = capColor;
      ctx.beginPath();
      ctx.arc(0, -94, 20.5, Math.PI, 0, false);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(0, -94, 24, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(-7, -87, 3.2, Math.PI, 0, false);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(7, -87, 3.2, Math.PI, 0, false);
      ctx.stroke();

      ctx.fillStyle = '#e11d48';
      ctx.beginPath();
      ctx.arc(0, -79, 4.5, 0, Math.PI, false);
      ctx.fill();

      ctx.restore();
    };

    for (let cellIdx = 0; cellIdx < 8; cellIdx++) {
      const col = cellIdx % 4;
      const row = Math.floor(cellIdx / 4);
      const x0 = col * 128;
      const y0 = row * 256;
      const cfg = cellConfigs[cellIdx];

      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, y0, 128, 256);
      ctx.clip();

      drawStudentFigure(x0 + 34, y0 + 244, 0.78, cfg.shirts[0], cfg.caps[0], -1);
      drawStudentFigure(x0 + 94, y0 + 244, 0.78, cfg.shirts[2], cfg.caps[2], 1);
      drawStudentFigure(x0 + 64, y0 + 252, 0.88, cfg.shirts[1], cfg.caps[1], 0);

      if (cfg.propType === 'FLAG') {
        drawCheckeredMiniFlag(x0 + 22, y0 + 132, -1);
        drawCheckeredMiniFlag(x0 + 102, y0 + 128, 1);
      } else if (cfg.propType === 'POMPOM') {
        for (const [px, py, pCol] of [
          [x0 + 20, y0 + 138, '#facc15'],
          [x0 + 108, y0 + 136, '#f43f5e'],
        ] as const) {
          ctx.fillStyle = pCol;
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(px, py, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      ctx.fillStyle = cfg.badgeBg;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      safeRoundRect(ctx, x0 + 18, y0 + 36, 92, 38, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 22px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cfg.badgeText, x0 + 64, y0 + 56);

      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.userData = { isSharedResource: true };
  cachedCheeringCrowdAtlasTex = tex;
  return tex;
}

export interface CrowdSpritePlacement {
  x: number;
  y: number;
  z: number;
  atlasIndex: number;
  phase: number;
  scale: number;
}

export function prewarmSuzukaAssets(themeId?: SuzukaTrackThemeId): void {
  const theme = getTrackTheme(themeId);
  createHighContrastAsphaltTexture(false, theme);
  createHighContrastAsphaltTexture(true, theme);
  createCheckeredStartLineTexture();
  createFiaKerbTexture();
  createRunoffVergeTexture(theme);
  createTurfTexture(theme);
  createGrandstandSeatsTexture();
  createCheeringCrowdAtlasTexture();
  createControlTowerWindowsTexture(theme);
  createHazardStripeTexture();
  getSuzukaCornerSpeedLimit(0);
}

interface StaticSceneryBuckets {
  seatParts: THREE.BufferGeometry[];
  concreteParts: THREE.BufferGeometry[];
  steelParts: THREE.BufferGeometry[];
  glassParts: THREE.BufferGeometry[];
  paintedParts: THREE.BufferGeometry[];
  signs: QueuedBillboardSign[];
}

export interface SuzukaGrandstandPreset {
  id: string;
  labelEn: string;
  labelJa: string;
  frac: number | null;
  offset: number;
  len: number;
  tiers: number;
  awning: number;
  title: string;
  sub: string;
  bg: string;
}

export const SUZUKA_GRANDSTAND_PRESETS: readonly SuzukaGrandstandPreset[] = [
  {
    id: 'main_straight',
    labelEn: 'Main Straight Stand',
    labelJa: 'メインストレート席',
    frac: null,
    offset: 24.0,
    len: 72,
    tiers: 6,
    awning: 0xf8fafc,
    title: 'SUZUKA CIRCUIT · 鈴鹿サーキット',
    sub: 'MEXT ELEMENTARY ENGLISH GRAND PRIX',
    bg: '#0f172a',
  },
  {
    id: 'turn_1',
    labelEn: 'First Curve Stand',
    labelJa: '第1コーナー席',
    frac: 0.068,
    offset: 24.0,
    len: 44,
    tiers: 5,
    awning: 0xdc2626,
    title: 'FIRST CURVE · 第1コーナー',
    sub: 'BRAKE & TURN RIGHT! · 右へ曲がろう！',
    bg: '#991b1b',
  },
  {
    id: 's_curves',
    labelEn: 'S-Curves Arena',
    labelJa: 'S字コーナー席',
    frac: 0.205,
    offset: 23.0,
    len: 38,
    tiers: 4,
    awning: 0x0284c7,
    title: 'S-CURVES ARENA · S字コーナー',
    sub: 'RHYTHM LEFT & RIGHT! · リズムよく走ろう！',
    bg: '#1e3a8a',
  },
  {
    id: 'hairpin',
    labelEn: 'Hairpin Stand',
    labelJa: 'ヘアピン席',
    frac: 0.488,
    offset: 23.0,
    len: 40,
    tiers: 5,
    awning: 0xf59e0b,
    title: 'HAIRPIN STAND · ヘアピン席',
    sub: 'SLOW IN, FAST OUT! · しっかり減速！',
    bg: '#78350f',
  },
  {
    id: 'casio_chicane',
    labelEn: 'Casio Chicane Stand',
    labelJa: 'シケイン席',
    frac: 0.935,
    offset: 25.0,
    len: 42,
    tiers: 5,
    awning: 0x10b981,
    title: 'CASIO CHICANE · シケイン席',
    sub: 'FINAL SPRINT TO FINISH! · ゴールへ全力！',
    bg: '#064e3b',
  },
];

/**
 * Helper to construct a complete modular Grandstand Pavilion at any track sample anchor,
 * batching static architectural geometry + fascia sign specs into shared world-space buckets
 * and populating 3D crowd sprite tier coordinates.
 */
function appendSpectatorGrandstandParts(
  anchorSample: SuzukaTrackSample,
  sideSign: number,
  offsetMeters: number,
  lengthZ: number,
  tierCount: number,
  awningColorHex: number,
  bannerTitle: string,
  bannerSub: string,
  bannerBg: string,
  flagColors: number[],
  buckets: StaticSceneryBuckets,
  crowdPlacementsOut?: CrowdSpritePlacement[]
): void {
  const standPos = anchorSample.position.clone().addScaledVector(anchorSample.right, sideSign * offsetMeters);
  standPos.y = 0.0;
  const standQuat = anchorSample.quaternion;
  const standMatrix = composeBakeMatrix(new THREE.Matrix4(), standPos, standQuat);
  const localMat = new THREE.Matrix4();
  const worldMat = new THREE.Matrix4();

  const towardTrackX = -sideSign;
  const awayTrackX = sideSign;
  const localVec = new THREE.Vector3();

  for (let tier = 0; tier < tierCount; tier++) {
    const tierH = 1.0 + tier * 1.05;
    const tierX = towardTrackX * (3.8 - tier * 1.75);
    const tierGeo = new THREE.BoxGeometry(1.8, tierH, lengthZ);
    composeBakeMatrix(localMat, [tierX, tierH * 0.5, 0]);
    worldMat.multiplyMatrices(standMatrix, localMat);

    if (tier % 2 === 0) {
      buckets.seatParts.push(bakeTransformedGeo(tierGeo, worldMat, { keepUv: true }));
    } else {
      buckets.concreteParts.push(bakeTransformedGeo(tierGeo, worldMat, { keepUv: false }));
    }
    tierGeo.dispose();

    // Populate cheering student sprite placements along each seating tier
    if (crowdPlacementsOut) {
      const zMargin = lengthZ * 0.45;
      let slotIdx = 0;
      for (let zPos = -zMargin; zPos <= zMargin; zPos += 4.2) {
        slotIdx++;
        // Stagger odd/even tiers so every row has clear sightlines
        const zJitter = (tier % 2 === 0 ? 0.8 : -0.8) + Math.sin(slotIdx * 1.7 + tier) * 0.35;
        localVec.set(tierX + towardTrackX * 0.15, tierH, zPos + zJitter);
        localVec.applyQuaternion(standQuat).add(standPos);

        crowdPlacementsOut.push({
          x: localVec.x,
          y: localVec.y,
          z: localVec.z,
          atlasIndex: (slotIdx + tier * 3) % 8,
          phase: (slotIdx * 0.95 + tier * 1.4) % (Math.PI * 2),
          scale: 0.92 + ((slotIdx + tier) % 3) * 0.08,
        });
      }
    }
  }

  // Front trackside concrete kick-wall + glazed spectator safety balustrade + steel top handrail
  const frontEdgeX = towardTrackX * 4.85;
  const kickWallGeo = new THREE.BoxGeometry(0.45, 0.85, lengthZ + 0.6);
  composeBakeMatrix(localMat, [frontEdgeX, 0.425, 0]);
  worldMat.multiplyMatrices(standMatrix, localMat);
  buckets.concreteParts.push(bakeTransformedGeo(kickWallGeo, worldMat, { keepUv: false }));
  kickWallGeo.dispose();

  const frontGlassGeo = new THREE.BoxGeometry(0.08, 0.68, lengthZ);
  composeBakeMatrix(localMat, [frontEdgeX, 1.18, 0]);
  worldMat.multiplyMatrices(standMatrix, localMat);
  buckets.glassParts.push(bakeTransformedGeo(frontGlassGeo, worldMat, { keepUv: false }));
  frontGlassGeo.dispose();

  const frontRailGeo = new THREE.BoxGeometry(0.14, 0.09, lengthZ + 0.4);
  composeBakeMatrix(localMat, [frontEdgeX, 1.56, 0]);
  worldMat.multiplyMatrices(standMatrix, localMat);
  buckets.steelParts.push(bakeTransformedGeo(frontRailGeo, worldMat, { keepUv: false }));
  frontRailGeo.dispose();

  const stanchionGeo = new THREE.BoxGeometry(0.11, 0.82, 0.11);
  const railStep = Math.max(4.5, lengthZ / 8);
  for (let zR = -lengthZ * 0.48; zR <= lengthZ * 0.48; zR += railStep) {
    composeBakeMatrix(localMat, [frontEdgeX, 1.18, zR]);
    worldMat.multiplyMatrices(standMatrix, localMat);
    buckets.steelParts.push(bakeTransformedGeo(stanchionGeo, worldMat, { keepUv: false }));
  }
  stanchionGeo.dispose();

  // Stepped concrete walkway aisles with safety-yellow stair nosing strips
  const aisleOffsets = lengthZ >= 56 ? [-lengthZ * 0.28, 0, lengthZ * 0.28] : [0];
  const stepBoxGeo = new THREE.BoxGeometry(1.9, 0.26, 1.5);
  const nosingGeo = new THREE.BoxGeometry(0.16, 0.07, 1.46);
  for (const az of aisleOffsets) {
    for (let tier = 0; tier < tierCount; tier++) {
      const tierH = 1.0 + tier * 1.05;
      const tierX = towardTrackX * (3.8 - tier * 1.75);
      composeBakeMatrix(localMat, [tierX, tierH + 0.12, az]);
      worldMat.multiplyMatrices(standMatrix, localMat);
      buckets.concreteParts.push(bakeTransformedGeo(stepBoxGeo, worldMat, { keepUv: false }));

      composeBakeMatrix(localMat, [tierX + towardTrackX * 0.86, tierH + 0.23, az]);
      worldMat.multiplyMatrices(standMatrix, localMat);
      buckets.paintedParts.push(
        bakeTransformedGeo(nosingGeo, worldMat, { colorHex: 0xfacc15, keepUv: false })
      );
    }
  }
  stepBoxGeo.dispose();
  nosingGeo.dispose();

  const maxTierH = 1.0 + tierCount * 1.05;
  const backX = awayTrackX * (tierCount * 1.75 - 3.6);
  const backWallGeo = new THREE.BoxGeometry(0.9, maxTierH + 1.4, lengthZ + 1.0);
  composeBakeMatrix(localMat, [backX, (maxTierH + 1.4) * 0.5, 0]);
  worldMat.multiplyMatrices(standMatrix, localMat);
  buckets.concreteParts.push(bakeTransformedGeo(backWallGeo, worldMat, { keepUv: false }));
  backWallGeo.dispose();

  const roofH = maxTierH + 3.4;
  const roofW = tierCount * 1.85 + 2.5;
  const colGeo = new THREE.CylinderGeometry(0.32, 0.38, roofH, 8);
  const plinthGeo = new THREE.BoxGeometry(1.3, 0.65, 1.3);
  const trussRibGeo = new THREE.BoxGeometry(roofW * 0.92, 0.28, 0.24);
  const strutDiagGeo = new THREE.CylinderGeometry(0.14, 0.14, 3.6, 6);
  const colStep = Math.max(9.5, Math.floor(lengthZ / 4));
  for (let zCol = -lengthZ * 0.44; zCol <= lengthZ * 0.44; zCol += colStep) {
    composeBakeMatrix(localMat, [backX, roofH * 0.5, zCol]);
    worldMat.multiplyMatrices(standMatrix, localMat);
    buckets.steelParts.push(bakeTransformedGeo(colGeo, worldMat, { keepUv: false }));

    composeBakeMatrix(localMat, [backX, 0.325, zCol]);
    worldMat.multiplyMatrices(standMatrix, localMat);
    buckets.concreteParts.push(bakeTransformedGeo(plinthGeo, worldMat, { keepUv: false }));

    // Cantilevered steel roof truss rib under canopy
    composeBakeMatrix(localMat, [towardTrackX * 0.4, roofH - 0.34, zCol], [0, 0, towardTrackX * -0.09]);
    worldMat.multiplyMatrices(standMatrix, localMat);
    buckets.steelParts.push(bakeTransformedGeo(trussRibGeo, worldMat, { keepUv: false }));

    // Angled knee-brace strut from column up toward canopy
    composeBakeMatrix(
      localMat,
      [backX + towardTrackX * 1.35, roofH - 1.35, zCol],
      [0, 0, towardTrackX * -0.68]
    );
    worldMat.multiplyMatrices(standMatrix, localMat);
    buckets.steelParts.push(bakeTransformedGeo(strutDiagGeo, worldMat, { keepUv: false }));
  }
  colGeo.dispose();
  plinthGeo.dispose();
  trussRibGeo.dispose();
  strutDiagGeo.dispose();

  const roofGeo = new THREE.BoxGeometry(roofW, 0.5, lengthZ + 3.0);
  composeBakeMatrix(localMat, [0, roofH, 0], [0, 0, towardTrackX * -0.09]);
  worldMat.multiplyMatrices(standMatrix, localMat);
  buckets.paintedParts.push(
    bakeTransformedGeo(roofGeo, worldMat, { colorHex: awningColorHex, keepUv: false })
  );
  roofGeo.dispose();

  // Crisp trackside leading-edge fascia trim lip
  const frontRoofEdgeY = roofH - Math.abs(roofW * 0.44) * Math.sin(0.09);
  const fasciaLipGeo = new THREE.BoxGeometry(0.42, 0.72, lengthZ + 3.2);
  composeBakeMatrix(localMat, [towardTrackX * (roofW * 0.49), frontRoofEdgeY - 0.05, 0]);
  worldMat.multiplyMatrices(standMatrix, localMat);
  buckets.paintedParts.push(
    bakeTransformedGeo(fasciaLipGeo, worldMat, { colorHex: 0x0f172a, keepUv: false })
  );
  fasciaLipGeo.dispose();

  // Glazed Commentary / Press Booth & Rooftop PA Speakers on large grandstands
  if (lengthZ >= 42) {
    const boothW = 3.0;
    const boothH = 2.2;
    const boothL = Math.min(12.0, lengthZ * 0.22);
    const boothBodyGeo = new THREE.BoxGeometry(boothW, boothH, boothL);
    composeBakeMatrix(localMat, [backX + towardTrackX * 1.1, maxTierH + 1.25, 0]);
    worldMat.multiplyMatrices(standMatrix, localMat);
    buckets.paintedParts.push(
      bakeTransformedGeo(boothBodyGeo, worldMat, { colorHex: 0x1e293b, keepUv: false })
    );
    boothBodyGeo.dispose();

    const boothGlassGeo = new THREE.BoxGeometry(0.18, 1.35, boothL - 0.9);
    composeBakeMatrix(localMat, [backX + towardTrackX * 2.58, maxTierH + 1.35, 0]);
    worldMat.multiplyMatrices(standMatrix, localMat);
    buckets.glassParts.push(bakeTransformedGeo(boothGlassGeo, worldMat, { keepUv: false }));
    boothGlassGeo.dispose();

    const speakerPodGeo = new THREE.BoxGeometry(0.85, 0.75, 1.1);
    for (const sz of [-lengthZ * 0.25, lengthZ * 0.25]) {
      composeBakeMatrix(localMat, [towardTrackX * (roofW * 0.42), frontRoofEdgeY - 0.55, sz]);
      worldMat.multiplyMatrices(standMatrix, localMat);
      buckets.steelParts.push(bakeTransformedGeo(speakerPodGeo, worldMat, { keepUv: false }));
    }
    speakerPodGeo.dispose();
  }

  // Fascia Banner queued for unified Billboard Atlas + single mesh merge (~4.5:1 aspect ratio)
  const signWidth = Math.min(lengthZ * 0.48, 17.6);
  const signHeight = signWidth * 0.22;
  composeBakeMatrix(localMat, [towardTrackX * (roofW * 0.44), frontRoofEdgeY + signHeight * 0.5 + 0.28, 0]);
  buckets.signs.push({
    w: 0.32,
    h: signHeight,
    d: signWidth,
    worldMatrix: new THREE.Matrix4().multiplyMatrices(standMatrix, localMat),
    title: bannerTitle,
    sub: bannerSub,
    bg: bannerBg,
    textCol: '#ffffff',
  });

  // Twin steel sign support brackets behind the fascia sign
  const signPostGeo = new THREE.BoxGeometry(0.28, signHeight + 0.7, 0.28);
  for (const sOff of [-signWidth * 0.34, signWidth * 0.34]) {
    composeBakeMatrix(localMat, [
      towardTrackX * (roofW * 0.42),
      frontRoofEdgeY + signHeight * 0.5 + 0.1,
      sOff,
    ]);
    worldMat.multiplyMatrices(standMatrix, localMat);
    buckets.steelParts.push(bakeTransformedGeo(signPostGeo, worldMat, { keepUv: false }));
  }
  signPostGeo.dispose();

  // Rooftop Pennant Flags
  const flagPoleGeo = new THREE.CylinderGeometry(0.08, 0.08, 2.4, 6);
  const flagClothGeo = new THREE.BoxGeometry(0.95, 0.6, 0.08);
  for (let fz = -lengthZ * 0.42; fz <= lengthZ * 0.42; fz += 7.5) {
    composeBakeMatrix(localMat, [backX, roofH + 1.2, fz]);
    worldMat.multiplyMatrices(standMatrix, localMat);
    buckets.steelParts.push(bakeTransformedGeo(flagPoleGeo, worldMat, { keepUv: false }));

    const fCol = flagColors[Math.abs(Math.round(fz)) % flagColors.length];
    composeBakeMatrix(localMat, [backX + towardTrackX * 0.48, roofH + 2.0, fz]);
    worldMat.multiplyMatrices(standMatrix, localMat);
    buckets.paintedParts.push(
      bakeTransformedGeo(flagClothGeo, worldMat, { colorHex: fCol, keepUv: false })
    );
  }
  flagPoleGeo.dispose();
  flagClothGeo.dispose();
}

function appendStartFinishGantryParts(
  startSample: Pick<SuzukaTrackSample, 'position' | 'quaternion' | 'right'>,
  theme: SuzukaTrackThemeConfig,
  buckets: StaticSceneryBuckets,
  gantryGroup: THREE.Group
): { setStartLights: (count: number) => void } {
  const mat4 = new THREE.Matrix4();
  const gantryBarPos = startSample.position.clone().add(new THREE.Vector3(0, 8.2, 0));
  const gantryFrameMat = composeBakeMatrix(new THREE.Matrix4(), startSample.position, startSample.quaternion);
  const gantryLocal = new THREE.Matrix4();
  const gantryWorld = new THREE.Matrix4();

  // Twin-chord space-frame overhead truss (bottom chord y=7.65m, top chord y=8.85m)
  const chordGeo = new THREE.BoxGeometry(17.2, 0.34, 1.35);
  for (const cy of [7.65, 8.85]) {
    composeBakeMatrix(gantryLocal, [0, cy, 0]);
    gantryWorld.multiplyMatrices(gantryFrameMat, gantryLocal);
    buckets.steelParts.push(bakeTransformedGeo(chordGeo, gantryWorld, { keepUv: false }));
  }
  chordGeo.dispose();

  // Diagonal Warren truss web struts between bottom & top chords
  const webStrutGeo = new THREE.CylinderGeometry(0.11, 0.11, 1.75, 6);
  for (let wx = -7.2; wx <= 7.2; wx += 1.8) {
    const tilt = Math.round(wx / 1.8) % 2 === 0 ? 0.68 : -0.68;
    for (const wz of [-0.52, 0.52]) {
      composeBakeMatrix(gantryLocal, [wx, 8.25, wz], [0, 0, tilt]);
      gantryWorld.multiplyMatrices(gantryFrameMat, gantryLocal);
      buckets.steelParts.push(bakeTransformedGeo(webStrutGeo, gantryWorld, { keepUv: false }));
    }
  }
  webStrutGeo.dispose();

  // Twin A-frame lattice towers with concrete guard plinths & catwalk landings
  const gantryPlinthGeo = new THREE.BoxGeometry(1.75, 0.85, 2.3);
  const gantryLegGeo = new THREE.CylinderGeometry(0.24, 0.28, 8.85, 8);
  const gantryCrossGeo = new THREE.BoxGeometry(0.22, 0.22, 1.45);
  const gantryDiagGeo = new THREE.CylinderGeometry(0.11, 0.11, 2.55, 6);
  const endCapTrimGeo = new THREE.BoxGeometry(1.35, 1.55, 1.45);

  for (const sideX of [-7.9, 7.9]) {
    composeBakeMatrix(gantryLocal, [sideX, 0.425, 0]);
    gantryWorld.multiplyMatrices(gantryFrameMat, gantryLocal);
    buckets.concreteParts.push(bakeTransformedGeo(gantryPlinthGeo, gantryWorld, { keepUv: false }));

    for (const lz of [-0.62, 0.62]) {
      composeBakeMatrix(gantryLocal, [sideX, 4.425, lz]);
      gantryWorld.multiplyMatrices(gantryFrameMat, gantryLocal);
      buckets.steelParts.push(bakeTransformedGeo(gantryLegGeo, gantryWorld, { keepUv: false }));
    }

    for (const ty of [2.2, 4.8, 7.2]) {
      composeBakeMatrix(gantryLocal, [sideX, ty, 0]);
      gantryWorld.multiplyMatrices(gantryFrameMat, gantryLocal);
      buckets.steelParts.push(bakeTransformedGeo(gantryCrossGeo, gantryWorld, { keepUv: false }));

      composeBakeMatrix(gantryLocal, [sideX, ty - 1.1, 0], [0.58, 0, 0]);
      gantryWorld.multiplyMatrices(gantryFrameMat, gantryLocal);
      buckets.steelParts.push(bakeTransformedGeo(gantryDiagGeo, gantryWorld, { keepUv: false }));
    }

    // FIA Crimson & White end-cap livery boxes flanking the overhead gantry banner
    composeBakeMatrix(gantryLocal, [sideX * 0.85, 9.55, 0]);
    gantryWorld.multiplyMatrices(gantryFrameMat, gantryLocal);
    buckets.paintedParts.push(
      bakeTransformedGeo(endCapTrimGeo, gantryWorld, { colorHex: theme.kerbPrimaryHex, keepUv: false })
    );
  }
  gantryPlinthGeo.dispose();
  gantryLegGeo.dispose();
  gantryCrossGeo.dispose();
  gantryDiagGeo.dispose();
  endCapTrimGeo.dispose();

  // Recessed Matte-Slate 5-Light Start Pod & Circular Hood Visors around startLightsInst
  const lightPodBackGeo = new THREE.BoxGeometry(8.2, 1.02, 0.44);
  composeBakeMatrix(gantryLocal, [0, 8.1, 0.42]);
  gantryWorld.multiplyMatrices(gantryFrameMat, gantryLocal);
  buckets.paintedParts.push(
    bakeTransformedGeo(lightPodBackGeo, gantryWorld, { colorHex: 0x090d16, keepUv: false })
  );
  lightPodBackGeo.dispose();

  const lampHoodGeo = new THREE.CylinderGeometry(0.41, 0.41, 0.46, 12, 1, true);
  lampHoodGeo.rotateX(Math.PI / 2);
  for (let l = 0; l < 5; l++) {
    composeBakeMatrix(gantryLocal, [-2.8 + l * 1.4, 8.1, 0.72]);
    gantryWorld.multiplyMatrices(gantryFrameMat, gantryLocal);
    buckets.paintedParts.push(
      bakeTransformedGeo(lampHoodGeo, gantryWorld, { colorHex: 0x1e293b, keepUv: false })
    );
  }
  lampHoodGeo.dispose();

  const gantryHeaderGroup = new THREE.Group();
  gantryHeaderGroup.position.copy(gantryBarPos);
  gantryHeaderGroup.quaternion.copy(startSample.quaternion);
  gantryGroup.add(gantryHeaderGroup);

  const startBannerWorldPos = new THREE.Vector3(0, 1.45, 0)
    .applyQuaternion(startSample.quaternion)
    .add(gantryBarPos);
  buckets.signs.push({
    w: 11.5,
    h: 1.7,
    d: 0.35,
    worldMatrix: composeBakeMatrix(new THREE.Matrix4(), startBannerWorldPos, startSample.quaternion),
    title: 'SUZUKA GRAND PRIX',
    sub: theme.gantrySubText,
    bg: '#0f172a',
    textCol: '#f59e0b',
  });

  // 5 FIA Start Lights batched into 1 InstancedMesh draw call with emissive glow when lit
  const sharedLampGeo = new THREE.SphereGeometry(0.32, 12, 12);
  const startLightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.25,
    metalness: 0.2,
  });
  startLightMat.customProgramCacheKey = () => 'suzuka-start-lights-inst-v1';
  startLightMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      float startLampLum = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
      totalEmissiveRadiance += diffuseColor.rgb * smoothstep(0.08, 0.25, startLampLum) * 2.2;`
    );
  };
  const startLightsInst = new THREE.InstancedMesh(sharedLampGeo, startLightMat, 5);
  const _lampOffCol = new THREE.Color(0x0f172a);
  const _lampRedCol = new THREE.Color(0xef4444);
  const _lampGreenCol = new THREE.Color(0x10b981);
  for (let l = 0; l < 5; l++) {
    composeBakeMatrix(mat4, [-2.8 + l * 1.4, -0.1, 0.7]);
    startLightsInst.setMatrixAt(l, mat4);
    startLightsInst.setColorAt(l, _lampOffCol);
  }
  startLightsInst.instanceMatrix.needsUpdate = true;
  if (startLightsInst.instanceColor) startLightsInst.instanceColor.needsUpdate = true;
  startLightsInst.computeBoundingSphere();
  gantryHeaderGroup.add(startLightsInst);

  let lastStartLightsCount = -1;
  function setStartLights(count: number) {
    if (count === lastStartLightsCount) return;
    lastStartLightsCount = count;
    for (let l = 0; l < 5; l++) {
      if (count === 6) {
        startLightsInst.setColorAt(l, _lampGreenCol);
      } else if (count > l) {
        startLightsInst.setColorAt(l, _lampRedCol);
      } else {
        startLightsInst.setColorAt(l, _lampOffCol);
      }
    }
    if (startLightsInst.instanceColor) {
      startLightsInst.instanceColor.needsUpdate = true;
    }
  }

  return { setStartLights };
}

function createCheeringCrowdBillboardMesh(
  crowdSpritePlacements: CrowdSpritePlacement[],
  crowdBrightness: number
): {
  crowdInstanced: THREE.InstancedMesh;
  crowdUniforms: { uAtlasTex: { value: THREE.CanvasTexture }; uTime: { value: number }; uCrowdBrightness: { value: number } };
  crowdMetaAttr: THREE.InstancedBufferAttribute;
} | null {
  const crowdUniforms = {
    uAtlasTex: { value: createCheeringCrowdAtlasTexture() },
    uTime: { value: 0.0 },
    uCrowdBrightness: { value: crowdBrightness },
  };
  if (crowdSpritePlacements.length === 0) return null;

  const billboardGeo = new THREE.PlaneGeometry(1.85, 2.25);
  billboardGeo.translate(0, 1.125, 0);

  const crowdMetaArray = new Float32Array(crowdSpritePlacements.length * 3);
  crowdSpritePlacements.forEach((cp, idx) => {
    crowdMetaArray[idx * 3 + 0] = cp.atlasIndex;
    crowdMetaArray[idx * 3 + 1] = cp.phase;
    crowdMetaArray[idx * 3 + 2] = cp.scale;
  });
  const crowdMetaAttr = new THREE.InstancedBufferAttribute(crowdMetaArray, 3);
  billboardGeo.setAttribute('aCrowdMeta', crowdMetaAttr);

  const crowdBillboardMat = new THREE.ShaderMaterial({
    uniforms: crowdUniforms,
    transparent: false,
    depthWrite: true,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 aCrowdMeta;
      uniform float uTime;
      varying vec2 vAtlasUv;

      void main() {
        float cellIdx = aCrowdMeta.x;
        float phase = aCrowdMeta.y;
        float scale = aCrowdMeta.z;

        float col = mod(cellIdx, 4.0);
        float row = floor(cellIdx / 4.0);
        float uCell = (uv.x * 0.94 + 0.03 + col) * 0.25;
        float vCell = ((1.0 - uv.y) * 0.94 + 0.03 + row) * 0.50;
        vAtlasUv = vec2(uCell, vCell);

        vec3 worldCenter = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;

        vec3 toCam = cameraPosition - worldCenter;
        toCam.y = 0.0;
        float distXZ = length(toCam);
        vec3 forward = distXZ > 0.001 ? toCam / distXZ : vec3(0.0, 0.0, 1.0);
        vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), forward));
        vec3 up = vec3(0.0, 1.0, 0.0);

        float bounce = abs(sin(uTime * 5.2 + phase)) * 0.18;
        float sway = sin(uTime * 3.8 + phase * 1.3) * 0.09 * uv.y;

        vec3 localPos = position * scale;
        vec3 worldPos = worldCenter
          + right * (localPos.x + sway)
          + up * (localPos.y + bounce)
          + forward * localPos.z;

        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlasTex;
      uniform float uCrowdBrightness;
      varying vec2 vAtlasUv;

      void main() {
        vec4 texel = texture2D(uAtlasTex, vAtlasUv);
        if (texel.a < 0.5) discard;
        gl_FragColor = vec4(texel.rgb * uCrowdBrightness, 1.0);
      }
    `,
  });

  const crowdInstanced = new THREE.InstancedMesh(
    billboardGeo,
    crowdBillboardMat,
    crowdSpritePlacements.length
  );
  const crowdDummy = new THREE.Object3D();
  crowdSpritePlacements.forEach((cp, idx) => {
    crowdDummy.position.set(cp.x, cp.y, cp.z);
    crowdDummy.rotation.set(0, 0, 0);
    crowdDummy.scale.setScalar(1);
    crowdDummy.updateMatrix();
    crowdInstanced.setMatrixAt(idx, crowdDummy.matrix);
  });
  crowdInstanced.instanceMatrix.needsUpdate = true;
  crowdInstanced.computeBoundingSphere();

  return { crowdInstanced, crowdUniforms, crowdMetaAttr };
}

function appendPitAndControlTowerParts(
  straightAnchor: Pick<SuzukaTrackSample, 'position' | 'quaternion' | 'right'>,
  infieldSign: number,
  offsetFromCenter: number,
  theme: SuzukaTrackThemeConfig,
  buckets: StaticSceneryBuckets,
  sceneryGroup: THREE.Group
): { towerWinMat: THREE.MeshStandardMaterial } {
  const scLocalMat = new THREE.Matrix4();
  const scWorldMat = new THREE.Matrix4();

  const pitPos = straightAnchor.position.clone().addScaledVector(straightAnchor.right, infieldSign * offsetFromCenter);
  pitPos.y = 0.0;
  const pitQuat = straightAnchor.quaternion;
  const pitMatrix = composeBakeMatrix(new THREE.Matrix4(), pitPos, pitQuat);

  const pitTowardTrackX = -infieldSign;
  const pitLengthZ = 52;

  const pitBldgGeo = new THREE.BoxGeometry(7.2, 7.6, pitLengthZ);
  composeBakeMatrix(scLocalMat, [0, 3.8, 0]);
  scWorldMat.multiplyMatrices(pitMatrix, scLocalMat);
  buckets.paintedParts.push(
    bakeTransformedGeo(pitBldgGeo, scWorldMat, { colorHex: theme.pitBuildingHex, keepUv: false })
  );
  pitBldgGeo.dispose();

  const pitApronGeo = new THREE.BoxGeometry(3.2, 0.08, pitLengthZ + 2.0);
  composeBakeMatrix(scLocalMat, [pitTowardTrackX * 5.0, 0.04, 0]);
  scWorldMat.multiplyMatrices(pitMatrix, scLocalMat);
  buckets.concreteParts.push(bakeTransformedGeo(pitApronGeo, scWorldMat, { keepUv: false }));
  pitApronGeo.dispose();

  const vipTerraceGeo = new THREE.BoxGeometry(1.5, 0.28, pitLengthZ + 0.6);
  composeBakeMatrix(scLocalMat, [pitTowardTrackX * 4.25, 4.18, 0]);
  scWorldMat.multiplyMatrices(pitMatrix, scLocalMat);
  buckets.concreteParts.push(bakeTransformedGeo(vipTerraceGeo, scWorldMat, { keepUv: false }));
  vipTerraceGeo.dispose();

  const overhangGeo = new THREE.BoxGeometry(8.8, 0.42, pitLengthZ + 1.4);
  composeBakeMatrix(scLocalMat, [pitTowardTrackX * 0.55, 7.62, 0]);
  scWorldMat.multiplyMatrices(pitMatrix, scLocalMat);
  buckets.steelParts.push(bakeTransformedGeo(overhangGeo, scWorldMat, { keepUv: false }));
  overhangGeo.dispose();

  const mullionGeo = new THREE.BoxGeometry(0.18, 3.1, 0.18);
  const louverRibGeo = new THREE.BoxGeometry(1.6, 0.16, 0.18);
  for (let mz = -24.5; mz <= 24.5; mz += 6.125) {
    composeBakeMatrix(scLocalMat, [pitTowardTrackX * 3.72, 5.75, mz]);
    scWorldMat.multiplyMatrices(pitMatrix, scLocalMat);
    buckets.steelParts.push(bakeTransformedGeo(mullionGeo, scWorldMat, { keepUv: false }));

    composeBakeMatrix(scLocalMat, [pitTowardTrackX * 4.15, 7.36, mz]);
    scWorldMat.multiplyMatrices(pitMatrix, scLocalMat);
    buckets.steelParts.push(bakeTransformedGeo(louverRibGeo, scWorldMat, { keepUv: false }));
  }
  mullionGeo.dispose();
  louverRibGeo.dispose();

  const hvacGeo = new THREE.BoxGeometry(2.1, 0.95, 3.2);
  for (const hz of [-15, 14]) {
    composeBakeMatrix(scLocalMat, [-pitTowardTrackX * 1.4, 8.28, hz]);
    scWorldMat.multiplyMatrices(pitMatrix, scLocalMat);
    buckets.steelParts.push(bakeTransformedGeo(hvacGeo, scWorldMat, { keepUv: false }));
  }
  hvacGeo.dispose();

  const roofDishGeo = new THREE.CylinderGeometry(1.1, 0.25, 0.55, 12);
  composeBakeMatrix(scLocalMat, [-pitTowardTrackX * 1.5, 8.6, 21.0], [0.4, 0, pitTowardTrackX * -0.5]);
  scWorldMat.multiplyMatrices(pitMatrix, scLocalMat);
  buckets.paintedParts.push(
    bakeTransformedGeo(roofDishGeo, scWorldMat, { colorHex: 0xf8fafc, keepUv: false })
  );
  roofDishGeo.dispose();

  const pitRoofWorldPos = new THREE.Vector3(pitTowardTrackX * 2.8, 9.6, 0)
    .applyQuaternion(pitQuat)
    .add(pitPos);
  buckets.signs.push({
    w: 0.4,
    h: 3.6,
    d: 16.5,
    worldMatrix: composeBakeMatrix(new THREE.Matrix4(), pitRoofWorldPos, pitQuat),
    title: 'TEAM GARAGE & PIT LANE',
    sub: 'KEEP UP YOUR ENGLISH STREAK!',
    bg: '#1e293b',
    textCol: '#38bdf8',
  });

  const pilasterGeo = new THREE.BoxGeometry(0.65, 4.15, 0.72);
  for (let p = 0; p < 8; p++) {
    const pz = -24.5 + p * 7.0;
    composeBakeMatrix(scLocalMat, [pitTowardTrackX * 3.68, 2.08, pz]);
    scWorldMat.multiplyMatrices(pitMatrix, scLocalMat);
    buckets.concreteParts.push(bakeTransformedGeo(pilasterGeo, scWorldMat, { keepUv: false }));
  }
  pilasterGeo.dispose();

  const teamHeaderColors = [0xdc2626, 0x2563eb, 0xf97316, 0x0d9488, 0x16a34a, 0x9333ea, 0xe11d48];
  const sharedDoorGeo = new THREE.BoxGeometry(0.24, 3.1, 5.0);
  const sharedShutterGeo = new THREE.BoxGeometry(0.32, 0.55, 5.05);
  const sharedHeaderGeo = new THREE.BoxGeometry(0.30, 0.62, 5.3);
  const sharedTireStackGeo = new THREE.CylinderGeometry(0.42, 0.42, 1.05, 10);
  const sharedToolCabGeo = new THREE.BoxGeometry(0.65, 1.05, 1.3);
  const sharedPitCurbGeo = new THREE.BoxGeometry(0.45, 0.14, 1.8);

  for (let g = 0; g < 7; g++) {
    const gz = -21.0 + g * 7.0;
    const teamCol = teamHeaderColors[g % teamHeaderColors.length];

    composeBakeMatrix(scLocalMat, [pitTowardTrackX * 3.55, 1.55, gz]);
    scWorldMat.multiplyMatrices(pitMatrix, scLocalMat);
    buckets.paintedParts.push(
      bakeTransformedGeo(sharedDoorGeo, scWorldMat, { colorHex: 0x0f172a, keepUv: false })
    );

    composeBakeMatrix(scLocalMat, [pitTowardTrackX * 3.68, 2.86, gz]);
    scWorldMat.multiplyMatrices(pitMatrix, scLocalMat);
    buckets.paintedParts.push(
      bakeTransformedGeo(sharedShutterGeo, scWorldMat, { colorHex: 0x334155, keepUv: false })
    );

    composeBakeMatrix(scLocalMat, [pitTowardTrackX * 3.70, 3.45, gz]);
    scWorldMat.multiplyMatrices(pitMatrix, scLocalMat);
    buckets.paintedParts.push(
      bakeTransformedGeo(sharedHeaderGeo, scWorldMat, { colorHex: teamCol, keepUv: false })
    );

    composeBakeMatrix(scLocalMat, [pitTowardTrackX * 4.08, 0.525, gz - 1.75]);
    scWorldMat.multiplyMatrices(pitMatrix, scLocalMat);
    buckets.paintedParts.push(
      bakeTransformedGeo(sharedToolCabGeo, scWorldMat, { colorHex: teamCol, keepUv: false })
    );

    composeBakeMatrix(scLocalMat, [pitTowardTrackX * 4.02, 0.525, gz + 1.85]);
    scWorldMat.multiplyMatrices(pitMatrix, scLocalMat);
    buckets.paintedParts.push(
      bakeTransformedGeo(sharedTireStackGeo, scWorldMat, { colorHex: 0x111827, keepUv: false })
    );

    composeBakeMatrix(scLocalMat, [pitTowardTrackX * 5.35, 0.08, gz]);
    scWorldMat.multiplyMatrices(pitMatrix, scLocalMat);
    buckets.paintedParts.push(
      bakeTransformedGeo(sharedPitCurbGeo, scWorldMat, { colorHex: teamCol, keepUv: false })
    );
  }
  sharedDoorGeo.dispose();
  sharedShutterGeo.dispose();
  sharedHeaderGeo.dispose();
  sharedTireStackGeo.dispose();
  sharedToolCabGeo.dispose();
  sharedPitCurbGeo.dispose();

  const pitGlassGeo = new THREE.BoxGeometry(0.18, 2.3, pitLengthZ - 3);
  composeBakeMatrix(scLocalMat, [pitTowardTrackX * 3.64, 5.6, 0]);
  scWorldMat.multiplyMatrices(pitMatrix, scLocalMat);
  buckets.glassParts.push(bakeTransformedGeo(pitGlassGeo, scWorldMat, { keepUv: false }));
  pitGlassGeo.dispose();

  const vipGlassRailGeo = new THREE.BoxGeometry(0.08, 0.72, pitLengthZ);
  composeBakeMatrix(scLocalMat, [pitTowardTrackX * 4.94, 4.65, 0]);
  scWorldMat.multiplyMatrices(pitMatrix, scLocalMat);
  buckets.glassParts.push(bakeTransformedGeo(vipGlassRailGeo, scWorldMat, { keepUv: false }));
  vipGlassRailGeo.dispose();

  const pitWallGeo = new THREE.BoxGeometry(0.48, 1.18, pitLengthZ - 4);
  composeBakeMatrix(scLocalMat, [pitTowardTrackX * 6.5, 0.59, 0]);
  scWorldMat.multiplyMatrices(pitMatrix, scLocalMat);
  buckets.concreteParts.push(bakeTransformedGeo(pitWallGeo, scWorldMat, { keepUv: false }));
  pitWallGeo.dispose();

  const pitFencePostGeo = new THREE.BoxGeometry(0.11, 1.25, 0.11);
  for (let pz = -23; pz <= 23; pz += 4.6) {
    composeBakeMatrix(scLocalMat, [pitTowardTrackX * 6.5, 1.8, pz]);
    scWorldMat.multiplyMatrices(pitMatrix, scLocalMat);
    buckets.steelParts.push(bakeTransformedGeo(pitFencePostGeo, scWorldMat, { keepUv: false }));
  }
  pitFencePostGeo.dispose();

  const pitFenceRailGeo = new THREE.BoxGeometry(0.10, 0.10, pitLengthZ - 4);
  composeBakeMatrix(scLocalMat, [pitTowardTrackX * 6.5, 2.42, 0]);
  scWorldMat.multiplyMatrices(pitMatrix, scLocalMat);
  buckets.steelParts.push(bakeTransformedGeo(pitFenceRailGeo, scWorldMat, { keepUv: false }));
  pitFenceRailGeo.dispose();

  const perchBoxGeo = new THREE.BoxGeometry(1.3, 2.1, 2.8);
  const perchRoofGeo = new THREE.BoxGeometry(1.75, 0.22, 3.25);
  const perchScreenGeo = new THREE.BoxGeometry(0.14, 0.42, 2.2);
  const perchAntGeo = new THREE.CylinderGeometry(0.03, 0.05, 1.35, 5);
  for (let pz = -16; pz <= 16; pz += 16) {
    composeBakeMatrix(scLocalMat, [pitTowardTrackX * 6.1, 1.6, pz]);
    scWorldMat.multiplyMatrices(pitMatrix, scLocalMat);
    buckets.steelParts.push(bakeTransformedGeo(perchBoxGeo, scWorldMat, { keepUv: false }));

    composeBakeMatrix(scLocalMat, [pitTowardTrackX * 6.1, 2.75, pz]);
    scWorldMat.multiplyMatrices(pitMatrix, scLocalMat);
    buckets.paintedParts.push(
      bakeTransformedGeo(perchRoofGeo, scWorldMat, { colorHex: 0xdc2626, keepUv: false })
    );

    composeBakeMatrix(scLocalMat, [pitTowardTrackX * 6.72, 1.85, pz]);
    scWorldMat.multiplyMatrices(pitMatrix, scLocalMat);
    buckets.paintedParts.push(
      bakeTransformedGeo(perchScreenGeo, scWorldMat, { colorHex: 0x38bdf8, keepUv: false })
    );

    composeBakeMatrix(scLocalMat, [pitTowardTrackX * 5.8, 3.45, pz - 1.1]);
    scWorldMat.multiplyMatrices(pitMatrix, scLocalMat);
    buckets.steelParts.push(bakeTransformedGeo(perchAntGeo, scWorldMat, { keepUv: false }));
  }
  perchBoxGeo.dispose();
  perchRoofGeo.dispose();
  perchScreenGeo.dispose();
  perchAntGeo.dispose();

  const towerMatrix = new THREE.Matrix4().multiplyMatrices(
    pitMatrix,
    composeBakeMatrix(scLocalMat, [-pitTowardTrackX * 2.2, 0, -31.5])
  );
  const towerBaseWorldPos = new THREE.Vector3(-pitTowardTrackX * 2.2, 0, -31.5)
    .applyQuaternion(pitQuat)
    .add(pitPos);

  const towerWinTex = createControlTowerWindowsTexture(theme);
  const towerWinMat = new THREE.MeshStandardMaterial({
    map: towerWinTex,
    color: 0xffffff,
    roughness: 0.25,
    metalness: 0.5,
    emissive: 0xffffff,
    emissiveMap: towerWinTex,
    emissiveIntensity: theme.towerWindowEmissiveIntensity,
  });
  const towerShaft = new THREE.Mesh(new THREE.BoxGeometry(7.6, 21.0, 7.6), towerWinMat);
  towerShaft.position.copy(towerBaseWorldPos).add(new THREE.Vector3(0, 10.5, 0));
  towerShaft.quaternion.copy(pitQuat);
  sceneryGroup.add(towerShaft);

  const towerPodiumGeo = new THREE.BoxGeometry(11.0, 1.4, 11.0);
  composeBakeMatrix(scLocalMat, [0, 0.7, 0]);
  scWorldMat.multiplyMatrices(towerMatrix, scLocalMat);
  buckets.concreteParts.push(bakeTransformedGeo(towerPodiumGeo, scWorldMat, { keepUv: false }));
  towerPodiumGeo.dispose();

  const pagodaFloorY = [5.2, 10.2, 15.2, 19.6];
  for (let f = 0; f < pagodaFloorY.length; f++) {
    const fy = pagodaFloorY[f];
    const span = 10.4 - f * 0.45;
    const slabGeo = new THREE.BoxGeometry(span, 0.42, span);
    composeBakeMatrix(scLocalMat, [0, fy, 0]);
    scWorldMat.multiplyMatrices(towerMatrix, scLocalMat);
    buckets.concreteParts.push(bakeTransformedGeo(slabGeo, scWorldMat, { keepUv: false }));
    slabGeo.dispose();

    const eaveGeo = new THREE.BoxGeometry(span + 0.45, 0.36, span + 0.45);
    composeBakeMatrix(scLocalMat, [0, fy + 0.34, 0]);
    scWorldMat.multiplyMatrices(towerMatrix, scLocalMat);
    buckets.paintedParts.push(
      bakeTransformedGeo(eaveGeo, scWorldMat, {
        colorHex: f === pagodaFloorY.length - 1 ? theme.kerbPrimaryHex : theme.pitBuildingHex,
        keepUv: false,
      })
    );
    eaveGeo.dispose();

    const galleryGlassGeo = new THREE.BoxGeometry(span - 0.85, 1.15, span - 0.85);
    composeBakeMatrix(scLocalMat, [0, fy + 1.05, 0]);
    scWorldMat.multiplyMatrices(towerMatrix, scLocalMat);
    buckets.glassParts.push(bakeTransformedGeo(galleryGlassGeo, scWorldMat, { keepUv: false }));
    galleryGlassGeo.dispose();
  }

  const towerCornerColGeo = new THREE.BoxGeometry(0.48, 21.4, 0.48);
  for (const cx of [-4.15, 4.15]) {
    for (const cz of [-4.15, 4.15]) {
      composeBakeMatrix(scLocalMat, [cx, 10.7, cz]);
      scWorldMat.multiplyMatrices(towerMatrix, scLocalMat);
      buckets.steelParts.push(bakeTransformedGeo(towerCornerColGeo, scWorldMat, { keepUv: false }));
    }
  }
  towerCornerColGeo.dispose();

  const obsDeckGeo = new THREE.CylinderGeometry(5.8, 4.9, 3.4, 12);
  composeBakeMatrix(scLocalMat, [0, 22.2, 0]);
  scWorldMat.multiplyMatrices(towerMatrix, scLocalMat);
  buckets.glassParts.push(bakeTransformedGeo(obsDeckGeo, scWorldMat, { keepUv: false }));
  obsDeckGeo.dispose();

  const towerCapGeo = new THREE.CylinderGeometry(2.4, 6.1, 1.8, 12);
  composeBakeMatrix(scLocalMat, [0, 24.8, 0]);
  scWorldMat.multiplyMatrices(towerMatrix, scLocalMat);
  buckets.paintedParts.push(
    bakeTransformedGeo(towerCapGeo, scWorldMat, { colorHex: theme.pitBuildingHex, keepUv: false })
  );
  towerCapGeo.dispose();

  const deckRailGeo = new THREE.TorusGeometry(5.65, 0.08, 6, 18);
  deckRailGeo.rotateX(Math.PI / 2);
  composeBakeMatrix(scLocalMat, [0, 24.25, 0]);
  scWorldMat.multiplyMatrices(towerMatrix, scLocalMat);
  buckets.steelParts.push(bakeTransformedGeo(deckRailGeo, scWorldMat, { keepUv: false }));
  deckRailGeo.dispose();

  const antennaMastGeo = new THREE.CylinderGeometry(0.15, 0.25, 6.5, 8);
  composeBakeMatrix(scLocalMat, [0, 28.5, 0]);
  scWorldMat.multiplyMatrices(towerMatrix, scLocalMat);
  buckets.steelParts.push(bakeTransformedGeo(antennaMastGeo, scWorldMat, { keepUv: false }));
  antennaMastGeo.dispose();

  const mastCrossGeo = new THREE.BoxGeometry(2.6, 0.14, 0.14);
  composeBakeMatrix(scLocalMat, [0, 29.4, 0]);
  scWorldMat.multiplyMatrices(towerMatrix, scLocalMat);
  buckets.steelParts.push(bakeTransformedGeo(mastCrossGeo, scWorldMat, { keepUv: false }));
  mastCrossGeo.dispose();

  const mastBeacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xef4444 })
  );
  mastBeacon.position.copy(towerBaseWorldPos).add(new THREE.Vector3(0, 31.8, 0));
  sceneryGroup.add(mastBeacon);

  return { towerWinMat };
}

export interface SuzukaEslCheckpointDef {
  id: string;
  labelEn: string;
  labelJa: string;
  frac: number;
  title: string;
  sub: string;
  bg: string;
}

export const SUZUKA_ESL_CHECKPOINTS: readonly SuzukaEslCheckpointDef[] = [
  { id: 'first_curve', labelEn: 'Turn 1 (Turn Right)', labelJa: '第1コーナー', frac: 0.09, title: 'FIRST CURVE · 第1コーナー', sub: 'TURN RIGHT! · 右へ曲がろう！', bg: '#0f172a' },
  { id: 's_curves', labelEn: 'S-Curves (Left & Right)', labelJa: 'S字カーブ', frac: 0.18, title: 'TURN LEFT & RIGHT!', sub: 'S-CURVES · 右・左に曲がろう！', bg: '#1e3a8a' },
  { id: 'degner', labelEn: 'Degner Curve', labelJa: 'デグナーカーブ', frac: 0.34, title: 'DEGNER CURVE · デグナー', sub: 'SHARP CORNER! · 鋭いカーブ！', bg: '#0369a1' },
  { id: 'hairpin', labelEn: 'Hairpin (Slow Down 180°)', labelJa: 'ヘアピンカーブ', frac: 0.48, title: 'SLOW DOWN! 180°', sub: 'HAIRPIN TURN · 減速して回ろう！', bg: '#991b1b' },
  { id: 'spoon', labelEn: 'Spoon Curve (Speed Up)', labelJa: 'スプーンカーブ', frac: 0.62, title: 'SPEED UP! GO!', sub: 'SPOON CURVE · 加速しよう！', bg: '#065f46' },
  { id: '130r', labelEn: '130R (Go Straight)', labelJa: '130R高速ストレート', frac: 0.86, title: 'GO STRAIGHT! FAST!', sub: '130R HIGH SPEED · まっすぐ全速力！', bg: '#581c87' },
];

function appendEslCheckpointArchParts(
  sample: Pick<SuzukaTrackSample, 'position' | 'quaternion'>,
  cp: { title: string; sub: string; bg: string },
  buckets: StaticSceneryBuckets
): void {
  const scLocalMat = new THREE.Matrix4();
  const scWorldMat = new THREE.Matrix4();
  const archMatrix = composeBakeMatrix(new THREE.Matrix4(), sample.position, sample.quaternion);

  const archPillarGeo = new THREE.CylinderGeometry(0.20, 0.24, 7.9, 8);
  const archPlinthGeo = new THREE.BoxGeometry(1.25, 0.7, 1.55);
  const archRungGeo = new THREE.BoxGeometry(0.16, 0.16, 0.9);
  const archBraceGeo = new THREE.CylinderGeometry(0.11, 0.11, 2.4, 6);
  const archBeaconGeo = new THREE.BoxGeometry(0.55, 0.35, 0.55);

  for (const sx of [-7.1, 7.1]) {
    composeBakeMatrix(scLocalMat, [sx, 0.35, 0]);
    scWorldMat.multiplyMatrices(archMatrix, scLocalMat);
    buckets.concreteParts.push(bakeTransformedGeo(archPlinthGeo, scWorldMat, { keepUv: false }));

    for (const sz of [-0.42, 0.42]) {
      composeBakeMatrix(scLocalMat, [sx, 3.95, sz]);
      scWorldMat.multiplyMatrices(archMatrix, scLocalMat);
      buckets.steelParts.push(bakeTransformedGeo(archPillarGeo, scWorldMat, { keepUv: false }));
    }

    for (const ry of [2.4, 4.8]) {
      composeBakeMatrix(scLocalMat, [sx, ry, 0]);
      scWorldMat.multiplyMatrices(archMatrix, scLocalMat);
      buckets.steelParts.push(bakeTransformedGeo(archRungGeo, scWorldMat, { keepUv: false }));
    }

    const braceTilt = sx < 0 ? -0.72 : 0.72;
    composeBakeMatrix(scLocalMat, [sx + (sx < 0 ? 0.85 : -0.85), 6.2, 0], [0, 0, braceTilt]);
    scWorldMat.multiplyMatrices(archMatrix, scLocalMat);
    buckets.steelParts.push(bakeTransformedGeo(archBraceGeo, scWorldMat, { keepUv: false }));

    composeBakeMatrix(scLocalMat, [sx, 8.32, 0]);
    scWorldMat.multiplyMatrices(archMatrix, scLocalMat);
    buckets.paintedParts.push(
      bakeTransformedGeo(archBeaconGeo, scWorldMat, { colorHex: 0xf59e0b, keepUv: false })
    );
  }

  buckets.signs.push({
    w: 14.6,
    h: 1.55,
    d: 0.5,
    worldMatrix: composeBakeMatrix(
      new THREE.Matrix4(),
      [sample.position.x, sample.position.y + 7.4, sample.position.z],
      sample.quaternion
    ),
    title: cp.title,
    sub: cp.sub,
    bg: cp.bg,
    textCol: '#ffffff',
  });

  archPillarGeo.dispose();
  archPlinthGeo.dispose();
  archRungGeo.dispose();
  archBraceGeo.dispose();
  archBeaconGeo.dispose();
}

function appendMotopiaFerrisWheelPlaza(
  fwPos: THREE.Vector3,
  theme: SuzukaTrackThemeConfig,
  buckets: StaticSceneryBuckets,
  steelMat: THREE.MeshStandardMaterial,
  sceneryGroup: THREE.Group
): {
  ferrisWheelRoot: THREE.Group;
  ferrisWheelRotating: THREE.Group;
  ferrisRimMat: THREE.MeshStandardMaterial;
  ferrisGondolaMat: THREE.MeshStandardMaterial;
  hasFerrisSteel: boolean;
} {
  const scLocalMat = new THREE.Matrix4();
  const scWorldMat = new THREE.Matrix4();
  const ferrisWheelRoot = new THREE.Group();
  ferrisWheelRoot.position.set(fwPos.x, 0.0, fwPos.z);
  const fwMatrix = composeBakeMatrix(new THREE.Matrix4(), [fwPos.x, 0.0, fwPos.z]);

  const plazaBaseGeo = new THREE.CylinderGeometry(18.5, 19.8, 0.6, 24);
  composeBakeMatrix(scLocalMat, [0, 0.3, 0]);
  scWorldMat.multiplyMatrices(fwMatrix, scLocalMat);
  buckets.concreteParts.push(bakeTransformedGeo(plazaBaseGeo, scWorldMat, { keepUv: false }));
  plazaBaseGeo.dispose();

  const stationDeckGeo = new THREE.BoxGeometry(7.2, 0.85, 11.0);
  composeBakeMatrix(scLocalMat, [0, 0.85, 0]);
  scWorldMat.multiplyMatrices(fwMatrix, scLocalMat);
  buckets.concreteParts.push(bakeTransformedGeo(stationDeckGeo, scWorldMat, { keepUv: false }));
  stationDeckGeo.dispose();

  const pierPadGeo = new THREE.BoxGeometry(2.4, 1.1, 2.4);
  for (const px of [-5.5, 5.5]) {
    for (const pz of [-12.5, 12.5]) {
      composeBakeMatrix(scLocalMat, [px, 0.55, pz]);
      scWorldMat.multiplyMatrices(fwMatrix, scLocalMat);
      buckets.concreteParts.push(bakeTransformedGeo(pierPadGeo, scWorldMat, { keepUv: false }));
    }
  }
  pierPadGeo.dispose();

  const stationRailGeo = new THREE.BoxGeometry(0.14, 0.95, 10.6);
  for (const rx of [-3.3, 3.3]) {
    composeBakeMatrix(scLocalMat, [rx, 1.75, 0]);
    scWorldMat.multiplyMatrices(fwMatrix, scLocalMat);
    buckets.steelParts.push(bakeTransformedGeo(stationRailGeo, scWorldMat, { keepUv: false }));
  }
  stationRailGeo.dispose();

  const kioskBodyGeo = new THREE.BoxGeometry(3.2, 2.5, 2.6);
  composeBakeMatrix(scLocalMat, [0, 1.85, 15.8]);
  scWorldMat.multiplyMatrices(fwMatrix, scLocalMat);
  buckets.paintedParts.push(
    bakeTransformedGeo(kioskBodyGeo, scWorldMat, { colorHex: 0xf8fafc, keepUv: false })
  );
  kioskBodyGeo.dispose();

  const kioskRoofGeo = new THREE.BoxGeometry(3.8, 0.45, 3.2);
  composeBakeMatrix(scLocalMat, [0, 3.3, 15.8]);
  scWorldMat.multiplyMatrices(fwMatrix, scLocalMat);
  buckets.paintedParts.push(
    bakeTransformedGeo(kioskRoofGeo, scWorldMat, { colorHex: 0xe11d48, keepUv: false })
  );
  kioskRoofGeo.dispose();

  const tentConeGeo = new THREE.ConeGeometry(4.3, 3.0, 8);
  const tentBandGeo = new THREE.CylinderGeometry(4.2, 4.35, 0.45, 8);
  const tentBodyGeo = new THREE.CylinderGeometry(3.4, 3.4, 2.8, 8);
  const tentPostGeo = new THREE.CylinderGeometry(0.11, 0.11, 3.2, 6);
  const tentFinialGeo = new THREE.CylinderGeometry(0.06, 0.08, 1.5, 5);
  const tentRoofColors = [0xef4444, 0x3b82f6, 0xf59e0b, 0x10b981];
  for (let tIdx = 0; tIdx < 4; tIdx++) {
    const tAngle = (tIdx / 4) * Math.PI * 2 + 0.4;
    const tx = Math.cos(tAngle) * 13.5;
    const tz = Math.sin(tAngle) * 13.5;

    composeBakeMatrix(scLocalMat, [tx, 1.7, tz]);
    scWorldMat.multiplyMatrices(fwMatrix, scLocalMat);
    buckets.paintedParts.push(
      bakeTransformedGeo(tentBodyGeo, scWorldMat, { colorHex: 0xf8fafc, keepUv: false })
    );

    composeBakeMatrix(scLocalMat, [tx, 3.3, tz]);
    scWorldMat.multiplyMatrices(fwMatrix, scLocalMat);
    buckets.paintedParts.push(
      bakeTransformedGeo(tentBandGeo, scWorldMat, { colorHex: 0xffffff, keepUv: false })
    );

    composeBakeMatrix(scLocalMat, [tx, 4.95, tz]);
    scWorldMat.multiplyMatrices(fwMatrix, scLocalMat);
    buckets.paintedParts.push(
      bakeTransformedGeo(tentConeGeo, scWorldMat, { colorHex: tentRoofColors[tIdx], keepUv: false })
    );

    composeBakeMatrix(scLocalMat, [tx, 6.9, tz]);
    scWorldMat.multiplyMatrices(fwMatrix, scLocalMat);
    buckets.steelParts.push(bakeTransformedGeo(tentFinialGeo, scWorldMat, { keepUv: false }));

    for (let c = 0; c < 4; c++) {
      const ca = (c / 4) * Math.PI * 2 + 0.3;
      composeBakeMatrix(scLocalMat, [tx + Math.cos(ca) * 3.55, 1.85, tz + Math.sin(ca) * 3.55]);
      scWorldMat.multiplyMatrices(fwMatrix, scLocalMat);
      buckets.steelParts.push(bakeTransformedGeo(tentPostGeo, scWorldMat, { keepUv: false }));
    }
  }
  tentBodyGeo.dispose();
  tentBandGeo.dispose();
  tentConeGeo.dispose();
  tentPostGeo.dispose();
  tentFinialGeo.dispose();

  const legMat = new THREE.MeshStandardMaterial({ color: theme.ferrisRimHex, roughness: 0.3, metalness: 0.6 });
  const ferrisRimMat = new THREE.MeshStandardMaterial({
    color: theme.ferrisRimHex,
    roughness: 0.28,
    metalness: 0.5,
    emissive: theme.ferrisRimEmissiveHex,
    emissiveIntensity: theme.ferrisEmissiveIntensity,
  });

  const hubHeight = 34.0;
  const wheelRadius = 25.0;
  const pHubL = new THREE.Vector3(-2.0, hubHeight, 0);
  const pHubR = new THREE.Vector3(2.0, hubHeight, 0);

  const ferrisLegParts: THREE.BufferGeometry[] = [];
  const legMid = new THREE.Vector3();
  const legQuat = new THREE.Quaternion();
  const legUp = new THREE.Vector3(0, 1, 0);
  const bakeStrutPart = (p0: THREE.Vector3, p1: THREE.Vector3, r0: number, r1: number) => {
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const len = dir.length();
    const strutGeo = new THREE.CylinderGeometry(r1, r0, len, 8);
    legMid.lerpVectors(p0, p1, 0.5);
    legQuat.setFromUnitVectors(legUp, dir.normalize());
    composeBakeMatrix(scLocalMat, legMid, legQuat);
    ferrisLegParts.push(bakeTransformedGeo(strutGeo, scLocalMat, { keepUv: false }));
    strutGeo.dispose();
  };

  bakeStrutPart(new THREE.Vector3(-5.5, 0.5, -12.5), pHubL, 0.68, 0.46);
  bakeStrutPart(new THREE.Vector3(-5.5, 0.5, 12.5), pHubL, 0.68, 0.46);
  bakeStrutPart(new THREE.Vector3(5.5, 0.5, -12.5), pHubR, 0.68, 0.46);
  bakeStrutPart(new THREE.Vector3(5.5, 0.5, 12.5), pHubR, 0.68, 0.46);

  bakeStrutPart(new THREE.Vector3(-4.2, 13.0, -7.8), new THREE.Vector3(-4.2, 13.0, 7.8), 0.24, 0.24);
  bakeStrutPart(new THREE.Vector3(4.2, 13.0, -7.8), new THREE.Vector3(4.2, 13.0, 7.8), 0.24, 0.24);
  bakeStrutPart(new THREE.Vector3(-3.1, 23.0, -4.1), new THREE.Vector3(-3.1, 23.0, 4.1), 0.20, 0.20);
  bakeStrutPart(new THREE.Vector3(3.1, 23.0, -4.1), new THREE.Vector3(3.1, 23.0, 4.1), 0.20, 0.20);
  bakeStrutPart(new THREE.Vector3(-4.6, 9.5, -9.2), new THREE.Vector3(4.6, 9.5, -9.2), 0.22, 0.22);
  bakeStrutPart(new THREE.Vector3(-4.6, 9.5, 9.2), new THREE.Vector3(4.6, 9.5, 9.2), 0.22, 0.22);

  const mergedLegsGeo = mergeStaticParts(ferrisLegParts);
  if (mergedLegsGeo) {
    ferrisWheelRoot.add(new THREE.Mesh(mergedLegsGeo, legMat));
  } else {
    legMat.dispose();
  }

  const ferrisWheelRotating = new THREE.Group();
  ferrisWheelRotating.position.set(0, hubHeight, 0);

  const ferrisSteelParts: THREE.BufferGeometry[] = [];
  const hubGeo = new THREE.CylinderGeometry(2.2, 2.2, 4.8, 14);
  hubGeo.rotateZ(Math.PI / 2);
  composeBakeMatrix(scLocalMat, [0, 0, 0]);
  ferrisSteelParts.push(bakeTransformedGeo(hubGeo, scLocalMat, { keepUv: false }));
  hubGeo.dispose();

  const hubFlangeGeo = new THREE.CylinderGeometry(3.2, 3.2, 0.32, 16);
  hubFlangeGeo.rotateZ(Math.PI / 2);
  for (const fx of [-1.45, 1.45]) {
    composeBakeMatrix(scLocalMat, [fx, 0, 0]);
    ferrisSteelParts.push(bakeTransformedGeo(hubFlangeGeo, scLocalMat, { keepUv: false }));
  }
  hubFlangeGeo.dispose();

  const innerRimGeo = new THREE.TorusGeometry(wheelRadius - 3.2, 0.22, 6, 28);
  for (const rx of [-1.3, 1.3]) {
    composeBakeMatrix(scLocalMat, [rx, 0, 0], [0, Math.PI / 2, 0]);
    ferrisSteelParts.push(bakeTransformedGeo(innerRimGeo, scLocalMat, { keepUv: false }));
  }
  innerRimGeo.dispose();

  const ferrisRimParts: THREE.BufferGeometry[] = [];
  const rimGeo = new THREE.TorusGeometry(wheelRadius, 0.40, 8, 28);
  composeBakeMatrix(scLocalMat, [-1.3, 0, 0], [0, Math.PI / 2, 0]);
  ferrisRimParts.push(bakeTransformedGeo(rimGeo, scLocalMat, { keepUv: false }));
  composeBakeMatrix(scLocalMat, [1.3, 0, 0], [0, Math.PI / 2, 0]);
  ferrisRimParts.push(bakeTransformedGeo(rimGeo, scLocalMat, { keepUv: false }));
  rimGeo.dispose();

  const mergedRimsGeo = mergeStaticParts(ferrisRimParts);
  if (mergedRimsGeo) {
    ferrisWheelRotating.add(new THREE.Mesh(mergedRimsGeo, ferrisRimMat));
  } else {
    ferrisRimMat.dispose();
  }

  const gondolaColors = [0xef4444, 0x3b82f6, 0xf59e0b, 0x10b981, 0x8b5cf6, 0xec4899];
  const spokeGeo = new THREE.CylinderGeometry(0.13, 0.13, wheelRadius, 6);
  spokeGeo.translate(0, wheelRadius * 0.5, 0);
  const yokeGeo = new THREE.BoxGeometry(2.7, 0.16, 0.22);
  const gondolaHullGeo = new THREE.BoxGeometry(1.95, 1.35, 1.85);
  const gondolaWinGeo = new THREE.BoxGeometry(1.82, 0.56, 1.72);
  const gondolaRoofGeo = new THREE.BoxGeometry(2.1, 0.24, 2.02);

  const bakeWheelStrut = (p0: THREE.Vector3, p1: THREE.Vector3, r: number) => {
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const len = dir.length();
    const strutGeo = new THREE.CylinderGeometry(r, r, len, 5);
    legMid.lerpVectors(p0, p1, 0.5);
    legQuat.setFromUnitVectors(legUp, dir.normalize());
    composeBakeMatrix(scLocalMat, legMid, legQuat);
    ferrisSteelParts.push(bakeTransformedGeo(strutGeo, scLocalMat, { keepUv: false }));
    strutGeo.dispose();
  };

  const innerRadius = wheelRadius - 3.2;
  const gondolaParts: THREE.BufferGeometry[] = [];
  for (let g = 0; g < 16; g++) {
    const angle = (g / 16) * Math.PI * 2;
    const midAngle = ((g + 0.5) / 16) * Math.PI * 2;
    const nextAngle = ((g + 1) / 16) * Math.PI * 2;

    const gy = Math.cos(angle) * wheelRadius;
    const gz = Math.sin(angle) * wheelRadius;
    const my = Math.cos(midAngle) * innerRadius;
    const mz = Math.sin(midAngle) * innerRadius;
    const ny = Math.cos(nextAngle) * wheelRadius;
    const nz = Math.sin(nextAngle) * wheelRadius;

    for (const sx of [-1.25, 1.25]) {
      composeBakeMatrix(scLocalMat, [sx, 0, 0], [angle, 0, 0]);
      ferrisSteelParts.push(bakeTransformedGeo(spokeGeo, scLocalMat, { keepUv: false }));

      bakeWheelStrut(new THREE.Vector3(sx, gy, gz), new THREE.Vector3(sx, my, mz), 0.08);
      bakeWheelStrut(new THREE.Vector3(sx, my, mz), new THREE.Vector3(sx, ny, nz), 0.08);
    }

    composeBakeMatrix(scLocalMat, [0, gy, gz]);
    ferrisSteelParts.push(bakeTransformedGeo(yokeGeo, scLocalMat, { keepUv: false }));

    const gCol = gondolaColors[g % gondolaColors.length];
    composeBakeMatrix(scLocalMat, [0, gy - 0.85, gz]);
    gondolaParts.push(
      bakeTransformedGeo(gondolaHullGeo, scLocalMat, { colorHex: gCol, keepUv: false })
    );

    composeBakeMatrix(scLocalMat, [0, gy - 0.16, gz]);
    gondolaParts.push(
      bakeTransformedGeo(gondolaWinGeo, scWorldMat.identity().copy(scLocalMat), { colorHex: 0x0f172a, keepUv: false })
    );

    composeBakeMatrix(scLocalMat, [0, gy + 0.22, gz]);
    gondolaParts.push(
      bakeTransformedGeo(gondolaRoofGeo, scLocalMat, { colorHex: 0xf8fafc, keepUv: false })
    );
  }
  const ferrisGondolaMat = createVertexEmissiveMaterial(theme.ferrisEmissiveIntensity * 0.65, 0.4, 0.2);
  const mergedGondolasGeo = mergeStaticParts(gondolaParts);
  if (mergedGondolasGeo) {
    ferrisWheelRotating.add(new THREE.Mesh(mergedGondolasGeo, ferrisGondolaMat));
  } else {
    ferrisGondolaMat.dispose();
  }
  spokeGeo.dispose();
  yokeGeo.dispose();
  gondolaHullGeo.dispose();
  gondolaWinGeo.dispose();
  gondolaRoofGeo.dispose();

  const mergedFerrisSteelGeo = mergeStaticParts(ferrisSteelParts);
  if (mergedFerrisSteelGeo) {
    ferrisWheelRotating.add(new THREE.Mesh(mergedFerrisSteelGeo, steelMat));
  }

  ferrisWheelRoot.add(ferrisWheelRotating);
  sceneryGroup.add(ferrisWheelRoot);

  return {
    ferrisWheelRoot,
    ferrisWheelRotating,
    ferrisRimMat,
    ferrisGondolaMat,
    hasFerrisSteel: Boolean(mergedFerrisSteelGeo),
  };
}

function appendInfieldLakeDecorParts(
  lakeX: number,
  lakeZ: number,
  lakeRadius: number,
  theme: SuzukaTrackThemeConfig,
  buckets: StaticSceneryBuckets,
  lakeShoreMat: THREE.MeshStandardMaterial,
  lakeWaterMat: THREE.MeshStandardMaterial,
  sceneryGroup: THREE.Group
): void {
  const scLocalMat = new THREE.Matrix4();
  const scWorldMat = new THREE.Matrix4();

  const lakeShoreMesh = new THREE.Mesh(new THREE.CircleGeometry(lakeRadius * 1.14, 32), lakeShoreMat);
  lakeShoreMesh.rotation.x = -Math.PI / 2;
  lakeShoreMesh.position.set(lakeX, -0.075, lakeZ);
  lakeShoreMesh.scale.set(1.12, 0.94, 1);
  sceneryGroup.add(lakeShoreMesh);

  const lakeWaterMesh = new THREE.Mesh(new THREE.CircleGeometry(lakeRadius, 32), lakeWaterMat);
  lakeWaterMesh.rotation.x = -Math.PI / 2;
  lakeWaterMesh.position.set(lakeX, -0.045, lakeZ);
  lakeWaterMesh.scale.set(1.12, 0.94, 1);
  sceneryGroup.add(lakeWaterMesh);

  const pierAngle = 0.65;
  const pierDirX = Math.cos(pierAngle);
  const pierDirZ = Math.sin(pierAngle);
  const pierOriginX = lakeX + pierDirX * (lakeRadius * 0.72);
  const pierOriginZ = lakeZ + pierDirZ * (lakeRadius * 0.72);
  const pierRotY = Math.atan2(-pierDirX, -pierDirZ);
  const pierMat = composeBakeMatrix(new THREE.Matrix4(), [pierOriginX, 0, pierOriginZ], [0, pierRotY, 0]);
  const pierLength = Math.max(8.5, lakeRadius * 0.42);

  const pierAbutGeo = new THREE.BoxGeometry(2.6, 0.36, 1.4);
  composeBakeMatrix(scLocalMat, [0, 0.14, -pierLength * 0.45]);
  scWorldMat.multiplyMatrices(pierMat, scLocalMat);
  buckets.concreteParts.push(bakeTransformedGeo(pierAbutGeo, scWorldMat, { keepUv: false }));
  pierAbutGeo.dispose();

  const pierDeckGeo = new THREE.BoxGeometry(2.2, 0.22, pierLength);
  composeBakeMatrix(scLocalMat, [0, 0.28, 0]);
  scWorldMat.multiplyMatrices(pierMat, scLocalMat);
  buckets.paintedParts.push(
    bakeTransformedGeo(pierDeckGeo, scWorldMat, { colorHex: 0x92400e, keepUv: false })
  );
  pierDeckGeo.dispose();

  const pierHeadGeo = new THREE.BoxGeometry(4.4, 0.24, 2.8);
  composeBakeMatrix(scLocalMat, [0, 0.29, pierLength * 0.5]);
  scWorldMat.multiplyMatrices(pierMat, scLocalMat);
  buckets.paintedParts.push(
    bakeTransformedGeo(pierHeadGeo, scWorldMat, { colorHex: 0x78350f, keepUv: false })
  );
  pierHeadGeo.dispose();

  const pilingGeo = new THREE.CylinderGeometry(0.14, 0.16, 1.35, 6);
  for (const px of [-1.05, 1.05]) {
    for (const pz of [-pierLength * 0.3, 0, pierLength * 0.35, pierLength * 0.62]) {
      composeBakeMatrix(scLocalMat, [px, 0.32, pz]);
      scWorldMat.multiplyMatrices(pierMat, scLocalMat);
      buckets.steelParts.push(bakeTransformedGeo(pilingGeo, scWorldMat, { keepUv: false }));
    }
  }
  pilingGeo.dispose();

  const buoyBaseGeo = new THREE.CylinderGeometry(1.15, 1.35, 0.45, 12);
  composeBakeMatrix(scLocalMat, [lakeX, 0.18, lakeZ]);
  buckets.paintedParts.push(
    bakeTransformedGeo(buoyBaseGeo, scLocalMat, { colorHex: 0xef4444, keepUv: false })
  );
  buoyBaseGeo.dispose();

  const buoyCollarGeo = new THREE.CylinderGeometry(0.65, 0.85, 0.55, 10);
  composeBakeMatrix(scLocalMat, [lakeX, 0.65, lakeZ]);
  buckets.paintedParts.push(
    bakeTransformedGeo(buoyCollarGeo, scLocalMat, { colorHex: 0xf8fafc, keepUv: false })
  );
  buoyCollarGeo.dispose();

  const buoyMastGeo = new THREE.CylinderGeometry(0.06, 0.08, 1.6, 6);
  composeBakeMatrix(scLocalMat, [lakeX, 1.4, lakeZ]);
  buckets.steelParts.push(bakeTransformedGeo(buoyMastGeo, scLocalMat, { keepUv: false }));
  buoyMastGeo.dispose();
}

function finalizeStaticSceneryBuckets(
  buckets: StaticSceneryBuckets,
  makeSignMaterial: (tex: THREE.CanvasTexture, roughness?: number) => THREE.MeshStandardMaterial,
  grandstandSeatMat: THREE.MeshStandardMaterial,
  concreteMat: THREE.MeshStandardMaterial,
  glassMat: THREE.MeshStandardMaterial,
  steelMat: THREE.MeshStandardMaterial,
  sceneryGroup: THREE.Group,
  hasFerrisSteel = false
): void {
  const scLocalMat = new THREE.Matrix4();
  const scWorldMat = new THREE.Matrix4();

  if (buckets.signs.length > 0) {
    const signAtlas = createBillboardAtlasTexture(buckets.signs);
    const unitSignGeo = new THREE.BoxGeometry(1, 1, 1);
    const signParts: THREE.BufferGeometry[] = [];
    buckets.signs.forEach((sign, idx) => {
      composeBakeMatrix(scLocalMat, [0, 0, 0], undefined, [sign.w, sign.h, sign.d]);
      scWorldMat.multiplyMatrices(sign.worldMatrix, scLocalMat);
      signParts.push(bakeTransformedGeo(unitSignGeo, scWorldMat, { uvRect: signAtlas.rects[idx] }));
    });
    unitSignGeo.dispose();
    const mergedSignsGeo = mergeStaticParts(signParts);
    if (mergedSignsGeo) {
      sceneryGroup.add(new THREE.Mesh(mergedSignsGeo, makeSignMaterial(signAtlas.tex, 0.38)));
    }
  }

  const mergedSeatGeo = mergeStaticParts(buckets.seatParts);
  if (mergedSeatGeo) {
    const seatMesh = new THREE.Mesh(mergedSeatGeo, grandstandSeatMat);
    seatMesh.castShadow = true;
    seatMesh.receiveShadow = true;
    sceneryGroup.add(seatMesh);
  } else {
    grandstandSeatMat.dispose();
  }

  const mergedConcreteGeo = mergeStaticParts(buckets.concreteParts);
  if (mergedConcreteGeo) {
    const staticConcreteMesh = new THREE.Mesh(mergedConcreteGeo, concreteMat);
    staticConcreteMesh.castShadow = true;
    staticConcreteMesh.receiveShadow = true;
    sceneryGroup.add(staticConcreteMesh);
  } else {
    concreteMat.dispose();
  }

  const mergedGlassGeo = mergeStaticParts(buckets.glassParts);
  if (mergedGlassGeo) {
    sceneryGroup.add(new THREE.Mesh(mergedGlassGeo, glassMat));
  } else {
    glassMat.dispose();
  }

  const mergedPaintedGeo = mergeStaticParts(buckets.paintedParts);
  if (mergedPaintedGeo) {
    const staticPaintedMesh = new THREE.Mesh(
      mergedPaintedGeo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.15 })
    );
    staticPaintedMesh.castShadow = true;
    staticPaintedMesh.receiveShadow = true;
    sceneryGroup.add(staticPaintedMesh);
  }

  const mergedSteelGeo = mergeStaticParts(buckets.steelParts);
  if (mergedSteelGeo) {
    sceneryGroup.add(new THREE.Mesh(mergedSteelGeo, steelMat));
  } else if (!hasFerrisSteel) {
    steelMat.dispose();
  }
}

/**
 * Builds the 3D Suzuka Circuit with InstancedMesh multi-tiered forest, secondary grandstands,
 * Suzuka Control Tower, trackside tire barriers, 360° mountain panorama, and volumetric clouds.
 */
export function buildSuzuka3DTrack(themeId?: SuzukaTrackThemeId): SuzukaTrackWorld {
  const theme = getTrackTheme(themeId);
  const signMaterials: THREE.MeshStandardMaterial[] = [];
  const makeSignMaterial = (tex: THREE.CanvasTexture, roughness = 0.35) => {
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      color: 0xffffff,
      roughness,
      emissive: 0xffffff,
      emissiveMap: tex,
      emissiveIntensity: theme.signEmissiveIntensity,
    });
    signMaterials.push(mat);
    return mat;
  };

  const root = new THREE.Group();
  root.name = 'Suzuka3DTrackRoot';
  const spatialCuller = new SpatialInstancedCuller();
  const wetPuddleUniforms = createWetPuddleUniforms();
  const volumetricFogUniforms = createVolumetricFogUniforms({
    fogColor: theme.fogHex,
    sunColor: theme.sunColorHex,
    density: theme.fogDensity,
    baseHeight: 0,
    heightFalloff: 0.016,
    scatterStrength: 0.45,
    maxFactor: 0.86,
  });

  const svgNS = 'http://www.w3.org/2000/svg';
  const path = document.createElementNS(svgNS, 'path');
  path.setAttribute('d', SUZUKA_PATH_D);
  const totalSvgLength = path.getTotalLength() || 4010.31;

  const N = 2000;
  const step = totalSvgLength / N;

  const CENTER_X = 265;
  const CENTER_Z = 522;
  const SCALE = 0.64;

  const samples: SuzukaTrackSample[] = [];
  const _up = new THREE.Vector3(0, 1, 0);

  let cumulativeMeters = 0;
  const rawPoints: THREE.Vector3[] = [];

  for (let i = 0; i < N; i++) {
    const dist = i * step;
    const pt = path.getPointAtLength(dist);
    const t = i / N;
    const elevation = getSmoothElevation(t);

    const x = (pt.x - CENTER_X) * SCALE;
    const z = (pt.y - CENTER_Z) * SCALE;
    rawPoints.push(new THREE.Vector3(x, elevation, z));
  }

  for (let i = 0; i < N; i++) {
    const t = i / N;
    const pPrev = rawPoints[(i - 1 + N) % N];
    const pCurr = rawPoints[i];
    const pNext = rawPoints[(i + 1) % N];

    const tangent = new THREE.Vector3().subVectors(pNext, pPrev).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, _up).normalize();
    const normal = new THREE.Vector3().crossVectors(right, tangent).normalize();

    const rotMat = new THREE.Matrix4();
    rotMat.makeBasis(right, normal, tangent.clone().negate());
    const quaternion = new THREE.Quaternion().setFromRotationMatrix(rotMat);

    const sector =
      SUZUKA_SECTORS.find((s) => t >= s.startFraction && t < s.endFraction) ||
      SUZUKA_SECTORS[0];

    if (i > 0) {
      cumulativeMeters += pCurr.distanceTo(rawPoints[i - 1]);
    }

    samples.push({
      index: i,
      t,
      distanceMeters: cumulativeMeters,
      position: pCurr,
      tangent,
      normal,
      right,
      quaternion,
      elevation: pCurr.y,
      sector,
    });
  }

  const totalLengthMeters = cumulativeMeters;

  // Curvature-driven corner speed limits & signed cornering direction
  const rawTurnAngles = new Float32Array(N);
  const rawSignedTurns = new Float32Array(N);
  const _tanDelta = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    const tPrev = samples[(i - 6 + N) % N].tangent;
    const tNext = samples[(i + 6) % N].tangent;
    rawTurnAngles[i] = tPrev.angleTo(tNext);
    _tanDelta.subVectors(tNext, tPrev);
    rawSignedTurns[i] = _tanDelta.dot(samples[i].right);
  }

  const smoothTurnAngles = new Float32Array(N);
  const smoothSignedCurvs = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    let sum = 0;
    for (let k = -5; k <= 5; k++) {
      sum += rawTurnAngles[(i + k + N) % N];
    }
    smoothTurnAngles[i] = sum / 11;

    let signedSum = 0;
    for (let k = -6; k <= 6; k++) {
      signedSum += rawSignedTurns[(i + k + N) % N];
    }
    const normSigned = (signedSum / 13) / 0.24;
    smoothSignedCurvs[i] = Math.max(-1.0, Math.min(1.0, normSigned));
  }
  cachedSignedCurvatures = smoothSignedCurvs;

  const cornerSpeedCaps = new Float32Array(N);
  const turnThreshold = 0.11;
  for (let i = 0; i < N; i++) {
    const angle = smoothTurnAngles[i];
    if (angle >= turnThreshold) {
      const severity = Math.min(1.0, (angle - turnThreshold) / 0.17);
      cornerSpeedCaps[i] = Math.round(138 - severity * 26);
    } else {
      cornerSpeedCaps[i] = 180;
    }
  }

  for (let i = 0; i < N; i++) {
    if (cornerSpeedCaps[i] === 180) {
      let prevRedDist = -1;
      let nextRedDist = -1;
      for (let d = 1; d <= 5; d++) {
        if (prevRedDist === -1 && cornerSpeedCaps[(i - d + N) % N] < 180) prevRedDist = d;
        if (nextRedDist === -1 && cornerSpeedCaps[(i + d) % N] < 180) nextRedDist = d;
      }
      if (prevRedDist !== -1 && nextRedDist !== -1 && prevRedDist + nextRedDist <= 9) {
        cornerSpeedCaps[i] = 136;
      }
    }
  }

  cachedCornerSpeedLimits = cornerSpeedCaps;

  // -------------------------------------------------------------------------
  // 2. Build 3D Asphalt Road Mesh (8.4m wide), Red Speed-Zones, FIA Kerbs,
  //    and Outer AstroTurf/Gravel Verge Ribbons
  // -------------------------------------------------------------------------
  const roadHalfWidth = 4.2;
  const kerbWidth = 1.25;
  const vergeWidth = 2.4;

  const roadVerts: number[] = [];
  const roadUvs: number[] = [];
  const roadIndices: number[] = [];
  const redRoadIndices: number[] = [];

  const vergeVerts: number[] = [];
  const vergeUvs: number[] = [];
  const vergeIndices: number[] = [];

  const _pL = new THREE.Vector3();
  const _pR = new THREE.Vector3();
  const _kOutL = new THREE.Vector3();
  const _kOutR = new THREE.Vector3();
  const _vOutL = new THREE.Vector3();
  const _vOutR = new THREE.Vector3();

  for (let i = 0; i < N; i++) {
    const s = samples[i];
    const currentMeters = s.distanceMeters;

    _pL.copy(s.position).addScaledVector(s.right, -roadHalfWidth);
    _pR.copy(s.position).addScaledVector(s.right, roadHalfWidth);

    roadVerts.push(_pL.x, _pL.y, _pL.z);
    roadVerts.push(_pR.x, _pR.y, _pR.z);

    const vRoad = currentMeters / 6.0;
    roadUvs.push(0, vRoad);
    roadUvs.push(1, vRoad);

    _kOutL.copy(_pL).addScaledVector(s.right, -kerbWidth);
    _kOutR.copy(_pR).addScaledVector(s.right, kerbWidth);

    // Grounded AstroTurf + Gravel Verge Ribbon outside Kerbs (only on ground-level sectors)
    const isGround = s.elevation < 0.05;
    const vy = isGround ? -0.02 : s.elevation - 0.12;
    _vOutL.copy(_kOutL).addScaledVector(s.right, -vergeWidth);
    _vOutR.copy(_kOutR).addScaledVector(s.right, vergeWidth);

    // 4 vertices per sample i for left + right verge strips
    vergeVerts.push(
      _kOutL.x, vy, _kOutL.z,
      _vOutL.x, vy, _vOutL.z,
      _kOutR.x, vy, _kOutR.z,
      _vOutR.x, vy, _vOutR.z
    );
    const vVerge = currentMeters / 4.0;
    vergeUvs.push(0, vVerge, 1, vVerge, 0, vVerge, 1, vVerge);

    const i0 = i * 2;
    const i1 = i0 + 1;
    const i2 = ((i + 1) % N) * 2;
    const i3 = i2 + 1;

    if (cornerSpeedCaps[i] < 180) {
      redRoadIndices.push(i0, i1, i2);
      redRoadIndices.push(i1, i3, i2);
    } else {
      roadIndices.push(i0, i1, i2);
      roadIndices.push(i1, i3, i2);
    }

    if (isGround && samples[(i + 1) % N].elevation < 0.05) {
      const vi = i * 4;
      const vn = ((i + 1) % N) * 4;
      // Left verge quad
      vergeIndices.push(vi + 1, vi + 0, vn + 0);
      vergeIndices.push(vi + 1, vn + 0, vn + 1);
      // Right verge quad
      vergeIndices.push(vi + 2, vi + 3, vn + 2);
      vergeIndices.push(vi + 3, vn + 3, vn + 2);
    }
  }

  const roadPosAttr = new THREE.Float32BufferAttribute(roadVerts, 3);
  const roadUvAttr = new THREE.Float32BufferAttribute(roadUvs, 2);

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', roadPosAttr);
  roadGeo.setAttribute('uv', roadUvAttr);
  roadGeo.setIndex(roadIndices);
  roadGeo.computeVertexNormals();

  const roadTex = createHighContrastAsphaltTexture(false, theme);
  const asphaltNormal = getAsphaltNormalMap();
  const asphaltRoughness = getAsphaltRoughnessMap();
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    normalMap: asphaltNormal,
    normalScale: new THREE.Vector2(0.26, 0.26),
    roughnessMap: asphaltRoughness,
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.35,
    side: THREE.FrontSide,
    emissive: theme.roadEmissiveHex,
    emissiveMap: roadTex,
    emissiveIntensity: theme.roadEmissiveIntensity,
  });
  patchWetPuddleMaterial(roadMat, wetPuddleUniforms, {
    puddleScale: 0.14,
    maxPuddleCoverage: 0.72,
    fresnelStrength: 0.55,
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  root.add(roadMesh);

  const redRoadGeo = new THREE.BufferGeometry();
  redRoadGeo.setAttribute('position', roadPosAttr);
  redRoadGeo.setAttribute('uv', roadUvAttr);
  redRoadGeo.setIndex(redRoadIndices);
  redRoadGeo.computeVertexNormals();

  const redRoadTex = createHighContrastAsphaltTexture(true, theme);
  const redRoadMat = new THREE.MeshStandardMaterial({
    map: redRoadTex,
    normalMap: asphaltNormal,
    normalScale: new THREE.Vector2(0.26, 0.26),
    roughnessMap: asphaltRoughness,
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.35,
    side: THREE.FrontSide,
    emissive: theme.redRoadEmissiveHex,
    emissiveMap: redRoadTex,
    emissiveIntensity: theme.redRoadEmissiveIntensity,
  });
  patchWetPuddleMaterial(redRoadMat, wetPuddleUniforms, {
    puddleScale: 0.14,
    maxPuddleCoverage: 0.72,
    fresnelStrength: 0.55,
  });
  const redRoadMesh = new THREE.Mesh(redRoadGeo, redRoadMat);
  redRoadMesh.receiveShadow = true;
  root.add(redRoadMesh);

  // Outer FIA AstroTurf + Gravel Verge Ribbon Mesh
  const vergeGeo = new THREE.BufferGeometry();
  vergeGeo.setAttribute('position', new THREE.Float32BufferAttribute(vergeVerts, 3));
  vergeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(vergeUvs, 2));
  vergeGeo.setIndex(vergeIndices);
  vergeGeo.computeVertexNormals();
  const vergeMat = new THREE.MeshStandardMaterial({
    map: createRunoffVergeTexture(theme),
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0.02,
    side: THREE.FrontSide,
  });
  const vergeMesh = new THREE.Mesh(vergeGeo, vergeMat);
  vergeMesh.receiveShadow = true;
  root.add(vergeMesh);

  // Checkered Start/Finish Line Decal Strip on Main Straight (t = 0)
  const startSample = samples[0];
  const checkeredPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(8.2, 2.4),
    new THREE.MeshStandardMaterial({
      map: createCheckeredStartLineTexture(),
      color: 0xffffff,
      roughness: 0.4,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  checkeredPlane.position.copy(startSample.position);
  checkeredPlane.position.y += 0.025;
  checkeredPlane.quaternion.copy(startSample.quaternion);
  checkeredPlane.rotateX(-Math.PI / 2);
  root.add(checkeredPlane);

  // Painted FIA Starting Grid Brackets on the Main Straight (8 grid slots -> 1 draw call)
  const gridBracketGeo = new THREE.PlaneGeometry(2.6, 0.35);
  const gridSideGeo = new THREE.PlaneGeometry(0.25, 1.8);
  const gridPaintMat = new THREE.MeshBasicMaterial({
    color: 0xf8fafc,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const gridParts: THREE.BufferGeometry[] = [];
  const rotXNegHalfPi = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  const gridQuat = new THREE.Quaternion();
  const gridMat4 = new THREE.Matrix4();
  const gridPosVec = new THREE.Vector3();

  for (let g = 0; g < 8; g++) {
    const sampleIdx = (N - 4 - g * 5) % N;
    const gs = samples[sampleIdx];
    const laneX = g % 2 === 0 ? -2.1 : 2.1;
    const boxPos = gs.position.clone().addScaledVector(gs.right, laneX);

    gridQuat.copy(gs.quaternion).multiply(rotXNegHalfPi);
    gridPosVec.copy(boxPos);
    gridPosVec.y += 0.022;
    composeBakeMatrix(gridMat4, gridPosVec, gridQuat);
    gridParts.push(bakeTransformedGeo(gridBracketGeo, gridMat4, { keepUv: false }));

    for (const sx of [-1.2, 1.2]) {
      gridPosVec.copy(boxPos).addScaledVector(gs.right, sx).addScaledVector(gs.tangent, -0.8);
      gridPosVec.y += 0.022;
      composeBakeMatrix(gridMat4, gridPosVec, gridQuat);
      gridParts.push(bakeTransformedGeo(gridSideGeo, gridMat4, { keepUv: false }));
    }
  }
  gridBracketGeo.dispose();
  gridSideGeo.dispose();

  const mergedGridGeo = mergeStaticParts(gridParts);
  if (mergedGridGeo) {
    root.add(new THREE.Mesh(mergedGridGeo, gridPaintMat));
  } else {
    gridPaintMat.dispose();
  }

  // -------------------------------------------------------------------------
  // 2B. High-Definition 3D Serrated FIA Kerb Segments (3 Spatial Sectors for Frustum Culling)
  // -------------------------------------------------------------------------
  function build3DSerratedKerbGeometry(
    sideSign: -1 | 1,
    sectorPredicate: (x: number) => boolean
  ): THREE.BufferGeometry | null {
    const pos: number[] = [];
    const col: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    let vCount = 0;

    const pushQuad = (
      a: THREE.Vector3,
      b: THREE.Vector3,
      c: THREE.Vector3,
      d: THREE.Vector3,
      r: number,
      g: number,
      bl: number,
      u0: number,
      u1: number
    ) => {
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z);
      for (let k = 0; k < 4; k++) {
        col.push(r, g, bl);
      }
      uvs.push(u0, 0, u1, 0, u1, 1, u0, 1);
      // Winding order flipped for left vs right side so normals always point outward/upward
      if (sideSign === 1) {
        indices.push(vCount, vCount + 1, vCount + 2, vCount, vCount + 2, vCount + 3);
      } else {
        indices.push(vCount, vCount + 2, vCount + 1, vCount, vCount + 3, vCount + 2);
      }
      vCount += 4;
    };

    const p0_in = new THREE.Vector3();
    const p0_lip = new THREE.Vector3();
    const p0_top = new THREE.Vector3();
    const p0_out = new THREE.Vector3();

    const p1_in = new THREE.Vector3();
    const p1_lip = new THREE.Vector3();
    const p1_top = new THREE.Vector3();
    const p1_out = new THREE.Vector3();

    const p1_lip_low = new THREE.Vector3();
    const p1_top_low = new THREE.Vector3();
    const cKerbPrimary = new THREE.Color(theme.kerbPrimaryHex);
    const cKerbSecondary = new THREE.Color(theme.kerbSecondaryHex);

    for (let i = 0; i < N; i++) {
      const s0 = samples[i];
      if (!sectorPredicate(s0.position.x)) continue;
      const s1 = samples[(i + 1) % N];

      const isPrimaryBlock = i % 2 === 0;
      const isCornerZone = cornerSpeedCaps[i] < 180;
      const kerbCol = isPrimaryBlock ? cKerbPrimary : cKerbSecondary;
      const shadeMul = isPrimaryBlock && !isCornerZone ? 0.93 : 1.0;
      const rCol = kerbCol.r * shadeMul;
      const gCol = kerbCol.g * shadeMul;
      const bCol = kerbCol.b * shadeMul;

      const lipH0 = isCornerZone ? 0.13 : 0.10;
      const lipH1 = isCornerZone ? 0.165 : 0.13;
      const topH0 = isCornerZone ? 0.18 : 0.14;
      const topH1 = isCornerZone ? 0.225 : 0.175;

      p0_in.copy(s0.position).addScaledVector(s0.right, sideSign * roadHalfWidth);
      p0_lip
        .copy(s0.position)
        .addScaledVector(s0.right, sideSign * (roadHalfWidth + 0.24))
        .addScaledVector(s0.normal, lipH0);
      p0_top
        .copy(s0.position)
        .addScaledVector(s0.right, sideSign * (roadHalfWidth + 1.15))
        .addScaledVector(s0.normal, topH0);
      p0_out
        .copy(s0.position)
        .addScaledVector(s0.right, sideSign * (roadHalfWidth + kerbWidth))
        .addScaledVector(s0.normal, -0.02);

      p1_in.copy(s1.position).addScaledVector(s1.right, sideSign * roadHalfWidth);
      p1_lip
        .copy(s1.position)
        .addScaledVector(s1.right, sideSign * (roadHalfWidth + 0.24))
        .addScaledVector(s1.normal, lipH1);
      p1_top
        .copy(s1.position)
        .addScaledVector(s1.right, sideSign * (roadHalfWidth + 1.15))
        .addScaledVector(s1.normal, topH1);
      p1_out
        .copy(s1.position)
        .addScaledVector(s1.right, sideSign * (roadHalfWidth + kerbWidth))
        .addScaledVector(s1.normal, -0.02);

      // 1) Inner 45° Bevel Lip
      pushQuad(p0_in, p0_lip, p1_lip, p1_in, rCol * 0.95, gCol * 0.95, bCol * 0.95, 0.0, 0.22);

      // 2) Crowned Sawtooth Rumble Top Deck
      pushQuad(p0_lip, p0_top, p1_top, p1_lip, rCol, gCol, bCol, 0.22, 0.88);

      // 3) Outer Vertical Curb Wall
      pushQuad(p0_top, p0_out, p1_out, p1_top, rCol * 0.78, gCol * 0.78, bCol * 0.78, 0.88, 1.0);

      // 4) Vertical Sawtooth Step Face at rear of block (outward +tangent winding for FrontSide)
      p1_lip_low
        .copy(s1.position)
        .addScaledVector(s1.right, sideSign * (roadHalfWidth + 0.24))
        .addScaledVector(s1.normal, lipH0);
      p1_top_low
        .copy(s1.position)
        .addScaledVector(s1.right, sideSign * (roadHalfWidth + 1.15))
        .addScaledVector(s1.normal, topH0);
      pushQuad(p1_top_low, p1_lip_low, p1_lip, p1_top, rCol * 0.72, gCol * 0.72, bCol * 0.72, 0.22, 0.88);
    }

    if (indices.length === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }

  const kerbTex = createFiaKerbTexture();
  const kerbMat = new THREE.MeshStandardMaterial({
    map: kerbTex,
    normalMap: getKerbNormalMap(),
    normalScale: new THREE.Vector2(0.55, 0.55),
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.06,
    side: THREE.FrontSide,
  });

  const kerbSectorPredicates: Array<(x: number) => boolean> = [
    (x) => x < -110,
    (x) => x >= -110 && x <= 110,
    (x) => x > 110,
  ];
  const kerbMeshes: THREE.Mesh[] = [];
  for (const pred of kerbSectorPredicates) {
    const leftKerbGeo = build3DSerratedKerbGeometry(-1, pred);
    const rightKerbGeo = build3DSerratedKerbGeometry(1, pred);
    const parts: THREE.BufferGeometry[] = [];
    if (leftKerbGeo) parts.push(leftKerbGeo);
    if (rightKerbGeo) parts.push(rightKerbGeo);
    if (parts.length === 0) continue;
    const sectorGeo = parts.length === 2 ? (mergeGeometries(parts, false) || parts[0]) : parts[0];
    for (const p of parts) {
      if (p !== sectorGeo) p.dispose();
    }
    sectorGeo.computeBoundingSphere();
    const sectorKerbMesh = new THREE.Mesh(sectorGeo, kerbMat);
    sectorKerbMesh.castShadow = false;
    sectorKerbMesh.receiveShadow = true;
    root.add(sectorKerbMesh);
    kerbMeshes.push(sectorKerbMesh);
  }
  const leftKerbMesh = kerbMeshes[0];
  const rightKerbMesh = kerbMeshes[kerbMeshes.length - 1] || kerbMeshes[0];

  // -------------------------------------------------------------------------
  // 3. Figure-8 Solid 3D Bridge Overpass & Viaduct Substructure
  // -------------------------------------------------------------------------
  const bridgeGroup = new THREE.Group();
  bridgeGroup.name = 'SuzukaOverpassBridge';

  const concreteMat = new THREE.MeshStandardMaterial({
    color: theme.concreteHex,
    roughness: 0.82,
    metalness: 0.1,
    side: THREE.FrontSide,
  });

  const steelMat = new THREE.MeshStandardMaterial({
    color: theme.steelHex,
    roughness: 0.42,
    metalness: 0.32,
  });

  const hazardTex = createHazardStripeTexture();
  const hazardMat = new THREE.MeshStandardMaterial({
    map: hazardTex,
    color: 0xffffff,
    roughness: 0.5,
  });

  let minDistSq = Infinity;
  let crossUnderIdx = Math.floor(0.38 * N);
  let crossOverIdx = Math.floor(0.78 * N);

  for (let i = Math.floor(0.33 * N); i < Math.floor(0.45 * N); i++) {
    for (let j = Math.floor(0.73 * N); j < Math.floor(0.85 * N); j++) {
      const dx = samples[i].position.x - samples[j].position.x;
      const dz = samples[i].position.z - samples[j].position.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < minDistSq) {
        minDistSq = d2;
        crossUnderIdx = i;
        crossOverIdx = j;
      }
    }
  }

  const bridgeDeckVerts: number[] = [];
  const bridgeDeckIndices: number[] = [];
  const bStart = Math.floor(0.672 * N);
  const bEnd = Math.floor(0.888 * N);
  const parapetInnerOffset = roadHalfWidth + kerbWidth;
  const parapetOuterOffset = parapetInnerOffset + 0.5;

  for (let j = bStart; j <= bEnd; j++) {
    const s = samples[((j % N) + N) % N];
    const pL_in = s.position.clone().addScaledVector(s.right, -parapetInnerOffset);
    const pR_in = s.position.clone().addScaledVector(s.right, parapetInnerOffset);
    const pL_out = s.position.clone().addScaledVector(s.right, -parapetOuterOffset);
    const pR_out = s.position.clone().addScaledVector(s.right, parapetOuterOffset);

    const underSlabY = Math.max(-0.08, s.position.y - 1.3);
    const uL = new THREE.Vector3(pL_out.x, underSlabY, pL_out.z);
    const uR = new THREE.Vector3(pR_out.x, underSlabY, pR_out.z);

    const tL_out = pL_out.clone().add(new THREE.Vector3(0, 1.1, 0));
    const tR_out = pR_out.clone().add(new THREE.Vector3(0, 1.1, 0));
    const tL_in = pL_in.clone().add(new THREE.Vector3(0, 1.1, 0));
    const tR_in = pR_in.clone().add(new THREE.Vector3(0, 1.1, 0));

    bridgeDeckVerts.push(
      uL.x, uL.y, uL.z,
      uR.x, uR.y, uR.z,
      pL_in.x, pL_in.y, pL_in.z,
      pR_in.x, pR_in.y, pR_in.z,
      tL_out.x, tL_out.y, tL_out.z,
      tR_out.x, tR_out.y, tR_out.z,
      tL_in.x, tL_in.y, tL_in.z,
      tR_in.x, tR_in.y, tR_in.z
    );

    if (j > bStart) {
      const stepIdx = j - bStart;
      const prev = (stepIdx - 1) * 8;
      const curr = stepIdx * 8;

      // All 7 bridge surfaces wound CCW outward for FrontSide culling
      // Underside slab (-Y)
      bridgeDeckIndices.push(prev + 1, prev + 0, curr + 0);
      bridgeDeckIndices.push(prev + 1, curr + 0, curr + 1);

      // Left outer parapet wall (-X)
      bridgeDeckIndices.push(prev + 0, curr + 4, curr + 0);
      bridgeDeckIndices.push(prev + 0, prev + 4, curr + 4);

      // Right outer parapet wall (+X)
      bridgeDeckIndices.push(curr + 1, prev + 5, prev + 1);
      bridgeDeckIndices.push(curr + 1, curr + 5, prev + 5);

      // Left parapet top (+Y) & inner wall (+X)
      bridgeDeckIndices.push(prev + 4, curr + 6, curr + 4);
      bridgeDeckIndices.push(prev + 4, prev + 6, curr + 6);
      bridgeDeckIndices.push(prev + 6, curr + 2, curr + 6);
      bridgeDeckIndices.push(prev + 6, prev + 2, curr + 2);

      // Right parapet top (+Y) & inner wall (-X)
      bridgeDeckIndices.push(curr + 5, prev + 7, prev + 5);
      bridgeDeckIndices.push(curr + 5, curr + 7, prev + 7);
      bridgeDeckIndices.push(curr + 7, prev + 3, prev + 7);
      bridgeDeckIndices.push(curr + 7, curr + 3, prev + 3);
    }
  }

  const bridgeDeckGeo = new THREE.BufferGeometry();
  bridgeDeckGeo.setAttribute('position', new THREE.Float32BufferAttribute(bridgeDeckVerts, 3));
  bridgeDeckGeo.setIndex(bridgeDeckIndices);
  bridgeDeckGeo.computeVertexNormals();
  const bridgeDeckNonIndexed = bridgeDeckGeo.toNonIndexed();
  bridgeDeckGeo.dispose();

  function getDistToLowerRoad2D(x: number, z: number): number {
    let minSq = Infinity;
    for (let i = crossUnderIdx - 45; i <= crossUnderIdx + 45; i++) {
      const sp = samples[((i % N) + N) % N].position;
      const dx = x - sp.x;
      const dz = z - sp.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < minSq) minSq = d2;
    }
    return Math.sqrt(minSq);
  }

  let jBefore = crossOverIdx - 10;
  for (let j = crossOverIdx - 1; j >= crossOverIdx - 28; j--) {
    const sU = samples[((j % N) + N) % N];
    const pL = sU.position.clone().addScaledVector(sU.right, -4.5);
    const pR = sU.position.clone().addScaledVector(sU.right, 4.5);
    if (getDistToLowerRoad2D(pL.x, pL.z) >= 7.4 && getDistToLowerRoad2D(pR.x, pR.z) >= 7.4) {
      jBefore = j;
      break;
    }
  }

  let jAfter = crossOverIdx + 10;
  for (let j = crossOverIdx + 1; j <= crossOverIdx + 28; j++) {
    const sU = samples[((j % N) + N) % N];
    const pL = sU.position.clone().addScaledVector(sU.right, -4.5);
    const pR = sU.position.clone().addScaledVector(sU.right, 4.5);
    if (getDistToLowerRoad2D(pL.x, pL.z) >= 7.4 && getDistToLowerRoad2D(pR.x, pR.z) >= 7.4) {
      jAfter = j;
      break;
    }
  }

  const bridgeConcreteParts: THREE.BufferGeometry[] = [bridgeDeckNonIndexed];
  const bridgeHazardParts: THREE.BufferGeometry[] = [];
  const bridgeMat4 = new THREE.Matrix4();

  const sharedCapBeamGeo = new THREE.BoxGeometry(11.4, 0.95, 2.2);
  for (const jBent of [jBefore, jAfter]) {
    const sU = samples[((jBent % N) + N) % N];
    const colH = Math.max(2.0, sU.position.y - 1.05);
    const pLPos = sU.position.clone().addScaledVector(sU.right, -4.5);
    const pRPos = sU.position.clone().addScaledVector(sU.right, 4.5);

    const mainPierGeo = new THREE.CylinderGeometry(1.05, 1.25, colH, 14);
    composeBakeMatrix(bridgeMat4, [pLPos.x, colH * 0.5, pLPos.z]);
    bridgeConcreteParts.push(bakeTransformedGeo(mainPierGeo, bridgeMat4, { keepUv: false }));
    composeBakeMatrix(bridgeMat4, [pRPos.x, colH * 0.5, pRPos.z]);
    bridgeConcreteParts.push(bakeTransformedGeo(mainPierGeo, bridgeMat4, { keepUv: false }));
    mainPierGeo.dispose();

    composeBakeMatrix(bridgeMat4, [sU.position.x, sU.position.y - 1.2, sU.position.z], sU.quaternion);
    bridgeConcreteParts.push(bakeTransformedGeo(sharedCapBeamGeo, bridgeMat4, { keepUv: false }));
  }
  sharedCapBeamGeo.dispose();

  const sOver = samples[crossOverIdx];
  const sharedHazPlateGeo = new THREE.BoxGeometry(0.25, 0.65, 11.2);
  for (const sideSign of [-1, 1]) {
    const hazPos = sOver.position.clone().addScaledVector(sOver.right, sideSign * 5.92);
    hazPos.y = sOver.position.y - 0.85;
    composeBakeMatrix(bridgeMat4, hazPos, sOver.quaternion);
    bridgeHazardParts.push(bakeTransformedGeo(sharedHazPlateGeo, bridgeMat4, { keepUv: true }));
  }
  sharedHazPlateGeo.dispose();

  const bridgeSteelParts: THREE.BufferGeometry[] = [];
  const sharedPierPlinthGeo = new THREE.BoxGeometry(2.6, 0.6, 2.6);
  for (const jBent of [jBefore, jAfter]) {
    const sU = samples[((jBent % N) + N) % N];
    const pLPos = sU.position.clone().addScaledVector(sU.right, -4.5);
    const pRPos = sU.position.clone().addScaledVector(sU.right, 4.5);
    composeBakeMatrix(bridgeMat4, [pLPos.x, 0.3, pLPos.z], sU.quaternion);
    bridgeConcreteParts.push(bakeTransformedGeo(sharedPierPlinthGeo, bridgeMat4, { keepUv: false }));
    composeBakeMatrix(bridgeMat4, [pRPos.x, 0.3, pRPos.z], sU.quaternion);
    bridgeConcreteParts.push(bakeTransformedGeo(sharedPierPlinthGeo, bridgeMat4, { keepUv: false }));
  }

  const sharedViaductCapGeo = new THREE.BoxGeometry(11.0, 0.8, 1.8);
  for (let j = bStart + 24; j <= bEnd - 24; j += 26) {
    if (j >= jBefore - 14 && j <= jAfter + 14) continue;
    const vSample = samples[((j % N) + N) % N];
    const vH = vSample.position.y - 1.15;
    if (vH < 1.2) continue;

    const pLPos = vSample.position.clone().addScaledVector(vSample.right, -4.5);
    const pRPos = vSample.position.clone().addScaledVector(vSample.right, 4.5);

    if (getDistToLowerRoad2D(pLPos.x, pLPos.z) < 9.0 || getDistToLowerRoad2D(pRPos.x, pRPos.z) < 9.0) {
      continue;
    }

    const vPierGeo = new THREE.CylinderGeometry(0.85, 1.05, vH, 12);
    composeBakeMatrix(bridgeMat4, [pLPos.x, vH * 0.5, pLPos.z]);
    bridgeConcreteParts.push(bakeTransformedGeo(vPierGeo, bridgeMat4, { keepUv: false }));
    composeBakeMatrix(bridgeMat4, [pRPos.x, vH * 0.5, pRPos.z]);
    bridgeConcreteParts.push(bakeTransformedGeo(vPierGeo, bridgeMat4, { keepUv: false }));
    vPierGeo.dispose();

    composeBakeMatrix(bridgeMat4, [pLPos.x, 0.28, pLPos.z], vSample.quaternion);
    bridgeConcreteParts.push(bakeTransformedGeo(sharedPierPlinthGeo, bridgeMat4, { keepUv: false }));
    composeBakeMatrix(bridgeMat4, [pRPos.x, 0.28, pRPos.z], vSample.quaternion);
    bridgeConcreteParts.push(bakeTransformedGeo(sharedPierPlinthGeo, bridgeMat4, { keepUv: false }));

    composeBakeMatrix(bridgeMat4, [vSample.position.x, vSample.position.y - 1.15, vSample.position.z], vSample.quaternion);
    bridgeConcreteParts.push(bakeTransformedGeo(sharedViaductCapGeo, bridgeMat4, { keepUv: false }));
  }
  sharedPierPlinthGeo.dispose();
  sharedViaductCapGeo.dispose();

  // Bridge parapet steel catch-fence stanchions & top rail along elevated viaduct
  const fencePostGeo = new THREE.BoxGeometry(0.14, 1.45, 0.14);
  const fenceRailGeo = new THREE.BoxGeometry(0.12, 0.10, 6.6);
  const parapetFenceOffset = parapetInnerOffset + 0.25;
  for (let j = bStart + 6; j <= bEnd - 6; j += 8) {
    const fs = samples[((j % N) + N) % N];
    if (fs.elevation < 1.2) continue;
    for (const sideSign of [-1, 1]) {
      const fPos = fs.position.clone().addScaledVector(fs.right, sideSign * parapetFenceOffset);
      composeBakeMatrix(bridgeMat4, [fPos.x, fs.position.y + 1.82, fPos.z], fs.quaternion);
      bridgeSteelParts.push(bakeTransformedGeo(fencePostGeo, bridgeMat4, { keepUv: false }));

      composeBakeMatrix(bridgeMat4, [fPos.x, fs.position.y + 2.52, fPos.z], fs.quaternion);
      bridgeSteelParts.push(bakeTransformedGeo(fenceRailGeo, bridgeMat4, { keepUv: false }));
    }
  }
  fencePostGeo.dispose();
  fenceRailGeo.dispose();

  const mergedBridgeHazardGeo = mergeStaticParts(bridgeHazardParts);
  if (mergedBridgeHazardGeo) {
    bridgeGroup.add(new THREE.Mesh(mergedBridgeHazardGeo, hazardMat));
  } else {
    hazardMat.dispose();
  }

  root.add(bridgeGroup);

  // -------------------------------------------------------------------------
  // 4. Start / Finish Gantry (Lattice Space-Frame Truss & Recessed FIA 5-Lamp Pod)
  // -------------------------------------------------------------------------
  const gantryGroup = new THREE.Group();
  gantryGroup.name = 'StartFinishGantry';

  const sceneryBuckets: StaticSceneryBuckets = {
    seatParts: [],
    concreteParts: bridgeConcreteParts,
    steelParts: bridgeSteelParts,
    glassParts: [],
    paintedParts: [],
    signs: [],
  };

  const { setStartLights } = appendStartFinishGantryParts(
    startSample,
    theme,
    sceneryBuckets,
    gantryGroup
  );
  root.add(gantryGroup);

  // -------------------------------------------------------------------------
  // 5. Rich Trackside World: 5 Grandstands, Pit Complex, Control Tower,
  //    Tire Barriers, Nobori Flags, Floodlights, Motopia Park, 360° Mountains,
  //    Volumetric Sky Clouds, and 600+ Multi-Tiered Instanced Trees
  // -------------------------------------------------------------------------
  const sceneryGroup = new THREE.Group();
  sceneryGroup.name = 'SuzukaSceneryGroup';

  function getMinDistanceToTrack2D(x: number, z: number): number {
    let minSq = Infinity;
    for (let i = 0; i < N; i += 2) {
      const sp = samples[i].position;
      const dx = x - sp.x;
      const dz = z - sp.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < minSq) minSq = dSq;
    }
    return Math.sqrt(minSq);
  }

  function isClearOfAllTrack(x: number, z: number, minClearanceMeters: number): boolean {
    const minSq = minClearanceMeters * minClearanceMeters;
    for (let i = 0; i < N; i += 2) {
      const sp = samples[i].position;
      const dx = x - sp.x;
      const dz = z - sp.z;
      if (dx * dx + dz * dz < minSq) return false;
    }
    return true;
  }

  const exclusionZones: { x: number; z: number; r: number }[] = [];

  const straightAnchor = samples[28];
  const probePlus = straightAnchor.position.clone().addScaledVector(straightAnchor.right, 45);
  const probeMinus = straightAnchor.position.clone().addScaledVector(straightAnchor.right, -45);
  const outfieldSign =
    getMinDistanceToTrack2D(probePlus.x, probePlus.z) > getMinDistanceToTrack2D(probeMinus.x, probeMinus.z) ? 1 : -1;
  const infieldSign = -outfieldSign;

  const grandstandSeatsTex = createGrandstandSeatsTexture();
  const grandstandSeatMat = new THREE.MeshStandardMaterial({
    map: grandstandSeatsTex,
    color: 0xffffff,
    roughness: 0.72,
  });
  const flagPalette = [0xef4444, 0xf59e0b, 0x3b82f6, 0x10b981, 0xec4899];
  const crowdSpritePlacements: CrowdSpritePlacement[] = [];
  const scLocalMat = new THREE.Matrix4();
  const scWorldMat = new THREE.Matrix4();

  // A & B. Main Grandstand + 4 Secondary Grandstands around the Circuit
  for (const st of SUZUKA_GRANDSTAND_PRESETS) {
    if (st.frac === null) {
      appendSpectatorGrandstandParts(
        straightAnchor,
        outfieldSign,
        st.offset,
        st.len,
        st.tiers,
        st.awning,
        st.title,
        st.sub,
        st.bg,
        flagPalette,
        sceneryBuckets,
        crowdSpritePlacements
      );

      for (let zOff = -38; zOff <= 38; zOff += 12) {
        const p = straightAnchor.position
          .clone()
          .addScaledVector(straightAnchor.right, outfieldSign * st.offset)
          .addScaledVector(straightAnchor.tangent, zOff);
        exclusionZones.push({ x: p.x, z: p.z, r: 22 });
      }
    } else {
      const sAnchor = samples[Math.floor(st.frac * N)];
      const pPlus = sAnchor.position.clone().addScaledVector(sAnchor.right, st.offset);
      const pMinus = sAnchor.position.clone().addScaledVector(sAnchor.right, -st.offset);
      const side = getMinDistanceToTrack2D(pPlus.x, pPlus.z) >= getMinDistanceToTrack2D(pMinus.x, pMinus.z) ? 1 : -1;
      const standPos = side === 1 ? pPlus : pMinus;

      if (isClearOfAllTrack(standPos.x, standPos.z, 17.5)) {
        appendSpectatorGrandstandParts(
          sAnchor,
          side,
          st.offset,
          st.len,
          st.tiers,
          st.awning,
          st.title,
          st.sub,
          st.bg,
          flagPalette,
          sceneryBuckets,
          crowdSpritePlacements
        );

        for (let zOff = -st.len * 0.5; zOff <= st.len * 0.5; zOff += 12) {
          const ep = standPos.clone().addScaledVector(sAnchor.tangent, zOff);
          exclusionZones.push({ x: ep.x, z: ep.z, r: 20 });
        }
      }
    }
  }

  // B2. Single-Draw-Call Camera-Facing 2D Billboard Sprites for Cheering Students
  const crowdResult = createCheeringCrowdBillboardMesh(
    crowdSpritePlacements,
    theme.crowdBrightness
  );
  const crowdUniforms = crowdResult?.crowdUniforms ?? {
    uAtlasTex: { value: createCheeringCrowdAtlasTexture() },
    uTime: { value: 0.0 },
    uCrowdBrightness: { value: theme.crowdBrightness },
  };
  if (crowdResult) {
    spatialCuller.register(crowdResult.crowdInstanced, { extraAttrs: [crowdResult.crowdMetaAttr] });
    sceneryGroup.add(crowdResult.crowdInstanced);
  }

  // C. F1 Pit Building, 7 Team Garages, VIP Terrace, Pit-Wall Pods & 4-Tier Suzuka Control Tower
  const glassMat = new THREE.MeshStandardMaterial({
    color: theme.glassHex,
    roughness: 0.1,
    metalness: 0.85,
    emissive: theme.glassHex,
    emissiveIntensity: theme.glassEmissiveIntensity,
  });
  const { towerWinMat } = appendPitAndControlTowerParts(
    straightAnchor,
    infieldSign,
    19.5,
    theme,
    sceneryBuckets,
    sceneryGroup
  );

  for (let zOff = -28; zOff <= 40; zOff += 12) {
    const p = straightAnchor.position
      .clone()
      .addScaledVector(straightAnchor.right, infieldSign * 19.5)
      .addScaledVector(straightAnchor.tangent, zOff);
    exclusionZones.push({ x: p.x, z: p.z, r: 19 });
  }

  // D. Diegetic ESL Sector Checkpoint Archways (Lattice Pillars, Gusset Braces & Beacon Caps)
  for (const cp of SUZUKA_ESL_CHECKPOINTS) {
    appendEslCheckpointArchParts(samples[Math.floor(cp.frac * N)], cp, sceneryBuckets);
  }

  // E. Corner Brake Distance Marker Boards (150m, 100m, 50m -> batched to 1 draw call via 3-cell atlas!)
  const brakeCorners = [0.065, 0.335, 0.475, 0.595, 0.935];
  const markerBoardGeo = new THREE.BoxGeometry(1.6, 1.1, 0.16);
  const markerPostGeo = new THREE.CylinderGeometry(0.08, 0.08, 1.2, 6);
  const markerLabels = ['50m', '100m', '150m'];
  const brakeAtlas = createBrakeMarkerAtlasTexture(markerLabels);
  const brakeBoardParts: THREE.BufferGeometry[] = [];
  const markerMatrix = new THREE.Matrix4();

  for (const cFrac of brakeCorners) {
    for (let m = 0; m < 3; m++) {
      const mIdx = (Math.floor(cFrac * N) - (m + 1) * 14 + N) % N;
      const ms = samples[mIdx];
      if (ms.elevation > 0.2) continue;
      const mPos = ms.position.clone().addScaledVector(ms.right, outfieldSign * 7.4);
      if (!isClearOfAllTrack(mPos.x, mPos.z, 6.2)) continue;

      composeBakeMatrix(markerMatrix, [mPos.x, 0, mPos.z], ms.quaternion);

      composeBakeMatrix(scLocalMat, [0, 1.25, 0]);
      scWorldMat.multiplyMatrices(markerMatrix, scLocalMat);
      brakeBoardParts.push(bakeTransformedGeo(markerBoardGeo, scWorldMat, { uvRect: brakeAtlas.rects[m] }));

      composeBakeMatrix(scLocalMat, [0, 0.6, 0]);
      scWorldMat.multiplyMatrices(markerMatrix, scLocalMat);
      sceneryBuckets.steelParts.push(bakeTransformedGeo(markerPostGeo, scWorldMat, { keepUv: false }));
    }
  }
  markerBoardGeo.dispose();
  markerPostGeo.dispose();

  const mergedBrakeBoardsGeo = mergeStaticParts(brakeBoardParts);
  if (mergedBrakeBoardsGeo) {
    sceneryGroup.add(new THREE.Mesh(mergedBrakeBoardsGeo, makeSignMaterial(brakeAtlas.tex, 0.4)));
  }

  // F. Iconic Suzuka Ferris Wheel (観覧車) & Motopia Amusement Park Plaza outside Casio Chicane
  const sChicane = samples[Math.floor(0.95 * N)];
  const fwPos = sChicane.position.clone().addScaledVector(sChicane.right, outfieldSign * 56.0);
  exclusionZones.push({ x: fwPos.x, z: fwPos.z, r: 32 });
  const {
    ferrisWheelRotating,
    ferrisRimMat,
    ferrisGondolaMat,
    hasFerrisSteel,
  } = appendMotopiaFerrisWheelPlaza(fwPos, theme, sceneryBuckets, steelMat, sceneryGroup);

  // G. 360° Panoramic Suzuka Mountain Range, Mt. Fuji / Grand Red-Rock Citadel Mesa & Volumetric 3D Sky Clouds
  const mountainHorizonGroup = new THREE.Group();
  mountainHorizonGroup.name = 'Suzuka360MountainPanorama';
  const isDesertHorizon = theme.id === 'DESERT';

  // Centerpiece landmark: Mt. Fuji (Temperate/Snow) OR Grand Monument Valley Citadel Mesa (Desert)
  const fujiBaseGeo = isDesertHorizon
    ? new THREE.CylinderGeometry(235, 430, 145, 16, 1, false)
    : new THREE.ConeGeometry(420, 215, 32, 1, true);
  const fujiCapGeo = isDesertHorizon
    ? new THREE.CylinderGeometry(155, 205, 62, 14, 1, false)
    : new THREE.ConeGeometry(168, 86, 32);
  const mergedFujiGeo = mergeStaticParts([
    bakeTransformedGeo(fujiBaseGeo, composeBakeMatrix(scLocalMat, [0, isDesertHorizon ? 72 : 107, 0]), {
      colorHex: theme.fujiBaseHex,
      keepUv: false,
    }),
    bakeTransformedGeo(fujiCapGeo, composeBakeMatrix(scLocalMat, [0, isDesertHorizon ? 174 : 171, 0]), {
      colorHex: theme.fujiCapHex,
      keepUv: false,
    }),
  ]);
  fujiBaseGeo.dispose();
  fujiCapGeo.dispose();
  let fujiMat: THREE.MeshStandardMaterial | null = null;
  if (mergedFujiGeo) {
    fujiMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.82,
      metalness: 0.05,
    });
    const fujiMesh = new THREE.Mesh(mergedFujiGeo, fujiMat);
    fujiMesh.position.set(-120, -2.0, -920);
    mountainHorizonGroup.add(fujiMesh);
  }

  // 28 Overlapping Suzuka Foothills / Monument Valley Flat-Topped Mesas encircling the 360° horizon (1 InstancedMesh draw call!)
  const mtnPeakGeo = isDesertHorizon
    ? new THREE.CylinderGeometry(0.46, 1.0, 1.0, 12, 4, false)
    : new THREE.ConeGeometry(1, 1, 16, 4);
  mtnPeakGeo.translate(0, 0.5, 0);
  const mtnPosAttr = mtnPeakGeo.getAttribute('position');
  const mtnColArray = new Float32Array(mtnPosAttr.count * 3);
  const cValleyMist = new THREE.Color(theme.mountainValleyHex);
  const cForestMid = new THREE.Color(theme.mountainMidHex);
  const cAlpineCrest = new THREE.Color(theme.mountainCrestHex);
  const cTemp = new THREE.Color();
  for (let i = 0; i < mtnPosAttr.count; i++) {
    const vy = Math.max(0, Math.min(1, mtnPosAttr.getY(i)));
    if (vy < 0.68) {
      cTemp.copy(cValleyMist).lerp(cForestMid, vy / 0.68);
    } else {
      cTemp.copy(cForestMid).lerp(cAlpineCrest, (vy - 0.68) / 0.32);
    }
    mtnColArray[i * 3 + 0] = cTemp.r;
    mtnColArray[i * 3 + 1] = cTemp.g;
    mtnColArray[i * 3 + 2] = cTemp.b;
  }
  mtnPeakGeo.setAttribute('color', new THREE.BufferAttribute(mtnColArray, 3));

  const mtnColors = theme.mountainColors;
  const mtnSharedMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
  });
  const mtnCount = 28;
  const mtnInstanced = new THREE.InstancedMesh(mtnPeakGeo, mtnSharedMat, mtnCount);
  const mtnDummy = new THREE.Object3D();
  const mtnTint = new THREE.Color();
  for (let m = 0; m < mtnCount; m++) {
    const angle = (m / mtnCount) * Math.PI * 2;
    const dist = 740 + ((m * 137) % 240);
    const mx = Math.cos(angle) * dist;
    const mz = Math.sin(angle) * dist - 80;
    const radiusW = 140 + ((m * 73) % 130);
    const heightY = isDesertHorizon ? 58 + ((m * 97) % 68) : 65 + ((m * 97) % 85);

    mtnDummy.position.set(mx, -2, mz);
    mtnDummy.rotation.set(0, m * 0.7, 0);
    mtnDummy.scale.set(radiusW, heightY, radiusW * 0.9);
    mtnDummy.updateMatrix();
    mtnInstanced.setMatrixAt(m, mtnDummy.matrix);
    mtnTint.setHex(mtnColors[m % mtnColors.length]);
    mtnInstanced.setColorAt(m, mtnTint);
  }
  mtnInstanced.instanceMatrix.needsUpdate = true;
  if (mtnInstanced.instanceColor) mtnInstanced.instanceColor.needsUpdate = true;
  mtnInstanced.computeBoundingSphere();
  spatialCuller.register(mtnInstanced);
  mountainHorizonGroup.add(mtnInstanced);
  sceneryGroup.add(mountainHorizonGroup);

  // Volumetric 3D Fluffy Sky Clouds (InstancedMesh — 34 clouds in 1 draw call!)
  const cloudPuff1 = new THREE.DodecahedronGeometry(12, 1);
  const cloudPuff2 = new THREE.DodecahedronGeometry(9.5, 1);
  cloudPuff2.translate(10.5, -1.5, 2.0);
  const cloudPuff3 = new THREE.DodecahedronGeometry(8.8, 1);
  cloudPuff3.translate(-10.0, -2.0, -1.5);
  const cloudPuff4 = new THREE.DodecahedronGeometry(7.5, 1);
  cloudPuff4.translate(3.0, 5.2, -2.0);
  const mergedCloudGeo = mergeSimpleGeometries([cloudPuff1, cloudPuff2, cloudPuff3, cloudPuff4]);
  const cloudMat = new THREE.MeshStandardMaterial({
    color: theme.cloudMeshHex,
    roughness: 0.9,
    metalness: 0.0,
    emissive: theme.cloudMeshHex,
    emissiveIntensity: theme.cloudEmissiveIntensity,
  });
  const cloudCount = 34;
  const cloudInstanced = new THREE.InstancedMesh(mergedCloudGeo, cloudMat, cloudCount);
  const cloudDummy = new THREE.Object3D();
  for (let c = 0; c < cloudCount; c++) {
    const cAngle = (c / cloudCount) * Math.PI * 2 + (c % 3) * 0.18;
    const cDist = 240 + ((c * 173) % 520);
    const cx = Math.cos(cAngle) * cDist;
    const cz = Math.sin(cAngle) * cDist - 60;
    const cy = 88 + ((c * 43) % 68);
    const cScale = 0.85 + ((c * 29) % 100) / 100;

    cloudDummy.position.set(cx, cy, cz);
    cloudDummy.rotation.set(0, cAngle + Math.PI / 2, 0);
    cloudDummy.scale.set(cScale * 1.35, cScale * 0.72, cScale);
    cloudDummy.updateMatrix();
    cloudInstanced.setMatrixAt(c, cloudDummy.matrix);
  }
  cloudInstanced.instanceMatrix.needsUpdate = true;
  cloudInstanced.computeBoundingSphere();
  spatialCuller.register(cloudInstanced, { isRotating: true });
  sceneryGroup.add(cloudInstanced);

  // 5 Animated Multi-Part Hot Air Balloons over the circuit (1 InstancedMesh draw call!)
  const balloonStates: { x: number; baseY: number; z: number; phase: number; rotY: number }[] = [];
  const balloonSpecs = [
    { x: -75, y: 52, z: 45, color1: 0xef4444, phase: 0.0 },
    { x: 115, y: 58, z: -95, color1: 0x06b6d4, phase: 1.6 },
    { x: -165, y: 56, z: -185, color1: 0xec4899, phase: 3.1 },
    { x: 85, y: 50, z: 125, color1: 0x10b981, phase: 4.5 },
    { x: -35, y: 62, z: -260, color1: 0xf97316, phase: 5.4 },
  ];
  const balloonEnvGeo = new THREE.SphereGeometry(7.8, 16, 14);
  const balloonSkirtGeo = new THREE.CylinderGeometry(4.4, 2.1, 4.0, 12);
  const balloonBasketGeo = new THREE.BoxGeometry(2.5, 2.1, 2.5);
  const balloonVertexMat = createVertexEmissiveMaterial(theme.balloonEmissiveIntensity, 0.5, 0.08);

  const balloonTemplateParts: THREE.BufferGeometry[] = [];
  composeBakeMatrix(scLocalMat, [0, 6.0, 0], undefined, [1, 1.18, 1]);
  balloonTemplateParts.push(bakeTransformedGeo(balloonEnvGeo, scLocalMat, { colorHex: 0xffffff, keepUv: false }));
  composeBakeMatrix(scLocalMat, [0, 0.2, 0]);
  balloonTemplateParts.push(bakeTransformedGeo(balloonSkirtGeo, scLocalMat, { colorHex: 0xd8c8b4, keepUv: false }));
  composeBakeMatrix(scLocalMat, [0, -3.8, 0]);
  balloonTemplateParts.push(bakeTransformedGeo(balloonBasketGeo, scLocalMat, { colorHex: 0x4a2e16, keepUv: false }));
  balloonEnvGeo.dispose();
  balloonSkirtGeo.dispose();
  balloonBasketGeo.dispose();

  const _balloonPos = new THREE.Vector3();
  const _balloonQuat = new THREE.Quaternion();
  const _balloonScale = new THREE.Vector3(1, 1, 1);
  const _balloonMat4 = new THREE.Matrix4();
  const _balloonAxisY = new THREE.Vector3(0, 1, 0);
  const _balloonColor = new THREE.Color();

  let balloonInstanced: THREE.InstancedMesh | null = null;
  const mergedBalloonTemplateGeo = mergeStaticParts(balloonTemplateParts);
  if (mergedBalloonTemplateGeo) {
    balloonInstanced = new THREE.InstancedMesh(mergedBalloonTemplateGeo, balloonVertexMat, balloonSpecs.length);
    balloonSpecs.forEach((bs, idx) => {
      _balloonPos.set(bs.x, bs.y, bs.z);
      _balloonQuat.identity();
      _balloonMat4.compose(_balloonPos, _balloonQuat, _balloonScale);
      balloonInstanced!.setMatrixAt(idx, _balloonMat4);
      balloonInstanced!.setColorAt(idx, _balloonColor.setHex(bs.color1));
      balloonStates.push({ x: bs.x, baseY: bs.y, z: bs.z, phase: bs.phase, rotY: 0 });
    });
    balloonInstanced.instanceMatrix.needsUpdate = true;
    if (balloonInstanced.instanceColor) balloonInstanced.instanceColor.needsUpdate = true;
    balloonInstanced.computeBoundingSphere();
    if (balloonInstanced.boundingSphere) {
      balloonInstanced.boundingSphere.radius += 4.0;
    }
    sceneryGroup.add(balloonInstanced);
  } else {
    balloonVertexMat.dispose();
  }

  // H. Grounded Trackside Sponsor & Vocabulary Billboards (queued into unified billboard atlas)
  const billboardData = [
    { frac: 0.04, title: 'WELCOME TO SUZUKA!', sub: 'SPEAK ENGLISH & RACE FAST!', bg: '#0f172a', text: '#38bdf8' },
    { frac: 0.12, title: 'APPLE · りんご', sub: 'I LIKE SWEET RED APPLES!', bg: '#dc2626', text: '#ffffff' },
    { frac: 0.23, title: 'BASEBALL · 野球', sub: 'LET’S PLAY BASEBALL!', bg: '#1d4ed8', text: '#ffffff' },
    { frac: 0.33, title: 'SUZUKA CIRCUIT', sub: 'MIE PREFECTURE JAPAN', bg: '#0284c7', text: '#ffffff' },
    { frac: 0.43, title: 'LIBRARY · 図書館', sub: 'WHERE IS THE LIBRARY?', bg: '#047857', text: '#ffffff' },
    { frac: 0.52, title: 'RABBIT · うさぎ', sub: 'THE RABBIT HOPS FAST!', bg: '#7c3aed', text: '#ffffff' },
    { frac: 0.62, title: 'CHAMPION · 優勝', sub: 'ENGLISH GRAND PRIX 2026', bg: '#f59e0b', text: '#0f172a' },
    { frac: 0.74, title: 'BREAKFAST · 朝食', sub: 'I EAT BREAKFAST AT SEVEN!', bg: '#be123c', text: '#ffffff' },
    { frac: 0.90, title: 'SUNDAY · 日曜日', sub: 'SEE YOU ON SUNDAY!', bg: '#4338ca', text: '#ffffff' },
  ];

  const sharedBbLegGeo = new THREE.BoxGeometry(0.3, 1.4, 0.3);
  const bbMatrix = new THREE.Matrix4();

  for (const b of billboardData) {
    const s = samples[Math.floor(b.frac * N)];
    const dist = 15.5;
    const pPlus = s.position.clone().addScaledVector(s.right, dist);
    const pMinus = s.position.clone().addScaledVector(s.right, -dist);
    const side = getMinDistanceToTrack2D(pPlus.x, pPlus.z) >= getMinDistanceToTrack2D(pMinus.x, pMinus.z) ? 1 : -1;
    const bPos = side === 1 ? pPlus : pMinus;

    const end1 = bPos.clone().addScaledVector(s.right, -5.0);
    const end2 = bPos.clone().addScaledVector(s.right, 5.0);
    if (!isClearOfAllTrack(end1.x, end1.z, 9.5) || !isClearOfAllTrack(end2.x, end2.z, 9.5)) continue;

    composeBakeMatrix(bbMatrix, [bPos.x, 2.8, bPos.z], s.quaternion);
    sceneryBuckets.signs.push({
      w: 10.0,
      h: 3.0,
      d: 0.35,
      worldMatrix: bbMatrix.clone(),
      title: b.title,
      sub: b.sub,
      bg: b.bg,
      textCol: b.text,
    });

    for (const lx of [-3.6, 3.6]) {
      composeBakeMatrix(scLocalMat, [lx, -2.1, 0]);
      scWorldMat.multiplyMatrices(bbMatrix, scLocalMat);
      sceneryBuckets.steelParts.push(bakeTransformedGeo(sharedBbLegGeo, scWorldMat, { keepUv: false }));
    }

    exclusionZones.push({ x: bPos.x, z: bPos.z, r: 9.5 });
  }
  sharedBbLegGeo.dispose();

  // (Static scenery buckets are merged right after Section K so all landmarks including the lake pier & buoy share 6 draw calls.)

  // I. Batched InstancedMesh Trackside Details:
  //    1) Blue & White FIA Tire Barrier Stacks on Curve Run-offs
  //    2) Japanese Nobori Racing Banner Flags along the Circuit (poles baked into static steel)
  //    3) Tall Stadium Floodlight Towers (poles baked into static steel)
  const dummyObj = new THREE.Object3D();

  // 1) FIA Tire Barrier Stacks (2 stacked torus/cylinders per instance)
  const tireStackLower = new THREE.CylinderGeometry(0.68, 0.68, 0.45, 12);
  tireStackLower.translate(0, 0.23, 0);
  const tireStackUpper = new THREE.CylinderGeometry(0.68, 0.68, 0.45, 12);
  tireStackUpper.translate(0, 0.70, 0);
  const mergedTireStackGeo = mergeSimpleGeometries([tireStackLower, tireStackUpper]);
  const tireWallMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 });

  const tirePlacements: { x: number; z: number; color: THREE.Color }[] = [];
  for (let i = 0; i < N; i += 6) {
    if (cornerSpeedCaps[i] < 175 && samples[i].elevation < 0.05) {
      const s = samples[i];
      const tPos = s.position.clone().addScaledVector(s.right, outfieldSign * 7.8);
      if (isClearOfAllTrack(tPos.x, tPos.z, 6.8)) {
        const isBlue = (i / 6) % 2 === 0;
        tirePlacements.push({
          x: tPos.x,
          z: tPos.z,
          color: new THREE.Color(isBlue ? 0x1d4ed8 : 0xf8fafc),
        });
      }
    }
  }

  if (tirePlacements.length > 0) {
    const tireInstanced = new THREE.InstancedMesh(mergedTireStackGeo, tireWallMat, tirePlacements.length);
    tirePlacements.forEach((tp, idx) => {
      dummyObj.position.set(tp.x, 0, tp.z);
      dummyObj.rotation.set(0, 0, 0);
      dummyObj.scale.setScalar(1);
      dummyObj.updateMatrix();
      tireInstanced.setMatrixAt(idx, dummyObj.matrix);
      tireInstanced.setColorAt(idx, tp.color);
    });
    tireInstanced.instanceMatrix.needsUpdate = true;
    if (tireInstanced.instanceColor) tireInstanced.instanceColor.needsUpdate = true;
    tireInstanced.computeBoundingSphere();
    spatialCuller.register(tireInstanced, { isSmallDetail: true });
    sceneryGroup.add(tireInstanced);
  } else {
    mergedTireStackGeo.dispose();
    tireWallMat.dispose();
  }

  // 2) Japanese Nobori Festival Racing Flags along the Track Perimeter (with GPU wind wave shader)
  const flagBannerGeo = new THREE.BoxGeometry(0.85, 3.2, 0.08, 5, 6, 1);
  flagBannerGeo.translate(0.45, 2.5, 0);
  const flagPoleInstGeo = new THREE.CylinderGeometry(0.06, 0.07, 4.2, 6);
  flagPoleInstGeo.translate(0, 2.1, 0);
  const flagWindUniforms = { uFlagTime: { value: 0 } };
  const flagMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 });
  flagMat.customProgramCacheKey = () => 'suzuka-nobori-flag-phase-v1';
  flagMat.onBeforeCompile = (shader) => {
    shader.uniforms.uFlagTime = flagWindUniforms.uFlagTime;
    shader.vertexShader =
      `uniform float uFlagTime;\nattribute float aFlagPhase;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float flagFlutter = clamp((position.x - 0.05) / 0.82, 0.0, 1.0);
        transformed.z += sin(uFlagTime * 5.8 - position.x * 7.2 + position.y * 1.8 + aFlagPhase) * 0.14 * flagFlutter;`
      );
  };

  const noboriPlacements: { x: number; z: number; rotY: number; color: THREE.Color }[] = [];
  const noboriColors = [0xef4444, 0xf59e0b, 0x06b6d4, 0x10b981, 0xec4899, 0x3b82f6];
  for (let i = 0; i < N; i += 16) {
    const s = samples[i];
    if (s.elevation > 0.1) continue;
    for (const side of [-1, 1]) {
      const fPos = s.position.clone().addScaledVector(s.right, side * 9.6);
      if (!isClearOfAllTrack(fPos.x, fPos.z, 8.6)) continue;
      noboriPlacements.push({
        x: fPos.x,
        z: fPos.z,
        rotY: Math.atan2(s.tangent.x, s.tangent.z),
        color: new THREE.Color(noboriColors[(i + (side > 0 ? 1 : 0)) % noboriColors.length]),
      });
    }
  }

  if (noboriPlacements.length > 0) {
    const flagPhaseArray = new Float32Array(noboriPlacements.length);
    for (let idx = 0; idx < noboriPlacements.length; idx++) {
      flagPhaseArray[idx] = idx * 1.37;
    }
    const flagPhaseAttr = new THREE.InstancedBufferAttribute(flagPhaseArray, 1);
    flagBannerGeo.setAttribute('aFlagPhase', flagPhaseAttr);

    const clothInst = new THREE.InstancedMesh(flagBannerGeo, flagMat, noboriPlacements.length);
    noboriPlacements.forEach((np, idx) => {
      dummyObj.position.set(np.x, 0, np.z);
      dummyObj.rotation.set(0, np.rotY, 0);
      dummyObj.scale.setScalar(1);
      dummyObj.updateMatrix();
      sceneryBuckets.steelParts.push(bakeTransformedGeo(flagPoleInstGeo, dummyObj.matrix, { keepUv: false }));
      clothInst.setMatrixAt(idx, dummyObj.matrix);
      clothInst.setColorAt(idx, np.color);
    });
    clothInst.instanceMatrix.needsUpdate = true;
    if (clothInst.instanceColor) clothInst.instanceColor.needsUpdate = true;
    clothInst.computeBoundingSphere();
    spatialCuller.register(clothInst, {
      isSmallDetail: true,
      extraAttrs: [flagPhaseAttr],
    });
    sceneryGroup.add(clothInst);
  } else {
    flagBannerGeo.dispose();
    flagMat.dispose();
  }
  flagPoleInstGeo.dispose();

  // 3) Tall Stadium Floodlight Towers + Volumetric Night Light Cones (InstancedMesh)
  const floodPoleGeo = new THREE.CylinderGeometry(0.24, 0.42, 18.0, 8);
  floodPoleGeo.translate(0, 9.0, 0);
  const floodHeadGeo = new THREE.BoxGeometry(4.4, 1.6, 1.0);
  floodHeadGeo.translate(0, 18.2, 0.45);
  const floodGlowMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    emissive: theme.floodGlowHex,
    emissiveIntensity: 0,
    roughness: 0.25,
  });

  // Volumetric light cone angled from the 18.2m lamp head toward the track (1 draw call for all towers)
  const floodConeGeo = new THREE.ConeGeometry(9.2, 18.4, 16, 1, true);
  floodConeGeo.translate(0, -9.2, 0);
  floodConeGeo.rotateX(-0.32);
  floodConeGeo.translate(0, 18.1, 0.6);
  const fcPos = floodConeGeo.getAttribute('position');
  const fcColors = new Float32Array(fcPos.count * 3);
  for (let i = 0; i < fcPos.count; i++) {
    const vy = fcPos.getY(i);
    // Softly fade additive brightness to 0.0 near the ground so there is no hard clipping edge
    const intensity = Math.pow(Math.max(0, Math.min(1, (vy - 0.5) / 17.6)), 1.35);
    fcColors[i * 3 + 0] = intensity;
    fcColors[i * 3 + 1] = intensity;
    fcColors[i * 3 + 2] = intensity;
  }
  floodConeGeo.setAttribute('color', new THREE.BufferAttribute(fcColors, 3));
  const floodConeMat = new THREE.MeshBasicMaterial({
    color: theme.floodGlowHex,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  let floodConeInst: THREE.InstancedMesh | null = null;

  const floodPlacements: { x: number; z: number; rotY: number }[] = [];
  const candidateOffsets = [14.2, 16.8];
  let stationIdx = 0;
  for (let i = 25; i < N && floodPlacements.length < 32; i += 52) {
    const s = samples[i];
    if (s.elevation > 0.5) continue;
    const preferredSide = (stationIdx % 2 === 0 ? 1 : -1) * outfieldSign;
    stationIdx++;
    const sideOrder = [preferredSide, -preferredSide];
    let placedAtStation = false;
    for (const sideSign of sideOrder) {
      if (placedAtStation) break;
      for (const latDist of candidateOffsets) {
        const fPos = s.position.clone().addScaledVector(s.right, sideSign * latDist);
        if (!isClearOfAllTrack(fPos.x, fPos.z, 12.0)) continue;
        let nearObstacle = false;
        for (const ez of exclusionZones) {
          const dx = fPos.x - ez.x;
          const dz = fPos.z - ez.z;
          if (dx * dx + dz * dz < (ez.r + 3.5) * (ez.r + 3.5)) {
            nearObstacle = true;
            break;
          }
        }
        if (nearObstacle) continue;
        floodPlacements.push({
          x: fPos.x,
          z: fPos.z,
          rotY: Math.atan2(-s.right.x * sideSign, -s.right.z * sideSign),
        });
        exclusionZones.push({ x: fPos.x, z: fPos.z, r: 3.6 });
        placedAtStation = true;
        break;
      }
    }
  }

  if (floodPlacements.length > 0) {
    const floodHeadInst = new THREE.InstancedMesh(floodHeadGeo, floodGlowMat, floodPlacements.length);
    floodConeInst = new THREE.InstancedMesh(floodConeGeo, floodConeMat, floodPlacements.length);
    floodConeInst.visible = false;
    floodPlacements.forEach((fp, idx) => {
      dummyObj.position.set(fp.x, 0, fp.z);
      dummyObj.rotation.set(0, fp.rotY, 0);
      dummyObj.scale.setScalar(1);
      dummyObj.updateMatrix();
      sceneryBuckets.steelParts.push(bakeTransformedGeo(floodPoleGeo, dummyObj.matrix, { keepUv: false }));
      floodHeadInst.setMatrixAt(idx, dummyObj.matrix);
      floodConeInst!.setMatrixAt(idx, dummyObj.matrix);
    });
    floodHeadInst.instanceMatrix.needsUpdate = true;
    floodConeInst.instanceMatrix.needsUpdate = true;
    floodHeadInst.computeBoundingSphere();
    floodConeInst.computeBoundingSphere();
    spatialCuller.register(floodHeadInst);
    spatialCuller.register(floodConeInst, { logicalVisible: false });
    sceneryGroup.add(floodHeadInst);
    sceneryGroup.add(floodConeInst);
  } else {
    floodHeadGeo.dispose();
    floodGlowMat.dispose();
    floodConeGeo.dispose();
    floodConeMat.dispose();
  }
  floodPoleGeo.dispose();

  // J. Lush Multi-Tiered InstancedMesh Forest / Desert Cacti, Palms & Rock Outcrops (520+ items in 4 GPU draw calls!)
  const isDesertBiome = theme.id === 'DESERT';
  const treeFoliageUniforms = createTreeFoliageUniforms({
    windAmp: 0.13,
    snowCover: theme.id === 'SNOW' ? 0.78 : 0.0,
  });
  const barkAlbedo = getTreeBarkAlbedoMap();
  const barkNormal = getTreeBarkNormalMap();
  const foliageAlbedo = getTreeFoliageAlbedoMap();
  const foliageNormal = getTreeFoliageNormalMap();

  const treeTrunkGeo = isDesertBiome
    ? buildDesertPalmTrunkGeometry(5.6)
    : buildSculptedTrunkGeometry({
        height: 3.8,
        baseRadius: 0.52,
        topRadius: 0.28,
        radialSegments: 8,
        branchCount: 3,
        includeBranches: true,
      });
  const trunkMat = new THREE.MeshStandardMaterial({
    color: isDesertBiome ? 0x8b6239 : 0x5c3a21,
    map: barkAlbedo,
    normalMap: barkNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    vertexColors: true,
    roughness: 0.9,
  });

  // 1) Pine slot: Scalloped Multi-Tiered Japanese Pine OR 3D Desert Saguaro Cactus
  let pineCanopyGeo: THREE.BufferGeometry;
  if (isDesertBiome) {
    // Sculpted 3D Saguaro Cactus (central trunk + left & right elbow arms, grounded at y=0)
    const sagMain = new THREE.CylinderGeometry(0.52, 0.66, 6.8, 12);
    sagMain.translate(0, 3.4, 0);
    const sagTop = new THREE.SphereGeometry(0.52, 10, 8);
    sagTop.translate(0, 6.8, 0);

    const sagArmLHoriz = new THREE.CylinderGeometry(0.34, 0.38, 1.6, 10);
    sagArmLHoriz.rotateZ(Math.PI / 2);
    sagArmLHoriz.translate(-0.95, 3.2, 0);
    const sagArmLVert = new THREE.CylinderGeometry(0.32, 0.35, 2.5, 10);
    sagArmLVert.translate(-1.65, 4.35, 0);
    const sagArmLTop = new THREE.SphereGeometry(0.32, 8, 6);
    sagArmLTop.translate(-1.65, 5.6, 0);

    const sagArmRHoriz = new THREE.CylinderGeometry(0.32, 0.36, 1.45, 10);
    sagArmRHoriz.rotateZ(-Math.PI / 2);
    sagArmRHoriz.translate(0.88, 4.1, 0);
    const sagArmRVert = new THREE.CylinderGeometry(0.30, 0.33, 2.2, 10);
    sagArmRVert.translate(1.5, 5.1, 0);
    const sagArmRTop = new THREE.SphereGeometry(0.30, 8, 6);
    sagArmRTop.translate(1.5, 6.2, 0);

    pineCanopyGeo = mergeSimpleGeometries(
      [sagMain, sagTop, sagArmLHoriz, sagArmLVert, sagArmLTop, sagArmRHoriz, sagArmRVert, sagArmRTop],
      {
        minY: 0.0,
        maxY: 7.4,
        bottomShade: 0.62,
        topBoost: 1.08,
      }
    );
  } else {
    pineCanopyGeo = buildScallopedPineCanopyGeometry({
      tiers: 4,
      baseRadius: 3.55,
      startY: 2.0,
      totalHeight: 7.4,
      lobeCount: 7,
      droop: 0.42,
    });
  }
  const pineMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.84,
    ...(isDesertBiome
      ? {}
      : {
          map: foliageAlbedo,
          normalMap: foliageNormal,
          normalScale: new THREE.Vector2(0.42, 0.42),
        }),
  });
  if (!isDesertBiome) {
    patchTreeFoliageMaterial(pineMat, treeFoliageUniforms, { swayBaseY: 2.0, swayScale: 1.0 });
  }

  // 2) Cedar slot: Sculpted Organic Japanese Cedar/Broadleaf OR 3D Red-Rock Sandstone Hoodoo Outcrop
  let cedarCanopyGeo: THREE.BufferGeometry;
  if (isDesertBiome) {
    // 3D Red-Rock Sandstone Boulder & Hoodoo Outcrop grounded directly on desert sand (y=0)
    const rockMain = new THREE.DodecahedronGeometry(2.9, 1);
    rockMain.scale(1.25, 0.85, 1.1);
    rockMain.translate(0, 2.1, 0);
    const rockSpire = new THREE.DodecahedronGeometry(2.1, 1);
    rockSpire.scale(0.85, 1.45, 0.85);
    rockSpire.translate(1.2, 3.2, 0.5);
    const rockSide = new THREE.DodecahedronGeometry(1.8, 1);
    rockSide.scale(1.15, 0.72, 1.05);
    rockSide.translate(-1.6, 1.2, -0.4);
    cedarCanopyGeo = mergeSimpleGeometries([rockMain, rockSpire, rockSide], {
      minY: 0.0,
      maxY: 6.2,
      bottomShade: 0.58,
      topBoost: 1.08,
    });
  } else {
    cedarCanopyGeo = buildOrganicLobeCanopyGeometry(
      [
        { x: 0.0, y: 4.3, z: 0.0, rx: 3.15, ry: 2.45, rz: 3.15, detail: 2, tintShift: 0.94 },
        { x: 0.75, y: 5.95, z: 0.45, rx: 2.45, ry: 2.05, rz: 2.4, detail: 2, tintShift: 1.0 },
        { x: -0.75, y: 6.15, z: -0.5, rx: 2.25, ry: 1.9, rz: 2.2, detail: 2, tintShift: 0.98 },
        { x: 0.1, y: 7.75, z: -0.1, rx: 1.85, ry: 1.75, rz: 1.85, detail: 2, tintShift: 1.06 },
        { x: -0.45, y: 4.6, z: 1.35, rx: 1.95, ry: 1.55, rz: 1.9, detail: 1, tintShift: 0.96 },
      ],
      { minY: 2.0, maxY: 9.6, bottomShade: 0.56, topBoost: 1.12, bumpAmp: 0.14 }
    );
  }
  const cedarMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: isDesertBiome ? 0.92 : 0.85,
    ...(isDesertBiome
      ? {}
      : {
          map: foliageAlbedo,
          normalMap: foliageNormal,
          normalScale: new THREE.Vector2(0.42, 0.42),
        }),
  });
  if (!isDesertBiome) {
    patchTreeFoliageMaterial(cedarMat, treeFoliageUniforms, { swayBaseY: 2.2, swayScale: 1.05 });
  }

  // 3) Sakura slot: Broad Sculpted Cherry Blossom Tree OR Real Arched 3D Desert Oasis Palm Crown
  const sakuraCanopyGeo = isDesertBiome
    ? buildDesertPalmCanopyGeometry(5.55, 9)
    : buildOrganicLobeCanopyGeometry(
        [
          { x: 0.0, y: 4.35, z: 0.0, rx: 3.15, ry: 2.05, rz: 3.1, detail: 2, tintShift: 0.96 },
          { x: 1.65, y: 5.05, z: 0.7, rx: 2.45, ry: 1.72, rz: 2.35, detail: 2, tintShift: 1.02 },
          { x: -1.55, y: 4.95, z: -0.75, rx: 2.35, ry: 1.68, rz: 2.25, detail: 2, tintShift: 0.98 },
          { x: -0.25, y: 5.15, z: 1.5, rx: 2.1, ry: 1.5, rz: 2.05, detail: 1, tintShift: 1.0 },
          { x: 0.55, y: 5.0, z: -1.45, rx: 2.0, ry: 1.45, rz: 1.95, detail: 1, tintShift: 0.99 },
          { x: 0.1, y: 6.25, z: -0.15, rx: 2.05, ry: 1.55, rz: 2.0, detail: 2, tintShift: 1.08 },
        ],
        { minY: 2.2, maxY: 7.9, bottomShade: 0.62, topBoost: 1.12, bumpAmp: 0.15 }
      );
  const sakuraMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.82,
    map: foliageAlbedo,
    normalMap: foliageNormal,
    normalScale: new THREE.Vector2(0.35, 0.35),
    side: isDesertBiome ? THREE.DoubleSide : THREE.FrontSide,
  });
  patchTreeFoliageMaterial(sakuraMat, treeFoliageUniforms, {
    swayBaseY: isDesertBiome ? 4.4 : 2.3,
    swayScale: isDesertBiome ? 1.28 : 1.15,
  });

  function isClearOfAllSceneryAndTrack(x: number, z: number, minTrackDist: number): boolean {
    if (!isClearOfAllTrack(x, z, minTrackDist)) return false;
    for (const ez of exclusionZones) {
      const dx = x - ez.x;
      const dz = z - ez.z;
      if (dx * dx + dz * dz < ez.r * ez.r) return false;
    }
    return true;
  }

  let rngSeed = 133742;
  function nextRng(): number {
    rngSeed = (rngSeed * 1664525 + 1013904223) >>> 0;
    return rngSeed / 4294967296;
  }

  interface TreePlacement {
    x: number;
    z: number;
    scale: number;
    rotY: number;
    tiltX?: number;
    tiltZ?: number;
    type: string;
    tint: THREE.Color;
  }
  const placements: TreePlacement[] = [];

  // K. Scenic Infield Lake / Desert Oasis Lagoon / Frozen Alpine Ice Pond
  // Automatically locate the largest open meadow basin clear of all track segments and buildings
  let bestLakeX = -65;
  let bestLakeZ = 45;
  let bestClearance = 0;
  for (let gx = -165; gx <= 165; gx += 12) {
    for (let gz = -145; gz <= 145; gz += 12) {
      let minClear = Infinity;
      for (let i = 0; i < N; i += 4) {
        const dx = gx - samples[i].position.x;
        const dz = gz - samples[i].position.z;
        const d = Math.sqrt(dx * dx + dz * dz);
        if (d < minClear) minClear = d;
      }
      for (const ez of exclusionZones) {
        const dx = gx - ez.x;
        const dz = gz - ez.z;
        const d = Math.max(0, Math.sqrt(dx * dx + dz * dz) - ez.r);
        if (d < minClear) minClear = d;
      }
      if (minClear > bestClearance) {
        bestClearance = minClear;
        bestLakeX = gx;
        bestLakeZ = gz;
      }
    }
  }

  const lakeRadius = Math.max(20, Math.min(36, bestClearance - 14));
  const lakeWaterTex = createLakeWaterTexture(theme);
  const lakeWaterMat = new THREE.MeshStandardMaterial({
    map: lakeWaterTex,
    normalMap: getWaterRippleNormalMap(),
    normalScale: new THREE.Vector2(0.35, 0.35),
    color: 0xffffff,
    roughness: theme.id === 'SNOW' ? 0.08 : 0.14,
    metalness: theme.id === 'SNOW' ? 0.32 : 0.62,
    emissive: theme.id === 'DESERT' ? 0x0d9488 : 0x0284c7,
    emissiveIntensity: 0.08,
  });
  const lakeShoreMat = new THREE.MeshStandardMaterial({
    color: theme.id === 'DESERT' ? 0xfde68a : theme.id === 'SNOW' ? 0xe2e8f0 : 0xd6d3d1,
    roughness: 0.9,
    metalness: 0.02,
  });

  const lakeInfo =
    bestClearance >= 32
      ? { x: bestLakeX, y: -0.045, z: bestLakeZ, radius: lakeRadius * 0.96, scaleX: 1.12, scaleZ: 0.94 }
      : null;

  if (bestClearance >= 32) {
    appendInfieldLakeDecorParts(
      bestLakeX,
      bestLakeZ,
      lakeRadius,
      theme,
      sceneryBuckets,
      lakeShoreMat,
      lakeWaterMat,
      sceneryGroup
    );

    exclusionZones.push({ x: bestLakeX, z: bestLakeZ, r: lakeRadius * 1.08 });

    // Ring of 10 shoreline trees (Sakura in Temperate, Fan-Palms in Desert, Frosted Pines in Snow)
    const shoreTreeType = theme.id === 'SNOW' ? 'pine' : 'sakura';
    const shoreRange =
      shoreTreeType === 'sakura' ? theme.treeFoliage.sakura : theme.treeFoliage.pine;
    for (let st = 0; st < 10; st++) {
      const ang = (st / 10) * Math.PI * 2 + 0.25;
      const sx = bestLakeX + Math.cos(ang) * (lakeRadius * 1.12);
      const sz = bestLakeZ + Math.sin(ang) * (lakeRadius * 1.12);
      if (!isClearOfAllTrack(sx, sz, 13.0)) continue;
      const tint = new THREE.Color().setHSL(
        (shoreRange.hMin + nextRng() * shoreRange.hRange) % 1.0,
        shoreRange.sMin + nextRng() * shoreRange.sRange,
        shoreRange.lMin + nextRng() * shoreRange.lRange
      );
      placements.push({
        x: sx,
        z: sz,
        scale: 0.95 + nextRng() * 0.35,
        rotY: nextRng() * Math.PI * 2,
        type: shoreTreeType,
        tint,
      });
    }
  } else {
    lakeShoreMat.dispose();
    lakeWaterMat.dispose();
  }

  // Consolidate all static scenery buckets + unified billboard atlas into 6 batched world meshes!
  finalizeStaticSceneryBuckets(
    sceneryBuckets,
    makeSignMaterial,
    grandstandSeatMat,
    concreteMat,
    glassMat,
    steelMat,
    sceneryGroup,
    hasFerrisSteel
  );

  // L. 3D Rolling Terrain Hills / Desert Sand Dunes / Snowdrifts (1 InstancedMesh draw call)
  const hillGeo = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
  const hillMat = new THREE.MeshStandardMaterial({
    color: theme.turfBgHex,
    roughness: 0.9,
    metalness: 0.02,
  });
  const hillPlacements: { x: number; z: number; rx: number; ry: number; rz: number; rotY: number }[] = [];
  for (let hAttempt = 0; hAttempt < 220 && hillPlacements.length < 24; hAttempt++) {
    const f = nextRng();
    const s = samples[Math.floor(f * N)];
    const side = nextRng() > 0.5 ? 1 : -1;
    const lat = side * (32 + nextRng() * 54);
    const hx = s.position.x + s.right.x * lat;
    const hz = s.position.z + s.right.z * lat;
    if (!isClearOfAllSceneryAndTrack(hx, hz, 28.0)) continue;
    const rx = 16 + nextRng() * 14;
    const rz = 14 + nextRng() * 14;
    const ry = 2.2 + nextRng() * 2.6;
    hillPlacements.push({ x: hx, z: hz, rx, ry, rz, rotY: nextRng() * Math.PI * 2 });
  }
  if (hillPlacements.length > 0) {
    const hillInst = new THREE.InstancedMesh(hillGeo, hillMat, hillPlacements.length);
    hillPlacements.forEach((hp, idx) => {
      dummyObj.position.set(hp.x, -0.25, hp.z);
      dummyObj.rotation.set(0, hp.rotY, 0);
      dummyObj.scale.set(hp.rx, hp.ry, hp.rz);
      dummyObj.updateMatrix();
      hillInst.setMatrixAt(idx, dummyObj.matrix);
    });
    hillInst.instanceMatrix.needsUpdate = true;
    hillInst.computeBoundingSphere();
    hillInst.receiveShadow = true;
    spatialCuller.register(hillInst);
    sceneryGroup.add(hillInst);
  } else {
    hillGeo.dispose();
    hillMat.dispose();
  }

  // Continuous 360-degree circuit coverage (0.00 to 1.00) with both near-track and forest belts!
  const treeClusters = [
    // Main Straight & First Curve framing groves (behind Pit Complex & Grandstands + Turn 1)
    { start: 0.94, end: 1.00, count: 42, type: 'sakura', minOffset: 14, maxOffset: 58 },
    { start: 0.00, end: 0.12, count: 68, type: 'sakura', minOffset: 14, maxOffset: 65 },
    // S-Curves & Dunlop Curve dense groves
    { start: 0.12, end: 0.34, count: 95, type: 'pine', minOffset: 13.5, maxOffset: 68 },
    // Degner Curves
    { start: 0.34, end: 0.44, count: 58, type: 'cedar', minOffset: 13.5, maxOffset: 62 },
    // Hairpin & 200R Sakura Avenue
    { start: 0.44, end: 0.58, count: 82, type: 'sakura', minOffset: 13.5, maxOffset: 64 },
    // Spoon Curve Cedar Forest
    { start: 0.58, end: 0.74, count: 88, type: 'cedar', minOffset: 13.5, maxOffset: 70 },
    // Back Straight & 130R Pine Forest
    { start: 0.74, end: 0.94, count: 92, type: 'pine', minOffset: 14, maxOffset: 68 },
  ];

  for (const tc of treeClusters) {
    let placed = 0;
    let attempts = 0;
    while (placed < tc.count && attempts < tc.count * 14) {
      attempts++;
      const f = (tc.start + nextRng() * (tc.end - tc.start)) % 1.0;
      const s = samples[Math.floor(f * N)];
      const side = nextRng() > 0.5 ? 1 : -1;
      const lat = side * (tc.minOffset + nextRng() * (tc.maxOffset - tc.minOffset));

      const tx = s.position.x + s.right.x * lat;
      const tz = s.position.z + s.right.z * lat;

      if (!isClearOfAllSceneryAndTrack(tx, tz, 13.0)) continue;

      const scale = 0.85 + nextRng() * 0.48;
      const rotY = nextRng() * Math.PI * 2;
      const fRange =
        tc.type === 'sakura'
          ? theme.treeFoliage.sakura
          : tc.type === 'cedar'
          ? theme.treeFoliage.cedar
          : theme.treeFoliage.pine;
      const tint = new THREE.Color().setHSL(
        (fRange.hMin + nextRng() * fRange.hRange) % 1.0,
        fRange.sMin + nextRng() * fRange.sRange,
        fRange.lMin + nextRng() * fRange.lRange
      );

      placements.push({
        x: tx,
        z: tz,
        scale,
        rotY,
        tiltX: (nextRng() - 0.5) * 0.085,
        tiltZ: (nextRng() - 0.5) * 0.085,
        type: tc.type,
        tint,
      });
      exclusionZones.push({ x: tx, z: tz, r: 4.2 });
      placed++;
    }
  }

  // Contact Ground Shadows under all 520+ Trees, Saguaro Cacti & Boulders (1 InstancedMesh draw call)
  const treeShadowGeo = new THREE.PlaneGeometry(6.8, 6.8);
  treeShadowGeo.rotateX(-Math.PI / 2);
  const treeShadowMat = new THREE.MeshBasicMaterial({
    map: createTreeContactShadowTexture(),
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  if (placements.length > 0) {
    const treeShadowInst = new THREE.InstancedMesh(treeShadowGeo, treeShadowMat, placements.length);
    placements.forEach((p, idx) => {
      dummyObj.position.set(p.x, -0.055, p.z);
      dummyObj.rotation.set(0, 0, 0);
      dummyObj.scale.setScalar(p.scale);
      dummyObj.updateMatrix();
      treeShadowInst.setMatrixAt(idx, dummyObj.matrix);
    });
    treeShadowInst.instanceMatrix.needsUpdate = true;
    treeShadowInst.computeBoundingSphere();
    spatialCuller.register(treeShadowInst, { isSmallDetail: true });
    sceneryGroup.add(treeShadowInst);
  } else {
    treeShadowGeo.dispose();
    treeShadowMat.dispose();
  }

  const pinePlacements = placements.filter((p) => p.type === 'pine');
  const cedarPlacements = placements.filter((p) => p.type === 'cedar');
  const sakuraPlacements = placements.filter((p) => p.type === 'sakura');
  // In Desert biome, Saguaro cacti ('pine') and Red-Rock Boulders ('cedar') sit directly on the ground without wooden tree trunks
  const trunkPlacements = isDesertBiome ? sakuraPlacements : placements;

  if (trunkPlacements.length > 0) {
    const trunkInstanced = new THREE.InstancedMesh(treeTrunkGeo, trunkMat, trunkPlacements.length);
    trunkPlacements.forEach((p, idx) => {
      dummyObj.position.set(p.x, 0, p.z);
      dummyObj.rotation.set(isDesertBiome ? 0 : p.tiltX ?? 0, p.rotY, isDesertBiome ? 0 : p.tiltZ ?? 0);
      dummyObj.scale.setScalar(p.scale);
      dummyObj.updateMatrix();
      trunkInstanced.setMatrixAt(idx, dummyObj.matrix);
    });
    trunkInstanced.instanceMatrix.needsUpdate = true;
    trunkInstanced.computeBoundingSphere();
    spatialCuller.register(trunkInstanced, { isSmallDetail: true });
    sceneryGroup.add(trunkInstanced);
  } else {
    treeTrunkGeo.dispose();
    trunkMat.dispose();
  }

  const buildCanopyInstanced = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    list: TreePlacement[],
    allowLean = true
  ) => {
    if (list.length === 0) {
      geo.dispose();
      mat.dispose();
      return;
    }
    const inst = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((p, idx) => {
      dummyObj.position.set(p.x, 0, p.z);
      dummyObj.rotation.set(allowLean ? p.tiltX ?? 0 : 0, p.rotY, allowLean ? p.tiltZ ?? 0 : 0);
      dummyObj.scale.setScalar(p.scale);
      dummyObj.updateMatrix();
      inst.setMatrixAt(idx, dummyObj.matrix);
      inst.setColorAt(idx, p.tint);
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.castShadow = true;
    spatialCuller.register(inst, { isShadowCaster: true });
    sceneryGroup.add(inst);
  };

  buildCanopyInstanced(pineCanopyGeo, pineMat, pinePlacements, !isDesertBiome);
  buildCanopyInstanced(cedarCanopyGeo, cedarMat, cedarPlacements, !isDesertBiome);
  buildCanopyInstanced(sakuraCanopyGeo, sakuraMat, sakuraPlacements, !isDesertBiome);

  root.add(sceneryGroup);

  // -------------------------------------------------------------------------
  // 6. Grounded Suzuka Manicured Landscape Turf (Y = -0.10m)
  // -------------------------------------------------------------------------
  const grassTex = createTurfTexture(theme);

  const grassMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.02,
  });
  if (hillPlacements.length > 0) {
    hillMat.map = grassTex;
    hillMat.color.setHex(0xffffff);
    hillMat.needsUpdate = true;
  }

  const grassMesh = new THREE.Mesh(new THREE.CircleGeometry(860, 64), grassMat);
  grassMesh.rotation.x = -Math.PI / 2;
  grassMesh.position.set(0, -0.1, 0);
  grassMesh.receiveShadow = true;
  root.add(grassMesh);

  // Zero-allocation circular pool for spline evaluation
  const EVAL_POOL_SIZE = 32;
  const _evalPool: SuzukaSampleResult[] = Array.from({ length: EVAL_POOL_SIZE }, () => ({
    position: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    normal: new THREE.Vector3(),
    right: new THREE.Vector3(),
    quaternion: new THREE.Quaternion(),
    sector: SUZUKA_SECTORS[0],
  }));
  let _evalPoolIndex = 0;
  const _evalLeft = new THREE.Vector3();
  const _evalRotMat = new THREE.Matrix4();

  function evaluate(progress: number, laneOffset: number = 0): SuzukaSampleResult {
    const rawPos = (((progress % 1.0) + 1.0) % 1.0) * N;
    const idx0 = Math.floor(rawPos) % N;
    const t = rawPos - Math.floor(rawPos);
    const idx1 = (idx0 + 1) % N;

    const s0 = samples[idx0];
    const s1 = samples[idx1];

    const res = _evalPool[_evalPoolIndex];
    _evalPoolIndex = (_evalPoolIndex + 1) % EVAL_POOL_SIZE;

    res.position.lerpVectors(s0.position, s1.position, t);
    res.tangent.lerpVectors(s0.tangent, s1.tangent, t).normalize();
    res.right.lerpVectors(s0.right, s1.right, t).normalize();
    res.normal.lerpVectors(s0.normal, s1.normal, t).normalize();

    if (laneOffset !== 0) {
      res.position.addScaledVector(res.right, laneOffset);
    }

    _evalLeft.crossVectors(res.normal, res.tangent).normalize();
    _evalRotMat.makeBasis(_evalLeft, res.normal, res.tangent);
    res.quaternion.setFromRotationMatrix(_evalRotMat);
    res.sector = s0.sector;

    return res;
  }

  let sceneryClock = 0;
  function updateScenery(dt: number) {
    sceneryClock += dt;
    crowdUniforms.uTime.value = sceneryClock;
    flagWindUniforms.uFlagTime.value = sceneryClock;
    treeFoliageUniforms.uTreeTime.value = sceneryClock;
    if (ferrisWheelRotating) {
      ferrisWheelRotating.rotation.x += dt * 0.08;
    }
    if (cloudInstanced) {
      cloudInstanced.rotation.y += dt * 0.0045;
    }
    if (balloonInstanced) {
      for (let i = 0; i < balloonStates.length; i++) {
        const b = balloonStates[i];
        b.rotY += dt * 0.05;
        _balloonPos.set(b.x, b.baseY + Math.sin(sceneryClock * 0.7 + b.phase) * 2.2, b.z);
        _balloonQuat.setFromAxisAngle(_balloonAxisY, b.rotY);
        _balloonMat4.compose(_balloonPos, _balloonQuat, _balloonScale);
        balloonInstanced.setMatrixAt(i, _balloonMat4);
      }
      balloonInstanced.instanceMatrix.needsUpdate = true;
    }
  }

  function applyAtmosphere(atmo: EvaluatedSuzukaAtmosphere) {
    // 1. Ground turf, rolling hills, lake, trackside run-off verge, trees/cacti/rocks & mountain horizon tinting
    grassMat.color.setHex(atmo.groundTintHex);
    hillMat.color.setHex(atmo.groundTintHex);
    lakeShoreMat.color.setHex(atmo.groundTintHex);
    lakeWaterMat.color.setHex(atmo.groundTintHex);
    lakeWaterMat.emissiveIntensity = 0.06 + atmo.nightLightFactor * 0.14;
    treeShadowMat.opacity = 0.56 - atmo.nightLightFactor * 0.28;
    vergeMat.color.setHex(atmo.groundTintHex);
    pineMat.color.setHex(atmo.foliageTintHex);
    cedarMat.color.setHex(atmo.foliageTintHex);
    sakuraMat.color.setHex(atmo.foliageTintHex);
    mtnSharedMat.color.setHex(atmo.groundTintHex);
    if (fujiMat) {
      fujiMat.color.setHex(atmo.groundTintHex);
    }
    kerbMat.color.setHex(atmo.trackTintHex);

    // 2. Road asphalt wet/snow sheen & floodlit night emissive glow
    roadMat.roughness = Math.min(0.95, atmo.roadRoughness * 1.22);
    roadMat.metalness = atmo.roadMetalness;
    roadMat.emissiveIntensity = atmo.roadEmissiveIntensity;
    redRoadMat.roughness = Math.min(0.95, atmo.roadRoughness * 1.22 + 0.03);
    redRoadMat.metalness = atmo.roadMetalness * 0.6;
    redRoadMat.emissiveIntensity = atmo.redRoadEmissiveIntensity;

    // 3. Stadium floodlights + volumetric cones, Ferris wheel, control tower, pit glass & signage
    floodGlowMat.color.setHex(atmo.nightLightFactor > 0.02 ? theme.floodGlowHex : 0x334155);
    floodGlowMat.emissiveIntensity = atmo.floodEmissiveIntensity;
    if (floodConeInst) {
      const coneOp = atmo.nightLightFactor * 0.28;
      floodConeMat.opacity = coneOp;
      spatialCuller.setLogicalVisible(floodConeInst, coneOp > 0.01);
    }
    ferrisRimMat.emissiveIntensity = atmo.ferrisEmissiveIntensity * 1.25;
    if (ferrisGondolaMat.userData.uVColEmissive) {
      ferrisGondolaMat.userData.uVColEmissive.value = atmo.ferrisEmissiveIntensity * 0.65;
    }
    towerWinMat.emissiveIntensity = atmo.towerWindowEmissiveIntensity;
    glassMat.emissiveIntensity = atmo.glassEmissiveIntensity;
    if (balloonVertexMat.userData.uVColEmissive) {
      balloonVertexMat.userData.uVColEmissive.value = atmo.balloonEmissiveIntensity;
    }

    for (let i = 0; i < signMaterials.length; i++) {
      signMaterials[i].emissiveIntensity = atmo.signEmissiveIntensity;
    }

    cloudMat.color.setHex(atmo.cloudMeshHex);
    cloudMat.emissive.setHex(atmo.cloudMeshHex);
    cloudMat.emissiveIntensity = atmo.nightLightFactor * 0.12;
    spatialCuller.setLogicalVisible(cloudInstanced, atmo.cloudCoverage > 0.16);

    crowdUniforms.uCrowdBrightness.value = atmo.crowdBrightness;

    // 4. Sync volumetric height fog & Mie sun scattering uniforms
    syncVolumetricFogUniforms(volumetricFogUniforms, {
      fogHex: atmo.fogHex,
      sunColorHex: atmo.sunColorHex,
      sunDir: atmo.sunDir,
      density: atmo.fogDensity,
      scatterStrength: 0.25 + (1 - atmo.cloudCoverage * 0.6) * 0.35,
    });
  }

  function updateVisualFX(
    elapsedSec: number,
    rainIntensity: number,
    wetness: number,
    skyTintHex: number
  ) {
    wetPuddleUniforms.uTime.value = elapsedSec;
    wetPuddleUniforms.uRainIntensity.value = rainIntensity;
    wetPuddleUniforms.uWetness.value = wetness;
    wetPuddleUniforms.uSkyTint.value.setHex(skyTintHex);
    volumetricFogUniforms.uVFogTime.value = elapsedSec;
    roadMat.envMapIntensity = 0.35 + wetness * 0.85;
    redRoadMat.envMapIntensity = 0.35 + wetness * 0.75;
  }

  function updateFrustumCulling(
    frustum: THREE.Frustum,
    cameraPos: THREE.Vector3,
    options?: SpatialCullUpdateOptions
  ) {
    spatialCuller.update(frustum, cameraPos, options);
  }

  // Chain volumetric height fog onto all eligible track/scenery materials (after all shader hooks are registered)
  applyVolumetricFogToObject3D(root, volumetricFogUniforms);

  // Build fast 256x256 RGBA grass placement mask via disk stamping (<2ms on CPU)
  let tMinX = Infinity;
  let tMaxX = -Infinity;
  let tMinZ = Infinity;
  let tMaxZ = -Infinity;
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i].position;
    if (p.x < tMinX) tMinX = p.x;
    if (p.x > tMaxX) tMaxX = p.x;
    if (p.z < tMinZ) tMinZ = p.z;
    if (p.z > tMaxZ) tMaxZ = p.z;
  }
  const maskPad = 65;
  const grassMaskBounds: GrassMaskBounds = {
    minX: tMinX - maskPad,
    maxX: tMaxX + maskPad,
    minZ: tMinZ - maskPad,
    maxZ: tMaxZ + maskPad,
    yMin: -0.25,
    yMax: 0.25,
  };
  const MASK_SIZE = 256;
  const maskSpanX = Math.max(1, grassMaskBounds.maxX - grassMaskBounds.minX);
  const maskSpanZ = Math.max(1, grassMaskBounds.maxZ - grassMaskBounds.minZ);
  const grassDensity = new Float32Array(MASK_SIZE * MASK_SIZE);
  grassDensity.fill(1.0);

  const stampExclusionCircle = (cx: number, cz: number, innerR: number, featherR: number) => {
    const outerR = innerR + featherR;
    const minIx = Math.max(0, Math.floor(((cx - outerR - grassMaskBounds.minX) / maskSpanX) * MASK_SIZE));
    const maxIx = Math.min(MASK_SIZE - 1, Math.ceil(((cx + outerR - grassMaskBounds.minX) / maskSpanX) * MASK_SIZE));
    const minIz = Math.max(0, Math.floor(((cz - outerR - grassMaskBounds.minZ) / maskSpanZ) * MASK_SIZE));
    const maxIz = Math.min(MASK_SIZE - 1, Math.ceil(((cz + outerR - grassMaskBounds.minZ) / maskSpanZ) * MASK_SIZE));
    const innerRSq = innerR * innerR;
    const outerRSq = outerR * outerR;
    const invFeather = featherR > 1e-4 ? 1.0 / featherR : 1.0;

    for (let iz = minIz; iz <= maxIz; iz++) {
      const wz = grassMaskBounds.minZ + ((iz + 0.5) / MASK_SIZE) * maskSpanZ;
      const dz = wz - cz;
      const dzSq = dz * dz;
      const rowOff = iz * MASK_SIZE;
      for (let ix = minIx; ix <= maxIx; ix++) {
        const wx = grassMaskBounds.minX + ((ix + 0.5) / MASK_SIZE) * maskSpanX;
        const dx = wx - cx;
        const dSq = dx * dx + dzSq;
        if (dSq >= outerRSq) continue;
        if (dSq <= innerRSq) {
          grassDensity[rowOff + ix] = 0.0;
        } else {
          const d = Math.sqrt(dSq);
          const f = (d - innerR) * invFeather;
          if (f < grassDensity[rowOff + ix]) {
            grassDensity[rowOff + ix] = f;
          }
        }
      }
    }
  };

  // Exclude road + kerb + inner verge edge (road+kerb = 5.45m, verge = 7.85m) so grass hugs trackside cleanly
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i].position;
    stampExclusionCircle(p.x, p.z, 7.2, 1.4);
  }
  // Exclude large structures fully, but let grass grow naturally right up to tree trunks/flags
  for (let i = 0; i < exclusionZones.length; i++) {
    const ez = exclusionZones[i];
    if (ez.r <= 5.0) {
      stampExclusionCircle(ez.x, ez.z, Math.min(ez.r, 1.6), 0.9);
    } else {
      stampExclusionCircle(ez.x, ez.z, ez.r, 1.5);
    }
  }
  // Exclude infield lake ellipse precisely
  if (lakeInfo) {
    const rx = lakeInfo.radius * lakeInfo.scaleX * 1.15;
    const rz = lakeInfo.radius * lakeInfo.scaleZ * 1.15;
    const feather = 2.0;
    const minIx = Math.max(0, Math.floor(((lakeInfo.x - rx - feather - grassMaskBounds.minX) / maskSpanX) * MASK_SIZE));
    const maxIx = Math.min(MASK_SIZE - 1, Math.ceil(((lakeInfo.x + rx + feather - grassMaskBounds.minX) / maskSpanX) * MASK_SIZE));
    const minIz = Math.max(0, Math.floor(((lakeInfo.z - rz - feather - grassMaskBounds.minZ) / maskSpanZ) * MASK_SIZE));
    const maxIz = Math.min(MASK_SIZE - 1, Math.ceil(((lakeInfo.z + rz + feather - grassMaskBounds.minZ) / maskSpanZ) * MASK_SIZE));
    for (let iz = minIz; iz <= maxIz; iz++) {
      const wz = grassMaskBounds.minZ + ((iz + 0.5) / MASK_SIZE) * maskSpanZ;
      const nz = (wz - lakeInfo.z) / Math.max(0.5, rz);
      const rowOff = iz * MASK_SIZE;
      for (let ix = minIx; ix <= maxIx; ix++) {
        const wx = grassMaskBounds.minX + ((ix + 0.5) / MASK_SIZE) * maskSpanX;
        const nx = (wx - lakeInfo.x) / Math.max(0.5, rx);
        const e = Math.sqrt(nx * nx + nz * nz);
        if (e <= 1.0) {
          grassDensity[rowOff + ix] = 0.0;
        } else if (e < 1.14) {
          const f = (e - 1.0) / 0.14;
          if (f < grassDensity[rowOff + ix]) grassDensity[rowOff + ix] = f;
        }
      }
    }
  }

  const grassGroundYByte = Math.round(
    Math.max(0, Math.min(1, (-0.10 - grassMaskBounds.yMin) / (grassMaskBounds.yMax - grassMaskBounds.yMin))) * 255
  );
  const maskRgba = new Uint8Array(MASK_SIZE * MASK_SIZE * 4);
  for (let i = 0; i < MASK_SIZE * MASK_SIZE; i++) {
    const o = i * 4;
    maskRgba[o] = Math.round(Math.max(0, Math.min(1, grassDensity[i])) * 255);
    maskRgba[o + 1] = grassGroundYByte;
    maskRgba[o + 2] = 255;
    maskRgba[o + 3] = 255;
  }
  const grassMaskTex = new THREE.DataTexture(
    maskRgba,
    MASK_SIZE,
    MASK_SIZE,
    THREE.RGBAFormat,
    THREE.UnsignedByteType
  );
  grassMaskTex.magFilter = THREE.LinearFilter;
  grassMaskTex.minFilter = THREE.LinearFilter;
  grassMaskTex.wrapS = THREE.ClampToEdgeWrapping;
  grassMaskTex.wrapT = THREE.ClampToEdgeWrapping;
  grassMaskTex.flipY = false;
  grassMaskTex.generateMipmaps = false;
  grassMaskTex.colorSpace = THREE.NoColorSpace;
  grassMaskTex.needsUpdate = true;

  function setTreeWeather(windAmp: number, snowCover: number) {
    treeFoliageUniforms.uTreeWindAmp.value = Math.max(0.02, Math.min(0.45, windAmp));
    treeFoliageUniforms.uTreeSnowCover.value = Math.max(0, Math.min(1, snowCover));
  }

  return {
    root,
    roadMesh,
    leftKerbMesh,
    rightKerbMesh,
    bridgeGroup,
    gantryGroup,
    sceneryGroup,
    updateScenery,
    updateFrustumCulling,
    setStartLights,
    applyAtmosphere,
    wetPuddleUniforms,
    volumetricFogUniforms,
    lakeInfo,
    grassMaskTex,
    grassMaskBounds,
    updateVisualFX,
    setTreeWeather,
    samples,
    totalLengthMeters,
    evaluate,
  };
}

// =============================================================================
// 3D ASSET CATALOG LANDMARK SHOWCASE BUILDER (SINGLE SOURCE OF TRUTH)
// =============================================================================

export type SuzukaLandmarkId =
  | 'start_gantry'
  | 'grandstand'
  | 'pit_complex'
  | 'ferris_wheel'
  | 'esl_archway'
  | 'overpass_bridge'
  | 'infield_lake';

export interface SuzukaLandmarkShowcaseOptions {
  variantId?: string;
}

export interface SuzukaLandmarkShowcaseHandle {
  group: THREE.Group;
  update?: (dt: number, elapsedSec: number) => void;
  onAction?: (actionId: string, value: string) => void;
  dispose: () => void;
}

function makeShowcaseSample(
  pos: [number, number, number],
  rotY: number = 0
): SuzukaTrackSample {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
  return {
    index: 0,
    t: 0,
    distanceMeters: 0,
    position: new THREE.Vector3(pos[0], pos[1], pos[2]),
    tangent: new THREE.Vector3(0, 0, 1).applyQuaternion(q),
    normal: new THREE.Vector3(0, 1, 0),
    right: new THREE.Vector3(1, 0, 0).applyQuaternion(q),
    quaternion: q,
    elevation: pos[1],
    sector: SUZUKA_SECTORS[0],
  };
}

function createTiledPlaneGeometry(
  width: number,
  depth: number,
  uRepeat: number,
  vRepeat: number
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, depth);
  geo.rotateX(-Math.PI / 2);
  const uv = geo.getAttribute('uv');
  if (uv) {
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * uRepeat, uv.getY(i) * vRepeat);
    }
    uv.needsUpdate = true;
  }
  return geo;
}

function appendGroundedRoadStrip(
  parent: THREE.Group,
  theme: SuzukaTrackThemeConfig,
  atmo: EvaluatedSuzukaAtmosphere,
  lengthMeters: number,
  options?: { includeCheckeredStart?: boolean; includeKerbs?: boolean; yOffset?: number; rotY?: number }
): void {
  const stripGroup = new THREE.Group();
  stripGroup.position.y = options?.yOffset ?? 0.01;
  if (options?.rotY) stripGroup.rotation.y = options.rotY;

  const roadHalfWidth = 5.4;
  const kerbWidth = 0.65;
  const roadTex = createHighContrastAsphaltTexture(false, theme);
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    normalMap: getAsphaltNormalMap(),
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: getAsphaltRoughnessMap(),
    color: atmo.trackTintHex,
    roughness: Math.min(0.95, atmo.roadRoughness * 1.2),
    metalness: atmo.roadMetalness,
    emissive: theme.roadEmissiveHex,
    emissiveIntensity: atmo.roadEmissiveIntensity,
  });
  const roadMesh = new THREE.Mesh(
    createTiledPlaneGeometry(roadHalfWidth * 2, lengthMeters, 1, Math.max(1, lengthMeters / 6)),
    roadMat
  );
  roadMesh.receiveShadow = true;
  stripGroup.add(roadMesh);

  if (options?.includeKerbs ?? true) {
    const kerbTex = createFiaKerbTexture();
    const kerbMat = new THREE.MeshStandardMaterial({
      map: kerbTex,
      color: atmo.trackTintHex,
      roughness: 0.65,
      metalness: 0.05,
    });
    for (const side of [-1, 1]) {
      const kMesh = new THREE.Mesh(
        createTiledPlaneGeometry(kerbWidth, lengthMeters, 1, Math.max(1, lengthMeters / 2.6)),
        kerbMat
      );
      kMesh.position.set(side * (roadHalfWidth + kerbWidth * 0.5), 0.012, 0);
      stripGroup.add(kMesh);
    }
  }

  if (options?.includeCheckeredStart) {
    const checkTex = createCheckeredStartLineTexture();
    const checkMat = new THREE.MeshStandardMaterial({
      map: checkTex,
      color: 0xffffff,
      roughness: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const checkMesh = new THREE.Mesh(createTiledPlaneGeometry(roadHalfWidth * 2, 2.2, 4, 1), checkMat);
    checkMesh.position.y = 0.018;
    stripGroup.add(checkMesh);
  }

  parent.add(stripGroup);
}

function resolveShowcaseThemeAndAtmo(variantId?: string): {
  theme: SuzukaTrackThemeConfig;
  atmo: EvaluatedSuzukaAtmosphere;
} {
  const isMidnight = variantId === 'MIDNIGHT';
  const biomeId: SuzukaTrackThemeId =
    variantId === 'DESERT' || variantId === 'SNOW' ? variantId : 'TEMPERATE';
  const theme = getTrackTheme(biomeId);
  const atmo = evaluateSuzukaAtmosphere({
    biome: biomeId,
    timeOfDay: isMidnight ? 'NIGHT' : 'NOON',
  });
  return { theme, atmo };
}

/**
 * Builds an isolated 1:1 world-meter showcase of any Suzuka trackside hero landmark
 * using the exact same shared geometry/texture builders as `buildSuzuka3DTrack`.
 */
export function buildSuzukaLandmarkShowcase(
  landmarkId: SuzukaLandmarkId,
  options?: SuzukaLandmarkShowcaseOptions
): SuzukaLandmarkShowcaseHandle {
  const root = new THREE.Group();
  root.name = `SuzukaShowcase_${landmarkId}`;

  const { theme, atmo } = resolveShowcaseThemeAndAtmo(options?.variantId);

  const signMaterials: THREE.MeshStandardMaterial[] = [];
  const makeSignMaterial = (tex: THREE.CanvasTexture, roughness = 0.35) => {
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      color: 0xffffff,
      roughness,
      emissive: 0xffffff,
      emissiveMap: tex,
      emissiveIntensity: atmo.signEmissiveIntensity,
    });
    signMaterials.push(mat);
    return mat;
  };

  const concreteMat = new THREE.MeshStandardMaterial({
    color: theme.concreteHex,
    roughness: 0.82,
    metalness: 0.1,
    side: THREE.FrontSide,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: theme.steelHex,
    roughness: 0.42,
    metalness: 0.32,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: theme.glassHex,
    roughness: 0.1,
    metalness: 0.85,
    emissive: theme.glassHex,
    emissiveIntensity: atmo.glassEmissiveIntensity,
  });
  const grandstandSeatMat = new THREE.MeshStandardMaterial({
    map: createGrandstandSeatsTexture(),
    color: 0xffffff,
    roughness: 0.72,
  });

  const buckets: StaticSceneryBuckets = {
    seatParts: [],
    concreteParts: [],
    steelParts: [],
    glassParts: [],
    paintedParts: [],
    signs: [],
  };
  const sceneryGroup = new THREE.Group();
  root.add(sceneryGroup);

  const flagPalette = [0xef4444, 0xf59e0b, 0x3b82f6, 0x10b981, 0xec4899];
  let hasFerrisSteel = false;
  let updateFn: ((dt: number, elapsedSec: number) => void) | undefined;
  let onActionFn: ((actionId: string, value: string) => void) | undefined;

  if (landmarkId === 'start_gantry') {
    const startSample = makeShowcaseSample([0, 0, 0], 0);
    appendGroundedRoadStrip(root, theme, atmo, 18, {
      includeCheckeredStart: true,
      includeKerbs: true,
      yOffset: 0.01,
    });

    const gantryGroup = new THREE.Group();
    const { setStartLights } = appendStartFinishGantryParts(startSample, theme, buckets, gantryGroup);
    root.add(gantryGroup);

    let lightMode: 'AUTO' | 'ALL_RED' | 'GREEN' | 'OFF' = 'AUTO';
    setStartLights(5);
    updateFn = (_dt, elapsedSec) => {
      if (lightMode !== 'AUTO') return;
      const step = Math.floor(elapsedSec / 0.75) % 8;
      // 0..5 red lights building up -> 6 all green -> 7 off
      const count = step <= 5 ? step : step === 6 ? 6 : 0;
      setStartLights(count);
    };
    onActionFn = (actionId, value) => {
      if (actionId !== 'lights') return;
      if (value === 'ALL_RED') {
        lightMode = 'ALL_RED';
        setStartLights(5);
      } else if (value === 'GREEN') {
        lightMode = 'GREEN';
        setStartLights(6);
      } else if (value === 'OFF') {
        lightMode = 'OFF';
        setStartLights(0);
      } else {
        lightMode = 'AUTO';
      }
    };
  } else if (landmarkId === 'grandstand') {
    const preset =
      SUZUKA_GRANDSTAND_PRESETS.find((p) => p.id === options?.variantId) ??
      SUZUKA_GRANDSTAND_PRESETS[0];
    // Rotate +90deg around Y so front balustrade & cheering crowd face +Z toward the catalog camera
    const standAnchor = makeShowcaseSample([0, 0, 0], Math.PI / 2);
    const crowdPlacements: CrowdSpritePlacement[] = [];
    appendSpectatorGrandstandParts(
      standAnchor,
      1,
      0,
      preset.len,
      preset.tiers,
      preset.awning,
      preset.title,
      preset.sub,
      preset.bg,
      flagPalette,
      buckets,
      crowdPlacements
    );
    const crowdResult = createCheeringCrowdBillboardMesh(crowdPlacements, atmo.crowdBrightness);
    if (crowdResult) {
      sceneryGroup.add(crowdResult.crowdInstanced);
      updateFn = (_dt, elapsedSec) => {
        crowdResult.crowdUniforms.uTime.value = elapsedSec;
      };
    }
  } else if (landmarkId === 'pit_complex') {
    // Rotate +90deg around Y and shift X slightly so 7-bay Pit Complex + Pagoda Tower center cleanly
    const pitAnchor = makeShowcaseSample([3.0, 0, 0], Math.PI / 2);
    appendGroundedRoadStrip(root, theme, atmo, 60, {
      includeCheckeredStart: false,
      includeKerbs: true,
      yOffset: 0.01,
      rotY: Math.PI / 2,
    });
    // Shift road strip slightly in front of pit wall (+Z)
    root.children[root.children.length - 1].position.set(3.0, 0.01, 12.2);

    const { towerWinMat } = appendPitAndControlTowerParts(
      pitAnchor,
      1,
      0,
      theme,
      buckets,
      sceneryGroup
    );
    towerWinMat.emissiveIntensity = atmo.towerWindowEmissiveIntensity;
  } else if (landmarkId === 'ferris_wheel') {
    const fw = appendMotopiaFerrisWheelPlaza(
      new THREE.Vector3(0, 0, 0),
      theme,
      buckets,
      steelMat,
      sceneryGroup
    );
    hasFerrisSteel = fw.hasFerrisSteel;
    fw.ferrisRimMat.emissiveIntensity = atmo.ferrisEmissiveIntensity;
    if (fw.ferrisGondolaMat.userData.uVColEmissive) {
      fw.ferrisGondolaMat.userData.uVColEmissive.value = atmo.ferrisEmissiveIntensity * 0.65;
    }
    updateFn = (dt) => {
      fw.ferrisWheelRotating.rotation.x += dt * 0.14;
    };
  } else if (landmarkId === 'esl_archway') {
    const cp =
      SUZUKA_ESL_CHECKPOINTS.find((c) => c.id === options?.variantId) ?? SUZUKA_ESL_CHECKPOINTS[0];
    const archSample = makeShowcaseSample([0, 0, 0], 0);
    appendGroundedRoadStrip(root, theme, atmo, 16, {
      includeCheckeredStart: false,
      includeKerbs: true,
      yOffset: 0.01,
    });
    appendEslCheckpointArchParts(archSample, cp, buckets);
  } else if (landmarkId === 'overpass_bridge') {
    // Representative straight Figure-8 Viaduct span (Y = 7.2m) crossing perpendicular over lower straight tarmac (Y = 0)
    const deckY = 7.2;
    const spanLen = 36;
    const roadHalfWidth = 5.4;
    const kerbWidth = 0.65;
    const parapetInnerOffset = roadHalfWidth + kerbWidth;
    const parapetOuterOffset = parapetInnerOffset + 0.5;
    const m4 = new THREE.Matrix4();

    // Lower crossing road perpendicular along X axis at Y = 0.01m
    appendGroundedRoadStrip(root, theme, atmo, 26, {
      includeCheckeredStart: false,
      includeKerbs: true,
      yOffset: 0.01,
      rotY: Math.PI / 2,
    });

    // Upper elevated road tarmac & kerbs at deckY + 0.02m along Z axis
    appendGroundedRoadStrip(root, theme, atmo, spanLen, {
      includeCheckeredStart: false,
      includeKerbs: true,
      yOffset: deckY + 0.02,
      rotY: 0,
    });

    // Concrete box-girder deck slab & side parapet walls
    const deckSlabGeo = new THREE.BoxGeometry(parapetOuterOffset * 2, 1.3, spanLen);
    composeBakeMatrix(m4, [0, deckY - 0.65, 0]);
    buckets.concreteParts.push(bakeTransformedGeo(deckSlabGeo, m4, { keepUv: false }));
    deckSlabGeo.dispose();

    const parapetWallGeo = new THREE.BoxGeometry(0.5, 1.1, spanLen);
    for (const side of [-1, 1]) {
      composeBakeMatrix(m4, [side * (parapetInnerOffset + 0.25), deckY + 0.55, 0]);
      buckets.concreteParts.push(bakeTransformedGeo(parapetWallGeo, m4, { keepUv: false }));
    }
    parapetWallGeo.dispose();

    // Twin cylindrical concrete support bents flanking the lower roadway + cap beams & plinths
    const colH = deckY - 1.05;
    const pierGeo = new THREE.CylinderGeometry(1.05, 1.25, colH, 14);
    const plinthGeo = new THREE.BoxGeometry(2.6, 0.6, 2.6);
    const capBeamGeo = new THREE.BoxGeometry(11.4, 0.95, 2.2);
    for (const bz of [-11.5, 11.5]) {
      for (const bx of [-4.5, 4.5]) {
        composeBakeMatrix(m4, [bx, colH * 0.5, bz]);
        buckets.concreteParts.push(bakeTransformedGeo(pierGeo, m4, { keepUv: false }));
        composeBakeMatrix(m4, [bx, 0.3, bz]);
        buckets.concreteParts.push(bakeTransformedGeo(plinthGeo, m4, { keepUv: false }));
      }
      composeBakeMatrix(m4, [0, deckY - 1.2, bz]);
      buckets.concreteParts.push(bakeTransformedGeo(capBeamGeo, m4, { keepUv: false }));
    }
    pierGeo.dispose();
    plinthGeo.dispose();
    capBeamGeo.dispose();

    // Steel catch-fence stanchions & top rails along both parapets
    const fencePostGeo = new THREE.BoxGeometry(0.14, 1.45, 0.14);
    const fenceRailGeo = new THREE.BoxGeometry(0.12, 0.10, spanLen);
    const fenceX = parapetInnerOffset + 0.25;
    for (const side of [-1, 1]) {
      for (let fz = -spanLen * 0.45; fz <= spanLen * 0.45; fz += 4.5) {
        composeBakeMatrix(m4, [side * fenceX, deckY + 1.82, fz]);
        buckets.steelParts.push(bakeTransformedGeo(fencePostGeo, m4, { keepUv: false }));
      }
      composeBakeMatrix(m4, [side * fenceX, deckY + 2.52, 0]);
      buckets.steelParts.push(bakeTransformedGeo(fenceRailGeo, m4, { keepUv: false }));
    }
    fencePostGeo.dispose();
    fenceRailGeo.dispose();

    // Side chevron hazard warning plates at midspan bridge fascia
    const hazardMat = new THREE.MeshStandardMaterial({
      map: createHazardStripeTexture(),
      color: 0xffffff,
      roughness: 0.5,
    });
    const hazPlateGeo = new THREE.BoxGeometry(0.25, 0.65, 11.2);
    const hazParts: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1]) {
      composeBakeMatrix(m4, [side * (parapetOuterOffset + 0.12), deckY - 0.85, 0]);
      hazParts.push(bakeTransformedGeo(hazPlateGeo, m4, { keepUv: true }));
    }
    hazPlateGeo.dispose();
    const mergedHaz = mergeStaticParts(hazParts);
    if (mergedHaz) {
      sceneryGroup.add(new THREE.Mesh(mergedHaz, hazardMat));
    } else {
      hazardMat.dispose();
    }
  } else if (landmarkId === 'infield_lake') {
    const lakeWaterMat = new THREE.MeshStandardMaterial({
      map: createLakeWaterTexture(theme),
      color: atmo.groundTintHex,
      roughness: theme.id === 'SNOW' ? 0.08 : 0.14,
      metalness: theme.id === 'SNOW' ? 0.32 : 0.62,
      emissive: theme.id === 'DESERT' ? 0x0d9488 : 0x0284c7,
      emissiveIntensity: 0.06 + atmo.nightLightFactor * 0.14,
    });
    const lakeShoreMat = new THREE.MeshStandardMaterial({
      color: theme.id === 'DESERT' ? 0xfde68a : theme.id === 'SNOW' ? 0xe2e8f0 : 0xd6d3d1,
      roughness: 0.9,
      metalness: 0.02,
    });
    // Raise sceneryGroup +0.085m so shoreline sits cleanly above studio grid (-0.005m)
    sceneryGroup.position.y = 0.085;
    appendInfieldLakeDecorParts(0, 0, 14.0, theme, buckets, lakeShoreMat, lakeWaterMat, sceneryGroup);
  }

  finalizeStaticSceneryBuckets(
    buckets,
    makeSignMaterial,
    grandstandSeatMat,
    concreteMat,
    glassMat,
    steelMat,
    sceneryGroup,
    hasFerrisSteel
  );

  return {
    group: root,
    update: updateFn,
    onAction: onActionFn,
    dispose: () => disposeObject3D(root),
  };
}

