import { AbsoluteFill, useCurrentFrame } from "remotion";

import { Backdrop } from "../components/Backdrop";
import { Headline } from "../components/Headline";
import { mix, progress } from "../components/motion";
import { Receipt } from "../components/Receipt";
import { Stamp } from "../components/Stamp";
import { color, font } from "../theme";
import { cue } from "../timeline";

const SCENE = "bad";

export function BadCase() {
  const frame = useCurrentFrame();
  const tookAt = cue(SCENE, "took");
  const move = progress(frame, tookAt - 0.2, tookAt + 0.7);
  return (
    <Backdrop tone="paper">
      <AbsoluteFill>
        <div style={{ position: "absolute", left: 120, top: 100, width: 760 }}>
          <Headline text="And the bad case" at={0.1} size={100} />
          <div style={{ marginTop: 24, fontFamily: font.text, fontSize: 30, color: color.inkSoft, lineHeight: 1.4 }}>
            A wrong result, caught and paid for. Run on devnet by the end-to-end test; the wrong reports and council votes were sent by the test script.
          </div>
          <div style={{ marginTop: 50 }}>
            <Stamp at={cue(SCENE, "overturned")} tone="no" rotate={-5} size={96}>Overturned</Stamp>
          </div>
          <div style={{ position: "relative", marginTop: 60, height: 90 }}>
            <div style={{ position: "absolute", left: mix(move, 0, 420), top: -Math.sin(move * Math.PI) * 60, opacity: frame >= (tookAt - 0.2) * 30 ? 1 : 0, padding: "12px 22px", background: color.flag, color: color.flagInk, fontFamily: font.display, fontWeight: 700, fontSize: 40 }}>
              +3 SOL → challenger
            </div>
          </div>
        </div>
        <div style={{ position: "absolute", right: 120, top: 110 }}>
          <Receipt
            title="SCRIPTED TEST · DEVNET"
            width={820}
            lines={[
              { text: "Stake per report ..... 1 SOL", at: cue(SCENE, "I") + 0.2 },
              { text: "Reporters said ....... YES, YES", at: cue(SCENE, "wrong"), tone: "no" },
              { text: "Game result .......... NO", at: cue(SCENE, "wrong") + 0.5 },
              { text: "Challenges ........... 1", at: cue(SCENE, "challenge.") },
              { text: "Council ruled ........ NO", at: cue(SCENE, "council"), tone: "yes" },
              { text: "Challenger got ....... 3 SOL", at: cue(SCENE, "challenger"), tone: "yes" },
              { text: "Wrong reports lost .... 2 SOL", at: cue(SCENE, "challenger") + 0.35, tone: "no" },
              { text: "26 program tests ..... pass", at: cue(SCENE, "took") - 0.3, cps: 140 },
              { text: "42 unit tests ........ pass", at: cue(SCENE, "took") - 0.05, cps: 140 },
              { text: "43 devnet checks ..... pass", at: cue(SCENE, "took") + 0.2, cps: 140 },
              { text: "Live-page test ....... pass", at: cue(SCENE, "took") + 0.45, cps: 140 },
            ]}
          />
        </div>
      </AbsoluteFill>
    </Backdrop>
  );
}
