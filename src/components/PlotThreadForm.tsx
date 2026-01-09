import { useState, useEffect, useCallback } from "react";
import { usePlotThreadStore } from "../stores/plotThreadStore";
import { useProjectStore } from "../stores/projectStore";
import { useViewStore } from "../stores/viewStore";

const COLORS = [
  { value: "#22c55e", name: "Green" },
  { value: "#f59e0b", name: "Amber" },
  { value: "#ef4444", name: "Red" },
  { value: "#3b82f6", name: "Blue" },
  { value: "#a855f7", name: "Purple" },
  { value: "#ec4899", name: "Pink" },
  { value: "#14b8a6", name: "Teal" },
  { value: "#f97316", name: "Orange" },
];

interface PlotThreadFormProps {
  plotThreadId?: string | null;
  isNew?: boolean;
}

export function PlotThreadForm({
  plotThreadId,
  isNew = false,
}: PlotThreadFormProps) {
  const { project } = useProjectStore();
  const { plotThreads, createPlotThread, updatePlotThread, deletePlotThread } =
    usePlotThreadStore();
  const { showEditor, showPlotThread } = useViewStore();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState(COLORS[0].value);
  const [isSaving, setIsSaving] = useState(false);

  // Load plot thread data if editing
  useEffect(() => {
    if (plotThreadId && !isNew) {
      const thread = plotThreads.find((p) => p.id === plotThreadId);
      if (thread) {
        setName(thread.name);
        setDescription(thread.description);
        setColor(thread.color);
      }
    } else {
      // Reset form for new plot thread
      setName("");
      setDescription("");
      setColor(COLORS[plotThreads.length % COLORS.length].value);
    }
  }, [plotThreadId, isNew, plotThreads]);

  const handleSave = useCallback(async () => {
    if (!project || !name.trim()) return;

    setIsSaving(true);
    try {
      if (isNew) {
        const newPlotThread = await createPlotThread(project.path, {
          name: name.trim(),
          description: description.trim(),
          color,
        });
        // Switch to editing mode with the new plot thread (stay on page)
        showPlotThread(newPlotThread.id);
      } else if (plotThreadId) {
        await updatePlotThread(project.path, plotThreadId, {
          name: name.trim(),
          description: description.trim(),
          color,
        });
        // Stay on the plot thread page after saving
      }
    } catch (err) {
      console.error("Failed to save plot thread:", err);
    } finally {
      setIsSaving(false);
    }
  }, [
    project,
    name,
    description,
    color,
    isNew,
    plotThreadId,
    createPlotThread,
    updatePlotThread,
    showPlotThread,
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

  const handleDelete = async () => {
    if (!project || !plotThreadId) return;
    if (!confirm("Delete this plot thread? This cannot be undone.")) return;

    try {
      await deletePlotThread(project.path, plotThreadId);
      showEditor();
    } catch (err) {
      console.error("Failed to delete plot thread:", err);
    }
  };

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
            <div className="flex items-center gap-2">
              <div
                className="w-3 h-3 rounded-full"
                style={{ backgroundColor: color }}
              />
              <span className="text-sm text-neutral-500">
                {name.trim() || (isNew ? "New Plot Thread" : "Plot Thread")}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!isNew && (
              <button
                onClick={() => {
                  void handleDelete();
                }}
                className="p-1.5 text-neutral-500 hover:text-red-400 transition-colors"
                title="Delete plot thread"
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
              disabled={!name.trim() || isSaving}
              className="px-3 py-1 text-sm bg-blue-600 hover:bg-blue-500 disabled:bg-neutral-700 disabled:text-neutral-500 rounded transition-colors"
            >
              {isSaving ? "Saving..." : "Save"}
            </button>
          </div>
        </div>

        {/* Color picker */}
        <div className="flex flex-wrap gap-1.5 mb-4">
          {COLORS.map((c) => (
            <button
              key={c.value}
              onClick={() => {
                setColor(c.value);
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
        <input
          type="text"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
          }}
          placeholder="Plot thread name"
          className="w-full bg-transparent text-lg text-neutral-100 placeholder-neutral-600 focus:outline-none mb-4"
          autoFocus
        />

        {/* Description */}
        <textarea
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
          }}
          placeholder="What is this plot thread about? Key events, tensions, resolution..."
          className="w-full h-[calc(100vh-220px)] bg-transparent text-neutral-100 placeholder-neutral-600 focus:outline-none resize-none text-sm leading-relaxed"
        />
      </div>
    </div>
  );
}
