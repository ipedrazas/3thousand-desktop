import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
  type Mock,
} from "vitest";
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import {
  SceneNotes,
  sceneNotesKey,
  getSceneNoteRanges,
  setSceneNoteRanges,
  setActiveSceneNote,
} from "../SceneNotes";

const TEXT = "Alice met the tall man at dawn.";
const QUOTE = "the tall man";

describe("SceneNotes highlights", () => {
  let editor: Editor;
  let onActivate: Mock<(id: string | null) => void>;

  /** Document positions of `substring`, which sits in the first paragraph */
  const rangeOf = (substring: string) => {
    const start = TEXT.indexOf(substring) + 1; // +1 for the paragraph node
    return { from: start, to: start + substring.length };
  };

  beforeEach(() => {
    onActivate = vi.fn();
    editor = new Editor({
      element: document.createElement("div"),
      extensions: [StarterKit, SceneNotes.configure({ onActivate })],
      content: `<p>${TEXT}</p>`,
    });
  });

  afterEach(() => {
    editor.destroy();
  });

  it("draws a highlight over the given range", () => {
    const { from, to } = rangeOf(QUOTE);
    setSceneNoteRanges(editor.view, [{ id: "a", from, to }]);

    expect(getSceneNoteRanges(editor.state)).toEqual([
      { id: "a", from, to, resolved: false },
    ]);
    expect(editor.view.dom.querySelector(".scene-note")?.textContent).toBe(
      QUOTE,
    );
  });

  it("follows its text when earlier text is inserted", () => {
    const { from, to } = rangeOf(QUOTE);
    setSceneNoteRanges(editor.view, [{ id: "a", from, to }]);

    const inserted = "In the morning, ";
    editor.commands.insertContentAt(1, inserted);

    const [range] = getSceneNoteRanges(editor.state);
    expect(range.from).toBe(from + inserted.length);
    expect(editor.state.doc.textBetween(range.from, range.to)).toBe(QUOTE);
  });

  it("follows its text when earlier text is deleted", () => {
    const { from, to } = rangeOf(QUOTE);
    setSceneNoteRanges(editor.view, [{ id: "a", from, to }]);

    editor.commands.deleteRange({ from: 1, to: 1 + "Alice met ".length });

    const [range] = getSceneNoteRanges(editor.state);
    expect(editor.state.doc.textBetween(range.from, range.to)).toBe(QUOTE);
  });

  it("drops the highlight when its text is deleted", () => {
    const { from, to } = rangeOf(QUOTE);
    setSceneNoteRanges(editor.view, [{ id: "a", from, to }]);

    editor.commands.deleteRange({ from, to });

    // ProseMirror discards a decoration whose range is gone, which is how
    // the panel notices a note has come detached
    expect(getSceneNoteRanges(editor.state)).toEqual([]);
  });

  it("keeps the highlight when only part of its text is deleted", () => {
    const { from, to } = rangeOf(QUOTE);
    setSceneNoteRanges(editor.view, [{ id: "a", from, to }]);

    editor.commands.deleteRange({ from, to: from + 4 });

    const [range] = getSceneNoteRanges(editor.state);
    expect(editor.state.doc.textBetween(range.from, range.to)).toBe("tall man");
  });

  it("survives typing inside the highlighted range", () => {
    const { from, to } = rangeOf(QUOTE);
    setSceneNoteRanges(editor.view, [{ id: "a", from, to }]);

    editor.commands.insertContentAt(from + 4, "very ");

    const [range] = getSceneNoteRanges(editor.state);
    expect(editor.state.doc.textBetween(range.from, range.to)).toBe(
      "the very tall man",
    );
  });

  it("keeps several highlights apart and in document order", () => {
    const first = rangeOf("Alice");
    const second = rangeOf("dawn");
    setSceneNoteRanges(editor.view, [
      { id: "second", ...second },
      { id: "first", ...first },
    ]);

    expect(getSceneNoteRanges(editor.state).map((r) => r.id)).toEqual([
      "first",
      "second",
    ]);
  });

  it("marks the active highlight without moving it", () => {
    const { from, to } = rangeOf(QUOTE);
    setSceneNoteRanges(editor.view, [{ id: "a", from, to }]);
    setActiveSceneNote(editor.view, "a");

    expect(editor.view.dom.querySelector(".scene-note-active")).not.toBeNull();
    expect(getSceneNoteRanges(editor.state)).toEqual([
      { id: "a", from, to, resolved: false },
    ]);

    setActiveSceneNote(editor.view, null);
    expect(editor.view.dom.querySelector(".scene-note-active")).toBeNull();
  });

  it("styles resolved highlights differently", () => {
    const { from, to } = rangeOf(QUOTE);
    setSceneNoteRanges(editor.view, [{ id: "a", from, to, resolved: true }]);

    expect(
      editor.view.dom.querySelector(".scene-note-resolved"),
    ).not.toBeNull();
  });

  it("draws one highlight per note when a range is listed twice", () => {
    const { from, to } = rangeOf(QUOTE);
    setSceneNoteRanges(editor.view, [
      { id: "a", from, to },
      { id: "a", from, to },
    ]);

    expect(getSceneNoteRanges(editor.state)).toHaveLength(1);
    expect(editor.view.dom.querySelectorAll(".scene-note")).toHaveLength(1);
  });

  it("skips ranges that are already empty", () => {
    setSceneNoteRanges(editor.view, [{ id: "a", from: 5, to: 5 }]);

    expect(getSceneNoteRanges(editor.state)).toEqual([]);
  });

  it("never writes highlights into the document itself", () => {
    const { from, to } = rangeOf(QUOTE);
    const before = editor.getHTML();
    setSceneNoteRanges(editor.view, [{ id: "a", from, to }]);

    // Decorations are drawn beside the document: the content that gets
    // converted to markdown and saved must be untouched
    expect(editor.getHTML()).toBe(before);
  });

  it("reports the note under a click, and none outside one", () => {
    const { from, to } = rangeOf(QUOTE);
    setSceneNoteRanges(editor.view, [{ id: "a", from, to }]);

    // Called directly rather than through view.someProp, which would also
    // run every other plugin's click handler
    const click = (pos: number) => {
      const plugin = sceneNotesKey.get(editor.state);
      plugin?.props.handleClick?.call(
        plugin,
        editor.view,
        pos,
        new MouseEvent("click"),
      );
    };

    click(from + 1);
    expect(onActivate).toHaveBeenLastCalledWith("a");

    click(1);
    expect(onActivate).toHaveBeenLastCalledWith(null);
  });
});
