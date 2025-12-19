import { useProjectStore } from './stores/projectStore';
import { useViewStore } from './stores/viewStore';
import { Sidebar } from './components/Sidebar';
import { Editor } from './components/Editor';
import { StatsPanel } from './components/StatsPanel';
import { HomeScreen } from './components/HomeScreen';
import { CharacterForm } from './components/CharacterForm';
import { PlotThreadForm } from './components/PlotThreadForm';
import { NoteForm } from './components/NoteForm';

function MainContent() {
  const { currentView, selectedItemId } = useViewStore();

  switch (currentView) {
    case 'character':
      return <CharacterForm characterId={selectedItemId} />;
    case 'new-character':
      return <CharacterForm isNew />;
    case 'plot-thread':
      return <PlotThreadForm plotThreadId={selectedItemId} />;
    case 'new-plot-thread':
      return <PlotThreadForm isNew />;
    case 'note':
      return <NoteForm noteId={selectedItemId} />;
    case 'new-note':
      return <NoteForm isNew />;
    case 'editor':
    default:
      return <Editor />;
  }
}

function App() {
  const { project } = useProjectStore();

  // Show home screen if no project is open
  if (!project) {
    return (
      <div className="h-screen flex flex-col">
        <HomeScreen />
      </div>
    );
  }

  // Main editor layout
  return (
    <div className="h-screen flex flex-col">
      {/* Header bar */}
      <header className="h-10 bg-neutral-800 border-b border-neutral-700 flex items-center px-4 justify-between">
        <div className="flex items-center gap-4">
          <button
            onClick={() => useProjectStore.getState().closeProject()}
            className="text-neutral-400 hover:text-neutral-200 transition-colors"
            title="Close project"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
            </svg>
          </button>
          <span className="text-sm text-neutral-400">{project.config.name}</span>
        </div>
        <div className="text-xs text-neutral-500">
          3thousand
        </div>
      </header>

      {/* Main content area */}
      <div className="flex-1 flex overflow-hidden">
        <Sidebar />
        <MainContent />
        <StatsPanel />
      </div>
    </div>
  );
}

export default App;
