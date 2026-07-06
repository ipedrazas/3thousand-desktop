import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";

type NavigationCallback = () => void;

export type FindScope = "document" | "project";

export interface ProjectSearchResult {
  result_type: "chapter" | "scene" | "note";
  chapter_filename: string | null;
  scene_filename: string | null;
  note_id: string | null;
  title: string;
  snippet: string;
  match_count: number;
}

interface FindState {
  isOpen: boolean;
  query: string;
  caseSensitive: boolean;
  totalMatches: number;
  currentMatchIndex: number;

  // Replace
  showReplace: boolean;
  replaceText: string;

  // Project-wide search
  scope: FindScope;
  projectResults: ProjectSearchResult[];
  isSearchingProject: boolean;

  // Navigation/replace callbacks registered by the active editor
  _nextCallback: NavigationCallback | null;
  _prevCallback: NavigationCallback | null;
  _replaceCurrentCallback: NavigationCallback | null;
  _replaceAllCallback: NavigationCallback | null;

  // Actions
  openFind: (initialQuery?: string) => void;
  closeFind: () => void;
  setQuery: (query: string) => void;
  toggleCaseSensitive: () => void;
  setMatchInfo: (total: number, current: number) => void;
  goToNextMatch: () => void;
  goToPreviousMatch: () => void;
  toggleReplace: () => void;
  setReplaceText: (text: string) => void;
  replaceCurrent: () => void;
  replaceAll: () => void;
  setScope: (scope: FindScope) => void;
  searchProject: (projectPath: string) => Promise<void>;
  registerNavigationCallbacks: (
    next: NavigationCallback,
    prev: NavigationCallback,
  ) => void;
  unregisterNavigationCallbacks: () => void;
  registerReplaceCallbacks: (
    replaceCurrent: NavigationCallback,
    replaceAll: NavigationCallback,
  ) => void;
  unregisterReplaceCallbacks: () => void;
}

export const useFindStore = create<FindState>((set, get) => ({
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

  openFind: (initialQuery) => {
    set({
      isOpen: true,
      ...(initialQuery !== undefined ? { query: initialQuery } : {}),
    });
  },

  closeFind: () => {
    set({
      isOpen: false,
      query: "",
      totalMatches: 0,
      currentMatchIndex: 0,
      showReplace: false,
      scope: "document",
      projectResults: [],
      isSearchingProject: false,
    });
  },

  setQuery: (query) => {
    set({ query, currentMatchIndex: 0, totalMatches: 0 });
  },

  toggleCaseSensitive: () => {
    set((state) => ({
      caseSensitive: !state.caseSensitive,
      currentMatchIndex: 0,
      totalMatches: 0,
    }));
  },

  setMatchInfo: (total, current) => {
    set({ totalMatches: total, currentMatchIndex: current });
  },

  goToNextMatch: () => {
    const { _nextCallback } = get();
    _nextCallback?.();
  },

  goToPreviousMatch: () => {
    const { _prevCallback } = get();
    _prevCallback?.();
  },

  toggleReplace: () => {
    set((state) => ({ showReplace: !state.showReplace }));
  },

  setReplaceText: (text) => {
    set({ replaceText: text });
  },

  replaceCurrent: () => {
    const { _replaceCurrentCallback } = get();
    _replaceCurrentCallback?.();
  },

  replaceAll: () => {
    const { _replaceAllCallback } = get();
    _replaceAllCallback?.();
  },

  setScope: (scope) => {
    set({ scope, ...(scope === "document" ? { projectResults: [] } : {}) });
  },

  searchProject: async (projectPath) => {
    const { query, caseSensitive } = get();
    if (!query.trim()) {
      set({ projectResults: [], isSearchingProject: false });
      return;
    }
    set({ isSearchingProject: true });
    try {
      const results = await invoke<ProjectSearchResult[]>("search_project", {
        projectPath,
        query,
        caseSensitive,
      });
      // Ignore stale responses: only apply if the query is unchanged
      if (get().query === query) {
        set({ projectResults: results, isSearchingProject: false });
      }
    } catch (err) {
      console.error("Project search failed:", err);
      set({ projectResults: [], isSearchingProject: false });
    }
  },

  registerNavigationCallbacks: (next, prev) => {
    set({ _nextCallback: next, _prevCallback: prev });
  },

  unregisterNavigationCallbacks: () => {
    set({ _nextCallback: null, _prevCallback: null });
  },

  registerReplaceCallbacks: (replaceCurrent, replaceAll) => {
    set({
      _replaceCurrentCallback: replaceCurrent,
      _replaceAllCallback: replaceAll,
    });
  },

  unregisterReplaceCallbacks: () => {
    set({ _replaceCurrentCallback: null, _replaceAllCallback: null });
  },
}));
