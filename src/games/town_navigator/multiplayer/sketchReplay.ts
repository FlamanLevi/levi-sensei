import type { TownSketchSubmission } from './types';

export const REPLAY_TARGET_DURATION_MS = 5000;
export const MAX_TIMELINE_PAIRS = 60;

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

/**
 * Appends a [elapsedMs, cumulativeLength] sample to a flat replay timeline array.
 * Throttles dense drag samples by `minIntervalMs` and downsamples evenly beyond `MAX_TIMELINE_PAIRS`.
 */
export function appendTimelineSample(
  timeline: number[],
  elapsedMs: number,
  cumLen: number,
  minIntervalMs = 140,
  force = false
): number[] {
  const t = Math.max(0, Math.round(elapsedMs));
  const len = Math.max(0, round1(cumLen));

  if (timeline.length === 0) {
    return [t, len];
  }

  const next = timeline.slice();
  const lastIdx = next.length - 2;
  const lastT = next[lastIdx];

  if (t <= lastT) {
    // Keep monotonic timestamps; update length in place for same-tick writes
    next[lastIdx + 1] = len;
    return next;
  }

  if (!force && t - lastT < minIntervalMs) {
    return timeline;
  }

  next.push(t, len);

  const pairCount = next.length / 2;
  if (pairCount <= MAX_TIMELINE_PAIRS) {
    return next;
  }

  // Downsample evenly while always preserving first and last pairs
  const sampled: number[] = [];
  const lastPair = pairCount - 1;
  for (let i = 0; i < MAX_TIMELINE_PAIRS; i++) {
    const srcPair = Math.round((i * lastPair) / (MAX_TIMELINE_PAIRS - 1));
    sampled.push(next[srcPair * 2], next[srcPair * 2 + 1]);
  }
  return sampled;
}

/**
 * Computes the total elapsed time span (ms) covered by all student submissions in a round,
 * clamped to `[1800, 120000]` so instant replay pacing always stays crisp.
 */
export function computeReplayTimeSpanMs(
  submissions: TownSketchSubmission[],
  roundStartedAt: number
): number {
  let maxMs = 0;
  for (const s of submissions) {
    const tl = s.drawTimeline;
    if (Array.isArray(tl) && tl.length >= 2) {
      const lastT = tl[tl.length - 2];
      if (Number.isFinite(lastT) && lastT > maxMs) {
        maxMs = lastT;
      }
    } else if (s.submittedAt > roundStartedAt) {
      const elapsed = s.submittedAt - roundStartedAt;
      if (elapsed > maxMs) maxMs = elapsed;
    }
  }
  return Math.max(1800, Math.min(120000, Math.round(maxMs)));
}

/**
 * Samples the visible SVG stroke length at elapsed time `tMs` using a student's recorded
 * `[t0, len0, t1, len1, ...]` timeline (preserving pauses and rewind dips), scaled to match
 * the exact rendered `totalSvgLength`. Falls back to a linear `[fallbackStartMs, fallbackEndMs]` ramp.
 */
export function sampleTimelineLength(
  timeline: number[] | undefined,
  tMs: number,
  totalSvgLength: number,
  fallbackStartMs: number,
  fallbackEndMs: number
): number {
  if (totalSvgLength <= 0) return 0;

  if (Array.isArray(timeline) && timeline.length >= 4) {
    const pairCount = Math.floor(timeline.length / 2);
    const t0 = timeline[0];
    const tLast = timeline[(pairCount - 1) * 2];
    const lLast = timeline[(pairCount - 1) * 2 + 1];

    let maxLen = lLast;
    for (let i = 0; i < pairCount; i++) {
      const l = timeline[i * 2 + 1];
      if (l > maxLen) maxLen = l;
    }
    const refMax = lLast > 0.1 ? lLast : maxLen;
    if (refMax <= 0.1) return tMs >= tLast ? totalSvgLength : 0;

    if (tMs <= t0) return tMs < t0 ? 0 : Math.max(0, Math.min(totalSvgLength, (timeline[1] / refMax) * totalSvgLength));
    if (tMs >= tLast) return totalSvgLength;

    for (let i = 0; i < pairCount - 1; i++) {
      const ta = timeline[i * 2];
      const la = timeline[i * 2 + 1];
      const tb = timeline[(i + 1) * 2];
      const lb = timeline[(i + 1) * 2 + 1];
      if (tMs >= ta && tMs <= tb) {
        const span = tb - ta;
        const rawLen = span <= 1e-6 ? lb : la + ((lb - la) * (tMs - ta)) / span;
        return Math.max(0, Math.min(totalSvgLength, (rawLen / refMax) * totalSvgLength));
      }
    }
    return totalSvgLength;
  }

  // Fallback linear ramp when no per-sample timeline was recorded
  const span = Math.max(250, fallbackEndMs - fallbackStartMs);
  if (tMs <= fallbackStartMs) return 0;
  if (tMs >= fallbackStartMs + span) return totalSvgLength;
  return ((tMs - fallbackStartMs) / span) * totalSvgLength;
}

/**
 * Generates a realistic multi-step bot drawing timeline with 1–2 short listening pauses
 * so solo classroom tests preview authentic staggered multi-student replays.
 */
export function buildSyntheticBotTimeline(
  totalLen: number,
  startDelayMs: number,
  finishDelayMs: number,
  rng: () => number
): number[] {
  const safeLen = Math.max(1, round1(totalLen));
  const safeStart = Math.max(0, Math.round(startDelayMs));
  const safeEnd = Math.max(safeStart + 900, Math.round(finishDelayMs));
  const totalSpan = safeEnd - safeStart;

  const steps = 11;
  const pauseIdxA = 3 + Math.floor(rng() * 2); // ~step 3–4
  const pauseIdxB = 7 + Math.floor(rng() * 2); // ~step 7–8

  const out: number[] = [safeStart, 0];
  let progress = 0;
  for (let i = 1; i < steps; i++) {
    const t = Math.round(safeStart + (i / steps) * totalSpan);
    if (i === pauseIdxA || i === pauseIdxB) {
      // Short listening pause between steps
      out.push(t, round1(progress * safeLen));
    } else {
      const remainingSteps = steps - i;
      const idealNext = (i / steps);
      progress = Math.min(
        0.96,
        Math.max(progress + 0.04, idealNext + (rng() - 0.5) * (0.3 / remainingSteps))
      );
      out.push(t, round1(progress * safeLen));
    }
  }
  out.push(safeEnd, safeLen);
  return out;
}
