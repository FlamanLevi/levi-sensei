import type { Point2D } from '../navigationLogic';
import type { PlacedBuilding } from '../townGenerator';
import type { HostSecretRoundPlan, TownSketchStroke } from './types';

const DEFAULT_STROKE_BOUNDS = {
  minX: -78,
  maxX: 78,
  minZ: -78,
  maxZ: 78,
};

export interface StrokeBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export function clampToBounds(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function perpDistance(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return Math.hypot(p.x - a.x, p.z - a.z);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz));
}

/**
 * Ramer-Douglas-Peucker polyline simplification to keep RTDB sketch payloads tiny (~1–3 KB)
 * while preserving smooth curves and circles.
 */
export function simplifyStrokePoints(points: Point2D[], epsilon = 0.65): Point2D[] {
  if (points.length <= 2) return points;

  let maxDist = 0;
  let splitIdx = 0;
  const first = points[0];
  const last = points[points.length - 1];

  for (let i = 1; i < points.length - 1; i++) {
    const d = perpDistance(points[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      splitIdx = i;
    }
  }

  if (maxDist > epsilon) {
    const left = simplifyStrokePoints(points.slice(0, splitIdx + 1), epsilon);
    const right = simplifyStrokePoints(points.slice(splitIdx), epsilon);
    return [...left.slice(0, -1), ...right];
  }

  return [first, last];
}

/** Encodes a list of Point2D points into a compact flat [x0, z0, x1, z1, ...] array rounded to 0.1m. */
export function encodeStrokePoints(
  points: Point2D[],
  maxPoints = 120,
  bounds: StrokeBounds = DEFAULT_STROKE_BOUNDS
): number[] {
  if (points.length === 0) return [];
  let simplified = simplifyStrokePoints(points, 0.55);
  if (simplified.length > maxPoints) {
    const stride = (simplified.length - 1) / (maxPoints - 1);
    const sampled: Point2D[] = [];
    for (let i = 0; i < maxPoints; i++) {
      sampled.push(simplified[Math.round(i * stride)]);
    }
    simplified = sampled;
  }
  const flat: number[] = [];
  for (const pt of simplified) {
    flat.push(
      round1(clampToBounds(pt.x, bounds.minX, bounds.maxX)),
      round1(clampToBounds(pt.z, bounds.minZ, bounds.maxZ))
    );
  }
  return flat;
}

/** Decodes a flat [x0, z0, ...] array back into Point2D points. */
export function decodeStrokePoints(flat: number[] | undefined | null): Point2D[] {
  if (!Array.isArray(flat) || flat.length < 2) return [];
  const out: Point2D[] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) {
    const x = flat[i];
    const z = flat[i + 1];
    if (Number.isFinite(x) && Number.isFinite(z)) {
      out.push({ x, z });
    }
  }
  return out;
}

/**
 * Converts a flat [x0, z0, x1, z1, ...] array into a smooth quadratic-Bezier SVG path string.
 */
export function buildSmoothSvgPath(flat: number[] | undefined | null): string {
  const pts = decodeStrokePoints(flat);
  if (pts.length === 0) return '';
  if (pts.length === 1) {
    const p = pts[0];
    return `M ${p.x.toFixed(1)} ${p.z.toFixed(1)} L ${(p.x + 0.1).toFixed(1)} ${p.z.toFixed(1)}`;
  }
  if (pts.length === 2) {
    return `M ${pts[0].x.toFixed(1)} ${pts[0].z.toFixed(1)} L ${pts[1].x.toFixed(1)} ${pts[1].z.toFixed(1)}`;
  }

  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].z.toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2;
    const mz = (pts[i].z + pts[i + 1].z) / 2;
    d += ` Q ${pts[i].x.toFixed(1)} ${pts[i].z.toFixed(1)} ${mx.toFixed(1)} ${mz.toFixed(1)}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last.x.toFixed(1)} ${last.z.toFixed(1)}`;
  return d;
}

