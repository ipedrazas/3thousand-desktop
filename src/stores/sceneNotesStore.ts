import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import { toastError } from "./toastStore";
import { errorMessage } from "../lib/errors";
import type { TextAnchor } from "../lib/anchors";

/** A margin note anchored to a range of a chapter or scene */
export interface SceneNote {
  id: string;
  chapter_filename: string;
  scene_filename: string | null;
  /** Set when this note points at an entry in the Notes section */
  note_id: string | null;
  body: string;
  quote: string;
  prefix: string;
  suffix: string;
  text_offset: number;
  resolved: boolean;
  created_at: number;
  updated_at: number;
}

export interface CreateSceneNoteInput {
  chapter_filename: string;
  scene_filename: string | null;
  note_id?: string | null;
  body?: string;
  anchor: TextAnchor;
}

/** A note whose quoted text is no longer in the document */
export type NoteAttachment = "attached" | "detached";

/**
 * Key for the open-note counts, which cover the whole project rather than
 * just the open document. A newline can't occur in a filename, so it can't
 * collide the way a "/" or "-" separator could.
 */
export function locationKey(
  chapterFilename: string,
  sceneFilename: string | null,
): string {
  return `${chapterFilename}\n${sceneFilename ?? ""}`;
}

interface SceneNotesState {
  notes: SceneNote[];
  /** Which notes could not be found in the current document */
  attachment: Record<string, NoteAttachment>;
  /** Where `notes` came from, so its badge can be recounted in place */
  location: { chapterFilename: string; sceneFilename: string | null } | null;
  /** Unresolved note count per location, for the sidebar badges */
  openCounts: Record<string, number>;
  /** The note whose card and highlight are emphasised */
  activeId: string | null;
  /** Whether the margin panel is showing */
  isPanelOpen: boolean;
  showResolved: boolean;
  isLoading: boolean;

  loadOpenCounts: (projectPath: string) => Promise<void>;

  loadNotes: (
    projectPath: string,
    chapterFilename: string,
    sceneFilename: string | null,
  ) => Promise<void>;
  createNote: (
    projectPath: string,
    input: CreateSceneNoteInput,
  ) => Promise<SceneNote | null>;
  updateNote: (
    projectPath: string,
    id: string,
    updates: {
      body?: string;
      noteId?: string;
      clearNote?: boolean;
      resolved?: boolean;
    },
  ) => Promise<void>;
  deleteNote: (projectPath: string, id: string) => Promise<void>;
  persistAnchors: (
    projectPath: string,
    anchors: { id: string; anchor: TextAnchor }[],
  ) => Promise<void>;
  setAttachment: (attachment: Record<string, NoteAttachment>) => void;
  setActive: (id: string | null) => void;
  togglePanel: () => void;
  setPanelOpen: (open: boolean) => void;
  toggleShowResolved: () => void;
  reset: () => void;
}

type SetState = (partial: Partial<SceneNotesState>) => void;
type GetState = () => SceneNotesState;

/**
 * Recount the open document's badge from the notes already in memory.
 * Every other location's count is untouched, so editing one scene never
 * needs a round trip to re-read the whole project.
 */
function recountOpenNotes(set: SetState, get: GetState): void {
  const { location, notes, openCounts } = get();
  if (!location) return;

  const key = locationKey(location.chapterFilename, location.sceneFilename);
  const open = notes.filter((note) => !note.resolved).length;
  if (openCounts[key] === open) return;

  // Zero counts are dropped rather than stored, so a badge disappears
  // instead of rendering an empty pill
  const next = Object.fromEntries(
    Object.entries(openCounts).filter(([entryKey]) => entryKey !== key),
  );
  if (open > 0) next[key] = open;
  set({ openCounts: next });
}

