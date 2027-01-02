import type { NextFunction, Request, Response } from 'express';
import { readToken } from '../lib/token.js';

export interface AuthRequest extends Request {
  userId?: string;
  /** 'google' when this session was started with Google sign-in. */
  authProvider?: string;
  /** When this session was started, in seconds. */
  signedInAt?: number;
}

export function authenticate(request: AuthRequest, response: Response, next: NextFunction) {
  try {
    const session = readToken(request);
    if (!session) return response.status(401).json({ message: 'Sign in to continue.' });
    Object.assign(request, session);
  } catch {
    return response.status(401).json({ message: 'Your session has expired. Please sign in again.' });
  }
  return next();
}

/** Like authenticate, but lets guests through: sets userId only when a valid token is sent. */
export function optionalAuth(request: AuthRequest, _response: Response, next: NextFunction) {
  try {
    const session = readToken(request);
    if (session) request.userId = session.userId;
  } catch {
    // An expired token just means "guest" here.
  }
  return next();
}
