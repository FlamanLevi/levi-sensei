import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  Bike,
  Building2,
  Camera,
  Check,
  CloudRain,
  CloudSnow,
  Compass,
  Eye,
  Footprints,
  Hammer,
  HelpCircle,
  Home,
  Lock,
  MessageCircle,
  Moon,
  MousePointerClick,
  Palette,
  RotateCw,
  Save,
  Smile,
  Sparkles,
  Sun,
  Sunset,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  Wand2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { useClassroom } from '@/context/ClassroomContext';
import { useAudio } from '@/context/AudioContext';
import { soundEffects } from '@/services/soundEffects';
import {
  ActiveModel,
  TIER1_CATALOG,
  TIER2_CATALOG,
  TIER3_CATALOG,
} from '../buildingCatalog';
import {
  BUILDING_PALETTE_KEYS,
  BuildingPlacementSpec,
  HOUSE_PALETTE_LIST,
} from '../townGenerator';
import { townAudio } from '../townAudio';
import { VirtualJoystickPad } from '../VirtualJoystickPad';
import {
  TIME_OF_DAY_ORDER,
  WEATHER_MODE_ORDER,
  type TimeOfDay,
  type WeatherMode,
} from '../weatherAndTimeSystem';
import {
  MayorPlayMode,
  MayorResidentSnapshot,
  TownBlueprint,
  deleteTownBlueprint,
  getActiveBlueprintId,
  listTownBlueprints,
  saveTownBlueprint,
  setActiveBlueprintId,
} from '../townBlueprint';
import {
  REPEATABLE_MODELS,
  autoFillRemainingLots,
  enrichSpecWithResidentialDna,
  getFootprintLabel,
  gridToWorldCoord,
  validatePlacement,
} from './lotValidator';
import {
  MAYOR_RANK_META,
  RANK_3_MODELS_G6,
  createStarterMayorBlueprint,
  evaluateMayorProgress,
  getMinimumRankForModel,
  getResidentSidewalkPosition,
  getUnlockedModelsForState,
} from './mayorSimulation';
import { QUEST_BY_ID } from './mayorQuests';
import {
  MayorCameraView,
  MayorToolMode,
  MayorTown3DStage,
  MayorTravelMode,
} from './MayorTown3DStage';
import { BuildingThumb } from './BuildingThumb';
import { ResidentDialogCard } from './ResidentDialogCard';
import { TownBlueprintModal } from './TownBlueprintModal';
import { MayorInstructionsModal } from './MayorInstructionsModal';

export interface MayorTownContainerProps {
  initialGrade?: 5 | 6;
  initialBlueprint?: TownBlueprint | null;
  onExit: () => void;
  onLaunchTownNavigator?: (blueprint: TownBlueprint) => void;
  onLaunchSkyRally?: (blueprint: TownBlueprint) => void;
}

type BuildTab = 'HOMES' | 'SHOPS' | 'CIVIC' | 'LANDMARKS';

const BUILD_TAB_MODELS: Record<BuildTab, ActiveModel[]> = {
  HOMES: ['HOUSE', 'APARTMENT', 'EMPTY_LOT', 'POLICE_BOX'],
  SHOPS: ['CONVENIENCE_STORE', 'RESTAURANT', 'BOOKSTORE', 'FLOWER_SHOP', 'POST_OFFICE', 'BUS_STOP'],
  CIVIC: [
    'PARK',
    'SCHOOL',
    'LIBRARY',
    'SUPERMARKET',
    'HOSPITAL',
    'FIRE_STATION',
    'POLICE_STATION',
    'STATION',
    'CITY_HALL',
    'MUSEUM',
    'GYM',
    'TEMPLE',
    'SHRINE',
    'GARDEN',
    'JUNIOR_HIGH_SCHOOL',
    'DEPARTMENT_STORE',
    'SWIMMING_POOL',
  ],
  LANDMARKS: ['ZOO', 'AQUARIUM', 'STADIUM', 'AMUSEMENT_PARK', 'CASTLE'],
};

function getCatalogDef(id: ActiveModel) {
  if (id in TIER3_CATALOG) return TIER3_CATALOG[id as keyof typeof TIER3_CATALOG];
  if (id in TIER2_CATALOG) return TIER2_CATALOG[id as keyof typeof TIER2_CATALOG];
  return TIER1_CATALOG[id as keyof typeof TIER1_CATALOG];
}

function getPalettesForModel(id: ActiveModel): string[] {
  if (id === 'HOUSE' || id === 'APARTMENT') return HOUSE_PALETTE_LIST;
  return BUILDING_PALETTE_KEYS[id] ?? [];
}

