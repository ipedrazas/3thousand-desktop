import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";

export interface SharedStory {
  id: string;
  title: string;
  content: string;
  author_id: string;
  author_name?: string;
  privacy_level?: string;
  word_count: number;
  created_at: string;
  updated_at: string;
}

interface SharedStoriesState {
  stories: SharedStory[];
  isLoading: boolean;
  error: string | null;
  selectedStoryId: string | null;
  selectedStory: SharedStory | null;

  // Actions
  loadSharedStories: () => Promise<void>;
  selectStory: (storyId: string | null) => void;
  getStory: (storyId: string) => Promise<SharedStory>;
  clearError: () => void;
}

export const useSharedStoriesStore = create<SharedStoriesState>((set, get) => ({
  stories: [],
  isLoading: false,
  error: null,
  selectedStoryId: null,
  selectedStory: null,

  loadSharedStories: async () => {
    set({ isLoading: true, error: null });

    try {
      const accessToken = await invoke<string | null>("get_access_token");
      if (!accessToken) {
        throw new Error("Not logged in");
      }

      const stories = await invoke<SharedStory[]>("get_shared_stories", {
        accessToken,
      });

      set({ stories, isLoading: false });
    } catch (error) {
      const errorMessage =
        typeof error === "string" ? error : "Failed to load shared stories";
      set({ isLoading: false, error: errorMessage });
    }
  },

  selectStory: (storyId) => {
    if (storyId === null) {
      set({ selectedStoryId: null, selectedStory: null });
      return;
    }

    const story = get().stories.find((s) => s.id === storyId);
    set({ selectedStoryId: storyId, selectedStory: story ?? null });

    // If story not in list, fetch it
    if (!story) {
      get()
        .getStory(storyId)
        .then((fetchedStory) => {
          set({ selectedStory: fetchedStory });
        })
        .catch(console.error);
    }
  },

  getStory: async (storyId) => {
    const accessToken = await invoke<string | null>("get_access_token");
    if (!accessToken) {
      throw new Error("Not logged in");
    }

    const story = await invoke<SharedStory>("get_story", {
      storyId,
      accessToken,
    });

    return story;
  },

  clearError: () => {
    set({ error: null });
  },
}));
