import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, EyeOff, Volume2, Shuffle } from 'lucide-react';
import {
  CalendarGrade,
  MONTHS,
  WEEKDAYS,
  formatAssetUrl,
  getOrdinalSuffix,
} from './routineData';
import {
  CalendarSlotKey,
  CurriculumPacingResult,
  RevealedSlotsMap,
} from './routinePacing';

interface CalendarTabProps {
  t: (en: React.ReactNode, ja: React.ReactNode) => React.ReactNode;
  textLang: 'en' | 'ja';
  calendarGrade: CalendarGrade;
  calendarDate: Date;
  pacing: CurriculumPacingResult;
  revealedSlots: RevealedSlotsMap;
  onShiftDate: (days: number) => void;
  onResetToday: () => void;
  onRandomPracticeDate: () => void;
  onSelectWeekdayIndex: (targetWeekday: number) => void;
  onToggleSlot: (slotKey: CalendarSlotKey, spokenHint?: string) => void;
  onRevealAll: () => void;
  onHideAll: () => void;
  onSpeakCalendar: () => void;
  onSpeakRow: (row: 'yesterday' | 'today' | 'tomorrow') => void;
  onSpeakText: (text: string) => void;
  onPrevTab: () => void;
  onNextTab: () => void;
  playPop: () => void;
}

