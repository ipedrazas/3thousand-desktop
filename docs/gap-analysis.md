# 3thousand Desktop — Gap Analysis

**Date:** 2026-07-05
**Version analyzed:** 0.1.2 (branch `main`, commit `58644bd`)
**Purpose:** Consolidated analysis of the current state of the app, its gaps, and candidate improvements. Each item in §7 is scoped so it can be turned into a detailed implementation plan.

> **Decision (2026-07-05):** Cloud integration / remote projects (§5, Track C) are **deferred**. The current focus is a great local experience; the cloud relationship will be redesigned carefully later. §4–§5 are kept as the post-mortem and design starting point for when that work resumes.

---

## 1. Executive summary

3thousand Desktop is a Tauri v2 + React 19 + TipTap + Zustand writing app with a Rust backend. The core writing loop — projects, chapters/scenes, three editor modes, characters, notes, plot grid/threads, versions, stats — is genuinely mature. The main problems cluster in four areas:

1. **The 3thousand.org integration is structurally misconceived.** It grafts a flat, story-centric remote API onto a hierarchical, project-centric local model via a single hardcoded "cloud project". The result is a feature that is manual-only, conflict-prone (push is last-write-wins), and half-wired (notes sync and the entire TypeScript API client are dead code). The user suggestion — **replace the sync integration with a "remote project" concept** — is the right direction and is designed in §5.
2. **Data-integrity foundations are weak.** No SQLite transactions, foreign keys never enabled (all `ON DELETE CASCADE` clauses are inert), renames orphan every table keyed by `chapter_filename`, timestamp-hex IDs, and a hand-rolled date function that ignores leap years and timezones (the likely cause of the "writing activity doesn't count properly" bug in `plan.md`).
3. **Security posture is loose for an app that holds credentials.** CSP disabled, `$HOME/**` read/write granted to the webview, tokens stored as plaintext JSON in the _wrong_ app-data directory (bundle-identifier mismatch).
4. **Expected writing-app features are missing.** No manuscript export/compile of any kind, no automatic snapshots/backups, no conflict-resolution UI, no find-and-replace, wikilinks don't work in the manuscript editors, and errors are swallowed silently across all stores.

---

## 2. Current state

### 2.1 Architecture

| Layer   | Stack                                          | Notes                                                                                                                                                     |
| ------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UI      | React 19, Tailwind v4, TipTap 3, dnd-kit       | ~17.7k LOC, no router (hand-rolled `viewStore` switch)                                                                                                    |
| State   | 15 Zustand stores                              | Only `settingsStore` persists (localStorage); cross-store calls via `getState()` create hidden coupling                                                   |
| Backend | Rust, Tauri v2, ~112 commands in 11 modules    | All data access via `invoke`; `tauri-plugin-sql` registered but unused by the frontend                                                                    |
| Storage | Markdown files + per-project `database.sqlite` | Manuscript text on disk (`chapters/NNN-slug.md`, scene folders); structured data (characters, notes, plot grid, versions, stats, sync metadata) in SQLite |
| Remote  | `https://3thousand.org` REST API (hardcoded)   | HTTP done in Rust via `reqwest`; JWT auth with refresh                                                                                                    |

Content pipeline: files are Markdown; the editor loads MD→HTML (`marked`) and saves HTML→MD (`turndown`). Round-tripping is lossy at the margins and each of the three editor components duplicates the autosave/save-shortcut/typewriter logic.

### 2.2 Feature inventory and maturity

| Feature                                                       | Maturity | Notes                                                                       |
| ------------------------------------------------------------- | -------- | --------------------------------------------------------------------------- |
| Chapters & scenes (CRUD, DnD reorder, folder conversion)      | ★★★★     | Most developed area (`ChapterList.tsx`, `project.rs`)                       |
| Editor modes (WYSIWYG / Obsidian-style / Split)               | ★★★★     | Solid; logic duplicated 3×; typewriter mode missing from SplitEditor        |
| Focus mode, typewriter mode, emoji autocomplete               | ★★★★     | Working                                                                     |
| Stats panel (goals, contributions grid, Pomodoro timer)       | ★★★★     | Dense (`StatsPanel.tsx`, 1013 lines); daily-date bug upstream in `stats.rs` |
| Characters (groups, psychology profile, voice lab, scenarios) | ★★★★     | Feature-rich; description is a plain textarea                               |
| Notes (categories, rich editor, images, wikilinks)            | ★★★★     | The only editor with images and working wikilinks                           |
| Plot grid (columns/rows/cells, optimistic updates)            | ★★★      | Functional                                                                  |
| Plot threads                                                  | ★★★      | Basic                                                                       |
| Versions (manual snapshots, restore, labels)                  | ★★★      | Manual-only; breaks after chapter rename (path reconstruction)              |
| Wikilinks + backlinks                                         | ★★       | **Only wired into the note editor** — inert in manuscript editors           |
| Find                                                          | ★★★      | No replace, no regex/whole-word                                             |
| Print                                                         | ★★       | Single chapter/scene only; ignores app font settings                        |
| Cloud sync / shared stories / auth                            | ★★       | See §4                                                                      |
| Settings, theming, home screen                                | ★★★      | Light theme is a brittle hand-written CSS override block                    |

