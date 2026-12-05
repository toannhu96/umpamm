import { WalletReadyState } from "@solana/wallet-adapter-base";
import { useWallet } from "@solana/wallet-adapter-react";
import { useEffect, useRef, useState } from "react";

import { COLLATERAL_SYMBOL } from "../../lib/chain";
import { requestTestDollars } from "../../lib/faucet";
import { errorMessage, formatSol, formatTokens, shortKey } from "../../lib/format";
import type { WalletBalances } from "../../lib/wallet-balances";

interface WalletControlProps {
  balances: WalletBalances | null;
  onFunded: () => void;
}

/** Fired on `window` by the wallet provider's error handler, with a message. */
export const WALLET_ERROR_EVENT = "umpamm:wallet-error";
const FAUCET_SETTLE_MS = 4_000;

type FaucetState = { kind: "idle" } | { kind: "busy" } | { kind: "done" } | { kind: "failed"; text: string };

export function WalletControl({ balances, onFunded }: WalletControlProps) {
  // The provider connects by itself once a wallet is selected here.
  const { wallets, publicKey, select, disconnect, connecting } = useWallet();
  const [isOpen, setIsOpen] = useState(false);
  const [faucet, setFaucet] = useState<FaucetState>({ kind: "idle" });
  const [connectError, setConnectError] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const address = publicKey?.toBase58() ?? null;

  // A faucet message belongs to the wallet it was requested for.
  useEffect(() => setFaucet({ kind: "idle" }), [address]);

  // Wallets report a refused or failed connection through the provider.
  useEffect(() => {
    const onWalletError = (event: Event): void => {
      setConnectError((event as CustomEvent<string>).detail);
      setIsOpen(true);
    };
    window.addEventListener(WALLET_ERROR_EVENT, onWalletError);
    return () => window.removeEventListener(WALLET_ERROR_EVENT, onWalletError);
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onPointer = (event: PointerEvent): void => {
      if (!rootRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== "Escape") return;
      setIsOpen(false);
      toggleRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [isOpen]);

  const usable = wallets.filter(
    (entry) =>
      entry.readyState === WalletReadyState.Installed || entry.readyState === WalletReadyState.Loadable,
  );

  const onFaucet = (): void => {
    if (!publicKey) return;
    setFaucet({ kind: "busy" });
    requestTestDollars(publicKey.toBase58())
      .then(() => {
        setFaucet({ kind: "done" });
        // The faucet answers before its transfer lands.
        window.setTimeout(onFunded, FAUCET_SETTLE_MS);
      })
      .catch((cause: unknown) => setFaucet({ kind: "failed", text: errorMessage(cause) }));
  };

  return (
    <div className="wallet" ref={rootRef}>
      <button
        type="button"
        className="wallet__toggle"
        aria-expanded={isOpen}
        aria-controls={isOpen ? "wallet-panel" : undefined}
        ref={toggleRef}
        onClick={() => setIsOpen((open) => !open)}
      >
        {publicKey ? shortKey(publicKey) : connecting ? "Connecting…" : "Connect wallet"}
      </button>
      {isOpen && (
        <div className="wallet__panel" id="wallet-panel">
          {publicKey ? (
            <>
              <p className="wallet__address">
                <span>Your address</span>
                <code>{publicKey.toBase58()}</code>
              </p>
              <dl className="wallet__balances">
                <div>
                  <dt>{COLLATERAL_SYMBOL}</dt>
                  <dd>{balances ? formatTokens(balances.collateral) : "…"}</dd>
                </div>
                <div>
                  <dt>SOL</dt>
                  <dd>{balances ? formatSol(balances.lamports) : "…"}</dd>
                </div>
              </dl>
              <button
                type="button"
                className="button button--ink"
                onClick={onFaucet}
                disabled={faucet.kind === "busy"}
              >
                {faucet.kind === "busy" ? "Asking the faucet…" : `Get 1,000 test ${COLLATERAL_SYMBOL}`}
              </button>
              <p className="wallet__note" role="status">
                {faucet.kind === "done" && "Sent. It can take a few seconds to show."}
                {faucet.kind === "failed" && faucet.text}
                {faucet.kind === "idle" &&
                  "Once per wallet per hour. You also need a little devnet SOL for fees, from faucet.solana.com."}
              </p>
              <button
                type="button"
                className="button button--quiet"
                onClick={() => {
                  setIsOpen(false);
                  disconnect().catch((cause: unknown) => setConnectError(errorMessage(cause)));
                }}
              >
                Disconnect
              </button>
            </>
          ) : usable.length > 0 ? (
            <ul className="wallet__list">
              {usable.map((entry) => (
                <li key={entry.adapter.name}>
                  <button
                    type="button"
                    className="wallet__option"
                    onClick={() => {
                      setConnectError(null);
                      select(entry.adapter.name);
                    }}
                  >
                    <img src={entry.adapter.icon} alt="" width={20} height={20} />
                    {entry.adapter.name}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="wallet__note">
              No Solana wallet found in this browser. Install one, switch it to devnet, and reload.
            </p>
          )}
          {connectError && (
            <p className="wallet__note wallet__note--error" role="alert">
              {connectError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
