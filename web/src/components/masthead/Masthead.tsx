import "./masthead.css";

import type { WalletBalances } from "../../lib/wallet-balances";
import { WalletControl } from "./WalletControl";

interface MastheadProps {
  balances: WalletBalances | null;
  onFunded: () => void;
}

const STEPS = [
  { figure: "3", text: "reporters read three separate feeds and post the result with a bond." },
  { figure: "1", text: "challenge from anyone freezes a result and sends it to a council." },
  { figure: "0", text: "keys can settle a market. Only the program can, once the result stands." },
];

export function Masthead({ balances, onFunded }: MastheadProps) {
  return (
    <header className="masthead">
      <div className="masthead__bar">
        <a className="masthead__mark" href="#top" aria-label="Umpamm home">
          UMPAMM
        </a>
        <span className="masthead__net">Solana devnet · test dollars</span>
        <WalletControl balances={balances} onFunded={onFunded} />
      </div>
      <div className="masthead__lede" id="top">
        <h1 className="masthead__headline">
          The final score settles it.
          <span>Not the person who made the market.</span>
        </h1>
        <ol className="masthead__steps">
          {STEPS.map((step) => (
            <li key={step.figure}>
              <b>{step.figure}</b>
              <span>{step.text}</span>
            </li>
          ))}
        </ol>
      </div>
    </header>
  );
}
