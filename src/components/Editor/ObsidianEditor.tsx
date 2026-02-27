import { useEffect, useRef, useMemo } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import { useEditorStore } from "../../stores/editorStore";
import { SyntaxReveal } from "./extensions/SyntaxReveal";
import { Emoji, createEmojiSuggestion } from "./extensions/Emoji";
import { SearchHighlight } from "./extensions/SearchHighlight";
import { useFindInEditor } from "../../hooks/useFindInEditor";

export function ObsidianEditor() {
  const {
    content,
    setContent,
    saveChapter,
    isDirty,
    typewriterMode,
    focusMode,
  } = useEditorStore();
  const editorRef = useRef<HTMLDivElement>(null);

  // Memoized emoji suggestion configuration
  const emojiSuggestionConfig = useMemo(() => createEmojiSuggestion(), []);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [1, 2, 3],
        },
      }),
      Image,
      SyntaxReveal,
      Emoji.configure({
        suggestion: emojiSuggestionConfig,
      }),
      SearchHighlight,
    ],
    content,
    autofocus: "end",
    onUpdate: ({ editor }) => {
      setContent(editor.getHTML());
    },
    editorProps: {
      attributes: {
        class:
          "prose prose-invert prose-lg max-w-none focus:outline-none min-h-full obsidian-editor",
      },
    },
  });

  useFindInEditor(editor);

  // Sync content when it changes externally (e.g., loading a new chapter)
  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    if (editor && content !== editor.getHTML()) {
      editor.commands.setContent(content);
      // Focus at end after content loads
      editor.commands.focus("end");
    }
  }, [content, editor]);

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

  // Typewriter mode: scroll to keep cursor centered
  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    if (!typewriterMode || !editor || !editorRef.current) return;

    const handleSelectionUpdate = () => {
      const { selection } = editor.state;
      const { from } = selection;

      // Get the DOM node at cursor position
      const coords = editor.view.coordsAtPos(from);
      const editorRect = editorRef.current?.getBoundingClientRect();

      if (editorRect) {
        const centerY = editorRect.height / 2;
        const cursorY = coords.top - editorRect.top;
        const scrollContainer = editorRef.current;

        if (scrollContainer) {
          const targetScroll = scrollContainer.scrollTop + cursorY - centerY;
          scrollContainer.scrollTo({
            top: targetScroll,
            behavior: "smooth",
          });
        }
      }
    };

    editor.on("selectionUpdate", handleSelectionUpdate);
    return () => {
      editor.off("selectionUpdate", handleSelectionUpdate);
    };
  }, [typewriterMode, editor]);

  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
  if (!editor) {
    return null;
  }

  return (
    <div
      ref={editorRef}
      className={`flex-1 overflow-y-auto bg-neutral-900 ${focusMode ? "focus-mode" : ""}`}
    >
      <div className="mx-auto py-16 px-8">
        <EditorContent editor={editor} className="min-h-[calc(100vh-8rem)]" />
      </div>

      {/* Save indicator */}
      <div className="fixed bottom-4 right-72 text-xs text-neutral-500">
        {isDirty ? "Unsaved changes..." : "Saved"}
      </div>
    </div>
  );
}
