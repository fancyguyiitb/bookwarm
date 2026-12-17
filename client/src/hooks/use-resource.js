import { useCallback, useEffect, useState } from 'react';

/**
 * Loads data when the component mounts and whenever `load` changes, so `load` has to be
 * memoised. A superseded request is aborted and its result ignored.
 */
export function useResource(load) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState();

  useEffect(() => {
    const controller = new AbortController();
    const finish = (outcome) => {
      if (!controller.signal.aborted) setResult({ load, attempt, ...outcome });
    };
    load(controller.signal).then(
      (data) => finish({ status: 'ready', data }),
      (error) => finish({ status: 'error', error }),
    );
    return () => controller.abort();
  }, [load, attempt]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  // A result that belongs to an earlier request counts as still loading.
  const isCurrent = result?.load === load && result.attempt === attempt;
  const { status, data, error } = isCurrent ? result : { status: 'loading' };
  return { status, data, error, retry };
}
