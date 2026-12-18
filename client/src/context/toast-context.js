import { createContext, useContext } from 'react';

export const ToastContext = createContext(() => {});

/**
 * Returns `showToast(message, tone)`, which shows a short message for a few seconds.
 * Use the 'error' tone when something failed or is not allowed.
 */
export const useToast = () => useContext(ToastContext);
