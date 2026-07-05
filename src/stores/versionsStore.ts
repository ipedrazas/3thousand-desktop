import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import type { Version } from "../types";
import { toastError } from "./toastStore";
import { errorMessage } from "../lib/errors";

interface VersionsState {
  versions: Version[];
  isLoading: boolean;
  previewContent: string | null;
  previewVersionId: string | null;

  // Actions
  loadVersions: (
    projectPath: string,
    chapterFilename: string,
    sceneFilename?: string | null,
  ) => Promise<void>;
  createVersion: (
    projectPath: string,
    chapterFilename: string,
    sceneFilename?: string | null,
    label?: string | null,
  ) => Promise<Version>;
  getVersionContent: (
    projectPath: string,
    chapterFilename: string,
    sceneFilename: string | null,
    versionId: string,
  ) => Promise<string>;
  restoreVersion: (
    projectPath: string,
    chapterFilename: string,
    sceneFilename: string | null,
    versionId: string,
  ) => Promise<string>;
  deleteVersion: (
    projectPath: string,
    chapterFilename: string,
    sceneFilename: string | null,
    versionId: string,
  ) => Promise<void>;
  updateVersionLabel: (
    projectPath: string,
    versionId: string,
    label: string | null,
  ) => Promise<void>;
  setPreview: (content: string | null, versionId: string | null) => void;
  clearVersions: () => void;
}

export const useVersionsStore = create<VersionsState>((set, get) => ({
  versions: [],
  isLoading: false,
  previewContent: null,
  previewVersionId: null,

  loadVersions: async (projectPath, chapterFilename, sceneFilename) => {
    set({ isLoading: true });
    try {
      const versions = await invoke<Version[]>("list_versions", {
        projectPath,
        chapterFilename,
        sceneFilename: sceneFilename ?? null,
      });
      set({ versions, isLoading: false });
    } catch (err) {
      console.error("Failed to load versions:", err);
      toastError(`Failed to load versions: ${errorMessage(err)}`);
      set({ versions: [], isLoading: false });
    }
  },

  createVersion: async (projectPath, chapterFilename, sceneFilename, label) => {
    const version = await invoke<Version>("create_version", {
      projectPath,
      chapterFilename,
      sceneFilename: sceneFilename ?? null,
      label: label ?? null,
    });
    set((state) => ({ versions: [version, ...state.versions] }));
    return version;
  },

  getVersionContent: async (
    projectPath,
    chapterFilename,
    sceneFilename,
    versionId,
  ) => {
    const content = await invoke<string>("get_version_content", {
      projectPath,
      chapterFilename,
      sceneFilename,
      versionId,
    });
    return content;
  },

  restoreVersion: async (
    projectPath,
    chapterFilename,
    sceneFilename,
    versionId,
  ) => {
    const content = await invoke<string>("restore_version", {
      projectPath,
      chapterFilename,
      sceneFilename,
      versionId,
    });
    // Reload versions since a new auto-save version was created
    await get().loadVersions(projectPath, chapterFilename, sceneFilename);
    // Clear preview
    set({ previewContent: null, previewVersionId: null });
    return content;
  },

  deleteVersion: async (
    projectPath,
    chapterFilename,
    sceneFilename,
    versionId,
  ) => {
    await invoke("delete_version", {
      projectPath,
      chapterFilename,
      sceneFilename,
      versionId,
    });
    set((state) => ({
      versions: state.versions.filter((v) => v.id !== versionId),
      previewContent:
        state.previewVersionId === versionId ? null : state.previewContent,
      previewVersionId:
        state.previewVersionId === versionId ? null : state.previewVersionId,
    }));
  },

  updateVersionLabel: async (projectPath, versionId, label) => {
    await invoke("update_version_label", {
      projectPath,
      versionId,
      label,
    });
    set((state) => ({
      versions: state.versions.map((v) =>
        v.id === versionId ? { ...v, label } : v,
      ),
    }));
  },

  setPreview: (content, versionId) => {
    set({ previewContent: content, previewVersionId: versionId });
  },

  clearVersions: () => {
    set({ versions: [], previewContent: null, previewVersionId: null });
  },
}));
