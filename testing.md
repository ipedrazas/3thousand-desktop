# 3thousand-desktop Testing Strategy

## Current State

**Testing Infrastructure: None**

- No test files exist (frontend or backend)
- No testing dependencies installed
- No test configuration files
- No test scripts in package.json

## Architecture Overview

| Layer    | Stack                           | Testable Units                          |
| -------- | ------------------------------- | --------------------------------------- |
| Frontend | React 19 + TypeScript + Zustand | 13 stores, 40+ components, utility libs |
| Backend  | Rust + Tauri v2                 | 112 commands across 11 modules          |
| Storage  | SQLite + File System            | Database ops, chapter/image files       |
| External | 3thousand.org API               | Auth, sync operations                   |

---

## Phase 1: Infrastructure Setup

**Goal**: Establish testing infrastructure before writing any tests.

### 1.1 Frontend Setup

**Install dependencies**:

```bash
bun add -D vitest @testing-library/react @testing-library/jest-dom @testing-library/user-event jsdom msw
```

**Create `vitest.config.ts`**:

```typescript
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
  },
});
```

**Create `src/test/setup.ts`**:

```typescript
import "@testing-library/jest-dom";
import { vi } from "vitest";

// Mock Tauri API
vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-fs", () => ({
  readFile: vi.fn(),
  writeFile: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: vi.fn(),
  save: vi.fn(),
}));
```

**Create `src/test/mocks/tauri.ts`**:

```typescript
import { vi } from "vitest";

const handlers = new Map<string, (...args: unknown[]) => unknown>();

export const mockInvoke = vi.fn((cmd: string, args?: unknown) => {
  const handler = handlers.get(cmd);
  if (handler) return Promise.resolve(handler(args));
  return Promise.reject(new Error(`No mock handler for: ${cmd}`));
});

export const setMockHandler = (
  cmd: string,
  handler: (...args: unknown[]) => unknown,
) => {
  handlers.set(cmd, handler);
};

export const clearMockHandlers = () => handlers.clear();
```

**Add to `package.json`**:

```json
{
  "scripts": {
    "test": "vitest",
    "test:run": "vitest run",
    "test:coverage": "vitest run --coverage",
    "test:rust": "cd src-tauri && cargo test"
  }
}
```

### 1.2 Backend Setup

**Add to `src-tauri/Cargo.toml`**:

```toml
[dev-dependencies]
tempfile = "3"
mockito = "1"
```

### 1.3 Verification

- [ ] `bun run test` executes Vitest (0 tests initially)
- [ ] `bun run test:rust` executes Cargo test
- [ ] Tauri mock intercepts invoke calls

---

## Phase 2: Pure Function Unit Tests

**Goal**: Test isolated functions with no side effects - highest ROI.

### 2.1 Frontend: `src/lib/markdown.ts`

**Create `src/lib/__tests__/markdown.test.ts`**:

```typescript
import { describe, it, expect } from "vitest";
import { toMarkdown, toHTML, isHTML } from "../markdown";

describe("toMarkdown", () => {
  it("converts HTML paragraph to markdown", () => {
    expect(toMarkdown("<p>Hello world</p>")).toBe("Hello world");
  });

  it("converts headings to ATX style", () => {
    expect(toMarkdown("<h1>Title</h1>")).toBe("# Title");
    expect(toMarkdown("<h2>Subtitle</h2>")).toBe("## Subtitle");
  });

  it("handles bold and italic", () => {
    expect(toMarkdown("<strong>bold</strong>")).toBe("**bold**");
    expect(toMarkdown("<em>italic</em>")).toBe("*italic*");
  });

  it("returns original on empty input", () => {
    expect(toMarkdown("")).toBe("");
  });
});

describe("toHTML", () => {
  it("converts markdown headings to HTML", () => {
    expect(toHTML("# Title")).toContain("<h1>Title</h1>");
  });

  it("converts paragraphs", () => {
    expect(toHTML("Hello world")).toContain("<p>Hello world</p>");
  });

  it("handles empty input", () => {
    expect(toHTML("")).toBe("");
  });
});

describe("isHTML", () => {
  it("detects common HTML tags", () => {
    expect(isHTML("<p>text</p>")).toBe(true);
    expect(isHTML("<div>content</div>")).toBe(true);
    expect(isHTML("<h1>heading</h1>")).toBe(true);
  });

  it("returns false for plain text", () => {
    expect(isHTML("plain text")).toBe(false);
  });

  it("returns false for markdown", () => {
    expect(isHTML("# Heading")).toBe(false);
    expect(isHTML("**bold**")).toBe(false);
  });
});
```

### 2.2 Frontend: Extract and test `computeTextStats`

**Create `src/lib/textStats.ts`** (extract from editorStore):

