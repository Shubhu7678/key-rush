import mongoose from 'mongoose';

/** Slower than this, answer time included, is written to the server log. */
const SLOW_MS = Number(process.env.SLOW_QUERY_MS) || 300;
let connecting: Promise<unknown> | null = null;
let watching = false;

/** Logs which collection was slow and for how long. Never what was asked for, because that can hold names and emails. */
function watchSlowQueries() {
  if (watching) return;
  watching = true;
  const client = mongoose.connection.getClient();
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
  if (mongoose.connection.readyState === 1) return;
  connecting ??= mongoose.connect(uri, {
    // Vercel can run many copies of this server, and MongoDB's free plan allows 500 connections in all.
    maxPoolSize: 10,
    maxIdleTimeMS: 60_000,
    // Say so quickly when the database cannot be reached, instead of leaving someone waiting for 30 seconds.
    serverSelectionTimeoutMS: 8_000,
    monitorCommands: true,
  }).then(watchSlowQueries);
  try {
    await connecting;
  } catch (error) {
    connecting = null;
    throw error;
  }
}
