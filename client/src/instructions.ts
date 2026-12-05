import { BN } from "@anchor-lang/core";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
} from "@solana/spl-token";
import {
  ComputeBudgetProgram,
  Connection,
  PublicKey,
  SYSVAR_RENT_PUBKEY,
  SystemProgram,
  Transaction,
  type Signer,
  type TransactionInstruction,
} from "@solana/web3.js";

import {
  METAPLEX_ID,
  PM_AMM_ID,
  PROTOCOL_DAO,
  deriveAuthority,
  deriveLpPosition,
  deriveMarket,
  deriveMetadata,
  deriveNoMint,
  deriveReporterSet,
  deriveResolution,
  deriveVault,
  deriveYesMint,
  tokenAccount,
  type Id,
} from "./pdas";
import type { Programs } from "./programs";

export const OUTCOME_YES = 1;
export const OUTCOME_NO = 2;
export type Outcome = typeof OUTCOME_YES | typeof OUTCOME_NO;

/** pm-AMM's math is heavy; every transaction that touches it uses this limit. */
export const HEAVY_COMPUTE_UNITS = 1_400_000;

const bn = (value: Id) => new BN(value.toString());

export interface ReporterSetParams {
  setId: Id;
  reporters: PublicKey[];
  quorum: number;
  council: PublicKey[];
  councilThreshold: number;
  disputeWindow: number;
  reportGrace: number;
  councilTimeout: number;
  bondLamports: Id;
}

export function createReporterSetIx(
  { resolver }: Programs,
  creator: PublicKey,
  params: ReporterSetParams,
): Promise<TransactionInstruction> {
  return resolver.methods
    .createReporterSet({
      setId: bn(params.setId),
      reporters: params.reporters,
      quorum: params.quorum,
      council: params.council,
      councilThreshold: params.councilThreshold,
      disputeWindow: bn(params.disputeWindow),
      reportGrace: bn(params.reportGrace),
      councilTimeout: bn(params.councilTimeout),
      bondLamports: bn(params.bondLamports),
    })
    .accountsPartial({
      creator,
      reporterSet: deriveReporterSet(creator, params.setId),
      systemProgram: SystemProgram.programId,
    })
    .instruction();
}

export interface CreateMarketParams {
  creator: PublicKey;
  reporterSet: PublicKey;
  collateralMint: PublicKey;
  marketId: Id;
  endTs: number;
  name: string;
  initialPriceBps: number;
  rule: string;
}

export function createMarketIx(
  { resolver }: Programs,
  params: CreateMarketParams,
): Promise<TransactionInstruction> {
  const market = deriveMarket(params.marketId);
  const authority = deriveAuthority(params.marketId);
  const yesMint = deriveYesMint(market);
  const noMint = deriveNoMint(market);
  return resolver.methods
    .createMarket(
      bn(params.marketId),
      bn(params.endTs),
      params.name,
      params.initialPriceBps,
      params.rule,
    )
    .accountsPartial({
      creator: params.creator,
      reporterSet: params.reporterSet,
      resolution: deriveResolution(market),
      authority,
      market,
      collateralMint: params.collateralMint,
      yesMint,
      noMint,
      vault: deriveVault(market),
      yesMetadata: deriveMetadata(yesMint),
      noMetadata: deriveMetadata(noMint),
      feeAccount: tokenAccount(params.collateralMint, authority),
      pmAmmProgram: PM_AMM_ID,
      tokenMetadataProgram: METAPLEX_ID,
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
      rent: SYSVAR_RENT_PUBKEY,
    })
    .instruction();
}

interface ResolutionRef {
  market: PublicKey;
  reporterSet: PublicKey;
}

const resolutionAccounts = ({ market, reporterSet }: ResolutionRef) => ({
  resolution: deriveResolution(market),
  reporterSet,
});

export function reportIx(
  { resolver }: Programs,
  ref: ResolutionRef,
  reporter: PublicKey,
  outcome: Outcome,
): Promise<TransactionInstruction> {
  return resolver.methods
    .report(outcome)
    .accountsPartial({
      reporter,
      ...resolutionAccounts(ref),
      systemProgram: SystemProgram.programId,
    })
    .instruction();
}

export function disputeIx(
  { resolver }: Programs,
  ref: ResolutionRef,
  disputer: PublicKey,
): Promise<TransactionInstruction> {
  return resolver.methods
    .dispute()
    .accountsPartial({
      disputer,
      ...resolutionAccounts(ref),
      systemProgram: SystemProgram.programId,
    })
    .instruction();
}

export function escalateIx(
  { resolver }: Programs,
  ref: ResolutionRef,
): Promise<TransactionInstruction> {
  return resolver.methods.escalate().accountsPartial(resolutionAccounts(ref)).instruction();
}

export function councilRuleIx(
  { resolver }: Programs,
  ref: ResolutionRef,
  member: PublicKey,
  outcome: Outcome,
): Promise<TransactionInstruction> {
  return resolver.methods
    .councilRule(outcome)
    .accountsPartial({ member, ...resolutionAccounts(ref) })
    .instruction();
}

