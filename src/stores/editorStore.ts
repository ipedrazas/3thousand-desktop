import { create } from 'zustand';
import { invoke } from '@tauri-apps/api/core';

interface EditorState {
  // Content
  content: string;
  isDirty: boolean;

  // Current file
  currentFilename: string | null;
  projectPath: string | null;

  // Stats
  wordCount: number;

  // Editor settings
  typewriterMode: boolean;
  focusMode: boolean;

  // Actions
  loadChapter: (projectPath: string, filename: string) => Promise<void>;
  setContent: (content: string) => void;
  saveChapter: () => Promise<void>;

  // Settings
  toggleTypewriterMode: () => void;
  toggleFocusMode: () => void;
}

export const useEditorStore = create<EditorState>((set, get) => ({
  content: '',
  isDirty: false,
  currentFilename: null,
  projectPath: null,
  wordCount: 0,
  typewriterMode: true,
  focusMode: false,

  loadChapter: async (projectPath, filename) => {
    try {
      const content = await invoke<string>('read_chapter', { projectPath, filename });
      const wordCount = content.split(/\s+/).filter(w => w.length > 0).length;

      set({
        content,
        currentFilename: filename,
        projectPath,
        isDirty: false,
        wordCount,
      });
    } catch (err) {
      console.error('Failed to load chapter:', err);
    }
  },

  setContent: (content) => {
    const wordCount = content.split(/\s+/).filter(w => w.length > 0).length;
    set({ content, isDirty: true, wordCount });
  },

  saveChapter: async () => {
    const { projectPath, currentFilename, content } = get();
    if (!projectPath || !currentFilename) return;

    try {
      await invoke('save_chapter', {
        projectPath,
        filename: currentFilename,
        content,
      });
      set({ isDirty: false });
    } catch (err) {
      console.error('Failed to save chapter:', err);
    }
  },

  toggleTypewriterMode: () => {
    set((state) => ({ typewriterMode: !state.typewriterMode }));
  },

  toggleFocusMode: () => {
    set((state) => ({ focusMode: !state.focusMode }));
  },
}));
