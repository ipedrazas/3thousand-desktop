# ESLint Fix Plan

This document outlines the plan to fix all 232 ESLint errors found in the codebase.

## Error Categories Summary

1. **Configuration Issues** (1 error)
2. **Promise Handling** (~60 errors)
3. **Nullish Coalescing** (~40 errors)
4. **Template Literal Types** (~30 errors)
5. **Unnecessary Conditions** (~25 errors)
6. **Unsafe Type Usage** (~10 errors)
7. **Other TypeScript Issues** (~66 errors)

---

## Phase 1: Configuration Fixes

### 1.1 Fix postcss.config.js parsing error

- **File**: `postcss.config.js`
- **Error**: File not found in TypeScript project
- **Fix**: Add `postcss.config.js` to ESLint ignores in `eslint.config.js` (already excluded from tsconfig, but ESLint needs it too)

---

## Phase 2: Promise Handling Fixes

### 2.1 Fix floating promises (no-floating-promises)

**Files affected** (~30 instances):

- `src/App.tsx` (1)
- `src/components/AppSettingsModal.tsx` (1)
- `src/components/CharacterForm/ScenariosTab.tsx` (1)
- `src/components/CharacterForm/VoiceLabTab.tsx` (1)
- `src/components/CharacterForm/index.tsx` (1)
- `src/components/Editor/Editor.tsx` (2)
- `src/components/Editor/ObsidianEditor.tsx` (2)
- `src/components/Editor/SplitEditor.tsx` (2)
- `src/components/Editor/extensions/Wikilink.ts` (1)
- `src/components/HomeScreen.tsx` (2)
- `src/components/NoteEditor.tsx` (6)
- `src/components/NoteForm.tsx` (2)
- `src/components/PlotGrid/AddColumnModal.tsx` (2)
- `src/components/PlotGrid/AddRowModal.tsx` (2)
- `src/components/PlotGrid/CellExpandModal.tsx` (1)
- `src/components/PlotGrid/GridCell.tsx` (2)
- `src/components/PlotGrid/PlotGrid.tsx` (1)
- `src/components/PlotThreadForm.tsx` (1)
- `src/components/PrintModal.tsx` (1)
- `src/components/Sidebar/ChapterList.tsx` (3)
- `src/components/Sidebar/CharacterList.tsx` (1)
- `src/components/Sidebar/NoteList.tsx` (1)
- `src/components/Sidebar/PlotThreadList.tsx` (1)
- `src/components/Sidebar/SharedStoriesList.tsx` (1)
- `src/components/StatsPanel/StatsPanel.tsx` (6)

**Strategy**:

- For fire-and-forget promises: Add `void` operator
- For promises that need error handling: Add `.catch()` or wrap in async function
- For promises in useEffect: Use proper async pattern

### 2.2 Fix misused promises (no-misused-promises)

**Files affected** (~50 instances):

- `src/components/AppSettingsModal.tsx` (4)
- `src/components/CharacterForm/OverviewTab.tsx` (1)
- `src/components/CharacterForm/ScenariosTab.tsx` (4)
- `src/components/CharacterForm/VoiceLabTab.tsx` (3)
- `src/components/CharacterForm/index.tsx` (2)
- `src/components/HomeScreen.tsx` (4)
- `src/components/NoteEditor.tsx` (1)
- `src/components/NoteForm.tsx` (2)
- `src/components/PlotGrid/AddColumnModal.tsx` (1)
- `src/components/PlotGrid/AddRowModal.tsx` (1)
- `src/components/PlotGrid/CellExpandModal.tsx` (1)
- `src/components/PlotGrid/GridCell.tsx` (1)
- `src/components/PlotGrid/PlotGrid.tsx` (4)
- `src/components/PlotThreadForm.tsx` (2)
- `src/components/PrintModal.tsx` (1)
- `src/components/Sidebar/ChapterList.tsx` (9)
- `src/components/Sidebar/CharacterList.tsx` (1)
- `src/components/Sidebar/NoteList.tsx` (1)
- `src/components/Sidebar/ProjectSettingsModal.tsx` (1)
- `src/components/Sidebar/SharedStoriesList.tsx` (1)
- `src/components/Sidebar/Sidebar.tsx` (2)
- `src/components/StatsPanel/StatsPanel.tsx` (4)

**Strategy**:

- Wrap async functions in void-returning wrappers: `onClick={() => { void asyncFunction(); }}`
- Or create proper event handlers that handle promises correctly

---

## Phase 3: Nullish Coalescing Fixes

### 3.1 Replace `||` with `??` (prefer-nullish-coalescing)

**Files affected** (~40 instances):

- `src/components/AppSettingsModal.tsx` (1)
- `src/components/CharacterForm/ScenariosTab.tsx` (2)
- `src/components/CharacterForm/VoiceLabTab.tsx` (2)
- `src/components/Editor/extensions/Emoji.ts` (2)
- `src/components/Editor/extensions/Wikilink.ts` (3)
- `src/components/HomeScreen.tsx` (2)
- `src/components/NoteEditor.tsx` (2)
- `src/components/NoteForm.tsx` (1)
- `src/components/PlotGrid/AddRowModal.tsx` (1)
- `src/components/PlotGrid/PlotGrid.tsx` (5)
- `src/components/PrintModal.tsx` (1)
- `src/components/Sidebar/Sidebar.tsx` (2)
- `src/components/StatsPanel/ContributionsGrid.tsx` (3)
- `src/components/StatsPanel/StatsPanel.tsx` (2)
- `src/stores/authStore.ts` (2)
- `src/stores/characterStore.ts` (5)
- `src/stores/plotGridStore.ts` (1)
- `src/stores/projectStore.ts` (1)
- `src/stores/sharedStoriesStore.ts` (1)
- `src/stores/versionsStore.ts` (3)

