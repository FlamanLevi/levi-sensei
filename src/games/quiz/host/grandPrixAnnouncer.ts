export type AnnouncerEventKind = 'GOAL' | 'LEAD' | 'TEAM_LEAD' | 'STREAK' | 'CLIMB' | 'BATTLE' | 'PACE';

export interface AnnouncerFeedItem {
  key: string;
  kind: AnnouncerEventKind;
  priority: number;
  badge: string;
  accent: string;
  en: string;
  ja: string;
  emittedAtMs: number;
}

export interface AnnouncerStandingSnapshot {
  id: string;
  number: number;
  attendanceNumber?: number;
  distanceMeters: number;
  progress: number;
  speedKmh: number;
  streak: number;
  isFinished: boolean;
  correctCount: number;
  totalAnswered: number;
  teamId?: string;
}

export interface AnnouncerTeamSnapshot {
  teamId: string;
  emoji: string;
  enName: string;
  jaName: string;
  avgDistanceMeters: number;
  avgRacePct: number;
  finishedCount: number;
  memberCount: number;
}

export interface AnnouncerEngineInput {
  nowMs: number;
  raceElapsedMs: number;
  standings: AnnouncerStandingSnapshot[];
  teamStandings: AnnouncerTeamSnapshot[];
  isTeamBattle: boolean;
  isTimeTrial: boolean;
  targetLaps: number;
  totalRacers: number;
}

export interface AnnouncerEngineState {
  feed: AnnouncerFeedItem[];
  lastEmitMs: number;
  announcedFinisherIds: Set<string>;
  lastLeaderId: string | null;
  lastTeamLeaderId: string | null;
  lastStreakMilestoneByRacer: Map<string, number>;
  lastClimbAtByRacer: Map<string, number>;
  lastBattlePairKey: string | null;
  lastBattleAtMs: number;
  rankHistory: Array<{ timeMs: number; ranks: Map<string, number> }>;
  pendingHighPriority: Omit<AnnouncerFeedItem, 'emittedAtMs'>[];
  seq: number;
}

export const ANNOUNCER_HOLD_MS = 5000;
export const ANNOUNCER_PRIORITY_INTERRUPT_MS = 1800;
export const ANNOUNCER_MAX_VISIBLE = 3;
export const STREAK_MILESTONES = [3, 5, 8, 10, 15, 20];

export function formatRacerSeatTag(
  racer: Pick<AnnouncerStandingSnapshot, 'number' | 'attendanceNumber'>,
  language: 'en' | 'ja'
): string {
  const seat =
    typeof racer.attendanceNumber === 'number' && Number.isFinite(racer.attendanceNumber)
      ? racer.attendanceNumber
      : racer.number;
  if (seat === 0) {
    return language === 'ja' ? '00番' : '#00';
  }
  return language === 'ja' ? `${seat}番` : `#${seat}`;
}

export function createAnnouncerEngineState(): AnnouncerEngineState {
  return {
    feed: [],
    lastEmitMs: 0,
    announcedFinisherIds: new Set<string>(),
    lastLeaderId: null,
    lastTeamLeaderId: null,
    lastStreakMilestoneByRacer: new Map<string, number>(),
    lastClimbAtByRacer: new Map<string, number>(),
    lastBattlePairKey: null,
    lastBattleAtMs: 0,
    rankHistory: [],
    pendingHighPriority: [],
    seq: 0,
  };
}

function getHighestReachedMilestone(streak: number): number {
  let reached = 0;
  for (const m of STREAK_MILESTONES) {
    if (streak >= m) reached = m;
  }
  return reached;
}

/**
 * Pure event-driven state transition for the 3-line Broadcast Announcer Feed.
 * - Emits immutable headlines using seat numbers only (`#12` / `12番`).
 * - Locks the feed for `ANNOUNCER_HOLD_MS` (5s) between routine updates so someone can read aloud calmly.
 * - Queues high-priority `GOAL` / `LEAD` / `STREAK` / `CLIMB` events and allows `GOAL` interrupts after 1.8s.
 */
