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
import { disposeObject3D } from '@/utils/classroom3d';
import type { MountedCatalogAsset } from './catalogRegistry';

export type Cc0ScaleMode = 'tomica' | 'native';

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

export function mountCc0VehicleGlb(
  url: string,
  defaultScaleMode: Cc0ScaleMode = 'tomica'
): MountedCatalogAsset {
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
  let scaleMode: Cc0ScaleMode = defaultScaleMode;
  let innerGroup: THREE.Group | null = null;
  let rawMinY = 0;
  let rawCenterX = 0;
  let rawCenterZ = 0;
  let rawMaxHoriz = 1;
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
      }
    },
    dispose: () => {
      isDisposed = true;
      readyListeners.clear();
      disposeObject3D(root);
      innerGroup = null;
    },
  };
}
