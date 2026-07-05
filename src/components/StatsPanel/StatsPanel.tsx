import { useState, useEffect, useRef, useMemo } from "react";
import { appDataDir } from "@tauri-apps/api/path";
import { useEditorStore } from "../../stores/editorStore";
import { useProjectStore } from "../../stores/projectStore";
import { useStatsStore } from "../../stores/statsStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { useVersionsStore } from "../../stores/versionsStore";
import { useAuthStore } from "../../stores/authStore";
import { useSyncStore, formatLastSynced } from "../../stores/syncStore";
import { CLOUD_SYNC_ENABLED } from "../../lib/featureFlags";
import { useWikilinksStore, Backlink } from "../../stores/wikilinksStore";
import { useViewStore } from "../../stores/viewStore";
import { toHTML } from "../../lib/markdown";
import { ResizeHandle } from "../ResizeHandle";
import { ContributionsGrid } from "./ContributionsGrid";

export function StatsPanel() {
  const {
    statsPanelCollapsed,
    toggleStatsPanel,
    statsPanelWidth,
    setStatsPanelWidth,
    timerDuration,
    setTimerDuration,
    dailyWordGoal,
    contributionsGridMode,
    statsScope,
  } = useSettingsStore();
  const {
    wordCount,
    charCount,
    charCountNoSpaces,
    typewriterMode,
    toggleTypewriterMode,
    toggleFocusMode,
    currentChapterFilename,
    currentSceneFilename,
    setContent,
  } = useEditorStore();
  const { project, chapters, refreshChapters } = useProjectStore();
  const {
    todayStats,
    statsHistory,
    loadTodayStats,
    loadStatsRange,
    loadGlobalStatsRange,
    addWords,
    setDailyGoal,
  } = useStatsStore();
  const {
    versions,
    isLoading: versionsLoading,
    loadVersions,
    createVersion,
    restoreVersion,
    deleteVersion,
    clearVersions,
  } = useVersionsStore();
  const { isLoggedIn } = useAuthStore();
  const {
    isSyncing,
    lastSyncedAt,
    syncError,
    chapterSyncStatus,
    pullStories,
    clearError,
  } = useSyncStore();

  // Timer state (stored as total seconds to avoid race conditions)
  const [timerTotalSeconds, setTimerTotalSeconds] = useState(
    timerDuration * 60,
  );
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const prevTimerDurationRef = useRef(timerDuration);

  // Derived values for display
  const timerMinutes = Math.floor(timerTotalSeconds / 60);
  const timerSeconds = timerTotalSeconds % 60;

  // Goal editing
  const [isEditingGoal, setIsEditingGoal] = useState(false);
  const [goalInput, setGoalInput] = useState("");

  // Timer default duration editing (in settings header)
  const [isEditingTimer, setIsEditingTimer] = useState(false);
  const [timerInput, setTimerInput] = useState("");

  // Current timer value editing (double-click on display)
  const [isEditingCurrentTimer, setIsEditingCurrentTimer] = useState(false);
  const [currentTimerInput, setCurrentTimerInput] = useState("");

  // Versions state
  const [isSavingVersion, setIsSavingVersion] = useState(false);
  const [expandedVersionId, setExpandedVersionId] = useState<string | null>(
    null,
  );
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // Linked notes (backlinks) state
  const [linkedNotes, setLinkedNotes] = useState<Backlink[]>([]);
  const { getChapterBacklinks, getSceneBacklinks } = useWikilinksStore();
  const { showNote } = useViewStore();

  // Cloud sync state
  const isCloudProject = project?.config.is_cloud_project ?? false;
  const showCloudSync = CLOUD_SYNC_ENABLED && isLoggedIn && isCloudProject;

  // Calculate sync status counts
  const syncStatusCounts = useMemo(() => {
    const counts = { synced: 0, modified: 0, new: 0, conflict: 0 };
    chapterSyncStatus.forEach((meta) => {
      const status = meta.sync_status as keyof typeof counts;
      if (status in counts) {
        counts[status]++;
      }
    });
    return counts;
  }, [chapterSyncStatus]);

  // Track session start word count to calculate words written this session
  const sessionStartRef = useRef<number | null>(null);
  const lastWordCountRef = useRef<number>(0);

  // Daily goal (from persisted stats or settings default)
  const dailyGoal = todayStats?.goal ?? dailyWordGoal;
  const todayWords = todayStats?.words_written ?? 0;

  // Calculate total word count from all chapters
  const totalWords = chapters.reduce((sum, ch) => sum + ch.word_count, 0);

  // Load today's stats when project opens
  useEffect(() => {
    if (project) {
      void loadTodayStats(project.path);
    }
  }, [project]);

  // Load stats history for contributions grid
  useEffect(() => {
    const loadStats = async () => {
      if (statsScope === "global") {
        // Load global stats across all projects
        const dataDir = await appDataDir();
        await loadGlobalStatsRange(dataDir, 365);
      } else if (project) {
        // Load per-project stats
        await loadStatsRange(project.path, 365);
      }
    };
    void loadStats();
  }, [project, statsScope]);

  // Load versions when chapter/scene changes
  useEffect(() => {
    if (project && currentChapterFilename) {
      void loadVersions(
        project.path,
        currentChapterFilename,
        currentSceneFilename ?? null,
      );
    } else {
      clearVersions();
    }
  }, [project, currentChapterFilename, currentSceneFilename]);

  // Load linked notes (backlinks) when chapter/scene changes
  useEffect(() => {
    const loadBacklinks = async () => {
      if (!project || !currentChapterFilename) {
        setLinkedNotes([]);
        return;
      }

      try {
        let backlinks: Backlink[];
        if (currentSceneFilename) {
          backlinks = await getSceneBacklinks(
            project.path,
            currentChapterFilename,
            currentSceneFilename,
          );
        } else {
          backlinks = await getChapterBacklinks(
            project.path,
            currentChapterFilename,
          );
        }
        setLinkedNotes(backlinks);
      } catch (err) {
        console.error("Failed to load backlinks:", err);
        setLinkedNotes([]);
      }
    };

    void loadBacklinks();
  }, [
    project,
    currentChapterFilename,
    currentSceneFilename,
    getChapterBacklinks,
    getSceneBacklinks,
  ]);

  // Reset session tracking when chapter/scene changes
  useEffect(() => {
    // Reset refs so the next word count will establish a new baseline
    sessionStartRef.current = null;
    lastWordCountRef.current = 0;
  }, [currentChapterFilename, currentSceneFilename]);

  // Track word count changes and persist to database
  useEffect(() => {
    if (!project || wordCount === 0) return;

    // Initialize session start on first word count for this chapter
    if (sessionStartRef.current === null) {
      sessionStartRef.current = wordCount;
      lastWordCountRef.current = wordCount;
      return;
    }

    // Calculate the difference since last update
    const diff = wordCount - lastWordCountRef.current;

    // Only persist positive changes (new words written)
    if (diff > 0) {
      lastWordCountRef.current = wordCount;
      // Add the new words to today's total
      void addWords(project.path, diff);
    } else if (diff < 0) {
      // Words were deleted, just update the reference
      lastWordCountRef.current = wordCount;
    }
  }, [wordCount, project]);

  // Timer effect
  useEffect(() => {
    let interval: number | undefined;

    if (isTimerRunning) {
      interval = window.setInterval(() => {
        setTimerTotalSeconds((t) => {
          if (t <= 1) {
            setIsTimerRunning(false);
            return 0;
          }
          return t - 1;
        });
      }, 1000);
    }

    return () => {
      clearInterval(interval);
    };
  }, [isTimerRunning]);

  // Sync timer when default duration setting changes (only if timer is not running)
  useEffect(() => {
    if (timerDuration !== prevTimerDurationRef.current) {
      prevTimerDurationRef.current = timerDuration;
      if (!isTimerRunning) {
        setTimerTotalSeconds(timerDuration * 60);
      }
    }
  }, [timerDuration, isTimerRunning]);

  const formatTime = (mins: number, secs: number) => {
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const progressPercent = Math.min((todayWords / dailyGoal) * 100, 100);

  const handleGoalEdit = () => {
    setGoalInput(dailyGoal.toString());
    setIsEditingGoal(true);
  };

  const handleGoalSave = async () => {
    const newGoal = parseInt(goalInput, 10);
    if (project && newGoal > 0) {
      await setDailyGoal(project.path, newGoal);
    }
    setIsEditingGoal(false);
  };

  const handleGoalKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      void handleGoalSave();
    } else if (e.key === "Escape") {
      setIsEditingGoal(false);
    }
  };

  const handleTimerEdit = () => {
    setTimerInput(timerDuration.toString());
    setIsEditingTimer(true);
  };

  const handleTimerSave = () => {
    const newDuration = parseInt(timerInput, 10);
    if (newDuration > 0) {
      setTimerDuration(newDuration);
      // Reset the timer to the new duration
      setTimerTotalSeconds(newDuration * 60);
      setIsTimerRunning(false);
    }
    setIsEditingTimer(false);
  };

  const handleTimerKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      handleTimerSave();
    } else if (e.key === "Escape") {
      setIsEditingTimer(false);
    }
  };

  // Current timer editing (double-click on display)
  const handleCurrentTimerEdit = () => {
    setIsTimerRunning(false);
    setCurrentTimerInput(timerMinutes.toString());
    setIsEditingCurrentTimer(true);
  };

  const handleCurrentTimerSave = () => {
    const newMinutes = parseInt(currentTimerInput, 10);
    if (newMinutes > 0) {
      setTimerTotalSeconds(newMinutes * 60);
    }
    setIsEditingCurrentTimer(false);
  };

  const handleCurrentTimerKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      handleCurrentTimerSave();
    } else if (e.key === "Escape") {
      setIsEditingCurrentTimer(false);
    }
  };

  // Version handlers
  const handleSaveVersion = async () => {
    if (!project || !currentChapterFilename) return;
    setIsSavingVersion(true);
    try {
      await createVersion(
        project.path,
        currentChapterFilename,
        currentSceneFilename,
      );
    } catch (err) {
      console.error("Failed to save version:", err);
    } finally {
      setIsSavingVersion(false);
    }
  };

  const handleRestoreVersion = async (versionId: string) => {
    if (!project || !currentChapterFilename) return;
    try {
      const content = await restoreVersion(
        project.path,
        currentChapterFilename,
        currentSceneFilename,
        versionId,
      );
      // Update editor content
      const html = toHTML(content);
      setContent(html);
      setExpandedVersionId(null);
    } catch (err) {
      console.error("Failed to restore version:", err);
    }
  };

  const handleDeleteVersion = async (versionId: string) => {
    if (!project || !currentChapterFilename) return;
    try {
      await deleteVersion(
        project.path,
        currentChapterFilename,
        currentSceneFilename,
        versionId,
      );
      setDeleteConfirmId(null);
      setExpandedVersionId(null);
    } catch (err) {
      console.error("Failed to delete version:", err);
    }
  };

  const formatRelativeTime = (timestamp: number) => {
    const seconds = Math.floor(Date.now() / 1000) - timestamp;
    if (seconds < 60) return "just now";
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes.toString()}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours.toString()}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days.toString()}d ago`;
    const weeks = Math.floor(days / 7);
    return `${weeks.toString()}w ago`;
  };

  // Sync handler
  const handleSyncNow = async () => {
    if (!project || isSyncing) return;
    try {
      await pullStories(project.path);
      // Refresh chapters list after sync
      await refreshChapters();
    } catch (err) {
      console.error("Sync failed:", err);
    }
  };

  // Collapsed view
  if (statsPanelCollapsed) {
    return (
      <aside className="w-10 bg-neutral-800 border-l border-neutral-700 flex flex-col items-center py-4">
        <button
          onClick={toggleStatsPanel}
          className="p-2 text-neutral-400 hover:text-neutral-200 transition-colors"
          title="Expand panel"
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
              d="M11 19l-7-7 7-7m8 14l-7-7 7-7"
            />
          </svg>
        </button>

        {/* Compact stats */}
        <div className="mt-4 flex flex-col items-center gap-3">
          <div
            className="text-xs text-neutral-500 writing-mode-vertical"
            title={`Daily: ${todayWords.toString()}/${dailyGoal.toString()}`}
          >
            <div
              className="w-1.5 h-16 bg-neutral-700 rounded-full overflow-hidden"
              title={`${Math.round(progressPercent).toString()}% of daily goal`}
            >
              <div
                className={`w-full transition-all duration-300 ${
                  progressPercent >= 100 ? "bg-green-500" : "bg-blue-500"
                }`}
                style={{ height: `${progressPercent.toString()}%` }}
              />
            </div>
          </div>
          <span
            className="text-xs text-neutral-500 font-mono"
            title="Chapter words"
          >
            {wordCount}
          </span>
        </div>
      </aside>
    );
  }

  // Expanded view
  return (
    <aside
      className="relative bg-neutral-800 border-l border-neutral-700 flex flex-col p-4 gap-6 shrink-0"
      style={{ width: statsPanelWidth }}
    >
      <ResizeHandle
        side="left"
        currentWidth={statsPanelWidth}
        onResize={setStatsPanelWidth}
      />
      {/* Collapse button */}
      <div className="flex justify-end -mt-1 -mr-1">
        <button
          onClick={toggleStatsPanel}
          className="p-1 text-neutral-500 hover:text-neutral-300 transition-colors"
          title="Collapse panel"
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
              d="M13 5l7 7-7 7M5 5l7 7-7 7"
            />
          </svg>
        </button>
      </div>

      {/* Goals & Stats header */}
      <div className="-mt-4">
        <h3 className="text-xs font-semibold text-neutral-400 uppercase tracking-wider mb-3">
          Goals & Stats
        </h3>

        {/* Daily goal */}
        <div className="mb-4">
          <div className="flex justify-between text-sm mb-1">
            <span className="text-neutral-400">Daily</span>
            {isEditingGoal ? (
              <input
                type="number"
                value={goalInput}
                onChange={(e) => {
                  setGoalInput(e.target.value);
                }}
                onBlur={() => {
                  void handleGoalSave();
                }}
                onKeyDown={handleGoalKeyDown}
                className="w-20 bg-neutral-700 text-neutral-200 text-right px-1 rounded outline-none focus:ring-1 focus:ring-blue-500"
                autoFocus
              />
            ) : (
              <button
                onClick={() => {
                  handleGoalEdit();
                }}
                className="text-neutral-200 hover:text-white transition-colors"
                title="Click to edit goal"
              >
                {todayWords} / {dailyGoal}
              </button>
            )}
          </div>
          <div className="h-2 bg-neutral-700 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                progressPercent >= 100 ? "bg-green-500" : "bg-blue-500"
              }`}
              style={{ width: `${progressPercent.toString()}%` }}
            />
          </div>
          {progressPercent >= 100 && (
            <div className="text-xs text-green-400 mt-1 text-center">
              Goal reached!
            </div>
          )}
        </div>

        {/* Current chapter word count */}
        <div className="flex justify-between text-sm mb-2">
          <span className="text-neutral-400">Chapter</span>
          <span className="text-neutral-200">
            {wordCount.toLocaleString()} words
          </span>
        </div>

        {/* Character counts */}
        <div className="flex justify-between text-sm mb-2">
          <span className="text-neutral-400">Characters</span>
          <span className="text-neutral-200">{charCount.toLocaleString()}</span>
        </div>
        <div className="flex justify-between text-sm mb-2">
          <span className="text-neutral-400">Chars (no spaces)</span>
          <span className="text-neutral-200">
            {charCountNoSpaces.toLocaleString()}
          </span>
        </div>

        {/* Total */}
        <div className="flex justify-between text-sm">
          <span className="text-neutral-400">Total</span>
          <span className="text-neutral-200">
            {totalWords.toLocaleString()} words
          </span>
        </div>
      </div>

      {/* Writing Activity Grid */}
      {contributionsGridMode !== "hidden" && (
        <ContributionsGrid
          statsHistory={statsHistory}
          dailyGoal={dailyGoal}
          gridMode={contributionsGridMode}
        />
      )}

      {/* Timer */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-semibold text-neutral-400 uppercase tracking-wider">
            Timer
          </h3>
          {isEditingTimer ? (
            <div className="flex items-center gap-1">
              <input
                type="number"
                value={timerInput}
                onChange={(e) => {
                  setTimerInput(e.target.value);
                }}
                onBlur={handleTimerSave}
                onKeyDown={handleTimerKeyDown}
                className="w-12 bg-neutral-700 text-neutral-200 text-right px-1 rounded outline-none focus:ring-1 focus:ring-blue-500 text-xs"
                autoFocus
                min="1"
              />
              <span className="text-xs text-neutral-500">min</span>
            </div>
          ) : (
            <button
              onClick={() => {
                handleTimerEdit();
              }}
              className="text-xs text-neutral-500 hover:text-neutral-300 transition-colors"
              title="Click to change timer duration"
            >
              {timerDuration} min
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          {isEditingCurrentTimer ? (
            <div className="flex items-center gap-1">
              <input
                type="number"
                value={currentTimerInput}
                onChange={(e) => {
                  setCurrentTimerInput(e.target.value);
                }}
                onBlur={handleCurrentTimerSave}
                onKeyDown={handleCurrentTimerKeyDown}
                className="w-16 bg-neutral-700 text-neutral-100 text-center px-2 py-1 rounded outline-none focus:ring-1 focus:ring-blue-500 text-2xl font-mono"
                autoFocus
                min="1"
              />
              <span className="text-sm text-neutral-500">min</span>
            </div>
          ) : (
            <span
              className="text-2xl font-mono text-neutral-100 cursor-pointer hover:text-blue-400 transition-colors"
              onDoubleClick={handleCurrentTimerEdit}
              title="Double-click to set timer"
            >
              {formatTime(timerMinutes, timerSeconds)}
            </span>
          )}
          <button
            onClick={() => {
              setIsTimerRunning(!isTimerRunning);
            }}
            className="p-2 bg-neutral-700 hover:bg-neutral-600 rounded-full transition-colors"
          >
            {isTimerRunning ? (
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                <path
                  fillRule="evenodd"
                  d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zM7 8a1 1 0 012 0v4a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v4a1 1 0 102 0V8a1 1 0 00-1-1z"
                  clipRule="evenodd"
                />
              </svg>
            ) : (
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                <path
                  fillRule="evenodd"
                  d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z"
                  clipRule="evenodd"
                />
              </svg>
            )}
          </button>
          <button
            onClick={() => {
              setIsTimerRunning(false);
              setTimerTotalSeconds(timerDuration * 60);
            }}
            className="p-2 text-neutral-500 hover:text-neutral-300 transition-colors"
            title="Reset timer"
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
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
          </button>
        </div>
      </div>

      {/* Editor modes */}
      <div>
        <h3 className="text-xs font-semibold text-neutral-400 uppercase tracking-wider mb-3">
          Focus
        </h3>
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={typewriterMode}
              onChange={toggleTypewriterMode}
              className="rounded bg-neutral-700 border-neutral-600 text-blue-500 focus:ring-blue-500"
            />
            <span className="text-neutral-300">Typewriter mode</span>
          </label>
          <button
            onClick={toggleFocusMode}
            className="w-full mt-2 px-3 py-2 text-sm bg-neutral-700 hover:bg-neutral-600 text-neutral-200 rounded-lg transition-colors flex items-center justify-center gap-2"
            title="Enter distraction-free mode (Esc to exit)"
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
                d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4"
              />
            </svg>
            Focus Mode
          </button>
        </div>
      </div>

      {/* Versions */}
      {currentChapterFilename && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold text-neutral-400 uppercase tracking-wider">
              Versions
            </h3>
            <button
              onClick={() => {
                void handleSaveVersion();
              }}
              disabled={isSavingVersion}
              className="text-xs text-blue-400 hover:text-blue-300 disabled:text-neutral-500 transition-colors"
              title="Save current state as a version"
            >
              {isSavingVersion ? "Saving..." : "+ Save"}
            </button>
          </div>

          {versionsLoading ? (
            <div className="text-xs text-neutral-500">Loading...</div>
          ) : versions.length === 0 ? (
            <div className="text-xs text-neutral-500">No versions saved</div>
          ) : (
            <div className="space-y-1 max-h-48 overflow-y-auto">
              {versions.map((version) => (
                <div key={version.id}>
                  <button
                    onClick={() => {
                      setExpandedVersionId(
                        expandedVersionId === version.id ? null : version.id,
                      );
                    }}
                    className={`w-full text-left px-2 py-1.5 rounded text-xs transition-colors ${
                      expandedVersionId === version.id
                        ? "bg-neutral-700 text-neutral-100"
                        : "text-neutral-400 hover:bg-neutral-700/50 hover:text-neutral-300"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium">
                        v{version.version_number}
                      </span>
                      <span className="text-neutral-500">
                        {formatRelativeTime(version.created_at)}
                      </span>
                    </div>
                    {version.label && (
                      <div className="text-neutral-500 truncate mt-0.5">
                        {version.label}
                      </div>
                    )}
                  </button>

                  {/* Expanded version actions */}
                  {expandedVersionId === version.id && (
                    <div className="px-2 py-2 bg-neutral-700/50 rounded-b flex items-center gap-2">
                      <span className="text-xs text-neutral-500">
                        {version.word_count} words
                      </span>
                      <div className="flex-1" />
                      {deleteConfirmId === version.id ? (
                        <>
                          <button
                            onClick={() => {
                              void handleDeleteVersion(version.id);
                            }}
                            className="text-xs text-red-400 hover:text-red-300"
                          >
                            Confirm
                          </button>
                          <button
                            onClick={() => {
                              setDeleteConfirmId(null);
                            }}
                            className="text-xs text-neutral-400 hover:text-neutral-300"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            onClick={() => {
                              void handleRestoreVersion(version.id);
                            }}
                            className="text-xs text-blue-400 hover:text-blue-300"
                            title="Restore this version (current will be auto-saved)"
                          >
                            Restore
                          </button>
                          <button
                            onClick={() => {
                              setDeleteConfirmId(version.id);
                            }}
                            className="text-xs text-neutral-500 hover:text-red-400"
                            title="Delete this version"
                          >
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Linked Notes */}
      {currentChapterFilename && linkedNotes.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold text-neutral-400 uppercase tracking-wider mb-3">
            Linked Notes
          </h3>
          <div className="space-y-1 max-h-32 overflow-y-auto">
            {linkedNotes.map((link) => (
              <button
                key={`${link.noteId}-${link.displayText}`}
                onClick={() => {
                  showNote(link.noteId);
                }}
                className="flex items-center gap-2 text-xs text-neutral-400 hover:text-blue-400 transition-colors w-full text-left"
                title={`Open note: ${link.noteTitle}`}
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

      {/* Cloud Sync */}
      {showCloudSync && (
        <div>
          <h3 className="text-xs font-semibold text-neutral-400 uppercase tracking-wider mb-3">
            Cloud Sync
          </h3>

          {/* Last sync time */}
          <div className="text-xs text-neutral-500 mb-2">
            Last sync: {formatLastSynced(lastSyncedAt)}
          </div>

          {/* Sync status counts */}
          <div className="flex flex-wrap gap-2 mb-3 text-xs">
            {syncStatusCounts.synced > 0 && (
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-green-500" />
                <span className="text-neutral-400">
                  {syncStatusCounts.synced} synced
                </span>
              </span>
            )}
            {syncStatusCounts.modified > 0 && (
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-orange-500" />
                <span className="text-neutral-400">
                  {syncStatusCounts.modified} modified
                </span>
              </span>
            )}
            {syncStatusCounts.new > 0 && (
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-blue-500" />
                <span className="text-neutral-400">
                  {syncStatusCounts.new} new
                </span>
              </span>
            )}
            {syncStatusCounts.conflict > 0 && (
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-red-500" />
                <span className="text-neutral-400">
                  {syncStatusCounts.conflict} conflicts
                </span>
              </span>
            )}
          </div>

          {/* Sync error */}
          {syncError && (
            <div className="mb-2 p-2 bg-red-500/10 rounded text-xs text-red-400 flex items-center justify-between">
              <span className="truncate">{syncError}</span>
              <button
                onClick={clearError}
                className="ml-2 text-red-300 hover:text-red-200"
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
            </div>
          )}

          {/* Sync button */}
          <button
            onClick={() => {
              void handleSyncNow();
            }}
            disabled={isSyncing}
            className="w-full px-3 py-2 text-sm bg-blue-600 hover:bg-blue-500 disabled:bg-blue-600/50 disabled:cursor-not-allowed text-white rounded-lg transition-colors flex items-center justify-center gap-2"
          >
            {isSyncing ? (
              <>
                <svg
                  className="w-4 h-4 animate-spin"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  />
                </svg>
                Syncing...
              </>
            ) : (
              <>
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
                    d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                  />
                </svg>
                Sync Now
              </>
            )}
          </button>
        </div>
      )}
    </aside>
  );
}
