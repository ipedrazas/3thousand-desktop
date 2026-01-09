import { useState, useEffect, useCallback } from "react";
import { useCharacterStore } from "../../stores/characterStore";
import { useProjectStore } from "../../stores/projectStore";
import { useWikilinksStore, Backlink } from "../../stores/wikilinksStore";
import { useViewStore } from "../../stores/viewStore";
import { AccordionField } from "./AccordionField";

interface OverviewTabProps {
  name: string;
  setName: (name: string) => void;
  description: string;
  setDescription: (description: string) => void;
  color: string;
  setColor: (color: string) => void;
  colors: { value: string; name: string }[];
  characterId: string | null;
  isNew: boolean;
}

const PROFILE_FIELDS = [
  {
    id: "externalGoal",
    label: "What do they want most?",
    subtitle: "The conscious desire driving their actions (external goal)",
    placeholder:
      "Describe their primary motivation, what they actively pursue, what success looks like to them...",
  },
  {
    id: "internalNeed",
    label: "What do they truly need?",
    subtitle: "The deeper need they may not recognize (internal, often hidden)",
    placeholder:
      "What would actually make them whole or fulfilled, even if they don't realize it? This often conflicts with what they want...",
  },
  {
    id: "fear",
    label: "What are they most afraid of?",
    subtitle: "Their deepest fear or vulnerability",
    placeholder:
      "What keeps them up at night? What do they avoid at all costs? This fear often drives their flaws and mistakes...",
  },
  {
    id: "limitingBelief",
    label: "What belief holds them back?",
    subtitle: "A limiting belief about themselves or the world",
    placeholder:
      "A false belief or assumption that shapes their worldview and prevents growth. Often formed in childhood or from past trauma...",
  },
  {
    id: "challengeResponse",
    label: "How do they react when challenged?",
    subtitle: "Their typical response to confrontation or criticism",
    placeholder:
      "Do they get defensive, withdraw, attack, deflect with humor? What's their go-to defense mechanism?",
  },
  {
    id: "underPressure",
    label: "How do their actions change under pressure?",
    subtitle: "Behavior shifts when stressed or stakes are high",
    placeholder:
      "Do they become more focused or scatter? More aggressive or paralyzed? Does their true self emerge or a mask?",
  },
];

