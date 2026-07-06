import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

const searchHighlightKey = new PluginKey("searchHighlight");

export interface SearchHighlightStorage {
  query: string;
  caseSensitive: boolean;
  currentMatchIndex: number;
}

export const SearchHighlight = Extension.create<
  Record<string, never>,
  SearchHighlightStorage
>({
  name: "searchHighlight",

  addStorage() {
    return {
      query: "",
      caseSensitive: false,
      currentMatchIndex: 0,
    };
  },

  addProseMirrorPlugins() {
    const extensionStorage = this.storage;

    return [
      new Plugin({
        key: searchHighlightKey,
        state: {
          init() {
            return DecorationSet.empty;
          },
          apply(_tr, _oldSet, _oldState, newState) {
            const { query, caseSensitive, currentMatchIndex } =
              extensionStorage;
            if (!query) return DecorationSet.empty;

            const decorations: Decoration[] = [];
            const searchQuery = caseSensitive ? query : query.toLowerCase();
            let matchCount = 0;

            newState.doc.descendants((node, pos) => {
              if (!node.isText || !node.text) return;

              const text = caseSensitive ? node.text : node.text.toLowerCase();
              let index = 0;

              while (index < text.length) {
                const found = text.indexOf(searchQuery, index);
                if (found === -1) break;

                const from = pos + found;
                const to = from + searchQuery.length;
                const isCurrent = matchCount === currentMatchIndex;

                decorations.push(
                  Decoration.inline(from, to, {
                    class: isCurrent
                      ? "search-match search-match-current"
                      : "search-match",
                  }),
                );

                matchCount++;
                // Non-overlapping, so replace targets the same ranges
                index = found + searchQuery.length;
              }
            });

            // Store match count on the plugin state for retrieval
            (
              extensionStorage as SearchHighlightStorage & {
                _matchCount: number;
              }
            )._matchCount = matchCount;

            return DecorationSet.create(newState.doc, decorations);
          },
        },
        props: {
          decorations(state) {
            return this.getState(state);
          },
        },
      }),
    ];
  },
});
