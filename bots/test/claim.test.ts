import { assert } from "chai";

import { hasStakeToClaim, type ClaimView } from "../src/decide";

const settledYes: ClaimView = {
  state: "finalized",
  finalOutcome: 1,
  reports: [1, 0, 1],
  reporterClaimed: [false, false, false],
  payoutPerWinner: 1_000_000_000n,
};

describe("hasStakeToClaim", () => {
  it("is true for a reporter who reported the final outcome and has not claimed", () => {
    assert.isTrue(hasStakeToClaim(settledYes, 0));
    assert.isTrue(hasStakeToClaim(settledYes, 2));
  });

  it("is false for a reporter who did not report", () => {
    assert.isFalse(hasStakeToClaim(settledYes, 1));
  });

  it("is false for a reporter who reported the wrong outcome", () => {
    assert.isFalse(hasStakeToClaim({ ...settledYes, finalOutcome: 2 }, 0));
  });

  it("is false once the stake has been claimed", () => {
    assert.isFalse(hasStakeToClaim({ ...settledYes, reporterClaimed: [true, false, false] }, 0));
  });

  it("is false before the market is finalized", () => {
    assert.isFalse(hasStakeToClaim({ ...settledYes, state: "proposed" }, 0));
  });

  it("is false when there is nothing to pay out", () => {
    assert.isFalse(hasStakeToClaim({ ...settledYes, payoutPerWinner: 0n }, 0));
  });
});
