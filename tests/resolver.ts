/**
 * Local tests on surfpool. pm-AMM and Metaplex are fetched from devnet; the
 * collateral is our own mint.
 *
 * All markets are created up front with the same end time so the clock only
 * has to be pushed past the 330 s minimum once.
 */
import * as anchor from "@anchor-lang/core";
import { assert } from "chai";
import { Keypair, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { createMint, getOrCreateAssociatedTokenAccount, mintTo } from "@solana/spl-token";

import {
  OUTCOME_NO,
  OUTCOME_YES,
  PROTOCOL_DAO,
  claimBondIx,
  claimWinningsIx,
  councilRuleIx,
  createMarketIx,
  createReporterSetIx,
  depositLiquidityIx,
  deriveAuthority,
  deriveMarket,
  deriveReporterSet,
  deriveResolution,
  deriveYesMint,
  disputeIx,
  ensureTraderAccountsIxs,
  escalateIx,
  finalizeIx,
  loadPrograms,
  reportIx,
  swapIx,
  tokenAccount,
  withdrawFeesIx,
  type Programs,
  type ReporterSetParams,
} from "../client/src";
import { advanceChainTo, chainNow, expectError, fund, lamports, run, tokens } from "./helpers";

const BOND = 0.1 * LAMPORTS_PER_SOL;
const MARKET_SECONDS = 330;
const DISPUTE_WINDOW = 30;
const REPORT_GRACE = 60;
const COUNCIL_TIMEOUT = 60;
const USDC = 1_000_000n;

interface TestMarket {
  marketId: bigint;
  market: PublicKey;
  reporterSet: PublicKey;
  collateralMint: PublicKey;
}

describe("resolver", () => {
  const provider = anchor.AnchorProvider.env();
  const connection = provider.connection;
  const payer = (provider.wallet as anchor.Wallet).payer;
  const programs: Programs = loadPrograms(connection, payer);

  const creator = Keypair.generate();
  const lp = Keypair.generate();
  const trader = Keypair.generate();
  const disputer = Keypair.generate();
  const outsider = Keypair.generate();
  const reporters = [Keypair.generate(), Keypair.generate(), Keypair.generate()];
  const council = [Keypair.generate(), Keypair.generate(), Keypair.generate()];

  let collateralMint: PublicKey;
  let trioSet: PublicKey; // 2-of-3 reporters
  let pairSet: PublicKey; // 2-of-2 reporters
  let endTs: number;
  let nextMarketId = BigInt(Date.now()) * 1000n;

  const markets: Record<string, TestMarket> = {};

  const setParams = (setId: number, reporterKeys: PublicKey[], quorum: number): ReporterSetParams => ({
    setId,
    reporters: reporterKeys,
    quorum,
    council: council.map((member) => member.publicKey),
    councilThreshold: 2,
    disputeWindow: DISPUTE_WINDOW,
    reportGrace: REPORT_GRACE,
    councilTimeout: COUNCIL_TIMEOUT,
    bondLamports: BOND,
  });

  async function createMarket(label: string, reporterSet: PublicKey): Promise<TestMarket> {
    const marketId = nextMarketId++;
    const ix = await createMarketIx(programs, {
      creator: creator.publicKey,
      reporterSet,
      collateralMint,
      marketId,
      endTs,
      name: `Test ${label}`,
      initialPriceBps: 5000,
      rule: "nba:2026-12-04:PHI@ATL:ATL",
    });
    await run(connection, payer, [ix], [creator]);
    return { marketId, market: deriveMarket(marketId), reporterSet, collateralMint };
  }

  const report = (m: TestMarket, reporter: Keypair, outcome: 1 | 2) =>
    reportIx(programs, m, reporter.publicKey, outcome).then((ix) =>
      run(connection, payer, [ix], [reporter]),
    );
  const vote = (m: TestMarket, member: Keypair, outcome: 1 | 2) =>
    councilRuleIx(programs, m, member.publicKey, outcome).then((ix) =>
      run(connection, payer, [ix], [member]),
    );
  const finalize = (m: TestMarket) =>
    finalizeIx(programs, m, payer.publicKey).then((ix) => run(connection, payer, [ix]));
  const claimBond = (m: TestMarket, claimant: Keypair) =>
    claimBondIx(programs, m, claimant.publicKey).then((ix) =>
      run(connection, payer, [ix], [claimant]),
    );
  const dispute = (m: TestMarket, who: Keypair) =>
    disputeIx(programs, m, who.publicKey).then((ix) => run(connection, payer, [ix], [who]));

  const resolutionOf = (m: TestMarket) =>
    (programs.resolver.account as any).resolution.fetch(deriveResolution(m.market));
  const pmMarketOf = (m: TestMarket) => (programs.pmAmm.account as any).market.fetch(m.market);

  async function expectResolved(m: TestMarket, side: 1 | 2): Promise<void> {
    const pmMarket = await pmMarketOf(m);
    assert.isTrue(pmMarket.resolved);
    assert.equal(pmMarket.winningSide, side);
    assert.deepEqual(Object.keys((await resolutionOf(m)).state), ["finalized"]);
  }

  /** Asserts that an action changes an account's SOL balance by exactly `delta`. */
  async function expectLamportChange(
    key: PublicKey,
    delta: number,
    action: () => Promise<unknown>,
  ): Promise<void> {
    const before = await lamports(connection, key);
    await action();
    assert.equal((await lamports(connection, key)) - before, delta);
  }

  before(async () => {
    if ((await lamports(connection, payer.publicKey)) < 50 * LAMPORTS_PER_SOL) {
      const signature = await connection.requestAirdrop(payer.publicKey, 100 * LAMPORTS_PER_SOL);
      await connection.confirmTransaction(signature, "confirmed");
    }
    const actors = [creator, lp, trader, disputer, outsider, ...reporters, ...council];
    await fund(
      connection,
      payer,
      actors.map((actor) => actor.publicKey),
      2,
    );

    collateralMint = await createMint(connection, payer, payer.publicKey, null, 6);
    // pm-AMM requires the protocol DAO's fee account on every swap.
    await getOrCreateAssociatedTokenAccount(connection, payer, collateralMint, PROTOCOL_DAO, true);
    for (const owner of [creator, lp, trader]) {
      const account = await getOrCreateAssociatedTokenAccount(
        connection,
        payer,
        collateralMint,
        owner.publicKey,
      );
      await mintTo(connection, payer, collateralMint, account.address, payer, 1_000n * USDC);
    }

    const trio = setParams(1, reporters.map((r) => r.publicKey), 2);
    const pair = setParams(2, reporters.slice(0, 2).map((r) => r.publicKey), 2);
    trioSet = deriveReporterSet(creator.publicKey, trio.setId);
    pairSet = deriveReporterSet(creator.publicKey, pair.setId);
    await run(
      connection,
      payer,
      [
        await createReporterSetIx(programs, creator.publicKey, trio),
        await createReporterSetIx(programs, creator.publicKey, pair),
      ],
      [creator],
    );

    endTs = (await chainNow(connection)) + MARKET_SECONDS;
  });

  describe("create_reporter_set", () => {
    const attempt = async (params: ReporterSetParams) =>
      run(connection, payer, [await createReporterSetIx(programs, creator.publicKey, params)], [
        creator,
      ]);

    it("rejects a quorum of one", async () => {
      const params = { ...setParams(10, reporters.map((r) => r.publicKey), 1) };
      await expectError(attempt(params), "InvalidReporterSet");
    });

    it("rejects a quorum that is not a majority", async () => {
      const four = [...reporters.map((r) => r.publicKey), Keypair.generate().publicKey];
      await expectError(attempt(setParams(11, four, 2)), "InvalidReporterSet");
    });

    it("rejects a key that is both reporter and council member", async () => {
      const keys = [reporters[0].publicKey, council[0].publicKey];
      await expectError(attempt(setParams(12, keys, 2)), "InvalidReporterSet");
    });

    it("rejects a zero dispute window", async () => {
      const params = { ...setParams(13, reporters.map((r) => r.publicKey), 2), disputeWindow: 0 };
      await expectError(attempt(params), "InvalidWindow");
    });

    it("rejects a window long enough to park a market for years", async () => {
      const params = {
        ...setParams(14, reporters.map((r) => r.publicKey), 2),
        councilTimeout: 366 * 24 * 60 * 60,
      };
      await expectError(attempt(params), "InvalidWindow");
    });

    it("rejects a bond too small to deter anyone", async () => {
      const params = { ...setParams(15, reporters.map((r) => r.publicKey), 2), bondLamports: 1 };
      await expectError(attempt(params), "InvalidBond");
    });
  });

  describe("create_market", () => {
    it("creates a pm-AMM market by CPI with the resolver PDA as authority", async () => {
      const creatorBefore = await lamports(connection, creator.publicKey);
      markets.happy = await createMarket("happy", trioSet);
      const m = markets.happy;
      const authority = deriveAuthority(m.marketId);

      const pmMarket = await pmMarketOf(m);
      assert.isTrue(pmMarket.authority.equals(authority));
      assert.isFalse(pmMarket.resolved);
      assert.equal(pmMarket.endTs.toNumber(), endTs);

      // The authority PDA is emptied again and its fee account exists.
      assert.equal(await lamports(connection, authority), 0);
      assert.equal(await tokens(connection, tokenAccount(collateralMint, authority)), 0n);

      const resolution = await resolutionOf(m);
      assert.equal(resolution.rule, "nba:2026-12-04:PHI@ATL:ATL");
      assert.isTrue(resolution.creator.equals(creator.publicKey));
      assert.isTrue(resolution.reporterSet.equals(trioSet));

      const cost = creatorBefore - (await lamports(connection, creator.publicKey));
      console.log(`      create_market cost the creator ${cost / LAMPORTS_PER_SOL} SOL`);
      assert.isBelow(cost, 0.08 * LAMPORTS_PER_SOL);
    });

    it("creates the remaining markets", async () => {
      markets.overturned = await createMarket("overturned", trioSet);
      markets.silentCouncil = await createMarket("silent council", trioSet);
      markets.split = await createMarket("split", pairSet);
      markets.noReports = await createMarket("no reports", trioSet);
      markets.loneReport = await createMarket("lone report", trioSet);
      markets.councilAfterGrace = await createMarket("council after grace", trioSet);
    });

    it("rejects an empty rule", async () => {
      const ix = await createMarketIx(programs, {
        creator: creator.publicKey,
        reporterSet: trioSet,
        collateralMint,
        marketId: nextMarketId++,
        endTs,
        name: "No rule",
        initialPriceBps: 5000,
        rule: "",
      });
      await expectError(run(connection, payer, [ix], [creator]), "InvalidRule");
    });
  });

  describe("trading goes straight to pm-AMM", () => {
    it("lets anyone add liquidity and trade", async () => {
      const m = markets.happy;
      await run(connection, payer, [await depositLiquidityIx(programs, m, lp.publicKey, 500n * USDC)], [
        lp,
      ]);

      const swap = await swapIx(programs, m, trader.publicKey, "usdcToYes", 50n * USDC, 1);
      await run(
        connection,
        payer,
        [...ensureTraderAccountsIxs(m, payer.publicKey, trader.publicKey), swap],
        [trader],
      );

      const yes = await tokens(connection, tokenAccount(deriveYesMint(m.market), trader.publicKey));
      assert.isTrue(yes > 50n * USDC, "50 USDC at ~50% should buy more than 50 YES");
      // 2% fee on 50 USDC, half to the market's fee account.
      const feeAccount = tokenAccount(collateralMint, deriveAuthority(m.marketId));
      assert.equal(await tokens(connection, feeAccount), USDC / 2n);
    });
  });

  describe("before the market ends", () => {
    it("rejects reports", async () => {
      await expectError(report(markets.happy, reporters[0], OUTCOME_YES), "MarketNotEnded");
    });

    it("rejects escalation and finalize", async () => {
      await expectError(
        escalateIx(programs, markets.noReports).then((ix) => run(connection, payer, [ix])),
        "TooEarly",
      );
      await expectError(finalize(markets.happy), "WrongState");
    });
  });

  describe("happy path", () => {
    before(() => advanceChainTo(connection, payer, endTs + 1));

    it("rejects a report from a key outside the set", async () => {
      await expectError(report(markets.happy, outsider, OUTCOME_YES), "NotReporter");
    });

    it("rejects an invalid outcome", async () => {
      const ix = await reportIx(programs, markets.happy, reporters[0].publicKey, 3 as 1);
      await expectError(run(connection, payer, [ix], [reporters[0]]), "InvalidOutcome");
    });

    it("takes a bond per report and proposes at quorum", async () => {
      const m = markets.happy;
      await expectLamportChange(reporters[0].publicKey, -BOND, () =>
        report(m, reporters[0], OUTCOME_YES),
      );
      await expectError(report(m, reporters[0], OUTCOME_YES), "AlreadyActed");
      assert.deepEqual(Object.keys((await resolutionOf(m)).state), ["open"]);

      await report(m, reporters[1], OUTCOME_YES);
      const resolution = await resolutionOf(m);
      assert.deepEqual(Object.keys(resolution.state), ["proposed"]);
      assert.equal(resolution.proposedOutcome, OUTCOME_YES);
      await expectError(report(m, reporters[2], OUTCOME_NO), "WrongState");
    });

    it("cannot be finalized inside the dispute window", async () => {
      await expectError(finalize(markets.happy), "TooEarly");
    });

    it("finalizes after the window and resolves the pm-AMM market by CPI", async () => {
      const m = markets.happy;
      const proposedAt = (await resolutionOf(m)).proposedAt.toNumber();
      await advanceChainTo(connection, payer, proposedAt + DISPUTE_WINDOW);
      await expectError(dispute(m, disputer), "DisputeWindowClosed");
      await finalize(m);
      await expectResolved(m, OUTCOME_YES);
      await expectError(finalize(m), "WrongState");
    });

    it("pays the trader one unit of collateral per winning token", async () => {
      const m = markets.happy;
      const collateral = tokenAccount(collateralMint, trader.publicKey);
      const yes = await tokens(connection, tokenAccount(deriveYesMint(m.market), trader.publicKey));
      const before = await tokens(connection, collateral);
      await run(connection, payer, [await claimWinningsIx(programs, m, trader.publicKey)], [trader]);
      assert.equal((await tokens(connection, collateral)) - before, yes);
    });

    it("returns each correct reporter exactly its bond, once", async () => {
      const m = markets.happy;
      for (const reporter of reporters.slice(0, 2)) {
        await expectLamportChange(reporter.publicKey, BOND, () => claimBond(m, reporter));
      }
      await expectError(claimBond(m, reporters[0]), "NothingToClaim");
      await expectError(claimBond(m, reporters[2]), "NothingToClaim");
      await expectError(claimBond(m, outsider), "NothingToClaim");
    });

    it("pays creator fees only to the creator", async () => {
      const m = markets.happy;
      const withdraw = (destination: PublicKey) =>
        withdrawFeesIx(programs, {
          caller: payer.publicKey,
          market: m.market,
          marketId: m.marketId,
          collateralMint,
          destination,
        }).then((ix) => run(connection, payer, [ix]));

      await expectError(
        withdraw(tokenAccount(collateralMint, trader.publicKey)),
        "InvalidFeeDestination",
      );
      const creatorTokens = tokenAccount(collateralMint, creator.publicKey);
      const before = await tokens(connection, creatorTokens);
      await withdraw(creatorTokens);
      assert.equal((await tokens(connection, creatorTokens)) - before, USDC / 2n);
      await expectError(withdraw(creatorTokens), "NothingToClaim");
    });
  });

  describe("dispute path: council overturns a wrong proposal", () => {
    it("lets anyone dispute, and only council members rule", async () => {
      const m = markets.overturned;
      await report(m, reporters[0], OUTCOME_NO);
      await report(m, reporters[1], OUTCOME_NO);
      await expectError(vote(m, council[0], OUTCOME_YES), "WrongState");

      await expectError(dispute(m, council[2]), "CouncilCannotDispute");
      await expectLamportChange(disputer.publicKey, -BOND, () => dispute(m, disputer));
      await expectError(dispute(m, outsider), "WrongState");
      await expectError(finalize(m), "TooEarly");
      await expectError(vote(m, outsider, OUTCOME_YES), "NotCouncil");

      await vote(m, council[0], OUTCOME_YES);
      await expectError(vote(m, council[0], OUTCOME_YES), "AlreadyActed");
      assert.deepEqual(Object.keys((await resolutionOf(m)).state), ["disputed"]);
      await vote(m, council[1], OUTCOME_YES);
      assert.deepEqual(Object.keys((await resolutionOf(m)).state), ["ruled"]);
    });

    it("finalizes with the council's outcome and slashes the wrong reporters", async () => {
      const m = markets.overturned;
      await finalize(m);
      await expectResolved(m, OUTCOME_YES);

      // Disputer: own bond back plus both wrong reporters' bonds.
      await expectLamportChange(disputer.publicKey, 3 * BOND, () => claimBond(m, disputer));
      await expectError(claimBond(m, disputer), "NothingToClaim");
      await expectError(claimBond(m, reporters[0]), "NothingToClaim");
      await expectError(claimBond(m, reporters[1]), "NothingToClaim");
    });
  });

  describe("split reporters", () => {
    it("goes to the council when quorum becomes impossible", async () => {
      const m = markets.split;
      await report(m, reporters[0], OUTCOME_YES);
      await report(m, reporters[1], OUTCOME_NO);
      assert.deepEqual(Object.keys((await resolutionOf(m)).state), ["disputed"]);

      await vote(m, council[0], OUTCOME_NO);
      await vote(m, council[2], OUTCOME_YES);
      await vote(m, council[1], OUTCOME_NO);
      await finalize(m);
      await expectResolved(m, OUTCOME_NO);

      // The correct reporter takes the wrong reporter's bond.
      await expectLamportChange(reporters[1].publicKey, 2 * BOND, () => claimBond(m, reporters[1]));
      await expectError(claimBond(m, reporters[0]), "NothingToClaim");
    });
  });

  describe("silent council", () => {
    it("lets the quorum proposal stand after the council timeout and refunds the disputer", async () => {
      const m = markets.silentCouncil;
      await report(m, reporters[0], OUTCOME_YES);
      await report(m, reporters[2], OUTCOME_YES);
      await dispute(m, disputer);
      await expectError(finalize(m), "TooEarly");

      const disputedAt = (await resolutionOf(m)).disputedAt.toNumber();
      await advanceChainTo(connection, payer, disputedAt + COUNCIL_TIMEOUT);
      await expectError(vote(m, council[0], OUTCOME_NO), "CouncilTimedOut");
      await finalize(m);
      await expectResolved(m, OUTCOME_YES);

      await expectLamportChange(disputer.publicKey, BOND, () => claimBond(m, disputer));
      await expectLamportChange(reporters[0].publicKey, BOND, () => claimBond(m, reporters[0]));
      await expectLamportChange(reporters[2].publicKey, BOND, () => claimBond(m, reporters[2]));
    });
  });

  describe("no quorum by the end of the grace period", () => {
    const escalate = async (m: TestMarket) =>
      run(connection, payer, [await escalateIx(programs, m)]);

    before(() => advanceChainTo(connection, payer, endTs + REPORT_GRACE));

    it("lets the council settle an escalated market; a lone wrong reporter loses its bond", async () => {
      const m = markets.councilAfterGrace;
      await report(m, reporters[0], OUTCOME_YES);
      await escalate(m);
      await expectError(escalate(m), "WrongState");
      await vote(m, council[0], OUTCOME_NO);
      await vote(m, council[1], OUTCOME_NO);
      await finalize(m);
      await expectResolved(m, OUTCOME_NO);
      await expectError(claimBond(m, reporters[0]), "NothingToClaim");
    });

    it("still settles when the council never rules", async () => {
      const silent = markets.noReports;
      const lone = markets.loneReport;
      await report(lone, reporters[1], OUTCOME_YES);
      await escalate(silent);
      await escalate(lone);
      await expectError(finalize(silent), "TooEarly");

      const disputedAt = (await resolutionOf(lone)).disputedAt.toNumber();
      await advanceChainTo(connection, payer, disputedAt + COUNCIL_TIMEOUT);

      // No reports at all: NO, because YES was never shown.
      await finalize(silent);
      await expectResolved(silent, OUTCOME_NO);

      // More YES reports than NO: YES, and the reporter gets its bond back.
      await finalize(lone);
      await expectResolved(lone, OUTCOME_YES);
      await expectLamportChange(reporters[1].publicKey, BOND, () => claimBond(lone, reporters[1]));
    });
  });
});
