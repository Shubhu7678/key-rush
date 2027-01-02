import { describe, expect, it, vi } from 'vitest';
import { fetchPage, pageAt } from './pages';

const file = { default: () => null };

describe('fetching a page when it is needed', () => {
  it('tries once more after a short failure', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue(file);
    const updated = vi.fn();
    expect(await fetchPage(load, updated, vi.fn(), 0)).toBe(file);
    expect(updated).not.toHaveBeenCalled();
  });
  it('starts the app again only when there is a newer version', async () => {
    const load = vi.fn().mockRejectedValue(new Error('x'));
    const reload = vi.fn();
    void fetchPage(load, async () => true, reload, 0);
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    const shown = await fetchPage(load, async () => false, reload, 0);
    expect(shown).not.toBe(file);
    await fetchPage(load, async () => { throw new Error('offline'); }, reload, 0);
    expect(reload).toHaveBeenCalledTimes(1);
  });
  it('knows which file an address needs', () => {
    expect(pageAt('/u/asha')).toBe('profile');
    expect(pageAt('/room')).toBe('room');
    expect(pageAt('/league')).toBe('league');
    expect(pageAt('/leaderboard')).toBe('leaderboard');
    for (const path of ['/', '/learn', '/login', '/nothing']) expect(pageAt(path)).toBeNull();
  });
});
