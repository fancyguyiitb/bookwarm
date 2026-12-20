import { useState } from 'react';
import { useToast } from '../../context/toast-context.js';
import { useCurrentSecond } from '../../hooks/use-video-property.js';
import { clearDraft, newNoteDraftKey, readDraft, writeDraft } from '../../utils/drafts.js';
import { describeError } from '../../utils/error-message.js';
import { formatTime } from '../../utils/format-time.js';
import Button from '../ui/Button.jsx';
import { checkContent, isTooLong } from './note-content.js';
import NoteEditor from './NoteEditor.jsx';

/** Shows where the note will be pinned. Separate, so that only this follows the video. */
function PinTime({ video }) {
  return (
    <span className="rounded bg-highlighter px-1.5 py-0.5 text-sm font-semibold text-ink tabular-nums">
      {formatTime(useCurrentSecond(video))}
    </span>
  );
}

export default function NoteForm({ bookId, video, onCreate }) {
  const draftKey = newNoteDraftKey(bookId);
  // Picks up text left unsent last time, on this book only.
  const [content, setContent] = useState(() => readDraft(draftKey) ?? '');
  const [shownKey, setShownKey] = useState(draftKey);
  if (shownKey !== draftKey) {
    setShownKey(draftKey);
    setContent(readDraft(draftKey) ?? '');
  }
  const [saving, setSaving] = useState(false);
  // Most notes belong to a moment in the video, but a note can be about the book in general.
  const [pinned, setPinned] = useState(true);
  // A book without a video has nothing to pin to.
  const canPin = Boolean(video);
  const showToast = useToast();

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;
    const problem = checkContent(content);
    if (problem) {
      showToast(problem, 'error');
      return;
    }

    const timestamp = canPin && pinned ? Math.round((video.currentTime || 0) * 1000) / 1000 : null;
    setSaving(true);
    try {
      await onCreate({ content: content.trim(), timestamp });
      // Only now: the text must survive a failed save.
      setContent('');
      clearDraft(draftKey);
      showToast(timestamp === null ? 'Note saved' : `Note saved at ${formatTime(timestamp)}`);
    } catch (failure) {
      showToast(`Note not saved. ${describeError(failure)}`, 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} aria-label="Add a note">
      <NoteEditor
        id="new-note"
        label="New note"
        placeholder="What’s worth discussing here?"
        value={content}
        // Not `disabled`, which would drop keyboard focus.
        readOnly={saving}
        onChange={(event) => {
          setContent(event.target.value);
          writeDraft(draftKey, event.target.value);
        }}
      />
      <div className="mt-2 flex items-center justify-between gap-3">
        {canPin ? (
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-faded">
            <input
              type="checkbox"
              checked={pinned}
              onChange={(event) => setPinned(event.target.checked)}
              className="size-4 accent-cobalt"
            />
            {/* The time is shown only when the note will be pinned to it. */}
            {pinned ? (
              <span>
                Pin to <PinTime video={video} />
              </span>
            ) : (
              'Pin to the video'
            )}
          </label>
        ) : (
          <span />
        )}
        <Button type="submit" disabled={saving || isTooLong(content)}>
          {saving ? 'Saving…' : 'Save note'}
        </Button>
      </div>
    </form>
  );
}
