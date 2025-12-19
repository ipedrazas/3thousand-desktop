import { create } from 'zustand';
import { invoke } from '@tauri-apps/api/core';

export interface Character {
  id: string;
  name: string;
  description: string;
  color: string;
  group_id: string | null;
  created_at: number;
}

export interface CharacterGroup {
  id: string;
  name: string;
  created_at: number;
}

interface CreateCharacterInput {
  name: string;
  description?: string;
  color?: string;
  group_id?: string;
}

interface CharacterState {
  characters: Character[];
  groups: CharacterGroup[];
  isLoading: boolean;

  // Actions
  loadCharacters: (projectPath: string) => Promise<void>;
  createCharacter: (projectPath: string, input: CreateCharacterInput) => Promise<Character>;
  updateCharacter: (projectPath: string, id: string, updates: Partial<CreateCharacterInput>) => Promise<void>;
  deleteCharacter: (projectPath: string, id: string) => Promise<void>;

  // Groups
  loadGroups: (projectPath: string) => Promise<void>;
  createGroup: (projectPath: string, name: string) => Promise<CharacterGroup>;
  deleteGroup: (projectPath: string, id: string) => Promise<void>;

  // Chapter associations
  addToChapter: (projectPath: string, chapterFilename: string, characterId: string) => Promise<void>;
  removeFromChapter: (projectPath: string, chapterFilename: string, characterId: string) => Promise<void>;
  getChapterCharacters: (projectPath: string, chapterFilename: string) => Promise<string[]>;
}

export const useCharacterStore = create<CharacterState>((set, get) => ({
  characters: [],
  groups: [],
  isLoading: false,

  loadCharacters: async (projectPath) => {
    set({ isLoading: true });
    try {
      const characters = await invoke<Character[]>('list_characters', { projectPath });
      set({ characters, isLoading: false });
    } catch (err) {
      console.error('Failed to load characters:', err);
      set({ isLoading: false });
    }
  },

  createCharacter: async (projectPath, input) => {
    const character = await invoke<Character>('create_character', { projectPath, input });
    set((state) => ({ characters: [...state.characters, character] }));
    return character;
  },

  updateCharacter: async (projectPath, id, updates) => {
    await invoke('update_character', {
      projectPath,
      id,
      name: updates.name,
      description: updates.description,
      color: updates.color,
      groupId: updates.group_id,
    });
    // Reload to get fresh data
    await get().loadCharacters(projectPath);
  },

  deleteCharacter: async (projectPath, id) => {
    await invoke('delete_character', { projectPath, id });
    set((state) => ({
      characters: state.characters.filter((c) => c.id !== id),
    }));
  },

  loadGroups: async (projectPath) => {
    try {
      const groups = await invoke<CharacterGroup[]>('list_character_groups', { projectPath });
      set({ groups });
    } catch (err) {
      console.error('Failed to load character groups:', err);
    }
  },

  createGroup: async (projectPath, name) => {
    const group = await invoke<CharacterGroup>('create_character_group', { projectPath, name });
    set((state) => ({ groups: [...state.groups, group] }));
    return group;
  },

  deleteGroup: async (projectPath, id) => {
    await invoke('delete_character_group', { projectPath, id });
    set((state) => ({
      groups: state.groups.filter((g) => g.id !== id),
    }));
  },

  addToChapter: async (projectPath, chapterFilename, characterId) => {
    await invoke('add_character_to_chapter', { projectPath, chapterFilename, characterId });
  },

  removeFromChapter: async (projectPath, chapterFilename, characterId) => {
    await invoke('remove_character_from_chapter', { projectPath, chapterFilename, characterId });
  },

  getChapterCharacters: async (projectPath, chapterFilename) => {
    return invoke<string[]>('get_chapter_characters', { projectPath, chapterFilename });
  },
}));
