import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";

import { Backdrop } from "../components/Backdrop";
import { Headline } from "../components/Headline";
import { enter, mix, progress } from "../components/motion";
import { color, font, snappy } from "../theme";
import { cue } from "../timeline";

const SCENE = "how";
const FEEDS = ["ESPN", "TheSportsDB", "NHL"];
const FEED_X = 120;
const BOT_X = 520;
const ROW_Y = [300, 430, 560];
const STOPS = [
  { title: "REPORTERS POST", x: 820 },
  { title: "CHALLENGE WINDOW", x: 1180 },
  { title: "FINAL", x: 1560 },
];
const LINE_Y = 430;

function Feed({ name, y, at }: { name: string; y: number; at: number }) {
  const frame = useCurrentFrame();
  const t = enter(frame, at, snappy);
  return (
    <div style={{ position: "absolute", left: FEED_X, top: y - 40, width: 300, height: 80, display: "flex", alignItems: "center", paddingLeft: 24, background: color.card, borderLeft: `8px solid ${color.ink}`, fontFamily: font.display, fontWeight: 700, fontSize: 40, color: color.ink, opacity: t, transform: `translateX(${(1 - t) * -50}px)`, boxShadow: "0 16px 30px -18px rgba(10,14,28,0.5)" }}>
      {name}
    </div>
  );
}

function Bot({ y, at, label }: { y: number; at: number; label: string }) {
  const frame = useCurrentFrame();
  const t = enter(frame, at, snappy);
  return (
    <div style={{ position: "absolute", left: BOT_X - 46, top: y - 46, width: 92, height: 92, borderRadius: 46, background: color.ink, color: color.flag, display: "grid", placeItems: "center", fontFamily: font.display, fontWeight: 700, fontSize: 30, transform: `scale(${t})` }}>
      {label}
    </div>
  );
}

function Wire({ from, to, y, at }: { from: number; to: number; y: number; at: number }) {
  const frame = useCurrentFrame();
  const t = progress(frame, at, at + 0.35);
  return <div style={{ position: "absolute", left: from, top: y - 2, width: (to - from) * t, height: 4, background: color.ink, opacity: 0.5 }} />;
}

/** A result chip travelling from a bot to the reporters stop. */
function Report({ y, at, text, tone }: { y: number; at: number; text: string; tone: "yes" | "none" }) {
  const frame = useCurrentFrame();
  const t = progress(frame, at, at + 0.9);
  if (frame < at * 30) return null;
  const x = mix(t, BOT_X + 60, STOPS[0].x - 70);
  const yy = mix(t, y, LINE_Y - 90 + (y - LINE_Y) * 0.25);
  return (
    <div style={{ position: "absolute", left: x, top: yy - 24, padding: "6px 14px", background: tone === "yes" ? color.yes : color.paperDeep, color: tone === "yes" ? color.card : color.inkSoft, fontFamily: font.text, fontWeight: 600, fontSize: 22, whiteSpace: "nowrap" }}>
      {text}
    </div>
  );
}

function Stop({ title, x, litAt, children }: { title: string; x: number; litAt: number; children?: React.ReactNode }) {
  const frame = useCurrentFrame();
  const lit = enter(frame, litAt, snappy);
  return (
    <div style={{ position: "absolute", left: x - 30, top: LINE_Y - 30 }}>
      <div style={{ width: 60, height: 60, borderRadius: 30, border: `6px solid ${color.ink}`, background: lit > 0.5 ? color.flag : color.card, transform: `scale(${1 + lit * 0.15 - Math.max(0, lit - 1) * 0.15})` }} />
      <div style={{ position: "absolute", left: -10, top: 80, width: 330, fontFamily: font.display, fontWeight: 700, fontSize: 38, lineHeight: 1.05, color: lit > 0.5 ? color.ink : color.inkSoft }}>{title}</div>
      {children}
    </div>
  );
}

