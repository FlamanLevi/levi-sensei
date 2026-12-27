/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Manifest of downloaded CC0-1.0 low-poly 3D aircraft GLBs.
 * Sources:
 *  - Kenney Space Kit (kenney.nl, CC0-1.0): 8 starfighters & speeders
 *  - Zuujis Free Game Assets Aircraft (github.com/zuujis-cc0/free-game-assets-aircraft, CC0-1.0):
 *    24 airliners, business jets, classic props & supersonic jets
 */

export interface Cc0AircraftVariant {
  id: string;
  label: string;
  labelJa: string;
  url: string;
  icon: string;
  rarity: 'rare' | 'super_rare' | 'ultra_rare';
  yawOffset?: number;
  hideGearInFlight?: boolean;
}

export interface Cc0AircraftPack {
  id: string;
  machineId: string;
  prefix: 'kenney_space' | 'zuujis';
  artist: string;
  nameEn: string;
  nameJa: string;
  subtitle: string;
  sourceFile: string;
  license: 'CC0-1.0';
  variants: Cc0AircraftVariant[];
}

export const CC0_AIRCRAFT_PACKS: readonly Cc0AircraftPack[] = [
  {
    id: 'cc0_kenney_space',
    machineId: 'vip_sky_kenney',
    prefix: 'kenney_space',
    artist: 'Kenney',
    nameEn: 'Kenney Starfighters (8)',
    nameJa: 'Kenney スペース機 (8種)',
    subtitle: 'CC0 stylized low-poly racers, speeders & cruisers from Kenney Space Kit',
    sourceFile: 'public/models/cc0_aircraft/kenney_space/',
    license: 'CC0-1.0',
    variants: [
      {
        id: 'craft_racer',
        label: 'Sky Racer',
        labelJa: 'スカイレーサー',
        url: '/models/cc0_aircraft/kenney_space/craft_racer.glb',
        icon: '🏎️',
        rarity: 'super_rare',
      },
      {
        id: 'craft_speederA',
        label: 'Speeder Alpha',
        labelJa: 'スピーダーα',
        url: '/models/cc0_aircraft/kenney_space/craft_speederA.glb',
        icon: '🚀',
        rarity: 'rare',
      },
      {
        id: 'craft_speederB',
        label: 'Speeder Beta',
        labelJa: 'スピーダーβ',
        url: '/models/cc0_aircraft/kenney_space/craft_speederB.glb',
        icon: '🚀',
        rarity: 'rare',
      },
      {
        id: 'craft_speederC',
        label: 'Speeder Gamma',
        labelJa: 'スピーダーγ',
        url: '/models/cc0_aircraft/kenney_space/craft_speederC.glb',
        icon: '🛸',
        rarity: 'super_rare',
      },
      {
        id: 'craft_speederD',
        label: 'Speeder Delta',
        labelJa: 'スピーダーδ',
        url: '/models/cc0_aircraft/kenney_space/craft_speederD.glb',
        icon: '🛸',
        rarity: 'ultra_rare',
      },
      {
        id: 'craft_cargoA',
        label: 'Cargo Cruiser',
        labelJa: 'カーゴクルーザー',
        url: '/models/cc0_aircraft/kenney_space/craft_cargoA.glb',
        icon: '🛰️',
        rarity: 'rare',
      },
      {
        id: 'craft_cargoB',
        label: 'Heavy Lifter',
        labelJa: 'ヘビーリフター',
        url: '/models/cc0_aircraft/kenney_space/craft_cargoB.glb',
        icon: '🛰️',
        rarity: 'super_rare',
      },
      {
        id: 'craft_miner',
        label: 'Sky Explorer',
        labelJa: 'スカイエクスプローラー',
        url: '/models/cc0_aircraft/kenney_space/craft_miner.glb',
        icon: '🌌',
        rarity: 'ultra_rare',
      },
    ],
  },
  {
    id: 'cc0_zuujis_civilian',
    machineId: 'vip_sky_civilian',
    prefix: 'zuujis',
    artist: 'Zuujis',
    nameEn: 'Airliners & Classics (10)',
    nameJa: '旅客機＆クラシックス (10種)',
    subtitle: 'CC0 low-poly airliners, business jets, props & iconic supersonic classics',
    sourceFile: 'public/models/cc0_aircraft/zuujis/',
    license: 'CC0-1.0',
    variants: [
      {
        id: 'c208b',
        label: 'Cessna 208B',
        labelJa: 'セスナ 208B',
        url: '/models/cc0_aircraft/zuujis/c208b.glb',
        icon: '🛩️',
        rarity: 'rare',
        hideGearInFlight: true,
      },
      {
        id: 'spitfire',
        label: 'Classic Spitfire',
        labelJa: 'スピットファイア',
        url: '/models/cc0_aircraft/zuujis/spitfire.glb',
        icon: '🛩️',
        rarity: 'super_rare',
        hideGearInFlight: true,
      },
      {
        id: 'lj45',
        label: 'Learjet 45',
        labelJa: 'リアジェット 45',
        url: '/models/cc0_aircraft/zuujis/lj45.glb',
        icon: '✈️',
        rarity: 'rare',
        hideGearInFlight: true,
      },
      {
        id: 'g650',
        label: 'Gulfstream G650',
        labelJa: 'ガルフストリーム G650',
        url: '/models/cc0_aircraft/zuujis/g650.glb',
        icon: '✈️',
        rarity: 'super_rare',
        hideGearInFlight: true,
      },
      {
        id: 'a320',
        label: 'Airbus A320',
        labelJa: 'エアバス A320',
        url: '/models/cc0_aircraft/zuujis/a320.glb',
        icon: '🛫',
        rarity: 'rare',
        hideGearInFlight: true,
      },
      {
        id: 'b738',
        label: 'Boeing 737',
        labelJa: 'ボーイング 737',
        url: '/models/cc0_aircraft/zuujis/b738.glb',
        icon: '🛫',
        rarity: 'rare',
        hideGearInFlight: true,
      },
      {
        id: 'b744',
        label: 'Boeing 747 Jumbo',
        labelJa: 'ジャンボ 747',
        url: '/models/cc0_aircraft/zuujis/b744.glb',
        icon: '👑',
        rarity: 'ultra_rare',
        hideGearInFlight: true,
      },
      {
        id: 'concorde',
        label: 'Concorde Supersonic',
        labelJa: 'コンコルド',
        url: '/models/cc0_aircraft/zuujis/concorde.glb',
        icon: '⚡',
        rarity: 'ultra_rare',
        hideGearInFlight: true,
      },
      {
        id: 't38',
        label: 'T-38 Talon',
        labelJa: 'T-38 タロン',
        url: '/models/cc0_aircraft/zuujis/t38.glb',
        icon: '✈️',
        rarity: 'super_rare',
        hideGearInFlight: true,
      },
      {
        id: 'f86',
        label: 'F-86 Sabre',
        labelJa: 'F-86 セイバー',
        url: '/models/cc0_aircraft/zuujis/f86.glb',
        icon: '✨',
        rarity: 'super_rare',
        hideGearInFlight: true,
      },
    ],
  },
  {
    id: 'cc0_zuujis_jets',
    machineId: 'vip_sky_jets',
    prefix: 'zuujis',
    artist: 'Zuujis',
    nameEn: 'Supersonic Jets (14)',
    nameJa: '超音速ジェット (14種)',
    subtitle: 'CC0 low-poly swept-wing & delta jets for Sky Rally 3D',
    sourceFile: 'public/models/cc0_aircraft/zuujis/',
    license: 'CC0-1.0',
    variants: [
      {
        id: 'f14',
        label: 'F-14 Tomcat',
        labelJa: 'F-14 トムキャット',
        url: '/models/cc0_aircraft/zuujis/f14.glb',
        icon: '🛩️',
        rarity: 'super_rare',
        hideGearInFlight: true,
      },
      {
        id: 'f15',
        label: 'F-15 Eagle',
        labelJa: 'F-15 イーグル',
        url: '/models/cc0_aircraft/zuujis/f15.glb',
        icon: '🦅',
        rarity: 'super_rare',
        hideGearInFlight: true,
      },
      {
        id: 'f16',
        label: 'F-16 Falcon',
        labelJa: 'F-16 ファルコン',
        url: '/models/cc0_aircraft/zuujis/f16.glb',
        icon: '🛩️',
        rarity: 'rare',
        hideGearInFlight: true,
      },
      {
        id: 'fa18',
        label: 'F/A-18 Hornet',
        labelJa: 'F/A-18 ホーネット',
        url: '/models/cc0_aircraft/zuujis/fa18.glb',
        icon: '🐝',
        rarity: 'super_rare',
        hideGearInFlight: true,
      },
      {
        id: 'f22',
        label: 'F-22 Raptor',
        labelJa: 'F-22 ラプター',
        url: '/models/cc0_aircraft/zuujis/f22.glb',
        icon: '⚡',
        rarity: 'ultra_rare',
        hideGearInFlight: true,
      },
      {
        id: 'f35',
        label: 'F-35 Lightning II',
        labelJa: 'F-35 ライトニング',
        url: '/models/cc0_aircraft/zuujis/f35.glb',
        icon: '⚡',
        rarity: 'ultra_rare',
        hideGearInFlight: true,
      },
      {
        id: 'f4',
        label: 'F-4 Phantom',
        labelJa: 'F-4 ファントム',
        url: '/models/cc0_aircraft/zuujis/f4.glb',
        icon: '🛩️',
        rarity: 'rare',
        hideGearInFlight: true,
      },
      {
        id: 'gripen',
        label: 'Saab Gripen',
        labelJa: 'グリペン',
        url: '/models/cc0_aircraft/zuujis/gripen.glb',
        icon: '🛩️',
        rarity: 'rare',
        hideGearInFlight: true,
      },
      {
        id: 'rafale',
        label: 'Dassault Rafale',
        labelJa: 'ラファール',
        url: '/models/cc0_aircraft/zuujis/rafale.glb',
        icon: '🇫🇷',
        rarity: 'super_rare',
        hideGearInFlight: true,
      },
      {
        id: 'typhoon',
        label: 'Eurofighter Typhoon',
        labelJa: 'タイフーン',
        url: '/models/cc0_aircraft/zuujis/typhoon.glb',
        icon: '🌪️',
        rarity: 'super_rare',
        hideGearInFlight: true,
      },
      {
        id: 'su27',
        label: 'Su-27 Flanker',
        labelJa: 'Su-27 フランカー',
        url: '/models/cc0_aircraft/zuujis/su27.glb',
        icon: '🚀',
        rarity: 'super_rare',
        hideGearInFlight: true,
      },
      {
        id: 'mig29',
        label: 'MiG-29 Fulcrum',
        labelJa: 'MiG-29 ファルクラム',
        url: '/models/cc0_aircraft/zuujis/mig29.glb',
        icon: '🛩️',
        rarity: 'rare',
        hideGearInFlight: true,
      },
      {
        id: 'mig15',
        label: 'MiG-15 Retro',
        labelJa: 'MiG-15 レトロ',
        url: '/models/cc0_aircraft/zuujis/mig15.glb',
        icon: '✨',
        rarity: 'rare',
        hideGearInFlight: true,
      },
      {
        id: 'a10',
        label: 'A-10 Thunderbolt',
        labelJa: 'A-10 サンダーボルト',
        url: '/models/cc0_aircraft/zuujis/a10.glb',
        icon: '🛡️',
        rarity: 'ultra_rare',
        hideGearInFlight: true,
      },
    ],
  },
];

export interface FlattenedCc0Aircraft {
  pack: Cc0AircraftPack;
  variant: Cc0AircraftVariant;
  payload: string;
  url: string;
  paintStrategy: 'kenney_space' | 'zuujis';
}

export const ALL_CC0_AIRCRAFT: readonly FlattenedCc0Aircraft[] = CC0_AIRCRAFT_PACKS.flatMap(
  (pack) =>
    pack.variants.map((variant) => ({
      pack,
      variant,
      payload: `${pack.prefix}:${variant.id}`,
      url: variant.url,
      paintStrategy: pack.prefix,
    }))
);

const AIRCRAFT_SPEC_BY_PAYLOAD = new Map<string, FlattenedCc0Aircraft>(
  ALL_CC0_AIRCRAFT.map((entry) => [entry.payload, entry])
);

export function resolveExternalAircraftSpec(aircraftId?: string | null): FlattenedCc0Aircraft | null {
  if (!aircraftId) return null;
  return AIRCRAFT_SPEC_BY_PAYLOAD.get(aircraftId) ?? null;
}
