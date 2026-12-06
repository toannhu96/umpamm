import "./ticket.css";

import { useWallet } from "@solana/wallet-adapter-react";
import { useId, useState } from "react";

import { COLLATERAL_SYMBOL, connection, explorerUrl } from "../../lib/chain";
import { errorMessage, formatCents, formatClock, formatTokens, toBaseUnits } from "../../lib/format";
import type { Fixture } from "../../lib/markets";
import { quoteBuy, type Side } from "../../lib/pricing";
import type { Stage } from "../../lib/stage";
import {
  buyOutcome,
  claimWinnings,
  sendToCouncil,
  settleMarket,
  type SendTransaction,
} from "../../lib/trade";
import type { WalletBalances } from "../../lib/wallet-balances";

interface TicketProps {
  fixture: Fixture;
  stage: Stage;
  now: number;
  balances: WalletBalances | null;
  onChanged: () => void;
}

type Progress =
  | { kind: "idle" }
  | { kind: "busy"; text: string }
  | { kind: "done"; text: string; signature: string }
  | { kind: "failed"; text: string };

const OUTCOME_YES = 1;
const MAX_STAKE = 100_000;
const QUICK_STAKES = [5, 20, 50];

/** The typed stake in base units, or null when it is not a valid amount. */
function parseStake(text: string): number | null {
  const units = toBaseUnits(text);
  return units !== null && units > 0 && units <= toBaseUnits(String(MAX_STAKE))! ? units : null;
}

