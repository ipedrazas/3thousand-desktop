import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import { useWikilinksStore } from "./wikilinksStore";
import { toastError } from "./toastStore";
import { errorMessage } from "../lib/errors";

export interface Note {
  id: string;
  title: string;
  content: string;
  category: string;
  created_at: number;
  updated_at: number;
}

export interface NoteSyncMetadata {
  note_id: string;
  remote_id: string | null;
  last_synced_at: number | null;
  sync_status: "local" | "synced" | "modified";
}

export interface NoteSyncResult {
  note_id: string;
  action: "created" | "updated" | "unchanged";
  remote_id: string | null;
}

interface CreateNoteInput {
  title: string;
  content?: string;
  category?: string;
}

interface NotesState {
  notes: Note[];
  categories: string[];
  isLoading: boolean;
  notesSyncStatus: Map<string, NoteSyncMetadata>;
  isSyncing: boolean;

  // Actions
  loadNotes: (projectPath: string) => Promise<void>;
  loadCategories: (projectPath: string) => Promise<void>;
  createNote: (projectPath: string, input: CreateNoteInput) => Promise<Note>;
  updateNote: (
    projectPath: string,
    id: string,
    updates: Partial<CreateNoteInput>,
  ) => Promise<void>;
  deleteNote: (projectPath: string, id: string) => Promise<void>;
  getNote: (projectPath: string, id: string) => Promise<Note>;
  // Sync actions
  loadNotesSyncStatus: (projectPath: string) => Promise<void>;
  pullRemoteNotes: (projectPath: string) => Promise<NoteSyncResult[]>;
  pushNote: (projectPath: string, noteId: string) => Promise<NoteSyncResult>;
  getNoteSyncStatus: (noteId: string) => NoteSyncMetadata | undefined;
}

export const useNotesStore = create<NotesState>((set, get) => ({
  notes: [],
  categories: [],
  isLoading: false,
  notesSyncStatus: new Map(),
  isSyncing: false,

  loadNotes: async (projectPath) => {
    set({ isLoading: true });
    try {
      const notes = await invoke<Note[]>("list_notes", { projectPath });
      set({ notes, isLoading: false });
    } catch (err) {
      console.error("Failed to load notes:", err);
      toastError(`Failed to load notes: ${errorMessage(err)}`);
      set({ isLoading: false });
    }
  },

  loadCategories: async (projectPath) => {
    try {
      const categories = await invoke<string[]>("list_note_categories", {
        projectPath,
      });
      set({ categories });
    } catch (err) {
      console.error("Failed to load categories:", err);
      toastError(`Failed to load note categories: ${errorMessage(err)}`);
    }
  },

  createNote: async (projectPath, input) => {
    const note = await invoke<Note>("create_note", { projectPath, input });
    set((state) => ({ notes: [note, ...state.notes] }));
    // Reload categories in case a new one was added
    await get().loadCategories(projectPath);
    return note;
  },

  updateNote: async (projectPath, id, updates) => {
    await invoke("update_note", {
      projectPath,
      id,
      title: updates.title,
      content: updates.content,
      category: updates.category,
    });

    // Sync wikilinks if content was updated
    if (updates.content) {
      await useWikilinksStore
        .getState()
        .syncNoteLinks(projectPath, id, updates.content);
    }

    // Reload to get fresh data
    await get().loadNotes(projectPath);
    await get().loadCategories(projectPath);
  },

  deleteNote: async (projectPath, id) => {
    await invoke("delete_note", { projectPath, id });
    set((state) => ({
      notes: state.notes.filter((n) => n.id !== id),
    }));
    // Reload categories in case one became empty
    await get().loadCategories(projectPath);
  },

  getNote: async (projectPath, id) => {
    return invoke<Note>("get_note", { projectPath, id });
  },

  loadNotesSyncStatus: async (projectPath) => {
    try {
      const metadata = await invoke<NoteSyncMetadata[]>(
        "get_notes_sync_status",
        {
          projectPath,
        },
      );

      const statusMap = new Map<string, NoteSyncMetadata>();
      for (const meta of metadata) {
        statusMap.set(meta.note_id, meta);
      }

      set({ notesSyncStatus: statusMap });
    } catch (error) {
      console.error("Failed to load notes sync status:", error);
    }
  },

  pullRemoteNotes: async (projectPath) => {
    set({ isSyncing: true });

    try {
      const accessToken = await invoke<string | null>("get_access_token");
      if (!accessToken) {
        throw new Error("Not logged in");
      }

      const results = await invoke<NoteSyncResult[]>("pull_notes", {
        projectPath,
        accessToken,
      });

      // Reload notes and sync status
      await get().loadNotes(projectPath);
      await get().loadNotesSyncStatus(projectPath);

      set({ isSyncing: false });
      return results;
    } catch (error) {
      set({ isSyncing: false });
      throw error;
    }
  },

  pushNote: async (projectPath, noteId) => {
    set({ isSyncing: true });

    try {
      const accessToken = await invoke<string | null>("get_access_token");
      if (!accessToken) {
        throw new Error("Not logged in");
      }

      const result = await invoke<NoteSyncResult>("push_note", {
        projectPath,
        noteId,
        accessToken,
      });

      // Reload sync status
      await get().loadNotesSyncStatus(projectPath);

      set({ isSyncing: false });
      return result;
    } catch (error) {
      set({ isSyncing: false });
      throw error;
    }
  },

  getNoteSyncStatus: (noteId) => {
    return get().notesSyncStatus.get(noteId);
  },
}));
