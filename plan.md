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
---

## Future Features (Backlog)

### High Priority

- Feat: Scenes/Chapters versioning. Implement scene versioning. Creating a new version is a manual change (button). Once a Scene has more tha 1 version, we have to be able to view the different versions, make a version the "Latest" (or the one in use?). We will implement a compare versions, if this makes the task too big, let' do it later. 
We need to think about how to keep versions in the filesystem, since content should stay as markdown. Suggest your solution and plan before implementing it.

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
