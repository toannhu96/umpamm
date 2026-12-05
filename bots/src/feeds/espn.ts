/** ESPN's public scoreboard. Unofficial and undocumented; fine for devnet. */
import { z } from "zod";

import type { Rule } from "../rule";
import type { League } from "../teams";
import { fetchJson, winnerByScore, type Feed, type GameResult } from "./types";

const LEAGUE_PATHS: Record<League, string> = {
  nba: "basketball/nba",
  nhl: "hockey/nhl",
};

const scoreboardSchema = z.object({
  events: z.array(
    z.object({
      competitions: z
        .array(
          z.object({
            status: z.object({ type: z.object({ name: z.string() }) }),
            competitors: z.array(
              z.object({
                homeAway: z.enum(["home", "away"]),
                score: z.string().optional(),
                winner: z.boolean().optional(),
                team: z.object({ abbreviation: z.string() }),
              }),
            ),
          }),
        )
        .min(1),
    }),
  ),
});

const VOID_STATUSES = new Set(["STATUS_POSTPONED", "STATUS_CANCELED", "STATUS_FORFEIT"]);

export function parseEspn(payload: unknown, rule: Rule): GameResult {
  const { events } = scoreboardSchema.parse(payload);
  for (const event of events) {
    const { status, competitors } = event.competitions[0];
    const home = competitors.find((c) => c.homeAway === "home");
    const away = competitors.find((c) => c.homeAway === "away");
    if (home?.team.abbreviation !== rule.home || away?.team.abbreviation !== rule.away) continue;

    if (VOID_STATUSES.has(status.type.name)) return { status: "void" };
    if (status.type.name !== "STATUS_FINAL") return { status: "pending" };
    if (home.winner !== away.winner) {
      return { status: "final", winner: home.winner ? "home" : "away" };
    }
    return winnerByScore(Number(home.score), Number(away.score));
  }
  return { status: "not_found" };
}

export const espnFeed: Feed = {
  name: "espn",
  leagues: ["nba", "nhl"],
  async lookup(rule) {
    const dates = rule.date.replaceAll("-", "");
    const url = `https://site.api.espn.com/apis/site/v2/sports/${LEAGUE_PATHS[rule.league]}/scoreboard?dates=${dates}`;
    return parseEspn(await fetchJson(url), rule);
  },
};
