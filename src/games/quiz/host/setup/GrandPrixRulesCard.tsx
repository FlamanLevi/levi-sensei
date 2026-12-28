import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Clock, Flag, SlidersHorizontal, Timer } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import {
  SuzukaTrackThemeSelection,
  SuzukaTimeOfDaySelection,
  SuzukaCloudCoverSelection,
  SuzukaPrecipitationSelection,
  TRACK_THEME_LIST,
  TIME_OF_DAY_LIST,
  CLOUD_COVER_LIST,
  PRECIPITATION_LIST,
  isPrecipitationSelectionAllowedForCloudCover,
} from '@/games/suzuka_grand_prix/trackThemes';
import {
  LOCKOUT_ADAPTIVE_SENTINEL,
  STANDARD_LOCKOUT_TIERS_SECONDS,
  getGradeScaledGraceDefaults,
  isAdaptiveLockoutSetting,
  sanitizeConfiguredLockoutSeconds,
  formatLockoutDurationNumber,
} from '../../core/quizEngine';
import { SprintModeType } from '../../types';

interface GrandPrixRulesCardProps {
  effectiveClassGrade?: number;
  sprintMode: SprintModeType;
  onSelectSprintMode: (mode: SprintModeType) => void;
  targetLaps3D: number;
  onSelectTargetLaps3D: (laps: number) => void;
  sprintGraceSeconds: number;
  onSelectSprintGraceSeconds: (sec: number) => void;
  sprintGraceThresholdPct: number;
  onSelectSprintGraceThresholdPct: (pct: number) => void;
  sprintTimeLimitSeconds: number;
  onSelectSprintTimeLimitSeconds: (sec: number) => void;
  wrongSpeedLossRatio: number;
  onSelectWrongSpeedLossRatio: (ratio: number) => void;
  wrongLockoutSeconds: number;
  onSelectWrongLockoutSeconds: (sec: number) => void;
  trackThemeSelection: SuzukaTrackThemeSelection;
  onSelectTrackThemeSelection: (selection: SuzukaTrackThemeSelection) => void;
  timeOfDaySelection: SuzukaTimeOfDaySelection;
  onSelectTimeOfDaySelection: (selection: SuzukaTimeOfDaySelection) => void;
  cloudCoverSelection: SuzukaCloudCoverSelection;
  onSelectCloudCoverSelection: (selection: SuzukaCloudCoverSelection) => void;
  precipitationSelection: SuzukaPrecipitationSelection;
  onSelectPrecipitationSelection: (selection: SuzukaPrecipitationSelection) => void;
}

