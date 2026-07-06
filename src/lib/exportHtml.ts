/**
 * Wrap compiled manuscript HTML in a self-contained document with
 * manuscript styling. Chapters (h1) start on a new page when printed.
 */
export function buildHtmlDocument(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
  body {
    font-family: Georgia, Cambria, "Times New Roman", serif;
    font-size: 12pt;
    line-height: 1.6;
    color: #111;
    background: #fff;
    max-width: 42em;
    margin: 0 auto;
    padding: 3em 1.5em;
  }
  h1 {
    font-size: 24pt;
    font-weight: normal;
    text-align: center;
    margin: 2em 0 1.5em;
  }
  h2 {
    font-size: 16pt;
    margin: 1.5em 0 0.75em;
  }
  p {
    margin: 0 0 1em;
    text-indent: 1.5em;
  }
  h1 + p, h2 + p, hr + p, p:first-child {
    text-indent: 0;
  }
  blockquote {
    margin: 1em 2em;
    padding-left: 1em;
    border-left: 2px solid #ccc;
    font-style: italic;
  }
  hr {
    border: none;
    text-align: center;
    margin: 2em 0;
  }
  hr::before {
    content: "* * *";
    letter-spacing: 0.5em;
  }
  @media print {
    @page { margin: 1in; }
    body { max-width: none; padding: 0; }
    h1 { page-break-before: always; page-break-after: avoid; }
    h1:first-of-type { page-break-before: auto; }
    h2 { page-break-after: avoid; }
    p { orphans: 2; widows: 2; }
  }
</style>
</head>
<body>
${bodyHtml}
</body>
</html>
`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
