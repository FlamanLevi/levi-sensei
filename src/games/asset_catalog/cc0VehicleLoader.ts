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
  enableCleanPaint?: boolean;
  defaultPaintMode?: Cc0PaintMode;
  defaultFinish?: PaintFinishId;
  defaultLivery?: string;
}

interface OriginalMeshState {
  mesh: THREE.Mesh;
  originalMaterial: THREE.Material | THREE.Material[];
  isShadow: boolean;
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

  const root = new THREE.Group();
  root.name = `cc0_preview_${url.split('/').pop()?.replace('.glb', '') || 'vehicle'}`;
  root.scale.set(1, 1, 1);

  // Synchronous lightweight placeholder (keeps headless Node tests & initial frame clean)
  const placeholderGeo = new THREE.BoxGeometry(1.0, 0.72, 2.30);
  placeholderGeo.translate(0, 0.36, 0);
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
  let rawMinY = 0;
  let rawCenterX = 0;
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
      mat.dispose();
    }
    allocatedCleanMaterials.length = 0;
  };

  const applyPaintAppearance = () => {
    if (!enableCleanPaint || !innerGroup) return;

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
    const factor = mode === 'tomica' ? 2.35 / Math.max(0.001, rawMaxHoriz) : 1.0;
    innerGroup.scale.setScalar(factor);
    innerGroup.position.set(
      -rawCenterX * factor,
      -rawMinY * factor,
      -rawCenterZ * factor
    );
    root.updateMatrixWorld(true);
  };

  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    const loader = new GLTFLoader();
    const resourcePath = getResourcePath(url);

    void fetchGlbArrayBuffer(url)
      .then((buf) => {
        if (isDisposed) return;
        // Slice buffer so every parse gets an isolated copy safe for repeated mounts
        loader.parse(
          buf.slice(0),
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

            // Fix negative-scale mirrored wheel nodes (common in Kenney GLBs)
            inner.traverse((obj) => {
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

              originalMeshStates.push({
                mesh,
                originalMaterial: mesh.material,
                isShadow:
                  mesh.name.toLowerCase() === 'shadow' || hasMaterialNamed(mesh, 'shadow'),
              });
            });

            const rawBox = new THREE.Box3().setFromObject(inner);
            const rawSize = new THREE.Vector3();
            const rawCenter = new THREE.Vector3();
            rawBox.getSize(rawSize);
            rawBox.getCenter(rawCenter);
            rawMinY = rawBox.min.y;
            rawCenterX = rawCenter.x;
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
