import mongoose from 'mongoose';

// One document per open browser. MongoDB deletes it by itself 2 minutes after the last heartbeat.
const presenceSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  lastSeen: { type: Date, required: true, expires: 120 },
  // The last time a tab was really on screen. An open tab behind another one only moves lastSeen.
  activeAt: { type: Date },
  firstSeen: { type: Date },
  // The calendar day it is for them, so "today" in the online list is their own today.
  day: { type: String, maxlength: 10 },
  country: { type: String, maxlength: 2 },
  city: { type: String, maxlength: 60 },
  device: { type: String, maxlength: 20 },
  browser: { type: String, maxlength: 20 },
  // 'race' or 'test' while they are typing, so others can see who is free.
  busy: { type: String, maxlength: 4 },
  path: { type: String, maxlength: 80 },
}, { versionKey: false });

// Which tabs a friend or an invited player has open. Guests have no user id and are left out.
presenceSchema.index({ userId: 1 }, { partialFilterExpression: { userId: { $exists: true } } });

export const Presence = mongoose.model('Presence', presenceSchema);
