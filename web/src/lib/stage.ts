/** Where a market is on the way to being settled, in words a fan can read. */

export type StageKind =
  | "trading"
  | "reporting"
  | "stalled"
  | "window"
  | "council"
  | "ready"
  | "final";

export interface StageInput {
  state: "open" | "proposed" | "disputed" | "ruled" | "finalized";
  endTs: number;
  proposedAt: number;
  disputedAt: number;
  disputeWindow: number;
  reportGrace: number;
  councilTimeout: number;
}

export interface Stage {
  kind: StageKind;
  label: string;
  /** Unix time at which this stage ends by itself, when it has a clock. */
  deadline: number | null;
}

/** Step index on the four-stop settlement line: close, report, challenge, final. */
export const STAGE_STEP: Record<StageKind, number> = {
  trading: 0,
  reporting: 1,
  stalled: 1,
  window: 2,
  council: 2,
  ready: 3,
  final: 3,
};

export function stageOf(input: StageInput, now: number): Stage {
  switch (input.state) {
    case "finalized":
      return { kind: "final", label: "Final", deadline: null };
    case "ruled":
      return { kind: "ready", label: "Council ruled", deadline: null };
    case "proposed": {
      const deadline = input.proposedAt + input.disputeWindow;
      return now < deadline
        ? { kind: "window", label: "Challenge window", deadline }
        : { kind: "ready", label: "Ready to settle", deadline: null };
    }
    case "disputed": {
      const deadline = input.disputedAt + input.councilTimeout;
      return now < deadline
        ? { kind: "council", label: "With the council", deadline }
        : { kind: "ready", label: "Ready to settle", deadline: null };
    }
    case "open": {
      if (now < input.endTs) return { kind: "trading", label: "Open", deadline: input.endTs };
      const deadline = input.endTs + input.reportGrace;
      // Past the grace period anyone may hand the market to the council.
      return now < deadline
        ? { kind: "reporting", label: "Awaiting reports", deadline }
        : { kind: "stalled", label: "No quorum", deadline: null };
    }
  }
}
