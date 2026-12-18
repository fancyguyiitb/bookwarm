export const NOTE_MAX_LENGTH = 2000;

/** How many characters will be saved: the server ignores spaces at the ends. */
export function countCharacters(content) {
  return content.trim().length;
}

export function isTooLong(content) {
  return countCharacters(content) > NOTE_MAX_LENGTH;
}

/**
 * Applies the server's rules: 1 to 2,000 characters, ignoring spaces at the ends.
 * Returns why the content can't be saved, or null if it can.
 */
export function checkContent(content) {
  const length = countCharacters(content);
  if (length === 0) return 'Write something before saving.';
  if (length > NOTE_MAX_LENGTH) {
    return `Notes can be up to ${NOTE_MAX_LENGTH.toLocaleString('en')} characters. Shorten this one to save it.`;
  }
  return null;
}
