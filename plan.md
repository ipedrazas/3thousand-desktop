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
- ✅ Wikilinks: link scenes, characters, and research notes using [[wikilinks]]
- ✅ Emoji support
- ✅ Contributions Grid (like GitHub)

---

## Future Features (Backlog)

### High Priority

- Wizard helping users how to use different parts of the UI.
- Select text in Scene and add a note "Google Docs Style". This could create a Notes in Notes? It's to help with the review process. Perhaps a "Review Mode" would be best? Investigate/Research?.

### Medium Priority

- Add Total word count (including notes)
- Delete Chapters with scenes (ask for confirmation)
- Plot grid should have 3 columns by default: chapter/scene,
- Example project
- Notes should autosave too.
- Add tests.
- when creating a new scene, we should open it up in the middle panel. When I create a new scene now, I need to click on it in order to display it in the panel.
- The writing activity doesn't work very well, it seems it's not counting... the one in Claude Code looks good. It could be an issue of running the app with bun or using the installed app.
- When creating a note, the autosaving is not triggered until the note is saved.

### Lower Priority

- Export manuscript (compile all chapters/scenes)
- Compile Chapter view (show all scenes combined)
- Context menus for scene/chapter actions
- Keyboard navigation (arrow keys, Enter, Delete)

---

## Edge Cases to Handle

1. **Empty folder**: If user deletes all scenes, show "No scenes" message
2. **Filename conflicts**: When converting, ensure no naming collisions
3. **Selected scene deleted**: Fall back to first scene or chapter
4. **Chapter renamed**: Update folder name, keep scene files intact
5. **Delete confirmation**: Warn before deleting chapters with content
