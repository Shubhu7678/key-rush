import mongoose from 'mongoose';

/** Someone who filled in the sign-up form but has not entered the code from their email yet. The account is made only after that. */
const pendingSignupSchema = new mongoose.Schema({
  // Random, and known only to the browser that signed up. Without it, a second person using the same address could swap in their own password.
  _id: { type: String, required: true },
  name: { type: String, required: true },
  email: { type: String, required: true },
  passwordHash: { type: String, required: true },
  codeHash: { type: String, required: true },
  tries: { type: Number, default: 0 },
  sends: { type: Number, default: 1 },
  sentAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
}, { versionKey: false });

export const PendingSignup = mongoose.model('PendingSignup', pendingSignupSchema);
