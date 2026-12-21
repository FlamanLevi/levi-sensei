import React from 'react';
import {
  Dices,
  GraduationCap,
  Grid,
  Headphones,
  Languages,
  Map as MapIcon,
  Mic,
  Route,
  Sliders,
  Sparkles,
  Timer,
  Type,
  X,
} from 'lucide-react';
import {
  SKETCH_BLOCK_PRESETS,
} from './multiplayer/sketchGridGenerator';
import {
  SKETCH_TIMER_OPTIONS,
  type SketchBlockSize,
  type SketchDrawMode,
  type SketchMapTheme,
  type SketchRoundDurationSec,
  type TownDifficulty,
  type TownSketchMode,
  type TownSketchSettings,
} from './multiplayer/types';

interface TownMapSketchSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: TownSketchSettings;
  onChange: (partial: Partial<TownSketchSettings>) => void;
  isInLobby?: boolean;
  lang: 'en' | 'ja';
}

const BLOCK_ORDER: SketchBlockSize[] = ['2x2', '2x2_COMPACT', '3x2', '2x3'];

export const MiniBlockDiagram: React.FC<{ size: SketchBlockSize; active?: boolean }> = ({
  size,
  active = false,
}) => {
  const preset = SKETCH_BLOCK_PRESETS[size] ?? SKETCH_BLOCK_PRESETS['2x2'];
  const cellBg = active
    ? 'bg-emerald-500 border-emerald-200'
    : 'bg-slate-400/70 dark:bg-slate-500/70 border-slate-200 dark:border-slate-700';
  const dotSize = 'w-1.5 h-1';

  return (
    <div
      className="grid gap-0.5 shrink-0"
      style={{
        gridTemplateColumns: `repeat(${preset.blockCols}, minmax(0, 1fr))`,
      }}
    >
      {Array.from({ length: preset.blockCols * preset.blockRows }).map((_, bIdx) => (
        <div
          key={bIdx}
          className="grid gap-[1px] p-[1.5px] rounded bg-slate-200 dark:bg-slate-700/80"
          style={{
            gridTemplateColumns: `repeat(${preset.slotsX}, minmax(0, 1fr))`,
          }}
        >
          {Array.from({ length: preset.slotsX * preset.slotsZ }).map((__, cIdx) => (
            <div key={cIdx} className={`${dotSize} rounded-[1px] border ${cellBg}`} />
          ))}
        </div>
      ))}
    </div>
  );
};

