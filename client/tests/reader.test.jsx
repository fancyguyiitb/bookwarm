import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  clampPage,
  describePages,
  nextPage,
  pagesShownWith,
  previousPage,
} from '../src/utils/spreads.js';
import { BOOK_ID, bookPath, fail, mockApi, renderApp } from './helpers/app.jsx';
import { fakePdf } from './helpers/pdf.js';

const pdfRequests = (api) => api.requests.filter(({ path }) => path.endsWith('/pdf'));
const pageLabel = () => screen.getByText(/^Pages? [0-9–]+ of [0-9]+$/);
const button = (name) => screen.getByRole('button', { name });

/** Makes the reader as wide as a desktop window, so it shows facing pages. */
function wideScreen() {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    width: 1000,
    height: 0,
    top: 0,
    left: 0,
    right: 1000,
    bottom: 0,
  });
}

async function openBook() {
  const api = mockApi();
  const view = renderApp(bookPath);
  await screen.findByText('Page 1 of 12');
  return { api, ...view };
}

describe('loading the book', () => {
  it('fetches nothing on the library page, and the PDF once on the book page', async () => {
    const api = mockApi();
    const { router } = renderApp('/');
    await screen.findByText('The Salt Cartographer');
    expect(pdfRequests(api)).toHaveLength(0);
    expect(fakePdf.opened).toBe(0);

    await userEvent.click(screen.getByRole('link', { name: /The Salt Cartographer/ }));

    expect(await screen.findByText('Page 1 of 12')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(bookPath);
    expect(pdfRequests(api)).toEqual([expect.objectContaining({ path: `/books/${BOOK_ID}/pdf` })]);
    expect(fakePdf.opened).toBe(1);
  });

  it('says it is opening the book while the file downloads', async () => {
    const api = mockApi();
    let release;
    api.intercept('GET', '/pdf', () => new Promise((resolve) => (release = resolve)));
    renderApp(bookPath);

    expect(await screen.findByText('Opening the book…')).toBeInTheDocument();
    release({ ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(4) });
    expect(await screen.findByText('Page 1 of 12')).toBeInTheDocument();
  });

  it('explains a failure and opens the book on a second try', async () => {
    const api = mockApi();
    const recover = api.intercept('GET', '/pdf', () => fail(503));
    renderApp(bookPath);

    expect(await screen.findByText('The book didn’t open.')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong on our side');
    // The rest of the page still works.
    expect(screen.getByRole('heading', { name: 'Notes' })).toBeInTheDocument();

    recover();
    await userEvent.click(button('Open the book again'));
    expect(await screen.findByText('Page 1 of 12')).toBeInTheDocument();
  });

  it('closes the PDF when the reader leaves the book', async () => {
    const { router } = await openBook();

    await router.navigate('/');

    await waitFor(() => expect(fakePdf.destroyed).toBe(1));
  });
});

describe('turning pages, one at a time on a narrow screen', () => {
  it('turns with the buttons, and stops at both ends', async () => {
    await openBook();
    expect(button('Previous page')).toBeDisabled();

    await userEvent.click(button('Next page'));
    expect(pageLabel()).toHaveTextContent('Page 2 of 12');
    await userEvent.click(button('Previous page'));
    expect(pageLabel()).toHaveTextContent('Page 1 of 12');

    fireEvent.change(screen.getByRole('slider', { name: 'Go to page' }), {
      target: { value: '12' },
    });
    expect(pageLabel()).toHaveTextContent('Page 12 of 12');
    expect(button('Next page')).toBeDisabled();
  });

  it('turns with the arrow, Page Up/Down, Home and End keys', async () => {
    await openBook();
    screen.getByRole('group', { name: /Use the arrow keys/ }).focus();

    await userEvent.keyboard('{ArrowRight}{ArrowRight}');
    expect(pageLabel()).toHaveTextContent('Page 3 of 12');
    await userEvent.keyboard('{ArrowLeft}');
    expect(pageLabel()).toHaveTextContent('Page 2 of 12');
    await userEvent.keyboard('{End}');
    expect(pageLabel()).toHaveTextContent('Page 12 of 12');
    await userEvent.keyboard('{PageUp}');
    expect(pageLabel()).toHaveTextContent('Page 11 of 12');
    await userEvent.keyboard('{Home}');
    expect(pageLabel()).toHaveTextContent('Page 1 of 12');
  });

  it('gives screen readers the words of the page shown', async () => {
    await openBook();
    expect(await screen.findByText('Text of page 1')).toBeInTheDocument();

    await userEvent.click(button('Next page'));

    expect(await screen.findByText('Text of page 2')).toBeInTheDocument();
    expect(screen.queryByText('Text of page 1')).not.toBeInTheDocument();
  });
});

describe('facing pages on a wide screen', () => {
  it('opens like a book: page 1 alone, then pairs, drawing both pages of each', async () => {
    wideScreen();
    await openBook();
    await waitFor(() => expect(fakePdf.rendered).toContain(1));

    await userEvent.click(button('Next page'));
    expect(pageLabel()).toHaveTextContent('Pages 2–3 of 12');
    await waitFor(() => expect(fakePdf.rendered).toEqual(expect.arrayContaining([2, 3])));

    await userEvent.click(button('Next page'));
    expect(pageLabel()).toHaveTextContent('Pages 4–5 of 12');
    await userEvent.click(button('Previous page'));
    expect(pageLabel()).toHaveTextContent('Pages 2–3 of 12');
  });

  it('ends on the last page alone when the book has an even number of pages', async () => {
    wideScreen();
    await openBook();

    screen.getByRole('group', { name: /Use the arrow keys/ }).focus();
    await userEvent.keyboard('{End}');

    expect(pageLabel()).toHaveTextContent('Page 12 of 12');
    expect(button('Next page')).toBeDisabled();
  });
});

describe('remembering the place', () => {
  it('opens the book where it was left', async () => {
    const first = await openBook();
    await userEvent.click(button('Next page'));
    await userEvent.click(button('Next page'));
    first.unmount();

    mockApi();
    renderApp(bookPath);
    expect(await screen.findByText('Page 3 of 12')).toBeInTheDocument();
  });

  it('opens at the last page when the remembered page is past the end', async () => {
    localStorage.setItem(`bookwarm:page:${BOOK_ID}`, '40');
    mockApi();
    renderApp(bookPath);

    expect(await screen.findByText('Page 12 of 12')).toBeInTheDocument();
  });
});

describe('page layout', () => {
  it('pairs pages the way a printed book does', () => {
    expect(pagesShownWith(1, 12, 'spread')).toEqual([null, 1]);
    expect(pagesShownWith(2, 12, 'spread')).toEqual([2, 3]);
    expect(pagesShownWith(3, 12, 'spread')).toEqual([2, 3]);
    expect(pagesShownWith(12, 12, 'spread')).toEqual([12, null]);
    expect(pagesShownWith(11, 11, 'spread')).toEqual([10, 11]);
    expect(pagesShownWith(5, 12, 'single')).toEqual([5]);
  });

  it('moves a whole view at a time, and stops at the ends', () => {
    expect(nextPage(1, 12, 'spread')).toBe(2);
    expect(nextPage(3, 12, 'spread')).toBe(4);
    expect(nextPage(12, 12, 'spread')).toBeNull();
    expect(nextPage(10, 11, 'spread')).toBeNull();
    expect(previousPage(4, 12, 'spread')).toBe(2);
    expect(previousPage(2, 12, 'spread')).toBe(1);
    expect(previousPage(1, 12, 'spread')).toBeNull();
    expect(nextPage(4, 12, 'single')).toBe(5);
    expect(previousPage(1, 12, 'single')).toBeNull();
  });

  it('keeps a remembered page inside the book', () => {
    expect(clampPage(40, 12)).toBe(12);
    expect(clampPage(0, 12)).toBe(1);
    expect(clampPage(null, 12)).toBe(1);
    expect(clampPage(2.5, 12)).toBe(1);
  });

  it('describes what is shown', () => {
    expect(describePages([null, 1], 12)).toBe('Page 1 of 12');
    expect(describePages([4, 5], 12)).toBe('Pages 4–5 of 12');
    expect(describePages([7], 12)).toBe('Page 7 of 12');
  });
});
