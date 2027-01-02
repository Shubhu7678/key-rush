import type { NextFunction, Response } from 'express';
import type { AuthRequest } from '../middleware/authenticate.js';
import { User } from '../models/User.js';

const adminEmails = () => (process.env.ADMIN_EMAILS ?? 'shubhamaswal7678@gmail.com')
  .split(',').map((email) => email.trim().toLowerCase()).filter(Boolean);

/**
 * Goes by the address alone, however the person signed in. So nobody may get an account with an admin
 * address without proving they own it: sign-up refuses these when it cannot email a code.
 */
export function isAdmin(email: string) {
  return adminEmails().includes(email.toLowerCase());
}

export async function requireAdmin(request: AuthRequest, response: Response, next: NextFunction) {
  const user = await User.findById(request.userId).select('email').lean();
  if (!user || !isAdmin(user.email)) return response.status(403).json({ message: 'Admin access only.' });
  return next();
}
