import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANNOUNCER_HOLD_MS,
  ANNOUNCER_PRIORITY_INTERRUPT_MS,
  createAnnouncerEngineState,
  stepAnnouncerEngine,
  formatRacerSeatTag,
  buildBroadcastTickerSegments,
  AnnouncerStandingSnapshot,
} from './grandPrixAnnouncer';

function makeRacer(overrides: Partial<AnnouncerStandingSnapshot> & { id: string; number: number }): AnnouncerStandingSnapshot {
  return {
    attendanceNumber: overrides.number,
    distanceMeters: 100,
    progress: 0.25,
    speedKmh: 120,
    streak: 1,
    isFinished: false,
    correctCount: 5,
    totalAnswered: 6,
    ...overrides,
  };
}

test('formatRacerSeatTag uses concise seat numbers only in EN and JA', () => {
  assert.equal(formatRacerSeatTag({ number: 12, attendanceNumber: 12 }, 'en'), '#12');
  assert.equal(formatRacerSeatTag({ number: 12, attendanceNumber: 12 }, 'ja'), '12番');
  assert.equal(formatRacerSeatTag({ number: 0, attendanceNumber: 0 }, 'en'), '#00');
  assert.equal(formatRacerSeatTag({ number: 0, attendanceNumber: 0 }, 'ja'), '00番');
});

test('stepAnnouncerEngine locks headlines for 5 seconds and queues events without flickering', () => {
  const state = createAnnouncerEngineState();
  const baseStandings = [
    makeRacer({ id: 'p1', number: 5, distanceMeters: 200, progress: 0.4 }),
    makeRacer({ id: 'p2', number: 14, distanceMeters: 185, progress: 0.37 }),
  ];

  // Initial emit at t=1000
  const r1 = stepAnnouncerEngine(state, {
    nowMs: 1000,
    raceElapsedMs: 5000,
    standings: baseStandings,
    teamStandings: [],
    isTeamBattle: false,
    isTimeTrial: false,
    targetLaps: 1,
    totalRacers: 2,
  });
  assert.equal(r1.changed, true);
  assert.equal(r1.feed.length, 1);
  assert.ok(r1.feed[0].en.includes('#14') || r1.feed[0].en.includes('#5'));

  // 2 seconds later with a lead change -> MUST stay locked until 5s hold expires!
  const leadFlip = [
    makeRacer({ id: 'p2', number: 14, distanceMeters: 260, progress: 0.5 }),
    makeRacer({ id: 'p1', number: 5, distanceMeters: 210, progress: 0.41 }),
  ];
  const r2 = stepAnnouncerEngine(state, {
    nowMs: 3000,
    raceElapsedMs: 7000,
    standings: leadFlip,
    teamStandings: [],
    isTeamBattle: false,
    isTimeTrial: false,
    targetLaps: 1,
    totalRacers: 2,
  });
  assert.equal(r2.changed, false, 'Feed must stay locked during 5s hold for non-GOAL events');
  assert.equal(r2.feed.length, 1);

  // At t=1000 + ANNOUNCER_HOLD_MS -> queued NEW LEADER event publishes cleanly at top!
  const r3 = stepAnnouncerEngine(state, {
    nowMs: 1000 + ANNOUNCER_HOLD_MS,
    raceElapsedMs: 10000,
    standings: leadFlip,
    teamStandings: [],
    isTeamBattle: false,
    isTimeTrial: false,
    targetLaps: 1,
    totalRacers: 2,
  });
  assert.equal(r3.changed, true);
  assert.equal(r3.feed.length, 2);
  assert.equal(r3.feed[0].kind, 'LEAD');
  assert.ok(r3.feed[0].en.includes('#14'));
  assert.ok(r3.feed[0].ja.includes('14番'));
});

test('stepAnnouncerEngine lets GOAL interrupt after 1.8s floor and caps visible feed at 3 lines', () => {
  const state = createAnnouncerEngineState();
  const racers = [
    makeRacer({ id: 'p1', number: 3, distanceMeters: 150, progress: 0.3, streak: 3 }),
    makeRacer({ id: 'p2', number: 9, distanceMeters: 120, progress: 0.24, streak: 5 }),
    makeRacer({ id: 'p3', number: 21, distanceMeters: 90, progress: 0.18, streak: 1 }),
  ];

  // Emit first event (streak 5x for #9)
  stepAnnouncerEngine(state, {
    nowMs: 1000,
    raceElapsedMs: 5000,
    standings: racers,
    teamStandings: [],
    isTeamBattle: false,
    isTimeTrial: false,
    targetLaps: 1,
    totalRacers: 3,
  });
  assert.equal(state.feed[0].kind, 'STREAK');

  // 1s later: #3 crosses GOAL -> still under 1.8s floor so waits
  const withGoal = [
    makeRacer({ id: 'p1', number: 3, distanceMeters: 2600, progress: 1.0, isFinished: true }),
    racers[1],
    racers[2],
  ];
  const rTooEarly = stepAnnouncerEngine(state, {
    nowMs: 2000,
    raceElapsedMs: 6000,
    standings: withGoal,
    teamStandings: [],
    isTeamBattle: false,
    isTimeTrial: false,
    targetLaps: 1,
    totalRacers: 3,
  });
  assert.equal(rTooEarly.changed, false);

  // At 1000 + 1800ms: GOAL interrupts cleanly!
  const rGoal = stepAnnouncerEngine(state, {
    nowMs: 1000 + ANNOUNCER_PRIORITY_INTERRUPT_MS,
    raceElapsedMs: 6800,
    standings: withGoal,
    teamStandings: [],
    isTeamBattle: false,
    isTimeTrial: false,
    targetLaps: 1,
    totalRacers: 3,
  });
  assert.equal(rGoal.changed, true);
  assert.equal(rGoal.feed[0].kind, 'GOAL');
  assert.ok(rGoal.feed[0].en.includes('#3'));
  assert.ok(rGoal.feed[0].ja.includes('3番'));
});

