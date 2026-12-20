import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useToast } from '../../context/toast-context.js';
import { clearDraft, editDraftKey, readDraft, writeDraft } from '../../utils/drafts.js';
import { describeError } from '../../utils/error-message.js';
import { formatTime } from '../../utils/format-time.js';
import Button from '../ui/Button.jsx';
import { checkContent, isTooLong } from './note-content.js';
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
  const editButton = useRef(null);
  const deleteButton = useRef(null);
  const showToast = useToast();
  // Notes about the book in general have no time, and nothing to jump to.
  const pinned = typeof note.timestamp === 'number';
  const time = pinned ? formatTime(note.timestamp) : null;
  const which = pinned ? `note at ${time}` : 'note without a time';
  const draftKey = editDraftKey(note._id);

  function open(nextMode) {
    const kept = nextMode === 'edit' ? readDraft(draftKey) : null;
    setDraft(kept ?? note.content);
    setMode(nextMode);
    if (kept !== null) showToast('Your unsaved changes are back.');
  }

  function changeDraft(text) {
    setDraft(text);
    // Text that matches the saved note isn't worth keeping.
    if (text.trim() === note.content) clearDraft(draftKey);
    else writeDraft(draftKey, text);
  }

  /** Returns to the note, with the keyboard focus on the button that was used. */
  function close(button) {
    flushSync(() => setMode('view'));
    button.current?.focus();
  }

  /** Leaves edit mode after saving or cancelling, when the draft has served its purpose. */
  function finishEditing() {
    clearDraft(draftKey);
    close(editButton);
  }

  async function handleSave(event) {
    event.preventDefault();
    if (busy) return;
    const problem = checkContent(draft);
    if (problem) {
      showToast(problem, 'error');
      return;
    }
    if (draft.trim() === note.content) {
      finishEditing();
      return;
    }
    setBusy(true);
    try {
      await onUpdate(note._id, draft.trim());
      showToast('Note updated');
      finishEditing();
    } catch (failure) {
      showToast(`Changes not saved. ${describeError(failure)}`, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    setBusy(true);
    try {
      // Removes this component from the page, so there is nothing to reset afterwards.
      await onDelete(note._id);
      clearDraft(draftKey);
      showToast('Note deleted');
    } catch (failure) {
      showToast(`Note not deleted. ${describeError(failure)}`, 'error');
      setBusy(false);
    }
  }

  return (
    <li className="relative pb-6 pl-5 last:pb-0">
      {/* The thread that ties the notes together, in video order. */}
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-0.5 bg-rule" />
      {pinned ? (
        <button
          type="button"
          onClick={() => onSeek(note.timestamp)}
          aria-label={`Go to ${time} in the video`}
          className="note-tab -ml-5 inline-flex min-h-9 items-center bg-highlighter pr-6 pl-5 text-sm font-semibold tabular-nums hover:brightness-95 pointer-coarse:min-h-11"
        >
          {time}
        </button>
      ) : (
        // An empty tab keeps the list's rhythm. It isn't a button: there is nowhere to go.
        <span aria-hidden="true" className="note-tab -ml-5 inline-flex h-9 w-12 bg-rule" />
      )}

      {mode === 'edit' ? (
        <form onSubmit={handleSave} aria-label={`Edit ${which}`} className="mt-2">
          <NoteEditor
            id={`note-${note._id}`}
            label="Note"
            autoFocus
            value={draft}
            readOnly={busy}
            onChange={(event) => changeDraft(event.target.value)}
          />
          <div className="mt-2 flex gap-2">
            <Button type="submit" disabled={busy || isTooLong(draft)}>
              {busy ? 'Saving…' : 'Save changes'}
            </Button>
            <Button variant="quiet" disabled={busy} onClick={finishEditing}>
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
                  aria-label={`Edit ${which}`}
                  onClick={() => open('edit')}
                >
                  Edit
                </Button>
                <Button
                  ref={deleteButton}
                  variant="quiet"
                  className="px-3"
                  aria-label={`Delete ${which}`}
                  onClick={() => open('delete')}
                >
                  Delete
                </Button>
              </div>
            </div>
          ) : (
            <div role="group" aria-label="Confirm deletion" className="mt-3">
              <p className="text-sm font-medium">Delete this note? This can’t be undone.</p>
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
