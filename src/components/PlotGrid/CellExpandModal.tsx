import { useState, useEffect, useRef, useCallback } from "react";
import { useProjectStore } from "../../stores/projectStore";
import { usePlotGridStore } from "../../stores/plotGridStore";

interface CellExpandModalProps {
  cellKey: string;
  onClose: () => void;
}

export function CellExpandModal({ cellKey, onClose }: CellExpandModalProps) {
  const { project } = useProjectStore();
  const { getCellContent, updateCell, columns, rows } = usePlotGridStore();

  // Parse cell key
  const [rowId, columnId] = cellKey.split("-");
  const content = getCellContent(rowId, columnId);

  const [localContent, setLocalContent] = useState(content);
  const [isSaving, setIsSaving] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Get column and row info for display
  const column = columns.find((c) => c.id === columnId);
  const row = rows.find((r) => r.id === rowId);

  useEffect(() => {
    setLocalContent(content);
  }, [content]);

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  const handleSave = useCallback(async () => {
    if (!project) {
      onClose();
      return;
    }
    if (localContent !== content) {
      setIsSaving(true);
      try {
        await updateCell(project.path, rowId, columnId, localContent);
      } catch (err) {
        console.error("Failed to save cell:", err);
      } finally {
        setIsSaving(false);
      }
    }
    onClose();
  }, [project, rowId, columnId, localContent, content, updateCell, onClose]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      onClose();
    } else if ((e.metaKey || e.ctrlKey) && e.key === "s") {
      e.preventDefault();
      void handleSave();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div
        className="bg-neutral-800 rounded-lg shadow-xl w-full max-w-2xl mx-4 max-h-[80vh] flex flex-col"
        onKeyDown={handleKeyDown}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-neutral-700 flex-shrink-0">
          <div className="flex items-center gap-3">
            {column && (
              <>
                <div
                  className="w-3 h-3 rounded-full"
                  style={{ backgroundColor: column.color }}
                />
                <span className="text-lg font-medium text-neutral-100">
                  {column.name}
                </span>
              </>
            )}
            {row && (
              <span className="text-sm text-neutral-400">
                {row.row_type === "chapter"
                  ? `Chapter: ${row.chapter_filename ?? ""}`
                  : row.row_type === "scene"
                    ? `Scene: ${row.chapter_filename ?? ""} › ${row.scene_filename ?? ""}`
                    : row.label}
              </span>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-1 text-neutral-400 hover:text-neutral-200 transition-colors"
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
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 p-4 overflow-hidden">
          <textarea
            ref={textareaRef}
            value={localContent}
            onChange={(e) => {
              setLocalContent(e.target.value);
            }}
            className="w-full h-full min-h-[300px] bg-neutral-900 border border-neutral-700 rounded p-3 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-blue-500 resize-none"
            placeholder="Enter content..."
          />
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-4 border-t border-neutral-700 flex-shrink-0">
          <div className="text-xs text-neutral-500">
            Press{" "}
            <kbd className="px-1.5 py-0.5 bg-neutral-700 rounded">Cmd+S</kbd> to
            save,{" "}
            <kbd className="px-1.5 py-0.5 bg-neutral-700 rounded">Esc</kbd> to
            cancel
          </div>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 text-sm text-neutral-300 hover:text-neutral-100 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={() => {
                void handleSave();
              }}
              disabled={isSaving}
              className="px-4 py-2 text-sm bg-blue-600 hover:bg-blue-500 disabled:bg-neutral-700 text-white rounded transition-colors"
            >
              {isSaving ? "Saving..." : "Save"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
