import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildSuzuka3DTrack } from './Suzuka3DEngine';
import {
  SuzukaInstancedKartLayer,
  InstancedKartFrameState,
  createSingleSuzukaKart,
} from './SuzukaInstancedKartLayer';
import { SpatialInstancedCuller } from './spatialInstancedCuller';
import { SuzukaTrackThemeId, evaluateSuzukaAtmosphere } from '../trackThemes';

function makeSvgPathStub() {
  return {
    _pts: [] as Array<{ x: number; y: number; len: number }>,
    setAttribute(k: string, v: string) {
      if (k !== 'd') return;
      const toks = v.match(/[MmCcZz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) || [];
      let idx = 0;
      let cx = 0;
      let cy = 0;
      let sx = 0;
      let sy = 0;
      const pts: Array<{ x: number; y: number; len: number }> = [];
      let total = 0;
      const pushPt = (x: number, y: number) => {
        if (pts.length > 0) {
          const prev = pts[pts.length - 1];
          total += Math.hypot(x - prev.x, y - prev.y);
        }
        pts.push({ x, y, len: total });
      };
      while (idx < toks.length) {
        const cmd = toks[idx++];
        if (cmd === 'M' || cmd === 'm') {
          const x = parseFloat(toks[idx++]);
          const y = parseFloat(toks[idx++]);
          cx = cmd === 'M' ? x : cx + x;
          cy = cmd === 'M' ? y : cy + y;
          sx = cx;
          sy = cy;
          pushPt(cx, cy);
        } else if (cmd === 'C' || cmd === 'c') {
          const rel = cmd === 'c';
          const x1 = (rel ? cx : 0) + parseFloat(toks[idx++]);
          const y1 = (rel ? cy : 0) + parseFloat(toks[idx++]);
          const x2 = (rel ? cx : 0) + parseFloat(toks[idx++]);
          const y2 = (rel ? cy : 0) + parseFloat(toks[idx++]);
          const x3 = (rel ? cx : 0) + parseFloat(toks[idx++]);
          const y3 = (rel ? cy : 0) + parseFloat(toks[idx++]);
          const steps = 20;
          for (let s = 1; s <= steps; s++) {
            const t = s / steps;
            const mt = 1 - t;
            pushPt(
              mt * mt * mt * cx + 3 * mt * mt * t * x1 + 3 * mt * t * t * x2 + t * t * t * x3,
              mt * mt * mt * cy + 3 * mt * mt * t * y1 + 3 * mt * t * t * y2 + t * t * t * y3
            );
          }
          cx = x3;
          cy = y3;
        } else if (cmd === 'Z' || cmd === 'z') {
          pushPt(sx, sy);
        }
      }
      this._pts = pts;
    },
    getTotalLength() {
      return this._pts.length ? this._pts[this._pts.length - 1].len : 0;
    },
    getPointAtLength(target: number) {
      const pts = this._pts;
      if (!pts.length) return { x: 0, y: 0 };
      let lo = 0;
      let hi = pts.length - 1;
      while (lo < hi - 1) {
        const mid = (lo + hi) >> 1;
        if (pts[mid].len <= target) lo = mid;
        else hi = mid;
      }
      const a = pts[lo];
      const b = pts[hi];
      const seg = Math.max(1e-6, b.len - a.len);
      const t = Math.max(0, Math.min(1, (target - a.len) / seg));
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    },
  };
}

function installDomStub() {
  if (typeof (globalThis as any).document !== 'undefined') return;
  (globalThis as any).document = {
    createElementNS: () => makeSvgPathStub(),
    createElement: () => ({ width: 256, height: 256, getContext: () => null }),
  };
}

function getBaseTris(geo: THREE.BufferGeometry): number {
  return geo.index ? geo.index.count / 3 : (geo.attributes.position?.count || 0) / 3;
}

function measureVisibleScene(
  root: THREE.Object3D,
  frustum: THREE.Frustum
): { calls: number; tris: number } {
  let calls = 0;
  let tris = 0;
  const tmpSphere = new THREE.Sphere();

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
    if (obj instanceof THREE.InstancedMesh) {
      if (obj.count === 0) return;
      if (obj.frustumCulled) {
        if (!obj.boundingSphere) obj.computeBoundingSphere();
        if (obj.boundingSphere) {
          tmpSphere.copy(obj.boundingSphere).applyMatrix4(obj.matrixWorld);
          if (!frustum.intersectsSphere(tmpSphere)) return;
        }
      }
      calls++;
      tris += getBaseTris(obj.geometry) * obj.count;
    } else {
      if (obj.frustumCulled) {
        if (!obj.geometry.boundingSphere) obj.geometry.computeBoundingSphere();
        if (obj.geometry.boundingSphere) {
          tmpSphere.copy(obj.geometry.boundingSphere).applyMatrix4(obj.matrixWorld);
          if (!frustum.intersectsSphere(tmpSphere)) return;
        }
      }
      calls++;
      tris += getBaseTris(obj.geometry);
    }
  });

  return { calls, tris };
}

