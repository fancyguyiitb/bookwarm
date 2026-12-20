import { Note } from '../models/index.js';
import { insertIfMissing } from './insert-if-missing.js';

const PUBLIC_FIELDS = 'bookId content timestamp createdAt updatedAt';

/**
 * Notes pinned to the video come first, by position; then notes without a time. Within
 * either, older notes first, and the ID settles any remaining tie. MongoDB would sort
 * null timestamps first, and a book has few enough notes to sort here.
 */
export function compareNotes(a, b) {
  const aUnpinned = typeof a.timestamp !== 'number';
  const bUnpinned = typeof b.timestamp !== 'number';
  if (aUnpinned !== bUnpinned) return aUnpinned ? 1 : -1;
  return (
    (a.timestamp ?? 0) - (b.timestamp ?? 0) ||
    a.createdAt - b.createdAt ||
    String(a._id).localeCompare(String(b._id))
  );
}

export async function findNotesByBook(bookId) {
  const notes = await Note.find({ bookId }).select(PUBLIC_FIELDS).lean();
  return notes.sort(compareNotes);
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