export function finalizeIx(
  { resolver }: Programs,
  ref: ResolutionRef & { marketId: Id },
  caller: PublicKey,
): Promise<TransactionInstruction> {
  return resolver.methods
    .finalize()
    .accountsPartial({
      caller,
      ...resolutionAccounts(ref),
      authority: deriveAuthority(ref.marketId),
      market: ref.market,
      pmAmmProgram: PM_AMM_ID,
    })
    .instruction();
}

export function claimBondIx(
  { resolver }: Programs,
  ref: ResolutionRef,
  claimant: PublicKey,
): Promise<TransactionInstruction> {
  return resolver.methods
    .claimBond()
    .accountsPartial({ claimant, ...resolutionAccounts(ref) })
    .instruction();
}

export function withdrawFeesIx(
  { resolver }: Programs,
  params: {
    caller: PublicKey;
    market: PublicKey;
    marketId: Id;
    collateralMint: PublicKey;
    destination: PublicKey;
  },
): Promise<TransactionInstruction> {
  const authority = deriveAuthority(params.marketId);
  return resolver.methods
    .withdrawFees()
    .accountsPartial({
      caller: params.caller,
      resolution: deriveResolution(params.market),
      authority,
      feeAccount: tokenAccount(params.collateralMint, authority),
      creatorToken: params.destination,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();
}

// ---------------------------------------------------------------------------
// pm-AMM instructions. Trading goes straight to pm-AMM, not through the
// resolver.
// ---------------------------------------------------------------------------

interface MarketRef {
  market: PublicKey;
  marketId: Id;
  collateralMint: PublicKey;
}

export function depositLiquidityIx(
  { pmAmm }: Programs,
  ref: MarketRef,
  signer: PublicKey,
  amount: Id,
): Promise<TransactionInstruction> {
  return pmAmm.methods
    .depositLiquidity(bn(amount))
    .accountsPartial({
      signer,
      market: ref.market,
      collateralMint: ref.collateralMint,
      vault: deriveVault(ref.market),
      userCollateral: tokenAccount(ref.collateralMint, signer),
      lpPosition: deriveLpPosition(ref.market, signer),
      systemProgram: SystemProgram.programId,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();
}

export type SwapDirection =
  | "usdcToYes"
  | "usdcToNo"
  | "yesToUsdc"
  | "noToUsdc"
  | "yesToNo"
  | "noToYes";

/** Token accounts a trader needs before swapping or claiming. */
export function ensureTraderAccountsIxs(
  ref: MarketRef,
  payer: PublicKey,
  trader: PublicKey,
): TransactionInstruction[] {
  return [deriveYesMint(ref.market), deriveNoMint(ref.market), ref.collateralMint].map((mint) =>
    createAssociatedTokenAccountIdempotentInstruction(
      payer,
      tokenAccount(mint, trader),
      trader,
      mint,
    ),
  );
}

export function swapIx(
  { pmAmm }: Programs,
  ref: MarketRef,
  signer: PublicKey,
  direction: SwapDirection,
  amountIn: Id,
  minOutput: Id,
): Promise<TransactionInstruction> {
  const yesMint = deriveYesMint(ref.market);
  const noMint = deriveNoMint(ref.market);
  return pmAmm.methods
    .swap({ [direction]: {} }, bn(amountIn), bn(minOutput))
    .accountsPartial({
      signer,
      market: ref.market,
      collateralMint: ref.collateralMint,
      yesMint,
      noMint,
      vault: deriveVault(ref.market),
      userCollateral: tokenAccount(ref.collateralMint, signer),
      userYes: tokenAccount(yesMint, signer),
      userNo: tokenAccount(noMint, signer),
      daoUsdc: tokenAccount(ref.collateralMint, PROTOCOL_DAO),
      creatorUsdc: tokenAccount(ref.collateralMint, deriveAuthority(ref.marketId)),
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();
}

export function claimWinningsIx(
  { pmAmm }: Programs,
  ref: MarketRef,
  signer: PublicKey,
): Promise<TransactionInstruction> {
  const yesMint = deriveYesMint(ref.market);
  const noMint = deriveNoMint(ref.market);
  return pmAmm.methods
    .claimWinnings(bn(0)) // pm-AMM ignores the amount and settles the full balance
    .accountsPartial({
      signer,
      market: ref.market,
      collateralMint: ref.collateralMint,
      yesMint,
      noMint,
      vault: deriveVault(ref.market),
      userYes: tokenAccount(yesMint, signer),
      userNo: tokenAccount(noMint, signer),
      userCollateral: tokenAccount(ref.collateralMint, signer),
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();
}

/** Sign, send and confirm. The first signer pays the fee. */
export async function sendIxs(
  connection: Connection,
  instructions: TransactionInstruction[],
  signers: Signer[],
  computeUnits = HEAVY_COMPUTE_UNITS,
): Promise<string> {
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
  const transaction = new Transaction({
    feePayer: signers[0].publicKey,
    blockhash,
    lastValidBlockHeight,
  }).add(ComputeBudgetProgram.setComputeUnitLimit({ units: computeUnits }), ...instructions);
  transaction.sign(...signers);
  const signature = await connection.sendRawTransaction(transaction.serialize());
  const result = await connection.confirmTransaction(
    { signature, blockhash, lastValidBlockHeight },
    "confirmed",
  );
  if (result.value.err) {
    throw new Error(`Transaction ${signature} failed: ${JSON.stringify(result.value.err)}`);
  }
  return signature;
}
