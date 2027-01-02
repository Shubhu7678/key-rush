import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PracticeResult } from '../api';
import { KEPT, NOT_KEPT, saveRun, sendKeptRuns } from './unsavedRuns';

const login = (sub: string) => `x.${btoa(JSON.stringify({ sub, iat: 1 }))}.x`;
const run: PracticeResult = { lessonId: 'sentence-mode', mode: 'time', difficulty: 'easy', timeLimitSeconds: 15, wordCount: 0, quoteLength: 'short', includePunctuation: false, includeNumbers: false, wpm: 60, accuracy: 97, mistakes: 1, durationSeconds: 15 };
const answer = (status: number, body: object) => Promise.resolve(new Response(JSON.stringify(body), { status }));
const kept = () => JSON.parse(localStorage.getItem('keyrush-unsaved-runs') ?? '[]');
const store = new Map<string, string>();

describe('runs that could not be saved', () => {
  const server = vi.fn();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => { store.set(key, value); }, removeItem: (key: string) => { store.delete(key); } });
    server.mockReset();
    vi.stubGlobal('fetch', server);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('leaves nothing behind when the save works', async () => {
    server.mockImplementation(() => { expect(kept()).toHaveLength(1); return answer(201, { session: { wpm: 60 } }); });
    await saveRun(login('a'), run);
    expect(kept()).toEqual([]);
  });

  it('keeps the run when there is no connection or the server is down, and sends it later under the same id', async () => {
    server.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(saveRun(login('a'), run)).rejects.toThrow(KEPT);
    server.mockImplementationOnce(() => answer(503, {}));
    await expect(saveRun(login('a'), run)).rejects.toThrow(KEPT);
    const ids = kept().map((item: { id: string }) => item.id);
    expect(new Set(ids).size).toBe(2);
    server.mockImplementationOnce((_url, { body }) => {
      const sent = JSON.parse(body);
      expect(sent.late).toBe(true);
      expect(sent.runs.map((item: { runId: string }) => item.runId)).toEqual(ids);
      return answer(201, { imported: 2, settled: ids });
    });
    expect(await sendKeptRuns(login('a'))).toBe(2);
    expect(kept()).toEqual([]);
  });

  it('does not keep a run the server will never accept', async () => {
    server.mockImplementationOnce(() => answer(400, {}));
    await expect(saveRun(login('a'), run)).rejects.toThrow(NOT_KEPT);
    expect(kept()).toEqual([]);
  });

  it('never sends a run to somebody else’s account', async () => {
    server.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await saveRun(login('a'), run).catch(() => undefined);
    server.mockClear();
    expect(await sendKeptRuns(login('b'))).toBe(0);
    expect(server).not.toHaveBeenCalled();
    expect(kept()).toHaveLength(1);
  });

  it('holds on to a run another request is still busy with', async () => {
    server.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await saveRun(login('a'), run).catch(() => undefined);
    server.mockImplementationOnce(() => answer(201, { imported: 0, settled: [] }));
    expect(await sendKeptRuns(login('a'))).toBe(0);
    expect(kept()).toHaveLength(1);
  });

  it('leaves a save that is still on its way alone, until it is clear the tab is gone', async () => {
    store.set('keyrush-unsaved-runs', JSON.stringify([{ id: 'abcdefgh', owner: 'a', run, playedAt: new Date().toISOString() }]));
    await sendKeptRuns(login('a'));
    expect(server).not.toHaveBeenCalled();
    server.mockImplementationOnce(() => answer(201, { imported: 1, settled: ['abcdefgh'] }));
    expect(await sendKeptRuns(login('a'), Date.now() + 61_000)).toBe(1);
  });
});
