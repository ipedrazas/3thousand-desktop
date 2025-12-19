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

3thousand is a minimalist creative writing desktop app for long-form fiction. Features:
- Distraction-free editor with typewriter/focus mode
- Book → Chapter organization (markdown files)
- Character management with chapter associations
- Plot thread tracking
- Word count goals and session timer

## Architecture

### Frontend (src/)
- **React 19** with TypeScript
- **Tailwind CSS v4** for styling (CSS-first config in `index.css`)
- **TipTap** for the rich text editor
- **Zustand** for state management

Key directories:
- `src/stores/` - Zustand stores (projectStore, editorStore)
- `src/components/Sidebar/` - Left panel (chapters, characters, plot)
- `src/components/Editor/` - TipTap editor wrapper
- `src/components/StatsPanel/` - Right panel (goals, timer, stats)
- `src/types/` - TypeScript interfaces

### Backend (src-tauri/)
- **Rust** with Tauri v2
- `lib.rs` - App setup, plugin registration
- `project.rs` - Tauri commands for file/project operations

Tauri plugins used:
- `tauri-plugin-sql` - SQLite for metadata
- `tauri-plugin-fs` - File system access
- `tauri-plugin-dialog` - Native file dialogs

### Data Storage

Projects are stored as folders:
```
~/Documents/3thousand-projects/my-novel/
  project.json          # Name, author, settings
  chapters/
    001-chapter-one.md  # Markdown content
    002-chapter-two.md
  database.sqlite       # Characters, plot threads, associations
```

### IPC Pattern

Frontend calls Rust via `invoke()`:
```typescript
import { invoke } from '@tauri-apps/api/core';
const chapters = await invoke<Chapter[]>('list_chapters', { projectPath });
```

Commands are defined in `src-tauri/src/project.rs` with `#[tauri::command]` and registered in `lib.rs`.

## Key Files

- `src/App.tsx` - Main layout, routing between home/editor views
- `src/stores/projectStore.ts` - Project/chapter state and actions
- `src/stores/editorStore.ts` - Editor content, settings, auto-save
- `src/components/Editor/Editor.tsx` - TipTap integration
- `src-tauri/src/project.rs` - All Tauri commands
- `src-tauri/capabilities/default.json` - Plugin permissions
