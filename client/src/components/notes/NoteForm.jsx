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
  const showToast = useToast();

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;
    const problem = checkContent(content);
    if (problem) {
      showToast(problem, 'error');
      return;
    }

    const timestamp = Math.round((video?.currentTime || 0) * 1000) / 1000;
    setSaving(true);
    try {
      await onCreate({ content: content.trim(), timestamp });
      // Only now: the text must survive a failed save.
      setContent('');
      clearDraft(draftKey);
      showToast(`Note saved at ${formatTime(timestamp)}`);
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
        <p className="text-sm text-faded">
          Pins to <PinTime video={video} />
        </p>
        <Button type="submit" disabled={saving || isTooLong(content)}>
          {saving ? 'Saving…' : 'Save note'}
        </Button>
      </div>
    </form>
  );
}
