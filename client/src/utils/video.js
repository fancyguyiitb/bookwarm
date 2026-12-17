/** Thin wrappers around the native media element, shared by the player's controls. */

/** The length in seconds, or undefined while unknown and for live streams. */
export function getDuration(video) {
  return video.readyState >= 1 && Number.isFinite(video.duration) ? video.duration : undefined;
}

export function togglePlay(video) {
  if (!video.paused) {
    video.pause();
    return;
  }
  // Rejects if the source fails or a pause interrupts it. The element's own events
  // already report both, so there is nothing left to handle.
  video.play()?.catch(() => {});
}

export function toggleMute(video) {
  // Unmuting at zero volume would appear to do nothing.
  if (video.muted && video.volume === 0) video.volume = 0.5;
  video.muted = !video.muted;
}

export function setVolume(video, volume) {
  video.volume = volume;
  video.muted = volume === 0;
}

export function canFullscreen(video) {
  return Boolean(document.fullscreenEnabled || video?.webkitSupportsFullscreen);
}

/** Uses the whole player, so the controls stay visible. iPhones allow only the video. */
export function toggleFullscreen(container, video) {
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  } else if (document.fullscreenEnabled) {
    container.requestFullscreen().catch(() => {});
  } else {
    video.webkitEnterFullscreen?.();
  }
}
