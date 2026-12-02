import React from 'react';
import { GradeLevel } from '@data/types';

export type TextbookPreference = 'LETSTRY' | 'HEREWEGO';
export type EffectiveRoutineGrade = 'G3' | 'G4' | 'G5' | 'G6';
export type GreetingVariant = 'morning' | 'hello' | 'afternoon';

export type CalendarSlotKey =
  | 'todayDay'
  | 'todayMonth'
  | 'todayDateNumber'
  | 'todayYear'
  | 'yesterdayDay'
  | 'yesterdayMonth'
  | 'yesterdayDateNumber'
  | 'yesterdayYear'
  | 'tomorrowDay'
  | 'tomorrowMonth'
  | 'tomorrowDateNumber'
  | 'tomorrowYear';

export type RevealedSlotsMap = Record<CalendarSlotKey, boolean>;

export interface CurriculumPacingResult {
  effectiveGrade: EffectiveRoutineGrade;
  initialRevealedSlots: RevealedSlotsMap;
  initialWeatherRevealed: boolean;
  badgeEn: string;
  badgeJa: React.ReactNode;
}

export function buildAllSlots(visible: boolean): RevealedSlotsMap {
  return {
    todayDay: visible,
    todayMonth: visible,
    todayDateNumber: visible,
    todayYear: visible,
    yesterdayDay: visible,
    yesterdayMonth: visible,
    yesterdayDateNumber: visible,
    yesterdayYear: visible,
    tomorrowDay: visible,
    tomorrowMonth: visible,
    tomorrowDateNumber: visible,
    tomorrowYear: visible,
  };
}

/**
 * Resolves the effective elementary grade (G3-G6) from ClassroomContext's activeGrade
 * combined with the modal's textbook toggle (Let's Try vs Here We Go).
 */
export function resolveEffectiveGrade(
  activeGrade: GradeLevel | string | undefined,
  textbookPref: TextbookPreference
): EffectiveRoutineGrade {
  const g = String(activeGrade || '').toUpperCase();
  if (textbookPref === 'LETSTRY') {
    if (g.includes('4')) return 'G4';
    if (g.includes('3') || g.includes('1') || g.includes('2') || g.startsWith('KD')) return 'G3';
    // Teacher switched from G5/G6 to Let's Try manually
    return 'G4';
  }
  // HEREWEGO
  if (g.includes('6') || g.startsWith('JHS')) return 'G6';
  return 'G5';
}

/**
 * Automatic Japanese School-Year Curriculum Pacing (April 1 - March 31):
 * - Grade 3: All calendar & weather elements start visible (exposure only).
 * - Grade 4:
 *   - Apr-Jun: All visible (pre-Unit 2/3).
 *   - Jul-Aug: Weather starts hidden (post-Unit 2), Calendar still visible.
 *   - Sep-Mar: Days of the week & Weather start hidden (post-Unit 3).
 * - Grade 5:
 *   - Apr-Jun: Days of the week & Weather start hidden; Months, Dates, Year visible.
 *   - Jul-Mar: Days, Months, Dates & Weather start hidden (post-Unit 2); Year visible.
 * - Grade 6: Everything starts hidden (full recall quiz).
 */
