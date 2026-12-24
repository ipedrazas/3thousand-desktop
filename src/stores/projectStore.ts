import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import type { Project, ProjectConfig, Chapter, RecentProject } from "../types";
import { useEditorStore } from "./editorStore";
import { toastError, toastInfo } from "./toastStore";
import { errorMessage } from "../lib/errors";

interface ProjectState {
  // Current project
  project: Project | null;
  chapters: Chapter[];
  selectedChapterId: string | null;
  selectedSceneId: string | null; // null means flat chapter or no scene selected

  // UI state
  isLoading: boolean;
  error: string | null;

  // Recent projects
  recentProjects: RecentProject[];

  // Actions
  createProject: (path: string, name: string, author: string) => Promise<void>;
  openProject: (path: string) => Promise<void>;
  closeProject: () => void;
  loadRecentProjects: (appDataDir: string) => Promise<void>;
  updateProjectConfig: (config: Partial<ProjectConfig>) => Promise<void>;

  // Chapter actions
  selectChapter: (filename: string | null) => void;
  refreshChapters: () => Promise<void>;
  createChapter: (title: string) => Promise<void>;
  renameChapter: (filename: string, newTitle: string) => Promise<void>;
  deleteChapter: (filename: string) => Promise<void>;

  // Scene actions
  selectScene: (chapterFilename: string, sceneFilename: string | null) => void;
  createScene: (chapterFilename: string, sceneTitle: string) => Promise<void>;
  renameScene: (
    chapterFilename: string,
    sceneFilename: string,
    newTitle: string,
  ) => Promise<void>;
  deleteScene: (
    chapterFilename: string,
    sceneFilename: string,
  ) => Promise<void>;

  // Reorder actions
  reorderChapters: (filenames: string[]) => Promise<void>;
  reorderScenes: (
    chapterFilename: string,
    sceneFilenames: string[],
  ) => Promise<void>;
  moveScene: (
    fromChapter: string,
    sceneFilename: string,
    toChapter: string,
    newIndex: number,
  ) => Promise<void>;
}

// Result of the backend pulling cloud-evicted files back onto this Mac
interface LocalAvailability {
  evicted: number;
  downloaded: number;
  unavailable: string[];
  blocking: boolean;
}

const KEEP_LOCAL_HINT =
  'To keep it available offline, right-click the project folder in Finder and choose "Keep Downloaded", or move it out of iCloud Drive.';

/**
 * Projects inside a synced folder (iCloud Drive covers ~/Documents when
 * Desktop & Documents sync is on) can have their file contents evicted by
 * macOS. Download whatever is missing before opening, and explain the
 * situation when that is impossible instead of surfacing a raw OS error.
 */
