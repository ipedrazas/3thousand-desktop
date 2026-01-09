import { describe, it, expect, beforeEach } from "vitest";
import { useViewStore } from "../viewStore";

describe("viewStore", () => {
  beforeEach(() => {
    // Reset store to initial state before each test
    useViewStore.setState({
      currentView: "editor",
      selectedItemId: null,
    });
  });

  describe("initial state", () => {
    it("starts with editor view", () => {
      const state = useViewStore.getState();
      expect(state.currentView).toBe("editor");
      expect(state.selectedItemId).toBeNull();
    });
  });

  describe("showEditor", () => {
    it("switches to editor view and clears selectedItemId", () => {
      // Set up a different state first
      useViewStore.setState({
        currentView: "character",
        selectedItemId: "char-123",
      });

      useViewStore.getState().showEditor();

      const state = useViewStore.getState();
      expect(state.currentView).toBe("editor");
      expect(state.selectedItemId).toBeNull();
    });
  });

  describe("showCharacter", () => {
    it("switches to character view with the given id", () => {
      useViewStore.getState().showCharacter("char-456");

      const state = useViewStore.getState();
      expect(state.currentView).toBe("character");
      expect(state.selectedItemId).toBe("char-456");
    });

    it("replaces previous selectedItemId", () => {
      useViewStore.getState().showCharacter("char-1");
      useViewStore.getState().showCharacter("char-2");

      const state = useViewStore.getState();
      expect(state.selectedItemId).toBe("char-2");
    });
  });

  describe("showNewCharacter", () => {
    it("switches to new-character view with null id", () => {
      useViewStore.getState().showNewCharacter();

      const state = useViewStore.getState();
      expect(state.currentView).toBe("new-character");
      expect(state.selectedItemId).toBeNull();
    });
  });

  describe("showPlotThread", () => {
    it("switches to plot-thread view with the given id", () => {
      useViewStore.getState().showPlotThread("plot-789");

      const state = useViewStore.getState();
      expect(state.currentView).toBe("plot-thread");
      expect(state.selectedItemId).toBe("plot-789");
    });
  });

  describe("showNewPlotThread", () => {
    it("switches to new-plot-thread view with null id", () => {
      useViewStore.getState().showNewPlotThread();

      const state = useViewStore.getState();
      expect(state.currentView).toBe("new-plot-thread");
      expect(state.selectedItemId).toBeNull();
    });
  });

  describe("showPlotGrid", () => {
    it("switches to plot-grid view with null id", () => {
      useViewStore.getState().showPlotGrid();

      const state = useViewStore.getState();
      expect(state.currentView).toBe("plot-grid");
      expect(state.selectedItemId).toBeNull();
    });
  });

  describe("showNote", () => {
    it("switches to note view with the given id", () => {
      useViewStore.getState().showNote("note-abc");

      const state = useViewStore.getState();
      expect(state.currentView).toBe("note");
      expect(state.selectedItemId).toBe("note-abc");
    });
  });

  describe("showNewNote", () => {
    it("switches to new-note view with null id", () => {
      useViewStore.getState().showNewNote();

      const state = useViewStore.getState();
      expect(state.currentView).toBe("new-note");
      expect(state.selectedItemId).toBeNull();
    });
  });

  describe("showSharedStory", () => {
    it("switches to shared-story view with the given id", () => {
      useViewStore.getState().showSharedStory("story-xyz");

      const state = useViewStore.getState();
      expect(state.currentView).toBe("shared-story");
      expect(state.selectedItemId).toBe("story-xyz");
    });
  });

  describe("view transitions", () => {
    it("can transition between any views", () => {
      const { showEditor, showCharacter, showNote, showPlotGrid } =
        useViewStore.getState();

      showCharacter("char-1");
      expect(useViewStore.getState().currentView).toBe("character");

      showNote("note-1");
      expect(useViewStore.getState().currentView).toBe("note");

      showPlotGrid();
      expect(useViewStore.getState().currentView).toBe("plot-grid");

      showEditor();
      expect(useViewStore.getState().currentView).toBe("editor");
    });

    it("clears selectedItemId when transitioning from item view to editor", () => {
      useViewStore.getState().showCharacter("char-123");
      expect(useViewStore.getState().selectedItemId).toBe("char-123");

      useViewStore.getState().showEditor();
      expect(useViewStore.getState().selectedItemId).toBeNull();
    });
  });
});
