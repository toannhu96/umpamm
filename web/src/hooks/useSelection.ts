import { useCallback, useEffect, useState } from "react";

const HASH_PREFIX = "#/market/";

const readHash = (): string | null =>
  window.location.hash.startsWith(HASH_PREFIX)
    ? window.location.hash.slice(HASH_PREFIX.length)
    : null;

/** The selected market lives in the URL so a link opens the same market. */
export function useSelection(): [string | null, (id: string) => void] {
  const [selected, setSelected] = useState(readHash);
  useEffect(() => {
    const onChange = (): void => setSelected(readHash());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  const select = useCallback((id: string) => {
    window.location.hash = `${HASH_PREFIX}${id}`;
  }, []);
  return [selected, select];
}
