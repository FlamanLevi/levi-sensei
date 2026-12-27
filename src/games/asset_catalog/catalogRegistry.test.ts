import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ASSET_CATALOG, ASSET_CATEGORIES, findCatalogAsset } from './catalogRegistry';

test('3D Asset Catalogue has unique IDs, valid categories, and non-empty unique variants', () => {
  assert.ok(ASSET_CATALOG.length >= 40, `Expected at least 40 registered 3D assets, got ${ASSET_CATALOG.length}`);
  const validCategories = new Set(ASSET_CATEGORIES.map((c) => c.id));
  const seenIds = new Set<string>();

  for (const asset of ASSET_CATALOG) {
    assert.ok(!seenIds.has(asset.id), `Duplicate asset id: ${asset.id}`);
    seenIds.add(asset.id);
    assert.ok(validCategories.has(asset.category), `Unknown category ${asset.category} on ${asset.id}`);
    assert.ok(asset.nameEn.trim().length > 0, `Missing English name on ${asset.id}`);
    assert.ok(asset.nameJa.trim().length > 0, `Missing Japanese name on ${asset.id}`);
    assert.ok(asset.variants.length >= 1, `Asset ${asset.id} must have at least 1 variant`);

    const seenVariants = new Set<string>();
    for (const v of asset.variants) {
      assert.ok(!seenVariants.has(v.id), `Duplicate variant ${v.id} on ${asset.id}`);
      seenVariants.add(v.id);
    }

    if (asset.actions) {
      for (const action of asset.actions) {
        assert.ok(
          action.options.some((o) => o.value === action.defaultValue),
          `Action ${action.id} on ${asset.id} has invalid defaultValue ${action.defaultValue}`
        );
      }
    }
  }
});

test('Every category is populated and key flagship assets resolve via findCatalogAsset', () => {
  for (const cat of ASSET_CATEGORIES) {
    const items = ASSET_CATALOG.filter((a) => a.category === cat.id);
    assert.ok(items.length > 0, `Category ${cat.id} has no assets`);
  }

  const train4 = findCatalogAsset('commuter_train_4car');
  assert.equal(train4.id, 'commuter_train_4car');
  assert.equal(train4.variants.length, 12, 'Expected all 12 Tokyo Station line palettes on 4-car train');

  const crossing = findCatalogAsset('fumikiri_crossing');
  assert.equal(crossing.id, 'fumikiri_crossing');
  assert.equal(crossing.variants.length, 2);

  // Unknown ID falls back safely to the first asset
  const fallback = findCatalogAsset('non_existent_asset_xyz');
  assert.equal(fallback.id, ASSET_CATALOG[0].id);

  // Verify consolidated flagship assets, Suzuka trackside landmarks & unified student Undokai variants
  for (const id of [
    'living_town_vehicle',
    'suzuka_kart',
    'suzuka_start_gantry',
    'suzuka_grandstand',
    'suzuka_pit_complex',
    'suzuka_ferris_wheel',
    'suzuka_esl_archway',
    'suzuka_overpass_bridge',
    'suzuka_infield_lake',
    'polyhedral_dice',
    'gacha_machine',
    'tomica_vehicles',
  ]) {
    assert.equal(findCatalogAsset(id).id, id, `Expected ${id} in ASSET_CATALOG`);
  }
  assert.equal(findCatalogAsset('suzuka_kart').variants.length, 15);
  assert.equal(findCatalogAsset('tomica_vehicles').variants.length, 25);
  assert.equal(findCatalogAsset('suzuka_grandstand').variants.length, 5);
  assert.equal(findCatalogAsset('suzuka_esl_archway').variants.length, 6);
  assert.ok(
    findCatalogAsset('suzuka_start_gantry').actions?.some((a) => a.id === 'lights'),
    'Expected FIA start lights action on suzuka_start_gantry'
  );
  const student = findCatalogAsset('player_avatar');
  assert.ok(student.variants.some((v) => v.id === 'undokai_red'), 'Expected undokai_red variant on player_avatar');
  assert.ok(student.variants.some((v) => v.id === 'undokai_white'), 'Expected undokai_white variant on player_avatar');
});

