import { describe, it, expect, beforeEach, vi } from "vitest";
import { useNotesStore, Note, NoteSyncMetadata } from "../notesStore";
import {
  setMockHandler,
  setMockHandlers,
  clearMockHandlers,
  expectInvoked,
  expectInvokedWith,
} from "../../test/mocks/tauri";

// Mock wikilinksStore
vi.mock("../wikilinksStore", () => ({
  useWikilinksStore: {
    getState: () => ({
      syncNoteLinks: vi.fn(),
    }),
  },
}));

describe("notesStore", () => {
  const mockNote: Note = {
    id: "note-1",
    title: "Test Note",
    content: "Note content",
    category: "General",
    created_at: 1700000000,
    updated_at: 1700000000,
  };

  const mockNote2: Note = {
    id: "note-2",
    title: "Another Note",
    content: "More content",
    category: "Research",
    created_at: 1700001000,
    updated_at: 1700001000,
  };

  const initialState = {
    notes: [],
    categories: [],
    isLoading: false,
    notesSyncStatus: new Map(),
    isSyncing: false,
  };

  beforeEach(() => {
    useNotesStore.setState(initialState);
    clearMockHandlers();
  });

  describe("initial state", () => {
    it("has correct default values", () => {
      const state = useNotesStore.getState();
      expect(state.notes).toEqual([]);
      expect(state.categories).toEqual([]);
      expect(state.isLoading).toBe(false);
      expect(state.notesSyncStatus.size).toBe(0);
      expect(state.isSyncing).toBe(false);
    });
  });

  describe("loadNotes", () => {
    it("loads notes from backend", async () => {
      setMockHandler("list_notes", () => [mockNote, mockNote2]);

      await useNotesStore.getState().loadNotes("/project/path");

      const state = useNotesStore.getState();
      expect(state.notes).toHaveLength(2);
      expect(state.notes[0].id).toBe("note-1");
      expect(state.isLoading).toBe(false);

      expectInvokedWith("list_notes", { projectPath: "/project/path" });
    });

    it("sets isLoading while loading", async () => {
      let loadingDuringFetch = false;
      setMockHandler("list_notes", () => {
        loadingDuringFetch = useNotesStore.getState().isLoading;
        return [];
      });

      await useNotesStore.getState().loadNotes("/project/path");

      expect(loadingDuringFetch).toBe(true);
      expect(useNotesStore.getState().isLoading).toBe(false);
    });

    it("handles load error gracefully", async () => {
      setMockHandler("list_notes", () => {
        throw new Error("Database error");
      });

      const consoleSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => undefined);

      await useNotesStore.getState().loadNotes("/project/path");

      expect(useNotesStore.getState().isLoading).toBe(false);
      expect(consoleSpy).toHaveBeenCalled();
      consoleSpy.mockRestore();
    });
  });

  describe("loadCategories", () => {
    it("loads categories from backend", async () => {
      setMockHandler("list_note_categories", () => [
        "General",
        "Research",
        "Characters",
      ]);

      await useNotesStore.getState().loadCategories("/project/path");

      const state = useNotesStore.getState();
      expect(state.categories).toEqual(["General", "Research", "Characters"]);
    });

    it("handles load error gracefully", async () => {
      setMockHandler("list_note_categories", () => {
        throw new Error("Error");
      });

      const consoleSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => undefined);

      await useNotesStore.getState().loadCategories("/project/path");

      expect(consoleSpy).toHaveBeenCalled();
      consoleSpy.mockRestore();
    });
  });

  describe("createNote", () => {
    it("creates note and adds to state", async () => {
      setMockHandlers({
        create_note: () => mockNote,
        list_note_categories: () => ["General"],
      });

      const result = await useNotesStore
        .getState()
        .createNote("/project/path", {
          title: "Test Note",
          content: "Note content",
          category: "General",
        });

      expect(result.id).toBe("note-1");
      expect(useNotesStore.getState().notes).toContainEqual(mockNote);
      expectInvoked("create_note");
    });

    it("prepends new note to notes array", async () => {
      useNotesStore.setState({ notes: [mockNote2] });
      setMockHandlers({
        create_note: () => mockNote,
        list_note_categories: () => ["General"],
      });

      await useNotesStore.getState().createNote("/project/path", {
        title: "Test Note",
      });

      const notes = useNotesStore.getState().notes;
      expect(notes[0].id).toBe("note-1"); // New note is first
      expect(notes[1].id).toBe("note-2");
    });

    it("reloads categories after creation", async () => {
      setMockHandlers({
        create_note: () => mockNote,
        list_note_categories: () => ["General", "NewCategory"],
      });

      await useNotesStore.getState().createNote("/project/path", {
        title: "Test",
        category: "NewCategory",
      });

      expectInvoked("list_note_categories");
    });
  });

  describe("updateNote", () => {
    it("updates note via backend", async () => {
      setMockHandlers({
        update_note: () => undefined,
        list_notes: () => [{ ...mockNote, title: "Updated Title" }],
        list_note_categories: () => ["General"],
      });

      await useNotesStore.getState().updateNote("/project/path", "note-1", {
        title: "Updated Title",
      });

      expectInvokedWith("update_note", {
        projectPath: "/project/path",
        id: "note-1",
        title: "Updated Title",
        content: undefined,
        category: undefined,
      });
    });

    it("reloads notes and categories after update", async () => {
      setMockHandlers({
        update_note: () => undefined,
        list_notes: () => [mockNote],
        list_note_categories: () => ["General"],
      });

      await useNotesStore.getState().updateNote("/project/path", "note-1", {
        title: "Updated",
      });

      expectInvoked("list_notes");
      expectInvoked("list_note_categories");
    });
  });

  describe("deleteNote", () => {
    it("deletes note and removes from state", async () => {
      useNotesStore.setState({ notes: [mockNote, mockNote2] });
      setMockHandlers({
        delete_note: () => undefined,
        list_note_categories: () => ["Research"],
      });

      await useNotesStore.getState().deleteNote("/project/path", "note-1");

      const notes = useNotesStore.getState().notes;
      expect(notes).toHaveLength(1);
      expect(notes[0].id).toBe("note-2");
      expectInvokedWith("delete_note", {
        projectPath: "/project/path",
        id: "note-1",
      });
    });

    it("reloads categories after deletion", async () => {
      useNotesStore.setState({ notes: [mockNote] });
      setMockHandlers({
        delete_note: () => undefined,
        list_note_categories: () => [],
      });

      await useNotesStore.getState().deleteNote("/project/path", "note-1");

      expectInvoked("list_note_categories");
    });
  });

  describe("getNote", () => {
    it("fetches single note from backend", async () => {
      setMockHandler("get_note", () => mockNote);

      const result = await useNotesStore
        .getState()
        .getNote("/project/path", "note-1");

      expect(result).toEqual(mockNote);
      expectInvokedWith("get_note", {
        projectPath: "/project/path",
        id: "note-1",
      });
    });
  });

  describe("loadNotesSyncStatus", () => {
    it("loads sync metadata into map", async () => {
      const metadata: NoteSyncMetadata[] = [
        {
          note_id: "note-1",
          remote_id: "remote-1",
          last_synced_at: 1700000000,
          sync_status: "synced",
        },
        {
          note_id: "note-2",
          remote_id: null,
          last_synced_at: null,
          sync_status: "local",
        },
      ];

      setMockHandler("get_notes_sync_status", () => metadata);

      await useNotesStore.getState().loadNotesSyncStatus("/project/path");

      const status = useNotesStore.getState().notesSyncStatus;
      expect(status.size).toBe(2);
      expect(status.get("note-1")?.sync_status).toBe("synced");
      expect(status.get("note-2")?.sync_status).toBe("local");
    });

    it("handles error gracefully", async () => {
      setMockHandler("get_notes_sync_status", () => {
        throw new Error("Error");
      });

      const consoleSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => undefined);

      await useNotesStore.getState().loadNotesSyncStatus("/project/path");

      expect(consoleSpy).toHaveBeenCalled();
      consoleSpy.mockRestore();
    });
  });

  describe("pullRemoteNotes", () => {
    it("pulls notes when authenticated", async () => {
      setMockHandlers({
        get_access_token: () => "valid-token",
        pull_notes: () => [
          { note_id: "note-1", action: "created", remote_id: "remote-1" },
        ],
        list_notes: () => [mockNote],
        get_notes_sync_status: () => [],
      });

      const results = await useNotesStore
        .getState()
        .pullRemoteNotes("/project/path");

      expect(results).toHaveLength(1);
      expect(results[0].action).toBe("created");
      expect(useNotesStore.getState().isSyncing).toBe(false);
    });

    it("throws error when not authenticated", async () => {
      setMockHandler("get_access_token", () => null);

      await expect(
        useNotesStore.getState().pullRemoteNotes("/project/path"),
      ).rejects.toThrow("Not logged in");

      expect(useNotesStore.getState().isSyncing).toBe(false);
    });

    it("sets isSyncing during operation", async () => {
      let syncingDuringPull = false;
      setMockHandlers({
        get_access_token: () => "token",
        pull_notes: () => {
          syncingDuringPull = useNotesStore.getState().isSyncing;
          return [];
        },
        list_notes: () => [],
        get_notes_sync_status: () => [],
      });

      await useNotesStore.getState().pullRemoteNotes("/project/path");

      expect(syncingDuringPull).toBe(true);
      expect(useNotesStore.getState().isSyncing).toBe(false);
    });
  });

  describe("pushNote", () => {
    it("pushes note when authenticated", async () => {
      setMockHandlers({
        get_access_token: () => "valid-token",
        push_note: () => ({
          note_id: "note-1",
          action: "created",
          remote_id: "remote-1",
        }),
        get_notes_sync_status: () => [],
      });

      const result = await useNotesStore
        .getState()
        .pushNote("/project/path", "note-1");

      expect(result.action).toBe("created");
      expect(result.remote_id).toBe("remote-1");
    });

    it("throws error when not authenticated", async () => {
      setMockHandler("get_access_token", () => null);

      await expect(
        useNotesStore.getState().pushNote("/project/path", "note-1"),
      ).rejects.toThrow("Not logged in");
    });

    it("reloads sync status after push", async () => {
      setMockHandlers({
        get_access_token: () => "token",
        push_note: () => ({
          note_id: "note-1",
          action: "created",
          remote_id: "r1",
        }),
        get_notes_sync_status: () => [],
      });

      await useNotesStore.getState().pushNote("/project/path", "note-1");

      expectInvoked("get_notes_sync_status");
    });
  });

  describe("getNoteSyncStatus", () => {
    it("returns sync status for note", () => {
      const metadata: NoteSyncMetadata = {
        note_id: "note-1",
        remote_id: "remote-1",
        last_synced_at: 1700000000,
        sync_status: "synced",
      };

      const statusMap = new Map([["note-1", metadata]]);
      useNotesStore.setState({ notesSyncStatus: statusMap });

      const status = useNotesStore.getState().getNoteSyncStatus("note-1");
      expect(status).toEqual(metadata);
    });

    it("returns undefined for unknown note", () => {
      const status = useNotesStore.getState().getNoteSyncStatus("unknown");
      expect(status).toBeUndefined();
    });
  });
});
