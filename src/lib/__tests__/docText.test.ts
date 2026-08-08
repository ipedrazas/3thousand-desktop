import { describe, it, expect } from "vitest";
import { getSchema } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import {
  DOMParser as ProseMirrorDOMParser,
  type Node as ProseMirrorNode,
} from "@tiptap/pm/model";
import {
  buildDocTextIndex,
  textOffsetToPos,
  posToTextOffset,
} from "../docText";

const schema = getSchema([StarterKit]);

/** Parse HTML into a document the way the editor loads chapter content */
function doc(html: string): ProseMirrorNode {
  const container = document.createElement("div");
  container.innerHTML = html;
  return ProseMirrorDOMParser.fromSchema(schema).parse(container);
}

describe("buildDocTextIndex", () => {
  it("flattens paragraphs with one newline between them", () => {
    const { text } = buildDocTextIndex(doc("<p>First line.</p><p>Second.</p>"));
    expect(text).toBe("First line.\nSecond.");
  });

  it("does not stack newlines for nested blocks", () => {
    const { text } = buildDocTextIndex(
      doc("<p>Before.</p><blockquote><p>Quoted.</p></blockquote>"),
    );
    expect(text).toBe("Before.\nQuoted.");
  });

  it("joins runs split by inline marks", () => {
    const { text } = buildDocTextIndex(
      doc("<p>Alice met <strong>the tall man</strong> at dawn.</p>"),
    );
    expect(text).toBe("Alice met the tall man at dawn.");
  });

  it("keeps list items on their own lines", () => {
    const { text } = buildDocTextIndex(
      doc("<ul><li>one</li><li>two</li></ul>"),
    );
    expect(text).toBe("one\ntwo");
  });

  it("returns empty text for an empty document", () => {
    const index = buildDocTextIndex(doc("<p></p>"));
    expect(index.text).toBe("");
    expect(index.segments).toEqual([]);
  });
});

describe("position mapping", () => {
  it("round-trips every offset in a multi-paragraph document", () => {
    const index = buildDocTextIndex(
      doc("<p>Alice met <strong>the tall man</strong>.</p><p>She left.</p>"),
    );

    for (let offset = 0; offset <= index.text.length; offset++) {
      // Separator newlines have no position of their own; everything else
      // must survive the round trip exactly
      if (index.text[offset] === "\n") continue;
      expect(posToTextOffset(index, textOffsetToPos(index, offset))).toBe(
        offset,
      );
    }
  });

  it("maps a range back to the text it covers", () => {
    const index = buildDocTextIndex(
      doc("<p>Alice met the tall man at dawn.</p><p>She said nothing.</p>"),
    );
    const start = index.text.indexOf("the tall man");
    const from = textOffsetToPos(index, start);
    const to = textOffsetToPos(index, start + "the tall man".length);

    expect(to - from).toBe("the tall man".length);
    expect(posToTextOffset(index, from)).toBe(start);
  });

  it("maps across a block boundary", () => {
    const index = buildDocTextIndex(doc("<p>First.</p><p>Second.</p>"));
    const secondStart = index.text.indexOf("Second.");
    const pos = textOffsetToPos(index, secondStart);

    expect(posToTextOffset(index, pos)).toBe(secondStart);
  });

  it("clamps offsets past the end of the text", () => {
    const index = buildDocTextIndex(doc("<p>Short.</p>"));
    const pos = textOffsetToPos(index, 9999);
    expect(posToTextOffset(index, pos)).toBe(index.text.length);
  });

  it("handles an empty document without throwing", () => {
    const index = buildDocTextIndex(doc("<p></p>"));
    expect(textOffsetToPos(index, 0)).toBe(0);
    expect(posToTextOffset(index, 0)).toBe(0);
  });
});
