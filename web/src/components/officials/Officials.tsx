import "./officials.css";

import type { PublicKey } from "@solana/web3.js";

import { explorerUrl } from "../../lib/chain";
import { formatDuration, formatSol, shortKey } from "../../lib/format";
import type { Fixture } from "../../lib/markets";

const CALL_WORD: Record<number, string> = { 1: "YES", 2: "NO" };
const CALL_CLASS: Record<number, string> = { 0: "none", 1: "yes", 2: "no" };

interface RosterProps {
  title: string;
  keys: PublicKey[];
  calls: number[];
  /** What to show for a key that has not posted anything. */
  silentWord: string;
}

function Roster({ title, keys, calls, silentWord }: RosterProps) {
  return (
    <div className="officials__roster">
      <h4>{title}</h4>
      <ul>
        {keys.map((key, index) => {
          const call = calls[index] ?? 0;
          return (
            <li key={key.toBase58()}>
              <a href={explorerUrl("address", key.toBase58())} target="_blank" rel="noreferrer">
                {shortKey(key)}
              </a>
              <span className={`officials__call officials__call--${CALL_CLASS[call] ?? "none"}`}>
                {CALL_WORD[call] ?? silentWord}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function Officials({ fixture }: { fixture: Fixture }) {
  const { officials, resolution } = fixture;
  const isSettled = resolution.state === "finalized";
  const wasEscalated = resolution.disputedAt > 0;
  return (
    <section className="officials" aria-labelledby="officials-heading">
      <h3 id="officials-heading" className="sheet__kicker">
        Who you are trusting
      </h3>
      <p className="officials__warning">
        These keys were chosen by whoever created this market and can never be changed. The program
        cannot tell whether they belong to different people.
      </p>
      <div className="officials__grid">
        <Roster
          title={`Reporters · ${officials.quorum} of ${officials.reporters.length} decide`}
          keys={officials.reporters}
          calls={resolution.reports}
          silentWord={isSettled ? "did not report" : "no call yet"}
        />
        <Roster
          title={`Council · ${officials.councilThreshold} of ${officials.council.length} rule on a challenge`}
          keys={officials.council}
          calls={resolution.councilVotes}
          silentWord={wasEscalated ? (isSettled ? "did not vote" : "no vote yet") : "not asked"}
        />
      </div>
      <dl className="officials__terms">
        <div>
          <dt>Bond per report or challenge</dt>
          <dd>{formatSol(officials.bondLamports)} SOL</dd>
        </div>
        <div>
          <dt>Challenge window</dt>
          <dd>{formatDuration(officials.disputeWindow)}</dd>
        </div>
        <div>
          <dt>Council must rule within</dt>
          <dd>{formatDuration(officials.councilTimeout)}</dd>
        </div>
      </dl>
      {resolution.disputer && (
        <p className="officials__note">
          Challenged by{" "}
          <a
            href={explorerUrl("address", resolution.disputer.toBase58())}
            target="_blank"
            rel="noreferrer"
          >
            {shortKey(resolution.disputer)}
          </a>
          .
        </p>
      )}
    </section>
  );
}
