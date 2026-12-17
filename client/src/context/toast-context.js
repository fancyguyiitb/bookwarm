import { createContext, useContext } from 'react';

export const ToastContext = createContext(() => {});

/** Returns `showToast(message)`, which shows a short message for a few seconds. */
export const useToast = () => useContext(ToastContext);
