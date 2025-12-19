# 3thousand Desktop - Implementation Plan

## Current Status

### Completed (Phases 1-4)
- ✅ Manuscript label rename (double-click to edit)
- ✅ Chapters with scenes (hybrid file/folder approach)
- ✅ Scene CRUD backend commands
- ✅ Scene selection and editing in UI
- ✅ Add scene (hover + button, inline input)
- ✅ Rename chapter/scene (double-click)

### In Progress: Delete Functionality

Need to add delete UI for:
1. **Scenes** - delete button or context menu on scene items
2. **Chapters** - delete button or context menu on chapter items
3. **Projects** - delete from home screen or project settings

---

## Implementation: Delete UI

### Scenes & Chapters
Add a delete button (trash icon) that appears on hover, with confirmation.

**Files to modify:**
- `src/components/Sidebar/ChapterList.tsx` - Add delete buttons for chapters and scenes

### Projects
Add ability to delete projects from the recent projects list on home screen.

**Files to modify:**
- `src-tauri/src/project.rs` - Add `delete_project` command (removes folder)
- `src/stores/projectStore.ts` - Add `deleteProject` action
- `src/components/HomeScreen.tsx` - Add delete button on recent projects

---

## Future Features (Backlog)

### High Priority
- Drag-drop reordering for scenes and chapters
- Edit project settings (name, author, daily goal)
- Context menus for scene/chapter actions
- Keyboard navigation (arrow keys, Enter, Delete)

### Medium Priority
- Settings panel
    - Font size
    - Font family
    - Light / Dark theme
    - 3thousand login
- Export manuscript (compile all chapters/scenes)
- Compile Chapter view (show all scenes combined)

### Lower Priority
- Import media into notes
- The Plot Grid: visualize story arcs, subplots, and character threads
- Wikilinks: link scenes, characters, and research notes using [[wikilinks]]
- Blinking Cursor Focus

---

## Edge Cases to Handle

1. **Empty folder**: If user deletes all scenes, show "No scenes" message
2. **Filename conflicts**: When converting, ensure no naming collisions
3. **Selected scene deleted**: Fall back to first scene or chapter
4. **Chapter renamed**: Update folder name, keep scene files intact
5. **Delete confirmation**: Warn before deleting chapters with content
