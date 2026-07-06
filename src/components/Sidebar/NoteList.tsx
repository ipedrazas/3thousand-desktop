import { useEffect, useRef, useState } from "react";
import {
  DndContext,
  DragEndEvent,
  DragStartEvent,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { Note, NoteFolder, useNotesStore } from "../../stores/notesStore";
import { useProjectStore } from "../../stores/projectStore";
import { useViewStore } from "../../stores/viewStore";
import { toastError } from "../../stores/toastStore";
import { errorMessage } from "../../lib/errors";

const FOLDER_DROP_PREFIX = "folder:";
const ROOT_DROP_ID = "root";

function NoteIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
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
  );
}

function FolderIcon({
  className,
  open,
}: {
  className?: string;
  open?: boolean;
}) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
    >
      {open ? (
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M5 19a2 2 0 01-2-2V7a2 2 0 012-2h4l2 2h4a2 2 0 012 2v1M5 19h14a2 2 0 002-2v-5a2 2 0 00-2-2H9a2 2 0 00-2 2v5a2 2 0 01-2 2z"
        />
      ) : (
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"
        />
      )}
    </svg>
  );
}

function DeleteButton({
  onClick,
  isSelected,
  title,
}: {
  onClick: (e: React.MouseEvent) => void;
  isSelected: boolean;
  title: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`p-1 transition-all ${
        isSelected
          ? "opacity-70 hover:opacity-100"
          : "opacity-0 group-hover:opacity-100 text-neutral-500 hover:text-red-400"
      }`}
      title={title}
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
  );
}

interface DraggableNoteProps {
  note: Note;
  isSelected: boolean;
  indented: boolean;
  onSelect: () => void;
  onDelete: (e: React.MouseEvent) => void;
}

function DraggableNote({
  note,
  isSelected,
  indented,
  onSelect,
  onDelete,
}: DraggableNoteProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({ id: note.id });

  const style = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.4 : 1,
    zIndex: isDragging ? 10 : undefined,
    position: isDragging ? ("relative" as const) : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={`group flex items-center gap-2 ${indented ? "pl-7 pr-3" : "px-3"} py-1.5 text-sm transition-colors cursor-pointer ${
        isSelected
          ? "bg-blue-600 text-white"
          : "text-neutral-300 hover:bg-neutral-700/50"
      }`}
      onClick={onSelect}
    >
      <NoteIcon className="w-3.5 h-3.5 flex-shrink-0 opacity-50" />
      <span className="truncate flex-1">{note.title}</span>
      <DeleteButton onClick={onDelete} isSelected={isSelected} title="Delete" />
    </div>
  );
}

interface FolderSectionProps {
  folder: NoteFolder;
  notes: Note[];
  isExpanded: boolean;
  onToggle: () => void;
  onRename: (name: string) => void;
  onDelete: () => void;
  renderNote: (note: Note) => React.ReactNode;
}

