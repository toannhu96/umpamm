import { COLLATERAL_DECIMALS } from "./collateral";

const COLLATERAL_UNIT = 10 ** COLLATERAL_DECIMALS;
const LAMPORTS_PER_SOL = 1_000_000_000;

/**
 * A typed decimal amount as whole base units, or null when it is not a plain
 * number with at most six decimals. Done on the text to avoid float rounding.
 */
export function toBaseUnits(text: string): number | null {
  const match = /^(\d{1,9})(?:\.(\d{1,6}))?$/.exec(text.trim());
  if (!match) return null;
  const fraction = (match[2] ?? "").padEnd(COLLATERAL_DECIMALS, "0");
  return Number(match[1]) * COLLATERAL_UNIT + Number(fraction);
}

export const formatTokens = (baseUnits: number | bigint, digits = 2): string =>
  (Number(baseUnits) / COLLATERAL_UNIT).toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

export const formatSol = (lamports: number | bigint): string =>
  (Number(lamports) / LAMPORTS_PER_SOL).toLocaleString("en-US", { maximumFractionDigits: 3 });

/** A probability as whole cents on the dollar, the way a ticket shows it. */
export const formatCents = (price: number): string => `${Math.round(price * 100)}¢`;

export const shortKey = (key: { toBase58(): string } | string): string => {
  const text = typeof key === "string" ? key : key.toBase58();
  return `${text.slice(0, 4)}…${text.slice(-4)}`;
};

export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const days = Math.floor(total / 86_400);
  const hours = Math.floor((total % 86_400) / 3_600);
  const minutes = Math.floor((total % 3_600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, "0")}m`;
  if (minutes > 0) return `${minutes}m ${String(total % 60).padStart(2, "0")}s`;
  return `${total}s`;
}

const clockFormat = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export const formatClock = (unixSeconds: number): string =>
  clockFormat.format(new Date(unixSeconds * 1000));

export const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : "Something went wrong.";
