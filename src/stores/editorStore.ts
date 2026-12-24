import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import { useProjectStore } from "./projectStore";
import { toMarkdown, toHTML, isHTML } from "../lib/markdown";
import { computeTextStats } from "../lib/textStats";
import { toastError } from "./toastStore";
import { errorMessage } from "../lib/errors";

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
  charCount: number;
  charCountNoSpaces: number;

  // Editor settings
  typewriterMode: boolean;
  focusMode: boolean;

  // Actions
  loadChapter: (
    projectPath: string,
    chapterFilename: string,
    sceneFilename?: string | null,
  ) => Promise<void>;
  setContent: (content: string) => void;
  saveChapter: () => Promise<void>;
  reset: () => void;

  // Settings
  toggleTypewriterMode: () => void;
  toggleFocusMode: () => void;
}

export const useEditorStore = create<EditorState>((set, get) => ({
  content: "",
  isDirty: false,
  currentChapterFilename: null,
  currentSceneFilename: null,
  projectPath: null,
  wordCount: 0,
  charCount: 0,
  charCountNoSpaces: 0,
  typewriterMode: true,
  focusMode: false,

  loadChapter: async (projectPath, chapterFilename, requestedScene = null) => {
    // A chapter that has been split into scenes is a folder with no content
    // of its own, so opening "the chapter" means opening its first scene.
    // Resolving it here covers every caller (project open, wikilinks,
    // search results) instead of trusting each one to pick a scene.
    let sceneFilename = requestedScene;
    if (!sceneFilename) {
      const chapter = useProjectStore
        .getState()
        .chapters.find((c) => c.filename === chapterFilename);
      if (chapter?.has_scenes) {
        sceneFilename = chapter.scenes[0]?.filename ?? null;
        if (!sceneFilename) {
          // Empty chapter folder: there is no document to show or save to
          set({
            content: "",
            currentChapterFilename: null,
            currentSceneFilename: null,
            projectPath,
            isDirty: false,
            wordCount: 0,
            charCount: 0,
            charCountNoSpaces: 0,
          });
          useProjectStore.setState({
            selectedChapterId: chapterFilename,
            selectedSceneId: null,
          });
          return;
        }
      }
    }

    // Offer the document being left as an auto-snapshot; the backend
    // decides whether one is due (interval + changed-content policy)
    const prev = get();
    if (
      prev.projectPath &&
      prev.currentChapterFilename &&
      (prev.projectPath !== projectPath ||
        prev.currentChapterFilename !== chapterFilename ||
        prev.currentSceneFilename !== sceneFilename)
    ) {
      invoke("auto_snapshot", {
        projectPath: prev.projectPath,
        chapterFilename: prev.currentChapterFilename,
        sceneFilename: prev.currentSceneFilename,
      }).catch((err: unknown) => {
        console.error("Auto-snapshot failed:", err);
      });
    }

    try {
      let rawContent: string;

      if (sceneFilename) {
        // Load scene from chapter folder
        rawContent = await invoke<string>("load_scene", {
          projectPath,
          chapterFilename,
          sceneFilename,
        });
      } else {
        // Load flat chapter file
        rawContent = await invoke<string>("read_chapter", {
          projectPath,
          filename: chapterFilename,
        });
      }

      // Convert markdown to HTML for TipTap
      // Also handle legacy content that was stored as HTML
      const content = isHTML(rawContent) ? rawContent : toHTML(rawContent);

      // Compute text stats from raw content
      const stats = computeTextStats(rawContent);

      set({
        content,
        currentChapterFilename: chapterFilename,
        currentSceneFilename: sceneFilename,
        projectPath,
        isDirty: false,
        ...stats,
      });
      // Keep the sidebar highlight on whatever the editor now shows
      useProjectStore.setState({
        selectedChapterId: chapterFilename,
        selectedSceneId: sceneFilename,
      });
    } catch (err) {
      console.error("Failed to load chapter/scene:", err);
      toastError(`Failed to load chapter: ${errorMessage(err)}`);
    }
  },

  setContent: (content) => {
    const stats = computeTextStats(content);
    set({ content, isDirty: true, ...stats });
  },

  saveChapter: async () => {
    const {
      projectPath,
      currentChapterFilename,
      currentSceneFilename,
      content,
    } = get();
    if (!projectPath || !currentChapterFilename) return;

    try {
      // Convert HTML from TipTap to Markdown for storage
      const markdownContent = toMarkdown(content);

      if (currentSceneFilename) {
        // Save scene to chapter folder
        await invoke("save_scene", {
          projectPath,
          chapterFilename: currentChapterFilename,
          sceneFilename: currentSceneFilename,
          content: markdownContent,
        });
      } else {
        // Save flat chapter file
        await invoke("save_chapter", {
          projectPath,
          filename: currentChapterFilename,
          content: markdownContent,
        });
      }
      set({ isDirty: false });
      // Refresh chapters to update title/word count
      await useProjectStore.getState().refreshChapters();

      // Opportunistic auto-snapshot; the backend enforces the interval
      // and changed-content policy, so most calls are no-ops
      invoke("auto_snapshot", {
        projectPath,
        chapterFilename: currentChapterFilename,
        sceneFilename: currentSceneFilename,
      }).catch((err: unknown) => {
        console.error("Auto-snapshot failed:", err);
      });
    } catch (err) {
      console.error("Failed to save chapter/scene:", err);
      toastError(`Failed to save your work: ${errorMessage(err)}`);
    }
  },

  reset: () => {
    set({
      content: "",
      isDirty: false,
      currentChapterFilename: null,
      currentSceneFilename: null,
      projectPath: null,
      wordCount: 0,
      charCount: 0,
      charCountNoSpaces: 0,
    });
  },

  toggleTypewriterMode: () => {
    set((state) => ({ typewriterMode: !state.typewriterMode }));
  },

  toggleFocusMode: () => {
    set((state) => ({ focusMode: !state.focusMode }));
  },
}));