### 2.3 Test coverage

- **Frontend:** ~182 tests over 5 stores (`editorStore`, `projectStore`, `viewStore`, `notesStore`, `settingsStore`) and 2 libs (`markdown`, `textStats`). **Zero component tests; 10 of 15 stores untested** — including every sync/auth/wikilinks/stats store.
- **Rust:** decent unit coverage for `project`, `character`, `notes`, `stats`, `plot_grid`, `database`, and `sync` pure helpers. **Zero tests** for `auth.rs`, `wikilinks.rs`, `plot_thread.rs`, `images.rs`, and all network code (`mockito` is declared but unused).
- Untested paths coincide with the buggiest areas (sync, renames, stats dates).

---

## 3. Gap analysis — platform & data integrity

These are foundation issues; most feature work in §6 sits on top of them.

### 3.1 Database integrity (High severity)

| Gap                                 | Detail                                                                                                                                                                                                                                                                                                                   | Where                                                    |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| Foreign keys never enabled          | **Fixed in A1, with a correction:** the bundled SQLite compiles with FK enforcement ON by default, so cascades were firing incidentally. The A1 connection layer makes enforcement explicit and disables it during migrations, where the legacy plot-grid table rebuild would otherwise cascade-delete all cells.        | `database.rs` (all connection opens)                     |
| No transactions                     | Multi-step operations (restore version, sync note links, pull stories, reorder renames) run as separate autocommit statements; a mid-operation failure leaves partial state.                                                                                                                                             | `project.rs:984-1013`, `wikilinks.rs:300-338`, `sync.rs` |
| Rename orphans associations         | `chapter_characters`, `chapter_plot_threads`, `scene_versions`, `sync_metadata`, `plot_grid_rows`, `note_links` are keyed by `chapter_filename`/`scene_filename` strings. Renaming or reordering a chapter/scene changes the filename and silently orphans all of them — including making old version files unreachable. | `project.rs` rename/reorder                              |
| Fragile IDs                         | `generate_id()` is hex of a nanosecond wall-clock timestamp — collision-prone, not a UUID.                                                                                                                                                                                                                               | `database.rs:283`                                        |
| Broken date math                    | `today()` is hand-rolled `days/365` arithmetic: no leap years, no timezone. `daily_stats.date` (a primary key) drifts — **this is almost certainly the "writing activity doesn't count well" bug already noted in `plan.md`**.                                                                                           | `stats.rs:27-54`                                         |
| No schema versioning                | No `PRAGMA user_version` or migration table; one bespoke string-parsed migration exists. Every future schema change needs custom detection code.                                                                                                                                                                         | `database.rs:215-280`                                    |
| Connection churn / no busy handling | Every command opens a fresh connection and re-runs full `CREATE TABLE` + migration logic; no WAL, no busy timeout → `SQLITE_BUSY` surfaces as a raw error string under concurrent commands.                                                                                                                              | all modules                                              |
| No backup story                     | `delete_project` is an unguarded `remove_dir_all`; autosave overwrites files with no rolling backup; versions are manual-only and don't cover the DB.                                                                                                                                                                    | `project.rs:172-174`                                     |

### 3.2 Security (High severity)

