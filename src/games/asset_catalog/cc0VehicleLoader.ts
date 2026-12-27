/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Async GLB loader & normalizer for CC0 low-poly vehicle preview packs
 * inside the 3D Asset Catalogue.
 * - Uses an ArrayBuffer cache (`Map<string, Promise<ArrayBuffer>>`) so each
 *   mounted instance parses its own cleanly disposable Three.js objects
 *   with zero repeat network requests when flipping between variants.
 * - Supports `scale_mode`: `'tomica'` (normalized max horizontal span = 2.35m)
 *   vs `'native'` (exact GLB meter scale).
 * - Handles Kenney mirrored wheel nodes (`matrixWorld.determinant() < 0`) via
 *   `THREE.DoubleSide` so left/right wheels never disappear from backface culling.
 * - Returns a synchronous grounded placeholder box so headless Node tests pass in 0ms.
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { resolveTomicaPaintColors } from '@/games/tomica/tomicaBuilder';
import type { PaintFinishId } from '@/types/roster';
import { disposeObject3D } from '@/utils/classroom3d';
import type { MountedCatalogAsset } from './catalogRegistry';

export type Cc0ScaleMode = 'tomica' | 'native';
export type Cc0PaintMode = 'original' | 'clean';

export interface Cc0VehicleMountOptions {
  defaultScaleMode?: Cc0ScaleMode;
  targetSpanMeters?: number;
  yawOffset?: number;
  centerVertically?: boolean;
  hideNodeNames?: string[];
  enableCleanPaint?: boolean;
  paintStrategy?: 'scitizia' | 'kenney_palette' | 'kenney_space' | 'zuujis';
  defaultPaintMode?: Cc0PaintMode;
  defaultFinish?: PaintFinishId;
  defaultLivery?: string;
}

interface OriginalMeshState {
  mesh: THREE.Mesh;
  originalMaterial: THREE.Material | THREE.Material[];
  isShadow: boolean;
  isWheel: boolean;
  isAirframe: boolean;
}

interface KenneyPaintCell {
  col: number;
  row: number;
}

const bufferCache = new Map<string, Promise<ArrayBuffer>>();

function fetchGlbArrayBuffer(url: string): Promise<ArrayBuffer> {
  const existing = bufferCache.get(url);
  if (existing) return existing;

  const promise = fetch(url).then((res) => {
    if (!res.ok) {
      throw new Error(`Failed to fetch GLB (${res.status}): ${url}`);
    }
    return res.arrayBuffer();
  });

  promise.catch(() => {
    bufferCache.delete(url);
  });
  bufferCache.set(url, promise);
  return promise;
}

function getResourcePath(url: string): string {
  const idx = url.lastIndexOf('/');
  return idx >= 0 ? url.slice(0, idx + 1) : '/';
}

function hasMaterialNamed(mesh: THREE.Mesh, targetName: string): boolean {
  const target = targetName.toLowerCase();
  if (Array.isArray(mesh.material)) {
    return mesh.material.some((m) => (m.name || '').toLowerCase() === target);
  }
  return ((mesh.material as THREE.Material | undefined)?.name || '').toLowerCase() === target;
}

