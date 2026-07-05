import { describe, it, expect } from "vitest";
import { errorMessage } from "../errors";

describe("errorMessage", () => {
  it("passes strings through (Tauri invoke rejections)", () => {
    expect(errorMessage("file not found")).toBe("file not found");
  });

  it("extracts Error messages", () => {
    expect(errorMessage(new Error("boom"))).toBe("boom");
  });

  it("extracts message from error-like objects", () => {
    expect(errorMessage({ message: "nested" })).toBe("nested");
  });

  it("stringifies other objects", () => {
    expect(errorMessage({ status: 500 })).toBe('{"status":500}');
  });

  it("handles null and undefined", () => {
    expect(errorMessage(null)).toBe("null");
    expect(errorMessage(undefined)).toBe("Unknown error");
  });
});
