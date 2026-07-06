import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { useProjectStore } from "../stores/projectStore";
import { toHTML } from "../lib/markdown";
import { buildHtmlDocument } from "../lib/exportHtml";
import { toastError, toastSuccess } from "../stores/toastStore";
import { errorMessage } from "../lib/errors";

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type ExportFormat = "markdown" | "html";

export function ExportModal({ isOpen, onClose }: ExportModalProps) {
  const { project, chapters } = useProjectStore();
  const [format, setFormat] = useState<ExportFormat>("markdown");
  const [includeTitlePage, setIncludeTitlePage] = useState(true);
  const [includeSceneHeadings, setIncludeSceneHeadings] = useState(false);
  const [sceneSeparator, setSceneSeparator] = useState("* * *");
  const [isExporting, setIsExporting] = useState(false);

  if (!isOpen || !project) return null;

  const totalWords = chapters.reduce((sum, c) => sum + c.word_count, 0);

  const handleExport = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const compiled = await invoke<string>("compile_manuscript", {
        projectPath: project.path,
        includeTitlePage,
        includeSceneHeadings,
        sceneSeparator,
      });

      const slug = project.config.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      const extension = format === "markdown" ? "md" : "html";
      const filePath = await save({
        defaultPath: `${slug || "manuscript"}.${extension}`,
        filters: [
          {
            name: format === "markdown" ? "Markdown" : "HTML",
            extensions: [extension],
          },
        ],
      });
      if (!filePath) {
        setIsExporting(false);
        return; // user cancelled
      }

      const output =
        format === "markdown"
          ? compiled
          : buildHtmlDocument(project.config.name, toHTML(compiled));
      await writeTextFile(filePath, output);

      toastSuccess(`Manuscript exported to ${filePath}`);
      onClose();
    } catch (err) {
      console.error("Failed to export manuscript:", err);
      toastError(`Failed to export manuscript: ${errorMessage(err)}`);
    } finally {
      setIsExporting(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      onClose();
    } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      void handleExport();
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
      onClick={onClose}
      onKeyDown={handleKeyDown}
    >
      <div
        tabIndex={-1}
        className="bg-neutral-800 rounded-lg shadow-xl border border-neutral-700 w-[420px] flex flex-col focus:outline-none"
        onClick={(e) => {
          e.stopPropagation();
        }}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-neutral-700 flex items-center justify-between">
          <h2 className="text-base font-medium text-neutral-100">
            Export Manuscript
          </h2>
          <button
            onClick={onClose}
            className="text-neutral-400 hover:text-neutral-200 transition-colors"
            aria-label="Close"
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
          {/* Document info */}
          <div className="p-3 bg-neutral-900 rounded-lg border border-neutral-700">
            <p className="text-sm text-neutral-200 truncate">
              {project.config.name}
            </p>
            <p className="text-xs text-neutral-500">
              {chapters.length} chapter{chapters.length === 1 ? "" : "s"} ·{" "}
              {totalWords.toLocaleString()} words
            </p>
          </div>

          {/* Format */}
          <div>
            <label className="block text-sm font-medium text-neutral-200 mb-2">
              Format
            </label>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setFormat("markdown");
                }}
                className={`flex-1 px-3 py-2 text-sm rounded-lg border transition-colors ${
                  format === "markdown"
                    ? "border-blue-500 bg-blue-500/10 text-blue-400"
                    : "border-neutral-600 hover:border-neutral-500 text-neutral-300"
                }`}
              >
                Markdown
              </button>
              <button
                onClick={() => {
                  setFormat("html");
                }}
                className={`flex-1 px-3 py-2 text-sm rounded-lg border transition-colors ${
                  format === "html"
                    ? "border-blue-500 bg-blue-500/10 text-blue-400"
                    : "border-neutral-600 hover:border-neutral-500 text-neutral-300"
                }`}
              >
                HTML
              </button>
            </div>
          </div>

          {/* Options */}
          <div className="space-y-2">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={includeTitlePage}
                onChange={(e) => {
                  setIncludeTitlePage(e.target.checked);
                }}
                className="rounded bg-neutral-700 border-neutral-600 text-blue-500 focus:ring-blue-500"
              />
              <span className="text-sm text-neutral-300">
                Include title page
              </span>
            </label>
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={includeSceneHeadings}
                onChange={(e) => {
                  setIncludeSceneHeadings(e.target.checked);
                }}
                className="rounded bg-neutral-700 border-neutral-600 text-blue-500 focus:ring-blue-500"
              />
              <span className="text-sm text-neutral-300">
                Include scene headings
              </span>
            </label>
          </div>

          {/* Scene separator */}
          {!includeSceneHeadings && (
            <div>
              <label className="block text-sm font-medium text-neutral-200 mb-2">
                Scene separator
              </label>
              <input
                type="text"
                value={sceneSeparator}
                onChange={(e) => {
                  setSceneSeparator(e.target.value);
                }}
                placeholder="* * *"
                className="w-full bg-neutral-900 border border-neutral-600 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-blue-500"
              />
              <p className="text-xs text-neutral-500 mt-1">
                Placed between scenes inside a chapter. Leave empty for a blank
                line.
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-neutral-700 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm text-neutral-300 hover:text-neutral-100 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              void handleExport();
            }}
            disabled={isExporting || chapters.length === 0}
            className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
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
                d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3"
              />
            </svg>
            {isExporting ? "Exporting…" : "Export"}
          </button>
        </div>
      </div>
    </div>
  );
}
