import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import Suggestion, { SuggestionOptions } from "@tiptap/suggestion";
import { LinkTarget } from "../../../stores/wikilinksStore";

const wikilinkKey = new PluginKey("wikilink");
const wikilinkSuggestionKey = new PluginKey("wikilink-suggestion");

// Regex to match [[...]] patterns
const WIKILINK_REGEX = /\[\[([^\]]+)\]\]/g;

export interface WikilinkOptions {
  linkTargets: LinkTarget[];
  onNavigate: (target: LinkTarget) => void;
  onResolve: (displayText: string) => Promise<LinkTarget | null>;
  suggestion: Partial<SuggestionOptions>;
}

export const Wikilink = Extension.create<WikilinkOptions>({
  name: "wikilink",

  addOptions() {
    return {
      linkTargets: [],
      onNavigate: () => {},
      onResolve: async () => null,
      suggestion: {
        char: "[[",
        allowSpaces: true,
        startOfLine: false,
        pluginKey: wikilinkSuggestionKey,
      },
    };
  },

  addProseMirrorPlugins() {
    const { onNavigate, onResolve } = this.options;

    return [
      // Plugin for rendering wikilinks as styled, clickable elements
      new Plugin({
        key: wikilinkKey,
        props: {
          decorations: (state) => {
            const { doc } = state;
            const decorations: Decoration[] = [];

            doc.descendants((node, pos) => {
              if (!node.isText) return;

              const text = node.text || "";
              let match;
              WIKILINK_REGEX.lastIndex = 0;

              while ((match = WIKILINK_REGEX.exec(text)) !== null) {
                const start = pos + match.index;
                const end = start + match[0].length;

                decorations.push(
                  Decoration.inline(start, end, {
                    class: "wikilink",
                    "data-wikilink": match[1],
                  }),
                );
              }
            });

            return DecorationSet.create(doc, decorations);
          },
          handleClick: (_view, _pos, event) => {
            const target = event.target as HTMLElement;

            if (target.classList.contains("wikilink")) {
              const displayText = target.getAttribute("data-wikilink");
              if (displayText) {
                event.preventDefault();
                // Resolve and navigate
                onResolve(displayText).then((linkTarget) => {
                  if (linkTarget) {
                    onNavigate(linkTarget);
                  }
                });
                return true;
              }
            }
            return false;
          },
        },
      }),
      // Suggestion plugin for autocomplete
      Suggestion({
        editor: this.editor,
        pluginKey: wikilinkSuggestionKey,
        ...this.options.suggestion,
      }),
    ];
  },
});

