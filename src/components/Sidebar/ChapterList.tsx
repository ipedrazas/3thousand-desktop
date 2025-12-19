import { useEffect } from 'react';
import { useProjectStore } from '../../stores/projectStore';
import { useEditorStore } from '../../stores/editorStore';
import { useViewStore } from '../../stores/viewStore';

export function ChapterList() {
  const { project, chapters, selectedChapterId, selectChapter } = useProjectStore();
  const { loadChapter, isDirty, saveChapter } = useEditorStore();
  const { showEditor, currentView } = useViewStore();

  const handleSelectChapter = async (filename: string) => {
    // Save current chapter if dirty
    if (isDirty) {
      await saveChapter();
    }

    selectChapter(filename);
    if (project) {
      await loadChapter(project.path, filename);
    }
    // Switch to editor view
    showEditor();
  };

  // Load first chapter when project opens
  useEffect(() => {
    if (project && chapters.length > 0 && !selectedChapterId) {
      const firstChapter = chapters[0];
      selectChapter(firstChapter.filename);
      loadChapter(project.path, firstChapter.filename);
    }
  }, [project, chapters]);

  if (chapters.length === 0) {
    return (
      <div className="px-3 py-2 text-sm text-neutral-500">
        No chapters yet
      </div>
    );
  }

  return (
    <div className="py-1">
      {chapters.map((chapter) => (
        <button
          key={chapter.filename}
          onClick={() => handleSelectChapter(chapter.filename)}
          className={`w-full text-left px-3 py-1.5 text-sm transition-colors flex items-center gap-2 ${
            selectedChapterId === chapter.filename && currentView === 'editor'
              ? 'bg-blue-600 text-white'
              : 'text-neutral-300 hover:bg-neutral-700'
          }`}
        >
          <svg className="w-4 h-4 flex-shrink-0 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          <span className="truncate flex-1">{chapter.title}</span>
          <span className="text-xs opacity-50">{chapter.word_count}</span>
        </button>
      ))}
    </div>
  );
}