test('Every catalog asset mounts cleanly with zero NaN vertices, valid bounding box, and clean dispose()', () => {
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
    for (const asset of ASSET_CATALOG) {
      const mounted = asset.mount(asset.variants[0].id);
      assert.ok(mounted.group, `${asset.id} did not return a group`);
      mounted.group.updateMatrixWorld(true);

      let meshCount = 0;
      mounted.group.traverse((obj: any) => {
        if (obj.isMesh && obj.geometry) {
          meshCount++;
          const pos = obj.geometry.attributes?.position;
          if (pos) {
            for (let i = 0; i < pos.count; i++) {
              assert.ok(
                Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)),
                `NaN/Infinity vertex in ${asset.id}`
              );
            }
          }
        }
      });
      assert.ok(meshCount > 0, `${asset.id} produced 0 meshes`);

      // Enforce universal 1 Three.js unit = 1 meter scale invariant for tabletop assets
      const box = new THREE.Box3().setFromObject(mounted.group);
      const size = new THREE.Vector3();
      box.getSize(size);
      const maxDim = Math.max(size.x, size.y, size.z);
      if (asset.category === 'culinary') {
        assert.ok(
          maxDim >= 0.15 && maxDim <= 0.65,
          `Culinary asset ${asset.id} must be in real-world meters (0.15..0.65m), got ${maxDim.toFixed(3)}m`
        );
      } else if (asset.id === 'polyhedral_dice') {
        assert.ok(
          maxDim >= 0.02 && maxDim <= 0.12,
          `Dice asset ${asset.id} must be in real-world meters (0.02..0.12m), got ${maxDim.toFixed(3)}m`
        );
      } else if (asset.id === 'gacha_machine') {
        assert.ok(
          size.y >= 0.55 && size.y <= 0.95,
          `Gacha machine asset ${asset.id} must be in real-world meters (0.55..0.95m), got ${size.y.toFixed(3)}m`
        );
      } else if (asset.id === 'tomica_vehicles') {
        assert.ok(
          maxDim >= 1.85 && maxDim <= 2.95,
          `Tomica asset ${asset.id} must be in real-world meters (1.85..2.95m), got ${maxDim.toFixed(3)}m`
        );
      }

      mounted.dispose();
    }
  } finally {
    (globalThis as any).document = prevDoc;
  }
});

