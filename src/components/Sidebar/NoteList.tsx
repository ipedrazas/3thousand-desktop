import { useEffect } from "react";
import { useNotesStore } from "../../stores/notesStore";
import { useProjectStore } from "../../stores/projectStore";
import { useViewStore } from "../../stores/viewStore";

export function NoteList() {
  const { project } = useProjectStore();
  const { notes, loadNotes, deleteNote } = useNotesStore();
  const { currentView, selectedItemId, showNote, showNewNote, showEditor } =
    useViewStore();

  useEffect(() => {
    if (project) {
      void loadNotes(project.path);
    }
  }, [project]);

  const handleSelect = (id: string) => {
    if (currentView === "note" && selectedItemId === id) {
      showEditor();
    } else {
      showNote(id);
    }
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!project) return;
    if (confirm("Delete this note?")) {
      await deleteNote(project.path, id);
      if (selectedItemId === id) {
        showEditor();
      }
    }
  };

  // Group notes by category
  const notesByCategory = notes.reduce<Record<string, typeof notes>>(
    (acc, note) => {
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
      if (!acc[note.category]) {
        acc[note.category] = [];
      }
      acc[note.category].push(note);
      return acc;
    },
    {},
  );

  const categoryOrder = Object.keys(notesByCategory).sort();

  if (notes.length === 0) {
    return (
      <div className="px-3 py-2">
        <button
          onClick={showNewNote}
          className="text-sm text-neutral-500 hover:text-neutral-300 transition-colors"
        >
          + Add note
        </button>
      </div>
    );
  }

  return (
    <div className="py-1">
      {categoryOrder.map((category) => (
        <div key={category} className="mb-2">
          {/* Category header */}
          <div className="px-3 py-1 text-xs font-medium text-neutral-500 uppercase tracking-wide">
            {category}
          </div>
          {/* Notes in category */}
          {notesByCategory[category].map((note) => (
            <div
              key={note.id}
              className={`group flex items-center gap-2 px-3 py-1.5 text-sm transition-colors cursor-pointer ${
                currentView === "note" && selectedItemId === note.id
                  ? "bg-blue-600 text-white"
                  : "text-neutral-300 hover:bg-neutral-700/50"
              }`}
              onClick={() => {
                handleSelect(note.id);
              }}
            >
              <svg
                className="w-3.5 h-3.5 flex-shrink-0 opacity-50"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                />
              </svg>
              <span className="truncate flex-1">{note.title}</span>
              <button
                onClick={(e) => {
                  void handleDelete(e, note.id);
                }}
                className={`p-1 transition-all ${
                  currentView === "note" && selectedItemId === note.id
                    ? "opacity-70 hover:opacity-100"
                    : "opacity-0 group-hover:opacity-100 text-neutral-500 hover:text-red-400"
                }`}
                title="Delete"
              >
                <svg
                  className="w-3 h-3"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>
          ))}
        </div>
      ))}

      <button
        onClick={showNewNote}
        className={`w-full text-left px-3 py-1.5 text-sm transition-colors ${
          currentView === "new-note"
            ? "bg-blue-600 text-white"
            : "text-neutral-500 hover:text-neutral-300"
        }`}
      >
        + Add note
      </button>
    </div>
  );
}
