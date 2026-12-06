import { interpolate, useCurrentFrame } from "remotion";

import { color } from "../theme";
import { seconds } from "./motion";

interface ClickRingProps {
  /** Position in content pixels (before any camera zoom). */
  x: number;
  y: number;
  at: number;
}

/** A pointer that arrives and pulses where a click happened. */
export function ClickRing({ x, y, at }: ClickRingProps) {
  const frame = useCurrentFrame();
  const local = frame - seconds(at);
  if (local < -seconds(0.5) || local > seconds(1.2)) return null;
  const arrive = interpolate(local, [-seconds(0.5), 0], [0, 1], { extrapolateRight: "clamp", easing: (t) => 1 - (1 - t) ** 3 });
  const pulse = interpolate(local, [0, seconds(0.6)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const fade = interpolate(local, [seconds(0.8), seconds(1.2)], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", left: x, top: y, pointerEvents: "none", opacity: fade }}>
      <div
        style={{
          position: "absolute",
          left: -36,
          top: -36,
          width: 72,
          height: 72,
          borderRadius: 36,
          border: `5px solid ${color.flag}`,
          opacity: 1 - pulse,
          transform: `scale(${0.4 + pulse * 1.2})`,
        }}
      />
      <svg
        width="34"
        height="40"
        viewBox="0 0 17 20"
        style={{ position: "absolute", left: -4, top: -2, transform: `translate(${(1 - arrive) * 60}px, ${(1 - arrive) * 50}px)` }}
      >
        <path d="M1 1l14 9-6 1.5 3.5 6.5-2.5 1.2-3.4-6.6L2 17z" fill="#111" stroke="#fff" strokeWidth="1.3" />
      </svg>
    </div>
  );
}
