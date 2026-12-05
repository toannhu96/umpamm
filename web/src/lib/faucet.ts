import { z } from "zod";

/** pm-AMM's devnet faucet: 1,000 mUSDC per wallet per hour. */
const FAUCET_URL = "https://pm-amm-devnet.vercel.app/api/faucet";
const REQUEST_TIMEOUT_MS = 30_000;

const faucetError = z.object({ error: z.string() });

export async function requestTestDollars(walletAddress: string): Promise<void> {
  const response = await fetch(FAUCET_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ wallet: walletAddress }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (response.ok) return;
  const parsed = faucetError.safeParse(await response.json().catch(() => null));
  throw new Error(
    parsed.success ? `Faucet: ${parsed.data.error}` : `The faucet answered ${response.status}.`,
  );
}
