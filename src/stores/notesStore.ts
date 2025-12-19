import { create } from 'zustand';
import { invoke } from '@tauri-apps/api/core';

export interface Note {
  id: string;
  title: string;
  content: string;
  category: string;
  created_at: number;
  updated_at: number;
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

  // Actions
  loadNotes: (projectPath: string) => Promise<void>;
  loadCategories: (projectPath: string) => Promise<void>;
  createNote: (projectPath: string, input: CreateNoteInput) => Promise<Note>;
  updateNote: (projectPath: string, id: string, updates: Partial<CreateNoteInput>) => Promise<void>;
  deleteNote: (projectPath: string, id: string) => Promise<void>;
  getNote: (projectPath: string, id: string) => Promise<Note>;
}

export const useNotesStore = create<NotesState>((set, get) => ({
  notes: [],
  categories: [],
  isLoading: false,

  loadNotes: async (projectPath) => {
    set({ isLoading: true });
    try {
      const notes = await invoke<Note[]>('list_notes', { projectPath });
      set({ notes, isLoading: false });
    } catch (err) {
      console.error('Failed to load notes:', err);
      set({ isLoading: false });
    }
  },

  loadCategories: async (projectPath) => {
    try {
      const categories = await invoke<string[]>('list_note_categories', { projectPath });
      set({ categories });
    } catch (err) {
      console.error('Failed to load categories:', err);
    }
  },

  createNote: async (projectPath, input) => {
    const note = await invoke<Note>('create_note', { projectPath, input });
    set((state) => ({ notes: [note, ...state.notes] }));
    // Reload categories in case a new one was added
    await get().loadCategories(projectPath);
    return note;
  },

  updateNote: async (projectPath, id, updates) => {
    await invoke('update_note', {
      projectPath,
      id,
      title: updates.title,
      content: updates.content,
      category: updates.category,
    });
    // Reload to get fresh data
    await get().loadNotes(projectPath);
    await get().loadCategories(projectPath);
  },

  deleteNote: async (projectPath, id) => {
    await invoke('delete_note', { projectPath, id });
    set((state) => ({
      notes: state.notes.filter((n) => n.id !== id),
    }));
    // Reload categories in case one became empty
    await get().loadCategories(projectPath);
  },

  getNote: async (projectPath, id) => {
    return invoke<Note>('get_note', { projectPath, id });
  },
}));
