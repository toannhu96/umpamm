import type { CSSProperties } from "react";
import { interpolate, useCurrentFrame } from "remotion";

import { color, font } from "../theme";
import { seconds } from "./motion";

interface FlipDigitsProps {
  /** Final text, e.g. "4" or "OTT". Each character flips on its own tile. */
  value: string;
  /** When the flip starts, in seconds from the start of the sequence. */
  at: number;
  size?: number;
  /** Seconds between neighbouring tiles starting to flip. */
  stagger?: number;
  tone?: "board" | "flag";
  style?: CSSProperties;
}

const GLYPHS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const FLIP_SECONDS = 0.5;
const CYCLES = 6;

/** Stadium-board tiles: each tile rattles through a few glyphs, then lands on its letter. */
export function FlipDigits({ value, at, size = 160, stagger = 0.08, tone = "board", style }: FlipDigitsProps) {
  const frame = useCurrentFrame();
  return (
    <div style={{ display: "flex", gap: size * 0.06, ...style }}>
      {[...value].map((char, index) => {
        const start = seconds(at + index * stagger);
        const local = frame - start;
        const done = local >= seconds(FLIP_SECONDS);
        const step = Math.max(0, Math.floor(interpolate(local, [0, seconds(FLIP_SECONDS)], [0, CYCLES], { extrapolateRight: "clamp" })));
        const target = GLYPHS.indexOf(char);
        const shown = local < 0 ? " " : done || target < 0 ? char : GLYPHS[(target + CYCLES - step + GLYPHS.length) % GLYPHS.length];
        // Each glyph change folds the tile through its middle.
        const phase = local < 0 || done ? 0 : (local % 3) / 3;
        const squash = 1 - Math.sin(phase * Math.PI) * 0.55;
        return (
          <div
            key={index}
            style={{
              position: "relative",
              width: size * 0.66,
              height: size,
              borderRadius: 6,
              background: tone === "flag" ? color.flag : "#121830",
              color: tone === "flag" ? color.flagInk : color.boardText,
              display: "grid",
              placeItems: "center",
              fontFamily: font.display,
              fontWeight: 700,
              fontSize: size * 0.82,
              lineHeight: 1,
              boxShadow: "inset 0 -2px 0 rgba(0,0,0,0.35), 0 10px 30px rgba(0,0,0,0.35)",
              overflow: "hidden",
            }}
          >
            <span style={{ transform: `scaleY(${squash})`, opacity: local < 0 ? 0 : 1 }}>{shown}</span>
            <span style={{ position: "absolute", left: 0, right: 0, top: "50%", height: 2, background: "rgba(0,0,0,0.45)" }} />
          </div>
        );
      })}
    </div>
  );
}
