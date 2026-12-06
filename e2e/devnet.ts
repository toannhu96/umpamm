/**
 * End-to-end run on Solana devnet. Two markets on the same finished NHL game
 * (San Jose 3, NY Islanders 2, played 2026-12-04):
 *
 *   A. Happy path: the three reporter bots read their feeds, two agree, the
 *      dispute window passes, the market is finalized, the trader is paid and
 *      bonds come back.
 *   B. Dispute path: two reporters post the wrong result, someone disputes,
 *      the council rules, the market is finalized with the right result and
 *      the wrong reporters lose their bonds to the disputer.
 *
 * Every step prints its transaction signature. Any failed assertion stops the
 * run with a non-zero exit code. Keys live in the gitignored `keys/` folder.
 *
 * Run: pnpm e2e:devnet
 */
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  type TransactionInstruction,
} from "@solana/web3.js";
import { createAssociatedTokenAccountIdempotentInstruction, getAccount } from "@solana/spl-token";

import {
  OUTCOME_NO,
  OUTCOME_YES,
  assertNotMainnet,
  chainTime,
  claimBondIx,
  claimWinningsIx,
  councilRuleIx,
  createMarketIx,
  createReporterSetIx,
  depositLiquidityIx,
  deriveAuthority,
  deriveMarket,
  deriveNoMint,
  deriveReporterSet,
  deriveResolution,
  deriveYesMint,
  disputeIx,
  ensureTraderAccountsIxs,
  fetchPmMarket,
  fetchReporterSet,
  fetchResolution,
  finalizeIx,
  loadKeypair,
  loadOrCreateKeypair,
  loadPrograms,
  reportIx,
  sendIxs,
  swapIx,
  tokenAccount,
  withdrawFeesIx,
  type Outcome,
  type Programs,
  type ReporterSetParams,
} from "../client/src";
import { outcomeFor } from "../bots/src/decide";
import { parseRule } from "../bots/src/rule";
import { FEEDS, runOnce, type ReporterContext } from "../bots/src/reporter";

const RPC_URL = process.env.RPC_URL ?? "https://api.devnet.solana.com";
const KEYS_DIR = join(__dirname, "..", "keys");
/** pm-AMM's devnet collateral (mock USDC, 6 decimals). */
const MUSDC = new PublicKey("3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ");
const FAUCET_URL = "https://pm-amm-devnet.vercel.app/api/faucet";
const USDC = 1_000_000n;

/** pm-AMM rejects markets shorter than 300 s; 330 s leaves a margin. */
const MARKET_SECONDS = 330;
const DISPUTE_WINDOW = 60;
const REPORT_GRACE = 120;
const COUNCIL_TIMEOUT = 120;
/** Stake per report or challenge: large enough that lying is expensive. */
const BOND = 1 * LAMPORTS_PER_SOL;
const BOND_SOL = BOND / LAMPORTS_PER_SOL;
const FEES_SOL = 0.03;

const RULE_YES = "nhl:2026-12-04:SJ@NYI:SJ"; // San Jose won, so YES
const RULE_NO = "nhl:2026-12-04:SJ@NYI:NYI"; // the Islanders lost, so NO

const out = (line: string) => process.stdout.write(`${line}\n`);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const key = (name: string) => loadOrCreateKeypair(join(KEYS_DIR, `${name}.json`));

let checks = 0;
function expectEqual<T extends bigint | number | string | boolean>(
  label: string,
  actual: T,
  expected: T,
): void {
  if (actual !== expected) {
    throw new Error(`ASSERTION FAILED: ${label}: expected ${expected}, got ${actual}`);
  }
  checks += 1;
  out(`    ok  ${label} = ${actual}`);
}

interface Market {
  label: string;
  marketId: bigint;
  market: PublicKey;
  reporterSet: PublicKey;
  collateralMint: PublicKey;
}

