import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';

function installHeadlessCanvasShim() {
  if (typeof globalThis.document !== 'undefined') return;
  const noop = () => {};
  class FakeCanvas {
    width = 256;
    height = 256;
    getContext() {
      const base: Record<string, unknown> = {
        fillStyle: '#000',
        strokeStyle: '#000',
        lineWidth: 1,
        font: '16px sans-serif',
        textAlign: 'left',
        textBaseline: 'alphabetic',
        globalAlpha: 1,
        shadowColor: 'transparent',
        shadowBlur: 0,
        shadowOffsetX: 0,
        shadowOffsetY: 0,
        measureText: (t: string) => ({ width: t.length * 8 }),
        createLinearGradient: () => ({ addColorStop: noop }),
        createRadialGradient: () => ({ addColorStop: noop }),
        createPattern: () => null,
        getImageData: (_x: number, _y: number, w: number, h: number) => ({
          data: new Uint8ClampedArray(w * h * 4),
          width: w,
          height: h,
        }),
        createImageData: (w: number, h: number) => ({
          data: new Uint8ClampedArray(w * h * 4),
          width: w,
          height: h,
        }),
      };
      return new Proxy(base, {
        get(target, prop) {
          if (prop in target) return target[prop as string];
          return noop;
        },
      });
    }
  }
  (globalThis as unknown as { HTMLCanvasElement: unknown }).HTMLCanvasElement = FakeCanvas;
  (globalThis as unknown as { document: unknown }).document = {
    createElement: (tag: string) => (tag === 'canvas' ? new FakeCanvas() : {}),
  };
}

installHeadlessCanvasShim();

import { generateRandomTown } from './townGenerator';

test('Town Navigator batching stays under 60 visible draw calls and culls >= 50% of tris at street level', () => {
  const town = generateRandomTown(1001, {
    lowPower: false,
    enableDynamicShadows: false,
  });

  town.buildingsGroup.updateMatrixWorld(true);

  const meshes: { mesh: THREE.Mesh; tris: number; sphere: THREE.Sphere }[] = [];
  let totalTris = 0;

  town.buildingsGroup.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const pos = mesh.geometry.attributes.position;
    assert.ok(pos, 'Mesh geometry must have position attribute');
    for (let i = 0; i < Math.min(pos.count, 100); i++) {
      assert.ok(Number.isFinite(pos.getX(i)), 'Mesh has NaN/Inf X vertex');
      assert.ok(Number.isFinite(pos.getY(i)), 'Mesh has NaN/Inf Y vertex');
      assert.ok(Number.isFinite(pos.getZ(i)), 'Mesh has NaN/Inf Z vertex');
    }
    const tris = mesh.geometry.index
      ? mesh.geometry.index.count / 3
      : pos.count / 3;
    totalTris += tris;

    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    const sphere = mesh.geometry.boundingSphere!.clone();
    sphere.applyMatrix4(mesh.matrixWorld);
    meshes.push({ mesh, tris, sphere });
  });

  // Verify dynamic animation nodes remain intact
  const requiredDynamicNames = [
    'AmusementPark_WheelRotor',
    'AmusementPark_CarouselRotor',
    'Park_SwingSeat_0',
    'Park_SwingSeat_1',
    'MantaRay',
  ];
  for (const name of requiredDynamicNames) {
    assert.ok(
      town.buildingsGroup.getObjectByName(name),
      `Dynamic node ${name} must survive static batching`
    );
  }

  // Sweep 8 street-level 1st-person camera poses (fov = 54 deg, y = 1.6m)
  const poses: { pos: [number, number, number]; look: [number, number, number] }[] = [
    { pos: [0, 1.6, 0], look: [0, 1.6, -40] },
    { pos: [0, 1.6, 0], look: [40, 1.6, 0] },
    { pos: [0, 1.6, 0], look: [0, 1.6, 40] },
    { pos: [0, 1.6, 0], look: [-40, 1.6, 0] },
    { pos: [33, 1.6, 33], look: [63, 1.6, 33] },
    { pos: [-33, 1.6, 33], look: [-33, 1.6, 63] },
    { pos: [33, 1.6, -33], look: [33, 1.6, -63] },
    { pos: [-33, 1.6, -33], look: [-63, 1.6, -33] },
  ];

  const cam = new THREE.PerspectiveCamera(54, 16 / 9, 0.2, 160);
  const projScreenMatrix = new THREE.Matrix4();
  const frustum = new THREE.Frustum();

  let sumVisibleCalls = 0;
  let sumVisibleTris = 0;

  for (const pose of poses) {
    cam.position.set(...pose.pos);
    cam.lookAt(...pose.look);
    cam.updateMatrixWorld(true);
    projScreenMatrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projScreenMatrix);

    let visibleCalls = 0;
    let visibleTris = 0;
    for (const item of meshes) {
      if (frustum.intersectsSphere(item.sphere)) {
        visibleCalls++;
        visibleTris += item.tris;
      }
    }
    sumVisibleCalls += visibleCalls;
    sumVisibleTris += visibleTris;
  }

  const avgVisibleCalls = sumVisibleCalls / poses.length;
  const avgVisibleTris = sumVisibleTris / poses.length;
  const culledPct = ((totalTris - avgVisibleTris) / totalTris) * 100;

  console.log(
    `[staticBatcher.test] totalMeshes=${meshes.length} totalTris=${Math.round(totalTris)} avgVisibleCalls=${avgVisibleCalls.toFixed(1)} avgVisibleTris=${Math.round(avgVisibleTris)} culledPct=${culledPct.toFixed(1)}%`
  );

  assert.ok(
    avgVisibleCalls < 60,
    `Expected average visible draw calls < 60, got ${avgVisibleCalls.toFixed(1)}`
  );
  assert.ok(
    culledPct >= 52,
    `Expected >= 52% frustum triangle culling, got ${culledPct.toFixed(1)}%`
  );
});
