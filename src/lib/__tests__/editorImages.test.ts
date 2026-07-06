import { describe, it, expect } from "vitest";
import {
  getMimeType,
  bytesToBase64,
  convertToStorageContent,
} from "../editorImages";

describe("getMimeType", () => {
  it("maps known extensions", () => {
    expect(getMimeType("png")).toBe("image/png");
    expect(getMimeType("JPG")).toBe("image/jpeg");
    expect(getMimeType("svg")).toBe("image/svg+xml");
  });

  it("falls back to png for unknown extensions", () => {
    expect(getMimeType("bmp")).toBe("image/png");
  });
});

describe("bytesToBase64", () => {
  it("encodes small buffers like btoa", () => {
    const bytes = new TextEncoder().encode("hello world");
    expect(bytesToBase64(bytes)).toBe(btoa("hello world"));
  });

  it("handles buffers larger than the argument-stack limit", () => {
    // btoa(String.fromCharCode(...bytes)) throws RangeError at this size
    const bytes = new Uint8Array(500_000).fill(65);
    const encoded = bytesToBase64(bytes);
    expect(encoded.length).toBeGreaterThan(0);
    expect(atob(encoded).length).toBe(500_000);
  });
});

describe("convertToStorageContent", () => {
  it("replaces data URLs with their stored relative paths", () => {
    const html =
      '<img src="data:image/png;base64,AAAA" data-path="images/x.png">';
    expect(convertToStorageContent(html)).toBe('<img src="images/x.png">');
  });

  it("leaves content without images untouched", () => {
    expect(convertToStorageContent("<p>hi</p>")).toBe("<p>hi</p>");
    expect(convertToStorageContent("")).toBe("");
  });
});
