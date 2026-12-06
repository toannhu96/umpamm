import { useCurrentFrame } from "remotion";

import { color, font, FPS } from "../theme";
import { timeline, type Word } from "../timeline";

const MAX_WORDS_PER_PAGE = 9;
const MAX_GAP_MS = 650;
const MIN_WORDS_BEFORE_COMMA_BREAK = 5;

/** Groups words into short pages, breaking on long pauses and sentence ends. */
function paginate(words: Word[]): Word[][] {
  const pages: Word[][] = [];
  let page: Word[] = [];
  words.forEach((word, index) => {
    const previous = words[index - 1];
    const pause = previous ? word.startMs - previous.endMs : 0;
    const sentenceEnded = previous ? /[.!?]$/.test(previous.text) : false;
    const clauseEnded = previous ? /[,:;]$/.test(previous.text) && page.length >= MIN_WORDS_BEFORE_COMMA_BREAK : false;
    if (page.length > 0 && (page.length >= MAX_WORDS_PER_PAGE || pause > MAX_GAP_MS || sentenceEnded || clauseEnded)) {
      pages.push(page);
      page = [];
    }
    page.push(word);
  });
  if (page.length > 0) pages.push(page);
  return pages;
}

const PAGES = paginate(timeline.words);
const LINGER_MS = 400;
/** Longest a single word may hold its page, so captions clear during pauses. */
const MAX_WORD_MS = 900;

interface CaptionsProps {
  /** Dark scenes get light text; paper scenes get ink text. */
  tone: (ms: number) => "dark" | "light";
}

/** Burned-in captions; the word being spoken is highlighted. */
export function Captions({ tone }: CaptionsProps) {
  const frame = useCurrentFrame();
  const ms = (frame / FPS) * 1000;
  const page = PAGES.find((candidate, index) => {
    const last = candidate[candidate.length - 1];
    const end = Math.min(Math.min(last.endMs, last.startMs + MAX_WORD_MS) + LINGER_MS, PAGES[index + 1]?.[0].startMs ?? Infinity);
    return ms >= candidate[0].startMs - 80 && ms < end;
  });
  if (!page) return null;
  const isDark = tone(ms) === "dark";
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 64, display: "flex", justifyContent: "center", pointerEvents: "none" }}>
      <div
        style={{
          maxWidth: 1300,
          padding: "14px 28px",
          borderRadius: 8,
          background: isDark ? "rgba(10,14,28,0.72)" : "rgba(27,34,54,0.88)",
          fontFamily: font.text,
          fontWeight: 600,
          fontSize: 42,
          lineHeight: 1.25,
          textAlign: "center",
          color: color.boardText,
        }}
      >
        {page.map((word, index) => {
          // Exactly one word is lit: the latest one to have started.
          const next = page[index + 1];
          const isNow = ms >= word.startMs && (!next || ms < next.startMs) && ms < word.endMs + 400;
          return (
            <span key={`${word.startMs}-${index}`} style={{ color: isNow ? color.flag : undefined }}>
              {index > 0 ? " " : ""}
              {word.text}
            </span>
          );
        })}
      </div>
    </div>
  );
}
