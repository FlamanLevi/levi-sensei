/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pure Three.js 3D Sculpting Engine for Authentic Tomica Diecast Silhouettes.
 * - Multi-station symmetric car body loft builder (`buildSymmetricLoftGeometry`)
 * - Extruded side-view profile builder (`buildExtrudedSideProfileGeometry`)
 * - Crease-angle smooth/sharp normal generator (`computeCreaseNormals`)
 * - Zero DOM/Canvas dependency so unit tests run cleanly in headless Node.
 */

import * as THREE from 'three';

export interface LoftStation {
  /** Longitudinal coordinate (stations ordered rear -> front, increasing z). */
  z: number;
  /** Lower sill / underbody height. */
  yBot: number;
  /** Half-width at yBot. */
  wBot: number;
  /** Shoulder / beltline height. */
  yBelt: number;
  /** Half-width at yBelt. */
  wBelt: number;
  /** Upper outer edge height (hood/roof/deck edge). */
  yTop: number;
  /** Half-width at yTop. */
  wTop: number;
  /** Extra center arch height at x=0 above yTop (default 0.015). */
  crown?: number;
}

/**
 * Computes smooth/sharp crease-angle normals on a non-indexed BufferGeometry.
 * Neighbor triangles sharing a quantized vertex position are averaged only if
 * the angle between their unit face normals is <= `creaseAngleDeg`.
 * Degenerate zero-area triangles safely fall back to (0, 1, 0) — zero NaN guaranteed.
 */
export function computeCreaseNormals(
  nonIndexedGeo: THREE.BufferGeometry,
  creaseAngleDeg = 42
): void {
  const posAttr = nonIndexedGeo.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!posAttr || posAttr.count < 3) return;

  const vertCount = posAttr.count;
  const triCount = Math.floor(vertCount / 3);
  const cosThreshold = Math.cos((creaseAngleDeg * Math.PI) / 180);

  const faceNormals = new Float32Array(triCount * 3);
  const buckets = new Map<string, number[]>();

  for (let t = 0; t < triCount; t++) {
    const i0 = t * 3;
    const i1 = i0 + 1;
    const i2 = i0 + 2;

    const x0 = posAttr.getX(i0);
    const y0 = posAttr.getY(i0);
    const z0 = posAttr.getZ(i0);
    const x1 = posAttr.getX(i1);
    const y1 = posAttr.getY(i1);
    const z1 = posAttr.getZ(i1);
    const x2 = posAttr.getX(i2);
    const y2 = posAttr.getY(i2);
    const z2 = posAttr.getZ(i2);

    const e1x = x1 - x0;
    const e1y = y1 - y0;
    const e1z = z1 - z0;
    const e2x = x2 - x0;
    const e2y = y2 - y0;
    const e2z = z2 - z0;

    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (len > 1e-8 && Number.isFinite(len)) {
      nx /= len;
      ny /= len;
      nz /= len;
    } else {
      nx = 0;
      ny = 1;
      nz = 0;
    }

    faceNormals[t * 3 + 0] = nx;
    faceNormals[t * 3 + 1] = ny;
    faceNormals[t * 3 + 2] = nz;

    for (let k = 0; k < 3; k++) {
      const vi = i0 + k;
      const key = `${Math.round(posAttr.getX(vi) * 1000)}_${Math.round(
        posAttr.getY(vi) * 1000
      )}_${Math.round(posAttr.getZ(vi) * 1000)}`;
      let list = buckets.get(key);
      if (!list) {
        list = [];
        buckets.set(key, list);
      }
      list.push(t);
    }
  }

  const outNormals = new Float32Array(vertCount * 3);

  for (let t = 0; t < triCount; t++) {
    const fnx = faceNormals[t * 3 + 0];
    const fny = faceNormals[t * 3 + 1];
    const fnz = faceNormals[t * 3 + 2];

    for (let k = 0; k < 3; k++) {
      const vi = t * 3 + k;
      const key = `${Math.round(posAttr.getX(vi) * 1000)}_${Math.round(
        posAttr.getY(vi) * 1000
      )}_${Math.round(posAttr.getZ(vi) * 1000)}`;
      const neighbors = buckets.get(key);

      let sx = 0;
      let sy = 0;
      let sz = 0;
      if (neighbors) {
        for (let n = 0; n < neighbors.length; n++) {
          const nt = neighbors[n];
          const nnx = faceNormals[nt * 3 + 0];
          const nny = faceNormals[nt * 3 + 1];
          const nnz = faceNormals[nt * 3 + 2];
          const dot = fnx * nnx + fny * nny + fnz * nnz;
          if (dot >= cosThreshold) {
            sx += nnx;
            sy += nny;
            sz += nnz;
          }
        }
      }

      const slen = Math.sqrt(sx * sx + sy * sy + sz * sz);
      if (slen > 1e-8 && Number.isFinite(slen)) {
        outNormals[vi * 3 + 0] = sx / slen;
        outNormals[vi * 3 + 1] = sy / slen;
        outNormals[vi * 3 + 2] = sz / slen;
      } else {
        outNormals[vi * 3 + 0] = fnx;
        outNormals[vi * 3 + 1] = fny;
        outNormals[vi * 3 + 2] = fnz;
      }
    }
  }

  nonIndexedGeo.setAttribute('normal', new THREE.BufferAttribute(outNormals, 3));
}

