import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";

import { color } from "../theme";
import { seconds } from "./motion";

const WIPE_SECONDS = 0.7;

/**
 * A board-change wipe centred on a cut: an ink panel with a flag-yellow edge
 * sweeps across, covering the screen exactly at the cut.
 */
export function Wipe({ atSeconds }: { atSeconds: number }) {
  const frame = useCurrentFrame();
  const start = seconds(atSeconds - WIPE_SECONDS / 2);
  const t = interpolate(frame, [start, start + seconds(WIPE_SECONDS)], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });
  if (t <= 0 || t >= 1) return null;
  // -100% → 0 covers, 0 → 100% reveals.
  const x = interpolate(t, [0, 1], [-110, 110]);
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <AbsoluteFill style={{ transform: `translateX(${x}%) skewX(-12deg)`, background: color.ink, width: "120%", left: "-10%" }}>
        <div style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: 26, background: color.flag }} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
}