| Gap                      | Detail                                                                                                                                                                                          | Where                             |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| CSP disabled             | `app.security.csp: null`                                                                                                                                                                        | `tauri.conf.json:25`              |
| Over-broad capabilities  | `fs:allow-read`/`allow-write` on `$HOME/**`, `$DOCUMENT/**`, `$APPDATA/**` plus `sql:default` and asset-protocol scope `$HOME/**` — the webview can read/write nearly the whole home directory. | `capabilities/default.json`       |
| Plaintext tokens         | Access + refresh tokens and full user object in `auth.json`, default file permissions, no keychain.                                                                                             | `auth.rs:44-65`                   |
| App-data dir mismatch    | Bundle id is `org.the3thousand.desktop` but `auth.rs:48` hardcodes `uk.alacasa.gitea.3thousand-desktop` — auth and recents live in two different app-data directories.                          | `auth.rs:48`, `tauri.conf.json:5` |
| Token plumbed through JS | Frontend fetches the raw token (`get_access_token`, no expiry check) and passes it back into sync commands, crossing the webview boundary unnecessarily.                                        | `auth.rs:197`, `syncStore.ts:48`  |
| Path handling            | `save_image` accepts arbitrary extension strings; `delete_image` prefix check doesn't canonicalize (`images/../` not blocked); commands trust caller-supplied paths.                            | `images.rs`                       |

### 3.3 Error handling & robustness (Medium severity)

- Pervasive `catch (err) { console.error(...) }` in every store — failed saves, reorders, and loads are **silent no-ops** for the user (83 console calls in non-test code). No toast/notification system exists.
- No React error boundary — any render/invoke throw white-screens the app.
- Rust returns stringly-typed errors (`Result<T, String>`); production `.unwrap()` on system time in `auth.rs:112,156,185`.
- Word count = whitespace token count, so Markdown syntax counts as words.

---

## 4. Gap analysis — the 3thousand.org integration

### 4.1 Why it hasn't worked

**Impedance mismatch.** The remote API (`docs/swagger.json`) is a _community platform_: flat stories with versions, tags, sharing, favorites, feedback, events. The desktop app is a _manuscript tool_: projects containing ordered chapters containing scenes, plus characters/notes/plot metadata. The current bridge — one hardcoded singleton "cloud project" at `~/Documents/3thousand-projects/3thousand.org/` where each remote story becomes a chapter file — satisfies neither model:

- A novel's chapters make no sense as independent public stories; independent stories make no sense as chapters of one manuscript.
- None of the desktop's actual value (scenes, characters, plot grid, notes, versions) participates in sync.
- The server's own version-history API (`/api/stories/{id}/versions`, `set-current`) is completely unused; the client reimplements weaker versioning locally.

**Mechanical defects** (all in `sync.rs` / `syncStore.ts` / `authStore.ts`):

| Defect                             | Detail                                                                                                                                                                                                                             |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Push is last-write-wins            | `push_chapter` PUTs unconditionally, ignoring `remote_version` — can silently clobber newer remote content (`sync.rs:262-296`).                                                                                                    |
| Conflicts are dead ends            | Pull detects conflicts and shows a count/badge, but there is **no resolution UI or command** whatsoever.                                                                                                                           |
| Manual-only                        | Sync happens only via "Sync now" (pull) and per-chapter publish buttons. No sync-on-save, background sync, or startup sync.                                                                                                        |
| Unstable content hash              | Change detection uses Rust `DefaultHasher` — non-cryptographic and not stable across Rust versions/platforms (`sync.rs:47`).                                                                                                       |
| No pagination                      | `limit=100` hardcoded; users with >100 stories/notes silently lose data on pull.                                                                                                                                                   |
| No retry / no 401 handling in Rust | Every request is single-shot; expired tokens go out (no expiry check in `get_access_token`) and fail with raw error text. The only refresh-retry logic lives in `lib/api.ts` — which is **entirely dead code** (imported nowhere). |
| Notes sync is unreachable          | `pull_notes`/`push_note`/`get_notes_sync_status` are implemented and registered but have no UI callers; notes pull marks existing remote notes "unchanged" forever (no version check).                                             |
| Partial-sync risk                  | `pull_stories` writes files + DB rows per story in a loop with no transaction; mid-loop failure leaves mixed state. Filename allocation (`get_next_chapter_number`) is not atomic.                                                 |
| Lossy round-trip                   | Titles are folded into `# title` headers on pull and re-extracted on push; formatting flattens (SharedStoryViewer renders paragraphs by splitting on `\n\n`, no Markdown rendering).                                               |
| Silent failures                    | Cloud-project creation failure on login is swallowed; `getStory` failures only `console.error`.                                                                                                                                    |
| Spec drift                         | swagger says `/auth/signin`; code calls `/api/auth/signin`. Swagger needs re-verification against production before any new work.                                                                                                  |

### 4.2 Verdict

Incremental fixes to the current design would still leave the wrong abstraction. **Recommendation: deprecate the singleton cloud-project sync and rebuild the relationship around _remote projects_ (§5), keeping only auth and the read-only "shared with me" browser from the current code.**

