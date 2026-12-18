import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '../context/toast-context.js';
import { getSummaryUsage, resetSummaryUsage, streamSummary } from '../services/summaries.js';
import { describeError } from '../utils/error-message.js';
import { describeSummaryError } from '../components/summary/summary-text.js';

/**
 * Streams summaries of a book's notes. Only one runs at a time, and it is cancelled if the
 * component unmounts. `summary` is the last complete one; it stays in place when a new
 * attempt fails, and is replaced only when a new one completes.
 */
export function useSummary(bookId) {
  const [usage, setUsage] = useState(null);
  const [status, setStatus] = useState('idle'); // idle, starting, streaming, done, error
  const [draft, setDraft] = useState('');
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState(null);
  const running = useRef(null);
  const showToast = useToast();

  const refreshUsage = useCallback((signal) => {
    getSummaryUsage({ signal }).then(setUsage, () => {
      // Without usage, the panel simply shows no count.
    });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    refreshUsage(controller.signal);
    return () => {
      controller.abort();
      running.current?.abort();
    };
  }, [refreshUsage]);

  const summarize = useCallback(async () => {
    // A second click while one is running does nothing.
    if (running.current) return;
    const controller = new AbortController();
    running.current = controller;
    let text = '';
    let meta = null;
    setStatus('starting');
    setDraft('');
    setError(null);

    try {
      const done = await streamSummary(bookId, {
        signal: controller.signal,
        onEvent(event, data) {
          if (event === 'start') {
            meta = { includedNotes: data.includedNotes, totalNotes: data.totalNotes };
            if (data.usage) setUsage((current) => ({ ...current, ...data.usage }));
            setStatus('streaming');
          } else {
            text += data.text;
            setDraft(text);
          }
        },
      });
      if (done?.usage) setUsage((current) => ({ ...current, ...done.usage }));
      setSummary({ text, ...meta });
      setDraft('');
      setStatus('done');
    } catch (failure) {
      if (controller.signal.aborted) {
        // Stopped on purpose. The previous summary, if any, stays.
        setDraft('');
        setStatus(summary ? 'done' : 'idle');
        if (running.current === controller) refreshUsage();
        return;
      }
      if (failure.usage) setUsage((current) => ({ ...current, ...failure.usage }));
      else refreshUsage();
      setError(failure);
      setStatus('error');
      showToast(describeSummaryError(failure, failure.usage ?? usage).message, 'error');
    } finally {
      if (running.current === controller) running.current = null;
    }
  }, [bookId, refreshUsage, showToast, summary, usage]);

  const cancel = useCallback(() => running.current?.abort(), []);

  const [resetting, setResetting] = useState(false);
  /** Testing aid: makes today's summaries available again. */
  const resetUsage = useCallback(async () => {
    setResetting(true);
    try {
      setUsage(await resetSummaryUsage());
      // A "used up" message no longer applies.
      if (error?.code === 'QUOTA_EXHAUSTED') {
        setError(null);
        setStatus(summary ? 'done' : 'idle');
      }
      showToast('Today’s summary limit was reset.');
    } catch (failure) {
      showToast(`The limit wasn’t reset. ${describeError(failure)}`, 'error');
    } finally {
      setResetting(false);
    }
  }, [error, showToast, summary]);

  return { usage, status, draft, summary, error, summarize, cancel, resetUsage, resetting };
}
