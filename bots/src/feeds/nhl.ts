/** The NHL's own web API. Hockey only. */
import { z } from "zod";

import type { Rule } from "../rule";
import { teamOf } from "../teams";
import { fetchJson, winnerByScore, type Feed, type GameResult } from "./types";

const teamSchema = z.object({ abbrev: z.string(), score: z.number().optional() });
const scoreSchema = z.object({
  games: z.array(
    z.object({
      gameState: z.string(),
      gameScheduleState: z.string().optional(),
      awayTeam: teamSchema,
      homeTeam: teamSchema,
    }),
  ),
});

const FINAL_STATES = new Set(["OFF", "FINAL"]);
const VOID_SCHEDULE_STATES = new Set(["PPD", "CNCL", "SUSP"]);

const nhlAbbreviation = (abbreviation: string) =>
  teamOf("nhl", abbreviation).leagueAbbreviation ?? abbreviation;

export function parseNhl(payload: unknown, rule: Rule): GameResult {
  const { games } = scoreSchema.parse(payload);
  const home = nhlAbbreviation(rule.home);
  const away = nhlAbbreviation(rule.away);
  const game = games.find((g) => g.homeTeam.abbrev === home && g.awayTeam.abbrev === away);
  if (!game) return { status: "not_found" };

  if (VOID_SCHEDULE_STATES.has(game.gameScheduleState ?? "")) return { status: "void" };
  if (!FINAL_STATES.has(game.gameState)) return { status: "pending" };
  return winnerByScore(game.homeTeam.score ?? NaN, game.awayTeam.score ?? NaN);
}

export const nhlFeed: Feed = {
  name: "nhl",
  leagues: ["nhl"],
  async lookup(rule) {
    if (rule.league !== "nhl") return { status: "not_found" };
    return parseNhl(await fetchJson(`https://api-web.nhle.com/v1/score/${rule.date}`), rule);
  },
};
