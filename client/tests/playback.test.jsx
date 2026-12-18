import { act, fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bookPath, deferred, fail, mockApi, renderApp } from './helpers/app.jsx';
import { failVideo, getVideo, loadMetadata, playTo } from './helpers/media.js';

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-01-01T00:00:00Z') });
});

/** Lets pending requests finish, then moves the clock. */
const advance = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

async function openBook({ duration = 100, ...data } = {}) {
  const api = mockApi(data);
  const view = renderApp(bookPath);
  await advance();
  if (duration) loadMetadata(duration);
  await advance();
  return { api, ...view };
}

const positions = (api) => api.saves().map(({ body }) => body.position);
const click = (name) => fireEvent.click(screen.getByRole('button', { name }));
const timeline = () => screen.getByRole('slider', { name: 'Position in the video' });

describe('controls', () => {
  it('play and pause the video', async () => {
    await openBook();

    click('Play');
    expect(getVideo().paused).toBe(false);

    click('Pause');
    expect(getVideo().paused).toBe(true);
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
  });

  it('show the time and duration once they are known', async () => {
    await openBook({ duration: null });
    expect(screen.getByText('00:00 / --:--')).toBeInTheDocument();
    expect(screen.getByText('Loading video…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();

    loadMetadata(125);
    playTo(61.5);

    expect(screen.getByText('01:01 / 02:05')).toBeInTheDocument();
    expect(screen.queryByText('Loading video…')).not.toBeInTheDocument();
  });

  it('seek with the timeline and the arrow keys', async () => {
    await openBook();

    fireEvent.change(timeline(), { target: { value: '40' } });
    expect(getVideo().currentTime).toBe(40);

    fireEvent.keyDown(timeline(), { key: 'ArrowRight' });
    expect(getVideo().currentTime).toBe(45);

    fireEvent.keyDown(timeline(), { key: 'ArrowLeft' });
    expect(getVideo().currentTime).toBe(40);
  });

  it('change the volume and mute', async () => {
    await openBook();

    fireEvent.change(screen.getByRole('slider', { name: 'Volume' }), { target: { value: '0.5' } });
    expect(getVideo().volume).toBe(0.5);

    click('Mute');
    expect(getVideo().muted).toBe(true);
    click('Unmute');
    expect(getVideo().muted).toBe(false);
  });

  it.each([
    [2, 'The connection dropped'],
    [4, 'The video can’t be found'],
  ])('explain media error %i', async (code, message) => {
    await openBook({ duration: null });

    failVideo(code);

    expect(screen.getByRole('alert')).toHaveTextContent(message);
    expect(screen.getByText('The video can’t be played.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
  });

  it('load a failed video again and return to the same position', async () => {
    await openBook();
    playTo(30);
    failVideo(2);

    click('Load the video again');
    loadMetadata();

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(getVideo().currentTime).toBe(30);
  });
});

describe('restoring', () => {
  it('waits for the metadata, then seeks without saving', async () => {
    const { api } = await openBook({ duration: null, progress: { position: 42, version: 5 } });
    expect(getVideo().currentTime).toBe(0);

    loadMetadata();
    expect(getVideo().currentTime).toBe(42);
    expect(screen.getByText('Resumed at 00:42')).toBeInTheDocument();

    await advance(20_000);
    expect(api.saves()).toEqual([]);
  });

  it('waits for the saved position when the video is ready first', async () => {
    const api = mockApi();
    const progress = deferred();
    api.intercept('GET', '/progress', () => progress.promise);
    renderApp(bookPath);
    await advance();
    loadMetadata();
    expect(screen.getByText('Finding your place…')).toBeInTheDocument();
    playTo(1);
    await advance(6_000);
    expect(api.saves()).toEqual([]);

    const data = { position: 42, version: 5 };
    progress.resolve({ ok: true, status: 200, json: async () => ({ data }) });
    await advance();

    expect(getVideo().currentTime).toBe(42);
  });

  it('starts over when the video was finished', async () => {
    await openBook({ progress: { position: 99.9, version: 5 } });

    expect(getVideo().currentTime).toBe(0);
  });

  it('still plays and saves if the saved position does not load', async () => {
    const api = mockApi();
    api.intercept('GET', '/progress', () => fail(500));
    renderApp(bookPath);
    await advance();
    loadMetadata();

    expect(screen.getAllByText(/Your saved place didn’t load/)).toHaveLength(2);
    click('Play');
    playTo(8);
    await advance(5_000);
    expect(positions(api)).toEqual([8]);
  });

  it('handles a video without a known length', async () => {
    const { api } = await openBook({ duration: Infinity, progress: { position: 42, version: 5 } });

    expect(getVideo().currentTime).toBe(42);
    expect(screen.getByText('00:42 / --:--')).toBeInTheDocument();
    playTo(50);
    await advance(5_000);
    expect(api.saves()[0].body).toEqual({ position: 50, version: expect.any(Number) });
  });
});

describe('saving', () => {
  it('happens every five seconds, only while the position changes', async () => {
    const { api } = await openBook();
    click('Play');

    playTo(4.9);
    await advance(4_900);
    expect(positions(api)).toEqual([]);
    await advance(100);
    expect(positions(api)).toEqual([4.9]);
    playTo(9.9);
    await advance(5_000);
    expect(positions(api)).toEqual([4.9, 9.9]);

    await advance(30_000);
    expect(positions(api)).toEqual([4.9, 9.9]);
  });

  it('happens on pause', async () => {
    const { api } = await openBook();
    click('Play');
    playTo(3);

    click('Pause');

    expect(api.saves()[0].body).toMatchObject({ position: 3, duration: 100 });
  });

  it('happens once after a series of seeks', async () => {
    const { api } = await openBook();

    for (const value of ['10', '20', '30']) {
      fireEvent.change(timeline(), { target: { value } });
      await advance(100);
    }
    expect(positions(api)).toEqual([]);

    await advance(500);
    expect(positions(api)).toEqual([30]);
  });

  it('uses increasing versions that start above the stored one', async () => {
    const ahead = Date.now() + 60_000;
    const { api } = await openBook({ progress: { position: 0, version: ahead } });

    for (const second of [3, 6]) {
      click('Play');
      playTo(second);
      click('Pause');
    }

    expect(api.saves().map(({ body }) => body.version)).toEqual([ahead + 1, ahead + 2]);
  });

  it('keeps playing after a failure, says so, and tries again', async () => {
    const { api } = await openBook();
    const recover = api.intercept('PUT', '/progress', () => fail(503));
    click('Play');
    playTo(5);
    await advance(5_000);

    expect(
      screen.getByText('Your place in the video isn’t being saved. Retrying.'),
    ).toBeInTheDocument();
    expect(getVideo().paused).toBe(false);

    recover();
    await advance(5_000);
    expect(positions(api)).toEqual([5, 5]);
    expect(screen.queryByText(/Your place isn’t being saved/)).not.toBeInTheDocument();
  });

  it('happens when leaving the page, and then stops', async () => {
    const { api, unmount } = await openBook();
    click('Play');
    playTo(7);

    unmount();
    await advance(20_000);

    expect(api.saves()).toEqual([expect.objectContaining({ keepalive: true })]);
    expect(positions(api)).toEqual([7]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('happens when the tab is hidden', async () => {
    const { api } = await openBook();
    playTo(7);
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');

    document.dispatchEvent(new Event('visibilitychange'));

    expect(positions(api)).toEqual([7]);
  });
});
