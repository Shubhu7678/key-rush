import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { ErrorReport } from '../models/ErrorReport.js';

/** Different problems kept at once. Past this the one that has been quiet longest makes room. */
const MOST = 100;

/** Error texts can quote what someone typed or a link they opened, so anything that could name a person is taken out. */
function withoutPersonal(text: string) {
  return text
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]')
    .replace(/mongodb(\+srv)?:\/\/\S+/gi, '[database]')
    .replace(/(\/(?:u|c|certificate|challenge|room)\/)[^/\s?#:)]+/g, '$1…')
    .replace(/(https?:\/\/[^\s?#)]+)[?#][^\s:)]*/g, '$1')
    .replace(/\b(eyJ[\w-]+\.[\w-]+\.[\w-]+|[a-f0-9]{24,}|[\w-]{40,})\b/g, '[id]');
}

interface Problem { source: 'app' | 'server'; message: string; place?: string; stack?: string; crashed?: boolean; device?: string; browser?: string }

/** Keeps a problem for the admin dashboard. Never throws: a failed report must not become a second problem. */
export async function keepError(problem: Problem) {
  try {
    if (mongoose.connection.readyState !== 1) return;
    const message = withoutPersonal(problem.message).slice(0, 300) || 'Unknown problem';
    const place = withoutPersonal(problem.place ?? '').slice(0, 120);
    const stack = withoutPersonal(problem.stack ?? '').slice(0, 1500);
    // Numbers differ from one time to the next ("took 312 ms"), and the page it happened on does not make it another problem.
    const _id = createHash('sha256').update([problem.source, message.replace(/\d+/g, '#'), problem.source === 'server' ? place : ''].join('|')).digest('hex').slice(0, 24);
    const now = new Date();
    const known = await ErrorReport.findOneAndUpdate(
      { _id },
      {
        $set: { source: problem.source, message, place, stack, lastAt: now, device: problem.device, browser: problem.browser, ...(problem.crashed ? { crashed: true } : {}) },
        $inc: { count: 1 },
        $setOnInsert: { firstAt: now },
      },
      { upsert: true, returnDocument: 'before' },
    ).select('_id').lean();
    if (known) return;
    const extra = await ErrorReport.find().sort({ lastAt: -1 }).skip(MOST).select('_id').lean();
    if (extra.length) await ErrorReport.deleteMany({ _id: { $in: extra.map((row) => row._id) } });
  } catch (error) {
    console.error('Keeping an error report failed:', error);
  }
}

/** For a problem on the server: the full text in the log, a short one on the dashboard. */
export function reportError(what: string, error: unknown) {
  console.error(`${what}:`, error);
  const reason = error instanceof Error ? error : new Error(String(error));
  return keepError({ source: 'server', message: `${what}: ${reason.message}`, stack: reason.stack });
}

/** MongoDB refused a second row with the same unique value. */
export const isDuplicate = (error: unknown) => (error as { code?: number }).code === 11000;
