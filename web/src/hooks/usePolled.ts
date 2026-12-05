import { useCallback, useEffect, useRef, useState } from "react";

import { errorMessage } from "../lib/format";

export interface Polled<T> {
  data: T | null;
  error: string | null;
  isLoading: boolean;
  refresh: () => void;
}

/**
 * Loads a value now and again every `intervalMs`, keeping the last good value
 * on screen when a refresh fails. `key` restarts the cycle when it changes.
 */
export function usePolled<T>(load: () => Promise<T>, intervalMs: number, key: string): Polled<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const loadRef = useRef(load);
  loadRef.current = load;
  const runRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    let isCurrent = true;
    setData(null);
    setIsLoading(true);
    let latest = 0;
    const run = (): void => {
      latest += 1;
      const request = latest;
      // A slower, older request must never overwrite a newer answer.
      const isStale = (): boolean => !isCurrent || request !== latest;
      loadRef
        .current()
        .then((value) => {
          if (isStale()) return;
          setData(value);
          setError(null);
        })
        .catch((cause: unknown) => {
          if (!isStale()) setError(errorMessage(cause));
        })
        .finally(() => {
          if (!isStale()) setIsLoading(false);
        });
    };
    runRef.current = run;
    run();
    const timer = window.setInterval(run, intervalMs);
    return () => {
      isCurrent = false;
      window.clearInterval(timer);
    };
  }, [intervalMs, key]);

  const refresh = useCallback(() => runRef.current(), []);
  return { data, error, isLoading, refresh };
}
