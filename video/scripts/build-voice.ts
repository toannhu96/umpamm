/**
 * Builds the final voice track and its timeline from the chosen ElevenLabs
 * take and its Whisper word timings:
 *
 *   1. finds silences in the take,
 *   2. cuts at sentence ends inside those silences and inserts extra pauses
 *      (short within a scene, longer between scenes) so the pace breathes,
 *   3. aligns the written script (what captions show) to the spoken words,
 *   4. writes voice.mp3 and timeline.json for the Remotion composition.
 *
 * Run: pnpm video:voice
 */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const VOICE_DIR = join(__dirname, "..", "public", "voice");
const TAKE = join(VOICE_DIR, "take-a.mp3");
const TAKE_WORDS = join(VOICE_DIR, "take-a.json");
const OUT_AUDIO = join(VOICE_DIR, "voice.mp3");
const OUT_TIMELINE = join(VOICE_DIR, "timeline.json");

const LEAD_IN_MS = 700;
const SENTENCE_PAUSE_MS = 260;
/** Seconds the end card holds after the last word. */
const END_HOLD_MS = 5200;
/** Visuals of a scene start this long before its first word. */
const SCENE_LEAD_MS = 450;

interface SceneScript {
  id: string;
  /** Written form, as captions show it. Must follow the take word for word. */
  text: string;
  /** Pause after the scene's last word, before the next scene. */
  gapAfterMs: number;
  /** Extra pause after sentences starting with these words (to let visuals land). */
  holds?: Record<string, number>;
}

const SCENES: SceneScript[] = [
  {
    id: "cold",
    text: "Last night, Ottawa beat Tampa Bay 4–0. Then a prediction market on Solana settled itself. No one picked the winner.",
    gapAfterMs: 1100,
    holds: { Last: 500, Then: 300 },
  },
  {
    id: "problem",
    text: "On pm-AMM today, whoever creates a market also settles it. One key, no delay, no appeal. If they pick the wrong winner, the money goes with it.",
    gapAfterMs: 1000,
    holds: { One: 400 },
  },
  {
    id: "reveal",
    text: "So I built Umpamm. Create your market through it, and that key is gone. The market answers to a program address that nobody holds a key for. The AMM itself doesn't change.",
    gapAfterMs: 2000,
    holds: { So: 350, The: 250 },
  },
  {
    id: "how",
    text: "After the game, three bots check three sports feeds. Each one posts the result with a small bond. When two agree, a challenge window opens. Anyone can dispute, a council rules, and whoever was wrong loses their bond.",
    gapAfterMs: 1100,
    holds: { When: 300 },
  },
  {
    id: "demo",
    text: "Here's the live page, on devnet, with test dollars. Every market shows its reporters and its council. For this demo, I use a game that already ended, so it settles in minutes. I connect a test wallet and buy the Sharks for 10 dollars. Two bots report. The window runs out. Anyone can press settle. I do, and claim 19 dollars.",
    gapAfterMs: 1900,
    holds: { "Here's": 500, Every: 900, I: 1100, Two: 700, The: 600, Anyone: 300 },
  },
  {
    id: "real",
    text: "On three real games, a bot pressed it instead. Two feeds agreed on each one. The third didn't list the games, so its bot didn't report.",
    gapAfterMs: 1000,
    holds: { On: 400, Two: 300 },
  },
  {
    id: "bad",
    text: "I also tested the bad case on devnet. Two wrong reports, one challenge. The council overturned them, and the challenger took their bonds.",
    gapAfterMs: 1100,
    holds: { Two: 300 },
  },
  {
    id: "close",
    text: "Today, you still trust named reporters, a council, and an upgrade key. Open reporters and an audit come next. Umpamm. The final score settles it, not the market's creator. Try it yourself.",
    gapAfterMs: 0,
    holds: { Open: 500, Umpamm: 400, The: 350 },
  },
];

interface Spoken {
  text: string;
  fromMs: number;
  toMs: number;
}

interface Silence {
  startMs: number;
  endMs: number;
}

const normalize = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]/g, "");

