/**
 * The page each book was left open at, kept in this browser like note drafts. Unlike the
 * video position it isn't saved on the server: it is a bookmark, not progress, and
 * storage that is unavailable only means the book opens at the start.
 */
const PREFIX = 'bookwarm:page:';

export function readPage(bookId) {
  try {
    const value = Number(localStorage.getItem(PREFIX + bookId));
    return Number.isInteger(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

export function writePage(bookId, page) {
  try {
    if (page > 1) localStorage.setItem(PREFIX + bookId, String(page));
    else localStorage.removeItem(PREFIX + bookId);
  } catch {
    // Storage is unavailable; the book will open at the start next time.
  }
}
