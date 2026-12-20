import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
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
    expect(
      await screen.findByText(/^Saved notes didn’t load\. Something went wrong/),
    ).toBeInTheDocument();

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
    expect(screen.getByRole('checkbox', { name: 'Pin to 00:30' })).toBeChecked();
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

    expect(
      await screen.findByText(
        'Note not saved. Something went wrong on our side. Try again in a moment.',
      ),
    ).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('internal detail');
    expect(input()).toHaveValue('Do not lose me');
    expect(items()).toHaveLength(2);

    recover();
    await click('Save note');
    expect(await screen.findByText('Do not lose me', { selector: 'p' })).toBeInTheDocument();
    expect(input()).toHaveValue('');
    expect(screen.queryByText(/Note not saved/)).not.toBeInTheDocument();
  });

  it.each([
    ['', 'Write something before saving.'],
    ['   ', 'Write something before saving.'],
  ])('explains why %j cannot be saved, and keeps it', async (text, message) => {
    const api = await openBook();
    await userEvent.click(input());
    if (text) await userEvent.paste(text);

    await click('Save note');

    expect(screen.getByText(message)).toBeInTheDocument();
    expect(input()).toHaveValue(text);
    expect(api.requests.some(({ method }) => method === 'POST')).toBe(false);
  });

  it('counts characters as you type, ignoring spaces at the ends', async () => {
    await openBook();
    const counter = screen.getByText('0/2000 characters');
    expect(counter).not.toHaveClass('text-danger');

    await userEvent.type(input(), '  Hello ');
    expect(counter).toHaveTextContent('5/2000 characters');
  });

  it('turns the counter red when 50 characters are left, and accepts exactly 2,000', async () => {
    await openBook();
    await userEvent.click(input());
    await userEvent.paste('a'.repeat(1949));
    expect(screen.getByText('1949/2000 characters')).not.toHaveClass('text-danger');

    await userEvent.type(input(), 'a');
    expect(screen.getByText('1950/2000 characters')).toHaveClass('text-danger');

    await userEvent.paste('a'.repeat(50));
    expect(screen.getByText('2000/2000 characters')).toHaveClass('text-danger');
    expect(button('Save note')).toBeEnabled();

    await click('Save note');
    expect(await screen.findByText('Note saved at 00:00')).toBeInTheDocument();
  });

  it('disables saving past 2,000 characters, and enables it again once shortened', async () => {
    const api = await openBook();
    await userEvent.click(input());
    await userEvent.paste('a'.repeat(2003));

    expect(screen.getByText('2003/2000 characters. Remove 3 to save.')).toHaveClass('text-danger');
    expect(input()).toHaveAttribute('aria-invalid', 'true');
    expect(button('Save note')).toBeDisabled();
    await userEvent.click(button('Save note'));
    expect(api.requests.some(({ method }) => method === 'POST')).toBe(false);

    await userEvent.type(input(), '{Backspace}{Backspace}{Backspace}');
    expect(screen.getByText('2000/2000 characters')).toBeInTheDocument();
    expect(button('Save note')).toBeEnabled();
  });

  it('lets an error message be dismissed', async () => {
    await openBook();
    await click('Save note');
    expect(screen.getByText('Write something before saving.')).toBeInTheDocument();

    await click('Dismiss');

    expect(screen.queryByText('Write something before saving.')).not.toBeInTheDocument();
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

    expect(await screen.findByText(/^Changes not saved\./)).toBeInTheDocument();
    expect(editor()).toHaveValue('An early thought, extended');
  });

  it('disables saving changes past 2,000 characters', async () => {
    await openBook();
    await click('Edit note at 00:12');
    expect(screen.getByText('16/2000 characters')).toBeInTheDocument();

    await userEvent.paste('a'.repeat(1990));
    expect(screen.getByText('2006/2000 characters. Remove 6 to save.')).toHaveClass('text-danger');
    expect(button('Save changes')).toBeDisabled();
  });

  it('can be cancelled', async () => {
    const api = await openBook();
    await click('Edit note at 00:12');
    await userEvent.type(editor(), ' discarded');

    await click('Cancel');

    expect(screen.getByText('An early thought')).toBeInTheDocument();
    expect(api.requests.some(({ path }) => path === '/notes/a')).toBe(false);
  });

  it('refuses empty content, and explains why', async () => {
    const api = await openBook();
    await click('Edit note at 00:12');
    await userEvent.clear(editor());

    await click('Save changes');

    expect(screen.getByText('Write something before saving.')).toBeInTheDocument();
    expect(editor()).toHaveValue('');
    expect(api.requests.some(({ method }) => method === 'PUT')).toBe(false);
  });

  it('explains that a note was deleted elsewhere', async () => {
    const api = await openBook();
    api.intercept('PUT', '/notes/a', () => ({
      ok: false,
      status: 404,
      json: async () => ({ error: { code: 'NOTE_NOT_FOUND', message: 'Note not found' } }),
    }));
    await click('Edit note at 00:12');
    await userEvent.type(editor(), '!');

    await click('Save changes');

    expect(
      await screen.findByText('Changes not saved. This note no longer exists.'),
    ).toBeInTheDocument();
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

    expect(await screen.findByText(/^Note not deleted\./)).toBeInTheDocument();
    expect(screen.getByText('An early thought')).toBeInTheDocument();
    expect(button('Delete note')).toBeEnabled();
  });
});

