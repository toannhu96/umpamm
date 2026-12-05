/**
 * Creates one resolver market on devnet for an upcoming game and seeds it with
 * liquidity at 50%.
 *
 *   pnpm market:create <rule> <close time, ISO> [liquidity in mUSDC]
 *   pnpm market:create nhl:2026-12-05:TB@OTT:OTT 2026-12-06T00:00:00Z 100
 *
 * The close time must be the game's start, so nobody can buy a known result.
 * Uses keys/deployer.json as creator and keys/lp.json for liquidity. The
 * reporter set is created on first use with windows meant for real games.
 */
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { Connection, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";

import {
  assertNotMainnet,
  chainTime,
  createMarketIx,
  createReporterSetIx,
  depositLiquidityIx,
  deriveMarket,
  deriveReporterSet,
  loadKeypair,
  loadPrograms,
  sendIxs,
  type ReporterSetParams,
} from "../client/src";
import { parseRule } from "../bots/src/rule";

const RPC_URL = process.env.RPC_URL ?? "https://api.devnet.solana.com";
const KEYS_DIR = join(__dirname, "..", "keys");
const MUSDC = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const MUSDC_UNIT = 1_000_000;

/** The reporter set used for markets on real upcoming games; SET_ID picks another existing one. */
const LIVE_SET_ID = Number(process.env.SET_ID ?? 2);
const DISPUTE_WINDOW_SECONDS = 10 * 60;
/** A game can run three hours or more after the market closes at its start. */
const REPORT_GRACE_SECONDS = 8 * 60 * 60;
const COUNCIL_TIMEOUT_SECONDS = 2 * 60 * 60;
const BOND_LAMPORTS = 0.01 * LAMPORTS_PER_SOL;
/** pm-AMM rejects markets that close within 300 seconds. */
const MIN_SECONDS_TO_CLOSE = 330;
const DEFAULT_LIQUIDITY = 100;
const EVEN_PRICE_BPS = 5_000;

const out = (line: string): void => void process.stdout.write(`${line}\n`);
const key = (name: string) => loadKeypair(join(KEYS_DIR, `${name}.json`));

async function main(): Promise<void> {
  const [ruleText, closeText, liquidityText] = process.argv.slice(2);
  if (!ruleText || !closeText) {
    throw new Error("Usage: pnpm market:create <rule> <close time, ISO> [liquidity in mUSDC]");
  }
  if (!Number.isInteger(LIVE_SET_ID) || LIVE_SET_ID < 0) throw new Error("SET_ID must be a whole number");
  const rule = parseRule(ruleText);
  const endTs = Math.floor(new Date(closeText).getTime() / 1000);
  const liquidity = Number(liquidityText ?? DEFAULT_LIQUIDITY);
  if (!Number.isFinite(endTs)) throw new Error(`"${closeText}" is not a date`);
  if (!(liquidity > 0)) throw new Error("Liquidity must be a positive number");

  const connection = new Connection(RPC_URL, "confirmed");
  await assertNotMainnet(connection);
  const creator = key("deployer");
  const lp = key("lp");
  const programs = loadPrograms(connection, creator);
  if (endTs - (await chainTime(programs)) < MIN_SECONDS_TO_CLOSE) {
    throw new Error("The close time must be at least 330 seconds from now");
  }

  const reporterSet = deriveReporterSet(creator.publicKey, LIVE_SET_ID);
  if ((await connection.getAccountInfo(reporterSet)) === null) {
    const params: ReporterSetParams = {
      setId: LIVE_SET_ID,
      reporters: ["reporter-espn", "reporter-thesportsdb", "reporter-nhl"].map(
        (name) => key(name).publicKey,
      ),
      quorum: 2,
      council: ["council-1", "council-2", "council-3"].map((name) => key(name).publicKey),
      councilThreshold: 2,
      disputeWindow: DISPUTE_WINDOW_SECONDS,
      reportGrace: REPORT_GRACE_SECONDS,
      councilTimeout: COUNCIL_TIMEOUT_SECONDS,
      bondLamports: BOND_LAMPORTS,
    };
    const signature = await sendIxs(
      connection,
      [await createReporterSetIx(programs, creator.publicKey, params)],
      [creator],
    );
    out(`reporter set created  ${signature}`);
  }
  out(`reporter set          ${reporterSet.toBase58()}`);

  // A random id avoids clashing with (or being squatted by) another creator.
  const marketId = randomBytes(8).readBigUInt64LE();
  const market = deriveMarket(marketId);
  const created = await sendIxs(
    connection,
    [
      await createMarketIx(programs, {
        creator: creator.publicKey,
        reporterSet,
        collateralMint: MUSDC,
        marketId,
        endTs,
        name: `${rule.away} @ ${rule.home}: ${rule.pick} win`,
        initialPriceBps: EVEN_PRICE_BPS,
        rule: ruleText,
      }),
    ],
    [creator],
  );
  out(`market created        ${created}`);

  const deposited = await sendIxs(
    connection,
    [
      await depositLiquidityIx(
        programs,
        { market, marketId, collateralMint: MUSDC },
        lp.publicKey,
        BigInt(Math.round(liquidity * MUSDC_UNIT)),
      ),
    ],
    [lp],
  );
  out(`liquidity deposited   ${deposited}`);
  out(`market                ${market.toBase58()}  closes ${new Date(endTs * 1000).toISOString()}`);
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
