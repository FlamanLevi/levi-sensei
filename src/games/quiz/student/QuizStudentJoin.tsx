import React, { useState, useEffect } from 'react';
import { FUN_NICKNAMES, TeamId, TEAM_PRESETS, RAINBOW_TEAM_ORDER, QuizRoomState } from '../types';
import { isTeamSelectionFull } from '../core/quizEngine';
import { getSavedStudentProfile, setLocalStudentProfile } from '@/services/studentProfile';
import { safeSubscribe, getServerTime } from '@/services/rtdbSafe';
import { useLanguage } from '@/context/LanguageContext';
import { verifyTeacherPin } from '@/context/ClassroomContext';
import { getClassSize, getRandomAvatarEmoji, StudentProfile } from '@/types/roster';
import { requestMobileFullscreen } from '@/utils/mobileFullscreen';
import { soundEffects } from '@/services/soundEffects';
import confetti from 'canvas-confetti';
import { Sparkles, Dices, ArrowLeft, ArrowRight, UserCheck, Hash, Check, Users, Lock } from 'lucide-react';

interface QuizStudentJoinProps {
  initialPin?: string;
  existingRoom?: QuizRoomState | null;
  onJoin: (code: string, nickname: string, teamId?: TeamId, attendanceNumber?: number) => Promise<void>;
  onCancel: () => void;
  loading: boolean;
  error: string | null;
}

