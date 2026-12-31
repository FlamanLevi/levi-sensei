import * as THREE from 'three';
import { getLawnGrassTexture, getGrassBumpMap, getIshigakiStoneTexture } from './models/wallTextures';
import { batchStaticMeshes } from './staticBatcher';
import { OUTER_TRACK_HALF, OUTER_CORNER_RADIUS } from './perimeterRailway';
import {
  createGrassPlacementMaskTexture,
  type GrassMaskBounds,
} from '../../utils/classroomGrassField';
import type { PlacedBuilding, TownGrassObstacle } from './townGenerator';
import { getSharedContactShadowTexture } from '../../utils/classroom3d';
import {
  getTreeBarkAlbedoMap,
  getTreeBarkNormalMap,
  getTreeFoliageAlbedoMap,
  createTreeFoliageUniforms,
  applyTreeFoliageFXToObject3D,
  buildSculptedTrunkGeometry,
  buildScallopedPineCanopyGeometry,
  buildOrganicLobeCanopyGeometry,
  type TreeFoliageUniforms,
} from '../../utils/classroomTreeFoliage';

export type SkyPreset = 'MORNING' | 'DAY' | 'SUNSET' | 'NIGHT' | 'SUNRISE' | 'NOON' | 'MIDNIGHT';

const cachedSkyTextures = new Map<string, THREE.CanvasTexture>();
let cachedSkyscraperDayTex: THREE.CanvasTexture | null = null;
let cachedSkyscraperNightTex: THREE.CanvasTexture | null = null;

function normalizePreset(preset: SkyPreset): 'MORNING' | 'DAY' | 'SUNSET' | 'NIGHT' {
  if (preset === 'SUNRISE') return 'MORNING';
  if (preset === 'NOON') return 'DAY';
  if (preset === 'MIDNIGHT') return 'NIGHT';
  return preset;
}

/**
 * Generates a 2048x1024 equirectangular atmospheric skybox texture
 * with Rayleigh/Mie sky gradients, sun/moon disc & corona, multi-layered cumulus & cirrus clouds,
 * and nighttime starfields.
 */
