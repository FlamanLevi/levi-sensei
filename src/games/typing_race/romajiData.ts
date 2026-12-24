import type { TypingDifficulty } from './types';

export interface RomajiBankItem {
  id: string;
  hiragana: string;
  kanji: string;
  romajiHint: string;
  emoji: string;
  difficulty: TypingDifficulty;
}

export const JAPAN_ROMAJI_PROMPTS: RomajiBankItem[] = [
  // EASY (3-5 kana)
  { id: 'rj_sushi', hiragana: 'すし', kanji: '寿司', romajiHint: 'sushi', emoji: '🍣', difficulty: 'EASY' },
  { id: 'rj_ramen', hiragana: 'らーめん', kanji: 'ラーメン', romajiHint: 'ra-men', emoji: '🍜', difficulty: 'EASY' },
  { id: 'rj_sakura', hiragana: 'さくら', kanji: '桜', romajiHint: 'sakura', emoji: '🌸', difficulty: 'EASY' },
  { id: 'rj_sumo', hiragana: 'すもう', kanji: '相撲', romajiHint: 'sumou', emoji: '🤼', difficulty: 'EASY' },
  { id: 'rj_matcha', hiragana: 'まっちゃ', kanji: '抹茶', romajiHint: 'matcha', emoji: '🍵', difficulty: 'EASY' },
  { id: 'rj_udon', hiragana: 'うどん', kanji: 'うどん', romajiHint: 'udon', emoji: '🍲', difficulty: 'EASY' },
  { id: 'rj_tomato', hiragana: 'とまと', kanji: 'トマト', romajiHint: 'tomato', emoji: '🍅', difficulty: 'EASY' },
  { id: 'rj_panda', hiragana: 'ぱんだ', kanji: 'パンダ', romajiHint: 'panda', emoji: '🐼', difficulty: 'EASY' },
  { id: 'rj_tokyo', hiragana: 'とうきょう', kanji: '東京', romajiHint: 'toukyou', emoji: '🗼', difficulty: 'EASY' },
  { id: 'rj_fujisan', hiragana: 'ふじさん', kanji: '富士山', romajiHint: 'fujisan', emoji: '🗻', difficulty: 'EASY' },
  { id: 'rj_asakusa', hiragana: 'あさくさ', kanji: '浅草', romajiHint: 'asakusa', emoji: '🏮', difficulty: 'EASY' },
  { id: 'rj_shibuya', hiragana: 'しぶや', kanji: '渋谷', romajiHint: 'shibuya', emoji: '🚦', difficulty: 'EASY' },
  { id: 'rj_onigiri', hiragana: 'おにぎり', kanji: 'おにぎり', romajiHint: 'onigiri', emoji: '🍙', difficulty: 'EASY' },
  { id: 'rj_kimono', hiragana: 'きもの', kanji: '着物', romajiHint: 'kimono', emoji: '👘', difficulty: 'EASY' },
  { id: 'rj_taiyaki', hiragana: 'たいやき', kanji: 'たい焼き', romajiHint: 'taiyaki', emoji: '🐟', difficulty: 'EASY' },

  // NORMAL (6-9 kana)
  { id: 'rj_shinkansen', hiragana: 'しんかんせん', kanji: '新幹線', romajiHint: 'shinkansen', emoji: '🚄', difficulty: 'NORMAL' },
  { id: 'rj_takoyaki', hiragana: 'たこやき', kanji: 'たこ焼き', romajiHint: 'takoyaki', emoji: '🐙', difficulty: 'NORMAL' },
  { id: 'rj_origami', hiragana: 'おりがみ', kanji: '折り紙', romajiHint: 'origami', emoji: '🦢', difficulty: 'NORMAL' },
  { id: 'rj_kaminarimon', hiragana: 'かみなりもん', kanji: '雷門', romajiHint: 'kaminarimon', emoji: '⛩️', difficulty: 'NORMAL' },
  { id: 'rj_tokyotower', hiragana: 'とうきょうたわー', kanji: '東京タワー', romajiHint: 'toukyoutawa-', emoji: '🗼', difficulty: 'NORMAL' },
  { id: 'rj_skytree', hiragana: 'すかいつりー', kanji: 'スカイツリー', romajiHint: 'sukaitsuri-', emoji: '🏙️', difficulty: 'NORMAL' },
  { id: 'rj_odaiba', hiragana: 'おだいば', kanji: 'お台場', romajiHint: 'odaiba', emoji: '🌉', difficulty: 'NORMAL' },
  { id: 'rj_tamagawa', hiragana: 'たまがわ', kanji: '多摩川', romajiHint: 'tamagawa', emoji: '🏞️', difficulty: 'NORMAL' },
  { id: 'rj_toyogaoka', hiragana: 'とよがおか', kanji: '豊ヶ丘', romajiHint: 'toyogaoka', emoji: '🏫', difficulty: 'NORMAL' },
  { id: 'rj_futakotamagawa', hiragana: 'ふたこたまがわ', kanji: '二子玉川', romajiHint: 'futakotamagawa', emoji: '🚉', difficulty: 'NORMAL' },
  { id: 'rj_okonomiyaki', hiragana: 'おこのみやき', kanji: 'お好み焼き', romajiHint: 'okonomiyaki', emoji: '🥞', difficulty: 'NORMAL' },
  { id: 'rj_wankosoba', hiragana: 'わんこそば', kanji: 'わんこそば', romajiHint: 'wankosoba', emoji: '🥢', difficulty: 'NORMAL' },
  { id: 'rj_biwako', hiragana: 'びわこ', kanji: '琵琶湖', romajiHint: 'biwako', emoji: '🚤', difficulty: 'NORMAL' },
  { id: 'rj_edokiriko', hiragana: 'えどきりこ', kanji: '江戸切子', romajiHint: 'edokiriko', emoji: '💎', difficulty: 'NORMAL' },
  { id: 'rj_uenozoo', hiragana: 'うえのどうぶつえん', kanji: '上野動物園', romajiHint: 'uenodoubutsuen', emoji: '🐘', difficulty: 'NORMAL' },

  // HARD (10+ kana)
  { id: 'rj_shibuyascramble', hiragana: 'しぶやすくらんぶる', kanji: '渋谷スクランブル', romajiHint: 'shibuyasukuranburu', emoji: '🚶', difficulty: 'HARD' },
  { id: 'rj_tokyodome', hiragana: 'とうきょうどーむ', kanji: '東京ドーム', romajiHint: 'toukyoudo-mu', emoji: '⚾', difficulty: 'HARD' },
  { id: 'rj_tokyotochou', hiragana: 'とうきょうとちょう', kanji: '東京都庁', romajiHint: 'toukyoutochou', emoji: '🏢', difficulty: 'HARD' },
  { id: 'rj_meijijingu', hiragana: 'めいじじんぐう', kanji: '明治神宮', romajiHint: 'meijijinguu', emoji: '🌲', difficulty: 'HARD' },
  { id: 'rj_inokashira', hiragana: 'いのかしらこうえん', kanji: '井の頭公園', romajiHint: 'inokashirakouen', emoji: '🦢', difficulty: 'HARD' },
  { id: 'rj_ogasawara', hiragana: 'おがさわらしょとう', kanji: '小笠原諸島', romajiHint: 'ogasawarashotou', emoji: '🏝️', difficulty: 'HARD' },
  { id: 'rj_tamazoo', hiragana: 'たまどうぶつこうえん', kanji: '多摩動物公園', romajiHint: 'tamadoubutsukouen', emoji: '🦁', difficulty: 'HARD' },
  { id: 'rj_marunouchi', hiragana: 'とうきょうえきまるのうち', kanji: '東京駅丸の内', romajiHint: 'toukyouekimarunouchi', emoji: '🏛️', difficulty: 'HARD' },
  { id: 'rj_sumidagawa', hiragana: 'すみだがわはなびたいかい', kanji: '隅田川花火大会', romajiHint: 'sumidagawahanabitaikai', emoji: '🎆', difficulty: 'HARD' },
  { id: 'rj_akigawa', hiragana: 'あきかわけいこく', kanji: '秋川渓谷', romajiHint: 'akikawakeikoku', emoji: '⛰️', difficulty: 'HARD' },
  { id: 'rj_tokyoport', hiragana: 'とうきょうこうこんてな', kanji: '東京港コンテナ', romajiHint: 'toukyoukoukontena', emoji: '🚢', difficulty: 'HARD' },
  { id: 'rj_hossawa', hiragana: 'ひのはらむらほっさわのたき', kanji: '檜原村払沢の滝', romajiHint: 'hinoharamurahossawanotaki', emoji: '💧', difficulty: 'HARD' },
];

