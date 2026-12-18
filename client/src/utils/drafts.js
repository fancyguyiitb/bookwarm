/**
 * Unsent note text, kept in this browser's localStorage so that a reload, a closed tab or a
 * failed save doesn't lose it. Drafts never leave the browser. If storage is unavailable
 * (private browsing, full, or blocked), drafts simply aren't kept: typing must never fail.
 */
const PREFIX = 'bookwarm:draft:';

export const newNoteDraftKey = (bookId) => `new-note:${bookId}`;
export const editDraftKey = (noteId) => `edit:${noteId}`;

export function readDraft(key) {
  try {
    return localStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
}

/** Keeps the text, or forgets the draft when there's nothing worth keeping. */
export function writeDraft(key, text) {
  try {
    if (text.trim()) localStorage.setItem(PREFIX + key, text);
    else localStorage.removeItem(PREFIX + key);
  } catch {
    // Storage is unavailable; the text still lives on the page.
  }
}

export function clearDraft(key) {
  writeDraft(key, '');
}
