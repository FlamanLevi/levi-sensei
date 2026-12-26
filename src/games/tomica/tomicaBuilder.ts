/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Tomica Diecast 3D Vehicle Builder & Shared PBR Livery Shader
 * - Universal metric scale: 1 unit = 1m, grounded at y = 0, root scale = (1, 1, 1)
 * - 1 merged body mesh (aPartMask 0..6) + 4 proportional spinning/steerable diecast wheels
 *   + 1 rear Canvas license plate + optional baked contact shadow quad (~4-6 draw calls total)
 */

import * as THREE from 'three';
import { KART_THEMES, type KartThemeId } from '@/games/suzuka_grand_prix/kartPresets';
import { GARAGE_PAINT_SWATCHES } from '@/services/rewardCatalog';
import type { PaintFinishId } from '@/types/roster';
import { createContactShadowMesh, disposeObject3D } from '@/utils/classroom3d';
import { mountCc0VehicleGlb } from '@/games/asset_catalog/cc0VehicleLoader';
import {
  compileTomicaBodyGeometry,
  getTomicaWheelLayout,
  TOMICA_BLUEPRINTS,
} from './tomicaBlueprints';
import { createTomicaLicensePlateTexture, createTomicaRimTexture } from './tomicaTextures';

export interface ShowroomVehicleGlbSpec {
  url: string;
  paintStrategy: 'kenney_palette' | 'scitizia';
}

export function resolveShowroomVehicleGlb(bodyId?: string): ShowroomVehicleGlbSpec | null {
  if (!bodyId) return null;
  if (bodyId.startsWith('kenney_car:')) {
    const id = bodyId.slice('kenney_car:'.length).trim();
    return id ? { url: `/models/cc0_vehicles/kenney_car/${id}.glb`, paintStrategy: 'kenney_palette' } : null;
  }
  if (bodyId.startsWith('kenney_toy:')) {
    const id = bodyId.slice('kenney_toy:'.length).trim();
    return id ? { url: `/models/cc0_vehicles/kenney_toy/${id}.glb`, paintStrategy: 'kenney_palette' } : null;
  }
  if (bodyId.startsWith('scitizia:')) {
    const id = bodyId.slice('scitizia:'.length).trim();
    return id ? { url: `/models/cc0_vehicles/scitizia/${id}.glb`, paintStrategy: 'scitizia' } : null;
  }
  return null;
}

export interface ResolvedTomicaPaint {
  liveryId: string;
  primaryHex: number;
  stripeHex: number;
  rimHex: number;
  finish: PaintFinishId;
}

