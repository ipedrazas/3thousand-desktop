import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import {
  useToastStore,
  toastError,
  toastSuccess,
  toastInfo,
} from "../toastStore";

describe("toastStore", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useToastStore.setState({ toasts: [] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("showToast adds a toast with the given message and type", () => {
    useToastStore.getState().showToast("Something failed", "error");

    const { toasts } = useToastStore.getState();
    expect(toasts).toHaveLength(1);
    expect(toasts[0].message).toBe("Something failed");
    expect(toasts[0].type).toBe("error");
  });

  it("defaults to info type", () => {
    useToastStore.getState().showToast("Heads up");
    expect(useToastStore.getState().toasts[0].type).toBe("info");
  });

  it("assigns unique ids", () => {
    useToastStore.getState().showToast("one");
    useToastStore.getState().showToast("two");

    const { toasts } = useToastStore.getState();
    expect(toasts[0].id).not.toBe(toasts[1].id);
  });

  it("dismissToast removes only the given toast", () => {
    const id1 = useToastStore.getState().showToast("one");
    useToastStore.getState().showToast("two");

    useToastStore.getState().dismissToast(id1);

    const { toasts } = useToastStore.getState();
    expect(toasts).toHaveLength(1);
    expect(toasts[0].message).toBe("two");
  });

  it("auto-dismisses after the type duration", () => {
    useToastStore.getState().showToast("bye", "success");
    expect(useToastStore.getState().toasts).toHaveLength(1);

    vi.advanceTimersByTime(4000);
    expect(useToastStore.getState().toasts).toHaveLength(0);
  });

  it("errors stay longer than successes", () => {
    useToastStore.getState().showToast("err", "error");
    useToastStore.getState().showToast("ok", "success");

    vi.advanceTimersByTime(4000);
    const { toasts } = useToastStore.getState();
    expect(toasts).toHaveLength(1);
    expect(toasts[0].type).toBe("error");

    vi.advanceTimersByTime(4000);
    expect(useToastStore.getState().toasts).toHaveLength(0);
  });

  it("caps the visible stack", () => {
    for (let i = 0; i < 10; i++) {
      useToastStore.getState().showToast(`toast ${String(i)}`);
    }
    expect(useToastStore.getState().toasts).toHaveLength(5);
    // Oldest are dropped, newest kept
    expect(useToastStore.getState().toasts[4].message).toBe("toast 9");
  });

  it("convenience helpers set the right type", () => {
    toastError("e");
    toastSuccess("s");
    toastInfo("i");

    const types = useToastStore.getState().toasts.map((t) => t.type);
    expect(types).toEqual(["error", "success", "info"]);
  });
});
