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
---

## Future Features (Backlog)

### High Priority

### Medium Priority
- 
Feat (large): 3thousand integration:
    - Login
    - Create a local 3thousand.org project if it doesn't exist.
    - 3thousand.org project sync:
        - Pull user's Stories --> Save them as Chapters
            - Adding new Chapters create new stories.
                - Publish (post request to save them in 3thousand.org), let's add the button and shared status in the right panel.
            - Sync (check if the local story is different from the remote and suggest to update: this needs the versioning feature to be implemented) - Let's start with a label in the right panel that shows the status.
        - Pull user's Notes --> Save them as local Notes
    - Pull Shared stories (stories shared with the user):
        - These stories are read-only.
        - We don't have a section for this content. Perhaps we should have a new section on the left panel for Shared content.
    - Let's plan this feature, this is rather large and requires deep thinking. At the end of the day, 3thousand.org could become the remote backend for projects, but currently it only supports one project per user (that's why I mentioned to create a local 3thousand.org project). Once we implement multi-projetc in 3thousand.org, we will expand the sharing functionality to the desktop app.


- Feat: Import media into notes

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