async function main(): Promise<void> {
  const connection = new Connection(RPC_URL, "confirmed");
  await assertNotMainnet(connection);

  const payer = loadKeypair(join(KEYS_DIR, "deployer.json")); // pays fees, creates markets
  const lp = key("lp");
  const trader = key("trader");
  const disputer = key("disputer");
  const reporters = { espn: key("reporter-espn"), thesportsdb: key("reporter-thesportsdb"), nhl: key("reporter-nhl") };
  const council = [key("council-1"), key("council-2"), key("council-3")];
  const programs: Programs = loadPrograms(connection, payer);

  const sol = (who: PublicKey) => connection.getBalance(who, "confirmed");
  const tok = async (account: PublicKey) => (await getAccount(connection, account, "confirmed")).amount;
  const musdc = (owner: PublicKey) => tok(tokenAccount(MUSDC, owner));

  /** Sends instructions with `payer` covering fees, so actors' SOL moves only by what programs do. */
  async function step(
    label: string,
    instructions: TransactionInstruction[],
    actors: Keypair[] = [],
  ): Promise<string> {
    const signature = await sendIxs(connection, instructions, [payer, ...actors]);
    out(`  tx  ${label}\n      ${signature}`);
    return signature;
  }

  async function expectFailure(label: string, action: Promise<unknown>, code: string): Promise<void> {
    try {
      await action;
    } catch (error: unknown) {
      const logs = (error as { logs?: string[] }).logs ?? [];
      if (!`${String(error)}\n${logs.join("\n")}`.includes(code)) throw error;
      checks += 1;
      out(`    ok  ${label} is rejected with ${code}`);
      return;
    }
    throw new Error(`ASSERTION FAILED: ${label} should have been rejected with ${code}`);
  }

  // ---------------------------------------------------------------- setup
  out(`\n== Setup (devnet, resolver ${programs.resolver.programId.toBase58()})`);
  out(`  payer ${payer.publicKey.toBase58()} has ${(await sol(payer.publicKey)) / LAMPORTS_PER_SOL} SOL`);

  const solTargets: [Keypair, number][] = [
    [lp, 0.02],
    [trader, 0.02],
    // The disputer stakes once; two reporters stake in B now and in A later
    // (refilled from the disputer's winnings in between); the third only finalizes.
    [disputer, BOND_SOL + FEES_SOL],
    ...Object.values(reporters).map((r, index): [Keypair, number] => [r, index < 2 ? BOND_SOL + FEES_SOL : FEES_SOL]),
    ...council.map((c): [Keypair, number] => [c, 0.005]),
  ];
  const topUps: TransactionInstruction[] = [];
  for (const [who, target] of solTargets) {
    const missing = target * LAMPORTS_PER_SOL - (await sol(who.publicKey));
    if (missing > 0) {
      topUps.push(
        SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: who.publicKey, lamports: Math.ceil(missing) }),
      );
    }
  }
  if (topUps.length > 0) await step(`fund ${topUps.length} test wallets with SOL`, topUps);

  for (const [who, needed] of [[lp, 300n * USDC], [trader, 30n * USDC]] as [Keypair, bigint][]) {
    const balance = await musdc(who.publicKey).catch(() => 0n);
    if (balance >= needed) continue;
    out(`  faucet: requesting mUSDC for ${who.publicKey.toBase58()}`);
    const response = await fetch(FAUCET_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ wallet: who.publicKey.toBase58() }),
    });
    if (!response.ok) {
      throw new Error(
        `mUSDC faucet answered ${response.status} for ${who.publicKey.toBase58()} ` +
          `(one claim per wallet per hour, five per IP per day): ${await response.text()}`,
      );
    }
    await sleep(5_000);
  }
  await step("create the creator's mUSDC account if missing", [
    createAssociatedTokenAccountIdempotentInstruction(
      payer.publicKey,
      tokenAccount(MUSDC, payer.publicKey),
      payer.publicKey,
      MUSDC,
    ),
  ]);

  const setParams: ReporterSetParams = {
    setId: 0,
    reporters: Object.values(reporters).map((r) => r.publicKey),
    quorum: 2,
    council: council.map((c) => c.publicKey),
    councilThreshold: 2,
    disputeWindow: DISPUTE_WINDOW,
    reportGrace: REPORT_GRACE,
    councilTimeout: COUNCIL_TIMEOUT,
    bondLamports: BOND,
  };
  // Reuse this run's reporter set if an earlier run created it. Sets are
  // immutable, so the id encodes nothing more than "first free slot".
  let reporterSet = deriveReporterSet(payer.publicKey, 1);
  for (let setId = 1; ; setId += 1) {
    reporterSet = deriveReporterSet(payer.publicKey, setId);
    const existing = await connection.getAccountInfo(reporterSet);
    if (!existing) {
      await step(`create reporter set #${setId} (2 of 3 reporters, 2 of 3 council)`, [
        await createReporterSetIx(programs, payer.publicKey, { ...setParams, setId }),
      ]);
      break;
    }
    const found = await fetchReporterSet(programs, reporterSet);
    const sameKeys =
      found.reporters.every((k, i) => k.equals(setParams.reporters[i])) &&
      found.council.every((k, i) => k.equals(setParams.council[i])) &&
      found.disputeWindow === DISPUTE_WINDOW &&
      found.bondLamports === BigInt(BOND);
    if (sameKeys) break;
  }
  out(`  reporter set ${reporterSet.toBase58()}`);

  // ------------------------------------------------------- create + trade
  const endTs = (await chainTime(programs)) + MARKET_SECONDS;
  const newMarket = async (label: string, rule: string): Promise<Market> => {
    const marketId = randomBytes(6).readUIntBE(0, 6); // random, so nobody can squat the id
    const market = deriveMarket(marketId);
    const before = await sol(payer.publicKey);
    await step(`[${label}] create_market by CPI, rule "${rule}"`, [
      await createMarketIx(programs, {
        creator: payer.publicKey,
        reporterSet,
        collateralMint: MUSDC,
        marketId,
        endTs,
        name: `SJ @ NYI ${label} ${marketId}`,
        initialPriceBps: 5000,
        rule,
      }),
    ]);
    const authority = deriveAuthority(marketId);
    const pm = await fetchPmMarket(programs, market);
    expectEqual(`[${label}] pm-AMM market.authority is the resolver PDA`, pm.authority.toBase58(), authority.toBase58());
    expectEqual(`[${label}] authority PDA holds no SOL after creation`, await sol(authority), 0);
    expectEqual(`[${label}] fee account starts empty`, await tok(tokenAccount(MUSDC, authority)), 0n);
    expectEqual(`[${label}] stored rule`, (await fetchResolution(programs, market)).rule, rule);
    out(`    market ${market.toBase58()} cost ${(before - (await sol(payer.publicKey))) / LAMPORTS_PER_SOL} SOL`);
    return { label, marketId: BigInt(marketId), market, reporterSet, collateralMint: MUSDC };
  };

  out("\n== Create markets, add liquidity, trade");
  const a = await newMarket("A", RULE_YES);
  const b = await newMarket("B", RULE_NO);

  const trade = async (m: Market, liquidity: bigint, direction: "usdcToYes" | "usdcToNo", spend: bigint) => {
    const lpBefore = await musdc(lp.publicKey);
    await step(`[${m.label}] LP deposits ${liquidity / USDC} mUSDC`, [await depositLiquidityIx(programs, m, lp.publicKey, liquidity)], [lp]);
    expectEqual(`[${m.label}] LP mUSDC change`, (await musdc(lp.publicKey)) - lpBefore, -liquidity);

    const traderBefore = await musdc(trader.publicKey);
    await step(
      `[${m.label}] trader swaps ${spend / USDC} mUSDC for ${direction === "usdcToYes" ? "YES" : "NO"}`,
      [...ensureTraderAccountsIxs(m, payer.publicKey, trader.publicKey), await swapIx(programs, m, trader.publicKey, direction, spend, 1)],
      [trader],
    );
    expectEqual(`[${m.label}] trader mUSDC change`, (await musdc(trader.publicKey)) - traderBefore, -spend);
    const mint = direction === "usdcToYes" ? deriveYesMint(m.market) : deriveNoMint(m.market);
    const bought = await tok(tokenAccount(mint, trader.publicKey));
    expectEqual(`[${m.label}] trader received outcome tokens`, bought > spend, true);
    // 2% fee, half to the market's fee account owned by the resolver PDA.
    expectEqual(`[${m.label}] creator fee accrued`, await tok(tokenAccount(MUSDC, deriveAuthority(m.marketId))), spend / 100n);
    return bought;
  };
  const yesBought = await trade(a, 200n * USDC, "usdcToYes", 20n * USDC);
  const noBought = await trade(b, 100n * USDC, "usdcToNo", 10n * USDC);

  await expectFailure(
    "[A] a report before the market ends",
    sendIxs(connection, [await reportIx(programs, a, reporters.espn.publicKey, OUTCOME_YES)], [payer, reporters.espn]),
    "MarketNotEnded",
  );

  out(`\n== Waiting for the markets to end (${MARKET_SECONDS} s)`);
  for (let now = await chainTime(programs); now <= endTs; now = await chainTime(programs)) {
    out(`  ${endTs - now + 1} s left`);
    await sleep(Math.min(30_000, (endTs - now + 2) * 1000));
  }

  // --------------------------------------------------- B: dispute path
  out("\n== B. Dispute path: reporters propose the wrong result");
  const resolutionB = deriveResolution(b.market);
  const bondsBefore = await sol(resolutionB);
  for (const wrong of [reporters.espn, reporters.thesportsdb]) {
    await step(`[B] reporter ${wrong.publicKey.toBase58().slice(0, 8)} wrongly reports YES`, [await reportIx(programs, b, wrong.publicKey, OUTCOME_YES)], [wrong]);
  }
  expectEqual("[B] state after two matching reports", (await fetchResolution(programs, b.market)).state, "proposed");
  expectEqual("[B] two bonds held", (await sol(resolutionB)) - bondsBefore, 2 * BOND);
  await expectFailure("[B] finalize inside the dispute window", sendIxs(connection, [await finalizeIx(programs, b, payer.publicKey)], [payer]), "TooEarly");

  const disputerBefore = await sol(disputer.publicKey);
  await step("[B] a third party disputes and posts a bond", [await disputeIx(programs, b, disputer.publicKey)], [disputer]);
  expectEqual("[B] disputer SOL change", (await sol(disputer.publicKey)) - disputerBefore, -BOND);
  expectEqual("[B] state after dispute", (await fetchResolution(programs, b.market)).state, "disputed");

  // The council checks the same public feeds before voting.
  const ruleB = parseRule(RULE_NO);
  const feedAnswers: Record<string, Outcome | null> = {};
  for (const [name, feed] of Object.entries(FEEDS)) {
    feedAnswers[name] = outcomeFor(ruleB, await feed.lookup(ruleB));
  }
  out(`    feeds say (1 yes, 2 no): ${JSON.stringify(feedAnswers)}`);
  expectEqual("[B] the NHL feed's answer for the rule (0 = no answer)", feedAnswers.nhl ?? 0, OUTCOME_NO);
  for (const member of council.slice(0, 2)) {
    await step(`[B] council member ${member.publicKey.toBase58().slice(0, 8)} rules NO`, [await councilRuleIx(programs, b, member.publicKey, OUTCOME_NO)], [member]);
  }
  expectEqual("[B] state after council threshold", (await fetchResolution(programs, b.market)).state, "ruled");
  await step("[B] finalize: resolver PDA resolves the pm-AMM market by CPI", [await finalizeIx(programs, b, payer.publicKey)]);
  const pmB = await fetchPmMarket(programs, b.market);
  expectEqual("[B] pm-AMM market resolved", pmB.resolved, true);
  expectEqual("[B] pm-AMM winning side (2 = NO)", pmB.winningSide, OUTCOME_NO);

  const beforeDisputerClaim = await sol(disputer.publicKey);
  await step("[B] disputer claims own bond plus both wrong reporters' bonds", [await claimBondIx(programs, b, disputer.publicKey)], [disputer]);
  expectEqual("[B] disputer SOL change on claim", (await sol(disputer.publicKey)) - beforeDisputerClaim, 3 * BOND);
  for (const wrong of [reporters.espn, reporters.thesportsdb]) {
    await expectFailure(
      `[B] wrong reporter ${wrong.publicKey.toBase58().slice(0, 8)} claiming a bond`,
      sendIxs(connection, [await claimBondIx(programs, b, wrong.publicKey)], [payer, wrong]),
      "NothingToClaim",
    );
  }
  const traderBeforeB = await musdc(trader.publicKey);
  await step("[B] trader claims winnings for NO tokens", [await claimWinningsIx(programs, b, trader.publicKey)], [trader]);
  expectEqual("[B] trader mUSDC change on claim", (await musdc(trader.publicKey)) - traderBeforeB, noBought);

  // ---------------------------------------------------- A: happy path
  // The two reporters lost their B stakes to the disputer. Our wallets only pass
  // SOL between each other, so refill them from those winnings for scenario A.
  const refills: TransactionInstruction[] = [];
  for (const reporter of [reporters.espn, reporters.thesportsdb]) {
    const missing = BOND + FEES_SOL * LAMPORTS_PER_SOL - (await sol(reporter.publicKey));
    if (missing > 0) {
      refills.push(SystemProgram.transfer({ fromPubkey: disputer.publicKey, toPubkey: reporter.publicKey, lamports: Math.ceil(missing) }));
    }
  }
  if (refills.length > 0) await step("refill the two reporters' stakes from the disputer's winnings", refills, [disputer]);

  out("\n== A. Happy path: reporter bots read their feeds");
  const resolutionA = deriveResolution(a.market);
  const bondsBeforeA = await sol(resolutionA);
  const botContext = (name: keyof typeof reporters): ReporterContext => ({
    programs: loadPrograms(connection, reporters[name]),
    reporter: reporters[name],
    feed: FEEDS[name],
    reporterSet,
    log: (message) => out(`    bot ${message}`),
  });
  for (const name of ["espn", "thesportsdb", "nhl"] as const) {
    const actions = (await runOnce(botContext(name))).filter((x) => x.market.equals(a.market));
    for (const action of actions) out(`  tx  [A] ${name} bot ${action.kind} (outcome ${action.outcome})\n      ${action.signature}`);
  }
  const proposed = await fetchResolution(programs, a.market);
  out(`    reports per reporter (espn, thesportsdb, nhl): ${JSON.stringify(proposed.reports.slice(0, 3))}`);
  expectEqual("[A] state after the bots ran", proposed.state, "proposed");
  expectEqual("[A] proposed outcome (1 = YES)", proposed.proposedOutcome, OUTCOME_YES);
  const reported = proposed.reports.slice(0, 3).filter((r) => r !== 0).length;
  expectEqual("[A] reporters that posted a bond", reported, 2);
  expectEqual("[A] bonds held", (await sol(resolutionA)) - bondsBeforeA, reported * BOND);

  out(`\n== Waiting out the dispute window (${DISPUTE_WINDOW} s)`);
  for (let now = await chainTime(programs); now < proposed.proposedAt + DISPUTE_WINDOW; now = await chainTime(programs)) {
    await sleep((proposed.proposedAt + DISPUTE_WINDOW - now + 2) * 1000);
  }
  await expectFailure("[A] a dispute after the window", sendIxs(connection, [await disputeIx(programs, a, disputer.publicKey)], [payer, disputer]), "DisputeWindowClosed");
  const finalizes = (await runOnce(botContext("nhl"))).filter((x) => x.kind === "finalize" && x.market.equals(a.market));
  expectEqual("[A] a bot finalized the market", finalizes.length, 1);
  out(`  tx  [A] finalize: resolver PDA resolves the pm-AMM market by CPI\n      ${finalizes[0].signature}`);
  const pmA = await fetchPmMarket(programs, a.market);
  expectEqual("[A] pm-AMM market resolved", pmA.resolved, true);
  expectEqual("[A] pm-AMM winning side (1 = YES)", pmA.winningSide, OUTCOME_YES);

  const traderBeforeA = await musdc(trader.publicKey);
  await step("[A] trader claims winnings for YES tokens", [await claimWinningsIx(programs, a, trader.publicKey)], [trader]);
  expectEqual("[A] trader mUSDC change on claim", (await musdc(trader.publicKey)) - traderBeforeA, yesBought);

  const finalA = await fetchResolution(programs, a.market);
  for (const [index, name] of (["espn", "thesportsdb", "nhl"] as const).entries()) {
    if (finalA.reports[index] === 0) continue;
    const who = reporters[name];
    const before = await sol(who.publicKey);
    await step(`[A] ${name} reporter claims its bond`, [await claimBondIx(programs, a, who.publicKey)], [who]);
    expectEqual(`[A] ${name} reporter SOL change on claim`, (await sol(who.publicKey)) - before, BOND);
  }

  out("\n== Creator fees");
  for (const m of [a, b]) {
    const creatorBefore = await musdc(payer.publicKey);
    const accrued = await tok(tokenAccount(MUSDC, deriveAuthority(m.marketId)));
    await step(`[${m.label}] withdraw_fees to the market creator`, [
      await withdrawFeesIx(programs, { caller: payer.publicKey, market: m.market, marketId: m.marketId, collateralMint: MUSDC, destination: tokenAccount(MUSDC, payer.publicKey) }),
    ]);
    expectEqual(`[${m.label}] creator mUSDC change`, (await musdc(payer.publicKey)) - creatorBefore, accrued);
  }

  out(`\nPASS: both scenarios completed, ${checks} checks.`);
  out(`  A ${a.market.toBase58()}\n  B ${b.market.toBase58()}`);
}

main().catch((error: unknown) => {
  const logs = (error as { logs?: string[] }).logs;
  process.stderr.write(`\nFAIL: ${error instanceof Error ? error.message : String(error)}\n`);
  if (logs) process.stderr.write(`${logs.join("\n")}\n`);
  process.exit(1);
});
