import { useToast } from '../../context/toast-context.js';
import { usePlayback } from '../../hooks/use-playback.js';
import { formatTime } from '../../utils/format-time.js';
import { getDuration } from '../../utils/video.js';
import NotesPanel from '../notes/NotesPanel.jsx';
import BookReader from '../reader/BookReader.jsx';
import VideoPlayer from '../video/VideoPlayer.jsx';
import BookDetails from './BookDetails.jsx';

function describePlayback({ restore, saveFailed }) {
  if (saveFailed) return 'Your place isn’t being saved right now. Trying again every few seconds.';
  if (restore.status === 'failed') {
    return 'Your saved place didn’t load, so the video starts from the beginning.';
  }
  if (restore.resumedAt) return `Resumed at ${formatTime(restore.resumedAt)}`;
  return '';
}

/**
 * A loaded book: its video and its notes, which share one playback position, and its
 * text to read.
 */
export default function BookWorkspace({ book }) {
  const playback = usePlayback(book._id);
  const showToast = useToast();
  const { video, seekTo } = playback;

  function goToNote(seconds) {
    if (video && seconds > (getDuration(video) ?? Infinity)) {
      showToast(
        `The video ends before ${formatTime(seconds)}, so this goes to its last moment.`,
        'error',
      );
    }
    seekTo(seconds);
    // On a phone the video may be scrolled out of view.
    video?.scrollIntoView?.({ block: 'nearest' });
  }

  return (
    <>
      <BookDetails book={book} />
      {/* The book itself first: the video and notes are about it. */}
      <BookReader bookId={book._id} />
      <div className="mt-10 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="lg:sticky lg:top-6">
          {book.videoUrl ? (
            <VideoPlayer src={book.videoUrl} title={book.title} playback={playback} />
          ) : (
            <p className="rounded-xl border border-rule bg-sheet p-6 text-faded">
              This book has no video yet.
            </p>
          )}
          <p role="status" className="mt-2 min-h-5 text-sm text-faded">
            {describePlayback(playback)}
          </p>
        </div>
        <NotesPanel bookId={book._id} video={video} onSeek={goToNote} />
      </div>
    </>
  );
}
