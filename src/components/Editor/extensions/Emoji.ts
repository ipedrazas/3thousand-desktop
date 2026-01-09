import { Extension } from "@tiptap/core";
import { PluginKey } from "@tiptap/pm/state";
import Suggestion, { SuggestionOptions } from "@tiptap/suggestion";
import { EmojiItem, searchEmojis, emojiMap } from "./emojiData";

const emojiSuggestionPluginKey = new PluginKey("emoji-suggestion");

export interface EmojiOptions {
  suggestion: Partial<SuggestionOptions<EmojiItem>>;
}

export const Emoji = Extension.create<EmojiOptions>({
  name: "emoji",

  addOptions() {
    return {
      suggestion: {
        char: ":",
        allowSpaces: false,
        startOfLine: false,
        pluginKey: emojiSuggestionPluginKey,
      },
    };
  },

  addProseMirrorPlugins() {
    return [
      Suggestion({
        editor: this.editor,
        pluginKey: emojiSuggestionPluginKey,
        ...this.options.suggestion,
      }),
    ];
  },
});

// Helper to create emoji suggestion configuration
export function createEmojiSuggestion(): Partial<SuggestionOptions<EmojiItem>> {
  return {
    char: ":",
    allowSpaces: false,
    startOfLine: false,
    pluginKey: emojiSuggestionPluginKey,

    // Only trigger after at least 2 characters after the colon
    allow: ({ state, range }) => {
      // Get text after the trigger character ':'
      // range.from is at the ':', so we start from range.from + 1
      const query = state.doc.textBetween(range.from + 1, range.to, "\n", "\n");

      // Don't trigger if the query contains ':' (user closed the emoji)
      if (query.includes(":")) {
        return false;
      }

      // Need at least 2 characters to start searching
      return query.length >= 2;
    },

    items: ({ query }) => {
      // If query contains : it means user closed the emoji manually
      if (query.includes(":")) {
        return [];
      }

      return searchEmojis(query, 8);
    },

    command: ({ editor, range, props }) => {
      // Replace the :shortcode with the actual emoji
      const emoji = (props as EmojiItem).emoji;
      editor.chain().focus().deleteRange(range).insertContent(emoji).run();
    },

    render: () => {
      let popup: HTMLElement | null = null;
      let selectedIndex = 0;
      let items: EmojiItem[] = [];
      let commandFn: ((item: EmojiItem) => void) | null = null;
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
        const itemEls = popup.querySelectorAll(".emoji-popup-item");
        itemEls.forEach((el, idx) => {
          el.classList.toggle("selected", idx === selectedIndex);
        });
      };

      const renderItems = (container: HTMLElement, emojiItems: EmojiItem[]) => {
        // Clear existing content
        container.textContent = "";

        if (emojiItems.length === 0) {
          const emptyDiv = document.createElement("div");
          emptyDiv.className = "emoji-popup-empty";
          emptyDiv.textContent = "No emojis found";
          container.appendChild(emptyDiv);
          return;
        }

        emojiItems.forEach((item, idx) => {
          const itemDiv = document.createElement("div");
          itemDiv.className = `emoji-popup-item${idx === selectedIndex ? " selected" : ""}`;
          itemDiv.setAttribute("data-index", idx.toString());

          const emojiSpan = document.createElement("span");
          emojiSpan.className = "emoji-popup-emoji";
          emojiSpan.textContent = item.emoji;

          const shortcodeSpan = document.createElement("span");
          shortcodeSpan.className = "emoji-popup-shortcode";
          shortcodeSpan.textContent = `:${item.shortcode}:`;

          itemDiv.appendChild(emojiSpan);
          itemDiv.appendChild(shortcodeSpan);
          container.appendChild(itemDiv);
        });
      };

      return {
        onStart: (props) => {
          // Clean up any existing popup first
          removePopup();
          items = props.items;
          selectedIndex = 0;
          commandFn = props.command;

          if (items.length === 0) return;

          popup = document.createElement("div");
          popup.className = "emoji-popup";
          renderItems(popup, items);

          // Add click handlers
          popup.querySelectorAll(".emoji-popup-item").forEach((el) => {
            el.addEventListener("click", () => {
              const idx = parseInt(el.getAttribute("data-index") ?? "0", 10);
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
              popup.style.left = `${String(rect.left)}px`;
              popup.style.top = `${String(rect.bottom + 4)}px`;
            }
          }

          document.body.appendChild(popup);

          // Add click-outside handler
          clickOutsideHandler = (e: MouseEvent) => {
            if (popup && !popup.contains(e.target as Node)) {
              removePopup();
            }
          };
          setTimeout(() => {
            if (clickOutsideHandler) {
              document.addEventListener("mousedown", clickOutsideHandler);
            }
          }, 0);
        },

        onUpdate: (props) => {
          items = props.items;
          selectedIndex = 0;
          commandFn = props.command;

          if (!popup) {
            if (items.length > 0) {
              // Create popup if we have items
              popup = document.createElement("div");
              popup.className = "emoji-popup";
              document.body.appendChild(popup);
            } else {
              return;
            }
          }

          if (items.length === 0) {
            removePopup();
            return;
          }

          renderItems(popup, items);

          // Re-add click handlers
          popup.querySelectorAll(".emoji-popup-item").forEach((el) => {
            el.addEventListener("click", () => {
              const idx = parseInt(el.getAttribute("data-index") ?? "0", 10);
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
              popup.style.left = `${String(rect.left)}px`;
              popup.style.top = `${String(rect.bottom + 4)}px`;
            }
          }
        },

        onKeyDown: ({ event }) => {
          if (!popup || items.length === 0) return false;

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

          if (event.key === "Enter" || event.key === "Tab") {
            if (items[selectedIndex] && commandFn) {
              commandFn(items[selectedIndex]);
            }
            return true;
          }

          if (event.key === "Escape") {
            removePopup();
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

// Input rule to convert :shortcode: to emoji on typing
// This handles the case when user types the full :shortcode: without using the popup
export function createEmojiInputRegex(): RegExp {
  return /:([a-z0-9_]+):/gi;
}

// Function to replace emoji shortcodes in text
export function replaceEmojiShortcodes(text: string): string {
  return text.replace(/:([a-z0-9_]+):/gi, (match, shortcode: string) => {
    const emoji = emojiMap.get(shortcode.toLowerCase());
    return emoji ?? match;
  });
}
