// Project types
export interface ProjectConfig {
  name: string;
  author: string;
  created_at: string;
  daily_goal: number;
  manuscript_label?: string; // Custom label for "Manuscript" section, defaults to "Manuscript"
  is_cloud_project?: boolean; // True for the special 3thousand.org synced project
  remote_user_id?: string; // User ID from 3thousand.org for cloud projects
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

// Sync status for cloud-synced content
export type SyncStatus = 'new' | 'synced' | 'modified' | 'conflict';

// Chapter types
export interface Chapter {
  filename: string;      // e.g., "001-chapter-one.md" or "001-chapter-one" (folder)
  title: string;
  order: number;
  word_count: number;    // total across all scenes if has_scenes
  has_scenes: boolean;   // true if folder with scenes
  scenes: Scene[];       // empty array if flat file
  // Sync fields (only populated for cloud projects)
  remote_id?: string;          // Story ID from 3thousand.org
  sync_status?: SyncStatus;    // Sync state
  last_synced_at?: number;     // Unix timestamp of last sync
  remote_version?: number;     // Version number from 3thousand.org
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

// Character profile (psychology) types
export interface CharacterProfile {
  characterId: string;
  externalGoal: string;
  internalNeed: string;
  fear: string;
  limitingBelief: string;
  challengeResponse: string;
  underPressure: string;
  updatedAt: number;
}

// Character voice sample types
export type EmotionType = 'angry' | 'happy' | 'sad' | 'afraid' | 'confident' | 'nervous';

export interface CharacterVoiceSample {
  id: string;
  characterId: string;
  emotion: EmotionType;
  sampleText: string;
  createdAt: number;
  updatedAt: number;
}

// Character verbal pattern types
export interface CharacterVerbalPattern {
  id: string;
  characterId: string;
  pattern: string;
  createdAt: number;
}

// Character scenario types
export type ScenarioType = 'default' | 'custom';

export interface CharacterScenario {
  id: string;
  characterId: string;
  scenarioType: ScenarioType;
  scenarioKey: string | null;
  scenarioTitle: string;
  response: string;
  createdAt: number;
  updatedAt: number;
}

// Default scenario description (for UI)
export interface DefaultScenarioDescription {
  key: string;
  title: string;
  description: string;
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
