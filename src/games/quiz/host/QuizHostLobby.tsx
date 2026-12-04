import React, { useEffect, useState, useRef, useMemo, useCallback } from 'react';
import { QuizPlayer, GameMode, TeamAssignmentMode, TeamId, TEAM_PRESETS, RAINBOW_TEAM_ORDER, QuizScope, GamePlayType, QuizSubject, SprintSettings } from '../types';
import { MathGrade, MathDomain, MATH_GRADES, MATH_DOMAINS } from '../mathTypes';
import { SCHOOL_CONFIGS, SchoolId, getClassSize, buildCompactRoomJoinUrl } from '@/types/roster';
import {
  fetchClassBoundNumbers,
  subscribeUnlockRequests,
  approveSeatUnlock,
  dismissSeatUnlock,
  setOpenSeatingWindow,
  subscribeOpenSeating,
  SeatUnlockRequest,
} from '@/services/studentProfile';
import { Users, Play, X, QrCode, School, RefreshCw, Settings, Bot, Lock, Unlock, Smartphone, CheckCircle2, Volume2, VolumeX, Megaphone } from 'lucide-react';
import { BgmControlPill } from '@/components/common';
import { useLanguage } from '@/context/LanguageContext';
import QRCode from 'qrcode';
import { resolveRacerNumber } from '@/games/suzuka_grand_prix/kartPresets';
import { getTrackTheme, TIME_OF_DAY_LIST, PRECIPITATION_LIST } from '@/games/suzuka_grand_prix/trackThemes';
import { BotDifficulty } from '../hooks/useQuizBotSimulator';
import { AvatarDisplay } from '@/components/common/AvatarDisplay';
import { ClassVaultState, subscribeClassVault, getNextTierTarget } from '@/services/classVault';
import { computeAudioCheckProgress } from '../core/quizEngine';

interface QuizHostLobbyProps {
  roomCode: string;
  grade: string;
  unit: string;
  subject?: QuizSubject;
  mathGrade?: MathGrade;
  mathDomain?: MathDomain;
  schoolId?: SchoolId;
  classId?: string;
  gameMode?: GameMode;
  gamePlayType?: GamePlayType;
  sprintSettings?: SprintSettings;
  teamAssignment?: TeamAssignmentMode;
  teamCount?: number;
  activeTeams?: TeamId[];
  vocabularyScope?: QuizScope;
  selectedUnits?: string[];
  totalQuestions?: number;
  hasAudioPrompt?: boolean;
  soundPingAt?: number;
  onPingClassSound?: () => Promise<void> | void;
  players: Record<string, QuizPlayer>;
  botCount?: number;
  onAddBots?: (count: number, difficulty?: BotDifficulty | 'mixed') => void;
  onClearBots?: () => void;
  onStart: () => void;
  onEditSettings?: () => void;
  onKickPlayer: (playerId: string) => void;
  onChangePlayerTeam?: (playerId: string, newTeamId: TeamId) => void;
  eyesUp?: boolean;
  onToggleEyesUp?: () => void;
  isStudentHost?: boolean;
  isPreview?: boolean;
  bgmTrackTitle?: string | null;
  isBgmMuted?: boolean;
  onToggleBgmMute?: () => void;
  onNextBgmTrack?: () => void;
  bgmVolume?: number;
  onChangeBgmVolume?: (volume: number) => void;
  onCancel: () => void;
}

