import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GachaCapsulePhysicsWorld,
  loadGachaRapier,
} from './gachaCapsulePhysics';
import { INTERNAL_CAPSULE_COUNT, type GachaMachineStyle } from './gachaMachineBuilder';

test('Rapier3D capsule physics settles, stirs on crank, collapses on dispense & restores cleanly', async () => {
  const RAPIER = await loadGachaRapier();
  assert.ok(RAPIER, 'Expected Rapier3D WASM to load in Node test environment');

  const styles: GachaMachineStyle[] = ['modern', 'retro'];
  for (const style of styles) {
    const world = new GachaCapsulePhysicsWorld(RAPIER, style, INTERNAL_CAPSULE_COUNT, 4242);
    assert.equal(world.capsuleCount, INTERNAL_CAPSULE_COUNT);
    assert.equal(world.positions.length, INTERNAL_CAPSULE_COUNT * 3);
    assert.equal(world.quaternions.length, INTERNAL_CAPSULE_COUNT * 4);

    // 1. Settle 45 frames
    for (let f = 0; f < 45; f++) {
      world.step(1 / 60, 0);
    }

    const settled = new Float32Array(world.positions);
    for (let i = 0; i < INTERNAL_CAPSULE_COUNT; i++) {
      const x = settled[i * 3 + 0];
      const y = settled[i * 3 + 1];
      const z = settled[i * 3 + 2];
      assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z), `NaN in ${style} capsule ${i}`);
      if (style === 'modern') {
        assert.ok(x >= -0.115 && x <= 0.115, `Modern capsule x=${x.toFixed(3)} out of bounds`);
        assert.ok(y >= 0.415 && y <= 0.63, `Modern capsule y=${y.toFixed(3)} out of bounds`);
        assert.ok(z >= -0.08 && z <= 0.08, `Modern capsule z=${z.toFixed(3)} out of bounds`);
      } else {
        const dist = Math.hypot(x, y - 0.518, z);
        assert.ok(dist <= 0.132, `Retro capsule radial dist=${dist.toFixed(3)} exceeds dome wall`);
      }
    }

    // 2. Crank 0 -> 2π over 45 frames and confirm measurable physical displacement
    let maxDisp = 0;
    for (let f = 1; f <= 45; f++) {
      world.step(1 / 60, (f / 45) * Math.PI * 2);
    }
    for (let i = 0; i < INTERNAL_CAPSULE_COUNT; i++) {
      const dx = world.positions[i * 3 + 0] - settled[i * 3 + 0];
      const dy = world.positions[i * 3 + 1] - settled[i * 3 + 1];
      const dz = world.positions[i * 3 + 2] - settled[i * 3 + 2];
      const d = Math.hypot(dx, dy, dz);
      if (d > maxDisp) maxDisp = d;
    }
    assert.ok(maxDisp > 0.008, `Expected cranking paddle to displace ${style} capsules (>0.008m), got ${maxDisp.toFixed(4)}m`);

    // 3. Dispense collapse hides lowest capsule and restocks after 0.35s
    world.triggerDispenseCollapse();
    assert.ok(world.getHiddenIndex() >= 0, `Expected hiddenIndex >= 0 after collapse in ${style}`);
    for (let f = 0; f < 22; f++) {
      world.step(1 / 60, Math.PI * 2);
    }
    assert.equal(world.getHiddenIndex(), -1, `Expected hiddenIndex to restock to -1 after ~0.36s in ${style}`);

    // 4. Dome tap nudge keeps values finite
    world.nudgePile();
    world.step(1 / 60, Math.PI * 2);
    for (let i = 0; i < world.positions.length; i++) {
      assert.ok(Number.isFinite(world.positions[i]), `Non-finite position after nudge in ${style}`);
    }

    world.dispose();
    // Idempotent dispose should be safe
    world.dispose();
  }
});
