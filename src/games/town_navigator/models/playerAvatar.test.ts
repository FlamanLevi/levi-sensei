import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildPlayerAvatar } from './playerAvatar';

function installCanvasStub(): () => void {
  const prevDoc = (globalThis as unknown as { document?: unknown }).document;
  const noop = () => {};
  const gradStub = { addColorStop: noop };
  const ctxStub = {
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'round',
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
    createLinearGradient: () => gradStub,
    createRadialGradient: () => gradStub,
    measureText: (t: string) => ({ width: t.length * 7 }),
  };

  (globalThis as unknown as { document: unknown }).document = {
    createElement: (tag: string) => {
      if (tag === 'canvas') {
        return {
          width: 256,
          height: 256,
          getContext: () => ctxStub,
          toDataURL: () => '',
        };
      }
      return {};
    },
  };

  return () => {
    (globalThis as unknown as { document?: unknown }).document = prevDoc;
  };
}

function assertFiniteTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    assert.ok(Number.isFinite(obj.position.x) && Number.isFinite(obj.position.y) && Number.isFinite(obj.position.z));
    assert.ok(Number.isFinite(obj.rotation.x) && Number.isFinite(obj.rotation.y) && Number.isFinite(obj.rotation.z));
    const m = obj as THREE.Mesh;
    if (m.isMesh && m.geometry) {
      const pos = m.geometry.getAttribute('position');
      if (pos) {
        for (let i = 0; i < pos.count; i++) {
          assert.ok(
            Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)),
            `NaN vertex on mesh ${m.name}`
          );
        }
      }
    }
  });
}

test('playerAvatar rest bounds match elementary student scale (1 unit = 1m) and ground flush', () => {
  const restore = installCanvasStub();
  try {
    for (const cfg of [
      { outfit: 'SCHOOL' as const, headgear: 'CAP' as const },
      { outfit: 'TRACK' as const, headgear: 'HEADBAND' as const },
      { outfit: 'UNDOKAI_RED' as const, headgear: 'NONE' as const },
    ]) {
      const av = buildPlayerAvatar(cfg);
      av.resetAnimation();
      av.group.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(av.group);
      assert.ok(
        box.min.y >= -0.02 && box.min.y <= 0.02,
        `Expected ground flush min.y in [-0.02, 0.02], got ${box.min.y}`
      );
      assert.ok(
        box.max.y >= 1.20 && box.max.y <= 1.38,
        `Expected student height max.y in [1.20, 1.38], got ${box.max.y}`
      );

      let meshCount = 0;
      av.group.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) meshCount++;
      });
      const maxMeshes = cfg.outfit === 'SCHOOL' ? 15 : 13;
      assert.ok(meshCount <= maxMeshes, `Expected <= ${maxMeshes} batched meshes for ${cfg.outfit}/${cfg.headgear}, got ${meshCount}`);
    }
  } finally {
    restore();
  }
});

test('playerAvatar articulated knee, elbow, head counter-twist, and postures stay anatomically valid', () => {
  const restore = installCanvasStub();
  try {
    const av = buildPlayerAvatar({ outfit: 'TRACK', headgear: 'HEADBAND' });
    const dt = 1 / 60;

    let maxRunKnee = 0;
    let minRunElbow = 0;
    for (let i = 0; i < 120; i++) {
      av.updateAnimation(true, dt, 1.25, 'RUN');
      assert.ok(av.leftKnee.rotation.x >= 0, `RUN leftKnee hyperextended: ${av.leftKnee.rotation.x}`);
      assert.ok(av.rightKnee.rotation.x >= 0, `RUN rightKnee hyperextended: ${av.rightKnee.rotation.x}`);
      assert.ok(av.leftElbow.rotation.x <= 0, `RUN leftElbow bent backward: ${av.leftElbow.rotation.x}`);
      assert.ok(av.rightElbow.rotation.x <= 0, `RUN rightElbow bent backward: ${av.rightElbow.rotation.x}`);
      assert.ok(
        av.body.rotation.y * av.headGroup.rotation.y <= 0,
        `Expected head yaw to counter-rotate torso yaw`
      );
      maxRunKnee = Math.max(maxRunKnee, av.leftKnee.rotation.x, av.rightKnee.rotation.x);
      minRunElbow = Math.min(minRunElbow, av.leftElbow.rotation.x, av.rightElbow.rotation.x);
    }
    assert.ok(maxRunKnee > 0.9, `Expected peak RUN knee flexion > 0.9 rad, got ${maxRunKnee}`);
    assert.ok(minRunElbow < -1.0, `Expected RUN elbow bend < -1.0 rad, got ${minRunElbow}`);
    assertFiniteTree(av.group);

    for (let i = 0; i < 120; i++) {
      av.updateAnimation(true, dt, 1.0, 'WALK');
      assert.ok(av.leftKnee.rotation.x >= 0 && av.rightKnee.rotation.x >= 0);
      assert.ok(av.leftElbow.rotation.x <= 0 && av.rightElbow.rotation.x <= 0);
    }
    assertFiniteTree(av.group);

    let maxTrailKnee = 0;
    for (let i = 1; i < 120; i++) {
      const jumpProgress = i / 120;
      av.updateAnimation(true, dt, 1.0, 'HURDLE_JUMP', { jumpProgress });
      assert.ok(av.leftKnee.rotation.x >= 0 && av.rightKnee.rotation.x >= 0);
      assert.ok(av.leftElbow.rotation.x <= 0 && av.rightElbow.rotation.x <= 0);
      maxTrailKnee = Math.max(maxTrailKnee, av.leftKnee.rotation.x);
    }
    assert.ok(maxTrailKnee > 1.1, `Expected HURDLE_JUMP trail knee tuck > 1.1 rad, got ${maxTrailKnee}`);
    assertFiniteTree(av.group);

    for (let i = 0; i < 120; i++) {
      av.updateAnimation(true, dt, 1.0, 'BIKE');
      assert.ok(av.leftKnee.rotation.x >= 0 && av.rightKnee.rotation.x >= 0);
      assert.ok(av.leftElbow.rotation.x <= 0 && av.rightElbow.rotation.x <= 0);
    }
    assertFiniteTree(av.group);
  } finally {
    restore();
  }
});
