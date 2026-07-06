use serde::Serialize;
use std::fs;
use std::path::PathBuf;

use crate::database::open_project_db;
use crate::project::list_chapters;

#[derive(Debug, Serialize)]
pub struct SearchResult {
    pub result_type: String, // "chapter" | "scene" | "note"
    pub chapter_filename: Option<String>,
    pub scene_filename: Option<String>,
    pub note_id: Option<String>,
    pub title: String,
    pub snippet: String,
    pub match_count: u32,
}

const MAX_RESULTS: usize = 100;
const SNIPPET_MAX_CHARS: usize = 120;

/// Count matches line by line and return the first matching line as the
/// snippet. Lines are lowercased individually so byte offsets never cross
/// between original and lowercased text.
fn count_and_snippet(content: &str, query: &str, case_sensitive: bool) -> Option<(u32, String)> {
    let needle = if case_sensitive {
        query.to_string()
    } else {
        query.to_lowercase()
    };
    if needle.is_empty() {
        return None;
    }

    let mut count: u32 = 0;
    let mut snippet: Option<String> = None;

    for line in content.lines() {
        let haystack = if case_sensitive {
            line.to_string()
        } else {
            line.to_lowercase()
        };
        let mut idx = 0;
        let mut line_hits: u32 = 0;
        while let Some(found) = haystack[idx..].find(&needle) {
            line_hits += 1;
            idx += found + needle.len();
        }
        if line_hits > 0 {
            count += line_hits;
            if snippet.is_none() {
                snippet = Some(line.trim().chars().take(SNIPPET_MAX_CHARS).collect());
            }
        }
    }

    snippet.map(|s| (count, s))
}

/// Search all chapters, scenes, and notes in a project for a substring
#[tauri::command]
pub fn search_project(
    project_path: String,
    query: String,
    case_sensitive: bool,
) -> Result<Vec<SearchResult>, String> {
    let query = query.trim().to_string();
    if query.is_empty() {
        return Ok(vec![]);
    }

    let chapters = list_chapters(project_path.clone())?;
    let chapters_dir = PathBuf::from(&project_path).join("chapters");
    let mut results: Vec<SearchResult> = Vec::new();

    for chapter in &chapters {
        if chapter.has_scenes {
            for scene in &chapter.scenes {
                let path = chapters_dir.join(&chapter.filename).join(&scene.filename);
                if let Ok(content) = fs::read_to_string(&path) {
                    if let Some((count, snippet)) =
                        count_and_snippet(&content, &query, case_sensitive)
                    {
                        results.push(SearchResult {
                            result_type: "scene".to_string(),
                            chapter_filename: Some(chapter.filename.clone()),
                            scene_filename: Some(scene.filename.clone()),
                            note_id: None,
                            title: format!("{} › {}", chapter.title, scene.title),
                            snippet,
                            match_count: count,
                        });
                    }
                }
            }
        } else if let Ok(content) = fs::read_to_string(chapters_dir.join(&chapter.filename)) {
            if let Some((count, snippet)) = count_and_snippet(&content, &query, case_sensitive) {
                results.push(SearchResult {
                    result_type: "chapter".to_string(),
                    chapter_filename: Some(chapter.filename.clone()),
                    scene_filename: None,
                    note_id: None,
                    title: chapter.title.clone(),
                    snippet,
                    match_count: count,
                });
            }
        }
    }

    // Notes live in the database
    let conn = open_project_db(&project_path)?;
    let mut stmt = conn
        .prepare("SELECT id, title, content FROM notes ORDER BY updated_at DESC")
        .map_err(|e| e.to_string())?;
    let notes: Vec<(String, String, String)> = stmt
        .query_map([], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    for (id, title, content) in notes {
        let combined = format!("{}\n{}", title, content);
        if let Some((count, snippet)) = count_and_snippet(&combined, &query, case_sensitive) {
            results.push(SearchResult {
                result_type: "note".to_string(),
                chapter_filename: None,
                scene_filename: None,
                note_id: Some(id),
                title,
                snippet,
                match_count: count,
            });
        }
    }

    results.truncate(MAX_RESULTS);
    Ok(results)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::{generate_id, now_timestamp};
    use crate::project::{create_project, create_scene, save_scene};

    fn setup_project(temp_dir: &tempfile::TempDir) -> String {
        let project_path = temp_dir.path().join("test-novel");
        let path_str = project_path.to_string_lossy().to_string();
        create_project(path_str.clone(), "Test".to_string(), "Author".to_string()).unwrap();
        path_str
    }

    #[test]
    fn test_count_and_snippet_basics() {
        let (count, snippet) =
            count_and_snippet("The raven flew.\nAnother raven!", "raven", false).unwrap();
        assert_eq!(count, 2);
        assert_eq!(snippet, "The raven flew.");

        assert!(count_and_snippet("nothing here", "raven", false).is_none());
        // Case sensitivity
        assert!(count_and_snippet("The Raven", "raven", true).is_none());
        assert!(count_and_snippet("The Raven", "raven", false).is_some());
    }

    #[test]
    fn test_search_project_finds_chapters_scenes_and_notes() {
        let temp_dir = tempfile::tempdir().unwrap();
        let path_str = setup_project(&temp_dir);
        let chapters_dir = temp_dir.path().join("test-novel").join("chapters");

        // Flat chapter with a match
        std::fs::write(
            chapters_dir.join("002-storm.md"),
            "# The Storm\n\nA raven circled overhead.",
        )
        .unwrap();

        // Chapter with scenes; match in scene two
        create_scene(
            path_str.clone(),
            "001-chapter-one.md".to_string(),
            "Second Scene".to_string(),
        )
        .unwrap();
        save_scene(
            path_str.clone(),
            "001-chapter-one".to_string(),
            "002-second-scene.md".to_string(),
            "# Second Scene\n\nThe raven again.".to_string(),
        )
        .unwrap();

        // Note with two matches
        let conn = open_project_db(&path_str).unwrap();
        conn.execute(
            "INSERT INTO notes (id, title, content, created_at, updated_at) VALUES (?1, 'Raven lore', 'raven raven', ?2, ?2)",
            rusqlite::params![generate_id(), now_timestamp()],
        )
        .unwrap();
        drop(conn);

        let results = search_project(path_str.clone(), "raven".to_string(), false).unwrap();

        let types: Vec<&str> = results.iter().map(|r| r.result_type.as_str()).collect();
        assert!(types.contains(&"chapter"));
        assert!(types.contains(&"scene"));
        assert!(types.contains(&"note"));

        let note = results.iter().find(|r| r.result_type == "note").unwrap();
        // Two in content plus one in the title
        assert_eq!(note.match_count, 3);
        assert_eq!(note.title, "Raven lore");

        let scene = results.iter().find(|r| r.result_type == "scene").unwrap();
        assert_eq!(scene.chapter_filename.as_deref(), Some("001-chapter-one"));
        assert_eq!(scene.scene_filename.as_deref(), Some("002-second-scene.md"));

        // Case-sensitive search excludes lowercase-only occurrences
        let results = search_project(path_str.clone(), "Raven".to_string(), true).unwrap();
        assert_eq!(results.len(), 1);
        assert_eq!(results[0].result_type, "note");

        // Empty and whitespace queries return nothing
        assert!(search_project(path_str, "   ".to_string(), false)
            .unwrap()
            .is_empty());
    }
}
