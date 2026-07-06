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
  folder_id: string | null;
  created_at: number;
  updated_at: number;
}

export interface NoteFolder {
  id: string;
  name: string;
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
  folder_id?: string | null;
}

interface NotesState {
  notes: Note[];
  folders: NoteFolder[];
  isLoading: boolean;
  notesSyncStatus: Map<string, NoteSyncMetadata>;
  isSyncing: boolean;

  // Actions
  loadNotes: (projectPath: string) => Promise<void>;
  createNote: (projectPath: string, input: CreateNoteInput) => Promise<Note>;
  updateNote: (
    projectPath: string,
    id: string,
    updates: Partial<CreateNoteInput>,
  ) => Promise<void>;
  deleteNote: (projectPath: string, id: string) => Promise<void>;
  getNote: (projectPath: string, id: string) => Promise<Note>;
  // Folder actions
  loadFolders: (projectPath: string) => Promise<void>;
  createFolder: (projectPath: string, name: string) => Promise<NoteFolder>;
  renameFolder: (
    projectPath: string,
    id: string,
    name: string,
  ) => Promise<void>;
  deleteFolder: (projectPath: string, id: string) => Promise<void>;
  moveNoteToFolder: (
    projectPath: string,
    noteId: string,
    folderId: string | null,
  ) => Promise<void>;
  // Sync actions
  loadNotesSyncStatus: (projectPath: string) => Promise<void>;
  pullRemoteNotes: (projectPath: string) => Promise<NoteSyncResult[]>;
  pushNote: (projectPath: string, noteId: string) => Promise<NoteSyncResult>;
  getNoteSyncStatus: (noteId: string) => NoteSyncMetadata | undefined;
}

export const useNotesStore = create<NotesState>((set, get) => ({
  notes: [],
  folders: [],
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

  createNote: async (projectPath, input) => {
    const note = await invoke<Note>("create_note", { projectPath, input });
    set((state) => ({ notes: [note, ...state.notes] }));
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
  },

  deleteNote: async (projectPath, id) => {
    await invoke("delete_note", { projectPath, id });
    set((state) => ({
      notes: state.notes.filter((n) => n.id !== id),
    }));
  },

  getNote: async (projectPath, id) => {
    return invoke<Note>("get_note", { projectPath, id });
  },

  loadFolders: async (projectPath) => {
    try {
      const folders = await invoke<NoteFolder[]>("list_note_folders", {
        projectPath,
      });
      set({ folders });
    } catch (err) {
      console.error("Failed to load note folders:", err);
      toastError(`Failed to load note folders: ${errorMessage(err)}`);
    }
  },

  createFolder: async (projectPath, name) => {
    const folder = await invoke<NoteFolder>("create_note_folder", {
      projectPath,
      name,
    });
    await get().loadFolders(projectPath);
    return folder;
  },

  renameFolder: async (projectPath, id, name) => {
    await invoke("rename_note_folder", { projectPath, id, name });
    await get().loadFolders(projectPath);
  },

  deleteFolder: async (projectPath, id) => {
    await invoke("delete_note_folder", { projectPath, id });
    set((state) => ({
      folders: state.folders.filter((f) => f.id !== id),
      // The backend unfiles the folder's notes via ON DELETE SET NULL
      notes: state.notes.map((n) =>
        n.folder_id === id ? { ...n, folder_id: null } : n,
      ),
    }));
  },

  moveNoteToFolder: async (projectPath, noteId, folderId) => {
    await invoke("move_note_to_folder", {
      projectPath,
      id: noteId,
      folderId,
    });
    set((state) => ({
      notes: state.notes.map((n) =>
        n.id === noteId ? { ...n, folder_id: folderId } : n,
      ),
    }));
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
