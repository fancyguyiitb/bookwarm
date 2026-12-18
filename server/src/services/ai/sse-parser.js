/**
 * Incremental parser for a text/event-stream, as the HTML standard defines it. Network
 * chunks can end anywhere, even between "\r" and "\n", so incomplete lines are kept
 * until the rest arrives.
 */
export function createSseParser(onEvent) {
  let buffer = '';
  let started = false;
  let data = [];
  let event = '';

  function dispatch() {
    if (data.length > 0) onEvent({ event: event || 'message', data: data.join('\n') });
    data = [];
    event = '';
  }

  function processLine(line) {
    if (line === '') {
      dispatch();
      return;
    }
    if (line.startsWith(':')) return; // A comment, often a keep-alive.
    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? '' : line.slice(colon + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    if (field === 'data') data.push(value);
    else if (field === 'event') event = value;
    // `id` and `retry` are not used here.
  }

  return {
    push(text) {
      buffer += text;
      if (!started && buffer.length > 0) {
        started = true;
        if (buffer.startsWith('\uFEFF')) buffer = buffer.slice(1);
      }
      for (;;) {
        const end = buffer.search(/[\r\n]/);
        if (end === -1) return;
        // A "\r" at the very end may be the first half of "\r\n".
        if (buffer[end] === '\r' && end === buffer.length - 1) return;
        const skip = buffer[end] === '\r' && buffer[end + 1] === '\n' ? 2 : 1;
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + skip);
        processLine(line);
      }
    },
    /** At the end of the stream: finishes a last event that lacks its closing blank line. */
    end() {
      if (buffer !== '') processLine(buffer.replace(/\r$/, ''));
      buffer = '';
      dispatch();
    },
  };
}

/** Reads a fetch() body as server-sent events. */
export async function* readSseEvents(body) {
  const decoder = new TextDecoder();
  const queue = [];
  const parser = createSseParser((event) => queue.push(event));
  for await (const bytes of body) {
    parser.push(decoder.decode(bytes, { stream: true }));
    yield* queue.splice(0);
  }
  parser.push(decoder.decode());
  parser.end();
  yield* queue.splice(0);
}
