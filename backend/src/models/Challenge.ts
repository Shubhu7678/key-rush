import mongoose from 'mongoose';

const challengeSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    name: { type: String, required: true, maxlength: 60 },
    country: { type: String },
    source: { type: String, enum: ['race', 'test', 'challenge'], required: true },
    passage: { type: String, required: true, maxlength: 2000 },
    wpm: { type: Number, required: true, min: 0, max: 500 },
    accuracy: { type: Number, required: true, min: 0, max: 100 },
    durationMs: { type: Number, required: true, min: 1 },
    // [elapsed ms, characters typed] samples, used to replay the run as a ghost car.
    timeline: { type: [[Number]], required: true },
    /** Made from the run itself, so sharing the same run again gives the same link. */
    runKey: { type: String },
    plays: { type: Number, default: 0 },
    beaten: { type: Number, default: 0 },
  },
  { timestamps: true },
);

challengeSchema.index({ runKey: 1 }, { unique: true, partialFilterExpression: { runKey: { $exists: true } } });

export const Challenge = mongoose.model('Challenge', challengeSchema);
