import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import { VocabularyItem, GradeLevel } from '@data/types';
import { useClassroom } from './ClassroomContext';
import { parseSchoolAndClassFromPath } from '@/types/roster';
import type { ShapeColorName, ShapeType } from '@/components/common/Shape';
import {
  buildCombinedColorShapeDeck,
  createSyntheticBonusWord,
  inspectColorShapeDeck,
  isColorVocabWord,
  isShapeVocabWord,
} from '@/utils/colorShapeDeck';

export type VocabularyScope = 'CURRENT' | 'GRADE_ALL' | 'PRIOR_REVIEW' | 'ALL_ELEMENTARY';

export interface ColorShapeDeckState {
  hasColorsInRaw: boolean;
  hasShapesInRaw: boolean;
  canCombineRaw: boolean;
  canCombine: boolean;
  isCombining: boolean;
  isColorsOnlyActive: boolean;
  isShapesOnlyActive: boolean;
  colorKeys: ShapeColorName[];
  shapeKeys: ShapeType[];
  comboCount: number;
  baseActiveCount: number;
}

export const PRIOR_GRADES_MAP: Record<GradeLevel, GradeLevel[]> = {
  'KD_3yo': [],
  'KD_4yo': ['KD_3yo'],
  'KD_5yo': ['KD_3yo', 'KD_4yo'],
  'ES_G1': [],
  'ES_G2': ['ES_G1'],
  'ES_G3': ['ES_G1', 'ES_G2'],
  'ES_G4': ['ES_G1', 'ES_G2', 'ES_G3'],
  'ES_G5': ['ES_G1', 'ES_G2', 'ES_G3', 'ES_G4'],
  'ES_G6': ['ES_G1', 'ES_G2', 'ES_G3', 'ES_G4', 'ES_G5'],
  'JHS_G1': ['ES_G1', 'ES_G2', 'ES_G3', 'ES_G4', 'ES_G5', 'ES_G6'],
  'JHS_G2': ['ES_G1', 'ES_G2', 'ES_G3', 'ES_G4', 'ES_G5', 'ES_G6', 'JHS_G1'],
  'JHS_G3': ['ES_G1', 'ES_G2', 'ES_G3', 'ES_G4', 'ES_G5', 'ES_G6', 'JHS_G1', 'JHS_G2'],
};

export const CUMULATIVE_GRADES_MAP: Record<GradeLevel, GradeLevel[]> = {
  'KD_3yo': ['KD_3yo'],
  'KD_4yo': ['KD_3yo', 'KD_4yo'],
  'KD_5yo': ['KD_3yo', 'KD_4yo', 'KD_5yo'],
  'ES_G1': ['ES_G1'],
  'ES_G2': ['ES_G1', 'ES_G2'],
  'ES_G3': ['ES_G1', 'ES_G2', 'ES_G3'],
  'ES_G4': ['ES_G1', 'ES_G2', 'ES_G3', 'ES_G4'],
  'ES_G5': ['ES_G1', 'ES_G2', 'ES_G3', 'ES_G4', 'ES_G5'],
  'ES_G6': ['ES_G1', 'ES_G2', 'ES_G3', 'ES_G4', 'ES_G5', 'ES_G6'],
  'JHS_G1': ['ES_G1', 'ES_G2', 'ES_G3', 'ES_G4', 'ES_G5', 'ES_G6', 'JHS_G1'],
  'JHS_G2': ['ES_G1', 'ES_G2', 'ES_G3', 'ES_G4', 'ES_G5', 'ES_G6', 'JHS_G1', 'JHS_G2'],
  'JHS_G3': ['ES_G1', 'ES_G2', 'ES_G3', 'ES_G4', 'ES_G5', 'ES_G6', 'JHS_G1', 'JHS_G2', 'JHS_G3'],
};

export interface VocabularyClueEntry {
  three_hints?: VocabularyItem['three_hints'];
  target_dialogues?: VocabularyItem['target_dialogues'];
  target_sentences?: VocabularyItem['target_sentences'];
}

interface VocabularyPackMeta {
  url: string;
  hash: string;
  wordCount: number;
  grades: GradeLevel[];
}

interface VocabularyManifest {
  version: string;
  coreHash: string;
  cluesHash: string;
  hintsBankHash?: string;
  packs?: Record<string, VocabularyPackMeta>;
  wordCount: number;
  packWordCount?: number;
}

const VOCAB_CACHE_NAME = 'levi-sensei-vocab-v1';
const CORE_URL = '/data/master_vocabulary.json';
const CLUES_URL = '/data/vocabulary_clues.json';
const MANIFEST_URL = '/data/vocabulary_manifest.json';
const LS_CORE_HASH_KEY = 'levi_vocab_core_hash';
const LS_CLUES_HASH_KEY = 'levi_vocab_clues_hash';

let cachedCluesData: Record<string, VocabularyClueEntry> | null = null;
let cluesFetchPromise: Promise<Record<string, VocabularyClueEntry>> | null = null;
let latestManifestCluesHash: string | null = null;
let latestManifestPacks: Record<string, VocabularyPackMeta> | null = null;
const loadedPackIds = new Set<string>();

