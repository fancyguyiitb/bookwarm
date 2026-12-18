import { useRef } from 'react';
import { useNotes } from '../../hooks/use-notes.js';
import Button from '../ui/Button.jsx';
import Skeleton from '../ui/Skeleton.jsx';
import SummaryPanel from '../summary/SummaryPanel.jsx';
import NoteForm from './NoteForm.jsx';
import NoteItem from './NoteItem.jsx';

export default function NotesPanel({ bookId, video, onSeek }) {
  const { status, retry, notes, create, update, remove } = useNotes(bookId);
  const heading = useRef(null);

  async function handleDelete(id) {
    await remove(id);
    // The button that had the focus is gone, so move it somewhere sensible.
    heading.current?.focus();
  }

  return (
    <section
      aria-labelledby="notes-heading"
      className="rounded-xl border border-rule bg-sheet p-4 shadow-xs sm:p-5"
    >
      <h2
        id="notes-heading"
        ref={heading}
        tabIndex={-1}
        className="mb-3 font-serif text-xl font-semibold outline-none"
      >
        Notes
      </h2>
      {/* Keyed by book, so a summary never carries over to another book. */}
      <SummaryPanel
        key={bookId}
        bookId={bookId}
        noteCount={status === 'ready' ? notes.length : undefined}
      />
      <NoteForm bookId={bookId} video={video} onCreate={create} />

      <div className="mt-6 border-t border-rule pt-6">
        {status === 'loading' && (
          <div role="status" aria-label="Loading notes" className="space-y-3">
            <Skeleton className="h-8 w-20" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-8 w-20" />
            <Skeleton className="h-16 w-full" />
          </div>
        )}
        {status === 'error' && (
          <div className="mb-4">
            <p className="font-medium">Saved notes didn’t load.</p>
            <p className="mt-1 text-sm text-faded">You can still add new ones.</p>
            <Button variant="quiet" className="mt-2 -ml-4" onClick={retry}>
              Load notes again
            </Button>
          </div>
        )}
        {status === 'ready' && notes.length === 0 && (
          <p className="text-faded">
            No notes yet. Play the video, pause where something strikes you, and write it down.
          </p>
        )}
        {notes.length > 0 && (
          <ol>
            {notes.map((note) => (
              <NoteItem
                key={note._id}
                note={note}
                onSeek={onSeek}
                onUpdate={update}
                onDelete={handleDelete}
              />
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