export const CalendarTab: React.FC<CalendarTabProps> = ({
  t,
  textLang,
  calendarGrade,
  calendarDate,
  pacing,
  revealedSlots,
  onShiftDate,
  onResetToday,
  onRandomPracticeDate,
  onSelectWeekdayIndex,
  onToggleSlot,
  onRevealAll,
  onHideAll,
  onSpeakCalendar,
  onSpeakRow,
  onSpeakText,
  onPrevTab,
  onNextTab,
  playPop,
}) => {
  const [cardImgError, setCardImgError] = useState<Record<string, boolean>>({});

  const currentWeekdayIdx = calendarDate.getDay();
  const currentWeekday = WEEKDAYS[currentWeekdayIdx];
  const currentMonth = MONTHS[calendarDate.getMonth()];
  const currentDateNum = calendarDate.getDate();
  const currentYear = calendarDate.getFullYear();

  const yesterdayDate = new Date(calendarDate);
  yesterdayDate.setDate(calendarDate.getDate() - 1);
  const yesterdayWeekday = WEEKDAYS[yesterdayDate.getDay()];
  const yesterdayMonth = MONTHS[yesterdayDate.getMonth()];
  const yesterdayDateNum = yesterdayDate.getDate();
  const yesterdayYear = yesterdayDate.getFullYear();

  const tomorrowDate = new Date(calendarDate);
  tomorrowDate.setDate(calendarDate.getDate() + 1);
  const tomorrowWeekday = WEEKDAYS[tomorrowDate.getDay()];
  const tomorrowMonth = MONTHS[tomorrowDate.getMonth()];
  const tomorrowDateNum = tomorrowDate.getDate();
  const tomorrowYear = tomorrowDate.getFullYear();

  const rows = [
    {
      id: 'yesterday' as const,
      isHero: false,
      jaLabel: <>（<ruby>昨日<rt>きのう</rt></ruby>）</>,
      leadEn: 'Yesterday was',
      leadColor: 'text-emerald-700 dark:text-emerald-400',
      dayKey: 'yesterdayDay' as CalendarSlotKey,
      monthKey: 'yesterdayMonth' as CalendarSlotKey,
      dateKey: 'yesterdayDateNumber' as CalendarSlotKey,
      yearKey: 'yesterdayYear' as CalendarSlotKey,
      weekday: yesterdayWeekday,
      month: yesterdayMonth,
      dateNum: yesterdayDateNum,
      year: yesterdayYear,
    },
    {
      id: 'today' as const,
      isHero: true,
      jaLabel: <>（<ruby>今日<rt>きょう</rt></ruby>）</>,
      leadEn: 'Today is',
      leadColor: 'text-blue-800 dark:text-blue-200',
      dayKey: 'todayDay' as CalendarSlotKey,
      monthKey: 'todayMonth' as CalendarSlotKey,
      dateKey: 'todayDateNumber' as CalendarSlotKey,
      yearKey: 'todayYear' as CalendarSlotKey,
      weekday: currentWeekday,
      month: currentMonth,
      dateNum: currentDateNum,
      year: currentYear,
    },
    {
      id: 'tomorrow' as const,
      isHero: false,
      jaLabel: <>（<ruby>明日<rt>あした</rt></ruby>）</>,
      leadEn: 'Tomorrow will be',
      leadColor: 'text-sky-700 dark:text-sky-400',
      dayKey: 'tomorrowDay' as CalendarSlotKey,
      monthKey: 'tomorrowMonth' as CalendarSlotKey,
      dateKey: 'tomorrowDateNumber' as CalendarSlotKey,
      yearKey: 'tomorrowYear' as CalendarSlotKey,
      weekday: tomorrowWeekday,
      month: tomorrowMonth,
      dateNum: tomorrowDateNum,
      year: tomorrowYear,
    },
  ];

  const g3WeekdayImgUrl = formatAssetUrl(currentWeekday.cardImageLT);
  const showG3WeekdayImg = Boolean(g3WeekdayImgUrl) && !cardImgError[currentWeekday.en];

  return (
    <div className="flex-1 flex flex-col justify-between gap-2 sm:gap-2.5 min-h-0">
      {/* Calendar Controls Toolbar */}
      <div className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 px-3 sm:px-4 py-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex-nowrap min-h-[44px] shrink-0 overflow-x-auto no-scrollbar">
        {/* Left: Day Shifter + Random Practice */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0">
            <button
              onClick={() => onShiftDate(-1)}
              className="px-2.5 py-1 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-black text-xs flex items-center gap-1 transition-all cursor-pointer"
              title="Shift 1 day back"
            >
              <ChevronLeft size={13} />
              <span>{t('Yesterday', <>きのう</>)}</span>
            </button>

            <button
              onClick={onResetToday}
              className="px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs shadow-xs transition-all cursor-pointer"
              title="Reset to today"
            >
              {t('Today', <>きょう</>)}
            </button>

            <button
              onClick={() => onShiftDate(1)}
              className="px-2.5 py-1 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-black text-xs flex items-center gap-1 transition-all cursor-pointer"
              title="Shift 1 day forward"
            >
              <span>{t('Tomorrow', <>あした</>)}</span>
              <ChevronRight size={13} />
            </button>
          </div>

          {calendarGrade === 'G5_6' && (
            <button
              onClick={onRandomPracticeDate}
              className="px-2.5 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 font-black text-xs flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap"
              title={
                textLang === 'ja'
                  ? 'ランダムな日付で月と序数（1st/2nd/3rd...）を練習'
                  : 'Jump to a random date to drill months & ordinals'
              }
            >
              <Shuffle size={13} />
              <span>{t('Practice Date', <>練習日</>)}</span>
            </button>
          )}
        </div>

        {/* Center/Right: Curriculum Pacing Badge + Reveal/Hide */}
        <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
          <span className="hidden lg:inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/80 text-xs font-black text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
            <span>📅</span>
            <span>{t(pacing.badgeEn, pacing.badgeJa)}</span>
          </span>

          <button
            onClick={onRevealAll}
            className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-black text-xs flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
          >
            <Eye size={13} />
            <span>{t('Reveal All', <>すべて表示</>)}</span>
          </button>

          <button
            onClick={onHideAll}
            className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-black text-xs flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
          >
            <EyeOff size={13} />
            <span>{t('Hide', <>かくす</>)}</span>
          </button>
        </div>
      </div>

      {/* Main Calendar Stage */}
      <div className="flex-1 min-h-0 bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-3xl p-3 sm:p-5 flex flex-col justify-between items-center shadow-xs overflow-hidden">
        {/* Target Question Banner */}
        <div className="w-full max-w-4xl flex items-center justify-center gap-3 px-4 py-1.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 shrink-0">
          <button
            onClick={() =>
              onSpeakText(calendarGrade === 'G3_4' ? 'What day is it today?' : "What's the date today?")
            }
            className="w-7 h-7 rounded-xl bg-emerald-600 text-white hover:bg-emerald-500 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title="Hear question"
          >
            <Volume2 size={14} />
          </button>
          <div className="text-center">
            <span className="text-base sm:text-xl font-black text-emerald-800 dark:text-emerald-200">
              {calendarGrade === 'G3_4' ? '“What day is it today?”' : '“What’s the date today?”'}
            </span>
            {textLang === 'ja' && (
              <span className="ml-2.5 text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300">
                {calendarGrade === 'G3_4' ? (
                  <>
                    （<ruby>今日<rt>きょう</rt></ruby>は<ruby>何曜日<rt>なんようび</rt></ruby>ですか？）
                  </>
                ) : (
                  <>
                    （<ruby>今日<rt>きょう</rt></ruby>は<ruby>何月何日<rt>なんがつなんにち</rt></ruby>ですか？）
                  </>
                )}
              </span>
            )}
          </div>
        </div>

        <div className="w-full max-w-5xl flex-1 flex flex-col justify-center items-center my-auto overflow-x-auto min-h-0">
          {calendarGrade === 'G5_6' ? (
            <div className="w-full overflow-x-auto flex justify-center">
              <table className="w-full max-w-5xl border-separate border-spacing-y-2 sm:border-spacing-y-3">
                <thead>
                  <tr>
                    <th className="pb-1 text-right pr-3" />
                    <th className="pb-1 text-center px-1 sm:px-2">
                      <div className="inline-flex items-center justify-center gap-1 text-xs sm:text-sm font-black text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                        <span>Day</span>
                        <span className="text-xs font-bold text-slate-600 dark:text-slate-300 lowercase">
                          (<ruby>曜日<rt>ようび</rt></ruby>)
                        </span>
                      </div>
                    </th>
                    <th className="pb-1 text-center px-1 sm:px-2">
                      <div className="inline-flex items-center justify-center gap-1 text-xs sm:text-sm font-black text-sky-600 dark:text-sky-400 uppercase tracking-wider">
                        <span>Month</span>
                        <span className="text-xs font-bold text-slate-600 dark:text-slate-300 lowercase">
                          (<ruby>月<rt>がつ</rt></ruby>)
                        </span>
                      </div>
                    </th>
                    <th className="pb-1 text-center px-1 sm:px-2">
                      <div className="inline-flex items-center justify-center gap-1 text-xs sm:text-sm font-black text-rose-600 dark:text-rose-400 uppercase tracking-wider">
                        <span>Date</span>
                        <span className="text-xs font-bold text-slate-600 dark:text-slate-300 lowercase">
                          (<ruby>日<rt>にち</rt></ruby>)
                        </span>
                      </div>
                    </th>
                    <th className="pb-1 text-center px-1 sm:px-2">
                      <div className="inline-flex items-center justify-center gap-1 text-xs sm:text-sm font-black text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                        <span>Year</span>
                        <span className="text-xs font-bold text-slate-600 dark:text-slate-300 lowercase">
                          (<ruby>年<rt>ねん</rt></ruby>)
                        </span>
                      </div>
                    </th>
                    <th className="pb-1 w-10" />
                  </tr>
                </thead>

                <tbody>
                  {rows.map((r) => {
                    const rowTextSize = r.isHero
                      ? 'text-base sm:text-lg md:text-xl py-1.5 sm:py-2'
                      : 'text-sm sm:text-base md:text-lg py-1 sm:py-1.5';
                    const punctSize = r.isHero
                      ? 'text-lg sm:text-2xl md:text-3xl'
                      : 'text-base sm:text-xl md:text-2xl';

                    return (
                      <tr
                        key={r.id}
                        className={
                          r.isHero
                            ? 'bg-blue-50/85 dark:bg-blue-950/50 shadow-xs'
                            : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors'
                        }
                      >
                        {/* Lead-in */}
                        <td
                          className={`pl-3 sm:pl-4 pr-3 sm:pr-5 whitespace-nowrap ${
                            r.isHero
                              ? 'py-2.5 sm:py-3 rounded-l-2xl border-y border-l border-blue-200 dark:border-blue-800/60'
                              : 'py-1.5 sm:py-2 rounded-l-xl'
                          }`}
                        >
                          <div className="flex items-baseline justify-between gap-3 sm:gap-5">
                            <span
                              className={`font-bold shrink-0 ${
                                r.isHero
                                  ? 'text-sm sm:text-base md:text-lg text-blue-700 dark:text-blue-300'
                                  : 'text-xs sm:text-sm md:text-base text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {r.jaLabel}
                            </span>
                            <span
                              className={`font-black shrink-0 ${r.leadColor} ${
                                r.isHero ? 'text-lg sm:text-2xl md:text-3xl' : 'text-base sm:text-xl md:text-2xl'
                              }`}
                            >
                              {r.leadEn}
                            </span>
                          </div>
                        </td>

                        {/* Weekday */}
                        <td
                          className={`px-1 sm:px-2 text-center ${
                            r.isHero ? 'py-2.5 sm:py-3 border-y border-blue-200 dark:border-blue-800/60' : 'py-1.5 sm:py-2'
                          }`}
                        >
                          <div className="flex items-baseline justify-center">
                            <button
                              onClick={() => onToggleSlot(r.dayKey, r.weekday.en)}
                              className={`w-full min-w-[110px] sm:min-w-[135px] md:min-w-[155px] px-2 rounded-xl font-black transition-all cursor-pointer ${rowTextSize} ${
                                revealedSlots[r.dayKey]
                                  ? 'bg-amber-100 dark:bg-amber-950/80 border-2 border-amber-400 dark:border-amber-500 text-amber-900 dark:text-amber-200 shadow-xs hover:scale-105 active:scale-95'
                                  : 'bg-slate-100 dark:bg-slate-800 border-2 border-dashed border-slate-400 dark:border-slate-600 text-slate-400 hover:border-blue-500'
                              }`}
                              title="Click to reveal/hide"
                            >
                              {revealedSlots[r.dayKey] ? r.weekday.en : '________'}
                            </button>
                            <span className={`font-black text-slate-800 dark:text-white shrink-0 ml-1 ${punctSize}`}>
                              ,
                            </span>
                          </div>
                        </td>

                        {/* Month */}
                        <td
                          className={`px-1 sm:px-2 text-center ${
                            r.isHero ? 'py-2.5 sm:py-3 border-y border-blue-200 dark:border-blue-800/60' : 'py-1.5 sm:py-2'
                          }`}
                        >
                          <div className="flex items-baseline justify-center">
                            <button
                              onClick={() => onToggleSlot(r.monthKey, r.month.en)}
                              className={`w-full min-w-[110px] sm:min-w-[130px] md:min-w-[145px] px-2 rounded-xl font-black transition-all cursor-pointer ${rowTextSize} ${
                                revealedSlots[r.monthKey]
                                  ? 'bg-sky-100 dark:bg-sky-950/80 border-2 border-sky-400 dark:border-sky-500 text-sky-900 dark:text-sky-200 shadow-xs hover:scale-105 active:scale-95'
                                  : 'bg-slate-100 dark:bg-slate-800 border-2 border-dashed border-slate-400 dark:border-slate-600 text-slate-400 hover:border-blue-500'
                              }`}
                              title="Click to reveal/hide"
                            >
                              {revealedSlots[r.monthKey] ? r.month.en : '________'}
                            </button>
                          </div>
                        </td>

                        {/* Date */}
                        <td
                          className={`px-1 sm:px-2 text-center ${
                            r.isHero ? 'py-2.5 sm:py-3 border-y border-blue-200 dark:border-blue-800/60' : 'py-1.5 sm:py-2'
                          }`}
                        >
                          <div className="flex items-baseline justify-center">
                            <button
                              onClick={() => onToggleSlot(r.dateKey, getOrdinalSuffix(r.dateNum))}
                              className={`w-full min-w-[65px] sm:min-w-[80px] md:min-w-[95px] px-2 rounded-xl font-black transition-all cursor-pointer ${rowTextSize} ${
                                revealedSlots[r.dateKey]
                                  ? 'bg-rose-100 dark:bg-rose-950/80 border-2 border-rose-400 dark:border-rose-500 text-rose-900 dark:text-rose-200 shadow-xs hover:scale-105 active:scale-95'
                                  : 'bg-slate-100 dark:bg-slate-800 border-2 border-dashed border-slate-400 dark:border-slate-600 text-slate-400 hover:border-blue-500'
                              }`}
                              title="Click to reveal/hide"
                            >
                              {revealedSlots[r.dateKey] ? getOrdinalSuffix(r.dateNum) : '____'}
                            </button>
                            <span className={`font-black text-slate-800 dark:text-white shrink-0 ml-1 ${punctSize}`}>
                              ,
                            </span>
                          </div>
                        </td>

                        {/* Year */}
                        <td
                          className={`px-1 sm:px-2 text-center ${
                            r.isHero ? 'py-2.5 sm:py-3 border-y border-blue-200 dark:border-blue-800/60' : 'py-1.5 sm:py-2'
                          }`}
                        >
                          <div className="flex items-baseline justify-center">
                            <button
                              onClick={() => onToggleSlot(r.yearKey, String(r.year))}
                              className={`w-full min-w-[75px] sm:min-w-[90px] md:min-w-[105px] px-2 rounded-xl font-black transition-all cursor-pointer ${rowTextSize} ${
                                revealedSlots[r.yearKey]
                                  ? 'bg-emerald-100 dark:bg-emerald-950/80 border-2 border-emerald-400 dark:border-emerald-500 text-emerald-900 dark:text-emerald-200 shadow-xs hover:scale-105 active:scale-95'
                                  : 'bg-slate-100 dark:bg-slate-800 border-2 border-dashed border-slate-400 dark:border-slate-600 text-slate-400 hover:border-blue-500'
                              }`}
                              title="Click to reveal/hide"
                            >
                              {revealedSlots[r.yearKey] ? r.year : '____'}
                            </button>
                            <span className={`font-black text-slate-800 dark:text-white shrink-0 ml-1 ${punctSize}`}>
                              .
                            </span>
                          </div>
                        </td>

                        {/* Row Speak Button */}
                        <td
                          className={`pr-2 sm:pr-3 text-center ${
                            r.isHero
                              ? 'py-2.5 sm:py-3 rounded-r-2xl border-y border-r border-blue-200 dark:border-blue-800/60'
                              : 'py-1.5 sm:py-2 rounded-r-xl'
                          }`}
                        >
                          <button
                            onClick={() => onSpeakRow(r.id)}
                            className={`w-8 h-8 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                              r.isHero
                                ? 'bg-blue-600 text-white hover:bg-blue-500 shadow-xs'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                            }`}
                            title={`Listen to ${r.id}`}
                          >
                            <Volume2 size={15} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            /* Lower Elementary G3-4: Big Screen Display + Official Textbook Weekday Card + 7-Day Strip */
            <div className="w-full flex flex-col items-center justify-center gap-4 sm:gap-6 my-auto py-2">
              <div className="flex items-center justify-center gap-4 sm:gap-6 flex-wrap">
                {/* Textbook Weekday Card (when revealed) */}
                {revealedSlots.todayDay && showG3WeekdayImg && (
                  <div className="w-24 h-24 sm:w-32 sm:h-32 rounded-2xl bg-amber-50 dark:bg-slate-800 border-2 border-amber-300 dark:border-amber-600 p-2 shadow-md flex items-center justify-center shrink-0">
                    <img
                      src={g3WeekdayImgUrl}
                      alt={currentWeekday.en}
                      onError={() => setCardImgError((prev) => ({ ...prev, [currentWeekday.en]: true }))}
                      className="w-full h-full object-contain"
                    />
                  </div>
                )}

                <div className="flex items-baseline justify-center gap-3 sm:gap-5 flex-wrap">
                  <span className="text-xl sm:text-2xl md:text-3xl font-bold text-slate-600 dark:text-slate-300 shrink-0 select-none">
                    （<ruby>今日<rt>きょう</rt></ruby>）
                  </span>

                  <span className="text-4xl sm:text-5xl md:text-6xl font-black text-amber-800 dark:text-amber-300 shrink-0">
                    Today is
                  </span>

                  <div className="inline-flex items-baseline shrink-0">
                    <button
                      onClick={() => onToggleSlot('todayDay', currentWeekday.en)}
                      className={`px-6 sm:px-9 py-2 sm:py-3 rounded-2xl sm:rounded-3xl font-black text-3xl sm:text-5xl md:text-6xl transition-all cursor-pointer shadow-md hover:scale-105 active:scale-95 ${
                        revealedSlots.todayDay
                          ? 'bg-amber-100 dark:bg-amber-950/80 border-3 sm:border-4 border-amber-400 dark:border-amber-500 text-amber-950 dark:text-amber-100'
                          : 'bg-slate-100 dark:bg-slate-800 border-3 sm:border-4 border-dashed border-slate-400 dark:border-slate-600 text-slate-400 hover:border-amber-400'
                      }`}
                      title="Click to toggle reveal"
                    >
                      {revealedSlots.todayDay ? currentWeekday.en : '________'}
                    </button>
                    <span className="text-4xl sm:text-5xl md:text-6xl font-black text-slate-800 dark:text-white ml-2">
                      .
                    </span>
                  </div>
                </div>
              </div>

              {/* Interactive 7-Day Week Strip (Sun-Sat) */}
              <div className="grid grid-cols-7 gap-1.5 sm:gap-2 w-full max-w-3xl">
                {WEEKDAYS.map((wd, idx) => {
                  const isActive = idx === currentWeekdayIdx;
                  return (
                    <button
                      key={wd.en}
                      onClick={() => {
                        playPop();
                        onSelectWeekdayIndex(idx);
                      }}
                      className={`py-2 px-1 rounded-xl border-2 flex flex-col items-center justify-center transition-all cursor-pointer ${
                        isActive
                          ? 'bg-amber-500 border-amber-600 text-white shadow-md scale-105'
                          : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-amber-400'
                      }`}
                    >
                      <span className="text-xs sm:text-sm font-black">
                        {revealedSlots.todayDay || !isActive ? wd.shortEn : '???'}
                      </span>
                      <span
                        className={`text-xs font-bold ${
                          isActive ? 'text-amber-100' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {wd.shortJa}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex items-center justify-between pt-1 sm:pt-1.5 shrink-0 gap-2 flex-nowrap">
        <button
          onClick={onPrevTab}
          className="px-4 py-2 sm:py-2.5 rounded-2xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700 font-black text-sm transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>{t('◀ Back to Feelings', <>◀ きもちに戻る</>)}</span>
        </button>

        <div className="flex items-center gap-2 shrink-0 flex-nowrap">
          <button
            onClick={onSpeakCalendar}
            className="px-4 py-2 sm:py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm sm:text-base shadow-md hover:scale-105 active:scale-95 transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Volume2 size={18} />
            <span>{t('Recite Calendar (Space)', <>日付を読み上げる (Space)</>)}</span>
          </button>

          <button
            onClick={onNextTab}
            className="px-5 py-2 sm:py-2.5 rounded-2xl bg-blue-600 text-white font-black text-sm sm:text-base shadow-md hover:bg-blue-500 transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>{t('Next: Weather & Sky ➔', <>次へ：天気・くも ➔</>)}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
