/**
 * Word timings for the voice-over, produced by `video/scripts/align.ts` from
 * the ElevenLabs transcription of the chosen take. Scenes start on their
 * first word, and on-screen beats are cued to the words they illustrate.
 */
import data from "../public/voice/timeline.json";

export interface Word {
  /** Written form, as shown in captions. */
  text: string;
  startMs: number;
  endMs: number;
}

export interface SceneTiming {
  id: string;
  /** Index of the scene's first word in `words`. */
  firstWord: number;
  startMs: number;
  endMs: number;
}

export interface Timeline {
  voiceFile: string;
  durationMs: number;
  words: Word[];
  scenes: SceneTiming[];
}

export const timeline = data as Timeline;

export function sceneOf(id: string): SceneTiming {
  const scene = timeline.scenes.find((candidate) => candidate.id === id);
  if (!scene) throw new Error(`No scene "${id}" in the timeline`);
  return scene;
}

const normalize = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * Seconds from the start of scene `id` to the `occurrence`-th word in that
 * scene matching `word`. Beats stay in sync if the voice is re-recorded.
 */
export function cue(id: string, word: string, occurrence = 1): number {
  const scene = sceneOf(id);
  const target = normalize(word);
  let seen = 0;
  for (const entry of timeline.words) {
    if (entry.startMs < scene.startMs || entry.startMs >= scene.endMs) continue;
    if (normalize(entry.text) === target && ++seen === occurrence) {
      return (entry.startMs - scene.startMs) / 1000;
    }
  }
  throw new Error(`Word "${word}" (#${occurrence}) not found in scene "${id}"`);
}