```typescript
export function computeTextStats(content: string) {
  const textContent = content.replace(/<[^>]*>/g, " ");
  const wordCount = textContent.split(/\s+/).filter((w) => w.length > 0).length;
  const charCount = textContent.length;
  const charCountNoSpaces = textContent.replace(/\s/g, "").length;
  return { wordCount, charCount, charCountNoSpaces };
}
```

**Create `src/lib/__tests__/textStats.test.ts`**:

```typescript
import { describe, it, expect } from "vitest";
import { computeTextStats } from "../textStats";

describe("computeTextStats", () => {
  it("counts words correctly", () => {
    expect(computeTextStats("hello world").wordCount).toBe(2);
    expect(computeTextStats("one two three four").wordCount).toBe(4);
  });

  it("strips HTML tags before counting", () => {
    expect(
      computeTextStats("<p>hello</p> <strong>world</strong>").wordCount,
    ).toBe(2);
  });

  it("handles empty content", () => {
    const stats = computeTextStats("");
    expect(stats.wordCount).toBe(0);
    expect(stats.charCount).toBe(0);
  });

  it("calculates character counts", () => {
    const stats = computeTextStats("hello world");
    expect(stats.charCount).toBe(11);
    expect(stats.charCountNoSpaces).toBe(10);
  });
});
```

### 2.3 Backend: `src-tauri/src/database.rs`

Add tests inline:

```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_generate_id_uniqueness() {
        let id1 = generate_id();
        let id2 = generate_id();
        assert_ne!(id1, id2);
    }

    #[test]
    fn test_generate_id_format() {
        let id = generate_id();
        // Should be hex string
        assert!(id.chars().all(|c| c.is_ascii_hexdigit()));
    }

    #[test]
    fn test_now_timestamp_reasonable() {
        let ts = now_timestamp();
        assert!(ts > 1700000000); // After Nov 2023
        assert!(ts < 2000000000); // Before 2033
    }
}
```

### 2.4 Backend: `src-tauri/src/project.rs`

Add tests for helper functions:

```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_extract_title_from_markdown_heading() {
        let content = "# My Chapter Title\n\nSome content here.";
        assert_eq!(extract_title(content, "001-fallback.md"), "My Chapter Title");
    }

    #[test]
    fn test_extract_title_fallback_to_filename() {
        let content = "No heading in this content.";
        assert_eq!(extract_title(content, "001-the-beginning.md"), "The Beginning");
    }

    #[test]
    fn test_extract_title_from_folder_name() {
        assert_eq!(extract_title_from_folder_name("001-chapter-one"), "Chapter One");
        assert_eq!(extract_title_from_folder_name("042-the-final-battle"), "The Final Battle");
    }
}
```

### 2.5 Backend: `src-tauri/src/sync.rs`

```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_calculate_content_hash_consistency() {
        let hash1 = calculate_content_hash("test content");
        let hash2 = calculate_content_hash("test content");
        assert_eq!(hash1, hash2);
    }

    #[test]
    fn test_calculate_content_hash_different_content() {
        let hash1 = calculate_content_hash("content a");
        let hash2 = calculate_content_hash("content b");
        assert_ne!(hash1, hash2);
    }

    #[test]
    fn test_slugify() {
        assert_eq!(slugify("My Great Chapter"), "my-great-chapter");
        assert_eq!(slugify("Chapter #1!"), "chapter-1");
        assert_eq!(slugify("  spaces  everywhere  "), "spaces-everywhere");
    }

    #[test]
    fn test_get_next_chapter_number() {
        let chapters = vec![
            "001-first.md".to_string(),
            "002-second.md".to_string(),
        ];
        assert_eq!(get_next_chapter_number(&chapters), 3);
    }

    #[test]
    fn test_get_next_chapter_number_empty() {
        let chapters: Vec<String> = vec![];
        assert_eq!(get_next_chapter_number(&chapters), 1);
    }
}
```

### 2.6 Verification

- [ ] All pure function tests pass
- [ ] Tests run in under 5 seconds
- [ ] `bun run test:run` shows green

---

## Phase 3: Zustand Store Tests

**Goal**: Test state management logic in isolation.

### 3.1 Test Pattern

```typescript
// src/stores/__tests__/viewStore.test.ts
import { describe, it, expect, beforeEach } from "vitest";
import { useViewStore } from "../viewStore";

describe("viewStore", () => {
  beforeEach(() => {
    useViewStore.setState({
      currentView: "editor",
      selectedItemId: null,
    });
  });

  it("showEditor sets view to editor", () => {
    useViewStore.getState().showEditor();
    expect(useViewStore.getState().currentView).toBe("editor");
    expect(useViewStore.getState().selectedItemId).toBeNull();
  });

  it("showCharacter sets view and id", () => {
    useViewStore.getState().showCharacter("char-123");
    expect(useViewStore.getState().currentView).toBe("character");
    expect(useViewStore.getState().selectedItemId).toBe("char-123");
  });

  it("showNote sets view and id", () => {
    useViewStore.getState().showNote("note-456");
    expect(useViewStore.getState().currentView).toBe("note");
    expect(useViewStore.getState().selectedItemId).toBe("note-456");
  });
});
```

