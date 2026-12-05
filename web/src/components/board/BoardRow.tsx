import { formatCents, formatDuration } from "../../lib/format";
import type { Fixture } from "../../lib/markets";
import { yesPrice } from "../../lib/pricing";
import type { Score } from "../../lib/scores";
import type { Stage } from "../../lib/stage";

interface BoardRowProps {
  fixture: Fixture;
  score: Score | null;
  stage: Stage;
  now: number;
  isSelected: boolean;
  onSelect: (id: string) => void;
}

const OUTCOME_LABEL: Record<number, string> = { 1: "YES", 2: "NO" };

function Team({ code, score, isPick }: { code: string; score: number | null; isPick: boolean }) {
  return (
    <span className={isPick ? "row__team row__team--pick" : "row__team"}>
      <span className="row__code">{code}</span>
      <span className="row__score">{score ?? "–"}</span>
    </span>
  );
}

export function BoardRow({ fixture, score, stage, now, isSelected, onSelect }: BoardRowProps) {
  const { rule, resolution, pool } = fixture;
  const price = yesPrice({ ...pool, endTs: pool.endTs });
  const isFinal = stage.kind === "final";
  const figure = isFinal
    ? OUTCOME_LABEL[resolution.finalOutcome] ?? "–"
    : price !== null
      ? formatCents(price)
      : "–";
  const clock = stage.deadline !== null ? formatDuration(stage.deadline - now) : null;

  return (
    <button
      type="button"
      className={`row row--${stage.kind}`}
      aria-current={isSelected ? "true" : undefined}
      onClick={() => onSelect(fixture.id)}
    >
      <span className="row__meta">
        <span className="row__league">{rule.league.toUpperCase()}</span>
        <span>{rule.date.slice(5).replace("-", "/")}</span>
      </span>
      <span className="row__teams">
        <Team code={rule.away} score={score?.away ?? null} isPick={rule.pick === rule.away} />
        <Team code={rule.home} score={score?.home ?? null} isPick={rule.pick === rule.home} />
      </span>
      <span className="row__price">
        <span className={isFinal ? `row__figure row__figure--${figure.toLowerCase()}` : "row__figure"}>
          {figure}
        </span>
        <span className="row__caption">{isFinal ? "settled" : `${rule.pick} win`}</span>
      </span>
      <span className="row__stage">
        <span className="row__chip">{stage.label}</span>
        {clock && <span className="row__clock">{clock}</span>}
      </span>
    </button>
  );
}
