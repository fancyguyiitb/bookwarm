/** Turns a failed request into advice for the reader, without repeating server details. */
export function describeError(error) {
  if (error?.status === 0) {
    return 'The server can’t be reached. Check your connection, then try again.';
  }
  if (error?.status >= 500) return 'The server has a problem right now. Try again in a moment.';
  if (error?.code === 'NOTE_NOT_FOUND') return 'This note no longer exists.';
  if (error?.code === 'BOOK_NOT_FOUND') return 'This book no longer exists.';
  return 'That didn’t work. Try again.';
}
