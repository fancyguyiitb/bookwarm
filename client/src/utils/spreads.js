/**
 * How a book's pages are laid out on screen. A printed book opens with page 1 alone on
 * the right, then shows pages side by side: 2 and 3, 4 and 5, and so on. `null` marks the
 * side of a spread with no page, the inside of the cover.
 *
 * Positions are always kept as a page number, not a spread, so that switching between
 * one page and two (by resizing the window) never loses the reader's place.
 */

/** The pages shown together with `page`: one in single mode, a spread otherwise. */
export function pagesShownWith(page, pageCount, mode) {
  if (mode === 'single') return [page];
  const left = page % 2 === 0 ? page : page - 1;
  const right = left + 1;
  return [left >= 1 ? left : null, right <= pageCount ? right : null];
}

/** The first page of the view after the one showing `page`, or null at the end. */
export function nextPage(page, pageCount, mode) {
  const shown = pagesShownWith(page, pageCount, mode).filter(Boolean);
  const next = shown.at(-1) + 1;
  return next <= pageCount ? next : null;
}

/** The first page of the view before the one showing `page`, or null at the start. */
export function previousPage(page, pageCount, mode) {
  const shown = pagesShownWith(page, pageCount, mode).filter(Boolean);
  const previous = shown[0] - 1;
  if (previous < 1) return null;
  return pagesShownWith(previous, pageCount, mode).filter(Boolean)[0];
}

/** Keeps a remembered page inside the book, for a book that has become shorter. */
export const clampPage = (page, pageCount) =>
  Number.isInteger(page) ? Math.min(Math.max(page, 1), pageCount) : 1;

/** "Page 1 of 12" or "Pages 4–5 of 12". */
export function describePages(pages, pageCount) {
  const shown = pages.filter(Boolean);
  const range = shown.length === 2 ? `Pages ${shown[0]}–${shown[1]}` : `Page ${shown[0]}`;
  return `${range} of ${pageCount}`;
}