function buildDerivedAudioSuite(w: VocabularyItem): Record<string, string> | undefined {
  const sf = w.sound_file || '';
  const existing = w.audio_suite || {};
  if (sf.endsWith('_jenny.mp3')) {
    return {
      jenny: sf,
      andrew: sf.replace(/_jenny\.mp3$/, '_andrew.mp3'),
      ana: sf.replace(/_jenny\.mp3$/, '_ana.mp3'),
      ja: sf.replace(/_jenny\.mp3$/, '_nanami.mp3'),
      ...existing
    };
  }
  return Object.keys(existing).length > 0 ? existing : undefined;
}

function normalizeVocabularyItem(w: VocabularyItem, clue?: VocabularyClueEntry): VocabularyItem {
  const enTrimmed = (w.english || '').trim();
  const alphaOnly = enTrimmed.replace(/[^a-zA-Z]/g, '');
  const audioSuite = buildDerivedAudioSuite(w);
  const suite = audioSuite || {};
  const mediaByGradeImage = w.media_by_grade
    ? Object.values(w.media_by_grade).find(m => m?.card_image)?.card_image || ''
    : '';
  return {
    ...w,
    audio_suite: audioSuite,
    primary_audio: w.primary_audio || w.sound_file || suite.en_jenny || suite.jenny || '',
    primary_image: w.primary_image || w.card_image || w.hwg_card_illust || mediaByGradeImage || w.hwg_card_full || '',
    letter_count: w.letter_count ?? (alphaOnly.length || enTrimmed.length),
    first_letter: w.first_letter || (alphaOnly.charAt(0) || enTrimmed.charAt(0)).toUpperCase(),
    normalized_english: w.normalized_english || enTrimmed.toLowerCase(),
    canonical_key: w.canonical_key || enTrimmed.toLowerCase(),
    three_hints: clue?.three_hints || w.three_hints,
    target_dialogues: clue?.target_dialogues || w.target_dialogues || [],
    target_sentences: clue?.target_sentences || w.target_sentences || []
  };
}

async function fetchJsonWithCache<T>(
  url: string,
  expectedHash: string | null,
  lsHashKey: string
): Promise<T> {
  const canUseCache = typeof window !== 'undefined' && 'caches' in window;
  if (canUseCache && expectedHash) {
    try {
      const storedHash = localStorage.getItem(lsHashKey);
      if (storedHash === expectedHash) {
        const cache = await window.caches.open(VOCAB_CACHE_NAME);
        const cachedRes = await cache.match(url);
        if (cachedRes) {
          return (await cachedRes.json()) as T;
        }
      }
    } catch {
      // Fallback to network fetch
    }
  }

  const fetchUrl = expectedHash ? `${url}?v=${encodeURIComponent(expectedHash)}` : url;
  const res = await fetch(fetchUrl, expectedHash ? { cache: 'no-cache' } : undefined);
  if (!res.ok) throw new Error(`HTTP status ${res.status} for ${url}`);

  if (canUseCache) {
    try {
      const cache = await window.caches.open(VOCAB_CACHE_NAME);
      await cache.put(url, res.clone());
      if (expectedHash) {
        localStorage.setItem(lsHashKey, expectedHash);
      }
    } catch {
      // Ignore storage quota errors
    }
  }

  return (await res.json()) as T;
}

export async function loadVocabularyCluesMap(expectedHashOverride?: string | null): Promise<Record<string, VocabularyClueEntry>> {
  if (cachedCluesData) return cachedCluesData;
  if (!cluesFetchPromise) {
    cluesFetchPromise = (async () => {
      try {
        const expectedHash =
          expectedHashOverride ??
          latestManifestCluesHash ??
          (typeof window !== 'undefined' ? localStorage.getItem(LS_CLUES_HASH_KEY) : null);
        const data = await fetchJsonWithCache<Record<string, VocabularyClueEntry>>(
          CLUES_URL,
          expectedHash,
          LS_CLUES_HASH_KEY
        );
        cachedCluesData = data || {};
        return cachedCluesData;
      } catch (err) {
        console.warn('Failed to load vocabulary clues:', err);
        cachedCluesData = {};
        return cachedCluesData;
      }
    })();
  }
  return cluesFetchPromise;
}

export interface SavedDeckPreset {
  id: string;
  name: string;
  wordIds: string[];
  createdAt: number;
}

