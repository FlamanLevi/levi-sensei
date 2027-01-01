import React from 'react';
import * as THREE from 'three';
import { ActiveModel, TIER1_CATALOG, TIER2_CATALOG, TIER3_CATALOG, Tier1Model, Tier2Model, Tier3Model } from './buildingCatalog';

// Building model constructors
import { buildHouseMesh, HOUSE_PALETTES, generateTownHouseDeck, HouseDNA } from './models/house';
import { buildApartmentMesh, generateTownApartmentDeck, ApartmentDNA } from './models/apartment';
import { buildEmptyLotMesh, generateTownEmptyLotDeck, EmptyLotVariant } from './models/emptyLot';
import { buildBusStopMesh, BUS_STOP_PALETTES } from './models/busStop';
import { buildPostOfficeMesh } from './models/postOffice';
import { buildConvenienceStoreMesh, CONVENIENCE_STORE_PALETTES } from './models/convenienceStore';
import { buildPoliceStationMesh, buildPoliceBoxMesh } from './models/policeStation';
import { buildBookstoreMesh, BOOKSTORE_PALETTES } from './models/bookstore';
import { buildFlowerShopMesh, FLOWER_SHOP_PALETTES } from './models/flowerShop';
import { buildRestaurantMesh, RESTAURANT_PALETTES } from './models/restaurant';

import { buildSchoolMesh } from './models/school';
import { buildJuniorHighSchoolMesh } from './models/juniorHighSchool';
import { buildDepartmentStoreMesh, DEPARTMENT_STORE_PALETTES } from './models/departmentStore';
import { buildSwimmingPoolMesh } from './models/swimmingPool';
import { buildFireStationMesh } from './models/fireStation';
import { buildHospitalMesh } from './models/hospital';
import { buildCityHallMesh } from './models/cityHall';
import { buildStationMesh, STATION_PALETTES } from './models/station';
import { buildLibraryMesh } from './models/library';
import { buildSupermarketMesh, SUPERMARKET_PALETTES } from './models/supermarket';
import { buildGymMesh } from './models/gym';
import { buildMuseumMesh } from './models/museum';
import { buildTempleMesh } from './models/temple';
import { buildShrineMesh } from './models/shrine';
import { buildParkMesh } from './models/park';
import { buildGardenMesh } from './models/garden';

import { buildStadiumMesh, STADIUM_PALETTES } from './models/stadium';
import { buildZooMesh } from './models/zoo';
import { buildAquariumMesh } from './models/aquarium';
import { buildCastleMesh, CASTLE_PALETTES } from './models/castle';
import { buildAmusementParkMesh } from './models/amusementPark';

import { buildRoadTile, RoadTileType, RoadTileOptions, IntersectionInfo } from './models/roadTiles';
import { populateStreetscapeProps } from './models/streetProps';
import { buildSidewalkTotemSign } from './models/sidewalkTotemSign';
import { enhanceBuildingGroup, getArchitecturalBumpMap } from './models/wallTextures';
import { getArchitecturalNormalMap } from '../../utils/classroomPbrTextures';
import {
  getTreeFoliageAlbedoMap,
  getTreeFoliageNormalMap,
} from '../../utils/classroomTreeFoliage';
import { batchStaticMeshes } from './staticBatcher';

export interface GenerateTownOptions {
  schoolId?: string;
  townNameJa?: string;
  townNameEn?: string;
  enableDynamicShadows?: boolean;
  lowPower?: boolean;
  /** Skip street-level micro props (totem signs, sidewalk hydrants) when viewed from aerial flight altitudes */
  aerialMode?: boolean;
}

/**
 * Authentic Japanese landmark intersection suffixes (*Kōsaten Meishō*) for facilities placed adjacent to intersections.
 * Ranked by civic prominence (Tier 3 > Tier 2 > Tier 1/Kōban).
 */
const LANDMARK_INTERSECTION_LABELS: Partial<Record<ActiveModel, { ja: string; en: string; priority: number }>> = {
  // Tier 3 Mega-Landmarks
  CASTLE: { ja: 'お城前', en: 'Castle', priority: 100 },
  STADIUM: { ja: 'スタジアム前', en: 'Stadium', priority: 98 },
  AMUSEMENT_PARK: { ja: '遊園地前', en: 'Amusement Park', priority: 96 },
  AQUARIUM: { ja: '水族館前', en: 'Aquarium', priority: 95 },
  ZOO: { ja: '動物園前', en: 'Zoo', priority: 94 },
  // Tier 2 Civic & Commercial Facilities
  STATION: { ja: '駅前', en: 'Station', priority: 92 },
  CITY_HALL: { ja: '市役所前', en: 'City Hall', priority: 90 },
  HOSPITAL: { ja: '病院前', en: 'Hospital', priority: 88 },
  SCHOOL: { ja: '小学校前', en: 'Elementary School', priority: 86 },
  JUNIOR_HIGH_SCHOOL: { ja: '中学校前', en: 'Jr. High School', priority: 85 },
  DEPARTMENT_STORE: { ja: 'デパート前', en: 'Dept. Store', priority: 84 },
  SHRINE: { ja: '神社前', en: 'Shrine', priority: 82 },
  TEMPLE: { ja: 'お寺前', en: 'Temple', priority: 81 },
  POLICE_STATION: { ja: '警察署前', en: 'Police Station', priority: 80 },
  FIRE_STATION: { ja: '消防署前', en: 'Fire Station', priority: 79 },
  MUSEUM: { ja: '博物館前', en: 'Museum', priority: 78 },
  LIBRARY: { ja: '図書館前', en: 'Library', priority: 77 },
  SUPERMARKET: { ja: 'スーパー前', en: 'Supermarket', priority: 75 },
  GYM: { ja: '体育館前', en: 'Gym', priority: 74 },
  SWIMMING_POOL: { ja: 'プール前', en: 'Swimming Pool', priority: 73 },
  PARK: { ja: '中央公園前', en: 'Central Park', priority: 72 },
  GARDEN: { ja: '日本庭園前', en: 'Japanese Garden', priority: 71 },
  // Tier 1 Unique Shops & Kōban
  POST_OFFICE: { ja: '郵便局前', en: 'Post Office', priority: 64 },
  POLICE_BOX: { ja: '交番前', en: 'Koban', priority: 62 },
  BUS_STOP: { ja: 'バス停前', en: 'Bus Stop', priority: 60 },
  BOOKSTORE: { ja: '書店前', en: 'Bookstore', priority: 58 },
  FLOWER_SHOP: { ja: '花屋前', en: 'Flower Shop', priority: 56 },
  RESTAURANT: { ja: 'レストラン前', en: 'Restaurant', priority: 54 },
  CONVENIENCE_STORE: { ja: 'コンビニ前', en: 'Convenience Store', priority: 52 },
};

function resolveTownBaseNames(options?: GenerateTownOptions): { baseJa: string; baseEn: string } {
  let baseJa = 'みどり町';
  let baseEn = 'Midori-machi';

  const school = options?.schoolId;
  if (school === 'futakotamagawa') {
    baseJa = '二子玉川';
    baseEn = 'Futako-Tamagawa';
  } else if (school === 'toyogaoka') {
    baseJa = '豊ヶ丘';
    baseEn = 'Toyogaoka';
  } else if (options?.townNameJa && options?.townNameEn) {
    baseJa = options.townNameJa;
    baseEn = options.townNameEn;
  }
  return { baseJa, baseEn };
}

function getJunctionSlotIndex(g: number): number {
  if (g <= 1) return 0;
  if (g <= 6) return 1;
  if (g <= 12) return 2; // Grand Boulevard pair (11 & 12 share junction slot 2)
  if (g <= 17) return 3;
  return 4;
}

const JUNCTION_WORLD_COORDS = [-63, -33, 0, 33, 63];

/**
 * Fallback authentic Chōme & Tree-Lined Avenue intersection names (*Kōsaten Meishō*)
 * for the 5x5 logical junction grid when no unique landmark claims a junction,
 * completely eliminating long artificial compound strings like "東外郭南中".
 */
