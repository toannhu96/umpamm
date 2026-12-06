import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";

import { Backdrop } from "../components/Backdrop";
import { KeyIcon } from "../components/KeyIcon";
import { Label } from "../components/Label";
import { enter, progress } from "../components/motion";
import { color, font, snappy, stamp } from "../theme";
import { cue } from "../timeline";

const SCENE = "reveal";
/** The pm-AMM authority of the "OTT win" market: a resolver program address. */
const AUTHORITY = "8iwt3bTegD1bbtoUyW8zHhLETwUgSbNbXC1hx6TbUEfm";

function Box({ title, sub, at, tone = "card" }: { title: string; sub: string; at: number; tone?: "card" | "ink" }) {
  const frame = useCurrentFrame();
  const t = enter(frame, at, snappy);
  const isInk = tone === "ink";
  return (
    <div
      style={{
        width: 420,
        padding: "34px 36px",
        background: isInk ? color.ink : color.card,
        color: isInk ? color.paper : color.ink,
        boxShadow: "0 30px 60px -30px rgba(10,14,28,0.55)",
        opacity: t,
        transform: `translateY(${(1 - t) * 40}px) scale(${0.94 + t * 0.06})`,
      }}
    >
      <div style={{ fontFamily: font.display, fontWeight: 700, fontSize: 56, lineHeight: 1 }}>{title}</div>
      <div style={{ fontFamily: font.text, fontSize: 24, marginTop: 10, color: isInk ? color.boardSoft : color.inkSoft }}>{sub}</div>
    </div>
  );
}

function Arrow({ at }: { at: number }) {
  const frame = useCurrentFrame();
  const t = progress(frame, at, at + 0.4);
  return (
    <div style={{ width: 110, height: 8, display: "flex", alignItems: "center" }}>
      <div style={{ width: `${t * 90}%`, height: 6, background: color.ink }} />
      <div style={{ width: 0, height: 0, borderTop: "14px solid transparent", borderBottom: "14px solid transparent", borderLeft: `20px solid ${color.ink}`, opacity: t > 0.9 ? 1 : 0 }} />
    </div>
  );
}

export function Reveal() {
  const frame = useCurrentFrame();
  const brandAt = cue(SCENE, "Umpamm.") - 0.15;
  const brand = enter(frame, brandAt, stamp);
  const goneAt = cue(SCENE, "gone.");
  const strike = progress(frame, goneAt - 0.5, goneAt - 0.1);
  const fall = progress(frame, goneAt + 0.05, goneAt + 0.8);
  const addressAt = cue(SCENE, "program") - 0.1;
  const address = enter(frame, addressAt, snappy);
  const typed = Math.max(0, Math.floor((frame - addressAt * 30) * 2.2));
  const unchangedAt = cue(SCENE, "AMM");
  const anyoneAt = unchangedAt + 1.9;
  return (
    <Backdrop tone="paper">
      <AbsoluteFill>
        <div style={{ position: "absolute", left: 0, right: 0, top: 70, textAlign: "center" }}>
          <Label at={cue(SCENE, "So")} tone="soft" size={30} style={{ color: color.inkSoft }}>
            So I built
          </Label>
          <div
            style={{
              fontFamily: font.display,
              fontWeight: 700,
              fontSize: 210,
              letterSpacing: interpolate(brand, [0, 1], [0.4, 0.12]) + "em",
              lineHeight: 1,
              color: color.ink,
              opacity: interpolate(brand, [0, 0.2], [0, 1], { extrapolateRight: "clamp" }),
              transform: `scale(${interpolate(brand, [0, 1], [1.5, 1])})`,
            }}
          >
            UMPAMM
          </div>
        </div>
        <div style={{ position: "absolute", left: 0, right: 0, top: 470, display: "flex", justifyContent: "center", alignItems: "center", gap: 30 }}>
          <div style={{ position: "relative" }}>
            <div style={{ position: "absolute", left: 90, top: -150, opacity: 1 - fall, transform: `translateY(${fall * 260}px) rotate(${fall * 70}deg)` }}>
              <KeyIcon size={200} fill={color.flag} />
              <div style={{ position: "absolute", left: -10, top: 44, width: `${strike * 230}px`, height: 12, background: color.no, transform: "rotate(-14deg)", borderRadius: 6 }} />
            </div>
            <Box title="YOU" sub="create the market" at={cue(SCENE, "Create") - 0.1} />
          </div>
          <Arrow at={cue(SCENE, "through")} />
          <Box title="UMPAMM" sub="the resolver program" at={cue(SCENE, "through") + 0.2} tone="ink" />
          <Arrow at={cue(SCENE, "it,")} />
          <div style={{ position: "relative" }}>
            <Box title="pm-AMM" sub="the market, trading as usual" at={cue(SCENE, "it,") + 0.2} />
            <div style={{ position: "absolute", left: 0, top: -64 }}>
              <Label at={unchangedAt} tone="yes" size={26}>Unchanged</Label>
            </div>
          </div>
        </div>
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: 700,
            display: "flex",
            justifyContent: "center",
            opacity: address,
            transform: `translateY(${(1 - address) * 30}px)`,
          }}
        >
          <div style={{ padding: "18px 30px", border: `3px solid ${color.ink}`, background: color.card, display: "flex", gap: 26, alignItems: "baseline" }}>
            <span style={{ fontFamily: font.display, fontWeight: 700, fontSize: 40, color: color.ink }}>MARKET AUTHORITY: PROGRAM ADDRESS · NO PRIVATE KEY</span>
            <span style={{ fontFamily: font.mono, fontSize: 24, color: color.inkSoft, width: 250, overflow: "hidden", whiteSpace: "nowrap" }}>
              {`${AUTHORITY.slice(0, 8)}…${AUTHORITY.slice(-6)}`.slice(0, typed)}
            </span>
          </div>
        </div>
        <div style={{ position: "absolute", left: 0, right: 0, top: 812, display: "flex", justifyContent: "center" }}>
          <Label at={anyoneAt} tone="ink" size={30}>
            Anyone can create a market through it · about 0.03 SOL
          </Label>
        </div>
      </AbsoluteFill>
    </Backdrop>
  );
}
