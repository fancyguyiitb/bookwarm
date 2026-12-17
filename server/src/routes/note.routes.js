import { Router } from 'express';
import { createNote, deleteNote, listNotes, updateNote } from '../controllers/note.controller.js';
import { requireDatabase } from '../middleware/database.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { bookParams } from '../validators/book.validators.js';
import { createNoteBody, noteParams, updateNoteBody } from '../validators/note.validators.js';

// Mounted at /api, because notes are listed and created under their book.
const router = Router();

router
  .route('/books/:id/notes')
  .get(validate({ params: bookParams }), requireDatabase, listNotes)
  .post(validate({ params: bookParams, body: createNoteBody }), requireDatabase, createNote);

router
  .route('/notes/:noteId')
  .put(validate({ params: noteParams, body: updateNoteBody }), requireDatabase, updateNote)
  .delete(validate({ params: noteParams }), requireDatabase, deleteNote);

export default router;
