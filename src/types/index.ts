// Project types
export interface ProjectConfig {
  name: string;
  author: string;
  created_at: string;
  daily_goal: number;
}

export interface Project {
  path: string;
  config: ProjectConfig;
}

// Chapter types
export interface Chapter {
  filename: string;
  title: string;
  order: number;
  word_count: number;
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
