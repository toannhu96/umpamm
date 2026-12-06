import { Audio } from "@remotion/media";
import { Sequence, staticFile } from "remotion";

import { FPS } from "../theme";

export interface SoundCue {
  file: "thud" | "click" | "whoosh";
  /** Seconds from the start of the video. */
  at: number;
  volume: number;
}

/** Short, quiet effects placed on the animation cues they belong to. */
export function SoundEffects({ cues }: { cues: SoundCue[] }) {
  return (
    <>
      {cues.map((sound) => (
        <Sequence key={`${sound.file}-${sound.at}`} from={Math.max(0, Math.round(sound.at * FPS))} durationInFrames={FPS} layout="none">
          <Audio src={staticFile(`audio/${sound.file}.wav`)} volume={sound.volume} />
        </Sequence>
      ))}
    </>
  );
}
