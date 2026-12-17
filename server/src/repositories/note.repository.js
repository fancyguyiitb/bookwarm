import { Note } from '../models/index.js';
import { insertIfMissing } from './insert-if-missing.js';

const PUBLIC_FIELDS = 'bookId content timestamp createdAt updatedAt';

/** Sorted by video position, then by age. The ID settles any remaining tie. */
export function findNotesByBook(bookId) {
  return Note.find({ bookId })
    .select(PUBLIC_FIELDS)
    .sort({ timestamp: 1, createdAt: 1, _id: 1 })
    .lean();
}

/** Rejects with a ValidationError on `bookId` if the book does not exist. */
export async function insertNote({ bookId, content, timestamp }) {
  const note = await Note.create({ bookId, content, timestamp });
  return note.toObject();
}

/** Returns the updated note, or null if there is none. Mongoose maintains `updatedAt`. */
export function updateNoteContent(id, content) {
  return Note.findByIdAndUpdate(id, { $set: { content } }, { returnDocument: 'after' })
    .select(PUBLIC_FIELDS)
    .lean();
}

/** Returns whether a note was deleted. */
export async function deleteNoteById(id) {
  const { deletedCount } = await Note.deleteOne({ _id: id });
  return deletedCount === 1;
}

export function insertNoteIfMissing(data) {
  const now = new Date();
  return insertIfMissing(Note, { ...data, createdAt: now, updatedAt: now });
}
