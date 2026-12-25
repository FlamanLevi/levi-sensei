import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  buildGachaHallRow,
  HALL_MACHINE_SPACING,
  type GachaHallMachineSlot,
} from './gachaHallRowBuilder';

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
  try {
    fn();
  } finally {
    (globalThis as any).document = prevDoc;
  }
}

test('Batched 6-machine wing Hall Row stays <= 12 draw calls, zero NaN vertices, valid hit boxes & clean dispose()', () => {
  const machines: GachaHallMachineSlot[] = [
    { id: 'avatars_animals', style: 'modern', titleEn: 'Animals', titleJa: 'どうぶつ', costGold: 25, accentHex: 0x16a34a },
    { id: 'avatars_sports', style: 'modern', titleEn: 'Sports', titleJa: 'スポーツ', costGold: 25, accentHex: 0xea580c },
    { id: 'avatars_jp_food', style: 'modern', titleEn: 'JP Food', titleJa: '和食', costGold: 25, accentHex: 0xdc2626 },
    { id: 'avatars_western_food', style: 'modern', titleEn: 'Western', titleJa: '洋食', costGold: 25, accentHex: 0xec4899 },
    { id: 'avatars_vehicles', style: 'modern', titleEn: 'Vehicles', titleJa: 'のりもの', costGold: 25, accentHex: 0x0284c7 },
    { id: 'avatars_magic_misc', style: 'retro', titleEn: 'Magic', titleJa: 'まほう', costGold: 25, accentHex: 0x9333ea },
  ];

  withCanvasStub(() => {
    const row = buildGachaHallRow({
      machines,
      activeMachineId: 'avatars_jp_food',
      wingTitleEn: 'Avatar Pop Wing',
      wingTitleJa: 'アバター・国旗ホール',
      wingAccentHex: 0xdc2626,
    });

    assert.equal(row.activeIndex, 2);
    assert.equal(row.activeX, 2 * HALL_MACHINE_SPACING);
    assert.equal(row.neighborHitBoxes.length, 5);
    assert.ok(!row.neighborHitBoxes.some((b) => b.machineId === 'avatars_jp_food'));

    row.group.updateMatrixWorld(true);
    let meshCount = 0;
    row.group.traverse((obj: any) => {
      if (obj.isMesh && obj.geometry) {
        meshCount++;
        const pos = obj.geometry.attributes?.position;
        if (pos) {
          for (let i = 0; i < pos.count; i++) {
            assert.ok(
              Number.isFinite(pos.getX(i)) &&
                Number.isFinite(pos.getY(i)) &&
                Number.isFinite(pos.getZ(i)),
              'NaN/Infinity vertex in gachaHallRow'
            );
          }
        }
      }
    });

    assert.ok(meshCount >= 6 && meshCount <= 12, `Expected batched Hall Row meshes in [6..12], got ${meshCount}`);

    const box = new THREE.Box3().setFromObject(row.group);
    assert.ok(Number.isFinite(box.min.y), 'Hall Row min.y must be finite');
    assert.ok(box.max.y > 0.85, 'Expected overhead wing banner above machines');

    row.dispose();
  });
});
