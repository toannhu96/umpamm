import { expect } from "chai";

import { stageOf, type StageInput } from "../src/lib/stage";

const base: StageInput = {
  state: "open",
  endTs: 1_000,
  proposedAt: 0,
  disputedAt: 0,
  disputeWindow: 60,
  reportGrace: 120,
  councilTimeout: 300,
};

describe("stageOf", () => {
  it("is open for trading until the end time, then waits for reports", () => {
    expect(stageOf(base, 999)).to.deep.equal({ kind: "trading", label: "Open", deadline: 1_000 });
    expect(stageOf(base, 1_000).kind).to.equal("reporting");
    expect(stageOf(base, 1_000).deadline).to.equal(1_120);
  });

  it("is stalled once the grace period ends without a proposal", () => {
    expect(stageOf(base, 1_119).kind).to.equal("reporting");
    expect(stageOf(base, 1_120)).to.deep.equal({ kind: "stalled", label: "No quorum", deadline: null });
  });

  it("runs the challenge window from the proposal, then is ready to settle", () => {
    const proposed: StageInput = { ...base, state: "proposed", proposedAt: 1_010 };
    expect(stageOf(proposed, 1_069)).to.include({ kind: "window", deadline: 1_070 });
    expect(stageOf(proposed, 1_070)).to.include({ kind: "ready", deadline: null });
  });

  it("stays with the council until its timeout, then is ready to settle", () => {
    const disputed: StageInput = { ...base, state: "disputed", disputedAt: 1_020 };
    expect(stageOf(disputed, 1_319)).to.include({ kind: "council", deadline: 1_320 });
    expect(stageOf(disputed, 1_320).kind).to.equal("ready");
  });

  it("is ready once the council has ruled and final once settled", () => {
    expect(stageOf({ ...base, state: "ruled" }, 5_000).kind).to.equal("ready");
    expect(stageOf({ ...base, state: "finalized" }, 5_000).kind).to.equal("final");
  });
});
