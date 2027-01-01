import * as THREE from 'three';
import { disposeObject3D } from '@/utils/classroom3d';
import {
  BuildingPlacementSpec,
  GenerateTownOptions,
  TOWN_CELL_SIZE,
  TOWN_GRID_SIZE,
  TOWN_HALF_GRID,
  TOWN_KINETIC_MESH_NAMES,
  buildRoadNetworkGroup,
  computePlacedBuildingFromSpec,
  instantiateModelMesh,
  upgradeTownPbrNormalMaps,
} from '../townGenerator';
import { buildSidewalkTotemSign } from '../models/sidewalkTotemSign';
import { batchStaticMeshes } from '../staticBatcher';
import {
  ALL_SUPERBLOCK_CHUNK_KEYS,
  PERIMETER_STATION_BAYS,
  SuperblockChunkKey,
  getCellsForSpec,
  getSuperblockChunkKey,
  isExtremeRailCorner,
  isRoadCell,
} from './lotValidator';
import type { TownBlueprint } from '../townBlueprint';
import { layoutFromBlueprint } from '../townBlueprint';
import {
  applyTreeFoliageFXToObject3D,
  type TreeFoliageUniforms,
} from '@/utils/classroomTreeFoliage';
import {
  applyVolumetricFogToObject3D,
  type VolumetricFogUniforms,
} from '@/utils/classroomVolumetricFog';

export interface SuperblockChunkManagerOptions extends GenerateTownOptions {
  treeFoliageUniforms?: TreeFoliageUniforms;
  volumetricFogUniforms?: VolumetricFogUniforms;
  onChunkRebuilt?: (chunkGroup: THREE.Group) => void;
}

export interface SuperblockChunkManager {
  rootGroup: THREE.Group;
  roadsGroup: THREE.Group;
  lotPadsMesh: THREE.InstancedMesh;
  stationBaysMesh: THREE.InstancedMesh;
  streetlampHeadPositions: Array<[number, number, number]>;
  syncBlueprint: (blueprint: TownBlueprint, animatePop?: boolean) => void;
  setBuildGuidesVisible: (visible: boolean, showStationBays?: boolean) => void;
  update: (delta: number, elapsed: number) => void;
  dispose: () => void;
}

const _dummy = new THREE.Object3D();
const _padColor = new THREE.Color();

function signatureForSpecs(specs: BuildingPlacementSpec[]): string {
  if (specs.length === 0) return '';
  return specs
    .map(
      (s) =>
        `${s.id}:${s.centerGx}:${s.centerGz}:${s.wCells}x${s.dCells}:${s.rotationY.toFixed(2)}:${s.palette ?? ''}:${s.custom?.houseDna?.variant ?? ''}:${s.custom?.apartmentDna?.variant ?? ''}:${s.custom?.parkVariant ?? ''}`
    )
    .join('|');
}

/**
 * Manages a live-editable 3D town split into 1 static road chunk + 20 independent building chunks
 * (16 inner 4×4 superblocks + 4 perimeter edge strips). Placing or demolishing a building only
 * re-batches the single affected chunk (~5–15ms), preserving <60 draw calls on classroom iPads.
 */
