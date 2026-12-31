import mongoose, { type InferSchemaType } from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, select: false },
    // Sign-ins from before this moment no longer count.
    passwordChangedAt: { type: Date },
    googleId: { type: String, unique: true, sparse: true },
    // Public handle for /u/:username. Lowercase letters, digits and underscores.
    username: { type: String, lowercase: true, trim: true, unique: true, sparse: true, match: /^[a-z0-9_]{3,20}$/ },
    // ISO 3166-1 alpha-2, used for country leaderboards.
    country: { type: String, uppercase: true, match: /^[A-Z]{2}$/, index: true },
    // How many minutes a day the player wants to type.
    dailyMinutes: { type: Number, enum: [5, 10, 15, 20] },
    // Leaves the player out of the list of people online.
    hideOnline: { type: Boolean },
    // One email on a day without typing, for as long as there is a streak to lose.
    streakReminder: { type: Boolean },
    // Where the player lives, only kept for the reminder, and the day the last one went out.
    timeZone: { type: String, maxlength: 60 },
    reminderDay: { type: String, maxlength: 10 },
  },
  { timestamps: true },
);

// Newest accounts first, and sign-ups per day, on the admin page.
userSchema.index({ createdAt: -1 });

export type UserDocument = InferSchemaType<typeof userSchema>;
export const User = mongoose.model('User', userSchema);
