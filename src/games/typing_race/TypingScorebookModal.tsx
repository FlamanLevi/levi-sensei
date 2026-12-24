import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, BookOpen, GraduationCap, Trophy, X } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useClassroom } from '@/context/ClassroomContext';
import type { StudentProfile } from '@/types/roster';
import { HIRAGANA_ROMAJI_TABLE } from './romajiData';
import { TypingKeyboard } from './TypingKeyboard';
import { formatRaceTime, makeBucketKey } from './typingEngine';
import { formatStageLabel } from './spell_quest/spellQuestEngine';
import {
  fetchClassMonthlyLeaderboard,
  fetchClassSpellLeaderboard,
  formatMonthKey,
} from './typingStorage';
import {
  TYPING_COURSES,
  type SpellLeaderboardEntry,
  type TypingCourse,
  type TypingDifficulty,
  type TypingLeaderboardEntry,
  type TypingQuestionCount,
  type TypingStudentStats,
} from './types';

export type ScorebookTab = 'CALENDAR' | 'RANKING' | 'MASTERY' | 'GUIDE';

export interface TypingScorebookModalProps {
  isOpen: boolean;
  initialTab?: ScorebookTab;
  initialCourse?: TypingCourse;
  initialDifficulty?: TypingDifficulty;
  initialCount?: TypingQuestionCount;
  stats: TypingStudentStats;
  profile: StudentProfile | null;
  onClose: () => void;
}

