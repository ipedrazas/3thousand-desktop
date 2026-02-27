import { useState, useEffect, useRef, useCallback } from "react";
import { useFindStore } from "../stores/findStore";

export function FindBar() {
  const {
    isOpen,
    query,
    caseSensitive,
    totalMatches,
    currentMatchIndex,
    setQuery,
    toggleCaseSensitive,
    goToNextMatch,
    goToPreviousMatch,
    closeFind,
  } = useFindStore();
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
      if (e.key === "Enter") {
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
    [goToNextMatch, goToPreviousMatch, closeFind],
  );

  if (!isOpen) return null;

  const matchDisplay =
    totalMatches > 0
      ? `${currentMatchIndex + 1} of ${totalMatches}`
      : query
        ? "No results"
        : "";

  return (
    <div className="absolute top-2 right-4 z-50 flex items-center gap-1.5 bg-neutral-800 border border-neutral-600 rounded-lg px-2 py-1.5 shadow-lg">
      <input
        ref={inputRef}
        type="text"
        value={inputValue}
        onChange={handleInputChange}
        onKeyDown={handleKeyDown}
        placeholder="Find..."
        className="bg-transparent text-neutral-100 text-sm outline-none w-48 placeholder:text-neutral-500"
      />

      {/* Match counter */}
      <span className="text-xs text-neutral-400 min-w-[60px] text-center whitespace-nowrap">
        {matchDisplay}
      </span>

      {/* Case sensitive toggle */}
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

      {/* Previous match */}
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

      {/* Next match */}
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

      {/* Close */}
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
  );
}
