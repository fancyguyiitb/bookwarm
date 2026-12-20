import mongoose from 'mongoose';
import { requireExistingBook } from './validation.js';

export const NOTE_MAX_LENGTH = 2000;

const noteSchema = new mongoose.Schema(
  {
    bookId: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
    // Trimming runs first, so whitespace-only content fails `required`.
    content: { type: String, required: true, trim: true, maxlength: NOTE_MAX_LENGTH },
    // Position in the book's video, in seconds. Null for a note about the book in general,
    // which isn't tied to a moment in the video.
    timestamp: {
      type: Number,
      default: null,
      min: 0,
      validate: {
        // Mongoose runs custom validators on null, and `min` already lets it through.
        validator: (value) => value === null || Number.isFinite(value),
        message: '{PATH} must be a finite number',
      },
    },
  },
  { collection: 'notes', timestamps: true, versionKey: false },
);

noteSchema.index({ bookId: 1 });
noteSchema.plugin(requireExistingBook);

export const Note = mongoose.model('Note', noteSchema);
