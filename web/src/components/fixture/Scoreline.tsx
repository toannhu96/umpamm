import type { Fixture } from "../../lib/markets";
import type { Score } from "../../lib/scores";

interface ScorelineProps {
  fixture: Fixture;
  score: Score | null;
}

interface SideProps {
  code: string;
  name: string;
  role: string;
  points: number | null;
  isPick: boolean;
}

function Side({ code, name, role, points, isPick }: SideProps) {
  return (
    <div className={isPick ? "scoreline__side scoreline__side--pick" : "scoreline__side"}>
      <span className="scoreline__role">
        {role}
        {isPick && <b>YES side</b>}
      </span>
      <span className="scoreline__code">{code}</span>
      <span className="scoreline__name">{name}</span>
      <span className="scoreline__points" aria-label={`${name} score`}>
        {points ?? "–"}
      </span>
    </div>
  );
}

const dateFormat = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export function Scoreline({ fixture, score }: ScorelineProps) {
  const { rule } = fixture;
  const day = dateFormat.format(new Date(`${rule.date}T12:00:00Z`));
  return (
    <div className="scoreline">
      <p className="scoreline__strip">
        <span>{rule.league.toUpperCase()}</span>
        <span>{day}</span>
        <span className={score?.isLive ? "scoreline__status scoreline__status--live" : "scoreline__status"}>
          {score ? score.detail : "No score from ESPN"}
        </span>
      </p>
      <div className="scoreline__teams">
        <Side
          code={rule.away}
          name={fixture.awayName}
          role="Away"
          points={score?.away ?? null}
          isPick={rule.pick === rule.away}
        />
        <span className="scoreline__at" aria-hidden="true">
          @
        </span>
        <Side
          code={rule.home}
          name={fixture.homeName}
          role="Home"
          points={score?.home ?? null}
          isPick={rule.pick === rule.home}
        />
      </div>
      <p className="scoreline__source">Score: ESPN public scoreboard, unofficial. For context only.</p>
    </div>
  );
}
