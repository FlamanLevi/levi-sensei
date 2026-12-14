import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useVocabulary } from '../../context/VocabularyContext';
import { useClassroom } from '../../context/ClassroomContext';
import { useAudio } from '../../context/AudioContext';
import { useLanguage } from '../../context/LanguageContext';
import { CardDisplay } from '../common/CardDisplay';
import { FourLineNotebookGuide } from '../common/FourLineNotebookGuide';
import { AudioButton } from '../common/AudioButton';
import { RubyText } from '../common/RubyText';
import { AutoFitVocabText } from '../common/AutoFitVocabText';
import { LetterGuideModeToggle, NumberColorModeToggle } from '../common/GlyphStyleControls';
import { getLetterValue, getNumberValue, resolveCardImage } from '../../utils/cardUtils';
import {
  PictureDictionarySettingsModal,
  PictureDictionaryDisplaySettings,
  DEFAULT_DICTIONARY_SETTINGS
} from './PictureDictionarySettingsModal';
import {
  Search,
  X,
  ArrowLeft,
  Sparkles,
  Image as ImageIcon,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Volume2,
  Shuffle,
  HelpCircle,
  Settings,
  Headphones,
  Play,
  Clock,
  Eye,
  EyeOff
} from 'lucide-react';
import { VocabularyItem } from '@data/types';
import { speechService } from '../../services/speechService';
import { loadThreeHintsBank, getCluePoolsForWord } from '../../games/three_hints/utils';

type ModalTab = 'card' | 'practice' | 'audio';

function formatImageAssetUrl(pathStr: string): string {
  if (!pathStr) return '';
  return pathStr.startsWith('http') || pathStr.startsWith('/')
    ? pathStr
    : pathStr.startsWith('cards/')
      ? `/${pathStr}`
      : `/media/images/${pathStr}`;
}

const LS_SETTINGS_KEY = 'levi_pic_dict_display_settings_v1';

interface VoiceMeta {
  label: string;
  region: string;
  badge: string;
  roleEn: string;
  roleJa: string;
  fallbackLang: 'en' | 'ja';
}

const KNOWN_VOICE_META: Record<string, VoiceMeta> = {
  jenny: {
    label: 'Jenny',
    region: 'US',
    badge: 'en-US-JennyNeural',
    roleEn: 'US English · Female',
    roleJa: 'アメリカ英語・女性',
    fallbackLang: 'en'
  },
  andrew: {
    label: 'Andrew',
    region: 'US',
    badge: 'en-US-AndrewNeural',
    roleEn: 'US English · Male',
    roleJa: 'アメリカ英語・男性',
    fallbackLang: 'en'
  },
  ana: {
    label: 'Ana',
    region: 'US',
    badge: 'en-US-AnaNeural',
    roleEn: 'US English · Child',
    roleJa: 'アメリカ英語・子ども',
    fallbackLang: 'en'
  },
  ja: {
    label: 'Nanami',
    region: 'JP',
    badge: 'ja-JP-NanamiNeural',
    roleEn: 'Japanese · Reference',
    roleJa: '日本語・参考音声',
    fallbackLang: 'ja'
  },
  sonia: {
    label: 'Sonia',
    region: 'UK',
    badge: 'en-GB-SoniaNeural',
    roleEn: 'British English · Female',
    roleJa: 'イギリス英語・女性',
    fallbackLang: 'en'
  },
  ryan: {
    label: 'Ryan',
    region: 'UK',
    badge: 'en-GB-RyanNeural',
    roleEn: 'British English · Male',
    roleJa: 'イギリス英語・男性',
    fallbackLang: 'en'
  },
  natasha: {
    label: 'Natasha',
    region: 'AU',
    badge: 'en-AU-NatashaNeural',
    roleEn: 'Australian English · Female',
    roleJa: 'オーストラリア英語・女性',
    fallbackLang: 'en'
  },
  clara: {
    label: 'Clara',
    region: 'CA',
    badge: 'en-CA-ClaraNeural',
    roleEn: 'Canadian English · Female',
    roleJa: 'カナダ英語・女性',
    fallbackLang: 'en'
  },
  liam: {
    label: 'Liam',
    region: 'CA',
    badge: 'en-CA-LiamNeural',
    roleEn: 'Canadian English · Male',
    roleJa: 'カナダ英語・男性',
    fallbackLang: 'en'
  }
};

const UPCOMING_VOICE_SLOTS = [
  { key: 'clara', label: 'Clara', region: 'CA', badge: 'en-CA-ClaraNeural', descEn: 'Canadian English', descJa: 'カナダ英語' },
  { key: 'sonia', label: 'Sonia', region: 'UK', badge: 'en-GB-SoniaNeural', descEn: 'British English', descJa: 'イギリス英語' },
  { key: 'natasha', label: 'Natasha', region: 'AU', badge: 'en-AU-NatashaNeural', descEn: 'Australian English', descJa: 'オーストラリア英語' }
];

function loadSavedDisplaySettings(): PictureDictionaryDisplaySettings {
  try {
    const raw = localStorage.getItem(LS_SETTINGS_KEY);
    if (!raw) return DEFAULT_DICTIONARY_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      cardLayoutStyle: parsed.cardLayoutStyle === 'floating' ? 'floating' : 'strip',
      cardTextPosition: parsed.cardTextPosition === 'top' ? 'top' : 'bottom',
      autoHideWordOnFlip: Boolean(parsed.autoHideWordOnFlip),
      englishStyle: parsed.englishStyle === 'fourLine' ? 'fourLine' : 'plain',
      handwritingMode: parsed.handwritingMode === 'trace' ? 'trace' : 'solid',
      showKatakana: Boolean(parsed.showKatakana),
      japaneseMode:
        parsed.japaneseMode === 'kanji' || parsed.japaneseMode === 'hiragana'
          ? parsed.japaneseMode
          : 'furigana'
    };
  } catch {
    return DEFAULT_DICTIONARY_SETTINGS;
  }
}

/** Keeps parenthesized letter masks like "(G _ _ _)" together so ")" never orphans onto a new line */
function renderHintText(text: string): React.ReactNode {
  const match = text.match(/^(.*?)(\([^)]+\))(.*)$/);
  if (!match) return text;
  return (
    <>
      {match[1]}
      <span className="whitespace-nowrap font-mono font-bold">{match[2]}</span>
      {match[3]}
    </>
  );
}