function parseCssHex(hex: string | undefined, fallback: number): number {
  if (!hex) return fallback;
  const cleaned = hex.replace('#', '').trim();
  const parsed = Number.parseInt(cleaned, 16);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Resolves any paint ID (either `"RED_COMET"` or `"RED_COMET:pearlescent"`) into numeric hex colors & finish.
 */
export function resolveTomicaPaintColors(
  paintId?: string,
  explicitFinish?: PaintFinishId
): ResolvedTomicaPaint {
  let rawId = paintId || 'RED_COMET';
  let parsedFinish: PaintFinishId | undefined = explicitFinish;

  if (rawId.includes(':')) {
    const [idPart, finPart] = rawId.split(':');
    rawId = idPart || 'RED_COMET';
    if (!parsedFinish && (finPart === 'gloss' || finPart === 'metallic' || finPart === 'pearlescent')) {
      parsedFinish = finPart;
    }
  }

  const swatch = GARAGE_PAINT_SWATCHES[rawId];
  if (swatch) {
    return {
      liveryId: swatch.id,
      primaryHex: parseCssHex(swatch.bodyHex, 0xdc2626),
      stripeHex: parseCssHex(swatch.stripeHex, 0xfef08a),
      rimHex: parseCssHex(swatch.rimHex, 0xe2e8f0),
      finish: parsedFinish ?? 'gloss',
    };
  }

  const theme = KART_THEMES[rawId as KartThemeId] ?? KART_THEMES.RED_COMET;
  return {
    liveryId: theme?.id ?? 'RED_COMET',
    primaryHex: theme?.colorHex ?? 0xdc2626,
    stripeHex: theme?.stripeHex ?? 0xfef08a,
    rimHex: theme?.rimHex ?? 0xe2e8f0,
    finish: parsedFinish ?? 'gloss',
  };
}

export function finishIdToShaderValue(finish?: PaintFinishId): number {
  if (finish === 'pearlescent') return 2.0;
  if (finish === 'metallic') return 1.0;
  return 0.0;
}

export interface TomicaBodyMaterialOptions {
  primaryHex?: number;
  stripeHex?: number;
  finish?: PaintFinishId;
  instanced?: boolean;
}

/**
 * Shared PBR material for both single Tomica Garage previews and Suzuka GP GPU-instanced Tomica buckets.
 * Handles `aPartMask` 0..6 plus Gloss (0), Metallic (1), and Fresnel Pearlescent (2) finishes in 1 draw call.
 */
export function createTomicaBodyMaterial(
  options: TomicaBodyMaterialOptions = {}
): THREE.MeshStandardMaterial {
  const instanced = options.instanced === true;
  const finishVal = finishIdToShaderValue(options.finish);

  const mat = new THREE.MeshStandardMaterial({
    color: instanced ? 0xffffff : (options.primaryHex ?? 0xdc2626),
    roughness: 0.2,
    metalness: 0.16,
  });

  if (instanced) {
    mat.customProgramCacheKey = () => 'tomica-body-instanced-v1';
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader =
        `attribute float aPartMask;\n` +
        `attribute vec3 aStripeColor;\n` +
        `attribute float aPaintFinish;\n` +
        `varying float vPartMask;\n` +
        `varying vec3 vStripeColor;\n` +
        `varying float vPaintFinish;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vPartMask = aPartMask;
          vStripeColor = aStripeColor;
          vPaintFinish = aPaintFinish;`
        );

      shader.fragmentShader =
        `varying float vPartMask;\n` +
        `varying vec3 vStripeColor;\n` +
        `varying float vPaintFinish;\n` +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            if (vPartMask >= 5.5) {
              diffuseColor.rgb = vec3(0.96, 0.62, 0.04);
            } else if (vPartMask >= 4.5) {
              diffuseColor.rgb = vec3(0.94, 0.27, 0.27);
            } else if (vPartMask >= 3.5) {
              diffuseColor.rgb = vec3(0.95, 0.96, 0.98);
            } else if (vPartMask >= 2.5) {
              diffuseColor.rgb = vec3(0.12, 0.16, 0.23);
            } else if (vPartMask >= 1.5) {
              diffuseColor.rgb = vec3(0.05, 0.12, 0.20);
            } else if (vPartMask >= 0.5) {
              diffuseColor.rgb = vStripeColor;
            }`
          )
          .replace(
            '#include <normal_fragment_maps>',
            `#include <normal_fragment_maps>
            if (vPartMask < 1.5 && vPaintFinish > 1.5) {
              vec3 pearlN = normalize(normal);
              vec3 pearlV = normalize(vViewPosition);
              float pearlF = pow(1.0 - max(dot(pearlN, pearlV), 0.0), 2.2);
              vec3 pearlShift = 0.5 + 0.5 * cos(6.28318 * (pearlF * 1.15 + vec3(0.0, 0.33, 0.67)));
              diffuseColor.rgb = mix(diffuseColor.rgb, pearlShift, clamp(pearlF * 0.62, 0.0, 0.62));
            }`
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `#include <roughnessmap_fragment>
            if (vPartMask >= 4.5) {
              roughnessFactor = 0.22;
            } else if (vPartMask >= 3.5) {
              roughnessFactor = 0.10;
            } else if (vPartMask >= 2.5) {
              roughnessFactor = 0.78;
            } else if (vPartMask >= 1.5) {
              roughnessFactor = 0.08;
            } else if (vPaintFinish > 1.5) {
              roughnessFactor = 0.14;
            } else if (vPaintFinish > 0.5) {
              roughnessFactor = 0.10;
            } else {
              roughnessFactor = 0.20;
            }`
          )
          .replace(
            '#include <metalnessmap_fragment>',
            `#include <metalnessmap_fragment>
            if (vPartMask >= 4.5) {
              metalnessFactor = 0.10;
            } else if (vPartMask >= 3.5) {
              metalnessFactor = 0.90;
            } else if (vPartMask >= 2.5) {
              metalnessFactor = 0.08;
            } else if (vPartMask >= 1.5) {
              metalnessFactor = 0.35;
            } else if (vPaintFinish > 1.5) {
              metalnessFactor = 0.52;
            } else if (vPaintFinish > 0.5) {
              metalnessFactor = 0.86;
            } else {
              metalnessFactor = 0.16;
            }`
          )
          .replace(
            '#include <emissivemap_fragment>',
            `#include <emissivemap_fragment>
            if (vPartMask >= 5.5) {
              totalEmissiveRadiance += vec3(0.45, 0.25, 0.02);
            } else if (vPartMask >= 4.5) {
              totalEmissiveRadiance += vec3(0.55, 0.06, 0.06);
            } else if (vPartMask >= 3.5) {
              totalEmissiveRadiance += vec3(0.10, 0.11, 0.13);
            }`
          );
    };
  } else {
    const stripeColor = new THREE.Color(options.stripeHex ?? 0xfef08a);
    mat.userData.tomicaUniforms = {
      uStripeColor: { value: stripeColor },
      uPaintFinish: { value: finishVal },
    };
    mat.customProgramCacheKey = () => 'tomica-body-single-v1';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uStripeColor = mat.userData.tomicaUniforms.uStripeColor;
      shader.uniforms.uPaintFinish = mat.userData.tomicaUniforms.uPaintFinish;

      shader.vertexShader =
        `attribute float aPartMask;\n` +
        `varying float vPartMask;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>\nvPartMask = aPartMask;`
        );

      shader.fragmentShader =
        `uniform vec3 uStripeColor;\n` +
        `uniform float uPaintFinish;\n` +
        `varying float vPartMask;\n` +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            if (vPartMask >= 5.5) {
              diffuseColor.rgb = vec3(0.96, 0.62, 0.04);
            } else if (vPartMask >= 4.5) {
              diffuseColor.rgb = vec3(0.94, 0.27, 0.27);
            } else if (vPartMask >= 3.5) {
              diffuseColor.rgb = vec3(0.95, 0.96, 0.98);
            } else if (vPartMask >= 2.5) {
              diffuseColor.rgb = vec3(0.12, 0.16, 0.23);
            } else if (vPartMask >= 1.5) {
              diffuseColor.rgb = vec3(0.05, 0.12, 0.20);
            } else if (vPartMask >= 0.5) {
              diffuseColor.rgb = uStripeColor;
            }`
          )
          .replace(
            '#include <normal_fragment_maps>',
            `#include <normal_fragment_maps>
            if (vPartMask < 1.5 && uPaintFinish > 1.5) {
              vec3 pearlN = normalize(normal);
              vec3 pearlV = normalize(vViewPosition);
              float pearlF = pow(1.0 - max(dot(pearlN, pearlV), 0.0), 2.2);
              vec3 pearlShift = 0.5 + 0.5 * cos(6.28318 * (pearlF * 1.15 + vec3(0.0, 0.33, 0.67)));
              diffuseColor.rgb = mix(diffuseColor.rgb, pearlShift, clamp(pearlF * 0.62, 0.0, 0.62));
            }`
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `#include <roughnessmap_fragment>
            if (vPartMask >= 4.5) {
              roughnessFactor = 0.22;
            } else if (vPartMask >= 3.5) {
              roughnessFactor = 0.10;
            } else if (vPartMask >= 2.5) {
              roughnessFactor = 0.78;
            } else if (vPartMask >= 1.5) {
              roughnessFactor = 0.08;
            } else if (uPaintFinish > 1.5) {
              roughnessFactor = 0.14;
            } else if (uPaintFinish > 0.5) {
              roughnessFactor = 0.10;
            } else {
              roughnessFactor = 0.20;
            }`
          )
          .replace(
            '#include <metalnessmap_fragment>',
            `#include <metalnessmap_fragment>
            if (vPartMask >= 4.5) {
              metalnessFactor = 0.10;
            } else if (vPartMask >= 3.5) {
              metalnessFactor = 0.90;
            } else if (vPartMask >= 2.5) {
              metalnessFactor = 0.08;
            } else if (vPartMask >= 1.5) {
              metalnessFactor = 0.35;
            } else if (uPaintFinish > 1.5) {
              metalnessFactor = 0.52;
            } else if (uPaintFinish > 0.5) {
              metalnessFactor = 0.86;
            } else {
              metalnessFactor = 0.16;
            }`
          )
          .replace(
            '#include <emissivemap_fragment>',
            `#include <emissivemap_fragment>
            if (vPartMask >= 5.5) {
              totalEmissiveRadiance += vec3(0.45, 0.25, 0.02);
            } else if (vPartMask >= 4.5) {
              totalEmissiveRadiance += vec3(0.55, 0.06, 0.06);
            } else if (vPartMask >= 3.5) {
              totalEmissiveRadiance += vec3(0.10, 0.11, 0.13);
            }`
          );
    };
  }

  return mat;
}

