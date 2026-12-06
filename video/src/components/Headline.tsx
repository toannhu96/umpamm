import type { CSSProperties } from "react";
import { interpolate, useCurrentFrame } from "remotion";

import { color, font, smooth } from "../theme";
import { enter } from "./motion";

interface HeadlineProps {
  text: string;
  at: number;
  size?: number;
  tone?: string;
  /** Seconds between words. */
  stagger?: number;
  style?: CSSProperties;
}

/** Condensed uppercase headline whose words rise into place one by one. */
export function Headline({ text, at, size = 120, tone = color.ink, stagger = 0.07, style }: HeadlineProps) {
  const frame = useCurrentFrame();
  return (
    <div style={{ fontFamily: font.display, fontWeight: 700, fontSize: size, lineHeight: 0.92, textTransform: "uppercase", color: tone, ...style }}>
      {text.split(" ").map((word, index) => {
        const t = enter(frame, at + index * stagger, smooth);
        return (
          <span key={`${word}-${index}`} style={{ display: "inline-block", overflow: "hidden", verticalAlign: "top", marginRight: size * 0.22 }}>
            <span style={{ display: "inline-block", transform: `translateY(${(1 - t) * 105}%)`, opacity: interpolate(t, [0, 0.3], [0, 1], { extrapolateRight: "clamp" }) }}>
              {word}
            </span>
          </span>
        );
      })}
    </div>
  );
}
