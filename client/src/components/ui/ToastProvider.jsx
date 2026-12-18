import { useCallback, useEffect, useRef, useState } from 'react';
import { ToastContext } from '../../context/toast-context.js';

// Errors stay longer, because they usually ask the reader to do something.
const VISIBLE_MS = { info: 4_000, error: 7_000 };

function ErrorIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden="true"
      className="mt-0.5 size-5 shrink-0"
      fill="currentColor"
    >
      <path
        fillRule="evenodd"
        d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm-.75-11.5a.75.75 0 0 1 1.5 0v4a.75.75 0 0 1-1.5 0v-4ZM10 15a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
      />
    </svg>
  );
}

/** Shows one message at a time, and replaces it when another one arrives. */
export default function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const timer = useRef(undefined);

  const dismiss = useCallback(() => {
    clearTimeout(timer.current);
    setToast(null);
  }, []);

  const showToast = useCallback(
    (message, tone = 'info') => {
      clearTimeout(timer.current);
      // A new object, so the same message shown twice is announced twice.
      setToast({ message, tone });
      timer.current = setTimeout(dismiss, VISIBLE_MS[tone]);
    },
    [dismiss],
  );

  useEffect(() => () => clearTimeout(timer.current), []);

  const isError = toast?.tone === 'error';
  return (
    <ToastContext value={showToast}>
      {children}
      <div className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex justify-center">
        {/* Both regions are always present: screen readers announce changes inside them,
            errors straight away and other messages when the reader is idle. */}
        <div aria-live="polite">
          {toast && !isError && (
            <p className="rounded-lg bg-ink px-4 py-3 text-sm font-medium text-white shadow-lg">
              {toast.message}
            </p>
          )}
        </div>
        <div aria-live="assertive">
          {isError && (
            <div className="pointer-events-auto flex max-w-md items-start gap-2 rounded-lg bg-danger py-2 pr-2 pl-3 text-sm font-medium text-white shadow-lg">
              <ErrorIcon />
              <p className="py-1">{toast.message}</p>
              <button
                type="button"
                onClick={dismiss}
                aria-label="Dismiss"
                className="-my-1 grid size-9 shrink-0 place-items-center rounded-md text-lg leading-none hover:bg-white/15 focus-visible:outline-white"
              >
                ×
              </button>
            </div>
          )}
        </div>
      </div>
    </ToastContext>
  );
}
