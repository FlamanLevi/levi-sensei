import * as THREE from 'three';
import { disposeObject3D } from '@/utils/classroom3d';
import type { PaintFinishId } from '@/types/roster';
import { TOMICA_BLUEPRINTS, TOMICA_BODY_IDS } from '@/games/tomica/tomicaBlueprints';
import { buildTomicaVehicle } from '@/games/tomica/tomicaBuilder';
import {
  buildCommuterTrainShowcase,
  buildFumikiriCrossingShowcase,
  type CrossingShowcaseGateMode,
} from '@/games/town_navigator/perimeterRailway';
import { STATION_PALETTES, buildStationMesh } from '@/games/town_navigator/models/station';
import { HOUSE_PALETTES, buildHouseMesh } from '@/games/town_navigator/models/house';
import { EMPTY_LOT_THEMES, buildEmptyLotMesh, type EmptyLotVariant } from '@/games/town_navigator/models/emptyLot';
import { buildApartmentMesh } from '@/games/town_navigator/models/apartment';
import { BUS_STOP_PALETTES, buildBusStopMesh } from '@/games/town_navigator/models/busStop';
import { buildPostOfficeMesh } from '@/games/town_navigator/models/postOffice';
import { CONVENIENCE_STORE_PALETTES, buildConvenienceStoreMesh } from '@/games/town_navigator/models/convenienceStore';
import { buildPoliceStationMesh, buildPoliceBoxMesh } from '@/games/town_navigator/models/policeStation';
import { BOOKSTORE_PALETTES, buildBookstoreMesh } from '@/games/town_navigator/models/bookstore';
import { FLOWER_SHOP_PALETTES, buildFlowerShopMesh } from '@/games/town_navigator/models/flowerShop';
import { RESTAURANT_PALETTES, buildRestaurantMesh } from '@/games/town_navigator/models/restaurant';
import { buildSchoolMesh } from '@/games/town_navigator/models/school';
import { buildJuniorHighSchoolMesh } from '@/games/town_navigator/models/juniorHighSchool';
import { DEPARTMENT_STORE_PALETTES, buildDepartmentStoreMesh } from '@/games/town_navigator/models/departmentStore';
import { buildSwimmingPoolMesh } from '@/games/town_navigator/models/swimmingPool';
import { buildFireStationMesh } from '@/games/town_navigator/models/fireStation';
import { buildHospitalMesh } from '@/games/town_navigator/models/hospital';
import { buildCityHallMesh } from '@/games/town_navigator/models/cityHall';
import { buildLibraryMesh } from '@/games/town_navigator/models/library';
import { SUPERMARKET_PALETTES, buildSupermarketMesh } from '@/games/town_navigator/models/supermarket';
import { buildGymMesh } from '@/games/town_navigator/models/gym';
import { buildMuseumMesh } from '@/games/town_navigator/models/museum';
import { buildTempleMesh } from '@/games/town_navigator/models/temple';
import { buildShrineMesh } from '@/games/town_navigator/models/shrine';
import { buildParkMesh } from '@/games/town_navigator/models/park';
import { buildGardenMesh } from '@/games/town_navigator/models/garden';
import { STADIUM_PALETTES, buildStadiumMesh } from '@/games/town_navigator/models/stadium';
import { buildZooMesh } from '@/games/town_navigator/models/zoo';
import { buildAquariumMesh } from '@/games/town_navigator/models/aquarium';
import { CASTLE_PALETTES, buildCastleMesh } from '@/games/town_navigator/models/castle';
import { buildAmusementParkMesh } from '@/games/town_navigator/models/amusementPark';
import { enhanceBuildingGroup } from '@/games/town_navigator/models/wallTextures';
import { buildPlayerAvatar, type PlayerPostureMode, type PlayerAvatarColors } from '@/games/town_navigator/models/playerAvatar';
import { buildBicycleMesh } from '@/games/town_navigator/models/bicycle';
import {
  buildVendingMachine,
  buildJapanesePostbox,
  buildTrafficMirror,
  buildSidewalkGuardrail,
} from '@/games/town_navigator/models/streetProps';
import { buildSidewalkTotemSign } from '@/games/town_navigator/models/sidewalkTotemSign';
import type { ActiveModel } from '@/games/town_navigator/buildingCatalog';
import { createStudioTextures } from '@/games/parfait_pizza/scene/textures';
import { buildBurgerRig } from '@/games/parfait_pizza/scene/burgerBuilder';
import { buildPizzaRig } from '@/games/parfait_pizza/scene/pizzaBuilder';
import { buildParfaitRig } from '@/games/parfait_pizza/scene/parfaitBuilder';
import type {
  BurgerConfig,
  IceCreamFlavorId,
  ParfaitFruitId,
  PizzaToppingId,
} from '@/games/parfait_pizza/orderRules';
import { createSingleSuzukaKart } from '@/games/suzuka_grand_prix/engine/SuzukaInstancedKartLayer';
import { KART_THEMES, type KartThemeId } from '@/games/suzuka_grand_prix/kartPresets';
import {
  buildSuzukaLandmarkShowcase,
  SUZUKA_GRANDSTAND_PRESETS,
  SUZUKA_ESL_CHECKPOINTS,
} from '@/games/suzuka_grand_prix/engine/Suzuka3DEngine';
import { buildLivingTownVehiclePreviewMesh } from '@/games/town_navigator/livingTownSystem';
import { buildTamaireBasketPole } from '@/games/quiz/host/tamaire/tamaireArenaBuilder';
import { buildDiePreviewMesh } from '@/components/common/ThreeDiceStage';
import type { DieType } from '@/components/common/DiceModal';
import {
  buildGachaMachineRig,
  type GachaMachineStyle,
} from '@/components/student/gacha/gachaMachineBuilder';
import { CC0_VEHICLE_PACKS } from './cc0VehicleManifest';
import { CC0_AIRCRAFT_PACKS } from './cc0AircraftManifest';
import { KENNEY_KIT_PACKS } from './kenneyKitsManifest';
import { OTHER_ARTIST_PACKS } from './otherArtistsManifest';
import { mountCc0VehicleGlb } from './cc0VehicleLoader';

export type AssetSourceTab = 'custom' | 'imported';

export type AssetCategoryId =
  | 'railway'
  | 'town_props'
  | 'town_buildings'
  | 'culinary'
  | 'sports'
  | 'cc0_vehicles'
  | 'cc0_aircraft'
  | 'kenney_kits'
  | 'kaykit'
  | 'quaternius'
  | 'vuena'
  | 'kayquer';

export interface AssetCategoryDef {
  id: AssetCategoryId;
  source: AssetSourceTab;
  labelEn: string;
  labelJa: string;
}

export const ASSET_CATEGORIES: readonly AssetCategoryDef[] = [
  // Built-In (Levi-Sensei custom procedural 3D)
  { id: 'railway', source: 'custom', labelEn: 'Railway & Transit', labelJa: '鉄道・踏切' },
  { id: 'town_props', source: 'custom', labelEn: 'Town Props & Avatars', labelJa: '街の小道具・人物' },
  { id: 'town_buildings', source: 'custom', labelEn: 'Town Buildings', labelJa: '街の建物 (32種)' },
  { id: 'culinary', source: 'custom', labelEn: 'Culinary 3D', labelJa: 'フード3D' },
  { id: 'sports', source: 'custom', labelEn: 'Suzuka GP & Sports', labelJa: 'レース・運動会' },
  // External CC0 (Imported preview libraries)
  { id: 'cc0_vehicles', source: 'imported', labelEn: 'Vehicles', labelJa: '車両' },
  { id: 'cc0_aircraft', source: 'imported', labelEn: 'Aircraft', labelJa: '航空機' },
  { id: 'kenney_kits', source: 'imported', labelEn: 'Kenney Kits', labelJa: 'Kenney キット' },
  { id: 'kaykit', source: 'imported', labelEn: 'KayKit', labelJa: 'KayKit' },
  { id: 'quaternius', source: 'imported', labelEn: 'Quaternius', labelJa: 'Quaternius' },
  { id: 'vuena', source: 'imported', labelEn: 'Vuena', labelJa: 'Vuena' },
  { id: 'kayquer', source: 'imported', labelEn: 'Kayque Rotondo', labelJa: 'Kayque Rotondo' },
];

export interface AssetVariantDef {
  id: string;
  label: string;
  swatch?: string;
}

export interface AssetActionControl {
  id: string;
  labelEn: string;
  labelJa: string;
  options: Array<{ value: string; labelEn: string; labelJa: string }>;
  defaultValue: string;
}

export interface MountedCatalogAsset {
  group: THREE.Object3D;
  update?: (dt: number, elapsedSec: number) => void;
  onAction?: (actionId: string, value: string) => void;
  onContentReady?: (listener: () => void) => void;
  dispose: () => void;
}

export interface CatalogAssetDef {
  id: string;
  category: AssetCategoryId;
  source: AssetSourceTab;
  artist?: string;
  license?: string;
  nameEn: string;
  nameJa: string;
  subtitle: string;
  sourceFile: string;
  variants: AssetVariantDef[];
  actions?: AssetActionControl[];
  /** Optional preferred camera elevation/azimuth multiplier for framing */
  defaultCameraAngles?: { azimuthDeg: number; elevationDeg: number; distanceMult?: number };
  mount: (variantId: string) => MountedCatalogAsset;
}

type CustomAssetDef = Omit<CatalogAssetDef, 'source' | 'artist' | 'license'>;

// =============================================================================
// HELPERS
// =============================================================================

