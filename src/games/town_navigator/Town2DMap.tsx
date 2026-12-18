import React, { useCallback, useMemo, useRef, useState } from 'react';
import type { PlacedBuilding } from './townGenerator';
import { ROAD_COORDS, type Point2D } from './navigationLogic';
import { getBuildingSpriteUrl } from './buildingSprites';
import type { TownSketchStroke } from './multiplayer/types';
import {
  buildSmoothSvgPath,
  encodeStrokePoints,
  getSubmissionEndpoint,
} from './multiplayer/sketchUtils';

export interface Town2DPlayerMarker {
  playerId: string;
  nickname: string;
  x: number;
  z: number;
  yaw: number;
  color: string;
  attendanceNumber?: number;
  podiumPlace?: 1 | 2 | 3;
  isSelf?: boolean;
  /** Shows subtle L / R shoulder cues relative to the avatar's facing direction */
  showLeftRightCues?: boolean;
}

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
}

export interface Town2DBuildingBadge {
  count: number;
  isCorrect?: boolean;
  isSelectedFilter?: boolean;
}

export interface Town2DDrawingConfig {
  enabled: boolean;
  toolMode: 'DRAW' | 'PICK';
  penColor: string;
  penWidth: number;
  strokes: TownSketchStroke[];
  onStrokeComplete: (stroke: TownSketchStroke) => void;
  onBuildingTap?: (building: PlacedBuilding) => void;
}

interface Town2DMapProps {
  buildings: PlacedBuilding[];
  players: Town2DPlayerMarker[];
  startBuildingId?: string;
  revealedTargetId?: string;
  nearbyBuildingId?: string;
  optimalPath?: Array<{ x: number; z: number }>;
  traveledPath?: Array<{ x: number; z: number }>;
  highlightBuildingId?: string;
  /** Building tapped/selected by the student as their destination answer */
  selectedBuildingId?: string | null;
  /** Green start flag placed immediately in front of the start building */
  startFlag?: Town2DStartFlag | null;
  /** Overlaid student sketches (or student's own strokes during reveal) */
  sketchOverlays?: Town2DSketchOverlay[];
  /** Optional vote count badges on buildings (Host Reveal mode) */
  buildingBadges?: Record<string, Town2DBuildingBadge>;
  /** Enables interactive pointer freehand drawing + building tap selection */
  drawingConfig?: Town2DDrawingConfig;
  /** When true, displays Japanese labels alongside English */
  showJapanese?: boolean;
  /** Zoom in around the primary self/traveler marker */
  zoomFollowSelf?: boolean;
  /** Rotate map so the primary avatar always faces UP (car GPS style) */
  headingUp?: boolean;
  /** Optional click handler on a named building */
  onBuildingClick?: (building: PlacedBuilding) => void;
  className?: string;
}

const WORLD_MIN = -78;
const WORLD_SPAN = 156;

const TIER_COLORS: Record<number, { fill: string; stroke: string; badge: string }> = {
  3: { fill: '#fef3c7', stroke: '#d97706', badge: '#b45309' },
  2: { fill: '#dbeafe', stroke: '#2563eb', badge: '#1d4ed8' },
  1: { fill: '#d1fae5', stroke: '#059669', badge: '#047857' },
  0: { fill: '#e2e8f0', stroke: '#94a3b8', badge: '#475569' },
};

const SHORT_LABELS: Record<string, string> = {
  'Amusement Park': 'Amusement Park',
  'Convenience Store': 'Konbini',
  'Department Store': 'Dept. Store',
  'Junior High School': 'Jr. High',
  'Swimming Pool': 'Pool',
  'Fire Station': 'Fire Sta.',
  'Police Station': 'Police Sta.',
  'Police Box': 'Police Box',
  'Post Office': 'Post Office',
  'Flower Shop': 'Flower Shop',
};

function getCompactLabel(nameEn: string, tier: number): string {
  if (tier >= 2 && nameEn.length <= 15) return nameEn;
  return SHORT_LABELS[nameEn] ?? (nameEn.length > 13 ? `${nameEn.slice(0, 12)}…` : nameEn);
}

function findHitNamedBuilding(x: number, z: number, namedBuildings: PlacedBuilding[]): PlacedBuilding | null {
  let best: PlacedBuilding | null = null;
  let bestDist = Infinity;
  for (const b of namedBuildings) {
    const isRot90 = Math.abs(Math.sin(b.rotationY)) > 0.5;
    const hw = (isRot90 ? b.depthMeters : b.widthMeters) * 0.5 + 2.2;
    const hd = (isRot90 ? b.widthMeters : b.depthMeters) * 0.5 + 2.2;
    if (Math.abs(x - b.worldPos[0]) <= hw && Math.abs(z - b.worldPos[2]) <= hd) {
      const d = Math.hypot(x - b.worldPos[0], z - b.worldPos[2]);
      if (d < bestDist) {
        bestDist = d;
        best = b;
      }
    }
  }
  return best;
}

