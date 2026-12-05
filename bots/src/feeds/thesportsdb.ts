/**
 * TheSportsDB, free shared key. It lists games by UTC date and by league id,
 * names teams in full, and caps the free list at a few games per day, so a
 * game missing here means "abstain", never "no".
 */
import { z } from "zod";

import { nextDay, type Rule } from "../rule";
import { teamOf, type League } from "../teams";
import { fetchJson, winnerByScore, type Feed, type GameResult } from "./types";

const LEAGUE_IDS: Partial<Record<League, number>> = { nhl: 4380, nba: 4387 };
const FREE_KEY = "123";

const eventsSchema = z.object({
  events: z
    .array(
      z.object({
        strHomeTeam: z.string(),
        strAwayTeam: z.string(),
        intHomeScore: z.string().nullable(),
        intAwayScore: z.string().nullable(),
        strStatus: z.string().nullable(),
        strPostponed: z.string().nullable().optional(),
      }),
    )
    .nullable(),
});

/** Finished: full time, after overtime, after penalties/shootout. */
const FINAL_STATUSES = new Set(["FT", "AOT", "AP", "Match Finished"]);
const VOID_STATUSES = new Set(["PST", "CANC", "ABD", "Postponed", "Cancelled"]);

const endsWithNickname = (fullName: string, nickname: string) =>
  fullName.trim().toLowerCase().endsWith(nickname.toLowerCase());

export function parseTheSportsDb(payload: unknown, rule: Rule): GameResult {
  const events = eventsSchema.parse(payload).events ?? [];
  const home = teamOf(rule.league, rule.home).nickname;
  const away = teamOf(rule.league, rule.away).nickname;
  const event = events.find(
    (e) => endsWithNickname(e.strHomeTeam, home) && endsWithNickname(e.strAwayTeam, away),
  );
  if (!event) return { status: "not_found" };

  const status = event.strStatus ?? "";
  if (event.strPostponed === "yes" || VOID_STATUSES.has(status)) return { status: "void" };
  if (!FINAL_STATUSES.has(status)) return { status: "pending" };
  return winnerByScore(Number(event.intHomeScore), Number(event.intAwayScore));
}

export const theSportsDbFeed: Feed = {
  name: "thesportsdb",
  leagues: ["nhl", "nba"],
  async lookup(rule) {
    const leagueId = LEAGUE_IDS[rule.league];
    if (leagueId === undefined) return { status: "not_found" };
    // An evening game in US Eastern time starts on the next UTC day.
    for (const date of [rule.date, nextDay(rule.date)]) {
      const url = `https://www.thesportsdb.com/api/v1/json/${FREE_KEY}/eventsday.php?d=${date}&l=${leagueId}`;
      const result = parseTheSportsDb(await fetchJson(url), rule);
      if (result.status !== "not_found") return result;
    }
    return { status: "not_found" };
  },
};