function readSpoken(): Spoken[] {
  const data = JSON.parse(readFileSync(TAKE_WORDS, "utf8")) as {
    transcription: { text: string; offsets: { from: number; to: number } }[];
  };
  return data.transcription
    .map((segment) => ({ text: segment.text.trim(), fromMs: segment.offsets.from, toMs: segment.offsets.to }))
    .filter((word) => normalize(word.text).length > 0);
}

function detectSilences(): Silence[] {
  const result = spawnSync("ffmpeg", ["-hide_banner", "-i", TAKE, "-af", "silencedetect=noise=-38dB:d=0.12", "-f", "null", "-"], {
    encoding: "utf8",
  });
  const silences: Silence[] = [];
  let start: number | null = null;
  for (const line of result.stderr.split("\n")) {
    const begin = /silence_start: ([\d.]+)/.exec(line);
    const end = /silence_end: ([\d.]+)/.exec(line);
    if (begin) start = Number(begin[1]) * 1000;
    if (end && start !== null) {
      silences.push({ startMs: start, endMs: Number(end[1]) * 1000 });
      start = null;
    }
  }
  return silences;
}

/** Longest common subsequence of normalized tokens: pairs of (written index, spoken index). */
function alignTokens(written: string[], spoken: string[]): Map<number, number> {
  const rows = written.length;
  const cols = spoken.length;
  const table = Array.from({ length: rows + 1 }, () => new Array<number>(cols + 1).fill(0));
  for (let i = rows - 1; i >= 0; i -= 1) {
    for (let j = cols - 1; j >= 0; j -= 1) {
      table[i][j] = written[i] === spoken[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const pairs = new Map<number, number>();
  let i = 0;
  let j = 0;
  while (i < rows && j < cols) {
    if (written[i] === spoken[j]) {
      pairs.set(i, j);
      i += 1;
      j += 1;
    } else if (table[i + 1][j] >= table[i][j + 1]) i += 1;
    else j += 1;
  }
  return pairs;
}

interface WrittenWord {
  text: string;
  scene: number;
  sentenceStart: boolean;
  sentenceEnd: boolean;
  fromMs: number;
  toMs: number;
}

/** Gives every written word a time in the original take. */
function timeWrittenWords(spoken: Spoken[]): WrittenWord[] {
  const words: WrittenWord[] = [];
  SCENES.forEach((scene, sceneIndex) => {
    const tokens = scene.text.split(/\s+/);
    tokens.forEach((text, index) => {
      words.push({
        text,
        scene: sceneIndex,
        sentenceStart: index === 0 || /[.!?]$/.test(tokens[index - 1]),
        sentenceEnd: /[.!?]$/.test(text),
        fromMs: NaN,
        toMs: NaN,
      });
    });
  });
  const pairs = alignTokens(words.map((word) => normalize(word.text)), spoken.map((word) => normalize(word.text)));
  const unmatched = words.length - pairs.size;
  process.stdout.write(`aligned ${pairs.size} of ${words.length} written words (${unmatched} interpolated)\n`);
  if (unmatched > 12) throw new Error("The take does not follow the script closely enough");

  pairs.forEach((spokenIndex, writtenIndex) => {
    words[writtenIndex].fromMs = spoken[spokenIndex].fromMs;
    words[writtenIndex].toMs = spoken[spokenIndex].toMs;
  });
  // Unmatched words share the time between their matched neighbours.
  for (let index = 0; index < words.length; index += 1) {
    if (!Number.isNaN(words[index].fromMs)) continue;
    let end = index;
    while (end < words.length && Number.isNaN(words[end].fromMs)) end += 1;
    const from = index > 0 ? words[index - 1].toMs : 0;
    const to = end < words.length ? words[end].fromMs : spoken[spoken.length - 1].toMs;
    const step = (to - from) / (end - index);
    for (let k = index; k < end; k += 1) {
      words[k].fromMs = from + step * (k - index);
      words[k].toMs = from + step * (k - index + 1);
    }
    index = end - 1;
  }
  return words;
}

/** Where to cut after a word: inside the silence that follows it, if there is one. */
function cutAfter(word: WrittenWord, silences: Silence[]): number {
  const silence = silences.find((candidate) => candidate.endMs > word.toMs - 250 && candidate.startMs < word.toMs + 400);
  return silence ? (silence.startMs + silence.endMs) / 2 : word.toMs;
}

interface Piece {
  fromMs: number;
  toMs: number;
  pauseAfterMs: number;
}

function main(): void {
  const spoken = readSpoken();
  const silences = detectSilences();
  const words = timeWrittenWords(spoken);
  const takeEndMs = spoken[spoken.length - 1].toMs + 300;

  // Cut the take at every sentence end, with the pause each break needs.
  const pieces: Piece[] = [];
  let pieceStart = 0;
  words.forEach((word, index) => {
    const next = words[index + 1];
    if (!word.sentenceEnd) return;
    const isSceneEnd = !next || next.scene !== word.scene;
    const scene = SCENES[word.scene];
    const sentenceFirst = words.slice(0, index + 1).reverse().find((candidate) => candidate.sentenceStart)!;
    const hold = scene.holds?.[sentenceFirst.text.replace(/[^\w']/g, "")] ?? 0;
    const cut = next ? cutAfter(word, silences) : takeEndMs;
    pieces.push({ fromMs: pieceStart, toMs: cut, pauseAfterMs: (isSceneEnd ? scene.gapAfterMs : SENTENCE_PAUSE_MS) + hold });
    pieceStart = cut;
  });

  // Map times in the take to times in the new track.
  const shift = (ms: number): number => {
    let offset = LEAD_IN_MS;
    for (const piece of pieces) {
      if (ms < piece.toMs || piece === pieces[pieces.length - 1]) return ms + offset;
      offset += piece.pauseAfterMs;
    }
    return ms + offset;
  };

  const filters: string[] = [];
  const labels: string[] = [];
  filters.push(`anullsrc=r=44100:cl=mono,atrim=duration=${LEAD_IN_MS / 1000}[lead]`);
  labels.push("[lead]");
  pieces.forEach((piece, index) => {
    filters.push(`[0:a]atrim=start=${piece.fromMs / 1000}:end=${piece.toMs / 1000},asetpts=PTS-STARTPTS,aresample=44100,aformat=channel_layouts=mono[p${index}]`);
    labels.push(`[p${index}]`);
    if (piece.pauseAfterMs > 0) {
      filters.push(`anullsrc=r=44100:cl=mono,atrim=duration=${piece.pauseAfterMs / 1000}[s${index}]`);
      labels.push(`[s${index}]`);
    }
  });
  filters.push(`${labels.join("")}concat=n=${labels.length}:v=0:a=1,loudnorm=I=-16:TP=-1.5:LRA=11[out]`);
  const ffmpeg = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", TAKE, "-filter_complex", filters.join(";"), "-map", "[out]", "-ar", "44100", "-b:a", "192k", OUT_AUDIO], {
    encoding: "utf8",
  });
  if (ffmpeg.status !== 0) throw new Error(`ffmpeg failed: ${ffmpeg.stderr}`);

  const probe = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", OUT_AUDIO], { encoding: "utf8" });
  const voiceMs = Math.round(Number(probe.stdout.trim()) * 1000);
  const timedWords = words.map((word) => ({ text: word.text, startMs: Math.round(shift(word.fromMs)), endMs: Math.round(shift(word.toMs - 1) + 1) }));
  const scenes = SCENES.map((scene, index) => {
    const firstWord = words.findIndex((word) => word.scene === index);
    return { id: scene.id, firstWord, startMs: Math.max(0, timedWords[firstWord].startMs - SCENE_LEAD_MS), endMs: 0 };
  });
  scenes[0].startMs = 0;
  scenes.forEach((scene, index) => {
    scene.endMs = index + 1 < scenes.length ? scenes[index + 1].startMs : voiceMs + END_HOLD_MS;
  });

  writeFileSync(
    OUT_TIMELINE,
    `${JSON.stringify({ voiceFile: "voice/voice.mp3", durationMs: voiceMs + END_HOLD_MS, words: timedWords, scenes }, null, 1)}\n`,
  );
  process.stdout.write(`voice ${(voiceMs / 1000).toFixed(2)} s, video ${((voiceMs + END_HOLD_MS) / 1000).toFixed(2)} s\n`);
  scenes.forEach((scene) => process.stdout.write(`  ${scene.id.padEnd(8)} ${(scene.startMs / 1000).toFixed(2)} → ${(scene.endMs / 1000).toFixed(2)} s\n`));
}

main();
