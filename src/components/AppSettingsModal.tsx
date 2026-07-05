import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  useSettingsStore,
  type Theme,
  type FontFamily,
  type EditorMode,
  type ContributionsGridMode,
  type StatsScope,
} from "../stores/settingsStore";
import { useAuthStore } from "../stores/authStore";
import { CLOUD_SYNC_ENABLED } from "../lib/featureFlags";

interface AppInfo {
  version: string;
  build_date: string;
  git_sha: string;
}

interface AppSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type SettingsTab =
  | "general"
  | "defaults"
  | "appearance"
  | "shortcuts"
  | "account"
  | "about";

export function AppSettingsModal({ isOpen, onClose }: AppSettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>("general");
  const {
    defaultAuthor,
    editorMode,
    theme,
    fontSize,
    fontFamily,
    showFocusModeHint,
    timerDuration,
    dailyWordGoal,
    contributionsGridMode,
    statsScope,
    setDefaultAuthor,
    setEditorMode,
    setTheme,
    setFontSize,
    setFontFamily,
    setShowFocusModeHint,
    setTimerDuration,
    setDailyWordGoal,
    setContributionsGridMode,
    setStatsScope,
  } = useSettingsStore();

  const { isLoggedIn, user, logout } = useAuthStore();

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
      onClick={onClose}
      onKeyDown={handleKeyDown}
    >
      <div
        className="bg-neutral-800 dark:bg-neutral-800 light:bg-white rounded-lg shadow-xl border border-neutral-700 w-[680px] max-h-[80vh] flex flex-col"
        onClick={(e) => {
          e.stopPropagation();
        }}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-neutral-700 flex items-center justify-between">
          <h2 className="text-base font-medium text-neutral-100">Settings</h2>
          <button
            onClick={onClose}
            className="text-neutral-400 hover:text-neutral-200 transition-colors"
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
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-neutral-700">
          <button
            onClick={() => {
              setActiveTab("general");
            }}
            className={`px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "general"
                ? "text-blue-400 border-b-2 border-blue-400"
                : "text-neutral-400 hover:text-neutral-200"
            }`}
          >
            General
          </button>
          <button
            onClick={() => {
              setActiveTab("defaults");
            }}
            className={`px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "defaults"
                ? "text-blue-400 border-b-2 border-blue-400"
                : "text-neutral-400 hover:text-neutral-200"
            }`}
          >
            Defaults
          </button>
          <button
            onClick={() => {
              setActiveTab("appearance");
            }}
            className={`px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "appearance"
                ? "text-blue-400 border-b-2 border-blue-400"
                : "text-neutral-400 hover:text-neutral-200"
            }`}
          >
            Appearance
          </button>
          <button
            onClick={() => {
              setActiveTab("shortcuts");
            }}
            className={`px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "shortcuts"
                ? "text-blue-400 border-b-2 border-blue-400"
                : "text-neutral-400 hover:text-neutral-200"
            }`}
          >
            Shortcuts
          </button>
          {CLOUD_SYNC_ENABLED && (
            <button
              onClick={() => {
                setActiveTab("account");
              }}
              className={`px-4 py-2 text-sm font-medium transition-colors ${
                activeTab === "account"
                  ? "text-blue-400 border-b-2 border-blue-400"
                  : "text-neutral-400 hover:text-neutral-200"
              }`}
            >
              Account
            </button>
          )}
          <button
            onClick={() => {
              setActiveTab("about");
            }}
            className={`px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "about"
                ? "text-blue-400 border-b-2 border-blue-400"
                : "text-neutral-400 hover:text-neutral-200"
            }`}
          >
            About
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4">
          {activeTab === "general" && (
            <GeneralSettings
              defaultAuthor={defaultAuthor}
              editorMode={editorMode}
              showFocusModeHint={showFocusModeHint}
              onDefaultAuthorChange={setDefaultAuthor}
              onEditorModeChange={setEditorMode}
              onShowFocusModeHintChange={setShowFocusModeHint}
            />
          )}
          {activeTab === "defaults" && (
            <DefaultsSettings
              timerDuration={timerDuration}
              dailyWordGoal={dailyWordGoal}
              contributionsGridMode={contributionsGridMode}
              statsScope={statsScope}
              onTimerDurationChange={setTimerDuration}
              onDailyWordGoalChange={setDailyWordGoal}
              onContributionsGridModeChange={setContributionsGridMode}
              onStatsScopeChange={setStatsScope}
            />
          )}
          {activeTab === "appearance" && (
            <AppearanceSettings
              theme={theme}
              fontSize={fontSize}
              fontFamily={fontFamily}
              onThemeChange={setTheme}
              onFontSizeChange={setFontSize}
              onFontFamilyChange={setFontFamily}
            />
          )}
          {activeTab === "shortcuts" && <ShortcutsSettings />}
          {CLOUD_SYNC_ENABLED && activeTab === "account" && (
            <AccountSettings
              isLoggedIn={isLoggedIn}
              user={user}
              onLogout={logout}
            />
          )}
          {activeTab === "about" && <AboutSettings />}
        </div>
      </div>
    </div>
  );
}

