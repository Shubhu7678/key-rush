import mongoose from 'mongoose';
import { steady } from './steady.js';

/** Slower than this, answer time included, is written to the server log. */
const SLOW_MS = Number(process.env.SLOW_QUERY_MS) || 300;
let connecting: Promise<unknown> | null = null;
/** After a failed try, everyone who asks in the next few seconds is told at once instead of waiting 8 seconds each. */
const database = steady('The database', { after: 1, restMs: 5_000 });
let watching = false;
/** No database server answers any more, although we were connected. The driver keeps looking for one. */
let lost = false;
let asking: Promise<unknown> | null = null;
/** Enough to find the database again after Vercel has paused this server for a while. */
const FIND_MS = 5_000;

/** One request looks whether the database is back, and everyone who comes meanwhile waits for that same answer. */
function findAgain() {
  asking ??= database.run(() => {
    let timer: NodeJS.Timeout;
    return Promise.race([
      mongoose.connection.getClient().db().command({ ping: 1 }),
      new Promise((_done, fail) => { timer = setTimeout(() => fail(new Error('The database does not answer')), FIND_MS); }),
    ]).finally(() => clearTimeout(timer));
  }, () => true).finally(() => { asking = null; });
  return asking;
}

/** Logs which collection was slow and for how long. Never what was asked for, because that can hold names and emails. */
function watchSlowQueries() {
  if (watching) return;
  watching = true;
  const client = mongoose.connection.getClient();
  // Choosing a new main server takes a few seconds and leaves the others answering, so that does not count.
  client.on('topologyDescriptionChanged', (event) => { lost = [...event.newDescription.servers.values()].every((server) => server.type === 'Unknown'); });
  const asked = new Map<string, string>();
  const idOf = (event: { address: string; requestId: number }) => `${event.address}:${event.requestId}`;
  client.on('commandStarted', (event) => {
    const target = event.command[event.commandName];
    if (typeof target === 'string') asked.set(idOf(event), target);
  });
  const ended = (event: { address: string; requestId: number; commandName: string; duration: number }) => {
    const id = idOf(event);
    const collection = asked.get(id);
    asked.delete(id);
    if (collection && event.duration >= SLOW_MS) console.warn(`SLOW QUERY: ${event.commandName} on ${collection} took ${Math.round(event.duration)} ms`);
  };
  client.on('commandSucceeded', ended);
  client.on('commandFailed', ended);
}

/** Connects once and keeps the connections open for every later request this server handles. */
export async function connectDatabase(uri: string) {
  // After the first time the driver reconnects by itself, so a lost connection is only looked at.
  if (watching) {
    if (lost || mongoose.connection.readyState !== 1) await findAgain();
    return;
  }
  connecting ??= database.run(() => mongoose.connect(uri, {
    // Vercel can run many copies of this server, and MongoDB's free plan allows 500 connections in all.
    maxPoolSize: 10,
    maxIdleTimeMS: 60_000,
    // Say so quickly when the database cannot be reached, instead of leaving someone waiting for 30 seconds.
    serverSelectionTimeoutMS: 8_000,
    monitorCommands: true,
  }), () => true).then(watchSlowQueries);
  try {
    await connecting;
  } catch (error) {
    connecting = null;
    throw error;
  }
}
