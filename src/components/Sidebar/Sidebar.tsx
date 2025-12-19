import { useState } from 'react';
import { useProjectStore } from '../../stores/projectStore';
import { ChapterList } from './ChapterList';
import { CharacterList } from './CharacterList';
import { PlotThreadList } from './PlotThreadList';
import { NoteList } from './NoteList';

type SidebarSection = 'manuscript' | 'characters' | 'plot' | 'notes';

interface SectionHeaderProps {
  title: string;
  isExpanded: boolean;
  onToggle: () => void;
  onAdd?: () => void;
}

function SectionHeader({ title, isExpanded, onToggle, onAdd }: SectionHeaderProps) {
  return (
    <div className="flex items-center justify-between px-3 py-2 text-xs font-semibold text-neutral-400 uppercase tracking-wider">
      <button
        onClick={onToggle}
        className="flex items-center gap-1 hover:text-neutral-200 transition-colors"
      >
        <svg
          className={`w-3 h-3 transition-transform ${isExpanded ? 'rotate-90' : ''}`}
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
      {onAdd && (
        <button
          onClick={onAdd}
          className="p-1 hover:bg-neutral-700 rounded transition-colors"
          title={`Add ${title.toLowerCase()}`}
        >
          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
        </button>
      )}
    </div>
  );
}

export function Sidebar() {
  const { project } = useProjectStore();
  const [expandedSections, setExpandedSections] = useState<Record<SidebarSection, boolean>>({
    manuscript: true,
    characters: true,
    plot: false,
    notes: false,
  });

  const toggleSection = (section: SidebarSection) => {
    setExpandedSections((prev) => ({
      ...prev,
      [section]: !prev[section],
    }));
  };

  if (!project) {
    return (
      <aside className="w-64 bg-neutral-800 border-r border-neutral-700 flex flex-col">
        <div className="p-4 text-neutral-400 text-sm">
          No project open
        </div>
      </aside>
    );
  }

  return (
    <aside className="w-64 bg-neutral-800 border-r border-neutral-700 flex flex-col overflow-hidden">
      {/* Project header */}
      <div className="p-3 border-b border-neutral-700">
        <h2 className="font-medium text-neutral-100 truncate">{project.config.name}</h2>
        <p className="text-xs text-neutral-500 truncate">{project.config.author}</p>
      </div>

      {/* Scrollable sections */}
      <div className="flex-1 overflow-y-auto scrollbar-thin">
        {/* Manuscript section */}
        <div className="border-b border-neutral-700">
          <SectionHeader
            title="Manuscript"
            isExpanded={expandedSections.manuscript}
            onToggle={() => toggleSection('manuscript')}
            onAdd={() => {
              const title = prompt('Chapter title:');
              if (title) {
                useProjectStore.getState().createChapter(title);
              }
            }}
          />
          {expandedSections.manuscript && <ChapterList />}
        </div>

        {/* Characters section */}
        <div className="border-b border-neutral-700">
          <SectionHeader
            title="Characters"
            isExpanded={expandedSections.characters}
            onToggle={() => toggleSection('characters')}
          />
          {expandedSections.characters && <CharacterList />}
        </div>

        {/* Plot section */}
        <div className="border-b border-neutral-700">
          <SectionHeader
            title="Plot"
            isExpanded={expandedSections.plot}
            onToggle={() => toggleSection('plot')}
          />
          {expandedSections.plot && <PlotThreadList />}
        </div>

        {/* Notes section */}
        <div className="border-b border-neutral-700">
          <SectionHeader
            title="Notes"
            isExpanded={expandedSections.notes}
            onToggle={() => toggleSection('notes')}
          />
          {expandedSections.notes && <NoteList />}
        </div>
      </div>
    </aside>
  );
}