export interface VocabularyContextType {
  allWords: VocabularyItem[];
  allCoreWords: VocabularyItem[];
  filteredWords: VocabularyItem[];
  rawFilteredWords: VocabularyItem[];
  gradeWords: VocabularyItem[];
  cumulativeGradeWords: VocabularyItem[];
  scopedWords: VocabularyItem[];
  vocabularyScope: VocabularyScope;
  setVocabularyScope: (scope: VocabularyScope) => void;
  browseAllGrades: boolean;
  setBrowseAllGrades: (val: boolean) => void;
  getWordsForScope: (scope: VocabularyScope, targetGrade?: GradeLevel) => VocabularyItem[];
  getWordsForUnits: (units: string[], targetGrade?: GradeLevel) => VocabularyItem[];
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  availableUnits: string[];
  totalWordsCount: number;
  isLoading: boolean;
  areCluesLoaded: boolean;
  ensureCluesLoaded: () => Promise<void>;
  // Word Pool Curation (Subtractive for current Unit/Theme)
  excludedWordIds: string[];
  toggleWordExcluded: (id: string) => void;
  includeAllWords: () => void;
  excludeAllWords: () => void;
  selectRandomWords: (count: number) => void;
  selectSingularWordsOnly: () => void;
  selectPluralWordsOnly: () => void;
  selectUppercaseOnly: () => void;
  selectLowercaseOnly: () => void;
  selectLetterRange: (fromChar: string, toChar: string) => void;
  selectTextbookHalf: (half: 'FIRST_HALF' | 'SECOND_HALF') => void;
  selectColorsOnly: () => void;
  selectShapesOnly: () => void;
  setWordsExcluded: (ids: string[], excluded: boolean) => void;
  // Persistent Cross-Grade Lesson Basket (Additive Custom Mix Deck)
  customDeckIds: string[];
  customDeckWords: VocabularyItem[];
  isCustomDeckActive: boolean;
  setIsCustomDeckActive: (active: boolean) => void;
  toggleWordInCustomDeck: (id: string) => void;
  addWordsToCustomDeck: (ids: string[]) => void;
  removeWordsFromCustomDeck: (ids: string[]) => void;
  clearCustomDeck: () => void;
  isWordInCustomDeck: (id: string) => boolean;
  savedDeckPresets: SavedDeckPreset[];
  saveDeckPreset: (name: string) => void;
  loadDeckPreset: (presetId: string) => void;
  deleteDeckPreset: (presetId: string) => void;
  combineColorShapes: boolean;
  setCombineColorShapes: (combine: boolean) => void;
  colorShapeDeckState: ColorShapeDeckState;
  isWordExcluded: (id: string) => boolean;
  isWordFilterModalOpen: boolean;
  setIsWordFilterModalOpen: (open: boolean) => void;
  openWordFilterModal: () => void;
  closeWordFilterModal: () => void;
}

const CUSTOM_DECK_PRESETS_KEY = 'levi_sensei_saved_deck_presets_v1';

const VocabularyContext = createContext<VocabularyContextType | null>(null);

