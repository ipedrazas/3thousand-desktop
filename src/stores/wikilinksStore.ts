import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";

export interface LinkTarget {
  targetType: "character" | "chapter" | "scene" | "note";
  targetId: string;
  targetSceneId?: string;
  displayName: string;
  color?: string;
}

export interface Backlink {
  noteId: string;
  noteTitle: string;
  displayText: string;
}

// Convert snake_case from Rust to camelCase
function convertLinkTarget(raw: {
  target_type: string;
  target_id: string;
  target_scene_id?: string;
  display_name: string;
  color?: string;
}): LinkTarget {
  return {
    targetType: raw.target_type as LinkTarget["targetType"],
    targetId: raw.target_id,
    targetSceneId: raw.target_scene_id,
    displayName: raw.display_name,
    color: raw.color,
  };
}

function convertBacklink(raw: {
  note_id: string;
  note_title: string;
  display_text: string;
}): Backlink {
  return {
    noteId: raw.note_id,
    noteTitle: raw.note_title,
    displayText: raw.display_text,
  };
}

interface WikilinksState {
  // Cached link targets for autocomplete
  linkTargets: LinkTarget[];
  isLoadingTargets: boolean;

  // Actions
  loadLinkTargets: (projectPath: string) => Promise<void>;
  syncNoteLinks: (
    projectPath: string,
    noteId: string,
    content: string,
  ) => Promise<void>;
  getCharacterBacklinks: (
    projectPath: string,
    characterId: string,
  ) => Promise<Backlink[]>;
  getChapterBacklinks: (
    projectPath: string,
    chapterFilename: string,
  ) => Promise<Backlink[]>;
  getSceneBacklinks: (
    projectPath: string,
    chapterFilename: string,
    sceneFilename: string,
  ) => Promise<Backlink[]>;
  getNoteBacklinks: (
    projectPath: string,
    noteId: string,
  ) => Promise<Backlink[]>;
  resolveWikilink: (
    projectPath: string,
    displayText: string,
  ) => Promise<LinkTarget | null>;
}

export const useWikilinksStore = create<WikilinksState>((set) => ({
  linkTargets: [],
  isLoadingTargets: false,

  loadLinkTargets: async (projectPath: string) => {
    set({ isLoadingTargets: true });
    try {
      const rawTargets = await invoke<
        Array<{
          target_type: string;
          target_id: string;
          target_scene_id?: string;
          display_name: string;
          color?: string;
        }>
      >("get_link_targets", { projectPath });

      const targets = rawTargets.map(convertLinkTarget);
      set({ linkTargets: targets, isLoadingTargets: false });
    } catch (err) {
      console.error("Failed to load link targets:", err);
      set({ isLoadingTargets: false });
    }
  },

  syncNoteLinks: async (
    projectPath: string,
    noteId: string,
    content: string,
  ) => {
    try {
      await invoke("sync_note_links", { projectPath, noteId, content });
    } catch (err) {
      console.error("Failed to sync note links:", err);
    }
  },

  getCharacterBacklinks: async (projectPath: string, characterId: string) => {
    try {
      const rawBacklinks = await invoke<
        Array<{
          note_id: string;
          note_title: string;
          display_text: string;
        }>
      >("get_character_backlinks", { projectPath, characterId });

      return rawBacklinks.map(convertBacklink);
    } catch (err) {
      console.error("Failed to get character backlinks:", err);
      return [];
    }
  },

  getChapterBacklinks: async (projectPath: string, chapterFilename: string) => {
    try {
      const rawBacklinks = await invoke<
        Array<{
          note_id: string;
          note_title: string;
          display_text: string;
        }>
      >("get_chapter_backlinks", { projectPath, chapterFilename });

      return rawBacklinks.map(convertBacklink);
    } catch (err) {
      console.error("Failed to get chapter backlinks:", err);
      return [];
    }
  },

  getSceneBacklinks: async (
    projectPath: string,
    chapterFilename: string,
    sceneFilename: string,
  ) => {
    try {
      const rawBacklinks = await invoke<
        Array<{
          note_id: string;
          note_title: string;
          display_text: string;
        }>
      >("get_scene_backlinks", { projectPath, chapterFilename, sceneFilename });

      return rawBacklinks.map(convertBacklink);
    } catch (err) {
      console.error("Failed to get scene backlinks:", err);
      return [];
    }
  },

  getNoteBacklinks: async (projectPath: string, noteId: string) => {
    try {
      const rawBacklinks = await invoke<
        Array<{
          note_id: string;
          note_title: string;
          display_text: string;
        }>
      >("get_note_backlinks", { projectPath, noteId });

      return rawBacklinks.map(convertBacklink);
    } catch (err) {
      console.error("Failed to get note backlinks:", err);
      return [];
    }
  },

  resolveWikilink: async (projectPath: string, displayText: string) => {
    try {
      const rawTarget = await invoke<{
        target_type: string;
        target_id: string;
        target_scene_id?: string;
        display_name: string;
        color?: string;
      } | null>("resolve_wikilink", { projectPath, displayText });

      return rawTarget ? convertLinkTarget(rawTarget) : null;
    } catch (err) {
      console.error("Failed to resolve wikilink:", err);
      return null;
    }
  },
}));