---

## 5. Proposal: Remote Projects (deferred)

> Kept as a design sketch for when cloud work resumes. Nothing in this section is currently scheduled.

The user suggestion reframed: instead of _syncing_ a special local project with 3thousand.org, any project can be **backed by a remote location**. Opening, editing, and saving work identically; the difference is where the truth lives and when it's reconciled.

### 5.1 Model

```
Project
├── kind: "local" | "remote"
├── local:  path on disk (today's model, unchanged)
└── remote: server project/story-set + a local working copy (cache)
            ~/Documents/3thousand-projects/.remote/<remote-project-id>/
```

- **A remote project is a first-class project**, listed on the home screen alongside local ones (with a cloud glyph), opened the same way. `is_cloud_project`/`remote_user_id` on `ProjectConfig` already point in this direction and can be generalized to `origin: { kind, remote_id, base_url }`.
- **Local working copy as cache**: editing is always against local files (offline-first, no latency in the typing path). A per-file journal (`base_version`, `base_hash`, `dirty`) replaces today's `sync_metadata`.
- **Explicit checkpoint semantics, not continuous sync**: a remote project has _Open (pull latest)_, _Save to remote (push checkpoint)_, and _Update from remote_ actions, plus optional push-on-close. This matches the server's story-version model (`POST /api/stories/{id}/versions`, `set-current`) far better than silent merge attempts, and makes conflicts rare and legible: "the remote changed since you opened — keep mine / take theirs / view both."
- **Publishing is a separate, deliberate act**: "Publish chapter as story" (choosing privacy level, tags) becomes an export-style flow, not a side effect of sync. This preserves the community use-case cleanly.

### 5.2 Server-side requirement (important dependency)

The current API has no "project" resource. Two options:

1. **Preferred — add a project/collection resource server-side** (`/api/projects` with ordered story members, or a `project_id` + `sort_order` on stories). Clean mapping, enables the web platform to grow a manuscript view later.
2. **Client-only fallback — project manifest as a story**: one designated story (or note) holds a JSON manifest (chapter order, scene structure, metadata version); chapters are member stories referenced by ID; tags like `project:<id>` aid discovery. Works against today's API, but the manifest is a write-contention hot spot and invisible/fragile on the website.

A decision on this is the first gate for the remote-projects plan. If server work is possible, option 1 collapses most of the complexity.

### 5.3 What carries over vs. gets retired

| Keep                                                                                                   | Retire                                                                               |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| Auth flow (move tokens to OS keychain, fix app-dir mismatch, add expiry check + Rust-side 401 refresh) | Singleton cloud project (`create_cloud_project`, `cloud_project_exists`, fixed path) |
| "Shared with me" read-only browser (add Markdown rendering)                                            | Per-chapter publish-as-sync buttons                                                  |
| Pull/push HTTP plumbing in `sync.rs` (rewritten around versions + ETag-style guards)                   | `sync_metadata` hash-diff model and `DefaultHasher`                                  |
| `SyncStatusBadge` visual language                                                                      | Dead `lib/api.ts` client, dead notes-sync path (fold into remote projects or delete) |

### 5.4 Conflict policy (v1)

- Push sends `remote_version` as a precondition; server (or client pre-check via GET) rejects stale pushes.
- On rejection: dialog with three options — _overwrite remote_, _take remote (local becomes a version snapshot first)_, _keep both (duplicate chapter)_. No automatic merging in v1.
- Every push and every conflict resolution creates a version snapshot locally **and** a server-side story version, so nothing is ever silently lost.

---

## 6. Gap analysis — product features

Ordered by expected user impact.

### 6.1 Missing table-stakes features

| #   | Gap                                           | Notes                                                                                                                                                                                                                                                                                                                                  |
| --- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | **Manuscript export / compile**               | No PDF/DOCX/EPUB/Markdown export; print is single chapter/scene only. Already in `plan.md` backlog ("compile all chapters/scenes"). Server even offers `/api/stories/{id}/pdf` and `/api/stories/export/zip` for remote content. Start with: compile to single Markdown/HTML → print/PDF via existing print pipeline; DOCX/EPUB later. |
| F2  | **Automatic snapshots & backup**              | Versions are manual. Add time/word-delta-based auto-snapshots (e.g. every N minutes of activity or on chapter switch), a project-level backup (zip to a user-chosen dir), and soft-delete (trash) instead of `remove_dir_all`.                                                                                                         |
| F3  | **Wikilinks in manuscript editors**           | The extension, suggestion popup, and backlinks all exist — they're just not registered in `Editor.tsx`/`ObsidianEditor.tsx`/`SplitEditor.tsx`. High value, low cost.                                                                                                                                                                   |
| F4  | **Find & replace**                            | FindBar has no replace, regex, or whole-word; also add project-wide search (all chapters/notes) — currently find is per-document only.                                                                                                                                                                                                 |
| F5  | **Error surfacing (toasts) + error boundary** | Prerequisite for everything else feeling trustworthy; converts the 83 silent `console.error` paths into visible, actionable feedback.                                                                                                                                                                                                  |
| F6  | **Conflict-resolution UI**                    | Needed regardless of §5 timing, since conflicts are already produced today.                                                                                                                                                                                                                                                            |