export const PictureDictionaryBrowser: React.FC = () => {
  const { filteredWords, searchQuery, setSearchQuery, ensureCluesLoaded, areCluesLoaded } = useVocabulary();
  const { activeGrade, exitToHub } = useClassroom();
  const { playPop, playWordAudio, isPlayingWord } = useAudio();
  const { t } = useLanguage();

  const [selectedWord, setSelectedWord] = useState<VocabularyItem | null>(null);
  const [activeTab, setActiveTab] = useState<ModalTab>('card');
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [displaySettings, setDisplaySettings] = useState<PictureDictionaryDisplaySettings>(loadSavedDisplaySettings);
  const [hideFloatingText, setHideFloatingText] = useState<boolean>(false);
  const [variantIndex, setVariantIndex] = useState<number>(0);
  const [selectedLetter, setSelectedLetter] = useState<string>('ALL');
  const [autoPlayAudio, setAutoPlayAudio] = useState<boolean>(false);
  const [quizMode, setQuizMode] = useState<boolean>(false);
  const [revealedHints, setRevealedHints] = useState<number>(3);
  const [speakingText, setSpeakingText] = useState<string | null>(null);
  const [playingVoiceKey, setPlayingVoiceKey] = useState<string | null>(null);
  const [isHintsBankLoaded, setIsHintsBankLoaded] = useState<boolean>(false);

  const searchInputRef = useRef<HTMLInputElement>(null);

  const handleUpdateDisplaySettings = (next: PictureDictionaryDisplaySettings) => {
    setDisplaySettings(next);
    if (next.cardLayoutStyle !== 'floating') {
      setHideFloatingText(false);
    } else if (
      next.autoHideWordOnFlip !== displaySettings.autoHideWordOnFlip ||
      displaySettings.cardLayoutStyle !== 'floating'
    ) {
      setHideFloatingText(next.autoHideWordOnFlip);
    }
    try {
      localStorage.setItem(LS_SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota / private browsing errors
    }
  };

  useEffect(() => {
    ensureCluesLoaded();
    loadThreeHintsBank().then(() => setIsHintsBankLoaded(true));
  }, [ensureCluesLoaded]);

  useEffect(() => {
    if (selectedWord && areCluesLoaded && !selectedWord.target_dialogues?.length) {
      const updated = filteredWords.find(w => w.id === selectedWord.id);
      if (updated) setSelectedWord(updated);
    }
  }, [areCluesLoaded, filteredWords, selectedWord]);

  // Reset image variant index whenever the active word changes
  useEffect(() => {
    setVariantIndex(0);
  }, [selectedWord?.id]);

  // Upper elementary (G5 & G6 Here We Go) supports 4-line notebook grid thumbnails
  const isUpperGrade = activeGrade === 'ES_G5' || activeGrade === 'ES_G6';

  const hasCustomSettings =
    displaySettings.cardLayoutStyle !== DEFAULT_DICTIONARY_SETTINGS.cardLayoutStyle ||
    displaySettings.cardTextPosition !== DEFAULT_DICTIONARY_SETTINGS.cardTextPosition ||
    displaySettings.autoHideWordOnFlip !== DEFAULT_DICTIONARY_SETTINGS.autoHideWordOnFlip ||
    displaySettings.englishStyle !== DEFAULT_DICTIONARY_SETTINGS.englishStyle ||
    displaySettings.handwritingMode !== DEFAULT_DICTIONARY_SETTINGS.handwritingMode ||
    displaySettings.showKatakana !== DEFAULT_DICTIONARY_SETTINGS.showKatakana ||
    displaySettings.japaneseMode !== DEFAULT_DICTIONARY_SETTINGS.japaneseMode;

  const shouldAutoHideFloating =
    displaySettings.cardLayoutStyle === 'floating' && displaySettings.autoHideWordOnFlip;

  // Build deduplicated list of image variants ("palette swaps") for the active word (empty when only 1 artwork exists)
  const imageVariants = useMemo(() => {
    if (!selectedWord || !selectedWord.image_variants || selectedWord.image_variants.length === 0) {
      return [];
    }
    const entries: Array<{
      image: string;
      resolvedUrl: string;
      label?: string;
      label_ja?: string;
      isDefault: boolean;
    }> = [];
    const seen = new Set<string>();

    const defaultUrl =
      resolveCardImage(selectedWord, 'picture_only', activeGrade) ||
      (selectedWord.card_image ? formatImageAssetUrl(selectedWord.card_image) : '');
    if (defaultUrl) {
      seen.add(defaultUrl);
      entries.push({
        image: defaultUrl,
        resolvedUrl: defaultUrl,
        isDefault: true
      });
    }

    for (const v of selectedWord.image_variants) {
      if (!v || !v.image) continue;
      const resolvedUrl = formatImageAssetUrl(v.image);
      if (!resolvedUrl || seen.has(resolvedUrl)) continue;
      seen.add(resolvedUrl);
      entries.push({
        image: v.image,
        resolvedUrl,
        label: v.label,
        label_ja: v.label_ja,
        isDefault: false
      });
    }

    return entries.length > 1 ? entries : [];
  }, [selectedWord, activeGrade]);

  const safeVariantIndex = imageVariants.length > 0 ? variantIndex % imageVariants.length : 0;
  const activeVariant = imageVariants[safeVariantIndex] || null;
  const activeOverrideImage =
    activeVariant && !activeVariant.isDefault ? activeVariant.image : undefined;

  // Preload adjacent variant images for zero-latency Up/Down palette swaps
  useEffect(() => {
    if (!selectedWord || imageVariants.length <= 1) return;
    const nextIdx = (safeVariantIndex + 1) % imageVariants.length;
    const prevIdx = (safeVariantIndex - 1 + imageVariants.length) % imageVariants.length;
    [imageVariants[nextIdx], imageVariants[prevIdx]].forEach(v => {
      if (v?.resolvedUrl) {
        const img = new Image();
        img.src = v.resolvedUrl;
      }
    });
  }, [selectedWord?.id, imageVariants, safeVariantIndex]);

  // Discover available first letters in filteredWords
  const availableLetters = useMemo(() => {
    const letters = new Set<string>();
    filteredWords.forEach(w => {
      const firstChar = (w.english || '').charAt(0).toUpperCase();
      if (firstChar >= 'A' && firstChar <= 'Z') {
        letters.add(firstChar);
      }
    });
    return Array.from(letters).sort();
  }, [filteredWords]);

  // If selectedLetter is no longer available in filtered list, reset to ALL
  useEffect(() => {
    if (selectedLetter !== 'ALL' && !availableLetters.includes(selectedLetter)) {
      setSelectedLetter('ALL');
    }
  }, [availableLetters, selectedLetter]);

  // Words displayed in the grid (filtered by search and selected first letter)
  const displayedWords = useMemo(() => {
    if (selectedLetter === 'ALL') return filteredWords;
    return filteredWords.filter(w => (w.english || '').toUpperCase().startsWith(selectedLetter));
  }, [filteredWords, selectedLetter]);

  const handleOpenModal = (word: VocabularyItem) => {
    playPop();
    setSelectedWord(word);
    setVariantIndex(0);
    setActiveTab('card');
    if (shouldAutoHideFloating) setHideFloatingText(true);
    if (quizMode) setRevealedHints(1);
    if (autoPlayAudio && !shouldAutoHideFloating) {
      setTimeout(() => {
        playWordAudio(word.primary_audio, word.english);
      }, 100);
    }
  };

  const currentIndex = selectedWord ? filteredWords.findIndex(w => w.id === selectedWord.id) : -1;

  const handlePrevCard = () => {
    if (currentIndex > 0) {
      playPop();
      const nextWord = filteredWords[currentIndex - 1];
      setSelectedWord(nextWord);
      setVariantIndex(0);
      if (shouldAutoHideFloating) setHideFloatingText(true);
      if (quizMode) setRevealedHints(1);
      if (autoPlayAudio && !shouldAutoHideFloating) {
        setTimeout(() => {
          playWordAudio(nextWord.primary_audio, nextWord.english);
        }, 100);
      }
    }
  };

  const handleNextCard = () => {
    if (currentIndex >= 0 && currentIndex < filteredWords.length - 1) {
      playPop();
      const nextWord = filteredWords[currentIndex + 1];
      setSelectedWord(nextWord);
      setVariantIndex(0);
      if (shouldAutoHideFloating) setHideFloatingText(true);
      if (quizMode) setRevealedHints(1);
      if (autoPlayAudio && !shouldAutoHideFloating) {
        setTimeout(() => {
          playWordAudio(nextWord.primary_audio, nextWord.english);
        }, 100);
      }
    }
  };

  const handleRevealFloatingWord = () => {
    if (!selectedWord) return;
    playPop();
    setHideFloatingText(false);
    if (autoPlayAudio) {
      playWordAudio(selectedWord.primary_audio, selectedWord.english);
    }
  };

  const handleToggleFloatingText = () => {
    if (!selectedWord) return;
    if (hideFloatingText) {
      handleRevealFloatingWord();
    } else {
      playPop();
      setHideFloatingText(true);
    }
  };

  /** Streamlined 1-key progression: reveals hidden word first in Floating mode, then advances to the next card. */
  const handleStepForward = (skipReveal = false) => {
    if (
      activeTab === 'card' &&
      displaySettings.cardLayoutStyle === 'floating' &&
      hideFloatingText &&
      !skipReveal
    ) {
      handleRevealFloatingWord();
      return;
    }
    handleNextCard();
  };

  const handlePrevVariant = () => {
    if (imageVariants.length <= 1) return;
    playPop();
    setVariantIndex(prev => (prev - 1 + imageVariants.length) % imageVariants.length);
  };

  const handleNextVariant = () => {
    if (imageVariants.length <= 1) return;
    playPop();
    setVariantIndex(prev => (prev + 1) % imageVariants.length);
  };

  const handlePickRandomWord = () => {
    if (filteredWords.length === 0) return;
    playPop();
    const randomIndex = Math.floor(Math.random() * filteredWords.length);
    const word = filteredWords[randomIndex];
    setSelectedWord(word);
    setVariantIndex(0);
    setActiveTab('card');
    if (shouldAutoHideFloating) setHideFloatingText(true);
    if (quizMode) setRevealedHints(1);
    if (autoPlayAudio && !shouldAutoHideFloating) {
      setTimeout(() => {
        playWordAudio(word.primary_audio, word.english);
      }, 100);
    }
  };

  const handleNextRandomCard = () => {
    if (filteredWords.length <= 1) return;
    playPop();
    let randomIndex = Math.floor(Math.random() * filteredWords.length);
    if (filteredWords[randomIndex].id === selectedWord?.id) {
      randomIndex = (randomIndex + 1) % filteredWords.length;
    }
    const nextWord = filteredWords[randomIndex];
    setSelectedWord(nextWord);
    setVariantIndex(0);
    if (shouldAutoHideFloating) setHideFloatingText(true);
    if (quizMode) setRevealedHints(1);
    if (autoPlayAudio && !shouldAutoHideFloating) {
      setTimeout(() => {
        playWordAudio(nextWord.primary_audio, nextWord.english);
      }, 100);
    }
  };

  // TTS speech helper for conversational sentences
  const handleSpeakSentence = (text: string) => {
    if (!text) return;
    setSpeakingText(text);
    speechService.speak(text, {
      rate: 0.88,
      onEnd: () => setSpeakingText(null)
    });
  };

  const handleSpeakDialogue = () => {
    const d = selectedWord?.target_dialogues?.[0];
    if (!d) return;
    const fullText = `${d.question} ... ${d.answer}`;
    handleSpeakSentence(fullText);
  };

  const handlePlayVoiceTrack = async (voiceKey: string, soundPath: string, fallbackText: string) => {
    setPlayingVoiceKey(voiceKey);
    try {
      await playWordAudio(soundPath, fallbackText);
    } finally {
      setTimeout(() => {
        setPlayingVoiceKey(curr => (curr === voiceKey ? null : curr));
      }, 900);
    }
  };

  // Audio Preloading for Next and Previous Card to ensure zero-latency playback
  useEffect(() => {
    if (!selectedWord) return;
    const nextWord = currentIndex < filteredWords.length - 1 ? filteredWords[currentIndex + 1] : null;
    const prevWord = currentIndex > 0 ? filteredWords[currentIndex - 1] : null;

    [nextWord, prevWord].forEach(w => {
      if (w && w.primary_audio) {
        const audioUrl = w.primary_audio.startsWith('http') || w.primary_audio.startsWith('/')
          ? w.primary_audio
          : w.primary_audio.startsWith('media/')
          ? `/${w.primary_audio}`
          : `/media/sound/${w.primary_audio}`;
        const audio = new Audio();
        audio.preload = 'auto';
        audio.src = audioUrl;
      }
    });
  }, [selectedWord, currentIndex, filteredWords]);

  // Global & Modal Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA';

      if (e.key === 'Escape' && isSettingsOpen) {
        e.preventDefault();
        setIsSettingsOpen(false);
        return;
      }

      // Global search shortcut '/'
      if (e.key === '/' && !selectedWord && !isSettingsOpen && !isInput) {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      // Modal Shortcuts
      if (selectedWord && !isSettingsOpen && !isInput) {
        if (e.key === 'Escape') {
          setSelectedWord(null);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          handlePrevCard();
        } else if (e.key === 'ArrowRight' || (e.key === 'Enter' && activeTab === 'card')) {
          e.preventDefault();
          handleStepForward(e.shiftKey);
        } else if (e.key === 'ArrowUp' && activeTab === 'card' && imageVariants.length > 1) {
          e.preventDefault();
          handlePrevVariant();
        } else if (e.key === 'ArrowDown' && activeTab === 'card' && imageVariants.length > 1) {
          e.preventDefault();
          handleNextVariant();
        } else if (e.code === 'Space' || e.key === 'p' || e.key === 'P') {
          e.preventDefault();
          playWordAudio(selectedWord.primary_audio, selectedWord.english);
        } else if (e.key === 'd' || e.key === 'D') {
          e.preventDefault();
          handleSpeakDialogue();
        } else if (e.key === 'a' || e.key === 'A') {
          e.preventDefault();
          playPop();
          setAutoPlayAudio(prev => !prev);
        } else if (e.key === 'r' || e.key === 'R') {
          e.preventDefault();
          handleNextRandomCard();
        } else if (e.key === 's' || e.key === 'S') {
          e.preventDefault();
          playPop();
          setIsSettingsOpen(true);
        } else if ((e.key === 'h' || e.key === 'H') && displaySettings.cardLayoutStyle === 'floating') {
          e.preventDefault();
          handleToggleFloatingText();
        } else if (e.key === '1') {
          e.preventDefault();
          playPop();
          setActiveTab('card');
        } else if (e.key === '2') {
          e.preventDefault();
          playPop();
          setActiveTab('practice');
        } else if (e.key === '3') {
          e.preventDefault();
          playPop();
          setActiveTab('audio');
        } else if (e.key === 'q' || e.key === 'Q') {
          e.preventDefault();
          playPop();
          setActiveTab('practice');
          if (!quizMode) {
            setQuizMode(true);
            setRevealedHints(1);
          } else if (revealedHints < 3) {
            setRevealedHints(h => h + 1);
          } else {
            setQuizMode(false);
            setRevealedHints(3);
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    selectedWord,
    isSettingsOpen,
    activeTab,
    hideFloatingText,
    imageVariants.length,
    currentIndex,
    filteredWords,
    autoPlayAudio,
    quizMode,
    revealedHints,
    displaySettings.cardLayoutStyle,
    displaySettings.autoHideWordOnFlip
  ]);

  // Build dynamic voice entries for the Audio Dictionary tab
  const audioVoiceEntries = useMemo(() => {
    if (!selectedWord) return [];
    const suite = selectedWord.audio_suite || {};
    const entries: Array<{
      key: string;
      path: string;
      meta: VoiceMeta;
      fallbackText: string;
    }> = [];

    const orderedKeys = [
      ...Object.keys(KNOWN_VOICE_META).filter(k => Boolean(suite[k])),
      ...Object.keys(suite).filter(k => k !== 'janakute' && !KNOWN_VOICE_META[k] && Boolean(suite[k]))
    ];

    orderedKeys.forEach(key => {
      const path = suite[key];
      if (!path) return;
      const meta = KNOWN_VOICE_META[key] || {
        label: key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, ' '),
        region: 'EN',
        badge: `edge-tts · ${key}`,
        roleEn: 'Recorded Voice',
        roleJa: '録音音声',
        fallbackLang: 'en' as const
      };
      entries.push({
        key,
        path,
        meta,
        fallbackText:
          meta.fallbackLang === 'ja'
            ? selectedWord.ja_hiragana || selectedWord.ja_kanji || selectedWord.english
            : selectedWord.english
      });
    });

    // If audio_suite wasn't populated but primary_audio exists, expose it cleanly
    if (entries.length === 0 && selectedWord.primary_audio) {
      entries.push({
        key: 'primary',
        path: selectedWord.primary_audio,
        meta: {
          label: 'Primary Voice',
          region: 'EN',
          badge: 'Primary Audio',
          roleEn: 'English Pronunciation',
          roleJa: '英語発音',
          fallbackLang: 'en'
        },
        fallbackText: selectedWord.english
      });
    }

    return entries;
  }, [selectedWord]);

  const upcomingSlotsForWord = useMemo(() => {
    const existingKeys = new Set(audioVoiceEntries.map(v => v.key));
    return UPCOMING_VOICE_SLOTS.filter(slot => !existingKeys.has(slot.key));
  }, [audioVoiceEntries]);

  return (
    <div className="max-w-7xl mx-auto px-4 py-6">
      {/* Header bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button
            onClick={() => { playPop(); exitToHub(); }}
            className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors border border-slate-200/50 dark:border-slate-700 shrink-0 cursor-pointer"
            title={t('Return to Hub', 'ホームに戻る')}
          >
            <ArrowLeft size={20} />
          </button>
          <div className="min-w-0 flex-1">
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2 min-w-0">
              <span className="truncate">{t('Interactive Picture Dictionary', 'ピクチャーディクショナリー')}</span>
              <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 shrink-0 whitespace-nowrap">
                {activeGrade}
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate">
              {t(
                'Tap any flashcard to enlarge, hear pronunciation, and open dialogue or audio tools.',
                <>カードをタップして<ruby>拡大<rt>かくだい</rt></ruby>、<ruby>発音<rt>はつおん</rt></ruby>や<ruby>対話<rt>たいわ</rt></ruby><ruby>練習<rt>れんしゅう</rt></ruby>をしよう！</>
              )}
            </p>
          </div>
        </div>

        {/* Right Controls: Display Settings, Random Button, Search */}
        <div className="flex items-center gap-2 w-full md:w-auto shrink-0 flex-nowrap">
          {/* Display Settings Button */}
          <button
            onClick={() => { playPop(); setIsSettingsOpen(true); }}
            className="relative px-3 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer shadow-xs active:scale-95 shrink-0 whitespace-nowrap"
            title={t('Display Settings (4-Line, Katakana, Furigana)', '表示設定（4線・カタカナ・ふりがな）')}
          >
            <Settings size={14} className="shrink-0" />
            <span className="hidden sm:inline">{t('Display', <><ruby>表示設定<rt>ひょうじせってい</rt></ruby></>)}</span>
            {hasCustomSettings && (
              <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
            )}
          </button>

          {/* Random Word Pick Button */}
          <button
            onClick={handlePickRandomWord}
            disabled={filteredWords.length === 0}
            className="px-3 py-2 rounded-xl bg-purple-100 dark:bg-purple-950/70 hover:bg-purple-200 dark:hover:bg-purple-900/80 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer shadow-xs active:scale-95 shrink-0 whitespace-nowrap"
            title={t('Pick a random word from this unit (R)', 'ランダムに単語を選ぶ (R)')}
          >
            <Shuffle size={14} className="shrink-0" />
            <span className="hidden sm:inline">{t('Random', 'ランダム')}</span>
          </button>

          {/* Search box with '/' shortcut indicator */}
          <div className="relative flex-1 min-w-[140px] md:w-52 lg:w-60">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder={t('Search words... [/]', '単語を検索... [/]')}
              className="w-full pl-9 pr-8 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs transition-colors"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* A-Z Quick Jump Alphabet Ribbon & Word Count Badge */}
      <div className="flex items-center justify-between gap-2 mb-5 flex-nowrap">
        <div className="flex items-center gap-1 overflow-x-auto py-1 flex-1 min-w-0 no-scrollbar">
          <button
            onClick={() => { playPop(); setSelectedLetter('ALL'); }}
            className={`px-3 py-1 rounded-xl text-xs font-black transition-all shrink-0 cursor-pointer whitespace-nowrap ${
              selectedLetter === 'ALL'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
            }`}
          >
            {t('ALL', 'すべて')} ({filteredWords.length})
          </button>
          {availableLetters.map(letter => {
            const count = filteredWords.filter(w => (w.english || '').toUpperCase().startsWith(letter)).length;
            const isSelected = selectedLetter === letter;
            return (
              <button
                key={letter}
                onClick={() => { playPop(); setSelectedLetter(isSelected ? 'ALL' : letter); }}
                className={`min-w-[28px] h-7 px-1.5 rounded-lg text-xs font-black transition-all shrink-0 cursor-pointer flex items-center justify-center ${
                  isSelected
                    ? 'bg-blue-600 text-white shadow-xs scale-105'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
                }`}
                title={`${letter} (${count})`}
              >
                {letter}
              </button>
            );
          })}
        </div>

        {/* Glyph Style Controls (shown contextually for Alphabet / Numbers) */}
        {displayedWords.some(w => (w.category === '16_alphabet' || w.part_of_speech === 'alphabet') && Boolean(getLetterValue(w.english))) && (
          <LetterGuideModeToggle compact />
        )}
        {displayedWords.some(w => Boolean(getNumberValue(w.english))) && (
          <NumberColorModeToggle compact />
        )}

        {/* Counter Badge */}
        <span className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400 shrink-0 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60 whitespace-nowrap">
          {displayedWords.length} / {filteredWords.length} {t('words', '語')}
        </span>
      </div>

      {/* Vocabulary Cards Grid - Optimized with content-visibility: auto */}
      {displayedWords.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-12 text-center border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-5xl mb-3 inline-block">🔍</span>
          <h3 className="text-lg font-black text-slate-800 dark:text-slate-200 mb-1">
            {t('No matching words found', '一致する単語が見つかりません')}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t('Try changing your search query or switching units above.', '検索キーワードを変更するか、上の単元を切り替えてみてください。')}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
          {displayedWords.map(word => (
            <div
              key={word.id}
              onClick={() => handleOpenModal(word)}
              style={{ contentVisibility: 'auto', containIntrinsicSize: '200px 180px' }}
              className="bg-white dark:bg-slate-800/90 rounded-2xl p-2 sm:p-2.5 border-2 border-slate-200 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-500 shadow-xs hover:shadow-lg transition-all cursor-pointer flex flex-col items-center text-center group"
            >
              {/* Card Artwork: Mounted physical flashcard canvas */}
              <div className="w-full aspect-[4/3] mb-2 flex items-center justify-center overflow-hidden rounded-xl bg-white shadow-xs dark:shadow-md dark:shadow-black/40 border border-slate-200/80 dark:border-slate-700 p-1.5 group-hover:border-blue-300 dark:group-hover:border-blue-500 transition-all">
                <CardDisplay
                  word={word}
                  grade={activeGrade}
                  variant={isUpperGrade && displaySettings.englishStyle === 'fourLine' ? 'full' : 'illust'}
                  handwritingMode={displaySettings.handwritingMode}
                  className="max-w-full max-h-full object-contain transition-transform duration-200 group-hover:scale-105"
                />
              </div>

              {/* English & Pronunciation */}
              <div className="w-full flex items-center justify-between gap-1 px-1 mb-1">
                <span className="text-sm font-black text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors truncate">
                  {word.english}
                </span>
                <AudioButton soundFile={word.primary_audio} fallbackText={word.english} size="sm" />
              </div>

              {/* Japanese Translation */}
              <div className="text-xs w-full text-left px-1">
                <RubyText
                  ruby={word.ruby}
                  kanji={word.ja_kanji}
                  hiragana={word.ja_hiragana}
                  mode={displaySettings.japaneseMode}
                  className="text-xs font-bold text-slate-600 dark:text-slate-300"
                  rtClassName="font-bold text-sky-600 dark:text-sky-400 select-none"
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal: Classroom Choral Flashcard Drill (3-Tab Projector / iPad Cinema View) */}
      {selectedWord && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 lg:p-6 animate-in fade-in duration-150 select-none"
          onClick={() => setSelectedWord(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-3xl w-[98vw] max-w-[1600px] h-[94dvh] max-h-[960px] shadow-2xl border-2 sm:border-4 border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden text-slate-900 dark:text-slate-100 relative animate-in zoom-in-95 duration-150"
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Top Bar (Zero-Shift Bilingual Header) */}
            <div className="w-full h-14 px-3 sm:px-5 flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 shrink-0 bg-slate-50/80 dark:bg-slate-900/90 gap-2 sm:gap-3">
              {/* Left: Previous / Next Card Navigation & Category */}
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  onClick={handlePrevCard}
                  disabled={currentIndex <= 0}
                  className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed text-slate-700 dark:text-slate-200 flex items-center justify-center transition-all border border-slate-200 dark:border-slate-700 shadow-xs cursor-pointer active:scale-95"
                  title="Previous Card (← Arrow)"
                >
                  <ChevronLeft size={20} />
                </button>
                <span className="text-xs font-black text-slate-500 dark:text-slate-400 min-w-[54px] text-center font-mono">
                  {currentIndex >= 0 ? `${currentIndex + 1} / ${filteredWords.length}` : ''}
                </span>
                <button
                  onClick={handleNextCard}
                  disabled={currentIndex >= filteredWords.length - 1}
                  className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed text-slate-700 dark:text-slate-200 flex items-center justify-center transition-all border border-slate-200 dark:border-slate-700 shadow-xs cursor-pointer active:scale-95"
                  title="Next Card (→ Arrow)"
                >
                  <ChevronRight size={20} />
                </button>

                {selectedWord.category && (
                  <span className="hidden xl:inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 ml-1 capitalize truncate max-w-[130px]">
                    {selectedWord.category.replace(/_/g, ' ')}
                  </span>
                )}
              </div>

              {/* Center: Equal-Width 3-Tab Switcher (Card / Practice / Audio) */}
              <div className="grid grid-cols-3 bg-slate-200/75 dark:bg-slate-800 p-1 rounded-xl border border-slate-300/60 dark:border-slate-700 shrink-0 w-[240px] sm:w-[340px]">
                <button
                  onClick={() => { playPop(); setActiveTab('card'); }}
                  className={`px-2 sm:px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    activeTab === 'card'
                      ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                  title={t('Flashcard View (1)', 'カード表示 (1)')}
                >
                  <ImageIcon size={14} className="shrink-0" />
                  <span className="truncate">{t('Card', 'カード')}</span>
                </button>

                <button
                  onClick={() => { playPop(); setActiveTab('practice'); }}
                  className={`px-2 sm:px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    activeTab === 'practice'
                      ? 'bg-white dark:bg-slate-700 text-amber-600 dark:text-amber-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                  title={t('Target Dialogue & 3-Hint Clues (2)', '対話と3ヒント (2)')}
                >
                  <Sparkles size={14} className="shrink-0" />
                  <span className="truncate">{t('Practice', 'れんしゅう')}</span>
                </button>

                <button
                  onClick={() => { playPop(); setActiveTab('audio'); }}
                  className={`px-2 sm:px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    activeTab === 'audio'
                      ? 'bg-white dark:bg-slate-700 text-sky-600 dark:text-sky-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                  title={t('Audio Dictionary & Voices (3)', '音声ディクショナリー (3)')}
                >
                  <Headphones size={14} className="shrink-0" />
                  <span className="truncate">{t('Audio', 'おんせい')}</span>
                </button>
              </div>

              {/* Right: Quick Tools (Glyph Controls, Auto-Play, Random, Settings, Close) */}
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-nowrap">
                {(selectedWord.category === '16_alphabet' || selectedWord.part_of_speech === 'alphabet') &&
                  Boolean(getLetterValue(selectedWord.english)) && <LetterGuideModeToggle compact />}
                {Boolean(getNumberValue(selectedWord.english)) && <NumberColorModeToggle compact />}

                {/* Quick Pronounce Button (replaces bulky inline circle on Card tab) */}
                <button
                  onClick={() => playWordAudio(selectedWord.primary_audio, selectedWord.english)}
                  className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all border shadow-xs cursor-pointer active:scale-95 ${
                    isPlayingWord
                      ? 'bg-sky-500 text-white border-sky-600 ring-2 ring-sky-300/70 animate-pulse'
                      : 'bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/70 text-sky-600 dark:text-sky-300 border-sky-200 dark:border-sky-800'
                  }`}
                  title={t('Listen to pronunciation (Space)', '発音を聴く (Space)')}
                >
                  <Volume2 size={17} />
                </button>

                {/* Auto-Play Toggle (Choral Drill Mode) */}
                <button
                  onClick={() => { playPop(); setAutoPlayAudio(!autoPlayAudio); }}
                  className={`px-2.5 py-1.5 rounded-xl border text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                    autoPlayAudio
                      ? 'bg-amber-400 text-slate-950 border-amber-500 shadow-xs'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                  title={t('Toggle auto-pronounce on card flip (A)', 'カード切替時に自動で発音 (A)')}
                >
                  <span className="hidden lg:inline">{t('Auto-Play', '自動再生')}</span>
                  <span className="lg:hidden">{t('Auto', '自動')}</span>
                  <span className="text-[10px] font-mono px-1 rounded bg-black/10 dark:bg-white/10">
                    {autoPlayAudio ? 'ON' : 'OFF'}
                  </span>
                </button>

                {/* Random Next Card Button */}
                <button
                  onClick={handleNextRandomCard}
                  className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-all border border-slate-200 dark:border-slate-700 shadow-xs cursor-pointer active:scale-95"
                  title={t('Jump to random card (R)', 'ランダムなカードに飛ぶ (R)')}
                >
                  <Shuffle size={16} />
                </button>

                {/* Display Settings Gear Button */}
                <button
                  onClick={() => { playPop(); setIsSettingsOpen(true); }}
                  className="relative w-9 h-9 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-all border border-slate-200 dark:border-slate-700 shadow-xs cursor-pointer active:scale-95"
                  title={t('Display Settings (S)', '表示設定 (S)')}
                >
                  <Settings size={17} />
                  {hasCustomSettings && (
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-blue-500" />
                  )}
                </button>

                {/* Close Button */}
                <button
                  onClick={() => { playPop(); setSelectedWord(null); }}
                  className="w-9 h-9 rounded-full bg-slate-200/80 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer shrink-0 ml-0.5"
                  title="Close (Esc)"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* ============================================================= */}
            {/* TAB 1: CLEAN FLASHCARD VIEW (Strip/Floating x Top/Bottom)      */}
            {/* ============================================================= */}
            {activeTab === 'card' && (() => {
              const isFloating = displaySettings.cardLayoutStyle === 'floating';
              const isTop = displaySettings.cardTextPosition === 'top';
              const pronounceCurrent = () => playWordAudio(selectedWord.primary_audio, selectedWord.english);

              const variantSwitcherPill = imageVariants.length > 1 && (
                <div
                  onClick={e => e.stopPropagation()}
                  className={`absolute z-20 flex items-center gap-1 px-1.5 py-1 rounded-xl bg-white/90 dark:bg-slate-800/90 backdrop-blur-md border border-slate-200/90 dark:border-slate-700 shadow-md ${
                    isFloating && isTop
                      ? 'bottom-4 sm:bottom-5 left-1/2 -translate-x-1/2'
                      : isFloating
                        ? 'top-4 sm:top-5 left-4 sm:left-6'
                        : 'top-3 sm:top-4 left-4 sm:left-6'
                  }`}
                  title={t('Cycle image varieties (↑ / ↓)', 'イラストの種類を切替 (↑ / ↓)')}
                >
                  <button
                    type="button"
                    onClick={handlePrevVariant}
                    className="w-6 h-6 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors cursor-pointer active:scale-90"
                    title={t('Previous image variety (↑)', '前のイラスト (↑)')}
                    aria-label={t('Previous image variety', '前のイラスト')}
                  >
                    <ChevronUp size={15} />
                  </button>
                  <div className="flex items-center gap-1.5 px-1 text-xs font-black text-slate-700 dark:text-slate-200 select-none">
                    {!(isFloating && hideFloatingText) && activeVariant && (
                      <span className="max-w-[140px] sm:max-w-[200px] truncate">
                        {activeVariant.isDefault
                          ? t('Default', <><ruby>基本<rt>きほん</rt></ruby></>)
                          : activeVariant.label || activeVariant.label_ja
                            ? t(
                                activeVariant.label || activeVariant.label_ja || '',
                                activeVariant.label_ja || activeVariant.label || ''
                              )
                            : t('Variety', 'バリエーション')}
                      </span>
                    )}
                    <span className="text-[11px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700/80 text-slate-600 dark:text-slate-300 tabular-nums">
                      {safeVariantIndex + 1} / {imageVariants.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleNextVariant}
                    className="w-6 h-6 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors cursor-pointer active:scale-90"
                    title={t('Next image variety (↓)', '次のイラスト (↓)')}
                    aria-label={t('Next image variety', '次のイラスト')}
                  >
                    <ChevronDown size={15} />
                  </button>
                </div>
              );

              const wordBannerContent = (
                <div
                  onClick={pronounceCurrent}
                  role="button"
                  tabIndex={0}
                  title={t('Click to hear pronunciation (Space)', 'クリックして発音を聴く (Space)')}
                  className={`w-full flex items-center justify-between gap-4 sm:gap-6 lg:gap-8 cursor-pointer group transition-colors ${
                    isFloating
                      ? 'bg-white/90 dark:bg-slate-900/88 backdrop-blur-md rounded-2xl sm:rounded-3xl px-5 sm:px-8 py-3.5 sm:py-4.5 border border-slate-200/95 dark:border-slate-700/90 shadow-2xl hover:bg-white dark:hover:bg-slate-900'
                      : `bg-white dark:bg-slate-900 px-5 sm:px-8 lg:px-10 py-3.5 sm:py-4.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/50 ${
                          isTop
                            ? 'border-b border-slate-200 dark:border-slate-800'
                            : 'border-t border-slate-200 dark:border-slate-800'
                        }`
                  }`}
                >
                  {/* English Word (Plain Auto-Fit OR Wide 4-Line Notebook Guide) + Optional Katakana — always centered */}
                  <div className="flex-1 min-w-0 flex flex-col items-center text-center">
                    {displaySettings.englishStyle === 'fourLine' ? (
                      <div className="w-full">
                        <FourLineNotebookGuide
                          word={selectedWord.english}
                          mode={displaySettings.handwritingMode}
                          wide
                          className="w-full h-[68px] sm:h-[78px]"
                        />
                      </div>
                    ) : (
                      <AutoFitVocabText
                        text={selectedWord.english}
                        maxPx={62}
                        minPx={24}
                        maxLines="auto"
                        className="font-black text-slate-900 dark:text-white tracking-tight text-center group-hover:text-blue-700 dark:group-hover:text-blue-300 transition-colors"
                      />
                    )}

                    {displaySettings.showKatakana && selectedWord.en_katakana && (
                      <div className="text-sm sm:text-base font-bold text-slate-400 dark:text-slate-400 mt-1.5 font-mono truncate text-center w-full">
                        [{selectedWord.en_katakana}]
                      </div>
                    )}
                  </div>

                  {/* Vertical Divider */}
                  <div className="w-px self-stretch bg-slate-200 dark:bg-slate-700/80 shrink-0" />

                  {/* Japanese Meaning */}
                  <div className="shrink-0 max-w-[38%] text-right">
                    <RubyText
                      ruby={selectedWord.ruby}
                      kanji={selectedWord.ja_kanji}
                      hiragana={selectedWord.ja_hiragana}
                      mode={displaySettings.japaneseMode}
                      className="text-2xl sm:text-3xl lg:text-4xl font-black text-slate-800 dark:text-slate-100 leading-tight justify-end"
                      rtClassName="font-bold text-sky-600 dark:text-sky-400"
                    />
                  </div>
                </div>
              );

              const navChevrons = (
                <>
                  <button
                    onClick={handlePrevCard}
                    disabled={currentIndex <= 0}
                    className="hidden md:flex absolute left-3 lg:left-6 top-1/2 -translate-y-1/2 w-11 h-11 lg:w-13 lg:h-13 rounded-2xl bg-white/90 dark:bg-slate-800/90 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-0 disabled:pointer-events-none text-slate-700 dark:text-slate-200 items-center justify-center transition-all shadow-lg border border-slate-200/80 dark:border-slate-700 cursor-pointer z-20 hover:scale-105 active:scale-95"
                    title={t('Previous Card (←)', '前のカード (←)')}
                  >
                    <ChevronLeft size={28} />
                  </button>
                  <button
                    onClick={handleNextCard}
                    disabled={currentIndex >= filteredWords.length - 1}
                    className="hidden md:flex absolute right-3 lg:right-6 top-1/2 -translate-y-1/2 w-11 h-11 lg:w-13 lg:h-13 rounded-2xl bg-white/90 dark:bg-slate-800/90 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-0 disabled:pointer-events-none text-slate-700 dark:text-slate-200 items-center justify-center transition-all shadow-lg border border-slate-200/80 dark:border-slate-700 cursor-pointer z-20 hover:scale-105 active:scale-95"
                    title={
                      isFloating && hideFloatingText
                        ? t('Skip to Next Card (Shift + →)', '次のカードへスキップ (Shift + →)')
                        : t('Next Card (→ / Enter)', '次のカード (→ / Enter)')
                    }
                  >
                    <ChevronRight size={28} />
                  </button>
                </>
              );

              if (isFloating) {
                return (
                  <div className="flex-1 min-h-0 relative bg-white dark:bg-slate-950 overflow-hidden flex items-center justify-center p-4 sm:p-6 lg:p-8">
                    {navChevrons}
                    {variantSwitcherPill}

                    {/* 1-Tap Picture Only / Reveal Word Drill Toggle (avoids floating bar & bottom-right textbook badge) */}
                    <button
                      onClick={handleToggleFloatingText}
                      className={`absolute z-20 px-3 py-1.5 rounded-xl border text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer shadow-md active:scale-95 ${
                        isTop ? 'left-4 sm:left-6 bottom-4 sm:bottom-5' : 'right-4 sm:right-6 top-4 sm:top-5'
                      } ${
                        hideFloatingText
                          ? 'bg-blue-600 text-white border-blue-700 hover:bg-blue-700'
                          : 'bg-white/90 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-700'
                      }`}
                      title={
                        hideFloatingText
                          ? t('Reveal Word (→ / Enter / H)', '文字を見せる (→ / Enter / H)')
                          : t('Hide word for flashcard drills (H)', '文字を隠す (H)')
                      }
                    >
                      {hideFloatingText ? <Eye size={14} /> : <EyeOff size={14} />}
                      <span>
                        {hideFloatingText
                          ? t('Reveal Word', <><ruby>文字<rt>もじ</rt></ruby>を<ruby>見<rt>み</rt></ruby>せる</>)
                          : t('Picture Only', <>イラストのみ</>)}
                      </span>
                    </button>

                    {/* Full-Bleed Artwork Canvas (tap artwork to pronounce) */}
                    <div
                      onClick={pronounceCurrent}
                      className="w-full h-full flex items-center justify-center cursor-pointer"
                      title={t('Click to hear pronunciation (Space)', 'クリックして発音を聴く (Space)')}
                    >
                      <CardDisplay
                        word={selectedWord}
                        grade={activeGrade}
                        variant="illust"
                        adaptiveDark
                        overrideImage={activeOverrideImage}
                        className="max-w-full max-h-full object-contain rounded-2xl"
                      />
                    </div>

                    {/* Floating Frosted Word Pill (Top or Bottom) */}
                    {!hideFloatingText && (
                      <div
                        className={`absolute left-4 right-4 sm:left-8 sm:right-8 max-w-5xl mx-auto z-20 animate-in fade-in duration-150 ${
                          isTop ? 'top-4 sm:top-5' : 'bottom-4 sm:bottom-5'
                        }`}
                      >
                        {wordBannerContent}
                      </div>
                    )}
                  </div>
                );
              }

              // Typography Strip Layout (Top Bar or Bottom Bar)
              return (
                <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                  {isTop && <div className="shrink-0">{wordBannerContent}</div>}

                  {/* Full-Width Artwork Stage */}
                  <div className="flex-1 min-h-0 flex items-center justify-center p-3 sm:p-5 lg:p-6 bg-slate-100/70 dark:bg-slate-950/80 overflow-hidden relative">
                    {navChevrons}
                    {variantSwitcherPill}
                    <div
                      onClick={pronounceCurrent}
                      title={t('Click to hear pronunciation (Space)', 'クリックして発音を聴く (Space)')}
                      className="w-full h-full max-w-5xl rounded-3xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700/80 shadow-xl p-2 sm:p-4 lg:p-5 flex items-center justify-center overflow-hidden transition-all cursor-pointer"
                    >
                      <CardDisplay
                        word={selectedWord}
                        grade={activeGrade}
                        variant="illust"
                        adaptiveDark
                        overrideImage={activeOverrideImage}
                        className="max-w-full max-h-full object-contain rounded-2xl"
                      />
                    </div>
                  </div>

                  {!isTop && <div className="shrink-0">{wordBannerContent}</div>}
                </div>
              );
            })()}

            {/* ============================================================= */}
            {/* TAB 2: PRACTICE (Target Dialogue & 3-Hint Clues Preview)      */}
            {/* ============================================================= */}
            {activeTab === 'practice' && (
              <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 lg:p-8 bg-slate-50/70 dark:bg-slate-950/60">
                <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6 h-full items-start">
                  {/* Left Column: Word Context + Target Dialogue */}
                  <div className="flex flex-col gap-4">
                    {/* Compact Word Header */}
                    <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-4">
                      <div className="w-20 h-16 rounded-xl bg-white border border-slate-200 dark:border-slate-700 p-1 flex items-center justify-center shrink-0 overflow-hidden">
                        <CardDisplay
                          word={selectedWord}
                          grade={activeGrade}
                          variant="illust"
                          className="max-w-full max-h-full object-contain"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <AutoFitVocabText
                          text={selectedWord.english}
                          maxPx={30}
                          minPx={18}
                          maxLines={1}
                          className="font-black text-slate-900 dark:text-white tracking-tight"
                        />
                        <div className="mt-1">
                          <RubyText
                            ruby={selectedWord.ruby}
                            kanji={selectedWord.ja_kanji}
                            hiragana={selectedWord.ja_hiragana}
                            mode={displaySettings.japaneseMode}
                            className="text-base font-bold text-slate-600 dark:text-slate-300"
                            rtClassName="font-bold text-sky-600 dark:text-sky-400"
                          />
                        </div>
                      </div>
                      <AudioButton
                        soundFile={selectedWord.primary_audio}
                        fallbackText={selectedWord.english}
                        size="md"
                        className="shrink-0"
                      />
                    </div>

                    {/* Target Dialogue Box */}
                    {selectedWord.target_dialogues && selectedWord.target_dialogues.length > 0 ? (
                      <div className="bg-blue-50/90 dark:bg-blue-950/40 rounded-3xl p-5 sm:p-6 border border-blue-200 dark:border-blue-900/60 shadow-xs">
                        <div className="flex items-center justify-between gap-2 text-blue-800 dark:text-blue-300 text-xs sm:text-sm font-black uppercase tracking-wider mb-4">
                          <div className="flex items-center gap-2">
                            <Sparkles size={16} />
                            <span>
                              {t(
                                'Target Dialogue (Class Practice)',
                                <>クラス<ruby>目標対話<rt>もくひょうたいわ</rt></ruby></>
                              )}
                            </span>
                          </div>
                          <button
                            onClick={() => handleSpeakDialogue()}
                            className="px-3 py-1.5 rounded-xl bg-blue-200/80 hover:bg-blue-300 dark:bg-blue-900/80 dark:hover:bg-blue-800 text-blue-900 dark:text-blue-100 flex items-center gap-1.5 text-xs font-black cursor-pointer transition-all active:scale-95 shrink-0"
                            title={t('Listen to full dialogue (D)', '対話全体を聴く (D)')}
                          >
                            <Volume2 size={14} className={speakingText ? 'animate-pulse text-amber-500' : ''} />
                            <span>{t('Play Both', <><ruby>対話再生<rt>たいわさいせい</rt></ruby></>)}</span>
                          </button>
                        </div>

                        <div className="space-y-3">
                          {selectedWord.target_dialogues.map((dialogue, idx) => (
                            <div key={idx} className="space-y-2.5">
                              {/* Question Row */}
                              <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/85 dark:bg-blue-900/30 border border-blue-100 dark:border-blue-800/40">
                                <p className="text-base sm:text-lg lg:text-xl font-bold text-blue-950 dark:text-blue-100 leading-snug flex-1">
                                  {dialogue.question}
                                </p>
                                <button
                                  onClick={() => handleSpeakSentence(dialogue.question)}
                                  className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-800/80 hover:bg-blue-200 dark:hover:bg-blue-700 text-blue-700 dark:text-blue-200 flex items-center justify-center shrink-0 cursor-pointer transition-all active:scale-95"
                                  title="Listen to question"
                                >
                                  <Volume2 size={16} className={speakingText === dialogue.question ? 'animate-pulse text-amber-500' : ''} />
                                </button>
                              </div>

                              {/* Answer Row */}
                              <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/85 dark:bg-blue-900/30 border border-blue-100 dark:border-blue-800/40">
                                <p className="text-base sm:text-lg lg:text-xl font-black text-blue-700 dark:text-blue-300 leading-snug flex-1">
                                  {dialogue.answer}
                                </p>
                                <button
                                  onClick={() => handleSpeakSentence(dialogue.answer)}
                                  className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-800/80 hover:bg-blue-200 dark:hover:bg-blue-700 text-blue-700 dark:text-blue-200 flex items-center justify-center shrink-0 cursor-pointer transition-all active:scale-95"
                                  title="Listen to answer"
                                >
                                  <Volume2 size={16} className={speakingText === dialogue.answer ? 'animate-pulse text-amber-500' : ''} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500 dark:text-slate-400">
                        {t(
                          'No target dialogue is attached to this word yet.',
                          <>この<ruby>単語<rt>たんご</rt></ruby>の<ruby>目標対話<rt>もくひょうたいわ</rt></ruby>はまだありません。</>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Right Column: 3-Hint Clues Preview & Quiz Mode */}
                  <div>
                    {(() => {
                      void isHintsBankLoaded;
                      const pools = getCluePoolsForWord(selectedWord);
                      const h1 = pools.pool1[0]?.en || selectedWord.three_hints?.category_hint || '';
                      const h2 = pools.pool2[0]?.en || selectedWord.three_hints?.feature_hint || '';
                      const h3 = pools.pool3[0]?.en || selectedWord.three_hints?.letter_hint || '';

                      if (!h1 && !h2 && !h3) {
                        return (
                          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500 dark:text-slate-400">
                            {t(
                              'No 3-hint clues are available for this word yet.',
                              <>この<ruby>単語<rt>たんご</rt></ruby>の3ヒントはまだありません。</>
                            )}
                          </div>
                        );
                      }

                      return (
                        <div className="bg-amber-50/90 dark:bg-amber-950/30 rounded-3xl p-5 sm:p-6 border border-amber-200 dark:border-amber-900/60 shadow-xs space-y-3.5">
                          <div className="flex items-center justify-between gap-2 text-amber-900 dark:text-amber-300 text-xs sm:text-sm font-black uppercase tracking-wider">
                            <div className="flex items-center gap-2">
                              <span>
                                💡 {t('3-Hint Clues Preview', <>3ヒント<ruby>手<rt>て</rt></ruby>がかりプレビュー</>)}
                              </span>
                            </div>
                            <button
                              onClick={() => {
                                playPop();
                                setQuizMode(!quizMode);
                                setRevealedHints(1);
                              }}
                              className={`px-3 py-1.5 rounded-xl border text-xs font-black cursor-pointer transition-all flex items-center gap-1.5 shrink-0 ${
                                quizMode
                                  ? 'bg-amber-400 text-amber-950 border-amber-500 shadow-xs'
                                  : 'bg-amber-100/80 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800 hover:bg-amber-200'
                              }`}
                              title={t('Toggle 1-by-1 quiz reveal mode (Q)', '1つずつめくるクイズモード (Q)')}
                            >
                              <span>{quizMode ? t('🎯 Quiz ON', '🎯 クイズ中') : t('Quiz Mode', 'クイズモード')}</span>
                            </button>
                          </div>

                          {/* Hint 1 */}
                          <div className="p-3.5 rounded-2xl bg-white/80 dark:bg-amber-950/40 border border-amber-200/70 dark:border-amber-800/50">
                            <p className="text-sm sm:text-base lg:text-lg text-slate-800 dark:text-amber-100 font-semibold leading-snug">
                              <strong className="text-amber-700 dark:text-amber-300 mr-2">1.</strong>
                              {renderHintText(h1)}
                            </p>
                          </div>

                          {/* Hint 2 */}
                          {quizMode && revealedHints < 2 ? (
                            <button
                              onClick={() => { playPop(); setRevealedHints(2); }}
                              className="w-full py-3.5 px-4 rounded-2xl bg-amber-200/60 hover:bg-amber-200 dark:bg-amber-900/50 dark:hover:bg-amber-900/80 text-amber-900 dark:text-amber-200 font-black text-sm flex items-center justify-center gap-2 transition-all cursor-pointer border-2 border-dashed border-amber-300 dark:border-amber-700"
                            >
                              <HelpCircle size={16} />
                              <span>{t('Tap to reveal Hint 2...', 'タップしてヒント2を見る...')}</span>
                            </button>
                          ) : (
                            <div className="p-3.5 rounded-2xl bg-white/80 dark:bg-amber-950/40 border border-amber-200/70 dark:border-amber-800/50">
                              <p className="text-sm sm:text-base lg:text-lg text-slate-800 dark:text-amber-100 font-semibold leading-snug">
                                <strong className="text-amber-700 dark:text-amber-300 mr-2">2.</strong>
                                {renderHintText(h2)}
                              </p>
                            </div>
                          )}

                          {/* Hint 3 */}
                          {quizMode && revealedHints < 3 ? (
                            <button
                              onClick={() => { playPop(); setRevealedHints(3); }}
                              className="w-full py-3.5 px-4 rounded-2xl bg-amber-200/60 hover:bg-amber-200 dark:bg-amber-900/50 dark:hover:bg-amber-900/80 text-amber-900 dark:text-amber-200 font-black text-sm flex items-center justify-center gap-2 transition-all cursor-pointer border-2 border-dashed border-amber-300 dark:border-amber-700"
                            >
                              <HelpCircle size={16} />
                              <span>
                                {t(
                                  'Tap to reveal Hint 3 (First Letter)...',
                                  <>タップしてヒント3（<ruby>頭文字<rt>かしらもじ</rt></ruby>）を<ruby>見<rt>み</rt></ruby>る...</>
                                )}
                              </span>
                            </button>
                          ) : (
                            <div className="p-3.5 rounded-2xl bg-white/80 dark:bg-amber-950/40 border border-amber-200/70 dark:border-amber-800/50">
                              <p className="text-sm sm:text-base lg:text-lg text-slate-800 dark:text-amber-100 font-semibold leading-snug">
                                <strong className="text-amber-700 dark:text-amber-300 mr-2">3.</strong>
                                {renderHintText(h3)}
                              </p>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>
            )}

            {/* ============================================================= */}
            {/* TAB 3: AUDIO DICTIONARY (Multi-Voice edge-tts Showcase)       */}
            {/* ============================================================= */}
            {activeTab === 'audio' && (
              <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 lg:p-8 bg-slate-50/70 dark:bg-slate-950/60">
                <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
                  {/* Left Column: Current Word Summary */}
                  <div className="lg:col-span-4 flex flex-col gap-4">
                    <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col items-center text-center gap-3">
                      <div className="w-full aspect-[4/3] max-h-[190px] rounded-2xl bg-white border border-slate-200 dark:border-slate-700 p-2 flex items-center justify-center overflow-hidden">
                        <CardDisplay
                          word={selectedWord}
                          grade={activeGrade}
                          variant="illust"
                          className="max-w-full max-h-full object-contain"
                        />
                      </div>

                      <div className="w-full">
                        <AutoFitVocabText
                          text={selectedWord.english}
                          maxPx={34}
                          minPx={20}
                          maxLines={2}
                          className="font-black text-slate-900 dark:text-white tracking-tight text-center"
                        />
                        {displaySettings.showKatakana && selectedWord.en_katakana && (
                          <div className="text-xs font-bold text-slate-400 dark:text-slate-400 mt-1 font-mono">
                            [{selectedWord.en_katakana}]
                          </div>
                        )}
                        <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                          <RubyText
                            ruby={selectedWord.ruby}
                            kanji={selectedWord.ja_kanji}
                            hiragana={selectedWord.ja_hiragana}
                            mode={displaySettings.japaneseMode}
                            className="text-lg font-black text-slate-700 dark:text-slate-200"
                            rtClassName="font-bold text-sky-600 dark:text-sky-400"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="bg-sky-50/90 dark:bg-sky-950/30 rounded-2xl p-4 border border-sky-200/80 dark:border-sky-900/60 text-xs text-sky-900 dark:text-sky-200 leading-relaxed">
                      <div className="font-black uppercase tracking-wider flex items-center gap-1.5 mb-1">
                        <Headphones size={14} />
                        <span>{t('Audio Dictionary (edge-tts)', <>おんせいディクショナリー</>)}</span>
                      </div>
                      <p className="font-medium opacity-90">
                        {t(
                          'Compare different speakers and accents for the same word. New edge-tts MP3 voices added to audio_suite will appear here automatically.',
                          <>いろいろな<ruby>話者<rt>わしゃ</rt></ruby>やアクセントの<ruby>発音<rt>はつおん</rt></ruby>を<ruby>聴<rt>き</rt></ruby>き<ruby>比<rt>くら</rt></ruby>べできます。<ruby>新<rt>あたら</rt></ruby>しい<ruby>音声<rt>おんせい</rt></ruby>ファイルが<ruby>追加<rt>ついか</rt></ruby>されると<ruby>自動<rt>じどう</rt></ruby>でここに<ruby>表示<rt>ひょうじ</rt></ruby>されます。</>
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Right Column: Recorded Voices & Upcoming edge-tts Slots */}
                  <div className="lg:col-span-8 flex flex-col gap-5">
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <h4 className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-2">
                          <Volume2 size={15} className="text-sky-500" />
                          <span>
                            {t('Available Voices', <><ruby>再生<rt>さいせい</rt></ruby>できる<ruby>音声<rt>おんせい</rt></ruby></>)} ({audioVoiceEntries.length})
                          </span>
                        </h4>
                      </div>

                      {audioVoiceEntries.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {audioVoiceEntries.map(entry => {
                            const isPlaying = playingVoiceKey === entry.key;
                            return (
                              <button
                                key={entry.key}
                                onClick={() => handlePlayVoiceTrack(entry.key, entry.path, entry.fallbackText)}
                                className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-center justify-between gap-3 active:scale-[0.99] ${
                                  isPlaying
                                    ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-500 shadow-md'
                                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-sky-400 dark:hover:border-sky-500 shadow-xs'
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2 mb-1">
                                    <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 shrink-0">
                                      {entry.meta.region}
                                    </span>
                                    <span className="text-base font-black text-slate-900 dark:text-white truncate">
                                      {entry.meta.label}
                                    </span>
                                  </div>
                                  <div className="text-xs font-bold text-slate-500 dark:text-slate-400 truncate">
                                    {t(entry.meta.roleEn, entry.meta.roleJa)}
                                  </div>
                                  <div className="text-[10px] font-mono text-slate-400 dark:text-slate-500 mt-1 truncate">
                                    {entry.meta.badge}
                                  </div>
                                </div>

                                <div
                                  className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-all ${
                                    isPlaying
                                      ? 'bg-sky-500 text-white ring-4 ring-sky-300/60 animate-pulse'
                                      : 'bg-sky-100 dark:bg-sky-900/60 text-sky-600 dark:text-sky-300'
                                  }`}
                                >
                                  <Play size={18} className="ml-0.5" />
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500 dark:text-slate-400">
                          {t(
                            'No MP3 recordings are linked for this word yet — tap the speaker button on the Card tab for browser speech synthesis.',
                            <>この<ruby>単語<rt>たんご</rt></ruby>のMP3<ruby>音声<rt>おんせい</rt></ruby>はまだありません。</>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Planned Additional edge-tts Accent Slots */}
                    {upcomingSlotsForWord.length > 0 && (
                      <div>
                        <h4 className="text-xs font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1.5 mb-2.5">
                          <Clock size={13} />
                          <span>
                            {t('Ready for Future edge-tts Voices', <><ruby>今後追加予定<rt>こんごついかよてい</rt></ruby>の<ruby>音声<rt>おんせい</rt></ruby>スロット</>)}
                          </span>
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          {upcomingSlotsForWord.map(slot => (
                            <div
                              key={slot.key}
                              className="p-3 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/50 dark:bg-slate-900/40 text-slate-400 dark:text-slate-500 flex flex-col gap-1"
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-xs font-black text-slate-500 dark:text-slate-400">
                                  {slot.label}
                                </span>
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-slate-100 dark:bg-slate-800">
                                  {slot.region}
                                </span>
                              </div>
                              <span className="text-[11px] font-medium">
                                {t(slot.descEn, slot.descJa)}
                              </span>
                              <span className="text-[10px] font-mono opacity-75 truncate">
                                {slot.badge}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Display Settings Modal (English Plain/4-Line, Katakana Phonics Toggle, Japanese Furigana Modes) */}
      <PictureDictionarySettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={displaySettings}
        onChange={handleUpdateDisplaySettings}
        previewWord={selectedWord || displayedWords[0] || null}
      />
    </div>
  );
};
