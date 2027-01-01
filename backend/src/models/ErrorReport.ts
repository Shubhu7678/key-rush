import mongoose from 'mongoose';

/** One problem, however often it happens. Says what broke and where, never who it happened to. */
const errorReportSchema = new mongoose.Schema({
  /** Made from what went wrong and where, so the same problem lands on the same document. */
  _id: { type: String, required: true },
  source: { type: String, enum: ['app', 'server'], required: true },
  message: { type: String, required: true, maxlength: 300 },
  /** The page in the app, or the request on the server. */
  place: { type: String, maxlength: 120, default: '' },
  stack: { type: String, maxlength: 1500, default: '' },
  /** The person saw the "Something went wrong" page. */
  crashed: { type: Boolean, default: false },
  device: { type: String, maxlength: 20 },
  browser: { type: String, maxlength: 20 },
  count: { type: Number, default: 0 },
  firstAt: { type: Date, required: true },
  // Gone by itself 30 days after it last happened.
  lastAt: { type: Date, required: true, expires: 30 * 86400 },
}, { versionKey: false });

export const ErrorReport = mongoose.model('ErrorReport', errorReportSchema);
