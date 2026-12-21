import type { Point2D } from '../navigationLogic';
import type { SketchGridLayout } from './sketchGridGenerator';
import { clampToBounds, decodeStrokePoints, type StrokeBounds } from './sketchUtils';
import type { TownSketchStroke } from './types';

export const ROUTE_PEN_WIDTH = 2.0;
export const MAX_FREEHAND_STROKES = 6;

const CORNER_GUARD_DIST = 3.2;

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

/** Generous enough for any multi-turn route + minor detours, stops full-map scribbling. */
export function getInkBudgetForLayout(layout: SketchGridLayout): number {
  return Math.round((layout.width + layout.height) * 1.9);
}

/** Total Euclidean length of a polyline. */
export function computePolylineLength(points: Point2D[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
  }
  return len;
}

/** Total Euclidean length across all encoded strokes. */
export function computeStrokesTotalLength(strokes: TownSketchStroke[]): number {
  let total = 0;
  for (const stroke of strokes) {
    total += computePolylineLength(decodeStrokePoints(stroke.points));
  }
  return total;
}

function getRoadSpan(layout: SketchGridLayout): {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
} {
  const minX = layout.roadXs[0] ?? 0;
  const maxX = layout.roadXs[layout.roadXs.length - 1] ?? layout.width;
  const minZ = layout.roadZs[0] ?? 0;
  const maxZ = layout.roadZs[layout.roadZs.length - 1] ?? layout.height;
  return { minX, maxX, minZ, maxZ };
}

/** Snaps any arbitrary world coordinate onto the nearest point on the road centerline union. */
export function snapPointToRoadGrid(pt: Point2D, layout: SketchGridLayout): Point2D {
  const { minX, maxX, minZ, maxZ } = getRoadSpan(layout);
  let bestPt: Point2D = { x: clampToBounds(pt.x, minX, maxX), z: layout.roadZs[0] ?? pt.z };
  let bestDistSq = Number.POSITIVE_INFINITY;

  for (const rz of layout.roadZs) {
    const cx = clampToBounds(pt.x, minX, maxX);
    const dx = pt.x - cx;
    const dz = pt.z - rz;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestPt = { x: cx, z: rz };
    }
  }

  for (const rx of layout.roadXs) {
    const cz = clampToBounds(pt.z, minZ, maxZ);
    const dx = pt.x - rx;
    const dz = pt.z - cz;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestPt = { x: rx, z: cz };
    }
  }

  return bestPt;
}

/**
 * Collapses consecutive duplicates and strictly collinear intermediate points along the same
 * monotonic horizontal or vertical road run, preserving turns and 180-degree reversals.
 */
export function simplifyCollinearRoadPath(points: Point2D[], eps = 0.25): Point2D[] {
  if (points.length <= 1) return points.map((p) => ({ x: p.x, z: p.z }));

  const deduped: Point2D[] = [{ x: points[0].x, z: points[0].z }];
  for (let i = 1; i < points.length; i++) {
    const prev = deduped[deduped.length - 1];
    const curr = points[i];
    if (Math.hypot(curr.x - prev.x, curr.z - prev.z) >= 0.15) {
      deduped.push({ x: curr.x, z: curr.z });
    }
  }
  if (deduped.length <= 2) return deduped;

  const out: Point2D[] = [deduped[0]];
  for (let i = 1; i < deduped.length - 1; i++) {
    const a = out[out.length - 1];
    const b = deduped[i];
    const c = deduped[i + 1];

    const sameH = Math.abs(a.z - b.z) <= eps && Math.abs(b.z - c.z) <= eps;
    const sameV = Math.abs(a.x - b.x) <= eps && Math.abs(b.x - c.x) <= eps;

    if (sameH) {
      const d1 = b.x - a.x;
      const d2 = c.x - b.x;
      // Keep 180-degree reversals; drop strictly monotonic intermediates.
      if (d1 * d2 >= -1e-6) continue;
    } else if (sameV) {
      const d1 = b.z - a.z;
      const d2 = c.z - b.z;
      if (d1 * d2 >= -1e-6) continue;
    }

    out.push(b);
  }
  out.push(deduped[deduped.length - 1]);
  return out;
}

/**
 * Encodes a road-snapped polyline with corner-guard points around each bend (no RDP)
 * so quadratic-Bezier rendering in `buildSmoothSvgPath` stays dead-straight down street
 * centerlines with crisp rounded turns inside intersections.
 */
