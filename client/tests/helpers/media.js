import { act } from '@testing-library/react';

/**
 * jsdom has no media playback, so this gives <video> the state and events the app uses:
 * nothing loads or moves until a test says so.
 */
export function installMedia() {
  const states = new WeakMap();
  const stateOf = (video) => {
    if (!states.has(video)) {
      states.set(video, {
        currentTime: 0,
        duration: NaN,
        readyState: 0,
        paused: true,
        error: null,
      });
    }
    return states.get(video);
  };
  const { prototype } = window.HTMLMediaElement;

  for (const name of ['duration', 'readyState', 'paused', 'error']) {
    Object.defineProperty(prototype, name, {
      configurable: true,
      get() {
        return stateOf(this)[name];
      },
    });
  }
  Object.defineProperty(prototype, 'currentTime', {
    configurable: true,
    get() {
      return stateOf(this).currentTime;
    },
    set(seconds) {
      if (stateOf(this).readyState === 0) throw new Error('Seeked before metadata was loaded');
      stateOf(this).currentTime = seconds;
      this.dispatchEvent(new Event('seeking'));
      this.dispatchEvent(new Event('seeked'));
    },
  });
  prototype.play = function play() {
    stateOf(this).paused = false;
    this.dispatchEvent(new Event('play'));
    return Promise.resolve();
  };
  prototype.pause = function pause() {
    if (stateOf(this).paused) return;
    stateOf(this).paused = true;
    this.dispatchEvent(new Event('pause'));
  };
  prototype.load = function load() {
    states.delete(this);
    this.dispatchEvent(new Event('emptied'));
  };
  prototype.setTestState = function setTestState(state) {
    Object.assign(stateOf(this), state);
  };
}

export const getVideo = () => document.querySelector('video');

export function loadMetadata(duration = 100) {
  act(() => {
    getVideo().setTestState({ duration, readyState: 4 });
    getVideo().dispatchEvent(new Event('loadedmetadata'));
  });
}

/** Moves the position the way playback does, without a seek. */
export function playTo(seconds) {
  act(() => {
    getVideo().setTestState({ currentTime: seconds });
    getVideo().dispatchEvent(new Event('timeupdate'));
  });
}

export function failVideo(code) {
  act(() => {
    getVideo().setTestState({ error: { code } });
    getVideo().dispatchEvent(new Event('error'));
  });
}
