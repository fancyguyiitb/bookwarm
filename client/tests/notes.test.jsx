import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { bookPath, deferred, fail, makeNote, mockApi, renderApp } from './helpers/app.jsx';
import { getVideo, loadMetadata, playTo } from './helpers/media.js';

const saved = [makeNote('b', 65, 'A later thought'), makeNote('a', 12, 'An early thought')];

const items = () => screen.queryAllByRole('listitem');
const input = () => screen.getByRole('textbox', { name: 'New note' });
const button = (name) => screen.getByRole('button', { name });
const click = (name) => userEvent.click(button(name));

async function openBook({ notes = saved, ready = true } = {}) {
  const api = mockApi({ notes });
  renderApp(bookPath);
  await screen.findByRole('heading', { name: 'Notes' });
  if (ready) loadMetadata();
  await waitFor(() =>
    expect(screen.queryByRole('status', { name: 'Loading notes' })).not.toBeInTheDocument(),
  );
  return api;
}

describe('the list', () => {
  it('shows notes in video order', async () => {
    await openBook();

    expect(items().map((item) => within(item).getByText(/thought/).textContent)).toEqual([
      'An early thought',
      'A later thought',
    ]);
    expect(button('Go to 01:05 in the video')).toHaveTextContent('01:05');
  });

  it('shows loading and empty states', async () => {
    const api = mockApi();
    const response = deferred();
    api.intercept('GET', '/notes', () => response.promise);
    renderApp(bookPath);
    expect(await screen.findByRole('status', { name: 'Loading notes' })).toBeInTheDocument();

    response.resolve({ ok: true, status: 200, json: async () => ({ data: [] }) });
    expect(await screen.findByText(/No notes yet/)).toBeInTheDocument();
  });

  it('can load again after a failure, keeping a note added meanwhile', async () => {
    const api = mockApi({ notes: saved });
    const recover = api.intercept('GET', '/notes', () => fail(500));
    renderApp(bookPath);
    expect(await screen.findByText('Saved notes didn’t load.')).toBeInTheDocument();

    await userEvent.type(input(), 'Added meanwhile');
    await click('Save note');
    expect(await screen.findByText('Added meanwhile')).toBeInTheDocument();

    recover();
    await click('Load notes again');
    expect(await screen.findByText('An early thought')).toBeInTheDocument();
    expect(items()).toHaveLength(3);
  });
});

