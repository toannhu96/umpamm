import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";

import { Backdrop } from "../components/Backdrop";
import { Headline } from "../components/Headline";
import { Label } from "../components/Label";
import { enter, progress } from "../components/motion";
import { color, font, snappy, stamp } from "../theme";
import { cue } from "../timeline";

const SCENE = "close";

function Item({ text, at, tone }: { text: string; at: number; tone: "trust" | "next" }) {
  const frame = useCurrentFrame();
  const t = enter(frame, at, snappy);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 22, opacity: t, transform: `translateX(${(1 - t) * -30}px)`, fontFamily: font.display, fontWeight: 700, fontSize: 64, color: color.ink, lineHeight: 1.15 }}>
      <span style={{ width: 26, height: 26, background: tone === "trust" ? color.flag : color.yes, flex: "none" }} />
      {text}
    </div>
  );
}

function TrustCard() {
  return (
    <Backdrop tone="paper">
      <AbsoluteFill style={{ padding: "130px 140px", display: "flex", flexDirection: "row", gap: 120 }}>
        <div style={{ flex: 1 }}>
          <Label at={0.2} tone="ink" size={28}>What you trust today</Label>
          <div style={{ marginTop: 40, display: "flex", flexDirection: "column", gap: 18 }}>
            <Item text="Named reporters" at={cue(SCENE, "named")} tone="trust" />
            <Item text="A council" at={cue(SCENE, "council,")} tone="trust" />
            <Item text="An upgrade key" at={cue(SCENE, "upgrade")} tone="trust" />
          </div>
          <div style={{ marginTop: 36, fontFamily: font.text, fontSize: 28, color: color.inkSoft, maxWidth: 680 }}>
            Shown on every market. Devnet only, test dollars, unofficial sports feeds.
          </div>
        </div>
        <div style={{ flex: 1 }}>
          <Label at={cue(SCENE, "Open") - 0.2} tone="yes" size={28}>Next</Label>
          <div style={{ marginTop: 40, display: "flex", flexDirection: "column", gap: 18 }}>
            <Item text="Open, staked reporters" at={cue(SCENE, "Open")} tone="next" />
            <Item text="A security audit" at={cue(SCENE, "audit")} tone="next" />
          </div>
        </div>
      </AbsoluteFill>
    </Backdrop>
  );
}

function EndCard({ startsAt }: { startsAt: number }) {
  const frame = useCurrentFrame();
  const local = frame - startsAt * 30;
  const brand = enter(frame, startsAt + 0.05, stamp);
  const urlAt = cue(SCENE, "Try");
  const underline = progress(frame, urlAt + 0.2, urlAt + 0.9);
  return (
    <Backdrop tone="board">
      <AbsoluteFill style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 18, transform: `scale(${interpolate(local, [0, 150], [1.04, 1], { extrapolateRight: "clamp" })})` }}>
        <div style={{ fontFamily: font.display, fontWeight: 700, fontSize: 230, letterSpacing: "0.12em", color: color.boardText, lineHeight: 1, opacity: interpolate(brand, [0, 0.2], [0, 1], { extrapolateRight: "clamp" }), transform: `scale(${interpolate(brand, [0, 1], [1.35, 1])})` }}>
          UMPAMM
        </div>
        <Headline text="The final score settles it." at={cue(SCENE, "final")} size={78} tone={color.flag} style={{ textAlign: "center" }} />
        <Headline text="Not the market's creator." at={cue(SCENE, "not")} size={78} tone={color.boardText} style={{ textAlign: "center" }} />
        <div style={{ marginTop: 50, display: "flex", gap: 70, fontFamily: font.text, fontWeight: 600, fontSize: 40, color: color.boardText, opacity: enter(frame, urlAt, snappy) }}>
          <span style={{ position: "relative" }}>
            umpamm.vercel.app
            <span style={{ position: "absolute", left: 0, bottom: -10, height: 5, width: `${underline * 100}%`, background: color.flag }} />
          </span>
          <span style={{ color: color.boardSoft }}>github.com/toannhu96/umpamm</span>
        </div>
        <div style={{ marginTop: 34, fontFamily: font.text, fontSize: 24, letterSpacing: "0.1em", textTransform: "uppercase", color: color.boardSoft, opacity: enter(frame, urlAt + 0.6) }}>
          Resolver for the pm-AMM · Solana devnet · Perps &amp; Prediction Markets hackathon
        </div>
      </AbsoluteFill>
    </Backdrop>
  );
}

export function Close() {
  const frame = useCurrentFrame();
  const endAt = cue(SCENE, "Umpamm.") - 0.3;
  return frame < endAt * 30 ? <TrustCard /> : <EndCard startsAt={endAt} />;
}
