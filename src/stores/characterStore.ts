import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import type {
  CharacterProfile,
  CharacterVoiceSample,
  CharacterVerbalPattern,
  CharacterScenario,
  EmotionType,
} from "../types";
import { toastError } from "./toastStore";
import { errorMessage } from "../lib/errors";

export interface Character {
  id: string;
  name: string;
  description: string;
  color: string;
  group_id: string | null;
  // Main character this one is nested under, if any (a "sub-character").
  parent_id: string | null;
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

// Rust response types (snake_case)
interface RustCharacterProfile {
  character_id: string;
  external_goal: string;
  internal_need: string;
  fear: string;
  limiting_belief: string;
  challenge_response: string;
  under_pressure: string;
  updated_at: number;
}

interface RustVoiceSample {
  id: string;
  character_id: string;
  emotion: string;
  sample_text: string;
  created_at: number;
  updated_at: number;
}

interface RustVerbalPattern {
  id: string;
  character_id: string;
  pattern: string;
  created_at: number;
}

interface RustScenario {
  id: string;
  character_id: string;
  scenario_type: string;
  scenario_key: string | null;
  scenario_title: string;
  response: string;
  created_at: number;
  updated_at: number;
}

// Convert Rust types to TypeScript types
function toProfile(rust: RustCharacterProfile): CharacterProfile {
  return {
    characterId: rust.character_id,
    externalGoal: rust.external_goal,
    internalNeed: rust.internal_need,
    fear: rust.fear,
    limitingBelief: rust.limiting_belief,
    challengeResponse: rust.challenge_response,
    underPressure: rust.under_pressure,
    updatedAt: rust.updated_at,
  };
}

function toVoiceSample(rust: RustVoiceSample): CharacterVoiceSample {
  return {
    id: rust.id,
    characterId: rust.character_id,
    emotion: rust.emotion as EmotionType,
    sampleText: rust.sample_text,
    createdAt: rust.created_at,
    updatedAt: rust.updated_at,
  };
}

function toVerbalPattern(rust: RustVerbalPattern): CharacterVerbalPattern {
  return {
    id: rust.id,
    characterId: rust.character_id,
    pattern: rust.pattern,
    createdAt: rust.created_at,
  };
}

function toScenario(rust: RustScenario): CharacterScenario {
  return {
    id: rust.id,
    characterId: rust.character_id,
    scenarioType: rust.scenario_type as "default" | "custom",
    scenarioKey: rust.scenario_key,
    scenarioTitle: rust.scenario_title,
    response: rust.response,
    createdAt: rust.created_at,
    updatedAt: rust.updated_at,
  };
}

interface CharacterState {
  characters: Character[];
  groups: CharacterGroup[];
  isLoading: boolean;

  // Character profile data (keyed by character ID)
  profiles: Map<string, CharacterProfile>;
  voiceSamples: Map<string, CharacterVoiceSample[]>;
  verbalPatterns: Map<string, CharacterVerbalPattern[]>;
  scenarios: Map<string, CharacterScenario[]>;

  // Actions
  loadCharacters: (projectPath: string) => Promise<void>;
  createCharacter: (
    projectPath: string,
    input: CreateCharacterInput,
  ) => Promise<Character>;
  updateCharacter: (
    projectPath: string,
    id: string,
    updates: Partial<CreateCharacterInput>,
  ) => Promise<void>;
  deleteCharacter: (projectPath: string, id: string) => Promise<void>;
  moveCharacter: (
    projectPath: string,
    id: string,
    parentId: string | null,
  ) => Promise<void>;

  // Groups
  loadGroups: (projectPath: string) => Promise<void>;
  createGroup: (projectPath: string, name: string) => Promise<CharacterGroup>;
  deleteGroup: (projectPath: string, id: string) => Promise<void>;

  // Chapter associations
  addToChapter: (
    projectPath: string,
    chapterFilename: string,
    characterId: string,
  ) => Promise<void>;
  removeFromChapter: (
    projectPath: string,
    chapterFilename: string,
    characterId: string,
  ) => Promise<void>;
  getChapterCharacters: (
    projectPath: string,
    chapterFilename: string,
  ) => Promise<string[]>;

  // Profile actions
  loadProfile: (
    projectPath: string,
    characterId: string,
  ) => Promise<CharacterProfile>;
  updateProfile: (
    projectPath: string,
    characterId: string,
    updates: Partial<Omit<CharacterProfile, "characterId" | "updatedAt">>,
  ) => Promise<void>;

  // Voice sample actions
  loadVoiceSamples: (
    projectPath: string,
    characterId: string,
  ) => Promise<CharacterVoiceSample[]>;
  updateVoiceSample: (
    projectPath: string,
    characterId: string,
    emotion: EmotionType,
    sampleText: string,
  ) => Promise<CharacterVoiceSample>;