**Strategy**: Replace `||` with `??` where appropriate (only when checking for null/undefined, not falsy values)

---

## Phase 4: Template Literal Type Fixes

### 4.1 Fix invalid template literal expressions (restrict-template-expressions)

**Files affected** (~30 instances):

- `src/components/AppSettingsModal.tsx` (1)
- `src/components/CharacterForm/AccordionField.tsx` (2)
- `src/components/Editor/extensions/Emoji.ts` (4)
- `src/components/Editor/extensions/Wikilink.ts` (4)
- `src/components/PlotGrid/CellExpandModal.tsx` (3)
- `src/components/PrintModal.tsx` (4)
- `src/components/StatsPanel/StatsPanel.tsx` (9)
- `src/lib/api.ts` (6)
- `src/stores/settingsStore.ts` (1)
- `src/stores/syncStore.ts` (2)

**Strategy**:

- Convert numbers to strings: `${num.toString()}` or `${String(num)}`
- Handle null/undefined: `${value ?? ''}` or `${value?.toString() ?? ''}`

---

## Phase 5: Unnecessary Condition Fixes

### 5.1 Remove unnecessary conditionals (no-unnecessary-condition)

**Files affected** (~25 instances):

- `src/components/AppSettingsModal.tsx` (2)
- `src/components/CharacterForm/ScenariosTab.tsx` (2)
- `src/components/Editor/Editor.tsx` (3)
- `src/components/Editor/ObsidianEditor.tsx` (3)
- `src/components/Editor/extensions/SyntaxReveal.ts` (1)
- `src/components/NoteEditor.tsx` (6)
- `src/components/NoteForm.tsx` (0 - none found)
- `src/components/PlotGrid/PlotGrid.tsx` (1)
- `src/components/PrintModal.tsx` (1)
- `src/components/Sidebar/ChapterList.tsx` (1)
- `src/components/Sidebar/NoteList.tsx` (1)
- `src/components/SyncStatusBadge.tsx` (2)

**Strategy**:

- Remove unnecessary optional chaining (`?.`) when value is non-nullish
- Remove unnecessary conditionals that are always true/false
- Fix type guards or type assertions if needed

---

## Phase 6: Unsafe Type Usage Fixes

### 6.1 Fix unsafe any usage (no-unsafe-argument, no-unsafe-member-access, no-unsafe-call, no-unsafe-return)

**Files affected** (~10 instances):

- `src/components/Editor/extensions/Emoji.ts` (4)
- `src/components/Editor/extensions/Wikilink.ts` (1)
- `src/components/PrintModal.tsx` (1)
- `src/lib/api.ts` (1)

**Strategy**:

- Add proper type assertions or type guards
- Use `unknown` instead of `any` and narrow types
- Add proper type definitions

---

## Phase 7: Other TypeScript Issues

### 7.1 Fix deprecated API usage (no-deprecated)

- `src/components/AppSettingsModal.tsx`: Replace `navigator.platform` with alternative

### 7.2 Fix empty functions (no-empty-function)

- `src/components/Editor/extensions/Wikilink.ts`: Add implementation or remove
- `src/test/setup.ts`: Add comment explaining why empty

### 7.3 Fix require-await (require-await)

- `src/components/Editor/extensions/Wikilink.ts`: Remove async or add await
- `src/test/__tests__/setup.test.ts`: Remove async or add await

### 7.4 Fix await-thenable (await-thenable)

- `src/components/StatsPanel/StatsPanel.tsx`: Remove await from non-promise

### 7.5 Fix no-extraneous-class (no-extraneous-class)

- `src/lib/api.ts`: Convert class to object/namespace

### 7.6 Fix no-misused-spread (no-misused-spread)

- `src/lib/api.ts`: Fix spread operator usage on array

### 7.7 Fix only-throw-error (only-throw-error)

- `src/lib/api.ts`: Throw Error objects instead of strings/other types

### 7.8 Fix no-invalid-void-type (no-invalid-void-type)

- `src/lib/api.ts`: Fix void type usage

### 7.9 Fix no-non-null-assertion (no-non-null-assertion)

- `src/main.tsx`: Replace `!` with proper null check

### 7.10 Fix prefer-promise-reject-errors (prefer-promise-reject-errors)

- `src/test/mocks/tauri.ts`: Reject with Error object

---

## Implementation Order

1. **Phase 1**: Configuration (quick fix)
2. **Phase 2**: Promise handling (most critical, affects many files)
3. **Phase 3**: Nullish coalescing (straightforward replacements)
4. **Phase 4**: Template literals (straightforward conversions)
5. **Phase 5**: Unnecessary conditions (requires type analysis)
6. **Phase 6**: Unsafe types (requires careful type work)
7. **Phase 7**: Other issues (various fixes)

---

## Testing Strategy

After each phase:

1. Run `bunx eslint` to verify fixes
2. Run tests to ensure no regressions
3. Check TypeScript compilation

---

## Estimated Effort

- Phase 1: 5 minutes
- Phase 2: 2-3 hours (most complex)
- Phase 3: 30 minutes
- Phase 4: 45 minutes
- Phase 5: 1 hour
- Phase 6: 1 hour
- Phase 7: 1 hour

**Total**: ~6-7 hours
