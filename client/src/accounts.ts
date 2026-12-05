import type { BN } from "@anchor-lang/core";
import { PublicKey } from "@solana/web3.js";

import { deriveResolution } from "./pdas";
import type { Programs } from "./programs";

export type ResolutionState = "open" | "proposed" | "disputed" | "ruled" | "finalized";

export interface ReporterSetView {
  address: PublicKey;
  reporters: PublicKey[];
  quorum: number;
  council: PublicKey[];
  councilThreshold: number;
  disputeWindow: number;
  reportGrace: number;
  councilTimeout: number;
  bondLamports: bigint;
}

export interface ResolutionView {
  address: PublicKey;
  market: PublicKey;
  marketId: bigint;
  reporterSet: PublicKey;
  creator: PublicKey;
  collateralMint: PublicKey;
  endTs: number;
  rule: string;
  state: ResolutionState;
  /** 0 none, 1 yes, 2 no. */
  proposedOutcome: number;
  proposedAt: number;
  disputedAt: number;
  finalOutcome: number;
  reports: number[];
  councilVotes: number[];
  disputer: PublicKey | null;
  payoutPerWinner: bigint;
}

export interface PmMarketView {
  authority: PublicKey;
  endTs: number;
  resolved: boolean;
  /** 0 unresolved, 1 yes, 2 no. */
  winningSide: number;
}

interface RawAccounts {
  [name: string]: {
    fetch(address: PublicKey): Promise<Record<string, unknown>>;
    all(filters?: unknown[]): Promise<{ publicKey: PublicKey; account: Record<string, unknown> }[]>;
  };
}

const accountsOf = (program: Programs["resolver"]) => program.account as unknown as RawAccounts;
const num = (value: unknown) => (value as BN).toNumber();
const big = (value: unknown) => BigInt((value as BN).toString());

function toReporterSet(address: PublicKey, raw: Record<string, unknown>): ReporterSetView {
  return {
    address,
    reporters: raw.reporters as PublicKey[],
    quorum: raw.quorum as number,
    council: raw.council as PublicKey[],
    councilThreshold: raw.councilThreshold as number,
    disputeWindow: num(raw.disputeWindow),
    reportGrace: num(raw.reportGrace),
    councilTimeout: num(raw.councilTimeout),
    bondLamports: big(raw.bondLamports),
  };
}

function toResolution(address: PublicKey, raw: Record<string, unknown>): ResolutionView {
  const disputer = raw.disputer as PublicKey;
  return {
    address,
    market: raw.market as PublicKey,
    marketId: big(raw.marketId),
    reporterSet: raw.reporterSet as PublicKey,
    creator: raw.creator as PublicKey,
    collateralMint: raw.collateralMint as PublicKey,
    endTs: num(raw.endTs),
    rule: raw.rule as string,
    state: Object.keys(raw.state as object)[0] as ResolutionState,
    proposedOutcome: raw.proposedOutcome as number,
    proposedAt: num(raw.proposedAt),
    disputedAt: num(raw.disputedAt),
    finalOutcome: raw.finalOutcome as number,
    reports: Array.from(raw.reports as number[]),
    councilVotes: Array.from(raw.councilVotes as number[]),
    disputer: disputer.equals(PublicKey.default) ? null : disputer,
    payoutPerWinner: big(raw.payoutPerWinner),
  };
}

export async function fetchReporterSet(
  { resolver }: Programs,
  address: PublicKey,
): Promise<ReporterSetView> {
  return toReporterSet(address, await accountsOf(resolver).reporterSet.fetch(address));
}

export async function fetchResolution(
  { resolver }: Programs,
  market: PublicKey,
): Promise<ResolutionView> {
  const address = deriveResolution(market);
  return toResolution(address, await accountsOf(resolver).resolution.fetch(address));
}

/** Byte offset of `reporter_set` in a Resolution account: discriminator, market, market_id. */
const REPORTER_SET_OFFSET = 8 + 32 + 8;

export async function fetchResolutionsForSet(
  { resolver }: Programs,
  reporterSet: PublicKey,
): Promise<ResolutionView[]> {
  const found = await accountsOf(resolver).resolution.all([
    { memcmp: { offset: REPORTER_SET_OFFSET, bytes: reporterSet.toBase58() } },
  ]);
  return found.map(({ publicKey, account }) => toResolution(publicKey, account));
}

export async function fetchPmMarket({ pmAmm }: Programs, market: PublicKey): Promise<PmMarketView> {
  const raw = await accountsOf(pmAmm).market.fetch(market);
  return {
    authority: raw.authority as PublicKey,
    endTs: num(raw.endTs),
    resolved: raw.resolved as boolean,
    winningSide: raw.winningSide as number,
  };
}

/** The cluster's own clock, which is what the programs compare against. */
export async function chainTime({ connection }: Programs): Promise<number> {
  const slot = await connection.getSlot("confirmed");
  const time = await connection.getBlockTime(slot);
  if (time === null) throw new Error(`No block time for slot ${slot}`);
  return time;
}