export function Ticket({ fixture, stage, now, balances, onChanged }: TicketProps) {
  const { publicKey, sendTransaction } = useWallet();
  const [side, setSide] = useState<Side>("yes");
  const [stakeText, setStakeText] = useState("10");
  const [progress, setProgress] = useState<Progress>({ kind: "idle" });
  const stakeId = useId();

  const { rule, resolution, pool } = fixture;
  const holdings = balances?.holdings[fixture.id] ?? { yes: 0, no: 0 };
  const stake = parseStake(stakeText);
  const quote = stake !== null ? quoteBuy(pool, side, stake, now) : null;
  const isShort = stake !== null && balances !== null && stake > balances.collateral;
  const isBusy = progress.kind === "busy";
  const send: SendTransaction = (transaction) => sendTransaction(transaction, connection);

  const run = (text: string, doneText: string, action: () => Promise<string>): void => {
    setProgress({ kind: "busy", text });
    action()
      .then((signature) => {
        setProgress({ kind: "done", text: doneText, signature });
        onChanged();
      })
      .catch((cause: unknown) => setProgress({ kind: "failed", text: errorMessage(cause) }));
  };

  const onBuy = (): void => {
    if (!publicKey || stake === null || !quote) return;
    // The amount received can differ slightly from the quote; the holdings line shows it.
    run("Waiting for your wallet…", `Bought ${side.toUpperCase()} for ${formatTokens(stake)} ${COLLATERAL_SYMBOL}.`, () =>
      buyOutcome(fixture, publicKey, side, stake, quote.output, send),
    );
  };

  const winning = resolution.finalOutcome === OUTCOME_YES ? holdings.yes : holdings.no;
  const isFinal = stage.kind === "final";

  return (
    <section className="ticket" aria-labelledby={`${stakeId}-heading`}>
      <h3 id={`${stakeId}-heading`} className="sheet__kicker">
        {isFinal ? "Your tickets" : "Buy tickets"}
      </h3>

      {stage.kind === "trading" && (
        <form
          className="ticket__form"
          onSubmit={(event) => {
            event.preventDefault();
            onBuy();
          }}
        >
          <fieldset className="ticket__sides">
            <legend className="visually-hidden">Which side</legend>
            {(["yes", "no"] as const).map((option) => (
              <label key={option} className={`ticket__side ticket__side--${option}`}>
                <input
                  type="radio"
                  name={`${stakeId}-side`}
                  checked={side === option}
                  onChange={() => setSide(option)}
                />
                <span>
                  <b>{option.toUpperCase()}</b>
                  {option === "yes" ? `${rule.pick} win` : `${rule.pick} do not win`}
                </span>
              </label>
            ))}
          </fieldset>

          <div className="ticket__stake">
            <label htmlFor={stakeId}>Stake in {COLLATERAL_SYMBOL}</label>
            <input
              id={stakeId}
              inputMode="decimal"
              autoComplete="off"
              value={stakeText}
              onChange={(event) => setStakeText(event.target.value)}
              aria-invalid={stake === null}
              aria-describedby={`${stakeId}-quote`}
            />
            <div className="ticket__quick">
              {QUICK_STAKES.map((amount) => (
                <button key={amount} type="button" onClick={() => setStakeText(String(amount))}>
                  {amount}
                </button>
              ))}
            </div>
          </div>

          <p className="ticket__quote" id={`${stakeId}-quote`} aria-live="polite">
            {stake === null && `Enter an amount up to ${MAX_STAKE.toLocaleString("en-US")}.`}
            {stake !== null && !quote && "No quote: this market has no liquidity."}
            {quote && (
              <>
                About <b>{formatTokens(quote.output)}</b> tickets at {formatCents(quote.averagePrice)}{" "}
                each, 2% fee included. Pays <b>{formatTokens(quote.output)}</b> {COLLATERAL_SYMBOL} if{" "}
                {side.toUpperCase()} is the result, nothing otherwise.
              </>
            )}
          </p>

          <button
            type="submit"
            className={`button button--${side}`}
            disabled={!publicKey || !quote || isShort || isBusy}
          >
            {!publicKey
              ? "Connect a wallet to buy"
              : isShort
                ? `Not enough ${COLLATERAL_SYMBOL}`
                : `Buy ${side.toUpperCase()}`}
          </button>
        </form>
      )}

      {stage.kind !== "trading" && !isFinal && (
        <p className="ticket__closed">
          Trading closed {formatClock(resolution.endTs)}. Tickets pay out once the market is settled.
        </p>
      )}

      {stage.kind === "ready" && (
        <button
          type="button"
          className="button button--ink"
          disabled={!publicKey || isBusy}
          onClick={() =>
            publicKey &&
            run("Waiting for your wallet…", "Market settled.", () =>
              settleMarket(fixture, publicKey, send),
            )
          }
        >
          {publicKey ? "Settle this market" : "Connect a wallet to settle"}
        </button>
      )}

      {stage.kind === "stalled" && (
        <button
          type="button"
          className="button button--ink"
          disabled={!publicKey || isBusy}
          onClick={() =>
            publicKey &&
            run("Waiting for your wallet…", "Sent to the council.", () =>
              sendToCouncil(fixture, publicKey, send),
            )
          }
        >
          {publicKey ? "Send to the council" : "Connect a wallet to escalate"}
        </button>
      )}

      {publicKey && (
        <p className="ticket__holding">
          You hold <b>{formatTokens(holdings.yes)}</b> YES and <b>{formatTokens(holdings.no)}</b> NO.
        </p>
      )}

      {isFinal && publicKey && winning > 0 && (
        <button
          type="button"
          className="button button--ink"
          disabled={isBusy}
          onClick={() =>
            run("Waiting for your wallet…", `Claimed ${formatTokens(winning)} ${COLLATERAL_SYMBOL}.`, () =>
              claimWinnings(fixture, publicKey, send),
            )
          }
        >
          Claim {formatTokens(winning)} {COLLATERAL_SYMBOL}
        </button>
      )}
      {isFinal && !publicKey && <p className="ticket__closed">Connect a wallet to see and claim winnings.</p>}

      <p
        className={progress.kind === "failed" ? "ticket__status ticket__status--error" : "ticket__status"}
        role={progress.kind === "failed" ? "alert" : "status"}
      >
        {progress.kind === "busy" && progress.text}
        {progress.kind === "failed" && progress.text}
        {progress.kind === "done" && (
          <>
            {progress.text}{" "}
            <a href={explorerUrl("tx", progress.signature)} target="_blank" rel="noreferrer">
              See the transaction
            </a>
          </>
        )}
      </p>
    </section>
  );
}
