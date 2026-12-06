/**
 * A reporter bot: one key, one feed. It watches the markets of one reporter
 * set, reports finished games, finalizes markets whose outcome is settled, and
 * claims its stake back from markets it reported correctly.
 *
 * Run: REPORTER_KEYPAIR=keys/reporter-espn.json FEED=espn REPORTER_SET=<address> pnpm bot
 */
import { Connection, Keypair, PublicKey } from "@solana/web3.js";

import {
  assertNotMainnet,
  chainTime,
  claimBondIx,
  fetchReporterSet,
  fetchResolutionsForSet,
  finalizeIx,
  loadKeypair,
  loadPrograms,
  reportIx,
  sendIxs,
  type Outcome,
  type Programs,
  type ReporterSetView,
  type ResolutionView,
} from "../../client/src";
import { hasStakeToClaim, outcomeFor } from "./decide";
import { espnFeed } from "./feeds/espn";
import { nhlFeed } from "./feeds/nhl";
import { theSportsDbFeed } from "./feeds/thesportsdb";
import type { Feed } from "./feeds/types";
import { parseRule } from "./rule";

export const FEEDS: Record<string, Feed> = {
  espn: espnFeed,
  thesportsdb: theSportsDbFeed,
  nhl: nhlFeed,
};

export interface ReporterContext {
  programs: Programs;
  reporter: Keypair;
  feed: Feed;
  reporterSet: PublicKey;
  log: (message: string) => void;
}

export interface BotAction {
  kind: "report" | "finalize" | "claim";
  market: PublicKey;
  outcome?: Outcome;
  signature: string;
}

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** The outcome this reporter should post for a market, or null to stay silent. */
async function decideReport(
  ctx: ReporterContext,
  resolution: ResolutionView,
): Promise<Outcome | null> {
  const rule = parseRule(resolution.rule);
  if (!ctx.feed.leagues.includes(rule.league)) return null;
  const result = await ctx.feed.lookup(rule);
  ctx.log(`${ctx.feed.name}: ${resolution.rule} is ${JSON.stringify(result)}`);
  return outcomeFor(rule, result);
}

function canFinalize(resolution: ResolutionView, set: ReporterSetView, now: number): boolean {
  if (resolution.state === "ruled") return true;
  return resolution.state === "proposed" && now >= resolution.proposedAt + set.disputeWindow;
}

async function handleMarket(
  ctx: ReporterContext,
  set: ReporterSetView,
  myIndex: number,
  resolution: ResolutionView,
  now: number,
): Promise<BotAction | null> {
  const ref = {
    market: resolution.market,
    reporterSet: ctx.reporterSet,
    marketId: resolution.marketId,
  };
  const me = ctx.reporter.publicKey;

  if (resolution.state === "open" && now >= resolution.endTs && resolution.reports[myIndex] === 0) {
    const outcome = await decideReport(ctx, resolution);
    if (outcome === null) return null;
    const signature = await sendIxs(
      ctx.programs.connection,
      [await reportIx(ctx.programs, ref, me, outcome)],
      [ctx.reporter],
    );
    return { kind: "report", market: resolution.market, outcome, signature };
  }

  if (hasStakeToClaim(resolution, myIndex)) {
    const signature = await sendIxs(
      ctx.programs.connection,
      [await claimBondIx(ctx.programs, ref, me)],
      [ctx.reporter],
    );
    return { kind: "claim", market: resolution.market, signature };
  }

  if (canFinalize(resolution, set, now)) {
    const signature = await sendIxs(
      ctx.programs.connection,
      [await finalizeIx(ctx.programs, ref, me)],
      [ctx.reporter],
    );
    return { kind: "finalize", market: resolution.market, signature };
  }
  return null;
}

/** One pass over every market of the reporter set. A failure on one market does not stop the rest. */
export async function runOnce(ctx: ReporterContext): Promise<BotAction[]> {
  const set = await fetchReporterSet(ctx.programs, ctx.reporterSet);
  const myIndex = set.reporters.findIndex((key) => key.equals(ctx.reporter.publicKey));
  if (myIndex < 0) {
    throw new Error(`${ctx.reporter.publicKey.toBase58()} is not a reporter in this set`);
  }
  const now = await chainTime(ctx.programs);
  const resolutions = await fetchResolutionsForSet(ctx.programs, ctx.reporterSet);

  const actions: BotAction[] = [];
  for (const resolution of resolutions) {
    try {
      const action = await handleMarket(ctx, set, myIndex, resolution, now);
      if (action) {
        ctx.log(`${ctx.feed.name}: ${action.kind} ${action.market.toBase58()} ${action.signature}`);
        actions.push(action);
      }
    } catch (error: unknown) {
      ctx.log(`${ctx.feed.name}: skipped ${resolution.market.toBase58()}: ${errorMessage(error)}`);
    }
  }
  return actions;
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

async function main(): Promise<void> {
  const feedName = requireEnv("FEED");
  const feed = FEEDS[feedName];
  if (!feed) throw new Error(`FEED must be one of ${Object.keys(FEEDS).join(", ")}`);
  const reporter = loadKeypair(requireEnv("REPORTER_KEYPAIR"));
  const reporterSet = new PublicKey(requireEnv("REPORTER_SET"));
  const pollSeconds = Number(process.env.POLL_SECONDS ?? "20");
  const connection = new Connection(
    process.env.RPC_URL ?? "https://api.devnet.solana.com",
    "confirmed",
  );
  await assertNotMainnet(connection);

  const ctx: ReporterContext = {
    programs: loadPrograms(connection, reporter),
    reporter,
    feed,
    reporterSet,
    log: (message) => process.stdout.write(`${new Date().toISOString()} ${message}\n`),
  };
  ctx.log(`${feed.name}: reporter ${reporter.publicKey.toBase58()} watching ${reporterSet.toBase58()}`);
  for (;;) {
    try {
      await runOnce(ctx);
    } catch (error: unknown) {
      ctx.log(`${feed.name}: pass failed: ${errorMessage(error)}`);
    }
    await new Promise((resolve) => setTimeout(resolve, pollSeconds * 1000));
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    process.stderr.write(`${errorMessage(error)}\n`);
    process.exit(1);
  });
}
