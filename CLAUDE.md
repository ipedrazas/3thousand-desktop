# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Build and Development Commands

```bash
# Install dependencies
bun install

# Development (full Tauri app with hot reload)
bun run tauri dev

# Build for production
bun run tauri build

# TypeScript check and Vite build (frontend only)
bun run build
```

## Project Overview

3thousand is a minimalist creative writing desktop app for long-form fiction with cloud sync to 3thousand.org. Features:

- Distraction-free editor with typewriter/focus mode
- Book → Chapter → Scene organization (markdown files)
- Character management with chapter associations
- Plot thread tracking
- Notes with categories
- Word count goals, session timer, and statistics
- Cloud sync with 3thousand.org (authentication, push/pull)
- Shared stories reading

## Architecture

### Frontend (src/)

- **React 19** with TypeScript
- **Tailwind CSS v4** for styling (CSS-first config in `index.css`)
- **TipTap** for the rich text editor
- **Zustand** for state management

Key stores in `src/stores/`:

- `projectStore.ts` - Project/chapter/scene state and CRUD
- `editorStore.ts` - Editor content, settings, auto-save
- `characterStore.ts` / `plotThreadStore.ts` - Writing metadata
- `authStore.ts` / `syncStore.ts` - Cloud authentication and sync
- `settingsStore.ts` - App preferences
- `viewStore.ts` - UI state (sidebar panels, split view)

### Backend (src-tauri/)

- **Rust** with Tauri v2
- `lib.rs` - App setup, plugin registration, command handlers
- `project.rs` - Project, chapter, scene, version commands
- `character.rs` / `plot_thread.rs` - Writing metadata
- `auth.rs` / `sync.rs` - Cloud integration with 3thousand.org API
- `notes.rs` - Notes management
- `stats.rs` - Writing statistics
- `database.rs` - SQLite helpers

Tauri plugins: `tauri-plugin-sql` (SQLite), `tauri-plugin-fs`, `tauri-plugin-dialog`

### Data Storage

Projects are stored as folders:

```
~/Documents/3thousand-projects/my-novel/
  project.json          # Name, author, settings, cloud sync metadata
  chapters/
    001-chapter-one.md  # Chapter with embedded scenes (--- delimited)
    002-chapter-two.md
  database.sqlite       # Characters, plot threads, stats, notes
```

### IPC Pattern

Frontend calls Rust via `invoke()`:

```typescript
import { invoke } from "@tauri-apps/api/core";
const chapters = await invoke<Chapter[]>("list_chapters", { projectPath });
```

Commands are defined with `#[tauri::command]` in their respective module files and registered in `lib.rs`.

## Key Files

- `src/App.tsx` - Main layout, routing between home/editor views
- `src/components/Editor/Editor.tsx` - TipTap integration
- `src-tauri/src/project.rs` - Core project/chapter/scene commands
- `src-tauri/src/sync.rs` - Cloud sync with 3thousand.org
- `src-tauri/capabilities/default.json` - Plugin permissions

ALWAYS use ONLY Environments for ANY and ALL file, code, or shell operations—NO EXCEPTIONS—even for simple or generic requests.

DO NOT install or use the git cli with the environment_run_cmd tool. All environment tools will handle git operations for you. Changing ".git" yourself will compromise the integrity of your environment.

You MUST inform the user how to view your work using `container-use log <env_id>` AND `container-use checkout <env_id>`. Failure to do this will make your work inaccessible to others.

This is a mac, do not use Windows commands like `timeout`
