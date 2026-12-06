import type { CSSProperties, ReactNode } from "react";
import { interpolate, useCurrentFrame } from "remotion";

import { color, font, snappy } from "../theme";
import { enter } from "./motion";

interface LabelProps {
  children: ReactNode;
  at: number;
  tone?: "flag" | "ink" | "paper" | "yes" | "no" | "soft";
  size?: number;
  style?: CSSProperties;
  /** Slide in from this many px below. */
  rise?: number;
}

const TONES = {
  flag: { background: color.flag, color: color.flagInk },
  ink: { background: color.ink, color: color.paper },
  paper: { background: color.paper, color: color.ink },
  yes: { background: color.yes, color: color.card },
  no: { background: color.no, color: color.card },
  soft: { background: "transparent", color: color.boardSoft },
} as const;

/** A small uppercase tag, the page's status chip, that springs in. */
export function Label({ children, at, tone = "flag", size = 28, style, rise = 24 }: LabelProps) {
  const frame = useCurrentFrame();
  const t = enter(frame, at, snappy);
  return (
    <div
      style={{
        display: "inline-block",
        padding: tone === "soft" ? 0 : `${size * 0.18}px ${size * 0.45}px`,
        fontFamily: font.text,
        fontWeight: 600,
        fontSize: size,
        letterSpacing: "0.1em",
        textTransform: "uppercase",
        opacity: interpolate(t, [0, 0.4], [0, 1], { extrapolateRight: "clamp" }),
        transform: `translateY(${(1 - t) * rise}px)`,
        ...TONES[tone],
        ...style,
      }}
    >
      {children}
    </div>
  );
}
