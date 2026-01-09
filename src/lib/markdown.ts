import TurndownService from "turndown";
import { marked } from "marked";

// Configure Turndown (HTML → Markdown)
const turndownService = new TurndownService({
  headingStyle: "atx", // Use # style headings
  codeBlockStyle: "fenced", // Use ``` for code blocks
  emDelimiter: "*", // Use * for emphasis
  strongDelimiter: "**", // Use ** for bold
  bulletListMarker: "-", // Use - for unordered lists
});

// Configure Marked (Markdown → HTML)
marked.setOptions({
  gfm: true, // GitHub Flavored Markdown
  breaks: true, // Convert \n to <br>
});

/**
 * Convert HTML content to Markdown
 * Used when saving content from TipTap editor to .md files
 */
export function toMarkdown(html: string): string {
  if (!html || html.trim() === "") {
    return "";
  }

  try {
    return turndownService.turndown(html);
  } catch (error) {
    console.error("Failed to convert HTML to Markdown:", error);
    return html; // Return original if conversion fails
  }
}

/**
 * Convert Markdown content to HTML
 * Used when loading .md files into TipTap editor
 */
export function toHTML(markdown: string): string {
  if (!markdown || markdown.trim() === "") {
    return "";
  }

  try {
    // marked.parse can return string or Promise<string> depending on config
    // With synchronous config (no async extensions), it returns string
    const result = marked.parse(markdown);
    if (typeof result === "string") {
      return result;
    }
    // Fallback: shouldn't happen with default config
    return markdown;
  } catch (error) {
    console.error("Failed to convert Markdown to HTML:", error);
    return markdown; // Return original if conversion fails
  }
}

/**
 * Check if content appears to be HTML (has HTML tags)
 * Useful for detecting legacy content that was stored as HTML
 */
export function isHTML(content: string): boolean {
  if (!content) return false;
  // Check for common HTML tags
  return /<\/?(?:p|h[1-6]|div|span|strong|em|ul|ol|li|br|blockquote|code|pre|a|img)[^>]*>/i.test(
    content,
  );
}
