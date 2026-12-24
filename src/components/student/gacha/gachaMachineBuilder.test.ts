import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  buildGachaMachineRig,
  buildPrizeMedallionMesh,
  type GachaCapsuleCategory,
  type GachaMachineStyle,
} from './gachaMachineBuilder';

function withCanvasStub(fn: () => void) {
  const noop = () => {};
  const gradStub = { addColorStop: noop };
  const ctxStub = {
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '12px sans-serif',
    textAlign: 'center',
    textBaseline: 'middle',
    shadowColor: 'transparent',
    shadowBlur: 0,
    shadowOffsetY: 0,
    globalAlpha: 1,
    fillRect: noop,
    strokeRect: noop,
    clearRect: noop,
    rect: noop,
    setLineDash: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    arcTo: noop,
    ellipse: noop,
    roundRect: noop,
    quadraticCurveTo: noop,
    bezierCurveTo: noop,
    drawImage: noop,
    fill: noop,
    stroke: noop,
    clip: noop,
    save: noop,
    restore: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    setTransform: noop,
    fillText: noop,
    strokeText: noop,
    measureText: (t: string) => ({ width: (t?.length ?? 0) * 10 }),
    createLinearGradient: () => gradStub,
    createRadialGradient: () => gradStub,
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: noop,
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
  try {
    fn();
  } finally {
    (globalThis as any).document = prevDoc;
  }
}

test('Both modern and retro 3D Gachapon machines build at true metric scale with valid vertices', () => {
  withCanvasStub(() => {
    const styles: GachaMachineStyle[] = ['modern', 'retro'];
    const categories: GachaCapsuleCategory[] = ['aura', 'avatar', 'kart', 'title', 'master'];

    for (const style of styles) {
      const rig = buildGachaMachineRig(style);
      rig.group.updateMatrixWorld(true);

      // Verify root scale invariant
      assert.equal(rig.group.scale.x, 1);
      assert.equal(rig.group.scale.y, 1);
      assert.equal(rig.group.scale.z, 1);

      let meshCount = 0;
      rig.group.traverse((obj: any) => {
        if (obj.isMesh && obj.geometry) {
          meshCount++;
          const pos = obj.geometry.attributes?.position;
          if (pos) {
            for (let i = 0; i < pos.count; i++) {
              assert.ok(
                Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)),
                `NaN/Infinity vertex in gacha_machine_${style}`
              );
            }
          }
        }
      });
      assert.ok(meshCount > 10, `Expected detailed meshes on ${style}, got ${meshCount}`);

      // Exclude hidden coin/capsule/sparkles when measuring cabinet silhouette height
      const box = new THREE.Box3();
      rig.group.traverse((obj: any) => {
        if (!obj.visible) return;
        if (obj.isMesh && obj !== rig.crankHitMesh && obj !== rig.coinSlotHitMesh && obj !== rig.dispensedCapsule.hitMesh) {
          let ancestorVisible = true;
          let cur = obj.parent;
          while (cur) {
            if (!cur.visible) {
              ancestorVisible = false;
              break;
            }
            cur = cur.parent;
          }
          if (ancestorVisible) {
            box.expandByObject(obj);
          }
        }
      });

      const size = new THREE.Vector3();
      box.getSize(size);
      assert.ok(
        size.y >= 0.60 && size.y <= 0.90,
        `Gacha machine (${style}) height must be 0.60..0.90m, got ${size.y.toFixed(3)}m`
      );
      assert.ok(
        box.min.y >= -0.03 && box.min.y <= 0.03,
        `Gacha machine (${style}) must be grounded near y=0, got minY=${box.min.y.toFixed(4)}`
      );

      // Exercise dynamic animation & state helpers
      rig.updateCapsules(1.25, 0.85, Math.PI * 0.75);
      rig.setLedState('idle', 0.5);
      rig.setLedState('ready', 1.0);
      rig.setLedState('spinning', 1.5);
      rig.setLedState('win', 2.0);
      rig.sparkleBurst.update(0.45);
      rig.sparkleBurst.update(1.0);
      for (const cat of categories) {
        rig.dispensedCapsule.setCategory(cat);
      }

      rig.dispose();
    }
  });
});

test('buildPrizeMedallionMesh builds valid geometry for every category', () => {
  withCanvasStub(() => {
    const categories: GachaCapsuleCategory[] = ['aura', 'avatar', 'kart', 'title', 'master'];
    for (const cat of categories) {
      const mesh = buildPrizeMedallionMesh({ icon: '🌟', category: cat, label: cat === 'master' ? '+300 XP' : undefined });
      mesh.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(mesh);
      const size = new THREE.Vector3();
      box.getSize(size);
      assert.ok(size.x > 0.08 && size.y > 0.08, `Prize medallion for ${cat} should be visible metric scale`);
    }
  });
});
