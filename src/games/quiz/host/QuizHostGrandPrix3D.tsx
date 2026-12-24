import React, { useState, useEffect, useRef, useMemo } from 'react';
import { QuizQuestion, QuizPlayer, GameMode, TeamId, TEAM_PRESETS, PodiumFinisher, SprintSettings } from '../types';
import { Suzuka3DStage, RacerState, RacerTelemetry, CameraViewMode, LANE_DRIVING, LANE_PASSING } from '@/games/suzuka_grand_prix/Suzuka3DStage';
import { SUZUKA_CIRCUIT_LENGTH_METERS } from '@/games/suzuka_grand_prix/engine/Suzuka3DEngine';
import { computeSeededGridOrder } from '@/games/suzuka_grand_prix/engine/suzukaPhysics';
import {
  KART_THEME_LIST,
  TEAM_KART_LIVERIES,
  resolveRacerKartLivery,
  resolveRacerNumber,
} from '@/games/suzuka_grand_prix/kartPresets';
import { getTrackTheme, TIME_OF_DAY_LIST, PRECIPITATION_LIST } from '@/games/suzuka_grand_prix/trackThemes';
import { suzukaAudio } from '@/games/suzuka_grand_prix/services/suzukaAudio';
import { soundEffects } from '@/services/soundEffects';
import { getServerTime } from '@/services/rtdbSafe';
import { useLanguage } from '@/context/LanguageContext';
import { detectClassroomGpuProfile } from '@/utils/classroom3d';
import { BgmControlPill } from '@/components/common';
import { computeGrandPrix3DBgmRate } from '@/hooks/useBGM';
import {
  createAnnouncerEngineState,
  stepAnnouncerEngine,
  buildBroadcastTickerSegments,
  splitAnnouncerRubyParts,
  AnnouncerFeedItem,
  AnnouncerEngineState,
} from './grandPrixAnnouncer';
import {
  Flag,
  Clock,
  Users,
  Trophy,
  Tv,
  CheckCircle2,
  Sparkles,
  Eye,
  X,
  Mic,
} from 'lucide-react';

interface QuizHostGrandPrix3DProps {
  roomCode: string;
  questions: QuizQuestion[];
  players: Record<string, QuizPlayer>;
  gameMode?: GameMode;
  activeTeams?: TeamId[];
  raceStartTime: number;
  sprintSettings?: SprintSettings;
  raceFinishGraceStartTime?: number;
  isLobby?: boolean;
  eyesUp?: boolean;
  onToggleEyesUp?: () => void;
  onTriggerGrace: () => void;
  onFinishRace: (podium: PodiumFinisher[]) => void;
  onExit?: () => void;
  onAddBots?: (count: number) => void;
  onSpeedUpBGM?: (speedUp: boolean) => void;
  onSetBgmPlaybackRate?: (rate: number) => void;
  bgmPlaybackRate?: number;
  bgmTrackTitle?: string | null;
  isBgmMuted?: boolean;
  onToggleBgmMute?: () => void;
  onNextBgmTrack?: () => void;
  bgmVolume?: number;
  onChangeBgmVolume?: (volume: number) => void;
}

