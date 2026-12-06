import { Easing, interpolate, spring } from "remotion";

import { FPS, smooth } from "../theme";

/** 0 → 1 spring that starts `delaySeconds` into the current sequence. */
export const enter = (frame: number, delaySeconds = 0, config: object = smooth, durationSeconds?: number): number =>
  spring({
    frame: frame - Math.round(delaySeconds * FPS),
    fps: FPS,
    config,
    durationInFrames: durationSeconds ? Math.round(durationSeconds * FPS) : undefined,
  });

/** Eased 0 → 1 between two times in seconds, clamped. */
export const progress = (frame: number, fromSeconds: number, toSeconds: number, easing = Easing.inOut(Easing.cubic)): number =>
  interpolate(frame, [fromSeconds * FPS, toSeconds * FPS], [0, 1], {
    easing,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

export const mix = (t: number, from: number, to: number): number => from + (to - from) * t;

export const seconds = (s: number): number => Math.round(s * FPS);
