/**
 * Text anchoring for margin notes.
 *
 * A margin note points at a range of the manuscript, but the manuscript
 * itself stays pure markdown — nothing is written into the file to mark the
 * range. Instead each note records the text it was attached to (the quote)
 * plus a little context either side and the offset it sat at. Re-opening a
 * chapter re-resolves that record against the current text: exactly where
 * it was if nothing moved, otherwise the best-matching occurrence of the
 * quote. If the quoted text is gone entirely the note detaches, and the UI
 * lists it separately rather than silently guessing.
 *
 * Offsets here are plain-text offsets into the document's text, not
 * ProseMirror positions; see docText.ts for the mapping between the two.
 */

/** How much text either side of the quote is kept to disambiguate it */
export const CONTEXT_LENGTH = 32;

/** The longest quote worth storing; longer selections are truncated */
export const MAX_QUOTE_LENGTH = 400;

export interface TextAnchor {
  /** The anchored text itself */
  quote: string;
  /** Up to CONTEXT_LENGTH characters immediately before the quote */
  prefix: string;
  /** Up to CONTEXT_LENGTH characters immediately after the quote */
  suffix: string;
  /** Plain-text offset the quote started at when the anchor was written */
  offset: number;
}

export interface ResolvedAnchor {
  /** Plain-text offset the quote starts at now */
  from: number;
  /** Plain-text offset just past the quote */
  to: number;
  /** True when the quote moved, so the stored anchor is worth rewriting */
  shifted: boolean;
}

/**
 * Describe the range [from, to) of `text` as an anchor that can be found
 * again later. Ranges are clamped to the text, and over-long selections
 * keep only their first MAX_QUOTE_LENGTH characters — enough to relocate
 * them without storing a copy of the manuscript.
 */
export function createAnchor(
  text: string,
  from: number,
  to: number,
): TextAnchor {
  const start = Math.max(0, Math.min(from, text.length));
  const end = Math.max(start, Math.min(to, text.length));

  return {
    quote: text.slice(start, end).slice(0, MAX_QUOTE_LENGTH),
    prefix: text.slice(Math.max(0, start - CONTEXT_LENGTH), start),
    suffix: text.slice(end, end + CONTEXT_LENGTH),
    offset: start,
  };
}

/**
 * Find `anchor` in `text`, or null if its quote is no longer there.
 *
 * The recorded offset is tried first, so an untouched document resolves
 * without searching. Otherwise every occurrence of the quote is scored on
 * how much of the recorded context it reproduces, with distance from the
 * old offset breaking ties — which is what keeps a note on *its* paragraph
 * when the same sentence appears twice.
 */
export function resolveAnchor(
  text: string,
  anchor: TextAnchor,
): ResolvedAnchor | null {
  const { quote, offset } = anchor;
  if (!quote) return null;

  if (text.startsWith(quote, offset)) {
    return { from: offset, to: offset + quote.length, shifted: false };
  }

  let best: number | null = null;
  let bestScore = -1;
  let searchFrom = 0;

  for (;;) {
    const found = text.indexOf(quote, searchFrom);
    if (found === -1) break;

    const score = contextScore(text, found, found + quote.length, anchor);
    // Ties go to the candidate nearest where the anchor used to be
    if (
      score > bestScore ||
      (score === bestScore &&
        best !== null &&
        Math.abs(found - offset) < Math.abs(best - offset))
    ) {
      best = found;
      bestScore = score;
    }
    searchFrom = found + 1;
  }

  if (best === null) return null;
  return { from: best, to: best + quote.length, shifted: true };
}

/**
 * How many characters of the anchor's recorded context a candidate
 * reproduces: the shared tail of the prefix plus the shared head of the
 * suffix.
 */
function contextScore(
  text: string,
  start: number,
  end: number,
  anchor: TextAnchor,
): number {
  const beforeCandidate = text.slice(
    Math.max(0, start - CONTEXT_LENGTH),
    start,
  );
  const afterCandidate = text.slice(end, end + CONTEXT_LENGTH);
  return (
    sharedTailLength(beforeCandidate, anchor.prefix) +
    sharedHeadLength(afterCandidate, anchor.suffix)
  );
}

function sharedTailLength(a: string, b: string): number {
  const max = Math.min(a.length, b.length);
  let shared = 0;
  while (
    shared < max &&
    a[a.length - 1 - shared] === b[b.length - 1 - shared]
  ) {
    shared++;
  }
  return shared;
}

function sharedHeadLength(a: string, b: string): number {
  const max = Math.min(a.length, b.length);
  let shared = 0;
  while (shared < max && a[shared] === b[shared]) {
    shared++;
  }
  return shared;
}
