import React from 'react';

export type ActiveTier = 'TIER_1' | 'TIER_2' | 'TIER_3';

export type Tier1Model =
  | 'HOUSE'
  | 'EMPTY_LOT'
  | 'APARTMENT'
  | 'BUS_STOP'
  | 'POST_OFFICE'
  | 'CONVENIENCE_STORE'
  | 'POLICE_BOX'
  | 'BOOKSTORE'
  | 'FLOWER_SHOP'
  | 'RESTAURANT';

export type Tier2Model =
  | 'SCHOOL'
  | 'JUNIOR_HIGH_SCHOOL'
  | 'DEPARTMENT_STORE'
  | 'SWIMMING_POOL'
  | 'FIRE_STATION'
  | 'POLICE_STATION'
  | 'HOSPITAL'
  | 'CITY_HALL'
  | 'STATION'
  | 'LIBRARY'
  | 'SUPERMARKET'
  | 'GYM'
  | 'MUSEUM'
  | 'TEMPLE'
  | 'SHRINE'
  | 'PARK'
  | 'GARDEN';

export type Tier3Model =
  | 'STADIUM'
  | 'ZOO'
  | 'AQUARIUM'
  | 'CASTLE'
  | 'AMUSEMENT_PARK';

export type ActiveModel = Tier1Model | Tier2Model | Tier3Model;

export interface BuildingDef {
  id: ActiveModel;
  code: string;
  nameEn: string;
  nameJa: string;
  rubyName: React.ReactNode;
  audioPath: string;
  illustWebp: string;
  illustPng: string;
  grade?: 5 | 6;
  features: string[];
}

