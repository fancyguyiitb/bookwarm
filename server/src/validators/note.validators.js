import { z } from 'zod';
import { NOTE_MAX_LENGTH } from '../models/note.model.js';
import { objectIdSchema, videoSecondsSchema } from './common.validators.js';

// Trimmed before measuring, as the Note model does.
const content = z
  .string()
  .trim()
  .min(1, 'Must not be empty')
  .max(NOTE_MAX_LENGTH, `Must be at most ${NOTE_MAX_LENGTH} characters`);

// Seconds into the book's video. Null or left out for a note that isn't pinned to a moment.
const timestamp = videoSecondsSchema.nullable().default(null);

// Strict, so that attempts to set protected fields such as bookId fail visibly.
export const createNoteBody = z.strictObject({ content, timestamp });
export const updateNoteBody = z.strictObject({ content });

export const noteParams = z.object({ noteId: objectIdSchema });
