/**
 * Incremental parser for a text/event-stream, as the HTML standard defines it. Network
 * chunks can end anywhere, even between "\r" and "\n", so an incomplete line is kept
 * until the rest of it arrives. EventSource would do this, but it can only send GET.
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
    if (line.startsWith(':')) return;
    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? '' : line.slice(colon + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    if (field === 'data') data.push(value);
    else if (field === 'event') event = value;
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
        if (buffer[end] === '\r' && end === buffer.length - 1) return;
        const skip = buffer[end] === '\r' && buffer[end + 1] === '\n' ? 2 : 1;
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + skip);
        processLine(line);
      }
    },
    /** An event without its closing blank line is incomplete, so it is dropped. */
    end() {
      // A final "\r" was held back in case "\n" followed; nothing will, so it ends a line.
      if (buffer.endsWith('\r')) processLine(buffer.slice(0, -1));
      buffer = '';
      data = [];
      event = '';
    },
  };
}
