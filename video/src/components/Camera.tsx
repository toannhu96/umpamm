import type { ReactNode } from "react";
import { Easing, interpolate, useCurrentFrame } from "remotion";

import { seconds } from "./motion";

/** A camera position: centre of view as a fraction of the content (0..1), and zoom. */
export interface Shot {
  at: number;
  x: number;
  y: number;
  zoom: number;
}

interface CameraProps {
  shots: Shot[];
  width: number;
  height: number;
  children: ReactNode;
}

const ease = Easing.inOut(Easing.cubic);

/** Moves smoothly between shots, like an editor pushing in on the part being discussed. */
export function Camera({ shots, width, height, children }: CameraProps) {
  const frame = useCurrentFrame();
  const times = shots.map((shot) => seconds(shot.at));
  const pick = (key: "x" | "y" | "zoom"): number =>
    shots.length === 1
      ? shots[0][key]
      : interpolate(frame, times, shots.map((shot) => shot[key]), { easing: ease, extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const zoom = pick("zoom");
  // Keep the view inside the content at any zoom.
  const half = 0.5 / zoom;
  const x = Math.min(1 - half, Math.max(half, pick("x")));
  const y = Math.min(1 - half, Math.max(half, pick("y")));
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          width,
          height,
          transformOrigin: "0 0",
          transform: `scale(${zoom}) translate(${(0.5 / zoom - x) * width}px, ${(0.5 / zoom - y) * height}px)`,
        }}
      >
        {children}
      </div>
    </div>
  );
}
