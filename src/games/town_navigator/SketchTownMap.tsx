import React, { useCallback, useEffect, useId, useMemo, useRef } from 'react';
import { getBuildingSpriteUrl } from './buildingSprites';
import type { Point2D } from './navigationLogic';
import type {
  SketchBuildingCategory,
  SketchGridBuilding,
  SketchGridLayout,
} from './multiplayer/sketchGridGenerator';
import {
  buildSmoothSvgPath,
  decodeStrokePoints,
  encodeStrokePoints,
  getSubmissionEndpoint,
} from './multiplayer/sketchUtils';
import {
  advanceRoadTracePath,
  computePolylineLength,
  encodeRoadTracePoints,
  snapPointToRoadGrid,
  truncateRoadPathToPoint,
} from './multiplayer/sketchRoadTrace';
import {
  REPLAY_TARGET_DURATION_MS,
  sampleTimelineLength,
} from './multiplayer/sketchReplay';
import type { SketchDrawMode, SketchMapTheme, TownSketchStroke } from './multiplayer/types';

export interface Town2DStartFlag {
  x: number;
  z: number;
  /** Facing direction stepping out of the start building (radians: sin=X, cos=Z) */
  heading: number;
  showLeftRightCues?: boolean;
}

export interface Town2DSketchOverlay {
  id: string;
  label?: string;
  color: string;
  strokes: TownSketchStroke[];
  opacity?: number;
  strokeScale?: number;
  isSpotlight?: boolean;
  isDimmed?: boolean;
  showEndBadge?: boolean;
  useStrokeColors?: boolean;
  drawTimeline?: number[];
  fallbackStartMs?: number;
  fallbackEndMs?: number;
}

export interface Town2DBuildingBadge {
  count: number;
  isCorrect?: boolean;
  isSelectedFilter?: boolean;
}

export interface SketchReplayConfig {
  active: boolean;
  playing: boolean;
  /** Normalized [0..1] start or scrub position */
  progress: number;
  /** Total real elapsed round span in ms */
  spanMs: number;
  /** Compressed playback duration in ms (default 5000) */
  durationMs?: number;
  /** Incremented to force restart from progress (e.g. clicking Replay) */
  playToken?: number;
  onProgressSync?: (progress: number) => void;
  onComplete?: () => void;
}

export interface SketchTownDrawingConfig {
  enabled: boolean;
  toolMode: 'DRAW' | 'PICK';
  drawMode: SketchDrawMode;
  penColor: string;
  penWidth: number;
  strokes: TownSketchStroke[];
  maxInkLength: number;
  usedInkLength: number;
  maxStrokes: number;
  onStrokeComplete: (stroke: TownSketchStroke) => void;
  onReplaceStrokes?: (strokes: TownSketchStroke[]) => void;
  onBuildingTap?: (building: SketchGridBuilding) => void;
  onAutoPickBuilding?: (building: SketchGridBuilding) => void;
  onInkLimitReached?: (reason: 'INK' | 'STROKES' | 'START_AT_FLAG') => void;
  onDrawingSample?: (liveCumLength: number, force?: boolean) => void;
}

interface SketchTownMapProps {
  layout: SketchGridLayout;
  theme?: SketchMapTheme;
  startBuildingId?: string;
  selectedBuildingId?: string | null;
  revealedTargetId?: string;
  highlightBuildingId?: string;
  optimalPath?: Array<{ x: number; z: number }>;
  startFlag?: Town2DStartFlag | null;
  sketchOverlays?: Town2DSketchOverlay[];
  buildingBadges?: Record<string, Town2DBuildingBadge>;
  eliminatedBuildingIds?: Set<string>;
  choiceBadges?: Record<
    string,
    { label: string; shape?: string; color: string; isEliminated?: boolean }
  >;
  walkerPoint?: { x: number; z: number } | null;
  drawingConfig?: SketchTownDrawingConfig;
  replayConfig?: SketchReplayConfig;
  showJapanese?: boolean;
  showBuildingNames?: boolean;
  onBuildingClick?: (building: SketchGridBuilding) => void;
  className?: string;
}

const MEXT_FONT = `'UD Digi Kyokasho N-B', 'BIZ UDPGothic', 'Zen Maru Gothic', sans-serif`;

const CATEGORY_ACCENT: Record<
  SketchBuildingCategory,
  { washLight: string; strokeLight: string; stripe: string }
> = {
  CIVIC: { washLight: '#eff6ff', strokeLight: '#93c5fd', stripe: '#3b82f6' },
  SHOP: { washLight: '#fff7ed', strokeLight: '#fdba74', stripe: '#f97316' },
  CULTURE: { washLight: '#ecfdf5', strokeLight: '#6ee7b7', stripe: '#10b981' },
  LANDMARK: { washLight: '#faf5ff', strokeLight: '#d8b4fe', stripe: '#a855f7' },
};

/**
 * Splits full unabbreviated building names cleanly into 1 or 2 balanced lines
 * without ever abbreviating or truncating.
 */
function wrapBuildingName(nameEn: string, maxCharsPerLine: number): string[] {
  if (nameEn.length <= maxCharsPerLine) return [nameEn];
  const words = nameEn.split(' ');
  if (words.length <= 1) return [nameEn];

  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  // Merge beyond 2 lines gently onto line 2 if edge case
  if (lines.length > 2) {
    return [lines[0], lines.slice(1).join(' ')];
  }
  return lines;
}

function hitTestGridBuilding(
  x: number,
  z: number,
  buildings: SketchGridBuilding[]
): SketchGridBuilding | null {
  for (const b of buildings) {
    if (x >= b.x - 1.5 && x <= b.x + b.w + 1.5 && z >= b.z - 1.5 && z <= b.z + b.h + 1.5) {
      return b;
    }
  }
  return null;
}

