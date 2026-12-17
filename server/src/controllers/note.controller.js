import * as noteService from '../services/note.service.js';

export async function listNotes(req, res) {
  res.json({ data: await noteService.listNotes(req.validated.params.id) });
}

export async function createNote(req, res) {
  const { params, body } = req.validated;
  res.status(201).json({ data: await noteService.createNote(params.id, body) });
}

export async function updateNote(req, res) {
  const { params, body } = req.validated;
  res.json({ data: await noteService.updateNote(params.noteId, body) });
}

export async function deleteNote(req, res) {
  const { noteId } = req.validated.params;
  await noteService.deleteNote(noteId);
  res.json({ data: { _id: noteId, deleted: true } });
}
