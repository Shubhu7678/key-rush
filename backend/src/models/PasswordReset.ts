import mongoose from 'mongoose';

/** A reset link that was sent. Only a hash of its token is kept, so reading the database does not give a working link. */
const passwordResetSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  expiresAt: { type: Date, required: true, expires: 0 },
}, { versionKey: false });

export const PasswordReset = mongoose.model('PasswordReset', passwordResetSchema);
