import { useState, useEffect, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useEditorStore } from "../stores/editorStore";
import { useProjectStore } from "../stores/projectStore";
import { toHTML } from "../lib/markdown";
import { printHtml } from "../lib/print";
import { toastError } from "../stores/toastStore";
import { errorMessage } from "../lib/errors";

interface PrintModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type PrintScope = "current" | "manuscript";

export function PrintModal({ isOpen, onClose }: PrintModalProps) {
  const { content, currentChapterFilename, currentSceneFilename } =
    useEditorStore();
  const { chapters, project } = useProjectStore();
  const [scope, setScope] = useState<PrintScope>("current");
  const [includeTitle, setIncludeTitle] = useState(true);
  const [fontSize, setFontSize] = useState(12);
  const [fontFamily, setFontFamily] = useState<"serif" | "sans">("serif");

  // Get the current title
  const getCurrentTitle = useCallback(() => {
    if (!currentChapterFilename) return "Untitled";

    const chapter = chapters.find((c) => c.filename === currentChapterFilename);
    if (!chapter) return "Untitled";

    if (currentSceneFilename) {
      const scene = chapter.scenes.find(
        (s) => s.filename === currentSceneFilename,
      );
      return scene?.title ?? "Untitled Scene";
    }

    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    return chapter.title ?? "Untitled Chapter";
  }, [currentChapterFilename, currentSceneFilename, chapters]);

  const title = getCurrentTitle();

  const handlePrint = useCallback(async () => {
    // Resolve the HTML to print: the open editor content, or the whole
    // manuscript compiled to Markdown and converted
    let contentHtml = content;
    if (scope === "manuscript") {
      if (!project) return;
      try {
        const compiled = await invoke<string>("compile_manuscript", {
          projectPath: project.path,
          includeTitlePage: includeTitle,
          includeSceneHeadings: false,
          sceneSeparator: "* * *",
        });
        contentHtml = toHTML(compiled);
      } catch (err) {
        console.error("Failed to compile manuscript:", err);
        toastError(`Failed to compile manuscript: ${errorMessage(err)}`);
        return;
      }
    }

    // Close modal first
    onClose();

    // Whole-manuscript printing starts each chapter (h1) on a new page;
    // for the manuscript scope the compiled title page covers the heading
    await printHtml(contentHtml, {
      fontSize,
      fontFamily,
      pageBreakOnH1: scope === "manuscript",
      titleHeading: includeTitle && scope === "current" ? title : undefined,
    });
  }, [
    fontSize,
    fontFamily,
    includeTitle,
    title,
    content,
    onClose,
    scope,
    project,
  ]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      onClose();
    } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      void handlePrint();
    }
  };

  useEffect(() => {
    if (isOpen) {
      // Focus the modal for keyboard events
      const modal = document.getElementById("print-modal");
      modal?.focus();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // Check if there's content to print
  const hasContent =
    scope === "manuscript"
      ? chapters.length > 0
      : Boolean(content && content.trim().length > 0);

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
      onClick={onClose}
      onKeyDown={handleKeyDown}
    >
      <div
        id="print-modal"
        tabIndex={-1}
        className="bg-neutral-800 rounded-lg shadow-xl border border-neutral-700 w-[420px] flex flex-col focus:outline-none"
        onClick={(e) => {
          e.stopPropagation();
        }}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-neutral-700 flex items-center justify-between">
          <h2 className="text-base font-medium text-neutral-100">Print</h2>
          <button
            onClick={onClose}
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
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-4">
          {/* Scope */}
          <div>
            <label className="block text-sm font-medium text-neutral-200 mb-2">
              What to print
            </label>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setScope("current");
                }}
                className={`flex-1 px-3 py-2 text-sm rounded-lg border transition-colors ${
                  scope === "current"
                    ? "border-blue-500 bg-blue-500/10 text-blue-400"
                    : "border-neutral-600 hover:border-neutral-500 text-neutral-300"
                }`}
              >
                Current {currentSceneFilename ? "scene" : "chapter"}
              </button>
              <button
                onClick={() => {
                  setScope("manuscript");
                }}
                className={`flex-1 px-3 py-2 text-sm rounded-lg border transition-colors ${
                  scope === "manuscript"
                    ? "border-blue-500 bg-blue-500/10 text-blue-400"
                    : "border-neutral-600 hover:border-neutral-500 text-neutral-300"
                }`}
              >
                Entire manuscript
              </button>
            </div>
          </div>

          {!hasContent ? (
            <div className="text-center py-6">
              <svg
                className="w-12 h-12 mx-auto text-neutral-600 mb-3"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                />
              </svg>
              <p className="text-neutral-400 text-sm">No content to print</p>
              <p className="text-neutral-500 text-xs mt-1">
                Open a chapter or scene first
              </p>
            </div>
          ) : (
            <>
              {/* Document info */}
              <div className="p-3 bg-neutral-900 rounded-lg border border-neutral-700">
                <div className="flex items-center gap-3">
                  <svg
                    className="w-5 h-5 text-neutral-400"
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
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-neutral-200 truncate">
                      {scope === "manuscript"
                        ? (project?.config.name ?? "Manuscript")
                        : title}
                    </p>
                    <p className="text-xs text-neutral-500">
                      {scope === "manuscript"
                        ? `${String(chapters.length)} chapter${chapters.length === 1 ? "" : "s"}`
                        : currentSceneFilename
                          ? "Scene"
                          : "Chapter"}
                      {scope === "current" &&
                        project &&
                        ` from ${project.config.name}`}
                    </p>
                  </div>
                </div>
              </div>

              {/* Include title option */}
              <div>
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeTitle}
                    onChange={(e) => {
                      setIncludeTitle(e.target.checked);
                    }}
                    className="rounded bg-neutral-700 border-neutral-600 text-blue-500 focus:ring-blue-500"
                  />
                  <span className="text-sm text-neutral-300">
                    {scope === "manuscript"
                      ? "Include title page"
                      : "Include title in print"}
                  </span>
                </label>
              </div>

              {/* Font family */}
              <div>
                <label className="block text-sm font-medium text-neutral-200 mb-2">
                  Font
                </label>
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      setFontFamily("serif");
                    }}
                    className={`flex-1 px-3 py-2 text-sm rounded-lg border transition-colors ${
                      fontFamily === "serif"
                        ? "border-blue-500 bg-blue-500/10 text-blue-400"
                        : "border-neutral-600 hover:border-neutral-500 text-neutral-300"
                    }`}
                    style={{ fontFamily: "Georgia, serif" }}
                  >
                    Serif
                  </button>
                  <button
                    onClick={() => {
                      setFontFamily("sans");
                    }}
                    className={`flex-1 px-3 py-2 text-sm rounded-lg border transition-colors ${
                      fontFamily === "sans"
                        ? "border-blue-500 bg-blue-500/10 text-blue-400"
                        : "border-neutral-600 hover:border-neutral-500 text-neutral-300"
                    }`}
                    style={{ fontFamily: "system-ui, sans-serif" }}
                  >
                    Sans-serif
                  </button>
                </div>
              </div>

              {/* Font size */}
              <div>
                <label className="block text-sm font-medium text-neutral-200 mb-2">
                  Font Size: {fontSize}pt
                </label>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-neutral-400">10</span>
                  <input
                    type="range"
                    min="10"
                    max="16"
                    step="1"
                    value={fontSize}
                    onChange={(e) => {
                      setFontSize(parseInt(e.target.value, 10));
                    }}
                    className="flex-1 h-2 bg-neutral-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
                  />
                  <span className="text-xs text-neutral-400">16</span>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        {hasContent && (
          <div className="px-4 py-3 border-t border-neutral-700 flex justify-end gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 text-sm text-neutral-300 hover:text-neutral-100 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={() => {
                void handlePrint();
              }}
              className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-colors flex items-center gap-2"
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
                  d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"
                />
              </svg>
              Print
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
