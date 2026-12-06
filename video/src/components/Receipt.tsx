import { useCurrentFrame } from "remotion";

import { color, font } from "../theme";
import { seconds } from "./motion";

interface ReceiptLine {
  text: string;
  /** Seconds from the start of the sequence when this line starts typing. */
  at: number;
  tone?: "ink" | "yes" | "no";
  /** Characters per second; defaults to a steady typing speed. */
  cps?: number;
}

interface ReceiptProps {
  title: string;
  lines: ReceiptLine[];
  width?: number;
}

const CHARS_PER_SECOND = 45;

/** A printed receipt whose lines type out one after another. */
export function Receipt({ title, lines, width = 760 }: ReceiptProps) {
  const frame = useCurrentFrame();
  return (
    <div
      style={{
        width,
        padding: "40px 48px 56px",
        background: color.card,
        boxShadow: "0 30px 70px -30px rgba(10,14,28,0.6)",
        fontFamily: font.mono,
        fontSize: 30,
        color: color.ink,
        clipPath: "polygon(0 0, 100% 0, 100% 97%, 96% 100%, 92% 97%, 88% 100%, 84% 97%, 80% 100%, 76% 97%, 72% 100%, 68% 97%, 64% 100%, 60% 97%, 56% 100%, 52% 97%, 48% 100%, 44% 97%, 40% 100%, 36% 97%, 32% 100%, 28% 97%, 24% 100%, 20% 97%, 16% 100%, 12% 97%, 8% 100%, 4% 97%, 0 100%)",
      }}
    >
      <div style={{ fontFamily: font.display, fontWeight: 700, fontSize: 34, letterSpacing: "0.12em", paddingBottom: 18, marginBottom: 18, borderBottom: `3px dashed ${color.rule}` }}>
        {title}
      </div>
      {lines.map((line) => {
        const typed = Math.max(0, Math.floor(((frame - seconds(line.at)) / 30) * (line.cps ?? CHARS_PER_SECOND)));
        const palette = line.tone === "yes" ? color.yes : line.tone === "no" ? color.no : color.ink;
        return (
          <div key={line.text} style={{ minHeight: 46, color: palette, whiteSpace: "pre" }}>
            {line.text.slice(0, typed)}
          </div>
        );
      })}
    </div>
  );
}
