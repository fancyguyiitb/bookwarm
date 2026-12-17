import { TIME_EVENTS, useVideoProperty } from '../../hooks/use-video-property.js';
import { formatTime } from '../../utils/format-time.js';

const readTime = (video) => video.currentTime;
const DIRECTIONS = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 };

/** The seek bar. Kept apart because it renders several times a second. */
export default function Timeline({ video, duration, onSeek }) {
  const time = useVideoProperty(video, TIME_EVENTS, readTime, 0);
  const isReady = duration !== undefined;
  const shown = isReady ? Math.min(time, duration) : 0;

  function handleKeyDown(event) {
    const direction = DIRECTIONS[event.key];
    if (!direction) return;
    event.preventDefault();
    // Five seconds, or less in a very short video.
    onSeek(shown + direction * Math.min(5, duration / 10));
  }

  return (
    <input
      type="range"
      aria-label="Position in the video"
      aria-valuetext={`${formatTime(shown)} of ${formatTime(duration)}`}
      min="0"
      max={duration ?? 1}
      step="any"
      value={shown}
      disabled={!isReady}
      onChange={(event) => onSeek(Number(event.target.value))}
      onKeyDown={handleKeyDown}
      className="slider block w-full"
      style={{ '--fill': `${isReady ? (shown / duration) * 100 : 0}%` }}
    />
  );
}