const WEEKDAYS_JA = ['日', '月', '火', '水', '木', '金', '土'];
const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const TypingScorebookModal: React.FC<TypingScorebookModalProps> = ({
  isOpen,
  initialTab = 'CALENDAR',
  initialCourse = 'VOCAB_UNIT',
  initialDifficulty = 'EASY',
  initialCount = 5,
  stats,
  profile,
  onClose,
}) => {
  const { language } = useLanguage();
  const isJa = language === 'ja';
  const { activeSchool, activeClassId } = useClassroom();

  const [tab, setTab] = useState<ScorebookTab>(initialTab);
  const [course, setCourse] = useState<TypingCourse>(initialCourse);
  const [difficulty, setDifficulty] = useState<TypingDifficulty>(initialDifficulty);
  const [count, setCount] = useState<TypingQuestionCount>(initialCount);
  const [monthKey, setMonthKey] = useState<string>(() => formatMonthKey(Date.now()));

  const [leaderboard, setLeaderboard] = useState<TypingLeaderboardEntry[]>([]);
  const [loadingBoard, setLoadingBoard] = useState(false);
  const [spellBoard, setSpellBoard] = useState<SpellLeaderboardEntry[]>([]);
  const [loadingSpellBoard, setLoadingSpellBoard] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setCourse(initialCourse);
      setDifficulty(initialDifficulty);
      setCount(initialCount);
    }
  }, [isOpen, initialTab, initialCourse, initialDifficulty, initialCount]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const bucketKey = useMemo(
    () => makeBucketKey(course, difficulty, count),
    [course, difficulty, count]
  );

  // Recent 6 months selector
  const monthOptions = useMemo(() => {
    const out: string[] = [];
    const now = new Date();
    for (let i = 0; i < 6; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    return out;
  }, []);

  const effectiveSchool = profile && !profile.isGuest ? profile.schoolId : activeSchool;
  const effectiveClass = profile && !profile.isGuest && profile.classId !== 'GUEST' ? profile.classId : activeClassId;

  useEffect(() => {
    if (!isOpen || tab !== 'RANKING') return;
    if (!effectiveSchool || !effectiveClass || effectiveClass === 'TEST' || effectiveClass === 'GUEST') {
      setLeaderboard([]);
      return;
    }
    let cancelled = false;
    setLoadingBoard(true);
    fetchClassMonthlyLeaderboard(effectiveSchool, effectiveClass, monthKey, bucketKey)
      .then((rows) => {
        if (!cancelled) setLeaderboard(rows);
      })
      .finally(() => {
        if (!cancelled) setLoadingBoard(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, tab, effectiveSchool, effectiveClass, monthKey, bucketKey]);

  useEffect(() => {
    if (!isOpen || tab !== 'MASTERY') return;
    if (!effectiveSchool || !effectiveClass || effectiveClass === 'TEST' || effectiveClass === 'GUEST') {
      setSpellBoard([]);
      return;
    }
    let cancelled = false;
    setLoadingSpellBoard(true);
    fetchClassSpellLeaderboard(effectiveSchool, effectiveClass)
      .then((rows) => {
        if (!cancelled) setSpellBoard(rows);
      })
      .finally(() => {
        if (!cancelled) setLoadingSpellBoard(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, tab, effectiveSchool, effectiveClass]);

  const calendarGrid = useMemo(() => {
    const [yStr, mStr] = monthKey.split('-');
    const year = Number(yStr);
    const monthIdx = Number(mStr) - 1;
    const firstDay = new Date(year, monthIdx, 1).getDay();
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();

    const cells: Array<{ day: number | null; dateKey: string | null; bestMs: number | null }> = [];
    for (let i = 0; i < firstDay; i++) {
      cells.push({ day: null, dateKey: null, bestMs: null });
    }
    let practicedDays = 0;
    let monthBestMs = Infinity;
    for (let day = 1; day <= daysInMonth; day++) {
      const dateKey = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const val = stats.daily[dateKey]?.[bucketKey];
      const bestMs = typeof val === 'number' && Number.isFinite(val) ? val : null;
      if (bestMs !== null) {
        practicedDays++;
        if (bestMs < monthBestMs) monthBestMs = bestMs;
      }
      cells.push({ day, dateKey, bestMs });
    }
    return { cells, practicedDays, monthBestMs: monthBestMs < Infinity ? monthBestMs : null };
  }, [monthKey, stats.daily, bucketKey]);

  if (!isOpen) return null;

  const allTimeBest = stats.bests[bucketKey] || null;
  const todayStr = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();

  const filterBar = (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3 shrink-0">
      <select
        value={monthKey}
        onChange={(e) => setMonthKey(e.target.value)}
        className="h-10 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-black text-xs text-slate-800 dark:text-white"
      >
        {monthOptions.map((mk) => {
          const [y, m] = mk.split('-');
          return (
            <option key={mk} value={mk}>
              {isJa ? `${y}年${Number(m)}月` : `${y}-${m}`}
            </option>
          );
        })}
      </select>

      <select
        value={course}
        onChange={(e) => setCourse(e.target.value as TypingCourse)}
        className="h-10 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-black text-xs text-slate-800 dark:text-white"
      >
        {TYPING_COURSES.map((c) => (
          <option key={c.id} value={c.id}>
            {c.emoji} {isJa ? c.titleJa : c.titleEn}
          </option>
        ))}
      </select>

      <select
        value={difficulty}
        onChange={(e) => setDifficulty(e.target.value as TypingDifficulty)}
        className="h-10 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-black text-xs text-slate-800 dark:text-white"
      >
        <option value="EASY">{isJa ? 'やさしい' : 'Easy'}</option>
        <option value="NORMAL">{isJa ? 'ふつう' : 'Normal'}</option>
        <option value="HARD">{isJa ? 'むずかしい' : 'Hard'}</option>
      </select>

      <select
        value={count}
        onChange={(e) => setCount(Number(e.target.value) as TypingQuestionCount)}
        className="h-10 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-black text-xs text-slate-800 dark:text-white"
      >
        <option value={5}>{isJa ? '5問コース' : '5 Questions'}</option>
        <option value={10}>{isJa ? '10問コース' : '10 Questions'}</option>
      </select>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 rounded-3xl border-4 border-white dark:border-slate-800 shadow-2xl w-full max-w-5xl max-h-[90dvh] flex flex-col overflow-hidden text-slate-900 dark:text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 flex-nowrap">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <span className="w-9 h-9 rounded-xl bg-gradient-to-tr from-amber-400 to-orange-500 text-white flex items-center justify-center text-lg shadow shrink-0">
              {tab === 'CALENDAR' ? '📅' : tab === 'RANKING' ? '🏆' : tab === 'MASTERY' ? '🎓' : '⌨️'}
            </span>
            <h2 className="font-black text-base sm:text-xl truncate">
              {isJa ? (
                <>タイピング<ruby>記録<rt>きろく</rt></ruby>＆ガイド</>
              ) : (
                'Typing Scorebook & Guide'
              )}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Equal-width 4-tab Bar */}
        <div className="px-4 sm:px-6 pt-3 shrink-0">
          <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setTab('CALENDAR')}
              className={`h-10 rounded-xl font-black text-[11px] sm:text-xs flex items-center justify-center gap-1 cursor-pointer transition whitespace-nowrap ${
                tab === 'CALENDAR'
                  ? 'bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-300 shadow'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Calendar className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{isJa ? 'スコア帳' : 'Calendar'}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('RANKING')}
              className={`h-10 rounded-xl font-black text-[11px] sm:text-xs flex items-center justify-center gap-1 cursor-pointer transition whitespace-nowrap ${
                tab === 'RANKING'
                  ? 'bg-white dark:bg-slate-700 text-amber-700 dark:text-amber-300 shadow'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Trophy className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{isJa ? 'ランキング' : 'Rank'}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('MASTERY')}
              className={`h-10 rounded-xl font-black text-[11px] sm:text-xs flex items-center justify-center gap-1 cursor-pointer transition whitespace-nowrap ${
                tab === 'MASTERY'
                  ? 'bg-white dark:bg-slate-700 text-teal-700 dark:text-teal-300 shadow'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{isJa ? 'スペル達成' : 'Mastery'}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('GUIDE')}
              className={`h-10 rounded-xl font-black text-[11px] sm:text-xs flex items-center justify-center gap-1 cursor-pointer transition whitespace-nowrap ${
                tab === 'GUIDE'
                  ? 'bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-300 shadow'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{isJa ? 'コツ & 表' : 'Guide'}</span>
            </button>
          </div>
        </div>

        {/* Tab Content */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4">
          {tab === 'CALENDAR' && (
            <div className="space-y-3">
              {filterBar}
              {/* Summary Strip */}
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 p-2.5 text-center">
                  <div className="text-[10px] font-black text-emerald-700 dark:text-emerald-300">
                    {isJa ? '今月のベスト' : 'Month Best'}
                  </div>
                  <div className="font-mono font-black text-lg sm:text-xl text-emerald-900 dark:text-emerald-100">
                    {calendarGrid.monthBestMs !== null ? `${formatRaceTime(calendarGrid.monthBestMs)}s` : '---.--'}
                  </div>
                </div>
                <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 p-2.5 text-center">
                  <div className="text-[10px] font-black text-amber-700 dark:text-amber-300">
                    {isJa ? '歴代ベスト' : 'All-Time Best'}
                  </div>
                  <div className="font-mono font-black text-lg sm:text-xl text-amber-900 dark:text-amber-100">
                    {allTimeBest ? `${formatRaceTime(allTimeBest.bestTimeMs)}s` : '---.--'}
                  </div>
                </div>
                <div className="rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/70 p-2.5 text-center">
                  <div className="text-[10px] font-black text-indigo-700 dark:text-indigo-300">
                    {isJa ? '練習日数' : 'Days Practiced'}
                  </div>
                  <div className="font-mono font-black text-lg sm:text-xl text-indigo-900 dark:text-indigo-100">
                    {calendarGrid.practicedDays}
                    <span className="text-xs ml-0.5">{isJa ? '日' : 'd'}</span>
                  </div>
                </div>
              </div>

              {/* 7-Column Calendar */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                <div className="grid grid-cols-7 bg-slate-100 dark:bg-slate-800 text-center text-[11px] font-black py-1.5">
                  {(isJa ? WEEKDAYS_JA : WEEKDAYS_EN).map((wd, idx) => (
                    <div
                      key={wd}
                      className={
                        idx === 0
                          ? 'text-rose-500'
                          : idx === 6
                            ? 'text-sky-500'
                            : 'text-slate-600 dark:text-slate-300'
                      }
                    >
                      {wd}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800">
                  {calendarGrid.cells.map((cell, i) => {
                    const isToday = cell.dateKey === todayStr;
                    return (
                      <div
                        key={i}
                        className={`min-h-[48px] sm:min-h-[56px] p-1 flex flex-col items-center justify-between ${
                          cell.day === null
                            ? 'bg-slate-50/70 dark:bg-slate-900/40'
                            : isToday
                              ? 'bg-amber-50/70 dark:bg-amber-950/30'
                              : 'bg-white dark:bg-slate-900'
                        }`}
                      >
                        {cell.day !== null && (
                          <>
                            <span
                              className={`text-[10px] font-black ${
                                isToday
                                  ? 'px-1.5 rounded-full bg-amber-400 text-slate-950'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {cell.day}
                            </span>
                            {cell.bestMs !== null ? (
                              <span className="px-1.5 py-0.5 rounded-lg bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 font-mono font-black text-[10px] sm:text-[11px]">
                                {formatRaceTime(cell.bestMs)}s
                              </span>
                            ) : (
                              <span className="h-4" />
                            )}
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'RANKING' && (
            <div className="space-y-3">
              {filterBar}
              {loadingBoard ? (
                <div className="py-12 text-center font-black text-sm text-slate-400">
                  {isJa ? 'ランキングをよみこみ中...' : 'Loading leaderboard...'}
                </div>
              ) : leaderboard.length === 0 ? (
                <div className="py-12 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-1">
                  <div className="text-3xl">🏁</div>
                  <p className="font-black text-sm text-slate-600 dark:text-slate-300">
                    {isJa
                      ? 'まだこのコースの今月の記録がありません！'
                      : 'No records yet for this course this month!'}
                  </p>
                  <p className="text-xs font-bold text-slate-400">
                    {isJa
                      ? '1ばんにゴールしてランキングにのろう！'
                      : 'Finish a race to claim #1 in your class!'}
                  </p>
                </div>
              ) : (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                  <div className="grid grid-cols-[56px_1fr_92px_96px] gap-2 px-3 py-2 bg-slate-100 dark:bg-slate-800 text-[11px] font-black text-slate-600 dark:text-slate-300">
                    <span className="text-center">{isJa ? '順位' : 'Rank'}</span>
                    <span>{isJa ? 'レーサー' : 'Racer'}</span>
                    <span className="text-right">{isJa ? 'タイム' : 'Time'}</span>
                    <span className="text-right">{isJa ? '日付' : 'Date'}</span>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {leaderboard.map((row) => {
                      const isMe =
                        profile &&
                        !profile.isGuest &&
                        profile.attendanceNumber === row.attendanceNumber;
                      const medal =
                        row.rank === 1 ? '🥇' : row.rank === 2 ? '🥈' : row.rank === 3 ? '🥉' : String(row.rank);
                      return (
                        <div
                          key={`${row.attendanceNumber}-${row.rank}`}
                          className={`grid grid-cols-[56px_1fr_92px_96px] gap-2 px-3 py-2.5 items-center text-xs sm:text-sm ${
                            isMe
                              ? 'bg-amber-50 dark:bg-amber-950/30 font-black'
                              : 'bg-white dark:bg-slate-900 font-bold'
                          }`}
                        >
                          <span className="text-center font-black text-base">{medal}</span>
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-lg shrink-0">{row.avatar}</span>
                            <span className="truncate">{row.nickname}</span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shrink-0 hidden sm:inline">
                              {row.callsign}
                            </span>
                          </div>
                          <span className="text-right font-mono font-black text-emerald-600 dark:text-emerald-400">
                            {formatRaceTime(row.timeMs)}s
                          </span>
                          <span className="text-right font-mono text-[11px] text-slate-400">
                            {row.dateStr}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'MASTERY' && (() => {
            const masteryEntries = Object.entries(stats.spellWordMastery || {}).sort((a, b) => {
              const aM = a[1].noHintClears > 0 ? 1 : 0;
              const bM = b[1].noHintClears > 0 ? 1 : 0;
              if (bM !== aM) return bM - aM;
              if (b[1].level !== a[1].level) return b[1].level - a[1].level;
              return (b[1].lastPracticedAt || 0) - (a[1].lastPracticedAt || 0);
            });
            const masteredCount = masteryEntries.filter(([, rec]) => rec.noHintClears > 0).length;
            const inProgressCount = masteryEntries.length - masteredCount;

            return (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Left: Personal Word Mastery Tracker */}
                <div className="space-y-3 flex flex-col min-h-0">
                  <div className="grid grid-cols-3 gap-2 shrink-0">
                    <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 p-2.5 text-center">
                      <div className="text-[10px] font-black text-emerald-700 dark:text-emerald-300">
                        {isJa ? '現在ステージ' : 'Stage'}
                      </div>
                      <div className="font-mono font-black text-sm sm:text-base text-emerald-900 dark:text-emerald-100">
                        {formatStageLabel(stats.spellStage ?? 1)}
                      </div>
                    </div>
                    <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 p-2.5 text-center">
                      <div className="text-[10px] font-black text-amber-700 dark:text-amber-300">
                        {isJa ? '★4 暗記' : 'Mastered'}
                      </div>
                      <div className="font-mono font-black text-lg text-amber-900 dark:text-amber-100">
                        {masteredCount}
                      </div>
                    </div>
                    <div className="rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/70 p-2.5 text-center">
                      <div className="text-[10px] font-black text-indigo-700 dark:text-indigo-300">
                        {isJa ? '練習中' : 'Learning'}
                      </div>
                      <div className="font-mono font-black text-lg text-indigo-900 dark:text-indigo-100">
                        {inProgressCount}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-3 flex-1 max-h-[300px] overflow-y-auto">
                    {masteryEntries.length === 0 ? (
                      <div className="text-center py-8 text-xs font-bold text-slate-400">
                        {isJa
                          ? 'まだスペルクエストの記録がないよ！プレイして単語をマスターしよう！'
                          : 'No words practiced yet! Launch Spell Quest to start mastering!'}
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-1.5">
                        {masteryEntries.map(([wordKey, rec]) => {
                          const isMastered = rec.noHintClears > 0;
                          return (
                            <div
                              key={wordKey}
                              className={`px-2.5 py-2 rounded-xl border flex items-center justify-between gap-2 min-w-0 ${
                                isMastered
                                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700'
                                  : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              <span className="font-mono font-black text-xs truncate">
                                {wordKey.replace(/_/g, ' ')}
                              </span>
                              <span className="text-[10px] font-black shrink-0 text-amber-500">
                                {isMastered ? '🏆' : '★'.repeat(rec.level + 1)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right: Class Spell Quest Stage Board */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden flex flex-col max-h-[390px]">
                  <div className="px-3.5 py-2.5 bg-teal-50 dark:bg-teal-950/40 border-b border-teal-200 dark:border-teal-800 font-black text-xs text-teal-900 dark:text-teal-200 flex items-center gap-2 shrink-0">
                    <GraduationCap className="w-4 h-4" />
                    <span>{isJa ? 'クラス・スペルステージ順位' : 'Class Spell Quest Stage Board'}</span>
                  </div>
                  <div className="p-3 overflow-y-auto space-y-2 flex-1">
                    {loadingSpellBoard ? (
                      <div className="text-center py-8 text-xs font-bold text-slate-400">
                        {isJa ? 'よみこみ中…' : 'Loading…'}
                      </div>
                    ) : spellBoard.length === 0 ? (
                      <div className="text-center py-8 text-xs font-bold text-slate-400">
                        {isJa
                          ? 'クラスメンバーの記録はまだありません。一番乗りをめざそう！'
                          : 'No class records yet. Be the first to climb the stages!'}
                      </div>
                    ) : (
                      spellBoard.map((row) => (
                        <div
                          key={row.attendanceNumber}
                          className={`p-2.5 rounded-xl border flex items-center gap-2.5 ${
                            row.rank === 1
                              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700'
                              : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <span className="font-mono font-black text-sm w-6 text-center">
                            {row.rank === 1 ? '🥇' : row.rank === 2 ? '🥈' : row.rank === 3 ? '🥉' : row.rank}
                          </span>
                          <span className="text-lg">{row.avatar}</span>
                          <span className="font-black text-xs truncate flex-1">{row.nickname}</span>
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-mono font-black text-[10px]">
                            {formatStageLabel(row.stage)}
                          </span>
                          <span className="font-mono font-black text-xs text-amber-600 dark:text-amber-400">
                            🏆{row.masteredCount}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {tab === 'GUIDE' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Left: Home Position Diagram & Tips */}
              <div className="space-y-3">
                <div className="rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/70 p-3.5 space-y-2">
                  <h3 className="font-black text-sm text-indigo-900 dark:text-indigo-200">
                    {isJa ? (
                      <>ホームポジション（<span className="font-mono">F</span> と <span className="font-mono">J</span>）</>
                    ) : (
                      'Home Position (F & J Keys)'
                    )}
                  </h3>
                  <TypingKeyboard
                    activeKey="f"
                    showNextKeyHint={false}
                    showFingerColors
                    showSpaceKey
                    interactive={false}
                    compact
                  />
                  <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    <div className="rounded-xl bg-white/80 dark:bg-slate-900/70 p-2 border border-slate-200/70 dark:border-slate-700">
                      {isJa
                        ? '① 左の人さし指を「F」、右を「J」のでっぱりにおこう。'
                        : '1. Put left index on F and right index on J (feel the bumps!).'}
                    </div>
                    <div className="rounded-xl bg-white/80 dark:bg-slate-900/70 p-2 border border-slate-200/70 dark:border-slate-700">
                      {isJa
                        ? '② 色分けされた指で担当のキーを押してみよう。'
                        : '2. Use the matching finger color for each key.'}
                    </div>
                    <div className="rounded-xl bg-white/80 dark:bg-slate-900/70 p-2 border border-slate-200/70 dark:border-slate-700">
                      {isJa
                        ? '③ 速さより「正確さ」を大切にすると自然に速くなるよ！'
                        : '3. Accuracy first! Speed grows naturally with rhythm.'}
                    </div>
                    <div className="rounded-xl bg-white/80 dark:bg-slate-900/70 p-2 border border-slate-200/70 dark:border-slate-700">
                      {isJa
                        ? '④ ローマ字はヘボン式（shi）も訓令式（si）もOK！'
                        : '4. Both Hepburn (shi) & Kunrei (si) Romaji are accepted!'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Right: Hiragana-to-Romaji Chart */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden flex flex-col max-h-[420px]">
                <div className="px-3 py-2 bg-slate-100 dark:bg-slate-800 font-black text-xs text-slate-700 dark:text-slate-200 shrink-0">
                  {isJa ? 'ひらがな・ローマ字たいおう表' : 'Hiragana -> Romaji Reference Chart'}
                </div>
                <div className="overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 p-2 space-y-1">
                  {HIRAGANA_ROMAJI_TABLE.map((row) => (
                    <div key={row.label} className="grid grid-cols-5 gap-1 pt-1 first:pt-0">
                      {row.items.map((cell, idx) =>
                        cell ? (
                          <div
                            key={cell.kana}
                            className="rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 px-1 py-1 text-center"
                          >
                            <div className="font-black text-xs sm:text-sm leading-tight">
                              {cell.kana}
                            </div>
                            <div className="font-mono font-bold text-[10px] text-indigo-600 dark:text-indigo-300 leading-tight truncate">
                              {cell.romaji}
                            </div>
                          </div>
                        ) : (
                          <div key={`empty-${row.label}-${idx}`} />
                        )
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
