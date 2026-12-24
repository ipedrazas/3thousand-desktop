import { describe, it, expect, beforeEach, vi } from "vitest";
import { useEditorStore } from "../editorStore";
import {
  setMockHandler,
  clearMockHandlers,
  expectInvoked,
  expectInvokedWith,
  getInvokeCalls,
} from "../../test/mocks/tauri";
import type { Chapter } from "../../types";

// Mock projectStore: the chapter list loadChapter consults, plus the
// selection it writes back
const projectMock = vi.hoisted(() => ({
  chapters: [] as Chapter[],
  selection: {},
}));

vi.mock("../projectStore", () => ({
  useProjectStore: {
    getState: () => ({
      refreshChapters: vi.fn(),
      chapters: projectMock.chapters,
    }),
    setState: (partial: Record<string, unknown>) => {
      Object.assign(projectMock.selection, partial);
    },
  },
}));

const folderChapter = (sceneFilenames: string[]): Chapter => ({
  filename: "001-chapter-one",
  title: "Chapter One",
  order: 0,
  word_count: 0,
  has_scenes: true,
  scenes: sceneFilenames.map((filename, order) => ({
    filename,
    title: filename,
    order,
    word_count: 0,
  })),
});

describe("editorStore", () => {
  const initialState = {
    content: "",
    isDirty: false,
    currentChapterFilename: null,
    currentSceneFilename: null,
    projectPath: null,
    wordCount: 0,
    charCount: 0,
    charCountNoSpaces: 0,
    typewriterMode: true,
    focusMode: false,
  };

  beforeEach(() => {
    useEditorStore.setState(initialState);
    clearMockHandlers();
    projectMock.chapters = [];
    projectMock.selection = {};
  });

  describe("initial state", () => {
    it("has correct default values", () => {
      const state = useEditorStore.getState();
      expect(state.content).toBe("");
      expect(state.isDirty).toBe(false);
      expect(state.currentChapterFilename).toBeNull();
      expect(state.currentSceneFilename).toBeNull();
      expect(state.projectPath).toBeNull();
      expect(state.wordCount).toBe(0);
      expect(state.charCount).toBe(0);
      expect(state.charCountNoSpaces).toBe(0);
      expect(state.typewriterMode).toBe(true);
      expect(state.focusMode).toBe(false);
    });
  });

  describe("loadChapter", () => {
    it("loads a flat chapter file", async () => {
      const markdownContent = "# Chapter One\n\nThis is the first chapter.";
      setMockHandler("read_chapter", () => markdownContent);

      await useEditorStore
        .getState()
        .loadChapter("/path/to/project", "001-chapter-one.md");

      const state = useEditorStore.getState();
      expect(state.currentChapterFilename).toBe("001-chapter-one.md");
      expect(state.currentSceneFilename).toBeNull();
      expect(state.projectPath).toBe("/path/to/project");
      expect(state.isDirty).toBe(false);
      // Content should be converted to HTML
      expect(state.content).toContain("<h1>");
      expect(state.wordCount).toBeGreaterThan(0);

      expectInvokedWith("read_chapter", {
        projectPath: "/path/to/project",
        filename: "001-chapter-one.md",
      });
    });

    it("loads a scene from a chapter folder", async () => {
      const sceneContent = "This is scene content.";
      setMockHandler("load_scene", () => sceneContent);

      await useEditorStore
        .getState()
        .loadChapter("/path/to/project", "001-chapter-one", "001-opening.md");

      const state = useEditorStore.getState();
      expect(state.currentChapterFilename).toBe("001-chapter-one");
      expect(state.currentSceneFilename).toBe("001-opening.md");
      expect(state.projectPath).toBe("/path/to/project");

      expectInvokedWith("load_scene", {
        projectPath: "/path/to/project",
        chapterFilename: "001-chapter-one",
        sceneFilename: "001-opening.md",
      });
    });

    it("opens the first scene when asked for a chapter folder", async () => {
      projectMock.chapters = [
        folderChapter(["001-opening.md", "002-second.md"]),
      ];
      setMockHandler("load_scene", () => "Opening scene.");

      await useEditorStore
        .getState()
        .loadChapter("/path/to/project", "001-chapter-one");

      const state = useEditorStore.getState();
      expect(state.currentChapterFilename).toBe("001-chapter-one");
      expect(state.currentSceneFilename).toBe("001-opening.md");
      expectInvokedWith("load_scene", {
        projectPath: "/path/to/project",
        chapterFilename: "001-chapter-one",
        sceneFilename: "001-opening.md",
      });
      // Never tries to read the directory as a file
      expect(getInvokeCalls().some((call) => call.cmd === "read_chapter")).toBe(
        false,
      );
      expect(projectMock.selection).toEqual({
        selectedChapterId: "001-chapter-one",
        selectedSceneId: "001-opening.md",
      });
    });

    it("shows no document for a chapter folder without scenes", async () => {
      projectMock.chapters = [folderChapter([])];
      useEditorStore.setState({
        content: "<p>previous</p>",
        currentChapterFilename: "002-other.md",
        projectPath: "/path/to/project",
      });

      await useEditorStore
        .getState()
        .loadChapter("/path/to/project", "001-chapter-one");

      const state = useEditorStore.getState();
      expect(state.content).toBe("");
      expect(state.currentChapterFilename).toBeNull();
      expect(state.currentSceneFilename).toBeNull();
      expect(
        getInvokeCalls().some(
          (call) => call.cmd === "read_chapter" || call.cmd === "load_scene",
        ),
      ).toBe(false);
    });

    it("handles already-HTML content", async () => {
      const htmlContent = "<p>This is <strong>HTML</strong> content.</p>";
      setMockHandler("read_chapter", () => htmlContent);

      await useEditorStore
        .getState()
        .loadChapter("/path/to/project", "chapter.md");

      const state = useEditorStore.getState();
      // HTML content should be kept as-is
      expect(state.content).toContain("<p>");
      expect(state.content).toContain("<strong>");
    });

    it("computes text stats from loaded content", async () => {
      const content = "One two three four five.";
      setMockHandler("read_chapter", () => content);

      await useEditorStore
        .getState()
        .loadChapter("/path/to/project", "chapter.md");

      const state = useEditorStore.getState();
      expect(state.wordCount).toBe(5);
      expect(state.charCountNoSpaces).toBeGreaterThan(0);
    });

    it("handles load error gracefully", async () => {
      setMockHandler("read_chapter", () => {
        throw new Error("File not found");
      });

      const consoleSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => undefined);

      await useEditorStore
        .getState()
        .loadChapter("/path/to/project", "missing.md");

      expect(consoleSpy).toHaveBeenCalled();
      consoleSpy.mockRestore();
    });
  });

  describe("setContent", () => {
    it("updates content and marks as dirty", () => {
      useEditorStore.getState().setContent("<p>New content</p>");

      const state = useEditorStore.getState();
      expect(state.content).toBe("<p>New content</p>");
      expect(state.isDirty).toBe(true);
    });

    it("computes text stats on content change", () => {
      useEditorStore.getState().setContent("<p>One two three</p>");

      const state = useEditorStore.getState();
      expect(state.wordCount).toBe(3);
      expect(state.charCountNoSpaces).toBe(11); // "Onetwothree"
    });

    it("handles empty content", () => {
      useEditorStore.getState().setContent("");

      const state = useEditorStore.getState();
      expect(state.wordCount).toBe(0);
      expect(state.charCount).toBe(0);
      expect(state.charCountNoSpaces).toBe(0);
    });
  });

  describe("saveChapter", () => {
    it("does nothing if no project or chapter is set", async () => {
      useEditorStore.setState({ content: "test", isDirty: true });

      await useEditorStore.getState().saveChapter();

      expect(getInvokeCalls()).toHaveLength(0);
    });

    it("saves flat chapter file", async () => {
      setMockHandler("save_chapter", () => undefined);

      useEditorStore.setState({
        projectPath: "/path/to/project",
        currentChapterFilename: "001-chapter.md",
        currentSceneFilename: null,
        content: "<p>Chapter content</p>",
        isDirty: true,
      });

      await useEditorStore.getState().saveChapter();

      const state = useEditorStore.getState();
      expect(state.isDirty).toBe(false);
      expectInvoked("save_chapter");
    });

    it("saves scene to chapter folder", async () => {
      setMockHandler("save_scene", () => undefined);

      useEditorStore.setState({
        projectPath: "/path/to/project",
        currentChapterFilename: "001-chapter",
        currentSceneFilename: "001-scene.md",
        content: "<p>Scene content</p>",
        isDirty: true,
      });

      await useEditorStore.getState().saveChapter();

      expectInvoked("save_scene");
    });

    it("converts HTML to markdown before saving", async () => {
      let savedContent = "";
      setMockHandler("save_chapter", (args: unknown) => {
        savedContent = (args as { content: string }).content;
        return undefined;
      });

      useEditorStore.setState({
        projectPath: "/path/to/project",
        currentChapterFilename: "chapter.md",
        content: "<p>Hello world</p>",
        isDirty: true,
      });

      await useEditorStore.getState().saveChapter();

      // Should be converted to markdown
      expect(savedContent).not.toContain("<p>");
      expect(savedContent).toContain("Hello world");
    });

    it("handles save error gracefully", async () => {
      setMockHandler("save_chapter", () => {
        throw new Error("Save failed");
      });

      useEditorStore.setState({
        projectPath: "/path/to/project",
        currentChapterFilename: "chapter.md",
        content: "test",
        isDirty: true,
      });

      const consoleSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => undefined);

      await useEditorStore.getState().saveChapter();

      expect(consoleSpy).toHaveBeenCalled();
      consoleSpy.mockRestore();
    });
  });

  describe("reset", () => {
    it("resets all state to initial values", () => {
      useEditorStore.setState({
        content: "some content",
        isDirty: true,
        currentChapterFilename: "chapter.md",
        currentSceneFilename: "scene.md",
        projectPath: "/some/path",
        wordCount: 100,
        charCount: 500,
        charCountNoSpaces: 400,
      });

      useEditorStore.getState().reset();

      const state = useEditorStore.getState();
      expect(state.content).toBe("");
      expect(state.isDirty).toBe(false);
      expect(state.currentChapterFilename).toBeNull();
      expect(state.currentSceneFilename).toBeNull();
      expect(state.projectPath).toBeNull();
      expect(state.wordCount).toBe(0);
      expect(state.charCount).toBe(0);
      expect(state.charCountNoSpaces).toBe(0);
    });

    it("preserves settings like typewriterMode", () => {
      useEditorStore.setState({ typewriterMode: false, focusMode: true });

      useEditorStore.getState().reset();

      const state = useEditorStore.getState();
      // Settings are NOT reset (not included in reset function)
      expect(state.typewriterMode).toBe(false);
      expect(state.focusMode).toBe(true);
    });
  });

  describe("toggleTypewriterMode", () => {
    it("toggles typewriter mode on", () => {
      useEditorStore.setState({ typewriterMode: false });
      useEditorStore.getState().toggleTypewriterMode();
      expect(useEditorStore.getState().typewriterMode).toBe(true);
    });

    it("toggles typewriter mode off", () => {
      useEditorStore.setState({ typewriterMode: true });
      useEditorStore.getState().toggleTypewriterMode();
      expect(useEditorStore.getState().typewriterMode).toBe(false);
    });
  });

  describe("toggleFocusMode", () => {
    it("toggles focus mode on", () => {
      useEditorStore.setState({ focusMode: false });
      useEditorStore.getState().toggleFocusMode();
      expect(useEditorStore.getState().focusMode).toBe(true);
    });

    it("toggles focus mode off", () => {
      useEditorStore.setState({ focusMode: true });
      useEditorStore.getState().toggleFocusMode();
      expect(useEditorStore.getState().focusMode).toBe(false);
    });
  });
});