export function encodeRoadTracePoints(points: Point2D[], bounds: StrokeBounds): number[] {
  const simplified = simplifyCollinearRoadPath(points);
  if (simplified.length === 0) return [];

  const guarded: Point2D[] = [simplified[0]];
  for (let i = 1; i < simplified.length - 1; i++) {
    const prev = simplified[i - 1];
    const curr = simplified[i];
    const next = simplified[i + 1];

    const dx1 = curr.x - prev.x;
    const dz1 = curr.z - prev.z;
    const len1 = Math.hypot(dx1, dz1);

    const dx2 = next.x - curr.x;
    const dz2 = next.z - curr.z;
    const len2 = Math.hypot(dx2, dz2);

    if (len1 > 0.2 && len2 > 0.2) {
      const g1 = Math.min(CORNER_GUARD_DIST, len1 * 0.45);
      const g2 = Math.min(CORNER_GUARD_DIST, len2 * 0.45);
      guarded.push(
        { x: curr.x - (dx1 / len1) * g1, z: curr.z - (dz1 / len1) * g1 },
        curr,
        { x: curr.x + (dx2 / len2) * g2, z: curr.z + (dz2 / len2) * g2 }
      );
    } else {
      guarded.push(curr);
    }
  }
  if (simplified.length >= 2) {
    guarded.push(simplified[simplified.length - 1]);
  }

  const flat: number[] = [];
  for (const pt of guarded) {
    flat.push(
      round1(clampToBounds(pt.x, bounds.minX, bounds.maxX)),
      round1(clampToBounds(pt.z, bounds.minZ, bounds.maxZ))
    );
  }
  return flat;
}

function projectOntoSegment(
  p: Point2D,
  a: Point2D,
  b: Point2D
): { x: number; z: number; t: number; perp: number } {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) {
    return { x: a.x, z: a.z, t: 0, perp: Math.hypot(p.x - a.x, p.z - a.z) };
  }
  const rawT = ((p.x - a.x) * dx + (p.z - a.z) * dz) / lenSq;
  const t = Math.max(0, Math.min(1, rawT));
  const x = a.x + t * dx;
  const z = a.z + t * dz;
  return { x, z, t, perp: Math.hypot(p.x - x, p.z - z) };
}

/**
 * Truncates an existing road path to the closest point on the most recent segment within
 * `hitRadius`. Returns null if the target point is not close enough to the path.
 */
export function truncateRoadPathToPoint(
  path: Point2D[],
  target: Point2D,
  hitRadius: number
): Point2D[] | null {
  if (path.length < 2) return null;
  for (let i = path.length - 2; i >= 0; i--) {
    const proj = projectOntoSegment(target, path[i], path[i + 1]);
    if (proj.perp <= hitRadius) {
      const next = path.slice(0, i + 1).map((p) => ({ x: p.x, z: p.z }));
      next.push({ x: proj.x, z: proj.z });
      return simplifyCollinearRoadPath(next);
    }
  }
  return null;
}

