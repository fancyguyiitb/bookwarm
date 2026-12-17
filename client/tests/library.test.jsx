import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { fail, mockApi, renderApp } from './helpers/app.jsx';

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

it('filters through the API and marks the selected category', async () => {
  const api = mockApi();
  const { router } = renderApp();
  await screen.findByText('How Rivers Remember');
  expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');

  await userEvent.click(screen.getByRole('button', { name: 'Fiction' }));

  expect(await screen.findByText('The Salt Cartographer')).toBeInTheDocument();
  expect(titles()).toEqual(['The Salt Cartographer']);
  expect(api.requests.at(-1)).toMatchObject({ path: '/books', search: 'category=Fiction' });
  expect(screen.getByRole('button', { name: 'Fiction' })).toHaveAttribute('aria-pressed', 'true');
  expect(router.state.location.search).toBe('?category=Fiction');

  await userEvent.click(screen.getByRole('button', { name: 'All' }));
  expect(await screen.findByText('How Rivers Remember')).toBeInTheDocument();
});

it('ignores a slow response for a category that is no longer selected', async () => {
  const api = mockApi();
  renderApp();
  await screen.findByText('How Rivers Remember');
  const stop = api.intercept('GET', '/books', () => new Promise(() => {}));
  await userEvent.click(screen.getByRole('button', { name: 'Fiction' }));
  stop();

  await userEvent.click(screen.getByRole('button', { name: 'Nonfiction' }));

  expect(await screen.findByText('How Rivers Remember')).toBeInTheDocument();
  expect(titles()).toEqual(['How Rivers Remember']);
});

it('explains a failure without server details and can try again', async () => {
  const api = mockApi();
  const recover = api.intercept('GET', '/books', () => fail(503));
  renderApp();

  expect(await screen.findByRole('alert')).toHaveTextContent('The books didn’t load');
  expect(document.body).not.toHaveTextContent('internal detail');

  recover();
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('How Rivers Remember')).toBeInTheDocument();
});

it('explains an empty category', async () => {
  const api = mockApi();
  api.intercept('GET', '/books', () => ({
    ok: true,
    status: 200,
    json: async () => ({ data: [] }),
  }));
  renderApp('/?category=Fiction');

  expect(await screen.findByText('No fiction yet')).toBeInTheDocument();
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
  expect(screen.getByRole('link', { name: 'Back to the library' })).toBeInTheDocument();
});

it('can try again when a book fails to load', async () => {
  const api = mockApi();
  const recover = api.intercept('GET', '/books/665000000000000000000001', () =>
    Promise.reject(new TypeError('Failed to fetch')),
  );
  renderApp('/books/665000000000000000000001');
  expect(await screen.findByRole('alert')).toHaveTextContent('The server can’t be reached');

  recover();
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('by Maren Okafor')).toBeInTheDocument();
});

it('explains an unknown address', async () => {
  mockApi();
  renderApp('/nowhere');

  expect(await screen.findByText('There is no page at this address')).toBeInTheDocument();
});
