import {
  deleteNoteById,
  findNotesByBook,
  insertNote,
  updateNoteContent,
} from '../repositories/note.repository.js';
import { AppError } from '../utils/app-error.js';
import { assertBookExists, bookNotFound } from './book.service.js';

const noteNotFound = () => new AppError(404, 'NOTE_NOT_FOUND', 'Note not found');

export async function listNotes(bookId) {
  // Independent reads, so run them together rather than waiting for each in turn.
  const [notes] = await Promise.all([findNotesByBook(bookId), assertBookExists(bookId)]);
  return notes;
}

export async function createNote(bookId, { content, timestamp }) {
  try {
    return await insertNote({ bookId, content, timestamp });
  } catch (error) {
    // The Note model looks the book up before inserting. The ID is known to be well
    // formed here, so a bookId failure can only mean that the book does not exist.
    if (error.errors?.bookId) throw bookNotFound();
    throw error;
  }
}

export async function updateNote(id, { content }) {
  const note = await updateNoteContent(id, content);
  if (!note) throw noteNotFound();
  return note;
}

export async function deleteNote(id) {
  if (!(await deleteNoteById(id))) throw noteNotFound();
}
