import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";

import { Backdrop } from "../components/Backdrop";
import { FlipDigits } from "../components/FlipDigits";
import { Label } from "../components/Label";
import { enter, progress } from "../components/motion";
import { Stamp } from "../components/Stamp";
import { color, font, smooth } from "../theme";
import { cue } from "../timeline";

const SCENE = "cold";
/** Finalize of the "OTT win" market, sent by a reporter bot on Dec 6, 03:18 UTC. */
const SETTLE_SIGNATURE = "2R2NAthbya3Njpa1d9oQJXSbAkHVahZuM7dAXqWTZWrexQ84TDv5mouraeR9CKtRqKEug6VjGhfQzen2CB2CeoeT";

function TeamRow({ code, score, at, scoreAt, winner }: { code: string; score: string; at: number; scoreAt: number; winner: boolean }) {
  const frame = useCurrentFrame();
  const glow = winner ? progress(frame, scoreAt + 0.6, scoreAt + 1.0) : 0;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 40 }}>
      <FlipDigits value={code.padEnd(3, " ")} at={at} size={150} />
      <div style={{ width: 24 }} />
      <FlipDigits value={score} at={scoreAt} size={150} tone={glow > 0.5 ? "flag" : "board"} />
    </div>
  );
}

function ReporterCheck({ name, at }: { name: string; at: number }) {
  const frame = useCurrentFrame();
  const t = enter(frame, at);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14, opacity: t, transform: `translateX(${(1 - t) * 30}px)`, fontFamily: font.text, fontSize: 30, fontWeight: 600, color: color.ink }}>
      <span style={{ width: 40, height: 40, borderRadius: 20, background: color.yes, color: color.card, display: "grid", placeItems: "center", fontSize: 26 }}>✓</span>
      {name} bot · reported YES
    </div>
  );
}

export function ColdOpen() {
  const frame = useCurrentFrame();
  const cardAt = cue(SCENE, "market") - 0.3;
  const card = enter(frame, cardAt, smooth);
  const settledAt = cue(SCENE, "settled");
  const typed = Math.max(0, Math.floor((frame - settledAt * 30 - 10) * 3));
  // Slow push-in across the whole scene.
  const zoom = interpolate(frame, [0, 11 * 30], [1.0, 1.06]);
  return (
    <Backdrop tone="board">
      <AbsoluteFill style={{ transform: `scale(${zoom})` }}>
        <div style={{ position: "absolute", left: 140, top: 110 }}>
          <Label at={0.2} tone="flag" size={30}>
            Dec 5 · NHL · Final
          </Label>
        </div>
        <div style={{ position: "absolute", left: 140, top: 230, display: "flex", flexDirection: "column", gap: 34 }}>
          <TeamRow code="TB" score="0" at={cue(SCENE, "Tampa") - 0.1} scoreAt={cue(SCENE, "4–0.")} winner={false} />
          <TeamRow code="OTT" score="4" at={cue(SCENE, "Ottawa") - 0.2} scoreAt={cue(SCENE, "4–0.") + 0.1} winner />
        </div>
        <div
          style={{
            position: "absolute",
            right: 140,
            top: 200,
            width: 680,
            padding: "44px 48px",
            background: color.card,
            borderRadius: 4,
            boxShadow: "0 40px 80px -30px rgba(0,0,0,0.7)",
            opacity: card,
            transform: `translateX(${(1 - card) * 160}px) rotate(${(1 - card) * 4}deg)`,
          }}
        >
          <div style={{ fontFamily: font.text, fontSize: 24, fontWeight: 600, letterSpacing: "0.1em", color: color.inkSoft }}>PREDICTION MARKET · SOLANA</div>
          <div style={{ fontFamily: font.display, fontSize: 84, fontWeight: 700, lineHeight: 1, color: color.ink, margin: "14px 0 30px" }}>WILL OTTAWA WIN?</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <ReporterCheck name="ESPN" at={cue(SCENE, "on") - 0.1} />
            <ReporterCheck name="NHL" at={cue(SCENE, "Solana")} />
          </div>
          <div style={{ marginTop: 34, display: "flex", alignItems: "center", gap: 28 }}>
            <Stamp at={settledAt} tone="yes" rotate={-5} size={70}>
              Settled · YES
            </Stamp>
          </div>
          <div style={{ marginTop: 22, fontFamily: font.mono, fontSize: 20, color: color.inkSoft, whiteSpace: "nowrap", overflow: "hidden" }}>
            {typed > 0 ? `tx ${SETTLE_SIGNATURE.slice(0, Math.min(typed, 44))}…` : " "}
          </div>
        </div>
        <div style={{ position: "absolute", left: 140, bottom: 210 }}>
          <Label at={cue(SCENE, "No")} tone="soft" size={30}>
            No one picked the winner
          </Label>
        </div>
      </AbsoluteFill>
    </Backdrop>
  );
}