export function stepAnnouncerEngine(
  state: AnnouncerEngineState,
  input: AnnouncerEngineInput
): { changed: boolean; feed: AnnouncerFeedItem[] } {
  const { nowMs, raceElapsedMs, standings, teamStandings, isTeamBattle, isTimeTrial, targetLaps, totalRacers } = input;
  if (standings.length === 0) {
    return { changed: false, feed: state.feed };
  }

  const enqueueCandidate = (item: Omit<AnnouncerFeedItem, 'emittedAtMs'>) => {
    // Avoid duplicating an already-queued event with the same semantic key prefix
    if (state.pendingHighPriority.some((p) => p.key === item.key)) return;
    state.pendingHighPriority.push(item);
    state.pendingHighPriority.sort((a, b) => b.priority - a.priority);
    if (state.pendingHighPriority.length > 8) {
      state.pendingHighPriority.length = 8;
    }
  };

  // 1. Track rank history (~1 snapshot/sec, keep last 12s) for Big Mover / Comeback detection
  const lastHist = state.rankHistory[state.rankHistory.length - 1];
  if (!lastHist || nowMs - lastHist.timeMs >= 1000) {
    const ranks = new Map<string, number>();
    standings.forEach((s, idx) => ranks.set(s.id, idx + 1));
    state.rankHistory.push({ timeMs: nowMs, ranks });
    while (state.rankHistory.length > 14) {
      state.rankHistory.shift();
    }
  }

  // 2. Detect GOAL crossings (Priority 100)
  const finishedList = standings.filter((s) => s.isFinished || (!isTimeTrial && s.progress >= targetLaps));
  const finishedCount = finishedList.length;
  for (let i = 0; i < finishedList.length; i++) {
    const finisher = finishedList[i];
    if (state.announcedFinisherIds.has(finisher.id)) continue;
    state.announcedFinisherIds.add(finisher.id);
    const rank = standings.findIndex((s) => s.id === finisher.id) + 1;
    const tagEn = formatRacerSeatTag(finisher, 'en');
    const tagJa = formatRacerSeatTag(finisher, 'ja');
    enqueueCandidate({
      key: `goal-${finisher.id}`,
      kind: 'GOAL',
      priority: 100,
      badge: `🏁 P${rank}`,
      accent: 'border-emerald-400/80 bg-emerald-500/20 text-emerald-200',
      en: `${tagEn} crossed the GOAL! (P${rank} · ${finishedCount}/${totalRacers} finished)`,
      ja: `${tagJa} ゴール！（${rank}位 · ${finishedCount}/${totalRacers}人ゴール）`,
    });
  }

  // 3. Detect Leader Changes (Priority 80) once race is underway (>= 3.5s & >= 15m driven)
  const leader = standings[0];
  if (leader && raceElapsedMs >= 3500 && leader.distanceMeters >= 15) {
    if (state.lastLeaderId === null) {
      state.lastLeaderId = leader.id;
    } else if (state.lastLeaderId !== leader.id && !leader.isFinished) {
      state.lastLeaderId = leader.id;
      const tagEn = formatRacerSeatTag(leader, 'en');
      const tagJa = formatRacerSeatTag(leader, 'ja');
      const pct = Math.min(100, Math.max(0, Math.floor((leader.progress / Math.max(1, targetLaps)) * 100)));
      enqueueCandidate({
        key: `lead-${leader.id}-${Math.floor(nowMs / 8000)}`,
        kind: 'LEAD',
        priority: 82,
        badge: '👑 1ST',
        accent: 'border-amber-400/80 bg-amber-500/20 text-amber-200',
        en: isTimeTrial
          ? `NEW LEADER! ${tagEn} takes 1st (${Math.round(leader.distanceMeters)}m)!`
          : `NEW LEADER! ${tagEn} takes 1st (${pct}%)!`,
        ja: isTimeTrial
          ? `トップ交代！ ${tagJa} が1位に！（${Math.round(leader.distanceMeters)}m）`
          : `トップ交代！ ${tagJa} が1位に！（${pct}%）`,
      });
    }
  }

  // 4. Detect Team Lead Changes (Priority 80)
  if (isTeamBattle && teamStandings.length >= 2 && raceElapsedMs >= 4000) {
    const topTeam = teamStandings[0];
    if (topTeam && topTeam.avgDistanceMeters >= 15) {
      if (state.lastTeamLeaderId === null) {
        state.lastTeamLeaderId = topTeam.teamId;
      } else if (state.lastTeamLeaderId !== topTeam.teamId) {
        state.lastTeamLeaderId = topTeam.teamId;
        const runnerUp = teamStandings[1];
        const gapStr = isTimeTrial
          ? `+${Math.max(0, Math.round(topTeam.avgDistanceMeters - runnerUp.avgDistanceMeters))}m`
          : `+${Math.max(0, topTeam.avgRacePct - runnerUp.avgRacePct)}%`;
        enqueueCandidate({
          key: `teamlead-${topTeam.teamId}-${Math.floor(nowMs / 10000)}`,
          kind: 'TEAM_LEAD',
          priority: 80,
          badge: `${topTeam.emoji} TEAM`,
          accent: 'border-amber-400/80 bg-amber-500/20 text-amber-200',
          en: `TEAM LEAD! ${topTeam.emoji} ${topTeam.enName} takes #1 (${gapStr})!`,
          ja: `チーム首位！ ${topTeam.emoji} ${topTeam.jaName} が1位（${gapStr}）！`,
        });
      }
    }
  }

  // 5. Detect Streak Milestones (Priority 70)
  for (const r of standings) {
    if (r.isFinished || r.streak < STREAK_MILESTONES[0]) continue;
    const milestone = getHighestReachedMilestone(r.streak);
    const prevMilestone = state.lastStreakMilestoneByRacer.get(r.id) || 0;
    if (milestone > prevMilestone) {
      state.lastStreakMilestoneByRacer.set(r.id, milestone);
      const tagEn = formatRacerSeatTag(r, 'en');
      const tagJa = formatRacerSeatTag(r, 'ja');
      enqueueCandidate({
        key: `streak-${r.id}-${milestone}`,
        kind: 'STREAK',
        priority: 70 + Math.min(9, milestone),
        badge: `🔥 ${milestone}x`,
        accent: 'border-rose-400/80 bg-rose-500/20 text-rose-200',
        en: `ON FIRE! ${tagEn} hits ${milestone} in a row!`,
        ja: `絶好調！ ${tagJa} が${milestone}れんぞく正解！`,
      });
    }
  }

  // 6. Detect Big Mover / Comeback (+3 or more positions vs ~8s ago, Priority 60)
  if (raceElapsedMs >= 8000 && state.rankHistory.length >= 2) {
    const baseline =
      state.rankHistory.find((h) => nowMs - h.timeMs <= 9500 && nowMs - h.timeMs >= 5500) ||
      state.rankHistory[0];
    if (baseline && nowMs - baseline.timeMs >= 5000) {
      let bestClimber: { racer: AnnouncerStandingSnapshot; newRank: number; gain: number } | null = null;
      for (let i = 0; i < standings.length; i++) {
        const r = standings[i];
        if (r.isFinished || r.distanceMeters < 40) continue;
        const prevRank = baseline.ranks.get(r.id);
        if (!prevRank) continue;
        const newRank = i + 1;
        const gain = prevRank - newRank;
        const lastClimbAt = state.lastClimbAtByRacer.get(r.id);
        if (gain >= 3 && (lastClimbAt === undefined || nowMs - lastClimbAt >= 18000)) {
          if (!bestClimber || gain > bestClimber.gain) {
            bestClimber = { racer: r, newRank, gain };
          }
        }
      }
      if (bestClimber) {
        state.lastClimbAtByRacer.set(bestClimber.racer.id, nowMs);
        const tagEn = formatRacerSeatTag(bestClimber.racer, 'en');
        const tagJa = formatRacerSeatTag(bestClimber.racer, 'ja');
        enqueueCandidate({
          key: `climb-${bestClimber.racer.id}-${bestClimber.newRank}`,
          kind: 'CLIMB',
          priority: 62,
          badge: `🚀 +${bestClimber.gain}`,
          accent: 'border-fuchsia-400/80 bg-fuchsia-500/20 text-fuchsia-200',
          en: `BIG MOVER! ${tagEn} surged +${bestClimber.gain} spots to P${bestClimber.newRank}!`,
          ja: `ごぼう抜き！ ${tagJa} が${bestClimber.gain}人ぬきで${bestClimber.newRank}位！`,
        });
      }
    }
  }

  // 7. Decide whether it is time to emit the next locked headline
  const msSinceLastEmit = state.lastEmitMs === 0 ? Infinity : nowMs - state.lastEmitMs;
  const topQueued = state.pendingHighPriority[0];
  const canGoalInterrupt =
    Boolean(topQueued && topQueued.kind === 'GOAL') &&
    msSinceLastEmit >= ANNOUNCER_PRIORITY_INTERRUPT_MS;
  const holdExpired = msSinceLastEmit >= ANNOUNCER_HOLD_MS;

  if (!canGoalInterrupt && !holdExpired) {
    return { changed: false, feed: state.feed };
  }

  let nextEvent: Omit<AnnouncerFeedItem, 'emittedAtMs'> | null = null;

  if (topQueued) {
    nextEvent = state.pendingHighPriority.shift() || null;
  } else {
    // Calm periodic spotlight when hold expired and no major event is queued:
    // Prefer a fresh Close Battle in Top 8 (<= 75m), else a steady Leader / Pace snapshot.
    let bestBattle: { rank: number; ahead: AnnouncerStandingSnapshot; behind: AnnouncerStandingSnapshot; gapM: number; pairKey: string } | null = null;
    const scanLimit = Math.min(standings.length - 1, 8);
    for (let i = 0; i < scanLimit; i++) {
      const ahead = standings[i];
      const behind = standings[i + 1];
      if (!ahead || !behind || ahead.isFinished || behind.isFinished) continue;
      if (ahead.distanceMeters < 25) continue;
      const gapM = Math.max(0, Math.round(ahead.distanceMeters - behind.distanceMeters));
      const pairKey = [ahead.id, behind.id].sort().join(':');
      if (pairKey === state.lastBattlePairKey && nowMs - state.lastBattleAtMs < 15000) continue;
      if (gapM <= 75 && (!bestBattle || gapM < bestBattle.gapM)) {
        bestBattle = { rank: i + 1, ahead, behind, gapM, pairKey };
      }
    }

    if (bestBattle) {
      state.lastBattlePairKey = bestBattle.pairKey;
      state.lastBattleAtMs = nowMs;
      const aheadEn = formatRacerSeatTag(bestBattle.ahead, 'en');
      const behindEn = formatRacerSeatTag(bestBattle.behind, 'en');
      const aheadJa = formatRacerSeatTag(bestBattle.ahead, 'ja');
      const behindJa = formatRacerSeatTag(bestBattle.behind, 'ja');
      nextEvent = {
        key: `battle-${bestBattle.pairKey}-${++state.seq}`,
        kind: 'BATTLE',
        priority: 40,
        badge: `⚔️ P${bestBattle.rank}`,
        accent: 'border-cyan-400/75 bg-cyan-500/15 text-cyan-200',
        en: `Close battle for P${bestBattle.rank}! ${behindEn} chases ${aheadEn} (-${bestBattle.gapM}m)`,
        ja: `${bestBattle.rank}位あらそい！ ${behindJa} が ${aheadJa} にせまる（あと${bestBattle.gapM}m）`,
      };
    } else if (leader) {
      const tagEn = formatRacerSeatTag(leader, 'en');
      const tagJa = formatRacerSeatTag(leader, 'ja');
      const leaderPct = Math.min(100, Math.max(0, Math.floor((leader.progress / Math.max(1, targetLaps)) * 100)));
      if (isTeamBattle && teamStandings.length >= 2) {
        const topTeam = teamStandings[0];
        const runnerUp = teamStandings[1];
        const gapStr = isTimeTrial
          ? `+${Math.max(0, Math.round(topTeam.avgDistanceMeters - runnerUp.avgDistanceMeters))}m`
          : `+${Math.max(0, topTeam.avgRacePct - runnerUp.avgRacePct)}%`;
        nextEvent = {
          key: `pace-team-${++state.seq}`,
          kind: 'PACE',
          priority: 20,
          badge: `${topTeam.emoji} PACE`,
          accent: 'border-amber-400/70 bg-amber-500/15 text-amber-200',
          en: `${topTeam.emoji} ${topTeam.enName} leads (${gapStr}) · P1: ${tagEn} (${leaderPct}%)`,
          ja: `${topTeam.emoji} ${topTeam.jaName} がリード（${gapStr}）· 1位: ${tagJa}（${leaderPct}%）`,
        };
      } else {
        nextEvent = {
          key: `pace-${++state.seq}`,
          kind: 'PACE',
          priority: 20,
          badge: '👑 PACE',
          accent: 'border-amber-400/70 bg-amber-500/15 text-amber-200',
          en: isTimeTrial
            ? `${tagEn} leads at ${Math.round(leader.distanceMeters)}m (${leader.correctCount}Q)`
            : `${tagEn} leads the pack at ${leaderPct}% (${leader.speedKmh} km/h)`,
          ja: isTimeTrial
            ? `${tagJa} がトップ！ ${Math.round(leader.distanceMeters)}m（${leader.correctCount}もん）`
            : `${tagJa} がトップ走行中！（${leaderPct}% · ${leader.speedKmh} km/h）`,
        };
      }
    }
  }

  if (!nextEvent) {
    return { changed: false, feed: state.feed };
  }

  const emitted: AnnouncerFeedItem = {
    ...nextEvent,
    emittedAtMs: nowMs,
  };
  state.lastEmitMs = nowMs;
  state.feed = [emitted, ...state.feed].slice(0, ANNOUNCER_MAX_VISIBLE);
  return { changed: true, feed: state.feed };
}

