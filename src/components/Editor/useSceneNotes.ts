/**
 * Keeps margin notes and the document in step.
 *
 * On opening a chapter the stored anchors are resolved against the text to
 * produce highlights; while it stays open ProseMirror maps those highlights
 * through each edit; on every save the moved ones are written back, so the
 * anchors on disk never drift far from where the notes really are.
 */

import { useCallback, useEffect, useRef } from "react";
import type { Editor } from "@tiptap/react";
import { useEditorStore } from "../../stores/editorStore";
import {
  useSceneNotesStore,
  type NoteAttachment,
} from "../../stores/sceneNotesStore";
import {
  createAnchor,
  resolveAnchor,
  type TextAnchor,
} from "../../lib/anchors";
import {
  buildDocTextIndex,
  posToTextOffset,
  textOffsetToPos,
} from "../../lib/docText";
import {
  getSceneNoteRanges,
  setSceneNoteRanges,
  setActiveSceneNote,
  type SceneNoteRange,
} from "./extensions/SceneNotes";

export interface SceneNotesController {
  /** Anchor a new note to the current selection; null if there isn't one */
  addNoteFromSelection: () => Promise<string | null>;
  /** Scroll to a note's highlight and emphasise it */
  revealNote: (id: string) => void;
}

export function useSceneNotes(editor: Editor | null): SceneNotesController {
  const projectPath = useEditorStore((state) => state.projectPath);
  const chapterFilename = useEditorStore(
    (state) => state.currentChapterFilename,
  );
  const sceneFilename = useEditorStore((state) => state.currentSceneFilename);
  const isDirty = useEditorStore((state) => state.isDirty);
  const content = useEditorStore((state) => state.content);

  const notes = useSceneNotesStore((state) => state.notes);
  const activeId = useSceneNotesStore((state) => state.activeId);
  const loadNotes = useSceneNotesStore((state) => state.loadNotes);
  const setAttachment = useSceneNotesStore((state) => state.setAttachment);
  const reset = useSceneNotesStore((state) => state.reset);

  const docKey = `${chapterFilename ?? ""}:${sceneFilename ?? ""}`;
  // What was last resolved, so ordinary typing doesn't re-resolve and
  // throw away the live mapping
  const resolvedRef = useRef<{ docKey: string; noteIds: string } | null>(null);

  // Load the notes belonging to the open chapter or scene
  useEffect(() => {
    if (!projectPath || !chapterFilename) {
      reset();
      return;
    }
    resolvedRef.current = null;
    void loadNotes(projectPath, chapterFilename, sceneFilename);
  }, [projectPath, chapterFilename, sceneFilename, loadNotes, reset]);

  // Resolve anchors into highlights. Runs when the document changes or a
  // note is added or removed — never for plain typing, which the mapping
  // already handles.
  useEffect(() => {
    if (!editor) return;

    const noteIds = notes
      .map((note) => note.id)
      .sort()
      .join(",");
    const alreadyResolved =
      resolvedRef.current?.docKey === docKey &&
      resolvedRef.current.noteIds === noteIds;
    if (alreadyResolved) return;

    // The store's content lands in the editor a render or two after the
    // chapter switches; resolving against a document that hasn't caught up
    // would detach every note, so wait for it
    const docIsEmpty = editor.state.doc.textContent.trim().length === 0;
    const contentIsEmpty = content.replace(/<[^>]*>/g, "").trim().length === 0;
    if (docIsEmpty && !contentIsEmpty) return;

    const isSameDoc = resolvedRef.current?.docKey === docKey;
    // Within one document, notes that already have a live highlight keep
    // it: it tracks unsaved edits more accurately than the stored anchor
    const live = new Map(
      isSameDoc
        ? getSceneNoteRanges(editor.state).map((range) => [range.id, range])
        : [],
    );

    const index = buildDocTextIndex(editor.state.doc);
    const ranges: SceneNoteRange[] = [];
    const attachment: Record<string, NoteAttachment> = {};

    for (const note of notes) {
      const existing = live.get(note.id);
      if (existing && existing.to > existing.from) {
        ranges.push({ ...existing, resolved: note.resolved });
        attachment[note.id] = "attached";
        continue;
      }

      const resolvedAnchor = resolveAnchor(index.text, {
        quote: note.quote,
        prefix: note.prefix,
        suffix: note.suffix,
        offset: note.text_offset,
      });
      if (!resolvedAnchor) {
        attachment[note.id] = "detached";
        continue;
      }

      ranges.push({
        id: note.id,
        from: textOffsetToPos(index, resolvedAnchor.from),
        to: textOffsetToPos(index, resolvedAnchor.to),
        resolved: note.resolved,
      });
      attachment[note.id] = "attached";
    }

    setSceneNoteRanges(editor.view, ranges);
    setAttachment(attachment);
    resolvedRef.current = { docKey, noteIds };
  }, [editor, notes, docKey, content, setAttachment]);

  // Keep the emphasised highlight in step with the selected card
  useEffect(() => {
    if (!editor) return;
    setActiveSceneNote(editor.view, activeId);
  }, [editor, activeId]);

  // Resolved notes are drawn differently, so redraw when one is ticked off
  const resolvedSignature = notes
    .map((note) => `${note.id}:${note.resolved ? "y" : "n"}`)
    .join(",");
  useEffect(() => {
    if (!editor) return;
    const resolvedById = new Map(
      notes.map((note) => [note.id, note.resolved] as const),
    );
    const ranges = getSceneNoteRanges(editor.state).map((range) => ({
      ...range,
      resolved: resolvedById.get(range.id) ?? false,
    }));
    if (ranges.length > 0) setSceneNoteRanges(editor.view, ranges);
    // `notes` is read only to look up resolved flags; resolvedSignature is
    // what decides whether a redraw is needed, so it alone is a dependency
  }, [editor, notes, resolvedSignature]);

  // After each save, write back the anchors that edits have moved
  const wasDirty = useRef(isDirty);
  useEffect(() => {
    const justSaved = wasDirty.current && !isDirty;
    wasDirty.current = isDirty;
    if (!justSaved || !editor || !projectPath) return;

    const state = useSceneNotesStore.getState();
    const index = buildDocTextIndex(editor.state.doc);
    const moved: { id: string; anchor: TextAnchor }[] = [];
    const live = new Set<string>();

    for (const range of getSceneNoteRanges(editor.state)) {
      if (range.to <= range.from) continue;
      const note = state.notes.find((candidate) => candidate.id === range.id);
      if (!note) continue;
      live.add(note.id);

      const anchor = createAnchor(
        index.text,
        posToTextOffset(index, range.from),
        posToTextOffset(index, range.to),
      );
      const unchanged =
        anchor.offset === note.text_offset &&
        anchor.quote === note.quote &&
        anchor.prefix === note.prefix &&
        anchor.suffix === note.suffix;
      if (!unchanged) moved.push({ id: range.id, anchor });
    }

    // Deleting a highlighted passage removes its decoration outright, so
    // any note without a live range has just come detached
    state.setAttachment(
      Object.fromEntries(
        state.notes.map((note) => [
          note.id,
          live.has(note.id) ? "attached" : "detached",
        ]),
      ),
    );

    void state.persistAnchors(projectPath, moved);
  }, [isDirty, editor, projectPath]);

  const addNoteFromSelection = useCallback(async (): Promise<string | null> => {
    if (!editor || !projectPath || !chapterFilename) return null;

    const { from, to } = editor.state.selection;
    if (from === to) return null;

    const index = buildDocTextIndex(editor.state.doc);
    const anchor = createAnchor(
      index.text,
      posToTextOffset(index, from),
      posToTextOffset(index, to),
    );
    if (!anchor.quote.trim()) return null;

    const note = await useSceneNotesStore.getState().createNote(projectPath, {
      chapter_filename: chapterFilename,
      scene_filename: sceneFilename,
      anchor,
    });
    if (!note) return null;

    // Draw the new highlight straight away rather than waiting for the
    // resolve pass, so it appears the moment the selection is released
    setSceneNoteRanges(editor.view, [
      ...getSceneNoteRanges(editor.state),
      { id: note.id, from, to, resolved: false },
    ]);
    return note.id;
  }, [editor, projectPath, chapterFilename, sceneFilename]);

  const revealNote = useCallback(
    (id: string) => {
      if (!editor) return;
      const range = getSceneNoteRanges(editor.state).find(
        (candidate) => candidate.id === id,
      );
      if (!range) return;
      const dom = editor.view.domAtPos(range.from).node;
      const element =
        dom.nodeType === Node.TEXT_NODE ? dom.parentElement : (dom as Element);
      element?.scrollIntoView({ behavior: "smooth", block: "center" });
    },
    [editor],
  );

  return { addNoteFromSelection, revealNote };
}
