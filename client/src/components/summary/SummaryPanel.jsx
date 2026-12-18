import { useSummary } from '../../hooks/use-summary.js';
import Button from '../ui/Button.jsx';
import { describeSummaryError, describeUsage, parseSummary } from './summary-text.js';

const caret = <span aria-hidden="true" className="summary-caret" />;

function SummaryText({ text, streaming }) {
  const { bullets, lines } = parseSummary(text);
  // While streaming, a caret follows the text that is still being written.
  const caretOnLine = streaming && bullets.length === 0 ? lines.length - 1 : -1;
  const caretOnBullet = streaming ? bullets.length - 1 : -1;
  return (
    <>
      {lines.map((line, index) => (
        <p key={index} className="font-serif leading-relaxed">
          {line}
          {index === caretOnLine && caret}
        </p>
      ))}
      {bullets.length > 0 && (
        <ul className="list-disc space-y-1.5 pl-5 font-serif leading-relaxed marker:text-cobalt">
          {bullets.map((bullet, index) => (
            // Bullets only grow at the end while streaming, so the index is a stable key.
            <li key={index}>
              {bullet}
              {index === caretOnBullet && caret}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Summarises a book's notes with AI, streaming the bullet points as they're written. */
export default function SummaryPanel({ bookId, noteCount }) {
  const { usage, status, draft, summary, error, summarize, cancel, resetUsage, resetting } =
    useSummary(bookId);
  const busy = status === 'starting' || status === 'streaming';
  const unavailable = usage && (!usage.available || usage.remaining === 0);
  const noNotes = noteCount === 0;
  const failure = status === 'error' ? describeSummaryError(error, usage) : null;

  // While writing, the new text; after a failure, the last good summary, or else what arrived.
  const shown = busy ? draft : summary?.text || (failure && draft) || '';
  const partial = failure && !summary && draft.trim() !== '';

  let buttonLabel = 'Summarise';
  if (failure?.canRetry) buttonLabel = 'Try again';
  else if (summary) buttonLabel = 'Summarise again';

  let announcement = '';
  if (status === 'starting') announcement = 'Writing a summary of your notes…';
  else if (status === 'done') announcement = 'Summary ready.';

  return (
    <section aria-labelledby="summary-heading" className="mb-6 rounded-lg bg-paper p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h3 id="summary-heading" className="font-serif text-lg font-semibold">
          Summary
        </h3>
        {busy ? (
          <Button variant="quiet" className="-mr-2" onClick={cancel}>
            Stop
          </Button>
        ) : (
          <Button
            onClick={summarize}
            disabled={Boolean(unavailable) || noNotes}
            aria-describedby="summary-usage"
          >
            {buttonLabel}
          </Button>
        )}
      </div>

      <p id="summary-usage" className="mt-1 text-sm text-faded">
        {noNotes ? 'Add a note to summarise your notes.' : describeUsage(usage)}
      </p>
      {/* Only offered by a server outside production. */}
      {usage?.resetAllowed && (
        <p className="mt-1 text-xs text-faded">
          Testing:{' '}
          <button
            type="button"
            onClick={resetUsage}
            disabled={busy || resetting}
            className="font-semibold text-cobalt underline underline-offset-2 hover:text-cobalt-deep disabled:opacity-50"
          >
            {resetting ? 'Resetting…' : 'Reset today’s limit'}
          </button>
        </p>
      )}
      <p role="status" className="sr-only">
        {announcement}
      </p>

      {status === 'starting' && (
        <p className="mt-3 text-sm text-faded" aria-hidden="true">
          Reading your notes…
        </p>
      )}

      {shown && (
        <div aria-busy={busy} className="mt-3 space-y-2">
          {partial && <p className="text-sm font-semibold text-danger">Incomplete summary</p>}
          <SummaryText text={shown} streaming={status === 'streaming'} />
          {!busy && summary && summary.includedNotes < summary.totalNotes && (
            <p className="text-sm text-faded">
              Made from the first {summary.includedNotes} of {summary.totalNotes} notes.
            </p>
          )}
          {!busy && summary && (
            <p className="text-xs text-faded">
              Written by AI from your notes. Check it against them.
            </p>
          )}
        </div>
      )}

      {failure && <p className="mt-3 text-sm text-danger">{failure.message}</p>}
    </section>
  );
}
