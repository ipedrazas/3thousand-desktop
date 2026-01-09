use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

use crate::database::{generate_id, init_database, now_timestamp};

#[derive(Debug, Serialize, Deserialize)]
pub struct Note {
    pub id: String,
    pub title: String,
    pub content: String,
    pub category: String,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Deserialize)]
pub struct CreateNoteInput {
    pub title: String,
    pub content: Option<String>,
    pub category: Option<String>,
}

fn get_db_path(project_path: &str) -> PathBuf {
    PathBuf::from(project_path).join("database.sqlite")
}

fn ensure_db(project_path: &str) -> Result<Connection, String> {
    let db_path = get_db_path(project_path);
    init_database(&db_path)?;
    Connection::open(&db_path).map_err(|e| e.to_string())
}

/// Create a new note
#[tauri::command]
pub fn create_note(project_path: String, input: CreateNoteInput) -> Result<Note, String> {
    let conn = ensure_db(&project_path)?;
    let id = generate_id();
    let now = now_timestamp();
    let content = input.content.unwrap_or_default();
    let category = input.category.unwrap_or_else(|| "General".to_string());

    conn.execute(
        "INSERT INTO notes (id, title, content, category, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        (&id, &input.title, &content, &category, now, now),
    )
    .map_err(|e| e.to_string())?;

    Ok(Note {
        id,
        title: input.title,
        content,
        category,
        created_at: now,
        updated_at: now,
    })
}