### 6.2 Backlog items from `plan.md` (still valid)

- Review mode / inline comments ("Google Docs style" annotations on selections) — high priority in plan; genuinely differentiating for the revision phase.
- Relationship canvas (nodes/edges for characters & plot) — plan backlog.
- Onboarding wizard + example project.
- Delete-chapter confirmation when it contains scenes; plot grid default columns; context menus; keyboard navigation.
- Writing-activity counting bug — root cause identified: `stats.rs` `today()` (§3.1); fix there rather than in the UI.

### 6.3 Polish / consistency

| #   | Gap                                                                                                                                                          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| P1  | Images work only in notes — manuscript editors include the Image extension but no insertion path; `btoa(String.fromCharCode(...))` overflows on large files. |
| P2  | Three editors duplicate autosave/typewriter/shortcut logic — extract a shared hook before adding any editor feature (F3, F4 both touch all three).           |
| P3  | Spellcheck inconsistent (`spellCheck={false}` in SplitEditor, browser-default elsewhere) — make it a setting.                                                |
| P4  | Light theme is a hand-maintained CSS override block; migrate to Tailwind dark-mode variants or CSS custom properties.                                        |
| P5  | Duplicate/divergent entity types (two `Character` shapes, snake_case vs camelCase mixing across stores) — define one typed boundary layer.                   |
| P6  | Accessibility: no aria attributes, no focus traps in modals, icon-only buttons.                                                                              |
| P7  | Print modal ignores app font settings; no whole-manuscript print (folds into F1).                                                                            |
| P8  | Project creation location is fixed; no i18n.                                                                                                                 |
| P9  | Word-count method counts Markdown syntax; goals limited to a single daily target (no project target/deadline).                                               |

---

## 7. Prioritized roadmap

Each row is intended to become one detailed implementation plan. Severity/impact ordering within tracks; tracks A and B can proceed in parallel; C depends on a server-side decision.

### Track A — Foundations (do first; everything else stands on this)

| Plan                           | Scope                                                                                                                                                                                                                              | Key files                                                                              | Size |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ---- |
| **A1. SQLite hardening**       | Enable `foreign_keys` + WAL + busy timeout; one shared connection helper; wrap multi-step ops in transactions; introduce `PRAGMA user_version` migrations; switch `generate_id()` to UUIDv7                                        | `database.rs`, all Rust modules                                                        | M    |
| **A2. Rename-safe references** | Introduce stable chapter/scene IDs (or update all dependent tables inside the rename transaction); fix version-file path reconstruction                                                                                            | `project.rs`, `database.rs`, dependent tables                                          | M–L  |
| **A3. Stats date fix**         | Replace hand-rolled `today()` with a proper local-timezone date (chrono); migration for drifted `daily_stats` rows; fixes the known activity-count bug                                                                             | `stats.rs`                                                                             | S    |
| **A4. Error surfacing**        | Toast/notification store + component; React error boundary; convert silent `catch` blocks; typed Rust errors (`thiserror` + serialized enum)                                                                                       | all stores, `App.tsx`, Rust modules                                                    | M    |
| **A5. Security pass**          | Enable CSP; narrow fs capabilities to project dirs + app data; move tokens to OS keychain (`keyring` crate); fix app-data dir mismatch; stop passing tokens through JS (Rust reads its own token, checks expiry, refreshes on 401) | `tauri.conf.json`, `capabilities/default.json`, `auth.rs`, `sync.rs`, sync/auth stores | M    |
| **A6. Editor unification**     | Extract shared autosave/save-shortcut/typewriter/content-sync hook used by all three editors; prerequisite for F3/F4/P1                                                                                                            | `src/components/Editor/*`                                                              | M    |

### Track B — Writer-facing features (independent of remote work)

