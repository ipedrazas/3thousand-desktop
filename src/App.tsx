import { useState, useEffect } from "react";
import { useProjectStore } from "./stores/projectStore";
import { useViewStore } from "./stores/viewStore";
import { useEditorStore } from "./stores/editorStore";
import { initializeSettings, useSettingsStore } from "./stores/settingsStore";
import { initializeAuth } from "./stores/authStore";
import { CLOUD_SYNC_ENABLED } from "./lib/featureFlags";
import { useFindStore } from "./stores/findStore";
import { FindBar } from "./components/FindBar";
import { Sidebar } from "./components/Sidebar";
import { Editor } from "./components/Editor";
import { StatsPanel } from "./components/StatsPanel";
import { HomeScreen } from "./components/HomeScreen";
import { CharacterForm } from "./components/CharacterForm";
import { PlotThreadForm } from "./components/PlotThreadForm";
import { PlotGrid } from "./components/PlotGrid";
import { NoteForm } from "./components/NoteForm";
import { SharedStoryViewer } from "./components/SharedStoryViewer";
import { AppSettingsModal } from "./components/AppSettingsModal";
import { PrintModal } from "./components/PrintModal";
import { ExportModal } from "./components/ExportModal";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Toasts } from "./components/Toasts";
import splashImage from "./assets/3thousand-splash.png";

function MainContent() {
  const { currentView, selectedItemId } = useViewStore();

  switch (currentView) {
    case "character":
      return <CharacterForm characterId={selectedItemId} />;
    case "new-character":
      return <CharacterForm isNew />;
    case "plot-thread":
      return <PlotThreadForm plotThreadId={selectedItemId} />;
    case "new-plot-thread":
      return <PlotThreadForm isNew />;
    case "plot-grid":
      return <PlotGrid />;
    case "note":
      return <NoteForm noteId={selectedItemId} />;
    case "new-note":
      return <NoteForm isNew />;
    case "shared-story":
      return <SharedStoryViewer />;
    case "editor":
    default:
      return <Editor />;
  }
}

function App() {
  const { project } = useProjectStore();
  const { focusMode, toggleFocusMode } = useEditorStore();
  const { showFocusModeHint } = useSettingsStore();
  const { isOpen: isFindOpen, openFind, closeFind } = useFindStore();
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isPrintOpen, setIsPrintOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [splashFading, setSplashFading] = useState(false);

  // Initialize settings and auth on app load
  useEffect(() => {
    initializeSettings();
    if (CLOUD_SYNC_ENABLED) {
      void initializeAuth();
    }
  }, []);

  // Splash screen timer
  useEffect(() => {
    const fadeTimer = setTimeout(() => {
      setSplashFading(true);
    }, 2500);
    const hideTimer = setTimeout(() => {
      setShowSplash(false);
    }, 3000);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, []);

  // Show hint when entering focus mode
  useEffect(() => {
    if (focusMode && showFocusModeHint) {
      setShowHint(true);
      const timer = setTimeout(() => {
        setShowHint(false);
      }, 3000);
      return () => {
        clearTimeout(timer);
      };
    }
  }, [focusMode, showFocusModeHint]);

  // Keyboard shortcuts: Escape to exit focus mode, Cmd+Shift+F to enter, Cmd+F to find, Cmd+P to print
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Escape: close find bar first, then exit focus mode
      if (e.key === "Escape") {
        if (isFindOpen) {
          closeFind();
          return;
        }
        if (focusMode) {
          toggleFocusMode();
        }
      }
      // Cmd/Ctrl+Shift+F to toggle focus mode
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === "f") {
        e.preventDefault();
        toggleFocusMode();
      }
      // Cmd/Ctrl+F to open find bar (without Shift)
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key === "f") {
        e.preventDefault();
        // Pre-populate with selected text if any
        const selection = window.getSelection();
        const selectedText = selection?.toString().trim();
        // Empty selection keeps the previous query (openFind(undefined))
        if (selectedText) {
          openFind(selectedText);
        } else {
          openFind();
        }
      }
      // Cmd/Ctrl+P to open print dialog (only when project is open)
      if ((e.metaKey || e.ctrlKey) && e.key === "p" && project) {
        e.preventDefault();
        setIsPrintOpen(true);
      }
      // Cmd/Ctrl+E to open export dialog (only when project is open)
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key === "e" && project) {
        e.preventDefault();
        setIsExportOpen(true);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [focusMode, toggleFocusMode, project, isFindOpen, closeFind, openFind]);

  // Show splash screen on app load
  if (showSplash) {
    return (
      <div
        className={`h-screen w-screen bg-neutral-900 transition-opacity duration-500 ${splashFading ? "opacity-0" : "opacity-100"}`}
      >
        <img
          src={splashImage}
          alt="3thousand"
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  // Show home screen if no project is open
  if (!project) {
    return (
      <div className="h-screen flex flex-col">
        <HomeScreen
          onOpenSettings={() => {
            setIsSettingsOpen(true);
          }}
        />
        <AppSettingsModal
          isOpen={isSettingsOpen}
          onClose={() => {
            setIsSettingsOpen(false);
          }}
        />
        <Toasts />
      </div>
    );
  }

  // Main editor layout
  return (
    <div className="h-screen flex flex-col">
      {/* Header bar - hidden in focus mode */}
      {!focusMode && (
        <header className="h-10 bg-neutral-800 border-b border-neutral-700 flex items-center px-4 justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => {
                useProjectStore.getState().closeProject();
              }}
              className="text-neutral-400 hover:text-neutral-200 transition-colors"
              title="Close project"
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
                  d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
                />
              </svg>
            </button>
            <span className="text-sm text-neutral-400">
              {project.config.name}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                setIsExportOpen(true);
              }}
              className="text-neutral-400 hover:text-neutral-200 transition-colors"
              title="Export manuscript (⌘E)"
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
                  d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5 5-5M12 15V3"
                />
              </svg>
            </button>
            <button
              onClick={() => {
                setIsSettingsOpen(true);
              }}
              className="text-neutral-400 hover:text-neutral-200 transition-colors"
              title="Settings"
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
            <span className="text-xs text-neutral-500">3thousand</span>
          </div>
        </header>
      )}

      {/* Main content area */}
      <div className="flex-1 flex overflow-hidden">
        {!focusMode && <Sidebar />}
        <div className="flex-1 flex relative overflow-hidden">
          <ErrorBoundary>
            <MainContent />
          </ErrorBoundary>
          <FindBar />
        </div>
        {!focusMode && <StatsPanel />}
      </div>

      {/* Focus mode hint */}
      {focusMode && showHint && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 bg-neutral-800 text-neutral-300 px-4 py-2 rounded-lg shadow-lg text-sm animate-fade-in">
          Press{" "}
          <kbd className="px-1.5 py-0.5 bg-neutral-700 rounded text-neutral-100 font-mono text-xs mx-1">
            Esc
          </kbd>{" "}
          to exit focus mode
        </div>
      )}

      <AppSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => {
          setIsSettingsOpen(false);
        }}
      />
      <PrintModal
        isOpen={isPrintOpen}
        onClose={() => {
          setIsPrintOpen(false);
        }}
      />
      <ExportModal
        isOpen={isExportOpen}
        onClose={() => {
          setIsExportOpen(false);
        }}
      />
      <Toasts />
    </div>
  );
}

export default App;