  // Verbal pattern actions
  loadVerbalPatterns: (
    projectPath: string,
    characterId: string,
  ) => Promise<CharacterVerbalPattern[]>;
  createVerbalPattern: (
    projectPath: string,
    characterId: string,
    pattern: string,
  ) => Promise<CharacterVerbalPattern>;
  deleteVerbalPattern: (
    projectPath: string,
    id: string,
    characterId: string,
  ) => Promise<void>;

  // Scenario actions
  loadScenarios: (
    projectPath: string,
    characterId: string,
  ) => Promise<CharacterScenario[]>;
  seedDefaultScenarios: (
    projectPath: string,
    characterId: string,
  ) => Promise<void>;
  updateScenario: (
    projectPath: string,
    id: string,
    response: string,
    characterId: string,
  ) => Promise<void>;
  createCustomScenario: (
    projectPath: string,
    characterId: string,
    title: string,
  ) => Promise<CharacterScenario>;
  deleteScenario: (
    projectPath: string,
    id: string,
    characterId: string,
  ) => Promise<void>;
}

export const useCharacterStore = create<CharacterState>((set, get) => ({
  characters: [],
  groups: [],
  isLoading: false,
  profiles: new Map(),
  voiceSamples: new Map(),
  verbalPatterns: new Map(),
  scenarios: new Map(),

  loadCharacters: async (projectPath) => {
    set({ isLoading: true });
    try {
      const characters = await invoke<Character[]>("list_characters", {
        projectPath,
      });
      set({ characters, isLoading: false });
    } catch (err) {
      console.error("Failed to load characters:", err);
      toastError(`Failed to load characters: ${errorMessage(err)}`);
      set({ isLoading: false });
    }
  },

  createCharacter: async (projectPath, input) => {
    const character = await invoke<Character>("create_character", {
      projectPath,
      input,
    });
    set((state) => ({ characters: [...state.characters, character] }));
    // Seed default scenarios for new character
    await get().seedDefaultScenarios(projectPath, character.id);
    return character;
  },

  updateCharacter: async (projectPath, id, updates) => {
    await invoke("update_character", {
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
    await invoke("delete_character", { projectPath, id });
    set((state) => ({
      characters: state.characters.filter((c) => c.id !== id),
      // Clean up related data from maps
      profiles: new Map([...state.profiles].filter(([key]) => key !== id)),
      voiceSamples: new Map(
        [...state.voiceSamples].filter(([key]) => key !== id),
      ),
      verbalPatterns: new Map(
        [...state.verbalPatterns].filter(([key]) => key !== id),
      ),
      scenarios: new Map([...state.scenarios].filter(([key]) => key !== id)),
    }));
  },

  moveCharacter: async (projectPath, id, parentId) => {
    // Await the command first: it rejects invalid moves (self-parenting,
    // nesting past one level), so we only touch state once it succeeds.
    await invoke("move_character", { projectPath, id, parentId });
    set((state) => ({
      characters: state.characters.map((c) =>
        c.id === id ? { ...c, parent_id: parentId } : c,
      ),
    }));
  },

  loadGroups: async (projectPath) => {
    try {
      const groups = await invoke<CharacterGroup[]>("list_character_groups", {
        projectPath,
      });
      set({ groups });
    } catch (err) {
      console.error("Failed to load character groups:", err);
      toastError(`Failed to load character groups: ${errorMessage(err)}`);
    }
  },

  createGroup: async (projectPath, name) => {
    const group = await invoke<CharacterGroup>("create_character_group", {
      projectPath,
      name,
    });
    set((state) => ({ groups: [...state.groups, group] }));
    return group;
  },

  deleteGroup: async (projectPath, id) => {
    await invoke("delete_character_group", { projectPath, id });
    set((state) => ({
      groups: state.groups.filter((g) => g.id !== id),
    }));
  },

  addToChapter: async (projectPath, chapterFilename, characterId) => {
    await invoke("add_character_to_chapter", {
      projectPath,
      chapterFilename,
      characterId,
    });
  },

  removeFromChapter: async (projectPath, chapterFilename, characterId) => {
    await invoke("remove_character_from_chapter", {
      projectPath,
      chapterFilename,
      characterId,
    });
  },

  getChapterCharacters: async (projectPath, chapterFilename) => {
    return invoke<string[]>("get_chapter_characters", {
      projectPath,
      chapterFilename,
    });
  },

  // Profile actions
  loadProfile: async (projectPath, characterId) => {
    const rustProfile = await invoke<RustCharacterProfile>(
      "get_character_profile",
      {
        projectPath,
        characterId,
      },
    );
    const profile = toProfile(rustProfile);
    set((state) => {
      const newProfiles = new Map(state.profiles);
      newProfiles.set(characterId, profile);
      return { profiles: newProfiles };
    });
    return profile;
  },

  updateProfile: async (projectPath, characterId, updates) => {
    await invoke("update_character_profile", {
      projectPath,
      characterId,
      profile: {
        externalGoal: updates.externalGoal,
        internalNeed: updates.internalNeed,
        fear: updates.fear,
        limitingBelief: updates.limitingBelief,
        challengeResponse: updates.challengeResponse,
        underPressure: updates.underPressure,
      },
    });
    // Reload profile to get updated data
    await get().loadProfile(projectPath, characterId);
  },

  // Voice sample actions
  loadVoiceSamples: async (projectPath, characterId) => {
    const rustSamples = await invoke<RustVoiceSample[]>("list_voice_samples", {
      projectPath,
      characterId,
    });
    const samples = rustSamples.map(toVoiceSample);
    set((state) => {
      const newSamples = new Map(state.voiceSamples);
      newSamples.set(characterId, samples);
      return { voiceSamples: newSamples };
    });
    return samples;
  },

  updateVoiceSample: async (projectPath, characterId, emotion, sampleText) => {
    const rustSample = await invoke<RustVoiceSample>("update_voice_sample", {
      projectPath,
      characterId,
      emotion,
      sampleText,
    });
    const sample = toVoiceSample(rustSample);
    // Update in store
    set((state) => {
      const currentSamples = state.voiceSamples.get(characterId) ?? [];
      const existingIndex = currentSamples.findIndex(
        (s) => s.emotion === emotion,
      );
      const newSamples =
        existingIndex >= 0
          ? [
              ...currentSamples.slice(0, existingIndex),
              sample,
              ...currentSamples.slice(existingIndex + 1),
            ]
          : [...currentSamples, sample];
      const newMap = new Map(state.voiceSamples);
      newMap.set(characterId, newSamples);
      return { voiceSamples: newMap };
    });
    return sample;
  },

  // Verbal pattern actions
  loadVerbalPatterns: async (projectPath, characterId) => {
    const rustPatterns = await invoke<RustVerbalPattern[]>(
      "list_verbal_patterns",
      {
        projectPath,
        characterId,
      },
    );
    const patterns = rustPatterns.map(toVerbalPattern);
    set((state) => {
      const newPatterns = new Map(state.verbalPatterns);
      newPatterns.set(characterId, patterns);
      return { verbalPatterns: newPatterns };
    });
    return patterns;
  },

  createVerbalPattern: async (projectPath, characterId, pattern) => {
    const rustPattern = await invoke<RustVerbalPattern>(
      "create_verbal_pattern",
      {
        projectPath,
        characterId,
        pattern,
      },
    );
    const newPattern = toVerbalPattern(rustPattern);
    set((state) => {
      const currentPatterns = state.verbalPatterns.get(characterId) ?? [];
      const newMap = new Map(state.verbalPatterns);
      newMap.set(characterId, [...currentPatterns, newPattern]);
      return { verbalPatterns: newMap };
    });
    return newPattern;
  },

  deleteVerbalPattern: async (projectPath, id, characterId) => {
    await invoke("delete_verbal_pattern", { projectPath, id });
    set((state) => {
      const currentPatterns = state.verbalPatterns.get(characterId) ?? [];
      const newMap = new Map(state.verbalPatterns);
      newMap.set(
        characterId,
        currentPatterns.filter((p) => p.id !== id),
      );
      return { verbalPatterns: newMap };
    });
  },

  // Scenario actions
  loadScenarios: async (projectPath, characterId) => {
    const rustScenarios = await invoke<RustScenario[]>("list_scenarios", {
      projectPath,
      characterId,
    });
    const scenarios = rustScenarios.map(toScenario);
    set((state) => {
      const newScenarios = new Map(state.scenarios);
      newScenarios.set(characterId, scenarios);
      return { scenarios: newScenarios };
    });
    return scenarios;
  },

  seedDefaultScenarios: async (projectPath, characterId) => {
    await invoke("seed_default_scenarios", { projectPath, characterId });
  },

  updateScenario: async (projectPath, id, response, characterId) => {
    await invoke("update_scenario", { projectPath, id, response });
    // Reload scenarios
    await get().loadScenarios(projectPath, characterId);
  },

  createCustomScenario: async (projectPath, characterId, scenarioTitle) => {
    const rustScenario = await invoke<RustScenario>("create_custom_scenario", {
      projectPath,
      characterId,
      scenarioTitle,
    });
    const scenario = toScenario(rustScenario);
    set((state) => {
      const currentScenarios = state.scenarios.get(characterId) ?? [];
      const newMap = new Map(state.scenarios);
      newMap.set(characterId, [...currentScenarios, scenario]);
      return { scenarios: newMap };
    });
    return scenario;
  },

  deleteScenario: async (projectPath, id, characterId) => {
    await invoke("delete_scenario", { projectPath, id });
    set((state) => {
      const currentScenarios = state.scenarios.get(characterId) ?? [];
      const newMap = new Map(state.scenarios);
      newMap.set(
        characterId,
        currentScenarios.filter((s) => s.id !== id),
      );
      return { scenarios: newMap };
    });
  },
}));