describe('creating', () => {
  it('pins the note to the current position and clears the text once saved', async () => {
    const api = await openBook();
    playTo(30.25);
    expect(screen.getByText('Pins to')).toHaveTextContent('Pins to 00:30');
    const response = deferred();
    const release = api.intercept('POST', '/notes', () => response.promise);

    await userEvent.type(input(), '  In the middle ');
    await click('Save note');

    // Not cleared, and not listed, before the server has answered.
    expect(input()).toHaveValue('  In the middle ');
    expect(button('Saving…')).toBeDisabled();
    expect(items()).toHaveLength(2);
    expect(api.requests.at(-1).body).toEqual({ content: 'In the middle', timestamp: 30.25 });

    release();
    const data = makeNote('c', 30.25, 'In the middle');
    response.resolve({ ok: true, status: 201, json: async () => ({ data }) });

    await waitFor(() => expect(input()).toHaveValue(''));
    expect(items()).toHaveLength(3);
    expect(items()[1]).toHaveTextContent('In the middle');
    expect(screen.getByText('Note saved at 00:30')).toBeInTheDocument();
  });

  it('keeps the text after a failure, and can be repeated', async () => {
    const api = await openBook();
    const recover = api.intercept('POST', '/notes', () => fail(503));
    await userEvent.type(input(), 'Do not lose me');

    await click('Save note');

    expect(await screen.findByRole('alert')).toHaveTextContent('The note wasn’t saved.');
    expect(input()).toHaveValue('Do not lose me');
    expect(items()).toHaveLength(2);

    recover();
    await click('Save note');
    expect(await screen.findByText('Do not lose me', { selector: 'p' })).toBeInTheDocument();
    expect(input()).toHaveValue('');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('allows 1 to 2,000 characters', async () => {
    await openBook();
    expect(button('Save note')).toBeDisabled();
    await userEvent.type(input(), '   ');
    expect(button('Save note')).toBeDisabled();

    await userEvent.clear(input());
    await userEvent.click(input());
    await userEvent.paste('a'.repeat(2000));
    expect(button('Save note')).toBeEnabled();
    await userEvent.paste('a');
    expect(button('Save note')).toBeDisabled();
    expect(screen.getByText('2,001 of 2,000 characters')).toBeInTheDocument();
  });
});

describe('editing', () => {
  const editor = () => screen.getByRole('textbox', { name: 'Note' });

  it('starts from the existing text and saves only the content', async () => {
    const api = await openBook();
    await click('Edit note at 00:12');
    expect(editor()).toHaveValue('An early thought');
    expect(editor()).toHaveFocus();

    await userEvent.clear(editor());
    await userEvent.type(editor(), 'A better thought');
    await click('Save changes');

    expect(await screen.findByText('A better thought', { selector: 'p' })).toBeInTheDocument();
    expect(api.requests.at(-1)).toMatchObject({
      method: 'PUT',
      path: '/notes/a',
      body: { content: 'A better thought' },
    });
    expect(items()[0]).toHaveTextContent('00:12');
    expect(button('Edit note at 00:12')).toHaveFocus();
  });

  it('keeps unsaved changes after a failure', async () => {
    const api = await openBook();
    api.intercept('PUT', '/notes/a', () => fail(500));
    await click('Edit note at 00:12');
    await userEvent.type(editor(), ', extended');

    await click('Save changes');

    expect(await screen.findByRole('alert')).toHaveTextContent('Your changes weren’t saved.');
    expect(editor()).toHaveValue('An early thought, extended');
  });

  it('can be cancelled', async () => {
    const api = await openBook();
    await click('Edit note at 00:12');
    await userEvent.type(editor(), ' discarded');

    await click('Cancel');

    expect(screen.getByText('An early thought')).toBeInTheDocument();
    expect(api.requests.some(({ path }) => path === '/notes/a')).toBe(false);
  });
});

describe('deleting', () => {
  it('asks first', async () => {
    const api = await openBook();
    await click('Delete note at 00:12');
    expect(button('Keep it')).toHaveFocus();

    await click('Keep it');

    expect(items()).toHaveLength(2);
    expect(api.requests.some(({ method }) => method === 'DELETE')).toBe(false);
  });

  it('removes the note only once the server has confirmed', async () => {
    const api = await openBook();
    const response = deferred();
    api.intercept('DELETE', '/notes/a', () => response.promise);
    await click('Delete note at 00:12');
    await click('Delete note');
    expect(button('Deleting…')).toBeDisabled();
    expect(screen.getByText('An early thought')).toBeInTheDocument();

    response.resolve({ ok: true, status: 200, json: async () => ({ data: {} }) });

    await waitFor(() => expect(screen.queryByText('An early thought')).not.toBeInTheDocument());
    expect(screen.getByText('A later thought')).toBeInTheDocument();
  });

  it('keeps the note after a failure', async () => {
    const api = await openBook();
    api.intercept('DELETE', '/notes/a', () => fail(500));
    await click('Delete note at 00:12');

    await click('Delete note');

    expect(await screen.findByRole('alert')).toHaveTextContent('The note wasn’t deleted.');
    expect(screen.getByText('An early thought')).toBeInTheDocument();
    expect(button('Delete note')).toBeEnabled();
  });
});

describe('clicking a timestamp', () => {
  it('seeks while the video is playing, without stopping it', async () => {
    await openBook();
    await click('Play');
    playTo(50);

    await click('Go to 00:12 in the video');

    expect(getVideo().currentTime).toBe(12);
    expect(getVideo().paused).toBe(false);
  });

  it('waits for a video that has not loaded, and wins over the saved position', async () => {
    const api = mockApi({ notes: saved, progress: { position: 40, version: 5 } });
    renderApp(bookPath);
    await userEvent.click(await screen.findByRole('button', { name: 'Go to 01:05 in the video' }));
    expect(getVideo().currentTime).toBe(0);

    loadMetadata();

    await waitFor(() => expect(screen.queryByText(/Finding/)).not.toBeInTheDocument());
    expect(getVideo().currentTime).toBe(65);
    expect(api.requests.some(({ path }) => path.endsWith('/progress'))).toBe(true);
  });

  it('goes to the end, and says why, if the note is past it', async () => {
    await openBook({ ready: false });
    loadMetadata(10);

    await click('Go to 00:12 in the video');

    expect(getVideo().currentTime).toBe(10);
    expect(screen.getByText(/The video ends before 00:12/)).toBeInTheDocument();
  });
});