/**
 * Builds the full-field scrolling broadcast ticker items using seat numbers only (`#12` / `12番`).
 */
export function buildBroadcastTickerSegments(params: {
  standings: AnnouncerStandingSnapshot[];
  teamStandings: AnnouncerTeamSnapshot[];
  isTeamBattle: boolean;
  isTimeTrial: boolean;
  targetLaps: number;
  language: 'en' | 'ja';
}): string[] {
  const { standings, teamStandings, isTeamBattle, isTimeTrial, targetLaps, language } = params;
  if (standings.length === 0) return [];

  const segments: string[] = [];
  const totalRacers = standings.length;
  const finishedCount = standings.filter((s) => s.isFinished || (!isTimeTrial && s.progress >= targetLaps)).length;

  // 1. Goal / Team headline segment
  if (isTeamBattle && teamStandings.length > 0) {
    const teamText = teamStandings
      .map((tm, idx) =>
        isTimeTrial
          ? `${idx === 0 ? '👑' : `#${idx + 1}`} ${tm.emoji} ${language === 'ja' ? tm.jaName : tm.enName} ${Math.round(tm.avgDistanceMeters)}m`
          : `${idx === 0 ? '👑' : `#${idx + 1}`} ${tm.emoji} ${language === 'ja' ? tm.jaName : tm.enName} ${tm.avgRacePct}%`
      )
      .join('  ·  ');
    segments.push(teamText);
  }

  if (!isTimeTrial) {
    segments.push(
      language === 'ja'
        ? `🏁 ゴール：${finishedCount}/${totalRacers}人`
        : `🏁 GOAL: ${finishedCount}/${totalRacers} FINISHED`
    );
  }

  // 2. Full running order (seat numbers only so every student gets screen time!)
  const orderText = standings
    .map((r, idx) => {
      const tag = formatRacerSeatTag(r, language);
      const pos = language === 'ja' ? `${idx + 1}位` : `P${idx + 1}`;
      if (r.isFinished) {
        return `${pos} ${tag} 🏁`;
      }
      if (isTimeTrial) {
        return `${pos} ${tag} (${r.correctCount}Q)`;
      }
      const pct = Math.min(100, Math.max(0, Math.floor((r.progress / Math.max(1, targetLaps)) * 100)));
      return `${pos} ${tag} (${pct}%)`;
    })
    .join('  ·  ');
  segments.push(orderText);

  // 3. Hot Streak & Top Speed & Total Class Answers
  const topStreak = [...standings]
    .filter((s) => s.streak >= 3)
    .sort((a, b) => b.streak - a.streak)[0];
  if (topStreak) {
    const tag = formatRacerSeatTag(topStreak, language);
    segments.push(
      language === 'ja'
        ? `🔥 連続正解トップ：${tag}（${topStreak.streak}れんぞく）`
        : `🔥 HOT STREAK: ${tag} (${topStreak.streak} in a row)`
    );
  }

  const fastest = [...standings]
    .filter((s) => !s.isFinished && s.speedKmh >= 90)
    .sort((a, b) => b.speedKmh - a.speedKmh)[0];
  if (fastest) {
    const tag = formatRacerSeatTag(fastest, language);
    segments.push(
      language === 'ja'
        ? `⚡ 最速ペース：${tag}（${fastest.speedKmh} km/h）`
        : `⚡ TOP SPEED: ${tag} (${fastest.speedKmh} km/h)`
    );
  }

  const totalCorrect = standings.reduce((acc, s) => acc + (s.correctCount || 0), 0);
  if (totalCorrect > 0) {
    segments.push(
      language === 'ja'
        ? `✨ クラス合計正解：${totalCorrect}問`
        : `✨ CLASS TOTAL: ${totalCorrect} CORRECT`
    );
  }

  return segments;
}

