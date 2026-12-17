import mongoose from 'mongoose';
import { finiteNumber, requireExistingBook } from './validation.js';

const playbackProgressSchema = new mongoose.Schema(
  {
    bookId: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
    // Seconds from the start of the video.
    position: { type: Number, default: 0, min: 0, validate: finiteNumber },
    // Orders saves: a request with a lower version than the stored one is out of date.
    version: { type: Number, default: 0, min: 0, validate: finiteNumber },
  },
  {
    collection: 'playbackProgress',
    timestamps: { createdAt: false, updatedAt: true },
    versionKey: false,
  },
);

// One record per book: the application has a single demo reader.
playbackProgressSchema.index({ bookId: 1 }, { unique: true });
playbackProgressSchema.plugin(requireExistingBook);

export const PlaybackProgress = mongoose.model('PlaybackProgress', playbackProgressSchema);
