/**
 * Scores from ESPN's public scoreboard, shown next to a market for context.
 * Unofficial. They never decide a market: only the on-chain reporters do.
 */
import { z } from "zod";

import type { Rule } from "../../../bots/src/rule";

export interface Score {
  away: number | null;
  home: number | null;
  /** ESPN's short status, e.g. "Final", "7:00 PM EST", "2nd 11:40". */
  detail: string;
  isFinal: boolean;
  isLive: boolean;
}

const LEAGUE_PATHS: Record<Rule["league"], string> = {
  nba: "basketball/nba",
  nhl: "hockey/nhl",
};
const REQUEST_TIMEOUT_MS = 10_000;

const scoreboardSchema = z.object({
  events: z.array(
    z.object({
      competitions: z
        .array(
          z.object({
            status: z.object({
              type: z.object({ state: z.string(), shortDetail: z.string(), completed: z.boolean() }),
            }),
            competitors: z.array(
              z.object({
                homeAway: z.enum(["home", "away"]),
                score: z.string().optional(),
                team: z.object({ abbreviation: z.string() }),
              }),
            ),
          }),
        )
        .min(1),
    }),
  ),
});

const toScore = (text: string | undefined, started: boolean): number | null => {
  const value = Number(text);
  return started && text !== undefined && Number.isFinite(value) ? value : null;
};

export function parseScore(payload: unknown, rule: Rule): Score | null {
  const { events } = scoreboardSchema.parse(payload);
  for (const event of events) {
    const { status, competitors } = event.competitions[0];
    const home = competitors.find((side) => side.homeAway === "home");
    const away = competitors.find((side) => side.homeAway === "away");
    if (home?.team.abbreviation !== rule.home || away?.team.abbreviation !== rule.away) continue;
    const started = status.type.state !== "pre";
    return {
      away: toScore(away.score, started),
      home: toScore(home.score, started),
      detail: status.type.shortDetail,
      isFinal: status.type.completed,
      isLive: status.type.state === "in",
    };
  }
  return null;
}

export const scoreKey = (rule: Rule): string => `${rule.league}:${rule.date}`;

/** One request per league and day covers every game on that day. */
export async function fetchScoreboard(rule: Rule): Promise<unknown> {
  const dates = rule.date.replaceAll("-", "");
  const url = `https://site.api.espn.com/apis/site/v2/sports/${LEAGUE_PATHS[rule.league]}/scoreboard?dates=${dates}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`ESPN answered ${response.status}`);
  return response.json();
}

/**
 * Scores after a refresh: fresh ones win, and a market the feed did not
 * answer for this time keeps its last known score instead of going blank.
 */
export const mergeScores = (
  previous: Record<string, Score>,
  fresh: Record<string, Score>,
): Record<string, Score> => ({ ...previous, ...fresh });
