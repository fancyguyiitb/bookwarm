const TERMINAL_EVENTS = new Set(['done', 'error']);

/**
 * Turns an Express response into a server-sent event stream. Each event is one JSON
 * `data` line, so text containing newlines needs no extra framing. Writes after the
 * client has gone are dropped instead of throwing, and only one terminal event (`done`
 * or `error`) is ever sent.
 */
export function openEventStream(res) {
  res.status(200).set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    // no-transform stops proxies from compressing, and so buffering, the stream.
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    // Tells nginx-style proxies to pass events on at once.
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();

  let finished = false;
  const writable = () => !finished && !res.destroyed && !res.writableEnded;

  return {
    /** Returns whether the event was written. */
    send(event, data) {
      if (!writable()) return false;
      if (TERMINAL_EVENTS.has(event)) finished = true;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      return true;
    },
    close() {
      finished = true;
      if (!res.destroyed && !res.writableEnded) res.end();
    },
  };
}