export const QuizHostLobby: React.FC<QuizHostLobbyProps> = ({
  roomCode,
  grade,
  unit,
  subject,
  mathGrade,
  mathDomain,
  schoolId,
  classId,
  isStudentHost = false,
  isPreview = false,
  gameMode = 'INDIVIDUAL',
  gamePlayType,
  sprintSettings,
  teamAssignment = 'AUTO_BALANCE',
  teamCount = 2,
  activeTeams: propsActiveTeams,
  vocabularyScope,
  selectedUnits,
  totalQuestions,
  hasAudioPrompt = false,
  soundPingAt,
  onPingClassSound,
  players,
  botCount = 0,
  onAddBots,
  onClearBots,
  onStart,
  onEditSettings,
  onKickPlayer,
  onChangePlayerTeam,
  eyesUp,
  onToggleEyesUp,
  bgmTrackTitle,
  isBgmMuted = false,
  onToggleBgmMute,
  onNextBgmTrack,
  bgmVolume,
  onChangeBgmVolume,
  onCancel
}) => {
  const { t, language } = useLanguage();
  const playerList = Object.values(players);
  const audioProgress = useMemo(() => computeAudioCheckProgress(players), [players]);
  const [soundPingCooldown, setSoundPingCooldown] = useState(false);
  const soundPingTimerRef = useRef<number | null>(null);
  const lastSoundPingAtRef = useRef<number>(soundPingAt || 0);

  useEffect(() => {
    return () => {
      if (soundPingTimerRef.current !== null) {
        window.clearTimeout(soundPingTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (soundPingAt && soundPingAt > lastSoundPingAtRef.current) {
      lastSoundPingAtRef.current = soundPingAt;
      setSoundPingCooldown(true);
      if (soundPingTimerRef.current !== null) {
        window.clearTimeout(soundPingTimerRef.current);
      }
      soundPingTimerRef.current = window.setTimeout(() => {
        setSoundPingCooldown(false);
        soundPingTimerRef.current = null;
      }, 3000);
    }
  }, [soundPingAt]);

  const handlePingClassSound = () => {
    if (!onPingClassSound || soundPingCooldown) return;
    onPingClassSound();
    setSoundPingCooldown(true);
    if (soundPingTimerRef.current !== null) {
      window.clearTimeout(soundPingTimerRef.current);
    }
    soundPingTimerRef.current = window.setTimeout(() => {
      setSoundPingCooldown(false);
      soundPingTimerRef.current = null;
    }, 3000);
  };
  const schoolConfig = schoolId ? SCHOOL_CONFIGS[schoolId] : null;
  const isLiveClassRoom = Boolean(!isPreview && !isStudentHost && schoolId && classId && classId !== 'TEST');

  // Dynamically resolve registered class roster so we know both capacity AND which exact seat numbers are missing!
  const [classRoster, setClassRoster] = useState<Record<number, { nickname: string; avatar: string }>>({});
  const [absentSeats, setAbsentSeats] = useState<Set<number>>(() => new Set());

  useEffect(() => {
    setAbsentSeats(new Set());
    if (isLiveClassRoom && schoolId && classId) {
      fetchClassBoundNumbers(schoolId, classId).then((claims) => {
        if (claims) {
          setClassRoster(claims);
        }
      }).catch(() => {});
    } else {
      setClassRoster({});
    }
  }, [isLiveClassRoom, schoolId, classId]);

  const toggleSeatAbsent = useCallback((seatNum: number) => {
    setAbsentSeats((prev) => {
      const next = new Set(prev);
      if (next.has(seatNum)) next.delete(seatNum);
      else next.add(seatNum);
      return next;
    });
  }, []);

  // Subscribe to student 1-tap seat unlock requests
  const [unlockRequests, setUnlockRequests] = useState<SeatUnlockRequest[]>([]);
  useEffect(() => {
    if (!isLiveClassRoom || !schoolId || !classId) return;
    return subscribeUnlockRequests(schoolId, classId, setUnlockRequests);
  }, [isLiveClassRoom, schoolId, classId]);

  // Auto-enable Open Seating while a teacher class lobby is open (10m safety window; 1-tap Lock toggle in header)
  const [openSeatingUntil, setOpenSeatingUntil] = useState<number>(0);
  const [openSeatingSecLeft, setOpenSeatingSecLeft] = useState<number>(0);
  const autoOpenedRoomRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isLiveClassRoom || !schoolId || !classId) return;
    return subscribeOpenSeating(schoolId, classId, setOpenSeatingUntil);
  }, [isLiveClassRoom, schoolId, classId]);

  useEffect(() => {
    if (!isLiveClassRoom || !schoolId || !classId || !roomCode) return;
    const key = `${schoolId}:${classId}:${roomCode}`;
    if (autoOpenedRoomRef.current === key) return;
    autoOpenedRoomRef.current = key;
    setOpenSeatingWindow(schoolId, classId, 10 * 60_000).catch(() => {});
  }, [isLiveClassRoom, schoolId, classId, roomCode]);

  useEffect(() => {
    if (!openSeatingUntil || openSeatingUntil <= Date.now()) {
      setOpenSeatingSecLeft(0);
      return;
    }
    const tick = () => {
      const left = Math.max(0, Math.ceil((openSeatingUntil - Date.now()) / 1000));
      setOpenSeatingSecLeft(left);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [openSeatingUntil]);

  const closeOpenSeatingIfClass = useCallback(() => {
    if (isLiveClassRoom && schoolId && classId) {
      setOpenSeatingWindow(schoolId, classId, 0).catch(() => {});
    }
  }, [isLiveClassRoom, schoolId, classId]);

  const handleStartGame = useCallback(() => {
    closeOpenSeatingIfClass();
    onStart();
  }, [closeOpenSeatingIfClass, onStart]);

  const handleCancelLobby = useCallback(() => {
    closeOpenSeatingIfClass();
    onCancel();
  }, [closeOpenSeatingIfClass, onCancel]);

  // Subscribe to shared Class Energy Vault
  const [classVault, setClassVault] = useState<ClassVaultState | null>(null);
  useEffect(() => {
    if (isPreview || !schoolId || !classId) return;
    const unsub = subscribeClassVault(schoolId, classId, (vault) => {
      setClassVault(vault);
    });
    return () => unsub();
  }, [isPreview, schoolId, classId]);

  const vaultTierInfo = classVault ? getNextTierTarget(classVault.totalEnergy) : null;

  const registeredSeatNumbers = useMemo(() => {
    return Object.keys(classRoster)
      .map((k) => parseInt(k, 10))
      .filter((n) => !isNaN(n) && n > 0)
      .sort((a, b) => a - b);
  }, [classRoster]);

  const configuredSize = getClassSize(schoolId, classId);
  const allExpectedSeatNumbers = useMemo(() => {
    if (!isLiveClassRoom) return [] as number[];
    // Prefer registered seats if the class roster has been populated; otherwise 1..configuredSize
    if (registeredSeatNumbers.length >= Math.max(5, Math.floor(configuredSize * 0.6))) {
      return registeredSeatNumbers;
    }
    const maxSeat = Math.max(configuredSize, registeredSeatNumbers[registeredSeatNumbers.length - 1] || 0);
    return Array.from({ length: maxSeat }, (_, i) => i + 1);
  }, [isLiveClassRoom, registeredSeatNumbers, configuredSize]);

  const connectedSeatNumbers = useMemo(() => {
    const set = new Set<number>();
    for (const p of playerList) {
      if (p.id.startsWith('bot_')) continue;
      const num = typeof p.attendanceNumber === 'number' ? p.attendanceNumber : resolveRacerNumber(p);
      if (num > 0) set.add(num);
    }
    return set;
  }, [playerList]);

  const realHumanCount = useMemo(
    () => playerList.filter((p) => !p.id.startsWith('bot_') && p.attendanceNumber !== 0).length,
    [playerList]
  );

  const missingPresentSeats = useMemo(
    () => allExpectedSeatNumbers.filter((n) => !connectedSeatNumbers.has(n) && !absentSeats.has(n)),
    [allExpectedSeatNumbers, connectedSeatNumbers, absentSeats]
  );

  const markedAbsentList = useMemo(
    () => Array.from(absentSeats).filter((n) => !connectedSeatNumbers.has(n)).sort((a, b) => a - b),
    [absentSeats, connectedSeatNumbers]
  );

  const baseCapacity = registeredSeatNumbers.length > 0 ? registeredSeatNumbers.length : configuredSize;
  const expectedCapacity = Math.max(0, baseCapacity - markedAbsentList.length);

  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [isQrZoomOpen, setIsQrZoomOpen] = useState<boolean>(false);

  // Generate ultra-compact QR Alphanumeric Mode v2 (25×25) @ Medium (15%) ECC with full 4-module quiet zone
  useEffect(() => {
    const directJoinUrl = buildCompactRoomJoinUrl(
      window.location.origin,
      roomCode,
      schoolId,
      classId,
      isStudentHost
    );
    QRCode.toDataURL(directJoinUrl, {
      width: 640,
      margin: 4,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff'
      }
    })
      .then(url => setQrDataUrl(url))
      .catch(() => {});
  }, [roomCode, classId, schoolId, isStudentHost]);

  // Preload & pre-warm 3D circuit assets dynamically ONLY when hosting Suzuka Grand Prix
  useEffect(() => {
    if (gamePlayType === 'GRAND_PRIX_3D' && !isPreview) {
      import('@/games/suzuka_grand_prix/engine/Suzuka3DEngine')
        .then((m) => m.prewarmSuzukaAssets(sprintSettings?.trackTheme))
        .catch(() => {});
      import('@/games/suzuka_grand_prix/engine/MicroKartBuilder.js')
        .then((m) => m.prewarmMicroKartAssets())
        .catch(() => {});
    }
  }, [gamePlayType, sprintSettings?.trackTheme, isPreview]);

  // Keyboard shortcut: Press Space or Enter to start game (ignore inputs/buttons/repeats)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'BUTTON' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        handleStartGame();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleStartGame]);

  const isTwoTeamUndokai = gamePlayType === 'TUG_OF_WAR' || gamePlayType === 'TAMAIRE' || gamePlayType === 'VOLLEYBALL';
  const activeTeams: TeamId[] = isTwoTeamUndokai
    ? ['team_red', 'team_white']
    : (propsActiveTeams || (teamCount === 2 ? ['team_red', 'team_white'] : RAINBOW_TEAM_ORDER.slice(0, teamCount || 2)));
  const teams: TeamId[] = activeTeams;

  const cycleTeam = (currentTeamId?: TeamId): TeamId => {
    const list: TeamId[] = activeTeams.length > 0 ? activeTeams : (isTwoTeamUndokai ? ['team_red', 'team_white'] : RAINBOW_TEAM_ORDER.slice(0, 2));
    const idx = currentTeamId ? list.indexOf(currentTeamId) : -1;
    return list[(idx + 1) % list.length];
  };

  return (
    <div className="flex flex-col w-full h-full min-h-0 max-w-full mx-auto px-1.5 sm:px-2.5 py-1 sm:py-1.5 text-slate-900 dark:text-white select-none overflow-hidden">
      {/* Top Header Bar with prominent START GAME + Settings + Cancel */}
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200/70 dark:border-slate-800/80 shrink-0 flex-nowrap">
        <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-x-auto no-scrollbar flex-nowrap">
          {isStudentHost ? (
            <span className="text-xs font-black px-3 py-1 rounded-full bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 flex items-center gap-1.5 border border-teal-200 dark:border-teal-800 shrink-0 whitespace-nowrap">
              <span>👑</span>
              <span>{t('Table Leader Game', '班のリーダー対戦')}</span>
            </span>
          ) : schoolConfig && classId ? (
            <span className="text-xs font-black px-3 py-1 rounded-full bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5 border border-indigo-200 dark:border-indigo-800 shrink-0 whitespace-nowrap">
              <School size={13} />
              <span>{language === 'ja' ? schoolConfig.shortKanji : schoolConfig.name.split(' ')[0]}</span>
              <span>{classId}</span>
            </span>
          ) : null}
          {subject === 'MATH' ? (() => {
            const gMeta = MATH_GRADES[mathGrade || 'G1'];
            const dMeta = MATH_DOMAINS[mathDomain || 'ALL'];
            return (
              <span className="text-xs font-black px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700 flex items-center gap-1.5 shadow-2xs shrink-0 whitespace-nowrap">
                <span>📐</span>
                <span>{language === 'ja' ? `${gMeta?.badge || '小1'} 算数` : `${gMeta?.labelEn || 'Grade 1'} Math`}</span>
                <span>•</span>
                <span>{language === 'ja' ? (dMeta?.nameJa || '全領域') : (dMeta?.nameEn || 'All Domains')}</span>
              </span>
            );
          })() : (
            <span className="text-xs font-black px-3 py-1 rounded-full bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 shrink-0 whitespace-nowrap">
              {grade} {vocabularyScope !== 'CUSTOM_UNITS' && unit !== 'ALL' ? `• ${unit}` : ''}
            </span>
          )}
          {vocabularyScope && vocabularyScope !== 'CURRENT' && (
            <span className="text-xs font-black px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-800 shrink-0 whitespace-nowrap">
              {vocabularyScope === 'CUSTOM_UNITS' ? `📦 ${selectedUnits?.length || 0} ${language === 'ja' ? '単元バンドル' : 'Units'}` :
               vocabularyScope === 'PRIOR_REVIEW' ? '⏪ ' + (language === 'ja' ? '過去学年復習' : 'Prior Review') :
               vocabularyScope === 'ALL_ELEMENTARY' ? '🌟 ' + (language === 'ja' ? '小3〜小6 全単語' : 'All Elementary') :
               '📖 ' + (language === 'ja' ? '学年全単元' : 'All Units')}
            </span>
          )}
          <span className={`text-xs font-black px-3 py-1 rounded-full border shrink-0 whitespace-nowrap ${
            gameMode === 'TEAM' 
              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800' 
              : 'bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border-purple-300 dark:border-purple-800'
          }`}>
            {gameMode === 'TEAM' 
              ? (language === 'ja'
                  ? `👥 チーム対抗 (${teamAssignment === 'STUDENT_CHOICE' ? 'じぶんえらび' : '自動配分'})`
                  : `👥 Team Battle (${teamAssignment === 'STUDENT_CHOICE' ? 'Choice' : 'Auto'})`) 
              : t('👤 Individual Mode', '👤 個人戦')}
          </span>
          {gamePlayType === 'GRAND_PRIX_3D' && (() => {
            const trackTheme = getTrackTheme(sprintSettings?.trackTheme);
            const todItem = TIME_OF_DAY_LIST.find((x) => x.id === (sprintSettings?.timeOfDay || 'LE_MANS_CYCLE'));
            const precipItem = PRECIPITATION_LIST.find((x) => x.id === (sprintSettings?.precipitation || trackTheme.defaultPrecipitation));
            return (
              <span className="text-xs font-black px-3 py-1 rounded-full bg-slate-900 dark:bg-slate-800 text-amber-300 border border-amber-400/40 shrink-0 whitespace-nowrap flex items-center gap-1.5">
                <span>{trackTheme.emoji}</span>
                <span>{language === 'ja' ? trackTheme.shortJa : trackTheme.shortEn}</span>
                {todItem && (
                  <>
                    <span className="opacity-50">·</span>
                    <span>{todItem.emoji}</span>
                    <span>{language === 'ja' ? todItem.shortJa : todItem.shortEn}</span>
                  </>
                )}
                {precipItem && precipItem.id !== 'NONE' && (
                  <>
                    <span className="opacity-50">·</span>
                    <span>{precipItem.emoji}</span>
                  </>
                )}
                {sprintSettings?.trackThemeSelection === 'RANDOM' && (
                  <span className="text-[10px] opacity-80">🎲</span>
                )}
              </span>
            );
          })()}
          {gamePlayType === 'ANTICIPATION' && (
            <span className="text-xs font-black px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 shrink-0 whitespace-nowrap flex items-center gap-1">
              <span>✏️</span>
              <span>{t('Anticipation Sketch', 'お絵かき推測ボード')}</span>
            </span>
          )}
        </div>

        {/* Top-Right Action Cluster: START GAME + Settings + Cancel */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-nowrap">
          {onEditSettings && (
            <button
              onClick={onEditSettings}
              className="px-3 sm:px-3.5 py-2 rounded-2xl font-bold text-xs text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900 border border-indigo-200 dark:border-indigo-800 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer shadow-xs whitespace-nowrap"
              title={t('Edit settings without disbanding room', '生徒を退室させずに設定を変更する')}
            >
              <Settings size={15} />
              <span>{t('Settings', '設定変更')}</span>
            </button>
          )}

          <button
            onClick={handleStartGame}
            className="px-5 sm:px-7 py-2 sm:py-2.5 rounded-2xl font-black text-sm sm:text-base text-white bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 shadow-xl shadow-emerald-500/25 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Play size={18} fill="white" />
            <span>{t('START GAME', 'ゲーム開始')}</span>
            <span className="text-xs opacity-80 font-mono hidden sm:inline">[Enter]</span>
          </button>

          <button
            onClick={handleCancelLobby}
            className="text-xs font-bold text-rose-500 hover:text-rose-600 dark:text-rose-400 px-3 py-2 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer whitespace-nowrap"
          >
            {t('✕ Cancel Room', '✕ 解散')}
          </button>
        </div>
      </div>

      {/* Main Classroom Layout: Left Opaque PIN+QR Card + Right Translucent Roster Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 sm:gap-3.5 mt-1.5 mb-0.5 flex-1 min-h-0 items-stretch overflow-hidden">
        {/* Left Column: Solid High-Contrast PIN Banner + 1:1 Fast-Path + QR Code Centerpiece (5 cols) */}
        <div className="lg:col-span-5 flex flex-col items-center justify-between p-3 sm:p-3.5 bg-white dark:bg-slate-900 border-4 border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl min-h-0 overflow-hidden gap-1.5">
          {/* Top-Pinned Prominent Room PIN Banner (Always visible to back-row students!) */}
          <div className="w-full p-2 sm:p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/90 border-2 border-indigo-200 dark:border-indigo-800/80 flex items-center justify-between shrink-0 shadow-xs">
            <div className="text-left min-w-0">
              <span className="text-[11px] sm:text-xs font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-widest block leading-none mb-1">
                {t('ROOM PIN CODE', 'ルームPIN番号')}
              </span>
              <span className="text-[11px] sm:text-xs font-bold text-slate-600 dark:text-slate-300 block truncate">
                {t('Backup PIN (if needed)', '必要なときの4けた番号')}
              </span>
            </div>

            <div className="px-3.5 sm:px-5 py-1 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-mono text-3xl sm:text-4xl lg:text-5xl font-black tracking-widest shadow-sm select-all shrink-0">
              {roomCode}
            </div>
          </div>

          {/* 1:1 iPad Fast-Path Callout (Stops already-linked students from lining up to scan QR!) */}
          {!isStudentHost && (
            <div className="w-full px-3 py-1.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border-2 border-emerald-400 dark:border-emerald-700 flex items-center gap-2 shrink-0 text-left">
              <div className="w-7 h-7 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-2xs">
                <Smartphone size={16} />
              </div>
              <div className="min-w-0 flex-1 leading-tight">
                <div className="text-xs sm:text-[13px] font-black text-emerald-950 dark:text-emerald-100 truncate">
                  {t('Signed in? Open app & tap JOIN!', 'ログイン済み？ アプリを開いて参加！')}
                </div>
                <div className="text-[10px] sm:text-[11px] font-bold text-emerald-700 dark:text-emerald-300 truncate">
                  {t('No QR scan or PIN needed!', 'QRスキャン・PIN入力は不要だよ！')}
                </div>
              </div>
            </div>
          )}

          {/* High-Resolution QR Canvas (Fluidly scales to available card width & height across iPad / Dynabook / Surface / TV) */}
          <div className="flex-1 min-h-0 w-full flex items-center justify-center my-0.5 overflow-hidden">
            <button
              type="button"
              onClick={() => qrDataUrl && setIsQrZoomOpen(true)}
              className="h-full max-h-full max-w-full aspect-square p-2 sm:p-2.5 bg-white rounded-3xl shadow-inner border-4 border-slate-900 flex items-center justify-center cursor-pointer hover:scale-[1.01] transition-transform"
              title={t('Tap to enlarge QR code', 'タップしてQRコードを大きく表示')}
            >
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`Join room ${roomCode}`}
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-slate-100 rounded-2xl text-xs text-slate-500">
                  {t('Generating QR...', 'QRコード生成中...')}
                </div>
              )}
            </button>
          </div>

          {/* Bottom Scan Instruction Strip */}
          <div className="w-full flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-1.5 shrink-0">
            <span className="text-[11px] sm:text-xs font-black text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
              <QrCode size={14} />
              <span>{t('First time / Not linked? Scan QR', 'はじめてのiPadはカメラでスキャン')}</span>
            </span>
            <button
              type="button"
              onClick={() => qrDataUrl && setIsQrZoomOpen(true)}
              className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer shrink-0"
            >
              {t('🔍 Enlarge', '🔍 拡大')}
            </button>
          </div>
        </div>

        {/* Fullscreen QR Zoom Modal for Back-Row Scanning */}
        {isQrZoomOpen && qrDataUrl && (
          <div
            className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
            onClick={() => setIsQrZoomOpen(false)}
          >
            <div
              className="bg-white rounded-3xl p-4 sm:p-6 shadow-2xl border-4 border-indigo-500 flex flex-col items-center gap-3 max-h-[92dvh]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-full flex items-center justify-between gap-4 text-slate-900">
                <span className="font-mono font-black text-2xl sm:text-3xl tracking-widest">
                  PIN: {roomCode}
                </span>
                <button
                  type="button"
                  onClick={() => setIsQrZoomOpen(false)}
                  className="px-3 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-black text-xs cursor-pointer"
                >
                  ✕ {t('Close', 'とじる')}
                </button>
              </div>
              <img
                src={qrDataUrl}
                alt={`Join room ${roomCode}`}
                className="h-[68dvh] max-h-[640px] aspect-square object-contain"
              />
            </div>
          </div>
        )}

        {/* Right Column: Translucent Student Roster & Teams Grid so live 3D track is visible behind (7 cols) */}
        <div className="lg:col-span-7 flex flex-col justify-between p-3 sm:p-3.5 bg-white/75 dark:bg-slate-900/75 backdrop-blur-xs border-4 border-white/80 dark:border-slate-700/80 rounded-3xl shadow-xl min-h-0 overflow-hidden">
          {/* Roster Header */}
          <div className="flex items-center justify-between pb-2 border-b border-slate-200/80 dark:border-slate-700/80 mb-1.5 shrink-0 flex-nowrap gap-2">
            <div className="flex items-center gap-1.5 min-w-0 flex-nowrap shrink-0">
              <Users className="text-blue-600 dark:text-blue-400 shrink-0" size={18} />
              <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-baseline gap-1 whitespace-nowrap drop-shadow-2xs shrink-0">
                <span>{isStudentHost ? t('Connected:', '参加中:') : t('Students:', '接続中:')}</span>
                <span className="text-blue-600 dark:text-blue-400 font-mono text-lg sm:text-xl">
                  {isLiveClassRoom ? realHumanCount : playerList.length}
                </span>
                {!isStudentHost && expectedCapacity > 0 && (
                  <span className="text-slate-600 dark:text-slate-300 font-mono text-xs sm:text-sm font-bold">
                    / {expectedCapacity}
                    <span className="ml-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      ({Math.min(100, Math.round(((isLiveClassRoom ? realHumanCount : playerList.length) / expectedCapacity) * 100))}%)
                    </span>
                  </span>
                )}
              </h3>
              {botCount > 0 && (
                <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-indigo-100/95 dark:bg-indigo-950/90 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 flex items-center gap-1 shrink-0 whitespace-nowrap">
                  <span>🤖</span>
                  <span>{botCount}</span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0 flex-nowrap min-w-0">
              {/* Prominent 1-Tap Open Seating Lock/Unlock Toggle (Auto-ON for live class lobbies) */}
              {isLiveClassRoom && schoolId && classId && (
                <button
                  type="button"
                  onClick={() => setOpenSeatingWindow(schoolId, classId, openSeatingSecLeft > 0 ? 0 : 10 * 60_000)}
                  className={`px-2.5 py-1.5 font-black text-[11px] rounded-xl border-2 transition-all cursor-pointer active:scale-95 whitespace-nowrap flex items-center gap-1.5 shadow-xs shrink-0 ${
                    openSeatingSecLeft > 0
                      ? 'bg-emerald-500 hover:bg-emerald-600 text-white border-emerald-600'
                      : 'bg-amber-50 dark:bg-amber-950/70 hover:bg-amber-100 dark:hover:bg-amber-900/70 text-amber-900 dark:text-amber-200 border-amber-400 dark:border-amber-700'
                  }`}
                  title={
                    openSeatingSecLeft > 0
                      ? t('Open Seating is ON (students tap their seat with no Secret Charm). Tap to lock seats.', '自由着席ON（ひみつのマークなしで席を選べます）。タップでロック。')
                      : t('Secret Charm lock is ON. Tap to unlock seats for easy lobby entry.', 'ひみつのマークがON。タップで自由着席に切り替え。')
                  }
                >
                  {openSeatingSecLeft > 0 ? <Unlock size={13} /> : <Lock size={13} />}
                  <span>
                    {openSeatingSecLeft > 0
                      ? t('Open Seating: ON', '自由着席: ON')
                      : t('Charm Lock: ON', 'マークロック: ON')}
                  </span>
                </button>
              )}

              {/* Class Energy Vault Co-Op Meter (compact on tablet widths so student count never truncates) */}
              {classVault && vaultTierInfo && (
                <div
                  className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-2xl bg-amber-50/95 dark:bg-amber-950/75 border-2 border-amber-300 dark:border-amber-800 shadow-2xs shrink-0"
                  title={t(
                    `Class Energy Vault: ${classVault.totalEnergy.toLocaleString()} pts. 10% of quiz scores are deposited here toward shared milestones!`,
                    `クラス団結エナジー: ${classVault.totalEnergy.toLocaleString()} pts。全員のクイズ得点の10%がここに貯まり、クラス合同のマスコットが解放されます！`
                  )}
                >
                  <span className="text-base animate-pulse leading-none">{vaultTierInfo.currentTier.badge}{vaultTierInfo.currentTier.mascotEmoji}</span>
                  <div className="flex flex-col min-w-[76px]">
                    <div className="flex items-center justify-between gap-1.5 text-[10px] font-black text-amber-900 dark:text-amber-200 leading-none mb-1 whitespace-nowrap">
                      <span>⚡</span>
                      <span className="font-mono">{classVault.totalEnergy.toLocaleString()}</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-amber-200 dark:bg-amber-900/60 overflow-hidden">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${vaultTierInfo.currentTier.accentGradient} transition-all duration-500`}
                        style={{ width: `${vaultTierInfo.progressPct}%` }}
                      />
                    </div>
                  </div>
                  <span className="text-[10px] font-black font-mono text-amber-800 dark:text-amber-300 px-1.5 py-0.5 rounded-md bg-amber-200/60 dark:bg-amber-900/40 shrink-0">
                    T{vaultTierInfo.currentTier.tier}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* High-Contrast Back-Row Volume Readiness Banner (shown whenever listening questions are enabled) */}
          {hasAudioPrompt && (
            <div
              className={`mb-1.5 px-3 py-2 rounded-2xl border-2 flex items-center justify-between gap-2 shadow-sm shrink-0 flex-nowrap ${
                audioProgress.allChecked
                  ? 'bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/75 dark:to-teal-950/75 border-emerald-400 dark:border-emerald-600'
                  : 'bg-gradient-to-r from-amber-100 via-yellow-50 to-orange-100 dark:from-amber-950/85 dark:via-amber-900/75 dark:to-orange-950/85 border-amber-400 dark:border-amber-600'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {/* Inline SVG: Landscape iPad Corner with Highlighted + Volume Button */}
                <svg
                  viewBox="0 0 36 36"
                  aria-hidden="true"
                  className="w-8 h-8 shrink-0 drop-shadow-xs"
                >
                  <rect x="6" y="10" width="24" height="20" rx="4" fill="#1e293b" stroke="#f59e0b" strokeWidth="2" />
                  <rect x="10" y="13" width="16" height="14" rx="2" fill="#38bdf8" fillOpacity="0.25" />
                  <rect x="20" y="5" width="9" height="6" rx="2.5" fill="#f59e0b" stroke="#ffffff" strokeWidth="1.2" />
                  <path d="M24.5 6.4v3.2M22.9 8h3.2" stroke="#0f172a" strokeWidth="1.6" strokeLinecap="round" />
                  <path d="M13 7.5l2.5-3 2.5 3M15.5 4.5v4.5" stroke="#ea580c" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <div className="text-xs sm:text-[13px] font-black text-slate-900 dark:text-white leading-snug truncate">
                  {language === 'ja' ? (
                    <>
                      <ruby>音<rt>おと</rt></ruby>の<ruby>問題<rt>もんだい</rt></ruby>あり！ iPadの<ruby>音量<rt>おんりょう</rt></ruby>ボタン（＋）を<ruby>上<rt>あ</rt></ruby>げよう！
                    </>
                  ) : (
                    'Listening Questions ON! Turn iPad Volume UP (+ button)!'
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
                {audioProgress.humanCount > 0 ? (
                  <span
                    className={`px-2.5 py-1 rounded-xl font-black text-[11px] sm:text-xs border flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      audioProgress.allChecked
                        ? 'bg-emerald-500 text-white border-emerald-600 shadow-xs'
                        : 'bg-amber-200/90 dark:bg-amber-900/90 text-amber-950 dark:text-amber-100 border-amber-400 dark:border-amber-600'
                    }`}
                  >
                    {!audioProgress.allChecked && (
                      <span className="w-2 h-2 rounded-full bg-amber-600 dark:bg-amber-300 animate-ping shrink-0" />
                    )}
                    <Volume2 size={13} className="shrink-0" />
                    <span className="font-mono">
                      {language === 'ja'
                        ? `音OK: ${audioProgress.checkedCount}/${audioProgress.humanCount}`
                        : `Ready: ${audioProgress.checkedCount}/${audioProgress.humanCount}`}
                    </span>
                  </span>
                ) : (
                  <span className="px-2.5 py-1 rounded-xl font-black text-[11px] bg-white/85 dark:bg-slate-900/80 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 flex items-center gap-1 whitespace-nowrap shrink-0">
                    <Volume2 size={13} className="text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>{t('Sound Check Ready', '音テスト待機中')}</span>
                  </span>
                )}

                <button
                  type="button"
                  onClick={handlePingClassSound}
                  disabled={soundPingCooldown || !onPingClassSound}
                  className="px-2.5 py-1 rounded-xl font-black text-[11px] sm:text-xs bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-400 text-white border border-indigo-700 shadow-xs active:scale-95 transition-all cursor-pointer disabled:cursor-default flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  title={t('Play a synchronized test voice on all student iPads', '全員のiPadでいっせいに音テストを鳴らす')}
                >
                  <Megaphone size={13} className="shrink-0" />
                  <span>{soundPingCooldown ? t('Pinged!', '送信済み！') : t('Ping All iPads', '全員で音テスト')}</span>
                </button>
              </div>
            </div>
          )}

          {/* Missing Seats Visibility Strip with 1-Tap Mark Absent */}
          {isLiveClassRoom && allExpectedSeatNumbers.length > 0 && (
            <div className="mb-1.5 px-2.5 py-1.5 rounded-2xl bg-slate-100/90 dark:bg-slate-800/85 border border-slate-200/90 dark:border-slate-700/80 shrink-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar shadow-2xs">
              {missingPresentSeats.length === 0 && realHumanCount > 0 ? (
                <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 font-black text-xs whitespace-nowrap">
                  <CheckCircle2 size={15} className="shrink-0" />
                  <span>
                    {t(
                      `All ${expectedCapacity} present students are in! Ready to start!`,
                      `出席している ${expectedCapacity}人 全員そろいました！スタートOK！`
                    )}
                  </span>
                </div>
              ) : (
                <>
                  <span className="text-[11px] font-black text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                    {t(`Waiting (${missingPresentSeats.length}):`, `あと ${missingPresentSeats.length}人:`)}
                  </span>
                  <div className="flex items-center gap-1 flex-nowrap">
                    {missingPresentSeats.map((seatNum) => {
                      const info = classRoster[seatNum];
                      return (
                        <button
                          key={seatNum}
                          type="button"
                          onClick={() => toggleSeatAbsent(seatNum)}
                          title={t(
                            `#${seatNum}${info?.nickname ? ` (${info.nickname})` : ''} — Click to mark absent today`,
                            `${seatNum}番${info?.nickname ? `（${info.nickname}）` : ''} — クリックでお休み(欠席)にする`
                          )}
                          className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/60 border border-slate-300 dark:border-slate-600 hover:border-rose-400 text-slate-800 dark:text-slate-200 font-black text-[11px] transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1"
                        >
                          <span className="font-mono text-indigo-600 dark:text-indigo-400">#{seatNum}</span>
                          {info?.nickname && info.nickname !== `${seatNum}番` && info.nickname !== `#${seatNum}` && (
                            <span className="max-w-[64px] truncate font-bold text-[10px] text-slate-600 dark:text-slate-300">
                              {info.nickname}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {markedAbsentList.length > 0 && (
                <div className="flex items-center gap-1 pl-2 ml-auto border-l border-slate-300 dark:border-slate-600 shrink-0">
                  <span className="text-[10px] font-bold text-slate-400 whitespace-nowrap">
                    {t('Absent:', '欠席:')}
                  </span>
                  {markedAbsentList.map((seatNum) => (
                    <button
                      key={`absent-${seatNum}`}
                      type="button"
                      onClick={() => toggleSeatAbsent(seatNum)}
                      title={t('Tap to restore seat from absent list', 'タップして欠席を取り消す')}
                      className="px-1.5 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-700/70 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white line-through font-mono font-bold text-[10px] cursor-pointer whitespace-nowrap shrink-0"
                    >
                      #{seatNum}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Streamlined Single-Row CPU Practice Bots Control Bar */}
          {onAddBots && (
            <div className="px-2.5 py-1.5 mb-2 rounded-2xl bg-white/85 dark:bg-slate-800/85 border border-slate-200/90 dark:border-slate-700/80 text-xs shrink-0 flex items-center justify-between gap-1.5 flex-nowrap overflow-x-auto no-scrollbar shadow-2xs">
              <div className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
                <Bot size={15} className="text-indigo-500 shrink-0" />
                <span className="font-black text-slate-800 dark:text-slate-200 text-[11px]">
                  {t('Practice Bots', '練習ボット')}
                </span>
                <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full ${
                  botCount >= 30
                    ? 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                }`}>
                  {botCount}/30
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0 flex-nowrap">
                {/* Chill */}
                <div className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-950">
                  <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 mr-0.5">🐢</span>
                  <button
                    type="button"
                    disabled={botCount >= 30}
                    onClick={() => onAddBots(1, 'chill')}
                    className="px-1.5 py-0.5 rounded font-black text-[10px] bg-emerald-50 dark:bg-emerald-900/40 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 cursor-pointer disabled:opacity-40"
                  >
                    +1
                  </button>
                  <button
                    type="button"
                    disabled={botCount >= 30}
                    onClick={() => onAddBots(6, 'chill')}
                    className="px-1.5 py-0.5 rounded font-black text-[10px] bg-emerald-50 dark:bg-emerald-900/40 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 cursor-pointer disabled:opacity-40"
                  >
                    +6
                  </button>
                </div>

                {/* Normal */}
                <div className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-950">
                  <span className="text-[10px] font-bold text-blue-700 dark:text-blue-400 mr-0.5">⚖️</span>
                  <button
                    type="button"
                    disabled={botCount >= 30}
                    onClick={() => onAddBots(1, 'normal')}
                    className="px-1.5 py-0.5 rounded font-black text-[10px] bg-blue-50 dark:bg-blue-900/40 hover:bg-blue-100 text-blue-700 dark:text-blue-300 cursor-pointer disabled:opacity-40"
                  >
                    +1
                  </button>
                  <button
                    type="button"
                    disabled={botCount >= 30}
                    onClick={() => onAddBots(6, 'normal')}
                    className="px-1.5 py-0.5 rounded font-black text-[10px] bg-blue-50 dark:bg-blue-900/40 hover:bg-blue-100 text-blue-700 dark:text-blue-300 cursor-pointer disabled:opacity-40"
                  >
                    +6
                  </button>
                </div>

                {/* Fast */}
                <div className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-950">
                  <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 mr-0.5">⚡</span>
                  <button
                    type="button"
                    disabled={botCount >= 30}
                    onClick={() => onAddBots(1, 'fast')}
                    className="px-1.5 py-0.5 rounded font-black text-[10px] bg-amber-50 dark:bg-amber-900/40 hover:bg-amber-100 text-amber-700 dark:text-amber-300 cursor-pointer disabled:opacity-40"
                  >
                    +1
                  </button>
                  <button
                    type="button"
                    disabled={botCount >= 30}
                    onClick={() => onAddBots(6, 'fast')}
                    className="px-1.5 py-0.5 rounded font-black text-[10px] bg-amber-50 dark:bg-amber-900/40 hover:bg-amber-100 text-amber-700 dark:text-amber-300 cursor-pointer disabled:opacity-40"
                  >
                    +6
                  </button>
                </div>

                <button
                  type="button"
                  disabled={botCount >= 30}
                  onClick={() => onAddBots(6, 'mixed')}
                  className="px-2 py-1 font-black text-[10px] rounded-lg bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white shadow-xs transition-all cursor-pointer active:scale-95 disabled:opacity-40 flex items-center gap-1 whitespace-nowrap"
                  title={t('Add 6 mixed bots (2 Chill, 2 Normal, 2 Fast)', 'バランス型6体追加 (おだやか2・ふつう2・てごわい2)')}
                >
                  <span>🎲</span>
                  <span>{t('+6 Mix', '+6体ミックス')}</span>
                </button>
                {botCount > 0 && onClearBots && (
                  <button
                    type="button"
                    onClick={onClearBots}
                    className="px-2 py-1 font-bold text-[10px] rounded-lg bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-800 transition-all cursor-pointer active:scale-95 whitespace-nowrap"
                  >
                    {t('Clear', '全削除')}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 1-Tap Seat Unlock Requests Queue */}
          {!isStudentHost && schoolId && classId && unlockRequests.length > 0 && (
            <div className="mb-2 px-3 py-1.5 rounded-2xl bg-amber-50/95 dark:bg-amber-950/80 border-2 border-amber-400 dark:border-amber-600 flex items-center justify-between gap-2 shrink-0 flex-wrap shadow-sm">
              <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                <span className="text-xs font-black text-amber-950 dark:text-amber-200 whitespace-nowrap">
                  🔓 {t('Unlock Requests:', 'ロック解除リクエスト:')}
                </span>
                {unlockRequests.map((req) => (
                  <div key={req.attendanceNumber} className="inline-flex items-center rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 shadow-2xs overflow-hidden">
                    <button
                      type="button"
                      onClick={() => approveSeatUnlock(schoolId, classId, req.attendanceNumber, req.requesterToken)}
                      className="px-2.5 py-1 text-xs font-black text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 transition cursor-pointer flex items-center gap-1"
                      title={t('Tap to unlock this student seat', 'タップしてロックを解除')}
                    >
                      <span>✅ #{req.attendanceNumber}</span>
                      <span className="max-w-[80px] truncate text-slate-700 dark:text-slate-200">{req.nickname}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => dismissSeatUnlock(schoolId, classId, req.attendanceNumber)}
                      className="px-1.5 py-1 text-slate-400 hover:text-rose-500 border-l border-amber-200 dark:border-amber-800 cursor-pointer"
                      aria-label={t('Dismiss', '閉じる')}
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
              {unlockRequests.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    unlockRequests.forEach((req) => {
                      approveSeatUnlock(schoolId, classId, req.attendanceNumber, req.requesterToken);
                    });
                  }}
                  className="px-3 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow-xs cursor-pointer shrink-0 whitespace-nowrap"
                >
                  {t('Unlock All', '全員解除')} ({unlockRequests.length})
                </button>
              )}
            </div>
          )}

          {/* TEAM MODE: Viewport-Locked Grid of Teams with Independent Internal Scrollbars */}
          {gameMode === 'TEAM' ? (
            <div className={`grid gap-2.5 flex-1 min-h-0 overflow-y-auto pr-1 auto-rows-fr ${
              teams.length <= 2 ? 'grid-cols-2' : teams.length <= 4 ? 'grid-cols-2 sm:grid-cols-2 md:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3'
            }`}>
              {teams.map((tId) => {
                const preset = TEAM_PRESETS[tId];
                const teamMembers = playerList.filter(p => p.teamId === tId);

                return (
                  <div 
                    key={tId}
                    className="p-2.5 rounded-2xl border-2 bg-white/80 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 flex flex-col min-h-[120px] max-h-full overflow-hidden shadow-2xs"
                  >
                    <div className="flex items-center justify-between pb-1.5 border-b border-slate-200 dark:border-slate-700 mb-1.5 shrink-0">
                      <span className="text-xs font-black flex items-center gap-1 text-slate-800 dark:text-slate-100 truncate">
                        <span>{preset.emoji}</span>
                        <span className="truncate">{language === 'ja' ? preset.jaName : preset.name}</span>
                      </span>
                      <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-300 shadow-2xs shrink-0">
                        {teamMembers.length}
                      </span>
                    </div>

                    <div className="flex-1 min-h-0 space-y-1 overflow-y-auto pr-0.5 pt-7">
                      {teamMembers.length === 0 ? (
                        <div className="h-full flex items-center justify-center text-[11px] text-slate-600 dark:text-slate-300 font-bold italic py-4">
                          {t('Waiting...', '待機中...')}
                        </div>
                      ) : (
                        teamMembers.map((p) => {
                          const isBot = p.id.startsWith('bot_');
                          return (
                            <div
                              key={p.id}
                              className={`group relative flex items-center justify-between px-2.5 py-1 rounded-xl border text-xs font-bold shadow-2xs ${
                                isBot
                                  ? 'bg-indigo-50/95 dark:bg-indigo-950/90 border-indigo-200 dark:border-indigo-800'
                                  : 'bg-white/95 dark:bg-slate-900/95 border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              {/* Floating Speech Bubble Greeting */}
                              {p.greeting && (
                                <div className="absolute -top-6 left-1/2 -translate-x-1/2 z-20 pointer-events-none whitespace-nowrap animate-bounce">
                                  <div className="relative px-2 py-0.5 rounded-full bg-amber-300 text-slate-950 font-black text-[10px] shadow-sm border border-amber-500 flex items-center gap-1">
                                    <span>{p.greeting}</span>
                                    <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-amber-300 border-r border-b border-amber-500 rotate-45" />
                                  </div>
                                </div>
                              )}
                              {(() => {
                                const num = typeof p.attendanceNumber === 'number' ? p.attendanceNumber : resolveRacerNumber(p);
                                const hasNumInNick = p.nickname?.includes('番') || p.nickname?.startsWith('#') || p.nickname?.startsWith('00');
                                return (
                                  <span className="flex items-center gap-1 truncate max-w-[145px] text-slate-900 dark:text-slate-100">
                                    {isBot && <span className="text-[10px] text-indigo-500 dark:text-indigo-400">🤖</span>}
                                    {p.avatar && !isBot && (
                                      <AvatarDisplay avatar={p.avatar} frameId={p.frame} sizeClassName="w-4 h-4 text-sm" />
                                    )}
                                    {num >= 0 && !hasNumInNick && !isBot && (
                                      <span className="px-1.5 py-0.2 rounded bg-indigo-600 text-white font-mono font-black text-[10px] shrink-0">
                                        #{num === 0 ? '00' : num}
                                      </span>
                                    )}
                                    <span className="truncate">{p.nickname}</span>
                                  </span>
                                );
                              })()}
                              <div className="flex items-center gap-1 shrink-0">
                                {hasAudioPrompt && !isBot && p.attendanceNumber !== 0 && (
                                  p.audioChecked ? (
                                    <span
                                      title={t('Sound checked!', '音テストOK')}
                                      className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-emerald-100 dark:bg-emerald-900/70 text-emerald-700 dark:text-emerald-300 shrink-0"
                                    >
                                      <Volume2 size={11} />
                                    </span>
                                  ) : (
                                    <span
                                      title={t('Has not tested sound yet', 'まだ音テストしていません')}
                                      className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-amber-100 dark:bg-amber-900/70 text-amber-700 dark:text-amber-300 shrink-0 animate-pulse"
                                    >
                                      <VolumeX size={11} />
                                    </span>
                                  )
                                )}
                                {onChangePlayerTeam && (
                                  <button
                                    onClick={() => onChangePlayerTeam(p.id, cycleTeam(p.teamId))}
                                    title={t('Change team', 'チームを変更する')}
                                    className="p-1 rounded text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                  >
                                    <RefreshCw size={11} />
                                  </button>
                                )}
                                <button
                                  onClick={() => onKickPlayer(p.id)}
                                  title={t('Kick player', '退室させる')}
                                  className="p-0.5 text-slate-400 hover:text-rose-500 rounded cursor-pointer"
                                >
                                  <X size={12} />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* INDIVIDUAL MODE: Responsive 3-to-4 Column Grid with Dedicated Internal Scrollbar */
            <div className="flex-1 min-h-0 overflow-y-auto pr-1 pt-8">
              {playerList.length === 0 ? (
                <div className="w-full h-full flex flex-col items-center justify-center py-8 text-slate-700 dark:text-slate-200 italic text-xs font-black text-center">
                  <span className="text-3xl mb-2 drop-shadow-xs">📱</span>
                  <span className="px-3 py-1 rounded-full bg-white/80 dark:bg-slate-900/80 shadow-2xs">
                    {t('Scan the QR code to see your name appear here!', 'QRコードをスキャンするとここに名前が表示されます！')}
                  </span>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2 content-start">
                  {playerList.map((p) => {
                    const isBot = p.id.startsWith('bot_');
                    return (
                      <div
                        key={p.id}
                        className={`group relative flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-xl border shadow-xs animate-in zoom-in-95 duration-100 min-w-0 ${
                          isBot 
                            ? 'bg-indigo-50/95 dark:bg-indigo-950/90 border-indigo-200 dark:border-indigo-800' 
                            : 'bg-white/95 dark:bg-slate-800/95 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {/* Floating Speech Bubble Greeting */}
                        {p.greeting && (
                          <div className="absolute -top-7 left-1/2 -translate-x-1/2 z-20 pointer-events-none whitespace-nowrap animate-bounce">
                            <div className="relative px-2 py-0.5 rounded-full bg-amber-300 text-slate-950 font-black text-[10px] shadow-md border-2 border-amber-500 flex items-center gap-1">
                              <span>{p.greeting}</span>
                              <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-amber-300 border-r-2 border-b-2 border-amber-500 rotate-45" />
                            </div>
                          </div>
                        )}
                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${isBot ? 'bg-indigo-500' : 'bg-emerald-500 animate-ping'}`} />
                          {isBot && <span className="text-xs shrink-0">🤖</span>}
                          {p.avatar && !isBot && (
                            <AvatarDisplay avatar={p.avatar} frameId={p.frame} sizeClassName="w-5 h-5 text-base shrink-0" />
                          )}
                          {(() => {
                            const num = typeof p.attendanceNumber === 'number' ? p.attendanceNumber : resolveRacerNumber(p);
                            const hasNumInNick = p.nickname?.includes('番') || p.nickname?.startsWith('#') || p.nickname?.startsWith('00');
                            return (
                              <div className="flex items-center gap-1 min-w-0 flex-1">
                                {num >= 0 && !hasNumInNick && !isBot && (
                                  <span className="px-1.5 py-0.2 rounded bg-indigo-600 text-white font-mono font-black text-[10px] shrink-0 shadow-2xs">
                                    #{num === 0 ? '00' : num}
                                  </span>
                                )}
                                <span className="text-xs font-black text-slate-900 dark:text-slate-100 truncate">{p.nickname}</span>
                              </div>
                            );
                          })()}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {hasAudioPrompt && !isBot && p.attendanceNumber !== 0 && (
                            p.audioChecked ? (
                              <span
                                title={t('Sound checked!', '音テストOK')}
                                className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-emerald-100 dark:bg-emerald-900/70 text-emerald-700 dark:text-emerald-300 shrink-0"
                              >
                                <Volume2 size={11} />
                              </span>
                            ) : (
                              <span
                                title={t('Has not tested sound yet', 'まだ音テストしていません')}
                                className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-amber-100 dark:bg-amber-900/70 text-amber-700 dark:text-amber-300 shrink-0 animate-pulse"
                              >
                                <VolumeX size={11} />
                              </span>
                            )
                          )}
                          <button
                            onClick={() => onKickPlayer(p.id)}
                            title={t('Kick player', '退室させる')}
                            className="opacity-0 group-hover:opacity-100 transition-opacity p-0.5 text-slate-400 hover:text-rose-500 rounded cursor-pointer shrink-0"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Roster Bottom Status Bar */}
          <div className="pt-2 mt-1.5 border-t border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-2 text-[11px] text-slate-700 dark:text-slate-300 font-bold shrink-0 flex-nowrap">
            <span className="truncate min-w-0">
              {t('Teacher: Click START GAME or press [Enter] to begin', '先生用: [Enter] または [ゲーム開始] でスタート')}
            </span>
            <div className="flex items-center gap-2 shrink-0 flex-nowrap">
              {onToggleBgmMute && bgmTrackTitle && (
                <BgmControlPill
                  trackTitle={bgmTrackTitle}
                  isMuted={isBgmMuted}
                  onToggleMute={onToggleBgmMute}
                  onNextTrack={onNextBgmTrack}
                  volume={bgmVolume}
                  onChangeVolume={onChangeBgmVolume}
                  compact={false}
                  variant="adaptive"
                  className="rounded-full py-0.5"
                />
              )}
              <span className="font-mono text-indigo-700 dark:text-indigo-300 whitespace-nowrap shrink-0">
                {playerList.length > 0 ? t(`${playerList.length} Connected`, `${playerList.length} 名接続中`) : t('Lobby Open', '入室受付中')}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};