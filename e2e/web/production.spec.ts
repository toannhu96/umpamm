/**
 * End-to-end test of the live page (https://umpamm.vercel.app by default)
 * against Solana devnet. A test wallet is discovered by the page like any
 * installed wallet, and every step goes through the page's own buttons:
 *
 *   faucet → buy YES → market closes → two reporter bots read live feeds and
 *   report → challenge window passes → settle → claim.
 *
 * Token and SOL balances are checked on-chain after each step, and every
 * transaction signature is printed. The market uses a finished game so it can
 * settle within minutes; the README explains why.
 *
 * Run: pnpm e2e:web            (WEB_URL=http://localhost:5173 for a local build)
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram } from "@solana/web3.js";

import {
  assertNotMainnet,
  chainTime,
  deriveYesMint,
  fetchPmMarket,
  loadKeypair,
  loadOrCreateKeypair,
  loadPrograms,
  sendIxs,
  tokenAccount,
} from "../../client/src";
import { FEEDS, runOnce } from "../../bots/src/reporter";
import { MUSDC, MUSDC_UNIT, seedMarket } from "../../scripts/seed-market";
import { TEST_WALLET_NAME, installTestWallet } from "./test-wallet";

const RPC_URL = process.env.RPC_URL ?? "https://api.devnet.solana.com";
const KEYS_DIR = join(__dirname, "..", "..", "keys");
const SHOTS_DIR = join(__dirname, "artifacts", "shots");
/** Pause between visible actions so the recording can be followed; 0 for speed. */
const BEAT_MS = Number(process.env.BEAT_MS ?? 1200);

/** Demo windows (60 s to challenge, 120 s grace) and a 1 SOL stake per report. */
const DEMO_SET_ID = 3;
const BOND_LAMPORTS = LAMPORTS_PER_SOL;
const DEMO_WINDOWS = { disputeWindow: 60, reportGrace: 120, councilTimeout: 120, bondLamports: BOND_LAMPORTS };
const REPORTER_FEES = 0.03 * LAMPORTS_PER_SOL;
const RULE = "nhl:2026-12-04:SJ@NYI:SJ"; // San Jose won 3-2, so YES
const SECONDS_TO_CLOSE = 345;
const LIQUIDITY_UNITS = 100n * BigInt(MUSDC_UNIT);
const STAKE = "10";
const STAKE_UNITS = 10n * BigInt(MUSDC_UNIT);
const FAUCET_UNITS = 1_000n * BigInt(MUSDC_UNIT);
const WALLET_SOL = 0.15 * LAMPORTS_PER_SOL;
/** The page refreshes market data every 30 s. */
const PAGE_REFRESH_WAIT_MS = 75_000;
const SLIPPAGE = 0.03;

const out = (line: string): void => void process.stdout.write(`${line}\n`);
const key = (name: string) => loadKeypair(join(KEYS_DIR, `${name}.json`));

async function tokenBalance(connection: Connection, mint: PublicKey, owner: PublicKey): Promise<bigint> {
  try {
    const { value } = await connection.getTokenAccountBalance(tokenAccount(mint, owner), "confirmed");
    return BigInt(value.amount);
  } catch {
    return 0n; // no token account yet
  }
}

/** Seconds into the page recording at which each screenshot was taken, for cutting clips. */
const marks: Record<string, number> = {};
let recordingStartMs = Date.now();

async function shot(page: Page, name: string): Promise<void> {
  marks[name] = (Date.now() - recordingStartMs) / 1000;
  await page.screenshot({ path: join(SHOTS_DIR, `${name}.png`) });
}

function saveMarks(): void {
  mkdirSync(SHOTS_DIR, { recursive: true });
  writeFileSync(join(SHOTS_DIR, "marks.json"), `${JSON.stringify(marks, null, 2)}\n`);
}

test.afterEach(saveMarks);

