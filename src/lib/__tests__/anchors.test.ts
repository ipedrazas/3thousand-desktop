import { describe, it, expect } from "vitest";
import {
  createAnchor,
  resolveAnchor,
  CONTEXT_LENGTH,
  MAX_QUOTE_LENGTH,
  type TextAnchor,
} from "../anchors";

const TEXT =
  "Alice met the tall man at dawn. She said nothing. The tall man waited.";
const QUOTE_START = TEXT.indexOf("the tall man");

describe("createAnchor", () => {
  it("captures the quote and its surrounding context", () => {
    const anchor = createAnchor(TEXT, QUOTE_START, QUOTE_START + 12);

    expect(anchor.quote).toBe("the tall man");
    expect(anchor.offset).toBe(QUOTE_START);
    expect(anchor.prefix).toBe("Alice met ");
    expect(anchor.suffix).toBe(" at dawn. She said nothing. The ");
    expect(anchor.suffix).toHaveLength(CONTEXT_LENGTH);
  });

  it("keeps at most CONTEXT_LENGTH characters of context", () => {
    const long = `${"x".repeat(200)}QUOTE${"y".repeat(200)}`;
    const anchor = createAnchor(long, 200, 205);

    expect(anchor.prefix).toHaveLength(CONTEXT_LENGTH);
    expect(anchor.suffix).toHaveLength(CONTEXT_LENGTH);
  });

  it("truncates over-long selections", () => {
    const long = "z".repeat(MAX_QUOTE_LENGTH + 100);
    expect(createAnchor(long, 0, long.length).quote).toHaveLength(
      MAX_QUOTE_LENGTH,
    );
  });

  it("clamps ranges that fall outside the text", () => {
    const anchor = createAnchor("short", 2, 500);
    expect(anchor.quote).toBe("ort");
    expect(anchor.suffix).toBe("");
  });

  it("round-trips through resolveAnchor unchanged", () => {
    const anchor = createAnchor(TEXT, QUOTE_START, QUOTE_START + 12);
    const resolved = resolveAnchor(TEXT, anchor);

    expect(resolved).toEqual({
      from: QUOTE_START,
      to: QUOTE_START + 12,
      shifted: false,
    });
  });
});

describe("resolveAnchor", () => {
  const anchor: TextAnchor = createAnchor(TEXT, QUOTE_START, QUOTE_START + 12);

  /** resolveAnchor, for the cases that are supposed to find something */
  const resolved = (text: string, target: TextAnchor) => {
    const result = resolveAnchor(text, target);
    if (!result) throw new Error("expected the anchor to resolve");
    return result;
  };

  it("resolves without shifting when nothing changed", () => {
    expect(resolved(TEXT, anchor).shifted).toBe(false);
  });

  it("follows the quote when text is inserted before it", () => {
    const edited = `In the morning, ${TEXT}`;
    const result = resolved(edited, anchor);

    expect(edited.slice(result.from, result.to)).toBe("the tall man");
    expect(result.from).toBe(QUOTE_START + "In the morning, ".length);
    expect(result.shifted).toBe(true);
  });

  it("follows the quote when text is deleted before it", () => {
    const edited = TEXT.replace("Alice met ", "");
    const result = resolved(edited, anchor);

    expect(edited.slice(result.from, result.to)).toBe("the tall man");
    expect(result.shifted).toBe(true);
  });

  it("detaches when the quoted text is gone", () => {
    const edited = TEXT.replace("the tall man", "the stranger");
    expect(resolveAnchor(edited, anchor)).toBeNull();
  });

  it("picks the occurrence whose context matches, not the nearest one", () => {
    // Two identical sentences; the anchor belongs to the second
    const doubled = "He waited. She left. He waited. She stayed.";
    const secondWait = doubled.lastIndexOf("He waited.");
    const secondAnchor = createAnchor(
      doubled,
      secondWait,
      secondWait + "He waited.".length,
    );

    // Insert enough text up front that the first occurrence is now nearer
    // to the recorded offset than the real one
    const edited = `${"padding. ".repeat(3)}${doubled}`;
    const result = resolved(edited, secondAnchor);

    expect(result.from).toBe(edited.lastIndexOf("He waited."));
    expect(edited.slice(result.to).startsWith(" She stayed.")).toBe(true);
  });

  it("falls back to the nearest occurrence when context is no help", () => {
    const repeated = "beat. ".repeat(6);
    const second = repeated.indexOf("beat.", repeated.indexOf("beat.") + 1);
    const repeatedAnchor = createAnchor(repeated, second, second + 5);

    const result = resolved(repeated, repeatedAnchor);
    expect(result.from).toBe(second);
    expect(result.shifted).toBe(false);
  });

  it("resolves a quote that moved without any context left", () => {
    const bare: TextAnchor = {
      quote: "the tall man",
      prefix: "",
      suffix: "",
      offset: 999,
    };
    const result = resolved(TEXT, bare);

    expect(result.from).toBe(QUOTE_START);
    expect(result.shifted).toBe(true);
  });

  it("returns null for an empty quote", () => {
    expect(
      resolveAnchor(TEXT, { quote: "", prefix: "", suffix: "", offset: 0 }),
    ).toBeNull();
  });

  it("returns null for empty text", () => {
    expect(resolveAnchor("", anchor)).toBeNull();
  });
});
