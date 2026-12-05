import { PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";

export const RESOLVER_ID = new PublicKey("E62ySUY4nMDN8mvaidbEPj4uoxiMMq4AA6hLfLaZn5qK");
export const PM_AMM_ID = new PublicKey("GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y");
export const METAPLEX_ID = new PublicKey("metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s");
/** Receives pm-AMM's half of every swap fee. Its token account must exist. */
export const PROTOCOL_DAO = new PublicKey("4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph");

export type Id = bigint | number;

function u64le(value: Id): Buffer {
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64LE(BigInt(value));
  return buffer;
}

function pda(seeds: Buffer[], programId: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(seeds, programId)[0];
}

// --- pm-AMM ---
export const deriveMarket = (marketId: Id) =>
  pda([Buffer.from("market"), u64le(marketId)], PM_AMM_ID);
export const deriveYesMint = (market: PublicKey) =>
  pda([Buffer.from("yes_mint"), market.toBuffer()], PM_AMM_ID);
export const deriveNoMint = (market: PublicKey) =>
  pda([Buffer.from("no_mint"), market.toBuffer()], PM_AMM_ID);
export const deriveVault = (market: PublicKey) =>
  pda([Buffer.from("vault"), market.toBuffer()], PM_AMM_ID);
export const deriveLpPosition = (market: PublicKey, owner: PublicKey) =>
  pda([Buffer.from("lp"), market.toBuffer(), owner.toBuffer()], PM_AMM_ID);
export const deriveMetadata = (mint: PublicKey) =>
  pda([Buffer.from("metadata"), METAPLEX_ID.toBuffer(), mint.toBuffer()], METAPLEX_ID);

// --- resolver ---
/** The pm-AMM `market.authority` for a market created through the resolver. */
export const deriveAuthority = (marketId: Id) =>
  pda([Buffer.from("authority"), u64le(marketId)], RESOLVER_ID);
export const deriveResolution = (market: PublicKey) =>
  pda([Buffer.from("resolution"), market.toBuffer()], RESOLVER_ID);
export const deriveReporterSet = (creator: PublicKey, setId: Id) =>
  pda([Buffer.from("set"), creator.toBuffer(), u64le(setId)], RESOLVER_ID);

/** Token account for a wallet or a PDA (off-curve owners allowed). */
export const tokenAccount = (mint: PublicKey, owner: PublicKey) =>
  getAssociatedTokenAddressSync(mint, owner, true);
