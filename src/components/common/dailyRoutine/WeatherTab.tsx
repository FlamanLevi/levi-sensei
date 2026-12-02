import React, { useState } from 'react';
import {
  MapPin,
  RefreshCw,
  Check,
  Volume2,
  Eye,
  EyeOff,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  HelpCircle,
} from 'lucide-react';
import {
  PRECIPITATION_CONDITIONS,
  PrecipitationCondition,
  SKY_CONDITIONS,
  SkyCondition,
  SkyOption,
  TEMPERATURE_OPTIONS,
  TemperatureFeel,
  formatAssetUrl,
  getTempCardImage,
  getWeatherCardImage,
} from './routineData';
import { CurriculumPacingResult, TextbookPreference } from './routinePacing';
import { SchoolId } from '@/types/roster';

interface WeatherTabProps {
  t: (en: React.ReactNode, ja: React.ReactNode) => React.ReactNode;
  textLang: 'en' | 'ja';
  textbookPref: TextbookPreference;
  activeSchool: SchoolId;
  pacing: CurriculumPacingResult;
  skyCondition: SkyCondition;
  precipitation: PrecipitationCondition;
  isWindy: boolean;
  temperatureFeel: TemperatureFeel;
  cloudCoverPct: number;
  liveTemp: number | null;
  isFetchingWeather: boolean;
  weatherError: string | null;
  weatherSource: 'live' | 'manual';
  weatherRevealed: boolean;
  setWeatherRevealed: (v: boolean) => void;
  activeSky: SkyOption;
  weatherDescriptorWords: { en: string; jaRuby: React.ReactNode; jaStr: string; color: string }[];
  japaneseWeatherRuby: React.ReactNode;
  onFetchWeather: () => void;
  onScrubCloudCover: (pct: number) => void;
  onSelectSky: (skyId: SkyCondition) => void;
  onSelectPrecipitation: (precipId: PrecipitationCondition) => void;
  onToggleWind: () => void;
  onSelectTemperature: (temp: TemperatureFeel) => void;
  onSpeakWeather: () => void;
  onPrevTab: () => void;
  onFinish: () => void;
  playPop: () => void;
}

