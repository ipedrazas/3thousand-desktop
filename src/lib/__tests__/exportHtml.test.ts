import { describe, it, expect } from "vitest";
import { buildHtmlDocument } from "../exportHtml";

describe("buildHtmlDocument", () => {
  it("produces a self-contained document with the body embedded", () => {
    const html = buildHtmlDocument("My Novel", "<h1>My Novel</h1><p>Text</p>");
    expect(html).toContain("<!doctype html>");
    expect(html).toContain("<title>My Novel</title>");
    expect(html).toContain("<h1>My Novel</h1><p>Text</p>");
    expect(html).toContain("page-break-before: always");
  });

  it("escapes the title", () => {
    const html = buildHtmlDocument('A <"B"> & C', "<p>x</p>");
    expect(html).toContain("<title>A &lt;&quot;B&quot;&gt; &amp; C</title>");
    expect(html).not.toContain('<title>A <"B"> & C</title>');
  });
});
