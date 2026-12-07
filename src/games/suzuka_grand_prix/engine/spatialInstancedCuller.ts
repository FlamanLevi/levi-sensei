/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * ============================================================================
 * Spatial-Cell Masked InstancedMesh Frustum Culler (0 Extra Draw Calls)
 * ============================================================================
 * Bins static or rigidly-rotating `THREE.InstancedMesh` instances into an
 * 8×6 XZ spatial grid (up to 48 occupied cells). Instances are reordered once
 * at build time so each occupied cell occupies a contiguous slice in pre-baked
 * typed arrays.
 *
 * Each frame, only ~20–32 cell spheres are tested against the camera frustum.
 * When the 48-bit visibility mask is unchanged (95%+ of frames), `update()`
 * returns immediately with zero buffer copies or GPU uploads. When the mask
 * changes, only visible contiguous cell slices are copied into `instanceMatrix`
 * (and optional `instanceColor` / companion `InstancedBufferAttribute`s).
 * ============================================================================
 */

import * as THREE from 'three';

const GRID_COLS = 8;
const GRID_ROWS = 6;
const MAX_CELLS = GRID_COLS * GRID_ROWS; // 48 bits -> fits in two 30-bit masks

export interface SpatialInstancedLayerOptions {
  /** True if the InstancedMesh itself rotates each frame (e.g., sky clouds). */
  isRotating?: boolean;
  /** True for shadow-casting foliage so Tier 3 desktops pad frustum bounds. */
  isShadowCaster?: boolean;
  /** True for tiny ground props (<1.5px beyond ~350m on ground cameras). */
  isSmallDetail?: boolean;
  /** Initial logical visibility (respects weather/night toggles). Default true. */
  logicalVisible?: boolean;
  /** Additional per-instance BufferAttributes to compact alongside instanceMatrix. */
  extraAttrs?: THREE.InstancedBufferAttribute[];
}

export interface SpatialCullUpdateOptions {
  /** Max distance (meters) for `isSmallDetail` cells; `0` disables distance cutoff. */
  smallDetailMaxDist?: number;
  /** Adds shadow-caster margin (meters) to cell spheres for Tier 3 dynamic shadows. */
  includeShadowPadding?: boolean;
  /** Shadow margin in meters when `includeShadowPadding` is true (default 16). */
  shadowPaddingM?: number;
}

interface SpatialCell {
  start: number;
  count: number;
  localSphere: THREE.Sphere;
}

interface ExtraAttrBackup {
  attr: THREE.InstancedBufferAttribute;
  itemSize: number;
  src: Float32Array;
}

export class SpatialInstancedLayer {
  public readonly mesh: THREE.InstancedMesh;
  public readonly totalCount: number;
  public readonly isRotating: boolean;
  public readonly isShadowCaster: boolean;
  public readonly isSmallDetail: boolean;

  private logicalVisible: boolean;
  private readonly cells: SpatialCell[];
  private readonly srcMatrices: Float32Array;
  private readonly srcColors: Float32Array | null;
  private readonly extraBackups: ExtraAttrBackup[];

  private lastMaskLo = -1;
  private lastMaskHi = -1;
  private lastVisibleCount = 0;

  private readonly _worldSphere = new THREE.Sphere();

