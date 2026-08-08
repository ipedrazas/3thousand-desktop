/**
 * Highlights for margin notes anchored inside the manuscript.
 *
 * The highlights are decorations, never marks: they sit beside the
 * document rather than in it, so attaching a note never edits the
 * manuscript, never dirties the save state, and never reaches the markdown
 * on disk. ProseMirror maps them through every transaction, so a highlight
 * follows its text while the chapter is open; the panel reads the mapped
 * positions back out when it is time to persist the anchors.
 */

import { Extension } from "@tiptap/core";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";

export interface SceneNoteRange {
  id: string;
  from: number;
  to: number;
  resolved?: boolean;
}

interface SceneNotesState {
  decorations: DecorationSet;
  activeId: string | null;
}

interface SceneNoteSpec {
  sceneNoteId: string;
  resolved: boolean;
}

export interface SceneNotesOptions {
  /** Called when a highlight is clicked, or with null when one isn't */
  onActivate: (id: string | null) => void;
}

export const sceneNotesKey = new PluginKey<SceneNotesState>("sceneNotes");

const SET_RANGES = "sceneNotes:setRanges";
const SET_ACTIVE = "sceneNotes:setActive";

function buildDecorations(
  ranges: SceneNoteRange[],
  activeId: string | null,
  doc: EditorState["doc"],
): DecorationSet {
  // One highlight per note, however the caller assembled the list: a
  // newly added note can arrive both from the optimistic draw and from the
  // resolve pass, and drawing it twice would double its shading
  const byId = new Map(ranges.map((range) => [range.id, range]));

  const decorations = [...byId.values()]
    // A range collapses to nothing when its text is deleted; the note is
    // detached at that point and the panel lists it separately
    .filter((range) => range.to > range.from)
    .map((range) => {
      const classes = ["scene-note"];
      if (range.resolved) classes.push("scene-note-resolved");
      if (range.id === activeId) classes.push("scene-note-active");
      const spec: SceneNoteSpec = {
        sceneNoteId: range.id,
        resolved: range.resolved ?? false,
      };
      return Decoration.inline(
        range.from,
        range.to,
        { class: classes.join(" "), "data-scene-note": range.id },
        spec,
      );
    });

  return DecorationSet.create(doc, decorations);
}

/** Current (mapped) position of every highlight, in document order */
export function getSceneNoteRanges(state: EditorState): SceneNoteRange[] {
  const pluginState = sceneNotesKey.getState(state);
  if (!pluginState) return [];

  return pluginState.decorations
    .find()
    .map((decoration) => {
      const spec = decoration.spec as SceneNoteSpec;
      return {
        id: spec.sceneNoteId,
        from: decoration.from,
        to: decoration.to,
        resolved: spec.resolved,
      };
    })
    .sort((a, b) => a.from - b.from);
}

/** Replace every highlight (on load, and after adding or deleting a note) */
export function setSceneNoteRanges(
  view: EditorView,
  ranges: SceneNoteRange[],
): void {
  view.dispatch(view.state.tr.setMeta(sceneNotesKey, { [SET_RANGES]: ranges }));
}

/** Emphasise one highlight, matching the selected card in the panel */
export function setActiveSceneNote(view: EditorView, id: string | null): void {
  view.dispatch(view.state.tr.setMeta(sceneNotesKey, { [SET_ACTIVE]: id }));
}

export const SceneNotes = Extension.create<SceneNotesOptions>({
  name: "sceneNotes",

  addOptions() {
    return {
      // eslint-disable-next-line @typescript-eslint/no-empty-function
      onActivate: () => {},
    };
  },

  addProseMirrorPlugins() {
    const { onActivate } = this.options;

    return [
      new Plugin<SceneNotesState>({
        key: sceneNotesKey,

        state: {
          init() {
            return { decorations: DecorationSet.empty, activeId: null };
          },

          apply(tr, value, _oldState, newState) {
            const meta = tr.getMeta(sceneNotesKey) as
              | Record<string, unknown>
              | undefined;

            if (meta && SET_RANGES in meta) {
              const ranges = meta[SET_RANGES] as SceneNoteRange[];
              return {
                decorations: buildDecorations(
                  ranges,
                  value.activeId,
                  newState.doc,
                ),
                activeId: value.activeId,
              };
            }

            if (meta && SET_ACTIVE in meta) {
              const activeId = meta[SET_ACTIVE] as string | null;
              // Rebuild from the decorations' current positions so the
              // change of emphasis doesn't undo any mapping
              const ranges = value.decorations.find().map((decoration) => {
                const spec = decoration.spec as SceneNoteSpec;
                return {
                  id: spec.sceneNoteId,
                  from: decoration.from,
                  to: decoration.to,
                  resolved: spec.resolved,
                };
              });
              return {
                decorations: buildDecorations(ranges, activeId, newState.doc),
                activeId,
              };
            }

            if (!tr.docChanged) return value;
            return {
              decorations: value.decorations.map(tr.mapping, tr.doc),
              activeId: value.activeId,
            };
          },
        },

        props: {
          decorations(state) {
            return this.getState(state)?.decorations;
          },

          handleClick(view, pos) {
            const pluginState = sceneNotesKey.getState(view.state);
            if (!pluginState) return false;

            // Ranges touching the click, innermost (shortest) first
            const hits = pluginState.decorations
              .find(pos, pos)
              .filter(
                (decoration) => pos >= decoration.from && pos < decoration.to,
              )
              .sort((a, b) => a.to - a.from - (b.to - b.from));

            onActivate(
              hits.length > 0
                ? (hits[0].spec as SceneNoteSpec).sceneNoteId
                : null,
            );
            // Never swallow the click: the caret should still move
            return false;
          },
        },
      }),
    ];
  },
});
