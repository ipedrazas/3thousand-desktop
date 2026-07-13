import { useEffect, type RefObject } from "react";
import type { Editor } from "@tiptap/react";
import { useEditorStore } from "../../stores/editorStore";

/**
 * Debounced autosave while the document is dirty, plus the Cmd/Ctrl+S
 * manual-save shortcut. Shared by all editor modes.
 */
export function useAutosaveAndSaveShortcut() {
  const { content, isDirty, saveChapter } = useEditorStore();

  // Auto-save with debounce
  useEffect(() => {
    if (!isDirty) return;

    const timer = setTimeout(() => {
      void saveChapter();
    }, 2000);

    return () => {
      clearTimeout(timer);
    };
  }, [content, isDirty, saveChapter]);

  // Keyboard shortcut for manual save
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        void saveChapter();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [saveChapter]);
}

/** Typewriter mode: keep the cursor vertically centered while typing */
export function useTypewriterScroll(
  editor: Editor | null,
  containerRef: RefObject<HTMLDivElement | null>,
) {
  const { typewriterMode } = useEditorStore();

  useEffect(() => {
    if (!typewriterMode || !editor || !containerRef.current) return;

    // Recentering on mouse-driven selection changes shifts the text mid
    // double/triple-click, making the second click land on the wrong word.
    // Only recenter for keyboard-driven changes (typing, arrow keys).
    let pointerSelection = false;
    const editorDom = editor.view.dom;
    const handleMouseDown = () => {
      pointerSelection = true;
    };
    const handleKeyDown = () => {
      pointerSelection = false;
    };

    const handleSelectionUpdate = () => {
      if (pointerSelection) return;
      const { from } = editor.state.selection;
      const coords = editor.view.coordsAtPos(from);
      const container = containerRef.current;
      if (!container) return;

      const containerRect = container.getBoundingClientRect();
      const centerY = containerRect.height / 2;
      const cursorY = coords.top - containerRect.top;
      container.scrollTo({
        top: container.scrollTop + cursorY - centerY,
        behavior: "smooth",
      });
    };

    editorDom.addEventListener("mousedown", handleMouseDown);
    editorDom.addEventListener("keydown", handleKeyDown);
    editor.on("selectionUpdate", handleSelectionUpdate);
    return () => {
      editorDom.removeEventListener("mousedown", handleMouseDown);
      editorDom.removeEventListener("keydown", handleKeyDown);
      editor.off("selectionUpdate", handleSelectionUpdate);
    };
  }, [typewriterMode, editor, containerRef]);
}

/** "Unsaved changes… / Saved" indicator shared by all editor modes */
export function SaveIndicator() {
  const { isDirty } = useEditorStore();
  return (
    <div className="fixed bottom-4 right-72 text-xs text-neutral-500">
      {isDirty ? "Unsaved changes..." : "Saved"}
    </div>
  );
}
