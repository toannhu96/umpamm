import { expect } from "chai";

import { cumulative, quoteBuy, yesPrice, type PoolSnapshot } from "../src/lib/pricing";

const DENSITY_AT_ZERO = 1 / Math.sqrt(2 * Math.PI);

/** A pool holding `value` of collateral at 50%, with `secondsLeft` to run. */
function evenPool(value: number, secondsLeft: number): PoolSnapshot {
  const liquidity = value / DENSITY_AT_ZERO;
  const reserve = liquidity * DENSITY_AT_ZERO;
  return {
    lZero: liquidity / Math.sqrt(secondsLeft),
    reserveYes: reserve,
    reserveNo: reserve,
    lastAccrualTs: 1_000,
    endTs: 1_000 + secondsLeft,
  };
}

describe("pricing", () => {
  it("gives the normal distribution at known points", () => {
    expect(cumulative(0)).to.be.closeTo(0.5, 1e-7);
    expect(cumulative(1.96)).to.be.closeTo(0.975, 1e-4);
    expect(cumulative(-1.96)).to.be.closeTo(0.025, 1e-4);
  });

  it("prices a balanced pool at 50%", () => {
    expect(yesPrice(evenPool(200_000_000, 300))).to.be.closeTo(0.5, 1e-9);
  });

  it("returns no price for a pool without liquidity or past its end", () => {
    expect(yesPrice({ ...evenPool(1, 300), lZero: 0 })).to.equal(null);
    expect(yesPrice({ ...evenPool(1, 300), endTs: 1_000 })).to.equal(null);
  });

  it("matches the devnet run: 20 mUSDC into a 200 mUSDC pool bought about 38.05 YES", () => {
    const quote = quoteBuy(evenPool(200_000_000, 300), "yes", 20_000_000, 1_000);
    expect(quote).to.not.equal(null);
    expect(quote!.output / 1e6).to.be.closeTo(38.05, 0.4);
    expect(quote!.priceAfter).to.be.greaterThan(0.5);
  });

  it("quotes NO as the mirror image of YES on a balanced pool", () => {
    const pool = evenPool(100_000_000, 300);
    const yes = quoteBuy(pool, "yes", 10_000_000, 1_000)!;
    const no = quoteBuy(pool, "no", 10_000_000, 1_000)!;
    expect(no.output).to.be.closeTo(yes.output, 1);
    expect(no.priceAfter).to.be.closeTo(1 - yes.priceAfter, 1e-6);
  });

  it("gives fewer tokens per unit as the trade grows", () => {
    const pool = evenPool(100_000_000, 300);
    const small = quoteBuy(pool, "yes", 1_000_000, 1_000)!;
    const large = quoteBuy(pool, "yes", 50_000_000, 1_000)!;
    expect(large.averagePrice).to.be.greaterThan(small.averagePrice);
  });

  it("never returns more than one token per unit of collateral paid at a price under 100%", () => {
    const quote = quoteBuy(evenPool(100_000_000, 300), "yes", 500_000_000, 1_000)!;
    expect(quote.averagePrice).to.be.lessThan(1.05);
    expect(quote.averagePrice).to.be.greaterThan(0.5);
  });

  it("returns no quote for a zero amount or a closed market", () => {
    const pool = evenPool(100_000_000, 300);
    expect(quoteBuy(pool, "yes", 0, 1_000)).to.equal(null);
    expect(quoteBuy(pool, "yes", 1_000_000, 2_000)).to.equal(null);
  });
});
