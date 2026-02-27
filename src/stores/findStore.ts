import { create } from "zustand";

type NavigationCallback = () => void;

interface FindState {
  isOpen: boolean;
  query: string;
  caseSensitive: boolean;
  totalMatches: number;
  currentMatchIndex: number;

  // Navigation callbacks registered by the active editor
  _nextCallback: NavigationCallback | null;
  _prevCallback: NavigationCallback | null;

  // Actions
  openFind: (initialQuery?: string) => void;
  closeFind: () => void;
  setQuery: (query: string) => void;
  toggleCaseSensitive: () => void;
  setMatchInfo: (total: number, current: number) => void;
  goToNextMatch: () => void;
  goToPreviousMatch: () => void;
  registerNavigationCallbacks: (
    next: NavigationCallback,
    prev: NavigationCallback,
  ) => void;
  unregisterNavigationCallbacks: () => void;
}

export const useFindStore = create<FindState>((set, get) => ({
  isOpen: false,
  query: "",
  caseSensitive: false,
  totalMatches: 0,
  currentMatchIndex: 0,
  _nextCallback: null,
  _prevCallback: null,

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

  registerNavigationCallbacks: (next, prev) => {
    set({ _nextCallback: next, _prevCallback: prev });
  },

  unregisterNavigationCallbacks: () => {
    set({ _nextCallback: null, _prevCallback: null });
  },
}));
