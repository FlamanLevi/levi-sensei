import type { ActiveModel } from '../buildingCatalog';
import type { MayorTownRank } from '../townBlueprint';

export type QuestConstraintKind = 'NEAR_HOME' | 'ANYWHERE' | 'RELIEF_NEAR_HOME';

export interface MayorQuestTemplate {
  id: string;
  targetModel: ActiveModel;
  /** Optional alternative models that also satisfy the request (e.g., PARK or GARDEN for noise relief) */
  acceptedModels?: ActiveModel[];
  constraint: QuestConstraintKind;
  /** Max Chebyshev/Euclidean grid distance from resident's home (for NEAR_HOME / RELIEF_NEAR_HOME) */
  maxGridDist?: number;
  minRank: MayorTownRank;
  grade?: 5 | 6;
  /** Natural elementary-friendly English spoken by the resident */
  promptEn: string;
  /** Natural Japanese hint (plain string; furigana rendered in UI where needed) */
  hintJa: string;
  /** Short badge summary */
  shortGoalEn: string;
  shortGoalJa: string;
  /** Celebration line spoken after the Mayor builds it */
  thanksEn: string;
  thanksJa: string;
}

export const MAYOR_QUEST_CATALOG: MayorQuestTemplate[] = [
  // =========================================================================
  // RANK 1: Starter Hamlet (Tier 1 Neighborhood Shops & Essentials)
  // =========================================================================
  {
    id: 'q_convenience_store',
    targetModel: 'CONVENIENCE_STORE',
    constraint: 'NEAR_HOME',
    maxGridDist: 7,
    minRank: 1,
    promptEn: "Hi, Mayor! I need snacks and juice. Can you build a convenience store near my house?",
    hintJa: '家の近くに「コンビニ (convenience store)」を建ててほしいな！',
    shortGoalEn: 'Build a Convenience Store nearby',
    shortGoalJa: '近くにコンビニを建てよう',
    thanksEn: "Awesome! The new convenience store is so close. Thank you, Mayor!",
    thanksJa: '最高！近くにコンビニができてすごく便利になったよ！',
  },
  {
    id: 'q_restaurant',
    targetModel: 'RESTAURANT',
    constraint: 'NEAR_HOME',
    maxGridDist: 7,
    minRank: 1,
    promptEn: "I'm so hungry! Can you build a restaurant near my house?",
    hintJa: 'おなかペコペコ！家の近くに「レストラン (restaurant)」を建ててくれる？',
    shortGoalEn: 'Build a Restaurant nearby',
    shortGoalJa: '近くにレストランを建てよう',
    thanksEn: "Yum! That restaurant smells delicious. I eat there every weekend!",
    thanksJa: 'おいしそう！毎週末あのレストランに通っちゃうよ！',
  },
  {
    id: 'q_bookstore',
    targetModel: 'BOOKSTORE',
    constraint: 'NEAR_HOME',
    maxGridDist: 7,
    minRank: 1,
    promptEn: "I love reading comic books! Please build a bookstore near my house.",
    hintJa: '本が大好きなんだ！家の近くに「本屋 (bookstore)」を建ててほしいな。',
    shortGoalEn: 'Build a Bookstore nearby',
    shortGoalJa: '近くに本屋を建てよう',
    thanksEn: "Yay! Now I can walk to the bookstore and read every day!",
    thanksJa: 'やったー！毎日歩いて本屋さんに行けるよ！',
  },
  {
    id: 'q_flower_shop',
    targetModel: 'FLOWER_SHOP',
    constraint: 'NEAR_HOME',
    maxGridDist: 8,
    minRank: 1,
    promptEn: "Our street needs more colors! Can we have a flower shop nearby?",
    hintJa: '通りをもっと華やかにしたいな！近くに「花屋 (flower shop)」を作って！',
    shortGoalEn: 'Build a Flower Shop nearby',
    shortGoalJa: '近くに花屋を建てよう',
    thanksEn: "So pretty! The flowers make our whole neighborhood smile!",
    thanksJa: 'きれい！お花のおかげで町全体が明るくなったね！',
  },
  {
    id: 'q_post_office',
    targetModel: 'POST_OFFICE',
    constraint: 'ANYWHERE',
    minRank: 1,
    promptEn: "I want to send a letter to my grandma. Can you build a post office in town?",
    hintJa: 'おばあちゃんに手紙を出したいんだ。町に「郵便局 (post office)」を建てて！',
    shortGoalEn: 'Build a Post Office',
    shortGoalJa: '郵便局を建てよう',
    thanksEn: "Thank you! Now I can mail letters and postcards anytime!",
    thanksJa: 'ありがとう！いつでも手紙やはがきが出せるようになったよ！',
  },
  {
    id: 'q_bus_stop',
    targetModel: 'BUS_STOP',
    constraint: 'NEAR_HOME',
    maxGridDist: 8,
    minRank: 1,
    promptEn: "Walking far is tiring! Could you place a bus stop near my street?",
    hintJa: '遠くまで歩くのは大変！近くの通りに「バス停 (bus stop)」を置いてほしいな。',
    shortGoalEn: 'Build a Bus Stop nearby',
    shortGoalJa: '近くにバス停を置こう',
    thanksEn: "Great! Riding the town bus is super easy now!",
    thanksJa: 'わーい！バスに乗ってどこでも行けるようになったよ！',
  },

  // =========================================================================
  // RANK 2: Growing Town (Core Tier 2 Civic & Community Facilities)
  // =========================================================================
  {
    id: 'q_park',
    targetModel: 'PARK',
    constraint: 'NEAR_HOME',
    maxGridDist: 9,
    minRank: 2,
    promptEn: "Students want a big playground! Can you build a park near our block?",
    hintJa: 'みんなで遊べる広い「公園 (park)」を近くに作ってくれる？',
    shortGoalEn: 'Build a Park nearby',
    shortGoalJa: '近くに公園を建てよう',
    thanksEn: "Hooray! Everyone loves the swings and slide at the park!",
    thanksJa: 'やった！みんな公園のブランコとすべり台が大好きだよ！',
  },
  {
    id: 'q_school',
    targetModel: 'SCHOOL',
    constraint: 'ANYWHERE',
    minRank: 2,
    promptEn: "More families are moving in! We need an elementary school in our town.",
    hintJa: '家族が増えてきたよ！町に「小学校 (school)」を建てよう！',
    shortGoalEn: 'Build a School',
    shortGoalJa: '学校を建てよう',
    thanksEn: "What a wonderful school! Listen to the school chime!",
    thanksJa: 'すてきな学校だね！チャイムの音が聞こえるよ！',
  },
  {
    id: 'q_supermarket',
    targetModel: 'SUPERMARKET',
    constraint: 'ANYWHERE',
    minRank: 2,
    promptEn: "I want to cook curry tonight! Please build a big supermarket.",
    hintJa: '今夜はカレーを作りたいな！大きな「スーパー (supermarket)」を建てて！',
    shortGoalEn: 'Build a Supermarket',
    shortGoalJa: 'スーパーを建てよう',
    thanksEn: "Fresh vegetables and fruit! Shopping at the supermarket is so fun!",
    thanksJa: '新鮮な野菜や果物がいっぱい！買い物が楽しくなったよ！',
  },
  {
    id: 'q_hospital',
    targetModel: 'HOSPITAL',
    constraint: 'ANYWHERE',
    minRank: 2,
    promptEn: "Safety first, Mayor! Our growing town really needs a hospital.",
    hintJa: '安心できる町にしたいな！町に「病院 (hospital)」を建ててほしいよ。',
    shortGoalEn: 'Build a Hospital',
    shortGoalJa: '病院を建てよう',
    thanksEn: "Now everyone feels safe and healthy. You're the best Mayor!",
    thanksJa: 'これでみんな安心して暮らせるよ！市長さんありがとう！',
  },
  {
    id: 'q_library',
    targetModel: 'LIBRARY',
    constraint: 'ANYWHERE',
    minRank: 2,
    promptEn: "I want a quiet place to study English! Can you build a library?",
    hintJa: '静かに勉強できる「図書館 (library)」を建ててくれる？',
    shortGoalEn: 'Build a Library',
    shortGoalJa: '図書館を建てよう',
    thanksEn: "I love the new library! So many books to explore!",
    thanksJa: '新しい図書館が大好き！たくさんの本が読めるね！',
  },
  {
    id: 'q_fire_station',
    targetModel: 'FIRE_STATION',
    constraint: 'ANYWHERE',
    minRank: 2,
    promptEn: "Let's protect our homes! Can you build a fire station in town?",
    hintJa: '火事から町を守ろう！「消防署 (fire station)」を建てて！',
    shortGoalEn: 'Build a Fire Station',
    shortGoalJa: '消防署を建てよう',
    thanksEn: "Look at those shiny red fire trucks! Our town is super safe!",
    thanksJa: 'ピカピカの消防車がかっこいい！町がとても安全になったよ！',
  },
  {
    id: 'q_police_station',
    targetModel: 'POLICE_STATION',
    constraint: 'ANYWHERE',
    minRank: 2,
    promptEn: "Traffic is getting busy! Please build a police station.",
    hintJa: '車が増えてきたね！町の安全を守る「警察署 (police station)」を建てよう。',
    shortGoalEn: 'Build a Police Station',
    shortGoalJa: '警察署を建てよう',
    thanksEn: "Thank you, Mayor! The police officers keep our streets peaceful!",
    thanksJa: 'ありがとう市長さん！おまわりさんのおかげで平和な町だね！',
  },

  // =========================================================================
  // RANK 3: Bustling City (Station, City Hall, Culture & G6 Facilities)
  // =========================================================================
  {
    id: 'q_station',
    targetModel: 'STATION',
    constraint: 'ANYWHERE',
    minRank: 3,
    promptEn: "Visitors want to take the train here! Build a station by the train tracks!",
    hintJa: '電車で遊びに来られるように、線路沿いに「駅 (station)」を建てよう！',
    shortGoalEn: 'Build a Station by the tracks',
    shortGoalJa: '線路沿いに駅を建てよう',
    thanksEn: "Choo-choo! Our town has its very own train station now!",
    thanksJa: 'わあ！ついに私たちの町に駅ができたよ！',
  },
  {
    id: 'q_city_hall',
    targetModel: 'CITY_HALL',
    constraint: 'ANYWHERE',
    minRank: 3,
    promptEn: "You're doing an amazing job, Mayor! You deserve a real city hall!",
    hintJa: '市長さん大活躍だね！立派な「市役所 (city hall)」を建てようよ！',
    shortGoalEn: 'Build a City Hall',
    shortGoalJa: '市役所を建てよう',
    thanksEn: "Our city hall looks so grand! Everyone is proud of our city!",
    thanksJa: 'すごく立派な市役所だね！みんなこの町が大好きだよ！',
  },
  {
    id: 'q_museum',
    targetModel: 'MUSEUM',
    constraint: 'ANYWHERE',
    minRank: 3,
    promptEn: "I love dinosaurs and art! Could you build a museum in our city?",
    hintJa: '恐竜や美術が大好き！「博物館 (museum)」を建ててくれる？',
    shortGoalEn: 'Build a Museum',
    shortGoalJa: '博物館を建てよう',
    thanksEn: "Whoa! The museum exhibits are incredible!",
    thanksJa: 'すごい！博物館の展示がとってもおもしろいよ！',
  },
  {
    id: 'q_gym',
    targetModel: 'GYM',
    constraint: 'ANYWHERE',
    minRank: 3,
    promptEn: "I want to play basketball and volleyball! Let's build a gym!",
    hintJa: 'バスケやバレーをしたいな！「体育館 (gym)」を建てよう！',
    shortGoalEn: 'Build a Gym',
    shortGoalJa: '体育館を建てよう',
    thanksEn: "Game on! Playing sports at the gym is awesome!",
    thanksJa: '試合開始！体育館でスポーツすると気持ちいいね！',
  },
  {
    id: 'q_shrine',
    targetModel: 'SHRINE',
    constraint: 'ANYWHERE',
    minRank: 3,
    promptEn: "Let's celebrate New Year's together! Can you build a shrine?",
    hintJa: 'みんなでお祭りや初詣をしたいな！「神社 (shrine)」を建てて！',
    shortGoalEn: 'Build a Shrine',
    shortGoalJa: '神社を建てよう',
    thanksEn: "The red torii gate is so peaceful and beautiful!",
    thanksJa: '赤い鳥居がとても美しくて心が落ち着くね！',
  },
  {
    id: 'q_temple',
    targetModel: 'TEMPLE',
    constraint: 'ANYWHERE',
    minRank: 3,
    promptEn: "I love traditional Japanese buildings. Can we have a temple in town?",
    hintJa: '伝統的な建物が好き！「お寺 (temple)」を町に建ててほしいな。',
    shortGoalEn: 'Build a Temple',
    shortGoalJa: 'お寺を建てよう',
    thanksEn: "Listen to that calm temple bell! Our town has real history now.",
    thanksJa: 'お寺の鐘の音がすてきだね！歴史のある町になったよ。',
  },
  {
    id: 'q_garden',
    targetModel: 'GARDEN',
    constraint: 'NEAR_HOME',
    maxGridDist: 10,
    minRank: 3,
    promptEn: "I'd love to see koi fish and a bamboo pond! Can you build a Japanese garden?",
    hintJa: '池の鯉が見たいな！近くに「日本庭園 (garden)」を作ってくれる？',
    shortGoalEn: 'Build a Garden nearby',
    shortGoalJa: '近くに庭園を建てよう',
    thanksEn: "So relaxing! I love walking over the red bridge in the garden.",
    thanksJa: 'いやされるなあ！庭園の赤い橋を歩くのが大好きなんだ。',
  },
  // Grade 6 Bonus Tier 2 Facilities
  {
    id: 'q_junior_high_school',
    targetModel: 'JUNIOR_HIGH_SCHOOL',
    constraint: 'ANYWHERE',
    minRank: 3,
    grade: 6,
    promptEn: "6th graders are graduating soon! Can you build a junior high school?",
    hintJa: 'もうすぐ6年生が卒業するよ！「中学校 (junior high school)」を建てよう！',
    shortGoalEn: 'Build a Junior High School',
    shortGoalJa: '中学校を建てよう',
    thanksEn: "Awesome! Now students can stay in our town for junior high!",
    thanksJa: 'やった！この町の中学校に通えるようになったよ！',
  },
  {
    id: 'q_department_store',
    targetModel: 'DEPARTMENT_STORE',
    constraint: 'ANYWHERE',
    minRank: 3,
    grade: 6,
    promptEn: "Let's go shopping for clothes and gifts! Please build a department store!",
    hintJa: 'おしゃれな買い物がしたいな！「デパート (department store)」を建てて！',
    shortGoalEn: 'Build a Department Store',
    shortGoalJa: 'デパートを建てよう',
    thanksEn: "Look how tall the department store is! Shopping day!",
    thanksJa: '大きなデパートだね！お買い物が楽しみ！',
  },
  {
    id: 'q_swimming_pool',
    targetModel: 'SWIMMING_POOL',
    constraint: 'ANYWHERE',
    minRank: 3,
    grade: 6,
    promptEn: "It's hot in summer! Can you build a swimming pool for everyone?",
    hintJa: '夏は泳ぎたいな！みんなで楽しめる「プール (swimming pool)」を建てて！',
    shortGoalEn: 'Build a Swimming Pool',
    shortGoalJa: 'プールを建てよう',
    thanksEn: "Splash! The swimming pool is everyone's favorite summer spot!",
    thanksJa: 'ザブーン！夏のいちばん人気スポットになったよ！',
  },

  // =========================================================================
  // RANK 4: Metropolis! (Tier 3 Mega-Landmarks)
  // =========================================================================
  {
    id: 'q_zoo',
    targetModel: 'ZOO',
    constraint: 'ANYWHERE',
    minRank: 4,
    promptEn: "I want to see elephants, giraffes, and penguins! Please build a giant zoo!",
    hintJa: 'ゾウやキリンやペンギンが見たい！大きな「動物園 (zoo)」を建てて！',
    shortGoalEn: 'Build a Zoo (3×3)',
    shortGoalJa: '動物園を建てよう (3×3)',
    thanksEn: "Roar! People from all over Japan are visiting our zoo!",
    thanksJa: 'すごーい！全国からみんな動物園に遊びに来ているよ！',
  },
  {
    id: 'q_aquarium',
    targetModel: 'AQUARIUM',
    constraint: 'ANYWHERE',
    minRank: 4,
    promptEn: "Dolphins and manta rays are my favorite! Can you build an aquarium?",
    hintJa: 'イルカやマンタが大好き！「水族館 (aquarium)」を建ててくれる？',
    shortGoalEn: 'Build an Aquarium (3×3)',
    shortGoalJa: '水族館を建てよう (3×3)',
    thanksEn: "Look at the giant ocean tank! The aquarium is magical!",
    thanksJa: '大きな水槽がキラキラして魔法みたいだね！',
  },
  {
    id: 'q_stadium',
    targetModel: 'STADIUM',
    constraint: 'ANYWHERE',
    minRank: 4,
    promptEn: "Let's host the big championship match! Build a stadium for our city!",
    hintJa: '大きな大会を開こう！町に「競技場・スタジアム (stadium)」を建てて！',
    shortGoalEn: 'Build a Stadium (3×3)',
    shortGoalJa: '競技場を建てよう (3×3)',
    thanksEn: "GOOOAL! The whole city is cheering at the stadium!",
    thanksJa: 'ゴール！スタジアムから町じゅうに歓声が響いているよ！',
  },
  {
    id: 'q_amusement_park',
    targetModel: 'AMUSEMENT_PARK',
    constraint: 'ANYWHERE',
    minRank: 4,
    promptEn: "A Ferris wheel and roller coaster! Can you build an amusement park?",
    hintJa: '観覧車やジェットコースターに乗りたい！「遊園地 (amusement park)」を建てて！',
    shortGoalEn: 'Build an Amusement Park (3×3)',
    shortGoalJa: '遊園地を建てよう (3×3)',
    thanksEn: "WOOHOO! I can see the whole town from the Ferris wheel!",
    thanksJa: 'ヤッホー！観覧車から町ぜんぶが見えるよ！',
  },
  {
    id: 'q_castle',
    targetModel: 'CASTLE',
    constraint: 'ANYWHERE',
    minRank: 4,
    promptEn: "Our metropolis needs a famous landmark! Please build a Japanese castle!",
    hintJa: 'メトロポリスのシンボルがほしいな！立派な「お城 (castle)」を建てよう！',
    shortGoalEn: 'Build a Castle (3×3)',
    shortGoalJa: 'お城を建てよう (3×3)',
    thanksEn: "Magnificent! Our golden castle is famous around the world!",
    thanksJa: '圧巻だね！金ぴかのお城が世界中で有名になったよ！',
  },

  // =========================================================================
  // DYNAMIC METROPOLISMANIA NOISE-RELIEF QUEST
  // =========================================================================
  {
    id: 'q_noise_relief',
    targetModel: 'PARK',
    acceptedModels: ['PARK', 'GARDEN', 'EMPTY_LOT', 'FLOWER_SHOP'],
    constraint: 'RELIEF_NEAR_HOME',
    maxGridDist: 6,
    minRank: 1,
    promptEn: "The big venue next door is fun, but a bit noisy! Can you build a park, garden, or pocket park nearby?",
    hintJa: '大きな施設の近くは楽しいけど少しにぎやか！近くに公園・庭園・花屋・広場を作ってくれる？',
    shortGoalEn: 'Add a Park / Garden / Pocket Park nearby',
    shortGoalJa: '近くに公園・庭園・広場を建てよう',
    thanksEn: "Ah, so peaceful! The green trees make the street quiet and cozy again!",
    thanksJa: 'わあ、静かで心地よくなったよ！緑のおかげでほっとするね！',
  },
];

export const QUEST_BY_ID = new Map<string, MayorQuestTemplate>(
  MAYOR_QUEST_CATALOG.map((q) => [q.id, q])
);

export const HAPPY_CHATTER_LINES: Array<{ en: string; ja: string }> = [
  {
    en: "Good morning, Mayor! I love walking around our town!",
    ja: 'おはよう市長さん！この町を散歩するのが大好きなんだ！',
  },
  {
    en: "Our town is getting better every day! Keep building!",
    ja: '町がどんどんすてきになっていくね！これからも応援してるよ！',
  },
  {
    en: "Look at all the cool buildings! Let's invite more friends!",
    ja: 'かっこいい建物がいっぱいだね！もっとお友だちを呼ぼうよ！',
  },
  {
    en: "Thank you for listening to everyone, Mayor!",
    ja: 'みんなの願いを聞いてくれてありがとう、市長さん！',
  },
];
