import { useState, useEffect, useCallback } from "react";
import { useCharacterStore } from "../../stores/characterStore";
import { useProjectStore } from "../../stores/projectStore";
import { AccordionField } from "./AccordionField";
import type { EmotionType, CharacterVerbalPattern } from "../../types";

interface VoiceLabTabProps {
  characterId: string;
}

const EMOTIONS: {
  key: EmotionType;
  label: string;
  emoji: string;
  placeholder: string;
}[] = [
  {
    key: "angry",
    label: "Angry",
    emoji: "😠",
    placeholder:
      "Write sample dialogue showing how they speak when angry. Include their word choices, sentence structure, what they focus on, what they avoid saying...",
  },
  {
    key: "happy",
    label: "Happy",
    emoji: "😊",
    placeholder:
      "Write sample dialogue showing how they speak when happy or excited. Do they become more verbose? Use different vocabulary? Show affection differently?",
  },
  {
    key: "sad",
    label: "Sad",
    emoji: "😢",
    placeholder:
      "Write sample dialogue showing how they speak when sad or grieving. Do they withdraw? Seek comfort? Become more honest or more guarded?",
  },
  {
    key: "afraid",
    label: "Afraid",
    emoji: "😨",
    placeholder:
      "Write sample dialogue showing how they speak when afraid or anxious. How does fear affect their speech patterns? Do they ramble, go quiet, or deflect?",
  },
  {
    key: "confident",
    label: "Confident",
    emoji: "😎",
    placeholder:
      "Write sample dialogue showing how they speak when confident or in control. What changes in their voice? Their posture in the dialogue?",
  },
  {
    key: "nervous",
    label: "Nervous",
    emoji: "😰",
    placeholder:
      "Write sample dialogue showing how they speak when nervous or uncertain. Do they stammer, use fillers, overexplain, or try to mask it?",
  },
];

interface VerbalPatternItemProps {
  pattern: CharacterVerbalPattern;
  onDelete: (id: string) => Promise<void>;
}

function VerbalPatternItem({ pattern, onDelete }: VerbalPatternItemProps) {
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await onDelete(pattern.id);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="group flex items-center gap-2 py-2 px-3 bg-neutral-800 rounded text-sm">
      <span className="text-neutral-400">•</span>
      <span className="flex-1 text-neutral-200">{pattern.pattern}</span>
      <button
        onClick={() => {
          void handleDelete();
        }}
        disabled={isDeleting}
        className="p-1 text-neutral-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all"
        title="Delete pattern"
      >
        <svg
          className="w-3.5 h-3.5"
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
  );
}

