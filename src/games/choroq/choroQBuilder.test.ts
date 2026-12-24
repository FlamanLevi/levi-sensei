import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CHOROQ_BLUEPRINTS, CHOROQ_BODY_IDS } from './choroQBlueprints';
import { CHOROQ_PLATE_IDS, CHOROQ_RIM_IDS } from './choroQTextures';
import { buildChoroQVehicle, resolveChoroQPaintColors } from './choroQBuilder';
import type { PaintFinishId } from '@/types/roster';

function installCanvasStub() {
  const noop = () => {};
  const gradStub = { addColorStop: noop };
  const ctxStub = {
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '12px sans-serif',
    textAlign: 'center',
    textBaseline: 'middle',
    fillRect: noop,
    strokeRect: noop,
    clearRect: noop,
    rect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    roundRect: noop,
    fill: noop,
    stroke: noop,
    save: noop,
    restore: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    fillText: noop,
    strokeText: noop,
    createLinearGradient: () => gradStub,
    createRadialGradient: () => gradStub,
  };
  const prevDoc = (globalThis as any).document;
  (globalThis as any).document = {
    createElement: (tag: string) => {
      if (tag === 'canvas') {
        return { width: 256, height: 256, getContext: () => ctxStub };
      }
      return {};
    },
  };
  return () => {
    (globalThis as any).document = prevDoc;
  };
}

test('All 25 Choro-Q blueprints build with zero NaN vertices, metric grounding, and clean dispose()', () => {
  assert.equal(CHOROQ_BODY_IDS.length, 25, 'Expected 25 Choro-Q vehicle blueprints');
  const restoreDoc = installCanvasStub();
  try {
    for (const bodyId of CHOROQ_BODY_IDS) {
      assert.ok(CHOROQ_BLUEPRINTS[bodyId], `Missing blueprint for ${bodyId}`);
      const handle = buildChoroQVehicle({
        bodyId,
        paintId: 'RED_COMET',
        finish: 'gloss',
        plateId: 'racing_white',
        rimId: 'classic_5spoke',
        number: 7,
        includeContactShadow: true,
      });

      assert.equal(handle.root.scale.x, 1);
      assert.equal(handle.root.scale.y, 1);
      assert.equal(handle.root.scale.z, 1);

      handle.root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(handle.root);
      const size = new THREE.Vector3();
      box.getSize(size);
      assert.ok(
        box.min.y >= -0.05 && box.min.y <= 0.05,
        `${bodyId} should be grounded near y=0, got min.y=${box.min.y.toFixed(4)}`
      );
      assert.ok(
        size.z >= 1.3 && size.z <= 2.4,
        `${bodyId} metric length out of bounds [1.3..2.4m], got ${size.z.toFixed(3)}m`
      );

      handle.update(0.016, { speedMs: 8.0, steerRad: 0.25, elapsedSec: 1.2 });
      handle.root.updateMatrixWorld(true);

      let meshCount = 0;
      handle.root.traverse((obj: any) => {
        if (obj.isMesh && obj.geometry) {
          meshCount++;
          const pos = obj.geometry.attributes?.position;
          if (pos) {
            for (let i = 0; i < pos.count; i++) {
              assert.ok(
                Number.isFinite(pos.getX(i)) &&
                  Number.isFinite(pos.getY(i)) &&
                  Number.isFinite(pos.getZ(i)),
                `NaN/Infinity vertex in ${bodyId}`
              );
            }
          }
        }
      });
      assert.ok(meshCount >= 10, `Expected body + 4 wheels + rims + plate + shadow on ${bodyId}, got ${meshCount}`);

      handle.dispose();
    }
  } finally {
    restoreDoc();
  }
});

test('All 3 finishes, 13 license plates, and 11 wheel rims build cleanly', () => {
  const restoreDoc = installCanvasStub();
  try {
    const finishes: PaintFinishId[] = ['gloss', 'metallic', 'pearlescent'];
    for (const fin of finishes) {
      const resolved = resolveChoroQPaintColors(`RED_COMET:${fin}`);
      assert.equal(resolved.finish, fin);
      assert.equal(resolved.liveryId, 'RED_COMET');
      const h = buildChoroQVehicle({ bodyId: 'jdm_gtr', paintId: `RED_COMET:${fin}` });
      h.update(0.016, { speedMs: 4, elapsedSec: 0.5 });
      h.dispose();
    }

    assert.equal(CHOROQ_PLATE_IDS.length, 13);
    for (const plateId of CHOROQ_PLATE_IDS) {
      const h = buildChoroQVehicle({ bodyId: 'work_patrol', plateId, number: 42, classLabel: '6-1' });
      h.dispose();
    }

    assert.equal(CHOROQ_RIM_IDS.length, 11);
    for (const rimId of CHOROQ_RIM_IDS) {
      const h = buildChoroQVehicle({ bodyId: 'race_gt3', rimId });
      h.dispose();
    }
  } finally {
    restoreDoc();
  }
});
