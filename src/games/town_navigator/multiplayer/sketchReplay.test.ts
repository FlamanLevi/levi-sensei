import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendTimelineSample,
  buildSyntheticBotTimeline,
  computeReplayTimeSpanMs,
  MAX_TIMELINE_PAIRS,
  sampleTimelineLength,
} from './sketchReplay';
import type { TownSketchSubmission } from './types';

test('appendTimelineSample throttles dense samples, updates same-ms values, and caps length', () => {
  let tl: number[] = [];
  tl = appendTimelineSample(tl, 500, 0);
  assert.deepEqual(tl, [500, 0]);

  // Ignored within minIntervalMs unless forced
  const ignored = appendTimelineSample(tl, 560, 10, 140, false);
  assert.equal(ignored.length, 2);

  // Same-ms updates length in place
  const updated = appendTimelineSample(tl, 500, 4.2);
  assert.deepEqual(updated, [500, 4.2]);

  // Forced append works inside interval
  tl = appendTimelineSample(tl, 560, 12.5, 140, true);
  assert.deepEqual(tl, [500, 0, 560, 12.5]);

  // Caps evenly at MAX_TIMELINE_PAIRS while preserving first and last pairs
  for (let i = 1; i <= 100; i++) {
    tl = appendTimelineSample(tl, 600 + i * 200, 12.5 + i * 2);
  }
  assert.equal(tl.length, MAX_TIMELINE_PAIRS * 2);
  assert.equal(tl[0], 500);
  assert.equal(tl[tl.length - 2], 600 + 100 * 200);
});

test('computeReplayTimeSpanMs uses latest drawTimeline timestamp or submittedAt fallback', () => {
  const subs: TownSketchSubmission[] = [
    {
      playerId: 'a',
      nickname: 'A',
      avatarColor: '#ef4444',
      roundIndex: 0,
      strokes: [],
      selectedBuildingId: null,
      submittedAt: 15000,
      drawTimeline: [1000, 0, 12500, 80],
    },
    {
      playerId: 'b',
      nickname: 'B',
      avatarColor: '#2563eb',
      roundIndex: 0,
      strokes: [],
      selectedBuildingId: null,
      submittedAt: 18400,
    },
  ];
  // 18400 - 1000 = 17400 > 12500
  assert.equal(computeReplayTimeSpanMs(subs, 1000), 17400);
  // Clamps floor to 1800ms
  assert.equal(computeReplayTimeSpanMs([], 1000), 1800);
});

test('sampleTimelineLength preserves pauses, rewind dips, exact end scaling, and fallback ramp', () => {
  // Pause between 2000–4000ms at length 40, rewind dip at 5000ms to 30, finish at 6000ms at 80
  const tl = [1000, 0, 2000, 40, 4000, 40, 5000, 30, 6000, 80];
  // Map raw 80 -> rendered 160 (2x scale)
  assert.equal(sampleTimelineLength(tl, 500, 160, 0, 6000), 0);
  assert.ok(Math.abs(sampleTimelineLength(tl, 1500, 160, 0, 6000) - 40) < 0.01);
  assert.ok(Math.abs(sampleTimelineLength(tl, 3000, 160, 0, 6000) - 80) < 0.01);
  assert.ok(Math.abs(sampleTimelineLength(tl, 5000, 160, 0, 6000) - 60) < 0.01);
  assert.equal(sampleTimelineLength(tl, 7000, 160, 0, 6000), 160);

  // Fallback linear ramp when no timeline is provided
  assert.equal(sampleTimelineLength(undefined, 1000, 100, 2000, 6000), 0);
  assert.ok(Math.abs(sampleTimelineLength(undefined, 4000, 100, 2000, 6000) - 50) < 0.01);
  assert.equal(sampleTimelineLength(undefined, 7000, 100, 2000, 6000), 100);
});

test('buildSyntheticBotTimeline generates monotonic timestamps ending at totalLen', () => {
  let seed = 42;
  const rng = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const tl = buildSyntheticBotTimeline(140, 1200, 8500, rng);
  assert.ok(tl.length >= 16);
  assert.equal(tl[0], 1200);
  assert.equal(tl[1], 0);
  assert.equal(tl[tl.length - 2], 8500);
  assert.equal(tl[tl.length - 1], 140);
  for (let i = 2; i < tl.length; i += 2) {
    assert.ok(tl[i] > tl[i - 2], 'Timestamps must strictly increase');
  }
});
