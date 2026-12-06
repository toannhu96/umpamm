import { loadFont as loadBarlow } from "@remotion/google-fonts/BarlowCondensed";
import { loadFont as loadPlex } from "@remotion/google-fonts/IBMPlexSans";
import { loadFont as loadMono } from "@remotion/google-fonts/IBMPlexMono";

const barlow = loadBarlow("normal", { weights: ["600", "700"], subsets: ["latin"] });
const plex = loadPlex("normal", { weights: ["400", "500", "600"], subsets: ["latin"] });
const mono = loadMono("normal", { weights: ["500"], subsets: ["latin"] });

/** The live page's "Scoreboard" palette, so the video and product read as one thing. */
export const color = {
  paper: "#f4efe3",
  paperDeep: "#e9e2d2",
  card: "#fcfaf5",
  ink: "#1b2236",
  inkSoft: "#4a5268",
  board: "#1d2540",
  boardText: "#f4efe3",
  boardSoft: "#a9b1c8",
  yes: "#2f7a4a",
  yesTint: "#dcefe1",
  no: "#b4472f",
  noTint: "#f6e1da",
  flag: "#e8c35a",
  flagInk: "#4a3a10",
  rule: "rgba(27, 34, 54, 0.16)",
} as const;

export const font = {
  display: barlow.fontFamily,
  text: plex.fontFamily,
  mono: mono.fontFamily,
} as const;

export const FPS = 30;
export const WIDTH = 1920;
export const HEIGHT = 1080;

/** Spring presets. */
export const smooth = { damping: 200 } as const;
export const snappy = { damping: 20, stiffness: 200 } as const;
export const stamp = { damping: 12, stiffness: 260, mass: 0.6 } as const;
