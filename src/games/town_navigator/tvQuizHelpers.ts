import type { Point2D } from './navigationLogic';
import type { SketchGridBuilding, SketchGridLayout } from './multiplayer/sketchGridGenerator';
import type { HostSecretRoundPlan } from './multiplayer/types';

export interface TvChoiceOption {
  index: 1 | 2 | 3 | 4;
  shape: '▲' | '◆' | '●' | '■';
  color: string;
  building: SketchGridBuilding;
  isCorrect: boolean;
}

export const TV_CHOICE_STYLES: Record<1 | 2 | 3 | 4, { shape: '▲' | '◆' | '●' | '■'; color: string }> = {
  1: { shape: '▲', color: '#e11d48' }, // rose-600
  2: { shape: '◆', color: '#2563eb' }, // blue-600
  3: { shape: '●', color: '#d97706' }, // amber-600
  4: { shape: '■', color: '#7c3aed' }, // violet-600
};

function seededRng(seed: number): () => number {
  let s = Math.abs(Math.floor(seed)) % 2147483647;
  if (s <= 0) s = 48271;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Picks 3 plausible "near-miss" distractors near the target building (same block or
 * across the street) and shuffles them deterministically with the target into 4 choices.
 */
export function pickSmartDistractors(
  layout: SketchGridLayout,
  plan: HostSecretRoundPlan,
  seed: number
): TvChoiceOption[] {
  const target = layout.buildings.find((b) => b.id === plan.targetBuildingId);
  if (!target) return [];

  const rng = seededRng(seed + plan.roundIndex * 7919 + target.cx * 13);
  const acrossStreetThreshold = layout.streetW + Math.max(target.w, target.h) * 1.15;

  const candidates = layout.buildings.filter(
    (b) => b.id !== plan.targetBuildingId && b.id !== plan.startBuildingId
  );

  const scored = candidates.map((b) => {
    const dist = Math.hypot(b.cx - target.cx, b.cz - target.cz);
    const sameBlock = b.blockX === target.blockX && b.blockZ === target.blockZ;
    const sameRowOrCol = b.blockX === target.blockX || b.blockZ === target.blockZ;
    const acrossStreet = !sameBlock && sameRowOrCol && dist <= acrossStreetThreshold;

    let bonus = 0;
    if (acrossStreet) bonus += 38;
    else if (sameBlock) bonus += 24;

    return { building: b, score: dist - bonus };
  });

  scored.sort((a, b) => a.score - b.score);

  const pool = scored.slice(0, Math.min(6, scored.length));
  const picked: SketchGridBuilding[] = [];
  const usedIds = new Set<string>([target.id]);

  // Deterministically sample 3 distinct distractors from the top 6 closest/most plausible
  const available = [...pool];
  while (picked.length < 3 && available.length > 0) {
    const idx = Math.floor(rng() * available.length);
    const chosen = available.splice(idx, 1)[0].building;
    if (!usedIds.has(chosen.id)) {
      usedIds.add(chosen.id);
      picked.push(chosen);
    }
  }

  // Safety fallback if pool somehow had fewer than 3 unique items
  if (picked.length < 3) {
    for (const entry of scored) {
      if (picked.length >= 3) break;
      if (!usedIds.has(entry.building.id)) {
        usedIds.add(entry.building.id);
        picked.push(entry.building);
      }
    }
  }

  const combined = [target, ...picked];
  for (let i = combined.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [combined[i], combined[j]] = [combined[j], combined[i]];
  }

  return combined.slice(0, 4).map((building, i) => {
    const index = (i + 1) as 1 | 2 | 3 | 4;
    const style = TV_CHOICE_STYLES[index];
    return {
      index,
      shape: style.shape,
      color: style.color,
      building,
      isCorrect: building.id === target.id,
    };
  });
}

/**
 * Slices an optimal polyline to show only the legs covered up through `stepIndexInclusive`.
 */
export function slicePathByStep(
  optimalPath: Point2D[],
  stepIndexInclusive: number,
  totalSteps: number
): Point2D[] {
  if (optimalPath.length < 2 || stepIndexInclusive < 0) return [];
  if (stepIndexInclusive >= totalSteps - 1) return optimalPath;
  return optimalPath.slice(0, Math.min(optimalPath.length, stepIndexInclusive + 2));
}

/**
 * Returns the partial polyline and interpolated head position at `ratio` in [0..1]
 * along total Euclidean arc length.
 */
export function samplePolylineByRatio(
  path: Point2D[],
  ratio: number
): { points: Point2D[]; head: Point2D | null } {
  if (path.length === 0) return { points: [], head: null };
  const clamped = Math.max(0, Math.min(1, ratio));
  if (path.length === 1 || clamped <= 0) {
    return { points: [path[0]], head: path[0] };
  }
  if (clamped >= 1) {
    return { points: path, head: path[path.length - 1] };
  }

  const segLengths: number[] = [];
  let totalLen = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const len = Math.hypot(path[i + 1].x - path[i].x, path[i + 1].z - path[i].z);
    segLengths.push(len);
    totalLen += len;
  }

  if (totalLen <= 0.0001) {
    return { points: [path[0]], head: path[0] };
  }

  const targetLen = totalLen * clamped;
  let accum = 0;
  const points: Point2D[] = [path[0]];

  for (let i = 0; i < segLengths.length; i++) {
    const segLen = segLengths[i];
    const nextPt = path[i + 1];
    if (accum + segLen >= targetLen) {
      const t = segLen > 0 ? (targetLen - accum) / segLen : 1;
      const head: Point2D = {
        x: path[i].x + (nextPt.x - path[i].x) * t,
        z: path[i].z + (nextPt.z - path[i].z) * t,
      };
      points.push(head);
      return { points, head };
    }
    points.push(nextPt);
    accum += segLen;
  }

  return { points: path, head: path[path.length - 1] };
}
