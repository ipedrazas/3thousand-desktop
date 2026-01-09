import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Theme = "light" | "dark";
export type FontFamily = "serif" | "sans" | "mono";
export type EditorMode = "wysiwyg" | "split" | "obsidian";
export type ContributionsGridMode = "january" | "rolling" | "hidden";
export type StatsScope = "project" | "global";

export interface AppSettings {
  // General
  defaultAuthor: string;

  // Editor
  editorMode: EditorMode;

  // Appearance
  theme: Theme;
  fontSize: number; // in pixels, e.g., 16, 18, 20
  fontFamily: FontFamily;

  // Layout
  statsPanelCollapsed: boolean;
  sidebarWidth: number;
  statsPanelWidth: number;

  // Focus mode
  showFocusModeHint: boolean;

  // Timer
  timerDuration: number; // in minutes, default 15

  // Writing goals
  dailyWordGoal: number; // default daily word goal

  // Stats panel
  contributionsGridMode: ContributionsGridMode; // 'january' | 'rolling' | 'hidden'
  statsScope: StatsScope; // 'project' | 'global'
}

interface SettingsState extends AppSettings {
  // Actions
  setDefaultAuthor: (author: string) => void;
  setEditorMode: (mode: EditorMode) => void;
  setTheme: (theme: Theme) => void;
  setFontSize: (size: number) => void;
  setFontFamily: (family: FontFamily) => void;
  toggleStatsPanel: () => void;
  setSidebarWidth: (width: number) => void;
  setStatsPanelWidth: (width: number) => void;
  setShowFocusModeHint: (show: boolean) => void;
  setTimerDuration: (minutes: number) => void;
  setDailyWordGoal: (words: number) => void;
  setContributionsGridMode: (mode: ContributionsGridMode) => void;
  setStatsScope: (scope: StatsScope) => void;
}

const defaultSettings: AppSettings = {
  defaultAuthor: "",
  editorMode: "wysiwyg",
  theme: "dark",
  fontSize: 18,
  fontFamily: "serif",
  statsPanelCollapsed: false,
  sidebarWidth: 256,
  statsPanelWidth: 224,
  showFocusModeHint: true,
  timerDuration: 15,
  dailyWordGoal: 500,
  contributionsGridMode: "january",
  statsScope: "project",
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      ...defaultSettings,

      setDefaultAuthor: (defaultAuthor) => {
        set({ defaultAuthor });
      },

      setEditorMode: (editorMode) => {
        set({ editorMode });
      },

      setTheme: (theme) => {
        set({ theme });
        applyTheme(theme);
      },

      setFontSize: (fontSize) => {
        set({ fontSize });
        applyFontSize(fontSize);
      },

      setFontFamily: (fontFamily) => {
        set({ fontFamily });
        applyFontFamily(fontFamily);
      },

      toggleStatsPanel: () => {
        set((state) => ({ statsPanelCollapsed: !state.statsPanelCollapsed }));
      },

      setSidebarWidth: (sidebarWidth) => {
        set({ sidebarWidth });
      },

      setStatsPanelWidth: (statsPanelWidth) => {
        set({ statsPanelWidth });
      },

      setShowFocusModeHint: (showFocusModeHint) => {
        set({ showFocusModeHint });
      },

      setTimerDuration: (timerDuration) => {
        set({ timerDuration });
      },

      setDailyWordGoal: (dailyWordGoal) => {
        set({ dailyWordGoal });
      },

      setContributionsGridMode: (contributionsGridMode) => {
        set({ contributionsGridMode });
      },

      setStatsScope: (statsScope) => {
        set({ statsScope });
      },
    }),
    {
      name: "3thousand-settings",
      onRehydrateStorage: () => (state) => {
        // Apply settings after rehydration from localStorage
        if (state) {
          applyTheme(state.theme);
          applyFontSize(state.fontSize);
          applyFontFamily(state.fontFamily);
        }
      },
    },
  ),
);

// Apply theme to document
function applyTheme(theme: Theme) {
  document.documentElement.setAttribute("data-theme", theme);
}

// Apply font size to editor
function applyFontSize(size: number) {
  document.documentElement.style.setProperty(
    "--editor-font-size",
    `${String(size)}px`,
  );
}

// Apply font family to editor
function applyFontFamily(family: FontFamily) {
  const fontMap: Record<FontFamily, string> = {
    serif: "Georgia, Cambria, serif",
    sans: "'Inter', system-ui, sans-serif",
    mono: "'JetBrains Mono', 'Fira Code', monospace",
  };
  document.documentElement.style.setProperty(
    "--editor-font-family",
    fontMap[family],
  );
}

// Initialize settings on app load
export function initializeSettings() {
  const state = useSettingsStore.getState();
  applyTheme(state.theme);
  applyFontSize(state.fontSize);
  applyFontFamily(state.fontFamily);
}
