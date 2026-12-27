import mongoose from 'mongoose';

/** Everything that has to outlive the individual runs, one document per player. Shape: lib/totals.ts. */
const totalsSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    data: { type: mongoose.Schema.Types.Mixed, required: true },
    version: { type: Number, required: true, default: 0 },
  },
  { timestamps: true, minimize: false },
);

export const Totals = mongoose.model('Totals', totalsSchema);

/** Set once by scripts/trim.ts. Until then no run is ever deleted. */
const settingSchema = new mongoose.Schema({ _id: { type: String, required: true }, at: { type: Date, default: Date.now } });

export const Setting = mongoose.model('Setting', settingSchema);
