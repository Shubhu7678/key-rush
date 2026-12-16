import mongoose from 'mongoose';

// One document per open browser. MongoDB deletes it by itself 2 minutes after the last heartbeat.
const presenceSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  lastSeen: { type: Date, required: true, expires: 120 },
  firstSeen: { type: Date },
  country: { type: String, maxlength: 2 },
  city: { type: String, maxlength: 60 },
  device: { type: String, maxlength: 20 },
  browser: { type: String, maxlength: 20 },
  path: { type: String, maxlength: 80 },
}, { versionKey: false });

export const Presence = mongoose.model('Presence', presenceSchema);
