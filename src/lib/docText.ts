/**
 * Mapping between ProseMirror positions and plain-text offsets.
 *
 * Margin note anchors (anchors.ts) are recorded against the document's
 * plain text so that they survive a round trip through markdown, where
 * ProseMirror positions are meaningless. This module is the bridge: it
 * flattens a document to text once, keeping the segment table needed to
 * convert either way.
 *
 * Blocks are separated by a single newline, so the text looks the way the
 * chapter reads rather than the way it is nested.
 */

import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

interface TextSegment {
  /** Offset of this segment's first character in the flattened text */
  textStart: number;
  /** ProseMirror position of that same character */
  pos: number;
  length: number;
}

export interface DocTextIndex {
  text: string;
  segments: TextSegment[];
}

/**
 * Flatten a document to plain text, recording where each run of text came
 * from so positions can be recovered.
 */
export function buildDocTextIndex(doc: ProseMirrorNode): DocTextIndex {
  let text = "";
  const segments: TextSegment[] = [];

  doc.descendants((node, pos) => {
    if (node.isText) {
      const value = node.text ?? "";
      if (value) {
        segments.push({ textStart: text.length, pos, length: value.length });
        text += value;
      }
      return false;
    }
    // Entering a new block starts a new line, but nested blocks (a
    // paragraph inside a blockquote, say) must not stack up newlines
    if (node.isBlock && text.length > 0 && !text.endsWith("\n")) {
      text += "\n";
    }
    return true;
  });

  return { text, segments };
}

/**
 * ProseMirror position for a plain-text offset. Offsets that land between
 * two blocks (on a separator newline) resolve to the end of the preceding
 * segment, so a range never starts inside structure.
 */
export function textOffsetToPos(index: DocTextIndex, offset: number): number {
  const { segments } = index;
  if (segments.length === 0) return 0;

  for (const segment of segments) {
    if (offset < segment.textStart) break;
    if (offset <= segment.textStart + segment.length) {
      return segment.pos + (offset - segment.textStart);
    }
  }

  // Past the last segment, or inside a separator that no segment covers:
  // fall back to the end of the last segment that starts before it
  let fallback = segments[0];
  for (const segment of segments) {
    if (segment.textStart <= offset) fallback = segment;
  }
  return fallback.pos + fallback.length;
}

/** Plain-text offset for a ProseMirror position (inverse of the above) */
export function posToTextOffset(index: DocTextIndex, pos: number): number {
  const { segments } = index;
  if (segments.length === 0) return 0;

  let fallback = 0;
  for (const segment of segments) {
    if (pos < segment.pos) break;
    if (pos <= segment.pos + segment.length) {
      return segment.textStart + (pos - segment.pos);
    }
    fallback = segment.textStart + segment.length;
  }
  return fallback;
}
