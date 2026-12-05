/**
 * A market's rule says which game decides it and which team must win for YES.
 *
 *   <league>:<YYYY-MM-DD>:<AWAY>@<HOME>:<PICK>     e.g. nhl:2026-12-04:SJ@NYI:SJ
 *
 * - The date is the game's start date in US Eastern time, as leagues publish it.
 * - Teams use the abbreviations in `teams.ts`.
 * - YES only if PICK wins a game with final status. NO if the other team wins
 *   or the game is postponed or cancelled.
 */
import { TEAMS, type League } from "./teams";

export interface Rule {
  league: League;
  /** YYYY-MM-DD, US Eastern. */
  date: string;
  away: string;
  home: string;
  pick: string;
}

const RULE_PATTERN = /^([a-z]+):(\d{4}-\d{2}-\d{2}):([A-Z]{2,4})@([A-Z]{2,4}):([A-Z]{2,4})$/;

function isRealDate(date: string): boolean {
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

export function parseRule(text: string): Rule {
  const match = RULE_PATTERN.exec(text);
  if (!match) {
    throw new Error(`Rule "${text}" is not in the form league:YYYY-MM-DD:AWAY@HOME:PICK`);
  }
  const [, league, date, away, home, pick] = match;
  if (!(league in TEAMS)) {
    throw new Error(`Rule "${text}" names an unsupported league "${league}"`);
  }
  const teams = TEAMS[league as League];
  if (!isRealDate(date)) throw new Error(`Rule "${text}" has an invalid date`);
  for (const team of [away, home]) {
    if (!(team in teams)) throw new Error(`Rule "${text}" names an unknown team "${team}"`);
  }
  if (away === home) throw new Error(`Rule "${text}" names the same team twice`);
  if (pick !== away && pick !== home) {
    throw new Error(`Rule "${text}" picks "${pick}", which is not one of the two teams`);
  }
  return { league: league as League, date, away, home, pick };
}

export const formatRule = (rule: Rule): string =>
  `${rule.league}:${rule.date}:${rule.away}@${rule.home}:${rule.pick}`;

/** The calendar day after `date` (YYYY-MM-DD). Evening US games start on the next UTC day. */
export function nextDay(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  parsed.setUTCDate(parsed.getUTCDate() + 1);
  return parsed.toISOString().slice(0, 10);
}
