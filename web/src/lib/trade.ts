import {
  ComputeBudgetProgram,
  PublicKey,
  Transaction,
  type TransactionInstruction,
} from "@solana/web3.js";

import {
  HEAVY_COMPUTE_UNITS,
  claimWinningsIx,
  ensureTraderAccountsIxs,
  escalateIx,
  finalizeIx,
  swapIx,
} from "../../../client/src/instructions";
import { assertDevnet, connection, programs } from "./chain";
import type { Fixture } from "./markets";
import type { Side } from "./pricing";

/** Sends a transaction through the connected wallet and returns its signature. */
export type SendTransaction = (transaction: Transaction) => Promise<string>;

/** Accept up to this much less than quoted before the swap reverts. */
export const SLIPPAGE_TOLERANCE = 0.03;

const marketRef = (fixture: Fixture) => ({
  market: fixture.resolution.market,
  marketId: fixture.resolution.marketId,
  collateralMint: fixture.resolution.collateralMint,
});

async function sendAndConfirm(
  payer: PublicKey,
  instructions: TransactionInstruction[],
  send: SendTransaction,
): Promise<string> {
  await assertDevnet();
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
  const transaction = new Transaction({ feePayer: payer, blockhash, lastValidBlockHeight }).add(
    ComputeBudgetProgram.setComputeUnitLimit({ units: HEAVY_COMPUTE_UNITS }),
    ...instructions,
  );
  const signature = await send(transaction);
  const result = await connection.confirmTransaction(
    { signature, blockhash, lastValidBlockHeight },
    "confirmed",
  );
  if (result.value.err) throw new Error("The network rejected this transaction.");
  return signature;
}

export async function buyOutcome(
  fixture: Fixture,
  trader: PublicKey,
  side: Side,
  amountIn: number,
  quotedOutput: number,
  send: SendTransaction,
): Promise<string> {
  const ref = marketRef(fixture);
  const minOutput = Math.floor(quotedOutput * (1 - SLIPPAGE_TOLERANCE));
  const swap = await swapIx(
    programs,
    ref,
    trader,
    side === "yes" ? "usdcToYes" : "usdcToNo",
    amountIn,
    minOutput,
  );
  return sendAndConfirm(trader, [...ensureTraderAccountsIxs(ref, trader, trader), swap], send);
}

export async function claimWinnings(
  fixture: Fixture,
  trader: PublicKey,
  send: SendTransaction,
): Promise<string> {
  const ref = marketRef(fixture);
  const claim = await claimWinningsIx(programs, ref, trader);
  return sendAndConfirm(trader, [...ensureTraderAccountsIxs(ref, trader, trader), claim], send);
}

/** Anyone may settle a market whose outcome can no longer change. */
export async function settleMarket(
  fixture: Fixture,
  caller: PublicKey,
  send: SendTransaction,
): Promise<string> {
  const settle = await finalizeIx(
    programs,
    { ...marketRef(fixture), reporterSet: fixture.resolution.reporterSet },
    caller,
  );
  return sendAndConfirm(caller, [settle], send);
}

/** After the grace period with no quorum, anyone may hand a market to its council. */
export async function sendToCouncil(
  fixture: Fixture,
  caller: PublicKey,
  send: SendTransaction,
): Promise<string> {
  const escalate = await escalateIx(programs, {
    market: fixture.resolution.market,
    reporterSet: fixture.resolution.reporterSet,
  });
  return sendAndConfirm(caller, [escalate], send);
}
