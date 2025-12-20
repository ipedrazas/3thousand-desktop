import { useState, useEffect, useRef } from 'react';
import { useEditorStore } from '../../stores/editorStore';
import { useProjectStore } from '../../stores/projectStore';
import { useStatsStore } from '../../stores/statsStore';
import { useSettingsStore } from '../../stores/settingsStore';

export function StatsPanel() {
  const { statsPanelCollapsed, toggleStatsPanel } = useSettingsStore();
  const { wordCount, typewriterMode, toggleTypewriterMode, toggleFocusMode } = useEditorStore();
  const { project, chapters } = useProjectStore();
  const { todayStats, loadTodayStats, setWords, setDailyGoal } = useStatsStore();

  // Timer state
  const [timerMinutes, setTimerMinutes] = useState(15);
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);

  // Goal editing
  const [isEditingGoal, setIsEditingGoal] = useState(false);
  const [goalInput, setGoalInput] = useState('');

  // Track session start word count to calculate words written this session
  const sessionStartRef = useRef<number | null>(null);
  const lastWordCountRef = useRef<number>(0);

  // Daily goal (from persisted stats or default)
  const dailyGoal = todayStats?.goal || 500;
  const todayWords = todayStats?.words_written || 0;

  // Calculate total word count from all chapters
  const totalWords = chapters.reduce((sum, ch) => sum + ch.word_count, 0);

  // Load today's stats when project opens
  useEffect(() => {
    if (project) {
      loadTodayStats(project.path);
    }
  }, [project]);

  // Track word count changes and persist to database
  useEffect(() => {
    if (!project || wordCount === 0) return;

    // Initialize session start on first word count
    if (sessionStartRef.current === null) {
      sessionStartRef.current = wordCount;
      lastWordCountRef.current = wordCount;
      return;
    }

    // Calculate the difference since last update
    const diff = wordCount - lastWordCountRef.current;
    lastWordCountRef.current = wordCount;

    // Only persist if there's a meaningful change (debounce small edits)
    if (Math.abs(diff) >= 1) {
      // Calculate total words written this session
      const sessionWords = Math.max(0, wordCount - (sessionStartRef.current || 0));

      // Update today's word count in database
      // We set it to the session words to avoid double counting on page reloads
      setWords(project.path, sessionWords);
    }
  }, [wordCount, project]);

  // Timer effect
  useEffect(() => {
    let interval: number | undefined;

    if (isTimerRunning) {
      interval = window.setInterval(() => {
        setTimerSeconds((s) => {
          if (s === 0) {
            if (timerMinutes === 0) {
              setIsTimerRunning(false);
              return 0;
            }
            setTimerMinutes((m) => m - 1);
            return 59;
          }
          return s - 1;
        });
      }, 1000);
    }

    return () => clearInterval(interval);
  }, [isTimerRunning, timerMinutes]);

  const formatTime = (mins: number, secs: number) => {
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const progressPercent = Math.min((todayWords / dailyGoal) * 100, 100);

  const handleGoalEdit = () => {
    setGoalInput(String(dailyGoal));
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
    if (e.key === 'Enter') {
      handleGoalSave();
    } else if (e.key === 'Escape') {
      setIsEditingGoal(false);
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
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
          </svg>
        </button>

        {/* Compact stats */}
        <div className="mt-4 flex flex-col items-center gap-3">
          <div className="text-xs text-neutral-500 writing-mode-vertical" title={`Daily: ${todayWords}/${dailyGoal}`}>
            <div
              className="w-1.5 h-16 bg-neutral-700 rounded-full overflow-hidden"
              title={`${Math.round(progressPercent)}% of daily goal`}
            >
              <div
                className={`w-full transition-all duration-300 ${
                  progressPercent >= 100 ? 'bg-green-500' : 'bg-blue-500'
                }`}
                style={{ height: `${progressPercent}%` }}
              />
            </div>
          </div>
          <span className="text-xs text-neutral-500 font-mono" title="Chapter words">{wordCount}</span>
        </div>
      </aside>
    );
  }

  // Expanded view
  return (
    <aside className="w-56 bg-neutral-800 border-l border-neutral-700 flex flex-col p-4 gap-6">
      {/* Collapse button */}
      <div className="flex justify-end -mt-1 -mr-1">
        <button
          onClick={toggleStatsPanel}
          className="p-1 text-neutral-500 hover:text-neutral-300 transition-colors"
          title="Collapse panel"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 5l7 7-7 7M5 5l7 7-7 7" />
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
                onChange={(e) => setGoalInput(e.target.value)}
                onBlur={handleGoalSave}
                onKeyDown={handleGoalKeyDown}
                className="w-20 bg-neutral-700 text-neutral-200 text-right px-1 rounded outline-none focus:ring-1 focus:ring-blue-500"
                autoFocus
              />
            ) : (
              <button
                onClick={handleGoalEdit}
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
                progressPercent >= 100 ? 'bg-green-500' : 'bg-blue-500'
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          {progressPercent >= 100 && (
            <div className="text-xs text-green-400 mt-1 text-center">
              Goal reached!
            </div>
          )}
        </div>

        {/* Current chapter */}
        <div className="flex justify-between text-sm mb-2">
          <span className="text-neutral-400">Chapter</span>
          <span className="text-neutral-200">{wordCount}</span>
        </div>

        {/* Total */}
        <div className="flex justify-between text-sm">
          <span className="text-neutral-400">Total</span>
          <span className="text-neutral-200">{totalWords.toLocaleString()}</span>
        </div>
      </div>

      {/* Timer */}
      <div>
        <h3 className="text-xs font-semibold text-neutral-400 uppercase tracking-wider mb-3">
          Timer
        </h3>
        <div className="flex items-center gap-2">
          <span className="text-2xl font-mono text-neutral-100">
            {formatTime(timerMinutes, timerSeconds)}
          </span>
          <button
            onClick={() => setIsTimerRunning(!isTimerRunning)}
            className="p-2 bg-neutral-700 hover:bg-neutral-600 rounded-full transition-colors"
          >
            {isTimerRunning ? (
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zM7 8a1 1 0 012 0v4a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v4a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
              </svg>
            ) : (
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" />
              </svg>
            )}
          </button>
          <button
            onClick={() => {
              setIsTimerRunning(false);
              setTimerMinutes(15);
              setTimerSeconds(0);
            }}
            className="p-2 text-neutral-500 hover:text-neutral-300 transition-colors"
            title="Reset timer"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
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
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5l-5-5m5 5v-4m0 4h-4" />
            </svg>
            Focus Mode
          </button>
        </div>
      </div>
    </aside>
  );
}