### 3.2 Priority Order

1. **viewStore** - Simple state, good starting point
2. **settingsStore** - Persist middleware, side effects
3. **editorStore** - Content management, isDirty tracking
4. **projectStore** - Complex, many Tauri calls (requires mocking)
5. **characterStore** - CRUD operations
6. **notesStore** - CRUD + sync operations

### 3.3 Store with Tauri Mocking Example

```typescript
// src/stores/__tests__/projectStore.test.ts
import { describe, it, expect, beforeEach, vi } from "vitest";
import { useProjectStore } from "../projectStore";
import { invoke } from "@tauri-apps/api/core";

vi.mock("@tauri-apps/api/core");
const mockInvoke = vi.mocked(invoke);

describe("projectStore", () => {
  beforeEach(() => {
    useProjectStore.setState({
      project: null,
      chapters: [],
      selectedChapterId: null,
      isLoading: false,
      error: null,
    });
    mockInvoke.mockReset();
  });

  describe("openProject", () => {
    it("loads project and chapters", async () => {
      mockInvoke
        .mockResolvedValueOnce({ name: "My Novel", author: "Author" }) // open_project
        .mockResolvedValueOnce([
          { filename: "001-ch1.md", title: "Chapter 1" },
        ]); // list_chapters

      await useProjectStore.getState().openProject("/path/to/project");

      expect(useProjectStore.getState().project?.name).toBe("My Novel");
      expect(useProjectStore.getState().chapters).toHaveLength(1);
    });

    it("handles errors", async () => {
      mockInvoke.mockRejectedValueOnce(new Error("Not found"));

      await useProjectStore.getState().openProject("/invalid/path");

      expect(useProjectStore.getState().error).toBeTruthy();
    });
  });
});
```

### 3.4 Verification

- [ ] Each store has 5+ test cases
- [ ] Error paths are tested
- [ ] State transitions verified

---

## Phase 4: Backend Integration Tests

**Goal**: Test Tauri commands with real file system and database (isolated).

### 4.1 Test Project Setup Pattern

```rust
// src-tauri/tests/common/mod.rs
use tempfile::TempDir;
use std::path::PathBuf;

pub fn setup_test_project() -> (TempDir, PathBuf) {
    let temp_dir = TempDir::new().unwrap();
    let path = temp_dir.path().to_path_buf();
    (temp_dir, path)
}

pub fn setup_test_db(path: &PathBuf) {
    let db_path = path.join("database.sqlite");
    crate::database::init_database(&db_path).unwrap();
}
```

### 4.2 Project Commands Tests

```rust
// src-tauri/tests/project_tests.rs
mod common;

use common::*;
use the3thousand_lib::project::*;

#[test]
fn test_create_project_creates_structure() {
    let (temp_dir, path) = setup_test_project();
    let path_str = path.to_string_lossy().to_string();

    create_project(path_str.clone(), "Test Novel".into(), "Author".into()).unwrap();

    assert!(path.join("project.json").exists());
    assert!(path.join("chapters").exists());
    assert!(path.join("database.sqlite").exists());
}

#[test]
fn test_create_chapter() {
    let (temp_dir, path) = setup_test_project();
    let path_str = path.to_string_lossy().to_string();
    create_project(path_str.clone(), "Test".into(), "Author".into()).unwrap();

    save_chapter(path_str.clone(), "002-new-chapter.md".into(), "# New Chapter\n\nContent".into()).unwrap();

    let chapters = list_chapters(path_str).unwrap();
    assert_eq!(chapters.len(), 2); // Initial + new
}

#[test]
fn test_reorder_chapters() {
    let (temp_dir, path) = setup_test_project();
    let path_str = path.to_string_lossy().to_string();
    create_project(path_str.clone(), "Test".into(), "Author".into()).unwrap();

    // Create additional chapters
    save_chapter(path_str.clone(), "002-second.md".into(), "# Second".into()).unwrap();
    save_chapter(path_str.clone(), "003-third.md".into(), "# Third".into()).unwrap();

    // Reorder: move third to first position
    reorder_chapters(path_str.clone(), vec![
        "003-third.md".into(),
        "001-chapter-one.md".into(),
        "002-second.md".into(),
    ]).unwrap();

    let chapters = list_chapters(path_str).unwrap();
    assert_eq!(chapters[0].title, "Third");
}
```

### 4.3 Character Commands Tests

