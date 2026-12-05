import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Connection, Keypair } from "@solana/web3.js";

const MAINNET_GENESIS_HASH = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";
const OWNER_ONLY = 0o600;

/** Reads a keypair file. The secret never leaves this process and is never logged. */
export function loadKeypair(path: string): Keypair {
  if (!existsSync(path)) throw new Error(`Keypair file not found: ${path}`);
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(path, "utf8"))));
}

/** Loads the keypair at `path`, creating it (owner-readable only) on first use. */
export function loadOrCreateKeypair(path: string): Keypair {
  if (existsSync(path)) return loadKeypair(path);
  const keypair = Keypair.generate();
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(Array.from(keypair.secretKey)), { mode: OWNER_ONLY });
  chmodSync(path, OWNER_ONLY);
  return keypair;
}

/** This project is devnet-only. Refuse to run against mainnet, whatever the URL says. */
export async function assertNotMainnet(connection: Connection): Promise<void> {
  if ((await connection.getGenesisHash()) === MAINNET_GENESIS_HASH) {
    throw new Error("Refusing to run: the RPC endpoint is Solana mainnet.");
  }
}
