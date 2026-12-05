import { assert } from "chai";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  type TransactionInstruction,
} from "@solana/web3.js";
import { getAccount } from "@solana/spl-token";

import { sendIxs } from "../client/src";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function chainNow(connection: Connection): Promise<number> {
  const slot = await connection.getSlot("confirmed");
  const time = await connection.getBlockTime(slot);
  if (time === null) throw new Error(`No block time for slot ${slot}`);
  return time;
}

/**
 * surfpool only moves its clock when transactions land, so time is advanced by
 * sending throwaway transfers (same approach as pm-AMM's own tests).
 */
export async function advanceChainTo(
  connection: Connection,
  payer: Keypair,
  target: number,
): Promise<void> {
  const BATCH = 25;
  for (let now = await chainNow(connection); now < target; now = await chainNow(connection)) {
    const { blockhash } = await connection.getLatestBlockhash();
    await Promise.all(
      Array.from({ length: BATCH }, () => {
        const tx = new Transaction().add(
          SystemProgram.transfer({
            fromPubkey: payer.publicKey,
            toPubkey: Keypair.generate().publicKey,
            lamports: 1,
          }),
        );
        tx.recentBlockhash = blockhash;
        tx.feePayer = payer.publicKey;
        tx.sign(payer);
        return connection.sendRawTransaction(tx.serialize(), { skipPreflight: true });
      }),
    );
    await sleep(300);
  }
}

export async function fund(
  connection: Connection,
  payer: Keypair,
  recipients: PublicKey[],
  sol: number,
): Promise<void> {
  const transfers = recipients.map((toPubkey) =>
    SystemProgram.transfer({
      fromPubkey: payer.publicKey,
      toPubkey,
      lamports: sol * LAMPORTS_PER_SOL,
    }),
  );
  await sendIxs(connection, transfers, [payer]);
}

/** Runs instructions with `payer` covering the fee so actor balances move only by what the program does. */
export function run(
  connection: Connection,
  payer: Keypair,
  instructions: TransactionInstruction[],
  actors: Keypair[] = [],
): Promise<string> {
  return sendIxs(connection, instructions, [payer, ...actors]);
}

export async function expectError(promise: Promise<unknown>, code: string): Promise<void> {
  try {
    await promise;
  } catch (error: unknown) {
    const logs = (error as { logs?: string[] }).logs ?? [];
    assert.include(`${String(error)}\n${logs.join("\n")}`, code);
    return;
  }
  assert.fail(`Expected failure with ${code}, but the transaction succeeded`);
}

export const lamports = (connection: Connection, key: PublicKey) =>
  connection.getBalance(key, "confirmed");

export async function tokens(connection: Connection, account: PublicKey): Promise<bigint> {
  return (await getAccount(connection, account, "confirmed")).amount;
}
