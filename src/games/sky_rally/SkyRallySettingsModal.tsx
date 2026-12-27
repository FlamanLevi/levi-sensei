import React from 'react';
import { X, Compass, Layers, Sparkles, CloudSun, Timer, Radar } from 'lucide-react';
import {
  CLOUD_COVER_LIST,
  PRECIPITATION_LIST,
  TIME_OF_DAY_LIST,
} from '../suzuka_grand_prix/trackThemes';
import {
  coerceSkyWeatherChange,
  resolveSkyAtmosphereSettings,
  type SkyContentSource,
  type SkyFlightMode,
  type SkyGameSettings,
  type SkyPromptMode,
  type SkyScrambleRule,
} from './engine/types';

export interface SkyRallySettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: SkyGameSettings;
  onChange: (partial: Partial<SkyGameSettings>) => void;
  lang: 'en' | 'ja';
}

export const SkyRallySettingsModal: React.FC<SkyRallySettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onChange,
  lang,
}) => {
  if (!isOpen) return null;
  const isJa = lang === 'ja';
  const activeAtmo = resolveSkyAtmosphereSettings(settings);

  const flightModes: Array<{ id: SkyFlightMode; en: string; ja: string; subEn: string; subJa: string }> = [
    {
      id: 'CORRIDOR',
      en: 'Corridor Rally',
      ja: 'スカイハイウェイ',
      subEn: 'Star Fox on-rails gates ahead',
      subJa: '前方に並ぶリングをくぐる',
    },
    {
      id: 'ALL_RANGE',
      en: 'All-Range Scramble',
      ja: 'オールレンジ争奪戦',
      subEn: '360° town arena mad scramble',
      subJa: '360°の街でターゲットを探す',
    },
  ];

  const sources: Array<{ id: SkyContentSource; en: string; ja: string }> = [
    { id: 'VOCAB_UNIT', en: 'Active Unit Vocabulary', ja: '学習中の単元カード' },
    { id: 'TOWN_LANDMARKS', en: '3D Town Landmarks', ja: '3Dの街のたてもの' },
  ];

  const rules: Array<{ id: SkyScrambleRule; en: string; ja: string; descEn: string; descJa: string }> = [
    {
      id: 'CLOSING_WINDOW',
      en: 'First-Strike + 4s Window',
      ja: '1番のり＋4秒チャンス',
      descEn: '1st pilot triggers 4s golden grace window for classmates',
      descJa: '1番のり後、4秒以内ならみんなも得点！',
    },
    {
      id: 'SUDDEN_SNATCH',
      en: 'Sudden Snatch (1st Only)',
      ja: '早い者勝ち（1名のみ）',
      descEn: '1st pilot claims immediately & next word fires',
      descJa: '1番にくぐった人が即ゲット＆次の問題へ',
    },
    {
      id: 'PERSONAL_SCRAMBLE',
      en: 'Personal Targets (Anti-Follow)',
      ja: 'マイターゲット（各自別問題）',
      descEn: 'Shared sky & rings, different target per student',
      descJa: '同じ空でもターゲットが別！友だち任せ防止',
    },
  ];

  const promptModes: Array<{ id: SkyPromptMode; en: string; ja: string }> = [
    { id: 'AUDIO_EN_TO_PIC', en: 'Audio + Word → Picture Rings', ja: '音声＋英語 → イラストリング' },
    { id: 'AUDIO_ONLY_TO_PIC', en: 'Audio Only → Picture Rings', ja: '音声のみ → イラストリング' },
    { id: 'PIC_TO_WORD', en: 'Picture HUD → Word Rings', ja: 'イラスト → 英語リング' },
  ];

  const durations: Array<60 | 90 | 120 | 180> = [60, 90, 120, 180];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 select-none">
      <div className="w-full max-w-4xl max-h-[92dvh] rounded-3xl bg-white dark:bg-slate-900 border-2 border-sky-400/60 dark:border-sky-500/50 shadow-2xl flex flex-col overflow-hidden text-slate-900 dark:text-white">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white flex items-center justify-center shrink-0">
              <Compass className="w-5 h-5" />
            </div>
            <h2 className="font-black text-lg sm:text-xl truncate">
              {isJa ? (
                <>
                  フライト<ruby>設定<rt>せってい</rt></ruby>
                </>
              ) : (
                'Flight & Classroom Settings'
              )}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition shrink-0"
            aria-label="Close Settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Landscape 2-Column Body */}
        <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {/* LEFT COLUMN: Mode, Content & Scramble Rule */}
          <div className="space-y-4">
            {/* Flight Mode */}
            <div>
              <div className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5" />
                {isJa ? 'フライトモード' : 'Flight Mode'}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {flightModes.map((m) => {
                  const active = settings.flightMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onChange({ flightMode: m.id })}
                      className={`p-3 rounded-2xl border-2 text-left transition ${
                        active
                          ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-500 shadow'
                          : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:border-sky-300'
                      }`}
                    >
                      <div className="font-black text-sm">{isJa ? m.ja : m.en}</div>
                      <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                        {isJa ? m.subJa : m.subEn}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Content Source */}
            <div>
              <div className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                {isJa ? '出題内容' : 'Target Deck'}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {sources.map((s) => {
                  const active = settings.contentSource === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onChange({ contentSource: s.id })}
                      className={`px-3 py-2.5 rounded-xl border-2 font-black text-xs sm:text-sm transition ${
                        active
                          ? 'bg-indigo-600 text-white border-indigo-400 shadow'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {isJa ? s.ja : s.en}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* All-Range Scramble Rule */}
            <div>
              <div className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                {isJa ? 'オールレンジのルール' : 'All-Range Scramble Rule'}
              </div>
              <div className="space-y-1.5">
                {rules.map((r) => {
                  const active = settings.scrambleRule === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onChange({ scrambleRule: r.id })}
                      className={`w-full px-3 py-2 rounded-xl border-2 text-left transition ${
                        active
                          ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-500'
                          : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="font-black text-xs sm:text-sm">{isJa ? r.ja : r.en}</div>
                      <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        {isJa ? r.descJa : r.descEn}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Prompt Mode, Weather, Duration & Helpers */}
          <div className="space-y-4">
            {/* Prompt Mode */}
            <div>
              <div className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                {isJa ? 'クイズ形式' : 'Prompt Integrity Mode'}
              </div>
              <div className="space-y-1.5">
                {promptModes.map((pm) => {
                  const active = settings.promptMode === pm.id;
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => onChange({ promptMode: pm.id })}
                      className={`w-full px-3 py-2 rounded-xl border-2 font-black text-xs sm:text-sm text-left transition ${
                        active
                          ? 'bg-emerald-600 text-white border-emerald-400 shadow'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {isJa ? pm.ja : pm.en}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dynamic Time of Day, Cloud Cover & Precipitation (Suzuka Le Mans Engine) */}
            <div className="space-y-2">
              <div className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <CloudSun className="w-3.5 h-3.5" />
                {isJa ? '時間帯・雲量・天気' : 'Time of Day, Clouds & Weather'}
              </div>

              {/* Time of Day */}
              <div className="grid grid-cols-5 gap-1.5">
                {TIME_OF_DAY_LIST.map((tod) => {
                  const active = activeAtmo.timeOfDay === tod.id;
                  return (
                    <button
                      key={tod.id}
                      type="button"
                      onClick={() => onChange({ timeOfDay: tod.id })}
                      title={isJa ? tod.nameJa : tod.nameEn}
                      className={`py-1.5 px-1 rounded-xl border-2 font-black text-[10px] flex flex-col items-center gap-0.5 transition leading-tight ${
                        active
                          ? 'bg-indigo-600 text-white border-indigo-300 shadow'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <span className="text-sm leading-none">{tod.emoji}</span>
                      <span className="truncate w-full text-center">
                        {tod.id === 'LE_MANS_CYCLE'
                          ? isJa
                            ? '朝→夜'
                            : 'Dawn→Night'
                          : isJa
                          ? tod.shortJa
                          : tod.shortEn}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Cloud Cover */}
              <div className="grid grid-cols-3 gap-1.5">
                {CLOUD_COVER_LIST.map((cc) => {
                  const active = activeAtmo.cloudCover === cc.id;
                  return (
                    <button
                      key={cc.id}
                      type="button"
                      onClick={() =>
                        onChange(
                          coerceSkyWeatherChange(
                            {
                              cloudCover: activeAtmo.cloudCover,
                              precipitation: activeAtmo.precipitation,
                            },
                            { cloudCover: cc.id }
                          )
                        )
                      }
                      className={`py-1.5 px-2 rounded-xl border-2 font-black text-[11px] flex items-center justify-center gap-1 transition whitespace-nowrap ${
                        active
                          ? 'bg-sky-600 text-white border-sky-300 shadow'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <span>{cc.emoji}</span>
                      <span className="truncate">{isJa ? cc.shortJa : cc.shortEn}</span>
                    </button>
                  );
                })}
              </div>

              {/* Precipitation */}
              <div className="grid grid-cols-5 gap-1.5">
                {PRECIPITATION_LIST.map((pr) => {
                  const active = activeAtmo.precipitation === pr.id;
                  return (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() =>
                        onChange(
                          coerceSkyWeatherChange(
                            {
                              cloudCover: activeAtmo.cloudCover,
                              precipitation: activeAtmo.precipitation,
                            },
                            { precipitation: pr.id }
                          )
                        )
                      }
                      className={`py-1.5 px-1 rounded-xl border-2 font-black text-[10px] flex flex-col items-center gap-0.5 transition leading-tight ${
                        active
                          ? 'bg-cyan-600 text-white border-cyan-300 shadow'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <span className="text-sm leading-none">{pr.emoji}</span>
                      <span className="truncate w-full text-center">
                        {isJa ? pr.shortJa : pr.shortEn}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Flight Duration */}
            <div>
              <div className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1.5">
                <Timer className="w-3.5 h-3.5" />
                {isJa ? '制限時間' : 'Flight Timer'}
              </div>
              <div className="grid grid-cols-4 gap-2">
                {durations.map((d) => {
                  const active = settings.durationSec === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => onChange({ durationSec: d })}
                      className={`py-2 rounded-xl border-2 font-black text-sm transition ${
                        active
                          ? 'bg-sky-600 text-white border-sky-300 shadow'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {d}s
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Smart Toggles */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onChange({ persistentField: !settings.persistentField })}
                className={`p-2.5 rounded-xl border-2 text-left transition ${
                  settings.persistentField
                    ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-400'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                }`}
              >
                <div className="font-black text-xs">
                  {isJa ? '配置を記憶する' : 'Persistent Field'}
                </div>
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  {settings.persistentField
                    ? isJa
                      ? 'ON (空間メモリー)'
                      : 'ON (Spatial Memory)'
                    : isJa
                    ? 'OFF (毎回シャッフル)'
                    : 'OFF (Fresh Shuffle)'}
                </div>
              </button>

              <button
                type="button"
                onClick={() => onChange({ showRadarHint: !settings.showRadarHint })}
                className={`p-2.5 rounded-xl border-2 text-left transition ${
                  settings.showRadarHint
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                }`}
              >
                <div className="font-black text-xs flex items-center gap-1">
                  <Radar className="w-3.5 h-3.5" />
                  {isJa ? 'レーダーヒント' : 'Radar Hint'}
                </div>
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  {settings.showRadarHint
                    ? isJa
                      ? 'ON (やさしめ)'
                      : 'ON (Guided)'
                    : isJa
                    ? 'OFF (標準)'
                    : 'OFF (Standard)'}
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white font-black text-sm shadow-lg transition"
          >
            {isJa ? '完了' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
};
