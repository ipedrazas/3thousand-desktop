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
