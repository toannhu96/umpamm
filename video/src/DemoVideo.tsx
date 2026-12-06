import { Audio } from "@remotion/media";
import type { ComponentType } from "react";
import { AbsoluteFill, Sequence, interpolate, staticFile } from "remotion";

import { Captions } from "./components/Captions";
import { SoundEffects, type SoundCue } from "./components/SoundEffects";
import { Wipe } from "./components/Wipe";
import { BadCase } from "./scenes/BadCase";
import { Close } from "./scenes/Close";
import { ColdOpen } from "./scenes/ColdOpen";
import { DemoScene } from "./scenes/DemoScene";
import { How } from "./scenes/How";
import { Problem } from "./scenes/Problem";
import { RealNight } from "./scenes/RealNight";
import { Reveal } from "./scenes/Reveal";
import { FPS } from "./theme";
import { cue, sceneOf, timeline } from "./timeline";

const SCENES: Record<string, ComponentType> = {
  cold: ColdOpen,
  problem: Problem,
  reveal: Reveal,
  how: How,
  demo: DemoScene,
  real: RealNight,
  bad: BadCase,
  close: Close,
};

/** ElevenLabs music bed, generated for this video. */
const HAS_MUSIC = true;
const MUSIC_VOLUME = 0.11;
const MUSIC_UNDER_VOICE = 0.055;
const frames = (ms: number): number => Math.round((ms / 1000) * FPS);

/** Music sits lower while someone is talking and lifts in the gaps and on the end card. */
function musicVolume(frame: number): number {
  const ms = (frame / FPS) * 1000;
  const speaking = timeline.words.some((word) => ms >= word.startMs - 250 && ms <= word.endMs + 250);
  const fadeIn = interpolate(frame, [0, FPS], [0, 1], { extrapolateRight: "clamp" });
  const total = frames(timeline.durationMs);
  const fadeOut = interpolate(frame, [total - 2 * FPS, total], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (speaking ? MUSIC_UNDER_VOICE : MUSIC_VOLUME) * fadeIn * fadeOut;
}

const at = (scene: string, word: string, occurrence = 1, offset = 0): number =>
  sceneOf(scene).startMs / 1000 + cue(scene, word, occurrence) + offset;

const THUD = 0.5;
const CLICK = 0.35;
const WHOOSH = 0.22;

function soundCues(endCardCut: number): SoundCue[] {
  const thuds = [
    at("cold", "settled"),
    at("problem", "One"),
    at("problem", "no"),
    at("problem", "no", 2),
    at("reveal", "Umpamm.", 1, -0.15),
    at("bad", "overturned"),
    endCardCut + 0.05,
  ].map((time) => ({ file: "thud" as const, at: time + 0.08, volume: THUD }));
  const clicks = [
    at("demo", "connect", 1, 0.05),
    at("demo", "buy", 1, 0.9),
    at("demo", "I", 3, -0.1),
    at("demo", "claim", 1, 0.35),
  ].map((time) => ({ file: "click" as const, at: time, volume: CLICK }));
  const whooshes = [...timeline.scenes.slice(1).map((scene) => scene.startMs / 1000), endCardCut].map((time) => ({
    file: "whoosh" as const,
    at: time - 0.35,
    volume: WHOOSH,
  }));
  return [...thuds, ...clicks, ...whooshes];
}

export function DemoVideo() {
  const closeStart = sceneOf("close").startMs / 1000;
  const endCardCut = closeStart + cue("close", "Umpamm.") - 0.3;
  return (
    <AbsoluteFill style={{ background: "#1d2540" }}>
      {timeline.scenes.map((scene) => {
        const Scene = SCENES[scene.id];
        return (
          <Sequence key={scene.id} from={frames(scene.startMs)} durationInFrames={frames(scene.endMs - scene.startMs)} premountFor={FPS}>
            <Scene />
          </Sequence>
        );
      })}
      {timeline.scenes.slice(1).map((scene) => (
        <Wipe key={`wipe-${scene.id}`} atSeconds={scene.startMs / 1000} />
      ))}
      <Wipe atSeconds={endCardCut} />
      <Captions tone={() => "dark"} />
      <Audio src={staticFile(timeline.voiceFile)} />
      <SoundEffects cues={soundCues(endCardCut)} />
      {HAS_MUSIC && <Audio src={staticFile("audio/music.mp3")} volume={musicVolume} />}
    </AbsoluteFill>
  );
}