```rust
// src-tauri/tests/character_tests.rs
mod common;

use common::*;
use the3thousand_lib::character::*;

#[test]
fn test_create_and_list_characters() {
    let (temp_dir, path) = setup_test_project();
    let path_str = path.to_string_lossy().to_string();
    setup_test_db(&path);

    let input = CreateCharacterInput {
        name: "Elizabeth Bennet".into(),
        description: Some("Protagonist".into()),
        color: Some("#ff5500".into()),
        group_id: None,
    };

    let character = create_character(path_str.clone(), input).unwrap();
    assert_eq!(character.name, "Elizabeth Bennet");

    let characters = list_characters(path_str).unwrap();
    assert_eq!(characters.len(), 1);
}

#[test]
fn test_delete_character_cascades() {
    let (temp_dir, path) = setup_test_project();
    let path_str = path.to_string_lossy().to_string();
    setup_test_db(&path);

    // Create character with profile
    let char = create_character(path_str.clone(), CreateCharacterInput {
        name: "Test".into(),
        description: None,
        color: None,
        group_id: None,
    }).unwrap();

    update_character_profile(path_str.clone(), char.id.clone(), /* profile fields */).unwrap();

    // Delete should cascade
    delete_character(path_str.clone(), char.id).unwrap();

    let characters = list_characters(path_str).unwrap();
    assert!(characters.is_empty());
}
```

### 4.4 Priority Order

1. **project.rs** - File operations (chapters, scenes, versions)
2. **character.rs** - Database CRUD
3. **notes.rs** - Database CRUD
4. **plot_grid.rs** - Complex relationships
5. **stats.rs** - Time-based operations
6. **wikilinks.rs** - Link resolution

### 4.5 Verification

- [ ] All tests use `tempfile` (no real file pollution)
- [ ] Tests can run in parallel
- [ ] `cargo test` passes in src-tauri

---

## Phase 5: React Component Tests

**Goal**: Test components with mocked stores and Tauri.

### 5.1 Simple Component Test

```typescript
// src/components/__tests__/SyncStatusBadge.test.tsx
import { render, screen } from '@testing-library/react';
import { SyncStatusBadge } from '../SyncStatusBadge';

describe('SyncStatusBadge', () => {
  it('shows synced status', () => {
    render(<SyncStatusBadge status="synced" />);
    expect(screen.getByText(/synced/i)).toBeInTheDocument();
  });

  it('shows modified status', () => {
    render(<SyncStatusBadge status="modified" />);
    expect(screen.getByText(/modified/i)).toBeInTheDocument();
  });
});
```

### 5.2 Form Component Test

```typescript
// src/components/__tests__/NoteForm.test.tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { NoteForm } from '../NoteForm';

vi.mock('../../stores/notesStore');
vi.mock('../../stores/projectStore');
vi.mock('../../stores/viewStore');

describe('NoteForm', () => {
  it('renders new note form', () => {
    render(<NoteForm isNew={true} />);
    expect(screen.getByText(/new note/i)).toBeInTheDocument();
  });

  it('shows save button disabled without title', () => {
    render(<NoteForm isNew={true} />);
    expect(screen.getByRole('button', { name: /save/i })).toBeDisabled();
  });
});
```

### 5.3 Priority Order

1. **SyncStatusBadge** - Simple presentational
2. **NoteForm** - Form with validation
3. **PlotThreadForm** - Form with color picker
4. **CharacterList** - List with CRUD
5. **ChapterList** - List with drag-drop (complex)
6. **Editor** - TipTap integration (most complex)

### 5.4 Verification

- [ ] Components render without errors
- [ ] User interactions trigger store actions
- [ ] Form validations work correctly

---

## Summary: Implementation Order

| Phase | Focus               | Effort   | Tests to Write |
| ----- | ------------------- | -------- | -------------- |
| 1     | Infrastructure      | 1-2 days | 0 (setup only) |
| 2     | Pure Functions      | 1 day    | ~20 tests      |
| 3     | Zustand Stores      | 2-3 days | ~40 tests      |
| 4     | Backend Integration | 2-3 days | ~30 tests      |
| 5     | React Components    | 3-5 days | ~30 tests      |

## Files to Create

```
src/
  test/
    setup.ts
    mocks/
      tauri.ts
  lib/
    __tests__/
      markdown.test.ts
      textStats.test.ts
    textStats.ts (extracted)
  stores/
    __tests__/
      viewStore.test.ts
      projectStore.test.ts
      ...
  components/
    __tests__/
      NoteForm.test.ts
      ...

src-tauri/
  tests/
    common/
      mod.rs
    project_tests.rs
    character_tests.rs
    ...

vitest.config.ts
```

## Commands Reference

```bash
# Frontend tests
bun run test           # Watch mode
bun run test:run       # Single run
bun run test:coverage  # With coverage

# Backend tests
bun run test:rust      # Cargo test
cd src-tauri && cargo test -- --nocapture  # With output
```
