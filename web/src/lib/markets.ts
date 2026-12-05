import { PublicKey } from "@solana/web3.js";

import { parseRule, type Rule } from "../../../bots/src/rule";
import { teamOf } from "../../../bots/src/teams";
import {
  fetchAllResolutions,
  fetchPmMarkets,
  fetchReporterSets,
  type PmMarketView,
  type ReporterSetView,
  type ResolutionView,
} from "../../../client/src/accounts";
import { COLLATERAL_MINT, programs } from "./chain";

export interface Fixture {
  id: string;
  resolution: ResolutionView;
  pool: PmMarketView;
  officials: ReporterSetView;
  rule: Rule;
  awayName: string;
  homeName: string;
  pickName: string;
}

function tryParseRule(text: string): Rule | null {
  try {
    return parseRule(text);
  } catch {
    // A market whose rule this page cannot read is not shown; it is not an error.
    return null;
  }
}

function uniqueKeys(keys: PublicKey[]): PublicKey[] {
  const seen = new Map(keys.map((key) => [key.toBase58(), key]));
  return [...seen.values()];
}

/** Every resolver market on mUSDC with a rule this page understands, latest close first. */
export async function loadFixtures(): Promise<Fixture[]> {
  const resolutions = (await fetchAllResolutions(programs)).filter((resolution) =>
    resolution.collateralMint.equals(COLLATERAL_MINT),
  );
  const setKeys = uniqueKeys(resolutions.map((resolution) => resolution.reporterSet));
  const [pools, sets] = await Promise.all([
    fetchPmMarkets(programs, resolutions.map((resolution) => resolution.market)),
    fetchReporterSets(programs, setKeys),
  ]);
  const setByKey = new Map(setKeys.map((key, index) => [key.toBase58(), sets[index]]));

  const fixtures = resolutions.flatMap((resolution, index): Fixture[] => {
    const pool = pools[index];
    const officials = setByKey.get(resolution.reporterSet.toBase58());
    const rule = tryParseRule(resolution.rule);
    if (!pool || !officials || !rule) return [];
    return [
      {
        id: resolution.market.toBase58(),
        resolution,
        pool,
        officials,
        rule,
        awayName: teamOf(rule.league, rule.away).nickname,
        homeName: teamOf(rule.league, rule.home).nickname,
        pickName: teamOf(rule.league, rule.pick).nickname,
      },
    ];
  });
  return fixtures.sort((a, b) => b.resolution.endTs - a.resolution.endTs);
}