interface GeneralSettingsProps {
  defaultAuthor: string;
  editorMode: EditorMode;
  showFocusModeHint: boolean;
  onDefaultAuthorChange: (author: string) => void;
  onEditorModeChange: (mode: EditorMode) => void;
  onShowFocusModeHintChange: (show: boolean) => void;
}

function GeneralSettings({
  defaultAuthor,
  editorMode,
  showFocusModeHint,
  onDefaultAuthorChange,
  onEditorModeChange,
  onShowFocusModeHintChange,
}: GeneralSettingsProps) {
  const [author, setAuthor] = useState(defaultAuthor);

  useEffect(() => {
    setAuthor(defaultAuthor);
  }, [defaultAuthor]);

  const handleBlur = () => {
    onDefaultAuthorChange(author);
  };

  const editorModes: {
    value: EditorMode;
    label: string;
    description: string;
  }[] = [
    {
      value: "wysiwyg",
      label: "Rich Text",
      description:
        "No markdown syntax visible. Best for non-technical writers.",
    },
    {
      value: "obsidian",
      label: "Hybrid",
      description: "Show syntax while editing, render on blur. Like Obsidian.",
    },
    {
      value: "split",
      label: "Split View",
      description: "Markdown on left, preview on right. For power users.",
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <label className="block text-sm font-medium text-neutral-200 mb-2">
          Default Author
        </label>
        <input
          type="text"
          value={author}
          onChange={(e) => {
            setAuthor(e.target.value);
          }}
          onBlur={handleBlur}
          placeholder="Your name"
          className="w-full px-3 py-2 bg-neutral-900 border border-neutral-600 rounded text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-blue-500"
        />
        <p className="text-xs text-neutral-500 mt-1">
          This name will be pre-filled when creating new projects
        </p>
      </div>

      <div>
        <label className="block text-sm font-medium text-neutral-200 mb-2">
          Editor Mode
        </label>
        <div className="space-y-2">
          {editorModes.map((mode) => (
            <label
              key={mode.value}
              className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                editorMode === mode.value
                  ? "border-blue-500 bg-blue-500/10"
                  : "border-neutral-700 hover:border-neutral-600"
              }`}
            >
              <input
                type="radio"
                name="editorMode"
                value={mode.value}
                checked={editorMode === mode.value}
                onChange={() => {
                  onEditorModeChange(mode.value);
                }}
                className="mt-0.5 text-blue-500 focus:ring-blue-500 bg-neutral-700 border-neutral-600"
              />
              <div>
                <span
                  className={`text-sm font-medium ${editorMode === mode.value ? "text-blue-400" : "text-neutral-200"}`}
                >
                  {mode.label}
                </span>
                <p className="text-xs text-neutral-500 mt-0.5">
                  {mode.description}
                </p>
              </div>
            </label>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-neutral-200 mb-2">
          Focus Mode
        </label>
        <label className="flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={showFocusModeHint}
            onChange={(e) => {
              onShowFocusModeHintChange(e.target.checked);
            }}
            className="rounded bg-neutral-700 border-neutral-600 text-blue-500 focus:ring-blue-500"
          />
          <span className="text-sm text-neutral-300">
            Show exit hint when entering focus mode
          </span>
        </label>
      </div>
    </div>
  );
}

interface DefaultsSettingsProps {
  timerDuration: number;
  dailyWordGoal: number;
  contributionsGridMode: ContributionsGridMode;
  statsScope: StatsScope;
  onTimerDurationChange: (minutes: number) => void;
  onDailyWordGoalChange: (words: number) => void;
  onContributionsGridModeChange: (mode: ContributionsGridMode) => void;
  onStatsScopeChange: (scope: StatsScope) => void;
}

function DefaultsSettings({
  timerDuration,
  dailyWordGoal,
  contributionsGridMode,
  statsScope,
  onTimerDurationChange,
  onDailyWordGoalChange,
  onContributionsGridModeChange,
  onStatsScopeChange,
}: DefaultsSettingsProps) {
  const [timer, setTimer] = useState(String(timerDuration));
  const [wordGoal, setWordGoal] = useState(String(dailyWordGoal));

  useEffect(() => {
    setTimer(String(timerDuration));
  }, [timerDuration]);

  useEffect(() => {
    setWordGoal(String(dailyWordGoal));
  }, [dailyWordGoal]);

  const handleTimerBlur = () => {
    const value = parseInt(timer, 10);
    if (value > 0) {
      onTimerDurationChange(value);
    } else {
      setTimer(String(timerDuration));
    }
  };

  const handleWordGoalBlur = () => {
    const value = parseInt(wordGoal, 10);
    if (value > 0) {
      onDailyWordGoalChange(value);
    } else {
      setWordGoal(String(dailyWordGoal));
    }
  };

  const gridModes: {
    value: ContributionsGridMode;
    label: string;
    description: string;
  }[] = [
    {
      value: "january",
      label: "January 1st",
      description: "Grid starts from January 1 of the current year",
    },
    {
      value: "rolling",
      label: "Rolling Year",
      description: "Shows the last 365 days from today",
    },
    {
      value: "hidden",
      label: "Hidden",
      description: "Hide the writing activity grid",
    },
  ];

  const statsScopes: {
    value: StatsScope;
    label: string;
    description: string;
  }[] = [
    {
      value: "project",
      label: "Per Project",
      description: "Show stats for the current project only",
    },
    {
      value: "global",
      label: "Global",
      description: "Show combined stats across all projects",
    },
  ];

  return (
    <div className="space-y-6">
      <p className="text-sm text-neutral-400">
        Default values for new writing sessions. These can be overridden
        per-project.
      </p>

      <div>
        <label className="block text-sm font-medium text-neutral-200 mb-2">
          Timer Duration
        </label>
        <div className="flex items-center gap-2">
          <input
            type="number"
            value={timer}
            onChange={(e) => {
              setTimer(e.target.value);
            }}
            onBlur={handleTimerBlur}
            min="1"
            max="120"
            className="w-20 px-3 py-2 bg-neutral-900 border border-neutral-600 rounded text-sm text-neutral-100 focus:outline-none focus:border-blue-500"
          />
          <span className="text-sm text-neutral-400">minutes</span>
        </div>
        <p className="text-xs text-neutral-500 mt-1">
          Default duration for writing session timers (1-120 minutes)
        </p>
      </div>

      <div>
        <label className="block text-sm font-medium text-neutral-200 mb-2">
          Daily Word Goal
        </label>
        <div className="flex items-center gap-2">
          <input
            type="number"
            value={wordGoal}
            onChange={(e) => {
              setWordGoal(e.target.value);
            }}
            onBlur={handleWordGoalBlur}
            min="1"
            className="w-24 px-3 py-2 bg-neutral-900 border border-neutral-600 rounded text-sm text-neutral-100 focus:outline-none focus:border-blue-500"
          />
          <span className="text-sm text-neutral-400">words</span>
        </div>
        <p className="text-xs text-neutral-500 mt-1">
          Your daily writing target for new projects
        </p>
      </div>

      {/* Writing Activity Grid Mode */}
      <div>
        <label className="block text-sm font-medium text-neutral-200 mb-2">
          Writing Activity Grid
        </label>
        <div className="space-y-2">
          {gridModes.map((mode) => (
            <label
              key={mode.value}
              className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                contributionsGridMode === mode.value
                  ? "border-blue-500 bg-blue-500/10"
                  : "border-neutral-700 hover:border-neutral-600"
              }`}
            >
              <input
                type="radio"
                name="gridMode"
                value={mode.value}
                checked={contributionsGridMode === mode.value}
                onChange={() => {
                  onContributionsGridModeChange(mode.value);
                }}
                className="mt-0.5 text-blue-500 focus:ring-blue-500 bg-neutral-700 border-neutral-600"
              />
              <div>
                <span
                  className={`text-sm font-medium ${
                    contributionsGridMode === mode.value
                      ? "text-blue-400"
                      : "text-neutral-200"
                  }`}
                >
                  {mode.label}
                </span>
                <p className="text-xs text-neutral-500 mt-0.5">
                  {mode.description}
                </p>
              </div>
            </label>
          ))}
        </div>
      </div>

      {/* Stats Scope */}
      <div>
        <label className="block text-sm font-medium text-neutral-200 mb-2">
          Stats Scope
        </label>
        <div className="space-y-2">
          {statsScopes.map((scope) => (
            <label
              key={scope.value}
              className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                statsScope === scope.value
                  ? "border-blue-500 bg-blue-500/10"
                  : "border-neutral-700 hover:border-neutral-600"
              }`}
            >
              <input
                type="radio"
                name="statsScope"
                value={scope.value}
                checked={statsScope === scope.value}
                onChange={() => {
                  onStatsScopeChange(scope.value);
                }}
                className="mt-0.5 text-blue-500 focus:ring-blue-500 bg-neutral-700 border-neutral-600"
              />
              <div>
                <span
                  className={`text-sm font-medium ${
                    statsScope === scope.value
                      ? "text-blue-400"
                      : "text-neutral-200"
                  }`}
                >
                  {scope.label}
                </span>
                <p className="text-xs text-neutral-500 mt-0.5">
                  {scope.description}
                </p>
              </div>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}

function ShortcutsSettings() {
  // Use userAgent as platform is deprecated
  const isMac = /Mac|iPhone|iPad|iPod/.test(navigator.userAgent);
  const modKey = isMac ? "⌘" : "Ctrl";

  const shortcuts = [
    { action: "Save", keys: `${modKey} + S` },
    { action: "Print", keys: `${modKey} + P` },
    { action: "Enter Focus Mode", keys: `${modKey} + Shift + F` },
    { action: "Exit Focus Mode", keys: "Esc" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-neutral-400 mb-4">
          Keyboard shortcuts to help you write more efficiently.
        </p>

        <div className="space-y-2">
          {shortcuts.map((shortcut) => (
            <div
              key={shortcut.action}
              className="flex items-center justify-between p-3 bg-neutral-900 rounded-lg border border-neutral-700"
            >
              <span className="text-sm text-neutral-200">
                {shortcut.action}
              </span>
              <kbd className="px-2 py-1 bg-neutral-700 rounded text-xs text-neutral-300 font-mono">
                {shortcut.keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

interface AppearanceSettingsProps {
  theme: Theme;
  fontSize: number;
  fontFamily: FontFamily;
  onThemeChange: (theme: Theme) => void;
  onFontSizeChange: (size: number) => void;
  onFontFamilyChange: (family: FontFamily) => void;
}

function AppearanceSettings({
  theme,
  fontSize,
  fontFamily,
  onThemeChange,
  onFontSizeChange,
  onFontFamilyChange,
}: AppearanceSettingsProps) {
  const fontSizes = [14, 16, 18, 20, 22, 24];

  return (
    <div className="space-y-6">
      {/* Theme */}
      <div>
        <label className="block text-sm font-medium text-neutral-200 mb-2">
          Theme
        </label>
        <div className="flex gap-2">
          <ThemeButton
            label="Light"
            value="light"
            currentTheme={theme}
            onClick={() => {
              onThemeChange("light");
            }}
            icon={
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
                  d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
                />
              </svg>
            }
          />
          <ThemeButton
            label="Dark"
            value="dark"
            currentTheme={theme}
            onClick={() => {
              onThemeChange("dark");
            }}
            icon={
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
                  d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
                />
              </svg>
            }
          />
        </div>
      </div>

      {/* Font Family */}
      <div>
        <label className="block text-sm font-medium text-neutral-200 mb-2">
          Editor Font
        </label>
        <div className="flex gap-2">
          <FontFamilyButton
            label="Serif"
            value="serif"
            currentFamily={fontFamily}
            onClick={() => {
              onFontFamilyChange("serif");
            }}
          />
          <FontFamilyButton
            label="Sans"
            value="sans"
            currentFamily={fontFamily}
            onClick={() => {
              onFontFamilyChange("sans");
            }}
          />
          <FontFamilyButton
            label="Mono"
            value="mono"
            currentFamily={fontFamily}
            onClick={() => {
              onFontFamilyChange("mono");
            }}
          />
        </div>
      </div>

      {/* Font Size */}
      <div>
        <label className="block text-sm font-medium text-neutral-200 mb-2">
          Font Size: {fontSize}px
        </label>
        <div className="flex items-center gap-3">
          <span className="text-xs text-neutral-400">A</span>
          <input
            type="range"
            min="14"
            max="24"
            step="2"
            value={fontSize}
            onChange={(e) => {
              onFontSizeChange(parseInt(e.target.value, 10));
            }}
            className="flex-1 h-2 bg-neutral-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
          />
          <span className="text-lg text-neutral-400">A</span>
        </div>
        <div className="flex justify-between mt-1 text-xs text-neutral-500">
          {fontSizes.map((size) => (
            <button
              key={size}
              onClick={() => {
                onFontSizeChange(size);
              }}
              className={`px-1 ${fontSize === size ? "text-blue-400" : "hover:text-neutral-300"}`}
            >
              {size}
            </button>
          ))}
        </div>
      </div>

      {/* Preview */}
      <div>
        <label className="block text-sm font-medium text-neutral-200 mb-2">
          Preview
        </label>
        <div
          className="p-4 bg-neutral-900 rounded-lg border border-neutral-700"
          style={{
            fontFamily:
              fontFamily === "serif"
                ? "Georgia, Cambria, serif"
                : fontFamily === "sans"
                  ? "'Inter', system-ui, sans-serif"
                  : "'JetBrains Mono', 'Fira Code', monospace",
            fontSize: `${String(fontSize)}px`,
            lineHeight: 1.8,
          }}
        >
          <p className="text-neutral-200">
            The quick brown fox jumps over the lazy dog.
          </p>
        </div>
      </div>
    </div>
  );
}

interface ThemeButtonProps {
  label: string;
  value: Theme;
  currentTheme: Theme;
  onClick: () => void;
  icon: React.ReactNode;
}

function ThemeButton({
  label,
  value,
  currentTheme,
  onClick,
  icon,
}: ThemeButtonProps) {
  const isActive = value === currentTheme;
  return (
    <button
      onClick={onClick}
      className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg border transition-colors ${
        isActive
          ? "border-blue-500 bg-blue-500/10 text-blue-400"
          : "border-neutral-600 hover:border-neutral-500 text-neutral-300"
      }`}
    >
      {icon}
      <span className="text-sm font-medium">{label}</span>
    </button>
  );
}

