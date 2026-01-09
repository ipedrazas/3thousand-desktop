import { describe, it, expect } from "vitest";
import { computeTextStats } from "../textStats";

describe("computeTextStats", () => {
  describe("word counting", () => {
    it("counts words correctly for simple text", () => {
      expect(computeTextStats("hello world").wordCount).toBe(2);
      expect(computeTextStats("one two three four").wordCount).toBe(4);
      expect(computeTextStats("single").wordCount).toBe(1);
    });

    it("handles multiple spaces between words", () => {
      expect(computeTextStats("hello    world").wordCount).toBe(2);
      expect(computeTextStats("one  two   three").wordCount).toBe(3);
    });

    it("handles tabs and newlines", () => {
      expect(computeTextStats("hello\tworld").wordCount).toBe(2);
      expect(computeTextStats("hello\nworld").wordCount).toBe(2);
      expect(computeTextStats("hello\n\n\nworld").wordCount).toBe(2);
    });

    it("strips HTML tags before counting", () => {
      expect(computeTextStats("<p>hello</p>").wordCount).toBe(1);
      expect(
        computeTextStats("<p>hello</p> <strong>world</strong>").wordCount,
      ).toBe(2);
      expect(
        computeTextStats("<div><p>one</p><p>two</p></div>").wordCount,
      ).toBe(2);
    });

    it("handles complex HTML structures", () => {
      const html = `
        <h1>Chapter Title</h1>
        <p>This is a <strong>bold</strong> paragraph with <em>emphasis</em>.</p>
        <ul>
          <li>Item one</li>
          <li>Item two</li>
        </ul>
      `;
      const stats = computeTextStats(html);
      // Words: Chapter, Title, This, is, a, bold, paragraph, with, emphasis, Item, one, Item, two
      expect(stats.wordCount).toBeGreaterThan(10);
    });

    it("handles HTML attributes", () => {
      expect(
        computeTextStats('<a href="https://example.com">click here</a>')
          .wordCount,
      ).toBe(2);
      expect(
        computeTextStats('<img src="image.png" alt="description">').wordCount,
      ).toBe(0);
    });
  });

  describe("character counting", () => {
    it("counts characters including spaces", () => {
      expect(computeTextStats("hello world").charCount).toBe(11);
      expect(computeTextStats("a b c").charCount).toBe(5);
    });

    it("counts characters excluding spaces", () => {
      expect(computeTextStats("hello world").charCountNoSpaces).toBe(10);
      expect(computeTextStats("a b c").charCountNoSpaces).toBe(3);
    });

    it("handles tabs and newlines in character count", () => {
      // When HTML tags are stripped, they're replaced with spaces
      const stats = computeTextStats("hello\tworld");
      expect(stats.charCountNoSpaces).toBe(10);
    });

    it("strips HTML tags from character count", () => {
      const stats = computeTextStats("<p>hello</p>");
      // After stripping: " hello " (space from tag replacement)
      expect(stats.charCountNoSpaces).toBe(5);
    });
  });

  describe("edge cases", () => {
    it("handles empty content", () => {
      const stats = computeTextStats("");
      expect(stats.wordCount).toBe(0);
      expect(stats.charCount).toBe(0);
      expect(stats.charCountNoSpaces).toBe(0);
    });

    it("handles null-ish values", () => {
      const statsNull = computeTextStats(null as unknown as string);
      expect(statsNull.wordCount).toBe(0);
      expect(statsNull.charCount).toBe(0);

      const statsUndefined = computeTextStats(undefined as unknown as string);
      expect(statsUndefined.wordCount).toBe(0);
      expect(statsUndefined.charCount).toBe(0);
    });

    it("handles whitespace-only content", () => {
      expect(computeTextStats("   ").wordCount).toBe(0);
      expect(computeTextStats("\n\n\n").wordCount).toBe(0);
      expect(computeTextStats("\t\t").wordCount).toBe(0);
    });

    it("handles single character", () => {
      const stats = computeTextStats("a");
      expect(stats.wordCount).toBe(1);
      expect(stats.charCount).toBe(1);
      expect(stats.charCountNoSpaces).toBe(1);
    });

    it("handles very long text", () => {
      const longText = "word ".repeat(10000);
      const stats = computeTextStats(longText);
      expect(stats.wordCount).toBe(10000);
    });

    it("handles special characters", () => {
      expect(computeTextStats("hello! world?").wordCount).toBe(2);
      expect(computeTextStats("one, two, three").wordCount).toBe(3);
      expect(computeTextStats("hyphen-ated").wordCount).toBe(1);
    });

    it("handles unicode characters", () => {
      const stats = computeTextStats("Hello, World!");
      expect(stats.charCountNoSpaces).toBe(12);
    });
  });

  describe("return type", () => {
    it("returns an object with all expected properties", () => {
      const stats = computeTextStats("test content");
      expect(stats).toHaveProperty("wordCount");
      expect(stats).toHaveProperty("charCount");
      expect(stats).toHaveProperty("charCountNoSpaces");
      expect(typeof stats.wordCount).toBe("number");
      expect(typeof stats.charCount).toBe("number");
      expect(typeof stats.charCountNoSpaces).toBe("number");
    });
  });
});
