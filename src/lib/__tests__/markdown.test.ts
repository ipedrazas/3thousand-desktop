import { describe, it, expect } from "vitest";
import { toMarkdown, toHTML, isHTML } from "../markdown";

describe("toMarkdown", () => {
  describe("basic conversions", () => {
    it("converts HTML paragraph to markdown", () => {
      expect(toMarkdown("<p>Hello world</p>")).toBe("Hello world");
    });

    it("converts multiple paragraphs", () => {
      const html = "<p>First paragraph</p><p>Second paragraph</p>";
      const result = toMarkdown(html);
      expect(result).toContain("First paragraph");
      expect(result).toContain("Second paragraph");
    });

    it("converts headings to ATX style", () => {
      expect(toMarkdown("<h1>Title</h1>")).toBe("# Title");
      expect(toMarkdown("<h2>Subtitle</h2>")).toBe("## Subtitle");
      expect(toMarkdown("<h3>Section</h3>")).toBe("### Section");
    });

    it("converts bold text", () => {
      expect(toMarkdown("<strong>bold</strong>")).toBe("**bold**");
      expect(toMarkdown("<b>bold</b>")).toBe("**bold**");
    });

    it("converts italic text", () => {
      expect(toMarkdown("<em>italic</em>")).toBe("*italic*");
      expect(toMarkdown("<i>italic</i>")).toBe("*italic*");
    });

    it("converts unordered lists", () => {
      const html = "<ul><li>Item 1</li><li>Item 2</li></ul>";
      const result = toMarkdown(html);
      // Turndown adds spacing after bullet markers
      expect(result).toContain("-");
      expect(result).toContain("Item 1");
      expect(result).toContain("Item 2");
    });

    it("converts ordered lists", () => {
      const html = "<ol><li>First</li><li>Second</li></ol>";
      const result = toMarkdown(html);
      expect(result).toContain("1.");
      expect(result).toContain("First");
    });

    it("converts blockquotes", () => {
      const html = "<blockquote>A famous quote</blockquote>";
      const result = toMarkdown(html);
      expect(result).toContain("> A famous quote");
    });

    it("converts links", () => {
      const html = '<a href="https://example.com">Click here</a>';
      const result = toMarkdown(html);
      expect(result).toBe("[Click here](https://example.com)");
    });
  });

  describe("edge cases", () => {
    it("returns empty string for empty input", () => {
      expect(toMarkdown("")).toBe("");
    });

    it("returns empty string for whitespace-only input", () => {
      expect(toMarkdown("   ")).toBe("");
      expect(toMarkdown("\n\t")).toBe("");
    });

    it("handles null-ish values gracefully", () => {
      expect(toMarkdown(null as unknown as string)).toBe("");
      expect(toMarkdown(undefined as unknown as string)).toBe("");
    });

    it("handles nested formatting", () => {
      const html = "<p><strong><em>Bold and italic</em></strong></p>";
      const result = toMarkdown(html);
      expect(result).toContain("Bold and italic");
    });
  });
});

describe("toHTML", () => {
  describe("basic conversions", () => {
    it("converts markdown headings to HTML", () => {
      expect(toHTML("# Title")).toContain("<h1>");
      expect(toHTML("# Title")).toContain("Title");
      expect(toHTML("## Subtitle")).toContain("<h2>");
      expect(toHTML("### Section")).toContain("<h3>");
    });

    it("converts paragraphs", () => {
      const result = toHTML("Hello world");
      expect(result).toContain("<p>");
      expect(result).toContain("Hello world");
    });

    it("converts bold text", () => {
      const result = toHTML("**bold text**");
      expect(result).toContain("<strong>");
      expect(result).toContain("bold text");
    });

    it("converts italic text", () => {
      const result = toHTML("*italic text*");
      expect(result).toContain("<em>");
      expect(result).toContain("italic text");
    });

    it("converts unordered lists", () => {
      const markdown = "- Item 1\n- Item 2";
      const result = toHTML(markdown);
      expect(result).toContain("<ul>");
      expect(result).toContain("<li>");
      expect(result).toContain("Item 1");
    });

    it("converts ordered lists", () => {
      const markdown = "1. First\n2. Second";
      const result = toHTML(markdown);
      expect(result).toContain("<ol>");
      expect(result).toContain("<li>");
    });

    it("converts blockquotes", () => {
      const result = toHTML("> A quote");
      expect(result).toContain("<blockquote>");
      expect(result).toContain("A quote");
    });

    it("converts links", () => {
      const result = toHTML("[Click](https://example.com)");
      expect(result).toContain("<a");
      expect(result).toContain('href="https://example.com"');
      expect(result).toContain("Click");
    });

    it("converts line breaks with GFM", () => {
      const result = toHTML("Line 1\nLine 2");
      expect(result).toContain("<br");
    });
  });

  describe("edge cases", () => {
    it("returns empty string for empty input", () => {
      expect(toHTML("")).toBe("");
    });

    it("returns empty string for whitespace-only input", () => {
      expect(toHTML("   ")).toBe("");
      expect(toHTML("\n\t")).toBe("");
    });

    it("handles null-ish values gracefully", () => {
      expect(toHTML(null as unknown as string)).toBe("");
      expect(toHTML(undefined as unknown as string)).toBe("");
    });
  });
});

