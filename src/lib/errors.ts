/**
 * Normalize an unknown thrown value into a readable message.
 * Tauri invoke rejections arrive as plain strings; JS errors as Error objects.
 */
export function errorMessage(err: unknown): string {
  if (typeof err === "string") return err;
  if (err instanceof Error) return err.message;
  if (err && typeof err === "object" && "message" in err) {
    const message = (err as { message: unknown }).message;
    if (typeof message === "string") return message;
  }
  try {
    // Despite its declared type, JSON.stringify returns undefined for
    // undefined, functions, and symbols
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    return JSON.stringify(err) ?? "Unknown error";
  } catch {
    return "Unknown error";
  }
}
