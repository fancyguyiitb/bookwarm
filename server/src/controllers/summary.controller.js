import { AppError } from '../utils/app-error.js';
import { openEventStream } from '../utils/event-stream.js';
import { logger } from '../utils/logger.js';

/**
 * Summaries are streamed as server-sent events:
 *
 *   start  { includedNotes, totalNotes, usage }   once the provider has accepted
 *   chunk  { text }                               generated text, as it arrives
 *   done   { usage }                              the summary is complete
 *   error  { code, message, refunded, usage }     the summary stopped early
 *
 * Exactly one of `done` or `error` ends every stream. Anything that fails before `start`
 * is a normal JSON error response instead.
 */
export function createSummaryController(summaries) {
  return {
    async getUsage(_req, res) {
      res.json({ data: await summaries.getUsage() });
    },

    async resetUsage(_req, res) {
      res.json({ data: await summaries.resetUsage() });
    },

    async summarize(req, res) {
      const client = new AbortController();
      // 'close' also fires after a normal end, when there is nothing left to cancel.
      const onClose = () => {
        if (!res.writableFinished) client.abort();
      };
      res.on('close', onClose);

      // Errors here reach the error handler as ordinary JSON responses.
      const summary = await summaries.startSummary(req.validated.params.id, {
        signal: client.signal,
      });

      const stream = openEventStream(res);
      try {
        stream.send('start', {
          includedNotes: summary.includedNotes,
          totalNotes: summary.totalNotes,
          usage: summary.usage,
        });
        for await (const text of summary.text) {
          if (client.signal.aborted) break;
          stream.send('chunk', { text });
        }
        stream.send('done', { usage: summary.usage });
      } catch (error) {
        // The service only throws AppErrors, whose messages are safe to show.
        const known = error instanceof AppError;
        if (!known) logger.error({ requestId: req.id, err: error }, 'Summary stream failed');
        stream.send('error', {
          code: known ? error.code : 'INTERNAL_ERROR',
          message: known ? error.message : 'The summary could not be written',
          refunded: Boolean(error?.refunded),
          usage: summary.usage,
        });
      } finally {
        stream.close();
        res.off('close', onClose);
      }
    },
  };
}
