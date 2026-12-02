import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { X, Sun, Moon, Calendar, Cloud, Smile, Check } from 'lucide-react';
import { useClassroom } from '@/context/ClassroomContext';
import { useLanguage } from '@/context/LanguageContext';
import { useAudio } from '@/context/AudioContext';
import { soundEffects } from '@/services/soundEffects';
import { speechService } from '@/services/speechService';
import {
  CalendarGrade,
  FEELINGS_DATA,
  FeelingItem,
  FeelingsLevel,
  MONTHS,
  PRECIPITATION_CONDITIONS,
  PrecipitationCondition,
  RoutineTab,
  SKY_CONDITIONS,
  SkyCondition,
  TemperatureFeel,
  WEEKDAYS,
  cloudCoverToSkyCondition,
  getOrdinalSuffix,
  shuffleDeck,
} from './dailyRoutine/routineData';
import {
  CalendarSlotKey,
  GreetingVariant,
  RevealedSlotsMap,
  TextbookPreference,
  buildAllSlots,
  getCurriculumPacing,
  getDefaultGreetingForTime,
} from './dailyRoutine/routinePacing';
import { FeelingsTab } from './dailyRoutine/FeelingsTab';
import { CalendarTab } from './dailyRoutine/CalendarTab';
import { WeatherTab } from './dailyRoutine/WeatherTab';