export function How() {
  const frame = useCurrentFrame();
  const agreeAt = cue(SCENE, "agree,");
  const windowAt = cue(SCENE, "challenge");
  const windowFill = progress(frame, windowAt + 0.3, cue(SCENE, "council") - 0.2);
  const disputeAt = cue(SCENE, "dispute,");
  const councilAt = cue(SCENE, "council");
  const branch = progress(frame, disputeAt, councilAt);
  const wrongAt = cue(SCENE, "wrong");
  const bondMove = progress(frame, wrongAt, wrongAt + 1.0);
  const finalAt = cue(SCENE, "stake.");
  const lieAt = cue(SCENE, "Lie,");
  const lie = enter(frame, lieAt, snappy) * (1 - progress(frame, cue(SCENE, "When") + 0.2, cue(SCENE, "When") + 0.5));
  const line = progress(frame, agreeAt, finalAt);
  return (
    <Backdrop tone="paper">
      <AbsoluteFill>
        <div style={{ position: "absolute", left: 120, top: 90 }}>
          <Headline text="How a market gets settled" at={0.1} size={84} />
        </div>
        {FEEDS.map((feed, index) => (
          <Feed key={feed} name={feed} y={ROW_Y[index]} at={cue(SCENE, "three", 2) + index * 0.18} />
        ))}
        {ROW_Y.map((y, index) => (
          <Wire key={`w${y}`} from={FEED_X + 300} to={BOT_X - 46} y={y} at={cue(SCENE, "feeds.") + index * 0.1} />
        ))}
        {ROW_Y.map((y, index) => (
          <Bot key={`b${y}`} y={y} at={cue(SCENE, "bots") + index * 0.12} label="BOT" />
        ))}
        <div style={{ position: "absolute", left: STOPS[0].x, top: LINE_Y - 3, width: (STOPS[2].x - STOPS[0].x) * line, height: 6, background: color.ink }} />
        <div style={{ position: "absolute", left: STOPS[0].x + (STOPS[2].x - STOPS[0].x) * line, top: LINE_Y - 3, width: (STOPS[2].x - STOPS[0].x) * (1 - line), height: 6, background: color.rule }} />
        <Report y={ROW_Y[0]} at={cue(SCENE, "stakes")} text="YES · 1 SOL staked" tone="yes" />
        <Report y={ROW_Y[2]} at={cue(SCENE, "stakes") + 0.25} text="YES · 1 SOL staked" tone="yes" />
        <Stop title={STOPS[0].title} x={STOPS[0].x} litAt={agreeAt}>
          <div style={{ position: "absolute", left: -10, top: 135, width: 300, whiteSpace: "nowrap", fontFamily: font.text, fontSize: 26, fontWeight: 600, color: color.yes, opacity: enter(frame, agreeAt + 0.2) }}>2 of 3 agree ✓</div>
        </Stop>
        <Stop title={STOPS[1].title} x={STOPS[1].x} litAt={windowAt}>
          <div style={{ position: "absolute", left: -10, top: 140, width: 300, height: 14, background: color.paperDeep }}>
            <div style={{ width: `${windowFill * 100}%`, height: "100%", background: color.flag }} />
          </div>
          <div style={{ position: "absolute", left: -10, top: 166, width: 360, whiteSpace: "nowrap", fontFamily: font.text, fontSize: 24, color: color.inkSoft, opacity: enter(frame, windowAt + 0.3) }}>anyone can dispute with a bond</div>
        </Stop>
        <Stop title={STOPS[2].title} x={STOPS[2].x} litAt={finalAt}>
          <div style={{ position: "absolute", left: -10, top: 135, width: 340, whiteSpace: "nowrap", fontFamily: font.text, fontSize: 24, color: color.inkSoft, opacity: enter(frame, finalAt) }}>the program settles pm-AMM</div>
        </Stop>
        <div style={{ position: "absolute", left: STOPS[1].x - 3, top: LINE_Y + 215, width: 6, height: 60 * branch, background: color.no }} />
        <div style={{ position: "absolute", left: STOPS[1].x - 190, top: LINE_Y + 275, width: 380, padding: "18px 22px", background: color.ink, color: color.paper, opacity: enter(frame, councilAt, snappy), transform: `translateY(${(1 - enter(frame, councilAt, snappy)) * 30}px)` }}>
          <div style={{ fontFamily: font.display, fontWeight: 700, fontSize: 40 }}>COUNCIL · 2 OF 3</div>
          <div style={{ display: "flex", gap: 12, marginTop: 12 }}>
            {[0, 1, 2].map((seat) => (
              <div key={seat} style={{ width: 44, height: 44, borderRadius: 22, border: `4px solid ${color.flag}`, background: seat < 2 && frame > (councilAt + 0.3 + seat * 0.2) * 30 ? color.flag : "transparent" }} />
            ))}
          </div>
        </div>
        <div style={{ position: "absolute", left: mix(bondMove, STOPS[0].x + 10, STOPS[1].x + 220), top: mix(bondMove, LINE_Y + 190, LINE_Y + 300) - Math.sin(bondMove * Math.PI) * 80, opacity: frame >= wrongAt * 30 ? interpolate(bondMove, [0.85, 1], [1, 0.0], { extrapolateLeft: "clamp" }) : 0, padding: "8px 16px", background: color.no, color: color.card, fontFamily: font.text, fontWeight: 600, fontSize: 24, whiteSpace: "nowrap" }}>
          wrong side’s stake →
        </div>
        <div style={{ position: "absolute", left: STOPS[0].x - 40, top: LINE_Y + 190, opacity: lie, transform: `scale(${0.9 + lie * 0.1})`, padding: "10px 18px", border: `4px solid ${color.no}`, background: color.card, color: color.no, fontFamily: font.display, fontWeight: 700, fontSize: 40, whiteSpace: "nowrap" }}>
          LIE → LOSE THE 1 SOL
        </div>
      </AbsoluteFill>
    </Backdrop>
  );
}
