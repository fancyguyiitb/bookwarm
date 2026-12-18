/**
 * A short reason for a failed request, in the reader's terms. Server messages are
 * never shown, because they can describe internals.
 */
export function describeError(error) {
  if (error?.status === 0) return 'The server can’t be reached. Check your connection.';
  if (error?.status >= 500) return 'Something went wrong on our side. Try again in a moment.';
  if (error?.code === 'NOTE_NOT_FOUND') return 'This note no longer exists.';
  if (error?.code === 'BOOK_NOT_FOUND') return 'This book no longer exists.';
  if (error?.status === 413) return 'That’s too long to save.';
  if (error?.status === 400) return 'That isn’t allowed.';
  return 'Try again.';
}