interface FontFamilyButtonProps {
  label: string;
  value: FontFamily;
  currentFamily: FontFamily;
  onClick: () => void;
}

function FontFamilyButton({
  label,
  value,
  currentFamily,
  onClick,
}: FontFamilyButtonProps) {
  const isActive = value === currentFamily;
  const fontStyle =
    value === "serif"
      ? "Georgia, Cambria, serif"
      : value === "sans"
        ? "'Inter', system-ui, sans-serif"
        : "'JetBrains Mono', 'Fira Code', monospace";

  return (
    <button
      onClick={onClick}
      className={`flex-1 flex flex-col items-center gap-1 px-3 py-2 rounded-lg border transition-colors ${
        isActive
          ? "border-blue-500 bg-blue-500/10 text-blue-400"
          : "border-neutral-600 hover:border-neutral-500 text-neutral-300"
      }`}
    >
      <span style={{ fontFamily: fontStyle }} className="text-lg">
        Aa
      </span>
      <span className="text-xs">{label}</span>
    </button>
  );
}

interface AccountSettingsProps {
  isLoggedIn: boolean;
  user: {
    id: string;
    username: string;
    email: string;
    display_name?: string;
  } | null;
  onLogout: () => Promise<void>;
}

function AccountSettings({ isLoggedIn, user, onLogout }: AccountSettingsProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { login, isLoading, error, clearError } = useAuthStore();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();

    try {
      await login(email, password);
      // Clear form on success
      setEmail("");
      setPassword("");
    } catch {
      // Error is already set in the store
    }
  };

  const handleLogout = async () => {
    await onLogout();
  };

  if (isLoggedIn && user) {
    const displayName = user.display_name ?? user.username;
    const firstChar = displayName[0];
    const emailFirstChar = user.email[0];
    const initials = firstChar
      ? firstChar.toUpperCase()
      : emailFirstChar
        ? emailFirstChar.toUpperCase()
        : "?";

    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4 p-4 bg-neutral-900 rounded-lg border border-neutral-700">
          <div className="w-12 h-12 bg-blue-600 rounded-full flex items-center justify-center">
            <span className="text-white text-lg font-medium">{initials}</span>
          </div>
          <div className="flex-1">
            <p className="text-sm font-medium text-neutral-100">
              {displayName}
            </p>
            <p className="text-xs text-neutral-400">{user.email}</p>
          </div>
        </div>

        <div className="space-y-3">
          <div className="p-3 bg-neutral-900 rounded-lg border border-neutral-700">
            <div className="flex items-center gap-3">
              <svg
                className="w-5 h-5 text-green-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M5 13l4 4L19 7"
                />
              </svg>
              <div>
                <p className="text-sm text-neutral-200">
                  Connected to 3thousand.org
                </p>
                <p className="text-xs text-neutral-500">
                  You can sync your stories and notes
                </p>
              </div>
            </div>
          </div>
        </div>

        <button
          onClick={() => {
            void handleLogout();
          }}
          className="w-full px-4 py-2 text-sm text-red-400 border border-red-400/50 rounded-lg hover:bg-red-400/10 transition-colors"
        >
          Sign Out
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="text-center py-4">
        <div className="w-16 h-16 bg-neutral-700 rounded-full flex items-center justify-center mx-auto mb-4">
          <svg
            className="w-8 h-8 text-neutral-400"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
            />
          </svg>
        </div>
        <h3 className="text-base font-medium text-neutral-200">
          Sign in to 3thousand
        </h3>
        <p className="text-sm text-neutral-400 mt-1">
          Sync your stories and notes with 3thousand.org
        </p>
      </div>

      <form
        onSubmit={(e) => {
          void handleLogin(e);
        }}
        className="space-y-4"
      >
        <div>
          <label className="block text-xs text-neutral-400 mb-1">Email</label>
          <input
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
            }}
            placeholder="you@example.com"
            className="w-full px-3 py-2 bg-neutral-900 border border-neutral-600 rounded text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-blue-500"
            required
          />
        </div>

        <div>
          <label className="block text-xs text-neutral-400 mb-1">
            Password
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
            }}
            placeholder="••••••••"
            className="w-full px-3 py-2 bg-neutral-900 border border-neutral-600 rounded text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-blue-500"
            required
          />
        </div>

        {error && (
          <p className="text-sm text-red-400 bg-red-400/10 px-3 py-2 rounded">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={isLoading}
          className="w-full px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {isLoading ? "Signing in..." : "Sign In"}
        </button>

        <p className="text-center text-xs text-neutral-500">
          Don't have an account?{" "}
          <a
            href="https://3thousand.org/signup"
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-400 hover:underline"
          >
            Sign up
          </a>
        </p>
      </form>
    </div>
  );
}

