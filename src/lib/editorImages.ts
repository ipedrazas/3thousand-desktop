import { readFile } from "@tauri-apps/plugin-fs";

/** Get MIME type from an image file extension */
export function getMimeType(ext: string): string {
  const types: Record<string, string> = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    webp: "image/webp",
    svg: "image/svg+xml",
  };
  return types[ext.toLowerCase()] ?? "image/png";
}

/**
 * Base64-encode bytes in chunks. `btoa(String.fromCharCode(...bytes))`
 * overflows the argument stack on large files.
 */
export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Convert relative image paths (images/...) in editor HTML to data URLs
 * for display, keeping the original path in a data-path attribute.
 */
export async function convertToDisplayContent(
  content: string,
  projectPath: string,
): Promise<string> {
  if (!content.includes('src="images/')) return content;

  const imgRegex = /src="(images\/[^"]+)"/g;
  const matches = [...content.matchAll(imgRegex)];

  let result = content;
  for (const match of matches) {
    const relativePath = match[1];
    const fullPath = `${projectPath}/${relativePath}`;
    const ext = relativePath.split(".").pop() ?? "png";

    try {
      const fileData = await readFile(fullPath);
      const dataUrl = `data:${getMimeType(ext)};base64,${bytesToBase64(fileData)}`;
      result = result.replace(
        `src="${relativePath}"`,
        `src="${dataUrl}" data-path="${relativePath}"`,
      );
    } catch (err) {
      console.error("Failed to load image:", relativePath, err);
    }
  }

  return result;
}

/** Convert data URLs back to their relative paths for storage */
export function convertToStorageContent(content: string): string {
  if (!content) return content;
  return content.replace(/src="data:[^"]+" data-path="([^"]+)"/g, 'src="$1"');
}
