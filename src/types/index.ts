// Project types
export interface ProjectConfig {
  name: string;
  author: string;
  created_at: string;
  daily_goal: number;
  manuscript_label?: string; // Custom label for "Manuscript" section, defaults to "Manuscript"
}

// Scene type (for chapters with multiple scenes)
export interface Scene {
  filename: string;      // e.g., "001-opening.md"
  title: string;         // e.g., "Opening"
  order: number;
  word_count: number;
}

export interface Project {
  path: string;
  config: ProjectConfig;
}

// Chapter types
export interface Chapter {
  filename: string;      // e.g., "001-chapter-one.md" or "001-chapter-one" (folder)
  title: string;
  order: number;
  word_count: number;    // total across all scenes if has_scenes
  has_scenes: boolean;   // true if folder with scenes
  scenes: Scene[];       // empty array if flat file
}

// Character types
export interface Character {
  id: string;
  name: string;
  description: string;
  color: string;
  groupId: string | null;
}

export interface CharacterGroup {
  id: string;
  name: string;
}

// Plot thread types
export interface PlotThread {
  id: string;
  name: string;
  color: string;
  description: string;
}

// Stats types
export interface DailyStats {
  date: string;
  wordsWritten: number;
  goal: number;
}

// Recent project for home screen
export interface RecentProject {
  name: string;
  path: string;
  last_opened: string;
}

// Version types
export interface Version {
  id: string;
  chapter_filename: string;
  scene_filename: string | null;
  version_number: number;
  created_at: number;
  word_count: number;
  label: string | null;
}
