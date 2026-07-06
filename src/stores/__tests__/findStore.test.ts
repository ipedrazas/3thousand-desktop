import { describe, it, expect, beforeEach, vi } from "vitest";
import { useFindStore } from "../findStore";
import { invoke } from "@tauri-apps/api/core";

vi.mock("@tauri-apps/api/core");
const mockInvoke = vi.mocked(invoke);

describe("findStore", () => {
  beforeEach(() => {
    useFindStore.setState({
      isOpen: false,
      query: "",
      caseSensitive: false,
      totalMatches: 0,
      currentMatchIndex: 0,
      showReplace: false,
      replaceText: "",
      scope: "document",
      projectResults: [],
      isSearchingProject: false,
      _nextCallback: null,
      _prevCallback: null,
      _replaceCurrentCallback: null,
      _replaceAllCallback: null,
    });
    mockInvoke.mockReset();
  });

  it("toggleReplace flips visibility", () => {
    useFindStore.getState().toggleReplace();
    expect(useFindStore.getState().showReplace).toBe(true);
    useFindStore.getState().toggleReplace();
    expect(useFindStore.getState().showReplace).toBe(false);
  });

  it("replaceCurrent and replaceAll delegate to registered callbacks", () => {
    const replaceOne = vi.fn();
    const replaceEverything = vi.fn();
    useFindStore
      .getState()
      .registerReplaceCallbacks(replaceOne, replaceEverything);

    useFindStore.getState().replaceCurrent();
    useFindStore.getState().replaceAll();
    expect(replaceOne).toHaveBeenCalledTimes(1);
    expect(replaceEverything).toHaveBeenCalledTimes(1);

    useFindStore.getState().unregisterReplaceCallbacks();
    useFindStore.getState().replaceCurrent();
    expect(replaceOne).toHaveBeenCalledTimes(1);
  });

  it("setScope back to document clears project results", () => {
    useFindStore.setState({
      scope: "project",
      projectResults: [
        {
          result_type: "chapter",
          chapter_filename: "001-a.md",
          scene_filename: null,
          note_id: null,
          title: "A",
          snippet: "x",
          match_count: 1,
        },
      ],
    });
    useFindStore.getState().setScope("document");
    expect(useFindStore.getState().projectResults).toHaveLength(0);
  });

  it("searchProject stores results for the current query", async () => {
    useFindStore.setState({ query: "raven" });
    mockInvoke.mockResolvedValueOnce([
      {
        result_type: "note",
        chapter_filename: null,
        scene_filename: null,
        note_id: "n1",
        title: "Raven lore",
        snippet: "raven raven",
        match_count: 2,
      },
    ]);

    await useFindStore.getState().searchProject("/tmp/project");

    expect(mockInvoke).toHaveBeenCalledWith("search_project", {
      projectPath: "/tmp/project",
      query: "raven",
      caseSensitive: false,
    });
    expect(useFindStore.getState().projectResults).toHaveLength(1);
    expect(useFindStore.getState().isSearchingProject).toBe(false);
  });

  it("searchProject discards stale responses", async () => {
    useFindStore.setState({ query: "old" });
    let resolveSearch: (value: unknown) => void = () => undefined;
    mockInvoke.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveSearch = resolve;
      }),
    );

    const pending = useFindStore.getState().searchProject("/tmp/project");
    // Query changes while the search is in flight
    useFindStore.getState().setQuery("new");
    resolveSearch([
      {
        result_type: "chapter",
        chapter_filename: "001-a.md",
        scene_filename: null,
        note_id: null,
        title: "A",
        snippet: "old",
        match_count: 1,
      },
    ]);
    await pending;

    expect(useFindStore.getState().projectResults).toHaveLength(0);
  });

  it("searchProject skips blank queries", async () => {
    useFindStore.setState({ query: "   " });
    await useFindStore.getState().searchProject("/tmp/project");
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  it("closeFind resets replace and project state", () => {
    useFindStore.setState({
      isOpen: true,
      showReplace: true,
      scope: "project",
      projectResults: [
        {
          result_type: "note",
          chapter_filename: null,
          scene_filename: null,
          note_id: "n1",
          title: "t",
          snippet: "s",
          match_count: 1,
        },
      ],
    });
    useFindStore.getState().closeFind();

    const state = useFindStore.getState();
    expect(state.isOpen).toBe(false);
    expect(state.showReplace).toBe(false);
    expect(state.scope).toBe("document");
    expect(state.projectResults).toHaveLength(0);
  });
});
