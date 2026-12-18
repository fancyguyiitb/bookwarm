// A marker at the start of a line, followed by a space: "- ", "* " or "• ".
const BULLET_START = /(?:^|\n)[ \t]*[-*•][ \t]/g;
// What may still turn into a bullet once more text arrives: blank, or a lone marker.
const UNDECIDED_TAIL = /^[ \t]*[-*•]?$/;

/**
 * Passes streamed text through as it arrives, but stops at the start of bullet number
 * `max + 1`. The last line is held back only while it is blank or a lone marker, which
 * is when it can't yet be told whether it starts a bullet.
 */
export function createBulletLimit(max) {
  let text = '';
  let sent = 0;
  let stopped = false;

  return {
    /** Returns the text that is safe to send now, and whether to stop generating. */
    push(piece) {
      if (stopped) return { text: '', stop: true };
      text += piece;

      const starts = [...text.matchAll(BULLET_START)];
      if (starts.length > max) {
        stopped = true;
        const cut = starts[max].index;
        const out = text.slice(sent, cut);
        sent = cut;
        text = text.slice(0, cut);
        return { text: out, stop: true };
      }

      const lineStart = text.lastIndexOf('\n') + 1;
      const safe = UNDECIDED_TAIL.test(text.slice(lineStart)) ? lineStart : text.length;
      const out = text.slice(sent, Math.max(safe, sent));
      sent = Math.max(safe, sent);
      return { text: out, stop: false };
    },
    /** At the end: anything still held back. */
    end() {
      const out = stopped ? '' : text.slice(sent);
      sent = text.length;
      return out.trim() ? out : '';
    },
    /** Whether anything other than blank space was produced. */
    hasContent() {
      return text.trim() !== '';
    },
  };
}
