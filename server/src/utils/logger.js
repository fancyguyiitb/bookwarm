import pino from 'pino';

// Greedy, so that an unescaped "@" or "/" inside a password is covered too.
const URI_CREDENTIALS = /(mongodb(?:\+srv)?:\/\/)\S*@/gi;

export function redactCredentials(text) {
  return String(text ?? '').replace(URI_CREDENTIALS, '$1***@');
}

/**
 * Logs a fixed set of fields. Copying every property, as pino does by default, can
 * leak data: Node's invalid-URL errors, for example, carry the full URL.
 */
export function serializeError(error) {
  if (!(error instanceof Error)) return { message: redactCredentials(error) };
  return {
    type: error.name,
    code: error.code,
    message: redactCredentials(error.message),
    stack: redactCredentials(error.stack),
    cause: error.cause instanceof Error ? redactCredentials(error.cause.message) : undefined,
  };
}

/** JSON lines on stdout. Pass errors as `{ err }`. */
export const logger = pino({
  level: process.env.NODE_ENV === 'test' ? 'silent' : 'info',
  base: undefined,
  timestamp: pino.stdTimeFunctions.isoTime,
  formatters: { level: (level) => ({ level }) },
  serializers: { err: serializeError },
});
