use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;

use crate::database::init_database;
use crate::project::get_recent_projects;

#[derive(Debug, Serialize, Deserialize)]
pub struct DailyStats {
    pub date: String,
    pub words_written: i32,
    pub goal: i32,
}

fn get_db_path(project_path: &str) -> PathBuf {
    PathBuf::from(project_path).join("database.sqlite")
}

fn ensure_db(project_path: &str) -> Result<Connection, String> {
    let db_path = get_db_path(project_path);
    init_database(&db_path)?;
    Connection::open(&db_path).map_err(|e| e.to_string())
}

/// Get today's date in YYYY-MM-DD format
fn today() -> String {
    use std::time::{SystemTime, UNIX_EPOCH};
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();

    // Simple date calculation (not accounting for timezones perfectly, but good enough)
    let days = secs / 86400;
    let years = (days / 365) + 1970;
    let remaining_days = days % 365;

    // Approximate month/day (simplified)
    let month_days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    let mut month = 1;
    let mut day = remaining_days as i32 + 1;

    for (i, &days_in_month) in month_days.iter().enumerate() {
        if day <= days_in_month {
            month = i + 1;
            break;
        }
        day -= days_in_month;
        month = i + 2;
    }

    format!("{:04}-{:02}-{:02}", years, month.min(12), day.clamp(1, 31))
}

/// Get stats for today
#[tauri::command]
pub fn get_today_stats(project_path: String) -> Result<DailyStats, String> {
    let conn = ensure_db(&project_path)?;
    let date = today();

    let result = conn.query_row(
        "SELECT date, words_written, goal FROM daily_stats WHERE date = ?1",
        [&date],
        |row| {
            Ok(DailyStats {
                date: row.get(0)?,
                words_written: row.get(1)?,
                goal: row.get(2)?,
            })
        },
    );

    match result {
        Ok(stats) => Ok(stats),
        Err(rusqlite::Error::QueryReturnedNoRows) => {
            // Return default stats for today
            Ok(DailyStats {
                date,
                words_written: 0,
                goal: 500,
            })
        }
        Err(e) => Err(e.to_string()),
    }
}

/// Update today's word count (adds to existing count)
#[tauri::command]
pub fn add_words_today(project_path: String, words: i32) -> Result<DailyStats, String> {
    let conn = ensure_db(&project_path)?;
    let date = today();

    // Insert or update
    conn.execute(
        r#"
        INSERT INTO daily_stats (date, words_written, goal)
        VALUES (?1, ?2, 500)
        ON CONFLICT(date) DO UPDATE SET
            words_written = words_written + ?2
        "#,
        (&date, words),
    )
    .map_err(|e| e.to_string())?;

    // Return updated stats
    get_today_stats(project_path)
}

/// Set today's word count to a specific value
#[tauri::command]
pub fn set_words_today(project_path: String, words: i32) -> Result<DailyStats, String> {
    let conn = ensure_db(&project_path)?;
    let date = today();

    conn.execute(
        r#"
        INSERT INTO daily_stats (date, words_written, goal)
        VALUES (?1, ?2, 500)
        ON CONFLICT(date) DO UPDATE SET
            words_written = ?2
        "#,
        (&date, words),
    )
    .map_err(|e| e.to_string())?;

    get_today_stats(project_path)
}

/// Set the daily goal
#[tauri::command]
pub fn set_daily_goal(project_path: String, goal: i32) -> Result<(), String> {
    let conn = ensure_db(&project_path)?;
    let date = today();

    conn.execute(
        r#"
        INSERT INTO daily_stats (date, words_written, goal)
        VALUES (?1, 0, ?2)
        ON CONFLICT(date) DO UPDATE SET
            goal = ?2
        "#,
        (&date, goal),
    )
    .map_err(|e| e.to_string())?;

    Ok(())
}

