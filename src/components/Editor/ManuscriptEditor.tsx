import { useEffect, useRef, useMemo, useState, useCallback } from "react";
import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import { readFile } from "@tauri-apps/plugin-fs";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { useEditorStore } from "../../stores/editorStore";
import {
  useWikilinksStore,
  type LinkTarget,
} from "../../stores/wikilinksStore";
import { useViewStore } from "../../stores/viewStore";
import { Emoji, createEmojiSuggestion } from "./extensions/Emoji";
import { SyntaxReveal } from "./extensions/SyntaxReveal";
import { SearchHighlight } from "./extensions/SearchHighlight";
import { Wikilink, createWikilinkSuggestion } from "./extensions/Wikilink";
import { SceneNotes } from "./extensions/SceneNotes";
import { SceneNotesPanel } from "./SceneNotesPanel";
import { useSceneNotes } from "./useSceneNotes";
import { useSceneNotesStore } from "../../stores/sceneNotesStore";
import { useFindInEditor } from "../../hooks/useFindInEditor";
import {
  getMimeType,
  bytesToBase64,
  convertToDisplayContent,
  convertToStorageContent,
} from "../../lib/editorImages";
import {
  useAutosaveAndSaveShortcut,
  useTypewriterScroll,
  SaveIndicator,
} from "./shared";

interface ManuscriptEditorProps {
  /** "rich" is plain WYSIWYG; "obsidian" adds inline syntax reveal */
  variant: "rich" | "obsidian";
}

const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "gif", "webp", "svg"];