export function getSkyDomeTexture(preset: SkyPreset): THREE.CanvasTexture {
  const key = normalizePreset(preset);
  if (cachedSkyTextures.has(key)) return cachedSkyTextures.get(key)!;

  if (typeof document === 'undefined') {
    const dummy = new THREE.Texture() as unknown as THREE.CanvasTexture;
    dummy.userData.isSharedResource = true;
    return dummy;
  }

  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  // 1. Zenith-to-Nadir Atmospheric Sky Gradient (Equirectangular Y=0 is Zenith, Y=512 is Horizon)
  const skyGrad = ctx.createLinearGradient(0, 0, 0, 620);
  if (key === 'DAY') {
    skyGrad.addColorStop(0.0, '#0284c7'); // Deep azure zenith
    skyGrad.addColorStop(0.28, '#38bdf8'); // Vibrant sky blue
    skyGrad.addColorStop(0.62, '#7dd3fc'); // Mid-sky cyan-blue
    skyGrad.addColorStop(0.84, '#bae6fd'); // Soft horizon blue
    skyGrad.addColorStop(1.0, '#e0f2fe'); // Mist horizon
  } else if (key === 'MORNING') {
    skyGrad.addColorStop(0.0, '#1d4ed8');
    skyGrad.addColorStop(0.32, '#60a5fa');
    skyGrad.addColorStop(0.64, '#fed7aa');
    skyGrad.addColorStop(0.84, '#fdba74');
    skyGrad.addColorStop(1.0, '#ffedd5');
  } else if (key === 'SUNSET') {
    skyGrad.addColorStop(0.0, '#1e1b4b'); // Deep indigo zenith
    skyGrad.addColorStop(0.26, '#4c1d95'); // Twilight violet
    skyGrad.addColorStop(0.52, '#be185d'); // Crimson-magenta
    skyGrad.addColorStop(0.74, '#f97316'); // Fiery sunset orange
    skyGrad.addColorStop(0.88, '#fbbf24'); // Golden amber horizon
    skyGrad.addColorStop(1.0, '#fef08a');
  } else {
    // NIGHT / MIDNIGHT
    skyGrad.addColorStop(0.0, '#020617');
    skyGrad.addColorStop(0.35, '#0f172a');
    skyGrad.addColorStop(0.72, '#1e293b');
    skyGrad.addColorStop(0.90, '#1e3a5f');
    skyGrad.addColorStop(1.0, '#0f172a');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, 2048, 1024);

  // Deterministic PRNG for stars & clouds
  let seed = key === 'DAY' ? 101 : key === 'MORNING' ? 202 : key === 'SUNSET' ? 303 : 404;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // 2. Nighttime Starfield & Milky Way Band
  if (key === 'NIGHT') {
    // Soft diagonal Milky Way nebula glow
    ctx.save();
    ctx.translate(1024, 240);
    ctx.rotate(-0.22);
    const mwGrad = ctx.createRadialGradient(0, 0, 20, 0, 0, 720);
    mwGrad.addColorStop(0, 'rgba(147, 197, 253, 0.16)');
    mwGrad.addColorStop(0.5, 'rgba(167, 139, 250, 0.08)');
    mwGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = mwGrad;
    ctx.fillRect(-800, -180, 1600, 360);
    ctx.restore();

    // 700 twinkling stars above the horizon
    for (let i = 0; i < 700; i++) {
      const sx = rand() * 2048;
      const sy = rand() * 465;
      const r = 0.6 + rand() * 1.8;
      const alpha = 0.35 + rand() * 0.65;
      const tint = i % 7 === 0 ? `rgba(186, 230, 253, ${alpha})` : i % 11 === 0 ? `rgba(254, 240, 138, ${alpha})` : `rgba(255, 255, 255, ${alpha})`;
      ctx.fillStyle = tint;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();

      // Star cross-flare on brightest stars
      if (r > 2.0) {
        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.6})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sx - 5, sy);
        ctx.lineTo(sx + 5, sy);
        ctx.moveTo(sx, sy - 5);
        ctx.lineTo(sx, sy + 5);
        ctx.stroke();
      }
    }
  }

  // 3. Sun Disc / Corona or Luminous Full Moon
  const celestialX = key === 'MORNING' ? 480 : key === 'DAY' ? 880 : key === 'SUNSET' ? 1480 : 1240;
  const celestialY = key === 'MORNING' ? 390 : key === 'DAY' ? 240 : key === 'SUNSET' ? 435 : 250;

  if (key === 'NIGHT') {
    // Outer lunar halo
    const halo = ctx.createRadialGradient(celestialX, celestialY, 8, celestialX, celestialY, 110);
    halo.addColorStop(0, 'rgba(224, 242, 254, 0.42)');
    halo.addColorStop(0.35, 'rgba(147, 197, 253, 0.14)');
    halo.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(celestialX, celestialY, 110, 0, Math.PI * 2);
    ctx.fill();

    // Moon disc
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(celestialX, celestialY, 18, 0, Math.PI * 2);
    ctx.fill();

    // Subtle lunar maria craters
    ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.beginPath();
    ctx.arc(celestialX - 5, celestialY - 4, 5, 0, Math.PI * 2);
    ctx.arc(celestialX + 6, celestialY + 4, 4, 0, Math.PI * 2);
    ctx.arc(celestialX - 2, celestialY + 7, 3, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Solar atmospheric corona
    const outerRadius = key === 'SUNSET' ? 185 : 145;
    const corona = ctx.createRadialGradient(celestialX, celestialY, 10, celestialX, celestialY, outerRadius);
    if (key === 'SUNSET') {
      corona.addColorStop(0.0, 'rgba(255, 255, 255, 0.95)');
      corona.addColorStop(0.15, 'rgba(254, 240, 138, 0.75)');
      corona.addColorStop(0.45, 'rgba(249, 115, 22, 0.32)');
      corona.addColorStop(1.0, 'rgba(249, 115, 22, 0)');
    } else if (key === 'MORNING') {
      corona.addColorStop(0.0, 'rgba(255, 255, 255, 0.94)');
      corona.addColorStop(0.18, 'rgba(254, 243, 199, 0.68)');
      corona.addColorStop(0.5, 'rgba(251, 146, 60, 0.24)');
      corona.addColorStop(1.0, 'rgba(251, 146, 60, 0)');
    } else {
      corona.addColorStop(0.0, 'rgba(255, 255, 255, 0.95)');
      corona.addColorStop(0.18, 'rgba(254, 249, 195, 0.65)');
      corona.addColorStop(0.5, 'rgba(186, 230, 253, 0.22)');
      corona.addColorStop(1.0, 'rgba(186, 230, 253, 0)');
    }
    ctx.fillStyle = corona;
    ctx.beginPath();
    ctx.arc(celestialX, celestialY, outerRadius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(celestialX, celestialY, key === 'SUNSET' ? 19 : 15, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. High-Altitude Wispy Cirrus Clouds
  const cirrusColor =
    key === 'DAY'
      ? 'rgba(255, 255, 255, 0.28)'
      : key === 'MORNING'
      ? 'rgba(255, 237, 213, 0.30)'
      : key === 'SUNSET'
      ? 'rgba(253, 186, 116, 0.28)'
      : 'rgba(148, 163, 184, 0.08)';

  ctx.strokeStyle = cirrusColor;
  for (let c = 0; c < 32; c++) {
    const cx = rand() * 2048;
    const cy = 140 + rand() * 160;
    const clen = 80 + rand() * 140;
    ctx.lineWidth = 3 + rand() * 5;
    ctx.lineCap = 'round';
    for (const wrapX of [0, -2048, 2048]) {
      ctx.beginPath();
      ctx.moveTo(cx + wrapX, cy);
      ctx.quadraticCurveTo(cx + wrapX + clen * 0.5, cy - 6, cx + wrapX + clen, cy + 3);
      ctx.stroke();
    }
  }

  // 5. Layered Stratocumulus & Cumulus Horizon Cloud Banks
  const cloudTopColor =
    key === 'DAY'
      ? 'rgba(255, 255, 255, 0.68)'
      : key === 'MORNING'
      ? 'rgba(255, 247, 237, 0.66)'
      : key === 'SUNSET'
      ? 'rgba(254, 215, 170, 0.62)'
      : 'rgba(51, 65, 85, 0.32)';

  const cloudBaseColor =
    key === 'DAY'
      ? 'rgba(186, 230, 253, 0.45)'
      : key === 'MORNING'
      ? 'rgba(254, 215, 170, 0.42)'
      : key === 'SUNSET'
      ? 'rgba(190, 24, 93, 0.32)'
      : 'rgba(15, 23, 42, 0.35)';

  const numCloudClusters = 26;
  for (let i = 0; i < numCloudClusters; i++) {
    const baseCx = (i / numCloudClusters) * 2048 + (rand() - 0.5) * 60;
    const baseCy = 290 + rand() * 140;
    const clusterScale = 0.40 + rand() * 0.34;

    for (const wrapX of [0, -2048, 2048]) {
      const cx = baseCx + wrapX;
      if (cx < -200 || cx > 2248) continue;

      ctx.save();
      ctx.translate(cx, baseCy);
      ctx.scale(1.65, 0.62); // Flattened natural stratocumulus profile

      // Cloud underside shadow
      ctx.fillStyle = cloudBaseColor;
      for (let p = -2; p <= 2; p++) {
        const px = p * 28 * clusterScale;
        const py = 8 * clusterScale + Math.abs(p) * 2;
        const pr = (26 - Math.abs(p) * 4) * clusterScale;
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }

      // Sunlit cumulus domes
      ctx.fillStyle = cloudTopColor;
      const puffs = [
        [-42, 3, 22],
        [-20, -9, 28],
        [3, -15, 32],
        [26, -8, 26],
        [44, 4, 20],
      ];
      for (const [ox, oy, or] of puffs) {
        ctx.beginPath();
        ctx.arc(ox * clusterScale, oy * clusterScale, or * clusterScale, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.userData.isSharedResource = true;
  cachedSkyTextures.set(key, tex);
  return tex;
}

/**
 * Builds a 360° Atmospheric Skybox Dome that ignores scene distance fog so the sky, clouds,
 * sun, moon, and stars remain crystal clear above the mountains and city skyline.
 */
export function buildAtmosphericSkybox(initialPreset: SkyPreset = 'DAY', radius: number = 285): THREE.Mesh {
  const geo = new THREE.SphereGeometry(radius, 48, 28);
  const mat = new THREE.MeshBasicMaterial({
    map: getSkyDomeTexture(initialPreset),
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'AtmosphericSkyboxDome';
  mesh.renderOrder = -10;
  return mesh;
}

/**
 * Updates an existing Skybox Dome's texture and optional weather tint when the Time of Day or Weather changes
 */
export function updateAtmosphericSkybox(
  skyboxMesh: THREE.Mesh | null,
  preset: SkyPreset,
  skyboxTintHex: number = 0xffffff
): void {
  if (!skyboxMesh) return;
  const mat = skyboxMesh.material as THREE.MeshBasicMaterial;
  if (!mat) return;
  mat.map = getSkyDomeTexture(preset);
  mat.color.setHex(skyboxTintHex);
}

/**
 * Builds a large, high-detail Textured Grass Meadow Ground Plane outside the town boundary
 */
export function buildTexturedGroundPlane(size: number = 520, repeatCount: number = 78, tintColor: number = 0x86efac): {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
} {
  const baseGrass = getLawnGrassTexture();
  const grassTex = baseGrass.clone();
  grassTex.userData = {};
  grassTex.wrapS = THREE.RepeatWrapping;
  grassTex.wrapT = THREE.RepeatWrapping;
  grassTex.repeat.set(repeatCount, repeatCount);
  grassTex.needsUpdate = true;

  const baseBump = getGrassBumpMap();
  const bumpTex = baseBump.clone();
  bumpTex.userData = {};
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.repeat.set(repeatCount * 1.25, repeatCount * 1.25);
  bumpTex.needsUpdate = true;

  const material = new THREE.MeshStandardMaterial({
    color: tintColor,
    map: grassTex,
    bumpMap: bumpTex,
    bumpScale: 0.035,
    roughness: 0.88,
    metalness: 0.02,
  });

  const geo = new THREE.PlaneGeometry(size, size);
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'TexturedOuterGrassGround';
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.015;
  mesh.receiveShadow = true;

  return { mesh, material };
}

/**
 * High-Resolution Procedural Skyscraper Curtain-Wall Window Grid Texture (1024x1024 Day & Night Emissive).
 * Depicts a 16-column by 16-floor (24m x 32m physical tile) modern Japanese office curtain wall
 * with anodized aluminum spandrel beams, structural piers, window mullions, subtle sky reflection gradients,
 * interior office blind variations, and a mechanical louver floor.
 */
function getSkyscraperTextures(): { dayMap: THREE.CanvasTexture; nightEmissiveMap: THREE.CanvasTexture } {
  if (cachedSkyscraperDayTex && cachedSkyscraperNightTex) {
    return { dayMap: cachedSkyscraperDayTex, nightEmissiveMap: cachedSkyscraperNightTex };
  }
  if (typeof document === 'undefined') {
    const dummy = new THREE.Texture() as unknown as THREE.CanvasTexture;
    dummy.userData.isSharedResource = true;
    return { dayMap: dummy, nightEmissiveMap: dummy };
  }

  const W = 1024;
  const H = 1024;

  // Day curtain-wall facade
  const dayCanvas = document.createElement('canvas');
  dayCanvas.width = W;
  dayCanvas.height = H;
  const dCtx = dayCanvas.getContext('2d')!;
  dCtx.fillStyle = '#1e293b';
  dCtx.fillRect(0, 0, W, H);

  // Night emissive window mask
  const nightCanvas = document.createElement('canvas');
  nightCanvas.width = W;
  nightCanvas.height = H;
  const nCtx = nightCanvas.getContext('2d')!;
  nCtx.fillStyle = '#000000';
  nCtx.fillRect(0, 0, W, H);

  const cols = 16; // 1.5m window bay width -> 24m total repeat width
  const rows = 16; // 2.0m story height -> 32m total repeat height
  const cw = W / cols; // 64px per bay
  const rh = H / rows; // 64px per floor

  let seed = 7331;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let r = 0; r < rows; r++) {
    const y0 = r * rh;
    const isMechanicalFloor = r === 7; // Mid-tower refuge / HVAC louver level

    // Horizontal architectural spandrel slab & shadow line at top of each floor
    const spandrelH = 14;
    const spandrelGrad = dCtx.createLinearGradient(0, y0, 0, y0 + spandrelH);
    spandrelGrad.addColorStop(0.0, '#0f172a');
    spandrelGrad.addColorStop(0.25, '#334155');
    spandrelGrad.addColorStop(0.85, '#475569');
    spandrelGrad.addColorStop(1.0, '#1e293b');
    dCtx.fillStyle = spandrelGrad;
    dCtx.fillRect(0, y0, W, spandrelH);

    // Crisp aluminum sill trim line
    dCtx.fillStyle = '#64748b';
    dCtx.fillRect(0, y0 + spandrelH - 2, W, 2);

    // Suite-level nighttime lighting coherence (offices light up in multi-window runs)
    let suiteLit = rand() < 0.62;
    let suiteTint = '#fef08a';

    for (let c = 0; c < cols; c++) {
      if (c % 3 === 0) {
        suiteLit = rand() < 0.64;
        const tRoll = rand();
        suiteTint =
          tRoll < 0.45
            ? '#fef08a' // Warm LED office white
            : tRoll < 0.75
            ? '#fde68a' // Golden halogen warm
            : tRoll < 0.92
            ? '#e0f2fe' // Cool daylight fluorescent
            : '#fed7aa'; // Executive amber
      }

      const x0 = c * cw;
      const isStructuralColumn = c % 4 === 0;
      const leftMargin = isStructuralColumn ? 7 : 4;
      const rightMargin = 4;
      const paneX = x0 + leftMargin;
      const paneY = y0 + spandrelH + 2;
      const paneW = cw - leftMargin - rightMargin;
      const paneH = rh - spandrelH - 4;

      if (isMechanicalFloor) {
        // Horizontal architectural HVAC intake louvers on mechanical floor
        dCtx.fillStyle = '#1e293b';
        dCtx.fillRect(paneX, paneY, paneW, paneH);
        dCtx.fillStyle = '#334155';
        for (let ly = paneY + 3; ly < paneY + paneH - 3; ly += 6) {
          dCtx.fillRect(paneX + 2, ly, paneW - 4, 3);
        }
        continue;
      }

      // Daylight curtain-wall insulated glass unit (IGU) with sky reflection gradient
      const roll = rand();
      const glassGrad = dCtx.createLinearGradient(paneX, paneY, paneX + paneW * 0.5, paneY + paneH);
      if (roll < 0.35) {
        glassGrad.addColorStop(0.0, '#93c5fd');
        glassGrad.addColorStop(0.55, '#60a5fa');
        glassGrad.addColorStop(1.0, '#1e3a8a');
      } else if (roll < 0.72) {
        glassGrad.addColorStop(0.0, '#7dd3fc');
        glassGrad.addColorStop(0.5, '#38bdf8');
        glassGrad.addColorStop(1.0, '#1e293b');
      } else {
        glassGrad.addColorStop(0.0, '#64748b');
        glassGrad.addColorStop(0.5, '#475569');
        glassGrad.addColorStop(1.0, '#0f172a');
      }
      dCtx.fillStyle = glassGrad;
      dCtx.fillRect(paneX, paneY, paneW, paneH);

      // Subtle interior venetian blind / ceiling drop highlight in upper third of pane
      if (rand() < 0.45) {
        const blindH = Math.floor(paneH * (0.22 + rand() * 0.25));
        dCtx.fillStyle = 'rgba(226, 232, 240, 0.24)';
        dCtx.fillRect(paneX + 2, paneY + 2, paneW - 4, blindH);
      }

      // Center vertical transom sub-mullion inside each double-glazed bay
      dCtx.fillStyle = 'rgba(15, 23, 42, 0.55)';
      dCtx.fillRect(paneX + Math.floor(paneW / 2) - 1, paneY, 2, paneH);

      // Specular glass edge highlight (top and left inner frame)
      dCtx.fillStyle = 'rgba(224, 242, 254, 0.28)';
      dCtx.fillRect(paneX, paneY, paneW, 2);
      dCtx.fillRect(paneX, paneY, 2, paneH);

      // Nighttime lit office window with realistic ceiling glow & desk silhouette
      if (suiteLit && rand() < 0.86) {
        nCtx.fillStyle = suiteTint;
        nCtx.fillRect(paneX + 1, paneY + 1, paneW - 2, paneH - 2);
        // Dark lower sill desk/partition silhouette for depth
        nCtx.fillStyle = 'rgba(15, 23, 42, 0.35)';
        nCtx.fillRect(paneX + 1, paneY + paneH - 9, paneW - 2, 8);
        // Sub-mullion bar in night mask
        nCtx.fillStyle = '#000000';
        nCtx.fillRect(paneX + Math.floor(paneW / 2) - 1, paneY, 2, paneH);
      }
    }
  }

  // Vertical structural mega-columns every 4 bays (6.0m spacing)
  for (let c = 0; c < cols; c += 4) {
    const x0 = c * cw;
    const colGrad = dCtx.createLinearGradient(x0, 0, x0 + 7, 0);
    colGrad.addColorStop(0.0, '#0f172a');
    colGrad.addColorStop(0.5, '#64748b');
    colGrad.addColorStop(1.0, '#1e293b');
    dCtx.fillStyle = colGrad;
    dCtx.fillRect(x0, 0, 7, H);
  }

  cachedSkyscraperDayTex = new THREE.CanvasTexture(dayCanvas);
  cachedSkyscraperDayTex.wrapS = THREE.RepeatWrapping;
  cachedSkyscraperDayTex.wrapT = THREE.RepeatWrapping;
  cachedSkyscraperDayTex.colorSpace = THREE.SRGBColorSpace;
  cachedSkyscraperDayTex.anisotropy = 8;
  cachedSkyscraperDayTex.userData.isSharedResource = true;

  cachedSkyscraperNightTex = new THREE.CanvasTexture(nightCanvas);
  cachedSkyscraperNightTex.wrapS = THREE.RepeatWrapping;
  cachedSkyscraperNightTex.wrapT = THREE.RepeatWrapping;
  cachedSkyscraperNightTex.colorSpace = THREE.SRGBColorSpace;
  cachedSkyscraperNightTex.anisotropy = 8;
  cachedSkyscraperNightTex.userData.isSharedResource = true;

  return { dayMap: cachedSkyscraperDayTex, nightEmissiveMap: cachedSkyscraperNightTex };
}

/**
 * Creates a BoxGeometry for a horizon skyscraper with physical-meter UV scaling so every
 * window bay is a crisp, uniformly proportioned 1.5m x 2.0m story regardless of tower width or height,
 * and remaps the top/bottom roof faces to a dark spandrel strip so roofs never show window grids.
 */
function createSkyscraperBoxGeometry(w: number, h: number, d: number, uvPhase: number = 0): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  if (!uv) return geo;

  // 1.0 UV tile = 24m horizontal (16 bays * 1.5m) x 32m vertical (16 stories * 2.0m)
  const tileW = 24.0;
  const tileH = 32.0;
  const uSpanX = Math.max(1, Math.round((w / tileW) * 16)) / 16;
  const uSpanZ = Math.max(1, Math.round((d / tileW) * 16)) / 16;
  const vSpanY = Math.max(1, Math.round((h / tileH) * 16)) / 16;
  const uOffset = ((uvPhase * 3) % 16) / 16;

  // BoxGeometry face order: 0:+X (depth d), 1:-X (depth d), 2:+Y (top), 3:-Y (bottom), 4:+Z (width w), 5:-Z (width w)
  for (let face = 0; face < 6; face++) {
    const base = face * 4;
    if (face === 2 || face === 3) {
      // Top & bottom faces: clamp to a solid dark spandrel pixel near top of texture
      for (let i = 0; i < 4; i++) {
        uv.setXY(base + i, 0.02, 0.995);
      }
    } else {
      const uSpan = face === 0 || face === 1 ? uSpanZ : uSpanX;
      for (let i = 0; i < 4; i++) {
        const u0 = uv.getX(base + i);
        const v0 = uv.getY(base + i);
        uv.setXY(base + i, uOffset + u0 * uSpan, v0 * vSpanY);
      }
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Creates a cylindrical/octagonal skyscraper geometry with physical-meter UV scaling around its circumference
 * and dark spandrel roof caps.
 */
function createSkyscraperCylinderGeometry(
  rTop: number,
  rBot: number,
  h: number,
  radialSegments: number = 8
): THREE.CylinderGeometry {
  const geo = new THREE.CylinderGeometry(rTop, rBot, h, radialSegments);
  const uv = geo.attributes.uv;
  const norm = geo.attributes.normal;
  if (!uv || !norm) return geo;

  const avgCircumference = Math.PI * (rTop + rBot);
  const uSpan = Math.max(1, Math.round((avgCircumference / 24.0) * 16)) / 16;
  const vSpan = Math.max(1, Math.round((h / 32.0) * 16)) / 16;

  for (let i = 0; i < uv.count; i++) {
    if (Math.abs(norm.getY(i)) > 0.85) {
      uv.setXY(i, 0.02, 0.995);
    } else {
      uv.setXY(i, uv.getX(i) * uSpan, uv.getY(i) * vSpan);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Returns the exact ray distance from the origin along angle `angle` (radians in XZ plane)
 * to a rounded square of half-extent `halfExtent` and corner radius `cornerRadius`.
 * Because the Minkowski offset of a rounded square `(H, R)` by Euclidean distance `M` is
 * `(H + M, R + M)`, placing objects at `getRoundedSquareRadiusAtAngle(a, H + M, R + M)`
 * guarantees exact Euclidean clearance `>= M` on both straight edges and rounded corners.
 */
export function getRoundedSquareRadiusAtAngle(
  angle: number,
  halfExtent: number,
  cornerRadius: number
): number {
  const r = Math.max(0, Math.min(cornerRadius, halfExtent));
  const ca = Math.abs(Math.cos(angle));
  const sa = Math.abs(Math.sin(angle));
  const maxComp = Math.max(ca, sa);
  if (maxComp < 1e-6) return halfExtent;
  const tSide = halfExtent / maxComp;
  if (r <= 1e-6) return tSide;
  const c = Math.max(0, halfExtent - r);
  const px = ca * tSide;
  const pz = sa * tSide;
  if (px <= c || pz <= c) return tSide;
  const b = c * (ca + sa);
  const disc = Math.max(0, b * b - (2 * c * c - r * r));
  return b + Math.sqrt(disc);
}

/**
 * Signed Euclidean distance outside a rounded square centered at the origin with half-extent
 * `halfExtent` and corner radius `cornerRadius` (negative inside, positive outside).
 */
export function signedDistanceOutsideRoundedSquare(
  x: number,
  z: number,
  halfExtent: number,
  cornerRadius: number
): number {
  const r = Math.max(0, Math.min(cornerRadius, halfExtent));
  const c = halfExtent - r;
  const ax = Math.abs(x);
  const az = Math.abs(z);
  const qx = ax - c;
  const qz = az - c;
  if (qx > 0 && qz > 0) {
    return Math.hypot(qx, qz) - r;
  }
  return Math.max(ax, az) - halfExtent;
}

/**
 * Builds the 360° Perimeter Scenery outside the town/studio boundary:
 * - Outer Meadow Belt with fitted *Ishigaki* boundary wall, country fences, rolling grassy mounds & Sakura/Pine/Ginkgo tree groves
 * - Distant Metropolitan City Skyline on the East/North-East horizon with lit skyscrapers, Tokyo Tower observation spire & suspension bridge
 * - Layered Japanese Alps Mountain Ranges & Snow-Capped Mount Fuji (*Fujisan*) on the North-West, West & South horizons
 * - Floating 3D horizon clouds
 */
export function buildPerimeterScenery(options: {
  boundaryHalfSize?: number;
  includeBoundaryFence?: boolean;
  includeRoadBarricades?: boolean;
  lowPower?: boolean;
} = {}): THREE.Group {
  const {
    boundaryHalfSize = 40.5,
    includeBoundaryFence = true,
    includeRoadBarricades = true,
    lowPower = false,
  } = options;

  const isExpanded = boundaryHalfSize > 50;
  const hasPerimeterRailway = isExpanded && !includeRoadBarricades;
  const outerEnvelopeHalf = isExpanded ? OUTER_TRACK_HALF : boundaryHalfSize;
  const outerEnvelopeCornerR = isExpanded ? OUTER_CORNER_RADIUS : 0;
  const shinkansenRadius = isExpanded ? 122 : 96;
  const shinkansenStartAngle = -0.92;
  const shinkansenEndAngle = -0.26;

  const scenery = new THREE.Group();
  scenery.name = 'PerimeterVistaScenery';

  // Materials
  const stoneTex = getIshigakiStoneTexture();
  const boundaryStoneMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    map: stoneTex,
    roughness: 0.85,
  });
  const copingStoneMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.72 });
  const woodFenceMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
  const barricadeRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
  const barricadeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  const coneOrangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 });
  const hazardYellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
  const darkIronMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.6 });
  const brickPierMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.8 });
  const warmLanternMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfde047,
    emissiveIntensity: 1.2,
    roughness: 0.2,
  });
  const shrubMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.9 });
  const grassHillMat = new THREE.MeshStandardMaterial({
    color: 0x65a30d,
    map: getLawnGrassTexture(),
    bumpMap: getGrassBumpMap(),
    bumpScale: 0.025,
    roughness: 0.88,
  });
  grassHillMat.userData.batchUnique = true;

  const foothillMat = new THREE.MeshStandardMaterial({
    color: 0x14532d,
    roughness: 0.92,
    flatShading: true,
  });
  const foothillRidgeMat = new THREE.MeshStandardMaterial({
    color: 0x166534,
    roughness: 0.90,
    flatShading: true,
  });
  const midMountainMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.86,
    flatShading: true,
  });
  const fujiSlopeMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a8a,
    roughness: 0.82,
    flatShading: true,
  });
  const snowCapMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.4,
    metalness: 0.05,
    flatShading: true,
  });
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.95,
    transparent: true,
    opacity: 0.72,
  });
  cloudMat.userData.batchGlobal = true;

  const { dayMap, nightEmissiveMap } = getSkyscraperTextures();
  const skyscraperMatA = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    map: dayMap,
    emissive: new THREE.Color(0xfef08a),
    emissiveMap: nightEmissiveMap,
    emissiveIntensity: 0.18,
    roughness: 0.3,
    metalness: 0.45,
  });
  skyscraperMatA.userData.batchUnique = true;
  const skyscraperMatB = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    map: dayMap,
    emissive: new THREE.Color(0xfde68a),
    emissiveMap: nightEmissiveMap,
    emissiveIntensity: 0.18,
    roughness: 0.22,
    metalness: 0.55,
  });
  skyscraperMatB.userData.batchUnique = true;
  const towerRedMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0x991b1b,
    emissiveIntensity: 0.25,
    roughness: 0.4,
    metalness: 0.35,
  });
  const towerWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.35,
    metalness: 0.3,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xff0000,
    emissive: 0xff2222,
    emissiveIntensity: 1.4,
  });
  beaconMat.userData.batchUnique = true;

  // Store emissive materials on userData for instant day/night switching
  scenery.userData.skyscraperMats = [skyscraperMatA, skyscraperMatB];
  scenery.userData.beaconMat = beaconMat;
  scenery.userData.grassHillMat = grassHillMat;

  // ============================================================================
  // 1. TOWN BOUNDARY STONE EMBANKMENT CURB, FENCE POSTS, BARRICADES & GATEWAYS
  // ============================================================================
  if (includeBoundaryFence) {
    const B = hasPerimeterRailway ? 71.2 : boundaryHalfSize;
    // Road openings at perimeter (12m grand boulevard in center + 6m side streets)
    // When the perimeter railway wraps the town, omit the 4 corner fence segments ([-B, -66.2], [66.2, B])
    // so curbs/rails never cross the curved inner railway track arcs.
    const wallSegments: Array<[number, number]> = hasPerimeterRailway
      ? [
          [-59.8, -36.2],
          [-29.8, -6.8],
          [6.8, 29.8],
          [36.2, 59.8],
        ]
      : isExpanded
      ? [
          [-B, -66.2],
          [-59.8, -36.2],
          [-29.8, -6.8],
          [6.8, 29.8],
          [36.2, 59.8],
          [66.2, B],
        ]
      : [
          [-B, -33.2],
          [-26.8, -3.2],
          [3.2, 26.8],
          [33.2, B],
        ];

    wallSegments.forEach(([s0, s1]) => {
      const segLen = s1 - s0;
      const mid = (s0 + s1) / 2;

      // North (-Z) & South (+Z) boundary embankment walls + stone coping + twin rails + posts
      [-B, B].forEach((zPos) => {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.52, 0.55), boundaryStoneMat);
        curb.position.set(mid, 0.26, zPos);
        curb.receiveShadow = true;
        const coping = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.08, 0.08, 0.64), copingStoneMat);
        coping.position.set(mid, 0.54, zPos);
        const railTop = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.08, 0.10), woodFenceMat);
        railTop.position.set(mid, 0.94, zPos);
        const railLow = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.06, 0.08), woodFenceMat);
        railLow.position.set(mid, 0.72, zPos);
        scenery.add(curb, coping, railTop, railLow);

        const postStep = 3.0;
        for (let px = s0 + 0.4; px <= s1 - 0.3; px += postStep) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 0.12), darkIronMat);
          post.position.set(px, 0.78, zPos);
          scenery.add(post);
        }
        if (!lowPower && !hasPerimeterRailway) {
          const outZ = zPos < 0 ? zPos - 0.65 : zPos + 0.65;
          for (let sx = s0 + 2.5; sx <= s1 - 2.0; sx += 7.5) {
            const shrub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), shrubMat);
            shrub.scale.set(1.3, 0.75, 0.9);
            shrub.position.set(sx, 0.22, outZ);
            scenery.add(shrub);
          }
        }
      });

      // West (-X) & East (+X) boundary embankment walls + stone coping + twin rails + posts
      [-B, B].forEach((xPos) => {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.52, segLen), boundaryStoneMat);
        curb.position.set(xPos, 0.26, mid);
        curb.receiveShadow = true;
        const coping = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.08, segLen + 0.08), copingStoneMat);
        coping.position.set(xPos, 0.54, mid);
        const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, segLen), woodFenceMat);
        railTop.position.set(xPos, 0.94, mid);
        const railLow = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, segLen), woodFenceMat);
        railLow.position.set(xPos, 0.72, mid);
        scenery.add(curb, coping, railTop, railLow);

        const postStep = 3.0;
        for (let pz = s0 + 0.4; pz <= s1 - 0.3; pz += postStep) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 0.12), darkIronMat);
          post.position.set(xPos, 0.78, pz);
          scenery.add(post);
        }
        if (!lowPower && !hasPerimeterRailway) {
          const outX = xPos < 0 ? xPos - 0.65 : xPos + 0.65;
          for (let sz = s0 + 2.5; sz <= s1 - 2.0; sz += 7.5) {
            const shrub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), shrubMat);
            shrub.scale.set(0.9, 0.75, 1.3);
            shrub.position.set(outX, 0.22, sz);
            scenery.add(shrub);
          }
        }
      });
    });

    // Helper: Japanese Red-and-White A-Frame Road-End Barricade + Cones + Solar Beacon
    const buildRoadEndBarricade = (wx: number, wz: number, rotY: number) => {
      const bg = new THREE.Group();
      bg.position.set(wx, 0.05, wz);
      bg.rotation.y = rotY;

      // Twin A-frame barricades spanning 4.2m road width
      [-1.15, 1.15].forEach((bx) => {
        const legL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.92, 0.08), barricadeWhiteMat);
        legL.position.set(bx - 0.75, 0.44, 0.14);
        legL.rotation.x = -0.18;
        const legR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.92, 0.08), barricadeWhiteMat);
        legR.position.set(bx + 0.75, 0.44, -0.14);
        legR.rotation.x = 0.18;
        const barRed = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.18, 0.07), barricadeRedMat);
        barRed.position.set(bx, 0.72, 0);
        const barWhite = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.185, 0.075), barricadeWhiteMat);
        barWhite.position.set(bx, 0.72, 0);
        bg.add(legL, legR, barRed, barWhite);
      });

      // Center Yellow-Black Dead-End Chevron Reflector Board + Solar Beacon
      const boardPost = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.15, 6), darkIronMat);
      boardPost.position.set(0, 0.58, 0);
      const chevronBoard = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.34, 0.05), hazardYellowMat);
      chevronBoard.position.set(0, 0.95, 0);
      const chevronStripe = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.35, 0.055), darkIronMat);
      chevronStripe.position.set(0, 0.95, 0);
      const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.10, 8), warmLanternMat);
      beacon.position.set(0, 1.18, 0);
      bg.add(boardPost, chevronBoard, chevronStripe, beacon);

      // Flanking Orange Safety Cones with White Reflective Collars
      [-2.1, 2.1].forEach((cx) => {
        const coneBase = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.34), coneOrangeMat);
        coneBase.position.set(cx, 0.02, 0.25);
        const coneBody = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.52, 8), coneOrangeMat);
        coneBody.position.set(cx, 0.28, 0.25);
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.095, 0.12, 8), barricadeWhiteMat);
        collar.position.set(cx, 0.30, 0.25);
        bg.add(coneBase, coneBody, collar);
      });

      scenery.add(bg);
    };

    // 16 Side-Street Perimeter Road-End Barricades & 4 Grand Boulevard Gateways
    // (Omitted when the full perimeter railway + 20 fumikiri level crossings replace them!)
    if (includeRoadBarricades) {
      const sideStreetOffsets = isExpanded ? [-63, -33, 33, 63] : [-30, 30];
      sideStreetOffsets.forEach((coord) => {
        buildRoadEndBarricade(coord, -B + 0.35, 0);
        buildRoadEndBarricade(coord, B - 0.35, Math.PI);
        buildRoadEndBarricade(-B + 0.35, coord, Math.PI / 2);
        buildRoadEndBarricade(B - 0.35, coord, -Math.PI / 2);
      });

      // 4 Grand Boulevard Town Welcome Gateway Piers + Removable Traffic Bollards
      const buildBoulevardGateway = (wx: number, wz: number, rotY: number) => {
        const gw = new THREE.Group();
        gw.position.set(wx, 0, wz);
        gw.rotation.y = rotY;

        [-5.1, 5.1].forEach((px) => {
          const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.45, 1.1), copingStoneMat);
          base.position.set(px, 0.225, 0);
          const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.85, 0.85), brickPierMat);
          shaft.position.set(px, 1.375, 0);
          const cap = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.16, 1.05), copingStoneMat);
          cap.position.set(px, 2.38, 0);
          const globe = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), warmLanternMat);
          globe.position.set(px, 2.66, 0);
          const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.32, 0.04), darkIronMat);
          plaque.position.set(px, 1.55, 0.44);
          gw.add(base, shaft, cap, globe, plaque);
        });

        // Sleek white/red removable traffic bollards across the asphalt boundary
        [-3.4, -1.7, 0, 1.7, 3.4].forEach((bx) => {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.78, 8), barricadeWhiteMat);
          post.position.set(bx, 0.44, 0);
          const band = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 8), barricadeRedMat);
          band.position.set(bx, 0.68, 0);
          gw.add(post, band);
        });

        scenery.add(gw);
      };

      buildBoulevardGateway(0, -B + 0.35, 0);
      buildBoulevardGateway(0, B - 0.35, Math.PI);
      buildBoulevardGateway(-B + 0.35, 0, Math.PI / 2);
      buildBoulevardGateway(B - 0.35, 0, -Math.PI / 2);
    }
  }

  // ============================================================================
  // 2. OUTER MEADOW ROLLING HILLOCKS & COUNTRYSIDE TREE BELT
  // ============================================================================
  const treeBarkMat = new THREE.MeshStandardMaterial({
    color: 0x6b4226,
    map: getTreeBarkAlbedoMap(),
    normalMap: getTreeBarkNormalMap(),
    normalScale: new THREE.Vector2(0.5, 0.5),
    vertexColors: true,
    roughness: 0.9,
  });
  const treeFoliageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: getTreeFoliageAlbedoMap(),
    vertexColors: true,
    roughness: 0.84,
    metalness: 0.0,
  });
  treeFoliageMat.userData = { isTreeFoliage: true };
  const treeShadowMat = new THREE.MeshBasicMaterial({
    map: getSharedContactShadowTexture(),
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  // Rolling grassy meadow mounds outside the 4 sides of town
  const hillConfigs = isExpanded
    ? [
        { x: -116, z: -112, rx: 18, ry: 2.2, rz: 14 },
        { x: 0, z: -118, rx: 24, ry: 2.4, rz: 13 },
        { x: 112, z: -124, rx: 16, ry: 2.0, rz: 14 },
        { x: -118, z: 0, rx: 14, ry: 2.4, rz: 22 },
        { x: -116, z: 112, rx: 18, ry: 2.3, rz: 16 },
        { x: 0, z: 118, rx: 22, ry: 2.1, rz: 13 },
        { x: 116, z: 112, rx: 17, ry: 2.0, rz: 15 },
        { x: 118, z: 16, rx: 12, ry: 1.8, rz: 18 },
      ]
    : [
        { x: -64, z: -62, rx: 18, ry: 2.2, rz: 14 },
        { x: 0, z: -68, rx: 24, ry: 2.4, rz: 13 },
        { x: 64, z: -62, rx: 16, ry: 2.0, rz: 14 },
        { x: -68, z: 0, rx: 14, ry: 2.4, rz: 22 },
        { x: -64, z: 62, rx: 18, ry: 2.3, rz: 16 },
        { x: 0, z: 68, rx: 22, ry: 2.1, rz: 13 },
        { x: 64, z: 62, rx: 17, ry: 2.0, rz: 15 },
        { x: 68, z: 12, rx: 12, ry: 1.8, rz: 18 },
      ];

  const moundGeo = new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
  for (const h of hillConfigs) {
    const mound = new THREE.Mesh(moundGeo, grassHillMat);
    mound.position.set(h.x, -0.05, h.z);
    mound.scale.set(h.rx, h.ry, h.rz);
    mound.receiveShadow = true;
    scenery.add(mound);
  }

  // Countryside Trees along the outer meadow belt (conformal rounded-square offset outside railway & road exits)
  const numMeadowTrees = 48;
  const trunkGeo = buildSculptedTrunkGeometry({
    height: 2.65,
    baseRadius: 0.36,
    topRadius: 0.19,
    radialSegments: 7,
    branchCount: 3,
    includeBranches: true,
  });
  const pineGeo = buildScallopedPineCanopyGeometry({
    tiers: 4,
    baseRadius: 2.1,
    startY: 1.45,
    totalHeight: 4.5,
    lobeCount: 7,
    droop: 0.28,
    baseColorHex: 0x1e6b38,
  });
  const sakuraGeo = buildOrganicLobeCanopyGeometry(
    [
      { x: 0.0, y: 3.15, z: 0.0, rx: 2.1, ry: 1.4, rz: 2.05, detail: 1, tintShift: 0.96 },
      { x: 1.05, y: 3.45, z: 0.45, rx: 1.55, ry: 1.15, rz: 1.5, detail: 1, tintShift: 1.03 },
      { x: -1.0, y: 3.3, z: -0.45, rx: 1.45, ry: 1.08, rz: 1.4, detail: 1, tintShift: 0.98 },
      { x: -0.15, y: 3.5, z: 0.95, rx: 1.3, ry: 1.0, rz: 1.3, detail: 1, tintShift: 1.01 },
      { x: 0.1, y: 4.15, z: -0.1, rx: 1.35, ry: 1.05, rz: 1.35, detail: 1, tintShift: 1.08 },
    ],
    { baseColorHex: 0xf9a8d4, minY: 1.7, maxY: 5.3, bottomShade: 0.68, topBoost: 1.14, bumpAmp: 0.14 }
  );
  // Fan-crowned Golden Ginkgo (replaces the old single yellow cone!)
  const ginkgoGeo = buildOrganicLobeCanopyGeometry(
    [
      { x: 0.0, y: 3.3, z: 0.0, rx: 1.6, ry: 1.55, rz: 1.55, detail: 1, tintShift: 0.94 },
      { x: 0.85, y: 3.9, z: 0.3, rx: 1.18, ry: 1.25, rz: 1.15, detail: 1, tintShift: 1.04 },
      { x: -0.82, y: 3.8, z: -0.32, rx: 1.12, ry: 1.2, rz: 1.12, detail: 1, tintShift: 1.01 },
      { x: 0.05, y: 4.7, z: 0.08, rx: 1.15, ry: 1.3, rz: 1.1, detail: 1, tintShift: 1.10 },
      { x: -0.1, y: 3.65, z: 0.8, rx: 1.05, ry: 1.1, rz: 1.02, detail: 1, tintShift: 1.0 },
    ],
    { baseColorHex: 0xf4c430, minY: 1.7, maxY: 6.1, bottomShade: 0.64, topBoost: 1.14, bumpAmp: 0.14 }
  );
  // Layered Japanese Momiji Maple
  const momijiGeo = buildOrganicLobeCanopyGeometry(
    [
      { x: 0.0, y: 2.95, z: 0.0, rx: 1.95, ry: 1.15, rz: 1.9, detail: 1, tintShift: 0.92 },
      { x: 0.95, y: 3.35, z: -0.35, rx: 1.45, ry: 0.95, rz: 1.4, detail: 1, tintShift: 1.04 },
      { x: -0.92, y: 3.2, z: 0.48, rx: 1.4, ry: 0.92, rz: 1.35, detail: 1, tintShift: 1.0 },
      { x: 0.05, y: 3.9, z: 0.05, rx: 1.35, ry: 0.95, rz: 1.3, detail: 1, tintShift: 1.10 },
    ],
    { baseColorHex: 0xdc3f26, minY: 1.7, maxY: 4.9, bottomShade: 0.62, topBoost: 1.16, bumpAmp: 0.15 }
  );
  const shadowDiscGeo = new THREE.PlaneGeometry(4.8, 4.8);
  shadowDiscGeo.rotateX(-Math.PI / 2);

  for (let i = 0; i < numMeadowTrees; i++) {
    const angle = (i / numMeadowTrees) * Math.PI * 2;
    const normAngle = angle > Math.PI ? angle - Math.PI * 2 : angle;
    const treeMargin = isExpanded ? 9.0 + ((i * 11) % 7) : 4.8 + ((i * 11) % 13);
    const dist = getRoundedSquareRadiusAtAngle(
      angle,
      outerEnvelopeHalf + treeMargin,
      outerEnvelopeCornerR + treeMargin
    );
    const tx = Math.cos(angle) * dist;
    const tz = Math.sin(angle) * dist;

    // Leave main road exits clear of trees
    if (isExpanded || includeBoundaryFence) {
      const isRoadExit = (v: number) => {
        const absV = Math.abs(v);
        return absV < 7.5 || Math.abs(absV - 30) < 4.5 || Math.abs(absV - 33) < 4.5 || Math.abs(absV - 63) < 4.5;
      };
      if (isRoadExit(tx) || isRoadExit(tz)) {
        continue;
      }
    }
    // Leave the elevated Shinkansen viaduct corridor clear of trees
    if (
      isExpanded &&
      normAngle >= shinkansenStartAngle - 0.05 &&
      normAngle <= shinkansenEndAngle + 0.05 &&
      Math.abs(dist - shinkansenRadius) < 5.0
    ) {
      continue;
    }

    const scale = 0.85 + ((i * 13) % 6) * 0.12;

    const tree = new THREE.Group();
    tree.position.set(tx, 0, tz);
    tree.rotation.y = (i * 1.618) % (Math.PI * 2);
    tree.scale.setScalar(scale);

    const trunk = new THREE.Mesh(trunkGeo, treeBarkMat);
    trunk.castShadow = false;
    tree.add(trunk);

    const canopyGeo =
      i % 4 === 0
        ? sakuraGeo
        : i % 5 === 0
        ? ginkgoGeo
        : i % 7 === 0
        ? momijiGeo
        : pineGeo;
    const canopy = new THREE.Mesh(canopyGeo, treeFoliageMat);
    canopy.castShadow = false;
    tree.add(canopy);

    const shadowDisc = new THREE.Mesh(shadowDiscGeo, treeShadowMat);
    shadowDisc.position.y = 0.025;
    tree.add(shadowDisc);

    scenery.add(tree);
  }

  // ============================================================================
  // 3. DISTANT METROPOLITAN CITY SKYLINE, TOKYO TOWER & BAY BRIDGE (East Horizon)
  // ============================================================================
  const skylineGroup = new THREE.Group();
  skylineGroup.name = 'DistantCitySkyline';

  // Place 26 high-rise towers strictly in the East / South-East sector (angles -0.52 rad to +0.92 rad)
  // across 5 distinct Japanese metropolitan high-rise architectural archetypes
  const numSkyscrapers = 26;
  const trimRoofMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.55 });
  const trimLightFrameMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.4 });
  const helipadYellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });

  const baseSkylineR = isExpanded ? 146 : 122;
  for (let i = 0; i < numSkyscrapers; i++) {
    const t = i / (numSkyscrapers - 1);
    const angle = -0.52 + t * 1.44; // Clean East horizon sector (+X)
    const tierOffset = (i % 3) * 14;
    const radius = baseSkylineR + tierOffset;
    const sx = Math.cos(angle) * radius;
    const sz = Math.sin(angle) * radius;

    const w = 7.2 + ((i * 7) % 6) * 1.1;
    const d = 7.2 + ((i * 11) % 5) * 1.1;
    const h = 22.0 + ((i * 17) % 11) * 3.5;

    const mat = i % 2 === 0 ? skyscraperMatA : skyscraperMatB;
    const altMat = i % 2 === 0 ? skyscraperMatB : skyscraperMatA;
    const tower = new THREE.Group();
    tower.position.set(sx, 0, sz);
    tower.rotation.y = -angle + ((i % 3) - 1) * 0.14;

    const archetype = i % 5;
    let totalTopY = h;

    if (archetype === 0) {
      // Archetype 0: Multi-Tier Stepped Setback Tower (Yokohama Landmark / Roppongi Hills style)
      const h1 = h * 0.52;
      const h2 = h * 0.31;
      const h3 = h * 0.17;
      const tier1 = new THREE.Mesh(createSkyscraperBoxGeometry(w * 1.15, h1, d * 1.15, i), mat);
      tier1.position.y = h1 / 2;
      const ledge1 = new THREE.Mesh(new THREE.BoxGeometry(w * 1.18, 0.45, d * 1.18), trimLightFrameMat);
      ledge1.position.y = h1;

      const tier2 = new THREE.Mesh(createSkyscraperBoxGeometry(w * 0.92, h2, d * 0.92, i + 2), mat);
      tier2.position.y = h1 + h2 / 2;
      const ledge2 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.95, 0.4, d * 0.95), trimLightFrameMat);
      ledge2.position.y = h1 + h2;

      const tier3 = new THREE.Mesh(createSkyscraperBoxGeometry(w * 0.7, h3, d * 0.7, i + 4), altMat);
      tier3.position.y = h1 + h2 + h3 / 2;

      // Corner structural fin pilasters
      const finW = 0.45;
      for (const sxSign of [-1, 1]) {
        for (const szSign of [-1, 1]) {
          const fin = new THREE.Mesh(new THREE.BoxGeometry(finW, h1 + h2, finW), trimLightFrameMat);
          fin.position.set(sxSign * (w * 0.46), (h1 + h2) / 2, szSign * (d * 0.46));
          tower.add(fin);
        }
      }

      const crownH = 2.4;
      const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 0.52, crownH, d * 0.52), trimRoofMat);
      crown.position.y = h + crownH / 2;
      tower.add(tier1, ledge1, tier2, ledge2, tier3, crown);
      totalTopY = h + crownH;
    } else if (archetype === 1) {
      // Archetype 1: Split Twin-Crown High-Rise (Tokyo Metropolitan Govt / Tochō style)
      const podiumH = h * 0.24;
      const shaftH = h * 0.5;
      const twinH = h * 0.26;
      const podium = new THREE.Mesh(createSkyscraperBoxGeometry(w * 1.3, podiumH, d * 1.15, i), altMat);
      podium.position.y = podiumH / 2;
      const shaft = new THREE.Mesh(createSkyscraperBoxGeometry(w * 1.05, shaftH, d * 0.95, i + 1), mat);
      shaft.position.y = podiumH + shaftH / 2;

      // Skybridge & Twin Upper Towers
      const wingW = w * 0.38;
      const wingOffset = w * 0.31;
      const leftWing = new THREE.Mesh(createSkyscraperBoxGeometry(wingW, twinH, d * 0.88, i + 3), mat);
      leftWing.position.set(-wingOffset, podiumH + shaftH + twinH / 2, 0);
      const rightWing = new THREE.Mesh(createSkyscraperBoxGeometry(wingW, twinH, d * 0.88, i + 5), mat);
      rightWing.position.set(wingOffset, podiumH + shaftH + twinH / 2, 0);

      const skyBridge = new THREE.Mesh(createSkyscraperBoxGeometry(w * 0.32, twinH * 0.28, d * 0.55, i + 2), altMat);
      skyBridge.position.set(0, podiumH + shaftH + twinH * 0.52, 0);

      const leftCap = new THREE.Mesh(new THREE.BoxGeometry(wingW + 0.3, 0.5, d * 0.9), trimRoofMat);
      leftCap.position.set(-wingOffset, h + 0.25, 0);
      const rightCap = new THREE.Mesh(new THREE.BoxGeometry(wingW + 0.3, 0.5, d * 0.9), trimRoofMat);
      rightCap.position.set(wingOffset, h + 0.25, 0);

      tower.add(podium, shaft, leftWing, rightWing, skyBridge, leftCap, rightCap);
      totalTopY = h + 0.5;
    } else if (archetype === 2) {
      // Archetype 2: Sleek Curtain-Wall Tower with Vertical Exo-Mullions & Rooftop Helipad
      const body = new THREE.Mesh(createSkyscraperBoxGeometry(w, h, d, i), mat);
      body.position.y = h / 2;
      tower.add(body);

      // Full-height exterior structural mullion ribs along front/back faces
      for (const frac of [-0.36, 0, 0.36]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.35, h, d + 0.32), trimLightFrameMat);
        rib.position.set(w * frac, h / 2, 0);
        tower.add(rib);
      }
      // Mid-height mechanical refuge belt
      const belt = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 1.1, d + 0.4), trimRoofMat);
      belt.position.y = h * 0.56;
      tower.add(belt);

      // Mechanical penthouse + circular rooftop helipad
      const pentW = w * 0.68;
      const pentD = d * 0.68;
      const pentH = 2.6;
      const pent = new THREE.Mesh(createSkyscraperBoxGeometry(pentW, pentH, pentD, i + 4), altMat);
      pent.position.y = h + pentH / 2;
      const heliPad = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(pentW, pentD) * 0.44, Math.min(pentW, pentD) * 0.48, 0.35, 12), trimRoofMat);
      heliPad.position.y = h + pentH + 0.18;
      const heliRing = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(pentW, pentD) * 0.32, Math.min(pentW, pentD) * 0.32, 0.38, 12), helipadYellowMat);
      heliRing.position.y = h + pentH + 0.19;
      tower.add(pent, heliPad, heliRing);
      totalTopY = h + pentH + 0.35;
    } else if (archetype === 3) {
      // Archetype 3: Tapered Octagonal / Cylindrical Glass Landmark Tower (Shinagawa / Shiodome style)
      const baseH = 5.5;
      const basePodium = new THREE.Mesh(createSkyscraperBoxGeometry(w * 1.15, baseH, d * 1.15, i), altMat);
      basePodium.position.y = baseH / 2;

      const rBot = Math.max(w, d) * 0.54;
      const rTop = rBot * 0.78;
      const cylH = h - baseH;
      const cylBody = new THREE.Mesh(createSkyscraperCylinderGeometry(rTop, rBot, cylH, 8), mat);
      cylBody.position.y = baseH + cylH / 2;
      cylBody.rotation.y = Math.PI / 8;

      const crownDrum = new THREE.Mesh(createSkyscraperCylinderGeometry(rTop * 0.68, rTop * 0.74, 3.2, 8), altMat);
      crownDrum.position.y = h + 1.6;
      crownDrum.rotation.y = Math.PI / 8;

      const domeCap = new THREE.Mesh(new THREE.CylinderGeometry(rTop * 0.45, rTop * 0.7, 1.1, 8), trimLightFrameMat);
      domeCap.position.y = h + 3.75;
      domeCap.rotation.y = Math.PI / 8;

      tower.add(basePodium, cylBody, crownDrum, domeCap);
      totalTopY = h + 4.3;
    } else {
      // Archetype 4: Modern Podium + Cantilevered Asymmetric High-Rise with Slanted Crown
      const podH = 6.4;
      const pod = new THREE.Mesh(createSkyscraperBoxGeometry(w * 1.35, podH, d * 1.2, i), altMat);
      pod.position.set(w * 0.12, podH / 2, 0);
      const podRoof = new THREE.Mesh(new THREE.BoxGeometry(w * 1.38, 0.4, d * 1.24), trimRoofMat);
      podRoof.position.set(w * 0.12, podH + 0.2, 0);

      const mainH = h - podH;
      const mainBody = new THREE.Mesh(createSkyscraperBoxGeometry(w * 0.94, mainH, d * 0.94, i + 2), mat);
      mainBody.position.y = podH + mainH / 2;

      // Stepped mechanical crown Frame
      const crownH = 3.2;
      const crown = new THREE.Mesh(createSkyscraperBoxGeometry(w * 0.72, crownH, d * 0.72, i + 6), altMat);
      crown.position.y = h + crownH / 2;
      const roofFrame = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.55, d * 0.86), trimLightFrameMat);
      roofFrame.position.y = h + crownH + 0.25;

      tower.add(pod, podRoof, mainBody, crown, roofFrame);
      totalTopY = h + crownH + 0.55;
    }

    // Companion mid-rise urban annex block at the base of every second tower so the skyline has a dense urban foothills layer
    if (i % 2 === 0) {
      const annexW = w * 0.85;
      const annexD = d * 0.78;
      const annexH = 10.0 + (i % 4) * 2.8;
      const annex = new THREE.Mesh(createSkyscraperBoxGeometry(annexW, annexH, annexD, i + 5), altMat);
      annex.position.set(w * 0.65, annexH / 2, (i % 4 === 0 ? 1 : -1) * d * 0.45);
      const annexCap = new THREE.Mesh(new THREE.BoxGeometry(annexW + 0.3, 0.38, annexD + 0.3), trimRoofMat);
      annexCap.position.set(annex.position.x, annexH + 0.19, annex.position.z);
      tower.add(annex, annexCap);
    }

    // Dual antenna spire & red aircraft warning beacon on tall signature skyscrapers
    if (h >= 34) {
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.24, 6.8, 6), trimLightFrameMat);
      spire.position.y = totalTopY + 3.4;
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 8), beaconMat);
      beacon.position.y = totalTopY + 6.9;
      tower.add(spire, beacon);
    }

    skylineGroup.add(tower);
  }

  // Landmark Red-and-White Observation Tower (Tokyo Tower / Denpa-tō style) at East-North-East
  const obsTower = new THREE.Group();
  obsTower.name = 'LandmarkObservationTower';
  obsTower.position.set(isExpanded ? 148 : 118, 0, isExpanded ? -36 : -28);

  const bands = [
    { y0: 0, h: 10, rBot: 6.6, rTop: 4.2, mat: towerRedMat },
    { y0: 10, h: 9, rBot: 4.2, rTop: 2.8, mat: towerWhiteMat },
    { y0: 19, h: 9, rBot: 2.8, rTop: 1.8, mat: towerRedMat },
    { y0: 28, h: 8, rBot: 1.8, rTop: 1.1, mat: towerWhiteMat },
    { y0: 36, h: 8, rBot: 1.1, rTop: 0.48, mat: towerRedMat },
    { y0: 44, h: 7, rBot: 0.38, rTop: 0.14, mat: towerWhiteMat },
  ];
  for (const b of bands) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(b.rTop, b.rBot, b.h, 4), b.mat);
    seg.rotation.y = Math.PI / 4;
    seg.position.y = b.y0 + b.h / 2;
    obsTower.add(seg);
  }
  // Main & Top Observation Decks
  const mainDeck = new THREE.Mesh(createSkyscraperBoxGeometry(7.6, 2.4, 7.6, 1), skyscraperMatB);
  mainDeck.position.y = 15.5;
  const upperDeck = new THREE.Mesh(createSkyscraperCylinderGeometry(2.4, 2.4, 1.8, 12), skyscraperMatB);
  upperDeck.position.y = 31.5;
  const topBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 10), beaconMat);
  topBeacon.position.y = 51.4;
  obsTower.add(mainDeck, upperDeck, topBeacon);
  skylineGroup.add(obsTower);

  // Cable-Stayed Bay Suspension Bridge on South-East Horizon
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(isExpanded ? 126 : 108, 0, isExpanded ? 92 : 76);
  bridgeGroup.rotation.y = -0.55;

  const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.9, 68), towerWhiteMat);
  bridgeDeck.position.y = 7.5;
  bridgeGroup.add(bridgeDeck);

  [-16, 16].forEach((pz) => {
    const pylonL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 24, 0.9), towerWhiteMat);
    pylonL.position.set(-1.6, 12, pz);
    pylonL.rotation.z = -0.05;
    const pylonR = new THREE.Mesh(new THREE.BoxGeometry(0.9, 24, 0.9), towerWhiteMat);
    pylonR.position.set(1.6, 12, pz);
    pylonR.rotation.z = 0.05;
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.8, 0.9), towerWhiteMat);
    crossBeam.position.set(0, 19.5, pz);
    bridgeGroup.add(pylonL, pylonR, crossBeam);

    // Stay cables
    for (const cz of [-10, -5, 5, 10]) {
      const cableLen = Math.hypot(cz, 14.5);
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, cableLen, 4), towerWhiteMat);
      cable.position.set(0, 14.8, pz + cz / 2);
      cable.rotation.x = Math.atan2(cz, 14.5);
      bridgeGroup.add(cable);
    }
  });
  // Bay Water Shimmer Plane beneath the Suspension Bridge
  const bayWaterMat = new THREE.MeshStandardMaterial({
    color: 0x0f766e,
    roughness: 0.18,
    metalness: 0.55,
  });
  const bayWater = new THREE.Mesh(new THREE.PlaneGeometry(54, 86), bayWaterMat);
  bayWater.rotation.x = -Math.PI / 2;
  bayWater.position.set(0, 0.08, 0);
  bridgeGroup.add(bayWater);

  skylineGroup.add(bridgeGroup);

  // Distant Elevated Shinkansen Viaduct along North-East outer meadow (clear of Fuji & Tokyo Tower)
  const viaductGroup = new THREE.Group();
  viaductGroup.name = 'ShinkansenViaduct';
  const viaductMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7 });
  const shinkansenBlueMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3, metalness: 0.2 });
  const startAngle = shinkansenStartAngle;
  const endAngle = shinkansenEndAngle;
  const spans = lowPower ? 8 : 12;

  for (let i = 0; i < spans; i++) {
    const a0 = startAngle + (i / spans) * (endAngle - startAngle);
    const a1 = startAngle + ((i + 1) / spans) * (endAngle - startAngle);
    const aMid = (a0 + a1) * 0.5;
    const x0 = Math.cos(a0) * shinkansenRadius;
    const z0 = Math.sin(a0) * shinkansenRadius;
    const x1 = Math.cos(a1) * shinkansenRadius;
    const z1 = Math.sin(a1) * shinkansenRadius;
    const spanLen = Math.hypot(x1 - x0, z1 - z0);
    const xm = (x0 + x1) * 0.5;
    const zm = (z0 + z1) * 0.5;
    const yaw = Math.atan2(x1 - x0, z1 - z0);

    // Concrete Pier
    const pier = new THREE.Mesh(new THREE.BoxGeometry(1.1, 6.2, 1.4), viaductMat);
    pier.position.set(x0, 3.1, z0);
    pier.rotation.y = yaw;
    viaductGroup.add(pier);

    // Deck + Sound Barriers
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.65, spanLen + 0.15), viaductMat);
    deck.position.set(xm, 6.4, zm);
    deck.rotation.y = yaw;
    const barrierL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.75, spanLen + 0.1), copingStoneMat);
    barrierL.position.set(xm - Math.cos(yaw) * 1.2, 7.05, zm + Math.sin(yaw) * 1.2);
    barrierL.rotation.y = yaw;
    const barrierR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.75, spanLen + 0.1), copingStoneMat);
    barrierR.position.set(xm + Math.cos(yaw) * 1.2, 7.05, zm - Math.sin(yaw) * 1.2);
    barrierR.rotation.y = yaw;
    viaductGroup.add(deck, barrierL, barrierR);

    // Overhead Catenary Portal every 2 spans
    if (i % 2 === 0) {
      const portalL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.4, 0.14), darkIronMat);
      portalL.position.set(x0 - Math.cos(yaw) * 1.15, 7.9, z0 + Math.sin(yaw) * 1.15);
      const portalR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.4, 0.14), darkIronMat);
      portalR.position.set(x0 + Math.cos(yaw) * 1.15, 7.9, z0 - Math.sin(yaw) * 1.15);
      const portalTop = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.14, 0.14), darkIronMat);
      portalTop.position.set(x0, 9.1, z0);
      portalTop.rotation.y = yaw;
      viaductGroup.add(portalL, portalR, portalTop);
    }

    // Sleek N700S Shinkansen Bullet Train resting on center spans
    if (i >= Math.floor(spans / 2) - 1 && i <= Math.floor(spans / 2) + 1) {
      const car = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, spanLen * 0.92), towerWhiteMat);
      car.position.set(xm, 7.35, zm);
      car.rotation.y = yaw;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.19, 0.18, spanLen * 0.92), shinkansenBlueMat);
      stripe.position.set(xm, 7.18, zm);
      stripe.rotation.y = yaw;
      viaductGroup.add(car, stripe);

      if (i === Math.floor(spans / 2) + 1) {
        const nose = new THREE.Mesh(new THREE.ConeGeometry(0.62, 2.6, 8), towerWhiteMat);
        nose.rotation.x = Math.PI / 2;
        nose.position.set(
          xm + Math.sin(yaw) * (spanLen * 0.46 + 1.1),
          7.25,
          zm + Math.cos(yaw) * (spanLen * 0.46 + 1.1)
        );
        nose.rotation.y = yaw;
        viaductGroup.add(nose);
      }
    }
    void aMid;
  }
  skylineGroup.add(viaductGroup);
  scenery.add(skylineGroup);

  // ============================================================================
  // 4. LAYERED JAPANESE ALPS MOUNTAINS & ICONIC MOUNT FUJI (North, West & South)
  // ============================================================================
  const mountainsGroup = new THREE.Group();
  mountainsGroup.name = 'PerimeterMountainsAndFuji';

  // Iconic Snow-Capped Mount Fuji (*Fujisan*) on the North-North-West Horizon
  const fujiGroup = new THREE.Group();
  fujiGroup.name = 'MountFujiLandmark';
  fujiGroup.position.set(isExpanded ? -106 : -88, -0.5, isExpanded ? -158 : -142);

  const fujiBase = new THREE.Mesh(new THREE.CylinderGeometry(12.5, 62, 44, 16), fujiSlopeMat);
  fujiBase.position.y = 22;
  const fujiUpper = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 25.0, 23, 16), snowCapMat);
  fujiUpper.position.y = 45.2;

  // Jagged snow-streak ridges (*Yukizuri*) draping down the volcanic cone
  for (let s = 0; s < 12; s++) {
    const sa = (s / 12) * Math.PI * 2;
    const streak = new THREE.Mesh(new THREE.ConeGeometry(5.0, 19, 4), snowCapMat);
    streak.position.set(Math.cos(sa) * 20.5, 32.5, Math.sin(sa) * 20.5);
    streak.rotation.z = Math.cos(sa) * 0.52;
    streak.rotation.x = -Math.sin(sa) * 0.52;
    fujiGroup.add(streak);
  }
  fujiGroup.add(fujiBase, fujiUpper);
  mountainsGroup.add(fujiGroup);

  // Ring of Multi-Ridged Forested Foothills & Alpine Peaks around South, West, and North horizons (angles 1.28 rad to 5.16 rad)
  // Leaves a wide bay gap between 5.16 rad (-1.12 rad) and -0.52 rad so mountains and city skyline never overlap
  const numPeaks = 22;
  for (let i = 0; i < numPeaks; i++) {
    const t = i / (numPeaks - 1);
    const angle = 1.28 + t * 3.88; // Sweeps cleanly from South -> West -> North

    // Multi-ridged Forested Foothill Massif (push outer corners via conformal Minkowski offset)
    const footR = 19 + ((i * 7) % 9);
    const footEffR = footR * 1.25;
    const footMargin = footEffR + 14 + ((i * 13) % 14);
    const footDist = isExpanded
      ? Math.max(
          122 + ((i * 13) % 16),
          getRoundedSquareRadiusAtAngle(angle, outerEnvelopeHalf + footMargin, outerEnvelopeCornerR + footMargin)
        )
      : 118 + ((i * 13) % 16);
    const footH = 14 + ((i * 11) % 9);
    const fx = Math.cos(angle) * footDist;
    const fz = Math.sin(angle) * footDist;

    const foothill = new THREE.Mesh(new THREE.ConeGeometry(footR, footH, 7), i % 2 === 0 ? foothillMat : foothillRidgeMat);
    foothill.position.set(fx, footH / 2 - 0.5, fz);
    foothill.scale.set(1.25, 1.0, 0.9);
    foothill.rotation.y = -angle + i * 0.4;
    mountainsGroup.add(foothill);

    // Flanking shoulder ridge
    const shAngle = angle + 0.08;
    const shR = footR * 0.75;
    const shDist = isExpanded
      ? Math.max(
          footDist + 4,
          getRoundedSquareRadiusAtAngle(shAngle, outerEnvelopeHalf + shR + 14, outerEnvelopeCornerR + shR + 14)
        )
      : footDist + 4;
    const shoulder = new THREE.Mesh(new THREE.ConeGeometry(shR, footH * 0.72, 6), foothillRidgeMat);
    shoulder.position.set(Math.cos(shAngle) * shDist, (footH * 0.72) / 2 - 0.5, Math.sin(shAngle) * shDist);
    shoulder.rotation.y = i * 0.9;
    mountainsGroup.add(shoulder);

    // Outer Alpine Peak (skip directly in front of Mt. Fuji at angle ~4.16 rad so Fuji's silhouette is unobstructed)
    if (Math.abs(angle - 4.16) > 0.34) {
      const alpR = 26 + ((i * 9) % 12);
      const alpDist = isExpanded
        ? Math.max(
            158 + ((i * 17) % 22),
            footDist + 24,
            getRoundedSquareRadiusAtAngle(angle, outerEnvelopeHalf + alpR + 36, outerEnvelopeCornerR + alpR + 36)
          )
        : 148 + ((i * 17) % 24);
      const alpH = 28 + ((i * 19) % 16);
      const ax = Math.cos(angle) * alpDist;
      const az = Math.sin(angle) * alpDist;

      const alpine = new THREE.Mesh(new THREE.ConeGeometry(alpR, alpH, 7), midMountainMat);
      alpine.position.set(ax, alpH / 2 - 0.5, az);
      alpine.rotation.y = i * 1.1;
      mountainsGroup.add(alpine);

      // Snow cap on tall alpine peaks
      if (alpH >= 34) {
        const capH = alpH * 0.35;
        const capR = alpR * 0.36;
        const cap = new THREE.Mesh(new THREE.ConeGeometry(capR, capH, 7), snowCapMat);
        cap.position.set(ax, alpH - capH / 2 - 0.3, az);
        cap.rotation.y = alpine.rotation.y;
        mountainsGroup.add(cap);
      }
    }
  }

  // 3D Floating Horizon Cloud Puffs high above the mountains & skyline
  const cloudPuffGeo = new THREE.DodecahedronGeometry(3.8, 1);
  for (let c = 0; c < 12; c++) {
    const ca = (c / 12) * Math.PI * 2;
    const cDist = (isExpanded ? 166 : 146) + (c % 3) * 14;
    const cy = 36 + (c % 4) * 5;
    const cloudCluster = new THREE.Group();
    cloudCluster.position.set(Math.cos(ca) * cDist, cy, Math.sin(ca) * cDist);
    cloudCluster.rotation.y = -ca + Math.PI / 2;

    const pMain = new THREE.Mesh(cloudPuffGeo, cloudMat);
    pMain.scale.set(2.4, 0.55, 0.9);
    const pLeft = new THREE.Mesh(cloudPuffGeo, cloudMat);
    pLeft.position.set(-4.2, -0.5, 0);
    pLeft.scale.set(1.5, 0.45, 0.8);
    const pRight = new THREE.Mesh(cloudPuffGeo, cloudMat);
    pRight.position.set(4.2, -0.4, 0);
    pRight.scale.set(1.6, 0.48, 0.8);

    cloudCluster.add(pMain, pLeft, pRight);
    mountainsGroup.add(cloudCluster);
  }

  scenery.add(mountainsGroup);
  batchStaticMeshes(scenery, [], { ignoreShadowFlags: true, bakeVertexColors: true });

  const treeFoliageUniforms = createTreeFoliageUniforms({ windAmp: 0.13, snowCover: 0.0 });
  applyTreeFoliageFXToObject3D(scenery, treeFoliageUniforms, {
    attachNormalMap: true,
    swayBaseY: 1.5,
    swayScale: 1.0,
  });
  scenery.userData.treeFoliageUniforms = treeFoliageUniforms;

  return scenery;
}

