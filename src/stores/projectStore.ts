import { create } from 'zustand';
import { invoke } from '@tauri-apps/api/core';
import type { Project, ProjectConfig, Chapter, RecentProject } from '../types';

interface ProjectState {
  // Current project
  project: Project | null;
  chapters: Chapter[];
  selectedChapterId: string | null;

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

  // Chapter actions
  selectChapter: (filename: string | null) => void;
  refreshChapters: () => Promise<void>;
  createChapter: (title: string) => Promise<void>;
  deleteChapter: (filename: string) => Promise<void>;
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  project: null,
  chapters: [],
  selectedChapterId: null,
  isLoading: false,
  error: null,
  recentProjects: [],

  createProject: async (path, name, author) => {
    set({ isLoading: true, error: null });
    try {
      await invoke('create_project', { path, name, author });
      const config = await invoke<ProjectConfig>('open_project', { path });
      const chapters = await invoke<Chapter[]>('list_chapters', { projectPath: path });

      set({
        project: { path, config },
        chapters,
        selectedChapterId: chapters[0]?.filename || null,
        isLoading: false,
      });
    } catch (err) {
      set({ error: String(err), isLoading: false });
    }
  },

  openProject: async (path) => {
    set({ isLoading: true, error: null });
    try {
      const config = await invoke<ProjectConfig>('open_project', { path });
      const chapters = await invoke<Chapter[]>('list_chapters', { projectPath: path });

      set({
        project: { path, config },
        chapters,
        selectedChapterId: chapters[0]?.filename || null,
        isLoading: false,
      });
    } catch (err) {
      set({ error: String(err), isLoading: false });
    }
  },

  closeProject: () => {
    set({
      project: null,
      chapters: [],
      selectedChapterId: null,
      error: null,
    });
  },

  loadRecentProjects: async (appDataDir) => {
    try {
      const projects = await invoke<RecentProject[]>('get_recent_projects', { appDataDir });
      set({ recentProjects: projects });
    } catch (err) {
      console.error('Failed to load recent projects:', err);
    }
  },

  selectChapter: (filename) => {
    set({ selectedChapterId: filename });
  },

  refreshChapters: async () => {
    const { project } = get();
    if (!project) return;

    try {
      const chapters = await invoke<Chapter[]>('list_chapters', { projectPath: project.path });
      set({ chapters });
    } catch (err) {
      console.error('Failed to refresh chapters:', err);
    }
  },

  createChapter: async (title) => {
    const { project, chapters } = get();
    if (!project) return;

    // Generate filename with numeric prefix
    const nextNum = String(chapters.length + 1).padStart(3, '0');
    const slug = title.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    const filename = `${nextNum}-${slug}.md`;
    const content = `# ${title}\n\n`;

    try {
      await invoke('save_chapter', {
        projectPath: project.path,
        filename,
        content,
      });
      await get().refreshChapters();
      set({ selectedChapterId: filename });
    } catch (err) {
      console.error('Failed to create chapter:', err);
    }
  },

  deleteChapter: async (filename) => {
    const { project, selectedChapterId } = get();
    if (!project) return;

    try {
      await invoke('delete_chapter', { projectPath: project.path, filename });
      await get().refreshChapters();

      // Select another chapter if we deleted the selected one
      if (selectedChapterId === filename) {
        const { chapters } = get();
        set({ selectedChapterId: chapters[0]?.filename || null });
      }
    } catch (err) {
      console.error('Failed to delete chapter:', err);
    }
  },
}));
