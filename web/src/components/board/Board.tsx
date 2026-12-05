import "./board.css";

import type { Fixture } from "../../lib/markets";
import type { Score } from "../../lib/scores";
import { stageOf } from "../../lib/stage";
import { BoardRow } from "./BoardRow";

interface BoardProps {
  fixtures: Fixture[];
  scores: Record<string, Score>;
  now: number;
  selectedId: string | null;
  isLoading: boolean;
  error: string | null;
  onSelect: (id: string) => void;
  onRetry: () => void;
}

export const fixtureStage = (fixture: Fixture, now: number) =>
  stageOf(
    {
      state: fixture.resolution.state,
      endTs: fixture.resolution.endTs,
      proposedAt: fixture.resolution.proposedAt,
      disputedAt: fixture.resolution.disputedAt,
      disputeWindow: fixture.officials.disputeWindow,
      reportGrace: fixture.officials.reportGrace,
      councilTimeout: fixture.officials.councilTimeout,
    },
    now,
  );

export function Board({
  fixtures,
  scores,
  now,
  selectedId,
  isLoading,
  error,
  onSelect,
  onRetry,
}: BoardProps) {
  const isFinal = (fixture: Fixture): boolean => fixture.resolution.state === "finalized";
  const groups = [
    { title: "On the board", items: fixtures.filter((fixture) => !isFinal(fixture)).reverse() },
    { title: "Full time", items: fixtures.filter(isFinal) },
  ].filter((group) => group.items.length > 0);

  return (
    <section className="board" aria-labelledby="board-heading">
      <h2 id="board-heading" className="visually-hidden">
        Markets
      </h2>
      {error && (
        <p className="board__notice" role="alert">
          Could not reach Solana devnet: {error}{" "}
          <button type="button" className="link-button" onClick={onRetry}>
            Try again
          </button>
        </p>
      )}
      {isLoading && fixtures.length === 0 && <p className="board__notice">Reading markets from devnet…</p>}
      {!isLoading && !error && fixtures.length === 0 && (
        <p className="board__notice">No markets have been created through the resolver yet.</p>
      )}
      {groups.map((group) => (
        <div className="board__group" key={group.title}>
          <h3 className="board__title">
            {group.title} <span>{group.items.length}</span>
          </h3>
          <ul className="board__rows">
            {group.items.map((fixture) => (
              <li key={fixture.id}>
                <BoardRow
                  fixture={fixture}
                  score={scores[fixture.id] ?? null}
                  stage={fixtureStage(fixture, now)}
                  now={now}
                  isSelected={fixture.id === selectedId}
                  onSelect={onSelect}
                />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
