import { useCallback, useEffect, useMemo, useState } from 'react';
import { useToast } from '../context/toast-context.js';
import * as notesApi from '../services/notes.js';
import { describeError } from '../utils/error-message.js';
import { useResource } from './use-resource.js';

/** The server's order: notes pinned to the video by position, then notes without a time. */
function byTimestamp(a, b) {
  const aUnpinned = typeof a.timestamp !== 'number';
  const bUnpinned = typeof b.timestamp !== 'number';
  if (aUnpinned !== bUnpinned) return aUnpinned ? 1 : -1;
  return (
    (a.timestamp ?? 0) - (b.timestamp ?? 0) ||
    a.createdAt.localeCompare(b.createdAt) ||
    (a._id < b._id ? -1 : 1)
  );
}

/**
 * The notes of one book. The actions reject if the server refuses, and change the list
 * only after it has confirmed.
 */
export function useNotes(bookId) {
  const load = useCallback((signal) => notesApi.fetchNotes(bookId, { signal }), [bookId]);
  const { status, data, error, retry } = useResource(load);
  const showToast = useToast();

  useEffect(() => {
    if (error) showToast(`Saved notes didn’t load. ${describeError(error)}`, 'error');
  }, [error, showToast]);

  // Confirmed changes are kept apart from the loaded list and laid over it, so a note
  // saved while the list is still loading is not lost. A null marks a deleted note.
  const [changes, setChanges] = useState({});
  const recordChange = (id, note) => setChanges((current) => ({ ...current, [id]: note }));

  const notes = useMemo(() => {
    const loaded = Object.fromEntries((data ?? []).map((note) => [note._id, note]));
    return Object.values({ ...loaded, ...changes })
      .filter(Boolean)
      .sort(byTimestamp);
  }, [data, changes]);

  return {
    status,
    retry,
    notes,
    async create(note) {
      const created = await notesApi.createNote(bookId, note);
      recordChange(created._id, created);
    },
    async update(id, content) {
      recordChange(id, await notesApi.updateNote(id, { content }));
    },
    async remove(id) {
      try {
        await notesApi.deleteNote(id);
      } catch (error) {
        // Already deleted elsewhere, which is the outcome that was asked for.
        if (error.code !== 'NOTE_NOT_FOUND') throw error;
      }
      recordChange(id, null);
    },
  };
}