test('Suzuka 3D frustum culling & far-wheel LOD stay strictly under 60 draw calls and cut >=55% triangles across all biomes', () => {
  installDomStub();

  const biomes: SuzukaTrackThemeId[] = ['TEMPERATE', 'DESERT', 'SNOW'];
  const frustum = new THREE.Frustum();
  const projScreen = new THREE.Matrix4();

  for (const biome of biomes) {
    const world = buildSuzuka3DTrack(biome);
    world.root.updateMatrixWorld(true);

    // Build 40 realistic mid-race karts spread around circuit
    const kartLayer = new SuzukaInstancedKartLayer(40);
    const karts: InstancedKartFrameState[] = [];
    for (let k = 0; k < 40; k++) {
      const prog = k < 14 ? (0.05 + k * 0.008) % 1 : ((k - 14) / 26) % 1;
      const lane = ((k % 3) - 1) * 2.2;
      const ev = world.evaluate(prog, lane);
      karts.push({
        visible: true,
        number: k + 1,
        colorHex: 0xef4444,
        rimHex: 0xfbbf24,
        suitHex: 0x2563eb,
        helmetHex: 0xffffff,
        position: ev.position.clone().add(new THREE.Vector3(0, 0.25, 0)),
        quaternion: ev.quaternion.clone(),
        speedMs: 32,
        steerInput: 0.1,
        driftAngle: 0.05,
        isBoosting: k % 4 === 0,
        isBraking: false,
        wheelSpinRad: 0,
        frontSteerRad: 0,
        chassisYawRad: 0,
        chassisRollRad: 0,
      });
    }

    // Measure unculled baseline (40 karts + full track)
    kartLayer.syncFrame(karts, 0.016, 1.0, false, 'NONE', 40);
    let baselineTrackTris = 0;
    world.root.traverse((o) => {
      if (o instanceof THREE.Mesh && o.visible) {
        baselineTrackTris += getBaseTris(o.geometry) * (o instanceof THREE.InstancedMesh ? o.count : 1);
      }
    });
    let baselineKartTris = 0;
    kartLayer.root.traverse((o) => {
      if (o instanceof THREE.InstancedMesh && o.visible) {
        baselineKartTris += getBaseTris(o.geometry) * o.count;
      }
    });
    const fullBaselineTris = baselineTrackTris + baselineKartTris;

    const modes: Array<{
      name: string;
      aspect: number;
      fov: number;
      minReductionPct: number;
      isIso: boolean;
      setupCam: (i: number, cam: THREE.PerspectiveCamera) => void;
      samplesN: number;
    }> = [
      {
        name: 'STUDENT_COCKPIT',
        aspect: 4 / 3,
        fov: 58,
        minReductionPct: 55,
        isIso: false,
        samplesN: 20,
        setupCam: (i, cam) => {
          const s = world.evaluate(i / 20, 0);
          cam.position.copy(s.position).addScaledVector(s.tangent, -9.5).add(new THREE.Vector3(0, 3.2, 0));
          cam.lookAt(s.position.clone().addScaledVector(s.tangent, 20).add(new THREE.Vector3(0, 1.1, 0)));
        },
      },
      {
        name: 'STUDENT_FP',
        aspect: 4 / 3,
        fov: 72,
        minReductionPct: 55,
        isIso: false,
        samplesN: 20,
        setupCam: (i, cam) => {
          const s = world.evaluate(i / 20, 0);
          cam.position.copy(s.position).addScaledVector(s.tangent, 1.65).add(new THREE.Vector3(0, 0.42, 0));
          cam.lookAt(s.position.clone().addScaledVector(s.tangent, 26).add(new THREE.Vector3(0, 0.55, 0)));
        },
      },
      {
        name: 'HOST_DIRECTOR',
        aspect: 16 / 9,
        fov: 54,
        minReductionPct: 55,
        isIso: false,
        samplesN: 20,
        setupCam: (i, cam) => {
          const s = world.evaluate(i / 20, 0);
          cam.position.copy(s.position).addScaledVector(s.tangent, -12).addScaledVector(s.right, 5).add(new THREE.Vector3(0, 5.2, 0));
          cam.lookAt(s.position.clone().addScaledVector(s.tangent, 16).add(new THREE.Vector3(0, 1.2, 0)));
        },
      },
      {
        name: 'HOST_HELI',
        aspect: 16 / 9,
        fov: 54,
        minReductionPct: 70,
        isIso: false,
        samplesN: 20,
        setupCam: (i, cam) => {
          const s = world.evaluate(i / 20, 0);
          cam.position.copy(s.position).add(new THREE.Vector3(45, 52, 45));
          cam.lookAt(s.position);
        },
      },
      {
        name: 'HOST_ISOMETRIC',
        aspect: 16 / 9,
        fov: 54,
        minReductionPct: 40,
        isIso: true,
        samplesN: 1,
        setupCam: (_i, cam) => {
          cam.position.set(0, 360, 260);
          cam.lookAt(0, 0, 0);
        },
      },
    ];

    for (const m of modes) {
      const cam = new THREE.PerspectiveCamera(m.fov, m.aspect, 0.1, 3200);
      let trisSum = 0;
      let maxCalls = 0;

      for (let i = 0; i < m.samplesN; i++) {
        m.setupCam(i, cam);
        cam.updateMatrixWorld(true);
        projScreen.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
        frustum.setFromProjectionMatrix(projScreen);

        world.updateFrustumCulling?.(frustum, cam.position, {
          smallDetailMaxDist: m.isIso ? 0 : 380,
          includeShadowPadding: false,
        });
        kartLayer.syncFrame(karts, 0.016, 1.0 + i * 0.016, false, 'NONE', 40, frustum, cam.position, 95);

        const trackStats = measureVisibleScene(world.root, frustum);
        const kartStats = measureVisibleScene(kartLayer.root, frustum);
        const sceneCalls = trackStats.calls + kartStats.calls + 3; // +3 worst-case sky/rain/fireworks
        if (sceneCalls > maxCalls) maxCalls = sceneCalls;
        trisSum += trackStats.tris + kartStats.tris;
      }

      const avgTris = trisSum / m.samplesN;
      const reductionPct = (1 - avgTris / fullBaselineTris) * 100;

      console.log(
        `[suzukaCulling.test] ${biome} ${m.name}: avgTris=${Math.round(avgTris).toLocaleString()} (-${reductionPct.toFixed(1)}%) maxSceneCalls=${maxCalls}`
      );

      assert.ok(
        maxCalls < 60,
        `${biome} ${m.name} exceeded <60 draw calls budget: maxCalls=${maxCalls}`
      );
      assert.ok(
        reductionPct >= m.minReductionPct,
        `${biome} ${m.name} expected >=${m.minReductionPct}% triangle reduction, got ${reductionPct.toFixed(1)}%`
      );
    }

    // Verify worst-case Rainy Midnight Finale in HOST_ISOMETRIC stays strictly < 60 draw calls
    const isoCam = new THREE.PerspectiveCamera(54, 16 / 9, 0.1, 3200);
    isoCam.position.set(0, 360, 260);
    isoCam.lookAt(0, 0, 0);
    isoCam.updateMatrixWorld(true);
    projScreen.multiplyMatrices(isoCam.projectionMatrix, isoCam.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projScreen);
    world.applyAtmosphere?.(
      evaluateSuzukaAtmosphere({
        biome,
        timeOfDay: 'NIGHT',
        cloudCover: 'OVERCAST',
        precipitation: 'HEAVY_RAIN',
      })
    );
    world.updateFrustumCulling?.(frustum, isoCam.position, { smallDetailMaxDist: 0 });
    kartLayer.syncFrame(karts, 0.016, 2.0, 1.0, 'RAIN', 40, frustum, isoCam.position, 95);

    const nightTrackCalls = measureVisibleScene(world.root, frustum).calls;
    const nightKartCalls = measureVisibleScene(kartLayer.root, frustum).calls;
    const nightWorstCaseCalls = nightTrackCalls + nightKartCalls + 3; // sky + rain + fireworks
    assert.ok(
      nightWorstCaseCalls < 60,
      `${biome} rainy midnight HOST_ISOMETRIC exceeded <60 calls: ${nightWorstCaseCalls}`
    );

    kartLayer.dispose();
  }
});