export function VoiceLabTab({ characterId }: VoiceLabTabProps) {
  const { project } = useProjectStore();
  const {
    voiceSamples,
    verbalPatterns,
    updateVoiceSample,
    createVerbalPattern,
    deleteVerbalPattern,
  } = useCharacterStore();

  const [newPattern, setNewPattern] = useState("");
  const [isAddingPattern, setIsAddingPattern] = useState(false);
  const [openAccordion, setOpenAccordion] = useState<string | null>(null);

  // Local state for voice samples
  const [sampleData, setSampleData] = useState<Record<EmotionType, string>>({
    angry: "",
    happy: "",
    sad: "",
    afraid: "",
    confident: "",
    nervous: "",
  });

  const samples = voiceSamples.get(characterId) ?? [];
  const patterns = verbalPatterns.get(characterId) ?? [];

  // Load samples into local state
  useEffect(() => {
    const newData: Record<EmotionType, string> = {
      angry: "",
      happy: "",
      sad: "",
      afraid: "",
      confident: "",
      nervous: "",
    };
    for (const sample of samples) {
      if (sample.emotion in newData) {
        newData[sample.emotion] = sample.sampleText;
      }
    }
    setSampleData(newData);
  }, [samples]);

  // Save voice sample
  const handleSaveVoiceSample = useCallback(
    async (emotion: EmotionType) => {
      if (!project) return;
      try {
        await updateVoiceSample(
          project.path,
          characterId,
          emotion,
          sampleData[emotion],
        );
      } catch (err) {
        console.error("Failed to save voice sample:", err);
      }
    },
    [project, characterId, sampleData, updateVoiceSample],
  );

  const handleSampleChange = (emotion: EmotionType, value: string) => {
    setSampleData((prev) => ({ ...prev, [emotion]: value }));
  };

  const handleToggle = (id: string) => {
    setOpenAccordion((prev) => (prev === id ? null : id));
  };

  // Add new verbal pattern
  const handleAddPattern = async () => {
    if (!project || !newPattern.trim()) return;

    setIsAddingPattern(true);
    try {
      await createVerbalPattern(project.path, characterId, newPattern.trim());
      setNewPattern("");
    } catch (err) {
      console.error("Failed to add pattern:", err);
    } finally {
      setIsAddingPattern(false);
    }
  };

  // Delete verbal pattern
  const handleDeletePattern = useCallback(
    async (id: string) => {
      if (!project) return;
      try {
        await deleteVerbalPattern(project.path, id, characterId);
      } catch (err) {
        console.error("Failed to delete pattern:", err);
      }
    },
    [project, characterId, deleteVerbalPattern],
  );

  // Handle Enter key for pattern input
  const handlePatternKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleAddPattern();
    }
  };

  return (
    <div className="py-4 px-6">
      {/* Voice Samples Section */}
      <div className="mb-8">
        <h3 className="text-xs font-medium text-neutral-500 uppercase tracking-wide mb-1">
          Voice Samples
        </h3>
        <p className="text-xs text-neutral-500 mb-4">
          Write how they speak in different emotional states. Include actual
          dialogue, not just descriptions.
        </p>

        <div className="border border-neutral-800 rounded-lg overflow-hidden">
          {EMOTIONS.map((emotion) => (
            <AccordionField
              key={emotion.key}
              id={emotion.key}
              label={emotion.label}
              icon={emotion.emoji}
              placeholder={emotion.placeholder}
              value={sampleData[emotion.key]}
              onChange={(value) => {
                handleSampleChange(emotion.key, value);
              }}
              onBlur={() => {
                void handleSaveVoiceSample(emotion.key);
              }}
              isOpen={openAccordion === emotion.key}
              onToggle={handleToggle}
            />
          ))}
        </div>
      </div>

      {/* Verbal Patterns Section */}
      <div>
        <h3 className="text-xs font-medium text-neutral-500 uppercase tracking-wide mb-1">
          Verbal Patterns
        </h3>
        <p className="text-xs text-neutral-500 mb-4">
          Words, phrases, or speech habits they repeat. These help identify
          their voice.
        </p>

        {/* Existing patterns */}
        <div className="space-y-1.5 mb-3">
          {patterns.map((pattern) => (
            <VerbalPatternItem
              key={pattern.id}
              pattern={pattern}
              onDelete={handleDeletePattern}
            />
          ))}
        </div>

        {/* Add new pattern */}
        <div className="flex gap-2">
          <input
            type="text"
            value={newPattern}
            onChange={(e) => {
              setNewPattern(e.target.value);
            }}
            onKeyDown={handlePatternKeyDown}
            placeholder='e.g., "Never uses contractions when nervous"'
            className="flex-1 px-3 py-2 bg-neutral-800 border border-neutral-700 rounded text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-blue-500"
          />
          <button
            onClick={() => {
              void handleAddPattern();
            }}
            disabled={!newPattern.trim() || isAddingPattern}
            className="px-4 py-2 text-sm bg-neutral-700 hover:bg-neutral-600 disabled:bg-neutral-800 disabled:text-neutral-500 rounded transition-colors"
          >
            {isAddingPattern ? "..." : "Add"}
          </button>
        </div>

        {patterns.length === 0 && (
          <p className="mt-3 text-xs text-neutral-500 italic">
            No patterns yet. Add phrases, verbal tics, or speech habits that
            define this character's voice.
          </p>
        )}
      </div>
    </div>
  );
}
