import { getSeedBooks } from '../data/books.js';
import { getSeedNotes } from '../data/notes.js';
import { bookExists, insertBookIfMissing } from '../repositories/book.repository.js';
import { insertNoteIfMissing } from '../repositories/note.repository.js';

const countResults = (results) => {
  const inserted = results.filter(Boolean).length;
  return { inserted, existing: results.length - inserted };
};

/** Adds the missing demo books. Safe to run repeatedly: it only ever inserts. */
export async function seedBooks({ videoUrl }) {
  return countResults(await Promise.all(getSeedBooks(videoUrl).map(insertBookIfMissing)));
}

/**
 * Adds the missing demo notes, on the same terms. A demo book can be absent if the same
 * title was already stored under another ID; its notes are then left out.
 */
export async function seedNotes() {
  const notes = getSeedNotes();
  const bookIds = [...new Set(notes.map(({ bookId }) => bookId))];
  const present = await Promise.all(bookIds.map(bookExists));
  const presentIds = new Set(bookIds.filter((_id, index) => present[index]));

  return countResults(
    await Promise.all(
      notes.filter(({ bookId }) => presentIds.has(bookId)).map(insertNoteIfMissing),
    ),
  );
}