export const MayorTownContainer: React.FC<MayorTownContainerProps> = ({
  initialGrade,
  initialBlueprint,
  onExit,
  onLaunchTownNavigator,
  onLaunchSkyRally,
}) => {
  const { language: lang } = useLanguage();
  const { activeGrade, activeClassId } = useClassroom();
  const { isMuted, toggleMute } = useAudio();

  const resolvedGrade: 5 | 6 = useMemo(() => {
    if (initialGrade === 5 || initialGrade === 6) return initialGrade;
    if (activeGrade === 'ES_G6' || (activeClassId && activeClassId.startsWith('6'))) {
      return 6;
    }
    return 5;
  }, [initialGrade, activeGrade, activeClassId]);

  // Load initial saved slot or initialize fresh starter town
  const [savedSlots, setSavedSlots] = useState<TownBlueprint[]>(() => listTownBlueprints());
  const [blueprint, setBlueprint] = useState<TownBlueprint>(() => {
    if (initialBlueprint) {
      return evaluateMayorProgress(initialBlueprint).blueprint;
    }
    const existing = listTownBlueprints();
    const activeId = getActiveBlueprintId();
    const found =
      (activeId ? existing.find((b) => b.id === activeId) : undefined) ?? existing[0];
    if (found) {
      return evaluateMayorProgress(found).blueprint;
    }
    const fresh = createStarterMayorBlueprint(
      resolvedGrade,
      'CAMPAIGN',
      lang === 'ja' ? 'ぼくらの町' : 'My Dream Town'
    );
    saveTownBlueprint(fresh);
    return fresh;
  });

  // View & Tool States
  const [cameraView, setCameraView] = useState<MayorCameraView>('WALK_ISO');
  const [lastWalkView, setLastWalkView] = useState<'WALK_ISO' | 'WALK_STREET'>('WALK_ISO');
  const [travelMode, setTravelMode] = useState<MayorTravelMode>('WALK');
  const [toolMode, setToolMode] = useState<MayorToolMode>('BUILD');
  const [buildTab, setBuildTab] = useState<BuildTab>('SHOPS');
  const [selectedBuildModel, setSelectedBuildModel] = useState<ActiveModel | null>('CONVENIENCE_STORE');
  const [selectedBuildPalette, setSelectedBuildPalette] = useState<string | undefined>(undefined);
  const [manualRotIndex, setManualRotIndex] = useState<number>(0);
  const [selectedExistingIndex, setSelectedExistingIndex] = useState<number | null>(null);
  const [buildZoom, setBuildZoom] = useState<number>(1.0);
  const [orbitSignal, setOrbitSignal] = useState<number>(0);

  // Atmosphere
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('DAY');
  const [weather, setWeather] = useState<WeatherMode>('CLEAR');

  // Resident Interaction & Quests
  const [nearbyResident, setNearbyResident] = useState<MayorResidentSnapshot | null>(null);
  const [talkingResidentId, setTalkingResidentId] = useState<string | null>(null);
  const [pinnedResidentId, setPinnedResidentId] = useState<string | null>(null);
  const [questsExpanded, setQuestsExpanded] = useState<boolean>(true);
  const [celebrationSignal, setCelebrationSignal] = useState<{
    seq: number;
    residentIds: string[];
    confettiPos?: [number, number, number];
  } | null>(null);
  const [focusSignal, setFocusSignal] = useState<{ seq: number; x: number; z: number } | null>(null);

  // Modals & Toasts
  const [isBlueprintModalOpen, setIsBlueprintModalOpen] = useState(false);
  const [isInstructionsOpen, setIsInstructionsOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: 'success' | 'warn' | 'rank' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Virtual joystick vector ref shared with WebGL loop (zero React rerenders per frame)
  const joystickRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    townAudio.setMuted(isMuted);
  }, [isMuted]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore
        }
      }
    };
  }, []);

  const showToast = useCallback((text: string, tone: 'success' | 'warn' | 'rank' = 'success', durationMs = 3200) => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    setToast({ text, tone });
    toastTimerRef.current = window.setTimeout(() => setToast(null), durationMs);
  }, []);

  const persistBlueprint = useCallback((next: TownBlueprint) => {
    const updatedSlots = saveTownBlueprint(next);
    setSavedSlots(updatedSlots);
  }, []);

  const speakEnglishLine = useCallback(
    (sentenceEn: string, targetAudioPath?: string) => {
      if (isMuted) return;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(sentenceEn);
          utter.lang = 'en-US';
          utter.rate = 0.88;
          const voices = window.speechSynthesis.getVoices();
          const preferred =
            voices.find((v) => /Natural|Online/i.test(v.name) && /^en-(US|CA)/i.test(v.lang)) ||
            voices.find((v) => /Google US English/i.test(v.name)) ||
            voices.find((v) => /^en-(US|CA)/i.test(v.lang));
          if (preferred) utter.voice = preferred;
          window.speechSynthesis.speak(utter);
          return;
        } catch {
          // Fallback below
        }
      }
      if (targetAudioPath) {
        const audio = new Audio(targetAudioPath);
        audio.play().catch(() => {});
      }
    },
    [isMuted]
  );

  // Derived Mayor State
  const progress = blueprint.mayorProgress ?? {
    rank: 1 as const,
    population: 12,
    happiness: 75,
    fulfilledQuestCount: 0,
    completedQuestIds: [],
    residents: [],
  };
  const rankMeta = MAYOR_RANK_META[progress.rank];
  const unlockedModels = useMemo(
    () => getUnlockedModelsForState(progress.rank, blueprint.mode, blueprint.curriculumGrade),
    [progress.rank, blueprint.mode, blueprint.curriculumGrade]
  );
  const builtModelsSet = useMemo(
    () => new Set<ActiveModel>(blueprint.placements.map((p) => p.id)),
    [blueprint.placements]
  );
  const activeQuestResidents = useMemo(
    () => progress.residents.filter((r) => Boolean(r.activeQuestId)),
    [progress.residents]
  );

  const talkingResident = useMemo(
    () => progress.residents.find((r) => r.id === talkingResidentId) ?? null,
    [progress.residents, talkingResidentId]
  );

  const pinnedResident = useMemo(
    () =>
      progress.residents.find((r) => r.id === pinnedResidentId) ??
      activeQuestResidents[0] ??
      null,
    [progress.residents, pinnedResidentId, activeQuestResidents]
  );

  // Beacon target in Walk View (points to pinned quest resident)
  const beaconTargetPos = useMemo<[number, number, number] | null>(() => {
    if (!pinnedResident || !pinnedResident.activeQuestId) return null;
    const pos = getResidentSidewalkPosition(pinnedResident, blueprint.placements);
    return [pos.x, 0.2, pos.z];
  }, [pinnedResident, blueprint.placements]);

  // Proximity quest ring in Build View (when building for a NEAR_HOME / RELIEF_NEAR_HOME request)
  const questZoneHighlight = useMemo(() => {
    if (cameraView !== 'BUILD_AERIAL' || !selectedBuildModel) return null;
    const matchingRes = activeQuestResidents.find((r) => {
      const q = r.activeQuestId ? QUEST_BY_ID.get(r.activeQuestId) : undefined;
      if (!q || q.constraint === 'ANYWHERE') return false;
      const accepted = q.acceptedModels ?? [q.targetModel];
      return accepted.includes(selectedBuildModel);
    });
    if (!matchingRes || !matchingRes.activeQuestId) return null;
    const q = QUEST_BY_ID.get(matchingRes.activeQuestId);
    const [wx, wz] = gridToWorldCoord(matchingRes.homeGx, matchingRes.homeGz);
    return { x: wx, z: wz, radiusMeters: (q?.maxGridDist ?? 7) * 6.0 };
  }, [cameraView, selectedBuildModel, activeQuestResidents]);

  // Commit blueprint mutation & evaluate MetropolisMania simulation rules
  const commitTownMutation = useCallback(
    (nextBlueprintDraft: TownBlueprint, focusWorldPos?: [number, number, number]) => {
      const result = evaluateMayorProgress(nextBlueprintDraft);
      setBlueprint(result.blueprint);
      persistBlueprint(result.blueprint);

      if (result.newlyFulfilled.length > 0) {
        const first = result.newlyFulfilled[0];
        if (!isMuted) {
          soundEffects.playCorrect();
        }
        confetti({ particleCount: 55, spread: 70, origin: { y: 0.65 } });
        setCelebrationSignal((prev) => ({
          seq: (prev?.seq ?? 0) + 1,
          residentIds: result.newlyFulfilled.map((item) => item.resident.id),
          confettiPos: focusWorldPos,
        }));
        showToast(
          lang === 'ja'
            ? `🎉 ${first.resident.nameJa}のお願い達成！「${first.quest.thanksJa}」`
            : `🎉 ${first.resident.nameEn}: "${first.quest.thanksEn}"`,
          'success',
          4200
        );
        speakEnglishLine(first.quest.thanksEn);
      }

      if (result.rankedUpTo) {
        const meta = MAYOR_RANK_META[result.rankedUpTo];
        window.setTimeout(() => {
          confetti({ particleCount: 95, spread: 100, origin: { y: 0.55 } });
          showToast(
            lang === 'ja'
              ? `⭐ ランクアップ！Rank ${result.rankedUpTo}「${meta.titleJa}」新しい建物が解放されたよ！`
              : `⭐ RANK UP! Rank ${result.rankedUpTo}: ${meta.titleEn} — New buildings unlocked!`,
            'rank',
            4800
          );
        }, result.newlyFulfilled.length > 0 ? 1500 : 120);
      } else if (result.newResidentMovedIn && result.newlyFulfilled.length === 0) {
        showToast(
          lang === 'ja'
            ? `🏠 新しい住人「${result.newResidentMovedIn.nameJa}」が引っ越してきたよ！`
            : `🏠 ${result.newResidentMovedIn.nameEn} moved into town!`,
          'success',
          2800
        );
      }
    },
    [isMuted, lang, persistBlueprint, showToast, speakEnglishLine]
  );

  // Place Building Handler
  const handlePlaceAttempt = useCallback(
    (rawSpec: BuildingPlacementSpec) => {
      if (!unlockedModels.has(rawSpec.id)) {
        const minR = getMinimumRankForModel(rawSpec.id);
        showToast(
          lang === 'ja'
            ? `🔒 Rank ${minR} で解放されます（またはSandbox切替ですぐ使えます）`
            : `🔒 Unlocks at Rank ${minR} (or switch to Sandbox Mode!)`,
          'warn'
        );
        return;
      }

      const validation = validatePlacement(blueprint.placements, rawSpec, {
        allowDuplicateLandmarks: blueprint.mode === 'SANDBOX',
      });

      if (!validation.valid) {
        const reasonMap: Record<string, { en: string; ja: string }> = {
          ROAD_OVERLAP: { en: 'Cannot build on top of a road!', ja: '道路の上には建てられないよ！' },
          BUILDING_OVERLAP: { en: 'That lot is already occupied!', ja: 'すでに建物があるよ！' },
          NO_ROAD_FRONTAGE: { en: 'Buildings must face a street!', ja: '建物は道路に面した場所に建てよう！' },
          STATION_NOT_TRACKSIDE: { en: 'Stations must sit along the perimeter train tracks!', ja: '駅は外周の線路沿いに建てよう！' },
          CORNER_RAIL: { en: 'Corner reserved for the railway curve!', ja: '角は線路のカーブ専用だよ！' },
          DUPLICATE_LANDMARK: { en: 'You already built one in Campaign Mode!', ja: 'この施設はすでに町に建っているよ！' },
          OUT_OF_BOUNDS: { en: 'Outside town boundaries!', ja: '町の外には建てられないよ！' },
        };
        const msg = validation.reason ? reasonMap[validation.reason] : null;
        if (!isMuted) soundEffects.playIncorrect();
        showToast(
          msg ? (lang === 'ja' ? msg.ja : msg.en) : 'Invalid placement!',
          'warn',
          2400
        );
        return;
      }

      const enriched = enrichSpecWithResidentialDna(
        rawSpec,
        blueprint.ambientSeed,
        blueprint.placements.length
      );
      const nextPlacements = [...blueprint.placements, enriched];
      const [wx, wz] = gridToWorldCoord(enriched.centerGx, enriched.centerGz);

      if (!isMuted) {
        townAudio.playForBuilding(enriched.id);
      }

      commitTownMutation(
        { ...blueprint, placements: nextPlacements },
        [wx, 2.5, wz]
      );

      // Play vocabulary pronunciation on unique buildings
      const def = getCatalogDef(enriched.id);
      if (!isMuted && def.audioPath && !REPEATABLE_MODELS.has(enriched.id)) {
        const audio = new Audio(def.audioPath);
        audio.play().catch(() => {});
      }
    },
    [blueprint, unlockedModels, isMuted, lang, commitTownMutation, showToast]
  );

  // Demolish Existing Building Handler
  const handleDemolish = useCallback(
    (index: number) => {
      if (index < 0 || index >= blueprint.placements.length) return;
      if (blueprint.placements.length <= 1) {
        showToast(
          lang === 'ja' ? '町に最低1つは建物を残そう！' : 'Keep at least one building in town!',
          'warn'
        );
        return;
      }
      const removed = blueprint.placements[index];
      const nextPlacements = blueprint.placements.filter((_, idx) => idx !== index);
      let nextHomeIdx = blueprint.homePlacementIndex;
      if (nextHomeIdx !== undefined) {
        if (nextHomeIdx === index) nextHomeIdx = undefined;
        else if (nextHomeIdx > index) nextHomeIdx -= 1;
      }
      setSelectedExistingIndex(null);
      if (!isMuted) soundEffects.playTick();
      commitTownMutation({
        ...blueprint,
        placements: nextPlacements,
        homePlacementIndex: nextHomeIdx,
      });
      const def = getCatalogDef(removed.id);
      showToast(
        lang === 'ja' ? `🗑️ ${def.nameJa}を撤去しました` : `🗑️ Removed ${def.nameEn}`,
        'warn',
        1800
      );
    },
    [blueprint, isMuted, lang, commitTownMutation, showToast]
  );

  // Inspect Mode Actions (Rotate / Cycle Palette / Set Home)
  const selectedExistingSpec =
    selectedExistingIndex !== null && selectedExistingIndex >= 0
      ? blueprint.placements[selectedExistingIndex] ?? null
      : null;

  const handleRotateSelected = useCallback(() => {
    if (selectedExistingIndex === null || !selectedExistingSpec) return;
    if (selectedExistingSpec.id === 'STATION') {
      showToast(
        lang === 'ja' ? '駅は線路に沿って自動で向きが決まります' : 'Stations face town automatically from the tracks!',
        'warn'
      );
      return;
    }
    const nextRot = ((selectedExistingSpec.rotationY + Math.PI / 2 + Math.PI) % (Math.PI * 2)) - Math.PI;
    const isApt = selectedExistingSpec.id === 'APARTMENT';
    const candidate: BuildingPlacementSpec = {
      ...selectedExistingSpec,
      rotationY: nextRot,
      ...(isApt
        ? { wCells: selectedExistingSpec.dCells, dCells: selectedExistingSpec.wCells }
        : {}),
    };
    const check = validatePlacement(blueprint.placements, candidate, {
      ignorePlacementIndex: selectedExistingIndex,
      allowDuplicateLandmarks: true,
    });
    if (!check.valid) {
      showToast(lang === 'ja' ? 'スペースが足りず回転できません' : 'Not enough space to rotate!', 'warn');
      return;
    }
    const nextPlacements = blueprint.placements.map((p, idx) =>
      idx === selectedExistingIndex ? candidate : p
    );
    if (!isMuted) soundEffects.playTick();
    commitTownMutation({ ...blueprint, placements: nextPlacements });
  }, [selectedExistingIndex, selectedExistingSpec, blueprint, isMuted, lang, commitTownMutation, showToast]);

  const handleCycleSelectedPalette = useCallback(() => {
    if (selectedExistingIndex === null || !selectedExistingSpec) return;
    const palettes = getPalettesForModel(selectedExistingSpec.id);
    if (palettes.length === 0) return;
    const curIdx = palettes.indexOf(selectedExistingSpec.palette ?? '');
    const nextPalette = palettes[(curIdx + 1) % palettes.length];
    const nextSpec: BuildingPlacementSpec = {
      ...selectedExistingSpec,
      palette: nextPalette,
      custom:
        selectedExistingSpec.id === 'HOUSE' && selectedExistingSpec.custom?.houseDna
          ? {
              ...selectedExistingSpec.custom,
              houseDna: { ...selectedExistingSpec.custom.houseDna, palette: nextPalette },
            }
          : selectedExistingSpec.id === 'APARTMENT' && selectedExistingSpec.custom?.apartmentDna
          ? {
              ...selectedExistingSpec.custom,
              apartmentDna: { ...selectedExistingSpec.custom.apartmentDna, palette: nextPalette },
            }
          : selectedExistingSpec.custom,
    };
    const nextPlacements = blueprint.placements.map((p, idx) =>
      idx === selectedExistingIndex ? nextSpec : p
    );
    if (!isMuted) soundEffects.playTick();
    commitTownMutation({ ...blueprint, placements: nextPlacements });
  }, [selectedExistingIndex, selectedExistingSpec, blueprint, isMuted, commitTownMutation]);

  const handleSetSelectedAsHome = useCallback(() => {
    if (selectedExistingIndex === null) return;
    if (!isMuted) soundEffects.playCorrect();
    commitTownMutation({ ...blueprint, homePlacementIndex: selectedExistingIndex });
    showToast(
      lang === 'ja' ? '🏠 ここをスタート地点（自宅）に設定したよ！' : '🏠 Set as your starting Home!',
      'success'
    );
  }, [selectedExistingIndex, blueprint, isMuted, lang, commitTownMutation, showToast]);

  // Toggle Campaign <-> Sandbox
  const handleTogglePlayMode = useCallback(
    (nextMode: MayorPlayMode) => {
      if (nextMode === blueprint.mode) return;
      if (!isMuted) soundEffects.playTick();
      commitTownMutation({ ...blueprint, mode: nextMode });
      showToast(
        nextMode === 'SANDBOX'
          ? lang === 'ja'
            ? '✨ サンドボックスモード！全32種類の建物がすべて使えるよ！'
            : '✨ Sandbox Mode! All 32 buildings unlocked!'
          : lang === 'ja'
          ? '🏅 市長キャンペーンモードに切り替えました！'
          : '🏅 Campaign Mode active — fulfill quests to rank up!',
        'success'
      );
    },
    [blueprint, isMuted, lang, commitTownMutation, showToast]
  );

  // Auto-Fill Remaining Lots
  const handleAutoFillLots = useCallback(() => {
    const filled = autoFillRemainingLots(blueprint.placements, blueprint.ambientSeed + blueprint.placements.length);
    if (filled.length === blueprint.placements.length) {
      showToast(lang === 'ja' ? 'すべての空き地が埋まっているよ！' : 'All buildable lots are already full!', 'warn');
      return;
    }
    if (!isMuted) soundEffects.playCorrect();
    confetti({ particleCount: 70, spread: 80, origin: { y: 0.6 } });
    commitTownMutation({ ...blueprint, placements: filled });
    showToast(
      lang === 'ja'
        ? `🏡 空き地に ${filled.length - blueprint.placements.length} 件の家と公園を自動配置したよ！`
        : `🏡 Auto-filled ${filled.length - blueprint.placements.length} unique houses & pocket parks!`,
      'success',
      3500
    );
  }, [blueprint, isMuted, lang, commitTownMutation, showToast]);

  // Resident Talk + Jump to Build
  const handleOpenResidentDialog = useCallback(
    (resident: MayorResidentSnapshot) => {
      setTalkingResidentId(resident.id);
      setPinnedResidentId(resident.id);
      const quest = resident.activeQuestId ? QUEST_BY_ID.get(resident.activeQuestId) : undefined;
      if (quest) {
        const def = getCatalogDef(quest.targetModel);
        speakEnglishLine(quest.promptEn, def.audioPath);
      } else {
        speakEnglishLine(`Hello, Mayor! I love living in ${blueprint.name}!`);
      }
    },
    [blueprint.name, speakEnglishLine]
  );

  const handleJumpToBuildFromDialog = useCallback(
    (targetModel: ActiveModel, resident: MayorResidentSnapshot) => {
      setTalkingResidentId(null);
      setPinnedResidentId(resident.id);
      setCameraView('BUILD_AERIAL');
      setToolMode('BUILD');
      setSelectedBuildModel(targetModel);
      setSelectedBuildPalette(undefined);

      // Select matching build tab
      const tabEntry = (Object.entries(BUILD_TAB_MODELS) as Array<[BuildTab, ActiveModel[]]>).find(
        ([, list]) => list.includes(targetModel)
      );
      if (tabEntry) setBuildTab(tabEntry[0]);

      const [wx, wz] = gridToWorldCoord(resident.homeGx, resident.homeGz);
      setFocusSignal((prev) => ({ seq: (prev?.seq ?? 0) + 1, x: wx, z: wz }));
    },
    []
  );

  // Switch Walk <-> Build View
  const isBuildView = cameraView === 'BUILD_AERIAL';
  const toggleWalkBuild = () => {
    if (!isMuted) soundEffects.playTick();
    if (isBuildView) {
      setCameraView(lastWalkView);
      setSelectedExistingIndex(null);
    } else {
      setTalkingResidentId(null);
      setCameraView('BUILD_AERIAL');
    }
  };

  // Cycle Time / Weather
  const cycleTimeOfDay = () => {
    const idx = TIME_OF_DAY_ORDER.indexOf(timeOfDay);
    setTimeOfDay(TIME_OF_DAY_ORDER[(idx + 1) % TIME_OF_DAY_ORDER.length]);
  };
  const cycleWeather = () => {
    const idx = WEATHER_MODE_ORDER.indexOf(weather);
    setWeather(WEATHER_MODE_ORDER[(idx + 1) % WEATHER_MODE_ORDER.length]);
  };

  // Active Build Tab Models filtered for grade in Campaign Mode
  const visibleTabModels = useMemo(() => {
    const models = BUILD_TAB_MODELS[buildTab];
    if (blueprint.mode === 'SANDBOX' || blueprint.curriculumGrade === 6) return models;
    return models.filter((m) => !RANK_3_MODELS_G6.includes(m));
  }, [buildTab, blueprint.mode, blueprint.curriculumGrade]);

  const activeModelPalettes = useMemo(
    () => (selectedBuildModel ? getPalettesForModel(selectedBuildModel) : []),
    [selectedBuildModel]
  );

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-slate-950 text-slate-900 dark:text-white overflow-hidden select-none">
      {/* ZERO-SHIFT BILINGUAL TOP HEADER */}
      <header className="h-13 px-3 sm:px-4 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 z-30">
        {/* Left: Back + Town Title + Compact Stats */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => {
              persistBlueprint(blueprint);
              onExit();
            }}
            className="h-9 w-9 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center shrink-0 transition cursor-pointer"
            aria-label="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setIsBlueprintModalOpen(true)}
            className="min-w-0 flex items-center gap-2 px-2.5 py-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer text-left"
            title={lang === 'ja' ? '町の名前・セーブを開く' : 'Rename or Save Town'}
          >
            <div className={`w-7 h-7 rounded-lg bg-gradient-to-br ${rankMeta.badgeColor} text-white flex items-center justify-center font-black text-xs shadow shrink-0`}>
              R{progress.rank}
            </div>
            <div className="min-w-0">
              <div className="font-black text-xs sm:text-sm leading-tight truncate max-w-[130px] sm:max-w-[190px]">
                {blueprint.name}
              </div>
              <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 truncate leading-none mt-0.5">
                {lang === 'ja' ? rankMeta.titleJa : rankMeta.titleEn}
              </div>
            </div>
          </button>

          {/* Compact Town Telemetry Pills */}
          <div className="hidden lg:flex items-center gap-1.5 shrink-0">
            <span className="px-2.5 py-1 rounded-full bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-200 font-black text-[11px] flex items-center gap-1 whitespace-nowrap">
              <Users className="w-3.5 h-3.5" />
              {progress.population}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 font-black text-[11px] flex items-center gap-1 whitespace-nowrap">
              <Smile className="w-3.5 h-3.5" />
              {progress.happiness}%
            </span>
          </div>
        </div>

        {/* Right Action Cluster (shrink-0 flex-nowrap) */}
        <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
          {/* Campaign / Sandbox Toggle */}
          <div className="grid grid-cols-2 rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => handleTogglePlayMode('CAMPAIGN')}
              className={`px-2 py-1 rounded-lg font-black text-[11px] transition whitespace-nowrap cursor-pointer ${
                blueprint.mode === 'CAMPAIGN'
                  ? 'bg-emerald-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {lang === 'ja' ? '市長' : 'Mayor'}
            </button>
            <button
              type="button"
              onClick={() => handleTogglePlayMode('SANDBOX')}
              className={`px-2 py-1 rounded-lg font-black text-[11px] transition whitespace-nowrap cursor-pointer ${
                blueprint.mode === 'SANDBOX'
                  ? 'bg-purple-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {lang === 'ja' ? '自由' : 'Sandbox'}
            </button>
          </div>

          {/* Primary Walk / Build Switch */}
          <button
            type="button"
            onClick={toggleWalkBuild}
            className={`h-9 px-3 rounded-xl font-black text-xs flex items-center gap-1.5 shadow transition active:scale-95 whitespace-nowrap cursor-pointer ${
              isBuildView
                ? 'bg-sky-600 hover:bg-sky-500 text-white'
                : 'bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white'
            }`}
          >
            {isBuildView ? (
              <>
                <Footprints className="w-3.5 h-3.5 shrink-0" />
                <span>{lang === 'ja' ? '歩く' : 'Walk'}</span>
              </>
            ) : (
              <>
                <Hammer className="w-3.5 h-3.5 shrink-0" />
                <span>{lang === 'ja' ? '建てる' : 'Build'}</span>
              </>
            )}
          </button>

          {/* Save / Share / Play Town */}
          <button
            type="button"
            onClick={() => setIsBlueprintModalOpen(true)}
            className="h-9 px-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow transition whitespace-nowrap cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">{lang === 'ja' ? '保存・遊ぶ' : 'Save & Play'}</span>
          </button>

          {/* Time & Weather */}
          <button
            type="button"
            onClick={cycleTimeOfDay}
            className="h-9 w-9 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center transition cursor-pointer"
            title={lang === 'ja' ? '時間帯を変更' : 'Cycle Time of Day'}
          >
            {timeOfDay === 'NIGHT' ? (
              <Moon className="w-4 h-4 text-indigo-400" />
            ) : timeOfDay === 'SUNSET' ? (
              <Sunset className="w-4 h-4 text-orange-500" />
            ) : (
              <Sun className="w-4 h-4 text-amber-500" />
            )}
          </button>
          <button
            type="button"
            onClick={cycleWeather}
            className="hidden sm:flex h-9 w-9 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 items-center justify-center transition cursor-pointer"
            title={lang === 'ja' ? '天気を変更' : 'Cycle Weather'}
          >
            {weather.includes('SNOW') ? (
              <CloudSnow className="w-4 h-4 text-sky-400" />
            ) : weather.includes('RAIN') ? (
              <CloudRain className="w-4 h-4 text-blue-500" />
            ) : (
              <Sparkles className="w-4 h-4 text-emerald-500" />
            )}
          </button>

          {/* Mute & Help */}
          <button
            type="button"
            onClick={toggleMute}
            className="h-9 w-9 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center transition cursor-pointer"
            aria-label="Toggle Mute"
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-rose-500" /> : <Volume2 className="w-4 h-4 text-emerald-500" />}
          </button>
          <button
            type="button"
            onClick={() => setIsInstructionsOpen(true)}
            className="h-9 w-9 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center transition cursor-pointer"
            aria-label="How to Play"
          >
            <HelpCircle className="w-4 h-4 text-sky-500" />
          </button>
        </div>
      </header>

      {/* MAIN FULL-VIEWPORT 3D STAGE + HUD OVERLAYS */}
      <div className="relative flex-1 min-h-0 flex overflow-hidden">
        {/* LEFT DOCKED BUILD PALETTE (Visible in Bird's-Eye Build Mode) */}
        {isBuildView && (
          <aside className="w-64 sm:w-76 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-r border-slate-200 dark:border-slate-800 flex flex-col shrink-0 z-20 min-h-0">
            {/* Tool Mode Row (Build / Inspect / Demolish) */}
            <div className="p-2.5 border-b border-slate-200 dark:border-slate-800 space-y-2 shrink-0">
              <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setToolMode('BUILD');
                    setSelectedExistingIndex(null);
                  }}
                  className={`h-9 rounded-lg font-black text-[11px] flex items-center justify-center gap-1 transition cursor-pointer ${
                    toolMode === 'BUILD'
                      ? 'bg-emerald-600 text-white shadow'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Hammer className="w-3.5 h-3.5" />
                  <span>{lang === 'ja' ? '建てる' : 'Build'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setToolMode('INSPECT')}
                  className={`h-9 rounded-lg font-black text-[11px] flex items-center justify-center gap-1 transition cursor-pointer ${
                    toolMode === 'INSPECT'
                      ? 'bg-amber-500 text-slate-950 shadow'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <MousePointerClick className="w-3.5 h-3.5" />
                  <span>{lang === 'ja' ? '編集' : 'Edit'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setToolMode('DEMOLISH');
                    setSelectedExistingIndex(null);
                  }}
                  className={`h-9 rounded-lg font-black text-[11px] flex items-center justify-center gap-1 transition cursor-pointer ${
                    toolMode === 'DEMOLISH'
                      ? 'bg-rose-600 text-white shadow'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{lang === 'ja' ? '撤去' : 'Remove'}</span>
                </button>
              </div>

              {/* Category Tabs */}
              {toolMode === 'BUILD' && (
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      ['HOMES', lang === 'ja' ? '家・公園' : 'Homes'],
                      ['SHOPS', lang === 'ja' ? 'お店 T1' : 'Shops'],
                      ['CIVIC', lang === 'ja' ? '公共 T2' : 'Civic'],
                      ['LANDMARKS', lang === 'ja' ? '名所 T3' : 'Mega'],
                    ] as Array<[BuildTab, string]>
                  ).map(([tabKey, label]) => (
                    <button
                      key={tabKey}
                      type="button"
                      onClick={() => setBuildTab(tabKey)}
                      className={`py-1.5 rounded-lg font-black text-[10px] transition cursor-pointer truncate px-1 ${
                        buildTab === tabKey
                          ? 'bg-sky-600 text-white shadow-xs'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Scrollable Building Cards Grid OR Edit/Demolish Helper */}
            <div className="flex-1 min-h-0 overflow-y-auto p-2.5">
              {toolMode === 'BUILD' ? (
                <div className="grid grid-cols-2 gap-2">
                  {visibleTabModels.map((modelId) => {
                    const def = getCatalogDef(modelId);
                    const isUnlocked = unlockedModels.has(modelId);
                    const isAlreadyBuilt = !REPEATABLE_MODELS.has(modelId) && builtModelsSet.has(modelId);
                    const isSelected = selectedBuildModel === modelId;
                    const minRank = getMinimumRankForModel(modelId);
                    const isRequested = activeQuestResidents.some((r) => {
                      const q = r.activeQuestId ? QUEST_BY_ID.get(r.activeQuestId) : undefined;
                      return q && (q.targetModel === modelId || q.acceptedModels?.includes(modelId));
                    });

                    return (
                      <button
                        key={modelId}
                        type="button"
                        onClick={() => {
                          if (!isUnlocked) {
                            showToast(
                              lang === 'ja'
                                ? `🔒 Rank ${minRank} で解放！（または「自由」モードで今すぐ使えるよ）`
                                : `🔒 Unlocks at Rank ${minRank} (or switch to Sandbox!)`,
                              'warn'
                            );
                            return;
                          }
                          setSelectedBuildModel(modelId);
                          setSelectedBuildPalette(undefined);
                          if (!isMuted && def.audioPath) {
                            const audio = new Audio(def.audioPath);
                            audio.play().catch(() => {});
                          }
                        }}
                        className={`relative rounded-2xl p-2 border-2 text-left flex flex-col items-center gap-1 transition cursor-pointer ${
                          isSelected
                            ? 'border-emerald-500 bg-emerald-50/90 dark:bg-emerald-950/50 shadow-md ring-2 ring-emerald-400/50'
                            : isUnlocked
                            ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-400'
                            : 'border-slate-200/70 dark:border-slate-800/70 bg-slate-100/80 dark:bg-slate-900/50 opacity-65'
                        }`}
                      >
                        {/* Top-left Footprint Badge */}
                        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-slate-900/80 text-white font-black text-[9px]">
                          {getFootprintLabel(modelId)}
                        </span>

                        {/* Top-right Status Badge (! Quest / Check Built / Lock) */}
                        {!isUnlocked ? (
                          <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-slate-700 text-white font-black text-[9px] flex items-center gap-0.5">
                            <Lock className="w-2.5 h-2.5" /> R{minRank}
                          </span>
                        ) : isRequested ? (
                          <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-amber-500 text-slate-950 font-black text-[11px] flex items-center justify-center shadow animate-pulse">
                            !
                          </span>
                        ) : isAlreadyBuilt ? (
                          <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow">
                            <Check className="w-3 h-3" />
                          </span>
                        ) : null}

                        <BuildingThumb
                          modelId={modelId}
                          alt={def.nameEn}
                          className="w-12 h-12 mt-2"
                        />
                        <div className="w-full text-center leading-tight">
                          <div className="font-black text-[11px] text-slate-900 dark:text-white truncate">
                            {def.nameEn}
                          </div>
                          {lang === 'ja' && (
                            <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 truncate">
                              {def.nameJa}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : toolMode === 'INSPECT' ? (
                <div className="space-y-3 p-1">
                  <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-3 text-xs font-bold text-amber-900 dark:text-amber-200">
                    {lang === 'ja'
                      ? 'マップ上の建物をタップすると、回転・色チェンジ・自宅設定・撤去ができるよ！'
                      : 'Tap any existing building on the map to rotate, switch colors, set as Home, or remove it!'}
                  </div>

                  {selectedExistingSpec && (
                    <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/80 border-2 border-amber-400 p-3 space-y-2.5">
                      <div className="flex items-center gap-2.5">
                        <BuildingThumb
                          modelId={selectedExistingSpec.id}
                          alt={selectedExistingSpec.id}
                          className="w-11 h-11"
                        />
                        <div className="min-w-0">
                          <div className="font-black text-sm truncate">
                            {getCatalogDef(selectedExistingSpec.id).nameEn}
                          </div>
                          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                            {getCatalogDef(selectedExistingSpec.id).nameJa}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={handleRotateSelected}
                          className="h-10 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-black text-xs flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                          <span>{lang === 'ja' ? '回転' : 'Rotate'}</span>
                        </button>
                        {getPalettesForModel(selectedExistingSpec.id).length > 0 && (
                          <button
                            type="button"
                            onClick={handleCycleSelectedPalette}
                            className="h-10 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Palette className="w-3.5 h-3.5" />
                            <span>{lang === 'ja' ? '色変更' : 'Style'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleSetSelectedAsHome}
                          className="h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Home className="w-3.5 h-3.5" />
                          <span>{lang === 'ja' ? '自宅にする' : 'Set Home'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            selectedExistingIndex !== null && handleDemolish(selectedExistingIndex)
                          }
                          className="h-10 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{lang === 'ja' ? '撤去' : 'Remove'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 p-3.5 text-xs font-bold text-rose-800 dark:text-rose-200 leading-relaxed">
                  {lang === 'ja'
                    ? '🗑️ 撤去モード：消したい建物をタップするとすぐに取り壊せます。'
                    : '🗑️ Remove Mode: Tap any building on the map to clear its lot immediately.'}
                </div>
              )}
            </div>

            {/* Bottom Build Footer: Palette Swatch, Rotate & Auto-Fill */}
            <div className="p-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/70 space-y-2 shrink-0">
              {toolMode === 'BUILD' && activeModelPalettes.length > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase text-slate-500 dark:text-slate-400">
                    {lang === 'ja' ? 'デザイン' : 'Style'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const cur = selectedBuildPalette
                        ? activeModelPalettes.indexOf(selectedBuildPalette)
                        : -1;
                      setSelectedBuildPalette(
                        activeModelPalettes[(cur + 1) % activeModelPalettes.length]
                      );
                    }}
                    className="px-2.5 py-1 rounded-lg bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-black text-[11px] flex items-center gap-1 cursor-pointer truncate max-w-[160px]"
                  >
                    <Palette className="w-3 h-3 shrink-0" />
                    <span className="truncate">
                      {selectedBuildPalette
                        ? selectedBuildPalette.replace(/_/g, ' ')
                        : lang === 'ja'
                        ? 'ランダム色'
                        : 'Auto Style'}
                    </span>
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setManualRotIndex((r) => (r + 1) % 4)}
                  className="h-10 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>{lang === 'ja' ? '向き 90°' : 'Rotate 90°'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleAutoFillLots}
                  className="h-10 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow cursor-pointer"
                  title={lang === 'ja' ? '残りの空き地に家と公園を自動配置' : 'Auto-fill remaining lots with houses & pocket parks'}
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>{lang === 'ja' ? '自動配置' : 'Auto-Fill'}</span>
                </button>
              </div>
            </div>
          </aside>
        )}

        {/* 3D VIEWPORT CONTAINER */}
        <div className="relative flex-1 min-w-0 min-h-0">
          <MayorTown3DStage
            blueprint={blueprint}
            cameraView={cameraView}
            travelMode={travelMode}
            toolMode={toolMode}
            selectedBuildModel={selectedBuildModel}
            selectedBuildPalette={selectedBuildPalette}
            manualRotIndex={manualRotIndex}
            allowDuplicateLandmarks={blueprint.mode === 'SANDBOX'}
            selectedExistingIndex={selectedExistingIndex}
            questZoneHighlight={questZoneHighlight}
            beaconTargetPos={beaconTargetPos}
            celebrationSignal={celebrationSignal}
            focusTargetSignal={focusSignal}
            orbitQuarterTurnSignal={orbitSignal}
            buildZoom={buildZoom}
            timeOfDay={timeOfDay}
            weather={weather}
            joystickRef={joystickRef}
            onNearbyResidentChange={setNearbyResident}
            onTalkResident={handleOpenResidentDialog}
            onPlaceAttempt={handlePlaceAttempt}
            onSelectExistingBuilding={setSelectedExistingIndex}
            onDemolishBuilding={handleDemolish}
          />

          {/* TOP-CENTER FEEDBACK TOAST */}
          {toast && (
            <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-30 max-w-xl px-4">
              <div
                className={`px-4 py-2.5 rounded-2xl font-black text-xs sm:text-sm shadow-2xl border-2 text-center animate-in fade-in slide-in-from-top-2 duration-200 ${
                  toast.tone === 'rank'
                    ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 border-white'
                    : toast.tone === 'warn'
                    ? 'bg-rose-600/95 text-white border-rose-300'
                    : 'bg-emerald-600/95 text-white border-emerald-300'
                }`}
              >
                {toast.text}
              </div>
            </div>
          )}

          {/* TOP-RIGHT COLLAPSIBLE ACTIVE QUESTS PANEL */}
          <div className="absolute top-3 right-3 z-20 w-60 sm:w-68 pointer-events-auto">
            <div className="rounded-2xl bg-white/92 dark:bg-slate-900/92 backdrop-blur-md border-2 border-amber-300/80 dark:border-amber-600/70 shadow-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setQuestsExpanded((v) => !v)}
                className="w-full px-3 py-2 flex items-center justify-between gap-2 bg-amber-50/90 dark:bg-amber-950/50 cursor-pointer"
              >
                <span className="font-black text-xs text-amber-900 dark:text-amber-200 flex items-center gap-1.5 truncate">
                  <MessageCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>
                    {lang === 'ja'
                      ? `住人リクエスト (${activeQuestResidents.length})`
                      : `Resident Requests (${activeQuestResidents.length})`}
                  </span>
                </span>
                <span className="text-[10px] font-black text-amber-700 dark:text-amber-300">
                  {questsExpanded ? '▲' : '▼'}
                </span>
              </button>

              {questsExpanded && (
                <div className="p-2 space-y-1.5 max-h-52 overflow-y-auto">
                  {activeQuestResidents.length === 0 ? (
                    <div className="p-2 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 text-center">
                      {lang === 'ja'
                        ? '🎉 すべてのリクエストを達成！新しい家を建てて住人を増やそう！'
                        : '🎉 All requests complete! Build more houses to invite new neighbors!'}
                    </div>
                  ) : (
                    activeQuestResidents.map((res) => {
                      const q = res.activeQuestId ? QUEST_BY_ID.get(res.activeQuestId) : undefined;
                      if (!q) return null;
                      const isPinned = pinnedResident?.id === res.id;
                      return (
                        <button
                          key={res.id}
                          type="button"
                          onClick={() => {
                            setPinnedResidentId(res.id);
                            if (isBuildView) {
                              handleJumpToBuildFromDialog(q.targetModel, res);
                            } else {
                              handleOpenResidentDialog(res);
                            }
                          }}
                          className={`w-full p-2 rounded-xl border text-left flex items-center gap-2 transition cursor-pointer ${
                            isPinned
                              ? 'border-amber-400 bg-amber-50/80 dark:bg-amber-950/40'
                              : 'border-slate-200 dark:border-slate-800 hover:border-amber-300'
                          }`}
                        >
                          <BuildingThumb
                            modelId={q.targetModel}
                            alt={q.targetModel}
                            className="w-8 h-8 text-base"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] font-black text-slate-900 dark:text-white truncate">
                              {res.nameEn}: {lang === 'ja' ? q.shortGoalJa : q.shortGoalEn}
                            </div>
                            <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 truncate">
                              {q.constraint === 'ANYWHERE'
                                ? lang === 'ja'
                                  ? '町のどこでもOK'
                                  : 'Anywhere in town'
                                : lang === 'ja'
                                ? `${res.nameJa}の家の近く`
                                : `Near ${res.nameEn}'s house`}
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>

          {/* BUILD MODE FLOATING CAMERA CONTROLS (Bottom-Right) */}
          {isBuildView && (
            <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1.5 bg-white/90 dark:bg-slate-900/90 backdrop-blur p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xl">
              <button
                type="button"
                onClick={() => setOrbitSignal((s) => s + 1)}
                className="h-10 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-black text-xs flex items-center gap-1 cursor-pointer"
                title={lang === 'ja' ? 'カメラを90度回転' : 'Orbit Camera 90°'}
              >
                <Compass className="w-4 h-4 text-sky-500" />
                <span>{lang === 'ja' ? '視点回転' : 'Orbit'}</span>
              </button>
              <button
                type="button"
                onClick={() => setBuildZoom((z) => Math.max(0.62, Number((z - 0.16).toFixed(2))))}
                className="h-10 w-10 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                aria-label="Zoom In"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setBuildZoom((z) => Math.min(1.55, Number((z + 0.16).toFixed(2))))}
                className="h-10 w-10 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                aria-label="Zoom Out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* WALK MODE HUD: Virtual Joystick (Bottom-Left) + Camera/Talk Actions (Bottom-Right) */}
          {!isBuildView && !talkingResident && (
            <>
              <div className="absolute bottom-3 left-3 z-20">
                <VirtualJoystickPad
                  onMoveVector={(fwd, turn) => {
                    joystickRef.current = { x: -turn, y: -fwd };
                  }}
                  onSnapTurn={() => {}}
                  onRingBell={() => {
                    if (!isMuted) soundEffects.playChime();
                  }}
                  travelMode={travelMode === 'BIKE' ? 'BIKE' : 'WALK'}
                  completedQuestCount={progress.fulfilledQuestCount}
                  onSelectTravelMode={(m) => setTravelMode(m === 'BIKE' ? 'BIKE' : 'WALK')}
                  language={lang}
                />
              </div>

              <div className="absolute bottom-4 right-4 z-20 flex flex-col items-end gap-2.5">
                {nearbyResident && (
                  <button
                    type="button"
                    onClick={() => handleOpenResidentDialog(nearbyResident)}
                    className="h-14 px-5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-black text-sm sm:text-base flex items-center gap-2 shadow-2xl border-2 border-white animate-bounce cursor-pointer"
                  >
                    <MessageCircle className="w-5 h-5 shrink-0" />
                    <span>
                      {lang === 'ja'
                        ? `${nearbyResident.nameJa}に話しかける！`
                        : `Talk to ${nearbyResident.nameEn}!`}
                    </span>
                  </button>
                )}

                <div className="flex items-center gap-2 bg-white/90 dark:bg-slate-900/90 backdrop-blur p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xl">
                  <button
                    type="button"
                    onClick={() => {
                      const next = cameraView === 'WALK_ISO' ? 'WALK_STREET' : 'WALK_ISO';
                      setCameraView(next);
                      setLastWalkView(next);
                    }}
                    className="h-11 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-black text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    {cameraView === 'WALK_ISO' ? (
                      <>
                        <Eye className="w-4 h-4 text-sky-500" />
                        <span>{lang === 'ja' ? 'ストリート視点' : 'Street Cam'}</span>
                      </>
                    ) : (
                      <>
                        <Camera className="w-4 h-4 text-indigo-500" />
                        <span>{lang === 'ja' ? 'アイソメ視点' : 'Iso Cam'}</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTravelMode((m) => (m === 'WALK' ? 'BIKE' : 'WALK'))}
                    className="h-11 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-black text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    {travelMode === 'WALK' ? (
                      <>
                        <Bike className="w-4 h-4 text-emerald-500" />
                        <span>{lang === 'ja' ? '自転車' : 'Bike'}</span>
                      </>
                    ) : (
                      <>
                        <Footprints className="w-4 h-4 text-amber-500" />
                        <span>{lang === 'ja' ? '徒歩' : 'Walk'}</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={toggleWalkBuild}
                    className="h-11 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-black text-xs flex items-center gap-1.5 shadow cursor-pointer"
                  >
                    <Building2 className="w-4 h-4" />
                    <span>{lang === 'ja' ? '建てる' : 'Build View'}</span>
                  </button>
                </div>
              </div>
            </>
          )}

          {/* RESIDENT DIALOG OVERLAY */}
          {talkingResident && (
            <div className="pointer-events-none absolute inset-x-3 bottom-3 z-30">
              <ResidentDialogCard
                resident={talkingResident}
                lang={lang}
                onSpeak={speakEnglishLine}
                onJumpToBuild={handleJumpToBuildFromDialog}
                onClose={() => setTalkingResidentId(null)}
              />
            </div>
          )}
        </div>
      </div>

      {/* SAVE / SHARE / CROSS-GAME LAUNCH MODAL */}
      <TownBlueprintModal
        isOpen={isBlueprintModalOpen}
        lang={lang}
        activeBlueprint={blueprint}
        savedSlots={savedSlots}
        onClose={() => setIsBlueprintModalOpen(false)}
        onRenameActive={(newName) => {
          const updated = { ...blueprint, name: newName };
          setBlueprint(updated);
        }}
        onSaveCurrent={() => persistBlueprint(blueprint)}
        onSaveAsNewSlot={() => {
          const copy: TownBlueprint = {
            ...blueprint,
            id: `town_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
            name: `${blueprint.name.slice(0, 18)} (2)`,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          };
          setBlueprint(copy);
          persistBlueprint(copy);
        }}
        onLoadSlot={(slot) => {
          const evaluated = evaluateMayorProgress(slot).blueprint;
          setBlueprint(evaluated);
          setActiveBlueprintId(evaluated.id);
          setTalkingResidentId(null);
          setSelectedExistingIndex(null);
          setIsBlueprintModalOpen(false);
          showToast(
            lang === 'ja' ? `📂 「${evaluated.name}」を読み込みました！` : `📂 Loaded "${evaluated.name}"!`,
            'success'
          );
        }}
        onDeleteSlot={(id) => {
          const nextSlots = deleteTownBlueprint(id);
          setSavedSlots(nextSlots);
        }}
        onImportBlueprint={(imported) => {
          const evaluated = evaluateMayorProgress(imported).blueprint;
          setBlueprint(evaluated);
          persistBlueprint(evaluated);
          setTalkingResidentId(null);
          setIsBlueprintModalOpen(false);
          showToast(
            lang === 'ja' ? `✨ 「${evaluated.name}」をインポートしました！` : `✨ Imported "${evaluated.name}"!`,
            'success'
          );
        }}
        onCreateFreshTown={() => {
          const fresh = createStarterMayorBlueprint(
            resolvedGrade,
            blueprint.mode,
            lang === 'ja' ? 'あたらしい町' : 'New Dream Town'
          );
          setBlueprint(fresh);
          persistBlueprint(fresh);
          setTalkingResidentId(null);
          setSelectedExistingIndex(null);
          setIsBlueprintModalOpen(false);
          showToast(
            lang === 'ja' ? '🌱 新しい町をスタートしたよ！' : '🌱 Started a brand-new town!',
            'success'
          );
        }}
        onLaunchTownNavigator={onLaunchTownNavigator}
        onLaunchSkyRally={onLaunchSkyRally}
      />

      {/* FULL-SCREEN TUTORIAL MODAL */}
      <MayorInstructionsModal
        isOpen={isInstructionsOpen}
        onClose={() => setIsInstructionsOpen(false)}
      />
    </div>
  );
};