export const QuizStudentJoin: React.FC<QuizStudentJoinProps> = ({
  initialPin = '',
  existingRoom = null,
  onJoin,
  onCancel,
  loading,
  error
}) => {
  const { t, language } = useLanguage();
  const [savedProfile] = useState(() => getSavedStudentProfile());
  const [showManualOverride, setShowManualOverride] = useState<boolean>(!savedProfile);
  const [pin, setPin] = useState(initialPin);
  const [selectedAttendanceNumber, setSelectedAttendanceNumber] = useState<number | undefined>(() => savedProfile?.attendanceNumber);
  const [customNameSuffix, setCustomNameSuffix] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'ATTENDANCE' | 'TYPE' | 'RANDOM'>('ATTENDANCE');
  const [nickname, setNickname] = useState(() => {
    if (savedProfile?.nickname) return savedProfile.nickname;
    if (typeof savedProfile?.attendanceNumber === 'number') {
      if (savedProfile.attendanceNumber === 0) return language === 'ja' ? '00 先生' : '00 Teacher';
      return language === 'ja' ? `${savedProfile.attendanceNumber}番` : `#${savedProfile.attendanceNumber}`;
    }
    return '';
  });
  const [subscribedRoomInfo, setSubscribedRoomInfo] = useState<QuizRoomState | null>(null);
  const [selectedTeam, setSelectedTeam] = useState<TeamId | 'RANDOM'>('RANDOM');
  const hasAutoJoinedRef = React.useRef<boolean>(false);
  const [autoJoinTimedOut, setAutoJoinTimedOut] = useState<boolean>(false);

  // Reuse parent container's live room subscription when PIN matches to avoid double-downloading the entire room!
  const isParentTrackingPin = Boolean(initialPin && pin === initialPin && existingRoom && existingRoom.code === pin);
  const roomInfo = isParentTrackingPin ? existingRoom : subscribedRoomInfo;

  // Teacher Seat 00 Pin Gate State
  const [isTeacherPinModalOpen, setIsTeacherPinModalOpen] = useState(false);
  const [teacherPinInput, setTeacherPinInput] = useState('');
  const [teacherPinError, setTeacherPinError] = useState(false);

  const isMathRoom = roomInfo?.subject === 'MATH';
  const studentGradeNum = savedProfile?.classId ? parseInt(savedProfile.classId[0], 10) : undefined;
  const roomGradeNum = isMathRoom && roomInfo?.mathGrade
    ? parseInt(roomInfo.mathGrade.replace('G', ''), 10)
    : roomInfo?.grade?.startsWith('ES_G')
      ? parseInt(roomInfo.grade.replace('ES_G', ''), 10)
      : undefined;
  const isHigherGradeRoom = Boolean(studentGradeNum && roomGradeNum && studentGradeNum < roomGradeNum);

  const isAutoJoinEligible = Boolean(
    initialPin &&
    initialPin.length === 4 &&
    pin === initialPin &&
    savedProfile?.nickname &&
    !showManualOverride &&
    !error
  );

  // Guard against mistyped PINs where roomInfo stays null
  useEffect(() => {
    if (!isAutoJoinEligible || roomInfo) {
      setAutoJoinTimedOut(false);
      return;
    }
    const timer = setTimeout(() => setAutoJoinTimedOut(true), 2500);
    return () => clearTimeout(timer);
  }, [isAutoJoinEligible, roomInfo]);

  // Auto-join immediately (0ms delay) once roomInfo hydrates, unless STUDENT_CHOICE team room needs a pick first
  useEffect(() => {
    if (!isAutoJoinEligible || hasAutoJoinedRef.current || loading) return;
    if (!roomInfo) return;
    if (roomInfo.mode === 'TEAM' && roomInfo.teamAssignment === 'STUDENT_CHOICE') return;
    hasAutoJoinedRef.current = true;
    void onJoin(initialPin, savedProfile!.nickname, selectedTeam === 'RANDOM' ? undefined : selectedTeam, savedProfile!.attendanceNumber);
  }, [isAutoJoinEligible, initialPin, savedProfile, roomInfo, onJoin, loading, selectedTeam]);

  // Listen to room state ONLY when parent is NOT already tracking this 4-digit PIN
  useEffect(() => {
    if (pin.length === 4 && !(initialPin && pin === initialPin)) {
      const unsub = safeSubscribe<QuizRoomState>(`rooms/${pin}`, (data) => {
        setSubscribedRoomInfo(data);
      });
      return () => unsub();
    } else if (pin.length !== 4) {
      setSubscribedRoomInfo(null);
    }
  }, [pin, initialPin]);

  // Generate random nickname from presets
  const handlePickRandomName = () => {
    const randomName = FUN_NICKNAMES[Math.floor(Math.random() * FUN_NICKNAMES.length)];
    if (typeof selectedAttendanceNumber === 'number') {
      const seatLabel = selectedAttendanceNumber === 0
        ? (language === 'ja' ? '00番' : '#00')
        : (language === 'ja' ? `${selectedAttendanceNumber}番` : `#${selectedAttendanceNumber}`);
      setNickname(`${seatLabel} ${randomName}`);
    } else {
      setNickname(randomName);
    }
  };

  const getLocalizedError = (err: string | null): string | null => {
    if (!err) return null;
    if (err === 'ROOM_NOT_FOUND' || err.includes('部屋が見つかりません') || err.includes('Room not found')) {
      return t('Room not found. Please check the 4-digit code.', '部屋が見つかりません。4桁の番号を確認してください。');
    }
    if (err === 'ROOM_CLOSED' || err.includes('すでに終了') || err.includes('already ended')) {
      return t('This quiz room has already ended.', 'このクイズルームはすでに終了しました。');
    }
    if (err === 'CONNECTION_ERROR' || err.includes('接続エラー') || err.includes('Connection error') || err.includes('Failed to sync')) {
      return t('A connection error occurred. Please check your connection.', '接続エラーが発生しました。通信環境を確認してください。');
    }
    if (err.includes('部屋に入れませんでした') || err.includes('Could not enter the room')) {
      return t('Could not enter the room. Please check the PIN.', '部屋に入れませんでした。PINコードを確認してください。');
    }
    if (err.includes('先生によって退室') || err.includes('removed by the teacher') || err.includes('removed by the host')) {
      return t('You were removed by the host. Please join again.', '先生・リーダーによって退室させられました。もう一度参加してください。');
    }
    return err;
  };

  // Select seat number (with PIN prompt for Seat 00)
  const handleSelectSeatNumber = (num: number) => {
    soundEffects.playTick();
    if (num === 0) {
      const isAlreadyUnlocked = sessionStorage.getItem('levi_sensei_teacher_unlocked') === 'true' || savedProfile?.attendanceNumber === 0;
      if (!isAlreadyUnlocked) {
        setTeacherPinInput('');
        setTeacherPinError(false);
        setIsTeacherPinModalOpen(true);
        return;
      }
      setSelectedAttendanceNumber(0);
      const prefix = language === 'ja' ? '00 先生' : '00 Teacher';
      setNickname(customNameSuffix.trim() ? `00 ${customNameSuffix.trim()}` : prefix);
      return;
    }
    setSelectedAttendanceNumber(num);
    const prefix = language === 'ja' ? `${num}番` : `#${num}`;
    setNickname(customNameSuffix.trim() ? `${prefix} ${customNameSuffix.trim()}` : prefix);
  };

  const handleTeacherPinSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (verifyTeacherPin(teacherPinInput)) {
      soundEffects.playFanfare();
      confetti({
        particleCount: 60,
        spread: 70,
        origin: { y: 0.6 }
      });
      sessionStorage.setItem('levi_sensei_teacher_unlocked', 'true');
      localStorage.setItem('levi_sensei_role', 'TEACHER');

      // Create local teacher student profile with attendanceNumber: 0
      const activeClass = roomInfo?.classId || '2-1';
      const activeSchool = roomInfo?.schoolId || 'futakotamagawa';
      const nowServer = getServerTime();
      const teacherStudentProfile: StudentProfile = {
        schoolId: activeSchool,
        classId: activeClass,
        attendanceNumber: 0,
        nickname: customNameSuffix.trim() ? customNameSuffix.trim() : (language === 'ja' ? '先生' : 'Teacher'),
        callsign: 'TEACH',
        avatar: '👨‍🏫',
        secretCharm: '👑',
        xp: 9999,
        level: 10,
        gold: 999,
        boundAt: nowServer,
        lastPlayedAt: nowServer
      };
      setLocalStudentProfile(teacherStudentProfile);

      setSelectedAttendanceNumber(0);
      const prefix = language === 'ja' ? '00 先生' : '00 Teacher';
      setNickname(customNameSuffix.trim() ? `00 ${customNameSuffix.trim()}` : prefix);

      setIsTeacherPinModalOpen(false);
      setTeacherPinInput('');
      setTeacherPinError(false);
    } else {
      soundEffects.playIncorrect();
      setTeacherPinError(true);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    requestMobileFullscreen();
    if (pin.length !== 4 || !nickname.trim() || loading) return;
    const isTeacherUnlocked = sessionStorage.getItem('levi_sensei_teacher_unlocked') === 'true' || savedProfile?.attendanceNumber === 0;
    const parsedNum = typeof selectedAttendanceNumber === 'number'
      ? (selectedAttendanceNumber === 0 && !isTeacherUnlocked ? undefined : selectedAttendanceNumber)
      : typeof savedProfile?.attendanceNumber === 'number'
      ? savedProfile.attendanceNumber
      : (() => {
          const match = nickname.trim().match(/^(\d+)番/) || nickname.trim().match(/#(\d+)/);
          if (!match) return undefined;
          const n = parseInt(match[1], 10);
          return n > 0 ? n : undefined;
        })();
    await onJoin(pin, nickname.trim(), selectedTeam === 'RANDOM' ? undefined : selectedTeam, parsedNum);
  };

  const isWaitingForAutoJoin =
    isAutoJoinEligible &&
    !(roomInfo && roomInfo.mode === 'TEAM' && roomInfo.teamAssignment === 'STUDENT_CHOICE') &&
    (hasAutoJoinedRef.current || loading || (!roomInfo && !autoJoinTimedOut));

  if (isWaitingForAutoJoin && savedProfile) {
    return (
      <div className="w-full max-w-md mx-auto p-5 select-none animate-in fade-in duration-150">
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 shadow-2xl border-4 border-emerald-400 dark:border-emerald-600 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-3xl bg-gradient-to-tr from-emerald-500 to-teal-500 text-white flex items-center justify-center text-3xl shadow-lg animate-bounce">
            {savedProfile.avatar || '🏎️'}
          </div>
          <div>
            <span className="inline-block px-3 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-mono font-black text-xs mb-1.5">
              ROOM #{initialPin}
            </span>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
              {t('Entering Lobby...', 'ロビーに入室中...')}
            </h2>
            <p className="text-sm font-bold text-slate-500 dark:text-slate-400 mt-1">
              {savedProfile.classId} #{savedProfile.attendanceNumber === 0 ? '00' : savedProfile.attendanceNumber} {savedProfile.nickname}
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 text-xs font-black text-emerald-600 dark:text-emerald-400">
            <div className="w-4 h-4 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
            <span>{t('Connecting right in...', 'すぐにつながるよ！')}</span>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="text-xs font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 underline cursor-pointer pt-1"
          >
            {t('Cancel', 'もどる')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-4xl mx-auto p-3 sm:p-5 md:p-6 select-none animate-in fade-in duration-200">
      {/* Top Header */}
      <div className="flex items-center justify-between mb-4">
        <button
          onClick={onCancel}
          className="flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <ArrowLeft size={16} />
          <span>{t('Back', 'もどる')}</span>
        </button>
        <span className="text-xs font-black px-3 py-1 rounded-full bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300">
          {t('Student iPad', 'せいと用 iPad')}
        </span>
      </div>

      {/* Main Join Card */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 md:p-7 shadow-2xl border-4 border-purple-200 dark:border-purple-950/80">
        <div className="flex items-center gap-3.5 mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-tr from-purple-500 to-indigo-600 text-white flex items-center justify-center shadow-lg text-2xl font-black shrink-0">
            🎮
          </div>
          <div className="text-left min-w-0 flex-1">
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight leading-tight truncate">
              {t('Join the Quiz!', 'クイズに参加しよう！')}
            </h2>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 truncate">
              {t('Enter room code and select your attendance number', 'へやの番号を入れて、出席番号をえらんでね')}
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-xs font-bold text-center">
            {getLocalizedError(error)}
          </div>
        )}

        {isHigherGradeRoom && roomInfo && (
          <div className="mb-4 p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs text-left animate-in fade-in">
            <div className="flex items-center gap-2 font-black mb-1">
              <span>{isMathRoom ? '📐' : '💡'}</span>
              <span>
                {isMathRoom
                  ? t(`Grade ${roomGradeNum} Math Room`, `小学${roomGradeNum}年生の算数ルーム`)
                  : t(`Grade ${roomGradeNum} Vocabulary Room`, `小学${roomGradeNum}年生の単語ルーム`)}
              </span>
            </div>
            <p className="text-[11px] leading-relaxed text-amber-800 dark:text-amber-300 font-medium">
              {isMathRoom
                ? t(
                    `You are in Grade ${studentGradeNum}. This room uses Grade ${roomGradeNum} Math — give it a try!`,
                    `あなたは小学${studentGradeNum}年生ですが、この部屋は${roomGradeNum}年生の算数です。挑戦してみよう！`
                  )
                : t(
                    `You are in Grade ${studentGradeNum}. This game uses Grade ${roomGradeNum} English, but cards include pictures to help you play!`,
                    `あなたは小学${studentGradeNum}年生ですが、この部屋は${roomGradeNum}年生の単語です。カードのイラストを見て挑戦してみよう！`
                  )}
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-6 items-start">
            {/* LEFT COLUMN (md:col-span-5): Room PIN, Team choice, Player Preview & Submit Button */}
            <div className="md:col-span-5 flex flex-col gap-3.5">
              {/* Step 1: PIN Input */}
              <div>
                <label className="block text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  {t('1. Room PIN', '1. へやのばんごう')}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={4}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="1 2 3 4"
                  className="w-full py-3 text-center font-mono font-black text-2xl sm:text-3xl tracking-widest rounded-2xl border-2 border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:border-purple-500 focus:outline-none focus:ring-4 focus:ring-purple-100 dark:focus:ring-purple-950/40"
                  required
                />
              </div>

              {/* Step 3: Team Selection for Team Battle */}
              {roomInfo && roomInfo.mode === 'TEAM' && (
                <div className="pt-1">
                  {roomInfo.teamAssignment === 'STUDENT_CHOICE' ? (
                    <div className="animate-in fade-in duration-200">
                      <label className="block text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                        {t('3. Choose Team', '3. チームをえらぼう')}
                      </label>
                      <div className="grid grid-cols-2 gap-2 mb-2">
                        {(() => {
                          const isTug = roomInfo.gamePlayType === 'TUG_OF_WAR';
                          const isVolleyball = roomInfo.gamePlayType === 'TAMAIRE' || roomInfo.gamePlayType === 'VOLLEYBALL';
                          const activeTeams: TeamId[] = (isTug || isVolleyball)
                            ? ['team_red', 'team_white']
                            : (roomInfo.activeTeams || (roomInfo.teamCount === 2 ? ['team_red', 'team_white'] : RAINBOW_TEAM_ORDER.slice(0, roomInfo.teamCount || 2)));
                          const currentPlayers = Object.values(roomInfo.players || {});
                          const teamCounts: Partial<Record<TeamId, number>> = {};
                          activeTeams.forEach(id => {
                            teamCounts[id] = currentPlayers.filter(p => p.teamId === id).length;
                          });
                          const countValues = Object.values(teamCounts) as number[];
                          const minCount = countValues.length > 0 ? Math.min(...countValues) : 0;

                          return activeTeams.map((tId) => {
                            const preset = TEAM_PRESETS[tId];
                            const tCount = teamCounts[tId] || 0;
                            const classSize = roomInfo.schoolId && roomInfo.classId && roomInfo.classId !== 'TEST'
                              ? getClassSize(roomInfo.schoolId, roomInfo.classId)
                              : 35;
                            const isFull = isTeamSelectionFull({
                              teamCountForTeam: tCount,
                              minCount,
                              totalPlayers: currentPlayers.length,
                              teamCount: activeTeams.length,
                              classSize,
                            });
                            const isSelected = selectedTeam === tId;

                            return (
                              <button
                                key={tId}
                                type="button"
                                disabled={isFull}
                                onClick={() => setSelectedTeam(tId)}
                                className={`p-2.5 rounded-2xl border-2 text-left transition-all relative flex flex-col justify-between cursor-pointer ${
                                  isFull
                                    ? 'opacity-50 border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/40 cursor-not-allowed'
                                    : isSelected
                                      ? 'border-purple-600 bg-purple-50/70 dark:bg-purple-950/40 ring-2 ring-purple-400 shadow-sm'
                                      : 'border-slate-200 dark:border-slate-700 hover:border-purple-300 bg-white dark:bg-slate-800'
                                }`}
                              >
                                <div className="flex items-center justify-between">
                                  <span className="text-lg">{preset.emoji}</span>
                                  {isFull ? (
                                    <span className="text-[10px] font-black px-1 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                                      {t('Full', '満員')}
                                    </span>
                                  ) : (
                                    <span className="text-[10px] font-black text-slate-500 dark:text-slate-400">
                                      {teamCounts[tId]}{t('p', '人')}
                                    </span>
                                  )}
                                </div>
                                <span className="text-xs font-black mt-1 text-slate-900 dark:text-white truncate">
                                  {language === 'ja' ? preset.jaName : preset.name}
                                </span>
                                {isSelected && (
                                  <div className="absolute top-2 right-2 w-4 h-4 rounded-full bg-purple-600 text-white flex items-center justify-center text-[10px] font-black">
                                    ✓
                                  </div>
                                )}
                              </button>
                            );
                          });
                        })()}
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedTeam('RANDOM')}
                        className={`w-full py-1.5 px-3 rounded-xl border text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                          selectedTeam === 'RANDOM'
                            ? 'border-purple-500 bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 ring-1 ring-purple-400'
                            : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-50'
                        }`}
                      >
                        <Dices size={13} />
                        <span>{t('🎲 Auto-Assign', '🎲 おまかせチーム')}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="p-2.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-black flex items-center gap-2">
                      <Users size={16} />
                      <span>{t('Team Battle (Auto-balanced)', 'チーム戦（自動編成）')}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Current selected preview */}
              {nickname ? (
                <div className="flex items-center justify-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 py-2.5 px-3 rounded-2xl border border-slate-200 dark:border-slate-700">
                  <UserCheck size={16} className="text-emerald-500 shrink-0" />
                  <span className="shrink-0">{t('Playing as:', '参加名:')}</span>
                  {selectedAttendanceNumber !== undefined && (
                    <span className="px-2 py-0.5 rounded-lg bg-purple-600 text-white font-mono font-black text-xs shadow-xs shrink-0">
                      {selectedAttendanceNumber === 0 ? '00' : `#${selectedAttendanceNumber}`}
                    </span>
                  )}
                  <strong className="text-purple-600 dark:text-purple-400 text-sm truncate">{nickname}</strong>
                </div>
              ) : (
                <div className="text-center py-2 text-xs font-bold text-amber-500 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 rounded-xl border border-amber-200 dark:border-amber-800">
                  {t('👉 Choose seat number on the right', '👉 右の番号から出席番号をえらんでね')}
                </div>
              )}

              {/* Primary Submit Button - Located directly here in the left column! */}
              <button
                type="submit"
                disabled={pin.length !== 4 || !nickname.trim() || loading}
                className={`w-full py-4 px-6 rounded-2xl font-black text-base sm:text-lg text-white shadow-xl flex items-center justify-center gap-2 transition-all ${
                  pin.length === 4 && nickname.trim() && !loading
                    ? 'bg-gradient-to-r from-purple-500 to-indigo-600 hover:brightness-105 active:scale-98 cursor-pointer shadow-purple-500/30 ring-2 ring-purple-300 dark:ring-purple-700'
                    : 'bg-slate-300 dark:bg-slate-800 cursor-not-allowed text-slate-500 dark:text-slate-500'
                }`}
              >
                {loading ? (
                  <span>{t('Joining...', '参加しています...')}</span>
                ) : (
                  <>
                    <span>🎮</span>
                    <span className="truncate">
                      {nickname
                        ? language === 'ja'
                          ? `${nickname} として参加！`
                          : `Join as ${nickname}!`
                        : t('JOIN GAME!', 'ゲームにはいる！')}
                    </span>
                    <ArrowRight size={18} />
                  </>
                )}
              </button>
            </div>

            {/* RIGHT COLUMN (md:col-span-7): Identity Selector (Seat Number / Custom Name) */}
            <div className="md:col-span-7 flex flex-col gap-3">
              <label className="block text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                {t('2. Name / Attendance Number', '2. 出席番号・なまえ')}
              </label>

              {savedProfile && !showManualOverride ? (
                <div className="p-4 sm:p-5 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border-2 border-indigo-200 dark:border-indigo-800 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3.5">
                      <span className="text-4xl">{savedProfile.avatar || getRandomAvatarEmoji(savedProfile.attendanceNumber)}</span>
                      <div className="text-left">
                        <span className="text-[10px] font-black text-indigo-600 dark:text-indigo-400 block uppercase tracking-wider">
                          {t('Bound Profile on this iPad', 'このiPadの登録生徒')}
                        </span>
                        <strong className="text-lg font-black text-slate-900 dark:text-white block">
                          {savedProfile.nickname} ({savedProfile.classId} #{savedProfile.attendanceNumber === 0 ? '00' : savedProfile.attendanceNumber})
                        </strong>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowManualOverride(true);
                        setActiveTab('ATTENDANCE');
                      }}
                      className="text-xs font-bold px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-50 transition-colors cursor-pointer"
                    >
                      {t('Change Seat', '席番号を変更')}
                    </button>
                  </div>
                  {loading && (
                    <div className="flex items-center justify-center gap-2 py-1 text-indigo-600 dark:text-indigo-400 text-xs font-bold animate-pulse">
                      <div className="w-3.5 h-3.5 rounded-full border-2 border-indigo-600 border-t-transparent animate-spin" />
                      <span>{t('Entering room...', '部屋に入室しています...')}</span>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {/* Selector Tabs: Attendance Number is 1st & Recommended! */}
                  <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl">
                    <button
                      type="button"
                      onClick={() => setActiveTab('ATTENDANCE')}
                      className={`py-1.5 text-xs font-black rounded-xl transition-all flex items-center justify-center gap-1 cursor-pointer ${
                        activeTab === 'ATTENDANCE'
                          ? 'bg-white dark:bg-slate-900 text-purple-600 dark:text-purple-400 shadow-xs ring-1 ring-purple-300 dark:ring-purple-700'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <Hash size={13} />
                      <span>{t('Seat #', '出席番号')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('TYPE')}
                      className={`py-1.5 text-xs font-black rounded-xl transition-all cursor-pointer ${
                        activeTab === 'TYPE'
                          ? 'bg-white dark:bg-slate-900 text-purple-600 dark:text-purple-400 shadow-xs ring-1 ring-purple-300 dark:ring-purple-700'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {t('Type Name', '名前入力')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('RANDOM');
                        handlePickRandomName();
                      }}
                      className={`py-1.5 text-xs font-black rounded-xl transition-all flex items-center justify-center gap-1 cursor-pointer ${
                        activeTab === 'RANDOM'
                          ? 'bg-white dark:bg-slate-900 text-purple-600 dark:text-purple-400 shadow-xs ring-1 ring-purple-300 dark:ring-purple-700'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <Dices size={13} />
                      <span>{t('Random', 'おまかせ')}</span>
                    </button>
                  </div>

                  {/* Tab 1: Attendance Numbers 1-35 Quick Grid (Primary & Instant) */}
                  {activeTab === 'ATTENDANCE' && (
                    <div className="flex flex-col gap-2">
                      <div className="p-2.5 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border-2 border-slate-200 dark:border-slate-700">
                        <div className="text-[11px] font-black text-slate-500 dark:text-slate-400 mb-1.5 text-center">
                          {t('Tap your attendance number (1-35):', '自分の出席番号をタップしてください (1〜35):')}
                        </div>
                        <div className="grid grid-cols-6 gap-1.5 max-h-80 overflow-y-auto overscroll-contain p-0.5">
                          {[0, ...Array.from({ length: Math.min(35, Math.max(35, getClassSize(roomInfo?.schoolId || savedProfile?.schoolId, roomInfo?.classId || savedProfile?.classId))) }, (_, i) => i + 1)].map((num) => {
                            const isSelected = selectedAttendanceNumber === num;
                            const isTeacherSeat = num === 0;
                            return (
                              <button
                                key={num}
                                type="button"
                                onClick={() => handleSelectSeatNumber(num)}
                                title={isTeacherSeat ? (language === 'ja' ? '00番 (先生・テスター席)' : '#00 (Teacher Seat)') : undefined}
                                className={`h-9 sm:h-10 rounded-xl text-sm font-black transition-all flex flex-col items-center justify-center cursor-pointer ${
                                  isSelected
                                    ? 'bg-gradient-to-tr from-purple-600 to-indigo-600 text-white shadow-lg ring-3 ring-purple-400 scale-105'
                                    : isTeacherSeat
                                    ? 'bg-purple-50 dark:bg-purple-950/40 text-purple-900 dark:text-purple-200 border-2 border-purple-300 dark:border-purple-700 hover:border-purple-500 hover:scale-102 active:scale-95 shadow-2xs'
                                    : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-purple-400 active:scale-95'
                                }`}
                              >
                                <div className="flex items-center gap-0.5 leading-none">
                                  <span>{isTeacherSeat ? '00' : num}</span>
                                  {isTeacherSeat && <span className="text-[10px]">👨‍🏫</span>}
                                </div>
                                {isTeacherSeat && (
                                  <span className="text-[10px] font-black text-purple-600 dark:text-purple-400 leading-none mt-0.5">
                                    {language === 'ja' ? '先生' : 'Teacher'}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Optional Custom Nickname Suffix (e.g. 27番 たろう) */}
                      <div className="w-full">
                        <input
                          type="text"
                          maxLength={10}
                          value={customNameSuffix}
                          onChange={(e) => {
                            const isComposing = (e.nativeEvent as InputEvent)?.isComposing;
                            const val = isComposing ? e.target.value : Array.from(e.target.value).slice(0, 10).join('');
                            setCustomNameSuffix(val);
                            if (typeof selectedAttendanceNumber === 'number') {
                              const prefix = selectedAttendanceNumber === 0
                                ? '00'
                                : (language === 'ja' ? `${selectedAttendanceNumber}番` : `#${selectedAttendanceNumber}`);
                              const composed = val.trim() ? `${prefix} ${val.trim()}` : (selectedAttendanceNumber === 0 ? (language === 'ja' ? '00 先生' : '00 Teacher') : prefix);
                              setNickname(Array.from(composed).slice(0, 10).join(''));
                            } else if (val.trim()) {
                              setNickname(Array.from(val.trim()).slice(0, 10).join(''));
                            }
                          }}
                          onCompositionEnd={(e) => {
                            const clamped = Array.from(e.currentTarget.value).slice(0, 10).join('');
                            setCustomNameSuffix(clamped);
                          }}
                          placeholder={t('Add nickname (optional, e.g. Panda)', 'ニックネームを追加 (省略OK / 例: パンダ)')}
                          className="w-full py-2 px-3 text-center font-bold text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:border-purple-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  {/* Tab 2: Custom Typing Input */}
                  {activeTab === 'TYPE' && (
                    <div className="flex flex-col gap-2">
                      <input
                        type="text"
                        maxLength={10}
                        value={nickname}
                        onChange={(e) => {
                          const isComposing = (e.nativeEvent as InputEvent)?.isComposing;
                          const nextVal = isComposing ? e.target.value : Array.from(e.target.value).slice(0, 10).join('');
                          setNickname(nextVal);
                          const match = nextVal.match(/^(\d+)番/) || nextVal.match(/#(\d+)/);
                          if (match) {
                            const n = parseInt(match[1], 10);
                            if (n > 0) setSelectedAttendanceNumber(n);
                          }
                        }}
                        onCompositionEnd={(e) => {
                          setNickname(Array.from(e.currentTarget.value).slice(0, 10).join(''));
                        }}
                        placeholder={t('Enter nickname (e.g. #27 Panda)', 'ニックネームを入力 (例: 27番 パンダ)')}
                        className="w-full py-3 px-4 text-center font-black text-lg rounded-2xl border-2 border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:border-purple-500 focus:outline-none focus:ring-4 focus:ring-purple-100 dark:focus:ring-purple-950/40"
                      />
                    </div>
                  )}

                  {/* Tab 3: Random Kid-Friendly Nickname */}
                  {activeTab === 'RANDOM' && (
                    <div className="flex flex-col items-center gap-2.5">
                      <div className="w-full py-3.5 px-4 text-center font-black text-xl bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border-2 border-purple-200 dark:border-purple-800 rounded-2xl">
                        {nickname || t('Pick a name below!', '下のボタンを押して名前を決定！')}
                      </div>
                      <button
                        type="button"
                        onClick={handlePickRandomName}
                        className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold hover:bg-purple-100 dark:hover:bg-purple-950/80 flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Dices size={14} className="text-purple-500" />
                        <span>{t('Change Name!', 'べつの名前にチェンジ！')}</span>
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </form>
      </div>

      {/* Teacher PIN Gate Modal for Seat 00 */}
      {isTeacherPinModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs select-none animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 max-w-sm w-full shadow-2xl border-4 border-amber-500 text-center animate-in zoom-in-95 duration-150">
            <div className="w-14 h-14 rounded-2xl bg-amber-100 dark:bg-amber-950/80 border-2 border-amber-500 flex items-center justify-center mx-auto mb-3 text-2xl shadow-md">
              👨‍🏫
            </div>
            <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white mb-1">
              {t('Teacher Seat Access', '00番（先生・テスター席）')}
            </h3>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-4">
              {t('Enter 6-digit teacher PIN to unlock:', '先生用PINコード（6桁）を入力してください:')}
            </p>
            <form onSubmit={handleTeacherPinSubmit} className="space-y-4">
              <div>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={teacherPinInput}
                  onChange={(e) => {
                    setTeacherPinInput(e.target.value.replace(/\D/g, ''));
                    setTeacherPinError(false);
                  }}
                  placeholder="••••••"
                  autoFocus
                  className="w-full text-center text-2xl font-black tracking-widest py-3 px-4 rounded-2xl border-3 border-slate-300 dark:border-slate-700 focus:border-amber-500 focus:outline-hidden bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
                {teacherPinError && (
                  <p className="mt-2 text-xs font-black text-rose-500 animate-shake">
                    {t('❌ Incorrect PIN code', '❌ PINコードが正しくありません')}
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsTeacherPinModalOpen(false);
                    setTeacherPinInput('');
                    setTeacherPinError(false);
                  }}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 font-black text-xs transition-colors cursor-pointer"
                >
                  {t('Cancel', 'キャンセル')}
                </button>
                <button
                  type="submit"
                  disabled={teacherPinInput.length < 6}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white font-black text-xs shadow-md transition-all cursor-pointer"
                >
                  {t('Unlock', '解除する')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
