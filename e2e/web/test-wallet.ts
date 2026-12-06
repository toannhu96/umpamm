/// <reference lib="dom" />
/**
 * A Wallet Standard wallet for driving the live page in a test browser. The
 * page discovers it like any installed wallet. Its secret key never enters the
 * page: the browser hands each transaction to the test process, which checks
 * it and signs it.
 */
import type { Page } from "@playwright/test";
import { Keypair, PublicKey, Transaction } from "@solana/web3.js";

import { PM_AMM_ID, RESOLVER_ID } from "../../client/src/pdas";

export const TEST_WALLET_NAME = "E2E Test Wallet";

const ALLOWED_PROGRAMS = new Set(
  [
    "ComputeBudget111111111111111111111111111111",
    "11111111111111111111111111111111",
    "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
    "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL",
    PM_AMM_ID.toBase58(),
    RESOLVER_ID.toBase58(),
  ],
);

/** Signs only transactions paid by this wallet that call known programs. */
function signChecked(keypair: Keypair, bytes: number[]): number[] {
  const transaction = Transaction.from(Uint8Array.from(bytes));
  if (!transaction.feePayer?.equals(keypair.publicKey)) {
    throw new Error("Test wallet refuses a transaction it does not pay for");
  }
  for (const instruction of transaction.instructions) {
    if (!ALLOWED_PROGRAMS.has(instruction.programId.toBase58())) {
      throw new Error(`Test wallet refuses unknown program ${instruction.programId.toBase58()}`);
    }
  }
  transaction.partialSign(keypair);
  return Array.from(transaction.serialize({ requireAllSignatures: false, verifySignatures: false }));
}

interface InjectedAccount {
  address: string;
  publicKey: number[];
  walletName: string;
}

/** Runs in the page before any app code. */
function registerWallet({ address, publicKey, walletName }: InjectedAccount): void {
  type Listener = (properties: { accounts?: unknown[] }) => void;
  const sign = (window as unknown as { __umpammE2eSign: (bytes: number[]) => Promise<number[]> })
    .__umpammE2eSign;
  const listeners = new Set<Listener>();
  const chains = ["solana:devnet"] as const;
  const account = {
    address,
    publicKey: Uint8Array.from(publicKey),
    chains,
    features: ["solana:signTransaction"],
    label: walletName,
  };
  const icon =
    "data:image/svg+xml;base64," +
    btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#1b2236"/><text x="16" y="21" font-size="14" text-anchor="middle" fill="#e8c35a" font-family="sans-serif">E2E</text></svg>');
  const wallet = {
    version: "1.0.0",
    name: walletName,
    icon,
    chains,
    accounts: [] as (typeof account)[],
    features: {
      "standard:connect": {
        version: "1.0.0",
        connect: async () => {
          wallet.accounts = [account];
          listeners.forEach((listener) => listener({ accounts: wallet.accounts }));
          return { accounts: wallet.accounts };
        },
      },
      "standard:disconnect": {
        version: "1.0.0",
        disconnect: async () => {
          wallet.accounts = [];
          listeners.forEach((listener) => listener({ accounts: wallet.accounts }));
        },
      },
      "standard:events": {
        version: "1.0.0",
        on: (event: string, listener: Listener) => {
          if (event !== "change") return () => undefined;
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      },
      "solana:signTransaction": {
        version: "1.0.0",
        supportedTransactionVersions: ["legacy"],
        signTransaction: async (...inputs: { transaction: Uint8Array }[]) =>
          Promise.all(
            inputs.map(async ({ transaction }) => ({
              signedTransaction: Uint8Array.from(await sign(Array.from(transaction))),
            })),
          ),
      },
    },
  };
  const callback = ({ register }: { register: (w: unknown) => void }) => register(wallet);
  window.addEventListener("wallet-standard:app-ready", (event) =>
    callback((event as CustomEvent).detail),
  );
  window.dispatchEvent(new CustomEvent("wallet-standard:register-wallet", { detail: callback }));
}

export async function installTestWallet(page: Page, keypair: Keypair): Promise<void> {
  await page.exposeFunction("__umpammE2eSign", (bytes: number[]) => signChecked(keypair, bytes));
  await page.addInitScript(registerWallet, {
    address: keypair.publicKey.toBase58(),
    publicKey: Array.from(keypair.publicKey.toBytes()),
    walletName: TEST_WALLET_NAME,
  });
}

export const isAllowedProgram = (program: PublicKey): boolean =>
  ALLOWED_PROGRAMS.has(program.toBase58());
