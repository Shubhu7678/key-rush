import { createHash } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

const hitSchema = new mongoose.Schema({ _id: String, count: Number, expiresAt: Date });
hitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // MongoDB deletes old counters
const Hit = mongoose.model('RateHit', hitSchema);

const hashed = (text: string) => createHash('sha256').update(text).digest('hex');

/** Counts by account email, so switching IP address does not give more guesses. Hashed to keep addresses out of the counters. */
export function byEmail(request: Request) {
  const email: unknown = request.body?.email;
  if (typeof email !== 'string' || !email.trim()) return null;
  return hashed(email.trim().toLowerCase());
}

/**
 * Counts signed-in people by account and guests by IP address. A school or office shares one address, so counting
 * everybody there together would block a whole class. Only a token this server signed counts as an account.
 * Hashed so no account id stays behind in the counters.
 */
export function byPerson(request: Request) {
  const account = accountOf(request);
  return account ? `user-${hashed(account)}` : request.ip;
}

/** The signed-in account this request comes from, or null for a guest. */
export function accountOf(request: Request) {
  const token = request.headers.authorization?.replace(/^Bearer\s+/i, '');
  const secret = process.env.JWT_SECRET;
  if (token && secret) {
    try {
      const { sub } = jwt.verify(token, secret, { algorithms: ['HS256'] }) as jwt.JwtPayload;
      if (typeof sub === 'string') return sub;
    } catch {
      // An expired or made-up token counts as a guest.
    }
  }
  return null;
}

/** Caps requests per visitor (IP, unless keyOf says otherwise) in each time window. Counted in MongoDB so every server instance shares the total. */
export function rateLimit(name: string, max: number, minutes: number, keyOf: (request: Request) => string | null | undefined = (request) => request.ip) {
  const windowMs = minutes * 60_000;
  // Whoever is over the limit is refused from memory until it resets, so a flood does not become a flood of database writes.
  const refused = new Set<string>();
  let refusedSlot = 0;
  return async (request: Request, response: Response, next: NextFunction) => {
    const key = keyOf(request);
    if (key === null) return next(); // nothing to count by; the route rejects the request itself
    const slot = Math.floor(Date.now() / windowMs);
    const resetsAt = (slot + 1) * windowMs;
    const refuse = () => {
      response.set('Retry-After', String(Math.ceil((resetsAt - Date.now()) / 1000)));
      response.status(429).json({ message: 'Too many attempts. Please wait a few minutes.' });
    };
    if (slot !== refusedSlot) { refusedSlot = slot; refused.clear(); }
    if (refused.has(String(key))) return refuse();
    try {
      const hit = await Hit.findByIdAndUpdate(
        `${name}:${key}:${slot}`,
        { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(resetsAt) } },
        { upsert: true, returnDocument: 'after' },
      );
      if (hit.count! > max) {
        if (slot === refusedSlot) refused.add(String(key));
        return refuse();
      }
    } catch (error) {
      console.error('Rate limit check failed:', error); // a counter problem must not lock everyone out
    }
    next();
  };
}

/**
 * A cheap cap kept in this server's memory, for routes called so often that a database write per call would cost
 * more than it saves. Each server instance counts on its own, so it stops floods rather than enforcing an exact total.
 */
export function memoryLimit(max: number, minutes: number, keyOf: (request: Request) => string | undefined = (request) => request.ip) {
  const windowMs = minutes * 60_000;
  const hits = new Map<string, number>();
  let slot = 0;
  return (request: Request, response: Response, next: NextFunction) => {
    const current = Math.floor(Date.now() / windowMs);
    if (current !== slot) { slot = current; hits.clear(); }
    const key = keyOf(request) ?? '';
    const count = (hits.get(key) ?? 0) + 1;
    hits.set(key, count);
    if (count <= max) return next();
    response.set('Retry-After', String(Math.ceil(((slot + 1) * windowMs - Date.now()) / 1000)));
    response.status(429).json({ message: 'Too many requests. Please slow down.' });
  };
}