export function ManuscriptEditor({ variant }: ManuscriptEditorProps) {
  const {
    content,
    setContent,
    focusMode,
    projectPath,
    currentChapterFilename,
    currentSceneFilename,
  } = useEditorStore();
  const editorRef = useRef<HTMLDivElement>(null);
  const [displayContent, setDisplayContent] = useState<string>(content);

  // Wikilinks: targets, navigation, resolution. Handlers read through
  // getState() so the closures the editor captures at creation never go
  // stale when the project or targets change.
  const { loadLinkTargets } = useWikilinksStore();
  const { showCharacter, showNote, showEditor } = useViewStore();

  useEffect(() => {
    if (projectPath) {
      void loadLinkTargets(projectPath);
    }
  }, [projectPath, loadLinkTargets]);

  const handleNavigate = useCallback(
    (target: LinkTarget) => {
      const path = useEditorStore.getState().projectPath;
      if (!path) return;
      switch (target.targetType) {
        case "character":
          showCharacter(target.targetId);
          break;
        case "chapter":
          void useEditorStore.getState().loadChapter(path, target.targetId);
          showEditor();
          break;
        case "scene":
          if (target.targetSceneId) {
            void useEditorStore
              .getState()
              .loadChapter(path, target.targetId, target.targetSceneId);
            showEditor();
          }
          break;
        case "note":
          showNote(target.targetId);
          break;
      }
    },
    [showCharacter, showNote, showEditor],
  );

  const handleResolve = useCallback(async (displayText: string) => {
    const path = useEditorStore.getState().projectPath;
    if (!path) return null;
    return useWikilinksStore.getState().resolveWikilink(path, displayText);
  }, []);

  const wikilinkSuggestionConfig = useMemo(
    () =>
      createWikilinkSuggestion(() => useWikilinksStore.getState().linkTargets),
    [],
  );
  const emojiSuggestionConfig = useMemo(() => createEmojiSuggestion(), []);

  // Save a pasted/dropped image into the project and return its path
  const saveImage = useCallback(
    async (base64Data: string, extension: string): Promise<string | null> => {
      if (!projectPath) return null;
      try {
        return await invoke<string>("save_image", {
          projectPath,
          imageData: base64Data,
          extension,
        });
      } catch (err: unknown) {
        console.error("Failed to save image:", err);
        return null;
      }
    },
    [projectPath],
  );

  const insertImage = useCallback(
    (targetEditor: Editor, dataUrl: string, relativePath: string) => {
      targetEditor
        .chain()
        .focus()
        .insertContent({
          type: "image",
          attrs: { src: dataUrl, "data-path": relativePath },
        })
        .run();
    },
    [],
  );

  const handleImageFile = useCallback(
    async (file: File): Promise<{ dataUrl: string; path: string } | null> => {
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = async (e) => {
          const dataUrl = e.target?.result as string;
          const base64Match = /^data:image\/(\w+);base64,(.+)$/.exec(dataUrl);
          if (!base64Match) {
            resolve(null);
            return;
          }
          const [, ext, base64Data] = base64Match;
          const path = await saveImage(
            base64Data,
            ext === "jpeg" ? "jpg" : ext,
          );
          resolve(path ? { dataUrl, path } : null);
        };
        reader.onerror = () => {
          resolve(null);
        };
        reader.readAsDataURL(file);
      });
    },
    [saveImage],
  );

  const extensions = useMemo(() => {
    const base = [
      StarterKit.configure({
        heading: {
          levels: [1, 2, 3],
        },
      }),
      Image.configure({
        allowBase64: true,
        HTMLAttributes: {
          class: "max-w-full h-auto rounded",
        },
      }),
      Wikilink.configure({
        linkTargets: [],
        onNavigate: handleNavigate,
        onResolve: handleResolve,
        suggestion: wikilinkSuggestionConfig,
      }),
      Emoji.configure({
        suggestion: emojiSuggestionConfig,
      }),
      SearchHighlight,
      SceneNotes.configure({
        onActivate: (id) => {
          const store = useSceneNotesStore.getState();
          store.setActive(id);
          if (id) store.setPanelOpen(true);
        },
      }),
    ];
    return variant === "obsidian" ? [...base, SyntaxReveal] : base;
  }, [
    variant,
    handleNavigate,
    handleResolve,
    wikilinkSuggestionConfig,
    emojiSuggestionConfig,
  ]);

  const editor = useEditor(
    {
      extensions,
      content: displayContent,
      autofocus: "end",
      onUpdate: ({ editor }) => {
        setContent(convertToStorageContent(editor.getHTML()));
      },
      editorProps: {
        attributes: {
          class: `prose prose-invert prose-lg max-w-none focus:outline-none min-h-full${
            variant === "obsidian" ? " obsidian-editor" : ""
          }`,
        },
        handlePaste: (_view, event) => {
          const items = event.clipboardData?.items;
          if (!items) return false;
          for (const item of items) {
            if (item.type.startsWith("image/")) {
              event.preventDefault();
              const file = item.getAsFile();
              if (file) {
                void handleImageFile(file)
                  .then((result) => {
                    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
                    if (result && editor) {
                      insertImage(editor, result.dataUrl, result.path);
                    }
                  })
                  .catch((err: unknown) => {
                    console.error("Failed to handle image file:", err);
                  });
              }
              return true;
            }
          }
          return false;
        },
        handleDrop: (_view, event, _slice, moved) => {
          if (moved) return false;
          const files = event.dataTransfer?.files;
          if (files && files.length > 0 && files[0].type.startsWith("image/")) {
            event.preventDefault();
            void handleImageFile(files[0])
              .then((result) => {
                // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
                if (result && editor) {
                  insertImage(editor, result.dataUrl, result.path);
                }
              })
              .catch((err: unknown) => {
                console.error("Failed to handle image file:", err);
              });
            return true;
          }
          return false;
        },
      },
    },
    [variant],
  );

  useFindInEditor(editor);
  useAutosaveAndSaveShortcut();
  useTypewriterScroll(editor, editorRef);

  // Convert store content (relative image paths) to display form
  useEffect(() => {
    if (!projectPath) {
      setDisplayContent(content);
      return;
    }
    let cancelled = false;
    void convertToDisplayContent(content, projectPath)
      .then((result) => {
        if (!cancelled) setDisplayContent(result);
      })
      .catch((err: unknown) => {
        console.error("Failed to convert content:", err);
        if (!cancelled) setDisplayContent(content);
      });
    return () => {
      cancelled = true;
    };
  }, [content, projectPath]);

  // Sync the editor when content changes externally (chapter load); only
  // move the cursor when the document itself changed
  const currentDoc = `${currentChapterFilename ?? ""}:${currentSceneFilename ?? ""}`;
  const lastDoc = useRef(currentDoc);
  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    if (!editor) return;
    if (displayContent !== editor.getHTML()) {
      // emitUpdate:false is essential: this effect only pushes *external*
      // content (chapter/scene loads) into the editor. Emitting an update
      // would write back to the store, whose content flows back into
      // displayContent and re-runs this effect — an infinite setContent
      // loop that freezes the app (triggered e.g. by the [[ wikilink
      // suggestion, whose activation makes the round-trip non-idempotent).
      editor.commands.setContent(displayContent, { emitUpdate: false });
      if (lastDoc.current !== currentDoc) {
        editor.commands.focus("end");
      }
    }
    lastDoc.current = currentDoc;
  }, [displayContent, editor, currentDoc]);

  // Native Finder drops via Tauri's drag-drop event
  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    if (!editor) return;
    let unlisten: (() => void) | undefined;

    const setupDragDrop = async () => {
      const webview = getCurrentWebview();
      unlisten = await webview.onDragDropEvent((event) => {
        void (async () => {
          if (event.payload.type !== "drop") return;
          const filePath = event.payload.paths[0];

          if (!filePath) return;
          const ext = filePath.split(".").pop()?.toLowerCase() ?? "";
          if (!IMAGE_EXTENSIONS.includes(ext)) return;
          try {
            const fileData = await readFile(filePath);
            const base64 = bytesToBase64(fileData);
            const relativePath = await saveImage(base64, ext);
            if (relativePath) {
              insertImage(
                editor,
                `data:${getMimeType(ext)};base64,${base64}`,
                relativePath,
              );
            }
          } catch (err) {
            console.error("Failed to handle dropped file:", err);
          }
        })();
      });
    };

    void setupDragDrop();
    return () => {
      if (unlisten) unlisten();
    };
  }, [editor, saveImage, insertImage]);

  // Margin notes: anchor resolution, highlight upkeep and the actions the
  // panel drives. Declared after the content-sync effect above so anchors
  // are always resolved against a document that has caught up.
  const sceneNotes = useSceneNotes(editor);
  const isPanelOpen = useSceneNotesStore((state) => state.isPanelOpen);
  const setPanelOpen = useSceneNotesStore((state) => state.setPanelOpen);
  const noteCount = useSceneNotesStore(
    (state) => state.notes.filter((note) => !note.resolved).length,
  );
  const [addNoteAt, setAddNoteAt] = useState<{
    top: number;
    left: number;
  } | null>(null);

  // Offer "add note" beside a live selection, the way Docs does
  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    if (!editor) return;

    const update = () => {
      const { from, to, empty } = editor.state.selection;
      if (empty) {
        setAddNoteAt(null);
        return;
      }
      const start = editor.view.coordsAtPos(from);
      const end = editor.view.coordsAtPos(to);
      setAddNoteAt({ top: Math.min(start.top, end.top) - 34, left: end.left });
    };
    const hide = () => {
      setAddNoteAt(null);
    };

    editor.on("selectionUpdate", update);
    editor.on("blur", hide);
    return () => {
      editor.off("selectionUpdate", update);
      editor.off("blur", hide);
    };
  }, [editor]);

  const handleAddNote = useCallback(() => {
    setAddNoteAt(null);
    void sceneNotes.addNoteFromSelection();
  }, [sceneNotes]);

  // Cmd/Ctrl+Alt+M, matching Docs' add-comment shortcut. Reads e.code
  // because Alt rewrites e.key on macOS.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.altKey && e.code === "KeyM") {
        e.preventDefault();
        handleAddNote();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [handleAddNote]);

  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
  if (!editor) {
    return null;
  }

  return (
    <div className="flex-1 flex overflow-hidden">
      <div
        ref={editorRef}
        className={`flex-1 overflow-y-auto bg-neutral-900 ${focusMode ? "focus-mode" : ""}`}
      >
        <div
          className={`py-16 px-8${variant === "obsidian" ? " mx-auto" : ""}`}
        >
          <EditorContent editor={editor} className="min-h-[calc(100vh-8rem)]" />
        </div>

        <SaveIndicator />
      </div>

      {!focusMode && isPanelOpen && <SceneNotesPanel controller={sceneNotes} />}

      {!focusMode && !isPanelOpen && (
        <button
          onClick={() => {
            setPanelOpen(true);
          }}
          className="shrink-0 w-8 border-l border-neutral-700 bg-neutral-900 text-neutral-400 hover:text-neutral-200 text-xs"
          title="Show notes"
        >
          <span className="[writing-mode:vertical-rl] py-2">
            Notes{noteCount > 0 ? ` (${String(noteCount)})` : ""}
          </span>
        </button>
      )}

      {addNoteAt && !focusMode && (
        <button
          // Keep the selection alive: blurring the editor would clear it
          onMouseDown={(e) => {
            e.preventDefault();
          }}
          onClick={handleAddNote}
          style={{ top: addNoteAt.top, left: addNoteAt.left }}
          className="fixed z-50 px-2 py-1 rounded bg-neutral-800 border border-neutral-600 text-xs text-neutral-200 shadow-lg hover:bg-neutral-700"
          title="Add a note to the selection (⌘⌥M)"
        >
          ✎ Note
        </button>
      )}
    </div>
  );
}
