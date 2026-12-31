import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';

export interface AuthRequest extends Request {
  userId?: string;
  /** 'google' when this session was started with Google sign-in. */
  authProvider?: string;
  /** When this session was started, in seconds. */
  signedInAt?: number;
}

export function authenticate(request: AuthRequest, response: Response, next: NextFunction) {
  const token = request.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!token) return response.status(401).json({ message: 'Sign in to continue.' });

  try {
    const secret = process.env.JWT_SECRET;
    if (!secret) throw new Error('JWT secret is not configured');
    const payload = jwt.verify(token, secret, { algorithms: ['HS256'] }) as jwt.JwtPayload;
    if (typeof payload.sub !== 'string') throw new Error('Invalid token subject');
    request.userId = payload.sub;
    request.authProvider = typeof payload.via === 'string' ? payload.via : undefined;
    request.signedInAt = payload.iat;
    return next();
  } catch {
    return response.status(401).json({ message: 'Your session has expired. Please sign in again.' });
  }
}

/** Like authenticate, but lets guests through: sets userId only when a valid token is sent. */
export function optionalAuth(request: AuthRequest, _response: Response, next: NextFunction) {
  const token = request.headers.authorization?.replace(/^Bearer\s+/i, '');
  const secret = process.env.JWT_SECRET;
  if (token && secret) {
    try {
      const payload = jwt.verify(token, secret, { algorithms: ['HS256'] }) as jwt.JwtPayload;
      if (typeof payload.sub === 'string') request.userId = payload.sub;
    } catch {
      // An expired token just means "guest" here.
    }
  }
  return next();
}
