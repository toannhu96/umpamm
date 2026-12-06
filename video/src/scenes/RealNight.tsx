import { AbsoluteFill, useCurrentFrame } from "remotion";

import { Backdrop } from "../components/Backdrop";
import { Headline } from "../components/Headline";
import { Label } from "../components/Label";
import { enter } from "../components/motion";
import { color, font, snappy } from "../theme";
import { cue } from "../timeline";

const SCENE = "real";

interface Game {
  away: string;
  awayScore: number;
  home: string;
  homeScore: number;
  overtime: boolean;
  market: string;
  result: "YES" | "NO";
  finalizedBy: string;
  signature: string;
}

/** Dec 5 games, read back from devnet on Dec 6 after the bots settled them. */
const GAMES: Game[] = [
  { away: "TB", awayScore: 0, home: "OTT", homeScore: 4, overtime: false, market: "OTT win?", result: "YES", finalizedBy: "TheSportsDB bot", signature: "2R2NAthb…CeoeT" },
  { away: "COL", awayScore: 4, home: "NYR", homeScore: 3, overtime: true, market: "NYR win?", result: "NO", finalizedBy: "TheSportsDB bot", signature: "4hLwGG1G…RsCjV" },
  { away: "TOR", awayScore: 3, home: "CAR", homeScore: 4, overtime: true, market: "TOR win?", result: "NO", finalizedBy: "ESPN bot", signature: "3useJV7G…FeYJnQ" },
];

const COLUMNS = ["Game", "Market", "ESPN", "NHL", "TheSportsDB", "Result", "Settled by"];
const WIDTHS = [380, 210, 130, 130, 270, 160, 420];

function Cell({ width, at, children, align = "left" }: { width: number; at: number; children: React.ReactNode; align?: "left" | "center" }) {
  const frame = useCurrentFrame();
  const t = enter(frame, at, snappy);
  return (
    <div style={{ width, textAlign: align, opacity: t, transform: `translateY(${(1 - t) * 16}px)` }}>{children}</div>
  );
}

const check = <span style={{ display: "inline-grid", placeItems: "center", width: 46, height: 46, borderRadius: 23, background: color.yes, color: color.card, fontSize: 28, fontWeight: 700 }}>✓</span>;

export function RealNight() {
  const rowAt = (index: number) => 0.3 + index * 0.35;
  // Feeds tick in first, then each result and who settled it.
  const feedsAt = 1.4;
  const thirdAt = cue(SCENE, "third");
  const settledAt = cue(SCENE, "pressed");
  return (
    <Backdrop tone="board">
      <AbsoluteFill style={{ padding: "90px 80px", alignItems: "flex-start" }}>
        <div><Label at={0.1} tone="flag" size={28}>Dec 5 · real NHL games · devnet markets</Label></div>
        <div style={{ marginTop: 22 }}>
          <Headline text="Settled by the bots, not by a person" at={0.25} size={78} tone={color.boardText} />
        </div>
        <div style={{ marginTop: 44, display: "flex", fontFamily: font.text, fontSize: 22, fontWeight: 600, letterSpacing: "0.1em", textTransform: "uppercase", color: color.boardSoft, paddingBottom: 14, borderBottom: `3px solid ${color.boardSoft}` }}>
          {COLUMNS.map((column, index) => (
            <div key={column} style={{ width: WIDTHS[index], textAlign: index >= 2 && index <= 5 ? "center" : "left" }}>{column}</div>
          ))}
        </div>
        {GAMES.map((game, index) => (
          <div key={game.market} style={{ display: "flex", alignItems: "center", height: 112, borderBottom: "1px solid rgba(244,239,227,0.15)", color: color.boardText }}>
            <Cell width={WIDTHS[0]} at={rowAt(index)}>
              <span style={{ fontFamily: font.display, fontWeight: 700, fontSize: 50 }}>
                {game.away} {game.awayScore} <span style={{ color: color.boardSoft }}>@</span> {game.home} {game.homeScore}
              </span>
              {game.overtime && <span style={{ fontFamily: font.text, fontSize: 20, color: color.boardSoft, marginLeft: 10 }}>OT</span>}
            </Cell>
            <Cell width={WIDTHS[1]} at={rowAt(index) + 0.1}>
              <span style={{ fontFamily: font.text, fontSize: 30, fontWeight: 500 }}>{game.market}</span>
            </Cell>
            <Cell width={WIDTHS[2]} at={feedsAt + index * 0.1} align="center">{check}</Cell>
            <Cell width={WIDTHS[3]} at={feedsAt + 0.15 + index * 0.1} align="center">{check}</Cell>
            <Cell width={WIDTHS[4]} at={thirdAt + index * 0.12} align="center">
              <span style={{ padding: "6px 12px", background: color.flag, color: color.flagInk, fontFamily: font.text, fontWeight: 600, fontSize: 26, letterSpacing: "0.08em" }}>NO REPORT</span>
            </Cell>
            <Cell width={WIDTHS[5]} at={settledAt + index * 0.15} align="center">
              <span style={{ fontFamily: font.display, fontWeight: 700, fontSize: 56, color: game.result === "YES" ? "#7fd39c" : "#f08f77" }}>{game.result}</span>
            </Cell>
            <Cell width={WIDTHS[6]} at={settledAt + index * 0.15}>
              <div style={{ fontFamily: font.text, fontSize: 30, fontWeight: 600 }}>{game.finalizedBy}</div>
              <div style={{ fontFamily: font.mono, fontSize: 24, color: color.boardSoft }}>{game.signature}</div>
            </Cell>
          </div>
        ))}
      </AbsoluteFill>
    </Backdrop>
  );
}