describe("isHTML", () => {
  describe("detects HTML content", () => {
    it("detects paragraph tags", () => {
      expect(isHTML("<p>text</p>")).toBe(true);
      expect(isHTML("<P>TEXT</P>")).toBe(true);
    });

    it("detects heading tags", () => {
      expect(isHTML("<h1>heading</h1>")).toBe(true);
      expect(isHTML("<h2>heading</h2>")).toBe(true);
      expect(isHTML("<h6>heading</h6>")).toBe(true);
    });

    it("detects div and span tags", () => {
      expect(isHTML("<div>content</div>")).toBe(true);
      expect(isHTML("<span>text</span>")).toBe(true);
    });

    it("detects formatting tags", () => {
      expect(isHTML("<strong>bold</strong>")).toBe(true);
      expect(isHTML("<em>italic</em>")).toBe(true);
    });

    it("detects list tags", () => {
      expect(isHTML("<ul><li>item</li></ul>")).toBe(true);
      expect(isHTML("<ol><li>item</li></ol>")).toBe(true);
    });

    it("detects other common tags", () => {
      expect(isHTML("<br>")).toBe(true);
      expect(isHTML("<br/>")).toBe(true);
      expect(isHTML("<blockquote>quote</blockquote>")).toBe(true);
      expect(isHTML("<code>code</code>")).toBe(true);
      expect(isHTML("<pre>preformatted</pre>")).toBe(true);
      expect(isHTML('<a href="#">link</a>')).toBe(true);
      expect(isHTML('<img src="image.png">')).toBe(true);
    });

    it("detects tags with attributes", () => {
      expect(isHTML('<p class="text">content</p>')).toBe(true);
      expect(isHTML('<div id="main" class="container">content</div>')).toBe(
        true,
      );
    });

    it("detects self-closing tags", () => {
      expect(isHTML("<br />")).toBe(true);
      expect(isHTML('<img src="test.png" />')).toBe(true);
    });
  });

  describe("rejects non-HTML content", () => {
    it("returns false for plain text", () => {
      expect(isHTML("plain text")).toBe(false);
      expect(isHTML("Hello, World!")).toBe(false);
    });

    it("returns false for markdown", () => {
      expect(isHTML("# Heading")).toBe(false);
      expect(isHTML("**bold**")).toBe(false);
      expect(isHTML("*italic*")).toBe(false);
      expect(isHTML("- list item")).toBe(false);
      expect(isHTML("[link](url)")).toBe(false);
    });

    it("returns false for text with angle brackets that arent tags", () => {
      expect(isHTML("a < b > c")).toBe(false);
      expect(isHTML("5 > 3 and 3 < 5")).toBe(false);
    });

    it("returns false for empty input", () => {
      expect(isHTML("")).toBe(false);
    });

    it("returns false for null-ish values", () => {
      expect(isHTML(null as unknown as string)).toBe(false);
      expect(isHTML(undefined as unknown as string)).toBe(false);
    });
  });
});

describe("roundtrip conversions", () => {
  it("preserves content through markdown -> HTML -> markdown", () => {
    const original = "# Heading\n\nA paragraph with **bold** and *italic*.";
    const html = toHTML(original);
    const backToMarkdown = toMarkdown(html);

    expect(backToMarkdown).toContain("Heading");
    expect(backToMarkdown).toContain("bold");
    expect(backToMarkdown).toContain("italic");
  });

  it("preserves content through HTML -> markdown -> HTML", () => {
    const original = "<h1>Title</h1><p>Content with <strong>bold</strong></p>";
    const markdown = toMarkdown(original);
    const backToHTML = toHTML(markdown);

    expect(backToHTML).toContain("Title");
    expect(backToHTML).toContain("bold");
  });
});