export const WeatherTab: React.FC<WeatherTabProps> = ({
  t,
  textLang,
  textbookPref,
  activeSchool,
  pacing,
  skyCondition,
  precipitation,
  isWindy,
  temperatureFeel,
  cloudCoverPct,
  liveTemp,
  isFetchingWeather,
  weatherError,
  weatherSource,
  weatherRevealed,
  setWeatherRevealed,
  activeSky,
  weatherDescriptorWords,
  japaneseWeatherRuby,
  onFetchWeather,
  onScrubCloudCover,
  onSelectSky,
  onSelectPrecipitation,
  onToggleWind,
  onSelectTemperature,
  onSpeakWeather,
  onPrevTab,
  onFinish,
  playPop,
}) => {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [showCloudMeter, setShowCloudMeter] = useState<boolean>(
    pacing.effectiveGrade === 'G5' || pacing.effectiveGrade === 'G6'
  );

  const weatherCardPath = getWeatherCardImage(precipitation, skyCondition, textbookPref);
  const weatherCardUrl = formatAssetUrl(weatherCardPath);
  const weatherImgKey = `w-${textbookPref}-${weatherCardPath}`;

  const tempCardPath = getTempCardImage(temperatureFeel, textbookPref);
  const tempCardUrl = formatAssetUrl(tempCardPath);
  const tempImgKey = `t-${textbookPref}-${tempCardPath}`;

  const activeTempOpt = TEMPERATURE_OPTIONS.find((opt) => opt.id === temperatureFeel) || TEMPERATURE_OPTIONS[2];

  const schoolDisplay =
    activeSchool === 'toyogaoka'
      ? t(
          'Toyogaoka Elementary (Tama, Tokyo)',
          <>
            <ruby>豊ヶ丘小学校<rt>とよがおかしょうがっこう</rt></ruby>（<ruby>多摩市<rt>たまし</rt></ruby>）
          </>
        )
      : t(
          'Futakotamagawa Elementary (Setagaya, Tokyo)',
          <>
            <ruby>二子玉川小学校<rt>ふたこたまがわしょうがっこう</rt></ruby>（<ruby>世田谷区<rt>せたがやく</rt></ruby>）
          </>
        );

  return (
    <div className="flex-1 min-h-0 flex flex-col justify-between gap-2 sm:gap-2.5">
      {/* Weather Source & Location Toolbar */}
      <div className="flex items-center justify-between flex-nowrap overflow-x-auto no-scrollbar gap-2 bg-white dark:bg-slate-900 px-3 py-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs shrink-0">
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-blue-50 dark:bg-blue-950/80 border border-blue-200 dark:border-blue-800 text-xs font-black text-blue-700 dark:text-blue-300 whitespace-nowrap">
            <MapPin size={13} className="text-blue-500 shrink-0" />
            <span>{schoolDisplay}</span>
          </div>

          <button
            onClick={onFetchWeather}
            disabled={isFetchingWeather}
            className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-black text-xs flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw size={12} className={isFetchingWeather ? 'animate-spin' : ''} />
            <span>{t('Poll Live Weather', <>最新の天気を取得</>)}</span>
          </button>

          <button
            onClick={() => {
              playPop();
              setShowCloudMeter((prev) => !prev);
            }}
            className="px-2.5 py-1 rounded-xl bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/60 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 font-black text-xs flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>🌈 {t('Cloud Meter', <>雲量メーター</>)}</span>
            {showCloudMeter ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
          {liveTemp !== null && (
            <div className="text-xs font-black text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-xl whitespace-nowrap">
              🌡️ {liveTemp}°C • ☁️ {cloudCoverPct}%
            </div>
          )}

          {weatherError ? (
            <span className="text-rose-600 dark:text-rose-400 text-xs font-black flex items-center gap-1">
              <AlertCircle size={13} />
              <span>{t('Offline / Manual', <>オフライン（手動）</>)}</span>
            </span>
          ) : weatherSource === 'live' ? (
            <span className="text-emerald-600 dark:text-emerald-400 text-xs font-black flex items-center gap-1">
              <Check size={14} /> {t('Live API', <>ライブ気象</>)}
            </span>
          ) : (
            <span className="text-amber-600 dark:text-amber-400 text-xs font-black flex items-center gap-1">
              {t('🪟 Window Mode', <>🪟 窓モード</>)}
            </span>
          )}

          <button
            onClick={() => {
              playPop();
              setWeatherRevealed(!weatherRevealed);
            }}
            className={`px-3 py-1 rounded-xl font-black text-xs flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              weatherRevealed
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200'
                : 'bg-amber-400 text-slate-950 hover:bg-amber-300 shadow-xs'
            }`}
          >
            {weatherRevealed ? <EyeOff size={13} /> : <Eye size={13} />}
            <span>{weatherRevealed ? t('Hide Answer', <>答えをかくす</>) : t('Reveal Answer', <>答えを表示</>)}</span>
          </button>
        </div>
      </div>

      {/* Collapsible & Interactive Dual Sky Gauge (JMA vs WMO) */}
      {showCloudMeter && (
        <div className="bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-3.5 shadow-sm flex flex-col gap-1.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xl shrink-0">🌈</span>
              <div className="min-w-0">
                <h3 className="text-xs sm:text-sm font-black text-slate-800 dark:text-white truncate">
                  {t(
                    'Interactive Cloud Cover Meter: Japan (JMA) vs Western (WMO)',
                    <>
                      <ruby>雲量<rt>うんりょう</rt></ruby>メーター：<ruby>日本<rt>にほん</rt></ruby>（<ruby>気象庁<rt>きしょうちょう</rt></ruby>）vs <ruby>国際基準<rt>こくさいきじゅん</rt></ruby>
                    </>
                  )}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {t(
                    'Drag the slider! In Japan, 10–80% cloud is still "晴れ", while English uses 5 gradations.',
                    <>
                      スライダーを動かしてみよう！<ruby>日本<rt>にほん</rt></ruby>では<ruby>雲<rt>くも</rt></ruby>が8割でも「<ruby>晴<rt>は</rt></ruby>れ」、<ruby>英語<rt>えいご</rt></ruby>では5段階に分かれます。
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="text-right shrink-0">
              <span className="text-xs font-black text-slate-500 dark:text-slate-400">
                {t('Cloud Cover:', <>雲量：</>)}
              </span>
              <span className="ml-1 text-sm sm:text-base font-black text-blue-600 dark:text-blue-400 font-mono">
                {cloudCoverPct}%
              </span>
            </div>
          </div>

          {/* Interactive Radio Tuner Cassette */}
          <div className="flex flex-col gap-1 pt-0.5">
            <div className="flex items-center justify-between text-xs font-black text-slate-500 dark:text-slate-400 px-1">
              <div className="flex items-center gap-1.5">
                <span className="px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 font-bold border border-amber-200 dark:border-amber-800">
                  {t('JMA • Japan', <>気象庁</>)}
                </span>
                <span className="text-amber-600 dark:text-amber-400 font-black">
                  {t('10%–80% = 晴れ (Hare)', <>10%〜80% = <ruby>晴<rt>は</rt></ruby>れ</>)}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-sky-600 dark:text-sky-400 font-black">
                  {t('Sunny ➔ Overcast', <>快晴 ➔ 曇り</>)}
                </span>
                <span className="px-1.5 py-0.5 rounded-md bg-sky-100 dark:bg-sky-950/80 text-sky-800 dark:text-sky-300 font-bold border border-sky-200 dark:border-sky-800">
                  {t('WMO • Int’l', <>国際</>)}
                </span>
              </div>
            </div>

            <div className="relative rounded-2xl border-2 border-slate-300 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-950/50 pt-7 pb-1.5 px-1 shadow-inner flex flex-col gap-1">
              {/* Interactive Transparent Range Slider */}
              <input
                type="range"
                min={0}
                max={100}
                value={cloudCoverPct}
                onChange={(e) => onScrubCloudCover(Number(e.target.value))}
                aria-label="Cloud cover percentage"
                className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-30"
              />

              {/* Radio Dial Tuning Needle */}
              <div
                className="absolute top-1 bottom-1.5 z-20 transition-all duration-150 pointer-events-none flex flex-col items-center"
                style={{ left: `${Math.min(Math.max(cloudCoverPct, 2), 98)}%`, transform: 'translateX(-50%)' }}
              >
                <div className="px-1.5 py-0.5 rounded-md bg-amber-500 text-white font-mono text-[10px] font-black shadow-md border border-amber-300 dark:border-amber-200 whitespace-nowrap leading-none flex items-center gap-0.5">
                  <span>{cloudCoverPct}%</span>
                  <span>▼</span>
                </div>
                <div className="w-[2px] flex-1 bg-amber-400 dark:bg-amber-300 shadow-[0_0_6px_rgba(251,191,36,0.9)] rounded-full mt-0.5" />
                <div className="w-2 h-1 bg-amber-500 rounded-full mt-0.5 shadow-xs" />
              </div>

              {/* Track 1: Japanese System (0-10%, 10-80%, 80-100%) */}
              <div className="relative z-10 flex rounded-xl overflow-hidden border border-slate-200/80 dark:border-slate-700/80 text-xs font-black shadow-xs">
                <div className="w-[10%] bg-amber-100/95 dark:bg-amber-950/80 text-amber-800 dark:text-amber-200 py-1 px-0.5 text-center border-r border-slate-300/80 dark:border-slate-700 truncate">
                  {t('快晴', <>快晴</>)}
                </div>
                <div className="w-[70%] bg-amber-200/95 dark:bg-amber-900/70 text-amber-950 dark:text-amber-100 py-1 px-1 text-center border-r border-slate-300/80 dark:border-slate-700 flex items-center justify-center gap-1 truncate">
                  ☀️ {t('晴れ Hare (10%–80%)', <>晴れ (10%〜80%・雲量2〜8割)</>)}
                </div>
                <div className="w-[20%] bg-slate-200/95 dark:bg-slate-800/90 text-slate-800 dark:text-slate-200 py-1 px-0.5 text-center truncate">
                  ☁️ {t('曇り (80–100%)', <>曇り (80–100%)</>)}
                </div>
              </div>

              {/* Track 2: Western WMO System (0-10%, 10-30%, 30-60%, 60-85%, 85-100%) */}
              <div className="relative z-10 flex rounded-xl overflow-hidden border border-slate-200/80 dark:border-slate-700/80 text-xs font-black shadow-xs">
                <div className="w-[10%] bg-sky-100/95 dark:bg-sky-950/80 text-sky-800 dark:text-sky-200 py-1 px-0.5 text-center border-r border-slate-300/80 dark:border-slate-700 truncate">
                  Sunny
                </div>
                <div className="w-[20%] bg-sky-200/95 dark:bg-sky-900/70 text-sky-900 dark:text-sky-100 py-1 px-0.5 text-center border-r border-slate-300/80 dark:border-slate-700 truncate">
                  Mostly Sunny
                </div>
                <div className="w-[30%] bg-blue-100/95 dark:bg-blue-950/80 text-blue-800 dark:text-blue-200 py-1 px-0.5 text-center border-r border-slate-300/80 dark:border-slate-700 truncate">
                  Partly Cloudy
                </div>
                <div className="w-[25%] bg-indigo-100/95 dark:bg-indigo-950/80 text-indigo-800 dark:text-indigo-200 py-1 px-0.5 text-center border-r border-slate-300/80 dark:border-slate-700 truncate">
                  Mostly Cloudy
                </div>
                <div className="w-[15%] bg-slate-300/95 dark:bg-slate-700/80 text-slate-900 dark:text-white py-1 px-0.5 text-center truncate">
                  Overcast
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main 2-Wing Stage: Controls (2 cols) + Hero Dialogue & Flashcards (1 col) */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-3 gap-2.5 sm:gap-3 items-stretch">
        {/* Left: Weather Matrix */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-4 shadow-xs flex flex-col justify-between gap-2">
          <div>
            {/* Group 1: Sky & Cloud Cover */}
            <div className="flex items-center justify-between text-xs font-black text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              <span>{t('1. Sky & Cloud Cover', <>1. 空・くも（5段階）</>)}</span>
              <span className="text-xs text-slate-500 dark:text-slate-400 lowercase font-bold">
                {t('syncs with cloud meter', <>雲量メーターと連動</>)}
              </span>
            </div>

            <div className="grid grid-cols-5 gap-1.5 mb-2.5">
              {SKY_CONDITIONS.map((s) => {
                const active = skyCondition === s.id;
                return (
                  <button
                    key={s.id}
                    onClick={() => onSelectSky(s.id)}
                    className={`min-h-[76px] py-1.5 px-1 rounded-xl border-2 flex flex-col items-center justify-center text-center gap-0.5 transition-all cursor-pointer ${
                      active
                        ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/60 shadow-sm scale-[1.02]'
                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 bg-slate-50 dark:bg-slate-800/80'
                    }`}
                  >
                    <span className="text-2xl leading-none">{s.emoji}</span>
                    <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white capitalize leading-tight">
                      {s.en}
                    </span>
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300 leading-none">
                      {s.jaRuby}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Group 2: Precipitation & Wind Combined Row */}
            <div className="flex items-center justify-between gap-2 p-2 bg-slate-100/80 dark:bg-slate-800/70 rounded-xl border border-slate-200/80 dark:border-slate-700/80 mb-2.5 flex-nowrap overflow-x-auto no-scrollbar">
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs font-black text-slate-600 dark:text-slate-300 shrink-0 whitespace-nowrap">
                  {t('2. Rain / Snow:', <>2. 雨・雪：</>)}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  {PRECIPITATION_CONDITIONS.map((p) => {
                    const active = precipitation === p.id;
                    return (
                      <button
                        key={p.id}
                        onClick={() => onSelectPrecipitation(p.id)}
                        className={`h-9 px-3 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap leading-none shrink-0 ${
                          active
                            ? p.id === 'snowy'
                              ? 'bg-sky-500 text-white shadow-xs'
                              : p.id === 'rainy'
                              ? 'bg-blue-600 text-white shadow-xs'
                              : 'bg-slate-700 text-white shadow-xs'
                            : 'bg-white dark:bg-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-600'
                        }`}
                      >
                        <span>{p.emoji}</span>
                        <span>
                          {p.id === 'none'
                            ? textLang === 'ja'
                              ? 'Dry (なし)'
                              : 'Dry'
                            : textLang === 'ja'
                            ? `${p.labelEn} (${p.ja})`
                            : p.labelEn}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="h-6 w-[1px] bg-slate-300 dark:bg-slate-600 shrink-0" />

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs font-black text-slate-600 dark:text-slate-300 shrink-0 whitespace-nowrap">
                  {t('3. Wind:', <>3. 風：</>)}
                </span>
                <button
                  onClick={onToggleWind}
                  className={`h-9 px-3 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs leading-none whitespace-nowrap shrink-0 ${
                    isWindy
                      ? 'bg-cyan-500 hover:bg-cyan-400 text-white scale-[1.02]'
                      : 'bg-white dark:bg-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-600'
                  }`}
                >
                  <span>💨</span>
                  <span>{textLang === 'ja' ? 'Windy (風)' : 'Windy'}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded font-mono leading-none ${
                      isWindy ? 'bg-white/30 text-white' : 'bg-slate-200 dark:bg-slate-600 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {isWindy ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Group 3: Temperature Feeling Pills */}
          <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex-nowrap overflow-x-auto no-scrollbar">
            <span className="text-xs font-black text-slate-600 dark:text-slate-300 shrink-0 whitespace-nowrap">
              {t('4. Temp:', <>4. 気温：</>)}
            </span>

            <div className="flex-1 grid grid-cols-4 gap-1.5 min-w-[340px]">
              {TEMPERATURE_OPTIONS.map((temp) => {
                const active = temperatureFeel === temp.id;
                return (
                  <button
                    key={temp.id}
                    onClick={() => onSelectTemperature(temp.id)}
                    className={`h-10 px-2 rounded-xl font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer leading-none whitespace-nowrap ${
                      active
                        ? `${temp.color} text-white shadow-sm`
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <span>{temp.icon}</span>
                    <span className="capitalize">{temp.en}</span>
                    <span className="text-xs opacity-90">({temp.jaRuby})</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Hero Weather Dialogue & Dual Flashcard Stage */}
        <div className="bg-gradient-to-br from-blue-600 to-indigo-700 rounded-2xl p-3 sm:p-4 text-white shadow-md flex flex-col justify-between items-center gap-2">
          {/* Question Header (Always Visible) */}
          <div className="w-full bg-black/20 rounded-2xl py-2.5 px-3 border border-white/20 text-center">
            <p className="text-sm sm:text-base font-black text-blue-100 leading-tight">
              &ldquo;How&apos;s the weather today?&rdquo;
              {textLang === 'ja' && (
                <span className="block text-xs font-bold text-blue-200/90 mt-0.5">
                  （<ruby>今日<rt>きょう</rt></ruby>の<ruby>天気<rt>てんき</rt></ruby>はどうですか？）
                </span>
              )}
            </p>

            {weatherRevealed ? (
              <>
                <p className="text-xl sm:text-2xl font-black text-white font-sans leading-tight mt-1.5">
                  &ldquo;It&apos;s{' '}
                  {weatherDescriptorWords.map((desc, idx) => (
                    <React.Fragment key={desc.en}>
                      <span className={`${desc.color} underline underline-offset-4 font-black`}>
                        {desc.en}
                      </span>
                      {idx < weatherDescriptorWords.length - 1 ? ', ' : ''}
                    </React.Fragment>
                  ))}
                  {weatherDescriptorWords.length > 1 ? ', and ' : ' and '}
                  <span className="text-cyan-200 underline underline-offset-4 font-black">
                    {temperatureFeel}
                  </span>
                  .&rdquo;
                </p>

                {textLang === 'ja' && (
                  <div className="text-xs sm:text-sm font-bold text-amber-200 mt-2 border-t border-white/20 pt-1.5 leading-snug">
                    「{japaneseWeatherRuby}」
                  </div>
                )}
              </>
            ) : (
              <button
                onClick={() => {
                  playPop();
                  setWeatherRevealed(true);
                }}
                className="mt-2.5 w-full py-2.5 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm sm:text-base shadow-md transition-all hover:scale-[1.02] active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Eye size={18} />
                <span>{t('Tap to Reveal Weather!', <>タップして天気を表示！</>)}</span>
              </button>
            )}
          </div>

          {/* Dual Textbook Flashcards (Weather + Temperature) or Mystery Card */}
          <div className="flex-1 w-full flex items-center justify-center gap-3 py-1 min-h-0">
            {weatherRevealed ? (
              <>
                {/* Weather / Sky Card */}
                <div className="flex flex-col items-center gap-1">
                  <div className="w-24 h-24 sm:w-28 sm:h-28 bg-white rounded-2xl overflow-hidden p-1.5 shadow-lg border-3 border-white/60 flex items-center justify-center transition-all hover:scale-105">
                    {weatherCardUrl && !failedImages[weatherImgKey] ? (
                      <img
                        src={weatherCardUrl}
                        alt={activeSky.en}
                        onError={() => setFailedImages((prev) => ({ ...prev, [weatherImgKey]: true }))}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <span className="text-5xl">{activeSky.emoji}</span>
                    )}
                  </div>
                  <span className="text-xs font-black text-blue-100 capitalize">
                    {precipitation !== 'none' ? precipitation : activeSky.en}
                  </span>
                </div>

                {/* Temperature Card */}
                <div className="flex flex-col items-center gap-1">
                  <div className="w-24 h-24 sm:w-28 sm:h-28 bg-white rounded-2xl overflow-hidden p-1.5 shadow-lg border-3 border-white/60 flex items-center justify-center transition-all hover:scale-105">
                    {tempCardUrl && !failedImages[tempImgKey] ? (
                      <img
                        src={tempCardUrl}
                        alt={temperatureFeel}
                        onError={() => setFailedImages((prev) => ({ ...prev, [tempImgKey]: true }))}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <span className="text-5xl">{activeTempOpt.icon}</span>
                    )}
                  </div>
                  <span className="text-xs font-black text-cyan-200 capitalize">{temperatureFeel}</span>
                </div>
              </>
            ) : (
              <button
                onClick={() => {
                  playPop();
                  setWeatherRevealed(true);
                }}
                className="w-32 h-32 rounded-3xl bg-white/15 hover:bg-white/25 border-3 border-dashed border-white/50 flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer hover:scale-105"
                title="Reveal weather cards"
              >
                <HelpCircle size={44} className="text-amber-300" />
                <span className="text-xs font-black text-white/90">
                  {t('Look Outside!', <>外を見てみよう！</>)}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex items-center justify-between pt-1 shrink-0 gap-2 flex-nowrap">
        <button
          onClick={onPrevTab}
          className="px-4 py-2 sm:py-2.5 rounded-2xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700 font-black text-sm transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>{t('◀ Back to Calendar', <>◀ 日付に戻る</>)}</span>
        </button>

        <div className="flex items-center gap-2 shrink-0 flex-nowrap">
          <button
            onClick={onSpeakWeather}
            className="px-4 sm:px-5 py-2 sm:py-2.5 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-black text-sm sm:text-base shadow-md hover:shadow-lg hover:scale-105 active:scale-95 transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Volume2 size={18} />
            <span>{t('Recite Weather (Space)', <>天気を読み上げる (Space)</>)}</span>
          </button>

          <button
            onClick={onFinish}
            className="px-5 py-2 sm:py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm sm:text-base shadow-md hover:scale-105 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>{t('Start Lesson! 🎉', <>レッスン開始！ 🎉</>)}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