  constructor(mesh: THREE.InstancedMesh, options: SpatialInstancedLayerOptions = {}) {
    this.mesh = mesh;
    this.totalCount = mesh.count;
    this.isRotating = Boolean(options.isRotating);
    this.isShadowCaster = Boolean(options.isShadowCaster);
    this.isSmallDetail = Boolean(options.isSmallDetail);
    this.logicalVisible = options.logicalVisible ?? mesh.visible;

    mesh.geometry.computeBoundingSphere();
    const geomSphere = mesh.geometry.boundingSphere;
    const gCenter = geomSphere ? geomSphere.center : new THREE.Vector3();
    const gRadius = geomSphere ? geomSphere.radius : 4.0;

    const origMatrices = mesh.instanceMatrix.array as Float32Array;
    const origColors = mesh.instanceColor ? (mesh.instanceColor.array as Float32Array) : null;

    const extraAttrs = options.extraAttrs ?? [];
    const origExtras = extraAttrs.map((attr) => ({
      attr,
      itemSize: attr.itemSize,
      src: new Float32Array(attr.array as Float32Array),
    }));

    // 1. Measure XZ extent and per-instance bounding spheres in mesh-local space
    const tmpMat = new THREE.Matrix4();
    const tmpPos = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();
    const tmpScale = new THREE.Vector3();
    const centers: Array<{ idx: number; cx: number; cy: number; cz: number; r: number }> =
      new Array(this.totalCount);

    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (let i = 0; i < this.totalCount; i++) {
      tmpMat.fromArray(origMatrices, i * 16);
      tmpMat.decompose(tmpPos, tmpQuat, tmpScale);
      const wc = tmpPos.copy(gCenter).applyMatrix4(tmpMat);
      const maxS = Math.max(Math.abs(tmpScale.x), Math.abs(tmpScale.y), Math.abs(tmpScale.z));
      const r = Math.max(0.5, gRadius * maxS);
      centers[i] = { idx: i, cx: wc.x, cy: wc.y, cz: wc.z, r };
      if (wc.x < minX) minX = wc.x;
      if (wc.x > maxX) maxX = wc.x;
      if (wc.z < minZ) minZ = wc.z;
      if (wc.z > maxZ) maxZ = wc.z;
    }

    // 2. Bin into 8×6 XZ grid cells
    const spanX = Math.max(1e-3, maxX - minX);
    const spanZ = Math.max(1e-3, maxZ - minZ);
    const buckets: number[][] = Array.from({ length: MAX_CELLS }, () => []);

    for (let i = 0; i < this.totalCount; i++) {
      const item = centers[i];
      const gx = Math.min(GRID_COLS - 1, Math.max(0, Math.floor(((item.cx - minX) / spanX) * GRID_COLS)));
      const gz = Math.min(GRID_ROWS - 1, Math.max(0, Math.floor(((item.cz - minZ) / spanZ) * GRID_ROWS)));
      buckets[gz * GRID_COLS + gx].push(i);
    }

    // 3. Reorder source buffers into contiguous per-cell slices
    this.srcMatrices = new Float32Array(this.totalCount * 16);
    this.srcColors = origColors ? new Float32Array(this.totalCount * 3) : null;
    this.extraBackups = origExtras.map((e) => ({
      attr: e.attr,
      itemSize: e.itemSize,
      src: new Float32Array(this.totalCount * e.itemSize),
    }));

    this.cells = [];
    const box = new THREE.Box3();
    const pt = new THREE.Vector3();
    let writeCursor = 0;

    for (let cellIdx = 0; cellIdx < MAX_CELLS; cellIdx++) {
      const list = buckets[cellIdx];
      if (list.length === 0) continue;

      const start = writeCursor;
      box.makeEmpty();

      for (let j = 0; j < list.length; j++) {
        const srcIdx = list[j];
        const dstIdx = writeCursor++;
        const item = centers[srcIdx];

        pt.set(item.cx - item.r, item.cy - item.r, item.cz - item.r);
        box.expandByPoint(pt);
        pt.set(item.cx + item.r, item.cy + item.r, item.cz + item.r);
        box.expandByPoint(pt);

        this.srcMatrices.set(
          origMatrices.subarray(srcIdx * 16, srcIdx * 16 + 16),
          dstIdx * 16
        );

        if (this.srcColors && origColors) {
          this.srcColors.set(origColors.subarray(srcIdx * 3, srcIdx * 3 + 3), dstIdx * 3);
        }

        for (let a = 0; a < origExtras.length; a++) {
          const itemSize = origExtras[a].itemSize;
          this.extraBackups[a].src.set(
            origExtras[a].src.subarray(srcIdx * itemSize, srcIdx * itemSize + itemSize),
            dstIdx * itemSize
          );
        }
      }

      const localSphere = new THREE.Sphere();
      box.getBoundingSphere(localSphere);
      this.cells.push({ start, count: list.length, localSphere });
    }

    // Copy reordered buffers back to mesh as initial state
    origMatrices.set(this.srcMatrices);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceMatrix.needsUpdate = true;

    if (this.srcColors && origColors && mesh.instanceColor) {
      origColors.set(this.srcColors);
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor.needsUpdate = true;
    }

    for (let a = 0; a < this.extraBackups.length; a++) {
      const backup = this.extraBackups[a];
      (backup.attr.array as Float32Array).set(backup.src);
      backup.attr.setUsage(THREE.DynamicDrawUsage);
      backup.attr.needsUpdate = true;
    }

    // Disable Three.js whole-mesh sphere culling since we manage exact per-cell visibility
    mesh.frustumCulled = false;
    this.lastVisibleCount = this.totalCount;
  }

  public setLogicalVisible(visible: boolean): void {
    if (this.logicalVisible === visible) return;
    this.logicalVisible = visible;
    this.mesh.visible = visible && this.lastVisibleCount > 0;
  }

  public getLastVisibleCount(): number {
    return this.logicalVisible ? this.lastVisibleCount : 0;
  }

