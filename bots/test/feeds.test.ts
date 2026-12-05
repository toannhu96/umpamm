import { assert } from "chai";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { OUTCOME_NO, OUTCOME_YES } from "../../client/src/instructions";
import { outcomeFor } from "../src/decide";
import { parseEspn } from "../src/feeds/espn";
import { parseNhl } from "../src/feeds/nhl";
import { parseTheSportsDb } from "../src/feeds/thesportsdb";
import { winnerByScore } from "../src/feeds/types";
import { nextDay, parseRule } from "../src/rule";

/** Trimmed copies of real responses fetched on 2026-12-05. */
const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(join(__dirname, "fixtures", name), "utf8"));

// San Jose won 3-2 at the Islanders on 2026-12-04 (US Eastern).
const SHARKS_WIN = parseRule("nhl:2026-12-04:SJ@NYI:SJ");
const ISLANDERS_WIN = parseRule("nhl:2026-12-04:SJ@NYI:NYI");
const NOT_PLAYED = parseRule("nhl:2026-12-04:TOR@MTL:TOR");

describe("rule", () => {
  it("parses a well-formed rule", () => {
    assert.deepEqual(SHARKS_WIN, {
      league: "nhl",
      date: "2026-12-04",
      away: "SJ",
      home: "NYI",
      pick: "SJ",
    });
  });

  const invalid: [string, string][] = [
    ["espn-nba:401909450:ATL", "not in the form"],
    ["mlb:2026-12-04:SJ@NYI:SJ", "unsupported league"],
    ["nhl:2026-02-30:SJ@NYI:SJ", "invalid date"],
    ["nhl:2026-12-04:XXX@NYI:NYI", "unknown team"],
    ["nhl:2026-12-04:SJ@SJ:SJ", "same team twice"],
    ["nhl:2026-12-04:SJ@NYI:TOR", "not one of the two teams"],
  ];
  for (const [text, reason] of invalid) {
    it(`rejects "${text}" (${reason})`, () => {
      assert.throws(() => parseRule(text), reason);
    });
  }

  it("rolls the date over month and year ends", () => {
    assert.equal(nextDay("2026-12-31"), "2027-01-01");
    assert.equal(nextDay("2026-12-04"), "2026-12-05");
  });
});

describe("three feeds agree on the same finished game", () => {
  const feeds: [string, (rule: typeof SHARKS_WIN) => ReturnType<typeof parseEspn>][] = [
    ["espn", (rule) => parseEspn(fixture("espn-nhl-20261204.json"), rule)],
    ["thesportsdb", (rule) => parseTheSportsDb(fixture("thesportsdb-nhl-2026-12-05.json"), rule)],
    ["nhl", (rule) => parseNhl(fixture("nhl-2026-12-04.json"), rule)],
  ];
  for (const [name, lookup] of feeds) {
    it(`${name} reports the away team as winner`, () => {
      const result = lookup(SHARKS_WIN);
      assert.deepEqual(result, { status: "final", winner: "away" });
      assert.equal(outcomeFor(SHARKS_WIN, result), OUTCOME_YES);
      assert.equal(outcomeFor(ISLANDERS_WIN, lookup(ISLANDERS_WIN)), OUTCOME_NO);
    });

    it(`${name} abstains on a game it does not list`, () => {
      const result = lookup(NOT_PLAYED);
      assert.deepEqual(result, { status: "not_found" });
      assert.isNull(outcomeFor(NOT_PLAYED, result));
    });
  }
});

describe("espn", () => {
  it("reads an NBA final", () => {
    const rule = parseRule("nba:2026-12-04:PHI@ATL:ATL");
    const result = parseEspn(fixture("espn-nba-20261204.json"), rule);
    assert.deepEqual(result, { status: "final", winner: "home" });
    assert.equal(outcomeFor(rule, result), OUTCOME_YES);
  });

  const withStatus = (name: string) => ({
    events: [
      {
        competitions: [
          {
            status: { type: { name } },
            competitors: [
              { homeAway: "home", score: "0", team: { abbreviation: "NYI" } },
              { homeAway: "away", score: "0", team: { abbreviation: "SJ" } },
            ],
          },
        ],
      },
    ],
  });

  it("treats a game in progress as pending", () => {
    const result = parseEspn(withStatus("STATUS_IN_PROGRESS"), SHARKS_WIN);
    assert.deepEqual(result, { status: "pending" });
    assert.isNull(outcomeFor(SHARKS_WIN, result));
  });

  it("treats a postponed game as void, which resolves NO", () => {
    const result = parseEspn(withStatus("STATUS_POSTPONED"), SHARKS_WIN);
    assert.deepEqual(result, { status: "void" });
    assert.equal(outcomeFor(SHARKS_WIN, result), OUTCOME_NO);
  });

  it("rejects a response with an unexpected shape", () => {
    assert.throws(() => parseEspn({ events: "nope" }, SHARKS_WIN));
  });
});

describe("thesportsdb", () => {
  const event = (overrides: Record<string, unknown>) => ({
    events: [
      {
        strHomeTeam: "New York Islanders",
        strAwayTeam: "San Jose Sharks",
        intHomeScore: null,
        intAwayScore: null,
        strStatus: "NS",
        strPostponed: "no",
        ...overrides,
      },
    ],
  });

  it("treats an unstarted game as pending", () => {
    assert.deepEqual(parseTheSportsDb(event({}), SHARKS_WIN), { status: "pending" });
  });

  it("treats a postponed game as void", () => {
    assert.deepEqual(parseTheSportsDb(event({ strPostponed: "yes" }), SHARKS_WIN), {
      status: "void",
    });
  });

  it("handles an empty day", () => {
    assert.deepEqual(parseTheSportsDb({ events: null }, SHARKS_WIN), { status: "not_found" });
  });
});

describe("nhl", () => {
  const game = (overrides: Record<string, unknown>) => ({
    games: [
      {
        gameState: "LIVE",
        gameScheduleState: "OK",
        awayTeam: { abbrev: "SJS", score: 1 },
        homeTeam: { abbrev: "NYI", score: 1 },
        ...overrides,
      },
    ],
  });

  it("maps rule abbreviations to the league's own", () => {
    assert.deepEqual(parseNhl(game({}), SHARKS_WIN), { status: "pending" });
  });

  it("treats a postponed game as void", () => {
    assert.deepEqual(parseNhl(game({ gameScheduleState: "PPD" }), SHARKS_WIN), { status: "void" });
  });
});

describe("winnerByScore", () => {
  it("refuses to pick a winner from a tie or a missing score", () => {
    assert.deepEqual(winnerByScore(2, 2), { status: "not_found" });
    assert.deepEqual(winnerByScore(NaN, 2), { status: "not_found" });
  });
});
