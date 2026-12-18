import { useEffect, useRef } from 'react';
import { useToast } from '../../context/toast-context.js';
import { useCurrentSecond, useVideoProperty } from '../../hooks/use-video-property.js';
import { formatTime } from '../../utils/format-time.js';
import {
  canFullscreen,
  getDuration,
  setVolume,
  toggleFullscreen,
  toggleMute,
  togglePlay,
} from '../../utils/video.js';
import { FullscreenIcon, MutedIcon, PauseIcon, PlayIcon, VolumeIcon } from './icons.jsx';
import Timeline from './Timeline.jsx';

const PLAY_EVENTS = ['play', 'pause', 'ended', 'emptied'];
const LOAD_EVENTS = ['loadedmetadata', 'durationchange', 'emptied', 'error'];
const BUFFER_EVENTS = ['waiting', 'playing', 'canplay', 'pause', 'seeked', 'emptied', 'error'];
const VOLUME_EVENTS = ['volumechange'];

const isPaused = (video) => video.paused;
const isBuffering = (video) => !video.paused && !video.error && video.readyState < 3;
const readErrorCode = (video) => video.error?.code;
const hasMetadata = (video) => video.readyState >= 1;
const readVolume = (video) => (video.muted ? 0 : video.volume);

/** Keyed by MediaError.code. Browsers also report a missing file as unsupported. */
const ERRORS = {
  2: 'The connection dropped while the video was loading.',
  3: 'This video file is damaged and can’t be played.',
  4: 'The video can’t be found, or this browser can’t play its format.',
};

function IconButton({ label, children, ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-white/15 focus-visible:outline-white disabled:opacity-50"
      {...props}
    >
      {children}
    </button>
  );
}

function Overlay({ children, ...props }) {
  return (
    <div
      className="absolute inset-0 grid place-items-center bg-ink/70 p-4 text-center font-medium"
      {...props}
    >
      {children}
    </div>
  );
}

function Clock({ video, duration }) {
  return (
    <span className="px-2 text-sm tabular-nums">
      {formatTime(useCurrentSecond(video))} / {formatTime(duration)}
    </span>
  );
}

/** A player for the native video element. `playback` comes from `usePlayback()`. */
export default function VideoPlayer({ src, title, playback }) {
  const { video, videoRef, restore, seekTo, reload } = playback;
  const containerRef = useRef(null);

  const paused = useVideoProperty(video, PLAY_EVENTS, isPaused, true);
  const buffering = useVideoProperty(video, BUFFER_EVENTS, isBuffering, false);
  const loaded = useVideoProperty(video, LOAD_EVENTS, hasMetadata, false);
  const duration = useVideoProperty(video, LOAD_EVENTS, getDuration, undefined);
  const errorCode = useVideoProperty(video, LOAD_EVENTS, readErrorCode, undefined);
  const volume = useVideoProperty(video, VOLUME_EVENTS, readVolume, 1);
  const showToast = useToast();

  useEffect(() => {
    if (errorCode) showToast('The video can’t be played.', 'error');
  }, [errorCode, showToast]);

  let busyText;
  if (!loaded) busyText = 'Loading video…';
  else if (restore.status === 'loading') busyText = 'Finding your place…';
  else if (buffering) busyText = 'Buffering…';

  return (
    <section
      ref={containerRef}
      aria-label={`Video for ${title}`}
      className="flex flex-col overflow-hidden rounded-xl bg-ink text-white"
    >
      <div className="relative aspect-video min-h-0 grow">
        {/* The play button does the same for the keyboard. */}
        <video
          ref={videoRef}
          src={src}
          preload="metadata"
          playsInline
          onClick={(event) => togglePlay(event.currentTarget)}
          className="size-full object-contain"
        />
        {errorCode ? (
          <Overlay role="alert">
            <div>
              <p>{ERRORS[errorCode] ?? 'The video stopped loading.'}</p>
              <button
                type="button"
                onClick={reload}
                className="mt-4 min-h-11 rounded-lg bg-white px-4 text-sm font-semibold text-ink"
              >
                Load the video again
              </button>
            </div>
          </Overlay>
        ) : (
          busyText && (
            <Overlay role="status" style={{ pointerEvents: 'none' }}>
              {busyText}
            </Overlay>
          )
        )}
      </div>

      <div className="shrink-0 px-2 pb-1">
        <Timeline video={video} duration={duration} onSeek={seekTo} />
        <div className="flex items-center">
          <IconButton
            label={paused ? 'Play' : 'Pause'}
            onClick={() => togglePlay(video)}
            disabled={!loaded || Boolean(errorCode)}
          >
            {paused ? <PlayIcon /> : <PauseIcon />}
          </IconButton>
          <Clock video={video} duration={duration} />
          <div className="ml-auto flex items-center">
            <IconButton
              label={volume === 0 ? 'Unmute' : 'Mute'}
              onClick={() => toggleMute(video)}
              disabled={!video}
            >
              {volume === 0 ? <MutedIcon /> : <VolumeIcon />}
            </IconButton>
            {/* Phones use their hardware buttons, and iOS ignores volume set by a page. */}
            <input
              type="range"
              aria-label="Volume"
              aria-valuetext={`${Math.round(volume * 100)}%`}
              min="0"
              max="1"
              step="0.05"
              value={volume}
              onChange={(event) => setVolume(video, Number(event.target.value))}
              className="slider hidden w-24 sm:block"
              style={{ '--fill': `${volume * 100}%` }}
            />
            {canFullscreen(video) && (
              <IconButton
                label="Full screen"
                onClick={() => toggleFullscreen(containerRef.current, video)}
              >
                <FullscreenIcon />
              </IconButton>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
