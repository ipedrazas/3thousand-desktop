import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";

export interface PrintHtmlOptions {
  fontSize?: number;
  fontFamily?: "serif" | "sans";
  /** Start a new page at every h1 (used for whole-manuscript printing) */
  pageBreakOnH1?: boolean;
  /** Optional title rendered as an h1 above the content */
  titleHeading?: string;
}

// Inject print styles into the document head
function injectPrintStyles(
  fontSize: number,
  fontFamily: "serif" | "sans",
  pageBreakOnH1: boolean,
) {
  // Remove any existing print styles
  const existingStyle = document.getElementById("print-styles");
  if (existingStyle) {
    existingStyle.remove();
  }

  const fontFamilyStyle =
    fontFamily === "serif"
      ? 'Georgia, Cambria, "Times New Roman", serif'
      : 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

  const style = document.createElement("style");
  style.id = "print-styles";
  style.textContent = `
    @media print {
      /* Hide everything except print content */
      body > *:not(#print-container) {
        display: none !important;
      }

      #print-container {
        display: block !important;
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        background: white;
      }

      @page {
        margin: 1in;
      }

      #print-container {
        font-family: ${fontFamilyStyle};
        font-size: ${String(fontSize)}pt;
        line-height: 1.6;
        color: #000;
        background: #fff;
        margin: 0;
        padding: 0;
      }

      #print-container h1 {
        font-size: ${String(fontSize * 2)}pt;
        margin-bottom: 1.5em;
        font-weight: normal;
        text-align: center;
        page-break-after: avoid;
      }

      #print-container h2 {
        font-size: ${String(fontSize * 1.5)}pt;
        margin-top: 1.5em;
        margin-bottom: 0.75em;
        font-weight: bold;
        page-break-after: avoid;
      }

      #print-container h3 {
        font-size: ${String(fontSize * 1.25)}pt;
        margin-top: 1.25em;
        margin-bottom: 0.5em;
        font-weight: bold;
        page-break-after: avoid;
      }

      #print-container p {
        margin: 0 0 1em 0;
        text-indent: 1.5em;
        orphans: 2;
        widows: 2;
      }

      #print-container p:first-of-type,
      #print-container h1 + p,
      #print-container h2 + p,
      #print-container h3 + p {
        text-indent: 0;
      }

      #print-container blockquote {
        margin: 1em 2em;
        padding-left: 1em;
        border-left: 2px solid #ccc;
        font-style: italic;
      }

      #print-container ul,
      #print-container ol {
        margin: 1em 0;
        padding-left: 2em;
      }

      #print-container li {
        margin-bottom: 0.5em;
      }

      #print-container hr {
        border: none;
        text-align: center;
        margin: 2em 0;
      }

      #print-container hr::before {
        content: "* * *";
        letter-spacing: 0.5em;
      }

      #print-container img {
        max-width: 100%;
        height: auto;
        page-break-inside: avoid;
      }

      ${
        pageBreakOnH1
          ? `#print-container h1 {
        page-break-before: always;
      }

      #print-container h1:first-of-type {
        page-break-before: auto;
      }`
          : ""
      }
    }

    @media screen {
      #print-container {
        display: none !important;
      }
    }
  `;
  document.head.appendChild(style);
}

/**
 * Print an HTML fragment through the OS print dialog (where the user can
 * also save it as a PDF). Builds a hidden #print-container, injects print
 * CSS, and calls the webview's print().
 */
export async function printHtml(html: string, options: PrintHtmlOptions = {}) {
  const {
    fontSize = 12,
    fontFamily = "serif",
    pageBreakOnH1 = false,
    titleHeading,
  } = options;

  injectPrintStyles(fontSize, fontFamily, pageBreakOnH1);

  // Create or update print container
  let printContainer = document.getElementById("print-container");
  if (!printContainer) {
    printContainer = document.createElement("div");
    printContainer.id = "print-container";
    document.body.appendChild(printContainer);
  }

  // Set print content using safe DOM methods
  printContainer.textContent = ""; // Clear existing content

  if (titleHeading) {
    const titleElement = document.createElement("h1");
    titleElement.textContent = titleHeading;
    printContainer.appendChild(titleElement);
  }

  const contentDiv = document.createElement("div");
  contentDiv.className = "content";
  // Parse HTML content using DOMParser for safer parsing
  // Note: Content comes from the editor and is user-controlled, but in a desktop app
  // the XSS risk is minimal. DOMParser is safer than innerHTML as it doesn't execute scripts.
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");
  // Move all body children to contentDiv
  Array.from(doc.body.childNodes).forEach((node) => {
    contentDiv.appendChild(node.cloneNode(true));
  });
  printContainer.appendChild(contentDiv);

  // Use Tauri's webview print API
  try {
    const webview = getCurrentWebviewWindow();
    // @ts-expect-error - print() exists at runtime but not in types
    // eslint-disable-next-line @typescript-eslint/no-unsafe-call
    await webview.print();
  } catch (err: unknown) {
    console.error("Tauri print failed:", err);
    // Fallback to window.print()
    try {
      window.print();
    } catch (printErr) {
      console.error("window.print() also failed:", printErr);
    }
  }
}