async function ensureProjectLocal(path: string): Promise<void> {
  const report = await invoke<LocalAvailability | undefined>(
    "ensure_project_local",
    { path },
  );
  if (!report || report.evicted === 0) return;

  const missing = String(report.unavailable.length);
  if (report.blocking) {
    throw new Error(
      `${missing} of this project's files are stored in the cloud and are not downloaded on this Mac, so it can't be opened offline. Connect to the internet and open it again. ${KEEP_LOCAL_HINT}`,
    );
  }
  if (report.unavailable.length > 0) {
    toastInfo(
      `${missing} version-history snapshots are stored in the cloud and couldn't be downloaded. Your manuscript is unaffected. ${KEEP_LOCAL_HINT}`,
    );
  } else {
    toastInfo(
      `macOS had moved ${String(report.downloaded)} of this project's files to the cloud; they have been downloaded again. ${KEEP_LOCAL_HINT}`,
    );
  }
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  project: null,
  chapters: [],
  selectedChapterId: null,
  selectedSceneId: null,
  isLoading: false,
  error: null,
  recentProjects: [],

  createProject: async (path, name, author) => {
    set({ isLoading: true, error: null });
    try {
      // Reset editor state first
      useEditorStore.getState().reset();

      await invoke("create_project", { path, name, author });
      const config = await invoke<ProjectConfig>("open_project", { path });
      const chapters = await invoke<Chapter[]>("list_chapters", {
        projectPath: path,
      });

      // Add to recent projects
      const { appDataDir } = await import("@tauri-apps/api/path");
      const appData = await appDataDir();
      await invoke("add_recent_project", { appDataDir: appData, name, path });

      const firstChapter = chapters[0]?.filename ?? null;
      set({
        project: { path, config },
        chapters,
        selectedChapterId: firstChapter,
        isLoading: false,
      });

      // Load first chapter content
      if (firstChapter) {
        await useEditorStore.getState().loadChapter(path, firstChapter);
      }
    } catch (err) {
      set({ error: errorMessage(err), isLoading: false });
    }
  },

  openProject: async (path) => {
    set({ isLoading: true, error: null });
    try {
      // Reset editor state first
      useEditorStore.getState().reset();

      await ensureProjectLocal(path);

      const config = await invoke<ProjectConfig>("open_project", { path });
      const chapters = await invoke<Chapter[]>("list_chapters", {
        projectPath: path,
      });

      // Add to recent projects
      const { appDataDir } = await import("@tauri-apps/api/path");
      const appData = await appDataDir();
      await invoke("add_recent_project", {
        appDataDir: appData,
        name: config.name,
        path,
      });

      const firstChapter = chapters[0]?.filename ?? null;
      set({
        project: { path, config },
        chapters,
        selectedChapterId: firstChapter,
        isLoading: false,
      });

      // Load first chapter content
      if (firstChapter) {
        await useEditorStore.getState().loadChapter(path, firstChapter);
      }
    } catch (err) {
      set({ error: errorMessage(err), isLoading: false });
    }
  },

  closeProject: () => {
    useEditorStore.getState().reset();
    set({
      project: null,
      chapters: [],
      selectedChapterId: null,
      selectedSceneId: null,
      error: null,
    });
  },

  loadRecentProjects: async (appDataDir) => {
    try {
      const projects = await invoke<RecentProject[]>("get_recent_projects", {
        appDataDir,
      });
      set({ recentProjects: projects });
    } catch (err) {
      console.error("Failed to load recent projects:", err);
      toastError(`Failed to load recent projects: ${errorMessage(err)}`);
    }
  },

  selectChapter: (filename) => {
    set({ selectedChapterId: filename });
  },

  refreshChapters: async () => {
    const { project } = get();
    if (!project) return;

    try {
      const chapters = await invoke<Chapter[]>("list_chapters", {
        projectPath: project.path,
      });
      set({ chapters });
    } catch (err) {
      console.error("Failed to refresh chapters:", err);
      toastError(`Failed to refresh chapters: ${errorMessage(err)}`);
    }
  },

  createChapter: async (title) => {
    const { project, chapters } = get();
    if (!project) return;

    // Generate filename with numeric prefix. Use the highest existing
    // prefix, not the count: after a deletion leaves a gap, counting would
    // reuse a prefix that is still taken
    const highestPrefix = chapters.reduce((max, chapter) => {
      const prefix = Number.parseInt(chapter.filename, 10);
      return Number.isNaN(prefix) ? max : Math.max(max, prefix);
    }, 0);
    const nextNum = String(highestPrefix + 1).padStart(3, "0");
    const slug = title
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9-]/g, "");
    const filename = `${nextNum}-${slug}.md`;
    const content = `# ${title}\n\n`;

    try {
      await invoke("save_chapter", {
        projectPath: project.path,
        filename,
        content,
      });
      await get().refreshChapters();
      set({ selectedChapterId: filename });
    } catch (err) {
      console.error("Failed to create chapter:", err);
      toastError(`Failed to create chapter: ${errorMessage(err)}`);
    }
  },

  renameChapter: async (filename, newTitle) => {
    const { project, selectedChapterId } = get();
    if (!project) return;

    try {
      const newFilename = await invoke<string>("rename_chapter", {
        projectPath: project.path,
        oldFilename: filename,
        newTitle,
      });
      await get().refreshChapters();

      // Update selected chapter if it was renamed
      if (selectedChapterId === filename) {
        set({ selectedChapterId: newFilename });
      }
    } catch (err) {
      console.error("Failed to rename chapter:", err);
      toastError(`Failed to rename chapter: ${errorMessage(err)}`);
    }
  },

  deleteChapter: async (filename) => {
    const { project, selectedChapterId } = get();
    if (!project) return;

    try {
      await invoke("delete_chapter", { projectPath: project.path, filename });
      await get().refreshChapters();

      // Select another chapter if we deleted the selected one
      if (selectedChapterId === filename) {
        const { chapters } = get();
        set({
          selectedChapterId: chapters[0]?.filename || null,
          selectedSceneId: null,
        });
      }
    } catch (err) {
      console.error("Failed to delete chapter:", err);
      toastError(`Failed to delete chapter: ${errorMessage(err)}`);
    }
  },

  // Project config
  updateProjectConfig: async (configUpdates) => {
    const { project } = get();
    if (!project) return;

    try {
      const newConfig = { ...project.config, ...configUpdates };
      await invoke("update_project_config", {
        path: project.path,
        config: newConfig,
      });
      set({
        project: { ...project, config: newConfig },
      });
    } catch (err) {
      console.error("Failed to update project config:", err);
      toastError(`Failed to update project settings: ${errorMessage(err)}`);
    }
  },

  // Scene actions
  selectScene: (chapterFilename, sceneFilename) => {
    set({ selectedChapterId: chapterFilename, selectedSceneId: sceneFilename });
  },

  createScene: async (chapterFilename, sceneTitle) => {
    const { project } = get();
    if (!project) return;

    try {
      const newSceneFilename = await invoke<string>("create_scene", {
        projectPath: project.path,
        chapterFilename,
        sceneTitle,
      });
      await get().refreshChapters();

      // After creating a scene, the chapter may have converted to a folder
      // Update the selected chapter to the folder name (without .md)
      const folderName = chapterFilename.replace(/\.md$/, "");
      set({ selectedChapterId: folderName, selectedSceneId: newSceneFilename });
    } catch (err) {
      console.error("Failed to create scene:", err);
      toastError(`Failed to create scene: ${errorMessage(err)}`);
    }
  },

  renameScene: async (chapterFilename, sceneFilename, newTitle) => {
    const { project, selectedSceneId } = get();
    if (!project) return;

    try {
      const newFilename = await invoke<string>("rename_scene", {
        projectPath: project.path,
        chapterFilename,
        oldSceneFilename: sceneFilename,
        newTitle,
      });
      await get().refreshChapters();

      // Update selected scene if it was renamed
      if (selectedSceneId === sceneFilename) {
        set({ selectedSceneId: newFilename });
      }
    } catch (err) {
      console.error("Failed to rename scene:", err);
      toastError(`Failed to rename scene: ${errorMessage(err)}`);
    }
  },

  deleteScene: async (chapterFilename, sceneFilename) => {
    const { project, selectedSceneId } = get();
    if (!project) return;

    try {
      await invoke("delete_scene", {
        projectPath: project.path,
        chapterFilename,
        sceneFilename,
      });
      await get().refreshChapters();

      // Select another scene if we deleted the selected one
      if (selectedSceneId === sceneFilename) {
        const { chapters } = get();
        const chapter = chapters.find((c) => c.filename === chapterFilename);
        set({ selectedSceneId: chapter?.scenes[0]?.filename ?? null });
      }
    } catch (err) {
      console.error("Failed to delete scene:", err);
      toastError(`Failed to delete scene: ${errorMessage(err)}`);
    }
  },

  // Reorder actions
  reorderChapters: async (filenames) => {
    const { project, selectedChapterId } = get();
    if (!project) return;

    try {
      const newFilenames = await invoke<string[]>("reorder_chapters", {
        projectPath: project.path,
        filenames,
      });
      await get().refreshChapters();

      // Update selected chapter if its filename changed
      if (selectedChapterId) {
        const oldIndex = filenames.indexOf(selectedChapterId);
        if (oldIndex !== -1 && newFilenames[oldIndex]) {
          set({ selectedChapterId: newFilenames[oldIndex] });
        }
      }
    } catch (err) {
      console.error("Failed to reorder chapters:", err);
      toastError(`Failed to reorder chapters: ${errorMessage(err)}`);
    }
  },

  reorderScenes: async (chapterFilename, sceneFilenames) => {
    const { project, selectedSceneId } = get();
    if (!project) return;

    try {
      const newFilenames = await invoke<string[]>("reorder_scenes", {
        projectPath: project.path,
        chapterFilename,
        sceneFilenames,
      });
      await get().refreshChapters();

      // Update selected scene if its filename changed
      if (selectedSceneId) {
        const oldIndex = sceneFilenames.indexOf(selectedSceneId);
        if (oldIndex !== -1 && newFilenames[oldIndex]) {
          set({ selectedSceneId: newFilenames[oldIndex] });
        }
      }
    } catch (err) {
      console.error("Failed to reorder scenes:", err);
      toastError(`Failed to reorder scenes: ${errorMessage(err)}`);
    }
  },

  moveScene: async (fromChapter, sceneFilename, toChapter, newIndex) => {
    const { project, selectedChapterId, selectedSceneId } = get();
    if (!project) return;

    try {
      const moved = await invoke<{
        chapter_filename: string;
        scene_filename: string;
      }>("move_scene", {
        projectPath: project.path,
        fromChapter,
        sceneFilename,
        toChapter,
        newIndex,
      });
      await get().refreshChapters();

      // Follow the scene to its new chapter if it was the selected one
      if (
        selectedChapterId === fromChapter &&
        selectedSceneId === sceneFilename
      ) {
        set({
          selectedChapterId: moved.chapter_filename,
          selectedSceneId: moved.scene_filename,
        });
      }
    } catch (err) {
      console.error("Failed to move scene:", err);
      toastError(`Failed to move scene: ${errorMessage(err)}`);
    }
  },
}));
