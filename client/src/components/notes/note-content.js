export const NOTE_MAX_LENGTH = 2000;

/** The same rules as the server: 1 to 2,000 characters, ignoring spaces at the ends. */
export function isValidContent(content) {
  const { length } = content.trim();
  return length > 0 && length <= NOTE_MAX_LENGTH;
}
