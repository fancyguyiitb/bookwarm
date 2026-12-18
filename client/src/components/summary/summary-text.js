const BULLET = /^[-*•]\s+/;
export const MAX_BULLETS = 5;

/**
 * Splits summary text, complete or still streaming, into bullet points and any other
 * lines, such as the model saying the notes are too thin. Markdown emphasis is dropped,
 * since the text is shown as plain text.
 */
export function parseSummary(text) {
  const bullets = [];
  const lines = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim().replace(/\*\*(.+?)\*\*/g, '$1');
    if (!line) continue;
    if (BULLET.test(line)) {
      const content = line.replace(BULLET, '');
      if (content && bullets.length < MAX_BULLETS) bullets.push(content);
    } else if (bullets.length === 0) {
      lines.push(line);
    }
  }
  return { bullets, lines };
}

function formatResetTime(resetsAt) {
  return new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' }).format(
    new Date(resetsAt),
  );
}

export function describeUsage(usage) {
  if (!usage) return '';
  if (!usage.available) return 'Summaries aren’t available right now.';
  if (usage.remaining === 0) {
    return `No summaries left today. More at ${formatResetTime(usage.resetsAt)}.`;
  }
  return `${usage.remaining} of ${usage.limit} summaries left today`;
}

/** What to tell the reader, and whether trying again could help. */
export function describeSummaryError(error, usage) {
  switch (error?.code) {
    case 'QUOTA_EXHAUSTED':
      return {
        message: usage
          ? `Today’s summaries are used up. More at ${formatResetTime(usage.resetsAt)}.`
          : 'Today’s summaries are used up. More tomorrow.',
        canRetry: false,
      };
    case 'NO_NOTES':
      return { message: 'Add a note first. Summaries are made from your notes.', canRetry: false };
    case 'AI_UNAVAILABLE':
      return { message: 'Summaries aren’t available right now.', canRetry: false };
    case 'AI_DECLINED':
      return { message: 'These notes couldn’t be summarised.', canRetry: false };
    case 'RATE_LIMITED':
      return {
        message: 'Too many summaries in a row. Wait a minute, then try again.',
        canRetry: true,
      };
    case 'AI_BUSY':
      return { message: 'The summary service is busy. Try again in a minute.', canRetry: true };
    case 'AI_TIMEOUT':
      return { message: 'The summary took too long. Try again.', canRetry: true };
    case 'BOOK_NOT_FOUND':
      return { message: 'This book no longer exists.', canRetry: false };
    case 'NETWORK_ERROR':
      return { message: 'The server can’t be reached. Check your connection.', canRetry: true };
    case 'STREAM_INTERRUPTED':
      return { message: 'The connection dropped. Try again.', canRetry: true };
    default:
      return { message: 'The summary couldn’t be written. Try again.', canRetry: true };
  }
}
