import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { vi } from 'vitest';
import ToastProvider from '../../src/components/ui/ToastProvider.jsx';
import { routes } from '../../src/routes.jsx';

export const BOOK_ID = '665000000000000000000001';

export const books = [
  ['How Rivers Remember', 'Tomás Arriaga', 'Nonfiction', '665000000000000000000005'],
  ['The Salt Cartographer', 'Maren Okafor', 'Fiction', BOOK_ID],
].map(([title, author, category, _id]) => ({
  _id,
  title,
  author,
  category,
  description: `About ${title}`,
  coverImage: 'https://example.com/cover.png',
  videoUrl: 'https://example.com/video.mp4',
}));

export const makeNote = (id, timestamp, content) => ({
  _id: id,
  bookId: BOOK_ID,
  content,
  timestamp,
  createdAt: '2026-01-01T12:00:00.000Z',
  updatedAt: '2026-01-01T12:00:00.000Z',
});

const reply = (status, payload) =>
  Promise.resolve({
    ok: status < 400,
    status,
    json: async () => payload,
    arrayBuffer: async () => new TextEncoder().encode('%PDF-1.3 fake').buffer,
  });
const notFound = (code) => reply(404, { error: { code, message: 'Not found' } });

/**
 * Replaces fetch with a small in-memory version of the API. `requests` records every
 * call. `intercept(method, pathEnd, respond)` overrides matching calls until the
 * function it returns is called; `respond` can return `fail(status)` or a promise.
 */
export const usageOf = (remaining, { available = true, resetAllowed = false } = {}) => ({
  limit: 10,
  used: 10 - remaining,
  remaining,
  resetsAt: '2026-12-19T00:00:00.000Z',
  available,
  resetAllowed,
});

export function mockApi({
  notes = [],
  progress = { position: 0, version: 0 },
  usage = usageOf(10),
} = {}) {
  const requests = [];
  const overrides = new Set();
  const stored = { notes: [...notes], progress };
  let nextId = 1;

  function respond(method, path, query, body) {
    const [, resource, id, child] = path.split('/');
    if (resource === 'ai' && method === 'POST')
      return reply(200, { data: { ...usage, used: 0, remaining: 10 } });
    if (resource === 'ai') return reply(200, { data: usage });
    if (resource === 'books' && !id) {
      const category = query.get('category');
      return reply(200, { data: books.filter((b) => !category || b.category === category) });
    }
    if (resource === 'books' && !child) {
      const book = books.find(({ _id }) => _id === id);
      return book ? reply(200, { data: book }) : notFound('BOOK_NOT_FOUND');
    }
    if (child === 'pdf') {
      const book = books.find(({ _id }) => _id === id);
      return book ? reply(200, null) : notFound('BOOK_NOT_FOUND');
    }
    if (child === 'progress') {
      if (method === 'PUT') stored.progress = { position: body.position, version: body.version };
      return reply(200, { data: { ...stored.progress, applied: true } });
    }
    if (child === 'notes' && method === 'GET') return reply(200, { data: stored.notes });
    if (child === 'notes') {
      const note = makeNote(`new-${nextId++}`, body.timestamp, body.content);
      stored.notes.push(note);
      return reply(201, { data: note });
    }
    const note = stored.notes.find(({ _id }) => _id === id);
    if (!note) return notFound('NOTE_NOT_FOUND');
    if (method === 'DELETE') return reply(200, { data: { _id: id, deleted: true } });
    return reply(200, { data: { ...note, ...body, updatedAt: '2026-01-02T12:00:00.000Z' } });
  }

  vi.stubGlobal('fetch', (url, { method, body: text, signal, keepalive }) => {
    const { pathname: path, searchParams } = new URL(url);
    const body = text && JSON.parse(text);
    requests.push({ method, path, body, keepalive, search: searchParams.toString() });
    const override = [...overrides].find((o) => o.method === method && path.endsWith(o.pathEnd));
    const response = override ? override.respond() : respond(method, path, searchParams, body);
    return new Promise((resolve, reject) => {
      signal?.addEventListener('abort', () => reject(signal.reason));
      Promise.resolve(response).then(resolve, reject);
    });
  });

  return {
    requests,
    saves: () => requests.filter((r) => r.method === 'PUT' && r.path.endsWith('/progress')),
    intercept(method, pathEnd, respondWith) {
      const override = { method, pathEnd, respond: respondWith };
      overrides.add(override);
      return () => overrides.delete(override);
    },
  };
}

export const fail = (status) => reply(status, { error: { code: 'X', message: 'internal detail' } });

export function deferred() {
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

export function renderApp(path = '/') {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const view = render(
    <ToastProvider>
      <RouterProvider router={router} />
    </ToastProvider>,
  );
  return { router, ...view };
}

export const bookPath = `/books/${BOOK_ID}`;
