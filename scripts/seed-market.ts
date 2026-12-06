/**
 * Creates a resolver market and seeds it with liquidity at 50%. Shared by the
 * `market:create` command and the production end-to-end test.
 */
import { randomBytes } from "node:crypto";
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";

import {
  createMarketIx,
  createReporterSetIx,
  depositLiquidityIx,
  deriveMarket,
  deriveReporterSet,
  loadPrograms,
  sendIxs,
  type ReporterSetParams,
} from "../client/src";
import { parseRule } from "../bots/src/rule";

export const MUSDC = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
export const MUSDC_UNIT = 1_000_000;
const EVEN_PRICE_BPS = 5_000;
/** Each report or challenge stakes this much; a wrong one loses it. */
export const DEFAULT_BOND_LAMPORTS = 1 * LAMPORTS_PER_SOL;

export interface SetWindows {
  disputeWindow: number;
  reportGrace: number;
  councilTimeout: number;
  /** Stake per report or challenge. */
  bondLamports?: number;
}

export interface SeedMarketInput {
  connection: Connection;
  creator: Keypair;
  lp: Keypair;
  reporters: PublicKey[];
  council: PublicKey[];
  setId: number;
  /** Used only when the set does not exist yet. */
  windows: SetWindows;
  rule: string;
  endTs: number;
  liquidityUnits: bigint;
}

export interface SeededMarket {
  market: PublicKey;
  marketId: bigint;
  reporterSet: PublicKey;
  signatures: { reporterSet?: string; create: string; deposit: string };
}

export async function seedMarket(input: SeedMarketInput): Promise<SeededMarket> {
  const rule = parseRule(input.rule);
  const programs = loadPrograms(input.connection, input.creator);
  const reporterSet = deriveReporterSet(input.creator.publicKey, input.setId);
  const signatures: Partial<SeededMarket["signatures"]> = {};

  if ((await input.connection.getAccountInfo(reporterSet)) === null) {
    const params: ReporterSetParams = {
      setId: input.setId,
      reporters: input.reporters,
      quorum: 2,
      council: input.council,
      councilThreshold: 2,
      disputeWindow: input.windows.disputeWindow,
      reportGrace: input.windows.reportGrace,
      councilTimeout: input.windows.councilTimeout,
      bondLamports: input.windows.bondLamports ?? DEFAULT_BOND_LAMPORTS,
    };
    signatures.reporterSet = await sendIxs(
      input.connection,
      [await createReporterSetIx(programs, input.creator.publicKey, params)],
      [input.creator],
    );
  }

  // A random id avoids clashing with (or being squatted by) another creator.
  const marketId = randomBytes(8).readBigUInt64LE();
  const market = deriveMarket(marketId);
  signatures.create = await sendIxs(
    input.connection,
    [
      await createMarketIx(programs, {
        creator: input.creator.publicKey,
        reporterSet,
        collateralMint: MUSDC,
        marketId,
        endTs: input.endTs,
        name: `${rule.away} @ ${rule.home}: ${rule.pick} win`,
        initialPriceBps: EVEN_PRICE_BPS,
        rule: input.rule,
      }),
    ],
    [input.creator],
  );
  signatures.deposit = await sendIxs(
    input.connection,
    [
      await depositLiquidityIx(
        programs,
        { market, marketId, collateralMint: MUSDC },
        input.lp.publicKey,
        input.liquidityUnits,
      ),
    ],
    [input.lp],
  );
  return { market, marketId, reporterSet, signatures: signatures as SeededMarket["signatures"] };
}
