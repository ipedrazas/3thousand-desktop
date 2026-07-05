import { useState, useRef, useEffect } from "react";
import { useProjectStore } from "../../stores/projectStore";
import { useAuthStore } from "../../stores/authStore";
import { CLOUD_SYNC_ENABLED } from "../../lib/featureFlags";
import { useSettingsStore } from "../../stores/settingsStore";
import { ResizeHandle } from "../ResizeHandle";
import { ChapterList } from "./ChapterList";
import { CharacterList } from "./CharacterList";
import { PlotThreadList } from "./PlotThreadList";
import { NoteList } from "./NoteList";
import { SharedStoriesList } from "./SharedStoriesList";
import { AddChapterModal } from "./AddChapterModal";
import { ProjectSettingsModal } from "./ProjectSettingsModal";

type SidebarSection = "manuscript" | "characters" | "plot" | "notes" | "shared";

interface SectionHeaderProps {
  title: string;
  isExpanded: boolean;
  onToggle: () => void;
  onAdd?: () => void;
  onDoubleClick?: () => void;
  isEditing?: boolean;
  editValue?: string;
  onEditChange?: (value: string) => void;
  onEditSave?: () => void;
  onEditCancel?: () => void;
}

function SectionHeader({
  title,
  isExpanded,
  onToggle,
  onAdd,
  onDoubleClick,
  isEditing,
  editValue,
  onEditChange,
  onEditSave,
  onEditCancel,
}: SectionHeaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      onEditSave?.();
    } else if (e.key === "Escape") {
      onEditCancel?.();
    }
  };

  return (
    <div className="flex items-center justify-between px-3 py-2 text-xs font-semibold text-neutral-400 uppercase tracking-wider">
      {isEditing ? (
        <input
          ref={inputRef}
          type="text"
          value={editValue}
          onChange={(e) => onEditChange?.(e.target.value)}
          onBlur={onEditSave}
          onKeyDown={handleKeyDown}
          className="flex-1 bg-neutral-900 border border-neutral-600 rounded px-1 py-0.5 text-xs text-neutral-100 uppercase tracking-wider focus:outline-none focus:border-blue-500"
        />
      ) : (
        <button
          onClick={onToggle}
          onDoubleClick={onDoubleClick}
          className="flex items-center gap-1 hover:text-neutral-200 transition-colors"
        >
          <svg
            className={`w-3 h-3 transition-transform ${isExpanded ? "rotate-90" : ""}`}
            fill="currentColor"
            viewBox="0 0 20 20"
          >
            <path
              fillRule="evenodd"
              d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z"
              clipRule="evenodd"
            />
          </svg>
          {title}
        </button>
      )}
      {onAdd && !isEditing && (
        <button
          onClick={onAdd}
          className="p-1 hover:bg-neutral-700 rounded transition-colors"
          title={`Add ${title.toLowerCase()}`}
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
              d="M12 4v16m8-8H4"
            />
          </svg>
        </button>
      )}
    </div>
  );
}