export interface PhonicsBankItem {
  id: string;
  word: string;
  japanese: string;
  emoji: string;
  difficulty: TypingDifficulty;
}

export const ALPHABET_PHONICS_BANK: PhonicsBankItem[] = [
  // EASY (CVC & short words)
  { id: 'ph_cat', word: 'cat', japanese: 'ねこ', emoji: '🐱', difficulty: 'EASY' },
  { id: 'ph_dog', word: 'dog', japanese: 'いぬ', emoji: '🐶', difficulty: 'EASY' },
  { id: 'ph_sun', word: 'sun', japanese: 'たいよう', emoji: '☀️', difficulty: 'EASY' },
  { id: 'ph_bus', word: 'bus', japanese: 'バス', emoji: '🚌', difficulty: 'EASY' },
  { id: 'ph_hat', word: 'hat', japanese: 'ぼうし', emoji: '🎩', difficulty: 'EASY' },
  { id: 'ph_cup', word: 'cup', japanese: 'コップ', emoji: '🥤', difficulty: 'EASY' },
  { id: 'ph_red', word: 'red', japanese: 'あか', emoji: '🔴', difficulty: 'EASY' },
  { id: 'ph_pen', word: 'pen', japanese: 'ペン', emoji: '🖊️', difficulty: 'EASY' },
  { id: 'ph_box', word: 'box', japanese: 'はこ', emoji: '📦', difficulty: 'EASY' },
  { id: 'ph_pig', word: 'pig', japanese: 'ぶた', emoji: '🐷', difficulty: 'EASY' },
  { id: 'ph_map', word: 'map', japanese: 'ちず', emoji: '🗺️', difficulty: 'EASY' },
  { id: 'ph_run', word: 'run', japanese: 'はしる', emoji: '🏃', difficulty: 'EASY' },
  { id: 'ph_fox', word: 'fox', japanese: 'きつね', emoji: '🦊', difficulty: 'EASY' },
  { id: 'ph_jam', word: 'jam', japanese: 'ジャム', emoji: '🍓', difficulty: 'EASY' },
  { id: 'ph_bed', word: 'bed', japanese: 'ベッド', emoji: '🛏️', difficulty: 'EASY' },
  { id: 'ph_car', word: 'car', japanese: 'くるま', emoji: '🚗', difficulty: 'EASY' },
  { id: 'ph_ant', word: 'ant', japanese: 'あり', emoji: '🐜', difficulty: 'EASY' },
  { id: 'ph_egg', word: 'egg', japanese: 'たまご', emoji: '🥚', difficulty: 'EASY' },
  { id: 'ph_ice', word: 'ice', japanese: 'こおり', emoji: '🧊', difficulty: 'EASY' },
  { id: 'ph_zoo', word: 'zoo', japanese: 'どうぶつえん', emoji: '🦁', difficulty: 'EASY' },

  // NORMAL (4-6 letter phonics words)
  { id: 'ph_apple', word: 'apple', japanese: 'りんご', emoji: '🍎', difficulty: 'NORMAL' },
  { id: 'ph_music', word: 'music', japanese: 'おんがく', emoji: '🎵', difficulty: 'NORMAL' },
  { id: 'ph_tiger', word: 'tiger', japanese: 'とら', emoji: '🐯', difficulty: 'NORMAL' },
  { id: 'ph_pizza', word: 'pizza', japanese: 'ピザ', emoji: '🍕', difficulty: 'NORMAL' },
  { id: 'ph_panda', word: 'panda', japanese: 'パンダ', emoji: '🐼', difficulty: 'NORMAL' },
  { id: 'ph_train', word: 'train', japanese: 'でんしゃ', emoji: '🚆', difficulty: 'NORMAL' },
  { id: 'ph_happy', word: 'happy', japanese: 'うれしい', emoji: '😊', difficulty: 'NORMAL' },
  { id: 'ph_green', word: 'green', japanese: 'みどり', emoji: '🟢', difficulty: 'NORMAL' },
  { id: 'ph_smile', word: 'smile', japanese: 'えがお', emoji: '😄', difficulty: 'NORMAL' },
  { id: 'ph_robot', word: 'robot', japanese: 'ロボット', emoji: '🤖', difficulty: 'NORMAL' },
  { id: 'ph_star', word: 'star', japanese: 'ほし', emoji: '⭐', difficulty: 'NORMAL' },
  { id: 'ph_cake', word: 'cake', japanese: 'ケーキ', emoji: '🍰', difficulty: 'NORMAL' },
  { id: 'ph_bird', word: 'bird', japanese: 'とり', emoji: '🐦', difficulty: 'NORMAL' },
  { id: 'ph_fish', word: 'fish', japanese: 'さかな', emoji: '🐠', difficulty: 'NORMAL' },
  { id: 'ph_milk', word: 'milk', japanese: 'ぎゅうにゅう', emoji: '🥛', difficulty: 'NORMAL' },
  { id: 'ph_book', word: 'book', japanese: 'ほん', emoji: '📘', difficulty: 'NORMAL' },
  { id: 'ph_hand', word: 'hand', japanese: 'て', emoji: '✋', difficulty: 'NORMAL' },
  { id: 'ph_jump', word: 'jump', japanese: 'ジャンプ', emoji: '🦘', difficulty: 'NORMAL' },
  { id: 'ph_swim', word: 'swim', japanese: 'およぐ', emoji: '🏊', difficulty: 'NORMAL' },
  { id: 'ph_park', word: 'park', japanese: 'こうえん', emoji: '🌳', difficulty: 'NORMAL' },

  // HARD (2-word phrases)
  { id: 'ph_red_apple', word: 'red apple', japanese: 'あかいりんご', emoji: '🍎', difficulty: 'HARD' },
  { id: 'ph_blue_sky', word: 'blue sky', japanese: 'あおいそら', emoji: '🌤️', difficulty: 'HARD' },
  { id: 'ph_big_dog', word: 'big dog', japanese: 'おおきないぬ', emoji: '🐕', difficulty: 'HARD' },
  { id: 'ph_good_job', word: 'good job', japanese: 'よくできました！', emoji: '👏', difficulty: 'HARD' },
  { id: 'ph_ice_cream', word: 'ice cream', japanese: 'アイスクリーム', emoji: '🍦', difficulty: 'HARD' },
  { id: 'ph_hot_dog', word: 'hot dog', japanese: 'ホットドッグ', emoji: '🌭', difficulty: 'HARD' },
  { id: 'ph_my_desk', word: 'my desk', japanese: 'わたしのつくえ', emoji: '🪑', difficulty: 'HARD' },
  { id: 'ph_new_book', word: 'new book', japanese: 'あたらしいほん', emoji: '📗', difficulty: 'HARD' },
  { id: 'ph_fast_car', word: 'fast car', japanese: 'はやいくるま', emoji: '🏎️', difficulty: 'HARD' },
  { id: 'ph_pink_hat', word: 'pink hat', japanese: 'ピンクのぼうし', emoji: '👒', difficulty: 'HARD' },
  { id: 'ph_green_tea', word: 'green tea', japanese: 'りょくちゃ', emoji: '🍵', difficulty: 'HARD' },
  { id: 'ph_sunny_day', word: 'sunny day', japanese: 'はれのひ', emoji: '🌞', difficulty: 'HARD' },
];