export const SketchTownMap: React.FC<SketchTownMapProps> = ({
  layout,
  theme = 'TEXTBOOK_BOARD',
  startBuildingId,
  selectedBuildingId,
  revealedTargetId,
  highlightBuildingId,
  optimalPath,
  startFlag,
  sketchOverlays,
  buildingBadges,
  eliminatedBuildingIds,
  choiceBadges,
  walkerPoint,
  drawingConfig,
  replayConfig,
  showJapanese = true,
  showBuildingNames = true,
  onBuildingClick,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const svgRef = useRef<SVGSVGElement | null>(null);
  const overlaysGroupRef = useRef<SVGGElement | null>(null);
  const tipHandleRef = useRef<SVGGElement | null>(null);
  const draftPathRef = useRef<SVGPathElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const pointerOriginRef = useRef<{
    cx: number;
    cy: number;
    maxPx: number;
    startedInsideBuildingId: string | null;
  } | null>(null);
  const activePointsRef = useRef<Point2D[]>([]);
  const activeModeRef = useRef<'NONE' | 'ROAD_TRACE' | 'FREEHAND' | 'TAP_ONLY'>('NONE');
  const blockedReasonRef = useRef<'INK' | 'STROKES' | 'START_AT_FLAG' | null>(null);
  const activeStrokeLenRef = useRef<number>(0);
  const limitNotifiedRef = useRef<boolean>(false);
  const replayProgressCbRef = useRef(replayConfig?.onProgressSync);
  replayProgressCbRef.current = replayConfig?.onProgressSync;
  const replayCompleteCbRef = useRef(replayConfig?.onComplete);
  replayCompleteCbRef.current = replayConfig?.onComplete;
  const replayOverlaysRef = useRef(sketchOverlays);
  replayOverlaysRef.current = sketchOverlays;

  const isIllustrated = theme === 'ILLUSTRATED_MAP';
  const isHorizontalCard = layout.preset.cardLayout === 'HORIZONTAL';

  const optimalPoints = useMemo(() => {
    if (!optimalPath || optimalPath.length < 2) return '';
    return optimalPath.map((p) => `${p.x.toFixed(1)},${p.z.toFixed(1)}`).join(' ');
  }, [optimalPath]);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number): Point2D | null => {
      const svg = svgRef.current;
      if (!svg) return null;
      const ctm = svg.getScreenCTM();
      if (!ctm) return null;
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const world = pt.matrixTransform(ctm.inverse());
      return {
        x: Math.max(layout.bounds.minX, Math.min(layout.bounds.maxX, world.x)),
        z: Math.max(layout.bounds.minZ, Math.min(layout.bounds.maxZ, world.y)),
      };
    },
    [layout.bounds]
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (!drawingConfig?.enabled) return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (activePointerIdRef.current !== null) return;
      const worldPt = clientToWorld(e.clientX, e.clientY);
      if (!worldPt) return;

      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failures
      }
      const hitStart = hitTestGridBuilding(worldPt.x, worldPt.z, layout.buildings);
      activePointerIdRef.current = e.pointerId;
      pointerOriginRef.current = {
        cx: e.clientX,
        cy: e.clientY,
        maxPx: 0,
        startedInsideBuildingId: hitStart?.id ?? null,
      };
      limitNotifiedRef.current = false;
      blockedReasonRef.current = null;
      activeStrokeLenRef.current = 0;

      const draftEl = draftPathRef.current;
      const prepareDraftStyle = () => {
        if (draftEl) {
          draftEl.setAttribute('stroke', drawingConfig.penColor);
          draftEl.setAttribute('stroke-width', String(drawingConfig.penWidth));
          draftEl.setAttribute('d', '');
        }
      };

      if (drawingConfig.toolMode !== 'DRAW') {
        activeModeRef.current = 'TAP_ONLY';
        activePointsRef.current = [];
        if (draftEl) draftEl.setAttribute('d', '');
        return;
      }

      if (drawingConfig.drawMode === 'ROAD_TRACE') {
        const flagAnchor = startFlag
          ? snapPointToRoadGrid({ x: startFlag.x, z: startFlag.z }, layout)
          : snapPointToRoadGrid(worldPt, layout);
        const rawExisting =
          drawingConfig.strokes.length > 0
            ? decodeStrokePoints(drawingConfig.strokes[0]?.points)
            : [];
        const existingPts = rawExisting.map((p) => snapPointToRoadGrid(p, layout));

        let startPts: Point2D[] | null = null;
        if (existingPts.length < 2) {
          if (Math.hypot(worldPt.x - flagAnchor.x, worldPt.z - flagAnchor.z) <= layout.streetW * 2.5) {
            startPts = [flagAnchor];
          }
        } else {
          const tip = existingPts[existingPts.length - 1];
          if (Math.hypot(worldPt.x - tip.x, worldPt.z - tip.z) <= layout.streetW * 2.6) {
            startPts = existingPts;
          } else if (Math.hypot(worldPt.x - flagAnchor.x, worldPt.z - flagAnchor.z) <= layout.streetW * 1.9) {
            startPts = [flagAnchor];
          } else {
            const truncated = truncateRoadPathToPoint(existingPts, worldPt, layout.streetW * 1.35);
            if (truncated) startPts = truncated;
          }
        }

        if (!startPts) {
          activeModeRef.current = 'TAP_ONLY';
          blockedReasonRef.current = 'START_AT_FLAG';
          activePointsRef.current = [];
          if (draftEl) draftEl.setAttribute('d', '');
          return;
        }

        activeModeRef.current = 'ROAD_TRACE';
        prepareDraftStyle();
        if (overlaysGroupRef.current) overlaysGroupRef.current.setAttribute('opacity', '0');
        drawingConfig.onDrawingSample?.(computePolylineLength(startPts), true);

        const stepped = advanceRoadTracePath(
          startPts,
          worldPt,
          layout,
          drawingConfig.maxInkLength
        );
        activePointsRef.current = stepped.points;
        if (draftEl && stepped.points.length >= 2) {
          draftEl.setAttribute(
            'd',
            buildSmoothSvgPath(encodeRoadTracePoints(stepped.points, layout.bounds))
          );
        }
        const tipPt = stepped.points[stepped.points.length - 1];
        if (tipHandleRef.current && tipPt) {
          tipHandleRef.current.setAttribute('transform', `translate(${tipPt.x}, ${tipPt.z})`);
        }
        if (stepped.hitLimit && !limitNotifiedRef.current) {
          limitNotifiedRef.current = true;
          drawingConfig.onInkLimitReached?.('INK');
        }
        return;
      }

      // FREEHAND_CAPPED mode
      if (drawingConfig.strokes.length >= drawingConfig.maxStrokes) {
        activeModeRef.current = 'TAP_ONLY';
        blockedReasonRef.current = 'STROKES';
        activePointsRef.current = [];
        if (draftEl) draftEl.setAttribute('d', '');
        return;
      }
      if (drawingConfig.usedInkLength >= drawingConfig.maxInkLength - 2) {
        activeModeRef.current = 'TAP_ONLY';
        blockedReasonRef.current = 'INK';
        activePointsRef.current = [];
        if (draftEl) draftEl.setAttribute('d', '');
        return;
      }

      activeModeRef.current = 'FREEHAND';
      activePointsRef.current = [worldPt];
      prepareDraftStyle();
      drawingConfig.onDrawingSample?.(drawingConfig.usedInkLength, true);
    },
    [drawingConfig, clientToWorld, layout, startFlag]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (!drawingConfig?.enabled) return;
      if (activePointerIdRef.current !== e.pointerId) return;
      const origin = pointerOriginRef.current;
      if (origin) {
        const moved = Math.hypot(e.clientX - origin.cx, e.clientY - origin.cy);
        if (moved > origin.maxPx) origin.maxPx = moved;
      }

      const mode = activeModeRef.current;
      if (mode !== 'ROAD_TRACE' && mode !== 'FREEHAND') return;

      const worldPt = clientToWorld(e.clientX, e.clientY);
      if (!worldPt) return;

      if (mode === 'ROAD_TRACE') {
        const res = advanceRoadTracePath(
          activePointsRef.current,
          worldPt,
          layout,
          drawingConfig.maxInkLength
        );
        activePointsRef.current = res.points;
        drawingConfig.onDrawingSample?.(computePolylineLength(res.points), false);
        if (draftPathRef.current) {
          draftPathRef.current.setAttribute(
            'd',
            res.points.length >= 2
              ? buildSmoothSvgPath(encodeRoadTracePoints(res.points, layout.bounds))
              : ''
          );
        }
        const tipPt = res.points[res.points.length - 1];
        if (tipHandleRef.current && tipPt) {
          tipHandleRef.current.setAttribute('transform', `translate(${tipPt.x}, ${tipPt.z})`);
        }
        if (res.hitLimit && !limitNotifiedRef.current) {
          limitNotifiedRef.current = true;
          drawingConfig.onInkLimitReached?.('INK');
        }
        return;
      }

      // FREEHAND mode with ink budget cap
      const pts = activePointsRef.current;
      const last = pts[pts.length - 1];
      if (!last) return;
      const stepDist = Math.hypot(worldPt.x - last.x, worldPt.z - last.z);
      if (stepDist >= 1.1) {
        const rem =
          drawingConfig.maxInkLength - drawingConfig.usedInkLength - activeStrokeLenRef.current;
        if (rem <= 0.5) {
          if (!limitNotifiedRef.current) {
            limitNotifiedRef.current = true;
            drawingConfig.onInkLimitReached?.('INK');
          }
          return;
        }
        let nextPt = worldPt;
        if (stepDist > rem) {
          const ratio = rem / stepDist;
          nextPt = {
            x: last.x + (worldPt.x - last.x) * ratio,
            z: last.z + (worldPt.z - last.z) * ratio,
          };
          activeStrokeLenRef.current += rem;
          if (!limitNotifiedRef.current) {
            limitNotifiedRef.current = true;
            drawingConfig.onInkLimitReached?.('INK');
          }
        } else {
          activeStrokeLenRef.current += stepDist;
        }
        pts.push(nextPt);
        drawingConfig.onDrawingSample?.(
          drawingConfig.usedInkLength + activeStrokeLenRef.current,
          false
        );
        const flat: number[] = [];
        for (const p of pts) flat.push(p.x, p.z);
        if (draftPathRef.current && flat.length >= 4) {
          draftPathRef.current.setAttribute('d', buildSmoothSvgPath(flat));
        }
      }
    },
    [drawingConfig, clientToWorld, layout]
  );

  const finalizePointer = useCallback(
    (e: React.PointerEvent<SVGSVGElement>, cancelled: boolean) => {
      if (activePointerIdRef.current !== e.pointerId) return;
      activePointerIdRef.current = null;
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }

      const origin = pointerOriginRef.current;
      pointerOriginRef.current = null;
      const rawPts = activePointsRef.current;
      activePointsRef.current = [];
      const mode = activeModeRef.current;
      activeModeRef.current = 'NONE';
      const blockedReason = blockedReasonRef.current;
      blockedReasonRef.current = null;
      const finalFreehandLen = activeStrokeLenRef.current;
      activeStrokeLenRef.current = 0;

      draftPathRef.current?.setAttribute('d', '');
      if (overlaysGroupRef.current) overlaysGroupRef.current.setAttribute('opacity', '1');

      if (cancelled || !drawingConfig?.enabled) return;

      const tapLimitPx = origin?.startedInsideBuildingId ? 18 : 10;
      const isTap = (origin?.maxPx ?? 0) <= tapLimitPx;
      if (isTap || drawingConfig.toolMode === 'PICK') {
        const tapWorld = clientToWorld(e.clientX, e.clientY);
        let hit = tapWorld ? hitTestGridBuilding(tapWorld.x, tapWorld.z, layout.buildings) : null;
        if (!hit && origin?.startedInsideBuildingId) {
          hit = layout.buildings.find((b) => b.id === origin.startedInsideBuildingId) ?? null;
        }
        if (hit) {
          drawingConfig.onBuildingTap?.(hit);
          return;
        }
        if (drawingConfig.toolMode === 'PICK') return;
      }

      if (mode === 'TAP_ONLY') {
        if (!isTap && blockedReason) {
          drawingConfig.onInkLimitReached?.(blockedReason);
        }
        return;
      }

      if (mode === 'ROAD_TRACE') {
        const pathLen = computePolylineLength(rawPts);
        if (rawPts.length >= 2 && pathLen >= 1.5) {
          drawingConfig.onDrawingSample?.(pathLen, true);
          const encoded = encodeRoadTracePoints(rawPts, layout.bounds);
          if (encoded.length >= 4) {
            const stroke: TownSketchStroke = {
              color: drawingConfig.penColor,
              width: drawingConfig.penWidth,
              points: encoded,
            };
            if (drawingConfig.onReplaceStrokes) {
              drawingConfig.onReplaceStrokes([stroke]);
            } else {
              drawingConfig.onStrokeComplete(stroke);
            }
          }

          // Auto-pick when a student finishes tracing onto a non-start building card
          if (pathLen >= layout.streetW * 1.6) {
            const liftWorld = clientToWorld(e.clientX, e.clientY);
            const lastRoadPt = rawPts[rawPts.length - 1];
            if (liftWorld && lastRoadPt) {
              const autoHit = layout.buildings.find((b) => {
                if (b.id === startBuildingId) return false;
                const insetX = b.w * 0.12;
                const insetZ = b.h * 0.12;
                const insideInset =
                  liftWorld.x >= b.x + insetX &&
                  liftWorld.x <= b.x + b.w - insetX &&
                  liftWorld.z >= b.z + insetZ &&
                  liftWorld.z <= b.z + b.h - insetZ;
                if (!insideInset) return false;
                return (
                  Math.hypot(lastRoadPt.x - b.cx, lastRoadPt.z - b.cz) <=
                  Math.max(b.w, b.h) * 1.45
                );
              });
              if (autoHit) {
                (drawingConfig.onAutoPickBuilding ?? drawingConfig.onBuildingTap)?.(autoHit);
              }
            }
          }
        } else {
          // User rewound all the way back to the start flag — clear route cleanly
          drawingConfig.onDrawingSample?.(0, true);
          drawingConfig.onReplaceStrokes?.([]);
        }
        return;
      }

      if (mode === 'FREEHAND' && rawPts.length >= 2) {
        drawingConfig.onDrawingSample?.(drawingConfig.usedInkLength + finalFreehandLen, true);
        const encoded = encodeStrokePoints(rawPts, 120, layout.bounds);
        if (encoded.length >= 4) {
          drawingConfig.onStrokeComplete({
            color: drawingConfig.penColor,
            width: drawingConfig.penWidth,
            points: encoded,
          });
        }
      }
    },
    [drawingConfig, clientToWorld, layout.buildings, layout.bounds, layout.streetW, startBuildingId]
  );

  // 60 FPS DOM-driven synchronized SVG replay animator (zero React re-renders per frame)
  const replayActive = Boolean(replayConfig?.active);
  const replayPlaying = Boolean(replayConfig?.playing);
  const replayProgress = replayConfig?.progress ?? 1;
  const replaySpanMs = replayConfig?.spanMs ?? 5000;
  const replayDurationMs = replayConfig?.durationMs ?? REPLAY_TARGET_DURATION_MS;
  const replayPlayToken = replayConfig?.playToken ?? 0;

  useEffect(() => {
    const groupEl = overlaysGroupRef.current;
    if (!groupEl) return;

    const overlays = replayOverlaysRef.current ?? [];
    if (!replayActive || overlays.length === 0) {
      // Restore static full-route visibility and original endpoint badge transforms
      const paths = groupEl.querySelectorAll<SVGPathElement>('path[data-stroke-role]');
      paths.forEach((p) => {
        p.style.strokeDasharray = '';
        p.style.strokeDashoffset = '';
        p.style.opacity = '';
      });
      const badges = groupEl.querySelectorAll<SVGGElement>('g[data-badge-for]');
      badges.forEach((b) => {
        const orig = b.getAttribute('data-static-transform');
        if (orig) b.setAttribute('transform', orig);
        b.style.opacity = '';
      });
      return;
    }

    interface CachedStroke {
      main: SVGPathElement;
      halo: SVGPathElement | null;
      len: number;
    }
    interface CachedOverlay {
      strokes: CachedStroke[];
      totalSvgLen: number;
      badge: SVGGElement | null;
      drawTimeline?: number[];
      fallbackStartMs: number;
      fallbackEndMs: number;
    }

    const overlayById = new Map(overlays.map((o) => [o.id, o]));
    const cached: CachedOverlay[] = [];
    const ovGroups = groupEl.querySelectorAll<SVGGElement>('g[data-overlay-id]');
    ovGroups.forEach((ovEl) => {
      const id = ovEl.getAttribute('data-overlay-id');
      if (!id) return;
      const meta = overlayById.get(id);
      if (!meta) return;

      const mainPaths = ovEl.querySelectorAll<SVGPathElement>('path[data-stroke-role="main"]');
      const strokes: CachedStroke[] = [];
      let totalSvgLen = 0;
      mainPaths.forEach((main) => {
        const sIdx = main.getAttribute('data-stroke-idx');
        const halo =
          sIdx != null
            ? ovEl.querySelector<SVGPathElement>(
                `path[data-stroke-role="halo"][data-stroke-idx="${sIdx}"]`
              )
            : null;
        let len = 0;
        try {
          len = main.getTotalLength();
        } catch {
          len = 0;
        }
        if (len > 0) {
          const dash = `${len} ${len + 2}`;
          main.style.strokeDasharray = dash;
          if (halo) halo.style.strokeDasharray = dash;
          strokes.push({ main, halo, len });
          totalSvgLen += len;
        }
      });

      const badge = ovEl.querySelector<SVGGElement>('g[data-badge-for]');
      cached.push({
        strokes,
        totalSvgLen,
        badge,
        drawTimeline: meta.drawTimeline,
        fallbackStartMs: meta.fallbackStartMs ?? 0,
        fallbackEndMs: meta.fallbackEndMs ?? replaySpanMs,
      });
    });

    const applyAt = (normProgress: number) => {
      const p = Math.max(0, Math.min(1, normProgress));
      const tMs = p * replaySpanMs;
      for (const ov of cached) {
        if (ov.totalSvgLen <= 0) continue;
        const visibleTotal = sampleTimelineLength(
          ov.drawTimeline,
          tMs,
          ov.totalSvgLen,
          ov.fallbackStartMs,
          ov.fallbackEndMs
        );
        let acc = 0;
        let tipPt: DOMPoint | null = null;

        for (const st of ov.strokes) {
          const vis = Math.max(0, Math.min(st.len, visibleTotal - acc));
          acc += st.len;
          const offset = `${st.len - vis}`;
          const visible = vis > 0.15;
          st.main.style.strokeDashoffset = offset;
          st.main.style.opacity = visible ? '' : '0';
          if (st.halo) {
            st.halo.style.strokeDashoffset = offset;
            st.halo.style.opacity = visible ? '' : '0';
          }
          if (visible) {
            try {
              tipPt = st.main.getPointAtLength(vis);
            } catch {
              // Ignore SVG geometry errors on degenerate paths
            }
          }
        }

        if (ov.badge) {
          if (tipPt && visibleTotal > 0.5) {
            ov.badge.setAttribute('transform', `translate(${tipPt.x}, ${tipPt.y})`);
            ov.badge.style.opacity = '1';
          } else {
            ov.badge.style.opacity = '0';
          }
        }
      }
    };

    if (!replayPlaying) {
      applyAt(replayProgress);
      return;
    }

    const startProgress = replayProgress >= 0.995 ? 0 : Math.max(0, replayProgress);
    const remainingDuration = Math.max(120, (1 - startProgress) * replayDurationMs);
    const startedAt = performance.now();
    let lastSyncAt = startedAt;
    let rafId = 0;
    let done = false;

    applyAt(startProgress);

    const tick = (now: number) => {
      if (done) return;
      const frac = Math.min(1, (now - startedAt) / remainingDuration);
      const p = startProgress + (1 - startProgress) * frac;
      applyAt(p);

      if (now - lastSyncAt >= 90 || frac >= 1) {
        lastSyncAt = now;
        replayProgressCbRef.current?.(p);
      }

      if (frac < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        done = true;
        replayCompleteCbRef.current?.();
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      done = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [
    replayActive,
    replayPlaying,
    replayPlaying ? 0 : replayProgress,
    replaySpanMs,
    replayDurationMs,
    replayPlayToken,
    sketchOverlays,
  ]);

  // Outer perimeter decorative trees/spots for ILLUSTRATED_MAP theme (strictly outside streets!)
  const perimeterScenery = useMemo(() => {
    if (!isIllustrated) return { trees: [] as Array<{ x: number; y: number; sakura: boolean; r: number }> };
    const xL = layout.roadXs[0] - layout.streetW / 2 - 4.5;
    const xR = layout.roadXs[layout.roadXs.length - 1] + layout.streetW / 2 + 4.5;
    const yT = layout.roadZs[0] - layout.streetW / 2 - 4.2;
    const yB = layout.roadZs[layout.roadZs.length - 1] + layout.streetW / 2 + 4.2;
    const trees = [
      { x: Math.max(4, xL), y: Math.max(5, yT), sakura: true, r: 3.1 },
      { x: Math.max(4, xL), y: layout.height * 0.36, sakura: false, r: 2.8 },
      { x: Math.max(4, xL), y: layout.height * 0.68, sakura: true, r: 3.0 },
      { x: Math.max(4, xL), y: Math.min(layout.height - 5, yB), sakura: false, r: 3.2 },
      { x: Math.min(layout.width - 4, xR), y: layout.height * 0.34, sakura: true, r: 2.9 },
      { x: Math.min(layout.width - 4, xR), y: layout.height * 0.65, sakura: false, r: 2.8 },
    ];
    return { trees };
  }, [isIllustrated, layout]);

  const minStreetX = layout.roadXs[0] - layout.streetW / 2;
  const maxStreetX = layout.roadXs[layout.roadXs.length - 1] + layout.streetW / 2;
  const minStreetZ = layout.roadZs[0] - layout.streetW / 2;
  const maxStreetZ = layout.roadZs[layout.roadZs.length - 1] + layout.streetW / 2;

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      preserveAspectRatio="xMidYMid meet"
      className={`w-full h-full select-none ${
        drawingConfig?.enabled
          ? drawingConfig.toolMode === 'DRAW'
            ? 'cursor-crosshair touch-none'
            : 'cursor-pointer touch-none'
          : ''
      } ${className}`}
      style={{ touchAction: drawingConfig?.enabled ? 'none' : 'auto' }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finalizePointer(e, false)}
      onPointerCancel={(e) => finalizePointer(e, true)}
    >
      <defs>
        <filter id={`cardShadow-${uid}`} x="-8%" y="-8%" width="116%" height="122%">
          <feDropShadow dx="0" dy="0.9" stdDeviation="1.1" floodColor="#0f172a" floodOpacity="0.14" />
        </filter>
        <filter id={`blockShadow-${uid}`} x="-5%" y="-5%" width="110%" height="114%">
          <feDropShadow dx="0" dy="1.2" stdDeviation="1.6" floodColor="#0f172a" floodOpacity="0.1" />
        </filter>
        <filter id={`flagGlow-${uid}`} x="-35%" y="-35%" width="170%" height="170%">
          <feDropShadow dx="0" dy="1.0" stdDeviation="1.4" floodColor="#047857" floodOpacity="0.45" />
        </filter>
        <pattern
          id={`dotGrid-${uid}`}
          width="8"
          height="8"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="4" cy="4" r="0.38" fill="#94a3b8" opacity="0.28" />
        </pattern>
        <marker
          id={`arrowGold-${uid}`}
          viewBox="0 0 10 10"
          refX="9.2"
          refY="5"
          markerWidth="4.2"
          markerHeight="4.2"
          orient="auto-start-reverse"
        >
          <path d="M 0 1.2 L 9.2 5 L 0 8.8 z" fill="#f59e0b" />
        </marker>
      </defs>

      {/* LAYER 1: BASE CANVAS & OUTER THEME DECORATIONS */}
      <rect
        x={0}
        y={0}
        width={layout.width}
        height={layout.height}
        className={
          isIllustrated
            ? 'fill-[#d4efd4] dark:fill-[#0c1d18]'
            : 'fill-[#eef5ef] dark:fill-[#0f172a]'
        }
      />

      {!isIllustrated ? (
        <>
          <rect
            x={0}
            y={0}
            width={layout.width}
            height={layout.height}
            fill={`url(#dotGrid-${uid})`}
          />
          <rect
            x={2.5}
            y={2.5}
            width={layout.width - 5}
            height={layout.height - 5}
            rx="5"
            fill="none"
            className="stroke-[#cbd5e1] dark:stroke-slate-800"
            strokeWidth="0.9"
            strokeDasharray="3 2"
          />
        </>
      ) : (
        <g>
          {/* Soft Meadow Hills in Outer Margins */}
          <ellipse
            cx={layout.width * 0.25}
            cy={layout.height * 0.04}
            rx={layout.width * 0.35}
            ry={8}
            className="fill-[#bee6bf] dark:fill-[#112921]"
          />
          <ellipse
            cx={layout.width * 0.72}
            cy={layout.height * 0.97}
            rx={layout.width * 0.34}
            ry={9}
            className="fill-[#bee6bf] dark:fill-[#112921]"
          />

          {/* Sparkling Perimeter River along Bottom-Right Edge */}
          <path
            d={`M ${layout.width * 0.36} ${layout.height}
                Q ${layout.width * 0.62} ${layout.height - 6.5},
                  ${layout.width - 6} ${layout.height - 6.5}
                Q ${layout.width - 2.5} ${layout.height - 6.5},
                  ${layout.width - 2.5} ${layout.height * 0.48}
                L ${layout.width + 2} ${layout.height * 0.48}
                L ${layout.width + 2} ${layout.height + 2} Z`}
            className="fill-[#7dd3fc] dark:fill-[#0c4a6e]"
            opacity="0.72"
          />
          <path
            d={`M ${layout.width * 0.44} ${layout.height - 2.2}
                Q ${layout.width * 0.68} ${layout.height - 4.4},
                  ${layout.width - 4.5} ${layout.height - 4.6}`}
            fill="none"
            stroke="#e0f2fe"
            strokeWidth="0.7"
            strokeDasharray="4 3"
            opacity="0.8"
          />

          {/* Decorative Perimeter Railway Track along Top Border */}
          <g opacity="0.85">
            <line
              x1={6}
              y1={4.4}
              x2={layout.width - 18}
              y2={4.4}
              className="stroke-[#78716c] dark:stroke-slate-600"
              strokeWidth="2.6"
              strokeDasharray="1.1 2.2"
            />
            <line
              x1={6}
              y1={3.6}
              x2={layout.width - 18}
              y2={3.6}
              className="stroke-[#57534e] dark:stroke-slate-500"
              strokeWidth="0.55"
            />
            <line
              x1={6}
              y1={5.2}
              x2={layout.width - 18}
              y2={5.2}
              className="stroke-[#57534e] dark:stroke-slate-500"
              strokeWidth="0.55"
            />
            {/* Tiny stylized 2-car commuter train */}
            <rect
              x={layout.width * 0.56}
              y={2.5}
              width={11}
              height={3.8}
              rx="1.2"
              fill="#10b981"
              stroke="#ffffff"
              strokeWidth="0.45"
            />
            <rect
              x={layout.width * 0.56 + 12}
              y={2.5}
              width={11}
              height={3.8}
              rx="1.2"
              fill="#34d399"
              stroke="#ffffff"
              strokeWidth="0.45"
            />
          </g>

          {/* Outer Corner Trees (Sakura & Park Pines) */}
          {perimeterScenery.trees.map((t, idx) => (
            <g key={idx}>
              <circle
                cx={t.x + 0.5}
                cy={t.y + 0.6}
                r={t.r}
                fill="#0f172a"
                opacity="0.12"
              />
              <circle
                cx={t.x}
                cy={t.y}
                r={t.r}
                fill={t.sakura ? '#f9a8d4' : '#34d399'}
                stroke={t.sakura ? '#f472b6' : '#059669'}
                strokeWidth="0.55"
              />
              <circle
                cx={t.x - t.r * 0.25}
                cy={t.y - t.r * 0.25}
                r={t.r * 0.42}
                fill={t.sakura ? '#fce7f3' : '#a7f3d0'}
                opacity="0.7"
              />
            </g>
          ))}
        </g>
      )}

      {/* LAYER 2: SIDEWALK APRONS & ROAD GRID */}
      <g>
        {/* Sidewalk Underlay Rim */}
        {layout.roadZs.map((rz, idx) => (
          <rect
            key={`sw-h-${idx}`}
            x={minStreetX - 1.6}
            y={rz - layout.streetW / 2 - 1.6}
            width={maxStreetX - minStreetX + 3.2}
            height={layout.streetW + 3.2}
            rx="2.6"
            className={
              isIllustrated
                ? 'fill-[#fef9ec] dark:fill-slate-800'
                : 'fill-white dark:fill-slate-800'
            }
          />
        ))}
        {layout.roadXs.map((rx, idx) => (
          <rect
            key={`sw-v-${idx}`}
            x={rx - layout.streetW / 2 - 1.6}
            y={minStreetZ - 1.6}
            width={layout.streetW + 3.2}
            height={maxStreetZ - minStreetZ + 3.2}
            rx="2.6"
            className={
              isIllustrated
                ? 'fill-[#fef9ec] dark:fill-slate-800'
                : 'fill-white dark:fill-slate-800'
            }
          />
        ))}

        {/* Asphalt Streets */}
        {layout.roadZs.map((rz, idx) => (
          <rect
            key={`rd-h-${idx}`}
            x={minStreetX}
            y={rz - layout.streetW / 2}
            width={maxStreetX - minStreetX}
            height={layout.streetW}
            rx="2"
            className={
              isIllustrated
                ? 'fill-[#cfd4dc] dark:fill-slate-700'
                : 'fill-[#cbd5e1] dark:fill-slate-700'
            }
          />
        ))}
        {layout.roadXs.map((rx, idx) => (
          <rect
            key={`rd-v-${idx}`}
            x={rx - layout.streetW / 2}
            y={minStreetZ}
            width={layout.streetW}
            height={maxStreetZ - minStreetZ}
            rx="2"
            className={
              isIllustrated
                ? 'fill-[#cfd4dc] dark:fill-slate-700'
                : 'fill-[#cbd5e1] dark:fill-slate-700'
            }
          />
        ))}

        {/* Dashed Lane Centerlines between intersections */}
        {layout.roadZs.map((rz, j) =>
          layout.roadXs.slice(0, -1).map((rx, i) => (
            <line
              key={`cl-h-${j}-${i}`}
              x1={rx + layout.streetW * 0.65}
              y1={rz}
              x2={layout.roadXs[i + 1] - layout.streetW * 0.65}
              y2={rz}
              stroke="#ffffff"
              strokeWidth="0.65"
              strokeDasharray="2.8 2.4"
              opacity="0.72"
            />
          ))
        )}
        {layout.roadXs.map((rx, i) =>
          layout.roadZs.slice(0, -1).map((rz, j) => (
            <line
              key={`cl-v-${i}-${j}`}
              x1={rx}
              y1={rz + layout.streetW * 0.65}
              x2={rx}
              y2={layout.roadZs[j + 1] - layout.streetW * 0.65}
              stroke="#ffffff"
              strokeWidth="0.65"
              strokeDasharray="2.8 2.4"
              opacity="0.72"
            />
          ))
        )}

        {/* Crisp Zebra Crosswalks on Approaches to Intersections */}
        {layout.roadXs.map((ix, i) =>
          layout.roadZs.map((iz, j) => {
            const halfW = layout.streetW / 2;
            const stripeOffset = halfW + Math.max(0.7, layout.streetW * 0.085);
            const zebraLen = Math.max(1.8, layout.streetW * 0.2);
            const stripeSpread = layout.streetW * 0.27;
            const stripes = [-stripeSpread, -stripeSpread / 3, stripeSpread / 3, stripeSpread];
            const zebraStrokeW = Math.max(0.7, layout.streetW * 0.08);
            return (
              <g key={`xw-${i}-${j}`} opacity="0.82">
                {i < layout.roadXs.length - 1 &&
                  stripes.map((off, k) => (
                    <line
                      key={`xe-${k}`}
                      x1={ix + stripeOffset}
                      y1={iz + off}
                      x2={ix + stripeOffset + zebraLen}
                      y2={iz + off}
                      stroke="#ffffff"
                      strokeWidth={zebraStrokeW}
                      strokeLinecap="round"
                    />
                  ))}
                {i > 0 &&
                  stripes.map((off, k) => (
                    <line
                      key={`xw-${k}`}
                      x1={ix - stripeOffset}
                      y1={iz + off}
                      x2={ix - stripeOffset - zebraLen}
                      y2={iz + off}
                      stroke="#ffffff"
                      strokeWidth={zebraStrokeW}
                      strokeLinecap="round"
                    />
                  ))}
                {j < layout.roadZs.length - 1 &&
                  stripes.map((off, k) => (
                    <line
                      key={`xs-${k}`}
                      x1={ix + off}
                      y1={iz + stripeOffset}
                      x2={ix + off}
                      y2={iz + stripeOffset + zebraLen}
                      stroke="#ffffff"
                      strokeWidth={zebraStrokeW}
                      strokeLinecap="round"
                    />
                  ))}
                {j > 0 &&
                  stripes.map((off, k) => (
                    <line
                      key={`xn-${k}`}
                      x1={ix + off}
                      y1={iz - stripeOffset}
                      x2={ix + off}
                      y2={iz - stripeOffset - zebraLen}
                      stroke="#ffffff"
                      strokeWidth={zebraStrokeW}
                      strokeLinecap="round"
                    />
                  ))}
              </g>
            );
          })
        )}
      </g>

      {/* LAYER 3: BLOCK ISLANDS */}
      <g>
        {layout.blocks.map((blk) => (
          <rect
            key={`blk-${blk.bx}-${blk.bz}`}
            x={blk.x}
            y={blk.z}
            width={blk.w}
            height={blk.h}
            rx="4.2"
            filter={`url(#blockShadow-${uid})`}
            className={
              isIllustrated
                ? 'fill-[#e0f2d7] stroke-[#a7d7a3] dark:fill-[#162922] dark:stroke-[#2b4d3f]'
                : 'fill-[#f8fafc] stroke-[#cbd5e1] dark:fill-slate-800/95 dark:stroke-slate-700'
            }
            strokeWidth="0.9"
          />
        ))}
      </g>

      {/* LAYER 4: NAMED BUILDING CARDS (ZERO TRUNCATION & ZERO OVERLAP) */}
      <g>
        {layout.buildings.map((b) => {
          const spriteUrl = getBuildingSpriteUrl(b.id);
          const accent = CATEGORY_ACCENT[b.category];
          const isStart = startBuildingId === b.id;
          const isSelected = selectedBuildingId === b.id;
          const isTarget = revealedTargetId === b.id;
          const isFilterHighlight = highlightBuildingId === b.id;
          const badge = buildingBadges?.[b.id];
          const isEliminated = Boolean(eliminatedBuildingIds?.has(b.id));
          const choiceBadge = choiceBadges?.[b.id];
          const showChoiceHighlight = Boolean(
            choiceBadge && !isTarget && !isStart && !isEliminated
          );

          const borderColor = isTarget
            ? '#f59e0b'
            : isSelected
            ? '#06b6d4'
            : isStart
            ? '#10b981'
            : showChoiceHighlight && choiceBadge
            ? choiceBadge.color
            : isFilterHighlight
            ? '#2563eb'
            : accent.strokeLight;
          const borderWidth =
            isTarget || isSelected || isStart || showChoiceHighlight || isFilterHighlight
              ? 1.85
              : 0.85;

          const maxChars = isHorizontalCard ? 11 : b.w >= 39 ? 14 : 12;
          const lines = wrapBuildingName(b.nameEn, maxChars);

          // Curb entrance tick position
          const doorTick =
            b.accessSide === 'N'
              ? { x: b.cx - 2.4, y: b.z - 0.8, w: 4.8, h: 1.3 }
              : b.accessSide === 'S'
              ? { x: b.cx - 2.4, y: b.z + b.h - 0.5, w: 4.8, h: 1.3 }
              : b.accessSide === 'W'
              ? { x: b.x - 0.8, y: b.cz - 2.4, w: 1.3, h: 4.8 }
              : { x: b.x + b.w - 0.5, y: b.cz - 2.4, w: 1.3, h: 4.8 };

          // Vertical vs Horizontal label layout metrics
          const vFooterH = showJapanese ? 10.6 : 8.4;
          const vImgH = b.h - vFooterH - 1.2;
          const hImgW = b.w * 0.35;

          const fontSizeEn = isHorizontalCard
            ? lines.length > 1
              ? 3.35
              : 3.7
            : lines.length > 1
            ? b.w >= 39
              ? 3.55
              : 3.3
            : b.w >= 39
            ? 4.0
            : 3.65;
          const lineStep = fontSizeEn * 1.08;

          return (
            <g
              key={b.id}
              opacity={isEliminated && !isTarget ? 0.34 : 1}
              onClick={
                onBuildingClick && !drawingConfig?.enabled
                  ? (e) => {
                      e.stopPropagation();
                      onBuildingClick(b);
                    }
                  : undefined
              }
              className={onBuildingClick && !drawingConfig?.enabled ? 'cursor-pointer' : undefined}
            >
              {/* Soft Card Base */}
              <rect
                x={b.x}
                y={b.z}
                width={b.w}
                height={b.h}
                rx="3.0"
                filter={`url(#cardShadow-${uid})`}
                className="fill-white dark:fill-slate-900"
              />

              {/* Subtle Pastel Category Header/Side Tint */}
              {!showBuildingNames ? (
                <rect
                  x={b.x + 0.6}
                  y={b.z + 0.6}
                  width={b.w - 1.2}
                  height={b.h - 1.2}
                  rx="2.4"
                  fill={accent.washLight}
                  className="dark:fill-slate-800/80"
                />
              ) : !isHorizontalCard ? (
                <>
                  <rect
                    x={b.x + 0.6}
                    y={b.z + 0.6}
                    width={b.w - 1.2}
                    height={vImgH + 0.8}
                    rx="2.4"
                    fill={accent.washLight}
                    className="dark:fill-slate-800/80"
                  />
                  {/* Bottom Footer Label Strip */}
                  <rect
                    x={b.x + 0.6}
                    y={b.z + b.h - vFooterH}
                    width={b.w - 1.2}
                    height={vFooterH - 0.6}
                    rx="2.0"
                    className="fill-white dark:fill-slate-900"
                  />
                  <line
                    x1={b.x + 1.5}
                    y1={b.z + b.h - vFooterH}
                    x2={b.x + b.w - 1.5}
                    y2={b.z + b.h - vFooterH}
                    className="stroke-slate-200 dark:stroke-slate-700"
                    strokeWidth="0.45"
                  />
                </>
              ) : (
                <>
                  <rect
                    x={b.x + 0.6}
                    y={b.z + 0.6}
                    width={hImgW}
                    height={b.h - 1.2}
                    rx="2.4"
                    fill={accent.washLight}
                    className="dark:fill-slate-800/80"
                  />
                  <line
                    x1={b.x + hImgW + 0.6}
                    y1={b.z + 2}
                    x2={b.x + hImgW + 0.6}
                    y2={b.z + b.h - 2}
                    className="stroke-slate-200 dark:stroke-slate-700"
                    strokeWidth="0.45"
                  />
                </>
              )}

              {/* Selection / Start / Target / Choice Outer Frame */}
              {(isTarget || isSelected || isStart || showChoiceHighlight || isFilterHighlight) && (
                <rect
                  x={b.x - 1.0}
                  y={b.z - 1.0}
                  width={b.w + 2.0}
                  height={b.h + 2.0}
                  rx="3.8"
                  fill={
                    isTarget
                      ? '#fef3c7'
                      : isSelected
                      ? '#cffafe'
                      : isStart
                      ? '#d1fae5'
                      : showChoiceHighlight && choiceBadge
                      ? choiceBadge.color
                      : '#dbeafe'
                  }
                  fillOpacity={
                    isTarget ? 0.38 : showChoiceHighlight ? 0.14 : 0.25
                  }
                  stroke={borderColor}
                  strokeWidth={borderWidth}
                />
              )}

              {/* Crisp Card Outline */}
              <rect
                x={b.x}
                y={b.z}
                width={b.w}
                height={b.h}
                rx="3.0"
                fill="none"
                stroke={borderColor}
                strokeWidth={borderWidth}
              />

              {/* Subtle Front Door Threshold Marker facing Street */}
              <rect
                x={doorTick.x}
                y={doorTick.y}
                width={doorTick.w}
                height={doorTick.h}
                rx="0.5"
                fill={isStart ? '#10b981' : accent.stripe}
                opacity="0.85"
              />

              {/* Isometric Building Artwork */}
              {spriteUrl ? (
                <image
                  href={spriteUrl}
                  x={!showBuildingNames ? b.x + 1.4 : isHorizontalCard ? b.x + 1.4 : b.x + 2.2}
                  y={!showBuildingNames ? b.z + 1.0 : isHorizontalCard ? b.z + 1.4 : b.z + 1.0}
                  width={!showBuildingNames ? b.w - 2.8 : isHorizontalCard ? hImgW - 1.6 : b.w - 4.4}
                  height={!showBuildingNames ? b.h - 2.0 : isHorizontalCard ? b.h - 2.8 : vImgH}
                  preserveAspectRatio="xMidYMid meet"
                />
              ) : (
                <circle
                  cx={!showBuildingNames ? b.cx : isHorizontalCard ? b.x + hImgW / 2 : b.cx}
                  cy={!showBuildingNames ? b.cz : isHorizontalCard ? b.cz : b.z + vImgH / 2 + 1}
                  r="4.5"
                  fill={accent.stripe}
                  opacity="0.25"
                />
              )}

              {/* Full Unabbreviated English & Japanese Label */}
              {showBuildingNames &&
                (!isHorizontalCard ? (
                  <g style={{ fontFamily: MEXT_FONT }}>
                    {(() => {
                      const footerTop = b.z + b.h - vFooterH;
                      const textBlockStart =
                        lines.length === 1
                          ? footerTop + (showJapanese ? 3.9 : 4.9)
                          : footerTop + (showJapanese ? 2.75 : 3.4);
                      return (
                        <>
                          <text
                            x={b.cx}
                            y={textBlockStart}
                            textAnchor="middle"
                            fontSize={fontSizeEn}
                            fontWeight="900"
                            className="fill-slate-900 dark:fill-slate-100"
                          >
                            {lines.map((line, li) => (
                              <tspan key={li} x={b.cx} dy={li === 0 ? 0 : lineStep}>
                                {line}
                              </tspan>
                            ))}
                          </text>
                          {showJapanese && (
                            <text
                              x={b.cx}
                              y={b.z + b.h - 1.5}
                              textAnchor="middle"
                              fontSize="2.75"
                              fontWeight="800"
                              className="fill-slate-600 dark:fill-slate-400"
                            >
                              {b.nameJa}
                            </text>
                          )}
                        </>
                      );
                    })()}
                  </g>
                ) : (
                  <g style={{ fontFamily: MEXT_FONT }}>
                    {(() => {
                      const textCx = b.x + hImgW + (b.w - hImgW) / 2 - 0.5;
                      const firstY =
                        b.cz +
                        (lines.length === 1
                          ? showJapanese
                            ? 0.2
                            : 1.5
                          : showJapanese
                          ? -1.6
                          : -0.2);
                      return (
                        <>
                          <text
                            x={textCx}
                            y={firstY}
                            textAnchor="middle"
                            fontSize={fontSizeEn}
                            fontWeight="900"
                            className="fill-slate-900 dark:fill-slate-100"
                          >
                            {lines.map((line, li) => (
                              <tspan key={li} x={textCx} dy={li === 0 ? 0 : lineStep}>
                                {line}
                              </tspan>
                            ))}
                          </text>
                          {showJapanese && (
                            <text
                              x={textCx}
                              y={b.z + b.h - 2.3}
                              textAnchor="middle"
                              fontSize="2.8"
                              fontWeight="800"
                              className="fill-slate-600 dark:fill-slate-400"
                            >
                              {b.nameJa}
                            </text>
                          )}
                        </>
                      );
                    })()}
                  </g>
                ))}

              {/* START Badge (Top-Left Corner of Start Card) */}
              {isStart && (
                <g transform={`translate(${b.x + 1.2}, ${b.z + 1.2})`}>
                  <rect width="12.8" height="4.4" rx="2.2" fill="#059669" />
                  <text
                    x="6.4"
                    y="3.1"
                    textAnchor="middle"
                    fontSize="2.65"
                    fontWeight="900"
                    fill="#ffffff"
                  >
                    START
                  </text>
                </g>
              )}

              {/* TV Quiz 1-4 Finger-Voting Choice Pill (Top-Left, or shifted if Start) */}
              {choiceBadge && !isTarget && (
                <g
                  transform={`translate(${isStart ? b.x + 14.8 : b.x + 1.2}, ${b.z + 1.2})`}
                  pointerEvents="none"
                >
                  <rect
                    width="11.4"
                    height="5.2"
                    rx="2.6"
                    fill={choiceBadge.isEliminated ? '#64748b' : choiceBadge.color}
                    stroke="#ffffff"
                    strokeWidth="0.7"
                  />
                  <text
                    x="5.7"
                    y="3.65"
                    textAnchor="middle"
                    fontSize="3.15"
                    fontWeight="900"
                    fill="#ffffff"
                  >
                    {choiceBadge.shape ? `${choiceBadge.label} ${choiceBadge.shape}` : choiceBadge.label}
                  </text>
                </g>
              )}

              {/* TV Quiz Soft-Eliminated Corner X Badge */}
              {isEliminated && !isTarget && !badge && (
                <g transform={`translate(${b.x + b.w - 3.6}, ${b.z + 3.2})`} pointerEvents="none">
                  <circle r="3.0" fill="#475569" stroke="#ffffff" strokeWidth="0.85" />
                  <text
                    x="0"
                    y="1.25"
                    textAnchor="middle"
                    fontSize="3.6"
                    fontWeight="900"
                    fill="#ffffff"
                  >
                    ×
                  </text>
                </g>
              )}

              {/* Student Goal Tapped Checkmark (Top-Right Corner) */}
              {isSelected && !isTarget && !badge && !isEliminated && (
                <g transform={`translate(${b.x + b.w - 3.6}, ${b.z + 3.2})`}>
                  <circle r="3.2" fill="#0891b2" stroke="#ffffff" strokeWidth="0.9" />
                  <path
                    d="M -1.4 0.1 L -0.3 1.2 L 1.6 -1.1"
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth="0.95"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
              )}

              {/* Official Target Goal Star Badge */}
              {isTarget && !badge && (
                <g transform={`translate(${b.x + b.w - 3.6}, ${b.z + 3.2})`}>
                  <circle r="3.4" fill="#d97706" stroke="#ffffff" strokeWidth="0.9" />
                  <text x="0" y="1.2" textAnchor="middle" fontSize="3.4" fontWeight="900" fill="#ffffff">
                    ★
                  </text>
                </g>
              )}

              {/* Host Reveal Destination Count Pill */}
              {badge && (
                <g transform={`translate(${b.x + b.w - 4.4}, ${b.z + 3.2})`}>
                  <rect
                    x="-4.2"
                    y="-2.8"
                    width="8.4"
                    height="5.6"
                    rx="2.8"
                    fill={
                      badge.isSelectedFilter
                        ? '#2563eb'
                        : badge.isCorrect
                        ? '#059669'
                        : '#0f172a'
                    }
                    stroke="#ffffff"
                    strokeWidth="0.85"
                  />
                  <text
                    x="0"
                    y="1.2"
                    textAnchor="middle"
                    fontSize="3.3"
                    fontWeight="900"
                    fill="#ffffff"
                  >
                    {badge.count}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </g>

      {/* LAYER 5: OFFICIAL REVEALED ANSWER ROUTE */}
      {optimalPoints && (
        <g pointerEvents="none">
          <polyline
            points={optimalPoints}
            fill="none"
            stroke="#d97706"
            strokeWidth="3.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.34"
          />
          <polyline
            points={optimalPoints}
            fill="none"
            stroke="#f59e0b"
            strokeWidth="2.0"
            strokeDasharray="4.5 2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            markerEnd={`url(#arrowGold-${uid})`}
          />
        </g>
      )}
      {walkerPoint && (
        <g pointerEvents="none">
          <circle
            cx={walkerPoint.x}
            cy={walkerPoint.z}
            r="4.2"
            fill="#f59e0b"
            opacity="0.32"
            className="animate-ping"
          />
          <circle
            cx={walkerPoint.x}
            cy={walkerPoint.z}
            r="2.6"
            fill="#f59e0b"
            stroke="#ffffff"
            strokeWidth="1.0"
          />
        </g>
      )}

      {/* LAYER 6: STUDENT OVERLAID SKETCH STROKES + END SEAT BADGES */}
      {sketchOverlays && sketchOverlays.length > 0 && (
        <g ref={overlaysGroupRef} pointerEvents="none">
          {sketchOverlays.map((overlay) => {
            const baseOpacity = overlay.opacity ?? 0.85;
            const effectiveOpacity = overlay.isDimmed
              ? Math.max(0.14, baseOpacity * 0.18)
              : overlay.isSpotlight
              ? 1
              : baseOpacity;
            const widthMul = overlay.isSpotlight
              ? 1.45
              : (overlay.strokeScale ?? 1) * (overlay.isDimmed ? 0.78 : 1);
            const endPt =
              overlay.showEndBadge || replayConfig?.active
                ? getSubmissionEndpoint(overlay.strokes)
                : null;
            const staticBadgeTransform = endPt ? `translate(${endPt.x}, ${endPt.z})` : '';

            return (
              <g key={overlay.id} data-overlay-id={overlay.id} opacity={effectiveOpacity}>
                {overlay.strokes.map((st, sIdx) => {
                  const d = buildSmoothSvgPath(st.points);
                  if (!d) return null;
                  const baseWidth = Math.min(2.2, Math.max(1.2, st.width || 2.0));
                  return (
                    <g key={sIdx}>
                      {overlay.isSpotlight && (
                        <path
                          data-stroke-role="halo"
                          data-stroke-idx={sIdx}
                          d={d}
                          fill="none"
                          stroke="#ffffff"
                          strokeWidth={baseWidth * widthMul + 1.8}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          opacity="0.7"
                        />
                      )}
                      <path
                        data-stroke-role="main"
                        data-stroke-idx={sIdx}
                        d={d}
                        fill="none"
                        stroke={overlay.useStrokeColors ? st.color || overlay.color : overlay.color}
                        strokeWidth={baseWidth * widthMul}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </g>
                  );
                })}
                {endPt && overlay.label && (
                  <g
                    data-badge-for={overlay.id}
                    data-static-transform={staticBadgeTransform}
                    transform={staticBadgeTransform}
                  >
                    <circle
                      r={overlay.isSpotlight ? 3.8 : 2.9}
                      fill={overlay.color}
                      stroke="#ffffff"
                      strokeWidth="0.9"
                    />
                    <text
                      x="0"
                      y={overlay.isSpotlight ? 1.3 : 1.0}
                      textAnchor="middle"
                      fontSize={overlay.isSpotlight ? '3.3' : '2.6'}
                      fontWeight="900"
                      fill="#ffffff"
                    >
                      {overlay.label}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </g>
      )}

      {/* ACTIVE LIVE STUDENT DRAFT STROKE (imperatively updated via draftPathRef) */}
      <path
        ref={draftPathRef}
        d=""
        fill="none"
        stroke={drawingConfig?.penColor ?? '#ef4444'}
        strokeWidth={drawingConfig?.penWidth ?? 2.3}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.94"
        pointerEvents="none"
      />

      {/* LAYER 7: GREEN START FLAG ON STREET WITH L/R CUES */}
      {startFlag && (() => {
        const fx = startFlag.x;
        const fz = startFlag.z;
        const fwdX = Math.sin(startFlag.heading);
        const fwdZ = Math.cos(startFlag.heading);
        // Left shoulder when facing (sin h, cos h) in (+X East, +Z South)
        const leftX = Math.cos(startFlag.heading);
        const leftZ = -Math.sin(startFlag.heading);
        const deg = (-startFlag.heading * 180) / Math.PI;
        const cueDist = 5.8;

        return (
          <g pointerEvents="none">
            {startFlag.showLeftRightCues && (
              <>
                <g transform={`translate(${fx + leftX * cueDist}, ${fz + leftZ * cueDist})`}>
                  <circle r="2.7" fill="#0284c7" stroke="#ffffff" strokeWidth="0.75" />
                  <text x="0" y="0.95" textAnchor="middle" fontSize="2.7" fontWeight="900" fill="#ffffff">
                    L
                  </text>
                </g>
                <g transform={`translate(${fx - leftX * cueDist}, ${fz - leftZ * cueDist})`}>
                  <circle r="2.7" fill="#ea580c" stroke="#ffffff" strokeWidth="0.75" />
                  <text x="0" y="0.95" textAnchor="middle" fontSize="2.7" fontWeight="900" fill="#ffffff">
                    R
                  </text>
                </g>
              </>
            )}

            {/* Pulsing Green Beacon & Forward Arrow */}
            <circle cx={fx} cy={fz} r="5.6" fill="#10b981" opacity="0.22" />
            <g transform={`translate(${fx + fwdX * 4.4}, ${fz + fwdZ * 4.4}) rotate(${deg})`}>
              <path
                d="M -2.2 -1.2 L 0 2.0 L 2.2 -1.2 Z"
                fill="#047857"
                stroke="#ffffff"
                strokeWidth="0.6"
              />
            </g>
            <circle
              cx={fx}
              cy={fz}
              r="3.8"
              fill="#059669"
              stroke="#ffffff"
              strokeWidth="1.05"
              filter={`url(#flagGlow-${uid})`}
            />
            <line x1={fx - 1.1} y1={fz + 1.8} x2={fx - 1.1} y2={fz - 1.9} stroke="#ffffff" strokeWidth="0.8" strokeLinecap="round" />
            <path d={`M ${fx - 0.8} ${fz - 1.8} L ${fx + 1.8} ${fz - 0.9} L ${fx - 0.8} ${fz + 0.1} Z`} fill="#ffffff" />
          </g>
        );
      })()}

      {/* LAYER 7.5: DRAGGABLE TIP HANDLE FOR ROAD-TRACE MODE */}
      {drawingConfig?.enabled &&
        drawingConfig.drawMode === 'ROAD_TRACE' &&
        drawingConfig.toolMode === 'DRAW' &&
        (() => {
          const decodedTip =
            drawingConfig.strokes.length > 0
              ? decodeStrokePoints(drawingConfig.strokes[0]?.points)
              : [];
          const rawAnchor =
            decodedTip.length >= 2
              ? decodedTip[decodedTip.length - 1]
              : startFlag
              ? snapPointToRoadGrid({ x: startFlag.x, z: startFlag.z }, layout)
              : null;
          if (!rawAnchor) return null;
          return (
            <g
              ref={tipHandleRef}
              transform={`translate(${rawAnchor.x}, ${rawAnchor.z})`}
              pointerEvents="none"
            >
              <circle
                r="5.6"
                fill={drawingConfig.penColor}
                opacity="0.22"
                className="animate-pulse"
              />
              <circle
                r="2.9"
                fill={drawingConfig.penColor}
                stroke="#ffffff"
                strokeWidth="1.0"
              />
            </g>
          );
        })()}

      {/* LAYER 8: CLEAN COMPASS BADGE IN TOP-RIGHT OUTER MARGIN */}
      <g transform={`translate(${layout.width - 7.5}, 7.2)`} pointerEvents="none">
        <circle
          r="4.2"
          className="fill-white/95 stroke-slate-300 dark:fill-slate-900/95 dark:stroke-slate-700"
          strokeWidth="0.7"
        />
        <path d="M 0 -2.8 L 1.2 -0.3 L -1.2 -0.3 Z" fill="#e11d48" />
        <text
          x="0"
          y="2.7"
          textAnchor="middle"
          fontSize="2.7"
          fontWeight="900"
          className="fill-slate-700 dark:fill-slate-200"
        >
          N
        </text>
      </g>
    </svg>
  );
};
