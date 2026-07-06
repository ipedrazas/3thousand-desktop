# Plan: SQLite Hardening & Rename-Safe References (A1 + A2)

> Source PRD: `docs/gap-analysis.md` §3.1 (database integrity) and §7 Track A, items A1 and A2.

> **Status: COMPLETE (2026-07-06).** All five phases implemented and merged.
> Note discovered in Phase 1: the bundled SQLite ships with foreign keys ON
> by default, so enforcement was already active incidentally; the connection
> layer makes it explicit and — critically — disables it during migrations,
> where the legacy plot-grid rebuild would otherwise cascade-delete cells.

## Architectural decisions

Durable decisions that apply across all phases:

- **Connection layer**: a single `open_project_db(project_path)` helper in the database module is the only way any Rust module obtains a connection to a project's `database.sqlite`. It applies `PRAGMA foreign_keys=ON`, `PRAGMA journal_mode=WAL`, and `PRAGMA busy_timeout=5000` on every open, and runs pending migrations only when `PRAGMA user_version` is behind the current schema version.
- **Migrations**: the `user_version` scheme introduced in A3 (v1 = daily_stats date correction) is the migration mechanism. Migrations are an ordered list of numbered steps, applied in sequence inside transactions. The legacy string-parsed plot-grid-rows migration is absorbed into this scheme. No migration is ever edited after shipping; fixes are new versions.
- **IDs**: `generate_id()` produces UUIDv7 strings (time-sortable, collision-safe). Existing timestamp-hex IDs remain valid — IDs are opaque strings everywhere.
- **Files remain the source of truth**: chapters/scenes stay as Markdown files with numeric-prefix filenames encoding order (`NNN-slug.md`). Ordering is NOT moved into SQLite or a manifest.
- **Rename safety strategy: cascade, not stable IDs.** Filenames remain the keys in the six dependent tables (`chapter_characters`, `chapter_plot_threads`, `scene_versions`, `sync_metadata`, `plot_grid_rows`, `note_links`). Every operation that changes a filename (rename, reorder, chapter→folder conversion) updates all dependent rows and the corresponding `.versions/` directories within the same operation: filesystem rename first, then one DB transaction; on DB failure the filesystem rename is reverted (best effort). Stable chapter/scene IDs are explicitly out of scope (revisit if/when remote projects resume).
- **Atomicity rule**: any command that performs more than one write (DB rows and/or files) wraps its DB writes in a single transaction.

---

## Phase 1: Shared connection layer with enforced integrity

**Covers**: A1 — foreign keys inert, no busy handling, connection churn, orphaned child rows.

### What to build

Introduce `open_project_db()` and convert every module (`character`, `notes`, `plot_thread`, `plot_grid`, `stats`, `wikilinks`, `project` versions, `sync`) to use it, deleting the per-module `ensure_db`/`get_db_connection` copies. The helper applies the three PRAGMAs and skips schema/migration work when `user_version` is current, ending the init-on-every-command churn.

Because FK enforcement turns on for databases that may already contain orphans (from cascades that never fired and renames that orphaned rows), ship a migration (v2) that deletes rows in child tables whose parents no longer exist, before enforcement can reject writes.

### Acceptance criteria

- [ ] All rusqlite connections are obtained via the shared helper; no module opens `database.sqlite` directly.
- [ ] `foreign_keys`, WAL, and busy_timeout are verifiably active on every connection (asserted in tests via PRAGMA queries).
- [ ] Deleting a character group sets its characters' `group_id` to NULL; deleting a character removes its profile, voice samples, verbal patterns, scenarios, and chapter associations; deleting a note removes its links (cascade tests for each FK).
- [ ] Migration v2 removes pre-existing orphaned child rows; a legacy database with orphans upgrades and accepts writes normally.
- [ ] Two connections writing concurrently no longer surface immediate `SQLITE_BUSY` errors (busy-timeout test).
- [ ] `cargo test`, frontend tests, and the app's normal flows (create/edit character, note, plot grid) work unchanged.

---

## Phase 2: Versioned migration framework + UUIDv7 IDs

**Covers**: A1 — no schema versioning, bespoke migration detection, fragile timestamp-hex IDs.

### What to build