// =================================================================
// TIER 1 CATALOG (6m × 6m × 6m Neighborhood Facilities)
// =================================================================
export const TIER1_CATALOG: Record<Tier1Model, BuildingDef> = {
  HOUSE: {
    id: 'HOUSE',
    code: 'hwg5_u19_00',
    nameEn: 'House',
    nameJa: '家',
    rubyName: <ruby>家<rt>いえ</rt></ruby>,
    audioPath: '/media/sound/sound_suite/hwg/word_0641/hwg_word_0641_house_jenny.mp3',
    illustWebp: '/cards/illustration/hwg5_u19_00_house_illust.webp',
    illustPng: '/cards/illustration/hwg5_u19_00_house_illust.png',
    features: [
      '2-story Japanese suburban home with 4.45m eaves and 5.98m gable peak',
      'Cantilevered 2nd floor balcony (2.6m) with safety glass railing',
      'Natural flagstone walkway, wooden door stoop, and entrance porch',
      'Backyard perimeter fence and twin conical pine trees'
    ]
  },
  EMPTY_LOT: {
    id: 'EMPTY_LOT',
    code: 'hwg5_u19_99',
    nameEn: 'Empty Lot / Pocket Park',
    nameJa: '空き地・広場',
    rubyName: (<><ruby>空<rt>あ</rt></ruby>き<ruby>地<rt>ち</rt></ruby>・<ruby>広<rt>ひろ</rt></ruby>ば</>),
    audioPath: '',
    illustWebp: '',
    illustPng: '',
    features: [
      'Lush green lawn with concrete perimeter curbs and low wooden rail fence',
      'Flowering Sakura cherry blossom tree with multi-tiered pink canopy',
      'Curved stepping stone garden pathway leading to a classic park bench',
      'Japanese neighborhood park drinking fountain and hydrangea bushes'
    ]
  },
  APARTMENT: {
    id: 'APARTMENT',
    code: 't0_apartment',
    nameEn: 'Apartment Block',
    nameJa: 'アパート (低層マンション)',
    rubyName: <ruby>集合住宅<rt>アパート</rt></ruby>,
    audioPath: '',
    illustWebp: '',
    illustPng: '',
    grade: 5,
    features: [
      '6m × 12m (1U × 2U) 2-story Japanese residential apartment block',
      'Exterior steel staircase & 2nd floor access walkway',
      '6 numbered private apartment units with door lights & mail slots',
      'Private rear balconies with individual air conditioner compressor units',
      'Ground-level covered bicycle parking shelter & resident garbage station'
    ]
  },
  BUS_STOP: {
    id: 'BUS_STOP',
    code: 'hwg5_u19_13',
    nameEn: 'Bus Stop',
    nameJa: 'バス停',
    rubyName: <ruby>バス<rt>ばす</rt>停<rt>てい</rt></ruby>,
    audioPath: '/media/sound/sound_suite/hwg/word_0036/hwg_word_0036_bus_stop_jenny.mp3',
    illustWebp: '/cards/illustration/hwg5_u19_13_bus_stop_illust.webp',
    illustPng: '/cards/illustration/hwg5_u19_13_bus_stop_illust.png',
    features: [
      '2.1m waiting shelter with slanted corrugated roof & 4 cyan scoop chairs',
      'Authentic COLD & HOT Japanese vending machine with illuminated display',
      'Dual-hole dome recycling bin (ペットボトル & あきカン)',
      '1.95m yellow circular signpost with timetable on clear transit pad'
    ]
  },
  POST_OFFICE: {
    id: 'POST_OFFICE',
    code: 'hwg5_u19_05',
    nameEn: 'Post Office',
    nameJa: '郵便局',
    rubyName: <ruby>郵便局<rt>ゆうびんきょく</rt></ruby>,
    audioPath: '/media/sound/sound_suite/hwg/word_0650/hwg_word_0650_post_office_jenny.mp3',
    illustWebp: '/cards/illustration/hwg5_u19_05_post_office_illust.webp',
    illustPng: '/cards/illustration/hwg5_u19_05_post_office_illust.png',
    features: [
      'Prominent "POST OFFICE" fascia sign with Japan Post (〒) emblem',
      'Authentic twin-slot cast iron red mailbox (手紙・はがき / その他)',
      'Red Honda Super Cub delivery scooter with rear mail cargo box',
      'Double sliding glass entrance doors on paved storefront apron'
    ]
  },
  CONVENIENCE_STORE: {
    id: 'CONVENIENCE_STORE',
    code: 'hwg5_u19_24',
    nameEn: 'Convenience Store',
    nameJa: 'コンビニ',
    rubyName: <span>コンビニ</span>,
    audioPath: '/media/sound/sound_suite/hwg/word_0626/hwg_word_0626_convenience_store_jenny.mp3',
    illustWebp: '/cards/illustration/hwg5_u19_24_convenience_store_illust.webp',
    illustPng: '/cards/illustration/hwg5_u19_24_convenience_store_illust.png',
    features: [
      'Prominent "CONVENIENCE STORE" fascia sign with 3-color bands & "24" crest',
      'Full-height glass shopfront with interior illuminated snack shelves',
      'Outdoor 3-tier metal wire magazine stand (zasshi-kōner)',
      'Stainless steel bicycle parking rack (駐輪場) with commuter bicycle'
    ]
  },
  POLICE_BOX: {
    id: 'POLICE_BOX',
    code: 't0_police_box',
    nameEn: 'Police Box (Koban)',
    nameJa: '交番',
    rubyName: <ruby>交番<rt>こうばん</rt></ruby>,
    audioPath: '',
    illustWebp: '',
    illustPng: '',
    features: [
      'Neighborhood Police Box (交番 Kōban) with glowing red Kōban-tō lantern',
      'Prominent "POLICE BOX / 交番" sign & golden Asahi-shō crest',
      'White police patrol bicycle (shiro-chari) with front wire basket',
      'Community safety glass bulletin board (keijiban) on paved apron'
    ]
  },
  BOOKSTORE: {
    id: 'BOOKSTORE',
    code: 'hwg5_u19_02',
    nameEn: 'Bookstore',
    nameJa: '本屋',
    rubyName: <ruby>本屋<rt>ほんや</rt></ruby>,
    audioPath: '/media/sound/sound_suite/hwg/word_0621/hwg_word_0621_bookstore_jenny.mp3',
    illustWebp: '/cards/illustration/hwg5_u19_02_bookstore_illust.webp',
    illustPng: '/cards/illustration/hwg5_u19_02_bookstore_illust.png',
    features: [
      'Forest green scalloped fabric awning & prominent "BOOKSTORE" sign',
      'Display window showing colorful manga and novel book spines',
      'Outdoor 4-leg wooden wagon sale cart with discounted paperback stacks',
      'Unobstructed sidewalk with dedicated storefront terrace apron'
    ]
  },
  FLOWER_SHOP: {
    id: 'FLOWER_SHOP',
    code: 'hwg5_u19_11',
    nameEn: 'Flower Shop',
    nameJa: '花屋',
    rubyName: <ruby>花屋<rt>はなや</rt></ruby>,
    audioPath: '/media/sound/sound_suite/hwg/word_0637/hwg_word_0637_flower_shop_jenny.mp3',
    illustWebp: '/cards/illustration/hwg5_u19_11_flower_shop_illust.webp',
    illustPng: '/cards/illustration/hwg5_u19_11_flower_shop_illust.png',
    features: [
      'Blossom pink striped awning & prominent "FLOWER SHOP" sign',
      '3-tier stepped wooden sidewalk plant stand with potted tulips',
      'Galvanized zinc floor bucket displaying fresh cut sunflowers',
      'Stucco rose-cream facade with clear sidewalk corridor'
    ]
  },
  RESTAURANT: {
    id: 'RESTAURANT',
    code: 'hwg5_u19_10',
    nameEn: 'Restaurant',
    nameJa: 'レストラン',
    rubyName: <span>レストラン</span>,
    audioPath: '/media/sound/sound_suite/hwg/word_0652/hwg_word_0652_restaurant_jenny.mp3',
    illustWebp: '/cards/illustration/hwg5_u19_10_restaurant_illust.webp',
    illustPng: '/cards/illustration/hwg5_u19_10_restaurant_illust.png',
    features: [
      'Terracotta tiled gable roof & prominent "RESTAURANT" bistro crest',
      'Outdoor glass food sample vitrine (spaghetti & curry rice display)',
      'Handwritten blackboard A-frame easel menu ("TODAY\'S LUNCH")',
      'Paved entrance terrace with unobstructed pedestrian sidewalk'
    ]
  }
};

