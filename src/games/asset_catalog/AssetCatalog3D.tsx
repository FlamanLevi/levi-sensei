import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  ArrowLeft,
  Box,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Grid3x3,
  Layers,
  LayoutGrid,
  Link2,
  Moon,
  RotateCw,
  Search,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  createClassroomRenderer,
  createRoomEnvironmentPMREM,
  disposeObject3D,
  type ClassroomGpuProfile,
} from '@/utils/classroom3d';
import { batchStaticMeshes } from '@/games/town_navigator/staticBatcher';
import { buildPlayerAvatar } from '@/games/town_navigator/models/playerAvatar';
import { useLanguage } from '@/context/LanguageContext';
import {
  ASSET_CATALOG,
  ASSET_CATEGORIES,
  findCatalogAsset,
  type AssetCategoryId,
  type AssetSourceTab,
  type CatalogAssetDef,
  type MountedCatalogAsset,
} from './catalogRegistry';

export interface AssetCatalog3DProps {
  onExit: () => void;
  demoMode?: boolean;
  onOpenDemoSwitcher?: () => void;
}

type StudioLighting = 'STUDIO' | 'DAYLIGHT' | 'SUNSET' | 'NIGHT';
type CameraPreset = 'ISO' | 'FRONT' | 'SIDE' | 'BACK' | 'TOP';

interface LightingPresetSpec {
  id: StudioLighting;
  labelEn: string;
  labelJa: string;
  bgHex: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  fillColor: number;
  fillIntensity: number;
  exposure: number;
}

const LIGHTING_PRESETS: Record<StudioLighting, LightingPresetSpec> = {
  STUDIO: {
    id: 'STUDIO',
    labelEn: 'Studio',
    labelJa: 'スタジオ',
    bgHex: 0x1e293b,
    hemiSky: 0xf8fafc,
    hemiGround: 0x475569,
    hemiIntensity: 1.15,
    sunColor: 0xfffdf8,
    sunIntensity: 1.85,
    sunPos: [14, 22, 16],
    fillColor: 0x93c5fd,
    fillIntensity: 0.65,
    exposure: 1.08,
  },
  DAYLIGHT: {
    id: 'DAYLIGHT',
    labelEn: 'Daylight',
    labelJa: '昼',
    bgHex: 0x9cc7ee,
    hemiSky: 0xdbeafe,
    hemiGround: 0x64748b,
    hemiIntensity: 1.35,
    sunColor: 0xfff8e7,
    sunIntensity: 2.2,
    sunPos: [20, 32, 14],
    fillColor: 0xbae6fd,
    fillIntensity: 0.55,
    exposure: 1.05,
  },
  SUNSET: {
    id: 'SUNSET',
    labelEn: 'Sunset',
    labelJa: '夕暮れ',
    bgHex: 0x3b2438,
    hemiSky: 0xfdba74,
    hemiGround: 0x312e81,
    hemiIntensity: 0.9,
    sunColor: 0xff8a3d,
    sunIntensity: 2.0,
    sunPos: [-22, 10, 14],
    fillColor: 0x818cf8,
    fillIntensity: 0.5,
    exposure: 1.05,
  },
  NIGHT: {
    id: 'NIGHT',
    labelEn: 'Night',
    labelJa: '夜',
    bgHex: 0x090f1d,
    hemiSky: 0x334155,
    hemiGround: 0x0f172a,
    hemiIntensity: 0.55,
    sunColor: 0x93c5fd,
    sunIntensity: 0.65,
    sunPos: [-12, 18, 12],
    fillColor: 0x1e293b,
    fillIntensity: 0.35,
    exposure: 1.0,
  },
};

interface TelemetryStats {
  drawCalls: number;
  rawMeshes: number;
  triangles: number;
  geometries: number;
  textures: number;
  dims: [number, number, number];
}

function readInitialUrlSelection(): { assetId: string; variantId: string } {
  try {
    const params = new URLSearchParams(window.location.search);
    const asset = findCatalogAsset(params.get('asset'));
    const requestedVariant = params.get('variant');
    const validVariant = asset.variants.find((v) => v.id === requestedVariant)?.id ?? asset.variants[0].id;
    return { assetId: asset.id, variantId: validVariant };
  } catch {
    return { assetId: ASSET_CATALOG[0].id, variantId: ASSET_CATALOG[0].variants[0].id };
  }
}

