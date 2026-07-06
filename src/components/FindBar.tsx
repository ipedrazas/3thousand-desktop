import { useState, useEffect, useRef, useCallback } from "react";
import { useFindStore, ProjectSearchResult } from "../stores/findStore";
import { useProjectStore } from "../stores/projectStore";
import { useEditorStore } from "../stores/editorStore";
import { useViewStore } from "../stores/viewStore";

const TYPE_ICONS: Record<ProjectSearchResult["result_type"], string> = {
  chapter: "📖",
  scene: "📄",
  note: "📝",
};

export function FindBar() {
  const {
    isOpen,
    query,
    caseSensitive,
    totalMatches,
    currentMatchIndex,
    showReplace,
    replaceText,
    scope,
    projectResults,
    isSearchingProject,
    setQuery,
    toggleCaseSensitive,
    goToNextMatch,
    goToPreviousMatch,
    toggleReplace,
    setReplaceText,
    replaceCurrent,
    replaceAll,
    setScope,
    searchProject,
    closeFind,
  } = useFindStore();
  const { project } = useProjectStore();
  const { showEditor, showNote } = useViewStore();
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [inputValue, setInputValue] = useState(query);

  // Sync local input value when store query changes externally (e.g., pre-populate from selection)
  useEffect(() => {
    setInputValue(query);
  }, [query]);

  // Auto-focus input when opened
  useEffect(() => {
    if (isOpen) {
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }
  }, [isOpen]);

  // Run the project-wide search when in project scope
  useEffect(() => {
    if (isOpen && scope === "project" && project) {
      void searchProject(project.path);
    }
  }, [isOpen, scope, query, caseSensitive, project, searchProject]);

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      setInputValue(value);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        setQuery(value);
      }, 150);
    },
    [setQuery],
  );

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter" && scope === "document") {
        e.preventDefault();
        if (e.shiftKey) {
          goToPreviousMatch();
        } else {
          goToNextMatch();
        }
      }
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeFind();
      }
    },
    [goToNextMatch, goToPreviousMatch, closeFind, scope],
  );

  const handleResultClick = useCallback(
    (result: ProjectSearchResult) => {
      if (!project) return;
      if (result.result_type === "note" && result.note_id) {
        showNote(result.note_id);
      } else if (result.chapter_filename) {
        void useEditorStore
          .getState()
          .loadChapter(
            project.path,
            result.chapter_filename,
            result.scene_filename,
          );
        showEditor();
        // Switch to document scope so the matches highlight in the editor
        setScope("document");
      }
    },
    [project, showNote, showEditor, setScope],
  );

  if (!isOpen) return null;

  const matchDisplay =
    totalMatches > 0
      ? `${String(currentMatchIndex + 1)} of ${String(totalMatches)}`
      : query
        ? "No results"
        : "";

  return (
    <div className="absolute top-2 right-4 z-50 w-[420px]">
      <div className="bg-neutral-800 border border-neutral-600 rounded-lg shadow-lg">
        {/* Scope tabs */}
        <div className="flex items-center gap-1 px-2 pt-1.5">
          <button
            onClick={() => {
              setScope("document");
            }}
            className={`px-2 py-0.5 text-xs rounded transition-colors ${
              scope === "document"
                ? "bg-neutral-700 text-neutral-100"
                : "text-neutral-400 hover:text-neutral-200"
            }`}
          >
            This document
          </button>
          <button
            onClick={() => {
              setScope("project");
            }}
            className={`px-2 py-0.5 text-xs rounded transition-colors ${
              scope === "project"
                ? "bg-neutral-700 text-neutral-100"
                : "text-neutral-400 hover:text-neutral-200"
            }`}
          >
            Whole project
          </button>
        </div>

        {/* Find row */}
        <div className="flex items-center gap-1.5 px-2 py-1.5">
          {scope === "document" && (
            <button
              onClick={toggleReplace}
              className="p-0.5 text-neutral-400 hover:text-neutral-200 rounded transition-colors"
              title={showReplace ? "Hide replace" : "Show replace"}
            >
              <svg
                className={`w-3 h-3 transition-transform ${showReplace ? "rotate-90" : ""}`}
                fill="currentColor"
                viewBox="0 0 20 20"
              >
                <path
                  fillRule="evenodd"
                  d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z"
                  clipRule="evenodd"
                />
              </svg>
            </button>
          )}
          <input
            ref={inputRef}
            type="text"
            value={inputValue}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            placeholder={scope === "project" ? "Search project..." : "Find..."}
            className="bg-transparent text-neutral-100 text-sm outline-none flex-1 placeholder:text-neutral-500"
          />

          {scope === "document" && (
            <span className="text-xs text-neutral-400 min-w-[60px] text-center whitespace-nowrap">
              {matchDisplay}
            </span>
          )}

          <button
            onClick={toggleCaseSensitive}
            className={`p-1 rounded text-xs font-mono transition-colors ${
              caseSensitive
                ? "bg-blue-600 text-white"
                : "text-neutral-400 hover:text-neutral-200 hover:bg-neutral-700"
            }`}
            title="Match case"
          >
            Aa
          </button>

          {scope === "document" && (
            <>
              <button
                onClick={goToPreviousMatch}
                disabled={totalMatches === 0}
                className="p-1 text-neutral-400 hover:text-neutral-200 hover:bg-neutral-700 rounded transition-colors disabled:opacity-30 disabled:cursor-default"
                title="Previous match (Shift+Enter)"
              >
                <svg
                  className="w-3.5 h-3.5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M5 15l7-7 7 7"
                  />
                </svg>
              </button>
              <button
                onClick={goToNextMatch}
                disabled={totalMatches === 0}
                className="p-1 text-neutral-400 hover:text-neutral-200 hover:bg-neutral-700 rounded transition-colors disabled:opacity-30 disabled:cursor-default"
                title="Next match (Enter)"
              >
                <svg
                  className="w-3.5 h-3.5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 9l-7 7-7-7"
                  />
                </svg>
              </button>
            </>
          )}

          <button
            onClick={closeFind}
            className="p-1 text-neutral-400 hover:text-neutral-200 hover:bg-neutral-700 rounded transition-colors"
            title="Close (Escape)"
          >
            <svg
              className="w-3.5 h-3.5"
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

        {/* Replace row */}
        {scope === "document" && showReplace && (
          <div className="flex items-center gap-1.5 px-2 pb-1.5 pl-7">
            <input
              type="text"
              value={replaceText}
              onChange={(e) => {
                setReplaceText(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  replaceCurrent();
                }
                if (e.key === "Escape") {
                  e.preventDefault();
                  e.stopPropagation();
                  closeFind();
                }
              }}
              placeholder="Replace with..."
              className="bg-transparent text-neutral-100 text-sm outline-none flex-1 placeholder:text-neutral-500"
            />
            <button
              onClick={replaceCurrent}
              disabled={totalMatches === 0}
              className="px-2 py-0.5 text-xs text-neutral-300 hover:text-neutral-100 hover:bg-neutral-700 rounded transition-colors disabled:opacity-30 disabled:cursor-default"
              title="Replace current match (Enter)"
            >
              Replace
            </button>
            <button
              onClick={replaceAll}
              disabled={totalMatches === 0}
              className="px-2 py-0.5 text-xs text-neutral-300 hover:text-neutral-100 hover:bg-neutral-700 rounded transition-colors disabled:opacity-30 disabled:cursor-default"
              title="Replace all matches"
            >
              All
            </button>
          </div>
        )}
      </div>

      {/* Project results panel */}
      {scope === "project" && query && (
        <div className="mt-1 bg-neutral-800 border border-neutral-600 rounded-lg shadow-lg max-h-80 overflow-y-auto">
          {isSearchingProject ? (
            <div className="px-3 py-2 text-xs text-neutral-500">Searching…</div>
          ) : projectResults.length === 0 ? (
            <div className="px-3 py-2 text-xs text-neutral-500">
              No results in this project
            </div>
          ) : (
            projectResults.map((result, index) => (
              <button
                key={`${result.result_type}-${result.chapter_filename ?? ""}-${result.scene_filename ?? ""}-${result.note_id ?? ""}-${String(index)}`}
                onClick={() => {
                  handleResultClick(result);
                }}
                className="w-full text-left px-3 py-2 hover:bg-neutral-700 transition-colors border-b border-neutral-700/50 last:border-b-0"
              >
                <div className="flex items-center gap-2">
                  <span className="text-xs">
                    {TYPE_ICONS[result.result_type]}
                  </span>
                  <span className="text-sm text-neutral-200 truncate flex-1">
                    {result.title}
                  </span>
                  <span className="text-xs text-neutral-500">
                    {result.match_count}
                  </span>
                </div>
                <p className="text-xs text-neutral-500 truncate mt-0.5 pl-6">
                  {result.snippet}
                </p>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