export interface HiraganaChartRow {
  label: string;
  items: Array<{ kana: string; romaji: string } | null>;
}

export const HIRAGANA_ROMAJI_TABLE: HiraganaChartRow[] = [
  { label: 'あ', items: [{ kana: 'あ', romaji: 'a' }, { kana: 'い', romaji: 'i' }, { kana: 'う', romaji: 'u' }, { kana: 'え', romaji: 'e' }, { kana: 'お', romaji: 'o' }] },
  { label: 'か', items: [{ kana: 'か', romaji: 'ka' }, { kana: 'き', romaji: 'ki' }, { kana: 'く', romaji: 'ku' }, { kana: 'け', romaji: 'ke' }, { kana: 'こ', romaji: 'ko' }] },
  { label: 'さ', items: [{ kana: 'さ', romaji: 'sa' }, { kana: 'し', romaji: 'shi / si' }, { kana: 'す', romaji: 'su' }, { kana: 'せ', romaji: 'se' }, { kana: 'そ', romaji: 'so' }] },
  { label: 'た', items: [{ kana: 'た', romaji: 'ta' }, { kana: 'ち', romaji: 'chi / ti' }, { kana: 'つ', romaji: 'tsu / tu' }, { kana: 'て', romaji: 'te' }, { kana: 'と', romaji: 'to' }] },
  { label: 'な', items: [{ kana: 'な', romaji: 'na' }, { kana: 'に', romaji: 'ni' }, { kana: 'ぬ', romaji: 'nu' }, { kana: 'ね', romaji: 'ne' }, { kana: 'の', romaji: 'no' }] },
  { label: 'は', items: [{ kana: 'は', romaji: 'ha' }, { kana: 'ひ', romaji: 'hi' }, { kana: 'ふ', romaji: 'fu / hu' }, { kana: 'へ', romaji: 'he' }, { kana: 'ほ', romaji: 'ho' }] },
  { label: 'ま', items: [{ kana: 'ま', romaji: 'ma' }, { kana: 'み', romaji: 'mi' }, { kana: 'む', romaji: 'mu' }, { kana: 'め', romaji: 'me' }, { kana: 'も', romaji: 'mo' }] },
  { label: 'や', items: [{ kana: 'や', romaji: 'ya' }, null, { kana: 'ゆ', romaji: 'yu' }, null, { kana: 'よ', romaji: 'yo' }] },
  { label: 'ら', items: [{ kana: 'ら', romaji: 'ra' }, { kana: 'り', romaji: 'ri' }, { kana: 'る', romaji: 'ru' }, { kana: 'れ', romaji: 're' }, { kana: 'ろ', romaji: 'ro' }] },
  { label: 'わ', items: [{ kana: 'わ', romaji: 'wa' }, null, { kana: 'を', romaji: 'wo' }, null, { kana: 'ん', romaji: 'n / nn' }] },
  { label: 'が', items: [{ kana: 'が', romaji: 'ga' }, { kana: 'ぎ', romaji: 'gi' }, { kana: 'ぐ', romaji: 'gu' }, { kana: 'げ', romaji: 'ge' }, { kana: 'ご', romaji: 'go' }] },
  { label: 'ざ', items: [{ kana: 'ざ', romaji: 'za' }, { kana: 'じ', romaji: 'ji / zi' }, { kana: 'ず', romaji: 'zu' }, { kana: 'ぜ', romaji: 'ze' }, { kana: 'ぞ', romaji: 'zo' }] },
  { label: 'だ', items: [{ kana: 'だ', romaji: 'da' }, { kana: 'ぢ', romaji: 'di' }, { kana: 'づ', romaji: 'du' }, { kana: 'で', romaji: 'de' }, { kana: 'ど', romaji: 'do' }] },
  { label: 'ば', items: [{ kana: 'ば', romaji: 'ba' }, { kana: 'び', romaji: 'bi' }, { kana: 'ぶ', romaji: 'bu' }, { kana: 'べ', romaji: 'be' }, { kana: 'ぼ', romaji: 'bo' }] },
  { label: 'ぱ', items: [{ kana: 'ぱ', romaji: 'pa' }, { kana: 'ぴ', romaji: 'pi' }, { kana: 'ぷ', romaji: 'pu' }, { kana: 'ぺ', romaji: 'pe' }, { kana: 'ぽ', romaji: 'po' }] },
  { label: 'きゃ', items: [{ kana: 'きゃ', romaji: 'kya' }, { kana: 'きゅ', romaji: 'kyu' }, { kana: 'きょ', romaji: 'kyo' }, { kana: 'しゃ', romaji: 'sha / sya' }, { kana: 'しゅ', romaji: 'shu / syu' }] },
  { label: 'しょ', items: [{ kana: 'しょ', romaji: 'sho / syo' }, { kana: 'ちゃ', romaji: 'cha / tya' }, { kana: 'ちゅ', romaji: 'chu / tyu' }, { kana: 'ちょ', romaji: 'cho / tyo' }, { kana: 'じゃ', romaji: 'ja / zya' }] },
  { label: 'じゅ', items: [{ kana: 'じゅ', romaji: 'ju / zyu' }, { kana: 'じょ', romaji: 'jo / zyo' }, { kana: 'りゃ', romaji: 'rya' }, { kana: 'りゅ', romaji: 'ryu' }, { kana: 'りょ', romaji: 'ryo' }] },
  { label: 'にゃ', items: [{ kana: 'にゃ', romaji: 'nya' }, { kana: 'にゅ', romaji: 'nyu' }, { kana: 'にょ', romaji: 'nyo' }, { kana: 'っ', romaji: '重ねる' }, { kana: 'ー', romaji: '-' }] },
];
