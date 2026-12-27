import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GACHA_MACHINES } from '@/services/rewardCatalog';
import { buildGachaMachineRig } from './gachaMachineBuilder';
import {
  buildGachaStoreLayout,
  PLAYER_EYE_HEIGHT,
  PLAYER_SPAWN,
  STORE_STACK_STEP_Y,
} from './gachaStoreLayout';
import { buildGachaStoreWorld } from './gachaStoreWorldBuilder';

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
    ellipse: noop,
    roundRect: noop,
    quadraticCurveTo: noop,
    bezierCurveTo: noop,
    fill: noop,
    stroke: noop,
    save: noop,
    restore: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    fillText: noop,
    strokeText: noop,
    drawImage: noop,
    getImageData: (_x: number, _y: number, w: number, h: number) => ({
      data: new Uint8ClampedArray(Math.max(1, w * h * 4)),
    }),
    putImageData: noop,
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

function countTrueDrawCalls(root: THREE.Object3D): number {
  let calls = 0;
  root.traverse((obj) => {
    if (!obj.visible) return;
    let cur: THREE.Object3D | null = obj.parent;
    while (cur) {
      if (!cur.visible) return;
      cur = cur.parent;
    }
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const inst = mesh as THREE.InstancedMesh;
    if (inst.isInstancedMesh && inst.count <= 0) return;
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      calls += mesh.geometry.groups.length || mat.length;
    } else {
      calls += 1;
    }
  });
  return calls;
}

function makeCameraFrustum(pos: [number, number, number], lookAt: [number, number, number]): THREE.Frustum {
  const cam = new THREE.PerspectiveCamera(56, 16 / 9, 0.08, 45);
  cam.position.set(pos[0], pos[1], pos[2]);
  cam.lookAt(lookAt[0], lookAt[1], lookAt[2]);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  const mat = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  return new THREE.Frustum().setFromProjectionMatrix(mat);
}

test('buildGachaStoreWorld builds 33 active + 82 decorative units with zero NaN, frustum culling, VIP barrier toggle, hot-swap & middle-row-only raycast', () => {
  withCanvasStub(() => {
    const layout = buildGachaStoreLayout(GACHA_MACHINES);
    assert.equal(layout.placements.length, 33);
    assert.equal(layout.decorativeSlots.length, 82);

    const world = buildGachaStoreWorld({ layout });

    // Zero NaN vertices across entire store
    world.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const posAttr = mesh.geometry.getAttribute('position');
      if (!posAttr) return;
      for (let i = 0; i < posAttr.count * posAttr.itemSize; i++) {
        assert.ok(Number.isFinite(posAttr.array[i]), `Non-finite vertex in ${mesh.name}`);
      }
    });

    // Verify cozy storefront exterior, glass, live-vs-inactive cabinet layers, showroom signs & barrier exist
    const requiredNames = [
      'store_town_exterior',
      'store_storefront_glass',
      'basic_modern_live_bezel',
      'basic_modern_panel_live',
      'basic_modern_panel_inactive',
      'store_grand_arch_sign',
      'store_wing_sign_vip',
      'store_wing_sign_showroom',
      'store_showroom_sign_0',
      'store_showroom_sign_1',
      'store_showroom_sign_2',
      'vip_showroom_barrier',
    ];
    for (const name of requiredNames) {
      assert.ok(world.group.getObjectByName(name), `Expected mesh ${name} in store world`);
    }

    // Verify setVipGateUnlocked toggles barrier visibility
    const barrier = world.group.getObjectByName('vip_showroom_barrier')!;
    world.setVipGateUnlocked(false);
    assert.equal(barrier.visible, true, 'Locked VIP barrier must be visible');
    world.setVipGateUnlocked(true);
    assert.equal(barrier.visible, false, 'Unlocked VIP barrier must be hidden');
    world.setVipGateUnlocked(false);
    assert.equal(barrier.visible, true, 'Re-locking VIP barrier must restore visibility');

    // Regression guard: Grand Header bottom (y > 2.60) sits strictly above North VIP sign top (y < 2.40)
    const archMesh = world.group.getObjectByName('store_grand_arch_sign') as THREE.Mesh;
    const vipSignMesh = world.group.getObjectByName('store_wing_sign_vip') as THREE.Mesh;
    archMesh.geometry.computeBoundingBox();
    vipSignMesh.geometry.computeBoundingBox();
    const archMinY = archMesh.position.y + (archMesh.geometry.boundingBox?.min.y ?? 0);
    const vipMaxY = vipSignMesh.position.y + (vipSignMesh.geometry.boundingBox?.max.y ?? 0);
    assert.ok(
      archMinY > 2.60 && vipMaxY < 2.40 && archMinY > vipMaxY + 0.2,
      `Grand Header bottom (${archMinY.toFixed(2)}) must sit cleanly above VIP sign top (${vipMaxY.toFixed(2)})`
    );

    // Facing North from spawn eye height -> sees active machines
    const northFrustum = makeCameraFrustum(
      [PLAYER_SPAWN.x, PLAYER_EYE_HEIGHT, PLAYER_SPAWN.z],
      [PLAYER_SPAWN.x, PLAYER_EYE_HEIGHT, 0]
    );
    const visNorth = world.updateVisibility(northFrustum, null);
    assert.ok(visNorth.visibleBasicCount > 0, 'North camera should see machines');

    // Facing South from entrance foyer -> culls machines behind camera
    const southFrustum = makeCameraFrustum([0, PLAYER_EYE_HEIGHT, 1.5], [0, PLAYER_EYE_HEIGHT, 6.0]);
    const visSouth = world.updateVisibility(southFrustum, null);
    assert.ok(visSouth.culledCount > 0, 'South camera must cull out-of-view machines');
    assert.ok(
      visSouth.visibleBasicCount < visNorth.visibleBasicCount,
      `Expected fewer machines facing South (${visSouth.visibleBasicCount}) than North (${visNorth.visibleBasicCount})`
    );

    // Hot-swap removes exactly 1 basic LOD0 active machine (never hides decorative window dressing)
    const target = layout.placements.find((p) => p.machineId === 'tomica_jdm')!;
    assert.ok(target, 'Expected tomica_jdm placement');
    const inspectFrustum = makeCameraFrustum(
      [target.x + target.forwardX * 1.4, target.y + 0.39, target.z + target.forwardZ * 1.4],
      [target.x, target.y + 0.34, target.z]
    );
    const beforeSwap = world.updateVisibility(inspectFrustum, null);
    const afterSwap = world.updateVisibility(inspectFrustum, target.machineId);
    assert.equal(
      afterSwap.visibleBasicCount,
      beforeSwap.visibleBasicCount - 1,
      'Hot-swapping active machine must hide exactly 1 LOD0 active instance'
    );

    // Raycast hits active middle-row machine at target.y + 0.34
    const rayOrigin = new THREE.Vector3(target.interactX, target.y + 0.34, target.interactZ);
    const rayDir = new THREE.Vector3(target.x - rayOrigin.x, 0, target.z - rayOrigin.z).normalize();
    const hit = world.raycastMachine(new THREE.Ray(rayOrigin, rayDir));
    assert.ok(hit, 'Raycast should hit middle-row tomica_jdm');
    assert.equal(hit.machineId, target.machineId);

    // Raycast aimed at the decorative top-row unit above tomica_jdm must NOT hit any interactive machine
    const topOrigin = new THREE.Vector3(target.interactX, target.y + STORE_STACK_STEP_Y + 0.34, target.interactZ);
    const topHit = world.raycastMachine(new THREE.Ray(topOrigin, rayDir));
    assert.equal(topHit, null, 'Top-row decorative window-dressing unit must not be raycast-interactive');

    assert.doesNotThrow(() => world.dispose());
  });
});