// =================================================================
// TIER 2 CATALOG (12m × 12m × 12m Civic & Cultural Facilities)
// =================================================================
export const TIER2_CATALOG: Record<Tier2Model, BuildingDef> = {
  SCHOOL: {
    id: 'SCHOOL',
    code: 'hwg5_u19_01',
    nameEn: 'School',
    nameJa: '学校',
    rubyName: <ruby>学校<rt>がっこう</rt></ruby>,
    audioPath: '/media/sound/sound_suite/hwg/word_0281/hwg_word_0281_school_jenny.mp3',
    illustWebp: '/cards/illustration/hwg5_u19_01_school_illust.webp',
    illustPng: '/cards/illustration/hwg5_u19_01_school_illust.png',
    features: [
      '3-story Japanese elementary school (11.2m) with classroom ribbon windows',
      'Central clock tower with operational school chime dial & rooftop perimeter railing',
      'Ground floor entrance canopy & shoe-locker hall (昇降口 shōkōguchi)',
      'Dual granite school gateposts (校門) with official school plaque and flagpole'
    ]
  },
  JUNIOR_HIGH_SCHOOL: {
    id: 'JUNIOR_HIGH_SCHOOL',
    code: 'hwg6_u09_20',
    nameEn: 'Junior High School',
    nameJa: '中学校',
    rubyName: <ruby>中学校<rt>ちゅうがっこう</rt></ruby>,
    audioPath: '/media/sound/sound_suite/hwg/word_0172/hwg_word_0172_junior_high_school_jenny.mp3',
    illustWebp: '/cards/illustration/hwg6_u09_20_junior_high_school_illust.png',
    illustPng: '/cards/illustration/hwg6_u09_20_junior_high_school_illust.png',
    grade: 6,
    features: [
      '3-story modern Japanese middle school (9.6m) with ribbon windows',
      'Central clock tower showing 8:30 morning homeroom time',
      'Granite front gateposts with official plaque: 緑町中学校 (Junior High School)',
      'Front courtyard with covered bicycle parking racks & sports club banner'
    ]
  },
  DEPARTMENT_STORE: {
    id: 'DEPARTMENT_STORE',
    code: 'hwg6_u09_21',
    nameEn: 'Department Store',
    nameJa: 'デパート (百貨店)',
    rubyName: <ruby>百貨店<rt>デパート</rt></ruby>,
    audioPath: '/media/sound/sound_suite/hwg/word_0629/hwg_word_0629_department_store_jenny.mp3',
    illustWebp: '/cards/illustration/hwg6_u09_21_department_store_illust.png',
    illustPng: '/cards/illustration/hwg6_u09_21_department_store_illust.png',
    grade: 6,
    features: [
      '4-story commercial department store tower with peach-cream facade and gold cornices',
      'Grand glass automatic entrance canopy with polished brass pillars & red carpet',
      'Show windows with fashion mannequins and festive red awnings',
      'Rooftop billboard and iconic floating advertising helium balloon (アドバルーン)'
    ]
  },
  SWIMMING_POOL: {
    id: 'SWIMMING_POOL',
    code: 'hwg6_u09_22',
    nameEn: 'Swimming Pool',
    nameJa: 'プール',
    rubyName: <ruby>水泳場<rt>プール</rt></ruby>,
    audioPath: '/media/sound/sound_suite/hwg/word_0336/hwg_word_0336_swimming_pool_jenny.mp3',
    illustWebp: '/cards/illustration/hwg6_u09_22_swimming_pool_illust.png',
    illustPng: '/cards/illustration/hwg6_u09_22_swimming_pool_illust.png',
    grade: 6,
    features: [
      '25m sunken ceramic tile pool basin with shimmering aqua water',
      '5 swimming lanes with colored floating buoy divider lines',
      '5 numbered starting blocks at deep end',
      'Elevated lifeguard chair with sun umbrella and overhead pennant turn flags',
      'Poolside shower arch, rescue ring, and perimeter safety fence'
    ]
  },
  FIRE_STATION: {
    id: 'FIRE_STATION',
    code: 'hwg5_u19_06',
    nameEn: 'Fire Station',
    nameJa: '消防署',
    rubyName: <ruby>消防署<rt>しょうぼうしょ</rt></ruby>,
    audioPath: '/media/sound/sound_suite/hwg/word_0634/hwg_word_0634_fire_station_jenny.mp3',
    illustWebp: '/cards/illustration/hwg5_u19_06_fire_station_illust.webp',
    illustPng: '/cards/illustration/hwg5_u19_06_fire_station_illust.png',
    features: [
      'Dual-bay emergency vehicle garage with hazard trim and red warning beacon',
      '11.6m hose-drying and lookout tower with 4-directional emergency siren horns',
      'Detailed Japanese Fire Engine (消防車) with ladder, hose reels, and roof flashers',
      'Paved deployment apron with completely clear pedestrian corridor'
    ]
  },
  POLICE_STATION: {
    id: 'POLICE_STATION',
    code: 'hwg5_u19_07',
    nameEn: 'Police Station',
    nameJa: '警察署',
    rubyName: <ruby>警察署<rt>けいさつしょ</rt></ruby>,
    audioPath: '/media/sound/sound_suite/hwg/word_0648/hwg_word_0648_police_station_jenny.mp3',
    illustWebp: '/cards/illustration/hwg5_u19_07_police_station_illust.webp',
    illustPng: '/cards/illustration/hwg5_u19_07_police_station_illust.png',
    features: [
      '3-story Municipal Police Headquarters (警察署) with golden Asahi-shō emblem',
      '11.8m rooftop radio communications mast with microwave relay dishes',
      'Black-and-white Japanese Police Patrol Car (パトカー) with boomerang roof lightbar',
      'White Police Motorcycle (白バイ Shirobai) & covered deployment bay'
    ]
  },
  HOSPITAL: {
    id: 'HOSPITAL',
    code: 'hwg5_u19_08',
    nameEn: 'Hospital',
    nameJa: '病院',
    rubyName: <ruby>病院<rt>びょういん</rt></ruby>,
    audioPath: '/media/sound/sound_suite/hwg/word_0640/hwg_word_0640_hospital_jenny.mp3',
    illustWebp: '/cards/illustration/hwg5_u19_08_hospital_illust.webp',
    illustPng: '/cards/illustration/hwg5_u19_08_hospital_illust.png',
    features: [
      '3-story clean healthcare facility (8.6m) with rooftop elevator penthouse (10.5m)',
      'Illuminated red cross insignia on rooftop and main entrance canopy',
      'Detailed Japanese Ambulance (救急車) with roof beacons and rear chevron stripes',
      'Emergency drop-off bay (救急車専用) with smooth sidewalk ramp'
    ]
  },
  CITY_HALL: {
    id: 'CITY_HALL',
    code: 'hwg5_u19_09',
    nameEn: 'City Hall',
    nameJa: '市役所',
    rubyName: <ruby>市役所<rt>しやくしょ</rt></ruby>,
    audioPath: '/media/sound/sound_suite/hwg/word_0056/hwg_word_0056_city_hall_jenny.mp3',
    illustWebp: '/cards/illustration/hwg5_u19_09_city_hall_illust.webp',
    illustPng: '/cards/illustration/hwg5_u19_09_city_hall_illust.png',
    features: [
      'Grand 3-story civic administrative building (8.2m) with polished granite facade',
      '11.8m central clock tower crowned with weathered green copper patina dome',
      'Classical portico with 4 stone columns, grand entrance stairs, and golden city seal',
      'Twin civic flagpoles and civic notice board on forecourt plaza'
    ]
  },
  STATION: {
    id: 'STATION',
    code: 'hwg5_u19_03',
    nameEn: 'Station',
    nameJa: '駅',
    rubyName: <ruby>駅<rt>えき</rt></ruby>,
    audioPath: '/media/sound/sound_suite/hwg/word_0656/hwg_word_0656_station_jenny.mp3',
    illustWebp: '/cards/illustration/hwg5_u19_03_station_illust.webp',
    illustPng: '/cards/illustration/hwg5_u19_03_station_illust.png',
    features: [
      'Elevated commuter train station (6.0m viaduct deck) with tracks and platform shelter',
      'Electric commuter train cab (電車) with illuminated headlights and line color stripe',
      'Ground floor concourse with IC card automatic ticket gates (改札口 kaisatsuguchi)',
      'Digital departure board and station entrance clock sign'
    ]
  },
  LIBRARY: {
    id: 'LIBRARY',
    code: 'hwg5_u19_04',
    nameEn: 'Library',
    nameJa: '図書館',
    rubyName: <ruby>図書館<rt>としょかん</rt></ruby>,
    audioPath: '/media/sound/sound_suite/hwg/word_0590/hwg_word_0590_library_jenny.mp3',
    illustWebp: '/cards/illustration/hwg5_u19_04_library_illust.webp',
    illustPng: '/cards/illustration/hwg5_u19_04_library_illust.png',
    features: [
      '2-story reading atrium with full-height glass curtain wall and natural cedar louvers',
      'Interior 2-level illuminated bookshelves with colorful books visible from outside',
      '24-hour book return drop box (返却ポスト) for after-hours convenience',
      'Outdoor reading garden bench and landscaped stone perimeter garden'
    ]
  },
  SUPERMARKET: {
    id: 'SUPERMARKET',
    code: 'hwg5_u19_12',
    nameEn: 'Supermarket',
    nameJa: 'スーパー',
    rubyName: <span>スーパー</span>,
    audioPath: '/media/sound/sound_suite/hwg/word_0658/hwg_word_0658_supermarket_jenny.mp3',
    illustWebp: '/cards/illustration/hwg5_u19_12_supermarket_illust.webp',
    illustPng: '/cards/illustration/hwg5_u19_12_supermarket_illust.png',
    features: [
      'Commercial grocery facade with vibrant orange/green header and 10.8m billboard tower',
      'Prominent bilingual signage: "SUPERMARKET" headline and "スーパー" subtitle',
      'Outdoor metal shopping cart corral (カート置場) with 4 nested shopping carts',
      'Outdoor wooden fruit and vegetable display crates (apples and citrus)'
    ]
  },
  GYM: {
    id: 'GYM',
    code: 'hwg5_u19_16',
    nameEn: 'Gym',
    nameJa: '体育館',
    rubyName: <ruby>体育館<rt>たいいくかん</rt></ruby>,
    audioPath: '/media/sound/sound_suite/hwg/word_0586/hwg_word_0586_gym_jenny.mp3',
    illustWebp: '/cards/illustration/hwg5_u19_16_gym_illust.webp',
    illustPng: '/cards/illustration/hwg5_u19_16_gym_illust.png',
    features: [
      'Iconic barrel-vault curved arched roof (9.4m) with high sports clerestory windows',
      'Interior polished maple hardwood basketball court with regulation painted court lines',
      'Twin regulation basketball hoops and backboards visible through wide glass foyer',
      'Outdoor stainless-steel multi-spout drinking fountain (水道場 suidōba)'
    ]
  },
  MUSEUM: {
    id: 'MUSEUM',
    code: 'hwg5_u19_19',
    nameEn: 'Museum',
    nameJa: '博物館',
    rubyName: <ruby>博物館<rt>はくぶつかん</rt></ruby>,
    audioPath: '/media/sound/sound_suite/hwg/word_0644/hwg_word_0644_museum_jenny.mp3',
    illustWebp: '/cards/illustration/hwg5_u19_19_museum_illust.webp',
    illustPng: '/cards/illustration/hwg5_u19_19_museum_illust.png',
    features: [
      'Neoclassical limestone museum hall with triangular pediment and classical frieze',
      '4 grand stone columns, wide entrance steps, and twin bronze exhibition doors',
      'Outdoor abstract bronze sculpture on polished black granite pedestal',
      'Official museum directory sign on landscaped stone forecourt'
    ]
  },
  TEMPLE: {
    id: 'TEMPLE',
    code: 'hwg5_u19_20',
    nameEn: 'Temple',
    nameJa: '寺',
    rubyName: <ruby>寺<rt>てら</rt></ruby>,
    audioPath: '/media/sound/sound_suite/hwg/word_0661/hwg_word_0661_temple_jenny.mp3',
    illustWebp: '/cards/illustration/hwg5_u19_20_temple_illust.webp',
    illustPng: '/cards/illustration/hwg5_u19_20_temple_illust.png',
    features: [
      'Buddhist main hall (本堂 Hondō) with traditional flared irimoya tile roof (8.6m)',
      'Polished wooden wrap-around veranda (縁側 engawa) with perimeter timber balustrade',
      'Wooden bell tower (鐘楼 shōrō) housing an authentic cast bronze temple bell (梵鐘)',
      'Forecourt bronze incense burner (常香炉 jōkōro) with rising aromatic incense smoke'
    ]
  },
  SHRINE: {
    id: 'SHRINE',
    code: 'hwg5_u19_21',
    nameEn: 'Shrine',
    nameJa: '神社',
    rubyName: <ruby>神社<rt>じんじゃ</rt></ruby>,
    audioPath: '/media/sound/sound_suite/hwg/word_0653/hwg_word_0653_shrine_jenny.mp3',
    illustWebp: '/cards/illustration/hwg5_u19_21_shrine_illust.webp',
    illustPng: '/cards/illustration/hwg5_u19_21_shrine_illust.png',
    features: [
      'Grand 4.8m vermilion Torii gate (鳥居) with black crossbeam and shrine plaque',
      'Shinto sanctuary (拝殿 Haiden) with green copper roof and crossed chigi finials',
      'Twin stone guardian lion-dogs (狛犬 komainu) flanking the sacred flagstone path',
      'Water purification pavilion (手水舎 temizuya) with stone basin and bamboo ladles'
    ]
  },
  PARK: {
    id: 'PARK',
    code: 'hwg5_u19_14',
    nameEn: 'Park',
    nameJa: '公園',
    rubyName: <ruby>公園<rt>こうえん</rt></ruby>,
    audioPath: '/media/sound/sound_suite/hwg/word_0645/hwg_word_0645_park_jenny.mp3',
    illustWebp: '/cards/illustration/hwg5_u19_14_park_illust.webp',
    illustPng: '/cards/illustration/hwg5_u19_14_park_illust.png',
    features: [
      'Community playground park with bright yellow spiral slide and climbing ladder',
      'A-frame dual swing set with rubber strap seats and safety chains',
      'Circular children\'s sandbox (砂場) with red wooden border coping',
      'Shaded cherry blossom trees (桜 sakura), wooden park benches, and drinking fountain'
    ]
  },
  GARDEN: {
    id: 'GARDEN',
    code: 'hwg5_u19_23',
    nameEn: 'Garden',
    nameJa: '庭園',
    rubyName: <ruby>庭園<rt>ていえん</rt></ruby>,
    audioPath: '/media/sound/sound_suite/hwg/word_0123/hwg_word_0123_garden_jenny.mp3',
    illustWebp: '/cards/illustration/hwg5_u19_23_garden_illust.webp',
    illustPng: '/cards/illustration/hwg5_u19_23_garden_illust.png',
    features: [
      'Traditional Japanese stroll garden (日本庭園) with curved red arched drum bridge (太鼓橋)',
      'Reflective koi pond with natural stone rock borders and swimming golden koi fish',
      '4-tier carved stone pagoda lantern (石灯籠 ishi-dōrō) nestled among pine trees',
      'Bamboo water deer-scarer (鹿威し shishi-odoshi) pouring water into a stone basin'
    ]
  }
};

