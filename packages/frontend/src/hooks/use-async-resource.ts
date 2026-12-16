import { useCallback, useEffect, useState } from 'react';

import { describeDataError } from '@/data';

export type AsyncResource<T> =
  | { status: 'loading'; reload: () => void }
  | { status: 'error'; error: string; reload: () => void }
  | {
      status: 'ready';
      data: T;
      /** True while a reload is running and the previous data is shown. */
      isRefreshing: boolean;
      /** Set when the last reload failed. The previous data is still shown. */
      refreshError: string | null;
      reload: () => void;
    };

interface Settled<T> {
  load: () => Promise<T>;
  attempt: number;
  /** The failure of this attempt, or `null` when it succeeded. */
  error: string | null;
  /** The most recent data that `load` returned, from this attempt or earlier. */
  latest: { data: T } | null;
}

/**
 * Loads data for a page and reports exactly one of three states: loading,
 * error or ready.
 *
 * Pass a `load` function with a stable identity (`useCallback`). A new
 * function starts a fresh load and shows the loading state; `reload()` runs
 * the same function again and keeps the current data on screen meanwhile.
 * A response that arrives after a newer request started is ignored.
 *
 * A failure is terminal until the user reloads. The hook does not retry on
 * its own: an authentication, permission or configuration failure would not
 * recover, and must not hide behind a loading state.
 */
export function useAsyncResource<T>(load: () => Promise<T>): AsyncResource<T> {
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<Settled<T> | null>(null);

  useEffect(() => {
    let isCurrent = true;
    load().then(
      (data) => {
        if (isCurrent) {
          setSettled({ load, attempt, error: null, latest: { data } });
        }
      },
      (error: unknown) => {
        if (isCurrent) {
          setSettled((previous) => ({
            load,
            attempt,
            error: describeDataError(error),
            // Data loaded by another function answers another question.
            latest: previous?.load === load ? previous.latest : null,
          }));
        }
      }
    );
    return () => {
      isCurrent = false;
    };
  }, [load, attempt]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  const current = settled?.load === load ? settled : null;
  if (!current) return { status: 'loading', reload };

  const isSettled = current.attempt === attempt;

  if (current.latest) {
    return {
      status: 'ready',
      data: current.latest.data,
      isRefreshing: !isSettled,
      refreshError: isSettled ? current.error : null,
      reload,
    };
  }

  // Nothing has loaded yet: the first load failed, or a retry is running.
  return isSettled && current.error !== null
    ? { status: 'error', error: current.error, reload }
    : { status: 'loading', reload };
}