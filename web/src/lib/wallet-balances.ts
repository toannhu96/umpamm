import { AccountLayout } from "@solana/spl-token";
import { PublicKey } from "@solana/web3.js";

import { deriveNoMint, deriveYesMint, tokenAccount } from "../../../client/src/pdas";
import { COLLATERAL_MINT, connection } from "./chain";
import type { Fixture } from "./markets";

export interface Holdings {
  yes: number;
  no: number;
}

export interface WalletBalances {
  lamports: number;
  collateral: number;
  /** Outcome tokens per market address. */
  holdings: Record<string, Holdings>;
}

const MAX_ACCOUNTS_PER_REQUEST = 100;

function tokenAmount(data: Uint8Array | undefined): number {
  if (!data || data.length < AccountLayout.span) return 0;
  return Number(AccountLayout.decode(data).amount);
}

export async function loadWalletBalances(
  owner: PublicKey,
  fixtures: Fixture[],
): Promise<WalletBalances> {
  const shown = fixtures.slice(0, (MAX_ACCOUNTS_PER_REQUEST - 1) / 2);
  const outcomeAccounts = shown.flatMap((fixture) => [
    tokenAccount(deriveYesMint(fixture.resolution.market), owner),
    tokenAccount(deriveNoMint(fixture.resolution.market), owner),
  ]);
  const [lamports, accounts] = await Promise.all([
    connection.getBalance(owner),
    connection.getMultipleAccountsInfo([tokenAccount(COLLATERAL_MINT, owner), ...outcomeAccounts]),
  ]);
  const holdings = Object.fromEntries(
    shown.map((fixture, index) => [
      fixture.id,
      {
        yes: tokenAmount(accounts[1 + index * 2]?.data),
        no: tokenAmount(accounts[2 + index * 2]?.data),
      },
    ]),
  );
  return { lamports, collateral: tokenAmount(accounts[0]?.data), holdings };
}