export function getCurriculumPacing(
  activeGrade: GradeLevel | string | undefined,
  textbookPref: TextbookPreference,
  now: Date = new Date()
): CurriculumPacingResult {
  const effectiveGrade = resolveEffectiveGrade(activeGrade, textbookPref);
  const month = now.getMonth() + 1; // 1-12

  // Grade 3: Always visible
  if (effectiveGrade === 'G3') {
    return {
      effectiveGrade,
      initialRevealedSlots: buildAllSlots(true),
      initialWeatherRevealed: true,
      badgeEn: 'G3 • All Visible',
      badgeJa: React.createElement(
        React.Fragment,
        null,
        '3',
        React.createElement('ruby', null, '年', React.createElement('rt', null, 'ねん')),
        '・すべて',
        React.createElement('ruby', null, '表示', React.createElement('rt', null, 'ひょうじ'))
      ),
    };
  }

  // Grade 4: Apr-Jun all visible; Jul-Aug weather hidden; Sep-Mar day + weather hidden
  if (effectiveGrade === 'G4') {
    const isAprToJun = month >= 4 && month <= 6;
    const isJulToAug = month === 7 || month === 8;

    if (isAprToJun) {
      return {
        effectiveGrade,
        initialRevealedSlots: buildAllSlots(true),
        initialWeatherRevealed: true,
        badgeEn: 'G4 Term 1 • All Visible',
        badgeJa: React.createElement(
          React.Fragment,
          null,
          '4',
          React.createElement('ruby', null, '年', React.createElement('rt', null, 'ねん')),
          '1',
          React.createElement('ruby', null, '学期', React.createElement('rt', null, 'がっき')),
          '・すべて',
          React.createElement('ruby', null, '表示', React.createElement('rt', null, 'ひょうじ'))
        ),
      };
    }

    if (isJulToAug) {
      return {
        effectiveGrade,
        initialRevealedSlots: buildAllSlots(true),
        initialWeatherRevealed: false,
        badgeEn: 'G4 Post-U2 • Weather Quiz',
        badgeJa: React.createElement(
          React.Fragment,
          null,
          '4',
          React.createElement('ruby', null, '年', React.createElement('rt', null, 'ねん')),
          'Unit2',
          React.createElement('ruby', null, '後', React.createElement('rt', null, 'ご')),
          '・',
          React.createElement('ruby', null, '天気', React.createElement('rt', null, 'てんき')),
          'クイズ'
        ),
      };
    }

    // Sep-Mar: Days of the week hidden + Weather hidden
    return {
      effectiveGrade,
      initialRevealedSlots: {
        ...buildAllSlots(true),
        todayDay: false,
        yesterdayDay: false,
        tomorrowDay: false,
      },
      initialWeatherRevealed: false,
      badgeEn: 'G4 Term 2–3 • Day & Weather Quiz',
      badgeJa: React.createElement(
        React.Fragment,
        null,
        '4',
        React.createElement('ruby', null, '年', React.createElement('rt', null, 'ねん')),
        '2・3',
        React.createElement('ruby', null, '学期', React.createElement('rt', null, 'がっき')),
        '・',
        React.createElement('ruby', null, '曜日', React.createElement('rt', null, 'ようび')),
        '＆',
        React.createElement('ruby', null, '天気', React.createElement('rt', null, 'てんき'))
      ),
    };
  }

  // Grade 5: Apr-Jun days hidden (+ weather hidden); Jul-Mar days/months/dates hidden (+ weather hidden)
  if (effectiveGrade === 'G5') {
    const isAprToJun = month >= 4 && month <= 6;
    if (isAprToJun) {
      return {
        effectiveGrade,
        initialRevealedSlots: {
          ...buildAllSlots(true),
          todayDay: false,
          yesterdayDay: false,
          tomorrowDay: false,
        },
        initialWeatherRevealed: false,
        badgeEn: 'G5 Term 1 • Day Hidden',
        badgeJa: React.createElement(
          React.Fragment,
          null,
          '5',
          React.createElement('ruby', null, '年', React.createElement('rt', null, 'ねん')),
          '1',
          React.createElement('ruby', null, '学期', React.createElement('rt', null, 'がっき')),
          '・',
          React.createElement('ruby', null, '曜日', React.createElement('rt', null, 'ようび')),
          'かくす'
        ),
      };
    }

    return {
      effectiveGrade,
      initialRevealedSlots: {
        todayDay: false,
        todayMonth: false,
        todayDateNumber: false,
        todayYear: true,
        yesterdayDay: false,
        yesterdayMonth: false,
        yesterdayDateNumber: false,
        yesterdayYear: true,
        tomorrowDay: false,
        tomorrowMonth: false,
        tomorrowDateNumber: false,
        tomorrowYear: true,
      },
      initialWeatherRevealed: false,
      badgeEn: 'G5 Post-U2 • Day/Month/Date Hidden',
      badgeJa: React.createElement(
        React.Fragment,
        null,
        '5',
        React.createElement('ruby', null, '年', React.createElement('rt', null, 'ねん')),
        'Unit2',
        React.createElement('ruby', null, '後', React.createElement('rt', null, 'ご')),
        '・',
        React.createElement('ruby', null, '曜日', React.createElement('rt', null, 'ようび')),
        '・',
        React.createElement('ruby', null, '月日', React.createElement('rt', null, 'がっぴ')),
        'かくす'
      ),
    };
  }

  // Grade 6: Everything hidden to start
  return {
    effectiveGrade: 'G6',
    initialRevealedSlots: buildAllSlots(false),
    initialWeatherRevealed: false,
    badgeEn: 'G6 • Full Quiz (All Hidden)',
    badgeJa: React.createElement(
      React.Fragment,
      null,
      '6',
      React.createElement('ruby', null, '年', React.createElement('rt', null, 'ねん')),
      '・すべてかくす'
    ),
  };
}

export function getDefaultGreetingForTime(now: Date = new Date()): GreetingVariant {
  const minutes = now.getHours() * 60 + now.getMinutes();
  // Before 12:15 (Periods 1-4) -> Good morning; Afternoon (Periods 5-6) -> Good afternoon
  return minutes < 12 * 60 + 15 ? 'morning' : 'afternoon';
}
