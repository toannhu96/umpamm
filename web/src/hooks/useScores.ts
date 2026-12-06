import { useMemo, useRef } from "react";

import type { Fixture } from "../lib/markets";
import { fetchScoreboard, mergeScores, parseScore, scoreKey, type Score } from "../lib/scores";
import { usePolled } from "./usePolled";

const SCORE_REFRESH_MS = 60_000;

async function loadScores(fixtures: Fixture[]): Promise<Record<string, Score>> {
  const days = new Map(fixtures.map((fixture) => [scoreKey(fixture.rule), fixture.rule]));
  const boards = await Promise.all(
    [...days.entries()].map(async ([key, rule]) => {
      try {
        return [key, await fetchScoreboard(rule)] as const;
      } catch {
        // Scores are decoration from an unofficial feed; a market still shows without them.
        return [key, null] as const;
      }
    }),
  );
  const boardByDay = new Map(boards);
  const entries = fixtures.flatMap((fixture): [string, Score][] => {
    const board = boardByDay.get(scoreKey(fixture.rule));
    if (!board) return [];
    try {
      const score = parseScore(board, fixture.rule);
      return score ? [[fixture.id, score]] : [];
    } catch {
      return [];
    }
  });
  return Object.fromEntries(entries);
}

/** ESPN scores per market address, for context only. */
export function useScores(fixtures: Fixture[]): Record<string, Score> {
  const key = useMemo(
    () => [...new Set(fixtures.map((fixture) => scoreKey(fixture.rule)))].sort().join("|"),
    [fixtures],
  );
  // ESPN answers intermittently; a failed refresh must not blank scores already shown.
  const known = useRef<Record<string, Score>>({});
  const { data } = usePolled(
    async () => {
      known.current = mergeScores(known.current, await loadScores(fixtures));
      return known.current;
    },
    SCORE_REFRESH_MS,
    key,
  );
  return data ?? known.current;
}
