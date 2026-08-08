use rusqlite::Connection;
use std::fs;
use std::path::{Path, PathBuf};

/// Current schema version: must equal the last MIGRATIONS entry's version
/// (asserted in tests). Bump when appending a migration.
const SCHEMA_VERSION: i64 = 6;

/// Open a project's database with integrity pragmas applied (foreign keys,
/// WAL, busy timeout) and schema/migrations up to date. This is the only
/// supported way for command modules to obtain a connection to a project's
/// database.sqlite.
pub fn open_project_db(project_path: &str) -> Result<Connection, String> {
    open_db_at_path(&PathBuf::from(project_path).join("database.sqlite"))
}

/// Open a database file directly. Prefer open_project_db.
pub fn open_db_at_path(db_path: &Path) -> Result<Connection, String> {
    // Ensure parent directory exists
    if let Some(parent) = db_path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }

    let conn = Connection::open(db_path).map_err(|e| format!("open: {e}"))?;
    conn.busy_timeout(std::time::Duration::from_millis(5000))
        .map_err(|e| format!("busy_timeout: {e}"))?;
    // journal_mode returns a result row, so it must be queried, not
    // executed. Switching into WAL needs an exclusive lock and reports
    // busy WITHOUT consulting the busy handler when connections race the
    // switch on a fresh database, so retry briefly instead.
    let mut attempts = 0;
    loop {
        match conn.query_row("PRAGMA journal_mode = WAL", [], |row| {
            row.get::<_, String>(0)
        }) {
            Ok(_) => break,
            Err(rusqlite::Error::SqliteFailure(err, _))
                if attempts < 100
                    && matches!(
                        err.code,
                        rusqlite::ErrorCode::DatabaseBusy | rusqlite::ErrorCode::DatabaseLocked
                    ) =>
            {
                attempts += 1;
                std::thread::sleep(std::time::Duration::from_millis(10));
            }
            Err(e) => return Err(format!("journal_mode: {e}")),
        }
    }

    // Schema creation and migrations run with foreign keys explicitly OFF
    // (the bundled SQLite defaults them ON): the legacy plot_grid_rows
    // rebuild drops a table that plot_grid_cells references, which under
    // enforcement would cascade-delete every cell.
    let version: i64 = conn
        .query_row("PRAGMA user_version", [], |row| row.get(0))
        .map_err(|e| e.to_string())?;
    if version < SCHEMA_VERSION {
        conn.pragma_update(None, "foreign_keys", "OFF")
            .map_err(|e| e.to_string())?;
        create_schema(&conn)?;
        run_migrations(&conn)?;
    }

    conn.pragma_update(None, "foreign_keys", "ON")
        .map_err(|e| e.to_string())?;

    Ok(conn)
}