function hexToCss(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

function paletteVariantsFromRecord(
  record: Record<string, { label?: string; name?: string; lineColorCss?: string; accentHex?: number; primaryHex?: number; roofHex?: number; wallHex?: number; colorHex?: number }>
): AssetVariantDef[] {
  return Object.entries(record).map(([id, p]) => {
    let swatch: string | undefined = p.lineColorCss;
    if (!swatch) {
      const hex = p.accentHex ?? p.primaryHex ?? p.roofHex ?? p.wallHex ?? p.colorHex;
      if (typeof hex === 'number') swatch = hexToCss(hex);
    }
    return {
      id,
      label: p.label ?? p.name ?? id,
      swatch,
    };
  });
}

function mountSimpleGroup(
  group: THREE.Group,
  options?: {
    enhanceBuilding?: boolean;
    animateKinetic?: boolean;
  }
): MountedCatalogAsset {
  if (options?.enhanceBuilding) {
    enhanceBuildingGroup(group);
  }

  let ferrisWheel: THREE.Object3D | null = null;
  let carousel: THREE.Object3D | null = null;
  if (options?.animateKinetic) {
    group.traverse((obj) => {
      if (obj.name === 'FerrisWheel_Rotor' || obj.name === 'FerrisWheelRotor') ferrisWheel = obj;
      if (obj.name === 'Carousel_Rotor' || obj.name === 'CarouselRotor') carousel = obj;
    });
  }

  return {
    group,
    update:
      ferrisWheel || carousel
        ? (dt) => {
            if (ferrisWheel) ferrisWheel.rotation.z += dt * 0.35;
            if (carousel) carousel.rotation.y += dt * 0.8;
          }
        : undefined,
    dispose: () => disposeObject3D(group),
  };
}

// =============================================================================
// 1. RAILWAY & TRANSIT
// =============================================================================

const stationLineVariants: AssetVariantDef[] = Object.entries(STATION_PALETTES).map(([id, p]) => ({
  id,
  label: `${p.lineCode} · ${p.lineNameJa}`,
  swatch: p.lineColorCss,
}));

const RAILWAY_ASSETS: CustomAssetDef[] = [
  {
    id: 'commuter_train_4car',
    category: 'railway',
    nameEn: '4-Car Tokyo Commuter Train',
    nameJa: '4両編成 通勤電車',
    subtitle: 'Full articulated consist with LED headsign, HVAC pods, pantographs, bogies & contact wire',
    sourceFile: 'src/games/town_navigator/perimeterRailway.ts',
    variants: stationLineVariants,
    defaultCameraAngles: { azimuthDeg: 38, elevationDeg: 18, distanceMult: 1.08 },
    mount: (variantId) => {
      const handle = buildCommuterTrainShowcase(variantId, { cars: 4, includeTrackAndWire: true });
      return { group: handle.group, dispose: handle.dispose };
    },
  },
  {
    id: 'commuter_train_lead',
    category: 'railway',
    nameEn: 'Commuter Train — Single Car Close-Up',
    nameJa: '先頭車両 クローズアップ',
    subtitle: 'Single-car inspection view showing front headlights, rear taillights, sliding doors & pantograph',
    sourceFile: 'src/games/town_navigator/perimeterRailway.ts',
    variants: stationLineVariants,
    defaultCameraAngles: { azimuthDeg: 35, elevationDeg: 16, distanceMult: 1.15 },
    mount: (variantId) => {
      const handle = buildCommuterTrainShowcase(variantId, { cars: 1, includeTrackAndWire: true });
      return { group: handle.group, dispose: handle.dispose };
    },
  },
  {
    id: 'fumikiri_crossing',
    category: 'railway',
    nameEn: 'Fumikiri Level Crossing',
    nameJa: '踏切（遮断機・警報灯）',
    subtitle: 'Animated diagonal-striped crossing boom(s), X crossbuck, flashing twin red lamps & track deck',
    sourceFile: 'src/games/town_navigator/perimeterRailway.ts',
    variants: [
      { id: 'side_street', label: 'Side Street (1 Arm)', swatch: '#facc15' },
      { id: 'boulevard', label: 'Grand Boulevard (Twin Arms)', swatch: '#f59e0b' },
    ],
    actions: [
      {
        id: 'gate_mode',
        labelEn: 'Gate Control',
        labelJa: '遮断機モード',
        defaultValue: 'AUTO',
        options: [
          { value: 'AUTO', labelEn: 'Auto Cycle', labelJa: '自動開閉' },
          { value: 'CLOSED', labelEn: 'Lowered', labelJa: '閉じる' },
          { value: 'OPEN', labelEn: 'Raised', labelJa: '開く' },
        ],
      },
    ],
    defaultCameraAngles: { azimuthDeg: 22, elevationDeg: 19, distanceMult: 1.12 },
    mount: (variantId) => {
      const handle = buildFumikiriCrossingShowcase({ isBoulevard: variantId === 'boulevard' });
      return {
        group: handle.group,
        update: (dt, elapsed) => handle.update(dt, elapsed),
        onAction: (actionId, value) => {
          if (actionId === 'gate_mode') {
            handle.setMode(value as CrossingShowcaseGateMode);
          }
        },
        dispose: handle.dispose,
      };
    },
  },
];

// =============================================================================
// 2. TOWN PROPS & AVATARS
// =============================================================================

const AVATAR_THEMES: Record<string, { label: string; swatch: string; colors: PlayerAvatarColors }> = {
  classic_blue: {
    label: 'Classic Blue + Red Randoseru',
    swatch: '#2563eb',
    colors: { shirtColor: 0x2563eb, capColor: 0xfacc15, randoColor: 0xb91c1c },
  },
  sakura_pink: {
    label: 'Sakura Pink + Navy',
    swatch: '#ec4899',
    colors: { shirtColor: 0xec4899, capColor: 0xfef08a, randoColor: 0x1e3a8a },
  },
  emerald_mint: {
    label: 'Emerald + Espresso',
    swatch: '#10b981',
    colors: { shirtColor: 0x10b981, capColor: 0xfacc15, randoColor: 0x451a03 },
  },
  violet_gold: {
    label: 'Violet + Lavender',
    swatch: '#8b5cf6',
    colors: { shirtColor: 0x7c3aed, capColor: 0xfde047, randoColor: 0x581c87 },
  },
  undokai_red: {
    label: 'Undokai Red Team (赤組)',
    swatch: '#e11d48',
    colors: { outfit: 'UNDOKAI_RED' as const },
  },
  undokai_white: {
    label: 'Undokai White Team (白組)',
    swatch: '#e2e8f0',
    colors: { outfit: 'UNDOKAI_WHITE' as const },
  },
};

const TOWN_PROP_ASSETS: CustomAssetDef[] = [
  {
    id: 'player_avatar',
    category: 'town_props',
    nameEn: 'Elementary Student Avatar',
    nameJa: '小学生アバター（ランドセル）',
    subtitle: 'Articulated Grade 5 student with randoseru backpack, safety whistle & tsugaku-bo cap',
    sourceFile: 'src/games/town_navigator/models/playerAvatar.ts',
    variants: Object.entries(AVATAR_THEMES).map(([id, v]) => ({ id, label: v.label, swatch: v.swatch })),
    actions: [
      {
        id: 'posture',
        labelEn: 'Animation',
        labelJa: 'モーション',
        defaultValue: 'WALK',
        options: [
          { value: 'IDLE', labelEn: 'Idle', labelJa: '待機' },
          { value: 'WALK', labelEn: 'Walk', labelJa: '歩き' },
          { value: 'RUN', labelEn: 'Run', labelJa: '走り' },
          { value: 'BIKE', labelEn: 'Bike', labelJa: '自転車' },
        ],
      },
    ],
    defaultCameraAngles: { azimuthDeg: 28, elevationDeg: 14, distanceMult: 1.25 },
    mount: (variantId) => {
      const theme = AVATAR_THEMES[variantId] ?? AVATAR_THEMES.classic_blue;
      const avatar = buildPlayerAvatar(theme.colors);
      let posture: 'IDLE' | PlayerPostureMode = 'WALK';
      return {
        group: avatar.group,
        update: (dt) => {
          if (posture === 'IDLE') avatar.resetAnimation();
          else avatar.updateAnimation(true, dt, posture === 'RUN' ? 1.4 : 1.0, posture);
        },
        onAction: (actionId, value) => {
          if (actionId === 'posture') posture = value as 'IDLE' | PlayerPostureMode;
        },
        dispose: () => disposeObject3D(avatar.group),
      };
    },
  },
  {
    id: 'bicycle',
    category: 'town_props',
    nameEn: 'Mamachari City Bicycle',
    nameJa: 'ママチャリ自転車',
    subtitle: 'Wire front basket, dynamo headlamp, brass bell, chain guard, luggage carrier & spinning wheels',
    sourceFile: 'src/games/town_navigator/models/bicycle.ts',
    variants: [
      { id: 'sky', label: 'Sky Blue', swatch: '#0ea5e9' },
      { id: 'sakura', label: 'Sakura Pink', swatch: '#f472b6' },
      { id: 'mint', label: 'Mint Green', swatch: '#10b981' },
      { id: 'crimson', label: 'Crimson Red', swatch: '#ef4444' },
      { id: 'charcoal', label: 'Charcoal', swatch: '#334155' },
    ],
    defaultCameraAngles: { azimuthDeg: 40, elevationDeg: 16, distanceMult: 1.25 },
    mount: (variantId) => {
      const hexMap: Record<string, number> = {
        sky: 0x0ea5e9,
        sakura: 0xf472b6,
        mint: 0x10b981,
        crimson: 0xef4444,
        charcoal: 0x334155,
      };
      const bike = buildBicycleMesh(hexMap[variantId] ?? 0x0ea5e9);
      return {
        group: bike.group,
        update: (dt) => bike.updateAnimation(true, dt, 4.5),
        dispose: () => disposeObject3D(bike.group),
      };
    },
  },
  {
    id: 'living_town_vehicle',
    category: 'town_props',
    nameEn: 'Living Town Vehicles',
    nameJa: '街の車・タクシー・バス',
    subtitle: 'Instanced Kei car, Tokyo Crown taxi & municipal route bus (1 merged draw call per class)',
    sourceFile: 'src/games/town_navigator/livingTownSystem.ts',
    variants: [
      { id: 'kei_yellow', label: 'Kei Car (Canary Yellow)', swatch: '#facc15' },
      { id: 'kei_mint', label: 'Kei Car (Mint Green)', swatch: '#6ee7b7' },
      { id: 'taxi_black', label: 'Tokyo Taxi (Black)', swatch: '#0f172a' },
      { id: 'taxi_green', label: 'Tokyo Taxi (Emerald)', swatch: '#065f46' },
      { id: 'bus_blue', label: 'Route Bus (Sky Blue)', swatch: '#0284c7' },
    ],
    defaultCameraAngles: { azimuthDeg: 38, elevationDeg: 22, distanceMult: 1.35 },
    mount: (variantId) => {
      const cfgMap: Record<string, { kind: 'kei' | 'taxi' | 'bus'; hex: number }> = {
        kei_yellow: { kind: 'kei', hex: 0xfacc15 },
        kei_mint: { kind: 'kei', hex: 0x6ee7b7 },
        taxi_black: { kind: 'taxi', hex: 0x0f172a },
        taxi_green: { kind: 'taxi', hex: 0x065f46 },
        bus_blue: { kind: 'bus', hex: 0x0284c7 },
      };
      const cfg = cfgMap[variantId] ?? cfgMap.kei_yellow;
      const group = buildLivingTownVehiclePreviewMesh(cfg.kind, cfg.hex);
      return {
        group,
        dispose: () => disposeObject3D(group),
      };
    },
  },
  {
    id: 'vending_machine',
    category: 'town_props',
    nameEn: 'Japanese Vending Machine',
    nameJa: '自動販売機',
    subtitle: 'Glowing drink display rows, selection buttons, coin slot & chilled pickup bay',
    sourceFile: 'src/games/town_navigator/models/streetProps.ts',
    variants: [
      { id: 'RED', label: 'Cola Red', swatch: '#dc2626' },
      { id: 'BLUE', label: 'Pocari Blue', swatch: '#2563eb' },
      { id: 'GREEN', label: 'Green Tea', swatch: '#16a34a' },
    ],
    defaultCameraAngles: { azimuthDeg: 25, elevationDeg: 14, distanceMult: 1.3 },
    mount: (variantId) => {
      const v = (variantId === 'BLUE' || variantId === 'GREEN' ? variantId : 'RED') as 'RED' | 'BLUE' | 'GREEN';
      return mountSimpleGroup(buildVendingMachine(v));
    },
  },
  {
    id: 'gacha_machine',
    category: 'town_props',
    nameEn: '3D Gachapon Machine',
    nameJa: '3Dガチャポンマシン（モダン・レトロ）',
    subtitle: 'Switchable modern Bandai-style cabinet & retro Showa dome with instanced capsules, crank & prize chute',
    sourceFile: 'src/components/student/gacha/gachaMachineBuilder.ts',
    variants: [
      { id: 'modern', label: 'Modern Gachapon (モダン)', swatch: '#e11d48' },
      { id: 'retro', label: 'Retro Showa Dome (レトロ)', swatch: '#b91c1c' },
    ],
    actions: [
      {
        id: 'demo_mode',
        labelEn: 'Demo Mode',
        labelJa: 'デモ動作',
        defaultValue: 'idle',
        options: [
          { value: 'idle', labelEn: 'Idle', labelJa: '待機' },
          { value: 'crank', labelEn: 'Crank Demo', labelJa: '回転デモ' },
        ],
      },
    ],
    defaultCameraAngles: { azimuthDeg: 18, elevationDeg: 12, distanceMult: 1.3 },
    mount: (variantId) => {
      const style: GachaMachineStyle = variantId === 'retro' ? 'retro' : 'modern';
      const rig = buildGachaMachineRig(style);
      let mode: 'idle' | 'crank' = 'idle';
      let crankAngle = 0;
      return {
        group: rig.group,
        update: (dt, elapsed) => {
          if (mode === 'crank') {
            crankAngle += dt * 3.2;
            rig.crankPivot.rotation.z = -crankAngle;
            rig.updateCapsules(elapsed, 0.72, crankAngle);
            rig.setLedState('spinning', elapsed);
          } else {
            rig.updateCapsules(elapsed, 0.04, crankAngle);
            rig.setLedState('idle', elapsed);
          }
        },
        onAction: (actionId, value) => {
          if (actionId === 'demo_mode') {
            mode = value === 'crank' ? 'crank' : 'idle';
          }
        },
        dispose: rig.dispose,
      };
    },
  },
  {
    id: 'street_furniture',
    category: 'town_props',
    nameEn: 'Japanese Street Furniture',
    nameJa: '街角の設備（ポスト・カーブミラー・ガードレール）',
    subtitle: 'Iconic red Japan Post mailbox, orange-hooded convex traffic mirror & white guardrail',
    sourceFile: 'src/games/town_navigator/models/streetProps.ts',
    variants: [
      { id: 'trio', label: 'Full Trio', swatch: '#ef4444' },
      { id: 'postbox', label: 'Red Postbox Only', swatch: '#dc2626' },
      { id: 'mirror', label: 'Convex Traffic Mirror', swatch: '#f97316' },
      { id: 'guardrail', label: 'Sidewalk Guardrail', swatch: '#e2e8f0' },
    ],
    defaultCameraAngles: { azimuthDeg: 26, elevationDeg: 18, distanceMult: 1.25 },
    mount: (variantId) => {
      const root = new THREE.Group();
      if (variantId === 'postbox') {
        root.add(buildJapanesePostbox());
      } else if (variantId === 'mirror') {
        root.add(buildTrafficMirror(0));
      } else if (variantId === 'guardrail') {
        root.add(buildSidewalkGuardrail(4.0));
      } else {
        const post = buildJapanesePostbox();
        post.position.set(-1.6, 0, 0);
        const mirror = buildTrafficMirror(0);
        mirror.position.set(1.6, 0, 0);
        const rail = buildSidewalkGuardrail(3.8);
        rail.position.set(0, 0, -1.1);
        root.add(post, mirror, rail);
      }
      return mountSimpleGroup(root);
    },
  },
  {
    id: 'totem_sign',
    category: 'town_props',
    nameEn: 'Sidewalk Wayfinding Totem',
    nameJa: '歩道案内サイン',
    subtitle: 'Bilingual 4-sided street totem displaying building emoji, English & Japanese labels',
    sourceFile: 'src/games/town_navigator/models/sidewalkTotemSign.ts',
    variants: [
      { id: 'STATION', label: 'Station (駅)', swatch: '#00a480' },
      { id: 'SCHOOL', label: 'School (学校)', swatch: '#3b82f6' },
      { id: 'BOOKSTORE', label: 'Bookstore (本屋)', swatch: '#d97706' },
      { id: 'HOSPITAL', label: 'Hospital (病院)', swatch: '#ef4444' },
      { id: 'CASTLE', label: 'Castle (お城)', swatch: '#64748b' },
      { id: 'ZOO', label: 'Zoo (動物園)', swatch: '#16a34a' },
    ],
    defaultCameraAngles: { azimuthDeg: 32, elevationDeg: 15, distanceMult: 1.35 },
    mount: (variantId) => {
      const meta: Record<string, { id: ActiveModel; nameEn: string; nameJa: string; tier: 1 | 2 | 3 }> = {
        STATION: { id: 'STATION', nameEn: 'Station', nameJa: '駅', tier: 2 },
        SCHOOL: { id: 'SCHOOL', nameEn: 'School', nameJa: '小学校', tier: 2 },
        BOOKSTORE: { id: 'BOOKSTORE', nameEn: 'Bookstore', nameJa: '本屋', tier: 1 },
        HOSPITAL: { id: 'HOSPITAL', nameEn: 'Hospital', nameJa: '病院', tier: 2 },
        CASTLE: { id: 'CASTLE', nameEn: 'Castle', nameJa: 'お城', tier: 3 },
        ZOO: { id: 'ZOO', nameEn: 'Zoo', nameJa: '動物園', tier: 3 },
      };
      return mountSimpleGroup(buildSidewalkTotemSign(meta[variantId] ?? meta.STATION));
    },
  },
];

// =============================================================================
// 3. TOWN BUILDINGS (All 32 Tier 1 / 2 / 3 Buildings + Full Palette Swaps)
// =============================================================================

const houseVariants = paletteVariantsFromRecord(HOUSE_PALETTES as Record<string, { label?: string; roofHex?: number; wallHex?: number }>);
const emptyLotVariants: AssetVariantDef[] = Object.values(EMPTY_LOT_THEMES).map((t) => ({
  id: t.id,
  label: `${t.nameEn} (${t.nameJa})`,
  swatch: t.dotColor,
}));

function makeBuildingEntry(
  id: string,
  nameEn: string,
  nameJa: string,
  tierLabel: 'Tier 1 · 6m' | 'Tier 2 · 12m' | 'Tier 3 · 18m',
  sourceFile: string,
  variants: AssetVariantDef[],
  build: (variantId: string) => THREE.Group,
  animateKinetic = false
): CustomAssetDef {
  return {
    id: `bldg_${id.toLowerCase()}`,
    category: 'town_buildings',
    nameEn,
    nameJa,
    subtitle: `${tierLabel} procedural Japanese building`,
    sourceFile: `src/games/town_navigator/models/${sourceFile}`,
    variants: variants.length > 0 ? variants : [{ id: 'default', label: 'Standard' }],
    defaultCameraAngles: { azimuthDeg: 36, elevationDeg: 24, distanceMult: 1.15 },
    mount: (variantId) => mountSimpleGroup(build(variantId), { enhanceBuilding: true, animateKinetic }),
  };
}

const INTERIOR_TOGGLE_VARIANTS: AssetVariantDef[] = [
  { id: 'interior', label: '3D Interior' },
  { id: 'exterior_only', label: 'Exterior Only' },
];

function withInteriorToggleVariants(baseVariants: AssetVariantDef[]): AssetVariantDef[] {
  const first = baseVariants[0];
  if (!first) return INTERIOR_TOGGLE_VARIANTS;
  return [
    ...baseVariants.map((v) => ({ ...v, label: `${v.label} (3D Interior)` })),
    {
      id: `${first.id}__exterior_only`,
      label: `${first.label} (Exterior Only)`,
      swatch: first.swatch,
    },
  ];
}

function parseInteriorVariant(variantId: string): { palette: string; interiorDiorama: boolean } {
  if (variantId.endsWith('__exterior_only')) {
    return {
      palette: variantId.slice(0, -'__exterior_only'.length),
      interiorDiorama: false,
    };
  }
  return {
    palette: variantId,
    interiorDiorama: variantId !== 'exterior_only',
  };
}

const TOWN_BUILDING_ASSETS: CustomAssetDef[] = [
  makeBuildingEntry('STATION', 'Train Station', '駅', 'Tier 2 · 12m', 'station.ts', withInteriorToggleVariants(stationLineVariants), (v) => {
    const { palette, interiorDiorama } = parseInteriorVariant(v);
    return buildStationMesh({ palette, interiorDiorama });
  }),
  makeBuildingEntry('HOUSE', 'Suburban House', '家', 'Tier 1 · 6m', 'house.ts', houseVariants, (v) =>
    buildHouseMesh({ palette: v })
  ),
  makeBuildingEntry('APARTMENT', 'Apartment Building', 'アパート', 'Tier 1 · 6m', 'apartment.ts', houseVariants, (v) =>
    buildApartmentMesh({ palette: v })
  ),
  makeBuildingEntry('EMPTY_LOT', 'Pocket Park / Lot', '空き地・広場', 'Tier 1 · 6m', 'emptyLot.ts', emptyLotVariants, (v) =>
    buildEmptyLotMesh({ variant: v as EmptyLotVariant })
  ),
  makeBuildingEntry(
    'CONVENIENCE_STORE',
    'Convenience Store',
    'コンビニ',
    'Tier 1 · 6m',
    'convenienceStore.ts',
    withInteriorToggleVariants(
      paletteVariantsFromRecord(CONVENIENCE_STORE_PALETTES as Record<string, { label?: string; primaryHex?: number }>)
    ),
    (v) => {
      const { palette, interiorDiorama } = parseInteriorVariant(v);
      return buildConvenienceStoreMesh({ palette, interiorDiorama });
    }
  ),
  makeBuildingEntry(
    'RESTAURANT',
    'Restaurant',
    'レストラン',
    'Tier 1 · 6m',
    'restaurant.ts',
    withInteriorToggleVariants(
      paletteVariantsFromRecord(RESTAURANT_PALETTES as Record<string, { label?: string; primaryHex?: number }>)
    ),
    (v) => {
      const { palette, interiorDiorama } = parseInteriorVariant(v);
      return buildRestaurantMesh({ palette, interiorDiorama });
    }
  ),
  makeBuildingEntry(
    'BOOKSTORE',
    'Bookstore',
    '本屋',
    'Tier 1 · 6m',
    'bookstore.ts',
    withInteriorToggleVariants(
      paletteVariantsFromRecord(BOOKSTORE_PALETTES as Record<string, { label?: string; primaryHex?: number }>)
    ),
    (v) => {
      const { palette, interiorDiorama } = parseInteriorVariant(v);
      return buildBookstoreMesh({ palette, interiorDiorama });
    }
  ),
  makeBuildingEntry(
    'FLOWER_SHOP',
    'Flower Shop',
    '花屋',
    'Tier 1 · 6m',
    'flowerShop.ts',
    withInteriorToggleVariants(
      paletteVariantsFromRecord(FLOWER_SHOP_PALETTES as Record<string, { label?: string; primaryHex?: number }>)
    ),
    (v) => {
      const { palette, interiorDiorama } = parseInteriorVariant(v);
      return buildFlowerShopMesh({ palette, interiorDiorama });
    }
  ),
  makeBuildingEntry(
    'BUS_STOP',
    'Bus Stop',
    'バス停',
    'Tier 1 · 6m',
    'busStop.ts',
    paletteVariantsFromRecord(BUS_STOP_PALETTES as Record<string, { label?: string; primaryHex?: number }>),
    (v) => buildBusStopMesh({ palette: v })
  ),
  makeBuildingEntry('POST_OFFICE', 'Post Office', '郵便局', 'Tier 1 · 6m', 'postOffice.ts', INTERIOR_TOGGLE_VARIANTS, (v) =>
    buildPostOfficeMesh({ interiorDiorama: v !== 'exterior_only' })
  ),
  makeBuildingEntry('POLICE_BOX', 'Police Box (Koban)', '交番', 'Tier 1 · 6m', 'policeStation.ts', INTERIOR_TOGGLE_VARIANTS, (v) =>
    buildPoliceBoxMesh({ interiorDiorama: v !== 'exterior_only' })
  ),
  makeBuildingEntry(
    'SUPERMARKET',
    'Supermarket',
    'スーパー',
    'Tier 2 · 12m',
    'supermarket.ts',
    withInteriorToggleVariants(
      paletteVariantsFromRecord(SUPERMARKET_PALETTES as Record<string, { label?: string; primaryHex?: number }>)
    ),
    (v) => {
      const { palette, interiorDiorama } = parseInteriorVariant(v);
      return buildSupermarketMesh({ palette, interiorDiorama });
    }
  ),
  makeBuildingEntry(
    'DEPARTMENT_STORE',
    'Department Store',
    'デパート',
    'Tier 2 · 12m',
    'departmentStore.ts',
    withInteriorToggleVariants(
      paletteVariantsFromRecord(DEPARTMENT_STORE_PALETTES as Record<string, { label?: string; primaryHex?: number }>)
    ),
    (v) => {
      const { palette, interiorDiorama } = parseInteriorVariant(v);
      return buildDepartmentStoreMesh({ palette, interiorDiorama });
    }
  ),
  makeBuildingEntry('SCHOOL', 'Elementary School', '小学校', 'Tier 2 · 12m', 'school.ts', INTERIOR_TOGGLE_VARIANTS, (v) =>
    buildSchoolMesh({ interiorDiorama: v !== 'exterior_only' })
  ),
  makeBuildingEntry('JUNIOR_HIGH_SCHOOL', 'Junior High School', '中学校', 'Tier 2 · 12m', 'juniorHighSchool.ts', INTERIOR_TOGGLE_VARIANTS, (v) =>
    buildJuniorHighSchoolMesh({ interiorDiorama: v !== 'exterior_only' })
  ),
  makeBuildingEntry('HOSPITAL', 'Hospital', '病院', 'Tier 2 · 12m', 'hospital.ts', INTERIOR_TOGGLE_VARIANTS, (v) =>
    buildHospitalMesh({ interiorDiorama: v !== 'exterior_only' })
  ),
  makeBuildingEntry('FIRE_STATION', 'Fire Station', '消防署', 'Tier 2 · 12m', 'fireStation.ts', [], () =>
    buildFireStationMesh()
  ),
  makeBuildingEntry('POLICE_STATION', 'Police Station', '警察署', 'Tier 2 · 12m', 'policeStation.ts', [], () =>
    buildPoliceStationMesh()
  ),
  makeBuildingEntry('CITY_HALL', 'City Hall', '市役所', 'Tier 2 · 12m', 'cityHall.ts', [], () => buildCityHallMesh()),
  makeBuildingEntry('LIBRARY', 'Library', '図書館', 'Tier 2 · 12m', 'library.ts', INTERIOR_TOGGLE_VARIANTS, (v) =>
    buildLibraryMesh({ interiorDiorama: v !== 'exterior_only' })
  ),
  makeBuildingEntry('MUSEUM', 'Museum', '博物館', 'Tier 2 · 12m', 'museum.ts', INTERIOR_TOGGLE_VARIANTS, (v) =>
    buildMuseumMesh({ interiorDiorama: v !== 'exterior_only' })
  ),
  makeBuildingEntry('GYM', 'Gymnasium', '体育館', 'Tier 2 · 12m', 'gym.ts', INTERIOR_TOGGLE_VARIANTS, (v) =>
    buildGymMesh({ interiorDiorama: v !== 'exterior_only' })
  ),
  makeBuildingEntry('SWIMMING_POOL', 'Swimming Pool', 'プール', 'Tier 2 · 12m', 'swimmingPool.ts', [], () =>
    buildSwimmingPoolMesh()
  ),
  makeBuildingEntry('TEMPLE', 'Buddhist Temple', 'お寺', 'Tier 2 · 12m', 'temple.ts', [], () => buildTempleMesh()),
  makeBuildingEntry('SHRINE', 'Shinto Shrine', '神社', 'Tier 2 · 12m', 'shrine.ts', [], () => buildShrineMesh()),
  makeBuildingEntry('PARK', 'Park', '公園', 'Tier 2 · 12m', 'park.ts', [], () => buildParkMesh()),
  makeBuildingEntry('GARDEN', 'Japanese Garden', '庭園', 'Tier 2 · 12m', 'garden.ts', [], () => buildGardenMesh()),
  makeBuildingEntry(
    'STADIUM',
    'Baseball Stadium',
    'スタジアム',
    'Tier 3 · 18m',
    'stadium.ts',
    paletteVariantsFromRecord(STADIUM_PALETTES as Record<string, { label?: string; primaryHex?: number }>),
    (v) => buildStadiumMesh({ palette: v })
  ),
  makeBuildingEntry(
    'CASTLE',
    'Japanese Castle',
    'お城',
    'Tier 3 · 18m',
    'castle.ts',
    paletteVariantsFromRecord(CASTLE_PALETTES as Record<string, { label?: string; primaryHex?: number }>),
    (v) => buildCastleMesh({ palette: v })
  ),
  makeBuildingEntry('ZOO', 'Zoo', '動物園', 'Tier 3 · 18m', 'zoo.ts', [], () => buildZooMesh()),
  makeBuildingEntry('AQUARIUM', 'Aquarium', '水族館', 'Tier 3 · 18m', 'aquarium.ts', [], () => buildAquariumMesh()),
  makeBuildingEntry(
    'AMUSEMENT_PARK',
    'Amusement Park',
    '遊園地',
    'Tier 3 · 18m',
    'amusementPark.ts',
    [],
    () => buildAmusementParkMesh(),
    true
  ),
];

// =============================================================================
// 4. CULINARY 3D (Parfait / Pizza / Burger)
// =============================================================================

const BURGER_PRESETS: Record<string, { label: string; swatch: string; config: BurgerConfig; tray: boolean }> = {
  classic_single: {
    label: 'Classic Cheeseburger',
    swatch: '#d97706',
    tray: false,
    config: {
      protein: 'beef',
      pattyCount: 1,
      extras: ['cheese'],
      veggies: ['lettuce', 'tomato', 'onion'],
      sauces: ['ketchup', 'mustard'],
      side: null,
      drink: null,
    },
  },
  double_deluxe: {
    label: 'Double Bacon Deluxe + Fries',
    swatch: '#b45309',
    tray: true,
    config: {
      protein: 'beef',
      pattyCount: 2,
      extras: ['cheese', 'bacon'],
      veggies: ['lettuce', 'tomato', 'pickles'],
      sauces: ['bbq', 'mayo'],
      side: 'fries',
      drink: 'cola',
    },
  },
  triple_tower: {
    label: 'Triple Patty Tower',
    swatch: '#991b1b',
    tray: true,
    config: {
      protein: 'beef',
      pattyCount: 3,
      extras: ['cheese', 'bacon', 'egg'],
      veggies: ['lettuce', 'tomato', 'onion', 'avocado'],
      sauces: ['teriyaki', 'mayo'],
      side: 'onion_rings',
      drink: 'melon_soda',
    },
  },
  teriyaki_chicken: {
    label: 'Teriyaki Chicken + Ramune',
    swatch: '#0ea5e9',
    tray: true,
    config: {
      protein: 'chicken',
      pattyCount: 1,
      extras: ['egg'],
      veggies: ['lettuce', 'tomato'],
      sauces: ['teriyaki', 'mayo'],
      side: 'nuggets',
      drink: 'ramune',
    },
  },
  crispy_fish: {
    label: 'Crispy Fish + Corn Soup',
    swatch: '#eab308',
    tray: true,
    config: {
      protein: 'fish',
      pattyCount: 1,
      extras: ['cheese'],
      veggies: ['lettuce', 'pickles'],
      sauces: ['mayo'],
      side: 'corn_soup',
      drink: 'iced_tea',
    },
  },
  avocado_veggie: {
    label: 'Avocado Veggie + Salad',
    swatch: '#22c55e',
    tray: true,
    config: {
      protein: 'veggie',
      pattyCount: 2,
      extras: ['cheese'],
      veggies: ['lettuce', 'tomato', 'avocado', 'jalapeno'],
      sauces: ['ketchup', 'mustard'],
      side: 'salad',
      drink: 'orange_juice',
    },
  },
};

const PIZZA_PRESETS: Record<string, { label: string; swatch: string; baked: boolean; toppings: PizzaToppingId[] }> = {
  baked_supreme: {
    label: 'Baked Supreme (Melted Cheese)',
    swatch: '#f59e0b',
    baked: true,
    toppings: ['sausage', 'sausage', 'mushrooms', 'green_peppers', 'tomatoes', 'onions', 'corn', 'sausage'],
  },
  raw_prep: {
    label: 'Fresh Pre-Bake Toppings',
    swatch: '#ef4444',
    baked: false,
    toppings: ['sausage', 'tomatoes', 'green_peppers', 'mushrooms', 'onions', 'corn'],
  },
  veggie_garden: {
    label: 'Rainbow Veggie Garden (Baked)',
    swatch: '#22c55e',
    baked: true,
    toppings: ['tomatoes', 'green_peppers', 'mushrooms', 'onions', 'corn', 'cabbage', 'carrots', 'potatoes'],
  },
  sausage_corn: {
    label: 'Japanese Corn & Sausage',
    swatch: '#facc15',
    baked: true,
    toppings: ['sausage', 'sausage', 'sausage', 'corn', 'corn', 'corn', 'potatoes', 'onions'],
  },
};

const PARFAIT_PRESETS: Record<
  string,
  { label: string; swatch: string; scoops: IceCreamFlavorId[]; fruits: ParfaitFruitId[] }
> = {
  strawberry_classic: {
    label: 'Strawberry Vanilla Classic',
    swatch: '#f43f5e',
    scoops: ['vanilla', 'strawberry'],
    fruits: ['strawberries', 'strawberries', 'bananas', 'peaches', 'cherries', 'strawberries', 'kiwis', 'bananas', 'strawberries'],
  },
  matcha_kyoto: {
    label: 'Kyoto Matcha & Choco-Mint',
    swatch: '#16a34a',
    scoops: ['matcha', 'vanilla', 'choco_mint'],
    fruits: ['kiwis', 'melons', 'strawberries', 'kiwis', 'melons', 'bananas', 'peaches', 'kiwis', 'cherries'],
  },
  tropical_mango: {
    label: 'Tropical Mango & Pineapple',
    swatch: '#f59e0b',
    scoops: ['mango', 'caramel', 'vanilla'],
    fruits: ['pineapples', 'oranges', 'bananas', 'peaches', 'pineapples', 'oranges', 'kiwis', 'melons', 'cherries'],
  },
  berry_soda: {
    label: 'Blueberry & Soda Pop',
    swatch: '#38bdf8',
    scoops: ['soda', 'blueberry', 'cookies_cream'],
    fruits: ['apples', 'peaches', 'strawberries', 'kiwis', 'bananas', 'melons', 'oranges', 'apples', 'cherries'],
  },
};

const CULINARY_ASSETS: CustomAssetDef[] = [
  {
    id: 'burger_meal',
    category: 'culinary',
    nameEn: '3D Burger & Diner Tray',
    nameJa: '3D ハンバーガー＆トレイ',
    subtitle: 'Stackable proteins, melted cheese, sculpted veggies, ribbon sauces, sides & drinks',
    sourceFile: 'src/games/parfait_pizza/scene/burgerBuilder.ts',
    variants: Object.entries(BURGER_PRESETS).map(([id, p]) => ({ id, label: p.label, swatch: p.swatch })),
    actions: [
      {
        id: 'exploded',
        labelEn: 'Layer View',
        labelJa: 'レイヤー表示',
        defaultValue: 'STACKED',
        options: [
          { value: 'STACKED', labelEn: 'Stacked', labelJa: '通常' },
          { value: 'EXPLODED', labelEn: 'Exploded', labelJa: '分解表示' },
        ],
      },
    ],
    defaultCameraAngles: { azimuthDeg: 28, elevationDeg: 22, distanceMult: 1.25 },
    mount: (variantId) => {
      const preset = BURGER_PRESETS[variantId] ?? BURGER_PRESETS.classic_single;
      const textures = createStudioTextures(4);
      const rig = buildBurgerRig(textures);
      rig.applyConfig(preset.config, true, preset.tray, true);
      let targetExploded = 0;
      let currentExploded = 0;
      rig.syncKinematicFallback(0);
      return {
        group: rig.root,
        update: (dt) => {
          currentExploded += (targetExploded - currentExploded) * Math.min(1, dt * 8);
          rig.syncKinematicFallback(currentExploded);
          rig.animateTrayAndSides(dt);
        },
        onAction: (actionId, value) => {
          if (actionId === 'exploded') targetExploded = value === 'EXPLODED' ? 1 : 0;
        },
        dispose: () => {
          rig.dispose();
          textures.dispose();
        },
      };
    },
  },
  {
    id: 'pizza_pie',
    category: 'culinary',
    nameEn: '3D Artisan Pizza',
    nameJa: '3D ピザ',
    subtitle: 'Fermat-spiral topping scatter with procedural dough, tomato sauce & melted cheese drape',
    sourceFile: 'src/games/parfait_pizza/scene/pizzaBuilder.ts',
    variants: Object.entries(PIZZA_PRESETS).map(([id, p]) => ({ id, label: p.label, swatch: p.swatch })),
    defaultCameraAngles: { azimuthDeg: 24, elevationDeg: 42, distanceMult: 1.25 },
    mount: (variantId) => {
      const preset = PIZZA_PRESETS[variantId] ?? PIZZA_PRESETS.baked_supreme;
      const textures = createStudioTextures(4);
      const rig = buildPizzaRig(textures);
      preset.toppings.forEach((topping, idx) => {
        rig.setSlotTopping(idx, topping);
      });
      rig.setBaked(preset.baked);
      rig.setCheeseOpacity(preset.baked ? 0.92 : 0.35);
      rig.beginInstanceFrame();
      preset.toppings.forEach((_, idx) => {
        rig.emitKinematicSlot(idx, 1, false, 0);
      });
      rig.commitInstanceFrame();
      if (preset.baked) {
        const samples = preset.toppings.flatMap((_, idx) =>
          rig.slots[idx].spots.map((sp) => ({ x: sp.x, y: 0.28, z: sp.z, radius: 0.16, halfHeight: 0.04 }))
        );
        rig.drapeBakedCheese(samples);
      }
      return {
        group: rig.root,
        dispose: () => {
          rig.dispose();
          textures.dispose();
        },
      };
    },
  },
  {
    id: 'fruit_parfait',
    category: 'culinary',
    nameEn: '3D Fruit Parfait',
    nameJa: '3D フルーツパフェ',
    subtitle: 'Glass parfait chalice, whipped cream rosette collar, multi-flavor ice cream & 9 fruit garnish slots',
    sourceFile: 'src/games/parfait_pizza/scene/parfaitBuilder.ts',
    variants: Object.entries(PARFAIT_PRESETS).map(([id, p]) => ({ id, label: p.label, swatch: p.swatch })),
    defaultCameraAngles: { azimuthDeg: 32, elevationDeg: 22, distanceMult: 1.25 },
    mount: (variantId) => {
      const preset = PARFAIT_PRESETS[variantId] ?? PARFAIT_PRESETS.strawberry_classic;
      const textures = createStudioTextures(4);
      const rig = buildParfaitRig(textures, false);
      rig.updateScoopLayout(preset.scoops.length);
      preset.scoops.forEach((flavor, idx) => {
        rig.setScoopFlavor(idx, flavor);
        const s = rig.scoopSlots[idx];
        s.visible = true;
        s.mesh.visible = true;
        s.mesh.position.copy(s.targetPos);
        s.mesh.scale.setScalar(s.targetScale);
      });
      preset.fruits.forEach((fruit, idx) => {
        rig.setSlotFruit(idx, fruit);
        const slot = rig.slots[idx];
        slot.visible = true;
        slot.group.visible = true;
        slot.group.position.copy(slot.targetPos);
        slot.group.rotation.copy(slot.targetRot);
        slot.group.scale.setScalar(1);
      });
      rig.setWhippedPeakProgress(1, 0, 0);
      return {
        group: rig.root,
        dispose: () => {
          rig.dispose();
          textures.dispose();
        },
      };
    },
  },
];

// =============================================================================
// 5. SUZUKA GP & SPORTS
// =============================================================================

const KART_THEME_LIST = Object.values(KART_THEMES);

const SUZUKA_LANDMARK_BIOME_VARIANTS: AssetVariantDef[] = [
  { id: 'TEMPERATE', label: 'Suzuka Daylight (Temperate)', swatch: '#10b981' },
  { id: 'MIDNIGHT', label: 'Suzuka Night Race (Lit)', swatch: '#1e3a8a' },
  { id: 'DESERT', label: 'Desert Dunes GP', swatch: '#f59e0b' },
  { id: 'SNOW', label: 'Alpine Snow GP', swatch: '#cbd5e1' },
];

const SUZUKA_LAKE_BIOME_VARIANTS: AssetVariantDef[] = [
  { id: 'TEMPERATE', label: 'Infield Lake (Temperate)', swatch: '#0284c7' },
  { id: 'DESERT', label: 'Desert Oasis Lagoon', swatch: '#0d9488' },
  { id: 'SNOW', label: 'Frozen Alpine Pond', swatch: '#bae6fd' },
];

const SPORTS_ASSETS: CustomAssetDef[] = [
  {
    id: 'suzuka_kart',
    category: 'sports',
    nameEn: 'Suzuka Grand Prix Kart',
    nameJa: '鈴鹿GP レーシングカート',
    subtitle: 'Unified 40-grid instanced Formula kart with 3-spoke steering wheel, front wing flaps, wishbones & spinning slicks',
    sourceFile: 'src/games/suzuka_grand_prix/engine/SuzukaInstancedKartLayer.ts',
    variants: KART_THEME_LIST.map((theme, idx) => ({
      id: theme.id,
      label: `#${String(idx + 1).padStart(2, '0')} ${theme.nameEn} (${theme.nameJa})`,
      swatch: `#${theme.colorHex.toString(16).padStart(6, '0')}`,
    })),
    actions: [
      {
        id: 'plate',
        labelEn: 'Number Plate',
        labelJa: 'ゼッケン表示',
        defaultValue: '6-2',
        options: [
          { value: '6-2', labelEn: '6-2 (Two-Tier)', labelJa: '6-2 (2段)' },
          { value: '6-1', labelEn: '6-1 (Two-Tier)', labelJa: '6-1 (2段)' },
          { value: '5-4', labelEn: '5-4 (Two-Tier)', labelJa: '5-4 (2段)' },
          { value: 'NONE', labelEn: 'Seat # Only', labelJa: '番号のみ' },
        ],
      },
    ],
    defaultCameraAngles: { azimuthDeg: 38, elevationDeg: 20, distanceMult: 1.25 },
    mount: (variantId) => {
      const idx = Math.max(
        0,
        KART_THEME_LIST.findIndex((t) => t.id === (variantId as KartThemeId))
      );
      const liv = KART_THEME_LIST[idx] ?? KART_THEMES.RED_COMET;
      const kart = createSingleSuzukaKart({
        colorHex: liv.colorHex,
        stripeHex: liv.stripeHex,
        rimHex: liv.rimHex,
        suitHex: liv.suitHex,
        helmetHex: liv.helmetHex,
        visorHex: liv.visorHex,
        number: idx + 1,
        classLabel: '6-2',
        scale: 1.0,
      });
      return {
        group: kart.kartRoot,
        update: (dt, elapsed) => {
          kart.updateKartVisuals(dt, { speed: 2.2, elapsedSec: elapsed });
        },
        onAction: (actionId, value) => {
          if (actionId === 'plate') {
            kart.setClassLabel(value === 'NONE' ? undefined : value);
          }
        },
        dispose: () => kart.dispose(),
      };
    },
  },
  {
    id: 'tomica_vehicles',
    category: 'sports',
    nameEn: 'Tomica Vehicle Collection',
    nameJa: 'トミカ コレクション',
    subtitle: '25 blueprint-driven metric-scale vehicles with Gloss, Metallic & Pearlescent finishes, alloy rims & themed plates',
    sourceFile: 'src/games/tomica/tomicaBuilder.ts',
    variants: TOMICA_BODY_IDS.map((id) => ({
      id,
      label: `${TOMICA_BLUEPRINTS[id].labelEn} (${TOMICA_BLUEPRINTS[id].labelJa})`,
      swatch: id.startsWith('work_')
        ? '#f59e0b'
        : id.startsWith('jdm_')
        ? '#dc2626'
        : id.startsWith('race_')
        ? '#2563eb'
        : '#10b981',
    })),
    actions: [
      {
        id: 'finish',
        labelEn: 'Paint Finish',
        labelJa: '塗装仕上げ',
        defaultValue: 'gloss',
        options: [
          { value: 'gloss', labelEn: 'Gloss', labelJa: 'グロス' },
          { value: 'metallic', labelEn: 'Metallic', labelJa: 'メタリック' },
          { value: 'pearlescent', labelEn: 'Pearlescent', labelJa: 'パール' },
        ],
      },
      {
        id: 'livery',
        labelEn: 'Livery Color',
        labelJa: 'カラー',
        defaultValue: 'RED_COMET',
        options: [
          { value: 'RED_COMET', labelEn: 'Red Comet', labelJa: 'レッドコメット' },
          { value: 'BLUE_LIGHTNING', labelEn: 'Blue Thunder', labelJa: 'ブルーサンダー' },
          { value: 'GOLD_CHAMPION', labelEn: 'Gold Champion', labelJa: 'ゴールドチャンピオン' },
          { value: 'EMERALD_DRAGON', labelEn: 'Emerald Dragon', labelJa: 'エメラルドドラゴン' },
          { value: 'TOKYO_MIDNIGHT', labelEn: 'Tokyo Midnight', labelJa: '東京ミッドナイト' },
          { value: 'PEARL_WHITE', labelEn: 'Pearl White', labelJa: 'チャンピオンパール' },
        ],
      },
    ],
    defaultCameraAngles: { azimuthDeg: 38, elevationDeg: 20, distanceMult: 1.3 },
    mount: (variantId) => {
      const container = new THREE.Group();
      container.name = `Catalog_Tomica_${variantId}`;
      let activeFinish: PaintFinishId = 'gloss';
      let activeLivery = 'RED_COMET';
      let handle = buildTomicaVehicle({
        bodyId: variantId,
        paintId: activeLivery,
        finish: activeFinish,
        plateId: 'racing_white',
        rimId: 'classic_5spoke',
        number: 1,
        includeContactShadow: true,
      });
      container.add(handle.root);

      const rebuild = () => {
        container.remove(handle.root);
        handle.dispose();
        handle = buildTomicaVehicle({
          bodyId: variantId,
          paintId: activeLivery,
          finish: activeFinish,
          plateId: 'racing_white',
          rimId: 'classic_5spoke',
          number: 1,
          includeContactShadow: true,
        });
        container.add(handle.root);
      };

      return {
        group: container,
        update: (dt, elapsed) => {
          handle.update(dt, { speedMs: 2.0, elapsedSec: elapsed });
        },
        onAction: (actionId, value) => {
          if (actionId === 'finish') {
            activeFinish =
              value === 'metallic' || value === 'pearlescent' ? value : 'gloss';
            rebuild();
          } else if (actionId === 'livery') {
            activeLivery = value || 'RED_COMET';
            rebuild();
          }
        },
        dispose: () => {
          container.remove(handle.root);
          handle.dispose();
        },
      };
    },
  },
  {
    id: 'suzuka_start_gantry',
    category: 'sports',
    nameEn: 'Suzuka Start/Finish Gantry & Lights',
    nameJa: '鈴鹿GP スタートゲート・シグナル',
    subtitle: 'Twin-chord Warren truss span, A-frame towers, interactive 5-lamp FIA light pod & checkered tarmac strip',
    sourceFile: 'src/games/suzuka_grand_prix/engine/Suzuka3DEngine.ts',
    variants: SUZUKA_LANDMARK_BIOME_VARIANTS,
    actions: [
      {
        id: 'lights',
        labelEn: 'FIA Start Lights',
        labelJa: 'スタートシグナル',
        defaultValue: 'AUTO',
        options: [
          { value: 'AUTO', labelEn: 'Auto Cycle', labelJa: '自動点滅' },
          { value: 'ALL_RED', labelEn: '5 Red', labelJa: '5灯点灯' },
          { value: 'GREEN', labelEn: 'Lights Out (Go!)', labelJa: 'グリーン' },
          { value: 'OFF', labelEn: 'Off', labelJa: '消灯' },
        ],
      },
    ],
    defaultCameraAngles: { azimuthDeg: 28, elevationDeg: 18, distanceMult: 1.3 },
    mount: (variantId) => buildSuzukaLandmarkShowcase('start_gantry', { variantId }),
  },
  {
    id: 'suzuka_grandstand',
    category: 'sports',
    nameEn: 'Suzuka Spectator Grandstand & Crowd',
    nameJa: '鈴鹿GP 観客席・応援スタンド',
    subtitle: 'Multi-tier covered stadium seating, glass safety balustrade, rooftop pennant flags & animated cheering students',
    sourceFile: 'src/games/suzuka_grand_prix/engine/Suzuka3DEngine.ts',
    variants: SUZUKA_GRANDSTAND_PRESETS.map((st) => ({
      id: st.id,
      label: `${st.labelEn} (${st.labelJa})`,
      swatch: `#${st.awning.toString(16).padStart(6, '0')}`,
    })),
    defaultCameraAngles: { azimuthDeg: 26, elevationDeg: 18, distanceMult: 1.25 },
    mount: (variantId) => buildSuzukaLandmarkShowcase('grandstand', { variantId }),
  },
  {
    id: 'suzuka_pit_complex',
    category: 'sports',
    nameEn: 'Suzuka Pit Complex & Control Tower',
    nameJa: '鈴鹿GP ピットビル・管制タワー',
    subtitle: '7-bay F1 team garages, glazed VIP hospitality terrace, pit-wall telemetry pods & 4-tier pagoda Control Tower',
    sourceFile: 'src/games/suzuka_grand_prix/engine/Suzuka3DEngine.ts',
    variants: SUZUKA_LANDMARK_BIOME_VARIANTS,
    defaultCameraAngles: { azimuthDeg: 32, elevationDeg: 20, distanceMult: 1.25 },
    mount: (variantId) => buildSuzukaLandmarkShowcase('pit_complex', { variantId }),
  },
  {
    id: 'suzuka_ferris_wheel',
    category: 'sports',
    nameEn: 'Motopia Ferris Wheel & Plaza',
    nameJa: '鈴鹿GP モートピア観覧車',
    subtitle: '60m double-rim Warren V-truss Ferris Wheel with 16 glowing gondolas, boarding deck, ticket kiosk & festival tents',
    sourceFile: 'src/games/suzuka_grand_prix/engine/Suzuka3DEngine.ts',
    variants: SUZUKA_LANDMARK_BIOME_VARIANTS,
    defaultCameraAngles: { azimuthDeg: 38, elevationDeg: 16, distanceMult: 1.3 },
    mount: (variantId) => buildSuzukaLandmarkShowcase('ferris_wheel', { variantId }),
  },
  {
    id: 'suzuka_esl_archway',
    category: 'sports',
    nameEn: 'Suzuka ESL Checkpoint Archway',
    nameJa: '鈴鹿GP 英語コース案内アーチ',
    subtitle: 'Lattice steel sector portal with gusset braces, amber roof beacons & bilingual MEXT corner instruction signage',
    sourceFile: 'src/games/suzuka_grand_prix/engine/Suzuka3DEngine.ts',
    variants: SUZUKA_ESL_CHECKPOINTS.map((cp) => ({
      id: cp.id,
      label: `${cp.labelEn} (${cp.labelJa})`,
      swatch: cp.bg,
    })),
    defaultCameraAngles: { azimuthDeg: 28, elevationDeg: 18, distanceMult: 1.3 },
    mount: (variantId) => buildSuzukaLandmarkShowcase('esl_archway', { variantId }),
  },
  {
    id: 'suzuka_overpass_bridge',
    category: 'sports',
    nameEn: 'Suzuka Figure-8 Overpass Bridge',
    nameJa: '鈴鹿GP 立体交差ブリッジ',
    subtitle: 'Box-girder concrete viaduct span, twin cylindrical piers, cap beams, steel catch fence & hazard chevron fascia',
    sourceFile: 'src/games/suzuka_grand_prix/engine/Suzuka3DEngine.ts',
    variants: SUZUKA_LANDMARK_BIOME_VARIANTS,
    defaultCameraAngles: { azimuthDeg: 38, elevationDeg: 24, distanceMult: 1.35 },
    mount: (variantId) => buildSuzukaLandmarkShowcase('overpass_bridge', { variantId }),
  },
  {
    id: 'suzuka_infield_lake',
    category: 'sports',
    nameEn: 'Suzuka Infield Lake & Viewing Pier',
    nameJa: '鈴鹿GP インフィールド湖・桟橋',
    subtitle: 'Shoreline basin, timber boardwalk viewing pier with steel pilings & floating center marker buoy',
    sourceFile: 'src/games/suzuka_grand_prix/engine/Suzuka3DEngine.ts',
    variants: SUZUKA_LAKE_BIOME_VARIANTS,
    defaultCameraAngles: { azimuthDeg: 35, elevationDeg: 28, distanceMult: 1.25 },
    mount: (variantId) => buildSuzukaLandmarkShowcase('infield_lake', { variantId }),
  },
  {
    id: 'tamaire_basket',
    category: 'sports',
    nameEn: 'Undokai Tamaire Basket Pole',
    nameJa: '運動会 玉入れカゴ',
    subtitle: 'Red/White spiral pole, woven diamond net, fullness gauge rings & stackable beanbags',
    sourceFile: 'src/games/quiz/host/tamaire/tamaireArenaBuilder.ts',
    variants: [
      { id: 'red_half', label: 'Red Team (Half Full)', swatch: '#ef4444' },
      { id: 'white_full', label: 'White Team (Full)', swatch: '#e2e8f0' },
      { id: 'red_empty', label: 'Red Team (Empty Start)', swatch: '#b91c1c' },
    ],
    defaultCameraAngles: { azimuthDeg: 32, elevationDeg: 18, distanceMult: 1.15 },
    mount: (variantId) => {
      const isWhite = variantId === 'white_full';
      const fillRatio = variantId === 'white_full' ? 0.92 : variantId === 'red_half' ? 0.52 : 0.05;
      const bagMat = new THREE.MeshStandardMaterial({
        color: isWhite ? 0xf8fafc : 0xe11d48,
        roughness: 0.78,
      });
      const assembly = buildTamaireBasketPole(isWhite ? 'white' : 'red', 0, bagMat, bagMat, false);
      assembly.moundMesh.scale.set(1, Math.max(0.05, fillRatio), 1);
      assembly.innerBagsInst.count = Math.floor(fillRatio * assembly.innerBagBaseTransforms.length);
      return {
        group: assembly.root,
        update: (_dt, elapsed) => {
          assembly.swayPivot.rotation.z = Math.sin(elapsed * 1.6) * 0.018;
        },
        dispose: () => {
          bagMat.dispose();
          disposeObject3D(assembly.root);
        },
      };
    },
  },
  {
    id: 'polyhedral_dice',
    category: 'sports',
    nameEn: 'Classroom 3D Polyhedral Dice',
    nameJa: '授業用 3Dサイコロ (D4〜D20)',
    subtitle: 'Gemstone-themed D4, D6, D8, D10, D12 & D20 with crisp shared atlas faces',
    sourceFile: 'src/components/common/ThreeDiceStage.tsx',
    variants: [
      { id: 'd6', label: 'D6 Sapphire', swatch: '#1d4ed8' },
      { id: 'd20', label: 'D20 Ruby', swatch: '#be123c' },
      { id: 'd12', label: 'D12 Cyan', swatch: '#0e7490' },
      { id: 'd10', label: 'D10 Amethyst', swatch: '#6b21a8' },
      { id: 'd8', label: 'D8 Emerald', swatch: '#047857' },
      { id: 'd4', label: 'D4 Amber', swatch: '#d97706' },
    ],
    defaultCameraAngles: { azimuthDeg: 35, elevationDeg: 25, distanceMult: 1.4 },
    mount: (variantId) => {
      const dieType = (['d4', 'd6', 'd8', 'd10', 'd12', 'd20'].includes(variantId) ? variantId : 'd6') as DieType;
      const group = buildDiePreviewMesh(dieType);
      return {
        group,
        update: (dt) => {
          group.rotation.y += dt * 0.65;
        },
        dispose: () => disposeObject3D(group),
      };
    },
  },
];

// =============================================================================
// CC0 VEHICLE PREVIEW PACKS (10 packs / 130 GLB models)
// =============================================================================

const PAINT_FINISH_ACTION: AssetActionControl = {
  id: 'finish',
  labelEn: 'Paint Finish',
  labelJa: '塗装仕上げ',
  defaultValue: 'gloss',
  options: [
    { value: 'gloss', labelEn: 'Gloss', labelJa: 'グロス' },
    { value: 'metallic', labelEn: 'Metallic', labelJa: 'メタリック' },
    { value: 'pearlescent', labelEn: 'Pearlescent', labelJa: 'パール' },
  ],
};

const PAINT_LIVERY_ACTION: AssetActionControl = {
  id: 'livery',
  labelEn: 'Livery Color',
  labelJa: 'カラー',
  defaultValue: 'RED_COMET',
  options: [
    { value: 'RED_COMET', labelEn: 'Red', labelJa: 'レッド' },
    { value: 'BLUE_LIGHTNING', labelEn: 'Blue', labelJa: 'ブルー' },
    { value: 'GOLD_CHAMPION', labelEn: 'Gold', labelJa: 'ゴールド' },
    { value: 'EMERALD_DRAGON', labelEn: 'Emerald', labelJa: 'エメラルド' },
    { value: 'TOKYO_MIDNIGHT', labelEn: 'Midnight', labelJa: 'ミッドナイト' },
    { value: 'PEARL_WHITE', labelEn: 'Pearl White', labelJa: 'パール白' },
  ],
};

const SCITIZIA_CLEAN_PAINT_ACTIONS: AssetActionControl[] = [
  {
    id: 'paint_mode',
    labelEn: 'Surface',
    labelJa: '表面',
    defaultValue: 'clean',
    options: [
      { value: 'clean', labelEn: 'Clean Paint', labelJa: 'クリーン塗装' },
      { value: 'original', labelEn: 'Original Decals', labelJa: '元デカール' },
    ],
  },
  PAINT_FINISH_ACTION,
  PAINT_LIVERY_ACTION,
];

const KENNEY_VEHICLE_PAINT_ACTIONS: AssetActionControl[] = [
  {
    id: 'paint_mode',
    labelEn: 'Surface',
    labelJa: '表面',
    defaultValue: 'original',
    options: [
      { value: 'original', labelEn: 'Original', labelJa: 'オリジナル' },
      { value: 'clean', labelEn: 'Custom Paint', labelJa: 'カスタム塗装' },
    ],
  },
  PAINT_FINISH_ACTION,
  PAINT_LIVERY_ACTION,
];

const CC0_SCALE_ACTION: AssetActionControl = {
  id: 'scale_mode',
  labelEn: 'Scale',
  labelJa: 'サイズ',
  defaultValue: 'tomica',
  options: [
    { value: 'tomica', labelEn: 'Tomica 2.35m', labelJa: 'トミカ標準' },
    { value: 'native', labelEn: 'Native GLB', labelJa: '原寸GLB' },
  ],
};

const KENNEY_KIT_SCALE_ACTION: AssetActionControl = {
  id: 'scale_mode',
  labelEn: 'Scale',
  labelJa: 'サイズ',
  defaultValue: 'native',
  options: [
    { value: 'native', labelEn: 'Native GLB', labelJa: '原寸GLB' },
    { value: 'tomica', labelEn: 'Fit 2.35m', labelJa: '2.35m統一' },
  ],
};

const CC0_VEHICLE_ASSETS: readonly CatalogAssetDef[] = CC0_VEHICLE_PACKS.map((pack) => {
  const isScitizia = pack.id.startsWith('cc0_scitizia_');
  const isKenney = pack.id.startsWith('cc0_kenney_');
  return {
    id: pack.id,
    category: 'cc0_vehicles',
    source: 'imported',
    artist: isScitizia ? 'Kayque Rotondo' : 'Kenney',
    license: 'CC0-1.0',
    nameEn: pack.nameEn,
    nameJa: pack.nameJa,
    subtitle: pack.subtitle,
    sourceFile: pack.sourceFile,
    variants: pack.variants.map((v) => ({
      id: v.id,
      label: v.label,
      swatch: '#38bdf8',
    })),
    actions: isScitizia
      ? [...SCITIZIA_CLEAN_PAINT_ACTIONS, CC0_SCALE_ACTION]
      : isKenney
        ? [...KENNEY_VEHICLE_PAINT_ACTIONS, CC0_SCALE_ACTION]
        : [CC0_SCALE_ACTION],
    defaultCameraAngles: { azimuthDeg: 40, elevationDeg: 18, distanceMult: 1.12 },
    mount: (variantId) => {
      const variant = pack.variants.find((v) => v.id === variantId) ?? pack.variants[0];
      if (isScitizia) {
        return mountCc0VehicleGlb(variant.url, {
          defaultScaleMode: 'tomica',
          enableCleanPaint: true,
          paintStrategy: 'scitizia',
          defaultPaintMode: 'clean',
        });
      }
      if (isKenney) {
        return mountCc0VehicleGlb(variant.url, {
          defaultScaleMode: 'tomica',
          enableCleanPaint: true,
          paintStrategy: 'kenney_palette',
          defaultPaintMode: 'original',
        });
      }
      return mountCc0VehicleGlb(variant.url, {
        defaultScaleMode: 'tomica',
      });
    },
  };
});

// =============================================================================
// CURATED CC0 AIRCRAFT (Kenney Space Kit 8 + Zuujis 24 = 32 GLB models)
// =============================================================================

const CC0_AIRCRAFT_ASSETS: readonly CatalogAssetDef[] = CC0_AIRCRAFT_PACKS.map((pack) => ({
  id: pack.id,
  category: 'cc0_aircraft',
  source: 'imported',
  artist: pack.artist,
  license: pack.license,
  nameEn: pack.nameEn,
  nameJa: pack.nameJa,
  subtitle: pack.subtitle,
  sourceFile: pack.sourceFile,
  variants: pack.variants.map((v) => ({
    id: v.id,
    label: v.label,
    swatch: pack.prefix === 'kenney_space' ? '#0ea5e9' : '#6366f1',
  })),
  actions: [...KENNEY_VEHICLE_PAINT_ACTIONS, CC0_SCALE_ACTION],
  defaultCameraAngles: { azimuthDeg: 36, elevationDeg: 18, distanceMult: 1.15 },
  mount: (variantId) => {
    const variant = pack.variants.find((v) => v.id === variantId) ?? pack.variants[0];
    return mountCc0VehicleGlb(variant.url, {
      defaultScaleMode: 'tomica',
      targetSpanMeters: 2.75,
      yawOffset: variant.yawOffset ?? 0,
      centerVertically: true,
      hideNodeNames: variant.hideGearInFlight ? ['gear'] : undefined,
      enableCleanPaint: true,
      paintStrategy: pack.prefix,
      defaultPaintMode: 'original',
    });
  },
}));

// =============================================================================
// CURATED KENNEY 3D CC0 KITS (10 packs / 191 GLB models)
// =============================================================================

const KENNEY_KIT_ASSETS: readonly CatalogAssetDef[] = KENNEY_KIT_PACKS.map((pack) => ({
  id: pack.id,
  category: 'kenney_kits',
  source: 'imported',
  artist: 'Kenney',
  license: 'CC0-1.0',
  nameEn: pack.nameEn,
  nameJa: pack.nameJa,
  subtitle: pack.subtitle,
  sourceFile: pack.sourceFile,
  variants: pack.variants.map((v) => ({
    id: v.id,
    label: v.label,
    swatch: '#22c55e',
  })),
  actions: [KENNEY_KIT_SCALE_ACTION],
  defaultCameraAngles: { azimuthDeg: 38, elevationDeg: 22, distanceMult: 1.2 },
  mount: (variantId) => {
    const variant = pack.variants.find((v) => v.id === variantId) ?? pack.variants[0];
    return mountCc0VehicleGlb(variant.url, { defaultScaleMode: 'native' });
  },
}));

// =============================================================================
// OTHER CC0 ARTISTS (KayKit, Quaternius, Vuena, Kayque Rotondo)
// =============================================================================

const OTHER_ARTIST_ASSETS: readonly CatalogAssetDef[] = OTHER_ARTIST_PACKS.map((pack) => ({
  id: pack.id,
  category: pack.category,
  source: 'imported',
  artist: pack.artist,
  license: pack.license,
  nameEn: pack.nameEn,
  nameJa: pack.nameJa,
  subtitle: pack.subtitle,
  sourceFile: pack.sourceFile,
  variants: pack.variants.map((v) => ({
    id: v.id,
    label: v.label,
    swatch:
      pack.category === 'kaykit'
        ? '#f59e0b'
        : pack.category === 'quaternius'
          ? '#a855f7'
          : pack.category === 'vuena'
            ? '#ec4899'
            : '#14b8a6',
  })),
  actions: [pack.defaultScaleMode === 'tomica' ? CC0_SCALE_ACTION : KENNEY_KIT_SCALE_ACTION],
  defaultCameraAngles: { azimuthDeg: 38, elevationDeg: 20, distanceMult: 1.18 },
  mount: (variantId) => {
    const variant = pack.variants.find((v) => v.id === variantId) ?? pack.variants[0];
    return mountCc0VehicleGlb(variant.url, { defaultScaleMode: pack.defaultScaleMode });
  },
}));

// =============================================================================
// UNIFIED CATALOG EXPORT
// =============================================================================

function tagCustomAssets(list: readonly CustomAssetDef[]): CatalogAssetDef[] {
  return list.map((asset) => ({
    ...asset,
    source: 'custom' as const,
    artist: 'Levi-Sensei',
  }));
}

export const ASSET_CATALOG: readonly CatalogAssetDef[] = [
  ...tagCustomAssets(RAILWAY_ASSETS),
  ...tagCustomAssets(TOWN_PROP_ASSETS),
  ...tagCustomAssets(TOWN_BUILDING_ASSETS),
  ...tagCustomAssets(CULINARY_ASSETS),
  ...tagCustomAssets(SPORTS_ASSETS),
  ...CC0_VEHICLE_ASSETS,
  ...CC0_AIRCRAFT_ASSETS,
  ...KENNEY_KIT_ASSETS,
  ...OTHER_ARTIST_ASSETS,
];

export function findCatalogAsset(assetId?: string | null): CatalogAssetDef {
  if (assetId) {
    const found = ASSET_CATALOG.find((a) => a.id === assetId);
    if (found) return found;
  }
  return ASSET_CATALOG[0];
}
