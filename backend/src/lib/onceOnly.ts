import { SavedRun } from '../models/SavedRun.js';
import { isDuplicate } from './errors.js';

/** A save that has not finished after this long never will. */
const GIVEN_UP_MS = 60_000;
const RUN_ID = /^[\w-]{8,64}$/;

/**
 * Does `save` for a run id only once, however often it is sent. 'done' means it was saved before,
 * 'busy' that another request is saving it right now. Without an id it is simply saved.
 */
export async function onceOnly<T>(userId: string, runId: unknown, save: () => Promise<T>): Promise<T | 'done' | 'busy'> {
  if (typeof runId !== 'string' || !RUN_ID.test(runId)) return save();
  const _id = `${userId}:${runId}`;
  try {
    await SavedRun.create({ _id, at: new Date() });
  } catch (error) {
    if (!isDuplicate(error)) throw error;
    const mine = await SavedRun.findOneAndUpdate({ _id, saved: false, at: { $lt: new Date(Date.now() - GIVEN_UP_MS) } }, { $set: { at: new Date() } });
    if (!mine) return await SavedRun.exists({ _id, saved: true }) ? 'done' : 'busy';
  }
  try {
    const result = await save();
    await SavedRun.updateOne({ _id }, { $set: { saved: true } });
    return result;
  } catch (error) {
    // Nothing was saved, so the next try may.
    await SavedRun.deleteOne({ _id, saved: false }).catch(() => undefined);
    throw error;
  }
}