// Helper to create suggestion configuration
export function createWikilinkSuggestion(
  getLinkTargets: () => LinkTarget[],
): Partial<SuggestionOptions<LinkTarget>> {
  return {
    char: "[[",
    allowSpaces: true,
    startOfLine: false,
    pluginKey: wikilinkSuggestionKey,

    // Only allow suggestion when we're actually in an unclosed wikilink
    allow: ({ state, range }) => {
      // Get the text from the trigger to cursor
      const text = state.doc.textBetween(range.from, range.to, "\n", "\n");

      // If the text contains ]], the wikilink is already closed
      if (text.includes("]]")) {
        return false;
      }

      // Check if there's a ]] between the [[ and cursor position
      // by looking at a larger context
      const $from = state.doc.resolve(range.from);
      const lineStart = $from.start();
      const textBeforeCursor = state.doc.textBetween(
        lineStart,
        range.to,
        "\n",
        "\n",
      );

      // Find the last [[ before cursor
      const lastOpenBracket = textBeforeCursor.lastIndexOf("[[");
      if (lastOpenBracket === -1) {
        return false;
      }

      // Check if there's a ]] after this [[
      const textAfterOpen = textBeforeCursor.substring(lastOpenBracket + 2);
      if (textAfterOpen.includes("]]")) {
        return false;
      }

      return true;
    },

    items: ({ query }) => {
      // If query contains ]] it means user closed the link manually
      if (query.includes("]]")) {
        return [];
      }

      const targets = getLinkTargets();
      const lowerQuery = query.toLowerCase().trim();

      if (!lowerQuery) {
        // Return all items grouped by type, limited to first 10
        return targets.slice(0, 10);
      }

      // Filter by query
      return targets
        .filter((t) => t.displayName.toLowerCase().includes(lowerQuery))
        .slice(0, 10);
    },

    command: ({ editor, range, props }) => {
      // Insert the wikilink text and close brackets
      // Do NOT navigate - just insert the text
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertContent(`[[${props.displayName}]]`)
        .run();
    },

    render: () => {
      let popup: HTMLElement | null = null;
      let selectedIndex = 0;
      let items: LinkTarget[] = [];
      let commandFn: ((item: LinkTarget) => void) | null = null;
      let clickOutsideHandler: ((e: MouseEvent) => void) | null = null;

      const removePopup = () => {
        if (clickOutsideHandler) {
          document.removeEventListener("mousedown", clickOutsideHandler);
          clickOutsideHandler = null;
        }
        if (popup) {
          popup.remove();
          popup = null;
        }
      };

      const updateSelection = () => {
        if (!popup) return;
        const itemEls = popup.querySelectorAll(".wikilink-popup-item");
        itemEls.forEach((el, idx) => {
          el.classList.toggle("selected", idx === selectedIndex);
        });
      };

      return {
        onStart: (props) => {
          // Clean up any existing popup first
          removePopup();
          items = props.items as LinkTarget[];
          selectedIndex = 0;
          commandFn = props.command;

          popup = document.createElement("div");
          popup.className = "wikilink-popup";

          // Group items by type
          const grouped = {
            character: items.filter((i) => i.targetType === "character"),
            chapter: items.filter((i) => i.targetType === "chapter"),
            scene: items.filter((i) => i.targetType === "scene"),
            note: items.filter((i) => i.targetType === "note"),
          };

          let html = "";
          let globalIdx = 0;

          if (grouped.character.length > 0) {
            html += '<div class="wikilink-popup-group">Characters</div>';
            grouped.character.forEach((item) => {
              html += `<div class="wikilink-popup-item${globalIdx === 0 ? " selected" : ""}" data-index="${globalIdx}">
                <span class="wikilink-popup-color" style="background-color: ${item.color || "#6366f1"}"></span>
                ${item.displayName}
              </div>`;
              globalIdx++;
            });
          }

          if (grouped.chapter.length > 0) {
            html += '<div class="wikilink-popup-group">Chapters</div>';
            grouped.chapter.forEach((item) => {
              html += `<div class="wikilink-popup-item${globalIdx === 0 ? " selected" : ""}" data-index="${globalIdx}">
                <span class="wikilink-popup-icon">📖</span>
                ${item.displayName}
              </div>`;
              globalIdx++;
            });
          }

          if (grouped.scene.length > 0) {
            html += '<div class="wikilink-popup-group">Scenes</div>';
            grouped.scene.forEach((item) => {
              html += `<div class="wikilink-popup-item${globalIdx === 0 ? " selected" : ""}" data-index="${globalIdx}">
                <span class="wikilink-popup-icon">📄</span>
                ${item.displayName}
              </div>`;
              globalIdx++;
            });
          }

          if (grouped.note.length > 0) {
            html += '<div class="wikilink-popup-group">Notes</div>';
            grouped.note.forEach((item) => {
              html += `<div class="wikilink-popup-item${globalIdx === 0 ? " selected" : ""}" data-index="${globalIdx}">
                <span class="wikilink-popup-icon">📝</span>
                ${item.displayName}
              </div>`;
              globalIdx++;
            });
          }

          if (items.length === 0) {
            html = '<div class="wikilink-popup-empty">No matches found</div>';
          }

          popup.innerHTML = html;

          // Add click handlers
          popup.querySelectorAll(".wikilink-popup-item").forEach((el) => {
            el.addEventListener("click", () => {
              const idx = parseInt(el.getAttribute("data-index") || "0", 10);
              if (items[idx]) {
                props.command(items[idx]);
              }
            });
          });

          // Position the popup
          const { clientRect } = props;
          if (clientRect) {
            const rect = clientRect();
            if (rect) {
              popup.style.left = `${rect.left}px`;
              popup.style.top = `${rect.bottom + 4}px`;
            }
          }

          document.body.appendChild(popup);

          // Add click-outside handler to close popup
          clickOutsideHandler = (e: MouseEvent) => {
            if (popup && !popup.contains(e.target as Node)) {
              removePopup();
            }
          };
          // Use setTimeout to avoid immediate trigger from the current click
          setTimeout(() => {
            if (clickOutsideHandler) {
              document.addEventListener("mousedown", clickOutsideHandler);
            }
          }, 0);
        },

        onUpdate: (props) => {
          items = props.items as LinkTarget[];
          selectedIndex = 0;
          commandFn = props.command;

          if (!popup) return;

          // Rebuild content
          const grouped = {
            character: items.filter((i) => i.targetType === "character"),
            chapter: items.filter((i) => i.targetType === "chapter"),
            scene: items.filter((i) => i.targetType === "scene"),
            note: items.filter((i) => i.targetType === "note"),
          };

          let html = "";
          let globalIdx = 0;

          if (grouped.character.length > 0) {
            html += '<div class="wikilink-popup-group">Characters</div>';
            grouped.character.forEach((item) => {
              html += `<div class="wikilink-popup-item${globalIdx === 0 ? " selected" : ""}" data-index="${globalIdx}">
                <span class="wikilink-popup-color" style="background-color: ${item.color || "#6366f1"}"></span>
                ${item.displayName}
              </div>`;
              globalIdx++;
            });
          }

          if (grouped.chapter.length > 0) {
            html += '<div class="wikilink-popup-group">Chapters</div>';
            grouped.chapter.forEach((item) => {
              html += `<div class="wikilink-popup-item${globalIdx === 0 ? " selected" : ""}" data-index="${globalIdx}">
                <span class="wikilink-popup-icon">📖</span>
                ${item.displayName}
              </div>`;
              globalIdx++;
            });
          }

          if (grouped.scene.length > 0) {
            html += '<div class="wikilink-popup-group">Scenes</div>';
            grouped.scene.forEach((item) => {
              html += `<div class="wikilink-popup-item${globalIdx === 0 ? " selected" : ""}" data-index="${globalIdx}">
                <span class="wikilink-popup-icon">📄</span>
                ${item.displayName}
              </div>`;
              globalIdx++;
            });
          }

          if (grouped.note.length > 0) {
            html += '<div class="wikilink-popup-group">Notes</div>';
            grouped.note.forEach((item) => {
              html += `<div class="wikilink-popup-item${globalIdx === 0 ? " selected" : ""}" data-index="${globalIdx}">
                <span class="wikilink-popup-icon">📝</span>
                ${item.displayName}
              </div>`;
              globalIdx++;
            });
          }

          if (items.length === 0) {
            html = '<div class="wikilink-popup-empty">No matches found</div>';
          }

          popup.innerHTML = html;

          // Re-add click handlers
          popup.querySelectorAll(".wikilink-popup-item").forEach((el) => {
            el.addEventListener("click", () => {
              const idx = parseInt(el.getAttribute("data-index") || "0", 10);
              if (items[idx]) {
                props.command(items[idx]);
              }
            });
          });

          // Update position
          const { clientRect } = props;
          if (clientRect) {
            const rect = clientRect();
            if (rect) {
              popup.style.left = `${rect.left}px`;
              popup.style.top = `${rect.bottom + 4}px`;
            }
          }
        },

        onKeyDown: ({ event }) => {
          if (event.key === "ArrowDown") {
            selectedIndex = (selectedIndex + 1) % items.length;
            updateSelection();
            return true;
          }

          if (event.key === "ArrowUp") {
            selectedIndex = (selectedIndex - 1 + items.length) % items.length;
            updateSelection();
            return true;
          }

          if (event.key === "Enter") {
            if (items[selectedIndex] && commandFn) {
              commandFn(items[selectedIndex]);
            }
            return true;
          }

          if (event.key === "Escape") {
            return true;
          }

          return false;
        },

        onExit: () => {
          removePopup();
        },
      };
    },
  };
}