export const Town2DMap: React.FC<Town2DMapProps> = ({
  buildings,
  players,
  startBuildingId,
  revealedTargetId,
  nearbyBuildingId,
  optimalPath,
  traveledPath,
  highlightBuildingId,
  selectedBuildingId,
  startFlag,
  sketchOverlays,
  buildingBadges,
  drawingConfig,
  showJapanese = false,
  zoomFollowSelf = false,
  headingUp = false,
  onBuildingClick,
  className = '',
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const pointerOriginRef = useRef<{ cx: number; cy: number; maxPx: number } | null>(null);
  const activePointsRef = useRef<Point2D[]>([]);
  const [liveDraftPoints, setLiveDraftPoints] = useState<number[] | null>(null);

  const namedBuildings = useMemo(
    () =>
      buildings
        .filter((b) => b.tier > 0)
        // Sort back-to-front by world Z so isometric pop-up artwork overlaps naturally
        .sort((a, b) => a.worldPos[2] - b.worldPos[2]),
    [buildings]
  );

  const fillerBuildings = useMemo(
    () =>
      buildings
        .filter((b) => b.tier === 0)
        .sort((a, b) => a.worldPos[2] - b.worldPos[2]),
    [buildings]
  );

  const optimalPoints = useMemo(() => {
    if (!optimalPath || optimalPath.length < 2) return '';
    return optimalPath.map((p) => `${p.x.toFixed(1)},${p.z.toFixed(1)}`).join(' ');
  }, [optimalPath]);

  const traveledPoints = useMemo(() => {
    if (!traveledPath || traveledPath.length < 2) return '';
    return traveledPath.map((p) => `${p.x.toFixed(1)},${p.z.toFixed(1)}`).join(' ');
  }, [traveledPath]);

  const primaryPlayer = useMemo(
    () => players.find((p) => p.isSelf) ?? players[0] ?? null,
    [players]
  );

  // Dynamic viewBox when zoomed in around the traveler
  const viewBox = useMemo(() => {
    if (!zoomFollowSelf || !primaryPlayer) {
      return `${WORLD_MIN} ${WORLD_MIN} ${WORLD_SPAN} ${WORLD_SPAN}`;
    }
    const span = 76;
    const cx = Math.max(WORLD_MIN + span / 2, Math.min(WORLD_MIN + WORLD_SPAN - span / 2, primaryPlayer.x));
    const cz = Math.max(WORLD_MIN + span / 2, Math.min(WORLD_MIN + WORLD_SPAN - span / 2, primaryPlayer.z));
    return `${(cx - span / 2).toFixed(1)} ${(cz - span / 2).toFixed(1)} ${span} ${span}`;
  }, [zoomFollowSelf, primaryPlayer]);

  // Optional heading-up world rotation around primaryPlayer (makes forward = UP on screen)
  const worldRotationDeg = useMemo(() => {
    if (!headingUp || !primaryPlayer) return 0;
    return ((primaryPlayer.yaw - Math.PI) * 180) / Math.PI;
  }, [headingUp, primaryPlayer]);

  const rotOriginX = primaryPlayer?.x ?? 0;
  const rotOriginZ = primaryPlayer?.z ?? 0;

  const clientToWorld = useCallback((clientX: number, clientY: number): Point2D | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const world = pt.matrixTransform(ctm.inverse());
    return {
      x: Math.max(WORLD_MIN, Math.min(WORLD_MIN + WORLD_SPAN, world.x)),
      z: Math.max(WORLD_MIN, Math.min(WORLD_MIN + WORLD_SPAN, world.y)),
    };
  }, []);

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
        // Ignore if capture fails on synthetic events
      }
      activePointerIdRef.current = e.pointerId;
      pointerOriginRef.current = { cx: e.clientX, cy: e.clientY, maxPx: 0 };

      if (drawingConfig.toolMode === 'DRAW') {
        activePointsRef.current = [worldPt];
        setLiveDraftPoints([worldPt.x, worldPt.z]);
      } else {
        activePointsRef.current = [];
        setLiveDraftPoints(null);
      }
    },
    [drawingConfig, clientToWorld]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (!drawingConfig?.enabled) return;
      if (activePointerIdRef.current !== e.pointerId) return;
      const origin = pointerOriginRef.current;
      if (origin) {
        const movedPx = Math.hypot(e.clientX - origin.cx, e.clientY - origin.cy);
        if (movedPx > origin.maxPx) origin.maxPx = movedPx;
      }
      if (drawingConfig.toolMode !== 'DRAW') return;

      const worldPt = clientToWorld(e.clientX, e.clientY);
      if (!worldPt) return;
      const pts = activePointsRef.current;
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(worldPt.x - last.x, worldPt.z - last.z) >= 0.7) {
        pts.push(worldPt);
        const flat: number[] = [];
        for (const p of pts) {
          flat.push(p.x, p.z);
        }
        setLiveDraftPoints(flat);
      }
    },
    [drawingConfig, clientToWorld]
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
      const pts = activePointsRef.current;
      pointerOriginRef.current = null;
      activePointsRef.current = [];
      setLiveDraftPoints(null);

      if (cancelled || !drawingConfig?.enabled) return;

      const wasTap = !origin || origin.maxPx < 9;
      const worldPt = clientToWorld(e.clientX, e.clientY);

      // Quick tap (in either DRAW or PICK mode) selects a named building!
      if (wasTap && worldPt && drawingConfig.onBuildingTap) {
        const hit = findHitNamedBuilding(worldPt.x, worldPt.z, namedBuildings);
        if (hit) {
          drawingConfig.onBuildingTap(hit);
          return;
        }
      }

      if (drawingConfig.toolMode === 'DRAW' && pts.length >= 2) {
        const encoded = encodeStrokePoints(pts);
        if (encoded.length >= 4) {
          drawingConfig.onStrokeComplete({
            color: drawingConfig.penColor,
            width: drawingConfig.penWidth,
            points: encoded,
          });
        }
      }
    },
    [drawingConfig, clientToWorld, namedBuildings]
  );

  const sortedOverlays = useMemo(() => {
    if (!sketchOverlays || sketchOverlays.length === 0) return [];
    // Render dimmed paths first, normal next, spotlighted last so spotlight pops on top!
    return [...sketchOverlays].sort((a, b) => {
      const rank = (o: Town2DSketchOverlay) => (o.isSpotlight ? 2 : o.isDimmed ? 0 : 1);
      return rank(a) - rank(b);
    });
  }, [sketchOverlays]);

  return (
    <div
      className={`relative w-full h-full bg-emerald-100/80 dark:bg-slate-950 overflow-hidden select-none ${className}`}
    >
      <svg
        ref={svgRef}
        viewBox={viewBox}
        className={`w-full h-full ${
          drawingConfig?.enabled
            ? drawingConfig.toolMode === 'DRAW'
              ? 'cursor-crosshair'
              : 'cursor-pointer'
            : ''
        }`}
        style={drawingConfig?.enabled ? { touchAction: 'none' } : undefined}
        preserveAspectRatio="xMidYMid meet"
        onPointerDown={drawingConfig?.enabled ? handlePointerDown : undefined}
        onPointerMove={drawingConfig?.enabled ? handlePointerMove : undefined}
        onPointerUp={drawingConfig?.enabled ? (e) => finalizePointer(e, false) : undefined}
        onPointerCancel={drawingConfig?.enabled ? (e) => finalizePointer(e, true) : undefined}
      >
        <defs>
          <filter id="townSpriteShadow" x="-15%" y="-15%" width="130%" height="135%">
            <feDropShadow dx="0" dy="0.8" stdDeviation="0.65" floodColor="#0f172a" floodOpacity="0.34" />
          </filter>
        </defs>

        <g
          transform={
            worldRotationDeg !== 0
              ? `rotate(${worldRotationDeg.toFixed(1)} ${rotOriginX.toFixed(1)} ${rotOriginZ.toFixed(1)})`
              : undefined
          }
        >
          {/* Town Lush Grass Base */}
          <rect
            x={WORLD_MIN - 20}
            y={WORLD_MIN - 20}
            width={WORLD_SPAN + 40}
            height={WORLD_SPAN + 40}
            className="fill-emerald-100 dark:fill-slate-900"
          />

          {/* Full Perimeter Japanese Double-Track Railway Loop (classic checkered map line!) */}
          <g pointerEvents="none">
            {/* Ballast bed */}
            <rect
              x={-74.2}
              y={-74.2}
              width={148.4}
              height={148.4}
              rx={10}
              fill="none"
              className="stroke-stone-400/70 dark:stroke-stone-700/80"
              strokeWidth={5.2}
            />
            {/* Dark base rail stroke */}
            <rect
              x={-74.2}
              y={-74.2}
              width={148.4}
              height={148.4}
              rx={10}
              fill="none"
              className="stroke-slate-800 dark:stroke-slate-300"
              strokeWidth={2.0}
            />
            {/* Classic white alternating dashes (Japanese map railway symbol) */}
            <rect
              x={-74.2}
              y={-74.2}
              width={148.4}
              height={148.4}
              rx={10}
              fill="none"
              className="stroke-white dark:stroke-slate-900"
              strokeWidth={1.3}
              strokeDasharray="3.2 3.2"
            />

            {/* 20 Fumikiri Crossing Markers (X) at every road exit */}
            {ROAD_COORDS.flatMap((rc) => [
              { key: `fx-n-${rc}`, x: rc, z: -70.4 },
              { key: `fx-s-${rc}`, x: rc, z: 70.4 },
              { key: `fx-w-${rc}`, x: -70.4, z: rc },
              { key: `fx-e-${rc}`, x: 70.4, z: rc },
            ]).map((pt) => (
              <g key={pt.key} transform={`translate(${pt.x}, ${pt.z})`}>
                <circle r={1.8} className="fill-amber-400 stroke-slate-900" strokeWidth={0.35} />
                <line x1={-0.9} y1={-0.9} x2={0.9} y2={0.9} stroke="#0f172a" strokeWidth={0.55} />
                <line x1={0.9} y1={-0.9} x2={-0.9} y2={0.9} stroke="#0f172a" strokeWidth={0.55} />
              </g>
            ))}
          </g>

          {/* Subtle Superblock Sidewalk Pads (16 blocks between roads) */}
          {[-48, -18, 18, 48].map((bx) =>
            [-48, -18, 18, 48].map((bz) => (
              <rect
                key={`blk-${bx}-${bz}`}
                x={bx - 12.2}
                y={bz - 12.2}
                width={24.4}
                height={24.4}
                rx={1.8}
                className="fill-emerald-50/90 dark:fill-slate-800/85 stroke-stone-300 dark:stroke-slate-700"
                strokeWidth={0.4}
              />
            ))
          )}

          {/* Road Network (5x5 Avenues & Grand Central Boulevard) */}
          {ROAD_COORDS.map((coord) => {
            const isBoulevard = coord === 0;
            const width = isBoulevard ? 11.4 : 5.6;
            return (
              <g key={`road-${coord}`}>
                {/* Vertical road */}
                <rect
                  x={coord - width / 2}
                  y={WORLD_MIN}
                  width={width}
                  height={WORLD_SPAN}
                  className="fill-slate-400/90 dark:fill-slate-700"
                />
                {/* Horizontal road */}
                <rect
                  x={WORLD_MIN}
                  y={coord - width / 2}
                  width={WORLD_SPAN}
                  height={width}
                  className="fill-slate-400/90 dark:fill-slate-700"
                />
              </g>
            );
          })}

          {/* Road Center Lines & Boulevard Median */}
          {ROAD_COORDS.map((coord) => {
            const isBoulevard = coord === 0;
            return (
              <g key={`lines-${coord}`}>
                <line
                  x1={coord}
                  y1={WORLD_MIN}
                  x2={coord}
                  y2={WORLD_MIN + WORLD_SPAN}
                  stroke={isBoulevard ? '#fde047' : '#ffffff'}
                  strokeOpacity={isBoulevard ? 0.85 : 0.72}
                  strokeWidth={isBoulevard ? 0.75 : 0.32}
                  strokeDasharray={isBoulevard ? undefined : '2.2 2.2'}
                />
                <line
                  x1={WORLD_MIN}
                  y1={coord}
                  x2={WORLD_MIN + WORLD_SPAN}
                  y2={coord}
                  stroke={isBoulevard ? '#fde047' : '#ffffff'}
                  strokeOpacity={isBoulevard ? 0.85 : 0.72}
                  strokeWidth={isBoulevard ? 0.75 : 0.32}
                  strokeDasharray={isBoulevard ? undefined : '2.2 2.2'}
                />
              </g>
            );
          })}

          {/* Zebra Crosswalks at all 25 Intersections (makes block counting unmistakable!) */}
          {ROAD_COORDS.map((ix) =>
            ROAD_COORDS.map((iz) => {
              const halfX = ix === 0 ? 5.8 : 3.0;
              const halfZ = iz === 0 ? 5.8 : 3.0;
              return (
                <g key={`xw-${ix}-${iz}`} opacity={0.62}>
                  {/* Small crisp intersection node dot */}
                  <circle cx={ix} cy={iz} r={0.55} fill="#f8fafc" opacity={0.55} />
                  {/* North & South crosswalk bars */}
                  <line
                    x1={ix - halfX * 0.65}
                    y1={iz - halfZ - 0.55}
                    x2={ix + halfX * 0.65}
                    y2={iz - halfZ - 0.55}
                    stroke="#ffffff"
                    strokeWidth={1.0}
                    strokeDasharray="0.7 0.7"
                  />
                  <line
                    x1={ix - halfX * 0.65}
                    y1={iz + halfZ + 0.55}
                    x2={ix + halfX * 0.65}
                    y2={iz + halfZ + 0.55}
                    stroke="#ffffff"
                    strokeWidth={1.0}
                    strokeDasharray="0.7 0.7"
                  />
                  {/* West & East crosswalk bars */}
                  <line
                    x1={ix - halfX - 0.55}
                    y1={iz - halfZ * 0.65}
                    x2={ix - halfX - 0.55}
                    y2={iz + halfZ * 0.65}
                    stroke="#ffffff"
                    strokeWidth={1.0}
                    strokeDasharray="0.7 0.7"
                  />
                  <line
                    x1={ix + halfX + 0.55}
                    y1={iz - halfZ * 0.65}
                    x2={ix + halfX + 0.55}
                    y2={iz + halfZ * 0.65}
                    stroke="#ffffff"
                    strokeWidth={1.0}
                    strokeDasharray="0.7 0.7"
                  />
                </g>
              );
            })
          )}

          {/* Tier 0 Houses, Apartments & Pocket Parks */}
          {fillerBuildings.map((b, idx) => {
            const isRot90 = Math.abs(Math.sin(b.rotationY)) > 0.5;
            const w = (isRot90 ? b.depthMeters : b.widthMeters) - 0.5;
            const d = (isRot90 ? b.widthMeters : b.depthMeters) - 0.5;
            const isPark = b.id === 'EMPTY_LOT';
            const spriteUrl = getBuildingSpriteUrl(b.id);

            return (
              <g key={`f-${idx}`}>
                <rect
                  x={b.worldPos[0] - w / 2}
                  y={b.worldPos[2] - d / 2}
                  width={w}
                  height={d}
                  rx={0.8}
                  className={
                    isPark
                      ? 'fill-emerald-200/80 dark:fill-emerald-950/75 stroke-emerald-400/60 dark:stroke-emerald-800'
                      : 'fill-stone-200/60 dark:fill-slate-800/75 stroke-stone-300/70 dark:stroke-slate-700'
                  }
                  strokeWidth={0.22}
                />
                {isPark ? (
                  <g opacity={0.85}>
                    <circle cx={b.worldPos[0] - 1.3} cy={b.worldPos[2] - 1.0} r={1.1} fill="#22c55e" />
                    <circle cx={b.worldPos[0] + 1.4} cy={b.worldPos[2] + 0.9} r={1.2} fill="#16a34a" />
                    <circle cx={b.worldPos[0] + 0.8} cy={b.worldPos[2] - 1.2} r={0.85} fill="#4ade80" />
                  </g>
                ) : spriteUrl ? (
                  <image
                    href={spriteUrl}
                    x={b.worldPos[0] - w * 0.56}
                    y={b.worldPos[2] - d * 0.62}
                    width={w * 1.12}
                    height={d * 1.12}
                    preserveAspectRatio="xMidYMid meet"
                    opacity={0.78}
                    style={{ pointerEvents: 'none' }}
                  />
                ) : null}
              </g>
            );
          })}

          {/* Named Facilities (Tier 1, 2, 3) with Illustrated Isometric Diorama Artwork */}
          {namedBuildings.map((b) => {
            const isStart = b.id === startBuildingId;
            const isTarget = b.id === revealedTargetId;
            const isNearby = b.id === nearbyBuildingId;
            const isHighlight = b.id === highlightBuildingId;
            const isSelected = b.id === selectedBuildingId;
            const voteBadge = buildingBadges?.[b.id];
            const palette = TIER_COLORS[b.tier] ?? TIER_COLORS[1];
            const spriteUrl = getBuildingSpriteUrl(b.id);
            const isRot90 = Math.abs(Math.sin(b.rotationY)) > 0.5;
            const w = (isRot90 ? b.depthMeters : b.widthMeters) - 0.5;
            const d = (isRot90 ? b.widthMeters : b.depthMeters) - 0.5;
            const spriteScale = b.tier === 3 ? 1.12 : b.tier === 2 ? 1.18 : 1.32;
            const sw = w * spriteScale;
            const sh = d * spriteScale;

            const labelText = getCompactLabel(b.nameEn, b.tier);
            const fontSize = b.tier === 3 ? 2.15 : b.tier === 2 ? 1.85 : 1.5;
            const pillW = Math.max(w * 0.88, labelText.length * fontSize * 0.62 + 1.8);
            const pillH = showJapanese ? fontSize * 2.4 : fontSize * 1.55;
            const pillY = b.worldPos[2] + d * 0.5 - pillH * 0.45;

            return (
              <g
                key={b.id}
                onClick={!drawingConfig?.enabled && onBuildingClick ? () => onBuildingClick(b) : undefined}
                style={{ cursor: !drawingConfig?.enabled && onBuildingClick ? 'pointer' : undefined }}
              >
                {/* Lot Base Footprint */}
                <rect
                  x={b.worldPos[0] - w / 2}
                  y={b.worldPos[2] - d / 2}
                  width={w}
                  height={d}
                  rx={1.2}
                  fill={
                    isTarget
                      ? '#fee2e2'
                      : isSelected
                      ? '#cffafe'
                      : isStart
                      ? '#dcfce7'
                      : isNearby
                      ? '#fef9c3'
                      : palette.fill
                  }
                  stroke={
                    isTarget
                      ? '#ef4444'
                      : isSelected
                      ? '#06b6d4'
                      : isStart
                      ? '#10b981'
                      : isNearby
                      ? '#eab308'
                      : isHighlight
                      ? '#38bdf8'
                      : palette.stroke
                  }
                  strokeWidth={isTarget || isSelected || isStart || isNearby || isHighlight ? 1.3 : 0.45}
                  opacity={0.94}
                />

                {/* Entrance Door Indicator Dot */}
                <circle
                  cx={b.entrancePos[0]}
                  cy={b.entrancePos[2]}
                  r={isTarget || isNearby ? 1.15 : 0.6}
                  fill={isTarget ? '#ef4444' : isNearby ? '#eab308' : palette.stroke}
                  stroke="#ffffff"
                  strokeWidth={0.28}
                />

                {/* Illustrated Isometric Building Sprite */}
                {spriteUrl && (
                  <image
                    href={spriteUrl}
                    x={b.worldPos[0] - sw / 2}
                    y={b.worldPos[2] - sh / 2 - d * 0.08}
                    width={sw}
                    height={sh}
                    preserveAspectRatio="xMidYMid meet"
                    filter="url(#townSpriteShadow)"
                    style={{ pointerEvents: 'none' }}
                  />
                )}

                {/* Counter-rotated Label Pill so text stays upright even in Heading-Up mode */}
                <g
                  transform={
                    worldRotationDeg !== 0
                      ? `rotate(${(-worldRotationDeg).toFixed(1)} ${b.worldPos[0].toFixed(1)} ${(pillY + pillH / 2).toFixed(1)})`
                      : undefined
                  }
                  style={{ pointerEvents: 'none' }}
                >
                  <rect
                    x={b.worldPos[0] - pillW / 2}
                    y={pillY}
                    width={pillW}
                    height={pillH}
                    rx={0.9}
                    fill={
                      isTarget
                        ? '#dc2626'
                        : isSelected
                        ? '#0891b2'
                        : isStart
                        ? '#059669'
                        : isNearby
                        ? '#ca8a04'
                        : '#0f172a'
                    }
                    fillOpacity={isTarget || isSelected || isStart || isNearby ? 0.95 : 0.84}
                    stroke={isTarget ? '#fef08a' : isSelected ? '#a5f3fc' : '#ffffff'}
                    strokeOpacity={isTarget || isSelected ? 0.95 : 0.32}
                    strokeWidth={0.28}
                  />
                  <text
                    x={b.worldPos[0]}
                    y={pillY + (showJapanese ? fontSize * 0.95 : pillH * 0.56)}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill="#ffffff"
                    fontSize={fontSize}
                    fontWeight="800"
                  >
                    {labelText}
                  </text>
                  {showJapanese && (
                    <text
                      x={b.worldPos[0]}
                      y={pillY + fontSize * 1.88}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill="#e2e8f0"
                      fontSize={fontSize * 0.76}
                      fontWeight="700"
                    >
                      {b.nameJa}
                    </text>
                  )}
                </g>

                {/* START Badge */}
                {isStart && (
                  <g
                    transform={
                      worldRotationDeg !== 0
                        ? `rotate(${(-worldRotationDeg).toFixed(1)} ${b.worldPos[0].toFixed(1)} ${(b.worldPos[2] - d / 2 - 1.5).toFixed(1)})`
                        : undefined
                    }
                    style={{ pointerEvents: 'none' }}
                  >
                    <rect
                      x={b.worldPos[0] - 4.8}
                      y={b.worldPos[2] - d / 2 - 3.0}
                      width={9.6}
                      height={2.7}
                      rx={0.95}
                      fill="#059669"
                      stroke="#ffffff"
                      strokeWidth={0.35}
                    />
                    <text
                      x={b.worldPos[0]}
                      y={b.worldPos[2] - d / 2 - 1.55}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill="#ffffff"
                      fontSize={1.75}
                      fontWeight="900"
                    >
                      START
                    </text>
                  </g>
                )}

                {/* Student Tapped / Selected Destination Ring & Checkmark */}
                {isSelected && (
                  <g style={{ pointerEvents: 'none' }}>
                    <rect
                      x={b.worldPos[0] - w / 2 - 0.9}
                      y={b.worldPos[2] - d / 2 - 0.9}
                      width={w + 1.8}
                      height={d + 1.8}
                      rx={2.0}
                      fill="none"
                      stroke="#06b6d4"
                      strokeWidth={1.25}
                      strokeDasharray="2.4 1.2"
                    />
                    <g transform={`translate(${(b.worldPos[0] + w / 2 - 0.3).toFixed(1)}, ${(b.worldPos[2] - d / 2 + 0.3).toFixed(1)})`}>
                      <circle r={2.35} fill="#0891b2" stroke="#ffffff" strokeWidth={0.5} />
                      <path
                        d="M -1.0 0.05 L -0.2 0.85 L 1.15 -0.75"
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth={0.62}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </g>
                  </g>
                )}

                {/* Host Reveal: Building Vote Count Badge */}
                {voteBadge && voteBadge.count > 0 && (
                  <g
                    transform={`translate(${(b.worldPos[0] + w / 2 - 0.4).toFixed(1)}, ${(b.worldPos[2] - d / 2 + 0.4).toFixed(1)})`}
                    style={{ pointerEvents: 'none' }}
                  >
                    <circle
                      r={2.85}
                      fill={
                        voteBadge.isSelectedFilter
                          ? '#2563eb'
                          : voteBadge.isCorrect
                          ? '#10b981'
                          : '#f97316'
                      }
                      stroke="#ffffff"
                      strokeWidth={0.55}
                    />
                    <text
                      y={0.85}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize={2.35}
                      fontWeight="900"
                    >
                      {voteBadge.count}
                    </text>
                  </g>
                )}

                {/* Pulsing Destination Target Ring */}
                {isTarget && (
                  <g style={{ pointerEvents: 'none' }}>
                    <circle
                      cx={b.worldPos[0]}
                      cy={b.worldPos[2]}
                      r={Math.max(w, d) * 0.58}
                      fill="none"
                      stroke="#ef4444"
                      strokeWidth={1.1}
                      strokeDasharray="2.2 1.4"
                    />
                    <circle
                      cx={b.entrancePos[0]}
                      cy={b.entrancePos[2]}
                      r={2.8}
                      fill="none"
                      stroke="#facc15"
                      strokeWidth={0.95}
                      strokeDasharray="1.4 1.1"
                    />
                  </g>
                )}
              </g>
            );
          })}

          {/* Breadcrumb Traveled Path */}
          {traveledPoints && (
            <polyline
              points={traveledPoints}
              fill="none"
              stroke="#38bdf8"
              strokeWidth={1.3}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="1.6 1.6"
              opacity={0.85}
              style={{ pointerEvents: 'none' }}
            />
          )}

          {/* Optimal / Hint / Revealed Route */}
          {optimalPoints && (
            <g style={{ pointerEvents: 'none' }}>
              <polyline
                points={optimalPoints}
                fill="none"
                stroke="#0f172a"
                strokeWidth={2.7}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="3.0 1.8"
                opacity={0.5}
              />
              <polyline
                points={optimalPoints}
                fill="none"
                stroke="#facc15"
                strokeWidth={1.85}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="3.0 1.8"
                opacity={0.98}
              />
            </g>
          )}

          {/* Overlaid Student Sketches (Host TV Reveal & Student Review) */}
          {sortedOverlays.length > 0 && (
            <g style={{ pointerEvents: 'none' }}>
              {sortedOverlays.map((ov) => {
                const effectiveOpacity = ov.isDimmed
                  ? 0.14
                  : ov.isSpotlight
                  ? 1
                  : (ov.opacity ?? 0.82);
                const scale = ov.isSpotlight ? 1.45 : (ov.strokeScale ?? 1.0);
                const endPt = ov.showEndBadge && ov.label ? getSubmissionEndpoint(ov.strokes) : null;

                return (
                  <g key={`ov-${ov.id}`} opacity={effectiveOpacity}>
                    {ov.strokes.map((st, idx) => {
                      const dAttr = buildSmoothSvgPath(st.points);
                      if (!dAttr) return null;
                      const sw = Math.max(0.9, (st.width || 1.5) * scale);
                      const strokeColor = ov.color || st.color;
                      return (
                        <g key={`ov-${ov.id}-s-${idx}`}>
                          {ov.isSpotlight && (
                            <path
                              d={dAttr}
                              fill="none"
                              stroke="#ffffff"
                              strokeWidth={sw + 1.5}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              opacity={0.92}
                            />
                          )}
                          <path
                            d={dAttr}
                            fill="none"
                            stroke={strokeColor}
                            strokeWidth={sw}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </g>
                      );
                    })}
                    {endPt && (
                      <g transform={`translate(${endPt.x.toFixed(1)}, ${endPt.z.toFixed(1)})`}>
                        <circle
                          r={ov.isSpotlight ? 2.5 : 1.9}
                          fill={ov.color}
                          stroke="#ffffff"
                          strokeWidth={0.45}
                        />
                        <text
                          y={0.65}
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize={ov.isSpotlight ? 1.9 : 1.45}
                          fontWeight="900"
                        >
                          {ov.label}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </g>
          )}

          {/* Student's Own Local Freehand Strokes (Active Drawing Mode) */}
          {drawingConfig && (
            <g style={{ pointerEvents: 'none' }}>
              {drawingConfig.strokes.map((st, idx) => {
                const dAttr = buildSmoothSvgPath(st.points);
                if (!dAttr) return null;
                return (
                  <g key={`local-st-${idx}`}>
                    <path
                      d={dAttr}
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth={(st.width || 1.6) + 0.9}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      opacity={0.65}
                    />
                    <path
                      d={dAttr}
                      fill="none"
                      stroke={st.color}
                      strokeWidth={st.width || 1.6}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </g>
                );
              })}
              {liveDraftPoints && liveDraftPoints.length >= 4 && (
                <path
                  d={buildSmoothSvgPath(liveDraftPoints)}
                  fill="none"
                  stroke={drawingConfig.penColor}
                  strokeWidth={drawingConfig.penWidth}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={0.95}
                />
              )}
            </g>
          )}

          {/* Green Start Flag + Directional Facing Cone immediately in front of Start Building */}
          {startFlag && (() => {
            const deg = (startFlag.heading * 180) / Math.PI;
            const leftX = Math.cos(startFlag.heading);
            const leftZ = -Math.sin(startFlag.heading);
            const cueDist = 5.4;
            return (
              <g
                transform={`translate(${startFlag.x.toFixed(2)}, ${startFlag.z.toFixed(2)})`}
                style={{ pointerEvents: 'none' }}
              >
                {/* Soft emerald ground halo */}
                <circle r={4.6} fill="#10b981" opacity={0.22} />

                {/* Directional Facing Cone (points straight out of the start building door) */}
                <g transform={`rotate(${(-deg).toFixed(1)})`}>
                  <polygon
                    points="0,6.2 -2.2,2.1 2.2,2.1"
                    fill="#10b981"
                    stroke="#ffffff"
                    strokeWidth={0.45}
                  />
                </g>

                {/* Crisp White-Bordered Emerald Flag Medallion */}
                <circle r={2.95} fill="#059669" stroke="#ffffff" strokeWidth={0.65} />
                {/* Green Pennant Flag Icon */}
                <line
                  x1={-1.05}
                  y1={-1.55}
                  x2={-1.05}
                  y2={1.65}
                  stroke="#ffffff"
                  strokeWidth={0.5}
                  strokeLinecap="round"
                />
                <polygon
                  points="-0.9,-1.45 1.65,-0.55 -0.9,0.4"
                  fill="#86efac"
                  stroke="#ffffff"
                  strokeWidth={0.25}
                  strokeLinejoin="round"
                />

                {/* Optional L / R Shoulder Reference Badges for Grade 5 students */}
                {startFlag.showLeftRightCues && (
                  <>
                    <g transform={`translate(${(leftX * cueDist).toFixed(2)}, ${(leftZ * cueDist).toFixed(2)})`}>
                      <circle r={1.6} fill="#0ea5e9" stroke="#ffffff" strokeWidth={0.35} />
                      <text y={0.55} textAnchor="middle" fill="#ffffff" fontSize={1.65} fontWeight="900">
                        L
                      </text>
                    </g>
                    <g transform={`translate(${(-leftX * cueDist).toFixed(2)}, ${(-leftZ * cueDist).toFixed(2)})`}>
                      <circle r={1.6} fill="#f97316" stroke="#ffffff" strokeWidth={0.35} />
                      <text y={0.55} textAnchor="middle" fill="#ffffff" fontSize={1.65} fontWeight="900">
                        R
                      </text>
                    </g>
                  </>
                )}
              </g>
            );
          })()}

          {/* Live / Replay Student or CPU Traveler Markers */}
          {players.map((p) => {
            const deg = (p.yaw * 180) / Math.PI;
            const r = p.isSelf ? 2.65 : p.podiumPlace ? 2.3 : 1.9;
            const medal =
              p.podiumPlace === 1
                ? '🥇'
                : p.podiumPlace === 2
                ? '🥈'
                : p.podiumPlace === 3
                ? '🥉'
                : null;
            // Avatar's left & right unit vectors in world coordinates (+X East, +Z South)
            const leftX = Math.cos(p.yaw);
            const leftZ = -Math.sin(p.yaw);
            const cueDist = r + 2.55;

            return (
              <g key={p.playerId} transform={`translate(${p.x.toFixed(2)}, ${p.z.toFixed(2)})`}>
                {/* Soft halo behind self marker */}
                {p.isSelf && (
                  <circle r={r + 1.4} fill={p.color} opacity={0.24} />
                )}

                {/* Facing Direction Cone (points toward sin(yaw), cos(yaw)) */}
                <g transform={`rotate(${(-deg).toFixed(1)})`}>
                  <polygon
                    points={`0,${r + 3.1} ${-r * 0.82},${r * 0.35} ${r * 0.82},${r * 0.35}`}
                    fill={p.isSelf ? '#38bdf8' : p.color}
                    stroke="#ffffff"
                    strokeWidth={0.35}
                    opacity={0.95}
                  />
                </g>

                {/* Avatar Body Circle */}
                <circle
                  r={r}
                  fill={p.color}
                  stroke={p.podiumPlace === 1 ? '#facc15' : '#ffffff'}
                  strokeWidth={p.isSelf || p.podiumPlace === 1 ? 0.85 : 0.45}
                />

                {/* Attendance Number or Center Dot */}
                {p.attendanceNumber != null ? (
                  <text
                    y={0.65}
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize={1.75}
                    fontWeight="900"
                    style={{ pointerEvents: 'none' }}
                  >
                    {p.attendanceNumber}
                  </text>
                ) : p.isSelf ? (
                  <circle r={0.85} fill="#ffffff" />
                ) : null}

                {/* L / R Relative Shoulder Cues (huge help for Grade 5 facing South/East/West!) */}
                {p.showLeftRightCues && (
                  <>
                    <g
                      transform={`translate(${(leftX * cueDist).toFixed(2)}, ${(leftZ * cueDist).toFixed(2)}) ${
                        worldRotationDeg !== 0 ? `rotate(${(-worldRotationDeg).toFixed(1)})` : ''
                      }`}
                    >
                      <circle r={1.6} fill="#0ea5e9" stroke="#ffffff" strokeWidth={0.35} />
                      <text
                        y={0.55}
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize={1.7}
                        fontWeight="900"
                      >
                        L
                      </text>
                    </g>
                    <g
                      transform={`translate(${(-leftX * cueDist).toFixed(2)}, ${(-leftZ * cueDist).toFixed(2)}) ${
                        worldRotationDeg !== 0 ? `rotate(${(-worldRotationDeg).toFixed(1)})` : ''
                      }`}
                    >
                      <circle r={1.6} fill="#f97316" stroke="#ffffff" strokeWidth={0.35} />
                      <text
                        y={0.55}
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize={1.7}
                        fontWeight="900"
                      >
                        R
                      </text>
                    </g>
                  </>
                )}

                {medal && (
                  <text y={-r - 1.0} textAnchor="middle" fontSize={3.2}>
                    {medal}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      </svg>

      {/* Subtle Compass Rose Badge (always shows true North!) */}
      <div
        className="absolute top-2.5 right-2.5 w-9 h-9 rounded-full bg-white/90 dark:bg-slate-900/90 border border-slate-300 dark:border-slate-700 shadow-md flex items-center justify-center pointer-events-none"
        title="Compass North"
      >
        <div
          className="flex flex-col items-center leading-none transition-transform duration-150"
          style={{ transform: `rotate(${worldRotationDeg.toFixed(1)}deg)` }}
        >
          <span className="text-[9px] font-black text-rose-600 dark:text-rose-400">N</span>
          <span className="w-0 h-0 border-l-[3.5px] border-r-[3.5px] border-b-[6px] border-l-transparent border-r-transparent border-b-rose-500 -mt-0.5" />
        </div>
      </div>
    </div>
  );
};
