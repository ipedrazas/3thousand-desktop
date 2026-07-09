import { useEffect, useRef, useState } from "react";
import {
  DndContext,
  DragEndEvent,
  DragStartEvent,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { Character, useCharacterStore } from "../../stores/characterStore";
import { useProjectStore } from "../../stores/projectStore";
import { useViewStore } from "../../stores/viewStore";
import { toastError } from "../../stores/toastStore";
import { errorMessage } from "../../lib/errors";

// Dropping a character onto "char:<id>" nests it under that main character;
// dropping onto "root" detaches it back to the top level.
const CHAR_DROP_PREFIX = "char:";
const ROOT_DROP_ID = "root";

function DeleteButton({
  onClick,
  isSelected,
  title,
}: {
  onClick: (e: React.MouseEvent) => void;
  isSelected: boolean;
  title: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`p-1 transition-all ${
        isSelected
          ? "opacity-70 hover:opacity-100"
          : "opacity-0 group-hover:opacity-100 text-neutral-500 hover:text-red-400"
      }`}
      title={title}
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
  );
}

interface DraggableCharacterProps {
  character: Character;
  isSelected: boolean;
  indented: boolean;
  // Rendered before the color dot (an expand chevron for main characters).
  leading?: React.ReactNode;
  onSelect: () => void;
  onDelete: (e: React.MouseEvent) => void;
}

function DraggableCharacter({
  character,
  isSelected,
  indented,
  leading,
  onSelect,
  onDelete,
}: DraggableCharacterProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({ id: character.id });

  const style = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.4 : 1,
    zIndex: isDragging ? 10 : undefined,
    position: isDragging ? ("relative" as const) : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={`group flex items-center gap-2 ${indented ? "pl-8 pr-3" : "px-3"} py-1.5 text-sm transition-colors cursor-pointer ${
        isSelected
          ? "bg-blue-600 text-white"
          : "text-neutral-300 hover:bg-neutral-700/50"
      }`}
      onClick={onSelect}
    >
      {leading}
      <span
        className="w-2 h-2 rounded-full flex-shrink-0"
        style={{ backgroundColor: character.color }}
      />
      <span className="truncate flex-1">{character.name}</span>
      <DeleteButton onClick={onDelete} isSelected={isSelected} title="Delete" />
    </div>
  );
}

interface MainCharacterProps {
  character: Character;
  subCharacters: Character[];
  isExpanded: boolean;
  onToggle: () => void;
  renderCharacter: (
    character: Character,
    indented: boolean,
    leading?: React.ReactNode,
  ) => React.ReactNode;
}

// A top-level character plus its sub-characters. The whole block is a drop
// target so dragging another character anywhere onto it nests them here.
function MainCharacter({
  character,
  subCharacters,
  isExpanded,
  onToggle,
  renderCharacter,
}: MainCharacterProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: `${CHAR_DROP_PREFIX}${character.id}`,
  });
  const hasChildren = subCharacters.length > 0;

  const chevron = (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className={`flex-shrink-0 p-0.5 -ml-1 text-neutral-500 hover:text-neutral-300 transition-transform ${
        hasChildren ? (isExpanded ? "rotate-90" : "") : "invisible"
      }`}
      tabIndex={hasChildren ? 0 : -1}
      title={isExpanded ? "Collapse" : "Expand"}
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
          d="M9 5l7 7-7 7"
        />
      </svg>
    </button>
  );

  return (
    <div
      ref={setNodeRef}
      className={`rounded transition-colors ${isOver ? "bg-blue-500/15 ring-1 ring-inset ring-blue-500/50" : ""}`}
    >
      {renderCharacter(character, false, chevron)}
      {isExpanded && subCharacters.map((child) => renderCharacter(child, true))}
    </div>
  );
}

interface RootDropZoneProps {
  isDraggingSubCharacter: boolean;
  children: React.ReactNode;
}