test('stepAnnouncerEngine detects Big Mover climb (+3 spots over ~8s)', () => {
  const state = createAnnouncerEngineState();
  const t0 = [
    makeRacer({ id: 'a', number: 1, distanceMeters: 200, progress: 0.4 }),
    makeRacer({ id: 'b', number: 2, distanceMeters: 180, progress: 0.36 }),
    makeRacer({ id: 'c', number: 3, distanceMeters: 160, progress: 0.32 }),
    makeRacer({ id: 'd', number: 4, distanceMeters: 140, progress: 0.28 }),
    makeRacer({ id: 'e', number: 18, distanceMeters: 100, progress: 0.20 }),
  ];

  // Record baseline at t=1000
  stepAnnouncerEngine(state, {
    nowMs: 1000,
    raceElapsedMs: 4000,
    standings: t0,
    teamStandings: [],
    isTeamBattle: false,
    isTimeTrial: false,
    targetLaps: 1,
    totalRacers: 5,
  });

  // 7 seconds later: #18 climbs from P5 -> P2 (+3 spots)
  const t1 = [
    makeRacer({ id: 'a', number: 1, distanceMeters: 400, progress: 0.6 }),
    makeRacer({ id: 'e', number: 18, distanceMeters: 380, progress: 0.56 }),
    makeRacer({ id: 'b', number: 2, distanceMeters: 250, progress: 0.42 }),
    makeRacer({ id: 'c', number: 3, distanceMeters: 220, progress: 0.38 }),
    makeRacer({ id: 'd', number: 4, distanceMeters: 190, progress: 0.34 }),
  ];
  const rClimb = stepAnnouncerEngine(state, {
    nowMs: 8000,
    raceElapsedMs: 11000,
    standings: t1,
    teamStandings: [],
    isTeamBattle: false,
    isTimeTrial: false,
    targetLaps: 1,
    totalRacers: 5,
  });
  assert.equal(rClimb.changed, true);
  assert.equal(rClimb.feed[0].kind, 'CLIMB');
  assert.ok(rClimb.feed[0].en.includes('#18'));
  assert.ok(rClimb.feed[0].en.includes('+3'));
  assert.ok(rClimb.feed[0].ja.includes('18番'));
});

test('buildBroadcastTickerSegments includes full field with seat numbers only', () => {
  const standings = [
    makeRacer({ id: 'p1', number: 5, progress: 0.75, streak: 6, speedKmh: 162, correctCount: 14 }),
    makeRacer({ id: 'p2', number: 14, progress: 0.6, streak: 2, speedKmh: 130, correctCount: 11 }),
  ];

  const enSegs = buildBroadcastTickerSegments({
    standings,
    teamStandings: [],
    isTeamBattle: false,
    isTimeTrial: false,
    targetLaps: 1,
    language: 'en',
  });
  const joinedEn = enSegs.join(' | ');
  assert.ok(joinedEn.includes('P1 #5 (75%)'));
  assert.ok(joinedEn.includes('P2 #14 (60%)'));
  assert.ok(joinedEn.includes('#5 (6 in a row)'));
  assert.ok(joinedEn.includes('25 CORRECT'));

  const jaSegs = buildBroadcastTickerSegments({
    standings,
    teamStandings: [],
    isTeamBattle: false,
    isTimeTrial: false,
    targetLaps: 1,
    language: 'ja',
  });
  const joinedJa = jaSegs.join(' | ');
  assert.ok(joinedJa.includes('1位 5番 (75%)'));
  assert.ok(joinedJa.includes('2位 14番 (60%)'));
});

test('splitAnnouncerRubyParts annotates classroom broadcast kanji with elementary furigana', async () => {
  const { splitAnnouncerRubyParts } = await import('./grandPrixAnnouncer');
  const parts = splitAnnouncerRubyParts('トップ交代！ 12番 が絶好調！ 5れんぞく正解！');
  const rubyMap = new Map(parts.filter((p) => p.rt).map((p) => [p.text, p.rt]));
  assert.equal(rubyMap.get('交代'), 'こうたい');
  assert.equal(rubyMap.get('番'), 'ばん');
  assert.equal(rubyMap.get('絶好調'), 'ぜっこうちょう');
  assert.equal(rubyMap.get('正解'), 'せいかい');
  assert.equal(parts.map((p) => p.text).join(''), 'トップ交代！ 12番 が絶好調！ 5れんぞく正解！');
});
