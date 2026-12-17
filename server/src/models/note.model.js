import mongoose from 'mongoose';
import { finiteNumber, requireExistingBook } from './validation.js';

export const NOTE_MAX_LENGTH = 2000;

const noteSchema = new mongoose.Schema(
  {
    bookId: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
    // Trimming runs first, so whitespace-only content fails `required`.
    content: { type: String, required: true, trim: true, maxlength: NOTE_MAX_LENGTH },
    // Position in the book's video, in seconds.
    timestamp: { type: Number, required: true, min: 0, validate: finiteNumber },
  },
  { collection: 'notes', timestamps: true, versionKey: false },
);

noteSchema.index({ bookId: 1 });
noteSchema.plugin(requireExistingBook);

export const Note = mongoose.model('Note', noteSchema);
