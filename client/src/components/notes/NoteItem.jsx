import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useToast } from '../../context/toast-context.js';
import { describeError } from '../../utils/error-message.js';
import { formatTime } from '../../utils/format-time.js';
import Button from '../ui/Button.jsx';
import { isValidContent } from './note-content.js';
import NoteEditor from './NoteEditor.jsx';

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' });

function describeDate({ createdAt, updatedAt }) {
  const edited = updatedAt !== createdAt;
  return `${edited ? 'Edited' : 'Added'} ${dateFormat.format(new Date(updatedAt))}`;
}

export default function NoteItem({ note, onSeek, onUpdate, onDelete }) {
  const [mode, setMode] = useState('view'); // 'view', 'edit' or 'delete'
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const editButton = useRef(null);
  const deleteButton = useRef(null);
  const showToast = useToast();
  const time = formatTime(note.timestamp);

  function open(nextMode) {
    setDraft(note.content);
    setError(null);
    setMode(nextMode);
  }

  /** Returns to the note, with the keyboard focus on the button that was used. */
  function close(button) {
    flushSync(() => setMode('view'));
    button.current?.focus();
  }

  async function handleSave(event) {
    event.preventDefault();
    if (busy || !isValidContent(draft)) return;
    if (draft.trim() === note.content) {
      close(editButton);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onUpdate(note._id, draft.trim());
      showToast('Note updated');
      close(editButton);
    } catch (failure) {
      setError(`Your changes weren’t saved. ${describeError(failure)}`);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    setBusy(true);
    setError(null);
    try {
      // Removes this component from the page, so there is nothing to reset afterwards.
      await onDelete(note._id);
      showToast('Note deleted');
    } catch (failure) {
      setError(`The note wasn’t deleted. ${describeError(failure)}`);
      setBusy(false);
    }
  }

  return (
    <li className="relative pb-6 pl-5 last:pb-0">
      {/* The thread that ties the notes together, in video order. */}
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-0.5 bg-rule" />
      <button
        type="button"
        onClick={() => onSeek(note.timestamp)}
        aria-label={`Go to ${time} in the video`}
        className="note-tab -ml-5 inline-flex min-h-9 items-center bg-highlighter pr-6 pl-5 text-sm font-semibold tabular-nums hover:brightness-95 pointer-coarse:min-h-11"
      >
        {time}
      </button>

      {mode === 'edit' ? (
        <form onSubmit={handleSave} aria-label={`Edit note at ${time}`} className="mt-2">
          <NoteEditor
            id={`note-${note._id}`}
            label="Note"
            autoFocus
            value={draft}
            error={error}
            readOnly={busy}
            onChange={(event) => setDraft(event.target.value)}
          />
          <div className="mt-2 flex gap-2">
            <Button type="submit" disabled={busy || !isValidContent(draft)}>
              {busy ? 'Saving…' : 'Save changes'}
            </Button>
            <Button variant="quiet" disabled={busy} onClick={() => close(editButton)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <>
          <p className="mt-2 font-serif leading-relaxed wrap-anywhere whitespace-pre-wrap">
            {note.content}
          </p>
          {mode === 'view' ? (
            <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3">
              <p className="text-sm text-faded">{describeDate(note)}</p>
              <div className="-mx-3 flex">
                <Button
                  ref={editButton}
                  variant="quiet"
                  className="px-3"
                  aria-label={`Edit note at ${time}`}
                  onClick={() => open('edit')}
                >
                  Edit
                </Button>
                <Button
                  ref={deleteButton}
                  variant="quiet"
                  className="px-3"
                  aria-label={`Delete note at ${time}`}
                  onClick={() => open('delete')}
                >
                  Delete
                </Button>
              </div>
            </div>
          ) : (
            <div role="group" aria-label="Confirm deletion" className="mt-3">
              <p className="text-sm font-medium">Delete this note? This can’t be undone.</p>
              {error && (
                <p role="alert" className="mt-2 text-sm font-medium text-danger">
                  {error}
                </p>
              )}
              <div className="mt-2 flex gap-2">
                <Button variant="danger" disabled={busy} onClick={handleDelete}>
                  {busy ? 'Deleting…' : 'Delete note'}
                </Button>
                <Button
                  variant="quiet"
                  autoFocus
                  disabled={busy}
                  onClick={() => close(deleteButton)}
                >
                  Keep it
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </li>
  );
}