export const TownMapSketchSettingsModal: React.FC<TownMapSketchSettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onChange,
  isInLobby = false,
  lang,
}) => {
  if (!isOpen) return null;

  const activeBlockSize: SketchBlockSize =
    settings.blockSize && settings.blockSize in SKETCH_BLOCK_PRESETS ? settings.blockSize : '2x2';
  const activeTheme: SketchMapTheme = settings.mapTheme ?? 'TEXTBOOK_BOARD';
  const activeDrawMode: SketchDrawMode = settings.drawMode ?? 'ROAD_TRACE';
  const activeGrade: 5 | 6 = settings.curriculumGrade ?? 5;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-4xl bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Sliders className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-black text-slate-900 dark:text-white truncate">
              {lang === 'ja' ? (
                <>
                  マップスケッチ<ruby>設定<rt>せってい</rt></ruby>
                </>
              ) : (
                'Map Sketch & Trace Settings'
              )}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Landscape 2-Column Body */}
        <div className="p-5 sm:p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Left Column: Block Size & Map Theme */}
          <div className="space-y-5">
            <div>
              <label className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mb-2">
                <Grid className="w-3.5 h-3.5 text-emerald-500" />
                <span>
                  {lang === 'ja' ? 'ブロックサイズ（街の広さ）' : 'City Block Layout Size'}
                </span>
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {BLOCK_ORDER.map((size) => {
                  const preset = SKETCH_BLOCK_PRESETS[size];
                  const active = activeBlockSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      onClick={() => onChange({ blockSize: size })}
                      className={`p-3 rounded-2xl border-2 text-left transition-all flex items-center gap-3 cursor-pointer ${
                        active
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 shadow-md'
                          : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 hover:border-emerald-300'
                      }`}
                    >
                      <MiniBlockDiagram size={size} active={active} />
                      <div className="min-w-0 flex-1">
                        <div className="font-black text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                          {lang === 'ja' ? preset.labelJa : preset.labelEn}
                        </div>
                        <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">
                          {lang === 'ja' ? preset.subtitleJa : preset.subtitleEn}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
              {!isInLobby && (
                <p className="mt-1.5 text-[11px] font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                  <Dices className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {lang === 'ja'
                      ? 'プレイ中にブロックサイズを変えると新しい道案内でリスタートします。'
                      : 'Changing block size mid-round regenerates directions cleanly for this grid.'}
                  </span>
                </p>
              )}
            </div>

            <div>
              <label className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mb-2">
                <MapIcon className="w-3.5 h-3.5 text-sky-500" />
                <span>{lang === 'ja' ? 'マップデザイン（いつでも切替可）' : 'Map Aesthetic Style (Live Toggle)'}</span>
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onChange({ mapTheme: 'TEXTBOOK_BOARD' })}
                  className={`p-3 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                    activeTheme === 'TEXTBOOK_BOARD'
                      ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-500 shadow-md'
                      : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 hover:border-sky-300'
                  }`}
                >
                  <div className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span>📋</span>
                    <span>{lang === 'ja' ? '教科書ボード' : 'Textbook Board'}</span>
                  </div>
                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    {lang === 'ja'
                      ? 'すっきり見やすい白ベース＆横断歩道カード'
                      : 'Crisp cream/sage paper, zebra crosswalks, ultra-legible cards'}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onChange({ mapTheme: 'ILLUSTRATED_MAP' })}
                  className={`p-3 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                    activeTheme === 'ILLUSTRATED_MAP'
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 shadow-md'
                      : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 hover:border-emerald-300'
                  }`}
                >
                  <div className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span>🏞️</span>
                    <span>{lang === 'ja' ? 'イラスト街マップ' : 'Illustrated Map'}</span>
                  </div>
                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    {lang === 'ja'
                      ? '外周に川・線路・桜＆緑の公園をあしらった絵地図'
                      : 'Scenic outer river, mini railway & sakura/park border frames'}
                  </p>
                </button>
              </div>
            </div>

            <div>
              <label className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mb-2">
                <Route className="w-3.5 h-3.5 text-emerald-500" />
                <span>
                  {lang === 'ja' ? (
                    <>
                      <ruby>生徒<rt>せいと</rt></ruby>の<ruby>描<rt>か</rt></ruby>き<ruby>方<rt>かた</rt></ruby>ルール（落書き防止）
                    </>
                  ) : (
                    'Student Drawing Mode (Anti-Scribble)'
                  )}
                </span>
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onChange({ drawMode: 'ROAD_TRACE' })}
                  className={`p-3 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                    activeDrawMode === 'ROAD_TRACE'
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 shadow-md'
                      : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 hover:border-emerald-300'
                  }`}
                >
                  <div className="font-black text-xs sm:text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span>🛣️</span>
                    <span>{lang === 'ja' ? '道路トレース (おすすめ)' : 'Road-Track Trace'}</span>
                  </div>
                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    {lang === 'ja'
                      ? '道路だけなぞれる・戻ると自動で消える'
                      : 'Snaps to streets & rewinds on backtrack (scribble-proof)'}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onChange({ drawMode: 'FREEHAND_CAPPED' })}
                  className={`p-3 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                    activeDrawMode === 'FREEHAND_CAPPED'
                      ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-500 shadow-md'
                      : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 hover:border-amber-300'
                  }`}
                >
                  <div className="font-black text-xs sm:text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span>✏️</span>
                    <span>{lang === 'ja' ? 'フリー手描き (制限付)' : 'Freehand (Capped)'}</span>
                  </div>
                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    {lang === 'ja'
                      ? '1色・太さ固定・インク＆本数上限つき'
                      : 'Single color, fixed width & ink/stroke limit'}
                  </p>
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Mode, Difficulty & Classroom Scaffolds */}
          <div className="space-y-5">
            <div>
              <label className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mb-2">
                <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                <span>{lang === 'ja' ? '出題スタイル' : 'Directions Mode'}</span>
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    { id: 'AUTO', en: 'Auto Generated', ja: '自動出題 (音声＋ヒント)' },
                    { id: 'SENSEI_LIVE', en: 'Sensei Live', ja: '先生ライブ (口頭出題)' },
                  ] as Array<{ id: TownSketchMode; en: string; ja: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onChange({ mode: m.id })}
                    className={`p-3 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-center gap-2 ${
                      settings.mode === m.id
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-md'
                        : 'bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {m.id === 'SENSEI_LIVE' && <Mic className="w-4 h-4 shrink-0" />}
                    <span className="font-black text-xs sm:text-sm">
                      {lang === 'ja' ? m.ja : m.en}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-2">
                {lang === 'ja' ? 'ルート難易度' : 'Route Complexity'}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['EASY', 'MEDIUM', 'HARD'] as TownDifficulty[]).map((diff) => (
                  <button
                    key={diff}
                    type="button"
                    onClick={() => onChange({ difficulty: diff })}
                    className={`py-2.5 rounded-xl font-black text-xs sm:text-sm border-2 transition-all cursor-pointer ${
                      settings.difficulty === diff
                        ? 'bg-sky-600 text-white border-sky-600 shadow-md'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {diff === 'EASY'
                      ? lang === 'ja'
                        ? 'かんたん (1–3)'
                        : 'Easy (1–3 blks)'
                      : diff === 'MEDIUM'
                      ? lang === 'ja'
                        ? 'ふつう (2–5)'
                        : 'Med (2–5 blks)'
                      : lang === 'ja'
                      ? 'むずかしい (3–6)'
                      : 'Hard (3–6 blks)'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mb-2">
                <GraduationCap className="w-3.5 h-3.5 text-emerald-500" />
                <span>
                  {lang === 'ja' ? (
                    <>
                      <ruby>学年<rt>がくねん</rt></ruby>・<ruby>語彙<rt>ごい</rt></ruby>
                    </>
                  ) : (
                    'Curriculum Grade'
                  )}
                </span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                {([5, 6] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => onChange({ curriculumGrade: g })}
                    className={`py-2.5 px-2 rounded-xl font-black text-xs border-2 transition-all cursor-pointer ${
                      activeGrade === g
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-md'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {g === 5
                      ? lang === 'ja'
                        ? '小5 (Here We Go 5)'
                        : 'Grade 5 (Here We Go 5)'
                      : lang === 'ja'
                        ? '小6 (+中学校・デパート・プール)'
                        : 'Grade 6 (+JH, Dept Store, Pool)'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mb-2">
                <Timer className="w-3.5 h-3.5 text-amber-500" />
                <span>
                  {lang === 'ja' ? (
                    <>
                      <ruby>制限時間<rt>せいげんじかん</rt></ruby>（<ruby>自動提出<rt>じどうていしゅつ</rt></ruby>）
                    </>
                  ) : (
                    'Round Timer (Auto-Submit)'
                  )}
                </span>
              </label>
              <div className="grid grid-cols-7 gap-1">
                {SKETCH_TIMER_OPTIONS.map((sec: SketchRoundDurationSec) => {
                  const active = (settings.roundDurationSec ?? 20) === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => onChange({ roundDurationSec: sec })}
                      className={`py-2 rounded-xl font-black text-xs border-2 transition-all cursor-pointer tabular-nums ${
                        active
                          ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-md'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-amber-300'
                      }`}
                    >
                      {sec === 0 ? (lang === 'ja' ? 'なし' : 'Off') : `${sec}s`}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => onChange({ hideDirectionsText: !settings.hideDirectionsText })}
                className={`p-2.5 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-center gap-2 ${
                  settings.hideDirectionsText
                    ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-500 text-purple-900 dark:text-purple-200'
                    : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                <Headphones className="w-4 h-4 shrink-0" />
                <div className="min-w-0">
                  <div className="font-black text-[11px] leading-tight truncate">
                    {lang === 'ja' ? '音声のみ' : 'Audio Only'}
                  </div>
                  <div className="text-[10px] font-bold opacity-75 truncate">
                    {settings.hideDirectionsText ? 'ON' : 'OFF'}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onChange({ showJapaneseHints: !settings.showJapaneseHints })}
                className={`p-2.5 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-center gap-2 ${
                  settings.showJapaneseHints
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-900 dark:text-emerald-200'
                    : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                <Languages className="w-4 h-4 shrink-0" />
                <div className="min-w-0">
                  <div className="font-black text-[11px] leading-tight truncate">
                    {lang === 'ja' ? '日本語' : 'Japanese'}
                  </div>
                  <div className="text-[10px] font-bold opacity-75 truncate">
                    {settings.showJapaneseHints ? 'ON' : 'OFF'}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  onChange({ showBuildingNames: !(settings.showBuildingNames ?? true) })
                }
                className={`p-2.5 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-center gap-2 ${
                  (settings.showBuildingNames ?? true)
                    ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-500 text-sky-900 dark:text-sky-200'
                    : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                <Type className="w-4 h-4 shrink-0" />
                <div className="min-w-0">
                  <div className="font-black text-[11px] leading-tight truncate">
                    {lang === 'ja' ? '建物名' : 'Names'}
                  </div>
                  <div className="text-[10px] font-bold opacity-75 truncate">
                    {(settings.showBuildingNames ?? true) ? 'ON' : 'OFF'}
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm shadow cursor-pointer transition"
          >
            {lang === 'ja' ? '完了' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
};