export const VocabularyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { activeGrade, activeCategory, activeUnit, selectedUnits, activeSchool, activeClassId } = useClassroom();
  const [allWords, setAllWords] = useState<VocabularyItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [areCluesLoaded, setAreCluesLoaded] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [vocabularyScope, setVocabularyScope] = useState<VocabularyScope>('CURRENT');
  const [browseAllGrades, setBrowseAllGrades] = useState<boolean>(false);
  const [excludedWordIds, setExcludedWordIds] = useState<string[]>([]);
  const [isWordFilterModalOpen, setIsWordFilterModalOpen] = useState<boolean>(false);
  const [combineColorShapes, setCombineColorShapes] = useState<boolean>(true);

  const customDeckStorageKey = `levi_sensei_custom_deck_${activeSchool}_${activeClassId}`;

  const [customDeckIds, setCustomDeckIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(customDeckStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.wordIds)) return parsed.wordIds;
      }
    } catch {}
    return [];
  });

  const [isCustomDeckActive, setIsCustomDeckActive] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem(customDeckStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed?.active === 'boolean' && Array.isArray(parsed?.wordIds) && parsed.wordIds.length > 0) {
          return parsed.active;
        }
      }
    } catch {}
    return false;
  });

  const [savedDeckPresets, setSavedDeckPresets] = useState<SavedDeckPreset[]>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_DECK_PRESETS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  // Load class-scoped custom deck when switching school/class (never resets on grade/unit/category change!)
  const prevDeckKeyRef = React.useRef<string>(customDeckStorageKey);
  useEffect(() => {
    if (prevDeckKeyRef.current === customDeckStorageKey) return;
    prevDeckKeyRef.current = customDeckStorageKey;
    try {
      const raw = localStorage.getItem(customDeckStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        const ids = Array.isArray(parsed?.wordIds) ? parsed.wordIds : [];
        setCustomDeckIds(ids);
        setIsCustomDeckActive(Boolean(parsed?.active && ids.length > 0));
      } else {
        setCustomDeckIds([]);
        setIsCustomDeckActive(false);
      }
    } catch {
      setCustomDeckIds([]);
      setIsCustomDeckActive(false);
    }
  }, [customDeckStorageKey]);

  // Persist current class's custom deck state
  useEffect(() => {
    try {
      localStorage.setItem(
        customDeckStorageKey,
        JSON.stringify({ wordIds: customDeckIds, active: isCustomDeckActive && customDeckIds.length > 0 })
      );
    } catch {}
  }, [customDeckStorageKey, customDeckIds, isCustomDeckActive]);

  // Persist named presets globally across classes
  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_DECK_PRESETS_KEY, JSON.stringify(savedDeckPresets));
    } catch {}
  }, [savedDeckPresets]);

  const ensureCluesLoaded = useCallback(async () => {
    const cluesMap = await loadVocabularyCluesMap();
    if (Object.keys(cluesMap).length > 0) {
      setAllWords(prev =>
        prev.map(w => {
          const clue = cluesMap[w.id];
          if (!clue) return w;
          return {
            ...w,
            three_hints: clue.three_hints || w.three_hints,
            target_dialogues: clue.target_dialogues || w.target_dialogues || [],
            target_sentences: clue.target_sentences || w.target_sentences || []
          };
        })
      );
      setAreCluesLoaded(true);
    }
  }, []);

  // Capture direct live-game/setup join flag synchronously at initial render before StudentPortal cleans the address bar
  const [isQuizJoinBoot] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      const params = new URLSearchParams(window.location.search);
      const parsedPath = parseSchoolAndClassFromPath(window.location.pathname);
      return Boolean(
        params.has('pin') ||
        params.has('room') ||
        params.has('setup') ||
        parsedPath.pin ||
        parsedPath.setupCode
      );
    } catch {
      return false;
    }
  });

  useEffect(() => {
    let mounted = true;
    const canUseCache = typeof window !== 'undefined' && 'caches' in window;

    async function initVocabulary() {
      let servedFromCache = false;

      // 1. Instant Stale-While-Revalidate read from Cache Storage if available
      if (canUseCache) {
        try {
          const cache = await window.caches.open(VOCAB_CACHE_NAME);
          const cachedRes = await cache.match(CORE_URL);
          if (cachedRes) {
            const cachedData = (await cachedRes.json()) as VocabularyItem[];
            if (mounted && Array.isArray(cachedData) && cachedData.length > 0) {
              setAllWords(cachedData.map(w => normalizeVocabularyItem(w, cachedCluesData?.[w.id])));
              setIsLoading(false);
              servedFromCache = true;
            }
          }
        } catch {
          // Ignore cache read error
        }
      }

      // 2. Check lightweight manifest to verify hash or fetch fresh payload
      try {
        let manifest: VocabularyManifest | null = null;
        try {
          const mRes = await fetch(MANIFEST_URL, { cache: 'no-cache' });
          if (mRes.ok) {
            manifest = (await mRes.json()) as VocabularyManifest;
          }
        } catch {
          // Offline or manifest missing
        }

        const storedCoreHash = typeof window !== 'undefined' ? localStorage.getItem(LS_CORE_HASH_KEY) : null;
        const needsFreshCore = !servedFromCache || (manifest?.coreHash && manifest.coreHash !== storedCoreHash);

        if (manifest?.cluesHash) {
          latestManifestCluesHash = manifest.cluesHash;
          const storedCluesHash = localStorage.getItem(LS_CLUES_HASH_KEY);
          if (storedCluesHash && storedCluesHash !== manifest.cluesHash) {
            cachedCluesData = null;
            cluesFetchPromise = null;
          }
        }

        if (needsFreshCore) {
          // On direct student quiz joins (?pin= / ?room= / ?setup= or compact /FTK54/5412, /S/2301), stagger cold uncached 1MB vocab downloads
          // so 35 iPads on classroom Wi-Fi prioritize Firebase Auth + lobby join before syncing solo dictionary data.
          if (isQuizJoinBoot && !servedFromCache) {
            const jitterMs = 4000 + Math.floor(Math.random() * 4000);
            await new Promise((resolve) => setTimeout(resolve, jitterMs));
            if (!mounted) return;
          }
          const freshData = await fetchJsonWithCache<VocabularyItem[]>(
            CORE_URL,
            manifest?.coreHash || null,
            LS_CORE_HASH_KEY
          );
          if (mounted) {
            setAllWords(freshData.map(w => normalizeVocabularyItem(w, cachedCluesData?.[w.id])));
            setIsLoading(false);
          }
        }
      } catch (err) {
        if (!servedFromCache) {
          console.error('Failed to load master vocabulary:', err);
          if (mounted) setIsLoading(false);
        }
      }

      // 3. Low-priority idle pre-warming of pedagogical clues after initial UI paint
      // Skip automatic clues prewarm during direct live quiz joins to keep classroom Wi-Fi clear.
      if (!isQuizJoinBoot) {
        const scheduleIdle =
          typeof window !== 'undefined' && 'requestIdleCallback' in window
            ? (cb: () => void) => (window as any).requestIdleCallback(cb, { timeout: 3000 })
            : (cb: () => void) => setTimeout(cb, 1500);

        scheduleIdle(() => {
          if (mounted) {
            ensureCluesLoaded();
          }
        });
      }
    }

    initVocabulary();
    return () => {
      mounted = false;
    };
  }, [ensureCluesLoaded]);

  const allCoreWords = useMemo(() => {
    return allWords.filter(w => w.tier !== 'expanded');
  }, [allWords]);

  // 1. Filter by Active Grade (quarantine tier='expanded' world flags from default grade pools)
  const allGradeWordsIncludingExpanded = useMemo(() => {
    return allWords.filter(w => w.grades && w.grades.includes(activeGrade));
  }, [allWords, activeGrade]);

  const gradeWords = useMemo(() => {
    return allGradeWordsIncludingExpanded.filter(w => w.tier !== 'expanded');
  }, [allGradeWordsIncludingExpanded]);

  // 2. Discover available units for this grade with natural numerical sorting (includes opt-in World Flags unit)
  const availableUnits = useMemo(() => {
    const unitsSet = new Set<string>();
    allGradeWordsIncludingExpanded.forEach(w => {
      const gm = w.media_by_grade && w.media_by_grade[activeGrade];
      if (gm && gm.unit) {
        unitsSet.add(gm.unit);
      }
      if (gm && Array.isArray(gm.additional_units)) {
        gm.additional_units.forEach(u => {
          if (u) unitsSet.add(u);
        });
      }
    });
    return Array.from(unitsSet).sort((a, b) => {
      const getRank = (u: string): [number, number, number] => {
        if (/^World Flags/i.test(u)) return [4, 0, 0];
        const sdgMatch = u.match(/^SDGs\s+Unit\s+(\d+)/i);
        if (sdgMatch) return [3, parseInt(sdgMatch[1], 10), 0];
        if (/Bonus\s*&\s*Extra/i.test(u)) return [2, 99, 0];
        const unitBonusMatch = u.match(/^Unit\s+(\d+)\s+Bonus/i);
        if (unitBonusMatch) return [1, parseInt(unitBonusMatch[1], 10), 1];
        const unitMatch = u.match(/^Unit\s+(\d+)/i);
        if (unitMatch) return [1, parseInt(unitMatch[1], 10), 0];
        return [2, 0, 0];
      };
      const [ra1, ra2, ra3] = getRank(a);
      const [rb1, rb2, rb3] = getRank(b);
      if (ra1 !== rb1) return ra1 - rb1;
      if (ra2 !== rb2) return ra2 - rb2;
      if (ra3 !== rb3) return ra3 - rb3;
      return a.localeCompare(b);
    });
  }, [allGradeWordsIncludingExpanded, activeGrade]);

  // Cumulative words learned up to and including activeGrade (core curriculum only)
  const cumulativeGradeWords = useMemo(() => {
    const allowedGrades = CUMULATIVE_GRADES_MAP[activeGrade] || [activeGrade];
    return allWords.filter(
      w => w.tier !== 'expanded' && w.grades && w.grades.some(g => allowedGrades.includes(g as GradeLevel))
    );
  }, [allWords, activeGrade]);

  // 3. Raw Filtered Words (Grade + Category + Unit + Search before exclusion)
  const rawFilteredWords = useMemo(() => {
    const isUnitLocked = !browseAllGrades && ((selectedUnits && selectedUnits.length > 0) || activeUnit !== 'ALL');
    const isCategoryOrSearchActive = activeCategory !== 'ALL' || searchQuery.trim().length > 0;

    // If a specific textbook unit is selected, allow expanded words (e.g. "World Flags: Countries of the World")
    // while keeping "All Units" / category / search pools strictly core-curriculum.
    // When browseAllGrades is ON (Studio "All" pill), draw from the full elementary/JHS core library!
    const basePool = isUnitLocked
      ? allGradeWordsIncludingExpanded
      : browseAllGrades || activeCategory === '09_color_shape'
      ? allCoreWords
      : isCategoryOrSearchActive
      ? cumulativeGradeWords
      : gradeWords;

    const matched = basePool.filter(w => {
      // Category match
      if (activeCategory !== 'ALL' && w.category !== activeCategory) {
        return false;
      }
      // Multi-Unit or Single-Unit match (official textbook chapter + additional_units)
      if (!browseAllGrades && selectedUnits && selectedUnits.length > 0) {
        const gm = w.media_by_grade && w.media_by_grade[activeGrade];
        const wordUnits = gm ? [gm.unit, ...(gm.additional_units || [])].filter(Boolean) as string[] : [];
        if (!wordUnits.some(u => selectedUnits.includes(u))) return false;
      } else if (!browseAllGrades && activeUnit !== 'ALL') {
        const gm = w.media_by_grade && w.media_by_grade[activeGrade];
        const wordUnits = gm ? [gm.unit, ...(gm.additional_units || [])].filter(Boolean) as string[] : [];
        if (!wordUnits.includes(activeUnit)) return false;
      }
      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesEn = w.english.toLowerCase().includes(q);
        const matchesJp = (w.ja_kanji && w.ja_kanji.includes(q)) || (w.ja_hiragana && w.ja_hiragana.includes(q));
        const matchesKat = w.en_katakana && w.en_katakana.includes(q);
        if (!matchesEn && !matchesJp && !matchesKat) return false;
      }
      return true;
    });

    // Include bonus `gold` & `oval` as first-class toggleable cards in Colors & Shapes decks
    const rawCheck = inspectColorShapeDeck(matched);
    if (activeCategory === '09_color_shape' || rawCheck.canCombine) {
      const extras: VocabularyItem[] = [];
      const matchesSearch = (w: VocabularyItem) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase().trim();
        return (
          w.english.toLowerCase().includes(q) ||
          (w.ja_kanji && w.ja_kanji.includes(q)) ||
          (w.ja_hiragana && w.ja_hiragana.includes(q)) ||
          (w.en_katakana && w.en_katakana.includes(q))
        );
      };
      if (rawCheck.hasColorsInPool && !matched.some(w => w.english.toLowerCase() === 'gold')) {
        const goldWord = createSyntheticBonusWord('gold', [activeGrade]);
        if (matchesSearch(goldWord)) extras.push(goldWord);
      }
      if (rawCheck.hasShapesInPool && !matched.some(w => w.english.toLowerCase() === 'oval')) {
        const ovalWord = createSyntheticBonusWord('oval', [activeGrade]);
        if (matchesSearch(ovalWord)) extras.push(ovalWord);
      }
      if (extras.length > 0) {
        return [...matched, ...extras];
      }
    }

    return matched;
  }, [allCoreWords, allGradeWordsIncludingExpanded, gradeWords, cumulativeGradeWords, browseAllGrades, activeCategory, activeUnit, selectedUnits, searchQuery, activeGrade]);

  // 4. Reset exclusions whenever curriculum unit, grade, category, or selected bundles change
  useEffect(() => {
    setExcludedWordIds([]);
  }, [activeGrade, activeCategory, activeUnit, selectedUnits, browseAllGrades]);

  // Resolve persistent cross-grade Lesson Basket words in pick order
  const customDeckWords = useMemo(() => {
    if (customDeckIds.length === 0) return [];
    const byId = new Map<string, VocabularyItem>();
    for (const w of allWords) {
      byId.set(w.id, w);
    }
    const resolved: VocabularyItem[] = [];
    for (const id of customDeckIds) {
      const found = byId.get(id);
      if (found) {
        resolved.push(found);
      } else if (id === 'bonus_color_gold') {
        resolved.push(createSyntheticBonusWord('gold', [activeGrade]));
      } else if (id === 'bonus_shape_oval') {
        resolved.push(createSyntheticBonusWord('oval', [activeGrade]));
      }
    }
    return resolved;
  }, [customDeckIds, allWords, activeGrade]);

  // 5. Base Active Filtered Words (checked ingredient cards before Color × Shape combination)
  const baseFilteredWords = useMemo(() => {
    if (isCustomDeckActive && customDeckWords.length > 0) {
      return customDeckWords;
    }
    if (excludedWordIds.length === 0) return rawFilteredWords;
    const excludedSet = new Set(excludedWordIds);
    return rawFilteredWords.filter(w => !excludedSet.has(w.id));
  }, [isCustomDeckActive, customDeckWords, rawFilteredWords, excludedWordIds]);

  const rawColorShapeSummary = useMemo(
    () => inspectColorShapeDeck(rawFilteredWords),
    [rawFilteredWords]
  );

  const activeColorShapeSummary = useMemo(
    () => inspectColorShapeDeck(baseFilteredWords),
    [baseFilteredWords]
  );

  const colorShapeDeckState = useMemo<ColorShapeDeckState>(() => {
    const isCombining = combineColorShapes && activeColorShapeSummary.canCombine;
    const isColorsOnlyActive =
      baseFilteredWords.length > 0 &&
      activeColorShapeSummary.hasColorsInPool &&
      !activeColorShapeSummary.hasShapesInPool &&
      baseFilteredWords.every(w => isColorVocabWord(w));
    const isShapesOnlyActive =
      baseFilteredWords.length > 0 &&
      activeColorShapeSummary.hasShapesInPool &&
      !activeColorShapeSummary.hasColorsInPool &&
      baseFilteredWords.every(w => isShapeVocabWord(w));

    return {
      hasColorsInRaw: rawColorShapeSummary.hasColorsInPool,
      hasShapesInRaw: rawColorShapeSummary.hasShapesInPool,
      canCombineRaw: rawColorShapeSummary.canCombine,
      canCombine: activeColorShapeSummary.canCombine,
      isCombining,
      isColorsOnlyActive,
      isShapesOnlyActive,
      colorKeys: activeColorShapeSummary.colorKeys,
      shapeKeys: activeColorShapeSummary.shapeKeys,
      comboCount: activeColorShapeSummary.comboCount,
      baseActiveCount: baseFilteredWords.length,
    };
  }, [rawColorShapeSummary, activeColorShapeSummary, combineColorShapes, baseFilteredWords]);

  // Active Filtered Words consumed by all classroom games (synthesizes Color × Shape combos when active)
  const filteredWords = useMemo(() => {
    if (colorShapeDeckState.isCombining) {
      return buildCombinedColorShapeDeck(baseFilteredWords, activeGrade);
    }
    return baseFilteredWords;
  }, [colorShapeDeckState.isCombining, baseFilteredWords, activeGrade]);

  // 6. Word Curation Actions
  const toggleWordExcluded = useCallback((id: string) => {
    setExcludedWordIds(prev => 
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  }, []);

  const setWordsExcluded = useCallback((ids: string[], excluded: boolean) => {
    if (ids.length === 0) return;
    const targetSet = new Set(ids);
    setExcludedWordIds(prev => {
      if (excluded) {
        const next = new Set(prev);
        ids.forEach(id => next.add(id));
        return Array.from(next);
      }
      return prev.filter(id => !targetSet.has(id));
    });
  }, []);

  const includeAllWords = useCallback(() => {
    setExcludedWordIds([]);
  }, []);

  const excludeAllWords = useCallback(() => {
    setExcludedWordIds(rawFilteredWords.map(w => w.id));
  }, [rawFilteredWords]);

  const selectRandomWords = useCallback((count: number) => {
    if (rawFilteredWords.length <= count) {
      setExcludedWordIds([]);
      return;
    }
    const shuffled = [...rawFilteredWords].sort(() => Math.random() - 0.5);
    const chosenIds = new Set(shuffled.slice(0, count).map(w => w.id));
    const toExclude = rawFilteredWords.filter(w => !chosenIds.has(w.id)).map(w => w.id);
    setExcludedWordIds(toExclude);
  }, [rawFilteredWords]);

  const selectSingularWordsOnly = useCallback(() => {
    const toExclude = rawFilteredWords.filter(w => w.is_plural).map(w => w.id);
    setExcludedWordIds(toExclude);
  }, [rawFilteredWords]);

  const selectPluralWordsOnly = useCallback(() => {
    const toExclude = rawFilteredWords.filter(w => !w.is_plural).map(w => w.id);
    setExcludedWordIds(toExclude);
  }, [rawFilteredWords]);

  const selectUppercaseOnly = useCallback(() => {
    const toExclude = rawFilteredWords.filter(w => {
      const isLetter = w.category === '16_alphabet' || (w.english.length === 1 && /^[a-zA-Z]$/.test(w.english));
      return !(isLetter && w.english === w.english.toUpperCase());
    }).map(w => w.id);
    setExcludedWordIds(toExclude);
  }, [rawFilteredWords]);

  const selectLowercaseOnly = useCallback(() => {
    const toExclude = rawFilteredWords.filter(w => {
      const isLetter = w.category === '16_alphabet' || (w.english.length === 1 && /^[a-zA-Z]$/.test(w.english));
      return !(isLetter && w.english === w.english.toLowerCase());
    }).map(w => w.id);
    setExcludedWordIds(toExclude);
  }, [rawFilteredWords]);

  const selectLetterRange = useCallback((fromChar: string, toChar: string) => {
    const fromCode = fromChar.toLowerCase().charCodeAt(0);
    const toCode = toChar.toLowerCase().charCodeAt(0);

    // Check if user currently has filtered strictly to uppercase or lowercase
    const letterWords = rawFilteredWords.filter(w => w.category === '16_alphabet' || (w.english.length === 1 && /^[a-zA-Z]$/.test(w.english)));
    const activeLetterWords = letterWords.filter(w => !excludedWordIds.includes(w.id));
    const onlyUpperActive = activeLetterWords.length > 0 && activeLetterWords.every(w => w.english === w.english.toUpperCase());
    const onlyLowerActive = activeLetterWords.length > 0 && activeLetterWords.every(w => w.english === w.english.toLowerCase());

    const toExclude = rawFilteredWords.filter(w => {
      const isLetter = w.category === '16_alphabet' || (w.english.length === 1 && /^[a-zA-Z]$/.test(w.english));
      if (!isLetter) return true;
      const code = w.english.toLowerCase().charCodeAt(0);
      if (code < fromCode || code > toCode) return true;
      if (onlyUpperActive && w.english !== w.english.toUpperCase()) return true;
      if (onlyLowerActive && w.english !== w.english.toLowerCase()) return true;
      return false;
    }).map(w => w.id);
    setExcludedWordIds(toExclude);
  }, [rawFilteredWords, excludedWordIds]);

  const selectTextbookHalf = useCallback((half: 'FIRST_HALF' | 'SECOND_HALF') => {
    if (half === 'FIRST_HALF') {
      selectLetterRange('a', 'm');
    } else {
      selectLetterRange('n', 'z');
    }
  }, [selectLetterRange]);

  const selectColorsOnly = useCallback(() => {
    const toExclude = rawFilteredWords.filter(w => !isColorVocabWord(w)).map(w => w.id);
    setExcludedWordIds(toExclude);
  }, [rawFilteredWords]);

  const selectShapesOnly = useCallback(() => {
    const toExclude = rawFilteredWords.filter(w => !isShapeVocabWord(w)).map(w => w.id);
    setExcludedWordIds(toExclude);
  }, [rawFilteredWords]);

  const isWordExcluded = useCallback((id: string) => {
    return excludedWordIds.includes(id);
  }, [excludedWordIds]);

  // Persistent Cross-Grade Lesson Basket Actions
  const customDeckIdSet = useMemo(() => new Set(customDeckIds), [customDeckIds]);

  const isWordInCustomDeck = useCallback((id: string) => {
    return customDeckIdSet.has(id);
  }, [customDeckIdSet]);

  const toggleWordInCustomDeck = useCallback((id: string) => {
    setCustomDeckIds(prev => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter(x => x !== id) : [...prev, id];
      if (!exists) {
        setIsCustomDeckActive(true);
      } else if (next.length === 0) {
        setIsCustomDeckActive(false);
      }
      return next;
    });
  }, []);

  const addWordsToCustomDeck = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    setCustomDeckIds(prev => {
      const seen = new Set(prev);
      const added: string[] = [];
      for (const id of ids) {
        if (!seen.has(id)) {
          seen.add(id);
          added.push(id);
        }
      }
      return added.length > 0 ? [...prev, ...added] : prev;
    });
    setIsCustomDeckActive(true);
  }, []);

  const removeWordsFromCustomDeck = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    const removeSet = new Set(ids);
    setCustomDeckIds(prev => {
      const next = prev.filter(id => !removeSet.has(id));
      if (next.length === 0) setIsCustomDeckActive(false);
      return next;
    });
  }, []);

  const clearCustomDeck = useCallback(() => {
    setCustomDeckIds([]);
    setIsCustomDeckActive(false);
  }, []);

  const saveDeckPreset = useCallback((name: string) => {
    const trimmed = name.trim();
    if (!trimmed || customDeckIds.length === 0) return;
    const preset: SavedDeckPreset = {
      id: `preset_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      wordIds: [...customDeckIds],
      createdAt: Date.now()
    };
    setSavedDeckPresets(prev => [preset, ...prev.filter(p => p.name.toLowerCase() !== trimmed.toLowerCase())]);
  }, [customDeckIds]);

  const loadDeckPreset = useCallback((presetId: string) => {
    const found = savedDeckPresets.find(p => p.id === presetId);
    if (!found || found.wordIds.length === 0) return;
    setCustomDeckIds([...found.wordIds]);
    setIsCustomDeckActive(true);
  }, [savedDeckPresets]);

  const deleteDeckPreset = useCallback((presetId: string) => {
    setSavedDeckPresets(prev => prev.filter(p => p.id !== presetId));
  }, []);

  const openWordFilterModal = useCallback(() => setIsWordFilterModalOpen(true), []);
  const closeWordFilterModal = useCallback(() => setIsWordFilterModalOpen(false), []);

  // 7. Reset Vocabulary Scope to 'CURRENT' whenever the active grade changes
  useEffect(() => {
    setVocabularyScope('CURRENT');
  }, [activeGrade]);

  // 8. Compute Words by Specific Units
  const getWordsForUnits = useCallback((units: string[], targetGrade: GradeLevel = activeGrade): VocabularyItem[] => {
    if (!units || units.length === 0) return [];
    return allWords.filter(w => {
      if (!w.grades || !w.grades.includes(targetGrade)) return false;
      const gm = w.media_by_grade && w.media_by_grade[targetGrade];
      if (!gm) return false;
      const wordUnits = [gm.unit, ...(gm.additional_units || [])].filter(Boolean) as string[];
      return wordUnits.some(u => units.includes(u));
    });
  }, [allWords, activeGrade]);

  // 9. Compute Words by Scope
  const getWordsForScope = useCallback((scope: VocabularyScope, targetGrade: GradeLevel = activeGrade): VocabularyItem[] => {
    if (scope === 'CURRENT') {
      return filteredWords.length > 0 ? filteredWords : gradeWords;
    }
    if (scope === 'GRADE_ALL') {
      return allWords.filter(w => w.tier !== 'expanded' && w.grades && w.grades.includes(targetGrade));
    }
    if (scope === 'PRIOR_REVIEW') {
      const priorGrades = PRIOR_GRADES_MAP[targetGrade] || [];
      if (priorGrades.length === 0) return gradeWords;
      return allWords.filter(w => w.tier !== 'expanded' && w.grades && w.grades.some(g => priorGrades.includes(g as GradeLevel)));
    }
    if (scope === 'ALL_ELEMENTARY') {
      const cumGrades: GradeLevel[] = ['ES_G1', 'ES_G2', 'ES_G3', 'ES_G4', 'ES_G5', 'ES_G6'];
      return allWords.filter(w => w.tier !== 'expanded' && w.grades && w.grades.some(g => cumGrades.includes(g as GradeLevel)));
    }
    return gradeWords;
  }, [allWords, filteredWords, gradeWords, activeGrade]);

  const scopedWords = useMemo(() => {
    return getWordsForScope(vocabularyScope, activeGrade);
  }, [getWordsForScope, vocabularyScope, activeGrade]);

  return (
    <VocabularyContext.Provider value={{
      allWords,
      allCoreWords,
      filteredWords,
      rawFilteredWords,
      gradeWords,
      cumulativeGradeWords,
      scopedWords,
      vocabularyScope,
      setVocabularyScope,
      browseAllGrades,
      setBrowseAllGrades,
      getWordsForScope,
      getWordsForUnits,
      searchQuery,
      setSearchQuery,
      availableUnits,
      totalWordsCount: allWords.length,
      isLoading,
      areCluesLoaded,
      ensureCluesLoaded,
      excludedWordIds,
      toggleWordExcluded,
      setWordsExcluded,
      includeAllWords,
      excludeAllWords,
      selectRandomWords,
      selectSingularWordsOnly,
      selectPluralWordsOnly,
      selectUppercaseOnly,
      selectLowercaseOnly,
      selectLetterRange,
      selectTextbookHalf,
      selectColorsOnly,
      selectShapesOnly,
      customDeckIds,
      customDeckWords,
      isCustomDeckActive,
      setIsCustomDeckActive,
      toggleWordInCustomDeck,
      addWordsToCustomDeck,
      removeWordsFromCustomDeck,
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
      setIsWordFilterModalOpen,
      openWordFilterModal,
      closeWordFilterModal
    }}>
      {children}
    </VocabularyContext.Provider>
  );
};

export const useVocabulary = () => {
  const context = useContext(VocabularyContext);
  if (!context) throw new Error('useVocabulary must be used within VocabularyProvider');
  return context;
};