function getFallbackJunctionName(
  ix: number,
  iz: number,
  baseJa: string,
  baseEn: string
): IntersectionInfo {
  const table: Array<Array<{ ja: string; en: string }>> = [
    // iz = 0 (North Perimeter Road, gz = 1)
    [
      { ja: `${baseJa}一丁目北`, en: `${baseEn} 1-chome N.` },
      { ja: 'さくら通り北', en: 'Sakura Ave. North' },
      { ja: `${baseJa}大通り北`, en: `${baseEn} Blvd. North` },
      { ja: 'けやき通り北', en: 'Keyaki Ave. North' },
      { ja: `${baseJa}二丁目北`, en: `${baseEn} 2-chome N.` },
    ],
    // iz = 1 (North Inner Avenue, gz = 6)
    [
      { ja: 'いちょう通り西', en: 'Ginkgo Ave. West' },
      { ja: `${baseJa}一丁目`, en: `${baseEn} 1-chome` },
      { ja: `${baseJa}北交差点`, en: `${baseEn} North` },
      { ja: `${baseJa}二丁目`, en: `${baseEn} 2-chome` },
      { ja: 'いちょう通り東', en: 'Ginkgo Ave. East' },
    ],
    // iz = 2 (East-West Grand Boulevard, gz = 11..12)
    [
      { ja: `${baseJa}大通り西`, en: `${baseEn} Blvd. West` },
      { ja: `${baseJa}西交差点`, en: `${baseEn} West` },
      { ja: `${baseJa}中央`, en: `${baseEn} Central` },
      { ja: `${baseJa}東交差点`, en: `${baseEn} East` },
      { ja: `${baseJa}大通り東`, en: `${baseEn} Blvd. East` },
    ],
    // iz = 3 (South Inner Avenue, gz = 17)
    [
      { ja: 'かえで通り西', en: 'Maple Ave. West' },
      { ja: `${baseJa}三丁目`, en: `${baseEn} 3-chome` },
      { ja: `${baseJa}南交差点`, en: `${baseEn} South` },
      { ja: `${baseJa}四丁目`, en: `${baseEn} 4-chome` },
      { ja: 'かえで通り東', en: 'Maple Ave. East' },
    ],
    // iz = 4 (South Perimeter Road, gz = 22)
    [
      { ja: `${baseJa}三丁目南`, en: `${baseEn} 3-chome S.` },
      { ja: 'さくら通り南', en: 'Sakura Ave. South' },
      { ja: `${baseJa}大通り南`, en: `${baseEn} Blvd. South` },
      { ja: 'けやき通り南', en: 'Keyaki Ave. South' },
      { ja: `${baseJa}四丁目南`, en: `${baseEn} 4-chome S.` },
    ],
  ];

  const entry = table[iz]?.[ix] ?? { ja: `${baseJa}中央`, en: `${baseEn} Central` };
  return { jaName: entry.ja, enName: entry.en };
}

/**
 * Option D Hybrid Intersection Naming:
 * 1. Central Grand Crossroads (`ix=2, iz=2`) is always `{baseJa}中央` (`{baseEn} Central`).
 * 2. Landmark-anchored intersections (`駅前`, `市役所前`, `病院前`, `お城前`, `水族館前`, etc.)
 *    are greedily assigned to the closest corner junction (1 unique landmark per junction).
 * 3. Remaining residential/perimeter junctions receive clean *Chōme* (`一丁目`–`四丁目`)
 *    or tree-avenue (`さくら通り`, `けやき通り`, `いちょう通り`, `かえで通り`) names.
 */
export const TOWN_GRID_SIZE = 24;
export const TOWN_CELL_SIZE = 6.0;
export const TOWN_HALF_GRID = 11.5;
export const TOWN_ROAD_INDICES_X = new Set([1, 6, 11, 12, 17, 22]);
export const TOWN_ROAD_INDICES_Z = new Set([1, 6, 11, 12, 17, 22]);
export const TOWN_KINETIC_MESH_NAMES = [
  'AmusementPark_WheelRotor',
  'AmusementPark_CarouselRotor',
  'Park_SwingSeat_0',
  'Park_SwingSeat_1',
  'MantaRay',
];

export function buildTownIntersectionNameMap(
  options?: GenerateTownOptions,
  buildingsList?: PlacedBuilding[]
): Map<string, IntersectionInfo> {
  const { baseJa, baseEn } = resolveTownBaseNames(options);
  const map = new Map<string, IntersectionInfo>();

  // Reserve the central 4-way boulevard crossroads first
  map.set('2_2', {
    jaName: `${baseJa}中央`,
    enName: `${baseEn} Central`,
  });

  if (buildingsList && buildingsList.length > 0) {
    interface CandidateMatch {
      junctionKey: string;
      buildingId: ActiveModel;
      jaName: string;
      enName: string;
      score: number;
    }
    const candidates: CandidateMatch[] = [];

    for (const b of buildingsList) {
      const label = LANDMARK_INTERSECTION_LABELS[b.id];
      if (!label) continue;

      const bx = b.worldPos[0];
      const bz = b.worldPos[2];
      const ex = b.entrancePos[0];
      const ez = b.entrancePos[2];

      // Max distance from junction center to building center (~19.5m covers 3x3, 2x2, and corner 1x1 lots)
      const maxCornerDist = b.tier === 3 ? 21.5 : b.tier === 2 ? 18.5 : 13.5;

      for (let ix = 0; ix < 5; ix++) {
        for (let iz = 0; iz < 5; iz++) {
          if (ix === 2 && iz === 2) continue; // Keep Central crossroads as {baseJa}中央
          const jx = JUNCTION_WORLD_COORDS[ix];
          const jz = JUNCTION_WORLD_COORDS[iz];
          const centerDist = Math.hypot(bx - jx, bz - jz);
          if (centerDist > maxCornerDist) continue;

          const entranceDist = Math.hypot(ex - jx, ez - jz);
          // Higher priority facility + closer entrance to intersection wins
          const score = label.priority * 10 - entranceDist * 1.4 - centerDist * 0.6;
          candidates.push({
            junctionKey: `${ix}_${iz}`,
            buildingId: b.id,
            jaName: label.ja,
            enName: label.en,
            score,
          });
        }
      }
    }

    candidates.sort((a, b) => b.score - a.score);
    const usedBuildings = new Set<ActiveModel>();

    for (const cand of candidates) {
      if (map.has(cand.junctionKey)) continue;
      if (usedBuildings.has(cand.buildingId)) continue;
      map.set(cand.junctionKey, {
        jaName: cand.jaName,
        enName: cand.enName,
      });
      usedBuildings.add(cand.buildingId);
    }
  }

  // Fill any remaining junctions with authentic Chōme & tree-lined avenue names
  for (let ix = 0; ix < 5; ix++) {
    for (let iz = 0; iz < 5; iz++) {
      const key = `${ix}_${iz}`;
      if (!map.has(key)) {
        map.set(key, getFallbackJunctionName(ix, iz, baseJa, baseEn));
      }
    }
  }

  return map;
}

/**
 * Computes authentic Japanese Intersection Sign names (*Kōsaten Meishō*) for any road intersection
 * `(gx, gz)` using the Option D hybrid landmark + Chōme naming system.
 */
export function getIntersectionDirectionInfo(
  gx: number,
  gz: number,
  options?: GenerateTownOptions,
  buildingsList?: PlacedBuilding[],
  precomputedMap?: Map<string, IntersectionInfo>
): IntersectionInfo {
  const ix = getJunctionSlotIndex(gx);
  const iz = getJunctionSlotIndex(gz);
  const key = `${ix}_${iz}`;

  if (precomputedMap && precomputedMap.has(key)) {
    return precomputedMap.get(key)!;
  }
  const map = buildTownIntersectionNameMap(options, buildingsList);
  return map.get(key) ?? getFallbackJunctionName(ix, iz, resolveTownBaseNames(options).baseJa, resolveTownBaseNames(options).baseEn);
}

