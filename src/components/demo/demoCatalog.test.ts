import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FEATURED_2D_DEMOS,
  FEATURED_3D_DEMOS,
  FALLBACK_ACTIVITIES,
  getDemoMeta,
  isValidDemoId,
} from './demoCatalog';
import { computeGachaInspectCameraPose } from '@/components/student/gacha/ThreeGachaHallWalkStage';

test('isValidDemoId accepts every registered 3D, 2D, and classroom fallback ID and rejects invalid values', () => {
  for (const d of [...FEATURED_3D_DEMOS, ...FEATURED_2D_DEMOS, ...FALLBACK_ACTIVITIES]) {
    assert.equal(isValidDemoId(d.id), true, `Expected ${d.id} to be valid`);
    const meta = getDemoMeta(d.id);
    assert.equal(meta.id, d.id);
    assert.ok(meta.titleEn.length > 0);
    assert.ok(meta.titleJa.length > 0);
  }

  assert.equal(isValidDemoId(null), false);
  assert.equal(isValidDemoId(undefined), false);
  assert.equal(isValidDemoId(''), false);
  assert.equal(isValidDemoId('nonexistent_game'), false);
  assert.equal(isValidDemoId('__proto__'), false);
});

test('computeGachaInspectCameraPose preserves exact landscape offsets and centers/pulls back on portrait phones', () => {
  const phases = ['idle', 'coin_inserting', 'ready_to_crank', 'dropping', 'capsule_ready', 'opening', 'opened'] as const;

  for (const phase of phases) {
    const land16x9 = computeGachaInspectCameraPose(phase, 16 / 9);
    const landS23 = computeGachaInspectCameraPose(phase, 915 / 412);
    assert.deepEqual(land16x9, landS23, `Landscape pose for ${phase} should remain canonical`);
    assert.ok(land16x9.pos[0] > 0, `Landscape ${phase} should offset camera right of left card`);

    const portS23 = computeGachaInspectCameraPose(phase, 412 / 915);
    const portShort = computeGachaInspectCameraPose(phase, 412 / 780);

    for (const port of [portS23, portShort]) {
      assert.equal(port.pos[0], 0, `Portrait ${phase} should center X horizontally`);
      assert.equal(port.look[0], 0, `Portrait ${phase} should look at centered X`);
      assert.ok(port.pos[2] > land16x9.pos[2], `Portrait ${phase} should pull Z further back than landscape`);
      assert.ok(port.look[1] < land16x9.look[1], `Portrait ${phase} should aim lower to clear bottom sheet`);
    }
  }
});
