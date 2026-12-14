import type { NextFunction, Response } from 'express';
import type { AuthRequest } from '../middleware/authenticate.js';
import { User } from '../models/User.js';

const adminEmails = () => (process.env.ADMIN_EMAILS ?? 'shubhamaswal7678@gmail.com')
  .split(',').map((email) => email.trim().toLowerCase()).filter(Boolean);

/**
 * Sign-up doesn't verify email addresses, so an address alone proves nothing. Admin needs a session
 * that came through Google, which has checked that the person owns the address.
 */
export function isAdmin(email: string, provider: string | undefined) {
  return provider === 'google' && adminEmails().includes(email.toLowerCase());
}

export async function requireAdmin(request: AuthRequest, response: Response, next: NextFunction) {
  const user = await User.findById(request.userId).select('email').lean();
  if (!user || !isAdmin(user.email, request.authProvider)) return response.status(403).json({ message: 'Admin access only.' });
  return next();
}