/// Get stats for the last N days
#[tauri::command]
pub fn get_stats_range(project_path: String, days: i32) -> Result<Vec<DailyStats>, String> {
    let conn = ensure_db(&project_path)?;

    let mut stmt = conn
        .prepare(
            r#"
            SELECT date, words_written, goal
            FROM daily_stats
            ORDER BY date DESC
            LIMIT ?1
            "#,
        )
        .map_err(|e| e.to_string())?;

    let stats = stmt
        .query_map([days], |row| {
            Ok(DailyStats {
                date: row.get(0)?,
                words_written: row.get(1)?,
                goal: row.get(2)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(stats)
}

/// Get aggregated stats across all projects for the last N days
#[tauri::command]
pub fn get_global_stats_range(app_data_dir: String, days: i32) -> Result<Vec<DailyStats>, String> {
    // Get all recent project paths
    let projects = get_recent_projects(app_data_dir)?;

    // HashMap to aggregate stats by date
    let mut aggregated: HashMap<String, DailyStats> = HashMap::new();

    for project in projects {
        // Try to get stats for this project
        if let Ok(stats) = get_stats_range(project.path, days) {
            for stat in stats {
                aggregated
                    .entry(stat.date.clone())
                    .and_modify(|existing| {
                        existing.words_written += stat.words_written;
                        // Keep the max goal across projects
                        existing.goal = existing.goal.max(stat.goal);
                    })
                    .or_insert(stat);
            }
        }
    }

    // Convert to Vec and sort by date descending
    let mut result: Vec<DailyStats> = aggregated.into_values().collect();
    result.sort_by(|a, b| b.date.cmp(&a.date));

    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn setup_test_project() -> (tempfile::TempDir, String) {
        let temp_dir = tempfile::tempdir().unwrap();
        let path = temp_dir.path().to_string_lossy().to_string();
        // Initialize database
        let db_path = temp_dir.path().join("database.sqlite");
        init_database(&db_path).unwrap();
        (temp_dir, path)
    }

    #[test]
    fn test_today_format() {
        let date = today();
        // Should be in YYYY-MM-DD format
        assert_eq!(date.len(), 10);
        assert_eq!(&date[4..5], "-");
        assert_eq!(&date[7..8], "-");

        // Year should be reasonable
        let year: i32 = date[0..4].parse().unwrap();
        assert!(year >= 2024);
        assert!(year <= 2100);
    }

    #[test]
    fn test_get_today_stats_default() {
        let (_temp, path) = setup_test_project();

        let stats = get_today_stats(path).unwrap();

        assert_eq!(stats.words_written, 0);
        assert_eq!(stats.goal, 500); // Default goal
        assert!(!stats.date.is_empty());
    }

    #[test]
    fn test_add_words_today() {
        let (_temp, path) = setup_test_project();

        // Add some words
        let stats = add_words_today(path.clone(), 100).unwrap();
        assert_eq!(stats.words_written, 100);

        // Add more words
        let stats = add_words_today(path.clone(), 50).unwrap();
        assert_eq!(stats.words_written, 150);

        // Verify with get
        let stats = get_today_stats(path).unwrap();
        assert_eq!(stats.words_written, 150);
    }

    #[test]
    fn test_set_words_today() {
        let (_temp, path) = setup_test_project();

        // Set initial count
        let stats = set_words_today(path.clone(), 500).unwrap();
        assert_eq!(stats.words_written, 500);

        // Override with new count
        let stats = set_words_today(path.clone(), 200).unwrap();
        assert_eq!(stats.words_written, 200);
    }

    #[test]
    fn test_set_daily_goal() {
        let (_temp, path) = setup_test_project();

        set_daily_goal(path.clone(), 1000).unwrap();

        let stats = get_today_stats(path).unwrap();
        assert_eq!(stats.goal, 1000);
    }

    #[test]
    fn test_get_stats_range() {
        let (_temp, path) = setup_test_project();

        // Add some words to create a record for today
        add_words_today(path.clone(), 250).unwrap();

        // Get last 7 days
        let stats = get_stats_range(path, 7).unwrap();

        // Should have at least today's entry
        assert!(!stats.is_empty());
        assert!(stats.iter().any(|s| s.words_written == 250));
    }

    #[test]
    fn test_stats_range_empty() {
        let (_temp, path) = setup_test_project();

        // No stats recorded yet
        let stats = get_stats_range(path, 7).unwrap();
        assert!(stats.is_empty());
    }

    #[test]
    fn test_add_and_set_words_interaction() {
        let (_temp, path) = setup_test_project();

        // Add words first
        add_words_today(path.clone(), 100).unwrap();

        // Set overwrites
        set_words_today(path.clone(), 50).unwrap();

        let stats = get_today_stats(path.clone()).unwrap();
        assert_eq!(stats.words_written, 50);

        // Add on top of set
        add_words_today(path.clone(), 25).unwrap();

        let stats = get_today_stats(path).unwrap();
        assert_eq!(stats.words_written, 75);
    }

    #[test]
    fn test_goal_persists_across_word_updates() {
        let (_temp, path) = setup_test_project();

        // Set goal first
        set_daily_goal(path.clone(), 1500).unwrap();

        // Add words
        add_words_today(path.clone(), 100).unwrap();

        // Goal should still be 1500
        let stats = get_today_stats(path).unwrap();
        assert_eq!(stats.goal, 1500);
        assert_eq!(stats.words_written, 100);
    }

    #[test]
    fn test_stats_date_is_today() {
        let (_temp, path) = setup_test_project();

        add_words_today(path.clone(), 50).unwrap();

        let stats = get_today_stats(path).unwrap();
        assert_eq!(stats.date, today());
    }
}
