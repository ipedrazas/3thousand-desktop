import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import { toastError } from "./toastStore";
import { errorMessage } from "../lib/errors";

export interface PlotThread {
  id: string;
  name: string;
  description: string;
  color: string;
  created_at: number;
}

interface CreatePlotThreadInput {
  name: string;
  description?: string;
  color?: string;
}

interface PlotThreadState {
  plotThreads: PlotThread[];
  isLoading: boolean;

  // Actions
  loadPlotThreads: (projectPath: string) => Promise<void>;
  createPlotThread: (
    projectPath: string,
    input: CreatePlotThreadInput,
  ) => Promise<PlotThread>;
  updatePlotThread: (
    projectPath: string,
    id: string,
    updates: Partial<CreatePlotThreadInput>,
  ) => Promise<void>;
  deletePlotThread: (projectPath: string, id: string) => Promise<void>;

  // Chapter associations
  addToChapter: (
    projectPath: string,
    chapterFilename: string,
    plotThreadId: string,
  ) => Promise<void>;
  removeFromChapter: (
    projectPath: string,
    chapterFilename: string,
    plotThreadId: string,
  ) => Promise<void>;
  getChapterPlotThreads: (
    projectPath: string,
    chapterFilename: string,
  ) => Promise<string[]>;
}

export const usePlotThreadStore = create<PlotThreadState>((set, get) => ({
  plotThreads: [],
  isLoading: false,

  loadPlotThreads: async (projectPath) => {
    set({ isLoading: true });
    try {
      const plotThreads = await invoke<PlotThread[]>("list_plot_threads", {
        projectPath,
      });
      set({ plotThreads, isLoading: false });
    } catch (err) {
      console.error("Failed to load plot threads:", err);
      toastError(`Failed to load plot threads: ${errorMessage(err)}`);
      set({ isLoading: false });
    }
  },

  createPlotThread: async (projectPath, input) => {
    const plotThread = await invoke<PlotThread>("create_plot_thread", {
      projectPath,
      input,
    });
    set((state) => ({ plotThreads: [...state.plotThreads, plotThread] }));
    return plotThread;
  },

  updatePlotThread: async (projectPath, id, updates) => {
    await invoke("update_plot_thread", {
      projectPath,
      id,
      name: updates.name,
      description: updates.description,
      color: updates.color,
    });
    await get().loadPlotThreads(projectPath);
  },

  deletePlotThread: async (projectPath, id) => {
    await invoke("delete_plot_thread", { projectPath, id });
    set((state) => ({
      plotThreads: state.plotThreads.filter((p) => p.id !== id),
    }));
  },

  addToChapter: async (projectPath, chapterFilename, plotThreadId) => {
    await invoke("add_plot_thread_to_chapter", {
      projectPath,
      chapterFilename,
      plotThreadId,
    });
  },

  removeFromChapter: async (projectPath, chapterFilename, plotThreadId) => {
    await invoke("remove_plot_thread_from_chapter", {
      projectPath,
      chapterFilename,
      plotThreadId,
    });
  },

  getChapterPlotThreads: async (projectPath, chapterFilename) => {
    return invoke<string[]>("get_chapter_plot_threads", {
      projectPath,
      chapterFilename,
    });
  },
}));
