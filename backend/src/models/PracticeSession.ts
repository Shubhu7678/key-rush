import mongoose from 'mongoose';

const practiceSessionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    lessonId: { type: String, required: true },
    // What was typed. Runs from before Hindi tests have none and were all in English.
    language: { type: String, enum: ['english', 'hindi'] },
    sentence: { type: String, maxlength: 5000, default: '' },
    mode: { type: String, enum: ['lesson', 'time', 'words', 'quote', 'race', 'daily', 'exam', 'own'], default: 'lesson', required: true },
    difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'medium', required: true },
    timeLimitSeconds: { type: Number, enum: [0, 10, 15, 30, 60, 120, 600, 900], default: 30, required: true },
    wordCount: { type: Number, min: 0, max: 500, default: 0, required: true },
    quoteLength: { type: String, enum: ['short', 'medium', 'long'], default: 'short', required: true },
    includePunctuation: { type: Boolean, default: false, required: true },
    includeNumbers: { type: Boolean, default: false, required: true },
    wpm: { type: Number, required: true, min: 0, max: 500 },
    accuracy: { type: Number, required: true, min: 0, max: 100 },
    mistakes: { type: Number, required: true, min: 0 },
    durationSeconds: { type: Number, required: true, min: 0 },
    // Speed tests only: every key pressed, and how even the speed was.
    rawWpm: { type: Number, min: 0, max: 500 },
    consistency: { type: Number, min: 0, max: 100 },
    keyStats: {
      type: [{ key: { type: String, required: true, maxlength: 1 }, attempts: { type: Number, required: true, min: 1 }, mistakes: { type: Number, required: true, min: 0 } }],
      default: [],
    },
    // Multiplayer only: where you finished, and out of how many racers.
    racePlace: { type: Number, min: 1, max: 20 },
    raceSize: { type: Number, min: 1, max: 20 },
    // Exam practice only: fast enough, with few enough mistakes.
    passed: { type: Boolean },
    // Daily challenge only: the UTC day (YYYY-MM-DD) whose passage was typed.
    dailyDate: { type: String },
    // The day it was where the player lives. Typing time and streaks go by it.
    localDate: { type: String },
    xpEarned: { type: Number, required: true, min: 0, default: 0 },
  },
  { timestamps: true },
);

// A player's newest runs, already in order.
practiceSessionSchema.index({ userId: 1, createdAt: -1 });

export const PracticeSession = mongoose.model('PracticeSession', practiceSessionSchema);