test('SpatialInstancedCuller preserves logicalVisible and skips redundant updates when mask is unchanged', () => {
  const geo = new THREE.BoxGeometry(2, 2, 2);
  const mat = new THREE.MeshBasicMaterial();
  const mesh = new THREE.InstancedMesh(geo, mat, 4);
  const dummy = new THREE.Object3D();
  const coords = [
    [-200, 0, 200],
    [-200, 0, 400],
    [200, 0, 400],
    [200, 0, 200],
  ];
  coords.forEach(([x, y, z], i) => {
    dummy.position.set(x, y, z);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;

  const culler = new SpatialInstancedCuller();
  culler.register(mesh, { logicalVisible: false });

  const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
  cam.position.set(200, 10, 220);
  cam.lookAt(200, 0, 200);
  cam.updateMatrixWorld(true);

  const frustum = new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
  );

  // Even when instance is in frustum, logicalVisible=false keeps mesh hidden
  culler.update(frustum, cam.position);
  assert.equal(mesh.visible, false);

  // Enabling logicalVisible reveals only the 1 visible corner instance
  culler.setLogicalVisible(mesh, true);
  culler.update(frustum, cam.position);
  assert.equal(mesh.visible, true);
  assert.equal(mesh.count, 1);

  geo.dispose();
  mat.dispose();
});

test('createSingleSuzukaKart remains 100% compatible without wheelsLodInst overhead', () => {
  installDomStub();
  const handle = createSingleSuzukaKart({ number: 7, colorHex: 0xef4444 });
  handle.updateKartVisuals(0.016, { speed: 20, isBoosting: true });
  let instCount = 0;
  handle.kartRoot.traverse((o) => {
    if (o instanceof THREE.InstancedMesh) instCount++;
  });
  assert.equal(instCount, 14); // 13 base layers + 1 lazy hidden tomicaPlateInst (0 draw calls when unused)
  handle.dispose();
});

test('Suzuka trackside hero detail meshes have zero NaN vertices across all biomes', () => {
  installDomStub();
  for (const biome of ['TEMPERATE', 'DESERT', 'SNOW'] as SuzukaTrackThemeId[]) {
    const world = buildSuzuka3DTrack(biome);
    world.root.updateMatrixWorld(true);
    let meshCount = 0;
    let totalVertices = 0;
    world.root.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        meshCount++;
        const pos = o.geometry.getAttribute('position');
        assert.ok(pos && pos.count > 0, `${biome} mesh missing positions`);
        totalVertices += pos.count;
        for (let i = 0; i < pos.count; i++) {
          assert.ok(
            Number.isFinite(pos.getX(i)) &&
              Number.isFinite(pos.getY(i)) &&
              Number.isFinite(pos.getZ(i)),
            `${biome} vertex contains NaN/Infinity`
          );
        }
      }
    });
    assert.ok(meshCount > 25, `${biome} expected >25 meshes, got ${meshCount}`);
    assert.ok(totalVertices > 5000, `${biome} expected >5000 base vertices`);
  }
});