/**
 * Builds an outward-facing, closed symmetric multi-station loft BufferGeometry
 * using an 8-point cross-section ring at each longitudinal station (rear -> front).
 */
export function buildSymmetricLoftGeometry(
  stations: readonly LoftStation[],
  creaseAngleDeg = 42
): THREE.BufferGeometry {
  if (stations.length < 2) {
    throw new Error('buildSymmetricLoftGeometry requires at least 2 stations');
  }

  // Ensure strictly non-decreasing Z order so winding stays outward
  const ordered = [...stations].sort((a, b) => a.z - b.z);

  const rings: Array<Array<[number, number, number]>> = ordered.map((s) => {
    const crown = s.crown ?? 0.015;
    return [
      [0, s.yBot, s.z], // 0: bottom center
      [s.wBot, s.yBot, s.z], // 1: bottom right
      [s.wBelt, s.yBelt, s.z], // 2: belt right
      [s.wTop, s.yTop, s.z], // 3: top right
      [0, s.yTop + crown, s.z], // 4: top crown center
      [-s.wTop, s.yTop, s.z], // 5: top left
      [-s.wBelt, s.yBelt, s.z], // 6: belt left
      [-s.wBot, s.yBot, s.z], // 7: bottom left
    ];
  });

  const positions: number[] = [];
  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number]
  ) => {
    // Skip degenerate zero-area triangles to keep normals crisp and triangle count lean
    const e1x = b[0] - a[0];
    const e1y = b[1] - a[1];
    const e1z = b[2] - a[2];
    const e2x = c[0] - a[0];
    const e2y = c[1] - a[1];
    const e2z = c[2] - a[2];
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    if (nx * nx + ny * ny + nz * nz < 1e-12) return;
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  // Side quads between adjacent stations (CCW viewed from outside)
  for (let s = 0; s < rings.length - 1; s++) {
    const r0 = rings[s];
    const r1 = rings[s + 1];
    for (let k = 0; k < 8; k++) {
      const kNext = (k + 1) % 8;
      const A = r0[k];
      const B = r0[kNext];
      const C = r1[kNext];
      const D = r1[k];
      pushTri(A, B, C);
      pushTri(A, C, D);
    }
  }

  // Rear end-cap (s = 0, outward -Z)
  const first = ordered[0];
  const rFirst = rings[0];
  const rearCtr: [number, number, number] = [0, (first.yBot + first.yTop) * 0.5, first.z];
  for (let k = 0; k < 8; k++) {
    const kNext = (k + 1) % 8;
    pushTri(rearCtr, rFirst[kNext], rFirst[k]);
  }

  // Front end-cap (s = N-1, outward +Z)
  const last = ordered[ordered.length - 1];
  const rLast = rings[rings.length - 1];
  const frontCtr: [number, number, number] = [0, (last.yBot + last.yTop) * 0.5, last.z];
  for (let k = 0; k < 8; k++) {
    const kNext = (k + 1) % 8;
    pushTri(frontCtr, rLast[k], rLast[kNext]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  computeCreaseNormals(geo, creaseAngleDeg);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Extrudes a 2D side-view profile defined in `[z, y]` coordinates symmetrically across X.
 * Ideal for dorsal shark fins, curved hoop wing uprights, mudflaps, and aero side skirts.
 */
export function buildExtrudedSideProfileGeometry(
  pointsYZ: ReadonlyArray<[number, number]>,
  widthX: number,
  bevel = 0
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  if (pointsYZ.length >= 3) {
    shape.moveTo(pointsYZ[0][0], pointsYZ[0][1]);
    for (let i = 1; i < pointsYZ.length; i++) {
      shape.lineTo(pointsYZ[i][0], pointsYZ[i][1]);
    }
    shape.closePath();
  }

  const extruded = new THREE.ExtrudeGeometry(shape, {
    depth: widthX,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 6,
  });

  // Center extrusion depth along local Z, then rotateY(-PI/2) so:
  //   shapeX -> +Z, shapeY -> +Y, depthZ -> -X (symmetric around X=0)
  extruded.translate(0, 0, -widthX * 0.5);
  extruded.rotateY(-Math.PI / 2);

  const nonIdx = extruded.index ? extruded.toNonIndexed() : extruded.clone();
  extruded.dispose();

  // Strip unused UV attribute if present to keep merged attribute layout uniform
  if (nonIdx.getAttribute('uv')) {
    nonIdx.deleteAttribute('uv');
  }
  computeCreaseNormals(nonIdx, 40);
  nonIdx.computeBoundingBox();
  nonIdx.computeBoundingSphere();
  return nonIdx;
}