export type Tier0Model = 'HOUSE' | 'EMPTY_LOT';

export interface PlacedBuilding {
  id: ActiveModel;
  nameEn: string;
  nameJa: string;
  rubyName: React.ReactNode;
  tier: 0 | 1 | 2 | 3;
  worldPos: [number, number, number];
  entrancePos: [number, number, number];
  rotationY: number;
  widthMeters: number;
  depthMeters: number;
  audioPath: string;
  features: string[];
  isOnCorner?: boolean;
  grade?: 5 | 6;
  palette?: string;
}

export interface BuildingPlacementSpec {
  id: ActiveModel;
  tier: 0 | 1 | 2 | 3;
  centerGx: number;
  centerGz: number;
  wCells: number;
  dCells: number;
  rotationY: number;
  palette?: string;
  custom?: InstantiateModelCustomOptions;
}

export interface TownLayout {
  seed: number;
  gridSize: number; // 24 cells (144m x 144m)
  cellSize: number; // 6.0m
  buildingsList: PlacedBuilding[];
  placements: BuildingPlacementSpec[];
  intersectionNameMap: Map<string, IntersectionInfo>;
  spawnPoint: [number, number, number];
  spawnHeading: number;
  homeBuilding?: PlacedBuilding;
}

/** World-space XZ footprint of a non-grass ground surface/prop (`isEllipse: 1` for round ponds/sandboxes). */
export type TownGrassObstacle = [minX: number, maxX: number, minZ: number, maxZ: number, isEllipse: 0 | 1];

export interface TownMap {
  seed: number;
  gridSize: number; // 24 cells (144m x 144m)
  cellSize: number; // 6.0m
  roadsGroup: THREE.Group;
  buildingsGroup: THREE.Group;
  buildingsList: PlacedBuilding[];
  spawnPoint: [number, number, number];
  spawnHeading?: number;
  homeBuilding?: PlacedBuilding;
  streetlampHeadPositions?: Array<[number, number, number]>;
  grassObstacleRects?: TownGrassObstacle[];
}

// TIER 1 UNIQUE FACILITIES: Each appears EXACTLY ONCE per town!
export const TIER1_UNIQUE_POOL: Array<Exclude<Tier1Model, 'HOUSE' | 'EMPTY_LOT' | 'APARTMENT' | 'POLICE_BOX'>> = [
  'CONVENIENCE_STORE',
  'POST_OFFICE',
  'BOOKSTORE',
  'FLOWER_SHOP',
  'RESTAURANT',
  'BUS_STOP'
];

// TIER 2 GRADE 6 VOCABULARY (Mitsumura Here We Go 6 Unit 11 p.9): Guaranteed to spawn (1 each)
export const TIER2_GRADE6_POOL: Array<Extract<Tier2Model, 'JUNIOR_HIGH_SCHOOL' | 'DEPARTMENT_STORE' | 'SWIMMING_POOL'>> = [
  'JUNIOR_HIGH_SCHOOL',
  'DEPARTMENT_STORE',
  'SWIMMING_POOL'
];

// TIER 2 GRADE 5 CIVIC FACILITIES: Each appears AT MOST ONCE per town!
export const TIER2_GRADE5_POOL: Array<Exclude<Tier2Model, 'JUNIOR_HIGH_SCHOOL' | 'DEPARTMENT_STORE' | 'SWIMMING_POOL'>> = [
  'SCHOOL', 'HOSPITAL', 'FIRE_STATION', 'POLICE_STATION', 'STATION', 'SUPERMARKET',
  'CITY_HALL', 'LIBRARY', 'PARK', 'GYM', 'MUSEUM', 'TEMPLE', 'SHRINE', 'GARDEN'
];

// TIER 3 LANDMARKS: Each appears AT MOST ONCE per town!
const TIER3_POOL: Array<Tier3Model> = [
  'STADIUM', 'CASTLE', 'AMUSEMENT_PARK', 'AQUARIUM', 'ZOO'
];

export const HOUSE_PALETTE_LIST: string[] = Object.keys(HOUSE_PALETTES);

// Seeded pseudorandom generator
function createRng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export interface InstantiateModelCustomOptions {
  palette?: string;
  houseDna?: HouseDNA;
  apartmentDna?: ApartmentDNA;
  parkVariant?: EmptyLotVariant;
  lowPower?: boolean;
}

/**
 * Seeded palette pools for commercial, transit, and landmark buildings so every town seed
 * gets an authentic mix of Japanese konbini chains, NPB stadiums, Tokyo commuter lines,
 * supermarkets, family restaurants, depāto, bookstores, bus operators, florists, and castles.
 */
export const BUILDING_PALETTE_KEYS: Partial<Record<ActiveModel, string[]>> = {
  CONVENIENCE_STORE: Object.keys(CONVENIENCE_STORE_PALETTES),
  STADIUM: Object.keys(STADIUM_PALETTES),
  SUPERMARKET: Object.keys(SUPERMARKET_PALETTES),
  RESTAURANT: Object.keys(RESTAURANT_PALETTES),
  STATION: Object.keys(STATION_PALETTES),
  DEPARTMENT_STORE: Object.keys(DEPARTMENT_STORE_PALETTES),
  BOOKSTORE: Object.keys(BOOKSTORE_PALETTES),
  BUS_STOP: Object.keys(BUS_STOP_PALETTES),
  FLOWER_SHOP: Object.keys(FLOWER_SHOP_PALETTES),
  CASTLE: Object.keys(CASTLE_PALETTES),
};

/**
 * Pure deterministic hash from (seed, buildingId) so adding palette variety never perturbs
 * building coordinates or layout RNG ordering.
 */
export function pickSeededBuildingPalette(id: ActiveModel, seed: number): string | undefined {
  const pool = BUILDING_PALETTE_KEYS[id];
  if (!pool || pool.length === 0) return undefined;
  let hash = (Math.floor(seed) ^ 0x811c9dc5) >>> 0;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b) >>> 0;
  hash ^= hash >>> 13;
  return pool[hash % pool.length];
}

/**
 * Builds the 3D model for any given ActiveModel
 */
export function instantiateModelMesh(
  id: ActiveModel,
  palette?: string,
  custom?: InstantiateModelCustomOptions
): THREE.Group {
  let group: THREE.Group;
  switch (id) {
    case 'HOUSE':
      group = buildHouseMesh({ includeRoad: false, palette, dna: custom?.houseDna });
      break;
    case 'APARTMENT':
      group = buildApartmentMesh({ includeRoad: false, palette, dna: custom?.apartmentDna });
      break;
    case 'EMPTY_LOT':
      group = buildEmptyLotMesh({ includeRoad: false, variant: custom?.parkVariant });
      break;
    case 'BUS_STOP': group = buildBusStopMesh({ includeRoad: false, palette }); break;
    case 'POST_OFFICE': group = buildPostOfficeMesh({ includeRoad: false }); break;
    case 'CONVENIENCE_STORE': group = buildConvenienceStoreMesh({ includeRoad: false, palette }); break;
    case 'POLICE_BOX': group = buildPoliceBoxMesh({ includeRoad: false }); break;
    case 'POLICE_STATION': group = buildPoliceStationMesh({ includeRoad: false }); break;
    case 'BOOKSTORE': group = buildBookstoreMesh({ includeRoad: false, palette }); break;
    case 'FLOWER_SHOP': group = buildFlowerShopMesh({ includeRoad: false, palette }); break;
    case 'RESTAURANT': group = buildRestaurantMesh({ includeRoad: false, palette }); break;

    case 'SCHOOL': group = buildSchoolMesh({ includeRoad: false }); break;
    case 'JUNIOR_HIGH_SCHOOL': group = buildJuniorHighSchoolMesh({ includeRoad: false }); break;
    case 'DEPARTMENT_STORE': group = buildDepartmentStoreMesh({ includeRoad: false, palette }); break;
    case 'SWIMMING_POOL': group = buildSwimmingPoolMesh({ includeRoad: false }); break;
    case 'FIRE_STATION': group = buildFireStationMesh({ includeRoad: false }); break;
    case 'HOSPITAL': group = buildHospitalMesh({ includeRoad: false }); break;
    case 'CITY_HALL': group = buildCityHallMesh({ includeRoad: false }); break;
    case 'STATION': group = buildStationMesh({ includeRoad: false, palette }); break;
    case 'LIBRARY': group = buildLibraryMesh({ includeRoad: false }); break;
    case 'SUPERMARKET': group = buildSupermarketMesh({ includeRoad: false, palette }); break;
    case 'GYM': group = buildGymMesh({ includeRoad: false }); break;
    case 'MUSEUM': group = buildMuseumMesh({ includeRoad: false }); break;
    case 'TEMPLE': group = buildTempleMesh({ includeRoad: false }); break;
    case 'SHRINE': group = buildShrineMesh({ includeRoad: false }); break;
    case 'PARK': group = buildParkMesh({ includeRoad: false }); break;
    case 'GARDEN': group = buildGardenMesh({ includeRoad: false }); break;

    case 'STADIUM': group = buildStadiumMesh({ includeRoad: false, palette }); break;
    case 'ZOO': group = buildZooMesh({ includeRoad: false }); break;
    case 'AQUARIUM': group = buildAquariumMesh({ includeRoad: false }); break;
    case 'CASTLE': group = buildCastleMesh({ includeRoad: false, palette }); break;
    case 'AMUSEMENT_PARK': group = buildAmusementParkMesh({ includeRoad: false }); break;

    default: group = buildHouseMesh({ includeRoad: false, palette }); break;
  }
  return enhanceBuildingGroup(group, { lowPower: custom?.lowPower });
}

