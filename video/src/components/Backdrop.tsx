import type { ReactNode } from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";

import { color } from "../theme";

interface BackdropProps {
  tone: "board" | "paper";
  children: ReactNode;
}

/** Scene background: the stadium board (navy) or the page's paper, with a faint drifting grid. */
export function Backdrop({ tone, children }: BackdropProps) {
  const frame = useCurrentFrame();
  const isBoard = tone === "board";
  const line = isBoard ? "rgba(244,239,227,0.045)" : "rgba(27,34,54,0.05)";
  const drift = (frame * 0.25) % 80;
  return (
    <AbsoluteFill style={{ background: isBoard ? color.board : color.paper, overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          backgroundImage: `linear-gradient(${line} 1px, transparent 1px), linear-gradient(90deg, ${line} 1px, transparent 1px)`,
          backgroundSize: "80px 80px",
          backgroundPosition: `${drift}px ${drift}px`,
        }}
      />
      <AbsoluteFill style={{ boxShadow: isBoard ? "inset 0 0 220px rgba(0,0,0,0.55)" : "inset 0 0 200px rgba(27,34,54,0.10)" }} />
      {children}
    </AbsoluteFill>
  );
}
