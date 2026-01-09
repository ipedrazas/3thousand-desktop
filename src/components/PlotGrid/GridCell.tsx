import { useState, useRef, useEffect, useCallback } from "react";
import { usePlotGridStore } from "../../stores/plotGridStore";
import { useProjectStore } from "../../stores/projectStore";

interface GridCellProps {
  rowId: string;
  columnId: string;
}

export function GridCell({ rowId, columnId }: GridCellProps) {
  const { project } = useProjectStore();
  const { getCellContent, updateCell, setExpandedCell } = usePlotGridStore();

  const content = getCellContent(rowId, columnId);
  const [isEditing, setIsEditing] = useState(false);
  const [localContent, setLocalContent] = useState(content);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Update local content when store changes
  useEffect(() => {
    setLocalContent(content);
  }, [content]);

  // Focus textarea when editing starts
  useEffect(() => {
    if (isEditing && textareaRef.current) {
      textareaRef.current.focus();
      // Move cursor to end
      const len = textareaRef.current.value.length;
      textareaRef.current.setSelectionRange(len, len);
    }
  }, [isEditing]);

  const handleSave = useCallback(async () => {
    if (!project) {
      setIsEditing(false);
      return;
    }
    if (localContent !== content) {
      await updateCell(project.path, rowId, columnId, localContent);
    }
    setIsEditing(false);
  }, [project, rowId, columnId, localContent, content, updateCell]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      setLocalContent(content);
      setIsEditing(false);
    } else if ((e.metaKey || e.ctrlKey) && e.key === "s") {
      e.preventDefault();
      void handleSave();
    } else if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSave();
    }
  };

  const cellKey = `${rowId}-${columnId}`;

  if (isEditing) {
    return (
      <td className="border border-neutral-700 p-0 min-w-[180px] max-w-[250px]">
        <textarea
          ref={textareaRef}
          value={localContent}
          onChange={(e) => {
            setLocalContent(e.target.value);
          }}
          onBlur={() => {
            void handleSave();
          }}
          onKeyDown={handleKeyDown}
          className="w-full min-h-[80px] p-2 bg-neutral-800 text-neutral-100 text-sm resize-none focus:outline-none focus:ring-1 focus:ring-blue-500"
          placeholder="Enter content..."
        />
      </td>
    );
  }

  return (
    <td
      className="border border-neutral-700 p-2 text-sm text-neutral-300 cursor-pointer hover:bg-neutral-800/50 transition-colors group relative min-w-[180px] max-w-[250px] align-top"
      onClick={() => {
        setIsEditing(true);
      }}
    >
      {content ? (
        <>
          <div className="line-clamp-4 whitespace-pre-wrap break-words">
            {content}
          </div>
          {content.length > 120 && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                setExpandedCell(cellKey);
              }}
              className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 p-1 bg-neutral-700 rounded text-neutral-400 hover:text-neutral-200 transition-all"
              title="Expand"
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
                  d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5v-4m0 4h-4m4 0l-5-5"
                />
              </svg>
            </button>
          )}
        </>
      ) : (
        <span className="text-neutral-600 italic">Click to add...</span>
      )}
    </td>
  );
}
