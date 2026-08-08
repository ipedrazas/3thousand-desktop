import { describe, it, expect, beforeEach } from "vitest";
import {
  useSceneNotesStore,
  locationKey,
  type SceneNote,
} from "../sceneNotesStore";
import {
  setMockHandler,
  setMockHandlers,
  clearMockHandlers,
} from "../../test/mocks/tauri";
import type { TextAnchor } from "../../lib/anchors";

const CHAPTER = "001-chapter-one";
const SCENE = "001-opening.md";

const anchor: TextAnchor = {
  quote: "the tall man",
  prefix: "Alice met ",
  suffix: " at dawn.",
  offset: 10,
};

function makeNote(overrides: Partial<SceneNote> = {}): SceneNote {
  return {
    id: "note-1",
    chapter_filename: CHAPTER,
    scene_filename: SCENE,
    note_id: null,
    body: "why is he here?",
    quote: anchor.quote,
    prefix: anchor.prefix,
    suffix: anchor.suffix,
    text_offset: anchor.offset,
    resolved: false,
    created_at: 1700000000,
    updated_at: 1700000000,
    ...overrides,
  };
}

describe("sceneNotesStore open-note counts", () => {
  const key = locationKey(CHAPTER, SCENE);

  beforeEach(() => {
    clearMockHandlers();
    useSceneNotesStore.setState({
      notes: [],
      attachment: {},
      location: null,
      openCounts: {},
      activeId: null,
      isLoading: false,
    });
  });

  it("keys counts by chapter and scene, and distinguishes a flat chapter", async () => {
    setMockHandler("count_open_scene_comments", () => [
      [CHAPTER, SCENE, 2],
      ["002-flat.md", null, 1],
    ]);

    await useSceneNotesStore.getState().loadOpenCounts("/project");

    expect(useSceneNotesStore.getState().openCounts).toEqual({
      [key]: 2,
      [locationKey("002-flat.md", null)]: 1,
    });
  });

  it("counts only unresolved notes when a document loads", async () => {
    setMockHandler("list_scene_comments", () => [
      makeNote({ id: "a" }),
      makeNote({ id: "b" }),
      makeNote({ id: "c", resolved: true }),
    ]);

    await useSceneNotesStore.getState().loadNotes("/project", CHAPTER, SCENE);

    expect(useSceneNotesStore.getState().openCounts[key]).toBe(2);
  });

  it("raises the count when a note is added", async () => {
    setMockHandlers({
      list_scene_comments: () => [],
      create_scene_comment: () => makeNote({ id: "new" }),
    });
    const store = useSceneNotesStore.getState();
    await store.loadNotes("/project", CHAPTER, SCENE);

    await store.createNote("/project", {
      chapter_filename: CHAPTER,
      scene_filename: SCENE,
      anchor,
    });

    expect(useSceneNotesStore.getState().openCounts[key]).toBe(1);
  });

  it("drops the badge when the last note is resolved, and restores it on reopen", async () => {
    setMockHandlers({
      list_scene_comments: () => [makeNote({ id: "a" })],
      update_scene_comment: () => makeNote({ id: "a", resolved: true }),
    });
    const store = useSceneNotesStore.getState();
    await store.loadNotes("/project", CHAPTER, SCENE);

    await store.updateNote("/project", "a", { resolved: true });
    expect(useSceneNotesStore.getState().openCounts[key]).toBeUndefined();

    await store.updateNote("/project", "a", { resolved: false });
    expect(useSceneNotesStore.getState().openCounts[key]).toBe(1);
  });

  it("leaves the count alone when only a note's body is edited", async () => {
    setMockHandlers({
      list_scene_comments: () => [makeNote({ id: "a" })],
      update_scene_comment: () => makeNote({ id: "a", body: "rewritten" }),
    });
    const store = useSceneNotesStore.getState();
    await store.loadNotes("/project", CHAPTER, SCENE);

    await store.updateNote("/project", "a", { body: "rewritten" });

    expect(useSceneNotesStore.getState().openCounts[key]).toBe(1);
  });

  it("lowers the count when a note is deleted", async () => {
    setMockHandlers({
      list_scene_comments: () => [makeNote({ id: "a" }), makeNote({ id: "b" })],
      delete_scene_comment: () => undefined,
    });
    const store = useSceneNotesStore.getState();
    await store.loadNotes("/project", CHAPTER, SCENE);

    await store.deleteNote("/project", "a");

    expect(useSceneNotesStore.getState().openCounts[key]).toBe(1);
  });

  it("leaves other locations' counts untouched", async () => {
    setMockHandlers({
      count_open_scene_comments: () => [
        [CHAPTER, SCENE, 1],
        [CHAPTER, "002-second.md", 3],
      ],
      list_scene_comments: () => [makeNote({ id: "a" })],
      delete_scene_comment: () => undefined,
    });
    const store = useSceneNotesStore.getState();
    await store.loadOpenCounts("/project");
    await store.loadNotes("/project", CHAPTER, SCENE);

    await store.deleteNote("/project", "a");

    const { openCounts } = useSceneNotesStore.getState();
    expect(openCounts[key]).toBeUndefined();
    expect(openCounts[locationKey(CHAPTER, "002-second.md")]).toBe(3);
  });

  it("restores the count when a failed update is rolled back", async () => {
    setMockHandlers({
      list_scene_comments: () => [makeNote({ id: "a" })],
      update_scene_comment: () => {
        throw new Error("database is locked");
      },
    });
    const store = useSceneNotesStore.getState();
    await store.loadNotes("/project", CHAPTER, SCENE);

    await store.updateNote("/project", "a", { resolved: true });

    expect(useSceneNotesStore.getState().openCounts[key]).toBe(1);
  });

  it("keeps project-wide counts when the open document is reset", async () => {
    setMockHandler("count_open_scene_comments", () => [[CHAPTER, SCENE, 2]]);
    const store = useSceneNotesStore.getState();
    await store.loadOpenCounts("/project");

    store.reset();

    const state = useSceneNotesStore.getState();
    expect(state.openCounts[key]).toBe(2);
    expect(state.location).toBeNull();
    expect(state.notes).toEqual([]);
  });
});
