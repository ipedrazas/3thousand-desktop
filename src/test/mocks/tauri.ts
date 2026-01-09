import { vi } from "vitest";

/**
 * Mock handlers for Tauri invoke commands.
 * Use setMockHandler to configure responses for specific commands.
 */
const mockHandlers = new Map<string, (args?: unknown) => unknown>();

/**
 * Mock implementation of Tauri's invoke function.
 * Returns the result from the registered handler, or rejects if no handler is found.
 */
export const mockInvoke = vi.fn(
  (cmd: string, args?: unknown): Promise<unknown> => {
    const handler = mockHandlers.get(cmd);
    if (handler) {
      try {
        const result = handler(args);
        return Promise.resolve(result);
      } catch (error) {
        return Promise.reject(
          error instanceof Error ? error : new Error(String(error)),
        );
      }
    }
    // Return empty/default values for common commands if no handler set
    console.warn(`No mock handler for Tauri command: ${cmd}`);
    return Promise.resolve(undefined);
  },
);

/**
 * Register a mock handler for a specific Tauri command.
 *
 * @example
 * setMockHandler('list_chapters', () => [
 *   { filename: '001-chapter.md', title: 'Chapter 1' }
 * ]);
 */
export function setMockHandler(
  cmd: string,
  handler: (args?: unknown) => unknown,
): void {
  mockHandlers.set(cmd, handler);
}

/**
 * Register multiple mock handlers at once.
 *
 * @example
 * setMockHandlers({
 *   'list_chapters': () => [],
 *   'open_project': () => ({ name: 'Test', author: 'Author' }),
 * });
 */
export function setMockHandlers(
  handlers: Record<string, (args?: unknown) => unknown>,
): void {
  for (const [cmd, handler] of Object.entries(handlers)) {
    mockHandlers.set(cmd, handler);
  }
}

/**
 * Clear all registered mock handlers.
 * Call this in beforeEach to reset state between tests.
 */
export function clearMockHandlers(): void {
  mockHandlers.clear();
}

/**
 * Reset the mockInvoke function and clear all handlers.
 * Call this in beforeEach for a clean slate.
 */
export function resetTauriMocks(): void {
  mockInvoke.mockClear();
  clearMockHandlers();
}

/**
 * Get the list of all invoke calls made during the test.
 */
export function getInvokeCalls(): { cmd: string; args?: unknown }[] {
  return mockInvoke.mock.calls.map(([cmd, args]) => ({ cmd, args }));
}

/**
 * Assert that a specific command was invoked.
 */
export function expectInvoked(cmd: string): void {
  const calls = mockInvoke.mock.calls.filter(([c]) => c === cmd);
  if (calls.length === 0) {
    throw new Error(`Expected "${cmd}" to be invoked, but it was not.`);
  }
}

/**
 * Assert that a specific command was invoked with specific args.
 */
export function expectInvokedWith(cmd: string, args: unknown): void {
  const calls = mockInvoke.mock.calls.filter(([c]) => c === cmd);
  if (calls.length === 0) {
    throw new Error(`Expected "${cmd}" to be invoked, but it was not.`);
  }
  const matchingCall = calls.find(
    ([, a]) => JSON.stringify(a) === JSON.stringify(args),
  );
  if (!matchingCall) {
    throw new Error(
      `Expected "${cmd}" to be invoked with ${JSON.stringify(args)}, but it was not. ` +
        `Actual calls: ${JSON.stringify(calls.map(([, a]) => a))}`,
    );
  }
}
