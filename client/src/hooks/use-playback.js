import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '../context/toast-context.js';
import { fetchProgress, saveProgress } from '../services/progress.js';
import { createPlaybackSession } from '../utils/playback-session.js';

/**
 * Connects a video to the saved progress of its book. Attach `videoRef` to the video.
 * `restore.status` is 'loading', 'done' or 'failed'.
 */
export function usePlayback(bookId) {
  // State rather than a ref, so that effects run when the element appears.
  const [video, videoRef] = useState(null);
  const [restore, setRestore] = useState({ status: 'loading' });
  const [saveFailed, setSaveFailed] = useState(false);
  const sessionRef = useRef(null);
  const showToast = useToast();

  useEffect(() => {
    if (!video) return undefined;
    const controller = new AbortController();
    const session = createPlaybackSession(video, {
      save: (progress, options) => saveProgress(bookId, progress, options),
      onRestored: ({ resumedAt }) =>
        setRestore((current) =>
          current.status === 'failed' ? current : { status: 'done', resumedAt },
        ),
      onSaveFailedChange: (failed) => {
        setSaveFailed(failed);
        // Once per outage, not on every retry.
        if (failed) showToast('Your place in the video isn’t being saved. Retrying.', 'error');
      },
    });
    sessionRef.current = session;

    fetchProgress(bookId, { signal: controller.signal }).then(
      (progress) => {
        if (!controller.signal.aborted) session.restore(progress);
      },
      () => {
        if (controller.signal.aborted) return;
        setRestore({ status: 'failed' });
        showToast('Your saved place didn’t load, so the video starts from the beginning.', 'error');
        session.restore();
      },
    );

    return () => {
      controller.abort();
      session.dispose();
      sessionRef.current = null;
    };
  }, [video, bookId, showToast]);

  const seekTo = useCallback((seconds) => sessionRef.current?.seekTo(seconds), []);
  const reload = useCallback(() => sessionRef.current?.reload(), []);

  return { video, videoRef, restore, saveFailed, seekTo, reload };
}
