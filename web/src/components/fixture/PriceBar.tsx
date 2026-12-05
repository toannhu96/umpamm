import { formatCents } from "../../lib/format";
import type { StageKind } from "../../lib/stage";

interface PriceBarProps {
  price: number | null;
  stage: StageKind;
  finalOutcome: number;
}

const OUTCOME_YES = 1;

export function PriceBar({ price, stage, finalOutcome }: PriceBarProps) {
  if (stage === "final") {
    const isYes = finalOutcome === OUTCOME_YES;
    return (
      <div className={`verdict verdict--${isYes ? "yes" : "no"}`}>
        <span className="verdict__label">Settled</span>
        <span className="verdict__figure">{isYes ? "YES" : "NO"}</span>
        <span className="verdict__note">
          {isYes ? "YES" : "NO"} tickets pay 1.00 each. The other side pays nothing.
        </span>
      </div>
    );
  }
  if (price === null) {
    return <p className="pricebar pricebar--empty">No liquidity yet, so there is no price.</p>;
  }
  return (
    <div className="pricebar">
      <div className="pricebar__figures">
        <span className="pricebar__yes">
          <b>{formatCents(price)}</b> YES
        </span>
        <span className="pricebar__caption">{stage === "trading" ? "price now" : "last price"}</span>
        <span className="pricebar__no">
          NO <b>{formatCents(1 - price)}</b>
        </span>
      </div>
      <div
        className="pricebar__track"
        role="img"
        aria-label={`YES ${formatCents(price)}, NO ${formatCents(1 - price)}`}
      >
        <span className="pricebar__fill" style={{ transform: `scaleX(${price})` }} />
      </div>
    </div>
  );
}
