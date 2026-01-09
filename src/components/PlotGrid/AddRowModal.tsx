import { useState, useEffect, useRef } from "react";
import { useProjectStore } from "../../stores/projectStore";
import { usePlotGridStore } from "../../stores/plotGridStore";

interface AddRowModalProps {
  onClose: () => void;
}

type RowMode = "manual" | "chapter" | "scene";

export function AddRowModal({ onClose }: AddRowModalProps) {
  const { project, chapters } = useProjectStore();
  const { createManualRow, createChapterRow, createSceneRow } =
    usePlotGridStore();

  const [mode, setMode] = useState<RowMode>("chapter");
  const [label, setLabel] = useState("");
  const [selectedChapter, setSelectedChapter] = useState("");
  const [selectedScene, setSelectedScene] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);

  // Focus input on mount when in manual mode
  useEffect(() => {
    if (mode === "manual") {
      inputRef.current?.focus();
    }
  }, [mode]);

  // Reset selections when mode changes
  useEffect(() => {
    setSelectedChapter("");
    setSelectedScene("");
    setLabel("");
    setError(null);
  }, [mode]);

  // Reset scene selection when chapter changes
  useEffect(() => {
    setSelectedScene("");
  }, [selectedChapter]);

  // Get chapters that have scenes (are folders)
  const chaptersWithScenes = chapters.filter(
    (c) => c.has_scenes && c.scenes.length > 0,
  );

  // Get scenes for selected chapter
  const selectedChapterObj = chapters.find(
    (c) => c.filename === selectedChapter,
  );
  const chapterScenes = selectedChapterObj?.scenes ?? [];

  const handleSave = async () => {
    if (!project) return;

    if (mode === "manual" && !label.trim()) return;
    if (mode === "chapter" && !selectedChapter) return;
    if (mode === "scene" && (!selectedChapter || !selectedScene)) return;

    setIsSaving(true);
    setError(null);
    try {
      if (mode === "manual") {
        await createManualRow(project.path, label.trim());
      } else if (mode === "chapter") {
        await createChapterRow(project.path, selectedChapter);
      } else {
        await createSceneRow(project.path, selectedChapter, selectedScene);
      }
      onClose();
    } catch (err) {
      console.error("Failed to create row:", err);
      setError(String(err));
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

  const canSave =
    mode === "manual"
      ? label.trim().length > 0
      : mode === "chapter"
        ? !!selectedChapter
        : selectedChapter && selectedScene;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div
        className="bg-neutral-800 rounded-lg shadow-xl w-full max-w-sm mx-4"
        onKeyDown={handleKeyDown}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-neutral-700">
          <h2 className="text-lg font-medium text-neutral-100">Add Row</h2>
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
          {/* Mode selector */}
          <div className="flex gap-2">
            <button
              onClick={() => {
                setMode("chapter");
              }}
              className={`flex-1 px-3 py-2 text-sm rounded transition-colors ${
                mode === "chapter"
                  ? "bg-blue-600 text-white"
                  : "bg-neutral-700 text-neutral-300 hover:bg-neutral-600"
              }`}
            >
              Chapter
            </button>
            <button
              onClick={() => {
                setMode("scene");
              }}
              className={`flex-1 px-3 py-2 text-sm rounded transition-colors ${
                mode === "scene"
                  ? "bg-green-600 text-white"
                  : "bg-neutral-700 text-neutral-300 hover:bg-neutral-600"
              }`}
            >
              Scene
            </button>
            <button
              onClick={() => {
                setMode("manual");
              }}
              className={`flex-1 px-3 py-2 text-sm rounded transition-colors ${
                mode === "manual"
                  ? "bg-purple-600 text-white"
                  : "bg-neutral-700 text-neutral-300 hover:bg-neutral-600"
              }`}
            >
              Manual
            </button>
          </div>

          {error && (
            <div className="text-sm text-red-400 bg-red-900/30 rounded p-2">
              {error}
            </div>
          )}

          {mode === "manual" ? (
            <>
              <p className="text-sm text-neutral-400">
                Create a standalone row for story beats, act breaks, or other
                markers.
              </p>
              <div>
                <label className="block text-sm font-medium text-neutral-300 mb-1">
                  Label
                </label>
                <input
                  ref={inputRef}
                  type="text"
                  value={label}
                  onChange={(e) => {
                    setLabel(e.target.value);
                  }}
                  placeholder="e.g., Act 1, Midpoint, Climax..."
                  className="w-full bg-neutral-900 border border-neutral-700 rounded px-3 py-2 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-blue-500"
                />
              </div>
            </>
          ) : mode === "chapter" ? (
            <>
              <p className="text-sm text-neutral-400">
                Add a row for a chapter to track plot elements.
              </p>
              {chapters.length === 0 ? (
                <div className="text-sm text-neutral-500 text-center py-4">
                  No chapters found. Create chapters in your manuscript first.
                </div>
              ) : (
                <div>
                  <label className="block text-sm font-medium text-neutral-300 mb-1">
                    Chapter
                  </label>
                  <select
                    value={selectedChapter}
                    onChange={(e) => {
                      setSelectedChapter(e.target.value);
                    }}
                    className="w-full bg-neutral-900 border border-neutral-700 rounded px-3 py-2 text-neutral-100 focus:outline-none focus:border-blue-500"
                  >
                    <option value="">Select a chapter...</option>
                    {chapters.map((chapter) => (
                      <option key={chapter.filename} value={chapter.filename}>
                        {chapter.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </>
          ) : (
            <>
              <p className="text-sm text-neutral-400">
                Add a row for a specific scene within a chapter.
              </p>

              {chaptersWithScenes.length === 0 ? (
                <div className="text-sm text-neutral-500 text-center py-4">
                  No chapters with scenes found. Chapters need to be split into
                  scenes first.
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-sm font-medium text-neutral-300 mb-1">
                      Chapter
                    </label>
                    <select
                      value={selectedChapter}
                      onChange={(e) => {
                        setSelectedChapter(e.target.value);
                      }}
                      className="w-full bg-neutral-900 border border-neutral-700 rounded px-3 py-2 text-neutral-100 focus:outline-none focus:border-blue-500"
                    >
                      <option value="">Select a chapter...</option>
                      {chaptersWithScenes.map((chapter) => (
                        <option key={chapter.filename} value={chapter.filename}>
                          {chapter.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedChapter && (
                    <div>
                      <label className="block text-sm font-medium text-neutral-300 mb-1">
                        Scene
                      </label>
                      {chapterScenes.length === 0 ? (
                        <div className="text-sm text-neutral-500 py-2">
                          Loading scenes...
                        </div>
                      ) : (
                        <select
                          value={selectedScene}
                          onChange={(e) => {
                            setSelectedScene(e.target.value);
                          }}
                          className="w-full bg-neutral-900 border border-neutral-700 rounded px-3 py-2 text-neutral-100 focus:outline-none focus:border-blue-500"
                        >
                          <option value="">Select a scene...</option>
                          {chapterScenes.map((scene) => (
                            <option key={scene.filename} value={scene.filename}>
                              {scene.title}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  )}
                </>
              )}
            </>
          )}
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
            disabled={!canSave || isSaving}
            className="px-4 py-2 text-sm bg-blue-600 hover:bg-blue-500 disabled:bg-neutral-700 disabled:text-neutral-500 text-white rounded transition-colors"
          >
            {isSaving ? "Adding..." : "Add Row"}
          </button>
        </div>
      </div>
    </div>
  );
}