export const GrandPrixRulesCard: React.FC<GrandPrixRulesCardProps> = ({
  effectiveClassGrade = 5,
  sprintMode,
  onSelectSprintMode,
  targetLaps3D,
  onSelectTargetLaps3D,
  sprintGraceSeconds,
  onSelectSprintGraceSeconds,
  sprintGraceThresholdPct,
  onSelectSprintGraceThresholdPct,
  sprintTimeLimitSeconds,
  onSelectSprintTimeLimitSeconds,
  wrongSpeedLossRatio,
  onSelectWrongSpeedLossRatio,
  wrongLockoutSeconds,
  onSelectWrongLockoutSeconds,
  trackThemeSelection,
  onSelectTrackThemeSelection,
  timeOfDaySelection,
  onSelectTimeOfDaySelection,
  cloudCoverSelection,
  onSelectCloudCoverSelection,
  precipitationSelection,
  onSelectPrecipitationSelection,
}) => {
  const { t, language } = useLanguage();
  const [isAdvancedOpen, setIsAdvancedOpen] = useState<boolean>(false);

  const gradeGraceRec = getGradeScaledGraceDefaults(effectiveClassGrade);
  const safeWrongLockoutSec = sanitizeConfiguredLockoutSeconds(wrongLockoutSeconds);
  const isAdaptiveLockout = isAdaptiveLockoutSetting(safeWrongLockoutSec);
  const wrongLockoutLabel = formatLockoutDurationNumber(safeWrongLockoutSec);

  const graceSummary =
    sprintMode === 'LAP_RACE'
      ? language === 'ja'
        ? `猶予 ${sprintGraceThresholdPct}%/${sprintGraceSeconds}秒`
        : `${sprintGraceThresholdPct}%/${sprintGraceSeconds}s Grace`
      : null;

  const penaltySummary =
    wrongSpeedLossRatio === 0
      ? language === 'ja' ? '減速なし' : 'No Slowdown'
      : wrongSpeedLossRatio === 0.33
      ? language === 'ja' ? '-1/3減速' : '-1/3 Speed'
      : `-${Math.round(wrongSpeedLossRatio * 100)}%`;

  const lockoutSummary = isAdaptiveLockout
    ? language === 'ja' ? '段階式ロック' : 'Adaptive Lock'
    : safeWrongLockoutSec === 0
    ? language === 'ja' ? 'ロックなし' : 'No Lockout'
    : `${wrongLockoutLabel}s`;

  const activeTod = TIME_OF_DAY_LIST.find((x) => x.id === timeOfDaySelection);
  const todSummary =
    timeOfDaySelection === 'RANDOM'
      ? language === 'ja' ? 'ランダム時間' : 'Random Time'
      : activeTod
      ? language === 'ja' ? activeTod.shortJa : activeTod.shortEn
      : 'Le Mans';

  const weatherSummary =
    cloudCoverSelection === 'RANDOM' && precipitationSelection === 'RANDOM'
      ? language === 'ja' ? 'ランダム天候' : 'Random Weather'
      : language === 'ja' ? 'カスタム天候' : 'Custom Weather';

  return (
    <div className="p-4 rounded-3xl bg-gradient-to-br from-emerald-50/85 to-teal-50/85 dark:from-emerald-950/30 dark:to-teal-950/30 border-2 border-emerald-300 dark:border-emerald-900/60 space-y-3.5 animate-in fade-in duration-150">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xl shrink-0">🏎️</span>
          <div className="min-w-0">
            <h4 className="text-xs font-black text-emerald-950 dark:text-emerald-200 uppercase tracking-wider truncate">
              {t('3D Suzuka Grand Prix Rules', '3D 鈴鹿グランプリ レース設定')}
            </h4>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
              {t(
                'Pick format, laps, and circuit biome — or open Advanced Tuning for penalties & weather.',
                'レース形式・周回数・サーキットを選ぶだけで即スタート！詳細ペナルティや天候も調整できます。'
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Essential Row 1: Sub-mode (Lap Race vs Time Trial) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => onSelectSprintMode('LAP_RACE')}
          className={`p-3 rounded-2xl border-2 text-left transition-all flex items-start gap-2.5 cursor-pointer ${
            sprintMode === 'LAP_RACE'
              ? 'border-emerald-500 bg-white dark:bg-slate-900 text-emerald-950 dark:text-emerald-100 shadow-sm ring-1 ring-emerald-400/40'
              : 'border-emerald-200/60 dark:border-emerald-900/40 text-slate-600 dark:text-slate-400 hover:bg-white/40 dark:hover:bg-slate-800/80'
          }`}
        >
          <div className={`p-1.5 rounded-lg shrink-0 ${sprintMode === 'LAP_RACE' ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}`}>
            <Flag size={16} />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-black block">{t('🏁 Circuit Lap Race (First to Finish)', '🏁 サーキット周回レース')}</span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">
              {t('Race a fixed number of 3D laps around Suzuka (2,567m per lap).', '鈴鹿サーキット（1周2,567m）を指定周回走破するレース。')}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectSprintMode('TIME_TRIAL')}
          className={`p-3 rounded-2xl border-2 text-left transition-all flex items-start gap-2.5 cursor-pointer ${
            sprintMode === 'TIME_TRIAL'
              ? 'border-emerald-500 bg-white dark:bg-slate-900 text-emerald-950 dark:text-emerald-100 shadow-sm ring-1 ring-emerald-400/40'
              : 'border-emerald-200/60 dark:border-emerald-900/40 text-slate-600 dark:text-slate-400 hover:bg-white/40 dark:hover:bg-slate-800/80'
          }`}
        >
          <div className={`p-1.5 rounded-lg shrink-0 ${sprintMode === 'TIME_TRIAL' ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}`}>
            <Timer size={16} />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-black block">{t('⏱️ Time Trial (Distance Battle)', '⏱️ タイムアタック (走行距離バトル)')}</span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">
              {t('Drive as far as possible before the countdown timer hits zero!', '制限時間内にどれだけ遠くまで走れるかを競うスプリント。')}
            </span>
          </div>
        </button>
      </div>

      {/* Essential Row 2 (2-Column Rhythm): Left = Laps / Time Limit, Right = Circuit Biome */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-0.5">
        {sprintMode === 'LAP_RACE' ? (
          <div>
            <span className="text-[11px] font-black text-slate-700 dark:text-slate-300 block mb-1.5">
              {t('Circuit Laps (1 Lap ≈ 60–90s)', 'サーキット周回数 (1周 約60〜90秒)')}
            </span>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {[1, 2, 3, 5, 10, 20].map((laps) => (
                <button
                  key={laps}
                  type="button"
                  onClick={() => onSelectTargetLaps3D(laps)}
                  className={`py-2.5 rounded-xl font-black text-xs border-2 transition-all cursor-pointer ${
                    targetLaps3D === laps
                      ? 'border-emerald-500 bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 shadow-xs ring-1 ring-emerald-400/40'
                      : 'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 hover:bg-white'
                  }`}
                >
                  {laps}{laps === 1 ? t(' Lap', '周') : t(' Laps', '周')}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div>
            <span className="text-[11px] font-black text-slate-700 dark:text-slate-300 block mb-1.5">
              {t('Race Time Limit', 'レース制限時間')}
            </span>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {[60, 90, 120, 180, 300, 600].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => onSelectSprintTimeLimitSeconds(sec)}
                  className={`py-2.5 rounded-xl font-black text-xs border-2 transition-all flex items-center justify-center gap-1 cursor-pointer ${
                    sprintTimeLimitSeconds === sec
                      ? 'border-emerald-500 bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 shadow-xs ring-1 ring-emerald-400/40'
                      : 'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 hover:bg-white'
                  }`}
                >
                  <Clock size={12} />
                  <span>{sec >= 60 ? `${sec / 60}${t('m', '分')}` : `${sec}${t('s', '秒')}`}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Circuit Biome Selector (Concise non-truncating cards) */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-black text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <span>🗺️</span>
              <span>{t('Circuit Biome', 'サーキットの地形')}</span>
            </span>
            <span className="text-[10px] font-black text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/60 px-2 py-0.5 rounded-full">
              {trackThemeSelection === 'RANDOM'
                ? t('🎲 Auto-Rotate', '🎲 ランダム')
                : t('Pinned Biome', '地形固定')}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={() => onSelectTrackThemeSelection('RANDOM')}
              className={`py-2 px-2 rounded-xl border-2 text-center transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                trackThemeSelection === 'RANDOM'
                  ? 'border-emerald-500 ring-2 ring-emerald-400/40 bg-white dark:bg-slate-900 text-emerald-950 dark:text-emerald-100 shadow-xs'
                  : 'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-800'
              }`}
            >
              <span className="text-base shrink-0 leading-none">🎲</span>
              <span className="text-xs font-black whitespace-nowrap">{t('Random', 'ランダム')}</span>
            </button>
            {TRACK_THEME_LIST.map((theme) => {
              const isSelected = trackThemeSelection === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => onSelectTrackThemeSelection(theme.id)}
                  className={`py-2 px-2 rounded-xl border-2 text-center transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    isSelected
                      ? `${theme.cardBorderSelected} ${theme.cardBgSelected} shadow-xs`
                      : 'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="text-base shrink-0 leading-none">{theme.emoji}</span>
                  <span className="text-xs font-black whitespace-nowrap">{t(theme.shortEn, theme.shortJa)}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Collapsible Advanced Race Tuning & Weather Drawer */}
      <div className="pt-2 border-t border-emerald-200/70 dark:border-emerald-900/50">
        <button
          type="button"
          onClick={() => setIsAdvancedOpen((prev) => !prev)}
          className="w-full px-3.5 py-2 rounded-2xl bg-white/75 dark:bg-slate-900/60 hover:bg-white dark:hover:bg-slate-900 border border-emerald-200 dark:border-emerald-800/80 flex items-center justify-between gap-2 transition-all cursor-pointer"
        >
          <div className="flex items-center gap-2 min-w-0">
            <SlidersHorizontal size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="text-xs font-black text-slate-800 dark:text-slate-200 whitespace-nowrap">
              {t('Advanced Race Tuning & Weather', '詳細ルール・天候設定')}
            </span>
            <span className="hidden sm:inline-block text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">
              {graceSummary ? `• ${graceSummary} ` : ''}• {penaltySummary} • {lockoutSummary} • {todSummary} • {weatherSummary}
            </span>
          </div>
          <span className="text-xs font-black text-emerald-700 dark:text-emerald-300 flex items-center gap-1 shrink-0 whitespace-nowrap">
            <span>{isAdvancedOpen ? t('Hide', '閉じる') : t('Customize', '詳細を開く')}</span>
            {isAdvancedOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </span>
        </button>

        {isAdvancedOpen && (
          <div className="mt-3 space-y-3.5 animate-in fade-in slide-in-from-top-1 duration-150">
            {/* Grace Timer & Grace Threshold (Lap Race only) */}
            {sprintMode === 'LAP_RACE' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-black text-slate-600 dark:text-slate-400">
                      {t('Podium Grace Countdown', '上位ゴール後の猶予タイマー')}
                    </span>
                    <span className="text-[10px] font-black text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/60 px-2 py-0.5 rounded-full">
                      {t(
                        `${gradeGraceRec.bandLabelEn}: ${gradeGraceRec.graceCountdownSeconds}s`,
                        `${gradeGraceRec.bandLabelJa}: ${gradeGraceRec.graceCountdownSeconds}秒`
                      )}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[10, 15, 20, 25].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => onSelectSprintGraceSeconds(sec)}
                        className={`py-2 rounded-xl font-black text-xs border transition-all flex items-center justify-center gap-1 cursor-pointer ${
                          sprintGraceSeconds === sec
                            ? 'border-emerald-500 bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-xs'
                            : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-white/50'
                        }`}
                      >
                        <Clock size={11} />
                        <span>
                          {sec}s{sec === gradeGraceRec.graceCountdownSeconds ? ' ⭐' : ''}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-black text-slate-600 dark:text-slate-400">
                      {t('Grace Trigger Threshold (% Finished)', '猶予タイマー開始ライン (ゴール割合)')}
                    </span>
                    <span className="text-[10px] font-black text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/60 px-2 py-0.5 rounded-full">
                      {t(
                        `${gradeGraceRec.bandLabelEn}: ${gradeGraceRec.graceFinisherThresholdPct}%`,
                        `${gradeGraceRec.bandLabelJa}: ${gradeGraceRec.graceFinisherThresholdPct}%`
                      )}
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {[10, 20, 30, 40, 50].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => onSelectSprintGraceThresholdPct(pct)}
                        className={`py-2 rounded-xl font-black text-xs border transition-all flex items-center justify-center cursor-pointer ${
                          sprintGraceThresholdPct === pct
                            ? 'border-emerald-500 bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-xs'
                            : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-white/50'
                        }`}
                      >
                        {pct}%{pct === gradeGraceRec.graceFinisherThresholdPct ? ' ⭐' : ''}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Incorrect Answer Speed Reduction & Answer Lockout */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-black text-slate-700 dark:text-slate-300">
                    {t('Incorrect Answer Speed Reduction', '誤答時のスピード減速率')}
                  </span>
                  <span className="text-[10px] font-black text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/60 px-2 py-0.5 rounded-full">
                    {wrongSpeedLossRatio === 0
                      ? t('No Slowdown', '減速なし')
                      : wrongSpeedLossRatio === 0.33
                        ? t('-1/3 Speed (Default)', '-1/3 減速 (標準)')
                        : wrongSpeedLossRatio === 1
                          ? t('Full Stop (-100%)', '完全停止 (-100%)')
                          : `-${Math.round(wrongSpeedLossRatio * 100)}%`}
                  </span>
                </div>
                <div className="grid grid-cols-6 gap-1">
                  {[
                    { val: 0, label: '0%', sub: t('None', 'なし') },
                    { val: 0.25, label: '-25%', sub: '1/4' },
                    { val: 0.33, label: '-33%', sub: '1/3 ⭐' },
                    { val: 0.5, label: '-50%', sub: '1/2' },
                    { val: 0.75, label: '-75%', sub: '3/4' },
                    { val: 1.0, label: '-100%', sub: t('Stop', '停止') },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => onSelectWrongSpeedLossRatio(opt.val)}
                      className={`py-1.5 px-1 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center ${
                        Math.abs(wrongSpeedLossRatio - opt.val) < 0.02
                          ? 'border-emerald-500 bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 shadow-xs ring-1 ring-emerald-400/40 font-black'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-white/50 font-bold'
                      }`}
                    >
                      <span className="text-xs leading-tight">{opt.label}</span>
                      <span className="text-[10px] opacity-80 leading-tight">{opt.sub}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-black text-slate-700 dark:text-slate-300">
                    {t('Incorrect Answer Lockout', '誤答時の回答ロック時間')}
                  </span>
                  <span className="text-[10px] font-black text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/60 px-2 py-0.5 rounded-full">
                    {isAdaptiveLockout
                      ? t('Adaptive: 1→2→4s ⭐', '段階式: 1→2→4秒 ⭐')
                      : safeWrongLockoutSec === 0
                        ? t('No Lockout (0s)', 'ロックなし (0秒)')
                        : `${wrongLockoutLabel}s`}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {STANDARD_LOCKOUT_TIERS_SECONDS.map((tierSec) => {
                    const isSelected = isAdaptiveLockout
                      ? tierSec === LOCKOUT_ADAPTIVE_SENTINEL
                      : tierSec !== LOCKOUT_ADAPTIVE_SENTINEL && Math.abs(safeWrongLockoutSec - tierSec) < 0.05;
                    const label =
                      tierSec === LOCKOUT_ADAPTIVE_SENTINEL
                        ? t('Adaptive', '段階式')
                        : tierSec === 0
                          ? t('None', 'なし')
                          : `${tierSec.toFixed(1)}s`;
                    const sub =
                      tierSec === LOCKOUT_ADAPTIVE_SENTINEL
                        ? t('1→2→4s ⭐', '1→2→4秒 ⭐')
                        : tierSec === 0
                          ? t('0s', '0秒')
                          : tierSec === 1.0
                            ? t('Quick', '短め')
                            : tierSec === 2.0
                              ? t('Firm', '標準')
                              : t('Strict', '長め');
                    return (
                      <button
                        key={tierSec}
                        type="button"
                        onClick={() => onSelectWrongLockoutSeconds(tierSec)}
                        className={`py-1.5 px-1 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center ${
                          isSelected
                            ? 'border-emerald-500 bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 shadow-xs ring-1 ring-emerald-400/40 font-black'
                            : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-white/50 font-bold'
                        }`}
                      >
                        <span className="text-xs leading-tight whitespace-nowrap">{label}</span>
                        <span className="text-[10px] opacity-80 leading-tight whitespace-nowrap">{sub}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Time of Day (Le Mans 24h) + Cloud Cover + Precipitation */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-black text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <span>🌅</span>
                    <span>{t('Time of Day & 24h Le Mans Cycle', '時間帯・ル・マン24時間サイクル')}</span>
                  </span>
                  <span className="text-[10px] font-black text-amber-800 dark:text-amber-300 bg-amber-100 dark:bg-amber-900/50 px-2 py-0.5 rounded-full">
                    {timeOfDaySelection === 'LE_MANS_CYCLE'
                      ? t('⏱️ 0:00 → 24:00 / Lap', '⏱️ 1周24時間 (0:00→24:00)')
                      : timeOfDaySelection === 'RANDOM'
                      ? t('🎲 Random', '🎲 ランダム')
                      : t('Fixed', '時刻固定')}
                  </span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSelectTimeOfDaySelection('RANDOM')}
                    className={`py-1.5 px-1 rounded-xl border-2 text-center transition-all cursor-pointer flex flex-col items-center justify-center ${
                      timeOfDaySelection === 'RANDOM'
                        ? 'border-emerald-500 ring-1 ring-emerald-400/40 bg-white dark:bg-slate-900 text-emerald-950 dark:text-emerald-100 font-black shadow-xs'
                        : 'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-800 font-bold'
                    }`}
                  >
                    <span className="text-sm leading-none">🎲</span>
                    <span className="text-[10px] leading-tight mt-0.5 truncate max-w-full">{t('Random', 'ランダム')}</span>
                  </button>
                  {TIME_OF_DAY_LIST.map((tod) => {
                    const isSelected = timeOfDaySelection === tod.id;
                    const isLeMans = tod.id === 'LE_MANS_CYCLE';
                    return (
                      <button
                        key={tod.id}
                        type="button"
                        onClick={() => onSelectTimeOfDaySelection(tod.id)}
                        className={`py-1.5 px-1 rounded-xl border-2 text-center transition-all cursor-pointer flex flex-col items-center justify-center ${
                          isSelected
                            ? isLeMans
                              ? 'border-amber-500 ring-2 ring-amber-400/40 bg-amber-50 dark:bg-amber-950/60 text-amber-950 dark:text-amber-100 font-black shadow-xs'
                              : 'border-emerald-500 ring-1 ring-emerald-400/40 bg-white dark:bg-slate-900 text-emerald-950 dark:text-emerald-100 font-black shadow-xs'
                            : 'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-800 font-bold'
                        }`}
                      >
                        <span className="text-sm leading-none">{tod.emoji}</span>
                        <span className="text-[10px] leading-tight mt-0.5 truncate max-w-full">
                          {t(tod.shortEn, tod.shortJa)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-black text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <span>⛅</span>
                    <span>{t('Cloud Cover', '雲の量 (空模様)')}</span>
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSelectCloudCoverSelection('RANDOM')}
                    className={`py-1.5 px-2 rounded-xl border-2 text-center transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      cloudCoverSelection === 'RANDOM'
                        ? 'border-emerald-500 ring-1 ring-emerald-400/40 bg-white dark:bg-slate-900 text-emerald-950 dark:text-emerald-100 font-black shadow-xs'
                        : 'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-800 font-bold'
                    }`}
                  >
                    <span className="text-sm leading-none">🎲</span>
                    <span className="text-[11px] truncate">{t('Random', 'ランダム')}</span>
                  </button>
                  {CLOUD_COVER_LIST.map((cc) => {
                    const isSelected = cloudCoverSelection === cc.id;
                    return (
                      <button
                        key={cc.id}
                        type="button"
                        onClick={() => onSelectCloudCoverSelection(cc.id)}
                        className={`py-1.5 px-2 rounded-xl border-2 text-center transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                          isSelected
                            ? 'border-emerald-500 ring-1 ring-emerald-400/40 bg-white dark:bg-slate-900 text-emerald-950 dark:text-emerald-100 font-black shadow-xs'
                            : 'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-800 font-bold'
                        }`}
                      >
                        <span className="text-sm leading-none">{cc.emoji}</span>
                        <span className="text-[11px] truncate">{t(cc.shortEn, cc.shortJa)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Precipitation Selector (Gated by Cloud Cover) */}
            {(() => {
              const isRandomPrecipAllowed = isPrecipitationSelectionAllowedForCloudCover(
                'RANDOM',
                cloudCoverSelection
              );
              return (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[11px] font-black text-slate-700 dark:text-slate-300 flex items-center gap-1.5 shrink-0">
                      <span>🌧️</span>
                      <span>{t('Precipitation (Rain / Snow)', '降水エフェクト (雨・雪)')}</span>
                    </span>
                    <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 truncate">
                      {cloudCoverSelection === 'CLEAR'
                        ? t('Clear sky: Dry only', '快晴はドライ限定')
                        : cloudCoverSelection === 'PARTLY_CLOUDY'
                          ? t('Partly cloudy: Light rain/snow max', '晴れ時々くもりは小雨・小雪まで')
                          : t('All rain & snow options unlocked!', 'すべての雨・雪が選択可能！')}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                    <button
                      type="button"
                      disabled={!isRandomPrecipAllowed}
                      onClick={() => isRandomPrecipAllowed && onSelectPrecipitationSelection('RANDOM')}
                      title={
                        !isRandomPrecipAllowed
                          ? (t(
                              'Only Dry / None is available under Clear Sky',
                              '快晴のときは「なし(ドライ)」のみ選択できます'
                            ) as string)
                          : undefined
                      }
                      className={`py-1.5 px-1 rounded-xl border-2 text-center transition-all flex flex-col items-center justify-center ${
                        precipitationSelection === 'RANDOM' && isRandomPrecipAllowed
                          ? 'border-emerald-500 ring-1 ring-emerald-400/40 bg-white dark:bg-slate-900 text-emerald-950 dark:text-emerald-100 font-black shadow-xs cursor-pointer'
                          : !isRandomPrecipAllowed
                            ? 'border-slate-200/70 dark:border-slate-800/70 bg-slate-100/70 dark:bg-slate-900/30 text-slate-400 dark:text-slate-600 font-bold opacity-40 cursor-not-allowed'
                            : 'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-800 font-bold cursor-pointer'
                      }`}
                    >
                      <span className="text-sm leading-none">🎲</span>
                      <span className="text-[10px] leading-tight mt-0.5 truncate max-w-full">
                        {t('Random', 'ランダム')}
                      </span>
                    </button>
                    {PRECIPITATION_LIST.map((pr) => {
                      const isAllowed = isPrecipitationSelectionAllowedForCloudCover(
                        pr.id,
                        cloudCoverSelection
                      );
                      const isSelected = precipitationSelection === pr.id;
                      return (
                        <button
                          key={pr.id}
                          type="button"
                          disabled={!isAllowed}
                          onClick={() => isAllowed && onSelectPrecipitationSelection(pr.id)}
                          title={
                            !isAllowed
                              ? (cloudCoverSelection === 'CLEAR'
                                  ? t(
                                      'Only Dry / None is available under Clear Sky',
                                      '快晴のときは「なし(ドライ)」のみ選択できます'
                                    )
                                  : t(
                                      'Select Overcast clouds to unlock Heavy Rain / Blizzard',
                                      '曇天(オーバーキャスト)で選択できます'
                                    )) as string
                              : undefined
                          }
                          className={`py-1.5 px-1 rounded-xl border-2 text-center transition-all flex flex-col items-center justify-center ${
                            isSelected
                              ? 'border-emerald-500 ring-1 ring-emerald-400/40 bg-white dark:bg-slate-900 text-emerald-950 dark:text-emerald-100 font-black shadow-xs cursor-pointer'
                              : !isAllowed
                                ? 'border-slate-200/70 dark:border-slate-800/70 bg-slate-100/70 dark:bg-slate-900/30 text-slate-400 dark:text-slate-600 font-bold opacity-40 cursor-not-allowed'
                                : 'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-800 font-bold cursor-pointer'
                          }`}
                        >
                          <span className="text-sm leading-none">{pr.emoji}</span>
                          <span className="text-[10px] leading-tight mt-0.5 truncate max-w-full">
                            {t(pr.shortEn, pr.shortJa)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>
    </div>
  );
};
