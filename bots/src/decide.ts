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
