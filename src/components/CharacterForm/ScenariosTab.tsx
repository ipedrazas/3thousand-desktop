import { useState, useEffect, useCallback } from "react";
import { useCharacterStore } from "../../stores/characterStore";
import { useProjectStore } from "../../stores/projectStore";
import { AccordionField } from "./AccordionField";

interface ScenariosTabProps {
  characterId: string;
}

// Default scenario descriptions (match the Rust backend)
const DEFAULT_SCENARIO_INFO: Record<
  string,
  { subtitle: string; placeholder: string }
> = {
  criticism: {
    subtitle: "Someone criticizes their work in front of others",
    placeholder:
      "Describe how they react when publicly criticized. Do they defend themselves? Go quiet? Lash out? What do they do after, when alone?",
  },
  betrayal: {
    subtitle: "They discover someone they trusted has lied to them",
    placeholder:
      "Describe their reaction to betrayal. Do they confront immediately? Plot revenge? Withdraw? How does this affect their trust going forward?",
  },
  success: {
    subtitle: "They achieve something they didn't expect",
    placeholder:
      "Describe how they handle unexpected success. Are they suspicious? Elated? Do they share it or keep it private? Does imposter syndrome kick in?",
  },
  dilemma: {
    subtitle: "They must choose between two values they hold dear",
    placeholder:
      "Describe how they handle being forced to choose between two things they care about. What's their decision-making process? Do they agonize or act?",
  },
  vulnerability: {
    subtitle: "Someone sees them at their weakest moment",
    placeholder:
      "Describe their reaction when someone witnesses their vulnerability. Do they push away? Let them in? Pretend nothing happened? Feel shame or relief?",
  },
  power_shift: {
    subtitle: "They suddenly gain or lose significant power/status",
    placeholder:
      "Describe how they handle a sudden change in power or status. Does success change them? How do they cope with loss of status?",
  },
};

