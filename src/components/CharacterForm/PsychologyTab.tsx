import { useState, useEffect, useCallback } from "react";
import { useCharacterStore } from "../../stores/characterStore";
import { useProjectStore } from "../../stores/projectStore";
import { AccordionField } from "./AccordionField";

interface PsychologyTabProps {
  characterId: string;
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

const EMPTY_PROFILE: Record<string, string> = {
  externalGoal: "",
  internalNeed: "",
  fear: "",
  limitingBelief: "",
  challengeResponse: "",
  underPressure: "",
};

export function PsychologyTab({ characterId }: PsychologyTabProps) {
  const { project } = useProjectStore();
  const { profiles, updateProfile } = useCharacterStore();

  const [profileData, setProfileData] =
    useState<Record<string, string>>(EMPTY_PROFILE);
  const [openAccordion, setOpenAccordion] = useState<string | null>(null);

  // Load profile data when characterId changes
  useEffect(() => {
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
    } else {
      setProfileData(EMPTY_PROFILE);
    }
  }, [characterId, profiles]);

  // Save profile on blur
  const handleProfileSave = useCallback(async () => {
    if (!project) return;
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
      <p className="text-xs text-neutral-500 mb-4">
        Define who this character truly is. The more detail you provide, the
        better you can check for consistency later. Fields save when you click
        away.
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
  );
}