function RootDropZone({ isDraggingSubCharacter, children }: RootDropZoneProps) {
  const { setNodeRef, isOver } = useDroppable({ id: ROOT_DROP_ID });

  return (
    <div
      ref={setNodeRef}
      className={`mt-1 rounded transition-colors ${
        isOver && isDraggingSubCharacter
          ? "bg-blue-500/15 ring-1 ring-inset ring-blue-500/50"
          : ""
      }`}
    >
      {isDraggingSubCharacter && (
        <div className="mx-3 my-1 px-2 py-1 text-xs text-neutral-500 border border-dashed border-neutral-600 rounded text-center">
          Drop here to move to top level
        </div>
      )}
      {children}
    </div>
  );
}

export function CharacterList() {
  const { project } = useProjectStore();
  const { characters, loadCharacters, deleteCharacter, moveCharacter } =
    useCharacterStore();
  const {
    currentView,
    selectedItemId,
    showCharacter,
    showNewCharacter,
    showEditor,
  } = useViewStore();

  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [activeCharacter, setActiveCharacter] = useState<Character | null>(
    null,
  );
  // The browser fires a click on the row right after a drag ends; swallow it
  const justDraggedRef = useRef(false);

  // A small drag threshold keeps plain clicks working on draggable rows
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    }),
  );

  useEffect(() => {
    if (project) {
      void loadCharacters(project.path);
    }
  }, [project]);

  const handleSelect = (id: string) => {
    if (justDraggedRef.current) {
      justDraggedRef.current = false;
      return;
    }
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

  const handleDragStart = (event: DragStartEvent) => {
    const character = characters.find((c) => c.id === event.active.id);
    setActiveCharacter(character ?? null);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveCharacter(null);
    justDraggedRef.current = true;
    setTimeout(() => {
      justDraggedRef.current = false;
    }, 0);
    if (!project || !over) return;

    const character = characters.find((c) => c.id === active.id);
    if (!character) return;

    const overId = String(over.id);
    const targetParentId = overId.startsWith(CHAR_DROP_PREFIX)
      ? overId.slice(CHAR_DROP_PREFIX.length)
      : null;

    // Dropping onto itself, or onto the parent it already has, changes nothing
    if (targetParentId === character.id) return;
    if (targetParentId === character.parent_id) return;

    try {
      await moveCharacter(project.path, character.id, targetParentId);
      if (targetParentId) {
        // Reveal the sub-character under its new parent
        setCollapsed((prev) => {
          const next = new Set(prev);
          next.delete(targetParentId);
          return next;
        });
      }
    } catch (err) {
      toastError(`Couldn't move character: ${errorMessage(err)}`);
    }
  };

  const toggle = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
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

  const topLevel = characters.filter((c) => !c.parent_id);
  const childrenOf = (id: string) =>
    characters.filter((c) => c.parent_id === id);

  const renderCharacter = (
    character: Character,
    indented: boolean,
    leading?: React.ReactNode,
  ) => (
    <DraggableCharacter
      key={character.id}
      character={character}
      indented={indented}
      leading={leading}
      isSelected={
        currentView === "character" && selectedItemId === character.id
      }
      onSelect={() => {
        handleSelect(character.id);
      }}
      onDelete={(e) => {
        void handleDelete(e, character.id);
      }}
    />
  );

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={handleDragStart}
      onDragEnd={(e) => {
        void handleDragEnd(e);
      }}
      onDragCancel={() => {
        setActiveCharacter(null);
      }}
    >
      <div className="py-1">
        {topLevel.map((character) => (
          <MainCharacter
            key={character.id}
            character={character}
            subCharacters={childrenOf(character.id)}
            isExpanded={!collapsed.has(character.id)}
            onToggle={() => {
              toggle(character.id);
            }}
            renderCharacter={renderCharacter}
          />
        ))}

        <RootDropZone
          isDraggingSubCharacter={Boolean(activeCharacter?.parent_id)}
        >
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
        </RootDropZone>
      </div>
    </DndContext>
  );
}
