import { findNotesByBook } from '../repositories/note.repository.js';
import { AppError } from '../utils/app-error.js';
import { logger } from '../utils/logger.js';
import { AI_FAILURES, AiProviderError } from './ai/ai-errors.js';
import { createBulletLimit } from './ai/bullet-limit.js';
import {
  MAX_SUMMARY_BULLETS,
  SUMMARY_SYSTEM_PROMPT,
  buildSummaryPrompt,
} from './ai/summary-prompt.js';
import { DAILY_SUMMARY_LIMIT, getUsage, reserveSummary, resetUsage } from './ai-usage.service.js';
import { assertBookExists } from './book.service.js';

// Five short bullets need a few hundred tokens. The rest is room for models that think
// first, whose thinking counts towards the same limit.
const MAX_OUTPUT_TOKENS = 1024;
const DEFAULT_TIMEOUT_MS = 30_000;

// Why generation was stopped, so the outcome can be told apart afterwards.
const STOPPED = Object.freeze({
  TIMEOUT: 'timeout',
  CLIENT_LEFT: 'client_left',
  ENOUGH: 'enough',
});

const notAvailable = () =>
  new AppError(503, 'AI_UNAVAILABLE', 'Summaries are not available right now');

/** Errors a reader may see. Messages are generic: nothing from the provider is passed on. */
function toSummaryError(error, stoppedFor) {
  if (stoppedFor === STOPPED.TIMEOUT) {
    return new AppError(504, 'AI_TIMEOUT', 'The summary took too long', { cause: error });
  }
  if (error instanceof AppError) return error;
  if (error instanceof AiProviderError) {
    if (error.failure === AI_FAILURES.RATE_LIMITED) {
      return new AppError(503, 'AI_BUSY', 'The summary service is busy', { cause: error });
    }
    if (error.failure === AI_FAILURES.BLOCKED) {
      return new AppError(502, 'AI_DECLINED', 'These notes could not be summarised', {
        cause: error,
      });
    }
  }
  return new AppError(502, 'AI_PROVIDER_ERROR', 'The summary could not be written', {
    cause: error,
  });
}

/**
 * Summaries of a book's notes, written by `provider` (null when none is configured).
 *
 * Quota accounting: a slot is taken just before the provider is called, and given back
 * only when the summary failed before any text reached the reader, for a reason other than
 * the reader leaving. So a summary that was shown, even partly, counts; a request the
 * reader abandoned counts, since the provider already did the work; and an outage, a
 * timeout, a refusal or an empty answer does not.
 */
export function createSummaryService({
  provider,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  dailyLimit = DAILY_SUMMARY_LIMIT,
  now = () => new Date(),
  allowUsageReset = false,
}) {
  return {
    isAvailable: () => Boolean(provider),

    allowsUsageReset: () => allowUsageReset,

    async getUsage() {
      return {
        ...(await getUsage(now(), dailyLimit)),
        available: Boolean(provider),
        resetAllowed: allowUsageReset,
      };
    },

    /** A testing aid. The route that calls this exists only when it is allowed. */
    async resetUsage() {
      const usage = await resetUsage(now(), dailyLimit);
      logger.warn('Daily summary usage reset');
      return { ...usage, available: Boolean(provider), resetAllowed: allowUsageReset };
    },

    /**
     * Checks everything that can fail before streaming begins, takes a quota slot and
     * waits for the provider to accept the request. Throws an AppError until then, so the
     * caller can still answer with a normal HTTP error. Resolves to the summary text in
     * pieces, which must be read to the end or returned early.
     *
     * `signal` aborts when the reader disconnects.
     */
    async startSummary(bookId, { signal }) {
      if (!provider) throw notAvailable();
      await assertBookExists(bookId);
      const notes = await findNotesByBook(bookId);
      if (notes.length === 0) {
        throw new AppError(422, 'NO_NOTES', 'This book has no notes to summarise');
      }
      const { prompt, includedNotes } = buildSummaryPrompt(notes);
      if (signal.aborted) throw new AppError(499, 'CLIENT_CLOSED', 'The request was cancelled');

      const reservation = await reserveSummary(now(), dailyLimit);
      const upstream = new AbortController();
      let stoppedFor = null;
      const stop = (reason) => {
        stoppedFor ??= reason;
        upstream.abort();
      };
      const timer = setTimeout(() => stop(STOPPED.TIMEOUT), timeoutMs);
      const onClientLeft = () => stop(STOPPED.CLIENT_LEFT);
      signal.addEventListener('abort', onClientLeft, { once: true });
      if (signal.aborted) onClientLeft();
      const cleanUp = () => {
        clearTimeout(timer);
        signal.removeEventListener('abort', onClientLeft);
      };

      /** Gives the slot back unless the reader saw text or walked away. */
      async function settleFailure(error, delivered) {
        cleanUp();
        const refund = !delivered && stoppedFor !== STOPPED.CLIENT_LEFT;
        const refunded = refund ? await reservation.release() : false;
        const summaryError = toSummaryError(error, stoppedFor);
        summaryError.refunded = refunded;
        if (stoppedFor !== STOPPED.CLIENT_LEFT) {
          logger.warn(
            {
              bookId,
              code: summaryError.code,
              failure: error?.failure,
              providerStatus: error?.providerStatus,
              status: error?.status,
              refunded,
            },
            'Summary failed',
          );
        }
        return summaryError;
      }

      let pieces;
      try {
        pieces = await provider.streamText({
          system: SUMMARY_SYSTEM_PROMPT,
          prompt,
          maxOutputTokens: MAX_OUTPUT_TOKENS,
          signal: upstream.signal,
        });
      } catch (error) {
        throw await settleFailure(error, false);
      }

      async function* text() {
        const limit = createBulletLimit(MAX_SUMMARY_BULLETS);
        let delivered = false;
        let settled = false;
        try {
          for await (const piece of pieces) {
            const { text: out, stop: enough } = limit.push(piece);
            if (out) {
              // Blank space alone is not something the reader saw.
              if (out.trim()) delivered = true;
              yield out;
            }
            if (enough) {
              stoppedFor ??= STOPPED.ENOUGH;
              break;
            }
          }
          // Five bullets are all that will be shown, so stop paying for more. Leaving the
          // loop first closes the stream cleanly; this then cancels the request itself.
          if (stoppedFor === STOPPED.ENOUGH) upstream.abort();
          const rest = limit.end();
          if (rest) {
            if (rest.trim()) delivered = true;
            yield rest;
          }
          if (!limit.hasContent()) {
            throw new AiProviderError(AI_FAILURES.BAD_RESPONSE, 'The provider sent no text');
          }
          settled = true;
          cleanUp();
        } catch (error) {
          settled = true;
          // Closing a stream on purpose can make it throw. The summary is still complete.
          if (stoppedFor === STOPPED.ENOUGH && limit.hasContent()) {
            cleanUp();
            return;
          }
          throw await settleFailure(error, delivered);
        } finally {
          // Returned early by the caller, which only happens when the reader has left.
          if (!settled) {
            stop(STOPPED.CLIENT_LEFT);
            cleanUp();
          }
        }
      }

      return {
        includedNotes,
        totalNotes: notes.length,
        get usage() {
          return reservation.usage;
        },
        text: text(),
      };
    },
  };
}
