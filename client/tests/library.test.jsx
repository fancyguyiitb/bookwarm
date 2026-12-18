import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { books, fail, mockApi, renderApp } from './helpers/app.jsx';

const titles = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);

it('shows a loading state, then every book', async () => {
  mockApi();
  renderApp();

  expect(screen.getByRole('status', { name: 'Loading books' })).toBeInTheDocument();
  expect(await screen.findByText('How Rivers Remember')).toBeInTheDocument();
  expect(titles()).toEqual(['How Rivers Remember', 'The Salt Cartographer']);
  expect(screen.getByText('by Maren Okafor')).toBeInTheDocument();
  expect(screen.getByText('About The Salt Cartographer')).toBeInTheDocument();
  expect(screen.queryByRole('status', { name: 'Loading books' })).not.toBeInTheDocument();
});

const bookListRequests = (api) => api.requests.filter(({ path }) => path === '/books');

it('filters in the browser, without another request, and marks the selection', async () => {
  const api = mockApi();
  const { router } = renderApp();
  await screen.findByText('How Rivers Remember');
  expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');

  await userEvent.click(screen.getByRole('button', { name: 'Fiction' }));

  expect(titles()).toEqual(['The Salt Cartographer']);
  expect(screen.getByRole('button', { name: 'Fiction' })).toHaveAttribute('aria-pressed', 'true');
  expect(router.state.location.search).toBe('?category=Fiction');

  await userEvent.click(screen.getByRole('button', { name: 'Nonfiction' }));
  expect(titles()).toEqual(['How Rivers Remember']);
  await userEvent.click(screen.getByRole('button', { name: 'All' }));
  expect(titles()).toEqual(['How Rivers Remember', 'The Salt Cartographer']);

  expect(bookListRequests(api)).toEqual([expect.objectContaining({ search: '' })]);
});

it('applies a category from the address', async () => {
  mockApi();
  renderApp('/?category=Nonfiction');

  await screen.findByText('How Rivers Remember');
  expect(titles()).toEqual(['How Rivers Remember']);
});

it('reuses the loaded list after visiting a book, with no loading state', async () => {
  const api = mockApi();
  renderApp();
  await userEvent.click(await screen.findByRole('link', { name: 'The Salt Cartographer' }));
  await screen.findByRole('heading', { level: 1, name: 'The Salt Cartographer' });

  await userEvent.click(screen.getByRole('link', { name: 'Back to the library' }));

  expect(screen.queryByRole('status', { name: 'Loading books' })).not.toBeInTheDocument();
  expect(titles()).toEqual(['How Rivers Remember', 'The Salt Cartographer']);
  expect(bookListRequests(api)).toHaveLength(1);
});

it('explains a failure without server details, and does not keep it', async () => {
  const api = mockApi();
  const recover = api.intercept('GET', '/books', () => fail(503));
  renderApp();

  expect(await screen.findByRole('alert')).toHaveTextContent('The books didn’t load');
  expect(
    await screen.findByText(
      'The books didn’t load. Something went wrong on our side. Try again in a moment.',
    ),
  ).toBeInTheDocument();
  expect(document.body).not.toHaveTextContent('internal detail');

  recover();
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('How Rivers Remember')).toBeInTheDocument();
  expect(bookListRequests(api)).toHaveLength(2);
});

const respondWith = (data) => () => ({ ok: true, status: 200, json: async () => ({ data }) });

it('explains an empty category', async () => {
  const api = mockApi();
  api.intercept('GET', '/books', respondWith(books.filter((b) => b.category === 'Nonfiction')));
  renderApp('/?category=Fiction');

  expect(await screen.findByText('No fiction yet')).toBeInTheDocument();
});

it('explains an empty library', async () => {
  const api = mockApi();
  api.intercept('GET', '/books', respondWith([]));
  renderApp();

  expect(await screen.findByText('The library is empty')).toBeInTheDocument();
});

it('opens a book and returns to the library', async () => {
  mockApi();
  renderApp();

  await userEvent.click(await screen.findByRole('link', { name: 'The Salt Cartographer' }));
  expect(
    await screen.findByRole('heading', { level: 1, name: 'The Salt Cartographer' }),
  ).toBeInTheDocument();

  await userEvent.click(screen.getByRole('link', { name: 'Back to the library' }));
  expect(await screen.findByText('How Rivers Remember')).toBeInTheDocument();
});

it('explains a book that does not exist', async () => {
  mockApi();
  renderApp('/books/nope');

  expect(await screen.findByText('Book not found')).toBeInTheDocument();
  expect(await screen.findByText('That book doesn’t exist.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Back to the library' })).toBeInTheDocument();
});

it('can try again when a book fails to load', async () => {
  const api = mockApi();
  const recover = api.intercept('GET', '/books/665000000000000000000001', () =>
    Promise.reject(new TypeError('Failed to fetch')),
  );
  renderApp('/books/665000000000000000000001');
  expect(await screen.findByRole('alert')).toHaveTextContent('The server can’t be reached');
  expect(
    await screen.findByText(/^The book didn’t load\. The server can’t be reached/),
  ).toBeInTheDocument();

  recover();
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('by Maren Okafor')).toBeInTheDocument();
});

it('explains an unknown address', async () => {
  mockApi();
  renderApp('/nowhere');

  expect(await screen.findByText('There is no page at this address')).toBeInTheDocument();
});
