import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

const syntaxRevealKey = new PluginKey("syntaxReveal");

// Map of mark types to their markdown syntax
const markSyntax: Record<string, { before: string; after: string }> = {
  bold: { before: "**", after: "**" },
  italic: { before: "*", after: "*" },
  strike: { before: "~~", after: "~~" },
  code: { before: "`", after: "`" },
};

export const SyntaxReveal = Extension.create({
  name: "syntaxReveal",

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: syntaxRevealKey,
        props: {
          decorations: (state) => {
            const { doc, selection } = state;
            const { from } = selection;
            const decorations: Decoration[] = [];

            // Find the paragraph or block containing the cursor
            const $from = doc.resolve(from);

            // Get the start and end of the current block
            const blockStart = $from.start($from.depth);
            const blockEnd = $from.end($from.depth);

            // Iterate through the current block to find marks
            doc.nodesBetween(blockStart, blockEnd, (node, pos) => {
              if (!node.isText || !node.marks.length) return;

              node.marks.forEach((mark) => {
                const syntax = markSyntax[mark.type.name];
                // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
                if (!syntax) return;

                const markStart = pos;
                const markEnd = pos + node.nodeSize;

                // Check if cursor is within or adjacent to this marked text
                const cursorNear = from >= markStart - 1 && from <= markEnd + 1;

                if (cursorNear) {
                  // Add "before" decoration
                  decorations.push(
                    Decoration.widget(
                      markStart,
                      () => {
                        const span = document.createElement("span");
                        span.className = "syntax-reveal syntax-before";
                        span.textContent = syntax.before;
                        return span;
                      },
                      { side: -1 },
                    ),
                  );

                  // Add "after" decoration
                  decorations.push(
                    Decoration.widget(
                      markEnd,
                      () => {
                        const span = document.createElement("span");
                        span.className = "syntax-reveal syntax-after";
                        span.textContent = syntax.after;
                        return span;
                      },
                      { side: 1 },
                    ),
                  );
                }
              });
            });

            return DecorationSet.create(doc, decorations);
          },
        },
      }),
    ];
  },
});
