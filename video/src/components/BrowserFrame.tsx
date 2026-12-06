import type { ReactNode } from "react";

import { color, font } from "../theme";

interface BrowserFrameProps {
  url: string;
  width: number;
  height: number;
  children: ReactNode;
}

const BAR = 52;

/** A plain browser window so recordings read as the real, public page. */
export function BrowserFrame({ url, width, height, children }: BrowserFrameProps) {
  return (
    <div
      style={{
        width,
        height,
        borderRadius: 14,
        overflow: "hidden",
        background: color.card,
        boxShadow: "0 40px 90px -30px rgba(10,14,28,0.65), 0 0 0 1px rgba(27,34,54,0.18)",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div style={{ height: BAR, flex: "none", display: "flex", alignItems: "center", gap: 18, padding: "0 20px", background: "#ece6d8", borderBottom: `1px solid ${color.rule}` }}>
        <div style={{ display: "flex", gap: 9 }}>
          {["#e0675a", "#e6b84a", "#5fb565"].map((dot) => (
            <span key={dot} style={{ width: 14, height: 14, borderRadius: 7, background: dot }} />
          ))}
        </div>
        <div style={{ flex: 1, height: 32, borderRadius: 8, background: color.card, display: "flex", alignItems: "center", gap: 10, padding: "0 16px", fontFamily: font.text, fontSize: 19, color: color.inkSoft }}>
          <svg width="14" height="16" viewBox="0 0 14 16"><path d="M3 7V5a4 4 0 0 1 8 0v2h1v8H2V7h1zm2 0h4V5a2 2 0 0 0-4 0v2z" fill={color.inkSoft} /></svg>
          <span style={{ color: color.ink, fontWeight: 500 }}>{url}</span>
        </div>
      </div>
      <div style={{ position: "relative", flex: 1, overflow: "hidden" }}>{children}</div>
    </div>
  );
}