/**
 * Computes full `PlacedBuilding` world coordinates, entrance position, corner flags,
 * and catalog metadata for a single `BuildingPlacementSpec` on the canonical 24x24 grid.
 */
export function computePlacedBuildingFromSpec(
  spec: BuildingPlacementSpec,
  gridSize = TOWN_GRID_SIZE,
  cellSize = TOWN_CELL_SIZE
): PlacedBuilding {
  const halfGrid = (gridSize - 1) / 2;
  const widthMeters = spec.wCells * cellSize;
  const depthMeters = spec.dCells * cellSize;

  const wx = (spec.centerGx - halfGrid) * cellSize;
  const wz = (spec.centerGz - halfGrid) * cellSize;

  const startX = Math.round(spec.centerGx - (spec.wCells - 1) / 2);
  const startZ = Math.round(spec.centerGz - (spec.dCells - 1) / 2);
  const bordersRoadZ =
    (startZ - 1 >= 0 && TOWN_ROAD_INDICES_Z.has(startZ - 1)) ||
    (startZ + spec.dCells < gridSize && TOWN_ROAD_INDICES_Z.has(startZ + spec.dCells));
  const bordersRoadX =
    (startX - 1 >= 0 && TOWN_ROAD_INDICES_X.has(startX - 1)) ||
    (startX + spec.wCells < gridSize && TOWN_ROAD_INDICES_X.has(startX + spec.wCells));
  const isOnCorner = bordersRoadX && bordersRoadZ;

  const isApartment = spec.id === 'APARTMENT';
  const isStation = spec.id === 'STATION';
  const fwdDist = (isStation ? 6.0 : depthMeters) / 2 - 0.65;
  const ex = wx + Math.sin(spec.rotationY) * fwdDist;
  const ez = wz + Math.cos(spec.rotationY) * fwdDist;
  const entrancePos: [number, number, number] = [ex, 0.18, ez];

  const def =
    spec.tier === 3
      ? TIER3_CATALOG[spec.id as Tier3Model]
      : spec.tier === 2
      ? TIER2_CATALOG[spec.id as Tier2Model]
      : TIER1_CATALOG[spec.id as Tier1Model];

  const grade = def?.grade ?? 5;
  const modelWidthMeters = isApartment ? 6.0 : isStation ? 24.0 : widthMeters;
  const modelDepthMeters = isApartment ? 12.0 : isStation ? 6.0 : depthMeters;

  return {
    id: spec.id,
    nameEn: def.nameEn,
    nameJa: def.nameJa,
    rubyName: def.rubyName,
    tier: spec.tier,
    worldPos: [wx, 0, wz],
    entrancePos,
    rotationY: spec.rotationY,
    widthMeters: modelWidthMeters,
    depthMeters: modelDepthMeters,
    audioPath: def.audioPath,
    features: def.features,
    isOnCorner,
    grade,
    palette: spec.palette,
  };
}

/**
 * Pure-data deterministic town layout generator (zero WebGL / Three.js allocations).
 * Produces the exact 24x24 grid placement of all landmarks, facilities, houses, parks,
 * and intersection names for a given seed in <2ms, shared by both 2D and 3D views.
 */
