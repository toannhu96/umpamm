import { formatClock, formatDuration } from "../../lib/format";
import type { Fixture } from "../../lib/markets";
import { STAGE_STEP, type Stage } from "../../lib/stage";

interface SettlementLineProps {
  fixture: Fixture;
  stage: Stage;
  now: number;
}

const OUTCOME_NONE = 0;
const OUTCOME_WORD: Record<number, string> = { 1: "YES", 2: "NO" };
const countOf = (values: number[], wanted: number): number =>
  values.filter((value) => value === wanted).length;

function challengeText(fixture: Fixture, stage: Stage, now: number): string {
  const { resolution, officials } = fixture;
  const left = stage.deadline !== null ? formatDuration(stage.deadline - now) : "";
  if (stage.kind === "window") return `Open for ${left}. Anyone can challenge with a bond.`;
  if (stage.kind === "council") {
    const votes = resolution.councilVotes.filter((vote) => vote !== OUTCOME_NONE).length;
    return `Council voting: ${votes} of ${officials.councilThreshold} needed. ${left} left.`;
  }
  if (resolution.disputer) return "Challenged. The council was asked to rule.";
  if (resolution.state === "disputed" || resolution.state === "ruled") return "Sent to the council.";
  if (resolution.state === "finalized" || stage.kind === "ready") return "Passed with no challenge.";
  return `${formatDuration(officials.disputeWindow)} once a result is proposed.`;
}

function reportText(fixture: Fixture, stage: Stage): string {
  const { resolution, officials } = fixture;
  const reports = resolution.reports.slice(0, officials.reporters.length);
  const yes = countOf(reports, 1);
  const no = countOf(reports, 2);
  if (stage.kind === "stalled") {
    return `No quorum in time: ${yes} said YES, ${no} said NO. Anyone can send it to the council.`;
  }
  if (yes + no === 0) return `${officials.quorum} of ${officials.reporters.length} reporters must agree.`;
  return `${yes} said YES, ${no} said NO. ${officials.quorum} must agree.`;
}

function finalText(fixture: Fixture, stage: Stage): string {
  const { resolution } = fixture;
  if (resolution.state === "finalized") return `Settled ${OUTCOME_WORD[resolution.finalOutcome] ?? ""}.`;
  if (stage.kind === "ready") return "Anyone can settle it now.";
  return "The program settles pm-AMM. No key can.";
}

export function SettlementLine({ fixture, stage, now }: SettlementLineProps) {
  const { resolution } = fixture;
  const current = resolution.state === "finalized" ? 4 : STAGE_STEP[stage.kind];
  const stops = [
    {
      title: "Trading closes",
      text: now < resolution.endTs
        ? `${formatClock(resolution.endTs)}, in ${formatDuration(resolution.endTs - now)}.`
        : `Closed ${formatClock(resolution.endTs)}.`,
    },
    { title: "Reporters post", text: reportText(fixture, stage) },
    { title: "Challenge window", text: challengeText(fixture, stage, now) },
    { title: "Final", text: finalText(fixture, stage) },
  ];
  return (
    <section className="line" aria-labelledby="line-heading">
      <h3 id="line-heading" className="sheet__kicker">
        How this market gets settled
      </h3>
      <ol className="line__stops">
        {stops.map((stop, index) => {
          const status = index < current ? "done" : index === current ? "now" : "next";
          return (
            <li
              key={stop.title}
              className={`line__stop line__stop--${status}`}
              aria-current={status === "now" ? "step" : undefined}
            >
              <span className="line__dot" aria-hidden="true" />
              <span className="line__title">{stop.title}</span>
              <span className="line__text">{stop.text}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
