import { create } from "zustand";

export type ViewType =
  | "editor"
  | "character"
  | "plot-thread"
  | "plot-grid"
  | "note"
  | "new-character"
  | "new-plot-thread"
  | "new-note"
  | "shared-story";

interface ViewState {
  // Current view in the middle panel
  currentView: ViewType;

  // ID of the item being viewed/edited (null for 'new-*' views)
  selectedItemId: string | null;

  // Actions
  showEditor: () => void;
  showCharacter: (id: string) => void;
  showNewCharacter: () => void;
  showPlotThread: (id: string) => void;
  showNewPlotThread: () => void;
  showPlotGrid: () => void;
  showNote: (id: string) => void;
  showNewNote: () => void;
  showSharedStory: (id: string) => void;
}

export const useViewStore = create<ViewState>((set) => ({
  currentView: "editor",
  selectedItemId: null,

  showEditor: () => {
    set({ currentView: "editor", selectedItemId: null });
  },

  showCharacter: (id) => {
    set({ currentView: "character", selectedItemId: id });
  },

  showNewCharacter: () => {
    set({ currentView: "new-character", selectedItemId: null });
  },

  showPlotThread: (id) => {
    set({ currentView: "plot-thread", selectedItemId: id });
  },

  showNewPlotThread: () => {
    set({ currentView: "new-plot-thread", selectedItemId: null });
  },

  showPlotGrid: () => {
    set({ currentView: "plot-grid", selectedItemId: null });
  },

  showNote: (id) => {
    set({ currentView: "note", selectedItemId: id });
  },

  showNewNote: () => {
    set({ currentView: "new-note", selectedItemId: null });
  },

  showSharedStory: (id) => {
    set({ currentView: "shared-story", selectedItemId: id });
  },
}));
