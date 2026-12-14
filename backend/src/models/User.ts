import mongoose, { type InferSchemaType } from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, select: false },
    googleId: { type: String, unique: true, sparse: true },
    // Public handle for /u/:username. Lowercase letters, digits and underscores.
    username: { type: String, lowercase: true, trim: true, unique: true, sparse: true, match: /^[a-z0-9_]{3,20}$/ },
    // ISO 3166-1 alpha-2, used for country leaderboards.
    country: { type: String, uppercase: true, match: /^[A-Z]{2}$/, index: true },
  },
  { timestamps: true },
);

export type UserDocument = InferSchemaType<typeof userSchema>;
export const User = mongoose.model('User', userSchema);
