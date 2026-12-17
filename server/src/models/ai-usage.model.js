import mongoose from 'mongoose';

function isCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  // The round trip rejects dates that roll over, such as 2026-02-30.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

const aiUsageSchema = new mongoose.Schema(
  {
    date: {
      type: String,
      required: true,
      validate: { validator: isCalendarDate, message: 'date must be a valid YYYY-MM-DD date' },
    },
    count: {
      type: Number,
      default: 0,
      min: 0,
      validate: { validator: Number.isInteger, message: 'count must be a whole number' },
    },
  },
  { collection: 'aiUsage', versionKey: false },
);

// One record per UTC day, so a concurrent upsert cannot create a second counter.
aiUsageSchema.index({ date: 1 }, { unique: true });

export const AiUsage = mongoose.model('AiUsage', aiUsageSchema);
