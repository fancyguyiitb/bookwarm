import { useCallback, useEffect, useRef, useState } from 'react';
import { ToastContext } from '../../context/toast-context.js';

const VISIBLE_MS = 4_000;

/** Shows one message at a time. Errors belong next to what caused them, not here. */
export default function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const timer = useRef(undefined);

  const showToast = useCallback((message) => {
    clearTimeout(timer.current);
    setToast(message);
    timer.current = setTimeout(() => setToast(null), VISIBLE_MS);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <ToastContext value={showToast}>
      {children}
      {/* Always present, because screen readers announce changes inside a live region. */}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex justify-center"
      >
        {toast && (
          <p className="rounded-lg bg-ink px-4 py-3 text-sm font-medium text-white shadow-lg">
            {toast}
          </p>
        )}
      </div>
    </ToastContext>
  );
}