export function generateTownLayout(
  seed: number = Math.floor(Math.random() * 100000),
  options?: GenerateTownOptions
): TownLayout {
  const rng = createRng(seed);

  const gridSize = 24;
  const cellSize = 6.0;
  const halfGrid = 11.5; // (gridSize - 1) / 2

  const buildingsList: PlacedBuilding[] = [];
  const placements: BuildingPlacementSpec[] = [];

  const roadIndicesX = new Set([1, 6, 11, 12, 17, 22]);
  const roadIndicesZ = new Set([1, 6, 11, 12, 17, 22]);

  // 1. OCCUPIED GRID MATRIX
  const occupied: boolean[][] = Array(gridSize).fill(false).map(() => Array(gridSize).fill(false));
  for (let gx = 0; gx < gridSize; gx++) {
    for (let gz = 0; gz < gridSize; gz++) {
      if (roadIndicesX.has(gx) || roadIndicesZ.has(gz)) {
        occupied[gx][gz] = true;
      }
    }
  }
  // Reserve the 4 extreme outer corner cells for the curved perimeter railway arcs
  // (INNER_TRACK_HALF=72.6, INNER_CORNER_RADIUS=8.5 curves through (±70.1, ±70.1) inside [±66, ±72]²).
  occupied[0][0] = true;
  occupied[gridSize - 1][0] = true;
  occupied[0][gridSize - 1] = true;
  occupied[gridSize - 1][gridSize - 1] = true;

  function getRoadFrontage(x0: number, z0: number, w: number, d: number) {
    const bordersSouth = (z0 + d < gridSize) && roadIndicesZ.has(z0 + d);
    const bordersNorth = (z0 - 1 >= 0) && roadIndicesZ.has(z0 - 1);
    const bordersEast = (x0 + w < gridSize) && roadIndicesX.has(x0 + w);
    const bordersWest = (x0 - 1 >= 0) && roadIndicesX.has(x0 - 1);

    const candidateRotations: number[] = [];
    if (bordersSouth) candidateRotations.push(0);
    if (bordersNorth) candidateRotations.push(Math.PI);
    if (bordersEast) candidateRotations.push(Math.PI / 2);
    if (bordersWest) candidateRotations.push(-Math.PI / 2);

    return {
      bordersRoad: candidateRotations.length > 0,
      bordersSouth,
      bordersNorth,
      bordersEast,
      bordersWest,
      candidateRotations,
    };
  }

  function shuffle<T>(arr: T[]): T[] {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  // Shuffled vocabulary pools + non-repeating Tier 0 DNA decks
  const shuffledTier3 = shuffle(TIER3_POOL);
  const shuffledGrade5Tier2 = shuffle(TIER2_GRADE5_POOL);
  const guaranteedTier2 = [...TIER2_GRADE6_POOL, ...shuffledGrade5Tier2.slice(0, 4)];
  const activeTier2List = shuffle(guaranteedTier2);
  const shuffledTier1 = shuffle(TIER1_UNIQUE_POOL);
  // Keep RNG consumption identical to prior generateRandomTown versions
  void shuffledTier3;
  void activeTier2List;

  const apartmentDeck = generateTownApartmentDeck(rng);
  const houseDeck = generateTownHouseDeck(rng, 48);
  const parkDeck = generateTownEmptyLotDeck(rng, 24);

  let houseDeckIdx = 0;
  let parkDeckIdx = 0;

  function placeBuilding(
    id: ActiveModel,
    tier: 0 | 1 | 2 | 3,
    centerGx: number,
    centerGz: number,
    wCells: number,
    dCells: number,
    rotationY: number,
    palette?: string,
    custom?: InstantiateModelCustomOptions
  ) {
    const resolvedPalette = palette ?? pickSeededBuildingPalette(id, seed);

    placements.push({
      id,
      tier,
      centerGx,
      centerGz,
      wCells,
      dCells,
      rotationY,
      palette: resolvedPalette,
      custom,
    });

    const widthMeters = wCells * cellSize;
    const depthMeters = dCells * cellSize;

    const wx = (centerGx - halfGrid) * cellSize;
    const wz = (centerGz - halfGrid) * cellSize;

    const startX = Math.round(centerGx - (wCells - 1) / 2);
    const startZ = Math.round(centerGz - (dCells - 1) / 2);
    for (let x = startX; x < startX + wCells; x++) {
      for (let z = startZ; z < startZ + dCells; z++) {
        if (x >= 0 && x < gridSize && z >= 0 && z < gridSize) {
          occupied[x][z] = true;
        }
      }
    }

    const bordersRoadZ = (startZ - 1 >= 0 && roadIndicesZ.has(startZ - 1)) || (startZ + dCells < gridSize && roadIndicesZ.has(startZ + dCells));
    const bordersRoadX = (startX - 1 >= 0 && roadIndicesX.has(startX - 1)) || (startX + wCells < gridSize && roadIndicesX.has(startX + wCells));
    const isOnCorner = bordersRoadX && bordersRoadZ;

    const isApartment = id === 'APARTMENT';
    const isStation = id === 'STATION';
    const fwdDist = (isStation ? 6.0 : depthMeters) / 2 - 0.65;
    const ex = wx + Math.sin(rotationY) * fwdDist;
    const ez = wz + Math.cos(rotationY) * fwdDist;
    const entrancePos: [number, number, number] = [ex, 0.18, ez];

    const def = tier === 3
      ? TIER3_CATALOG[id as Tier3Model]
      : tier === 2
      ? TIER2_CATALOG[id as Tier2Model]
      : TIER1_CATALOG[id as Tier1Model];

    const grade = def?.grade ?? 5;

    const modelWidthMeters = isApartment ? 6.0 : isStation ? 24.0 : widthMeters;
    const modelDepthMeters = isApartment ? 12.0 : isStation ? 6.0 : depthMeters;

    buildingsList.push({
      id,
      nameEn: def.nameEn,
      nameJa: def.nameJa,
      rubyName: def.rubyName,
      tier,
      worldPos: [wx, 0, wz],
      entrancePos,
      rotationY,
      widthMeters: modelWidthMeters,
      depthMeters: modelDepthMeters,
      audioPath: def.audioPath,
      features: def.features,
      isOnCorner,
      grade,
      palette: resolvedPalette,
    });
  }

  // 3. THEMATIC DISTRICT SUPERBLOCK ALLOCATION (4x4 = 16 Superblocks of 4x4 cells)
  const colCoords = [2, 7, 13, 18];
  const rowCoords = [2, 7, 13, 18];

  const placeQuadInBlock = (
    block: { colIdx: number; rowIdx: number; bx: number; bz: number },
    buildings: Array<Tier2Model>
  ) => {
    const { colIdx, rowIdx, bx, bz } = block;
    const quads = [
      { cx: bx + 0.5, cz: bz + 0.5, rot: Math.PI, isOuter: rowIdx === 0 || colIdx === 0 },      // NW (faces North road)
      { cx: bx + 2.5, cz: bz + 0.5, rot: Math.PI / 2, isOuter: rowIdx === 0 || colIdx === 3 },  // NE (faces East road)
      { cx: bx + 0.5, cz: bz + 2.5, rot: -Math.PI / 2, isOuter: rowIdx === 3 || colIdx === 0 }, // SW (faces West road)
      { cx: bx + 2.5, cz: bz + 2.5, rot: 0, isOuter: rowIdx === 3 || colIdx === 3 },            // SE (faces South road)
    ];

    // If STATION is in this district, anchor it onto a perimeter-facing quadrant facing the rail edge!
    const hasStation = buildings.includes('STATION');
    if (hasStation) {
      const outerCandidates: Array<{ quadIdx: number; rot: number }> = [];
      if (rowIdx === 0) {
        outerCandidates.push({ quadIdx: 0, rot: Math.PI }, { quadIdx: 1, rot: Math.PI });
      }
      if (rowIdx === 3) {
        outerCandidates.push({ quadIdx: 2, rot: 0 }, { quadIdx: 3, rot: 0 });
      }
      if (colIdx === 0) {
        outerCandidates.push({ quadIdx: 0, rot: -Math.PI / 2 }, { quadIdx: 2, rot: -Math.PI / 2 });
      }
      if (colIdx === 3) {
        outerCandidates.push({ quadIdx: 1, rot: Math.PI / 2 }, { quadIdx: 3, rot: Math.PI / 2 });
      }
      if (outerCandidates.length > 0) {
        const chosen = outerCandidates[Math.floor(rng() * outerCandidates.length)];
        const stQuad = quads[chosen.quadIdx];
        placeBuilding('STATION', 2, stQuad.cx, stQuad.cz, 2, 2, chosen.rot);
        const others = shuffle(buildings.filter((b) => b !== 'STATION'));
        const remainingQuads = quads.filter((_, qIdx) => qIdx !== chosen.quadIdx);
        others.forEach((bId, i) => {
          if (i < remainingQuads.length) {
            placeBuilding(bId, 2, remainingQuads[i].cx, remainingQuads[i].cz, 2, 2, remainingQuads[i].rot);
          }
        });
        return;
      }
    }

    // District-scoped shuffle: randomize building lots and street frontages within this quad
    const shuffledBuildings = shuffle(buildings);
    shuffledBuildings.forEach((bId, idx) => {
      if (idx < quads.length && bId) {
        placeBuilding(bId, 2, quads[idx].cx, quads[idx].cz, 2, 2, quads[idx].rot);
      }
    });
  };

  const placeLandmarkInBlock = (bx: number, bz: number, landmarkId: Tier3Model) => {
    // 4 possible corner locations within the 4x4 block (0: NW, 1: NE, 2: SW, 3: SE)
    const corner = Math.floor(rng() * 4);
    let cx = bx + 1.0;
    let cz = bz + 1.0;
    let candidateRots: number[] = [];

    const isBoulevardEast = bx + 4 === 11;
    const isBoulevardWest = bx - 1 === 12;
    const isBoulevardSouth = bz + 4 === 11;
    const isBoulevardNorth = bz - 1 === 12;

    if (corner === 0) {
      // NW corner
      cx = bx + 1.0;
      cz = bz + 1.0;
      candidateRots = isBoulevardNorth ? [Math.PI, Math.PI, -Math.PI / 2] : isBoulevardWest ? [-Math.PI / 2, -Math.PI / 2, Math.PI] : [Math.PI, -Math.PI / 2];
    } else if (corner === 1) {
      // NE corner
      cx = bx + 2.0;
      cz = bz + 1.0;
      candidateRots = isBoulevardNorth ? [Math.PI, Math.PI, Math.PI / 2] : isBoulevardEast ? [Math.PI / 2, Math.PI / 2, Math.PI] : [Math.PI, Math.PI / 2];
    } else if (corner === 2) {
      // SW corner
      cx = bx + 1.0;
      cz = bz + 2.0;
      candidateRots = isBoulevardSouth ? [0, 0, -Math.PI / 2] : isBoulevardWest ? [-Math.PI / 2, -Math.PI / 2, 0] : [0, -Math.PI / 2];
    } else {
      // SE corner
      cx = bx + 2.0;
      cz = bz + 2.0;
      candidateRots = isBoulevardSouth ? [0, 0, Math.PI / 2] : isBoulevardEast ? [Math.PI / 2, Math.PI / 2, 0] : [0, Math.PI / 2];
    }

    const rot = candidateRots[Math.floor(rng() * candidateRots.length)];
    placeBuilding(landmarkId, 3, cx, cz, 3, 3, rot);
  };

  // Compile all 16 superblocks and shuffle them across the city!
  interface SuperblockInfo {
    colIdx: number;
    rowIdx: number;
    bx: number;
    bz: number;
  }
  const allSuperblocks: SuperblockInfo[] = [];
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      allSuperblocks.push({
        colIdx: c,
        rowIdx: r,
        bx: colCoords[c],
        bz: rowCoords[r],
      });
    }
  }
  const shuffledBlocks = shuffle(allSuperblocks);

  // 1) Place all 5 Tier 3 Mega-Landmarks across randomly selected superblocks:
  const shuffledLandmarks = shuffle(TIER3_POOL);
  for (let i = 0; i < 5; i++) {
    const block = shuffledBlocks[i];
    placeLandmarkInBlock(block.bx, block.bz, shuffledLandmarks[i]);
  }

  // 2) Place all 4 Civic District Quads (16 facilities, including POLICE_STATION in Downtown Civic Core):
  const civicDistrictQuads: Array<Array<Tier2Model>> = [
    // Downtown Civic Core
    ['POLICE_STATION', 'CITY_HALL', 'DEPARTMENT_STORE', 'MUSEUM'],
    // Public Services & Market Hub
    ['LIBRARY', 'SUPERMARKET', 'HOSPITAL', 'FIRE_STATION'],
    // Education & Athletics District
    ['SCHOOL', 'JUNIOR_HIGH_SCHOOL', 'GYM', 'SWIMMING_POOL'],
    // Culture & Nature Sanctuary
    ['TEMPLE', 'SHRINE', 'GARDEN', 'PARK'],
  ];

  const shuffledQuads = shuffle(civicDistrictQuads);
  const quadBlocks = shuffledBlocks.slice(5, 9);
  for (let i = 0; i < 4; i++) {
    placeQuadInBlock(quadBlocks[i], shuffledQuads[i]);
  }

  // 3) Place the 4×1 Trackside Commuter Station on one of the 16 outer perimeter strip blocks
  //    (world center ±69m, directly between the ±63m ring road and the ±72.6m inner railway track):
  const perimeterCenters = [3.5, 8.5, 14.5, 19.5];
  const perimeterStationSlots: Array<{ cx: number; cz: number; wCells: number; dCells: number; rot: number }> = [
    ...perimeterCenters.map((c) => ({ cx: c, cz: 0, wCells: 4, dCells: 1, rot: 0 })), // North edge (z = -69m, faces South)
    ...perimeterCenters.map((c) => ({ cx: c, cz: 23, wCells: 4, dCells: 1, rot: Math.PI })), // South edge (z = +69m, faces North)
    ...perimeterCenters.map((c) => ({ cx: 0, cz: c, wCells: 1, dCells: 4, rot: Math.PI / 2 })), // West edge (x = -69m, faces East)
    ...perimeterCenters.map((c) => ({ cx: 23, cz: c, wCells: 1, dCells: 4, rot: -Math.PI / 2 })), // East edge (x = +69m, faces West)
  ];
  const chosenStationSlot = perimeterStationSlots[Math.floor(rng() * perimeterStationSlots.length)];
  placeBuilding(
    'STATION',
    2,
    chosenStationSlot.cx,
    chosenStationSlot.cz,
    chosenStationSlot.wCells,
    chosenStationSlot.dCells,
    chosenStationSlot.rot
  );

  // Note: Remaining 6 superblocks (shuffledBlocks[10..15]), plus the unoccupied 3 quads of the police block,
  // and the 7-cell surrounding parkland of each landmark block, form open suburban zones for
  // unique Tier 1 shops, low-rise apartments, houses, and pocket parks!

  // 4. PLACE TIER 1 UNIQUE SHOPS & FACILITIES
  const innerRoadsideCandidates: Array<{ gx: number; gz: number; rot: number }> = [];
  const outerRoadsideCandidates: Array<{ gx: number; gz: number; rot: number }> = [];

  for (let gx = 0; gx < gridSize; gx++) {
    for (let gz = 0; gz < gridSize; gz++) {
      if (!occupied[gx][gz]) {
        const frontage = getRoadFrontage(gx, gz, 1, 1);
        if (frontage.bordersRoad) {
          const rot = frontage.candidateRotations[Math.floor(rng() * frontage.candidateRotations.length)];
          if (gx >= 6 && gx <= 17 && gz >= 6 && gz <= 17) {
            innerRoadsideCandidates.push({ gx, gz, rot });
          } else {
            outerRoadsideCandidates.push({ gx, gz, rot });
          }
        }
      }
    }
  }

  const allRoadsideCandidates = [...shuffle(innerRoadsideCandidates), ...shuffle(outerRoadsideCandidates)];
  const chosenShopSlots: Array<{ gx: number; gz: number; rot: number }> = [];

  for (const shopId of shuffledTier1) {
    let selectedSlot = allRoadsideCandidates.find(
      c => !occupied[c.gx][c.gz] && chosenShopSlots.every(prev => Math.hypot(c.gx - prev.gx, c.gz - prev.gz) >= 2.0)
    );
    if (!selectedSlot) {
      selectedSlot = allRoadsideCandidates.find(c => !occupied[c.gx][c.gz]);
    }
    if (selectedSlot) {
      chosenShopSlots.push(selectedSlot);
      placeBuilding(shopId, 1, selectedSlot.gx, selectedSlot.gz, 1, 1, selectedSlot.rot);
    }
  }

  // Place 1 passive neighborhood Police Box (Kōban) on a roadside 1x1 slot
  const kobanSlot = allRoadsideCandidates.find(c => !occupied[c.gx][c.gz]);
  if (kobanSlot) {
    placeBuilding('POLICE_BOX', 0, kobanSlot.gx, kobanSlot.gz, 1, 1, kobanSlot.rot);
  }

  // 4.5. PLACE UNIQUE LOW-RISE APARTMENT BLOCKS (Up to 6 unique archetypes)
  const maxApartments = 6;
  let apartmentsPlaced = 0;

  for (let gx = 1; gx < gridSize - 1 && apartmentsPlaced < maxApartments; gx++) {
    for (let gz = 1; gz < gridSize - 1 && apartmentsPlaced < maxApartments; gz++) {
      if (
        gz + 1 < gridSize &&
        !occupied[gx][gz] &&
        !occupied[gx][gz + 1] &&
        !roadIndicesX.has(gx) &&
        !roadIndicesZ.has(gz) &&
        !roadIndicesZ.has(gz + 1)
      ) {
        const aptDna = apartmentDeck[apartmentsPlaced % apartmentDeck.length];
        const touchesNorth = gz - 1 >= 0 && roadIndicesZ.has(gz - 1);
        const touchesSouth = gz + 2 < gridSize && roadIndicesZ.has(gz + 2);
        const rotY = touchesNorth ? Math.PI : touchesSouth ? 0 : (rng() > 0.5 ? 0 : Math.PI);
        placeBuilding('APARTMENT', 0, gx, gz + 0.5, 1, 2, rotY, aptDna.palette, { apartmentDna: aptDna });
        apartmentsPlaced++;
      } else if (
        gx + 1 < gridSize &&
        !occupied[gx][gz] &&
        !occupied[gx + 1][gz] &&
        !roadIndicesZ.has(gz) &&
        !roadIndicesX.has(gx) &&
        !roadIndicesX.has(gx + 1) &&
        apartmentsPlaced < maxApartments
      ) {
        const aptDna = apartmentDeck[apartmentsPlaced % apartmentDeck.length];
        const touchesWest = gx - 1 >= 0 && roadIndicesX.has(gx - 1);
        const touchesEast = gx + 2 < gridSize && roadIndicesX.has(gx + 2);
        const rotY = touchesWest ? -Math.PI / 2 : touchesEast ? Math.PI / 2 : (rng() > 0.5 ? Math.PI / 2 : -Math.PI / 2);
        placeBuilding('APARTMENT', 0, gx + 0.5, gz, 2, 1, rotY, aptDna.palette, { apartmentDna: aptDna });
        apartmentsPlaced++;
      }
    }
  }

  // 5. FILL ALL REMAINING TILES WITH UNIQUE HOUSES & UNIQUE POCKET PARKS (ZERO DUPLICATES!)
  for (let gx = 0; gx < gridSize; gx++) {
    for (let gz = 0; gz < gridSize; gz++) {
      if (!occupied[gx][gz]) {
        const frontage = getRoadFrontage(gx, gz, 1, 1);

        let rot = 0;
        if (frontage.bordersRoad) {
          rot = frontage.candidateRotations[Math.floor(rng() * frontage.candidateRotations.length)];
        } else {
          rot = gz < halfGrid ? 0 : Math.PI;
        }

        const isHouse = rng() > 0.22;
        if (isHouse) {
          const dna = houseDeck[houseDeckIdx++ % houseDeck.length];
          placeBuilding('HOUSE', 0, gx, gz, 1, 1, rot, dna.palette, { houseDna: dna });
        } else {
          const parkVar = parkDeck[parkDeckIdx++ % parkDeck.length];
          placeBuilding('EMPTY_LOT', 0, gx, gz, 1, 1, rot, undefined, { parkVariant: parkVar });
        }
      }
    }
  }

  // 6. SELECT A ROAD-FRONTING RESIDENTIAL HOUSE AS THE PLAYER'S STARTING HOME
  const isRoadCoord = (v: number) => {
    const a = Math.round(Math.abs(v));
    return a === 0 || a === 3 || a === 33 || a === 63;
  };
  const residentialCandidates = buildingsList.filter((b) => {
    if (b.id !== 'HOUSE') return false;
    const rx = Math.round(b.worldPos[0] + Math.sin(b.rotationY) * 6.0);
    const rz = Math.round(b.worldPos[2] + Math.cos(b.rotationY) * 6.0);
    if (Math.abs(rx) > 63 || Math.abs(rz) > 63) return false;
    return Math.abs(Math.sin(b.rotationY)) > 0.5
      ? isRoadCoord(rx) && Math.abs(rz) <= 63
      : isRoadCoord(rz) && Math.abs(rx) <= 63;
  });
  const fallbackResidential = buildingsList.filter((b) => b.id === 'HOUSE');
  const pool = residentialCandidates.length > 0 ? residentialCandidates : fallbackResidential;
  const homeBuilding = pool.length > 0
    ? pool[Math.floor(rng() * pool.length)]
    : undefined;

  let spawnPoint: [number, number, number] = [0, 0.15, 33];
  let spawnHeading = 0;
  if (homeBuilding) {
    const rx = Math.round(homeBuilding.worldPos[0] + Math.sin(homeBuilding.rotationY) * 6.0);
    const rz = Math.round(homeBuilding.worldPos[2] + Math.cos(homeBuilding.rotationY) * 6.0);
    spawnPoint = [rx, 0.15, rz];
    if (Math.abs(Math.sin(homeBuilding.rotationY)) > 0.5) {
      spawnHeading = rz > 0 ? Math.PI : 0;
    } else {
      spawnHeading = rx > 0 ? -Math.PI / 2 : Math.PI / 2;
    }
  }

  // 7. COMPUTE OPTION D LANDMARK-ANCHORED INTERSECTION NAMES
  const intersectionNameMap = buildTownIntersectionNameMap(options, buildingsList);

  return {
    seed,
    gridSize,
    cellSize,
    buildingsList,
    placements,
    intersectionNameMap,
    spawnPoint,
    spawnHeading,
    homeBuilding,
  };
}

