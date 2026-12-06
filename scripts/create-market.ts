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
import { join } from "node:path";
import { Connection, LAMPORTS_PER_SOL } from "@solana/web3.js";

import { assertNotMainnet, chainTime, loadKeypair, loadPrograms } from "../client/src";
import { parseRule } from "../bots/src/rule";
import { MUSDC_UNIT, seedMarket } from "./seed-market";

const RPC_URL = process.env.RPC_URL ?? "https://api.devnet.solana.com";
const KEYS_DIR = join(__dirname, "..", "keys");

/**
 * The reporter set for markets on real upcoming games (1 SOL stake per report);
 * SET_ID picks another. Set 2 was the first live set, with 0.01 SOL stakes.
 */
const LIVE_SET_ID = Number(process.env.SET_ID ?? 4);
const LIVE_WINDOWS = {
  disputeWindow: 10 * 60,
  /** A game can run three hours or more after the market closes at its start. */
  reportGrace: 8 * 60 * 60,
  councilTimeout: 2 * 60 * 60,
  bondLamports: LAMPORTS_PER_SOL,
};
/** pm-AMM rejects markets that close within 300 seconds. */
const MIN_SECONDS_TO_CLOSE = 330;
const DEFAULT_LIQUIDITY = 100;

const out = (line: string): void => void process.stdout.write(`${line}\n`);
const key = (name: string) => loadKeypair(join(KEYS_DIR, `${name}.json`));

async function main(): Promise<void> {
  const [ruleText, closeText, liquidityText] = process.argv.slice(2);
  if (!ruleText || !closeText) {
    throw new Error("Usage: pnpm market:create <rule> <close time, ISO> [liquidity in mUSDC]");
  }
  if (!Number.isInteger(LIVE_SET_ID) || LIVE_SET_ID < 0) throw new Error("SET_ID must be a whole number");
  parseRule(ruleText);
  const endTs = Math.floor(new Date(closeText).getTime() / 1000);
  const liquidity = Number(liquidityText ?? DEFAULT_LIQUIDITY);
  if (!Number.isFinite(endTs)) throw new Error(`"${closeText}" is not a date`);
  if (!(liquidity > 0)) throw new Error("Liquidity must be a positive number");

  const connection = new Connection(RPC_URL, "confirmed");
  await assertNotMainnet(connection);
  const creator = key("deployer");
  if (endTs - (await chainTime(loadPrograms(connection, creator))) < MIN_SECONDS_TO_CLOSE) {
    throw new Error("The close time must be at least 330 seconds from now");
  }

  const seeded = await seedMarket({
    connection,
    creator,
    lp: key("lp"),
    reporters: ["reporter-espn", "reporter-thesportsdb", "reporter-nhl"].map((name) => key(name).publicKey),
    council: ["council-1", "council-2", "council-3"].map((name) => key(name).publicKey),
    setId: LIVE_SET_ID,
    windows: LIVE_WINDOWS,
    rule: ruleText,
    endTs,
    liquidityUnits: BigInt(Math.round(liquidity * MUSDC_UNIT)),
  });
  if (seeded.signatures.reporterSet) out(`reporter set created  ${seeded.signatures.reporterSet}`);
  out(`reporter set          ${seeded.reporterSet.toBase58()}`);
  out(`market created        ${seeded.signatures.create}`);
  out(`liquidity deposited   ${seeded.signatures.deposit}`);
  out(`market                ${seeded.market.toBase58()}  closes ${new Date(endTs * 1000).toISOString()}`);
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