test('CC0 Vehicle Previews category ships 10 packs / 130 valid glTF 2.0 GLB files & Kenney textures on disk', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { CC0_VEHICLE_PACKS } = await import('./cc0VehicleManifest');

  const cc0Assets = ASSET_CATALOG.filter((a) => a.category === 'cc0_vehicles');
  assert.equal(cc0Assets.length, 10, `Expected 10 CC0 preview packs, got ${cc0Assets.length}`);

  const totalVariants = cc0Assets.reduce((sum, a) => sum + a.variants.length, 0);
  assert.equal(totalVariants, 130, `Expected 130 CC0 preview variants, got ${totalVariants}`);

  for (const pack of CC0_VEHICLE_PACKS) {
    for (const v of pack.variants) {
      const filePath = path.resolve(process.cwd(), 'public', v.url.replace(/^\//, ''));
      assert.ok(fs.existsSync(filePath), `Missing CC0 GLB file: ${filePath}`);
      const fd = fs.openSync(filePath, 'r');
      const header = Buffer.alloc(8);
      fs.readSync(fd, header, 0, 8, 0);
      fs.closeSync(fd);
      assert.equal(header.readUInt32LE(0), 0x46546c67, `Invalid glTF magic in ${v.url}`);
      assert.equal(header.readUInt32LE(4), 2, `Expected glTF v2 in ${v.url}`);
    }
  }

  for (const texRel of [
    'public/models/cc0_vehicles/kenney_car/Textures/colormap.png',
    'public/models/cc0_vehicles/kenney_toy/Textures/colormap.png',
    'public/models/cc0_vehicles/kenney_train/Textures/colormap.png',
  ]) {
    assert.ok(fs.existsSync(path.resolve(process.cwd(), texRel)), `Missing Kenney texture: ${texRel}`);
  }

  const scitiziaAssets = cc0Assets.filter((a) => a.id.startsWith('cc0_scitizia_'));
  assert.equal(scitiziaAssets.length, 7, `Expected 7 Scitizia packs, got ${scitiziaAssets.length}`);
  for (const asset of scitiziaAssets) {
    const actionIds = (asset.actions ?? []).map((a) => a.id);
    assert.ok(actionIds.includes('paint_mode'), `Missing paint_mode on ${asset.id}`);
    assert.ok(actionIds.includes('finish'), `Missing finish on ${asset.id}`);
    assert.ok(actionIds.includes('livery'), `Missing livery on ${asset.id}`);
    assert.ok(actionIds.includes('scale_mode'), `Missing scale_mode on ${asset.id}`);
    const paintAction = asset.actions!.find((a) => a.id === 'paint_mode')!;
    assert.equal(
      paintAction.defaultValue,
      'clean',
      `Expected paint_mode defaultValue 'clean' on ${asset.id}`
    );
  }

  const { GARAGE_PAINT_SWATCHES } = await import('@/services/rewardCatalog');
  for (const asset of ASSET_CATALOG) {
    const liveryAction = asset.actions?.find((a) => a.id === 'livery');
    if (liveryAction) {
      for (const opt of liveryAction.options) {
        assert.ok(
          GARAGE_PAINT_SWATCHES[opt.value],
          `Unknown livery swatch "${opt.value}" on ${asset.id}`
        );
      }
    }
  }

  const sampleScitizia = scitiziaAssets[0];
  const mounted = sampleScitizia.mount(sampleScitizia.variants[0].id);
  mounted.onAction?.('paint_mode', 'clean');
  mounted.onAction?.('finish', 'pearlescent');
  mounted.onAction?.('livery', 'BLUE_LIGHTNING');
  mounted.onAction?.('paint_mode', 'original');
  mounted.dispose();

  const kenneyVehicleAssets = cc0Assets.filter((a) => a.id.startsWith('cc0_kenney_'));
  assert.equal(
    kenneyVehicleAssets.length,
    3,
    `Expected 3 Kenney vehicle packs, got ${kenneyVehicleAssets.length}`
  );
  for (const asset of kenneyVehicleAssets) {
    const actionIds = (asset.actions ?? []).map((a) => a.id);
    assert.ok(actionIds.includes('paint_mode'), `Missing paint_mode on ${asset.id}`);
    assert.ok(actionIds.includes('finish'), `Missing finish on ${asset.id}`);
    assert.ok(actionIds.includes('livery'), `Missing livery on ${asset.id}`);
    assert.ok(actionIds.includes('scale_mode'), `Missing scale_mode on ${asset.id}`);
    const paintAction = asset.actions!.find((a) => a.id === 'paint_mode')!;
    assert.equal(
      paintAction.defaultValue,
      'original',
      `Expected paint_mode defaultValue 'original' on ${asset.id}`
    );
  }
  const sampleKenney = kenneyVehicleAssets[0];
  const mountedKenney = sampleKenney.mount(sampleKenney.variants[0].id);
  mountedKenney.onAction?.('paint_mode', 'clean');
  mountedKenney.onAction?.('finish', 'pearlescent');
  mountedKenney.onAction?.('livery', 'BLUE_LIGHTNING');
  mountedKenney.dispose();
});

test('Kenney 3D Kits category ships 10 packs / 191 valid glTF 2.0 GLB files & textures on disk', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { KENNEY_KIT_PACKS } = await import('./kenneyKitsManifest');

  const kitAssets = ASSET_CATALOG.filter((a) => a.category === 'kenney_kits');
  assert.equal(kitAssets.length, 10, `Expected 10 Kenney 3D kit packs, got ${kitAssets.length}`);

  const totalVariants = kitAssets.reduce((sum, a) => sum + a.variants.length, 0);
  assert.equal(totalVariants, 191, `Expected 191 Kenney 3D kit variants, got ${totalVariants}`);

  for (const pack of KENNEY_KIT_PACKS) {
    for (const v of pack.variants) {
      const filePath = path.resolve(process.cwd(), 'public', v.url.replace(/^\//, ''));
      assert.ok(fs.existsSync(filePath), `Missing Kenney kit GLB file: ${filePath}`);
      const fd = fs.openSync(filePath, 'r');
      const header = Buffer.alloc(8);
      fs.readSync(fd, header, 0, 8, 0);
      fs.closeSync(fd);
      assert.equal(header.readUInt32LE(0), 0x46546c67, `Invalid glTF magic in ${v.url}`);
      assert.equal(header.readUInt32LE(4), 2, `Expected glTF v2 in ${v.url}`);
    }
  }

  for (const texRel of [
    'public/models/kenney_kits/food/Textures/colormap.png',
    'public/models/kenney_kits/mini_arcade/Textures/colormap.png',
    'public/models/kenney_kits/mini_market/Textures/colormap.png',
    'public/models/kenney_kits/cube_pets/Textures/colormap.png',
    'public/models/kenney_kits/mini_characters/Textures/colormap.png',
    'public/models/kenney_kits/city_commercial/Textures/colormap.png',
    'public/models/kenney_kits/city_suburban/Textures/colormap.png',
  ]) {
    assert.ok(fs.existsSync(path.resolve(process.cwd(), texRel)), `Missing Kenney kit texture: ${texRel}`);
  }
});

test('Built-In (custom) and External CC0 (imported) libraries are strictly disjoint', () => {
  const categorySource = new Map(ASSET_CATEGORIES.map((c) => [c.id, c.source]));
  const customCategories = new Set(ASSET_CATEGORIES.filter((c) => c.source === 'custom').map((c) => c.id));
  const importedCategories = new Set(ASSET_CATEGORIES.filter((c) => c.source === 'imported').map((c) => c.id));

  assert.ok(customCategories.size > 0, 'Expected custom categories');
  assert.ok(importedCategories.size > 0, 'Expected imported categories');

  for (const catId of customCategories) {
    assert.ok(!importedCategories.has(catId), `Category ${catId} cannot be in both tabs`);
  }

  for (const asset of ASSET_CATALOG) {
    assert.equal(
      asset.source,
      categorySource.get(asset.category),
      `Asset ${asset.id} source (${asset.source}) mismatches category ${asset.category} source (${categorySource.get(asset.category)})`
    );
    if (asset.source === 'custom') {
      assert.ok(customCategories.has(asset.category), `Custom asset ${asset.id} in imported category ${asset.category}`);
    } else {
      assert.ok(importedCategories.has(asset.category), `Imported asset ${asset.id} in custom category ${asset.category}`);
      assert.ok(asset.artist && asset.artist.trim().length > 0, `Imported asset ${asset.id} must specify artist`);
      assert.equal(asset.license, 'CC0-1.0', `Imported asset ${asset.id} must declare CC0-1.0 license`);
    }
  }
});

test('Other CC0 artist packs (KayKit, Quaternius, Vuena, Kayque Rotondo) validate every GLB/GLTF and external dependency on disk', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { OTHER_ARTIST_PACKS } = await import('./otherArtistsManifest');

  const artistCats = new Set(OTHER_ARTIST_PACKS.map((p) => p.category));
  for (const expected of ['kaykit', 'quaternius', 'vuena', 'kayquer']) {
    assert.ok(artistCats.has(expected as any), `Missing artist category ${expected} in OTHER_ARTIST_PACKS`);
  }

  for (const pack of OTHER_ARTIST_PACKS) {
    assert.ok(pack.variants.length > 0, `Pack ${pack.id} has 0 variants`);
    for (const v of pack.variants) {
      const filePath = path.resolve(process.cwd(), 'public', v.url.replace(/^\//, ''));
      assert.ok(fs.existsSync(filePath), `Missing model file: ${filePath}`);

      if (v.url.toLowerCase().endsWith('.glb')) {
        const fd = fs.openSync(filePath, 'r');
        const header = Buffer.alloc(8);
        fs.readSync(fd, header, 0, 8, 0);
        fs.closeSync(fd);
        assert.equal(header.readUInt32LE(0), 0x46546c67, `Invalid glTF magic in ${v.url}`);
        assert.equal(header.readUInt32LE(4), 2, `Expected glTF v2 in ${v.url}`);
      } else if (v.url.toLowerCase().endsWith('.gltf')) {
        const gltf = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        const dir = path.dirname(filePath);
        for (const buf of gltf.buffers ?? []) {
          if (buf.uri && !buf.uri.startsWith('data:')) {
            const dep = path.resolve(dir, decodeURIComponent(buf.uri));
            assert.ok(fs.existsSync(dep), `Missing buffer "${buf.uri}" referenced by ${v.url}`);
          }
        }
        for (const img of gltf.images ?? []) {
          if (img.uri && !img.uri.startsWith('data:')) {
            const dep = path.resolve(dir, decodeURIComponent(img.uri));
            assert.ok(fs.existsSync(dep), `Missing image "${img.uri}" referenced by ${v.url}`);
          }
        }
      } else {
        assert.fail(`Unsupported extension for ${v.url}`);
      }
    }
  }
});

test('CC0 aircraft packs (Kenney Space Kit & Zuujis CC0) validate all 32 glTF 2.0 GLBs on disk and category registration', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { CC0_AIRCRAFT_PACKS, ALL_CC0_AIRCRAFT } = await import('./cc0AircraftManifest');

  assert.equal(CC0_AIRCRAFT_PACKS.length, 3, 'Expected 3 CC0 aircraft packs');
  assert.equal(ALL_CC0_AIRCRAFT.length, 32, 'Expected 32 total CC0 aircraft variants');

  const registered = ASSET_CATALOG.filter((a) => a.category === 'cc0_aircraft');
  assert.equal(registered.length, 3, 'Expected 3 cc0_aircraft catalog entries');

  for (const pack of CC0_AIRCRAFT_PACKS) {
    assert.ok(pack.variants.length > 0, `Aircraft pack ${pack.id} has 0 variants`);
    for (const v of pack.variants) {
      const filePath = path.resolve(process.cwd(), 'public', v.url.replace(/^\//, ''));
      assert.ok(fs.existsSync(filePath), `Missing aircraft GLB file: ${filePath}`);
      const fd = fs.openSync(filePath, 'r');
      const header = Buffer.alloc(8);
      fs.readSync(fd, header, 0, 8, 0);
      fs.closeSync(fd);
      assert.equal(header.readUInt32LE(0), 0x46546c67, `Invalid glTF magic in ${v.url}`);
      assert.equal(header.readUInt32LE(4), 2, `Expected glTF v2 in ${v.url}`);
    }
  }
});