/**
 * Attach procedural PBR tangent normal maps POST-batch so staticBatcher never splits buckets
 * (0 extra draw calls). Shared by `buildTownFromLayout` and Mayor Mode chunk rebuilds.
 */
export function upgradeTownPbrNormalMaps(root: THREE.Object3D, lowPower?: boolean): void {
  if (lowPower) return;
  const archBump = getArchitecturalBumpMap();
  const archNormal = getArchitecturalNormalMap();
  const foliageAlbedo = getTreeFoliageAlbedoMap();
  const foliageNormal = getTreeFoliageNormalMap();
  const upgradedMats = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (let i = 0; i < mats.length; i++) {
      const mat = mats[i] as THREE.MeshStandardMaterial;
      if (!mat || !mat.isMeshStandardMaterial || upgradedMats.has(mat)) continue;
      upgradedMats.add(mat);
      if (mat.bumpMap === archBump && !mat.normalMap) {
        mat.normalMap = archNormal;
        mat.normalScale.set(0.25, 0.25);
        mat.needsUpdate = true;
      } else if ((mat.map === foliageAlbedo || mat.userData?.isTreeFoliage) && !mat.normalMap) {
        mat.normalMap = foliageNormal;
        mat.normalScale.set(0.35, 0.35);
        mat.needsUpdate = true;
      }
    }
  });
}

