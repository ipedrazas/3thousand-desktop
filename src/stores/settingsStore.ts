import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Theme = 'light' | 'dark';
export type FontFamily = 'serif' | 'sans' | 'mono';
export type EditorMode = 'wysiwyg' | 'split' | 'obsidian';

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

  // Focus mode
  showFocusModeHint: boolean;

  // Account
  isLoggedIn: boolean;
  userEmail: string | null;
  userName: string | null;
}

interface SettingsState extends AppSettings {
  // Actions
  setDefaultAuthor: (author: string) => void;
  setEditorMode: (mode: EditorMode) => void;
  setTheme: (theme: Theme) => void;
  setFontSize: (size: number) => void;
  setFontFamily: (family: FontFamily) => void;
  toggleStatsPanel: () => void;
  setShowFocusModeHint: (show: boolean) => void;
  login: (email: string, name: string) => void;
  logout: () => void;
}

const defaultSettings: AppSettings = {
  defaultAuthor: '',
  editorMode: 'wysiwyg',
  theme: 'dark',
  fontSize: 18,
  fontFamily: 'serif',
  statsPanelCollapsed: false,
  showFocusModeHint: true,
  isLoggedIn: false,
  userEmail: null,
  userName: null,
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

      setShowFocusModeHint: (showFocusModeHint) => {
        set({ showFocusModeHint });
      },

      login: (email, name) => {
        set({ isLoggedIn: true, userEmail: email, userName: name });
      },

      logout: () => {
        set({ isLoggedIn: false, userEmail: null, userName: null });
      },
    }),
    {
      name: '3thousand-settings',
      onRehydrateStorage: () => (state) => {
        // Apply settings after rehydration from localStorage
        if (state) {
          applyTheme(state.theme);
          applyFontSize(state.fontSize);
          applyFontFamily(state.fontFamily);
        }
      },
    }
  )
);

// Apply theme to document
function applyTheme(theme: Theme) {
  document.documentElement.setAttribute('data-theme', theme);
}

// Apply font size to editor
function applyFontSize(size: number) {
  document.documentElement.style.setProperty('--editor-font-size', `${size}px`);
}

// Apply font family to editor
function applyFontFamily(family: FontFamily) {
  const fontMap: Record<FontFamily, string> = {
    serif: 'Georgia, Cambria, serif',
    sans: "'Inter', system-ui, sans-serif",
    mono: "'JetBrains Mono', 'Fira Code', monospace",
  };
  document.documentElement.style.setProperty('--editor-font-family', fontMap[family]);
}

// Initialize settings on app load
export function initializeSettings() {
  const state = useSettingsStore.getState();
  applyTheme(state.theme);
  applyFontSize(state.fontSize);
  applyFontFamily(state.fontFamily);
}
