import { OUTCOME_NO, OUTCOME_YES, type Outcome } from "../../client/src";
import type { GameResult } from "./feeds/types";
import type { Rule } from "./rule";

/**
 * Turns what a feed says into what a reporter posts. `null` means "do not
 * report": the game is not finished, or this feed does not know it.
 */
export function outcomeFor(rule: Rule, result: GameResult): Outcome | null {
  switch (result.status) {
    case "final": {
      const winner = result.winner === "home" ? rule.home : rule.away;
      return winner === rule.pick ? OUTCOME_YES : OUTCOME_NO;
    }
    case "void":
      return OUTCOME_NO;
    case "pending":
    case "not_found":
      return null;
  }
}

/** The parts of a resolution that decide whether a reporter can claim its stake back. */
export interface ClaimView {
  state: string;
  finalOutcome: number;
  reports: number[];
  reporterClaimed: boolean[];
  payoutPerWinner: bigint;
}

/**
 * True once a market is settled and this reporter reported the final outcome
 * and has not yet pulled its stake (plus any share of wrong reporters' stakes).
 */
export function hasStakeToClaim(resolution: ClaimView, reporterIndex: number): boolean {
  return (
    resolution.state === "finalized" &&
    resolution.payoutPerWinner > 0n &&
    resolution.reports[reporterIndex] === resolution.finalOutcome &&
    !resolution.reporterClaimed[reporterIndex]
  );
}