export function OverviewTab({
  name,
  setName,
  description,
  setDescription,
  color,
  setColor,
  colors,
  characterId,
  isNew,
}: OverviewTabProps) {
  const { project } = useProjectStore();
  const { profiles, updateProfile } = useCharacterStore();
  const { getCharacterBacklinks } = useWikilinksStore();
  const { showNote } = useViewStore();

  // Local state for profile fields
  const [profileData, setProfileData] = useState<Record<string, string>>({
    externalGoal: "",
    internalNeed: "",
    fear: "",
    limitingBelief: "",
    challengeResponse: "",
    underPressure: "",
  });

  // Track which accordion is open
  const [openAccordion, setOpenAccordion] = useState<string | null>(null);

  // Backlinks state
  const [backlinks, setBacklinks] = useState<Backlink[]>([]);

  // Load profile data when characterId changes
  useEffect(() => {
    if (characterId) {
      const profile = profiles.get(characterId);
      if (profile) {
        setProfileData({
          externalGoal: profile.externalGoal,
          internalNeed: profile.internalNeed,
          fear: profile.fear,
          limitingBelief: profile.limitingBelief,
          challengeResponse: profile.challengeResponse,
          underPressure: profile.underPressure,
        });
      }
    } else {
      setProfileData({
        externalGoal: "",
        internalNeed: "",
        fear: "",
        limitingBelief: "",
        challengeResponse: "",
        underPressure: "",
      });
    }
  }, [characterId, profiles]);

  // Load backlinks when characterId changes
  useEffect(() => {
    if (project && characterId && !isNew) {
      getCharacterBacklinks(project.path, characterId)
        .then(setBacklinks)
        .catch(console.error);
    } else {
      setBacklinks([]);
    }
  }, [project, characterId, isNew, getCharacterBacklinks]);

  // Save profile on blur
  const handleProfileSave = useCallback(async () => {
    if (!project || !characterId) return;

    try {
      await updateProfile(project.path, characterId, profileData);
    } catch (err) {
      console.error("Failed to save profile:", err);
    }
  }, [project, characterId, profileData, updateProfile]);

  const handleFieldChange = (fieldId: string, value: string) => {
    setProfileData((prev) => ({ ...prev, [fieldId]: value }));
  };

  const handleToggle = (id: string) => {
    setOpenAccordion((prev) => (prev === id ? null : id));
  };

  return (
    <div className="py-4 px-6">
      {/* Basics Section */}
      <div className="mb-6">
        <h3 className="text-xs font-medium text-neutral-500 uppercase tracking-wide mb-3">
          Basics
        </h3>

        {/* Color picker */}
        <div className="flex flex-wrap gap-1.5 mb-4">
          {colors.map((c) => (
            <button
              key={c.value}
              onClick={() => {
                setColor(c.value);
              }}
              className={`w-6 h-6 rounded-full transition-all ${
                color === c.value
                  ? "ring-2 ring-white ring-offset-1 ring-offset-neutral-900"
                  : "hover:scale-110"
              }`}
              style={{ backgroundColor: c.value }}
              title={c.name}
            />
          ))}
        </div>

        {/* Name input */}
        <div className="mb-4">
          <label className="block text-xs text-neutral-400 mb-1.5">Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
            }}
            placeholder="Character name"
            className="w-full px-3 py-2 bg-neutral-800 border border-neutral-700 rounded text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-blue-500"
            autoFocus
          />
        </div>

        {/* Description */}
        <div className="mb-4">
          <label className="block text-xs text-neutral-400 mb-1.5">
            Physical Description & Background
          </label>
          <textarea
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
            }}
            placeholder="Physical appearance, age, background details..."
            className="w-full min-h-[100px] px-3 py-2 bg-neutral-800 border border-neutral-700 rounded text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-blue-500 resize-none leading-relaxed"
          />
        </div>
      </div>

      {/* Psychology & Behavior Section - only show for existing characters */}
      {!isNew && characterId && (
        <div className="mb-6">
          <h3 className="text-xs font-medium text-neutral-500 uppercase tracking-wide mb-3">
            Psychology & Behavior
          </h3>
          <p className="text-xs text-neutral-500 mb-4">
            Define who this character truly is. The more detail you provide, the
            better you can check for consistency later.
          </p>

          <div className="border border-neutral-800 rounded-lg overflow-hidden">
            {PROFILE_FIELDS.map((field) => (
              <AccordionField
                key={field.id}
                id={field.id}
                label={field.label}
                subtitle={field.subtitle}
                placeholder={field.placeholder}
                value={profileData[field.id] || ""}
                onChange={(value) => {
                  handleFieldChange(field.id, value);
                }}
                onBlur={() => {
                  void handleProfileSave();
                }}
                isOpen={openAccordion === field.id}
                onToggle={handleToggle}
              />
            ))}
          </div>
        </div>
      )}

      {/* Mentioned In Notes - only show for existing characters with backlinks */}
      {!isNew && characterId && backlinks.length > 0 && (
        <div className="mb-6">
          <h3 className="text-xs font-medium text-neutral-500 uppercase tracking-wide mb-3">
            Mentioned In Notes
          </h3>
          <div className="space-y-1">
            {backlinks.map((link) => (
              <button
                key={`${link.noteId}-${link.displayText}`}
                onClick={() => {
                  showNote(link.noteId);
                }}
                className="flex items-center gap-2 text-sm text-neutral-400 hover:text-blue-400 transition-colors w-full text-left"
              >
                <svg
                  className="w-3.5 h-3.5 flex-shrink-0"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                  />
                </svg>
                <span className="truncate">{link.noteTitle}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Hint for new characters */}
      {isNew && (
        <div className="p-4 bg-neutral-800/50 border border-neutral-700 rounded-lg text-sm text-neutral-400">
          <p className="mb-2">
            Save this character to unlock additional profile sections:
          </p>
          <ul className="list-disc list-inside space-y-1 text-neutral-500">
            <li>Psychology & Behavior (wants, needs, fears, beliefs)</li>
            <li>Voice Lab (dialogue samples, speech patterns)</li>
            <li>Scenarios (behavior in key situations)</li>
          </ul>
        </div>
      )}
    </div>
  );
}
