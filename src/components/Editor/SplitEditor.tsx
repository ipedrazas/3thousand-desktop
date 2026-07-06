import { useState, useEffect, useRef, useCallback } from "react";
import { useEditorStore } from "../../stores/editorStore";
import { useFindStore } from "../../stores/findStore";
import { toHTML, toMarkdown } from "../../lib/markdown";
import { useAutosaveAndSaveShortcut, SaveIndicator } from "./shared";

export function SplitEditor() {
  const { content, setContent, focusMode } = useEditorStore();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const isInternalUpdate = useRef(false);
  const lastExternalContent = useRef(content);

  // Convert HTML content to markdown for editing
  const [markdown, setMarkdown] = useState(() => toMarkdown(content));
  const [preview, setPreview] = useState(() => content);

  // Sync markdown when content changes externally (e.g., loading a new chapter)
  useEffect(() => {
    // Skip if this is an internal update (user typing)
    if (isInternalUpdate.current) {
      isInternalUpdate.current = false;
      return;
    }
    // Only sync if content actually changed externally
    if (content !== lastExternalContent.current) {
      const newMarkdown = toMarkdown(content);
      setMarkdown(newMarkdown);
      setPreview(content);
      lastExternalContent.current = content;
    }
  }, [content]);

  // Debounced preview update and store sync
  useEffect(() => {
    const timer = setTimeout(() => {
      const html = toHTML(markdown);
      setPreview(html);
      // Only update store if content actually changed
      if (html !== content) {
        isInternalUpdate.current = true;
        lastExternalContent.current = html;
        setContent(html);
      }
    }, 150);

    return () => {
      clearTimeout(timer);
    };
  }, [markdown, content, setContent]);

  useAutosaveAndSaveShortcut();

  // Find in textarea support
  const {
    isOpen: isFindOpen,
    query: findQuery,
    caseSensitive,
    setMatchInfo,
    registerNavigationCallbacks,
    unregisterNavigationCallbacks,
    registerReplaceCallbacks,
    unregisterReplaceCallbacks,
  } = useFindStore();
  const matchPositionsRef = useRef<{ start: number; end: number }[]>([]);
  const currentIndexRef = useRef(0);
  const markdownRef = useRef(markdown);
  markdownRef.current = markdown;

  // Compute match positions and select the current match
  useEffect(() => {
    if (!isFindOpen || !findQuery || !textareaRef.current) {
      matchPositionsRef.current = [];
      if (isFindOpen) setMatchInfo(0, 0);
      return;
    }

    const text = caseSensitive ? markdown : markdown.toLowerCase();
    const search = caseSensitive ? findQuery : findQuery.toLowerCase();
    const positions: { start: number; end: number }[] = [];
    let idx = 0;

    while (idx < text.length) {
      const found = text.indexOf(search, idx);
      if (found === -1) break;
      positions.push({ start: found, end: found + search.length });
      // Non-overlapping, matching the TipTap editors
      idx = found + search.length;
    }

    matchPositionsRef.current = positions;
    const total = positions.length;

    if (total > 0) {
      const current = currentIndexRef.current % total;
      currentIndexRef.current = current;
      setMatchInfo(total, current);

      // Select the current match in the textarea
      const textarea = textareaRef.current;
      const pos = positions[current];
      textarea.focus();
      textarea.setSelectionRange(pos.start, pos.end);
    } else {
      currentIndexRef.current = 0;
      setMatchInfo(0, 0);
    }
  }, [isFindOpen, findQuery, caseSensitive, markdown, setMatchInfo]);

  // Navigation callbacks for textarea find
  const goToNextTextarea = useCallback(() => {
    const positions = matchPositionsRef.current;
    if (positions.length === 0) return;
    currentIndexRef.current = (currentIndexRef.current + 1) % positions.length;
    const pos = positions[currentIndexRef.current];
    setMatchInfo(positions.length, currentIndexRef.current);
    if (textareaRef.current) {
      textareaRef.current.focus();
      textareaRef.current.setSelectionRange(pos.start, pos.end);
    }
  }, [setMatchInfo]);

  const goToPrevTextarea = useCallback(() => {
    const positions = matchPositionsRef.current;
    if (positions.length === 0) return;
    currentIndexRef.current =
      (currentIndexRef.current - 1 + positions.length) % positions.length;
    const pos = positions[currentIndexRef.current];
    setMatchInfo(positions.length, currentIndexRef.current);
    if (textareaRef.current) {
      textareaRef.current.focus();
      textareaRef.current.setSelectionRange(pos.start, pos.end);
    }
  }, [setMatchInfo]);

  // Replace in the markdown source
  const doReplace = useCallback((all: boolean) => {
    const store = useFindStore.getState();
    if (!store.query) return;

    const source = markdownRef.current;
    const search = store.caseSensitive
      ? store.query
      : store.query.toLowerCase();
    const haystack = store.caseSensitive ? source : source.toLowerCase();
    const positions: { start: number; end: number }[] = [];
    let idx = 0;
    while (idx < haystack.length) {
      const found = haystack.indexOf(search, idx);
      if (found === -1) break;
      positions.push({ start: found, end: found + search.length });
      idx = found + search.length;
    }
    if (positions.length === 0) return;

    if (all) {
      let result = "";
      let last = 0;
      for (const pos of positions) {
        result += source.slice(last, pos.start) + store.replaceText;
        last = pos.end;
      }
      result += source.slice(last);
      currentIndexRef.current = 0;
      setMarkdown(result);
      return;
    }

    const index = Math.min(currentIndexRef.current, positions.length - 1);
    const pos = positions[index];
    setMarkdown(
      source.slice(0, pos.start) + store.replaceText + source.slice(pos.end),
    );
    if (index >= positions.length - 1) {
      currentIndexRef.current = 0;
    }
  }, []);

  const replaceCurrentTextarea = useCallback(() => {
    doReplace(false);
  }, [doReplace]);
  const replaceAllTextarea = useCallback(() => {
    doReplace(true);
  }, [doReplace]);

  useEffect(() => {
    if (isFindOpen) {
      registerNavigationCallbacks(goToNextTextarea, goToPrevTextarea);
      registerReplaceCallbacks(replaceCurrentTextarea, replaceAllTextarea);
      return () => {
        unregisterNavigationCallbacks();
        unregisterReplaceCallbacks();
      };
    }
  }, [
    isFindOpen,
    registerNavigationCallbacks,
    unregisterNavigationCallbacks,
    registerReplaceCallbacks,
    unregisterReplaceCallbacks,
    goToNextTextarea,
    goToPrevTextarea,
    replaceCurrentTextarea,
    replaceAllTextarea,
  ]);

  const handleMarkdownChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      setMarkdown(e.target.value);
    },
    [],
  );

  return (
    <div
      className={`flex-1 flex overflow-hidden bg-neutral-900 ${focusMode ? "focus-mode" : ""}`}
    >
      {/* Markdown Editor Pane */}
      <div className="flex-1 flex flex-col border-r border-neutral-700">
        <div className="px-4 py-2 border-b border-neutral-700 bg-neutral-800">
          <span className="text-xs text-neutral-400 font-medium">Markdown</span>
        </div>
        <div className="flex-1 overflow-y-auto">
          <textarea
            ref={textareaRef}
            value={markdown}
            onChange={handleMarkdownChange}
            className="w-full h-full p-8 bg-transparent text-neutral-100 resize-none focus:outline-none font-mono text-sm leading-relaxed"
            placeholder="Start writing in markdown..."
            spellCheck={false}
            autoFocus
          />
        </div>
      </div>

      {/* Preview Pane */}
      <div className="flex-1 flex flex-col">
        <div className="px-4 py-2 border-b border-neutral-700 bg-neutral-800">
          <span className="text-xs text-neutral-400 font-medium">Preview</span>
        </div>
        <div className="flex-1 overflow-y-auto">
          <div className="mx-auto py-8 px-8">
            <div
              className="markdown-preview"
              dangerouslySetInnerHTML={{ __html: preview }}
            />
          </div>
        </div>
      </div>

      <SaveIndicator />
    </div>
  );
}