function FolderSection({
  folder,
  notes,
  isExpanded,
  onToggle,
  onRename,
  onDelete,
  renderNote,
}: FolderSectionProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: `${FOLDER_DROP_PREFIX}${folder.id}`,
  });
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(folder.name);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isEditing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [isEditing]);

  const commitRename = () => {
    setIsEditing(false);
    const name = editValue.trim();
    if (name && name !== folder.name) {
      onRename(name);
    } else {
      setEditValue(folder.name);
    }
  };

  return (
    <div
      ref={setNodeRef}
      className={`rounded transition-colors ${isOver ? "bg-blue-500/15 ring-1 ring-inset ring-blue-500/50" : ""}`}
    >
      <div
        className="group flex items-center gap-1.5 px-2 py-1.5 text-sm text-neutral-300 hover:bg-neutral-700/50 transition-colors cursor-pointer"
        onClick={onToggle}
      >
        <svg
          className={`w-3 h-3 flex-shrink-0 text-neutral-500 transition-transform ${isExpanded ? "rotate-90" : ""}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M9 5l7 7-7 7"
          />
        </svg>
        <FolderIcon
          className="w-3.5 h-3.5 flex-shrink-0 text-neutral-500"
          open={isExpanded}
        />
        {isEditing ? (
          <input
            ref={inputRef}
            type="text"
            value={editValue}
            onChange={(e) => {
              setEditValue(e.target.value);
            }}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                commitRename();
              } else if (e.key === "Escape") {
                setEditValue(folder.name);
                setIsEditing(false);
              }
            }}
            onClick={(e) => {
              e.stopPropagation();
            }}
            className="flex-1 min-w-0 px-1 py-0 bg-neutral-800 border border-blue-500 rounded text-sm text-neutral-100 focus:outline-none"
          />
        ) : (
          <span
            className="truncate flex-1 font-medium"
            onDoubleClick={(e) => {
              e.stopPropagation();
              setEditValue(folder.name);
              setIsEditing(true);
            }}
            title="Double-click to rename"
          >
            {folder.name}
          </span>
        )}
        <span className="text-xs text-neutral-600">{notes.length}</span>
        <DeleteButton
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          isSelected={false}
          title="Delete folder"
        />
      </div>
      {isExpanded && notes.map(renderNote)}
      {isExpanded && notes.length === 0 && (
        <div className="pl-7 pr-3 py-1 text-xs text-neutral-600 italic">
          Empty — drag notes here
        </div>
      )}
    </div>
  );
}

export function NoteList() {
  const { project } = useProjectStore();
  const {
    notes,
    folders,
    loadNotes,
    loadFolders,
    deleteNote,
    createFolder,
    renameFolder,
    deleteFolder,
    moveNoteToFolder,
  } = useNotesStore();
  const { currentView, selectedItemId, showNote, showNewNote, showEditor } =
    useViewStore();

  const [collapsedFolders, setCollapsedFolders] = useState<Set<string>>(
    new Set(),
  );
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [activeNote, setActiveNote] = useState<Note | null>(null);
  // The browser fires a click on the row right after a drag ends; swallow it
  const justDraggedRef = useRef(false);
  const newFolderInputRef = useRef<HTMLInputElement>(null);

  // A small drag threshold keeps plain clicks working on draggable rows
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
  );

  useEffect(() => {
    if (project) {
      void loadNotes(project.path);
      void loadFolders(project.path);
    }
  }, [project]);

  useEffect(() => {
    if (isCreatingFolder) {
      newFolderInputRef.current?.focus();
    }
  }, [isCreatingFolder]);

  const handleSelect = (id: string) => {
    if (justDraggedRef.current) {
      justDraggedRef.current = false;
      return;
    }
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

  const handleDeleteFolder = async (folder: NoteFolder) => {
    if (!project) return;
    if (
      confirm(
        `Delete folder "${folder.name}"? Notes inside will move to the top level.`,
      )
    ) {
      try {
        await deleteFolder(project.path, folder.id);
      } catch (err) {
        toastError(`Failed to delete folder: ${errorMessage(err)}`);
      }
    }
  };

  const handleRenameFolder = async (folderId: string, name: string) => {
    if (!project) return;
    try {
      await renameFolder(project.path, folderId, name);
    } catch (err) {
      toastError(`Failed to rename folder: ${errorMessage(err)}`);
    }
  };

  const handleCreateFolder = async () => {
    const name = newFolderName.trim();
    setIsCreatingFolder(false);
    setNewFolderName("");
    if (!project || !name) return;
    try {
      await createFolder(project.path, name);
    } catch (err) {
      toastError(`Failed to create folder: ${errorMessage(err)}`);
    }
  };

  const handleDragStart = (event: DragStartEvent) => {
    const note = notes.find((n) => n.id === event.active.id);
    setActiveNote(note ?? null);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveNote(null);
    justDraggedRef.current = true;
    setTimeout(() => {
      justDraggedRef.current = false;
    }, 0);
    if (!project || !over) return;

    const note = notes.find((n) => n.id === active.id);
    if (!note) return;

    const overId = String(over.id);
    const targetFolderId = overId.startsWith(FOLDER_DROP_PREFIX)
      ? overId.slice(FOLDER_DROP_PREFIX.length)
      : null;

    if (targetFolderId === note.folder_id) return;

    try {
      await moveNoteToFolder(project.path, note.id, targetFolderId);
      if (targetFolderId) {
        // Reveal the note in its new folder
        setCollapsedFolders((prev) => {
          const next = new Set(prev);
          next.delete(targetFolderId);
          return next;
        });
      }
    } catch (err) {
      toastError(`Failed to move note: ${errorMessage(err)}`);
    }
  };

  const toggleFolder = (folderId: string) => {
    setCollapsedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) {
        next.delete(folderId);
      } else {
        next.add(folderId);
      }
      return next;
    });
  };

  const rootNotes = notes.filter((n) => !n.folder_id);
  const notesInFolder = (folderId: string) =>
    notes.filter((n) => n.folder_id === folderId);

  const renderNote = (note: Note, indented: boolean) => (
    <DraggableNote
      key={note.id}
      note={note}
      indented={indented}
      isSelected={currentView === "note" && selectedItemId === note.id}
      onSelect={() => {
        handleSelect(note.id);
      }}
      onDelete={(e) => {
        void handleDelete(e, note.id);
      }}
    />
  );

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={handleDragStart}
      onDragEnd={(e) => {
        void handleDragEnd(e);
      }}
      onDragCancel={() => {
        setActiveNote(null);
      }}
    >
      <div className="py-1">
        {folders.map((folder) => (
          <FolderSection
            key={folder.id}
            folder={folder}
            notes={notesInFolder(folder.id)}
            isExpanded={!collapsedFolders.has(folder.id)}
            onToggle={() => {
              toggleFolder(folder.id);
            }}
            onRename={(name) => {
              void handleRenameFolder(folder.id, name);
            }}
            onDelete={() => {
              void handleDeleteFolder(folder);
            }}
            renderNote={(note) => renderNote(note, true)}
          />
        ))}

        <RootDropZone
          isDraggingFromFolder={Boolean(activeNote?.folder_id)}
          hasFolders={folders.length > 0}
        >
          {rootNotes.map((note) => renderNote(note, false))}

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
        </RootDropZone>

        {isCreatingFolder ? (
          <div className="flex items-center gap-1.5 px-3 py-1.5">
            <FolderIcon className="w-3.5 h-3.5 flex-shrink-0 text-neutral-500" />
            <input
              ref={newFolderInputRef}
              type="text"
              value={newFolderName}
              onChange={(e) => {
                setNewFolderName(e.target.value);
              }}
              onBlur={() => {
                void handleCreateFolder();
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  void handleCreateFolder();
                } else if (e.key === "Escape") {
                  setIsCreatingFolder(false);
                  setNewFolderName("");
                }
              }}
              placeholder="Folder name"
              className="flex-1 min-w-0 px-1 py-0.5 bg-neutral-800 border border-blue-500 rounded text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none"
            />
          </div>
        ) : (
          <button
            onClick={() => {
              setIsCreatingFolder(true);
            }}
            className="w-full text-left px-3 py-1.5 text-sm text-neutral-500 hover:text-neutral-300 transition-colors"
          >
            + New folder
          </button>
        )}
      </div>
    </DndContext>
  );
}

interface RootDropZoneProps {
  isDraggingFromFolder: boolean;
  hasFolders: boolean;
  children: React.ReactNode;
}

function RootDropZone({
  isDraggingFromFolder,
  hasFolders,
  children,
}: RootDropZoneProps) {
  const { setNodeRef, isOver } = useDroppable({ id: ROOT_DROP_ID });

  return (
    <div
      ref={setNodeRef}
      className={`${hasFolders ? "mt-1" : ""} rounded transition-colors ${
        isOver && isDraggingFromFolder
          ? "bg-blue-500/15 ring-1 ring-inset ring-blue-500/50"
          : ""
      }`}
    >
      {isDraggingFromFolder && (
        <div className="mx-3 my-1 px-2 py-1 text-xs text-neutral-500 border border-dashed border-neutral-600 rounded text-center">
          Drop here to move out of folder
        </div>
      )}
      {children}
    </div>
  );
}
