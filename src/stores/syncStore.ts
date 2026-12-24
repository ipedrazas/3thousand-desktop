import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import type { SyncStatus } from "../types";

export interface SyncMetadata {
  chapter_filename: string;
  remote_id: string | null;
  remote_version: number;
  last_synced_at: number | null;
  sync_status: SyncStatus | "new";
  content_hash: string | null;
}

export interface SyncResult {
  chapter_filename: string;
  action: "created" | "updated" | "conflict" | "unchanged";
  remote_id: string | null;
}

interface SyncState {
  isSyncing: boolean;
  lastSyncedAt: number | null;
  syncError: string | null;
  chapterSyncStatus: Map<string, SyncMetadata>;

  // Actions
  pullStories: (projectPath: string) => Promise<SyncResult[]>;
  pushChapter: (
    projectPath: string,
    chapterFilename: string,
  ) => Promise<SyncResult>;
  loadSyncStatus: (projectPath: string) => Promise<void>;
  getSyncStatus: (chapterFilename: string) => SyncMetadata | undefined;
  clearError: () => void;
}

export const useSyncStore = create<SyncState>()((set, get) => ({
  isSyncing: false,
  lastSyncedAt: null,
  syncError: null,
  chapterSyncStatus: new Map(),

  pullStories: async (projectPath: string) => {
    set({ isSyncing: true, syncError: null });

    try {
      // Get access token
      const accessToken = await invoke<string | null>("get_access_token");
      if (!accessToken) {
        throw new Error("Not logged in");
      }

      const results = await invoke<SyncResult[]>("pull_stories", {
        projectPath,
        accessToken,
      });

      // Reload sync status after pull
      await get().loadSyncStatus(projectPath);

      set({
        isSyncing: false,
        lastSyncedAt: Date.now(),
      });

      return results;
    } catch (error) {
      const errorMessage = typeof error === "string" ? error : "Failed to sync";
      set({
        isSyncing: false,
        syncError: errorMessage,
      });
      throw new Error(errorMessage, { cause: error });
    }
  },

  pushChapter: async (projectPath: string, chapterFilename: string) => {
    set({ isSyncing: true, syncError: null });

    try {
      // Get access token
      const accessToken = await invoke<string | null>("get_access_token");
      if (!accessToken) {
        throw new Error("Not logged in");
      }

      const result = await invoke<SyncResult>("push_chapter", {
        projectPath,
        chapterFilename,
        accessToken,
      });

      // Reload sync status after push
      await get().loadSyncStatus(projectPath);

      set({
        isSyncing: false,
        lastSyncedAt: Date.now(),
      });

      return result;
    } catch (error) {
      const errorMessage =
        typeof error === "string" ? error : "Failed to publish";
      set({
        isSyncing: false,
        syncError: errorMessage,
      });
      throw new Error(errorMessage, { cause: error });
    }
  },

  loadSyncStatus: async (projectPath: string) => {
    try {
      const metadata = await invoke<SyncMetadata[]>("get_sync_status", {
        projectPath,
      });

      const statusMap = new Map<string, SyncMetadata>();
      for (const meta of metadata) {
        statusMap.set(meta.chapter_filename, meta);
      }

      set({ chapterSyncStatus: statusMap });
    } catch (error) {
      console.error("Failed to load sync status:", error);
    }
  },

  getSyncStatus: (chapterFilename: string) => {
    return get().chapterSyncStatus.get(chapterFilename);
  },

  clearError: () => {
    set({ syncError: null });
  },
}));

// Helper to format last synced time
export function formatLastSynced(timestamp: number | null): string {
  if (!timestamp) return "Never";

  const now = Date.now();
  const diff = now - timestamp;

  if (diff < 60000) return "Just now";
  if (diff < 3600000) return `${String(Math.floor(diff / 60000))} min ago`;
  if (diff < 86400000) return `${String(Math.floor(diff / 3600000))} hours ago`;
  return new Date(timestamp).toLocaleDateString();
}