function AboutSettings() {
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);

  useEffect(() => {
    const loadAppInfo = async () => {
      try {
        const info = await invoke<AppInfo>("get_app_info");
        setAppInfo(info);
      } catch (err) {
        console.error("Failed to load app info:", err);
      }
    };
    void loadAppInfo();
  }, []);

  const handleFeedback = async () => {
    const subject = encodeURIComponent("3thousand Desktop App - Feedback");
    try {
      await openUrl(`mailto:feedback@3thousand.org?subject=${subject}`);
    } catch (err) {
      console.error("Failed to open email client:", err);
    }
  };

  return (
    <div className="space-y-6">
      {/* App Logo/Title */}
      <div className="text-center py-4">
        <h2 className="text-2xl font-bold text-neutral-100">3thousand</h2>
        <p className="text-sm text-neutral-400 mt-1">
          A minimalist writing app for long-form fiction
        </p>
      </div>

      {/* Description */}
      <div className="p-4 bg-neutral-900 rounded-lg border border-neutral-700">
        <p className="text-sm text-neutral-300 leading-relaxed">
          3thousand helps you focus on what matters most: your writing. With
          distraction-free editing, chapter organization, character tracking,
          and cloud sync, it's designed for writers who want a clean, simple
          environment to craft their stories.
        </p>
      </div>

      {/* Version Info */}
      <div className="space-y-2">
        <h3 className="text-sm font-medium text-neutral-200">
          Version Information
        </h3>
        <div className="p-4 bg-neutral-900 rounded-lg border border-neutral-700 space-y-2">
          {appInfo ? (
            <>
              <div className="flex justify-between text-sm">
                <span className="text-neutral-400">Version</span>
                <span className="text-neutral-200 font-mono">
                  {appInfo.version}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-neutral-400">Build Date</span>
                <span className="text-neutral-200 font-mono">
                  {appInfo.build_date}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-neutral-400">Git SHA</span>
                <span className="text-neutral-200 font-mono">
                  {appInfo.git_sha}
                </span>
              </div>
            </>
          ) : (
            <div className="text-sm text-neutral-500">Loading...</div>
          )}
        </div>
      </div>

      {/* Feedback Button */}
      <div>
        <button
          onClick={() => {
            void handleFeedback();
          }}
          className="w-full px-4 py-3 text-sm bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors flex items-center justify-center gap-2"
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
              d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
            />
          </svg>
          Send Feedback
        </button>
        <p className="text-xs text-neutral-500 mt-2 text-center">
          We'd love to hear from you! Share your thoughts, suggestions, or
          report issues.
        </p>
      </div>

      {/* Footer Links */}
      <div className="flex justify-center gap-4 pt-2 text-xs">
        <a
          href="https://3thousand.org"
          target="_blank"
          rel="noopener noreferrer"
          className="text-blue-400 hover:underline"
        >
          Website
        </a>
        <span className="text-neutral-600">•</span>
        <a
          href="https://3thousand.org/privacy"
          target="_blank"
          rel="noopener noreferrer"
          className="text-blue-400 hover:underline"
        >
          Privacy Policy
        </a>
      </div>
    </div>
  );
}
