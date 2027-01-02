import type { Request } from 'express';
import jwt from 'jsonwebtoken';

/** A login is renewed at most once a day, so eight days always leaves seven full days to come back. */
const LOGIN_DAYS = 8;
export const RENEW_AFTER_SECONDS = 24 * 60 * 60;

export function issueToken(userId: string, via: 'password' | 'google' = 'password') {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is not configured');
  return jwt.sign({ via }, secret, { subject: userId, expiresIn: `${LOGIN_DAYS}d` });
}

/** What the request's token says, or null without one. Throws when the token is not valid. */
export function readToken(request: Request) {
  const token = request.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT secret is not configured');
  const { sub, via, iat } = jwt.verify(token, secret, { algorithms: ['HS256'] }) as jwt.JwtPayload;
  if (typeof sub !== 'string') throw new Error('Invalid token subject');
  return { userId: sub, authProvider: typeof via === 'string' ? via : undefined, signedInAt: iat };
}
