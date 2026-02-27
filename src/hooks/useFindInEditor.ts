import { useEffect, useCallback, useRef } from "react";
import type { Editor } from "@tiptap/react";
import { useFindStore } from "../stores/findStore";
import type { SearchHighlightStorage } from "../components/Editor/extensions/SearchHighlight";

export function useFindInEditor(editor: Editor | null) {
  const { isOpen, query, caseSensitive, currentMatchIndex, setMatchInfo } =
    useFindStore();
  const registerNavigationCallbacks = useFindStore(
    (s) => s.registerNavigationCallbacks,
  );
  const unregisterNavigationCallbacks = useFindStore(
    (s) => s.unregisterNavigationCallbacks,
  );

  const editorRef = useRef(editor);
  editorRef.current = editor;

  // Update extension storage and trigger re-decoration
  useEffect(() => {
    if (!editor) return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const storage = (editor.storage as any).searchHighlight as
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

  // Register/unregister navigation callbacks when editor is active
  useEffect(() => {
    if (!editor) return;
    registerNavigationCallbacks(goToNext, goToPrev);
    return () => {
      unregisterNavigationCallbacks();
    };
  }, [
    editor,
    registerNavigationCallbacks,
    unregisterNavigationCallbacks,
    goToNext,
    goToPrev,
  ]);
}
