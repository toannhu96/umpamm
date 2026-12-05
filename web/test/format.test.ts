import { expect } from "chai";

import { formatCents, formatDuration, shortKey, toBaseUnits } from "../src/lib/format";

describe("format", () => {
  it("converts typed amounts to base units without float rounding", () => {
    expect(toBaseUnits("0.57")).to.equal(570_000);
    expect(toBaseUnits("10")).to.equal(10_000_000);
    expect(toBaseUnits(" 1.000001 ")).to.equal(1_000_001);
  });

  it("rejects anything that is not a plain amount with up to six decimals", () => {
    for (const text of ["", "abc", "-1", "1.", ".5", "1.0000001", "1e3", "1,5"]) {
      expect(toBaseUnits(text), text).to.equal(null);
    }
  });

  it("shows prices as whole cents", () => {
    expect(formatCents(0.537)).to.equal("54¢");
  });

  it("shows durations at a useful grain", () => {
    expect(formatDuration(45)).to.equal("45s");
    expect(formatDuration(125)).to.equal("2m 05s");
    expect(formatDuration(3 * 3600 + 120)).to.equal("3h 02m");
    expect(formatDuration(90_000)).to.equal("1d 1h");
    expect(formatDuration(-5)).to.equal("0s");
  });

  it("shortens keys", () => {
    expect(shortKey("E62ySUY4nMDN8mvaidbEPj4uoxiMMq4AA6hLfLaZn5qK")).to.equal("E62y…n5qK");
  });
});
