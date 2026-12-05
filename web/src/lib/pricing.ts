/**
 * pm-AMM pricing in floating point, for display and quotes only. The chain is
 * the source of truth; quotes are sent with a slippage floor.
 *
 * Reserves x (YES) and y (NO) sit on the curve
 *   x = L(uΦ(u) + φ(u) − u),  y = L(uΦ(u) + φ(u)),  price of YES = Φ(u)
 * where L = l_zero · √(seconds left). L shrinks over time at a constant price.
 */

export interface PoolSnapshot {
  lZero: number;
  reserveYes: number;
  reserveNo: number;
  lastAccrualTs: number;
  endTs: number;
}

export type Side = "yes" | "no";

export interface Quote {
  /** Outcome tokens received, in base units. */
  output: number;
  /** YES price after the trade, 0 to 1. */
  priceAfter: number;
  /** Collateral paid per outcome token. */
  averagePrice: number;
}

/** pm-AMM takes 2% of the collateral leg of every swap. */
export const SWAP_FEE_RATE = 0.02;
const SEARCH_BOUND = 8;
const SEARCH_STEPS = 60;

const density = (z: number): number => Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI);

/** Standard normal CDF (Abramowitz and Stegun 7.1.26). */
export function cumulative(z: number): number {
  if (z < -SEARCH_BOUND) return 0;
  if (z > SEARCH_BOUND) return 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const poly =
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
    t;
  const erf = 1 - poly * Math.exp(-x * x);
  return 0.5 * (1 + Math.sign(z) * erf);
}

const effectiveLiquidity = (lZero: number, secondsLeft: number): number =>
  secondsLeft > 0 ? lZero * Math.sqrt(secondsLeft) : 0;

/** YES price, 0 to 1, or null when the pool has no liquidity yet. */
export function yesPrice(pool: PoolSnapshot): number | null {
  const liquidity = effectiveLiquidity(pool.lZero, pool.endTs - pool.lastAccrualTs);
  if (liquidity <= 0) return null;
  return cumulative((pool.reserveNo - pool.reserveYes) / liquidity);
}

/** g(u) = uΦ(u) + φ(u), increasing in u. NO reserve is L·g(u), YES reserve is L·g(−u). */
const curve = (u: number): number => u * cumulative(u) + density(u);

function solveCurve(target: number): number {
  let low = -SEARCH_BOUND;
  let high = SEARCH_BOUND;
  for (let step = 0; step < SEARCH_STEPS; step += 1) {
    const mid = (low + high) / 2;
    if (curve(mid) < target) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

/**
 * What `amountIn` collateral buys right now. The program first moves the pool
 * to the current time (same price, less liquidity), then swaps.
 */
export function quoteBuy(pool: PoolSnapshot, side: Side, amountIn: number, now: number): Quote | null {
  const price = yesPrice(pool);
  const liquidity = effectiveLiquidity(pool.lZero, pool.endTs - now);
  if (price === null || liquidity <= 0 || amountIn <= 0) return null;

  const before = (pool.reserveNo - pool.reserveYes) /
    effectiveLiquidity(pool.lZero, pool.endTs - pool.lastAccrualTs);
  const netIn = amountIn * (1 - SWAP_FEE_RATE);
  // Buying YES adds collateral to the NO reserve and takes YES out; NO mirrors it.
  const direction = side === "yes" ? 1 : -1;
  const reserveAdded = liquidity * curve(direction * before) + netIn;
  const after = direction * solveCurve(reserveAdded / liquidity);
  const reserveTakenBefore = liquidity * curve(-direction * before);
  const reserveTakenAfter = liquidity * curve(-direction * after);
  const output = netIn + reserveTakenBefore - reserveTakenAfter;
  if (!(output > 0)) return null;
  return { output, priceAfter: cumulative(after), averagePrice: amountIn / output };
}