export function ScenariosTab({ characterId }: ScenariosTabProps) {
  const { project } = useProjectStore();
  const { scenarios, updateScenario, createCustomScenario, deleteScenario } =
    useCharacterStore();

  const [newScenarioTitle, setNewScenarioTitle] = useState("");
  const [isAddingScenario, setIsAddingScenario] = useState(false);
  const [openAccordion, setOpenAccordion] = useState<string | null>(null);

  // Local state for scenario responses
  const [responseData, setResponseData] = useState<Record<string, string>>({});

  const characterScenarios = scenarios.get(characterId) ?? [];
  const defaultScenarios = characterScenarios.filter(
    (s) => s.scenarioType === "default",
  );
  const customScenarios = characterScenarios.filter(
    (s) => s.scenarioType === "custom",
  );

  // Load responses into local state
  useEffect(() => {
    const newData: Record<string, string> = {};
    for (const scenario of characterScenarios) {
      newData[scenario.id] = scenario.response;
    }
    setResponseData(newData);
  }, [characterScenarios]);

  // Save scenario response
  const handleSaveScenario = useCallback(
    async (id: string) => {
      if (!project) return;
      try {
        await updateScenario(
          project.path,
          id,
          responseData[id] ?? "",
          characterId,
        );
      } catch (err) {
        console.error("Failed to save scenario:", err);
      }
    },
    [project, characterId, responseData, updateScenario],
  );

  const handleResponseChange = (id: string, value: string) => {
    setResponseData((prev) => ({ ...prev, [id]: value }));
  };

  const handleToggle = (id: string) => {
    setOpenAccordion((prev) => (prev === id ? null : id));
  };

  // Add custom scenario
  const handleAddScenario = async () => {
    if (!project || !newScenarioTitle.trim()) return;

    setIsAddingScenario(true);
    try {
      await createCustomScenario(
        project.path,
        characterId,
        newScenarioTitle.trim(),
      );
      setNewScenarioTitle("");
    } catch (err) {
      console.error("Failed to add scenario:", err);
    } finally {
      setIsAddingScenario(false);
    }
  };

  // Delete custom scenario
  const handleDeleteScenario = useCallback(
    async (id: string) => {
      if (!project) return;
      if (!confirm("Delete this custom scenario?")) return;
      try {
        await deleteScenario(project.path, id, characterId);
        // Close accordion if this one was open
        if (openAccordion === id) {
          setOpenAccordion(null);
        }
      } catch (err) {
        console.error("Failed to delete scenario:", err);
      }
    },
    [project, characterId, deleteScenario, openAccordion],
  );

  // Handle Enter key for scenario input
  const handleScenarioKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleAddScenario();
    }
  };

  return (
    <div className="py-4 px-6">
      {/* Default Scenarios Section */}
      <div className="mb-8">
        <h3 className="text-xs font-medium text-neutral-500 uppercase tracking-wide mb-1">
          Key Situations
        </h3>
        <p className="text-xs text-neutral-500 mb-4">
          How does this character respond in these universal scenarios? The more
          detail, the better for consistency checks.
        </p>

        {defaultScenarios.length > 0 ? (
          <div className="border border-neutral-800 rounded-lg overflow-hidden">
            {defaultScenarios.map((scenario) => {
              const info = DEFAULT_SCENARIO_INFO[scenario.scenarioKey ?? ""];
              return (
                <AccordionField
                  key={scenario.id}
                  id={scenario.id}
                  label={scenario.scenarioTitle}
                  subtitle={
                    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
                    info?.subtitle
                  }
                  placeholder={
                    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
                    info?.placeholder ??
                    "Describe how they would react in this situation..."
                  }
                  value={responseData[scenario.id] ?? ""}
                  onChange={(value) => {
                    handleResponseChange(scenario.id, value);
                  }}
                  onBlur={() => {
                    void handleSaveScenario(scenario.id);
                  }}
                  isOpen={openAccordion === scenario.id}
                  onToggle={handleToggle}
                />
              );
            })}
          </div>
        ) : (
          <p className="text-sm text-neutral-500 italic">
            Loading scenarios...
          </p>
        )}
      </div>

      {/* Custom Scenarios Section */}
      <div>
        <h3 className="text-xs font-medium text-neutral-500 uppercase tracking-wide mb-1">
          Custom Scenarios
        </h3>
        <p className="text-xs text-neutral-500 mb-4">
          Add story-specific situations to explore their behavior in contexts
          unique to your narrative.
        </p>

        {/* Existing custom scenarios */}
        {customScenarios.length > 0 && (
          <div className="border border-neutral-800 rounded-lg overflow-hidden mb-4">
            {customScenarios.map((scenario) => (
              <div key={scenario.id} className="relative">
                <AccordionField
                  id={scenario.id}
                  label={scenario.scenarioTitle}
                  placeholder="Describe how they would react in this situation..."
                  value={responseData[scenario.id] ?? ""}
                  onChange={(value) => {
                    handleResponseChange(scenario.id, value);
                  }}
                  onBlur={() => {
                    void handleSaveScenario(scenario.id);
                  }}
                  isOpen={openAccordion === scenario.id}
                  onToggle={handleToggle}
                />
                {/* Delete button for custom scenarios */}
                <button
                  onClick={() => {
                    void handleDeleteScenario(scenario.id);
                  }}
                  className="absolute top-3 right-10 p-1 text-neutral-500 hover:text-red-400 transition-colors z-10"
                  title="Delete scenario"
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
              </div>
            ))}
          </div>
        )}

        {/* Add new scenario */}
        <div className="flex gap-2">
          <input
            type="text"
            value={newScenarioTitle}
            onChange={(e) => {
              setNewScenarioTitle(e.target.value);
            }}
            onKeyDown={handleScenarioKeyDown}
            placeholder='e.g., "Meeting their ex unexpectedly"'
            className="flex-1 px-3 py-2 bg-neutral-800 border border-neutral-700 rounded text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-blue-500"
          />
          <button
            onClick={() => {
              void handleAddScenario();
            }}
            disabled={!newScenarioTitle.trim() || isAddingScenario}
            className="px-4 py-2 text-sm bg-neutral-700 hover:bg-neutral-600 disabled:bg-neutral-800 disabled:text-neutral-500 rounded transition-colors"
          >
            {isAddingScenario ? "..." : "Add"}
          </button>
        </div>

        {customScenarios.length === 0 && (
          <p className="mt-3 text-xs text-neutral-500 italic">
            No custom scenarios yet. Add situations specific to your story to
            explore this character's behavior.
          </p>
        )}
      </div>
    </div>
  );
}