/// Create all tables for a new database (no-ops on existing ones)
fn create_schema(conn: &Connection) -> Result<(), String> {
    conn.execute_batch(
        r#"
        -- Character groups (e.g., "Bennet Family", "Antagonists")
        CREATE TABLE IF NOT EXISTS character_groups (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            created_at INTEGER NOT NULL
        );

        -- Characters. parent_id nests a "sub-character" under a main
        -- character (e.g. people a character works with); ON DELETE SET NULL
        -- promotes sub-characters to top level when their parent is deleted.
        CREATE TABLE IF NOT EXISTS characters (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            description TEXT DEFAULT '',
            color TEXT DEFAULT '#6366f1',
            group_id TEXT,
            parent_id TEXT REFERENCES characters(id) ON DELETE SET NULL,
            created_at INTEGER NOT NULL,
            FOREIGN KEY (group_id) REFERENCES character_groups(id) ON DELETE SET NULL
        );

        -- Plot threads
        CREATE TABLE IF NOT EXISTS plot_threads (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            description TEXT DEFAULT '',
            color TEXT DEFAULT '#22c55e',
            created_at INTEGER NOT NULL
        );

        -- Chapter-Character associations
        CREATE TABLE IF NOT EXISTS chapter_characters (
            chapter_filename TEXT NOT NULL,
            character_id TEXT NOT NULL,
            PRIMARY KEY (chapter_filename, character_id),
            FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE
        );

        -- Chapter-PlotThread associations
        CREATE TABLE IF NOT EXISTS chapter_plot_threads (
            chapter_filename TEXT NOT NULL,
            plot_thread_id TEXT NOT NULL,
            PRIMARY KEY (chapter_filename, plot_thread_id),
            FOREIGN KEY (plot_thread_id) REFERENCES plot_threads(id) ON DELETE CASCADE
        );

        -- Daily writing stats
        CREATE TABLE IF NOT EXISTS daily_stats (
            date TEXT PRIMARY KEY,
            words_written INTEGER DEFAULT 0,
            goal INTEGER DEFAULT 500
        );

        -- Folders for organizing notes
        CREATE TABLE IF NOT EXISTS note_folders (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL
        );

        -- Story notes (world-building, research, etc.)
        CREATE TABLE IF NOT EXISTS notes (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            content TEXT DEFAULT '',
            category TEXT DEFAULT 'General',
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL,
            folder_id TEXT REFERENCES note_folders(id) ON DELETE SET NULL
        );

        -- Scene/Chapter versions
        CREATE TABLE IF NOT EXISTS scene_versions (
            id TEXT PRIMARY KEY,
            chapter_filename TEXT NOT NULL,
            scene_filename TEXT,
            version_number INTEGER NOT NULL,
            created_at INTEGER NOT NULL,
            word_count INTEGER DEFAULT 0,
            label TEXT
        );

        -- Sync metadata for cloud project chapters
        CREATE TABLE IF NOT EXISTS sync_metadata (
            chapter_filename TEXT PRIMARY KEY,
            remote_id TEXT,
            remote_version INTEGER DEFAULT 0,
            last_synced_at INTEGER,
            sync_status TEXT DEFAULT 'new',
            content_hash TEXT
        );

        -- Sync metadata for notes
        CREATE TABLE IF NOT EXISTS notes_sync_metadata (
            note_id TEXT PRIMARY KEY,
            remote_id TEXT,
            last_synced_at INTEGER,
            sync_status TEXT DEFAULT 'local',
            FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE
        );

        -- Character psychological profiles (structured fields)
        CREATE TABLE IF NOT EXISTS character_profiles (
            character_id TEXT PRIMARY KEY,
            external_goal TEXT DEFAULT '',
            internal_need TEXT DEFAULT '',
            fear TEXT DEFAULT '',
            limiting_belief TEXT DEFAULT '',
            challenge_response TEXT DEFAULT '',
            under_pressure TEXT DEFAULT '',
            updated_at INTEGER NOT NULL,
            FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE
        );

        -- Character voice samples for different emotional states
        CREATE TABLE IF NOT EXISTS character_voice_samples (
            id TEXT PRIMARY KEY,
            character_id TEXT NOT NULL,
            emotion TEXT NOT NULL,
            sample_text TEXT DEFAULT '',
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL,
            FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE
        );

        -- Character verbal patterns (repeated words, phrases, speech quirks)
        CREATE TABLE IF NOT EXISTS character_verbal_patterns (
            id TEXT PRIMARY KEY,
            character_id TEXT NOT NULL,
            pattern TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE
        );

        -- Character scenario responses
        CREATE TABLE IF NOT EXISTS character_scenarios (
            id TEXT PRIMARY KEY,
            character_id TEXT NOT NULL,
            scenario_type TEXT NOT NULL,
            scenario_key TEXT,
            scenario_title TEXT NOT NULL,
            response TEXT DEFAULT '',
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL,
            FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE
        );

        -- Plot Grid columns (custom plot lines: Time, POV, Main Plot, Subplot, Theme, etc.)
        CREATE TABLE IF NOT EXISTS plot_grid_columns (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            column_type TEXT DEFAULT 'text',
            color TEXT DEFAULT '#6366f1',
            sort_order INTEGER NOT NULL,
            created_at INTEGER NOT NULL
        );

        -- Plot Grid rows (chapter-linked, scene-linked, or manual standalone rows)
        CREATE TABLE IF NOT EXISTS plot_grid_rows (
            id TEXT PRIMARY KEY,
            row_type TEXT NOT NULL,
            chapter_filename TEXT,
            scene_filename TEXT,
            label TEXT,
            sort_order INTEGER NOT NULL,
            created_at INTEGER NOT NULL,
            UNIQUE(chapter_filename, scene_filename)
        );

        -- Plot Grid cells (content at row/column intersection)
        CREATE TABLE IF NOT EXISTS plot_grid_cells (
            id TEXT PRIMARY KEY,
            row_id TEXT NOT NULL,
            column_id TEXT NOT NULL,
            content TEXT DEFAULT '',
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL,
            UNIQUE(row_id, column_id),
            FOREIGN KEY (row_id) REFERENCES plot_grid_rows(id) ON DELETE CASCADE,
            FOREIGN KEY (column_id) REFERENCES plot_grid_columns(id) ON DELETE CASCADE
        );

        -- Wikilinks from notes to other entities (characters, chapters, scenes, notes)
        CREATE TABLE IF NOT EXISTS note_links (
            id TEXT PRIMARY KEY,
            source_note_id TEXT NOT NULL,
            target_type TEXT NOT NULL,
            target_id TEXT NOT NULL,
            target_scene_id TEXT,
            display_text TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            FOREIGN KEY (source_note_id) REFERENCES notes(id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_note_links_target
            ON note_links(target_type, target_id);

        CREATE INDEX IF NOT EXISTS idx_note_links_source
            ON note_links(source_note_id);

        -- Margin notes anchored to a range of text inside a chapter or
        -- scene. The manuscript file itself stays pure markdown: the
        -- anchor is stored here as the quoted text plus its surrounding
        -- context and plain-text offset, and re-resolved on load.
        -- scene_filename is NULL for flat (folderless) chapters.
        CREATE TABLE IF NOT EXISTS scene_comments (
            id TEXT PRIMARY KEY,
            chapter_filename TEXT NOT NULL,
            scene_filename TEXT,
            note_id TEXT REFERENCES notes(id) ON DELETE SET NULL,
            body TEXT DEFAULT '',
            quote TEXT NOT NULL,
            prefix TEXT DEFAULT '',
            suffix TEXT DEFAULT '',
            text_offset INTEGER NOT NULL,
            resolved INTEGER NOT NULL DEFAULT 0,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_scene_comments_location
            ON scene_comments(chapter_filename, scene_filename);
        "#,
    )
    .map_err(|e| e.to_string())
}

type MigrationFn = fn(&rusqlite::Connection) -> Result<(), String>;

/// Ordered schema migrations, applied sequentially by apply_migrations.
///
/// APPEND ONLY: never edit or renumber a shipped step — ship fixes as new
/// versions and bump SCHEMA_VERSION to the last entry's version. Each step
/// runs inside its own transaction with user_version set in that same
/// transaction, so a failed step rolls back completely and is retried on
/// the next open. Steps must tolerate already-migrated data (older
/// databases may have had equivalent fixes applied under previous
/// numbering).
const MIGRATIONS: &[(i64, &str, MigrationFn)] = &[
    (1, "correct daily_stats dates", migrate_v1_daily_stats_dates),
    (
        2,
        "rebuild plot_grid_rows for per-scene rows",
        migrate_v2_plot_grid_rows,
    ),
    (3, "remove orphaned child rows", migrate_v3_cleanup_orphans),
    (4, "note folders", migrate_v4_note_folders),
    (5, "character parents", migrate_v5_character_parents),
    (6, "scene comments", migrate_v6_scene_comments),
];

/// Run all pending database migrations
fn run_migrations(conn: &rusqlite::Connection) -> Result<(), String> {
    apply_migrations(conn, MIGRATIONS)
}

/// Apply every migration whose version is above the database's
/// user_version, each in its own transaction.
///
/// Each step takes an IMMEDIATE transaction and re-checks user_version
/// inside it: concurrent first opens of the same database queue on the
/// write lock (honoring the busy timeout) instead of racing on stale read
/// snapshots, which would fail instantly with SQLITE_BUSY_SNAPSHOT.
fn apply_migrations(
    conn: &rusqlite::Connection,
    migrations: &[(i64, &str, MigrationFn)],
) -> Result<(), String> {
    for (version, name, migrate) in migrations {
        let tx =
            rusqlite::Transaction::new_unchecked(conn, rusqlite::TransactionBehavior::Immediate)
                .map_err(|e| e.to_string())?;

        let current: i64 = tx
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .map_err(|e| e.to_string())?;
        if current >= *version {
            continue; // tx drops and rolls back; nothing was written
        }

        migrate(&tx).map_err(|e| format!("migration v{version} ({name}) failed: {e}"))?;
        tx.execute_batch(&format!("PRAGMA user_version = {version}"))
            .map_err(|e| e.to_string())?;
        tx.commit().map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// v2: rebuild plot_grid_rows with the UNIQUE(chapter_filename,
/// scene_filename) constraint. Detection is part of the migration because
/// this rebuild originally shipped unversioned — databases at any prior
/// version may or may not already have the new shape.
fn migrate_v2_plot_grid_rows(conn: &rusqlite::Connection) -> Result<(), String> {
    // Old constraint: UNIQUE(chapter_filename) without scene_filename
    let table_sql: Option<String> = conn
        .query_row(
            "SELECT sql FROM sqlite_master WHERE type='table' AND name='plot_grid_rows'",
            [],
            |row| row.get(0),
        )
        .ok();

    let needs_constraint_migration = table_sql
        .as_ref()
        .map(|sql| {
            sql.contains("UNIQUE(chapter_filename)")
                && !sql.contains("UNIQUE(chapter_filename, scene_filename)")
        })
        .unwrap_or(false);

    let has_scene_filename = conn
        .prepare("PRAGMA table_info(plot_grid_rows)")
        .map_err(|e| e.to_string())?
        .query_map([], |row| {
            let name: String = row.get(1)?;
            Ok(name)
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .any(|name| name == "scene_filename");

    if has_scene_filename && !needs_constraint_migration {
        return Ok(());
    }

    // A table without the column can't be SELECTed for it
    let scene_column = if has_scene_filename {
        "scene_filename"
    } else {
        "NULL"
    };

    // SQLite doesn't support ALTER TABLE for constraints, so rebuild
    conn.execute_batch(&format!(
        r#"
        CREATE TABLE IF NOT EXISTS plot_grid_rows_new (
            id TEXT PRIMARY KEY,
            row_type TEXT NOT NULL,
            chapter_filename TEXT,
            scene_filename TEXT,
            label TEXT,
            sort_order INTEGER NOT NULL,
            created_at INTEGER NOT NULL,
            UNIQUE(chapter_filename, scene_filename)
        );

        INSERT OR IGNORE INTO plot_grid_rows_new (id, row_type, chapter_filename, scene_filename, label, sort_order, created_at)
        SELECT id, row_type, chapter_filename, {scene_column}, label, sort_order, created_at
        FROM plot_grid_rows;

        DROP TABLE plot_grid_rows;

        ALTER TABLE plot_grid_rows_new RENAME TO plot_grid_rows;
        "#
    ))
    .map_err(|e| e.to_string())
}

/// v3: delete child rows whose parent rows no longer exist. Cascades never
/// fired reliably before foreign keys were explicitly enforced, so old
/// databases accumulate these. Idempotent.
fn migrate_v3_cleanup_orphans(conn: &rusqlite::Connection) -> Result<(), String> {
    conn.execute_batch(
        r#"
        UPDATE characters SET group_id = NULL
            WHERE group_id IS NOT NULL
              AND group_id NOT IN (SELECT id FROM character_groups);
        DELETE FROM chapter_characters
            WHERE character_id NOT IN (SELECT id FROM characters);
        DELETE FROM chapter_plot_threads
            WHERE plot_thread_id NOT IN (SELECT id FROM plot_threads);
        DELETE FROM character_profiles
            WHERE character_id NOT IN (SELECT id FROM characters);
        DELETE FROM character_voice_samples
            WHERE character_id NOT IN (SELECT id FROM characters);
        DELETE FROM character_verbal_patterns
            WHERE character_id NOT IN (SELECT id FROM characters);
        DELETE FROM character_scenarios
            WHERE character_id NOT IN (SELECT id FROM characters);
        DELETE FROM plot_grid_cells
            WHERE row_id NOT IN (SELECT id FROM plot_grid_rows)
               OR column_id NOT IN (SELECT id FROM plot_grid_columns);
        DELETE FROM note_links
            WHERE source_note_id NOT IN (SELECT id FROM notes);
        DELETE FROM notes_sync_metadata
            WHERE note_id NOT IN (SELECT id FROM notes);
        "#,
    )
    .map_err(|e| e.to_string())
}

/// v4: introduce note folders. Adds the note_folders table and a
/// notes.folder_id column, then converts each pre-existing category (other
/// than the 'General' default) into a folder holding its notes, so nothing
/// visibly moves for users who organized notes with categories.
fn migrate_v4_note_folders(conn: &rusqlite::Connection) -> Result<(), String> {
    conn.execute_batch(
        r#"
        CREATE TABLE IF NOT EXISTS note_folders (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL
        );
        "#,
    )
    .map_err(|e| e.to_string())?;

    let has_folder_id = conn
        .prepare("PRAGMA table_info(notes)")
        .map_err(|e| e.to_string())?
        .query_map([], |row| row.get::<_, String>(1))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .any(|name| name == "folder_id");
    if !has_folder_id {
        conn.execute(
            "ALTER TABLE notes ADD COLUMN folder_id TEXT REFERENCES note_folders(id) ON DELETE SET NULL",
            [],
        )
        .map_err(|e| e.to_string())?;
    }

    let categories: Vec<String> = conn
        .prepare(
            "SELECT DISTINCT category FROM notes
             WHERE category IS NOT NULL AND category != '' AND category != 'General'
               AND folder_id IS NULL
               AND category NOT IN (SELECT name FROM note_folders)
             ORDER BY category",
        )
        .map_err(|e| e.to_string())?
        .query_map([], |row| row.get(0))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    let now = now_timestamp();
    for category in &categories {
        let folder_id = generate_id();
        conn.execute(
            "INSERT INTO note_folders (id, name, created_at, updated_at) VALUES (?1, ?2, ?3, ?3)",
            (&folder_id, category, now),
        )
        .map_err(|e| e.to_string())?;
        conn.execute(
            "UPDATE notes SET folder_id = ?1 WHERE category = ?2 AND folder_id IS NULL",
            (&folder_id, category),
        )
        .map_err(|e| e.to_string())?;
    }

    Ok(())
}

/// v5: introduce sub-characters. Adds a self-referential characters.parent_id
/// column so a character can be nested under a "main" character. Idempotent:
/// skips the ALTER if the column already exists.
fn migrate_v5_character_parents(conn: &rusqlite::Connection) -> Result<(), String> {
    let has_parent_id = conn
        .prepare("PRAGMA table_info(characters)")
        .map_err(|e| e.to_string())?
        .query_map([], |row| row.get::<_, String>(1))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .any(|name| name == "parent_id");
    if !has_parent_id {
        conn.execute(
            "ALTER TABLE characters ADD COLUMN parent_id TEXT REFERENCES characters(id) ON DELETE SET NULL",
            [],
        )
        .map_err(|e| e.to_string())?;
    }

    Ok(())
}

/// v6: introduce margin notes anchored inside chapters and scenes.
/// create_schema already creates scene_comments for fresh databases; this
/// step adds it to existing ones. Idempotent (CREATE TABLE IF NOT EXISTS).
fn migrate_v6_scene_comments(conn: &rusqlite::Connection) -> Result<(), String> {
    conn.execute_batch(
        r#"
        CREATE TABLE IF NOT EXISTS scene_comments (
            id TEXT PRIMARY KEY,
            chapter_filename TEXT NOT NULL,
            scene_filename TEXT,
            note_id TEXT REFERENCES notes(id) ON DELETE SET NULL,
            body TEXT DEFAULT '',
            quote TEXT NOT NULL,
            prefix TEXT DEFAULT '',
            suffix TEXT DEFAULT '',
            text_offset INTEGER NOT NULL,
            resolved INTEGER NOT NULL DEFAULT 0,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_scene_comments_location
            ON scene_comments(chapter_filename, scene_filename);
        "#,
    )
    .map_err(|e| e.to_string())
}

/// Month lengths used by the pre-fix date algorithm (never leap-aware).
const BROKEN_MONTH_DAYS: [i64; 12] = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/// Invert a date produced by the old `today()` algorithm back to the real
/// calendar date it was recorded on (UTC).
///
/// The old algorithm mapped days-since-epoch D to a date via `year = D/365`
/// and a non-leap month table, so stored dates ran ahead of the calendar by
/// one day per leap year since 1970 (~2 weeks by 2026). The mapping is
/// injective, so it can be inverted exactly: recover D from the stored
/// (year, month, day), then resolve D on the real calendar.
fn invert_broken_date(date: &str) -> Option<String> {
    let mut parts = date.split('-');
    let year: i64 = parts.next()?.parse().ok()?;
    let month: usize = parts.next()?.parse().ok()?;
    let day: i64 = parts.next()?.parse().ok()?;
    if parts.next().is_some() {
        return None;
    }
    if !(1970..=2100).contains(&year) || !(1..=12).contains(&month) {
        return None;
    }
    if day < 1 || day > BROKEN_MONTH_DAYS[month - 1] {
        return None;
    }

    let day_of_year: i64 = BROKEN_MONTH_DAYS[..month - 1].iter().sum::<i64>() + day - 1;
    let days_since_epoch = (year - 1970) * 365 + day_of_year;

    let real = chrono::NaiveDate::from_ymd_opt(1970, 1, 1)?
        .checked_add_days(chrono::Days::new(days_since_epoch as u64))?;
    Some(real.format("%Y-%m-%d").to_string())
}

/// v1: rewrite every daily_stats row's date from the old broken calendar to
/// the real one. Rows whose dates don't parse as broken-algorithm output are
/// kept as-is; if two rows land on the same corrected date, words are summed
/// and the higher goal kept.
fn migrate_v1_daily_stats_dates(conn: &rusqlite::Connection) -> Result<(), String> {
    let mut stmt = conn
        .prepare("SELECT date, words_written, goal FROM daily_stats")
        .map_err(|e| e.to_string())?;
    let rows: Vec<(String, i64, i64)> = stmt
        .query_map([], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    drop(stmt);

    if rows.is_empty() {
        return Ok(());
    }

    let mut merged: std::collections::BTreeMap<String, (i64, i64)> =
        std::collections::BTreeMap::new();
    for (date, words, goal) in rows {
        let corrected = invert_broken_date(&date).unwrap_or(date);
        let entry = merged.entry(corrected).or_insert((0, 0));
        entry.0 += words;
        entry.1 = entry.1.max(goal);
    }

    // apply_migrations wraps each step in a transaction
    conn.execute("DELETE FROM daily_stats", [])
        .map_err(|e| e.to_string())?;
    for (date, (words, goal)) in &merged {
        conn.execute(
            "INSERT INTO daily_stats (date, words_written, goal) VALUES (?1, ?2, ?3)",
            (date, words, goal),
        )
        .map_err(|e| e.to_string())?;
    }

    Ok(())
}

/// Generate a UUIDv7 ID: time-sortable like the old timestamp-hex IDs, but
/// collision-safe. Old-format IDs remain valid; IDs are opaque strings.
pub fn generate_id() -> String {
    uuid::Uuid::now_v7().to_string()
}

/// Get current timestamp as seconds since epoch
pub fn now_timestamp() -> i64 {
    use std::time::{SystemTime, UNIX_EPOCH};
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs() as i64
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_generate_id_is_uuid_v7() {
        let id = generate_id();
        let parsed = uuid::Uuid::parse_str(&id).expect("id should be a valid UUID");
        assert_eq!(parsed.get_version_num(), 7);
    }

    #[test]
    fn test_generate_id_time_sortable() {
        let id1 = generate_id();
        std::thread::sleep(std::time::Duration::from_millis(2));
        let id2 = generate_id();
        assert!(id2 > id1, "UUIDv7 string order should follow time order");
    }

    #[test]
    fn test_generate_id_unique_under_concurrency() {
        let handles: Vec<_> = (0..4)
            .map(|_| std::thread::spawn(|| (0..1000).map(|_| generate_id()).collect::<Vec<_>>()))
            .collect();
        let mut all: Vec<String> = handles
            .into_iter()
            .flat_map(|h| h.join().unwrap())
            .collect();
        let total = all.len();
        all.sort();
        all.dedup();
        assert_eq!(all.len(), total, "IDs must be unique across threads");
    }

    #[test]
    fn test_migration_list_is_ordered_and_matches_schema_version() {
        let versions: Vec<i64> = MIGRATIONS.iter().map(|(v, _, _)| *v).collect();
        let mut sorted = versions.clone();
        sorted.sort();
        sorted.dedup();
        assert_eq!(
            versions, sorted,
            "migration versions must strictly increase"
        );
        assert_eq!(
            *versions.last().unwrap(),
            SCHEMA_VERSION,
            "SCHEMA_VERSION must equal the last migration's version"
        );
    }

    #[test]
    fn test_failed_migration_rolls_back_completely() {
        let temp_dir = tempfile::tempdir().unwrap();
        let db_path = temp_dir.path().join("test.sqlite");
        let conn = open_db_at_path(&db_path).unwrap();
        conn.execute(
            "INSERT INTO notes (id, title, created_at, updated_at) VALUES ('n1', 'keep', 0, 0)",
            [],
        )
        .unwrap();

        fn destructive_then_fail(conn: &rusqlite::Connection) -> Result<(), String> {
            conn.execute("DELETE FROM notes", [])
                .map_err(|e| e.to_string())?;
            Err("boom".to_string())
        }

        let result = apply_migrations(&conn, &[(99, "destructive failure", destructive_then_fail)]);
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("v99"));

        // The deletion must have been rolled back and version untouched
        let count: i64 = conn
            .query_row("SELECT COUNT(*) FROM notes", [], |r| r.get(0))
            .unwrap();
        assert_eq!(count, 1, "failed migration must roll back its writes");
        let version: i64 = conn
            .query_row("PRAGMA user_version", [], |r| r.get(0))
            .unwrap();
        assert_eq!(version, SCHEMA_VERSION, "user_version must be unchanged");
    }

    #[test]
    fn test_migrations_at_or_below_current_version_are_skipped() {
        let temp_dir = tempfile::tempdir().unwrap();
        let conn = open_db_at_path(&temp_dir.path().join("test.sqlite")).unwrap();

        fn must_not_run(_conn: &rusqlite::Connection) -> Result<(), String> {
            Err("should have been skipped".to_string())
        }

        // DB is at SCHEMA_VERSION; a step at that version must be skipped
        apply_migrations(&conn, &[(SCHEMA_VERSION, "already applied", must_not_run)])
            .expect("steps at or below the current version must not run");
    }

    #[test]
    fn test_v0_database_upgrades_through_all_versions_in_one_open() {
        let temp_dir = tempfile::tempdir().unwrap();
        let db_path = temp_dir.path().join("database.sqlite");

        // Build a genuinely legacy database: old plot_grid_rows shape,
        // drifted stats dates, orphaned children, user_version 0
        {
            let raw = rusqlite::Connection::open(&db_path).unwrap();
            raw.execute_batch(
                r#"
                PRAGMA foreign_keys = OFF;
                CREATE TABLE daily_stats (
                    date TEXT PRIMARY KEY,
                    words_written INTEGER DEFAULT 0,
                    goal INTEGER DEFAULT 500
                );
                INSERT INTO daily_stats VALUES ('2026-07-19', 100, 500);

                CREATE TABLE plot_grid_rows (
                    id TEXT PRIMARY KEY,
                    row_type TEXT NOT NULL,
                    chapter_filename TEXT,
                    label TEXT,
                    sort_order INTEGER NOT NULL,
                    created_at INTEGER NOT NULL,
                    UNIQUE(chapter_filename)
                );
                INSERT INTO plot_grid_rows VALUES ('r1', 'chapter', '001-ch.md', NULL, 0, 0);

                CREATE TABLE characters (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    description TEXT DEFAULT '',
                    color TEXT DEFAULT '#6366f1',
                    group_id TEXT,
                    created_at INTEGER NOT NULL
                );
                CREATE TABLE chapter_characters (
                    chapter_filename TEXT NOT NULL,
                    character_id TEXT NOT NULL,
                    PRIMARY KEY (chapter_filename, character_id)
                );
                INSERT INTO chapter_characters VALUES ('001-ch.md', 'missing-char');
                "#,
            )
            .unwrap();
        }

        let conn = open_db_at_path(&db_path).unwrap();

        // All three migrations applied in one open
        let version: i64 = conn
            .query_row("PRAGMA user_version", [], |r| r.get(0))
            .unwrap();
        assert_eq!(version, SCHEMA_VERSION);

        // v1: stats date corrected (2026-07-19 -> 2026-07-05)
        let words: i64 = conn
            .query_row(
                "SELECT words_written FROM daily_stats WHERE date = '2026-07-05'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(words, 100);

        // v2: plot_grid_rows rebuilt with scene_filename, data preserved
        let (row_type, chapter): (String, String) = conn
            .query_row(
                "SELECT row_type, chapter_filename FROM plot_grid_rows WHERE id = 'r1'",
                [],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .unwrap();
        assert_eq!(row_type, "chapter");
        assert_eq!(chapter, "001-ch.md");
        let has_scene: bool = conn
            .prepare("PRAGMA table_info(plot_grid_rows)")
            .unwrap()
            .query_map([], |row| row.get::<_, String>(1))
            .unwrap()
            .filter_map(|r| r.ok())
            .any(|name| name == "scene_filename");
        assert!(has_scene);

        // v3: orphaned association removed
        let orphans: i64 = conn
            .query_row("SELECT COUNT(*) FROM chapter_characters", [], |r| r.get(0))
            .unwrap();
        assert_eq!(orphans, 0);
    }

    #[test]
    fn test_now_timestamp_reasonable_value() {
        let ts = now_timestamp();
        // Should be after 2020 (1577836800) and before 2050 (2524608000)
        assert!(ts > 1577836800, "Timestamp should be after 2020");
        assert!(ts < 2524608000, "Timestamp should be before 2050");
    }

    #[test]
    fn test_now_timestamp_increases() {
        let ts1 = now_timestamp();
        // Timestamps should not decrease
        std::thread::sleep(std::time::Duration::from_millis(10));
        let ts2 = now_timestamp();
        assert!(ts2 >= ts1, "Timestamps should not decrease");
    }

    #[test]
    fn test_invert_broken_date_known_pairs() {
        // Real 2026-07-05 UTC was stored as 2026-07-19 by the old algorithm
        assert_eq!(invert_broken_date("2026-07-19").unwrap(), "2026-07-05");
        assert_eq!(invert_broken_date("2026-07-18").unwrap(), "2026-07-04");
        // At the epoch there was no drift yet
        assert_eq!(invert_broken_date("1970-01-01").unwrap(), "1970-01-01");
    }

    #[test]
    fn test_invert_broken_date_rejects_non_algorithm_output() {
        assert!(invert_broken_date("not-a-date").is_none());
        assert!(invert_broken_date("2026-13-01").is_none());
        // The old algorithm never emitted Feb 29
        assert!(invert_broken_date("2024-02-29").is_none());
        assert!(invert_broken_date("").is_none());
        assert!(invert_broken_date("2026-07-19-extra").is_none());
    }

    #[test]
    fn test_daily_stats_migration_corrects_dates_once() {
        let temp_dir = tempfile::tempdir().unwrap();
        let db_path = temp_dir.path().join("test.sqlite");

        // Simulate a pre-fix database: daily_stats rows with drifted dates,
        // user_version 0
        {
            let conn = rusqlite::Connection::open(&db_path).unwrap();
            conn.execute_batch(
                r#"
                CREATE TABLE daily_stats (
                    date TEXT PRIMARY KEY,
                    words_written INTEGER NOT NULL DEFAULT 0,
                    goal INTEGER NOT NULL DEFAULT 500
                );
                INSERT INTO daily_stats VALUES ('2026-07-19', 100, 500);
                INSERT INTO daily_stats VALUES ('2026-07-18', 50, 800);
                "#,
            )
            .unwrap();
        }

        open_db_at_path(&db_path).unwrap();

        let conn = rusqlite::Connection::open(&db_path).unwrap();
        let words_jul5: i64 = conn
            .query_row(
                "SELECT words_written FROM daily_stats WHERE date = '2026-07-05'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(words_jul5, 100);
        let goal_jul4: i64 = conn
            .query_row(
                "SELECT goal FROM daily_stats WHERE date = '2026-07-04'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(goal_jul4, 800);

        let version: i64 = conn
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .unwrap();
        assert_eq!(version, SCHEMA_VERSION);

        // Re-running init must NOT shift the corrected dates again
        drop(conn);
        open_db_at_path(&db_path).unwrap();
        let conn = rusqlite::Connection::open(&db_path).unwrap();
        let count: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM daily_stats WHERE date = '2026-07-05'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(count, 1);
    }

    #[test]
    fn test_fresh_database_gets_user_version_without_touching_stats() {
        let temp_dir = tempfile::tempdir().unwrap();
        let db_path = temp_dir.path().join("test.sqlite");

        open_db_at_path(&db_path).unwrap();

        let conn = rusqlite::Connection::open(&db_path).unwrap();
        let version: i64 = conn
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .unwrap();
        assert_eq!(version, SCHEMA_VERSION);
        let count: i64 = conn
            .query_row("SELECT COUNT(*) FROM daily_stats", [], |row| row.get(0))
            .unwrap();
        assert_eq!(count, 0);
    }

    #[test]
    fn test_open_project_db_applies_pragmas() {
        let temp_dir = tempfile::tempdir().unwrap();
        let conn = open_project_db(temp_dir.path().to_str().unwrap()).unwrap();

        let fk: i64 = conn
            .query_row("PRAGMA foreign_keys", [], |row| row.get(0))
            .unwrap();
        assert_eq!(fk, 1, "foreign keys must be enforced");

        let mode: String = conn
            .query_row("PRAGMA journal_mode", [], |row| row.get(0))
            .unwrap();
        assert_eq!(mode.to_lowercase(), "wal");

        let timeout: i64 = conn
            .query_row("PRAGMA busy_timeout", [], |row| row.get(0))
            .unwrap();
        assert_eq!(timeout, 5000);
    }

    #[test]
    fn test_cascades_fire_with_enforcement_on() {
        let temp_dir = tempfile::tempdir().unwrap();
        let conn = open_project_db(temp_dir.path().to_str().unwrap()).unwrap();

        conn.execute_batch(
            r#"
            INSERT INTO character_groups VALUES ('g1', 'Group', 0);
            INSERT INTO characters (id, name, group_id, created_at)
                VALUES ('c1', 'Alice', 'g1', 0);
            INSERT INTO character_profiles (character_id, updated_at)
                VALUES ('c1', 0);
            INSERT INTO character_voice_samples
                VALUES ('v1', 'c1', 'angry', '', 0, 0);
            INSERT INTO chapter_characters VALUES ('001-ch.md', 'c1');
            INSERT INTO notes (id, title, created_at, updated_at)
                VALUES ('n1', 'Note', 0, 0);
            INSERT INTO note_links (id, source_note_id, target_type, target_id, display_text, created_at)
                VALUES ('l1', 'n1', 'character', 'c1', 'Alice', 0);
            "#,
        )
        .unwrap();

        // Deleting the group nulls the character's group_id (ON DELETE SET NULL)
        conn.execute("DELETE FROM character_groups WHERE id = 'g1'", [])
            .unwrap();
        let group_id: Option<String> = conn
            .query_row("SELECT group_id FROM characters WHERE id = 'c1'", [], |r| {
                r.get(0)
            })
            .unwrap();
        assert!(group_id.is_none());

        // Deleting the character cascades to profile, voice samples, associations
        conn.execute("DELETE FROM characters WHERE id = 'c1'", [])
            .unwrap();
        for (table, count_sql) in [
            (
                "character_profiles",
                "SELECT COUNT(*) FROM character_profiles",
            ),
            (
                "character_voice_samples",
                "SELECT COUNT(*) FROM character_voice_samples",
            ),
            (
                "chapter_characters",
                "SELECT COUNT(*) FROM chapter_characters",
            ),
        ] {
            let count: i64 = conn.query_row(count_sql, [], |r| r.get(0)).unwrap();
            assert_eq!(count, 0, "{table} should cascade on character delete");
        }

        // Deleting the note cascades to its links
        conn.execute("DELETE FROM notes WHERE id = 'n1'", [])
            .unwrap();
        let links: i64 = conn
            .query_row("SELECT COUNT(*) FROM note_links", [], |r| r.get(0))
            .unwrap();
        assert_eq!(links, 0, "note_links should cascade on note delete");
    }

    #[test]
    fn test_orphan_cleanup_migration() {
        let temp_dir = tempfile::tempdir().unwrap();
        let path_str = temp_dir.path().to_str().unwrap().to_string();
        let db_path = temp_dir.path().join("database.sqlite");

        // Create a current database, then simulate a pre-enforcement one:
        // orphaned children inserted with FK off, version rolled back to 1
        drop(open_project_db(&path_str).unwrap());
        {
            let raw = rusqlite::Connection::open(&db_path).unwrap();
            raw.execute_batch(
                r#"
                PRAGMA foreign_keys = OFF;
                INSERT INTO characters (id, name, group_id, created_at)
                    VALUES ('c1', 'Ghost-grouped', 'missing-group', 0);
                INSERT INTO chapter_characters VALUES ('001-ch.md', 'missing-char');
                INSERT INTO character_profiles (character_id, updated_at)
                    VALUES ('missing-char', 0);
                INSERT INTO note_links (id, source_note_id, target_type, target_id, display_text, created_at)
                    VALUES ('l1', 'missing-note', 'character', 'c1', 'x', 0);
                PRAGMA user_version = 1;
                "#,
            )
            .unwrap();
        }

        let conn = open_project_db(&path_str).unwrap();

        let group_id: Option<String> = conn
            .query_row("SELECT group_id FROM characters WHERE id = 'c1'", [], |r| {
                r.get(0)
            })
            .unwrap();
        assert!(group_id.is_none(), "dangling group_id should be nulled");
        for sql in [
            "SELECT COUNT(*) FROM chapter_characters",
            "SELECT COUNT(*) FROM character_profiles",
            "SELECT COUNT(*) FROM note_links",
        ] {
            let count: i64 = conn.query_row(sql, [], |r| r.get(0)).unwrap();
            assert_eq!(count, 0, "orphans should be removed: {sql}");
        }

        // Writes referencing valid parents work under enforcement
        conn.execute(
            "INSERT INTO character_profiles (character_id, updated_at) VALUES ('c1', 0)",
            [],
        )
        .unwrap();
    }

    #[test]
    fn test_v4_migration_converts_categories_to_folders() {
        let temp_dir = tempfile::tempdir().unwrap();
        let db_path = temp_dir.path().join("database.sqlite");

        // Simulate a v3 database: notes with categories, no folder support
        {
            let raw = rusqlite::Connection::open(&db_path).unwrap();
            raw.execute_batch(
                r#"
                CREATE TABLE notes (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    content TEXT DEFAULT '',
                    category TEXT DEFAULT 'General',
                    created_at INTEGER NOT NULL,
                    updated_at INTEGER NOT NULL
                );
                INSERT INTO notes VALUES ('n1', 'A', '', 'Research', 0, 0);
                INSERT INTO notes VALUES ('n2', 'B', '', 'Research', 0, 0);
                INSERT INTO notes VALUES ('n3', 'C', '', 'General', 0, 0);
                INSERT INTO notes VALUES ('n4', 'D', '', 'Ideas', 0, 0);
                PRAGMA user_version = 3;
                "#,
            )
            .unwrap();
        }

        let conn = open_db_at_path(&db_path).unwrap();

        // One folder per non-General category
        let folders: Vec<(String, String)> = conn
            .prepare("SELECT id, name FROM note_folders ORDER BY name")
            .unwrap()
            .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))
            .unwrap()
            .filter_map(|r| r.ok())
            .collect();
        assert_eq!(folders.len(), 2);
        assert_eq!(folders[0].1, "Ideas");
        assert_eq!(folders[1].1, "Research");

        // Notes assigned to their category's folder; General stays at root
        let folder_of = |id: &str| -> Option<String> {
            conn.query_row("SELECT folder_id FROM notes WHERE id = ?1", [id], |r| {
                r.get(0)
            })
            .unwrap()
        };
        assert_eq!(folder_of("n1"), Some(folders[1].0.clone()));
        assert_eq!(folder_of("n2"), Some(folders[1].0.clone()));
        assert_eq!(folder_of("n3"), None);
        assert_eq!(folder_of("n4"), Some(folders[0].0.clone()));
    }

    #[test]
    fn test_v5_migration_adds_parent_id_and_nulls_on_parent_delete() {
        let temp_dir = tempfile::tempdir().unwrap();
        let db_path = temp_dir.path().join("database.sqlite");

        // Simulate a v4 database: characters without parent_id
        {
            let raw = rusqlite::Connection::open(&db_path).unwrap();
            raw.execute_batch(
                r#"
                CREATE TABLE characters (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    description TEXT DEFAULT '',
                    color TEXT DEFAULT '#6366f1',
                    group_id TEXT,
                    created_at INTEGER NOT NULL
                );
                INSERT INTO characters (id, name, created_at) VALUES ('main', 'Elizabeth', 0);
                INSERT INTO characters (id, name, created_at) VALUES ('sub', 'Charlotte', 0);
                PRAGMA user_version = 4;
                "#,
            )
            .unwrap();
        }

        let conn = open_db_at_path(&db_path).unwrap();

        // parent_id column now exists
        let has_parent_id = conn
            .prepare("PRAGMA table_info(characters)")
            .unwrap()
            .query_map([], |row| row.get::<_, String>(1))
            .unwrap()
            .filter_map(|r| r.ok())
            .any(|name| name == "parent_id");
        assert!(has_parent_id);

        // Nest sub under main, then delete main: sub is promoted to top level
        conn.execute(
            "UPDATE characters SET parent_id = 'main' WHERE id = 'sub'",
            [],
        )
        .unwrap();
        conn.execute("DELETE FROM characters WHERE id = 'main'", [])
            .unwrap();
        let parent_id: Option<String> = conn
            .query_row(
                "SELECT parent_id FROM characters WHERE id = 'sub'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert!(
            parent_id.is_none(),
            "deleting a parent should null its children's parent_id"
        );
    }

    #[test]
    fn test_concurrent_first_open_migrates_safely() {
        // All connections race through schema creation + migrations on a
        // fresh database; none may fail with "database is locked"
        let temp_dir = tempfile::tempdir().unwrap();
        let path_str = temp_dir.path().to_str().unwrap().to_string();

        let handles: Vec<_> = (0..4)
            .map(|_| {
                let path = path_str.clone();
                std::thread::spawn(move || open_project_db(&path).map(|_| ()))
            })
            .collect();

        for handle in handles {
            handle
                .join()
                .unwrap()
                .expect("concurrent first open should succeed");
        }

        let conn = open_project_db(&path_str).unwrap();
        let version: i64 = conn
            .query_row("PRAGMA user_version", [], |r| r.get(0))
            .unwrap();
        assert_eq!(version, SCHEMA_VERSION);
    }

    #[test]
    fn test_busy_timeout_allows_concurrent_writers() {
        let temp_dir = tempfile::tempdir().unwrap();
        let path_str = temp_dir.path().to_str().unwrap().to_string();

        let conn1 = open_project_db(&path_str).unwrap();
        conn1
            .execute_batch("BEGIN IMMEDIATE; INSERT INTO notes (id, title, created_at, updated_at) VALUES ('n1', 'a', 0, 0);")
            .unwrap();

        // Second writer should wait for the lock rather than failing
        let path_clone = path_str.clone();
        let writer = std::thread::spawn(move || {
            let conn2 = open_project_db(&path_clone).unwrap();
            conn2.execute(
                "INSERT INTO notes (id, title, created_at, updated_at) VALUES ('n2', 'b', 0, 0)",
                [],
            )
        });

        std::thread::sleep(std::time::Duration::from_millis(200));
        conn1.execute_batch("COMMIT").unwrap();

        writer
            .join()
            .unwrap()
            .expect("second writer should succeed after lock release");
    }

    #[test]
    fn test_open_db_creates_tables() {
        let temp_dir = tempfile::tempdir().unwrap();
        let db_path = temp_dir.path().join("test.sqlite");

        let result = open_db_at_path(&db_path).map(|_| ());
        assert!(result.is_ok(), "open_db_at_path should succeed");

        // Verify database file was created
        assert!(db_path.exists(), "Database file should exist");

        // Verify tables were created
        let conn = rusqlite::Connection::open(&db_path).unwrap();
        let tables: Vec<String> = conn
            .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
            .unwrap()
            .query_map([], |row| row.get(0))
            .unwrap()
            .filter_map(|r| r.ok())
            .collect();

        assert!(tables.contains(&"characters".to_string()));
        assert!(tables.contains(&"notes".to_string()));
        assert!(tables.contains(&"plot_threads".to_string()));
        assert!(tables.contains(&"daily_stats".to_string()));
    }

    #[test]
    fn test_open_db_idempotent() {
        let temp_dir = tempfile::tempdir().unwrap();
        let db_path = temp_dir.path().join("test.sqlite");

        // Initialize twice should work
        let result1 = open_db_at_path(&db_path).map(|_| ());
        let result2 = open_db_at_path(&db_path).map(|_| ());

        assert!(result1.is_ok());
        assert!(result2.is_ok());
    }

    #[test]
    fn test_open_db_creates_parent_dirs() {
        let temp_dir = tempfile::tempdir().unwrap();
        let db_path = temp_dir.path().join("nested/dir/test.sqlite");

        let result = open_db_at_path(&db_path).map(|_| ());
        assert!(result.is_ok());
        assert!(db_path.exists());
    }
}
