import { useEffect, useCallback, useState, useMemo } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import { invoke } from "@tauri-apps/api/core";
import { readFile } from "@tauri-apps/plugin-fs";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import {
  Wikilink,
  createWikilinkSuggestion,
} from "./Editor/extensions/Wikilink";
import { Emoji, createEmojiSuggestion } from "./Editor/extensions/Emoji";
import { SearchHighlight } from "./Editor/extensions/SearchHighlight";
import { useFindInEditor } from "../hooks/useFindInEditor";
import { useWikilinksStore, LinkTarget } from "../stores/wikilinksStore";
import { useViewStore } from "../stores/viewStore";
import { useEditorStore } from "../stores/editorStore";

interface NoteEditorProps {
  content: string;
  onChange: (html: string) => void;
  projectPath: string;
  placeholder?: string;
  autoFocus?: boolean;
}

// Get MIME type from extension
function getMimeType(ext: string): string {
  const types: Record<string, string> = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    webp: "image/webp",
    svg: "image/svg+xml",
  };
  return types[ext.toLowerCase()] ?? "image/png";
}

// Convert relative image paths to data URLs for display
async function convertToDisplayContent(
  content: string,
  projectPath: string,
): Promise<string> {
  if (!content.includes('src="images/')) return content;

  // Find all image paths
  const imgRegex = /src="(images\/[^"]+)"/g;
  const matches = [...content.matchAll(imgRegex)];

  let result = content;
  for (const match of matches) {
    const relativePath = match[1];
    const fullPath = `${projectPath}/${relativePath}`;
    const ext = relativePath.split(".").pop() ?? "png";

    try {
      const fileData = await readFile(fullPath);
      const base64 = btoa(String.fromCharCode(...fileData));
      const dataUrl = `data:${getMimeType(ext)};base64,${base64}`;
      result = result.replace(
        `src="${relativePath}"`,
        `src="${dataUrl}" data-path="${relativePath}"`,
      );
    } catch (err) {
      console.error("Failed to load image:", relativePath, err);
    }
  }

  return result;
}

