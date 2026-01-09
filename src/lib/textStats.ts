/**
 * Text statistics calculation utilities.
 * Used for word count, character count tracking in the editor.
 */

export interface TextStats {
  wordCount: number;
  charCount: number;
  charCountNoSpaces: number;
}

/**
 * Compute text statistics from content (plain text or HTML).
 * Strips HTML tags before counting for accurate statistics.
 *
 * @param content - The text content to analyze (can contain HTML)
 * @returns Object containing wordCount, charCount, and charCountNoSpaces
 */
export function computeTextStats(content: string): TextStats {
  if (!content) {
    return { wordCount: 0, charCount: 0, charCountNoSpaces: 0 };
  }

  // Strip HTML tags for accurate count
  const textContent = content.replace(/<[^>]*>/g, " ");

  // Count words (split by whitespace, filter empty strings)
  const wordCount = textContent.split(/\s+/).filter((w) => w.length > 0).length;

  // Character counts
  const charCount = textContent.length;
  const charCountNoSpaces = textContent.replace(/\s/g, "").length;

  return { wordCount, charCount, charCountNoSpaces };
}
