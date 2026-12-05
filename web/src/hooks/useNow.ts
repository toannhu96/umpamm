import { useEffect, useState } from "react";

const TICK_MS = 1_000;
const nowSeconds = (): number => Math.floor(Date.now() / 1000);

/** The current unix time, refreshed every second for countdowns. */
export function useNow(): number {
  const [now, setNow] = useState(nowSeconds);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(nowSeconds()), TICK_MS);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}
