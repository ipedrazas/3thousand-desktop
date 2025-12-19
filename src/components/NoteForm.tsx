import { useState, useEffect } from 'react';
import { useNotesStore } from '../stores/notesStore';
import { useProjectStore } from '../stores/projectStore';
import { useViewStore } from '../stores/viewStore';

const DEFAULT_CATEGORIES = [
  'General',
  'Locations',
  'World Building',
  'Research',
  'Timeline',
  'Ideas',
];

interface NoteFormProps {
  noteId?: string | null;
  isNew?: boolean;
}

export function NoteForm({ noteId, isNew = false }: NoteFormProps) {
  const { project } = useProjectStore();
  const { notes, categories, createNote, updateNote, deleteNote } = useNotesStore();
  const { showEditor } = useViewStore();

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState(DEFAULT_CATEGORIES[0]);
  const [customCategory, setCustomCategory] = useState('');
  const [isCustomCategory, setIsCustomCategory] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Combine default and user-created categories
  const allCategories = [...new Set([...DEFAULT_CATEGORIES, ...categories])];

  // Load note data if editing
  useEffect(() => {
    if (noteId && !isNew) {
      const note = notes.find((n) => n.id === noteId);
      if (note) {
        setTitle(note.title);
        setContent(note.content);
        if (allCategories.includes(note.category)) {
          setCategory(note.category);
          setIsCustomCategory(false);
        } else {
          setCustomCategory(note.category);
          setIsCustomCategory(true);
        }
      }
    } else {
      // Reset form for new note
      setTitle('');
      setContent('');
      setCategory(DEFAULT_CATEGORIES[0]);
      setCustomCategory('');
      setIsCustomCategory(false);
    }
  }, [noteId, isNew, notes]);

  const handleSave = async () => {
    if (!project || !title.trim()) return;

    setIsSaving(true);
    try {
      const finalCategory = isCustomCategory ? customCategory.trim() || 'General' : category;

      if (isNew) {
        await createNote(project.path, {
          title: title.trim(),
          content: content.trim(),
          category: finalCategory,
        });
      } else if (noteId) {
        await updateNote(project.path, noteId, {
          title: title.trim(),
          content: content.trim(),
          category: finalCategory,
        });
      }
      showEditor();
    } catch (err) {
      console.error('Failed to save note:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!project || !noteId) return;
    if (!confirm('Delete this note? This cannot be undone.')) return;

    try {
      await deleteNote(project.path, noteId);
      showEditor();
    } catch (err) {
      console.error('Failed to delete note:', err);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-neutral-900">
      <div className="max-w-2xl mx-auto py-12 px-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-2xl font-semibold text-neutral-100">
            {isNew ? 'New Note' : 'Edit Note'}
          </h1>
          <button
            onClick={showEditor}
            className="text-neutral-400 hover:text-neutral-200 transition-colors"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Form */}
        <div className="space-y-6">
          {/* Title */}
          <div>
            <label className="block text-sm font-medium text-neutral-300 mb-2">
              Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Note title"
              className="w-full px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-blue-500 text-lg"
              autoFocus
            />
          </div>

          {/* Category */}
          <div>
            <label className="block text-sm font-medium text-neutral-300 mb-2">
              Category
            </label>
            <div className="flex flex-wrap gap-2 mb-2">
              {allCategories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => {
                    setCategory(cat);
                    setIsCustomCategory(false);
                  }}
                  className={`px-3 py-1.5 rounded-full text-sm transition-all ${
                    !isCustomCategory && category === cat
                      ? 'bg-blue-600 text-white'
                      : 'bg-neutral-700 text-neutral-300 hover:bg-neutral-600'
                  }`}
                >
                  {cat}
                </button>
              ))}
              <button
                onClick={() => setIsCustomCategory(true)}
                className={`px-3 py-1.5 rounded-full text-sm transition-all ${
                  isCustomCategory
                    ? 'bg-blue-600 text-white'
                    : 'bg-neutral-700 text-neutral-300 hover:bg-neutral-600'
                }`}
              >
                + Custom
              </button>
            </div>
            {isCustomCategory && (
              <input
                type="text"
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder="Custom category name"
                className="w-full px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-blue-500"
              />
            )}
          </div>

          {/* Content */}
          <div>
            <label className="block text-sm font-medium text-neutral-300 mb-2">
              Content
            </label>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write your notes here..."
              rows={12}
              className="w-full px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-blue-500 resize-none font-mono text-sm leading-relaxed"
            />
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-4">
            <button
              onClick={handleSave}
              disabled={!title.trim() || isSaving}
              className="flex-1 px-6 py-3 bg-blue-600 hover:bg-blue-500 disabled:bg-neutral-700 disabled:text-neutral-500 rounded-lg font-medium transition-colors"
            >
              {isSaving ? 'Saving...' : isNew ? 'Create Note' : 'Save Changes'}
            </button>

            {!isNew && (
              <button
                onClick={handleDelete}
                className="px-6 py-3 text-red-400 hover:text-red-300 hover:bg-red-900/30 rounded-lg font-medium transition-colors"
              >
                Delete
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
