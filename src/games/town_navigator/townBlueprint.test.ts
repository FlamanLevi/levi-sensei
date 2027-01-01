import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeTownBlueprintCode,
  encodeTownBlueprintCode,
  layoutFromBlueprint,
  type TownBlueprint,
} from './townBlueprint';
import { createStarterMayorBlueprint } from './mayor/mayorSimulation';

test('encodeTownBlueprintCode and decodeTownBlueprintCode round-trip cleanly with DNA and palettes', () => {
  const starter = createStarterMayorBlueprint(6, 'CAMPAIGN', 'Sakura Hills', 246810);
  const withCustom: TownBlueprint = {
    ...starter,
    placements: [
      ...starter.placements,
      {
        id: 'CONVENIENCE_STORE',
        tier: 1,
        centerGx: 10,
        centerGz: 14,
        wCells: 1,
        dCells: 1,
        rotationY: Math.PI / 2,
        palette: 'seven_eleven',
      },
      {
        id: 'STATION',
        tier: 2,
        centerGx: 8.5,
        centerGz: 0,
        wCells: 4,
        dCells: 1,
        rotationY: 0,
      },
    ],
  };

  const code = encodeTownBlueprintCode(withCustom);
  assert.ok(code.startsWith('TOWN1-'), 'Code must start with TOWN1-');

  const decoded = decodeTownBlueprintCode(code);
  assert.ok(decoded, 'Valid code must decode');
  assert.equal(decoded.name, 'Sakura Hills');
  assert.equal(decoded.mode, 'CAMPAIGN');
  assert.equal(decoded.curriculumGrade, 6);
  assert.equal(decoded.ambientSeed, 246810);
  assert.equal(decoded.placements.length, withCustom.placements.length);
  assert.equal(decoded.homePlacementIndex, 0);

  const konbini = decoded.placements.find((p) => p.id === 'CONVENIENCE_STORE');
  assert.ok(konbini);
  assert.equal(konbini.palette, 'seven_eleven');
  assert.equal(konbini.centerGx, 10);
  assert.equal(konbini.centerGz, 14);

  const station = decoded.placements.find((p) => p.id === 'STATION');
  assert.ok(station);
  assert.equal(station.centerGx, 8.5);
  assert.equal(station.wCells, 4);
  assert.equal(station.dCells, 1);

  const house = decoded.placements.find((p) => p.id === 'HOUSE');
  assert.ok(house?.custom?.houseDna, 'House DNA must survive round-trip');
});

test('decodeTownBlueprintCode rejects malformed, truncated, or out-of-bounds codes', () => {
  assert.equal(decodeTownBlueprintCode(''), null);
  assert.equal(decodeTownBlueprintCode('INVALID-abc123'), null);
  assert.equal(decodeTownBlueprintCode('TOWN1-not_valid_json!!!'), null);
  // Valid prefix + valid base64url JSON but out-of-bounds grid cell
  const badPayload = Buffer.from(
    JSON.stringify({ v: 1, n: 'Bad', m: 0, g: 5, s: 1, p: [[0, 999, 0, 1, 1, 0]] })
  ).toString('base64url');
  assert.equal(decodeTownBlueprintCode(`TOWN1-${badPayload}`), null);
});

test('layoutFromBlueprint produces valid spawnPoint, buildingsList, and dynamic landmark intersection names', () => {
  const starter = createStarterMayorBlueprint(5, 'CAMPAIGN', 'Midori Town', 112233);
  const bp: TownBlueprint = {
    ...starter,
    placements: [
      ...starter.placements,
      {
        id: 'HOSPITAL',
        tier: 2,
        centerGx: 7.5,
        centerGz: 7.5,
        wCells: 2,
        dCells: 2,
        rotationY: Math.PI,
      },
    ],
  };

  const layout = layoutFromBlueprint(bp);
  assert.equal(layout.gridSize, 24);
  assert.equal(layout.cellSize, 6.0);
  assert.equal(layout.buildingsList.length, bp.placements.length);
  assert.ok(layout.homeBuilding, 'homeBuilding should resolve');
  assert.ok(
    Math.abs(layout.spawnPoint[0]) <= 63 && Math.abs(layout.spawnPoint[2]) <= 63,
    'spawnPoint must lie within town avenues'
  );
  assert.equal(layout.intersectionNameMap.size, 25, 'All 5x5 intersections must be named');
  const namedHospital = Array.from(layout.intersectionNameMap.values()).some(
    (info) => info.enName === 'Hospital'
  );
  assert.ok(namedHospital, 'Nearby intersection should adopt Hospital landmark name');
});
