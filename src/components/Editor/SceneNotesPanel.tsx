import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useEditorStore } from "../../stores/editorStore";
import { useNotesStore } from "../../stores/notesStore";
import { useViewStore } from "../../stores/viewStore";
import {
  useSceneNotesStore,
  type SceneNote,
} from "../../stores/sceneNotesStore";
import type { SceneNotesController } from "./useSceneNotes";

/** How long to wait after typing before a note body is saved */
const BODY_SAVE_DELAY = 800;

interface SceneNotesPanelProps {
  controller: SceneNotesController;
}

/**
 * The margin rail: one card per note anchored in the open chapter or
 * scene, in document order, with the ones whose text has disappeared
 * collected at the bottom rather than quietly dropped.
 */
export function SceneNotesPanel({ controller }: SceneNotesPanelProps) {
  const projectPath = useEditorStore((state) => state.projectPath);
  const notes = useSceneNotesStore((state) => state.notes);
  const attachment = useSceneNotesStore((state) => state.attachment);
  const showResolved = useSceneNotesStore((state) => state.showResolved);
  const toggleShowResolved = useSceneNotesStore(
    (state) => state.toggleShowResolved,
  );
  const setPanelOpen = useSceneNotesStore((state) => state.setPanelOpen);
  const storedNotes = useNotesStore((state) => state.notes);
  const loadStoredNotes = useNotesStore((state) => state.loadNotes);

  // The link picker needs the project's notes; the sidebar may not have
  // been opened yet this session
  useEffect(() => {
    if (projectPath && storedNotes.length === 0) {
      void loadStoredNotes(projectPath);
    }
  }, [projectPath, storedNotes.length, loadStoredNotes]);

  const visible = useMemo(
    () => notes.filter((note) => showResolved || !note.resolved),
    [notes, showResolved],
  );

  const { attached, detached } = useMemo(() => {
    const attachedNotes = visible
      .filter((note) => attachment[note.id] !== "detached")
      .sort((a, b) => a.text_offset - b.text_offset);
    const detachedNotes = visible.filter(
      (note) => attachment[note.id] === "detached",
    );
    return { attached: attachedNotes, detached: detachedNotes };
  }, [visible, attachment]);

  const openCount = notes.filter((note) => !note.resolved).length;
  const resolvedCount = notes.length - openCount;

  return (
    <aside className="w-72 shrink-0 flex flex-col border-l border-neutral-700 bg-neutral-900 overflow-hidden">
      <div className="h-10 shrink-0 flex items-center justify-between px-3 border-b border-neutral-700 bg-neutral-800">
        <span className="text-xs font-medium text-neutral-300">
          Notes{openCount > 0 ? ` (${String(openCount)})` : ""}
        </span>
        <div className="flex items-center gap-2">
          {resolvedCount > 0 && (
            <button
              onClick={toggleShowResolved}
              className="text-xs text-neutral-400 hover:text-neutral-200"
              title={
                showResolved ? "Hide resolved notes" : "Show resolved notes"
              }
            >
              {showResolved
                ? "Hide resolved"
                : `Resolved (${String(resolvedCount)})`}
            </button>
          )}
          <button
            onClick={() => {
              setPanelOpen(false);
            }}
            className="text-neutral-400 hover:text-neutral-200 text-sm leading-none"
            title="Hide notes panel"
          >
            ×
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-2">
        {visible.length === 0 && (
          <p className="text-xs text-neutral-500 p-2 leading-relaxed">
            Select some text in the manuscript and press{" "}
            <span className="text-neutral-400">⌘⌥M</span> to attach a note to
            it.
          </p>
        )}

        {attached.map((note) => (
          <SceneNoteCard key={note.id} note={note} controller={controller} />
        ))}

        {detached.length > 0 && (
          <div className="pt-2">
            <p className="text-[11px] uppercase tracking-wide text-neutral-500 px-2 pb-1">
              Detached
            </p>
            <p className="text-[11px] text-neutral-500 px-2 pb-2 leading-relaxed">
              The text these were attached to is gone.
            </p>
            <div className="space-y-2">
              {detached.map((note) => (
                <SceneNoteCard
                  key={note.id}
                  note={note}
                  controller={controller}
                  isDetached
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

interface SceneNoteCardProps {
  note: SceneNote;
  controller: SceneNotesController;
  isDetached?: boolean;
}

function SceneNoteCard({ note, controller, isDetached }: SceneNoteCardProps) {
  const projectPath = useEditorStore((state) => state.projectPath);
  const activeId = useSceneNotesStore((state) => state.activeId);
  const setActive = useSceneNotesStore((state) => state.setActive);
  const updateNote = useSceneNotesStore((state) => state.updateNote);
  const deleteNote = useSceneNotesStore((state) => state.deleteNote);
  const storedNotes = useNotesStore((state) => state.notes);
  const createStoredNote = useNotesStore((state) => state.createNote);
  const showNote = useViewStore((state) => state.showNote);

  const [body, setBody] = useState(note.body);
  const savedBody = useRef(note.body);
  const isActive = activeId === note.id;

  // Adopt edits made elsewhere (a reload, say) without stamping on typing
  useEffect(() => {
    if (note.body !== savedBody.current) {
      savedBody.current = note.body;
      setBody(note.body);
    }
  }, [note.body]);

  const saveBody = useCallback(
    (value: string) => {
      if (!projectPath || value === savedBody.current) return;
      savedBody.current = value;
      void updateNote(projectPath, note.id, { body: value });
    },
    [projectPath, note.id, updateNote],
  );

  // Debounced save while typing
  useEffect(() => {
    if (body === savedBody.current) return;
    const timer = setTimeout(() => {
      saveBody(body);
    }, BODY_SAVE_DELAY);
    return () => {
      clearTimeout(timer);
    };
  }, [body, saveBody]);

  const linkedNote = storedNotes.find((stored) => stored.id === note.note_id);

  const handleLink = useCallback(
    (noteId: string) => {
      if (!projectPath) return;
      if (noteId === "") {
        void updateNote(projectPath, note.id, { clearNote: true });
        return;
      }
      void updateNote(projectPath, note.id, { noteId });
    },
    [projectPath, note.id, updateNote],
  );

  const handlePromote = useCallback(async () => {
    if (!projectPath) return;
    const title = note.quote.trim().slice(0, 60) || "Untitled";
    const escaped = (value: string) =>
      value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const created = await createStoredNote(projectPath, {
      title,
      content: `<h1>${escaped(title)}</h1><p>${escaped(body)}</p>`,
    });
    void updateNote(projectPath, note.id, { noteId: created.id });
  }, [projectPath, note.quote, note.id, body, createStoredNote, updateNote]);

  return (
    <div
      onClick={() => {
        setActive(note.id);
        if (!isDetached) controller.revealNote(note.id);
      }}
      className={`rounded border p-2 cursor-pointer transition-colors ${
        isActive
          ? "border-amber-500/70 bg-neutral-800"
          : "border-neutral-700 bg-neutral-800/50 hover:border-neutral-600"
      } ${note.resolved ? "opacity-60" : ""}`}
    >
      <p
        className={`text-[11px] mb-1 line-clamp-2 ${
          isDetached
            ? "text-neutral-500 line-through"
            : "text-amber-200/80 border-l-2 border-amber-500/50 pl-2"
        }`}
      >
        {note.quote}
      </p>

      <textarea
        value={body}
        onChange={(e) => {
          setBody(e.target.value);
        }}
        onBlur={() => {
          saveBody(body);
        }}
        onClick={(e) => {
          e.stopPropagation();
          setActive(note.id);
        }}
        placeholder="Write a note..."
        rows={2}
        className="w-full bg-transparent text-xs text-neutral-200 resize-none focus:outline-none placeholder-neutral-600"
      />

      {linkedNote ? (
        <div className="flex items-center gap-1 mt-1">
          <button
            onClick={(e) => {
              e.stopPropagation();
              showNote(linkedNote.id);
            }}
            className="text-[11px] text-blue-400 hover:text-blue-300 truncate"
            title={`Open note: ${linkedNote.title}`}
          >
            📝 {linkedNote.title}
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleLink("");
            }}
            className="text-[11px] text-neutral-500 hover:text-neutral-300 shrink-0"
            title="Unlink this note"
          >
            ×
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-1 mt-1">
          <select
            value=""
            onClick={(e) => {
              e.stopPropagation();
            }}
            onChange={(e) => {
              handleLink(e.target.value);
            }}
            className="flex-1 min-w-0 bg-neutral-900 border border-neutral-700 rounded text-[11px] text-neutral-300 px-1 py-0.5 focus:outline-none"
          >
            <option value="">Link a note…</option>
            {storedNotes.map((stored) => (
              <option key={stored.id} value={stored.id}>
                {stored.title}
              </option>
            ))}
          </select>
          <button
            onClick={(e) => {
              e.stopPropagation();
              void handlePromote();
            }}
            className="text-[11px] text-neutral-400 hover:text-neutral-200 shrink-0"
            title="Create a note from this and link it"
          >
            + New
          </button>
        </div>
      )}

      <div className="flex items-center justify-end gap-2 mt-1">
        <button
          onClick={(e) => {
            e.stopPropagation();
            if (projectPath) {
              void updateNote(projectPath, note.id, {
                resolved: !note.resolved,
              });
            }
          }}
          className="text-[11px] text-neutral-400 hover:text-neutral-200"
        >
          {note.resolved ? "Reopen" : "Resolve"}
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            if (projectPath) void deleteNote(projectPath, note.id);
          }}
          className="text-[11px] text-neutral-500 hover:text-red-400"
        >
          Delete
        </button>
      </div>
    </div>
  );
}
