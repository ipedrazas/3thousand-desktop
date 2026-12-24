import { describe, it, expect, beforeEach, vi } from "vitest";
import { useProjectStore } from "../projectStore";
import {
  setMockHandler,
  setMockHandlers,
  clearMockHandlers,
  expectInvoked,
  expectInvokedWith,
} from "../../test/mocks/tauri";
import type { Chapter, ProjectConfig, RecentProject } from "../../types";

// Mock editorStore
vi.mock("../editorStore", () => ({
  useEditorStore: {
    getState: () => ({
      reset: vi.fn(),
      loadChapter: vi.fn(),
    }),
  },
}));

// Mock tauri path API
vi.mock("@tauri-apps/api/path", () => ({
  appDataDir: () => Promise.resolve("/app/data"),
}));

describe("projectStore", () => {
  const mockConfig: ProjectConfig = {
    name: "Test Novel",
    author: "Test Author",
    created_at: "2024-01-01",
    daily_goal: 1000,
  };

  const mockChapter: Chapter = {
    filename: "001-chapter-one.md",
    title: "Chapter One",
    word_count: 1500,
    has_scenes: false,
    scenes: [],
    order: 1,
  };

  const mockChapter2: Chapter = {
    filename: "002-chapter-two.md",
    title: "Chapter Two",
    word_count: 2000,
    has_scenes: false,
    order: 2,
    scenes: [],
  };

  beforeEach(() => {
    useProjectStore.setState({
      project: null,
      chapters: [],
      selectedChapterId: null,
      selectedSceneId: null,
      isLoading: false,
      error: null,
      recentProjects: [],
    });
    clearMockHandlers();
  });

  describe("initial state", () => {
    it("has correct default values", () => {
      const state = useProjectStore.getState();
      expect(state.project).toBeNull();
      expect(state.chapters).toEqual([]);
      expect(state.selectedChapterId).toBeNull();
      expect(state.selectedSceneId).toBeNull();
      expect(state.isLoading).toBe(false);
      expect(state.error).toBeNull();
      expect(state.recentProjects).toEqual([]);
    });
  });

  describe("createProject", () => {
    it("creates a new project and opens it", async () => {
      setMockHandlers({
        create_project: () => undefined,
        open_project: () => mockConfig,
        list_chapters: () => [mockChapter],
        add_recent_project: () => undefined,
      });

      await useProjectStore
        .getState()
        .createProject("/path/to/project", "Test Novel", "Test Author");

      const state = useProjectStore.getState();
      expect(state.project?.path).toBe("/path/to/project");
      expect(state.project?.config.name).toBe("Test Novel");
      expect(state.chapters).toHaveLength(1);
      expect(state.selectedChapterId).toBe("001-chapter-one.md");
      expect(state.isLoading).toBe(false);
      expect(state.error).toBeNull();

      expectInvoked("create_project");
      expectInvoked("open_project");
      expectInvoked("add_recent_project");
    });

    it("handles creation error", async () => {
      setMockHandler("create_project", () => {
        throw new Error("Permission denied");
      });

      await useProjectStore
        .getState()
        .createProject("/path/to/project", "Test", "Author");

      const state = useProjectStore.getState();
      expect(state.error).toContain("Permission denied");
      expect(state.isLoading).toBe(false);
    });

    it("sets isLoading during creation", async () => {
      let loadingDuringCreate = false;
      setMockHandlers({
        create_project: () => {
          loadingDuringCreate = useProjectStore.getState().isLoading;
          return undefined;
        },
        open_project: () => mockConfig,
        list_chapters: () => [],
        add_recent_project: () => undefined,
      });

      await useProjectStore.getState().createProject("/path", "Test", "Author");

      expect(loadingDuringCreate).toBe(true);
      expect(useProjectStore.getState().isLoading).toBe(false);
    });
  });

  describe("openProject", () => {
    it("opens an existing project", async () => {
      setMockHandlers({
        open_project: () => mockConfig,
        list_chapters: () => [mockChapter, mockChapter2],
        add_recent_project: () => undefined,
      });

      await useProjectStore.getState().openProject("/path/to/project");

      const state = useProjectStore.getState();
      expect(state.project?.path).toBe("/path/to/project");
      expect(state.project?.config).toEqual(mockConfig);
      expect(state.chapters).toHaveLength(2);
      expect(state.selectedChapterId).toBe("001-chapter-one.md");
    });

    it("refuses to open when cloud-evicted files can't be downloaded", async () => {
      setMockHandlers({
        ensure_project_local: () => ({
          evicted: 3,
          downloaded: 0,
          unavailable: ["project.json", "database.sqlite", "chapters/a.md"],
          blocking: true,
        }),
        open_project: () => mockConfig,
      });

      await useProjectStore.getState().openProject("/path/to/project");

      const state = useProjectStore.getState();
      expect(state.project).toBeNull();
      expect(state.isLoading).toBe(false);
      expect(state.error).toContain("not downloaded on this Mac");
      expect(state.error).toContain("Keep Downloaded");
    });

    it("opens when only version history is unavailable", async () => {
      setMockHandlers({
        ensure_project_local: () => ({
          evicted: 2,
          downloaded: 1,
          unavailable: ["chapters/.versions/a/v1_1.md"],
          blocking: false,
        }),
        open_project: () => mockConfig,
        list_chapters: () => [mockChapter],
        add_recent_project: () => undefined,
      });

      await useProjectStore.getState().openProject("/path/to/project");

      expect(useProjectStore.getState().project?.path).toBe("/path/to/project");
      expect(useProjectStore.getState().error).toBeNull();
    });

    it("handles project with no chapters", async () => {
      setMockHandlers({
        open_project: () => mockConfig,
        list_chapters: () => [],
        add_recent_project: () => undefined,
      });

      await useProjectStore.getState().openProject("/path/to/project");

      const state = useProjectStore.getState();
      expect(state.chapters).toEqual([]);
      expect(state.selectedChapterId).toBeNull();
    });

    it("handles open error", async () => {
      setMockHandler("open_project", () => {
        throw new Error("Project not found");
      });

      await useProjectStore.getState().openProject("/invalid/path");

      const state = useProjectStore.getState();
      expect(state.error).toContain("Project not found");
    });
  });

  describe("closeProject", () => {
    it("clears project state", () => {
      useProjectStore.setState({
        project: { path: "/some/path", config: mockConfig },
        chapters: [mockChapter],
        selectedChapterId: "001-chapter-one.md",
        selectedSceneId: "scene.md",
        error: "some error",
      });

      useProjectStore.getState().closeProject();

      const state = useProjectStore.getState();
      expect(state.project).toBeNull();
      expect(state.chapters).toEqual([]);
      expect(state.selectedChapterId).toBeNull();
      expect(state.selectedSceneId).toBeNull();
      expect(state.error).toBeNull();
    });
  });

  describe("loadRecentProjects", () => {
    it("loads recent projects from app data", async () => {
      const recentProjects: RecentProject[] = [
        { name: "Novel 1", path: "/path/1", last_opened: "2024-01-01" },
        { name: "Novel 2", path: "/path/2", last_opened: "2024-01-02" },
      ];
      setMockHandler("get_recent_projects", () => recentProjects);

      await useProjectStore.getState().loadRecentProjects("/app/data");

      expect(useProjectStore.getState().recentProjects).toEqual(recentProjects);
      expectInvokedWith("get_recent_projects", { appDataDir: "/app/data" });
    });

    it("handles load error gracefully", async () => {
      setMockHandler("get_recent_projects", () => {
        throw new Error("Read error");
      });

      const consoleSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => undefined);

      await useProjectStore.getState().loadRecentProjects("/app/data");

      expect(consoleSpy).toHaveBeenCalled();
      consoleSpy.mockRestore();
    });
  });

  describe("selectChapter", () => {
    it("updates selected chapter id", () => {
      useProjectStore.getState().selectChapter("002-chapter-two.md");
      expect(useProjectStore.getState().selectedChapterId).toBe(
        "002-chapter-two.md",
      );
    });

    it("can set to null", () => {
      useProjectStore.setState({ selectedChapterId: "chapter.md" });
      useProjectStore.getState().selectChapter(null);
      expect(useProjectStore.getState().selectedChapterId).toBeNull();
    });
  });

  describe("refreshChapters", () => {
    it("reloads chapters from backend", async () => {
      useProjectStore.setState({
        project: { path: "/project/path", config: mockConfig },
        chapters: [],
      });
      setMockHandler("list_chapters", () => [mockChapter, mockChapter2]);

      await useProjectStore.getState().refreshChapters();

      expect(useProjectStore.getState().chapters).toHaveLength(2);
      expectInvokedWith("list_chapters", { projectPath: "/project/path" });
    });

    it("does nothing if no project is open", async () => {
      await useProjectStore.getState().refreshChapters();
      // No invoke should have been called - this is implicit
      // (we can't easily check that invoke wasn't called without more mock infrastructure)
    });

    it("handles refresh error gracefully", async () => {
      useProjectStore.setState({
        project: { path: "/project/path", config: mockConfig },
      });
      setMockHandler("list_chapters", () => {
        throw new Error("Error");
      });

      const consoleSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => undefined);

      await useProjectStore.getState().refreshChapters();

      expect(consoleSpy).toHaveBeenCalled();
      consoleSpy.mockRestore();
    });
  });

  describe("createChapter", () => {
    it("creates a new chapter", async () => {
      const newChapter: Chapter = {
        filename: "001-new-chapter.md",
        title: "New Chapter",
        word_count: 0,
        scenes: [],
        order: 1,
        has_scenes: false,
      };

      useProjectStore.setState({
        project: { path: "/project/path", config: mockConfig },
        chapters: [],
      });
      setMockHandlers({
        save_chapter: () => undefined,
        list_chapters: () => [newChapter],
      });

      await useProjectStore.getState().createChapter("New Chapter");

      expect(useProjectStore.getState().selectedChapterId).toBe(
        "001-new-chapter.md",
      );
      expectInvoked("save_chapter");
    });

    it("generates correct filename with slug", async () => {
      let savedFilename = "";
      useProjectStore.setState({
        project: { path: "/project", config: mockConfig },
        chapters: [mockChapter, mockChapter2],
      });
      setMockHandlers({
        save_chapter: (args: unknown) => {
          savedFilename = (args as { filename: string }).filename;
          return undefined;
        },
        list_chapters: () => [],
      });

      await useProjectStore.getState().createChapter("The Third Chapter!");

      // Should be 003- since there are 2 existing chapters
      expect(savedFilename).toBe("003-the-third-chapter.md");
    });
  });

  describe("renameChapter", () => {
    it("renames a chapter", async () => {
      useProjectStore.setState({
        project: { path: "/project", config: mockConfig },
        selectedChapterId: "001-old-name.md",
      });
      setMockHandlers({
        rename_chapter: () => "001-new-name.md",
        list_chapters: () => [],
      });

      await useProjectStore
        .getState()
        .renameChapter("001-old-name.md", "New Name");

      expect(useProjectStore.getState().selectedChapterId).toBe(
        "001-new-name.md",
      );
      expectInvoked("rename_chapter");
    });

    it("does not update selectedChapterId if different chapter renamed", async () => {
      useProjectStore.setState({
        project: { path: "/project", config: mockConfig },
        selectedChapterId: "002-other.md",
      });
      setMockHandlers({
        rename_chapter: () => "001-new-name.md",
        list_chapters: () => [],
      });

      await useProjectStore
        .getState()
        .renameChapter("001-old-name.md", "New Name");

      expect(useProjectStore.getState().selectedChapterId).toBe("002-other.md");
    });
  });

  describe("deleteChapter", () => {
    it("deletes a chapter and selects another", async () => {
      useProjectStore.setState({
        project: { path: "/project", config: mockConfig },
        chapters: [mockChapter, mockChapter2],
        selectedChapterId: "001-chapter-one.md",
      });
      setMockHandlers({
        delete_chapter: () => undefined,
        list_chapters: () => [mockChapter2],
      });

      await useProjectStore.getState().deleteChapter("001-chapter-one.md");

      const state = useProjectStore.getState();
      expect(state.selectedChapterId).toBe("002-chapter-two.md");
      expect(state.selectedSceneId).toBeNull();
      expectInvoked("delete_chapter");
    });

    it("sets selectedChapterId to null when last chapter deleted", async () => {
      useProjectStore.setState({
        project: { path: "/project", config: mockConfig },
        chapters: [mockChapter],
        selectedChapterId: "001-chapter-one.md",
      });
      setMockHandlers({
        delete_chapter: () => undefined,
        list_chapters: () => [],
      });

      await useProjectStore.getState().deleteChapter("001-chapter-one.md");

      expect(useProjectStore.getState().selectedChapterId).toBeNull();
    });
  });

  describe("updateProjectConfig", () => {
    it("updates project configuration", async () => {
      useProjectStore.setState({
        project: { path: "/project", config: mockConfig },
      });
      setMockHandler("update_project_config", () => undefined);

      await useProjectStore
        .getState()
        .updateProjectConfig({ author: "New Author" });

      const state = useProjectStore.getState();
      expect(state.project?.config.author).toBe("New Author");
      expect(state.project?.config.name).toBe("Test Novel"); // preserved
      expectInvoked("update_project_config");
    });

    it("does nothing if no project is open", async () => {
      await useProjectStore.getState().updateProjectConfig({ name: "Test" });
      // Should not throw or change state
    });
  });

  describe("selectScene", () => {
    it("selects scene and its parent chapter", () => {
      useProjectStore.getState().selectScene("001-chapter", "001-scene.md");

      const state = useProjectStore.getState();
      expect(state.selectedChapterId).toBe("001-chapter");
      expect(state.selectedSceneId).toBe("001-scene.md");
    });

    it("can clear scene selection", () => {
      useProjectStore.setState({ selectedSceneId: "scene.md" });
      useProjectStore.getState().selectScene("001-chapter", null);

      expect(useProjectStore.getState().selectedSceneId).toBeNull();
    });
  });

  describe("createScene", () => {
    it("creates a scene in chapter", async () => {
      useProjectStore.setState({
        project: { path: "/project", config: mockConfig },
        selectedChapterId: "001-chapter.md",
      });
      setMockHandlers({
        create_scene: () => "001-new-scene.md",
        list_chapters: () => [],
      });

      await useProjectStore
        .getState()
        .createScene("001-chapter.md", "New Scene");

      const state = useProjectStore.getState();
      // Chapter becomes a folder when scene is added
      expect(state.selectedChapterId).toBe("001-chapter");
      expect(state.selectedSceneId).toBe("001-new-scene.md");
    });
  });

  describe("renameScene", () => {
    it("renames a scene", async () => {
      useProjectStore.setState({
        project: { path: "/project", config: mockConfig },
        selectedSceneId: "001-old.md",
      });
      setMockHandlers({
        rename_scene: () => "001-new.md",
        list_chapters: () => [],
      });

      await useProjectStore
        .getState()
        .renameScene("chapter", "001-old.md", "New Name");

      expect(useProjectStore.getState().selectedSceneId).toBe("001-new.md");
    });
  });

  describe("deleteScene", () => {
    it("deletes scene and selects another", async () => {
      const chapterWithScenes: Chapter = {
        filename: "001-chapter",
        title: "Chapter",
        word_count: 1000,
        has_scenes: true,
        order: 1,
        scenes: [
          {
            filename: "001-scene1.md",
            title: "Scene 1",
            word_count: 500,
            order: 1,
          },
          {
            filename: "002-scene2.md",
            title: "Scene 2",
            word_count: 500,
            order: 2,
          },
        ],
      };

      useProjectStore.setState({
        project: { path: "/project", config: mockConfig },
        chapters: [chapterWithScenes],
        selectedChapterId: "001-chapter",
        selectedSceneId: "001-scene1.md",
      });
      setMockHandlers({
        delete_scene: () => undefined,
        list_chapters: () => [
          {
            ...chapterWithScenes,
            scenes: [chapterWithScenes.scenes[1]],
          },
        ],
      });

      await useProjectStore
        .getState()
        .deleteScene("001-chapter", "001-scene1.md");

      expect(useProjectStore.getState().selectedSceneId).toBe("002-scene2.md");
    });
  });

  describe("reorderChapters", () => {
    it("reorders chapters and updates selection", async () => {
      useProjectStore.setState({
        project: { path: "/project", config: mockConfig },
        chapters: [mockChapter, mockChapter2],
        selectedChapterId: "001-chapter-one.md",
      });
      setMockHandlers({
        reorder_chapters: () => ["002-chapter-two.md", "001-chapter-one.md"],
        list_chapters: () => [],
      });

      await useProjectStore
        .getState()
        .reorderChapters(["002-chapter-two.md", "001-chapter-one.md"]);

      // The selected chapter moved from index 0 to index 1
      expect(useProjectStore.getState().selectedChapterId).toBe(
        "001-chapter-one.md",
      );
    });
  });

  describe("reorderScenes", () => {
    it("reorders scenes within a chapter", async () => {
      useProjectStore.setState({
        project: { path: "/project", config: mockConfig },
        selectedSceneId: "001-scene.md",
      });
      setMockHandlers({
        reorder_scenes: () => ["002-scene.md", "001-scene.md"],
        list_chapters: () => [],
      });

      await useProjectStore
        .getState()
        .reorderScenes("chapter", ["002-scene.md", "001-scene.md"]);

      expectInvokedWith("reorder_scenes", {
        projectPath: "/project",
        chapterFilename: "chapter",
        sceneFilenames: ["002-scene.md", "001-scene.md"],
      });
    });
  });
});
