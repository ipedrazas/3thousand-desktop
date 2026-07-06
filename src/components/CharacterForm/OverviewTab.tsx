import { useState, useEffect, useRef } from "react";
import { useProjectStore } from "../../stores/projectStore";
import { useWikilinksStore, Backlink } from "../../stores/wikilinksStore";
import { useViewStore } from "../../stores/viewStore";

interface OverviewTabProps {
  name: string;
  setName: (name: string) => void;
  description: string;
  setDescription: (description: string) => void;
  color: string;
  setColor: (color: string) => void;
  colors: { value: string; name: string }[];
  characterId: string | null;
  isNew: boolean;
  /** Persist the character; overrides let click handlers pass fresh values */
  onAutoSave: (overrides?: { color?: string }) => void;
}

export function OverviewTab({
  name,
  setName,
  description,
  setDescription,
  color,
  setColor,
  colors,
  characterId,
  isNew,
  onAutoSave,
}: OverviewTabProps) {
  const { project } = useProjectStore();
  const { getCharacterBacklinks } = useWikilinksStore();
  const { showNote } = useViewStore();

  // Backlinks state
  const [backlinks, setBacklinks] = useState<Backlink[]>([]);

  // Auto-grow the description textarea with its content
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = descriptionRef.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = `${String(el.scrollHeight)}px`;
    }
  }, [description]);

  // Load backlinks when characterId changes
  useEffect(() => {
    if (project && characterId && !isNew) {
      getCharacterBacklinks(project.path, characterId)
        .then(setBacklinks)
        .catch(console.error);
    } else {
      setBacklinks([]);
    }
  }, [project, characterId, isNew, getCharacterBacklinks]);

  return (
    <div className="py-4 px-6">
      {/* Basics Section */}
      <div className="mb-6">
        <h3 className="text-xs font-medium text-neutral-500 uppercase tracking-wide mb-3">
          Basics
        </h3>

        {/* Color picker */}
        <div className="flex flex-wrap gap-1.5 mb-4">
          {colors.map((c) => (
            <button
              key={c.value}
              onClick={() => {
                setColor(c.value);
                onAutoSave({ color: c.value });
              }}
              className={`w-6 h-6 rounded-full transition-all ${
                color === c.value
                  ? "ring-2 ring-white ring-offset-1 ring-offset-neutral-900"
                  : "hover:scale-110"
              }`}
              style={{ backgroundColor: c.value }}
              title={c.name}
            />
          ))}
        </div>

        {/* Name input */}
        <div className="mb-4">
          <label className="block text-xs text-neutral-400 mb-1.5">Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
            }}
            onBlur={() => {
              onAutoSave();
            }}
            placeholder="Character name"
            className="w-full px-3 py-2 bg-neutral-800 border border-neutral-700 rounded text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-blue-500"
            autoFocus
          />
        </div>

        {/* Description */}
        <div className="mb-4">
          <label className="block text-xs text-neutral-400 mb-1.5">
            Physical Description & Background
          </label>
          <textarea
            ref={descriptionRef}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
            }}
            onBlur={() => {
              onAutoSave();
            }}
            placeholder="Physical appearance, age, background details..."
            className="w-full min-h-[200px] px-3 py-2 bg-neutral-800 border border-neutral-700 rounded text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-blue-500 resize-none leading-relaxed overflow-hidden"
          />
          {!isNew && (
            <p className="text-xs text-neutral-600 mt-1">
              Saves when you click away
            </p>
          )}
        </div>
      </div>

      {/* Mentioned In Notes - only show for existing characters with backlinks */}
      {!isNew && characterId && backlinks.length > 0 && (
        <div className="mb-6">
          <h3 className="text-xs font-medium text-neutral-500 uppercase tracking-wide mb-3">
            Mentioned In Notes
          </h3>
          <div className="space-y-1">
            {backlinks.map((link) => (
              <button
                key={`${link.noteId}-${link.displayText}`}
                onClick={() => {
                  showNote(link.noteId);
                }}
                className="flex items-center gap-2 text-sm text-neutral-400 hover:text-blue-400 transition-colors w-full text-left"
              >
                <svg
                  className="w-3.5 h-3.5 flex-shrink-0"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                  />
                </svg>
                <span className="truncate">{link.noteTitle}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Hint for new characters */}
      {isNew && (
        <div className="p-4 bg-neutral-800/50 border border-neutral-700 rounded-lg text-sm text-neutral-400">
          <p className="mb-2">
            Save this character to unlock additional profile sections:
          </p>
          <ul className="list-disc list-inside space-y-1 text-neutral-500">
            <li>Psychology & Behavior (wants, needs, fears, beliefs)</li>
            <li>Voice Lab (dialogue samples, speech patterns)</li>
            <li>Scenarios (behavior in key situations)</li>
          </ul>
        </div>
      )}
    </div>
  );
}