export const useSceneNotesStore = create<SceneNotesState>((set, get) => ({
  notes: [],
  attachment: {},
  location: null,
  openCounts: {},
  activeId: null,
  isPanelOpen: true,
  showResolved: false,
  isLoading: false,

  loadOpenCounts: async (projectPath) => {
    try {
      const rows = await invoke<[string, string | null, number][]>(
        "count_open_scene_comments",
        { projectPath },
      );
      set({
        openCounts: Object.fromEntries(
          rows.map(([chapter, scene, count]) => [
            locationKey(chapter, scene),
            count,
          ]),
        ),
      });
    } catch (err) {
      // Badges are decoration; a failure here shouldn't raise a toast
      console.error("Failed to count open scene notes:", err);
    }
  },

  loadNotes: async (projectPath, chapterFilename, sceneFilename) => {
    set({ isLoading: true, location: { chapterFilename, sceneFilename } });
    try {
      const notes = await invoke<SceneNote[]>("list_scene_comments", {
        projectPath,
        chapterFilename,
        sceneFilename,
      });
      set({ notes, attachment: {}, activeId: null, isLoading: false });
      recountOpenNotes(set, get);
    } catch (err) {
      console.error("Failed to load scene notes:", err);
      toastError(`Failed to load notes: ${errorMessage(err)}`);
      set({ isLoading: false });
    }
  },

  createNote: async (projectPath, input) => {
    try {
      const note = await invoke<SceneNote>("create_scene_comment", {
        projectPath,
        input: {
          chapter_filename: input.chapter_filename,
          scene_filename: input.scene_filename,
          note_id: input.note_id ?? null,
          body: input.body ?? "",
          quote: input.anchor.quote,
          prefix: input.anchor.prefix,
          suffix: input.anchor.suffix,
          text_offset: input.anchor.offset,
        },
      });
      set((state) => ({
        notes: [...state.notes, note],
        activeId: note.id,
        isPanelOpen: true,
      }));
      recountOpenNotes(set, get);
      return note;
    } catch (err) {
      console.error("Failed to create scene note:", err);
      toastError(`Failed to add note: ${errorMessage(err)}`);
      return null;
    }
  },

  updateNote: async (projectPath, id, updates) => {
    // Optimistic: the card is a textarea the user is typing into
    const previous = get().notes;
    set((state) => ({
      notes: state.notes.map((note) =>
        note.id === id
          ? {
              ...note,
              body: updates.body ?? note.body,
              note_id: updates.clearNote
                ? null
                : (updates.noteId ?? note.note_id),
              resolved: updates.resolved ?? note.resolved,
            }
          : note,
      ),
    }));
    recountOpenNotes(set, get);

    try {
      await invoke<SceneNote>("update_scene_comment", {
        projectPath,
        id,
        body: updates.body,
        noteId: updates.noteId,
        clearNote: updates.clearNote,
        resolved: updates.resolved,
      });
    } catch (err) {
      console.error("Failed to update scene note:", err);
      toastError(`Failed to save note: ${errorMessage(err)}`);
      set({ notes: previous });
      recountOpenNotes(set, get);
    }
  },

  deleteNote: async (projectPath, id) => {
    try {
      await invoke("delete_scene_comment", { projectPath, id });
      set((state) => ({
        notes: state.notes.filter((note) => note.id !== id),
        activeId: state.activeId === id ? null : state.activeId,
      }));
      recountOpenNotes(set, get);
    } catch (err) {
      console.error("Failed to delete scene note:", err);
      toastError(`Failed to delete note: ${errorMessage(err)}`);
    }
  },

  persistAnchors: async (projectPath, anchors) => {
    if (anchors.length === 0) return;
    try {
      await invoke("update_comment_anchors", {
        projectPath,
        anchors: anchors.map(({ id, anchor }) => ({
          id,
          quote: anchor.quote,
          prefix: anchor.prefix,
          suffix: anchor.suffix,
          text_offset: anchor.offset,
        })),
      });
      set((state) => ({
        notes: state.notes.map((note) => {
          const update = anchors.find((a) => a.id === note.id);
          return update
            ? {
                ...note,
                quote: update.anchor.quote,
                prefix: update.anchor.prefix,
                suffix: update.anchor.suffix,
                text_offset: update.anchor.offset,
              }
            : note;
        }),
      }));
    } catch (err) {
      // Anchors are refreshed on every save; a failure here only means
      // this one pass didn't land, so don't interrupt the writer
      console.error("Failed to persist note anchors:", err);
    }
  },

  setAttachment: (attachment) => {
    set({ attachment });
  },

  setActive: (id) => {
    set({ activeId: id });
  },

  togglePanel: () => {
    set((state) => ({ isPanelOpen: !state.isPanelOpen }));
  },

  setPanelOpen: (open) => {
    set({ isPanelOpen: open });
  },

  toggleShowResolved: () => {
    set((state) => ({ showResolved: !state.showResolved }));
  },

  reset: () => {
    // openCounts survives: it describes the whole project, not the
    // document that just closed
    set({
      notes: [],
      attachment: {},
      location: null,
      activeId: null,
      isLoading: false,
    });
  },
}));