function findRoadIndex(values: number[], coord: number, tol = 0.4): number | null {
  let bestIdx: number | null = null;
  let bestDiff = tol;
  for (let i = 0; i < values.length; i++) {
    const diff = Math.abs(values[i] - coord);
    if (diff <= bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function findFirstCrossedCoord(coords: number[], from: number, to: number): number | null {
  if (Math.abs(to - from) < 0.05) return null;
  const movingPos = to > from;
  let best: number | null = null;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const c of coords) {
    const between = movingPos ? c > from + 0.25 && c <= to + 0.05 : c < from - 0.25 && c >= to - 0.05;
    if (between) {
      const d = Math.abs(c - from);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
  }
  return best;
}

function findNearestCoordWithin(coords: number[], ref: number, maxDist: number): number | null {
  let best: number | null = null;
  let bestDist = maxDist;
  for (const c of coords) {
    const d = Math.abs(c - ref);
    if (d <= bestDist) {
      bestDist = d;
      best = c;
    }
  }
  return best;
}

/**
 * Advances or automatically rewinds a street-locked route toward the user's pointer.
 * Guarantees every vertex lies strictly on the layout's road centerlines and respects `maxLength`.
 */
export function advanceRoadTracePath(
  path: Point2D[],
  pointer: Point2D,
  layout: SketchGridLayout,
  maxLength: number
): { points: Point2D[]; hitLimit: boolean } {
  if (path.length === 0) {
    return { points: [snapPointToRoadGrid(pointer, layout)], hitLimit: false };
  }

  const out: Point2D[] = path.map((p) => ({ x: p.x, z: p.z }));

  // 1. Automatic Backtrack / Rewind (up to 6 segments per move so corner drags undo smoothly)
  let rewound = false;
  for (let iter = 0; iter < 6 && out.length >= 2; iter++) {
    const a = out[out.length - 2];
    const b = out[out.length - 1];
    const proj = projectOntoSegment(pointer, a, b);
    const distA = Math.hypot(pointer.x - a.x, pointer.z - a.z);
    const distB = Math.hypot(pointer.x - b.x, pointer.z - b.z);

    if (proj.t < 0.85 && proj.perp < layout.streetW * 1.15 && distA < distB) {
      rewound = true;
      if (proj.t <= 0.08) {
        out.pop();
        continue;
      }
      out[out.length - 1] = { x: proj.x, z: proj.z };
      return { points: simplifyCollinearRoadPath(out), hitLimit: false };
    }

    // Corner-cut rewind: dragging diagonally across a corner back onto the previous leg
    if (out.length >= 3) {
      const prevA = out[out.length - 3];
      const prevB = out[out.length - 2];
      const prevProj = projectOntoSegment(pointer, prevA, prevB);
      if (prevProj.perp < layout.streetW * 1.15 && prevProj.t < 0.92 && prevProj.perp < proj.perp) {
        out.pop();
        rewound = true;
        if (prevProj.t <= 0.08) {
          out.pop();
          continue;
        }
        out[out.length - 1] = { x: prevProj.x, z: prevProj.z };
        return { points: simplifyCollinearRoadPath(out), hitLimit: false };
      }
    }
    break;
  }

  if (rewound) {
    return { points: simplifyCollinearRoadPath(out), hitLimit: false };
  }

  // 2. Forward Advancement along the street grid (up to 2 hops so fast corner drags turn cleanly)
  const { minX, maxX, minZ, maxZ } = getRoadSpan(layout);
  const targetX = clampToBounds(pointer.x, minX, maxX);
  const targetZ = clampToBounds(pointer.z, minZ, maxZ);

  let currentLen = computePolylineLength(out);
  let hitLimit = false;

  for (let hop = 0; hop < 2; hop++) {
    let tip = out[out.length - 1];
    if (Math.hypot(pointer.x - tip.x, pointer.z - tip.z) < 1.0 &&
        Math.hypot(targetX - tip.x, targetZ - tip.z) < 1.0) {
      break;
    }

    let onH = findRoadIndex(layout.roadZs, tip.z);
    let onV = findRoadIndex(layout.roadXs, tip.x);
    if (onH === null && onV === null) {
      tip = snapPointToRoadGrid(tip, layout);
      out[out.length - 1] = tip;
      onH = findRoadIndex(layout.roadZs, tip.z);
      onV = findRoadIndex(layout.roadXs, tip.x);
    }

    let candidate: Point2D | null = null;
    const dx = targetX - tip.x;
    const dz = targetZ - tip.z;
    const absX = Math.abs(dx);
    const absZ = Math.abs(dz);

    if (onH !== null && onV !== null) {
      const roadZ = layout.roadZs[onH];
      const roadX = layout.roadXs[onV];

      if (absX >= absZ && absX > 0.3) {
        const crossedX =
          absZ > layout.streetW * 0.65
            ? findFirstCrossedCoord(layout.roadXs, roadX, targetX)
            : null;
        candidate = { x: crossedX ?? targetX, z: roadZ };
      } else if (absZ > 0.3) {
        const crossedZ =
          absX > layout.streetW * 0.65
            ? findFirstCrossedCoord(layout.roadZs, roadZ, targetZ)
            : null;
        candidate = { x: roadX, z: crossedZ ?? targetZ };
      }
    } else if (onH !== null) {
      const roadZ = layout.roadZs[onH];
      const wantTurn = absZ > layout.streetW * 0.45;
      const crossedX = wantTurn ? findFirstCrossedCoord(layout.roadXs, tip.x, targetX) : null;
      const nearbyCornerX =
        wantTurn && absZ > layout.streetW * 0.55
          ? findNearestCoordWithin(layout.roadXs, tip.x, layout.streetW * 0.75)
          : null;

      if (crossedX !== null) {
        candidate = { x: crossedX, z: roadZ };
      } else if (nearbyCornerX !== null && Math.abs(nearbyCornerX - tip.x) > 0.15) {
        candidate = { x: nearbyCornerX, z: roadZ };
      } else if (absX > 0.3) {
        candidate = { x: targetX, z: roadZ };
      }
    } else if (onV !== null) {
      const roadX = layout.roadXs[onV];
      const wantTurn = absX > layout.streetW * 0.45;
      const crossedZ = wantTurn ? findFirstCrossedCoord(layout.roadZs, tip.z, targetZ) : null;
      const nearbyCornerZ =
        wantTurn && absX > layout.streetW * 0.55
          ? findNearestCoordWithin(layout.roadZs, tip.z, layout.streetW * 0.75)
          : null;

      if (crossedZ !== null) {
        candidate = { x: roadX, z: crossedZ };
      } else if (nearbyCornerZ !== null && Math.abs(nearbyCornerZ - tip.z) > 0.15) {
        candidate = { x: roadX, z: nearbyCornerZ };
      } else if (absZ > 0.3) {
        candidate = { x: roadX, z: targetZ };
      }
    }

    if (!candidate) break;
    const segLen = Math.hypot(candidate.x - tip.x, candidate.z - tip.z);
    if (segLen < 0.25) break;

    // 3. Enforce maxLength ink budget
    const remaining = maxLength - currentLen;
    if (segLen > remaining) {
      if (remaining > 0.3) {
        const ratio = remaining / segLen;
        out.push({
          x: tip.x + (candidate.x - tip.x) * ratio,
          z: tip.z + (candidate.z - tip.z) * ratio,
        });
        currentLen = maxLength;
      }
      hitLimit = true;
      break;
    }

    out.push(candidate);
    currentLen += segLen;
  }

  return { points: simplifyCollinearRoadPath(out), hitLimit };
}
