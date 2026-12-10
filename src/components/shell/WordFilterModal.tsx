import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useClassroom } from '../../context/ClassroomContext';
import { useVocabulary } from '../../context/VocabularyContext';
import { useAudio } from '../../context/AudioContext';
import { useLanguage } from '../../context/LanguageContext';
import { resolveCardImage, getNumberValue, getLetterValue } from '../../utils/cardUtils';
import { CategoryKey, GradeLevel, VocabularyItem } from '@data/types';
import { Shape, normalizeShapeColorKey, normalizeShapeTypeKey } from '../common/Shape';
import { Letter } from '../common/Letter';
import { NumberGlyph } from '../common/NumberGlyph';
import { LetterGuideModeToggle, NumberColorModeToggle } from '../common/GlyphStyleControls';
import { isColorVocabWord, isShapeVocabWord } from '@/utils/colorShapeDeck';
import { MarbleGameModal } from '../curriculum/MarbleGameModal';
import { UnitAimsModal } from '../curriculum/UnitAimsModal';
import { 
  Check, 
  X, 
  Dice5,
  Target,
  Sparkles, 
  RotateCcw, 
  Volume2, 
  Sun, 
  Moon, 
  CheckCheck, 
  FilterX, 
  BookOpen,
  LayoutGrid,
  Search,
  Plus,
  Trash2,
  Bookmark
} from 'lucide-react';

import { VOCAB_CATEGORIES, parseUnitTitle as parseUnitChip } from '../../data/vocabMetadata';

const CATEGORIES = VOCAB_CATEGORIES;

const STUDIO_GRADES: { key: GradeLevel; shortEn: string; shortJa: string; group: 'ES' | 'JHS' }[] = [
  { key: 'ES_G1', shortEn: 'G1', shortJa: '小1', group: 'ES' },
  { key: 'ES_G2', shortEn: 'G2', shortJa: '小2', group: 'ES' },
  { key: 'ES_G3', shortEn: 'G3', shortJa: '小3', group: 'ES' },
  { key: 'ES_G4', shortEn: 'G4', shortJa: '小4', group: 'ES' },
  { key: 'ES_G5', shortEn: 'G5', shortJa: '小5', group: 'ES' },
  { key: 'ES_G6', shortEn: 'G6', shortJa: '小6', group: 'ES' },
  { key: 'JHS_G1', shortEn: 'J1', shortJa: '中1', group: 'JHS' },
  { key: 'JHS_G2', shortEn: 'J2', shortJa: '中2', group: 'JHS' },
  { key: 'JHS_G3', shortEn: 'J3', shortJa: '中3', group: 'JHS' },
];