/**
 * Updates outer meadow tree wind animation, gust intensity, and snow dusting.
 */
export function updatePerimeterTreeWeather(
  sceneryGroup: THREE.Group | null,
  elapsedSec?: number,
  windAmp?: number,
  snowCover?: number
): void {
  const u = sceneryGroup?.userData.treeFoliageUniforms as TreeFoliageUniforms | undefined;
  if (!u) return;
  if (elapsedSec !== undefined) u.uTreeTime.value = elapsedSec;
  if (windAmp !== undefined) u.uTreeWindAmp.value = Math.max(0.02, Math.min(0.45, windAmp));
  if (snowCover !== undefined) u.uTreeSnowCover.value = Math.max(0, Math.min(1, snowCover));
}

/**
 * Updates the Perimeter Scenery's skyscraper window glow, warning beacons, and meadow tint
 * when switching between Morning/Sunrise, Day/Noon, Sunset, and Night/Midnight.
 */
export function updatePerimeterSceneryLighting(
  sceneryGroup: THREE.Group | null,
  streetlightLevel: number,
  groundColorHex?: number
): void {
  if (!sceneryGroup) return;

  const skyscraperMats = sceneryGroup.userData.skyscraperMats as THREE.MeshStandardMaterial[] | undefined;
  if (skyscraperMats) {
    const intensity = streetlightLevel > 0.05 ? 0.55 + streetlightLevel * 0.65 : 0.12;
    for (const mat of skyscraperMats) {
      mat.emissiveIntensity = intensity;
    }
  }

  const beaconMat = sceneryGroup.userData.beaconMat as THREE.MeshStandardMaterial | undefined;
  if (beaconMat) {
    beaconMat.emissiveIntensity = streetlightLevel > 0.05 ? 2.2 : 0.6;
  }

  const grassHillMat = sceneryGroup.userData.grassHillMat as THREE.MeshStandardMaterial | undefined;
  if (grassHillMat && groundColorHex !== undefined) {
    grassHillMat.color.setHex(groundColorHex);
  }
}