export const AssetCatalog3D: React.FC<AssetCatalog3DProps> = ({
  onExit,
  demoMode = false,
  onOpenDemoSwitcher,
}) => {
  const { t, language } = useLanguage();

  const initialSel = useMemo(() => readInitialUrlSelection(), []);
  const [sourceTab, setSourceTab] = useState<AssetSourceTab>(
    () => findCatalogAsset(initialSel.assetId).source
  );
  const [selectedAssetId, setSelectedAssetId] = useState<string>(initialSel.assetId);
  const [selectedVariantId, setSelectedVariantId] = useState<string>(initialSel.variantId);
  const [selectedCategory, setSelectedCategory] = useState<AssetCategoryId | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [lighting, setLighting] = useState<StudioLighting>('STUDIO');
  const [mobilePane, setMobilePane] = useState<'MODELS' | 'INSPECTOR' | 'NONE'>('MODELS');
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [showAxes, setShowAxes] = useState<boolean>(false);
  const [showBounds, setShowBounds] = useState<boolean>(false);
  const [wireframe, setWireframe] = useState<boolean>(false);
  const [batchPreview, setBatchPreview] = useState<boolean>(true);
  const [showStudentScale, setShowStudentScale] = useState<boolean>(false);
  const studentScaleRef = useRef<THREE.Group | null>(null);
  const rawMeshesRef = useRef<number>(0);
  const [actionValues, setActionValues] = useState<Record<string, string>>({});
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [gpuProfile, setGpuProfile] = useState<ClassroomGpuProfile | null>(null);
  const [telemetry, setTelemetry] = useState<TelemetryStats>({
    drawCalls: 0,
    rawMeshes: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    dims: [0, 0, 0],
  });

  const activeAsset: CatalogAssetDef = useMemo(
    () => findCatalogAsset(selectedAssetId),
    [selectedAssetId]
  );

  const customAssetsCount = useMemo(
    () => ASSET_CATALOG.filter((a) => a.source === 'custom').length,
    []
  );
  const importedAssetsCount = useMemo(
    () => ASSET_CATALOG.filter((a) => a.source === 'imported').length,
    []
  );

  const tabCategories = useMemo(
    () => ASSET_CATEGORIES.filter((cat) => cat.source === sourceTab),
    [sourceTab]
  );

  const tabAssets = useMemo(
    () => ASSET_CATALOG.filter((asset) => asset.source === sourceTab),
    [sourceTab]
  );

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tabAssets.filter((asset) => {
      if (selectedCategory !== 'ALL' && asset.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        asset.nameEn.toLowerCase().includes(q) ||
        asset.nameJa.toLowerCase().includes(q) ||
        asset.id.toLowerCase().includes(q) ||
        asset.subtitle.toLowerCase().includes(q) ||
        (asset.artist?.toLowerCase().includes(q) ?? false) ||
        asset.sourceFile.toLowerCase().includes(q) ||
        asset.variants.some(
          (v) => v.label.toLowerCase().includes(q) || v.id.toLowerCase().includes(q)
        )
      );
    });
  }, [tabAssets, selectedCategory, searchQuery]);

  const tabVariantsCount = useMemo(
    () => tabAssets.reduce((sum, a) => sum + a.variants.length, 0),
    [tabAssets]
  );

  const selectAsset = useCallback((asset: CatalogAssetDef, preferredVariant?: string) => {
    setSourceTab(asset.source);
    setSelectedAssetId(asset.id);
    const nextVariant =
      (preferredVariant && asset.variants.find((v) => v.id === preferredVariant)?.id) ||
      asset.variants[0].id;
    setSelectedVariantId(nextVariant);
    setActionValues((prev) => {
      const next: Record<string, string> = {};
      asset.actions?.forEach((a) => {
        const prevVal = prev[a.id];
        const hasMatch = prevVal !== undefined && a.options.some((o) => o.value === prevVal);
        next[a.id] = hasMatch ? prevVal : a.defaultValue;
      });
      return next;
    });
  }, []);

  const handleSwitchSourceTab = useCallback(
    (nextTab: AssetSourceTab) => {
      if (nextTab === sourceTab) return;
      const firstInTab = ASSET_CATALOG.find((a) => a.source === nextTab);
      setSourceTab(nextTab);
      setSelectedCategory('ALL');
      setSearchQuery('');
      if (firstInTab) {
        selectAsset(firstInTab);
      }
    },
    [sourceTab, selectAsset]
  );

  // Keep URL query params cleanly synced (?lab=3d-catalog&asset=...&variant=...), skipped in /demo mode
  useEffect(() => {
    if (demoMode) return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('lab', '3d-catalog');
      url.searchParams.set('asset', activeAsset.id);
      url.searchParams.set('variant', selectedVariantId);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore history API restrictions
    }
  }, [demoMode, activeAsset.id, selectedVariantId]);

  // Refs for persistent Three.js stage
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const mountedAssetRef = useRef<MountedCatalogAsset | null>(null);
  const assetBoundsRef = useRef<THREE.Box3>(new THREE.Box3());
  const boxHelperRef = useRef<THREE.Box3Helper | null>(null);
  const gridHelperRef = useRef<THREE.GridHelper | null>(null);
  const axesHelperRef = useRef<THREE.AxesHelper | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const sunLightRef = useRef<THREE.DirectionalLight | null>(null);
  const fillLightRef = useRef<THREE.DirectionalLight | null>(null);
  const autoRotateRef = useRef<boolean>(autoRotate);
  const showBoundsRef = useRef<boolean>(showBounds);
  const wireframeRef = useRef<boolean>(wireframe);

  autoRotateRef.current = autoRotate;
  showBoundsRef.current = showBounds;
  wireframeRef.current = wireframe;

  const frameCamera = useCallback(
    (preset: CameraPreset = 'ISO', assetForAngles?: CatalogAssetDef, overrideBox?: THREE.Box3) => {
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      const box = overrideBox && !overrideBox.isEmpty() ? overrideBox : assetBoundsRef.current;
      if (!camera || !controls || box.isEmpty()) return;

      const center = new THREE.Vector3();
      const size = new THREE.Vector3();
      box.getCenter(center);
      box.getSize(size);
      const radius = Math.max(0.02, size.length() * 0.5);
      const fovRad = THREE.MathUtils.degToRad(camera.fov);
      const baseDist = (radius / Math.sin(fovRad * 0.5)) * 0.72;
      const mult = assetForAngles?.defaultCameraAngles?.distanceMult ?? 1.15;
      const dist = Math.max(radius * 1.4, baseDist * mult);

      camera.near = Math.max(0.002, Math.min(0.1, radius * 0.02));
      camera.far = Math.max(80, radius * 45);
      camera.updateProjectionMatrix();

      let azDeg = assetForAngles?.defaultCameraAngles?.azimuthDeg ?? 35;
      let elDeg = assetForAngles?.defaultCameraAngles?.elevationDeg ?? 20;
      if (preset === 'FRONT') {
        azDeg = 0;
        elDeg = 12;
      } else if (preset === 'SIDE') {
        azDeg = 90;
        elDeg = 12;
      } else if (preset === 'BACK') {
        azDeg = 180;
        elDeg = 14;
      } else if (preset === 'TOP') {
        azDeg = 0;
        elDeg = 82;
      }

      const az = THREE.MathUtils.degToRad(azDeg);
      const el = THREE.MathUtils.degToRad(elDeg);
      camera.position.set(
        center.x + dist * Math.cos(el) * Math.sin(az),
        center.y + dist * Math.sin(el),
        center.z + dist * Math.cos(el) * Math.cos(az)
      );
      controls.target.copy(center);
      controls.minDistance = Math.max(0.02, radius * 0.4);
      controls.maxDistance = Math.max(6, radius * 8.5);
      controls.update();
    },
    []
  );

  // Initialize WebGL studio renderer once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const {
      renderer,
      camera,
      gpuProfile: detectedGpu,
      updateSize,
      trackFrameRate,
      cleanup: cleanupRenderer,
    } = createClassroomRenderer(container, {
      fov: 42,
      near: 0.08,
      far: 400,
      alpha: false,
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposure: LIGHTING_PRESETS.STUDIO.exposure,
    });
    setGpuProfile(detectedGpu);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(LIGHTING_PRESETS.STUDIO.bgHex);
    sceneRef.current = scene;

    const env = createRoomEnvironmentPMREM(renderer, 0.04);
    scene.environment = env.texture;

    camera.position.set(8, 5, 10);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.autoRotateSpeed = 1.6;
    controlsRef.current = controls;

    // Lights
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x475569, 1.15);
    const sun = new THREE.DirectionalLight(0xfffdf8, 1.85);
    sun.position.set(14, 22, 16);
    const fill = new THREE.DirectionalLight(0x93c5fd, 0.65);
    fill.position.set(-14, 8, -12);
    scene.add(hemi, sun, fill);
    hemiLightRef.current = hemi;
    sunLightRef.current = sun;
    fillLightRef.current = fill;

    // Reference studio grid & axes
    const grid = new THREE.GridHelper(32, 32, 0x64748b, 0x334155);
    grid.position.y = -0.005;
    scene.add(grid);
    gridHelperRef.current = grid;

    const axes = new THREE.AxesHelper(3.5);
    axes.visible = false;
    scene.add(axes);
    axesHelperRef.current = axes;

    const resizeObserver = new ResizeObserver(() => {
      updateSize();
    });
    resizeObserver.observe(container);

    let rafId = 0;
    let lastNow = performance.now();
    const startNow = lastNow;
    let telemetryTimer = 0;

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const rawDt = Math.max(0, (now - lastNow) * 0.001);
      lastNow = now;
      trackFrameRate(rawDt);
      const dt = Math.min(0.05, rawDt);
      const elapsedSec = (now - startNow) * 0.001;

      mountedAssetRef.current?.update?.(dt, elapsedSec);

      controls.autoRotate = autoRotateRef.current;
      controls.update();

      renderer.render(scene, camera);

      telemetryTimer += dt;
      if (telemetryTimer >= 0.25) {
        telemetryTimer = 0;
        const size = new THREE.Vector3();
        if (!assetBoundsRef.current.isEmpty()) {
          assetBoundsRef.current.getSize(size);
        }
        const maxDim = Math.max(size.x, size.y, size.z);
        const dimPrec = maxDim < 0.15 ? 1000 : 100;
        setTelemetry({
          drawCalls: renderer.info.render.calls,
          rawMeshes: rawMeshesRef.current,
          triangles: renderer.info.render.triangles,
          geometries: renderer.info.memory.geometries,
          textures: renderer.info.memory.textures,
          dims: [
            Math.round(size.x * dimPrec) / dimPrec,
            Math.round(size.y * dimPrec) / dimPrec,
            Math.round(size.z * dimPrec) / dimPrec,
          ],
        });
      }
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      if (mountedAssetRef.current) {
        scene.remove(mountedAssetRef.current.group);
        mountedAssetRef.current.dispose();
        mountedAssetRef.current = null;
      }
      if (boxHelperRef.current) {
        scene.remove(boxHelperRef.current);
        boxHelperRef.current.dispose();
        boxHelperRef.current = null;
      }
      grid.dispose();
      axes.dispose();
      controls.dispose();
      env.dispose();
      cleanupRenderer();
      sceneRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
      rendererRef.current = null;
    };
  }, []);

  // Mount active asset + variant whenever selection changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    // Clean up previous asset cleanly
    if (mountedAssetRef.current) {
      scene.remove(mountedAssetRef.current.group);
      mountedAssetRef.current.dispose();
      mountedAssetRef.current = null;
    }
    if (boxHelperRef.current) {
      scene.remove(boxHelperRef.current);
      boxHelperRef.current.dispose();
      boxHelperRef.current = null;
    }

    const validVariant =
      activeAsset.variants.find((v) => v.id === selectedVariantId)?.id ?? activeAsset.variants[0].id;
    const mounted = activeAsset.mount(validVariant);

    let rawCount = 0;
    mounted.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) rawCount++;
    });
    rawMeshesRef.current = rawCount;

    const skipAutoBatch =
      activeAsset.id === 'player_avatar' ||
      activeAsset.id === 'bicycle' ||
      activeAsset.id === 'commuter_train_4car' ||
      activeAsset.id === 'commuter_train_lead' ||
      activeAsset.id === 'fumikiri_crossing' ||
      activeAsset.id === 'tamaire_basket' ||
      activeAsset.id.startsWith('suzuka_') ||
      activeAsset.category === 'culinary' ||
      activeAsset.source === 'imported';

    if (batchPreview && !skipAutoBatch && (mounted.group as THREE.Group).isGroup) {
      batchStaticMeshes(
        mounted.group as THREE.Group,
        [
          'AmusementPark_WheelRotor',
          'AmusementPark_CarouselRotor',
          'Park_SwingSeat_0',
          'Park_SwingSeat_1',
          'MantaRay',
        ],
        {
          ignoreShadowFlags: true,
          bakeVertexColors: true,
          atlasUniqueTextMaps: true,
        }
      );
    }

    // Apply any active action defaults immediately
    activeAsset.actions?.forEach((a) => {
      const val = actionValues[a.id] ?? a.defaultValue;
      mounted.onAction?.(a.id, val);
    });

    scene.add(mounted.group);
    mountedAssetRef.current = mounted;

    const refreshMountedPresentation = (target: MountedCatalogAsset, updateRawCount: boolean) => {
      if (mountedAssetRef.current !== target) return;

      let meshCount = 0;
      target.group.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          meshCount++;
          const mat = (o as THREE.Mesh).material;
          if (wireframeRef.current) {
            if (Array.isArray(mat)) mat.forEach((m) => ('wireframe' in m ? ((m as THREE.MeshStandardMaterial).wireframe = true) : null));
            else if (mat && 'wireframe' in mat) (mat as THREE.MeshStandardMaterial).wireframe = true;
          }
        }
      });
      if (updateRawCount) {
        rawMeshesRef.current = meshCount;
      }

      target.group.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(target.group);
      assetBoundsRef.current.copy(box);

      if (boxHelperRef.current) {
        scene.remove(boxHelperRef.current);
        boxHelperRef.current.dispose();
        boxHelperRef.current = null;
      }
      const helper = new THREE.Box3Helper(box, 0x38bdf8);
      helper.visible = showBoundsRef.current;
      scene.add(helper);
      boxHelperRef.current = helper;

      // Scale grid & axes cleanly for tiny (0.04m) through massive (30m) meter-scale assets
      const size = new THREE.Vector3();
      box.getSize(size);
      const maxSpan = Math.max(size.x, size.z, size.y);
      if (gridHelperRef.current) {
        const gridScale =
          maxSpan < 0.15
            ? 0.02
            : maxSpan < 0.8
            ? 0.08
            : maxSpan < 2.2
            ? 0.35
            : maxSpan > 18
            ? 1.4
            : 0.85;
        gridHelperRef.current.scale.setScalar(gridScale);
      }
      if (axesHelperRef.current) {
        const axesScale = Math.max(0.03, Math.min(1.0, (maxSpan * 0.45) / 3.5));
        axesHelperRef.current.scale.setScalar(axesScale);
      }

      frameCamera('ISO', activeAsset);
    };

    refreshMountedPresentation(mounted, false);
    mounted.onContentReady?.(() => refreshMountedPresentation(mounted, true));
    // Intentionally re-mount only on asset or variant change (actions update live via onAction)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAsset, selectedVariantId, frameCamera, batchPreview]);

  // 1.4m Grade 5 Student Scale Reference Silhouette
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (studentScaleRef.current) {
      scene.remove(studentScaleRef.current);
      disposeObject3D(studentScaleRef.current);
      studentScaleRef.current = null;
    }
    if (!showStudentScale) {
      frameCamera('ISO', activeAsset);
      return;
    }

    const student = buildPlayerAvatar();
    const ghostMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.48,
      roughness: 0.4,
      depthWrite: false,
    });
    student.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).material = ghostMat;
        (obj as THREE.Mesh).castShadow = false;
      }
    });
    const size = new THREE.Vector3();
    assetBoundsRef.current.getSize(size);
    const margin = size.x < 0.6 ? 0.48 : 1.05;
    const offsetX = Number.isFinite(size.x) && size.x > 0 ? -(size.x * 0.5 + margin) : -1.2;
    student.group.position.set(offsetX, 0, 0);
    scene.add(student.group);
    studentScaleRef.current = student.group;

    // For sub-meter tabletop assets (food, dice), pull camera out to frame both asset & 1.4m student
    if (size.y < 0.9 && !assetBoundsRef.current.isEmpty()) {
      student.group.updateMatrixWorld(true);
      const combined = assetBoundsRef.current.clone().union(new THREE.Box3().setFromObject(student.group));
      frameCamera('ISO', activeAsset, combined);
    }

    return () => {
      if (studentScaleRef.current) {
        scene.remove(studentScaleRef.current);
        disposeObject3D(studentScaleRef.current);
        studentScaleRef.current = null;
      }
    };
  }, [showStudentScale, activeAsset, selectedVariantId, batchPreview, frameCamera]);

  // Apply lighting preset
  useEffect(() => {
    const spec = LIGHTING_PRESETS[lighting];
    if (sceneRef.current) sceneRef.current.background = new THREE.Color(spec.bgHex);
    if (rendererRef.current) rendererRef.current.toneMappingExposure = spec.exposure;
    if (hemiLightRef.current) {
      hemiLightRef.current.color.setHex(spec.hemiSky);
      hemiLightRef.current.groundColor.setHex(spec.hemiGround);
      hemiLightRef.current.intensity = spec.hemiIntensity;
    }
    if (sunLightRef.current) {
      sunLightRef.current.color.setHex(spec.sunColor);
      sunLightRef.current.intensity = spec.sunIntensity;
      sunLightRef.current.position.set(...spec.sunPos);
    }
    if (fillLightRef.current) {
      fillLightRef.current.color.setHex(spec.fillColor);
      fillLightRef.current.intensity = spec.fillIntensity;
    }
  }, [lighting]);

  // Apply helper toggles
  useEffect(() => {
    if (gridHelperRef.current) gridHelperRef.current.visible = showGrid;
  }, [showGrid]);

  useEffect(() => {
    if (axesHelperRef.current) axesHelperRef.current.visible = showAxes;
  }, [showAxes]);

  useEffect(() => {
    if (boxHelperRef.current) boxHelperRef.current.visible = showBounds;
  }, [showBounds]);

  useEffect(() => {
    const group = mountedAssetRef.current?.group;
    if (!group) return;
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => {
            if ('wireframe' in m) (m as THREE.MeshStandardMaterial).wireframe = wireframe;
          });
        } else if (mat && 'wireframe' in mat) {
          (mat as THREE.MeshStandardMaterial).wireframe = wireframe;
        }
      }
    });
  }, [wireframe]);

  // Cycle variants helper
  const stepVariant = useCallback(
    (delta: number) => {
      const list = activeAsset.variants;
      if (list.length <= 1) return;
      const curIdx = Math.max(0, list.findIndex((v) => v.id === selectedVariantId));
      const nextIdx = (curIdx + delta + list.length) % list.length;
      setSelectedVariantId(list[nextIdx].id);
    },
    [activeAsset, selectedVariantId]
  );

  // Keyboard shortcuts for fast QA browsing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === '[' || e.key === 'ArrowLeft') {
        e.preventDefault();
        stepVariant(-1);
      } else if (e.key === ']' || e.key === 'ArrowRight') {
        e.preventDefault();
        stepVariant(1);
      } else if (e.key === 'r' || e.key === 'R') {
        frameCamera('ISO', activeAsset);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stepVariant, frameCamera, activeAsset]);

  const handleActionChange = (actionId: string, value: string) => {
    setActionValues((prev) => ({ ...prev, [actionId]: value }));
    mountedAssetRef.current?.onAction?.(actionId, value);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleExit = () => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('lab');
      url.searchParams.delete('asset');
      url.searchParams.delete('variant');
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore
    }
    onExit();
  };

  return (
    <div className="fixed inset-0 z-50 h-dvh w-screen overflow-hidden flex flex-col bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 select-none">
      {/* Compact Zero-Shift Bilingual Top Header */}
      <header className="min-h-12 py-1.5 sm:px-3 demo-safe-header shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={handleExit}
            className="inline-flex items-center gap-1 px-2.5 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold transition-colors shrink-0 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft size={14} />
            <span>{demoMode ? t('Demos', '戻る') : t('Hub', '戻る')}</span>
          </button>
          {demoMode && onOpenDemoSwitcher && (
            <button
              type="button"
              onClick={onOpenDemoSwitcher}
              aria-label={t('Switch Demo', 'デモ切替')}
              className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-950 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 cursor-pointer active:scale-95"
            >
              <LayoutGrid size={15} />
            </button>
          )}
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-sky-500 to-indigo-600 text-white hidden sm:flex items-center justify-center shrink-0 shadow-xs">
            <Box size={15} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-xs sm:text-sm font-black tracking-tight truncate">
                {t('3D Asset Catalogue', '3Dアセットカタログ')}
              </h1>
              <span
                className={`hidden lg:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                  sourceTab === 'custom'
                    ? 'bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300'
                    : 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {tabAssets.length} {t('models', 'モデル')} · {tabVariantsCount} {t('variants', '種')}
              </span>
            </div>
          </div>
        </div>

        {/* Dedicated Source Tabs (md+ inline in header; <md renders clean row directly below) */}
        <div
          className="hidden md:inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0"
          role="tablist"
          aria-label={t('Asset source', 'アセット区分')}
        >
          <button
            type="button"
            role="tab"
            aria-selected={sourceTab === 'custom'}
            onClick={() => handleSwitchSourceTab('custom')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer whitespace-nowrap ${
              sourceTab === 'custom'
                ? 'bg-sky-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t('Built-In', '自作3D')} ({customAssetsCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={sourceTab === 'imported'}
            onClick={() => handleSwitchSourceTab('imported')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer whitespace-nowrap ${
              sourceTab === 'imported'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t('External CC0', '外部CC0素材')} ({importedAssetsCount})
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
          <button
            type="button"
            onClick={handleCopyLink}
            aria-label={copiedLink ? t('Copied!', 'コピー済') : t('Copy Link', 'リンク')}
            className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold transition-colors cursor-pointer shadow-xs shrink-0"
          >
            {copiedLink ? <Check size={13} /> : <Link2 size={13} />}
            <span className="hidden sm:inline">{copiedLink ? t('Copied!', 'コピー済') : t('Copy Link', 'リンク')}</span>
          </button>
        </div>
      </header>

      {/* Mobile-Only Source Tab Bar (<md) so Row 1 never overflows on narrow phones */}
      <div
        className="md:hidden grid grid-cols-2 gap-1.5 demo-safe-x py-1.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0"
        role="tablist"
        aria-label={t('Asset source', 'アセット区分')}
      >
        <button
          type="button"
          role="tab"
          aria-selected={sourceTab === 'custom'}
          onClick={() => handleSwitchSourceTab('custom')}
          className={`h-8 rounded-xl text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap ${
            sourceTab === 'custom'
              ? 'bg-sky-600 text-white shadow-xs'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          {t('Built-In', '自作3D')} ({customAssetsCount})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={sourceTab === 'imported'}
          onClick={() => handleSwitchSourceTab('imported')}
          className={`h-8 rounded-xl text-xs font-extrabold transition-all cursor-pointer whitespace-nowrap ${
            sourceTab === 'imported'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          {t('External CC0', '外部CC0素材')} ({importedAssetsCount})
        </button>
      </div>

      {/* Main 3-Pane Landscape Studio Workspace (Mobile-priority 3D + Tabbed Drawer on <md) */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row">
        {/* LEFT SIDEBAR: Search, Categories & Asset List */}
        <aside className={`order-3 md:order-1 w-full md:w-56 lg:w-68 xl:w-72 shrink-0 h-[36dvh] md:h-auto border-t md:border-t-0 md:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex-col min-h-0 ${mobilePane === 'MODELS' ? 'flex' : 'hidden md:flex'}`}>
          {/* Search Input */}
          <div className="p-2.5 border-b border-slate-200 dark:border-slate-800 space-y-2 shrink-0">
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  sourceTab === 'custom'
                    ? t('Filter built-in 3D...', '自作3Dを検索...')
                    : t('Filter external CC0...', '外部CC0を検索...')
                }
                className="w-full pl-8 pr-7 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Category Pills (scoped strictly to active sourceTab) */}
            <div className="flex flex-wrap gap-1">
              <button
                onClick={() => setSelectedCategory('ALL')}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  selectedCategory === 'ALL'
                    ? sourceTab === 'custom'
                      ? 'bg-sky-600 text-white'
                      : 'bg-emerald-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {t('All', 'すべて')}
              </button>
              {tabCategories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    selectedCategory === cat.id
                      ? sourceTab === 'custom'
                        ? 'bg-sky-600 text-white'
                        : 'bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {language === 'ja' ? cat.labelJa : cat.labelEn}
                </button>
              ))}
            </div>
          </div>

          {/* Scrollable Asset List */}
          <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1 demo-safe-bottom">
            {filteredAssets.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">
                {t('No matching 3D assets.', '一致する3Dアセットがありません。')}
              </p>
            ) : (
              filteredAssets.map((asset) => {
                const isSelected = asset.id === activeAsset.id;
                const activeBg = sourceTab === 'custom' ? 'bg-sky-600 text-white' : 'bg-emerald-600 text-white';
                return (
                  <button
                    key={asset.id}
                    onClick={() => selectAsset(asset)}
                    className={`w-full text-left px-2.5 py-2 rounded-xl transition-all flex items-center justify-between gap-2 cursor-pointer ${
                      isSelected
                        ? `${activeBg} shadow-xs`
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800/80 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-extrabold truncate">
                        {language === 'ja' ? asset.nameJa : asset.nameEn}
                      </div>
                      <div
                        className={`text-[10px] truncate ${
                          isSelected
                            ? sourceTab === 'custom'
                              ? 'text-sky-100'
                              : 'text-emerald-100'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {asset.source === 'imported'
                          ? `${asset.artist} · ${asset.license ?? 'CC0-1.0'}`
                          : language === 'ja'
                            ? asset.nameEn
                            : asset.nameJa}
                      </div>
                    </div>
                    {asset.variants.length > 1 && (
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-black shrink-0 ${
                          isSelected
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        ×{asset.variants.length}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* CENTER 3D VIEWPORT */}
        <main className="order-1 md:order-2 flex-1 min-w-0 min-h-[40dvh] md:min-h-0 relative bg-slate-900">
          <div ref={mountRef} className="w-full h-full" />

          {/* Top-Left Live WebGL Telemetry HUD */}
          <div className="absolute top-2.5 left-2.5 right-2.5 pointer-events-none flex flex-wrap items-center gap-1.5">
            <div className="px-2.5 py-1 rounded-xl bg-slate-950/75 text-white backdrop-blur border border-white/10 text-[11px] font-mono flex items-center gap-2 shadow-sm max-w-full overflow-x-auto no-scrollbar">
              <span
                className={`px-1.5 py-0.5 rounded-md border font-bold whitespace-nowrap ${
                  telemetry.drawCalls < 30
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30'
                    : telemetry.drawCalls < 60
                    ? 'bg-amber-500/20 text-amber-300 border-amber-400/30'
                    : 'bg-rose-500/20 text-rose-300 border-rose-400/30'
                }`}
              >
                {telemetry.drawCalls} calls
              </span>
              {batchPreview && telemetry.rawMeshes > telemetry.drawCalls + 5 && (
                <span className="px-1.5 py-0.5 rounded-md bg-violet-500/25 text-violet-200 border border-violet-400/30 font-bold text-[10px] whitespace-nowrap">
                  BATCHED ({telemetry.rawMeshes} raw)
                </span>
              )}
              <span className="text-slate-500">|</span>
              <span className="whitespace-nowrap">
                <strong className="text-emerald-400">{telemetry.triangles.toLocaleString()}</strong> tris
              </span>
              <span className="text-slate-500 hidden sm:inline">|</span>
              <span className="hidden sm:inline whitespace-nowrap">
                {telemetry.dims[0]}×{telemetry.dims[1]}×{telemetry.dims[2]}m
              </span>
              {gpuProfile && (
                <>
                  <span className="text-slate-500 hidden lg:inline">|</span>
                  <span className="hidden lg:inline text-amber-300">T{gpuProfile.tier}</span>
                </>
              )}
            </div>
          </div>

          {/* Bottom-Center Quick Camera Presets Bar */}
          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1 px-2 py-1.5 rounded-2xl bg-slate-950/80 text-white backdrop-blur border border-white/10 shadow-lg max-w-[94%] overflow-x-auto no-scrollbar">
            <Camera size={13} className="text-sky-400 mx-1 hidden sm:block shrink-0" />
            {(
              [
                ['ISO', t('3/4 Fit', '斜め')],
                ['FRONT', t('Front', '正面')],
                ['SIDE', t('Side', '側面')],
                ['BACK', t('Rear', '背面')],
                ['TOP', t('Top', '真上')],
              ] as const
            ).map(([preset, label]) => (
              <button
                key={preset}
                onClick={() => frameCamera(preset, activeAsset)}
                className="px-2 py-1 rounded-lg text-[11px] font-bold hover:bg-white/15 active:scale-95 transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                {label}
              </button>
            ))}
          </div>
        </main>

        {/* MOBILE-ONLY TAB BAR (<md) */}
        <div
          className={`order-2 md:hidden grid grid-cols-3 gap-1 p-1.5 bg-slate-100 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 shrink-0 ${
            mobilePane === 'NONE' ? 'demo-safe-bottom' : ''
          }`}
        >
          <button
            type="button"
            onClick={() => setMobilePane('MODELS')}
            className={`py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
              mobilePane === 'MODELS'
                ? 'bg-sky-600 text-white shadow-xs'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
            }`}
          >
            📦 {t(`Models (${filteredAssets.length})`, `モデル (${filteredAssets.length})`)}
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('INSPECTOR')}
            className={`py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
              mobilePane === 'INSPECTOR'
                ? 'bg-sky-600 text-white shadow-xs'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
            }`}
          >
            🎛️ {t('Controls', '調整')}
          </button>
          <button
            type="button"
            onClick={() => setMobilePane(mobilePane === 'NONE' ? 'MODELS' : 'NONE')}
            className={`py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
              mobilePane === 'NONE'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
            }`}
          >
            ✨ {t('Full 3D', '全画面3D')}
          </button>
        </div>

        {/* RIGHT INSPECTOR PANEL: Variants, Interactive States, Lighting & Debug */}
        <aside className={`order-3 md:order-3 w-full md:w-56 lg:w-68 xl:w-72 shrink-0 h-[36dvh] md:h-auto border-t md:border-t-0 md:border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex-col min-h-0 overflow-y-auto p-3 space-y-4 demo-safe-bottom ${mobilePane === 'INSPECTOR' ? 'flex' : 'hidden md:flex'}`}>
          {/* Asset Metadata */}
          <div className="space-y-1.5">
            <div>
              {activeAsset.source === 'custom' ? (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black tracking-wide bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800/70">
                  {t('BUILT-IN · Levi-Sensei', '自作3D · Levi-Sensei')}
                </span>
              ) : (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black tracking-wide bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70">
                  {t(
                    `EXTERNAL CC0 · ${activeAsset.artist ?? 'Imported'}`,
                    `外部CC0素材 · ${activeAsset.artist ?? 'Imported'}`
                  )}
                </span>
              )}
            </div>
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-sm font-black leading-tight">
                {language === 'ja' ? activeAsset.nameJa : activeAsset.nameEn}
              </h2>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
              {activeAsset.subtitle}
            </p>
            <div className="text-[10px] font-mono px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 truncate">
              {activeAsset.sourceFile}
            </div>
          </div>

          {/* Interactive Asset Controls (e.g. Gate Open/Close, Avatar Animation, Burger Exploded) */}
          {activeAsset.actions && activeAsset.actions.length > 0 && (
            <div className="space-y-2">
              {activeAsset.actions.map((action) => {
                const current = actionValues[action.id] ?? action.defaultValue;
                return (
                  <div key={action.id} className="space-y-1.5">
                    <div className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <Sparkles size={12} className="text-amber-500" />
                      <span>{language === 'ja' ? action.labelJa : action.labelEn}</span>
                    </div>
                    <div
                      className="grid gap-1"
                      style={{ gridTemplateColumns: `repeat(${Math.min(action.options.length, 3)}, minmax(0, 1fr))` }}
                    >
                      {action.options.map((opt) => (
                        <button
                          key={opt.value}
                          onClick={() => handleActionChange(action.id, opt.value)}
                          className={`px-2 py-1.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
                            current === opt.value
                              ? 'bg-amber-500 text-slate-950 shadow-xs'
                              : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {language === 'ja' ? opt.labelJa : opt.labelEn}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Variants / Palette Swatches */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t('Variations', 'バリエーション')} ({activeAsset.variants.length})
              </span>
              {activeAsset.variants.length > 1 && (
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => stepVariant(-1)}
                    className="p-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    title={t('Previous variant ([)', '前へ ([)')}
                  >
                    <ChevronLeft size={13} />
                  </button>
                  <button
                    onClick={() => stepVariant(1)}
                    className="p-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    title={t('Next variant (])', '次へ (])')}
                  >
                    <ChevronRight size={13} />
                  </button>
                </div>
              )}
            </div>
            <div className="grid grid-cols-1 gap-1 max-h-48 overflow-y-auto pr-0.5">
              {activeAsset.variants.map((v) => {
                const isActive = v.id === selectedVariantId;
                return (
                  <button
                    key={v.id}
                    onClick={() => setSelectedVariantId(v.id)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-sky-600 text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {v.swatch && (
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-black/20 shrink-0"
                        style={{ backgroundColor: v.swatch }}
                      />
                    )}
                    <span className="truncate">{v.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Lighting Presets */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t('Lighting', 'ライティング')}
            </span>
            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  ['STUDIO', Sunrise],
                  ['DAYLIGHT', Sun],
                  ['SUNSET', Sunset],
                  ['NIGHT', Moon],
                ] as const
              ).map(([id, Icon]) => {
                const spec = LIGHTING_PRESETS[id];
                const active = lighting === id;
                return (
                  <button
                    key={id}
                    onClick={() => setLighting(id)}
                    className={`py-1.5 px-1 rounded-xl text-[10px] font-bold flex flex-col items-center gap-0.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Icon size={13} />
                    <span>{language === 'ja' ? spec.labelJa : spec.labelEn}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* QA Debug Toggles */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t('Viewport Helpers', '表示オプション')}
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => setAutoRotate((v) => !v)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  autoRotate
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <RotateCw size={12} />
                <span>{t('Turntable', '回転')}</span>
              </button>
              <button
                onClick={() => setWireframe((v) => !v)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  wireframe
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Layers size={12} />
                <span>{t('Wireframe', 'ワイヤー')}</span>
              </button>
              <button
                onClick={() => setShowGrid((v) => !v)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  showGrid
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Grid3x3 size={12} />
                <span>{t('Grid', 'グリッド')}</span>
              </button>
              <button
                onClick={() => setShowBounds((v) => !v)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  showBounds
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Box size={12} />
                <span>{t('Bounds', '境界枠')}</span>
              </button>
              <button
                onClick={() => setShowAxes((v) => !v)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  showAxes
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Compass size={12} />
                <span>{t('XYZ Axes', 'XYZ軸')}</span>
              </button>
              <button
                onClick={() => setBatchPreview((v) => !v)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  batchPreview
                    ? 'bg-violet-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Zap size={12} />
                <span>{t('Batched', '統合描画')}</span>
              </button>
              <button
                onClick={() => setShowStudentScale((v) => !v)}
                className={`col-span-2 px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  showStudentScale
                    ? 'bg-cyan-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Users size={12} />
                <span>{t('1.4m Student Scale Reference', '1.4m 児童スケール比較')}</span>
              </button>
            </div>
            <p className="text-[10px] text-slate-400 pt-1">
              {t('Shortcuts: [ / ] cycle variants · R reset camera', 'ショートカット: [ / ] 切替 · R カメラリセット')}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
};
