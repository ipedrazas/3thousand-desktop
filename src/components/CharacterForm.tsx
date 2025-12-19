import { useState, useEffect } from 'react';
import { useCharacterStore } from '../stores/characterStore';
import { useProjectStore } from '../stores/projectStore';
import { useViewStore } from '../stores/viewStore';

const COLORS = [
  { value: '#6366f1', name: 'Indigo' },
  { value: '#ec4899', name: 'Pink' },
  { value: '#f59e0b', name: 'Amber' },
  { value: '#10b981', name: 'Emerald' },
  { value: '#3b82f6', name: 'Blue' },
  { value: '#8b5cf6', name: 'Violet' },
  { value: '#ef4444', name: 'Red' },
  { value: '#06b6d4', name: 'Cyan' },
];

interface CharacterFormProps {
  characterId?: string | null;
  isNew?: boolean;
}

export function CharacterForm({ characterId, isNew = false }: CharacterFormProps) {
  const { project } = useProjectStore();
  const { characters, createCharacter, updateCharacter, deleteCharacter } = useCharacterStore();
  const { showEditor } = useViewStore();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(COLORS[0].value);
  const [isSaving, setIsSaving] = useState(false);

  // Load character data if editing
  useEffect(() => {
    if (characterId && !isNew) {
      const character = characters.find((c) => c.id === characterId);
      if (character) {
        setName(character.name);
        setDescription(character.description);
        setColor(character.color);
      }
    } else {
      // Reset form for new character
      setName('');
      setDescription('');
      setColor(COLORS[characters.length % COLORS.length].value);
    }
  }, [characterId, isNew, characters]);

  const handleSave = async () => {
    if (!project || !name.trim()) return;

    setIsSaving(true);
    try {
      if (isNew) {
        await createCharacter(project.path, {
          name: name.trim(),
          description: description.trim(),
          color,
        });
      } else if (characterId) {
        await updateCharacter(project.path, characterId, {
          name: name.trim(),
          description: description.trim(),
          color,
        });
      }
      showEditor();
    } catch (err) {
      console.error('Failed to save character:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!project || !characterId) return;
    if (!confirm('Delete this character? This cannot be undone.')) return;

    try {
      await deleteCharacter(project.path, characterId);
      showEditor();
    } catch (err) {
      console.error('Failed to delete character:', err);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-neutral-900">
      <div className="max-w-xl mx-auto py-12 px-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-2xl font-semibold text-neutral-100">
            {isNew ? 'New Character' : 'Edit Character'}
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
          {/* Name */}
          <div>
            <label className="block text-sm font-medium text-neutral-300 mb-2">
              Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Character name"
              className="w-full px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-blue-500 text-lg"
              autoFocus
            />
          </div>

          {/* Color */}
          <div>
            <label className="block text-sm font-medium text-neutral-300 mb-2">
              Color
            </label>
            <div className="flex flex-wrap gap-2">
              {COLORS.map((c) => (
                <button
                  key={c.value}
                  onClick={() => setColor(c.value)}
                  className={`w-10 h-10 rounded-full transition-all ${
                    color === c.value
                      ? 'ring-2 ring-white ring-offset-2 ring-offset-neutral-900 scale-110'
                      : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: c.value }}
                  title={c.name}
                />
              ))}
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-medium text-neutral-300 mb-2">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Physical appearance, personality traits, background..."
              rows={6}
              className="w-full px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-blue-500 resize-none"
            />
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-4">
            <button
              onClick={handleSave}
              disabled={!name.trim() || isSaving}
              className="flex-1 px-6 py-3 bg-blue-600 hover:bg-blue-500 disabled:bg-neutral-700 disabled:text-neutral-500 rounded-lg font-medium transition-colors"
            >
              {isSaving ? 'Saving...' : isNew ? 'Create Character' : 'Save Changes'}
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