// Convert data URLs back to relative paths for storage
function convertToStorageContent(content: string): string {
  if (!content) return content;
  // Replace data URLs with their original paths
  return content.replace(/src="data:[^"]+" data-path="([^"]+)"/g, 'src="$1"');
}

export function NoteEditor({
  content,
  onChange,
  projectPath,
  placeholder = "Start typing...",
  autoFocus = false,
}: NoteEditorProps) {
  const [displayContent, setDisplayContent] = useState<string>("");
  const [isLoading, setIsLoading] = useState(true);

  // Wikilinks support
  const { linkTargets, loadLinkTargets, resolveWikilink } = useWikilinksStore();
  const { showCharacter, showNote, showEditor } = useViewStore();
  const { loadChapter } = useEditorStore();

  // Load link targets when project changes
  useEffect(() => {
    if (projectPath) {
      void loadLinkTargets(projectPath);
    }
  }, [projectPath, loadLinkTargets]);

  // Handle navigation to wikilink targets
  const handleNavigate = useCallback(
    (target: LinkTarget) => {
      switch (target.targetType) {
        case "character":
          showCharacter(target.targetId);
          break;
        case "chapter":
          void loadChapter(projectPath, target.targetId);
          showEditor();
          break;
        case "scene":
          if (target.targetSceneId) {
            void loadChapter(
              projectPath,
              target.targetId,
              target.targetSceneId,
            );
            showEditor();
          }
          break;
        case "note":
          showNote(target.targetId);
          break;
      }
    },
    [projectPath, showCharacter, showNote, showEditor, loadChapter],
  );

  // Handle wikilink resolution
  const handleResolve = useCallback(
    async (displayText: string) => {
      return resolveWikilink(projectPath, displayText);
    },
    [projectPath, resolveWikilink],
  );

  // Memoized suggestion configurations
  const suggestionConfig = useMemo(
    () => createWikilinkSuggestion(() => linkTargets),
    [linkTargets],
  );

  const emojiSuggestionConfig = useMemo(() => createEmojiSuggestion(), []);

  // Load content with images converted to data URLs
  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);

    void convertToDisplayContent(content, projectPath)
      .then((result) => {
        if (!cancelled) {
          setDisplayContent(result);
          setIsLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          console.error("Failed to convert content:", err);
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [content, projectPath]);

  // Save image to project folder and return the relative path
  const saveImage = useCallback(
    async (base64Data: string, extension: string): Promise<string | null> => {
      try {
        const relativePath = await invoke<string>("save_image", {
          projectPath,
          imageData: base64Data,
          extension,
        });
        return relativePath;
      } catch (err: unknown) {
        console.error("Failed to save image:", err);
        return null;
      }
    },
    [projectPath],
  );

  // Handle pasted or dropped image - returns data URL with path metadata
  const handleImageFile = useCallback(
    async (file: File): Promise<string | null> => {
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = async (e) => {
          const dataUrl = e.target?.result as string;
          if (!dataUrl) {
            resolve(null);
            return;
          }

          // Extract base64 data and extension
          const base64Match = /^data:image\/(\w+);base64,(.+)$/.exec(dataUrl);
          if (!base64Match) {
            resolve(null);
            return;
          }

          const [, ext, base64Data] = base64Match;
          const extension = ext === "jpeg" ? "jpg" : ext;
          const relativePath = await saveImage(base64Data, extension);

          if (relativePath) {
            // Return the data URL for immediate display
            // We'll store the path in a data attribute
            resolve(`${dataUrl}|${relativePath}`);
          } else {
            resolve(null);
          }
        };
        reader.onerror = () => {
          resolve(null);
        };
        reader.readAsDataURL(file);
      });
    },
    [saveImage],
  );

  const editor = useEditor({
    extensions: [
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
      Placeholder.configure({
        placeholder,
      }),
      Wikilink.configure({
        linkTargets,
        onNavigate: handleNavigate,
        onResolve: handleResolve,
        suggestion: suggestionConfig,
      }),
      Emoji.configure({
        suggestion: emojiSuggestionConfig,
      }),
      SearchHighlight,
    ],
    content: displayContent,
    autofocus: autoFocus ? "end" : false,
    onUpdate: ({ editor }) => {
      // Convert back to relative paths for storage
      const html = editor.getHTML();
      onChange(convertToStorageContent(html));
    },
    editorProps: {
      attributes: {
        class:
          "prose prose-invert prose-sm max-w-none focus:outline-none min-h-[200px]",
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
                    const [dataUrl, relativePath] = result.split("|");
                    // Insert with data-path attribute for storage conversion
                    editor
                      .chain()
                      .focus()
                      .insertContent({
                        type: "image",
                        attrs: {
                          src: dataUrl,
                          "data-path": relativePath,
                        },
                      })
                      .run();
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
        // Native Finder drops are handled by Tauri's onDragDropEvent
        // This handler is for browser-based drops (e.g., from web pages)
        if (moved) return false;

        const files = event.dataTransfer?.files;
        if (files && files.length > 0) {
          const file = files[0];
          if (file.type.startsWith("image/")) {
            event.preventDefault();
            void handleImageFile(file)
              .then((result) => {
                // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
                if (result && editor) {
                  const [dataUrl, relativePath] = result.split("|");
                  editor
                    .chain()
                    .focus()
                    .insertContent({
                      type: "image",
                      attrs: {
                        src: dataUrl,
                        "data-path": relativePath,
                      },
                    })
                    .run();
                }
              })
              .catch((err: unknown) => {
                console.error("Failed to handle image file:", err);
              });
            return true;
          }
        }
        return false;
      },
    },
  });

  useFindInEditor(editor);

  // Sync editor content when displayContent changes
  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    if (editor && !isLoading && displayContent !== editor.getHTML()) {
      editor.commands.setContent(displayContent);
    }
  }, [displayContent, editor, isLoading]);

  // Handle native file drops from Finder using Tauri's API
  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    if (!editor) return;

    let unlisten: (() => void) | undefined;

    const setupDragDrop = async () => {
      const webview = getCurrentWebview();
      unlisten = await webview.onDragDropEvent((event) => {
        void (async () => {
          if (event.payload.type === "drop") {
            const paths = event.payload.paths;
            // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
            if (!paths || paths.length === 0) return;

            const filePath = paths[0];
            const ext = filePath.split(".").pop()?.toLowerCase() ?? "";

            if (["png", "jpg", "jpeg", "gif", "webp", "svg"].includes(ext)) {
              try {
                const fileData = await readFile(filePath);
                const base64 = btoa(String.fromCharCode(...fileData));
                const relativePath = await saveImage(base64, ext);

                if (relativePath) {
                  const dataUrl = `data:${getMimeType(ext)};base64,${base64}`;
                  editor
                    .chain()
                    .focus()
                    .insertContent({
                      type: "image",
                      attrs: {
                        src: dataUrl,
                        "data-path": relativePath,
                      },
                    })
                    .run();
                }
              } catch (err) {
                console.error("Failed to handle dropped file:", err);
              }
            }
          }
        })();
      });
    };

    void setupDragDrop();

    return () => {
      if (unlisten) unlisten();
    };
  }, [editor, saveImage]);

  // Insert image from file picker
  const handleInsertImage = useCallback(async () => {
    const { open: openDialog } = await import("@tauri-apps/plugin-dialog");

    const selected = await openDialog({
      multiple: false,
      title: "Select Image",
      filters: [
        {
          name: "Images",
          extensions: ["png", "jpg", "jpeg", "gif", "webp", "svg"],
        },
      ],
    });

    if (selected && typeof selected === "string") {
      try {
        // Read the file
        const fileData = await readFile(selected);

        // Determine extension
        const ext = selected.split(".").pop()?.toLowerCase() ?? "png";

        // Convert to base64
        const base64 = btoa(String.fromCharCode(...fileData));

        // Save to project folder
        const relativePath = await saveImage(base64, ext);

        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
        if (relativePath && editor) {
          // Create data URL for display
          const dataUrl = `data:${getMimeType(ext)};base64,${base64}`;
          editor
            .chain()
            .focus()
            .insertContent({
              type: "image",
              attrs: {
                src: dataUrl,
                "data-path": relativePath,
              },
            })
            .run();
        }
      } catch (err) {
        console.error("Failed to insert image:", err);
      }
    }
  }, [editor, saveImage]);

  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
  if (!editor) {
    return null;
  }

  return (
    <div className="flex flex-col h-full">
      {/* Minimal toolbar */}
      <div className="flex items-center gap-1 pb-2 mb-2 border-b border-neutral-800">
        <button
          onClick={() => {
            void handleInsertImage();
          }}
          className="p-1.5 text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800 rounded transition-colors"
          title="Insert image"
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
              d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
            />
          </svg>
        </button>
        <span className="text-xs text-neutral-600 ml-2">
          Paste or drag images to insert
        </span>
      </div>

      {/* Editor content */}
      <div className="flex-1 overflow-y-auto">
        <EditorContent editor={editor} className="min-h-full" />
      </div>
    </div>
  );
}
