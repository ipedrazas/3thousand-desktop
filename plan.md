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
- ✅ Markdown mode (Rich text, Hybrid, Split View)
- ✅ Version Control
- ✅ Character Management
- ✅ About Page with "Send Feedback" button
---

## Future Features (Backlog)

### High Priority
- Wizard helping users how to use different parts of the UI.

### Medium Priority

- Add Total word count (including notes)
- If a Chapter is used in a plotgrid, details should not be lost when adding scenes. It should move to the scene's with the chapter's name.
- Delete Chapters with scenes (ask for confirmation)
- Link Notes to chapters or scenes.

### Lower Priority
- Export manuscript (compile all chapters/scenes)
- Compile Chapter view (show all scenes combined)
- The Plot Grid: visualize story arcs, subplots, and character threads
- Wikilinks: link scenes, characters, and research notes using [[wikilinks]]
- Context menus for scene/chapter actions
- Keyboard navigation (arrow keys, Enter, Delete)

---

## Edge Cases to Handle

1. **Empty folder**: If user deletes all scenes, show "No scenes" message
2. **Filename conflicts**: When converting, ensure no naming collisions
3. **Selected scene deleted**: Fall back to first scene or chapter
4. **Chapter renamed**: Update folder name, keep scene files intact
5. **Delete confirmation**: Warn before deleting chapters with content
