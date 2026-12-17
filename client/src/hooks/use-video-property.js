import { useCallback, useSyncExternalStore } from 'react';

/**
 * Reads a value from a video element and renders again only when that value changes.
 * `events` and `read` have to be constants defined outside the component.
 */
export function useVideoProperty(video, events, read, fallback) {
  const subscribe = useCallback(
    (onChange) => {
      events.forEach((event) => video?.addEventListener(event, onChange));
      return () => events.forEach((event) => video?.removeEventListener(event, onChange));
    },
    [video, events],
  );
  return useSyncExternalStore(subscribe, () => (video ? read(video) : fallback));
}

export const TIME_EVENTS = ['timeupdate', 'seeking', 'seeked', 'loadedmetadata', 'emptied'];
const readSecond = (video) => Math.floor(video.currentTime);

/** The current position in whole seconds, for clocks. */
export function useCurrentSecond(video) {
  return useVideoProperty(video, TIME_EVENTS, readSecond, 0);
}