export const QuizHostGrandPrix3D: React.FC<QuizHostGrandPrix3DProps> = ({
  roomCode,
  questions,
  players,
  gameMode,
  activeTeams,
  raceStartTime,
  sprintSettings,
  raceFinishGraceStartTime,
  isLobby = false,
  eyesUp,
  onToggleEyesUp,
  onTriggerGrace,
  onFinishRace,
  onExit,
  onAddBots,
  onSpeedUpBGM: _onSpeedUpBGM,
  onSetBgmPlaybackRate,
  bgmPlaybackRate = 1.0,
  bgmTrackTitle,
  isBgmMuted,
  onToggleBgmMute,
  onNextBgmTrack,
  bgmVolume,
  onChangeBgmVolume,
}) => {
  const { t, language } = useLanguage();
  const isTimeTrial = sprintSettings?.sprintMode === 'TIME_TRIAL';
  const targetLaps = sprintSettings?.targetLaps3D || 1;
  const timeLimitSeconds = sprintSettings?.timeLimitSeconds || 90;
  const graceSeconds = sprintSettings?.graceCountdownSeconds || 15;

  const [cameraMode, setCameraMode] = useState<CameraViewMode>('DIRECTOR');
  const [performanceProfile, setPerformanceProfile] = useState<'MOBILE' | 'DESKTOP_HD'>(() => {
    if (typeof navigator !== 'undefined') {
      const gpu = detectClassroomGpuProfile();
      if (gpu.isLowPower) return 'MOBILE';
    }
    return 'DESKTOP_HD';
  });
  const [liveTelemetry, setLiveTelemetry] = useState<RacerTelemetry[]>([]);

  // Race start lights sequence (5 red lights -> green flag at raceStartTime + 2400ms)
  // Brisk 400ms per light: 0.4s (1), 0.8s (2), 1.2s (3), 1.6s (4), 2.0s (5), 2.4s (Green Flag!)
  const greenFlagTime = raceStartTime + 2400;
  const [nowTime, setNowTime] = useState<number>(() => getServerTime());

  const graceTriggeredRef = useRef<boolean>(false);
  const finishTriggeredRef = useRef<boolean>(false);

  useEffect(() => {
    graceTriggeredRef.current = false;
    finishTriggeredRef.current = false;
  }, [raceStartTime]);

  const elapsedSinceStart = Math.max(0, nowTime - raceStartTime);
  const lightsCount = isLobby ? 0 : (elapsedSinceStart >= 2400 ? 6 : Math.max(0, Math.floor(elapsedSinceStart / 400)));
  const raceActive = !isLobby && elapsedSinceStart >= 2400;

  useEffect(() => {
    if (isLobby) return;
    // Dynamic refresh rate: 100ms during start lights countdown for crisp 400ms light changes,
    // switching to 500ms (2 Hz) once race is active to prevent React main-thread choking on host TV/iPad
    const intervalMs = raceActive ? 500 : 100;
    const clock = setInterval(() => {
      setNowTime(getServerTime());
    }, intervalMs);
    return () => clearInterval(clock);
  }, [isLobby, raceActive]);

  useEffect(() => {
    return () => {
      suzukaAudio.stopAll();
    };
  }, []);

  // Countdown beeps on light changes
  const prevLightsRef = useRef<number>(lightsCount);
  useEffect(() => {
    if (!isLobby && lightsCount > prevLightsRef.current) {
      if (lightsCount <= 5 && lightsCount > 0) {
        soundEffects.playRaceCountdownBeep(false);
      } else if (lightsCount === 6) {
        soundEffects.playRaceCountdownBeep(true);
      }
    }
    prevLightsRef.current = lightsCount;
  }, [lightsCount, isLobby]);

  const elapsedMs = raceActive ? Math.max(0, nowTime - greenFlagTime) : 0;
  const timeTrialRemainingMs = isTimeTrial
    ? raceActive
      ? Math.max(0, timeLimitSeconds * 1000 - elapsedMs)
      : timeLimitSeconds * 1000
    : 0;
  const isTimeTrialExpired = isTimeTrial && raceActive && timeTrialRemainingMs <= 0;

  const graceElapsedMs = raceFinishGraceStartTime ? Math.max(0, nowTime - raceFinishGraceStartTime) : 0;
  const graceRemainingSeconds = raceFinishGraceStartTime
    ? Math.max(0, Math.ceil((graceSeconds * 1000 - graceElapsedMs) / 1000))
    : graceSeconds;
  const isGraceExpired = raceFinishGraceStartTime ? graceElapsedMs >= graceSeconds * 1000 : false;

  const playerList = useMemo(() => Object.values(players), [players]);
  const isTeamBattle = useMemo(
    () => gameMode === 'TEAM' || playerList.some((p) => Boolean(p.teamId)),
    [gameMode, playerList]
  );

  // Convert Eigo Arena players into 3D RacerStates (seeded fair starting grid + F1 Constructor Team Livery)
  const racers3D: RacerState[] = useMemo(() => {
    const gridOrdered = computeSeededGridOrder(playerList, raceStartTime);
    return gridOrdered.map((p, idx) => {
      const fallbackThemeId = KART_THEME_LIST[idx % KART_THEME_LIST.length].id;
      const livery = resolveRacerKartLivery(p.kartTheme || fallbackThemeId, p.teamId);

      // Derive speed from live speedKmh if reported, or from currentStreak/correctCount
      const streak = p.currentStreak || 0;
      const fallbackSpeed = p.isFinished
        ? 80
        : (p.totalAnswered || 0) === 0
        ? 0
        : Math.min(175, 75 + streak * 25);
      const speedKmh = p.speedKmh !== undefined ? p.speedKmh : fallbackSpeed;

      const racerNum = resolveRacerNumber(p, idx);
      return {
        id: p.id,
        name: p.nickname,
        number: racerNum,
        classLabel: p.classLabel,
        teamId: p.teamId,
        gridSlot: idx,
        colorHex: livery.colorHex,
        stripeHex: livery.stripeHex,
        rimHex: livery.rimHex,
        suitHex: livery.suitHex,
        helmetHex: livery.helmetHex,
        visorHex: livery.visorHex,
        speedKmh,
        targetSpeedKmh: speedKmh,
        streak,
        isFinished: !!p.isFinished,
        inPitStop: !!p.inPitStop,
        laneOffset: idx % 2 === 0 ? LANE_DRIVING : LANE_PASSING,
        isBoosting: speedKmh >= 145 || streak >= 3,
        authoritativeDistanceMeters: p.distanceMeters,
        kartLoadout: p.kartLoadout,
      };
    });
  }, [playerList, raceStartTime]);

  // Leaderboard sorted by 3D telemetry distance + finished status
  const sortedStandings = useMemo(() => {
    const telemetryMap = new Map<string, RacerTelemetry>();
    liveTelemetry.forEach((tItem) => telemetryMap.set(tItem.id, tItem));

    return [...playerList]
      .map((p, idx) => {
        const telem = telemetryMap.get(p.id);
        const dist = telem?.distanceMeters ?? p.distanceMeters ?? (p.correctCount || 0) * 95;
        const progress = telem?.progress ?? (dist > 0 ? dist / SUZUKA_CIRCUIT_LENGTH_METERS : 0);
        const speed = Math.round(telem?.speedKmh ?? p.speedKmh ?? 0);
        const fallbackThemeId = KART_THEME_LIST[idx % KART_THEME_LIST.length].id;
        const livery = resolveRacerKartLivery(p.kartTheme || fallbackThemeId, p.teamId);

        return {
          player: p,
          number: resolveRacerNumber(p, idx),
          colorHex: livery.colorHex,
          distanceMeters: dist,
          progress,
          lap: Math.min(targetLaps, Math.max(1, Math.floor(progress) + 1)),
          speedKmh: speed,
        };
      })
      .sort((a, b) => {
        if (!isTimeTrial) {
          const aFinished = a.player.isFinished || a.progress >= targetLaps;
          const bFinished = b.player.isFinished || b.progress >= targetLaps;
          if (aFinished && !bFinished) return -1;
          if (!aFinished && bFinished) return 1;
          if (aFinished && bFinished) {
            return (a.player.finishTimeMs || 999999) - (b.player.finishTimeMs || 999999);
          }
        }
        if (Math.abs(b.distanceMeters - a.distanceMeters) > 1) {
          return b.distanceMeters - a.distanceMeters;
        }
        return (b.player.score || 0) - (a.player.score || 0);
      });
  }, [playerList, liveTelemetry, isTimeTrial, targetLaps]);

  // Live Team Standings for Team Battle broadcast HUD
  const liveTeamStandings = useMemo(() => {
    if (!isTeamBattle) return [];
    const teamIdsSet = new Set<TeamId>(activeTeams || []);
    for (const s of sortedStandings) {
      if (s.player.teamId && s.player.teamId in TEAM_PRESETS) {
        teamIdsSet.add(s.player.teamId);
      }
    }
    const teamIds = Array.from(teamIdsSet);
    if (teamIds.length === 0) return [];

    return teamIds
      .map((tId) => {
        const members = sortedStandings.filter((s) => s.player.teamId === tId);
        const memberCount = members.length;
        const finishedCount = members.filter(
          (m) => m.player.isFinished || (!isTimeTrial && m.progress >= targetLaps)
        ).length;
        const avgDistanceMeters =
          memberCount > 0
            ? members.reduce((acc, m) => acc + m.distanceMeters, 0) / memberCount
            : 0;
        const avgRacePct =
          memberCount > 0
            ? Math.min(
                100,
                Math.max(
                  0,
                  Math.round(
                    (members.reduce(
                      (acc, m) =>
                        acc +
                        (m.player.isFinished
                          ? 1
                          : Math.min(1, Math.max(0, m.progress / Math.max(1, targetLaps)))),
                      0
                    ) /
                      memberCount) *
                      100
                  )
                )
              )
            : 0;
        const avgCorrect =
          memberCount > 0
            ? Math.round((members.reduce((acc, m) => acc + (m.player.correctCount || 0), 0) / memberCount) * 10) / 10
            : 0;
        const avgScore =
          memberCount > 0
            ? Math.round(members.reduce((acc, m) => acc + (m.player.score || 0), 0) / memberCount)
            : 0;

        return {
          teamId: tId,
          preset: TEAM_PRESETS[tId],
          colorHex: TEAM_KART_LIVERIES[tId]?.colorHex ?? 0x64748b,
          memberCount,
          finishedCount,
          avgDistanceMeters,
          avgRacePct,
          avgCorrect,
          avgScore,
        };
      })
      .sort((a, b) => {
        if (Math.abs(b.avgDistanceMeters - a.avgDistanceMeters) > 1) {
          return b.avgDistanceMeters - a.avgDistanceMeters;
        }
        return b.avgScore - a.avgScore;
      });
  }, [isTeamBattle, activeTeams, sortedStandings, isTimeTrial, targetLaps]);

  const finishedRacers = useMemo(
    () => sortedStandings.filter((s) => s.player.isFinished || (!isTimeTrial && s.progress >= targetLaps)),
    [sortedStandings, isTimeTrial, targetLaps]
  );

  // Event-driven 5-second-locked Broadcast Announcer Feed & Full-Field Scrolling Ticker (seat numbers only)
  // Defaults to Japanese ('ja') independently of teacher setup UI language so JTE & elementary students can read aloud
  const [broadcastLang, setBroadcastLang] = useState<'ja' | 'en'>('ja');
  const announcerEngineRef = useRef<AnnouncerEngineState>(createAnnouncerEngineState());
  const [announcerFeed, setAnnouncerFeed] = useState<AnnouncerFeedItem[]>([]);
  const [tickerSegments, setTickerSegments] = useState<string[]>([]);
  const lastTickerRefreshRef = useRef<number>(0);

  // Reset announcer state cleanly whenever a new race starts or returns to lobby
  useEffect(() => {
    announcerEngineRef.current = createAnnouncerEngineState();
    setAnnouncerFeed([]);
    setTickerSegments([]);
    lastTickerRefreshRef.current = 0;
  }, [raceStartTime, isLobby]);

  // Step the event-driven announcer on the host's calm 2 Hz race clock (only triggers React render when 5s hold expires or GOAL interrupts)
  const latestStandingsRef = useRef(sortedStandings);
  const latestTeamStandingsRef = useRef(liveTeamStandings);
  latestStandingsRef.current = sortedStandings;
  latestTeamStandingsRef.current = liveTeamStandings;

  useEffect(() => {
    if (isLobby || !raceActive) return;
    const currentStandings = latestStandingsRef.current;
    if (currentStandings.length === 0) return;

    const mappedStandings = currentStandings.map((s) => ({
      id: s.player.id,
      number: s.number,
      attendanceNumber: s.player.attendanceNumber,
      distanceMeters: s.distanceMeters,
      progress: s.progress,
      speedKmh: s.speedKmh,
      streak: s.player.currentStreak || 0,
      isFinished: Boolean(s.player.isFinished || (!isTimeTrial && s.progress >= targetLaps)),
      correctCount: s.player.correctCount || 0,
      totalAnswered: s.player.totalAnswered || 0,
      teamId: s.player.teamId,
    }));

    const mappedTeams = latestTeamStandingsRef.current.map((tm) => ({
      teamId: tm.teamId,
      emoji: tm.preset.emoji,
      enName: tm.preset.name.replace(/\s*Team$/i, ''),
      jaName: tm.preset.jaName,
      avgDistanceMeters: tm.avgDistanceMeters,
      avgRacePct: tm.avgRacePct,
      finishedCount: tm.finishedCount,
      memberCount: tm.memberCount,
    }));

    const result = stepAnnouncerEngine(announcerEngineRef.current, {
      nowMs: nowTime,
      raceElapsedMs: elapsedMs,
      standings: mappedStandings,
      teamStandings: mappedTeams,
      isTeamBattle,
      isTimeTrial,
      targetLaps,
      totalRacers: playerList.length,
    });

    if (result.changed) {
      setAnnouncerFeed([...result.feed]);
    }

    // Refresh bottom broadcast ticker text calmly every 6s without resetting CSS marquee scroll position
    if (lastTickerRefreshRef.current === 0 || nowTime - lastTickerRefreshRef.current >= 6000) {
      lastTickerRefreshRef.current = nowTime;
      setTickerSegments(
        buildBroadcastTickerSegments({
          standings: mappedStandings,
          teamStandings: mappedTeams,
          isTeamBattle,
          isTimeTrial,
          targetLaps,
          language: broadcastLang,
        })
      );
    }
  }, [nowTime, isLobby, raceActive, elapsedMs, isTeamBattle, isTimeTrial, targetLaps, playerList.length, broadcastLang]);

  // Immediately re-localize bottom ticker when broadcast language toggles
  useEffect(() => {
    if (isLobby || !raceActive || latestStandingsRef.current.length === 0) return;
    lastTickerRefreshRef.current = 0;
  }, [broadcastLang, isLobby, raceActive]);

  const tickerText = useMemo(() => tickerSegments.join('   ◆   '), [tickerSegments]);
  const tickerDurationSec = useMemo(() => {
    const len = Math.max(40, tickerText.length);
    return Math.max(24, Math.min(72, Math.round(len * 0.23)));
  }, [tickerText]);

  const renderBroadcastText = (text: string): React.ReactNode => {
    if (broadcastLang !== 'ja') return text;
    return splitAnnouncerRubyParts(text).map((part, idx) =>
      part.rt ? (
        <ruby key={idx}>
          {part.text}
          <rt>{part.rt}</rt>
        </ruby>
      ) : (
        <React.Fragment key={idx}>{part.text}</React.Fragment>
      )
    );
  };

  // Trigger grace countdown when configured % of connected racers finish in Lap Race (default 50%)
  const graceThresholdRatio = (sprintSettings?.graceFinisherThresholdPct || 50) / 100;
  const graceTriggerCount =
    playerList.length > 1 ? Math.max(1, Math.ceil(playerList.length * graceThresholdRatio)) : 1;

  // Proportional BGM tempo ramp: 1.00x -> 1.24x as finishers approach graceTriggerCount, 1.25x at grace countdown
  const targetBgmRate = useMemo(
    () =>
      computeGrandPrix3DBgmRate({
        isLobby,
        raceActive,
        isTimeTrial,
        timeTrialRemainingMs,
        hasGraceCountdown: Boolean(raceFinishGraceStartTime),
        finishedCount: finishedRacers.length,
        graceTriggerCount,
      }),
    [
      isLobby,
      raceActive,
      isTimeTrial,
      timeTrialRemainingMs,
      raceFinishGraceStartTime,
      finishedRacers.length,
      graceTriggerCount,
    ]
  );

  useEffect(() => {
    onSetBgmPlaybackRate?.(targetBgmRate);
  }, [targetBgmRate, onSetBgmPlaybackRate]);

  useEffect(() => {
    return () => {
      onSetBgmPlaybackRate?.(1.0);
    };
  }, [onSetBgmPlaybackRate]);

  useEffect(() => {
    if (
      !isTimeTrial &&
      raceActive &&
      playerList.length > 1 &&
      finishedRacers.length >= graceTriggerCount &&
      finishedRacers.length < playerList.length &&
      !raceFinishGraceStartTime &&
      !graceTriggeredRef.current
    ) {
      graceTriggeredRef.current = true;
      soundEffects.playUrgencyTick();
      onTriggerGrace();
    }
  }, [isTimeTrial, raceActive, playerList.length, finishedRacers.length, graceTriggerCount, raceFinishGraceStartTime, onTriggerGrace]);

  const handleManualOrAutoFinish = () => {
    if (finishTriggeredRef.current) return;
    finishTriggeredRef.current = true;
    const podium: PodiumFinisher[] = sortedStandings.slice(0, 3).map((s, idx) => ({
      playerId: s.player.id,
      nickname: s.player.nickname,
      finishTimeMs: s.player.finishTimeMs || elapsedMs,
      rank: idx + 1,
      teamId: s.player.teamId,
      correctCount: s.player.correctCount || 0,
      totalAnswered: s.player.totalAnswered || 0,
    }));
    onFinishRace(podium);
  };

  // Auto-end race when grace timer expires, all racers finish, or time trial ends
  useEffect(() => {
    if (!raceActive || finishTriggeredRef.current) return;
    const allFinished = !isTimeTrial && playerList.length > 0 && finishedRacers.length >= playerList.length;
    if (isGraceExpired || allFinished || isTimeTrialExpired) {
      handleManualOrAutoFinish();
    }
  }, [raceActive, isTimeTrial, playerList.length, finishedRacers.length, isGraceExpired, isTimeTrialExpired]);

  const formatTimer = (ms: number) => {
    const totalSeconds = Math.floor(ms / 1000);
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    const tenths = Math.floor((ms % 1000) / 100);
    return `${mins}:${secs.toString().padStart(2, '0')}.${tenths}`;
  };

  return (
    <div
      className={`fixed inset-0 w-screen h-dvh flex flex-col bg-slate-950 text-white overflow-hidden select-none ${
        isLobby ? 'pointer-events-none z-0' : 'z-40'
      }`}
    >
      {/* Top Broadcast Control Bar */}
      {!isLobby && (
        <header className="h-14 bg-slate-900 border-b border-slate-800 px-3 sm:px-5 flex items-center justify-between gap-2 shrink-0 z-30 flex-nowrap">
          {/* Left: Title, Room PIN & Race Mode */}
          <div className="flex items-center gap-2 min-w-0 flex-1 overflow-x-auto no-scrollbar flex-nowrap">
            <span className="text-2xl shrink-0">🏎️</span>
            <div className="flex items-center gap-2 flex-nowrap shrink-0">
              <span className="text-sm sm:text-base font-black text-white tracking-tight whitespace-nowrap">
                {t('3D Suzuka Grand Prix', '3D 鈴鹿グランプリ')}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-500 text-slate-950 font-mono font-black text-xs shadow-xs whitespace-nowrap">
                PIN: {roomCode}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-cyan-400 font-black text-xs flex items-center gap-1 whitespace-nowrap">
                <Flag size={11} />
                <span>
                  {isTimeTrial
                    ? t(`Time Trial (${timeLimitSeconds}s)`, `タイムアタック (${timeLimitSeconds}秒)`)
                    : t(`${targetLaps}-Lap Race`, `${targetLaps}周レース`)}
                </span>
              </span>
              {(() => {
                const trackTheme = getTrackTheme(sprintSettings?.trackTheme);
                const todItem = TIME_OF_DAY_LIST.find((x) => x.id === (sprintSettings?.timeOfDay || 'LE_MANS_CYCLE'));
                const precipItem = PRECIPITATION_LIST.find((x) => x.id === (sprintSettings?.precipitation || trackTheme.defaultPrecipitation));
                return (
                  <span className={`px-2.5 py-0.5 rounded-full border font-black text-xs flex items-center gap-1 whitespace-nowrap shrink-0 ${trackTheme.badgeClass}`}>
                    <span>{trackTheme.emoji}</span>
                    <span>{t(trackTheme.shortEn, trackTheme.shortJa)}</span>
                    {todItem && (
                      <>
                        <span className="opacity-50">·</span>
                        <span>{todItem.emoji}</span>
                        <span>{t(todItem.shortEn, todItem.shortJa)}</span>
                      </>
                    )}
                    {precipItem && precipItem.id !== 'NONE' && (
                      <>
                        <span className="opacity-50">·</span>
                        <span>{precipItem.emoji}</span>
                      </>
                    )}
                  </span>
                );
              })()}
            </div>
          </div>

          {/* Center: Live Race Stopwatch / Countdown */}
          <div className="flex items-center gap-2 shrink-0 flex-nowrap">
            {raceFinishGraceStartTime && !isTimeTrial ? (
              <div className="px-3.5 py-1 rounded-xl bg-rose-600 text-white font-black text-xs sm:text-sm flex items-center gap-2 animate-pulse shadow-lg whitespace-nowrap">
                <Clock size={15} />
                <span>
                  {t(`FINAL COUNTDOWN: ${graceRemainingSeconds}s`, `終了カウントダウン: 残り${graceRemainingSeconds}秒`)}
                </span>
              </div>
            ) : (
              <div className="px-3.5 py-1 rounded-xl bg-slate-950 border border-slate-800 font-mono font-black text-sm sm:text-base text-amber-400 flex items-center gap-2 whitespace-nowrap">
                <Clock size={15} className="text-amber-400" />
                <span>{isTimeTrial ? formatTimer(timeTrialRemainingMs) : formatTimer(elapsedMs)}</span>
              </div>
            )}
          </div>

          {/* Right: Host Action Controls (Eyes Up, Test Bots, BGM, Finish Race, Cancel) */}
          <div className="flex items-center gap-2 shrink-0 flex-nowrap">
            {onToggleEyesUp && (
              <button
                type="button"
                onClick={onToggleEyesUp}
                className={`px-2.5 py-1.5 rounded-xl font-black text-xs flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 whitespace-nowrap border shadow-sm ${
                  eyesUp
                    ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 border-amber-300 animate-pulse'
                    : 'bg-slate-800/90 hover:bg-slate-700 text-amber-300 border-amber-500/40'
                }`}
                title={t('Freeze all student iPads for classroom attention', '全員のiPad画面を一時停止して前を向かせる') as string}
              >
                <Eye size={13} />
                <span>{eyesUp ? t('Eyes Up ON', '注目中！') : t('Eyes Up', '注目')}</span>
              </button>
            )}

            {onAddBots && (roomCode.startsWith('9') || playerList.length === 0 || playerList.some((p) => p.id.startsWith('bot_'))) && (
              <button
                type="button"
                onClick={() => onAddBots(5)}
                className="px-2.5 py-1.5 rounded-xl bg-indigo-950/80 hover:bg-indigo-900 border border-indigo-700/80 text-indigo-300 font-bold text-xs flex items-center gap-1 cursor-pointer transition-all active:scale-95 whitespace-nowrap"
                title={t('Add 5 AI Bot Racers (Test Mode)', 'AIレーサーを5台追加（テスト用）') as string}
              >
                <Users size={13} />
                <span>{t('+5 Bots', '+5 ボット')}</span>
              </button>
            )}

            {onToggleBgmMute && bgmTrackTitle && (
              <BgmControlPill
                trackTitle={bgmTrackTitle}
                isMuted={isBgmMuted}
                onToggleMute={onToggleBgmMute}
                onNextTrack={onNextBgmTrack}
                volume={bgmVolume}
                onChangeVolume={onChangeBgmVolume}
                playbackRate={bgmPlaybackRate}
                compact={true}
                variant="dark"
              />
            )}

            <button
              type="button"
              onClick={handleManualOrAutoFinish}
              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 shadow-md whitespace-nowrap"
            >
              <Flag size={13} />
              <span>{t('Finish & Podium', 'レース終了・表彰台へ')}</span>
            </button>

            {onExit && (
              <>
                <div className="h-5 w-px bg-slate-700/80 mx-0.5 shrink-0" />
                <button
                  type="button"
                  onClick={onExit}
                  className="px-2 py-1.5 rounded-xl bg-slate-900/80 hover:bg-rose-950 border border-slate-700 hover:border-rose-700 text-slate-400 hover:text-rose-300 font-bold text-xs flex items-center gap-1 cursor-pointer transition-all active:scale-95 whitespace-nowrap"
                  title={t('Cancel race and close room without podium', '表彰台を出さずにレースを中断・解散') as string}
                >
                  <X size={13} />
                  <span>{t('Cancel', '中断')}</span>
                </button>
              </>
            )}
          </div>
        </header>
      )}

      {/* Main 3D Broadcast Stage */}
      <main className="flex-1 w-full h-full min-h-0 flex relative overflow-hidden">
        {/* Top-Left & Top-Right Floating Camera & Start Lights / Finisher Pill */}
        {!isLobby && (
          <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
            <div className="flex items-center flex-nowrap overflow-x-auto no-scrollbar max-w-full gap-1 p-1 rounded-xl bg-slate-950/92 border border-slate-800 pointer-events-auto shadow-xl text-xs font-black">
              <span className="text-amber-400 px-2 flex items-center gap-1 shrink-0 whitespace-nowrap">
                <Tv size={12} />
                <span>{t('TV CAM:', 'TVカメラ:')}</span>
              </span>
              {([
                { mode: 'DIRECTOR', labelEn: '🎬 AI Director', labelJa: '🎬 AI自動カメラ' },
                { mode: 'BATTLE', labelEn: '⚔️ Battle Cam', labelJa: '⚔️ バトル' },
                { mode: 'LEADER', labelEn: '🏎️ Leader', labelJa: '🏎️ 先頭追跡' },
                { mode: 'DRONE', labelEn: '🚁 Pack Heli', labelJa: '🚁 空撮ヘリ' },
                { mode: 'ISOMETRIC', labelEn: '🗺️ Overhead', labelJa: '🗺️ 上空マップ' },
              ] as { mode: CameraViewMode; labelEn: string; labelJa: string }[]).map(({ mode, labelEn, labelJa }) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setCameraMode(mode)}
                  className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                    cameraMode === mode
                      ? 'bg-amber-500 text-slate-950 font-black shadow-xs'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {language === 'ja' ? labelJa : labelEn}
                </button>
              ))}

              <div className="h-4 w-px bg-slate-800 mx-0.5" />

              <select
                value={
                  ['MAIN_STRAIGHT', 'S_CURVES', 'DEGNER', 'HAIRPIN', 'SPOON', 'BRIDGE', '130R', 'CHICANE'].includes(
                    cameraMode
                  )
                    ? cameraMode
                    : ''
                }
                onChange={(e) => {
                  if (e.target.value) setCameraMode(e.target.value as CameraViewMode);
                }}
                aria-label="Fixed Landmark Camera"
                className={`px-2.5 py-1 rounded-lg text-xs font-black cursor-pointer transition-all outline-none border ${
                  ['MAIN_STRAIGHT', 'S_CURVES', 'DEGNER', 'HAIRPIN', 'SPOON', 'BRIDGE', '130R', 'CHICANE'].includes(
                    cameraMode
                  )
                    ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-xs'
                    : 'bg-slate-900 text-slate-300 border-slate-700 hover:text-white'
                }`}
              >
                <option value="" disabled className="bg-slate-900 text-slate-400">
                  {language === 'ja' ? '📹 コース定点カメラ...' : '📹 Landmark Cams...'}
                </option>
                <option value="MAIN_STRAIGHT" className="bg-slate-900 text-white">
                  {language === 'ja' ? '🏁 メインストレート & 観客席' : '🏁 Main Straight & Grandstand'}
                </option>
                <option value="S_CURVES" className="bg-slate-900 text-white">
                  {language === 'ja' ? '🐍 S字カーブ' : '🐍 S-Curves (Esses)'}
                </option>
                <option value="DEGNER" className="bg-slate-900 text-white">
                  {language === 'ja' ? '🌉 デグナー下立体交差' : '🌉 Degner Underpass'}
                </option>
                <option value="HAIRPIN" className="bg-slate-900 text-white">
                  {language === 'ja' ? '🔄 180° ヘアピン' : '🔄 180° Hairpin'}
                </option>
                <option value="SPOON" className="bg-slate-900 text-white">
                  {language === 'ja' ? '🥄 スプーンカーブ' : '🥄 Spoon Curve'}
                </option>
                <option value="BRIDGE" className="bg-slate-900 text-white">
                  {language === 'ja' ? '🌉 立体交差ブリッジ' : '🌉 Overpass Bridge'}
                </option>
                <option value="130R" className="bg-slate-900 text-white">
                  {language === 'ja' ? '💨 130R 高速コーナー' : '💨 130R High-Speed'}
                </option>
                <option value="CHICANE" className="bg-slate-900 text-white">
                  {language === 'ja' ? '🎡 シケイン & 大観覧車' : '🎡 Casio Chicane & Ferris Wheel'}
                </option>
              </select>

              <div className="h-4 w-px bg-slate-800 mx-0.5" />

              <button
                type="button"
                onClick={() => setPerformanceProfile((p) => (p === 'MOBILE' ? 'DESKTOP_HD' : 'MOBILE'))}
                className={`px-2 py-1 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center justify-center shrink-0 ${
                  performanceProfile === 'MOBILE'
                    ? 'bg-slate-800/90 text-emerald-400 hover:bg-slate-700'
                    : 'bg-slate-800/90 text-sky-400 hover:bg-slate-700'
                }`}
                aria-label={performanceProfile === 'MOBILE' ? 'Switch to HD 3D Mode' : 'Switch to Smooth Performance Mode'}
                title={performanceProfile === 'MOBILE' ? t('Graphics: Smooth Eco Mode (click for HD)', '画質: 滑らか軽量モード（クリックでHD）') as string : t('Graphics: HD 3D Mode (click for Eco)', '画質: 高画質3Dモード（クリックで軽量）') as string}
              >
                <span>{performanceProfile === 'MOBILE' ? '⚡' : '💎'}</span>
              </button>
            </div>

            {/* Start Lights Pill (auto-morphs into live Finisher Counter 4s after Green Flag) */}
            {elapsedSinceStart < 6400 ? (
              <div className="px-3 py-1.5 rounded-xl bg-slate-950/92 border border-slate-800 shadow-xl flex items-center gap-2 pointer-events-auto">
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((idx) => (
                    <div
                      key={idx}
                      className={`w-3 h-3 rounded-full border transition-all ${
                        lightsCount === 6
                          ? 'bg-emerald-500 border-emerald-300 shadow-[0_0_8px_#10b981]'
                          : lightsCount >= idx
                          ? 'bg-rose-600 border-rose-400 shadow-[0_0_6px_#ef4444]'
                          : 'bg-slate-900 border-slate-800'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-xs font-black text-white whitespace-nowrap">
                  {lightsCount === 6 ? t('🟢 GREEN FLAG', '🟢 スタート！') : t('START PROCEDURE', 'スタート準備')}
                </span>
              </div>
            ) : !isTimeTrial ? (
              <div className="px-3 py-1.5 rounded-xl bg-slate-950/90 border border-slate-700/90 shadow-xl flex items-center gap-2 pointer-events-auto text-xs font-black text-slate-200 whitespace-nowrap">
                <Flag size={13} className="text-emerald-400 shrink-0" />
                <span>
                  {sortedStandings.filter((s) => s.player.isFinished || s.progress >= targetLaps).length} / {playerList.length}{' '}
                  {t('FINISHED', 'ゴール')}
                </span>
              </div>
            ) : null}
          </div>
        )}

        {/* 3D Suzuka Broadcast Viewport */}
        <Suzuka3DStage
          mode="BROADCAST"
          cameraMode={cameraMode}
          activeRacerId={sortedStandings[0]?.player.id}
          racers={racers3D}
          lightsCount={lightsCount}
          trackTheme={sprintSettings?.trackTheme}
          timeOfDay={sprintSettings?.timeOfDay}
          cloudCover={sprintSettings?.cloudCover}
          precipitation={sprintSettings?.precipitation}
          targetLaps={targetLaps}
          timeTrialLimitSeconds={isTimeTrial ? timeLimitSeconds : undefined}
          hideSectorBadge={isLobby}
          isLobbyPreview={isLobby}
          language={language}
          performanceProfile={performanceProfile}
          onTelemetryUpdate={isLobby ? undefined : setLiveTelemetry}
          className="flex-1 w-full h-full min-h-0"
        />

        {/* Live Broadcast Leaderboard Ticker (Bottom-Left) */}
        {!isLobby && (
          <div className="absolute bottom-3 left-3 z-20 w-[356px] flex flex-col gap-2 pointer-events-none">
            {isTeamBattle && liveTeamStandings.length > 0 && (
              <div className="bg-slate-950/92 border border-slate-700/90 rounded-2xl p-2.5 shadow-2xl">
                <div className="flex items-center justify-between pb-1.5 border-b border-slate-800 mb-2 text-[11px] font-black">
                  <span className="text-cyan-300 flex items-center gap-1.5">
                    <Users size={13} />
                    <span>{t('TEAM STANDINGS', 'チーム順位')}</span>
                  </span>
                  <span className="text-slate-400 font-mono text-[10px]">
                    {isTimeTrial ? t('AVG DIST', '平均距離') : t('TEAM AVG', '平均進捗')}
                  </span>
                </div>
                <div
                  className={`grid gap-1.5 ${
                    liveTeamStandings.length === 2 || liveTeamStandings.length === 4
                      ? 'grid-cols-2'
                      : 'grid-cols-1'
                  }`}
                >
                  {liveTeamStandings.map((team, idx) => {
                    const hex = `#${team.colorHex.toString(16).padStart(6, '0')}`;
                    const barWidth = isTimeTrial
                      ? Math.min(
                          100,
                          Math.max(
                            8,
                            liveTeamStandings[0]?.avgDistanceMeters > 0
                              ? Math.round((team.avgDistanceMeters / liveTeamStandings[0].avgDistanceMeters) * 100)
                              : 0
                          )
                        )
                      : team.avgRacePct;
                    return (
                      <div
                        key={team.teamId}
                        className={`relative overflow-hidden rounded-xl px-2.5 py-1.5 border ${
                          idx === 0
                            ? 'border-amber-400/80 bg-slate-900/95'
                            : 'border-slate-700/80 bg-slate-900/80'
                        }`}
                      >
                        <div
                          className="absolute inset-y-0 left-0 opacity-25 transition-all duration-300"
                          style={{ width: `${barWidth}%`, backgroundColor: hex }}
                        />
                        <div className="relative z-10 flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-white/70"
                              style={{ backgroundColor: hex }}
                            />
                            <span className="text-xs leading-none shrink-0">{team.preset.emoji}</span>
                            <span className="text-xs font-black text-white truncate">
                              {language === 'ja' ? team.preset.jaName : team.preset.name.replace(/\s*Team$/i, '')}
                            </span>
                          </div>
                          <span className="font-mono text-xs font-black text-amber-300 tabular-nums shrink-0">
                            {isTimeTrial
                              ? `${Math.round(team.avgDistanceMeters)}m`
                              : `${team.avgRacePct}%`}
                          </span>
                        </div>
                        <div className="relative z-10 flex items-center justify-between text-[10px] font-bold text-slate-300 mt-0.5 tabular-nums">
                          <span>
                            {idx === 0 ? '👑 #1' : `#${idx + 1}`}
                          </span>
                          <span>
                            {isTimeTrial
                              ? `${team.avgCorrect}Q · ${team.memberCount}${t('', '人')}`
                              : `${team.finishedCount}/${team.memberCount} ${t('FIN', 'ゴール')}`}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="bg-slate-950/92 border border-slate-700/90 rounded-2xl p-3 shadow-2xl">
              <div className="flex items-center justify-between pb-1.5 border-b border-slate-800 mb-2 text-xs font-black">
                <span className="text-amber-400 flex items-center gap-1.5">
                  <Trophy size={13} />
                  <span>{t('LIVE STANDINGS', 'リアルタイム順位')}</span>
                </span>
                <span className="text-slate-300 text-xs font-mono">{playerList.length} {t('Racers', '台')}</span>
              </div>

              <div className="space-y-1 max-h-[372px] overflow-hidden">
                {sortedStandings.slice(0, isTeamBattle ? 7 : 10).map((item, rank) => {
                  const racePct = item.player.isFinished
                    ? 100
                    : Math.min(100, Math.max(0, Math.floor((item.progress / Math.max(1, targetLaps)) * 100)));
                  const teamPreset = item.player.teamId ? TEAM_PRESETS[item.player.teamId] : null;
                  const rowStyle =
                    rank === 0
                      ? 'bg-amber-500/20 border border-amber-400/80 text-amber-200 font-black'
                      : rank === 1
                      ? 'bg-slate-300/20 border border-slate-300/75 text-slate-100 font-black'
                      : rank === 2
                      ? 'bg-orange-500/20 border border-amber-600/80 text-orange-200 font-black'
                      : 'bg-slate-900/75 border border-slate-800/80 text-slate-100';
                  const rankBadgeColor =
                    rank === 0
                      ? 'text-amber-300 font-black'
                      : rank === 1
                      ? 'text-slate-100 font-black'
                      : rank === 2
                      ? 'text-orange-300 font-black'
                      : 'text-slate-400';

                  return (
                    <div
                      key={item.player.id}
                      className={`relative overflow-hidden flex items-center justify-between px-2.5 py-1 rounded-lg text-[13px] font-bold ${rowStyle}`}
                    >
                      {!isTimeTrial && racePct > 0 && (
                        <div
                          className={`absolute inset-y-0 left-0 pointer-events-none transition-all duration-300 ${
                            item.player.isFinished ? 'bg-emerald-500/20' : 'bg-cyan-400/12'
                          }`}
                          style={{ width: `${racePct}%` }}
                        />
                      )}
                      <div className="relative z-10 flex items-center gap-2 truncate min-w-0">
                        <span className={`font-mono text-[11px] w-6 shrink-0 ${rankBadgeColor}`}>P{rank + 1}</span>
                        {teamPreset ? (
                          <span className="text-xs leading-none shrink-0" title={language === 'ja' ? teamPreset.jaName : teamPreset.name}>
                            {teamPreset.emoji}
                          </span>
                        ) : (
                          <div
                            className="w-3 h-3 rounded-full shrink-0 ring-1 ring-white/55 shadow-xs"
                            style={{ backgroundColor: `#${item.colorHex.toString(16).padStart(6, '0')}` }}
                          />
                        )}
                        <span className="truncate">#{item.number} {item.player.nickname}</span>
                      </div>
                      <div className="relative z-10 flex items-center gap-2 shrink-0 font-mono text-xs tabular-nums">
                        {item.player.isFinished ? (
                          <span className="text-emerald-300 font-black flex items-center gap-0.5">
                            <CheckCircle2 size={12} />
                            <span>FIN</span>
                          </span>
                        ) : (
                          <>
                            <span className="text-cyan-300">{item.speedKmh}km/h</span>
                            <span className="text-slate-200 min-w-[34px] text-right">
                              {isTimeTrial
                                ? `${item.player.correctCount || 0}Q`
                                : targetLaps === 1
                                ? `${racePct}%`
                                : `L${item.lap}/${targetLaps}·${racePct}%`}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Live Race Announcer Cue Card (Bottom-Right, above Director Badge — 5s locked event feed, Japanese default + furigana) */}
        {!isLobby && raceActive && announcerFeed.length > 0 && (
          <div className="absolute bottom-14 right-3 z-20 w-[376px] max-w-[calc(100%-25rem)] pointer-events-none">
            <div className="bg-slate-950/92 border border-amber-400/50 rounded-2xl p-2.5 shadow-2xl">
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-800 mb-1.5 text-[11px] font-black">
                <span className="text-amber-300 flex items-center gap-1.5 min-w-0 truncate">
                  <Mic size={13} className="text-rose-400 shrink-0" />
                  <span className="truncate">
                    {broadcastLang === 'ja' ? (
                      <>
                        <ruby>実況<rt>じっきょう</rt></ruby>メモ · ANNOUNCER
                      </>
                    ) : (
                      'LIVE ANNOUNCER'
                    )}
                  </span>
                </span>
                <div className="flex items-center gap-1.5 shrink-0 pointer-events-auto">
                  <div
                    role="group"
                    aria-label="Broadcast feed language"
                    className="inline-flex items-center rounded-md bg-slate-900 border border-slate-700 p-0.5 text-[10px] font-black"
                  >
                    <button
                      type="button"
                      onClick={() => setBroadcastLang('ja')}
                      className={`px-1.5 py-0.5 rounded transition-colors cursor-pointer ${
                        broadcastLang === 'ja'
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      日
                    </button>
                    <button
                      type="button"
                      onClick={() => setBroadcastLang('en')}
                      className={`px-1.5 py-0.5 rounded transition-colors cursor-pointer ${
                        broadcastLang === 'en'
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      EN
                    </button>
                  </div>
                  <span className="text-[10px] font-mono text-rose-300 uppercase tracking-wider">
                    ON AIR
                  </span>
                </div>
              </div>
              <div className="space-y-1.5">
                {announcerFeed.map((cue, idx) => (
                  <div
                    key={cue.key}
                    className={`flex items-start gap-2 px-2.5 py-1.5 rounded-xl border text-[13px] leading-relaxed font-black transition-opacity duration-300 ${cue.accent} ${
                      idx === 0
                        ? 'ring-1 ring-amber-300/60 opacity-100'
                        : idx === 1
                        ? 'opacity-85'
                        : 'opacity-70'
                    }`}
                  >
                    <span className="font-mono text-[11px] px-1.5 py-0.5 rounded-md bg-slate-950/75 text-white shrink-0 mt-0.5">
                      {cue.badge}
                    </span>
                    <span className="text-white drop-shadow-xs">
                      {renderBroadcastText(broadcastLang === 'ja' ? cue.ja : cue.en)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Full-Width Bottom Scrolling Broadcast Ticker (Seat Numbers Only — Japanese Default + Furigana, Zero Overlap) */}
      {!isLobby && raceActive && tickerText && (
        <div
          aria-label="Live race broadcast ticker"
          className="h-9 shrink-0 w-full bg-slate-950 border-t border-slate-800/90 flex items-center overflow-hidden z-30 select-none"
        >
          <div className="h-full px-3 bg-rose-600 text-white text-[11px] font-black tracking-wider uppercase flex items-center gap-1.5 shrink-0 shadow-md z-10">
            <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
            <span>
              {broadcastLang === 'ja' ? (
                <>
                  レース<ruby>速報<rt>そくほう</rt></ruby>
                </>
              ) : (
                'RACE FEED'
              )}
            </span>
          </div>
          <div className="flex-1 overflow-hidden relative h-full flex items-center">
            <div
              className="gp3d-ticker-track items-center text-xs font-black text-slate-100 tracking-wide whitespace-nowrap"
              style={{ ['--gp3d-ticker-duration' as string]: `${tickerDurationSec}s` }}
            >
              <span className="px-6">{renderBroadcastText(tickerText)}</span>
              <span className="px-6" aria-hidden="true">{renderBroadcastText(tickerText)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

