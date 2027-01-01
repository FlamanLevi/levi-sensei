import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  autoFillRemainingLots,
  getCellsForSpec,
  getSuperblockChunkKey,
  snapHoverToPlacementSpec,
  validatePlacement,
} from './lotValidator';
import type { BuildingPlacementSpec } from '../townGenerator';

test('validatePlacement rejects road overlap, corner rail, interior non-park lots, and duplicate landmarks', () => {
  const existing: BuildingPlacementSpec[] = [
    {
      id: 'BOOKSTORE',
      tier: 1,
      centerGx: 10,
      centerGz: 10,
      wCells: 1,
      dCells: 1,
      rotationY: 0,
    },
  ];

  // Road cell (gx=6 is an avenue)
  const onRoad = validatePlacement(existing, {
    id: 'HOUSE',
    tier: 0,
    centerGx: 6,
    centerGz: 8,
    wCells: 1,
    dCells: 1,
    rotationY: 0,
  });
  assert.equal(onRoad.valid, false);
  assert.equal(onRoad.reason, 'ROAD_OVERLAP');

  // Extreme corner rail (0, 0)
  const onCorner = validatePlacement(existing, {
    id: 'HOUSE',
    tier: 0,
    centerGx: 0,
    centerGz: 0,
    wCells: 1,
    dCells: 1,
    rotationY: 0,
  });
  assert.equal(onCorner.valid, false);
  assert.equal(onCorner.reason, 'CORNER_RAIL');

  // Interior cell (3, 3) does not border any road: House rejected, Pocket Park allowed!
  const interiorHouse = validatePlacement(existing, {
    id: 'HOUSE',
    tier: 0,
    centerGx: 3,
    centerGz: 3,
    wCells: 1,
    dCells: 1,
    rotationY: 0,
  });
  assert.equal(interiorHouse.valid, false);
  assert.equal(interiorHouse.reason, 'NO_ROAD_FRONTAGE');

  const interiorPark = validatePlacement(existing, {
    id: 'EMPTY_LOT',
    tier: 0,
    centerGx: 3,
    centerGz: 3,
    wCells: 1,
    dCells: 1,
    rotationY: 0,
  });
  assert.equal(interiorPark.valid, true);

  // Duplicate unique landmark blocked in Campaign, allowed in Sandbox
  const dupCampaign = validatePlacement(
    existing,
    {
      id: 'BOOKSTORE',
      tier: 1,
      centerGx: 13,
      centerGz: 10,
      wCells: 1,
      dCells: 1,
      rotationY: 0,
    },
    { allowDuplicateLandmarks: false }
  );
  assert.equal(dupCampaign.valid, false);
  assert.equal(dupCampaign.reason, 'DUPLICATE_LANDMARK');

  const dupSandbox = validatePlacement(
    existing,
    {
      id: 'BOOKSTORE',
      tier: 1,
      centerGx: 13,
      centerGz: 10,
      wCells: 1,
      dCells: 1,
      rotationY: 0,
    },
    { allowDuplicateLandmarks: true }
  );
  assert.equal(dupSandbox.valid, true);
});

test('snapHoverToPlacementSpec snaps STATION to valid perimeter trackside bay and validates cleanly', () => {
  const stationSpec = snapHoverToPlacementSpec('STATION', 8, 2, 0, 12345);
  assert.equal(stationSpec.centerGz, 0);
  assert.equal(stationSpec.wCells, 4);
  assert.equal(stationSpec.dCells, 1);
  assert.equal(validatePlacement([], stationSpec).valid, true);
  assert.equal(getSuperblockChunkKey(stationSpec.centerGx, stationSpec.centerGz), 'EDGE_N');

  // Manually placing a station inland must be rejected
  const inlandStation = validatePlacement([], {
    id: 'STATION',
    tier: 2,
    centerGx: 8.5,
    centerGz: 8,
    wCells: 4,
    dCells: 1,
    rotationY: 0,
  });
  assert.equal(inlandStation.valid, false);
  assert.equal(inlandStation.reason, 'STATION_NOT_TRACKSIDE');
});

test('autoFillRemainingLots populates empty superblock lots with zero overlaps', () => {
  const initial: BuildingPlacementSpec[] = [
    {
      id: 'CASTLE',
      tier: 3,
      centerGx: 8,
      centerGz: 8,
      wCells: 3,
      dCells: 3,
      rotationY: 0,
    },
  ];

  const filled = autoFillRemainingLots(initial, 9999);
  assert.ok(filled.length > 100, 'Should fill open superblock cells');

  const seen = new Set<string>();
  for (const spec of filled) {
    for (const [cx, cz] of getCellsForSpec(spec)) {
      const key = `${cx}_${cz}`;
      assert.equal(seen.has(key), false, `Cell ${key} must not overlap`);
      seen.add(key);
    }
  }
});