/** Returns the final drawn point across all strokes, useful for rendering a seat badge or end pin. */
export function getSubmissionEndpoint(strokes: TownSketchStroke[] | undefined | null): Point2D | null {
  if (!Array.isArray(strokes) || strokes.length === 0) return null;
  for (let s = strokes.length - 1; s >= 0; s--) {
    const pts = decodeStrokePoints(strokes[s]?.points);
    if (pts.length > 0) return pts[pts.length - 1];
  }
  return null;
}

/**
 * Generates realistic hand-drawn strokes (slightly wobbly road trace + circle around destination)
 * for classroom bot simulation so teachers can preview overlay filtering/sorting solo.
 */
export function buildSimulatedBotSketch(
  plan: HostSecretRoundPlan,
  buildings: PlacedBuilding[],
  color: string,
  shouldBeCorrect: boolean,
  rng: () => number
): { strokes: TownSketchStroke[]; selectedBuildingId: string } {
  const named = buildings.filter((b) => b.tier > 0 && b.id !== plan.startBuildingId);
  const target = buildings.find((b) => b.id === plan.targetBuildingId) ?? named[0];

  let chosenBuilding = target;
  let routePoints: Point2D[] = plan.optimalPath.map((p) => ({ x: p.x, z: p.z }));

  if (!shouldBeCorrect && named.length > 1) {
    // Pick a plausible wrong building (often nearby or opposite turn!)
    const wrongPool = named.filter((b) => b.id !== plan.targetBuildingId);
    chosenBuilding = wrongPool[Math.floor(rng() * wrongPool.length)] ?? target;

    // Build a plausible wrong trace: follow first leg, then veer toward wrong building
    const startPt = plan.optimalPath[0] ?? { x: plan.spawnPos[0], z: plan.spawnPos[1] };
    const midPt = plan.optimalPath[1] ?? {
      x: (startPt.x + chosenBuilding.worldPos[0]) * 0.5,
      z: startPt.z,
    };
    routePoints = [
      startPt,
      midPt,
      { x: midPt.x, z: chosenBuilding.worldPos[2] },
      { x: chosenBuilding.entrancePos[0], z: chosenBuilding.entrancePos[2] },
    ];
  }

  // Subdivide each segment with slight organic hand-drawn jitter
  const tracePts: Point2D[] = [];
  for (let i = 0; i < routePoints.length - 1; i++) {
    const a = routePoints[i];
    const b = routePoints[i + 1];
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(3, Math.round(dist / 6));
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      const wobble = (rng() - 0.5) * 1.9;
      tracePts.push({
        x: a.x + (b.x - a.x) * t + wobble,
        z: a.z + (b.z - a.z) * t + (rng() - 0.5) * 1.9,
      });
    }
  }
  const endPt = routePoints[routePoints.length - 1];
  if (endPt) tracePts.push(endPt);

  // Add a hand-drawn circle around the chosen building!
  const circlePts: Point2D[] = [];
  if (chosenBuilding) {
    const cx = chosenBuilding.worldPos[0];
    const cz = chosenBuilding.worldPos[2];
    const rx = Math.max(5.5, chosenBuilding.widthMeters * 0.52);
    const rz = Math.max(5.5, chosenBuilding.depthMeters * 0.52);
    const segs = 14;
    const startAngle = rng() * Math.PI * 2;
    for (let i = 0; i <= segs + 1; i++) {
      const ang = startAngle + (i / segs) * Math.PI * 2;
      circlePts.push({
        x: cx + Math.cos(ang) * rx + (rng() - 0.5) * 0.9,
        z: cz + Math.sin(ang) * rz + (rng() - 0.5) * 0.9,
      });
    }
  }

  const strokes: TownSketchStroke[] = [
    { color, width: 1.6, points: encodeStrokePoints(tracePts) },
  ];
  if (circlePts.length > 2) {
    strokes.push({ color, width: 1.4, points: encodeStrokePoints(circlePts) });
  }

  return {
    strokes,
    selectedBuildingId: chosenBuilding?.id ?? plan.targetBuildingId,
  };
}
