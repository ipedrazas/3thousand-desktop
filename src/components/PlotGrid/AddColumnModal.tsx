import { useState, useEffect, useRef } from "react";
import { useProjectStore } from "../../stores/projectStore";
import { usePlotGridStore } from "../../stores/plotGridStore";

const COLUMN_TYPES = [
  { value: "text", label: "Text", description: "General purpose text field" },
  { value: "plot", label: "Plot", description: "Main plot or subplot events" },
  {
    value: "character",
    label: "Character Arc",
    description: "Character development",
  },
  { value: "theme", label: "Theme", description: "Thematic elements" },
  { value: "time", label: "Time", description: "Timeline or pacing" },
  { value: "pov", label: "POV", description: "Point of view character" },
  {
    value: "setting",
    label: "Setting",
    description: "Location or world-building",
  },
  {
    value: "conflict",
    label: "Conflict",
    description: "Tensions and obstacles",
  },
];

const COLORS = [
  { value: "#6366f1", name: "Indigo" },
  { value: "#ec4899", name: "Pink" },
  { value: "#f59e0b", name: "Amber" },
  { value: "#10b981", name: "Emerald" },
  { value: "#3b82f6", name: "Blue" },
  { value: "#8b5cf6", name: "Violet" },
  { value: "#ef4444", name: "Red" },
  { value: "#06b6d4", name: "Cyan" },
];

interface AddColumnModalProps {
  onClose: () => void;
}

export function AddColumnModal({ onClose }: AddColumnModalProps) {
  const { project } = useProjectStore();
  const { createColumn, columns } = usePlotGridStore();

  const [name, setName] = useState("");
  const [columnType, setColumnType] = useState("text");
  const [color, setColor] = useState(
    COLORS[columns.length % COLORS.length].value,
  );
  const [isSaving, setIsSaving] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleSave = async () => {
    if (!project || !name.trim()) return;

    setIsSaving(true);
    try {
      await createColumn(project.path, {
        name: name.trim(),
        column_type: columnType,
        color,
      });
      onClose();
    } catch (err) {
      console.error("Failed to create column:", err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      onClose();
    } else if ((e.metaKey || e.ctrlKey) && e.key === "s") {
      e.preventDefault();
      void handleSave();
    } else if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSave();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div
        className="bg-neutral-800 rounded-lg shadow-xl w-full max-w-md mx-4"
        onKeyDown={handleKeyDown}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-neutral-700">
          <h2 className="text-lg font-medium text-neutral-100">Add Column</h2>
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
        <div className="p-4 space-y-4">
          {/* Name input */}
          <div>
            <label className="block text-sm font-medium text-neutral-300 mb-1">
              Name
            </label>
            <input
              ref={inputRef}
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
              }}
              placeholder="e.g., Main Plot, Character Arc, Theme..."
              className="w-full bg-neutral-900 border border-neutral-700 rounded px-3 py-2 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          {/* Column type */}
          <div>
            <label className="block text-sm font-medium text-neutral-300 mb-1">
              Type
            </label>
            <div className="grid grid-cols-2 gap-2">
              {COLUMN_TYPES.map((type) => (
                <button
                  key={type.value}
                  onClick={() => {
                    setColumnType(type.value);
                  }}
                  className={`text-left p-2 rounded border transition-colors ${
                    columnType === type.value
                      ? "border-blue-500 bg-blue-500/10"
                      : "border-neutral-700 hover:border-neutral-600"
                  }`}
                >
                  <div className="text-sm font-medium text-neutral-200">
                    {type.label}
                  </div>
                  <div className="text-xs text-neutral-500">
                    {type.description}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Color picker */}
          <div>
            <label className="block text-sm font-medium text-neutral-300 mb-2">
              Color
            </label>
            <div className="flex flex-wrap gap-2">
              {COLORS.map((c) => (
                <button
                  key={c.value}
                  onClick={() => {
                    setColor(c.value);
                  }}
                  className={`w-8 h-8 rounded-full transition-all ${
                    color === c.value
                      ? "ring-2 ring-white ring-offset-2 ring-offset-neutral-800"
                      : "hover:scale-110"
                  }`}
                  style={{ backgroundColor: c.value }}
                  title={c.name}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-2 p-4 border-t border-neutral-700">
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
            disabled={!name.trim() || isSaving}
            className="px-4 py-2 text-sm bg-blue-600 hover:bg-blue-500 disabled:bg-neutral-700 disabled:text-neutral-500 text-white rounded transition-colors"
          >
            {isSaving ? "Adding..." : "Add Column"}
          </button>
        </div>
      </div>
    </div>
  );
}
