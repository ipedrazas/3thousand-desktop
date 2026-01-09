import { useEffect } from "react";
import { useCharacterStore } from "../../stores/characterStore";
import { useProjectStore } from "../../stores/projectStore";
import { useViewStore } from "../../stores/viewStore";

export function CharacterList() {
  const { project } = useProjectStore();
  const { characters, loadCharacters, deleteCharacter } = useCharacterStore();
  const {
    currentView,
    selectedItemId,
    showCharacter,
    showNewCharacter,
    showEditor,
  } = useViewStore();

  useEffect(() => {
    if (project) {
      void loadCharacters(project.path);
    }
  }, [project]);

  const handleSelect = (id: string) => {
    if (currentView === "character" && selectedItemId === id) {
      showEditor();
    } else {
      showCharacter(id);
    }
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!project) return;
    if (confirm("Delete this character?")) {
      await deleteCharacter(project.path, id);
      if (selectedItemId === id) {
        showEditor();
      }
    }
  };

  if (characters.length === 0) {
    return (
      <div className="px-3 py-2">
        <button
          onClick={showNewCharacter}
          className="text-sm text-neutral-500 hover:text-neutral-300 transition-colors"
        >
          + Add character
        </button>
      </div>
    );
  }

  return (
    <div className="py-1">
      {characters.map((character) => (
        <div
          key={character.id}
          className={`group flex items-center gap-2 px-3 py-1.5 text-sm transition-colors cursor-pointer ${
            currentView === "character" && selectedItemId === character.id
              ? "bg-blue-600 text-white"
              : "text-neutral-300 hover:bg-neutral-700/50"
          }`}
          onClick={() => {
            handleSelect(character.id);
          }}
        >
          <span
            className="w-2 h-2 rounded-full flex-shrink-0"
            style={{ backgroundColor: character.color }}
          />
          <span className="truncate flex-1">{character.name}</span>
          <button
            onClick={(e) => {
              void handleDelete(e, character.id);
            }}
            className={`p-1 transition-all ${
              currentView === "character" && selectedItemId === character.id
                ? "opacity-70 hover:opacity-100"
                : "opacity-0 group-hover:opacity-100 text-neutral-500 hover:text-red-400"
            }`}
            title="Delete"
          >
            <svg
              className="w-3 h-3"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>
      ))}

      <button
        onClick={showNewCharacter}
        className={`w-full text-left px-3 py-1.5 text-sm transition-colors ${
          currentView === "new-character"
            ? "bg-blue-600 text-white"
            : "text-neutral-500 hover:text-neutral-300"
        }`}
      >
        + Add character
      </button>
    </div>
  );
}