interface TownGrassLotRect {
  bx: number;
  bz: number;
  cosR: number;
  sinR: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  excludePond: boolean;
}

/**
 * Builds a deterministic 256×256 RGBA grass placement mask for 3D Town stages
 * (mounted at stage level so staticBatcher.test.ts draw calls remain untouched).
 * Covers outer meadow outside the perimeter railway and green interiors of
 * `EMPTY_LOT`, `PARK`, `GARDEN`, `HOUSE`, `HOSPITAL`, and `BOOKSTORE` lots,
 * subtracting exact pre-batch ground obstacle footprints (concrete pads,
 * walkways, ponds, sandboxes, playground equipment, benches, vending machines).
 */
export function buildTownGrassMask(
  buildingsList: PlacedBuilding[],
  outerGroundY: number,
  obstacleRects?: TownGrassObstacle[]
): { texture: THREE.DataTexture; bounds: GrassMaskBounds } {
  const hasObstacles = Boolean(obstacleRects && obstacleRects.length > 0);
  const bounds: GrassMaskBounds = {
    minX: -82,
    maxX: 82,
    minZ: -82,
    maxZ: 82,
    yMin: -0.25,
    yMax: 0.45,
  };

  const lots: TownGrassLotRect[] = [];
  for (let i = 0; i < buildingsList.length; i++) {
    const b = buildingsList[i];
    const rot = b.rotationY ?? 0;
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);
    if (b.id === 'EMPTY_LOT') {
      lots.push({
        bx: b.worldPos[0],
        bz: b.worldPos[2],
        cosR,
        sinR,
        minX: -2.85,
        maxX: 2.85,
        minZ: -2.85,
        maxZ: 1.35,
        excludePond: false,
      });
    } else if (b.id === 'PARK' || b.id === 'GARDEN') {
      lots.push({
        bx: b.worldPos[0],
        bz: b.worldPos[2],
        cosR,
        sinR,
        minX: -5.75,
        maxX: 5.75,
        minZ: -5.75,
        maxZ: 2.80,
        excludePond: b.id === 'GARDEN',
      });
    } else if (b.id === 'HOUSE') {
      if (hasObstacles) {
        lots.push({
          bx: b.worldPos[0],
          bz: b.worldPos[2],
          cosR,
          sinR,
          minX: -2.85,
          maxX: 2.85,
          minZ: 0.75,
          maxZ: 1.40,
          excludePond: false,
        });
      } else {
        // Two front-yard strips straddling the flagstone walkway on each residential lot
        lots.push({
          bx: b.worldPos[0],
          bz: b.worldPos[2],
          cosR,
          sinR,
          minX: -2.85,
          maxX: 0.15,
          minZ: 0.80,
          maxZ: 1.40,
          excludePond: false,
        });
        lots.push({
          bx: b.worldPos[0],
          bz: b.worldPos[2],
          cosR,
          sinR,
          minX: 1.35,
          maxX: 2.85,
          minZ: 0.80,
          maxZ: 1.40,
          excludePond: false,
        });
      }
    } else if (b.id === 'HOSPITAL') {
      lots.push({
        bx: b.worldPos[0],
        bz: b.worldPos[2],
        cosR,
        sinR,
        minX: -5.6,
        maxX: -1.8,
        minZ: 1.6,
        maxZ: 2.85,
        excludePond: false,
      });
      lots.push({
        bx: b.worldPos[0],
        bz: b.worldPos[2],
        cosR,
        sinR,
        minX: 1.8,
        maxX: 5.6,
        minZ: 1.6,
        maxZ: 2.85,
        excludePond: false,
      });
    } else if (b.id === 'BOOKSTORE') {
      lots.push({
        bx: b.worldPos[0],
        bz: b.worldPos[2],
        cosR,
        sinR,
        minX: -2.8,
        maxX: 2.8,
        minZ: 0.85,
        maxZ: 1.35,
        excludePond: false,
      });
    }
  }

  const pondCenterZ = 0.2;
  const pondRadiusSq = 2.85 * 2.85;
  const feather = 0.3;
  const outerTrackClear = Math.max(78.5, OUTER_TRACK_HALF + 2.7);

  const texture = createGrassPlacementMaskTexture(256, bounds, (worldX, worldZ) => {
    const maxAbs = Math.max(Math.abs(worldX), Math.abs(worldZ));
    const groundY = maxAbs < 74.0 ? 0.15 : outerGroundY;

    if (maxAbs >= outerTrackClear) {
      const ramp = (maxAbs - outerTrackClear) / 2.0;
      return { density: ramp > 1 ? 1 : ramp, groundY };
    }

    if (maxAbs >= 71.0) {
      return { density: 0, groundY };
    }

    let bestDensity = 0;
    for (let i = 0; i < lots.length; i++) {
      const lot = lots[i];
      const dx = worldX - lot.bx;
      const dz = worldZ - lot.bz;
      if (Math.abs(dx) > 8.5 || Math.abs(dz) > 8.5) continue;

      const lx = dx * lot.cosR - dz * lot.sinR;
      const lz = dx * lot.sinR + dz * lot.cosR;
      if (lx < lot.minX || lx > lot.maxX || lz < lot.minZ || lz > lot.maxZ) continue;

      if (lot.excludePond) {
        const pdz = lz - pondCenterZ;
        if (lx * lx + pdz * pdz <= pondRadiusSq) continue;
      }

      const edgeDist = Math.min(
        lx - lot.minX,
        lot.maxX - lx,
        lz - lot.minZ,
        lot.maxZ - lz
      );
      const d = edgeDist >= feather ? 1.0 : Math.max(0, edgeDist / feather);
      if (d > bestDensity) bestDensity = d;
      if (bestDensity >= 1.0) break;
    }

    return { density: bestDensity, groundY };
  });

  if (obstacleRects && obstacleRects.length > 0) {
    const size = texture.image.width;
    const data = texture.image.data as Uint8Array;
    const spanX = bounds.maxX - bounds.minX;
    const spanZ = bounds.maxZ - bounds.minZ;

    for (let i = 0; i < obstacleRects.length; i++) {
      const [oMinX, oMaxX, oMinZ, oMaxZ, isEllipse] = obstacleRects[i];
      const w = oMaxX - oMinX;
      const d = oMaxZ - oMinZ;
      const padX = w >= 0.9 ? 0.50 : w >= 0.30 ? 0.36 : 0.20;
      const padZ = d >= 0.9 ? 0.50 : d >= 0.30 ? 0.36 : 0.20;
      const pMinX = oMinX - padX;
      const pMaxX = oMaxX + padX;
      const pMinZ = oMinZ - padZ;
      const pMaxZ = oMaxZ + padZ;

      const ix0 = Math.max(0, Math.floor(((pMinX - bounds.minX) / spanX) * size));
      const ix1 = Math.min(size - 1, Math.floor(((pMaxX - bounds.minX) / spanX) * size));
      const iz0 = Math.max(0, Math.floor(((pMinZ - bounds.minZ) / spanZ) * size));
      const iz1 = Math.min(size - 1, Math.floor(((pMaxZ - bounds.minZ) / spanZ) * size));
      if (ix0 > ix1 || iz0 > iz1) continue;

      const cx = (oMinX + oMaxX) * 0.5;
      const cz = (oMinZ + oMaxZ) * 0.5;
      const invRxSq = 1.0 / Math.max(0.01, (w * 0.5 + padX) * (w * 0.5 + padX));
      const invRzSq = 1.0 / Math.max(0.01, (d * 0.5 + padZ) * (d * 0.5 + padZ));

      if (cx >= bounds.minX && cx <= bounds.maxX && cz >= bounds.minZ && cz <= bounds.maxZ) {
        const cix = Math.max(0, Math.min(size - 1, Math.floor(((cx - bounds.minX) / spanX) * size)));
        const ciz = Math.max(0, Math.min(size - 1, Math.floor(((cz - bounds.minZ) / spanZ) * size)));
        data[(ciz * size + cix) * 4] = 0;
      }

      for (let iz = iz0; iz <= iz1; iz++) {
        const tz = bounds.minZ + ((iz + 0.5) / size) * spanZ;
        const rowOffset = iz * size * 4;
        for (let ix = ix0; ix <= ix1; ix++) {
          const tx = bounds.minX + ((ix + 0.5) / size) * spanX;
          if (isEllipse === 1) {
            const dx = tx - cx;
            const dz = tz - cz;
            if (dx * dx * invRxSq + dz * dz * invRzSq > 1.0) continue;
          } else {
            if (tx < pMinX || tx > pMaxX || tz < pMinZ || tz > pMaxZ) continue;
          }
          data[rowOffset + ix * 4] = 0;
        }
      }
    }
    texture.needsUpdate = true;
  }

  return { texture, bounds };
}
