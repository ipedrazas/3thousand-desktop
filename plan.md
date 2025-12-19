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

---

## Future Features (Backlog)

### High Priority
- Context menus for scene/chapter actions
- Keyboard navigation (arrow keys, Enter, Delete)

### Medium Priority
- App settings panel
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