/**
 * Builds the canonical 5×5 avenue + boulevard road network and optional streetscape props
 * for any `TownLayout`, returning the unbatched `roadsGroup` and overhead streetlamp fixture positions.
 */
export function buildRoadNetworkGroup(
  layout: Pick<TownLayout, 'seed' | 'gridSize' | 'cellSize' | 'buildingsList' | 'intersectionNameMap'>,
  options?: GenerateTownOptions & { skipStreetscapeProps?: boolean }
): { roadsGroup: THREE.Group; streetlampHeadPositions: Array<[number, number, number]> } {
  const { seed, gridSize, cellSize, buildingsList, intersectionNameMap } = layout;
  const halfGrid = (gridSize - 1) / 2;
  const rng = createRng(seed ^ 0x5f3759df);

  const roadsGroup = new THREE.Group();
  roadsGroup.name = 'Town_RoadNetwork';

  for (let gx = 0; gx < gridSize; gx++) {
    for (let gz = 0; gz < gridSize; gz++) {
      const isRoadX = TOWN_ROAD_INDICES_X.has(gx);
      const isRoadZ = TOWN_ROAD_INDICES_Z.has(gz);

      if (isRoadX || isRoadZ) {
        let type: RoadTileType;
        let intersectionInfo: IntersectionInfo | undefined;
        let boulevardPart: RoadTileOptions['boulevardPart'];
        let includeMedianTree = false;

        if (isRoadX && isRoadZ) {
          intersectionInfo = getIntersectionDirectionInfo(gx, gz, options, buildingsList, intersectionNameMap);
          if ((gx === 11 || gx === 12) && (gz === 11 || gz === 12)) {
            type = 'BOULEVARD_CENTER_4WAY';
            boulevardPart =
              gx === 11 && gz === 11
                ? 'NW'
                : gx === 12 && gz === 11
                ? 'NE'
                : gx === 11 && gz === 12
                ? 'SW'
                : 'SE';
          } else if (gx === 11 || gx === 12) {
            type = 'BOULEVARD_JUNCTION_Z';
            boulevardPart = gx === 11 ? 'W' : 'E';
          } else if (gz === 11 || gz === 12) {
            type = 'BOULEVARD_JUNCTION_X';
            boulevardPart = gz === 11 ? 'N' : 'S';
          } else {
            type = 'INTERSECTION_4WAY';
          }
        } else if (isRoadX) {
          if (gx === 11) {
            type = 'BOULEVARD_Z_WEST';
            includeMedianTree =
              (gx + gz) % 2 === 0 && !TOWN_ROAD_INDICES_Z.has(gz - 1) && !TOWN_ROAD_INDICES_Z.has(gz + 1);
          } else if (gx === 12) {
            type = 'BOULEVARD_Z_EAST';
          } else {
            type = 'STRAIGHT_Z';
          }
        } else {
          if (gz === 11) {
            type = 'BOULEVARD_X_NORTH';
            includeMedianTree =
              (gx + gz) % 2 === 0 && !TOWN_ROAD_INDICES_X.has(gx - 1) && !TOWN_ROAD_INDICES_X.has(gx + 1);
          } else if (gz === 12) {
            type = 'BOULEVARD_X_SOUTH';
          } else {
            type = 'STRAIGHT_X';
          }
        }

        const isZRoad = isRoadX && !isRoadZ;
        const nearIntersectionNeg = isZRoad
          ? TOWN_ROAD_INDICES_Z.has(gz - 1)
          : TOWN_ROAD_INDICES_X.has(gx - 1);
        const nearIntersectionPos = isZRoad
          ? TOWN_ROAD_INDICES_Z.has(gz + 1)
          : TOWN_ROAD_INDICES_X.has(gx + 1);
        const includeBikeMark = (gx + gz) % 2 === 0;
        const includeManhole = (gx + gz) % 3 === 0;

        const tile = buildRoadTile(type, {
          intersectionInfo,
          boulevardPart,
          includeMedianTree,
          nearIntersectionNeg,
          nearIntersectionPos,
          includeBikeMark,
          includeManhole,
          lowPower: options?.lowPower,
        });
        const wx = (gx - halfGrid) * cellSize;
        const wz = (gz - halfGrid) * cellSize;
        tile.position.set(wx, 0, wz);
        roadsGroup.add(tile);
      }
    }
  }

  if (!options?.aerialMode && !options?.skipStreetscapeProps) {
    populateStreetscapeProps(roadsGroup, buildingsList, rng, { lowPower: options?.lowPower });
  }

  // Record real overhead streetlamp bulb/lens world coordinates before static batching
  // so volumetric light cones originate directly from physical lamp fixtures (0 extra meshes in batch).
  roadsGroup.updateMatrixWorld(true);
  const streetlampHeadPositions: Array<[number, number, number]> = [];
  const _lampHeadPos = new THREE.Vector3();
  roadsGroup.traverse((obj) => {
    if (obj.userData?.isOverheadLampHead === true) {
      obj.getWorldPosition(_lampHeadPos);
      streetlampHeadPositions.push([
        Number(_lampHeadPos.x.toFixed(2)),
        Number(_lampHeadPos.y.toFixed(2)),
        Number(_lampHeadPos.z.toFixed(2)),
      ]);
    }
  });

  return { roadsGroup, streetlampHeadPositions };
}

