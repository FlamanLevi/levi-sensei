import type { GradeLevel } from '@data/types';

export type NativeDemoId =
  | 'suzuka_demo'
  | 'tamaire_demo'
  | 'parfait_demo'
  | 'asset_catalog_demo'
  | 'town_demo'
  | 'gacha_demo'
  | 'pixel_demo'
  | 'missing_demo'
  | 'concentration_demo'
  | 'clock_demo';

export type FallbackGameId =
  | 'anticipation_solo'
  | 'dream_town'
  | 'typhoon'
  | 'speed_flash'
  | 'three_hints'
  | 'mystery_pencil_case'
  | 'eigo_step'
  | 'katakana_breaker'
  | 'timebomb'
  | 'criss_cross'
  | 'challenge_60s'
  | 'keyword_game'
  | 'live_bingo'
  | 'monster_maker'
  | 'alphabet_studio'
  | 'picture_dictionary';

export type ActiveDemoId = NativeDemoId | FallbackGameId | null;

export const DEMO_GRADES: { id: GradeLevel; label: string }[] = [
  { id: 'ES_G3', label: 'G3' },
  { id: 'ES_G4', label: 'G4' },
  { id: 'ES_G5', label: 'G5' },
  { id: 'ES_G6', label: 'G6' },
];

export const FEATURED_3D_DEMOS: {
  id: NativeDemoId;
  emoji: string;
  titleEn: string;
  titleJa: string;
  tagEn: string;
  tagJa: string;
  descEn: string;
  descJa: string;
  gradient: string;
}[] = [
  {
    id: 'suzuka_demo',
    emoji: '🏎️',
    titleEn: '3D Suzuka Grand Prix',
    titleJa: '3D 鈴鹿グランプリ',
    tagEn: '3D RACE · BOTS',
    tagJa: '3Dレース・CPU対戦',
    descEn: 'Live 3D F1 circuit with 5 CPU karts, 24h Le Mans weather & vocab turbo boosts.',
    descJa: '5台のCPUカートと対戦！天候変化や2.5秒ピットストップ付きの3D英単語レース。',
    gradient: 'from-rose-600 via-red-600 to-amber-500',
  },
  {
    id: 'parfait_demo',
    emoji: '🍨',
    titleEn: '3D Parfait, Pizza & Burger',
    titleJa: '3D パフェ＆ピザ工房',
    tagEn: '3D PHYSICS STUDIO',
    tagJa: '3D物理ビルド',
    descEn: 'Drop physics-driven toppings, squish 3D burgers, spin & inspect gourmet builds.',
    descJa: 'トッピングを落として3D料理を作成！シェイク・つぶし物理やカメラ回転を体験。',
    gradient: 'from-pink-500 via-rose-500 to-amber-500',
  },
  {
    id: 'tamaire_demo',
    emoji: '🏮',
    titleEn: '3D Undokai Tamaire',
    titleJa: '3D 運動会 玉入れ',
    tagEn: '3D TEAM BATTLE',
    tagJa: '3D紅白バトル',
    descEn: 'Japanese Sports Day bean-bag toss with 12 instanced avatars & counting ceremony.',
    descJa: '12体の3Dアバターが紅白対決！「ひとーつ、ふたーつ」の玉かぞえ演出も即体験。',
    gradient: 'from-red-600 via-indigo-600 to-amber-500',
  },
  {
    id: 'asset_catalog_demo',
    emoji: '📦',
    titleEn: '3D Procedural Asset Catalog',
    titleJa: '3D プロシージャル図鑑',
    tagEn: 'WEBGL TELEMETRY',
    tagJa: '描画負荷ライブ表示',
    descEn: 'Spin every procedural 3D building, vehicle & prop with live draw-call & tri stats.',
    descJa: '建物・カート・料理の全3Dモデルを回転観察。ドローコール数や実寸をリアルタイム表示。',
    gradient: 'from-sky-500 via-blue-600 to-indigo-600',
  },
  {
    id: 'town_demo',
    emoji: '🧭',
    titleEn: '3D Town Navigator',
    titleJa: '3D タウン道案内',
    tagEn: '3D DIRECTIONS',
    tagJa: '3D街探索',
    descEn: 'Navigate a procedural Japanese town in 3D using English turn-by-turn directions.',
    descJa: '英語の道案内を聞いて3Dの街を探索（Go straight / Turn right）。',
    gradient: 'from-emerald-500 via-teal-600 to-cyan-600',
  },
  {
    id: 'gacha_demo',
    emoji: '🎰',
    titleEn: '3D Gachapon Hall & VIP Showroom',
    titleJa: '3D ガチャ横丁＆VIP名車館',
    tagEn: '3D SHOP · 15,000G SANDBOX',
    tagJa: '3Dショップ・15,000G体験',
    descEn: 'Walk a 30-machine 3D capsule shop & unlocked Lv.5 VIP Showroom with 15,000G to spin (resets on close).',
    descJa: '30台の3Dガチャ＆解放済VIP名車館を15,000Gで体験！（閉じると残高・景品はリセット）',
    gradient: 'from-amber-500 via-orange-500 to-rose-600',
  },
];