export const DailyRoutineModal: React.FC = () => {
  const {
    isRoutineModalOpen,
    closeRoutineModal,
    theme,
    toggleTheme,
    activeSchool,
    activeGrade,
    activeTeacherProfile,
  } = useClassroom();
  const { language } = useLanguage();
  const { isMuted, playPop, playWordAudio } = useAudio();

  // Navigation & Completion State
  const [activeTab, setActiveTab] = useState<RoutineTab>('FEELINGS');
  const [completedTabs, setCompletedTabs] = useState<Set<RoutineTab>>(() => new Set());

  // Independent Language Toggles
  const [textLang, setTextLang] = useState<'en' | 'ja'>(language);
  const [voiceLang, setVoiceLang] = useState<'en' | 'ja' | 'off'>('en');

  // Textbook Preference: Let's Try (G3-4) vs Here We Go (G5-6)
  const [textbookPref, setTextbookPref] = useState<TextbookPreference>(() => {
    const g = String(activeGrade || '');
    return g.includes('5') || g.includes('6') ? 'HEREWEGO' : 'LETSTRY';
  });

  const calendarGrade: CalendarGrade = textbookPref === 'LETSTRY' ? 'G3_4' : 'G5_6';

  useEffect(() => {
    const g = String(activeGrade || '');
    if (g.includes('3') || g.includes('4')) {
      setTextbookPref('LETSTRY');
    } else if (g.includes('5') || g.includes('6')) {
      setTextbookPref('HEREWEGO');
    }
  }, [activeGrade]);

  useEffect(() => {
    setTextLang(language);
  }, [language]);

  const t = useCallback(
    (en: React.ReactNode, ja: React.ReactNode) => (textLang === 'ja' ? ja : en),
    [textLang]
  );

  // Date-Based Automatic Curriculum Pacing
  const pacing = useMemo(
    () => getCurriculumPacing(activeGrade, textbookPref, new Date()),
    [activeGrade, textbookPref]
  );

  // --------------------------------------------------------------------------
  // Tab 1: Feelings & Greetings State
  // --------------------------------------------------------------------------
  const [greetingVariant, setGreetingVariant] = useState<GreetingVariant>(() =>
    getDefaultGreetingForTime(new Date())
  );
  const [useCorePoolOnly, setUseCorePoolOnly] = useState<boolean>(
    () => pacing.effectiveGrade === 'G3'
  );
  const [feelingsLevel, setFeelingsLevel] = useState<FeelingsLevel>('LEVEL_1');
  const [speakerAWords, setSpeakerAWords] = useState<FeelingItem[]>([]);
  const [speakerBWords, setSpeakerBWords] = useState<FeelingItem[]>([]);
  const [activeDialogueTurn, setActiveDialogueTurn] = useState<1 | 2 | 3 | null>(null);
  const [isPlayingDialogue, setIsPlayingDialogue] = useState<boolean>(false);
  const dialogueRunIdRef = useRef<number>(0);

  const feelingsPool = useMemo(
    () => (useCorePoolOnly ? FEELINGS_DATA.filter((f) => f.isCoreLT) : FEELINGS_DATA),
    [useCorePoolOnly]
  );

  const stopDialogue = useCallback(() => {
    dialogueRunIdRef.current += 1;
    speechService.cancel();
    setIsPlayingDialogue(false);
    setActiveDialogueTurn(null);
  }, []);

  // Stop speech when switching tabs or closing modal
  useEffect(() => {
    if (!isRoutineModalOpen) {
      stopDialogue();
    }
  }, [isRoutineModalOpen, stopDialogue]);

  const handleSwitchTab = useCallback(
    (nextTab: RoutineTab) => {
      if (nextTab === activeTab) return;
      stopDialogue();
      setCompletedTabs((prev) => {
        const next = new Set(prev);
        next.add(activeTab);
        return next;
      });
      setActiveTab(nextTab);
    },
    [activeTab, stopDialogue]
  );

  const rollFeelings = useCallback(() => {
    stopDialogue();
    soundEffects.playCardFlip();
    const positives = feelingsPool.filter((f) => f.polarity === 'positive');
    const negatives = feelingsPool.filter((f) => f.polarity === 'negative');

    if (feelingsLevel === 'LEVEL_1') {
      const shuffled = shuffleDeck(feelingsPool);
      setSpeakerAWords([shuffled[0]]);
      setSpeakerBWords([shuffled[1] || shuffled[0]]);
    } else if (feelingsLevel === 'LEVEL_2') {
      const shuffled = shuffleDeck(feelingsPool);
      setSpeakerAWords([shuffled[0], shuffled[1]]);
      setSpeakerBWords([shuffled[2] || shuffled[0], shuffled[3] || shuffled[1]]);
    } else {
      const shuffNeg = shuffleDeck(negatives);
      const shuffPos = shuffleDeck(positives);
      const orderA = Math.random() > 0.3 ? [shuffNeg[0], shuffPos[0]] : [shuffPos[0], shuffNeg[0]];
      const orderB =
        Math.random() > 0.3
          ? [shuffNeg[1] || shuffNeg[0], shuffPos[1] || shuffPos[0]]
          : [shuffPos[1] || shuffPos[0], shuffNeg[1] || shuffNeg[0]];
      setSpeakerAWords(orderA);
      setSpeakerBWords(orderB);
    }
  }, [feelingsLevel, feelingsPool, stopDialogue]);

  // Force a "Me too!" matching pair (switches to Level 1 if needed)
  const triggerMeTooMatch = useCallback(() => {
    stopDialogue();
    soundEffects.playChime();
    const pool = feelingsPool;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    if (feelingsLevel !== 'LEVEL_1') {
      setFeelingsLevel('LEVEL_1');
    }
    setSpeakerAWords([picked]);
    setSpeakerBWords([picked]);
  }, [feelingsLevel, feelingsPool, stopDialogue]);

  useEffect(() => {
    if (isRoutineModalOpen) {
      rollFeelings();
    }
  }, [isRoutineModalOpen, feelingsLevel, useCorePoolOnly, rollFeelings]);

  const rerollSlot = (speaker: 'A' | 'B', index: number) => {
    playPop();
    soundEffects.playTick();
    const isLevel3 = feelingsLevel === 'LEVEL_3';
    const targetArray = speaker === 'A' ? [...speakerAWords] : [...speakerBWords];
    const currentWord = targetArray[index];
    if (!currentWord) return;

    const otherActiveIds = new Set<string>();
    speakerAWords.forEach((w, i) => {
      if (speaker !== 'A' || i !== index) otherActiveIds.add(w.id);
    });
    speakerBWords.forEach((w, i) => {
      if (speaker !== 'B' || i !== index) otherActiveIds.add(w.id);
    });

    let pool = feelingsPool.filter((f) => !otherActiveIds.has(f.id));
    if (pool.length === 0) pool = feelingsPool;

    if (isLevel3) {
      const polarityPool = pool.filter((f) => f.polarity === currentWord.polarity);
      if (polarityPool.length > 0) pool = polarityPool;
    }

    let next = pool[Math.floor(Math.random() * pool.length)];
    while (next.id === currentWord.id && pool.length > 1) {
      next = pool[Math.floor(Math.random() * pool.length)];
    }
    targetArray[index] = next;
    if (speaker === 'A') setSpeakerAWords(targetArray);
    else setSpeakerBWords(targetArray);
  };

  const pickWordForSlot = (speaker: 'A' | 'B', index: number, word: FeelingItem) => {
    playPop();
    const targetArray = speaker === 'A' ? [...speakerAWords] : [...speakerBWords];
    targetArray[index] = word;
    if (speaker === 'A') setSpeakerAWords(targetArray);
    else setSpeakerBWords(targetArray);
  };

  const isMatchingFeelings = useMemo(() => {
    if (speakerAWords.length === 0 || speakerBWords.length === 0) return false;
    if (speakerAWords.length !== speakerBWords.length) return false;
    return speakerAWords.every((w, i) => w.id === speakerBWords[i]?.id);
  }, [speakerAWords, speakerBWords]);

  const getSpeakerAQuestion = useCallback(
    (lang: 'en' | 'ja' = 'en') => {
      if (lang === 'ja') {
        return greetingVariant === 'morning'
          ? 'おはようございます！元気ですか？'
          : 'こんにちは！元気ですか？';
      }
      if (greetingVariant === 'morning') return 'Good morning! How are you?';
      if (greetingVariant === 'afternoon') return 'Good afternoon! How are you?';
      return 'Hello! How are you?';
    },
    [greetingVariant]
  );

  const getSpeakerBFeelingText = useCallback(
    (lang: 'en' | 'ja' = 'en') => {
      if (speakerBWords.length === 0) return '';
      if (lang === 'en') {
        if (feelingsLevel === 'LEVEL_1') return `I'm ${speakerBWords[0].en}.`;
        if (feelingsLevel === 'LEVEL_2') return `I'm ${speakerBWords[0].en} and ${speakerBWords[1].en}.`;
        return `I'm ${speakerBWords[0].en}, but ${speakerBWords[1].en}!`;
      }
      if (feelingsLevel === 'LEVEL_1') return `私は${speakerBWords[0].jaKanji}です。`;
      if (feelingsLevel === 'LEVEL_2') return `私は${speakerBWords[0].jaKanji}、そして${speakerBWords[1].jaKanji}です。`;
      return `私は${speakerBWords[0].jaKanji}だけど、${speakerBWords[1].jaKanji}です！`;
    },
    [speakerBWords, feelingsLevel]
  );

  const getSpeakerBFullSentence = useCallback(
    (lang: 'en' | 'ja' = 'en') => {
      const feeling = getSpeakerBFeelingText(lang);
      if (!feeling) return '';
      return lang === 'en' ? `${feeling} Thank you. And you?` : `${feeling}ありがとう。あなたは？`;
    },
    [getSpeakerBFeelingText]
  );

  const getSpeakerAReplyText = useCallback(
    (lang: 'en' | 'ja' = 'en') => {
      if (speakerAWords.length === 0) return '';
      if (lang === 'en') {
        if (isMatchingFeelings && feelingsLevel === 'LEVEL_1') {
          return `Me too! I'm ${speakerAWords[0].en}, too!`;
        }
        if (feelingsLevel === 'LEVEL_1') return `I'm ${speakerAWords[0].en}!`;
        if (feelingsLevel === 'LEVEL_2') return `I'm ${speakerAWords[0].en} and ${speakerAWords[1].en}!`;
        return `I'm ${speakerAWords[0].en}, but ${speakerAWords[1].en}!`;
      }
      if (isMatchingFeelings && feelingsLevel === 'LEVEL_1') {
        return `私も！私も${speakerAWords[0].jaKanji}です！`;
      }
      if (feelingsLevel === 'LEVEL_1') return `私は${speakerAWords[0].jaKanji}です！`;
      if (feelingsLevel === 'LEVEL_2') return `私は${speakerAWords[0].jaKanji}、そして${speakerAWords[1].jaKanji}です！`;
      return `私は${speakerAWords[0].jaKanji}だけど、${speakerAWords[1].jaKanji}です！`;
    },
    [speakerAWords, isMatchingFeelings, feelingsLevel]
  );

  const handleSpeakSingleWord = useCallback(
    (word: FeelingItem) => {
      if (isMuted || voiceLang === 'off') return;
      if (voiceLang === 'ja') {
        speechService.speak(word.jaKanji, { lang: 'ja-JP' });
      } else if (word.soundFile) {
        playWordAudio(word.soundFile, word.en);
      } else {
        speechService.speak(word.en, { lang: 'en-US' });
      }
    },
    [isMuted, voiceLang, playWordAudio]
  );

  const handleSpeakSpeaker = useCallback(
    async (speaker: 'A' | 'B') => {
      if (isMuted || voiceLang === 'off') return;
      stopDialogue();
      if (speaker === 'A') {
        const q = getSpeakerAQuestion(voiceLang);
        const r = getSpeakerAReplyText(voiceLang);
        const spokenText = voiceLang === 'ja' ? `${q}、${r}` : `${q} ... ${r}`;
        await speechService.speak(spokenText, {
          lang: voiceLang === 'ja' ? 'ja-JP' : 'en-US',
          voice: voiceLang === 'ja' ? undefined : speechService.getTeacherVoice(),
          pitch: voiceLang === 'ja' ? 0.95 : 0.94,
          rate: 0.86,
        });
      } else {
        const bText = getSpeakerBFullSentence(voiceLang);
        await speechService.speak(bText, {
          lang: voiceLang === 'ja' ? 'ja-JP' : 'en-US',
          voice: voiceLang === 'ja' ? undefined : speechService.getStudentVoice(),
          pitch: voiceLang === 'ja' ? 1.15 : 1.18,
          rate: 0.92,
        });
      }
    },
    [isMuted, voiceLang, stopDialogue, getSpeakerAQuestion, getSpeakerAReplyText, getSpeakerBFullSentence]
  );

  const handleSpeakFullDialogue = useCallback(async () => {
    if (isMuted || voiceLang === 'off') return;
    stopDialogue();
    const runId = dialogueRunIdRef.current;
    setIsPlayingDialogue(true);

    const qA = getSpeakerAQuestion(voiceLang);
    const bText = getSpeakerBFullSentence(voiceLang);
    const rA = getSpeakerAReplyText(voiceLang);
    const pause = (ms: number) => new Promise((res) => setTimeout(res, ms));

    try {
      setActiveDialogueTurn(1);
      await speechService.speak(qA, {
        lang: voiceLang === 'ja' ? 'ja-JP' : 'en-US',
        voice: voiceLang === 'ja' ? undefined : speechService.getTeacherVoice(),
        pitch: voiceLang === 'ja' ? 0.95 : 0.94,
        rate: 0.86,
      });
      if (dialogueRunIdRef.current !== runId) return;

      await pause(400);
      if (dialogueRunIdRef.current !== runId) return;

      setActiveDialogueTurn(2);
      await speechService.speak(bText, {
        lang: voiceLang === 'ja' ? 'ja-JP' : 'en-US',
        voice: voiceLang === 'ja' ? undefined : speechService.getStudentVoice(),
        pitch: voiceLang === 'ja' ? 1.15 : 1.18,
        rate: 0.92,
      });
      if (dialogueRunIdRef.current !== runId) return;

      await pause(400);
      if (dialogueRunIdRef.current !== runId) return;

      setActiveDialogueTurn(3);
      await speechService.speak(rA, {
        lang: voiceLang === 'ja' ? 'ja-JP' : 'en-US',
        voice: voiceLang === 'ja' ? undefined : speechService.getTeacherVoice(),
        pitch: voiceLang === 'ja' ? 0.95 : 0.94,
        rate: 0.86,
      });
    } finally {
      if (dialogueRunIdRef.current === runId) {
        setIsPlayingDialogue(false);
        setActiveDialogueTurn(null);
      }
    }
  }, [isMuted, voiceLang, stopDialogue, getSpeakerAQuestion, getSpeakerBFullSentence, getSpeakerAReplyText]);

  // --------------------------------------------------------------------------
  // Tab 2: Chalkboard Calendar State (with Date-Based Curriculum Pacing)
  // --------------------------------------------------------------------------
  const [calendarDate, setCalendarDate] = useState<Date>(() => new Date());
  const [revealedSlots, setRevealedSlots] = useState<RevealedSlotsMap>(
    () => pacing.initialRevealedSlots
  );

  const toggleSlotReveal = (slotKey: CalendarSlotKey, spokenHint?: string) => {
    const wasHidden = !revealedSlots[slotKey];
    if (wasHidden) {
      soundEffects.playChime();
      if (spokenHint && !isMuted && voiceLang === 'en') {
        speechService.speak(spokenHint, { lang: 'en-US' });
      }
    } else {
      playPop();
    }
    setRevealedSlots((prev) => ({ ...prev, [slotKey]: !prev[slotKey] }));
  };

  const revealAllSlots = () => {
    soundEffects.playFanfare();
    setRevealedSlots(buildAllSlots(true));
  };

  const hideAllSlots = () => {
    playPop();
    setRevealedSlots(buildAllSlots(false));
  };

  const shiftCalendarDate = (days: number) => {
    playPop();
    const d = new Date(calendarDate);
    d.setDate(d.getDate() + days);
    setCalendarDate(d);
  };

  const handleRandomPracticeDate = () => {
    playPop();
    const year = new Date().getFullYear();
    const month = Math.floor(Math.random() * 12);
    const maxDay = new Date(year, month + 1, 0).getDate();
    const day = Math.floor(Math.random() * maxDay) + 1;
    setCalendarDate(new Date(year, month, day));
  };

  const handleSelectWeekdayIndex = (targetWeekday: number) => {
    const diff = targetWeekday - calendarDate.getDay();
    if (diff !== 0) {
      const d = new Date(calendarDate);
      d.setDate(d.getDate() + diff);
      setCalendarDate(d);
    }
    if (!isMuted && voiceLang !== 'off' && revealedSlots.todayDay) {
      const wd = WEEKDAYS[targetWeekday];
      speechService.speak(voiceLang === 'ja' ? wd.ja : wd.en, {
        lang: voiceLang === 'ja' ? 'ja-JP' : 'en-US',
      });
    }
  };

  const buildCalendarRowSpeech = useCallback(
    (row: 'yesterday' | 'today' | 'tomorrow', lang: 'en' | 'ja') => {
      const target = new Date(calendarDate);
      if (row === 'yesterday') target.setDate(target.getDate() - 1);
      if (row === 'tomorrow') target.setDate(target.getDate() + 1);

      const wd = WEEKDAYS[target.getDay()];
      const mo = MONTHS[target.getMonth()];
      const num = target.getDate();
      const yr = target.getFullYear();

      if (lang === 'ja') {
        if (row === 'yesterday') return `昨日は${yr}年${mo.ja}${num}日、${wd.ja}でした。`;
        if (row === 'tomorrow') return `明日は${yr}年${mo.ja}${num}日、${wd.ja}です。`;
        return `今日は${yr}年${mo.ja}${num}日、${wd.ja}です。`;
      }
      if (row === 'yesterday') return `Yesterday was ${wd.en}, ${mo.en} ${getOrdinalSuffix(num)}, ${yr}.`;
      if (row === 'tomorrow') return `Tomorrow will be ${wd.en}, ${mo.en} ${getOrdinalSuffix(num)}, ${yr}.`;
      return `Today is ${wd.en}, ${mo.en} ${getOrdinalSuffix(num)}, ${yr}.`;
    },
    [calendarDate]
  );

  const handleSpeakRow = useCallback(
    (row: 'yesterday' | 'today' | 'tomorrow') => {
      if (isMuted || voiceLang === 'off') return;
      const text = buildCalendarRowSpeech(row, voiceLang);
      speechService.speak(text, { lang: voiceLang === 'ja' ? 'ja-JP' : 'en-US' });
    },
    [isMuted, voiceLang, buildCalendarRowSpeech]
  );

  const handleReadCalendar = useCallback(() => {
    if (isMuted || voiceLang === 'off') return;
    const currentWeekday = WEEKDAYS[calendarDate.getDay()];
    if (calendarGrade === 'G3_4') {
      const text =
        voiceLang === 'ja'
          ? `今日は${currentWeekday.ja}です。`
          : `Today is ${currentWeekday.en}.`;
      speechService.speak(text, { lang: voiceLang === 'ja' ? 'ja-JP' : 'en-US' });
      return;
    }
    const text = [
      buildCalendarRowSpeech('yesterday', voiceLang),
      buildCalendarRowSpeech('today', voiceLang),
      buildCalendarRowSpeech('tomorrow', voiceLang),
    ].join(' ');
    speechService.speak(text, { lang: voiceLang === 'ja' ? 'ja-JP' : 'en-US' });
  }, [isMuted, voiceLang, calendarDate, calendarGrade, buildCalendarRowSpeech]);

  const handleSpeakText = useCallback(
    (text: string) => {
      if (isMuted || voiceLang === 'off') return;
      speechService.speak(text, { lang: 'en-US' });
    },
    [isMuted, voiceLang]
  );

  // --------------------------------------------------------------------------
  // Tab 3: Weather & Sky State (with Date-Based Curriculum Pacing)
  // --------------------------------------------------------------------------
  const [skyCondition, setSkyCondition] = useState<SkyCondition>('partly_cloudy');
  const [precipitation, setPrecipitation] = useState<PrecipitationCondition>('none');
  const [isWindy, setIsWindy] = useState<boolean>(false);
  const [temperatureFeel, setTemperatureFeel] = useState<TemperatureFeel>('cool');
  const [cloudCoverPct, setCloudCoverPct] = useState<number>(45);
  const [liveTemp, setLiveTemp] = useState<number | null>(null);
  const [isFetchingWeather, setIsFetchingWeather] = useState<boolean>(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [weatherSource, setWeatherSource] = useState<'live' | 'manual'>('manual');
  const [weatherRevealed, setWeatherRevealed] = useState<boolean>(
    () => pacing.initialWeatherRevealed
  );

  const activeSky = useMemo(
    () => SKY_CONDITIONS.find((s) => s.id === skyCondition) || SKY_CONDITIONS[2],
    [skyCondition]
  );
  const activePrecip = useMemo(
    () => (precipitation !== 'none' ? PRECIPITATION_CONDITIONS.find((p) => p.id === precipitation) : null),
    [precipitation]
  );

  const handleScrubCloudCover = (pct: number) => {
    setCloudCoverPct(pct);
    setWeatherSource('manual');
    const nextSky = cloudCoverToSkyCondition(pct);
    setSkyCondition(nextSky);
    if ((nextSky === 'sunny' || nextSky === 'mostly_sunny') && precipitation !== 'none') {
      setPrecipitation('none');
    }
  };

  const handleSelectSky = (skyId: SkyCondition) => {
    playPop();
    setSkyCondition(skyId);
    setWeatherSource('manual');
    const sky = SKY_CONDITIONS.find((s) => s.id === skyId);
    if (sky) setCloudCoverPct(sky.cloudPct);
    if ((skyId === 'sunny' || skyId === 'mostly_sunny') && precipitation !== 'none') {
      setPrecipitation('none');
    }
  };

  const handleSelectPrecipitation = (precipId: PrecipitationCondition) => {
    playPop();
    setPrecipitation(precipId);
    setWeatherSource('manual');
    if (precipId === 'rainy') {
      if (skyCondition === 'sunny' || skyCondition === 'mostly_sunny') {
        setSkyCondition('overcast');
        setCloudCoverPct(92);
      }
    } else if (precipId === 'snowy') {
      if (skyCondition === 'sunny' || skyCondition === 'mostly_sunny') {
        setSkyCondition('overcast');
        setCloudCoverPct(95);
      }
      if (temperatureFeel === 'hot' || temperatureFeel === 'warm') {
        setTemperatureFeel('cold');
      }
    }
  };

  const handleToggleWind = () => {
    playPop();
    setIsWindy((prev) => !prev);
    setWeatherSource('manual');
  };

  const handleSelectTemperature = (temp: TemperatureFeel) => {
    playPop();
    setTemperatureFeel(temp);
    setWeatherSource('manual');
    if ((temp === 'hot' || temp === 'warm') && precipitation === 'snowy') {
      setPrecipitation('none');
    }
  };

  const fetchLocalWeather = useCallback(async () => {
    setIsFetchingWeather(true);
    setWeatherError(null);
    soundEffects.playTick();

    let lat = 35.612; // Futakotamagawa (Setagaya, Tokyo)
    let lon = 139.627;
    if (activeSchool === 'toyogaoka') {
      lat = 35.615; // Toyogaoka (Tama, Tokyo)
      lon = 139.432;
    }

    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,precipitation,weather_code,cloud_cover,wind_speed_10m&models=ecmwf_ifs025&timezone=Asia%2FTokyo`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data && data.current) {
        const cCover = data.current.cloud_cover ?? 30;
        const temp = Math.round(data.current.temperature_2m ?? 18);
        const wCode = data.current.weather_code ?? 1;
        const windSpeed = data.current.wind_speed_10m ?? 5;

        setCloudCoverPct(cCover);
        setLiveTemp(temp);

        if (temp >= 28) setTemperatureFeel('hot');
        else if (temp >= 20) setTemperatureFeel('warm');
        else if (temp >= 13) setTemperatureFeel('cool');
        else setTemperatureFeel('cold');

        let resolvedSky = cloudCoverToSkyCondition(cCover);

        // Accurate WMO Weather Code mapping:
        // Snow: 71-77, 85-86 | Rain/Drizzle/Showers/Storms: 51-67, 80-82, 95-99
        const isSnowCode = (wCode >= 71 && wCode <= 77) || wCode === 85 || wCode === 86;
        const isRainCode =
          (wCode >= 51 && wCode <= 67) || (wCode >= 80 && wCode <= 82) || wCode >= 95;

        if (isSnowCode) {
          setPrecipitation('snowy');
          resolvedSky = 'overcast';
        } else if (isRainCode) {
          setPrecipitation('rainy');
          if (resolvedSky === 'sunny' || resolvedSky === 'mostly_sunny') {
            resolvedSky = 'mostly_cloudy';
          }
        } else {
          setPrecipitation('none');
        }

        setSkyCondition(resolvedSky);
        setIsWindy(windSpeed >= 20);
        setWeatherSource('live');
        soundEffects.playReveal();
      }
    } catch (err) {
      console.warn('Weather fetch fallback:', err);
      setWeatherError('offline');
      setWeatherSource('manual');
    } finally {
      setIsFetchingWeather(false);
    }
  }, [activeSchool]);

  const hasAutoFetchedWeatherRef = useRef<boolean>(false);

  // Reset modal session defaults on open or grade/textbook change
  useEffect(() => {
    if (isRoutineModalOpen) {
      setCalendarDate(new Date());
      setGreetingVariant(getDefaultGreetingForTime(new Date()));
      setRevealedSlots(pacing.initialRevealedSlots);
      setWeatherRevealed(pacing.initialWeatherRevealed);
      setUseCorePoolOnly(pacing.effectiveGrade === 'G3');
    } else {
      hasAutoFetchedWeatherRef.current = false;
      setCompletedTabs(new Set());
    }
  }, [isRoutineModalOpen, pacing]);

  // Re-fetch when switching school
  useEffect(() => {
    hasAutoFetchedWeatherRef.current = false;
  }, [activeSchool]);

  useEffect(() => {
    if (isRoutineModalOpen && activeTab === 'WEATHER' && !hasAutoFetchedWeatherRef.current) {
      hasAutoFetchedWeatherRef.current = true;
      fetchLocalWeather();
    }
  }, [isRoutineModalOpen, activeTab, fetchLocalWeather]);

  const weatherDescriptorWords = useMemo(() => {
    const list: { en: string; jaRuby: React.ReactNode; jaStr: string; color: string }[] = [];
    list.push({
      en: activeSky.en,
      jaRuby: activeSky.jaRuby,
      jaStr: activeSky.ja,
      color: 'text-amber-300',
    });
    if (activePrecip) {
      list.push({
        en: activePrecip.en,
        jaRuby: activePrecip.jaRuby,
        jaStr: activePrecip.ja,
        color: activePrecip.id === 'snowy' ? 'text-sky-200' : 'text-blue-300',
      });
    }
    if (isWindy) {
      list.push({
        en: 'windy',
        jaRuby: (
          <>
            <ruby>風<rt>かぜ</rt></ruby>が<ruby>強<rt>つよ</rt></ruby>い
          </>
        ),
        jaStr: '風が強い',
        color: 'text-indigo-200',
      });
    }
    return list;
  }, [activeSky, activePrecip, isWindy]);

  const { japaneseWeatherSentence, japaneseWeatherRuby } = useMemo(() => {
    const tempStr = { hot: '暑い', warm: '暖かい', cool: '涼しい', cold: '寒い' }[temperatureFeel];
    const tempRuby = {
      hot: <><ruby>暑<rt>あつ</rt></ruby>い</>,
      warm: <><ruby>暖<rt>あたた</rt></ruby>かい</>,
      cool: <><ruby>涼<rt>すず</rt></ruby>しい</>,
      cold: <><ruby>寒<rt>さむ</rt></ruby>い</>,
    }[temperatureFeel];

    const windStr = isWindy ? '風が強くて' : '';
    const windRuby = isWindy ? <><ruby>風<rt>かぜ</rt></ruby>が<ruby>強<rt>つよ</rt></ruby>くて</> : null;

    if (precipitation === 'rainy' || precipitation === 'snowy') {
      const precipStr = precipitation === 'rainy' ? '雨' : '雪';
      const precipRuby =
        precipitation === 'rainy' ? <ruby>雨<rt>あめ</rt></ruby> : <ruby>雪<rt>ゆき</rt></ruby>;
      const isPartly = skyCondition === 'partly_cloudy';
      const prefixStr = isPartly ? '晴れ間もありますが' : '曇りで';
      const prefixRuby = isPartly ? (
        <>
          <ruby>晴<rt>は</rt></ruby>れ<ruby>間<rt>ま</rt></ruby>もありますが
        </>
      ) : (
        <>
          <ruby>曇<rt>くも</rt></ruby>りで
        </>
      );

      return {
        japaneseWeatherSentence: `${prefixStr}${precipStr}${isWindy ? '、風が強くて' : 'が降り、'}${tempStr}です。`,
        japaneseWeatherRuby: (
          <>
            {prefixRuby}
            {precipRuby}
            {isWindy ? <>、{windRuby}</> : <>が<ruby>降<rt>ふ</rt></ruby>り、</>}
            {tempRuby}です。
          </>
        ),
      };
    }

    const skyStr = {
      sunny: '快晴で',
      mostly_sunny: '晴れて',
      partly_cloudy: '晴れ時々曇りで',
      mostly_cloudy: '曇りがちで',
      overcast: '曇りで',
    }[skyCondition];

    const skyRuby = {
      sunny: <><ruby>快晴<rt>かいせい</rt></ruby>で</>,
      mostly_sunny: <><ruby>晴<rt>は</rt></ruby>れて</>,
      partly_cloudy: <><ruby>晴<rt>は</rt></ruby>れ<ruby>時々<rt>ときどき</rt></ruby><ruby>曇<rt>くも</rt></ruby>りで</>,
      mostly_cloudy: <><ruby>曇<rt>くも</rt></ruby>りがちで</>,
      overcast: <><ruby>曇<rt>くも</rt></ruby>りで</>,
    }[skyCondition];

    return {
      japaneseWeatherSentence: `${skyStr}${windStr}${tempStr}です。`,
      japaneseWeatherRuby: (
        <>
          {skyRuby}
          {windRuby}
          {tempRuby}です。
        </>
      ),
    };
  }, [skyCondition, precipitation, isWindy, temperatureFeel]);

  const handleReadWeather = useCallback(() => {
    if (isMuted || voiceLang === 'off') return;
    if (voiceLang === 'ja') {
      speechService.speak(`今日の天気はどうですか？ ${japaneseWeatherSentence}`, { lang: 'ja-JP' });
      return;
    }
    const words = [...weatherDescriptorWords.map((w) => w.en), temperatureFeel];
    const sentenceBody =
      words.length === 2
        ? `${words[0]} and ${words[1]}`
        : `${words.slice(0, -1).join(', ')}, and ${words[words.length - 1]}`;
    speechService.speak(`How's the weather today? It's ${sentenceBody}.`, { lang: 'en-US' });
  }, [isMuted, voiceLang, japaneseWeatherSentence, weatherDescriptorWords, temperatureFeel]);

  // Keyboard shortcuts (safe against button focus double-trigger)
  useEffect(() => {
    if (!isRoutineModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeRoutineModal();
        return;
      }
      const tag = (document.activeElement?.tagName || '').toUpperCase();
      const isInteractiveFocused = tag === 'BUTTON' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';

      if ((e.key === ' ' || e.key === 'Enter') && !isInteractiveFocused) {
        e.preventDefault();
        if (activeTab === 'FEELINGS') rollFeelings();
        else if (activeTab === 'CALENDAR') handleReadCalendar();
        else if (activeTab === 'WEATHER') handleReadWeather();
      } else if (e.key === 'ArrowRight' && tag !== 'INPUT') {
        e.preventDefault();
        handleSwitchTab(
          activeTab === 'FEELINGS' ? 'CALENDAR' : activeTab === 'CALENDAR' ? 'WEATHER' : 'FEELINGS'
        );
      } else if (e.key === 'ArrowLeft' && tag !== 'INPUT') {
        e.preventDefault();
        handleSwitchTab(
          activeTab === 'WEATHER' ? 'CALENDAR' : activeTab === 'CALENDAR' ? 'FEELINGS' : 'WEATHER'
        );
      } else if (e.key === '1') {
        handleSwitchTab('FEELINGS');
      } else if (e.key === '2') {
        handleSwitchTab('CALENDAR');
      } else if (e.key === '3') {
        handleSwitchTab('WEATHER');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isRoutineModalOpen,
    activeTab,
    closeRoutineModal,
    rollFeelings,
    handleReadCalendar,
    handleReadWeather,
    handleSwitchTab,
  ]);

  if (!isRoutineModalOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200 select-none"
    >
      <div className="w-[98vw] max-w-[1500px] h-[95dvh] max-h-[920px] bg-white dark:bg-slate-900 border-2 sm:border-4 border-amber-400 dark:border-amber-500/80 rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        {/* 1. Header Toolbar Cluster */}
        <header className="border-b-2 border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 shrink-0 select-none">
          <div className="min-h-[54px] px-3 sm:px-6 py-2 flex items-center justify-between gap-3 flex-nowrap">
            {/* Left: Brand Icon & Title */}
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-gradient-to-tr from-amber-400 to-amber-500 text-white flex items-center justify-center text-xl shadow-md shrink-0">
                ☀️
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-base sm:text-lg font-black text-slate-800 dark:text-white truncate flex items-center gap-2 leading-tight">
                  {t(
                    'Daily Greetings & Routine',
                    <>
                      <ruby>朝<rt>あさ</rt></ruby>の<ruby>会<rt>かい</rt></ruby>・ウォームアップ
                    </>
                  )}
                </h2>
                <p className="text-xs font-bold text-slate-500 dark:text-slate-400 truncate leading-tight">
                  {t(
                    'Feelings • Calendar • Weather',
                    <>
                      きもち • <ruby>日付<rt>ひづけ</rt></ruby> • <ruby>天気<rt>てんき</rt></ruby>
                    </>
                  )}
                </p>
              </div>
            </div>

            {/* Right: Controls Cluster */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-nowrap">
              {/* Textbook Preference Toggle */}
              <div className="flex bg-slate-200 dark:bg-slate-800 rounded-xl p-0.5 border border-slate-300 dark:border-slate-700 shrink-0">
                <button
                  onClick={() => {
                    playPop();
                    setTextbookPref('LETSTRY');
                  }}
                  className={`px-2 sm:px-2.5 py-1 rounded-lg text-xs font-black transition-all flex items-center gap-1 cursor-pointer ${
                    textbookPref === 'LETSTRY'
                      ? 'bg-amber-500 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                  title="Let's Try 1 & 2 (Grades 3 & 4)"
                >
                  <span>📘</span>
                  <span className="hidden md:inline">{t("Let's Try (G3-4)", <>Let's Try (3・4年)</>)}</span>
                  <span className="md:hidden">LT</span>
                </button>
                <button
                  onClick={() => {
                    playPop();
                    setTextbookPref('HEREWEGO');
                  }}
                  className={`px-2 sm:px-2.5 py-1 rounded-lg text-xs font-black transition-all flex items-center gap-1 cursor-pointer ${
                    textbookPref === 'HEREWEGO'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                  title="Here We Go! 5 & 6 (Grades 5 & 6)"
                >
                  <span>📗</span>
                  <span className="hidden md:inline">{t('Here We Go (G5-6)', <>Here We Go (5・6年)</>)}</span>
                  <span className="md:hidden">HWG</span>
                </button>
              </div>

              {/* Text Language Toggle */}
              <div className="flex bg-slate-200 dark:bg-slate-800 rounded-xl p-0.5 border border-slate-300 dark:border-slate-700">
                <button
                  onClick={() => {
                    playPop();
                    setTextLang('en');
                  }}
                  className={`px-2 py-1 rounded-lg text-xs font-black transition-all cursor-pointer ${
                    textLang === 'en'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  EN
                </button>
                <button
                  onClick={() => {
                    playPop();
                    setTextLang('ja');
                  }}
                  className={`px-2 py-1 rounded-lg text-xs font-black transition-all cursor-pointer ${
                    textLang === 'ja'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  日
                </button>
              </div>

              {/* Voice Language Toggle */}
              <div className="flex bg-slate-200 dark:bg-slate-800 rounded-xl p-0.5 border border-slate-300 dark:border-slate-700">
                <button
                  onClick={() => {
                    playPop();
                    setVoiceLang('en');
                  }}
                  className={`px-2 py-1 rounded-lg text-xs font-black transition-all cursor-pointer ${
                    voiceLang === 'en'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                  title="Voice: English"
                >
                  🗣️ EN
                </button>
                <button
                  onClick={() => {
                    playPop();
                    setVoiceLang('ja');
                  }}
                  className={`px-2 py-1 rounded-lg text-xs font-black transition-all cursor-pointer ${
                    voiceLang === 'ja'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                  title="Voice: Japanese"
                >
                  🗣️ 日
                </button>
                <button
                  onClick={() => {
                    playPop();
                    stopDialogue();
                    setVoiceLang('off');
                  }}
                  className={`px-1.5 py-1 rounded-lg text-xs font-black transition-all cursor-pointer ${
                    voiceLang === 'off'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                  title="Mute speech"
                >
                  OFF
                </button>
              </div>

              {/* Theme Toggle */}
              <button
                onClick={() => {
                  playPop();
                  toggleTheme();
                }}
                className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-amber-400 hover:bg-slate-300 dark:hover:bg-slate-700 flex items-center justify-center transition-colors cursor-pointer"
                title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              >
                {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
              </button>

              {/* Close Modal */}
              <button
                onClick={() => {
                  playPop();
                  closeRoutineModal();
                }}
                className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-rose-500 hover:text-white dark:hover:bg-rose-600 flex items-center justify-center transition-colors cursor-pointer"
                title="Close (Escape)"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Row 2: 3-Step Routine Stepper Bar */}
          <div className="px-3 sm:px-6 py-1.5 bg-slate-100/70 dark:bg-slate-950/40 border-t border-slate-200/80 dark:border-slate-800/80 flex items-center justify-center">
            <nav className="grid grid-cols-3 gap-1 sm:gap-2 bg-white/90 dark:bg-slate-800/90 p-1 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-xs w-full max-w-2xl">
              <button
                onClick={() => {
                  playPop();
                  handleSwitchTab('FEELINGS');
                }}
                className={`py-1.5 sm:py-2 px-2 sm:px-3 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'FEELINGS'
                    ? 'bg-amber-500 text-white shadow-md'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Smile size={16} />
                <span>{t('1. Feelings', <>1. きもち</>)}</span>
                {completedTabs.has('FEELINGS') && activeTab !== 'FEELINGS' && (
                  <Check size={14} className="text-emerald-500 shrink-0" />
                )}
              </button>

              <button
                onClick={() => {
                  playPop();
                  handleSwitchTab('CALENDAR');
                }}
                className={`py-1.5 sm:py-2 px-2 sm:px-3 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'CALENDAR'
                    ? 'bg-emerald-600 text-white shadow-md'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Calendar size={16} />
                <span>
                  {t(
                    '2. Calendar',
                    <>
                      2. <ruby>日付<rt>ひづけ</rt></ruby>・カレンダー
                    </>
                  )}
                </span>
                {completedTabs.has('CALENDAR') && activeTab !== 'CALENDAR' && (
                  <Check size={14} className="text-emerald-500 shrink-0" />
                )}
              </button>

              <button
                onClick={() => {
                  playPop();
                  handleSwitchTab('WEATHER');
                }}
                className={`py-1.5 sm:py-2 px-2 sm:px-3 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'WEATHER'
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Cloud size={16} />
                <span>
                  {t(
                    '3. Weather',
                    <>
                      3. <ruby>天気<rt>てんき</rt></ruby>・くも
                    </>
                  )}
                </span>
                {completedTabs.has('WEATHER') && activeTab !== 'WEATHER' && (
                  <Check size={14} className="text-emerald-500 shrink-0" />
                )}
              </button>
            </nav>
          </div>
        </header>

        {/* 2. Main Content Stage */}
        <div className="flex-1 overflow-y-auto px-3 sm:px-5 py-2.5 sm:py-3 bg-slate-100/60 dark:bg-slate-950 flex flex-col justify-between min-h-0">
          {activeTab === 'FEELINGS' && (
            <FeelingsTab
              t={t}
              textLang={textLang}
              textbookPref={textbookPref}
              activeTeacherProfile={activeTeacherProfile}
              greetingVariant={greetingVariant}
              setGreetingVariant={setGreetingVariant}
              useCorePoolOnly={useCorePoolOnly}
              setUseCorePoolOnly={setUseCorePoolOnly}
              feelingsPool={feelingsPool}
              feelingsLevel={feelingsLevel}
              setFeelingsLevel={setFeelingsLevel}
              speakerAWords={speakerAWords}
              speakerBWords={speakerBWords}
              isMatchingFeelings={isMatchingFeelings}
              activeDialogueTurn={activeDialogueTurn}
              isPlayingDialogue={isPlayingDialogue}
              onRollFeelings={rollFeelings}
              onTriggerMeTooMatch={triggerMeTooMatch}
              onRerollSlot={rerollSlot}
              onPickWordForSlot={pickWordForSlot}
              onSpeakSingleWord={handleSpeakSingleWord}
              onSpeakSpeaker={handleSpeakSpeaker}
              onSpeakFullDialogue={handleSpeakFullDialogue}
              onStopDialogue={stopDialogue}
              onNextTab={() => {
                playPop();
                handleSwitchTab('CALENDAR');
              }}
              playPop={playPop}
            />
          )}

          {activeTab === 'CALENDAR' && (
            <CalendarTab
              t={t}
              textLang={textLang}
              calendarGrade={calendarGrade}
              calendarDate={calendarDate}
              pacing={pacing}
              revealedSlots={revealedSlots}
              onShiftDate={shiftCalendarDate}
              onResetToday={() => {
                playPop();
                setCalendarDate(new Date());
              }}
              onRandomPracticeDate={handleRandomPracticeDate}
              onSelectWeekdayIndex={handleSelectWeekdayIndex}
              onToggleSlot={toggleSlotReveal}
              onRevealAll={revealAllSlots}
              onHideAll={hideAllSlots}
              onSpeakCalendar={handleReadCalendar}
              onSpeakRow={handleSpeakRow}
              onSpeakText={handleSpeakText}
              onPrevTab={() => {
                playPop();
                handleSwitchTab('FEELINGS');
              }}
              onNextTab={() => {
                playPop();
                handleSwitchTab('WEATHER');
              }}
              playPop={playPop}
            />
          )}

          {activeTab === 'WEATHER' && (
            <WeatherTab
              t={t}
              textLang={textLang}
              textbookPref={textbookPref}
              activeSchool={activeSchool}
              pacing={pacing}
              skyCondition={skyCondition}
              precipitation={precipitation}
              isWindy={isWindy}
              temperatureFeel={temperatureFeel}
              cloudCoverPct={cloudCoverPct}
              liveTemp={liveTemp}
              isFetchingWeather={isFetchingWeather}
              weatherError={weatherError}
              weatherSource={weatherSource}
              weatherRevealed={weatherRevealed}
              setWeatherRevealed={setWeatherRevealed}
              activeSky={activeSky}
              weatherDescriptorWords={weatherDescriptorWords}
              japaneseWeatherRuby={japaneseWeatherRuby}
              onFetchWeather={fetchLocalWeather}
              onScrubCloudCover={handleScrubCloudCover}
              onSelectSky={handleSelectSky}
              onSelectPrecipitation={handleSelectPrecipitation}
              onToggleWind={handleToggleWind}
              onSelectTemperature={handleSelectTemperature}
              onSpeakWeather={handleReadWeather}
              onPrevTab={() => {
                playPop();
                handleSwitchTab('CALENDAR');
              }}
              onFinish={() => {
                playPop();
                closeRoutineModal();
              }}
              playPop={playPop}
            />
          )}
        </div>
      </div>
    </div>
  );
};
