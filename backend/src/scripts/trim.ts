/**
 * Keeps only each player's newest runs. Without --delete it builds and checks the totals and deletes nothing.
 *
 *   npm run trim -w backend              (check)
 *   npm run trim -w backend -- --delete  (back up, then delete)
 */
import 'dotenv/config';
import { appendFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import mongoose from 'mongoose';
import { totalsFrom, type Run } from '../lib/totals.js';
import { KEPT_RUNS, TRIM_SETTING, trimRuns } from '../lib/totalsStore.js';
import { PracticeSession } from '../models/PracticeSession.js';
import { Setting, Totals } from '../models/Totals.js';

const remove = process.argv.includes('--delete');
if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is missing.');
await mongoose.connect(process.env.MONGODB_URI);
console.log(`Database: ${mongoose.connection.name} on ${mongoose.connection.host}`);

const trimming = Boolean(await Setting.exists({ _id: TRIM_SETTING }));
const players = await PracticeSession.distinct('userId');
const problems: string[] = [];
let extra = 0;

for (const userId of players) {
  const runs = await PracticeSession.find({ userId }).lean() as unknown as Run[];
  extra += Math.max(0, runs.length - KEPT_RUNS);
  // Once runs have been deleted the totals are the only full record, so they are never rebuilt.
  if (!trimming) await Totals.updateOne({ userId }, { $set: { data: totalsFrom(runs) }, $inc: { version: 1 } }, { upsert: true });
  const data = (await Totals.findOne({ userId }).lean())?.data;
  const xp = runs.reduce((total, run) => total + (run.xpEarned ?? 0), 0);
  const best = Math.max(0, ...runs.map((run) => run.wpm));
  const enough = data && (trimming
    ? data.runs >= runs.length && data.xp >= xp && data.bestWpm >= best
    : data.runs === runs.length && data.xp === xp && data.bestWpm === best);
  if (!enough) problems.push(String(userId));
  else console.log(`  ${userId}: ${data.runs} tests, best ${data.bestWpm}, ${data.xp} XP, ${runs.length} runs saved`);
}

console.log(`${players.length} players. ${extra} runs are older than each player's newest ${KEPT_RUNS}.`);

if (problems.length) {
  console.error(`Totals do not match the saved runs for: ${problems.join(', ')}. Nothing was deleted.`);
  process.exitCode = 1;
} else if (!remove) {
  console.log('Check only: nothing was deleted. Run again with --delete to delete them.');
} else {
  const file = resolve(`runs-backup-${Date.now()}.jsonl`);
  writeFileSync(file, '', { mode: 0o600 });
  for await (const run of PracticeSession.find().lean().cursor()) appendFileSync(file, `${mongoose.mongo.BSON.EJSON.stringify(run)}\n`);
  console.log(`All runs backed up to ${file}`);
  await Setting.updateOne({ _id: TRIM_SETTING }, {}, { upsert: true });
  let deleted = 0;
  for (const userId of players) deleted += await trimRuns(userId as mongoose.Types.ObjectId);
  console.log(`Deleted ${deleted} runs. From now on only the newest ${KEPT_RUNS} per player are kept.`);
}

await mongoose.disconnect();
