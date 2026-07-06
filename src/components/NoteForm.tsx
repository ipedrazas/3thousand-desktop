import { useState, useEffect, useCallback, useRef } from "react";
import { useNotesStore } from "../stores/notesStore";
import { useProjectStore } from "../stores/projectStore";
import { useViewStore } from "../stores/viewStore";
import { NoteEditor } from "./NoteEditor";
import { printHtml } from "../lib/print";

interface NoteFormProps {
  noteId?: string | null;
  isNew?: boolean;
}

export function NoteForm({ noteId, isNew = false }: NoteFormProps) {
  const { project } = useProjectStore();
  const {
    notes,
    folders,
    createNote,
    updateNote,
    deleteNote,
    loadFolders,
    moveNoteToFolder,
  } = useNotesStore();
  const { showEditor, showNote } = useViewStore();

  const [content, setContent] = useState("");
  const [folderId, setFolderId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const initialContentRef = useRef<string>("");

  useEffect(() => {
    if (project) {
      void loadFolders(project.path);
    }
  }, [project]);

  // Extract title from content (handles both plain text and HTML)
  const getTitleFromContent = (text: string) => {
    if (!text) return "Untitled";

    // If it's HTML content, extract text from first element or h1
    if (text.includes("<")) {
      // Try to find h1 first
      const h1Match = /<h1[^>]*>(.*?)<\/h1>/i.exec(text);
      if (h1Match) {
        const title = h1Match[1].replace(/<[^>]*>/g, "").trim();
        return title || "Untitled";
      }

      // Otherwise get first paragraph or any text
      const firstPMatch = /<p[^>]*>(.*?)<\/p>/i.exec(text);
      if (firstPMatch) {
        const title = firstPMatch[1].replace(/<[^>]*>/g, "").trim();
        return title || "Untitled";
      }

      // Fallback: strip all tags and get first line
      const textContent = text.replace(/<[^>]*>/g, "").trim();
      const firstLine = textContent.split("\n")[0].trim();
      return firstLine || "Untitled";
    }

    // Plain text: use first line
    const firstLine = text.split("\n")[0].trim();
    return firstLine || "Untitled";
  };

  // Load note data if editing
  useEffect(() => {
    if (noteId && !isNew) {
      const note = notes.find((n) => n.id === noteId);
      if (note) {
        // For rich text: if content is plain text, wrap in paragraph
        // Otherwise use as-is (HTML content)
        let noteContent = note.content;

        // If old plain text format (has title separate), convert to HTML
        if (!noteContent.includes("<") && note.title) {
          noteContent = `<h1>${note.title}</h1>${noteContent ? `<p>${noteContent.replace(/\n/g, "</p><p>")}</p>` : ""}`;
        }

        setContent(noteContent);
        initialContentRef.current = noteContent;
        setIsDirty(false);
        setFolderId(note.folder_id);
      }
    } else {
      // Reset form for new note
      setContent("");
      initialContentRef.current = "";
      setIsDirty(false);
      setFolderId(null);
    }
  }, [noteId, isNew, notes]);

  // Handle content changes and track dirty state
  const handleContentChange = useCallback((newContent: string) => {
    setContent(newContent);
    // Track dirty state for both new and existing notes
    if (newContent !== initialContentRef.current) {
      setIsDirty(true);
    }
  }, []);

  const handleSave = useCallback(async () => {
    const title = getTitleFromContent(content);
    if (!project || !title || title === "Untitled") return;

    setIsSaving(true);
    try {
      // For rich text, store the full HTML as content
      // Title is extracted from content for display purposes
      if (isNew) {
        const newNote = await createNote(project.path, {
          title: title,
          content: content, // Store full HTML
          folder_id: folderId,
        });
        // Navigate to the newly created note
        showNote(newNote.id);
      } else if (noteId) {
        await updateNote(project.path, noteId, {
          title: title,
          content: content, // Store full HTML
        });
        // Update the initial content ref and clear dirty state
        initialContentRef.current = content;
        setIsDirty(false);
      }
    } catch (err) {
      console.error("Failed to save note:", err);
    } finally {
      setIsSaving(false);
    }
  }, [
    content,
    project,
    folderId,
    isNew,
    noteId,
    createNote,
    updateNote,
    showNote,
  ]);

  // Keyboard shortcut for save (CMD+S / Ctrl+S)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        void handleSave();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [handleSave]);

  // Auto-save with debounce (for both new and existing notes)
  useEffect(() => {
    if (!isDirty) return;

    // For new notes, require valid title before auto-saving
    if (isNew) {
      const title = getTitleFromContent(content);
      if (!title || title === "Untitled") return;
    }

    // For existing notes, require noteId
    if (!isNew && !noteId) return;

    const timer = setTimeout(() => {
      void handleSave();
    }, 2000);

    return () => {
      clearTimeout(timer);
    };
  }, [content, isDirty, isNew, noteId, handleSave]);

  const handleFolderChange = async (value: string) => {
    const newFolderId = value || null;
    setFolderId(newFolderId);
    // Existing notes move immediately; new notes pick it up on first save
    if (!isNew && noteId && project) {
      try {
        await moveNoteToFolder(project.path, noteId, newFolderId);
      } catch (err) {
        console.error("Failed to move note:", err);
      }
    }
  };

  // Opens the OS print dialog, where the note can be saved as a PDF
  const handleExportPdf = async () => {
    await printHtml(content);
  };

  const handleDelete = async () => {
    if (!project || !noteId) return;
    if (!confirm("Delete this note? This cannot be undone.")) return;

    try {
      await deleteNote(project.path, noteId);
      showEditor();
    } catch (err) {
      console.error("Failed to delete note:", err);
    }
  };

  const currentTitle = getTitleFromContent(content);
  const hasValidTitle = currentTitle && currentTitle !== "Untitled";

  return (
    <div className="flex-1 overflow-y-auto bg-neutral-900">
      <div className="py-4 px-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <button
              onClick={showEditor}
              className="text-neutral-400 hover:text-neutral-200 transition-colors"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 19l-7-7 7-7"
                />
              </svg>
            </button>
            <span className="text-sm text-neutral-500">
              {hasValidTitle ? currentTitle : "New Note"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={folderId ?? ""}
              onChange={(e) => {
                void handleFolderChange(e.target.value);
              }}
              className="px-2 py-1 text-xs bg-neutral-800 border border-neutral-600 rounded text-neutral-300 focus:outline-none focus:border-blue-500 max-w-40"
              title="Folder"
            >
              <option value="">No folder</option>
              {folders.map((folder) => (
                <option key={folder.id} value={folder.id}>
                  {folder.name}
                </option>
              ))}
            </select>
            <button
              onClick={() => {
                void handleExportPdf();
              }}
              disabled={!content.trim()}
              className="p-1.5 text-neutral-500 hover:text-neutral-200 disabled:text-neutral-700 transition-colors"
              title="Export to PDF (via the print dialog)"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"
                />
              </svg>
            </button>
            {!isNew && (
              <button
                onClick={() => {
                  void handleDelete();
                }}
                className="p-1.5 text-neutral-500 hover:text-red-400 transition-colors"
                title="Delete note"
              >
                <svg
                  className="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                  />
                </svg>
              </button>
            )}
            <button
              onClick={() => {
                void handleSave();
              }}
              disabled={!hasValidTitle || isSaving}
              className="px-3 py-1 text-sm bg-blue-600 hover:bg-blue-500 disabled:bg-neutral-700 disabled:text-neutral-500 rounded transition-colors"
            >
              {isSaving ? "Saving..." : "Save"}
            </button>
          </div>
        </div>

        {/* Rich text editor with image support */}
        <div className="h-[calc(100vh-140px)]">
          <NoteEditor
            content={content}
            onChange={handleContentChange}
            projectPath={project?.path ?? ""}
            placeholder="Start with a heading for your note title..."
            autoFocus={isNew}
          />
        </div>

        {/* Save indicator */}
        <div className="fixed bottom-4 right-72 text-xs text-neutral-500">
          {isSaving
            ? "Saving..."
            : isDirty
              ? "Unsaved changes..."
              : isNew
                ? ""
                : "Saved"}
        </div>
      </div>
    </div>
  );
}