export const WordFilterModal: React.FC = () => {
  const { 
    activeGrade,
    setActiveGrade,
    activeUnit, 
    setActiveUnit,
    activeCategory, 
    setActiveCategory,
    selectedUnits, 
    setSelectedUnits,
    clearSelectedUnits,
    theme, 
    toggleTheme 
  } = useClassroom();
  
  const { 
    allWords,
    allCoreWords,
    availableUnits,
    gradeWords,
    cumulativeGradeWords,
    getWordsForUnits,
    setVocabularyScope,
    browseAllGrades,
    setBrowseAllGrades,
    rawFilteredWords, 
    filteredWords, 
    excludedWordIds, 
    toggleWordExcluded, 
    includeAllWords, 
    excludeAllWords, 
    selectRandomWords, 
    selectSingularWordsOnly,
    selectPluralWordsOnly,
    selectUppercaseOnly,
    selectLowercaseOnly,
    selectLetterRange,
    selectColorsOnly,
    selectShapesOnly,
    setWordsExcluded,
    customDeckIds,
    customDeckWords,
    isCustomDeckActive,
    setIsCustomDeckActive,
    toggleWordInCustomDeck,
    addWordsToCustomDeck,
    clearCustomDeck,
    isWordInCustomDeck,
    savedDeckPresets,
    saveDeckPreset,
    loadDeckPreset,
    deleteDeckPreset,
    combineColorShapes,
    setCombineColorShapes,
    colorShapeDeckState,
    isWordExcluded, 
    isWordFilterModalOpen, 
    closeWordFilterModal 
  } = useVocabulary();

  const { playPop, playWordAudio } = useAudio();
  const { t, language, setLanguage } = useLanguage();

  const [studioMode, setStudioMode] = useState<'UNIT' | 'THEME' | 'BASKET'>('UNIT');
  const [cardSearchQuery, setCardSearchQuery] = useState('');
  const [presetNameInput, setPresetNameInput] = useState('');
  const [isMarbleModalOpen, setIsMarbleModalOpen] = useState(false);
  const [isUnitAimsModalOpen, setIsUnitAimsModalOpen] = useState(false);

  const isUnit6 = useMemo(() => {
    return activeUnit === 'Unit 6: Alphabet' || activeUnit.startsWith('Unit 6:');
  }, [activeUnit]);

  // When opening Studio on a unitless grade (e.g. G1/G2), auto-enable All Grades + Themes so the full library is immediately accessible
  const prevOpenRef = React.useRef<boolean>(false);
  React.useEffect(() => {
    const justOpened = isWordFilterModalOpen && !prevOpenRef.current;
    prevOpenRef.current = isWordFilterModalOpen;
    if (justOpened && availableUnits.length === 0) {
      setBrowseAllGrades(true);
      if (studioMode === 'UNIT') setStudioMode('THEME');
    }
  }, [isWordFilterModalOpen, availableUnits.length, setBrowseAllGrades, studioMode]);

  // Auto-switch to THEME mode if active grade has no curriculum units (or while browsing All Grades)
  React.useEffect(() => {
    if ((availableUnits.length === 0 || browseAllGrades) && studioMode === 'UNIT') {
      setStudioMode('THEME');
    }
  }, [availableUnits, browseAllGrades, studioMode]);

  // Filter words for the active view (Basket vs Unit/Theme) by search query
  const displayedWords = useMemo(() => {
    const source = studioMode === 'BASKET' ? customDeckWords : rawFilteredWords;
    if (!cardSearchQuery.trim()) return source;
    const q = cardSearchQuery.toLowerCase().trim();
    return source.filter(w => 
      w.english.toLowerCase().includes(q) ||
      (w.ja_kanji && w.ja_kanji.includes(q)) ||
      (w.ja_hiragana && w.ja_hiragana.includes(q)) ||
      (w.en_katakana && w.en_katakana.includes(q))
    );
  }, [studioMode, customDeckWords, rawFilteredWords, cardSearchQuery]);

  // Partition into clean Colors / Shapes / Other sections when viewing a Colors & Shapes deck
  const isColorShapeStudioView = studioMode !== 'BASKET' && colorShapeDeckState.canCombineRaw;
  const sectionedColorShapeCards = useMemo(() => {
    if (!isColorShapeStudioView) {
      return { colors: [] as VocabularyItem[], shapes: [] as VocabularyItem[], others: [] as VocabularyItem[] };
    }
    const colors: VocabularyItem[] = [];
    const shapes: VocabularyItem[] = [];
    const others: VocabularyItem[] = [];
    for (const w of displayedWords) {
      if (isColorVocabWord(w)) {
        colors.push(w);
      } else if (isShapeVocabWord(w)) {
        shapes.push(w);
      } else {
        // Hide generic non-ingredient 09_color_shape words ("round", "shapes") while Combine is ON
        if (colorShapeDeckState.isCombining && w.category === '09_color_shape') {
          continue;
        }
        others.push(w);
      }
    }
    colors.sort((a, b) => a.english.localeCompare(b.english));
    shapes.sort((a, b) => a.english.localeCompare(b.english));
    return { colors, shapes, others };
  }, [isColorShapeStudioView, displayedWords, colorShapeDeckState.isCombining]);

  // Check for presence of singular and plural words
  const hasPluralWords = useMemo(() => rawFilteredWords.some(w => w.is_plural), [rawFilteredWords]);
  const hasSingularWords = useMemo(() => rawFilteredWords.some(w => !w.is_plural), [rawFilteredWords]);

  // Check for alphabet letters
  const hasAlphabet = useMemo(() => rawFilteredWords.some(w => w.category === '16_alphabet' || (w.english.length === 1 && /^[a-zA-Z]$/.test(w.english))), [rawFilteredWords]);
  const hasUppercase = useMemo(() => rawFilteredWords.some(w => (w.category === '16_alphabet' || (w.english.length === 1 && /^[a-zA-Z]$/.test(w.english))) && w.english === w.english.toUpperCase()), [rawFilteredWords]);
  const hasLowercase = useMemo(() => rawFilteredWords.some(w => (w.category === '16_alphabet' || (w.english.length === 1 && /^[a-zA-Z]$/.test(w.english))) && w.english === w.english.toLowerCase()), [rawFilteredWords]);
  const hasNumbers = useMemo(() => rawFilteredWords.some(w => Boolean(getNumberValue(w.english))), [rawFilteredWords]);

  if (!isWordFilterModalOpen) return null;

  const isBasketModeActive = isCustomDeckActive && customDeckWords.length > 0;
  const totalCandidates = isBasketModeActive ? customDeckWords.length : rawFilteredWords.length;
  const activeCount = colorShapeDeckState.isCombining
    ? colorShapeDeckState.comboCount
    : filteredWords.length;

  const handleSelectAllGrades = () => {
    playPop();
    setBrowseAllGrades(true);
    clearSelectedUnits();
    setActiveUnit('ALL');
    setVocabularyScope('CURRENT');
    if (studioMode === 'UNIT') setStudioMode('THEME');
  };

  const handleGradeSwitch = (grade: GradeLevel) => {
    playPop();
    setBrowseAllGrades(false);
    if (grade !== activeGrade) {
      setActiveGrade(grade);
      clearSelectedUnits();
      setActiveUnit('ALL');
      setActiveCategory('ALL');
      setVocabularyScope('CURRENT');
    }
    if (studioMode !== 'BASKET') {
      setStudioMode('UNIT');
    }
  };

  // Unit checklist handlers
  const isUnitChecked = (unit: string) => {
    if (selectedUnits && selectedUnits.length > 0) {
      return selectedUnits.includes(unit);
    }
    return activeUnit === unit;
  };

  const handleToggleUnit = (unit: string) => {
    playPop();
    setBrowseAllGrades(false);
    setActiveCategory('ALL');
    setVocabularyScope('CURRENT');

    if (selectedUnits.length > 0) {
      // Already bundling: toggle this unit
      if (selectedUnits.includes(unit)) {
        const next = selectedUnits.filter(u => u !== unit);
        if (next.length === 0) {
          clearSelectedUnits();
          setActiveUnit('ALL');
        } else if (next.length === 1) {
          clearSelectedUnits();
          setActiveUnit(next[0]);
        } else {
          setSelectedUnits(next);
        }
      } else {
        setSelectedUnits([...selectedUnits, unit]);
      }
    } else {
      // Currently single unit mode
      if (activeUnit === 'ALL') {
        // From ALL to single unit
        setActiveUnit(unit);
      } else if (activeUnit === unit) {
        // Deselecting current unit -> goes to ALL
        setActiveUnit('ALL');
      } else {
        // Was on Unit A, tapped Unit B -> bundle both!
        setSelectedUnits([activeUnit, unit]);
      }
    }
  };

  const handleSelectOnlyUnit = (unit: string) => {
    playPop();
    setBrowseAllGrades(false);
    clearSelectedUnits();
    setActiveUnit(unit);
    setActiveCategory('ALL');
    setVocabularyScope('CURRENT');
  };

  const handleSelectAllUnits = () => {
    playPop();
    setBrowseAllGrades(false);
    clearSelectedUnits();
    setActiveUnit('ALL');
    setActiveCategory('ALL');
    setVocabularyScope('CURRENT');
  };

  const handleThemeClick = (catKey: CategoryKey | 'ALL') => {
    playPop();
    clearSelectedUnits();
    setActiveUnit('ALL');
    setActiveCategory(catKey);
    setVocabularyScope('CURRENT');
  };

  // Scope summary title
  const scopeSummary = isBasketModeActive
    ? (language === 'ja' ? `マイデッキ (${customDeckWords.length}語)` : `My Custom Deck (${customDeckWords.length} words)`)
    : browseAllGrades
    ? activeCategory !== 'ALL'
      ? (language === 'ja'
          ? `全学年・${CATEGORIES.find(c => c.key === activeCategory)?.labelJa || activeCategory}`
          : `All Grades • ${CATEGORIES.find(c => c.key === activeCategory)?.labelEn || activeCategory}`)
      : (language === 'ja' ? '全学年ライブラリ' : 'All Elementary & JHS Words')
    : selectedUnits.length > 1
    ? (language === 'ja' ? `${selectedUnits.length}単元バンドル` : `${selectedUnits.length} Units Bundled`)
    : activeUnit !== 'ALL'
    ? activeUnit
    : activeCategory !== 'ALL'
    ? (language === 'ja' 
        ? CATEGORIES.find(c => c.key === activeCategory)?.labelJa || activeCategory
        : CATEGORIES.find(c => c.key === activeCategory)?.labelEn || activeCategory)
    : (language === 'ja' ? `${activeGrade} 全単語` : `All ${activeGrade} Words`);

  return (
  <>
  {createPortal(
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 md:p-6 animate-in fade-in duration-150"
      onClick={closeWordFilterModal}
    >
      <div
        className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-6 max-w-6xl w-full shadow-2xl border-2 border-slate-200 dark:border-slate-800 flex flex-col max-h-[94dvh] text-slate-900 dark:text-slate-100 my-auto"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-3 gap-2 min-h-[44px] shrink-0">
          <div className="min-w-0 flex-1 truncate">
            <div className="flex items-center gap-2">
              <span className="text-xl">🧺</span>
              <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2 truncate">
                <span>
                  {t(
                    'Lesson Deck Studio',
                    <><ruby>授業<rt>じゅぎょう</rt></ruby>デッキ・<ruby>教材<rt>きょうざい</rt></ruby>スタジオ</>
                  )}
                </span>
              </h3>
              <span className={`text-xs font-black px-2.5 py-0.5 rounded-full shrink-0 ${
                browseAllGrades
                  ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                  : 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300'
              }`}>
                {browseAllGrades ? (language === 'ja' ? '全学年' : 'All Grades') : activeGrade}
              </span>
              {customDeckIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => { playPop(); setStudioMode('BASKET'); }}
                  className={`text-xs font-black px-2.5 py-0.5 rounded-full shrink-0 cursor-pointer transition-colors ${
                    isBasketModeActive
                      ? 'bg-amber-400 text-slate-950 shadow-xs'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  🧺 {customDeckIds.length}
                </button>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate mt-0.5">
              <strong className="text-slate-700 dark:text-slate-300 mr-1.5">{scopeSummary}</strong>
              • {t('Browse any grade/theme or tap + on cards to build a custom mix deck.', '学年・単元・テーマを選ぶか、カードの＋で自由にマイデッキを作成できます。')}
            </p>
          </div>

          {/* Right Header Control Cluster (Zero-Shift Invariant §10) */}
          <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
            {/* Language Toggle */}
            <button
              type="button"
              onClick={() => {
                playPop();
                setLanguage(language === 'en' ? 'ja' : 'en');
              }}
              title={t('Toggle Language (EN / 日)', '言語切り替え（EN / 日）')}
              className="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-black transition-all flex items-center justify-center cursor-pointer border border-slate-200/50 dark:border-slate-700 whitespace-nowrap"
            >
              {language === 'en' ? '文 EN' : '文 日'}
            </button>

            {/* Sun / Moon Theme Toggle */}
            <button
              type="button"
              onClick={() => {
                playPop();
                toggleTheme();
              }}
              title={t('Toggle Light / Dark Mode', 'ライト / ダークモード切替')}
              className="h-8 w-8 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-all cursor-pointer border border-slate-200/50 dark:border-slate-700"
            >
              {theme === 'dark' ? <Sun size={15} className="text-amber-400" /> : <Moon size={15} className="text-indigo-400" />}
            </button>

            {/* Close Modal Button */}
            <button
              type="button"
              onClick={() => {
                playPop();
                closeWordFilterModal();
              }}
              title={t('Close', '閉じる')}
              className="h-8 w-8 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Studio Body: Split View (Left: Grade + Units/Themes/My Deck, Right: Word Cards Deck) */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row gap-4">
          
          {/* LEFT COLUMN: Grade Bar + Curriculum & Units Checklist */}
          <div className="md:w-72 lg:w-80 xl:w-96 flex flex-col shrink-0 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 pb-3 md:pb-0 md:pr-4">
            
            {/* Unified Grade Switcher (All + ES G1-G6 + JHS G1-G3 in 2 clean rows of 5) */}
            <div className="grid grid-cols-5 gap-1 mb-2 shrink-0">
              <button
                type="button"
                onClick={handleSelectAllGrades}
                title={t('Browse all elementary & JHS vocabulary across every grade', '全学年の単語をまとめて検索・選択')}
                className={`h-7 rounded-lg text-[10px] font-black transition-all cursor-pointer border flex items-center justify-center whitespace-nowrap ${
                  browseAllGrades
                    ? 'bg-emerald-600 text-white border-emerald-500 shadow-xs'
                    : 'bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                }`}
              >
                {language === 'ja' ? '🌐 全学年' : '🌐 All'}
              </button>
              {STUDIO_GRADES.map(g => {
                const isCurrent = !browseAllGrades && activeGrade === g.key;
                const isJhs = g.group === 'JHS';
                return (
                  <button
                    key={g.key}
                    type="button"
                    onClick={() => handleGradeSwitch(g.key)}
                    title={g.key}
                    className={`h-7 rounded-lg text-[10px] font-black transition-all cursor-pointer border flex items-center justify-center ${
                      isCurrent
                        ? isJhs
                          ? 'bg-purple-600 text-white border-purple-500 shadow-xs'
                          : 'bg-blue-600 text-white border-blue-500 shadow-xs'
                        : isJhs
                        ? 'bg-purple-50/70 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border-purple-200/70 dark:border-purple-800/60 hover:bg-purple-100 dark:hover:bg-purple-900/50'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {language === 'ja' ? g.shortJa : g.shortEn}
                  </button>
                );
              })}
            </div>

            {/* Mode Switch Tabs: Units vs Themes vs My Deck (equal-width 3-col zero-shift) */}
            <div className="grid grid-cols-3 bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl border border-slate-200 dark:border-slate-700 mb-2.5 shrink-0 text-[11px] font-black gap-1">
              <button
                type="button"
                onClick={() => {
                  playPop();
                  if (browseAllGrades) setBrowseAllGrades(false);
                  setStudioMode('UNIT');
                }}
                disabled={availableUnits.length === 0 && !browseAllGrades}
                className={`h-8 rounded-xl flex items-center justify-center gap-1 transition-all whitespace-nowrap px-1.5 ${
                  availableUnits.length === 0 && !browseAllGrades
                    ? 'opacity-40 cursor-not-allowed text-slate-400'
                    : studioMode === 'UNIT'
                    ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm cursor-pointer'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer'
                }`}
              >
                <BookOpen size={13} className="shrink-0" />
                <span className="truncate">{language === 'ja' ? '単元' : 'Units'}</span>
              </button>
              <button
                type="button"
                onClick={() => { playPop(); setStudioMode('THEME'); }}
                className={`h-8 rounded-xl flex items-center justify-center gap-1 transition-all cursor-pointer whitespace-nowrap px-1.5 ${
                  studioMode === 'THEME'
                    ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <LayoutGrid size={13} className="shrink-0" />
                <span className="truncate">{language === 'ja' ? 'テーマ' : 'Themes'}</span>
              </button>
              <button
                type="button"
                onClick={() => { playPop(); setStudioMode('BASKET'); }}
                className={`h-8 rounded-xl flex items-center justify-center gap-1 transition-all cursor-pointer whitespace-nowrap px-1.5 ${
                  studioMode === 'BASKET'
                    ? 'bg-amber-400 text-slate-950 shadow-sm'
                    : isBasketModeActive
                    ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span className="shrink-0">🧺</span>
                <span className="truncate">{language === 'ja' ? 'デッキ' : 'Deck'}</span>
                {customDeckIds.length > 0 && (
                  <span className={`px-1 rounded text-[10px] leading-tight ${
                    studioMode === 'BASKET' ? 'bg-slate-950/20 text-slate-950' : 'bg-amber-500 text-white'
                  }`}>
                    {customDeckIds.length}
                  </span>
                )}
              </button>
            </div>

            {/* Scrollable Unit / Theme / Basket List */}
            <div className="flex-1 overflow-y-auto pr-1 space-y-1.5 max-h-48 md:max-h-none">
              {studioMode === 'UNIT' ? (
                <>
                  {/* Option: All Units */}
                  <div
                    onClick={handleSelectAllUnits}
                    className={`p-2.5 rounded-2xl border-2 transition-all cursor-pointer flex items-center justify-between ${
                      activeUnit === 'ALL' && selectedUnits.length === 0
                        ? 'border-blue-600 bg-blue-50/80 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200 shadow-xs'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors shrink-0 ${
                        activeUnit === 'ALL' && selectedUnits.length === 0
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700'
                      }`}>
                        {activeUnit === 'ALL' && selectedUnits.length === 0 && <Check size={13} />}
                      </div>
                      <div className="min-w-0">
                        <span className="font-black text-xs block truncate">
                          {language === 'ja' ? 'すべての単元（基本教科書単語）' : 'All Textbook Units (Core)'}
                        </span>
                        <span className="text-[10px] text-slate-400 font-bold">
                          {gradeWords.length} {language === 'ja' ? '語' : 'words'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Checklist of Individual Units */}
                  {availableUnits.map(unit => {
                    const checked = isUnitChecked(unit);
                    const { unitNum, title } = parseUnitChip(unit);
                    const count = getWordsForUnits([unit], activeGrade).length;
                    const isBonus = /Bonus/i.test(unit);
                    const isSdg = /^SDGs/i.test(unit);
                    const isFlags = /^World Flags/i.test(unit);

                    return (
                      <div
                        key={unit}
                        onClick={() => handleToggleUnit(unit)}
                        className={`group p-2 rounded-2xl border-2 transition-all cursor-pointer flex items-center justify-between gap-2 ${
                          checked
                            ? 'border-blue-600 bg-blue-50/80 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200 shadow-xs'
                            : isSdg
                            ? 'border-emerald-200/80 dark:border-emerald-900/60 hover:border-emerald-400 bg-emerald-50/40 dark:bg-emerald-950/20 text-slate-800 dark:text-slate-200'
                            : isBonus || isFlags
                            ? 'border-amber-200/80 dark:border-amber-900/50 hover:border-amber-400 bg-amber-50/30 dark:bg-amber-950/20 text-slate-800 dark:text-slate-200'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-800/60 text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {/* Checkbox */}
                          <div className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors shrink-0 ${
                            checked
                              ? 'bg-blue-600 border-blue-600 text-white'
                              : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700'
                          }`}>
                            {checked && <Check size={13} />}
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              {unitNum && (
                                <span className={`font-mono text-xs font-black shrink-0 ${
                                  checked ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
                                }`}>
                                  {unitNum}
                                </span>
                              )}
                              <span className="text-xs font-black truncate max-w-[140px] sm:max-w-[175px]">
                                {title}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-[10px] text-slate-400 font-bold">
                                {count} {language === 'ja' ? '語' : 'words'}
                              </span>
                              {isSdg && (
                                <span className="text-[9px] font-black px-1.5 py-0.2 rounded bg-emerald-100 dark:bg-emerald-900/70 text-emerald-700 dark:text-emerald-300">
                                  SDGs
                                </span>
                              )}
                              {isBonus && (
                                <span className="text-[9px] font-black px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-900/70 text-amber-700 dark:text-amber-300">
                                  {language === 'ja' ? '発展' : 'Bonus'}
                                </span>
                              )}
                              {isFlags && (
                                <span className="text-[9px] font-black px-1.5 py-0.2 rounded bg-indigo-100 dark:bg-indigo-900/70 text-indigo-700 dark:text-indigo-300">
                                  🌍
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Quick 1-Tap "Only This Unit" button */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectOnlyUnit(unit);
                          }}
                          className="opacity-0 group-hover:opacity-100 hover:bg-blue-100 dark:hover:bg-blue-900/60 px-2 py-1 rounded-lg text-[10px] font-black text-blue-700 dark:text-blue-300 transition-opacity border border-blue-200 dark:border-blue-800 cursor-pointer shrink-0"
                          title={t("Select only this unit", "この単元のみを選択")}
                        >
                          {language === 'ja' ? '単独' : 'Only'}
                        </button>
                      </div>
                    );
                  })}
                </>
              ) : studioMode === 'THEME' ? (
                /* Thematic Categories */
                <>
                  <div
                    onClick={() => handleThemeClick('ALL')}
                    className={`p-2.5 rounded-2xl border-2 transition-all cursor-pointer flex items-center justify-between ${
                      activeCategory === 'ALL'
                        ? 'border-blue-600 bg-blue-50/80 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200 shadow-xs'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors shrink-0 ${
                        activeCategory === 'ALL'
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700'
                      }`}>
                        {activeCategory === 'ALL' && <Check size={13} />}
                      </div>
                      <span className="font-black text-xs truncate">
                        {browseAllGrades
                          ? (language === 'ja' ? '全学年の全カテゴリー' : 'All Grades • All Topics')
                          : (language === 'ja' ? 'すべての分野・カテゴリー' : 'All Thematic Topics')}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-400 font-bold shrink-0">
                      {browseAllGrades ? allCoreWords.length : gradeWords.length}
                    </span>
                  </div>

                  {CATEGORIES.map(cat => {
                    const sourcePool = browseAllGrades ? allCoreWords : cumulativeGradeWords;
                    const count =
                      cat.key === '09_color_shape'
                        ? allCoreWords.filter(
                            w =>
                              w.category === '09_color_shape' &&
                              (isColorVocabWord(w) || isShapeVocabWord(w))
                          ).length + 2
                        : sourcePool.filter(w => w.category === cat.key).length;
                    const isSelected = activeCategory === cat.key;
                    const catLabel = language === 'ja' ? cat.labelJa : cat.labelEn;

                    return (
                      <div
                        key={cat.key}
                        onClick={() => count > 0 && handleThemeClick(cat.key)}
                        className={`p-2 rounded-2xl border-2 transition-all flex items-center justify-between ${
                          count === 0
                            ? 'opacity-40 border-slate-200/50 dark:border-slate-800 cursor-not-allowed'
                            : isSelected
                            ? 'border-blue-600 bg-blue-50/80 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200 shadow-xs cursor-pointer'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-800/60 text-slate-800 dark:text-slate-200 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-base shrink-0">{cat.emoji}</span>
                          <span className="text-xs font-black truncate">{catLabel}</span>
                        </div>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400">
                          {count}
                        </span>
                      </div>
                    );
                  })}
                </>
              ) : (
                /* Persistent Lesson Basket (My Custom Mix Deck) Controls & Presets */
                <div className="space-y-3">
                  {/* Active Toggle Card */}
                  <div className={`p-3 rounded-2xl border-2 transition-all ${
                    isBasketModeActive
                      ? 'border-amber-400 bg-amber-50/80 dark:bg-amber-950/40'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/50'
                  }`}>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                        <span>🧺</span>
                        <span>{t('Use My Deck', 'マイデッキを使用')}</span>
                      </span>
                      <button
                        type="button"
                        disabled={customDeckWords.length === 0}
                        onClick={() => {
                          playPop();
                          setIsCustomDeckActive(!isCustomDeckActive);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition-all ${
                          customDeckWords.length === 0
                            ? 'opacity-40 cursor-not-allowed bg-slate-200 dark:bg-slate-700 text-slate-500'
                            : isBasketModeActive
                            ? 'bg-emerald-600 text-white shadow-xs cursor-pointer'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer'
                        }`}
                      >
                        {isBasketModeActive ? 'ON' : 'OFF'}
                      </button>
                    </div>
                    <p className="text-[11px] font-medium text-slate-600 dark:text-slate-400 leading-snug">
                      {t(
                        'Pick words from ANY grade, unit, or theme—they stay in your basket across tabs.',
                        'どの学年・単元・テーマからでも自由に単語を追加できます。タブを切り替えても保持されます。'
                      )}
                    </p>
                    {customDeckWords.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          playPop();
                          clearCustomDeck();
                        }}
                        className="mt-2.5 w-full py-1.5 px-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 text-[11px] font-black flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 size={12} />
                        <span>{t('Clear My Deck', 'マイデッキを空にする')}</span>
                      </button>
                    )}
                  </div>

                  {/* Save Current Mix as Named Preset */}
                  <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/60 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-black text-slate-800 dark:text-slate-200">
                      <Bookmark size={13} className="text-indigo-500" />
                      <span>{t('Saved Deck Presets', '保存済みプリセット')}</span>
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!presetNameInput.trim() || customDeckIds.length === 0) return;
                        playPop();
                        saveDeckPreset(presetNameInput);
                        setPresetNameInput('');
                      }}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        value={presetNameInput}
                        onChange={(e) => setPresetNameInput(e.target.value)}
                        placeholder={language === 'ja' ? '例: 2年 動物＋食べ物' : 'e.g. G2 Animals + Food'}
                        maxLength={28}
                        className="flex-1 min-w-0 h-8 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500"
                      />
                      <button
                        type="submit"
                        disabled={!presetNameInput.trim() || customDeckIds.length === 0}
                        className="h-8 px-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-black shrink-0 cursor-pointer"
                      >
                        {t('Save', '保存')}
                      </button>
                    </form>

                    {savedDeckPresets.length > 0 ? (
                      <div className="space-y-1.5 pt-1">
                        {savedDeckPresets.map((preset) => (
                          <div
                            key={preset.id}
                            className="flex items-center justify-between gap-1.5 p-2 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                playPop();
                                loadDeckPreset(preset.id);
                              }}
                              className="flex-1 min-w-0 text-left cursor-pointer group"
                            >
                              <span className="text-xs font-black text-slate-800 dark:text-slate-200 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 block truncate">
                                {preset.name}
                              </span>
                              <span className="text-[10px] font-bold text-slate-400">
                                {preset.wordIds.length} {language === 'ja' ? '語' : 'words'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                playPop();
                                deleteDeckPreset(preset.id);
                              }}
                              title={t('Delete preset', 'プリセットを削除')}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer shrink-0"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[10px] font-medium text-slate-400 leading-snug">
                        {t(
                          'Save your favorite cross-grade mixes here to reuse in 2-1, 2-2, 2-3!',
                          'よく使う組み合わせを保存して、他のクラスでも1タップで呼び出せます！'
                        )}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: Live Word Cards Deck */}
          <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
            {/* Active Custom Deck Banner when browsing other tabs */}
            {isBasketModeActive && studioMode !== 'BASKET' && (
              <div className="mb-2 px-3 py-1.5 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700/80 flex items-center justify-between gap-2 shrink-0">
                <span className="text-xs font-black text-amber-900 dark:text-amber-200 truncate">
                  🧺 {t(
                    `Using My Deck (${customDeckWords.length} words) — Tap + on any card to add`,
                    `マイデッキ使用中（${customDeckWords.length}語）— カードの＋で追加できます`
                  )}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => { playPop(); setStudioMode('BASKET'); }}
                    className="px-2 py-0.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black cursor-pointer whitespace-nowrap"
                  >
                    {t('View Deck', '確認')}
                  </button>
                  <button
                    type="button"
                    onClick={() => { playPop(); setIsCustomDeckActive(false); }}
                    className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                  >
                    {t('Use Unit/Theme', '通常に戻す')}
                  </button>
                </div>
              </div>
            )}

            {/* Search & Bulk Curation Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 mb-3 shrink-0 bg-slate-50 dark:bg-slate-800/70 p-2 rounded-2xl border border-slate-200/70 dark:border-slate-800">
              
              {/* Search input */}
              <div className="relative w-full sm:w-44 lg:w-52 shrink-0">
                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={cardSearchQuery}
                  onChange={e => setCardSearchQuery(e.target.value)}
                  placeholder={language === 'ja' ? '単語を検索 (英語・日本語)...' : 'Search words in deck...'}
                  className="w-full h-8 pl-8 pr-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-blue-500 transition-colors"
                />
              </div>

              {/* Quick Preset Buttons */}
              <div className="flex items-center gap-1.5 flex-1 min-w-0 flex-nowrap overflow-x-auto no-scrollbar">
                {studioMode !== 'BASKET' && displayedWords.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      playPop();
                      const activeVisibleIds = displayedWords
                        .filter(w => !isWordExcluded(w.id))
                        .map(w => w.id);
                      addWordsToCustomDeck(
                        activeVisibleIds.length > 0 ? activeVisibleIds : displayedWords.map(w => w.id)
                      );
                    }}
                    className="h-8 px-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black transition-all shadow-xs flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                    title={t('Add all currently visible active cards to My Deck', '表示中のカードをまとめてマイデッキに追加')}
                  >
                    <Plus size={14} className="shrink-0" />
                    <span>{t('Add to Deck', 'デッキに追加')}</span>
                  </button>
                )}

                {studioMode !== 'BASKET' && (
                <>
                <button
                  type="button"
                  onClick={() => { playPop(); includeAllWords(); }}
                  className="h-8 px-2.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-all border border-slate-200 dark:border-slate-700 flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <CheckCheck size={14} className="text-emerald-500 shrink-0" />
                  <span>{t('Select All', <><ruby>全選択<rt>ぜんせんたく</rt></ruby></>)}</span>
                </button>

                <button
                  type="button"
                  onClick={() => { playPop(); excludeAllWords(); }}
                  className="h-8 px-2.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-all border border-slate-200 dark:border-slate-700 flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <FilterX size={14} className="text-slate-400 shrink-0" />
                  <span>{t('Clear All', <><ruby>全解除<rt>ぜんかいじょ</rt></ruby></>)}</span>
                </button>
                </>
                )}

                {totalCandidates >= 5 && (
                  <button
                    type="button"
                    onClick={() => { playPop(); selectRandomWords(5); }}
                    className="h-8 px-2.5 rounded-xl bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 text-teal-700 dark:text-teal-300 text-xs font-black transition-all border border-teal-200 dark:border-teal-800 flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                    title={t("Random 5 cards (ideal for quick sprint quiz)", "5問クイズ用のランダム5語")}
                  >
                    <Sparkles size={12} className="shrink-0" />
                    <span>{t("Random 5", "5問")}</span>
                  </button>
                )}

                {totalCandidates >= 10 && (
                  <button
                    type="button"
                    onClick={() => { playPop(); selectRandomWords(10); }}
                    className="h-8 px-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 text-xs font-black transition-all border border-blue-200 dark:border-blue-800 flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                    title={t("Random 10 cards (ideal for quick Kahoot or Sprint quiz)", "10問クイズ用のランダム10語")}
                  >
                    <Sparkles size={12} className="shrink-0" />
                    <span>{t("Random 10", "10問")}</span>
                  </button>
                )}

                {totalCandidates >= 15 && (
                  <button
                    type="button"
                    onClick={() => { playPop(); selectRandomWords(15); }}
                    className="h-8 px-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 text-xs font-black transition-all border border-indigo-200 dark:border-indigo-800 flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                    title={t("Random 15 cards", "15問プリセット")}
                  >
                    <Sparkles size={12} className="shrink-0" />
                    <span>{t("Random 15", "15問")}</span>
                  </button>
                )}

                {hasUppercase && hasLowercase && (
                  <>
                    <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-0.5 shrink-0" />
                    <button
                      type="button"
                      onClick={() => { playPop(); selectUppercaseOnly(); }}
                      className="h-8 px-2.5 rounded-xl bg-orange-50 dark:bg-orange-950/60 hover:bg-orange-100 dark:hover:bg-orange-900/60 text-orange-700 dark:text-orange-300 text-xs font-black transition-all border border-orange-200 dark:border-orange-800 flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                      title={t("Select only uppercase letters A-Z", "大文字 (A-Z) のみを選択")}
                    >
                      <span className="font-mono font-black text-xs">A-Z</span>
                      <span>{t("Uppercase", <><ruby>大文字<rt>おおもじ</rt></ruby></>)}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => { playPop(); selectLowercaseOnly(); }}
                      className="h-8 px-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-sky-700 dark:text-sky-300 text-xs font-black transition-all border border-sky-200 dark:border-sky-800 flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                      title={t("Select only lowercase letters a-z", "小文字 (a-z) のみを選択")}
                    >
                      <span className="font-mono font-black text-xs">a-z</span>
                      <span>{t("Lowercase", <><ruby>小文字<rt>こもじ</rt></ruby></>)}</span>
                    </button>
                  </>
                )}

                {hasAlphabet && (
                  <>
                    <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-0.5 shrink-0" />

                    {/* Textbook Halves: Page 24 (a-m) & Page 25 (n-z) */}
                    <button
                      type="button"
                      onClick={() => { playPop(); selectLetterRange('a', 'm'); }}
                      className="h-8 px-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-700 dark:text-amber-300 text-xs font-black transition-all border border-amber-200 dark:border-amber-800 flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                      title={t("Textbook Page 24: First Half (13 letters)", "教科書24ページ：前半 (13文字)")}
                    >
                      <BookOpen size={12} />
                      <span className="font-mono font-black text-xs">{hasLowercase && !hasUppercase ? 'a-m' : 'A-M'}</span>
                      <span className="text-[10px] opacity-75">(13)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => { playPop(); selectLetterRange('n', 'z'); }}
                      className="h-8 px-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-700 dark:text-amber-300 text-xs font-black transition-all border border-amber-200 dark:border-amber-800 flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                      title={t("Textbook Page 25: Second Half (13 letters)", "教科書25ページ：後半 (13文字)")}
                    >
                      <BookOpen size={12} />
                      <span className="font-mono font-black text-xs">{hasLowercase && !hasUppercase ? 'n-z' : 'N-Z'}</span>
                      <span className="text-[10px] opacity-75">(13)</span>
                    </button>

                    <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-0.5 shrink-0" />

                    {/* 5-Letter Chunks */}
                    {(['A-E', 'F-J', 'K-O', 'P-T', 'U-Z'] as const).map(chunk => {
                      const [start, end] = chunk.split('-');
                      const label = hasLowercase && !hasUppercase ? chunk.toLowerCase() : chunk;
                      return (
                        <button
                          key={chunk}
                          type="button"
                          onClick={() => { playPop(); selectLetterRange(start, end); }}
                          className="h-8 px-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 text-xs font-black transition-all border border-emerald-200 dark:border-emerald-800 flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                          title={t(`Select letters ${chunk}`, `${chunk} の文字を選択`)}
                        >
                          <span className="font-mono font-black text-[11px]">{label}</span>
                        </button>
                      );
                    })}

                    <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-0.5 shrink-0" />
                    <LetterGuideModeToggle compact />
                  </>
                )}

                {hasNumbers && (
                  <>
                    <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-0.5 shrink-0" />
                    <NumberColorModeToggle compact />
                  </>
                )}

                {hasPluralWords && hasSingularWords && (
                  <>
                    <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-0.5 shrink-0" />
                    <button
                      type="button"
                      onClick={() => { playPop(); selectSingularWordsOnly(); }}
                      className="h-8 px-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-700 dark:text-amber-300 text-xs font-black transition-all border border-amber-200 dark:border-amber-800 flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                      title={t("Select only singular items", "単数形のカードのみを選択")}
                    >
                      <span className="w-3.5 h-3.5 rounded-full bg-amber-200 dark:bg-amber-800 text-[10px] flex items-center justify-center font-bold">1</span>
                      <span>{t("Singular", <><ruby>単数<rt>たんすう</rt></ruby></>)}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => { playPop(); selectPluralWordsOnly(); }}
                      className="h-8 px-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/60 hover:bg-purple-100 dark:hover:bg-purple-900/60 text-purple-700 dark:text-purple-300 text-xs font-black transition-all border border-purple-200 dark:border-purple-800 flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                      title={t("Select only plural items", "複数形のカードのみを選択")}
                    >
                      <span className="w-3.5 h-3.5 rounded-full bg-purple-200 dark:bg-purple-800 text-[10px] flex items-center justify-center font-bold">2+</span>
                      <span>{t("Plural", <><ruby>複数<rt>ふくすう</rt></ruby></>)}</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Slim 1-Row Color & Shape Mode Bar (Zero overlap, zero wrapping) */}
            {isColorShapeStudioView && (
              <div className="mb-2.5 px-2.5 py-1.5 rounded-2xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 flex-nowrap min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      playPop();
                      if (colorShapeDeckState.isColorsOnlyActive || colorShapeDeckState.isShapesOnlyActive) {
                        includeAllWords();
                        setCombineColorShapes(true);
                      } else {
                        setCombineColorShapes(!combineColorShapes);
                      }
                    }}
                    className={`h-8 px-3 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap border ${
                      colorShapeDeckState.isCombining
                        ? 'bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-500 shadow-xs'
                        : 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                    title={t(
                      'Combine checked Colors and Shapes into composite cards (e.g. "red star")',
                      '選んだ色と形を組み合わせて出題する（例：赤い星 / red star）'
                    )}
                  >
                    <Sparkles size={13} className={colorShapeDeckState.isCombining ? 'text-amber-300' : 'text-slate-400'} />
                    <span>{t('Colors × Shapes', <><ruby>色<rt>いろ</rt></ruby>×<ruby>形<rt>かたち</rt></ruby></>)}</span>
                    <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-black leading-none ${
                      colorShapeDeckState.isCombining
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                    }`}>
                      {colorShapeDeckState.isCombining ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      playPop();
                      selectColorsOnly();
                    }}
                    className={`h-8 px-2.5 rounded-xl text-xs font-black transition-all flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap border ${
                      colorShapeDeckState.isColorsOnlyActive
                        ? 'bg-rose-600 text-white border-rose-500 shadow-xs'
                        : 'bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                    title={t('Select only color cards', '色のカードのみを選択')}
                  >
                    <span>🎨</span>
                    <span>{t('Colors', <><ruby>色<rt>いろ</rt></ruby>のみ</>)}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      playPop();
                      selectShapesOnly();
                    }}
                    className={`h-8 px-2.5 rounded-xl text-xs font-black transition-all flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap border ${
                      colorShapeDeckState.isShapesOnlyActive
                        ? 'bg-cyan-600 text-white border-cyan-500 shadow-xs'
                        : 'bg-white dark:bg-slate-900 hover:bg-cyan-50 dark:hover:bg-cyan-950/50 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                    title={t('Select only shape cards', '形のカードのみを選択')}
                  >
                    <span>🔷</span>
                    <span>{t('Shapes', <><ruby>形<rt>かたち</rt></ruby>のみ</>)}</span>
                  </button>
                </div>

                <span className="text-xs font-black text-indigo-700 dark:text-indigo-300 px-2.5 py-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shrink-0 whitespace-nowrap">
                  {colorShapeDeckState.isCombining
                    ? language === 'ja'
                      ? `${colorShapeDeckState.colorKeys.length}色 × ${colorShapeDeckState.shapeKeys.length}形 = ${colorShapeDeckState.comboCount}通り`
                      : `${colorShapeDeckState.colorKeys.length} × ${colorShapeDeckState.shapeKeys.length} = ${colorShapeDeckState.comboCount} Combos`
                    : language === 'ja'
                      ? `${activeCount}語 有効`
                      : `${activeCount} Active`}
                </span>
              </div>
            )}

            {/* Scrollable Live Cards Deck */}
            <div className="overflow-y-auto pr-1 flex-1 min-h-0">
              {isUnit6 && (
                <div className="mb-3 p-3.5 rounded-2xl bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-amber-500/15 dark:from-amber-950/40 dark:to-orange-950/40 border-2 border-amber-300 dark:border-amber-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-amber-500 text-white shadow-xs">
                        {t("Unit 6 Target Dialogue", "Unit 6 主要表現")}
                      </span>
                      <span className="text-xs font-black text-slate-800 dark:text-slate-100 truncate">
                        {t("Alphabet Quizzing & Classroom Activities", "身の回りの文字クイズ・おはじきゲーム")}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-300 truncate">
                      💬 <span className="text-amber-700 dark:text-amber-400 font-black">"How many letters? / I have (six)."</span> • <span className="text-orange-700 dark:text-orange-400 font-black">"Do you have (a 'b')? Yes, I do. / No, I don't."</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => { playPop(); setIsMarbleModalOpen(true); }}
                      className="h-8 px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black transition-transform active:scale-95 shadow-sm flex items-center gap-1.5 cursor-pointer"
                      title={t("Launch Marble Game letter caller on classroom TV", "テレビ投影用のおはじきゲーム（文字コール機能）を起動")}
                    >
                      <Dice5 size={14} />
                      <span>{t("Marble Game (おはじき)", "おはじきゲーム")}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => { playPop(); setIsUnitAimsModalOpen(true); }}
                      className="h-8 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black transition-transform active:scale-95 shadow-sm flex items-center gap-1.5 cursor-pointer"
                      title={t("Open Unit 6 MEXT aims, activity scripts and teacher expressions", "単元目標・会話台本・指導英語を開く")}
                    >
                      <Target size={14} />
                      <span>{t("Unit 6 Guide", "単元目標ガイド")}</span>
                    </button>
                  </div>
                </div>
              )}
              {displayedWords.length === 0 ? (
                <div className="py-16 text-center text-slate-400 space-y-2">
                  <p className="text-sm font-bold">
                    {studioMode === 'BASKET'
                      ? t(
                          'Your custom deck is empty. Browse any Grade, Unit, or Theme and tap + on cards to build a mix!',
                          'マイデッキはまだ空です。学年・単元・テーマからカードの＋を押して自由に単語を追加しよう！'
                        )
                      : t('No words match your selection or search.', '選択または検索条件に一致する単語がありません。')}
                  </p>
                  {studioMode === 'BASKET' && (
                    <button
                      type="button"
                      onClick={() => {
                        playPop();
                        handleSelectAllGrades();
                      }}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer shadow-sm"
                    >
                      🌐 {t('Browse All Grades & Themes', '全学年・テーマから選ぶ')}
                    </button>
                  )}
                </div>
              ) : (() => {
                const renderCard = (word: VocabularyItem, compact = false) => {
                  const inBasket = isWordInCustomDeck(word.id);
                  const excluded = studioMode === 'BASKET' ? false : isWordExcluded(word.id);
                  const imageSrc = resolveCardImage(word, 'picture_only', activeGrade);
                  const numVal = getNumberValue(word.english);
                  const letterVal =
                    word.category === '16_alphabet' || word.part_of_speech === 'alphabet' || !word.category
                      ? getLetterValue(word.english)
                      : null;
                  const isBonusCard = word.id === 'bonus_color_gold' || word.id === 'bonus_shape_oval';
                  const colorKey = isColorVocabWord(word) ? normalizeShapeColorKey(word.english) : null;
                  const shapeKey = normalizeShapeTypeKey(word.english);

                  // In the 2-section Colors & Shapes view, render uniform crisp swatches for colors
                  // (fixing orange fruit / gray notebook card mismatches) and clean outline shapes while combining
                  const useColorSwatch = Boolean(
                    colorKey &&
                    (isBonusCard || (isColorShapeStudioView && (colorShapeDeckState.isCombining || colorKey === 'orange' || colorKey === 'gray')))
                  );
                  const useShapeOutline = Boolean(
                    shapeKey && (isBonusCard || (isColorShapeStudioView && colorShapeDeckState.isCombining))
                  );

                  return (
                    <div
                      key={word.id}
                      onClick={() => {
                        playPop();
                        if (studioMode === 'BASKET') {
                          toggleWordInCustomDeck(word.id);
                        } else {
                          toggleWordExcluded(word.id);
                        }
                      }}
                      className={`group relative p-2 rounded-2xl border-2 transition-all flex flex-col justify-between cursor-pointer select-none ${
                        excluded
                          ? 'opacity-40 border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-800/40 text-slate-400 grayscale'
                          : inBasket
                          ? 'border-amber-400 dark:border-amber-500 bg-amber-50/40 dark:bg-amber-950/20 hover:border-amber-500 shadow-xs'
                          : 'border-blue-200 dark:border-blue-900/60 bg-white dark:bg-slate-800/90 hover:border-blue-400 dark:hover:border-blue-700 shadow-xs'
                      }`}
                    >
                      {/* Audio speaker trigger */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const sound = word.media_by_grade?.[activeGrade]?.sound_file || word.sound_file || word.primary_audio;
                          playWordAudio(sound, word.english);
                        }}
                        className="absolute top-2 left-2 w-6 h-6 rounded-lg bg-black/40 hover:bg-black/70 text-white flex items-center justify-center transition-colors z-10"
                        title={t("Listen to pronunciation", "発音を聞く")}
                      >
                        <Volume2 size={12} />
                      </button>

                      {/* Top-Right Badge: Remove (in Basket mode) OR Include/Exclude + Basket Add button */}
                      {studioMode === 'BASKET' ? (
                        <div
                          className="absolute top-2 right-2 w-5 h-5 rounded-md bg-rose-500 text-white flex items-center justify-center shadow-xs z-10"
                          title={t('Remove from My Deck', 'マイデッキから外す')}
                        >
                          <X size={13} />
                        </div>
                      ) : (
                        <div className="absolute top-2 right-2 flex items-center gap-1 z-10">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              playPop();
                              toggleWordInCustomDeck(word.id);
                            }}
                            title={
                              inBasket
                                ? t('In My Deck (tap to remove)', 'マイデッキに追加済み（タップで解除）')
                                : t('Add to My Deck', 'マイデッキに追加')
                            }
                            className={`w-5 h-5 rounded-md flex items-center justify-center transition-all cursor-pointer shadow-xs ${
                              inBasket
                                ? 'bg-amber-400 text-slate-950 ring-1 ring-amber-500'
                                : 'bg-white/90 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-600 hover:bg-amber-400 hover:text-slate-950 hover:border-amber-400'
                            }`}
                          >
                            {inBasket ? <Check size={12} /> : <Plus size={12} />}
                          </button>
                          <div className={`w-5 h-5 rounded-md flex items-center justify-center transition-all ${
                            excluded
                              ? 'bg-rose-500 text-white'
                              : 'bg-emerald-500 text-white shadow-xs'
                          }`}>
                            {excluded ? <X size={13} /> : <Check size={13} />}
                          </div>
                        </div>
                      )}

                      {/* Thumbnail Artwork */}
                      <div className={`w-full ${compact ? 'h-16 sm:h-18' : 'h-20 sm:h-24'} rounded-xl bg-slate-50 dark:bg-slate-900/50 flex items-center justify-center overflow-hidden mb-1.5 p-1 border border-slate-100 dark:border-slate-800`}>
                        {numVal ? (
                          <NumberGlyph
                            value={numVal}
                            adaptiveDark
                            className="w-[94%] h-[90%] pointer-events-none group-hover:scale-105 transition-transform"
                          />
                        ) : letterVal ? (
                          <Letter
                            letter={letterVal}
                            adaptiveDark
                            className="w-full h-full pointer-events-none group-hover:scale-105 transition-transform"
                          />
                        ) : useColorSwatch && colorKey ? (
                          <Shape
                            type="circle"
                            color={colorKey}
                            className={`${compact ? 'w-11 h-11 sm:w-12 sm:h-12' : 'w-14 h-14 sm:w-16 sm:h-16'} pointer-events-none group-hover:scale-105 transition-transform`}
                          />
                        ) : useShapeOutline && shapeKey ? (
                          <Shape
                            type={shapeKey}
                            color="black"
                            outlineOnly
                            className={`${compact ? 'w-11 h-11 sm:w-12 sm:h-12' : 'w-14 h-14 sm:w-16 sm:h-16'} pointer-events-none group-hover:scale-105 transition-transform`}
                          />
                        ) : imageSrc ? (
                          <img
                            src={imageSrc}
                            alt={word.english}
                            className="max-h-full max-w-full object-contain pointer-events-none group-hover:scale-105 transition-transform"
                            loading="lazy"
                          />
                        ) : (
                          <span className="text-2xl opacity-40">🖼️</span>
                        )}
                      </div>

                      {/* Card Labels */}
                      <div className="min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <h4 className={`text-xs font-black truncate leading-tight ${
                            excluded ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'
                          }`}>
                            {word.english}
                          </h4>
                          {isBonusCard ? (
                            <span className="shrink-0 px-1 py-0.5 rounded text-[8px] font-black bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700 leading-none">
                              {language === 'ja' ? '追加' : 'NEW'}
                            </span>
                          ) : word.is_plural ? (
                            <span className="shrink-0 px-1 py-0.5 rounded text-[8px] font-black bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 leading-none">
                              {language === 'ja' ? '複数' : 'PL'}
                            </span>
                          ) : null}
                        </div>
                        {word.en_katakana && (
                          <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 block truncate">
                            {word.en_katakana}
                          </span>
                        )}
                        {(word.ja_kanji || word.ja_hiragana) && (
                          <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 block truncate mt-0.5">
                            {word.ja_kanji || word.ja_hiragana}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                };

                if (isColorShapeStudioView) {
                  const { colors, shapes, others } = sectionedColorShapeCards;
                  const activeColorsCount = colors.filter((w) => !isWordExcluded(w.id)).length;
                  const activeShapesCount = shapes.filter((w) => !isWordExcluded(w.id)).length;
                  const colorIds = colors.map((w) => w.id);
                  const shapeIds = shapes.map((w) => w.id);

                  return (
                    <div className="space-y-4 pb-2">
                      {/* Section 1: Colors */}
                      {colors.length > 0 && (
                        <div>
                          <div className="flex items-center justify-between mb-1.5 px-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm">🎨</span>
                              <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                                {t('Colors', <><ruby>色<rt>いろ</rt></ruby></>)}
                              </h4>
                              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                ({activeColorsCount}/{colors.length})
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] font-black">
                              <button
                                type="button"
                                onClick={() => { playPop(); setWordsExcluded(colorIds, false); }}
                                className="px-2 py-0.5 rounded-lg text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 cursor-pointer"
                              >
                                {t('All', '全選択')}
                              </button>
                              <button
                                type="button"
                                onClick={() => { playPop(); setWordsExcluded(colorIds, true); }}
                                className="px-2 py-0.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                {t('None', '解除')}
                              </button>
                            </div>
                          </div>
                          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 gap-2">
                            {colors.map((w) => renderCard(w, true))}
                          </div>
                        </div>
                      )}

                      {/* Section 2: Shapes */}
                      {shapes.length > 0 && (
                        <div>
                          <div className="flex items-center justify-between mb-1.5 px-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm">🔷</span>
                              <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                                {t('Shapes', <><ruby>形<rt>かたち</rt></ruby></>)}
                              </h4>
                              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                ({activeShapesCount}/{shapes.length})
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] font-black">
                              <button
                                type="button"
                                onClick={() => { playPop(); setWordsExcluded(shapeIds, false); }}
                                className="px-2 py-0.5 rounded-lg text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 cursor-pointer"
                              >
                                {t('All', '全選択')}
                              </button>
                              <button
                                type="button"
                                onClick={() => { playPop(); setWordsExcluded(shapeIds, true); }}
                                className="px-2 py-0.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                {t('None', '解除')}
                              </button>
                            </div>
                          </div>
                          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 gap-2">
                            {shapes.map((w) => renderCard(w, true))}
                          </div>
                        </div>
                      )}

                      {/* Section 3: Other Words (only when Combine is OFF or mixed non-color/shape units) */}
                      {others.length > 0 && (
                        <div>
                          <div className="flex items-center gap-1.5 mb-1.5 px-1">
                            <span className="text-sm">📦</span>
                            <h4 className="text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-400">
                              {t('Other Words', 'その他の単語')}
                            </h4>
                            <span className="text-[11px] font-bold text-slate-400">
                              ({others.filter((w) => !isWordExcluded(w.id)).length}/{others.length})
                            </span>
                          </div>
                          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 gap-2">
                            {others.map((w) => renderCard(w, true))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-2.5 pb-2">
                    {displayedWords.map((w) => renderCard(w, false))}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>

        {/* Footer: Active Status & Close Button */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className={`px-3 py-1 rounded-xl text-xs font-black flex items-center gap-1.5 shrink-0 ${
              isBasketModeActive
                ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-700'
                : activeCount >= 4
                ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
                : 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300'
            }`}>
              <span className="w-2 h-2 rounded-full bg-current animate-pulse" />
              <span>
                {isBasketModeActive
                  ? language === 'ja'
                    ? `🧺 マイデッキ: ${activeCount}語 有効`
                    : `🧺 My Deck: ${activeCount} Custom Words Active`
                  : colorShapeDeckState.isCombining
                  ? language === 'ja'
                    ? `${colorShapeDeckState.colorKeys.length}色 × ${colorShapeDeckState.shapeKeys.length}形 = ${colorShapeDeckState.comboCount}通り 有効`
                    : `${colorShapeDeckState.colorKeys.length} Colors × ${colorShapeDeckState.shapeKeys.length} Shapes = ${colorShapeDeckState.comboCount} Combos`
                  : language === 'ja'
                    ? `${activeCount} / 全${totalCandidates}語 有効`
                    : `${activeCount} of ${totalCandidates} Words Active`}
              </span>
            </span>

            {isBasketModeActive ? (
              <button
                type="button"
                onClick={() => { playPop(); setIsCustomDeckActive(false); }}
                className="text-[11px] font-black text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw size={11} />
                <span>{language === 'ja' ? '単元・テーマに戻す' : 'Use Unit/Theme instead'}</span>
              </button>
            ) : excludedWordIds.length > 0 && (
              <button
                type="button"
                onClick={() => { playPop(); includeAllWords(); }}
                className="text-[11px] font-black text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw size={11} />
                <span>{language === 'ja' ? '除外をリセット' : 'Reset exclusions'}</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              playPop();
              setVocabularyScope('CURRENT');
              closeWordFilterModal();
            }}
            className={`px-5 py-2 rounded-2xl active:scale-95 text-white font-black text-xs transition-all shadow-md flex items-center gap-1.5 cursor-pointer shrink-0 ${
              isBasketModeActive
                ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            <Sparkles size={14} className={isBasketModeActive ? 'text-slate-950' : 'text-amber-300'} />
            <span>
              {isBasketModeActive
                ? language === 'ja' ? 'マイデッキでプレイ' : 'Play with My Deck'
                : language === 'ja' ? 'このデッキでプレイ' : 'Apply & Play Games'}
            </span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  )}

  <MarbleGameModal
    isOpen={isMarbleModalOpen}
    onClose={() => setIsMarbleModalOpen(false)}
  />

  <UnitAimsModal
    isOpen={isUnitAimsModalOpen}
    onClose={() => setIsUnitAimsModalOpen(false)}
    grade={activeGrade}
    unitString={activeUnit}
    onLaunchMarbleGame={() => {
      setIsUnitAimsModalOpen(false);
      setIsMarbleModalOpen(true);
    }}
  />
  </>
  );
};