// =================================================================
// TIER 3 CATALOG (18m × 18m × 18m Landmark Mega-Facilities)
// =================================================================
export const TIER3_CATALOG: Record<Tier3Model, BuildingDef> = {
  STADIUM: {
    id: 'STADIUM',
    code: 'hwg5_u19_15',
    nameEn: 'Stadium',
    nameJa: '競技場',
    rubyName: <ruby>競技場<rt>きょうぎじょう</rt></ruby>,
    audioPath: '/media/sound/sound_suite/hwg/word_0322/hwg_word_0322_stadium_jenny.mp3',
    illustWebp: '/cards/illustration/hwg5_u19_15_stadium_illust.webp',
    illustPng: '/cards/illustration/hwg5_u19_15_stadium_illust.png',
    features: [
      'Open-air athletic arena bowl with regulation green soccer pitch and white field lines',
      '4 high-intensity LED floodlight towers (17.2m tall, strictly <= 18m ceiling)',
      '3-tier blue spectator bleachers wrapping around the pitch and goalposts',
      'Digital LED match scoreboard displaying "RED TEAM 2 - 1 BLUE TEAM"'
    ]
  },
  ZOO: {
    id: 'ZOO',
    code: 'hwg5_u19_17',
    nameEn: 'Zoo',
    nameJa: '動物園',
    rubyName: <ruby>動物園<rt>どうぶつえん</rt></ruby>,
    audioPath: '/media/sound/sound_suite/hwg/word_0663/hwg_word_0663_zoo_jenny.mp3',
    illustWebp: '/cards/illustration/hwg5_u19_17_zoo_illust.webp',
    illustPng: '/cards/illustration/hwg5_u19_17_zoo_illust.png',
    features: [
      'Grand cedar timber safari gateway (5.6m) with "SAFARI ZOO" headline banner',
      'African savannah biome with sprawling umbrella acacia tree and spotted giraffe',
      'Elephant clay sanctuary with mud bathing pool and rock border',
      'Penguin cove with turquoise water pool and trio of ice-rock penguins'
    ]
  },
  AQUARIUM: {
    id: 'AQUARIUM',
    code: 'hwg5_u19_18',
    nameEn: 'Aquarium',
    nameJa: '水族館',
    rubyName: <ruby>水族館<rt>すいぞくかん</rt></ruby>,
    audioPath: '/media/sound/sound_suite/hwg/word_0616/hwg_word_0616_aquarium_jenny.mp3',
    illustWebp: '/cards/illustration/hwg5_u19_18_aquarium_illust.webp',
    illustPng: '/cards/illustration/hwg5_u19_18_aquarium_illust.png',
    features: [
      'Modern oceanic architecture with sweeping deep-blue wave canopy (12.2m)',
      'Giant 2-story acrylic viewing window looking into an illuminated ocean tank',
      'Gliding giant manta ray, swimming dolphin pod, and colorful coral reef floor',
      'Forecourt circular turquoise fountain with leaping bronze dolphin sculpture'
    ]
  },
  CASTLE: {
    id: 'CASTLE',
    code: 'hwg5_u19_22',
    nameEn: 'Castle',
    nameJa: '城',
    rubyName: <ruby>城<rt>しろ</rt></ruby>,
    audioPath: '/media/sound/sound_suite/hwg/word_0624/hwg_word_0624_castle_jenny.mp3',
    illustWebp: '/cards/illustration/hwg5_u19_22_castle_illust.webp',
    illustPng: '/cards/illustration/hwg5_u19_22_castle_illust.png',
    features: [
      'Historic 3-tier feudal keep (天守閣 Tenshukaku) rising to 17.6m (strictly <= 18m)',
      'Sloping granite rampart base (石垣 Ishigaki) with fortified timber gate (大手門)',
      'Reflective water moat (堀) with stone bridge and sculpted black pine trees',
      'Twin golden dragon-carp finials (金鯱 Kinshachi) crowning the top roof ridge'
    ]
  },
  AMUSEMENT_PARK: {
    id: 'AMUSEMENT_PARK',
    code: 'hwg5_u19_25',
    nameEn: 'Amusement Park',
    nameJa: '遊園地',
    rubyName: <ruby>遊園地<rt>ゆうえんち</rt></ruby>,
    audioPath: '/media/sound/sound_suite/hwg/word_0615/hwg_word_0615_amusement_park_jenny.mp3',
    illustWebp: '/cards/illustration/hwg5_u19_25_amusement_park_illust.webp',
    illustPng: '/cards/illustration/hwg5_u19_25_amusement_park_illust.png',
    features: [
      'Giant 11.0m Ferris Wheel (観覧車) reaching 17.5m height with 8 colorful gondolas',
      'Banked red tubular steel roller coaster track with a 3-car coaster train at crest',
      'Fairytale pastel castle entrance gate with conical purple spires and gold stars',
      'Festive forecourt plaza with candy-striped balloon cart and colorful balloons'
    ]
  }
};