| Plan                                    | Scope                                                                                                                               | Size |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ---- |
| **B1. Compile & export**                | Manuscript compile (ordered chapters/scenes → single MD/HTML), whole-manuscript print/PDF, per-format options; DOCX/EPUB as stretch | M–L  |
| **B2. Auto-snapshots & backup**         | Auto-versioning triggers, project zip backup, trash instead of hard delete                                                          | M    |
| **B3. Wikilinks everywhere**            | Register Wikilink extension + link-target loading in all editors (after A6); images in manuscript editors                           | S–M  |
| **B4. Find & replace + project search** | Replace in current doc; project-wide search across chapters/notes (Rust-side grep)                                                  | M    |
| **B5. Review mode**                     | Inline comments anchored to selections (TipTap marks + SQLite table), review sidebar; from plan.md high-priority                    | L    |
| **B6. Onboarding**                      | Example project + first-run wizard                                                                                                  | S–M  |

### Track C — Remote projects (**deferred** — revisit after Tracks A/B stabilize)

| Plan                             | Scope                                                                                                                                                                         | Depends on |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| **C0. API decision & spec sync** | Decide project-resource approach (§5.2, option 1 vs 2); re-verify swagger against production; define version-precondition semantics                                           | —          |
| **C1. Auth hardening**           | Keychain storage, expiry-aware token access, Rust-side refresh-on-401, delete dead `lib/api.ts`                                                                               | A5         |
| **C2. Remote project core**      | `origin` field on ProjectConfig; open/clone remote project into managed working copy; home-screen listing; retire singleton cloud project (with migration for existing users) | C0, A1     |
| **C3. Checkpoint push/pull**     | Versioned push with stale-push rejection, transactional pull with pagination, per-file journal replacing `sync_metadata`, SHA-256 hashing                                     | C2         |
| **C4. Conflict resolution UI**   | Keep-mine / take-theirs / keep-both dialog; snapshot-before-resolve guarantee                                                                                                 | C3         |
| **C5. Publish flow**             | Deliberate "publish as story" (privacy, tags) decoupled from sync; Markdown rendering in SharedStoryViewer                                                                    | C2         |

### Track D — Quality (continuous)

- **D1.** Store tests for the untested 10 stores, prioritizing sync/auth once Track C lands (per `testing.md` phases 3–5).
- **D2.** Rust tests for `auth`, `wikilinks`, `images`, `plot_thread`; HTTP tests with the already-declared `mockito`; regression tests for A1–A3 invariants (cascades fire, renames keep associations, dates roll correctly).
- **D3.** Component tests for the highest-risk components (ChapterList, StatsPanel, editors).

### Suggested sequencing (local-first, Track C deferred)

1. **A3 + A4** (small, immediately visible: stats bug fixed, errors become visible)
2. **A1 + A2** (data integrity before building on the DB)
3. **A6 → B3 → B4** (editor consolidation unlocks cheap wins)
4. **A5** (security pass stands on its own: CSP, capabilities, token storage — worthwhile even with sync parked, since auth/login still exists in the app)
5. **B1, B2** (export and backup — the biggest missing local features)
6. **B5, B6** after the above stabilize
7. **Track C** only after a deliberate design round (start at C0)

**Done (2026-07-05):** the existing sync UI (Account tab, publish buttons, "Sync now" panel, "Shared with me", startup auth) is hidden behind `CLOUD_SYNC_ENABLED` in `src/lib/featureFlags.ts` — flip to `true` to restore it. All sync/auth code paths remain intact.

---

## 8. Open questions (deferred with Track C, except #5)

1. Can the 3thousand.org server gain a project/collection resource, or must remote projects be client-simulated over stories (§5.2)?
2. Should existing users' singleton cloud project be migrated into a remote project automatically, or offered as a one-time import?
3. What syncs beyond manuscript text — characters, notes, plot grid? (Proposal: v1 syncs manuscript only; metadata stays local until the server has a home for it.)
4. Is multi-device editing by the same user in scope for v1, or is the remote strictly checkpoint/backup/publish? (Checkpoint-only keeps C3/C4 dramatically simpler.)
5. Word-count semantics: switch to prose-only counting (strip Markdown) globally, and does that need to match the server's `word_count`?

Remaining from the roadmap: A5 (security pass — CSP, capabilities, keychain), B5 (review mode — the big differentiator, worth a planning session first), B6 (onboarding/example project), and D-track test backfill. No urgency on my recommendation — A5 is the responsible next one, B5 the exciting one.