export function createSuperblockChunkManager(
  initialBlueprint: TownBlueprint,
  options?: SuperblockChunkManagerOptions
): SuperblockChunkManager {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'MayorTown_ChunkedRoot';

  const initialLayout = layoutFromBlueprint(initialBlueprint, options);

  // 1. Build canonical road network once (static batched)
  const { roadsGroup, streetlampHeadPositions } = buildRoadNetworkGroup(initialLayout, {
    ...options,
    skipStreetscapeProps: true, // Keep sidewalks clean for live building/resident editing
  });
  batchStaticMeshes(roadsGroup, [], {
    ignoreShadowFlags: !options?.enableDynamicShadows,
    bakeVertexColors: true,
    atlasUniqueTextMaps: true,
    spatialQuadrantThresholdTris: 6000,
  });
  upgradeTownPbrNormalMaps(roadsGroup, options?.lowPower);
  if (options?.treeFoliageUniforms) {
    applyTreeFoliageFXToObject3D(roadsGroup, options.treeFoliageUniforms, {
      attachNormalMap: !options?.lowPower,
      swayBaseY: 1.5,
      swayScale: 1.0,
    });
  }
  if (options?.volumetricFogUniforms) {
    applyVolumetricFogToObject3D(roadsGroup, options.volumetricFogUniforms);
  }
  rootGroup.add(roadsGroup);

  // 2. Build-mode empty lot visual guide pads (single InstancedMesh = 1 draw call!)
  const maxBuildableCells = 24 * 24;
  const padGeo = new THREE.PlaneGeometry(5.55, 5.55);
  padGeo.rotateX(-Math.PI / 2);
  const padMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const lotPadsMesh = new THREE.InstancedMesh(padGeo, padMat, maxBuildableCells);
  lotPadsMesh.name = 'Mayor_BuildLotGuidePads';
  lotPadsMesh.visible = false;
  lotPadsMesh.renderOrder = 2;
  rootGroup.add(lotPadsMesh);

  // Trackside station bays guide (single InstancedMesh = 1 draw call!)
  const bayGeo = new THREE.PlaneGeometry(23.2, 5.4);
  bayGeo.rotateX(-Math.PI / 2);
  const bayMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const stationBaysMesh = new THREE.InstancedMesh(
    bayGeo,
    bayMat,
    PERIMETER_STATION_BAYS.length
  );
  stationBaysMesh.name = 'Mayor_StationBayGuides';
  stationBaysMesh.visible = false;
  stationBaysMesh.renderOrder = 3;
  PERIMETER_STATION_BAYS.forEach((bay, i) => {
    const wx = (bay.centerGx - TOWN_HALF_GRID) * TOWN_CELL_SIZE;
    const wz = (bay.centerGz - TOWN_HALF_GRID) * TOWN_CELL_SIZE;
    _dummy.position.set(wx, 0.08, wz);
    _dummy.rotation.set(0, bay.wCells === 1 ? Math.PI / 2 : 0, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    stationBaysMesh.setMatrixAt(i, _dummy.matrix);
  });
  stationBaysMesh.instanceMatrix.needsUpdate = true;
  rootGroup.add(stationBaysMesh);

  // 3. Superblock chunk groups & dirty-tracking state
  const chunks = new Map<SuperblockChunkKey, THREE.Group>();
  const chunkSignatures = new Map<SuperblockChunkKey, string>();
  const popProgress = new Map<SuperblockChunkKey, number>();

  for (const key of ALL_SUPERBLOCK_CHUNK_KEYS) {
    const g = new THREE.Group();
    g.name = `MayorChunk_${key}`;
    chunks.set(key, g);
    chunkSignatures.set(key, '__UNINIT__');
    rootGroup.add(g);
  }

  // Kinetic animated sub-objects collected across chunks
  let kineticNodes: Array<{ name: string; obj: THREE.Object3D; baseY: number }> = [];

  const refreshKineticNodes = () => {
    kineticNodes = [];
    for (const chunk of chunks.values()) {
      chunk.traverse((obj) => {
        if (TOWN_KINETIC_MESH_NAMES.includes(obj.name)) {
          kineticNodes.push({ name: obj.name, obj, baseY: obj.position.y });
        }
      });
    }
  };

  const updateLotGuideInstances = (placements: BuildingPlacementSpec[]) => {
    const occupied = new Set<string>();
    for (const p of placements) {
      for (const [cx, cz] of getCellsForSpec(p)) {
        occupied.add(`${cx}_${cz}`);
      }
    }

    let count = 0;
    for (let gx = 0; gx < TOWN_GRID_SIZE; gx++) {
      for (let gz = 0; gz < TOWN_GRID_SIZE; gz++) {
        if (isRoadCell(gx, gz) || isExtremeRailCorner(gx, gz)) continue;
        if (occupied.has(`${gx}_${gz}`)) continue;

        const wx = (gx - TOWN_HALF_GRID) * TOWN_CELL_SIZE;
        const wz = (gz - TOWN_HALF_GRID) * TOWN_CELL_SIZE;
        _dummy.position.set(wx, 0.05, wz);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        lotPadsMesh.setMatrixAt(count, _dummy.matrix);

        // Soft emerald tint for roadside lots, subtler slate-green for interior courtyard lots
        const touchesRoad =
          isRoadCell(gx - 1, gz) ||
          isRoadCell(gx + 1, gz) ||
          isRoadCell(gx, gz - 1) ||
          isRoadCell(gx, gz + 1);
        _padColor.setHex(touchesRoad ? 0x34d399 : 0x94a3b8);
        lotPadsMesh.setColorAt(count, _padColor);
        count++;
      }
    }
    lotPadsMesh.count = count;
    lotPadsMesh.instanceMatrix.needsUpdate = true;
    if (lotPadsMesh.instanceColor) lotPadsMesh.instanceColor.needsUpdate = true;
  };

  const rebuildSingleChunk = (
    key: SuperblockChunkKey,
    specs: BuildingPlacementSpec[],
    animatePop: boolean
  ) => {
    const chunkGroup = chunks.get(key);
    if (!chunkGroup) return;

    // Dispose old geometry/materials inside this chunk only
    while (chunkGroup.children.length > 0) {
      const child = chunkGroup.children[0];
      chunkGroup.remove(child);
      disposeObject3D(child);
    }

    if (specs.length === 0) {
      chunkGroup.scale.set(1, 1, 1);
      popProgress.delete(key);
      return;
    }

    for (const spec of specs) {
      const bInfo = computePlacedBuildingFromSpec(spec, TOWN_GRID_SIZE, TOWN_CELL_SIZE);
      const mesh = instantiateModelMesh(spec.id, spec.palette, {
        ...spec.custom,
        lowPower: options?.lowPower,
      });
      const widthMeters = spec.wCells * TOWN_CELL_SIZE;
      const depthMeters = spec.dCells * TOWN_CELL_SIZE;
      const wx = (spec.centerGx - TOWN_HALF_GRID) * TOWN_CELL_SIZE;
      const wz = (spec.centerGz - TOWN_HALF_GRID) * TOWN_CELL_SIZE;

      mesh.position.set(wx, 0, wz);
      mesh.rotation.y = spec.rotationY;
      chunkGroup.add(mesh);

      if (spec.tier > 0) {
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
        chunkGroup.add(totem);
      }
    }

    // Batch only this chunk (~1-16 lots) so draw calls stay ultra-low and rebuild takes ~5-15ms
    batchStaticMeshes(chunkGroup, TOWN_KINETIC_MESH_NAMES, {
      ignoreShadowFlags: !options?.enableDynamicShadows,
      bakeVertexColors: true,
      atlasUniqueTextMaps: true,
      spatialQuadrantThresholdTris: 40000,
    });
    upgradeTownPbrNormalMaps(chunkGroup, options?.lowPower);

    if (options?.treeFoliageUniforms) {
      applyTreeFoliageFXToObject3D(chunkGroup, options.treeFoliageUniforms, {
        attachNormalMap: !options?.lowPower,
        swayBaseY: 1.5,
        swayScale: 1.0,
      });
    }
    if (options?.volumetricFogUniforms) {
      applyVolumetricFogToObject3D(chunkGroup, options.volumetricFogUniforms);
    }

    if (animatePop) {
      popProgress.set(key, 0.001);
      chunkGroup.scale.set(1, 0.25, 1);
    } else {
      chunkGroup.scale.set(1, 1, 1);
      popProgress.delete(key);
    }

    options?.onChunkRebuilt?.(chunkGroup);
  };

  const pendingRebuilds: Array<{
    key: SuperblockChunkKey;
    specs: BuildingPlacementSpec[];
    animatePop: boolean;
  }> = [];

  const syncBlueprint = (blueprint: TownBlueprint, animatePop = true) => {
    const grouped = new Map<SuperblockChunkKey, BuildingPlacementSpec[]>();
    for (const key of ALL_SUPERBLOCK_CHUNK_KEYS) {
      grouped.set(key, []);
    }

    for (const spec of blueprint.placements) {
      const key = getSuperblockChunkKey(spec.centerGx, spec.centerGz);
      grouped.get(key)?.push(spec);
    }

    const dirtyEntries: Array<{
      key: SuperblockChunkKey;
      specs: BuildingPlacementSpec[];
      animatePop: boolean;
    }> = [];

    for (const key of ALL_SUPERBLOCK_CHUNK_KEYS) {
      const specs = grouped.get(key) ?? [];
      const sig = signatureForSpecs(specs);
      if (chunkSignatures.get(key) !== sig) {
        const wasInitialized = chunkSignatures.get(key) !== '__UNINIT__';
        chunkSignatures.set(key, sig);
        dirtyEntries.push({ key, specs, animatePop: animatePop && wasInitialized });
      }
    }

    // Drop any stale queued jobs for chunks that are being superseded
    if (dirtyEntries.length > 0) {
      const dirtyKeys = new Set(dirtyEntries.map((d) => d.key));
      for (let i = pendingRebuilds.length - 1; i >= 0; i--) {
        if (dirtyKeys.has(pendingRebuilds[i].key)) {
          pendingRebuilds.splice(i, 1);
        }
      }
    }

    if (dirtyEntries.length <= 2) {
      // Single-lot edits rebuild immediately on the spot (0 frame latency!)
      for (const entry of dirtyEntries) {
        rebuildSingleChunk(entry.key, entry.specs, entry.animatePop);
      }
      if (dirtyEntries.length > 0) {
        refreshKineticNodes();
      }
    } else {
      // Bulk edits (Auto-Fill, Import, Load full city) ripple smoothly across frames (1 chunk/frame)
      // so the main thread never stalls on classroom iPads!
      pendingRebuilds.push(...dirtyEntries);
    }

    updateLotGuideInstances(blueprint.placements);
  };

  // Initial sync without pop animation
  syncBlueprint(initialBlueprint, false);

  return {
    rootGroup,
    roadsGroup,
    lotPadsMesh,
    stationBaysMesh,
    streetlampHeadPositions,
    syncBlueprint,
    setBuildGuidesVisible: (visible: boolean, showStationBays = false) => {
      lotPadsMesh.visible = visible;
      stationBaysMesh.visible = visible && showStationBays;
    },
    update: (delta: number, elapsed: number) => {
      // 0. Process at most 1 queued bulk chunk rebuild per frame for silky 60fps Auto-Fill/Load
      if (pendingRebuilds.length > 0) {
        const nextJob = pendingRebuilds.shift()!;
        rebuildSingleChunk(nextJob.key, nextJob.specs, nextJob.animatePop);
        if (pendingRebuilds.length === 0) {
          refreshKineticNodes();
        }
      }

      // 1. Animate construction pop-in spring scale
      if (popProgress.size > 0) {
        for (const [key, t] of popProgress.entries()) {
          const nextT = Math.min(1, t + delta * 3.6);
          const chunk = chunks.get(key);
          if (chunk) {
            // Smooth elastic overshoot (0.25 -> 1.07 -> 1.0)
            const eased =
              nextT < 0.72
                ? 0.25 + (nextT / 0.72) * 0.82
                : 1.07 - ((nextT - 0.72) / 0.28) * 0.07;
            chunk.scale.set(1, eased, 1);
          }
          if (nextT >= 1) {
            if (chunk) chunk.scale.set(1, 1, 1);
            popProgress.delete(key);
          } else {
            popProgress.set(key, nextT);
          }
        }
      }

      // 2. Animate kinetic landmark rotors (Ferris wheel, carousel, swings, manta ray)
      for (let i = 0; i < kineticNodes.length; i++) {
        const node = kineticNodes[i];
        if (node.name === 'AmusementPark_WheelRotor') {
          node.obj.rotation.z = elapsed * 0.32;
        } else if (node.name === 'AmusementPark_CarouselRotor') {
          node.obj.rotation.y = elapsed * 0.65;
        } else if (node.name === 'Park_SwingSeat_0') {
          node.obj.rotation.x = Math.sin(elapsed * 2.1) * 0.36;
        } else if (node.name === 'Park_SwingSeat_1') {
          node.obj.rotation.x = Math.sin(elapsed * 2.1 + 1.4) * 0.36;
        } else if (node.name === 'MantaRay') {
          node.obj.position.y = node.baseY + Math.sin(elapsed * 1.4) * 0.18;
          node.obj.rotation.z = Math.sin(elapsed * 1.4) * 0.08;
        }
      }
    },
    dispose: () => {
      disposeObject3D(rootGroup);
    },
  };
}