function detectKenneyPrimaryPaintCell(inner: THREE.Group, url: string): KenneyPaintCell {
  let neutralSet: Set<string>;
  let whiteCell: string;

  if (url.includes('/kenney_car/')) {
    neutralSet = new Set(['3,2', '2,2', '5,2', '0,3', '1,3', '2,3', '3,3']);
    whiteCell = '6,2';
  } else if (url.includes('/kenney_toy/')) {
    neutralSet = new Set(['1,3', '2,3', '4,3', '6,2']);
    whiteCell = '4,3';
  } else {
    // kenney_train
    neutralSet = new Set(['5,3', '7,3', '4,3', '0,3']);
    whiteCell = '1,3';
  }

  const counts = new Map<string, number>();

  inner.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.name.toLowerCase().includes('wheel')) return;
    const uvAttr = mesh.geometry?.attributes?.uv;
    if (!uvAttr) return;

    for (let i = 0; i < uvAttr.count; i++) {
      const u = uvAttr.getX(i);
      const v = uvAttr.getY(i);
      const col = Math.min(7, Math.max(0, Math.floor(u * 8)));
      const row = Math.min(3, Math.max(0, Math.floor(v * 4)));
      const key = `${col},${row}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  });

  let topChromaticKey: string | null = null;
  let topChromaticCount = 0;

  for (const [key, count] of counts.entries()) {
    if (key === whiteCell || neutralSet.has(key)) continue;
    if (count > topChromaticCount) {
      topChromaticKey = key;
      topChromaticCount = count;
    }
  }

  const whiteCellCount = counts.get(whiteCell) ?? 0;
  const chosenKey =
    !topChromaticKey || topChromaticCount < 60 || whiteCellCount > topChromaticCount * 1.4
      ? whiteCell
      : topChromaticKey;

  const [colStr, rowStr] = chosenKey.split(',');
  const col = Number.parseInt(colStr, 10);
  const row = Number.parseInt(rowStr, 10);
  if (Number.isFinite(col) && Number.isFinite(row)) {
    return { col, row };
  }
  return { col: 6, row: 1 };
}

function createKenneyPalettePaintMaterial(
  origMat: THREE.Material,
  paintCell: KenneyPaintCell,
  primaryHex: number,
  finish: PaintFinishId,
  wireframe: boolean
): THREE.MeshStandardMaterial {
  const stdOrig = origMat as THREE.MeshStandardMaterial;
  const mat =
    'isMeshStandardMaterial' in stdOrig && stdOrig.isMeshStandardMaterial
      ? stdOrig.clone()
      : new THREE.MeshStandardMaterial({
          map: stdOrig.map ?? null,
          side: origMat.side ?? THREE.FrontSide,
        });

  mat.wireframe = wireframe;

  const finishVal = finish === 'pearlescent' ? 2.0 : finish === 'metallic' ? 1.0 : 0.0;
  const uniforms = {
    uKenneyPaintCell: { value: new THREE.Vector2(paintCell.col, paintCell.row) },
    uKenneyPrimary: { value: new THREE.Color(primaryHex) },
    uKenneyFinish: { value: finishVal },
  };
  mat.userData.kenneyPaintUniforms = uniforms;
  mat.customProgramCacheKey = () => 'cc0-kenney-palette-paint-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uKenneyPaintCell = uniforms.uKenneyPaintCell;
    shader.uniforms.uKenneyPrimary = uniforms.uKenneyPrimary;
    shader.uniforms.uKenneyFinish = uniforms.uKenneyFinish;

    shader.vertexShader =
      `varying vec2 vKenneyUv;\n` +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>\nvKenneyUv = uv;`
      );

    shader.fragmentShader =
      `uniform vec2 uKenneyPaintCell;\n` +
      `uniform vec3 uKenneyPrimary;\n` +
      `uniform float uKenneyFinish;\n` +
      `varying vec2 vKenneyUv;\n` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          vec2 kCell = floor(vKenneyUv * vec2(8.0, 4.0));
          float kIsPaint = (abs(kCell.x - uKenneyPaintCell.x) < 0.5 && abs(kCell.y - uKenneyPaintCell.y) < 0.5) ? 1.0 : 0.0;
          if (kIsPaint > 0.5) {
            float kCellV = clamp(fract(vKenneyUv.y * 4.0), 0.0, 1.0);
            float kGrad = mix(1.08, 0.86, kCellV);
            diffuseColor.rgb = uKenneyPrimary * kGrad;
          }`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          if (kIsPaint > 0.5 && uKenneyFinish > 1.5) {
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
          if (kIsPaint > 0.5) {
            roughnessFactor = uKenneyFinish > 1.5 ? 0.14 : (uKenneyFinish > 0.5 ? 0.10 : 0.20);
          }`
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `#include <metalnessmap_fragment>
          if (kIsPaint > 0.5) {
            metalnessFactor = uKenneyFinish > 1.5 ? 0.52 : (uKenneyFinish > 0.5 ? 0.86 : 0.16);
          }`
        );
  };

  return mat;
}

