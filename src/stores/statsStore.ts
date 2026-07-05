import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import { toastError } from "./toastStore";
import { errorMessage } from "../lib/errors";

export interface DailyStats {
  date: string;
  words_written: number;
  goal: number;
}

interface StatsState {
  todayStats: DailyStats | null;
  statsHistory: DailyStats[];
  isLoading: boolean;
  sessionStartWordCount: number;

  // Actions
  loadTodayStats: (projectPath: string) => Promise<void>;
  addWords: (projectPath: string, words: number) => Promise<void>;
  setWords: (projectPath: string, words: number) => Promise<void>;
  setDailyGoal: (projectPath: string, goal: number) => Promise<void>;
  loadStatsRange: (projectPath: string, days: number) => Promise<void>;
  loadGlobalStatsRange: (appDataDir: string, days: number) => Promise<void>;
  setSessionStartWordCount: (count: number) => void;
}

export const useStatsStore = create<StatsState>((set, get) => ({
  todayStats: null,
  statsHistory: [],
  isLoading: false,
  sessionStartWordCount: 0,

  loadTodayStats: async (projectPath) => {
    set({ isLoading: true });
    try {
      const stats = await invoke<DailyStats>("get_today_stats", {
        projectPath,
      });
      set({ todayStats: stats, isLoading: false });
    } catch (err) {
      console.error("Failed to load today stats:", err);
      set({ isLoading: false });
    }
  },

  addWords: async (projectPath, words) => {
    try {
      const stats = await invoke<DailyStats>("add_words_today", {
        projectPath,
        words,
      });
      set({ todayStats: stats });
    } catch (err) {
      console.error("Failed to add words:", err);
    }
  },

  setWords: async (projectPath, words) => {
    try {
      const stats = await invoke<DailyStats>("set_words_today", {
        projectPath,
        words,
      });
      set({ todayStats: stats });
    } catch (err) {
      console.error("Failed to set words:", err);
    }
  },

  setDailyGoal: async (projectPath, goal) => {
    try {
      await invoke("set_daily_goal", { projectPath, goal });
      // Reload to get updated stats
      await get().loadTodayStats(projectPath);
    } catch (err) {
      console.error("Failed to set daily goal:", err);
      toastError(`Failed to set daily goal: ${errorMessage(err)}`);
    }
  },

  loadStatsRange: async (projectPath, days) => {
    try {
      const history = await invoke<DailyStats[]>("get_stats_range", {
        projectPath,
        days,
      });
      set({ statsHistory: history });
    } catch (err) {
      console.error("Failed to load stats range:", err);
    }
  },

  loadGlobalStatsRange: async (appDataDir, days) => {
    try {
      const history = await invoke<DailyStats[]>("get_global_stats_range", {
        appDataDir,
        days,
      });
      set({ statsHistory: history });
    } catch (err) {
      console.error("Failed to load global stats range:", err);
    }
  },

  setSessionStartWordCount: (count) => {
    set({ sessionStartWordCount: count });
  },
}));
