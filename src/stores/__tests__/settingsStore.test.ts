import { describe, it, expect, beforeEach, vi } from "vitest";
import { useSettingsStore, initializeSettings } from "../settingsStore";

// Mock document for DOM manipulation tests
const mockSetAttribute = vi.fn();
const mockSetProperty = vi.fn();

vi.stubGlobal("document", {
  documentElement: {
    setAttribute: mockSetAttribute,
    style: {
      setProperty: mockSetProperty,
    },
  },
});

describe("settingsStore", () => {
  const defaultState = {
    defaultAuthor: "",
    editorMode: "wysiwyg" as const,
    theme: "dark" as const,
    fontSize: 18,
    fontFamily: "serif" as const,
    statsPanelCollapsed: false,
    sidebarWidth: 256,
    statsPanelWidth: 224,
    showFocusModeHint: true,
    timerDuration: 15,
    dailyWordGoal: 500,
    contributionsGridMode: "january" as const,
    statsScope: "project" as const,
  };

  beforeEach(() => {
    // Reset store to default state before each test
    useSettingsStore.setState(defaultState);
    vi.clearAllMocks();
  });

  describe("initial state", () => {
    it("has correct default values", () => {
      const state = useSettingsStore.getState();
      expect(state.defaultAuthor).toBe("");
      expect(state.editorMode).toBe("wysiwyg");
      expect(state.theme).toBe("dark");
      expect(state.fontSize).toBe(18);
      expect(state.fontFamily).toBe("serif");
      expect(state.statsPanelCollapsed).toBe(false);
      expect(state.sidebarWidth).toBe(256);
      expect(state.statsPanelWidth).toBe(224);
      expect(state.showFocusModeHint).toBe(true);
      expect(state.timerDuration).toBe(15);
      expect(state.dailyWordGoal).toBe(500);
      expect(state.contributionsGridMode).toBe("january");
      expect(state.statsScope).toBe("project");
    });
  });

  describe("setDefaultAuthor", () => {
    it("updates the default author", () => {
      useSettingsStore.getState().setDefaultAuthor("Jane Austen");
      expect(useSettingsStore.getState().defaultAuthor).toBe("Jane Austen");
    });

    it("can set empty author", () => {
      useSettingsStore.getState().setDefaultAuthor("Someone");
      useSettingsStore.getState().setDefaultAuthor("");
      expect(useSettingsStore.getState().defaultAuthor).toBe("");
    });
  });

  describe("setEditorMode", () => {
    it("updates editor mode to split", () => {
      useSettingsStore.getState().setEditorMode("split");
      expect(useSettingsStore.getState().editorMode).toBe("split");
    });

    it("updates editor mode to obsidian", () => {
      useSettingsStore.getState().setEditorMode("obsidian");
      expect(useSettingsStore.getState().editorMode).toBe("obsidian");
    });

    it("updates editor mode to wysiwyg", () => {
      useSettingsStore.getState().setEditorMode("obsidian");
      useSettingsStore.getState().setEditorMode("wysiwyg");
      expect(useSettingsStore.getState().editorMode).toBe("wysiwyg");
    });
  });

  describe("setTheme", () => {
    it("updates theme to light", () => {
      useSettingsStore.getState().setTheme("light");
      expect(useSettingsStore.getState().theme).toBe("light");
    });

    it("updates theme to dark", () => {
      useSettingsStore.getState().setTheme("light");
      useSettingsStore.getState().setTheme("dark");
      expect(useSettingsStore.getState().theme).toBe("dark");
    });

    it("applies theme to document", () => {
      useSettingsStore.getState().setTheme("light");
      expect(mockSetAttribute).toHaveBeenCalledWith("data-theme", "light");
    });
  });

  describe("setFontSize", () => {
    it("updates font size", () => {
      useSettingsStore.getState().setFontSize(20);
      expect(useSettingsStore.getState().fontSize).toBe(20);
    });

    it("applies font size to document", () => {
      useSettingsStore.getState().setFontSize(24);
      expect(mockSetProperty).toHaveBeenCalledWith(
        "--editor-font-size",
        "24px",
      );
    });
  });

  describe("setFontFamily", () => {
    it("updates font family to sans", () => {
      useSettingsStore.getState().setFontFamily("sans");
      expect(useSettingsStore.getState().fontFamily).toBe("sans");
    });

    it("updates font family to mono", () => {
      useSettingsStore.getState().setFontFamily("mono");
      expect(useSettingsStore.getState().fontFamily).toBe("mono");
    });

    it("applies font family to document", () => {
      useSettingsStore.getState().setFontFamily("mono");
      expect(mockSetProperty).toHaveBeenCalledWith(
        "--editor-font-family",
        "'JetBrains Mono', 'Fira Code', monospace",
      );
    });

    it("applies correct font family for serif", () => {
      useSettingsStore.getState().setFontFamily("serif");
      expect(mockSetProperty).toHaveBeenCalledWith(
        "--editor-font-family",
        "Georgia, Cambria, serif",
      );
    });

    it("applies correct font family for sans", () => {
      useSettingsStore.getState().setFontFamily("sans");
      expect(mockSetProperty).toHaveBeenCalledWith(
        "--editor-font-family",
        "'Inter', system-ui, sans-serif",
      );
    });
  });

  describe("toggleStatsPanel", () => {
    it("toggles stats panel from collapsed to expanded", () => {
      useSettingsStore.setState({ statsPanelCollapsed: true });
      useSettingsStore.getState().toggleStatsPanel();
      expect(useSettingsStore.getState().statsPanelCollapsed).toBe(false);
    });

    it("toggles stats panel from expanded to collapsed", () => {
      useSettingsStore.getState().toggleStatsPanel();
      expect(useSettingsStore.getState().statsPanelCollapsed).toBe(true);
    });

    it("toggles back and forth", () => {
      const initial = useSettingsStore.getState().statsPanelCollapsed;
      useSettingsStore.getState().toggleStatsPanel();
      expect(useSettingsStore.getState().statsPanelCollapsed).toBe(!initial);
      useSettingsStore.getState().toggleStatsPanel();
      expect(useSettingsStore.getState().statsPanelCollapsed).toBe(initial);
    });
  });

  describe("setSidebarWidth", () => {
    it("updates sidebar width", () => {
      useSettingsStore.getState().setSidebarWidth(300);
      expect(useSettingsStore.getState().sidebarWidth).toBe(300);
    });
  });

  describe("setStatsPanelWidth", () => {
    it("updates stats panel width", () => {
      useSettingsStore.getState().setStatsPanelWidth(280);
      expect(useSettingsStore.getState().statsPanelWidth).toBe(280);
    });
  });

  describe("setShowFocusModeHint", () => {
    it("can hide focus mode hint", () => {
      useSettingsStore.getState().setShowFocusModeHint(false);
      expect(useSettingsStore.getState().showFocusModeHint).toBe(false);
    });

    it("can show focus mode hint", () => {
      useSettingsStore.getState().setShowFocusModeHint(false);
      useSettingsStore.getState().setShowFocusModeHint(true);
      expect(useSettingsStore.getState().showFocusModeHint).toBe(true);
    });
  });

  describe("setTimerDuration", () => {
    it("updates timer duration", () => {
      useSettingsStore.getState().setTimerDuration(25);
      expect(useSettingsStore.getState().timerDuration).toBe(25);
    });
  });

  describe("setDailyWordGoal", () => {
    it("updates daily word goal", () => {
      useSettingsStore.getState().setDailyWordGoal(1000);
      expect(useSettingsStore.getState().dailyWordGoal).toBe(1000);
    });
  });

  describe("setContributionsGridMode", () => {
    it("updates to rolling mode", () => {
      useSettingsStore.getState().setContributionsGridMode("rolling");
      expect(useSettingsStore.getState().contributionsGridMode).toBe("rolling");
    });

    it("updates to hidden mode", () => {
      useSettingsStore.getState().setContributionsGridMode("hidden");
      expect(useSettingsStore.getState().contributionsGridMode).toBe("hidden");
    });

    it("updates to january mode", () => {
      useSettingsStore.getState().setContributionsGridMode("hidden");
      useSettingsStore.getState().setContributionsGridMode("january");
      expect(useSettingsStore.getState().contributionsGridMode).toBe("january");
    });
  });

  describe("setStatsScope", () => {
    it("updates to global scope", () => {
      useSettingsStore.getState().setStatsScope("global");
      expect(useSettingsStore.getState().statsScope).toBe("global");
    });

    it("updates to project scope", () => {
      useSettingsStore.getState().setStatsScope("global");
      useSettingsStore.getState().setStatsScope("project");
      expect(useSettingsStore.getState().statsScope).toBe("project");
    });
  });

  describe("initializeSettings", () => {
    it("applies all settings to document", () => {
      useSettingsStore.setState({
        ...defaultState,
        theme: "light",
        fontSize: 22,
        fontFamily: "mono",
      });

      initializeSettings();

      expect(mockSetAttribute).toHaveBeenCalledWith("data-theme", "light");
      expect(mockSetProperty).toHaveBeenCalledWith(
        "--editor-font-size",
        "22px",
      );
      expect(mockSetProperty).toHaveBeenCalledWith(
        "--editor-font-family",
        "'JetBrains Mono', 'Fira Code', monospace",
      );
    });
  });
});
