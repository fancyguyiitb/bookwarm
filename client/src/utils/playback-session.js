import { getDuration } from './video.js';

export const SAVE_INTERVAL_MS = 5_000;
export const SEEK_SAVE_DELAY_MS = 500;
/** Smaller movements than this are not worth a database write. */
const MIN_CHANGE_SECONDS = 0.25;
/** A video saved this close to its end was finished, so it starts over. */
const FINISHED_MARGIN_SECONDS = 0.5;

/**
 * Restores and saves the position of one video element. It holds everything that must
 * not cause a render, and saves nothing until the saved position has been dealt with, so
 * that opening a book never overwrites its progress.
 *
 * `save({ position, duration, version }, { keepalive })` sends one save. Versions always
 * increase, which lets the server ignore a save that arrives after a newer one.
 */
export function createPlaybackSession(video, { save, onRestored, onSaveFailedChange }) {
  let progress; // The saved progress, once its request has finished.
  let settled = false; // The position has been restored, so saving may start.
  let pendingSeek; // Requested before the video could seek.
  let readerSeeked = false;
  let lastPosition = 0; // Survives a reload of the video.
  let savedPosition;
  let version = 0;
  let inFlight = 0;
  let saveFailed = false;
  let seekTimer;
  let disposed = false;

  const canSeek = () => video.readyState >= 1;
  const clamp = (seconds) => Math.max(0, Math.min(seconds, getDuration(video) ?? seconds));

  function setSaveFailed(failed) {
    if (disposed || failed === saveFailed) return;
    saveFailed = failed;
    onSaveFailedChange(failed);
  }

  async function saveNow({ keepalive = false } = {}) {
    if (!settled || !canSeek() || !Number.isFinite(video.currentTime)) return;
    const position = clamp(Math.round(video.currentTime * 1000) / 1000);
    if (Math.abs(position - savedPosition) < MIN_CHANGE_SECONDS) return;

    // The clock keeps versions increasing across page loads. Adding one covers a clock
    // that is behind the device that saved last.
    version = Math.max(Date.now(), version + 1);
    savedPosition = position;
    inFlight += 1;
    try {
      const result = await save({ position, duration: getDuration(video), version }, { keepalive });
      version = Math.max(version, result.version);
      setSaveFailed(false);
    } catch {
      // Forget this position, unless a newer save replaced it, so the timer tries again.
      if (savedPosition === position) savedPosition = NaN;
      setSaveFailed(true);
    } finally {
      inFlight -= 1;
    }
  }

  /** Moves to the right position as soon as the video and the saved progress allow it. */
  function settle() {
    if (!canSeek()) return;
    if (pendingSeek !== undefined) {
      video.currentTime = clamp(pendingSeek);
      pendingSeek = undefined;
    }
    if (settled || !progress) return;

    settled = true;
    savedPosition = progress.position;
    const duration = getDuration(video);
    const finished =
      duration !== undefined && progress.position >= duration - FINISHED_MARGIN_SECONDS;
    const resume = progress.position > 0 && !finished && !readerSeeked;
    if (resume) video.currentTime = progress.position;
    onRestored({ resumedAt: resume ? progress.position : undefined });
  }

  function onSeeked() {
    // Dragging the timeline seeks many times a second. Only the last one counts.
    clearTimeout(seekTimer);
    seekTimer = setTimeout(saveNow, SEEK_SAVE_DELAY_MS);
  }

  const onPause = () => saveNow();
  const onTimeUpdate = () => {
    if (canSeek()) lastPosition = video.currentTime;
  };
  // Best effort, since browsers do not guarantee these events.
  const onPageHide = () => saveNow({ keepalive: true });
  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') saveNow({ keepalive: true });
  };

  // Keeps running while paused, because that is what retries a failed save. It costs
  // nothing when the position is already saved.
  const interval = setInterval(() => {
    if (inFlight === 0) saveNow();
  }, SAVE_INTERVAL_MS);

  video.addEventListener('loadedmetadata', settle);
  video.addEventListener('timeupdate', onTimeUpdate);
  video.addEventListener('pause', onPause);
  video.addEventListener('seeked', onSeeked);
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pagehide', onPageHide);

  return {
    /** Call once with the saved progress, or with nothing if it could not be loaded. */
    restore(saved = { position: 0, version: 0 }) {
      progress = saved;
      version = saved.version;
      settle();
    },

    /** Moves to a position now, or as soon as the video has loaded. */
    seekTo(seconds) {
      if (!settled) readerSeeked = true;
      if (canSeek()) video.currentTime = clamp(seconds);
      else pendingSeek = seconds;
    },

    /** Loads the video again after an error and returns to where it was. */
    reload() {
      if (pendingSeek === undefined && lastPosition > 0) pendingSeek = lastPosition;
      video.load();
    },

    dispose() {
      saveNow({ keepalive: true });
      disposed = true;
      clearInterval(interval);
      clearTimeout(seekTimer);
      video.removeEventListener('loadedmetadata', settle);
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('seeked', onSeeked);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
    },
  };
}