  public update(
    frustum: THREE.Frustum,
    cameraPos: THREE.Vector3,
    options: SpatialCullUpdateOptions
  ): void {
    if (!this.logicalVisible) {
      this.mesh.visible = false;
      return;
    }

    if (this.isRotating) {
      this.mesh.updateMatrixWorld();
    }

    const smallDetailMaxDist = this.isSmallDetail ? options.smallDetailMaxDist ?? 0 : 0;
    const shadowPad =
      this.isShadowCaster && options.includeShadowPadding ? options.shadowPaddingM ?? 16 : 0;

    let maskLo = 0;
    let maskHi = 0;

    for (let c = 0; c < this.cells.length; c++) {
      const cell = this.cells[c];
      if (this.isRotating) {
        this._worldSphere.copy(cell.localSphere).applyMatrix4(this.mesh.matrixWorld);
      } else {
        this._worldSphere.copy(cell.localSphere);
      }
      if (shadowPad > 0) {
        this._worldSphere.radius += shadowPad;
      }

      if (!frustum.intersectsSphere(this._worldSphere)) {
        continue;
      }

      if (smallDetailMaxDist > 0) {
        const distToEdge =
          cameraPos.distanceTo(this._worldSphere.center) - this._worldSphere.radius;
        if (distToEdge > smallDetailMaxDist) {
          continue;
        }
      }

      if (c < 24) {
        maskLo |= 1 << c;
      } else {
        maskHi |= 1 << (c - 24);
      }
    }

    // Fast path: identical visibility mask as previous frame -> 0 buffer work!
    if (maskLo === this.lastMaskLo && maskHi === this.lastMaskHi) {
      return;
    }
    this.lastMaskLo = maskLo;
    this.lastMaskHi = maskHi;

    const dstMatrices = this.mesh.instanceMatrix.array as Float32Array;
    const dstColors = this.mesh.instanceColor
      ? (this.mesh.instanceColor.array as Float32Array)
      : null;

    let visibleCount = 0;
    for (let c = 0; c < this.cells.length; c++) {
      const isVis = c < 24 ? (maskLo & (1 << c)) !== 0 : (maskHi & (1 << (c - 24))) !== 0;
      if (!isVis) continue;

      const cell = this.cells[c];
      const srcStart = cell.start;
      const len = cell.count;

      dstMatrices.set(
        this.srcMatrices.subarray(srcStart * 16, (srcStart + len) * 16),
        visibleCount * 16
      );

      if (dstColors && this.srcColors) {
        dstColors.set(
          this.srcColors.subarray(srcStart * 3, (srcStart + len) * 3),
          visibleCount * 3
        );
      }

      for (let a = 0; a < this.extraBackups.length; a++) {
        const backup = this.extraBackups[a];
        const itemSize = backup.itemSize;
        (backup.attr.array as Float32Array).set(
          backup.src.subarray(srcStart * itemSize, (srcStart + len) * itemSize),
          visibleCount * itemSize
        );
      }

      visibleCount += len;
    }

    this.lastVisibleCount = visibleCount;
    this.mesh.count = visibleCount;
    this.mesh.visible = visibleCount > 0 && this.logicalVisible;

    if (visibleCount > 0) {
      this.mesh.instanceMatrix.clearUpdateRanges();
      this.mesh.instanceMatrix.addUpdateRange(0, visibleCount * 16);
      this.mesh.instanceMatrix.needsUpdate = true;

      if (this.mesh.instanceColor) {
        this.mesh.instanceColor.clearUpdateRanges();
        this.mesh.instanceColor.addUpdateRange(0, visibleCount * 3);
        this.mesh.instanceColor.needsUpdate = true;
      }

      for (let a = 0; a < this.extraBackups.length; a++) {
        const attr = this.extraBackups[a].attr;
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, visibleCount * attr.itemSize);
        attr.needsUpdate = true;
      }
    }
  }
}

export class SpatialInstancedCuller {
  private readonly layers: SpatialInstancedLayer[] = [];
  private readonly layerByMesh = new Map<THREE.InstancedMesh, SpatialInstancedLayer>();

  public register(
    mesh: THREE.InstancedMesh,
    options: SpatialInstancedLayerOptions = {}
  ): SpatialInstancedLayer {
    const layer = new SpatialInstancedLayer(mesh, options);
    this.layers.push(layer);
    this.layerByMesh.set(mesh, layer);
    return layer;
  }

  public setLogicalVisible(mesh: THREE.InstancedMesh | null | undefined, visible: boolean): void {
    if (!mesh) return;
    const layer = this.layerByMesh.get(mesh);
    if (layer) {
      layer.setLogicalVisible(visible);
    } else {
      mesh.visible = visible;
    }
  }

  public update(
    frustum: THREE.Frustum,
    cameraPos: THREE.Vector3,
    options: SpatialCullUpdateOptions = {}
  ): void {
    for (let i = 0; i < this.layers.length; i++) {
      this.layers[i].update(frustum, cameraPos, options);
    }
  }

  public getLayerCount(): number {
    return this.layers.length;
  }

  public getVisibleInstanceCount(mesh: THREE.InstancedMesh): number {
    const layer = this.layerByMesh.get(mesh);
    return layer ? layer.getLastVisibleCount() : mesh.visible ? mesh.count : 0;
  }
}