/** The explorer link the page shows after a transaction, as a signature. */
async function lastSignature(page: Page): Promise<string> {
  const href = await page.locator(".ticket__status a").getAttribute("href");
  const match = /\/tx\/([1-9A-HJ-NP-Za-km-z]{64,88})\?/.exec(href ?? "");
  if (!match) throw new Error(`No transaction link on the page (got ${href})`);
  return match[1];
}

test("a visitor trades a market on the live page from open to paid", async ({ page }) => {
  // The page (and its recording) exists from here.
  recordingStartMs = Date.now();
  const connection = new Connection(RPC_URL, "confirmed");
  await assertNotMainnet(connection);
  const deployer = key("deployer");
  // A fresh wallet per run: the faucet allows one claim per wallet per hour.
  // Kept under keys/ (gitignored) so leftover devnet funds can be recovered.
  const wallet = loadOrCreateKeypair(join(KEYS_DIR, "e2e-web", `${Date.now()}.json`));
  const programs = loadPrograms(connection, deployer);
  out(`page        ${test.info().project.use.baseURL}`);
  out(`test wallet ${wallet.publicKey.toBase58()}`);

  await test.step("fund the test wallet with devnet SOL for fees", async () => {
    const lamports = await connection.getBalance(wallet.publicKey);
    if (lamports < WALLET_SOL / 2) {
      const signature = await sendIxs(
        connection,
        [SystemProgram.transfer({ fromPubkey: deployer.publicKey, toPubkey: wallet.publicKey, lamports: WALLET_SOL })],
        [deployer],
        200_000,
      );
      out(`tx  fund test wallet with SOL  ${signature}`);
    }
  });

  await test.step("give the two reporting bots enough SOL to stake", async () => {
    const transfers = [];
    for (const name of ["espn", "nhl"]) {
      const reporter = key(`reporter-${name}`).publicKey;
      const missing = BOND_LAMPORTS + REPORTER_FEES - (await connection.getBalance(reporter));
      if (missing > 0) transfers.push(SystemProgram.transfer({ fromPubkey: deployer.publicKey, toPubkey: reporter, lamports: missing }));
    }
    if (transfers.length > 0) out(`tx  fund reporters for stakes  ${await sendIxs(connection, transfers, [deployer], 200_000)}`);
  });

  const seeded = await test.step("create a market that closes in under six minutes", async () => {
    const endTs = (await chainTime(programs)) + SECONDS_TO_CLOSE;
    const result = await seedMarket({
      connection,
      creator: deployer,
      lp: key("lp"),
      reporters: ["reporter-espn", "reporter-thesportsdb", "reporter-nhl"].map((name) => key(name).publicKey),
      council: ["council-1", "council-2", "council-3"].map((name) => key(name).publicKey),
      setId: DEMO_SET_ID,
      windows: DEMO_WINDOWS,
      rule: RULE,
      endTs,
      liquidityUnits: LIQUIDITY_UNITS,
    });
    out(`tx  create market by CPI      ${result.signatures.create}`);
    out(`tx  seed 100 mUSDC liquidity  ${result.signatures.deposit}`);
    out(`market      ${result.market.toBase58()}`);
    return { ...result, endTs };
  });
  const yesMint = deriveYesMint(seeded.market);

  await installTestWallet(page, wallet);

  await test.step("open the market on the live page", async () => {
    await page.goto(`/#/market/${seeded.market.toBase58()}`);
    await expect(page.getByRole("heading", { name: "Will the Sharks win?" })).toBeVisible({ timeout: 60_000 });
    await expect(page.locator(".pricebar__yes")).toContainText("50¢");
    await page.waitForTimeout(BEAT_MS);
    await shot(page, "01-market-open");
    await page.locator(".officials").scrollIntoViewIfNeeded();
    await page.waitForTimeout(BEAT_MS);
    await shot(page, "01b-officials");
    await page.evaluate(() => window.scrollTo(0, 0));
  });

  await test.step("connect the wallet", async () => {
    await page.getByRole("button", { name: "Connect wallet" }).click();
    await page.waitForTimeout(BEAT_MS);
    await page.getByRole("button", { name: TEST_WALLET_NAME }).click();
    const short = `${wallet.publicKey.toBase58().slice(0, 4)}…${wallet.publicKey.toBase58().slice(-4)}`;
    await expect(page.locator(".wallet__toggle")).toHaveText(short, { timeout: 20_000 });
    // The menu stays open after choosing a wallet; open it only if it closed.
    if (!(await page.locator("#wallet-panel").isVisible())) await page.locator(".wallet__toggle").click();
    await expect(page.locator(".wallet__address code")).toHaveText(wallet.publicKey.toBase58());
    await shot(page, "02-wallet-connected");
  });

  await test.step("get test dollars from the faucet button", async () => {
    const before = await tokenBalance(connection, MUSDC, wallet.publicKey);
    await page.getByRole("button", { name: /Get 1,000 test mUSDC/ }).click();
    await expect(page.locator(".wallet__note").first()).toContainText("Sent", { timeout: 45_000 });
    await expect
      .poll(() => tokenBalance(connection, MUSDC, wallet.publicKey), { timeout: 60_000 })
      .toBe(before + FAUCET_UNITS);
    out(`ok  faucet added 1,000 mUSDC (now ${Number(before + FAUCET_UNITS) / MUSDC_UNIT})`);
    await page.waitForTimeout(BEAT_MS);
    await shot(page, "03-faucet");
    await page.keyboard.press("Escape");
  });

  const bought = await test.step("buy YES for 10 mUSDC", async () => {
    const usdcBefore = await tokenBalance(connection, MUSDC, wallet.publicKey);
    await page.getByLabel("Stake in mUSDC").fill(STAKE);
    await expect(page.locator(".ticket__quote")).toContainText("tickets", { timeout: 30_000 });
    const quoteText = (await page.locator(".ticket__quote b").first().innerText()).replace(/,/g, "");
    const quoted = BigInt(Math.round(Number(quoteText) * MUSDC_UNIT));
    await page.waitForTimeout(BEAT_MS);
    await shot(page, "04-quote");
    const buy = page.getByRole("button", { name: "Buy YES" });
    await expect(buy).toBeEnabled({ timeout: 45_000 });
    await buy.click();
    await expect(page.locator(".ticket__status")).toContainText("Bought", { timeout: 90_000 });
    const signature = await lastSignature(page);
    out(`tx  buy YES from the page     ${signature}`);

    const usdcAfter = await tokenBalance(connection, MUSDC, wallet.publicKey);
    const yes = await tokenBalance(connection, yesMint, wallet.publicKey);
    expect(usdcBefore - usdcAfter, "mUSDC spent").toBe(STAKE_UNITS);
    expect(Number(yes), "YES received vs quote").toBeGreaterThanOrEqual(Number(quoted) * (1 - SLIPPAGE));
    expect(Number(yes), "YES received vs quote").toBeLessThanOrEqual(Number(quoted) * (1 + SLIPPAGE));
    out(`ok  paid 10 mUSDC, received ${Number(yes) / MUSDC_UNIT} YES (page quoted ${quoteText})`);
    await page.waitForTimeout(BEAT_MS);
    await shot(page, "05-bought");
    return yes;
  });

  await test.step("trading closes at the market's end time", async () => {
    await expect
      .poll(() => chainTime(programs), { timeout: (SECONDS_TO_CLOSE + 120) * 1000, intervals: [10_000] })
      .toBeGreaterThanOrEqual(seeded.endTs);
    await expect(page.locator(".ticket__closed")).toContainText("Trading closed", { timeout: PAGE_REFRESH_WAIT_MS });
    await shot(page, "06-closed");
  });

  await test.step("two reporter bots read live feeds and report on-chain", async () => {
    for (const name of ["espn", "nhl"]) {
      const reporter = key(`reporter-${name}`);
      const actions = await runOnce({
        programs: loadPrograms(connection, reporter),
        reporter,
        feed: FEEDS[name],
        reporterSet: seeded.reporterSet,
        log: (message) => out(`    bot ${message}`),
      });
      const report = actions.find((action) => action.kind === "report" && action.market.equals(seeded.market));
      expect(report, `${name} bot reported`).toBeTruthy();
      out(`tx  ${name} bot reports YES      ${report!.signature}`);
    }
    await expect(page.locator(".line__stop--now .line__title")).toHaveText("Challenge window", {
      timeout: PAGE_REFRESH_WAIT_MS,
    });
    await page.locator(".line").scrollIntoViewIfNeeded();
    await page.waitForTimeout(BEAT_MS);
    await shot(page, "07-challenge-window");
  });

  await test.step("settle the market from the page once the window passes", async () => {
    const settle = page.getByRole("button", { name: "Settle this market" });
    await expect(settle).toBeVisible({ timeout: (DEMO_WINDOWS.disputeWindow + 60) * 1000 });
    await settle.scrollIntoViewIfNeeded();
    await page.waitForTimeout(BEAT_MS);
    await shot(page, "07b-settle-button");
    await settle.click();
    await expect(page.locator(".ticket__status")).toContainText("Market settled", { timeout: 90_000 });
    out(`tx  settle from the page      ${await lastSignature(page)}`);
    const pm = await fetchPmMarket(programs, seeded.market);
    expect(pm.resolved, "pm-AMM market resolved").toBe(true);
    expect(pm.winningSide, "winning side is YES").toBe(1);
    out("ok  pm-AMM market resolved YES by the resolver's program address");
    await expect(page.locator(".verdict__figure")).toHaveText("YES", { timeout: PAGE_REFRESH_WAIT_MS });
    await page.locator(".verdict").scrollIntoViewIfNeeded();
    await page.waitForTimeout(BEAT_MS);
    await shot(page, "08-settled");
  });

  await test.step("claim the winnings from the page", async () => {
    const usdcBefore = await tokenBalance(connection, MUSDC, wallet.publicKey);
    const claim = page.getByRole("button", { name: /^Claim / });
    await expect(claim).toBeVisible({ timeout: PAGE_REFRESH_WAIT_MS });
    await claim.click();
    await expect(page.locator(".ticket__status")).toContainText("Claimed", { timeout: 90_000 });
    const claimSignature = await lastSignature(page);
    out(`tx  claim from the page       ${claimSignature}`);
    const usdcAfter = await tokenBalance(connection, MUSDC, wallet.publicKey);
    expect(usdcAfter - usdcBefore, "mUSDC paid out equals YES held").toBe(bought);
    expect(await tokenBalance(connection, yesMint, wallet.publicKey), "YES burned").toBe(0n);
    out(`ok  claimed ${Number(bought) / MUSDC_UNIT} mUSDC for 10 staked`);
    await page.waitForTimeout(BEAT_MS);
    await shot(page, "09-claimed");

    // Both reporters were right, so each bot pulls its 1 SOL stake back.
    for (const name of ["espn", "nhl"]) {
      const reporter = key(`reporter-${name}`);
      const before = await connection.getBalance(reporter.publicKey);
      const actions = await runOnce({
        programs: loadPrograms(connection, reporter),
        reporter,
        feed: FEEDS[name],
        reporterSet: seeded.reporterSet,
        log: (message) => out(`    bot ${message}`),
      });
      const claimed = actions.find((action) => action.kind === "claim" && action.market.equals(seeded.market));
      expect(claimed, `${name} bot claimed its stake`).toBeTruthy();
      const gained = (await connection.getBalance(reporter.publicKey)) - before;
      expect(gained, `${name} stake returned, less one fee`).toBeGreaterThan(BOND_LAMPORTS - 20_000);
      out(`tx  ${name} bot claims 1 SOL stake ${claimed!.signature}`);
    }

    // The same transaction as the public explorer shows it.
    const explorer = await page.context().newPage();
    await explorer.goto(`https://explorer.solana.com/tx/${claimSignature}?cluster=devnet`);
    await expect(explorer.getByText("Success").first()).toBeVisible({ timeout: 60_000 });
    await explorer.waitForTimeout(BEAT_MS);
    await shot(explorer, "10-explorer");
    await explorer.close();
  });
});
