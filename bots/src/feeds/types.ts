import type { Rule } from "../rule";
import type { League } from "../teams";

/** What a feed says about the game a rule names. */
export type GameResult =
  | { status: "final"; winner: "home" | "away" }
  /** Scheduled or in progress. */
  | { status: "pending" }
  /** Postponed or cancelled. */
  | { status: "void" }
  /** The feed does not list this game; the reporter abstains. */
  | { status: "not_found" };

export interface Feed {
  name: string;
  leagues: readonly League[];
  lookup(rule: Rule): Promise<GameResult>;
}

export function winnerByScore(home: number, away: number): GameResult {
  if (!Number.isFinite(home) || !Number.isFinite(away) || home === away) {
    // A finished game with no decidable winner is not something to guess at.
    return { status: "not_found" };
  }
  return { status: "final", winner: home > away ? "home" : "away" };
}

const REQUEST_TIMEOUT_MS = 15_000;

export async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: { Accept: "application/json", "Accept-Encoding": "gzip" },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`${url} answered ${response.status}`);
  }
  return response.json();
}
