import { describe, it, expect } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { setMockHandler, mockInvoke, expectInvoked } from "../mocks/tauri";

describe("Test Infrastructure", () => {
  describe("Vitest Setup", () => {
    it("runs tests successfully", () => {
      expect(true).toBe(true);
    });

    it("has access to jest-dom matchers", () => {
      const div = document.createElement("div");
      div.textContent = "Hello";
      document.body.appendChild(div);
      expect(div).toBeInTheDocument();
      document.body.removeChild(div);
    });
  });

  describe("Tauri Mocking", () => {
    it("mocks invoke calls", async () => {
      setMockHandler("test_command", () => "mocked response");

      const result = await invoke("test_command");

      expect(result).toBe("mocked response");
    });

    it("tracks invoke calls", async () => {
      setMockHandler("list_chapters", () => []);

      await invoke("list_chapters", { projectPath: "/test" });

      expectInvoked("list_chapters");
      expect(mockInvoke).toHaveBeenCalledWith("list_chapters", {
        projectPath: "/test",
      });
    });

    it("handles async handlers", async () => {
      setMockHandler("async_command", () => {
        return Promise.resolve({ success: true });
      });

      const result = await invoke("async_command");

      expect(result).toEqual({ success: true });
    });

    it("resets between tests", () => {
      // This test verifies that resetTauriMocks is called in beforeEach
      // The mock from the previous test should not be available
      expect(mockInvoke).not.toHaveBeenCalled();
    });
  });
});
