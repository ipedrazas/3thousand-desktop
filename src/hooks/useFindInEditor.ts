import { useEffect, useCallback, useRef } from "react";
import type { Editor } from "@tiptap/react";
import { useFindStore } from "../stores/findStore";
import type { SearchHighlightStorage } from "../components/Editor/extensions/SearchHighlight";

/** Collect non-overlapping match ranges, mirroring SearchHighlight */
function findMatchRanges(
  editor: Editor,
  query: string,
  caseSensitive: boolean,
): { from: number; to: number }[] {
  const ranges: { from: number; to: number }[] = [];
  const needle = caseSensitive ? query : query.toLowerCase();
  if (!needle) return ranges;

  editor.state.doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    const text = caseSensitive ? node.text : node.text.toLowerCase();
    let index = 0;
    for (;;) {
      const found = text.indexOf(needle, index);
      if (found === -1) break;
      ranges.push({ from: pos + found, to: pos + found + needle.length });
      index = found + needle.length;
    }
  });
  return ranges;
}

export function useFindInEditor(editor: Editor | null) {
  const { isOpen, query, caseSensitive, currentMatchIndex, setMatchInfo } =
    useFindStore();
  const registerNavigationCallbacks = useFindStore(
    (s) => s.registerNavigationCallbacks,
  );
  const unregisterNavigationCallbacks = useFindStore(
    (s) => s.unregisterNavigationCallbacks,
  );
  const registerReplaceCallbacks = useFindStore(
    (s) => s.registerReplaceCallbacks,
  );
  const unregisterReplaceCallbacks = useFindStore(
    (s) => s.unregisterReplaceCallbacks,
  );

  const editorRef = useRef(editor);
  editorRef.current = editor;

  // Update extension storage and trigger re-decoration
  useEffect(() => {
    if (!editor) return;

    const storage = (editor.storage as unknown as Record<string, unknown>)
      .searchHighlight as
      | (SearchHighlightStorage & { _matchCount?: number })
      | undefined;
    if (!storage) return;

    storage.query = isOpen ? query : "";
    storage.caseSensitive = caseSensitive;
    storage.currentMatchIndex = currentMatchIndex;

    // Dispatch a no-op transaction to trigger decoration recalculation
    const { tr } = editor.state;
    tr.setMeta("searchHighlight", true);
    editor.view.dispatch(tr);

    // Read match count after decoration is applied
    const matchCount = storage._matchCount ?? 0;
    setMatchInfo(
      matchCount,
      matchCount > 0 ? currentMatchIndex % matchCount : 0,
    );
  }, [editor, query, caseSensitive, currentMatchIndex, isOpen, setMatchInfo]);

  // Scroll current match into view
  useEffect(() => {
    if (!editor || !isOpen || !query) return;

    // Find the decoration for the current match and scroll to it
    requestAnimationFrame(() => {
      const currentEl = editor.view.dom.querySelector(".search-match-current");
      currentEl?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }, [editor, currentMatchIndex, isOpen, query]);

  // Navigation callbacks
  const goToNext = useCallback(() => {
    const store = useFindStore.getState();
    if (store.totalMatches === 0) return;
    const next = (store.currentMatchIndex + 1) % store.totalMatches;
    // We set the index directly, which triggers the useEffect above
    useFindStore.setState({ currentMatchIndex: next });
  }, []);

  const goToPrev = useCallback(() => {
    const store = useFindStore.getState();
    if (store.totalMatches === 0) return;
    const prev =
      (store.currentMatchIndex - 1 + store.totalMatches) % store.totalMatches;
    useFindStore.setState({ currentMatchIndex: prev });
  }, []);

  // Replace callbacks
  const replaceCurrent = useCallback(() => {
    const store = useFindStore.getState();
    const ed = editorRef.current;
    if (!ed || !store.query) return;

    const ranges = findMatchRanges(ed, store.query, store.caseSensitive);
    if (store.currentMatchIndex >= ranges.length) return;
    const target = ranges[store.currentMatchIndex];

    ed.chain()
      .focus()
      .command(({ tr }) => {
        if (store.replaceText) {
          tr.insertText(store.replaceText, target.from, target.to);
        } else {
          tr.delete(target.from, target.to);
        }
        return true;
      })
      .run();
    // The content update retriggers highlighting; the index now points at
    // the following match. Wrap around if the last one was replaced.
    const remaining = ranges.length - 1;
    if (store.currentMatchIndex >= remaining && remaining > 0) {
      useFindStore.setState({ currentMatchIndex: 0 });
    }
  }, []);

  const replaceAll = useCallback(() => {
    const store = useFindStore.getState();
    const ed = editorRef.current;
    if (!ed || !store.query) return;

    const ranges = findMatchRanges(ed, store.query, store.caseSensitive);
    if (ranges.length === 0) return;

    ed.chain()
      .focus()
      .command(({ tr }) => {
        // Back to front so earlier positions stay valid
        for (const range of [...ranges].reverse()) {
          if (store.replaceText) {
            tr.insertText(store.replaceText, range.from, range.to);
          } else {
            tr.delete(range.from, range.to);
          }
        }
        return true;
      })
      .run();
    useFindStore.setState({ currentMatchIndex: 0 });
  }, []);

  // Register/unregister callbacks when editor is active
  useEffect(() => {
    if (!editor) return;
    registerNavigationCallbacks(goToNext, goToPrev);
    registerReplaceCallbacks(replaceCurrent, replaceAll);
    return () => {
      unregisterNavigationCallbacks();
      unregisterReplaceCallbacks();
    };
  }, [
    editor,
    registerNavigationCallbacks,
    unregisterNavigationCallbacks,
    registerReplaceCallbacks,
    unregisterReplaceCallbacks,
    goToNext,
    goToPrev,
    replaceCurrent,
    replaceAll,
  ]);
}
