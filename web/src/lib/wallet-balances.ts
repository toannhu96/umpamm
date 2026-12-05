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

/** The RPC limit for one getMultipleAccounts call. */
const MAX_ACCOUNTS_PER_REQUEST = 100;

function tokenAmount(data: Uint8Array | undefined): number {
  if (!data || data.length < AccountLayout.span) return 0;
  return Number(AccountLayout.decode(data).amount);
}

function chunk<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );
}

export async function loadWalletBalances(
  owner: PublicKey,
  fixtures: Fixture[],
): Promise<WalletBalances> {
  // Index 0 is the collateral account, then a YES and a NO account per market.
  const addresses = [
    tokenAccount(COLLATERAL_MINT, owner),
    ...fixtures.flatMap((fixture) => [
      tokenAccount(deriveYesMint(fixture.resolution.market), owner),
      tokenAccount(deriveNoMint(fixture.resolution.market), owner),
    ]),
  ];
  const [lamports, ...pages] = await Promise.all([
    connection.getBalance(owner),
    ...chunk(addresses, MAX_ACCOUNTS_PER_REQUEST).map((page) =>
      connection.getMultipleAccountsInfo(page),
    ),
  ]);
  const amounts = pages.flat().map((account) => tokenAmount(account?.data));
  const holdings = Object.fromEntries(
    fixtures.map((fixture, index) => [
      fixture.id,
      { yes: amounts[1 + index * 2] ?? 0, no: amounts[2 + index * 2] ?? 0 },
    ]),
  );
  return { lamports, collateral: amounts[0] ?? 0, holdings };
}