describe('unsent text', () => {
  /** Like reloading the page: everything on it is gone, and only the browser's storage is left. */
  async function reopenBook(options) {
    cleanup();
    return openBook(options);
  }

  const editor = () => screen.getByRole('textbox', { name: 'Note' });

  it('brings back a new note after a reload, and forgets it once saved', async () => {
    await openBook();
    await userEvent.type(input(), 'Half a thought');

    await reopenBook();
    expect(input()).toHaveValue('Half a thought');

    await click('Save note');
    expect(await screen.findByText('Half a thought', { selector: 'p' })).toBeInTheDocument();
    await reopenBook();
    expect(input()).toHaveValue('');
  });

  it('keeps a new note that failed to save, even after a reload', async () => {
    const api = await openBook();
    api.intercept('POST', '/notes', () => fail(503));
    await userEvent.type(input(), 'Do not lose me');
    await click('Save note');
    expect(await screen.findByText(/^Note not saved\./)).toBeInTheDocument();

    await reopenBook();
    expect(input()).toHaveValue('Do not lose me');
  });

  it('keeps unsent text for each book separately', async () => {
    await openBook();
    await userEvent.type(input(), 'About this book');
    expect(localStorage.getItem('bookwarm:draft:new-note:665000000000000000000001')).toBe(
      'About this book',
    );
    expect(localStorage).toHaveLength(1);
  });

  it('brings back unsaved changes to a note, and forgets them once saved', async () => {
    await openBook();
    await click('Edit note at 00:12');
    await userEvent.type(editor(), ', reworded');

    await reopenBook();
    expect(screen.getByText('An early thought', { selector: 'p' })).toBeInTheDocument();
    await click('Edit note at 00:12');
    expect(editor()).toHaveValue('An early thought, reworded');
    expect(screen.getByText('Your unsaved changes are back.')).toBeInTheDocument();

    await click('Save changes');
    expect(await screen.findByText('An early thought, reworded', { selector: 'p' })).toBeVisible();
    expect(localStorage).toHaveLength(0);
  });

  it('forgets changes that were cancelled, but not when only a delete was cancelled', async () => {
    await openBook();
    await click('Edit note at 00:12');
    await userEvent.type(editor(), ', reworded');
    await reopenBook();
    await click('Delete note at 00:12');
    await click('Keep it');
    expect(localStorage).toHaveLength(1);

    await click('Edit note at 00:12');
    await click('Cancel');
    expect(localStorage).toHaveLength(0);
    await click('Edit note at 00:12');
    expect(editor()).toHaveValue('An early thought');
  });

  it('still works when the browser refuses to store anything', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });
    await openBook();
    await userEvent.type(input(), 'Still typing');
    expect(input()).toHaveValue('Still typing');

    await click('Save note');
    expect(await screen.findByText('Still typing', { selector: 'p' })).toBeInTheDocument();
  });
});

describe('notes without a time', () => {
  const general = makeNote('g', null, 'About the whole book');

  it('are listed after the pinned notes, with no time to click', async () => {
    await openBook({ notes: [general, ...saved] });

    expect(items().map((item) => within(item).getByText(/thought|whole/).textContent)).toEqual([
      'An early thought',
      'A later thought',
      'About the whole book',
    ]);
    const item = items()[2];
    expect(within(item).queryByRole('button', { name: /^Go to/ })).not.toBeInTheDocument();
    expect(item).not.toHaveTextContent(/\d\d:\d\d/);
    expect(within(item).getByRole('button', { name: 'Edit note without a time' })).toBeVisible();
  });

  it('leaves the video where it is when the note is clicked', async () => {
    await openBook({ notes: [general] });
    playTo(7);

    await userEvent.click(screen.getByText('About the whole book'));

    expect(getVideo().currentTime).toBe(7);
  });

  it('can be added by unticking the pin', async () => {
    const api = await openBook();
    playTo(30);
    await userEvent.type(input(), 'Not about any one moment');

    await userEvent.click(screen.getByRole('checkbox', { name: 'Pin to 00:30' }));
    expect(screen.getByRole('checkbox', { name: 'Pin to the video' })).not.toBeChecked();
    await click('Save note');

    expect(await screen.findByText('Note saved')).toBeInTheDocument();
    expect(api.requests.at(-1).body).toEqual({
      content: 'Not about any one moment',
      timestamp: null,
    });
    expect(items().at(-1)).toHaveTextContent('Not about any one moment');
    expect(within(items().at(-1)).queryByRole('button', { name: /^Go to/ })).toBeNull();
  });

  it('can be edited and deleted like any other note', async () => {
    await openBook({ notes: [general] });

    await click('Edit note without a time');
    const editor = screen.getByRole('textbox', { name: 'Note' });
    await userEvent.clear(editor);
    await userEvent.type(editor, 'Still about the whole book');
    await click('Save changes');
    expect(await screen.findByText('Still about the whole book')).toBeInTheDocument();

    await click('Delete note without a time');
    await click('Delete note');
    await waitFor(() => expect(items()).toHaveLength(0));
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