export interface TomicaVehicleOptions {
  bodyId?: string;
  paintId?: string;
  finish?: PaintFinishId;
  plateId?: string;
  rimId?: string;
  number?: number;
  classLabel?: string;
  scale?: number;
  includeContactShadow?: boolean;
}

export interface TomicaVehicleUpdateParams {
  speedMs?: number;
  steerRad?: number;
  elapsedSec?: number;
}

export interface TomicaVehicleHandle {
  root: THREE.Group;
  bodyId: string;
  update: (dt: number, params?: TomicaVehicleUpdateParams) => void;
  dispose: () => void;
}

/**
 * Builds a complete, standalone Tomica diecast 3D vehicle anchored at y = 0 in true meters (scale = 1.0).
 * When `options.scale` is provided (e.g., miniature capsule reveal), only the inner content group
 * is scaled so the exported root always satisfies `scale = (1, 1, 1)`.
 */
export function buildTomicaVehicle(options: TomicaVehicleOptions = {}): TomicaVehicleHandle {
  const glbSpec = resolveShowroomVehicleGlb(options.bodyId);
  if (glbSpec) {
    const resolvedPaint = resolveTomicaPaintColors(options.paintId, options.finish);
    const visualScale = options.scale ?? 1.0;

    const root = new THREE.Group();
    root.name = `TomicaGLB_${(options.bodyId || 'showroom').replace(/[^a-z0-9_]+/gi, '_')}`;
    root.scale.set(1, 1, 1);

    const inner = new THREE.Group();
    inner.name = 'TomicaGLBContent';
    if (visualScale !== 1.0) {
      inner.scale.setScalar(visualScale);
    }
    root.add(inner);

    const mounted = mountCc0VehicleGlb(glbSpec.url, {
      defaultScaleMode: 'tomica',
      enableCleanPaint: true,
      paintStrategy: glbSpec.paintStrategy,
      defaultPaintMode: 'clean',
      defaultFinish: resolvedPaint.finish,
      defaultLivery: resolvedPaint.liveryId,
    });
    inner.add(mounted.group);

    if (options.includeContactShadow) {
      const shadow = createContactShadowMesh(0.84, 1.48, 0.56);
      shadow.position.y = 0.004;
      inner.add(shadow);
    }

    const wheelNodes: THREE.Object3D[] = [];
    mounted.onContentReady?.(() => {
      wheelNodes.length = 0;
      mounted.group.traverse((obj) => {
        if (obj.name.toLowerCase().includes('wheel')) {
          // Only collect top-level wheel node (avoid spinning both parent group and child mesh twice)
          if (!obj.parent || !obj.parent.name.toLowerCase().includes('wheel')) {
            wheelNodes.push(obj);
          }
        }
      });
    });

    let spinAngle = 0;
    const update = (dt: number, params: TomicaVehicleUpdateParams = {}) => {
      const safeDt = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.1) : 0;
      const speedMs = params.speedMs ?? 0;
      if (Math.abs(speedMs) > 0.001 && wheelNodes.length > 0) {
        spinAngle += (speedMs / 0.28) * safeDt;
        for (let i = 0; i < wheelNodes.length; i++) {
          wheelNodes[i].rotation.x = spinAngle;
        }
      }
    };

    const dispose = () => {
      mounted.dispose();
      disposeObject3D(root);
    };

    return { root, bodyId: options.bodyId || 'formula_kart', update, dispose };
  }

  const bodyId =
    options.bodyId && TOMICA_BLUEPRINTS[options.bodyId] ? options.bodyId : 'jdm_gtr';
  const resolvedPaint = resolveTomicaPaintColors(options.paintId, options.finish);
  const wheelLayout = getTomicaWheelLayout(bodyId);
  const visualScale = options.scale ?? 1.0;

  const root = new THREE.Group();
  root.name = `Tomica_${bodyId}`;
  root.scale.set(1, 1, 1);

  const inner = new THREE.Group();
  inner.name = 'TomicaContent';
  if (visualScale !== 1.0) {
    inner.scale.setScalar(visualScale);
  }
  root.add(inner);

  const chassisGroup = new THREE.Group();
  chassisGroup.name = 'TomicaChassis';
  chassisGroup.position.y = wheelLayout.chassisLiftY;
  inner.add(chassisGroup);

  // 1. Merged diecast vehicle body (1 draw call)
  const bodyGeo = compileTomicaBodyGeometry(bodyId, 1.0);
  const bodyMat = createTomicaBodyMaterial({
    primaryHex: resolvedPaint.primaryHex,
    stripeHex: resolvedPaint.stripeHex,
    finish: resolvedPaint.finish,
    instanced: false,
  });
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.name = 'TomicaBody';
  chassisGroup.add(bodyMesh);

  // 2. Sleek proportional Tomica tires with beveled sidewalls & rim lip barrel (LatheGeometry)
  const tireR = wheelLayout.wheelRadius;
  const halfW = 0.09;
  const rimR = tireR * 0.68;
  const bevel = Math.min(0.018, tireR * 0.08);
  const tireProfile = [
    new THREE.Vector2(rimR * 0.90, -halfW * 0.62),
    new THREE.Vector2(rimR, -halfW * 0.92),
    new THREE.Vector2(tireR - bevel, -halfW),
    new THREE.Vector2(tireR, -halfW + bevel),
    new THREE.Vector2(tireR, halfW - bevel),
    new THREE.Vector2(tireR - bevel, halfW),
    new THREE.Vector2(rimR, halfW * 0.92),
    new THREE.Vector2(rimR * 0.90, halfW * 0.62),
    new THREE.Vector2(rimR * 0.90, -halfW * 0.62),
  ];
  const tireGeo = new THREE.LatheGeometry(tireProfile, 20);
  tireGeo.rotateZ(Math.PI / 2);

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x16191f,
    roughness: 0.86,
    metalness: 0.04,
  });

  const rimTex = createTomicaRimTexture(options.rimId || 'classic_5spoke', resolvedPaint.rimHex);
  const rimDiscGeo = new THREE.CircleGeometry(wheelLayout.wheelRadius * 0.70, 20);
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: rimTex ?? undefined,
    roughness: 0.24,
    metalness: 0.68,
  });

  const frontSteerPivots: THREE.Group[] = [];
  const spinWheels: THREE.Group[] = [];

  const wheelDefs = [
    { x: -wheelLayout.halfTrackX, z: wheelLayout.frontZ, isFront: true, scale: 1.0 },
    { x: wheelLayout.halfTrackX, z: wheelLayout.frontZ, isFront: true, scale: 1.0 },
    {
      x: -wheelLayout.halfTrackX - (wheelLayout.rearWheelScale > 1.15 ? 0.03 : 0),
      z: wheelLayout.rearZ,
      isFront: false,
      scale: wheelLayout.rearWheelScale,
    },
    {
      x: wheelLayout.halfTrackX + (wheelLayout.rearWheelScale > 1.15 ? 0.03 : 0),
      z: wheelLayout.rearZ,
      isFront: false,
      scale: wheelLayout.rearWheelScale,
    },
  ];

  for (let i = 0; i < wheelDefs.length; i++) {
    const wd = wheelDefs[i];
    const radius = wheelLayout.wheelRadius * wd.scale;
    const pivot = new THREE.Group();
    pivot.position.set(wd.x, radius, wd.z);
    inner.add(pivot);
    if (wd.isFront) {
      frontSteerPivots.push(pivot);
    }

    const spinner = new THREE.Group();
    spinner.scale.setScalar(wd.scale);
    pivot.add(spinner);
    spinWheels.push(spinner);

    const tireMesh = new THREE.Mesh(tireGeo, tireMat);
    spinner.add(tireMesh);

    const sideSign = wd.x < 0 ? -1 : 1;
    const rimMesh = new THREE.Mesh(rimDiscGeo, rimMat);
    rimMesh.position.x = sideSign * 0.088;
    rimMesh.rotation.y = sideSign > 0 ? Math.PI / 2 : -Math.PI / 2;
    spinner.add(rimMesh);
  }

  // 3. Rear Canvas License Plate (flush on rear bumper at blueprint-specific height)
  const bp = TOMICA_BLUEPRINTS[bodyId];
  const plateTex = createTomicaLicensePlateTexture({
    plateId: options.plateId || 'racing_white',
    number: options.number ?? 1,
    classLabel: options.classLabel,
  });
  const rearZ = bodyGeo.boundingBox ? bodyGeo.boundingBox.min.z : -1.20;
  const plateGeo = new THREE.PlaneGeometry(0.44, 0.21);
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: plateTex ?? undefined,
    roughness: 0.28,
    metalness: 0.15,
  });
  const plateMesh = new THREE.Mesh(plateGeo, plateMat);
  plateMesh.name = 'TomicaLicensePlate';
  plateMesh.position.set(0, bp?.plateY ?? 0.34, rearZ - 0.014);
  plateMesh.rotation.y = Math.PI;
  chassisGroup.add(plateMesh);

  // 4. Optional pre-baked contact shadow quad (0 dynamic shadow cost)
  if (options.includeContactShadow) {
    const shadow = createContactShadowMesh(0.82, 1.42, 0.56);
    shadow.position.y = 0.004;
    inner.add(shadow);
  }

  let spinAngle = 0;

  const update = (dt: number, params: TomicaVehicleUpdateParams = {}) => {
    const safeDt = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.1) : 0;
    const speedMs = params.speedMs ?? 0;
    const steerRad = params.steerRad ?? 0;
    const elapsedSec = params.elapsedSec ?? 0;

    if (Math.abs(speedMs) > 0.001) {
      spinAngle += (speedMs / Math.max(0.08, wheelLayout.wheelRadius)) * safeDt;
      for (let i = 0; i < spinWheels.length; i++) {
        spinWheels[i].rotation.x = spinAngle;
      }
    }

    for (let i = 0; i < frontSteerPivots.length; i++) {
      frontSteerPivots[i].rotation.y = steerRad;
    }

    // Subtle realistic diecast suspension hum
    const bobAmp = Math.abs(speedMs) > 0.5 ? 0.005 : 0.002;
    chassisGroup.position.y =
      wheelLayout.chassisLiftY + Math.sin(elapsedSec * (Math.abs(speedMs) > 0.5 ? 18 : 6)) * bobAmp;
  };

  const dispose = () => {
    disposeObject3D(root);
  };

  return { root, bodyId, update, dispose };
}
