import "./fixture.css";

import { explorerUrl } from "../../lib/chain";
import { shortKey } from "../../lib/format";
import type { Fixture } from "../../lib/markets";
import { yesPrice } from "../../lib/pricing";
import type { Score } from "../../lib/scores";
import type { WalletBalances } from "../../lib/wallet-balances";
import { fixtureStage } from "../board/Board";
import { Officials } from "../officials/Officials";
import { Ticket } from "../ticket/Ticket";
import { PriceBar } from "./PriceBar";
import { Scoreline } from "./Scoreline";
import { SettlementLine } from "./SettlementLine";

interface FixtureSheetProps {
  fixture: Fixture;
  score: Score | null;
  now: number;
  balances: WalletBalances | null;
  onChanged: () => void;
}

export function FixtureSheet({ fixture, score, now, balances, onChanged }: FixtureSheetProps) {
  const stage = fixtureStage(fixture, now);
  const price = yesPrice(fixture.pool);
  const { resolution } = fixture;

  return (
    <article className="sheet">
      <Scoreline fixture={fixture} score={score} />
      <div className="sheet__body">
        <header className="sheet__question">
          <p className="sheet__kicker">The market</p>
          <h2>Will the {fixture.pickName} win?</h2>
          <p className="sheet__rule">
            YES pays 1 test dollar per ticket if {fixture.rule.pick} win a game marked final. NO
            pays if they lose, or if the game is postponed or cancelled.
          </p>
        </header>
        <PriceBar price={price} stage={stage.kind} finalOutcome={resolution.finalOutcome} />
        <SettlementLine fixture={fixture} stage={stage} now={now} />
        <Ticket
          fixture={fixture}
          stage={stage}
          now={now}
          balances={balances}
          onChanged={onChanged}
        />
        <Officials fixture={fixture} />
        <p className="sheet__links">
          <a href={explorerUrl("address", fixture.id)} target="_blank" rel="noreferrer">
            pm-AMM market {shortKey(fixture.id)}
          </a>
          <a
            href={explorerUrl("address", resolution.address.toBase58())}
            target="_blank"
            rel="noreferrer"
          >
            Resolution record {shortKey(resolution.address)}
          </a>
          <code>{resolution.rule}</code>
        </p>
      </div>
    </article>
  );
}
