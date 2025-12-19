import { create } from 'zustand';
import { invoke } from '@tauri-apps/api/core';
import { useProjectStore } from './projectStore';

interface EditorState {
  // Content
  content: string;
  isDirty: boolean;

  // Current file (chapter or scene)
  currentChapterFilename: string | null;
  currentSceneFilename: string | null; // null if flat chapter, set if editing a scene
  projectPath: string | null;

  // Stats
  wordCount: number;

  // Editor settings
  typewriterMode: boolean;
  focusMode: boolean;

  // Actions
  loadChapter: (projectPath: string, chapterFilename: string, sceneFilename?: string | null) => Promise<void>;
  setContent: (content: string) => void;
  saveChapter: () => Promise<void>;
  reset: () => void;

  // Settings
  toggleTypewriterMode: () => void;
  toggleFocusMode: () => void;
}

export const useEditorStore = create<EditorState>((set, get) => ({
  content: '',
  isDirty: false,
  currentChapterFilename: null,
  currentSceneFilename: null,
  projectPath: null,
  wordCount: 0,
  typewriterMode: true,
  focusMode: false,

  loadChapter: async (projectPath, chapterFilename, sceneFilename = null) => {
    try {
      let content: string;

      if (sceneFilename) {
        // Load scene from chapter folder
        content = await invoke<string>('load_scene', {
          projectPath,
          chapterFilename,
          sceneFilename,
        });
      } else {
        // Load flat chapter file
        content = await invoke<string>('read_chapter', { projectPath, filename: chapterFilename });
      }

      const wordCount = content.split(/\s+/).filter(w => w.length > 0).length;

      set({
        content,
        currentChapterFilename: chapterFilename,
        currentSceneFilename: sceneFilename,
        projectPath,
        isDirty: false,
        wordCount,
      });
    } catch (err) {
      console.error('Failed to load chapter/scene:', err);
    }
  },

  setContent: (content) => {
    const wordCount = content.split(/\s+/).filter(w => w.length > 0).length;
    set({ content, isDirty: true, wordCount });
  },

  saveChapter: async () => {
    const { projectPath, currentChapterFilename, currentSceneFilename, content } = get();
    if (!projectPath || !currentChapterFilename) return;

    try {
      if (currentSceneFilename) {
        // Save scene to chapter folder
        await invoke('save_scene', {
          projectPath,
          chapterFilename: currentChapterFilename,
          sceneFilename: currentSceneFilename,
          content,
        });
      } else {
        // Save flat chapter file
        await invoke('save_chapter', {
          projectPath,
          filename: currentChapterFilename,
          content,
        });
      }
      set({ isDirty: false });
      // Refresh chapters to update title/word count
      await useProjectStore.getState().refreshChapters();
    } catch (err) {
      console.error('Failed to save chapter/scene:', err);
    }
  },

  reset: () => {
    set({
      content: '',
      isDirty: false,
      currentChapterFilename: null,
      currentSceneFilename: null,
      projectPath: null,
      wordCount: 0,
    });
  },

  toggleTypewriterMode: () => {
    set((state) => ({ typewriterMode: !state.typewriterMode }));
  },

  toggleFocusMode: () => {
    set((state) => ({ focusMode: !state.focusMode }));
  },
}));
