import type { ReactNode } from "react";
import { interpolate, useCurrentFrame } from "remotion";

import { color, font, stamp } from "../theme";
import { enter, seconds } from "./motion";

interface StampProps {
  children: ReactNode;
  at: number;
  tone?: "no" | "yes" | "ink" | "flag";
  rotate?: number;
  size?: number;
}

const TONES = {
  no: { border: color.no, text: color.no, fill: "rgba(180,71,47,0.06)" },
  yes: { border: color.yes, text: color.yes, fill: "rgba(47,122,74,0.08)" },
  ink: { border: color.ink, text: color.ink, fill: "transparent" },
  flag: { border: color.flag, text: color.flag, fill: "rgba(232,195,90,0.08)" },
} as const;

/** A rubber stamp that slams down, with a two-frame shake on impact. */
export function Stamp({ children, at, tone = "no", rotate = -6, size = 64 }: StampProps) {
  const frame = useCurrentFrame();
  const hit = enter(frame, at, stamp);
  const impact = frame - seconds(at) - 4;
  const shake = impact >= 0 && impact < 3 ? (impact % 2 === 0 ? 4 : -4) : 0;
  const palette = TONES[tone];
  return (
    <div
      style={{
        display: "inline-block",
        padding: `${size * 0.12}px ${size * 0.35}px`,
        border: `${Math.max(4, size * 0.08)}px solid ${palette.border}`,
        borderRadius: 6,
        background: palette.fill,
        color: palette.text,
        fontFamily: font.display,
        fontWeight: 700,
        fontSize: size,
        letterSpacing: "0.06em",
        lineHeight: 1,
        textTransform: "uppercase",
        opacity: interpolate(hit, [0, 0.15], [0, 1], { extrapolateRight: "clamp" }),
        transform: `translate(${shake}px, ${-shake / 2}px) rotate(${rotate}deg) scale(${interpolate(hit, [0, 1], [2.4, 1])})`,
      }}
    >
      {children}
    </div>
  );
}
