# 3thousand Desktop - Implementation Plan

## Current Status

### Completed
- ✅ Manuscript label rename (double-click to edit)
- ✅ Chapters with scenes (hybrid file/folder approach)
- ✅ Scene CRUD backend commands
- ✅ Scene selection and editing in UI
- ✅ Add scene (hover + button, inline input)
- ✅ Rename chapter/scene (double-click)
- ✅ Delete scenes, chapters, and projects
- ✅ Drag-drop reordering for scenes and chapters
- ✅ Project settings modal (name, author, daily goal)
- ✅ Markdown Mode Feature (see details below)

---

## Completed: Markdown Mode Feature ✅

**Problem**: Non-technical users see markdown syntax (`**bold**`, `# headers`) as "weird characters" and find it confusing.

**Solution**: Store content as markdown, but offer three editor modes users can choose in App Settings.

### Editor Modes

| Mode | Description | Target Users |
|------|-------------|--------------|
| **WYSIWYG** (default) | No syntax visible. Bold is bold, headers are big. | Non-technical writers |
| **Obsidian-style** | Inline syntax visible while editing, renders on blur | Markdown-savvy writers |
| **Split view** | Raw markdown on left, live preview on right | Power users, developers |

### Implementation Plan

#### Phase 1: Markdown Round-Trip (Foundation) ✅
- [x] Install conversion libraries (`turndown` for HTML→MD, `marked` for MD→HTML)
- [x] Create `src/lib/markdown.ts` with `toMarkdown()` and `toHTML()` utilities
- [x] Update `editorStore.saveChapter()` to convert HTML→markdown before saving
- [x] Update `editorStore.loadChapter()` to convert markdown→HTML when loading
- [x] Test with existing content - build passes, backend already expects markdown
- [x] Handle edge cases: `isHTML()` helper detects legacy HTML content

#### Phase 2: App Settings - Editor Mode ✅
- [x] Add `editorMode: 'wysiwyg' | 'obsidian' | 'split'` to app settings store
- [x] Add Editor Mode selector in App Settings modal (radio buttons)
- [x] Default to WYSIWYG mode (Rich Text)

#### Phase 3: Split View Mode ✅
- [x] Create `SplitEditor` component with two panes
- [x] Left pane: Raw markdown textarea (monospace font)
- [x] Right pane: Rendered HTML with prose styling
- [x] Sync changes between panes (150ms debounce for preview, 2s for auto-save)
- [x] Wire up mode switching in `Editor/index.tsx`

#### Phase 4: Obsidian-Style Mode ✅
- [x] Create `SyntaxReveal` TipTap extension using ProseMirror decorations
- [x] Show markdown syntax (`**`, `*`, `~~`, `` ` ``) when cursor is near formatted text
- [x] Create `ObsidianEditor` component with the extension
- [x] Add CSS styling for syntax reveal (monospace, muted color)
- [x] Wire up in editor switcher

#### Phase 5: Polish & Edge Cases ✅
- [x] Persist editor mode preference (via Zustand persist middleware)
- [x] Handle mode switching mid-document (content auto-syncs via editorStore)
- [x] Ensure word count works correctly in all modes
- [x] Auto-focus editor at end of document on chapter load (Rich Text + Hybrid)
- [x] Fix Split View sync loop causing spaces to be removed while typing

---

## Future Features (Backlog)

### High Priority

- Character Form needs refactoring. Margins are too big, we need to make the form more modern and appealing.
- Notes: first line is the title. Margins are too big.
- Feat: Scenes/Chapters versioning

### Medium Priority
- Feat (large): 3thousand integration:
    - Login
    - 3thousand.org should be a project
        - Stories --> Chapters
            - Adding new Chapters create new stories.
            - Publish (post it in 3thousand.org)
            - Sync (check if the local story is different from the remote and suggest to update: this needs the versioning feature to be implemented)
        - Notes --> Notes
    - Pull Shared stories (stories shared with the user):
        - This stories are read-only
- Bug: Timer says 15:00, but it starts the countdown at 14:00 
- Feat: Import media into notes

### Lower Priority
- Export manuscript (compile all chapters/scenes)
- Compile Chapter view (show all scenes combined)

- The Plot Grid: visualize story arcs, subplots, and character threads
- Wikilinks: link scenes, characters, and research notes using [[wikilinks]]
- Blinking Cursor Focus
- Context menus for scene/chapter actions
- Keyboard navigation (arrow keys, Enter, Delete)

---

## Edge Cases to Handle

1. **Empty folder**: If user deletes all scenes, show "No scenes" message
2. **Filename conflicts**: When converting, ensure no naming collisions
3. **Selected scene deleted**: Fall back to first scene or chapter
4. **Chapter renamed**: Update folder name, keep scene files intact
5. **Delete confirmation**: Warn before deleting chapters with content