export interface RubyTextPart {
  text: string;
  rt?: string;
}

const ANNOUNCER_RUBY_ENTRIES: Array<[string, string]> = [
  ['絶好調', 'ぜっこうちょう'],
  ['走行中', 'そうこうちゅう'],
  ['実況', 'じっきょう'],
  ['速報', 'そくほう'],
  ['交代', 'こうたい'],
  ['首位', 'しゅい'],
  ['正解', 'せいかい'],
  ['連続', 'れんぞく'],
  ['最速', 'さいそく'],
  ['合計', 'ごうけい'],
  ['抜', 'ぬ'],
  ['問', 'もん'],
  ['位', 'い'],
  ['番', 'ばん'],
  ['人', 'にん'],
];

const ANNOUNCER_RUBY_REGEX = new RegExp(
  `(${ANNOUNCER_RUBY_ENTRIES.map(([kanji]) => kanji).join('|')})`,
  'g'
);
const ANNOUNCER_RUBY_LOOKUP = new Map<string, string>(ANNOUNCER_RUBY_ENTRIES);

/**
 * Splits a Japanese broadcast callout/ticker string into plain and `<ruby>`-annotated runs
 * so elementary students (G1–G6) and JTEs can read every callout effortlessly.
 */
export function splitAnnouncerRubyParts(text: string): RubyTextPart[] {
  if (!text) return [];
  const rawParts = text.split(ANNOUNCER_RUBY_REGEX).filter(Boolean);
  return rawParts.map((part) => {
    const rt = ANNOUNCER_RUBY_LOOKUP.get(part);
    return rt ? { text: part, rt } : { text: part };
  });
}
