import { AbsoluteFill, Img, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";

import { Backdrop } from "../components/Backdrop";
import { BrowserFrame } from "../components/BrowserFrame";
import { Camera, type Shot } from "../components/Camera";
import { ClickRing } from "../components/ClickRing";
import { Label } from "../components/Label";
import { enter, progress, seconds } from "../components/motion";
import { color, font, smooth, snappy } from "../theme";
import { cue, sceneOf } from "../timeline";

const SCENE = "demo";
const FRAME_WIDTH = 1320;
const CONTENT_WIDTH = FRAME_WIDTH;
/** Screenshots are 1440×900 CSS pixels captured at 2×. */
const CONTENT_HEIGHT = Math.round((FRAME_WIDTH * 900) / 1440);
const FADE_SECONDS = 0.25;
const PAGE_URL = "umpamm.vercel.app";
const CLAIM_SIGNATURE = "3FCo9pnYhdQ3fyxVMX1JG4umgMUi3KVZksAGMWrwcSGCbjACbAchC5RHN42kzT8M3FQGk1xckr3wfpZ5pjN5FSgW";
const EXPLORER_URL = `explorer.solana.com/tx/${CLAIM_SIGNATURE.slice(0, 10)}…?cluster=devnet`;

interface Click {
  /** Fractions of the screenshot. */
  x: number;
  y: number;
  at: number;
}

interface Take {
  image: string;
  from: number;
  to: number;
  url: string;
  shots: Shot[];
  clicks?: Click[];
}

/** Seconds into the scene, tied to the words being spoken. */
function takes(): Take[] {
  const every = cue(SCENE, "Every") - 0.3;
  const forDemo = cue(SCENE, "For") - 0.3;
  const connect = cue(SCENE, "connect");
  const buy = cue(SCENE, "buy");
  const twoBots = cue(SCENE, "Two") - 0.15;
  const windowAt = cue(SCENE, "window");
  const anyone = cue(SCENE, "Anyone") - 0.2;
  const claim = cue(SCENE, "claim");
  const end = (sceneOf(SCENE).endMs - sceneOf(SCENE).startMs) / 1000 - 0.2;
  return [
    { image: "01-market-open", from: 0, to: every, url: PAGE_URL, shots: [{ at: 0, x: 0.36, y: 0.4, zoom: 1.3 }, { at: every, x: 0.34, y: 0.38, zoom: 1.45 }] },
    {
      image: "01b-officials",
      from: every,
      to: forDemo,
      url: PAGE_URL,
      shots: [{ at: every, x: 0.7, y: 0.32, zoom: 1.3 }, { at: every + 1.1, x: 0.7, y: 0.5, zoom: 2.0 }, { at: forDemo, x: 0.7, y: 0.53, zoom: 2.08 }],
    },
    { image: "02-wallet-connected", from: forDemo, to: connect - 0.2, url: PAGE_URL, shots: [{ at: forDemo, x: 0.71, y: 0.8, zoom: 1.7 }, { at: connect, x: 0.71, y: 0.82, zoom: 1.9 }] },
    {
      image: "02-wallet-connected",
      from: connect - 0.2,
      to: buy - 0.1,
      url: PAGE_URL,
      shots: [{ at: connect - 0.2, x: 0.8, y: 0.24, zoom: 1.6 }, { at: buy, x: 0.82, y: 0.22, zoom: 1.8 }],
      clicks: [{ x: 0.924, y: 0.037, at: connect + 0.05 }],
    },
    {
      image: "05-bought",
      from: buy - 0.1,
      // Runs on under the time-skip card so no blank frame shows.
      to: twoBots + 0.45,
      url: PAGE_URL,
      shots: [{ at: buy - 0.1, x: 0.7, y: 0.52, zoom: 1.8 }, { at: buy + 1.2, x: 0.7, y: 0.52, zoom: 1.85 }, { at: buy + 1.9, x: 0.71, y: 0.63, zoom: 2.1 }],
      clicks: [{ x: 0.706, y: 0.497, at: buy + 0.9 }],
    },
    { image: "07-challenge-window", from: twoBots + 0.45, to: windowAt - 0.1, url: PAGE_URL, shots: [{ at: twoBots + 0.45, x: 0.71, y: 0.6, zoom: 1.85 }, { at: windowAt, x: 0.71, y: 0.63, zoom: 1.9 }] },
    { image: "07-challenge-window", from: windowAt - 0.1, to: anyone, url: PAGE_URL, shots: [{ at: windowAt - 0.1, x: 0.72, y: 0.17, zoom: 1.72 }, { at: anyone, x: 0.72, y: 0.16, zoom: 1.78 }] },
    {
      image: "07b-settle-button",
      from: anyone,
      to: claim - 0.6,
      url: PAGE_URL,
      shots: [{ at: anyone, x: 0.72, y: 0.22, zoom: 1.7 }, { at: claim - 0.6, x: 0.71, y: 0.3, zoom: 1.95 }],
      clicks: [{ x: 0.706, y: 0.332, at: cue(SCENE, "I", 3) - 0.1 }],
    },
    {
      image: "08-settled",
      from: claim - 0.6,
      to: claim + 0.75,
      url: PAGE_URL,
      shots: [{ at: claim - 0.6, x: 0.7, y: 0.52, zoom: 1.5 }, { at: claim + 0.75, x: 0.7, y: 0.85, zoom: 1.8 }],
      clicks: [{ x: 0.707, y: 0.958, at: claim + 0.35 }],
    },
    { image: "09-claimed", from: claim + 0.75, to: end - 2.6, url: PAGE_URL, shots: [{ at: claim + 0.75, x: 0.7, y: 0.86, zoom: 2.0 }, { at: end - 2.6, x: 0.7, y: 0.88, zoom: 2.1 }] },
    { image: "10-explorer", from: end - 2.6, to: end + 0.5, url: EXPLORER_URL, shots: [{ at: end - 2.6, x: 0.48, y: 0.36, zoom: 1.35 }, { at: end, x: 0.46, y: 0.36, zoom: 1.5 }] },
  ];
}

function TakeView({ take }: { take: Take }) {
  const frame = useCurrentFrame();
  const fade = interpolate(frame, [0, seconds(FADE_SECONDS)], [0, 1], { extrapolateRight: "clamp" });
  // Sequences restart time at 0; shots are written in scene time.
  const local = take.shots.map((shot) => ({ ...shot, at: shot.at - take.from }));
  return (
    <AbsoluteFill style={{ opacity: fade }}>
      <Camera shots={local} width={CONTENT_WIDTH} height={CONTENT_HEIGHT}>
        <Img src={staticFile(`footage/${take.image}.png`)} style={{ width: CONTENT_WIDTH, height: CONTENT_HEIGHT, display: "block" }} />
        {take.clicks?.map((click) => (
          <ClickRing key={click.at} x={click.x * CONTENT_WIDTH} y={click.y * CONTENT_HEIGHT} at={click.at - take.from} />
        ))}
      </Camera>
    </AbsoluteFill>
  );
}

/** Honest time skip: the market closes six minutes after the buy. */
function TimeSkip({ at }: { at: number }) {
  const frame = useCurrentFrame();
  const t = progress(frame, at, at + 0.25) - progress(frame, at + 0.7, at + 0.95);
  if (t <= 0) return null;
  return (
    <AbsoluteFill style={{ background: `rgba(27,34,54,${0.92 * t})`, display: "grid", placeItems: "center" }}>
      <div style={{ opacity: t, textAlign: "center", transform: `scale(${0.96 + t * 0.04})` }}>
        <div style={{ fontFamily: font.text, fontWeight: 600, fontSize: 28, letterSpacing: "0.14em", color: color.flag }}>SAME MARKET</div>
        <div style={{ fontFamily: font.display, fontWeight: 700, fontSize: 120, color: color.paper, lineHeight: 1 }}>6 MINUTES LATER</div>
      </div>
    </AbsoluteFill>
  );
}

/** A time-lapsed countdown of the 60-second challenge window. */
function WindowClock({ from, to }: { from: number; to: number }) {
  const frame = useCurrentFrame();
  const t = progress(frame, from, to);
  const show = enter(frame, from - 0.1, snappy) * (1 - progress(frame, to + 0.4, to + 0.7));
  const left = Math.round(45 * (1 - t));
  return (
    <div style={{ position: "absolute", right: 90, top: 120, padding: "18px 26px", background: color.ink, color: color.paper, opacity: show, transform: `translateY(${(1 - show) * -20}px)` }}>
      <div style={{ fontFamily: font.text, fontWeight: 600, fontSize: 20, letterSpacing: "0.12em", color: color.flag }}>CHALLENGE WINDOW · TIME-LAPSE</div>
      <div style={{ fontFamily: font.display, fontWeight: 700, fontSize: 84, lineHeight: 1 }}>0:{String(left).padStart(2, "0")}</div>
    </div>
  );
}

function Callout({ at, until, children, top }: { at: number; until: number; children: React.ReactNode; top: number }) {
  const frame = useCurrentFrame();
  const show = enter(frame, at, smooth) * (1 - progress(frame, until, until + 0.3));
  return (
    <div style={{ position: "absolute", left: 330, top, opacity: show, transform: `translateX(${(1 - show) * -30}px)` }}>{children}</div>
  );
}

export function DemoScene() {
  const frame = useCurrentFrame();
  const list = takes();
  const frameIn = enter(frame, 0, smooth);
  const buy = cue(SCENE, "buy");
  const twoBots = cue(SCENE, "Two") - 0.15;
  const windowAt = cue(SCENE, "window");
  const anyone = cue(SCENE, "Anyone") - 0.2;
  const claim = cue(SCENE, "claim");
  const forDemo = cue(SCENE, "For") - 0.3;
  const connect = cue(SCENE, "connect");
  const explorerAt = (sceneOf(SCENE).endMs - sceneOf(SCENE).startMs) / 1000 - 0.2 - 2.6;
  return (
    <Backdrop tone="paper">
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 22 }}>
        <div style={{ opacity: frameIn, transform: `translateY(${(1 - frameIn) * 80}px) scale(${0.95 + frameIn * 0.05})` }}>
          <BrowserFrame url={frame >= seconds(explorerAt) ? EXPLORER_URL : PAGE_URL} width={FRAME_WIDTH} height={CONTENT_HEIGHT + 52}>
            {list.map((take) => (
              <Sequence key={`${take.image}-${take.from}`} from={seconds(take.from)} durationInFrames={Math.max(1, seconds(take.to - take.from + FADE_SECONDS))} premountFor={15}>
                <TakeView take={take} />
              </Sequence>
            ))}
            <TimeSkip at={twoBots} />
          </BrowserFrame>
        </div>
      </AbsoluteFill>
      <Callout at={0.4} until={cue(SCENE, "Every") - 0.5} top={92}>
        <Label at={0.4} tone="ink" size={26}>Live page · Solana devnet · test dollars</Label>
      </Callout>
      <Callout at={cue(SCENE, "Every") + 0.9} until={forDemo - 0.3} top={92}>
        <Label at={cue(SCENE, "Every") + 0.9} tone="no" size={26}>Each report stakes 1 SOL · a wrong one loses it</Label>
      </Callout>
      <Callout at={forDemo + 0.3} until={connect - 0.3} top={92}>
        <Label at={forDemo + 0.3} tone="flag" size={26}>Finished game · demo only · real markets close at puck drop</Label>
      </Callout>
      <Callout at={buy + 1.9} until={twoBots - 0.1} top={92}>
        <Label at={buy + 1.9} tone="yes" size={26}>Paid 10 mUSDC · received 19.01 YES · page quoted 19.01</Label>
      </Callout>
      <WindowClock from={windowAt - 0.1} to={anyone - 0.2} />
      <Callout at={claim + 0.9} until={explorerAt - 0.1} top={92}>
        <Label at={claim + 0.9} tone="yes" size={26}>Claimed 19.01 mUSDC for 10 staked</Label>
      </Callout>
      <Callout at={explorerAt + 0.2} until={30} top={92}>
        <Label at={explorerAt + 0.2} tone="ink" size={26}>The claim on Solana Explorer · success</Label>
      </Callout>
    </Backdrop>
  );
}