export const FEATURED_2D_DEMOS: {
  id: NativeDemoId;
  emoji: string;
  titleEn: string;
  titleJa: string;
  descEn: string;
  descJa: string;
  accent: string;
}[] = [
  {
    id: 'pixel_demo',
    emoji: '✨',
    titleEn: 'Pixel Reveal',
    titleJa: 'ピクセル・リビール',
    descEn: 'Blur, tile-peel & silhouette mystery cards',
    descJa: 'モザイク・タイル・シルエット当て',
    accent: 'from-amber-400 to-orange-500',
  },
  {
    id: 'missing_demo',
    emoji: '🎭',
    titleEn: "What's Missing?",
    titleJa: '何が消えた？',
    descEn: 'Velvet curtain drop memory game',
    descJa: 'カーテン演出つき記憶ゲーム',
    accent: 'from-teal-500 to-emerald-600',
  },
  {
    id: 'concentration_demo',
    emoji: '🃏',
    titleEn: 'Concentration 3D',
    titleJa: '神経衰弱 3D',
    descEn: '3D CSS flip card memory match',
    descJa: '3Dフリップ絵あわせカード',
    accent: 'from-indigo-500 to-purple-600',
  },
  {
    id: 'clock_demo',
    emoji: '⏰',
    titleEn: 'Clock Master',
    titleJa: '時計マスター',
    descEn: 'Draggable analog clock + voice quiz',
    descJa: '針を動かせる時計＆音声クイズ',
    accent: 'from-sky-500 to-blue-600',
  },
];

export const FALLBACK_ACTIVITIES: {
  id: FallbackGameId;
  emoji: string;
  titleEn: string;
  titleJa: string;
  badge: string;
}[] = [
  { id: 'anticipation_solo', emoji: '🎨', titleEn: 'Anticipation Sketch & Spiral Board', titleJa: 'お絵かき推測ボード (CPU対戦)', badge: 'Solo + CPU' },
  { id: 'dream_town', emoji: '🏙️', titleEn: 'Dream Town Architects (3D)', titleJa: 'ドリーム・タウン設計士', badge: '3D Builder' },
  { id: 'typhoon', emoji: '🌀', titleEn: 'Typhoon Team Battle', titleJa: 'タイフーン・チームバトル', badge: 'Team Classic' },
  { id: 'speed_flash', emoji: '⚡', titleEn: 'Speed Flashcard Race', titleJa: 'スピードフラッシュ', badge: 'Choral Warmup' },
  { id: 'three_hints', emoji: '🔎', titleEn: 'Three-Hint Master', titleJa: '3ヒントクイズ', badge: 'Listening' },
  { id: 'mystery_pencil_case', emoji: '✏️', titleEn: 'Mystery Pencil Case', titleJa: '不思議な筆箱', badge: 'Q&A Chant' },
  { id: 'eigo_step', emoji: '🌈', titleEn: 'Eigo Step (Colors, Shapes & Counting)', titleJa: 'Eigo Step (色・形・かず)', badge: 'G1–G2 Board' },
  { id: 'katakana_breaker', emoji: '🍌', titleEn: 'Katakana Breaker Chant', titleJa: 'カタカナ・ブレイカー', badge: 'Phonics' },
  { id: 'timebomb', emoji: '💣', titleEn: 'Hot Potato & Pop Relay', titleJa: 'ホットポテト・リレー', badge: 'Circle Game' },
  { id: 'criss_cross', emoji: '🧍', titleEn: 'Criss-Cross Q&A', titleJa: 'クリスクロスQ&A', badge: 'Speaking' },
  { id: 'challenge_60s', emoji: '⏱️', titleEn: '60-Second Class Sprint', titleJa: '60秒チャレンジ', badge: 'Speed' },
  { id: 'keyword_game', emoji: '✋', titleEn: 'Keyword Grab Game', titleJa: 'キーワードゲーム', badge: 'Listening' },
  { id: 'live_bingo', emoji: '🎱', titleEn: 'Live Classroom Bingo', titleJa: '電子クラスビンゴ', badge: 'Bingo' },
  { id: 'monster_maker', emoji: '👾', titleEn: 'Monster Lab & Worksheets', titleJa: 'モンスター・ラボ', badge: 'Body Parts' },
  { id: 'alphabet_studio', emoji: '🔤', titleEn: 'Alphabet Comparison Studio', titleJa: 'アルファベット比較ラボ', badge: 'A–Z Studio' },
  { id: 'picture_dictionary', emoji: '📖', titleEn: 'MEXT Picture Dictionary (857 words)', titleJa: 'ピクチャー辞書 (857語)', badge: 'Dictionary' },
];

const VALID_DEMO_IDS = new Set<string>([
  ...FEATURED_3D_DEMOS.map((d) => d.id),
  ...FEATURED_2D_DEMOS.map((d) => d.id),
  ...FALLBACK_ACTIVITIES.map((d) => d.id),
]);

export function isValidDemoId(id: string | null | undefined): id is Exclude<ActiveDemoId, null> {
  return typeof id === 'string' && VALID_DEMO_IDS.has(id);
}

export interface DemoMeta {
  id: Exclude<ActiveDemoId, null>;
  emoji: string;
  titleEn: string;
  titleJa: string;
  group: '3d' | '2d' | 'classroom';
}

export function getDemoMeta(id: Exclude<ActiveDemoId, null>): DemoMeta {
  const f3d = FEATURED_3D_DEMOS.find((d) => d.id === id);
  if (f3d) return { id: f3d.id, emoji: f3d.emoji, titleEn: f3d.titleEn, titleJa: f3d.titleJa, group: '3d' };
  const f2d = FEATURED_2D_DEMOS.find((d) => d.id === id);
  if (f2d) return { id: f2d.id, emoji: f2d.emoji, titleEn: f2d.titleEn, titleJa: f2d.titleJa, group: '2d' };
  const fb = FALLBACK_ACTIVITIES.find((d) => d.id === id)!;
  return { id: fb.id, emoji: fb.emoji, titleEn: fb.titleEn, titleJa: fb.titleJa, group: 'classroom' };
}