function createCleanPaintMaterial(
  colorHex: number,
  finish: PaintFinishId,
  side: THREE.Side,
  wireframe = false
): THREE.MeshStandardMaterial {
  const roughness = finish === 'metallic' ? 0.1 : finish === 'pearlescent' ? 0.14 : 0.2;
  const metalness = finish === 'metallic' ? 0.86 : finish === 'pearlescent' ? 0.52 : 0.16;

  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness,
    metalness,
    side,
    wireframe,
  });

  if (finish === 'pearlescent') {
    mat.customProgramCacheKey = () => 'cc0-pearl-paint-v1';
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          vec3 pearlN = normalize(normal);
          vec3 pearlV = normalize(vViewPosition);
          float pearlF = pow(1.0 - max(dot(pearlN, pearlV), 0.0), 2.2);
          vec3 pearlShift = 0.5 + 0.5 * cos(6.28318 * (pearlF * 1.15 + vec3(0.0, 0.33, 0.67)));
          diffuseColor.rgb = mix(diffuseColor.rgb, pearlShift, clamp(pearlF * 0.62, 0.0, 0.62));
        }`
      );
    };
  }

  return mat;
}

export function mountCc0VehicleGlb(
  url: string,
  optionsOrScaleMode: Cc0ScaleMode | Cc0VehicleMountOptions = 'tomica'
): MountedCatalogAsset {
  const opts: Cc0VehicleMountOptions =
    typeof optionsOrScaleMode === 'string'
      ? { defaultScaleMode: optionsOrScaleMode }
      : optionsOrScaleMode;

  const enableCleanPaint = opts.enableCleanPaint === true;
  const paintStrategy = opts.paintStrategy ?? (enableCleanPaint ? 'scitizia' : undefined);
  const targetSpanMeters = opts.targetSpanMeters ?? 2.35;
  const yawOffset = opts.yawOffset ?? 0;
  const centerVertically = opts.centerVertically === true;
  const hideNodeSet =
    opts.hideNodeNames && opts.hideNodeNames.length > 0
      ? new Set(opts.hideNodeNames.map((n) => n.toLowerCase()))
      : null;

  const root = new THREE.Group();
  root.name = `cc0_preview_${url.split('/').pop()?.replace(/\.gl(b|tf)$/i, '') || 'vehicle'}`;
  root.scale.set(1, 1, 1);

  // Synchronous lightweight placeholder (keeps headless Node tests & initial frame clean)
  const placeholderGeo = new THREE.BoxGeometry(1.0, 0.72, 2.30);
  placeholderGeo.translate(0, centerVertically ? 0 : 0.36, 0);
  const placeholderMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.28,
    roughness: 0.5,
    wireframe: false,
  });
  const placeholderMesh = new THREE.Mesh(placeholderGeo, placeholderMat);
  placeholderMesh.name = 'cc0_loading_placeholder';
  root.add(placeholderMesh);

  let isDisposed = false;
  let scaleMode: Cc0ScaleMode = opts.defaultScaleMode ?? 'tomica';
  let paintMode: Cc0PaintMode = opts.defaultPaintMode ?? 'original';
  let finish: PaintFinishId = opts.defaultFinish ?? 'gloss';
  let livery = opts.defaultLivery ?? 'RED_COMET';
  let innerGroup: THREE.Group | null = null;
  let kenneyPaintCell: KenneyPaintCell | null = null;
  let rawMinY = 0;
  let rawCenterX = 0;
  let rawCenterY = 0;
  let rawCenterZ = 0;
  let rawMaxHoriz = 1;
  const originalMeshStates: OriginalMeshState[] = [];
  const allocatedCleanMaterials: THREE.Material[] = [];
  const readyListeners = new Set<() => void>();

  const notifyReady = () => {
    readyListeners.forEach((fn) => {
      try {
        fn();
      } catch {
        // Guard listener errors
      }
    });
  };

  const restoreOriginalMaterials = () => {
    for (const entry of originalMeshStates) {
      entry.mesh.material = entry.originalMaterial;
      entry.mesh.visible = true;
    }
  };

  const disposeCleanMaterials = () => {
    for (const mat of allocatedCleanMaterials) {
      // Material.dispose() frees shader programs without disposing shared textures owned by original materials.
      mat.dispose();
    }
    allocatedCleanMaterials.length = 0;
  };

  const applyPaintAppearance = () => {
    if (!enableCleanPaint || !innerGroup || !paintStrategy) return;

    const getWireframeFlag = (mat: THREE.Material | undefined) =>
      Boolean(mat && 'wireframe' in mat && (mat as THREE.MeshStandardMaterial).wireframe);

    // Capture live wireframe state before restoring original materials
    const currentWireframeByMesh = new Map<THREE.Mesh, boolean | boolean[]>();
    for (const entry of originalMeshStates) {
      const cur = entry.mesh.material;
      currentWireframeByMesh.set(
        entry.mesh,
        Array.isArray(cur) ? cur.map(getWireframeFlag) : getWireframeFlag(cur)
      );
    }

    restoreOriginalMaterials();
    disposeCleanMaterials();

    if (paintMode !== 'clean') {
      return;
    }

    const { primaryHex, stripeHex } = resolveTomicaPaintColors(livery, finish);

    if (paintStrategy === 'kenney_palette') {
      if (!kenneyPaintCell) {
        kenneyPaintCell = detectKenneyPrimaryPaintCell(innerGroup, url);
      }
      const cell = kenneyPaintCell;
      const matCache = new Map<string, THREE.Material>();

      const getKenneyMat = (origMat: THREE.Material, liveWireframe: boolean): THREE.Material => {
        const wf = liveWireframe || getWireframeFlag(origMat);
        const key = `${origMat.uuid}_${wf ? 1 : 0}`;
        const existing = matCache.get(key);
        if (existing) return existing;
        const created = createKenneyPalettePaintMaterial(origMat, cell, primaryHex, finish, wf);
        matCache.set(key, created);
        allocatedCleanMaterials.push(created);
        return created;
      };

      for (const entry of originalMeshStates) {
        if (entry.isWheel) continue;
        const wfState = currentWireframeByMesh.get(entry.mesh);
        if (Array.isArray(entry.originalMaterial)) {
          entry.mesh.material = entry.originalMaterial.map((m, idx) =>
            getKenneyMat(m, Array.isArray(wfState) ? Boolean(wfState[idx]) : false)
          );
        } else {
          entry.mesh.material = getKenneyMat(
            entry.originalMaterial,
            typeof wfState === 'boolean' ? wfState : false
          );
        }
      }
      return;
    }

    if (paintStrategy === 'kenney_space') {
      const matCache = new Map<string, THREE.Material>();
      const getSpaceMat = (origMat: THREE.Material, liveWireframe: boolean): THREE.Material => {
        const name = (origMat.name || '').trim().toLowerCase();
        const side = origMat.side ?? THREE.FrontSide;
        const wf = liveWireframe || getWireframeFlag(origMat);
        const role = name === 'metal' ? 'primary' : name === 'metalred' ? 'secondary' : null;
        if (!role) return origMat;
        const key = `${role}_${side}_${wf ? 1 : 0}`;
        const existing = matCache.get(key);
        if (existing) return existing;
        const created = createCleanPaintMaterial(
          role === 'primary' ? primaryHex : stripeHex,
          finish,
          side,
          wf
        );
        matCache.set(key, created);
        allocatedCleanMaterials.push(created);
        return created;
      };

      for (const entry of originalMeshStates) {
        const wfState = currentWireframeByMesh.get(entry.mesh);
        if (Array.isArray(entry.originalMaterial)) {
          entry.mesh.material = entry.originalMaterial.map((m, idx) =>
            getSpaceMat(m, Array.isArray(wfState) ? Boolean(wfState[idx]) : false)
          );
        } else {
          entry.mesh.material = getSpaceMat(
            entry.originalMaterial,
            typeof wfState === 'boolean' ? wfState : false
          );
        }
      }
      return;
    }

    if (paintStrategy === 'zuujis') {
      // Find dominant primary airframe material (first material on airframe mesh)
      let primaryOrigName: string | null = null;
      const airframeEntry =
        originalMeshStates.find((e) => e.isAirframe) ?? originalMeshStates[0];
      if (airframeEntry) {
        const firstMat = Array.isArray(airframeEntry.originalMaterial)
          ? airframeEntry.originalMaterial[0]
          : airframeEntry.originalMaterial;
        primaryOrigName = (firstMat?.name || '').trim().toLowerCase() || null;
      }

      const matCache = new Map<string, THREE.Material>();
      const getZuujisMat = (
        origMat: THREE.Material,
        liveWireframe: boolean,
        isFirstOnAirframe: boolean
      ): THREE.Material => {
        const name = (origMat.name || '').trim().toLowerCase();
        const side = origMat.side ?? THREE.FrontSide;
        const wf = liveWireframe || getWireframeFlag(origMat);
        const std = origMat as THREE.MeshStandardMaterial;
        const hsl = { h: 0, s: 0, l: 0 };
        if (std.color) std.color.getHSL(hsl);

        // Leave dark canopy/tire/exhaust/interior trim untouched
        let role: 'primary' | 'secondary' | null = null;
        if (isFirstOnAirframe || (primaryOrigName && name === primaryOrigName)) {
          role = 'primary';
        } else if (hsl.l >= 0.25 && hsl.s >= 0.28) {
          role = 'secondary';
        }
        if (!role) return origMat;

        const key = `${role}_${side}_${wf ? 1 : 0}`;
        const existing = matCache.get(key);
        if (existing) return existing;
        const created = createCleanPaintMaterial(
          role === 'primary' ? primaryHex : stripeHex,
          finish,
          side,
          wf
        );
        matCache.set(key, created);
        allocatedCleanMaterials.push(created);
        return created;
      };

      for (const entry of originalMeshStates) {
        const wfState = currentWireframeByMesh.get(entry.mesh);
        if (Array.isArray(entry.originalMaterial)) {
          entry.mesh.material = entry.originalMaterial.map((m, idx) =>
            getZuujisMat(
              m,
              Array.isArray(wfState) ? Boolean(wfState[idx]) : false,
              entry.isAirframe && idx === 0
            )
          );
        } else {
          entry.mesh.material = getZuujisMat(
            entry.originalMaterial,
            typeof wfState === 'boolean' ? wfState : false,
            entry.isAirframe
          );
        }
      }
      return;
    }

    const roleMaterialCache = new Map<string, THREE.Material>();

    const getOrCreateRoleMat = (
      role: 'primary' | 'secondary' | 'chrome' | 'glass',
      side: THREE.Side,
      wireframe: boolean
    ): THREE.Material => {
      const key = `${role}_${side}_${wireframe ? 1 : 0}`;
      const existing = roleMaterialCache.get(key);
      if (existing) return existing;

      let created: THREE.Material;
      if (role === 'primary') {
        created = createCleanPaintMaterial(primaryHex, finish, side, wireframe);
      } else if (role === 'secondary') {
        created = createCleanPaintMaterial(stripeHex, finish, side, wireframe);
      } else if (role === 'chrome') {
        created = new THREE.MeshStandardMaterial({
          color: 0xe2e8f0,
          metalness: 0.9,
          roughness: 0.14,
          side,
          wireframe,
        });
      } else {
        created = new THREE.MeshStandardMaterial({
          color: 0x0b1628,
          roughness: 0.08,
          metalness: 0.25,
          transparent: true,
          opacity: 0.84,
          side,
          wireframe,
        });
      }

      roleMaterialCache.set(key, created);
      allocatedCleanMaterials.push(created);
      return created;
    };

    const mapMaterial = (origMat: THREE.Material, liveWireframe: boolean): THREE.Material => {
      const name = (origMat.name || '').trim().toLowerCase();
      const side = origMat.side ?? THREE.FrontSide;
      const wf = liveWireframe || getWireframeFlag(origMat);

      if (name === 'body' || name === 'paint') {
        return getOrCreateRoleMat('primary', side, wf);
      }
      if (name === 'secondary') {
        return getOrCreateRoleMat('secondary', side, wf);
      }
      if (name === 'chrome' || name === 'chromed') {
        return getOrCreateRoleMat('chrome', side, wf);
      }
      if (name === 'glass') {
        return getOrCreateRoleMat('glass', side, wf);
      }
      return origMat;
    };

    for (const entry of originalMeshStates) {
      if (entry.isShadow) {
        entry.mesh.visible = false;
        continue;
      }

      const wfState = currentWireframeByMesh.get(entry.mesh);
      if (Array.isArray(entry.originalMaterial)) {
        entry.mesh.material = entry.originalMaterial.map((m, idx) =>
          mapMaterial(m, Array.isArray(wfState) ? Boolean(wfState[idx]) : false)
        );
      } else {
        entry.mesh.material = mapMaterial(
          entry.originalMaterial,
          typeof wfState === 'boolean' ? wfState : false
        );
      }
    }
  };

  const applyScaleMode = (mode: Cc0ScaleMode) => {
    scaleMode = mode;
    if (!innerGroup) return;
    const factor = mode === 'tomica' ? targetSpanMeters / Math.max(0.001, rawMaxHoriz) : 1.0;
    innerGroup.scale.setScalar(factor);
    innerGroup.rotation.y = yawOffset;
    // Rotate centered offset if yawOffset is applied so model stays centered on root origin
    const cosY = Math.cos(yawOffset);
    const sinY = Math.sin(yawOffset);
    const offX = -rawCenterX * factor;
    const offZ = -rawCenterZ * factor;
    innerGroup.position.set(
      offX * cosY + offZ * sinY,
      (centerVertically ? -rawCenterY : -rawMinY) * factor,
      -offX * sinY + offZ * cosY
    );
    root.updateMatrixWorld(true);
  };

  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    const loader = new GLTFLoader();
    const resourcePath = getResourcePath(url);

    void fetchGlbArrayBuffer(url)
      .then((buf) => {
        if (isDisposed) return;
        const isJsonGltf = url.toLowerCase().endsWith('.gltf');
        // Slice binary GLB buffer so every parse gets an isolated copy; decode JSON .gltf as UTF-8 text
        const parseInput = isJsonGltf ? new TextDecoder().decode(buf) : buf.slice(0);
        loader.parse(
          parseInput,
          resourcePath,
          (gltf) => {
            if (isDisposed) {
              disposeObject3D(gltf.scene);
              return;
            }

            // Remove & dispose placeholder
            root.remove(placeholderMesh);
            placeholderGeo.dispose();
            placeholderMat.dispose();

            const inner = new THREE.Group();
            inner.name = 'cc0_gltf_inner';
            inner.add(gltf.scene);
            inner.updateMatrixWorld(true);

            // Fix negative-scale mirrored wheel nodes (common in Kenney GLBs) & hide retracted gear nodes
            inner.traverse((obj) => {
              if (hideNodeSet && obj.name && hideNodeSet.has(obj.name.toLowerCase())) {
                obj.visible = false;
                return;
              }
              const mesh = obj as THREE.Mesh;
              if (!mesh.isMesh) return;
              if (mesh.matrixWorld.determinant() < 0) {
                if (Array.isArray(mesh.material)) {
                  mesh.material = mesh.material.map((m) => {
                    const cloned = m.clone();
                    cloned.side = THREE.DoubleSide;
                    return cloned;
                  });
                } else if (mesh.material) {
                  const cloned = mesh.material.clone();
                  cloned.side = THREE.DoubleSide;
                  mesh.material = cloned;
                }
              }

              const lowerName = (mesh.name || '').toLowerCase();
              const parentName = (mesh.parent?.name || '').toLowerCase();
              originalMeshStates.push({
                mesh,
                originalMaterial: mesh.material,
                isShadow:
                  lowerName === 'shadow' || hasMaterialNamed(mesh, 'shadow'),
                isWheel: lowerName.includes('wheel'),
                isAirframe: lowerName.includes('airframe') || parentName.includes('airframe'),
              });
            });

            // Compute bounds across visible meshes only so retracted gear does not skew centering
            const rawBox = new THREE.Box3();
            inner.traverse((obj) => {
              const mesh = obj as THREE.Mesh;
              if (!mesh.isMesh) return;
              let cur: THREE.Object3D | null = mesh;
              while (cur) {
                if (!cur.visible) return;
                cur = cur.parent;
              }
              rawBox.expandByObject(mesh);
            });
            if (rawBox.isEmpty()) {
              rawBox.setFromObject(inner);
            }
            const rawSize = new THREE.Vector3();
            const rawCenter = new THREE.Vector3();
            rawBox.getSize(rawSize);
            rawBox.getCenter(rawCenter);
            rawMinY = rawBox.min.y;
            rawCenterX = rawCenter.x;
            rawCenterY = rawCenter.y;
            rawCenterZ = rawCenter.z;
            rawMaxHoriz = Math.max(rawSize.x, rawSize.z, 0.001);

            innerGroup = inner;
            root.add(inner);
            applyScaleMode(scaleMode);
            applyPaintAppearance();
            notifyReady();
          },
          (err) => {
            if (!isDisposed) {
              console.warn('[cc0VehicleLoader] GLTF parse failed:', url, err);
              placeholderMat.color.setHex(0xef4444);
              placeholderMat.opacity = 0.6;
            }
          }
        );
      })
      .catch((err) => {
        if (!isDisposed) {
          console.warn('[cc0VehicleLoader] Fetch failed:', url, err);
          placeholderMat.color.setHex(0xef4444);
          placeholderMat.opacity = 0.6;
        }
      });
  }

  return {
    group: root,
    onContentReady: (listener: () => void) => {
      readyListeners.add(listener);
      if (innerGroup) {
        listener();
      }
    },
    onAction: (actionId: string, value: string) => {
      if (actionId === 'scale_mode' && (value === 'tomica' || value === 'native')) {
        applyScaleMode(value);
        notifyReady();
      } else if (actionId === 'paint_mode' && (value === 'clean' || value === 'original')) {
        paintMode = value;
        applyPaintAppearance();
      } else if (
        actionId === 'finish' &&
        (value === 'gloss' || value === 'metallic' || value === 'pearlescent')
      ) {
        finish = value;
        applyPaintAppearance();
      } else if (actionId === 'livery' && value.trim().length > 0) {
        livery = value;
        applyPaintAppearance();
      }
    },
    dispose: () => {
      isDisposed = true;
      readyListeners.clear();
      restoreOriginalMaterials();
      disposeCleanMaterials();
      disposeObject3D(root);
      originalMeshStates.length = 0;
      innerGroup = null;
    },
  };
}
