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

Character definition:
I'm building a desktop application to write novels. I've been thinking about how to build the Characters functionality. I feel it's a very important aspect on being able to write a story that is coherent.

I feel physical definition is a very small aspect of what we consider character definition.

When defining a character we should create a profile that answers these questions:
- What do they want most? (External goal)

- What do they need most? (Internal need, often unconscious)

- What are they most afraid of?

- What belief about themselves or the world holds them back?

- How do they typically react when challenged?

- How do they speak when angry/happy/sad?

- What words or phrases do they use repeatedly?

- How do their actions change when under pressure?

Now, our challenge is to define a UI/UX that helps with this definition. I'm not sure a form is the right way of defining a character.

I see these character definitions more like an API for that character than anything else. We don't need to strictly build an API, however, I wonder if it would make sense. For example, I see that we could select some text and check one of these options on a contetual menu regarding character:
Does this match their education and background?
Would they naturally use these specific words?
Is it consistent with their values?

My thought process is that before we can implement some functionality that can help to answer those questions, we need the data necessary to use when asking those questions. This is the challenge: what UI/UX is best to capture as much details as necessary in an unobtrusive way


### Medium Priority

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