test('Draw-call budget: First-Person Walk Mode <= 35 and Inspect Mode (Main Hall & VIP Showroom) < 60', () => {
  withCanvasStub(() => {
    const layout = buildGachaStoreLayout(GACHA_MACHINES);
    const world = buildGachaStoreWorld({ layout });

    // First-Person Walk Mode: store looking North from spawn eye level
    const walkFrustum = makeCameraFrustum(
      [PLAYER_SPAWN.x, PLAYER_EYE_HEIGHT, PLAYER_SPAWN.z],
      [PLAYER_SPAWN.x, PLAYER_EYE_HEIGHT, 0]
    );
    world.updateVisibility(walkFrustum, null);
    const walkCalls = countTrueDrawCalls(world.group);
    assert.ok(walkCalls <= 35, `Walk Mode draw calls must be <= 35, got ${walkCalls}`);

    // Inspect Mode: Main Hall tomica_jdm + VIP Showroom vip_scitizia_c1 + vip_sky_jets
    const targets = [
      layout.placements.find((p) => p.machineId === 'tomica_jdm')!,
      layout.placements.find((p) => p.machineId === 'vip_scitizia_c1')!,
      layout.placements.find((p) => p.machineId === 'vip_sky_jets')!,
    ];

    for (const target of targets) {
      assert.ok(target, 'Expected inspect target placement');
      const camPos: [number, number, number] = [
        target.x + target.forwardX * 1.06,
        target.y + 0.39,
        target.z + target.forwardZ * 1.06,
      ];
      const camLook: [number, number, number] = [target.x, target.y + 0.34, target.z];
      const inspectFrustum = makeCameraFrustum(camPos, camLook);
      world.setVipGateUnlocked(target.wingId === 'showroom');
      world.updateVisibility(inspectFrustum, target.machineId);
      const storeCallsInInspect = countTrueDrawCalls(world.group);

      for (const style of ['modern', 'retro'] as const) {
        const hero = buildGachaMachineRig(style, {
          titleEn: target.titleEn,
          titleJa: target.titleJa,
          costGold: target.costGold,
          accentHex: target.accentHex,
        });
        const heroCalls = countTrueDrawCalls(hero.group);
        const totalCalls = storeCallsInInspect + heroCalls;
        assert.ok(
          totalCalls < 60,
          `Inspect Mode (${target.machineId}/${style}) draw calls must be < 60, got ${totalCalls} (store=${storeCallsInInspect}, hero=${heroCalls})`
        );
        hero.dispose();
      }
    }

    world.dispose();
  });
});
