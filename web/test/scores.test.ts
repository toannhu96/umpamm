import { expect } from "chai";

import { mergeScores, type Score } from "../src/lib/scores";

const final32: Score = { away: 3, home: 2, detail: "Final", isFinal: true, isLive: false };
const live10: Score = { away: 1, home: 0, detail: "2nd 10:00", isFinal: false, isLive: true };

describe("mergeScores", () => {
  it("keeps the last known score when a refresh brings nothing for a market", () => {
    expect(mergeScores({ a: final32 }, {})).to.deep.equal({ a: final32 });
  });

  it("takes the fresh score when there is one", () => {
    expect(mergeScores({ a: live10 }, { a: final32 })).to.deep.equal({ a: final32 });
  });

  it("adds scores for new markets", () => {
    expect(mergeScores({ a: final32 }, { b: live10 })).to.deep.equal({ a: final32, b: live10 });
  });
});