export function Sidebar() {
  const { project, createChapter, updateProjectConfig } = useProjectStore();
  const { isLoggedIn } = useAuthStore();
  const { sidebarWidth, setSidebarWidth } = useSettingsStore();
  const [expandedSections, setExpandedSections] = useState<
    Record<SidebarSection, boolean>
  >({
    manuscript: true,
    characters: true,
    plot: false,
    notes: false,
    shared: true,
  });
  const [isAddChapterOpen, setIsAddChapterOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isEditingManuscriptLabel, setIsEditingManuscriptLabel] =
    useState(false);
  const [manuscriptLabelValue, setManuscriptLabelValue] = useState("");

  const toggleSection = (section: SidebarSection) => {
    setExpandedSections((prev) => ({
      ...prev,
      [section]: !prev[section],
    }));
  };

  const handleManuscriptLabelDoubleClick = () => {
    setManuscriptLabelValue(project?.config.manuscript_label ?? "Manuscript");
    setIsEditingManuscriptLabel(true);
  };

  const handleManuscriptLabelSave = async () => {
    if (manuscriptLabelValue.trim()) {
      await updateProjectConfig({
        manuscript_label: manuscriptLabelValue.trim(),
      });
    }
    setIsEditingManuscriptLabel(false);
  };

  const handleManuscriptLabelCancel = () => {
    setIsEditingManuscriptLabel(false);
    setManuscriptLabelValue("");
  };

  if (!project) {
    return (
      <aside
        className="relative bg-neutral-800 border-r border-neutral-700 flex flex-col shrink-0"
        style={{ width: sidebarWidth }}
      >
        <div className="p-4 text-neutral-400 text-sm">No project open</div>
        <ResizeHandle
          side="right"
          currentWidth={sidebarWidth}
          onResize={setSidebarWidth}
        />
      </aside>
    );
  }

  const manuscriptLabel = project.config.manuscript_label ?? "Manuscript";

  return (
    <aside
      className="relative bg-neutral-800 border-r border-neutral-700 flex flex-col overflow-hidden shrink-0"
      style={{ width: sidebarWidth }}
    >
      {/* Project header */}
      <div className="p-3 border-b border-neutral-700 flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <h2 className="font-medium text-neutral-100 truncate">
            {project.config.name}
          </h2>
          <p className="text-xs text-neutral-500 truncate">
            {project.config.author}
          </p>
        </div>
        <button
          onClick={() => {
            setIsSettingsOpen(true);
          }}
          className="p-1.5 hover:bg-neutral-700 rounded transition-colors text-neutral-400 hover:text-neutral-200"
          title="Project settings"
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
              d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
            />
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
            />
          </svg>
        </button>
      </div>

      {/* Scrollable sections */}
      <div className="flex-1 overflow-y-auto scrollbar-thin">
        {/* Manuscript section */}
        <div className="border-b border-neutral-700">
          <SectionHeader
            title={manuscriptLabel}
            isExpanded={expandedSections.manuscript}
            onToggle={() => {
              toggleSection("manuscript");
            }}
            onAdd={() => {
              setIsAddChapterOpen(true);
            }}
            onDoubleClick={handleManuscriptLabelDoubleClick}
            isEditing={isEditingManuscriptLabel}
            editValue={manuscriptLabelValue}
            onEditChange={setManuscriptLabelValue}
            onEditSave={() => {
              void handleManuscriptLabelSave();
            }}
            onEditCancel={handleManuscriptLabelCancel}
          />
          {expandedSections.manuscript && <ChapterList />}
        </div>

        {/* Characters section */}
        <div className="border-b border-neutral-700">
          <SectionHeader
            title="Characters"
            isExpanded={expandedSections.characters}
            onToggle={() => {
              toggleSection("characters");
            }}
          />
          {expandedSections.characters && <CharacterList />}
        </div>

        {/* Plot section */}
        <div className="border-b border-neutral-700">
          <SectionHeader
            title="Plot"
            isExpanded={expandedSections.plot}
            onToggle={() => {
              toggleSection("plot");
            }}
          />
          {expandedSections.plot && <PlotThreadList />}
        </div>

        {/* Notes section */}
        <div className="border-b border-neutral-700">
          <SectionHeader
            title="Notes"
            isExpanded={expandedSections.notes}
            onToggle={() => {
              toggleSection("notes");
            }}
          />
          {expandedSections.notes && <NoteList />}
        </div>

        {/* Shared stories section - only for cloud projects */}
        {CLOUD_SYNC_ENABLED &&
          isLoggedIn &&
          project.config.is_cloud_project && (
            <div className="border-b border-neutral-700">
              <SectionHeader
                title="Shared with me"
                isExpanded={expandedSections.shared}
                onToggle={() => {
                  toggleSection("shared");
                }}
              />
              {expandedSections.shared && <SharedStoriesList />}
            </div>
          )}
      </div>

      <AddChapterModal
        isOpen={isAddChapterOpen}
        onClose={() => {
          setIsAddChapterOpen(false);
        }}
        onSubmit={(title) => {
          void createChapter(title);
        }}
      />

      <ProjectSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => {
          setIsSettingsOpen(false);
        }}
        config={project.config}
        onSave={updateProjectConfig}
      />

      <ResizeHandle
        side="right"
        currentWidth={sidebarWidth}
        onResize={setSidebarWidth}
      />
    </aside>
  );
}