/**
 * Instantiates a complete, statically batched 3D `TownMap` from any pure-data `TownLayout`
 * (either procedurally generated via `generateTownLayout` or custom-built via `layoutFromBlueprint`).
 */
export function buildTownFromLayout(
  layout: TownLayout,
  options?: GenerateTownOptions
): TownMap {
  const { seed, gridSize, cellSize, buildingsList, placements, spawnPoint, spawnHeading, homeBuilding } = layout;
  const halfGrid = (gridSize - 1) / 2;

  const buildingsGroup = new THREE.Group();
  buildingsGroup.name = 'Town_Buildings';

  const GRASS_LOT_IDS = new Set<ActiveModel>([
    'EMPTY_LOT',
    'PARK',
    'GARDEN',
    'HOUSE',
    'HOSPITAL',
    'BOOKSTORE',
  ]);
  const grassObstacleRects: TownGrassObstacle[] = [];
  const _obsBox = new THREE.Box3();

  // Instantiate 3D building meshes + sidewalk totem signs from the pure-data layout
  for (let i = 0; i < placements.length; i++) {
    const spec = placements[i];
    const bInfo = buildingsList[i];
    const mesh = instantiateModelMesh(spec.id, spec.palette, {
      ...spec.custom,
      lowPower: options?.lowPower,
    });
    const widthMeters = spec.wCells * cellSize;
    const depthMeters = spec.dCells * cellSize;
    const wx = (spec.centerGx - halfGrid) * cellSize;
    const wz = (spec.centerGz - halfGrid) * cellSize;

    mesh.position.set(wx, 0, wz);
    mesh.rotation.y = spec.rotationY;
    buildingsGroup.add(mesh);

    if (GRASS_LOT_IDS.has(spec.id)) {
      mesh.updateMatrixWorld(true);
      mesh.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (!m.isMesh || !m.geometry) return;
        if (m.userData?.isGrassSurface === true) return;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        if (mats.some((mat) => mat?.userData?.isTreeFoliage === true)) return;

        _obsBox.setFromObject(m);
        if (_obsBox.isEmpty()) return;
        if (_obsBox.min.y >= 0.70 || _obsBox.max.y <= 0.151) return;

        const boxW = _obsBox.max.x - _obsBox.min.x;
        const boxH = _obsBox.max.y - _obsBox.min.y;
        const boxD = _obsBox.max.z - _obsBox.min.z;
        const isEllipse: 0 | 1 =
          m.geometry.type === 'CylinderGeometry' && boxW >= 1.0 && boxD >= 1.0 && boxH <= 0.5
            ? 1
            : 0;
        grassObstacleRects.push([
          Number(_obsBox.min.x.toFixed(3)),
          Number(_obsBox.max.x.toFixed(3)),
          Number(_obsBox.min.z.toFixed(3)),
          Number(_obsBox.max.z.toFixed(3)),
          isEllipse,
        ]);
      });
    }

    if (spec.tier > 0 && bInfo && !options?.aerialMode) {
      const totem = buildSidewalkTotemSign({
        id: spec.id,
        nameEn: bInfo.nameEn,
        nameJa: bInfo.nameJa,
        tier: spec.tier,
      });

      const signFwd = depthMeters / 2 - 0.52;
      const signSide = widthMeters / 2 - 0.65;
      const tangentX = Math.cos(spec.rotationY);
      const tangentZ = -Math.sin(spec.rotationY);

      totem.position.set(
        wx + Math.sin(spec.rotationY) * signFwd + tangentX * signSide,
        0,
        wz + Math.cos(spec.rotationY) * signFwd + tangentZ * signSide
      );
      totem.rotation.y = spec.rotationY;
      buildingsGroup.add(totem);
    }
  }

  const { roadsGroup, streetlampHeadPositions } = buildRoadNetworkGroup(layout, options);

  // Unify roads + streetscape props + buildings into a single static batch pass so shared
  // PBR buckets, pavers, and CanvasTexture sign atlases merge town-wide (~10-14 fewer draw calls).
  // Keep `roadsGroup` as an empty container on TownMap for backward API/disposal compatibility.
  while (roadsGroup.children.length > 0) {
    const child = roadsGroup.children[0];
    roadsGroup.remove(child);
    buildingsGroup.add(child);
  }

  const batchOpts = {
    ignoreShadowFlags: !options?.enableDynamicShadows,
    bakeVertexColors: true,
    atlasUniqueTextMaps: true,
    spatialQuadrantThresholdTris: 4500,
    spatialGrid4x4ThresholdTris: 175000,
  };
  batchStaticMeshes(buildingsGroup, TOWN_KINETIC_MESH_NAMES, batchOpts);
  upgradeTownPbrNormalMaps(buildingsGroup, options?.lowPower);

  return {
    seed,
    gridSize,
    cellSize,
    roadsGroup,
    buildingsGroup,
    buildingsList,
    spawnPoint,
    spawnHeading,
    homeBuilding,
    streetlampHeadPositions,
    grassObstacleRects,
  };
}

/**
 * Procedurally generates a living 24x24 grid 3D town (144m x 144m) from a deterministic TownLayout:
 * - Every T1, T2, and T3 vocabulary facility appears at most once and directly fronts a road.
 * - Every House, Apartment, and Pocket Park is dealt from a shuffled non-repeating DNA deck so no two are alike!
 */
export function generateRandomTown(
  seed: number = Math.floor(Math.random() * 100000),
  options?: GenerateTownOptions
): TownMap {
  const layout = generateTownLayout(seed, options);
  return buildTownFromLayout(layout, options);
}
