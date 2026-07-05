use rusqlite::Connection;
use std::fs;
use std::path::{Path, PathBuf};

/// Current schema version. Bump when appending a migration in run_migrations.
const SCHEMA_VERSION: i64 = 2;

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

    let conn = Connection::open(db_path).map_err(|e| e.to_string())?;
    conn.busy_timeout(std::time::Duration::from_millis(5000))
        .map_err(|e| e.to_string())?;
    // journal_mode returns a result row, so it must be queried, not executed
    let _mode: String = conn
        .query_row("PRAGMA journal_mode = WAL", [], |row| row.get(0))
        .map_err(|e| e.to_string())?;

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

        -- Characters
        CREATE TABLE IF NOT EXISTS characters (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            description TEXT DEFAULT '',
            color TEXT DEFAULT '#6366f1',
            group_id TEXT,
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

        -- Story notes (world-building, research, etc.)
        CREATE TABLE IF NOT EXISTS notes (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            content TEXT DEFAULT '',
            category TEXT DEFAULT 'General',
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL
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
        "#,
    )
    .map_err(|e| e.to_string())
}

/// Run database migrations for schema updates
fn run_migrations(conn: &rusqlite::Connection) -> Result<(), String> {
    // Check if the constraint needs to be updated
    // We check the table's SQL to see if it has the old UNIQUE(chapter_filename) constraint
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
            // Old constraint: UNIQUE(chapter_filename) without scene_filename
            sql.contains("UNIQUE(chapter_filename)")
                && !sql.contains("UNIQUE(chapter_filename, scene_filename)")
        })
        .unwrap_or(false);

    // Also check if scene_filename column exists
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

    // Versioned migrations, tracked via PRAGMA user_version.
    // Version 1: correct daily_stats dates written by the old leap-year-unaware
    // date algorithm (see migrate_daily_stats_dates).
    let user_version: i64 = conn
        .query_row("PRAGMA user_version", [], |row| row.get(0))
        .map_err(|e| e.to_string())?;

    if user_version < 1 {
        migrate_daily_stats_dates(conn)?;
        conn.execute_batch("PRAGMA user_version = 1")
            .map_err(|e| e.to_string())?;
    }

    if !has_scene_filename || needs_constraint_migration {
        // Need to recreate the table to update the UNIQUE constraint
        // SQLite doesn't support ALTER TABLE for constraints
        conn.execute_batch(
            r#"
            -- Create new table with updated schema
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

            -- Copy existing data (scene_filename will be NULL for existing rows)
            INSERT OR IGNORE INTO plot_grid_rows_new (id, row_type, chapter_filename, scene_filename, label, sort_order, created_at)
            SELECT id, row_type, chapter_filename, scene_filename, label, sort_order, created_at
            FROM plot_grid_rows;

            -- Drop old table
            DROP TABLE plot_grid_rows;

            -- Rename new table
            ALTER TABLE plot_grid_rows_new RENAME TO plot_grid_rows;
            "#,
        )
        .map_err(|e| e.to_string())?;
    }

    // Version 2: remove orphaned child rows left behind from the era before
    // foreign keys were enforced, so enabling enforcement can't reject
    // writes against pre-existing data.
    if user_version < 2 {
        cleanup_orphaned_rows(conn)?;
        conn.execute_batch("PRAGMA user_version = 2")
            .map_err(|e| e.to_string())?;
    }

    Ok(())
}

/// Delete child rows whose parent rows no longer exist. Cascades never fired
/// before foreign keys were enforced, so old databases accumulate these.
fn cleanup_orphaned_rows(conn: &rusqlite::Connection) -> Result<(), String> {
    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    tx.execute_batch(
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
    .map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())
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

/// Rewrite every daily_stats row's date from the old broken calendar to the
/// real one. Runs once, guarded by PRAGMA user_version in run_migrations.
/// Rows whose dates don't parse as broken-algorithm output are kept as-is;
/// if two rows land on the same corrected date, words are summed and the
/// higher goal kept.
fn migrate_daily_stats_dates(conn: &rusqlite::Connection) -> Result<(), String> {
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

    let tx = conn.unchecked_transaction().map_err(|e| e.to_string())?;
    tx.execute("DELETE FROM daily_stats", [])
        .map_err(|e| e.to_string())?;
    for (date, (words, goal)) in &merged {
        tx.execute(
            "INSERT INTO daily_stats (date, words_written, goal) VALUES (?1, ?2, ?3)",
            (date, words, goal),
        )
        .map_err(|e| e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())?;

    Ok(())
}

/// Generate a simple UUID-like ID
pub fn generate_id() -> String {
    use std::time::{SystemTime, UNIX_EPOCH};
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    format!("{:x}", timestamp)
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
    fn test_generate_id_returns_hex_string() {
        let id = generate_id();
        // Should be a non-empty hex string
        assert!(!id.is_empty());
        assert!(id.chars().all(|c| c.is_ascii_hexdigit()));
    }

    #[test]
    fn test_generate_id_uniqueness() {
        let id1 = generate_id();
        // Small delay to ensure different timestamps
        std::thread::sleep(std::time::Duration::from_nanos(1));
        let id2 = generate_id();
        assert_ne!(id1, id2, "Generated IDs should be unique");
    }

    #[test]
    fn test_generate_id_length() {
        let id = generate_id();
        // Nanosecond timestamp as hex should be reasonable length
        assert!(id.len() >= 10, "ID should be at least 10 chars");
        assert!(id.len() <= 20, "ID should be at most 20 chars");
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
