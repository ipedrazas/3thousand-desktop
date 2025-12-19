import { useEffect, useState, useRef } from 'react';
import { useProjectStore } from '../../stores/projectStore';
import { useEditorStore } from '../../stores/editorStore';
import { useViewStore } from '../../stores/viewStore';
import type { Chapter, Scene } from '../../types';

export function ChapterList() {
  const {
    project,
    chapters,
    selectedChapterId,
    selectedSceneId,
    selectChapter,
    selectScene,
    renameChapter,
    renameScene,
    createScene,
    deleteChapter,
    deleteScene,
  } = useProjectStore();
  const { loadChapter, isDirty, saveChapter } = useEditorStore();
  const { showEditor, currentView } = useViewStore();

  const [expandedChapters, setExpandedChapters] = useState<Set<string>>(new Set());
  const [editingItem, setEditingItem] = useState<{ type: 'chapter' | 'scene'; chapterFilename: string; sceneFilename?: string } | null>(null);
  const [editValue, setEditValue] = useState('');
  const [addingSceneToChapter, setAddingSceneToChapter] = useState<string | null>(null);
  const [newSceneTitle, setNewSceneTitle] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState<{ type: 'chapter' | 'scene'; chapterFilename: string; sceneFilename?: string; title: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Focus input when editing starts
  useEffect(() => {
    if ((editingItem || addingSceneToChapter) && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editingItem, addingSceneToChapter]);

  const toggleChapterExpand = (filename: string) => {
    setExpandedChapters((prev) => {
      const next = new Set(prev);
      if (next.has(filename)) {
        next.delete(filename);
      } else {
        next.add(filename);
      }
      return next;
    });
  };

  const handleSelectChapter = async (chapter: Chapter) => {
    if (isDirty) {
      await saveChapter();
    }

    if (chapter.has_scenes && chapter.scenes.length > 0) {
      // Select first scene
      const firstScene = chapter.scenes[0];
      selectScene(chapter.filename, firstScene.filename);
      if (project) {
        await loadChapter(project.path, chapter.filename, firstScene.filename);
      }
      // Auto-expand
      setExpandedChapters((prev) => new Set(prev).add(chapter.filename));
    } else {
      // Flat chapter
      selectChapter(chapter.filename);
      if (project) {
        await loadChapter(project.path, chapter.filename);
      }
    }
    showEditor();
  };

  const handleSelectScene = async (chapter: Chapter, scene: Scene) => {
    if (isDirty) {
      await saveChapter();
    }

    selectScene(chapter.filename, scene.filename);
    if (project) {
      await loadChapter(project.path, chapter.filename, scene.filename);
    }
    showEditor();
  };

  const handleDoubleClickChapter = (chapter: Chapter) => {
    setEditingItem({ type: 'chapter', chapterFilename: chapter.filename });
    setEditValue(chapter.title);
  };

  const handleDoubleClickScene = (chapter: Chapter, scene: Scene) => {
    setEditingItem({ type: 'scene', chapterFilename: chapter.filename, sceneFilename: scene.filename });
    setEditValue(scene.title);
  };

  const handleSaveRename = async () => {
    if (!editingItem || !editValue.trim()) {
      setEditingItem(null);
      setEditValue('');
      return;
    }

    if (editingItem.type === 'chapter') {
      await renameChapter(editingItem.chapterFilename, editValue.trim());
    } else if (editingItem.type === 'scene' && editingItem.sceneFilename) {
      await renameScene(editingItem.chapterFilename, editingItem.sceneFilename, editValue.trim());
    }

    setEditingItem(null);
    setEditValue('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSaveRename();
    } else if (e.key === 'Escape') {
      setEditingItem(null);
      setEditValue('');
    }
  };

  const handleAddScene = (chapterFilename: string) => {
    setAddingSceneToChapter(chapterFilename);
    setNewSceneTitle('');
  };

  const handleSaveNewScene = async () => {
    if (!addingSceneToChapter || !newSceneTitle.trim()) {
      setAddingSceneToChapter(null);
      setNewSceneTitle('');
      return;
    }

    await createScene(addingSceneToChapter, newSceneTitle.trim());
    setAddingSceneToChapter(null);
    setNewSceneTitle('');
  };

  const handleNewSceneKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSaveNewScene();
    } else if (e.key === 'Escape') {
      setAddingSceneToChapter(null);
      setNewSceneTitle('');
    }
  };

  const handleDeleteChapter = (chapter: Chapter) => {
    setDeleteConfirm({ type: 'chapter', chapterFilename: chapter.filename, title: chapter.title });
  };

  const handleDeleteScene = (chapter: Chapter, scene: Scene) => {
    setDeleteConfirm({ type: 'scene', chapterFilename: chapter.filename, sceneFilename: scene.filename, title: scene.title });
  };

  const confirmDelete = async () => {
    if (!deleteConfirm) return;

    if (deleteConfirm.type === 'chapter') {
      await deleteChapter(deleteConfirm.chapterFilename);
    } else if (deleteConfirm.sceneFilename) {
      await deleteScene(deleteConfirm.chapterFilename, deleteConfirm.sceneFilename);
    }
    setDeleteConfirm(null);
  };

  if (chapters.length === 0) {
    return (
      <div className="px-3 py-2 text-sm text-neutral-500">
        No chapters yet
      </div>
    );
  }

  const isChapterSelected = (chapter: Chapter) => {
    // Only highlight flat chapters (no scenes) when selected
    // Chapters with scenes don't get highlighted - their scenes do
    if (chapter.has_scenes) {
      return false;
    }
    return selectedChapterId === chapter.filename && !selectedSceneId && currentView === 'editor';
  };

  const isSceneSelected = (chapter: Chapter, scene: Scene) => {
    return selectedChapterId === chapter.filename && selectedSceneId === scene.filename && currentView === 'editor';
  };

  return (
    <div className="py-1">
      {chapters.map((chapter) => (
        <div key={chapter.filename}>
          {/* Chapter row */}
          <div
            className={`group w-full text-left px-3 py-1.5 text-sm transition-colors flex items-center gap-1 cursor-pointer ${
              isChapterSelected(chapter)
                ? 'bg-blue-600 text-white'
                : 'text-neutral-300 hover:bg-neutral-700'
            }`}
          >
            {/* Expand/collapse chevron for chapters with scenes */}
            {chapter.has_scenes ? (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggleChapterExpand(chapter.filename);
                }}
                className="p-0.5 hover:bg-neutral-600 rounded"
              >
                <svg
                  className={`w-3 h-3 transition-transform ${expandedChapters.has(chapter.filename) ? 'rotate-90' : ''}`}
                  fill="currentColor"
                  viewBox="0 0 20 20"
                >
                  <path
                    fillRule="evenodd"
                    d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z"
                    clipRule="evenodd"
                  />
                </svg>
              </button>
            ) : (
              <div className="w-4" /> // Spacer for alignment
            )}

            {/* Chapter icon */}
            <svg className="w-4 h-4 flex-shrink-0 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              {chapter.has_scenes ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              )}
            </svg>

            {/* Chapter title or edit input */}
            {editingItem?.type === 'chapter' && editingItem.chapterFilename === chapter.filename ? (
              <input
                ref={inputRef}
                type="text"
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                onBlur={handleSaveRename}
                onKeyDown={handleKeyDown}
                onClick={(e) => e.stopPropagation()}
                className="flex-1 bg-neutral-900 border border-neutral-600 rounded px-1 py-0.5 text-sm text-neutral-100 focus:outline-none focus:border-blue-500"
              />
            ) : (
              <span
                className="truncate flex-1"
                onClick={() => handleSelectChapter(chapter)}
                onDoubleClick={() => handleDoubleClickChapter(chapter)}
              >
                {chapter.title}
              </span>
            )}

            {/* Word count */}
            <span className="text-xs opacity-50">{chapter.word_count}</span>

            {/* Add scene button (appears on hover) */}
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleAddScene(chapter.filename);
              }}
              className="p-0.5 opacity-0 group-hover:opacity-100 hover:bg-neutral-600 rounded transition-opacity"
              title="Add scene"
            >
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
            </button>

            {/* Delete chapter button (appears on hover) */}
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleDeleteChapter(chapter);
              }}
              className="p-0.5 opacity-0 group-hover:opacity-100 hover:bg-red-600/50 rounded transition-opacity"
              title="Delete chapter"
            >
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          </div>

          {/* Scenes list (if expanded) */}
          {chapter.has_scenes && expandedChapters.has(chapter.filename) && (
            <div className="ml-4">
              {chapter.scenes.map((scene) => (
                <div
                  key={scene.filename}
                  onClick={() => handleSelectScene(chapter, scene)}
                  onDoubleClick={() => handleDoubleClickScene(chapter, scene)}
                  className={`group/scene w-full text-left px-3 py-1 text-sm transition-colors flex items-center gap-2 cursor-pointer ${
                    isSceneSelected(chapter, scene)
                      ? 'bg-blue-600 text-white'
                      : 'text-neutral-400 hover:bg-neutral-700 hover:text-neutral-300'
                  }`}
                >
                  <svg className="w-3 h-3 flex-shrink-0 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>

                  {editingItem?.type === 'scene' &&
                   editingItem.chapterFilename === chapter.filename &&
                   editingItem.sceneFilename === scene.filename ? (
                    <input
                      ref={inputRef}
                      type="text"
                      value={editValue}
                      onChange={(e) => setEditValue(e.target.value)}
                      onBlur={handleSaveRename}
                      onKeyDown={handleKeyDown}
                      onClick={(e) => e.stopPropagation()}
                      className="flex-1 bg-neutral-900 border border-neutral-600 rounded px-1 py-0.5 text-sm text-neutral-100 focus:outline-none focus:border-blue-500"
                    />
                  ) : (
                    <span className="truncate flex-1">{scene.title}</span>
                  )}

                  <span className="text-xs opacity-50">{scene.word_count}</span>

                  {/* Delete scene button (appears on hover) */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteScene(chapter, scene);
                    }}
                    className="p-0.5 opacity-0 group-hover/scene:opacity-100 hover:bg-red-600/50 rounded transition-opacity"
                    title="Delete scene"
                  >
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              ))}

              {/* Add new scene input (inline) */}
              {addingSceneToChapter === chapter.filename && (
                <div className="px-3 py-1 flex items-center gap-2">
                  <svg className="w-3 h-3 flex-shrink-0 opacity-50 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  <input
                    ref={inputRef}
                    type="text"
                    value={newSceneTitle}
                    onChange={(e) => setNewSceneTitle(e.target.value)}
                    onBlur={handleSaveNewScene}
                    onKeyDown={handleNewSceneKeyDown}
                    placeholder="Scene title..."
                    className="flex-1 bg-neutral-900 border border-neutral-600 rounded px-1 py-0.5 text-sm text-neutral-100 focus:outline-none focus:border-blue-500"
                  />
                </div>
              )}
            </div>
          )}

          {/* Add scene input for flat chapters (shows inline after chapter) */}
          {!chapter.has_scenes && addingSceneToChapter === chapter.filename && (
            <div className="ml-8 px-3 py-1 flex items-center gap-2">
              <svg className="w-3 h-3 flex-shrink-0 opacity-50 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <input
                ref={inputRef}
                type="text"
                value={newSceneTitle}
                onChange={(e) => setNewSceneTitle(e.target.value)}
                onBlur={handleSaveNewScene}
                onKeyDown={handleNewSceneKeyDown}
                placeholder="New scene title..."
                className="flex-1 bg-neutral-900 border border-neutral-600 rounded px-1 py-0.5 text-sm text-neutral-100 focus:outline-none focus:border-blue-500"
              />
            </div>
          )}
        </div>
      ))}

      {/* Delete confirmation modal */}
      {deleteConfirm && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
          onClick={() => setDeleteConfirm(null)}
        >
          <div
            className="bg-neutral-800 rounded-lg shadow-xl border border-neutral-700 w-80 p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-medium text-neutral-200 mb-2">
              Delete {deleteConfirm.type === 'chapter' ? 'Chapter' : 'Scene'}?
            </h3>
            <p className="text-sm text-neutral-400 mb-4">
              Are you sure you want to delete "{deleteConfirm.title}"? This cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setDeleteConfirm(null)}
                className="px-3 py-1.5 text-sm text-neutral-400 hover:text-neutral-200 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                className="px-3 py-1.5 text-sm bg-red-600 text-white rounded hover:bg-red-500 transition-colors"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