Restructure migrations into an ordered, numbered list applied sequentially by the connection helper, each step inside a transaction, `user_version` bumped per step. Fold the existing v1 (daily_stats dates) and the legacy plot-grid-rows table rebuild into this list so a database at any historical state upgrades along one path. Replace `generate_id()`'s timestamp-hex with UUIDv7.

### Acceptance criteria

- [ ] A simulated v0 database (legacy schema, broken stats dates, old plot-grid constraint) upgrades through all versions to current in one open, with data intact.
- [ ] A current-version database performs no migration work on open (fast path asserted).
- [ ] A failed migration step rolls back and leaves `user_version` unchanged (injected-failure test).
- [ ] `generate_id()` returns valid UUIDv7 strings; a tight-loop/multi-thread test produces no duplicates; new and old-format IDs coexist in the same tables.
- [ ] Adding a future migration requires only appending to the list (documented in a comment where the list lives).

---

## Phase 3: Transactions for multi-step operations

**Covers**: A1 — multi-statement operations run as separate autocommit statements; mid-operation failure leaves partial state.

### What to build

Make every existing multi-write command atomic: version restore (auto-save version + file write + content overwrite), note wikilink re-sync (delete + reinsert), default scenario seeding, plot-grid row/column reorders, and plot-grid cascading deletes. Where an operation mixes file writes with DB writes, order the steps so a failure cannot strand the DB ahead of the filesystem (DB transaction commits last, or compensating action documented).

### Acceptance criteria

- [ ] Each multi-write command listed above executes its DB writes in a single transaction (verified by injected-failure tests: failure mid-operation leaves the pre-operation state).
- [ ] Restoring a version that fails partway leaves both the version history and the chapter file consistent (no auto-save row without the restore, no truncated file).
- [ ] Re-syncing note links that fails partway does not lose the previous links.
- [ ] No behavior change on the happy path; all existing tests pass.

---

## Phase 4: Rename/reorder-safe chapters

**Covers**: A2 — chapter rename/reorder orphans `chapter_characters`, `chapter_plot_threads`, `scene_versions`, `sync_metadata`, `plot_grid_rows`, `note_links`, and breaks version-file path reconstruction.

### What to build

Chapter rename and chapter reorder cascade the filename change: filesystem rename (including the chapter's `.versions/` directory) followed by one transaction updating `chapter_filename` in all six tables (and `note_links.target_id` where it holds a chapter filename). On transaction failure, revert the filesystem renames. Reorder applies the same cascade for every file its two-pass rename touches.

### Acceptance criteria

- [ ] Renaming a chapter keeps its character associations, plot-thread associations, plot-grid row, sync metadata, and inbound note links pointing at it (round-trip test per table).
- [ ] Old versions of a renamed chapter remain listed and restorable (version directory follows the rename).
- [ ] Reordering chapters preserves every chapter's associations and version history across the prefix renames.
- [ ] A DB failure during the cascade leaves the filesystem back in its original state (injected-failure test).
- [ ] Verified in the running app: rename a chapter that has characters, a grid row, versions, and a note linking to it — everything survives.

---

## Phase 5: Rename/reorder-safe scenes

**Covers**: A2 — same orphaning for scenes (`scene_filename` columns, scene version dirs), plus the chapter→folder conversion path.

### What to build

Extend the Phase 4 cascade to scene rename, scene reorder, scene delete, and chapter→folder conversion (first scene creation moves the chapter's content into a scene file — its versions and grid identity must follow). Covers `scene_versions.scene_filename`, `plot_grid_rows.scene_filename`, `note_links.target_scene_id`, and per-scene `.versions/` directories.

### Acceptance criteria

- [ ] Renaming a scene keeps its versions, plot-grid row, and inbound note links (round-trip test per table).
- [ ] Reordering scenes preserves all scenes' versions and grid rows across the prefix renames.
- [ ] Converting a flat chapter to a folder (adding the first scene) keeps the chapter's existing versions restorable and its grid row/associations intact.
- [ ] Deleting a scene cleans up its dependent rows (no new orphans, verified with FK enforcement on).
- [ ] Verified in the running app: build a chapter with scenes, versions, grid rows, and note links; rename and reorder scenes — everything survives.
