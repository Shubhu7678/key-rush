import { forgetTables } from './totalsStore.js';
import type mongoose from 'mongoose';
import { ActivityLog } from '../models/ActivityLog.js';
import { ApiUsage } from '../models/ApiUsage.js';
import { Certificate } from '../models/Certificate.js';
import { Challenge } from '../models/Challenge.js';
import { Friend } from '../models/Friend.js';
import { LeagueMember } from '../models/LeagueMember.js';
import { PasswordReset } from '../models/PasswordReset.js';
import { PendingSignup } from '../models/PendingSignup.js';
import { PracticeSession } from '../models/PracticeSession.js';
import { Presence } from '../models/Presence.js';
import { RaceInvite } from '../models/RaceInvite.js';
import { SavedRun } from '../models/SavedRun.js';
import { Totals } from '../models/Totals.js';
import { User } from '../models/User.js';

/**
 * Removes a player and everything kept under their id. The account itself goes last, so if anything fails
 * they can still sign in and try again. A new collection with a user id in it has to be added here.
 */
export async function deleteAccount(user: { _id: mongoose.Types.ObjectId; email: string }) {
  const userId = user._id;
  await Promise.all([
    PracticeSession.deleteMany({ userId }),
    Totals.deleteMany({ userId }),
    LeagueMember.deleteMany({ userId }),
    Certificate.deleteMany({ userId }),
    Challenge.deleteMany({ userId }),
    Friend.deleteMany({ users: userId }),
    RaceInvite.deleteMany({ $or: [{ from: userId }, { to: userId }] }),
    Presence.deleteMany({ userId }),
    PasswordReset.deleteMany({ userId }),
    PendingSignup.deleteMany({ email: user.email }),
    ActivityLog.deleteMany({ userId }),
    ApiUsage.deleteMany({ userId }),
    SavedRun.deleteMany({ _id: { $regex: `^${String(userId)}:` } }),
  ]);
  await User.deleteOne({ _id: userId });
  forgetTables();
}
