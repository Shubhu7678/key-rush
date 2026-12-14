import { describe, expect, it } from 'vitest';
import { addSample, buildChallengeRun, ghostProgress, type Sample } from './recording';

describe('run recording', () => {
  it('only records when the typed length changes', () => {
    const samples: Sample[] = [];
    addSample(samples, 100, 1);
    addSample(samples, 150, 1);
    addSample(samples, 200, 2);
    expect(samples).toEqual([[100, 1], [200, 2]]);
  });

  it('cuts a timed run back to the last whole word and ends the recording there', () => {
    const target = 'the quick brown fox jumps over the lazy dog again';
    const samples: Sample[] = Array.from({ length: 30 }, (_, index) => [(index + 1) * 200, index + 1]);
    const run = buildChallengeRun(target, 30, samples);
    expect(run?.passage).toBe('the quick brown fox jumps over');
    expect(run?.timeline[run.timeline.length - 1]).toEqual([6000, 30]);
    expect(run?.timeline[0]).toEqual([0, 0]);
  });

  it('refuses runs too short to race', () => {
    expect(buildChallengeRun('short text here', 10, [[500, 10]])).toBeNull();
  });

  it('replays the ghost smoothly between samples', () => {
    const timeline: Sample[] = [[0, 0], [1000, 10], [3000, 30]];
    expect(ghostProgress(timeline, 500)).toBe(5);
    expect(ghostProgress(timeline, 2000)).toBe(20);
    expect(ghostProgress(timeline, 9000)).toBe(30);
  });
});