/// List all notes
#[tauri::command]
pub fn list_notes(project_path: String) -> Result<Vec<Note>, String> {
    let conn = ensure_db(&project_path)?;
    let mut stmt = conn
        .prepare("SELECT id, title, content, category, created_at, updated_at FROM notes ORDER BY updated_at DESC")
        .map_err(|e| e.to_string())?;

    let notes = stmt
        .query_map([], |row| {
            Ok(Note {
                id: row.get(0)?,
                title: row.get(1)?,
                content: row.get(2)?,
                category: row.get(3)?,
                created_at: row.get(4)?,
                updated_at: row.get(5)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(notes)
}

/// Get a single note by ID
#[tauri::command]
pub fn get_note(project_path: String, id: String) -> Result<Note, String> {
    let conn = ensure_db(&project_path)?;
    conn.query_row(
        "SELECT id, title, content, category, created_at, updated_at FROM notes WHERE id = ?1",
        [&id],
        |row| {
            Ok(Note {
                id: row.get(0)?,
                title: row.get(1)?,
                content: row.get(2)?,
                category: row.get(3)?,
                created_at: row.get(4)?,
                updated_at: row.get(5)?,
            })
        },
    )
    .map_err(|e| e.to_string())
}

/// Update a note
#[tauri::command]
pub fn update_note(
    project_path: String,
    id: String,
    title: Option<String>,
    content: Option<String>,
    category: Option<String>,
) -> Result<Note, String> {
    let conn = ensure_db(&project_path)?;
    let now = now_timestamp();

    // Get existing note
    let existing = get_note(project_path.clone(), id.clone())?;

    let new_title = title.unwrap_or(existing.title);
    let new_content = content.unwrap_or(existing.content);
    let new_category = category.unwrap_or(existing.category);

    conn.execute(
        "UPDATE notes SET title = ?1, content = ?2, category = ?3, updated_at = ?4 WHERE id = ?5",
        (&new_title, &new_content, &new_category, now, &id),
    )
    .map_err(|e| e.to_string())?;

    Ok(Note {
        id,
        title: new_title,
        content: new_content,
        category: new_category,
        created_at: existing.created_at,
        updated_at: now,
    })
}

/// Delete a note
#[tauri::command]
pub fn delete_note(project_path: String, id: String) -> Result<(), String> {
    let conn = ensure_db(&project_path)?;
    conn.execute("DELETE FROM notes WHERE id = ?1", [&id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

/// List notes by category
#[tauri::command]
pub fn list_notes_by_category(project_path: String, category: String) -> Result<Vec<Note>, String> {
    let conn = ensure_db(&project_path)?;
    let mut stmt = conn
        .prepare("SELECT id, title, content, category, created_at, updated_at FROM notes WHERE category = ?1 ORDER BY updated_at DESC")
        .map_err(|e| e.to_string())?;

    let notes = stmt
        .query_map([&category], |row| {
            Ok(Note {
                id: row.get(0)?,
                title: row.get(1)?,
                content: row.get(2)?,
                category: row.get(3)?,
                created_at: row.get(4)?,
                updated_at: row.get(5)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(notes)
}

/// Get all unique categories
#[tauri::command]
pub fn list_note_categories(project_path: String) -> Result<Vec<String>, String> {
    let conn = ensure_db(&project_path)?;
    let mut stmt = conn
        .prepare("SELECT DISTINCT category FROM notes ORDER BY category")
        .map_err(|e| e.to_string())?;

    let categories = stmt
        .query_map([], |row| row.get(0))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(categories)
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
    fn test_create_note() {
        let (_temp, path) = setup_test_project();

        let input = CreateNoteInput {
            title: "Research Notes".to_string(),
            content: Some("Important findings here.".to_string()),
            category: Some("Research".to_string()),
        };

        let note = create_note(path, input).unwrap();

        assert_eq!(note.title, "Research Notes");
        assert_eq!(note.content, "Important findings here.");
        assert_eq!(note.category, "Research");
        assert!(!note.id.is_empty());
    }

    #[test]
    fn test_create_note_with_defaults() {
        let (_temp, path) = setup_test_project();

        let input = CreateNoteInput {
            title: "Quick Note".to_string(),
            content: None,
            category: None,
        };

        let note = create_note(path, input).unwrap();

        assert_eq!(note.title, "Quick Note");
        assert_eq!(note.content, "");
        assert_eq!(note.category, "General");
    }

    #[test]
    fn test_list_notes() {
        let (_temp, path) = setup_test_project();

        // Create multiple notes
        for title in ["Note A", "Note B", "Note C"] {
            create_note(
                path.clone(),
                CreateNoteInput {
                    title: title.to_string(),
                    content: None,
                    category: None,
                },
            )
            .unwrap();
        }

        let notes = list_notes(path).unwrap();
        assert_eq!(notes.len(), 3);
    }

    #[test]
    fn test_get_note() {
        let (_temp, path) = setup_test_project();

        let created = create_note(
            path.clone(),
            CreateNoteInput {
                title: "Test Note".to_string(),
                content: Some("Content".to_string()),
                category: None,
            },
        )
        .unwrap();

        let fetched = get_note(path, created.id.clone()).unwrap();

        assert_eq!(fetched.id, created.id);
        assert_eq!(fetched.title, "Test Note");
        assert_eq!(fetched.content, "Content");
    }

    #[test]
    fn test_update_note() {
        let (_temp, path) = setup_test_project();

        let note = create_note(
            path.clone(),
            CreateNoteInput {
                title: "Original".to_string(),
                content: Some("Old content".to_string()),
                category: Some("General".to_string()),
            },
        )
        .unwrap();

        // Small delay to ensure different timestamp
        std::thread::sleep(std::time::Duration::from_millis(10));

        let updated = update_note(
            path.clone(),
            note.id.clone(),
            Some("Updated Title".to_string()),
            Some("New content".to_string()),
            Some("Research".to_string()),
        )
        .unwrap();

        assert_eq!(updated.title, "Updated Title");
        assert_eq!(updated.content, "New content");
        assert_eq!(updated.category, "Research");
        assert!(updated.updated_at >= note.updated_at);
    }

    #[test]
    fn test_update_note_partial() {
        let (_temp, path) = setup_test_project();

        let note = create_note(
            path.clone(),
            CreateNoteInput {
                title: "Original".to_string(),
                content: Some("Original content".to_string()),
                category: Some("General".to_string()),
            },
        )
        .unwrap();

        // Only update title
        let updated = update_note(
            path.clone(),
            note.id.clone(),
            Some("New Title".to_string()),
            None, // Keep content
            None, // Keep category
        )
        .unwrap();

        assert_eq!(updated.title, "New Title");
        assert_eq!(updated.content, "Original content"); // Preserved
        assert_eq!(updated.category, "General"); // Preserved
    }

    #[test]
    fn test_delete_note() {
        let (_temp, path) = setup_test_project();

        let note = create_note(
            path.clone(),
            CreateNoteInput {
                title: "To Delete".to_string(),
                content: None,
                category: None,
            },
        )
        .unwrap();

        assert_eq!(list_notes(path.clone()).unwrap().len(), 1);

        delete_note(path.clone(), note.id).unwrap();

        assert_eq!(list_notes(path).unwrap().len(), 0);
    }

    #[test]
    fn test_list_notes_by_category() {
        let (_temp, path) = setup_test_project();

        // Create notes in different categories
        create_note(
            path.clone(),
            CreateNoteInput {
                title: "Research 1".to_string(),
                content: None,
                category: Some("Research".to_string()),
            },
        )
        .unwrap();

        create_note(
            path.clone(),
            CreateNoteInput {
                title: "Research 2".to_string(),
                content: None,
                category: Some("Research".to_string()),
            },
        )
        .unwrap();

        create_note(
            path.clone(),
            CreateNoteInput {
                title: "General Note".to_string(),
                content: None,
                category: Some("General".to_string()),
            },
        )
        .unwrap();

        let research_notes = list_notes_by_category(path.clone(), "Research".to_string()).unwrap();
        assert_eq!(research_notes.len(), 2);

        let general_notes = list_notes_by_category(path, "General".to_string()).unwrap();
        assert_eq!(general_notes.len(), 1);
    }

    #[test]
    fn test_list_note_categories() {
        let (_temp, path) = setup_test_project();

        // Create notes in different categories
        for (title, category) in [
            ("Note 1", "Research"),
            ("Note 2", "Characters"),
            ("Note 3", "World Building"),
            ("Note 4", "Research"), // Duplicate category
        ] {
            create_note(
                path.clone(),
                CreateNoteInput {
                    title: title.to_string(),
                    content: None,
                    category: Some(category.to_string()),
                },
            )
            .unwrap();
        }

        let categories = list_note_categories(path).unwrap();

        // Should be unique and sorted
        assert_eq!(categories.len(), 3);
        assert_eq!(categories[0], "Characters");
        assert_eq!(categories[1], "Research");
        assert_eq!(categories[2], "World Building");
    }

    #[test]
    fn test_notes_ordered_by_updated_at() {
        let (_temp, path) = setup_test_project();

        let note1 = create_note(
            path.clone(),
            CreateNoteInput {
                title: "First".to_string(),
                content: None,
                category: None,
            },
        )
        .unwrap();

        let _note2 = create_note(
            path.clone(),
            CreateNoteInput {
                title: "Second".to_string(),
                content: None,
                category: None,
            },
        )
        .unwrap();

        // Update first note to make it most recent
        std::thread::sleep(std::time::Duration::from_millis(10));
        update_note(
            path.clone(),
            note1.id,
            Some("Updated First".to_string()),
            None,
            None,
        )
        .unwrap();

        let notes = list_notes(path).unwrap();

        // Most recently updated should be first
        assert_eq!(notes[0].title, "Updated First");
    }
}
