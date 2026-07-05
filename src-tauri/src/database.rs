use std::fs;
use std::path::Path;

/// Initialize the SQLite database with schema
pub fn init_database(db_path: &Path) -> Result<(), String> {
    // Ensure parent directory exists
    if let Some(parent) = db_path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }

    let conn = rusqlite::Connection::open(db_path).map_err(|e| e.to_string())?;

    // Create tables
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
    .map_err(|e| e.to_string())?;

    // Run migrations for existing databases
    run_migrations(&conn)?;

    Ok(())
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

    Ok(())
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

        init_database(&db_path).unwrap();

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
        assert_eq!(version, 1);

        // Re-running init must NOT shift the corrected dates again
        drop(conn);
        init_database(&db_path).unwrap();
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

        init_database(&db_path).unwrap();

        let conn = rusqlite::Connection::open(&db_path).unwrap();
        let version: i64 = conn
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .unwrap();
        assert_eq!(version, 1);
        let count: i64 = conn
            .query_row("SELECT COUNT(*) FROM daily_stats", [], |row| row.get(0))
            .unwrap();
        assert_eq!(count, 0);
    }

    #[test]
    fn test_init_database_creates_tables() {
        let temp_dir = tempfile::tempdir().unwrap();
        let db_path = temp_dir.path().join("test.sqlite");

        let result = init_database(&db_path);
        assert!(result.is_ok(), "init_database should succeed");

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
    fn test_init_database_idempotent() {
        let temp_dir = tempfile::tempdir().unwrap();
        let db_path = temp_dir.path().join("test.sqlite");

        // Initialize twice should work
        let result1 = init_database(&db_path);
        let result2 = init_database(&db_path);

        assert!(result1.is_ok());
        assert!(result2.is_ok());
    }

    #[test]
    fn test_init_database_creates_parent_dirs() {
        let temp_dir = tempfile::tempdir().unwrap();
        let db_path = temp_dir.path().join("nested/dir/test.sqlite");

        let result = init_database(&db_path);
        assert!(result.is_ok());
        assert!(db_path.exists());
    }
}
