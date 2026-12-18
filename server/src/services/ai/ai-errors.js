/** What went wrong, in terms the summary service can act on. */
export const AI_FAILURES = Object.freeze({
  // The provider is rate limiting or out of capacity for this key.
  RATE_LIMITED: 'rate_limited',
  // The provider failed, or could not be reached.
  UNAVAILABLE: 'unavailable',
  // The provider refused the request: a bad key, model or request. Needs fixing in config.
  REJECTED: 'rejected',
  // The provider declined to answer, for example for safety reasons.
  BLOCKED: 'blocked',
  // The response could not be understood.
  BAD_RESPONSE: 'bad_response',
  // The request was cancelled through its signal.
  ABORTED: 'aborted',
});

/**
 * A provider failure. The message is ours and safe to log: it never includes the API key,
 * the prompt or the provider's own error text, which can repeat the request.
 */
export class AiProviderError extends Error {
  constructor(failure, message, { status, providerStatus, cause } = {}) {
    super(message, { cause });
    this.name = 'AiProviderError';
    this.failure = failure;
    this.status = status;
    this.providerStatus = providerStatus;
  }
}
