import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";

import { Backdrop } from "../components/Backdrop";
import { Headline } from "../components/Headline";
import { KeyIcon } from "../components/KeyIcon";
import { enter, progress } from "../components/motion";
import { Stamp } from "../components/Stamp";
import { color, font, snappy } from "../theme";
import { cue } from "../timeline";

const SCENE = "problem";

function Coin({ index, at }: { index: number; at: number }) {
  const frame = useCurrentFrame();
  const t = progress(frame, at + index * 0.08, at + index * 0.08 + 0.7);
  const x = interpolate(t, [0, 1], [0, 520]);
  const y = Math.sin(t * Math.PI) * -90;
  return (
    <div
      style={{
        position: "absolute",
        left: 120 + (index % 3) * 26,
        top: 40 + Math.floor(index / 3) * 26,
        width: 64,
        height: 64,
        borderRadius: 32,
        background: color.flag,
        border: `4px solid ${color.flagInk}`,
        color: color.flagInk,
        display: "grid",
        placeItems: "center",
        fontFamily: font.display,
        fontWeight: 700,
        fontSize: 30,
        transform: `translate(${x}px, ${y}px)`,
        opacity: t > 0 ? 1 : 0.95,
      }}
    >
      $
    </div>
  );
}

export function Problem() {
  const frame = useCurrentFrame();
  const keyAt = cue(SCENE, "whoever");
  const keyIn = enter(frame, keyAt, snappy);
  const settlesAt = cue(SCENE, "settles");
  // The key turns, and the result follows the key, not the game.
  const turn = progress(frame, settlesAt - 0.1, settlesAt + 0.4);
  const wrongAt = cue(SCENE, "wrong");
  const flipToNo = frame >= wrongAt * 30;
  const flicker = frame >= settlesAt * 30 && frame < (settlesAt + 1.2) * 30 ? Math.floor(frame / 5) % 2 === 0 : null;
  const showsYes = flipToNo ? false : flicker ?? true;
  return (
    <Backdrop tone="paper">
      <AbsoluteFill>
        <div style={{ position: "absolute", left: 140, top: 110, width: 900 }}>
          <Headline text="Today on pm-AMM" at={0.15} size={92} tone={color.inkSoft} />
          <Headline text="the creator settles it" at={cue(SCENE, "whoever") - 0.1} size={120} />
        </div>
        <div style={{ position: "absolute", left: 140, top: 470, display: "flex", flexDirection: "column", gap: 26, alignItems: "flex-start" }}>
          <Stamp at={cue(SCENE, "One")} tone="no" rotate={-4} size={72}>One key</Stamp>
          <Stamp at={cue(SCENE, "no")} tone="no" rotate={3} size={72}>No delay</Stamp>
          <Stamp at={cue(SCENE, "no", 2)} tone="no" rotate={-2} size={72}>No appeal</Stamp>
        </div>
        <div style={{ position: "absolute", right: 150, top: 170, width: 700, height: 620 }}>
          <div style={{ position: "absolute", left: 0, top: 120, width: 700, padding: "40px 46px", background: color.card, boxShadow: "0 30px 70px -30px rgba(10,14,28,0.5)" }}>
            <div style={{ fontFamily: font.text, fontSize: 24, fontWeight: 600, letterSpacing: "0.1em", color: color.inkSoft }}>OTT 4 · TB 0 · FINAL</div>
            <div style={{ fontFamily: font.display, fontSize: 70, fontWeight: 700, color: color.ink, margin: "10px 0 24px" }}>WILL OTTAWA WIN?</div>
            <div style={{ display: "flex", gap: 18 }}>
              {(["YES", "NO"] as const).map((side) => {
                const active = side === "YES" ? showsYes : !showsYes;
                return (
                  <div
                    key={side}
                    style={{
                      flex: 1,
                      padding: "20px 0",
                      textAlign: "center",
                      fontFamily: font.display,
                      fontWeight: 700,
                      fontSize: 64,
                      border: `4px solid ${active ? (side === "YES" ? color.yes : color.no) : color.rule}`,
                      background: active ? (side === "YES" ? color.yesTint : color.noTint) : "transparent",
                      color: active ? color.ink : color.inkSoft,
                    }}
                  >
                    {side}
                  </div>
                );
              })}
            </div>
            <div style={{ position: "relative", height: 150, marginTop: 20 }}>
              {Array.from({ length: 6 }, (_, index) => (
                <Coin key={index} index={index} at={cue(SCENE, "money")} />
              ))}
            </div>
          </div>
          <div style={{ position: "absolute", left: 300, top: -60, opacity: keyIn, transform: `translateY(${(1 - keyIn) * -160}px) rotate(${turn * 90 - 10}deg)` }}>
            <KeyIcon size={240} fill={color.flag} />
          </div>
          <div style={{ position: "absolute", left: 470, top: 10, fontFamily: font.text, fontWeight: 600, fontSize: 26, letterSpacing: "0.1em", color: color.inkSoft, opacity: keyIn }}>
            MARKET CREATOR
          </div>
        </div>
      </AbsoluteFill>
    </Backdrop>
  );
}
