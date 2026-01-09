import { useState, useEffect, useRef } from "react";
import type { ProjectConfig } from "../../types";

interface ProjectSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: ProjectConfig;
  onSave: (updates: Partial<ProjectConfig>) => Promise<void>;
}

export function ProjectSettingsModal({
  isOpen,
  onClose,
  config,
  onSave,
}: ProjectSettingsModalProps) {
  const [name, setName] = useState("");
  const [author, setAuthor] = useState("");
  const [dailyGoal, setDailyGoal] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setName(config.name);
      setAuthor(config.author);
      setDailyGoal(String(config.daily_goal));
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [isOpen, config]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setIsSaving(true);
    try {
      await onSave({
        name: name.trim(),
        author: author.trim(),
        daily_goal: parseInt(dailyGoal, 10) || 0,
      });
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
      onClick={onClose}
      onKeyDown={handleKeyDown}
    >
      <div
        className="bg-neutral-800 rounded-lg shadow-xl border border-neutral-700 w-96"
        onClick={(e) => {
          e.stopPropagation();
        }}
      >
        <form
          onSubmit={(e) => {
            void handleSubmit(e);
          }}
        >
          <div className="p-4 space-y-4">
            <h3 className="text-sm font-medium text-neutral-200">
              Project Settings
            </h3>

            <div>
              <label className="block text-xs text-neutral-400 mb-1">
                Project Name
              </label>
              <input
                ref={inputRef}
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                }}
                placeholder="My Novel"
                className="w-full px-3 py-2 bg-neutral-900 border border-neutral-600 rounded text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs text-neutral-400 mb-1">
                Author
              </label>
              <input
                type="text"
                value={author}
                onChange={(e) => {
                  setAuthor(e.target.value);
                }}
                placeholder="Your name"
                className="w-full px-3 py-2 bg-neutral-900 border border-neutral-600 rounded text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs text-neutral-400 mb-1">
                Daily Word Goal
              </label>
              <input
                type="number"
                value={dailyGoal}
                onChange={(e) => {
                  setDailyGoal(e.target.value);
                }}
                placeholder="1000"
                min="0"
                className="w-full px-3 py-2 bg-neutral-900 border border-neutral-600 rounded text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-blue-500"
              />
              <p className="text-xs text-neutral-500 mt-1">
                Set to 0 to disable goal tracking
              </p>
            </div>
          </div>

          <div className="flex justify-end gap-2 px-4 py-3 border-t border-neutral-700">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-sm text-neutral-400 hover:text-neutral-200 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name.trim() || isSaving}
              className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {isSaving ? "Saving..." : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
