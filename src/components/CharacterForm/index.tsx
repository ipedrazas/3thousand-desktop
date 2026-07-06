import { useState, useEffect, useCallback } from "react";
import { useCharacterStore } from "../../stores/characterStore";
import { useProjectStore } from "../../stores/projectStore";
import { useViewStore } from "../../stores/viewStore";
import { OverviewTab } from "./OverviewTab";
import { PsychologyTab } from "./PsychologyTab";
import { VoiceLabTab } from "./VoiceLabTab";
import { ScenariosTab } from "./ScenariosTab";

const COLORS = [
  { value: "#6366f1", name: "Indigo" },
  { value: "#ec4899", name: "Pink" },
  { value: "#f59e0b", name: "Amber" },
  { value: "#10b981", name: "Emerald" },
  { value: "#3b82f6", name: "Blue" },
  { value: "#8b5cf6", name: "Violet" },
  { value: "#ef4444", name: "Red" },
  { value: "#06b6d4", name: "Cyan" },
];

type CharacterTab = "overview" | "psychology" | "voice" | "scenarios";

interface CharacterFormProps {
  characterId?: string | null;
  isNew?: boolean;
}

export function CharacterForm({
  characterId,
  isNew = false,
}: CharacterFormProps) {
  const { project } = useProjectStore();
  const {
    characters,
    createCharacter,
    updateCharacter,
    deleteCharacter,
    loadProfile,
    loadVoiceSamples,
    loadVerbalPatterns,
    loadScenarios,
  } = useCharacterStore();
  const { showEditor, showCharacter } = useViewStore();

  const [activeTab, setActiveTab] = useState<CharacterTab>("overview");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState(COLORS[0].value);
  const [isSaving, setIsSaving] = useState(false);
  const [currentCharacterId, setCurrentCharacterId] = useState<string | null>(
    null,
  );

  // Load character data if editing
  useEffect(() => {
    if (characterId && !isNew) {
      const character = characters.find((c) => c.id === characterId);
      if (character) {
        setName(character.name);
        setDescription(character.description);
        setColor(character.color);
        setCurrentCharacterId(character.id);
      }
    } else {
      // Reset form for new character
      setName("");
      setDescription("");
      setColor(COLORS[characters.length % COLORS.length].value);
      setCurrentCharacterId(null);
    }
  }, [characterId, isNew, characters]);

  // Load character profile data when character is loaded
  useEffect(() => {
    if (project && currentCharacterId) {
      // Load all character data in parallel
      Promise.all([
        loadProfile(project.path, currentCharacterId),
        loadVoiceSamples(project.path, currentCharacterId),
        loadVerbalPatterns(project.path, currentCharacterId),
        loadScenarios(project.path, currentCharacterId),
      ]).catch(console.error);
    }
  }, [
    project,
    currentCharacterId,
    loadProfile,
    loadVoiceSamples,
    loadVerbalPatterns,
    loadScenarios,
  ]);

  const handleSave = useCallback(async () => {
    if (!project || !name.trim()) return;

    setIsSaving(true);
    try {
      if (isNew) {
        const newCharacter = await createCharacter(project.path, {
          name: name.trim(),
          description: description.trim(),
          color,
        });
        // Switch to editing mode with the new character (stay on character page)
        setCurrentCharacterId(newCharacter.id);
        showCharacter(newCharacter.id);
      } else if (characterId) {
        await updateCharacter(project.path, characterId, {
          name: name.trim(),
          description: description.trim(),
          color,
        });
        // Stay on the character page after saving
      }
    } catch (err) {
      console.error("Failed to save character:", err);
    } finally {
      setIsSaving(false);
    }
  }, [
    project,
    name,
    description,
    color,
    isNew,
    characterId,
    createCharacter,
    updateCharacter,
    showCharacter,
  ]);

  // Persist basics when a field loses focus, so clicking away never
  // loses edits. Only for existing characters; new ones are created
  // explicitly with the Save button.
  const handleAutoSave = useCallback(
    (overrides?: { color?: string }) => {
      if (!project || isNew || !characterId || !name.trim()) return;
      updateCharacter(project.path, characterId, {
        name: name.trim(),
        description: description.trim(),
        color: overrides?.color ?? color,
      }).catch((err: unknown) => {
        console.error("Failed to auto-save character:", err);
      });
    },
    [project, isNew, characterId, name, description, color, updateCharacter],
  );

  // Keyboard shortcut for save (CMD+S / Ctrl+S)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        void handleSave();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [handleSave]);

  const handleDelete = async () => {
    if (!project || !characterId) return;
    if (!confirm("Delete this character? This cannot be undone.")) return;

    try {
      await deleteCharacter(project.path, characterId);
      showEditor();
    } catch (err) {
      console.error("Failed to delete character:", err);
    }
  };

  // For new characters, only show overview tab until saved
  const showAllTabs = !isNew && currentCharacterId;

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-neutral-900">
      {/* Header */}
      <div className="flex-shrink-0 py-4 px-6 border-b border-neutral-800">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <button
              onClick={showEditor}
              className="text-neutral-400 hover:text-neutral-200 transition-colors"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 19l-7-7 7-7"
                />
              </svg>
            </button>
            <div className="flex items-center gap-2">
              <div
                className="w-3 h-3 rounded-full"
                style={{ backgroundColor: color }}
              />
              <span className="text-sm text-neutral-500">
                {name.trim() || (isNew ? "New Character" : "Character")}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!isNew && (
              <button
                onClick={() => {
                  void handleDelete();
                }}
                className="p-1.5 text-neutral-500 hover:text-red-400 transition-colors"
                title="Delete character"
              >
                <svg
                  className="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                  />
                </svg>
              </button>
            )}
            <button
              onClick={() => {
                void handleSave();
              }}
              disabled={!name.trim() || isSaving}
              className="px-3 py-1 text-sm bg-blue-600 hover:bg-blue-500 disabled:bg-neutral-700 disabled:text-neutral-500 rounded transition-colors"
            >
              {isSaving ? "Saving..." : "Save"}
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-neutral-700 -mb-px">
          <button
            onClick={() => {
              setActiveTab("overview");
            }}
            className={`px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "overview"
                ? "text-blue-400 border-b-2 border-blue-400"
                : "text-neutral-400 hover:text-neutral-200"
            }`}
          >
            Overview
          </button>
          <button
            onClick={() => {
              setActiveTab("psychology");
            }}
            disabled={!showAllTabs}
            className={`px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "psychology"
                ? "text-blue-400 border-b-2 border-blue-400"
                : !showAllTabs
                  ? "text-neutral-600 cursor-not-allowed"
                  : "text-neutral-400 hover:text-neutral-200"
            }`}
          >
            Psychology
          </button>
          <button
            onClick={() => {
              setActiveTab("voice");
            }}
            disabled={!showAllTabs}
            className={`px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "voice"
                ? "text-blue-400 border-b-2 border-blue-400"
                : !showAllTabs
                  ? "text-neutral-600 cursor-not-allowed"
                  : "text-neutral-400 hover:text-neutral-200"
            }`}
          >
            Voice Lab
          </button>
          <button
            onClick={() => {
              setActiveTab("scenarios");
            }}
            disabled={!showAllTabs}
            className={`px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "scenarios"
                ? "text-blue-400 border-b-2 border-blue-400"
                : !showAllTabs
                  ? "text-neutral-600 cursor-not-allowed"
                  : "text-neutral-400 hover:text-neutral-200"
            }`}
          >
            Scenarios
          </button>
        </div>
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto">
        {activeTab === "overview" && (
          <OverviewTab
            name={name}
            setName={setName}
            description={description}
            setDescription={setDescription}
            color={color}
            setColor={setColor}
            colors={COLORS}
            characterId={currentCharacterId}
            isNew={isNew}
            onAutoSave={handleAutoSave}
          />
        )}
        {activeTab === "psychology" && currentCharacterId && (
          <PsychologyTab characterId={currentCharacterId} />
        )}
        {activeTab === "voice" && currentCharacterId && (
          <VoiceLabTab characterId={currentCharacterId} />
        )}
        {activeTab === "scenarios" && currentCharacterId && (
          <ScenariosTab characterId={currentCharacterId} />
        )}
      </div>
    </div>
  );
}
