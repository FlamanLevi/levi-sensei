import { test } from 'node:test';
import assert from 'node:assert/strict';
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
});
