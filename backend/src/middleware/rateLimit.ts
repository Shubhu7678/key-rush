import { createHash } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';

const hitSchema = new mongoose.Schema({ _id: String, count: Number, expiresAt: Date });
hitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // MongoDB deletes old counters
const Hit = mongoose.model('RateHit', hitSchema);

/** Counts by account email, so switching IP address does not give more guesses. Hashed to keep addresses out of the counters. */
export function byEmail(request: Request) {
  const email: unknown = request.body?.email;
  if (typeof email !== 'string' || !email.trim()) return null;
  return createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
}

/** Caps requests per visitor (IP, unless keyOf says otherwise) in each time window. Counted in MongoDB so every server instance shares the total. */
export function rateLimit(name: string, max: number, minutes: number, keyOf: (request: Request) => string | null | undefined = (request) => request.ip) {
  const windowMs = minutes * 60_000;
  return async (request: Request, response: Response, next: NextFunction) => {
    const key = keyOf(request);
    if (key === null) return next(); // nothing to count by; the route rejects the request itself
    const slot = Math.floor(Date.now() / windowMs);
    const resetsAt = (slot + 1) * windowMs;
    try {
      const hit = await Hit.findByIdAndUpdate(
        `${name}:${key}:${slot}`,
        { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(resetsAt) } },
        { upsert: true, new: true },
      );
      if (hit.count! > max) {
        response.set('Retry-After', String(Math.ceil((resetsAt - Date.now()) / 1000)));
        response.status(429).json({ message: 'Too many attempts. Please wait a few minutes.' });
        return;
      }
    } catch (error) {
      console.error('Rate limit check failed:', error); // a counter problem must not lock everyone out
    }
    next();
  };
}
